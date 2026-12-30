import * as T from "three/webgpu";
import { paint } from "./art";
import { ground, mesh } from "./mesh";
import { fleet } from "./fleet";

// Preview the actual playable mesh under fixed lighting without running the race.
export function showroom(world, lens, getCar) {
  const room = new T.Scene();
  room.background = new T.Color(0x101925);
  room.environment = world.environment;
  room.environmentIntensity = 1.45;
  const camera = new T.PerspectiveCamera(34, 1, 0.05, 85);
  camera.layers.enable(1);
  const fill = new T.HemisphereLight(0xd4edff, 0x868592, 2.1);
  const key = new T.DirectionalLight(0xffedd5, 3.6);
  key.position.set(-4, 7, -3);
  const rim = new T.DirectionalLight(0xa3d8ff, 4.2);
  rim.position.set(2, 3, 4);
  room.add(fill, key, rim);
  const floor = paint(1024, 1024, (p) => {
    const fade = p.createRadialGradient(512, 512, 0, 512, 512, 510);
    for (const [stop, color] of [
      [0, "#a9b6c8"],
      [0.14, "#69798e"],
      [0.26, "#3a4a62"],
      [0.55, "#1b283d"],
      [1, "#101925"],
    ])
      fade.addColorStop(stop, color);
    p.fillStyle = fade;
    p.fillRect(0, 0, 1024, 1024);
    for (const radius of [108, 112]) {
      p.strokeStyle = radius === 108 ? "#c3ddff99" : "#d3ecff55";
      p.lineWidth = 0.65;
      p.beginPath();
      p.arc(512, 512, radius, 0, Math.PI * 2);
      p.stroke();
    }
  });
  ground(room, new T.MeshBasicMaterial({ map: floor }), 28, 28, 0, 0, 0);
  const wall = mesh(
    room,
    new T.CylinderGeometry(13, 13, 12, 72, 1, true),
    new T.MeshBasicMaterial({
      side: T.BackSide,
      map: paint(16, 512, (p) => {
        const g = p.createLinearGradient(0, 512, 0, 0);
        for (const [y, c] of [
          [0, "#101925"],
          [0.024, "#1f3046"],
          [0.12, "#2c4361"],
          [0.44, "#101925"],
          [1, "#060917"],
        ])
          g.addColorStop(y, c);
        p.fillStyle = g;
        p.fillRect(0, 0, 16, 512);
      }),
    }),
  );
  wall.position.y = 6;
  let active, yaw, selected, lastWidth, lastHeight;
  return (preview, dt) => {
    if (!preview) {
      if (active) {
        world.add(active.root);
        active = null;
      }
      return;
    }
    const car = getCar(preview.index);
    const spec = fleet[preview.index];
    if (car !== active) {
      if (active) world.add(active.root);
      room.add(car.root);
      active = car;
      active.root.visible = true;
      active.root.position.set(0, 0, 0);
      active.root.rotation.y = 0;
      active.update(preview.pose);
      active.paintMat.color.setHex(preview.color);
    }
    if (!preview.dragged && !preview.reduce) preview.yaw += dt * 0.125;
    if (
      yaw === preview.yaw &&
      selected === preview.color &&
      lastWidth === innerWidth &&
      lastHeight === innerHeight &&
      !preview.dirty
    )
      return;
    yaw = preview.yaw;
    selected = preview.color;
    active.paintMat.color.setHex(selected);
    if (
      preview.dirty ||
      lastWidth !== innerWidth ||
      lastHeight !== innerHeight
    ) {
      lastWidth = innerWidth;
      lastHeight = innerHeight;
      const rect = preview.stage.getBoundingClientRect();
      const span = Math.max(
        (spec.length * 1.29 * innerHeight) / rect.width,
        (3.16 * innerHeight) / rect.height,
      );
      camera.fov = (2 * Math.atan(span / 15) * 180) / Math.PI;
      camera.setViewOffset(
        innerWidth,
        innerHeight,
        (innerWidth - rect.width) / 2 - rect.left,
        (innerHeight - rect.height) / 2 - rect.top,
        innerWidth,
        innerHeight,
      );
      preview.dirty = false;
    }
    camera.position.set(7.5 * Math.sin(yaw), 2.17, 7.5 * Math.cos(yaw));
    camera.lookAt(0, 0.66, 0);
    camera.updateMatrixWorld();
    lens.render(room, camera, 1);
  };
}
