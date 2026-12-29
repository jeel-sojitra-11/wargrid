import * as T from "three";
import { height, props, road, water } from "../../../../shared/world.js";
import { angle, clamp } from "../../../../shared/config.js";
export function ground(q) {
  const segments = [174, 236, 320, 400, 480][q];
  const g = new T.PlaneGeometry(2048, 2048, segments, segments).rotateX(
    -Math.PI / 2,
  );
  const a = g.attributes.position,
    c = [];
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      z = a.getZ(i);
    a.setY(i, height(x, z));
    const col = new T.Color(0xb88757).lerp(
      new T.Color(0x69704a),
      clamp((-x - 120) / 100 + 0.21 * Math.sin(z * 0.05), 0, 1),
    );
    c.push(
      ...col
        .multiplyScalar(
          0.84 +
            0.25 * Math.sin(x * 0.042) * Math.cos(z * 0.055) +
            Math.random() * 0.17,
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
  m.material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = m.userData.time;
    shader.vertexShader =
      "varying vec3 vLand;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vLand=position;",
      );
    shader.fragmentShader =
      "varying vec3 vLand; uniform float uTime;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
 #include <color_fragment>
 vec2 p=vLand.xz;
 vec2 lane=abs(mod(p+160.,320.)-160.);
 float d=min(lane.x,lane.y);
 float grain=fract(sin(dot(floor(p*10.),vec2(18.317,49.19)))*5342.);
 if(d<10.){
 diffuseColor.rgb=vec3(.092,.097,.1)*(.84+grain*.25);
 if(d>8.6&&d<8.88)diffuseColor.rgb=vec3(.72,.71,.56);
 if(d<.16&&mod(p.x+p.y+.5,8.)<4.)diffuseColor.rgb=vec3(.97,.61,.1);
 }else if(abs(p.x+475.-32.*sin(p.y/135.))<26.){
 diffuseColor.rgb=vec3(.04,.27,.36)+.045*sin(p.y*4.+sin(p.x*2.)+uTime*3.)+.04*grain;
 }else{
 float detail=sin(p.x*2.2+sin(p.y*1.6))*cos(p.y*1.9+sin(p.x*3.27));
 float variation=sin(p.x*.42+sin(p.y*.58))*sin(p.y*.22+sin(p.x*.06));
 diffuseColor.rgb*=.83+grain*.31+.08*detail+.22*variation;
 }
 `,
      );
  };
  m.receiveShadow = true;
  return m;
}
export function cameraStep(camera, p, cam, settings, zoom, delta, orbit) {
  const yaw = cam === 1 ? p.aim : (orbit ?? p.yaw);
  const f = new T.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)),
    pos = new T.Vector3(p.x, p.y + 1.5, p.z);
  const eye = pos
    .clone()
    .addScaledVector(f, cam === 1 ? 1.1 : cam === 2 ? -3 : zoom ? -6 : -10);
  eye.y += cam === 1 ? 0.54 : cam === 2 ? 57 : zoom ? 1.5 : 3.85;
  eye.y = Math.max(eye.y, height(eye.x, eye.z) + 1);
  if (cam === 0)
    for (const o of props) {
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
