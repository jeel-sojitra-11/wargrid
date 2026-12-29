import { cars, dist, clamp } from "../../../../shared/config";
function motor(ctx, spatial) {
  const gain = ctx.createGain(),
    intake = ctx.createBiquadFilter();
  const pan = spatial ? ctx.createPanner() : null;
  gain.gain.value = 0;
  intake.connect(gain);
  if (pan) {
    pan.panningModel = "HRTF";
    pan.distanceModel = "inverse";
    pan.refDistance = 7;
    pan.rolloffFactor = 1.35;
    gain.connect(pan).connect(ctx.destination);
  } else gain.connect(ctx.destination);
  const bank = [1, 0.5, 2.006].map((ratio, i) => {
    const src = ctx.createOscillator(),
      level = ctx.createGain();
    src.type = ["sawtooth", "triangle", "square"][i];
    level.gain.value = [0.45, 0.84, 0.115][i];
    src.connect(level).connect(intake);
    src.start();
    return [src, ratio];
  });
  let gear = 0,
    shiftUntil = 0;
  return (v, ear, volume, rev) => {
    const t = ctx.currentTime;
    if (!v || !volume) {
      gain.gain.setTargetAtTime(0, t, 0.075);
      return;
    }
    const speed = rev ? 34 : Math.abs(v.speed),
      c = cars[v.car],
      ratio = speed / c.speed;
    const nextGear = clamp(Math.floor(ratio * 5.2), 0, 5);
    if (nextGear !== gear) {
      shiftUntil = t + 0.095;
      gear = nextGear;
    }
    let pitch = 1;
    if (spatial) {
      const x = v.x - ear.x,
        z = v.z - ear.z,
        d = dist(v, ear) + 0.01,
        cos = Math.cos(ear.yaw),
        sin = Math.sin(ear.yaw);
      pan.positionX.setTargetAtTime(x * cos + z * sin, t, 0.042);
      pan.positionY.setTargetAtTime(v.y - ear.y, t, 0.042);
      pan.positionZ.setTargetAtTime(z * cos - x * sin, t, 0.042);
      pitch = clamp(
        343 / (343 + (x * (v.vx - ear.vx) + z * (v.vz - ear.vz)) / d),
        0.73,
        1.29,
      );
    }
    const rpm = clamp(
      810 + ratio * 3340 + (ratio * 5.2 - gear) * 2120 + (rev ? 750 : 0),
      720,
      7580,
    );
    const firing = (rpm * [4, 8, 6, 8, 10, 6, 4, 6][v.car]) / 120;
    for (const [osc, m] of bank)
      osc.frequency.setTargetAtTime(firing * m * pitch, t, 0.057);
    intake.frequency.setTargetAtTime(
      116 + rpm * 0.11 + Math.abs(v.slip || 0) * 6,
      t,
      0.064,
    );
    gain.gain.setTargetAtTime(
      volume * (0.103 + ratio * 0.135) * (t < shiftUntil ? 0.36 : 1),
      t,
      0.024,
    );
  };
}
export function engineBank(ctx) {
  const local = motor(ctx, false),
    remote = Array.from({ length: 3 }, () => motor(ctx, true));
  return (p, s, volume, car, rev) => {
    local(rev ? { car, speed: 34 } : p, p, volume, rev);
    const nearby = p
      ? s.players
          .filter((a) => a !== p && a.hp && dist(p, a) < 107)
          .sort((a, b) => dist(a, p) - dist(b, p))
      : [];
    remote.forEach((fn, i) => fn(nearby[i], p, volume * 0.84, false));
  };
}
