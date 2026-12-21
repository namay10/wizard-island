import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { random } from "../sculpt.ts";

export const pi = Math.PI,
  tau = 2 * pi,
  sin = Math.sin,
  cos = Math.cos,
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const sat = (n) => Math.max(0, Math.min(n, 1)),
  mix = (a, b, f) => a + (b - a) * f;
export function s(t, a = 0, b = 1) {
  let v = sat((t - a) / (b - a));
  return v * v * (3 - 2 * v);
}
export function gate(t, a, b, c, d) {
  return s(t, a, b) * (1 - s(t, c, d));
}
export function point(i, y = 0) {
  return V((i % 5) - 2, y, Math.floor(i / 5) - 1.5);
}
export const name = (i) => "ABCDE"[i % 5] + (1 + Math.floor(i / 5));
export const gold = 0xffc669,
  white = 0xfff1c3,
  blue = 0x58fff2,
  pink = 0xff80c5,
  violet = 0xc28aff;
export const ink = (color, opts = {}) =>
  new T.MeshBasicMaterial({ color, ...opts });
export const metal = (color, opts = {}) =>
  new T.MeshStandardMaterial({
    color,
    roughness: 0.36,
    metalness: 0.26,
    ...opts,
  });
export const aura = (color, opts = {}) =>
  ink(color, {
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    ...opts,
  });
export function put(parent, obj, pos) {
  parent.add(obj);
  if (pos) obj.position.copy(pos);
  return obj;
}
export const group = (parent, pos) => put(parent, new T.Group(), pos);
export const mesh = (parent, g, m, pos) =>
  put(parent, new T.Mesh(g, m.isMaterial ? m : metal(m)), pos);
export const ball = (p, m, r, v) =>
  mesh(p, new T.SphereGeometry(r, 30, 20), m, v);
export const box = (p, m, x, y, z, v, bevel = 0.02) =>
  mesh(p, new RoundedBoxGeometry(x, y, z, 2, bevel), m, v);
export const cyl = (p, m, a, b, h, v, n = 48) =>
  mesh(p, new T.CylinderGeometry(a, b, h, n), m, v);
