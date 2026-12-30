import { create } from "zustand";
import { io } from "socket.io-client";
import { createGame, tick } from "../../../shared/game.js";
import { drive } from "../../../shared/drive.js";
import { blank, clamp, angle, dt, maps } from "../../../shared/config.js";
import {
  unpack,
  cleanName,
  validCode,
  focus,
} from "../../../shared/protocol.js";
import { audio } from "../game/audio/sound.js";
const stored = () => {
  try {
    return JSON.parse(localStorage.getItem("wg") || "{}");
  } catch {
    return {};
  }
};
const name =
  ["Ghost", "Echo", "Viper", "Storm", "Rogue"][Math.floor(Math.random() * 5)] +
  Math.floor(1000 + Math.random() * 9000);
export const touch =
  matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints > 0;
const invite = new URL(location.href).searchParams.get("room")?.toUpperCase();
export const suggested = touch || navigator.hardwareConcurrency < 6 ? 1 : 2;
export const useUI = create(() => ({
  page: "lobby",
  panel: validCode(invite) ? "join" : null,
  code: invite || "",
  status: "Connecting",
  error: "",
  mode: "Solo",
  room: null,
  me: 0,
  cam: 0,
  board: false,
  map: false,
  online: false,
  loading: true,
  aiming: false,
  settings: {
    name,
    car: 0,
    color: 0,
    map: "foundry",
    stripe: true,
    lights: true,
    quality: suggested,
    fov: 65,
    shake: true,
    adaptive: true,
    blur: true,
    fx: 60,
    music: 32,
    engine: 38,
    muted: false,
    difficulty: 1,
    sens: 1,
    north: true,
    fps: false,
    left: false,
    played: 0,
    wins: 0,
    padFire: 5,
    ...stored(),
  },
}));
export const ui = useUI.getState,
  set = useUI.setState;
export function save(change) {
  const settings = { ...ui().settings, ...change };
  set({ settings });
  try {
    localStorage.setItem("wg", JSON.stringify(settings));
  } catch {}
}
export const game = {
  state: null,
  map: "foundry",
  people: [],
  input: blank(),
  keys: {},
  mouse: { x: 0, y: 0 },
  yaw: 0,
  turret: 0,
  drag: false,
  ping: null,
  fps: 0,
  seq: 0,
  pending: [],
  zoom: 1,
  rev: 0,
  preview: 0,
  seen: 0,
};
const url =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.DEV || location.port === "4173"
    ? location.protocol + "//" + location.hostname + ":3001"
    : location.origin);
const socket = io(url, {
  autoConnect: false,
  transports: ["websocket"],
  reconnectionDelayMax: 4000,
});
let token,
  retry,
  beat,
  lastState = 0;
