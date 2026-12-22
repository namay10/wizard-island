// All geometry is in the 1600 x 900 castle camera. The wards sit on the
// architecture, so their contact points don't slide when the viewport changes.
type Point = [number, number];
type Pen = CanvasRenderingContext2D;
const { sin, cos, PI } = Math,
  tau = 2 * PI;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (i: number) => {
  const q = Math.sin(i * 221.91 + 4) * 43758.545;
  return q - Math.floor(q);
};
export function ramp(t: number) {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
}
function light(
  c: Pen,
  x: number,
  y: number,
  r: number,
  color: string,
  intensity = 1,
) {
  if (r < 0.02) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(0.15, color + "a0");
  g.addColorStop(1, color + "00");
  c.save();
  c.globalAlpha *= intensity;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
function star(c: Pen, x: number, y: number, r: number, color: string) {
  light(c, x, y, r * 4, color, 0.58);
  c.save();
  c.translate(x, y);
  c.fillStyle = "#fff8de";
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4,
      d = i % 2 ? r * 0.14 : r;
    c.lineTo(cos(a) * d, sin(a) * d * 1.33);
  }
  c.closePath();
  c.fill();
  c.restore();
}
function stroke(
  c: Pen,
  path: Point[],
  color: string,
  width: number,
  amount = 1,
) {
  if (amount <= 0 || path.length < 2) return;
  const end = Math.min(1, amount) * (path.length - 1);
  c.beginPath();
  c.moveTo(...path[0]);
  for (let i = 1; i <= Math.floor(end); i++) c.lineTo(...path[i]);
  const f = end % 1;
  if (f > 0) {
    const a = path[Math.floor(end)],
      b = path[Math.ceil(end)];
    c.lineTo(mix(a[0], b[0], f), mix(a[1], b[1], f));
  }
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function emberLine(c: Pen, path: Point[], color: string, k: number, width = 2) {
  stroke(c, path, color + "30", width * 6, k);
  stroke(c, path, color + "aa", width * 2, k);
  stroke(c, path, "#fffbdd", width * 0.65, k);
}
function curve(n: number, fn: (p: number, i: number) => Point) {
  return Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
}
const colors = [
  "#c78bff",
  "#82bbff",
  "#53ffed",
  "#92dbff",
  "#ffdf89",
  "#ff912d",
];
// Keep each power identifiable in silhouette, even while two are combined.
function repair(c: Pen, id: number, t: number, k: number, anchor: number) {
  const tone = colors[id],
    pulse = 0.86 + 0.12 * sin(t * 3);
  c.save();
  c.globalAlpha *= ramp(t / 1.2);
  if (id === 5) {
    const seam: Point[] = [
      [772, 640],
      [755, 582],
      [804, 529],
      [810, 483],
      [878, 435],
      [854, 406],
      [893, 369],
      [871, 341],
      [907, 314],
      [881, 284],
      [927, 263],
    ];
    for (const branch of [
      seam,
      [
        [809, 480],
        [782, 448],
        [715, 426],
        [706, 407],
        [655, 388],
      ] as Point[],
      [
        [855, 407],
        [927, 391],
        [981, 410],
        [1043, 389],
        [1100, 390],
      ] as Point[],
    ]) {
      const a = branch === seam ? k : ramp((k - 0.4) * 2);
      emberLine(c, branch, tone, a, 5 * pulse);
      branch.forEach(([x, y], i) => {
        if (i <= a * (branch.length - 1)) light(c, x, y, 55, tone, 0.48);
      });
    }
    for (let i = 1; i < 125; i++) {
      const [x, y] = seam[i % seam.length],
        p = (hash(i) + t * 0.62) % 1;
      if (i % seam.length > k * seam.length) continue;
      light(
        c,
        x + sin(i * 9 + p * 5) * p * 52,
        y - p * p * 95,
        (1 - p) * (4 + hash(i + 1) * 6),
        tone,
      );
    }
  } else if (id === 3) {
    for (let j = 0; j < 8; j++) {
      const x = 838 + j * 43,
        y = 393 - j * 4.4;
      const a = ramp((k * 10 - j) / 2);
      if (!a) continue;
      const path = curve(24, (f) => [
        x + 43 * f,
        y + 38 - 38 * Math.sqrt(1 - (f * 2 - 1) ** 2) - 4 * f,
      ]);
      stroke(c, path, "#6bb9ef50", 13, a);
      emberLine(c, path, tone, a, 3);
      emberLine(
        c,
        [
          [x, y + 38],
          [x, y - 12],
          [x + 43, y - 16],
        ],
        tone,
        a,
        2,
      );
      for (let b = 0; b < 6; b++) {
        const w = x + b * 7,
          v = y - 10 - b * 0.72,
          h = (13 + 39 * hash(j * 9 + b)) * a;
        c.fillStyle = b % 2 ? "#c7faffbe" : "#65c8ff94";
        c.beginPath();
        c.moveTo(w - 6, v);
        c.lineTo(w + 2, v - h);
        c.lineTo(w + 7, v);
        c.fill();
      }
      star(c, x, y - 18, 3 + pulse * 3, tone);
    }
  } else if (id === 1) {
    c.globalAlpha *= 1 - ramp((t - 4.45) / 1.4);
    for (let i = 0; i < 5; i++) {
      const p = (t * 0.85 + i * 0.31) % 1;
      const x = 520 + i * 123,
        z = 417 + sin(i * 0.68) * 77;
      const path = curve(21, (f, j) => [
        x +
          f * (i % 2 ? -94 : 72) +
          (hash(i * 33 + j + Math.floor(t * 7)) - 0.5) *
            28 *
            Math.sin(Math.PI * f),
        z + f * (175 - 81 * k) + sin(j * 2) * 5,
      ]);
      c.save();
      c.globalAlpha *= 0.32 + 0.65 * (1 - p);
      emberLine(c, path, tone, k * 4, 2.9);
      emberLine(
        c,
        path.slice(8, 16).map(([a, b], j) => [a + j * 6, b - j * 2]),
        tone,
        k * 2,
        1.3,
      );
      light(c, x, z, 63, tone);
      c.restore();
    }
  } else if (id === 0) {
    c.globalCompositeOperation = "source-over";
    for (let j = 0; j < 3; j++) {
      const a = t * 0.8 + j * 2.09;
      const ribbon = curve(95, (f) => [
        810 + 445 * cos(f * 3.9 + a),
        495 +
          95 * sin(f * 3.9 + a) +
          65 * (f - 0.5) +
          50 * cos(f * 3.9 + a + j) +
          86 * (1 - k),
      ]);
      const back = ribbon.map(
        ([x, y], i): Point => [
          x,
          y + (13 + 12 * sin(i * 0.09 + t)) * sin((i * PI) / 95),
        ],
      );
      const full = [...ribbon, ...back.slice().reverse()];
      stroke(c, full, "#0b041c", 0.5);
      c.fillStyle = "#150922e6";
      c.fill();
      stroke(c, ribbon, "#ae60fc", 2);
      stroke(c, back, "#704bae", 1.2);
      const [x, y] = ribbon[Math.floor(94 * ((t * 0.45 + j * 0.3) % 1))];
      star(c, x, y, 7, tone);
    }
  } else if (id === 4) {
    const stars: Point[] = [
      [426, 269],
      [549, 109],
      [646, 151],
      [721, 81],
      [871, 69],
      [964, 165],
      [1047, 103],
      [1180, 169],
      [1230, 290],
    ];
    emberLine(c, stars, tone, k * 1.3, 1.6);
    stars.forEach(([x, y], i) => {
      if (k * 12 < i) return;
      if (i % 2 === 0)
        stroke(
          c,
          [
            [x, y],
            [764 + (x - 800) * 0.72, 495 + 72 * sin(i)],
          ],
          "#ffe8ac94",
          1.5,
          ramp((k * 12 - i) / 3),
        );
      star(c, x, y, 9 + 3 * sin(t * 3 + i), tone);
    });
  } else {
    c.translate(788, 584 + 71 * (1 - k));
    c.scale(1, 0.235);
    for (let j = 0; j < 4; j++) {
      c.save();
      c.rotate(t * (j % 2 === 0 ? 1 : -1) * 0.16);
      const radius = 249 + j * 58;
      const ring = curve(140, (f) => [
        cos(f * tau) * radius,
        sin(f * tau) * radius,
      ]);
      emberLine(c, ring, tone, k * 1.45, 3);
      if (j === 2)
        for (let a = 0; a < 56 * k; a++) {
          c.rotate(tau / 56);
          const h = radius + 9;
          stroke(
            c,
            [
              [0, h],
              [-12, h + 12],
              [2, h + 34],
              [9, h + 11],
              [2, h],
            ],
            "#92fff2",
            2.7,
          );
          if (a % 2)
            stroke(
              c,
              [
                [-13, h + 26],
                [13, h + 26],
              ],
              tone,
              2,
            );
        }
      c.restore();
    }
  }
  // A narrow current joins the open hand to a specific repair.
  c.restore();
  const end: Point = (
    [
      [544, 487],
      [671, 492],
      [643, 590],
      [1056, 363],
      [549, 109],
      [812, 493],
    ] as Point[]
  )[id];
  for (let j = 0; j < 5; j++) {
    const path = curve(75, (f) => [
      mix(anchor, end[0], f) + 9 * sin(21 * f + t * 3 + j) * sin(f * PI),
      mix(496, end[1], f) +
        sin(PI * f) * (44 * sin(t * 1.7 + f * 7 + j * 0.51) - 37),
    ]);
    emberLine(c, path, tone, ramp(t / 1.5), j === 2 ? 2.5 : 0.89);
  }
  light(c, anchor, 496, 65, tone, pulse);
  star(c, anchor, 496, 15 * pulse, tone);
}
// Loose masonry rotates about a changing axis as it falls, then accelerates
// upwards and settles against the tapered cliff silhouette.
function masonry(c: Pen, t: number) {
  c.save();
  c.globalCompositeOperation = "source-over";
  for (let i = 1; i <= 44; i++) {
    const u = hash(i),
      size = 3 + hash(i + 32) * 16,
      q = ramp((t - 1.1 - u * 1.6) / 2.4);
    if (q === 1) continue;
    const x = 780 + (u - 0.5) * 660,
      y = 600 - Math.abs(x - 780) * 0.5;
    const v = (1 - q) * (80 + 180 * hash(i * 4) + 20 * t * t);
    c.save();
    c.translate(x + sin(i) * (1 - q) * 71, y + v);
    c.rotate(i + t * (u - 0.5) * 3);
    c.scale(
      size * (1 - q * q),
      size * (1 - q * q) * (0.55 + 0.4 * cos(i + 2 * t) ** 2),
    );
    c.fillStyle = "#442133";
    c.beginPath();
    c.moveTo(-1, 0);
    c.lineTo(-0.3, -1);
    c.lineTo(0.6, -0.45);
    c.lineTo(1, 0.45);
    c.lineTo(-0.47, 0.95);
    c.fill();
    c.fillStyle = "#b77969";
    c.beginPath();
    c.moveTo(-1, 0);
    c.lineTo(-0.3, -1);
    c.lineTo(0.25, 0.45);
    c.fill();
    c.restore();
  }
  c.restore();
}
// Each fallen wizard returns to a lit castle window in their own colour.
const windows: Point[] = [
  [599, 335],
  [687, 265],
  [750, 221],
  [857, 210],
  [947, 263],
  [1006, 332],
];
function homecoming(c: Pen, t: number, winners: number[]) {
  for (let id = 0; id < 6; id++) {
    if (winners.includes(id)) continue;
    const progress = ramp((t - 2 - id * 0.19) / 2.6);
    if (!progress) continue;
    const [x, y] = windows[id];
    const edge = id < 3 ? 315 + id * 63 : 1273 - (5 - id) * 63;
    const path = curve(22, (f) => {
      const p = Math.max(0, progress - (1 - f) * 0.23);
      return [
        mix(edge, x, p) + Math.sin(p * PI) * (id < 3 ? -145 : 145),
        mix(710, y, p) - Math.sin(p * PI) * 150,
      ];
    });
    c.save();
    c.globalAlpha = ramp(progress * 7);
    if (progress < 1) {
      c.globalAlpha *= 1 - ramp((progress - 0.78) / 0.22);
      stroke(c, path, colors[id] + "85", 1.6);
      c.globalAlpha = ramp(progress * 7);
    }
    const [a, b] = path[path.length - 1];
    light(c, a, b, 22 + 15 * ramp((progress - 0.8) * 5), colors[id], 0.64);
    star(c, a, b, 6 + 2 * sin(id + t * 3), colors[id]);
    c.restore();
  }
}
export function compose(c: Pen, t: number, winners: number[]) {
  c.clearRect(0, 0, 1600, 900);
  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  c.lineJoin = "round";
  masonry(c, t);
  const k = ramp((t - 0.65) / 3.7);
  winners.forEach((id, i) => {
    c.save();
    c.globalAlpha =
      0.9 * ramp((t - 0.15 - i * 0.4) / 1) * (1 - 0.6 * ramp((t - 5) / 2));
    repair(c, id, t, k, i === 0 ? 453 : 1147);
    c.restore();
  });
  winners.forEach((id, j) => {
    const f = ramp((t - 2.8 - j * 0.42) / 2.8);
    if (!f) return;
    const path = curve(140, (p) => {
      const a = PI * 0.5 + PI * p * f;
      return [800 + (j ? -1 : 1) * 486 * cos(a), 356 + 331 * sin(a)];
    });
    const [x, y] = path[path.length - 1];
    emberLine(c, path, colors[id], 1, 3);
    stroke(
      c,
      path.map(([a, b], i) => [a + (j ? 1 : -1) * sin((PI * i) / 140) * 9, b]),
      colors[id],
      1.4,
    );
    star(c, x, y, 15 + 6 * sin(t * 3), colors[id]);
  });
  homecoming(c, t, winners);
  for (let j = 0; j < 18; j++) {
    const p = ramp((t - 3.2 - hash(j) * 1.8) / 0.72);
    if (p > 0)
      light(
        c,
        646 + hash(j * 23) * 348,
        260 + hash(j + 89) * 70,
        17 * p,
        "#ffae4f",
        0.6,
      );
  }
  for (let i = 1; i <= 84; i++) {
    const a = hash(i) * 1600 + 30 * sin(i + t * 0.65),
      b = 925 - ((hash(i * 9) * 950 + t * (14 + hash(i) * 38)) % 950);
    light(
      c,
      a,
      b,
      1 + 4 * hash(i * 3),
      "#ffb55a",
      0.25 + 0.64 * (0.5 + 0.5 * sin(i + t * 2)),
    );
  }
  c.restore();
}
