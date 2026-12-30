import * as T from "three";
import { worldFor } from "../../../../shared/world";
import { dist, clamp, angle, random, cars } from "../../../../shared/config";
import { focus } from "../../../../shared/protocol";
import { game, ui } from "../../stores/session";
import { ground, cameraStep } from "../core/view";
import { kit, batch, metal, vehicle, dispose } from "../vehicles/model";
import { shade, glow } from "./hangar";
import { atmosphere } from "./sky";
import { canopy, factory, shadowRig } from "./detail";
import { needles } from "./materials";
import { plume } from "./smoke";
import { ridges, roadside, tracks } from "./valley";
const lootColors = [
  0x68ff82, 0xffcb65, 0xffffff, 0x8aaaff, 0xff6722, 0xff51a0, 0x40ffff,
  0xcc7aff,
];
const pi = Math.PI;
export function arena(q, gl, mapId = "foundry") {
  const root = new T.Group(),
    world = worldFor(mapId),
    { props, height, water, ramps } = world,
    terrain = ground(
      q,
      gl.extensions.has("WEBGL_compressed_texture_s3tc"),
      mapId,
    ),
    rand = random(184),
    v = new T.Object3D(),
    map = new Map(),
    groups = new Map(),
    sky = atmosphere(mapId);
  root.add(terrain, sky);
  let fragments,
    closed = false,
    seen = 0;
  if (q >= 2)
    import("./debris")
      .then((m) => {
        if (!closed) fragments = m.fragments(root);
      })
      .catch(() => {});
  // Instance by mesh and sector to keep frustum culling useful.
  function draw(type, x, y, z, w, h, d, col, id) {
    const key = type + Math.floor(x / 360) + ":" + Math.floor(z / 360);
    if (!groups.has(key)) groups.set(key, { type, items: [] });
    groups.get(key).items.push({ x, y, z, w, h, d, col, id });
  }
  for (const o of props) {
    const { x, z, w, h, d, type } = o,
      y = height(x, z, mapId);
    if (type === "pine") {
      draw("box", x, y + 2, z, 1, 6, 1, 0x483a2a);
      for (let j = 0; j < 4; j++)
        draw(
          "tree",
          x,
          y + h * (0.44 + j * 0.158),
          z,
          h * (0.57 - j * 0.094),
          h * 0.58,
          h * (0.57 - j * 0.094),
          (mapId === "alpine"
            ? [0x203a39, 0x31504a, 0x526a61, 0x9ca9a4]
            : [0x1b352b, 0x294939, 0x3d5c3d, 0x547342])[j],
        );
    } else if (type === "rock")
      draw(
        "stone",
        x,
        y + h * 0.25,
        z,
        w,
        h * 1.33,
        d,
        mapId === "alpine"
          ? rand() > 0.5
            ? 0x8f999a
            : 0xc2c5c1
          : mapId === "blackglass"
            ? rand() > 0.5
              ? 0x3c3838
              : 0x625148
            : rand() > 0.5
              ? 0x8b7462
              : 0xa1967f,
      );
    else if (type === "crate")
      draw("crate", x, y + 0.76, z, w, h, d, 0xb67436, o.id);
    else if (type === "cargo") {
      const color = rand() < 0.5 ? 0xae4631 : 0x356372;
      draw("box", x, y + 1.65, z, w, h, d, color);
      for (let i = -6; i <= 6; i++)
        draw("box", x + i, y + 1.7, z, 0.18, h, d + 0.2, 0x42484a);
    } else {
      const c = rand() < 0.5 ? 0x918981 : 0xc4bca8;
      factory(draw, x, y, z, w, d, h);
      draw("box", x, y + h / 2 - 1, z, w, h + 2, d, c);
      draw("box", x, y + h, z, w + 0.8, 0.66, d + 0.8, 0x3a454b);
      draw("box", x - 2, y + h + 1, z, 5, 2, 6, 0x676660);
      draw("box", x, y + 2, z, w + 0.2, 1.34, d + 0.2, 0x9f4e2b);
      for (let j = 4; j < h - 1; j += 4) {
        draw("box", x, y + j, z, w + 0.1, 1.36, d + 0.1, 0x263136);
      }
      for (const side of [-1, 1]) {
        for (let i = -2; i <= 2; i++)
          draw(
            "box",
            x + (i * w) / 5,
            y + h * 0.5,
            z + (side * d) / 2,
            0.74,
            h,
            0.53,
            c,
          );
        draw("box", x + (side * w) / 2, y + 1.9, z, 0.16, 5.4, 5, 0x363537);
      }
    }
  }
  root.add(ridges(mapId));
  const spin = roadside(root, mapId),
    skid = tracks(root);
  // Highway markers, roadside scrub and clusters of scree.
  for (let n = -960; n <= 960; n += 320)
    for (let j = -995; j < 1000; j += 48) {
      for (const [x, z] of [
        [n + 11, j],
        [j, n - 11],
      ]) {
        const y = height(x, z, mapId);
        draw("box", x, y + 0.43, z, 0.24, 1.21, 0.24, 0x3b4343);
        draw("box", x, y + 1.08, z, 0.28, 0.23, 0.28, 0xff8922);
      }
    }
  const scatter = random(522);
  for (let i = 0; i < q * 900 + 640; i++) {
    const x = scatter() * 1920 - 960,
      z = scatter() * 1920 - 960;
    if (
      Math.abs(x % 320) < 12 ||
      Math.abs(z % 320) < 12 ||
      water(x, z, mapId)
    )
      continue;
    for (let j = 0; j < 3; j++) {
      const a = x + scatter() * 2,
        b = z + scatter() * 2,
        w = 0.3 + scatter();
      draw(
        "stone",
        a,
        height(a, b, mapId),
        b,
        w,
        w * (x < 0 ? 0.96 : 0.53),
        w * 0.8,
        mapId === "alpine"
          ? x < 0
            ? 0x72817e
            : 0xb5b9b2
          : mapId === "blackglass"
            ? x < 0
              ? 0x403f3e
              : 0x79614f
            : x < 0
              ? 0x5c602d
              : 0x866e57,
      );
    }
  }
  const landMat = metal(0xffffff, 0.055, 0.88),
    chunks = [];
  const crateIndex = new Map(),
    leaves = needles(),
    boughs = canopy();
  groups.forEach(({ type, items }) => {
    const g =
      type === "tree"
        ? new T.ConeGeometry(0.5, 1, q < 2 ? 7 : 11, q < 2 ? 1 : 3)
        : type === "pipe"
          ? new T.CylinderGeometry(0.45, 0.5, 1, 12)
          : type === "stone"
            ? new T.DodecahedronGeometry(0.55)
            : new T.BoxGeometry();
    if (type === "tree") {
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const t = 1 + 0.19 * Math.sin(a.getX(i) * 140 + a.getZ(i) * 128);
        a.setXYZ(
          i,
          a.getX(i) * t,
          a.getY(i) + 0.06 * Math.sin(a.getZ(i) * 116),
          a.getZ(i) * t,
        );
      }
      g.computeVertexNormals();
    }
    const m = new T.InstancedMesh(
      g,
      type === "tree" ? leaves : landMat,
      items.length,
    );
    m.userData.kind = type;
    if (type === "tree") m.userData.low = g;
    items.forEach(({ x, y, z, w, h, d, col, id }, i) => {
      v.position.set(x, y, z);
      v.scale.set(w, h, d);
      v.rotation.y = type === "stone" ? rand() * 3 : 0;
      v.updateMatrix();
      m.setMatrixAt(i, v.matrix);
      m.setColorAt(i, new T.Color(col));
      if (id !== undefined) crateIndex.set(id, [m, i]);
    });
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    m.computeBoundingSphere();
    chunks.push(m);
  });
  const zone = new T.Mesh(
    new T.CylinderGeometry(1, 1, 220, 144, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { time: { value: 0 } },
      vertexShader:
        "varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 st;uniform float time;void main(){float a=pow(abs(sin(st.y*220.-time*2.)),45.);float b=pow(abs(sin(st.x*390.+.8*sin(st.y*87.+time))),54.);gl_FragColor=vec4(.14,.55,1.,.24+a*.14+b*.33);}",
    }),
  );
  root.add(zone);
  const wall = new T.Mesh(
    new T.BoxGeometry(2, 12, 220),
    new T.MeshBasicMaterial({
      color: 0x73c6ff,
      transparent: true,
      opacity: 0.44,
    }),
  );
  const rampsGroup = new T.Group(),
    deck = metal(0x393f45),
    orange = metal(0xff7919),
    ramp = kit(rampsGroup, false);
  for (const { x, z } of ramps) {
    const pitch = Math.atan2(
      2.88 + height(x, z - 6, mapId) - height(x, z + 6, mapId),
      12,
    );
    const y = height(x, z, mapId) + 1.32;
    ramp.box(deck, x, y, z, 7.2, 0.24, 12 / Math.cos(pitch), pitch);
    for (const side of [-1, 1]) {
      ramp.box(
        orange,
        x + side * 3.4,
        y + 0.16,
        z,
        0.23,
        0.09,
        12 / Math.cos(pitch),
        pitch,
      );
      for (const d of [-3, 0, 3])
        ramp.box(
          orange,
          x + side * 1.05,
          y + 0.16 - d * Math.tan(pitch),
          z + d,
          2.45,
          0.06,
          0.52,
          pitch,
          -side * 0.45,
        );
    }
  }
  batch(rampsGroup);
  root.add(rampsGroup);
  wall.position.set(45, 5, 0);
  root.add(wall);
  function pool(g, n, transparent = false) {
    const m = new T.InstancedMesh(
      g,
      new T.MeshBasicMaterial({
        transparent,
        opacity: transparent ? 0.32 : 1,
        depthWrite: !transparent,
      }),
      n,
    );
    m.frustumCulled = false;
    root.add(m);
    return m;
  }
  const loot = pool(new T.OctahedronGeometry(1), 360),
    rays = pool(new T.BoxGeometry(), 400, true),
    shots = pool(new T.BoxGeometry(), 520),
    sparks = pool(new T.IcosahedronGeometry(1), 1024),
    smoke = pool(new T.IcosahedronGeometry(1), 380, true);
  function put(m, x, y, z, w, h, d, c, a = 0) {
    if (m.count >= m.instanceMatrix.count) return;
    v.rotation.set(0, a, 0);
    v.position.set(x, y, z);
    v.scale.set(w, h, d);
    v.updateMatrix();
    m.setColorAt(m.count, new T.Color(c));
    m.setMatrixAt(m.count++, v.matrix);
  }
  const lamp = new T.PointLight(0xff7422, 0, 29);
  if (q >= 3) {
    smoke.setColorAt(0, new T.Color(0xffffff));
    smoke.material.dispose();
    smoke.material = plume();
  }
  const head = new T.SpotLight(0xd3e7ff, 0, 85, 0.49, 0.55, 1.5);
  root.add(head, head.target);
  root.add(lamp);
  const convoy = vehicle(3, 3, true, false);
  root.add(convoy);
  const rain = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({
      color: 0xdaeaff,
      size: 0.095,
      transparent: true,
      opacity: 0.55,
    }),
  );
  rain.geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 6000 }, () => rand() * 90 - 45),
      3,
    ),
  );
  root.add(rain);
  const dust = [];
  let shadows;
  const probe =
    q >= 3
      ? new T.WebGLCubeRenderTarget(128, {
          generateMipmaps: true,
          minFilter: T.LinearMipmapLinearFilter,
          type: T.HalfFloatType,
        })
      : null;
  const reflection = probe ? new T.CubeCamera(0.2, 130, probe) : null;
  let probeTime = -10;
  function frame(camera, s, delta, time, sun) {
    const { me, cam, settings, aiming } = ui(),
      p = focus(s, me),
      spectating = p.id !== me;
    const all = [loot, rays, shots, sparks, smoke];
    spin(delta);
    skid(p);
    all.forEach((m) => (m.count = 0));
    const stormy = s.event === 2 || Math.floor(s.tick / 1800) % 4 === 2;
    sky.position.copy(camera.position);
    sky.material.uniforms.day.value =
      s.event === 1 ? 0.09 : 0.68 + 0.32 * Math.cos(s.tick / 810);
    sky.material.uniforms.rain.value = stormy ? 1 : 0;
    sky.material.uniforms.time.value = time;
    for (const m of chunks) {
      const d = m.boundingSphere.distanceToPoint(camera.position);
      m.visible =
        d <
        (m.userData.kind === "building"
          ? 140 + q * 48
          : [340, 440, 615, 715, 880][q]);
      if (m.userData.low)
        m.geometry = d < 80 + q * 24 && q > 0 ? boughs : m.userData.low;
    }
    leaves.userData.clock.value = time;
    terrain.userData.rain.value = Number(stormy);
    if (smoke.material.uniforms) smoke.material.uniforms.clock.value = time;
    head.intensity =
      s.event === 1 || stormy || sky.material.uniforms.day.value < 0.55
        ? 440
        : 0;
    head.position.set(
      p.x + Math.sin(p.yaw) * 2,
      p.y + 1.4,
      p.z - Math.cos(p.yaw) * 2,
    );
    head.target.position.set(
      p.x + Math.sin(p.yaw) * 27,
      p.y - 0.25,
      p.z - Math.cos(p.yaw) * 27,
    );
    rain.visible = stormy;
    rain.position.set(p.x, p.y + 25 - ((time * 26) % 35), p.z);
    terrain.userData.time.value = time;
    zone.scale.set(s.zone.r, 1, s.zone.r);
    zone.material.uniforms.time.value = time;
    wall.visible = s.event === 7;
    for (const id of s.broken) {
      const entry = crateIndex.get(id);
      if (entry) {
        entry[0].setMatrixAt(entry[1], new T.Matrix4().makeScale(0, 0, 0));
        entry[0].instanceMatrix.needsUpdate = true;
        crateIndex.delete(id);
      }
    }
    for (const l of s.loot)
      if (dist(l, p) < 260) {
        const y = height(l.x, l.z, mapId),
          c = lootColors[l.kind];
        put(
          loot,
          l.x,
          y + 1.56 + Math.sin(time * 3 + l.id) * 0.31,
          l.z,
          1,
          1.34,
          1,
          c,
          time,
        );
        put(rays, l.x, y + 2, l.z, 0.31, 4, 0.31, c);
      }
    convoy.visible = s.event === 5;
    if ([5, 6].includes(s.event)) {
      const { x, z } = s.beacon,
        y = height(x, z, mapId);
      put(rays, x, y + 30, z, 2.21, 60, 2.21, 0xffcc52);
      convoy.position.set(x, y, z);
      convoy.rotation.y = pi / 2;
    }
    for (const b of s.shots)
      put(
        shots,
        b.x,
        b.y,
        b.z,
        b.gun ? 0.24 : 0.111,
        0.16,
        3.6,
        [0xffdf64, 0xff701f, 0x75ffff, 0x8d76ff][b.gun],
        Math.atan2(b.vx, b.vz),
      );
    lamp.intensity = 0;
    for (const e of s.fx) {
      const t = (s.tick - e.tick) / 30,
        blast = e.type === "blast";
      if (e.id > seen) {
        seen = e.id;
        if (blast) fragments?.blast(e);
      }
      if (blast) {
        lamp.position.set(e.x, e.y + 3, e.z);
        lamp.intensity = 360 * (1 - t);
      }
      if (!blast && t > 0.3) continue;
      for (let i = 0; i < (blast ? 14 + q * 8 : 4); i++) {
        const r = t * (blast ? 12 : 7),
          size = blast ? 1.57 * (1 - t) : 0.184;
        put(
          sparks,
          e.x + Math.sin(i * 2.4) * r,
          e.y + 1 + t * ((i % 8) + 3) - 4 * t * t,
          e.z + Math.cos(i * 2.4) * r,
          size,
          size,
          size,
          e.type === "power" || e.type === "shield"
            ? 0x44ffff
            : i % 3
              ? 0xff6722
              : 0xffdd81,
        );
      }
    }
    fragments?.frame(delta);
    const k = 1 - Math.exp(-delta * 18);
    for (const a of s.players) {
      const near = Number.isFinite(a.x) && dist(a, p) < (q < 2 ? 180 : 340);
      let obj = map.get(a.id);
      if (!near) {
        if (obj) obj.visible = false;
        continue;
      }
      if (!obj) {
        obj = vehicle(a.car, a.color, a.stripe, a.id === me && q >= 2);
        map.set(a.id, obj);
        root.add(obj);
        obj.position.set(a.x, a.y, a.z);
        obj.add(shade(5.3, 8));
        const bubble = new T.Mesh(
          new T.SphereGeometry(3.7, 20, 12),
          new T.MeshBasicMaterial({
            color: 0x30bfff,
            wireframe: true,
            transparent: true,
            opacity: 0.25,
          }),
        );
        obj.add(bubble);
        obj.userData.bubble = bubble;
        obj.traverse((m) => {
          if (m.isMesh && !m.material.transparent) m.layers.enable(2);
        });
        shadows?.bind(obj);
      }
      obj.visible = !(a === p && cam === 1);
      const data = obj.userData;
      data.bubble.visible = a.shield > 0;
      data.red.color.set(a.pitch > 0.031 ? 0xffe046 : 0xff2609);
      data.body.rotation.z += (-(a.roll || 0) - data.body.rotation.z) * k;
      data.body.position.y += ((a.heave || 0) - data.body.position.y) * k;
      data.wheels.forEach((m) => {
        m.rotation.order = "YXZ";
        const front = m.position.z > 0,
          side = m.position.x < 0 ? 1 : 0;
        m.rotation.y = front && a.car !== 4 ? -(a.steer || 0) * 0.39 : 0;
        m.rotation.x +=
          ((a.spin || 0) * delta * (a.drift && !front ? 0.1 : 1)) / data.r;
        const stroke = a.travel?.[(front ? 0 : 2) + side] ?? 0;
        const travel = a.airborne
          ? -0.16
          : stroke +
            (a.heave || 0) -
            (a.roll || 0) * m.position.x -
            (a.pitch || 0) * m.position.z;
        m.position.y +=
          (data.r + clamp(travel, -0.18, 0.19) - m.position.y) * k;
      });
      if (!a.hp) {
        if (!data.wreck) {
          data.wreck = time;
          obj.position.set(a.x, a.y - 0.25, a.z);
          data.paint.color.set(0x212021);
          data.red.color.set(0x240805);
          data.led.emissive.set(0);
          data.body.rotation.z = 0.21;
        }
        const age = time - data.wreck;
        data.body.rotation.z = 0.21;
        data.turret.rotation.z = Math.min(age * 5, 1.12);
        data.turret.position.y = Math.max(0.72, 1.4 + 4 * age - 6 * age * age);
        if (dist(a, p) < 110 && age < 19) {
          for (let i = 0; i < 6; i++) {
            const f = (time * 0.51 + i / 6) % 1;
            put(
              smoke,
              a.x + f * 1.8,
              a.y + 1 + f * 6,
              a.z + Math.sin(f * 9) * 0.36,
              1 + f,
              1.5,
              1 + f,
              0x272829,
            );
          }
          if (age < 9)
            put(
              sparks,
              a.x,
              a.y + 1.4,
              a.z,
              1.08,
              1 + Math.sin(time * 19) * 0.47,
              0.84,
              0xff7922,
            );
        }
        continue;
      }
      obj.position.lerp(v.position.set(a.x, a.y + 0.063, a.z), k);
      const slopeX =
          (height(a.x + 1, a.z, mapId) - height(a.x - 1, a.z, mapId)) * 0.5,
        slopeZ =
          (height(a.x, a.z + 1, mapId) -
            height(a.x, a.z - 1, mapId)) *
          0.5;
      obj.rotation.order = "YXZ";
      obj.rotation.y += angle(pi - a.yaw - obj.rotation.y) * k;
      obj.rotation.x = slopeZ * Math.cos(a.yaw) - slopeX * Math.sin(a.yaw);
      obj.rotation.z = -slopeX * Math.cos(a.yaw) - slopeZ * Math.sin(a.yaw);
      data.body.rotation.x += ((a.pitch || 0) - data.body.rotation.x) * k;
      data.turret.rotation.y +=
        angle(a.yaw - a.aim - data.turret.rotation.y) * k;
      data.turret.rotation.x = Math.min(0.111, a.fire * 0.62);
      if (a.hp < cars[a.car].hp * 0.32)
        data.paint.color.lerp(new T.Color(0x372d26), 0.024);
      if (
        dist(a, p) < 110 &&
        dust.length < 320 &&
        (Math.abs(a.speed) > 10 || a.hp < 45) &&
        rand() < 0.26 + q * 0.14
      )
        dust.push({
          x: a.x - Math.sin(a.yaw) * 2,
          z: a.z + Math.cos(a.yaw) * 2,
          y: a.y + 0.25,
          born: time,
          c:
            a.hp < 45
              ? 0x241d18
              : water(a.x, a.z, mapId)
                ? 0xc2f1ff
                : mapId === "alpine"
                  ? 0xd4dde0
                  : mapId === "blackglass"
                    ? 0x554843
                    : 0xdbc3a1,
        });
    }
    while (dust.length && time - dust[0].born > 1) dust.shift();
    for (const d of dust) {
      const t = time - d.born;
      put(smoke, d.x, d.y + t * 1.5, d.z, 0.34 + t, 0.26 + t, 0.6 + t, d.c);
    }
    all.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
    cameraStep(
      camera,
      p,
      cam,
      settings,
      aiming,
      delta,
      spectating ? time * 0.24 : null,
    );
    camera.updateMatrixWorld();
    const projection = {};
    for (const a of s.players) {
      if (
        a === p ||
        !a.hp ||
        !Number.isFinite(a.x) ||
        dist(a, p) > (s.event === 1 ? 45 : 140)
      )
        continue;
      const pt = v.position.set(a.x, a.y + 1.5, a.z).project(camera);
      projection[a.id] = {
        x: pt.x,
        y: -pt.y,
        visible:
          pt.z >= -1 && pt.z < 1 && Math.abs(pt.x) < 1 && Math.abs(pt.y) < 1,
      };
    }
    game.projection = projection;
    if (
      settings.shake &&
      (p.hit > 0 ||
        (lamp.intensity > 0 && lamp.position.distanceTo(camera.position) < 25))
    )
      camera.position.y += (rand() - 0.5) * 0.26;
    sun.position.set(p.x + 48, 76, p.z + 35);
    sun.target.position.set(p.x, p.y, p.z);
    sun.target.updateMatrixWorld();
    const scene = root.parent;
    if (q >= 3 && scene) {
      if (!shadows) {
        sun.visible = false;
        shadows = shadowRig(scene, camera, q);
        shadows.bind(root);
      }
      shadows.update(
        2.75 * sky.material.uniforms.day.value,
        gl.shadowMap.enabled,
      );
      const hero = map.get(p.id);
      if (
        hero &&
        time - probeTime > 0.8 &&
        gl.shadowMap.enabled &&
        gl.extensions.has("EXT_color_buffer_float")
      ) {
        probeTime = time;
        const visible = hero.visible,
          shadow = gl.shadowMap.autoUpdate;
        hero.visible = false;
        gl.shadowMap.autoUpdate = false;
        reflection.position.copy(hero.position);
        reflection.position.y += 1.8;
        reflection.update(gl, scene);
        gl.shadowMap.autoUpdate = shadow;
        hero.visible = visible;
        for (const mat of [hero.userData.paint, hero.userData.glass])
          if (!mat.envMap) {
            mat.envMap = probe.texture;
            mat.needsUpdate = true;
          }
      }
    } else sun.visible = true;
  }
  return {
    root,
    frame,
    dispose() {
      closed = true;
      shadows?.dispose();
      probe?.dispose();
      boughs.dispose();
      for (const m of chunks) m.userData.low?.dispose();
      fragments?.dispose();
      dispose(root);
    },
  };
}
