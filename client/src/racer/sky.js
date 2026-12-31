import * as T from "three/webgpu";
import {
  uniform,
  mix,
  vec2,
  vec3,
  texture,
  positionWorld,
  cameraPosition,
  vec4,
  normalize,
  smoothstep,
  float,
  asin,
  atan,
  dot,
  pow,
} from "three/tsl";
import { noise, paint } from "./art";
import { region, away, panoramaPath } from "./locations";
import { mesh, quad } from "./mesh";
import { seed, block, districtScale, roadScale } from "./drive";

// One instanced draw for the whole flurry. Wrap world coordinates around
// the camera so driving through the flakes produces depth and parallax.
function snowfall(scene,camera){
  const rng=seed(802);
  const flakes=Array.from({length:1800},()=>({
    x:rng()*32,z:rng()*32,y:rng()*14,size:.036+.094*rng(),
    phase:rng()*Math.PI*2,fall:1.2+rng()*2.1,
  }));
  const map=paint(64,64,p=>{
    p.translate(32,32);
    p.strokeStyle="white";
    p.lineWidth=4;
    p.lineCap="round";
    for(let i=0;i<6;i++){
      p.rotate(Math.PI/3);
      p.beginPath();
      p.moveTo(0,0);p.lineTo(0,27);
      p.moveTo(-7,21);p.lineTo(0,14);p.lineTo(7,21);
      p.stroke();
    }
  });
  const snow=new T.InstancedMesh(quad,new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,fog:false,
  }),flakes.length);
  snow.name="Snowfall";
  snow.layers.set(1);
  snow.frustumCulled=false;
  snow.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(snow);
  const sprite=new T.Object3D();
  const wrap=(x,span)=>x-span*Math.floor(x/span);
  return (t,strength,economical)=>{
    snow.visible=strength>.01;
    if(!snow.visible)return;
    const eye=camera.position;
    snow.count=economical?950:flakes.length;
    snow.material.opacity=.9*strength;
    for(let i=0;i<snow.count;i++){
      const f=flakes[i];
      const sway=Math.sin(t*1.3+f.phase);
      const x=wrap(f.x+t*.74+sway*.44-eye.x,32)-16;
      const z=wrap(f.z+.26*sway-eye.z,32)-16;
      const y=wrap(f.y-t*f.fall,14);
      const dist=Math.hypot(x,z,y-eye.y);
      const fade=Math.max(0,Math.min(1,(dist-1.2)*.9,(16-dist)*.4,y*3));
      sprite.position.set(eye.x+x,y,eye.z+z);
      sprite.quaternion.copy(camera.quaternion);
      sprite.rotateZ(f.phase+t*.65);
      sprite.scale.setScalar(f.size*fade);
      sprite.updateMatrix();
      snow.setMatrixAt(i,sprite.matrix);
    }
    snow.instanceMatrix.needsUpdate=true;
  };
}

// The centre of the break in the clouds in the panoramic sky.
const azimuth = 0.12;
const elevation = away ? (region.id==="como"?0.55:0.18) : 0.265;
// The photographs span a half-turn. Fold the opposite shore at the edges,
// aligning the surveyed waterline to zero elevation for both views.
function lightProbe(image) {
  const env=paint(2048,1024,(ctx,w,h)=>{
    const offset=(0.25-region.offset/2)*w;
    const y=h/2-(1-region.horizon)*h/3;
    for(let i=-2;i<3;i++){
      ctx.save();
      ctx.translate(offset+(i+(i&1))*w/2,0);
      if(i&1)ctx.scale(-1,1);
      ctx.drawImage(image,0,y,w/2,h/3);
      ctx.drawImage(image,0,0,image.width,1,0,0,w/2,y+1);
      ctx.drawImage(image,0,image.height-1,image.width,1,0,y+h/3-1,w/2,h);
      ctx.restore();
    }
  });
  env.mapping=T.EquirectangularReflectionMapping;
  return env;
}
export const sunDirection = new T.Vector3(
  Math.sin(azimuth) * Math.cos(elevation),
  Math.sin(elevation),
  -Math.cos(azimuth) * Math.cos(elevation),
);

