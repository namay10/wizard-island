// Rules 3. Positions are row-major on a solid board. A private choice is
// encoded only in the matching step's receipt.
export const MOVE = 8,
  SMASH = 9,
  SIGNAL = 10,
  HOLD = 20,
  VIEW3 = 220,
  TURN3 = 105;
const cells = Array.from({ length: 20 }, (_, i) => i);
const dx = (a: number, b: number) => Math.abs((a % 5) - (b % 5));
const dy = (a: number, b: number) =>
  Math.abs(Math.floor(a / 5) - Math.floor(b / 5));
export const distance2 = (a: number, b: number) =>
  dx(a, b) ** 2 + dy(a, b) ** 2;
export const tileSteps = (a: number, b: number) => Math.max(dx(a, b), dy(a, b));
export const targetsFrom = (from: number, intact: number) =>
  cells.filter((t) => !!(intact & (1 << t)) && distance2(from, t) <= 4);
export function flight(from: number, stayed: boolean, intact: number) {
  const lone = (intact & (intact - 1)) === 0;
  const legal = cells.filter(
    (t) => (!stayed || t !== from) && (lone || targetsFrom(t, intact).length),
  );
  const near = legal.filter((t) => tileSteps(from, t) <= 1);
  return near.length ? near : legal.filter((t) => tileSteps(from, t) === 2);
}
export function report3(data: Uint8Array) {
  if (data.length !== 43) throw Error("Invalid wave record");
  const get = (at: number, n: number) => Array.from(data.subarray(at, at + n));
  return {
    to: get(0, 6),
    waves: Array.from({ length: 5 }, (_, i) => get(6 + i * 3, 3)).filter(
      ([t]) => t < 20,
    ),
    finalists: get(21, 2),
    beats: Array.from({ length: 3 }, (_, i) => get(23 + i * 4, 4)),
    automatic: get(35, 2),
    claims: get(37, 6),
  };
}
export type Report = ReturnType<typeof report3>;
export function stormView(b: Uint8Array, personal?: Uint8Array) {
  if (b.length !== VIEW3) throw Error("Invalid Collapse view");
  const get = (at: number, n: number) => Array.from(b.subarray(at, at + n));
  const own = personal?.[54] === b[76] ? personal : undefined;
  const memory = Array.from(
    { length: own ? Math.floor((own.length - 56) / 7) : 0 },
    (_, i) => Array.from(own!.slice(56 + i * 7, 63 + i * 7)),
  );
  return {
    order: get(125, 6).filter((i) => i < 6),
    held: b[131],
    escape: !!b[132],
    report: report3(b.subarray(133, 176)),
    pending: b.slice(176, 214),
    red: b[214],
    score: get(215, 2),
    feints: get(217, 2),
    last: b[219],
    choice: own?.[55] ?? 255,
    memory,
  };
}
export type StormView = ReturnType<typeof stormView>;
export function choices3(
  s: { pos: number[]; intact: number; stayed: number; credits: number[] },
  step: number,
  c: StormView,
  i: number,
) {
  if (step === MOVE) return flight(s.pos[i], !!(s.stayed & (1 << i)), s.intact);
  if (step === SMASH) {
    const list = targetsFrom(c.report.to[i], s.intact);
    if (s.credits[i] && !(c.held & (1 << i))) list.push(HOLD);
    return list;
  }
  return step >= SIGNAL ? [0, 1] : [];
}
export function fallback3(
  list: number[],
  step: number,
  i: number,
  turn: number,
  from: number,
) {
  const valid = list.filter((t) => t !== HOLD);
  return step === MOVE && valid.includes(from)
    ? from
    : valid[(i + turn) % valid.length];
}
