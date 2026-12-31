import * as T from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Sweep transverse sections along Z, with the nose at negative Z.
// Baking by material keeps each finish to one draw call per vehicle.
const colors = {
  body: 0xffffff,
  rim: 0x555b67,
  alloy: 0xaeb5bd,
  bronze: 0xcb8647,
  tire: 0x141419,
  brake: 0xd0180e,
  carbon: 0x191c23,
  trim: 0x414553,
  black: 0x090b10,
  glass: 0x192538,
  silver: 0xcbd3d9,
  red: 0xff243c,
  ice: 0xc8eaff,
  gold: 0xff8621,
};
function assembly(simple) {
  const parts = new Map();
  function add(key, geo) {
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(geo.index ? geo.toNonIndexed() : geo);
  }
  function panel(key, x, y, z, w, h, d, bevel = 0, rx = 0, ry = 0, rz = 0) {
    const shape =
      bevel && !simple
        ? new RoundedBoxGeometry(w, h, d, 1, bevel)
        : new T.BoxGeometry(w, h, d);
    add(key, shape.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z));
  }
  function link(key, a, b, r) {
    const line = new T.Vector3(...b).sub(new T.Vector3(...a));
    const tube = new T.CylinderGeometry(r, r, line.length(), simple ? 4 : 8);
    tube.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        line.normalize(),
      ),
    );
    add(key, tube.translate(...a.map((x, i) => (x + b[i]) / 2)));
  }
  function surface(key, rows, flip = false) {
    const n = rows[0].length,
      indices = [];
    for (let j = 1; j < rows.length; j++)
      for (let i = 1; i < n; i++) {
        const a = (j - 1) * n + i - 1;
        indices.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(rows.flat(2), 3));
    geo.setIndex(flip ? indices.reverse() : indices);
    geo.computeVertexNormals();
    add(key, geo);
  }
  function finish() {
    const pos = [],
      norm = [],
      tint = [],
      ranges = {};
    for (const [key, geos] of parts) {
      const start = pos.length / 3;
      const color = new T.Color(colors[key]).multiplyScalar(
        key === "red" ? 2.7 : key === "ice" ? 4.3 : 1,
      );
      for (const g of geos) {
        const { position, normal } = g.attributes;
        for (let i = 0; i < position.array.length; i++) {
          pos.push(position.array[i]);
          norm.push(normal.array[i]);
        }
        for (let i = 0; i < position.count; i++)
          tint.push(color.r, color.g, color.b);
      }
      ranges[key] = [start, pos.length / 3 - start];
    }
    const geometry = new T.BufferGeometry();
    for (const [key, data] of Object.entries({
      position: pos,
      normal: norm,
      color: tint,
    }))
      geometry.setAttribute(key, new T.Float32BufferAttribute(data, 3));
    geometry.userData.parts = ranges;
    return geometry;
  }
  return { panel, link, add, surface, finish };
}

const mix = (a, b, t) => a + (b - a) * t;
const unit = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => unit(t) ** 2 * (3 - 2 * unit(t));
const sides = [-1, 1];
// Axial distances run from the inboard face to the outer bead.
export function formulaWheel(style, compound) {
  const {add, finish} = assembly(false);
  const profile = [[.21,-.15],[.24,-.16],[.31,-.16],[.34,-.153],[.357,-.14],[.362,-.119]];
  const grooves = [4,2,0][compound];
  for(let i=0;i<grooves;i++){
    const x = .048*(i-(grooves-1)/2);
    profile.push([.364,x-.005],[.355,x-.003],[.355,x+.003],[.364,x+.005]);
  }
  profile.push([.362,.119],[.357,.14],[.34,.153],[.318,.16],[.247,.16],[.226,.155],[.21,.15],[.21,-.15]);
  add("tire",new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64).rotateZ(-Math.PI/2));
  function disc(key,x,r,d,n=56){
    add(key,new T.CylinderGeometry(r,r,d,n).rotateZ(Math.PI/2).translate(x,0,0));
  }
  function lip(key,x,r,t){
    add(key,new T.TorusGeometry(r,t,6,64).rotateY(Math.PI/2).translate(x,0,0));
  }
  disc("black",-.08,.219,.13);
  disc("trim",.081,.174,.022);
  disc("carbon",.096,.091,.018);
  for(const r of [.102,.132,.165])lip("carbon",.092,r,.0016);
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16;
    for(const r of [.118,.151]){
      add("black",new T.CircleGeometry(.004,6).rotateY(Math.PI/2)
        .translate(.093,r*Math.sin(a+r),r*Math.cos(a+r)));
    }
  }
  lip("rim",.145,.217,.013);
  lip("trim",.155,.225,.003);
  lip("carbon",.156,.234,.003);
  const count=[14,5,7,10][style];
  for(let i=0;i<count;i++){
    const a=2*Math.PI*i/count;
    for(const sweep of style===2?[-.14,.14]:[style === 0 ? .22 : 0]){
      const spoke=new T.BoxGeometry(.018,.181,style===1?.037:.016);
      const pos=spoke.attributes.position;
      for(let j=0;j<pos.count;j++){
        const outer=pos.getY(j)>0;
        pos.setXYZ(j, pos.getX(j)+(outer ? .148 : .134),pos.getY(j)+.13,
          pos.getZ(j)*(outer ? .74 : 1.25)+(outer?sweep*.17:0));
      }
      spoke.computeVertexNormals();
      add("rim",spoke.rotateX(a));
    }
  }
  disc("rim",.13,.064,.035);
  disc("black",.151,.05,.014);
  disc("alloy",.162,.037,.024,12);
  disc("black",.176,.024,.006);
  lip("trim",.179,.022,.003);
  return finish();
}

