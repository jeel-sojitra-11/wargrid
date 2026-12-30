import {
  routes,
  block,
  distance,
  angle,
  districtType,
  courseLength,
  nearestCanal,
  blockSeed,
} from "./drive";
import "./hud.css";
import { region, away, destinations } from "./locations";
import { fleet, paints, selectedColor } from "./fleet";
const lime = "#dbff39",
  paper = "#fcfdff";
const icons = {
  pin: '<path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0"/><circle cx="12" cy="10" r="2.4"/>',
  sunset:
    '<path d="M2 17h20M5 21h14M6 14a6 6 0 1 1 12 0M2 8l2 1M20 9l2-1M12 2v2M4.8 3.9l1.6 1.6M19.2 3.9l-1.6 1.6"/>',
  rain: '<path d="M6 15a5 5 0 1 1 1-10 6.8 6.8 0 0 1 12 4 3 3 0 1 1 0 6M10 14l-3 6M16 14l-3 6"/>',
  pause: '<path d="M8.5 6v12m7-12v12" stroke-width="4"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  flag: '<path d="M3 22V3M3 4q5-3 9-1t9 0v12q-5 2-9 0t-9 1"/><path fill="currentColor" stroke="none" d="M3 4l6-2v6l-6 2zm6 4 6 1v6l-6-1zm6-5h6v6h-6z"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  go: '<path d="M5 15l7-7 7 7"/>',
  back: '<path d="M5 9l7 7 7-7"/>',
  mute: '<path d="M2 9h4l6-5v16l-6-5H2zM16 9l6 6m0-6-6 6"/>',
  sound: '<path d="M2 9h4l6-5v16l-6-5H2zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
};
const icon = (k) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  icons[k] +
  "</svg>";
const $ = (id) => document.getElementById(id);
const clock = (s) =>
  [Math.floor(s / 60), Math.floor(s % 60), Math.floor(s * 100) % 100]
    .map((v, i) => (i === 1 ? ":" : i ? "." : "") + String(v).padStart(2, "0"))
    .join("");
const title =
  '<div class="brand"><i></i><i></i><i></i><b>APEX<span>DRIVE</span></b></div>';
