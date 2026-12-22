import React, { useLayoutEffect, useRef, useState } from "react";
import {
  active,
  intactTiles,
  seats,
  NONE,
} from "../../../packages/sdk/src/index.ts";
import { tileName, type Snapshot, type Result } from "./model.ts";
import { reasons, beatScore, distanceLabel } from "./Collapse.tsx";
import { Portrait } from "./Guide.tsx";

export const victorySeconds = 4.5;
export type Act =
  | "play"
  | "opening"
  | "reveal"
  | "recap"
  | "flight"
  | "brief"
  | "story"
  | "restore";
export type Shot = {
  act: Act;
  start: number;
  duration: number;
  pace?: number;
  pause?: number;
};
export const wallSeconds = (shot: Shot) =>
  Math.max(0, ((shot.pause ?? performance.now()) - shot.start) / 1000);

// World animation curves use the reference shot lengths. Compress the
// entire shot when a live client joins late so the last tile still lands.
export function seconds(shot: Shot) {
  const scale =
    shot.act === "opening"
      ? 5.6
      : shot.act === "flight"
        ? 7.2
        : (shot.pace ?? 0);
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
  function play(act: Act, duration = 0, pace?: number) {
    setShot({ act, duration, pace, start: performance.now() });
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

function describeHit(reason: number, tile: number, to: number, from?: number) {
  const d = distanceLabel(tile, to);
  const label = d + (d === "1" ? " tile" : " tiles");
  if (reason === 2 && from != null && from < 20)
    return (
      "Rival dodged farther · " + distanceLabel(tile, from) + " → " + label
    );
  if (reason === 1) return "Rival struck the red · " + label;
  if (reason === 5) return "Correct prediction saved a rival · " + label;
  if (reason === 7)
    return "Tied · Last Landing closest to the red, then board order";
  return reasons[reason] + (reason === 4 ? "" : " · " + label);
}
export function cause(
  round: Result,
  i: number,
  wave: boolean,
  before?: number[],
) {
  const tile = round.victims[i];
  const hit = round.report?.waves.findIndex((w) => w[1] === i) ?? -1;
  if (hit >= 0)
    return (
      "Red wave " +
      (hit + 1) +
      " from " +
      tileName(tile) +
      " · " +
      describeHit(
        round.report!.waves[hit][2],
        tile,
        round.report!.to[i],
        before?.[i],
      )
    );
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
  const gone = round?.report?.waves.length
    ? round.report.waves.map((w) => w[1]).filter((i) => i < 6)
    : round
      ? seats.filter((i) => active(round.eliminated, i))
      : [];
  const paid = round ? seats.filter((i) => active(round.paid, i)) : [];
  const survivors = intactTiles(s.alive);
  const count = intactTiles(s.intact).length;
  const wave = previous?.s.phase === 2;
  const { act, duration } = shot;
  const [elapsed, tick] = useState(0);
  useLayoutEffect(() => {
    if (!["recap", "flight", "reveal"].includes(act) || shot.pause != null)
      return;
    const step = () =>
      tick(act === "reveal" ? seconds(shot) : wallSeconds(shot));
    step();
    const id = setInterval(step, 50);
    return () => clearInterval(id);
  }, [shot]);
  if (act === "play" || act === "story" || act === "restore") return null;
  if (act === "opening") {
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
          <strong>Choose a tile. Survive the curse.</strong>
        </div>
        <button className="skipFilm" onClick={skip}>
          Skip intro
        </button>
      </div>
    );
  }
  if (!round || !previous) return null;
  if (act === "reveal" && wave && round.report) {
    const report = round.report,
      waves = report.waves;
    const short = (shot.pace ?? duration) < 3;
    const index = short
      ? Math.min(
          waves.length - 1,
          Math.floor((elapsed / duration) * waves.length),
        )
      : Math.min(waves.length - 1, Math.floor((elapsed - 1.59) / 1.22));
    const current = waves[index];
    const held = round.spent === 0;
    const duel = report.finalists[0] < 6;
    const draw = current?.[2] === 6;
    const lastCurse = snap.guardians && s.phase === 3 && round.red !== 0;
    const automatic =
      lastCurse && !round.assigned.includes(waves.at(-1)?.[0] ?? -1);
    const measuring =
      lastCurse &&
      !short &&
      index === waves.length - 1 &&
      elapsed < 2.72 + index * 1.22;
    const finalists = current
      ? seats.filter(
          (i) =>
            active(previous.s.alive, i) &&
            !waves.slice(0, index).some((w) => w[1] === i),
        )
      : [];
    const distances = current
      ? finalists
          .map((i) => who(i) + " · " + distanceLabel(current[0], report.to[i]))
          .join("　 ")
      : "";
    const scored = [0, 0];
    let last = 0;
    if (duel)
      for (let i = 0; i < 3; i++) {
        last = i;
        if (++scored[beatScore(report, i)] === 2) break;
      }
    const [signals, flips] = report.beats[last];
    return (
      <div
        className={"beat waveBeat" + (lastCurse ? " lastDetonation" : "")}
        role="status"
      >
        {lastCurse && <div className="lastTitle">The Last Curse</div>}
        <span key={index + (measuring ? "-distance" : "-result")}>
          {measuring && current && finalists.length === 2 ? (
            <>
              {tileName(current[0])} · Distance to the curse
              <small>{distances}</small>
            </>
          ) : current ? (
            <>
              {draw ? (
                "Shared Victory · " + survivors.map(who).join(" & ")
              ) : (
                <>
                  {index + 1} / {waves.length}　·　{tileName(current[0])} →{" "}
                  {who(current[1])}
                </>
              )}
              <small>
                {draw
                  ? "Equal at " +
                    distanceLabel(current[0], report.to[survivors[0]]) +
                    " · Neither had an advantage"
                  : current[2] === 4
                    ? report.finalists
                        .map((i, j) => who(i) + " " + scored[j])
                        .join("  /  ") +
                      " · " +
                      (report.beats[last][2]
                        ? "Signal timeout"
                        : report.finalists
                            .map((i) =>
                              active(signals ^ flips, i) ? "Right" : "Left",
                            )
                            .join(" vs "))
                    : describeHit(
                        current[2],
                        current[0],
                        report.to[current[1]],
                        previous.s.pos[current[1]],
                      ) +
                      (index > 0 ? " · Rechecked after the previous hit" : "")}
              </small>
            </>
          ) : lastCurse ? (
            automatic ? (
              "Last safe stone broken · The red fires now"
            ) : (
              "The final stone awakens"
            )
          ) : held ? (
            "Everyone held · Next turn, everyone strikes"
          ) : round.red ? (
            "Strikes revealed"
          ) : round.green ? (
            "Treasure uncovered"
          ) : (
            "No red tiles"
          )}
        </span>
      </div>
    );
  }
  if (act === "reveal")
    return (
      <div role="status" className="beat">
        <span key={elapsed < 1.55 ? "land" : elapsed < 3.2 ? "curse" : "drop"}>
          {s.phase === 3 && !wave && elapsed >= 1.55 && gone.length ? (
            <>
              {survivors.map(who).join(" & ")} survived
              <small>
                {gone
                  .map((i) => who(i) + " · " + tileName(round.victims[i]))
                  .join("　 ")}{" "}
                fell on red
              </small>
            </>
          ) : elapsed < 1.55 ? (
            wave ? (
              "Wizards take flight"
            ) : (
              "Landings sealed"
            )
          ) : elapsed < 3.2 ? (
            round.red ? (
              wave ? (
                "Red waves strike the nearest wizards"
              ) : (
                "The curse awakens"
              )
            ) : round.green ? (
              "Emerald tiles revealed"
            ) : (
              "No red tiles"
            )
          ) : round.red ? (
            "The cursed tiles fall"
          ) : (
            "All wizards survive"
          )}
        </span>
      </div>
    );
  const brief = act === "brief";
  const awakening = s.phase === 2 && previous.s.phase === 1 && !!snap.guardians;
  const dual = s.phase === 3 && survivors.length === 2;
  const flying = act === "flight";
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
    <div
      className={
        brief
          ? "recap brief"
          : "recap returnReport" +
            (flying ? " inFlight" : "") +
            (awakening ? " awakening" : "") +
            (s.phase === 3 ? " towardsVictory" : "")
      }
      style={
        {
          "--journey-duration": duration + "s",
          "--remaining": left,
        } as React.CSSProperties
      }
    >
      {flying && <div className="movingMist" aria-hidden />}
      {awakening && (
        <div className="awakeningLine">
          <b>Collapse</b>
          <span>Break a red stone and the nearest wizard falls.</span>
        </div>
      )}
      <article>
        <div role="status">
          <small>✦　Round {previous.s.turn} complete　✦</small>
          <h2>
            {dual
              ? "Shared Victory"
              : !gone.length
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
                <p>{cause(round, i, wave, previous.s.pos)}</p>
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
              {wave && round.report
                ? round.assigned[seat] === NONE
                  ? "Hold −1 · Smash next"
                  : "No refill in Collapse"
                : wave && round.assigned[seat] === NONE
                  ? "Hold −1 · Survived +1"
                  : s.credits[seat] === snap.practice.cap
                    ? "Credit limit reached"
                    : "Survived +1"}{" "}
              · {s.credits[seat]} / {snap.practice.cap} credits
            </p>
          )}
          {!brief && (
            <p>
              {dual
                ? survivors.map(who).join(" & ") +
                  " · The final wave tied. The remaining pot is shared."
                : survivors.length === 1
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
        {!brief && s.phase !== 3 && (
          <div className="countdown">
            <span className="nextRound">Round {s.turn} in</span>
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
              {Math.ceil(duration * left)}s
            </span>
          </div>
        )}
      </article>
    </div>
  );
}
