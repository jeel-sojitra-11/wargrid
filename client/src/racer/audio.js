// Four-stroke pulse train, gear whine, band-limited road noise and transient impacts.
export function motor() {
  let ctx,
    main,
    rotor,
    sub,
    gear,
    intake,
    motorGain,
    slip,
    air,
    crash,
    turbo,
    boostOsc,
    boostVol,
    lastHit = 0;
  function start() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return;
    }
    ctx = new AudioContext();
    main = ctx.createGain();
    main.gain.value = 0;
    main.connect(ctx.destination);
    motorGain = ctx.createGain();
    intake = ctx.createBiquadFilter();
    intake.type = "lowpass";
    intake.Q.value = 2;
    intake.connect(motorGain);
    motorGain.connect(main);
    function osc(type, gain, detune) {
      const node = ctx.createOscillator(),
        vol = ctx.createGain();
      node.type = type;
      node.detune.value = detune;
      vol.gain.value = gain;
      node.connect(vol);
      vol.connect(intake);
      node.start();
      return node;
    }
    rotor = osc("sawtooth", 0.24, 2);
    sub = osc("triangle", 0.45, -4);
    gear = osc("sine", 0.056, 11);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    function noise(hz, q) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        amp = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(filter);
      filter.type = "bandpass";
      filter.frequency.value = hz;
      filter.Q.value = q;
      filter.connect(amp);
      amp.gain.value = 0;
      amp.connect(main);
      source.start();
      return { filter, amp };
    }
    slip = noise(1590, 5);
    air = noise(625, 0.5);
    crash = noise(151, 0.7);
    turbo = noise(1180, 1.3);
    boostOsc = ctx.createOscillator();
    boostVol = ctx.createGain();
    boostOsc.type = "sine";
    boostOsc.frequency.value = 340;
    boostVol.gain.value = 0;
    boostOsc.connect(boostVol);
    boostVol.connect(main);
    boostOsc.start();
  }
  function update(c, s, throttle) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const ramp = (x, v) => x.setTargetAtTime(v, t, 0.058);
    ramp(main.gain, s.sound && !s.paused ? 0.41 : 0);
    const rpm = c.rpm + Math.sin(t * 25) * 12,
      hz = rpm / 60;
    // Six combustion pulses per crank revolution on the four-stroke V12.
    const order = s.model === 0 ? 6 : 3;
    ramp(rotor.frequency, hz * order);
    ramp(sub.frequency, (hz * order) / 2);
    ramp(gear.frequency, hz * order * 2);
    ramp(motorGain.gain, throttle ? 0.86 : 0.345);
    ramp(intake.frequency, 260 + rpm * (throttle ? 0.39 : 0.185) + (c.boostPower || 0) * 650);
    const bp = c.boostPower || 0;
    ramp(air.amp.gain, Math.abs(c.v) * 0.004 + s.rain * 0.21 + bp * 0.12);
    ramp(turbo.amp.gain, bp * 0.34);
    ramp(turbo.filter.frequency, 680 + bp * 1650 + Math.abs(c.v) * 14);
    ramp(boostVol.gain, bp * 0.085);
    ramp(boostOsc.frequency, 290 + bp * 540 + (rpm / 8600) * 260);
    ramp(
      slip.amp.gain,
      Math.min(0.47, Math.max(0, c.slip - 0.1)) *
        Math.min(1, Math.abs(c.v) * 0.19),
    );
    ramp(
      slip.filter.frequency,
      860 + Math.abs(c.v) * 19 + Math.sin(t * 36) * 105,
    );
    if (c.impact > 2 && t - lastHit > 0.22) {
      crash.amp.gain.setValueAtTime(Math.min(1.8, c.impact * 0.112), t);
      crash.amp.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      lastHit = t;
    }
  }
  return { start, update };
}
