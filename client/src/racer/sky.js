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
import { region, away, night, panoramaPath } from "./locations";
import { mesh, quad } from "./mesh";
import { seed, block } from "./drive";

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
    clock = uniform(0),
    wet = uniform(0.75);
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
  const skyColor = mix(sunset.mul(1.16), overcast, storm.mul(0.96));
  const disk = smoothstep(0.99984, 0.99989, f).mul(19);
  const corona = pow(f, 3600).mul(2.2).add(pow(f, 62).mul(0.24));
  const sunLight = vec3(1, 0.69, 0.32)
    .mul(disk.add(corona))
    .mul(storm.oneMinus().pow(3));
  const haze = mix(vec3(0.62, 0.46, 0.38), vec3(0.23, 0.29, 0.36), storm);
  skyMat.colorNode = mix(haze, skyColor, smoothstep(-0.02, 0.064, D.y)).add(
    sunLight,
  );
  if(away) skyMat.colorNode=skyColor.mul(night?0.78:1.16);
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
  const range = cameraPosition.sub(positionWorld).length();
  const detail = texture(dirt, p.mul(vec2(0.128, 0.17)));
  const bands = texture(dirt, p.mul(vec2(0.006, 0.026)));
  const puddles = texture(dirt, p.mul(0.00062));
  const grit = detail.r.sub(0.5).mul(0.42).add(bands.g.sub(0.5).mul(0.27));
  const saturation = smoothstep(
    0.21,
    0.83,
    puddles.g.mul(0.67).add(wet.mul(0.39)).add(grit.mul(0.65)),
  );
  const distort = bands.rg
    .sub(0.5)
    .mul(0.72)
    .add(detail.gb.sub(0.5))
    .mul(vec2(0.014, 0.057));
  const coord = mirrorUV.add(
    distort.mul(saturation.mul(-0.66).add(1)).mul(float(13).div(range).min(1)),
  );
  const reflected = texture(target.texture, coord.clamp(0.001, 0.999));
  const margin = mirrorUV.sub(0.5).abs();
  const coverage = smoothstep(0.465, 0.501, margin.x.max(margin.y)).oneMinus();
  const reflectedLight = mix(vec3(0.13, 0.155, 0.2), reflected.rgb, coverage);
  const albedo = texture(tile, vec2(p.x, p.y.negate()).div(block).add(0.5));
  const edge = pow(
    normalize(cameraPosition.sub(positionWorld)).y.oneMinus().clamp(),
    3,
  );
  const amount = wet
    .mul(saturation.mul(0.75).add(0.22))
    .mul(edge.mul(0.78).add(0.15))
    .add(0.018);
  // Shade the gutters more heavily where the street meets the raised curb.
  const lane = p.div(block).add(0.5).fract().sub(0.5).abs().mul(block);
  const curb = smoothstep(8.7, 10.5, lane.x.min(lane.y));
  roadMat.colorNode = albedo.rgb
    .mul(grit.mul(2.1).add(0.92))
    .mul(curb.mul(-0.46).add(1))
    .mul(wet.mul(-0.56).add(1))
    .add(reflectedLight.mul(amount).mul(grit.add(0.94)));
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
    segment.scale.set(68, block - 21, 1);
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
  const look = new T.Vector3();
  const rainFog = new T.Color(0x8799ad);
  skyMat.userData = { surface: 5, texture: panorama };
  roadMat.userData = { surface: 6, texture: tile };
  waterMat.userData.surface = 7;
  return {
    panorama, clouds, dirt, probe: away ? scene.environment : null,
    resize(w, h, economical) {
      const scale = economical ? 0.38 : 0.58;
      target.setSize(Math.ceil(w * scale), Math.ceil(h * scale));
    },
    update(t, dt, rainfall, moisture, view) {
      const centerX = Math.round(view.car.x / block) * block;
      const centerZ = Math.round(view.car.z / block) * block;
      street.position.set(centerX, 0, centerZ);
      river.position.set(view.canal - 168, 0, centerZ);
      storm.value = rainfall;
      wet.value = moisture;
      clock.value = t;
      scene.fog.color.set(region.haze ?? 0xc1b0ac).lerp(rainFog, rainfall);
      scene.fog.density = 0.0057 + rainfall * 0.0057;
      sun.intensity = night ? 0.13 : 3.67 - 3.3 * rainfall;
      scene.environmentIntensity = 1.17 - 0.49 * rainfall;
      fill.intensity = night ? 0.52 : 1.55 - 0.57 * rainfall;
      rim.intensity=night?0.27:0.64;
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
