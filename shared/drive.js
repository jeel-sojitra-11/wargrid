import { cars, clamp, dt, angle } from "./config.js";
import { height, road, water, nearby, rampHeight } from "./world.js";
export function drive(p, u, event, broken) {
  const c = cars[p.car],
    wet = water(p.x, p.z),
    paved = road(p.x, p.z);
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
  p.speed +=
    clamp(
      u.gas * (u.gas >= 0 ? limit : 14) - p.speed,
      -dt * acc,
      dt * (p.speed < 0 ? c.brake : acc),
    ) * (u.gas ? 1 : 0.37);
  if (u.slide) p.speed *= 0.975;
  p.yaw = angle(
    p.yaw +
      u.turn *
        c.turn *
        dt *
        clamp(p.speed / 6, -1, 1) *
        (1 - (0.38 * Math.abs(p.speed)) / c.speed) *
        (u.slide ? 1.62 : 1),
  );
  p.aim = angle(p.aim + clamp(angle(u.aim - p.aim), -dt * 6, dt * 6));
  const traction = clamp(
    c.grip * dt * (u.slide ? 0.16 : wet ? 0.48 : paved ? 1.3 : 0.83),
    0,
    1,
  );
  p.vx += (Math.sin(p.yaw) * p.speed - p.vx) * traction;
  p.vz += (-Math.cos(p.yaw) * p.speed - p.vz) * traction;
  const oldRamp = rampHeight(p.x, p.z);
  p.x = clamp(p.x + p.vx * dt, -995, 995);
  p.z = clamp(p.z + p.vz * dt, -995, 995);
  let hit = 0;
  const ramp = rampHeight(p.x, p.z),
    floor = height(p.x, p.z) + ramp;
  if (oldRamp > 2.1 && !ramp && p.vz < -8 && p.y - floor < 3.4)
    p.vy = Math.max(p.vy, -p.vz * 0.28);
  p.vy -= dt * (event === 0 ? 4 : 24);
  p.y += p.vy * dt;
  if (p.y <= floor) {
    if (p.vy < -14) hit = -p.vy;
    p.vy = clamp((floor - p.y) / dt - 1, 0, 12);
    p.y = floor;
  }
  for (const o of nearby(p.x, p.z)) {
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
  p.pitch = clamp((p.speed - oldSpeed) * 0.03, -0.1, 0.1);
  return hit;
}
