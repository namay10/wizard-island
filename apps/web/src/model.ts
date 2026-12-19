import { PublicKey, Connection } from "@solana/web3.js";
import {
  Client,
  PROGRAM,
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
import { verify } from "../../../packages/verifier/src/index.ts";
import { Buffer } from "buffer";
export type GameState = ReturnType<typeof state>;
export type Result = ReturnType<typeof outcome>;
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
  practice?: {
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
  play: (op: number) => number;
};
export class Practice {
  history: Result[] = [];
  clashes: Clash[] = [];
  deadline = 0;
  constructor(private engine: Wasm) {}
  static async start() {
    const res = await WebAssembly.instantiate(
      await (await fetch("/practice.wasm?v=duels")).arrayBuffer(),
      {},
    );
    const game = new Practice(res.instance.exports as unknown as Wasm);
    game.run(0, crypto.getRandomValues(new Uint8Array(32)));
    return game;
  }
  run(op: number, data: Uint8Array) {
    const ptr = this.engine.buffer();
    new Uint8Array(this.engine.memory.buffer, ptr, 32).set(data);
    if (this.engine.play(op)) throw Error("This move is unavailable");
    const bytes = this.bytes();
    if (!bytes[161] && op >= 2) {
      this.history = [...this.history, outcome(bytes.subarray(115, 153))];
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
    if (op !== 1 && !bytes[161]) this.deadline = Date.now() + 30000;
    return this.read();
  }
  private bytes() {
    // The first 161 bytes retain the original state, clue, outcome and final
    // colours. The extension holds the Practice prompt and public duel record.
    return Buffer.from(this.engine.memory.buffer, this.engine.buffer(), 201);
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
      history: this.history,
      practice: {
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
export async function create(wallet: Wallet) {
  const nonce = crypto.getRandomValues(new BigUint64Array(1))[0];
  const c = new Client(wallet, deriveVault(wallet.publicKey, nonce), base);
  await c.l1("create_match", { nonce });
  return c;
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
export async function readLive(c: Client) {
  const v = await c.lobby(),
    seat = v.players.findIndex((p: PublicKey) => p.equals(c.key)),
    onBase =
      v.stage !== 4 ||
      (await base.getAccountInfo(c.arena))?.owner.equals(PROGRAM);
  const g = await c.game(onBase);
  let snap: Snapshot | undefined;
  if (g.state.length) {
    const s = state(g.state),
      history: Result[] = [];
    for (let i = 0; i < g.outcomes.length; i += 38)
      history.push(outcome(g.outcomes.subarray(i, i + 38)));
    let scan: Radar | undefined;
    if (!onBase && seat >= 0) {
      const p = await account(await c.er(), slotOf(c.vault, seat), "Pocket");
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
    snap = {
      s,
      history,
      seat,
      deadline: Number(g.deadline) * 1000,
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
    else if (g.locked === snap?.s.alive)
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
  const records = await base.getProgramAccounts(PROGRAM, {
    filters: [{ dataSize: 576 }, { memcmp: { offset: 49, bytes: "1" } }],
  });
  return records.map((r) => r.pubkey);
}
export const verifyLive = (c: Client) => verify(base, c.vault);
