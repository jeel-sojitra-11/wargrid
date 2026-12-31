import * as T from "three/webgpu";
import { Batch } from "./mesh";
import { block, districtScale } from "./drive";

export const footprint = new T.Matrix4().makeScale(districtScale, 1, districtScale);

// Each cell owns only a CPU recipe. Draw all loaded cells with one instanced
// draw per geometry/material, keeping buffers across cell and origin changes.
export function streamedBlocks(scene, build) {
  const loaded = new Map(),
    batches = new Map();
  let lastX, lastZ;
  return (view) => {
    const { ix, iz, origin } = view;
    if (ix === lastX && iz === lastZ && !view.rebased) return;
    lastX = ix;
    lastZ = iz;
    for (const [key, cell] of loaded) {
      if (
        cell.i < ix - 3 ||
        cell.i >= ix + 3 ||
        cell.j < iz - 3 ||
        cell.j >= iz + 3
      )
        loaded.delete(key);
    }
    const lists = new Map();
    for (let i = ix - 3; i < ix + 3; i++)
      for (let j = iz - 3; j < iz + 3; j++) {
        const id = i + "/" + j;
        if (!loaded.has(id)) {
          const b = new Batch();
          build(b, i, j);
          loaded.set(id, { i, j, rows: b.rows });
        }
        for (const [key, row] of loaded.get(id).rows) {
          if (!lists.has(key))
            lists.set(key, { g: row.g, m: row.m, count: 0, items: [] });
          const entry = lists.get(key);
          entry.count += row.list.length;
          entry.items.push({
            x: (i + 0.5) * block - origin.x,
            z: (j + 0.5) * block - origin.z,
            list: row.list,
          });
        }
      }
    for (const o of batches.values()) o.visible = false;
    for (const [key, { g, m, count, items }] of lists) {
      let o = batches.get(key);
      if (!o || o.instanceMatrix.count < count) {
        if (o) {
          scene.remove(o);
          o.dispose();
        }
        const size = Math.max(8, 2 ** Math.ceil(Math.log2(count * 1.18)));
        o = new T.InstancedMesh(g, m, size);
        o.setColorAt(0, new T.Color());
        o.frustumCulled = false;
        o.userData.batch = [
          new Float32Array(size * 16),
          new Float32Array(size * 3),
        ];
        batches.set(key, o);
        scene.add(o);
      }
      o.visible = true;
      const [mat, col] = o.userData.batch;
      let n = 0;
      for (const { x, z, list } of items)
        for (const [matrix, color] of list) {
          matrix.toArray(mat, n * 16);
          mat[n * 16 + 12] += x;
          mat[n * 16 + 14] += z;
          color.toArray(col, n * 3);
          n++;
        }
      o.userData.previous = null;
      o.userData.used = n;
    }
  };
}
