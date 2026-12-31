import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync(".qa", { recursive: true });
const server = await preview({
  root: "client",
  preview: { host: "127.0.0.1", port: 4187, strictPort: true, open: false },
});
const browser = await chromium.launch({
  channel: "msedge",
  args: [
    "--enable-unsafe-swiftshader",
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    serviceWorkers: "block",
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 200));
  });
  await p.addInitScript(() => {
    window.stages = {};
    new MutationObserver((_, observer) => {
      const track = document.getElementById("boot-track");
      const value = track?.getAttribute("aria-valuenow");
      if (value != null) stages[value] ??= Math.round(performance.now());
      else if (stages[0] != null) {
        stages.ready = Math.round(performance.now());
        observer.disconnect();
      }
    }).observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-valuenow"],
    });
  });
  for (const launch of ["cold", "warm"]) {
    await p.goto(
      "http://127.0.0.1:4187/?qa&drive=1" +
        (process.argv.includes("webgl") ? "&webgl" : ""),
      { waitUntil: "domcontentloaded" },
    );
    await p.waitForFunction(() => window.stages.ready, null, {
      timeout: 60000,
    });
    await p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              stages.presented = Math.round(performance.now());
              resolve();
            }),
          ),
        ),
    );
    console.log(
      launch,
      await p.evaluate(() => [
        stages,
        performance
          .getEntriesByType("mark")
          .map((m) => m.name + " " + Math.round(m.startTime))
          .slice(-12),
        !!apexdrive.renderer.backend.isWebGPUBackend,
      ]),
    );
  }
  await p.screenshot({ path: ".qa/ready.jpg", quality: 95 });
  await p.keyboard.down("w");
  const stats = await p.evaluate(async () => {
    const frames = [],
      samples = [];
    const start = performance.now();
    let last = start;
    while (last - start < 10500) {
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      frames.push(now - last);
      last = now;
      if (now - start > 1000 * (samples.length + 1))
        samples.push([
          frames.length,
          apexdrive.state.scale,
          Math.round(apexdrive.world.car.z),
        ]);
    }
    frames.sort((a, b) => a - b);
    return {
      fps: Math.round((1000 * frames.length) / (last - start)),
      p95: Math.round(frames[Math.floor(frames.length * 0.95)]),
      stalls: frames.filter((f) => f > 50).length,
      worst: Math.round(frames.at(-1)),
      samples,
    };
  });
  console.log(stats);
  await p.screenshot({ path: ".qa/driving.jpg", quality: 94 });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
