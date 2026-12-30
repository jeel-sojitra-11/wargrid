import { cars, clamp, dt, angle } from "./config.js";
import { height, road, water, nearby, rampHeight } from "./world.js";
// Four contact patches, in front-left, front-right, rear-left, rear-right order.
// Wheel travel and loads feed the tire forces before integration.
export function contact(p) {
  const map = p.map || "foundry",
    c = cars[p.car],
    half = c.mass > 1.8 ? 2.12 : 1.72;
  const sin = Math.sin(p.yaw),
    cos = Math.cos(p.yaw);
  const floor = height(p.x, p.z, map),
    center = floor + rampHeight(p.x, p.z, map);
  const slopeX = (height(p.x + 1, p.z, map) - height(p.x - 1, p.z, map)) * 0.5;
  const slopeZ = (height(p.x, p.z + 1, map) - height(p.x, p.z - 1, map)) * 0.5;
  let grip = 0,
    grounded = 0,
    front = 0,
    bank = 0,
    grade = 0;
  for (let i = 0; i < 4; i++) {
    const end = i < 2 ? 1 : -1,
      side = i % 2 ? 1 : -1;
    const x = p.x + sin * half * end + cos * side,
      z = p.z - cos * half * end + sin * side;
    const y = height(x, z, map),
      surface = y + rampHeight(x, z, map);
    const plane = center + (x - p.x) * slopeX + (z - p.z) * slopeZ;
    const compression = clamp(
      surface -
        plane -
        Math.max(p.y - center, 0) -
        p.heave -
        p.roll * side +
        p.pitch * end * half,
      -0.24,
      0.24,
    );
    const load = clamp(1 + compression * 3.9 - p.bounce * 0.085, 0, 2);
    const mu = road(x, z, map)
      ? 1.12
      : water(x, z, map)
        ? p.car === 6
          ? 0.96
          : 0.43
        : 0.79;
    grip += mu * load * 0.25;
    front += i < 2 ? load * 0.5 : 0;
    grounded += load > 0.08 ? 0.25 : 0;
    grade += (y * end) / (4 * half);
    bank += y * side * 0.25;
    p.travel[i] = compression;
  }
  return { grip: clamp(grip, 0, 1.2), grounded, front, grade, bank };
}
function spring(p, key, rate, target, k) {
  p[rate] += (k * k * (target - p[key]) - 1.55 * k * p[rate]) * dt;
  p[key] += p[rate] * dt;
}

