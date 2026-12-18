import React, { useMemo, useEffect, useRef } from "react";
import { Canvas, useFrame, useThree, useLoader } from "@react-three/fiber";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { terrain, figurine, random } from "./sculpt.ts";
import type { Snapshot } from "./model.ts";
import { active, seats, tiles } from "../../../packages/sdk/src/index.ts";

export type View = {
  angle: number;
  elevation: number;
  zoom: number;
  x: number;
  y: number;
  manual: boolean;
};
export interface SceneProps {
  snap: Snapshot;
  celebrating: boolean;
  scanning: boolean;
  pick: number[];
  dest: number;
  target: number;
  radar: boolean;
  hover: number;
  legal: number[];
  order: number[];
  previous: Snapshot | undefined;
  revealing: boolean;
  reduced: boolean;
  cinematic: boolean;
  quality: string;
  view: React.RefObject<View>;
  frame: React.RefObject<HTMLDivElement | null>;
  fail: () => void;
  ready: () => void;
}
const X = (i: number) => (i % 5) - 2,
  Z = (i: number) => Math.floor(i / 5) - 1.5;
const limit = (v: number) => Math.min(1, Math.max(v, 0));
const ease = (f: number) => limit(f) ** 2 * (3 - 2 * limit(f));
const slab = new RoundedBoxGeometry(0.984, 0.195, 0.984, 2, 0.047);
const source = new T.Vector3();
function Camera({ data }: { data: SceneProps }) {
  const begin = useRef(-1),
    pulse = useRef(-1),
    prior = useRef(data.snap.history.length);
  const orientation = useRef({ ...data.view.current });
  const perf = useRef({ time: 0, frames: 0 });
  const scene = useThree();
  const win = data.snap.s.phase === 3;
  useEffect(() => {
    data.frame.current?.removeAttribute("data-pose");
    const canvas = scene.gl.domElement;
    const lost = (event: Event) => {
      event.preventDefault();
      data.fail();
    };
    canvas.addEventListener("webglcontextlost", lost);
    return () => canvas.removeEventListener("webglcontextlost", lost);
  }, [scene.gl]);
  useFrame(({ camera, clock, size }, dt) => {
    const t = clock.elapsedTime,
      root = data.frame.current;
    if (!root) return;
    if (data.quality === "Auto") {
      const stats = perf.current;
      stats.frames++;
      stats.time += dt;
      if (stats.time > 2.4) {
        const fps = stats.frames / stats.time,
          old = scene.viewport.dpr;
        if (fps < 36 && old > 0.78) scene.setDpr(Math.max(0.78, old - 0.2));
        if (fps > 57 && old < 1) scene.setDpr(Math.min(1, old + 0.1));
        stats.frames = stats.time = 0;
      }
    }
    if (begin.current < 0) {
      begin.current = t;
      data.ready();
    }
    if (prior.current !== data.snap.history.length) {
      prior.current = data.snap.history.length;
      pulse.current = t;
    }
    const view = data.view.current,
      o = orientation.current;
    for (const k of ["angle", "elevation", "zoom", "x", "y"] as const)
      o[k] = T.MathUtils.lerp(
        o[k],
        view[k],
        data.reduced || view.manual ? 1 : 1 - Math.exp(-dt * 10),
      );
    const cinema = data.cinematic && !data.reduced && !view.manual;
    const intro = cinema ? 1 - ease((t - begin.current) / 2.35) : 0;
    const beat =
      cinema && pulse.current >= 0
        ? Math.sin(Math.PI * limit((t - pulse.current) / (win ? 3 : 1.9)))
        : 0;
    const a = o.angle + intro * 0.37 + beat * (win ? 0.55 : 0.045),
      b = o.elevation - intro * 0.17 - beat * 0.044;
    const w = size.width,
      h = size.height;
    const spread = Math.abs(Math.sin(a * 2));
    const distance =
      (Math.max(
        ((20 + spread * 3.5) * h) / w,
        11.95 + spread * 2.25 + Math.max(0, b - 0.82) * 2.5,
      ) *
        (1 + intro * 0.6 - beat * 0.036)) /
      o.zoom;
    camera.position.set(
      distance * Math.cos(b) * Math.sin(a),
      distance * Math.sin(b) - 0.68,
      distance * Math.cos(b) * Math.cos(a),
    );
    camera.lookAt(0, -0.68, 0);
    const cam = camera as T.PerspectiveCamera;
    cam.setViewOffset(w, h, -o.x * w, -o.y * h, w, h);
    camera.updateMatrixWorld();
    const project = (x: number, z: number, y = 0) => {
      source.set(x, y, z).project(camera);
      return [(1 + source.x) * w * 0.5, (1 - source.y) * h * 0.5];
    };
    // Project the actual top face into keyboard-focusable, native hit targets.
    // This also keeps the empty spaces over broken blocks playable.
    const pose = [a, b, distance, o.x, o.y, w, h]
      .map((n) => n.toFixed(4))
      .join(",");
    if (root.dataset.pose === pose) return;
    root.dataset.pose = pose;
    const hit = root.querySelectorAll<HTMLElement>("button.tile");
    hit.forEach((el, i) => {
      const x = X(i),
        z = Z(i),
        p = [
          project(x - 0.495, z - 0.495),
          project(x + 0.495, z - 0.495),
          project(x + 0.495, z + 0.495),
          project(x - 0.495, z + 0.495),
        ];
      const [cx, cy] = project(x, z);
      const s = el.style;
      const left = Math.floor(Math.min(...p.map((q) => q[0]))),
        up = Math.floor(Math.min(...p.map((q) => q[1])));
      const width = Math.ceil(Math.max(...p.map((q) => q[0]))) - left,
        height = Math.ceil(Math.max(...p.map((q) => q[1]))) - up;
      s.setProperty("--hit-x", left + "px");
      s.setProperty("--hit-y", up + "px");
      s.setProperty("--hit-w", width + "px");
      s.setProperty("--hit-h", height + "px");
      const line = p
        .map(
          ([l, v]) => Math.round(l - left) + "px " + Math.round(v - up) + "px",
        )
        .join(",");
      const shape = "polygon(" + line + ")";
      if (s.clipPath !== shape) s.clipPath = shape;
      const px = Math.round(cx - left) + "px",
        py = Math.round(cy - up) + "px";
      if (s.getPropertyValue("--px") !== px) s.setProperty("--px", px);
      if (s.getPropertyValue("--py") !== py) s.setProperty("--py", py);
    });
    root.querySelectorAll<HTMLElement>(".axis").forEach((el, i) => {
      const [l, v] =
        i < 5 ? project(i - 2, -2.34, 0.08) : project(-2.81, i - 6.5, 0.03);
      el.style.transform =
        "translate(" +
        Math.round(l) +
        "px," +
        Math.round(v) +
        "px) translate(-50%,-50%)";
    });
  });
  return null;
}
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.21, "#fffc");
  g.addColorStop(0.55, "#fff4");
  g.addColorStop(1, "#fff0");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
