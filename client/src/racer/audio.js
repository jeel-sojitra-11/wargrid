import { clamp, damp, seed } from "./drive.js";

// A four-stroke straight-six fires every 120 degrees. Bake eight complete
// cycles at 960 rpm so the tailpipe and intake can follow one playback rate.
function combustion(ctx) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, rate, rate);
  const data = buffer.getChannelData(0);
  const random = seed(123);
  const runners = [1.14, 0.72, 1.02, 0.81, 1.05, 0.71];
  for (let i = 0; i < 48; i++) {
    const strength = runners[i % 6] * (0.81 + random() * 0.38);
    const start = Math.round(rate * (i / 48 + random() * 0.0017));
    for (let j = 0; j < rate * 0.078; j++) {
      const t = j / rate;
      // Initial pressure front, reflected wave and a longer low-frequency tail.
      const front = 1.9 * Math.exp(-t * 850) - 0.72 * Math.exp(-t * 260);
      const body = Math.sin(2 * Math.PI * 51 * t) * Math.exp(-t * 68);
      const edge =
        (Math.sin(2 * Math.PI * 151 * t) + random() * 0.36 - 0.18) *
        Math.exp(-t * 245);
      data[(start + j) % rate] +=
        strength *
        (front + 0.48 * body + 0.68 * edge) *
        0.68 *
        Math.min(1, t * 2300);
    }
  }
  return buffer;
}