export function ring(p, m, r, width, v, len = tau) {
  const o = mesh(p, new T.TorusGeometry(r, width, 7, 84, len), m, v);
  o.rotation.x = -pi / 2;
  return o;
}
export function tube(p, m, pts, w) {
  const curve = new T.CatmullRomCurve3(pts);
  return mesh(p, new T.TubeGeometry(curve, 48, w, 7), m);
}
export function paint(fn, size = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 2, size / 2);
  fn(ctx);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export const soft = paint((c) => {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [p, a] of [
    [0, 1],
    [0.17, 0.68],
    [0.4, 0.32],
    [0.67, 0.09],
    [1, 0],
  ])
    g.addColorStop(p, "rgba(255,255,255," + a + ")");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
}, 128);
const flake = paint((c) => {
  c.drawImage(soft.image, -1, -1, 2, 2);
  c.fillStyle = "#fff";
  for (let i = 0; i < 4; i++) {
    c.rotate(pi / 2);
    c.beginPath();
    c.moveTo(-0.13, 0);
    c.lineTo(0, 1);
    c.lineTo(0.13, 0);
    c.fill();
  }
}, 64);
export function glow(p, color, w, v, op = 0.65) {
  const a = put(
    p,
    new T.Sprite(
      new T.SpriteMaterial({
        color,
        map: soft,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        opacity: op,
      }),
    ),
    v,
  );
  a.scale.set(w, w, 1);
  return a;
}
export function flat(p, m, w, v, h = w) {
  const o = mesh(p, new T.PlaneGeometry(w, h), m, v);
  o.rotation.x = -pi / 2;
  return o;
}
export function shine(p, col, w, v, op = 0.55) {
  return flat(p, aura(col, { map: soft, opacity: op }), w, v);
}
export function pop(o, k) {
  o.visible = k > 0.0001;
  o.scale.setScalar(Math.max(0.0001, k));
}
export function dial(p, r, col, clock = false) {
  const tex = paint((c) => {
    c.strokeStyle = "#fff";
    c.fillStyle = "#fff";
    c.lineWidth = 0.007;
    for (const n of [0.975, 0.955, 0.801, 0.788, 0.6]) {
      c.beginPath();
      c.arc(0, 0, n, 0, tau);
      c.stroke();
    }
    c.lineWidth = 0.006;
    for (let i = 0; i < 120; i++) {
      c.rotate(tau / 120);
      c.beginPath();
      c.moveTo(0, 0.94);
      c.lineTo(0, i % 5 ? 0.907 : 0.81);
      c.stroke();
      if (i % 10) continue;
      if (clock) {
        c.save();
        c.font = "bold .138px Georgia";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(
          [
            "I",
            "II",
            "III",
            "IV",
            "V",
            "VI",
            "VII",
            "VIII",
            "IX",
            "X",
            "XI",
            "XII",
          ][i / 10],
          0,
          -0.692,
        );
        c.restore();
      } else {
        c.beginPath();
        c.moveTo(-0.05, 0.7);
        c.lineTo(0, 0.78);
        c.lineTo(0.05, 0.7);
        c.lineTo(0, 0.608);
        c.closePath();
        c.stroke();
        c.beginPath();
        c.moveTo(-0.12, 0.49);
        c.lineTo(0, 0.58);
        c.lineTo(0.12, 0.49);
        c.stroke();
      }
    }
  }, 512);
  return flat(p, aura(col, { map: tex }), 2 * r, V());
}
const trace = paint((c) => {
  c.shadowBlur = 14;
  c.shadowColor = "white";
  c.strokeStyle = "#fff";
  for (const a of [0.93, 0.88]) {
    c.lineWidth = a > 0.9 ? 0.026 : 0.009;
    c.beginPath();
    c.roundRect(-a, -a, 2 * a, 2 * a, 0.09);
    c.stroke();
  }
  for (let i = 0; i < 4; i++) {
    c.rotate(pi / 2);
    c.fillStyle = "#fff";
    c.beginPath();
    c.moveTo(-0.1, 0.9);
    c.lineTo(0, 0.82);
    c.lineTo(0.1, 0.9);
    c.lineTo(0, 0.975);
    c.fill();
  }
});
export function mark(p, i, col, w = 0.97) {
  const a = group(p, point(i, 0.26));
  const b = flat(a, aura(col, { map: trace }), w, V());
  const c = shine(a, col, w * 1.5, V(0, -0.01), 0.2);
  return (k) => {
    a.visible = k > 0;
    b.material.opacity = k;
    c.material.opacity = k * 0.27;
  };
}
export function stars(p, n, color, size, seed, kind = flake) {
  const rand = random(seed),
    data = Array.from({ length: n }, () => [rand(), rand(), rand(), rand()]);
  const attr = new T.BufferAttribute(new Float32Array(3 * n), 3),
    geo = new T.BufferGeometry();
  geo.setAttribute("position", attr);
  const o = put(
    p,
    new T.Points(
      geo,
      new T.PointsMaterial({
        map: kind,
        color,
        size,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  o.frustumCulled = false;
  return (opacity, fn) => {
    o.visible = opacity > 0.001;
    if (!o.visible) return;
    o.material.opacity = opacity;
    data.forEach(([a, b, c, d], i) => {
      const v = fn(a, b, c, d, i);
      attr.setXYZ(i, v.x, v.y, v.z);
    });
    attr.needsUpdate = true;
  };
}
export function burst(p, origin, col, seed = 11, n = 90, width = 1) {
  const draw = stars(p, n, col, 5.4, seed);
  return (u) =>
    draw(u < 0 ? 0 : 1 - s(u, 0.18, 1), (a, b, c, d) => {
      const f = (1 - (1 - u) ** 2) * width * (0.15 + b * 0.9);
      return V(
        cos(a * tau) * f,
        (0.3 + c * 1.5) * u - u * u * 0.9,
        sin(a * tau) * f,
      ).add(origin);
    });
}
export function spiral(p, v, col, r, h, seed = 11) {
  const dust = stars(p, 94, col, 4.3, seed);
  return (t, a = 1) =>
    dust(a, (x, y, z, q) => {
      const u = (x + t * 0.5) % 1,
        k = y * tau + t * 2.2 + u * 3,
        dist = (0.42 + z * 0.61) * r;
      return V(cos(k) * dist, u * h, sin(k) * dist).add(v);
    });
}
export const persistentMaps = [trace, soft, flake];
