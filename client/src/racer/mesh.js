import { cockpit, openCabin } from "./cockpit";
import { coachwork, alloyWheel } from "./coachwork";
import * as T from "three/webgpu";
import { paint, halo } from "./art";
export const box = new T.BoxGeometry(),
  quad = new T.PlaneGeometry(),
  rod = new T.CylinderGeometry(1, 1, 1, 7);
export const basic = new T.MeshBasicMaterial();
export const lightMap = halo();
export const flare = new T.MeshBasicMaterial({
  map: lightMap,
  blending: T.AdditiveBlending,
  transparent: true,
  depthWrite: false,
  fog: false,
});
export const shadow = new T.MeshBasicMaterial({
  map: lightMap,
  color: 0x000006,
  transparent: true,
  depthWrite: false,
  opacity: 0.97,
});
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(g, m);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
export function group(parent) {
  const g = new T.Group();
  parent.add(g);
  return g;
}
export function ground(parent, m, w, d, x = 0, z = 0, y = 0.018) {
  const o = mesh(parent, quad, m, x, y, z);
  o.rotation.x = -Math.PI / 2;
  o.scale.set(w, d, 1);
  return o;
}
const tmp = new T.Object3D(),
  A = new T.Vector3(),
  B = new T.Vector3(),
  up = new T.Vector3(0, 1, 0),
  _cullDir = new T.Vector3();
