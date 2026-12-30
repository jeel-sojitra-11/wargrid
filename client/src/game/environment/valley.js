import * as T from "three";
import { random } from "../../../../shared/config.js";
import { height, water, river } from "../../../../shared/world.js";
import { kit, batch, metal } from "../vehicles/model.js";

// Unbroken horizon outside the driveable square. Two overlapping ridges
// vary independently to avoid mirrored peaks when viewed from a corner.
export function ridges(mapId = "foundry") {
  const group = new T.Group();
  const palette =
    mapId === "alpine"
      ? [0x586873, 0xd1d8d8]
      : mapId === "blackglass"
        ? [0x302e31, 0x816452]
        : [0x685b4f, 0xada294];
  for (let ring = 0; ring < 2; ring++) {
    const rng = random(501 + ring),
      g = new T.PlaneGeometry(1, 1, 672, 17);
    const p = g.attributes.position,
      colors = [];
    for (let i = 0; i < p.count; i++) {
      const theta = (p.getX(i) + 0.5) * Math.PI * 2,
        t = p.getY(i) + 0.5;
      const a = Math.sin(theta),
        b = Math.cos(theta);
      const radius =
        (1010 + ring * 255 + 260 * t + Math.sin(41 * theta) * 17) /
        Math.max(Math.abs(a), Math.abs(b));
      const ridge = Math.abs(
        Math.sin(theta * 9 + ring) +
          Math.sin(theta * 25) * 0.45 +
          Math.cos(theta * 78) * 0.19,
      );
      const h =
        (94 + ring * 121 + ridge * 94) * Math.sin(t * 1.81) +
        (rng() - 0.5) * 18 +
        Math.sin(121 * theta + t * 3) * 6 -
        23;
      p.setXYZ(i, a * radius, h, b * radius);
      colors.push(
        ...new T.Color(palette[0])
          .lerp(new T.Color(palette[1]), 0.37 + rng() * 0.32)
          .multiplyScalar(0.71 + Math.sin(h * 0.39) * 0.075)
          .toArray(),
      );
    }
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    group.add(
      new T.Mesh(
        g,
        new T.MeshStandardMaterial({
          vertexColors: true,
          roughness: 1,
          side: T.DoubleSide,
        }),
      ),
    );
  }
  return group;
}
export function roadside(root, mapId = "foundry") {
  const towers = new T.Group(),
    m = kit(towers, false),
    dark = metal(0x41464b),
    zinc = metal(0xb2b9bf),
    stripe = metal(0xe68835);
  const rotors = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const x = side * (1010 + 35 * Math.sin(i * 4)),
        z = i * 155 - 475;
      const       y = height(x, z, mapId);
      m.cyl(zinc, x, y + 28, z, 1.49, 65);
      m.box(dark, x, y + 60, z, 4, 3.6, 6);
      for (let j = 0; j < 3; j++) m.cyl(stripe, x, y + 4 + j * 3, z, 1.54, 1.6);
      const rotor = new T.Group(),
        r = kit(rotor, false);
      rotor.position.set(x, y + 60, z + 3.7);
      rotor.rotation.y = -side * 0.44;
      r.cyl(dark, 0, 0, 0, 2.1, 2.6, Math.PI / 2);
      for (let j = 0; j < 3; j++) {
        const a = (j * Math.PI * 2) / 3;
        r.box(
          zinc,
          Math.sin(a) * 14,
          Math.cos(a) * 14,
          0,
          1.62,
          26,
          0.66,
          0,
          0.14,
          -a,
        );
        r.box(
          stripe,
          Math.sin(a) * 27,
          Math.cos(a) * 27,
          0,
          1.54,
          2.76,
          0.6,
          0,
          0.14,
          -a,
        );
      }
      batch(rotor);
      rotors.push(rotor);
      root.add(rotor);
    }
  for (let z = -960; z <= 960; z += 320) {
    const x = river(z, mapId);
    for (const side of [-1, 1]) {
      for (let i = -4; i <= 4; i++) {
        const a = x + i * 8,
          b = z + side * 10.6,
          h = height(a, b, mapId);
        m.box(dark, a, h + 0.55, b, 0.26, 1.22, 0.24);
        m.box(stripe, a, h + 1.15, b, 0.29, 0.17, 0.26);
        m.rod(
          zinc,
          [a, h + 1, b],
          [a + 8, height(a + 8, b, mapId) + 1, b],
          0.098,
        );
      }
    }
  }
  batch(towers);
  root.add(towers);
  return (dt) =>
    rotors.forEach((r, i) => {
      r.rotation.z += dt * (0.34 + (i % 3) * 0.04);
    });
}
export function tracks(root) {
  const mat = new T.MeshBasicMaterial({
    color: 0x201912,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const marks = new T.InstancedMesh(
    new T.PlaneGeometry(0.35, 1).rotateX(-Math.PI / 2),
    mat,
    320,
  );
  marks.frustumCulled = false;
  root.add(marks);
  marks.count = 0;
  let cursor = 0,
    last;
  const scratch = new T.Object3D();
  return (p) => {
    const prev = last;
    if (
      !p.hp ||
      p.airborne ||
      Math.abs(p.speed) < 5 ||
      (!p.drift && Math.abs(p.slip) < 6) ||
      water(p.x, p.z, p.map)
    ) {
      last = null;
      return;
    }
    const x = p.x - Math.sin(p.yaw) * 1.65,
      z = p.z + Math.cos(p.yaw) * 1.65;
    if (prev && Math.hypot(x - prev.x, z - prev.z) < 0.32) return;
    last = { x, z, a: p.yaw };
    if (!prev || Math.hypot(x - prev.x, z - prev.z) > 7) return;
    for (const dir of [-1, 1]) {
      const x0 = prev.x + dir * Math.cos(prev.a),
        z0 = prev.z + dir * Math.sin(prev.a);
      const x1 = x + dir * Math.cos(p.yaw),
        z1 = z + dir * Math.sin(p.yaw);
      const       y0 = height(x0, z0, p.map),
      y1 = height(x1, z1, p.map);
      scratch.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.045, (z0 + z1) / 2);
      scratch.lookAt(x1, y1 + 0.045, z1);
      scratch.scale.z = Math.hypot(x1 - x0, z1 - z0, y1 - y0) + 0.05;
      scratch.updateMatrix();
      marks.setMatrixAt(cursor, scratch.matrix);
      cursor = (cursor + 1) % 320;
      marks.count = Math.min(320, marks.count + 1);
      marks.instanceMatrix.needsUpdate = true;
    }
  };
}
