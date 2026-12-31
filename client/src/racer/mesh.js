import { sculpt } from "./driver";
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
// Fittings follow the loft stations in tools/aurora.py. Join them into a
// single draw so the door hardware and exhaust rims pitch with the body.
// Pack removable triangles last in each non-indexed draw group. Switching
// the roof then only changes draw counts, keeping paint and reflections shared.
function roofPanel(geometry, key, group) {
  const p = geometry.attributes.position;
  const end = group.start + group.count;
  let tail = end;
  for (let i = end - 3; i >= group.start; i -= 3) {
    const z = (p.getZ(i) + p.getZ(i+1) + p.getZ(i+2)) / 3;
    const removable = key === "glass"
      ? z > -.285 && z < .623
      : z > -.325 && z < .738 && p.getY(i) > .97 && Math.abs(p.getX(i)) < .71;
    if (!removable) continue;
    tail -= 3;
    for (const attr of Object.values(geometry.attributes)) {
      for (let j = 0; j < 3; j++) {
        const a = i+j, b = tail+j;
        const x = attr.getX(a), y = attr.getY(a), z = attr.getZ(a);
        attr.copyAt(a, attr, b);
        attr.setXYZ(b, x, y, z);
      }
    }
  }
  return open => { group.count = (open ? tail : end) - group.start; };
}

