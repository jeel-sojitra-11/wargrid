import React, { useEffect, useRef } from "react";
import { game, ui, set, waypoint, save, useUI } from "../../stores/session";
import { worldFor } from "../../../../shared/world";
import { dist, clamp } from "../../../../shared/config";
import { focus } from "../../../../shared/protocol";
const atlases = new Map();
function terrain(mapId) {
  if (atlases.has(mapId)) return atlases.get(mapId);
  const atlas = document.createElement("canvas"),
    world = worldFor(mapId);
  atlas.width = atlas.height = 1000;
  const c = atlas.getContext("2d");
  c.scale(0.5, 0.5);
  c.translate(1000, 1000);
  for (let x = -1000; x < 1000; x += 6)
    for (let z = -1000; z < 1000; z += 6) {
      const h = world.height(x, z);
      c.fillStyle =
        mapId === "alpine"
          ? h > 65
            ? "#d9e1df"
            : h > 35
              ? "#879996"
              : "#53645d"
          : mapId === "blackglass"
            ? h > 40
              ? "#766356"
              : "#403d3b"
            : x < -150
              ? "#34483e"
              : "#625644";
      if (world.water(x, z)) c.fillStyle = mapId === "blackglass" ? "#315b61" : "#286078";
      else if (world.road(x, z)) c.fillStyle = "#777a77";
      c.fillRect(x, z, 6, 6);
    }
  for (const o of world.props) {
    c.fillStyle = o.type === "block" ? "#a7aaa2" : "#212e30";
    c.fillRect(
      o.x - o.w / 2,
      o.z - o.d / 2,
      Math.max(o.w, 6),
      Math.max(o.d, 6),
    );
  }
  c.fillStyle = "#ffb54c";
  for (const r of world.ramps) c.fillRect(r.x - 4, r.z - 7, 8, 14);
  c.strokeStyle = "#ffffff18";
  c.lineWidth = 2;
  for (let i = -1000; i <= 1000; i += 100) {
    c.beginPath();
    c.moveTo(i, -1000);
    c.lineTo(i, 1000);
    c.moveTo(-1000, i);
    c.lineTo(1000, i);
    c.stroke();
  }
  atlases.set(mapId, atlas);
  return atlas;
}
export default function MapView({ full = false }) {
  const ref = useRef(),
    settings = useUI((s) => s.settings);
  useEffect(() => {
    const el = ref.current,
      c = el.getContext("2d"),
      n = el.width;
    function paint() {
      const s = game.state;
      if (!s) return;
      const p = focus(s, ui().me),
        scale = n / (full ? 2020 : 520 / game.zoom);
      c.resetTransform();
      c.fillStyle = "#101b22";
      c.fillRect(0, 0, n, n);
      c.translate(n / 2, n / 2);
      if (!full && !settings.north) c.rotate(-p.yaw);
      c.scale(scale, scale);
      if (!full) c.translate(-p.x, -p.z);
      c.drawImage(terrain(s.map), -1000, -1000, 2000, 2000);
      function dot(o, r, color, ring = false) {
        c.beginPath();
        c.arc(o.x, o.z, r, 0, Math.PI * 2);
        c.strokeStyle = c.fillStyle = color;
        c.lineWidth = 3 / scale;
        if (ring) c.stroke();
        else c.fill();
      }
      dot(s.zone, s.zone.r, "#62e8ff", true);
      c.rect(-3000, -3000, 6000, 6000);
      c.fillStyle = "#3335ee44";
      c.fill("evenodd");
      c.setLineDash([7 / scale, 6 / scale]);
      dot(s.zone, s.zone.next, "#eeeeee", true);
      c.setLineDash([]);
      if (!full) {
        c.save();
        c.translate(p.x, p.z);
        c.rotate(p.yaw);
        const beam = c.createRadialGradient(0, 0, 1, 0, 0, (n * 0.57) / scale);
        beam.addColorStop(0, "#b4fffb4f");
        beam.addColorStop(1, "#8df2ff00");
        c.fillStyle = beam;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, (n * 0.57) / scale, -2.22, -0.92);
        c.closePath();
        c.fill();
        c.restore();
      }
      if (s.event === 7) {
        c.fillStyle = "#78d6ff";
        c.fillRect(41, -110, 8, 220);
      }
      for (const l of s.loot) if (l.kind === 6) dot(l, 3 / scale, "#44f5f5");
      if (s.beacon && [5, 6].includes(s.event))
        dot(s.beacon, 11 / scale, "#ffe562", true);
      const mark = ui().online ? s.marks : s.marks[p.team];
      if (mark?.x != null) {
        c.beginPath();
        c.moveTo(p.x, p.z);
        c.lineTo(mark.x, mark.z);
        c.strokeStyle = "#fa6cff";
        c.lineWidth = 2 / scale;
        c.setLineDash([6 / scale, 6 / scale]);
        c.stroke();
        c.setLineDash([]);
        dot(mark, 9 / scale, "#fa6cff", true);
        dot(mark, 4 / scale, "#fa6cff");
      }
      for (const q of s.players)
        if (
          q.hp &&
          q !== p &&
          (q.team === p.team || dist(p, q) < (s.event === 1 ? 45 : 140))
        )
          dot(q, 6 / scale, q.team === p.team ? "#65ffad" : "#ff473b");
      if (full) {
        c.fillStyle = "#ffffffbe";
        c.font = "bold 34px Rajdhani";
        c.textAlign = "center";
        const places =
          s.map === "alpine"
            ? [
                [0, -50, "FROSTGATE"],
                [-650, -320, "PINE CAMP"],
                [500, -530, "NORTH RIDGE"],
                [415, 450, "ICE LAKE"],
                [-270, 620, "LOW PASS"],
              ]
            : s.map === "blackglass"
              ? [
                  [0, -50, "BLACKGLASS"],
                  [-650, -320, "TIDELINE"],
                  [500, -530, "ASH RIDGE"],
                  [415, 450, "CAUSEWAY"],
                  [-270, 620, "CINDER BAY"],
                ]
              : [
                  [0, -50, "FOUNDRY"],
                  [-650, -320, "PINES"],
                  [500, -530, "RIDGE"],
                  [415, 450, "DEPOT"],
                  [-270, 620, "LOWLANDS"],
                ];
        for (const [x, z, name] of places)
          c.fillText(name, x, z);
      }
      c.translate(p.x, p.z);
      c.rotate(p.yaw);
      c.scale(1 / scale, 1 / scale);
      c.beginPath();
      c.moveTo(0, -15);
      c.lineTo(11, 11);
      c.lineTo(0, 6);
      c.lineTo(-11, 11);
      c.closePath();
      c.fillStyle = "#ff6b1c";
      c.strokeStyle = "white";
      c.lineWidth = 2;
      c.fill();
      c.stroke();
    }
    paint();
    const id = setInterval(paint, 90);
    return () => clearInterval(id);
  }, [settings, full]);
  return (
    <div className={full ? "fullmap overlay" : "minimap"}>
      <canvas
        ref={ref}
        width={full ? 900 : 320}
        height={full ? 900 : 320}
        onClick={(e) => {
          if (!full) return set({ map: true });
          const r = e.target.getBoundingClientRect();
          waypoint({
            x: clamp(
              ((e.clientX - r.left) / r.width - 0.5) * 2020,
              -1000,
              1000,
            ),
            z: clamp(
              ((e.clientY - r.top) / r.height - 0.5) * 2020,
              -1000,
              1000,
            ),
          });
        }}
      />
      {full ? (
        <div>
          SELECT A TEAM WAYPOINT · CYAN CORES · RED CONTACTS{" "}
          <button onClick={() => set({ map: false })}>CLOSE [M]</button>
        </div>
      ) : (
        <div>
          <button onClick={() => (game.zoom = clamp(game.zoom - 0.5, 0.5, 3))}>
            −
          </button>
          <button onClick={() => save({ north: !settings.north })}>
            {settings.north ? "N ↑" : "ROT"}
          </button>
          <button onClick={() => (game.zoom = clamp(game.zoom + 0.5, 0.5, 3))}>
            +
          </button>
        </div>
      )}
    </div>
  );
}
