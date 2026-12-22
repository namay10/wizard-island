import {
  report3,
  TURN3,
  type Report,
} from "../../../packages/sdk/src/collapse.ts";
import { seconds } from "../../../packages/sdk/src/v2.ts";
import { PublicKey, Connection } from "@solana/web3.js";
import {
  Client,
  V4,
  coder,
  STAKE,
  DEVNET,
  account,
  deriveVault,
  slotOf,
  state,
  outcome,
  radar,
  active,
  intactTiles,
  type Wallet,
} from "../../../packages/sdk/src/index.ts";
import {
  viewV2,
  decodeClash,
  type Arcana,
} from "../../../packages/sdk/src/v2.ts";
import { verify } from "../../../packages/verifier/src/index.ts";
import { Buffer } from "buffer";
export type GameState = ReturnType<typeof state>;
export type Result = ReturnType<typeof outcome> & { report?: Report };
export type Radar = ReturnType<typeof radar>;
export type Clash = {
  primary: number[];
  claim: number[];
  swords: number[];
  sudden: number[];
};
export type Prompt = {
  stage: 4 | 5 | 6; // Decide, replace, draw
  tile: number;
  players: number[];
  legal: number;
  fallback: number;
};
export type Snapshot = {
  guardians?: boolean;
  arcana?: Arcana;
  practice?: {
    scenario?: number;
    cap: number;
    price: number;
    hands: number[];
    clashes: Clash[];
    prompt?: Prompt;
  };
  s: GameState;
  history: Result[];
  scan?: Radar;
  deadline: number;
  seat: number;
  locked: number;
  board?: number[];
};
export const names = ["Elio", "Rowan", "Sage", "Zephyr", "Opal", "Ember"];
export const tileName = (t: number) => "ABCDE"[t % 5] + (1 + ((t / 5) | 0));
export function prices(history: Result[]) {
  const reds = history.reduce((m, r) => m | r.red, 0),
    greens = history.reduce((m, r) => m | r.green, 0);
  const count = history.reduce((a, r) => a + intactTiles(r.spent).length, 0);
  return [
    5 - intactTiles(reds).length,
    4 - intactTiles(greens).length,
    11 - count + intactTiles(reds | greens).length,
  ];
}
// History records do not carry a phase. Landing removes a safe tile for
// each surviving wizard, and Collapse starts at safe <= survivors.
export function firstCollapse(history: Result[]) {
  let safe = 15,
    survivors = 6;
  for (const [index, round] of history.entries()) {
    survivors -= intactTiles(round.eliminated).length;
    safe -= intactTiles(round.spent & ~round.red).length;
    if (safe <= survivors) return index + 1;
  }
  return Infinity;
}
type Wasm = {
  memory: WebAssembly.Memory;
  buffer: () => number;
  play_v2: (op: number) => number;
};
export class Practice {
  history: Result[] = [];
  clashes: Clash[] = [];
  deadline = 0;
  constructor(
    private engine: Wasm,
    private mode: number,
  ) {}
  static async start(mode = 0) {
    const res = await WebAssembly.instantiate(
      await (await fetch("/practice.wasm?v=guardians4")).arrayBuffer(),
      {},
    );
    const game = new Practice(res.instance.exports as unknown as Wasm, mode);
    game.run(mode, crypto.getRandomValues(new Uint8Array(32)));
    return game;
  }
  run(op: number, data: Uint8Array) {
    const prior = this.bytes()[33],
      oldStep = this.bytes()[277];
    const ptr = this.engine.buffer();
    const input = new Uint8Array(this.engine.memory.buffer, ptr, 32);
    input.fill(255);
    input.set(data);
    if (this.engine.play_v2(op)) throw Error("This move is unavailable");
    const bytes = this.bytes();
    const step = bytes[277],
      advanced = prior > 0 && bytes[33] > prior;
    if (advanced) {
      this.history = [
        ...this.history,
        {
          ...outcome(bytes.subarray(115, 153)),
          report: report3(bytes.subarray(640, 683)),
        },
      ];
      this.clashes = [
        ...this.clashes,
        {
          primary: [...bytes.subarray(175, 181)],
          claim: [...bytes.subarray(181, 187)],
          swords: [...bytes.subarray(187, 193)],
          sudden: [...bytes.subarray(193, 199)],
        },
      ];
    }
    if (!prior || advanced || step !== oldStep) {
      const pause =
        advanced || !prior
          ? 0
          : step === 9
            ? 2
            : step === 10
              ? 5
              : step > 10
                ? 1
                : 0;
      this.deadline = Date.now() + 1000 * (seconds(step) + pause);
    }
    return this.read();
  }
  private bytes() {
    // The first 161 bytes retain the original state, clue, outcome and final
    // colours. The extension holds the Practice prompt and public duel record.
    return Buffer.from(this.engine.memory.buffer, this.engine.buffer(), 704);
  }
  read(): Snapshot {
    const bytes = this.bytes();
    const stage = bytes[161] as 0 | 4 | 5 | 6;
    const s = state(bytes.subarray(32, 108)),
      clue = radar(bytes.subarray(108, 115));
    const board =
      s.phase === 3
        ? Array.from({ length: 20 }, (_, i) =>
            active(bytes.readUInt32LE(153), i)
              ? 1
              : active(bytes.readUInt32LE(157), i)
                ? 2
                : 0,
          )
        : undefined;
    return {
      s,
      guardians: bytes[683] === 1,
      history: this.history,
      arcana: viewV2(
        Buffer.concat([bytes.subarray(201, 326), bytes.subarray(384, 479)]),
        bytes.subarray(481, 481 + bytes[480]),
      ),
      practice: {
        scenario: this.mode >= 17 ? this.mode : undefined,
        cap: bytes[200],
        price: bytes[199],
        hands: [...bytes.subarray(169, 175)],
        clashes: this.clashes,
        prompt: stage
          ? {
              stage,
              tile: bytes[162],
              players: intactTiles(bytes[163]),
              legal: bytes.readUInt32LE(164),
              fallback: bytes[168],
            }
          : undefined,
      },
      scan: clue.turn ? clue : undefined,
      deadline: this.deadline,
      seat: 0,
      locked: 0,
      board,
    };
  }
}
export const base = new Connection(DEVNET, "confirmed");
export const short = (key: PublicKey | string) =>
  String(key).slice(0, 4) + "…" + String(key).slice(-4);
