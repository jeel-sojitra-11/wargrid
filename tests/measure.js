import { createGame, tick } from "../shared/game.js";
import { snapshot } from "../shared/protocol.js";
import { deflateRawSync } from "node:zlib";
const s = createGame({ seed: 9475, mode: "Solo" });
const start = performance.now(),
  frames = [];
for (let i = 0; i < 1800; i++) {
  tick(s);
  if (s.tick % 2 === 0) frames.push(JSON.stringify(snapshot(s, 0, 0)));
}
const seconds = (performance.now() - start) / 1000;
console.log({
  secondsFor60Simulated: seconds.toFixed(3),
  heapMiB: (process.memoryUsage().heapUsed / 1048576).toFixed(1),
  snapshotBytesPerSecond: Math.round(
    frames.reduce((total, row) => total + Buffer.byteLength(row), 0) / 60,
  ),
  deflatedBytesPerSecond: Math.round(
    frames.reduce((total, row) => total + deflateRawSync(row).length, 0) / 60,
  ),
});
