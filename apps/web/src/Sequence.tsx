import React, { useLayoutEffect, useRef, useState } from "react";
import {
  active,
  intactTiles,
  seats,
  NONE,
} from "../../../packages/sdk/src/index.ts";
import { tileName, type Snapshot, type Result } from "./model.ts";
import { Portrait } from "./Guide.tsx";

export const victorySeconds = 4.5;
export type Act = "play" | "opening" | "reveal" | "recap" | "flight" | "brief";
export type Shot = {
  act: Act;
  start: number;
  duration: number;
  pause?: number;
};
const wallSeconds = (shot: Shot) =>
  Math.max(0, ((shot.pause ?? performance.now()) - shot.start) / 1000);

// World animation curves use the reference shot lengths. Compress the
// entire shot when a live client joins late so the last tile still lands.
export function seconds(shot: Shot) {
  const scale = shot.act === "opening" ? 5.6 : shot.act === "flight" ? 7.2 : 0;
  return (
    wallSeconds(shot) * (scale && shot.duration ? scale / shot.duration : 1)
  );
}
export function useSequence(paused: boolean, complete: (act: Act) => void) {
  const [shot, setShot] = useState<Shot>({
    act: "play",
    start: 0,
    duration: 0,
  });
  const callback = useRef(complete);
  callback.current = complete;
  function play(act: Act, duration = 0) {
    setShot({ act, duration, start: performance.now() });
  }
  useLayoutEffect(() => {
    if (shot.act === "play") return;
    if (paused) {
      if (shot.pause == null) setShot({ ...shot, pause: performance.now() });
      return;
    }
    if (shot.pause != null) {
      setShot({
        ...shot,
        start: shot.start + performance.now() - shot.pause,
        pause: undefined,
      });
      return;
    }
    const id = setTimeout(
      () => callback.current(shot.act),
      (shot.duration - wallSeconds(shot)) * 1000,
    );
    return () => clearTimeout(id);
  }, [shot, paused]);
  return { shot, play };
}

export function cause(round: Result, i: number, wave: boolean) {
  const tile = round.victims[i];
  return wave
    ? "Nearest to the red wave from " +
        tileName(tile) +
        (active(round.tied, tile) ? " · Tie broken by seed" : "")
    : "Landed on red at " + tileName(tile);
}

