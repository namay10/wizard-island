import { Orbit, Grid2X2, Clapperboard, Compass } from "lucide-react";
import React, { useEffect, useState } from "react";
import { Character } from "./Character.tsx";
export function Portrait({ index }: { index: number }) {
  return (
    <span
      className="face"
      style={{
        backgroundPosition:
          (index % 3) * 50 + "% " + (index >= 3 ? 100 : 0) + "%",
      }}
    />
  );
}
export function Guide({
  message,
  expression,
  help,
  mode,
  essential,
  persistent = false,
  animated,
}: {
  message: string;
  expression: number;
  help: () => void;
  mode: string;
  essential: boolean;
  persistent?: boolean;
  animated: boolean;
}) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    setShow(true);
    if (persistent) return;
    const timeout = setTimeout(() => setShow(false), 5400);
    return () => clearTimeout(timeout);
  }, [message, persistent]);
  if (mode === "Hidden") return null;
  return (
    <button className="guide" aria-label="Ask Lyra how to play" onClick={help}>
      <span className={"lyra expression" + expression}>
        {animated && <Character guide index={0} pose={expression} />}
      </span>
      {show && (mode === "Full" || essential) && (
        <span key={message} role="status" className="speech">
          {message}
        </span>
      )}
    </button>
  );
}
export function Settings({
  camera,
  settings,
  update,
}: {
  camera?: (preset: number) => void;
  settings: Record<string, string>;
  update: (key: string, value: string) => void;
}) {
  return (
    <>
      <h2>Island settings</h2>
      {Object.entries({
        Graphics: ["Auto", "Low", "Medium", "High", "2D"],
        Guidance: ["Full", "Essential", "Hidden"],
        Motion: ["System", "Reduced", "Full"],
        Cinematics: ["On", "Off"],
        Interactions: ["On", "Off"],
        Music: ["On", "Off"],
        Effects: ["On", "Off"],
      }).map(([key, values]) => (
        <label className="setting" key={key}>
          {key}
          <select
            aria-label={key}
            value={settings[key]}
            onChange={(e) => update(key, e.target.value)}
          >
            {values.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      ))}
      {camera && (
        <fieldset className="camera">
          <legend>Board camera</legend>
          {[Orbit, Grid2X2, Clapperboard, Compass].map((Icon, j) => {
            const label = [
              "Adventure",
              "Tactical",
              "Cinematic",
              "Reset camera",
            ][j];
            return (
              <button
                key={label}
                aria-label={label}
                onClick={() => camera(j + 1)}
              >
                <Icon />
                {label}
                <kbd>{j === 3 ? "R" : j + 1}</kbd>
              </button>
            );
          })}
        </fieldset>
      )}
      <p>
        Drag to orbit, scroll to zoom, or right-drag or Shift-drag to pan. Use
        1, 2 or 3 for camera views and R to reset. Esc clears your choices. Turn
        off Interactions to hide chat and disable portrait spells.
      </p>
    </>
  );
}
