// A single transparent WebGL pass for all the small orthographic character
// stages. Each view gets a front-facing, rigged portrait sculpture. Its UVs
// follow the original costume study, independent of the user's board camera.
import * as T from "three";
import { elementalAccent } from "./element.ts";

export type Actor = {
  index: number;
  pose: number;
  guide?: boolean;
  victory?: boolean;
};
const layout = [
  [224, 247, 0],
  [230, 249, 1],
  [218, 636, 0],
  [217, 1030, 0],
  [227, 1030, 1],
  [228, 640, 1],
];
const stars = [0x9570ff, 0xffbe53, 0x7bffff, 0xb5e9ff, 0xffbc31, 0xff662d];
const faces = [
  [0.62, 0.47, 0.18, 0.2],
  [0.65, 0.38, 0.195, 0.245],
  [0.62, 0.4, 0.19, 0.26],
  [0.62, 0.37, 0.19, 0.24],
  [0.56, 0.345, 0.2, 0.22],
  [0.62, 0.37, 0.2, 0.24],
];
const smooth = (x: number, a: number, b: number) =>
  T.MathUtils.smoothstep(x, a, b);

const bump = (x: number, y: number) => Math.exp(-(x * x + y * y));
const round = (x: number, y: number) =>
  Math.sqrt(Math.max(0, 1 - x * x - y * y));

// Face centre, radii and elbow or shoulder pivot in the six victory panels.
const salutes = [
  [0.53, 0.39, 0.18, 0.22, 0.14, 0.66],
  [0.45, 0.34, 0.147, 0.206, 0.92, 0.55],
  [0.54, 0.35, 0.137, 0.205, 0.88, 0.64],
  [0.48, 0.331, 0.14, 0.192, 0.57, 0.84],
  [0.456, 0.29, 0.156, 0.207, 0.83, 0.75],
  [0.57, 0.31, 0.146, 0.187, 0.5, 0.59],
];
// Influence tapers through the sleeve so the hand moves with the arm.
function saluteWeight(index: number, u: number, v: number) {
  switch (index) {
    case 0:
      return (
        (1 - smooth(u, 0.21, 0.4)) *
        smooth(v, 0.25, 0.39) *
        (1 - smooth(v, 0.61, 0.88))
      );
    case 1:
      return (
        smooth(u, 0.61 + v * 0.15, 0.75 + v * 0.15) * (1 - smooth(v, 0.5, 0.76))
      );
    case 2:
      return (
        smooth(u, 0.612 + v * 0.2, 0.69 + v * 0.23) *
        (1 - smooth(v, 0.48, 0.78))
      );
    case 3:
      return (
        smooth(u, 0.536, 0.722) *
        smooth(v, 0.22, 0.45) *
        (1 - smooth(v, 0.78, 0.98))
      );
    case 4:
      return (
        smooth(v, 0.495, 0.67) *
        (1 - smooth(v, 0.8, 0.98)) *
        smooth(u, 0.16, 0.43)
      );
    default:
      return smooth(v, 0.45, 0.725) * smooth(u, 0.14, 0.76);
  }
}

