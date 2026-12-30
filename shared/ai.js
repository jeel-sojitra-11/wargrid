import { blank, angle, dist, clamp } from "./config.js";
import { blocked } from "./world.js";
export function think(p, s, rand) {
  const u = blank(),
    t = s.tick / 30,
    zone = s.zone;
  const visible = (q) => q.hp > 0 && q.team !== p.team;
  let nearest,
    range = Infinity;
  for (const q of s.players)
    if (visible(q) && dist(p, q) < range) {
      range = dist(p, q);
      nearest = q;
    }
  const buddy = s.players.find((q) => q.team === p.team && q.hp > 0);
  const combat = range < 108;
  const a = p.team * 2.4 + Math.floor(t / 30) * 1.7;
  const r = Math.min(630, zone.r * 0.72);
  let dest = combat ? nearest : { x: Math.cos(a) * r, z: Math.sin(a) * r };
  if (!combat && buddy !== p && dist(p, buddy) > 80) dest = buddy;
  const hurt = p.hp < 68;
  let best = hurt ? 95 : 40;
  for (const l of s.loot)
    if ((!hurt || l.kind === 0 || l.kind === 3) && dist(p, l) < best) {
      best = dist(p, l);
      dest = l;
    }
  const unsafe = dist(p, zone) > zone.r * 0.82;
  if (unsafe) dest = zone;
  let dir = Math.atan2(dest.x - p.x, p.z - dest.z);
  if (dest === nearest && range < 70)
    dir += Math.sin(t * 0.45 + p.id) > 0 ? 1.32 : -1.32;
  if (hurt && range < 40 && !unsafe) dir += 2;
  const probe = (a) =>
    blocked(p.x + Math.sin(a) * 11, p.z - Math.cos(a) * 11, 3, s.map);
  if (probe(p.yaw)) dir = p.yaw + (probe(p.yaw + 1) ? -1.3 : 1.3);
  u.turn = clamp(angle(dir - p.yaw) * 1.8, -1, 1);
  u.gas = unsafe ? 0.96 : combat ? 0.51 : 0.74;
  if (Math.abs(angle(dir - p.yaw)) > 1) u.gas = 0.4;
  if (t > 3 && Math.abs(p.speed) < 2 && Math.floor(t + p.id) % 4 < 2) {
    u.gas = -1;
    u.turn = -0.9;
  }
  u.boost = unsafe && Math.abs(u.turn) < 0.35;
  u.aim = dir;
  if (combat) {
    const lead = range / 210;
    u.aim =
      Math.atan2(
        nearest.x + nearest.vx * lead - p.x,
        p.z - nearest.z - nearest.vz * lead,
      ) +
      (rand() - 0.5) * [0.66, 0.42, 0.21][s.difficulty];
    u.fire =
      t > 6 &&
      Math.abs(angle(u.aim - p.aim)) < 0.42 &&
      rand() < [0.095, 0.175, 0.46][s.difficulty];
    u.shield = hurt || range < 40;
    u.power = true;
    u.swap = range > 110 && p.gun === 0 && p.swap <= 0 && rand() < 0.1;
  }
  return u;
}