function formulaBody(){
  const {panel,link,add,surface,finish}=assembly(false);
  function loft(key,rows){
    // Interpolate section centres and radii separately to fair the bodywork.
    const curve = new T.CatmullRomCurve3(rows.map(([z,x,y])=>new T.Vector3(x,y,z)));
    const size = new T.CatmullRomCurve3(rows.map(([, , ,w,h])=>new T.Vector3(w,h,0)));
    const sections = curve.getPoints((rows.length-1)*5);
    const radii = size.getPoints(sections.length-1);
    surface(key,sections.map(({x,y,z},j)=>Array.from({length:25},(_,i)=>{
      const {x:w,y:h}=radii[j];
      const a=i*Math.PI/12;
      return [x+w*Math.cos(a),y+h*Math.sin(a),z];
    })),true);
  }
  function oval(key,x,y,z,w,h,d){
    add(key,new T.SphereGeometry(1,28,16).scale(w,h,d).translate(x,y,z));
  }
  // Low nose, survival cell and narrowing engine cover.
  loft("body",[[-2.76,0,.226,.015,.012],[-2.67,0,.242,.115,.064],
    [-2.19,0,.31,.146,.107],[-1.46,0,.427,.224,.157],[-.84,0,.44,.313,.224],
    [-.25,0,.4,.353,.263],[.44,0,.41,.356,.282],[1.75,0,.32,.147,.173],[2.24,0,.305,.02,.04]]);
  loft("carbon",[[.19,0,.546,.168,.09],[.42,0,.688,.193,.339],[.68,0,.652,.213,.32],[1.42,0,.478,.155,.222],[2,0,.41,.078,.073]]);
  oval("carbon",0,.894,.395,.139,.103,.104);
  oval("black",0,.631,-.09,.263,.09,.447);
  oval("trim",0,.767,.016,.144,.157,.16);
  oval("glass",0,.788,-.078,.148,.061,.117);
  oval("body",0,.855,.016,.122,.075,.136);
  link("carbon",[0,.628,-.569],[0,.86,-.44],.023);
  for(let i=0;i<24;i++){
    const point=j=>[.267*Math.sin(j*Math.PI/24),.859,-.44*Math.cos(j*Math.PI/24)];
    for(const side of [-1,1])link("carbon",point(i).map((n,k)=>k?n:n*side),point(i+1).map((n,k)=>k?n:n*side),.023);
  }
  panel("carbon",0,.087,.474,1.52,.065,2.23,.03);
  for(const side of sides){
    loft("body",[[-.565,side*.47,.36,.195,.123],[-.4,side*.47,.348,.287,.205],
      [.15,side*.425,.34,.323,.243],[.68,side*.37,.306,.273,.191],[1.45,side*.22,.218,.103,.08]]);
    oval("carbon",side*.47,.36,-.563,.2,.125,.033);
    oval("black",side*.47,.365,-.586,.176,.093,.021);
    loft("carbon",[[-.49,side*.467,.241,.131,.029],[-.25,side*.455,.217,.243,.084],
      [.19,side*.422,.211,.29,.124],[.75,side*.369,.195,.234,.079],[1.42,side*.22,.188,.092,.041]]);
    link("carbon",[side*.268,.86,.007],[side*.27,.607,.302],.035);
    link("carbon",[side*.26,.596,-.43],[side*.549,.665,-.385],.013);
    panel("body",side*.562,.68,-.38,.185,.068,.091,.026);
    panel("ice",side*.56,.684,-.33,.134,.042,.01,.005);
    link("silver",[side*.27,.531,-.48],[side*.182,.435,-1.735],.009);
    link("carbon",[side*.76,.143,-.595],[side*.76,.143,1.327],.022);
    loft("carbon",[[-2.756,side*.956,.081,.009,.014],[-2.55,side*.956,.134,.014,.077],
      [-2.29,side*.956,.193,.014,.129],[-2.215,side*.956,.201,.009,.107]]);
    loft("carbon",[[-.59,side*.603,.139,.145,.038],[-.05,side*.633,.159,.133,.061],
      [.55,side*.58,.153,.171,.049],[1.35,side*.382,.135,.125,.033]]);
    panel("carbon",side*.491,.818,2.242,.035,.416,.426,.015);
    link("carbon",[side*.115,.302,1.885],[side*.116,.742,2.235],.039);
    for(const z of [-1.78,1.78]){
      for(const y of [.215,.455])for(const end of [-.32,.32])
        link("carbon",[side*.15,y,z+end],[side*.822,y+.032,z],.024);
      link("trim",[side*.16,.55,z-.16],[side*.774,.26,z],.021);
    }
    for(let i=0;i<7;i++)panel("trim",side*.47,.573-i*.004,.058+i*.06,.183,.013,.025,.005,0,side*.25);
    for(let i=0;i<4;i++)panel("carbon",side*(.09+i*.13),.132,1.988,.016,.165,.688,.004,-.15);
  }
  // Cambered multi-element wings, swept back at the tips.
  function wing(key,y,z,span,chord,rise,sweep){
    const rows=[];
    for(let i=-16;i<=16;i++){
      const u=i/16, tip=u*u;
      rows.push(Array.from({length:21},(_,j)=>{
        const a=j*Math.PI/10, t=(1-Math.cos(a))/2;
        return [span*u,y+.035*tip+rise*t*t+.014*Math.sin(a)*(1.4-t),
          z+sweep*tip+chord*t];
      }));
    }
    surface(key,rows);
  }
  for(let j=0;j<4;j++) wing(j===2?"body":"carbon",.079+j*.042,-2.768+j*.102,.962,.159,.035,.075);
  wing("carbon",.735,2.035,.493,.366,.123,.024);
  wing("body",.846,2.273,.493,.179,.102,.024);
  panel("red",0,.225,2.302,.09,.137,.055,.01);
  for(const [key,r,z] of [["silver",.068,2.295],["black",.054,2.309]])
    add(key,new T.CylinderGeometry(r,r,.215,32).rotateX(Math.PI/2).translate(0,.428,z));
  return finish();
}
export function coachwork(v, simple = false) {
  if(v.formula)return formulaBody();
  const { panel, link, add, surface, finish } = assembly(simple);
  const {
    nose,
    deck,
    belt,
    height,
    radius: r,
    windshield: a,
    roof: b,
    pillar: c,
    rear: d,
  } = v;
  const L = v.length / 2,
    W = v.width / 2,
    axle = v.base / 2;
  const curve = v.round ? 1.28 : v.boxy ? 0.52 : 1;
  const width = (z) =>
    W -
    0.034 * Math.cos(((z / axle) * Math.PI) / 2) ** 2 -
    curve *
      (0.105 * smooth((-z - L + 0.66) / 0.66) +
        0.075 * smooth((z - L + 0.59) / 0.59));
  const line = (z) =>
    belt +
    (nose - belt) * smooth((a - z) / (a + L)) +
    (deck - belt) * smooth((z - c) / (L - c));
  const fender = (z) =>
    Math.max(0, 1 - ((Math.abs(z) - axle) / 0.83) ** 2) ** 2;
  const arch = r + 0.047;
  const stations = new Set([-L, L]);
  for (let i = 1; i <= (simple ? 22 : 48); i++)
    stations.add(-L + (2 * L * i) / (simple ? 23 : 49));
  for (const s of sides) {
    for (let i = 0; i <= 16; i++)
      stations.add(s * axle + arch * Math.cos((i * Math.PI) / 16));
    for (const end of sides) stations.add(s * axle + end * (arch + 0.023));
  }
  for (const s of sides)
    for (const gap of [0.02, 0.06, 0.12, 0.18, 0.26, 0.36])
      stations.add(s * (L - gap));
  const zs = [...stations].sort((l, h) => l - h);
  function section(s, z) {
    const offset = Math.abs(Math.abs(z) - axle);
    const cut = offset <= arch + 0.0001;
    const y = cut ? r + Math.sqrt(Math.max(0, arch ** 2 - offset ** 2)) : 0.162;
    const h = line(z),
      w = width(z) * s,
      f = fender(z);
    const shoulder = Math.max(
      h - 0.014 + f * (v.round ? 0.056 : 0.029),
      y + 0.045,
    );
    return [
      [0, z>a+.18 && z<c ? .32 : h, z],
      [w * 0.52, z>a+.18 && z<c ? .32 : h - 0.006, z],
      [w * 0.73, h - 0.025, z],
      [w * 0.84, shoulder, z],
      [w * 0.935, shoulder - 0.019, z],
      [w * 0.98, Math.max(shoulder - 0.071, y + 0.02), z],
      [w, Math.max(shoulder - 0.12, y + 0.01), z],
      [w * 0.993, Math.max(shoulder - 0.143, y + 0.008), z],
      [w * (cut ? 1 : 0.978), mix(shoulder, y, 0.65), z],
      [w * (cut ? 1 : 0.961), y, z],
      [w * 0.74, y, z],
    ];
  }
  for (const s of sides) {
    surface(
      "body",
      zs.map((z) => section(s, z)),
      s < 0,
    );
    for (const sign of sides) {
      const z = sign * L;
      const profile = section(s, z).slice(0, -1);
      surface(
        "body",
        [0, 0.05, 0.19, 0.41, 0.54, 0.58, 0.75, 0.91, 1].map((t) =>
          profile.map(([x, y]) => [x, mix(y, 0.16, t), z]),
        ),
        sign * s < 0,
      );
    }
  }
  panel("carbon", 0, 0.18, 0, W * 1.52, 0.112, v.length - 0.06, 0.04);
  if(simple){
    panel("black",0,.355,(a+c)*.5,1.37,.093,c-a);
    panel("trim",0,belt-.045,a+.199,1.4,.176,.358);
    panel("black",0,belt-.127,c-.04,1.34,.241,.128);
  }
  // Roof, windscreen, rear glass and roof rails follow the same curve.
  const shoulderWidth = (z) => Math.abs(width(z)) * 0.862;
  const topWidth = W * (v.boxy ? 0.756 : v.mid ? 0.716 : 0.73);
  const roofAt = (z) => {
    const t = unit((z - a) / (b - a)),
      u = unit((d - z) / (d - c));
    const f = Math.min(t, u);
    const h = mix(
      line(z) - 0.022,
      height,
      f + (v.round ? 0.34 : 0.16) * f * (1 - f),
    );
    const crown =
      z >= b && z <= c ? 0.039 * Math.sin((Math.PI * (z - b)) / (c - b)) : 0;
    return [mix(shoulderWidth(z), topWidth, Math.min(t, u)), h + crown - 0.032];
  };
  function top(s, z, t, lift = 0) {
    const [w, y] = roofAt(z);
    return [w * t * s, y + 0.052 * (1 - t * t) + lift, z];
  }
  for (const s of sides) {
    for (const [start, end, key] of [
      [a, b, "glass"],
      [b, c, v.mid ? "carbon" : "body"],
      [c, d, "glass"],
    ]) {
      const rows = Array.from({ length: simple ? 4 : 10 }, (_, i) =>
        mix(start, end, i / (simple ? 3 : 9)),
      );
      surface(
        key,
        rows.map((z) => [0, 0.35, 0.63, 0.85, 1].map((t) => top(s, z, t))),
        s < 0,
      );
      const edge = rows.map((z) => [
        top(s, z, start === c && !v.hatch ? 0.78 : 0.94, 0.008),
        top(s, z, 1, 0.008),
        [s * shoulderWidth(z), line(z) - 0.042, z],
      ]);
      // The vertical sides are glazing, framed with separate pillars.
      surface(
        start === c && !v.hatch ? "body" : "glass",
        edge.map(([, outer, base]) => [outer, base]),
        s < 0,
      );
      surface(
        v.mid ? "carbon" : "body",
        edge.map(([inner, outer]) => [inner, outer]),
        s < 0,
      );
    }
    link(
      v.mid ? "carbon" : "body",
      [s * shoulderWidth(c + 0.135), line(c) - 0.023, c + 0.135],
      top(s, c, 1),
      0.041,
    );
    const door = v.doors === 4 ? 0.04 : Math.min(0.53, c - 0.038);
    const post = (z) =>
      link(
        "black",
        [s * shoulderWidth(z), line(z) - 0.024, z],
        top(s, z, 1.01),
        0.036,
      );
    post(door);
    if (v.hatch) post(c - 0.1);
    for (const [l, h] of [
      [a, b],
      [b, c],
      [c, d],
    ]) {
      link(
        "trim",
        [s * shoulderWidth(l), line(l) - 0.01, l],
        [s * shoulderWidth(h), line(h) - 0.01, h],
        0.016,
      );
    }
    // Wing mirrors, rocker blades and door hardware.
    const mz = a + 0.28;
    link(
      "carbon",
      [s * W * 0.84, belt + 0.015, mz],
      [s * (W + 0.048), belt + 0.074, mz - 0.045],
      0.025,
    );
    panel(
      "body",
      s * (W + 0.073),
      belt + 0.094,
      mz - 0.06,
      0.213,
      0.106,
      0.142,
      0.048,
      0,
      -s * 0.27,
    );
    if (!simple) {
      panel(
        "silver",
        s * (W + 0.073),
        belt + 0.098,
        mz + 0.009,
        0.164,
        0.067,
        0.009,
        0.004,
        0,
        -s * 0.27,
      );
      for (const z of v.doors === 4 ? [door - 0.13, 0.819] : [door - 0.13]) {
        panel(
          "carbon",
          s * (width(z) - 0.005),
          line(z) - 0.159,
          z,
          0.021,
          0.047,
          0.174,
          0.01,
        );
        panel(
          "silver",
          s * width(z),
          line(z) - 0.147,
          z,
          0.023,
          0.023,
          0.145,
          0.009,
        );
      }
      for (const z of [Math.max(a + 0.064, -axle + arch + 0.04), door]) {
        link(
          "trim",
          [s * (width(z) - 0.006), line(z) - 0.109, z],
          [s * (width(z) - 0.011), 0.223, z],
          0.006,
        );
      }
    }
    panel(
      "body",
      s * (W - 0.056),
      0.194,
      0,
      0.119,
      0.126,
      v.base - arch * 2 - 0.025,
      0.035,
    );
    panel(
      "carbon",
      s * (W - 0.052),
      0.129,
      0,
      0.159,
      0.041,
      v.base - arch * 2,
      0.014,
    );
    if (v.mid || v.id === "fd" || v.id === "r35") {
      const z = v.mid ? axle - arch - 0.18 : -axle + arch + 0.158;
      panel(
        "carbon",
        s * (width(z) - 0.01),
        0.533,
        z,
        0.039,
        0.33,
        0.211,
        0.02,
        v.mid ? 0.34 : -0.39,
      );
      panel("trim", s * (width(z) + 0.011), 0.54, z, 0.009, 0.035, 0.174);
    }
    if (v.panda)
      panel("carbon", s * W, 0.353, 0, 0.025, 0.31, v.base - arch * 2);
  }
  panel("black", 0, 0.266, L - 0.04, 1.67 * width(L), 0.217, 0.122, 0.052);
  panel("trim", 0, 0.146, L - 0.05, 1.55 * width(L), 0.056, 0.183, 0.023);
  if (!simple)
    for (const x of [-0.37, -0.25, 0.25, 0.37])
      panel("carbon", x, 0.181, L + 0.015, 0.02, 0.128, 0.205, 0.008, -0.16);
  for (const x of v.pipe) {
    const radius = v.pipe.length === 1 ? 0.093 : 0.059;
    for (const [key, size, len] of [
      ["silver", radius, 0.164],
      ["black", radius * 0.83, 0.176],
    ]) {
      add(
        key,
        new T.CylinderGeometry(size, size, len, simple ? 9 : 24)
          .rotateX(Math.PI / 2)
          .translate(x, 0.273, L + 0.013),
      );
    }
  }
  // Recessed number plate, trunk shut line and center brake light.
  panel("carbon", 0, 0.499, L + 0.038, 0.521, 0.221, 0.035, 0.014);
  panel("trim", 0, 0.621, L + 0.01, 0.496, 0.025, 0.026, 0.008);
  if (!simple) {
    panel("silver", 0, deck - 0.124, L + 0.029, 0.085, 0.037, 0.016, 0.006);
    panel("red", 0, deck - 0.055, L + 0.019, 0.295, 0.016, 0.012);
    panel("trim", 0, 0.374, L, 0.969, 0.009, 0.009);
  }
  // Projecting bumper lips, fender reflectors and the trunk panel gap.
  for (const s of sides) {
    for (const sign of sides) {
      const end = sign * L;
      const bumperHeight = sign < 0 ? Math.min(0.49, nose - 0.226) : 0.61;
      panel(
        v.panda ? "carbon" : "body",
        s * width(end) * 0.486,
        bumperHeight - 0.112,
        end - 0.058 * sign,
        width(end) * 0.98,
        0.224,
        0.18,
        0.045,
      );
      panel(
        "trim",
        s * width(end) * 0.491,
        bumperHeight,
        end + 0.011 * sign,
        width(end) * 0.96,
        0.009,
        0.016,
      );
    }
    if (!simple) {
      panel(
        "trim",
        s * 0.362,
        (deck + 0.558) * 0.5,
        L + 0.005,
        0.01,
        deck - 0.666,
        0.015,
        0.004,
        0,
        0,
        -s * 0.19,
      );
      panel(
        "carbon",
        s * (width(L - 0.31) + 0.002),
        0.392,
        L - 0.31,
        0.022,
        0.045,
        0.172,
        0.008,
      );
      panel(
        "gold",
        s * (width(-L + 0.34) + 0.001),
        nose - 0.112,
        -L + 0.34,
        0.019,
        0.036,
        0.105,
        0.008,
      );
    }
  }
  const lampY = deck - 0.17;
  const front = width(-L);
  panel("carbon", 0, 0.133, -L, front * 1.95, 0.055, 0.22, 0.019);
  panel("black", 0, 0.331, -L - 0.035, 0.87, 0.223, 0.055, 0.026);
  if (!simple)
    for (let i = -2; i <= 2; i++)
      panel("trim", 0, 0.33 + i * 0.037, -L - 0.065, 0.776, 0.009, 0.011);
  if (v.scoop) {
    panel("body", 0, belt + 0.03, -1.52, 0.622, 0.12, 0.46, 0.048, -0.12);
    panel("black", 0, belt + 0.036, -1.752, 0.538, 0.059, 0.025, 0.011);
  }
  const roundLamp = (x, y, z, rad, lit) => {
    const depth = z > 0 ? 1 : -1;
    for (const [key, f, offset] of [
      ["carbon", 1.18, 0.016],
      [lit, 1, 0.031],
      ["black", 0.69, 0.035],
      [lit, 0.5, 0.04],
    ]) {
      add(
        key,
        new T.CylinderGeometry(rad * f, rad * f, 0.019, simple ? 10 : 28)
          .rotateX(Math.PI / 2)
          .translate(x, y, z + depth * offset),
      );
    }
  };
  for (const s of sides) {
    const x = s * front * 0.708;
    panel("carbon", x, 0.333, -L - 0.035, 0.244, 0.195, 0.039, 0.019);
    if (!simple) {
      for (let i = 0; i < 3; i++)
        panel("trim", x, 0.28 + i * 0.053, -L - 0.064, 0.194, 0.015, 0.018);
      link(
        "trim",
        [s * front * 0.54, nose, -L],
        [s * W * 0.486, belt + 0.003, a],
        0.006,
      );
    }
    if (v.oval) {
      for (const [key, radius, offset] of [
        ["carbon", 0.17, 0],
        ["ice", 0.135, 0.011],
        ["glass", 0.108, 0.022],
        ["ice", 0.054, 0.031],
      ])
        add(
          key,
          new T.CylinderGeometry(radius, radius, 0.04, 28)
            .rotateX(-0.81)
            .translate(s * 0.642, nose + 0.012 + offset, -L + 0.157 - offset),
        );
    } else if (v.pop) {
      panel(
        "body",
        x,
        nose + 0.087,
        -L + 0.292,
        0.32,
        0.167,
        0.264,
        0.019,
        -0.19,
      );
      panel("black", x, nose + 0.087, -L + 0.159, 0.31, 0.146, 0.035, 0.014);
      panel("ice", x, nose + 0.087, -L + 0.137, 0.249, 0.094, 0.022, 0.011);
      panel("gold", x, nose - 0.122, -L - 0.012, 0.217, 0.045, 0.029);
    } else {
      const tilt = s * (v.boxy ? 0.043 : 0.225);
      panel(
        "glass",
        x,
        nose - 0.127,
        -L - 0.032,
        0.387,
        0.151,
        0.067,
        0.027,
        0,
        0,
        tilt,
      );
      panel(
        "ice",
        x,
        nose - 0.166,
        -L - 0.075,
        0.337,
        0.023,
        0.012,
        0.006,
        0,
        0,
        tilt,
      );
      for (const delta of [-0.083, 0.048])
        roundLamp(
          x + s * delta,
          nose - 0.11 + delta * tilt * s,
          -L - 0.061,
          0.045,
          "ice",
        );
      panel("gold", x + s * 0.164, nose - 0.1, -L - 0.065, 0.022, 0.066, 0.018);
      panel(
        "black",
        s * 0.197,
        nose - 0.143,
        -L - 0.038,
        0.394,
        0.121,
        0.031,
        0.013,
      );
    }
    const t = s * width(L) * 0.697;
    if (["rings", "quad", "rotary"].includes(v.lights)) {
      const count = v.lights === "quad" ? 4 : 2;
      if (v.lights !== "rings")
        panel("black", t, lampY, L, 0.513, 0.169, 0.042, 0.021);
      if (v.lights === "rotary")
        panel("black", 0, lampY, L, 0.828, 0.167, 0.023);
      for (let i = 0; i < count; i++) {
        const radius =
          count === 4 ? 0.049 : i === 0 && v.id === "r34" ? 0.072 : 0.09;
        roundLamp(
          t + s * (i - (count - 1) / 2) * (count === 4 ? 0.114 : 0.215),
          lampY,
          L + 0.012,
          radius,
          "red",
        );
      }
    } else if (v.lights === "triple") {
      panel("carbon", s * 0.428, lampY, L, 0.86, 0.252, 0.054, 0.022);
      for (let i = -1; i <= 1; i++) {
        const xx = t + s * i * 0.124;
        panel(
          "red",
          xx,
          lampY,
          L + 0.039,
          0.065,
          0.196,
          0.034,
          0.013,
          0,
          0,
          -s * 0.21,
        );
      }
    } else if (v.lights === "hatch") {
      panel("carbon", t, lampY, L, 0.365, 0.202, 0.039, 0.017);
      for (let i = -1; i <= 1; i++)
        panel(
          i ? "red" : "ice",
          t,
          lampY + i * 0.056,
          L + 0.025,
          0.324,
          0.042,
          0.019,
        );
    } else if (v.lights === "evo") {
      panel("trim", t, lampY, L, 0.434, 0.185, 0.033, 0.015);
      for (const dx of [-0.11, 0, 0.11])
        roundLamp(t + dx, lampY, L + 0.01, 0.051, "red");
    } else {
      const bar = ["strip", "wrap", "retro"].includes(v.lights);
      const tilt = s * (bar ? 0 : v.lights === "blade" ? 0.157 : 0.064);
      panel("black", t, lampY, L, 0.452, 0.139, 0.037, 0.016, 0, 0, tilt);
      if (bar) panel("black", s * 0.22, lampY, L, 0.44, 0.123, 0.029);
      if (bar)
        panel("red", s * 0.22, lampY + 0.024, L + 0.024, 0.44, 0.029, 0.021);
      panel(
        "red",
        t,
        lampY + 0.024,
        L + 0.025,
        0.423,
        0.032,
        0.018,
        0.008,
        0,
        0,
        tilt,
      );
      panel(
        "red",
        t + s * 0.072,
        lampY - 0.026,
        L + 0.026,
        0.28,
        0.024,
        0.014,
        0.006,
        0,
        0,
        tilt,
      );
      if (v.lights === "split")
        panel("red", t + s * 0.19, lampY, L + 0.027, 0.036, 0.061, 0.018);
    }
    panel("red", s * width(L) * 0.817, 0.421, L + 0.039, 0.147, 0.021, 0.022);
    if (v.wing) {
      const high = v.hatch ? height - 0.032 : deck;
      const z = v.hatch ? c + 0.146 : L - 0.154;
      const race = v.id === "gt3";
      const px = race ? 0.424 : W * (v.id === "a80" ? 0.82 : 0.72);
      panel(
        race ? "carbon" : "body",
        s * px,
        high + v.wing * 0.5 - 0.012,
        z - 0.029,
        0.066,
        v.wing + 0.075,
        0.195,
        0.014,
        0,
        0,
        -s * (v.id === "a80" ? 0.314 : 0.047),
      );
      if (v.wing > 0.18 && v.id !== "a80")
        panel(
          "carbon",
          s * W * 0.965,
          high + v.wing,
          z,
          0.024,
          0.122,
          0.335,
          0.01,
          -0.11,
        );
    }
  }
  if (v.wing) {
    const high = v.hatch ? height - 0.032 : deck;
    const z = v.hatch ? c + 0.146 : L - 0.154;
    panel(
      v.id === "gt3" ? "carbon" : "body",
      0,
      high + v.wing,
      z,
      W * 1.94,
      0.061,
      0.289,
      0.024,
      -0.098,
    );
    panel(
      "carbon",
      0,
      high + v.wing + 0.033,
      z + 0.124,
      W * 1.91,
      0.016,
      0.045,
    );
  }
  if (v.id === "gt3")
    for (let i = 0; i < 8; i++)
      panel(
        "carbon",
        0,
        line(d + 0.04 + i * 0.054) + 0.006,
        d + 0.04 + i * 0.054,
        0.94,
        0.015,
        0.025,
      );
  if(!simple){
    // Bucket seats and padded dashboard below the glass.
    panel("carbon",0,belt-.039,a+.28,W*1.48,.107,.38,.042);
    for(const s of sides){
      const sx=s*W*.389,sz=(b+c)*.5+.15;
      panel("black",sx,belt-.06,sz,.438,.537,.123,.059,.17);
      panel("trim",sx,belt+.194,sz+.032,.235,.172,.122,.045);
      for(const edge of sides)
        panel("carbon",sx+edge*.189,belt-.04,sz-.043,.074,.429,.173,.034,.19);
      if(v.id==="mustang"){
        // Twin satin racing bands run up the long hood and over the fastback.
        const hood=Array.from({length:22},(_,i)=>{
          const z=mix(-L+.061,a,i/21);
          return [.021,.181].map(x=>[x*s,line(z)+.008,z]);
        });
        surface("carbon",hood,s<0);
        surface("carbon",Array.from({length:14},(_,i)=>{
          const z=mix(b,c,i/13);
          return [.021,.181].map(x=>top(s,z,x/roofAt(z)[0],.005));
        }),s<0);
      }
      if(v.id==="gt3"){
        for(let j=0;j<5;j++){
          const z=-axle-.07+j*.042;
          panel("carbon",s*width(z)*.856,line(z)+fender(z)*.056-.012,z,.113,.022,.021,.006);
        }
      }
      if(v.id==="r34" || v.id==="sti"){
        // Squared rocker extensions, vented front arches and a lower splitter.
        panel("carbon",s*(W-.028),.119,0,.101,.05,v.base-arch*2,.017);
        for(let j=0;j<3;j++){
          const z=-axle+arch+.077+.042*j;
          panel("trim",s*(width(z)-.006),belt-.225,z,.03,.139,.021,.006,-.24);
        }
      }
      if(v.id==="ek9")panel("red",s*(W-.033),.227,0,.023,.019,v.base-arch*2);
      if(v.id==="fd"){
        const z=-axle+.08;
        panel("carbon",s*.342,line(z)+.006,z,.189,.017,.296,.008,-.14);
        for(let j=0;j<4;j++)panel("trim",s*.342,line(z)+.012+j*.008,z-.1+j*.06,.171,.012,.021);
      }
    }
    add("black",new T.TorusGeometry(.155,.015,8,32).rotateX(-.38).translate(-W*.389,belt+.04,a+.522));
  }
  const geometry = finish();
  // Roll the leading and trailing edges into the fenders. Correct the normals
  // with the inverse transpose of the same deformation for continuous highlights.
  const { position, normal } = geometry.attributes;
  const dir = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const sign = Math.sign(z),
      t = unit((Math.abs(z) - L + 0.55) / 0.55);
    if (t <= 0) continue;
    const endHeight = sign > 0 ? deck : nose;
    const radius =
      (v.round ? 0.32 : v.boxy ? 0.164 : 0.24) * (sign > 0 ? 0.8 : 1);
    const side = radius * (x / W) ** 4;
    const top = Math.min(0.115, Math.max(0, y - endHeight + 0.115));
    const inset = Math.max(0, 0.39 - y);
    const bottom = Math.max(0, 0.205 - y);
    const shoulder = sign > 0 ? 2.3 : 4.5;
    const dz = side + shoulder * top ** 2 + inset ** 2 * 0.77 + bottom * 0.35;
    const weight = smooth(t);
    const slope = Math.max(0.22, 1 - (dz * 6 * t * (1 - t)) / 0.55);
    position.setZ(i, z - sign * weight * dz);
    dir.fromBufferAttribute(normal, i);
    dir.z /= slope;
    dir.x += (sign * weight * dir.z * radius * 4 * x ** 3) / W ** 4;
    dir.y +=
      sign *
      weight *
      dir.z *
      ((top < 0.115 ? 2 * shoulder * top : 0) -
        1.54 * inset -
        (bottom > 0 ? 0.35 : 0));
    dir.normalize();
    normal.setXYZ(i, dir.x, dir.y, dir.z);
  }
  return geometry;
}

