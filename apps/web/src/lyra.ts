import * as T from "three";

// One quadrant of the expression atlas is a 627 x 627 orthographic view.
// Author the sculpt in that coordinate system, with positive Z towards us.
// Sections run from hairline to chin, shoulder to hem, etc. Each specifies
// height, left and right contours, depth of the axis and front/back radius.
type Section = [number, number, number, number, number];
type Relief = (x: number, y: number) => number;
const side = 627;
const tau = Math.PI * 2;
const local = (x: number, y: number, z: number) =>
  new T.Vector3(x - side / 2, side / 2 - y, z);
const bell = (x: number, y: number) => Math.exp(-x * x - y * y);

// Closed rings continue around the back of each part. The detailed texture
// projection and the viewing limits are for the front of the guide bust.
function volume(
  sections: Section[],
  pose: number,
  origin: T.Vector3,
  detail?: Relief,
  segments = 32,
) {
  const xyz: number[] = [],
    uv: number[] = [],
    triangles: number[] = [];
  const rows = (sections.length - 1) * (detail ? 6 : 3);
  const cellX = pose % 2,
    cellY = Math.floor(pose / 2);
  function vertex(x: number, y: number, z: number) {
    const v = local(x, y, z).sub(origin);
    xyz.push(v.x, v.y, v.z);
    uv.push(
      (cellX + T.MathUtils.clamp(x, 3, side - 3) / side) / 2,
      1 - (cellY + T.MathUtils.clamp(y, 3, side - 3) / side) / 2,
    );
  }
  for (let r = 0; r <= rows; r++) {
    const u = (r / rows) * (sections.length - 1);
    const i = Math.min(Math.floor(u), sections.length - 2),
      f = u - i;
    // Smooth the profile through each cross section using Catmull-Rom.
    const [y, left, right, mid, depth] = sections[i].map((_, j) => {
      const a = sections[Math.max(i - 1, 0)][j],
        b = sections[i][j],
        c = sections[i + 1][j],
        d = sections[Math.min(i + 2, sections.length - 1)][j];
      return (
        b +
        0.5 *
          f *
          (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
      );
    });
    for (let s = 0; s < segments; s++) {
      const theta = (tau * s) / segments,
        front = Math.cos(theta);
      const x =
        (left + right) / 2 +
        Math.max(0.5, (right - left) / 2) * Math.sin(theta);
      const z =
        mid + depth * front + (detail && front > 0 ? detail(x, y) * front : 0);
      vertex(x, y, z);
      if (r < rows) {
        const k = r * segments + s,
          next = r * segments + ((s + 1) % segments);
        triangles.push(
          k,
          k + segments,
          next,
          next,
          k + segments,
          next + segments,
        );
      }
    }
  }
  for (const end of [0, rows]) {
    const [y, left, right, mid] = sections[end ? sections.length - 1 : 0];
    const center = xyz.length / 3;
    vertex((left + right) / 2, y, mid);
    for (let i = 0; i < segments; i++) {
      const a = end * segments + i,
        b = end * segments + ((i + 1) % segments);
      if (end) triangles.push(center, b, a);
      else triangles.push(center, a, b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(triangles);
  g.computeVertexNormals();
  return g;
}

// Align the orbital ridge, bridge and cheekbones with each performance.
// Left eye, right eye, nose tip, mouth centre and jaw height.
const features = [
  [289, 212, 359, 189, 343, 246, 347, 270, 314],
  [294, 196, 363, 172, 346, 215, 351, 247, 304],
  [292, 208, 359, 186, 343, 239, 350, 272, 315],
  [291, 215, 360, 193, 343, 247, 348, 273, 317],
];

function planes(pose: number): Relief {
  const [lx, ly, rx, ry, nx, ny, mx, my] = features[pose];
  const tilt = (ry - ly) / (rx - lx);
  return (x, y) => {
    const h = y - ly - tilt * (x - lx);
    const eyes = bell((x - lx) / 18, h / 10) + bell((x - rx) / 18, h / 10);
    const cheeks =
      bell((x - lx + 7) / 25, (h - 28) / 24) +
      bell((x - rx - 10) / 23, (h - 27) / 24);
    const nose = bell((x - nx) / 13, (y - ny) / 11);
    const bridge = bell((x - nx - (y - ny) * 0.34) / 10, (y - ny + 17) / 24);
    const lips = bell((x - mx) / 26, (y - my - tilt * (x - mx)) / 10);
    return (
      9 * cheeks -
      7 * eyes +
      18 * nose +
      13 * bridge +
      (pose === 1 ? -6 : 5) * lips
    );
  };
}

type Joint = { group: T.Group; origin: T.Vector3 };
function joint(
  parent: Joint,
  name: string,
  x: number,
  y: number,
  z: number,
): Joint {
  const origin = local(x, y, z);
  const group = new T.Group();
  group.name = name;
  group.position.copy(origin).sub(parent.origin);
  parent.group.add(group);
  return { group, origin };
}

// Lower jaw hinge just below the ear. The upper lip and cheekbones stay
// fixed, with a soft transition through the corners of the mouth.
function rigJaw(face: T.Mesh, origin: T.Vector3, pose: number) {
  const [lx, ly, rx, ry, , , mx, my] = features[pose];
  const hinge = local(278, 245, 35).sub(origin);
  const g = face.geometry;
  const base = g.getAttribute("position");
  const delta = new T.BufferAttribute(new Float32Array(base.count * 3), 3);
  const p = new T.Vector3(),
    shifted = new T.Vector3();
  const axis = new T.Vector3(1, (ly - ry) / (rx - lx), -0.24).normalize();
  for (let i = 0; i < base.count; i++) {
    p.fromBufferAttribute(base, i);
    const x = p.x + origin.x + side / 2 - mx;
    const y = side / 2 - p.y - origin.y - my - (x * (ry - ly)) / (rx - lx);
    const weight =
      T.MathUtils.smoothstep(y, -3, 7) *
      T.MathUtils.smoothstep(p.z + origin.z, 28, 96) *
      (1 - T.MathUtils.smoothstep(Math.abs(x), 12, 74));
    shifted
      .copy(p)
      .sub(hinge)
      .applyAxisAngle(axis, 0.059 * weight)
      .add(hinge)
      .sub(p);
    delta.setXYZ(i, shifted.x, shifted.y, shifted.z);
  }
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [delta];
  face.updateMorphTargets();
}

// Time, emphasis and length of the vowel beats for each of Lyra's lines.
const vowels = [
  [0.31, 0.82, 0.12],
  [0.55, 0.48, 0.084],
  [0.85, 0.95, 0.15],
  [1.28, 0.39, 0.075],
  [1.54, 0.98, 0.135],
  [1.8, 0.4, 0.095],
  [2.3, 0.89, 0.125],
  [2.62, 0.68, 0.11],
  [2.85, 0.38, 0.09],
  [3.1, 0.59, 0.08],
  [3.36, 0.72, 0.12],
  [3.58, 0.4, 0.07],
  [3.74, 0.28, 0.064],
  [4.02, 0.97, 0.15],
  [4.62, 0.85, 0.11],
  [4.86, 0.5, 0.088],
  [5.13, 0.97, 0.14],
  [5.63, 0.66, 0.115],
  [5.91, 0.47, 0.1],
  [6.26, 0.91, 0.17],
];
function jawMotion(t: number) {
  return vowels.reduce(
    (amount, [at, weight, width]) =>
      amount + weight * Math.exp(-(((t - at) / width) ** 2)),
    0,
  );
}

export const castTime = 5.08;

export function createLyra(atlas: T.Texture, pose: number, closeUp = false) {
  const model = new T.Group();
  model.name = "Lyra";
  const root = { group: new T.Group(), origin: new T.Vector3() };
  root.group.name = "Bust";
  root.group.scale.setScalar(1 / side);
  model.add(root.group);
  const chest = joint(root, "Spine", 318, 587, 0);
  const head = joint(chest, "Neck", 299, 290, 8);
  const hair = joint(head, "Chignon", 222, 136, -38);
  const ear = joint(head, "Ear", 235, 246, 34);
  const cape = joint(chest, "Mantle", 238, 373, 37);
  const sleeve = joint(chest, "Sleeve", 245, 437, 42);
  const arm = joint(chest, "Forearm", 525, 599, 106);
  const hand = joint(arm, "Wrist", 531, 424, 129);
  const digit = joint(hand, "Index", 515, 327, 135);
  const fabric = new T.MeshStandardMaterial({
    map: atlas,
    transparent: true,
    alphaTest: 0.055,
    roughness: 0.86,
    metalness: 0,
    emissiveMap: atlas,
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    color: 0xf0f0f0,
  });
  fabric.name = "Lyra / rose twilight";
  function part(
    parent: Joint,
    name: string,
    rings: Section[],
    detail?: Relief,
    n?: number,
  ) {
    const g = volume(rings, pose, parent.origin, detail, n);
    const mesh = new T.Mesh(g, fabric);
    mesh.name = name;
    parent.group.add(mesh);
    return mesh;
  }

  // The neck sits behind the jaw, between two separate shoulder volumes.
  part(
    chest,
    "Bodice",
    [
      [269, 253, 354, -27, 25],
      [315, 216, closeUp ? 361 : 372, -26, 66],
      [354, 190, 380, -16, 85],
      [377, 157, 447, -4, 92],
      // In the close-up the arm swings clear of the bodice. Keep the
      // forearm's portion of the atlas exclusively on its own moving mesh.
      [412, 136, closeUp ? 467 : 495, 8, 111],
      [480, 110, closeUp ? 487 : 555, 13, 128],
      [535, 88, closeUp ? 483 : 593, 4, 135],
      [583, 70, closeUp ? 483 : 606, -9, 129],
      [625, 45, closeUp ? 481 : 611, -15, 126],
    ],
    (x, y) =>
      9 * bell((x - 369) / 65, (y - 402) / 40) -
      9 * bell((x - 425) / 22, (y - 522) / 75),
    48,
  );
  part(chest, "Shoulder", [
    [296, 238, 282, 78, 14],
    [310, 222, 308, 87, 36],
    [340, 201, 329, 87, 57],
    [382, 180, 325, 92, 65],
    [445, 155, 300, 84, 66],
    [508, 163, 265, 62, 33],
  ]);
  part(
    cape,
    "Open velvet cloak",
    [
      [362, 198, 231, 130, 7],
      [373, 167, 268, 133, 25],
      [400, 142, 311, 146, 26],
      [410, 138, 319, 147, 21],
      [427, 128, 244, 138, 22],
      [465, 104, 184, 125, 31],
      [530, 68, 141, 98, 35],
      [621, 29, 102, 94, 26],
    ],
    (x, y) => 6 * Math.sin((x + y * 0.39) * 0.092),
    32,
  );
  part(
    sleeve,
    "Petal sleeve",
    [
      [438, 217, 277, 151, 10],
      [458, 172, 305, 143, 30],
      [491, 149, 302, 142, 42],
      [547, 111, 280, 137, 50],
      [621, 67, 258, 134, 52],
    ],
    (x, y) => 5 * Math.sin((x + 0.44 * y) * 0.122),
    32,
  );
  part(
    head,
    "Hair and nape",
    [
      [30, 186, 300, -58, 45],
      [67, 120, 386, -46, 93],
      [127, 98, 434, -35, 115],
      [180, 103, 446, -34, 116],
      [218, 116, 423, -36, 106],
      [273, 126, 375, -39, 82],
      [311, 138, 292, -44, 56],
      [370, 160, 206, -52, 16],
    ],
    (x, y) => 6 * Math.sin(x * 0.067 + y * 0.055),
    40,
  );
  part(hair, "Pinned curls", [
    [1, 183, 299, -57, 17],
    [20, 133, 342, -42, 67],
    [55, 113, 359, -35, 98],
    [92, 100, 335, -38, 112],
    [140, 111, 253, -47, 109],
    [186, 135, 200, -51, 54],
  ]);
  const chin = features[pose][8];
  const face = part(
    head,
    "Face",
    [
      [86, 280, 339, 15, 14],
      [114, 240, 365, 21, 61],
      [144, 219, 385, 30, 83],
      [179, 215, 403, 36, 94],
      [208, 220, 411, 40, 97],
      [236, 232, 406, 44, 94],
      [258, 250, 399, 47, 84],
      [chin - 28, 279, 390, 55, 68],
      [chin - 9, 307, 378, 60, 51],
      [chin, 338, 366, 60, 22],
      [chin + 2, 348, 358, 59, 5],
    ],
    planes(pose),
    closeUp ? 144 : 88,
  );
  if (closeUp) rigJaw(face, head.origin, pose);
  part(ear, "Pointed ear", [
    [207, 169, 179, 66, 2],
    [213, 177, 212, 64, 10],
    [223, 188, 247, 63, 18],
    [242, 207, 254, 65, 20],
    [259, 232, 250, 62, 11],
    [264, 238, 245, 62, 4],
  ]);
  part(head, "Temple ringlet", [
    [133, 390, 435, -8, 18],
    [196, 393, 450, -9, 28],
    [236, 391, 448, -10, 24],
    [266, 389, 432, -11, 17],
    [304, 391, 445, -10, 18],
    [359, 387, 422, -8, 7],
    [376, 393, 403, -12, 4],
  ]);
  const forearm = part(arm, "Raised forearm", [
    [397, 508, closeUp ? 539 : 552, 111, 15],
    [430, 507, closeUp ? 554 : 565, 111, 25],
    [480, closeUp ? 508 : 496, closeUp ? 558 : 563, 115, 31],
    [538, closeUp ? 504 : 489, 563, 118, 39],
    [619, closeUp ? 517 : 512, 566, 116, 34],
  ]);
  if (closeUp) {
    // In the atlas the resting wrist touches the embroidered cloak.
    // Sample the inside of the arm all the way around its moving contour.
    const uv = forearm.geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i) * 2 * side - (pose % 2) * side;
      const inside = T.MathUtils.mapLinear(u, 496, 566, 517, 552);
      uv.setX(i, ((pose % 2) + inside / side) / 2);
    }
  }
  part(hand, "Palm", [
    [309, closeUp ? 484 : 497, 518, 116, 8],
    [329, closeUp ? 471 : 464, 545, 124, 24],
    [353, 464, 561, 128, 33],
    [386, 478, 561, 127, 32],
    [414, 493, 561, 117, 25],
    [440, 516, 553, 112, 14],
  ]);
  part(
    digit,
    "Index finger",
    [
      [267, 466, 474, 135, 3],
      [278, 466, 490, 135, 9],
      [302, 477, 517, 133, 11],
      [328, 501, 541, 131, 12],
      [345, 517, 543, 128, 10],
    ],
    undefined,
    20,
  );
  for (let i = 0; i < 3; i++) {
    const x = 489 + i * 8,
      y = 323 + i * 15;
    part(
      hand,
      "Curled finger " + (i + 1),
      [
        [y - 7, x + 11, x + 21, 149, 4],
        [y, x - 2, x + 37, 151, 10],
        [y + 12, x - 14, x + 41, 152, 11],
        [y + 23, x - 19, x + 11, 148, 9],
        [y + 33, x - 12, x - 2, 142, 4],
      ],
      undefined,
      18,
    );
  }
  const magic = conjure(digit, ear, hair);
  const blink =
    pose === 0 || pose === 2 ? eyelids(head, pose, atlas) : undefined;
  const start = performance.now() / 1000;
  let yaw = 0,
    focus = 0,
    previous = start;
  function advance(t: number, over: boolean, gaze: number) {
    const dt = Math.max(0, Math.min(0.1, t - previous));
    previous = t;
    const age = Math.max(0, t - start);
    focus += ((over ? 1 : 0) - focus) * (1 - Math.exp(-dt * 8));
    yaw += (gaze - yaw) * (1 - Math.exp(-dt * 4));
    const breath = Math.sin(t * 1.77);
    const beat = Math.sin(Math.PI * Math.min(age / 0.83, 1));
    chest.group.rotation.x = 0.012 * breath;
    chest.group.position.y = side / 2 - 587 + 2.1 * breath;
    head.group.rotation.set(
      0.014 * Math.sin(t * 1.6) -
        0.024 * focus +
        beat * [0, 0.053, -0.029, 0.022][pose],
      0.082 * yaw - 0.05 * focus + 0.014 * Math.sin(t * 1.37),
      0.012 * Math.sin(t * 1.18) +
        0.028 * focus +
        beat * [0, 0.036, -0.026, 0.045][pose],
    );
    hair.group.rotation.z = 0.018 * Math.sin(t * 1.73 - 0.44) - 0.022 * focus;
    cape.group.rotation.z = 0.013 * Math.sin(t * 1.77 - 0.56);
    sleeve.group.rotation.z = -0.011 * Math.sin(t * 1.77 - 0.24);
    arm.group.rotation.z = 0.014 * Math.sin(t * 1.51) - 0.015 * focus;
    hand.group.rotation.z =
      0.038 * Math.sin(t * 1.51 - 0.55) - 0.03 * focus - 0.035 * beat;
    digit.group.rotation.z = 0.022 * Math.sin(t * 2.1 - 0.21) - 0.018 * focus;
    blink?.advance(age);
    magic.animate(t, focus);
    return !!atlas.image;
  }
  // A deterministic performance for the prologue. Sample the same pose at
  // the handoff frame even if the browser dropped frames before the cast.
  function perform(t: number) {
    const ease = (from: number, to: number) =>
      T.MathUtils.smoothstep(t, from, to);
    const turn = ease(0.25, 1.55);
    const flinch = ease(1.8, 2.38) - ease(2.38, 3.47);
    const cast = ease(4.45, 5.22);
    const reach = ease(3.2, 4.35) - cast;
    const follow = ease(5.3, 6.8);
    const sway = Math.sin(t * 1.9);
    chest.group.position.y = side / 2 - 587 + 4 * sway + 7 * reach;
    chest.group.rotation.set(
      0.019 * sway,
      0.029 * (1 - turn),
      0.022 * (turn - cast),
    );
    head.group.rotation.set(
      -0.045 + 0.061 * turn + 0.063 * flinch - 0.054 * cast + 0.019 * sway,
      0.073 - 0.139 * turn + 0.093 * reach + 0.08 * cast,
      -0.073 + 0.128 * turn - 0.055 * flinch - 0.086 * cast + 0.026 * sway,
    );
    hair.group.rotation.z = 0.034 * Math.sin(t * 2.1 - 0.4) - 0.04 * reach;
    cape.group.rotation.z = -0.034 * Math.sin(t * 1.9 - 0.64) + 0.034 * cast;
    sleeve.group.rotation.z = -0.02 * Math.sin(t * 1.9 - 0.25);
    arm.group.rotation.z =
      -0.17 + 0.13 * turn + 0.06 * reach - 0.27 * cast + 0.12 * follow;
    hand.group.rotation.z =
      -0.09 + 0.15 * turn - 0.055 * flinch + 0.1 * reach - 0.31 * cast;
    digit.group.rotation.z = 0.05 * sway - 0.05 * cast;
    blink?.advance(t + (t < 3 ? 1.14 : 2.94));
    if (face.morphTargetInfluences)
      face.morphTargetInfluences[0] = jawMotion(t);
    magic.animate(t, reach);
    magic.star.visible = t < castTime;
    return magic.star;
  }
  return {
    model,
    advance,
    perform,
    dispose() {
      const geometry = new Set<T.BufferGeometry>();
      model.traverse((o) => {
        if (o instanceof T.Mesh) geometry.add(o.geometry);
      });
      for (const g of geometry) g.dispose();
      blink?.dispose();
      fabric.dispose();
      magic.dispose();
    },
  };
}

// Four-point gold star, filaments and tiny embers orbit a point just above
// her fingertip. Their transforms inherit the finger, wrist and elbow.
function conjure(digit: Joint, ear: Joint, hair: Joint) {
  const star = joint(digit, "Starlight", 465, 229, 155).group;
  const core = new T.MeshBasicMaterial({ color: 0xfffbe2 });
  const gold = new T.MeshStandardMaterial({
    color: 0xffc867,
    roughness: 0.2,
    metalness: 0.34,
    emissive: 0xbb6e22,
  });
  const sparkle = new T.MeshBasicMaterial({
    color: 0xffdf87,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const shape = new T.Shape();
  shape.moveTo(0, 15);
  for (let i = 1; i <= 8; i++) {
    const a = (i * Math.PI) / 4,
      r = i % 2 ? 2.25 : 15;
    shape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  const light = new T.Mesh(
    new T.ExtrudeGeometry(shape, {
      depth: 1.5,
      bevelThickness: 0.5,
      bevelSize: 0.55,
      bevelSegments: 2,
    }),
    core,
  );
  star.add(light);
  light.name = "Fingertip star";
  const halo = new T.Mesh(
    new T.PlaneGeometry(92, 92),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p;
    void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;
    void main(){
      float d=dot(p,p);
      gl_FragColor=vec4(vec3(1.,.61,.23),.4*exp(-32.*d)+.56*exp(-145.*d));
    }`,
    }),
  );
  halo.name = "Star halo";
  halo.renderOrder = -1;
  star.add(halo);
  const gem = new T.OctahedronGeometry(1);
  const drops = [
    joint(ear, "Moon drop", 241, 284, 87),
    joint(hair, "Hairpin", 189, 143, 82),
  ];
  const jewels = drops.map(({ group }) => {
    const stone = new T.Mesh(gem, gold);
    stone.scale.set(2.5, 4.6, 2.5);
    group.add(stone);
    return stone;
  });
  const dust = new T.InstancedMesh(gem, sparkle, 32);
  dust.name = "Dust";
  dust.frustumCulled = false;
  star.add(dust);
  const tmp = new T.Object3D();
  const trail = (t: number, out = new T.Vector3()) =>
    out.set(19 * Math.sin(t * tau), -40 * t, 7 * Math.cos(t * tau));
  const filament = new T.Mesh(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        Array.from({ length: 21 }, (_, i) => trail(i / 20)),
      ),
      44,
      0.66,
      5,
      false,
    ),
    sparkle,
  );
  filament.name = "Arc";
  star.add(filament);
  function animate(t: number, focus: number) {
    light.rotation.z = 0.12 * Math.sin(t * 1.7);
    light.rotation.y = 0.36 * Math.cos(t * 2.1);
    const beat = 1 + 0.13 * Math.sin(3 * t) + 0.38 * focus;
    light.scale.setScalar(beat);
    halo.scale.setScalar(beat);
    sparkle.opacity = 0.76 + 0.21 * Math.sin(t * 3);
    for (let k = 0; k < dust.count; k++) {
      const f = (k * 0.618 + t * 0.53) % 1;
      const p = trail(f, tmp.position);
      const r = 3 + 11 * f;
      tmp.position.set(
        p.x + r * Math.cos(5 * k + t),
        p.y + r * Math.sin(7 * k - t),
        p.z + 2,
      );
      tmp.rotation.set(k, t * 3, k + t);
      tmp.scale.setScalar((1.1 + (k % 3) * 0.75) * Math.sin(Math.PI * f));
      tmp.updateMatrix();
      dust.setMatrixAt(k, tmp.matrix);
    }
    dust.instanceMatrix.needsUpdate = true;
    jewels.forEach((j, i) => {
      j.rotation.set(0.5, t * 2.2 + i, 0.18 * Math.cos(t * 2.4));
      j.position.set(1.7 * Math.sin(2.8 * t + i), -11, 0);
    });
  }
  return {
    animate,
    star,
    dispose() {
      core.dispose();
      gold.dispose();
      sparkle.dispose();
      halo.material.dispose();
      dust.dispose();
    },
  };
}

// Curved eyelids sit over the two orbital recesses. The crease and lash
// line come from Lyra's eyes-closed expression in the same atlas.
function eyelids(head: Joint, pose: number, atlas: T.Texture) {
  const mat = new T.MeshBasicMaterial({
    map: atlas,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  const [lx, ly, rx, ry] = features[pose];
  const lids = [
    [lx, ly, 294, 196, 24],
    [rx, ry, 364, 171, 20],
  ].map(([cx, cy, sx, sy, w], index) => {
    const g = new T.PlaneGeometry(1, 1, 14, 6);
    const pos = g.getAttribute("position"),
      uv = g.getAttribute("uv");
    const tint = new T.Float32BufferAttribute(
      new Float32Array(pos.count * 4),
      4,
    );
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k) * 2,
        y = pos.getY(k) * 2;
      const u = x * w,
        v = y * (2 + 12 * Math.sqrt(Math.max(0, 1 - x * x)));
      pos.setXYZ(k, u, v, 4 * (1 - x * x) - 0.9 * y * y);
      tint.setXYZW(
        k,
        1,
        1,
        1,
        1 - T.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(y)), 0.73, 1),
      );
      uv.setXY(
        k,
        (side + sx + u * 0.93) / (2 * side),
        1 - (sy - u * 0.35 - v - 2) / (2 * side),
      );
    }
    g.setAttribute("color", tint);
    const mesh = new T.Mesh(g, mat);
    mesh.name = index ? "Right eyelid" : "Left eyelid";
    mesh.rotation.order = "ZXY";
    mesh.rotation.z = 0.32;
    mesh.rotation.y = index ? 0.51 : -0.25;
    mesh.position.copy(local(cx, cy, index ? 127 : 136)).sub(head.origin);
    mesh.renderOrder = 1;
    head.group.add(mesh);
    return mesh;
  });
  return {
    advance(age: number) {
      const t = (age + 2.2) % 5.2;
      const amount =
        T.MathUtils.smoothstep(t, 0, 0.084) *
        (1 - T.MathUtils.smoothstep(t, 0.135, 0.253));
      mat.opacity = Math.min(1, amount * 1.6);
      lids.forEach((lid, i) => {
        lid.visible = amount > 0.01;
        lid.rotation.x = (1 - amount) * 1.12;
        lid.position.y =
          side / 2 - (i ? ry : ly) - head.origin.y + (1 - amount) * 8;
      });
    },
    dispose() {
      mat.dispose();
    },
  };
}
