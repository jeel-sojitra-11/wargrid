import test from "node:test";
import assert from "node:assert/strict";
import { cars, blank } from "../shared/config.js";
import { height, river } from "../shared/world.js";
import { drive, contact, collide } from "../shared/drive.js";
import { createGame, tick } from "../shared/game.js";
import { roster, snapshot, unpack } from "../shared/protocol.js";
import { gravel } from "../client/src/game/environment/materials.js";
function car(x = 0, z = 0, id = 0) {
  const p = createGame({ seed: 714 }).players[0];
  return Object.assign(p, { x, z, y: height(x, z), yaw: 0, car: id });
}
test("load transfer under braking, handbrake slip and suspension return", () => {
  const p = car();
  const u = { ...blank(), gas: 1 };
  const step = (p, u) => drive(p, u, -1, new Set());
  for (let n = 0; n < 34; n++) step(p, u);
  assert.ok(p.pitch < 0);
  const drifting = structuredClone(p),
    grip = structuredClone(p);
  for (let i = 0; i < 9; i++) {
    step(drifting, { ...u, turn: 1, slide: true });
    step(grip, { ...u, turn: 1 });
    step(p, { ...u, gas: -1 });
  }
  assert.ok(p.pitch > 0);
  assert.ok(Math.abs(drifting.slip) > Math.abs(grip.slip));
  assert.ok(Math.abs(drifting.roll) > 0.01);
  assert.ok(Math.abs(drifting.travel[0] - drifting.travel[1]) > 0.03);
  for (let i = 0; i < 120; i++) step(p, blank());
  assert.ok(Math.abs(p.pitch) < 0.01);
});
test("tire loads distinguish asphalt, offroad, water, amphibian and air", () => {
  const asphalt = contact(car()),
    sand = contact(car(83, 81)),
    wet = contact(car(river(88), 88)),
    boat = contact(car(river(88), 88, 6));
  assert.ok(
    asphalt.grip > sand.grip && sand.grip > wet.grip && boat.grip > wet.grip,
  );
  const airborne = car();
  airborne.y += 4;
  assert.equal(contact(airborne).grounded, 0);
  drive(airborne, { ...blank(), gas: 1, turn: 1 }, -1, new Set());
  assert.equal(airborne.speed, 0);
  assert.equal(airborne.yaw, 0);
});
test("mass-dependent collision conserves horizontal momentum and resolves overlap", () => {
  const a = car(0, 0, 4),
    b = car(3, 0, 7);
  a.vx = 22;
  b.vx = -17;
  const total = () => cars[a.car].mass * a.vx + cars[b.car].mass * b.vx;
  const before = total();
  assert.equal(collide(a, b), 39);
  assert.ok(Math.abs(total() - before) < 1e-8);
  assert.ok(b.x - a.x >= 3.9 && b.vx > a.vx);
  assert.ok(Math.abs(a.vx - 22) < Math.abs(b.vx + 17));
  b.x = a.x;
  b.y = a.y + 7;
  assert.equal(collide(a, b), 0);
});
test("prediction replays the authoritative spring state with bounded quantization error", () => {
  const s = createGame({
    seed: 735,
    people: [{ name: "Road", car: 3, color: 0 }],
  });
  const u = { ...blank(), gas: 1, turn: -0.54 };
  for (let i = 0; i < 27; i++) tick(s, [u]);
  const copy = unpack(
    JSON.parse(JSON.stringify(snapshot(s, 0, 27))),
    roster(s),
  );
  const [p] = s.players,
    [q] = copy.players;
  assert.equal(q.travel.length, 4);
  for (let i = 0; i < 6; i++) {
    drive(p, u, -1, s.broken);
    drive(q, u, -1, copy.broken);
  }
  for (const k of ["pitch", "roll", "x", "z", "y", "slip", "spin"])
    assert.ok(Math.abs(p[k] - q[k]) < 0.025, k);
});
test("BC1 gravel includes complete mip chain and occupies less memory than fallback", () => {
  const map = gravel(true, 256),
    fallback = gravel(false, 256);
  assert.ok(map.isCompressedTexture);
  assert.deepEqual(
    map.mipmaps.map((m) => m.width),
    [256, 128, 64, 32, 16, 8, 4, 2, 1],
  );
  assert.ok(
    map.mipmaps.reduce((n, m) => n + m.data.length, 0) <
      fallback.image.data.length,
  );
  assert.ok(fallback.image.data.some((v) => v !== fallback.image.data[0]));
  map.dispose();
  fallback.dispose();
});
