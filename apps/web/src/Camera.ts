import { useRef, useEffect, type PointerEvent } from "react";
import type { View } from "./Island.tsx";

export function preset(mode = 1): View {
  return {
    angle: mode === 3 ? -0.46 : 0,
    elevation: mode === 2 ? 1.57 : mode === 3 ? 0.46 : 0.8,
    zoom: 1,
    x: 0,
    y: 0,
    manual: false,
  };
}
function between(x: number, a: number, b: number) {
  return Math.max(a, Math.min(x, b));
}
export function useCamera(enabled: boolean, escape: () => void) {
  const view = useRef(preset()),
    frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    pan: boolean;
    start: View;
  } | null>(null);
  const moved = useRef(false);
  function camera(i: number) {
    view.current = { ...preset(i), manual: true };
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (
        !enabled ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement
      )
        return;
      if (e.key === "Escape") {
        escape();
        return;
      }
      if ("123rR".includes(e.key)) {
        camera(Number(e.key) || 1);
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  const gestures = {
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onWheel: (e: React.WheelEvent) => {
      const v = view.current;
      v.manual = true;
      v.zoom = between(v.zoom * Math.exp(-e.deltaY * 0.001), 0.76, 1.42);
    },
    onPointerDownCapture: (e: PointerEvent<HTMLDivElement>) => {
      moved.current = false;
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        pan: e.button === 2 || e.shiftKey,
        start: { ...view.current },
      };
    },
    onPointerMoveCapture: (e: PointerEvent<HTMLDivElement>) => {
      if (!drag.current || !e.buttons) return;
      const { x, y, pan, start } = drag.current,
        dx = e.clientX - x,
        dy = e.clientY - y;
      if (!moved.current && Math.hypot(dx, dy) < 6) return;
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      view.current = {
        ...start,
        manual: true,
        ...(pan
          ? {
              x: between(start.x + dx / innerWidth, -0.18, 0.18),
              y: between(start.y + dy / innerHeight, -0.18, 0.18),
            }
          : {
              angle: start.angle - dx * 0.006,
              elevation: between(start.elevation + dy * 0.006, 0.42, 1.57),
            }),
      };
    },
    onPointerUpCapture: () => {
      drag.current = null;
    },
    onPointerCancel: () => {
      drag.current = null;
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (moved.current && e.detail) {
        e.stopPropagation();
        moved.current = false;
      }
    },
  };
  return { view, frame, camera, gestures };
}