// Closed, tapered aero sections. Each station describes the centre and
// half extents of the blade along its local longitudinal axis.
function aeroBlade(stations) {
  const vertices=[], faces=[];
  const profile=[[-1,0],[-.86,.68],[-.4,1],[.58,.56],[1,.12],[.97,-.28],[.2,-.74],[-.78,-.68]];
  const n=profile.length;
  for(const [x,y,z,w,h] of stations){
    const k=vertices.length/3;
    for(const [u,v] of profile)vertices.push(x+w*u,y+h*v,z);
    if(k) for(let i=0;i<n;i++){
      const a=k+i,b=k+(i+1)%n;
      faces.push(a-n,a,b,b,b-n,a-n);
    }
  }
  const last=vertices.length/3-n;
  for(let i=1;i<n-1;i++)faces.push(0,i,i+1,last,last+i+1,last+i);
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(vertices.length/3*2),2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

function fittings(shell, paintMat) {
  const painted=sculpt();
  const carbon=0x101521;
  const part = sculpt();
  const steel = 0x9cabb3,
    black = 0x121622,
    bronze = 0xc18854;
  // Cambered foil, swept tips and a thin trailing lip.
  const span=[-1.16,-1.08,-.82,-.42,0,.42,.82,1.08,1.16];
  part.add(carbon,aeroBlade(span.map(x=>[-2.09-.09*x*x,1.217+.032*x*x,x,.176-.028*x*x,.03])),0,0,0,0,Math.PI/2);
  for(let i=1;i<span.length;i++){
    const lip=x=>[x,1.235+.032*x*x,2.266+.062*x*x];
    part.link(0x465064,lip(span[i-1]),lip(span[i]),.009);
  }
  const ring = new T.TorusGeometry(0.087, 0.006, 6, 36);
  for (const side of [-1, 1]) {
    const seam = (points, radius, color) => {
      const path = new T.CatmullRomCurve3(
        points.map(([x, y, z]) => new T.Vector3(x * side, y, z)),
      );
      part.add(color, new T.TubeGeometry(path, 24, radius, 5));
    };
    const blade=(target,color,rows)=>target.add(color,aeroBlade(rows.map(([z,x,y,w,h])=>[side*x,y,z,w,h])));
    blade(part,carbon,[[1.84,.48,.88,.041,.038],[1.95,.48,1.01,.035,.148],[2.055,.48,1.144,.026,.091],[2.14,.48,1.206,.022,.02]]);
    blade(part,carbon,[[1.961,1.155,1.22,.009,.026],[2.075,1.155,1.23,.013,.086],[2.312,1.155,1.235,.013,.127],[2.365,1.155,1.27,.008,.061]]);
    blade(painted,0xffffff,[[1.994,1.168,1.22,.006,.007],[2.115,1.168,1.255,.009,.032],[2.314,1.168,1.295,.009,.045],[2.36,1.168,1.318,.005,.009]]);
    // Long fender creases, recessed cooling channels and floating door blades.
    blade(painted,0xffffff,[[-2.36,.78,.47,.018,.012],[-2.12,.854,.648,.056,.033],[-1.92,.91,.78,.074,.037],[-1.58,.943,.906,.096,.048],[-1.34,.95,.919,.084,.038],[-1.08,.94,.852,.035,.014]]);
    blade(part,carbon,[[-2.32,.20,.47,.012,.008],[-2.07,.268,.537,.085,.011],[-1.76,.315,.63,.123,.014],[-1.54,.339,.676,.097,.012],[-1.46,.35,.683,.018,.008]]);
    blade(painted,0xffffff,[[-.84,1.013,.427,.015,.017],[-.56,1.004,.49,.034,.038],[.05,.987,.564,.044,.049],[.45,1.051,.623,.076,.07],[.732,1.092,.724,.058,.06],[.99,1.087,.816,.016,.018]]);
    blade(part,carbon,[[-.91,1.013,.153,.043,.016],[-.58,1.053,.119,.054,.022],[.27,1.07,.115,.069,.028],[.753,1.115,.18,.044,.069],[.91,1.123,.327,.018,.021]]);
    for(let j=0;j<2;j++)blade(part,carbon,[[-2.464,.87,.165+j*.088,.028,.009],[-2.32,1.001,.212+j*.099,.074,.017],[-2.14,1.076,.287+j*.114,.043,.014],[-2.055,1.069,.345+j*.119,.015,.006]]);
    // Polished windshield and rear hoop follow the canopy cross sections.
    for (const [z,r,y,h] of [[-.285,.814,.67,.493],[.623,.773,.711,.422]]) {
      const arc = Array.from({length:13}, (_,i)=>{
        const a=i*Math.PI/24;
        return [r*Math.cos(a),y+h*Math.sin(a)**.69,z];
      });
      seam(arc,.022,black);
      seam(arc.map(([x,y,z])=>[x*1.012,y+.014,z]),.009,0xd7c5a8);
    }
    seam([[.79,.71,-.58],[.83,.704,-.07],[.827,.723,.29],[.78,.738,.62]],.009,0xe1c695);
    // Window gasket, quarter light and flush door release.
    seam(
      [
        [0.56, 0.66, -1.37],
        [0.74, 0.711, -0.94],
        [0.793, 0.689, -0.588],
        [0.823, 0.684, -0.065],
        [0.819, 0.705, 0.293],
        [0.779, 0.717, 0.623],
        [0.718, 0.761, 0.954],
      ],
      0.012,
      black,
    );

    part.pad(
      black,
      side * 0.983,
      0.582,
      0.38,
      0.018,
      0.039,
      0.192,
      0.008,
      0,
      side * 0.101,
    );
    part.pad(
      steel,
      side * 0.994,
      0.587,
      0.379,
      0.008,
      0.016,
      0.144,
      0.004,
      0,
      side * 0.101,
    );
    // Front louvers, rear mesh ribs, reflectors and heat-tinted exhaust lips.
    for (let i = 0; i < 3; i++)
      part.pad(
        0x323744,
        side * 0.33,
        0.159 + i * 0.038,
        -2.566,
        0.46,
        0.009,
        0.018,
        0,
        0,
        -side * 0.02,
      );
    part.add(steel, ring.clone(), side * 0.778, 0.371, 2.457);
    part.add(
      bronze,
      new T.TorusGeometry(0.059, 0.004, 5, 32),
      side * 0.778,
      0.371,
      2.467,
    );
    for (let j = 0; j < 5; j++)
      part.pad(
        0x282d38,
        side * 0.51,
        0.386 + j * 0.042,
        2.437,
        0.433,
        0.008,
        0.012,
        0,
        0,
        side * 0.025,
      );
    part.pad(
      0x9e111f,
      side * 0.873,
      0.542,
      2.421,
      0.165,
      0.021,
      0.015,
      0.005,
      0,
      side * 0.22,
      side * 0.095,
    );
    part.pad(
      0xffa95c,
      side * 1.083,
      0.551,
      -1.93,
      0.013,
      0.022,
      0.107,
      0.005,
      0,
      side * 0.16,
    );
  }
  mesh(shell,painted.finish(),paintMat);
  part.pad(steel, 0, 0.416, 2.481, 0.494, 0.151, 0.009, 0.004);
  mesh(
    shell,
    part.finish(),
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.57,
      roughness: 0.28,
    }),
  );
}

