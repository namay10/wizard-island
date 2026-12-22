import {
  Client,
  V4,
  DEVNET,
  NONE,
  deriveVault,
  send,
  account,
  slotOf,
  moves,
  active,
  intactTiles,
  state,
  seats,
  sleep,
  rank,
} from "../../../packages/sdk/src/index.ts";
import { demoMove } from "./autoplay.ts";
import {
  viewV2,
  region,
  accepts,
  excluded,
  seconds,
  steps,
  spells,
} from "../../../packages/sdk/src/v2.ts";
import { verify } from "../../../packages/verifier/src/index.ts";
import { signer, step } from "../../keeper/src/index.ts";
import {
  Keypair,
  PublicKey,
  Connection,
  SystemProgram,
  SendTransactionError,
} from "@solana/web3.js";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";

const base = new Connection(DEVNET, "confirmed"),
  dir = process.env.WIZARD_DIR ?? ".wallets";
function save(path: string, data: string | Buffer) {
  writeFileSync(path, data, { mode: 0o600, flag: "wx" });
}
function localKey(i: number) {
  const file = dir + "/seat-" + i + ".json";
  if (!existsSync(file))
    save(file, JSON.stringify([...Keypair.generate().secretKey]));
  return signer(file);
}
function secret(c: Client) {
  const file = dir + "/" + c.vault + "-" + c.key + ".bin";
  if (!existsSync(file)) save(file, randomBytes(32));
  return readFileSync(file);
}
async function create(wallet: Keypair) {
  const nonce = randomBytes(8).readBigUInt64LE();
  const c = new Client(
    wallet,
    deriveVault(wallet.publicKey, nonce, V4),
    base,
    V4,
  );
  const config = await account(
    base,
    PublicKey.findProgramAddressSync([Buffer.from("config")], V4)[0],
    "GameConfig",
    V4,
  );
  if (
    config.version !== 4 ||
    config.demo_ties !== false ||
    Number(config.stake) !== 10_000_000
  )
    throw Error("Last Curse v4 unavailable");
  console.log("Pending vault", String(c.vault));
  console.log("Match", String(c.vault), await c.l1("create_v4", { nonce }));
  return c;
}
async function until<T>(
  read: () => Promise<T>,
  accept: (v: T) => boolean,
  ms = 45000,
): Promise<T> {
  const end = Date.now() + ms;
  let last = "predicate unsatisfied";
  do {
    try {
      const value = await read();
      if (accept(value)) return value;
    } catch (e) {
      last = String(e);
    }
    await sleep(800);
  } while (Date.now() < end);
  throw Error("Timed out — " + last);
}
async function privacy(cs: Client[]) {
  const owner = cs[0],
    other = await cs[1].er(),
    board = slotOf(owner.vault, 6, owner.program),
    pocket = slotOf(owner.vault, 0, owner.program);
  const own = await account(await owner.er(), pocket, "Pocket", owner.program);
  if (!own) throw Error("Missing owner access");
  const reads = await Promise.all([
    other.getAccountInfo(board),
    other.getAccountInfo(pocket),
    base.getAccountInfo(board),
    base.getAccountInfo(pocket),
  ]);
  if (reads.some((r) => r?.data.length))
    throw Error("Privacy gate failed — unexpected readable account");
  console.log("Private account checks passed");
}
async function traceCheck(c: Client, sig: string, payload: Buffer) {
  const conn = await c.er(),
    t = await conn.getTransaction(sig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
  if (!t) {
    console.log("Peer cannot retrieve this transaction");
    return;
  }
  const leaked = JSON.stringify(t);
  const bs58 = (await import("@coral-xyz/anchor")).utils.bytes.bs58;
  const message = t.transaction.message as any;
  const bytes = (message.compiledInstructions ?? []).map((x: any) =>
    Buffer.from(x.data),
  );
  if (
    bytes.some((b: Buffer) => b.includes(payload)) ||
    [
      payload.toString("hex"),
      payload.toString("base64"),
      bs58.encode(payload),
    ].some((x) => leaked.includes(x))
  )
    throw Error("Privacy gate failed — peer can read instruction");
}
// Exercise simultaneous waves and ties using only public legal previews.
// Each bot tries to meet the others in the same airspace and break a distinct tile.
function groupMoves(s: ReturnType<typeof state>) {
  const live = seats.filter((i) => active(s.alive, i));
  const options = live.map((i) =>
    moves(s.pos[i], active(s.stayed, i), s.intact, 0),
  );
  const chosen = new Map<number, { dest: number; target: number }>(),
    targets = new Set<number>();
  const dest = Array.from({ length: 20 }, (_, i) => i).sort(
    (a, b) =>
      options.filter((list) => list.some((m) => m.dest === b)).length -
      options.filter((list) => list.some((m) => m.dest === a)).length,
  )[0];
  live.forEach((i, j) => {
    const list = options[j];
    // Cover the largest possible number of intact tiles, including a rival's location.
    const prior = [...targets];
    const pick =
      list.find((m) => prior.includes(m.dest) && !targets.has(m.target)) ??
      list.find((m) => m.dest === dest && !targets.has(m.target)) ??
      list.find((m) => !targets.has(m.target)) ??
      list.find((m) => m.dest === dest) ??
      list[0];
    chosen.set(i, pick);
    targets.add(pick.target);
  });
  return chosen;
}
async function playRound(cs: Client[], g: any, keeper: Client) {
  const er = cs[0],
    v = viewV2(g.state),
    s = state(g.state),
    deadline = Number(g.deadline) * 1000 - (await er.rollupDrift());
  console.log(
    "Round",
    s.turn,
    steps[v.step],
    v.offer.map((i) => spells[i]),
  );
  if (v.ready !== v.required && Date.now() < deadline - 250) {
    await sleep(
      Math.max(0, deadline - seconds(v.step) * 1000 - Date.now() + 200),
    );
    await Promise.all(
      cs.map(async (x, i) => {
        if (
          !active(v.required, i) ||
          active(v.ready, i) ||
          (process.env.OFFLINE_SEAT === String(i) && s.turn === 1)
        )
          return;
        for (let j = 0; j < 3 && Date.now() < deadline - 250; j++) {
          // These decisions use only public facts. Avoid an extra round trip
          // during short signal, sword and retreat windows.
          const p =
            v.step >= 8 || v.step === 4 || v.step === 6
              ? undefined
              : await account(
                  await x.er(),
                  slotOf(x.vault, i, x.program),
                  "Pocket",
                  x.program,
                );
          const own = p?.turn === g.turn ? viewV2(g.state, p.action) : v;
          const [op, args] = demoMove(
            s,
            own,
            i,
            process.env.GROUP_BOTS === "1",
          );
          if (g.version === 4 && v.step === 8) {
            const available = intactTiles(s.intact);
            args.push(available[(s.turn + i) % available.length]);
          }
          let sig: string;
          try {
            sig = await x.moveV2(i, s.turn, v.step, op, args);
          } catch (e) {
            // A timed choice may cross the ER clock boundary in flight. Only
            // retry explicit preflight rejections, never an ambiguous signature.
            if (
              !(e instanceof SendTransactionError) ||
              !String(e).includes("0x1777")
            )
              throw e;
            if (Date.now() >= deadline - 1500) {
              console.log("Window expired. Using automatic choice", i);
              break;
            }
            await sleep(450);
            continue;
          }
          if (
            g.version >= 3 &&
            (v.step === 8 || v.step === 10) &&
            i === seats.find((j) => active(v.required, j))
          ) {
            const resumed = await new Client(
              x.wallet,
              x.vault,
              x.base,
            ).resume();
            if (
              resumed.seat !== i ||
              resumed.turn !== s.turn ||
              resumed.arcana?.step !== v.step ||
              resumed.arcana.storm?.choice !== args[0] ||
              (g.version === 4 &&
                v.step === 8 &&
                resumed.arcana.ranking[0] !== args[1]) ||
              !active(resumed.locked, i)
            ) {
              throw Error("Private Collapse reconnect mismatch");
            }
            console.log(
              "Fresh connection restored the locked decision",
              s.turn,
              v.step,
            );
          }
          if (op === 9 && i === 0 && s.turn === 1) {
            const resumed = await new Client(
              x.wallet,
              x.vault,
              x.base,
            ).resume();
            if (
              !resumed.arcana ||
              resumed.seat !== i ||
              !active(resumed.locked, i) ||
              resumed.arcana.spell !== own.spell ||
              resumed.arcana.ranking.join() !== args.join() ||
              resumed.arcana.result.join() !== own.result.join()
            )
              throw Error("Reconnect receipt mismatch");
            console.log(
              "Fresh connection restored private receipt, pin and backups",
            );
            await traceCheck(cs[1], sig, Buffer.from(args));
            await privacy(cs);
          }
          if (op >= 9) break;
        }
      }),
    );
  }
  const latest = await er.game();
  if (
    latest.turn !== g.turn ||
    latest.state[76] !== v.step ||
    latest.phase >= 3
  )
    return latest;
  if (latest.locked !== v.required)
    await sleep(Math.max(0, deadline - Date.now() + 1100));
  if (process.env.KEEPER_TEST) {
    const sig = await step(keeper);
    if (!sig)
      throw Error("Keeper failed to advance a completed or expired step");
    console.log("Keeper advanced", sig);
  } else console.log("Advance", await er.advanceV2(s.turn, v.step));
  return er.game();
}
async function demo(previous?: string, refund = false) {
  const sponsor = signer(),
    wallets = seats.map(localKey);
  const c = previous
    ? new Client(sponsor, new PublicKey(previous), base)
    : await create(sponsor);
  writeFileSync(dir + "/latest", String(c.vault), { mode: 0o600 });
  const cs = wallets.map((w) => new Client(w, c.vault, base));
  let v = await c.lobby();
  for (const x of cs) x.program = c.program;
  if (v.version !== 4 || !c.program.equals(V4))
    throw Error("Unexpected rules version");
  if (
    v.stage < 4 &&
    !(v.stage === 0 && v.count === 6) &&
    Number(v.deadline) * 1000 <= Date.now()
  ) {
    console.log("Cancel expired setup", await c.l1("cancel_match"));
    v = await c.lobby();
  }
  if (v.stage === 0) {
    const balances = await base.getMultipleAccountsInfo(cs.map((x) => x.key));
    const funding = cs.flatMap((x, i) =>
      (balances[i]?.lamports ?? 0) < 11_000_000
        ? [
            SystemProgram.transfer({
              fromPubkey: c.key,
              toPubkey: x.key,
              lamports: 12_000_000 - (balances[i]?.lamports ?? 0),
            }),
          ]
        : [],
    );
    if (funding.length)
      console.log("Funding", await send(base, sponsor, ...funding));
    for (const [i, x] of cs.entries())
      if (!v.players.some((p: PublicKey) => p.equals(x.key)))
        console.log("Deposit", i, await x.join(secret(x)));
    console.log("Lock", await c.l1("lock_roster"));
    v = await c.lobby();
  }
  if (v.stage === 1) {
    console.log("Request VRF", await c.l1("request_randomness"));
    v = await c.lobby();
  }
  if (v.stage === 2)
    v = await until(
      () => c.lobby(),
      (v) => v.stage === 3,
      110000,
    );
  if (v.stage === 3) {
    console.log("Callback", Buffer.from(v.vrf).toString("hex"));
    console.log("Delegate", await c.l1("delegate_match"));
    v = await c.lobby();
  }
  const er = cs[0];
  if (
    v.stage === 4 &&
    !(await base.getAccountInfo(c.arena))?.owner.equals(c.program)
  ) {
    await Promise.all(cs.map((x) => x.er()));
    let g = await until(
      () => er.game(),
      (g) => g.deadline.toNumber() > 0,
    );
    if (g.phase === 0 && Number(g.deadline) * 1000 > Date.now() && !refund) {
      for (let index = 0; index <= 6; index++)
        if (!active(g.opened, index))
          console.log(
            "Permission",
            index,
            await er.play("open_private", { index }),
          );
      await privacy(cs);
      for (const [i, x] of cs.entries())
        if (!active(g.received, i)) {
          const sig = await x.reveal(secret(x));
          console.log("Secret accepted", i, sig);
          if (i === 0) await traceCheck(cs[1], sig, secret(x));
        }
      if (process.env.SESSION_TEST)
        console.log("Authorized", await er.authorize(0));
      console.log("Board", await er.play("initialize_board"));
      g = await er.game();
    } else if (g.phase === 0) {
      await sleep(Math.max(0, Number(g.deadline) * 1000 - Date.now() + 1800));
      console.log("Abort", await er.play("abort_setup"));
      g = await er.game();
    }
    while (g.phase === 1 || g.phase === 2) {
      if (g.version >= 2) {
        g = await playRound(cs, g, c);
        continue;
      }
      const s = state(g.state),
        turn = s.turn;
      console.log(
        "Turn",
        turn,
        s.phase === 1 ? "landing" : "collapse",
        s.alive,
        s.credits,
      );
      if (Date.now() < Number(g.deadline) * 1000 - 2000) {
        if (turn === 1 && !active(g.locked, 0) && !process.env.RADAR_BOTS) {
          const own = await er.resume();
          if (!own.radar) {
            const sig = await er.scan(0, turn, 0);
            console.log("Radar", sig);
            await privacy(cs);
          }
        }
        const live = seats.filter(
          (i) => active(s.alive, i) && !active(g.locked, i),
        );
        await Promise.all(
          live.map(async (i) => {
            if (process.env.OFFLINE_SEAT === String(i) && turn === 1) return;
            const x = cs[i],
              legal = intactTiles(s.intact);
            if (s.phase === 1) {
              let pin = turn === 1 ? 0 : legal[(turn + i) % legal.length];
              if (turn === 1 && process.env.RADAR_BOTS) {
                const origin = [0, 2, 10, 12, 3, 13][i];
                if (!(await x.resume()).radar) await x.scan(i, turn, origin);
                const clue = (await x.resume()).radar!;
                pin = clue.found ? [4, 9, 14, 19, 5, 15][i] : origin;
              }
              const sig = await x.land(
                i,
                turn,
                s.intact,
                Math.min(i % 4, s.credits[i]),
                [pin],
              );
              if (turn === 1 && i === 0) {
                await traceCheck(
                  cs[1],
                  sig,
                  Buffer.from(rank(s.intact, [pin])),
                );
                await privacy(cs);
              }
            } else {
              const options = moves(s.pos[i], active(s.stayed, i), s.intact, 0);
              const a = process.env.GROUP_BOTS
                ? groupMoves(s).get(i)!
                : options[(i + turn) % options.length];
              await x.cast(i, turn, a.dest, a.target);
            }
          }),
        );
      }
      const locked = (await er.game()).locked;
      if (locked !== s.alive)
        await sleep(Math.max(0, Number(g.deadline) * 1000 - Date.now() + 1600));
      console.log(
        "Resolved",
        await er.play(locked === s.alive ? "resolve_turn" : "resolve_timeout", {
          turn,
        }),
      );
      g = await er.game();
    }
    if (g.phase === 3) console.log("Disclosed", await er.play("finish_match"));
    console.log("Return", await er.play("commit_result"));
    await until(
      () => c.game(true),
      (g) => [4, 5].includes(g.phase),
      90000,
    );
  }
  v = await c.lobby();
  if (v.stage === 4) {
    console.log("Reconcile", await step(c));
    v = await c.lobby();
  }
  if (v.stage === 5 || v.stage === 6) {
    if (v.stage === 6) console.log(await verify(base, c.vault));
    for (const [i, x] of cs.entries())
      if (!active(v.claimed, i) && v.players[i].equals(x.key)) {
        const before = await base.getBalance(x.key);
        const sig = await x.l1(
          v.stage === 5 ? "claim_refund" : "claim_winnings",
        );
        const after = await base.getBalance(x.key);
        console.log("Claim", i, Number(v.due[i]), "net", after - before, sig);
      }
    console.log("Close", await c.l1("close_match"));
  }
  if ((await c.game(true)).phase === 4)
    console.log(await verify(base, c.vault));
}
function tile(input: string) {
  const match = /^([a-e])([1-4])$/i.exec(input);
  if (match)
    return (Number(match[2]) - 1) * 5 + "ABCDE".indexOf(match[1].toUpperCase());
  if (!/^(?:[0-9]|1[0-9])$/.test(input))
    throw Error("Use a coordinate A1 to E4 or an integer 0 to 19");
  return Number(input);
}
async function main() {
  const [cmd, id, ...args] = process.argv.slice(2);
  if (!cmd || cmd === "help") {
    console.log(
      "demo-v4 [PDA] | refund-demo-v4 [PDA] | create-v4 | move TILE [PREDICT_RED] | spell KIND TILE... | declare bless|curse | pin TILE... | respond retreat|duel|TILE|POWER | join | reveal | status | scan TILE | land BID TILE... | cast DEST TILE|hold | tick | claim | refund | verify. Supply match PDA immediately after each player command.",
    );
    return;
  }
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (
    (await base.getGenesisHash()) !==
    "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
  )
    throw Error("Devnet required");
  if (["demo-v4", "demo", "refund-demo-v4", "refund-demo"].includes(cmd))
    return demo(id, cmd.startsWith("refund-"));
  if (cmd === "create" || cmd === "create-v4") {
    await create(signer());
    return;
  }
  if (/^(create|demo|refund-demo)-v/.test(cmd))
    throw Error("Only v4 is available on Devnet.");
  const vault = new PublicKey(id);
  if (cmd === "verify") return console.log(await verify(base, vault));
  const c = new Client(signer(), vault, base);
  const recorded = await c.lobby();
  if (
    (!c.program.equals(V4) || recorded.version !== 4) &&
    !["status", "refund", "claim", "tick"].includes(cmd)
  )
    throw Error("This release is retired. Use a v4 match.");
  if (cmd === "join") return console.log(await c.join(secret(c)));
  if (cmd === "reveal") return console.log(await c.reveal(secret(c)));
  if (cmd === "tick") return console.log(await step(c));
  if (cmd === "claim" || cmd === "refund")
    return console.log(
      await c.l1(cmd === "claim" ? "claim_winnings" : "claim_refund"),
    );
  const r = await c.resume();
  if (cmd === "status") return console.log(r);
  if (r.arcana && r.state) {
    const v = r.arcana,
      s = r.state;
    const play = async (op: number, input: number[]) =>
      console.log(await c.moveV2(r.seat, r.turn, v.step, op, input));
    if (v.storm && v.step >= 8) {
      const word = args[0];
      if (v.step === 8 && cmd === "move") {
        if (args.length > 1 && !c.program.equals(V4))
          throw Error("Predictions require v4");
        return play(
          10,
          args.length > 1 ? [tile(word), tile(args[1])] : [tile(word)],
        );
      }
      if (v.step === 9 && cmd === "smash")
        return play(10, [word === "hold" ? 20 : tile(word)]);
      if (v.step >= 10) {
        const signal = v.step % 2 === 0;
        const pick = (signal ? ["left", "right"] : ["keep", "flip"]).indexOf(
          word,
        );
        if (pick !== -1 && cmd === (signal ? "signal" : "feint"))
          return play(10, [pick]);
      }
      throw Error("Expected " + steps[v.step] + " action");
    }
    if (cmd === "spell" || cmd === "scan") {
      const kind =
        cmd === "scan"
          ? 0
          : spells.findIndex(
              (name) => name.toLowerCase() === args[0]?.toLowerCase(),
            );
      const targets = (cmd === "scan" ? args : args.slice(1)).map(tile);
      if (kind < 0 || !v.offer.includes(kind))
        throw Error("Choose an offered spell by name");
      if (
        targets.length !== [1, 1, 1, 3, 2, 1, 1, 0][kind] ||
        targets.some((t) => !accepts(kind, t, s.intact))
      )
        throw Error("Invalid spell targets");
      if (kind === 0 || kind === 5) targets[0] = region(targets[0]);
      return play(kind, targets);
    }
    if (cmd === "declare" && ["bless", "curse"].includes(args[0]))
      return play(8, [Number(args[0] === "bless")]);
    if (cmd === "pin" && args.length && v.step === 1) {
      const coords = args.map(tile);
      if (coords.some((t) => excluded(v).includes(t)))
        throw Error("Forbidden Knowledge excludes both tiles this turn");
      return play(9, rank(s.intact, coords));
    }
    if (cmd === "respond") {
      if (v.step === 4 && ["retreat", "duel"].includes(args[0]))
        return play(10, [Number(args[0] === "duel")]);
      if (v.step === 6 && /^[0-5]$/.test(args[0]))
        return play(10, [Number(args[0])]);
      if (v.step === 5 || v.step === 7) return play(10, [tile(args[0])]);
    }
    if (cmd === "cast" && v.step === 2)
      return play(9, [
        tile(args[0]),
        args[1] === "hold" ? NONE : tile(args[1]),
      ]);
    throw Error("Unavailable v2 action for " + steps[v.step]);
  }
  if (cmd === "scan")
    return console.log(
      await c.scan(r.seat, r.turn, tile(args[0])),
      (await c.resume()).radar,
    );
  if (cmd === "land" && (!/^[0-3]$/.test(args[0]) || !args[1]))
    throw Error("Supply a bid from 0 to 3 and a primary tile");
  if (cmd === "land" && r.state)
    return console.log(
      await c.land(
        r.seat,
        r.turn,
        r.state.intact,
        +args[0],
        args.slice(1).map(tile),
      ),
    );
  if (cmd === "cast")
    return console.log(
      await c.cast(
        r.seat,
        r.turn,
        tile(args[0]),
        args[1] === "hold" ? NONE : tile(args[1]),
      ),
    );
  throw Error("Unknown command or unavailable phase");
}
main().catch((e) => {
  console.error(String(e).replace(/token=[^ &]+/g, "token=…"));
  if (e instanceof SendTransactionError) console.error(e.logs?.slice(-12));
  process.exitCode = 1;
});
