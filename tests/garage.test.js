import test from "node:test";
import assert from "node:assert/strict";
import { spawn, drive } from "../client/src/racer/drive.js";
import {
  fleet,
  garageCars,
  buildSpec,
  commuter,
  shuttle,
  selectedModel,
  selectedColor,
  paints,
} from "../client/src/racer/fleet.js";
import { coachwork } from "../client/src/racer/coachwork.js";

test("every new body has complete geometry, glass, lamps, paint and clear axle space", () => {
  assert.equal(new Set(fleet.map((v) => v.id)).size, fleet.length);
  for (const v of [...fleet, commuter, shuttle]) {
    if (v.id === "aurora") continue;
    for (const simple of [false, true]) {
      const geometry = coachwork(v, simple);
      const { position, normal, color } = geometry.attributes;
      assert.equal(position.count, normal.count);
      assert.equal(position.count, color.count);
      assert.equal(position.count % 3, 0);
      assert.ok(
        normal.array.every(Number.isFinite) &&
          position.array.every(Number.isFinite),
      );
      for (const key of ["body", "glass", "red", "ice", "black", "silver"])
        assert.ok(geometry.userData.parts[key][1] > 0);
      assert.ok(v.base / 2 + v.radius < v.length / 2);
      geometry.dispose();
    }
  }
});
test("each model can accelerate, steer, boost and brake", () => {
  for (const spec of fleet) {
    const c = spawn();
    for (let i = 0; i < 180; i++) drive(c, { go: true }, 0.7, spec);
    assert.ok(c.v > 8);
    const speed = c.v;
    for (let i = 0; i < 30; i++)
      drive(c, { boost: true, right: true }, 0.7, spec);
    assert.ok(c.boosting && c.yaw > 0 && c.v > speed);
    for (let i = 0; i < 320; i++) drive(c, { back: true }, 0.7, spec);
    assert.ok(c.v < 0);
  }
});
test("saved model IDs and per-car paint have safe fallbacks", () => {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) };
  data.set("apexdrive-car", "unknown");
  assert.equal(selectedModel(storage), 0);
  data.set("apexdrive-car", "fd");
  const saved = fleet[selectedModel(storage)];
  assert.equal(saved.id, "fd");
  data.set("apexdrive-paint-fd", String(paints[2][1]));
  assert.equal(selectedColor(storage, saved), paints[2][1]);
  assert.equal(selectedColor(storage, fleet[0]), fleet[0].color);
});

test("only Aurora and Formula are selectable, with five tune levels and wet-sensitive tires",()=>{
  assert.deepEqual(garageCars.map(v=>v.id),["aurora","formula"]);
  assert.equal(garageCars.filter(v=>v.formula).length,1);
  for(const base of garageCars){
    let speed=0,stop=Infinity;
    for(let level=1;level<=5;level++){
      const spec=buildSpec(base,{engine:level,brakes:level,tire:0},0);
      const car=spawn();
      for(let i=0;i<180;i++)drive(car,{go:true},0,spec);
      assert.ok(car.v>speed,base.id+" acceleration");
      speed=car.v;
      const braking=spawn();
      braking.v=35;
      for(let i=0;i<45;i++)drive(braking,{back:true},0,spec);
      assert.ok(braking.v<stop,base.id+" brake force");
      stop=braking.v;
    }
    const grip=(tire,wet)=>buildSpec(base,{engine:1,brakes:1,tire},wet).grip;
    assert.ok(grip(2,0)>grip(1,0)&&grip(1,0)>grip(0,0));
    assert.ok(grip(2,1)<grip(0,1));
  }
});

test("both garage cars reach their tuned speed, boost beyond it and brake", () => {
  for (const base of garageCars) {
    for (const engine of [1, 5]) {
      const spec = buildSpec(base, { engine, brakes: 1, tire: 0 }, 0);
      const car = spawn();
      for (let i = 0; i < 120 * 25; i++) drive(car, { go: true }, 0, spec);
      assert.equal(car.v, spec.limit);
      assert.ok(car.rpm < 8600);
      for (let i = 0; i < 120 * 4; i++)
        drive(car, { go: true, boost: true }, 0, spec);
      assert.ok(car.v > spec.limit && car.v <= spec.limit + 19);
      for (let i = 0; i < 120 * 2; i++) drive(car, { back: true }, 0, spec);
      assert.ok(car.v < spec.limit);
    }
  }
});

test("fast junction turns settle on the exit road in both directions", () => {
  for (const spec of garageCars) {
    for (const direction of [-1, 1]) {
      function turn(drift) {
        const car = Object.assign(spawn(0, 38.5), { v: 55 });
        const input = { go: true, left: direction < 0, right: direction > 0, drift };
        let frames = 0;
        while (direction * car.yaw < 1.4 && frames < 150) {
          drive(car, input, .5, spec);
          assert.equal(car.impact, 0);
          frames++;
        }
        const slide = car.slip;
        for (let i = 0; i < 60; i++) drive(car, { go: true }, .5, spec);
        assert.equal(car.impact, 0);
        assert.ok(Math.abs(car.yaw - direction * Math.PI / 2) < .08);
        assert.ok(car.slip < .03 && Math.abs(car.spin) < .05);
        assert.ok(car.v > 40);
        return { frames, slide };
      }
      const grip = turn(false), drift = turn(true);
      assert.ok(drift.frames < grip.frames && drift.slide > grip.slide);
    }
  }
});
