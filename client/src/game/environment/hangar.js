import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { kit, batch, label, metal } from "../vehicles/model";
const pi = Math.PI;
export function glow(color, w = 1, h = w, opacity = 0.4) {
  const el = document.createElement("canvas");
  el.width = el.height = 128;
  const ctx = el.getContext("2d"),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.22, "#ffffff74");
  g.addColorStop(0.65, "#ffffff13");
  g.addColorStop(1, "#ffffff00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      color,
      map: new T.CanvasTexture(el),
      transparent: true,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sprite.scale.set(w, h, 1);
  return sprite;
}
export function shade(w, d) {
  const sp = glow(0x000000, w, d, 0.99);
  const m = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      color: 0,
      map: sp.material.map,
      transparent: true,
      depthWrite: false,
    }),
  );
  m.rotation.x = -pi / 2;
  m.position.y = 0.028;
  return m;
}
const shader = {
  ...Reflector.ReflectorShader,
  vertexShader:
    "varying vec2 ground;\n" +
    Reflector.ReflectorShader.vertexShader.replace(
      "vUv =",
      "ground = position.xy; vUv =",
    ),
  fragmentShader: `
 uniform sampler2D tDiffuse;
 varying vec4 vUv;
 varying vec2 ground;
 float hash(vec2 p){return fract(sin(dot(p,vec2(47.85,78.233)))*4375.54);}
 float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
 }
 void main(){
 vec2 p=ground;
 float g=noise(p*4.)*.32+noise(p*33.)*.23+noise(p*120.)*.29+noise(p)*.16;
 vec2 uv=vUv.xy/vUv.w+vec2(noise(p*40.),g-.5)*.016;
 vec3 col=vec3(0.);
 for(int i=-3;i<=3;i++)col+=texture2D(tDiffuse,uv+vec2(0.,float(i)*.004)).rgb/7.;
 col=col*mix(.06,.45,smoothstep(.3,.85,g))+vec3(.042,.062,.078)*(.56+g);
 vec2 tile=abs(fract(p/2.+.5)-.5);
 float r=length(p);
 if(max(tile.x,tile.y)>.496)col*=.42;
 if(abs(r-3.75)<.045||abs(r-3.56)<.01||(abs(r-3.96)<.12&&sin(atan(p.y,p.x)*80.)>.45))col=mix(col,vec3(.91,.27,.035),smoothstep(.25,.66,g));
 if(abs(r-3.34)<.035||abs(r-4.24)<.035)col*=.29;
 col*=smoothstep(1.,3.34,length(p*vec2(1.35,.86)))*.88+.12;
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
};
// Integrate scattered light along the view ray inside the overhead light pool.
// The hull's front face gives the entry point, its local slab bounds give the exit.
function lightShafts(room) {
  const geometry = new T.BoxGeometry(5.6, 7.2, 6.6);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
    varying vec3 pos,ray;
    void main(){
      pos=position;
      vec4 view=modelViewMatrix*vec4(position,1.);
      ray=view.xyz*mat3(modelViewMatrix);
      gl_Position=projectionMatrix*view;
    }`,
    fragmentShader: `
    varying vec3 pos,ray;
    void main(){
      vec3 d=normalize(ray);
      vec3 dist=(vec3(2.8,3.6,3.3)-pos*sign(d))/max(abs(d),vec3(.00001));
      float stride=min(min(dist.x,dist.y),dist.z)/16.;
      vec3 samplePos=pos+d*stride*.5;
      float light=0.;
      for(int i=0;i<16;i++){
        float h=3.6-samplePos.y;
        vec2 footprint=vec2(.61,2.)+h*vec2(.3,.17);
        vec2 uv=samplePos.xz/footprint;
        float falloff=1.-smoothstep(.18,1.,dot(uv,uv));
        light+=falloff*stride/(1.+h*.82);
        samplePos+=d*stride;
      }
      gl_FragColor=vec4(.55,.81,1.,1.-exp(-light*.052));
    }`,
  });
  for (const x of [-6, 6])
    for (const z of [-3, 3]) {
      const volume = new T.Mesh(geometry, material);
      volume.position.set(x, 3.6, z);
      room.add(volume);
    }
}
export function hangar(quality) {
  const room = new T.Group(),
    shell = new T.Group();
  room.add(shell);
  const { add, box, cyl, rod } = kit(shell, false);
  const wall = metal(0x354650, 0.38, 0.68),
    beam = metal(0x121d25),
    steel = metal(0x59646a),
    black = metal(0x11181b),
    orange = metal(0xf2681b);
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(3.2, 5.7, 7.8) }),
    amber = new T.MeshBasicMaterial({ color: new T.Color(5, 0.53, 0.046) });
  const flare = (x, y, z, w, h, warm = false) => {
    const a = glow(warm ? 0xff691e : 0x86daff, w, h, warm ? 0.68 : 0.35);
    a.position.set(x, y, z);
    room.add(a);
  };
  for (let j = 0; j < 4; j++) {
    const side = new T.Group();
    side.rotation.y = (j * pi) / 2;
    room.add(side);
    const k = kit(side, false);
    k.box(wall, 0, 5, -12, 24, 10, 0.5);
    for (let i = -3; i <= 3; i++) {
      const x = i * 3.5;
      k.box(beam, x, 4.8, -11.45, 0.43, 9.6, 0.85);
      k.box(black, x, 1.1, -11.1, 0.82, 2.2, 1.2);
      k.box(orange, x, 1.85, -10.46, 0.82, 0.18, 0.05);
      for (let n = 0; n < 3; n++)
        k.box(steel, x + 0.33, 2.3 + n * 2.2, -11.1, 0.16, 0.32, 0.28);
      if (i === 3) continue;
      k.box(black, x + 1.75, 6.55, -11.38, 3, 2.3, 0.15);
      for (let m = 0; m < 3; m++)
        for (let n = 0; n < 2; n++)
          k.box(
            lamp,
            x + 0.84 + m * 0.91,
            6.14 + n * 0.855,
            -11.25,
            0.86,
            0.79,
            0.05,
          );
      if (i === -2 || i === 1) {
        k.box(amber, x, 3.47, -10.96, 0.111, 2.58, 0.05);
        const f = glow(0xff5a10, 1.42, 5, 0.85);
        f.position.set(x, 3.4, -10.9);
        side.add(f);
      }
    }
    for (let i = 0; i < 4; i++)
      k.box(steel, 0, 4.8 + i * 0.16, -10.8, 24, 0.066, 0.12);
    for (let i = -10; i < 11; i++)
      k.box(beam, i, 4.88, -10.78, 0.062, 0.93, 0.19);
    for (let i = 0; i < 3; i++)
      k.box(black, 0, 1.23 + i * 0.25, -11.05, 24, 0.116, 0.3);
    k.box(beam, 0, 4.46, -11, 24, 0.25, 1.95);
    k.box(beam, 0, 7.87, -11, 24, 0.52, 1.5);
    k.box(beam, 0, 2.17, -11.25, 6.15, 4.34, 0.37);
    for (let i = 0; i < 18; i++)
      k.box(wall, 0, 0.116 + i * 0.23, -11, 5.62, 0.214, 0.18);
    k.box(lamp, 0, 4.15, -10.84, 4.85, 0.091, 0.11);
    k.add(
      new T.PlaneGeometry(3.25, 1.71),
      label("07", "#93acb7"),
      -5.25,
      3.17,
      -11.1,
    );
    batch(side);
  }
  box(beam, 0, 9, 0, 26, 0.35, 26);
  for (let x = -10; x <= 10; x += 4) {
    box(beam, x, 7.7, 0, 0.36, 0.43, 24);
    for (let z = -10; z < 12; z += 2) {
      rod(steel, [x, 7.6, z], [x, 8.96, z + 1], 0.082);
      rod(steel, [x, 8.96, z + 1], [x, 7.6, z + 2], 0.082);
    }
    for (let z = -9; z <= 9; z += 6) {
      box(black, x, 7.43, z, 1.3, 0.23, 4.6);
      for (let k = -1; k <= 1; k++)
        box(lamp, x + k * 0.354, 7.285, z, 0.25, 0.09, 4.36);
      flare(x, 7.12, z, 6, 2.25);
    }
  }
  for (const x of [-7.55, 6.52]) {
    box(beam, x, 3.9, -4.4, 0.74, 7.8, 1.09);
    box(steel, x, 1.1, -4.4, 1.06, 2.2, 1.4);
    for (let n = 0; n < 4; n++)
      box(orange, x, 1.1 + n * 0.15, -3.68, 1, 0.075, 0.08);
    box(lamp, x, 4.4, -3.83, 0.19, 3.93, 0.15);
    flare(x, 4.3, -3.67, 1.4, 6);
  }
  for (const [x, z] of [
    [-6, -4],
    [3, -8],
    [-8, 4],
    [4, -6],
    [-5, -7],
    [-8, 2],
  ]) {
    box(beam, x, 0.67, z, 2.2, 1.31, 1.55);
    for (let j = -1; j <= 1; j++)
      box(steel, x + j * 0.865, 0.67, z, 0.063, 1.44, 1.66);
    box(orange, x, 1.05, z + 0.779, 0.39, 0.085, 0.03);
  }
  for (let i = -2; i <= 2; i++) {
    box(amber, i * 3.34, 0.21, -7, 2.9, 0.06, 0.08);
    flare(i * 3.34, 0.22, -6.99, 3.75, 0.52, true);
  }
  batch(shell);
  if (quality >= 3) lightShafts(room);
  const floor =
    quality >= 2
      ? new Reflector(new T.PlaneGeometry(29, 29), {
          shader,
          clipBias: 0.003,
          textureWidth: quality >= 3 ? 1024 : 512,
          textureHeight: 512,
          multisample: 0,
        })
      : new T.Mesh(new T.PlaneGeometry(29, 29), metal(0x33424a, 0.48, 0.51));
  floor.rotation.x = -pi / 2;
  room.add(floor);
  room.userData.floor = floor;
  if (quality < 2) {
    const ring = new T.Mesh(new T.RingGeometry(3.7, 3.78, 96), orange);
    ring.rotation.x = -pi / 2;
    ring.position.y = 0.013;
    room.add(ring);
  }
  room.add(shade(7, 8), shade(6, 6));
  for (const [x, y, z, color, power] of [
    [4, 5, 4, 0xffe4d2, 134],
    [-4, 5, 0, 0xabe6ff, 290],
    [1, 4, -4, 0xbceaff, 237],
    [5, 1, -4, 0xff570c, 55],
  ]) {
    const spot = new T.PointLight(color, power, 17);
    spot.position.set(x, y, z);
    room.add(spot);
  }
  for (let i = -1; i <= 1; i++) flare(-6 + i * 4, 6, -9, 13, 10);
  return room;
}