async function connect() {
  try {
    const res = await fetch(url + "/session", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw Error("session request returned HTTP " + res.status);
    token = (await res.json()).token;
    socket.auth = { token };
    socket.connect();
  } catch (error) {
    set({
      status: "Offline",
      error:
        "Cannot reach the game server at " +
        url +
        ". Start the server or set VITE_SERVER_URL to its public origin. " +
        (error instanceof Error ? error.message : String(error)),
    });
    retry = setTimeout(connect, 10000);
  }
}
socket.on("connect", () => {
  set({ status: "Online", error: "" });
  ping();
});
socket.on("disconnect", (reason) => {
  set({ status: "Reconnecting" });
  if (reason === "io server disconnect") {
    if (ui().online) home();
    connect();
  }
});
socket.on("connect_error", (e) => {
  set({
    status: "Offline",
    error: "The game server rejected or lost the connection: " + e.message,
  });
  if (!socket.active) {
    clearTimeout(retry);
    if (ui().online) home();
    retry = setTimeout(connect, 4500);
  }
});
function ping() {
  if (socket.connected) {
    beat = performance.now();
    socket.emit("pingCheck");
  }
}
setInterval(ping, 3500);
socket.on(
  "pongCheck",
  () => (game.ping = Math.round(performance.now() - beat)),
);
socket.on("roster", (people) => {
  if (ui().online) game.people = people;
});
socket.on("idle", () => {
  if (ui().online && ui().page !== "result") {
    home();
    set({
      panel: "error",
      error: "The reconnection window expired. Join another match.",
    });
  }
});
socket.on("problem", (error) =>
  set({ page: "lobby", online: false, error, panel: "error" }),
);
socket.on("room", (room) => {
  if (ui().online) set({ page: "queue", panel: null, room, mode: room.mode });
});
function start(me) {
  game.round = (game.round || 0) + 1;
  game.projection = {};
  game.target = null;
  game.stick = false;
  game.keys = {};
  game.input = blank();
  game.pending = [];
  game.seen = 0;
  game.mouse = { x: 0, y: 0 };
  game.zoom = 1;
  game.seq = 0;
  set({
    page: "match",
    round: game.round,
    panel: null,
    map: false,
    board: false,
    cam: 0,
    me,
    aiming: false,
  });
}
socket.on("start", ({ people, id, map }) => {
  if (!ui().online) return;
  game.map = map || "foundry";
  game.people = people;
  game.state = null;
  start(id);
});
socket.on("state", (d) => {
  const { online, me } = ui();
  if (!online || !game.people.length) return;
  const s = unpack(d, game.people);
  game.pending = game.pending.filter((u) => u.seq > d.seq).slice(-7);
  const p = s.players[me];
  if (p.hp)
    for (const u of game.pending) drive(p, u, s.event, new Set(s.broken));
  game.state = s;
  lastState = performance.now();
  finish();
});
function finish() {
  const s = game.state;
  if (s.winner === null || ui().page !== "match") return;
  const { settings, me } = ui();
  const won = s.winner === s.players[me].team;
  save({ played: settings.played + 1, wins: settings.wins + Number(won) });
  set({ page: "result", panel: null, map: false, board: false });
  audio.cue(won ? "win" : "lose");
}
export function home() {
  if (ui().online) socket.emit("leave");
  game.state = null;
  game.people = [];
  game.keys = {};
  game.input = blank();
  set({
    page: "lobby",
    room: null,
    panel: null,
    online: false,
    map: false,
    board: false,
    aiming: false,
    error: "",
  });
}
export function enter(kind = "play", code = "", fast = false) {
  const { settings, mode } = ui();
  const map = maps.find((candidate) => candidate.id === settings.map)?.id || maps[0].id;
  audio.activate();
  const player = {
    name: cleanName(settings.name) || name,
    car: settings.car,
    color: settings.color,
    stripe: settings.stripe,
  };
  if (kind === "practice") {
    if (ui().online) socket.emit("leave");
    set({ online: false, room: null });
    game.state = createGame({
      people: [player],
      mode,
      map,
      difficulty: settings.difficulty,
    });
    game.map = game.state.map;
    start(0);
    return;
  }
  if (!socket.connected) {
    set({
      panel: "error",
      error:
        ui().error ||
        "Game server unavailable at " +
          url +
          ". Practice works offline; check the server URL and allowed origin.",
    });
    return;
  }
  game.state = null;
  game.people = [];
  set({
    online: true,
    page: "queue",
    room: null,
    panel: null,
    error: "",
    map: false,
    board: false,
  });
  socket.emit("enter", {
    kind,
    ...player,
    mode,
    map,
    code,
    fast,
  });
}
export function launch() {
  socket.emit("launch");
}
export function waypoint(pt) {
  if (ui().online) socket.emit("mark", pt);
  else game.state.marks[game.state.players[0].team] = pt;
}
export function release() {
  game.keys = {};
  game.input = blank();
  game.drag = false;
  set({ board: false, aiming: false });
}
export function controls() {
  save({});
  window.addEventListener("blur", release);
  window.addEventListener("pointerdown", () => audio.activate(), {
    passive: true,
  });
  window.addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      if (ui().map) set({ map: false });
      else if (ui().panel) set({ panel: null });
      else if (ui().page === "match") set({ panel: "settings" });
      else if (ui().page === "garage") set({ page: "lobby" });
      release();
      return;
    }
    if (ui().page !== "match" || ui().panel) return;
    if (e.code === "Tab" || e.code === "Space") e.preventDefault();
    if (!e.repeat) {
      if (e.code === "KeyC") set({ cam: (ui().cam + 1) % 3 });
      if (e.code === "KeyM") set({ map: !ui().map });
      if (e.code === "Tab") set({ board: true });
    }
    game.keys[e.code] = 1;
  });
  window.addEventListener("keyup", (e) => {
    delete game.keys[e.code];
    if (e.code === "Tab") set({ board: false });
  });
  window.addEventListener("pointerup", (e) => {
    if (e.pointerType === "mouse") {
      game.input.fire = false;
      set({ aiming: false });
    }
    game.drag = false;
  });
  window.addEventListener("pointermove", (e) => {
    if (game.drag && ui().page !== "match") game.yaw += e.movementX * 0.012;
    if (e.pointerType === "mouse" && ui().page === "match") {
      game.mouse = {
        x: (e.clientX / innerWidth) * 2 - 1,
        y: (e.clientY / innerHeight) * 2 - 1,
      };
      game.stick = false;
    }
  });
  connect();
}
export function aimPlayer(p) {
  if (game.stick) return angle(p.yaw + game.stickAngle);
  const m = game.mouse;
  if (ui().cam !== 1 && game.projection) {
    let closest = 0.12;
    game.target = null;
    for (const [id, point] of Object.entries(game.projection)) {
      const q = game.state.players[id];
      if (!q?.hp || q.team === p.team || !point.visible) continue;
      const delta = Math.hypot(m.x - point.x, m.y - point.y);
      if (delta < closest) {
        closest = delta;
        game.target = q;
      }
    }
    if (game.target)
      return Math.atan2(game.target.x - p.x, p.z - game.target.z);
  }
  return angle(
    p.yaw +
      Math.atan2(m.x * ui().settings.sens, Math.max(-0.6, 0.58 - m.y * 1.2)),
  );
}
let prevPad = false;
function read(p) {
  const { keys: k, input: i } = game,
    { settings } = ui();
  if (ui().panel || ui().map) return { ...blank(), aim: p.aim };
  const pad = navigator.getGamepads?.()[0],
    b = (n) => pad?.buttons[n]?.value || 0;
  let stick = pad?.axes[0] || 0;
  if (pad && Math.hypot(pad.axes[2], pad.axes[3]) > 0.3) {
    game.stick = true;
    game.stickAngle = Math.atan2(pad.axes[2], -pad.axes[3]);
  }
  if (b(3) && !prevPad) set({ cam: (ui().cam + 1) % 3 });
  prevPad = b(3) > 0;
  return {
    gas: clamp((k.KeyW || 0) - (k.KeyS || 0) + i.gas + b(7) - b(6), -1, 1),
    turn: clamp(
      (k.KeyD || 0) -
        (k.KeyA || 0) +
        i.turn +
        (Math.abs(stick) > 0.14 ? stick : 0),
      -1,
      1,
    ),
    aim: aimPlayer(p),
    fire: !!(i.fire || b(settings.padFire)),
    slide: !!(k.Space || i.slide || b(1)),
    boost: !!(k.ShiftLeft || k.ShiftRight || i.boost || b(4)),
    shield: !!(k.KeyQ || i.shield || b(12)),
    power: !!(k.KeyE || i.power || b(13)),
    reload: !!(k.KeyR || i.reload || b(2)),
    swap: !!(k.KeyF || i.swap || b(14)),
  };
}
let prevStep = performance.now(),
  pendingTime = 0;
setInterval(() => {
  const now = performance.now(),
    elapsed = now - prevStep;
  prevStep = now;
  const { page, me, online, panel } = ui(),
    s = game.state;
  if (page !== "match" || !s || (!online && panel)) return;
  const p = s.players[me],
    u = read(p);
  if (online) {
    if (!socket.connected || !p.hp || performance.now() - lastState > 1500)
      return;
    u.seq = ++game.seq;
    game.pending.push(u);
    socket.volatile.emit("input", u);
    drive(p, u, s.event, new Set(s.broken));
  } else {
    pendingTime = Math.min(200, pendingTime + elapsed);
    while (pendingTime >= dt * 1000) {
      tick(s, [u]);
      pendingTime -= dt * 1000;
    }
    finish();
  }
}, 1000 * dt);