function surface({ guide, index, pose, victory }: Actor) {
  const [cx, cy, rx, ry] = guide
    ? [
        [0.547, 0.369, 0.126, 0.18],
        [0.592, 0.36, 0.14, 0.161],
        [0.56, 0.39, 0.134, 0.183],
        [0.565, 0.397, 0.126, 0.17],
      ][pose]
    : victory
      ? salutes[index]
      : faces[index];
  const [px, py, which] = layout[index];
  const radius = 181;
  const centerX = px + pose * (which ? 396 : 394);
  const geom = new T.BufferGeometry();
  const points: number[] = [],
    uv: number[] = [],
    weights: number[] = [],
    ids: number[] = [],
    triangles: number[] = [];
  const n = guide ? 100 : victory ? 68 : 44;
  for (let row = 0; row <= n; row++)
    for (let col = 0; col <= n; col++) {
      const u = col / n,
        v = row / n,
        x = (u - cx) / rx,
        y = (v - cy) / ry;
      // Coarse volumes followed by local facial planes. z points out of the
      // portrait. The eyes sit under the brow, behind cheek and bridge.
      const skull = round(x + 0.17, y + 0.055);
      const cheek = bump((x + 0.14) * 1.7, (y - 0.16) * 3.7);
      const sockets = bump((Math.abs(x - 0.08) - 0.36) * 6, y * 9);
      const nose =
        bump((x - 0.44) * 5, (y - 0.19) * 4) +
        0.4 * bump((x - 0.39) * 7, y * 3);
      const face =
        skull * 0.21 +
        (0.016 * cheek -
          0.014 * sockets +
          0.047 * nose +
          0.025 * bump((x - 0.32) * 2.8, (y - 0.68) * 5)) *
          (index === 0 && !guide ? 0 : 1);
      const brimLine = cy - 0.101 - (u - cx) * 0.4;
      const brim = 0.11 * round((u - 0.48) / 0.49, (v - brimLine) / 0.094);
      const hat = 0.185 * round((u - 0.43) / 0.392, (v - 0.14) / 0.235);
      const mantle = 0.16 * round((u - 0.485) / 0.47, (v - 1.01) / 0.37);
      const locks = 0.096 * round((u - 0.454) / 0.39, (v - 0.49) / 0.48);
      const arm = victory
        ? saluteWeight(index, u, v)
        : guide
          ? pose === 0
            ? smooth(u, 0.68, 0.745)
            : pose === 1
              ? bump((u - 0.406) * 10, (v - 0.65) * 4)
              : 0
          : 0;
      const depth = Math.max(
        mantle,
        face,
        hat,
        brim + 0.11 * smooth(brim, 0, 0.052),
        locks,
        arm * 0.24,
      );
      points.push(u - 0.5, 0.5 - v, depth);
      const head = (1 - smooth(v, cy + 0.083, cy + 0.365)) * (1 - arm);
      const tip =
        head * (1 - smooth(v, 0.13, 0.28)) * (1 - smooth(u, 0.14, 0.38));
      ids.push(0, 1, 2, 3);
      weights.push(1 - head - arm, head - tip, tip, arm);
      if (guide || victory) {
        const cols = guide ? 2 : 3,
          i = guide ? pose : index;
        uv.push(
          ((i % cols) + 0.003 + 0.994 * u) / cols,
          1 - (Math.floor(i / cols) + 0.003 + 0.994 * v) / 2,
        );
      } else
        uv.push(
          (centerX + radius * (2 * u - 1)) / 1254,
          1 - (py + radius * (2 * v - 1)) / 1254,
        );
      const k = row * (n + 1) + col;
      if (row < n && col < n)
        triangles.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
    }
  geom.setIndex(triangles);
  geom.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geom.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geom.setAttribute("skinIndex", new T.Uint16BufferAttribute(ids, 4));
  geom.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  geom.computeVertexNormals();
  return geom;
}

