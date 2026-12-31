import { canvas, renderer, deviceReady } from "./device";
import { region, away } from "./locations";
import { createView } from "./stream";
import * as T from "three/webgpu";
import { World, step, damp, angle, clamp, street, instruments } from "./drive";
import { library, car } from "./mesh";
import { atmosphere } from "./sky";
import { loadArchitecture, metropolis } from "./city";
import { life } from "./life";
import { motor } from "./audio";
import { setup } from "./hud";
import { effects } from "./effects";
import { cinematicLens } from "./lens";
import { streetRenderer } from "./street-renderer";
import { garageCars as fleet, buildSpec, tireGrip, selectedColor } from "./fleet";
const world = new World(),
  localize = createView();
const input = {},
  controls = {},
  state = {
    paused: false,
    model: Math.max(0,fleet.findIndex(v=>v.id===localStorage.getItem("apexdrive-car"))),
    view: 0,
    weather: 0,
    wet: 0.86,
    rain: 0,
    snow: 0,
    t: 0,
    sound: true,
    hidden: false,
    graphics: [0, 1, 2][localStorage.getItem("apexdrive-graphics")] ?? 0,
  };
const boot = document.getElementById("boot");
if(away)document.getElementById("boot-label").textContent="Loading "+region.name;
const track = document.getElementById("boot-track");
const percent = document.getElementById("boot-number");
function progress(value) {
  track.setAttribute("aria-valuenow", value);
  track.style.setProperty("--progress", value / 100);
  percent.textContent = value + "%";
}
function showGame() {
  progress(100);
  // Reveal the game immediately. Only the completed meter fades out.
  boot.classList.add("complete");
  document.getElementById("boot-label").textContent = region.name;
  const footer = boot.querySelector(".splash-footer");
  footer.animate([{ opacity: 1 }, { opacity: 0 }], 250).finished
    .then(() => boot.remove(), () => boot.remove());
  document.getElementById('hud').inert = false;
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    navigator.serviceWorker.register("/offline.js").catch(() => {});
}
async function init() {
  progress(10);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(58, 1, 0.09, 900);
  // Layer 1 contains fine details that can be omitted from low-resolution reflections.
  camera.layers.enable(1);
  // Each completed resource group advances the meter, in any network order.
  let loaded = 0;
  function ready(result) {
    progress(10 + ++loaded * 13);
    return result;
  }
  const gpu = deviceReady.then(ready);
  let player;
  const audio = motor();
  const hud = setup(world, state, input, () => player, audio);
  document.getElementById('hud').inert = true;
  if (state.home) document.getElementById('instruments').hidden = true;
  const meshes = library().then(ready);
  const atmosphereReady = atmosphere(scene, renderer, camera).then(ready);
  const architecture = loadArchitecture().then(ready);
  const collection=new Map();
  let spec, lib;
  state.applySetup=()=>{
    const base=fleet[state.model];
    player?.root.removeFromParent();
    if(!collection.has(base.id))
      collection.set(base.id,car(scene,lib,base,selectedColor(localStorage,base)));
    player=collection.get(base.id);
    scene.add(player.root);
    player.paintMat.color.setHex(selectedColor(localStorage,base));
    player.setWheels(state.setup.rim,state.setup.tire,state.rimColor);
    player.setRoofOpen(state.roofOpen);
    spec=buildSpec(base,state.setup,state.wet);
    state.snap=true;
  };
  // Build the car as soon as the mesh pack is available, independently of
  // the map textures and adapter. Only the first draw requires all three.
  const playerReady = meshes.then(models => {
    lib = models;
    state.applySetup();
  }).then(ready);
  const cityReady = Promise.all([meshes, architecture]).then(([models]) =>
    metropolis(scene, models),
  ).then(ready);
  const [sky, city] = await Promise.all([atmosphereReady, cityReady, playerReady, gpu]);
  let animate;
  const trails = effects(scene);
  let lens, streetView, fast;
  const supportsStreet =
    renderer.backend.isWebGPUBackend &&
    renderer.backend.context.getConfiguration &&
    renderer.backend.device.limits.maxStorageBuffersPerShaderStage >= 2 &&
    !location.search.includes("classic");
  // Queue the shared pipelines before assembling the first blocks of the city.
  if (supportsStreet && state.graphics !== 1)
    streetView = streetRenderer(renderer, scene, sky);
  let parked = true,
    orbit = 0.39,
    inspection = 0,
    lastOrbit = 0,
    mirrorYaw = 0,
    drag = false;
  canvas.addEventListener("pointerdown", (event) => {
    if (state.paused || state.view >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    parked = false;
    drag = true;
  });
  canvas.addEventListener("pointermove", (event) => {
    if (drag) orbit -= event.movementX * 0.009;
  });
  canvas.addEventListener("lostpointercapture", () => (drag = false));
  const maxScale = () => (state.graphics === 2 ? 0.8 : 1);
  let quality = maxScale(),
    stable = 0,
    followDist = 6.32,
    needsMirror = true;
  function resize() {
    needsMirror = true;
    state.scale = quality;
    // Detail renders up to UHD. Keep the smaller adaptive budget for racing.
    const pixels = state.graphics === 1 ? 3840 * 2160 : 2300000;
    const ratio =
      Math.min(
        devicePixelRatio,
        Math.sqrt(pixels / (innerWidth * innerHeight)),
      ) * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    const economical = state.graphics === 2 || quality < 0.82;
    state.economical = economical;
    sky.resize(innerWidth * ratio, innerHeight * ratio, economical);
    fast = supportsStreet && state.graphics !== 1;
    if (fast) {
      streetView ??= streetRenderer(renderer, scene, sky);
      streetView.resize(canvas.width, canvas.height, economical);
      camera.coordinateSystem = T.WebGLCoordinateSystem;
    } else {
      streetView?.release();
      lens ??= cinematicLens(renderer);
      lens.resize(
        canvas.width,
        canvas.height,
        economical,
        state.graphics === 1,
      );
    }
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  state.previousGraphics = state.graphics;
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    last = second = frames = stable = 0;
  });
  let yaw = 0,
    last = 0,
    balance = 0,
    frames = 0,
    second = 0,
    serial = 0;
  function render(now) {
    const dt = last ? clamp((now - last) * 0.001, 0, 0.085) : 0;
    last = now;
    const pads = navigator.getGamepads?.();
    const pad =
      pads?.find((p) => p?.connected && p.mapping === "standard") ??
      pads?.find((p) => p?.connected);
    const axis = pad?.axes[0] || 0;
    const amount = clamp((Math.abs(axis) - 0.09) / 0.91, 0, 1);
    controls.steer = Math.sign(axis) * amount * (0.55 + amount * 0.45);
    controls.throttle = pad?.buttons[7]?.value || 0;
    controls.brake = pad?.buttons[6]?.value || 0;
    controls.boost =
      input.boost || pad?.buttons[0]?.pressed || pad?.buttons[4]?.pressed;
    controls.drift =
      input.drift || pad?.buttons[1]?.pressed || pad?.buttons[2]?.pressed;
    controls.go = input.go;
    controls.back = input.back;
    controls.left = input.left;
    controls.right = input.right;
    const driving =
      controls.go ||
      controls.back ||
      controls.boost ||
      controls.throttle > 0.05 ||
      controls.brake > 0.05;
    if (state.paused && serial > 0) {
      audio.update(world.car, state, dt);
      hud();
      frames = 0;
      second = 0;
      requestAnimationFrame(render);
      return;
    }
    if (state.graphics !== state.previousGraphics || state.home!==state.previousHome) {
      if(!state.home && state.previousHome){
        orbit=inspection=0;
        parked=false;
      }
      state.previousHome=state.home;
      const graphicsChanged=state.previousGraphics!==state.graphics;
      state.previousGraphics = state.graphics;
      quality = maxScale();
      stable = 0;
      if(graphicsChanged || state.scale!==quality)resize();
    }
    state.t += dt;
    balance += dt;
    const forecast =
      state.weather === 2
        ? 1
        : state.weather === 1 || state.weather === 3
          ? 0
          : clamp((Math.sin(state.t * 0.036 - 1.63) - 0.29) * 2, 0, 1);
    state.rain = damp(state.rain, forecast, 1.3, dt);
    state.snow = damp(state.snow, state.weather===3 ? 1 : 0, 2.5, dt);
    state.cloudCover = Math.max(state.rain, state.snow * .91);
    state.wet = damp(
      state.wet,
      state.weather === 1 ? 0.055 : 0.84 + state.rain * 0.16,
      0.55,
      dt,
    );
    while (balance >= step) {
      if (!state.home) {
        spec.grip=tireGrip(fleet[state.model],state.setup,state.wet);
        world.update(controls,state.wet,spec);
      }
      balance -= step;
    }
    const view = localize(world, balance),
      c = view.car;
    if (view.rebased) needsMirror = true;
    const flash = audio.update(world.car, state, dt);
    const inside=state.view===3 && !!player.cabin;
    const gauges = state.home ? null : instruments(c);
    player.update(c, flash, inside, dt, gauges, state.rain);
    city(view, state.t, world.elapsed);
    const speed = Math.abs(c.v);
    const bp = c.boostPower || 0;
    const snap = state.snap || state.view !== state.previousView;
    if (state.snap) {
      yaw = c.yaw;
      needsMirror = true;
      state.snap = false;
    }
    // Follow the path through slides and keep the hood camera locked to the car.
    const course =
      c.yaw + clamp(Math.atan2(c.lat, Math.max(8, c.v)), -0.32, 0.32) * 0.38;
    yaw =
      state.view === 2 || snap
        ? c.yaw
        : yaw + angle(course - yaw) * (1 - Math.exp(-dt * (8.4 + bp * 1.4)));
    if (driving || state.view !== 0 || world.mode !== "roam") {
      parked = false;
      state.inspect = false;
    }
    if (state.inspect && !drag) {
      parked = false;
      orbit += angle(-2.38 - orbit) * (1 - Math.exp(-dt * 5));
    }
    if (!drag && !parked && !state.inspect)
      orbit = damp(angle(orbit), 0, 8.5, dt);
    inspection = damp(inspection, state.inspect ? 1 : 0, 6, dt);
    let dist =
      state.view === 1
        ? 8.94 + bp * 0.65
        : state.view === 2
          ? -0.66
          : 6.32 + bp * 0.55;
    const height =
      state.view === 1
        ? 3.75 - bp * 0.14
        : state.view === 2
          ? 1.42
          : 1.66 - 0.45 * inspection - bp * 0.08;
    const s = Math.sin(yaw + orbit),
      k = Math.cos(yaw + orbit);
    // Pull the camera toward the vehicle before it goes through a storefront.
    while (dist > 3.65) {
      const x = c.x - s * dist,
        z = c.z + k * dist;
      if (Math.min(Math.abs(x - street(x)), Math.abs(z - street(z))) < 13.75)
        break;
      dist -= 0.16;
    }
    // Clear obstructions immediately, then ease the camera back out.
    followDist = snap ? dist : Math.min(dist, damp(followDist, dist, 7, dt));
    dist = followDist;
    const shake = clamp(c.impact * 0.002, 0, 0.052);
    camera.position.set(
      c.x - s * dist + Math.cos(now * 0.11) * shake * bp * 0.45,
      height + c.height * (state.view === 2 ? 1 : .48) + c.heave * 0.56 + Math.sin(now * 0.08) * shake,
      c.z + k * dist,
    );
    camera.lookAt(
      c.x + s * (12 + bp * 2.5),
      1.19 + c.height * (state.view === 2 ? 1 : .72) - 1.02 * inspection,
      c.z - k * (12 + bp * 2.5),
    );
    const targetFov = clamp(
      58 -
        (camera.aspect > 1.3 ? 11 : 2) * inspection +
        Math.max(0, 1.44 - camera.aspect) * 32 +
        speed * 0.195 +
        bp * 8,
      44,
      102,
    );
    camera.fov = serial ? damp(camera.fov, targetFov, 10, dt) : targetFov;
    if(camera.view?.enabled)camera.clearViewOffset();
    if (state.home) {
      const portrait = innerWidth < 760 && innerHeight > innerWidth;
      const a = c.yaw + state.previewAngle;
      const radius = (portrait ? 3.22 : 4.65) * (spec.formula?1.12:1) / camera.aspect;
      camera.fov = portrait ? 100 : 45;
      const range = radius / Math.tan(camera.fov*Math.PI/360);
      const height = spec.formula ? 1.08 + range * .135
        : state.roofOpen ? 1.14 + range * .285 : .82 + range * .045;
      camera.position.set(c.x-Math.sin(a)*range,height,c.z+Math.cos(a)*range);
      camera.lookAt(c.x,.58,c.z);
      if(portrait) camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*.26,innerWidth,innerHeight);
      else camera.setViewOffset(innerWidth,innerHeight,-innerWidth*.16,0,innerWidth,innerHeight);
    }
    camera.userData.rear=inside;
    const rear=inside?player.cabin.place(camera,c,state.t):null;
    const rearDue=inside&&(snap || serial%(state.economical?5:3)===0 ||needsMirror);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Present the parked car and city before constructing the traffic fleet.
    if (serial || !state.home) {
      animate ??= life(scene, lib);
      animate(view, state.t, camera, state.economical);
    }
    trails(view, state, camera, dt);
    city.cull(camera, state.economical);
    sky.update(state.t, dt, state.rain, view, state.cloudCover, state.snow, state.economical);
    const interval =
      state.graphics === 1 ? 1 : quality < 0.65 ? 4 : state.economical ? 3 : 2;
    const moving = speed > 0.4 || drag || Math.abs(orbit - lastOrbit) > 0.002;
    if (
      needsMirror ||
      Math.abs(angle(yaw + orbit - mirrorYaw)) > 0.055 ||
      state.view !== state.previousView ||
      serial % (moving ? interval : 12) === 0
    ) {
      if (!serial) performance.mark("scene-ready");
      sky.reflect(state.economical, fast ? streetView : null);
      if (!serial) performance.mark("mirror-ready");
      mirrorYaw = yaw + orbit;
      needsMirror = false;
    }
    lastOrbit = orbit;
    state.previousView = state.view;
    if (fast) streetView.render(camera, state,rearDue?rear:null);
    else {
      if(rearDue)player.cabin.reflect(renderer,scene);
      lens.render(scene, camera, state.rain);
    }
    serial++;
    hud(gauges);
    if (serial === 1) {
      performance.mark("first-render");
      showGame();
      last = 0;
    }
    // Exclude shader compilation and the first texture uploads from adaptive scaling.
    if (serial <= 3 || !second) {
      second = now;
      frames = 0;
    } else frames++;
    if (now - second >= 750) {
      state.fps = (1000 * frames) / (now - second);
      // React promptly to GPU pressure. Require sustained headroom before
      // recreating the render targets at a higher resolution.
      if (state.graphics !== 1 && !state.home) {
        stable = state.fps >= 58.5 ? stable + 1 : 0;
        if (state.fps < 54 && quality > 0.55) {
          quality = Math.max(
            0.55,
            quality * Math.max(0.72, Math.sqrt(state.fps / 60)),
          );
          resize();
        } else if (stable >= 5 && quality < maxScale()) {
          quality = Math.min(maxScale(), quality + 0.055);
          stable = 0;
          resize();
        }
      }
      frames = 0;
      second = now;
    }
    requestAnimationFrame(render);
  }
  if (import.meta.env.DEV || new URLSearchParams(location.search).has("qa"))
    Object.assign(window, {
      apexdrive: { world, state, renderer, scene, camera, input },
    });
  progress(90);
  render(performance.now());
}
init().catch((e) => {
  console.error(e);
  document.getElementById("boot-label").textContent = (away ? region.name : "Tokyo")+" couldn't load";
  track.hidden = percent.hidden = true;
  const retry = document.getElementById("boot-retry");
  retry.hidden = false;
  retry.onclick = () => location.reload();
});
