import {
  Client,
  viewV2,
  sleep,
  state,
  DEVNET,
  coder,
  V4,
} from "../../../packages/sdk/src/index.ts";
import { Keypair, PublicKey, Connection } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

export function signer(
  path = process.env.WIZARD_WALLET ?? homedir() + "/.config/solana/id.json",
) {
  return Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))),
  );
}
export async function step(
  c: Client,
  lobby?: Awaited<ReturnType<Client["lobby"]>>,
) {
  const v = lobby ?? (await c.lobby());
  const expired = (d: any) => Date.now() / 1000 >= Number(d);
  if (v.stage === 0 && v.count === 6) return c.l1("lock_roster");
  if (v.stage < 4 && expired(v.deadline)) return c.l1("cancel_match");
  if (v.stage === 1) return c.l1("request_randomness");
  if (v.stage === 3) return c.l1("delegate_match");
  if (v.stage === 4) {
    const info = await c.base.getAccountInfo(c.arena);
    if (info?.owner.equals(c.program)) {
      const g = await c.game(true);
      if (g.phase === 4) return c.l1("finalize_settlement");
      if (g.phase === 5) return c.l1("cancel_match");
      return;
    }
    const g = await c.game();
    if (g.phase === 0) {
      if (expired(g.deadline)) return c.play("abort_setup");
      for (let index = 0; index < 7; index++)
        if (!(g.opened & (1 << index)))
          return c.play("open_private", { index });
      if (g.received === 63) return c.play("initialize_board");
    } else if (g.phase === 1 || g.phase === 2) {
      if (g.version >= 2) {
        const view = viewV2(g.state);
        if (
          view.required === g.locked ||
          Date.now() + (await c.rollupDrift()) >= Number(g.deadline) * 1000
        )
          return c.advanceV2(g.turn, view.step);
        return;
      }
      if (state(g.state).alive === g.locked)
        return c.play("resolve_turn", { turn: g.turn });
      if (expired(g.deadline))
        return c.play("resolve_timeout", { turn: g.turn });
    } else if (g.phase === 3) return c.play("finish_match");
    else if (g.phase === 4 || g.phase === 5) return c.play("commit_result");
  }
  if ([5, 6].includes(v.stage) && Number(v.liability) === 0)
    return c.l1("close_match");
}
export async function watch(c: Client, pauseForClaims = false) {
  let delay = 1000;
  while (true) {
    try {
      const lobby = await c.lobby();
      if (lobby.stage === 7) return;
      if (
        pauseForClaims &&
        [5, 6].includes(lobby.stage) &&
        Number(lobby.liability) > 0
      )
        return;
      const sig = await step(c, lobby);
      if (sig) console.log(String(c.vault), sig);
      delay = sig ? 240 : lobby.stage === 4 ? 480 : 2400;
    } catch (err) {
      console.warn(
        "Rechecking state",
        String(err).replace(/token=[^ &]+/g, "token=…"),
      );
      delay = Math.min(delay * 2, 12000);
    }
    await sleep(delay);
  }
}
export async function discoverReadyVaults(base: Connection) {
  const records = await base.getProgramAccounts(V4, {
    filters: [{ dataSize: 576 }, { memcmp: { offset: 48, bytes: "5" } }],
  });
  return records.flatMap(({ pubkey, account }) => {
    const vault = coder.accounts.decode("Vault", account.data);
    if (vault.version !== 4 || vault.stage >= 7) return [];
    if (
      vault.stage === 0 &&
      vault.count < 6 &&
      (!vault.count || Number(vault.deadline) * 1000 > Date.now())
    )
      return [];
    if (vault.stage >= 5 && Number(vault.liability) > 0) return [];
    return [pubkey];
  });
}

async function supervise(base: Connection, payer: Keypair) {
  const active = new Set<string>();
  while (true) {
    try {
      for (const vault of await discoverReadyVaults(base)) {
        const id = vault.toBase58();
        if (active.has(id)) continue;
        active.add(id);
        console.log("Watching v4 match", id);
        void watch(new Client(payer, vault, base, V4), true)
          .catch(() => console.warn("Match watcher stopped", id))
          .finally(() => active.delete(id));
      }
    } catch {
      console.warn("Devnet discovery unavailable. Retrying in five seconds.");
    }
    await sleep(5000);
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.argv[2]) throw Error("Supply at least one match PDA");
  const base = new Connection(DEVNET, "confirmed"),
    payer = signer();
  if (
    (await base.getGenesisHash()) !==
    "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
  )
    throw Error("Devnet required");
  if (process.argv.length === 3 && process.argv[2] === "--discover") {
    await supervise(base, payer);
  } else
    await Promise.all(
      process.argv
        .slice(2)
        .map((id) => watch(new Client(payer, new PublicKey(id), base))),
    );
}
