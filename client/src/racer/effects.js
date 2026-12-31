import { fleet } from "./fleet";
import * as T from "three/webgpu";
import { mesh, ground, quad, box, flare, group, lightMap } from "./mesh";
import { paint } from "./art";
import { newYear } from "./new-year";
import { seed, clamp, half } from "./drive";
export function effects(scene) {
  const celebrate = newYear(scene);
  const gate = group(scene),
    r = seed(721);
  const strip = new T.MeshBasicMaterial({ color: 0xd9ff33, fog: false });
  const luminous = flare.clone();
  luminous.color.set(0xbdff17);
  const banner = paint(512, 128, (p, w, h) => {
    p.fillStyle = "#d9ff33";
    p.fillRect(0, 0, w, h);
    p.font = "italic 900 67px Arial";
    p.textAlign = "center";
    p.fillStyle = "#0d141f";
    p.fillText("CHECKPOINT", 256, 88, 470);
  });
  const finish = paint(512, 128, (p, w, h) => {
    p.fillStyle = "#fafffa";
    p.fillRect(0, 0, w, h);
    p.fillStyle = "#141627";
    for (let x = 0; x < 16; x++)
      for (let y = 0; y < 4; y++)
        if ((x + y) % 2) p.fillRect(x * 32, y * 32, 32, 32);
  });
  const label = mesh(
    gate,
    quad,
    new T.MeshBasicMaterial({ map: banner, fog: false, side: T.DoubleSide }),
    0,
    6.3,
    0,
  );
  label.scale.set(8, 1.68, 1);
  for (const side of [-1, 1]) {
    mesh(gate, box, strip, side * (half - 1.23), 3.6, 0).scale.set(0.188, 7.2, 0.188);
    mesh(gate, quad, luminous, side * (half - 1.23), 3.7, 0).scale.set(2.66, 12, 1);
    ground(gate, luminous, 3, 13, side * (half - 1.23), 0, 0.12);
  }
  const skids = new T.InstancedMesh(
    quad,
    new T.MeshBasicMaterial({
      color: 0x090916,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    }),
    300,
  );
  const mist = new T.InstancedMesh(
    quad,
    new T.MeshBasicMaterial({
      color: 0xc5e6ff,
      map: lightMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.38,
    }),
    144,
  );
  // High-speed nitro wind/light streaks around the car during boost or top speed
  const streakMat = new T.MeshBasicMaterial({
    color: 0x8ae8ff,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const streaks = new T.InstancedMesh(quad, streakMat, 36);
  skids.frustumCulled = mist.frustumCulled = streaks.frustumCulled = false;
  for (const effect of [skids, mist, streaks]) effect.layers.set(1);
  scene.add(skids, mist, streaks);
  const streakSeeds = Array.from({ length: 36 }, (_, i) => ({
    x: (r() - 0.5) * 18,
    y: 0.6 + r() * 4.5,
    z: r() * 28,
    len: 1.6 + r() * 3.4,
    speed: 38 + r() * 26,
  }));
  const particles = Array.from({ length: 144 }, () => ({
    life: 0,
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dz: 0,
    radius: 1,
  }));
  const temp = new T.Object3D();
  const _p0 = new T.Vector3();
  const _p1 = new T.Vector3();
  const _last0 = new T.Vector3();
  const _last1 = new T.Vector3();
  let head = 0,
    spray = 0,
    lastCar = null,
    lastSliding = false;
  skids.count = 0;
  streaks.count = 0;
  return function animate(w, s, camera, dt) {
    celebrate(w, s, camera);
    gate.visible = w.mode === "race" || w.mode === "grid";
    if (gate.visible) {
      const point = w.nodes[w.cp];
      gate.position.set(point.x, 0, point.z);
      gate.rotation.y = -point.dir;
      label.material.map = w.cp === w.nodes.length - 1 ? finish : banner;
      label.position.y = 6.3 + Math.sin(s.t * 2) * 0.23;
    }
    const c = w.car,
      m = Math.abs(c.v),
      sn = Math.sin(c.yaw),
      cs = Math.cos(c.yaw);
    const sliding = c.slip > 0.156 || c.brake;
    if (lastCar !== c) {
      lastCar = null;
      lastSliding = false;
      skids.count = 0;
      head = 0;
    }
    if (!c.height && m > 5 && (sliding || s.rain > 0.25)) {
      const {track,base}=fleet[s.model];
      _p0.set(c.x - cs * track - sn * (base/2), 0.041, c.z - sn * track + cs * (base/2));
      _p1.set(c.x + cs * track - sn * (base/2), 0.041, c.z + sn * track + cs * (base/2));
      for (let j = 0; j < 2; j++) {
        const pt = j === 0 ? _p0 : _p1;
        const prevPt = j === 0 ? _last0 : _last1;
        if (sliding && lastSliding && lastCar === c) {
          const d = pt.distanceTo(prevPt);
          temp.position.lerpVectors(prevPt, pt, 0.5);
          temp.rotation.set(
            -Math.PI / 2,
            Math.atan2(pt.x - prevPt.x, pt.z - prevPt.z),
            0,
            "YXZ",
          );
          temp.scale.set(0.238, d + 0.051, 1);
          temp.updateMatrix();
          skids.setMatrixAt(head++ % 300, temp.matrix);
          skids.count = Math.min(head, 300);
          skids.instanceMatrix.needsUpdate = true;
        }
        if (sliding || r() < m * 0.018) {
          const p = particles[spray++ % particles.length];
          p.x = pt.x;
          p.y = pt.y;
          p.z = pt.z;
          p.life = 1;
          p.dx = (j === 0 ? -1 : 1) * cs * 1.93 + r() - 0.5;
          p.dz = (j === 0 ? -1 : 1) * sn * 1.93 + r() - 0.5;
          p.radius = sliding ? 2.32 : 1.415;
        }
      }
      _last0.copy(_p0);
      _last1.copy(_p1);
      lastCar = c;
      lastSliding = sliding;
    } else {
      lastCar = c;
      lastSliding = false;
    }
    let count = 0;
    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= dt * 1.62;
      p.x += p.dx * dt;
      p.z += p.dz * dt;
      p.y += dt * (0.72 + r() * 0.31);
      temp.position.set(p.x, p.y, p.z);
      temp.quaternion.copy(camera.quaternion);
      temp.scale.setScalar(p.radius * Math.sin(Math.PI * clamp(p.life, 0, 1)));
      temp.updateMatrix();
      mist.setMatrixAt(count++, temp.matrix);
    }
    mist.count = count;
    mist.instanceMatrix.needsUpdate = true;

    // Animate nitro boost & ultra-high-speed wind streaks
    const bp = c.boostPower || 0;
    const speedFactor = clamp((m - 48) / 36, 0, 1);
    const intensity = Math.max(bp, speedFactor * 0.55);
    streakMat.opacity = intensity * 0.42;
    if (intensity > 0.04) {
      for (let i = 0; i < streakSeeds.length; i++) {
        const st = streakSeeds[i];
        st.z = (st.z + dt * st.speed * (1 + bp * 0.85)) % 28;
        const zOff = st.z - 18;
        const sideOffset = Math.abs(st.x) < 2.4 ? (st.x < 0 ? -2.8 : 2.8) : st.x;
        temp.position.set(
          c.x + cs * sideOffset - sn * zOff,
          st.y,
          c.z + sn * sideOffset + cs * zOff,
        );
        temp.rotation.set(Math.PI / 2, -c.yaw, 0, "YXZ");
        temp.scale.set(0.045, st.len * (0.65 + intensity * 1.2), 1);
        temp.updateMatrix();
        streaks.setMatrixAt(i, temp.matrix);
      }
      streaks.count = streakSeeds.length;
      streaks.instanceMatrix.needsUpdate = true;
    } else {
      streaks.count = 0;
    }
  };
}
