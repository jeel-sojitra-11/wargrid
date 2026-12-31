import * as T from "three/webgpu";
import { seed, block, clamp, roadScale } from "./drive";
import { gantryFace, castShade } from "./infrastructure";
import { paint } from "./art";
import { quad, box, lightMap } from "./mesh";
import { streamedBlocks } from "./blocks";

const gold = new T.Color(0xffbc4b).multiplyScalar(2.8);
const black = 0x161b29;
const twoPi = 2 * Math.PI;

// Printed event graphics live on the track, in the same streamed blocks as
// the roads. Each junction owns the two stretches going east and south.
function decorations(scene) {
  const panel = gantryFace();
  const barrier = new T.MeshBasicMaterial({
    map: paint(1024, 96, (p, w, h) => {
      p.fillStyle = "#202633";
      p.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) {
        p.save();
        p.translate(28 + i * 84, 0);
        p.fillStyle = i % 3 === 0 ? "#ffab2b" : "#dbe4eb";
        p.transform(1, 0, -0.4, 1, 0, 0);
        p.fillRect(0, 0, 36, h);
        p.restore();
      }
      p.fillStyle = "#070a1366";
      p.fillRect(0, 66, w, 30);
      p.fillStyle = "#0e1220";
      p.fillRect(0, 0, w, 7);
    }),
  });
  const steel = new T.MeshStandardMaterial({
    roughness: 0.56,
    metalness: 0.35,
  });
  return streamedBlocks(scene, (b, i, j) => {
    const half = block / 2;
    for (let a = 0; a < 2; a++) {
      const yaw = (a * Math.PI) / 2;
      const at = (x, y, z) =>
        a ? [z - half, y, -x * roadScale - half] : [x * roadScale - half, y, z - half];
      const beam = (color, x, y, z, w, h, d) =>
        b.add(box, steel, color, ...at(x, y, z), w, h, d, yaw);
      const lit = (x, y, z, w, h, d) =>
        b.cube(gold, ...at(x, y, z), w, h, d, yaw);
      const portal =
        (a === 0 ? (j + 2 * i) % 4 === 0 : (i - 2 * j) % 5 === 2) &&
        !(i % 9 === 0 && j % 5 === -2);
      if (portal) {
        const [sx, , sz] = at(0, 0, 15.7);
        castShade(b, sx, sz, 26, 5.6, yaw);
        for (const sign of [-1, 1]) {
          for (const dz of [-0.41, 0.41]) {
            beam(black, sign * 10.96, 4, 14 + dz, 0.29, 8, 0.24);
            beam(0x98a7b3, sign * 10.79, 4, 14 + dz, 0.07, 7.52, 0.28);
          }
          for (let k = 0; k < 7; k++) {
            const z = k % 2 ? 0.41 : -0.41;
            b.beam(
              0x9597a0,
              at(sign * 10.94, k + 0.46, 14 + z),
              at(sign * 10.94, k + 1.46, 14 - z),
              0.063,
            );
          }
          beam(black, sign * 10.94, 0.72, 14, 0.84, 1.34, 1.74);
          lit(sign * 10.94, 1.31, 14, 0.86, 0.07, 1.76);
          // Separate outward-facing panels keep lettering readable in either direction.
          b.add(
            quad,
            panel,
            0xffffff,
            ...at(0, 7.64, 14 + 0.5 * sign),
            21.6 * roadScale,
            2.25,
            1,
            yaw + (sign < 0 ? Math.PI : 0),
          );
        }
        beam(black, 0, 7.64, 14, 22.28 * roadScale, 2.38, 0.9);
        for (const y of [6.47, 8.81])
          beam(0x778592, 0, y, 14, 22.32 * roadScale, 0.13, 1.16);
        for (let k = -3; k <= 3; k++) {
          beam(0x303c48, k * 3, 8.99, 14, 0.21, 0.16, 2.18);
          for (const side of [-1, 1]) {
            beam(black, k * 3, 8.94, 14 + side * 1.07, 0.61, 0.18, 0.42);
            lit(k * 3, 8.836, 14 + side * 1.07, 0.53, 0.035, 0.36);
          }
        }
      }
      for (const side of [-1, 1]) {
        for (const along of [27, 85]) {
          beam(0x58616e, side * 10.78, 0.48, along, 0.48, 0.77, 9.4);
          b.add(
            quad,
            barrier,
            0xffffff,
            ...at(side * 10.52, 0.56, along),
            9.29,
            0.61,
            1,
            yaw - (side * Math.PI) / 2,
          );
          lit(side * 10.79, 0.896, along, 0.41, 0.065, 9.41);
          for (const dz of [-4.56, 0, 4.56])
            beam(black, side * 10.78, 0.53, along + dz, 0.51, 0.9, 0.086);
        }
      }
    }
  });
}

