import React from "react";
import { active, NONE, seats } from "../../../packages/sdk/src/index.ts";
import {
  spells,
  steps,
  legalV2,
  type Arcana,
} from "../../../packages/sdk/src/v2.ts";
import { tileName, type Snapshot } from "./model.ts";
import type { Frame } from "./Duel.tsx";
import "./spells.css";

const symbols = [
  "radar",
  "memory",
  "whisper",
  "sacrifice",
  "secret",
  "flower",
  "prophecy",
  "time",
];
const colors = [
  "#96ffef",
  "#9ff9ff",
  "#b2efdf",
  "#ffb997",
  "#ff9ca5",
  "#ffdf91",
  "#d7a4ff",
  "#acd4ff",
];
export const hints = [
  "Scan a 2 × 2 area for intact red tiles.",
  "Pick a broken stone. Count intact neighbours of the same colour.",
  "Pick a stone to learn whether it’s grey.",
  "Choose three. Your owl discards one, favouring red. All stay playable.",
  "Reveal two colours. Both tiles are off limits to you this round.",
  "Plant in a 2 × 2 area. Survive to find one remaining green there.",
  "Read a tile privately, then bless or curse it in public. You can bluff.",
  "After pins lock, see non-borrowers’ pins and get 10 seconds to change yours.",
];
export const targetCount = [1, 1, 1, 3, 2, 1, 1, 0];
const tone = ["Grey", "Red", "Green", "Safe", "Red or green"];
export function result(v: Arcana) {
  const a = v.args.map((t) => (t < 20 ? tileName(t) : "")),
    [r, n, d] = v.result;
  switch (v.spell) {
    case 0:
      return (
        a[0] +
        "–" +
        tileName(v.args[0] + 6) +
        (r ? " · Red detected" : " · No red")
      );
    case 1:
      return n + " of " + d + " neighbours match " + a[0] + " · " + tone[r];
    case 2:
      return a[0] + (r ? " · Grey" : " · Red or green");
    case 3:
      return "Owl discarded " + tileName(r) + " · Colour unknown";
    case 4:
      return (
        a[0] + " " + tone[r] + " · " + a[1] + " " + tone[n] + " · Both locked"
      );
    case 5:
      return a[0] + "–" + tileName(v.args[0] + 6) + " · Blooms next round";
    case 6:
      return (
        <>
          {a[0]} · {r ? "Safe" : "Red"}{" "}
          <span className="prediction">
            ·{" "}
            {v.args[1] < 2
              ? v.args[1]
                ? "Blessed"
                : "Cursed"
              : "Declare a claim"}
          </span>
        </>
      );
    case 7:
      return r === 0
        ? "All borrowed · Refunded"
        : v.step === 7
          ? "Other borrowers stay hidden"
          : "+10s after all pins lock";
  }
  return "";
}
export function livePrompt(snap?: Snapshot): Frame | undefined {
  if (!snap?.arcana) return;
  const v = snap.arcana,
    i = snap.seat;
  if (
    i < 0 ||
    v.step < 4 ||
    v.step > 6 ||
    !active(v.required, i) ||
    active(v.ready, i)
  )
    return;
  const stage = v.step as 4 | 5 | 6,
    pins = stage === 6 ? v.claim : v.primary,
    tile = pins[i],
    legal = legalV2(v, snap.s.intact, i);
  const players = seats.filter(
    (j) => pins[j] === tile && (stage !== 5 || !active(v.retreat, j)),
  );
  return {
    next: snap,
    step: "prompt",
    duration: stage === 4 ? 3000 : 5000,
    until: performance.now() + snap.deadline - Date.now(),
    prompt: {
      stage,
      tile,
      players,
      legal,
      fallback: v.ranking.find((t) => t < 20 && active(legal, t)) ?? NONE,
    },
  };
}
export function Glyph({ id }: { id: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 124 124"
      fill="none"
      color={colors[id]}
      stroke="currentColor"
      strokeWidth={3}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <use href={"/sigils.svg#" + symbols[id]} />
    </svg>
  );
}
type PoolProps = {
  v: Arcana;
  preview: number;
  chosen: number;
  targets: number[];
  valid: boolean;
  credits: number;
  select: (id: number, arm?: boolean) => void;
  cast: (kind: number, args: number[]) => void;
  who: (i: number) => string;
};
export function SpellPool({
  v,
  preview,
  chosen,
  targets,
  valid,
  credits,
  select,
  cast,
  who,
}: PoolProps) {
  const using = chosen < 8,
    used = v.spell < 8,
    kind = used ? v.spell : preview,
    available = valid && !used && credits >= 2 && v.step === 1,
    open = preview < 8 && !used && v.step === 1,
    signals = v.bloom <= 20 || v.signals.some(([k]) => k === 3 || k === 6),
    claim = v.spell === 6 && v.args[1] === NONE;
  return (
    <>
      <aside className="pool grimoire" aria-label="Spell pool">
        <strong>
          {v.step === 2 ? "Collapse" : v.step === 7 ? steps[7] : "Spell draw"}
        </strong>
        {v.offer.length > 0 && (
          <div className="seals">
            {v.offer.map((id) => (
              <button
                key={id}
                aria-label={spells[id]}
                aria-pressed={kind === id}
                aria-disabled={!available}
                aria-expanded={open && preview === id}
                aria-controls={
                  open && preview === id ? "spell-description" : undefined
                }
                onClick={() => {
                  if (available) select(id === preview ? NONE : id);
                }}
              >
                <Glyph id={id} />
                <span>{spells[id]}</span>
              </button>
            ))}
          </div>
        )}
        <small>
          {v.step === 2
            ? "Spells rest · Hold costs 1"
            : used
              ? "Spell cast"
              : credits < 2
                ? "Need 2 credits"
                : "Choose one · 2 credits"}
        </small>
      </aside>
      {(open || claim || signals) && (
        <div className="spellNotes">
          {open && (
            <section
              className="spellDetail"
              id="spell-description"
              aria-label={spells[preview]}
            >
              <b>{spells[preview]}</b>
              <span>{hints[preview]}</span>
              <div>
                {using ? (
                  <small>
                    {targets.length
                      ? targets.map(tileName).join(" · ")
                      : "Choose"}{" "}
                    · {targets.length}/{targetCount[chosen]}
                  </small>
                ) : (
                  <button
                    disabled={!available}
                    onClick={() =>
                      targetCount[preview] === 0
                        ? cast(preview, [])
                        : select(preview, true)
                    }
                  >
                    Use power
                  </button>
                )}
                <button onClick={() => select(NONE)}>Cancel</button>
              </div>
            </section>
          )}
          {claim && (
            <div className="declare">
              {[1, 0].map((k) => (
                <button key={k} disabled={!valid} onClick={() => cast(8, [k])}>
                  {k ? "Bless" : "Curse"}
                </button>
              ))}
            </div>
          )}
          {signals && (
            <div className="signals">
              {v.bloom <= 20 && (
                <span className="bloom">
                  {v.bloom === 20
                    ? "Moonflower · No green left"
                    : "Moonflower · Green at " + tileName(v.bloom)}
                </span>
              )}
              {v.signals.map(([k, t, a, b], i) =>
                k === 6 || k === 3 ? (
                  <span className={k === 6 ? "prediction" : "offering"} key={i}>
                    {who(i)}{" "}
                    {k === 6
                      ? (a ? "blessed " : "cursed ") + tileName(t)
                      : "offered " + [t, a, b].map(tileName).join(" ")}
                  </span>
                ) : null,
              )}
              {v.signals.some(([k]) => k === 6) && (
                <small>Violet claims can be false</small>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
export function Intel({
  v,
  t,
  who,
}: {
  v: Arcana;
  t: number;
  who: (i: number) => string;
}) {
  const known = v.known[t],
    claims = v.signals.filter(([k, a]) => k === 6 && a === t);
  const borrowed = seats.filter((i) => v.pins[i] === t);
  const offered = v.signals.some(([k, ...args]) => k === 3 && args.includes(t));
  return (
    <>
      {known < 5 && (
        <span className={"intel " + (known === 2 ? "treasure" : "")}>
          {tone[known]}
        </span>
      )}
      {offered && (
        <span className="offered">
          {v.spell === 3 && v.result[0] === t ? "×" : "◇"}
        </span>
      )}
      {!!claims.length && (
        <span className="omen">
          {claims.map((a) => (a[2] ? "✦" : "☾")).join(" ")}
        </span>
      )}
      {!!borrowed.length && (
        <span className="borrowed">
          {borrowed.length === 1
            ? who(borrowed[0]).slice(0, 6)
            : borrowed.length + " pins"}
        </span>
      )}
    </>
  );
}
