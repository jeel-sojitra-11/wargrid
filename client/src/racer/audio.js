import { clamp, damp, seed } from "./drive.js";

// Relative firing rate, pipe resonance, exhaust brightness, boost and dual horn pitches.
const voices={
  aurora:[1.95,134,1.09,0,392,494],
  r34:[1,124,.94,1,415,523],
  fd:[1.34,215,1.41,.82,510,635],
  gt3:[1.16,169,1.28,0,440,554],
  mustang:[.86,83,.61,0,311,392],
  ek9:[.79,157,1.48,0,554,698],
  sti:[.66,103,.82,.93,370,466],
  formula:[2.18,229,1.78,.51,740,932],
};

// Fixed exhaust voicing for each engine. The V12 opens up under load,
// while the Formula's shorter pipes emphasize the upper harmonics.
const exhaustVoices={
  aurora:{pipeHz:.79,brightness:1.18,bass:1.66,volume:2.8,popGain:1.8},
  formula:{pipeHz:1.24,brightness:1.48,bass:1.14,volume:2.85,popGain:1.75},
};
const stock={pipeHz:1,brightness:1,bass:1,volume:1,popGain:1};

// Eight complete firing cycles at 960 rpm. Runner amplitudes and pulse
// spacing model paired exhaust banks, the rotary and the unequal header.
const firing={
  aurora:[1,.76,.86,.84,.93,.72,1,.82,.78,.96,.83,.75],
  r34:[1.14,.72,1.02,.81,1.05,.71],
  fd:[1.22,.82,1.13,.87],
  gt3:[1,.86,.94,1,.86,.94],
  mustang:[1.28,.54,.96,.62,.88,1.17,.52,1.04],
  ek9:[1,.82,.97,.79],
  sti:[1.28,1.06,.73,.85],
  formula:[1,.88,.94,1,.91,.95],
};
function combustion(ctx,id) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, rate, rate);
  const data = buffer.getChannelData(0);
  const random = seed(123);
  const runners=firing[id], pulses=runners.length*8;
  const tone=voices[id][2];
  for (let i = 0; i < pulses; i++) {
    const strength = runners[i % runners.length] * (0.81 + random() * 0.38);
    const delay=id==="sti"?(i%2)*.28:id==="mustang"?[0,.24,0,-.19][i%4]:0;
    const start=Math.round(rate*((i+delay)/pulses+random()*.001));
    for (let j = 0; j < rate * 0.078; j++) {
      const t = j / rate;
      // Initial pressure front, reflected wave and a longer low-frequency tail.
      const front = 1.9 * Math.exp(-t * 850) - 0.72 * Math.exp(-t * 260);
      const body = Math.sin(2 * Math.PI * 51 * tone * t) * Math.exp(-t * 68);
      const edge =
        (Math.sin(2 * Math.PI * 151 * tone * t) + random() * 0.36 - 0.18) *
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

// A low pressure wave followed by scattered, shorter bursts. Bake once per
// audio context and leave the engine's random sequence independent.
function shellBurst(ctx) {
  const rate = ctx.sampleRate;
  const clip = ctx.createBuffer(1, Math.ceil(rate * 1.35), rate);
  const data = clip.getChannelData(0);
  const random = seed(31);
  const filter = 1 - Math.exp(-1150 / rate);
  let rumble = 0,
    bass = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const noise = 2 * random() - 1;
    rumble += filter * (noise - rumble);
    bass += filter * 0.6 * (rumble - bass);
    const wave = Math.sin(2 * Math.PI * (47 * t + 1 - Math.exp(-44 * t)));
    data[i] =
      Math.min(1, t * 460) *
      (wave * 0.17 * Math.exp(-10 * t) +
        bass * 2.9 * Math.exp(-4.4 * t) +
        noise * 0.16 * Math.exp(-64 * t));
  }
  for (let i = 0; i < 22; i++) {
    const start = Math.floor(rate * (0.16 + random() * 0.88));
    const volume = 0.019 + random() * 0.06;
    for (let j = 0; j < rate * 0.07; j++)
      data[start + j] +=
        (2 * random() - 1) * volume * Math.exp((-106 * j) / rate);
  }
  return clip;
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
  // Leave room for transients above unity at the compressor output.
  // Round off the loudest peaks before the final mute and volume envelope.
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) =>
    Math.tanh((i / 1024 - 1) * 2.7),
  );
  ceiling.connect(master);
  limiter.connect(gain(ceiling, .5));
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
  let motor,activeId;
  const buffers=new Map();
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
  // A second exhaust bank adds a pitched growl below the main firing note.
  const bank = ctx.createOscillator();
  bank.setPeriodicWave(ctx.createPeriodicWave(
    new Float32Array(7), Float32Array.of(0,1,.52,.31,.12,.09,.04),
  ));
  const bankLevel = gain(cut);
  bank.connect(bankLevel);
  bank.start();
  // Induction rasp passes around the muffler under load.
  const induction = gain(mix);
  const throat = filter(induction, "bandpass", 650, 0.88);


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
  function backfire(t, power, tone) {
    const shot = ctx.createBufferSource();
    shot.buffer = pop;
    shot.playbackRate.value = tone * (0.82 + random() * 0.46);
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

  let burst, lastSalute;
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
    const id=voices[s.carId]?s.carId:"r34";
    if(id!==activeId){
      motor?.stop(t);
      if(!buffers.has(id))buffers.set(id,combustion(ctx,id));
      motor=loop(cut,buffers.get(id));
      motor.connect(throat);
      activeId=id;
      previous=null;
    }
    const [rate,resonance,tone,turboGain]=voices[id];
    const {pipeHz,brightness,bass,volume,popGain}=exhaustVoices[id]??stock;
    const preview=s.home?clamp(((s.revUntil||0)-performance.now())/1500,0,1):0;
    const audible = s.sound && !s.paused && (!s.home || preview>0);
    if (audible !== enabled) {
      ramp(master.gain, audible ? 0.97 : 0, 0.012);
      enabled = audible;
    }
    const salute = s.salute ?? 0;
    if (audible && lastSalute !== undefined && salute !== lastSalute) {
      const source = ctx.createBufferSource();
      source.buffer = burst ??= shellBurst(ctx);
      source.playbackRate.value = 0.86 + ((salute * 7) % 13) * 0.024;
      source.connect(mix);
      source.start(t);
    }
    lastSalute = salute;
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
    const blip=Math.min(1,(1-preview)*5,preview*1.55);
    const load = s.home?(preview>.39?1:0):Math.abs(c.pedal);
    const rpmNow=s.home?950+blip*7200:c.rpm;
    const speed = Math.abs(c.v);
    const rev = clamp((rpmNow - 950) / 7650, 0, 1);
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
      if (turboGain && pressure > 0.22) vent(t, pressure * 0.43);
      flash = 0.65 + boost * 0.35;
    } else if (lifted && c.gear > 0) {
      if (turboGain && pressure > 0.2) vent(t, pressure);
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
      backfire(t, flash * 1.16 * popGain, id==="aurora" ? .83 : tone);
    pressure = damp(pressure, target, target > pressure ? 4.7 : 8, dt);
    const rpm =
      rpmNow + (1 - rev) * (11 * Math.sin(21 * t) + 7 * Math.sin(35 * t));
    ramp(pipe.frequency,resonance*pipeHz*(1+.32*rev+.12*load),.065);
    const formula = id==="formula";
    ramp(bank.frequency, rpm / (formula ? 30 : 60), .018);
    ramp(bankLevel.gain, bass * (formula ? .28 : .44) * (.24 + load + .35*boost));
    ramp(motor.playbackRate, rate * (6/firing[id].length) * rpm / 960, 0.018);
    ramp(crank.frequency, rpm / (s.carId==="formula"?64:120), 0.018);
    ramp(low.gain, (0.25 + 0.34 * load + 0.12 * boost) * Math.min(1, rev * 3));
    ramp(cut.gain, t < cutUntil ? 0.08 : 1, 0.009);
    ramp(exhaust.gain, volume*(0.24 + 0.16 * rev + load * 0.62 + boost * 0.11));
    ramp(muffler.frequency, brightness*tone*(.8+.42*load)*(490 + rev * 650 + load * (680 + rev * 1550)));
    ramp(induction.gain, load * (0.13 + 0.3 * rev));
    ramp(throat.frequency, tone*(490 + rev * 820));
    ramp(rasp.level, 0.11 + load * (0.31 + rev * 0.21));
    ramp(rasp.pitch, 210 + rev * 530);
    ramp(shaft.frequency, 470 + 2190 * pressure + rev * 360, 0.067);
    ramp(whistle.gain, turboGain*pressure * (0.012 + boost * 0.008));
    ramp(turbo.pitch, 1050 + pressure * 2150);
    ramp(turbo.level, turboGain*pressure * (0.135 + boost * 0.1));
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
  function unlock() {
    ctx ??= new AudioContext({ latencyHint: "interactive" });
    if (ctx.state === "suspended") ctx.resume();
  }
  function start(){
    unlock();
    if(!mix) requestAnimationFrame(()=>setTimeout(()=>{mix??=engineMix(ctx);},0));
  }
  let lastHorn=-1;
  function horn(id){
    start();
    const t=ctx.currentTime;
    if(t-lastHorn<.2)return;
    lastHorn=t;
    const envelope=ctx.createGain();
    envelope.gain.setValueAtTime(0,t);
    envelope.gain.linearRampToValueAtTime(.098,t+.018);
    envelope.gain.setValueAtTime(.091,t+.27);
    envelope.gain.exponentialRampToValueAtTime(.0001,t+.38);
    envelope.connect(ctx.destination);
    for(const hz of voices[id].slice(4)){
      const osc=ctx.createOscillator();
      osc.type=id==="formula"?"square":"sawtooth";
      osc.frequency.setValueAtTime(hz*.97,t);
      osc.frequency.exponentialRampToValueAtTime(hz,t+.02);
      osc.connect(envelope);osc.start(t);osc.stop(t+.39);
    }
  }
  return { start,unlock,horn, update: (c, s, dt) => mix?.(c, s, dt) ?? 0 };
}
