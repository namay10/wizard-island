import * as T from "three";
import { random } from "../sculpt.ts";
import {
  group,
  V,
  mesh,
  cyl,
  ring,
  ball,
  box,
  tube,
  glow,
  paint,
  ink,
  metal,
  pi,
  tau,
  sin,
  cos,
  gold,
  white,
  s,
  mix,
  sat,
} from "./stage.js";
const brass = metal(0xeeb35c),
  dark = metal(0x322138),
  silver = metal(0xd0b9ba),
  leather = metal(0x682441);
export function gem(p, col, r, v) {
  const o = mesh(
    p,
    new T.OctahedronGeometry(r),
    metal(col, { emissive: col, emissiveIntensity: 0.5 }),
    v,
  );
  o.scale.y = 1.52;
  return o;
}
export function lock(p) {
  box(p, brass, 0.31, 0.23, 0.11, V(0, -0.04), 0.034);
  box(p, dark, 0.26, 0.18, 0.115, V(0, -0.04), 0.03);
  tube(
    p,
    brass,
    [
      V(-0.103, 0.05),
      V(-0.092, 0.18),
      V(0, 0.23),
      V(0.092, 0.18),
      V(0.103, 0.05),
    ],
    0.024,
  );
  ball(p, ink(white), 0.028, V(0, -0.015, 0.059));
  box(p, ink(white), 0.022, 0.061, 0.01, V(0, -0.06, 0.061));
}
export function grimoire(p) {
  const spine = cyl(p, brass, 0.06, 0.06, 1.04, V());
  spine.rotation.z = 0;
  const sides = [-1, 1].map((h) => {
    const hinge = group(p);
    box(hinge, leather, 0.75, 1.06, 0.086, V(h * 0.38, 0, -0.09), 0.036);
    box(hinge, brass, 0.7, 1, 0.096, V(h * 0.38, 0, -0.08));
    box(hinge, 0xe0ae76, 0.661, 0.94, 0.11, V(h * 0.36, 0, -0.012));
    return hinge;
  });
  const paper = paint((c) => {
    c.fillStyle = "#ffdd9b";
    c.fillRect(-1, -1, 2, 2);
    c.strokeStyle = "#aa633d";
    c.lineWidth = 0.026;
    c.strokeRect(-0.9, -0.925, 1.8, 1.85);
    c.fillStyle = "#9f583b";
    for (let i = 0; i < 10; i++) {
      let x = -0.78,
        y = -0.73 + i * 0.16;
      if (i < 3) x = 0.015;
      c.fillRect(x, y, (i < 3 ? 0.6 : 1.4) - 0.03 * (i % 4), 0.036);
    }
    c.beginPath();
    c.arc(-0.42, -0.54, 0.246, 0, tau);
    c.stroke();
    for (let j = 0; j < 2; j++) {
      c.save();
      c.translate(-0.42, -0.54);
      c.rotate((j * pi) / 4);
      c.strokeRect(-0.176, -0.176, 0.352, 0.352);
      c.restore();
    }
  });
  const sheets = Array.from({ length: 8 }, (_, i) => {
    const pivot = group(p, V(0, 0, 0.074 + i * 0.003));
    mesh(
      pivot,
      new T.PlaneGeometry(0.657, 0.927),
      metal(0xffedc7, { map: paper, side: T.DoubleSide, metalness: 0 }),
      V(0.349, 0, 0),
    );
    return pivot;
  });
  return (u) => {
    const open = s(u, 0, 0.63);
    sides.forEach(
      (g, i) => (g.rotation.y = (i ? -1 : 1) * mix(1.42, 0.17, open)),
    );
    sheets.forEach(
      (g, i) =>
        (g.rotation.y =
          i === 0
            ? sides[1].rotation.y
            : i === 7
              ? -pi + sides[0].rotation.y
              : mix(
                  sides[1].rotation.y,
                  -pi + sides[0].rotation.y,
                  s(u, 0.2 + (7 - i) * 0.038, 0.61 + (7 - i) * 0.044),
                )),
    );
  };
}
// Build all the overlapping vanes in one mesh per moving part. The centre
// ridge, the swept tips and the bars are shaded in the island's own light.
function plumage(parent, build) {
  const positions = [],
    colors = [],
    indices = [];
  const tip = new T.Color(0xffda96);
  build((start, end, bend, width, base, accent, barred = false) => {
    const line = new T.QuadraticBezierCurve3(
      start,
      start.clone().lerp(end, 0.5).add(bend),
      end,
    );
    const root = new T.Color(base),
      edge = new T.Color(accent);
    for (let row = 0; row <= 16; row++) {
      const u = row / 16,
        mid = line.getPoint(u),
        tangent = line.getTangent(u);
      const span = width * Math.pow(sin(pi * u), 0.59) * (1.22 - 0.45 * u);
      for (let j = -3; j <= 3; j++) {
        const side = j / 3,
          d = span * side,
          i = positions.length / 3;
        positions.push(
          mid.x - tangent.y * d,
          mid.y + tangent.x * d,
          mid.z + span * (1 - Math.abs(side)) * 0.37,
        );
        const tint = root.clone().lerp(edge, 0.13 + 0.75 * u ** 2);
        if (barred && (row === 10 || row === 14))
          tint.lerp(tip, row === 14 ? 0.79 : 0.28);
        if (j === 0) tint.lerp(tip, 0.25);
        tint.multiplyScalar(1 - 0.58 * side ** 2);
        colors.push(tint.r, tint.g, tint.b);
        if (row < 16 && j < 3)
          indices.push(i, i + 7, i + 1, i + 1, i + 7, i + 8);
      }
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  mesh(
    parent,
    geo,
    metal(0xffffff, {
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.78,
      metalness: 0.03,
    }),
  );
}

export function owl(p) {
  const mantle = metal(0x513855, { roughness: 0.85 }),
    down = metal(0xe9bd8a, { roughness: 0.85 }),
    iris = metal(0xffaa30, { emissive: 0xff8f18, emissiveIntensity: 0.54 }),
    pupil = metal(0x170e23, { roughness: 0.12 });
  const head = group(p, V(0, 0.15)),
    wings = [],
    eyes = [];
  ball(p, mantle, 0.3, V(0, -0.18)).scale.set(0.9, 1.15, 0.86);
  ball(head, mantle, 0.33, V()).scale.set(1.06, 0.94, 0.89);
  plumage(p, (feather) => {
    for (let i = -2; i <= 2; i++) {
      feather(
        V(0, -0.27, -0.1),
        V(i * 0.094, -0.68 + i * i * 0.031, -0.13),
        V(0, 0, 0.04),
        0.077,
        0x2d243e,
        0x94566e,
        true,
      );
    }
    for (let row = 0; row < 4; row++) {
      for (let j = row - 4; j <= 4 - row; j++) {
        const x = j * 0.056,
          y = -0.07 - row * 0.077 + Math.abs(x) * 0.29;
        const z = 0.27 - 2.2 * x * x - 0.03 * row;
        feather(
          V(x * 0.76, y, z),
          V(x * 1.08, y - 0.18, z - 0.038),
          V(0, 0, 0.092),
          0.054,
          row === 0 ? 0xe3ab71 : 0x925774,
          0xffdfa1,
          false,
        );
      }
    }
  });
  for (const h of [-1, 1]) {
    const disk = group(head, V(h * 0.139, 0.012, 0.217));
    disk.rotation.y = h * 0.23;
    ball(disk, down, 0.166, V()).scale.set(1, 1.15, 0.59);
    const eye = group(disk, V(0, 0.013, 0.076));
    eyes.push(eye);
    ball(eye, dark, 0.119, V()).scale.z = 0.47;
    ball(eye, iris, 0.092, V(0, 0, 0.035)).scale.z = 0.47;
    ball(eye, pupil, 0.06, V(-h * 0.011, 0, 0.063)).scale.z = 0.53;
    ball(eye, ink(white), 0.018, V(-0.025, 0.026, 0.093));
    for (let k = 0; k < 3; k++)
      ball(p, brass, 0.027, V(h * (0.065 + k * 0.041), -0.464, 0.115)).scale.y =
        1.62;
    const wing = group(p, V(h * 0.193, -0.044, -0.072));
    wings.push([wing, h]);
    plumage(wing, (feather) => {
      for (let i = 0; i < 10; i++) {
        const a = i / 9;
        feather(
          V(h * 0.11, 0.09, -a * 0.05),
          V(h * (1.02 - 0.87 * a ** 1.48), 0.34 - 0.88 * a, -0.12 * a),
          V(h * 0.085, 0.1 + 0.23 * (1 - a), 0.1),
          0.108,
          0x342436,
          0x895677,
          true,
        );
      }
      for (let i = 0; i < 8; i++) {
        const a = i / 7;
        feather(
          V(0, 0, 0.024),
          V(h * (0.69 - 0.62 * a ** 1.65), 0.36 - 0.71 * a, 0.054 - a * 0.04),
          V(h * 0.14, 0.28, 0.11),
          0.095,
          0x513550,
          0xe5ae80,
          true,
        );
      }
    });
  }
  plumage(head, (feather) => {
    for (const h of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const a = j / 4;
        feather(
          V(0, 0.065, 0.35 - a * 0.035),
          V(h * (0.37 - 0.065 * a), 0.185 + a * 0.17, 0.124 - a * 0.17),
          V(h * 0.065, 0.115, 0.105),
          0.042,
          0xd1986b,
          0x693951,
        );
      }
    }
  });
  const beak = mesh(
    head,
    new T.ConeGeometry(0.057, 0.138, 6),
    brass,
    V(0, -0.084, 0.342),
  );
  beak.rotation.x = pi - 0.24;
  gem(head, 0xffcf66, 0.041, V(0, 0.164, 0.273));
  return (t) => {
    const beat = t * 11.5;
    for (const [wing, h] of wings) {
      wing.rotation.z = h * (0.025 + 0.42 * sin(beat));
      wing.rotation.y = h * 0.26 * cos(beat);
      wing.rotation.x = 0.18 * sin(beat - 0.7);
    }
    for (const eye of eyes)
      eye.scale.y = 1 - 0.94 * Math.exp(-((t - 1.23) ** 2) / 0.0016);
    head.rotation.y = 0.24 * sin(t * 5);
    head.rotation.z = 0.11 * sin(t * 6.5);
    head.rotation.x = 0.15 * s(t, 1.47, 1.75);
  };
}
export function flower(p) {
  const petals = [],
    rand = random(815);
  for (let layer = 0; layer < 3; layer++) {
    const n = [9, 8, 6][layer];
    for (let j = 0; j < n; j++) {
      const anchor = group(p, V(0, 0.01 * layer, 0));
      anchor.rotation.y = ((j + 0.37 * layer) * tau) / n;
      const stem = group(anchor);
      const positions = [],
        colors = [],
        ids = [];
      const tint = new T.Color([0xe33987, 0xff84ba, 0xf391ac][layer]),
        edge = new T.Color(0xffefd7);
      const L = 0.82 - layer * 0.145;
      for (let a = 0; a <= 16; a++)
        for (let b = 0; b <= 8; b++) {
          const u = a / 16,
            w = (b - 4) / 4,
            x = w * Math.pow(sin(pi * u), 0.72) * L * 0.302;
          const y = L * u,
            z =
              L *
              (0.16 * sin(u * pi) -
                0.072 * w * w * sin(pi * u) +
                0.12 * u ** 4);
          positions.push(x, y, z);
          const c = tint
            .clone()
            .lerp(
              edge,
              u ** 3 * 0.58 + Math.abs(w) ** 4 * 0.11 + (b === 4 ? 0.1 : 0),
            );
          colors.push(c.r, c.g, c.b);
          if (a < 16 && b < 8) {
            const i = a * 9 + b;
            ids.push(i, i + 1, i + 9, i + 1, i + 10, i + 9);
          }
        }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      g.setIndex(ids);
      g.computeVertexNormals();
      mesh(
        stem,
        g,
        metal(0xe6bfd4, {
          vertexColors: true,
          side: T.DoubleSide,
          roughness: 0.74,
          metalness: 0.05,
          emissive: 0x2f061a,
        }),
      );
      petals.push([stem, layer, j, rand()]);
    }
  }
  for (let j = 0; j < 17; j++) {
    const a = (j * tau) / 17,
      h = 0.236 + 0.143 * rand(),
      v = V(cos(a) * 0.147, h, sin(a) * 0.147);
    tube(p, brass, [V(), v.clone().multiplyScalar(0.58), v], 0.008);
    ball(p, ink(0xffeb8c), 0.03, v);
  }
  ball(p, ink(0xffdc74), 0.124, V(0, 0.122, 0));
  const light = glow(p, 0xffc663, 0.99, V(0, 0.253, 0));
  return (t, u) => {
    for (const [petal, k, j, r] of petals) {
      const a = s(u, 0.1 * k, 0.8 + 0.08 * k);
      petal.rotation.x =
        0.074 + a * (1.45 - 0.38 * k + r * 0.152 + 0.045 * sin(t * 4 + j));
      petal.scale.set(0.67 + 0.33 * a, 0.46 + 0.54 * a, 0.51 + 0.49 * a);
    }
    light.material.opacity = s(u, 0.24, 0.83) * 0.54;
  };
}
export function hourglass(p) {
  const frame = group(p);
  for (const h of [-1, 1]) {
    cyl(frame, brass, 0.357, 0.357, 0.07, V(0, 0.545 * h), 36);
    cyl(frame, dark, 0.323, 0.323, 0.046, V(0, 0.602 * h), 36);
    ring(frame, ink(gold), 0.315, 0.016, V(0, h * 0.63));
    const glass = new T.LatheGeometry(
      Array.from(
        { length: 17 },
        (_, i) =>
          new T.Vector2(
            0.022 + 0.249 * sin(Math.pow(i / 16, 0.93) * pi * 0.59),
            (i / 16) * 0.51 * h,
          ),
      ),
      48,
    );
    mesh(
      frame,
      glass,
      metal(0xf6dcdc, {
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: T.DoubleSide,
        roughness: 0.1,
      }),
    );
    for (const dir of [-1, 1])
      tube(
        frame,
        ink(0xffefa2),
        [
          V(dir * 0.019, 0),
          V(dir * 0.183, h * 0.195),
          V(dir * 0.256, 0.386 * h),
          V(0.25 * dir, h * 0.48),
        ],
        0.009,
      );
  }
  for (const h of [-1, 1]) {
    cyl(frame, brass, 0.02, 0.02, 1.07, V(0.332 * h, 0), 12);
    for (const y of [-0.46, 0, 0.46])
      ball(frame, brass, 0.047, V(0.332 * h, y));
  }
  const upper = cyl(frame, ink(0xffcb57), 0.211, 0.011, 0.363, V(0, 0.181, 0)),
    lower = cyl(frame, ink(0xf7a32e), 0.02, 0.239, 0.25, V(0, -0.36, 0)),
    stream = cyl(frame, ink(white), 0.011, 0.007, 0.495, V(0, -0.247), 10);
  glow(frame, 0xffae37, 0.51, V(0, 0, 0.01));
  return (t, u) => {
    frame.rotation.z = -pi * (1 - s(t, 0.14, 0.91));
    const a = Math.sqrt(1 - sat(u));
    upper.scale.setScalar(Math.max(0.001, a));
    upper.position.y = 0.181 * a;
    lower.scale.y = Math.max(0.003, u);
    lower.position.y = -0.498 + u * 0.125;
    stream.visible = u < 1 && t > 0.91;
  };
}
export function eye(p, col) {
  const outer = group(p);
  for (const h of [-1, 1]) {
    const path = Array.from({ length: 18 }, (_, i) => {
      let u = i / 17;
      return V((u - 0.5) * 1.29, h * 0.282 * sin(pi * u), 0);
    });
    tube(outer, ink(white), path, 0.018);
    tube(
      outer,
      brass,
      path.map((q) => q.clone().multiplyScalar(1.1)),
      0.015,
    );
  }
  const pupil = group(outer);
  ball(pupil, ink(col), 0.228, V()).scale.z = 0.3;
  ball(pupil, dark, 0.151, V(0, 0, 0.027)).scale.z = 0.48;
  gem(pupil, white, 0.052, V(0, 0, 0.11));
  const flare = glow(pupil, col, 0.86, V(0, 0, 0.12), 0.35);
  return (t, amount) => {
    outer.scale.y = Math.max(0.01, amount);
    pupil.position.x = 0.125 * sin(t * 4.1) * amount;
    flare.material.opacity = 0.21 + amount * 0.21;
  };
}
export function seal(p, blessing) {
  const map = paint((c) => {
    c.lineWidth = 0.037;
    c.strokeStyle = c.fillStyle = "#fff5ef";
    c.beginPath();
    c.arc(0, 0, 0.88, 0, tau);
    c.stroke();
    if (blessing) {
      c.beginPath();
      c.moveTo(0, -0.63);
      for (let i = 1; i < 8; i++) {
        const a = (i * pi) / 4,
          r = i % 2 ? 0.17 : 0.63;
        c.lineTo(sin(a) * r, -cos(a) * r);
      }
      c.closePath();
      c.fill();
      c.beginPath();
      c.arc(0, 0, 0.42, 0, tau);
      c.stroke();
    } else {
      c.beginPath();
      c.ellipse(0, -0.084, 0.504, 0.429, 0, 0, tau);
      c.fill();
      c.fillRect(-0.263, 0.18, 0.526, 0.34);
      c.fillStyle = "#5d2f88";
      for (const i of [-1, 1]) {
        c.beginPath();
        c.ellipse(i * 0.205, -0.06, 0.137, 0.121, -i * 0.32, 0, tau);
        c.fill();
      }
      for (let j = -1; j <= 1; j++)
        c.fillRect(j * 0.135 - 0.015, 0.365, 0.03, 0.18);
    }
  });
  const rim = cyl(p, brass, 0.42, 0.42, 0.06, V());
  rim.rotation.x = pi / 2;
  const disc = cyl(
    p,
    metal(0x662488, { emissive: 0x450d66 }),
    0.384,
    0.384,
    0.065,
    V(0, 0, 0.01),
  );
  disc.rotation.x = pi / 2;
  mesh(
    p,
    new T.PlaneGeometry(0.798, 0.798),
    ink(0xffffff, { map, transparent: true }),
    V(0, 0, 0.054),
  );
  for (const h of [-1, 1]) {
    const tag = box(
      p,
      metal(0x8e4ecd),
      0.152,
      0.408,
      0.036,
      V(0.154 * h, -0.41, -0.06),
    );
    tag.rotation.z = 0.34 * h;
  }
}

export const persistentMaterials = [brass, dark, silver, leather];
