import { modes, cars, paints, maps, clamp, blank, dist } from "./config.js";
export const cleanName = (name) =>
  typeof name === "string"
    ? name
        .replace(/[^a-zA-Z0-9_ -]/g, "")
        .trim()
        .slice(0, 15)
    : "";
export const validCode = (code) =>
  typeof code === "string" && /^[A-F0-9]{6}$/.test(code);
export function selection(d) {
  const map = d?.map ?? "foundry";
  if (
    !d ||
    typeof d.mode !== "string" ||
    !Object.hasOwn(modes, d.mode) ||
    !Number.isInteger(d.car) ||
    !cars[d.car] ||
    !Number.isInteger(d.color) ||
    !paints[d.color] ||
    !maps.some((candidate) => candidate.id === map) ||
    !cleanName(d.name)
  )
    return null;
  return {
    mode: d.mode,
    map,
    car: d.car,
    color: d.color,
    name: cleanName(d.name),
    stripe: !!d.stripe,
  };
}
export function controls(d) {
  if (!d || !Number.isSafeInteger(d.seq) || d.seq < 0 || d.seq > 1e9)
    return null;
  const u = blank();
  for (const key of Object.keys(u)) {
    const v = d[key];
    if (typeof u[key] === "boolean") {
      if (typeof v !== "boolean") return null;
    } else if (!Number.isFinite(v) || Math.abs(v) > (key === "aim" ? 3.142 : 1))
      return null;
    u[key] = v;
  }
  u.seq = d.seq;
  return u;
}
export const fields =
  "id hp armor kills damage hits pickups x z y yaw aim speed vx vz gun ammo fire reload heat shield boost buff cores cool emp hit source notice notify mod rank pitch roll heave steer spin slip airborne drift vy pitchRate rollRate bounce travel".split(
    " ",
  );
export const round = (n) =>
  typeof n === "number" ? Math.round(n * 1000) / 1000 : n;
export function roster(s) {
  return s.players.map(({ id, name, car, color, stripe, team, bot }) => ({
    id,
    name,
    car,
    color,
    stripe,
    team,
    bot,
  }));
}
export function focus(s, id) {
  const me = s.players[id];
  return me.hp
    ? me
    : s.players.find((p) => p.hp && p.team === me.team) ||
        s.players.find((p) => p.hp) ||
        me;
}
export function snapshot(s, id, seq) {
  const { tick, zone, event, shift, upcoming, winner, beacon, feed, mode, map } =
    s;
  const eye = focus(s, id);
  const local = (o) => dist(o, eye) < (event === 1 ? 130 : 350);
  return {
    tick,
    zone,
    event,
    shift: round(shift),
    upcoming,
    winner,
    beacon,
    feed,
    mode,
    map,
    seq,
    players: s.players.map((p) =>
      fields
        .slice(
          0,
          p.id === id || p.team === eye.team || local(p) ? fields.length : 7,
        )
        .map((k) => (k === "travel" ? p[k].map(round) : round(p[k]))),
    ),
    shots: s.shots
      .filter(local)
      .map(({ x, z, y, vx, vz, gun, id, by }) =>
        [x, z, y, vx, vz, gun, id, by].map(round),
      ),
    loot: s.loot
      .filter(local)
      .map((l) => [round(l.x), round(l.z), l.kind, l.id]),
    fx: s.fx.filter(local),
    broken: [...s.broken],
    marks: s.marks[eye.team] || null,
  };
}
export function unpack(d, people) {
  return {
    ...d,
    broken: new Set(d.broken),
    players: d.players.map((row, i) => ({
      pitch: 0,
      roll: 0,
      heave: 0,
      pitchRate: 0,
      rollRate: 0,
      bounce: 0,
      steer: 0,
      spin: row[12],
      slip: 0,
      airborne: 0,
      drift: 0,
      travel: [0, 0, 0, 0],
      ...people[i],
      map: d.map || "foundry",
      ...Object.fromEntries(row.map((v, j) => [fields[j], v])),
    })),
    shots: d.shots.map(([x, z, y, vx, vz, gun, id, by]) => ({
      x,
      z,
      y,
      vx,
      vz,
      gun,
      id,
      by,
    })),
    loot: d.loot.map(([x, z, kind, id]) => ({ x, z, kind, id })),
  };
}