export async function v4Ready() {
  const config = PublicKey.findProgramAddressSync(
    [Buffer.from("config")],
    V4,
  )[0];
  const [program, data] = await base.getMultipleAccountsInfo([V4, config]);
  if (!program?.executable || !data?.owner.equals(V4)) return false;
  const rules = coder.accounts.decode("GameConfig", data.data);
  return (
    rules.version === 4 &&
    rules.demo_ties === false &&
    Number(rules.stake) === STAKE
  );
}
export async function create(wallet: Wallet) {
  const nonce = crypto.getRandomValues(new BigUint64Array(1))[0];
  const c = new Client(
    wallet,
    deriveVault(wallet.publicKey, nonce, V4),
    base,
    V4,
  );
  await c.l1("create_v4", { nonce });
  return c;
}
// Only a recorded result or a refund may be opened from an earlier link.
export async function checkLink(c: Client) {
  const v = await c.lobby();
  if (
    !(c.program.equals(V4) && v.version === 4) &&
    v.stage !== 7 &&
    v.stage !== 5 &&
    v.stage !== 6
  )
    throw Error(
      "This match used retired rules. Create a Last Curse match on Devnet.",
    );
}
export function secret(c: Client, create: boolean) {
  const name = "wi:v1:" + c.vault + ":" + c.key;
  let hex = localStorage.getItem(name);
  if (!hex && create) {
    hex = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
      "hex",
    );
    localStorage.setItem(name, hex);
  }
  if (!hex)
    throw Error(
      "Open the browser used to join. Your private seed is stored there.",
    );
  return Buffer.from(hex, "hex");
}
// While the arena is delegated the roster is immutable. Keep Solana out of
// the timed prompt path and refresh its ownership after the game finishes.
export async function readLive(
  c: Client,
  delegatedLobby?: Awaited<ReturnType<Client["lobby"]>>,
) {
  const v = delegatedLobby ?? (await c.lobby()),
    seat = v.players.findIndex((p: PublicKey) => p.equals(c.key)),
    onBase =
      !delegatedLobby &&
      (v.stage !== 4 ||
        !!(await c.base.getAccountInfo(c.arena))?.owner.equals(c.program));
  const pocket = async () =>
    account(
      await c.er(),
      slotOf(c.vault, seat, c.program),
      "Pocket",
      c.program,
    );
  const [g, parallelPocket, drift] = await Promise.all([
    c.game(onBase),
    delegatedLobby && seat >= 0 ? pocket() : undefined,
    !onBase && v.version >= 2 ? c.rollupDrift() : 0,
  ]);
  let snap: Snapshot | undefined;
  if (g.state.length) {
    const s = state(g.state),
      history: Result[] = [];
    const modern = g.version >= 2,
      clashes: Clash[] = [];
    let receipt: Uint8Array | undefined;
    for (
      let i = 0;
      i < g.outcomes.length;
      i += g.version >= 3 ? TURN3 : modern ? 62 : 38
    ) {
      history.push({
        ...outcome(g.outcomes.subarray(i, i + 38)),
        report:
          g.version >= 3
            ? report3(g.outcomes.subarray(i + 62, i + TURN3))
            : undefined,
      });
      if (modern)
        clashes.push(decodeClash(g.outcomes.subarray(i + 38, i + 62)));
    }
    let scan: Radar | undefined;
    if (!onBase && seat >= 0) {
      const p = parallelPocket ?? (await pocket());
      if (modern && g.turn > 1 && p.turn !== g.turn)
        throw Error("Refreshing private receipt");
      if (p.turn === g.turn) receipt = p.action;
      if (p.radar.length) scan = radar(p.radar);
    }
    const board = g.disclosure.length
      ? Array.from({ length: 20 }, (_, i) =>
          active(g.disclosure.readUInt32LE(224), i)
            ? 1
            : active(g.disclosure.readUInt32LE(228), i)
              ? 2
              : 0,
        )
      : undefined;
    const arcana = modern ? viewV2(g.state, receipt) : undefined;
    if (
      arcana &&
      arcana.spell < 8 &&
      !(arcana.spell === 7 && arcana.result[0] === 0)
    )
      s.credits[seat] -= 2;
    snap = {
      guardians: g.version === 4,
      arcana,
      practice: arcana
        ? { hands: arcana.hands, cap: 5, price: 2, clashes }
        : undefined,
      s,
      history,
      seat,
      deadline: Number(g.deadline) * 1000 - drift,
      locked: g.locked,
      scan,
      board,
    };
  }
  return { v, g, onBase, seat, snap };
}
export type Live = Awaited<ReturnType<typeof readLive>>;
export function nextStep(
  c: Client,
  l: Live,
): [string, () => Promise<unknown>] | null {
  const { v, g, onBase, seat, snap } = l;
  if (v.stage === 0 && v.count === 6)
    return ["Lock roster", () => c.l1("lock_roster")];
  if (v.stage < 4 && Date.now() > Number(v.deadline) * 1000)
    return ["Cancel expired match", () => c.l1("cancel_match")];
  if (v.stage === 0 && seat < 0)
    return ["Join for 0.01 SOL", () => c.join(secret(c, true))];
  if (v.stage === 1)
    return ["Request randomness", () => c.l1("request_randomness")];
  if (v.stage === 3)
    return ["Open private rollup", () => c.l1("delegate_match")];
  if (v.stage === 4) {
    if (onBase) {
      if (g.phase === 4)
        return ["Settle winnings", () => c.l1("finalize_settlement")];
      if (g.phase === 5) return ["Release refunds", () => c.l1("cancel_match")];
      return null;
    }
    if (g.phase === 0) {
      if (Date.now() > Number(g.deadline) * 1000)
        return ["Abort expired setup", () => c.play("abort_setup")];
      for (let index = 0; index <= 6; index++)
        if (!active(g.opened, index))
          return [
            "Secure account " + (index + 1) + " of 7",
            () => c.play("open_private", { index }),
          ];
      if (seat >= 0 && !active(g.received, seat))
        return ["Submit private seed", () => c.reveal(secret(c, false))];
      if (g.received === 63)
        return ["Start match", () => c.play("initialize_board")];
    } else if (g.phase === 3)
      return ["Reveal board", () => c.play("finish_match")];
    else if (g.phase >= 4)
      return ["Return to Solana", () => c.play("commit_result")];
    else if (snap?.arcana) {
      const { step, required } = snap.arcana;
      if (required === g.locked || Date.now() >= snap.deadline)
        return ["Advance match", () => c.advanceV2(g.turn, step)];
      return null;
    } else if (g.locked === snap?.s.alive)
      return ["Resolve turn", () => c.play("resolve_turn", { turn: g.turn })];
    else if (snap && Date.now() >= snap.deadline)
      return [
        "Resolve timeout",
        () => c.play("resolve_timeout", { turn: g.turn }),
      ];
  }
  if ((v.stage === 5 || v.stage === 6) && seat >= 0 && !active(v.claimed, seat))
    return [
      v.stage === 5
        ? "Refund 0.01 SOL"
        : "Claim " + Number(v.due[seat]) / 1e9 + " SOL",
      () => c.l1(v.stage === 5 ? "claim_refund" : "claim_winnings"),
    ];
  if ([5, 6].includes(v.stage) && !Number(v.liability))
    return ["Close settled match", () => c.l1("close_match")];
  return null;
}
export async function discover() {
  const records = await base.getProgramAccounts(V4, {
    filters: [{ dataSize: 576 }, { memcmp: { offset: 49, bytes: "1" } }],
  });
  return records
    .filter(({ account }) => {
      const v = coder.accounts.decode("Vault", account.data);
      return (
        v.version === 4 &&
        v.stage === 0 &&
        v.count < 6 &&
        Number(v.deadline) * 1000 > Date.now()
      );
    })
    .map((r) => r.pubkey);
}
export const verifyLive = (c: Client) => verify(base, c.vault);
