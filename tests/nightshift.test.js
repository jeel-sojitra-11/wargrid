import test from "node:test";
import assert from "node:assert/strict";
import { fleet } from "../client/src/racer/fleet.js";
import { createView } from "../client/src/racer/stream.js";
import {
  World,
  drive,
  spawn,
  step,
  block,
  courseLength,
  nearestCanal,
  districtType,
  half,
  street,
  routes,
  angle,
  distance,
} from "../client/src/racer/drive.js";

test("the waterfront, traffic and race gates use the same floating origin", () => {
  const world = new World(),
    localize = createView();
  world.reset(true);
  world.mode = "race";
  const count = world.traffic.length;
  for (const n of [-1000000, -74, -4, 0, 4, 91, 1000000]) {
    world.car = spawn(n * block - 2.62, -n * block + 34);
    world.update({}, 0);
    const frame = localize(world);
    assert.ok(
      Math.max(Math.abs(frame.car.x), Math.abs(frame.car.z)) <= block * 4,
    );
    assert.ok(
      Math.abs(
        distance(frame.car, frame.nodes[0]) -
          distance(world.car, world.nodes[0]),
      ) < 1e-6,
    );
    assert.equal(frame.canal + frame.origin.x, nearestCanal(world.car.x));
    assert.equal(
      districtType(Math.floor(nearestCanal(world.car.x) / block), n),
      "canal",
    );
    assert.equal(count, frame.traffic.length);
    for (const a of frame.traffic)
      assert.ok(distance(a, frame.car) < block * 5);
  }
});
test("endurance loop is connected and spans more than eleven kilometres", () => {
  const w = new World();
  assert.ok(courseLength(w.route) > 11000);
  let p = { x: 0, z: 44 };
  for (const q of w.nodes) {
    assert.ok((q.x === p.x) !== (q.z === p.z));
    p = q;
  }
  assert.deepEqual([p.x, p.z], [0, 0]);
});

test("high speed key taps make fine corrections and held steering reaches full lock", () => {
  const keys = spawn(), stick = spawn();
  keys.v = stick.v = 45;
  for (let i = 0; i < 60; i++) {
    drive(keys, { right: true }, 0);
    drive(stick, { steer: 1 }, 0);
    if (i === 5) assert.ok(keys.steer > 0 && keys.steer < stick.steer * 0.75);
  }
  assert.ok(keys.steer > stick.steer * 0.94);
  const before = keys.steer;
  drive(keys, { left: true }, 0);
  assert.ok(keys.steeringTime < 0 && keys.steer < before);
  drive(keys, {}, 0);
  assert.equal(keys.steeringTime, 0);
});

test("partial frames advance visible traffic without changing physics or the starting grid", () => {
  const world = new World(), localize = createView();
  const a = world.traffic[0];
  Object.assign(a, { speed: 12, yaw: 0 });
  const z = a.z;
  const view = localize(world, step / 2);
  assert.equal(view.traffic[0].z, z - 6 * step);
  assert.equal(a.z, z);
  world.reset(true);
  assert.equal(localize(world, step / 2).traffic[0].z, z);
});

test("automatic gearbox, braking to a stop, reversing", () => {
  const c = spawn();
  for (let i = 0; i < 500; i++) drive(c, { go: true }, 0);
  assert.ok(c.gear >= 3 && c.v > 30);
  for (let i = 0; i < 400; i++) drive(c, { back: true }, 0);
  assert.ok(c.v < 0 && c.gear === -1);
});
test("boost launches, fades smoothly, and waits for reserve after depletion", () => {
  for (const spec of fleet) {
    const boosted = spawn(),
      standard = spawn();
    for (let i = 0; i < 240; i++) {
      drive(boosted, { boost: true }, 0, spec);
      drive(standard, { go: true }, 0, spec);
    }
    assert.ok(boosted.v > standard.v * 1.4);
    for (let i = 0; i < 300; i++) drive(boosted, { boost: true }, 0, spec);
    assert.ok(boosted.boostEmpty && !boosted.boosting && boosted.boost < 20);
    for (let i = 0; i < 250; i++) drive(boosted, { go: true }, 0, spec);
    drive(boosted, { boost: true }, 0, spec);
    assert.ok(boosted.boosting);
    Object.assign(boosted, { v: 93, boostPower: 1 });
    for (let i = 0; i < 45; i++) {
      const speed = boosted.v;
      drive(boosted, { go: true }, 0, spec);
      assert.ok(speed - boosted.v < 0.08);
    }
  }
});

