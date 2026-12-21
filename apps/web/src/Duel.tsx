import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { active, NONE, seats } from "../../../packages/sdk/src/index.ts";
import {
  tileName,
  type Snapshot,
  type Practice,
  type Prompt,
} from "./model.ts";
import { Portrait } from "./Guide.tsx";
import {
  Swords,
  CornerDownLeft,
  Crown,
  ArrowRight,
  LockKeyhole,
} from "lucide-react";
import "./duel.css";

export const blades = [
  "Wooden Sword",
  "Shadow Dagger",
  "Silver Rapier",
  "Emerald Blade",
  "Inferno Greatsword",
  "Excalibur",
];
const colors = [
  "#e9ac74",
  "#c899ff",
  "#87dfff",
  "#65f7ba",
  "#ff7847",
  "#ffda71",
];
export const arsenal = (hand: number) =>
  hand
    ? blades
        .slice(1)
        .filter((_, i) => active(hand, i))
        .join(", ")
    : blades[0];

export type Frame = {
  prompt: Prompt;
  next: Snapshot;
  step: "prompt" | "reveal" | "sudden";
  duration: number;
  until: number;
};

// Hold the resolved snapshot outside the board until the last card turns.
// The normal turn clock cannot resolve again while a prompt owns the input.
export function useDuel(
  game: React.RefObject<Practice | null>,
  publish: (snap: Snapshot) => void,
  sound: (cue: "lock" | "scan" | "safe" | "clash" | "rune") => void,
) {
  const [frame, setFrame] = useState<Frame>();
  const current = useRef<Frame | undefined>(undefined);
  function show(next?: Omit<Frame, "until">) {
    current.current = next && {
      ...next,
      until: performance.now() + next.duration,
    };
    setFrame(current.current);
  }
  function present(next: Snapshot, prior?: Prompt) {
    const prompt = next.practice?.prompt;
    if (prompt) {
      show({
        next,
        prompt,
        step: "prompt",
        duration: prompt.stage === 4 ? 3000 : 5000,
      });
      sound(prompt.stage === 6 ? "scan" : "lock");
    } else if (prior) {
      const tied = prior.players.some(
        (i) => next.practice!.clashes.at(-1)!.sudden[i],
      );
      show({
        next,
        prompt: prior,
        step: "reveal",
        duration: prior.stage !== 6 ? 2300 : tied ? 2600 : 3700,
      });
      sound(prior.stage === 6 ? "clash" : "safe");
    } else {
      show();
      publish(next);
    }
  }
  function answer(value = NONE) {
    if (!frame || frame !== current.current || !game.current) return;
    const { prompt, step, next, until } = frame;
    if (step === "prompt") {
      const input = performance.now() >= until ? NONE : value;
      present(game.current.run(prompt.stage, Uint8Array.of(input)), prompt);
    } else if (
      step === "reveal" &&
      prompt.stage === 6 &&
      prompt.players.some((i) => next.practice!.clashes.at(-1)!.sudden[i])
    ) {
      show({ next, prompt, step: "sudden", duration: 3600 });
      sound("rune");
    } else present(next);
  }
  useLayoutEffect(() => {
    if (!frame) return;
    const timer = window.setTimeout(
      () => answer(),
      Math.max(0, frame.until - performance.now()),
    );
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        frame?.step !== "prompt"
      )
        return;
      const k = e.key.toLowerCase();
      if (frame.prompt.stage === 4 && (k === "q" || k === "e")) {
        e.preventDefault();
        answer(k === "e" ? 1 : 0);
      } else if (frame.prompt.stage === 6 && /^[1-5]$/.test(k)) {
        const hand = frame.next.practice!.hands[0];
        if (hand ? active(hand, Number(k) - 1) : k === "1") {
          e.preventDefault();
          answer(hand ? Number(k) : 0);
        }
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", key);
    };
  }, [frame]);
  return { frame, present, answer, resetDuel: () => show() };
}