// Build tire, brake disc and alloy spokes in local wheel space (axle X).
export function alloyWheel(v,compound=0) {
  const { add, panel, finish } = assembly(false);
  const classic = ["ae86", "ek9"].includes(v.id);
  const bronze = v.id === "sti" || v.id === "fd";
  const split = ["r35", "gt3", "evo", "mustang", "s15"].includes(v.id);
  const count = classic ? 8 : bronze ? 10 : v.id === "r34" ? 6 : 5;
  const finishKey = bronze ? "bronze" : v.id === "ae86" ? "rim" : "alloy";
  const ring = classic ? 0.241 : 0.282;
  function disc(key, x, r, d) {
    add(
      key,
      new T.CylinderGeometry(r, r, d, 40)
        .rotateZ(Math.PI / 2)
        .translate(x, 0, 0),
    );
  }
  function hoop(key, x, r, t) {
    add(
      key,
      new T.TorusGeometry(r, t, 6, 44).rotateY(Math.PI / 2).translate(x, 0, 0),
    );
  }
  const grooves=[4,2,0][compound];
  disc("tire", -.008,.353,.281);
  const band=.281/(grooves+1);
  for(let i=0;i<=grooves;i++)disc("tire",-.1485+band*(i+.5),.364,band-.005);
  if(compound)hoop(compound===2?"red":"silver",.158,.323,.005);
  hoop("tire", 0.124, 0.33, 0.034);
  hoop("tire", 0.129, ring + 0.031, 0.03);
  disc("black", 0.146, ring, 0.016);
  hoop(finishKey, 0.159, ring, 0.011);
  hoop("rim", 0.157, ring - 0.021, 0.007);
  disc("rim", 0.151, ring - 0.049, 0.016);
  hoop("trim", 0.159, ring - 0.062, 0.008);
  disc("carbon", 0.163, 0.11, 0.012);
  panel("brake", 0.17, 0.021, ring - 0.087, 0.018, 0.172, 0.071, 0.009);
  for (let j = 0; j < count; j++) {
    const theta = (j * 2 * Math.PI) / count;
    for (const offset of split ? [-1, 1] : [0]) {
      const start = new T.Vector3(
        0.175,
        Math.cos(theta) * 0.04,
        Math.sin(theta) * 0.04,
      );
      const end = new T.Vector3(
        0.18,
        Math.cos(theta + offset * 0.225) * (ring - 0.012),
        Math.sin(theta + offset * 0.225) * (ring - 0.012),
      );
      const mid = start.clone().lerp(end, 0.5);
      panel(
        finishKey,
        mid.x,
        mid.y,
        mid.z,
        0.026,
        start.distanceTo(end) + 0.015,
        split ? 0.022 : bronze ? 0.023 : 0.044,
        0.006,
        theta + offset * 0.27,
      );
    }
  }
  disc(finishKey, 0.181, 0.07, 0.032);
  disc("carbon", 0.202, 0.035, 0.013);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    add(
      "black",
      new T.CylinderGeometry(0.009, 0.009, 0.008, 6)
        .rotateZ(Math.PI / 2)
        .translate(0.198, Math.sin(a) * 0.052, Math.cos(a) * 0.052),
    );
  }
  return finish();
}