export class Batch {
  constructor() {
    this.rows = new Map();
  }
  add(g, m, color, x, y, z, w = 1, h = 1, d = 1, a = 0, b = 0, c = 0) {
    tmp.position.set(x, y, z);
    if (a?.isQuaternion) tmp.quaternion.copy(a);
    else tmp.rotation.set(b, a, c, "YXZ");
    tmp.scale.set(w, h, d);
    tmp.updateMatrix();
    const k = g.id + "-" + m.id;
    if (!this.rows.has(k)) this.rows.set(k, { g, m, list: [] });
    this.rows.get(k).list.push([tmp.matrix.clone(), new T.Color(color)]);
  }
  cube(col, ...args) {
    this.add(box, basic, col, ...args);
  }
  beam(col, p, q, r) {
    A.set(...p);
    B.set(...q);
    const len = A.distanceTo(B);
    const rot = new T.Quaternion().setFromUnitVectors(up, B.sub(A).normalize());
    this.add(
      rod,
      basic,
      col,
      (p[0] + q[0]) / 2,
      (p[1] + q[1]) / 2,
      (p[2] + q[2]) / 2,
      r,
      len,
      r,
      rot,
    );
  }
  finish(parent, street = false) {
    const target = group(parent);
    target.userData.street = street;
    for (const { g, m, list } of this.rows.values()) {
      const o = new T.InstancedMesh(g, m, list.length);
      list.forEach(([matrix, color], i) => {
        o.setMatrixAt(i, matrix);
        o.setColorAt(i, color);
      });
      // Even small signal batches must disappear with their supporting poles.
      if (street || list.length > 15) {
        o.userData.batch = [
          o.instanceMatrix.array.slice(),
          o.instanceColor.array.slice(),
        ];
        o.frustumCulled = false;
      }
      target.add(o);
    }
    this.rows.clear();
    return target;
  }
}
// Compact visible instances. The horizontal field is shared by the reflected view.
export function cullBatches(scene, camera, economical) {
  const horizon = economical ? 172 : 218;
  const detailRange = economical ? 82 : 113;
  camera.getWorldDirection(_cullDir);
  _cullDir.y = 0;
  _cullDir.normalize();
  const dir = _cullDir;
  const half =
    Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.105;
  const sn = Math.sin(half),
    cs = Math.cos(half);
  scene.traverseVisible((o) => {
    const source = o.userData.batch;
    if (!source) return;
    const [transforms, colors] = source,
      mat = o.instanceMatrix,
      col = o.instanceColor;
    const { x: sx, z: sz } = o.parent.scale;
    const ox = o.parent.position.x - camera.position.x,
      oz = o.parent.position.z - camera.position.z;
    const radius =
      o.geometry === quad || o.geometry === box
        ? 1
        : o.geometry === rod
          ? 1.5
          : o.geometry.userData.cullScale ?? 8;
    const detail = o.parent.userData.street;
    const rear = !!camera.userData.rear;
    const prev = o.userData.previous;
    if (
      prev &&
      prev.rear===rear && prev.horizon === horizon &&
      Math.abs(prev.ox - ox) + Math.abs(prev.oz - oz) < 0.63 &&
      Math.abs(prev.yaw - dir.x) + Math.abs(prev.z - dir.z) < 0.023 &&
      Math.abs(prev.half - half) < 0.024
    )
      return;
    o.userData.previous = { rear, ox, oz, yaw: dir.x, z: dir.z, half, horizon };
    let n = 0;
    const end =
      o.userData.used == null ? transforms.length : 16 * o.userData.used;
    for (let i = 0, k = 0; i < end; i += 16, k += 3) {
      const x = transforms[i + 12] * sx + ox,
        z = transforms[i + 14] * sz + oz;
      const r =
        radius === 8
          ? 8
          : Math.max(
              Math.abs(transforms[i]),
              Math.abs(transforms[i + 2]),
              Math.abs(transforms[i + 4]),
              Math.abs(transforms[i + 6]),
              Math.abs(transforms[i + 8]),
              Math.abs(transforms[i + 10]),
            ) * radius;
      if (
        x * x + z * z > (horizon + r) ** 2 ||
        (!(rear && x*x+z*z < (76+r)**2) && Math.abs(x * dir.z - z * dir.x) * cs >
          (x * dir.x + z * dir.z) * sn + r + 1.2)
      )
        continue;
      if (detail) {
        if (x * x + z * z > detailRange * detailRange) continue;
        if (x * x + z * z > 28 * 28) {
          const mx = camera.position.x + x * 0.51,
            mz = camera.position.z + z * 0.51;
          if (
            Math.abs(mx - 112 * Math.round(mx / 112)) > 22 &&
            Math.abs(mz - 112 * Math.round(mz / 112)) > 22
          )
            continue;
        }
      }
      for (let j = 0; j < 16; j++) mat.array[n * 16 + j] = transforms[i + j];
      for (let j = 0; j < 3; j++) col.array[n * 3 + j] = colors[k + j];
      n++;
    }
    o.count = n;
    if (n) {
      mat.clearUpdateRanges();
      col.clearUpdateRanges();
      mat.addUpdateRange(0, n * 16);
      col.addUpdateRange(0, n * 3);
      mat.needsUpdate = true;
      col.needsUpdate = true;
    }
  });
}
export async function library() {
  const response = await fetch("/racer/city.pack");
  if (!response.ok) throw Error("Could not load Blender meshes");
  const buf = await new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true);
  const [palette, models] = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buf, 4, n)),
  );
  const lib = {};
  for (const [name, parts] of Object.entries(models)) {
    const size = Object.values(parts).reduce(
      (sum, [, count]) => sum + count * 3,
      0,
    );
    const positions = new Float32Array(size),
      normals = new Float32Array(size),
      colors = new Float32Array(size),
      byPart = {};
    let cursor = 0;
    for (const [key, [offset, count]] of Object.entries(parts)) {
      const start = cursor / 3;
      const c = new T.Color("#" + palette[key]);
      const glowing = ["red", "teal", "gold", "bill", "ice", "bone"].includes(
        key,
      );
      if (glowing) c.multiplyScalar(key === "ice" ? 4.2 : 2);
      const pos = new Float32Array(buf, n + 4 + offset, count * 4),
        normal = new Int8Array(buf, n + 4 + offset, count * 16);
      for (let i = 0; i < count; i++) {
        for (let j = 0; j < 3; j++) {
          positions[cursor + j] = pos[i * 4 + j];
          normals[cursor + j] = normal[i * 16 + 12 + j] / 127;
        }
        c.toArray(colors, cursor);
        cursor += 3;
      }
      byPart[key] = [start, count];
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new T.BufferAttribute(normals, 3));
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    geometry.userData.parts = byPart;
    lib[name] = geometry;
  }
  return lib;
}
// Extract a clean sub-geometry containing only selected material parts (zero tint bleed!).
export function subGeometry(source, keys, whiteColor = false) {
  const parts = source.userData.parts || {};
  const srcPos = source.attributes.position.array;
  const srcNrm = source.attributes.normal.array;
  const srcCol = source.attributes.color.array;
  let total = 0;
  for (const k of keys) {
    if (parts[k]) total += parts[k][1];
  }
  if (!total) return null;
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let out = 0;
  for (const k of keys) {
    const range = parts[k];
    if (!range) continue;
    const [start, count] = range;
    const s3 = start * 3;
    const c3 = count * 3;
    pos.set(srcPos.subarray(s3, s3 + c3), out);
    nrm.set(srcNrm.subarray(s3, s3 + c3), out);
    if (whiteColor) col.fill(1, out, out + c3);
    else col.set(srcCol.subarray(s3, s3 + c3), out);
    out += c3;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.setAttribute("normal", new T.BufferAttribute(nrm, 3));
  g.setAttribute("color", new T.BufferAttribute(col, 3));
  return g;
}
const finishes = {
  body: [0.64, 0.16],
  glass: [0.9, 0.055],
  silver: [0.84, 0.16],
  trim: [0.68, 0.28],
  carbon: [0.4, 0.34],
  black: [0.22, 0.44],
  rim: [0.76, 0.19],
  tire: [0.04, 0.86],
  copper: [0.86, 0.22],
};
export function car(parent, lib, spec, paintColor) {
  const model = spec.id,
    L = spec.length / 2;
  const root = group(parent),
    shell = group(root);
  const concept = model === "aurora";
  const geometry = concept ? lib.aurora.clone() : coachwork(spec),
    materials = [];
  if(concept)openCabin(geometry);
  let paintMat, brakeMat,glass;
  for (const [key, [first, count]] of Object.entries(geometry.userData.parts)) {
    const [metalness, roughness] = finishes[key] || [0.2, 0.4];
    const color = new T.Color().fromBufferAttribute(
      geometry.attributes.color,
      first,
    );
    const mat =
      key === "body"
        ? new T.MeshPhysicalMaterial({
            color: paintColor,
            metalness,
            roughness,
            clearcoat: 1,
            clearcoatRoughness: 0.06,
            envMapIntensity: 1.75,
          })
        : key === "glass"
          ? new T.MeshPhysicalMaterial({
              color: 0x0b1524,
              metalness: 0.92,
              roughness: 0.05,
              clearcoat: 1,
              clearcoatRoughness: 0.04,
              transparent:true,depthWrite:false,opacity:.30,envMapIntensity:1.18,
            })
          : key === "red" || key === "ice" || key === "gold"
            ? new T.MeshBasicMaterial({ color })
            : new T.MeshStandardMaterial({
                color,
                metalness,
                roughness,
                envMapIntensity:
                  key === "silver" || key === "copper" ? 1.45 : 1.0,
              });
    if (key === "body") paintMat = mat;
    if(key==="glass")glass=mat;
    if (key === "red") brakeMat = mat;
    geometry.addGroup(first, count, materials.length);
    materials.push(mat);
  }
  mesh(shell, geometry, materials);
  const cabin=concept?cockpit(shell):null;
  const wheels = [];
  const wheelGeo = concept ? lib.turbine : alloyWheel(spec);
  const tireMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.33,
  });
  for (const side of [-1, 1])
    for (const z of concept ? [-1.39, 1.45] : [-spec.base / 2, spec.base / 2]) {
      const wheel = mesh(
        root,
        wheelGeo,
        tireMat,
        side * (concept ? (z > 0 ? 0.967 : 0.941) : spec.track),
        0.367,
        z,
      );
      if (concept) wheel.scale.x = side;
      else
        wheel.scale.set(
          (side * spec.radius) / 0.443,
          spec.radius / 0.364,
          spec.radius / 0.364,
        );
      wheel.layers.set(1);
      wheels.push(wheel);
    }
  const plate = paint(320, 128, (p, w, h) => {
    if (concept) {
      p.fillStyle = "#0b0f18";
      p.fillRect(0, 0, w, h);
      p.fillStyle = "#eee9dc";
      p.textAlign = "center";
      p.font = "bold 52px Arial";
      p.fillText("A U R O R A", 160, 83, 280);
      return;
    }
    p.fillStyle = "#fdebd1";
    p.fillRect(0, 0, w, h);
    p.fillStyle = "#102023";
    p.textAlign = "center";
    p.font = 'bold 33px "Yu Gothic", sans-serif';
    p.fillText("品川  ３３０", 160, 36);
    p.font = "bold 91px Arial";
    const number = model.includes("86")
      ? "86-04"
      : Math.round(spec.base * 1373).toString();
    p.fillText(
      number.length === 4 ? number.slice(0, 2) + "-" + number.slice(2) : number,
      168,
      116,
    );
    p.font = 'bold 37px "Yu Gothic", sans-serif';
    p.fillText("な", 24, 96);
  });
  mesh(
    shell,
    quad,
    new T.MeshBasicMaterial({ map: plate }),
    0,
    concept ? 0.417 : 0.499,
    concept ? 2.481 : L + 0.059,
  ).scale.set(0.484, concept ? 0.145 : 0.192, 1);
  const occlusion = paint(128, 256, (p) => {
    p.fillStyle = "#01020b";
    p.filter = "blur(7px)";
    p.fillRect(19, 24, 90, 208);
    p.fillRect(26, 48, 76, 154);
  });
  const shade = new T.MeshBasicMaterial({
    map: occlusion,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  });
  ground(root, shade, spec.width * 1.5, spec.length * 1.23);
  const glow = new T.MeshBasicMaterial({
    color: 0xff1029,
    map: lightMap,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  for (const s of [-1, 1]) {
    mesh(
      shell,
      quad,
      glow,
      s * 0.61,
      concept ? 0.746 : spec.deck - 0.183,
      concept ? 2.53 : L + 0.077,
    ).scale.set(1.91, 0.79, 1);
    ground(root, glow, 1.3, 3.9, s * 0.62, L, 0.03);
    const lamp = ground(
      root,
      flare.clone(),
      5.2,
      16.5,
      s * 0.73,
      -L - 3.15,
      0.036,
    );
    lamp.material.color.set(0xc9f3ff);
    lamp.material.opacity = 0.5;
  }
  // Each plume originates at the corresponding tailpipe.
  const flameGeo = new T.ConeGeometry(
    concept ? 0.066 : 0.057,
    0.88,
    12,
    1,
    true,
  );
  const plume = paint(16, 128, (p) => {
    const fade = p.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, "#306aff00");
    fade.addColorStop(0.5, "#56dfff8c");
    fade.addColorStop(1, "#ffffff");
    p.fillStyle = fade;
    p.fillRect(0, 0, 16, 128);
  });
  plume.wrapT = T.ClampToEdgeWrapping;
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.44);
  const outerFlameMat = new T.MeshBasicMaterial({
    map: plume,
    color: 0x1aa8ff,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const coreFlameMat = new T.MeshBasicMaterial({
    map: plume,
    color: 0xe6fbff,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const nitroGroundMat = flare.clone();
  nitroGroundMat.color.set(0x28c8ff);
  nitroGroundMat.opacity = 0;
  const flames = [];
  const exZ = concept ? 2.467 : L + 0.09;
  const exY = concept ? 0.371 : 0.273;
  for (const exX of spec.pipe) {
    const outletZ = concept
      ? exZ
      : exZ -
        (spec.round ? 0.256 : spec.boxy ? 0.131 : 0.192) *
          (exX / (spec.width / 2)) ** 4;
    const outer = mesh(shell, flameGeo, outerFlameMat, exX, exY, outletZ);
    const core = mesh(shell, flameGeo, coreFlameMat, exX, exY, outletZ);
    core.scale.set(0.55, 0.55, 0.62);
    flames.push({ outer, core });
  }
  const nitroGlow = ground(root, nitroGroundMat, 3.6, 7.2, 0, exZ + 1.4, 0.04);
  return {
    root,
    paintMat,
    cabin,
    update(c, flash = 0,inside=false,dt=0,t=0) {
      if(glass)glass.visible=!inside;
      cabin?.update(c,inside,dt,t);
      root.position.set(c.x, 0, c.z);
      root.rotation.y = -c.yaw;
      shell.rotation.set(c.pitch, 0, c.roll);
      shell.position.y = c.heave;
      wheels.forEach((wheel, i) => {
        wheel.position.y = spec.radius + c.wheels[i].ground;
        wheel.rotation.set(
          -c.travel / spec.radius,
          wheel.position.z < 0 ? -c.steer : 0,
          0,
          "YXZ",
        );
      });
      glow.opacity = c.brake ? 1.8 : concept ? 0.72 : 0.58;
      brakeMat.color.set(c.brake ? 0xff8777 : 0xff2836).multiplyScalar(2.65);
      const bp = c.boostPower || 0;
      const flicker = 0.88 + Math.sin(performance.now() * 0.057) * 0.12;
      const fire = Math.max(bp, flash);
      const hot = flash > 0.12;
      outerFlameMat.color.setHex(hot ? 0xff6015 : 0x1aa8ff);
      coreFlameMat.color.setHex(hot ? 0xffe7a5 : 0xe6fbff);
      nitroGroundMat.color.setHex(hot ? 0xff6220 : 0x28c8ff);
      outerFlameMat.opacity = fire * 0.88;
      coreFlameMat.opacity = fire * 0.95;
      nitroGroundMat.opacity = fire * 0.52;
      nitroGlow.visible = fire > 0.02;
      for (const { outer, core } of flames) {
        outer.visible = core.visible = fire > 0.02;
        if (fire > 0.02) {
          const len = (0.4 + bp * 1.35 + flash * 0.48) * flicker;
          const rad = 0.7 + bp * 0.45 + flash * 0.6;
          outer.scale.set(rad, rad, len);
          core.scale.set(rad * 0.56, rad * 0.56, len * 0.68);
        }
      }
    },
  };
}
