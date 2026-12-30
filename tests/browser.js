import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { service } from "../server/src/index.js";
import { height } from "../shared/world.js";
import { setTimeout as sleep } from "node:timers/promises";
import { once } from "node:events";
import { preview } from "vite";
mkdirSync(".qa", { recursive: true });
const name =
  process.argv.find((a) => ["firefox", "webkit", "msedge"].includes(a)) ||
  process.env.BROWSER ||
  "chrome";
const browser =
  name === "firefox"
    ? await firefox.launch({
        firefoxUserPrefs: { "webgl.force-enabled": true },
      })
    : name === "webkit"
      ? await webkit.launch()
      : await chromium.launch({
          channel: name,
          headless: true,
          args: [
            "--enable-unsafe-swiftshader",
            "--disable-background-timer-throttling",
            "--disable-renderer-backgrounding",
          ],
        });
const errors = [];
const direct = process.argv.includes("--direct");
const built = process.argv.includes("--built");
const host =
  !direct && built
    ? await preview({
        root: "client",
        preview: { port: 4173, strictPort: true, host: "localhost" },
      })
    : null;
const url = direct
  ? "http://127.0.0.1:5267"
  : built
    ? "http://localhost:4173"
    : process.env.WG_URL || "http://localhost:5173";
process.env.CLIENT_ORIGIN = new URL(url).origin;
process.env.NODE_ENV = "test";
const api = service({ wait: 1850, countdown: 450, showcase: direct });
api.http.listen(direct ? 5267 : 0, "127.0.0.1");
await once(api.http, "listening");
async function until(check, description) {
  const deadline = Date.now() + 14000;
  while (!check()) {
    if (Date.now() > deadline) throw Error(description);
    await sleep(50);
  }
}
async function open(mobile = false, quality = 2, site = url) {
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : quality === 4
        ? { width: 1920, height: 1080 }
        : { width: 1366, height: 768 },
    hasTouch: mobile,
    isMobile: mobile && name !== "firefox",
  });
  if (name === "chrome")
    await page.addInitScript(() => {
      const make = AudioContext.prototype.createDynamicsCompressor;
      AudioContext.prototype.createDynamicsCompressor = function () {
        const out = make.call(this);
        const probe = this.createAnalyser();
        out.connect(probe);
        window.scorePeak = () => {
          const data = new Float32Array(probe.fftSize);
          probe.getFloatTimeDomainData(data);
          return Math.max(...data.map(Math.abs));
        };
        return out;
      };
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
  if (!direct)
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
          adaptive: q !== 4 || location.search === "?adaptive",
          fps: true,
          name: "Test" + Math.floor(Math.random() * 10000),
        }),
      ),
    quality,
  );
  const t = Date.now();
  await page.goto(
    process.argv.includes("--adaptive") && quality === 4
      ? site + "/wargrid.html?adaptive"
      : site + "/wargrid.html",
    { waitUntil: "domcontentloaded" },
  );
  await page.waitForSelector("header, .dialog h2");
  if ((await page.locator("body").textContent()).includes("WebGL 2 required"))
    throw Error(name + " does not expose WebGL 2 on this host");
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
    await p.getByLabel("Choose arena").selectOption("alpine");
    await p.locator(".wide").click();
    await click(p, "Start practice");
    await p.locator(".ammo").waitFor();
    assert.equal(await p.locator(".map-name").textContent(), "Alpine Pass");
    await shot(p, "alpine");
    assert.match(await p.locator(".telemetry").textContent(), /practice/i);
    console.log("Offline reload and practice passed");
    await p.close();
  }
  if (task === "all" || task === "solo" || task === "video") {
    const p = await open(false, task === "video" ? 4 : 2);
    await shot(p, "lobby");
    await click(p, "Garage");
    await click(p, "Next vehicle");
    await shot(p, "garage");
    if (name === "chrome") {
      await p.waitForFunction(() => window.scorePeak?.() > 0.0001, null, {
        timeout: 6000,
      });
      console.log("Music bus output detected");
    }
    await click(p, "Equip & return");
    await p.locator(".wide").click();
    await click(p, "Start practice");
    await p.locator(".ammo").waitFor();
    await p.keyboard.down("w");
    await p.mouse.move(685, 325);
    await p.mouse.down();
    await p.waitForTimeout(1300);
    await shot(p, task === "video" ? "cinematic" : "match");
    if (task === "video") {
      const metrics = await p.evaluate(async () => {
        const canvas = document.querySelector(".stage canvas"),
          gl = canvas.getContext("webgl2");
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const start = performance.now(),
          intervals = [];
        let t = start;
        while (performance.now() - start < 5000) {
          await new Promise(requestAnimationFrame);
          intervals.push(performance.now() - t);
          t = performance.now();
        }
        return {
          fps: (intervals.length * 1000) / (t - start),
          p95: intervals.sort((a, b) => a - b)[
            Math.floor(intervals.length * 0.95)
          ],
          size: [canvas.width, canvas.height],
          renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          heap: performance.memory?.usedJSHeapSize,
        };
      });
      console.log("Timed sample", metrics);
    }
    if (task !== "video") {
      assert.match(await p.locator(".hull strong").textContent(), /^[1-9]/);
      assert.doesNotMatch(
        await p.locator(".ammo strong").textContent(),
        /^12 /,
      );
    }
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
    if (["chrome", "msedge"].includes(name)) {
      const cdp = await p.context().newCDPSession(p);
      const coords = async (selector, id, ratio = 0.5) => {
        const box = await p.locator(selector).first().boundingBox();
        return {
          id,
          x: box.x + box.width * ratio,
          y: box.y + box.height * 0.5,
        };
      };
      const drive = await coords(".pad.gas", 0),
        shoot = await coords(".pad.fire", 1),
        steer = await coords(".stick", 2, 0.88);
      const points = [];
      for (const pt of [drive, shoot, steer]) {
        points.push(pt);
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: points,
        });
      }
      await p.waitForFunction(
        () =>
          /^[1-9]/.test(document.querySelector(".hull strong")?.textContent) &&
          !document
            .querySelector(".ammo strong")
            ?.textContent.startsWith("42") &&
          !document.querySelector(".heading")?.textContent.includes(" 0°"),
      );
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await p.locator(".minimap canvas").tap();
      await p.locator(".fullmap canvas").tap();
      await p.locator(".fullmap button").tap();
      await p.locator(".touch .switch").tap();
      console.log(
        "Verified multi-touch throttle, fire, steering, map and camera",
      );
    }
    await p.close();
  }
  if (task === "all" || task === "public") {
    const a = await open(false, 0),
      b = await open(false, 0);
    const acol = await a.evaluate(() => JSON.parse(localStorage.wg).name);
    for (const mode of ["Solo", "Duo", "Squad"]) {
      await Promise.all(
        [a, b].map(async (p) => {
          await p.locator(".live").waitFor();
          await click(p, mode);
          await p.locator(".playmenu .play").click();
          await p.locator(".ammo").waitFor();
        }),
      );
      const room = [...api.rooms.values()].find(
        (r) => r.mode === mode && r.state && r.members.length === 2,
      );
      assert.ok(room);
      const players = room.state.players;
      const me = players.find((p) => p.name === acol),
        other = players.find((p) => !p.bot && p !== me);
      assert.ok(me && other && !me.bot);
      assert.equal(me.team === other.team, mode !== "Solo");
      if (mode === "Solo") {
        // Arrange a clear firing lane. Only real browser inputs trigger damage.
        for (const p of players.filter((p) => p.bot))
          Object.assign(p, { x: 780 + p.id * 8, z: 880 });
        for (const [p, z] of [
          [me, 0],
          [other, -33],
        ])
          Object.assign(p, {
            x: 0,
            y: height(0, z),
            z,
            aim: 0,
            yaw: 0,
            vx: 0,
            vz: 0,
            speed: 0,
            shield: 0,
          });
        room.state.loot = [];
        const before = other.hp;
        await a.mouse.move(683, 330);
        await a.mouse.down();
        await until(() => other.hp < before, "server damage did not arrive");
        await a.mouse.up();
        await b.waitForFunction(
          (max) =>
            Number(
              document
                .querySelector(".hull span")
                ?.textContent.match(/HULL\s+(\d+)/)?.[1],
            ) < max,
          before,
        );
        assert.ok(me.hits && me.damage > 0);
        console.log(
          "Browser fire resolved at server and propagated to victim",
          me.hits,
          other.hp,
        );
      } else {
        await a.keyboard.press("m");
        await a.locator(".fullmap canvas").click();
        await a.keyboard.press("Escape");
        await b.locator(".zone").getByText(/⚑/).waitFor();
      }
      if (mode === "Duo") {
        const user = room.members[me.id],
          old = user.socket;
        old.conn.close();
        await until(
          () => user.socket?.connected && user.socket !== old,
          "socket failed to rejoin",
        );
        await until(() => user.input?.seq > 2, "inputs failed after reconnect");
        assert.equal(room.members[me.id].id, user.id);
        console.log("Reconnected and resumed input on original seat");
      }
      for (const p of [a, b]) {
        await p.keyboard.press("Escape");
        await click(p, "Leave match");
      }
      console.log(mode, "matched two isolated browser contexts");
    }
    await a.close();
    await b.close();
  }
  if (task === "weather") {
    const a = await open(false, 3);
    await a.locator(".live").waitFor();
    await a.locator(".playmenu .play").click();
    await a.locator(".ammo").waitFor();
    const { state } = [...api.rooms.values()].find((r) => r.state);
    const p = state.players[0];
    // Controlled weather and a nearby destroyed vehicle to exercise the shaders.
    Object.assign(p, {
      x: 0,
      y: height(0, 0),
      z: 0,
      yaw: 0,
      aim: 0,
      shield: 60,
    });
    Object.assign(state.players[1], { x: 3, y: height(3, -15), z: -15, hp: 0 });
    state.event = 1;
    state.shift = 40;
    await a
      .locator(".shift")
      .filter({ hasText: /Blackout/i })
      .waitFor();
    await shot(a, "night");
    state.event = 2;
    await a
      .locator(".shift")
      .filter({ hasText: /Magnetic storm/i })
      .waitFor();
    await shot(a, "storm");
    await a.close();
  }
  if (task === "all" || task === "net") {
    const a = await open(false, 0);
    await a.locator(".live").waitFor();
    await a.getByLabel("Choose arena").selectOption("blackglass");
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
    assert.equal(await a.locator(".map-name").textContent(), "Blackglass Coast");
    assert.equal(await b.locator(".map-name").textContent(), "Blackglass Coast");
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
