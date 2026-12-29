// Smoke test an unmodified build and real server. No intercepted traffic or fixtures.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const front = new URL(process.argv[2] || "http://127.0.0.1:5267").origin;
const backend = new URL(process.argv[3] || front).origin;
const health = await fetch(backend + "/health", {
  signal: AbortSignal.timeout(95000),
});
assert.ok(
  health.ok && (await health.json()).ok,
  "Missing healthy game service",
);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
async function join(link) {
  const page = await browser.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", (err) => errors.push(err.message));
  const ws = page.waitForEvent("websocket", {
    predicate: (s) => {
      const u = new URL(s.url());
      return (
        u.host === new URL(backend).host &&
        u.pathname === "/socket.io/" &&
        u.protocol === (backend.startsWith("https:") ? "wss:" : "ws:")
      );
    },
  });
  const session = page.waitForResponse(
    (r) => r.url() === backend + "/session" && r.request().method() === "POST",
  );
  const [entry, , response] = await Promise.all([page.goto(link), ws, session]);
  assert.ok(entry.ok() && response.ok());
  assert.equal(new URL(page.url()).origin, front);
  await page.locator(".live").waitFor();
  await page.locator(".loading").waitFor({ state: "hidden" });
  const { id } = await response.json();
  assert.ok(id);
  return { page, id };
}
try {
  const { page: a, id } = await join(front);
  await a.getByRole("button", { name: "Duo", exact: true }).click();
  await a.getByRole("button", { name: "Create room", exact: true }).click();
  await a.locator(".dialog .primary").click();
  const link = await a.getByLabel("Invitation URL").inputValue();
  assert.equal(new URL(link).origin, front);
  const { page: b, id: other } = await join(link);
  assert.notEqual(id, other);
  await b.locator(".dialog .primary").click();
  await a.getByText(/2 \/ 16/).waitFor();
  await a.getByRole("button", { name: "Start match", exact: true }).click();
  await Promise.all([a, b].map((p) => p.locator(".ammo").waitFor()));
  await a.keyboard.press("m");
  await a.locator(".fullmap canvas").click();
  await a.keyboard.press("Escape");
  await b.locator(".zone").getByText(/⚑/).waitFor();
  for (const p of [a, b]) {
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Leave match", exact: true }).click();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Verified anonymous sessions, WebSockets, Duo invitation and waypoint",
    front,
    backend,
  );
} finally {
  await browser.close();
}