const palette = [
  [0xffb83d, 0xfff2ba],
  [0xff3458, 0xffcca3],
  [0x29caff, 0xf8e1ff],
  [0xffad3d, 0xff5e34],
  [0xb674ff, 0xffcef5],
  [0x37ffb4, 0xffffd3],
].map((pair) => pair.map((hex) => new T.Color(hex)));

// Constant-size instance buffers cover the ascending comets, bursting shells
// and falling embers. All positions are evaluated in metres from launch time.
export function newYear(scene) {
  const dress = decorations(scene);
  const rng = seed(2027);
  const shells = [];
  const material = new T.MeshBasicMaterial({
    map: lightMap,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sparks = new T.InstancedMesh(quad, material, 2800);
  sparks.name = "New Year's Eve fireworks";
  sparks.frustumCulled = false;
  sparks.setColorAt(0, gold);
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sparks.instanceColor.setUsage(T.DynamicDrawUsage);
  scene.add(sparks);

  // Uniform solid-angle distribution with a smaller, contrasting inner bloom.
  const stars = Array.from({ length: 116 }, (_, i) => {
    const theta = rng() * twoPi,
      h = 2 * rng() - 1;
    const speed = (i % 4 === 0 ? 0.55 : 1) * (0.83 + rng() * 0.24);
    const horizontal = Math.sqrt(1 - h * h) * speed;
    return {
      x: Math.cos(theta) * horizontal,
      y: h * speed,
      z: Math.sin(theta) * horizontal,
      life: 1.55 + rng() * 1.25,
      phase: rng() * twoPi,
      inner: i % 4 === 0,
    };
  });
  const right = new T.Vector3(),
    up = new T.Vector3(),
    forward = new T.Vector3();
  const matrix = new T.Matrix4(),
    rgb = new T.Color();
  const start = new T.Vector3(),
    end = new T.Vector3(),
    delta = new T.Vector3();
  const across = new T.Vector3(),
    along = new T.Vector3();
  const white = new T.Color(0xfff2ce);
  let count = 0,
    next = 0,
    sequence = 0;
  function stroke(from, to, width, color, energy) {
    if (energy < 0.018 || count >= sparks.instanceMatrix.count) return;
    delta.subVectors(to, from);
    const dx = right.dot(delta),
      dy = up.dot(delta);
    const length = Math.sqrt(dx * dx + dy * dy);
    const x = length > 0.001 ? dx / length : 0,
      y = length > 0.001 ? dy / length : 1;
    across
      .copy(right)
      .multiplyScalar(y * width)
      .addScaledVector(up, -x * width);
    along
      .copy(up)
      .multiplyScalar(y)
      .addScaledVector(right, x)
      .multiplyScalar(length * 1.7 + width);
    matrix.makeBasis(across, along, forward);
    matrix.setPosition(
      (from.x + to.x) * 0.5,
      (from.y + to.y) * 0.5,
      (from.z + to.z) * 0.5,
    );
    sparks.setMatrixAt(count, matrix);
    sparks.setColorAt(count++, rgb.copy(color).multiplyScalar(energy));
  }
  function launch(t, offset, height, size, theme) {
    const angle = Math.atan2(-forward.x, forward.z) + offset;
    const range = 232 + 85 * rng();
    const distance = range + 1.7 * speed;
    shells.push({
      t,
      x: cameraX + Math.sin(angle) * distance,
      z: cameraZ - Math.cos(angle) * distance,
      y: height * range,
      size: size * range,
      colors: palette[theme],
      sounded: false,
    });
  }
  function position(p, s, star, age, scale) {
    // Velocity decays with drag. Gravity curves each tail independently.
    const radius = scale * (1 - Math.exp(-age * 1.86));
    return p.set(
      s.x - originX + star.x * radius + age * 1.9,
      s.y + star.y * radius - 4.3 * age * age,
      s.z - originZ + star.z * radius,
    );
  }
  let cameraX, cameraZ, originX, originZ, speed;
  return (view, state, camera) => {
    dress(view);
    const t = state.t;
    speed = Math.max(0, view.car.v);
    originX = view.origin.x;
    originZ = view.origin.z;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    forward.setFromMatrixColumn(camera.matrixWorld, 2);
    const x = camera.position.x + originX,
      z = camera.position.z + originZ;
    if (cameraX === undefined || Math.hypot(x - cameraX, z - cameraZ) > 90) {
      shells.length = 0;
      cameraX = x;
      cameraZ = z;
      launch(t - 1.16, -0.185, 0.346, 0.104, 1);
      launch(t - 0.32, 0.07, 0.329, 0.144, 0);
      next = t + 0.84;
    }
    cameraX = x;
    cameraZ = z;
    if (t + 1.05 >= next) {
      const offset = (sequence % 2 ? -1 : 1) * (0.05 + rng() * 0.38);
      launch(
        next,
        offset,
        0.205 + rng() * 0.127,
        0.104 + 0.055 * rng(),
        (sequence + 2) % palette.length,
      );
      if (sequence % 4 === 2)
        launch(next + 0.22, -offset * 0.75, 0.26, 0.103, 0);
      next += 0.88 + rng() * 0.46;
      sequence++;
    }
    count = 0;
    for (let k = shells.length - 1; k >= 0; k--) {
      const s = shells[k],
        age = t - s.t;
      if (age > 2.85) {
        shells.splice(k, 1);
        continue;
      }
      if (age < -1.05) continue;
      if (!s.sounded && age * 343 >= Math.hypot(x - s.x, z - s.z, s.y)) {
        s.sounded = true;
        if (t > 1) state.salute = (state.salute || 0) + 1;
      }
      if (age < 0) {
        const height = s.y * (1 + age / 1.05);
        end.set(s.x - originX, height, s.z - originZ);
        stroke(end, end, 4.8, white, 9);
        for (let i = 0; i < 15; i++) {
          start.copy(end);
          end.x -= 0.12;
          end.y -= 1.92;
          stroke(start, end, 1.8, white, 4.1 * (1 - i / 15) ** 2);
        }
        continue;
      }
      end.set(s.x - originX, s.y, s.z - originZ);
      stroke(end, end, 19 + age * 22, white, 8 * Math.exp(-14 * age));
      stroke(
        end,
        end,
        s.size * 2.65,
        s.colors[0],
        0.89 * Math.exp(-age * 1.65),
      );
      const limit = state.economical ? 68 : stars.length;
      for (let j = 0; j < limit; j++) {
        const star = stars[j],
          life = star.life - age;
        if (life <= 0) continue;
        const color = s.colors[star.inner ? 1 : 0];
        const power =
          clamp(life * 1.55, 0, 1) *
          (0.79 + 0.21 * Math.sin(22 * age + star.phase));
        position(end, s, star, age, s.size);
        stroke(end, end, 3.55, color, power * 11);
        const tail = state.economical ? 2 : 4;
        for (let i = 0; i < tail; i++) {
          const lag = ((i + 1) * Math.min(age, 0.31 + age * 0.18)) / tail;
          start.copy(end);
          position(end, s, star, age - lag, s.size);
          stroke(
            start,
            end,
            2.42 - i * 0.22,
            color,
            power * (1 - i / tail) ** 1.6 * 7,
          );
        }
      }
    }
    sparks.count = count;
    sparks.instanceMatrix.needsUpdate = true;
    sparks.instanceColor.needsUpdate = true;
  };
}
