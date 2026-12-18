// Authored in tile units. Bake the detail meshes into one vertex-coloured
// geometry per moving part so a lantern or a flower never costs a draw call.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export const robes = [
  0x314aca, 0xcb5420, 0x16825e, 0x8b43dd, 0xc58522, 0xd63183,
];
const gold = 0xffbf45;
export function random(seed: number) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
class Sculpture {
  pieces: T.BufferGeometry[] = [];
  add(
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    rx = 0,
    ry = 0,
  ) {
    const p = g.index ? g.toNonIndexed() : g;
    p.deleteAttribute("uv");
    p.scale(w, h, d);
    p.rotateX(rx);
    p.rotateZ(rz);
    p.rotateY(ry);
    p.translate(x, y, z);
    const c = new T.Color(color),
      n = p.attributes.position.count,
      arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    p.setAttribute("color", new T.BufferAttribute(arr, 3));
    this.pieces.push(p);
  }
  ball(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    r = 0,
  ) {
    this.add(new T.SphereGeometry(1, 14, 10), c, x, y, z, w, h, d, r);
  }
  rock(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
  ) {
    this.add(
      new T.DodecahedronGeometry(1),
      c,
      x,
      y,
      z,
      w,
      h,
      d,
      r,
      0.13,
      x * 4,
    );
  }
  cyl(
    c: number,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    h: number,
    r = 0,
    rx = 0,
  ) {
    this.add(new T.CylinderGeometry(a, b, h, 20), c, x, y, z, 1, 1, 1, r, rx);
  }
  bake() {
    return mergeGeometries(this.pieces);
  }
}
export function terrain(i: number) {
  const row = Math.floor(i / 5),
    col = i % 5,
    r = random(409 + i),
    p = new Sculpture();
  const height =
    1.62 - Math.abs(col - 2) * 0.34 - Math.abs(row - 1.5) * 0.19 + r() * 0.18;
  for (let j = 0; j < 9; j++) {
    const x = ((j % 3) - 1) * 0.3,
      z = (Math.floor(j / 3) - 1) * 0.3,
      h = height * (0.38 + 0.6 * r());
    p.rock(
      [0x544067, 0x382949, 0x67425b, 0x4c435f][j % 4],
      x,
      -0.17 - h * 0.56,
      z,
      0.255,
      h * 0.56,
      0.255,
      r() * 0.5 - 0.25,
    );
  }
  const edge = (side: number, along: boolean) => {
    const at = (t: number, a: number) =>
      along ? [t, side * a] : [side * a, t];
    for (let j = 0; j < 10; j++) {
      const t = j * 0.1 - 0.45;
      const [x, z] = at(t, 0.53 + r() * 0.09);
      p.rock(
        j % 2 ? 0x42324b : 0x6b5268,
        x,
        -0.23,
        z,
        0.146,
        0.18 + r() * 0.12,
        0.14,
      );
      p.rock(
        [0x47602f, 0x738436, 0x99a63d][j % 3],
        x,
        -0.077 + r() * 0.045,
        z,
        0.114,
        0.075,
        0.115,
      );
      for (let k = 0; k < 4; k++) {
        const [u, v] = at(t + r() * 0.08, 0.53 + r() * 0.17);
        p.add(
          new T.OctahedronGeometry(1),
          k % 2 ? 0x8baf49 : 0x568439,
          u,
          -0.01,
          v,
          0.019,
          0.052 + r() * 0.043,
          0.025,
          r() * 1.6 - 0.8,
        );
        if (k === 0 && j % 3 === 0)
          p.rock(j % 2 ? 0xffd867 : 0xffe2fa, u, 0.03, v, 0.029, 0.017, 0.025);
      }
      if (j % 4 === 1) {
        const [u, v] = at(t, 0.69);
        const len = 3 + Math.floor(r() * 7);
        for (let k = 0; k < len; k++)
          p.rock(
            k % 2 ? 0x527739 : 0x829a38,
            u + Math.sin(k * 1.8) * 0.026,
            -0.1 - k * 0.047,
            v,
            0.038,
            0.05,
            0.026,
            k * 0.7,
          );
      }
    }
    const [x, z] = at(0.03, 0.615);
    if ((along ? col : row) % 2 === 0) {
      for (let j = -1; j <= 1; j++) {
        const h = j === 0 ? 0.3 : 0.17;
        p.add(
          new T.OctahedronGeometry(1),
          [0xea78ff, 0x9140f2, 0xe4abff][j + 1],
          x + j * 0.083,
          0.06,
          z,
          0.071,
          h,
          0.074,
          -0.4 * j,
        );
      }
    } else {
      p.cyl(0x503147, x, 0.04, z, 0.05, 0.105, 0.135);
      p.cyl(0xffcb6c, x, 0.177, z, 0.085, 0.065, 0.17);
      p.cyl(0x52243c, x, 0.305, z, 0.015, 0.119, 0.092);
      p.ball(gold, x, 0.36, z, 0.022);
      for (let j = 0; j < 4; j++)
        p.cyl(
          0x59324a,
          x + 0.061 * Math.sin(j * 1.57),
          0.17,
          z + 0.061 * Math.cos(j * 1.57),
          0.007,
          0.008,
          0.176,
        );
    }
  };
  if (!row) edge(-1, true);
  if (row === 3) edge(1, true);
  if (!col) edge(-1, false);
  if (col === 4) edge(1, false);
  return p.bake();
}

