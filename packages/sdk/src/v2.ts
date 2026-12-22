import { VIEW3, stormView } from "./collapse.ts";
import { Buffer } from "buffer";
export const spells = [
  "Radar",
  "Reconstruction",
  "Stone Whisperer",
  "Sacrificial Stone",
  "Forbidden Knowledge",
  "Moonflower",
  "False Prophecy",
  "Borrowed Time",
];
export const families = ["Survey", "Risk", "Planning", "Rivals"];
export const steps: Record<number, string> = {
  1: "Landing",
  2: "Collapse",
  4: "Retreat or duel",
  5: "Choose another tile",
  6: "Choose a sword",
  7: "Borrowed Time",
  8: "Move",
  9: "Smash",
  10: "Signal",
  11: "Feint",
  12: "Signal",
  13: "Feint",
  14: "Signal",
  15: "Feint",
};
export const seconds = (s: number) =>
  s >= 10
    ? s % 2
      ? 3
      : 5
    : s === 9
      ? 18
      : s === 8
        ? 12
        : s === 7
          ? 10
          : s === 4
            ? 3
            : s === 5 || s === 6
              ? 5
              : 30;
export function decodeClash(data: Uint8Array) {
  if (data.length !== 24) throw Error("Invalid duel record");
  const row = (i: number) => Array.from(data.subarray(i, i + 6));
  return { primary: row(0), claim: row(6), swords: row(12), sudden: row(18) };
}
export function viewV2(data: Uint8Array, personal?: Uint8Array) {
  if (data.length !== 125 && data.length !== VIEW3)
    throw Error("Invalid shared view");
  const b = Buffer.from(data);
  const a =
    personal &&
    (personal.length === 54 || (data.length === VIEW3 && personal.length >= 56))
      ? Buffer.from(personal.subarray(0, 54))
      : Buffer.alloc(54, 255);
  const pick = (start: number, n = 6) => [...b.subarray(start, start + n)];
  const signals = Array.from({ length: 6 }, (_, i) => pick(88 + i * 4, 4));
  return {
    storm: data.length === VIEW3 ? stormView(b, personal) : undefined,
    step: b[76],
    required: b[77],
    ready: b[78],
    offer: pick(79, 3).filter((t) => t < 8),
    hands: pick(82),
    signals,
    primary: pick(112),
    claim: pick(118),
    retreat: b[124],
    spell: a[0],
    args: [...a.subarray(1, 4)],
    result: [...a.subarray(4, 7)],
    bloom: a[7],
    pins: [...a.subarray(8, 14)],
    known: [...a.subarray(14, 34)],
    ranking: [...a.subarray(34)],
  };
}
export type Arcana = ReturnType<typeof viewV2>;
export function excluded(view: Arcana) {
  return view.spell === 4 ? view.args.slice(0, 2) : [];
}
export function legalV2(v: Arcana, intact: number, seat: number) {
  let mask = intact;
  for (const t of excluded(v)) mask &= ~(1 << t);
  if (v.step === 5) {
    v.primary.forEach((t, i) => {
      if (t < 20 && (i === seat || !(v.retreat & (1 << i)))) mask &= ~(1 << t);
    });
  }
  return mask;
}

export function region(t: number) {
  return Math.min(2, Math.floor(t / 5)) * 5 + Math.min(3, t % 5);
}
export function neighbours(t: number) {
  return [
    t - 5,
    t + 5,
    ...(t % 5 ? [t - 1] : []),
    ...(t % 5 < 4 ? [t + 1] : []),
  ].filter((u) => u >= 0 && u < 20);
}
export function accepts(kind: number, t: number, intact: number) {
  if (t < 0 || t >= 20) return false;
  if (kind === 0 || kind === 5) return !!(intact & (99 << region(t)));
  if (kind === 1)
    return (
      !(intact & (1 << t)) &&
      neighbours(t).filter((u) => intact & (1 << u)).length >= 2
    );
  return kind !== 7 && !!(intact & (1 << t));
}
