import React, { useEffect, useState } from "react";
import {
  Settings,
  UserRound,
  Users,
  UsersRound,
  Signal,
  Volume2,
  VolumeX,
  ChevronRight,
  ChevronLeft,
  ChevronsRight,
  Plus,
  LogIn,
  Crosshair,
  Check,
  Rotate3d,
  Pencil,
  X,
  Copy,
  ArrowLeft,
  Gauge,
  Shield,
  Radio,
  Lightbulb,
  AudioLines,
  Target,
  TriangleAlert,
  Hexagon,
  Globe2,
  CarFront,
  Gamepad2,
  Zap,
  ScanLine,
  Flag,
} from "lucide-react";
import {
  useUI,
  set,
  save,
  home,
  enter,
  game,
  launch,
  suggested,
  release,
} from "./stores/session";
import { cars, paints, guns, modes, shifts, maps } from "../../shared/config";
import { cleanName } from "../../shared/protocol";
import Stage from "./game/core/Stage";
import HUD from "./components/HUD";
import { audio } from "./game/audio/sound";
const modeIcons = [UserRound, Users, UsersRound];
const panel = (panel) => {
  release();
  set({ panel });
};
const num = (i) => String(i + 1).padStart(2, "0");
function Modes() {
  const mode = useUI((s) => s.mode);
  return (
    <div className="seg">
      {Object.keys(modes).map((m, i) => {
        const Icon = modeIcons[i];
        return (
          <button
            key={m}
            className={m === mode ? "selected" : ""}
            onClick={() => set({ mode: m })}
          >
            <Icon />
            {m}
          </button>
        );
      })}
    </div>
  );
}
function Header() {
  const { page, settings, status } = useUI();
  return (
    <header>
      <button aria-label="Home" onClick={home} className="logo">
        <img src="/mark.svg" />
      </button>
      <nav>
        {["Play", "Garage", "How to play"].map((n, i) => (
          <button
            key={n}
            className={
              (i === 0 && page === "lobby") || (i === 1 && page === "garage")
                ? "current"
                : ""
            }
            onClick={() => {
              if (i === 2) panel("help");
              else set({ page: i ? "garage" : "lobby" });
            }}
          >
            {n}
          </button>
        ))}
      </nav>
      <div className="spacer" />
      <div className={"connection " + (status === "Online" ? "live" : "")}>
        <Signal />
        {status}
      </div>
      <button className="profile" onClick={() => panel("name")}>
        <UserRound />
        {settings.name}
        <Pencil size={13} />
      </button>
      <button
        className="tool"
        aria-label="Toggle sound"
        onClick={() => save({ muted: !settings.muted })}
      >
        {settings.muted ? <VolumeX /> : <Volume2 />}
      </button>
      <button
        className="tool"
        aria-label="Settings"
        onClick={() => panel("settings")}
      >
        <Settings />
      </button>
    </header>
  );
}
function Title() {
  return (
    <div className="title">
      <h1>WARGRID</h1>
      <div>
        <i />
        LAST SQUAD
        <i />
      </div>
    </div>
  );
}
function choose(step) {
  save({ car: (useUI.getState().settings.car + step + 8) % 8 });
  game.yaw = 0;
  audio.cue("click");
}
function VehiclePicker() {
  const { car } = useUI((s) => s.settings);
  return (
    <div className="picker">
      <div className="rotate">
        <Rotate3d /> DRAG TO ROTATE
      </div>
      <div className="pickrow">
        <button aria-label="Previous vehicle" onClick={() => choose(-1)}>
          <ChevronLeft />
        </button>
        <button className="vehicleName" onClick={() => set({ page: "garage" })}>
          <strong key={car}>{cars[car].name}</strong>
          <small>{cars[car].role}</small>
        </button>
        <button aria-label="Next vehicle" onClick={() => choose(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="indices">
        {cars.map((v, i) => (
          <button
            aria-label={v.name}
            className={i === car ? "lit" : ""}
            key={v.name}
            onClick={() => save({ car: i })}
          />
        ))}
      </div>
    </div>
  );
}
function Lobby() {
  const { mode, settings } = useUI();
  const selectedMap =
    maps.find((candidate) => candidate.id === settings.map) || maps[0];
  return (
    <section className="playmenu">
      <Title />
      <div className="modes">
        <div className="overline">
          SELECT MODE <span />
          <b>
            {16 / modes[mode]}{" "}
            {mode === "Solo" ? "DRIVERS" : "TEAMS OF " + modes[mode]}
          </b>
        </div>
        <Modes />
      </div>
      <label className="arena-select">
        <Globe2 />
        <span>
          ARENA
          <small>{selectedMap.description}</small>
        </span>
        <select
          aria-label="Choose arena"
          value={selectedMap.id}
          onChange={(e) => save({ map: e.target.value })}
        >
          {maps.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name}
            </option>
          ))}
        </select>
      </label>
      <button className="primary play" onClick={() => enter()}>
        <ChevronsRight size={35} strokeWidth={3} />
        Quick Play<small>›››</small>
      </button>
      <button className="wide" onClick={() => panel("practice")}>
        <Crosshair />
        Practice <small>VS AI</small>
      </button>
      <div className="pair">
        <button onClick={() => panel("create")}>
          <Plus />
          Create room
        </button>
        <button onClick={() => panel("join")}>
          <LogIn />
          Join room
        </button>
      </div>
    </section>
  );
}
function Garage() {
  const { car, color, stripe, lights } = useUI((s) => s.settings),
    c = cars[car];
  return (
    <section className="playmenu garage">
      <button className="back" onClick={home}>
        <ArrowLeft /> Back to play
      </button>
      <small>
        VEHICLE {num(car)} / 08 · {c.role}
      </small>
      <h2>{c.name}</h2>
      {[
        [Gauge, "Speed", Math.round(c.speed * 3.6), 231],
        [Shield, "Armor", c.armor, 90],
        [CarFront, "Hull", c.hp, 195],
        [Zap, "Boost", c.boost, 141],
      ].map(([Icon, label, v, max]) => (
        <div key={label} className="stat">
          <Icon />
          {label}
          <meter min="0" max={max} value={v} />
          <b>{v}</b>
        </div>
      ))}
      <div className="spec">
        <Target />
        {guns[c.gun][0]} <Hexagon />
        {c.skill}
      </div>
      <div className="skilltext">
        {
          [
            "Bypass the boost tank for 7 seconds.",
            "Absorb incoming fire for 5 seconds.",
            "Restore up to 55 hull points instantly.",
            "Send a damage pulse through enemies within 65 m.",
            "Block incoming fire for 7 seconds.",
            "Nearly double the rate of fire for 7 seconds.",
            "Refill boost and restore up to 55 hull points.",
            "Disable enemy weapons within 65 m for 5 seconds.",
          ][car]
        }
      </div>
      <div className="swatches">
        {paints.map((p, i) => (
          <button
            key={p}
            aria-label={"Paint " + (i + 1)}
            style={{ background: p }}
            onClick={() => save({ color: i })}
          >
            {color === i && <Check />}
          </button>
        ))}
      </div>
      <div className="pair">
        <button
          className={stripe ? "selected" : ""}
          onClick={() => save({ stripe: !stripe })}
        >
          <ScanLine />
          Stripes
        </button>
        <button
          className={lights ? "selected" : ""}
          onClick={() => save({ lights: !lights })}
        >
          <Lightbulb />
          Lights
        </button>
      </div>
      <div className="pair">
        <button onClick={() => (game.rev = performance.now() + 1600)}>
          <AudioLines />
          Engine
        </button>
        <button
          onClick={() => {
            game.preview = performance.now() + 1750;
            audio.cue("shot");
          }}
        >
          <Crosshair />
          Turret
        </button>
      </div>
      <button className="primary" onClick={home}>
        <Check />
        Equip & return
      </button>
    </section>
  );
}
const controls = [
  ["W S", "Accelerate / reverse"],
  ["A D", "Steer"],
  ["Mouse", "Aim turret"],
  ["LMB / RMB", "Fire / zoom"],
  ["Space", "Handbrake"],
  ["Shift", "Boost"],
  ["R / F", "Reload / cycle weapon"],
  ["Q", "Shield"],
  ["E", "Use a core ability"],
  ["C", "Camera"],
  ["M", "Map & waypoint"],
  ["Tab / Esc", "Standings / settings"],
];
function Guide() {
  const [tab, go] = useState(0);
  return (
    <>
      <div className="seg">
        {["Driving", "Survival", "Devices"].map((a, i) => (
          <button
            className={tab === i ? "selected" : ""}
            key={a}
            onClick={() => go(i)}
          >
            {a}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <div className="keys">
          {controls.map(([key, title]) => (
            <div key={key}>
              <kbd>{key}</kbd>
              {title}
            </div>
          ))}
        </div>
      ) : tab === 1 ? (
        <>
          <p>
            Stay inside the cyan circle. The dashed ring marks the next safe
            zone. Survive until your team is the last one driving.
          </p>
          <p>
            Drive through floating pickups. Green repairs the hull, cyan adds a
            core and gold refills your magazine. Your reserve is unlimited.
            Shots lead nearby targets when your aim is close.
          </p>
          <p>
            GRID SHIFT changes the rules mid-fight. Watch the warning and follow
            gold beacons to supply runs. Red dots are contacts within 140 m, or
            45 m during blackouts.
          </p>
        </>
      ) : (
        <>
          <p>
            Touch the left stick to steer, hold the pedals to drive and drag the
            right side to aim. Hold the crosshair to fire. Swap the controls in
            settings.
          </p>
          <p>
            Controller uses left stick steering, right stick aiming, triggers
            for drive and brake, LB boost, RB fire, B drift, X reload and Y
            camera. Use the D-pad up for shield, down for ability and left to
            change guns.
          </p>
        </>
      )}
      <button
        className="primary"
        onClick={() => (tab < 2 ? go(tab + 1) : enter("practice"))}
      >
        {tab < 2 ? "Next" : "Start practice"}
        <ChevronRight />
      </button>
    </>
  );
}
function Options() {
  const { page, settings: s, online } = useUI();
  const range = (label, key, min, max, step = 1) => (
    <label>
      {label}
      <input
        type="range"
        value={s[key]}
        min={min}
        max={max}
        step={step}
        onChange={(e) => save({ [key]: Number(e.target.value) })}
      />
      <b>{s[key]}</b>
    </label>
  );
  return (
    <>
      {page === "match" && (
        <small>{online ? "Live match continues" : "Practice paused"}</small>
      )}
      <label>
        Graphics
        <select
          value={s.quality}
          onChange={(e) => save({ quality: +e.target.value })}
        >
          {["Low", "Medium", "High", "Ultra", "Cinematic"].map((n, i) => (
            <option key={n} value={i}>
              {n}
              {suggested === i ? " • auto" : ""}
            </option>
          ))}
        </select>
      </label>
      {range("Field of view", "fov", 48, 88)}
      {range("Aim sensitivity", "sens", 0.4, 2, 0.1)}
      {range("Engine", "engine", 0, 100)}
      {range("Effects", "fx", 0, 100)}
      {range("Music", "music", 0, 100)}
      <label>
        Controller fire
        <select
          value={s.padFire}
          onChange={(e) => save({ padFire: +e.target.value })}
        >
          <option value={5}>Right bumper</option>
          <option value={0}>A / Cross</option>
        </select>
      </label>
      <div className="checks">
        {Object.entries({
          shake: "Camera shake",
          adaptive: "Adaptive resolution",
          blur: "Speed blur • High+",
          fps: "Show FPS",
          left: "Swap touch sides",
          muted: "Mute audio",
          north: "North-up map",
        }).map(([key, n]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={s[key]}
              onChange={() => save({ [key]: !s[key] })}
            />
            {n}
          </label>
        ))}
      </div>
      <button className="primary" onClick={() => panel(null)}>
        {page === "match" ? "Resume" : "Done"}
      </button>
      {page === "match" && <button onClick={home}>Leave match</button>}
    </>
  );
}
function Modal() {
  const { panel: kind, settings, code: initial, error, mode } = useUI();
  const [name, nick] = useState(settings.name),
    [code, change] = useState(initial),
    [fast, toggle] = useState(false);
  return (
    <div
      className="overlay"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) panel(null);
      }}
    >
      <div className="dialog">
        <button
          className="close"
          onClick={() => panel(null)}
          aria-label="Close"
        >
          <X />
        </button>
        <h2>
          {
            {
              settings: "Settings",
              name: "Callsign",
              practice: "Practice",
              create: "Create room",
              join: "Join room",
              error: "Match unavailable",
              help: "How to play",
            }[kind]
          }
        </h2>
        {kind === "help" && <Guide />}
        {kind === "settings" && <Options />}
        {kind === "name" && (
          <>
            <p>
              {settings.played} completed matches · {settings.wins} wins on this
              device
            </p>
            <input
              aria-label="Nickname"
              maxLength={15}
              value={name}
              onChange={(e) => nick(e.target.value)}
            />
            <button
              disabled={!cleanName(name)}
              className="primary"
              onClick={() => {
                save({ name: cleanName(name) });
                panel(null);
              }}
            >
              Save callsign
            </button>
          </>
        )}
        {kind === "practice" && (
          <>
            <p>Offline {mode} match with 15 bots. Open settings to pause.</p>
            <div className="seg">
              {["Easy", "Normal", "Hard"].map((n, i) => (
                <button
                  key={n}
                  className={i === settings.difficulty ? "selected" : ""}
                  onClick={() => save({ difficulty: i })}
                >
                  {n}
                </button>
              ))}
            </div>
            <button className="primary" onClick={() => enter("practice")}>
              Start practice
            </button>
          </>
        )}
        {kind === "create" && (
          <>
            <Modes />
            <label>
              Arena
              <select
                aria-label="Room arena"
                value={settings.map}
                onChange={(e) => save({ map: e.target.value })}
              >
                {maps.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={fast}
                onChange={() => toggle(!fast)}
              />
              Rapid storm · 3 minutes
            </label>
            <button
              className="primary"
              onClick={() => enter("create", "", fast)}
            >
              Create room
            </button>
          </>
        )}
        {kind === "join" && (
          <>
            <input
              aria-label="Room code"
              placeholder="6-character room code"
              maxLength={6}
              value={code}
              onChange={(e) => change(e.target.value.toUpperCase())}
            />
            <button
              className="primary"
              disabled={!/^[A-F0-9]{6}$/.test(code)}
              onClick={() => enter("join", code)}
            >
              Join room
            </button>
          </>
        )}
        {kind === "error" && (
          <>
            <p>{error}</p>
            <button className="primary" onClick={() => panel("practice")}>
              Practice
            </button>
          </>
        )}
      </div>
    </div>
  );
}
function Queue() {
  const { room: r, status } = useUI(),
    [copied, copy] = useState(false);
  const url = location.origin + location.pathname + "?room=" + r?.code;
  return (
    <div className="overlay">
      <div className="dialog queue">
        <div className="scanner">
          <Radio />
        </div>
        <small>
          {status} · {r?.mode}
        </small>
        <h2>
          {r?.starting
            ? "Deploying"
            : r?.code
              ? "Room " + r.code
              : "Matchmaking"}
        </h2>
        {r && <p>ARENA · {maps.find((m) => m.id === r.map)?.name || maps[0].name}</p>}
        {r && (
          <>
            <div className="seats">
              {Array.from({ length: 16 }, (_, i) => (
                <i
                  key={i}
                  className={r.members[i]?.connected ? "occupied" : ""}
                />
              ))}
            </div>
            <p>
              {r.members.length} / 16 human drivers · Open slots fill with AI
            </p>
            <div className="teams">
              {r.members.map((m) => (
                <span key={m.id}>
                  T{m.team + 1} · {m.name} {!m.connected ? "(away)" : ""}
                </span>
              ))}
            </div>
            {r.code && !r.starting && (
              <>
                <input
                  aria-label="Invitation URL"
                  readOnly
                  value={url}
                  onClick={(e) => e.target.select()}
                />
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url);
                      copy(true);
                    } catch {
                      document.querySelector(".queue input").select();
                    }
                  }}
                >
                  <Copy />
                  {copied ? "Copied" : "Copy invite link"}
                </button>
                {r.host ? (
                  <button className="primary" onClick={launch}>
                    Start match
                  </button>
                ) : (
                  <p>Waiting for the room host</p>
                )}
              </>
            )}
            {r.seconds !== null && <strong>{r.seconds}</strong>}
          </>
        )}
        <button onClick={home}>Cancel</button>
      </div>
    </div>
  );
}
export default function App() {
  const { page, panel: modal, loading, settings } = useUI(),
    lobby = page === "lobby" || page === "garage";
  return (
    <main>
      <Stage />
      {lobby && (
        <>
          <div className="wash" />
          <Header />
          {page === "lobby" ? <Lobby /> : <Garage />}
          <VehiclePicker />
          <footer>
            <span>
              <Radio /> <b>GRID SHIFT</b>
              <i /> Dynamic battlefield events
            </span>
            <span>
              <Globe2 /> Sector 07 <i /> Foundry Basin
            </span>
          </footer>
        </>
      )}
      {page === "queue" && <Queue />}
      {(page === "match" || page === "result") && <HUD />}
      {modal && <Modal key={modal} />}
      {loading && (
        <div className="overlay loading">
          <Title />
          <small>Initializing 3D systems</small>
        </div>
      )}
    </main>
  );
}
