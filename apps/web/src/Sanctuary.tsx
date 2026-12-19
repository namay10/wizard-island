import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { random, lantern } from "./sculpt.ts";

function surface(g: T.BufferGeometry, quadrant: number) {
  const uvs = g.getAttribute("uv");
  for (let i = 0; i < uvs.count; i++) {
    uvs.setXY(
      i,
      (quadrant % 2) * 0.5 + 0.008 + uvs.getX(i) * 0.484,
      quadrant < 2 ? 0.508 + uvs.getY(i) * 0.484 : 0.008 + uvs.getY(i) * 0.484,
    );
  }
  return g;
}
export const faces = [0, 1].map((n) =>
  surface(new T.PlaneGeometry(0.897, 0.897), n),
);
export const slab = surface(
  new RoundedBoxGeometry(0.946, 0.166, 0.946, 2, 0.035),
  2,
);
const brass = new RoundedBoxGeometry(0.952, 0.018, 0.952, 1, 0.005);
const seam = new RoundedBoxGeometry(0.951, 0.024, 0.951, 1, 0.009);
export function Binding({
  band,
}: {
  band: React.RefObject<T.MeshBasicMaterial>;
}) {
  return (
    <>
      <mesh geometry={brass} position-y={-0.089}>
        <meshStandardMaterial
          color="#cd9151"
          metalness={0.32}
          roughness={0.48}
        />
      </mesh>
      <mesh geometry={seam} position-y={-0.131}>
        <meshBasicMaterial
          ref={band}
          transparent
          depthWrite={false}
          color="#ffa0de"
        />
      </mesh>
    </>
  );
}
function masonry() {
  const rand = random(3985);
  const parts: T.BufferGeometry[] = [];
  // All four edges use the same local axes. Vary the break lines,
  // taper, weathering and height of each column independently.
  for (let side = 0; side < 4; side++) {
    const width = side % 2 ? 4 : 5,
      depth = side % 2 ? 2.5 : 2;
    const edge = (
      g: T.BufferGeometry,
      x: number,
      y: number,
      z: number,
      q: number,
    ) => {
      g.translate(x, y, depth + z).rotateY((side * Math.PI) / 2);
      parts.push(surface(g, q));
    };
    for (let j = 0; j < width * 2 + 1; j++) {
      const x = (j - width) * 0.5;
      edge(
        new RoundedBoxGeometry(0.496, 0.192, 0.268, 2, 0.022),
        x,
        -0.306 + rand() * 0.019,
        0.105,
        3,
      );
      for (let k = 0; k < 3; k++) {
        const h =
          0.38 + rand() * 0.54 + 0.52 * (1 - Math.abs(x) / (width * 0.5));
        const g = new RoundedBoxGeometry(
          0.19 + rand() * 0.12,
          h,
          0.25 + rand() * 0.14,
          1,
          0.038,
        );
        const p = g.getAttribute("position");
        for (let v = 0; v < p.count; v++) {
          const y = p.getY(v),
            t = 0.5 - y / h;
          p.setXYZ(
            v,
            p.getX(v) * (1 - 0.37 * t) + Math.sin(y * 23 + x) * 0.015,
            y,
            p.getZ(v) - 0.18 * t,
          );
        }
        g.computeVertexNormals();
        edge(g, x + (k - 1) * 0.156, -0.36 - h / 2, 0.077 + rand() * 0.058, 2);
      }
    }
    for (let j = 0; j < width * 12; j++) {
      const x = (rand() - 0.5) * width;
      const stone = new RoundedBoxGeometry(
        0.045 + rand() * 0.093,
        0.029 + rand() * 0.082,
        0.082 + rand() * 0.086,
        1,
        0.021,
      );
      edge(stone.rotateY(rand() * 3), x, -0.212, 0.214 + rand() * 0.055, 3);
    }
  }
  return mergeGeometries(parts);
}
export function paint(
  size: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
const glow = paint(128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.17, "#fffb");
  g.addColorStop(0.51, "#fff3");
  g.addColorStop(1, "#fff0");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
export const halo = glow;
export function Halo({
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
const dial = paint(1024, (c) => {
  c.translate(512, 512);
  c.strokeStyle = "#f4b177";
  c.shadowBlur = 14;
  c.shadowColor = "#f364cb";
  for (const r of [92, 117, 343, 349, 413, 436, 442, 490]) {
    c.beginPath();
    c.lineWidth = r === 436 ? 5 : 2;
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
  for (let i = 0; i < 120; i++) {
    c.rotate(Math.PI / 60);
    c.beginPath();
    c.moveTo(0, 418);
    c.lineTo(0, i % 5 === 0 ? 442 : 429);
    c.stroke();
    if (i % 10 !== 0) continue;
    c.beginPath();
    c.moveTo(-148, 190);
    c.lineTo(0, 409);
    c.lineTo(148, 190);
    c.stroke();
    c.beginPath();
    c.moveTo(0, 450);
    c.lineTo(10, 472);
    c.lineTo(0, 497);
    c.lineTo(-10, 472);
    c.closePath();
    c.stroke();
  }
});
function leaves() {
  const rand = random(386);
  const g = new T.ShapeGeometry(
    new T.Shape(
      [
        [0, -1],
        [0.15, -0.12],
        [0.68, -0.36],
        [0.45, 0],
        [1, 0.48],
        [0.26, 0.3],
        [0, 1.1],
        [-0.22, 0.28],
        [-0.94, 0.54],
        [-0.46, -0.03],
        [-0.69, -0.38],
        [-0.1, -0.17],
      ].map(([x, y]) => new T.Vector2(x, y)),
    ),
  );
  const clusters: T.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const width = k % 2 ? 4 : 5,
      depth = k % 2 ? 2.5 : 2;
    for (let j = 0; j < 32; j++) {
      const a = (rand() - 0.5) * width,
        b = rand() * 0.125;
      const count = j % 4 === 0 ? 11 : 3;
      for (let n = 0; n < count; n++) {
        const size = 0.022 + rand() * 0.06;
        const leaf = g
          .clone()
          .scale(size, size, 1)
          .rotateZ(rand() * 6.28)
          .rotateX(-Math.PI / 2 + rand() * 0.8 + (n > 2 ? 0.9 : 0))
          .translate(
            a + Math.sin(n * 2.6) * 0.044,
            -0.155 + rand() * 0.06 - (n > 2 ? 0.061 * n : 0),
            depth + 0.14 + b + (n > 2 ? 0.098 : 0),
          )
          .rotateY((k * Math.PI) / 2);
        const c = new T.Color(
          [0x557032, 0x7d8c45, 0x394822, 0x80421b, 0xb7322a][
            Math.floor(rand() * (n > 2 ? 3 : 5))
          ],
        );
        const colors = new Float32Array(leaf.attributes.position.count * 3);
        for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
        leaf.setAttribute("color", new T.BufferAttribute(colors, 3));
        clusters.push(leaf);
      }
    }
  }
  return { edge: mergeGeometries(clusters), leaf: g };
}
function Foliage({ still }: { still: boolean }) {
  const { edge, leaf } = useMemo(leaves, []);
  const flurry = useRef<T.InstancedMesh>(null!);
  const obj = useMemo(() => new T.Object3D(), []);
  useFrame(({ clock }) => {
    if (still) return;
    const t = clock.elapsedTime;
    for (let j = 0; j < 38; j++) {
      const phase = j * 2.4,
        wind = t * 0.62 + phase;
      const x =
        (j % 2 ? 1 : -1) * (4.2 + 2 * Math.sin(phase) + Math.sin(wind) * 0.59);
      const y = 5 - ((t * (0.4 + (j % 3) * 0.056) + j * 2.1) % 10);
      const size =
        (0.026 + 0.026 * Math.cos(j * 1.96)) * Math.min(1, 5 - Math.abs(y));
      obj.position.set(
        0.731 * x + 0.682 * y,
        0.02 + 0.42 * Math.sin(phase),
        -0.682 * x + 0.731 * y,
      );
      obj.scale.setScalar(size);
      obj.rotation.set(wind * 0.54, Math.sin(wind), wind);
      obj.updateMatrix();
      flurry.current.setMatrixAt(j, obj.matrix);
    }
    flurry.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <mesh geometry={edge}>
        <meshStandardMaterial side={T.DoubleSide} vertexColors />
      </mesh>
      {!still && (
        <instancedMesh
          ref={flurry}
          args={[leaf, undefined, 38]}
          frustumCulled={false}
        >
          <meshStandardMaterial color="#c33231" side={T.DoubleSide} />
        </instancedMesh>
      )}
    </>
  );
}
function Lantern({
  x,
  z,
  still,
  index,
}: {
  x: number;
  z: number;
  still: boolean;
  index: number;
}) {
  const geo = useMemo(lantern, []);
  const light = useRef<T.Group>(null!);
  useFrame(({ clock }) => {
    const f = clock.elapsedTime + index;
    light.current.scale.setScalar(
      still ? 1 : 1 + 0.07 * Math.sin(f * 4) + 0.035 * Math.cos(f * 11),
    );
  });
  return (
    <group position={[x, -0.196, z]} rotation={[-0.29, 0.75, 0, "YXZ"]}>
      <mesh geometry={geo}>
        <meshStandardMaterial vertexColors metalness={0.34} roughness={0.54} />
      </mesh>
      <mesh position-y={0.207}>
        <cylinderGeometry args={[0.086, 0.067, 0.194, 6]} />
        <meshBasicMaterial color="#ffdc84" />
      </mesh>
      <group ref={light} position-y={0.21}>
        <Halo size={0.76} color="#ff7b22" />
        <mesh rotation-x={-Math.PI / 2} position-y={-0.19}>
          <planeGeometry args={[1.27, 1.27]} />
          <meshBasicMaterial
            transparent
            opacity={0.78}
            depthWrite={false}
            map={glow}
            color="#ffa23e"
            blending={T.AdditiveBlending}
          />
        </mesh>
      </group>
    </group>
  );
}
export function Sanctuary({
  atlas,
  clouds,
  still,
}: {
  atlas: T.Texture;
  clouds: T.Texture;
  still: boolean;
}) {
  const edge = useMemo(masonry, []);
  const circle = useRef<T.Mesh>(null!);
  useFrame(({ clock }) => {
    if (!still) circle.current.rotation.z = clock.elapsedTime * 0.028;
  });
  return (
    <group position-y={-0.106}>
      <Foliage still={still} />
      <mesh geometry={edge}>
        <meshStandardMaterial
          map={atlas}
          bumpMap={atlas}
          bumpScale={0.075}
          roughness={0.9}
          color="#d0bbce"
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.42}>
        <planeGeometry args={[5.08, 4.1]} />
        <meshBasicMaterial color="#80588e" map={clouds} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.38} ref={circle}>
        <planeGeometry args={[3.95, 3.95]} />
        <meshBasicMaterial
          transparent
          opacity={0.45}
          depthWrite={false}
          blending={T.AdditiveBlending}
          map={dial}
        />
      </mesh>
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <Lantern
            key={x + "," + z}
            x={x * 2.57}
            z={z * 2.09}
            still={still}
            index={x + 2 * z}
          />
        )),
      )}
    </group>
  );
}
