import express from "express";
import helmet from "helmet";
import { Server } from "socket.io";
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createGame, tick } from "../../shared/game.js";
import {
  selection,
  controls,
  validCode,
  snapshot,
  roster,
} from "../../shared/protocol.js";
import { modes } from "../../shared/config.js";
const now = Date.now;
export function service({
  wait = 8000,
  countdown = 3200,
  showcase = false,
} = {}) {
  const prod = process.env.NODE_ENV === "production";
  const origins = (process.env.CLIENT_ORIGIN || "").split(",").filter(Boolean);
  if (
    prod &&
    (!origins.length ||
      origins.some((o) => !/^https:\/\/[-.a-z0-9]+$/i.test(o)))
  )
    throw Error("Set CLIENT_ORIGIN to exact HTTPS origins");
  const allowed = (o) =>
    origins.includes(o) ||
    (!prod &&
      (!o ||
        /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+):(5173|4173|5267)$/.test(
          o,
        )));
  const app = express(),
    http = createServer(app),
    rooms = new Map(),
    sessions = new Map(),
    rates = new Map();
  const io = new Server(http, {
    maxHttpBufferSize: 2048,
    transports: ["websocket"],
    perMessageDeflate: { threshold: 768 },
    allowRequest: (req, cb) => cb(null, allowed(req.headers.origin)),
    cors: { origin: (o, cb) => cb(null, allowed(o)) },
  });
  app.disable("x-powered-by");
  if (showcase && !prod) {
    app.use(
      express.static(
        fileURLToPath(new URL("../../client/dist/", import.meta.url)),
      ),
    );
  }
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.get("/health", (_, res) =>
    res.json({
      ok: true,
      rooms: rooms.size,
      rssMB: Math.round(process.memoryUsage().rss / 1048576),
    }),
  );
  function budget(key, limit, period) {
    let b = rates.get(key);
    if (!b || now() >= b.until) {
      b = { count: 0, until: now() + period };
      rates.set(key, b);
    }
    return ++b.count <= limit;
  }
  app.post("/session", (req, res) => {
    const origin = req.get("origin");
    if (!allowed(origin)) return res.sendStatus(403);
    res.set("Cache-Control", "no-store");
    if (origin) res.set("Access-Control-Allow-Origin", origin).vary("Origin");
    if (!budget(req.ip, 60, 60000) || sessions.size >= 4096)
      return res.sendStatus(429);
    const token = randomBytes(32).toString("hex"),
      id = randomUUID();
    sessions.set(token, {
      id,
      expires: now() + 3600000,
      room: null,
      socket: null,
    });
    res.json({ token, id });
  });
  io.use((socket, next) => {
    const user = sessions.get(socket.handshake.auth?.token);
    if (!user || user.expires < now() || user.socket?.connected)
      return next(Error("Session unavailable"));
    socket.data.user = user;
    user.socket = socket;
    next();
  });
  function list(r) {
    const members = r.members.map((m, i) => ({
      name: m.data.name,
      id: m.id,
      team: Math.floor(i / modes[r.mode]),
      connected: !!m.socket?.connected,
    }));
    r.members.forEach((m, i) =>
      m.socket?.emit("room", {
        code: r.private ? r.code : null,
        mode: r.mode,
        map: r.map,
        members,
        host: i === 0,
        seconds: r.deadline
          ? Math.max(0, Math.ceil((r.deadline - now()) / 1000))
          : null,
        starting: r.starting,
      }),
    );
  }
  function leave(user) {
    const r = user.room;
    if (!r) return;
    user.room = null;
    user.input = null;
    if (r.state) {
      const i = r.members.indexOf(user);
      r.state.players[i].bot = true;
      r.members[i] = { id: user.id, data: user.data };
      for (const m of r.members) m.socket?.emit("roster", roster(r.state));
    } else {
      r.members.splice(r.members.indexOf(user), 1);
      list(r);
    }
    if (!r.members.some((m) => m.room === r)) rooms.delete(r.code);
  }
  function begin(r, user) {
    const id = r.members.indexOf(user);
    user.socket?.emit("start", { id, map: r.map, people: roster(r.state) });
    user.socket?.emit("state", snapshot(r.state, id, user.input?.seq || 0));
  }
  io.on("connection", (socket) => {
    const user = socket.data.user;
    if (user.away && !user.room) socket.emit("idle");
    user.away = 0;
    if (user.room?.state) begin(user.room, user);
    else if (user.room) list(user.room);
    const reject = (message) => socket.emit("problem", message);
    socket.use(([event], next) => {
      if (!budget(user.id, 80, 1000)) return;
      if (event !== "input" && !budget(user.id + "actions", 18, 1000)) return;
      next();
    });
    socket.on("enter", (d) => {
      const data = selection(d);
      if (!data || !["join", "create", "play"].includes(d.kind))
        return reject("Invalid selection");
      if (user.room) leave(user);
      let r;
      if (d.kind === "join") {
        if (
          !validCode(d.code) ||
          !(r = rooms.get(d.code)) ||
          !r.private ||
          r.state ||
          r.starting ||
          r.members.length >= 16
        )
          return reject("Room unavailable or already in battle");
      } else if (d.kind === "play")
        r = [...rooms.values()].find(
          (a) =>
            !a.private &&
            !a.starting &&
            !a.state &&
            a.mode === data.mode &&
            a.map === data.map &&
            a.members.length < 16,
        );
      if (!r) {
        if (rooms.size >= 48) return reject("All arenas busy. Try practice.");
        let code;
        do {
          code = randomBytes(3).toString("hex").toUpperCase();
        } while (rooms.has(code));
        const priv = d.kind === "create";
        r = {
          code,
          mode: data.mode,
          map: data.map,
          private: priv,
          members: [],
          deadline: priv ? null : now() + wait,
          starting: false,
          duration: priv && d.fast ? 180 : 360,
        };
        rooms.set(code, r);
      }
      user.data = data;
      user.room = r;
      user.input = null;
      r.members.push(user);
      if (r.members.length === 16 && !r.private) r.deadline = now();
      list(r);
    });
    socket.on("launch", () => {
      const r = user.room;
      if (r?.private && r.members[0] === user && !r.state && !r.starting) {
        r.deadline = now();
        r.touched = 0;
      }
    });
    socket.on("leave", () => leave(user));
    socket.on("input", (d) => {
      if (!user.room?.state) return;
      const u = controls(d);
      if (u && u.seq > (user.input?.seq ?? -1)) {
        user.input = u;
        user.last = now();
      }
    });
    socket.on("mark", (m) => {
      const r = user.room,
        s = r?.state;
      if (
        !s ||
        !Number.isFinite(m?.x) ||
        !Number.isFinite(m?.z) ||
        Math.max(Math.abs(m.x), Math.abs(m.z)) > 1000
      )
        return;
      const p = s.players[r.members.indexOf(user)];
      if (p.hp) s.marks[p.team] = { x: m.x, z: m.z };
    });
    socket.on("pingCheck", () => socket.emit("pongCheck"));
    socket.on("disconnect", () => {
      if (user.socket === socket) {
        user.socket = null;
        user.away = now();
        user.input = null;
        if (user.room && !user.room.state) list(user.room);
      }
    });
  });
  let last = performance.now(),
    lag = 0;
  const timer = setInterval(() => {
    const time = performance.now();
    lag = Math.min(200, lag + time - last);
    last = time;
    while (lag >= 1000 / 30) {
      lag -= 1000 / 30;
      for (const r of rooms.values()) {
        if (r.finished) {
          if (now() - r.finished > 60000) {
            rooms.delete(r.code);
            for (const m of r.members) if (m.room === r) m.room = null;
          }
          continue;
        }
        if (!r.state) {
          if (!r.deadline) continue;
          if (r.deadline <= now()) {
            if (!r.starting) {
              r.starting = true;
              r.deadline = now() + countdown;
              list(r);
            } else {
              r.state = createGame({
                mode: r.mode,
                map: r.map,
                people: r.members.map((m) => m.data),
                duration: r.duration,
              });
              r.members.forEach((m) => begin(r, m));
            }
          } else if (!r.touched || now() - r.touched >= 500) {
            list(r);
            r.touched = now();
          }
          continue;
        }
        const s = r.state;
        tick(
          s,
          r.members.map((m) => (now() - m.last < 350 ? m.input : null)),
        );
        if (s.winner !== null) r.finished = now();
        if (s.tick % 2 === 0 || r.finished)
          r.members.forEach((m, i) => {
            if (!m.socket) return;
            const out = snapshot(s, i, m.input?.seq || 0);
            if (r.finished) m.socket.emit("state", out);
            else m.socket.volatile.emit("state", out);
          });
      }
    }
  }, 10);
  const sweep = setInterval(() => {
    for (const [key, b] of rates) if (b.until < now()) rates.delete(key);
    for (const [token, u] of sessions) {
      if (u.away && now() - u.away > 30000 && u.room) leave(u);
      if (u.expires < now()) {
        leave(u);
        u.socket?.disconnect(true);
        sessions.delete(token);
      }
    }
  }, 1000);
  return {
    http,
    io,
    rooms,
    close() {
      clearInterval(timer);
      clearInterval(sweep);
      return new Promise((done) => io.close(done));
    },
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const server = service(),
    port = Number(process.env.PORT) || 3001;
  server.http.listen(port, () => console.log("Wargrid listening on", port));
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => server.close().then(() => process.exit(0)));
}
