import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paints } from "../../../../shared/config";
import { detailPaint, headlight } from "../environment/materials";
const pi = Math.PI;
export function label(text, color = "white", w = 512, h = 256) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d");
  c.fillStyle = color;
  c.font = "italic 1000 " + h * 0.86 + "px Arial";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, w / 2, h * 0.55, w * 0.96);
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
}
export function batch(parent) {
  const sets = new Map();
  for (const m of [...parent.children]) {
    if (!m.isMesh || m.material.map || m.material.transparent) continue;
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    if (!sets.has(m.material)) sets.set(m.material, []);
    sets.get(m.material).push(g);
    parent.remove(m);
    m.geometry.dispose();
  }
  for (const [mat, parts] of sets) {
    const m = new T.Mesh(mergeGeometries(parts), mat);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    parts.forEach((g) => g.dispose());
  }
}
export function metal(color, metalness = 0.56, roughness = 0.38) {
  return new T.MeshStandardMaterial({ color, metalness, roughness });
}
export function kit(parent, hi = true) {
  function add(g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  const box = (m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, r = 0) =>
    add(
      hi && r
        ? new RoundedBoxGeometry(w, h, d, 2, r)
        : new T.BoxGeometry(w, h, d),
      m,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  const cyl = (m, x, y, z, r, h, rx = 0, rz = 0, n = hi ? 24 : 10) =>
    add(new T.CylinderGeometry(r, r, h, n), m, x, y, z, rx, 0, rz);
  function rod(m, a, b, r) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      mid = start.clone().lerp(end, 0.5);
    const o = cyl(m, ...mid.toArray(), r, start.distanceTo(end));
    o.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      end.sub(start).normalize(),
    );
    return o;
  }
  // Chamfered cross sections define the silhouette of the body and cab.
  function loft(m, rows) {
    const controls = rows.map(([z, w, lo, hi, top = w * 0.88]) => [
        z,
        w,
        lo,
        hi,
        top,
      ]),
      profile = [];
    for (let i = 0; i < controls.length - 1; i++) {
      const a = controls[Math.max(0, i - 1)],
        b = controls[i],
        c = controls[i + 1],
        d = controls[Math.min(controls.length - 1, i + 2)];
      profile.push(b);
      for (let step = 1; step < 4; step++) {
        const t = step / 4,
          t2 = t * t,
          t3 = t2 * t;
        profile.push(
          b.map(
            (_, k) =>
              0.5 *
              (2 * b[k] +
                (-a[k] + c[k]) * t +
                (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 +
                (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3),
          ),
        );
      }
    }
    profile.push(controls[controls.length - 1]);
    const v = [],
      idx = [];
    for (const [z, w, lo, hi, top] of profile) {
      const b = (hi - lo) * 0.24;
      v.push(
        -w * 0.88,
        lo,
        z,
        w * 0.88,
        lo,
        z,
        w,
        lo + b,
        z,
        w,
        lo + b * 2,
        z,
        top,
        hi,
        z,
        -top,
        hi,
        z,
        -w,
        lo + b * 2,
        z,
        -w,
        lo + b,
        z,
      );
    }
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < 8; j++) {
        const a = i * 8 + j,
          b = i * 8 + ((j + 1) % 8);
        idx.push(a, b, a + 8, b, b + 8, a + 8);
      }
    const last = v.length / 3 - 8;
    for (let i = 1; i < 7; i++)
      idx.push(0, i + 1, i, last, last + i, last + i + 1);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.setAttribute(
      "uv",
      new T.BufferAttribute(
        new Float32Array(g.attributes.position.count * 2),
        2,
      ),
    );
    return add(g, m);
  }
  return { add, box, cyl, rod, loft };
}
export function vehicle(id, color, stripe = true, hi = true, lights = true) {
  const root = new T.Group(),
    body = new T.Group(),
    turret = new T.Group(),
    wheels = [];
  root.add(body);
  body.add(turret);
  const { box, cyl, rod, loft, add } = kit(body, hi);
  const paint = new T.MeshPhysicalMaterial({
    color: paints[color],
    metalness: 0.53,
    roughness: 0.245,
    clearcoat: hi ? 0.92 : 0,
    clearcoatRoughness: 0.09,
  });
  const dark = metal(0x22272b),
    black = metal(0x090d10, 0.22, 0.52),
    silver = metal(0x89969b, 0.77, 0.29),
    gunmetal = metal(0x41474a, 0.73, 0.35),
    glass = new T.MeshPhysicalMaterial({
      color: 0x18272d,
      metalness: 0.18,
      roughness: 0.13,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
    rubber = metal(0x16191b, 0.08, 0.83),
    white = metal(0xc9c6af, 0.42);
  if (hi) detailPaint(paint);
  const led = new T.MeshStandardMaterial({
      color: 0x435469,
      emissive: lights ? new T.Color(3, 4, 5) : 0x000000,
      emissiveMap: hi ? headlight() : null,
    }),
    red = new T.MeshBasicMaterial({ color: 0xff2609 });
  const sport = id === 1 || id === 7,
    heavy = id === 3 || id === 5,
    tank = id === 4,
    boat = id === 6;
  const h = [1.87, 1.43, 2.06, 2.24, 1.41, 1.97, 1.66, 1.56][id],
    length = heavy ? 2.99 : sport ? 2.52 : 2.44,
    w = tank || boat ? 1.32 : 1.09;
  const nose = sport ? 0.87 : boat ? 1.31 : 1.18,
    deck = sport ? 1.03 : 1.29,
    back = id === 2 ? -1.87 : heavy ? -0.42 : sport ? -0.94 : -1.15,
    front = heavy ? 1.78 : sport ? 1.19 : 1.06;
  const r = tank ? 0.375 : sport ? 0.468 : heavy ? 0.67 : 0.59;
  box(black, 0, 0.61, 0, w * 1.66, 0.41, length * 1.85, 0, 0, 0, 0.12);
  loft(paint, [
    [-length, w * 0.86, 0.69, deck - 0.12],
    [-length + 0.33, w, 0.58, deck],
    [0, w, 0.55, deck + 0.045],
    [length - 0.46, w, 0.6, nose],
    [length, w * 0.85, boat ? 0.94 : 0.715, nose - 0.1],
  ]);
  if (!tank) {
    loft(glass, [
      [back - 0.32, w * 0.85, deck - 0.08, deck + 0.05],
      [back, w * 0.89, deck - 0.09, h - 0.08, w * 0.69],
      [front - 0.56, w * 0.88, deck - 0.09, h - 0.075, w * 0.69],
      [front, w * 0.87, deck - 0.08, deck + 0.05],
    ]);
    box(
      dark,
      0,
      h - 0.052,
      (back + front - 0.56) / 2,
      w * 1.49,
      0.135,
      front - 0.52 - back,
      0,
      0,
      0,
      0.055,
    );
    for (const side of [-1, 1]) {
      const x = side * w;
      rod(paint, [x * 0.88, deck, front], [x * 0.7, h, front - 0.56], 0.073);
      rod(paint, [x * 0.88, deck, back - 0.31], [x * 0.7, h, back], 0.09);
      rod(dark, [x * 0.89, deck, -0.36], [x * 0.72, h, -0.36], 0.052);
      rod(dark, [x * 0.78, h, back], [x * 0.78, h, front - 0.58], 0.057);
      rod(dark, [x * 0.92, deck, back - 0.3], [x * 0.92, deck, front], 0.055);
      box(
        dark,
        x * 1.08,
        deck + 0.16,
        front - 0.31,
        0.28,
        0.14,
        0.24,
        0,
        0,
        0,
        0.035,
      );
      if (!sport && !tank) {
        box(dark, x * 1.22, deck + 0.37, front - 0.53, 0.27, 0.16, 0.28, 0, 0, 0, 0.035);
        box(silver, x * 1.31, deck + 0.39, front - 0.53, 0.045, 0.073, 0.19, 0, 0, 0, 0.018);
      }
      box(silver, x * 1.006, deck - 0.14, -0.05, 0.035, 0.045, 0.13, 0, 0, 0, 0.012);
    }
    rod(black, [0, deck, front], [0, h, front - 0.55], 0.036);
  }
  for (const side of [-1, 1]) {
    const x = side * w;
    box(dark, x * 0.95, 0.68, 0, 0.23, 0.26, length * 1.77, 0, 0, 0, 0.06);
    box(gunmetal, x * 1.1, 0.52, 0, 0.22, 0.09, 1.88);
    if (!tank) {
      box(paint, x, deck - 0.27, 0, 0.088, 0.47, 1.53, 0, 0, 0, 0.035);
      if (stripe) {
        box(black, x * 1.044, deck - 0.265, -0.38, 0.014, 0.45, 0.62, 0.3);
        if (hi)
          add(
            new T.PlaneGeometry(0.59, 0.36),
            label("07", "#e9e9df"),
            x * 1.054,
            deck - 0.255,
            -0.38,
            0,
            (side * pi) / 2,
          );
        for (let k = 0; k < 3; k++)
          box(
            black,
            x * 1.044,
            deck - 0.265,
            0.16 + k * 0.14,
            0.014,
            0.45,
            0.075,
            0.3,
          );
      }
    }
    if (!sport && !tank) {
      for (let i = 0; i < 2; i++)
        cyl(
          gunmetal,
          x * (0.72 + i * 0.15),
          deck + 0.15,
          -length + 0.46,
          0.072,
          0.73,
          0.18,
        );
    }
    if (hi) {
      for (let j = 0; j < 7; j++)
        box(
          black,
          x * 0.5,
          nose + 0.048 + j * 0.008,
          length - 0.65 - j * 0.085,
          0.43,
          0.046,
          0.044,
          0.19,
        );
      for (let j = 0; j < 4; j++)
        box(gunmetal, x * 0.95, 0.63, -0.47 + j * 0.3, 0.25, 0.1, 0.17);
    }
    for (const frontWheel of [-1, 1])
      if (!tank) {
        const z = frontWheel * (length - 0.73),
          y = r * 2 + 0.09;
        box(dark, x, y, z, 0.71, 0.126, 1.04, 0, 0, 0, 0.05);
        box(paint, x, y + 0.062, z, 0.66, 0.055, 0.94);
        for (const k of [-1, 1]) {
          box(dark, x, y - 0.18, z + k * 0.625, 0.68, 0.135, 0.54, k * 0.84);
          box(paint, x, y - 0.125, z + k * 0.62, 0.64, 0.065, 0.47, k * 0.84);
        }
        rod(silver, [x * 0.66, 0.42, z], [x * 1.14, 1.04, z], 0.065);
      }
    if (tank) box(black, x * 0.89, 0.54, 0, 0.69, 0.94, 4.62, 0, 0, 0, 0.24);
    for (const j of tank
      ? [-2, -1, 0, 1, 2]
      : heavy
        ? [-1, -0.4, 1]
        : [-1, 1]) {
      const wheel = new T.Group();
      wheel.position.set(
        x * (tank ? 0.97 : 1.04),
        r,
        tank ? j * 0.945 : j * (length - 0.73),
      );
      root.add(wheel);
      const k = kit(wheel, hi),
        width = sport ? 0.47 : 0.56;
      k.cyl(rubber, 0, 0, 0, r * 0.955, width, 0, pi / 2, hi ? 40 : 12);
      k.cyl(black, side * width * 0.5, 0, 0, r * 0.74, 0.036, 0, pi / 2);
      k.cyl(gunmetal, side * width * 0.54, 0, 0, r * 0.57, 0.05, 0, pi / 2);
      k.cyl(black, side * width * 0.59, 0, 0, r * 0.478, 0.036, 0, pi / 2);
      if (hi) {
        k.add(
          new T.TorusGeometry(r * 0.78, r * 0.143, 10, 48),
          rubber,
          side * width * 0.4,
          0,
          0,
          0,
          pi / 2,
        );
        k.add(
          new T.TorusGeometry(r * 0.58, 0.021, 6, 42),
          silver,
          side * width * 0.592,
          0,
          0,
          0,
          pi / 2,
        );
        for (let i = 0; i < 36; i++) {
          const a = (pi * i) / 18;
          for (const t of [-1, 1])
            k.box(
              rubber,
              width * t * 0.245,
              Math.cos(a) * r * 0.963,
              Math.sin(a) * r * 0.963,
              width * 0.52,
              0.068,
              r * 0.135,
              a,
              t * 0.22,
              0,
            );
          if (i % 6 === 0) {
            k.box(
              dark,
              side * width * 0.64,
              Math.cos(a) * r * 0.34,
              Math.sin(a) * r * 0.34,
              0.055,
              r * 0.422,
              0.087,
              a,
            );
            k.cyl(
              silver,
              side * width * 0.71,
              Math.cos(a) * r * 0.215,
              Math.sin(a) * r * 0.215,
              0.023,
              0.04,
              0,
              pi / 2,
              6,
            );
          }
        }
        k.cyl(dark, side * width * 0.65, 0, 0, r * 0.17, 0.11, 0, pi / 2, 8);
      }
      batch(wheel);
      wheels.push(wheel);
    }
    // Layered headlight housings and tail lamps
    box(
      black,
      x * 0.661,
      nose - 0.198,
      length - 0.012,
      0.53,
      0.22,
      0.135,
      0,
      side * 0.12,
      0,
      0.045,
    );
    for (let j = 0; j < 2; j++)
      box(
        led,
        x * 0.654,
        nose - 0.162 - j * 0.079,
        length + 0.064,
        0.436,
        0.044,
        0.026,
        0,
        side * 0.12,
      );
    box(red, x * 0.655, deck - 0.24, -length, 0.48, 0.087, 0.058);
    box(
      dark,
      x * 0.67,
      0.654,
      length + 0.036,
      0.71,
      0.197,
      0.219,
      0,
      side * 0.11,
      0,
      0.05,
    );
    if (stripe)
      box(
        dark,
        x * 0.19,
        nose + 0.028,
        length - 0.93,
        0.17,
        0.032,
        1.12,
        (deck - nose) / 1.42,
      );
  }
  box(black, 0, nose - 0.217, length + 0.025, 0.92, 0.319, 0.107);
  for (let j = 0; j < 5; j++)
    box(
      gunmetal,
      0,
      nose - 0.334 + j * 0.056,
      length + 0.096,
      0.855,
      0.026,
      0.029,
    );
  box(dark, 0, 0.61, length + 0.125, 1.64, 0.163, 0.23, 0, 0, 0, 0.045);
  box(gunmetal, 0, 0.475, length + 0.025, 0.95, 0.28, 0.124, 0.64);
  for (const side of [-1, 1]) {
    rod(
      dark,
      [side * 0.63, 0.59, length + 0.23],
      [side * 0.48, nose - 0.038, length + 0.185],
      0.057,
    );
    box(paint, side * 0.51, 0.55, length + 0.266, 0.13, 0.121, 0.069);
  }
  rod(
    dark,
    [-0.5, nose - 0.05, length + 0.18],
    [0.5, nose - 0.05, length + 0.18],
    0.054,
  );
  if (hi || id === 7)
    rod(black, [-0.81, deck, -1.61], [-0.83, h + 0.87, -1.96], 0.018);
  if (id === 0 || heavy) {
    box(dark, 0, h + 0.067, front - 0.61, 1.37, 0.14, 0.16);
    for (let i = -6; i <= 6; i++)
      box(led, i * 0.099, h + 0.07, front - 0.521, 0.077, 0.071, 0.048);
  }
  turret.position.set(0, h + 0.052, heavy ? -1.13 : -0.34);
  const t = kit(turret, hi);
  t.cyl(dark, 0, 0, 0, tank ? 0.87 : 0.409, 0.18);
  t.cyl(gunmetal, 0, 0.159, 0, 0.299, 0.198);
  if (id === 5) {
    for (const j of [-1, 1])
      for (let i = -1; i <= 1; i++) {
        t.cyl(dark, i * 0.441, 0.5 + j * 0.197, 0, 0.208, 1.74, -0.14 + pi / 2);
        t.cyl(black, i * 0.441, 0.62 + j * 0.197, 0.87, 0.16, 0.05, pi / 2);
      }
  } else {
    const scale = tank ? 1.63 : 1;
    t.box(
      tank ? paint : gunmetal,
      0,
      0.362,
      0,
      0.522 * scale,
      0.348 * scale,
      1.09 * scale,
      0,
      0,
      0,
      0.072,
    );
    t.box(black, 0, 0.568, 0, 0.28, 0.107, 0.78);
    t.box(paint, -0.344, 0.347, -0.12, 0.22, 0.267, 0.517);
    t.box(dark, 0.325, 0.36, -0.12, 0.169, 0.328, 0.409);
    t.cyl(dark, 0, 0.39, 1.03 * scale, 0.104 * scale, 1.54 * scale, pi / 2);
    t.cyl(black, 0, 0.39, 1.79 * scale, 0.14 * scale, 0.35, pi / 2);
    for (let i = 0; i < 7; i++)
      t.cyl(
        i === 6 ? paint : gunmetal,
        0,
        0.39,
        0.63 * scale + i * 0.127,
        0.124 * scale,
        0.049,
        pi / 2,
      );
    t.box(red, 0, 0.611, 0.405, 0.132, 0.044, 0.014);
    if (id === 0 || id === 7)
      for (let i of [-1, 1])
        t.cyl(gunmetal, 0.108 * i, 0.36, 1.32, 0.038, 1.09, pi / 2);
  }
  // Rear cooling bank, drive protection, tow hooks and class-specific equipment.
  box(dark, 0, 0.73, -length - 0.016, w * 1.76, 0.32, 0.15, 0, 0, 0, 0.054);
  for (const side of [-1, 1]) {
    box(
      black,
      side * w * 0.66,
      deck - 0.24,
      -length - 0.04,
      0.61,
      0.17,
      0.07,
      0,
      0,
      0,
      0.028,
    );
    for (let i = 0; i < 4; i++)
      box(
        red,
        side * (w * 0.49 + i * 0.106),
        deck - 0.235,
        -length - 0.085,
        0.077,
        0.076,
        0.026,
      );
    cyl(silver, side * 0.71, 0.54, -length - 0.067, 0.106, 0.41, pi / 2);
    cyl(black, side * 0.71, 0.54, -length - 0.28, 0.081, 0.024, pi / 2);
    if (hi) {
      add(
        new T.TorusGeometry(0.082, 0.024, 8, 20),
        paint,
        side * 0.46,
        0.61,
        -length - 0.13,
      );
      for (const z of [-length + 0.8, length - 0.8]) {
        const path = [];
        for (let i = 0; i <= 100; i++)
          path.push(
            new T.Vector3(
              side * 0.86 + 0.075 * Math.sin(i * 0.53),
              r * 0.48 + i * 0.007,
              z + 0.075 * Math.cos(i * 0.53),
            ),
          );
        add(
          new T.TubeGeometry(new T.CatmullRomCurve3(path), 98, 0.018, 6, false),
          paint,
        );
      }
      for (let j = 0; j < 7; j++)
        cyl(
          silver,
          side * w * 1.053,
          0.645,
          -0.66 + j * 0.22,
          0.022,
          0.032,
          0,
          pi / 2,
          6,
        );
      rod(silver, [0.84 * side, 0.57, 1.9], [0.53 * side, 0.44, 2.41], 0.035);
    }
    if (heavy || id === 2) {
      box(
        gunmetal,
        side * 0.77,
        deck + 0.22,
        -length + 0.66,
        0.41,
        0.44,
        1.08,
        0,
        0,
        0,
        0.063,
      );
      for (let i = 0; i < 3; i++)
        box(
          black,
          side * 0.77,
          deck + 0.22,
          -length + 0.27 + i * 0.39,
          0.45,
          0.47,
          0.045,
        );
    }
    if (tank)
      for (let i = 0; i < 23; i++)
        box(gunmetal, side * 1.21, 0.982, -2.19 + i * 0.197, 0.75, 0.11, 0.133);
    if (boat) box(dark, side * 1.29, 0.76, 0, 0.37, 0.46, 4.27, 0, 0, 0, 0.19);
  }
  if (!tank) {
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const z = end * (length - 0.73);
        add(
          new T.TorusGeometry(r * 1.08, 0.055, 7, 28, pi),
          dark,
          side * w * 1.03,
          r,
          z,
          0,
          pi / 2,
        );
      }
  }
  if (sport) {
    box(
      dark,
      0,
      deck + 0.4,
      -length + 0.11,
      2.26,
      0.087,
      0.38,
      -0.21,
      0,
      0,
      0.031,
    );
    for (const side of [-1, 1])
      box(
        gunmetal,
        side * 0.69,
        deck + 0.14,
        -length + 0.11,
        0.06,
        0.57,
        0.17,
        -0.14,
      );
  }
  for (let i = 0; i < 8; i++)
    box(gunmetal, 0, 0.64 + i * 0.042, -length - 0.121, 0.76, 0.019, 0.049);
  if (hi) {
    add(
      new T.PlaneGeometry(0.51, 0.158),
      label("WG 07", "#e1e3da", 512, 156),
      0,
      0.836,
      -length - 0.15,
      0,
      pi,
    );
    for (let i = 0; i < 12; i++)
      t.cyl(
        silver,
        Math.sin((i * pi) / 6) * 0.348,
        0.104,
        Math.cos((i * pi) / 6) * 0.348,
        0.025,
        0.052,
        0,
        0,
        6,
      );
    if (id !== 5) {
      t.cyl(
        black,
        0,
        0.39,
        1.79 * (tank ? 1.63 : 1) + 0.181,
        0.099,
        0.012,
        pi / 2,
      );
      t.box(black, -0.23, 0.62, 0, 0.163, 0.143, 0.39, 0, 0, 0, 0.032);
      t.cyl(led, -0.23, 0.62, 0.207, 0.052, 0.036, pi / 2);
      for (let j = 0; j < 5; j++)
        t.box(black, 0.269, 0.34, 0.23 - j * 0.091, 0.029, 0.13, 0.035);
    }
  }
  batch(turret);
  batch(body);
  root.userData = { body, turret, wheels, r, paint, red, led, glass };
  return root;
}
export function dispose(group) {
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      o.material.map?.dispose();
      o.material.emissiveMap?.dispose();
      o.material.dispose();
    }
  });
}
