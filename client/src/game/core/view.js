import * as T from "three";
import { height, water, worldFor } from "../../../../shared/world.js";
import { angle, clamp } from "../../../../shared/config.js";
import { gravel } from "../environment/materials";
export function ground(q, compressed, mapId = "foundry") {
  const segments = [174, 236, 320, 400, 480][q];
  const g = new T.PlaneGeometry(2048, 2048, segments, segments).rotateX(
    -Math.PI / 2,
  );
  const a = g.attributes.position,
    c = [],
    roadField =
      mapId === "alpine"
        ? "min(min(abs(p.x-235.*sin(p.y/275.)-55.*sin(p.y/97.)),abs(p.y-200.*sin(p.x/310.))),min(lane.x,lane.y))"
        : mapId === "blackglass"
          ? "min(min(abs(length(p)-470.),abs(p.x-250.*sin(p.y/320.)-45.)),min(lane.x,lane.y))"
          : "min(lane.x,lane.y)",
    riverField =
      mapId === "alpine"
        ? "405.+78.*sin(p.y/205.)+.085*p.y"
        : mapId === "blackglass"
          ? "-470.+46.*sin(p.y/178.)-.055*p.y"
          : "-475.+32.*sin(p.y/135.)";
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      z = a.getZ(i);
    a.setY(i, height(x, z, mapId));
    const col =
      mapId === "alpine"
        ? new T.Color(0xc2c9c8).lerp(
            new T.Color(0x596a66),
            clamp((x + 410) / 560 + 0.13 * Math.sin(z * 0.035), 0, 1),
          )
        : mapId === "blackglass"
          ? new T.Color(0x514a46).lerp(
              new T.Color(0x77705f),
              clamp((-x - 200) / 510 + 0.12 * Math.sin(z * 0.043), 0, 1),
            )
          : new T.Color(0xb88757).lerp(
              new T.Color(0x69704a),
              clamp((-x - 120) / 100 + 0.21 * Math.sin(z * 0.05), 0, 1),
            );
    c.push(
      ...col
        .multiplyScalar(
          0.84 +
            0.25 * Math.sin(x * 0.042) * Math.cos(z * 0.055) +
            0.08 * Math.sin(x * 0.181 - z * 0.292),
        )
        .toArray(),
    );
  }
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  const m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91 }),
  );
  m.userData.time = { value: 0 };
  m.userData.rain = { value: 0 };
  const grit = gravel(compressed, q >= 2 ? 512 : 256);
  m.material.addEventListener("dispose", () => grit.dispose());
  m.material.customProgramCacheKey = () => "asphalt" + q + mapId;
  m.material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = m.userData.time;
    shader.uniforms.grit = { value: grit };
    shader.uniforms.rain = m.userData.rain;
    shader.vertexShader =
      "varying vec3 vLand;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vLand=position;",
      );
    shader.fragmentShader =
      "varying vec3 vLand; uniform float uTime,rain; uniform sampler2D grit;\n" +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `
 #include <color_fragment>
 vec2 p=vLand.xz;
 vec2 lane=abs(mod(p+160.,320.)-160.);
 float d=${roadField};
 vec2 dirtUV=p*.22;
 vec3 sight=normalize(cameraPosition-vLand);
 float rangeToEye=length(cameraPosition-vLand);
 ${
   q >= 3
     ? `if(rangeToEye<39.&&sight.y>.04){
 vec2 stepUV=sight.xz*.00058/max(sight.y,.23);
 float depth=0.;
 for(int i=0;i<10;i++){
 if(depth>=1.-textureLod(grit,dirtUV,0.).r)break;
 dirtUV-=stepUV;depth+=.1;
 }
 }`
     : ""
 }
 float grain=texture2D(grit,dirtUV).r;
 float macro=texture2D(grit,p*.028).r;
 bool stream=abs(p.x-(${riverField}))<26.&&d>=10.;
 vec2 waves=vec2(sin(p.x*2.4+p.y+uTime*3.),cos(p.y*4.+p.x*.5-uTime*1.7));
 float ripple=sin(length(fract(p*.75)-.5)*44.-uTime*9.)*rain;
 if(d<10.){
 float wheelRuts=exp(-pow(abs(abs(d-4.45)-1.25)*1.6,2.));
 float seam=step(.978,fract((p.x+p.y+macro*.48)*.055));
 diffuseColor.rgb=vec3(.071,.075,.081)*(.61+grain*.43+macro*.42-.23*wheelRuts-.31*seam);
 if(d>8.55&&d<8.82)diffuseColor.rgb=vec3(.72,.71,.56);
 if(d<.28&&d>.09)diffuseColor.rgb=vec3(.97,.61,.1);
 if(abs(d-4.5)<.1&&mod(p.x+p.y+.5,9.)<3.)diffuseColor.rgb=vec3(.75);
 if(d>9.1)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.18,.11),smoothstep(9.1,10.,d+grain*.6));
 diffuseColor.rgb*=.72+.55*grain-.25*rain;
 }else if(stream){
 ${
   mapId === "alpine"
     ? "diffuseColor.rgb=vec3(.23,.38,.42)+.035*(waves.x+waves.y+ripple)+.04*grain;"
     : mapId === "blackglass"
       ? "diffuseColor.rgb=vec3(.045,.12,.14)+.025*(waves.x+waves.y+ripple)+.04*grain;"
       : "diffuseColor.rgb=vec3(.018,.123,.166)+.016*(waves.x+waves.y+ripple)+.05*grain;"
 }
 }else{
 float detail=sin(p.x*2.2+sin(p.y*1.6))*cos(p.y*1.9+sin(p.x*3.27));
 float variation=sin(p.x*.42+sin(p.y*.58))*sin(p.y*.22+sin(p.x*.06));
 diffuseColor.rgb*=.33+grain*.65+macro*.69+.07*detail+.15*variation;
 }
 `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
 #include <roughnessmap_fragment>
 if(stream)roughnessFactor=.115;
 else if(d<10.)roughnessFactor=mix(.71,.14+.19*macro,rain);
 `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
 #include <normal_fragment_maps>
 if(stream)normal=normalize(normal+mat3(viewMatrix)*vec3(waves.x*.09+ripple*.02,0.,waves.y*.13));
 else if(rangeToEye<60.)normal=normalize(normal+vec3(dFdx(grain),dFdy(grain),0.)*.23);
 `,
        );
  };
  m.receiveShadow = true;
  return m;
}
export function cameraStep(camera, p, cam, settings, zoom, delta, orbit) {
  const world = worldFor(p.map);
  const yaw = cam === 1 ? p.aim : (orbit ?? p.yaw);
  const f = new T.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)),
    pos = new T.Vector3(p.x, p.y + 1.5, p.z);
  const eye = pos
    .clone()
    .addScaledVector(f, cam === 1 ? 1.1 : cam === 2 ? -3 : zoom ? -6 : -10);
  eye.y += cam === 1 ? 0.54 : cam === 2 ? 57 : zoom ? 1.5 : 3.85;
  eye.y = Math.max(eye.y, height(eye.x, eye.z, p.map) + 1);
  if (cam === 0)
    for (const o of world.props) {
      if (Math.abs(o.x - p.x) > 24 || Math.abs(o.z - p.z) > 24) continue;
      for (let t = 0.2; t <= 1; t += 0.1)
        if (
          Math.abs(p.x + (eye.x - p.x) * t - o.x) < o.w / 2 + 0.4 &&
          Math.abs(p.z + (eye.z - p.z) * t - o.z) < o.d / 2 + 0.4
        ) {
          eye.lerp(pos, 1 - t + 0.11);
          eye.y += 1;
          break;
        }
    }
  if (camera.position.distanceTo(eye) > 80 || cam === 1)
    camera.position.copy(eye);
  else camera.position.lerp(eye, 1 - Math.exp(-delta * 12));
  camera.lookAt(
    pos.addScaledVector(f, cam === 2 ? 0 : cam === 1 ? 45 : zoom ? 24 : 12),
  );
  camera.fov = T.MathUtils.lerp(
    camera.fov,
    zoom ? 43 : settings.fov + Math.abs(p.speed) * 0.16,
    0.16,
  );
  camera.updateProjectionMatrix();
}
