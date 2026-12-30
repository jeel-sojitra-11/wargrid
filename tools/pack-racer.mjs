// Prepare compact runtime copies after regenerating the source meshes or maps.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
const dir = new URL("../client/public/racer/", import.meta.url);
const source = readFileSync(new URL("mesh.bin", dir));
const base = 4 + source.readUInt32LE(0);
const [palette, models] = JSON.parse(source.subarray(4, base).toString());
const used = [
  "wheel",
  "walker",
  "walkerArm",
  "walkerLeg",
  "lamp",
  "vend",
  "shop",
  "tower",
  "head",
  "rock0",
  "rock1",
  "pagoda",
  "torii",
  "aurora",
  "turbine",
];
const parts = {};
const chunks = [];
let cursor = 0;
for (const model of used) {
  parts[model] = {};
  for (const [key, [offset, count]] of Object.entries(models[model])) {
    parts[model][key] = [cursor, count];
    chunks.push(source.subarray(base + offset, base + offset + count * 16));
    cursor += count * 16;
  }
}
const header = Buffer.from(JSON.stringify([palette, parts]));
const prefix = Buffer.alloc(4 + Math.ceil(header.length / 4) * 4, 32);
prefix.writeUInt32LE(prefix.length - 4);
header.copy(prefix, 4);
writeFileSync(
  new URL("city.pack", dir),
  gzipSync(Buffer.concat([prefix, ...chunks]), { level: 9 }),
);
for (const [name, quality] of Object.entries({
  sunset: 93,
  facades: 93,
  storefronts: 94,
  cloud: 90,
})) {
  execFileSync(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-i",
      name + ".png",
      "-c:v",
      "libwebp",
      "-quality",
      String(quality),
      "-compression_level",
      "5",
      name + ".webp",
    ],
    { cwd: dir },
  );
}
