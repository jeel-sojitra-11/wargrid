export const block = 112,
  half = 13.5,
  // District models and tarmac were authored for a 21 m road on a 112 m grid.
  districtScale = (block - 2 * half) / (block - 21),
  roadScale = half / 10.5,
  step = 1 / 120;
export const clamp = (x, l, h) => Math.min(h, Math.max(l, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, t) => mix(a, b, 1 - Math.exp(-k * t));
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const street = (x) => Math.round(x / block) * block;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function seed(s) {
  return () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
}
export function nearestCanal(x) {
  return block * (0.5 + Math.round((x / block - 0.5) / 9) * 9);
}
export function blockSeed(i, j) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
export function districtType(i, j) {
  if (i % 9 === 0) return "canal";
  if ((i === -2 && j === 0) || (i === 2 && j === -2)) return "garden";
  if ((i === -1 || i === 1) && Math.abs(j) <= 1) return "marina";
  const h = blockSeed(i, j) % 19;
  return h < 4 && i % 2 === 0 && j % 2 === 0
    ? "garden"
    : h < 5
      ? "marina"
      : "city";
}
export const routes = [
  {
    name: "Shinjuku Rush",
    path: [
      [0, -1],
      [2, -1],
      [2, 1],
      [0, 1],
      [0, 0],
    ],
  },
  {
    name: "River Express",
    path: [
      [0, -2],
      [3, -2],
      [3, 2],
      [0, 2],
      [0, 0],
    ],
  },
  {
    name: "Midnight Loop",
    path: [
      [0, -3],
      [-3, -3],
      [-3, 0],
      [-1, 0],
      [-1, 2],
      [2, 2],
      [2, -1],
      [0, -1],
      [0, 0],
    ],
  },
  {
    name: "Bayside 12K",
    path: [
      [0, -11],
      [7, -11],
      [7, -16],
      [19, -16],
      [19, -4],
      [23, -4],
      [23, 9],
      [11, 9],
      [11, 5],
      [3, 5],
      [3, 10],
      [0, 10],
      [0, 0],
    ],
  },
];
export function courseLength(route) {
  let x = 0,
    z = 44,
    length = 0;
  for (const [i, j] of routes[route].path) {
    length += Math.hypot(i * block - x, j * block - z);
    x = i * block;
    z = j * block;
  }
  return length;
}
export function spawn(x = -2.62, z = 44) {
  return {
    x,
    z,
    yaw: 0,
    v: 0,
    lat: 0,
    spin: 0,
    steer: 0,
    steeringTime: 0,
    pitch: 0,
    roll: 0,
    heave: 0,
    height: 0,
    verticalSpeed: 0,
    wheels: Array.from({ length: 4 }, () => ({
      travel: 0,
      velocity: 0,
      ground: 0,
    })),
    rpm: 950,
    gear: 1,
    brake: false,
    slip: 0,
    impact: 0,
    travel: 0,
    drift: 0,
    pedal: 0,
    boost: 100,
    boostEmpty: false,
    boosting: false,
    boostPower: 0,
  };
}
// Linear corner springs support a quarter of the sprung mass. Tire contacts
// sample the same road profile in both directions, including bridge joints.
function suspension(c, longitudinal, lateral, dt, spec) {
  const f = Math.sin(c.yaw),
    g = Math.cos(c.yaw),
    mass = 323;
  let lift = 0,
    pitch = 0,
    roll = 0;
  for (let i = 0; i < 4; i++) {
    const w = c.wheels[i],
      x = (i < 2 ? -1 : 1) * (spec?.track ?? 0.86),
      z = ((i % 2 ? 1 : -1) * (spec?.base ?? 2.84)) / 2;
    const X = c.x + x * g - z * f,
      Z = c.z + x * f + z * g;
    const joint = Math.abs(Math.abs(X - nearestCanal(X)) - 34);
    w.ground =
      0.0038 * Math.sin(X * 1.19 + Z * 1.47) +
      0.0027 * Math.cos(X * 2.6 - Z * 0.59) +
      0.019 * Math.max(0, 1 - joint / 0.26);
    const weight =
      mass *
      0.47 *
      ((longitudinal * Math.sign(z)) / (spec?.base ?? 2.84) -
        (lateral * Math.sign(x)) / (2 * (spec?.track ?? 0.86)));
    const force = (w.ground - w.travel) * 37600 - w.velocity * 4250 - weight;
    w.velocity += (dt * force) / mass;
    w.travel = clamp(w.travel + w.velocity * dt, -0.104, 0.104);
    lift += w.travel;
    pitch -= w.travel * Math.sign(z);
    roll += w.travel * Math.sign(x);
  }
  c.heave = lift * 0.25;
  c.pitch = pitch / (2 * (spec?.base ?? 2.84));
  c.roll = roll / (4 * (spec?.track ?? 0.86));
}
// Two contact circles against the rounded corners of each city block.
function constrain(c) {
  const sn = Math.sin(c.yaw),
    cs = Math.cos(c.yaw);
  for (const d of [-1.24, 1.24]) {
    const x = c.x + d * sn,
      z = c.z - d * cs;
    const a = x - street(x),
      b = z - street(z),
      r = 3.85;
    let dx = 0,
      dz = 0;
    const u = Math.max(0, half + 2.87 - Math.abs(a)),
      w = Math.max(0, half + 2.87 - Math.abs(b));
    const len = Math.hypot(u, w);
    if (len < r && len > 0) {
      dx = (((r - len) * u) / len) * Math.sign(a);
      dz = (((r - len) * w) / len) * Math.sign(b);
    }
    if (dx || dz) {
      c.x -= dx;
      c.z -= dz;
      const n = Math.hypot(dx, dz),
        f = (dx * sn - dz * cs) / n,
        l = (dx * cs + dz * sn) / n;
      const hit = Math.max(0, c.v * f + c.lat * l);
      c.v -= 1.24 * hit * f;
      c.lat -= 1.24 * hit * l;
      c.spin *= 0.68;
      c.impact = Math.max(c.impact, hit);
    }
  }
}
export const rpmLimit = 8600;
export const redline = 7000;

// Sample once after physics, including sideways travel during a drift.
export function instruments(car) {
  return {
    speed: Math.round(Math.hypot(car.v, car.lat) * 3.6),
    rpm: Math.round(car.rpm),
    gear: car.gear < 0 ? "R" : String(car.gear),
    boost: Math.round(clamp(car.boost, 0, 100)),
  };
}

const gears = [19, 31, 44, 58, 74, 96];
export function drive(c, input, wet, spec, dt = step) {
  if (c.verticalSpeed || c.height) {
    c.height += (c.verticalSpeed - 10 * dt) * dt;
    c.verticalSpeed -= 20 * dt;
    if (c.height <= 0) {
      c.height = c.verticalSpeed = 0;
      for (const wheel of c.wheels) wheel.velocity = -1.55;
    } else {
      c.x += (Math.sin(c.yaw) * c.v + Math.cos(c.yaw) * c.lat) * dt;
      c.z += (-Math.cos(c.yaw) * c.v + Math.sin(c.yaw) * c.lat) * dt;
      c.travel += c.v * dt;
      c.spin = c.slip = c.drift = c.impact = 0;
      c.brake = c.boosting = false;
      c.boostPower = damp(c.boostPower, 0, 7, dt);
      c.pitch = damp(c.pitch, c.verticalSpeed * .011, 12, dt);
      constrain(c);
      return;
    }
  }
  const speed = Math.abs(c.v);
  const digital = Number(!!input.right) - Number(!!input.left);
  // Give short key taps a fine adjustment range at speed. Sustained turns,
  // analog input and opposite lock during a slide retain full steering.
  c.steeringTime = digital
    ? digital * Math.min(0.2, Math.max(0, digital * c.steeringTime) + dt)
    : 0;
  const precision =
    input.drift || c.slip > 0.09 || digital * c.spin < -0.08
      ? 0
      : clamp((speed - 17) / 24, 0, 1) * (1 - Math.abs(c.steeringTime) / 0.2);
  const rawSteer = digital
    ? digital * (1 - 0.51 * precision)
    : clamp(input.steer || 0, -1, 1);
  const maxSteer = 0.61 / (1 + speed * speed * 0.00165);
  const counterSteering = rawSteer * c.steer < -0.005;
  const fastTurn = clamp((speed - 32) / 25, 0, 1);
  const steerRate = counterSteering
    ? 22
    : rawSteer
      ? input.drift ? 17 : 13 - Math.min(speed / 18, 3) + 4 * fastTurn
      : 19;
  c.steer = damp(c.steer, rawSteer * maxSteer, steerRate, dt);

  const brake = input.back ? 1 : clamp(input.brake || 0, 0, 1);
  // Boost doubles as a throttle on touchscreens so one thumb can still steer.
  const forward =
    input.go || (input.boost && c.v >= 0)
      ? 1
      : clamp(input.throttle || 0, 0, 1);
  const stopping = brake > 0.05 && forward > 0.05;
  const braking =
    stopping || (brake > 0.05 && c.v > 0.16) || (forward > 0.05 && c.v < -0.16);
  const gas = forward > 0.05 ? forward : brake > 0.05 ? -brake : 0;
  c.brake = braking || !!input.drift;
  c.pedal = braking ? 0 : damp(c.pedal, gas, gas ? 14 : 25, dt);
  const throttle = c.pedal;

  // A depleted tank must recharge before another sustained burst.
  if (c.boost >= 20) c.boostEmpty = false;
  c.boosting =
    !!input.boost &&
    !braking &&
    !input.drift &&
    c.v >= 0 &&
    !c.boostEmpty &&
    c.boost > 0;
  const driftingNow = c.slip > 0.14 && speed > 8;
  if (c.boosting) {
    c.boost = Math.max(0, c.boost - 23 * dt);
    if (!c.boost) {
      c.boostEmpty = true;
      c.boosting = false;
    }
  } else {
    const recharge = driftingNow ? 26 : speed > 28 ? 10 : 6;
    c.boost = Math.min(100, c.boost + recharge * dt);
  }
  c.boostPower = damp(c.boostPower, c.boosting ? 1 : 0, c.boosting ? 9 : 7, dt);
  const traction = (spec?.grip ?? 1.04) * (1 - wet * 0.128);
  // Ease off the handbrake once the rear tires break loose at speed.
  const blendDrift = input.drift ? clamp((c.v-6)/9,0,1)*clamp(c.slip*6,0,1) : 0;
  const brakeForce = braking
    ? 16.4 * (spec?.braking ?? 1) * (c.v < 0 ? forward : brake) * traction
    : input.drift
      ? 5.1 - blendDrift * (2.3 + 1.9 * forward)
      : gas
        ? 0
        : 1.32;
  const baseAccel = spec?.accel ?? 13.1;
  const boostAccel = c.boostPower * (6.25 + baseAccel * 0.5);
  const topSpeed = (spec?.limit ?? 85) + c.boostPower * 19;
  // Extra top-end pull above 144 km/h. Keep launch, braking and drag unchanged.
  const highSpeed = clamp((speed - 40) / 70, 0, 1);
  const thrust = (spec?.highSpeedThrust ?? 0) * highSpeed * highSpeed;
  const accel =
    throttle *
      (throttle < 0 ? 6.2 : (baseAccel + boostAccel) / (1 + speed * 0.0155) + thrust) -
    c.v * speed * 0.00072;
  // Ease off above the normal limiter when nitro ends.
  const limit = Math.max(topSpeed, c.v - 4 * dt);
  c.v = clamp(c.v + accel * dt, -15, limit);
  c.v -= clamp(c.v, -brakeForce * dt, brakeForce * dt);
  // Axle slip angles with a low-speed kinematic blend and stabilized handbrake drift.
  const blend = clamp((speed - 2) / 5, 0, 1);
  const base = spec?.base ?? 2.84;
  const frontArm = base * 0.49,
    rearArm = base - frontArm;
  const front =
    c.steer * Math.sign(c.v) -
    Math.atan2(c.lat + c.spin * frontArm, Math.max(3, speed));
  const rear = -Math.atan2(c.lat - c.spin * rearArm, Math.max(3, speed));
  const ff = 8.45 * traction * Math.tanh(front * 9.2),
    fr = (input.drift ? 3.1 : 8.95) * traction * Math.tanh(rear * 10);
  const yawRate = (c.v * Math.tan(c.steer)) / base;
  c.spin +=
    ((ff * frontArm - fr * rearArm) / 1.85 -
      c.spin * (input.drift ? 1.18 + blendDrift * .88 : 0.62)) *
    dt *
    blend;
  c.spin = damp(
    c.spin,
    yawRate,
    20 * (1 - blend) + (input.drift ? 0.3 : 1.78),
    dt,
  );
  // Assist sustained turns, but keep small high-speed corrections precise.
  const assist = clamp((c.v - 7) / 10, 0, 1);
  const lock = clamp(c.steer / maxSteer, -1, 1);
  const turnRate = (input.drift ? 2.2 : 1.96 + .2 * fastTurn) /
    (1 + Math.max(0, speed - 60) * .008);
  const target = lock * Math.abs(lock) * turnRate;
  const response = !rawSteer || counterSteering ? 10 : input.drift ? 8 : 7 + 4 * fastTurn;
  // Use the extra steering authority near a junction. On a straight, keep
  // enough travel along the road to set up a drift before reaching the turn.
  const junctionDistance = Math.max(Math.abs(c.x - street(c.x)), Math.abs(c.z - street(c.z)));
  const approach = clamp((half + speed * (.38 + .24 * fastTurn) - junctionDistance) / 12, 0, 1);
  const authority = !rawSteer || counterSteering ? 1
    : input.drift ? approach : .55 + .45 * approach;
  c.spin = damp(c.spin, target, assist * response * authority, dt);
  c.spin = clamp(c.spin, -2.25, 2.25);
  const lateral = ff + fr;
  const oldLat = c.lat;
  c.lat += (lateral - c.v * c.spin) * dt;
  // Let the rear step out, then progressively catch the slide. Releasing
  // steering or applying opposite lock restores lateral grip more quickly.
  const slide = clamp((Math.abs(c.lat) / Math.max(4, speed) - .28) / .36, 0, 1);
  const gripRate = input.drift ? .58 - .29 * blendDrift + slide * 5 : 2.55 + assist * 3;
  const recovery = !rawSteer || counterSteering ? assist * 4 : 0;
  c.lat = damp(c.lat, 0, 15 * (1 - blend) + gripRate + recovery, dt);
  // A powered slide retains more forward momentum than a coasting slide.
  const transfer = oldLat * c.spin;
  c.v += transfer * dt * (transfer < 0 && input.drift ? 1 - .48 * forward : 1);
  c.slip = Math.abs(c.lat) / Math.max(4, speed);
  c.drift = driftingNow ? c.drift + dt * speed * c.slip * 12 : 0;
  c.yaw += c.spin * dt;
  c.x += (Math.sin(c.yaw) * c.v + Math.cos(c.yaw) * c.lat) * dt;
  c.z += (-Math.cos(c.yaw) * c.v + Math.sin(c.yaw) * c.lat) * dt;
  c.travel += c.v * dt;
  c.impact *= Math.exp(-dt * 8.5);
  constrain(c);
  suspension(c, accel - Math.sign(c.v) * brakeForce, lateral, dt, spec);
  let g = Math.max(1, c.gear);
  if (speed > gears[g - 1] && g < 6) g++;
  if (g > 1 && speed < gears[g - 2] * 0.84) g--;
  c.gear = c.v < 0 ? -1 : g;
  const gearSpeed = g === 6 ? Math.max(gears[5], spec?.limit ?? 0) : gears[g - 1];
  c.rpm = damp(
    c.rpm,
    clamp(
      920 +
        (speed / gearSpeed) * 7120 +
        (input.drift ? 1080 : throttle * 260) +
        c.boostPower * 650,
      900,
      rpmLimit,
    ),
    15,
    dt,
  );
}
function checkpoints(route) {
  const nodes = routes[route].path.map(([x, z]) => ({
    x: x * block,
    z: z * block,
  }));
  return nodes.map((n, i) => {
    const p = nodes[i - 1] || spawn(0),
      q = nodes[i + 1] || n;
    return {
      ...n,
      dir: Math.atan2(n.x - p.x, p.z - n.z),
      next: Math.atan2(q.x - n.x, n.z - q.z),
    };
  });
}
export class World {
  constructor() {
    this.route = routes.length - 1;
    this.reset(false);
    const rng = seed(722);
    this.traffic = [];
    for (let i = -3; i <= 3; i++)
      for (let axis = 0; axis < 2; axis++)
        for (let sign of [-1, 1])
          for (let j = 0; j < 3; j++) {
            const fixed = i * block + sign * 7.63 * roadScale;
            const t = (j - 1) * block * 2 + rng() * 145 - 72;
            // Keep the starting grid clear but populate the adjacent slow lane.
            const besideGrid = i === 0 && !axis && sign < 0 && j === 1;
            this.traffic.push({
              x: axis ? t : fixed,
              z: axis ? fixed : besideGrid ? 32 : t,
              axis,
              sign,
              yaw: axis ? (-sign * Math.PI) / 2 : sign > 0 ? Math.PI : 0,
              v: 8 + rng() * 6,
              travel: 0,
              paint: rng(),
              hold: besideGrid ? 2.5 : 0,
            });
          }
  }
  reset(race) {
    this.nodes = checkpoints(this.route);
    this.car = spawn();
    this.mode = race ? "grid" : "roam";
    this.elapsed = 0;
    this.timer = 3;
    this.cp = 0;
    this.rank = 1;
    this.rivals = race
      ? [spawn(2.6, 42), spawn(-2.6, 35), spawn(2.6, 33)].map((a, i) =>
          Object.assign(a, { cp: 0, lane: i - 1, finish: null }),
        )
      : [];
  }
  recover() {
    const p = this.nodes[this.cp - 1],
      q = this.nodes[this.cp];
    if (!p) {
      this.car = spawn();
      return;
    }
    this.car = Object.assign(
      spawn(p.x + Math.sin(q.dir) * 6, p.z - Math.cos(q.dir) * 6),
      { yaw: q.dir },
    );
  }
  update(input, wet, spec, dt = step) {
    if (this.mode === "grid") {
      this.timer -= dt;
      if (this.timer <= 0) this.mode = "race";
      return;
    }
    if (this.mode === "result") return;
    const c = this.car;
    drive(c, input, wet, spec, dt);
    for (const a of this.traffic) {
      const key = a.axis ? "x" : "z",
        dir = a.axis ? -a.sign : a.sign;
      const gap = (street(a[key]) - a[key]) * dir;
      const stop =
        gap > half + 1.5 &&
        gap < half + 14.5 &&
        Math.floor((this.elapsed + 12) / 9) % 2 === a.axis;
      a.hold = Math.max(0, a.hold - dt);
      const target =
        a.v * (a.hold ? 0 : stop ? clamp((gap - half - 2.5) * 0.12, 0, 1) : 1);
      a.speed ??= a.hold ? 0 : a.v;
      a.brake = !!a.hold || target < a.speed - 0.1;
      a.speed += clamp(target - a.speed, -10 * dt, 3.8 * dt);
      const ds = dt * a.speed;
      a[key] += dir * ds;
      a.travel += ds;
      // Recycle only outside the visible traffic radius. Keep the lane and
      // direction, including on negative streets and after a long recovery.
      const across = a.axis ? "z" : "x";
      a[across] -=
        Math.round((a[across] - c[across]) / (7 * block)) * 7 * block;
      a[key] -= Math.round((a[key] - c[key]) / (6 * block)) * 6 * block;
    }
    this.elapsed += dt;
    if (this.mode === "race") {
      for (const a of this.rivals) {
        if (a.finish) continue;
        const target = this.nodes[a.cp];
        const gap = distance(a, target);
        const turn = a.cp < this.nodes.length - 1;
        const ahead = turn ? clamp(15 - gap, 0, 9) : 0;
        const dx =
          target.x -
          a.x +
          ahead * Math.sin(target.next) +
          a.lane * 2.67 * Math.cos(target.dir);
        const dz =
          target.z -
          a.z -
          ahead * Math.cos(target.next) +
          a.lane * 2.67 * Math.sin(target.dir);
        const desired = Math.atan2(dx, -dz);
        a.yaw += clamp(angle(desired - a.yaw), -dt * 1.59, dt * 1.59);
        const max = turn ? Math.sqrt(105 + Math.max(0, gap - 12) * 21) : 42;
        a.v += clamp(
          Math.min(29 + a.lane * 3.2, max) - a.v,
          -14 * dt,
          (6.6 + a.lane * 0.85) * dt,
        );
        a.x += Math.sin(a.yaw) * a.v * dt;
        a.z -= Math.cos(a.yaw) * a.v * dt;
        a.travel += a.v * dt;
        constrain(a);
        if (gap < (turn ? 9 : 6) && ++a.cp === this.nodes.length) {
          a.finish = this.elapsed;
          a.v = 0;
        }
      }
      if (distance(c, this.nodes[this.cp]) < half - .85) this.cp++;
      this.rank =
        1 +
        this.rivals.filter(
          (a) =>
            a.cp > this.cp ||
            (a.cp === this.cp &&
              (a.finish ||
                distance(a, this.nodes[a.cp]) <
                  distance(c, this.nodes[this.cp]))),
        ).length;
      if (this.cp === this.nodes.length) this.mode = "result";
    }
    for (
      let index = 0;
      c.height < 1.55 && index < this.traffic.length + this.rivals.length;
      index++
    ) {
      const a =
        index < this.traffic.length
          ? this.traffic[index]
          : this.rivals[index - this.traffic.length];
      if ((c.x - a.x) ** 2 + (c.z - a.z) ** 2 > 4.8 ** 2) continue;
      for (const i of [-1.2, 0, 1.2])
        for (const j of [-1.2, 0, 1.2]) {
          const dx = c.x - a.x + i * Math.sin(c.yaw) - j * Math.sin(a.yaw),
            dz = c.z - a.z - i * Math.cos(c.yaw) + j * Math.cos(a.yaw);
          const d = Math.hypot(dx, dz);
          if (d >= 1.89 || !d) continue;
          const f = (dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw)) / d,
            l = (dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw)) / d;
          const hit = Math.max(
            0,
            ((a.speed ?? a.v) * (dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw))) /
              d -
              f * c.v -
              l * c.lat,
          );
          const rival = a.axis === undefined;
          const fraction = rival ? 0.54 : 1;
          c.x += (dx / d) * (1.89 - d) * fraction;
          c.z += (dz / d) * (1.89 - d) * fraction;
          c.v += f * hit * 1.1 * fraction;
          c.lat += l * hit * 1.1 * fraction;
          c.impact = Math.max(c.impact, hit);
          if (rival) {
            a.x -= (dx / d) * (1.89 - d) * 0.46;
            a.z -= (dz / d) * (1.89 - d) * 0.46;
            const normal = (dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw)) / d;
            if (!a.finish) a.v = clamp(a.v - normal * hit * 0.5, 0, 49);
            constrain(a);
          } else if (hit > 4 && !a.hold) a.hold = 0.31;
        }
    }
    constrain(c);
  }
}
