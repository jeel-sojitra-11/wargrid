import * as T from "three/webgpu";
import { seed, block, street, distance } from "./drive";
import { quad, flare, shadow, subGeometry } from "./mesh";
import { gull, streetTrim } from "./details";
import { paint } from "./art";

const lit = new T.MeshLambertMaterial({ vertexColors: true });
const matrix = new T.Object3D();
const _dir = new T.Vector3();

// Keep reflective glass and trim independent of each car’s paint.
const carGlassMat = new T.MeshPhysicalMaterial({
  color: 0x0a1524,
  metalness: 0.92,
  roughness: 0.055,
  clearcoat: 1,
  clearcoatRoughness: 0.04,
  envMapIntensity: 1.9,
});
const carMetalMat = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.84,
  roughness: 0.18,
  envMapIntensity: 1.45,
});
const carDarkMat = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.16,
  roughness: 0.72,
});
const carGlowMat = new T.MeshBasicMaterial({ vertexColors: true });
const carBodyMat = () =>
  new T.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.64,
    roughness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.65,
  });

function instances(
  parent,
  geo,
  count,
  mat = lit,
  colored = false,
  fine = false,
) {
  const o = new T.InstancedMesh(geo, mat, count);
  if (fine) o.layers.set(1);
  if (colored) o.setColorAt(0, new T.Color());
  o.frustumCulled = false;
  o.instanceMatrix.setUsage(T.DynamicDrawUsage);
  parent.add(o);
  return (
    i,
    x,
    y,
    z,
    yaw = 0,
    pitch = 0,
    s = 1,
    color = null,
    sY = s,
    sZ = s,
    roll = 0,
  ) => {
    if (i === null) {
      o.count = x;
      o.visible = x > 0;
      if (!o.visible) return;
      o.instanceMatrix.needsUpdate = true;
      if (colored && o.instanceColor) o.instanceColor.needsUpdate = true;
      return;
    }
    matrix.position.set(x, y, z);
    matrix.rotation.set(pitch, yaw, roll, "YXZ");
    matrix.scale.set(s, sY, sZ);
    matrix.updateMatrix();
    o.setMatrixAt(i, matrix.matrix);
    if (colored && color) o.setColorAt(i, color);
  };
}

function vehicleRig(parent, source, count, compact = false) {
  const layers = [
    {
      geo: subGeometry(source, ["body"], true),
      mat: carBodyMat(),
      colored: true,
    },
    { geo: subGeometry(source, ["glass"]), mat: carGlassMat, colored: false },
    {
      geo: subGeometry(
        source,
        compact ? ["silver", "trim"] : ["silver", "rim", "copper", "trim"],
      ),
      mat: carMetalMat,
      colored: false,
    },
    {
      geo: subGeometry(
        source,
        compact ? ["black", "carbon"] : ["black", "carbon", "tire"],
      ),
      mat: carDarkMat,
      colored: false,
    },
    {
      geo: subGeometry(source, ["ice", "red", "bill", "bone", "gold"]),
      mat: carGlowMat,
      colored: false,
    },
  ].filter((l) => l.geo);
  const fns = layers.map((l) =>
    instances(parent, l.geo, count, l.mat, l.colored, l.mat === carMetalMat),
  );
  return (i, x, y, z, yaw, color) => {
    if (i === null) {
      for (const fn of fns) fn(null, x);
      return;
    }
    for (let k = 0; k < fns.length; k++)
      fns[k](i, x, y, z, yaw, 0, 1, k === 0 ? color : null);
  };
}

