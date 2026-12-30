import { WebGPURenderer } from "three/webgpu";

// Start adapter discovery while the city modules draw their procedural maps.
export const canvas = document.querySelector("#view");
export const renderer = new WebGPURenderer({
  canvas,
  antialias: false,
  forceWebGL: location.search.includes("webgl") || !navigator.gpu,
  powerPreference: "high-performance",
});
export const deviceReady = renderer.init();
