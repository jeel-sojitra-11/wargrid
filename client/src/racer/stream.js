import { block, nearestCanal, street } from "./drive.js";

// Simulation and records use global metres. GPU transforms and shader inputs
// stay in a small local frame even after driving thousands of kilometres.
export function createView() {
  const view = {
    car: {},
    rivals: [],
    traffic: [],
    nodes: [],
    origin: { x: 0, z: 0 },
  };
  function local(out, src) {
    Object.assign(out, src);
    out.x -= view.origin.x;
    out.z -= view.origin.z;
    return out;
  }
  function actors(target, source, remainder = 0) {
    target.length = source.length;
    source.forEach((actor, i) => {
      const out = (target[i] = local(target[i] ?? {}, actor));
      if (remainder) {
        const delta = (actor.speed ?? actor.v) * remainder;
        out.x += Math.sin(actor.yaw) * delta;
        out.z -= Math.cos(actor.yaw) * delta;
        out.travel += delta;
      }
    });
  }
  return (w, remainder = 0) => {
    const c = w.car,
      size = block * 8;
    const x = Math.round(c.x / size) * size,
      z = Math.round(c.z / size) * size;
    view.rebased = x !== view.origin.x || z !== view.origin.z;
    if (view.rebased || view.source !== c) {
      view.car = {};
      view.source = c;
    }
    Object.assign(view.origin, { x, z });
    const car = local(view.car, c);
    // Predict only the fractional physics tick, keeping contacts and gates authoritative.
    const sin = Math.sin(c.yaw),
      cos = Math.cos(c.yaw);
    car.x += (sin * c.v + cos * c.lat) * remainder;
    car.z += (sin * c.lat - cos * c.v) * remainder;
    car.yaw += c.spin * remainder;
    car.travel += c.v * remainder;
    const motion = w.mode === "grid" || w.mode === "result" ? 0 : remainder;
    actors(view.rivals, w.rivals, motion);
    actors(view.traffic, w.traffic, motion);
    actors(view.nodes, w.nodes);
    view.cp = w.cp;
    view.mode = w.mode;
    view.ix = street(c.x) / block;
    view.iz = street(c.z) / block;
    view.canal = nearestCanal(c.x) - x;
    return view;
  };
}