test("braking and handbrake interrupt nitro, idle triggers allow keyboard input", () => {
  const c = spawn();
  for (let i = 0; i < 120; i++)
    drive(c, { go: true, throttle: 0, brake: 0 }, 0);
  assert.ok(c.v > 8);
  const speed = c.v;
  drive(c, { go: true, back: true, boost: true }, 0);
  assert.ok(c.brake && !c.boosting && c.v < speed);
  drive(c, { boost: true, drift: true }, 0);
  assert.ok(!c.boosting);
  drive(c, { steer: 0.25, throttle: 0.5 }, 0);
  assert.ok(c.steer > 0 && c.pedal > 0 && c.pedal < 0.5);
});

test("wet road lengthens stopping distance and handbrake breaks rear grip", () => {
  function stop(wet) {
    const c = Object.assign(spawn(), { v: 22 });
    for (let i = 0; i < 400 && c.v > 0; i++) drive(c, { back: true }, wet);
    return 44 - c.z;
  }
  assert.ok(stop(1) > stop(0));
  function slide(drift) {
    const c = Object.assign(spawn(0, 9), { v: 21 });
    for (let i = 0; i < 83; i++) drive(c, { left: true, drift }, 0.71);
    return c.slip;
  }
  assert.ok(slide(true) > slide(false));
});
test("a powered drift retains speed while breaking rear grip",()=>{
  const c=Object.assign(spawn(),{v:32});
  for(let i=0;i<120;i++)drive(c,{go:true,left:true,drift:true},0);
  assert.ok(c.slip>.14 && c.v>0);
  assert.ok(Math.hypot(c.v,c.lat)>25);
});
test("straight avenues continue past the old edge in every direction", () => {
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const c = Object.assign(spawn(0, 0), { yaw, v: 66 });
    for (let i = 0; i < 24000; i++) drive(c, { go: true }, 0.5);
    assert.ok(Math.hypot(c.x, c.z) > 13000);
  }
});
test("contact circles stop the player at buildings", () => {
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const c = Object.assign(spawn(), { yaw, v: 66 });
    for (let i = 0; i < 1800; i++) {
      drive(c, { go: true }, 0.5);

      assert.ok(
        Math.min(Math.abs(c.x - street(c.x)), Math.abs(c.z - street(c.z))) <
          half + 1,
      );
    }
  }
});
test("races have a standing start, ordered gates, recovery and a finish", () => {
  const w = new World();
  w.reset(true);
  w.update({ go: true }, 1);
  assert.equal(w.car.z, 44);
  for (let n = 0; n < 3 / step + 1; n++) w.update({}, 1);
  assert.equal(w.mode, "race");
  w.traffic = [];
  w.car = spawn(block * 2, block);
  w.update({}, 0);
  assert.equal(w.cp, 0);
  for (const [index, node] of w.nodes.entries()) {
    w.car = spawn(node.x, node.z);
    w.update({}, 0);
    assert.equal(w.cp, index + 1);
    if (index === 0) {
      w.recover();
      assert.ok(w.car.x > 0);
    }
  }
  assert.equal(w.mode, "result");
  assert.equal(w.rank, 1);
});
for (const [route, race] of routes.entries())
  test("AI completes " + race.name, () => {
    const w = new World();
    w.route = route;
    w.reset(true);
    const deadline = courseLength(route) / 19 + 32;
    for (let i = 0; i < deadline / step; i++) w.update({}, 0.8);
    for (const a of w.rivals) assert.ok(a.finish > 0 && a.finish < deadline);
  });
// Run the same control path a human uses. In particular, contacts must release
// the car again after an opponent or crossing taxi comes to a stop.
for (const [route, race] of routes.entries())
  test("player lap with traffic on " + race.name, () => {
    const w = new World();
    w.route = route;
    w.reset(true);
    for (
      let i = 0;
      i < (courseLength(route) / 19 + 32) / step && w.mode !== "result";
      i++
    ) {
      const c = w.car,
        p = w.nodes[w.cp],
        gap = distance(c, p);
      const target = Math.min(
        46,
        Math.sqrt(12 ** 2 + Math.max(0, gap - 15) * 22),
      );
      const offset = Math.max(0, Math.min(12, (19 - gap) * 0.81));
      const dx = p.x - c.x,
        dz = p.z - c.z;
      const side = dx * Math.cos(p.dir) + dz * Math.sin(p.dir);
      const ahead = dx * Math.sin(p.dir) - dz * Math.cos(p.dir);
      const heading =
        ahead > 25
          ? p.dir + Math.atan2(side, 22)
          : Math.atan2(
              dx + Math.sin(p.next) * offset,
              -dz + Math.cos(p.next) * offset,
            );
      const error = angle(heading - c.yaw) - c.spin * 0.142;
      w.update(
        {
          go: c.v < target,
          back: c.v > target + 1,
          right: error > 0.025,
          left: error < -0.025,
        },
        0.86,
      );
    }
    assert.equal(w.mode, "result");
    assert.equal(w.cp, w.nodes.length);
  });
