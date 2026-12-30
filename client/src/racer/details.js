import * as T from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Bake small parts into a single instanced mesh per rigid assembly.
function assembly() {
  const parts = [];
  function add(geometry, tint, x, y, z, rx = 0, ry = 0, rz = 0) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    part.deleteAttribute("uv");
    part.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const color = new T.Color(tint);
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    part.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(part);
  }
  function panel(color, x, y, z, width, height, depth, ...rotation) {
    add(new T.BoxGeometry(width, height, depth), color, x, y, z, ...rotation);
  }
  return { add, panel, finish: () => mergeGeometries(parts) };
}

export function streetTrim(van) {
  const { panel, add, finish } = assembly();
  const chrome = 0xc7d1d7,
    gasket = 0x141a23;
  for (const side of [-1, 1]) {
    // Door seals, sill, handles, wing mirror and wheel arch liners.
    panel(gasket, side * 0.914, 0.51, 0.02, 0.013, 0.59, 0.016);
    panel(chrome, side * 0.914, 0.8, 0, 0.022, 0.026, 2.86);
    for (const z of [-0.16, 0.78])
      panel(chrome, side * 0.926, 0.737, z, 0.032, 0.038, 0.185);
    panel(gasket, side * 0.93, 0.88, -0.91, 0.19, 0.05, 0.08);
    panel(gasket, side * 1.016, 0.925, -0.91, 0.158, 0.106, 0.114);
    panel(chrome, side * 1.016, 0.93, -0.851, 0.131, 0.078, 0.01);
    for (const z of [-1.249, 1.249]) {
      const arch = new T.TorusGeometry(0.339, 0.029, 4, 14, Math.PI);
      add(arch, gasket, side * 0.913, 0.312, z, 0, Math.PI / 2);
    }
    panel(0xff8c21, side * 0.804, 0.67, 2.034, 0.09, 0.142, 0.015);
    panel(0x871124, side * 0.593, 0.548, 2.023, 0.434, 0.053, 0.014);
    panel(chrome, side * 0.59, 0.35, -2.012, 0.36, 0.034, 0.029);
    if (van) {
      panel(gasket, side * 0.91, 1.17, 0.94, 0.018, 0.53, 1.94);
      panel(0x314458, side * 0.921, 1.17, 0.94, 0.015, 0.47, 1.84);
      panel(gasket, side * 0.93, 1.17, 0.88, 0.012, 0.48, 0.07);
      panel(0x343b45, side * 0.59, 1.63, 0.25, 0.055, 0.065, 2.99);
    }
  }
  // A recessed plate surround, reversing lamps and segmented rear clusters.
  panel(gasket, 0, 0.516, 2.02, 0.54, 0.224, 0.029);
  for (const side of [-1, 1]) {
    panel(chrome, side * 0.43, 0.675, 2.035, 0.072, 0.138, 0.012);
    panel(0x6a0e16, side * 0.62, 0.65, 2.039, 0.46, 0.013, 0.01);
    panel(gasket, side * 0.62, 0.761, 2.021, 0.48, 0.018, 0.02);
    panel(chrome, side * 0.81, 0.4, 2.034, 0.22, 0.018, 0.02);
    panel(gasket, side * 0.918, 0.48, -0.827, 0.014, 0.5, 0.013);
    panel(gasket, side * 0.918, 0.48, 0.866, 0.014, 0.5, 0.013);
    if (!van) {
      panel(0x101620, side * 0.918, 0.596, 0, 0.017, 0.076, 1.76);
      for (let i = -9; i <= 9; i++)
        panel(
          0xe2e4da,
          side * 0.931,
          0.596 + (i % 2 === 0 ? 0.019 : -0.019),
          i * 0.087,
          0.013,
          0.038,
          0.085,
        );
    }
  }
  panel(gasket, 0, 0.31, -2.018, 1.08, 0.124, 0.018);
  panel(chrome, 0, 0.804, 2.012, 1.47, 0.025, 0.024);
  panel(
    0xe4392e,
    0,
    van ? 1.454 : 0.864,
    van ? 2.018 : 1.545,
    0.47,
    0.032,
    0.043,
  );
  if (van) panel(gasket, 0, 1.068, 2.049, 0.043, 0.81, 0.018);
  return finish();
}

export function gull() {
  const body = assembly(),
    wing = assembly();
  const pearl = 0xf4f3ec,
    slate = 0x98a5b4,
    charcoal = 0x252e3b;
  const oval = (x, y, z, segments = 5) =>
    new T.SphereGeometry(1, segments, segments === 5 ? 3 : 5).scale(x, y, z);
  body.add(oval(0.083, 0.087, 0.258, 8), pearl, 0, 0, 0);
  body.add(oval(0.06, 0.059, 0.083, 8), pearl, 0, 0.056, 0.209);
  body.add(
    new T.ConeGeometry(0.021, 0.114, 6),
    0xf2a02b,
    0,
    0.05,
    0.327,
    Math.PI / 2,
  );
  for (const side of [-1, 1])
    body.add(oval(0.01, 0.011, 0.011), charcoal, side * 0.052, 0.075, 0.231);
  for (let i = -2; i <= 2; i++)
    body.add(
      oval(0.034, 0.009, 0.135),
      pearl,
      i * 0.032,
      0.005,
      -0.265,
      0.06,
      -i * 0.16,
    );

  // Camber and sweep change from the shoulder to the wrist and wingtips.
  const sections = [
    [0, 0.022, 0.145, -0.126],
    [0.18, 0.065, 0.11, -0.158],
    [0.34, 0.092, 0.144, -0.084],
    [0.51, 0.049, 0.035, -0.127],
    [0.65, 0.014, -0.066, -0.145],
  ];
  const surface = new T.PlaneGeometry(1, 1, 2, sections.length - 1);
  sections.forEach(([x, y, front, back], i) => {
    const pos = surface.attributes.position;
    pos.setXYZ(i * 3, x, y, front);
    pos.setXYZ(i * 3 + 1, x, y + 0.024, (front + back) / 2);
    pos.setXYZ(i * 3 + 2, x, y, back);
  });
  surface.computeVertexNormals();
  wing.add(surface, slate, 0, 0, 0);
  for (let i = 0; i < 5; i++)
    wing.add(
      oval(0.136, 0.008, 0.025),
      i < 3 ? charcoal : slate,
      0.641 - i * 0.036,
      0.012 + i * 0.005,
      -0.108 - i * 0.014,
      0,
      0.63 - i * 0.095,
      -0.18,
    );
  return { body: body.finish(), wing: wing.finish() };
}
