import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const offline = {
  name: "wargrid-offline",
  apply: "build",
  enforce: "post",
  generateBundle(_, bundle) {
    const files = [
      "/",
      "/mark.svg",
      ...Object.keys(bundle)
        .filter((f) => /\.(js|css|woff2)$/.test(f))
        .map((f) => "/" + f),
    ];
    const template = readFileSync(
      new URL("./src/offline.js", import.meta.url),
      "utf8",
    );
    const version = createHash("sha256")
      .update(files.join("|") + template)
      .digest("hex")
      .slice(0, 12);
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
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
});
