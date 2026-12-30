import test from "node:test";
import assert from "node:assert/strict";
import { createGame, tick, damage } from "../shared/game.js";
import { blank, maps } from "../shared/config.js";
import { drive } from "../shared/drive.js";
import { height, props, worldFor } from "../shared/world.js";
import { snapshot, controls } from "../shared/protocol.js";
test("jump ramps launch, shield expires, heat reloads and storm bypasses armor", () => {
  const s = createGame({
    seed: 321,
    people: [{ name: "Jumper", car: 0, color: 0 }],
  });
  const p = s.players[0],
    u = { ...blank(), gas: 1, shield: true, fire: true };
  Object.assign(p, { x: 4, z: 167, y: height(4, 167), speed: 40, vz: -40 });
  let air = 0,
    hot = false;
  for (let i = 0; i < 130; i++) {
    tick(s, [u]);
    air = Math.max(air, p.y - height(p.x, p.z));
    if (p.reload > 0) hot = true;
  }
  assert.ok(air > 3);
  assert.equal(p.shield, 0);
  assert.ok(hot);
  p.shield = 2;
  const before = p.hp;
  damage(s, p, 4, null, true);
  assert.equal(p.hp, before - 4);
});
const human = { name: "A", color: 1, car: 0 };
test("selected arenas use distinct authoritative terrain and obstacle sets", () => {
  const elevations = new Set();
  for (const { id } of maps) {
    const s = createGame({ map: id, seed: 412, people: [human] }),
      p = s.players[0],
      world = worldFor(id);
    assert.equal(s.map, id);
    assert.equal(p.map, id);
    assert.equal(p.y, height(p.x, p.z, id));
    assert.ok(world.props.length > 1000);
    elevations.add(height(420, 180, id));
  }
  assert.equal(elevations.size, maps.length);
});
test("drive, boost, steering, braking and collision", () => {
  const s = createGame(),
    p = s.players[0],
    u = { ...blank(), gas: 1, boost: true };
  Object.assign(p, { x: 0, y: height(0, 0), z: 0, yaw: 0 });
  for (let i = 0; i < 42; i++) drive(p, u, -1, s.broken);
  assert.ok(p.z < -10 && p.boost < 120);
  const v = p.speed;
  drive(p, { ...u, gas: -1, turn: 1 }, -1, s.broken);
  assert.ok(p.speed < v && p.yaw > 0);
  const o = props.find((o) => o.type === "block");
  Object.assign(p, {
    x: o.x,
    z: o.z + o.d / 2 + 2,
    y: height(o.x, o.z),
    vz: -35,
  });
  assert.ok(drive(p, u, -1, s.broken) > 16);
});
test("server resolves projectiles, loot, friendly fire and destruction", () => {
  const s = createGame({ people: Array(16).fill(human), mode: "Duo" }),
    [p, q, r] = s.players;
  Object.assign(p, { x: 0, z: 0, y: height(0, 0), aim: 0, yaw: 0 });
  Object.assign(r, { x: 0, z: -24, y: height(0, -24) });
  damage(s, q, 1000, p);
  assert.ok(q.hp > 0);
  s.loot.push({ x: 0, z: 0, kind: 6 });
  for (let i = 0; i < 150; i++) tick(s, [{ ...blank(), fire: true }]);
  assert.ok(p.kills && p.pickups && p.hits && p.ammo < 42);
  assert.equal(r.hp, 0);
  assert.equal(controls({ ...blank(), seq: 10, gas: 7 }), null);
  assert.equal(controls({ ...blank(), seq: 1, hp: 1000 }).hp, undefined);
});
test("snapshots conceal distant rivals", () => {
  const s = createGame();
  s.players[1].x = s.players[0].x + 600;
  assert.equal(snapshot(s, 0, 2).players[1].length, 7);
});
for (const mode of ["Solo", "Duo", "Squad"])
  test(mode + " bots, events, storm and victory", () => {
    const s = createGame({ mode, seed: 684 });
    let shift = false;
    while (s.winner === null && s.tick < 12000) {
      tick(s);
      if (s.event >= 0) shift = true;
    }
    assert.ok(s.zone.r < 1110 && shift);
    assert.ok(s.winner !== null);
    assert.ok(s.players.some((p) => p.kills));
    assert.ok(s.players.every((p) => Number.isFinite(p.x)));
    console.log(mode, s.tick / 30, "simulated seconds");
  });
