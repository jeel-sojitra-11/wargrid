import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const racerAssets = [
  "apex-drive.svg",
  "tokyo-wide.webp",
  "tokyo-portrait.webp",
  "city.pack",
  "lighting.webp",
  "tarmac.webp",
  "lawn.webp",
  "paving.webp",
  "signs.webp",
  "cloud.webp",
  "sunset.webp",
  "facades.webp",
  "storefronts.webp",
];
const offlineAssets = [
  ...racerAssets.map(file => "racer/" + file),
  ...readdirSync(new URL("./public/licenses/", import.meta.url))
    .filter(name => name.endsWith(".txt")).map(name => "licenses/" + name),
];
const offline = {
  name: "wargrid-offline",
  apply: "build",
  enforce: "post",
  generateBundle(_, bundle) {
    const files = [
      "/",
      "/wargrid.html",
      ...offlineAssets.map((file) => "/" + file),
      "/shift.svg",
      "/mark.svg",
      ...Object.keys(bundle)
        .filter((f) => /\.(js|css|woff2)$/.test(f))
        .map((f) => "/" + f),
    ];
    const template = readFileSync(
      new URL("./src/offline.js", import.meta.url),
      "utf8",
    );
    const revision = createHash("sha256").update(files.join("|") + template);
    for (const file of offlineAssets)
      revision.update(
        readFileSync(new URL("./public/" + file, import.meta.url)),
      );
    const version = revision.digest("hex").slice(0, 12);
    this.emitFile({
      type: "asset",
      fileName: "offline.js",
      source: template
        .replace("ASSET_LIST", JSON.stringify(files))
        .replace("REVISION", version),
    });
  },
};
export default defineConfig({
  optimizeDeps: { include: ["@dimforge/rapier3d-compat"] },
  plugins: [react(), tailwindcss(), offline],
  server: { host: "0.0.0.0", port: 5173, strictPort: true },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("./index.html", import.meta.url)),
        wargrid: fileURLToPath(new URL("./wargrid.html", import.meta.url)),
      },
    },
  },
});
