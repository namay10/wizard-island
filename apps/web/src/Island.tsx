import React, { useMemo, useEffect, useRef } from "react";
import { SpellEffects } from "./SpellEffects.tsx";
import { Canvas, useFrame, useThree, useLoader } from "@react-three/fiber";
import * as T from "three";
import { figurine, random } from "./sculpt.ts";
import { Sanctuary, Halo, halo as glow } from "./Sanctuary.tsx";
import { Tile, LiftSparks, X, Z, ease, limit, waveTime } from "./Tiles.tsx";
import type { View } from "./Camera.ts";
import { seconds, victorySeconds, type Shot } from "./Sequence.tsx";
import { turnInfo } from "./Collapse.tsx";
import type { Snapshot } from "./model.ts";
import { active, seats, tiles } from "../../../packages/sdk/src/index.ts";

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
  quality: string;
  shot: Shot;
  view: React.RefObject<View>;
  frame: React.RefObject<HTMLDivElement | null>;
  fail: () => void;
  ready: () => void;
}
const source = new T.Vector3();
function Camera({ data, levels }: { data: SceneProps; levels: Float32Array }) {
  const poseRef = useRef({ ...data.view.current });
  const buttons = useRef<HTMLElement[]>([]);
  const lifts = useRef(new Float32Array(20).fill(NaN));
  const begin = useRef(-1);
  const perf = useRef({ time: 0, frames: 0 });
  const scene = useThree();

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
    const w = size.width,
      h = size.height;
    const travel = data.shot.act === "opening" || data.shot.act === "flight";
    const elapsed = seconds(data.shot);
    const air = travel
      ? data.shot.act === "opening"
        ? 1 - ease((elapsed - 0.65) / 3.04)
        : ease((elapsed - 0.4) / 1.69) * (1 - ease((elapsed - 3.05) / 2.45))
      : 0;
    // Keep the player's pose across rounds. The cloud flight blends into
    // one high shot, then returns to the exact same pan, angle and zoom.
    const v = poseRef.current,
      goal = data.view.current;
    const rate =
      data.reduced || root.dataset.dragging ? 1 : 1 - Math.exp(-dt * 18);
    for (const key of ["angle", "elevation", "zoom", "x", "y"] as const) {
      let delta = goal[key] - v[key];
      if (key === "angle") delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      v[key] =
        Math.abs(delta) < 0.0001 || rate === 1
          ? goal[key]
          : v[key] + delta * rate;
    }
    const a =
      v.angle +
      Math.atan2(Math.sin(0.37 - v.angle), Math.cos(0.37 - v.angle)) * air;
    const b = T.MathUtils.lerp(v.elevation, 1.455, air);
    const distance = 15 + air * 16;
    const cam = camera as T.OrthographicCamera;
    // Fit the rotated footprint between the clock and the action rail. A
    // manual zoom is applied on top of the fit so it also survives resizing.
    const sin = Math.abs(Math.sin(v.angle)),
      cos = Math.abs(Math.cos(v.angle));
    const depth = (5 * sin + 4 * cos) * Math.sin(v.elevation);
    const fit = Math.min(
      h / 7.28,
      (h * 0.568) / depth,
      (w * 0.592) / (5 * cos + 4 * sin),
    );
    const zoom = T.MathUtils.lerp(
      fit * v.zoom,
      h / (data.shot.act === "flight" ? 14.6 : 20.3),
      air,
    );
    const drift =
      data.shot.act === "flight"
        ? ease(elapsed / 1.7) * (1 - ease((elapsed - 5.7) / 1.5))
        : 0;
    const panX = v.x * (1 - air) + 0.135 * drift,
      panY = T.MathUtils.lerp(v.y - 0.05, 0.137, air);
    const pose = [a, b, distance, zoom, air, w, h, panX, panY]
      .map((n) => n.toFixed(4))
      .join(",");
    // Keep stable layout boxes. Move each hit polygon and its seal together.
    // Orthographic projection maps a vertical displacement to a pure Y shift.
    const pixels = zoom * Math.cos(b);
    if (buttons.current.length === 0 || !buttons.current[0].isConnected) {
      buttons.current = Array.from(
        root.querySelectorAll<HTMLElement>("button.tile"),
      );
      lifts.current.fill(NaN);
    }
    buttons.current.forEach((el, i) => {
      const shift = Math.round(pixels * levels[i] * 2) / 2;
      if (lifts.current[i] !== shift) {
        lifts.current[i] = shift;
        el.style.setProperty("--lift", shift + "px");
      }
    });
    if (root.dataset.pose === pose) return;
    root.style.setProperty(
      "--seal",
      Math.max(18, zoom * Math.sin(b) * 0.81) + "px",
    );
    root.dataset.pose = pose;
    cam.zoom = zoom;
    cam.position.set(
      distance * Math.cos(b) * Math.sin(a),
      distance * Math.sin(b),
      distance * Math.cos(b) * Math.cos(a),
    );
    cam.lookAt(0, 0, 0);
    cam.setViewOffset(w, h, -panX * w, -panY * h, w, h);
    camera.updateMatrixWorld();
    const project = (x: number, z: number, y = 0) => {
      source.set(x, y, z).project(camera);
      return [(1 + source.x) * w * 0.5, (1 - source.y) * h * 0.5];
    };
    // Project the actual top face into keyboard-focusable, native hit targets.
    // This also keeps the empty spaces over broken blocks playable.
    const padding = Math.ceil(pixels * 0.34);
    buttons.current.forEach((el, i) => {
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
        up = Math.floor(Math.min(...p.map((q) => q[1]))) - padding;
      const width = Math.ceil(Math.max(...p.map((q) => q[0]))) - left,
        height = Math.ceil(Math.max(...p.map((q) => q[1]))) - up + padding;
      s.setProperty("--hit-x", left + "px");
      s.setProperty("--hit-y", up + "px");
      s.setProperty("--hit-w", width + "px");
      s.setProperty("--hit-h", height + "px");
      const line = p
        .map(
          ([l, v]) =>
            Math.round(l - left) +
            "px calc(" +
            Math.round(v - up) +
            "px - var(--lift, 0px))",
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
        i < 5 ? project(i - 2, -2.46, 0.03) : project(-2.96, i - 6.5, 0.03);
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
function Wizard({
  i,
  tile,
  avatar,
  data,
  slot,
  count,
  levels,
}: {
  i: number;
  tile: number;
  avatar: number;
  data: SceneProps;
  slot: number;
  count: number;
  levels: Float32Array;
}) {
  const geo = useMemo(() => figurine(avatar), [avatar]);
  const beam = useRef<T.Mesh>(null!),
    root = useRef<T.Group>(null!),
    head = useRef<T.Group>(null!),
    arm = useRef<T.Mesh>(null!),
    eyes = useRef<T.Group>(null!);
  const foot = useRef<T.Mesh>(null!);
  const start = useRef(-1),
    { snap, revealing, previous, reduced } = data;
  const isOut = !active(snap.s.alive, i),
    win = snap.s.phase === 3 && !revealing && !isOut;
  const shifted = !revealing && snap.arcana?.step === 9;
  const fly = revealing ? previous?.s.phase === 2 : snap.s.phase === 2;
  const size = win ? 1.55 : count === 1 ? 0.88 : count < 4 ? 0.63 : 0.42;
  const shift = count === 1 ? 0 : (Math.PI * 2 * slot) / count;
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    if (start.current < 0) start.current = t;
    const shotTime = seconds(data.shot);
    const elapsed = reduced ? 4 : revealing ? shotTime : t - start.current,
      anim = reduced ? 0 : t;
    const winners = seats.filter((j) => active(snap.s.alive, j));
    const x = win
        ? (winners.indexOf(i) - (winners.length - 1) / 2) * 1.45
        : X(tile) + (count === 1 ? 0 : Math.cos(shift) * 0.27),
      z = win ? 0.8 : Z(tile) + (count === 1 ? 0 : Math.sin(shift) * 0.27);
    const drop =
      1 -
      ease(
        (elapsed - (revealing && !reduced ? 0.09 * i : 0)) /
          (shifted ? 1.24 : revealing ? 0.83 : 0.43),
      );
    if (beam.current) {
      beam.current.visible = elapsed < 0.83;
      beam.current.scale.setScalar(1 - ease((elapsed - 0.35) / 0.48));
    }
    const fall = isOut
      ? reduced
        ? 0
        : limit(
            (elapsed -
              waveTime(snap.history.at(-1)!.victims[i], snap.history.at(-1))) /
              1.13,
          )
      : 0;
    const exit = win
      ? ease((shotTime - (victorySeconds - 0.45)) / 0.45)
      : revealing && !isOut && !reduced
        ? ease(
            (elapsed - ((data.shot.pace ?? data.shot.duration) - 0.76)) / 0.74,
          )
        : 0;
    const entrance =
      data.shot.act === "flight" ? 1 - ease((shotTime - 6.1) / 0.89) : 0;
    root.current.visible =
      data.shot.act !== "recap" && entrance < 1 && fall < 1;

    const origin = shifted ? snap.s.pos[i] : previous?.s.pos[i];
    const moving =
      (shifted ||
        (revealing && previous?.s.phase === 2 && !snap.arcana?.storm)) &&
      origin !== undefined &&
      origin < 20;
    const fromX = moving ? X(origin!) - X(tile) : 0,
      fromZ = moving ? Z(origin!) - Z(tile) : 0;
    root.current.position.set(
      x + fromX * drop,
      (fly ? 0.36 : levels[tile] + 0.016) +
        (shifted ? Math.sin(drop * Math.PI) * 0.48 : 0) +
        (entrance + exit) * 1.4 +
        drop * (moving ? 0.24 : revealing ? 1.8 : 0.5) -
        fall ** 2 * 1.04 +
        Math.sin(anim * 3 + i) * 0.016 +
        (win ? 0.14 : 0) +
        0.068,
      z + fromZ * drop,
    );
    root.current.rotation.y =
      Math.atan2(camera.position.x, camera.position.z) +
      0.17 * Math.sin(anim * 2 + i);
    root.current.rotation.z = fall * (tile % 2 ? 0.88 : -0.88);
    // Tip the miniature back towards the viewer so the brim clears the eyes.
    root.current.rotation.order = "YXZ";
    const elevation = Math.asin(camera.position.y / camera.position.length());
    root.current.rotation.x = -Math.max(0.04, elevation - 0.55) + fall * 0.95;
    foot.current.rotation.x = -Math.PI / 2 - root.current.rotation.x;
    root.current.scale.setScalar(
      (1 - fall ** 2) * (1 - entrance) * (1 - exit) * size * (win ? 1.2 : 1),
    );
    head.current.rotation.x = -0.35 + 0.05 * Math.sin(anim * 3);
    head.current.rotation.z = 0.07 * Math.sin(anim * 2 + i);
    eyes.current.scale.y = anim > 0 && (anim + i * 0.29) % 4 < 0.12 ? 0.12 : 1;
    arm.current.rotation.z =
      0.52 + 0.11 * Math.sin(anim * 3) + (win ? 0.45 * Math.sin(anim * 8) : 0);
  });
  return (
    <group ref={root}>
      <mesh ref={foot} position={[0.016, 0.003, 0.024]}>
        <planeGeometry args={[0.96, 0.96]} />
        <meshBasicMaterial
          map={glow}
          transparent
          opacity={0.89}
          color="#180c18"
          depthWrite={false}
        />
      </mesh>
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
// In Collapse a pin may be far from the stone that hit it. Show the
// connection using the victim recorded by the engine, including seeded ties.
function Wave({
  delay = 2.13,
  kind = "wave",
  tile,
  origin,
  shot,
}: {
  tile: number;
  origin: number;
  kind?: "wave" | "strike" | "preview";
  delay?: number;
  shot: Shot;
}) {
  const effect = useRef<T.Group>(null!);
  const trail = useMemo(() => {
    const points = [];
    for (let j = 0; j < 36; j++) {
      const f = j / 35;
      points.push(
        new T.Vector3(
          T.MathUtils.lerp(X(origin), X(tile), f),
          (kind === "strike" ? 0.69 - 0.5 * f : 0.15 + 0.36 * f) +
            0.58 * Math.sin(f * Math.PI),
          T.MathUtils.lerp(Z(origin), Z(tile), f),
        ),
      );
    }
    return new T.BufferGeometry().setFromPoints(points);
  }, [origin, tile, kind]);
  useFrame(() => {
    if (kind === "preview") {
      effect.current.visible = true;
      trail.setDrawRange(1, 34);
      return;
    }
    const phase = limit(
      (seconds(shot) - delay) / (kind === "strike" ? 1.42 : 1.08),
    );
    const start = Math.floor(35 * ease((phase - 0.5) / 0.5)),
      end = Math.floor(35 * ease(phase / 0.8));
    trail.setDrawRange(start, end - start);
    effect.current.visible = phase > 0 && phase < 1;
  });
  return (
    <group ref={effect}>
      <points geometry={trail}>
        <pointsMaterial
          map={glow}
          transparent
          blending={T.AdditiveBlending}
          color={
            kind === "strike"
              ? "#ffcd79"
              : kind === "preview"
                ? "#ffafbe"
                : "#ff4f32"
          }
          depthWrite={false}
          size={kind === "preview" ? 5 : kind === "strike" ? 12 : 19}
        />
      </points>
    </group>
  );
}
// The last wave measures both distances before one thread burns through.
// Use the locked world coordinates so the paths survive manual camera changes.
function CurseThread({
  origin,
  tile,
  shot,
  hit,
  share,
  at,
  offset,
}: {
  origin: number;
  tile: number;
  shot: Shot;
  hit: boolean;
  share: boolean;
  at: number;
  offset: number;
}) {
  const core = useRef<T.MeshBasicMaterial>(null!),
    aura = useRef<T.MeshBasicMaterial>(null!);
  const spark = useRef<T.Sprite>(null!);
  const path = useMemo(() => {
    const x = X(origin),
      z = Z(origin),
      u = X(tile) + offset,
      v = Z(tile);
    const curve = new T.QuadraticBezierCurve3(
      new T.Vector3(x, 0.83, z),
      new T.Vector3(
        (x + u) * 0.5 + (v - z) * 0.16,
        1.53,
        (z + v) * 0.5 - (u - x) * 0.16,
      ),
      new T.Vector3(u, 0.69, v),
    );
    return curve;
  }, [origin, tile, offset]);
  const line = useRef<T.Mesh<T.TubeGeometry>>(null!),
    halo = useRef<T.Mesh<T.TubeGeometry>>(null!);
  useFrame(() => {
    const time = seconds(shot) - at;
    const reach = ease((time + 1.02) / 0.72),
      fade = ease((time + (hit || share ? -0.09 : 0.37)) / 0.52);
    const amp = (1 - fade) * reach;
    const first = Math.floor(48 * fade),
      last = Math.floor(48 * reach);
    for (const mesh of [line.current, halo.current])
      mesh.geometry.setDrawRange(first * 36, Math.max(0, last - first) * 36);
    const golden = share && time > -0.14;
    core.current.color.set(golden ? "#ffef95" : "#fff0cb");
    aura.current.color.set(golden ? "#ffa526" : "#ff1733");
    core.current.opacity = amp;
    aura.current.opacity = amp * (0.4 + 0.11 * Math.sin(time * 18));
    path.getPointAt(reach, spark.current.position);
    spark.current.material.color.copy(aura.current.color);
    spark.current.material.opacity = amp;
    spark.current.scale.setScalar(0.59 + 0.13 * Math.sin(time * 17));
  });
  return (
    <group>
      <mesh ref={line}>
        <tubeGeometry args={[path, 48, 0.017, 6, false]} />
        <meshBasicMaterial
          ref={core}
          depthWrite={false}
          transparent
          toneMapped={false}
        />
      </mesh>
      <mesh ref={halo}>
        <tubeGeometry args={[path, 48, 0.052, 6, false]} />
        <meshBasicMaterial
          ref={aura}
          depthWrite={false}
          transparent
          blending={T.AdditiveBlending}
        />
      </mesh>
      <sprite ref={spark}>
        <spriteMaterial
          transparent
          map={glow}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </sprite>
    </group>
  );
}
// Glass fragments orbit the last stone, then scatter into the curse.
function Shards({
  tile,
  shot,
  at,
  shared,
}: {
  tile: number;
  shot: Shot;
  at: number;
  shared: boolean;
}) {
  const ref = useRef<
    T.InstancedMesh<T.OctahedronGeometry, T.MeshStandardMaterial>
  >(null!);
  const flare = useRef<T.Sprite>(null!);
  const pivot = useMemo(() => new T.Object3D(), []);
  const specs = useMemo(() => {
    const rand = random(191);
    return Array.from({ length: 31 }, () => ({
      azimuth: rand() * Math.PI * 2,
      delay: rand() * 0.31,
      speed: 1 + rand() * 2,
      scale: 0.012 + rand() * 0.024,
      radius: rand() * 0.39 + 0.33,
    }));
  }, []);
  useFrame(() => {
    const t = seconds(shot) - at;
    const mesh = ref.current;
    flare.current.visible = mesh.visible = t > -1.35 && t < 1.12;
    if (!mesh.visible) return;
    const flareUp = ease((t + 1.29) / 0.92);
    const scatter = ease((t + 0.04) / 1.11);
    flare.current.material.opacity = flareUp * (1 - scatter) * 0.91;
    flare.current.material.color.set(shared && t > 0 ? "#ffb439" : "#ff1c3b");
    flare.current.scale.setScalar(
      0.6 + 1.74 * flareUp + 0.13 * Math.sin(t * 14),
    );
    mesh.material.emissive.copy(flare.current.material.color);
    for (let i = 0; i < specs.length; i++) {
      const { azimuth, delay, speed, scale, radius } = specs[i];
      const rise = ease((t + 1.35 - delay) / 0.87),
        a = azimuth + speed * (t - scatter * 0.33);
      const radiusNow = radius * (1 + scatter * 2.65);
      const size = scale * rise * (1 - scatter);
      pivot.position.set(
        Math.cos(a) * radiusNow,
        0.11 + rise * (0.39 + delay * 2) + scatter * (shared ? 0.75 : -0.44),
        Math.sin(a) * radiusNow,
      );
      pivot.rotation.set(a, t * speed, Math.cos(a) * 0.5);
      pivot.scale.set(size, size * 2.4, size);
      pivot.updateMatrix();
      mesh.setMatrixAt(i, pivot.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[X(tile), 0, Z(tile)]}>
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, specs.length]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1]} />
        <meshStandardMaterial
          color="#ff715e"
          metalness={0.35}
          roughness={0.24}
          emissiveIntensity={1.35}
        />
      </instancedMesh>
      <sprite ref={flare} position-y={0.81}>
        <spriteMaterial
          transparent
          map={glow}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </sprite>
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
        size={data.celebrating ? 9 : 2.65}
        blending={T.AdditiveBlending}
      />
    </points>
  );
}
function World({ data }: { data: SceneProps }) {
  const [atlas, clouds] = useLoader(T.TextureLoader, [
    "/limestone.jpg",
    "/clouds.jpg",
  ]);
  atlas.colorSpace = clouds.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 4;
  const { snap, revealing, previous } = data;
  const levels = useMemo(() => new Float32Array(tiles.length), []);
  const storm = snap.arcana?.storm;
  const step = snap.arcana?.step ?? 0;
  const current = snap.history.at(-1);
  const finale =
    snap.guardians &&
    snap.s.phase === 3 &&
    previous?.s.phase === 2 &&
    data.shot.act === "reveal" &&
    !data.reduced
      ? current?.report?.waves.at(-1)
      : undefined;
  const endpoints = finale
    ? seats.filter((i) => active(snap.s.alive, i) || i === finale[1])
    : [];
  const preview =
    step === 9 && !revealing && storm
      ? turnInfo(snap, data.hover >= 0 ? data.hover : data.target)
      : undefined;
  const roles = seats.map((i) => {
    if (revealing && previous && active(previous.s.alive, i))
      return previous.s.phase === 1
        ? snap.history.at(-1)!.assigned[i]
        : snap.s.pos[i];
    // The result card keeps the winner visible once all tile colours appear.
    if (snap.s.phase === 3 && !data.celebrating) return -1;
    if (!active(snap.s.alive, i)) return -1;
    if (i === snap.seat && data.dest >= 0) return data.dest;
    if (snap.s.phase === 2 && storm && step >= 9) return storm.report.to[i];
    if (snap.s.phase > 1) return snap.s.pos[i];
    return i === snap.seat ? data.pick[0] : (snap.arcana?.pins[i] ?? -1);
  });
  return (
    <>
      {!data.reduced &&
        snap.arcana &&
        data.shot.act === "play" &&
        [1, 2].includes(snap.arcana.step) && (
          <SpellEffects
            seat={snap.seat}
            key={snap.s.turn}
            v={snap.arcana}
            intact={snap.s.intact}
          />
        )}
      <Camera data={data} levels={levels} />
      <Sanctuary atlas={atlas} clouds={clouds} still={data.reduced} />
      <hemisphereLight args={["#fff4fa", "#964967", 1.63]} />
      <directionalLight
        position={[-3, 6, 2]}
        color="#ffead2"
        intensity={1.96}
      />
      <directionalLight
        position={[3, 2, -4]}
        color="#ff8be2"
        intensity={1.45}
      />
      {tiles.map((i) => (
        <Tile key={i} i={i} data={data} atlas={atlas} levels={levels} />
      ))}
      {!data.reduced &&
        data.quality !== "Low" &&
        !data.revealing &&
        (data.shot.act === "play" || data.shot.act === "brief") && (
          <LiftSparks levels={levels} intact={snap.s.intact} />
        )}
      {preview?.danger.map((i) => (
        <Wave
          key={"danger" + i}
          kind="preview"
          tile={preview.locations[i]}
          origin={preview.target}
          shot={data.shot}
        />
      ))}
      {data.shot.act === "reveal" &&
        previous?.s.phase === 2 &&
        storm &&
        !data.reduced &&
        current?.assigned.map(
          (t, i) =>
            t < 20 && (
              <Wave
                key={"cast" + i}
                kind="strike"
                delay={0.1}
                origin={snap.s.pos[i]}
                tile={t}
                shot={data.shot}
              />
            ),
        )}
      {data.shot.act === "reveal" &&
        previous?.s.phase === 2 &&
        !data.reduced &&
        snap.history
          .at(-1)
          ?.victims.map(
            (origin, i) =>
              origin < 20 &&
              origin !== finale?.[0] && (
                <Wave
                  key={i}
                  delay={storm ? waveTime(origin, current) - 0.86 : 2.13}
                  origin={origin}
                  tile={snap.s.pos[i]}
                  shot={data.shot}
                />
              ),
          )}
      {finale && data.quality !== "Low" && (
        <Shards
          tile={finale[0]}
          shot={data.shot}
          at={waveTime(finale[0], current)}
          shared={finale[2] === 6}
        />
      )}
      {finale &&
        endpoints.map((i, k) => (
          <CurseThread
            key={"thread" + i}
            origin={finale[0]}
            tile={snap.s.pos[i]}
            shot={data.shot}
            at={waveTime(finale[0], current)}
            offset={
              endpoints.every((j) => snap.s.pos[j] === snap.s.pos[i])
                ? k === 0
                  ? 0.27
                  : -0.27
                : 0
            }
            share={finale[2] === 6}
            hit={i === finale[1]}
          />
        ))}
      {roles.map((tile, i) =>
        tile >= 0 && tile < 20 ? (
          <Wizard
            key={
              i + "-" + tile + "-" + snap.history.length + "-" + (step === 9)
            }
            i={i}
            tile={tile}
            levels={levels}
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
          frameloop={
            data.shot.act === "story" || data.shot.act === "restore"
              ? "demand"
              : "always"
          }
          orthographic
          camera={{ near: 0.1, far: 65 }}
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