const textures = new Map<string, T.Texture>();
function texture(file: string) {
  let tex = textures.get(file);
  if (!tex) {
    tex = new T.TextureLoader().load("/characters/" + file + ".webp");
    tex.colorSpace = T.SRGBColorSpace;
    textures.set(file, tex);
  }
  return tex;
}
function sculpt(actor: Actor) {
  const { index, guide, victory, pose } = actor;
  const atlas = texture(
    guide ? "lyra" : victory ? "victories" : layout[index][2] ? "sun" : "moon",
  );
  const cloth = new T.MeshPhongMaterial({
    map: atlas,
    specular: 0x100d0b,
    shininess: 26,
    transparent: !!guide,
    depthWrite: !guide,
  });
  const body = new T.SkinnedMesh(surface(actor), cloth);
  const root = new T.Bone(),
    neck = new T.Bone(),
    tip = new T.Bone(),
    arm = new T.Bone();
  neck.position.set(0.03, -0.1, 0.1);
  tip.position.set(-0.25, 0.42, 0.04);
  if (victory)
    arm.position.set(salutes[index][4] - 0.5, 0.5 - salutes[index][5], 0.16);
  else arm.position.set(0.21, -0.37, 0.087);
  body.add(root);
  root.add(neck, arm);
  neck.add(tip);
  body.bind(new T.Skeleton([root, neck, tip, arm]));
  body.frustumCulled = false;
  const model = new T.Group();
  model.add(body);
  const detail = elementalAccent(index, pose === 2, !!guide);
  if (guide) {
    if (pose === 0) {
      // Pivot about the wrist so the jewel tracks the wand tip.
      detail.group.position.set(0.152, 0.269, 0.17);
      detail.group.rotation.z = -0.1;
      arm.add(detail.group);
    }
  } else if (!victory) model.add(detail.group);
  // Faceted, independently lit stones, snow and sparks occupy actual orbits
  // at the lip of the bezel. Keep faces clear even when the head turns.
  const color = guide ? 0xffd976 : pose === 2 ? 0xccdaff : stars[index];
  const stone = new T.OctahedronGeometry(1);
  const glints = new T.MeshPhongMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.4,
    shininess: 44,
    flatShading: true,
    transparent: true,
    depthWrite: false,
  });
  const flecks = new T.InstancedMesh(stone, glints, guide ? 7 : 11);
  flecks.frustumCulled = false;
  flecks.renderOrder = 2;
  model.add(flecks);
  const tmp = new T.Object3D();
  const begin = performance.now() / 1000;
  let focus = 0,
    turn = 0;
  const phase = guide ? 0 : index * 2.17;
  function advance(time: number, over: boolean, gaze: number) {
    const age = time - begin;
    detail.update(time + phase);
    const t = time + phase;
    focus += ((over ? 1 : 0) - focus) * 0.24;
    turn += (gaze - turn) * 0.13;
    const entrance = Math.sin(Math.min(1, age / 0.61) * Math.PI);
    const breath = Math.sin(2 * t);
    const nod = pose === 1 || victory ? entrance : 0;
    root.position.y = 0.006 * breath + (guide ? 0.009 : 0.018) * nod;
    root.rotation.z = 0.006 * Math.sin(t);
    neck.rotation.y =
      (guide ? 0.073 * turn : 0.09 * Math.sin(t * 1.08)) -
      0.091 * focus +
      0.09 * nod;
    neck.rotation.x =
      0.029 * breath - 0.075 * focus + (guide ? 0.072 : 0.145) * nod;
    neck.rotation.z = 0.018 * Math.sin(1.31 * t) + 0.04 * focus - 0.047 * nod;
    tip.rotation.z = 0.072 * Math.sin(1.66 * t + 0.4) - 0.075 * focus;
    arm.rotation.z = 0.042 * Math.sin(t * 2.36) + 0.12 * focus + 0.09 * nod;
    if (victory) {
      // A single entrance gesture, followed by the individual idle pose.
      const f = Math.min(1, age / 1.42);
      const accent = Math.sin(Math.PI * f) ** 2;
      arm.rotation.z =
        [-0.069, 0.112, 0.044, 0.105, -0.033, 0.091][index] * accent;
      arm.position.y =
        0.5 -
        salutes[index][5] +
        [0.016, 0.064, 0.015, 0.052, 0.022, 0.012][index] * accent;
      neck.rotation.x +=
        [0.115, -0.105, 0.057, -0.082, -0.15, -0.037][index] * accent;
      if (index === 0) tip.rotation.z -= 0.16 * accent;
      if (index === 4) root.position.y += Math.sin(age * 23) * 0.012 * accent;
      if (index === 5) neck.rotation.y += 0.14 * accent;
    }
    if (pose === 2 && !guide && !victory)
      root.position.y += 0.016 * Math.sin(2.6 * t);
    flecks.visible = !guide || pose === 0;
    for (let k = 0; k < flecks.count; k++) {
      const step = (time * 0.47 + k * 0.618) % 1;
      const size = (0.007 + 0.009 * (k % 3)) * Math.sin(Math.PI * step);
      const angle =
        [3.91, 2.28, 5.69, 3.96, 3.77, 5.88][index] + (step - 0.5) * 1.22;
      const radius = 0.407 + 0.046 * Math.sin(k * 57 + time * 1.3);
      if (guide) {
        tmp.position.set(
          0.38 + 0.066 * Math.cos(8 * step + k) + arm.rotation.z * -0.45,
          0.125 + 0.16 * step - 0.024 * Math.sin(t),
          0.32,
        );
      } else
        tmp.position.set(
          radius * Math.cos(angle),
          radius * Math.sin(angle),
          0.31 + Math.sin(t + k) * 0.05,
        );
      tmp.rotation.set(t + k, k - t * 1.8, t * 1.4);
      tmp.scale.setScalar(guide ? size * 0.37 : size);
      if (!guide && (index === 4 || index === 3)) tmp.scale.y *= 2;
      tmp.updateMatrix();
      flecks.setMatrixAt(k, tmp.matrix);
    }
    flecks.instanceMatrix.needsUpdate = true;
    glints.opacity = 0.66 + 0.25 * breath;
    return !!atlas.image;
  }
  return {
    model,
    advance,
    dispose: () => {
      body.geometry.dispose();
      body.skeleton.dispose();
      cloth.dispose();
      stone.dispose();
      glints.dispose();
      flecks.dispose();
      detail.dispose();
    },
  };
}

