// Original live score "Cold Ignition". Sixteenth-note transport at 104 BPM.
// Layer changes stay in phase with the pad and the delayed plucked motif.
const cycle = [
  [38, 45, 53, 60, 64],
  [38, 45, 52, 60, 65],
  [34, 41, 50, 57, 60],
  [36, 43, 50, 55, 64],
  [31, 43, 50, 58, 65],
  [34, 41, 53, 60, 62],
  [33, 45, 52, 59, 64],
  [33, 40, 49, 55, 62],
];
const motif = [
  [0, 69],
  [5, 72],
  [10, 65],
  [14, 64],
  [19, 62],
  [28, 57],
  [34, 65],
  [39, 69],
  [45, 74],
  [51, 72],
  [54, 67],
  [61, 64],
];
const step = 60 / 104 / 4;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export function createScore(ctx, noise, read) {
  const bus = ctx.createGain(),
    echo = ctx.createDelay(2),
    feedback = ctx.createGain(),
    compressor = ctx.createDynamicsCompressor();
  bus.gain.value = 0;
  echo.delayTime.value = step * 3;
  feedback.gain.value = 0.27;
  echo.connect(feedback);
  feedback.connect(echo);
  feedback.connect(bus);
  bus.connect(compressor).connect(ctx.destination);
  compressor.threshold.value = -17;
  compressor.ratio.value = 3;
  function note(
    t,
    m,
    duration,
    level,
    wave = "triangle",
    attack = 0.015,
    spread = 0,
    cut = 950,
    delay = false,
  ) {
    const osc = ctx.createOscillator(),
      env = ctx.createGain(),
      tone = ctx.createBiquadFilter(),
      pan = ctx.createStereoPanner();
    osc.type = wave;
    osc.frequency.value = hz(m);
    pan.pan.value = spread;
    tone.frequency.setValueAtTime(cut, t);
    tone.frequency.exponentialRampToValueAtTime(
      Math.max(100, cut * 0.31),
      t + duration,
    );
    env.gain.setValueAtTime(0.00001, t);
    env.gain.linearRampToValueAtTime(level, t + attack);
    env.gain.exponentialRampToValueAtTime(0.00004, t + duration);
    osc.connect(tone).connect(env).connect(pan).connect(bus);
    if (delay) pan.connect(echo);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }
  function drum(t, kick, level, bright = false) {
    const src = kick ? ctx.createOscillator() : ctx.createBufferSource(),
      env = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    if (kick) {
      src.frequency.setValueAtTime(138, t);
      src.frequency.exponentialRampToValueAtTime(39, t + 0.145);
    } else {
      src.buffer = noise;
      filter.type = "bandpass";
      filter.frequency.value = bright ? 6900 : 1160;
      filter.Q.value = bright ? 0.84 : 0.48;
    }
    const dur = kick ? 0.43 : bright ? 0.085 : 0.265;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(level, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.00001, t + dur);
    src.connect(filter).connect(env).connect(bus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
  let index = 0,
    next = ctx.currentTime + 0.05,
    lastPage = "",
    energy = 0;
  function pump() {
    const { page, volume, combat, win } = read();
    const now = ctx.currentTime;
    bus.gain.setTargetAtTime(volume, now, 0.09);
    if (next < now) next = now + 0.025;
    if (page === "result" && lastPage !== "result") {
      const chord = win
        ? [38, 45, 54, 57, 62, 69, 76]
        : [34, 41, 48, 53, 57, 62];
      chord.forEach((m, i) =>
        note(
          now + 0.045 * i,
          m,
          4,
          0.117,
          "triangle",
          0.16,
          (i - 3) * 0.19,
          1460,
          true,
        ),
      );
      drum(now, true, 0.38);
    }
    lastPage = page;
    if (page === "result" || !volume) {
      next = now + 0.02;
      return;
    }
    while (next < now + 0.22) {
      energy += (combat - energy) * 0.18;
      const t = next,
        l = index % 16,
        bar = (index >> 4) % 8,
        chord = cycle[bar],
        root = chord[0];
      if (!l) {
        chord.forEach((m, i) =>
          note(
            t,
            m,
            4.5,
            i === 0 ? 0.21 : 0.073,
            i === 0 ? "sine" : "sawtooth",
            0.41,
            (i - 2) * 0.29,
            365 + energy * 395,
          ),
        );
        note(t, root + 12.08, 3.65, 0.095, "triangle", 0.28, -0.35, 675);
      }
      const line = motif.find(([i]) => i === index % 64);
      if (line)
        note(
          t,
          line[1] + (bar >= 4 ? -5 : 0),
          1.38,
          0.106,
          "triangle",
          0.011,
          0.26,
          2550,
          true,
        );
      if ([0, 6, 10].includes(l) || (energy > 0.5 && [3, 12, 14].includes(l)))
        note(
          t,
          root + (l === 10 ? 12 : 0),
          step * 2.6,
          0.062 + 0.17 * energy,
          "sawtooth",
          0.013,
          0,
          215 + energy * 380,
        );
      if (page === "match" || page === "queue") {
        if ([0, 8, 11].includes(l) || (energy > 0.66 && l === 14))
          drum(t, true, 0.48);
        if (l === 4 || l === 12) {
          drum(t, false, 0.255);
          note(t, 46, 0.29, 0.18, "triangle", 0.005, 0, 440);
        }
        if (l % 4 === 2 || (energy > 0.65 && l % 2 === 1))
          drum(t, false, 0.097, true);
        if (energy > 0.55 && l % 2 === 0)
          note(
            t,
            chord[2 + ((l / 2) % 3)] + 12,
            0.28,
            0.072,
            "square",
            0.016,
            l % 4 ? 0.48 : -0.48,
            1250,
            true,
          );
      }
      next += step;
      index++;
    }
  }
  pump();
  const timer = setInterval(pump, 65);
  return () => {
    clearInterval(timer);
    bus.disconnect();
  };
}
