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
