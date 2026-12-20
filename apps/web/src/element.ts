import * as T from "three";

// Small real-time accents at a fixed radius in portrait space. The attack
// animation and the resting portrait use the same six material identities.
export function elementalAccent(index: number, ghost: boolean, guide: boolean) {
  const group = new T.Group();
  const resources: (T.Material | T.BufferGeometry)[] = [];
  function mesh(g: T.BufferGeometry, m: T.Material) {
    resources.push(g, m);
    const item = new T.Mesh(g, m);
    group.add(item);
    item.renderOrder = 3;
    return item;
  }
  const lit = (color: number, glow: number) =>
    new T.MeshPhongMaterial({
      color,
      emissive: glow,
      flatShading: true,
      specular: 0xffffff,
      shininess: 14,
      transparent: true,
    });
  const light = (color: number) =>
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    });
  const at = (m: T.Object3D, a: number, r = 0.436) =>
    m.position.set(r * Math.cos(a), r * Math.sin(a), 0.33);
  const updates: ((t: number) => void)[] = [];
  if (guide) {
    const gem = mesh(new T.OctahedronGeometry(0.018), lit(0xffd692, 0xd78412));
    gem.position.set(0, 0.23, 0.01);
    updates.push((t) => {
      gem.rotation.set(0.32, t * 3, 0.06);
      gem.scale.set(0.62, 1.08 + 0.1 * Math.sin(t * 4), 0.85);
    });
  } else if (ghost) {
    const mist = light(0x8d9bfc),
      arc = mesh(new T.TorusGeometry(0.438, 0.009, 6, 40, 1.6), mist);
    arc.position.z = 0.34;
    updates.push((t) => {
      mist.opacity = 0.25 + 0.16 * Math.sin(t * 2);
      arc.rotation.z = t * 0.72;
    });
  } else if (index === 0) {
    const disk = mesh(
      new T.SphereGeometry(0.053, 18, 14),
      new T.MeshBasicMaterial({ color: 0x0b051e }),
    );
    disk.position.set(-0.27, -0.257, 0.32);
    const orbit = mesh(
      new T.TorusGeometry(0.071, 0.007, 8, 42),
      light(0x9788ff),
    );
    orbit.position.copy(disk.position);
    updates.push((t) => {
      orbit.rotation.set(
        1.15 + 0.15 * Math.sin(3 * t),
        0.54 * Math.cos(t * 2),
        t * 2,
      );
      disk.scale.setScalar(0.96 + 0.08 * Math.sin(3 * t));
    });
  } else if (index === 1) {
    const line = new T.BufferGeometry();
    const pos = new T.BufferAttribute(new Float32Array(21 * 3), 3);
    line.setAttribute("position", pos);
    const electric = new T.LineBasicMaterial({
      color: 0xffecad,
      transparent: true,
      blending: T.AdditiveBlending,
    });
    const bolt = new T.Line(line, electric);
    bolt.frustumCulled = false;
    bolt.renderOrder = 3;
    group.add(bolt);
    resources.push(electric, line);
    updates.push((t) => {
      const beat = t % 3.3;
      electric.opacity =
        beat < 0.14 ? 0.85 : beat > 0.21 && beat < 0.41 ? 0.66 : 0.09;
      for (let i = 0; i < 21; i++) {
        const a = 1.8 + i * 0.058,
          r = 0.423 + Math.sin(i * 72 + Math.floor(t * 10)) * 0.031;
        pos.setXYZ(i, r * Math.cos(a), r * Math.sin(a), 0.3);
      }
      pos.needsUpdate = true;
    });
  } else if (index === 2) {
    for (let k = 0; k < 5; k++) {
      const bead = mesh(
        new T.SphereGeometry(0.025, 10, 8),
        lit(0x72e3f8, 0x125a73),
      );
      updates.push((t) => {
        const f = (t * 0.43 + k * 0.21) % 1;
        at(bead, 5.23 + f * 1.14, 0.417 - 0.04 * Math.sin(f * 6));
        bead.scale.setScalar(Math.sin(Math.PI * f) * 0.93);
        bead.rotation.y = t;
      });
    }
  } else if (index === 3 || index === 4) {
    for (let k = 0; k < 3; k++) {
      const frost = index === 3;
      const gem = mesh(
        new T.OctahedronGeometry(0.036),
        frost ? lit(0xc9f0ff, 0x2f609b) : lit(0xffcf42, 0x9f450c),
      );
      updates.push((t) => {
        const f = t * 1.79 + k * 2.1;
        at(gem, 3.38 + k * 0.28, 0.405 + 0.017 * Math.sin(f));
        gem.rotation.set(0.23 * Math.sin(f), f * 0.81, 0.31 - k * 0.25);
        gem.scale.set(0.54, (frost ? 1.63 : 1.03) + 0.29 * Math.sin(f), 0.58);
      });
    }
  } else {
    for (let k = 0; k < 6; k++) {
      const material = light(k % 2 ? 0xff9243 : 0xff561c);
      const flame = mesh(new T.ConeGeometry(0.024, 0.145, 6), material);
      updates.push((t) => {
        const f = (t * 0.95 + k * 0.21) % 1;
        at(flame, 5.46 + f * 0.79, 0.432 - 0.032 * Math.sin(f * 10));
        flame.rotation.z = -0.43 + 0.4 * Math.cos(13 * f);
        flame.scale.setScalar(0.64 + 0.38 * Math.sin(f * 12));
        material.opacity = Math.sin(f * Math.PI) * 0.69;
      });
    }
  }
  return {
    group,
    update: (t: number) => updates.forEach((fn) => fn(t)),
    dispose: () => resources.forEach((r) => r.dispose()),
  };
}
