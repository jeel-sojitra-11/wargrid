import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const url = new URL(process.env.NIGHTSHIFT_URL || "http://localhost:5180/");
url.searchParams.set("qa", "1");
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
  args: [
    "--enable-unsafe-swiftshader",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
  ],
});
const errors = [];
mkdirSync(".qa", { recursive: true });
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("pageerror", (e) => errors.push(e.stack));
  await p.addInitScript(() => localStorage.setItem("apexdrive-car", "r34"));
  await p.goto(url.href);
  await p.waitForFunction(() => !document.querySelector("#boot"), null, {
    timeout: 60000,
  });
  await p.click("#free");
  assert.equal(await p.locator("#garage-open, #garage, #car").count(), 0);
  assert.ok(
    await p.evaluate(
      () =>
        apexdrive.scene.getObjectByName("New Year's Eve fireworks")?.count > 0,
    ),
  );
  // Race information is read-only. Only the explicit location button opens the picker.
  assert.equal(await p.locator("button#event, #event button").count(), 0);
  await p.click("#event");
  assert.equal(await p.evaluate(() => apexdrive.world.mode), "roam");
  await p.getByRole("button", { name: "Change map" }).click();
  assert.deepEqual(
    await p
      .locator("[data-region]")
      .evaluateAll((rows) => rows.map((row) => row.dataset.region)),
    ["tokyo", "singapore", "doha", "como"],
  );
  for (const id of ["tokyo", "singapore", "doha", "como"]) {
    await p.click('[data-region="' + id + '"]');
    await p.locator("#scenery").evaluate((img) => img.decode());
    assert.deepEqual(
      await p
        .locator("#scenery")
        .evaluate((img) => [img.naturalWidth, img.naturalHeight]),
      [3840, 2160],
    );
  }
  await p.click("#expandMap");
  assert.equal(await p.locator("#mapPhoto").isVisible(), true);
  await p.keyboard.press("Escape");
  await p.locator("#mapPhoto").waitFor({ state: "hidden" });
  assert.equal(await p.locator("#regionName").innerText(), "Lake Como");
  assert.equal(await p.locator("[aria-pressed=true]").count(), 1);
  await p.click("#cancelPlace");
  await p.keyboard.press("g");
  assert.equal(await p.evaluate(() => apexdrive.state.paused), false);
  await p.screenshot({ path: ".qa/nightshift.jpg", quality: 95 });
  // A connected idle controller must not suppress keyboard or touchscreen controls.
  await p.evaluate(() => {
    window.testPad = {
      connected: true,
      mapping: "standard",
      axes: [0],
      buttons: Array.from({ length: 8 }, () => ({ value: 0, pressed: false })),
    };
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [window.testPad],
    });
  });
  await p.keyboard.press("v");
  await p.waitForFunction(() => apexdrive.camera.position.y < 1.29);
  assert.match(await p.locator("#inspect").innerText(), /Aurora V12/);
  await p.screenshot({ path: ".qa/aurora.jpg", quality: 95 });
  await p.keyboard.down("w");
  await p.keyboard.down("Shift");
  await p.waitForFunction(
    () => apexdrive.world.car.v > 22 && apexdrive.world.car.boost < 99,
  );
  assert.equal(await p.evaluate(() => apexdrive.state.inspect), false);
  await p.screenshot({ path: ".qa/boost.jpg", quality: 95 });
  await p.keyboard.up("Shift");
  await p.keyboard.up("w");
  await p.keyboard.down("d");
  await p.keyboard.down("Space");
  await p.waitForFunction(() => apexdrive.world.car.yaw > 0.25);
  await p.keyboard.up("d");
  await p.keyboard.up("Space");
  await p.keyboard.press("r");
  await p.waitForFunction(() => apexdrive.world.car.z === 44);
  await p.click("#pause");
  assert.equal(await p.locator("#route").count(), 0);
  await p.click("#sky");
  await p.click("#sky");
  assert.equal(await p.locator("#car, #garage-open, [data-model]").count(), 0);
  await p.click('[data-paint="2"]');
  assert.equal(
    await p.evaluate(() => localStorage.getItem("apexdrive-paint-aurora")),
    String(0x8492a2),
  );
  await p.screenshot({ path: ".qa/paused.jpg" });
  await p.click("#resume");
  await p.waitForFunction(() => apexdrive.state.rain > 0.82);
  await p.waitForFunction(() => apexdrive.state.salute > 0);
  await p.screenshot({ path: ".qa/rain-racer.jpg" });
  await p.keyboard.press("m");
  await p.click("#route");
  await p.screenshot({ path: ".qa/route.jpg" });
  await p.click("#begin");
  await p.keyboard.down("w");
  await p.waitForFunction(() => apexdrive.world.mode === "race");
  await p.screenshot({ path: ".qa/race-grid.jpg" });
  await p.waitForFunction(() => apexdrive.world.car.v > 20);
  await p.keyboard.up("w");
  console.log(
    "Race telemetry",
    await p.evaluate(() => [
      apexdrive.state.fps,
      apexdrive.state.scale,
      apexdrive.world.car.z,
      apexdrive.renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL",
    ]),
  );
  await p.keyboard.press("Escape");
  await p.click("#quit");
  await p.keyboard.press("c");
  await p.keyboard.press("c");
  await p.waitForFunction(() => apexdrive.state.view === 2);
  await p.keyboard.press("c");
  await p.waitForFunction(() => apexdrive.state.previousView === 3);
  await p.waitForFunction(
    () =>
      !!apexdrive.scene.getObjectByName("Aurora instruments")?.material.map
        .userData.reading,
  );
  // Both displays must follow the same physics tick, including gear changes.
  await p.evaluate(async () => {
    const panel = apexdrive.scene.getObjectByName("Aurora instruments").material.map;
    for (let i = 0; i < 12; i++) {
      await new Promise(requestAnimationFrame);
      const { speed, rpm, gear } = panel.userData.reading;
      const car = apexdrive.world.car;
      if (speed !== Math.round(Math.hypot(car.v, car.lat) * 3.6) ||
          speed !== Number(document.getElementById("speed").textContent) ||
          rpm !== Math.round(car.rpm) ||
          gear !== (car.gear < 0 ? "R" : String(car.gear))) {
        throw new Error("Cockpit gauges out of sync with driving data");
      }
    }
  });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(900);
  await p.screenshot({ path: ".qa/nightshift-mobile.jpg" });
  await p.getByRole("button", { name: "Pause game" }).click();
  await p.click("#graphics");
  await p.click("#resume");
  await p.waitForFunction(() => apexdrive.state.previousGraphics === 1);
  await p.screenshot({ path: ".qa/detail.jpg" });
  await p.getByRole("button", { name: "Pause game" }).click();
  await p.click("#graphics");
  await p.click("#resume");
  await p.waitForFunction(() => apexdrive.state.previousGraphics === 2);
  await p.screenshot({ path: ".qa/high-perf.jpg" });
  await p.locator('[data-key="go"]').hover();
  await p.mouse.down();
  await p.waitForFunction(() => apexdrive.world.car.v > 4);
  await p.mouse.up();
  await p.waitForFunction(() => !apexdrive.input.go);
  await p.evaluate(() => {
    testPad.buttons[0].pressed = true;
    testPad.buttons[7].value = 0.8;
    testPad.axes[0] = 0.4;
  });
  await p.waitForFunction(
    () => apexdrive.world.car.boosting && apexdrive.world.car.steer > 0.01,
  );
  await p.evaluate(() => {
    testPad.axes[0] = 0;
    testPad.buttons[0].pressed = false;
  });
  await p.waitForFunction(() => !apexdrive.world.car.boosting);
  await p.evaluate(() => {
    testPad.buttons[1].pressed = true;
  });
  await p.waitForFunction(() => apexdrive.world.car.brake);
  await p.evaluate(() => {
    testPad.buttons[1].pressed = false;
  });
  await p.waitForFunction(() => !apexdrive.world.car.brake);
  await p.evaluate(() => {
    delete navigator.getGamepads;
    delete window.testPad;
  });
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.waitForTimeout(600);
  // Exercise a boundary crossing and a jump far beyond single precision.
  for (const [x, z] of [
    [0, -450],
    [2128, -1792],
    [-168448, 38528],
    [111999888, -13826400],
  ]) {
    const { position, camera } = await p.evaluate(
      async ([x, z]) => {
        const { world, state, camera } = apexdrive;
        Object.assign(world.car, { x, z, yaw: 0, v: 0, lat: 0, spin: 0 });
        state.snap = true;
        for (let n = 0; n < 5; n++) await new Promise(requestAnimationFrame);
        return {
          position: [world.car.x, world.car.z],
          camera: camera.position.toArray(),
        };
      },
      [x, z],
    );
    assert.ok(Math.abs(position[0] - x) < 3 && Math.abs(position[1] - z) < 3);
    assert.ok(Math.abs(camera[0]) < 462 && Math.abs(camera[2]) < 462);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
