// Authored in tile units. Bake the detail meshes into one vertex-coloured
// geometry per moving part so a lantern or a flower never costs a draw call.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export const robes = [
  0x202f74, 0x923621, 0x11574b, 0x633480, 0xa26724, 0x9e205a,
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
export function lantern() {
  const p = new Sculpture();
  const bronze = 0x633a27,
    roof = 0x322334,
    filigree = 0xf8b855;
  for (const [y, a, b, h, c] of [
    [0.018, 0.129, 0.158, 0.036, bronze],
    [0.053, 0.081, 0.115, 0.041, roof],
    [0.082, 0.12, 0.097, 0.02, filigree],
    [0.099, 0.095, 0.116, 0.019, bronze],
    [0.31, 0.135, 0.099, 0.024, bronze],
    [0.327, 0.156, 0.154, 0.012, filigree],
    [0.35, 0.119, 0.16, 0.033, roof],
    [0.39, 0.048, 0.126, 0.05, bronze],
    [0.427, 0.018, 0.06, 0.04, roof],
    [0.48, 0.001, 0.024, 0.072, filigree],
  ])
    p.add(new T.CylinderGeometry(a, b, h, 6), c, 0, y, 0, 1, 1, 1);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3,
      x = Math.sin(a),
      z = Math.cos(a);
    p.cyl(bronze, x * 0.085, 0.207, z * 0.085, 0.011, 0.01, 0.206);
    p.ball(filigree, x * 0.16, 0.348, z * 0.16, 0.013, 0.024, 0.013);
    p.add(
      new T.CylinderGeometry(0.005, 0.008, 0.218, 6),
      filigree,
      x * 0.091,
      0.383,
      z * 0.091,
      1,
      1,
      1,
      0,
      2.02,
      a,
    );
    p.ball(roof, x * 0.152, 0.33, z * 0.152, 0.018);
  }
  p.ball(filigree, 0, 0.458, 0, 0.027);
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
  // Individually tapered willow twigs bound to a crooked walnut shaft.
  const rand = random(581);
  for (let j = 0; j < 30; j++) {
    const a = (2 * Math.PI * j) / 30,
      len = 0.26 + rand() * 0.15;
    const r = 0.014 + rand() * 0.068;
    broom.add(
      new T.CylinderGeometry(0.012, 0.003, len, 6),
      [0x774128, 0xb06a30, 0xe2aa61, 0x54243b][j % 4],
      -0.286 - len / 2,
      Math.sin(a) * r,
      Math.cos(a) * r,
      1,
      1,
      1,
      -1.57 - Math.sin(a) * 0.28,
      0,
      Math.cos(a) * 0.28,
    );
  }
  const handle = new T.CatmullRomCurve3([
    new T.Vector3(-0.4, 0, 0),
    new T.Vector3(0.17, 0, 0),
    new T.Vector3(0.46, 0.075, 0),
    new T.Vector3(0.58, 0.07, 0),
  ]);
  broom.add(
    new T.TubeGeometry(handle, 16, 0.024, 8),
    0x653426,
    0,
    0,
    0,
    1,
    1,
    1,
  );
  for (const x of [-0.376, -0.324, -0.24, 0.16, 0.185])
    broom.cyl(
      gold,
      x,
      0,
      0,
      x < -0.3 ? 0.059 : 0.03,
      x < -0.3 ? 0.061 : 0.03,
      0.019,
      -1.57,
    );
  broom.ball(gold, 0.588, 0.07, 0, 0.034);
  // Fluted velvet folds and gold embroidery on the cloak.
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12;
    p.add(
      new T.CylinderGeometry(0.009, 0.02, 0.24, 6),
      j % 6 === 0 ? trim : robe,
      0.133 * Math.sin(a),
      0.234,
      0.133 * Math.cos(a),
      1,
      1,
      1,
      0,
      -0.33,
      a,
    );
    h.ball(
      gold,
      0.278 * Math.sin(a),
      0.129,
      0.265 * Math.cos(a),
      j % 3 === 0 ? 0.014 : 0.007,
    );
  }
  return {
    body: p.bake(),
    head: h.bake(),
    arm: arm.bake(),
    broom: broom.bake(),
  };
}
