import {
  blank,
  dt,
  dist,
  angle,
  clamp,
  random,
  cars,
  guns,
  mag,
  items,
  shifts,
  modes,
} from "./config.js";
import { drive, collide } from "./drive.js";
import { think } from "./ai.js";
import { spawn, nearby, road, height, blocked } from "./world.js";
const names =
  "Cinder Rift Ghost Orion Fang Bolt Raptor Ember Rook Flint BoltX Dune Zephyr Talon Volt Comet".split(
    " ",
  );
export function createGame({
  seed = Date.now(),
  mode = "Solo",
  map = "foundry",
  people = [],
  difficulty = 1,
  duration = 360,
} = {}) {
  const rand = random(seed),
    players = [],
    size = modes[mode];
  const zone = { x: 0, z: 0, r: 1110, next: 740, wait: 35 };
  const s = {
    players,
    zone,
    mode,
    map,
    difficulty,
    duration,
    tick: 0,
    shots: [],
    loot: [],
    feed: [],
    broken: new Set(),
    marks: {},
    winner: null,
    event: -1,
    upcoming: Math.floor(rand() * shifts.length),
    shift: 22,
    seed,
    serial: 0,
    fx: [],
  };
  for (let i = 0; i < 16; i++) {
    const user = people[i],
      car = user?.car ?? Math.floor(rand() * 8),
      c = cars[car];
    const team = Math.floor(i / size),
      leader = players[team * size];
    let point;
    for (let j = 0; j < 80; j++) {
      point = spawn(rand, 600, map);
      if (leader)
        point = {
          x: leader.x + rand() * 48 - 24,
          z: leader.z + rand() * 48 - 24,
        };
      else if (i === size)
        point = { x: players[0].x + rand() * 100 - 50, z: players[0].z - 102 };
      if (
        !blocked(point.x, point.z, 4, map) &&
        players.every((p) => dist(p, point) > (p.team === team ? 9 : 74))
      )
        break;
    }
    const { x, z } = point,
      yaw = i === 0 ? 0 : Math.atan2(-x, z);
    const p = {
      id: i,
      team,
      name: user?.name ?? names[i],
      bot: !user,
      car,
      color: user?.color ?? i % 6,
      stripe: user?.stripe ?? true,
      map,
      x,
      z,
      y: height(x, z, map),
      yaw,
      aim: yaw,
      speed: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      pitch: 0,
      roll: 0,
      heave: 0,
      pitchRate: 0,
      rollRate: 0,
      bounce: 0,
      steer: 0,
      spin: 0,
      slip: 0,
      airborne: 0,
      drift: 0,
      travel: [0, 0, 0, 0],
      hp: c.hp,
      armor: c.armor,
      boost: c.boost,
      gun: c.gun,
      heat: 0,
      reload: 0,
      fire: 0,
      swap: 0,
      shield: 0,
      cool: 0,
      emp: 0,
      cores: 1,
      buff: 0,
      kills: 0,
      damage: 0,
      hits: 0,
      pickups: 0,
      mod: 0,
      hit: 0,
      source: 0,
      notify: "",
      notice: 0,
    };
    p.ammo = mag(p);
    players.push(p);
  }
  for (let i = 0; i < 186; i++)
    s.loot.push({ ...spawn(rand, 800, map), kind: i % items.length, id: i });
  for (const p of players)
    s.loot.push({
      x: p.x + Math.sin(p.yaw) * 20,
      z: p.z - Math.cos(p.yaw) * 20,
      kind: 6,
      id: s.loot.length,
    });
  return s;
}
function effect(s, p, type) {
  s.fx.push({
    id: ++s.serial,
    x: p.x,
    z: p.z,
    y: p.y ?? height(p.x, p.z, s.map),
    type,
    tick: s.tick,
  });
}
export function damage(s, p, n, by, storm = false) {
  if (p.hp <= 0 || (by && by.team === p.team)) return;
  if (!storm) {
    if (p.shield > 0) return;
    n *= 1.06 - cars[p.car].mass * 0.06;
    const absorb = Math.min(n * 0.7, p.armor);
    p.armor -= absorb;
    n -= absorb;
    if (by) {
      by.damage += Math.min(n, p.hp) + absorb;
      by.hits++;
      p.source = Math.atan2(by.x - p.x, p.z - by.z);
    }
    p.hit = 0.35;
  }
  p.hp = Math.max(0, p.hp - n);
  if (!p.hp) {
    if (by) by.kills++;
    p.rank =
      new Set(s.players.filter((q) => q.hp > 0).map((q) => q.team)).size + 1;
    effect(s, p, "blast");
    s.feed.unshift({
      a: by?.id ?? (storm ? "Storm" : "Impact"),
      b: p.id,
      tick: s.tick,
    });
    s.feed.length = Math.min(s.feed.length, 5);
  }
}
function pickup(s, p, l) {
  const c = cars[p.car];
  switch (l.kind) {
    case 0:
      p.hp = Math.min(c.hp, p.hp + 70);
      break;
    case 1:
      p.ammo = mag(p);
      p.reload = p.heat = 0;
      break;
    case 2:
      p.armor = Math.min(c.armor + 50, p.armor + 50);
      break;
    case 3:
      p.shield = 6;
      break;
    case 4:
      p.boost = c.boost;
      break;
    case 5:
      p.mod = Math.min(p.mod + 1, 3);
      break;
    case 6:
      p.cores = Math.min(4, p.cores + 1);
      break;
    case 7:
      p.cool = p.emp = 0;
      p.cores++;
      break;
  }
  p.pickups++;
  p.notice = 2;
  p.notify = items[l.kind];
  effect(s, l, "loot");
}
function abilities(s, p, u) {
  if (p.emp > 0) return;
  if (u.shield && p.cool <= 0) {
    p.shield = 4;
    p.cool = 28;
    effect(s, p, "shield");
  }
  if (u.power && p.cores > 0 && !p.buff) {
    p.cores--;
    p.buff = 7;
    if (p.car === 1 || p.car === 4) p.shield = p.car === 1 ? 5 : 7;
    if (p.car === 2 || p.car === 6) p.hp = Math.min(cars[p.car].hp, p.hp + 55);
    if (p.car === 6) p.boost = cars[p.car].boost;
    if (p.car === 3 || p.car === 7)
      for (const q of s.players)
        if (p.team !== q.team && dist(p, q) < 65) {
          if (p.car === 3) damage(s, q, 27, p);
          else q.emp = 5;
        }
    p.notify = cars[p.car].skill;
    p.notice = 2;
    effect(s, p, "power");
  }
}
function shoot(s, p, u) {
  if (u.swap && !p.swap && !p.reload) {
    p.swap = 0.6;
    p.gun = (p.gun + 1) % guns.length;
    p.ammo = 0;
    p.reload = 1;
  }
  if (p.reload || p.emp > 0) return;
  if (u.reload && p.ammo < mag(p)) {
    p.reload = 1.65;
    return;
  }
  if (!u.fire || p.fire) return;
  const [, dmg, cd, , speed, heat] = guns[p.gun];
  let yaw = p.aim,
    best = 0.075;
  for (const q of s.players)
    if (q.team !== p.team && q.hp > 0 && dist(q, p) < 190) {
      const t = dist(q, p) / speed;
      const aim = Math.atan2(q.x + q.vx * t - p.x, p.z - q.z - q.vz * t);
      const off = Math.min(
        Math.abs(angle(aim - p.aim)),
        Math.abs(angle(Math.atan2(q.x - p.x, p.z - q.z) - p.aim)),
      );
      if (off < best) {
        best = off;
        yaw = aim;
      }
    }
  p.fire = cd * (p.buff && p.car === 5 ? 0.52 : 1);
  p.ammo--;
  p.heat += heat;
  if (p.heat >= 100 || p.ammo <= 0) p.reload = 1.65;
  const vx = Math.sin(yaw) * speed,
    vz = -Math.cos(yaw) * speed;
  s.shots.push({
    x: p.x,
    z: p.z,
    y: p.y + 1.6,
    vx,
    vz,
    ttl: 1.55,
    by: p.id,
    gun: p.gun,
    dmg: dmg * (1 + p.mod * 0.12),
    id: ++s.serial,
  });
}
function ballistics(s) {
  s.shots = s.shots.filter((b) => {
    const origin = s.players[b.by];
    // Substep fast shots to avoid tunneling through cars or cover.
    for (let j = 0; j < 4; j++) {
      b.x += (b.vx * dt) / 4;
      b.z += (b.vz * dt) / 4;
      b.y = height(b.x, b.z, s.map) + 1.6;
      if (
        nearby(b.x, b.z, s.map).some(
          (o) =>
            !s.broken.has(o.id) &&
            Math.abs(b.x - o.x) < o.w / 2 &&
            Math.abs(b.z - o.z) < o.d / 2 &&
            o.h > 1.5,
        )
      ) {
        effect(s, b, "hit");
        return false;
      }
      for (const q of s.players)
        if (
          q.hp &&
          q.team !== origin.team &&
          Math.abs(q.x - b.x) < 3 &&
          dist(q, b) < 2.85 &&
          q.y < b.y + 1.5
        ) {
          damage(s, q, b.dmg, origin);
          effect(s, b, "hit");
          return false;
        }
    }
    b.ttl -= dt;
    return b.ttl > 0;
  });
}
function environment(s, rand) {
  const t = s.tick * dt,
    phase = (t / s.duration) * 6,
    stage = Math.floor(phase),
    f = phase - stage;
  const radii = [1110, 740, 484, 286, 158, 74, 0],
    z = s.zone;
  z.next = radii[stage + 1] ?? 0;
  z.r =
    (radii[stage] ?? 0) +
    (z.next - (radii[stage] ?? 0)) * clamp((f - 0.48) / 0.52, 0, 1);
  z.closing = f >= 0.48;
  z.wait = Math.ceil((((f < 0.48 ? 0.48 : 1) - f) * s.duration) / 6);
  s.shift -= dt;
  if (s.shift <= 0) {
    if (s.event < 0) {
      s.event = s.upcoming;
      s.shift = 19;
      const pt = spawn(rand, Math.min(450, z.r * 0.55), s.map);
      s.beacon = s.event === 5 ? { x: -260, z: 0 } : pt;
      if (s.event === 8)
        for (let i = 0; i < 18; i++)
          s.loot.push({
            ...spawn(rand, z.r * 0.45, s.map),
            kind: 6,
            id: ++s.serial + 500,
          });
    } else {
      s.event = -1;
      s.shift = 23;
      s.upcoming = (s.upcoming + 1 + Math.floor(rand() * 8)) % 9;
      s.beacon = null;
    }
  }
  if (s.event === 5) s.beacon.x += dt * 26;
}
export function tick(s, inputs = []) {
  if (s.winner !== null) return;
  const rand = random(s.seed + s.tick * 13337);
  s.tick++;
  s.fx = s.fx.filter((e) => s.tick - e.tick < 32);
  environment(s, rand);
  for (const p of s.players) {
    if (!p.hp) continue;
    if (p.bot && (!p.ai || (s.tick + p.id) % 6 === 0)) p.ai = think(p, s, rand);
    const u = p.bot ? p.ai : inputs[p.id] || blank();
    for (const key of [
      "shield",
      "cool",
      "fire",
      "emp",
      "buff",
      "hit",
      "notice",
      "swap",
    ])
      p[key] = Math.max(0, p[key] - dt);
    if (p.reload) {
      p.reload = Math.max(0, p.reload - dt);
      if (!p.reload) {
        p.ammo = mag(p);
        p.heat = 0;
      }
    }
    p.heat = Math.max(0, p.heat - dt * 22);
    const impact = drive(p, u, s.event, s.broken);
    if (impact > 16) {
      damage(s, p, Math.min(65, (impact - 12) ** 2 * 0.024));
      effect(s, p, "crash");
    }
    for (const q of s.players) {
      if (q.id >= p.id || !q.hp || !p.hp || Math.abs(q.x - p.x) > 4) continue;
      const v = collide(p, q);
      if (v > 10) {
        const energy = Math.min((v - 9) ** 2 * 0.0085, 60);
        damage(s, p, energy * cars[q.car].mass, q);
        damage(s, q, energy * cars[p.car].mass, p);
        effect(s, p, "crash");
      }
    }
    if (dist(p, s.zone) > s.zone.r || s.zone.r === 0)
      damage(
        s,
        p,
        dt * (s.zone.r === 0 ? 55 : 3 + ((s.tick * dt) / s.duration) * 14),
        null,
        true,
      );
    if (!p.hp) continue;
    if (s.event === 2) p.boost = Math.max(0, p.boost - dt * 15);
    if (s.event === 3 && road(p.x, p.z, s.map)) p.boost = cars[p.car].boost;
    if (s.event === 7 && Math.abs(p.x - 45) < 2 && Math.abs(p.z) < 110) {
      p.speed *= -0.6;
      p.x += p.x > 45 ? 3 : -3;
    }
    if (
      (s.event === 5 || s.event === 6) &&
      dist(p, s.beacon) < 16 &&
      s.tick % 30 === 0
    ) {
      pickup(s, p, {
        ...s.beacon,
        kind: s.event === 5 ? (s.tick / 30) % 6 : 6,
      });
    }
    if ((s.tick + p.id) % 3 === 0)
      for (let i = s.loot.length - 1; i >= 0; i--) {
        const l = s.loot[i];
        if (Math.abs(l.x - p.x) < 5 && dist(l, p) < 5) {
          pickup(s, p, l);
          s.loot.splice(i, 1);
        }
      }
    abilities(s, p, u);
    shoot(s, p, u);
  }
  ballistics(s);
  const alive = new Set(s.players.filter((p) => p.hp > 0).map((p) => p.team));
  if (alive.size <= 1) s.winner = alive.values().next().value ?? -1;
}