// Build the graph once. The same mix can be rendered in an OfflineAudioContext.
export function engineMix(ctx) {
  const destination = ctx.destination;
  function gain(output, value = 0) {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(output);
    return node;
  }
  function filter(output, type, hz, q, db = 0) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    node.gain.value = db;
    node.connect(output);
    return node;
  }
  function loop(output, buffer, offset = 0) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(output);
    source.start(0, offset);
    return source;
  }
  const master = gain(destination);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 7;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.115;
  limiter.connect(master);
  const mix = filter(limiter, "highpass", 32, 0);
  const exhaust = gain(mix);
  const pipe = filter(exhaust, "peaking", 127, 0.92, 4.8);
  const muffler = filter(pipe, "lowpass", 740, -2);
  const saturation = ctx.createWaveShaper();
  saturation.curve = Float32Array.from({ length: 1025 }, (_, i) =>
    Math.tanh((i / 512 - 1) * 1.65),
  );
  saturation.connect(muffler);
  const cut = gain(saturation, 1);
  const motor = loop(cut, combustion(ctx));
  // Keep a low crankshaft rumble audible as the firing note climbs.
  const crank = ctx.createOscillator();
  crank.setPeriodicWave(
    ctx.createPeriodicWave(
      new Float32Array(9),
      Float32Array.of(0, 0.19, 1, 0.6, 0.32, 0.19, 0.17, 0.13, 0.08),
    ),
  );
  const low = gain(cut);
  crank.connect(low);
  crank.start();
  // Induction rasp passes around the muffler under load.
  const induction = gain(mix);
  const throat = filter(induction, "bandpass", 650, 0.88);
  motor.connect(throat);

  const random = seed(529);
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * random() - 1;
  function noise(output, hz, q) {
    const amp = gain(output);
    const band = filter(amp, "bandpass", hz, q);
    loop(band, hiss, random() * 2.9);
    return { level: amp.gain, pitch: band.frequency };
  }
  const air = noise(mix, 625, 0.5);
  const tires = noise(mix, 1590, 5);
  const crash = noise(mix, 151, 0.7);
  const rasp = noise(cut, 340, 0.83);
  const turbo = noise(mix, 1300, 1.35);
  const release = noise(mix, 2500, 2.4);
  const whistle = gain(mix);
  const shaft = ctx.createOscillator();
  shaft.connect(whistle);
  shaft.start();

  // Each pop has a short pressure thump underneath a noisy, cooling tail.
  const pop = ctx.createBuffer(
    1,
    Math.ceil(0.24 * ctx.sampleRate),
    ctx.sampleRate,
  );
  const pulse = pop.getChannelData(0);
  let rumble = 0;
  for (let i = 0; i < pulse.length; i++) {
    const t = i / ctx.sampleRate;
    const n = 2 * random() - 1;
    rumble += (n - rumble) * 0.22;
    pulse[i] =
      Math.min(1, t * 1200) *
      (Math.sin(2 * Math.PI * (69 * t + 1.7 * (1 - Math.exp(-92 * t)))) *
        Math.exp(-32 * t) +
        rumble * 1.6 * Math.exp(-24 * t) +
        n * 0.43 * Math.exp(-110 * t));
  }
  function backfire(t, power) {
    const shot = ctx.createBufferSource();
    shot.buffer = pop;
    shot.playbackRate.value = 0.82 + random() * 0.46;
    shot.connect(gain(mix, power));
    shot.start(t);
  }
  function vent(t, pressure) {
    release.pitch.cancelScheduledValues(t);
    release.pitch.setValueAtTime(1850 + pressure * 2050, t);
    release.pitch.exponentialRampToValueAtTime(780, t + 0.41);
    release.level.cancelScheduledValues(t);
    release.level.setTargetAtTime(pressure * 0.88, t, 0.006);
    // Diminishing flutter as the compressor slows.
    for (let i = 0; i < 4; i++) {
      const beat = t + 0.048 + i * 0.068 + i * i * 0.007;
      release.level.setTargetAtTime(0, beat, 0.014);
      release.level.setTargetAtTime(
        pressure * 0.54 ** (i + 1),
        beat + 0.031,
        0.009,
      );
    }
    release.level.setTargetAtTime(0, t + 0.406, 0.034);
  }

  let previous,
    gear,
    loaded = false,
    pressure = 0,
    lastHit = -1;
  let nextPop = Infinity,
    flash = 0,
    cutUntil = 0,
    enabled = false;
  return (c, s, dt, t = ctx.currentTime) => {
    const ramp = (param, value, tau = 0.035) =>
      param.setTargetAtTime(value, t, tau);
    const audible = s.sound && !s.paused;
    if (audible !== enabled) {
      ramp(master.gain, audible ? 0.74 : 0, 0.012);
      enabled = audible;
    }
    if (s.paused) return 0;
    if (previous !== c) {
      previous = c;
      gear = c.gear;
      loaded = false;
      pressure = flash = cutUntil = 0;
      nextPop = Infinity;
      release.level.cancelScheduledValues(t);
      ramp(release.level, 0, 0.01);
    }
    const load = Math.abs(c.pedal);
    const speed = Math.abs(c.v);
    const rev = clamp((c.rpm - 950) / 7650, 0, 1);
    const boost = c.boostPower;
    const target = load * clamp((rev - 0.07) * 1.7 + boost * 0.5, 0, 1);
    const upshift = gear > 0 && c.gear > gear && load > 0.4;
    const lifted = loaded && load < 0.32;
    gear = c.gear;
    if (load > 0.65) loaded = true;
    if (lifted) loaded = false;
    flash *= Math.exp(-dt * 24);
    if (upshift) {
      cutUntil = t + 0.078;
      if (pressure > 0.22) vent(t, pressure * 0.43);
      flash = 0.65 + boost * 0.35;
    } else if (lifted && c.gear > 0) {
      if (pressure > 0.2) vent(t, pressure);
      if (rev > 0.37) {
        flash = 0.54 + rev * 0.31;
        nextPop = t + 0.112 + random() * 0.08;
      }
    }
    if (load > 0.35 || rev < 0.25) nextPop = Infinity;
    const burble = t >= nextPop;
    if (burble) {
      nextPop = Infinity;
      flash = 0.37;
    }
    if (audible && (upshift || burble || (lifted && flash > 0.5)))
      backfire(t, flash);
    pressure = damp(pressure, target, target > pressure ? 4.7 : 8, dt);
    const rpm =
      c.rpm + (1 - rev) * (11 * Math.sin(21 * t) + 7 * Math.sin(35 * t));
    ramp(motor.playbackRate, rpm / 960, 0.018);
    ramp(crank.frequency, rpm / 120, 0.018);
    ramp(low.gain, (0.21 + 0.24 * load + 0.1 * boost) * Math.min(1, rev * 3));
    ramp(cut.gain, t < cutUntil ? 0.08 : 1, 0.009);
    ramp(exhaust.gain, 0.21 + 0.12 * rev + load * 0.46 + boost * 0.08);
    ramp(muffler.frequency, 490 + rev * 650 + load * (680 + rev * 1550));
    ramp(induction.gain, load * (0.13 + 0.3 * rev));
    ramp(throat.frequency, 490 + rev * 820);
    ramp(rasp.level, 0.11 + load * (0.31 + rev * 0.21));
    ramp(rasp.pitch, 210 + rev * 530);
    ramp(shaft.frequency, 470 + 2190 * pressure + rev * 360, 0.067);
    ramp(whistle.gain, pressure * (0.012 + boost * 0.008));
    ramp(turbo.pitch, 1050 + pressure * 2150);
    ramp(turbo.level, pressure * (0.135 + boost * 0.1));
    ramp(air.level, speed * 0.0027 + s.rain * 0.16 + boost * 0.065);
    ramp(
      tires.level,
      Math.min(0.52, Math.max(0, c.slip - 0.1)) * Math.min(1, speed * 0.19),
    );
    ramp(tires.pitch, 860 + speed * 19 + Math.sin(t * 36) * 105);
    if (c.impact > 2 && t - lastHit > 0.22) {
      crash.level.cancelScheduledValues(t);
      crash.level.setValueAtTime(Math.min(1.8, c.impact * 0.112), t);
      crash.level.exponentialRampToValueAtTime(0.001, t + 0.34);
      lastHit = t;
    }
    return flash;
  };
}

export function motor() {
  let ctx, mix;
  function start() {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: "interactive" });
      mix = engineMix(ctx);
    }
    if (ctx.state === "suspended") ctx.resume();
  }
  return { start, update: (c, s, dt) => mix?.(c, s, dt) ?? 0 };
}
