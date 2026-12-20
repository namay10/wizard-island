import React, { useLayoutEffect, useRef } from "react";
import { hues, attacks } from "./socialProtocol.ts";

// The path stays in the gutter to the left of the medallions. The particles
// are evaluated from time and distance, independent of animation frame rate.
const TAU = Math.PI * 2;
type Pen = CanvasRenderingContext2D;
function flare(c: Pen, x: number, y: number, r: number, color: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(0.38, color + "80");
  light.addColorStop(1, color + "00");
  c.fillStyle = light;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function line(c: Pen, points: number[][], stroke: string, width: number) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = stroke;
  c.lineWidth = width;
  c.stroke();
}
function point(c: Pen, kind: number, t: number) {
  const color = hues[kind];
  c.shadowColor = color;
  c.shadowBlur = 8;
  if (kind !== 1) flare(c, 0, 0, 32, color);
  if (kind === 0) {
    c.rotate(-0.33);
    c.fillStyle = "#0a051a";
    c.beginPath();
    c.arc(0, 0, 12, 0, TAU);
    c.fill();
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.ellipse(
        0,
        0,
        23 + i * 3,
        4 + i * 2,
        0.15 * Math.sin(17 * t + i),
        0,
        TAU,
      );
      c.strokeStyle = ["#fbebff", "#aa9bff", "#b680ff"][i];
      c.lineWidth = 1.7 - i * 0.4;
      c.stroke();
    }
  } else if (kind === 1) {
    // The leading fork points along the path. The three branches share
    // their roots, with the endpoints changing on each discharge.
    const jump = Math.sin(Math.floor(t * 16) * 13) * 4;
    const spine = [
      [-35, -6],
      [-12, 7],
      [1, -5],
      [4, 6],
      [34, -5],
    ];
    c.lineJoin = "miter";
    c.shadowBlur = 9;
    line(c, spine, "#e4812d", 7);
    line(c, spine, "#fff589", 5);
    line(c, spine, "#fffef4", 2.5);
    line(c, [spine[2], [9, -18], [17, -15], [29 + jump, -26]], "#fffebc", 1.8);
    line(c, [spine[1], [-8, 19], [2, 17], [7, 22 + jump]], "#fff7c8", 1.6);
    line(c, [spine[3], [15, 9], [13, 15], [21 + jump, 18]], "#ffeda1", 1);
    flare(c, 33, -5, 6, "#fffde8");
  } else if (kind === 2) {
    // Curl a rolling whitecap back into a dark, transparent wave.
    const swell = 3 * Math.sin(t * 19);
    const water = c.createLinearGradient(-16, 16, 15, -12);
    water.addColorStop(0, "#07254e");
    water.addColorStop(0.49, "#087fa7");
    water.addColorStop(1, "#7dfff2");
    c.shadowBlur = 2;
    c.fillStyle = water;
    c.beginPath();
    c.moveTo(-39, 7);
    c.bezierCurveTo(-14, 14, -13, -29, 12, -23 + swell);
    c.bezierCurveTo(35, -16, 27, 9, 12, 9);
    c.bezierCurveTo(1, 10, 3, -5, 13, -3);
    c.bezierCurveTo(6, -12, -6, 3, 5, 12);
    c.bezierCurveTo(13, 20, 27, 12, 32, 6);
    c.bezierCurveTo(18, 37, -8, 16, -39, 7);
    c.fill();
    c.strokeStyle = "#d4fffa";
    c.lineWidth = 1.6;
    c.stroke();
    for (let n = 0; n < 3; n++) {
      c.beginPath();
      c.moveTo(-28, 9 + n * 1.2);
      c.bezierCurveTo(-5, 6, -6, -24 + n * 4, 16, -18 + n * 4 + swell);
      c.strokeStyle = n === 1 ? "#57e6ef" : "#d9fffe";
      c.lineWidth = 1;
      c.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const f = (t * 2.1 + i * 0.64) % 1;
      flare(
        c,
        10 + Math.cos(i * 3) * 22 * f,
        -19 + swell - 14 * f + Math.sin(i * 5) * 6,
        3 * (1 - f),
        "#ecfffe",
      );
    }
  } else if (kind === 3 || kind === 4) {
    const long = kind === 3,
      w = long ? 7 : 14,
      l = long ? 28 : 17;
    if (!long) c.rotate(7 * t);
    const a = [l, 0],
      b = [-l * 0.18, -w],
      d = [-l, 0],
      e = [-l * 0.18, w],
      m = [0, w * 0.6 * Math.sin(14 * t)];
    for (const [j, verts] of [
      [a, b, m],
      [b, d, m],
      [d, e, m],
      [e, a, m],
    ].entries()) {
      c.fillStyle = [
        "#ffffff",
        color,
        long ? "#5087c9" : "#9a4913",
        long ? "#b6efff" : "#ffe47b",
      ][j];
      line(c, verts.concat([verts[0]]), "#fff6da", 0.74);
      c.fill();
    }
  } else {
    c.shadowBlur = 3;
    for (let i = 0; i < 8; i++) {
      const y = (i - 3.5) * 3.4;
      const length =
        30 + 17 * Math.cos(13 * t + i * 4) + 9 * (1 - Math.abs(y) / 13);
      const tail = c.createLinearGradient(-length, 0, 0, 0);
      tail.addColorStop(0, "#e1380b00");
      tail.addColorStop(0.38, "#fd490ed9");
      tail.addColorStop(1, "#ffed76");
      c.fillStyle = tail;
      c.beginPath();
      c.moveTo(3, y - 4);
      c.quadraticCurveTo(
        -length * 0.6,
        y + 6 * Math.cos(31 * t + i),
        -length,
        y * 0.84,
      );
      c.quadraticCurveTo(
        -length * 0.51,
        y + 9 * Math.cos(26 * t + i),
        0,
        y + 5,
      );
      c.fill();
    }
    const ball = c.createRadialGradient(3, 0, 1, 0, 0, 16);
    ball.addColorStop(0, "#fffdd8");
    ball.addColorStop(0.42, "#ffe66c");
    ball.addColorStop(0.77, "#ff8a1c");
    ball.addColorStop(1, "#f42b0b");
    c.beginPath();
    c.arc(0, 0, 15, 0, TAU);
    c.fillStyle = ball;
    c.fill();
    for (let i = 0; i < 13; i++) {
      c.rotate(2.4);
      flare(c, 12, 0, 4 + Math.sin(t * 21 + i) * 2, "#ffcb57");
    }
  }
}
export function Cast({
  index,
  from,
  to,
}: {
  index: number;
  from: number;
  to: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = canvas.current!,
      root = el.parentElement!;
    const c = el.getContext("2d");
    if (!c) return;
    const start = performance.now();
    let id = 0;
    function setup() {
      const box = (seat: number) =>
        root
          .querySelector<HTMLElement>('[data-seat="' + seat + '"] .portrait')!
          .getBoundingClientRect();
      const a = box(from),
        b = box(to);
      const span = b.top - a.top;
      const r = a.width / 2;
      const range = Math.min(r * 3.35, r * 1.25 + Math.abs(span) * 0.36);
      const w = Math.ceil(range + 104),
        h = Math.ceil(Math.abs(span) + 114);
      const density = Math.min(2, devicePixelRatio);
      el.style.width = w + "px";
      el.style.height = h + "px";
      el.style.left = a.left + r - w + 48 + "px";
      el.style.top = Math.min(a.top, b.top) + r - 57 + "px";
      el.width = w * density;
      el.height = h * density;
      c!.setTransform(density, 0, 0, density, 0, 0);
      const path = (v: number) => [
        w - 48 - range * 4 * v * (1 - v),
        57 + Math.max(0, -span) + span * v,
      ];
      const color = hues[index];
      function frame(now: number) {
        const t = (now - start) / 1000;
        const p = Math.max(0, Math.min(1, (t - 0.105) / 0.635));
        c!.clearRect(0, 0, w, h);
        c!.save();
        c!.lineCap = "round";
        const [x, y] = path(p);
        if (t < 0.74) {
          for (let k = 0; k < (index === 1 ? 3 : 6); k++) {
            const pts = [];
            for (let n = 0; n < 27; n++) {
              const v = n / 26,
                s = Math.max(0, p - v * (index === 1 ? 0.95 : 0.38));
              const [tx, ty] = path(s);
              const j =
                index === 1
                  ? Math.sin(105 * s + Math.floor(t * 17) + k * 0.32) *
                    16 *
                    Math.sin(v * Math.PI)
                  : 4 * Math.sin(s * 18 + k + t * 13);
              pts.push([
                tx + j * (index === 1 ? 1 : v) + Math.cos(k) * 3,
                ty + Math.sin(k + v * 6) * v * 7,
              ]);
            }
            c!.shadowBlur = 10;
            c!.shadowColor = color;
            line(
              c!,
              pts,
              k === 0 ? "#fffdef" : color + "a0",
              k === 0 ? 2.3 : 1,
            );
          }
          for (let n = 0; n < 44; n++) {
            const age = (n * 0.618 + t * 2.15) % 1;
            const [tx, ty] = path(Math.max(0, p - age * 0.42));
            flare(
              c!,
              tx + Math.sin(n * 60) * age * 22,
              ty + Math.cos(4 * n) * age * 20,
              1 + (1 - age) * 4,
              color,
            );
          }
          c!.translate(x, y);
          c!.rotate(Math.atan2(span, 4 * range * (2 * p - 1)));
          const size = (Math.min(1, t * 9) * r) / 35;
          c!.scale(size, size);
          point(c!, index, t);
        } else {
          const f = Math.min(1, (t - 0.74) / 0.51);
          c!.globalAlpha = 1 - f;
          c!.strokeStyle = color;
          c!.lineWidth = 3 * (1 - f);
          c!.shadowBlur = 11;
          c!.shadowColor = color;
          c!.beginPath();
          c!.arc(x, y, r * (0.81 + f * 0.55), 0, TAU);
          c!.stroke();
          for (let i = 0; i < 26; i++) {
            const d =
              r * (0.85 + Math.sqrt(f) * (0.42 + 0.24 * Math.sin(93 * i)));
            flare(
              c!,
              x + d * Math.cos(2.4 * i),
              y + d * Math.sin(2.4 * i) + 14 * f * f,
              2 + 3 * (1 - f),
              color,
            );
          }
        }
        c!.restore();
        if (t < 1.25) id = requestAnimationFrame(frame);
      }
      cancelAnimationFrame(id);
      id = requestAnimationFrame(frame);
    }
    setup();
    window.addEventListener("resize", setup);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", setup);
    };
  }, [from, to, index]);
  return (
    <canvas
      className="castTrail"
      data-effect={attacks[index]}
      ref={canvas}
      aria-hidden
    />
  );
}
