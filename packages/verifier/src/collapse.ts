// Independent rules-3 replay. Derive all geometry, eliminations, duel scores
// and automatic decisions from the transcript; never trust UI predictions.
import { Buffer } from "buffer";
import type { state, outcome } from "../../sdk/src/index.ts";
const cells = Array.from({ length: 20 }, (_, i) => i);
const has = (m: number, i: number) => !!(m & (1 << i));
const d = (a: number, b: number) =>
  ((a % 5) - (b % 5)) ** 2 + (Math.floor(a / 5) - Math.floor(b / 5)) ** 2;
const steps = (a: number, b: number) =>
  Math.max(
    Math.abs((a % 5) - (b % 5)),
    Math.abs(Math.floor(a / 5) - Math.floor(b / 5)),
  );
const blank = () => {
  const r = Buffer.alloc(43, 255);
  r.fill(0, 23, 37);
  return r;
};
const bit = (n: number) => 1 << n;
const check = (ok: unknown, why: string) => {
  if (!ok) throw Error("Collapse replay · " + why);
};
type Game = ReturnType<typeof state>;
export class CollapseReplay {
  constructor(private readonly guardian = false) {}
  landings: number[] = [];
  shared = false;
  order: number[] = [];
  held = 0;
  finished(view: Uint8Array) {
    // A settled game has no pending wave, order, Hold, signal or personal choice.
    const empty = Buffer.alloc(95);
    empty.fill(255, 0, 6); // order
    empty.set(blank(), 8);
    empty.fill(255, 51, 57); // no pending assignments
    empty.fill(255, 83, 89); // no pending victims
    empty.set([255, 0, 0, 2, 2, 255], 89);
    check(empty.equals(view.subarray(125)), "pending state after victory");
  }
  landing(log: Buffer, reported: Buffer) {
    const expected = blank();
    for (let i = 0; i < 6; i++) {
      const start = 126 + 7 * i;
      if (log[start] === 6)
        expected[37 + i] = log[start + 1] + (log[start + 2] ? 0 : 20);
    }
    check(expected.equals(reported), "public prophecies");
  }
  resolve(
    s: Game,
    o: ReturnType<typeof outcome>,
    log: Buffer,
    published: Buffer,
    red: number,
    green: number,
  ) {
    const live = cells.filter((i) => has(s.alive, i)),
      intact = cells.filter((t) => has(s.intact, t));
    if (!this.landings.length) this.landings = [...s.pos];
    if (!this.order.length)
      this.order = [...live].sort((a, b) => s.pos[a] - s.pos[b]);
    const r = blank(),
      source = [...s.pos],
      lone = intact.length === 1;
    const canonical = Buffer.alloc(220, 255);
    canonical.fill(0, 0, 126);
    canonical.fill(0, 214);
    canonical.fill(0, 174, 186);
    r[35] = canonical[192] = log[192];
    r[36] = canonical[168] = log[168];
    check(
      !((r[35] | r[36]) & ~s.alive) && (!lone || !(r[35] | r[36])),
      "timeout mask",
    );
    if (this.guardian) {
      check(!lone, "lone red must have detonated");
      for (let i = 0; i < 6; i++) {
        const mark = log[174 + i];
        check(
          mark === 255 ||
            (live.includes(i) && intact.includes(mark) && !has(r[35], i)),
          "invalid prediction",
        );
        canonical[174 + i] = r[37 + i] = mark;
      }
    }
    let held = 0,
      stayed = 0;
    for (const i of live) {
      const from = source[i],
        to = log[21 * i],
        t = log[21 * i + 1];
      canonical[i * 21] = to;
      canonical[i * 21 + 1] = t;
      if (lone) {
        check(to === from && t === 255, "lone stone input");
        o.spent = s.intact;
      } else {
        const options = cells.filter(
          (k) =>
            (from !== k || !has(s.stayed, i)) &&
            intact.some((j) => d(k, j) <= 4),
        );
        const range = Math.max(
          1,
          Math.min(...options.map((k) => steps(k, from))),
        );
        const moves = options.filter((k) => steps(k, from) <= range);
        const select = (list: number[]) => list[(i + s.turn) % list.length];
        check(range <= 2 && moves.includes(to), "flight");
        if (has(r[35], i))
          check(
            to === (moves.includes(from) ? from : select(moves)),
            "default flight",
          );
        const targets = intact.filter((k) => d(to, k) <= 4);
        if (has(r[36], i)) check(t === select(targets), "default smash");
        if (t === 255) {
          check(!has(this.held, i) && s.credits[i] > 0, "illegal Hold");
          held |= bit(i);
          s.credits[i]--;
        } else {
          check(targets.includes(t), "strike");
          o.assigned[i] = t;
          o.spent |= bit(t);
          if (has(green, t)) o.paid |= bit(i);
        }
      }
      if (from === to) stayed |= bit(i);
      s.pos[i] = to;
    }
    s.stayed = stayed;
    r.set(s.pos);
    const waves = intact.filter((t) => has(red & o.spent, t));
    const left = intact.filter((t) => !has(o.spent, t));
    let last =
      this.guardian && left.length === 1 && has(red, left[0]) ? left[0] : -1;
    let offset = 6;
    while (waves.length || last >= 0) {
      if (!waves.length) {
        waves.push(last);
        o.spent |= bit(last);
        last = -1;
      }
      const survivors = this.order.filter((i) => !has(o.eliminated, i));
      const nearest = (t: number) =>
        Math.min(...survivors.map((i) => d(s.pos[i], t)));
      waves.sort((a, b) => nearest(a) - nearest(b) || a - b);
      const t = waves.shift()!;
      let tied = survivors.filter((i) => d(s.pos[i], t) === nearest(t)),
        reason = 0;
      if (tied.length > 1 && !lone) {
        o.tied |= bit(t);
        const passive = tied.filter((i) => o.assigned[i] !== t);
        if (passive.length && passive.length < tied.length) {
          tied = passive;
          reason = 1;
        }
        if (this.guardian && tied.length > 1) {
          const wrong = tied.filter((i) => r[37 + i] !== t);
          if (wrong.length && wrong.length < tied.length) {
            tied = wrong;
            reason = 5;
          }
        }
        if (tied.length > 1) {
          const start = Math.max(...tied.map((i) => d(source[i], t)));
          tied = tied.filter((i) => d(source[i], t) === start);
          reason = tied.length === 1 ? 2 : 3;
        }
      }
      if (this.guardian && tied.length > 1) {
        if (survivors.length === 2) {
          check(!waves.length && last < 0, "unexpected shared outcome");
          r.set([t, 255, 6], offset);
          this.shared = true;
          break;
        }
        const from = this.landings;
        tied.sort((a, b) => d(from[a], t) - d(from[b], t) || from[a] - from[b]);
        reason = 7;
      }
      let victim = tied[0];
      if (lone || (survivors.length === 2 && tied.length === 2)) {
        check(survivors.length === 2 && !waves.length, "pending wave");
        r.set(survivors, 21);
        reason = 4;
        const scores = [0, 0],
          feints = [2, 2],
          mask = bit(survivors[0]) | bit(survivors[1]);
        for (let k = 0; k < 3; k++) {
          const base = 174 + 4 * k;
          const row = log.subarray(base, base + 4);
          const [signals, flips, miss, slow] = row;
          check(!((signals | miss) & ~mask) && !(signals & miss), "signal");
          const responding = miss
            ? 0
            : survivors.reduce((m, i, j) => (feints[j] ? m | bit(i) : m), 0);
          check(!((flips | slow) & ~responding) && !(flips & slow), "feint");
          survivors.forEach((i, j) => {
            if (has(flips, i)) feints[j]--;
          });
          const [a, b] = survivors;
          const winner =
            miss && miss !== mask
              ? Number(has(miss, a))
              : (k % 2) ^
                Number(has(signals ^ flips, a) !== has(signals ^ flips, b));
          canonical.set(row, base);
          r.set(row, 23 + 4 * k);
          if (++scores[winner] === 2) {
            victim = survivors[1 - winner];
            break;
          }
        }
      }
      r.set([t, victim, reason], offset);
      offset += 3;
      o.eliminated |= bit(victim);
      o.victims[victim] = t;
    }
    this.order.push(this.order.shift()!);
    this.order = this.order.filter((i) => !has(o.eliminated, i));
    this.held = held;
    check(canonical.equals(log), "noncanonical transcript");
    check(
      canonical.subarray(196).equals(published.subarray(38, 62)) &&
        r.equals(published.subarray(62)),
      "public waves or duel",
    );
  }
}