function tireWall() {
  const map = paint(512, 512, (p) => {
    p.translate(256, 256);
    p.fillStyle = "#1a1c21";
    p.fillRect(-256, -256, 512, 512);
    for (const [r, c] of [
      [237, "#37393e"],
      [231, "#12141a"],
      [214, "#34373b"],
      [209, "#0c0d11"],
    ]) {
      p.strokeStyle = c;
      p.lineWidth = 2;
      p.beginPath();
      p.arc(0, 0, r, 0, 2 * Math.PI);
      p.stroke();
    }
    for (let i = 0; i < 96; i++) {
      p.rotate(Math.PI / 48);
      p.fillStyle = "#0d0e14";
      p.fillRect(-2, -256, 4, 14);
    }
    p.textAlign = "center";
    p.fillStyle = "#87898d";
    p.font = "bold 15px Arial";
    for (const label of ["A P E X", "3 2 5 / 2 5", "A P E X", "Z R   2 2"]) {
      p.save();
      for (let i = 0; i < label.length; i++) {
        p.save();
        p.rotate((i - (label.length - 1) / 2) * 0.041);
        p.fillText(label[i], 0, -217);
        p.restore();
      }
      p.restore();
      p.rotate(Math.PI / 2);
    }
  });
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.83,
    side: T.DoubleSide,
  });
}