const actors = new Map<
  HTMLCanvasElement,
  ReturnType<typeof sculpt> & { actor: Actor; ctx: CanvasRenderingContext2D }
>();
let renderer: T.WebGLRenderer | undefined;
const scene = new T.Scene();
const camera = new T.OrthographicCamera(0, 768, 512, 0, 0.1, 1600);
camera.position.z = 800;
const key = new T.DirectionalLight(0xfff6e8, 1.38);
key.position.set(-1, 2, 4);
const rim = new T.DirectionalLight(0xffadbb, 1.3);
rim.position.set(2, 2, -1);
scene.add(key, rim, new T.AmbientLight(0xfffcff, 2.16));
let request = 0,
  last = 0,
  gaze = 0.25,
  release = 0;
const look = (e: PointerEvent) => {
  gaze = (e.clientX / innerWidth) * 2 - 1;
};
function paint(now: number) {
  request = requestAnimationFrame(paint);
  if (!renderer || now - last < 1000 / 26 || document.hidden) return;
  if (renderer.getContext().isContextLost()) {
    for (const el of actors.keys()) delete el.dataset.ready;
    return;
  }
  last = now;
  const slots: {
    ctx: CanvasRenderingContext2D;
    size: number;
    x: number;
    y: number;
  }[] = [];
  let portrait = 0;
  for (const [canvas, a] of actors) {
    const big = a.actor.guide || a.actor.victory;
    const size = big ? 384 : 128;
    const x = big ? (a.actor.victory ? 384 : 0) : portrait++ * 128;
    const y = big ? 0 : 384;
    a.model.visible = a.advance(
      now / 1000,
      canvas.parentElement?.matches(":hover") ?? false,
      gaze,
    );
    if (!a.model.visible) continue;
    a.model.scale.setScalar(size);
    a.model.position.set(x + size / 2, 512 - y - size / 2, 0);
    slots.push({ ctx: a.ctx, size, x, y });
  }
  if (!slots.length) return;
  renderer.render(scene, camera);
  for (const { ctx, size, x, y } of slots) {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(renderer.domElement, x, y, size, size, 0, 0, size, size);
    if (!ctx.canvas.dataset.ready) ctx.canvas.dataset.ready = "true";
  }
}
export function mount(canvas: HTMLCanvasElement, actor: Actor) {
  clearTimeout(release);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (!renderer) {
    const el = document.createElement("canvas");
    if (!el.getContext("webgl2", { alpha: true })) return;
    renderer = new T.WebGLRenderer({ canvas: el, alpha: true });
    renderer.setSize(768, 512, false);
    renderer.setClearColor(0, 0);
  }
  if (!actors.size) {
    window.addEventListener("pointermove", look);
    request = requestAnimationFrame(paint);
  }
  const view = sculpt(actor);
  actors.set(canvas, { ...view, ctx, actor });
  scene.add(view.model);
  return () => {
    actors.delete(canvas);
    scene.remove(view.model);
    view.dispose();
    if (!actors.size) {
      window.removeEventListener("pointermove", look);
      cancelAnimationFrame(request);
      // Expression swaps remount in the same task. Keep their rig renderer warm.
      release = window.setTimeout(() => {
        if (actors.size) return;
        renderer?.dispose();
        renderer?.forceContextLoss();
        renderer = undefined;
        textures.forEach((t) => t.dispose());
        textures.clear();
      }, 30000);
    }
  };
}
