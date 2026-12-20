import React, { useEffect, useRef } from "react";
import type { Actor } from "./portraits.ts";
import { hues, attacks, elements } from "./socialProtocol.ts";

export function Character(props: Actor) {
  const { index, guide, victory, pose } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let closed = false,
      unmount: (() => void) | undefined;
    import("./portraits.ts")
      .then(({ mount }) => {
        if (!closed && canvas.current) unmount = mount(canvas.current, props);
      })
      .catch(() => {
        /* The static, locally bundled portrait remains available. */
      });
    return () => {
      closed = true;
      unmount?.();
    };
  }, [index, guide, victory, pose]);
  const side = guide || victory ? 384 : 128;
  return (
    <canvas
      key={index + ":" + pose}
      className="actor"
      ref={canvas}
      width={side}
      height={side}
      aria-hidden
    />
  );
}
export function LivingPortrait({
  index,
  ghost,
  challenged,
  animated,
}: {
  index: number;
  ghost: boolean;
  challenged: boolean;
  animated: boolean;
}) {
  const pose = ghost ? 2 : challenged ? 1 : 0;
  const row = [0, 0, 1, 2, 2, 1][index];
  const sun = [1, 4, 5].includes(index);
  const cx = (sun ? 228 : 220) + pose * (sun ? 396 : 394);
  const cy = [248, 638, 1030][row];
  const side = 366;
  return (
    <span
      className={
        "face living " +
        (ghost ? "spirit" : "element" + index) +
        (challenged ? " challenged" : "")
      }
      data-wizard={index}
      data-state={ghost ? "ghost" : challenged ? "challenged" : "idle"}
      style={
        {
          "--hue": ghost ? "#b8bffc" : hues[index],
          backgroundImage:
            "url(/characters/" + (sun ? "sun" : "moon") + ".webp)",
          backgroundSize: 125400 / side + "%",
          backgroundPosition:
            ((cx - side / 2) / (1254 - side)) * 100 +
            "% " +
            ((cy - side / 2) / (1254 - side)) * 100 +
            "%",
        } as React.CSSProperties
      }
    >
      {animated && <Character index={index} pose={pose} />}
      <span className="aura" aria-hidden />
    </span>
  );
}

export function Victory({
  index,
  animated,
}: {
  index: number;
  animated: boolean;
}) {
  return (
    <div
      className="victoryPose"
      style={
        {
          "--hue": hues[index],
          backgroundPosition:
            (index % 3) * 50 + "% " + (index >= 3 ? 100 : 0) + "%",
        } as React.CSSProperties
      }
    >
      {animated && <Character index={index} pose={0} victory />}
    </div>
  );
}
export function Identity({ index }: { index: number }) {
  return (
    <span className="identityDetail" style={{ color: hues[index] }}>
      <b>{elements[index]}</b> · {attacks[index]}
    </span>
  );
}