export function Interlude({
  shot,
  snap,
  previous,
  who,
  avatar,
  primary,
  skip,
}: {
  shot: Shot;
  snap: Snapshot;
  previous?: Snapshot;
  who: (i: number) => string;
  avatar: (i: number) => number;
  primary?: number;
  skip: () => void;
}) {
  const { s, history, seat } = snap;
  const round = history.at(-1);
  const gone = round ? seats.filter((i) => active(round.eliminated, i)) : [];
  const paid = round ? seats.filter((i) => active(round.paid, i)) : [];
  const survivors = intactTiles(s.alive);
  const count = intactTiles(s.intact).length;
  const wave = previous?.s.phase === 2;
  const { act, duration } = shot;
  const [elapsed, tick] = useState(0);
  useLayoutEffect(() => {
    if ((act !== "recap" && act !== "reveal") || shot.pause != null) return;
    const step = () => tick(seconds(shot));
    step();
    const id = setInterval(step, 50);
    return () => clearInterval(id);
  }, [shot]);
  if (act === "play") return null;
  if (act === "opening" || act === "flight") {
    const first = act === "opening";
    return (
      <div
        className="journey"
        style={
          {
            animationPlayState: shot.pause == null ? "running" : "paused",
            "--journey-duration": duration + "s",
          } as React.CSSProperties
        }
      >
        <div className="veil" />
        <div className="proclamation" role="status">
          <span>
            ✦　 {s.phase === 2 ? "Island collapse" : "The landing"} 　✦
          </span>
          <h2>Round {s.turn}</h2>
          <strong>
            {first
              ? "Choose a tile. Survive the curse."
              : survivors.length +
                " wizards  ·  " +
                count +
                " " +
                (count === 1 ? "tile" : "tiles") +
                " left"}
          </strong>
          {!first && (
            <p>
              {s.phase === 2
                ? "Hover, then smash a tile or spend a credit to hold."
                : "Spent tiles are gone. Choose a new landing."}
            </p>
          )}
        </div>
        {first && (
          <button className="skipFilm" onClick={skip}>
            Skip intro
          </button>
        )}
      </div>
    );
  }
  if (!round || !previous) return null;
  if (act === "reveal")
    return (
      <div role="status" className="beat">
        <span key={elapsed < 1.55 ? "land" : elapsed < 3.2 ? "curse" : "drop"}>
          {elapsed < 1.55
            ? wave
              ? "Wizards take flight"
              : "Landings sealed"
            : elapsed < 3.2
              ? round.red
                ? wave
                  ? "Red waves strike the nearest wizards"
                  : "The curse awakens"
                : round.green
                  ? "Emerald tiles revealed"
                  : "No red tiles"
              : round.red
                ? "The cursed tiles fall"
                : "All wizards survive"}
        </span>
      </div>
    );
  const brief = act === "brief";
  const moved =
    !wave &&
    primary != null &&
    seat >= 0 &&
    round.assigned[seat] < 20 &&
    primary !== round.assigned[seat];
  const clash = snap.practice?.clashes.at(-1);
  const victors = clash
    ? seats.filter(
        (i) => clash.swords[i] !== NONE && clash.claim[i] === round.assigned[i],
      )
    : [];
  const left = Math.max(0, 1 - elapsed / duration);
  return (
    <div className={brief ? "recap brief" : "recap"}>
      <article>
        <div role="status">
          <small>✦　Round {previous.s.turn} complete　✦</small>
          <h2>
            {!gone.length
              ? "Everyone survived"
              : gone.length === 1
                ? "One wizard fell"
                : gone.length + " wizards fell"}
          </h2>
          {gone.map((i) => (
            <div key={i} className="loss">
              <Portrait index={avatar(i)} />
              <div>
                <strong>
                  {who(i)}
                  {i === seat ? " (you)" : ""}
                </strong>
                <p>{cause(round, i, wave)}</p>
              </div>
            </div>
          ))}
          {!!victors.length && (
            <p>
              Duels won ·{" "}
              {victors
                .map((i) => who(i) + " at " + tileName(round.assigned[i]))
                .join(" · ")}
            </p>
          )}
          {moved && (
            <p>
              {tileName(primary)} was contested. You landed on{" "}
              {tileName(round.assigned[seat])} instead.
            </p>
          )}
          {!!paid.length && (
            <p className="reward">
              ✧ {paid.map(who).join(", ")} ·{" "}
              {round.share
                ? (round.share / 1e9).toLocaleString("en-US", {
                    maximumFractionDigits: 9,
                  }) +
                  " SOL" +
                  (paid.length > 1 ? " each" : "")
                : "Green tile, empty pot"}
            </p>
          )}
          {snap.practice && survivors.includes(seat) && s.phase !== 3 && (
            <p className="creditGain">
              {wave && round.assigned[seat] === NONE
                ? "Hold −1 · Survived +1"
                : s.credits[seat] === snap.practice.cap
                  ? "Credit limit reached"
                  : "Survived +1"}{" "}
              · {s.credits[seat]} / {snap.practice.cap} credits
            </p>
          )}
          {!brief && (
            <p>
              {survivors.length === 1
                ? who(survivors[0]) + " is the last wizard standing."
                : survivors.length +
                  " wizards remain · " +
                  count +
                  " " +
                  (count === 1 ? "tile" : "tiles") +
                  " left"}
            </p>
          )}
        </div>
        {!brief && (
          <div className="countdown">
            {s.phase === 3 ? "Victory in" : "Round " + s.turn + " in"}
            <span>
              <svg viewBox="0 0 50 50" aria-hidden="true">
                <circle
                  cx="25"
                  cy="25"
                  r="23"
                  pathLength="100"
                  strokeDasharray={100 * left + " 100"}
                />
              </svg>
              {Math.ceil(duration * left)}
            </span>
          </div>
        )}
      </article>
    </div>
  );
}
