import test from "node:test";
import assert from "node:assert/strict";
import { spawn, drive } from "../client/src/racer/drive.js";
import {
  fleet,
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
