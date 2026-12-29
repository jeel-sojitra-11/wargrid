import * as T from "three";
import { random } from "../../../../shared/config.js";
/** Periodic, four-scale gravel height field. BC1 endpoints store luminance.
 * Non-S3TC devices get an R8 texture from the identical source pixels. */
export function gravel(compress, size = 512) {
  const rng = random(587),
    buf = new Uint8Array(size * size);
  for (const step of [64, 16, 4, 1]) {
    const n = size / step,
      grid = Float32Array.from({ length: n * n }, rng);
    const at = (x, y) => grid[(y % n) * n + (x % n)];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const a = (x / step) | 0,
          b = (y / step) | 0,
          u = x / step - a,
          v = y / step - b;
        buf[y * size + x] +=
          ((1 - v) * ((1 - u) * at(a, b) + u * at(a + 1, b)) +
            v * ((1 - u) * at(a, b + 1) + u * at(a + 1, b + 1))) *
          (step === 1 ? 93 : 52);
      }
  }
  let texture;
  if (compress) {
    const mipmaps = [];
    let pixels = buf;
    for (let w = size; w >= 1; w >>= 1) {
      const data = new Uint8Array(Math.max(8, (w * w) / 2)),
        view = new DataView(data.buffer);
      const rgb = (b) => ((b >> 3) << 11) | ((b >> 2) << 5) | (b >> 3);
      const next = new Uint8Array((w * w) / 4);
      let offset = 0;
      for (let y = 0; y < w; y += 4)
        for (let x = 0; x < w; x += 4) {
          const get = (i) =>
            pixels[
              Math.min(y + (i >> 2), w - 1) * w + Math.min(x + (i & 3), w - 1)
            ];
          let lo = 255,
            hi = 0,
            indices = 0;
          for (let j = 0; j < 16; j++) {
            lo = Math.min(lo, get(j));
            hi = Math.max(hi, get(j));
          }
          for (let j = 0; j < 16; j++)
            indices |=
              [1, 3, 2, 0][
                Math.round((3 * (get(j) - lo)) / Math.max(1, hi - lo))
              ] <<
              (j * 2);
          view.setUint16(offset, rgb(hi), true);
          view.setUint16(offset + 2, rgb(lo), true);
          view.setUint32(offset + 4, rgb(hi) === rgb(lo) ? 0 : indices, true);
          offset += 8;
        }
      if (w > 1)
        for (let i = 0; i < next.length; i++) {
          const j = (i % (w / 2)) * 2 + Math.floor(i / (w / 2)) * w * 2;
          next[i] =
            (pixels[j] + pixels[j + 1] + pixels[j + w] + pixels[j + w + 1]) >>
            2;
        }
      mipmaps.push({ data, width: w, height: w });
      pixels = next;
    }
    texture = new T.CompressedTexture(
      mipmaps,
      size,
      size,
      T.RGBA_S3TC_DXT1_Format,
    );
  } else {
    texture = new T.DataTexture(buf, size, size, T.RedFormat);
    texture.generateMipmaps = true;
  }
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}
export function headlight() {
  const tex = new T.DataTexture(
    new Uint8Array(
      Array.from({ length: 64 * 8 * 4 }, (_, i) => {
        const u = (i >> 2) % 64,
          v = i >> 8;
        return i % 4 === 3 ? 255 : u % 8 === 0 || !v || v === 7 ? 25 : 255;
      }),
    ),
    64,
    8,
  );
  tex.needsUpdate = true;
  return tex;
}
export function detailPaint(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 panel;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npanel=position;",
      );
    shader.fragmentShader =
      "varying vec3 panel;\n" +
      shader.fragmentShader
        .replace(
          "#include <roughnessmap_fragment>",
          `
 #include <roughnessmap_fragment>
 vec3 cell=floor(panel*350.);
 float flake=fract(sin(dot(cell,vec3(33.513,52.117,7.31)))*2813.);
 float edge=1.-smoothstep(.002,.012,length(fwidth(panel)));
 float scratch=step(.988,fract(sin(dot(floor(panel*vec3(420.,392.,6.)),vec3(7.3,2.7,9.4)))*562.));
 roughnessFactor=clamp(roughnessFactor+(.5-flake)*.28*edge+.12*scratch,.08,.88);
 diffuseColor.rgb*=1.+(flake-.5)*.27*edge-.17*scratch;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.088,.058,.032),.38*(1.-smoothstep(.47,1.12,panel.y))*(.5+flake));
 `,
        )
        .replace(
          "#include <clearcoat_normal_fragment_maps>",
          `
 #include <clearcoat_normal_fragment_maps>
 #ifdef USE_CLEARCOAT
 clearcoatNormal=normalize(clearcoatNormal+vec3(flake-.5,fract(9.*flake)-.5,0.)*.12*edge);
 #endif
 `,
        );
  };
}
// Uplight from the valley, cold stars, moon disk and distant sodium lights.
// Retain radiance beyond display white until PMREM convolution.
export function nightProbe(gl) {
  const w = 1024,
    h = 512,
    out = new Uint16Array(w * h * 4),
    rng = random(178);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h,
        moon = Math.hypot((u - 0.35) * 1.7, v - 0.645);
      const light = moon < 0.011 ? 37 : 0.14 * Math.exp(-moon * 17);
      const star = v > 0.54 && rng() > 0.998 ? 2 + rng() * 6 : 0;
      const lamps = Math.abs(v - 0.5) < 0.012 && rng() > 0.94 ? rng() * 4 : 0;
      const haze = Math.exp(-Math.abs(v - 0.5) * 14);
      const rgb = [
        0.012 + 0.06 * haze + light * 0.75 + star + lamps,
        0.023 + 0.085 * haze + light * 0.86 + star + 0.43 * lamps,
        0.061 + 0.11 * haze + light + star + 0.12 * lamps,
        1,
      ];
      for (let i = 0; i < 4; i++)
        out[(y * w + x) * 4 + i] = T.DataUtils.toHalfFloat(rgb[i]);
    }
  const map = new T.DataTexture(out, w, h, T.RGBAFormat, T.HalfFloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.needsUpdate = true;
  const pmrem = new T.PMREMGenerator(gl),
    target = pmrem.fromEquirectangular(map);
  pmrem.dispose();
  map.dispose();
  return target;
}
export function needles() {
  const mat = new T.MeshStandardMaterial({
    roughness: 0.84,
    side: T.DoubleSide,
  });
  mat.userData.clock = { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.treeTime = mat.userData.clock;
    shader.vertexShader =
      "uniform float treeTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
 #include <begin_vertex>
 transformed.x+=.015*sin(treeTime*1.8+instanceMatrix[3].x*.31+position.y)*(.6+position.y);
 `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
 float through=pow(max(0.,dot(normalize(vViewPosition),normalize(vec3(.6,-.52,.29)))),3.);
 outgoingLight+=diffuseColor.rgb*(.16+through*.92)*(1.-abs(normal.z));
 #include <opaque_fragment>
 `,
    );
  };
  return mat;
}