export function figurine(i: number) {
  const robe = robes[i],
    p = new Sculpture(),
    h = new Sculpture(),
    arm = new Sculpture(),
    broom = new Sculpture();
  const trim = [0xffbe34, 0xffb476, 0xb9f494, 0xf9abff, 0xffe6ac, 0xffc3de][i];
  p.cyl(0x9a5128, 0, 0.018, 0, 0.228, 0.227, 0.038);
  p.cyl(gold, 0, 0.043, 0, 0.216, 0.235, 0.024);
  p.cyl(0x392743, 0, 0.056, 0, 0.199, 0.199, 0.007);
  for (const s of [-1, 1])
    p.ball(0x351e30, s * 0.076, 0.09, 0.047, 0.058, 0.055, 0.09);
  p.cyl(robe, 0, 0.245, 0, 0.081, 0.176, 0.276);
  p.cyl(trim, 0, 0.113, 0, 0.175, 0.18, 0.02);
  p.cyl(0x3c2440, 0, 0.228, 0, 0.124, 0.129, 0.037);
  p.ball(gold, 0, 0.23, 0.131, 0.027);
  p.ball(robe, -0.149, 0.245, 0.001, 0.071, 0.103, 0.074, -0.52);
  p.ball(0x302039, -0.182, 0.19, 0.025, 0.048);
  p.ball(trim, 0, 0.334, 0.02, 0.154, 0.056, 0.143);
  p.ball(trim, -0.136, 0.288, 0.092, 0.044, 0.12, 0.028, -0.33);
  arm.cyl(robe, 0.053, 0, 0, 0.06, 0.074, 0.154, -1.57);
  arm.ball(0x382442, 0.127, 0.006, 0.014, 0.05);
  arm.cyl(0x97501d, 0.145, 0.092, 0.024, 0.011, 0.013, 0.4, -0.17);
  arm.add(
    new T.OctahedronGeometry(1),
    0xffed8b,
    0.18,
    0.301,
    0.024,
    0.041,
    0.064,
    0.041,
  );
  h.ball(0x140f25, 0, 0, 0.008, 0.174, 0.156, 0.171);
  if (i === 2)
    for (const s of [-1, 1])
      h.add(
        new T.TorusGeometry(0.057, 0.006, 5, 20),
        gold,
        0.064 * s,
        0,
        0.174,
        1,
        1,
        1,
      );
  if (i === 4)
    for (let k = -2; k <= 2; k++)
      h.ball(
        0xffeddd,
        k * 0.047,
        -0.092,
        0.13,
        0.049,
        0.12 - Math.abs(k) * 0.028,
        0.048,
      );
  if ([1, 3, 5].includes(i))
    for (const s of [-1, 1])
      for (let j = 0; j < 4; j++)
        h.ball(
          [0, 0xf37932, 0, 0xd3b5ff, 0, 0xff94b1][i],
          s * (0.137 + 0.017 * Math.sin(j)),
          0.024 - j * 0.064,
          0.064,
          0.047,
          0.068,
          0.049,
        );
  h.ball(robe, 0, 0.102, 0, 0.318, 0.04, 0.302, 0.055);
  h.ball(gold, 0, 0.085, 0, 0.319, 0.016, 0.303, 0.055);
  // Curved cone with a drooping tip
  const hat = new T.CylinderGeometry(0.005, 0.202, 0.34, 28, 12),
    pos = hat.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const f = (pos.getY(k) + 0.17) / 0.34;
    pos.setX(k, pos.getX(k) - f ** 3 * (i % 2 ? 0.27 : 0.21));
    pos.setY(k, pos.getY(k) - 0.12 * f ** 8);
  }
  hat.computeVertexNormals();
  h.add(hat, robe, 0, 0.29, 0, 1, 1, 1);
  h.cyl(trim, 0, 0.162, 0, 0.165, 0.189, 0.044);
  h.ball(gold, -0.064, 0.18, 0.163, 0.033, 0.04, 0.025);
  h.ball(gold, i % 2 ? -0.27 : -0.21, 0.332, 0, 0.019);
  for (let j = 0; j < 6; j++)
    h.ball(
      trim,
      Math.cos(j) * 0.135,
      0.221 + Math.sin(j) * 0.032,
      Math.sin(j) * 0.135,
      0.009,
    );
  broom.cyl(0x733e21, 0, 0, 0, 0.019, 0.019, 0.94, -1.57);
  broom.cyl(0xc08a42, -0.43, 0, 0, 0.054, 0.119, 0.29, -1.57);
  broom.cyl(gold, -0.33, 0, 0, 0.071, 0.071, 0.04, -1.57);
  return {
    body: p.bake(),
    head: h.bake(),
    arm: arm.bake(),
    broom: broom.bake(),
  };
}
