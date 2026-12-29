import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { service } from "../server/src/index.js";
import { once } from "node:events";
import { preview } from "vite";
mkdirSync(".qa", { recursive: true });
const name = process.env.BROWSER || "chrome";
const browser = await chromium.launch({
  channel: name,
  headless: true,
  args: [
    "--enable-unsafe-swiftshader",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
const errors = [];
const built = process.argv.includes("--built");
const host = built
  ? await preview({
      root: "client",
      preview: { port: 4173, strictPort: true, host: "localhost" },
    })
  : null;
const url = built
  ? "http://localhost:4173"
  : process.env.WG_URL || "http://localhost:5173";
process.env.CLIENT_ORIGIN = new URL(url).origin;
process.env.NODE_ENV = "test";
const api = service({ wait: 350, countdown: 450 });
api.http.listen(0, "127.0.0.1");
await once(api.http, "listening");
async function open(mobile = false, quality = 2, site = url) {
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1366, height: 768 },
    hasTouch: mobile,
    isMobile: mobile,
  });
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("error", e);
  });
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      !m.text().includes("net::ERR_INTERNET_DISCONNECTED")
    )
      errors.push(m.text().slice(0, 800));
    if (["error", "warning"].includes(m.type()))
      console.log(m.type(), m.text().slice(0, 1200));
  });
  page.setDefaultTimeout(45000);
  // Each run gets an isolated authoritative server even when a developer is playing.
  await page.addInitScript((port) => {
    const oldFetch = window.fetch;
    window.fetch = (u, ...args) =>
      oldFetch(
        String(u).endsWith("/session")
          ? "http://127.0.0.1:" + port + "/session"
          : u,
        ...args,
      );
    const WS = WebSocket;
    window.WebSocket = class extends WS {
      constructor(u, ...args) {
        super(
          String(u).includes("/socket.io/")
            ? String(u).replace(/^ws:\/\/[^/]+/, "ws://127.0.0.1:" + port)
            : u,
          ...args,
        );
      }
    };
  }, api.http.address().port);
  await page.addInitScript(
    (q) =>
      localStorage.setItem(
        "wg",
        JSON.stringify({
          quality: q,
          fps: true,
          name: "Test" + Math.floor(Math.random() * 10000),
        }),
      ),
    quality,
  );
  const t = Date.now();
  await page.goto(site, { waitUntil: "domcontentloaded" });
  await page.locator("header").waitFor();
  await page.locator(".loading").waitFor({ state: "hidden" });
  await page.evaluate(() => document.fonts.ready);
  console.log("Ready after", Date.now() - t, "ms");
  return page;
}
async function shot(page, name) {
  await page.waitForTimeout(850);
  await page.screenshot({ path: ".qa/" + name + ".jpg", quality: 89 });
  console.log(name, await page.locator("body").innerText());
}
async function click(p, label) {
  await p.getByRole("button", { name: label, exact: true }).click();
}
try {
  const task = process.argv[2] || "all";
  if (built) {
    const p = await open(false, 1);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.context().setOffline(true);
    await p.reload();
    await p.locator(".loading").waitFor({ state: "hidden" });
    await p.locator(".wide").click();
    await click(p, "Start practice");
    await p.locator(".ammo").waitFor();
    assert.match(await p.locator(".telemetry").textContent(), /practice/i);
    console.log("Offline reload and practice passed");
    await p.close();
  }
  if (task === "all" || task === "solo") {
    const p = await open();
    await shot(p, "lobby");
    await click(p, "Garage");
    await click(p, "Next vehicle");
    await shot(p, "garage");
    await click(p, "Equip & return");
    await p.locator(".wide").click();
    await click(p, "Start practice");
    await p.locator(".ammo").waitFor();
    await p.keyboard.down("w");
    await p.mouse.move(685, 325);
    await p.mouse.down();
    await p.waitForTimeout(1300);
    await shot(p, "match");
    assert.match(await p.locator(".hull strong").textContent(), /^[1-9]/);
    assert.doesNotMatch(await p.locator(".ammo strong").textContent(), /^12 /);
    await p.mouse.up();
    await p.keyboard.up("w");
    await p.keyboard.press("m");
    await shot(p, "map");
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    await p.locator("select").first().selectOption("0");
    await click(p, "Resume");
    await p.keyboard.press("c");
    await p.waitForTimeout(400);
    await p.keyboard.press("c");
    await p.waitForTimeout(400);
    await p.keyboard.press("Escape");
    await click(p, "Leave match");
    await p.close();
  }
  if (task === "all" || task === "mobile") {
    const p = await open(true, 1);
    await shot(p, "mobile");
    await p.locator(".wide").tap();
    await p.getByText("Start practice").tap();
    await p.locator(".ammo").waitFor();
    await p.setViewportSize({ width: 844, height: 390 });
    await shot(p, "touch");
    await p.close();
  }
  if (task === "all" || task === "net") {
    const a = await open(false, 0);
    await a.locator(".live").waitFor();
    await click(a, "Duo");
    await click(a, "Create room");
    await a.locator(".dialog .primary").click();
    const link = await a.getByLabel("Invitation URL").inputValue();
    const b = await open(false, 0, link);
    await b.locator(".live").waitFor();
    await b.locator(".dialog .primary").click();
    await a.getByText(/2 \/ 16/).waitFor();
    await click(a, "Start match");
    await Promise.all([
      a.locator(".ammo").waitFor(),
      b.locator(".ammo").waitFor(),
    ]);
    await a.keyboard.down("w");
    await a.waitForTimeout(1300);
    await shot(a, "host");
    await shot(b, "guest");
    const guest = await b.evaluate(() => JSON.parse(localStorage.wg).name);
    assert.ok((await a.locator(".zone").textContent()).includes(guest));
    const match = [...api.rooms.values()].find((r) => r.private).state;
    assert.ok(match.players[0].pickups || match.players[0].speed !== 0);
    // Resolve a late-game fixture on the server and observe both clients.
    for (const player of match.players) if (player.team !== 0) player.hp = 0;
    await Promise.all([
      a.locator(".result").waitFor(),
      b.locator(".result").waitFor(),
    ]);
    assert.equal(await b.locator(".result h2").textContent(), "Victory");
    await click(a, "Play again");
    await a.locator(".ammo").waitFor();
    assert.ok([...api.rooms.values()].some((r) => !r.private && r.state));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await api.close();
  host?.httpServer.close();
}
