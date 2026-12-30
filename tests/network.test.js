import test from "node:test";
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { service } from "../server/src/index.js";
import { blank } from "../shared/config.js";
import { once } from "node:events";
test("production rejects missing or unlisted origins", async (t) => {
  const original = process.env.NODE_ENV,
    origins = process.env.CLIENT_ORIGIN;
  const restore = (key, value) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };
  t.after(() => {
    restore("NODE_ENV", original);
    restore("CLIENT_ORIGIN", origins);
  });
  process.env.NODE_ENV = "production";
  process.env.CLIENT_ORIGIN = "*";
  assert.throws(() => service(), /HTTPS/);
  process.env.CLIENT_ORIGIN = "https://game.example";
  const api = service();
  t.after(() => api.close());
  api.http.listen(0, "127.0.0.1");
  await once(api.http, "listening");
  const request = (origin) =>
    fetch("http://127.0.0.1:" + api.http.address().port + "/session", {
      method: "POST",
      headers: origin ? { origin } : {},
    });
  assert.equal((await request()).status, 403);
  assert.equal((await request("https://other.example")).status, 403);
  assert.equal((await request("https://game.example")).status, 200);
});
test("development accepts RFC 1918 LAN origins on the Vite port", async (t) => {
  const api = service();
  t.after(() => api.close());
  api.http.listen(0, "127.0.0.1");
  await once(api.http, "listening");
  const response = await fetch(
    "http://127.0.0.1:" + api.http.address().port + "/session",
    {
      method: "POST",
      headers: { origin: "http://172.20.4.12:5173" },
    },
  );
  assert.equal(response.status, 200);
});
test(
  "sixteen distinct live sockets in one squad match",
  { timeout: 10000 },
  async (t) => {
    const api = service({ wait: 1200, countdown: 40 });
    api.http.listen(0, "127.0.0.1");
    await once(api.http, "listening");
    const url = "http://127.0.0.1:" + api.http.address().port;
    const clients = [];
    t.after(async () => {
      clients.forEach((c) => c.disconnect());
      await api.close();
    });
    await Promise.all(
      Array.from({ length: 16 }, async () => {
        const { token } = await (
          await fetch(url + "/session", { method: "POST" })
        ).json();
        const c = io(url, {
          auth: { token },
          transports: ["websocket"],
          reconnection: false,
        });
        clients.push(c);
        await once(c, "connect");
      }),
    );
    const results = await Promise.all(
      clients.map(async (c, i) => {
        c.emit("enter", {
          kind: "play",
          mode: "Squad",
          car: i % 8,
          color: i % 6,
          name: "R" + i,
        });
        const [d] = await once(c, "start");
        assert.equal(d.people.filter((p) => p.bot).length, 0);
        assert.equal(new Set(d.people.map((a) => a.team)).size, 4);
        c.emit("input", { ...blank(), seq: 1, gas: 0.9 });
        let state;
        do {
          [state] = await once(c, "state");
        } while (!state.seq || state.tick < 8);
        assert.ok(state.players[d.id][12] > 0);
        return d.id;
      }),
    );
    assert.equal(new Set(results).size, 16);
    assert.equal(api.rooms.size, 1);
  },
);
test(
  "real sockets, sessions, room authority, rejoin and matchmaking",
  { timeout: 12000 },
  async (t) => {
    const server = service({ wait: 160, countdown: 60 });
    server.http.listen(0, "127.0.0.1");
    await once(server.http, "listening");
    const url = "http://127.0.0.1:" + server.http.address().port;
    const clients = [];
    t.after(async () => {
      clients.forEach((c) => c.close());
      await server.close();
    });
    const session = async () =>
      await (await fetch(url + "/session", { method: "POST" })).json();
    const connect = (token) => {
      const s = io(url, {
        auth: { token },
        transports: ["websocket"],
        reconnection: false,
      });
      clients.push(s);
      return s;
    };
    const a = await session(),
      b = await session();
    assert.notEqual(a.id, b.id);
    await once(connect("invalid"), "connect_error");
    let x = connect(a.token),
      y = connect(b.token);
    await Promise.all([once(x, "connect"), once(y, "connect")]);
    const data = {
      mode: "Duo",
      map: "alpine",
      car: 0,
      color: 1,
      name: "Joe",
    };
    x.emit("enter", { ...data, kind: "create" });
    const [{ code }] = await once(x, "room");
    y.emit("enter", { ...data, kind: "join", code });
    const [room] = await once(y, "room");
    assert.equal(room.members.length, 2);
    assert.equal(room.map, "alpine");
    y.emit("launch");
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(server.rooms.get(code).starting, false);
    x.emit("launch");
    const [[first], [second]] = await Promise.all([
      once(x, "start"),
      once(y, "start"),
    ]);
    assert.equal(first.people.length, 16);
    assert.equal(first.map, "alpine");
    assert.equal(second.id, 1);
    const s = server.rooms.get(code).state;
    assert.equal(s.map, "alpine");
    x.emit("input", { ...blank(), seq: 1, gas: 100, hp: 999 });
    await once(y, "state");
    assert.equal(s.players[0].speed, 0);
    x.emit("input", { ...blank(), seq: 2, gas: 1, hp: 999 });
    await once(y, "state");
    await once(y, "state");
    assert.ok(s.players[0].speed > 0 && s.players[0].hp < 999);
    x.disconnect();
    await new Promise((r) => setTimeout(r, 80));
    x = connect(a.token);
    const [again] = await once(x, "start");
    assert.equal(again.id, 0);
    for (const mode of ["Solo", "Duo", "Squad"]) {
      x.emit("enter", { ...data, kind: "play", mode });
      y.emit("enter", { ...data, kind: "play", mode });
      const [[one], [two]] = await Promise.all([
        once(x, "start"),
        once(y, "start"),
      ]);
      assert.notEqual(one.id, two.id);
      assert.equal(one.people[0].team === one.people[1].team, mode !== "Solo");
    }
    const responses = await Promise.all(
      Array.from({ length: 61 }, () =>
        fetch(url + "/session", { method: "POST" }),
      ),
    );
    assert.ok(responses.some((r) => r.status === 429));
  },
);
