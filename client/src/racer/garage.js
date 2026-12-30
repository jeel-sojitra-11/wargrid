import { fleet, paints, selectedColor } from "./fleet";
import { spawn } from "./drive";
import "./garage.css";

function hex(value) {
  return "#" + value.toString(16).padStart(6, "0");
}

// Profile badges share the proportions and spoiler position of the 3D models.
function profile(v) {
  const {
    length,
    height,
    nose,
    deck,
    base,
    belt,
    windshield,
    roof,
    pillar,
    rear,
    radius,
  } = v;
  const end = length / 2,
    wing = v.wing || 0;
  const edge = v.hatch ? pillar : end - 0.24;
  const top = v.hatch ? height : deck;
  return `<svg viewBox="-2.65 -1.85 5.3 1.95" aria-hidden="true">
    <g transform="scale(1 -1)">
    <path fill="currentColor" d="M${-end} .19V${nose - 0.19}Q${-end} ${nose} ${windshield} ${belt}
    L${roof} ${height} Q${(roof + pillar) / 2} ${height + 0.055} ${pillar} ${height} L${rear} ${deck} L${end} ${deck}V.19Z"/>
    <path fill="#131b2b" d="M${windshield + 0.125} ${belt}L${roof + 0.03} ${height - 0.075}H${pillar - 0.09}L${rear - 0.19} ${deck}Z"/>
    ${wing ? `<path stroke="currentColor" stroke-width=".065" d="M${edge} ${top}v${wing}h.21"/>` : ""}
    ${[-1, 1].map((s) => `<circle cx="${(s * base) / 2}" cy="${radius}" r="${radius * 0.76}" fill="#758297" stroke="#0b0f18" stroke-width=".19"/>`).join("")}
    </g></svg>`;
}

export function openGarage(s, getCar, exit) {
  const node = document.getElementById("garage");
  const $ = (id) => node.querySelector("#" + id);
  node.hidden = false;
  node.innerHTML = `
   <div class="garage-rail">
    <div class="garage-heading"><b>GARAGE</b><span id="garage-count"></span></div>
    <div id="collection" aria-label="Car models">
      ${fleet
        .map(
          (
            v,
            i,
          ) => `<button data-model="${i}" style="--paint:${hex(selectedColor(localStorage, v))}">
      ${profile(v)}<span><small>${v.make}</small>${v.name}</span></button>`,
        )
        .join("")}
    </div>
   </div>
   <div class="garage-stage">
    <div class="garage-heading"><div><small id="garage-make"></small><h1 id="garage-title" aria-live="polite"></h1></div>
      <button id="garage-cancel" aria-label="Close garage">×</button></div>
    <div id="turntable" aria-label="Drag to rotate car">
      <button id="garage-prev" aria-label="Previous car">‹</button>
      <button id="garage-next" aria-label="Next car">›</button>
      <span>↔ &nbsp; Drag to rotate</span>
    </div>
    <div class="garage-actions">
      <div id="garage-data"></div>
      <div class="garage-finish">
       <div><small id="paint-name"></small>
       <div id="finishes"></div></div>
       <button id="garage-drive">Drive <span>→</span></button>
      </div>
    </div>
   </div>`;
  const buttons = [...node.querySelectorAll("[data-model]")];
  const preview = (s.garage = {
    stage: $("turntable"),
    pose: spawn(0, 0),
    yaw: -0.98,
    reduce: matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  const colors = fleet.map((v) => selectedColor(localStorage, v));
  function choosePaint(value) {
    preview.color = value;
    buttons[preview.index].style.setProperty("--paint", hex(value));
    for (const chip of $("finishes").children) {
      const on = +chip.dataset.color === value;
      chip.setAttribute("aria-pressed", on);
      if (on) $("paint-name").textContent = "Paint · " + chip.title;
    }
  }
  function select(index) {
    const i = (index + fleet.length) % fleet.length;
    if (preview.index != null) {
      const last = preview.index;
      buttons[last].style.setProperty("--paint", hex(colors[last]));
      getCar(last).paintMat.color.setHex(colors[last]);
    }
    const v = fleet[i];
    preview.index = i;
    preview.dirty = true;
    $("garage-make").textContent = v.make;
    $("garage-title").textContent = v.name;
    $("garage-count").textContent =
      String(i + 1).padStart(2, "0") + " / " + fleet.length;
    $("garage-data").innerHTML = [
      ["Engine", v.engine],
      ["Drive", v.layout],
      ["Top speed", Math.round(v.limit * 3.6) + " km/h"],
      ["Grip", Math.round(v.grip * 85) + "/100"],
    ]
      .map(([key, val]) => `<div><small>${key}</small><b>${val}</b></div>`)
      .join("");
    const palette = paints.filter(([, c]) => c !== v.color);
    palette.unshift(["Factory", v.color]);
    $("finishes").innerHTML = palette
      .map(
        ([label, value]) =>
          `<button title="${label}" aria-label="${label} paint" data-color="${value}" style="background:${hex(value)}"></button>`,
      )
      .join("");
    buttons.forEach((btn, k) => btn.setAttribute("aria-pressed", k === i));
    buttons[i].scrollIntoView({ block: "nearest", inline: "nearest" });
    choosePaint(colors[i]);
  }
  function finish(apply) {
    const i = preview.index;
    if (apply) {
      s.model = i;
      localStorage.setItem("apexdrive-car", fleet[i].id);
      localStorage.setItem("apexdrive-paint-" + fleet[i].id, preview.color);
      s.inspect = false;
      s.snap = true;
      s.hidden = false;
    }
    getCar(i).paintMat.color.setHex(apply ? preview.color : colors[i]);
    node.hidden = true;
    node.replaceChildren();
    s.garage = null;
    exit(apply);
  }
  preview.key = (code) => {
    if (code === "Escape" || code === "KeyG" || code === "KeyP") finish(false);
    if (code === "Enter") finish(true);
    if (code === "ArrowLeft" || code === "ArrowUp") select(preview.index - 1);
    if (code === "ArrowRight" || code === "ArrowDown")
      select(preview.index + 1);
  };
  buttons.forEach((btn, i) => (btn.onclick = () => select(i)));
  $("finishes").onclick = (e) => {
    if (e.target.dataset.color) choosePaint(+e.target.dataset.color);
  };
  $("garage-prev").onclick = () => select(preview.index - 1);
  $("garage-next").onclick = () => select(preview.index + 1);
  $("garage-cancel").onclick = () => finish(false);
  $("garage-drive").onclick = () => finish(true);
  let lastX;
  preview.stage.onpointerdown = (e) => {
    if (e.target.closest("button")) return;
    preview.stage.setPointerCapture(e.pointerId);
    lastX = e.clientX;
    preview.dragged = true;
  };
  preview.stage.onpointermove = (e) => {
    if (!preview.stage.hasPointerCapture(e.pointerId)) return;
    preview.yaw += (e.clientX - lastX) * 0.012;
    lastX = e.clientX;
  };
  select(s.model);
}