const glow = glowTexture();
function Halo({
  color,
  size,
  x = 0,
  y = 0,
  z = 0,
}: {
  color: string;
  size: number;
  x?: number;
  y?: number;
  z?: number;
}) {
  return (
    <sprite position={[x, y, z]} scale={[size, size, 1]}>
      <spriteMaterial
        map={glow}
        color={color}
        blending={T.AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </sprite>
  );
}
function Falls({ still }: { still: boolean }) {
  const stream = useRef<T.Group>(null!);
  useFrame(({ clock }) => {
    if (!still)
      stream.current.children.forEach((m, i) => {
        m.position.y = -0.24 - ((clock.elapsedTime * 1.5 + i * 0.37) % 1.72);
        m.position.z = 0.701 + Math.sqrt(-m.position.y) * 0.1;
      });
  });
  return (
    <group>
      <mesh position={[0, -0.97, 0.716]}>
        <planeGeometry args={[0.24, 1.78]} />
        <meshBasicMaterial
          color="#92d2ff"
          transparent
          opacity={0.6}
          side={T.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <group ref={stream}>
        {Array.from({ length: 10 }, (_, j) => (
          <mesh key={j} position={[j * 0.024 - 0.11, -0.34 - j * 0.14, 0.77]}>
            <cylinderGeometry args={[0.009, 0.003, 0.58, 4]} />
            <meshBasicMaterial color="#d5fcff" transparent opacity={0.73} />
          </mesh>
        ))}
      </group>
      <Halo color="#ade8ff" size={0.73} y={-1.78} z={0.79} />
    </group>
  );
}
function Rock({
  i,
  data,
  texture,
}: {
  i: number;
  data: SceneProps;
  texture: T.Texture;
}) {
  const {
    snap,
    previous,
    revealing,
    hover,
    legal,
    pick,
    dest,
    radar,
    target,
    reduced,
  } = data;
  const geo = useMemo(() => terrain(i), [i]);
  const m = useRef<T.Group>(null!),
    top = useRef<T.MeshBasicMaterial>(null!),
    burst = useRef<T.Group>(null!);
  const last = snap.history.at(-1),
    spent = !active(snap.s.intact, i),
    done = snap.s.phase === 3;
  const fresh = !!(revealing && last && active(last.spent, i));
  const origin =
    Math.min(2, Math.floor(hover / 5)) * 5 + Math.min(hover % 5, 3);
  const scan =
    (radar && hover >= 0 && [0, 1, 5, 6].includes(i - origin)) ||
    (data.scanning && snap.scan && [0, 1, 5, 6].includes(i - snap.scan.origin));
  const chosen = pick.includes(i) || dest === i || target === i;
  const show = legal.includes(i) && !revealing;
  const effect =
    last && active(last.red, i)
      ? "#ff315f"
      : last && active(last.green, i)
        ? "#29e49d"
        : "#c6eaff";
  const start = useRef(-1);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (!fresh) start.current = -1;
    else if (start.current < 0) start.current = t;
    const elapsed = t - start.current;
    const drop = fresh && !reduced ? ease((elapsed - 0.96) / 0.83) : 0;
    m.current.visible = (!spent || done || fresh) && drop < 1;
    if (!m.current.visible) {
      if (burst.current) burst.current.visible = false;
      return;
    }
    m.current.position.y = -drop * 2.4 + 0.045 * (chosen || scan ? 1 : 0);
    m.current.scale.setScalar(1 - drop);
    m.current.rotation.z = drop * (i % 2 ? 1 : -1);
    top.current.color.lerp(
      new T.Color(
        fresh && elapsed > 0.59
          ? effect
          : scan
            ? "#7defff"
            : chosen
              ? "#ffe5a8"
              : hover === i
                ? "#fff"
                : show
                  ? "#a5f8ff"
                  : "#ede6ff",
      ),
      reduced ? 1 : Math.min(1, dt * 12),
    );
    if (burst.current) {
      const f = reduced ? 1 : limit((elapsed - 0.64) / 0.95);
      burst.current.visible = f > 0 && f < 1;
      burst.current.scale.setScalar(0.08 + f * 1.68);
      burst.current.position.y = 0.1 + f * 0.46;
    }
  });
  const r = Math.floor(i / 5),
    c = i % 5;
  const lamps = [
    [r === 0, 0.03, -0.615, c],
    [r === 3, 0.03, 0.615, c],
    [c === 0, -0.615, 0.03, r],
    [c === 4, 0.615, 0.03, r],
  ] as const;
  return (
    <group position={[X(i), 0, Z(i)]}>
      <group ref={m} visible={!spent || fresh || done}>
        {chosen && !done && (
          <mesh rotation-x={-Math.PI / 2} position-y={0.006}>
            <ringGeometry args={[0.36, 0.371, 48]} />
            <meshBasicMaterial color="#ffdc67" transparent opacity={0.87} />
          </mesh>
        )}
        <mesh geometry={geo}>
          <meshStandardMaterial vertexColors flatShading roughness={0.9} />
        </mesh>
        <mesh geometry={slab} position={[0, -0.103, 0]}>
          <meshStandardMaterial
            color={chosen ? "#ffb32d" : scan || show ? "#59deff" : "#8174a3"}
            metalness={0.18}
            roughness={0.6}
          />
        </mesh>
        <mesh rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.932, 0.932]} />
          <meshBasicMaterial ref={top} map={texture} />
        </mesh>
        {lamps.map(
          ([on, x, z, n], j) =>
            on && (
              <Halo
                key={j}
                x={x}
                y={0.19}
                z={z}
                size={n % 2 ? 0.57 : 0.36}
                color={n % 2 ? "#ff962d" : "#bc4cfb"}
              />
            ),
        )}
        {i === 18 && <Falls still={reduced} />}
      </group>
      {fresh && previous && (
        <group ref={burst}>
          <mesh rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.36, 0.38, 36]} />
            <meshBasicMaterial color={effect} transparent opacity={0.85} />
          </mesh>
          <Halo size={0.82} color={effect} />
        </group>
      )}
    </group>
  );
}
function Wizard({
  i,
  tile,
  avatar,
  data,
  slot,
  count,
}: {
  i: number;
  tile: number;
  avatar: number;
  data: SceneProps;
  slot: number;
  count: number;
}) {
  const geo = useMemo(() => figurine(avatar), [avatar]);
  const beam = useRef<T.Mesh>(null!),
    root = useRef<T.Group>(null!),
    head = useRef<T.Group>(null!),
    arm = useRef<T.Mesh>(null!),
    eyes = useRef<T.Group>(null!);
  const start = useRef(-1),
    { snap, revealing, previous, reduced } = data;
  const isOut = !active(snap.s.alive, i),
    win = snap.s.phase === 3 && !isOut;
  const fly = snap.s.phase === 2 && !(revealing && previous?.s.phase === 1);
  const size =
    win && data.celebrating
      ? 1.55
      : count === 1
        ? 0.88
        : count < 4
          ? 0.63
          : 0.42;
  const shift = count === 1 ? 0 : (Math.PI * 2 * slot) / count;
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    if (start.current < 0) start.current = t;
    const elapsed = reduced ? 4 : t - start.current,
      anim = reduced ? 0 : t;
    const x =
        win && data.celebrating
          ? 0
          : X(tile) + (count === 1 ? 0 : Math.cos(shift) * 0.27),
      z =
        win && data.celebrating
          ? 0.8
          : Z(tile) + (count === 1 ? 0 : Math.sin(shift) * 0.27);
    const drop = 1 - ease(elapsed / (revealing ? 0.62 : 0.34));
    if (beam.current) {
      beam.current.visible = elapsed < 0.83;
      beam.current.scale.setScalar(1 - ease((elapsed - 0.35) / 0.48));
    }
    const fall = isOut ? ease((elapsed - 0.98) / 0.79) : 0;
    const origin = previous?.s.pos[i];
    const moving =
      revealing &&
      previous?.s.phase === 2 &&
      origin !== undefined &&
      origin < 20;
    const fromX = moving ? X(origin!) - X(tile) : 0,
      fromZ = moving ? Z(origin!) - Z(tile) : 0;
    root.current.position.set(
      x + fromX * drop,
      (fly ? 0.23 : 0.055) +
        drop * (moving ? 0.24 : revealing ? 1.8 : 0.5) -
        fall * 1.3 +
        Math.sin(anim * 3 + i) * 0.016 +
        (win ? 0.14 : 0),
      z + fromZ * drop,
    );
    root.current.rotation.y =
      Math.atan2(camera.position.x, camera.position.z) +
      0.17 * Math.sin(anim * 2 + i);
    root.current.rotation.z = fall * 2;
    root.current.scale.setScalar((1 - fall) * size * (win ? 1.2 : 1));
    head.current.rotation.x = -0.55 + 0.05 * Math.sin(anim * 3);
    head.current.rotation.z = 0.07 * Math.sin(anim * 2 + i);
    eyes.current.scale.y = anim > 0 && (anim + i * 0.29) % 4 < 0.12 ? 0.12 : 1;
    arm.current.rotation.z =
      0.52 + 0.11 * Math.sin(anim * 3) + (win ? 0.45 * Math.sin(anim * 8) : 0);
  });
  return (
    <group ref={root}>
      {revealing && !reduced && (
        <mesh ref={beam} position-y={1.45}>
          <cylinderGeometry args={[0.09, 0.27, 2.9, 18, 1, true]} />
          <meshBasicMaterial
            color="#ffe396"
            transparent
            opacity={0.42}
            depthWrite={false}
            blending={T.AdditiveBlending}
          />
        </mesh>
      )}
      <mesh geometry={geo.body}>
        <meshStandardMaterial vertexColors />
      </mesh>
      <group ref={head} position-y={0.486}>
        <mesh geometry={geo.head}>
          <meshStandardMaterial vertexColors />
        </mesh>
        <group ref={eyes}>
          {[-1, 1].map((s) => (
            <mesh
              key={s}
              position={[s * 0.061, -0.016, 0.169]}
              scale={[0.024, 0.048, 0.023]}
            >
              <sphereGeometry args={[1, 9, 7]} />
              <meshBasicMaterial color="#ffea8a" />
            </mesh>
          ))}
        </group>
        {win && (
          <group position={[0, 0.466, 0]}>
            <mesh>
              <cylinderGeometry args={[0.141, 0.12, 0.068, 8]} />
              <meshStandardMaterial color="#ffce43" emissive="#925405" />
            </mesh>
            {[0, 1, 2, 3, 4].map((n) => (
              <mesh
                key={n}
                position={[
                  Math.cos(n * 1.257) * 0.106,
                  0.062,
                  Math.sin(n * 1.257) * 0.106,
                ]}
              >
                <coneGeometry args={[0.059, 0.136, 5]} />
                <meshStandardMaterial color="#ffdf68" emissive="#875100" />
              </mesh>
            ))}
          </group>
        )}
      </group>
      <mesh ref={arm} position={[0.114, 0.29, 0.02]} geometry={geo.arm}>
        <meshStandardMaterial vertexColors />
        <Halo size={0.2} x={0.18} y={0.31} color="#ffb52b" />
      </mesh>
      {fly && (
        <mesh geometry={geo.broom}>
          <meshStandardMaterial vertexColors />
        </mesh>
      )}
      {!win && i === snap.seat && (
        <mesh position-y={0.967}>
          <octahedronGeometry args={[0.065]} />
          <meshBasicMaterial color="#ffd565" />
        </mesh>
      )}
    </group>
  );
}
function Sparkles({ data }: { data: SceneProps }) {
  const ref = useRef<T.Points>(null!);
  const stars = useMemo(() => {
    const rand = random(9344);
    return new Float32Array(
      Array.from({ length: 540 }, (_, i) => (rand() - 0.5) * [10, 3, 7][i % 3]),
    );
  }, []);
  useFrame(({ clock }) => {
    ref.current.rotation.y = data.reduced ? 0 : clock.elapsedTime * 0.029;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[stars, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={glow}
        transparent
        depthWrite={false}
        color="#ffdb80"
        size={data.snap.s.phase === 3 ? 0.091 : 0.037}
        blending={T.AdditiveBlending}
      />
    </points>
  );
}
function World({ data }: { data: SceneProps }) {
  const stone = useLoader(T.TextureLoader, "/stone.webp");
  stone.colorSpace = T.SRGBColorSpace;
  const { snap, revealing, previous } = data;
  const roles = seats.map((i) => {
    if (revealing && previous && active(previous.s.alive, i))
      return previous.s.phase === 1
        ? snap.history.at(-1)!.assigned[i]
        : snap.s.pos[i];
    if (!active(snap.s.alive, i)) return -1;
    if (i === snap.seat && data.dest >= 0) return data.dest;
    if (snap.s.phase > 1) return snap.s.pos[i];
    return i === snap.seat ? data.pick[0] : -1;
  });
  return (
    <>
      <Camera data={data} />
      <hemisphereLight args={["#fff2f3", "#9071b9", 1.65]} />
      <directionalLight
        position={[-3, 5, 3]}
        color="#ffead2"
        intensity={2.15}
      />
      <directionalLight
        position={[3, 2, -4]}
        color="#ff8be2"
        intensity={2.45}
      />
      {tiles.map((i) => (
        <Rock key={i} i={i} data={data} texture={stone} />
      ))}
      {roles.map((tile, i) =>
        tile >= 0 && tile < 20 ? (
          <Wizard
            key={i + "-" + tile + "-" + snap.history.length}
            i={i}
            tile={tile}
            avatar={data.order[i]}
            data={data}
            count={roles.filter((t) => t === tile).length}
            slot={roles.slice(0, i).filter((t) => t === tile).length}
          />
        ) : null,
      )}
      {data.quality !== "Low" && <Sparkles data={data} />}
    </>
  );
}
class Boundary extends React.Component<
  { children: React.ReactNode; fail: () => void },
  { broken: boolean }
> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch() {
    this.props.fail();
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}
export default function Island(data: SceneProps) {
  return (
    <Boundary fail={data.fail}>
      <div className="world" aria-hidden="true">
        <Canvas
          camera={{ fov: 26, near: 0.1, far: 60 }}
          gl={{
            alpha: true,
            antialias: data.quality !== "Low",
            powerPreference: "high-performance",
          }}
          dpr={
            data.quality === "Low"
              ? 0.75
              : data.quality === "High"
                ? Math.min(devicePixelRatio, 2)
                : data.quality === "Medium"
                  ? 1
                  : Math.min(devicePixelRatio, 1.4)
          }
        >
          <React.Suspense fallback={null}>
            <World data={data} />
          </React.Suspense>
        </Canvas>
      </div>
    </Boundary>
  );
}
