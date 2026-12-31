import * as T from "three/webgpu";
import { positionWorld, smoothstep, texture, uv, vec2, vec3, dot, sin } from "three/tsl";
import { bridgeName, castShade, facadeName } from "./infrastructure";
import { away, region } from "./locations";
import { seaside } from "./coasts";
import { streamedBlocks, footprint } from "./blocks";
import { seed, block, districtScale, street, districtType, blockSeed } from "./drive";
import {
  Batch,
  mesh,
  quad,
  box,
  flare,
  shadow,
  basic,
  cullBatches,
} from "./mesh";
import {
  facade,
  foliage,
  blossom,
  frond,
  bark,
  paint,
} from "./art";
const tau = Math.PI * 2,
  white = 0xffffff;
const ink = 0x171829,
  concrete = 0x454359;
const stone = new T.MeshLambertMaterial({ vertexColors: true });
const opaque = new T.MeshStandardMaterial({ roughness: 0.85, metalness: 0.08 });
const barkMat = new T.MeshStandardMaterial({
  map: bark(),
  roughness: 0.92,
  metalness: 0.02,
});
const signals = [0, 1].map(() =>
  [0, 1, 2].map(() => new T.MeshBasicMaterial()),
);
const flora = new T.MeshLambertMaterial({
  map: foliage(),
  transparent: false,
  side: T.DoubleSide,
  alphaTest: 0.44,
  emissive: 0x11241c,
  emissiveIntensity: 0.35,
});
const sakura = new T.MeshLambertMaterial({
  map: blossom(),
  transparent: false,
  side: T.DoubleSide,
  alphaTest: 0.42,
  emissive: 0x421a2a,
  emissiveIntensity: 0.45,
});
const palmMat = new T.MeshLambertMaterial({
  map: frond(),
  transparent: false,
  side: T.DoubleSide,
  alphaTest: 0.38,
  emissive: 0x10281c,
  emissiveIntensity: 0.3,
});
const ads = new T.MeshBasicMaterial({ side: T.DoubleSide });
const fronts = [];
const windows = new T.MeshStandardMaterial({
  emissive: 0xffffff,
  emissiveIntensity: 0.64,
  metalness: 0.18,
  roughness: 0.32,
  envMapIntensity: 0.36,
});
export async function loadArchitecture() {
  // Como villas use only the third atlas tile and no shop windows.
  const villas = region.id === "como";
  const [walls, shops, signs, turf, stoneTiles] = await Promise.all([
    new T.ImageLoader().loadAsync(away ? "/racer/places/atlas.webp" : "/racer/facades.webp"),
    villas ? null : new T.TextureLoader().loadAsync("/racer/storefronts.webp"),
    away ? null : new T.TextureLoader().loadAsync("/racer/signs.webp"),
    new T.TextureLoader().loadAsync("/racer/lawn.webp"),
    new T.TextureLoader().loadAsync("/racer/paving.webp"),
  ]);
  for (const map of [shops, signs, turf, stoneTiles])
    map?.image.decode?.().catch(() => {});
  for (const map of [turf, stoneTiles]) {
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
  }
  grass.userData = { surface: 3, texture: turf };
  grass.colorNode = texture(turf, positionWorld.xz.div(8)).rgb;
  pavement.userData = { surface: 4, texture: stoneTiles };
  pavement.colorNode = texture(stoneTiles, positionWorld.xz.div(4)).rgb;
  if (signs) {
    signs.colorSpace = T.SRGBColorSpace;
    signs.anisotropy = 8;
    ads.map = signs;
  }
  if (shops) {
    shops.colorSpace = T.SRGBColorSpace;
    shops.anisotropy = 8;
    windows.map = windows.emissiveMap = away ? paint(1536,380,(ctx,w,h)=>{
      ctx.drawImage(shops.image,0,0,shops.image.width,shops.image.height/4,0,0,w,h);
    }) : shops;
  }
  for (let i = 0; i < 4; i++) {
    if (villas && i !== 2) continue;
    const glass = i === 0 || (!away && i === 2);
    const wall = new T.MeshStandardNodeMaterial({
      metalness: glass ? 0.32 : 0.08,
      roughness: glass ? 0.29 : 0.76,
      envMapIntensity: glass ? 0.69 : 0.35,
    });
    wall.userData.baseHeight = away && i === 2 ? 0.2 : 5.1;
    const coords = vec2(uv().x, positionWorld.y.sub(wall.userData.baseHeight).div(away ? 16 : 16.5));
    wall.userData.surface = 2;
    wall.userData.texture = away ? paint(624,624,(ctx,w,h)=>{
      const size=walls.width/2;
      ctx.drawImage(walls,(i%2)*size+1,Math.floor(i/2)*size+1,size-2,size-2,0,0,w,h);
    }) : facade(walls, i);
    wall.userData.texture.anisotropy = 8;
    const pane = texture(wall.userData.texture, coords).rgb;
    const shade = smoothstep(4, 16, positionWorld.y).mul(0.35).add(0.65);
    wall.colorNode = pane.mul(0.79).mul(shade);
    const room = coords.mul(vec2(6,away?4:5)).floor();
    const blinds = sin(dot(room,vec2(27.14,61.5))).mul(126.74).fract();
    const inside = smoothstep(0.18,0.72,pane.g).mul(blinds.mul(.84).add(.54));
    wall.emissiveNode = pane.mul(inside).mul(vec3(.86,.72,.57)).mul(shade);
    fronts[i] = wall;
  }
}
const grass = new T.MeshLambertNodeMaterial();
const pavement = new T.MeshStandardNodeMaterial({ roughness: 0.78 });
function panels(interior = false) {
  const positions = [],
    uv = [];
  return {
    add(x, y, z, w, h, angle, index, vertical) {
      const c = Math.cos(angle),
        s = Math.sin(angle);
      for (const [a, b] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [0, 1],
        [1, 0],
        [1, 1],
      ]) {
        positions.push(
          x + c * (a - 0.5) * w,
          y + (b - 0.5) * h,
          z - s * (a - 0.5) * w,
        );
        const cols = vertical ? 8 : 4;
        if (interior) uv.push(a, 1 - ((index % 4) + 0.01 + 0.98 * (1 - b)) / 4);
        else
          uv.push(
            ((index % cols) + 0.008 + 0.984 * a) / cols,
            1 -
              (vertical ? 0 : 2 / 3) -
              (Math.floor(index / cols) + 0.008 + 0.984 * (1 - b)) /
                (vertical ? 3 : 12),
          );
      }
    },
    finish(parent) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      g.userData.unique = true;
      mesh(parent, g, interior ? windows : ads);
    },
  };
}
const trunk = new T.CylinderGeometry(0.64, 1, 1, 9, 1, true);
const canopy = new T.PlaneGeometry(1, 1, 3, 3);
const leaves = canopy.attributes.position;
for (let i = 0; i < leaves.count; i++) {
  const x = leaves.getX(i),
    y = leaves.getY(i);
  leaves.setZ(i, 0.21 - 0.57 * (x * x + y * y));
}
canopy.computeVertexNormals();
const shade = shadow.clone();
shade.opacity = 0.63;
function tree(b, x, z, r, pink = false, size = 1) {
  const h = (4.2 + r() * 2.8) * size;
  const mat = pink ? sakura : flora;
  const leanX = (r() - 0.5) * 0.45 * size;
  const leanZ = (r() - 0.5) * 0.45 * size;
  // Tapered organic bark trunk in 2 gentle segments
  const midX = x + leanX * 0.45;
  const midY = h * 0.38;
  const midZ = z + leanZ * 0.45;
  const topX = x + leanX;
  const topY = h * 0.72;
  const topZ = z + leanZ;
  b.add(
    trunk,
    barkMat,
    pink ? 0xfac9bd : 0xf1e4d4,
    (x + midX) * 0.5,
    midY * 0.5,
    (z + midZ) * 0.5,
    0.22 * size,
    midY,
    0.22 * size,
    0,
    Math.atan2(midZ - z, midY),
    -Math.atan2(midX - x, midY),
  );
  b.add(
    quad,
    shade,
    white,
    x,
    0.186,
    z,
    8 * size,
    6 * size,
    1,
    0,
    -Math.PI / 2,
  );
  b.beam(
    pink ? 0x5c3e42 : 0x54433a,
    [midX, midY - 0.1, midZ],
    [topX, topY, topZ],
    0.135 * size,
  );
  const cols = pink
    ? [0xd96b8f, 0xff9eb8, 0xffc6d6, 0xffe4ec]
    : [0x1c4a38, 0x2e6e48, 0x4f8e4a, 0x7cb052];
  const rotation = r() * tau;
  for (let i = 0; i < 6; i++) {
    const a = rotation + i * 1.05 + r() * 0.35;
    const rad = (1.35 + r() * 0.95) * size;
    const X = topX + Math.sin(a) * rad;
    const Z = topZ + Math.cos(a) * rad;
    const Y = h + (r() * 1.65 - 0.25) * size;
    const wood = pink ? 0x4f3539 : 0x4a3b33;
    const fork = [topX + (X - topX) * 0.58, Y * 0.83, topZ + (Z - topZ) * 0.58];
    b.beam(wood, [topX, topY * (0.72 + i * 0.045), topZ], fork, 0.083 * size);
    b.beam(wood, fork, [X, Y, Z], 0.043 * size);
    b.beam(
      wood,
      fork,
      [X + Math.cos(a) * size, Y - 0.48, Z - Math.sin(a) * size],
      0.028 * size,
    );
    for (let j = 0; j < 3; j++) {
      const s = (2.8 + r() * 1.45) * size;
      b.add(
        canopy,
        mat,
        cols[Math.min(3, j + (i % 2))],
        X + (r() - 0.5) * 0.7 * size,
        Y + j * 0.42 * size,
        Z + (r() - 0.5) * 0.7 * size,
        s,
        s * 0.88,
        s * 0.73,
        a + j * 2.09,
        (r() - 0.5) * 0.6,
        (r() - 0.5) * 0.45,
      );
    }
  }
  // Upper crown apex cluster
  b.add(
    canopy,
    mat,
    cols[3],
    topX,
    h + 1.5 * size,
    topZ,
    3.6 * size,
    2.9 * size,
    1,
    r() * tau,
    0.25,
    0,
  );
}
// Bend a complete frond from its stem to its tip along the local Z axis.
const palmLeaf = new T.PlaneGeometry(1, 1, 2, 8);
const blade = palmLeaf.attributes.position;
for (let i = 0; i < blade.count; i++) {
  const t = blade.getY(i) + 0.5;
  const x = blade.getX(i);
  blade.setXYZ(
    i,
    x,
    Math.sin(t * Math.PI) * 0.275 - t * t * 0.27 - x * x * 0.28,
    t,
  );
}
palmLeaf.computeVertexNormals();
const vertical = new T.Vector3(0, 1, 0);
const stem = new T.Vector3(), stemRotation = new T.Quaternion();
const palmStem=new T.CylinderGeometry(.94,1,1,9,1,true);
function palm(b, x, z, r) {
  const h = 7.2 + r() * 4.8,
    lean = 0.72 + r() * 0.95;
  for (let j = 0; j < 7; j++) {
    const t0 = j / 7,
      t1 = (j + 1) / 7;
    const pt = (t) => [x + lean * t * t, h * t, z + 0.55 * t];
    const [x0, y0, z0] = pt(t0);
    const [x1, y1, z1] = pt(t1);
    stem.set(x1 - x0, y1 - y0, z1 - z0);
    const thickness = 0.21 - j * 0.014;
    b.add(palmStem, barkMat, 0xfbd9ba, (x0+x1)*.5, (y0+y1)*.5, (z0+z1)*.5,
      thickness, stem.length()+.025, thickness,
      stemRotation.setFromUnitVectors(vertical,stem.normalize()));
  }
  const cx = x + lean;
  const cz = z + 0.55;
  for (let j = 0; j < 11; j++) {
    const a = (j / 11) * tau + (r() - 0.5) * 0.25;
    const len = 3.2 + r() * 1.5;
    const tier = j % 3;
    b.add(
      palmLeaf,
      palmMat,
      [0xd3ee96, 0x9dd385, 0x729965][tier],
      cx,
      h,
      cz,
      2.28,
      len,
      len,
      a,
      -0.58 + tier * 0.34,
    );
  }
}
function wrapFacade(geometry) {
  const coords = geometry.attributes.uv;
  for (let i = 0; i < coords.count; i++) coords.setX(i, coords.getX(i) * 4);
  return geometry;
}
const towerCore = wrapFacade(new T.CylinderGeometry(1, 1, 1, 32));
const podium = wrapFacade(new T.BoxGeometry());
const ring = new T.TorusGeometry(1, 0.012, 4, 24);
function marina(b, r) {
  b.add(box, opaque, 0x756877, 0, 0.083, 0, 91, 0.166, 91);
  b.add(podium, fronts[2], 0xdde5ef, 0, 7.5, 0, 79.9, 15, 79.9);
  for (const height of [8.4, 11.7, 15])
    b.cube(0x56616a, 0, height, 0, 80.4, 0.24, 80.4);
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * 24,
      z = (r() - 0.5) * 32,
      h = 39 + r() * 94;
    const w = 9 + r() * 4;
    b.add(towerCore, fronts[k === 1 ? 0 : 2], 0xc2e9fc, x, h / 2, z, w, h, w);
    for (let j = 0; j < 10; j++) {
      const a = j * 0.6283;
      b.cube(
        j % 3 === 0 ? 0x75e7ff : 0x537387,
        x + w * Math.sin(a),
        h / 2,
        z + w * Math.cos(a),
        0.235,
        h,
        0.256,
      );
    }
    for (const f of [0.33, 0.66, 0.98, 1]) {
      b.add(
        ring,
        basic,
        0x82999e,
        x,
        h * f,
        z,
        w + 0.11,
        w + 0.11,
        1,
        0,
        Math.PI / 2,
      );
    }
    b.add(towerCore, opaque, 0x435478, x, h + 1, z, w * 0.88, 2, w * 0.88);
    b.cube(0xff7355, x, h + 3, z, 0.31, 4, 0.31);
  }
}
function skyline(scene, lib) {
  const stream = streamedBlocks(scene, (b, i, j) => {
    b.transform = footprint;
    const r = seed(blockSeed(i, j)),
      x = 0,
      z = 0,
      type = districtType(i, j),
      park = type === "garden";
    if (type === "canal") {
      for (const side of [-1, 1]) {
        b.add(box, pavement, 0xb7c0c4, side * 39.75, 0.084, 0, 11.5, 0.168, 91);
        for (let k = -2; k <= 2; k++) palm(b, side * 39, k * 18, r);
        b.cube(0x667682, 0, 0.92, side * 45.5, 90, 0.18, 0.24);
        b.cube(0xa7aca8, 0, 0.71, side * 45.5, 90, 0.066, 0.14);
        b.cube(0x808588, 0, 0.17, side * 45.5, 90, 0.34, 0.45);
        for (let k = -9; k <= 9; k++)
          b.cube(ink, k * 5, 0.46, side * 45.5, 0.184, 0.924, 0.25);
        // Open railings with a continuous coping along the quayside.
        b.cube(0x52595a, side * 34, 0.2, 0, 0.37, 0.28, 91);
        for (const y of [0.52, 0.8, 1.15])
          b.cube(0x363d42, side * 34, y, 0, 0.075, 0.063, 91);
        for (let k = -15; k <= 15; k++)
          b.cube(0x30383e, side * 34, 0.71, k * 3, 0.084, 0.94, 0.085);
      }
      // Cable stays frame the bay at regular intervals, without entering a driving lane.
      if (j % 5 === 0 || j % 5 === -1) {
        const side = j % 5 === 0 ? -1 : 1;
        const edge = side * 45.5;
        for (const x of [-29, 29]) {
          b.add(box, opaque, 0x78828d, x, 1, edge, 2.15, 2, 1.67);
          b.beam(0x8d979e, [x, 0, edge], [x * 0.88, 27, edge], 0.68);
          b.beam(0x596371, [x * 0.88, 27, edge], [x * 0.88, 28, edge], 0.23);
          b.cube(0xff5431, x * 0.88, 28, edge, 0.32, 0.32, 0.32);
          for (let k = 1; k < 8; k++) {
            const base = x * (1 - k * 0.135);
            const height = 27 - k * 0.84;
            b.beam(
              0xa1a9ae,
              [x * (1 - height / 225), height, edge],
              [base, 0.87, edge],
              0.047,
            );
            b.cube(0x394148, base, 0.59, edge, 0.29, 0.85, 0.31);
          }
        }
      }
      return;
    }
    if (type === "marina") {
      marina(b, r);
      return;
    }
    b.add(
      box,
      park ? grass : opaque,
      park ? white : 0x645a69,
      x,
      0.082,
      z,
      91,
      0.164,
      91,
    );
    if (park) {
      b.add(lib.pagoda, stone, white, x, 0.16, z, 1.25, 1.25, 1.25);
      for (const side of [-1, 1]) {
        b.add(box, opaque, 0x605e56, side * 5, 0.92, 29, 2.35, 1.52, 2.35);
        b.add(box, opaque, 0x858179, side * 5, 1.69, 29, 2.6, 0.18, 2.6);
        b.add(
          lib.head,
          opaque,
          0x637465,
          side * 5,
          2.34,
          29,
          0.46,
          0.46,
          0.46,
          -side * 0.4,
        );
      }
      for (let a = 0; a < 4; a++) {
        const angle = (a * Math.PI) / 2,
          dx = Math.sin(angle),
          dz = Math.cos(angle);
        b.add(
          lib.torii,
          stone,
          white,
          x + dx * 39,
          0.16,
          z + dz * 39,
          1,
          1,
          1,
          angle,
        );
        b.cube(0x807374, x + dx * 27, 0.17, z + dz * 27, 5, 0.084, 34, angle);
        for (let j = 0; j < 6; j++)
          for (const side of [-1, 1]) {
            const u = x + dx * (12 + 5 * j) + dz * 4 * side,
              v = z + dz * (12 + 5 * j) - dx * 4 * side;
            b.cube(ink, u, 1.2, v, 0.16, 2.4, 0.16);
            b.cube(0xff9853, u, 2.3, v, 0.63, 0.813, 0.63);
            b.cube(ink, u, 2.786, v, 0.807, 0.163, 0.807);
            b.add(quad, flare, 0xff7436, u, 2.35, v, 3, 3, 1, angle);
          }
      }
      return;
    }
    for (let k = 0; k < 4; k++) {
      let X = x + ((k % 2) - 0.5) * 36,
        Z = z + (Math.floor(k / 2) - 0.5) * 36;
      const h = 37 + r() * 108;
      if (r() < 0.19) b.add(lib.tower, stone, white, X, 0, Z, 1, h / 76, 1);
      else {
        const w = 16 + r() * 14;
        b.add(box, fronts[Math.floor(r() * 4)], white, X, h / 2, Z, w, h, w);
        for (const s of [-1, 1])
          for (const t of [-1, 1]) {
            b.cube(
              ink,
              X + (s * w) / 2,
              h / 2,
              Z + (t * w) / 2,
              0.916,
              h + 1,
              0.916,
            );
            if (r() > 0.44)
              b.cube(
                r() > 0.5 ? 0x68edff : 0xff596b,
                X + s * (w / 2 + 0.48),
                h * 0.74,
                Z + t * (w / 2 + 0.48),
                0.21,
                h * 0.53,
                0.21,
              );
          }
        b.cube(concrete, X, h + 1, Z, w + 1, 2, w + 1);
        b.cube(ink, X, h + 3, Z, w * 0.53, 4, w * 0.627);
        b.cube(0xc4bdc6, X, h + 9, Z, 0.29, 17, 0.29);
        b.cube(0xff3b47, X, h + 17, Z, 0.67, 0.71, 0.67);
      }
    }
    for (let a = 0; a < 4; a++) {
      const yaw = (a * Math.PI) / 2,
        c = Math.cos(yaw),
        s = Math.sin(yaw);
      for (let k = -2; k <= 2; k++) {
        const X = x + s * 32 + c * k * 15.22,
          Z = z + c * 32 - s * k * 15.22;
        const h =
          3.3 * Math.round((13 + r() ** 2 * 35 + Math.abs(k) * 2) / 3.3) - 2;
        b.add(
          box,
          fronts[Math.floor(r() * 4)],
          white,
          X,
          h / 2 + 1,
          Z,
          15.24,
          h + 2,
          15.944,
          yaw,
        );
        // Recessed bays with continuous metal mullions, cornice and cap.
        for (const u of [-7.44,0,7.44])
          b.add(box,opaque,0x67717d,X+8.06*s+u*c,(h+7)/2,Z+8.06*c-u*s,.18,h-3,.32,yaw);
        if (k===0 && h>16)
          facadeName(b,X+8.21*s,h+.35,Z+8.21*c,yaw,10,i+2*j+a);
        b.cube(ink, X, h + 2, Z, 15.56, 0.533, 16.526, yaw);
        b.cube(concrete, X, h + 3, Z, 9, 2, 7, yaw);
        for (const y of [4.87, 9.9, 3.3 * Math.round((h * 0.73) / 3.3)])
          b.cube(
            0x292738,
            X + 7.99 * s,
            y,
            Z + 7.99 * c,
            15.26,
            0.356,
            1.18,
            yaw,
          );
        if (r() < 0.63)
          b.cube(
            r() < 0.5 ? 0x55dbed : 0xff798c,
            X + 8.12 * s + 6.63 * c,
            h / 2 + 1,
            Z + 8.12 * c - 6.63 * s,
            0.135,
            h,
            0.138,
          );
      }
    }
  });
  const b = new Batch();
  // A train line crossing the commercial district
  for (let i = -4; i <= 3; i++) {
    const x = (i + 0.5) * block;
    b.cube(concrete, x, 9.437, -54, block, 1.13, 6.16);
    b.cube(ink, x, 8.69, -54, block, 0.48, 5.24);
    // Rail deck with through girders, web stiffeners and service walkways.
    castShade(b,x,-52,block*1.18,12);
    for(const s of [-1,1]){
      for(const y of [8.93,9.99,10.53,11.13])
        b.add(box,opaque,0x949ba4,x,y,-54+s*3.1,block,y<10?.144:.072,.19);
      for(let k=0;k<24;k++){
        const dx=x-block/2+k*block/24;
        b.add(box,opaque,0x778596,dx,10.06,-54+s*3.12,.115,2.32,.205);
      }
      bridgeName(b,x-56,9.27,-54+s*3.36,s>0?0:Math.PI,13.4);
      b.add(box,opaque,0x47505e,x,8.32,-54+s*1.78,block,.28,.53);
      if(s===1)for(const dx of [-39,39]){
        b.add(box,opaque,0x808a95,x+dx,8.11,-54,4.22,.77,5.86);
        b.add(box,opaque,0x5d6872,x+dx,.65,-54,2.68,1.3,5.2);
      }
    }
    for (let k = 0; k < 5; k++) {
      b.cube(0x50536a, x - 52 + k * 22, 10.697, -51.328, 0.111, 1.334, 0.11);
      b.cube(0xff8231, x - 52 + k * 22, 8.461, -51.551, 0.65, 0.11, 0.35);
    }
    for (const offset of [-39, 39])
      b.add(box, opaque, 0x929491, x + offset, 4.6, -54, 2.144, 9.2, 4.84);
  }
  const track = b.finish(scene);
  const train = new Batch();
  for (let i = -3; i < 4; i++) {
    const x = i * 14;
    train.add(box, opaque, 0xdad6e0, x, 11.87, -54, 13.8, 3.3, 3.52);
    train.cube(0xfc3354, x, 11.1, -54, 13.84, 0.38, 3.565);
    train.cube(ink, x, 10.36, -54, 13.752, 0.519, 3.506);
    for (let j = -3; j < 4; j++) {
      train.cube(ink, x + j * 1.875, 12.308, -54, 1.69, 1.411, 3.631);
      train.cube(
        j % 2 ? 0xffc385 : 0xffefb9,
        x + j * 1.875,
        12.346,
        -54,
        1.517,
        1.203,
        3.659,
      );
    }
  }
  return { track, train: train.finish(scene), stream };
}
const stopSign = new T.MeshBasicMaterial({
  map: paint(256, 256, (p) => {
    p.fillStyle = "#f4f1e7";
    p.fillRect(0, 0, 256, 256);
    p.fillStyle = "#185678";
    p.fillRect(0, 0, 256, 76);
    p.textAlign = "center";
    p.font = "bold 42px Arial";
    p.fillStyle = "#fff";
    p.fillText("BUS", 128, 54);
    p.fillStyle = "#18394c";
    p.font = 'bold 41px "Yu Gothic",sans-serif';
    p.fillText("バス停", 128, 138);
    p.font = "bold 30px Arial";
    p.fillText("MIRAI BAY", 128, 193);
    p.fillStyle = "#c86034";
    p.fillRect(0, 224, 256, 32);
  }),
});
const bicycleWheel = new T.TorusGeometry(0.32, 0.024, 5, 18);
const fixtures = new T.MeshLambertMaterial();
function streetFurniture(batch, loc, yaw, river, park, side) {
  function part(color, t, y, d, w, h, l) {
    batch.add(box, fixtures, color, ...loc(t, y, d), w, h, l, yaw);
  }
  const metal = 0x30373b;
  const contact = (t, d, w, depth) =>
    batch.add(
      quad,
      shade,
      white,
      ...loc(t, 0.198, d),
      w,
      depth,
      1,
      yaw,
      -Math.PI / 2,
    );
  for (const t of [-38, -35.5, 35.5, 38]) {
    part(metal, t, 0.57, 44.97, 0.13, 0.82, 0.13);
    part(0xe5d4a9, t, 0.87, 44.97, 0.137, 0.07, 0.137);
    contact(t, 44.97, 1, 1.25);
  }
  for (const t of [-14, 15]) {
    const d = river ? 36.6 : 44.16;
    for (const offset of [-0.92, 0.92]) {
      part(metal, t + offset, 0.42, d, 0.085, 0.52, 0.55);
      part(metal, t + offset, 0.85, d + 0.25, 0.065, 0.66, 0.08);
    }
    for (let slat = 0; slat < 4; slat++) {
      part(0x905e3d, t, 0.68, d - 0.21 + slat * 0.14, 2.34, 0.052, 0.123);
      part(0x986545, t, 0.83 + slat * 0.102, d + 0.2, 2.34, 0.083, 0.05);
    }
    contact(t, d, 4.7, 1.93);
    if (river || park) {
      part(0x434e4d, t + 1.78, 0.65, d, 0.54, 0.94, 0.53);
      part(metal, t + 1.78, 1.16, d, 0.59, 0.09, 0.58);
      part(0x0f1820, t + 1.78, 0.985, d - 0.27, 0.4, 0.14, 0.024);
      contact(t + 1.78, d, 1.7, 1.7);
    }
  }
  if (river) {
    // The platform is behind the walking strip, with a separate curbside stop marker.
    const t = -29;
    for (const offset of [-2.87, 0, 2.87]) {
      part(metal, t + offset, 1.72, 40.1, 0.105, 3.1, 0.105);
      part(metal, t + offset, 3.12, 41, 0.102, 0.12, 2.24);
    }
    part(0x53616c, t, 3.25, 41, 6.14, 0.18, 2.38);
    part(0x1d5768, t, 3.16, 42.18, 6.14, 0.28, 0.09);
    batch.cube(0xffe8bb, ...loc(t, 3.105, 41.68), 5.65, 0.074, 0.14, yaw);
    for (const offset of [-2.4, -0.55, 1.3]) {
      part(0x395767, t + offset, 0.65, 40.83, 1.5, 0.105, 0.5);
      part(metal, t + offset, 0.414, 40.83, 0.18, 0.46, 0.33);
    }
    part(metal, t + 3.65, 1.63, 44.7, 0.07, 2.9, 0.07);
    part(metal, t + 3.65, 2.85, 44.7, 0.9, 0.9, 0.1);
    batch.add(
      quad,
      stopSign,
      white,
      ...loc(t + 3.65, 2.85, 44.76),
      0.86,
      0.86,
      1,
      yaw,
    );
    contact(t, 41, 9.6, 4.5);
  }
  if (park) return;
  for (const t of [4.2, 6.45, -25.4]) {
    const d = 44.38;
    const point = (x, y) => loc(t + x, 0.18 + y, d);
    const frame = (t + side) % 2 > 1 ? 0x902f27 : 0x36566b;
    const rear = point(-0.54, 0.34),
      front = point(0.54, 0.34);
    for (const wheel of [rear, front]) {
      batch.add(bicycleWheel, fixtures, 0x191b1c, ...wheel, 1, 1, 1, yaw);
      for (let n = 0; n < 4; n++) {
        const x = 0.31 * Math.sin((n * Math.PI) / 4);
        const y = 0.31 * Math.cos((n * Math.PI) / 4);
        const dx = x * Math.cos(yaw),
          dz = x * Math.sin(yaw);
        batch.beam(
          0xa0a2a2,
          [wheel[0] - dx, wheel[1] - y, wheel[2] + dz],
          [wheel[0] + dx, wheel[1] + y, wheel[2] - dz],
          0.006,
        );
      }
    }
    const crank = point(-0.07, 0.31),
      saddle = point(-0.19, 0.87),
      stem = point(0.39, 0.89);
    for (const [a, b] of [
      [rear, crank],
      [rear, saddle],
      [saddle, crank],
      [crank, stem],
      [stem, saddle],
      [stem, front],
    ])
      batch.beam(frame, a, b, 0.023);
    part(metal, t - 0.21, 1.08, d, 0.25, 0.069, 0.17);
    part(metal, t + 0.39, 1.16, d, 0.044, 0.19, 0.04);
    part(metal, t + 0.39, 1.25, d, 0.046, 0.046, 0.51);
    contact(t, d, 3.16, 0.86);
  }
}
function district(scene, lib, i, j) {
  const b = new Batch(),
    sign = panels(),
    shops = panels(true),
    r = seed((i + 15) * 5873 + 983 * j);
  const x = (i + 0.5) * block,
    z = (j + 0.5) * block;
  const park = i === -2,
    river = i === 1;
  if (park)
    for (let n = 0; n < 66; n++) {
      const X = r() * 80 - 40,
        Z = r() * 80 - 40;
      if (Math.min(Math.abs(X), Math.abs(Z)) > 7)
        tree(b, x + X, z + Z, r, n % 3 === 0, 1 + r());
    }
  for (let a = 0; a < 4; a++) {
    const yaw = (a * Math.PI) / 2,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const loc = (t, y, d) => [x + s * d + c * t, y, z + c * d - s * t];
    const cube = (col, t, y, d, w, h, l) =>
      b.cube(col, ...loc(t, y, d), w, h, l, yaw);
    if (river && a % 2 === 0) continue;
    streetFurniture(b, loc, yaw, river, park, a);
    if (park) {
      // Leave each approach to the shrine open between the stone garden walls.
      for (const side of [-1, 1]) {
        cube(0x50524e, side * 21.7, 0.42, 39.5, 34, 0.53, 0.68);
        cube(0x777874, side * 21.7, 0.72, 39.5, 34, 0.105, 0.78);
        for (let n = 0; n < 20; n++) {
          const t = side * (5.2 + n * 1.72);
          const h = 1.12 + r() * 0.94;
          for (const angle of [-0.54, 0.54])
            b.add(
              canopy,
              flora,
              n % 3 ? 0x527238 : 0x628d52,
              ...loc(t, 0.94, 38.7),
              3.45,
              h,
              1.85,
              yaw + angle,
              0.4,
            );
        }
      }
    }
    cube(0xb2a7a3, 0, 0.157, 45.37, 90.72, 0.112, 0.255);
    if (!river)
      b.add(
        quad,
        pavement,
        park ? 0xb9b5a7 : 0xd4d1cc,
        ...loc(0, 0.171, 42.83),
        85.55,
        5.08,
        1,
        yaw,
        -Math.PI / 2,
      );
    // Tactile walking strips follow the curb, with openings at crossings.
    for (const side of [-1, 1]) {
      cube(0xb19455, side * 20.7, 0.179, 42.54, 39.9, 0.012, 0.305);
      for (const offset of [-0.08, 0, 0.08])
        cube(0xd6b96e, side * 20.7, 0.19, 42.54 + offset, 39.9, 0.008, 0.036);
    }
    for (let k = -4; k <= 4; k++) {
      let t = k * 9.78;
      const ix = Math.floor(r() * 16),
        vert = Math.floor(r() * 16);
      if (!park && !river) {
        b.add(
          lib.shop,
          stone,
          white,
          ...loc(t, 0.17, 40.115),
          0.978,
          1,
          1,
          yaw,
        );
        cube(0x232237, t, 4.286, 40, 9.78, 1.657, 1.317);
        sign.add(...loc(t, 4.319, 40.695), 8.94, 1.365, yaw, ix, false);
        const interior = [2, 3, 0, 2, 2, 1, 0, 3, 2, 3, 3, 1, 2, 0, 1, 1][ix];
        shops.add(...loc(t, 1.711, 40.135), 9.69, 2.81, yaw, interior);
        b.add(
          quad,
          flare,
          [0xa25322, 0x7895ae, 0x7d5426, 0x365e9f][interior],
          ...loc(t, 2.415, 40.429),
          12,
          6,
          1,
          yaw,
        );
        if (k % 3 === 0 || r() > 0.63) {
          const h = 6 + r() * 8,
            alt = 5.18 + h / 2 + r() * 2;
          const pos = t + 3.24;
          cube(ink, pos, alt, 41.627, 0.467, h + 0.293, 2.63);
          for (const side of [-1, 1]) {
            sign.add(
              ...loc(pos + 0.245 * side, alt, 41.627),
              2.45,
              h,
              yaw + (side * Math.PI) / 2,
              vert,
              true,
            );
            cube(0xf6c19a, pos + 0.246 * side, alt, 42.958, 0.046, h, 0.048);
            b.add(
              quad,
              flare,
              [0xff3348, 0x1bcfff, 0xff713c, 0xff36a9][vert % 4],
              ...loc(pos + 0.53 * side, alt, 42.016),
              6,
              h * 1.62,
              1,
              yaw + (side * Math.PI) / 2,
            );
          }
        }
        // Projecting canopies and recessed entrances break up the shopfronts.
        if (ix % 3 !== 0) {
          const fabric = [0x673b3b, 0x244c50, 0x2e364b, 0x824732][ix % 4];
          cube(fabric, t, 3.22, 40.91, 9.26, 0.13, 1.61);
          cube(fabric, t, 3.085, 41.68, 9.26, 0.22, 0.075);
          cube(0xffdfad, t, 3.13, 41.38, 8.76, 0.033, 0.09);
        }
        if (r() > 0.62) {
          const floors = Math.floor(1 + r() * 2);
          for (let f = 0; f < floors; f++) {
            cube(0x292735, t, 6 + f * 3.28, 40.51, 7.84, 0.22, 1.34);
            cube(0x525365, t, 6.92 + f * 3.28, 41.11, 7.84, 0.094, 0.12);
            for (let n = -3; n <= 3; n++)
              cube(
                0x252435,
                t + n,
                6.43 + f * 3.28,
                41.11,
                0.062,
                0.955,
                0.065,
              );
          }
        }
        if (r() > 0.58)
          b.add(
            lib.vend,
            stone,
            white,
            ...loc(t - 3.85, 0.169, 40.82),
            1,
            1,
            1,
            yaw,
          );
        if (ix % 2 === 0) {
          cube(0x363944, t, 5.62, 40.72, 6.47, 0.48, 0.72);
          for (let n = -2; n <= 2; n++)
            b.add(
              quad,
              flora,
              n % 2 ? 0x528642 : 0x67955d,
              ...loc(t + n * 1.23, 5.98, 41.09),
              1.9,
              1.27,
              1,
              yaw,
            );
        }
      }
      if (k % 2 === 0) {
        const [X, , Z] = loc(t, 0, 44.136);
        if (park && k === 0) continue;
        // Keep the intersection sight lines clear below the guide signs.
        tree(b, X, Z, r, (k + a + i + j) % 3 === 0 || k === 0, Math.abs(k)===4 ? .58 : 1);
        cube(0x383647, t, 0.313, 44.116, 3.65, 0.41, 1.497);
        for (let n = 0; n < 5; n++)
          b.add(
            quad,
            flora,
            0x499440,
            ...loc(t - 1.32 + n * 0.65, 0.821, 44.13),
            1.664,
            1.5,
            1,
            yaw,
            0.14,
          );
      } else {
        b.add(lib.lamp, stone, white, ...loc(t, 0.162, 45.113), 1, 1, 1, yaw);
        b.add(
          quad,
          flare,
          0x694833,
          ...loc(t, 0.025, 48.8),
          9.6,
          6.4,
          1,
          yaw,
          -Math.PI / 2,
        );
        b.add(
          quad,
          shade,
          white,
          ...loc(t, 0.198, 45.04),
          1.22,
          1.66,
          1,
          yaw,
          -Math.PI / 2,
        );
        for (const side of [-1, 1])
          b.add(
            quad,
            flare,
            0xffbf84,
            ...loc(t, 8.395, 47.82),
            3.24,
            2,
            1,
            yaw + (side * Math.PI) / 2,
          );
      }
    }
    for (let k = -2; k <= 2; k++) {
      const t = k * 20.59;
      cube(ink, t, 5.89, 44.598, 0.141, 11.69, 0.141);
      cube(ink, t, 10.85, 44.598, 0.146, 0.191, 2.5);
      if (k === 2) continue;
      for (let n = 0; n < 3; n++)
        for (let q = 0; q < 6; q++) {
          const p = (u) =>
            loc(
              t + 20.59 * u,
              10.95 - Math.sin(u * Math.PI) * (0.799 + n * 0.479),
              43.79 + n * 0.76,
            );
          b.beam(0x171a28, p(q / 6), p((q + 1) / 6), 0.026);
        }
    }
    // Signals face approaching lanes.
    cube(ink, -41, 6.16, 49.18, 0.139, 0.159, 9.65);
    cube(ink, -41, 5.86, 52.38, 0.506, 0.877, 2.494);
    for (let n = 0; n < 3; n++)
      b.add(
        box,
        signals[1 - (a % 2)][n],
        white,
        ...loc(-41, 5.87, 51.66 + n * 0.71),
        0.543,
        0.466,
        0.497,
        yaw,
      );
  }
  const target = b.finish(scene, true);
  target.scale.set(districtScale, 1, districtScale);
  for (const child of target.children) {
    if (
      [shade, barkMat, flare, fixtures].includes(child.material) ||
      child.geometry === lib.vend
    )
      child.layers.set(1);
  }

  if (!park && !river) sign.finish(target);
  if (!park && !river) shops.finish(target);
  return target;
}
export function metropolis(scene, lib) {
  if(away)return seaside(scene,lib,{pavement,grass,palm,tree,fronts,windows});
  const { train, track, stream } = skyline(scene, lib);
  // Keep the GPU buffers alive at block crossings. Adjacent districts always
  // have different X/Z parity, so no two visible streets share the same slot.
  const slots = [
    [-1, -1],
    [-1, 0],
    [0, -1],
    [0, 0],
    [1, -1],
    [1, 0],
    [-2, 0],
  ].map(([i, j]) => {
    const batch = district(scene, lib, i, j);
    return { i, j, batch };
  });
  const waterfall = new Batch(),
    rng = seed(37);
  const rock = new T.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    fog: false,
    emissive: 0x553c54,
  });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 90; i++) {
      const x = rng() * 41;
      const h = 11 + Math.sin(x * 0.082) * 19 + rng() * 14 + (side > 0 ? 9 : 0);
      const z = -385 + rng() * 16;
      waterfall.add(
        lib["rock" + (i % 2)],
        rock,
        i % 3 ? 0x8fbaa4 : 0x99909a,
        168 + x * side,
        h / 2,
        z,
        5 + rng() * 6,
        h * 0.56,
        8,
        rng() * tau,
      );
      if (i % 2 === 0)
        tree(waterfall, 168 + x * side, z, rng, i % 8 === 0, 0.7 + rng() * 1.3);
      waterfall.add(
        quad,
        flora,
        i % 2 ? 0x145837 : 0x569845,
        168 + x * side,
        h,
        z + 5,
        6 + rng() * 9,
        6 + rng() * 8,
        1,
        rng() * 2 - 0.87,
      );
    }
    for (let i = 0; i < 54; i++) {
      const x = 168 + (rng() * 22 + 13) * side,
        z = -353 - rng() * 4;
      waterfall.add(
        lib["rock" + (i % 2)],
        rock,
        0x6a918d,
        x,
        0,
        z,
        4 + rng() * 4,
        rng() * 7 + 1,
        rng() * 6,
        rng() * tau,
      );
    }
  }
  const foam = paint(256, 512, (p) => {
    for (let i = 0; i < 1150; i++) {
      p.fillStyle = rng() > 0.7 ? "#ffffff93" : "#b3eff94a";
      const y = rng() * 512,
        h = rng() * 187,
        x = rng() * 256;
      p.fillRect(x, y, 1 + rng() * 3, h);
      p.fillRect(x, y - 512, 2, h);
    }
  });
  const cascade = new T.MeshBasicMaterial({
    map: foam,
    transparent: true,
    opacity: 0.92,
    side: T.DoubleSide,
    fog: false,
  });
  for (let i = -3; i <= 3; i++) {
    const h = 25 + Math.sin(i * 5) * 5;
    const x = 168 + i * 6.112,
      z = -351 - rng() * 2.1;
    waterfall.add(
      quad,
      cascade,
      0xe0ffff,
      x,
      h / 2,
      z,
      5.5 + rng() * 2,
      h,
      1,
      0,
      -0.078,
    );
    for (let j = 0; j < 3; j++)
      waterfall.add(
        quad,
        flare,
        0x65929f,
        x + rng() * 6,
        1.893,
        z + 3,
        12,
        6,
        1,
      );
  }
  const falls = waterfall.finish(scene);
  // Keep the falls on a single island between two bridges.
  falls.scale.set(0.565, 0.84, 0.48);
  function update(view, t, elapsed) {
    const { car: c, ix, iz, origin } = view;
    stream(view);
    const sector = (v, span) => Math.round(v / span) * span;
    const railZ = sector(c.z + origin.z + 54, block * 8) - origin.z;
    track.position.set(street(c.x), 0, railZ);
    train.position.z = railZ;
    const island =
      sector(c.z + origin.z + 2.5 * block, block * 9) - origin.z - 2.5 * block;
    falls.position.set(view.canal - 168 * 0.565, 0, island + 363 * 0.48);
    falls.visible =
      Math.abs(view.canal - c.x) < 225 && Math.abs(island - c.z) < 240;
    const phase = (elapsed + 12) / 9;
    for (let i = 0; i < 2; i++) {
      const stop = Math.floor(phase) % 2 === i;
      const active = stop ? 0 : phase % 1 > 0.86 ? 1 : 2;
      signals[i].forEach((m, n) =>
        m.color.setHex(
          n === active ? [0xff1841, 0xffbd17, 0x00ffac][n] : 0x30373e,
        ),
      );
    }
    train.position.x =
      t * 16 + 37 + sector(c.x + origin.x - t * 16 - 37, 870) - origin.x;
    foam.offset.y = t * 0.73;
    for (const { batch } of slots) batch.visible = false;
    for (let a = ix - 1; a <= ix; a++)
      for (let b = iz - 1; b <= iz; b++) {
        const kind = districtType(a, b);
        const slot =
          kind === "canal"
            ? 4 + ((b + 1) & 1)
            : kind === "garden"
              ? 6
              : ((a + 1) & 1) * 2 + ((b + 1) & 1);
        const { batch, i, j } = slots[slot];
        batch.visible = true;
        batch.position.set(
          (a + .5 - (i + .5) * districtScale) * block - origin.x,
          0,
          (b + .5 - (j + .5) * districtScale) * block - origin.z,
        );
      }
  }
  update.cull = (camera, economical) => cullBatches(scene, camera, economical);
  return update;
}