function dial(ctx, rpm) {
  const p = ctx;
  p.setTransform(2, 0, 0, 2, 250, 250);
  p.clearRect(-125, -125, 250, 250);
  const rad = (x) => ((-198 + 29.5 * x) * Math.PI) / 180;
  function stroke(a, b, r, width, col) {
    p.beginPath();
    p.arc(0, 0, r, rad(a), rad(b));
    p.lineWidth = width;
    p.strokeStyle = col;
    p.stroke();
  }
  stroke(0, 8.5, 111, 2, "#ffffff60");
  stroke(0, 8.5, 102, 11, "#18202bad");
  stroke(7, 8.5, 102, 11, "#fc394a");
  stroke(0, rpm / 1000, 102, 11, rpm > 7350 ? "#ff5245" : lime);
  for (let i = 0; i < 43; i++) {
    p.save();
    p.rotate(rad(i / 5));
    p.fillStyle = i < rpm / 200 ? "#161b25" : paper;
    p.globalAlpha = i % 5 ? 0.65 : 1;
    p.fillRect(i % 5 ? 102 : 94, -0.85, i % 5 ? 6 : 14, i % 5 ? 1 : 2);
    p.restore();
  }
  p.font = "italic bold 14px Arial";
  p.textAlign = "center";
  p.textBaseline = "middle";
  for (let i = 0; i <= 8; i++) {
    p.fillStyle = i === 0 ? lime : i > 6 ? "#ff6c78" : paper;
    p.fillText(i, 84 * Math.cos(rad(i)), 84 * Math.sin(rad(i)));
  }
}
function map(canvas, w, full) {
  const p = canvas.getContext("2d"),
    c = w.car;
  const sz = canvas.width / 2;
  p.setTransform(1, 0, 0, 1, sz, sz);
  p.fillStyle = "#101622df";
  p.fillRect(-sz, -sz, sz * 2, sz * 2);
  p.save();
  if (!full) p.rotate(-c.yaw);
  // The navigation display samples only the visible streets. The course
  // overview scales around the route and never iterates to the world origin.
  const xs = w.nodes.map((n) => n.x),
    zs = w.nodes.map((n) => n.z);
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const midZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  const radius = Math.max(
    410,
    (Math.max(...xs) - Math.min(...xs)) * 0.58,
    (Math.max(...zs) - Math.min(...zs)) * 0.58,
  );
  const local =
    !full ||
    Math.max(Math.abs(c.x - midX), Math.abs(c.z - midZ)) > radius * 1.3;
  const cx = local ? c.x : midX,
    cz = local ? c.z : midZ;
  const extent = full ? (local ? 460 : radius) : 162;
  const scale = sz / extent;
  const marker = full ? extent / 380 : 1;
  p.scale(scale, scale);
  p.translate(-cx, -cz);
  const reach = Math.ceil(extent / block) + 1;
  const ix = Math.round(cx / block),
    iz = Math.round(cz / block);
  for (let i = ix - reach; i <= ix + reach; i++)
    for (let j = iz - reach; j <= iz + reach; j++) {
      const x = i * block,
        z = j * block,
        kind = districtType(i, j);
      p.fillStyle =
        kind === "canal"
          ? "#12748a"
          : kind === "garden"
            ? "#325948"
            : kind === "marina"
              ? "#2c4253"
              : "#242d39";
      if (kind === "canal") p.fillRect(x + 22, z + 7, 68, 98);
      else
        for (let a = 0; a < 2; a++)
          for (let b = 0; b < 2; b++)
            p.fillRect(x + 11 + a * 48, z + 11 + b * 48, 42, 42);
      p.fillStyle = scale < 0.5 ? "#526273" : "#77838c";
      p.fillRect(x - 6, z - 6, block + 12, 12);
      p.fillRect(x - 6, z - 6, 12, block + 12);
    }
  const path = w.cp
    ? [w.nodes[w.cp - 1], ...w.nodes.slice(w.cp)]
    : [{ x: 0, z: 44 }, ...w.nodes];
  p.lineJoin = "round";
  p.lineWidth = full ? 6.5 * marker : 5.6;
  p.strokeStyle = lime;
  p.beginPath();
  for (const a of path) p.lineTo(a.x, a.z);
  p.stroke();
  const target = w.nodes[Math.min(w.cp, w.nodes.length - 1)];
  p.fillStyle = lime;
  p.strokeStyle = "#121624";
  p.lineWidth = 2 * marker;
  p.beginPath();
  p.arc(target.x, target.z, full ? 12 * marker : 9, 0, Math.PI * 2);
  p.fill();
  p.stroke();
  p.fillStyle = "#17212e";
  p.fillRect(target.x - 3.3, target.z - 3, 7, 6);
  for (const a of w.rivals) {
    p.fillStyle = "#ff4265";
    p.beginPath();
    p.arc(a.x, a.z, 5 * marker, 0, 7);
    p.fill();
  }
  p.translate(c.x, c.z);
  p.rotate(c.yaw);
  if (full) p.scale(1.5 * marker, 1.5 * marker);
  p.lineWidth = 2.3;
  p.fillStyle = paper;
  p.beginPath();
  p.moveTo(0, -16);
  p.lineTo(-11, 11);
  p.lineTo(0, 6);
  p.lineTo(11, 11);
  p.closePath();
  p.stroke();
  p.fill();
  p.restore();
  if (!full) {
    p.rotate(-c.yaw);
    p.translate(0, -sz + 25);
    p.rotate(c.yaw);
    p.fillStyle = paper;
    p.font = "bold 23px Arial";
    p.textAlign = "center";
    p.fillText("N", 0, 8);
  }
}
const km = (route) => (courseLength(route) / 1000).toFixed(1) + " km";
const models = fleet.map((v) => v.name);
const skies = ["Dynamic", "Clear", "Rain"];
export function setup(w, s, input, player, audio) {
  $("hud").innerHTML = `<div id="instruments">
  <header>${title}
  <button id="event"><em>${icon("flag")}</em><div><small id="type">STREET RACE</small><strong id="raceName"></strong><div id="start"><kbd>ENTER</kbd> Start race</div></div></button>
  </header>
  <aside><button class="location" id="locations" aria-label="Choose location">${icon("pin")}<b id="place"></b><i></i><span id="weather"></span><b id="hour"></b><span class="chev">⌄</span></button>
  <button id="pause" aria-label="Pause game">${icon("pause")}</button></aside>
  <div id="timing"></div>
  <button id="mini" aria-label="Open city map"><canvas id="radar" width="400" height="400"></canvas></button>
  <div id="speedo"><canvas width="500" height="500" id="dial"></canvas><div id="numbers"><div id="speed"></div><div class="units"><strong id="gear">1</strong> KM/H</div><div id="nitro"><div id="nitroFill"></div></div></div></div>
  <div id="tips"><span><kbd>W A S D</kbd> Drive</span><span><kbd>SHIFT</kbd> Boost</span><span><kbd>SPACE</kbd> Drift</span><span><kbd>C</kbd> Camera</span><span><kbd>R</kbd> Reset</span><span id="inspectTip"><kbd>V</kbd> Inspect</span></div>
  <div id="touch">${["left", "right", "boost", "drift", "back", "go"].map((k) => '<button data-key="' + k + '">' + (k === "drift" ? "DRIFT" : k === "boost" ? "BOOST" : icon(k)) + "</button>").join("")}</div>
  <button id="inspect" hidden aria-label="Exit car inspection"></button>
  <div id="guide"></div><div id="flash"></div><div id="drift"></div>
 </div>
 <div id="overlay" hidden><section id="panel"></section></div>`;
  const keymap = {
    KeyW: "go",
    ArrowUp: "go",
    KeyS: "back",
    ArrowDown: "back",
    KeyA: "left",
    ArrowLeft: "left",
    KeyD: "right",
    ArrowRight: "right",
    Space: "drift",
    ShiftLeft: "boost",
    ShiftRight: "boost",
  };
  let prev = "",
    timer = 0,
    menu = "",
    lastTick = -1,
    lastMap = -1,
    lastSpeed = "";
  function label(id, value) {
    const element = $(id);
    if (element.textContent !== String(value)) element.textContent = value;
  }
  const held = new Map();
  function setControl(source, key) {
    const old = held.get(source);
    if (key) held.set(source, key);
    else held.delete(source);
    if (old) input[old] = Array.from(held.values()).includes(old);
    if (key) input[key] = true;
  }
  function release() {
    held.clear();
    for (const key in input) input[key] = false;
  }
  function close() {
    $("overlay").hidden = true;
    s.paused = false;
    menu = "";
    release();
    if (w.mode === "result") w.reset(false);
  }
  function start() {
    audio.start();
    close();
    w.reset(true);
    s.snap = true;
  }
  function reset() {
    if (w.mode === "grid") return;
    w.recover();
    s.snap = true;
  }
  function show(kind) {
    release();
    s.paused = true;
    menu = kind;
    $("overlay").hidden = false;
    if (kind === "locations") {
      destinations($("panel"), `<div class="top">${title}<button id="close" aria-label="Close">${icon("close")}</button></div>`, close);
      return;
    }
    const result = kind === "result",
      mapMode = kind === "map",
      active = w.mode === "race" || w.mode === "grid";
    const best =
      localStorage.getItem("apexdrive-" + w.route) ||
      localStorage.getItem("nightshift-" + w.route);
    $("panel").innerHTML =
      `<div class="top">${title}<button id="close" aria-label="Close">${icon("close")}</button></div>
  <h1>${result ? (w.rank === 1 ? "Victory" : "Race complete") : mapMode ? (away ? region.name : "Bayside map") : "Paused"}</h1>
  ${result ? `<div class="record">${w.rank} / 4 &nbsp; · &nbsp; ${clock(w.elapsed)}</div>` : ""}
  ${mapMode ? '<canvas id="fullMap" width="720" height="720"></canvas>' : ""}
  <div class="row"><small>${km(w.route)}</small><button id="route" ${active ? "disabled" : ""}>${routes[w.route].name} ${active ? "" : "›"}</button></div>
  ${best ? '<div class="row"><small>PERSONAL BEST</small>' + clock(+best) + "</div>" : ""}
  ${
    !mapMode && !result
      ? `
  ${active ? "" : '<button class="preview-car" id="previewCar">Inspect car <kbd>V</kbd></button>'}
  <div class="paint">${paints.map(([, p], i) => '<button aria-label="Paint ' + (i + 1) + '" class="' + (p === selectedColor(localStorage, fleet[s.model]) ? "chosen" : "") + '" style="background:#' + p.toString(16).padStart(6, "0") + '" data-paint="' + i + '"></button>').join("")}</div>
  <div class="row"><small>WEATHER</small><button id="sky">${skies[s.weather]} ›</button></div>
  <div class="row"><small>GRAPHICS</small><button id="graphics">${["Adaptive", "Detail", "High Perf"][s.graphics]} ›</button></div>
  <div class="row"><small>AUDIO</small><button id="audio">${icon(s.sound ? "sound" : "mute")} ${s.sound ? "On" : "Off"}</button></div>
  <div class="row"><small>CAMERA</small><button id="camera">${["Chase", "Far", "Hood", "Cockpit"][s.view]} ›</button></div>
  <p>WASD / Arrows &nbsp; Drive &nbsp; · &nbsp; Shift &nbsp; Nitro Boost &nbsp; · &nbsp; Space &nbsp; Drift<br>M &nbsp; Map &nbsp; · &nbsp; C &nbsp; Camera &nbsp; · &nbsp; R &nbsp; Reset &nbsp; · &nbsp; H &nbsp; Hide HUD</p>`
      : ""
  }
  <footer><button id="resume">${result ? "Free roam" : "Resume"}</button><button id="begin">${active || result ? "Restart race" : "Start race"}</button></footer>
  ${active ? '<button id="quit">Leave race</button>' : ""}`;
    $("close").onclick = $("resume").onclick = close;
    $("begin").onclick = start;
    if ($("quit"))
      $("quit").onclick = () => {
        w.reset(false);
        s.snap = true;
        close();
      };
    $("route").onclick = () => {
      w.route = (w.route + 1) % routes.length;
      const c = w.car;
      w.reset(false);
      w.car = c;
      show(kind);
    };
    if (mapMode) map($("fullMap"), w, true);
    if ($("previewCar")) $("previewCar").onclick = inspect;
    if ($("sky")) {
      $("sky").onclick = () => {
        s.weather = (s.weather + 1) % 3;
        show(kind);
      };
      $("graphics").onclick = () => {
        s.graphics = (s.graphics + 1) % 3;
        localStorage.setItem("apexdrive-graphics", String(s.graphics));
        show(kind);
      };
      $("camera").onclick = () => {
        s.view = (s.view + 1) % 4;
        show(kind);
      };
      $("audio").onclick = () => {
        s.sound = !s.sound;
        if (s.sound) audio.start();
        show(kind);
      };
      document.querySelectorAll("[data-paint]").forEach(
        (btn) =>
          (btn.onclick = () => {
            const color = paints[+btn.dataset.paint][1];
            player.paintMat.color.setHex(color);
            localStorage.setItem("apexdrive-paint-" + fleet[s.model].id, color);
            show(kind);
          }),
      );
    }
  }
  function inspect() {
    if (w.mode !== "roam") return;
    if (s.paused) close();
    s.view = 0;
    s.inspect = !s.inspect;
    if (s.inspect) {
      w.car.v = w.car.lat = w.car.spin = 0;
    }
  }
  $("inspect").onclick = inspect;
  $("pause").onclick = () => show("settings");
  $("locations").onclick = () => { if(w.mode==="roam")show("locations"); };
  $("mini").onclick = () => show("map");
  $("event").onclick = () => (w.mode === "roam" ? start() : show("map"));
  document.querySelectorAll("[data-key]").forEach((btn) => {
    btn.onpointerdown = (e) => {
      btn.setPointerCapture(e.pointerId);
      setControl(e.pointerId, btn.dataset.key);
      audio.start();
    };
    btn.onpointermove = (e) => {
      if (!btn.hasPointerCapture(e.pointerId) || !held.has(e.pointerId)) return;
      const key = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest("[data-key]")?.dataset.key;
      if (key) setControl(e.pointerId, key);
    };
    btn.onlostpointercapture = (e) => setControl(e.pointerId, null);
  });
  window.addEventListener("pointerdown", () => audio.start(), { once: true });
  window.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.code === "Tab")
      return;
    if (
      e.target instanceof HTMLButtonElement &&
      (e.code === "Enter" || e.code === "Space") &&
      s.paused
    )
      return;
    e.preventDefault();
    audio.start();
    if (e.code === "Escape" || e.code === "KeyP") {
      if (s.paused) close();
      else show("settings");
      return;
    }
    if (e.code === "KeyV") {
      inspect();
      return;
    }
    if (e.code === "KeyM") {
      if (menu === "map") close();
      else if (!s.paused) show("map");
      return;
    }
    if (s.paused) {
      if (e.code === "Enter" && menu === "result") start();
      return;
    }
    if (keymap[e.code]) setControl(e.code, keymap[e.code]);
    if (e.code === "KeyC") s.view = (s.view + 1) % 4;
    if (e.code === "Enter" && w.mode === "roam") start();
    if (e.code === "KeyR") reset();
    if (e.code === "KeyH") s.hidden = !s.hidden;
  });
  window.addEventListener("keyup", (e) => {
    if (keymap[e.code]) setControl(e.code, null);
  });
  window.addEventListener("blur", () => {
    release();
    if (w.mode === "race" || w.mode === "grid") show("settings");
  });
  return function update() {
    const c = w.car;
    $("instruments").hidden = s.hidden || s.paused;
    if (s.paused) return;
    const racing = w.mode !== "roam";
    if (w.mode === "result") {
      const key = "apexdrive-" + w.route;
      const old =
        localStorage.getItem(key) ||
        localStorage.getItem("nightshift-" + w.route);
      if (!old || w.elapsed < +old)
        localStorage.setItem(key, String(w.elapsed));
      show("result");
      return;
    }
    if (s.hidden || (prev === w.mode && s.t - lastTick < 1 / 35)) return;
    lastTick = s.t;
    if (prev !== w.mode) {
      prev = w.mode;
      timer = w.mode === "race" ? s.t + 1.1 : 0;
      $("start").hidden = racing;
      $("timing").hidden = !racing;
    }
    label(
      "type",
      racing
        ? "POSITION   " + w.rank + " / 4"
        : (w.route === 3 ? "ENDURANCE" : "STREET RACE") +
            " · " +
            km(w.route).toUpperCase(),
    );
    $("inspect").hidden = !s.inspect;
    $("inspectTip").hidden = racing || s.inspect;
    if (s.inspect)
      $("inspect").textContent = models[s.model] + "  ·  Exit view  ×";
    label("raceName", routes[w.route].name);
    $("locations").disabled = w.mode !== "roam";
    label(
      "place",
      away ? region.name :
      Math.abs(c.x - nearestCanal(c.x)) < 80
        ? "Mirai Bay"
        : ["Shinjuku", "Harajuku", "Ueno", "Shibuya", "Ginza", "Akiba"][
            blockSeed(
              Math.floor(c.x / (4 * block)),
              Math.floor(c.z / (4 * block)),
            ) % 6
          ],
    );
    const sky = s.rain > 0.42 ? "rain" : "sunset";
    if ($("weather").dataset.sky !== sky) {
      $("weather").dataset.sky = sky;
      $("weather").innerHTML = icon(sky);
    }
    const minute = region.time + Math.floor(s.t / 60);
    label(
      "hour",
      String(Math.floor(minute / 60) % 24).padStart(2, "0") +
        ":" +
        String(minute % 60).padStart(2, "0"),
    );
    label(
      "flash",
      w.mode === "grid" ? Math.ceil(w.timer) : s.t < timer ? "GO" : "",
    );
    label("drift", c.drift > 12 ? "DRIFT  +" + Math.floor(c.drift) : "");
    if (racing) {
      $("timing").textContent = clock(w.elapsed);
      const node = w.nodes[w.cp],
        d = distance(c, node),
        turn = Math.sin(node.next - node.dir);
      const err = angle(Math.atan2(node.x - c.x, c.z - node.z) - c.yaw);
      const arrow =
        Math.abs(err) > 2.12
          ? "↶"
          : Math.abs(err) > 0.65
            ? err > 0
              ? "↱"
              : "↰"
            : w.cp === w.nodes.length - 1
              ? "⚑"
              : turn > 0.5
                ? "↱"
                : turn < -0.5
                  ? "↰"
                  : "↑";
      $("guide").textContent =
        arrow +
        "  " +
        (d > 999 ? (d / 1000).toFixed(2) + " km" : Math.round(d) + " m") +
        "   ·   " +
        (w.cp + 1) +
        " / " +
        w.nodes.length;
    } else $("guide").textContent = "";
    const speed = Math.round(Math.hypot(c.v, c.lat) * 3.6).toString();
    if (speed !== lastSpeed) {
      $("speed").innerHTML =
        "<span>" +
        "0".repeat(Math.max(0, 3 - speed.length)) +
        "</span>" +
        speed;
      lastSpeed = speed;
    }
    label("gear", c.gear < 0 ? "R" : c.gear);
    const nitroFill = $("nitroFill");
    if (nitroFill) {
      const pct = Math.max(0, Math.min(100, c.boost ?? 100));
      nitroFill.style.transform = "scaleX(" + pct / 100 + ")";
      nitroFill.parentElement.classList.toggle("empty", c.boostEmpty);
      nitroFill.parentElement.classList.toggle("active", !!c.boosting);
    }
    dial($("dial").getContext("2d"), c.rpm);
    if (s.t - lastMap >= (s.economical ? 1 / 15 : 1 / 30)) {
      map($("radar"), w, false);
      lastMap = s.t;
    }
  };
}