export function car(parent, lib, spec, paintColor) {
  const model = spec.id,
    L = spec.length / 2;
  const root = group(parent),
    airborne = group(root),
    shell = group(airborne);
  const concept = model === "aurora";
  const geometry = concept ? lib.aurora.clone() : coachwork(spec),
    materials = [];
  if (concept) openCabin(geometry);
  const panels = [];
  let paintMat, brakeMat, glass;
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
            metalness: concept ? 0.46 : metalness,
            roughness: concept ? 0.24 : roughness,
            clearcoat: 1,
            clearcoatRoughness: concept ? 0.095 : 0.06,
            envMapIntensity: concept ? 1.32 : 1.75,
          })
        : key === "glass"
          ? new T.MeshPhysicalMaterial({
              color: 0x0b1524,
              metalness: 0.92,
              roughness: 0.05,
              clearcoat: 1,
              clearcoatRoughness: 0.04,
              transparent: true,
              depthWrite: false,
              opacity: 0.64,
              envMapIntensity: 1.24,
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
    if (key === "body") {
      paintMat = mat;
      if (concept) mat.userData.surface = 9;
    }
    if (key === "glass") glass = mat;
    if (key === "red") brakeMat = mat;
    geometry.addGroup(first, count, materials.length);
    if (concept && (key === "glass" || key === "body"))
      panels.push(roofPanel(geometry, key, geometry.groups.at(-1)));
    materials.push(mat);
  }
  mesh(shell, geometry, materials);
  const cabin = concept ? cockpit(shell) : null;
  if (concept) fittings(shell, paintMat);
  const sidewall = concept ? tireWall() : null;
  const sidewallRing = concept ? new T.RingGeometry(0.32, 0.362, 64) : null;
  const wheels = [];
  let wheelGeo = lib.turbine;
  const wheelCache = lib.wheelCache ??= new Map();
  const stripes = [];
  const tireMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.33,
  });
  for (const side of [-1, 1])
    for (const z of concept ? [-1.39, 1.45] : [-spec.base / 2, spec.base / 2]) {
      const wheel = mesh(
        airborne,
        wheelGeo,
        tireMat,
        side * (concept ? (z > 0 ? 0.967 : 0.941) : spec.track),
        0.367,
        z,
      );
      if (concept) {
        wheel.scale.x = side;
        const rubber = mesh(wheel, sidewallRing, sidewall, 0.156);
        rubber.rotation.y = Math.PI / 2;
        rubber.layers.set(1);
        ground(root, shadow, 1.52, 1.84, wheel.position.x, z, 0.022);
      } else
        wheel.scale.set(
          (side * spec.radius) / 0.443,
          spec.radius / 0.364,
          spec.radius / 0.364,
        );
      const stripe=mesh(wheel,new T.TorusGeometry(.336,.005,5,48),
        new T.MeshBasicMaterial(),.163);
      stripe.rotation.y=Math.PI/2;
      stripes.push(stripe);
      wheel.layers.set(1);
      wheels.push(wheel);
    }
  function setWheels(style,tire,hex) {
    const key=style*3+tire;
    if(style && !wheelCache.has(key))
      wheelCache.set(key,alloyWheel({id:["","a80","gt3","ek9"][style]},tire));
    wheelGeo=style?wheelCache.get(key):lib.turbine;
    for(const [i,wheel] of wheels.entries()){
      wheel.geometry=wheelGeo;
      const side=Math.sign(wheel.position.x);
      const radius=spec.radius/(style ? .364 : .381);
      const width=(spec.formula?(i%2?1.23:1):concept?1:.84)*(1+tire*.045);
      wheel.scale.set(side*width,radius,radius);
      if(concept)wheel.children[0].visible=!style;
      const stripe=stripes[i];
      stripe.visible=!!tire&&!style;
      stripe.material.color.setHex(tire===1?0xffffff:0xff243c);
    }
    setRimColor(hex);
  }
  function setRimColor(hex) {
    const { color, position } = wheelGeo.attributes;
    const tint = new T.Color(hex);
    for (const [key, brightness] of [["gold", 2], ["silver", 1.35], ["copper", 0.8], ["black", 0.62], ["alloy",1.65], ["rim",1.15]]) {
      if(!wheelGeo.userData.parts[key] || (key==="black" && wheelGeo!==lib.turbine))continue;
      const [start, count] = wheelGeo.userData.parts[key];
      for (let i = start; i < start + count; i++) {
        // Leave the recessed brake disc and lug holes dark.
        if (key === "black" && position.getX(i) <= 0.17) continue;
        color.setXYZ(i, tint.r * brightness, tint.g * brightness, tint.b * brightness);
      }
    }
    color.needsUpdate = true;
  }
  const plate = paint(320, 128, (p, w, h) => {
    if (concept) {
      p.fillStyle = "#090e17";
      p.fillRect(0, 0, w, h);
      p.fillStyle = "#faf6e9";
      p.textAlign = "center";
      p.font = "bold 76px Arial";
      p.fillText("AURORA", 160, 91, 260);
      for (const x of [13, 307]) {
        p.fillStyle = "#afb5ba";
        p.beginPath();
        p.arc(x, 64, 5, 0, Math.PI * 2);
        p.fill();
      }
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
  if(!spec.formula)mesh(
    shell,
    quad,
    new T.MeshBasicMaterial({ map: plate }),
    0,
    concept ? 0.417 : 0.499,
    concept ? 2.487 : L + 0.059,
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
  ground(root, shade, spec.width * 1.64, spec.length * 1.28);
  // The low sunset throws a softer silhouette behind the car. Rotate the
  // offset back into car space to keep its direction fixed through turns.
  const projected = shade.clone();
  const cast = ground(
    root,
    projected,
    spec.width * 1.75,
    spec.length * 1.36,
    0,
    0,
    0.012,
  );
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
      spec.formula?0:s * 0.61,
      spec.formula ? .225 : concept ? 0.746 : spec.deck - 0.183,
      spec.formula?2.34:concept ? 2.53 : L + 0.077,
    ).scale.set(spec.formula ? .4 : 1.91, spec.formula ? .4 : .79, 1);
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
  const exZ = spec.formula?2.415:concept ? 2.467 : L + 0.09;
  const exY = spec.formula ? .428 : concept ? 0.371 : 0.273;
  for (const exX of spec.pipe) {
    const outletZ = concept || spec.formula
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
    setWheels,
    setRimColor,
    setRoofOpen(open) {
      for (const toggle of panels) toggle(open);
      cabin?.setRoofOpen(open);
    },
    cabin,
    update(c, flash = 0, inside = false, dt = 0, t = 0, rain = 0) {
      if (glass) glass.visible = !inside;
      cabin?.update(c, inside, dt, t);
      airborne.position.y = c.height ?? 0;
      shade.opacity = .92 / (1 + airborne.position.y);
      root.position.set(c.x, 0, c.z);
      root.rotation.y = -c.yaw;
      cast.position.set(-0.16, 0.012, 1.14).applyAxisAngle(up, c.yaw);
      projected.opacity = 0.52 * (1 - rain);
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
      glow.opacity = c.brake ? 1.8 : concept ? 0.45 : 0.58;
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
