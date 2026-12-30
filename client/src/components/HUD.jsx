import React, { useEffect, useState, useRef } from "react";
import {
  Settings,
  Shield,
  ChevronsUp,
  RefreshCw,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Camera,
  Crosshair,
  Users,
  Skull,
  Zap,
  Target,
  Radio,
  ShieldPlus,
  Flame,
  Trophy,
  Flag,
} from "lucide-react";
import {
  useUI,
  game,
  ui,
  set,
  save,
  home,
  enter,
  touch,
  release,
} from "../stores/session";
import { cars, guns, shifts, maps, angle, dist, clamp } from "../../../shared/config";
import { focus } from "../../../shared/protocol";
import MapView from "../game/minimap/Map";
const fmt = (t) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
const tag = (p) => (p ? (p.bot ? "[AI] " : "") + p.name : "");
const hints = [
  "Longer jumps",
  "Contact range reduced",
  "Boost draining",
  "Roads recharge boost",
  "Unlimited boost",
  "Follow the gold truck",
  "Hold the gold beacon",
  "Barrier at eastern crossing",
  "Extra cores deployed",
];
function Bar({ value, max, color }) {
  return (
    <div className="bar">
      <i
        style={{
          width: clamp((value / max) * 100, 0, 100) + "%",
          background: color,
        }}
      />
    </div>
  );
}
function Touch() {
  const { left, sens } = useUI((s) => s.settings);
  function button(key, Icon, value = true) {
    const off = () => {
      game.input[key] = typeof value === "number" ? 0 : false;
    };
    return (
      <button
        className={"pad " + key}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          game.input[key] = value;
        }}
        onPointerUp={off}
        onPointerCancel={off}
      >
        <Icon />
      </button>
    );
  }
  function stick(e) {
    if (!e.buttons) return;
    const b = e.currentTarget.getBoundingClientRect();
    game.input.turn = clamp(
      ((e.clientX - b.left) / b.width - 0.5) * 2.5,
      -1,
      1,
    );
    e.currentTarget.style.setProperty("--move", game.input.turn * 31 + "px");
  }
  const reset = (e) => {
    game.input.turn = 0;
    e.currentTarget.style.setProperty("--move", "0px");
  };
  return (
    <div className={"touch " + (left ? "swap" : "")}>
      <div
        className="aimpad"
        onPointerDown={(e) => {
          game.stick = true;
          game.stickAngle = 0;
          e.currentTarget.dataset.x = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.buttons) {
            const previous = Number(e.currentTarget.dataset.x ?? e.clientX);
            game.stickAngle += (e.clientX - previous) * 0.018 * sens;
            e.currentTarget.dataset.x = e.clientX;
          }
        }}
      />
      <div
        className="stick"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          stick(e);
        }}
        onPointerMove={stick}
        onPointerUp={reset}
        onPointerCancel={reset}
      >
        <i />
      </div>
      <aside>
        {button("gas", ArrowUp, 1)}
        {button("gas", ArrowDown, -1)}
        {button("fire", Crosshair)}
        {button("boost", ChevronsUp)}
        {button("shield", Shield)}
        {button("power", Zap)}
        {button("reload", RotateCcw)}
        {button("swap", RefreshCw)}
      </aside>
      <button
        className="switch"
        onClick={() => set({ cam: (ui().cam + 1) % 3 })}
      >
        <Camera />
      </button>
    </div>
  );
}
function Standings({ s }) {
  return (
    <div className="overlay">
      <div className="dialog standings">
        <button onClick={() => set({ board: false })}>Close standings</button>
        <div className="row">
          <b>Team</b>
          <b>Driver</b>
          <b>Kills</b>
          <b>Hull</b>
        </div>
        {[...s.players]
          .sort((a, b) => Number(!!b.hp) - Number(!!a.hp) || b.kills - a.kills)
          .map((a) => (
            <div
              key={a.id}
              className={"row " + (a.id === ui().me ? "mine" : "")}
            >
              <b>{a.team + 1}</b>
              <b>{tag(a)}</b>
              <b>{a.kills}</b>
              <b>{Math.ceil(a.hp)}</b>
            </div>
          ))}
      </div>
    </div>
  );
}
export default function HUD() {
  const { me, settings, page, map, board, online, status, mode } = useUI();
  const [, draw] = useState(0),
    prior = useRef(0),
    hit = useRef(0);
  useEffect(() => {
    const id = setInterval(() => draw((i) => i + 1), 70);
    return () => clearInterval(id);
  }, []);
  const s = game.state;
  if (!s) return <div className="overlay">SYNCHRONIZING</div>;
  const mine = s.players[me],
    p = focus(s, me),
    mapName = maps.find((candidate) => candidate.id === s.map)?.name || maps[0].name,
    c = cars[p.car],
    alive = s.players.filter((a) => a.hp),
    heading = Math.round((p.yaw * 180) / Math.PI + 360) % 360;
  if (p.hits > prior.current) hit.current = Date.now() + 175;
  prior.current = p.hits;
  const marker = online ? s.marks : s.marks[p.team],
    won = mine.team === s.winner;
  const targets = alive.filter(
    (a) => a.id !== p.id && dist(a, p) < (s.event === 1 ? 45 : 140),
  );
  const aim = angle(p.aim - p.yaw);
  const lock =
    !game.stick && ui().cam !== 1 && game.projection?.[game.target?.id];
  const locked =
    lock?.visible &&
    Math.abs(
      angle(Math.atan2(game.target.x - p.x, p.z - game.target.z) - p.aim),
    ) < 0.1;
  const active = s.event >= 0;
  return (
    <div className={"hud " + (touch ? "mobile" : "")}>
      <MapView />
      <div className="heading">
        {
          ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
            Math.round(heading / 45) % 8
          ]
        }{" "}
        &nbsp; {heading}°<div />
      </div>
      <div className="score">
        <button onClick={() => set({ board: true })}>
          <Users />
          {alive.length}
          <Skull />
          {mine.kills}
        </button>
        <button
          aria-label="Settings"
          onClick={() => {
            release();
            set({ panel: "settings" });
          }}
        >
          <Settings />
        </button>
      </div>
      <div className="telemetry">
        {online
          ? status === "Online"
            ? game.ping + " MS"
            : status
          : "PRACTICE"}{" "}
        · {fmt(s.tick / 30)} {settings.fps && "· " + game.fps + " FPS"}
      </div>
      <div className="zone">
        <b className="map-name">{mapName}</b>
        ◉ {s.zone.closing ? "CLOSING" : "STORM"} &nbsp; {fmt(s.zone.wait)}
        {marker?.x != null && <div>⚑ {Math.round(dist(marker, p))} M</div>}
        {s.players
          .filter((a) => a.team === mine.team && a.id !== me)
          .map((a) => (
            <div key={a.id}>
              {tag(a)} · {Math.ceil(a.hp)}
            </div>
          ))}
      </div>
      <div className="feed">
        {s.feed
          .filter((m) => s.tick - m.tick < 165)
          .slice(0, 3)
          .map((m) => (
            <div key={m.b}>
              {typeof m.a === "string" ? m.a : tag(s.players[m.a])} ×{" "}
              {tag(s.players[m.b])}
            </div>
          ))}
      </div>
      <div className="warnings">
        {mine.hp === 0 && page !== "result" && (
          <>
            <b>Eliminated · Watching {tag(p)}</b>
            <button onClick={() => enter(online ? "play" : "practice")}>
              Play again
            </button>
            <button onClick={home}>Lobby</button>
          </>
        )}
        {dist(p, s.zone) > s.zone.r && <b>STORM DAMAGE · RETURN TO THE RING</b>}
        {(active || s.shift < 6) && (
          <div className="shift">
            <Radio /> GRID SHIFT / {shifts[active ? s.event : s.upcoming]} ·{" "}
            {Math.ceil(s.shift)}s {active && <small>{hints[s.event]}</small>}
          </div>
        )}
        {p.notice > 0 && <span>+ {p.notify}</span>}
      </div>
      <div
        className={"reticle " + (hit.current > Date.now() ? "hit" : "")}
        style={{
          left: locked
            ? 50 + lock.x * 50 + "%"
            : ui().cam === 1
              ? "50%"
              : clamp(50 + Math.sin(aim) * 42, 6, 94) + "%",
          top: locked ? 50 + lock.y * 50 + "%" : undefined,
        }}
      >
        <Crosshair size={29} />
      </div>
      {targets.map((a) => {
        const point = game.projection?.[a.id];
        if (!point?.visible) return null;
        return (
          <span
            className="contact"
            key={a.id}
            style={{
              left: clamp(50 + point.x * 50, 8, 92) + "%",
              top: clamp(50 + point.y * 50 - 6, 18, 82) + "%",
              color: a.team === p.team ? "#65ffad" : "#ff8a5e",
            }}
          >
            {tag(a)} · {Math.round(dist(a, p))}m ▼
          </span>
        );
      })}
      {p.hit > 0 && (
        <div
          className="damage"
          style={{ transform: "rotate(" + angle(p.source - p.yaw) + "rad)" }}
        />
      )}
      <div className="hull">
        <div className="dial">
          <i
            style={{
              width: Math.min(100, (Math.abs(p.speed) * 100) / c.speed) + "%",
            }}
          />
        </div>
        <strong>
          {Math.round(Math.abs(p.speed) * 3.6)} <small>KM/H</small>
        </strong>
        <span>
          HULL {Math.ceil(p.hp)} / {c.hp} &nbsp; ARMOR {Math.ceil(p.armor)}
        </span>
        <Bar
          value={p.hp}
          max={c.hp}
          color={p.hp < 45 ? "#fa5032" : "#e4efe9"}
        />
        <Bar value={p.armor} max={c.armor} color="#69baff" />
        <span>BOOST · {Math.ceil((p.boost / c.boost) * 100)}%</span>
        <Bar value={p.boost} max={c.boost} color="#ff7725" />
      </div>
      <div className="skills">
        <span className={p.cool && !p.shield ? "cooling" : "ready"}>
          <Shield size={16} />Q ·{" "}
          {p.shield ? "SHIELDED" : p.cool ? Math.ceil(p.cool) + "s" : "SHIELD"}
        </span>
        <span className={p.cores ? "charged" : "cooling"}>
          <Zap size={16} />E · {c.skill} ×{p.cores}
        </span>
      </div>
      <div className="ammo">
        <strong>
          {p.reload ? "RELOAD" : p.emp ? "EMP" : p.ammo} <small> / ∞</small>
        </strong>
        <span>
          F · {guns[p.gun][0]} {p.mod ? " +" + p.mod : ""}
        </span>
        <Bar
          value={p.reload ? p.reload / 1.65 : p.heat * 0.01}
          max={1}
          color="#ff6120"
        />
      </div>
      {touch && <Touch />}
      {map && <MapView full />}
      {page === "result" && (
        <div className="overlay">
          <div className={"dialog result " + (won ? "victory" : "defeat")}>
            {won ? <Trophy /> : <Flag />}
            <small>
              {mode} · {fmt(s.tick / 30)}
            </small>
            <h2>{won ? "Victory" : s.winner === -1 ? "Draw" : "Defeat"}</h2>
            <div className="podium">
              {[
                [mine.kills, "Eliminations"],
                [Math.round(mine.damage), "Damage"],
                [mine.pickups, "Pickups"],
              ].map(([n, label]) => (
                <div key={label}>
                  <strong>{n}</strong>
                  <small>{label}</small>
                </div>
              ))}
            </div>
            <button
              className="primary"
              onClick={() => enter(online ? "play" : "practice")}
            >
              Play again
            </button>
            <button onClick={() => set({ board: true })}>Standings</button>
            <button onClick={home}>Return to lobby</button>
          </div>
        </div>
      )}
      {board && <Standings s={s} />}
    </div>
  );
}
