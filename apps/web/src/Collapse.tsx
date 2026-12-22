import React, { useEffect } from "react";
import {
  BookOpen,
  Move,
  Crosshair,
  ArrowLeft,
  ArrowRight,
  Shuffle,
  Shield,
  Flame,
} from "lucide-react";
import {
  active,
  intactTiles,
  outcome,
  seats,
} from "../../../packages/sdk/src/index.ts";
import {
  distance2,
  targetsFrom,
  tileSteps,
  choices3,
  fallback3,
  MOVE,
  SMASH,
  SIGNAL,
  HOLD,
  type Report,
} from "../../../packages/sdk/src/collapse.ts";
import { spells, neighbours } from "../../../packages/sdk/src/v2.ts";
import { tileName, type Snapshot } from "./model.ts";
import { Portrait } from "./Guide.tsx";
import "./collapse.css";
export type Labels = {
  who: (i: number) => string;
  avatar: (i: number) => number;
};
export const reasons = [
  "Nearest wizard",
  "Strike advantage",
  "Dodge advantage",
  "Tie order",
  "Final duel",
  "Correct prediction",
  "Shared victory",
  "Closest last Landing",
];
export const distanceLabel = (a: number, b: number) =>
  Number(Math.sqrt(distance2(a, b)).toFixed(2)).toString();
