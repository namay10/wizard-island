import * as T from "three";
import { castTime, createLyra } from "./lyra.ts";
import { ramp } from "./restoration.ts";

const { sin, cos, PI } = Math;

// One continuous take. The camera, gestures, flying light and curses all
// sample the film clock, including when a slow frame straddles the release.
export function stagePrologue(
  canvas: HTMLCanvasElement,
  portrait: HTMLImageElement,
  home: HTMLImageElement,
) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true });
  if (!gl || gl.isContextLost()) return;
  const renderer = new T.WebGLRenderer({ canvas, context: gl });
  renderer.setSize(1600, 900, false);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(
    (2 * Math.atan(450 / 5200) * 180) / PI,
    16 / 9,
    30,
    9000,
  );
  const atlas = new T.Texture(portrait);
  const sky = new T.Texture(home);
  for (const map of [atlas, sky]) {
    map.colorSpace = T.SRGBColorSpace;
    map.needsUpdate = true;
  }
  const castle = new T.Mesh(
    new T.PlaneGeometry(2784, 1566),
    new T.MeshBasicMaterial({ map: sky }),
  );
  castle.position.set(346, -151, -1200);
  scene.add(castle);

  const lyra = createLyra(atlas, 2, true);
  lyra.model.position.set(-455, -83, 0);
  lyra.model.scale.setScalar(932);
  const key = new T.DirectionalLight(0xffece5, 1.3);
  const rim = new T.DirectionalLight(0xffb085, 2.3);
  key.position.set(-1, 2, 4);
  rim.position.set(2, 1, -1);
  const fire = new T.PointLight(0xffbb68, 0, 740, 2);
  const fill = new T.AmbientLight(0xfff1fa, 1.94);
  scene.add(lyra.model, key, rim, fill, fire);

  // A single falloff texture for the lens flare, the five curse cores and
  // the sparks. Perspective scales the light as it approaches the lens.
  const haze = document.createElement("canvas");
  haze.width = haze.height = 128;
  const pen = haze.getContext("2d")!;
  const glow = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [pos, alpha] of [
    [0, 1],
    [0.07, 0.78],
    [0.2, 0.35],
    [0.45, 0.12],
    [1, 0],
  ])
    glow.addColorStop(pos, `rgba(255,255,255,${alpha})`);
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 128, 128);
  const halo = new T.CanvasTexture(haze);
  function flare(color: number, parent: T.Object3D) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    parent.add(sprite);
    return sprite;
  }

  // Bind the island with five suspended garnets. Their positions form an
  // arc around the cliff and carry no information about the hidden board.
  const stone = new T.OctahedronGeometry(1);
  const ruby = new T.MeshStandardMaterial({
    color: 0xbd0637,
    emissive: 0x590019,
    metalness: 0.34,
    roughness: 0.26,
    flatShading: true,
  });
  const wire = new T.EdgesGeometry(stone);
  const edge = new T.LineBasicMaterial({
    color: 0xff9278,
    transparent: true,
    opacity: 0.87,
  });
  const orbit = new T.Group();
  orbit.position.set(316, -29, -560);
  scene.add(orbit);
  function arc(a: number) {
    return new T.Vector3(
      393 * sin(a),
      -172 * cos(a) + 55 * sin(a),
      280 * cos(a),
    );
  }
  const curses = Array.from({ length: 5 }, (_, i) => {
    const anchor = new T.Group();
    const gem = new T.Mesh(stone, ruby);
    gem.add(new T.LineSegments(wire, edge));
    anchor.add(gem);
    const ember = flare(0xff1038, anchor);
    ember.position.z = 22;
    const aura = flare(0xff0035, anchor);
    aura.position.z = -26;
    orbit.add(anchor);
    return { anchor, gem, ember, aura, angle: (i - 2) * 0.59 };
  });
  const thread = new T.MeshBasicMaterial({
    color: 0xff3953,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const bands = [0, 1].map((i) => {
    const points = Array.from({ length: 100 }, (_, j) => {
      const a = (j / 99 - 0.5) * 3.25;
      const p = arc(a);
      p.y += (i ? 1 : -1) * 9 * sin((a * PI) / 0.59);
      return p;
    });
    const band = new T.Mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points),
        120,
        i ? 0.78 : 1.5,
        5,
      ),
      thread,
    );
    orbit.add(band);
    return band;
  });

  const light = new T.Group();
  const air = flare(0xff9e46, light);
  const ray = flare(0xffe6b9, light);
  const cross = flare(0xffe6b9, light);
  const core = flare(0xffffee, light);
  scene.add(light);
  const origin = lyra.perform(castTime).getWorldPosition(new T.Vector3());
  const flight = new T.CubicBezierCurve3(
    origin,
    origin.clone().add(new T.Vector3(260, 340, 490)),
    new T.Vector3(390, -145, 1950),
    new T.Vector3(-38, 31, 4690),
  );
  const ribbon = new T.Mesh(
    new T.TubeGeometry(flight, 144, 1.32, 6),
    new T.MeshBasicMaterial({
      color: 0xffde97,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  // Taper the trailing end instead of leaving a hard line suspended in
  // the air once the hand has moved on. Each tube ring has seven vertices.
  const colors = [];
  for (let i = 0; i <= 144; i++) {
    const value = ramp(i / 24);
    for (let j = 0; j <= 6; j++) colors.push(value, value, value);
  }
  ribbon.geometry.setAttribute(
    "color",
    new T.Float32BufferAttribute(colors, 3),
  );
  ribbon.material.vertexColors = true;
  scene.add(ribbon);
  const flecks = new T.InstancedMesh(
    stone,
    new T.MeshBasicMaterial({
      color: 0xffcf87,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    192,
  );
  flecks.frustumCulled = false;
  const fleck = new T.Object3D();
  scene.add(flecks);

  function draw(t: number) {
    if (renderer.getContext().isContextLost()) return false;
    const widen = ramp(t / 3.75);
    const cast = ramp((t - 4) / 2.9);
    const eclipse = ramp((t - 1.4) / 1.55) * (1 - 0.55 * cast);
    camera.position.set(
      -166 + 164 * widen - 36 * cast,
      91 - 91 * widen + 31 * cast,
      4140 + 1060 * widen - 338 * cast,
    );
    castle.position.y = -128 - 53 * ramp(t / 5.8);
    castle.material.color.setRGB(
      0.79 - 0.31 * eclipse,
      0.64 - 0.47 * eclipse,
      0.76 - 0.43 * eclipse,
    );
    fill.intensity = 1.94 - 0.42 * eclipse;
    rim.intensity = 2.3 + 1.1 * eclipse;
    const tip = lyra.perform(t);
    const travel = ramp((t - castTime) / 1.76);
    if (t < castTime) tip.getWorldPosition(light.position);
    else flight.getPointAt(travel, light.position);
    fire.position.copy(light.position);
    fire.position.z += 56;
    const charge = ramp((t - 3.58) / 1.38);
    fire.intensity = 19000 + 53000 * charge;
    const size = 1 + 0.65 * charge + 0.62 * travel;
    air.scale.setScalar(189 * size);
    ray.scale.set(165 * size, 6 * size, 1);
    cross.scale.set(7 * size, 121 * size, 1);
    ray.material.rotation = cross.material.rotation =
      0.22 * sin(t * 2) + travel * PI * 1.2;
    core.scale.setScalar((t < castTime ? 16 : 29) * size);
    const end = Math.floor(144 * travel);
    ribbon.visible = travel > 0;
    ribbon.geometry.setDrawRange(0, end * 6 * 6);
    ribbon.material.opacity = 0.8 * (1 - ramp((travel - 0.45) / 0.46));
    orbit.rotation.z = 0.075 * sin(t * 1.8);
    orbit.position.y = 37 - 68 * ramp(t / 5.8);
    thread.opacity = 0.79 * ramp((t - 2.07) / 0.84);
    for (const [i, { anchor, gem, ember, aura, angle }] of curses.entries()) {
      const appear = ramp((t - 1.53 - i * 0.172) / 0.72);
      anchor.position.copy(arc(angle));
      anchor.position.y += 104 * (1 - appear) + sin(t * 3 + i) * 5;
      anchor.scale.setScalar(appear);
      gem.scale.set(20, 36, 19);
      gem.rotation.set(0.24 * sin(t + i), t * 1.9 + i, 0.12 * cos(t * 2 + i));
      ember.scale.setScalar(76 + 10 * sin(t * 5 + i));
      aura.scale.setScalar(228 + 26 * sin(t * 4 + i));
    }
    for (let i = 0; i < flecks.count; i++) {
      const k = (i * 0.618034 + t * (i < 104 ? 0.13 : 0.97)) % 1;
      const a = i * 13.2 + t * 1.6;
      if (i < 104) {
        fleck.position.set(
          772 * sin(34 * i) + 69 * sin(a),
          560 - 1120 * k,
          1010 * cos(i * 41),
        );
      } else {
        if (travel > 0)
          flight.getPointAt(Math.max(0, travel - k * 0.28), fleck.position);
        else fleck.position.copy(light.position);
        const spread = k * (42 + 49 * charge) * (1 - 0.56 * travel);
        fleck.position.x += spread * cos(a);
        fleck.position.y += spread * sin(a) - k * k * 78;
        fleck.position.z += spread * cos(i * 2.7);
      }
      fleck.rotation.set(a, t * 2, i + t);
      fleck.scale.setScalar(
        (1 + (i % 4)) * sin(k * PI) * (0.68 - 0.5 * travel),
      );
      fleck.updateMatrix();
      flecks.setMatrixAt(i, fleck.matrix);
    }
    flecks.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    return true;
  }
  return {
    draw,
    dispose() {
      lyra.dispose();
      for (const mesh of [castle, ribbon, ...bands]) mesh.geometry.dispose();
      for (const item of [
        castle.material,
        sky,
        atlas,
        halo,
        stone,
        ruby,
        wire,
        edge,
        thread,
        ribbon.material,
        flecks.material,
        flecks,
      ])
        item.dispose();
      scene.traverse((obj) => {
        if (obj instanceof T.Sprite) obj.material.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