export function collide(a, b) {
  const dx = a.x - b.x,
    dz = a.z - b.z,
    d = Math.hypot(dx, dz);
  if (d >= 3.9 || Math.abs(a.y - b.y) > 2) return 0;
  const x = d ? dx / d : 1,
    z = d ? dz / d : 0;
  const ia = 1 / cars[a.car].mass,
    ib = 1 / cars[b.car].mass;
  const closing = Math.max(0, (b.vx - a.vx) * x + (b.vz - a.vz) * z);
  const impulse = (closing * 1.23) / (ia + ib);
  for (const [v, inv] of [
    [a, ia],
    [b, -ib],
  ]) {
    const separation = ((3.905 - d) * inv) / (ia + ib);
    v.x += x * separation;
    v.z += z * separation;
    v.vx += x * impulse * inv;
    v.vz += z * impulse * inv;
    v.speed = v.vx * Math.sin(v.yaw) - v.vz * Math.cos(v.yaw);
    v.rollRate = clamp(
      v.rollRate +
        inv * impulse * (x * Math.cos(v.yaw) + z * Math.sin(v.yaw)) * 0.055,
      -4,
      4,
    );
  }
  return closing;
}
export function drive(p, u, event, broken) {
  const map = p.map || "foundry",
    c = cars[p.car],
    wet = water(p.x, p.z, map),
    paved = road(p.x, p.z, map);
  const tire = contact(p);
  const thrust =
    (u.boost && p.boost > 0 && u.gas > 0) ||
    event === 4 ||
    (p.buff > 0 && p.car === 0);
  p.boost = clamp(p.boost + dt * (thrust ? -22 : 7), 0, c.boost);
  const drag = wet && p.car !== 6 ? 0.53 : paved ? 1 : 0.89;
  const limit = c.speed * drag * (thrust ? 1.42 : 1) * (p.emp > 0 ? 0.38 : 1);
  const braking = u.gas * p.speed < 0,
    acc = braking ? c.brake : c.accel * (thrust ? 1.6 : 1);
  const oldSpeed = p.speed;
  const tractionLimit = Math.min(1, tire.grip * 1.17) * tire.grounded;
  p.speed +=
    tractionLimit *
    clamp(
      u.gas * (u.gas >= 0 ? limit : 14) - p.speed,
      -dt * acc,
      dt * (p.speed < 0 ? c.brake : acc),
    ) *
    (u.gas ? 1 : 0.37);
  if (u.slide) p.speed *= 1 - 0.035 * tire.grounded;
  if (Math.abs(p.speed) > 1) p.speed -= 9.81 * tire.grade * dt * tire.grounded;
  const steer =
    (u.slide ? 1.45 : 1) *
    tire.grounded *
    clamp(0.71 + 0.29 * tire.front, 0.55, 1.1);
  p.steer += (u.turn - p.steer) * 0.42;
  const prevYaw = p.yaw;
  p.yaw = angle(
    p.yaw +
      p.steer *
        c.turn *
        dt *
        clamp(p.speed / 6, -1, 1) *
        (1 - (0.38 * Math.abs(p.speed)) / c.speed) *
        steer,
  );
  p.aim = angle(p.aim + clamp(angle(u.aim - p.aim), -dt * 6, dt * 6));
  const sin = Math.sin(p.yaw),
    cos = Math.cos(p.yaw);
  const long = p.vx * sin - p.vz * cos,
    side = p.vx * cos + p.vz * sin;
  const traction = c.grip * tire.grip * tire.grounded;
  const lateral =
    (side - 9.81 * dt * tire.bank * tire.grounded) *
    Math.exp(-traction * dt * (u.slide ? 0.19 : 1.45));
  const forward = long + (p.speed - long) * Math.min(1, traction * dt * 2);
  p.vx = sin * forward + cos * lateral;
  p.vz = -cos * forward + sin * lateral;
  p.slip = lateral;
  p.spin = forward;
  p.airborne = tire.grounded === 0 ? 1 : 0;
  p.drift = u.slide ? 1 : 0;
  const oldRamp = rampHeight(p.x, p.z, map);
  p.x = clamp(p.x + p.vx * dt, -995, 995);
  p.z = clamp(p.z + p.vz * dt, -995, 995);
  let hit = 0;
  const ramp = rampHeight(p.x, p.z, map),
    floor = height(p.x, p.z, map) + ramp;
  if (oldRamp > 2.1 && !ramp && p.vz < -8 && p.y - floor < 3.4)
    p.vy = Math.max(p.vy, -p.vz * 0.28);
  p.vy -= dt * (event === 0 ? 4 : 24);
  p.y += p.vy * dt;
  if (p.y <= floor) {
    if (p.vy < -14) hit = -p.vy;
    if (p.airborne || p.vy < -5) p.bounce += Math.max(-3.5, p.vy * 0.22);
    p.vy = clamp((floor - p.y) / dt - 1, 0, 12);
    p.y = floor;
  }
  for (const o of nearby(p.x, p.z, map)) {
    if (broken.has(o.id) || p.y > floor + o.h) continue;
    const dx = p.x - o.x,
      dz = p.z - o.z,
      w = o.w / 2 + 1.52 - Math.abs(dx),
      d = o.d / 2 + 1.52 - Math.abs(dz);
    if (w <= 0 || d <= 0) continue;
    if (o.type === "crate" && Math.abs(p.speed) > 10) {
      broken.add(o.id);
      p.speed *= 0.92;
      continue;
    }
    if (w < d) {
      p.x += Math.sign(dx || 1) * w;
      hit = Math.max(hit, Math.abs(p.vx));
      p.vx *= -0.3;
    } else {
      p.z += Math.sign(dz || 1) * d;
      hit = Math.max(hit, Math.abs(p.vz));
      p.vz *= -0.3;
    }
    if (hit > 5) p.speed *= -0.26;
  }
  const transfer = (p.speed - oldSpeed) / dt;
  spring(
    p,
    "pitch",
    "pitchRate",
    clamp(-transfer * 0.003, -0.13, 0.16),
    c.spring * 1.5,
  );
  spring(
    p,
    "roll",
    "rollRate",
    clamp(((p.speed * angle(p.yaw - prevYaw)) / dt) * 0.0026, -0.19, 0.19),
    c.spring * 1.25,
  );
  spring(p, "heave", "bounce", -0.035 * (1 - tire.grounded), c.spring * 1.6);
  return hit;
}
