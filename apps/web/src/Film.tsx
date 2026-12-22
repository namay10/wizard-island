import React, { useRef, useEffect, useState } from "react";
import { ChevronRight, Volume2, VolumeX } from "lucide-react";
import { compose } from "./restoration.ts";
import { type Shot, wallSeconds } from "./Sequence.tsx";
import "./film.css";

export const storySeconds = 7;
const images = new Map<string, Promise<HTMLImageElement>>();
function loadImage(path: string) {
  const cached = images.get(path);
  if (cached) return cached;
  const img = new Image();
  img.src = path;
  const loaded = img
    .decode()
    .then(() => img)
    .catch((error) => {
      images.delete(path);
      throw error;
    });
  images.set(path, loaded);
  return loaded;
}
function prologueAssets() {
  return Promise.all([
    import("./prologue.ts"),
    loadImage("/characters/lyra-moon.webp"),
    loadImage("/story/home.jpg"),
  ]);
}
export function preloadStory(ending: boolean) {
  const assets = ending
    ? Promise.all([
        loadImage("/story/home.jpg"),
        loadImage("/story/guardians.png"),
      ])
    : prologueAssets();
  void assets.catch(() => {});
}
type Props = {
  shot: Shot;
  skip: () => void;
  winners: number[];
  labels: string[];
  audio: boolean;
  toggle: () => void;
  sound: (cue: "bell" | "cutBell" | "answer" | "wind" | "summon") => void;
  reduced: boolean;
};
const opening: [number, string, string][] = [
  [0, "Lyra", "That’s my home. It’s falling."],
  [2.1, "Lyra", "Five curses are pulling it down."],
  [4.38, "Lyra", "Take my light. Bring us home."],
];
const victoryLines = (
  shared: boolean,
  names: string,
): [number, string, string][] =>
  shared
    ? [
        [0, "Lyra", "All these years, I thought it was a reflection."],
        [3.7, "The lost inscription", "Two hands may carry a single light."],
        [6.6, "Lyra", "You brought us home. Both of you."],
      ]
    : [
        [0, "Lyra", "Wait… that light. It’s your magic!"],
        [3.3, "Lyra", "Hear that?"],
        [5.85, "Lyra", names + "… you brought us home."],
      ];
export function Film({
  shot,
  skip,
  winners,
  labels,
  audio,
  toggle,
  sound,
  reduced,
}: Props) {
  const intro = shot.act === "story",
    shared = winners.length === 2;
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage =
    useRef<ReturnType<typeof import("./prologue.ts").stagePrologue>>(undefined);
  const [index, setIndex] = useState(0);
  const names = labels.join(" & ");
  const lines = intro ? opening : victoryLines(shared, names);
  const [, speaker, line] = lines[index];
  const actorKey = winners.join("-");
  const callbacks = useRef({ skip, sound });
  callbacks.current = { skip, sound };
  const heard = useRef(new Set<number>());
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        callbacks.current.skip();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!intro || reduced) return;
    const node = canvas.current!;
    let closed = false;
    // Keep the film clock independent of texture decoding. The illustrated
    // fallback also covers devices without a second available WebGL context.
    void prologueAssets()
      .then(([{ stagePrologue }, portrait, home]) => {
        if (!closed) stage.current = stagePrologue(node, portrait, home);
      })
      .catch(() => {});
    return () => {
      closed = true;
      node.removeAttribute("data-ready");
      stage.current?.dispose();
      stage.current = undefined;
    };
  }, [intro, reduced]);
  useEffect(() => {
    const node = canvas.current!;
    const ctx = intro ? null : node.getContext("2d");
    const cues: (readonly [number, Parameters<typeof sound>[0]])[] = intro
      ? [
          [0.22, "cutBell"],
          [1.82, "summon"],
          [5.06, "wind"],
        ]
      : [
          [0.15, "wind"],
          [1.5, "summon"],
          [4.55, "bell"],
          ...(shared ? [[5.3, "answer"] as const] : []),
        ];
    let frame = 0,
      previousLine = -1,
      paint = -1;
    const render = () => {
      const t = wallSeconds(shot);
      let n = lines.length - 1;
      while (n > 0 && t < lines[n][0]) n--;
      const newLine = previousLine !== n;
      if (newLine) {
        setIndex(n);
        previousLine = n;
      }
      if (newLine || (!reduced && t - paint >= 1 / 60 - 0.001)) {
        if (ctx) compose(ctx, reduced ? 6.5 : t, winners);
        if (stage.current)
          node.toggleAttribute("data-ready", stage.current.draw(t));
        paint = t;
      }
      for (const [at, cue] of cues)
        if (
          !heard.current.has(at) &&
          t >= at &&
          t - at < (cue === "cutBell" ? 3 : 0.45) &&
          audio
        ) {
          callbacks.current.sound(cue);
          heard.current.add(at);
        }
      if (t < shot.duration && shot.pause == null)
        frame = requestAnimationFrame(render);
    };
    render();
    return () => cancelAnimationFrame(frame);
  }, [shot, actorKey, reduced, audio]);
  return (
    <section
      className={
        "cinematic " +
        (intro ? "prologue" : "restoration") +
        (shared ? " paired" : "") +
        (index >= 2 ? " late" : "")
      }
      role="dialog"
      aria-modal="true"
      aria-label={intro ? "Lyra’s story" : "Island restoration"}
      style={{ "--screen-time": shot.duration + "s" } as React.CSSProperties}
      data-frame={index}
    >
      <div className="sceneArt" aria-hidden>
        {intro ? (
          <div className="storyFallback" />
        ) : (
          <>
            <div className="castlePlate" />
            {winners.map((id, i) => (
              <div
                className={"guardianSprite hero" + i}
                data-hero={id}
                key={id}
                style={{
                  backgroundPosition:
                    (id % 3) * 50 + "% " + (id >= 3 ? 100 : 0) + "%",
                }}
              />
            ))}
          </>
        )}
        <canvas ref={canvas} width="1600" height="900" />
      </div>
      <div className="sceneControls">
        <button
          className="filmSound"
          aria-label={audio ? "Mute effects" : "Enable effects"}
          aria-pressed={audio}
          onClick={toggle}
        >
          {audio ? <Volume2 /> : <VolumeX />}
        </button>
        <button className="skipStory" autoFocus onClick={skip}>
          {intro ? "Skip intro" : "Skip ending"} <ChevronRight size={17} />
        </button>
      </div>
      <div className="storyCaption" aria-live="polite">
        {!intro && index === 2 && (
          <div className="coronation">
            <h1>{shared ? "Shared Victory" : "Victory"}</h1>
            <p>
              {names}　·　Guardian{shared ? "s" : ""} of Wizard Island
            </p>
          </div>
        )}
        <div className="verse" key={index}>
          <span>{speaker}</span>
          <p>{line}</p>
        </div>
      </div>
      <div
        className="filmTime"
        style={{ animationDuration: shot.duration + "s" }}
      />
    </section>
  );
}
