import { ui, game } from "../../stores/session";
import { water } from "../../../../shared/world";
import { engineBank } from "./motors";
import { createScore } from "./score";
let ctx,
  motors,
  noise,
  air,
  airGain,
  last = 0,
  previous = 0,
  priorHits = 0,
  lastShot = 0,
  lastSpeed = 0;
function activate() {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    motors = engineBank(ctx);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    createScore(ctx, noise, () => {
      const { settings, page, me, panel, online } = ui(),
        s = game.state,
        p = s?.players[me];
      return {
        page,
        volume:
          settings.muted || document.hidden
            ? 0
            : (settings.music / 100) * (panel && !online ? 0.38 : 1),
        combat: p
          ? Math.min(
              1,
              0.17 +
                Number(s.event >= 0) * 0.48 +
                Math.abs(p.speed) * 0.008 +
                Number(p.hit > 0) * 0.55,
            )
          : 0,
        win: p && s.winner === p.team,
      };
    });
    const bed = ctx.createBufferSource();
    bed.buffer = noise;
    bed.loop = true;
    air = ctx.createBiquadFilter();
    air.type = "lowpass";
    airGain = ctx.createGain();
    airGain.gain.value = 0;
    bed.connect(air).connect(airGain).connect(ctx.destination);
    bed.start();
  }
  if (ctx.state === "suspended") ctx.resume();
}
function fx(freq, end, duration, amp = 0.1, pan = 0, hiss = false) {
  if (!ctx || ui().settings.muted) return;
  const t = ctx.currentTime,
    gain = ctx.createGain(),
    node = hiss ? ctx.createBufferSource() : ctx.createOscillator(),
    f = ctx.createBiquadFilter();
  if (hiss) {
    node.buffer = noise;
    f.type = "lowpass";
  } else node.type = "triangle";
  const param = hiss ? f.frequency : node.frequency;
  param.setValueAtTime(freq, t);
  param.exponentialRampToValueAtTime(end, t + duration);
  gain.gain.value = (amp * ui().settings.fx) / 100;
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  const pos = ctx.createStereoPanner();
  pos.pan.value = pan;
  node.connect(f).connect(gain).connect(pos).connect(ctx.destination);
  node.start();
  node.stop(t + duration);
}
function cue(type) {
  if (type === "win") fx(220, 1050, 0.88, 0.29);
  else if (type === "lose") fx(140, 30, 1.1, 0.32);
  else if (type === "shot") {
    fx(160, 32, 0.22, 0.47);
    fx(6000, 230, 0.23, 0.51, 0, true);
  } else fx(560, 850, 0.09);
}
function frame(p, s) {
  if (!ctx) return;
  const { muted, engine, car } = ui().settings,
    rev = performance.now() < game.rev;
  const v = rev ? 35 : Math.abs(p?.speed || 0),
    t = ctx.currentTime;
  motors(
    p,
    s,
    muted || document.hidden || ui().page === "result" ? 0 : engine / 100,
    car,
    rev,
  );
  const spray = p && water(p.x, p.z, p.map),
    rain = s && (s.event === 2 || Math.floor(s.tick / 1800) % 4 === 2);
  air.frequency.setTargetAtTime(
    spray ? 2600 : rain ? 1700 : 300 + v * 11,
    t,
    0.15,
  );
  airGain.gain.setTargetAtTime(
    !muted && s
      ? (ui().settings.fx / 100) * (0.018 + v * 0.002 + (rain ? 0.12 : 0))
      : 0,
    t,
    0.08,
  );
  if (p && lastSpeed - v > 15 && p.hit) fx(810, 65, 0.42, 0.74, 0, true);
  if (
    p &&
    v > 13 &&
    (game.keys.Space || game.input.slide) &&
    lastSpeed - v > 0.1
  )
    fx(1200, 470, 0.135, 0.057, 0, true);
  lastSpeed = v;
  if (!s || !p) {
    last = previous = priorHits = lastShot = 0;
    return;
  }
  for (const e of s.fx)
    if (e.id > last) {
      last = e.id;
      const x = e.x - p.x,
        z = e.z - p.z,
        d = Math.hypot(x, z);
      if (e.type === "loot" && d < 8) cue("loot");
      if (e.type === "blast" || e.type === "hit" || e.type === "crash") {
        const pan = (x * Math.cos(p.yaw) + z * Math.sin(p.yaw)) / (d + 1);
        fx(
          2400,
          60,
          e.type === "blast" ? 0.95 : 0.17,
          (e.type === "blast" ? 1.4 : 0.45) / (1 + d * 0.048),
          pan,
          true,
        );
      }
    }
  for (const b of s.shots)
    if (b.id > lastShot) {
      lastShot = b.id;
      if (b.by === p.id) {
        cue("shot");
        if (b.gun) fx([0, 92, 760, 410][b.gun], 55, 0.41, 0.38);
      } else {
        const x = b.x - p.x,
          z = b.z - p.z,
          d = Math.hypot(x, z);
        if (d < 100)
          fx(
            173,
            46,
            0.21,
            0.32 / (1 + 0.09 * d),
            (x * Math.cos(p.yaw) + z * Math.sin(p.yaw)) / (1 + d),
          );
      }
    }
  if (p.hits > priorHits) fx(970, 410, 0.083);
  if (p.reload > previous) fx(1500, 880, 0.32, 0.26, 0, true);
  previous = p.reload;
  priorHits = p.hits;
}
export const audio = { activate, frame, cue };
