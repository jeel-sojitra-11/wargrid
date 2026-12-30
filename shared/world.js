import { random, clamp, maps } from "./config.js";

const foundryRoad = (x, z) =>
  Math.min(
    Math.abs(x - Math.round(x / 320) * 320),
    Math.abs(z - Math.round(z / 320) * 320),
  ) < 10;

const profiles = {
  foundry: {
    seed: 71023,
    road: foundryRoad,
    river: (z) => -475 + 32 * Math.sin(z / 135),
    height(x, z) {
      const ridge = clamp((Math.abs(x) - 530) / 350, 0, 1);
      return (
        (6 + ridge * 29) * Math.sin(x * 0.012) * Math.cos(z * 0.009) +
        2 * Math.sin(z * 0.026 + x * 0.014) +
        4 * Math.cos(x * 0.007) +
        ridge * 31
      );
    },
  },
  alpine: {
    seed: 31891,
    road(x, z) {
      const switchback = Math.abs(
          x - 235 * Math.sin(z / 275) - 55 * Math.sin(z / 97),
        ),
        crossPass = Math.abs(z - 200 * Math.sin(x / 310));
      return (
        Math.min(foundryRoad(x, z) ? 9 : Infinity, switchback, crossPass) < 10
      );
    },
    river: (z) => 405 + 78 * Math.sin(z / 205) + 0.085 * z,
    height(x, z) {
      const ridge = clamp((Math.abs(x * 0.76 + z * 0.42) - 260) / 690, 0, 1);
      return (
        12 +
        18 * Math.sin(x * 0.006) * Math.cos(z * 0.007) +
        11 * Math.sin(z * 0.013 + x * 0.01) +
        ridge * 68 +
        7 * Math.cos(x * 0.019 + z * 0.005)
      );
    },
  },
  blackglass: {
    seed: 92207,
    road(x, z) {
      const ring = Math.abs(Math.hypot(x, z) - 470),
        causeway = Math.abs(x - 250 * Math.sin(z / 320) - 45);
      return Math.min(foundryRoad(x, z) ? 9 : Infinity, ring, causeway) < 11;
    },
    river: (z) => -470 + 46 * Math.sin(z / 178) - 0.055 * z,
    height(x, z) {
      const caldera = Math.hypot(x + 170, z - 95),
        ridge = clamp((Math.abs(x + z * 0.23) - 500) / 440, 0, 1);
      return (
        9 +
        10 * Math.sin(x * 0.009) * Math.cos(z * 0.008) +
        5 * Math.sin(z * 0.022 + x * 0.011) +
        ridge * 31 +
        18 * Math.exp(-((caldera - 365) ** 2) / 46000)
      );
    },
  },
};

function createWorld(id) {
  const profile = profiles[id] || profiles.foundry,
    rand = random(profile.seed),
    props = [],
    cells = new Map(),
    index = (x, z) => Math.floor(x / 64) * 100 + Math.floor(z / 64);
  const river = profile.river,
    road = profile.road,
    height = profile.height,
    water = (x, z) => Math.abs(x - river(z)) < 26 && !road(x, z);

  function nearby(x, z) {
    const a = [],
      key = index(x, z);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const group = cells.get(key + i * 100 + j);
        if (group) a.push(...group);
      }
    return a;
  }
  function blocked(x, z, r = 3) {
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
  function spawn(rand, range = 840) {
    for (let i = 0; i < 100; i++) {
      const x = (rand() - 0.5) * 2 * range,
        z = (rand() - 0.5) * 2 * range;
      if (!water(x, z) && !blocked(x, z, 6)) return { x, z };
    }
    return { x: 0, z: 0 };
  }

  if (id === "foundry") {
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
  } else if (id === "alpine") {
    for (let x = -720; x <= 720; x += 240)
      for (let z = -720; z <= 720; z += 240)
        for (let i = 0; i < 5; i++) {
          const a = x + rand() * 120 - 60,
            b = z + rand() * 120 - 60;
          if (rand() < 0.77) add("pine", a, b, 1.2, 8 + rand() * 11, 1.2);
          else
            add("rock", a, b, 5 + rand() * 12, 4 + rand() * 7, 5 + rand() * 12);
        }
  }
  for (let i = 0; i < 1750; i++) {
    const x = rand() * 1980 - 990,
      z = rand() * 1980 - 990,
      s = 2 + rand() * 6;
    if (id === "foundry") {
      if (x < -150 && rand() < 0.8) add("pine", x, z, 1.2, s * 2.1, 1.2);
      else if (rand() < 0.4) add("crate", x, z, 2, 2, 2);
      else add("rock", x, z, s, s * 0.76, s);
    } else if (id === "alpine") {
      if (rand() < 0.69) add("pine", x, z, 1.2, s * 2.2, 1.2);
      else add("rock", x, z, s * 1.8, s * 1.25, s * 1.8);
    } else if (rand() < 0.58) {
      add("rock", x, z, s * 2.1, s * 1.34, s * 1.8);
    } else if (rand() < 0.55) {
      add("cargo", x, z, 10 + rand() * 8, 3 + rand() * 4, 6 + rand() * 5);
    } else {
      add("crate", x, z, 2.4, 2.4, 2.4);
    }
  }

  const ramps = [];
  for (let x = -640; x <= 640; x += 320)
    for (let z = -800; z <= 800; z += 320) ramps.push({ x: x + 4, z });

  return {
    props,
    ramps,
    cells,
    nearby,
    blocked,
    spawn,
    height,
    road,
    river,
    water,
  };
}

const worlds = new Map(maps.map(({ id }) => [id, createWorld(id)]));
export const worldFor = (id = "foundry") =>
  worlds.get(id) || worlds.get("foundry");
export const props = worldFor().props;
export const ramps = worldFor().ramps;
export const road = (x, z, id) => worldFor(id).road(x, z);
export const river = (z, id) => worldFor(id).river(z);
export const water = (x, z, id) => worldFor(id).water(x, z);
export const height = (x, z, id) => worldFor(id).height(x, z);
export const nearby = (x, z, id) => worldFor(id).nearby(x, z);
export const blocked = (x, z, r = 3, id) => worldFor(id).blocked(x, z, r);
export const spawn = (rand, range = 840, id) => worldFor(id).spawn(rand, range);
export const rampsFor = (id) => worldFor(id).ramps;

export function rampHeight(x, z, id) {
  const lane = x - Math.round(x / 320) * 320;
  if (Math.abs(lane - 4) > 3.6 || Math.abs(x) > 700) return 0;
  const along = z - Math.floor(z / 320) * 320 - 160;
  return Math.abs(along) < 6 ? (6 - along) * 0.24 : 0;
}
