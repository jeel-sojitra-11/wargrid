// Run against the local Vite server after regenerating the city panorama.
// Bake roughness levels once for the whole fleet instead of on every launch.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage();
  await page.route("http://localhost:5180/bake", (r) =>
    r.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto("http://localhost:5180/bake");
  const maps = await page.evaluate(async () => {
    const { environment, signage, asphalt, lawn, paving } =
      await import("/src/racer/art.js");
    const {
      WebGPURenderer,
      TextureLoader,
      PMREMGenerator,
      DataUtils,
      EquirectangularReflectionMapping,
    } = await import(
      performance
        .getEntriesByType("resource")
        .find((r) => r.name.includes("three_webgpu.js")).name
    );
    const renderer = new WebGPURenderer();
    await renderer.init();
    if (!renderer.backend.isWebGPUBackend)
      throw Error("WebGPU required to bake the lighting atlas");
    const panorama = await new TextureLoader().loadAsync("/racer/sunset.webp");
    const env = environment(panorama.image, 0.12);
    env.mapping = EquirectangularReflectionMapping;
    const target = new PMREMGenerator(renderer).fromEquirectangular(env);
    const { width, height } = target;
    const pixels = await renderer.readRenderTargetPixelsAsync(
      target,
      0,
      0,
      width,
      height,
    );
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (x + width * y) * 4;
        const j = (x + width * (height - 1 - y)) * 4;
        for (let k = 0; k < 3; k++) {
          const v = DataUtils.fromHalfFloat(pixels[i + k]);
          img.data[j + k] =
            255 *
            (v < 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
        }
        img.data[j + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    return {
      lighting: canvas.toDataURL("image/webp", 0.97),
      signs: signage().image.toDataURL("image/webp", 0.96),
      tarmac: asphalt().image.toDataURL("image/webp", 0.97),
      lawn: lawn().image.toDataURL("image/webp", 0.86),
      paving: paving().image.toDataURL("image/webp", 0.92),
    };
  });
  for (const [name, data] of Object.entries(maps)) {
    const encoded = Buffer.from(data.split(",")[1], "base64");
    console.log(name, encoded.length);
    writeFileSync(
      new URL("../client/public/racer/" + name + ".webp", import.meta.url),
      encoded,
    );
  }
} finally {
  await browser.close();
}
