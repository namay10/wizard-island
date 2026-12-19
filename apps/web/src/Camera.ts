import { useRef, useEffect, type PointerEvent } from "react";

const degrees = Math.PI / 180;
export function preset(mode = 1) {
  return {
    angle: mode === 2 ? 0 : mode === 3 ? -0.46 : 43 * degrees,
    elevation:
      mode === 2 ? Math.PI / 2 - 0.001 : mode === 3 ? 0.51 : 48 * degrees,
    zoom: 1,
    x: 0,
    y: 0,
  };
}
export type View = ReturnType<typeof preset>;

const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(n, high));

export function useCamera(enabled: boolean, escape: () => void) {
  const view = useRef(preset());
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    pan: boolean;
    start: View;
  } | null>(null);
  const moved = useRef(false);
  function camera(mode = 1) {
    view.current = preset(mode);
  }
  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      )
        return;
      if (event.key === "Escape") escape();
      else if (enabled && /^[123rR]$/.test(event.key))
        camera(Number(event.key) || 1);
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  useEffect(() => {
    if (!enabled) {
      drag.current = null;
      if (frame.current) delete frame.current.dataset.dragging;
    }
  }, [enabled]);
  const gestures = {
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
    onWheel: (event: React.WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      const units =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      const v = view.current;
      v.zoom = clamp(
        v.zoom * Math.exp(-event.deltaY * units * 0.001),
        0.72,
        1.5,
      );
    },
    onPointerDownCapture: (event: PointerEvent<HTMLDivElement>) => {
      if (!event.isPrimary || event.button === 1) return;
      moved.current = false;
      drag.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        pan: event.button === 2 || event.shiftKey,
        start: { ...view.current },
      };
    },
    onPointerMoveCapture: (event: PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.id !== event.pointerId || !event.buttons) return;
      const dx = event.clientX - d.x,
        dy = event.clientY - d.y;
      if (!moved.current) {
        if (Math.hypot(dx, dy) < 5) return;
        moved.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.dragging = "true";
      }
      const v = view.current;
      if (d.pan) {
        v.x = clamp(d.start.x + dx / innerWidth, -0.23, 0.23);
        v.y = clamp(d.start.y + dy / innerHeight, -0.28, 0.28);
      } else {
        v.angle = d.start.angle - dx * 0.006;
        v.elevation = clamp(
          d.start.elevation + dy * 0.005,
          0.45,
          Math.PI / 2 - 0.001,
        );
      }
    },
    onLostPointerCapture: endDrag,
    onPointerUpCapture: endDrag,
    onPointerCancel: endDrag,
    onClickCapture: (event: React.MouseEvent) => {
      if (moved.current && event.detail) event.stopPropagation();
    },
  };
  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
    delete event.currentTarget.dataset.dragging;
  }
  return { view, frame, camera, gestures: enabled ? gestures : {} };
}
