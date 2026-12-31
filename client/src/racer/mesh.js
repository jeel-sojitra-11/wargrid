import { sculpt } from "./driver";
import { cockpit, openCabin } from "./cockpit";
import { coachwork, alloyWheel, formulaWheel } from "./coachwork";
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
    this.transform = null;
  }
  add(g, m, color, x, y, z, w = 1, h = 1, d = 1, a = 0, b = 0, c = 0) {
    tmp.position.set(x, y, z);
    if (a?.isQuaternion) tmp.quaternion.copy(a);
    else tmp.rotation.set(b, a, c, "YXZ");
    tmp.scale.set(w, h, d);
    tmp.updateMatrix();
    if (this.transform) tmp.matrix.premultiply(this.transform);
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

// The packed Aurora shares the city asset file. Remove the old exhausts,
// rear grille ribs and pinstripe from the player clone only.
function prepareAurora(geometry) {
  openCabin(geometry);
  const p = geometry.attributes.position;
  for (const key of ["silver", "black", "copper", "trim", "carbon"]) {
    const range = geometry.userData.parts[key];
    if (!range) continue;
    const [first, count] = range;
    let dst = first;
    for (let i = first; i < first + count; i += 3) {
      const z = p.getZ(i), y = p.getY(i), x = Math.abs(p.getX(i));
      // Replace the original wraparound lamp housings, grille and hood scoops.
      if ((key === "black" && z < -1.8) || (key === "trim" && z < -1.25)) continue;
      if (key === "carbon" && z < -1.25 && x < .65 && y > .4) continue;
      if (key === "black" && z > 2.13 && y > .59 &&
          p.getY(i+1) > .59 && p.getY(i+2) > .59) continue;
      if (key === "trim" && z > 2.4 && y < .6) continue;
      if (key !== "trim" && z > 2.34 && y > .27 && y < .47 && x > .67 && x < .88) continue;
      if (dst !== i)
        for (const attr of Object.values(geometry.attributes))
          for (let j = 0; j < 3; j++) attr.copyAt(dst+j, attr, i+j);
      dst += 3;
    }
    range[1] = dst - first;
  }
}

function fittings(shell, paintMat, brakeMat, pipes) {
  const painted=sculpt();
  const leds = sculpt();
  const carbon=0x101521;
  const part = sculpt();
  const steel = 0x9cabb3,
    black = 0x121622,
    bronze = 0xc18854;
  // Continuous light blade with a shallow dip over each rear shoulder.
  const half = [[0,.687,2.536],[.32,.682,2.535],[.65,.653,2.514],
    [.78,.647,2.49],[.941,.7,2.463],[1.099,.748,2.34],[1.128,.779,2.225]];
  const path = new T.CatmullRomCurve3([
    ...half.slice(1).reverse().map(([x,y,z]) => new T.Vector3(-x,y,z)),
    ...half.map(p => new T.Vector3(...p)),
  ]);
  mesh(shell,new T.TubeGeometry(path,96,.014,8),brakeMat);
  part.add(black,new T.TubeGeometry(path,96,.031,8),0,0,-.032);
  // Sweep the rear grille from the deck to the diffuser, wrapping the corners.
  const fascia = [
    [0,.682,2.516,.18,2.488],[.32,.676,2.516,.19,2.483],
    [.64,.647,2.498,.214,2.453],[.78,.644,2.474,.23,2.411],
    [.93,.705,2.439,.214,2.367],[1.077,.735,2.322,.198,2.277],
    [1.105,.746,2.218,.201,2.188],
  ];
  const sections = [...fascia.slice(1).reverse().map(([x,...p])=>[-x,...p]),...fascia];
  const vertices=[], faces=[];
  for(const [x,y,z,base,edge] of sections){
    const i=vertices.length/3;
    vertices.push(x,base,edge, x,base+.085,edge+.014, x,y-.105,z-.014, x,y,z);
    if(i)for(let j=i;j<i+3;j++)faces.push(j-4,j,j+1,j-4,j+1,j-3);
  }
  const grille=new T.BufferGeometry();
  grille.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  grille.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(vertices.length/3*2),2));
  grille.setIndex(faces);
  grille.computeVertexNormals();
  part.add(carbon,grille);
  for (const x of pipes) {
    part.link(0x343640,[x,.38,2.47],[x,.38,2.557],.094);
    part.add(black,new T.CircleGeometry(.082,40),x,.38,2.562);
    part.add(steel,new T.TorusGeometry(.087,.006,8,40),x,.38,2.562);
    part.add(bronze,new T.TorusGeometry(.079,.002,6,40),x,.38,2.563);
  }
  for (const side of [-1, 1]) {
    const seam = (points, radius, color) => {
      const path = new T.CatmullRomCurve3(
        points.map(([x, y, z]) => new T.Vector3(x * side, y, z)),
      );
      part.add(color, new T.TubeGeometry(path, 24, radius, 5));
    };
    const blade=(target,color,rows)=>target.add(color,aeroBlade(rows.map(([z,x,y,w,h])=>[side*x,y,z,w,h])));
    // Flush deck edge, carbon diffuser and contrasting sill piping.
    blade(painted,0xffffff,[[2.12,.46,.797,.57,.035],[2.32,.46,.774,.562,.039],
      [2.433,.44,.755,.502,.033],[2.502,.365,.747,.367,.016]]);
    blade(part,carbon,[[2.13,.685,.376,.39,.162],[2.325,.663,.397,.347,.192],
      [2.435,.596,.408,.283,.176],[2.49,.434,.425,.227,.151]]);
    seam([[.216,.212,2.521],[.258,.319,2.52],[.495,.322,2.512],
      [.763,.299,2.455],[.949,.215,2.361],[1.087,.17,2.265]],.006,0xdcfa35);
    seam([[1.048,.111,-.86],[1.114,.092,-.37],[1.142,.096,.29],[1.151,.144,.745]],.007,0xdcfa35);
    for (const x of [.278,.55,.816])
      part.pad(carbon,side*x,.209,2.365-.08*x,.018,.192,.32,.007,-.13,side*.13);
    // Sweep the fascia across the car. Stations are [x, y, z, depth, height].
    const fascia = (target, color, rows) => {
      const stations = rows.map(([x,y,z,d,h]) => [-z,y,x,d,h]);
      const shape = aeroBlade(stations).rotateY(Math.PI/2);
      // Reflect the complete profile so the curved leading edge stays forward.
      if (side < 0) {
        shape.scale(-1,1,1);
        const indices = shape.index.array;
        for (let i=0; i<indices.length; i+=3)
          [indices[i],indices[i+1]] = [indices[i+1],indices[i]];
      }
      target.add(color,shape);
    };
    // Painted nose rolls down between the central intake and the brake ducts.
    fascia(painted,0xffffff,[
      [0,.293,-2.51,.092,.065],[.24,.313,-2.49,.102,.078],
      [.51,.357,-2.455,.115,.096],[.7,.402,-2.402,.123,.116],
      [.91,.465,-2.288,.114,.104],[1.007,.516,-2.168,.075,.052],
    ]);
    fascia(part,0x080c14,[
      [0,.193,-2.544,.066,.105],[.34,.193,-2.534,.065,.106],
      [.49,.209,-2.514,.064,.122],[.592,.264,-2.482,.056,.072],
      [.634,.317,-2.455,.042,.012],
    ]);
    fascia(part,black,[
      [.61,.16,-2.501,.044,.022],[.715,.236,-2.475,.065,.132],
      [.868,.257,-2.405,.081,.156],[.991,.322,-2.295,.067,.102],
      [1.036,.398,-2.19,.039,.015],
    ]);
    blade(painted,0xffffff,[[-2.573,.486,.13,.043,.018],
      [-2.536,.556,.189,.057,.074],[-2.502,.612,.254,.057,.084],
      [-2.438,.685,.355,.059,.061],[-2.354,.75,.411,.026,.024]]);
    for(let i=0;i<8;i++){
      const x=.035+i*.063;
      part.link(0x262e3a,[side*x,.122,-2.607+.13*x*x],
        [side*(x+.035),.279,-2.603+.13*x*x],.005);
    }
    for(let i=0;i<3;i++){
      const y=.18+i*.058;
      fascia(part,0x384050,[[.679,y,-2.536,.013,.005],
        [.814,y+.015,-2.51,.018,.012],[.97,y+.075,-2.394,.01,.005]]);
    }
    fascia(part,carbon,[[0,.109,-2.567,.052,.021],[.48,.109,-2.552,.055,.022],
      [.83,.119,-2.488,.062,.026],[1.002,.143,-2.356,.061,.035],
      [1.065,.189,-2.224,.043,.019]]);
    seam([[0,.093,-2.623],[.48,.091,-2.61],[.83,.099,-2.554],
      [1.002,.13,-2.419],[1.065,.187,-2.269]],.006,0xd3ee34);
    // Smoked lenses, three recessed projectors and a thin swept running light.
    fascia(part,0x080c17,[
      [.423,.381,-2.533,.024,.006],[.574,.411,-2.515,.041,.051],
      [.753,.446,-2.459,.052,.069],[.896,.497,-2.372,.058,.072],
      [.989,.555,-2.226,.054,.052],[1.012,.607,-2.117,.021,.005],
    ]);
    for (const [x,y,z,angle] of [[.628,.414,-2.55,.27],[.737,.437,-2.516,.43],[.84,.466,-2.464,.57]]) {
      part.pad(0x485664,side*x,y,z,.095,.046,.031,.013,0,-side*angle);
      leds.pad(0x96d9ff,side*(x+.007),y,z-.015,.065,.021,.012,.005,0,-side*angle);
    }
    const light = [[.435,.389,-2.56],[.591,.45,-2.556],[.753,.497,-2.508],
      [.904,.551,-2.416],[.988,.599,-2.271],[1.013,.613,-2.137]];
    leds.add(0xe6fbff,new T.TubeGeometry(new T.CatmullRomCurve3(
      light.map(([x,y,z])=>new T.Vector3(side*x,y,z))),32,.009,8));
    // Long fender creases, recessed cooling channels and floating door blades.
    blade(painted,0xffffff,[[-2.36,.78,.47,.018,.012],[-2.12,.854,.648,.056,.033],[-1.92,.91,.78,.074,.037],[-1.58,.943,.906,.096,.048],[-1.34,.95,.919,.084,.038],[-1.08,.94,.852,.035,.014]]);
    blade(painted,0xffffff,[[-.84,1.013,.427,.015,.017],[-.56,1.004,.49,.034,.038],[.05,.987,.564,.044,.049],[.45,1.051,.623,.076,.07],[.732,1.092,.724,.058,.06],[.99,1.087,.816,.016,.018]]);
    blade(part,carbon,[[-.91,1.013,.153,.043,.016],[-.58,1.053,.119,.054,.022],[.27,1.07,.115,.069,.028],[.753,1.115,.18,.044,.069],[.91,1.123,.327,.018,.021]]);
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
    // Rear grille ribs and reflectors.
    for(let j=0;j<5;j++)
      part.pad(0x282d38,side*.32,.48+j*.022,2.506,.635,.006,.009,0,0,side*.03);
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
  mesh(shell,leds.finish(),new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3.4,3.7,4)}));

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

