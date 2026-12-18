import { test } from "node:test";
import assert from "node:assert/strict";
import { PublicKey } from "@solana/web3.js";
import {
  active,
  rank,
  moves,
  state,
  seats,
  slotOf,
  intactTiles,
  outcome,
  STAKE,
} from "../../packages/sdk/src/index.ts";
import { replay } from "../../packages/verifier/src/index.ts";
import { MatchVM } from "./vm.ts";

test("partial lobby refunds once, preserves rent and refuses substitution", () => {
  const m = new MatchVM(),
    svm = m.svm;
  const rent = svm.getBalance(m.vault);
  m.join(0);
  m.join(0, true);
  m.join(1);
  assert.equal(svm.getBalance(m.vault), rent! + BigInt(2 * STAKE));
  m.call("cancel_match", 0, {}, true);
  m.call("lock_roster", 0, {}, true);
  m.advance(300);
  m.join(2, true);
  m.call("cancel_match");
  m.call("claim_refund", 3, {}, true);
  m.call("claim_winnings", 0, {}, true);
  m.call("claim_refund");
  m.call("claim_refund", 0, {}, true);
  m.call("close_match", 0, {}, true);
  m.call("claim_refund", 1);
  m.call("close_match");
  assert.equal(svm.getBalance(m.vault), rent);
});
test("forged VRF identity and late setup rejected", () => {
  const m = new MatchVM();
  for (const i of seats) m.join(i);
  m.call("lock_roster");
  m.call(
    "fulfill_randomness",
    0,
    { randomness: Array(32).fill(1) },
    true,
    (ix) => {
      ix.keys[0].pubkey = m.players[0].publicKey;
    },
  );
  m.advance(121);
  m.call("cancel_match");
  for (const i of seats) m.call("claim_refund", i);
  assert.equal(Number(m.lobby().liability), 0);
});
test("invalid signer, account swap, overspend, stale turn, duplicate Radar, early timeout", async () => {
  const m = new MatchVM();
  await m.prepare(0);
  m.call("scan", 1, { seat: 0, turn: 1, origin: 0 }, true);
  m.call("scan", 0, { seat: 0, turn: 1, origin: 0 }, true, (ix) => {
    ix.keys[3].pubkey = slotOf(m.vault, 1);
  });
  m.call("scan", 0, { seat: 0, turn: 1, origin: 4 }, true);
  m.call("scan", 0, { seat: 0, turn: 1, origin: 0 });
  m.call("scan", 0, { seat: 0, turn: 1, origin: 0 }, true);
  const a = { seat: 0, turn: 1, tiles: rank(1048575, [1]), bid: 1 };
  m.call("submit_landing", 0, { ...a, bid: 4 }, true);
  m.call("submit_landing", 0, { ...a, turn: 2 }, true);
  m.call("submit_landing", 0, a);
  m.call("submit_landing", 0, a, true);
  m.call("resolve_turn", 0, { turn: 1 }, true);
  m.call("resolve_timeout", 0, { turn: 1 }, true);
  m.advance(30);
  m.call("resolve_timeout", 3, { turn: 1 });
  m.call("resolve_timeout", 3, { turn: 1 }, true);
  m.call("cancel_match", 0, {}, true);
  m.call("finalize_settlement", 0, {}, true);
});
test("six signers, natural progression, provisional ledger, final replay and claims", async () => {
  let quiet = false,
    landing = false,
    waves = false,
    collapse = false,
    greenDeath = false,
    finalTie = false;
  for (let seed = 1; seed <= 48; seed++) {
    const m = new MatchVM();
    await m.prepare(seed);
    m.call("scan", 0, { seat: 0, turn: 1, origin: 0 });
    while (m.game().phase < 3) {
      const g = m.game(),
        s = state(g.state);
      const live = seats.filter((i) => active(s.alive, i));
      for (const i of live) {
        const common = { seat: i, turn: s.turn };
        if (s.phase === 1) {
          const legal = intactTiles(s.intact);
          m.call("submit_landing", i, {
            ...common,
            tiles: rank(s.intact, [s.turn === 1 ? 0 : legal[i % legal.length]]),
            bid: Math.min(i % 4, s.credits[i]),
          });
        } else {
          collapse = true;
          const options = moves(s.pos[i], active(s.stayed, i), s.intact, 0);
          m.call("submit_collapse", i, {
            ...common,
            ...options[(seed + i) % options.length],
          });
        }
      }
      m.call("resolve_turn", 5, { turn: s.turn });
      const next = m.game(),
        o = outcome(next.outcomes.subarray(-38));
      quiet ||= s.turn === 1 && !o.red;
      landing ||= s.phase === 1 && next.phase === 3;
      finalTie ||= !!o.tied && next.phase === 3 && live.length === 2;
      greenDeath ||= !!(o.eliminated & o.paid) && o.share > 0;
      waves ||= s.phase === 2 && intactTiles(o.red).length > 1;
    }
    m.call("finish_match");
    m.call("finalize_settlement");
    m.call("finalize_settlement", 0, {}, true);
    const g = m.game(),
      v = m.lobby(),
      first = replay(m.vault, v, g);
    assert.equal(first.unclaimed, 6 * STAKE);
    const altered = Buffer.from(g.disclosure);
    altered[274 + 127] ^= 1;
    assert.throws(
      () => replay(m.vault, v, { ...g, disclosure: altered }),
      /Turn 1/,
    );
    const forged = Buffer.from(g.disclosure);
    forged[0] ^= 1;
    assert.throws(
      () => replay(m.vault, v, { ...g, disclosure: forged }),
      /Secret mismatch/,
    );
    for (const i of seats) {
      m.call("claim_winnings", i);
      m.call("claim_winnings", i, {}, true);
    }
    m.call("close_match");
    assert.equal(replay(m.vault, m.lobby(), g).unclaimed, 0);
    if (quiet && landing && collapse && waves && greenDeath && finalTie) break;
  }
  assert.deepEqual(
    { quiet, landing, collapse, waves, greenDeath, finalTie },
    {
      quiet: true,
      landing: true,
      collapse: true,
      waves: true,
      greenDeath: true,
      finalTie: true,
    },
  );
});

test("session signs for one seat, cannot claim, and can be revoked", async () => {
  const m = new MatchVM();
  await m.prepare(2);
  const k = (await import("@solana/web3.js")).Keypair.generate();
  m.svm.airdrop(k.publicKey, 10000000n);
  m.players.push(k);
  m.call("authorize_session", 1, { seat: 0, session: k.publicKey }, true);
  m.call("authorize_session", 0, { seat: 0, session: k.publicKey });
  m.call("scan", 6, { seat: 1, turn: 1, origin: 0 }, true);
  m.call("scan", 6, { seat: 0, turn: 1, origin: 0 });
  m.call("authorize_session", 6, { seat: 0, session: k.publicKey }, true);
  m.call("authorize_session", 0, { seat: 0, session: PublicKey.default });
  m.call(
    "submit_landing",
    6,
    { seat: 0, turn: 1, tiles: rank(1048575, [1]), bid: 0 },
    true,
  );
  while (m.game().phase !== 3) {
    m.advance(31);
    m.call("resolve_timeout", 0, { turn: m.game().turn });
  }
  m.call("finish_match");
  m.call("finalize_settlement");
  m.call("claim_winnings", 6, {}, true);
});