export function life(parent, lib) {
  const rng = seed(183);
  const birdCount = 36;
  const birdGeo = gull();
  const feathers = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  const birdBodies = instances(
    parent,
    birdGeo.body,
    birdCount,
    feathers,
    false,
    true,
  );
  const wings = instances(
    parent,
    birdGeo.wing,
    birdCount * 2,
    feathers,
    false,
    true,
  );
  const flock = Array.from({ length: birdCount }, (_, i) => ({
    lane: Math.floor(i / 6),
    phase: rng() * Math.PI * 2,
    spread: ((i % 6) - 2.5) * 1.9,
    height: rng() * 3,
    scale: 0.87 + rng() * 0.37,
    frequency: 13 + rng() * 3,
  }));

  const people = Array.from({ length: 156 }, (_, i) => ({
    side: rng() > 0.5 ? 1 : -1,
    x: (i % 2) * block,
    z: (Math.floor(i / 2) % 2) * block,
    a: rng() * 79,
    b: 12.96 + rng() * 1.22,
    speed: 0.72 + rng() * 0.91,
    axis: i % 4 < 2,
    s: 0.84 + rng() * 0.237,
    color: new T.Color(
      [
        0xffbf45, 0x427e93, 0xf04b76, 0x30415f, 0xaccfcf, 0x633c52, 0xacc631,
        0x232235, 0xe2ae97,
      ][i % 9],
    ),
  }));
  // Clothing gets the pedestrian's individual colour.
  for (const g of [lib.walker, lib.walkerArm]) {
    const [start, count] = g.userData.parts.body;
    for (let i = start; i < start + count; i++)
      g.attributes.color.setXYZ(i, 1, 1, 1);
  }
  const [body, arm, leg] = ["walker", "walkerArm", "walkerLeg"].map((name, i) =>
    instances(
      parent,
      lib[name],
      people.length * (i ? 2 : 1),
      lit,
      i !== 2,
      true,
    ),
  );

  // Share the same painted body and glass materials across traffic and race opponents.
  const MAX_VEH = 44;
  const drivers = vehicleRig(parent, lib.gt, 3);
  const coupes = vehicleRig(parent, lib.rs, 24);
  const taxis = vehicleRig(parent, lib.taxi, MAX_VEH, true);
  const vans = vehicleRig(parent, lib.van, MAX_VEH, true);
  const trim = [false, true].map((van) =>
    instances(parent, streetTrim(van), MAX_VEH, carMetalMat, false, true),
  );
  const plateMap = paint(192, 80, (p) => {
    p.fillStyle = "#e8e8d9";
    p.fillRect(0, 0, 192, 80);
    p.fillStyle = "#214635";
    p.textAlign = "center";
    p.font = "bold 19px sans-serif";
    p.fillText("品川  500", 96, 20);
    p.font = "bold 56px Arial";
    p.fillText("12-78", 96, 69);
  });
  const plates = instances(
    parent,
    quad,
    MAX_VEH,
    new T.MeshLambertMaterial({ map: plateMap }),
    false,
    true,
  );
  const tireMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.58,
    envMapIntensity: 1.5,
    side: T.DoubleSide,
  });
  const tires = instances(parent, lib.wheel, MAX_VEH * 4, tireMat, false, true);
  const wheelProxy = new T.CylinderGeometry(1, 1, 1, 10).rotateZ(Math.PI / 2);
  const distantWheels = instances(
    parent,
    wheelProxy,
    MAX_VEH * 4,
    new T.MeshLambertMaterial({ color: 0x14161b }),
  );
  const footShadows = instances(
    parent,
    quad,
    people.length,
    shadow,
    false,
    true,
  );
  const pools = instances(parent, quad, MAX_VEH, shadow.clone());
  const beamsMat = flare.clone();
  beamsMat.opacity = 0.22;
  const beams = instances(parent, quad, MAX_VEH, beamsMat, true);
  const lights = instances(parent, quad, MAX_VEH * 2, flare, true);

  const rivalColors = [0x14d4ff, 0xff8a18, 0xff2965].map((c) => new T.Color(c));
  const taxiColors = [
    0x151822, 0xf7b924, 0x165e48, 0x192d4e, 0xeae4d6, 0x6b1d2e,
  ].map((c) => new T.Color(c));
  const vanColors = [
    0xedf0f5, 0xa8b3c2, 0x3b4f69, 0x2a313d, 0x2c4a3e, 0x5c463c,
  ].map((c) => new T.Color(c));
  const coupeColors = [
    0x1f5ca8, 0x6b7280, 0xc85a2b, 0xf2f4f7, 0x1b4d3e, 0x9e1b32,
  ].map((c) => new T.Color(c));
  const headlight = new T.Color(0xf0fbff).multiplyScalar(2.8);
  const taillight = new T.Color(0xff1e3e);
  const beamColor = new T.Color(0x9bd2f5);

  return (w, t, camera, economical) => {
    const c = w.car;
    camera.getWorldDirection(_dir);
    const fovFactor =
      Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * 1.18;
    const visible = (x, z, r = 4.5) => {
      const dx = x - camera.position.x,
        dz = z - camera.position.z;
      return (
        dx * _dir.x + dz * _dir.z + r >
        Math.abs(dx * _dir.z - dz * _dir.x) / fovFactor
      );
    };

    // Flocks travel along open avenues. Wrap beyond the view, never at a block boundary.
    let birds = 0;
    const wrap = (v, center) =>
      v + Math.round((center - v) / (block * 3)) * block * 3;
    for (const m of flock) {
      const cross = m.lane % 2 === 1;
      const direction = m.lane % 3 === 0 ? 1 : -1;
      const lane = (Math.floor(m.lane / 2) - 1) * block;
      const along =
        (cross ? -24 : 4) + direction * (t * 9 - Math.abs(m.spread));
      const curve = t * 0.56 + m.lane + m.spread * 0.042;
      const lateral = lane + m.spread + Math.sin(curve) * 4.4;
      const x = wrap(cross ? along : lateral, w.source.x) - w.origin.x;
      const z = wrap(cross ? lateral : along, w.source.z) - w.origin.z;
      if (
        !visible(x, z, 1) ||
        Math.hypot(c.x - x, c.z - z) > (economical ? 92 : 140)
      )
        continue;
      const y = 12.6 + m.height + 2 * Math.sin(curve) + (cross ? 2 : 0);
      const turn = 2.46 * Math.cos(curve);
      const yaw = Math.atan2(
        cross ? direction * 9 : turn,
        cross ? turn : direction * 9,
      );
      const pitch = -0.124 * Math.cos(curve);
      const bank = Math.sin(curve) * direction * (cross ? -0.25 : 0.25);
      const effort = T.MathUtils.smoothstep(
        Math.sin(t * 0.91 + m.phase),
        -0.6,
        0.35,
      );
      const flap = 0.12 + Math.sin(t * m.frequency + m.phase) * 0.63 * effort;
      const s = m.scale;
      birdBodies(birds, x, y, z, yaw, pitch, s, null, s, s, bank);
      wings(2 * birds, x, y, z, yaw, pitch, s, null, s, s, bank + flap);
      wings(2 * birds + 1, x, y, z, yaw, pitch, -s, null, s, s, bank - flap);
      birds++;
    }
    birdBodies(null, birds);
    wings(null, birds * 2);

    let walkers = 0;
    for (const p of people) {
      const u = (p.a + t * p.speed) % 162;
      const along = 15 + (u > 81 ? 162 - u : u);
      const cross = p.side * p.b;
      const axis = p.axis;
      const baseX = street(c.x),
        baseZ = street(c.z);
      const x = baseX + (axis ? cross - p.x : along - p.x);
      const z = baseZ + (axis ? along - p.z : cross - p.z);
      if (
        Math.hypot(x - c.x, z - c.z) > (economical ? 45 : 72) ||
        !visible(x, z)
      )
        continue;
      const yaw = (axis ? 0 : Math.PI / 2) + (u > 81 ? Math.PI : 0);
      const k = walkers++,
        phase = (t * p.speed + p.a) * 5.3;
      const y = 0.18 + Math.abs(Math.sin(phase)) * 0.041,
        s = p.s;
      footShadows(
        k,
        x,
        0.194,
        z + 0.24,
        0,
        -Math.PI / 2,
        1.34 * s,
        null,
        2.4 * s,
      );
      body(k, x, y, z, yaw, 0, s, p.color);
      for (let j = 0; j < 2; j++) {
        const side = j * 2 - 1,
          a = Math.sin(phase) * 0.51 * side;
        const dx = side * Math.cos(yaw) * s,
          dz = -side * Math.sin(yaw) * s;
        arm(
          k * 2 + j,
          x + dx * 0.286,
          y + s * 1.38,
          z + dz * 0.286,
          yaw,
          a,
          s,
          p.color,
        );
        leg(
          k * 2 + j,
          x + dx * 0.109,
          y + s * 0.913,
          z + dz * 0.109,
          yaw,
          -a,
          s,
        );
      }
    }
    footShadows(null, walkers);
    body(null, walkers);
    arm(null, walkers * 2);
    leg(null, walkers * 2);

    // Compact visible traffic into each model’s instance buffer.
    let n = 0,
      nTaxi = 0,
      nVan = 0,
      nCoupe = 0,
      nRacer = 0,
      nWheel = 0,
      nProxy = 0,
      nPlate = 0;
    const trimCount = [0, 0];
    const allVehicles = [...w.rivals, ...w.traffic];
    for (let idx = 0; idx < allVehicles.length; idx++) {
      const a = allVehicles[idx];
      const d = distance(c, a);
      if (d > 148 || n >= MAX_VEH || !visible(a.x, a.z)) continue;
      const q = -a.yaw,
        X = Math.cos(q),
        Z = Math.sin(q);
      const racer = a.paint == null;
      const isCoupe = (racer ? idx === 1 : a.paint > 0.78) && nCoupe < 24;
      const isVan = !racer && !isCoupe && a.paint > 0.56;
      if (racer && !isCoupe) {
        drivers(nRacer++, a.x, 0, a.z, q, rivalColors[idx]);
      } else if (isCoupe) {
        coupes(
          nCoupe++,
          a.x,
          0,
          a.z,
          q,
          racer
            ? rivalColors[idx]
            : coupeColors[Math.floor((a.paint * 17) % coupeColors.length)],
        );
      } else if (isVan) {
        vans(
          nVan++,
          a.x,
          0,
          a.z,
          q,
          vanColors[Math.floor((a.paint * 23) % vanColors.length)],
        );
      } else {
        taxis(
          nTaxi++,
          a.x,
          0,
          a.z,
          q,
          taxiColors[Math.floor((a.paint * 19) % taxiColors.length)],
        );
      }
      const compact = !racer && !isCoupe;
      const nearby = d < (economical ? 27 : 46);
      if (compact && nearby) {
        const index = Number(isVan);
        trim[index](trimCount[index]++, a.x, 0, a.z, q);
      }
      // Crisp contact shadow beneath every vehicle
      pools(n, a.x, 0.017, a.z, q, -Math.PI / 2, 5.2, null, 9.2, 1);
      // Warm wet-asphalt headlight beam pool projected ahead of every vehicle
      beams(
        n,
        a.x - Z * 5.2,
        0.029,
        a.z - X * 5.2,
        q,
        -Math.PI / 2,
        3.6,
        beamColor,
        8.4,
        1,
      );
      const rear =
        (camera.position.x - a.x) * Z + (camera.position.z - a.z) * X > 0;
      if (nearby && rear) {
        const offset = compact ? 2.039 : 2.315;
        plates(
          nPlate++,
          a.x + offset * Z,
          compact ? 0.52 : 0.486,
          a.z + offset * X,
          q,
          0,
          0.46,
          null,
          0.19,
        );
      }
      for (let k = 0; k < 4; k++) {
        const side = k % 2 ? 1 : -1;
        const x = side * (compact ? 0.84 : k < 2 ? 0.892 : 0.856);
        const z = compact ? (k < 2 ? 1.249 : -1.249) : k < 2 ? 1.45 : -1.39;
        const radius = compact ? 0.313 : 0.364;
        const wx = a.x + x * X + z * Z,
          wz = a.z - x * Z + z * X;
        if (nearby) {
          tires(
            nWheel++,
            wx,
            radius,
            wz,
            q,
            -a.travel / radius,
            side * (compact ? 0.71 : 1),
            null,
            radius / 0.364,
            radius / 0.364,
          );
        } else {
          distantWheels(
            nProxy++,
            wx,
            radius,
            wz,
            q,
            0,
            compact ? 0.23 : 0.33,
            null,
            radius,
            radius,
          );
        }
        if (k < 2) {
          const l = compact ? (rear ? 2.05 : -2.05) : rear ? 2.33 : -2.33;
          lights(
            n * 2 + k,
            a.x + x * 0.75 * X + l * Z,
            0.7,
            a.z - x * 0.75 * Z + l * X,
            q + (rear ? 0 : Math.PI),
            0,
            rear ? (a.speed < 2 || a.brake ? 1.63 : 0.96) : 1.85,
            rear ? taillight : headlight,
            rear ? 0.96 : 1.05,
            1,
          );
        }
      }
      n++;
    }
    drivers(null, nRacer);
    coupes(null, nCoupe);
    tires(null, nWheel);
    distantWheels(null, nProxy);
    plates(null, nPlate);
    trim.forEach((draw, i) => draw(null, trimCount[i]));
    taxis(null, nTaxi);
    vans(null, nVan);
    pools(null, n);
    beams(null, n);
    lights(null, n * 2);
  };
}
