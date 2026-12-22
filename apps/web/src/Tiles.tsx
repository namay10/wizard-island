import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { SceneProps } from "./Island.tsx";
import { active, tiles } from "../../../packages/sdk/src/index.ts";
import { halo, paint, slab, Binding, faces } from "./Sanctuary.tsx";
import { random } from "./sculpt.ts";
import { seconds } from "./Sequence.tsx";

export const X = (i: number) => (i % 5) - 2,
  Z = (i: number) => Math.floor(i / 5) - 1.5;
export const limit = (f: number) => Math.min(1, Math.max(0, f));
export const ease = (f: number) => limit(f) ** 2 * (3 - 2 * limit(f));
// Most of the lift travels in a slow wave across neighbouring slabs.
// The secondary, unsynchronised bob keeps the rows from moving as one.
function hoverY(i: number, t: number) {
  return (
    0.076 * Math.sin(t * 1.6 - X(i) * 0.86 - Z(i) * 0.93) +
    0.031 * Math.sin(t * 2.15 + i * 2.4)
  );
}
const shadowMap = paint(128, (c) => {
  c.shadowColor = "#000";
  c.shadowBlur = 11;
  c.fillStyle = "#000";
  c.beginPath();
  c.roundRect(18, 18, 92, 92, 10);
  c.fill();
});
const radiance = paint(128, (c) => {
  c.shadowColor = "#fff";
  c.shadowBlur = 12;
  c.lineWidth = 6;
  c.strokeStyle = "#fff";
  c.beginPath();
  c.roundRect(22, 22, 84, 84, 8);
  c.stroke();
});
export function waveTime(i: number, round?: SnapshotResult) {
  const order = round?.report?.waves.findIndex((w) => w[0] === i) ?? -1;
  return order < 0 ? fallAt(i) : 2.64 + 1.22 * order;
}
type SnapshotResult = import("./model.ts").Result;
export const fallAt = (i: number) => 3.08 + (i % 4) * 0.068;
const outline = paint(256, (c) => {
  c.lineWidth = 6;
  c.shadowColor = "white";
  c.strokeStyle = "white";
  c.shadowBlur = 11;
  c.beginPath();
  c.roundRect(7, 7, 242, 242, 10);
  c.stroke();
  c.lineWidth = 2;
  c.beginPath();
  c.arc(128, 128, 86, 0, Math.PI * 2);
  c.stroke();
  c.translate(128, 128);
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    c.beginPath();
    c.moveTo(0, 78);
    c.lineTo(4, 86);
    c.lineTo(0, 101);
    c.lineTo(-4, 86);
    c.closePath();
    c.stroke();
  }
});
const fracture = paint(384, (c) => {
  const rand = random(439);
  c.translate(192, 192);
  c.shadowBlur = 16;
  c.shadowColor = "#ff2200";
  c.strokeStyle = "#fff4a5";
  function crack(
    x: number,
    y: number,
    ang: number,
    len: number,
    width: number,
  ) {
    c.lineWidth = width;
    for (let j = 0; j < len; j++) {
      const a = ang + (rand() - 0.5) * 1.42;
      c.beginPath();
      c.moveTo(x, y);
      x += Math.cos(a) * 16;
      y += Math.sin(a) * 16;
      c.lineTo(x, y);
      c.stroke();
      if (width > 3 && rand() < 0.24)
        crack(x, y, ang + (rand() > 0.5 ? 1 : -1), 6, 1.7);
    }
  }
  for (let i = 0; i < 8; i++) crack(0, 0, (i * Math.PI) / 4 + 0.45, 20, 4);
});
const dust = (() => {
  const g = new T.BufferGeometry(),
    rand = random(152);
  const positions = Array.from(
    { length: 120 },
    (_, i) => (rand() - 0.5) * (i % 3 === 1 ? 1.2 : 1.8),
  );
  return g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
})();
const sparksPerTile = 48;
const tint = new T.Color();
const neutral = "#e4e1f8";
export function Tile({
  i,
  data,
  atlas,
  levels,
}: {
  i: number;
  data: SceneProps;
  atlas: T.Texture;
  levels: Float32Array;
}) {
  const {
    snap,
    shot,
    hover,
    pick,
    legal,
    dest,
    target,
    radar,
    scanning,
    reduced,
  } = data;
  const x = X(i),
    z = Z(i),
    phase = i * 2.4;
  const last = snap.history.at(-1);
  const fresh = !!(data.revealing && last && active(last.spent, i));
  const intact = active(snap.s.intact, i);
  const restored = snap.s.phase === 3 && !data.revealing;
  const red = !!(fresh && last && active(last.red, i)),
    green = !!(fresh && last && active(last.green, i));
  const origin =
    Math.min(2, Math.floor(hover / 5)) * 5 + Math.min(3, hover % 5);
  const scan = !!(
    (radar && hover >= 0 && [0, 1, 5, 6].includes(i - origin)) ||
    (scanning && snap.scan && [0, 1, 5, 6].includes(i - snap.scan.origin))
  );
  const chosen = pick.includes(i) || dest === i || target === i;
  const backup = pick.indexOf(i) > 0;
  const show = legal.includes(i);
  const storm = snap.arcana?.storm;
  const finalRed = !!storm && storm.red === i;
  const flightFocus = legal.includes(hover) ? hover : dest;
  const attackPreview =
    storm &&
    snap.arcana?.step === 8 &&
    flightFocus >= 0 &&
    intact &&
    ((flightFocus % 5) - (i % 5)) ** 2 +
      (Math.floor(flightFocus / 5) - Math.floor(i / 5)) ** 2 <=
      4;
  const group = useRef<T.Group>(null!),
    face = useRef<T.MeshStandardMaterial>(null!),
    mark = useRef<T.MeshBasicMaterial>(null!),
    glow = useRef<T.MeshBasicMaterial>(null!),
    shadow = useRef<T.MeshBasicMaterial>(null!),
    aura = useRef<T.Mesh>(null!),
    band = useRef<T.MeshBasicMaterial>(null!),
    fractures = useRef<T.MeshBasicMaterial>(null!),
    pulse = useRef<T.Mesh>(null!),
    particles = useRef<T.Points>(null!);
  const path = useRef<T.Points>(null!);
  const trail = React.useMemo(
    () =>
      new T.BufferAttribute(new Float32Array(3 * sparksPerTile), 3).setUsage(
        T.DynamicDrawUsage,
      ),
    [],
  );
  const whisperAt = useRef(-1);
  const pressed = useRef(-1),
    height = useRef(0);
  const radius = Math.hypot(x, z);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime,
      elapsed = seconds(shot);
    const m = group.current;
    const opening = shot.act === "opening",
      flight = shot.act === "flight";
    const reveal = shot.act === "reveal" && fresh;
    const beat = reduced ? 2.8 : elapsed;
    const curse =
      finalRed && !data.revealing
        ? 1
        : reveal
          ? ease(
              (beat -
                (!red &&
                snap.guardians &&
                snap.s.phase === 3 &&
                data.previous?.s.phase === 2
                  ? 0.58
                  : 1.5) -
                radius * 0.084) /
                0.86,
            )
          : 0;
    const lastSafe = !!(
      reveal &&
      !red &&
      snap.guardians &&
      data.previous?.s.phase === 2 &&
      snap.s.phase === 3 &&
      !reduced
    );
    const fall = lastSafe
      ? limit((beat - 1.11) / 0.83)
      : red && reveal
        ? limit((beat - waveTime(i, last)) / 1.13)
        : 0;
    const depart = flight && elapsed < 2;
    const arrival = elapsed - (opening ? 2.59 : 3.25) - radius * 0.35;
    const moving = opening || flight;
    const travel = !moving
      ? 0
      : depart
        ? ease((elapsed - radius * 0.096) / 1.06)
        : 1 - ease(arrival / (opening ? 1.39 : 1.94));
    // Last round's safe choices lift away too, but only intact slabs return.
    const exists =
      intact ||
      restored ||
      (fresh && (shot.act === "reveal" || !red)) ||
      (depart && !!last && active(last.spent, i) && !active(last.red, i));
    const visible = exists && travel < 1 && fall < 1;
    m.visible = visible;
    // Trace the actual curved flight path in world space. Short streaks
    // disperse on the same trajectory as their slab, even at low frame rates.
    const ribbon = path.current;
    ribbon.visible = visible && travel > 0.005 && travel < 0.999;
    if (ribbon.visible) {
      for (let j = 0; j < sparksPerTile; j++) {
        const f = j / sparksPerTile;
        const lag = limit(travel + (depart ? -1 : 1) * f * 0.35);
        const r = lag * (2.5 + radius * 0.53),
          az = Math.atan2(z, x) + lag * (depart ? -0.82 : 0.82);
        const spread = 0.12 + f * 0.19;
        trail.setXYZ(
          j,
          r * Math.cos(az) + Math.cos(j * 17) * spread,
          (4.8 + Math.cos(phase)) * lag + Math.sin(phase + j * 9) * spread,
          r * Math.sin(az) + Math.sin(j * 3) * spread,
        );
      }
      trail.needsUpdate = true;
      (ribbon.material as T.PointsMaterial).opacity =
        0.89 * Math.sin(travel * Math.PI);
    }
    const stable = !data.revealing && !moving && !restored;
    const highlight =
      stable && (chosen || hover === i || scan || !!attackPreview || finalRed);
    if (!chosen) pressed.current = -1;
    else if (pressed.current < 0) pressed.current = t;
    const touch =
      chosen && !reduced ? limit((t - pressed.current - 0.22) / 0.59) : 0;
    const landing = moving && !depart ? limit((arrival - 1.22) / 0.74) : 0;
    const ripple =
      touch || landing || (reveal && !red ? limit((beat - 1.63) / 1.1) : 0);
    pulse.current.visible = visible && ripple > 0 && ripple < 1;
    if (pulse.current.visible) {
      pulse.current.scale.setScalar(0.12 + ripple * 0.69);
      (pulse.current.material as T.MeshBasicMaterial).opacity =
        (1 - ripple) * 0.96;
    }
    const sparks = lastSafe
      ? limit((beat - 1.08) / 1.16)
      : red && reveal
        ? limit((beat - waveTime(i, last) + 0.33) / 1.56)
        : landing;
    particles.current.visible = !reduced && sparks > 0 && sparks < 1;
    if (particles.current.visible) {
      particles.current.scale.setScalar(0.25 + 0.88 * sparks);
      particles.current.position.y =
        (red || lastSafe ? -0.72 : 0.58) * sparks ** 2 +
        0.25 * Math.sin(sparks * Math.PI);
      (particles.current.material as T.PointsMaterial).opacity = Math.sin(
        sparks * Math.PI,
      );
    }
    const light = highlight ? 1 : show && stable ? 0.57 : 0;
    const speed = reduced ? 1 : 1 - Math.exp(-dt * 13);
    height.current +=
      ((highlight ? (chosen ? 0.138 : 0.073) : 0) - height.current) * speed;
    const idle =
      reduced || snap.arcana?.step === 7
        ? 0
        : shot.act === "reveal"
          ? 1 - ease(elapsed * 2)
          : 1;
    const hoverHeight = 0.065 + hoverY(i, t) * idle;
    const whisper =
      !reduced &&
      stable &&
      snap.arcana?.spell === 2 &&
      snap.arcana.args[0] === i;
    if (!whisper) whisperAt.current = -1;
    else if (whisperAt.current < 0) whisperAt.current = t;
    const follow = t - whisperAt.current;
    const rise = whisper
      ? ease(follow / 0.66) * (1 - ease((follow - 1.91) / 0.71)) * 0.153
      : 0;
    const finalLift =
      red && reveal && snap.guardians && snap.s.phase === 3 && !reduced
        ? ease((beat - waveTime(i, last) + 1.28) / 0.73) *
          (1 - ease(fall)) *
          0.46
        : 0;
    const lift = hoverHeight + height.current + rise + finalLift;
    levels[i] = visible ? lift : 0;
    const energy = visible ? (1 - travel) * (1 - fall) : 0;
    // Shadows stay on the fixed foundation. The light beneath each slab
    // follows its underside, exposing the increasing gap as it rises.
    shadow.current.opacity = (0.92 - 0.66 * lift) * energy;
    glow.current.opacity = (0.47 + 0.62 * lift + 0.16 * light) * energy;
    aura.current.position.y = lift - 0.195;
    const ember =
      (red || finalRed) && curse > 0.1
        ? "#ff2720"
        : highlight && !backup
          ? "#ffbc50"
          : "#f264cd";
    glow.current.color.lerp(tint.set(ember), speed);
    band.current.color.lerp(
      tint.set(
        (red || finalRed) && curse > 0.1
          ? "#ff4022"
          : highlight && !backup
            ? "#ffe4a0"
            : "#ffa0de",
      ),
      speed,
    );
    band.current.opacity = (0.64 + 0.9 * lift) * energy;
    if (!visible) return;
    const reach = travel * (2.5 + radius * 0.53),
      a = Math.atan2(z, x) + travel * (depart ? -0.82 : 0.82);
    const tremble =
      red && !reduced && reveal ? 0.016 * curse * Math.sin(beat * 45) : 0;
    m.position.set(
      Math.cos(a) * reach + tremble,
      (4.8 + Math.cos(phase)) * travel +
        lift -
        0.83 * fall ** 2 -
        0.032 * Math.sin(landing * Math.PI * 2),
      Math.sin(a) * reach,
    );
    const rocking = idle * (1 - travel) * (chosen ? 0.006 : 0.021);
    m.rotation.set(
      travel * 0.76 + fall * 0.56 + rocking * Math.sin(phase + t * 1.45),
      travel * (i % 2 ? 1.72 : -1.72),
      tremble +
        fall * (i % 2 ? 0.88 : -0.88) +
        travel * Math.sin(phase) +
        rocking * Math.sin(phase + t * 1.24),
    );
    m.scale.setScalar((1 - 0.62 * travel) * (1 - 0.67 * fall ** 2));
    const c = face.current;
    c.color
      .set(neutral)
      .lerp(tint.set(red ? "#e02244" : green ? "#33edaa" : "#a4aec9"), curse);
    c.emissive.set(red ? "#fc0c16" : green ? "#2cf88b" : "#acbef8");
    const charge =
      moving && !depart
        ? limit((elapsed - (opening ? 4.3 : 5.92) - radius * 0.203) / 0.65)
        : 0;
    c.emissiveIntensity =
      curse * (red ? 0.26 : green ? 0.18 : 0.04) +
      0.23 * Math.sin(landing * Math.PI);
    if (stable && show && snap.s.phase === 1) {
      c.emissive.set("#48e5f4");
      c.emissiveIntensity = highlight ? 0.48 : 0.22;
    }
    if (charge > 0 && charge < 1) {
      c.emissive.set("#ffba63");
      c.emissiveIntensity += 0.35 * Math.sin(charge * Math.PI);
    }
    mark.current.color.lerp(
      tint.set(
        backup
          ? "#dbabff"
          : chosen
            ? "#ffc34b"
            : scan || show
              ? "#74fbff"
              : "#fff8d4",
      ),
      speed,
    );
    mark.current.opacity += ((curse || light) - mark.current.opacity) * speed;
    if (curse)
      mark.current.color.set(red ? "#ff633d" : green ? "#67ffc7" : "#d6dfef");
    if (fractures.current) fractures.current.opacity = curse;
  }, -1);
  return (
    <group position={[x, 0, z]}>
      <mesh rotation-x={-Math.PI / 2} position={[0.048, -0.473, 0.026]}>
        <planeGeometry args={[1.26, 1.26]} />
        <meshBasicMaterial
          ref={shadow}
          color="#09031a"
          transparent
          depthWrite={false}
          map={shadowMap}
        />
      </mesh>
      <mesh ref={aura} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.31, 1.31]} />
        <meshBasicMaterial
          ref={glow}
          transparent
          depthWrite={false}
          blending={T.AdditiveBlending}
          map={radiance}
        />
      </mesh>
      <group ref={group}>
        <group scale={[0.947, 1, 0.947]}>
          <mesh position-y={-0.089} geometry={slab}>
            <meshStandardMaterial
              color="#ddbbbc"
              roughness={0.68}
              map={atlas}
            />
          </mesh>
          <Binding band={band} />
          <mesh
            rotation={[-Math.PI / 2, 0, ((i % 4) * Math.PI) / 2]}
            geometry={faces[i % 2]}
          >
            <meshStandardMaterial
              ref={face}
              map={atlas}
              bumpMap={atlas}
              bumpScale={0.024}
              roughness={0.84}
            />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
            <planeGeometry args={[0.944, 0.944]} />
            <meshBasicMaterial
              ref={mark}
              transparent
              opacity={0}
              depthWrite={false}
              map={outline}
            />
          </mesh>
          {red && (
            <mesh
              rotation={[-Math.PI / 2, 0, ((i % 4) * Math.PI) / 2]}
              position-y={0.009}
            >
              <planeGeometry args={[0.912, 0.912]} />
              <meshBasicMaterial
                ref={fractures}
                transparent
                opacity={0}
                depthWrite={false}
                map={fracture}
              />
            </mesh>
          )}
          <mesh rotation-x={-Math.PI / 2} position-y={0.019} ref={pulse}>
            <ringGeometry args={[0.69, 0.712, 64]} />
            <meshBasicMaterial
              transparent
              depthWrite={false}
              color={backup ? "#dfb4ff" : "#ffe19a"}
            />
          </mesh>
        </group>
      </group>
      <points ref={path} frustumCulled={false}>
        <bufferGeometry>
          <primitive object={trail} attach="attributes-position" />
        </bufferGeometry>
        <pointsMaterial
          transparent
          map={halo}
          color={i % 3 ? "#ffbe77" : "#ff8ade"}
          depthWrite={false}
          size={6.4}
          blending={T.AdditiveBlending}
        />
      </points>
      <points ref={particles} geometry={dust}>
        <pointsMaterial
          transparent
          map={halo}
          color={red ? "#ff702e" : "#ffdf81"}
          depthWrite={false}
          size={6.1}
          blending={T.AdditiveBlending}
        />
      </points>
    </group>
  );
}

