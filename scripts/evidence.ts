import { Connection, PublicKey } from "@solana/web3.js";
import {
  PROGRAM,
  V3,
  V4,
  LEGACY,
  DEVNET,
  arenaOf,
  coder,
  outcome,
  active,
  intactTiles,
} from "../packages/sdk/src/index.ts";
import { replay } from "../packages/verifier/src/index.ts";
import { writeFileSync } from "node:fs";
const c = new Connection(DEVNET, "confirmed");
for (const key of process.argv.slice(2)) {
  const id = new PublicKey(key);
  const vault = await c.getAccountInfo(id),
    program = vault?.owner.equals(V4)
      ? V4
      : vault?.owner.equals(V3)
        ? V3
        : vault?.owner.equals(LEGACY)
          ? LEGACY
          : PROGRAM,
    game = await c.getAccountInfo(arenaOf(id, program));
  if (!vault?.owner.equals(program) || !game?.owner.equals(program))
    throw Error("Expected returned program-owned accounts");
  const v = coder.accounts.decode("Vault", vault.data),
    g = coder.accounts.decode("Arena", game.data);
  if (v.stage !== 7 || v.claimed !== 63 || Number(v.liability) !== 0)
    throw Error("Match not closed with six claims");
  const data = {
    id: key,
    vault: vault.data.toString("base64"),
    arena: game.data.toString("base64"),
  };
  if (g.phase === 5) {
    console.log(key, "Setup refund", v.due.map(Number));
  } else {
    const result = replay(id, v, g);
    console.log(key, "Winners", result.champions, result.lamports);
    let phase = "land",
      n = 6,
      b = 20;
    for (let i = 0; i < result.turns; i++) {
      const start = (g.version >= 3 ? 105 : g.version === 2 ? 62 : 38) * i,
        o = outcome(g.outcomes.subarray(start, start + 38)),
        auto =
          g.disclosure[
            g.version >= 2
              ? g.disclosure.length - 220 * (result.turns - i) + 192
              : 274 + i * 165 + 126
          ];
      console.log(
        i + 1,
        phase,
        "red",
        intactTiles(o.red).length,
        "auto",
        auto,
        "paid on death",
        o.eliminated & o.paid,
        "share",
        o.share,
        "tie",
        o.tied,
      );
      n -= intactTiles(o.eliminated).length;
      b -= intactTiles(o.spent).length;
      if (b <= 2 * n - 1) phase = "collapse";
    }
  }
  writeFileSync("tests/fixtures/" + key + ".json", JSON.stringify(data) + "\n");
}
