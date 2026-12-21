import * as T from "three";
import { random } from "../sculpt.ts";
import {
  persistentMaps,
  V,
  pi,
  tau,
  sin,
  gold,
  pink,
  violet,
  white,
  blue,
  s,
  sat,
  gate,
  point,
  group,
  mesh,
  ring,
  flat,
  box,
  ink,
  metal,
  aura,
  glow,
  shine,
  burst,
  spiral,
  paint,
  mark,
  stars,
  dial,
  pop,
} from "./stage.js";
import {
  eye,
  owl,
  flower,
  hourglass,
  seal,
  lock,
  gem,
  grimoire,
  persistentMaterials,
} from "./artifacts.js";

function face(e, p, pos) {
  const a = group(p, pos);
  e.facing.push(a);
  return a;
}
function light(e, v, col, power) {
  e.lamp.position.copy(v);
  e.lamp.color.set(col);
  e.lamp.intensity = power;
}
function trace(p, ids, col) {
  const marks = ids.map((i) => mark(p, i, col));
  return (x) => marks.forEach((f) => f(x));
}
function turn(p, v, r, color) {
  const a = group(p, v);
  for (let i = 0; i < 3; i++) {
    const g = group(a);
    g.rotation.y = (i * tau) / 3;
    ring(g, ink(color), r, 0.009, V(), pi * 0.44);
    gem(g, color, 0.027, V(r, 0, 0));
  }
  return (t, k) => {
    pop(a, k);
    a.rotation.y = t;
  };
}
function flight(p, start, end, col, arc = 0.65) {
  const trail = stars(p, 60, col, 5.8, 74);
  const orb = glow(p, col, 0.44, V(), 1);
  function at(u) {
    const a = start.clone().lerp(end, sat(u));
    a.y += arc * sin(pi * sat(u));
    return a;
  }
  return (u) => {
    const k = gate(u, -0.04, 0.1, 0.99, 1.15);
    orb.material.opacity = k;
    orb.position.copy(at(u));
    trail(k, (a, b, c, d) =>
      at(u - a * 0.37).add(
        V((b - 0.5) * 0.11, (c - 0.5) * 0.11, (d - 0.5) * 0.11),
      ),
    );
  };
}
function radar(e, p) {
  const center = point(e.args[0], 0.33).add(V(0.5, 0, 0.5)),
    dialRoot = group(p, center);
  const rim = dial(dialRoot, 1.22, blue);
  const frame = turn(dialRoot, V(), 1.26, white);
  const candles = trace(
    p,
    [0, 1, 5, 6].map((d) => e.args[0] + d),
    blue,
  );
  const sweepMap = paint((c) => {
    for (let j = 0; j < 210; j++) {
      c.fillStyle = "rgba(190,255,255," + 0.33 * (1 - j / 210) ** 2 + ")";
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 0.98, -0.008 * j - 0.01, -0.008 * j + 0.001);
      c.closePath();
      c.fill();
    }
  });
  const sweep = flat(
    dialRoot,
    aura(blue, { map: sweepMap }),
    2.12,
    V(0, 0.012, 0),
  );
  const needle = group(dialRoot, V(0, 0.03, 0));
  box(needle, metal(0xab602c), 1.18, 0.028, 0.043, V(0.585, 0), 0.003);
  gem(needle, 0xffc854, 0.105, V());
  glow(needle, blue, 0.57, V(), 0.32);
  const edge = shine(p, blue, 2.9, center, 0.24);
  const spark = burst(p, center, blue, 710, 112, 1.32);
  return (t) => {
    const a = gate(t, 0.06, 0.58, 1.88, 2.3);
    candles(s(t, 0.08, 0.36) * (0.7 + 0.3 * sin(t * 6) ** 2));
    pop(dialRoot, a);
    frame(t * 0.64, 1);
    rim.rotation.z = -t * 0.33;
    sweep.rotation.z = needle.rotation.y =
      -pi * 0.2 + tau * 1.29 * s(t, 0.28, 2.13);
    edge.material.opacity = 0.09 * a;
    light(e, center, blue, 0.15 * a);
    spark((t - 1.8) / 0.8);
  };
}
function memory(e, p) {
  const id = e.args[0],
    center = point(id, 0.26),
    shards = [],
    rnd = random(84);
  // Wedges of the same slab meet at an off-centre fracture, then fall away.
  const corners = [
    [-0.43, -0.43],
    [-0.22, -0.43],
    [0.21, -0.43],
    [0.43, -0.43],
    [0.43, -0.21],
    [0.43, 0.25],
    [0.43, 0.43],
    [0.13, 0.43],
    [-0.29, 0.43],
    [-0.43, 0.43],
    [-0.43, 0.05],
    [-0.43, -0.26],
  ];
  for (let i = 0; i < corners.length; i++) {
    const tri = [[0.045, 0.072], corners[i], corners[(i + 1) % corners.length]];
    const x = tri.reduce((v, c) => v + c[0], 0) / 3,
      z = tri.reduce((v, c) => v + c[1], 0) / 3;
    const shape = new T.Shape(
      tri.map(([a, b]) => new T.Vector2((a - x) * 0.972, (b - z) * 0.972)),
    );
    const geo = new T.ExtrudeGeometry(shape, {
      depth: 0.108,
      bevelEnabled: true,
      bevelSize: 0.004,
      bevelThickness: 0.006,
      bevelSegments: 2,
    }).rotateX(pi / 2);
    const stone = mesh(
      p,
      geo,
      metal(e.colours[0], { emissive: e.colours[0], emissiveIntensity: 0.23 }),
    );
    const edges = new T.LineSegments(
      new T.EdgesGeometry(geo, 36),
      new T.LineBasicMaterial({ color: 0xffb992 }),
    );
    stone.add(edges);
    shards.push({ stone, x, z, k: rnd(), turn: rnd() * pi });
  }
  const frame = turn(p, center, 0.68, gold);
  const neighbours = e.neighbours,
    lenses = neighbours.map((i) => mark(p, i, violet));
  const threads = neighbours.map((i) =>
    flight(p, center, point(i, 0.17), violet, 0.31),
  );
  const dust = spiral(p, point(id, -0.24), 0xffb171, 0.73, 1.45);
  const gleam = glow(p, e.colours[0], 1.8, center);
  const flash = burst(p, center, gold, 3, 75, 0.9);
  return (t) => {
    const f = gate(t, 0.1, 1.23, 2.33, 3.06);
    for (const { stone, x, z, k, turn: theta } of shards) {
      const a = s(t, k * 0.33, 0.87 + k * 0.38),
        b = s(t, 2.24 + 0.23 * k, 2.91 + 0.29 * k);
      stone.visible = t >= k * 0.33 && b < 0.99;
      const off = 1 - a + b;
      stone.position
        .copy(center)
        .add(
          V(
            x * (1 + off * 2.2),
            -0.03 - 0.74 * off + (0.5 + k * 0.44) * sin(a * pi) + b * 0.48,
            z * (1 + off * 2.2),
          ),
        );
      stone.rotation.set(off * theta, off * theta * 0.83, off * theta * 0.48);
      stone.scale.setScalar((1 - b) * (0.45 + 0.55 * a));
    }
    frame(t * 1.45, f);
    dust(t, f * 0.83);
    gleam.material.opacity = 0.38 * f;
    flash((t - 1.16) / 0.74);
    light(e, point(id, 0.7), e.colours[0], 0.95 * f);
    lenses.forEach((mark, i) => {
      mark(s(t, 1.52, 1.96) * 0.9);
      threads[i]((t - 1.28) / 0.65);
    });
  };
}
function whisper(e, p) {
  const id = e.args[0],
    base = point(id, 0.23),
    a = face(e, p, point(id, 0.8)),
    open = eye(a, 0x86f4fa);
  const ring1 = turn(p, base, 0.66, blue),
    sigil = dial(p, 0.78, blue);
  sigil.position.copy(base);
  const edge = mark(p, id, blue),
    winds = [];
  for (let i = 0; i < 3; i++) {
    const arc = ring(p, aura(0xaadfff), 1, 0.012, V());
    winds.push(arc);
  }
  const wave = spiral(p, base, blue, 0.64, 1.08, 24);
  return (t) => {
    const k = gate(t, 0.18, 0.85, 2.19, 2.72),
      l = s(t, 0.12, 0.6);
    base.y = 0.35;
    ring1(t * 1.2, k);
    sigil.position.y = 0.34;
    sigil.rotation.z = -t * 0.8;
    sigil.material.opacity = k;
    edge(0.86 * l);
    a.position.y = 0.83 + 0.05 * sin(t * 3);
    pop(a, k);
    open(t, gate(t, 0.41, 0.97, 1.91, 2.33));
    wave(t, k);
    winds.forEach((o, i) => {
      const z = (t - 0.38 - i * 0.39) / 1.08;
      o.position.copy(base);
      pop(o, 0.43 + 0.65 * s(z));
      o.material.opacity = gate(z, 0, 0.16, 0.28, 1) * 0.68;
    });
    light(e, point(id, 0.78), 0x70f4fe, k * 0.81);
  };
}
function sacrifice(e, p) {
  const ids = e.args,
    lights = ids.map((i) => mark(p, i, gold));
  const center = ids
      .reduce((v, i) => v.add(point(i, 0.31)), V())
      .multiplyScalar(1 / 3),
    bird = face(e, p, center.clone()),
    flap = owl(bird);
  const trails = ids.map((i) =>
    flight(p, point(i, 0.15), center, 0xffcc83, 0.44),
  );
  const smash = burst(p, center, 0xffcb83, 315, 151, 1.26);
  const circle = dial(p, 0.69, gold);
  circle.position.copy(center);
  const rnd = random(493);
  const grit = Array.from({ length: 29 }, () => ({
    o: mesh(
      p,
      new T.TetrahedronGeometry(0.04 + 0.046 * rnd()),
      metal(rnd() > 0.6 ? 0xffcd91 : 0x775461),
    ),
    v: V((rnd() - 0.5) * 2, rnd() * 1.47 - 0.26, (rnd() - 0.5) * 2),
  }));
  return (t) => {
    const rise = gate(t, 0.24, 0.72, 1.9, 2.12),
      f = s(t, 0.1, 0.42);
    bird.position.copy(center);
    bird.position.y =
      0.41 +
      0.67 * s(t, 0.24, 0.78) +
      0.093 * sin(t * 5.7) -
      0.34 * s(t, 1.65, 2.05);
    pop(bird, rise);
    flap(t);
    circle.rotation.z = -t * 0.58;
    circle.material.opacity = rise;
    smash((t - 1.99) / 1.16);
    light(
      e,
      V(0, 0.76, 0),
      gold,
      0.55 * rise + gate(t, 1.88, 2.03, 2.16, 2.46) * 2,
    );
    grit.forEach(({ o, v }) => {
      const u = (t - 2) / 0.88;
      o.visible = u >= 0 && u < 1;
      if (!o.visible) return;
      o.position.copy(center).addScaledVector(v, u);
      o.position.y += 0.467 - u * u * 0.85;
      o.rotation.set(v.x * t * 4, u * 5, v.z * 5 * t);
      o.scale.setScalar(1 - u);
    });
    ids.forEach((id, i) => {
      trails[i]((t - 0.34 - i * 0.091) / 0.96);
      const reveal = s(t, 2.06, 2.42);
      const excluded = id === e.result[0];
      lights[i](f * (1 - (excluded ? 0.92 : 0.16) * reveal));
    });
  };
}
function secret(e, p) {
  const ids = e.args.slice(0, 2),
    center = V(0, 0.9, -0.15);
  const book = face(e, p, center),
    pages = grimoire(book);
  const runes = dial(p, 0.88, 0xe492ff);
  runes.position.y = 0.22;
  const beams = ids.map((i) =>
    flight(p, center, point(i, 0.26), 0xff9cdc, 0.46),
  );
  const locks = ids.map((i) => {
    const a = face(e, p, point(i, 0.69));
    lock(a);
    return a;
  });
  const colours = e.colours,
    edges = ids.map((i, k) => mark(p, i, colours[k]));
  const flashes = ids.map((i, k) =>
    burst(p, point(i, 0.11), colours[k], 21 + k, 75, 0.56),
  );
  return (t) => {
    const k = gate(t, 0.16, 0.58, 2.09, 2.66);
    book.position.y = 0.85 + 0.107 * sin(t * 3);
    pop(book, k);
    pages(sat((t - 0.18) / 1.63));
    book.quaternion.copy(e.cam.quaternion);
    book.rotateZ(0.084 * sin(t * 3) - 0.05);
    runes.rotation.z = -t * 0.74;
    runes.material.opacity = 0.75 * k;
    light(e, V(0, 0.66, 0), 0xff96dd, k * 0.95);
    ids.forEach((id, j) => {
      const q = t - 0.155 * j,
        a = s(q, 1.41, 1.83);
      beams[j]((q - 1.01) / 0.63);
      flashes[j]((q - 1.58) / 0.85);
      edges[j](a);
      pop(
        locks[j],
        s(q, 1.65, 2.16) *
          (1.24 + 0.15 * sin(q * 7) * gate(q, 1.62, 1.92, 2.18, 2.58)),
      );
    });
  };
}
function moon(e, p) {
  const blooming = e.bloom < 20,
    pos = blooming
      ? point(e.bloom, 0.42)
      : point(e.args[0], 0.42).add(V(0.5, 0, 0.5));
  const petal = group(p, pos),
    grow = flower(petal);
  const trail = spiral(p, pos, gold, 0.62, 0.9),
    flash = burst(p, pos, pink, 18, 71, 0.78);
  const path = flight(p, pos.clone().add(V(-0.52, 1, -0.4)), pos, pink, 0.25);
  const edges = trace(
    p,
    blooming ? [e.bloom] : [0, 1, 5, 6].map((i) => e.args[0] + i),
    blooming ? gold : pink,
  );
  return (t) => {
    const rise = gate(t, 0.42, 0.95, 2.15, 2.93);
    path(t * 1.52);
    edges(rise);
    pop(petal, rise * (blooming ? 0.88 : 0.55));
    grow(t, blooming ? s(t, 0.6, 1.85) : 0.09);
    petal.rotation.y = t * 0.56;
    trail(t, rise);
    flash((t - (blooming ? 1.55 : 0.71)) / 0.9);
  };
}
function prophecy(e, p) {
  const [id, claim] = e.args,
    announced = claim <= 1;
  const spot = point(id, 0.32),
    disc = face(e, p, point(id, 0.78));
  const colour = announced ? violet : blue;
  const halo = turn(p, spot, 0.68, colour),
    coil = spiral(p, spot, colour, 0.59, 1.12);
  const flash = burst(p, spot, colour, 127, 71, 0.75);
  if (announced) seal(disc, claim === 1);
  const animate = announced ? null : eye(disc, blue);
  return (t) => {
    const k = gate(t, 0.02, 0.65, 1.85, 2.45);
    disc.position.y = 0.79 + 0.06 * sin(t * 4);
    disc.rotateY(pi * 2 * (1 - s(t, 0.06, 0.74)));
    pop(disc, k);
    animate?.(t, k);
    halo(t, k);
    coil(t, k);
    flash((t - 0.61) / 1.05);
  };
}
function time(e, p) {
  const top = face(e, p, V(0, 0.96, 0)),
    flow = hourglass(top),
    ring = dial(p, 1.2, gold, true);
  const orbit = turn(p, V(0, 0.34, 0), 1.25, gold),
    dust = spiral(p, V(0, 0.4, 0), gold, 0.75, 1.3);
  ring.position.y = 0.33;
  return (t) => {
    const k = gate(t, 0.01, 0.44, 1.38, 2.11);
    pop(top, k);
    flow(t, s(t, 0.6, 1.91));
    ring.rotation.z = -t * 0.63;
    ring.material.opacity = k;
    orbit(-t * 1.36, k);
    dust(t, k);
  };
}
const builds = [
  radar,
  memory,
  whisper,
  sacrifice,
  secret,
  moon,
  prophecy,
  time,
];
export function createEffect(cam, data) {
  const root = new T.Group(),
    lamp = new T.PointLight(white, 0, 2.75);
  root.add(lamp);
  root.position.y = 0.08;
  const facing = [],
    colours = data.result.map((t) => [0xabcdda, 0xe6395b, 0x40ec93][t] ?? gold);
  const draw = builds[data.id]({ ...data, cam, lamp, facing, colours }, root);
  return {
    root,
    update(t) {
      for (const item of facing) item.quaternion.copy(cam.quaternion);
      draw(t);
      root.visible = t < 3.42;
      if (t > 3.1) root.position.y = 0.08 - s(t, 3.1, 3.42) * 0.52;
    },
    dispose() {
      const items = new Set();
      root.traverse((child) => {
        if (child.geometry && !child.isSprite) items.add(child.geometry);
        const mat = child.material;
        if (mat && !persistentMaterials.includes(mat)) {
          items.add(mat);
          if (mat.map && !persistentMaps.includes(mat.map)) items.add(mat.map);
        }
      });
      for (const item of items) item.dispose();
    },
  };
}