export function turnInfo(snap: Snapshot, focus: number) {
  const { s, seat: i } = snap,
    v = snap.arcana!,
    c = v.storm!,
    moving = v.step === MOVE;
  const lone = intactTiles(s.intact).length === 1;
  const list = i >= 0 && active(v.required, i) ? choices3(s, v.step, c, i) : [];
  const fallback = fallback3(list, v.step, i, s.turn, s.pos[i]);
  const extended =
    moving && list.length > 0 && tileSteps(s.pos[i], list[0]) > 1;
  const aimed = list.includes(focus) && focus < 20;
  const target = aimed ? focus : -1;
  const reach = aimed && moving && !lone ? targetsFrom(target, s.intact) : [];
  const locations = moving ? s.pos : c.report.to;
  const near =
    v.step === SMASH && aimed
      ? seats
          .filter((j) => active(s.alive, j))
          .sort(
            (a, b) =>
              distance2(locations[a], target) - distance2(locations[b], target),
          )
      : [];
  const danger = near.filter(
    (j) =>
      distance2(target, locations[j]) === distance2(target, locations[near[0]]),
  );
  return {
    list,
    fallback,
    extended,
    target,
    reach,
    danger,
    locations,
    moving,
    lone,
    hold: list.includes(HOLD),
  };
}
export function Forecast({
  snap,
  focus,
  avatar,
  who,
  open,
  mark,
  choose,
  canMark,
}: Labels & {
  snap: Snapshot;
  focus: number;
  open: () => void;
  mark: number;
  choose: (t: number) => void;
  canMark: boolean;
}) {
  const v = snap.arcana!,
    c = v.storm!,
    i = snap.seat;
  const { moving, extended, lone, target, reach, locations, danger, fallback } =
    turnInfo(snap, focus);
  const end = v.step >= SIGNAL;
  const at = target >= 0 ? tileName(target) : "";
  const pending = outcome(c.pending);
  const names = danger.map((j) => (j === i ? "You" : who(j)));
  const tied = danger.length > 1;
  const distances = danger.length
    ? distanceLabel(locations[danger[0]], target)
    : "";
  return (
    <section className="forecast">
      <h3>
        {end ? <Flame /> : moving ? <Move /> : <Crosshair />}
        {end ? "The last red" : moving ? "Choose a position" : "Read the wave"}
      </h3>
      <div className="lens" aria-live="polite">
        {end ? (
          <>
            <strong>{tileName(c.red)} · Final duel</strong>
            <p>
              {pending.eliminated
                ? intactTiles(pending.eliminated).map(who).join(", ") +
                  " fell before this wave."
                : "First wizard to two points wins the island."}
            </p>
          </>
        ) : moving ? (
          <>
            <strong>
              {lone
                ? "Final escape"
                : extended
                  ? "Extended flight · 2 steps"
                  : "Move up to 1 step"}
            </strong>
            <p>
              {lone
                ? "The last stone explodes after you move. Get as far away as possible."
                : at
                  ? at + " can strike " + reach.map(tileName).join(", ")
                  : extended
                    ? "No stone in reach. Fly two spaces to get a shot."
                    : "Point to a ring to see which stones you can strike from there."}
            </p>
          </>
        ) : (
          <>
            <strong>{at ? "If " + at + " is red…" : "Pick a stone"}</strong>
            <p>
              {at ? (
                <>
                  {names.join(" & ")}{" "}
                  {tied
                    ? "tie"
                    : danger[0] === i
                      ? "are closest"
                      : "is closest"}{" "}
                  · {distances} {distances === "1" ? "tile" : "tiles"}.{" "}
                  {tied
                    ? "Striking can break a tie."
                    : intactTiles(snap.s.alive).length > 2
                      ? "Another wave could change this."
                      : ""}
                </>
              ) : (
                "A red hits the nearest wizard. Hover to check the distances."
              )}
            </p>
          </>
        )}
      </div>
      {!end && snap.guardians && (
        <div className="prediction">
          {intactTiles(snap.s.alive).length === 2 && (
            <p className="ignition">
              Last curse · Break the last safe stone and the red fires too.
            </p>
          )}
          {moving ? (
            <label>
              Predict red
              <select
                aria-label="Predict red"
                value={mark}
                onChange={(e) => choose(Number(e.currentTarget.value))}
                disabled={!canMark}
              >
                <option value={255}>No mark</option>
                {intactTiles(snap.s.intact).map((t) => (
                  <option key={t} value={t}>
                    {tileName(t)}
                  </option>
                ))}
              </select>
            </label>
          ) : mark < 20 ? (
            <b>Your prediction · {tileName(mark)}</b>
          ) : null}
          <small>
            {moving
              ? "Free and secret. A correct mark can save you in a tie."
              : "Ties favour strikers, then predictions, then dodges."}
          </small>
        </div>
      )}
      {!end && !snap.guardians && (
        <>
          <div className="orderLabel">Tie order · first at risk</div>
          <div className="riskOrder">
            {c.order.map((j) => (
              <span
                key={j}
                className={danger.includes(j) ? "threatened" : ""}
                title={who(j) + " · " + tileName(locations[j])}
              >
                <Portrait index={avatar(j)} />
                <small>{tileName(locations[j])}</small>
              </span>
            ))}
          </div>
        </>
      )}
      {fallback != null && !end && (
        <small className="autoAction">
          On timeout · {moving ? "Move to " : "Smash "}
          {tileName(fallback)}
        </small>
      )}
      <button onClick={open}>
        <BookOpen size={16} /> Clues &amp; rules
      </button>
    </section>
  );
}
const colours = ["grey", "red", "green"];
function evidence(c: number[]) {
  const [k, a, b, d, x, n, total] = c;
  switch (k) {
    case 0:
      return x
        ? "Red detected at the time of the scan."
        : "No red in this scan.";
    case 1:
      return (
        n +
        " of " +
        total +
        " matched " +
        tileName(a) +
        " (" +
        colours[x] +
        ")."
      );
    case 2:
      return tileName(a) + " was " + (x ? "grey." : "red or green.");
    case 3:
      return (
        "The owl discarded " +
        tileName(x) +
        " from " +
        [a, b, d].map(tileName).join(", ") +
        ". Its colour is unknown."
      );
    case 4:
      return (
        tileName(a) +
        " · " +
        colours[x] +
        ", " +
        tileName(b) +
        " · " +
        colours[n]
      );
    case 5:
      return x < 20
        ? "Treasure at " + tileName(x)
        : "No treasure remained at bloom.";
    case 6:
      return "You saw " + tileName(a) + " was " + (x ? "safe." : "red.");
    case 7:
      return x === 0
        ? "Everyone borrowed. Credits refunded."
        : "Your extra pin window has ended.";
    default:
      return "";
  }
}
export function Memories({
  snap,
  who,
}: {
  snap: Snapshot;
  who: Labels["who"];
}) {
  const c = snap.arcana!.storm!;
  const rows = snap.history.flatMap((round, turn) => {
    const spell = c.memory[turn] ?? [],
      [k, a, b] = spell;
    const logs =
      snap.guardians && round.report?.to.some((t) => t < 20)
        ? []
        : (round.report?.claims.flatMap((t, i) =>
            t < 40
              ? [
                  <p className="claimNote" key={turn + "." + i}>
                    R{turn + 1} · {who(i)} {t < 20 ? "blessed" : "cursed"}{" "}
                    {tileName(t % 20)} · Unverified
                  </p>,
                ]
              : [],
          ) ?? []);
    if (k < 8) {
      const area =
        k === 7
          ? []
          : k === 0 || k === 5
            ? [a, a + 1, a + 5, a + 6]
            : k === 1
              ? neighbours(a)
              : k === 4
                ? [a, b]
                : k === 3
                  ? spell.slice(1, 4)
                  : [a];
      const original = area.filter(
        (t) => !snap.history.slice(0, turn).some((r) => active(r.spent, t)),
      );
      logs.unshift(
        <p key={turn} className={k === 5 ? "treasureNote" : "verifiedNote"}>
          R{turn + 1} · {spells[k]} · {evidence(spell)}
          <br />
          {original.map((t) => (
            <span key={t}>
              {active(snap.s.intact, t) ? (
                tileName(t)
              ) : (
                <s>{tileName(t)}</s>
              )}{" "}
            </span>
          ))}
        </p>,
      );
    }
    return logs;
  });
  return (
    <>
      <h2>Collapse</h2>
      <p>
        Move on the board without crossing its edges. You can't stay twice. If
        nothing is within range, a second step opens automatically.
      </p>
      <p>
        Everyone moves before deciding where to strike. A red hits the nearest
        living wizard. Tied attackers are spared if a tied rival didn't attack
        that red.{" "}
        {snap.guardians
          ? "Then a correct prediction protects against a wrong one, followed by the greater dodge. Equal finalists share the remaining pot. With three or more left, a tie falls to the closest final Landing position, then board order. The last red fires on its own when the last safe stone breaks."
          : "Then the wizard who dodged farther is spared. Exact ties use the visible order, or a duel for the last two wizards."}
      </p>
      <p>
        Hold skips only your attack and costs 1 credit. You can still fall.
        Smash before holding again. Credits no longer refill.
      </p>
      <h3>Spell history</h3>
      {rows.length ? (
        <>
          <small>
            Crossed-out tiles have broken. An old Radar hit may be gone.
          </small>
          {rows}
        </>
      ) : (
        <p>No recorded clues in this game.</p>
      )}
    </>
  );
}
export function beatScore(r: Report, idx: number) {
  const [signals, flips, miss] = r.beats[idx],
    [a, b] = r.finalists;
  return miss && miss !== ((1 << a) | (1 << b))
    ? Number(active(miss, a))
    : (idx % 2) ^
        Number(active(signals ^ flips, a) !== active(signals ^ flips, b));
}
// Only completed reports reach Turn history. Never render an opponent's
// uncommitted signal, or turn an unused third exchange into a point.
export function FinalLog({
  report,
  who,
}: {
  report: Report;
  who: Labels["who"];
}) {
  if (report.finalists[0] >= 6) return null;
  const points = [0, 0];
  const exchanges = [];
  for (const [k, [signals, flips, missed, late]] of report.beats.entries()) {
    const winner = beatScore(report, k);
    points[winner]++;
    const paths = report.finalists.map((seat, j) => {
      const at = active(signals, seat);
      const path = active(missed, seat)
        ? "missed signal"
        : (at ? "right" : "left") +
          (active(flips, seat)
            ? at
              ? " → left"
              : " → right"
            : active(late, seat)
              ? " (kept on timeout)"
              : "");
      return who(seat) + (k % 2 === j ? " cast" : " dodged") + " · " + path;
    });
    exchanges.push(
      <span key={k} className="exchangeRow">
        <b>
          Exchange {k + 1} · {who(report.finalists[winner])} scored ·{" "}
          {points.join("–")}
        </b>
        {paths.map((path, i) => (
          <span key={i}>{path}</span>
        ))}
        {missed &&
        missed === ((1 << report.finalists[0]) | (1 << report.finalists[1])) ? (
          <span>Both defaulted left. Caster scores.</span>
        ) : null}
      </span>,
    );
    if (points[winner] === 2) break;
  }
  return <span className="exchangeLog">{exchanges}</span>;
}
export function Finale({
  snap,
  who,
  avatar,
  valid,
  seal,
  opens,
  hotkeys,
}: Labels & {
  snap: Snapshot;
  valid: boolean;
  seal: (v: number) => void;
  opens: number;
  hotkeys: boolean;
}) {
  const v = snap.arcana!,
    c = v.storm!,
    r = c.report;
  const k = Math.floor((v.step - SIGNAL) / 2),
    caster = k % 2,
    reaction = v.step % 2 === 1;
  const me = r.finalists.indexOf(snap.seat);
  const casting = me === caster;
  const [mask] = r.beats[k];
  const locked = active(snap.locked, snap.seat);
  const out = me < 0;
  const noFlip = reaction && !out && !active(v.required, snap.seat);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (
        !hotkeys ||
        !valid ||
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        seal(Number(e.key === "ArrowRight"));
      }
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [valid, seal, hotkeys]);
  const lane = (i: number) => (active(mask, i) ? "Right" : "Left");
  const red = tileName(c.red);
  const pending = outcome(c.pending);
  const last = k > 0 ? r.beats[k - 1] : undefined;
  return (
    <section className="finalPulse" aria-label="Final duel">
      <div className="duelKicker">
        Last red · {red}　✦　Exchange {k + 1} / 3
      </div>
      <div className="duelArena">
        {r.finalists.map((i, j) => (
          <div
            key={i}
            className={"finalist " + (j === caster ? "caster" : "dodger")}
          >
            <div className="pulseRole">
              {j === caster ? "Caster" : "Dodger"}
            </div>
            <Portrait index={avatar(i)} />
            <strong>{i === snap.seat ? "You" : who(i)}</strong>
            <div className="pulseScore" aria-label={c.score[j] + " points"}>
              <i className={c.score[j] > 0 ? "lit" : ""} />
              <i className={c.score[j] > 1 ? "lit" : ""} />
            </div>
            <small>
              {c.feints[j]} feint{c.feints[j] === 1 ? "" : "s"} left
            </small>
          </div>
        ))}
        <div className="sealCore" key={v.step}>
          <svg viewBox="0 0 240 116" aria-hidden="true">
            <defs>
              <linearGradient id="pulseGem" x2=".38" y2="1">
                <stop stopColor="#fff3d6" />
                <stop offset=".34" stopColor="#fd5277" />
                <stop offset="1" stopColor="#780f4c" />
              </linearGradient>
            </defs>
            {[0, 1].map((i) => (
              <g key={i} transform={i ? "translate(240 0) scale(-1 1)" : ""}>
                <path
                  d="M 0 58 Q 30 20 94 58 Q 38 84 0 58"
                  fill="none"
                  stroke="#e9ae6b"
                  opacity=".55"
                />
                <path
                  className="pulseTrail"
                  d="M 0 58 Q 23 107 91 63"
                  stroke={i ? "#8ce8ed" : "#ffc478"}
                  fill="none"
                  strokeWidth="2"
                />
              </g>
            ))}
            <circle
              cx="120"
              cy="58"
              r="48"
              stroke="#ffd991"
              strokeDasharray="1 5"
              fill="none"
            />
            <circle cx="120" cy="58" r="40" fill="#570e33" stroke="#edbc78" />
            <path
              d="M120 15 150 54 120 102 90 54Z"
              fill="url(#pulseGem)"
              stroke="#ffe4ca"
            />
            <path
              d="M120 15 108 54 120 102 132 54Z"
              fill="#ff9c9e"
              opacity=".56"
            />
            <path d="M90 54H150L120 102Z" fill="#820f42" opacity=".55" />
            <path
              d="M120 35 124 51 136 55 124 59 120 76 116 59 104 55 116 51Z"
              fill="#fffad8"
            />
          </svg>
          <div className="paths">
            {r.finalists.map((i) => (
              <span key={i}>{reaction ? lane(i) : "Hidden"}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="pulseSummary" aria-live="polite">
        {last
          ? who(c.last) +
            " scored · " +
            (last[2]
              ? "Timeout"
              : r.finalists
                  .map((i) => (active(last[0] ^ last[1], i) ? "Right" : "Left"))
                  .join(" / "))
          : pending.tied
            ? "Equal distance · Duel for the island"
            : "First to two points wins"}
      </div>
      <h2>
        {out
          ? "Follow the signals"
          : casting
            ? "Match their direction"
            : "Avoid their direction"}
      </h2>
      <p>
        {out
          ? "The caster scores a match. Different paths score for the dodger."
          : locked
            ? "Your choice is sealed."
            : noFlip
              ? "No feints left. Your direction stays."
              : reaction
                ? "Keep your signal or secretly reverse it."
                : "Choose a secret signal. Both wizards can bluff."}
      </p>
      <div className="pulseChoices">
        {[0, 1].map((n) => (
          <button key={n} disabled={!valid} onClick={() => seal(n)}>
            {reaction ? (
              n ? (
                <Shuffle />
              ) : (
                <Shield />
              )
            ) : n ? (
              <ArrowRight />
            ) : (
              <ArrowLeft />
            )}
            {reaction ? (n ? "Feint" : "Keep") : n ? "Right" : "Left"}
            {reaction && !out && (
              <small>
                {active(mask, snap.seat) !== !!n ? "Right" : "Left"}
              </small>
            )}
          </button>
        ))}
      </div>
      <small>
        {opens
          ? "Next choice in " + opens + "s"
          : reaction
            ? "On timeout you keep your signal."
            : "A missed signal loses the point. Roles swap every exchange."}
      </small>
    </section>
  );
}