export async function atmosphere(scene, renderer, camera) {
  const loader = new T.TextureLoader();
  const [clouds, panorama, env, tile] = await Promise.all([
    loader.loadAsync("/racer/cloud.webp"),
    loader.loadAsync(panoramaPath),
    away ? null : loader.loadAsync("/racer/lighting.webp"),
    loader.loadAsync("/racer/tarmac.webp"),
  ]);
  for (const map of [clouds, panorama, env, tile])
    map?.image.decode?.().catch(() => {});
  panorama.colorSpace = T.SRGBColorSpace;
  panorama.wrapS = T.RepeatWrapping;
  clouds.wrapS = T.RepeatWrapping;
  clouds.colorSpace = T.NoColorSpace;
  tile.colorSpace = T.SRGBColorSpace;
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.anisotropy = 8;
  if(away)scene.environment=lightProbe(panorama.image);
  else {
  env.colorSpace = T.SRGBColorSpace;
  env.generateMipmaps = false;
  env.minFilter = T.LinearFilter;
  env.mapping = T.CubeUVReflectionMapping;
  env.isPMREMTexture = true;
  scene.environment = env;
  }
  scene.fog = new T.FogExp2(0xf8a49e, 0.008);
  const sun = new T.DirectionalLight(0xffbd78, 3.5);
  sun.position.copy(sunDirection).multiplyScalar(50);
  const fill = new T.HemisphereLight(0xc7defc, 0x8c7e80, 1.59);
  const rim = new T.DirectionalLight(0xb9dcff, 0.64);
  rim.position.set(4, 2, 3);
  scene.add(sun, fill, rim);
  const storm = uniform(0),
    clock = uniform(0);
  const skyMat = new T.MeshBasicNodeMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
  });
  const D = normalize(positionWorld.sub(cameraPosition));
  const f = dot(D, vec3(sunDirection)).clamp(0, 1);
  const latitude = asin(D.y.clamp(-1, 1));
  const longitude = atan(D.x, D.z.negate()).sub(azimuth);
  const u = longitude.div(2 * Math.PI).add(0.469);
  const v = latitude.mul(0.5).add(0.427);
  const coords = away ? vec2(
    float(1).sub(longitude.add(azimuth).div(2*Math.PI).add(region.offset/2).fract().mul(2).sub(1).abs()).clamp(0.001,0.999),
    latitude.mul(3/Math.PI).add(region.horizon).clamp(0.001,0.999)
  ) : vec2(u,v);
  const sunset = texture(panorama, coords).level(0).rgb;
  const cloud = texture(
    clouds,
    vec2(u.add(clock.mul(0.00055)), latitude.sub(0.05).div(1.52)),
  ).level(0);
  const overcast = mix(
    vec3(0.32, 0.38, 0.49),
    vec3(0.037, 0.065, 0.11),
    cloud.g.mul(0.75).add(cloud.r.mul(0.3)).clamp(),
  );
  const twilight = mix(
    vec3(0.95, 0.72, 0.74),
    vec3(0.085, 0.12, 0.31),
    smoothstep(0.035, 0.32, D.y),
  );
  const skyColor = mix(sunset.mul(1.16), overcast, storm.mul(0.96)).mul(twilight);
  const disk = smoothstep(0.99984, 0.99989, f).mul(9);
  const corona = pow(f, 3600).mul(0.62).add(pow(f, 62).mul(0.08));
  const sunLight = vec3(1, 0.69, 0.32)
    .mul(disk.add(corona))
    .mul(storm.oneMinus().pow(3));
  const haze = mix(vec3(0.62, 0.46, 0.38), vec3(0.23, 0.29, 0.36), storm);
  skyMat.colorNode = mix(haze, skyColor, smoothstep(-0.02, 0.064, D.y)).add(
    sunLight,
  );
  if(away) skyMat.colorNode=skyColor.mul(1.16);
  const dome = mesh(scene, new T.SphereGeometry(740, 48, 24), skyMat);
  dome.frustumCulled = false;
  // Shade only pixels left uncovered by opaque buildings and road.
  dome.renderOrder = 4;
  // Screen-space projection of a mirrored camera on the Y=0 plane.
  const mirror = camera.clone(),
    target = new T.RenderTarget(768, 432, { type: T.HalfFloatType });
  // Reproject every surface point through the last reflected camera even
  // when the lower-cost presets reuse its image for several frames.
  const reflectedMatrix = uniform(new T.Matrix4());
  const projected = reflectedMatrix.mul(vec4(positionWorld, 1));
  const mirrorUV = projected.xy
    .div(projected.w.max(0.001))
    .mul(vec2(0.5, -0.5))
    .add(0.5);
  const roadMat = new T.MeshBasicNodeMaterial();
  const dirt = noise();
  dirt.anisotropy = 1;
  const p = positionWorld.xz;
  const margin = mirrorUV.sub(0.5).abs();
  const coverage = smoothstep(0.465, 0.501, margin.x.max(margin.y)).oneMinus();
  // Stretch the road markings around each junction without moving its centre.
  const local = p.div(block).add(.5).fract().sub(.5).mul(block);
  const roadUV = p.sub(local.mul(1 - 1 / roadScale).mul(
    smoothstep(vec2(16),vec2(54),local.abs()).oneMinus()
  ));
  const albedo = texture(tile, vec2(roadUV.x, roadUV.y.negate()).div(block).add(.5));
  const edge = pow(
    normalize(cameraPosition.sub(positionWorld)).y.oneMinus().clamp(),
    3,
  );
  // Match the matte WebGPU road, including micro-grain and shaded gutters.
  const lane = local.abs().div(roadScale);
  const gutter = lane.x.min(lane.y);
  const detail = texture(dirt, p.mul(0.093)).rg.sub(0.5);
  const wear = texture(dirt,p.mul(0.0025)).b.sub(0.5);
  const grain = detail.x.mul(0.57).add(detail.y.mul(0.33)).add(wear.mul(0.095)).add(1);
  const light = mix(
    vec3(1.06,1,0.99), vec3(0.82,0.86,0.97), smoothstep(4,10,gutter)
  );
  roadMat.colorNode = albedo.rgb.mul(light).mul(grain)
    .mul(smoothstep(7.9,10.5,gutter).mul(-0.35).add(1))
    .mul(storm.mul(-0.24).add(1));
  const street = mesh(scene, quad, roadMat);
  street.rotation.x = -Math.PI / 2;
  street.scale.set(1000, 1000, 1);
  // River follows the natural gap between the eastern avenues.
  const waterMat = new T.MeshBasicNodeMaterial();
  const swell = texture(
    dirt,
    p.mul(vec2(0.0018, 0.009)).add(clock.mul(0.00028)),
  ).rg.sub(0.5);
  const ripple = texture(
    dirt,
    p.mul(vec2(0.006, 0.035)).sub(clock.mul(0.0015)),
  ).rg.sub(0.5);
  const waves = swell.mul(0.72).add(ripple.mul(0.42));
  const waterUV = mirrorUV.add(waves.mul(vec2(0.018, 0.106)));
  const waterReflection = texture(
    target.texture,
    waterUV.clamp(0.001, 0.999),
  ).rgb;
  waterMat.colorNode = mix(
    away ? vec3(new T.Color(region.water)) : vec3(0.009, 0.071, 0.091),
    waterReflection,
    edge.mul(0.54).add(0.34).mul(coverage),
  );
  const river = new T.Group();
  scene.add(river);
  for (let i = -4; i < 4; i++) {
    const segment = mesh(river, quad, waterMat, 168, 0.023, block * (i + 0.5));
    segment.rotation.x = -Math.PI / 2;
    segment.scale.set(68 * districtScale, (block - 21) * districtScale, 1);
  }
  const rng = seed(567);
  const rainGeom = new T.BufferGeometry(),
    drops = new Float32Array(1900 * 6);
  for (let i = 0; i < drops.length; i += 6) {
    const x = rng() * 40 - 20,
      y = rng() * 22 - 5,
      z = rng() * 40 - 20;
    drops.set([x, y, z, x + 0.04, y + 0.41 + rng() * 0.42, z + 0.021], i);
  }
  rainGeom.setAttribute("position", new T.BufferAttribute(drops, 3));
  const rain = new T.LineSegments(
    rainGeom,
    new T.LineBasicMaterial({
      color: 0xd0efff,
      transparent: true,
      depthWrite: false,
      opacity: 0.27,
    }),
  );
  rain.layers.set(1);
  rain.frustumCulled = false;
  scene.add(rain);
  let updateSnow;
  const look = new T.Vector3();
  const rainFog = new T.Color(0x8799ad);
  skyMat.userData = { surface: 5, texture: panorama };
  roadMat.userData = { surface: 6, texture: tile, roadScale };
  waterMat.userData.surface = 7;
  return {
    panorama, clouds, dirt, probe: away ? scene.environment : null,
    resize(w, h, economical) {
      const scale = economical ? 0.38 : 0.58;
      target.setSize(Math.ceil(w * scale), Math.ceil(h * scale));
    },
    update(t, dt, rainfall, view, cover=rainfall, snow=0, economical=false) {
      if(snow>.01)updateSnow??=snowfall(scene,camera);
      updateSnow?.(t,snow,economical);
      const centerX = Math.round(view.car.x / block) * block;
      const centerZ = Math.round(view.car.z / block) * block;
      street.position.set(centerX, 0, centerZ);
      river.position.set(view.canal - 168, 0, centerZ);
      storm.value = cover;
      clock.value = t;
      scene.fog.color.set(region.haze ?? 0xa88b91).lerp(rainFog, cover);
      scene.fog.density = 0.00435 + cover * 0.00705;
      sun.intensity = 3.67 - 3.3 * cover;
      scene.environmentIntensity = 1.17 - 0.49 * cover;
      fill.intensity = 1.55 - 0.57 * cover;
      rim.intensity = 0.64;
      dome.position.copy(camera.position);
      rain.visible = rainfall > 0.02;
      if (rain.visible) {
        rain.position.copy(camera.position);
        rain.material.opacity = rainfall * 0.296;
        for (let i = 1; i < drops.length; i += 6) {
          let delta = -dt * 26;
          if (drops[i] + delta < -5) delta += 22;
          drops[i] += delta;
          drops[i + 3] += delta;
        }
        rainGeom.attributes.position.needsUpdate = true;
      }
    },
    reflect(economical, fast) {
      mirror.copy(camera);
      if (economical) mirror.layers.disable(1);
      mirror.position.y *= -1;
      camera.getWorldDirection(look);
      look.y *= -1;
      mirror.lookAt(look.add(mirror.position));
      // Overscan gives the ripples and short camera movements a safe border.
      mirror.zoom = 0.91;
      mirror.updateProjectionMatrix();
      mirror.updateMatrixWorld();
      reflectedMatrix.value.multiplyMatrices(
        mirror.projectionMatrix,
        mirror.matrixWorldInverse,
      );
      if (fast) {
        fast.mirror(mirror);
        return;
      }
      street.visible = river.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
      street.visible = river.visible = true;
    },
  };
}
