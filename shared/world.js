import { random, clamp } from "./config.js";
export const road = (x, z) =>
  Math.min(
    Math.abs(x - Math.round(x / 320) * 320),
    Math.abs(z - Math.round(z / 320) * 320),
  ) < 10;
export const river = (z) => -475 + 32 * Math.sin(z / 135);
export const water = (x, z) => Math.abs(x - river(z)) < 26 && !road(x, z);
// Jump pads sit on the right lane of northbound stretches.
export const ramps = [];
for (let x = -640; x <= 640; x += 320)
  for (let z = -800; z <= 800; z += 320) ramps.push({ x: x + 4, z });
export function rampHeight(x, z) {
  const lane = x - Math.round(x / 320) * 320;
  if (Math.abs(lane - 4) > 3.6 || Math.abs(x) > 700) return 0;
  const along = z - Math.floor(z / 320) * 320 - 160;
  return Math.abs(along) < 6 ? (6 - along) * 0.24 : 0;
}
export function height(x, z) {
  const ridge = clamp((Math.abs(x) - 530) / 350, 0, 1);
  return (
    (6 + ridge * 29) * Math.sin(x * 0.012) * Math.cos(z * 0.009) +
    2 * Math.sin(z * 0.026 + x * 0.014) +
    4 * Math.cos(x * 0.007) +
    ridge * 31
  );
}
const rand = random(71023);
export const props = [],
  cells = new Map();
const index = (x, z) => Math.floor(x / 64) * 100 + Math.floor(z / 64);
export function nearby(x, z) {
  const a = [],
    key = index(x, z);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const group = cells.get(key + i * 100 + j);
      if (group) a.push(...group);
    }
  return a;
}
export function blocked(x, z, r = 3) {
  return nearby(x, z).some(
    (o) => Math.abs(o.x - x) < o.w / 2 + r && Math.abs(o.z - z) < o.d / 2 + r,
  );
}
function add(type, x, z, w, h, d) {
  if (road(x, z) || water(x, z) || blocked(x, z, Math.max(w, d) * 0.5 + 1))
    return;
  const o = { type, x, z, w, h, d, id: props.length },
    key = index(x, z);
  props.push(o);
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push(o);
}
for (const [x, z] of [
  [0, 0],
  [320, -320],
  [-320, 320],
  [640, 320],
  [0, 640],
  [-640, -640],
  [-320, -320],
]) {
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      if (!i || !j || rand() < 0.36) continue;
      if (rand() < 0.38) add("cargo", x + i * 30, z + j * 30, 13, 4, 4);
      else
        add(
          "block",
          x + i * 30,
          z + j * 30,
          14 + rand() * 8,
          6 + rand() * 22,
          15 + rand() * 7,
        );
    }
}
for (let i = 0; i < 1750; i++) {
  const x = rand() * 1980 - 990,
    z = rand() * 1980 - 990,
    s = 2 + rand() * 6;
  if (x < -150 && rand() < 0.8) add("pine", x, z, 1.2, s * 2.1, 1.2);
  else if (rand() < 0.4) add("crate", x, z, 2, 2, 2);
  else add("rock", x, z, s, s * 0.76, s);
}
export function spawn(rand, range = 840) {
  for (let i = 0; i < 100; i++) {
    let x = (rand() - 0.5) * 2 * range,
      z = (rand() - 0.5) * 2 * range;
    if (!water(x, z) && !blocked(x, z, 6)) return { x, z };
  }
  return { x: 0, z: 0 };
}