// The edge, fuller, guard and pommel share a light direction. Each blade has
// its own silhouette, inlay and gemstone, including the emergency wooden one.
const profiles = [
  "M50 20 61 36 58 113H42L39 36Z",
  "M50 40 65 63 59 69 62 87 54 106H46L38 87 41 69 35 63Z",
  "M50 4 55 33 53 104H47L45 33Z",
  "M50 10 63 42 58 58 64 67 57 102H43L36 67 42 58 37 42Z",
  "M50 3 68 36 63 42 70 54 62 51 65 83 57 107H43L35 83 38 51 30 54 37 42 32 36Z",
  "M50 3 60 26 58 76 64 88 57 103H43L36 88 42 76 40 26Z",
];
const guards = [
  "M22 101H78V109H22Z",
  "M17 93 Q28 106 43 96 L50 105 57 96 Q72 106 83 93 Q79 115 50 110 Q21 115 17 93Z",
  "M18 98 Q37 103 50 98 Q76 88 79 109 Q81 128 56 134 Q76 116 70 105 Q65 98 50 112 Q27 116 18 98Z",
  "M14 84 30 96 30 89 50 104 70 89 70 96 86 84 78 105 50 114 22 105Z",
  "M10 89 31 103 26 90 50 102 74 90 69 103 90 89 80 112 61 108 50 118 39 108 20 112Z",
  "M8 80 31 97 26 84 50 102 74 84 69 97 92 80 86 96 74 102 83 102 68 109 56 109 50 117 44 109 32 109 17 102 26 102 14 96Z",
];
function Sword({ power: p }: { power: number }) {
  const id = useId(),
    c = colors[p];
  const paint = (n: string) => "url(#" + id + n + ")";
  const top = [20, 40, 4, 10, 3, 3][p];
  return (
    <svg className="blade" viewBox="0 0 100 156" aria-hidden>
      <defs>
        <linearGradient id={id + "g"} x2="35%" y2="100%">
          {["#fffbd2", "#eaa84c", "#8b471e", "#ffe49c", "#b26424"].map(
            (v, i) => (
              <stop key={i} offset={i / 4} stopColor={v} />
            ),
          )}
        </linearGradient>
        <linearGradient id={id + "s"} x2="0" y2="100%">
          {["#ffffff", c, p === 0 ? "#763420" : "#34263f", c].map((v, i) => (
            <stop key={i} offset={i / 3} stopColor={v} />
          ))}
        </linearGradient>
        <clipPath id={id + "clip"}>
          <path d={profiles[p]} />
        </clipPath>
      </defs>
      <path
        d="M45 104H55V141H45Z"
        fill="#432136"
        stroke={paint("g")}
        strokeWidth="2"
      />
      {[114, 120, 126, 132].map((y) => (
        <path
          key={y}
          d={"M46 " + y + "l8 4"}
          stroke="#ffcc83"
          strokeWidth="1.7"
        />
      ))}
      <path d={profiles[p]} fill={paint("s")} stroke={c} strokeWidth="1.5" />
      <g clipPath={paint("clip")}>
        <path d={"M50 " + top + "v102L26 61Z"} fill="#fff" opacity=".74" />
        <path d={"M50 " + top + "v104L62 53Z"} fill="#211630" opacity=".46" />
        <path d={"M50 " + (top + 6) + "v91"} stroke={c} strokeWidth="1.8" />
        {p >= 3 &&
          [52, 67, 82].map((y) => (
            <path
              key={y}
              d={"M50 " + y + "l3 5-3 5-3-5Z"}
              stroke="#fff6cc"
              fill={c}
            />
          ))}
      </g>
      <path d={guards[p]} fill={paint("g")} stroke="#fff2b2" strokeWidth="1" />
      <path
        d="M50 93 59 104 50 115 41 104Z M50 136 57 143 50 152 43 143Z"
        fill={paint("s")}
        stroke="#ffda86"
        strokeWidth="2.5"
      />
      <path d="M50 96 55 104 50 102 45 104Z" fill="white" />
    </svg>
  );
}

