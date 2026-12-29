// Rapier only handles local fragments. It never influences server hits.
import * as T from "three";
import RAPIER from "@dimforge/rapier3d-compat";
await RAPIER.init();
export function fragments(root) {
  const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
  const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.1, 50), floor);
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(0.41, 0.27, 0.6),
    new T.MeshStandardMaterial({ color: 0x2c2722 }),
    18,
  );
  mesh.count = 0;
  mesh.frustumCulled = false;
  root.add(mesh);
  const bodies = [],
    obj = new T.Object3D();
  let until = 0,
    elapsed = 0;
  return {
    blast(e) {
      floor.setTranslation({ x: e.x, y: e.y - 0.15, z: e.z }, true);
      while (bodies.length) world.removeRigidBody(bodies.pop());
      for (let j = 0; j < 18; j++) {
        const rnd = () => Math.random() * 16 - 8;
        const b = world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(e.x + rnd() * 0.13, e.y + 1.2, e.z + rnd() * 0.13)
            .setLinvel(rnd(), 10 + Math.random() * 6, rnd())
            .setAngvel({ x: rnd(), y: rnd(), z: rnd() }),
        );
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.205, 0.135, 0.3).setRestitution(0.48),
          b,
        );
        bodies.push(b);
      }
      until = 3;
    },
    frame(dt) {
      if (until <= 0) {
        mesh.count = 0;
        return;
      }
      until -= dt;
      elapsed += dt;
      while (elapsed > 1 / 60) {
        world.step();
        elapsed -= 1 / 60;
      }
      mesh.count = bodies.length;
      bodies.forEach((b, i) => {
        obj.position.copy(b.translation());
        obj.quaternion.copy(b.rotation());
        obj.updateMatrix();
        mesh.setMatrixAt(i, obj.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      world.free();
    },
  };
}