function formulaSidewall(compound) {
  const map = paint(512,512,p=>{
    p.translate(256,256);
    p.fillStyle="#18191c";
    p.fillRect(-256,-256,512,512);
    p.fillStyle=p.strokeStyle=["#babec2","#edd265","#e45449"][compound];
    p.lineWidth=5;
    p.textAlign="center";
    p.font="900 italic 27px Arial";
    for(const label of ["APEX",["STREET","SPORT","SLICK"][compound]]){
      p.beginPath();
      p.arc(0,0,222,-1.11,1.11);
      p.stroke();
      for(let i=0;i<label.length;i++){
        p.save();
        p.rotate((i-(label.length-1)/2)*.099);
        p.fillText(label[i],0,-207);
        p.restore();
      }
      p.rotate(Math.PI);
    }
  });
  return new T.MeshStandardMaterial({map,roughness:.8});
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
  if (concept) prepareAurora(geometry);
  const panels = [];
  let paintMat, brakeMat, glass;
  for (const [key, [first, count]] of Object.entries(geometry.userData.parts)) {
    if (concept && (key === "ice" || key === "gold" || !count)) continue;
    const [metalness, roughness] = finishes[key] || [0.2, 0.4];
    const color = new T.Color().fromBufferAttribute(
      geometry.attributes.color,
      first,
    );
    const mat =
      key === "body"
        ? new T.MeshPhysicalMaterial({
            color: paintColor,
            metalness: concept ? 0.62 : metalness,
            roughness: concept ? 0.17 : roughness,
            clearcoat: 1,
            clearcoatRoughness: concept ? 0.095 : 0.06,
            envMapIntensity: concept ? 1.66 : 1.75,
          })
        : key === "glass"
          ? new T.MeshPhysicalMaterial({
              color: concept ? 0x050911 : 0x0b1524,
              metalness: 0.92,
              roughness: 0.05,
              clearcoat: 1,
              clearcoatRoughness: 0.04,
              transparent: true,
              depthWrite: false,
              opacity: concept ? .97 : .64,
              envMapIntensity: concept ? .62 : 1.24,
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
    if (concept && key === "red") continue;
    geometry.addGroup(first, count, materials.length);
    if (concept && (key === "glass" || key === "body"))
      panels.push(roofPanel(geometry, key, geometry.groups.at(-1)));
    materials.push(mat);
  }
  mesh(shell, geometry, materials);
  const cabin = concept ? cockpit(shell) : null;
  if (concept) fittings(shell, paintMat, brakeMat, spec.pipe);
  const sidewall = concept ? tireWall() : null;
  const sidewallRing = concept ? new T.RingGeometry(0.32, 0.362, 64) : null;
  const wheels = [];
  const calipers = [];
  const markings = [];
  const compounds = [];
  const rubber = new T.MeshStandardMaterial({vertexColors:true,roughness:.68});
  const metal = new T.MeshStandardMaterial({vertexColors:true,metalness:.68,roughness:.32});
  const caliperMat = new T.MeshStandardMaterial({
    color: concept ? 0xd6eb28 : 0xa57444,
    metalness: concept ? .28 : .6, roughness: .4,
  });
  const caliperShape = new T.CapsuleGeometry(.031,concept ? .126 : .098,4,10);
  const lipShape = concept ? new T.TorusGeometry(.313,.005,6,64) : null;
  const lipMat = new T.MeshStandardMaterial({color:0x90949f,metalness:.74,roughness:.2});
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
        const lip = mesh(wheel,lipShape,lipMat,.184);
        lip.rotation.y=Math.PI/2;
        lip.layers.set(1);
        ground(root, shadow, 1.52, 1.84, wheel.position.x, z, 0.022);
      } else
        wheel.scale.set(
          (side * spec.radius) / 0.443,
          spec.radius / 0.364,
          spec.radius / 0.364,
        );
      if(spec.formula){
        ground(root,shadow,1.13,1.42,wheel.position.x,z,.022);
        const marking=mesh(wheel,new T.RingGeometry(.246,.317,64),rubber,.161);
        marking.rotation.y=Math.PI/2;
        marking.layers.set(1);
        markings.push(marking);
      }
      if (concept || spec.formula) {
        // The upright steers and follows suspension travel without spinning.
        const upright=group(airborne);
        const offset = concept ? .189 : .14;
        const caliper=mesh(upright,caliperShape,caliperMat,concept ? .169 : .111,0,z < 0 ? offset : -offset);
        caliper.scale.x=concept ? .19 : .57;
        caliper.layers.set(1);
        calipers.push(upright);
      }
      if(!spec.formula){
      const stripe=mesh(wheel,new T.TorusGeometry(.336,.005,5,48),
        new T.MeshBasicMaterial(),.163);
      stripe.rotation.y=Math.PI/2;
      stripes.push(stripe);
      }
      wheel.layers.set(1);
      wheels.push(wheel);
    }
  function setWheels(style,tire,hex) {
    if(spec.formula){
      const key="formula-"+style+"-"+tire;
      if(!wheelCache.has(key)){
        const geo=formulaWheel(style,tire);
        const count=geo.userData.parts.tire[1];
        geo.addGroup(0,count,0);
        geo.addGroup(count,geo.attributes.position.count-count,1);
        wheelCache.set(key,geo);
      }
      wheelGeo=wheelCache.get(key);
      for(const [i,wheel] of wheels.entries()){
        wheel.geometry=wheelGeo;
        wheel.material=[rubber,metal];
        const width=Math.sign(wheel.position.x)*(i%2?1.23:1)*(1+tire*.045);
        wheel.scale.set(width,spec.radius/.364,spec.radius/.364);
        calipers[i].scale.copy(wheel.scale);
        markings[i].material=compounds[tire]??=formulaSidewall(tire);
      }
      setRimColor(hex);
      return;
    }
    const key=style*3+tire;
    if(style && !wheelCache.has(key))
      wheelCache.set(key,alloyWheel({id:["","a80","gt3","ek9"][style]},tire));
    wheelGeo=style?wheelCache.get(key):lib.turbine;
    for(const [i,wheel] of wheels.entries()){
      wheel.geometry=wheelGeo;
      const side=Math.sign(wheel.position.x);
      const radius=spec.radius/(style ? .364 : .381);
      const width=(concept?1:.84)*(1+tire*.045);
      wheel.scale.set(side*width,radius,radius);
      if (concept) {
        wheel.children[0].visible = wheel.children[1].visible = !style;
        calipers[i].scale.copy(wheel.scale);
        calipers[i].visible = !style;
      }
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
  const exZ = spec.formula?2.415:concept ? 2.565 : L + 0.09;
  const exY = spec.formula ? .428 : concept ? .38 : 0.273;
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
    update(c, flash = 0, inside = false, dt = 0, gauges = null, rain = 0) {
      if (glass) glass.visible = !inside;
      cabin?.update(c, inside, dt, gauges);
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
        if(calipers[i]?.visible){
          calipers[i].position.copy(wheel.position);
          calipers[i].rotation.y=wheel.position.z<0?-c.steer:0;
        }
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