function Countdown({ frame }: { frame: Frame }) {
  const [remaining, set] = useState(frame.duration);
  useLayoutEffect(() => {
    const id = window.setInterval(
      () => set(Math.max(0, frame.until - performance.now())),
      50,
    );
    return () => clearInterval(id);
  }, [frame]);
  return (
    <div className="clashTimer">
      <i style={{ transform: "scaleX(" + remaining / frame.duration + ")" }} />
      <span>{Math.ceil(remaining / 1000)}s</span>
    </div>
  );
}
function bladeStyle(power: number) {
  return { "--jewel": colors[power] } as React.CSSProperties;
}
export function Hand({ hand }: { hand: number }) {
  return (
    <div
      className="hand"
      role="img"
      aria-label={"Available swords · " + arsenal(hand)}
    >
      {(hand ? [1, 2, 3, 4, 5] : [0]).map((p) => {
        const spent = p !== 0 && !active(hand, p - 1);
        return (
          <span
            style={bladeStyle(p)}
            className={spent ? "used" : ""}
            key={p}
            title={blades[p] + (spent ? " · Spent" : "")}
          >
            <Sword power={p} />
            {p || 1}
          </span>
        );
      })}
    </div>
  );
}
export function Duel({
  frame,
  answer,
  who,
  avatar,
}: {
  frame: Frame;
  answer: (value: number) => void;
  who: (i: number) => string;
  avatar: (i: number) => number;
}) {
  const dialog = useRef<HTMLElement>(null);
  const { next, prompt, step } = frame;
  const { tile, players, stage, fallback } = prompt;
  const picking = step === "prompt",
    decision = picking && stage === 4,
    replacing = picking && stage === 5;
  const hand = next.practice!.hands[next.seat];
  const record = next.practice!.clashes.at(-1);
  const sudden = step === "sudden";
  const fight = stage === 6;
  const clash = record?.claim[next.seat] ?? NONE;
  const assigned = next.history.at(-1)?.assigned;
  const tied = !picking && fight && players.some((i) => record!.sudden[i]);
  const winner = assigned?.indexOf(clash) ?? -1;
  const contenders = sudden
    ? players.filter((i) => record!.sudden[i])
    : players;
  const draw = picking && fight;
  const title = decision
    ? tileName(tile) + " is contested"
    : draw
      ? "Choose your sword"
      : !fight
        ? stage === 4
          ? "You hold " + tileName(tile)
          : "You moved to " + tileName(clash)
        : tied && !sudden
          ? "Highest swords tied"
          : (winner === next.seat ? "You win " : who(winner) + " wins ") +
            tileName(tile);
  useLayoutEffect(() => {
    if (replacing)
      document
        .querySelector<HTMLButtonElement>(".tile.legal:not(:disabled)")
        ?.focus({ preventScroll: true });
    else dialog.current?.focus({ preventScroll: true });
  }, [frame]);
  if (replacing)
    return (
      <section className="repick" role="status">
        <strong>
          {players.length ? tileName(tile) + " defended" : "Everyone retreated"}{" "}
          · Pick a lit tile
        </strong>
        <Countdown frame={frame} />
        <span>
          Click once to land　·　Auto {tileName(fallback)}　·　Another clash
          forces a duel
        </span>
      </section>
    );
  return (
    <div className="duelVeil">
      <section
        className={
          "duelPanel " +
          (draw
            ? "draw"
            : decision
              ? "choice"
              : fight
                ? "verdict showdown"
                : "verdict")
        }
        tabIndex={-1}
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="duelRune" aria-hidden>
          <Swords />
        </div>
        <div className="duelEyebrow">
          {sudden
            ? "Sudden death"
            : decision
              ? "Landing"
              : fight
                ? "Sword duel"
                : "Landing secured"}
          　·　{tileName(tile)}
        </div>
        <h2 aria-live="assertive">{title}</h2>
        {picking && <Countdown frame={frame} />}
        {picking && (
          <div className="opponents">
            {players.map((i) => (
              <span key={i}>
                <Portrait index={avatar(i)} />
                {i === next.seat ? "You" : who(i)}
              </span>
            ))}
          </div>
        )}
        {decision ? (
          <>
            <div className="choices">
              <button onClick={() => answer(0)}>
                <CornerDownLeft />
                <span>
                  Retreat<small>Pick a new tile</small>
                </span>
                <kbd>Q</kbd>
              </button>
              <button onClick={() => answer(1)}>
                <Swords />
                <span>
                  Duel<small>Fight for {tileName(tile)}</small>
                </span>
                <kbd>E</kbd>
              </button>
            </div>
            <p>No choice means retreat. Duels cost no credits.</p>
          </>
        ) : draw ? (
          <>
            <div className="swordRow">
              {(hand ? [1, 2, 3, 4, 5] : [0]).map((p) => {
                const used = p !== 0 && !active(hand, p - 1);
                return (
                  <button
                    key={p}
                    className="bladeCard"
                    style={bladeStyle(p)}
                    disabled={used}
                    onClick={() => answer(p)}
                    aria-label={
                      blades[p] + ", power " + (p || 1) + (used ? ", used" : "")
                    }
                  >
                    <b>{p || 1}</b>
                    <Sword power={p} />
                    <strong>{blades[p]}</strong>
                    {used && (
                      <small>
                        <LockKeyhole /> Spent
                      </small>
                    )}
                  </button>
                );
              })}
            </div>
            <p>
              Highest wins.{" "}
              {hand
                ? "Played swords are spent."
                : "Wooden swords are reusable."}
              　·　Auto {blades[fallback]}
            </p>
          </>
        ) : fight ? (
          <>
            <div className="swordRow">
              {contenders.map((i) => {
                const power = record!.swords[i];
                const won = winner === i && (!tied || sudden);
                return (
                  <div
                    key={i}
                    className={"bladeCard turned " + (won ? "victor" : "")}
                    style={bladeStyle(sudden ? 5 : power)}
                  >
                    <div className="clashBack" aria-hidden>
                      <Swords />
                    </div>
                    {!sudden && <b>{power || 1}</b>}
                    {sudden ? (
                      <div className="runeDraw">{record!.sudden[i]}</div>
                    ) : (
                      <Sword power={power} />
                    )}
                    <strong>{sudden ? "Rune draw" : blades[power]}</strong>
                    <span>
                      <Portrait index={avatar(i)} />
                      {i === next.seat ? "You" : who(i)}
                      {won && <Crown />}
                    </span>
                  </div>
                );
              })}
            </div>
            <p>
              {tied && !sudden
                ? "Tied leaders draw unique runes. Highest rune wins."
                : (sudden ? "Highest rune wins. " : "") +
                  (winner === next.seat
                    ? "You keep the tile."
                    : "Your backup is " +
                      tileName(assigned![next.seat]) +
                      ".") +
                  " No credits spent."}
            </p>
          </>
        ) : (
          <>
            <div className="soloClaim">
              <Portrait index={avatar(0)} />
              <ArrowRight />
              <b>{tileName(clash)}</b>
            </div>
            <p>
              {stage === 4
                ? "All rivals retreated."
                : "No one else chose this tile."}{" "}
              No sword spent.
            </p>
          </>
        )}
      </section>
    </div>
  );
}

export function DuelLog({
  snap,
  index,
  who,
}: {
  snap: Snapshot;
  index: number;
  who: (i: number) => string;
}) {
  const c = snap.practice?.clashes[index];
  if (!c) return null;
  const assigned = snap.history[index].assigned;
  const clashes = [...new Set(c.claim.filter((_, i) => c.swords[i] !== NONE))];
  return (
    <>
      {seats
        .filter((i) => c.primary[i] !== c.claim[i])
        .map((i) => (
          <span className="logEntry" key={"r" + i}>
            {who(i)} retreated · {tileName(c.primary[i])} →{" "}
            {tileName(c.claim[i])}
          </span>
        ))}
      {clashes.map((t) => (
        <span key={t} className="logEntry">
          {who(assigned.indexOf(t))} won {tileName(t)} ·{" "}
          {seats
            .filter((i) => c.claim[i] === t)
            .map(
              (i) =>
                who(i) +
                " " +
                blades[c.swords[i]] +
                (c.sudden[i] ? " (rune " + c.sudden[i] + ")" : "") +
                (assigned[i] !== t ? " → " + tileName(assigned[i]) : ""),
            )
            .join(", ")}
        </span>
      ))}
    </>
  );
}
