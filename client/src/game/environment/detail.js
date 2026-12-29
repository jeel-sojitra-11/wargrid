import * as T from "three";
import { random } from "../../../../shared/config";
import { CSM } from "three/examples/jsm/csm/CSM.js";
export function canopy() {
  const rnd = random(21),
    v = [];
  for (let i = 0; i < 56; i++) {
    const angle = i * 2.39996,
      y = 0.43 - i * 0.013,
      r = (0.58 - y) * (0.42 + rnd() * 0.23),
      x = Math.cos(angle),
      z = Math.sin(angle),
      b = r * 0.43;
    const root = [0, y + 0.06, 0],
      tip = [x * r, y - 0.11, z * r],
      mid = [x * r * 0.52, y + 0.034, z * r * 0.52];
    for (const sign of [-1, 1]) {
      const wing = [mid[0] + sign * z * b, y - 0.06, mid[2] - sign * x * b];
      v.push(...root, ...mid, ...wing, ...wing, ...mid, ...tip);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
export function factory(draw, x, y, z, w, d, h) {
  const dark = 0x303a3c,
    zinc = 0x838f91,
    safety = 0xd48832;
  const box = (dx, dy, dz, a, b, c, col) =>
    draw("building", x + dx, y + dy, z + dz, a, b, c, col);
  for (const side of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      box(side * w * 0.502, h / 2, (i * d) / 7, 0.28, h, 0.28, dark);
      box((i * w) / 7, h / 2, side * d * 0.504, 0.24, h, 0.28, dark);
    }
    box(0, h + 0.32, side * d * 0.497, w, 0.61, 0.23, zinc);
    box(w * 0.21, 2.65, side * (d / 2 + 0.08), 5.2, 5, 0.12, dark);
    for (let i = 0; i < 12; i++)
      box(
        w * 0.21,
        0.34 + i * 0.39,
        side * (d / 2 + 0.17),
        5,
        0.31,
        0.09,
        0x525c5e,
      );
    box(w * 0.21, 5.22, side * (d / 2 + 0.45), 5.8, 0.28, 0.91, safety);
    box(-w * 0.38, 2.07, side * (d / 2 + 0.13), 1.64, 4.13, 0.22, 0x753523);
  }
  for (let i = 0; i < 3; i++) {
    box(-w * 0.23 + i * 2.75, h + 0.84, d * 0.29, 2.5, 1.5, 2, zinc);
    for (let j = 0; j < 4; j++)
      box(
        -w * 0.23 + i * 2.75,
        h + 0.41 + j * 0.267,
        d * 0.29 + 1.02,
        2.22,
        0.139,
        0.12,
        dark,
      );
  }
  if (h > 18) {
    for (let i = 0; i < 7; i++)
      draw(
        "pipe",
        x + w * 0.32,
        y + h + i * 1.55,
        z - d * 0.31,
        1.75,
        1.55,
        1.75,
        i % 2 ? 0xc4b9a2 : 0x9f4032,
      );
    box(-w * 0.4, h + 3.3, 0, 0.14, 6.6, 0.14, zinc);
    box(-w * 0.4, h + 5.8, 0, 2, 0.11, 0.11, zinc);
  }
}
export function shadowRig(scene, camera, q) {
  const saved = [
    T.ShaderChunk.lights_fragment_begin,
    T.ShaderChunk.lights_pars_begin,
  ];
  const rig = new CSM({
    camera,
    parent: scene,
    cascades: q === 4 ? 3 : 2,
    mode: "practical",
    shadowMapSize: q === 4 ? 2048 : 1024,
    maxFar: 235,
    lightDirection: new T.Vector3(-48, -76, -35).normalize(),
    shadowBias: -0.00028,
  });
  for (const l of rig.lights) {
    l.shadow.normalBias = 0.06;
    l.color.set(0xffecd2);
  }
  function bind(group) {
    group.traverse((o) => {
      const m = o.material;
      if (!m?.isMeshStandardMaterial || rig.shaders.has(m)) return;
      const hook = m.onBeforeCompile,
        cache = m.customProgramCacheKey();
      rig.setupMaterial(m);
      const csm = m.onBeforeCompile;
      m.customProgramCacheKey = () => cache + "cs" + q;
      m.onBeforeCompile = (shader, gl) => {
        hook.call(m, shader, gl);
        csm(shader);
      };
      m.needsUpdate = true;
    });
  }
  let lastFov = 0,
    lastRatio = 0;
  return {
    bind,
    update(intensity, enabled) {
      if (Math.abs(camera.fov - lastFov) > 1 || camera.aspect !== lastRatio) {
        lastFov = camera.fov;
        lastRatio = camera.aspect;
        rig.updateFrustums();
      }
      for (const light of rig.lights)
        light.intensity = intensity / (enabled ? 1 : rig.cascades);
      rig.update();
    },
    dispose() {
      rig.remove();
      rig.dispose();
      for (const light of rig.lights) light.shadow.dispose();
      [T.ShaderChunk.lights_fragment_begin, T.ShaderChunk.lights_pars_begin] =
        saved;
    },
  };
}
