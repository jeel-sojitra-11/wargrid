import * as T from "three/webgpu";
import {
  dot,
  exp,
  float,
  mix,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { sunDirection } from "./sky";

function screenPass(color) {
  const material = new T.NodeMaterial();
  material.depthTest = material.depthWrite = false;
  material.fragmentNode = vec4(color, 1);
  return new T.QuadMesh(material);
}

// Linear HDR scene, two reduced-size optical passes, then one film transform.
// The DOM instruments stay outside the lens and retain their original contrast.
export function cinematicLens(renderer) {
  const frame = new T.RenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 0,
  });
  const bright = new T.RenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
  });
  const scatter = bright.clone();
  const pixel = uniform(new T.Vector2());
  const aspect = uniform(1);
  const sunUV = uniform(new T.Vector2());
  const inFrame = uniform(0);
  const screen = uv();
  const source = texture(frame.texture);
  const highlights = texture(bright.texture);
  const glare = texture(scatter.texture);
  const luma = vec3(0.2126, 0.7152, 0.0722);

  // Filter before thresholding so subpixel highlights fade between samples.
  let average = vec3(0);
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      average = average.add(
        source.sample(screen.add(pixel.mul(vec2(x, y)))).rgb.mul(0.25),
      );
  const peak = average.r.max(average.g).max(average.b);
  const extract = screenPass(average.mul(smoothstep(0.78, 1.85, peak)).min(7));

  // A wide horizontal point spread for cylindrical optics, with a softer
  // diffusion lobe around bright lamps and specular reflections.
  let streak = vec3(0),
    diffusion = vec3(0);
  for (let i = -6; i <= 6; i++) {
    const offset = float(i * Math.abs(i) * 0.0025).div(aspect);
    const local = highlights.sample(screen.add(vec2(offset, 0))).rgb;
    streak = streak.add(local.mul((7 - Math.abs(i)) / 49));
  }
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1]) {
      const neighbor = highlights.sample(
        screen.add(pixel.mul(vec2(x, y)).mul(5)),
      ).rgb;
      diffusion = diffusion.add(neighbor.mul(((x ? 1 : 2) * (y ? 1 : 2)) / 16));
    }
  const horizontal = mix(streak, vec3(dot(streak, luma)), 0.43).mul(
    vec3(0.055, 0.125, 0.235),
  );
  const diffuse = screenPass(diffusion.mul(0.21).add(horizontal));

  // Test the actual HDR solar disc after buildings, traffic and foliage have
  // rendered. No GPU readback or per-object raycasting is needed.
  const distanceToEdge = sunUV.sub(0.5).abs();
  const onScreen = smoothstep(
    0.452,
    0.499,
    distanceToEdge.x.max(distanceToEdge.y),
  ).oneMinus();
  const visible = smoothstep(1.7, 6.4, highlights.sample(sunUV).g)
    .mul(inFrame)
    .mul(onScreen);
  const metric = vec2(aspect, 1);
  const ray = screen.sub(sunUV).mul(metric);
  const axis = sunUV.sub(0.5);
  const core = exp(ray.y.abs().mul(-445)).mul(exp(ray.x.abs().mul(-3.85)));
  const veil = exp(ray.y.abs().mul(-96)).mul(exp(ray.x.abs().mul(-5.5)));
  const stripe = core.mul(0.68).add(veil.mul(0.19));
  let flare = vec3(0.19, 0.53, 1).mul(stripe);
  flare = flare.add(
    vec3(1, 0.5, 0.19)
      .mul(exp(ray.length().mul(-9)))
      .mul(0.29),
  );
  // Internal reflections form a train of elliptical ghosts across the optical axis.
  for (const [position, radius, tint] of [
    [0.48, 0.047, [0.058, 0.023, 0.009]],
    [-0.32, 0.023, [0.015, 0.048, 0.061]],
    [-0.79, 0.073, [0.008, 0.036, 0.04]],
    [-1.43, 0.126, [0.044, 0.016, 0.009]],
  ]) {
    const origin = axis.mul(position).add(0.5);
    const radiusRatio = screen
      .sub(origin)
      .mul(metric)
      .mul(vec2(1.54, 1))
      .length()
      .div(radius);
    const disc = smoothstep(0.88, 1.16, radiusRatio).oneMinus();
    const rim = smoothstep(0, 0.14, radiusRatio.sub(0.93).abs()).oneMinus();
    flare = flare.add(vec3(...tint).mul(disc.mul(0.53).add(rim.mul(0.64))));
  }

  const center = screen.sub(0.5);
  const falloff = dot(center, center);
  const vignette = float(1).sub(falloff.mul(0.54));
  // Smooth hard silhouette edges and restore local contrast in downscaled
  // midtones. Bilinear half-pixel taps keep the pass at five scene reads.
  const centerColor = source.sample(screen).rgb;
  const horizontalStep = vec2(pixel.x.mul(0.65), 0);
  const verticalStep = vec2(0, pixel.y.mul(0.65));
  const across = source
    .sample(screen.sub(horizontalStep))
    .rgb.add(source.sample(screen.add(horizontalStep)).rgb)
    .mul(0.5);
  const along = source
    .sample(screen.sub(verticalStep))
    .rgb.add(source.sample(screen.add(verticalStep)).rgb)
    .mul(0.5);
  const detail = centerColor.sub(across.add(along).mul(0.5));
  const edge = smoothstep(0.045, 0.23, dot(detail.abs(), luma));
  const sides = smoothstep(0.19, 0.44, center.x.abs());
  const contrast = mix(sides.mul(0.22).add(0.37), sides.mul(0.24).sub(0.46), edge);
  const sceneColor = centerColor.add(detail.mul(contrast));
  const exposed = sceneColor
    .mul(1.06)
    .add(glare.sample(screen).rgb)
    .add(flare.mul(visible))
    .mul(vignette)
    .max(0);
  const shadows = smoothstep(0.025, 0.38, dot(exposed, luma)).oneMinus();
  const graded = exposed.mul(
    mix(vec3(1.035, 1.005, 0.975), vec3(0.9, 1.005, 1.11), shadows),
  );
  // Preserve midtone contrast while rolling hot highlights gently toward white.
  const shoulder = graded.sub(0.38).max(0);
  const film = graded.min(0.38).add(shoulder.mul(0.68).div(shoulder.add(0.68)));
  const output = screenPass(film);
  const direction = new T.Vector3();
  return {
    resize(width, height, economical, detailMode) {
      const samples = detailMode && renderer.backend.isWebGPUBackend ? 4 : 0;
      if (frame.samples !== samples) {
        frame.dispose();
        frame.samples = samples;
      }
      const divisor = economical ? 5 : detailMode ? 3 : 4;
      const w = Math.max(1, Math.floor(width)),
        h = Math.max(1, Math.floor(height));
      frame.setSize(w, h);
      bright.setSize(Math.ceil(w / divisor), Math.ceil(h / divisor));
      scatter.setSize(bright.width, bright.height);
      pixel.value.set(1 / w, 1 / h);
      aspect.value = w / h;
    },
    render(scene, camera, rainfall) {
      direction
        .copy(sunDirection)
        .transformDirection(camera.matrixWorldInverse);
      inFrame.value = direction.z < -0.01 ? (1 - rainfall) ** 2 : 0;
      direction.z = Math.min(-0.01, direction.z);
      direction.applyMatrix4(camera.projectionMatrix);
      sunUV.value.set(direction.x * 0.5 + 0.5, 0.5 - direction.y * 0.5);
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      renderer.setRenderTarget(bright);
      extract.render(renderer);
      renderer.setRenderTarget(scatter);
      diffuse.render(renderer);
      renderer.setRenderTarget(null);
      output.render(renderer);
    },
  };
}