// One draw call for the motes that rise through the air below the stones.
export function LiftSparks({
  levels,
  intact,
}: {
  levels: Float32Array;
  intact: number;
}) {
  const { geometry, position, color } = React.useMemo(() => {
    const n = tiles.length * 5;
    const geometry = new T.BufferGeometry();
    const position = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(
      T.DynamicDrawUsage,
    );
    const color = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(
      T.DynamicDrawUsage,
    );
    geometry.setAttribute("position", position);
    geometry.setAttribute("color", color);
    return { geometry, position, color };
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    let k = 0;
    for (const i of tiles) {
      if (!active(intact, i)) continue;
      for (let j = 0; j < 5; j++) {
        const seed = 5 * i + j;
        const f = (t * (0.45 + 0.16 * Math.cos(seed)) + seed * 0.618) % 1;
        const a = 2.4 * seed + 0.14 * Math.sin(t + seed);
        const r =
          0.468 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
        const brightness = Math.sin(f * Math.PI) ** 2;
        position.setXYZ(
          k,
          X(i) + Math.cos(a) * r,
          -0.46 + f * (0.54 + levels[i]),
          Z(i) + Math.sin(a) * r,
        );
        color.setXYZ(
          k,
          brightness,
          brightness * 0.48,
          brightness * (seed % 3 ? 0.18 : 0.83),
        );
        k++;
      }
    }
    geometry.setDrawRange(0, k);
    position.needsUpdate = color.needsUpdate = true;
  });
  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        transparent
        map={halo}
        depthWrite={false}
        vertexColors
        size={5}
        blending={T.AdditiveBlending}
      />
    </points>
  );
}
