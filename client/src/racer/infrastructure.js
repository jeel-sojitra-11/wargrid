import * as T from "three/webgpu";
import { paint } from "./art";
import { region } from "./locations";
import { box, quad } from "./mesh";

const [route, crossing, accent, hotel] = {
  tokyo: ["B1", "MIRAI BAY LINE", "#00644d", "MIRAI"],
  singapore: ["M2", "MARINA BRIDGE", "#00604e", "MARINA"],
  doha: ["C3", "CORNICHE ROAD", "#124888", "PEARL"],
  como: ["L4", "GALLERIA DEL LAGO", "#155094", "VILLA LARIO"],
}[region.id];

function board(width, height, draw) {
  const map = paint(width, height, draw);
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  map.anisotropy = 8;
  return new T.MeshBasicMaterial({ map });
}

function lettering(ctx, label, x, y, size, maxWidth, color = "#fff") {
  ctx.font = "bold " + size + "px Arial, sans-serif";
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, y, maxWidth);
}

// One destination per approach, with room for the longest map name.
export function gantryFace() {
  return board(3072, 320, (p, w, h) => {
    p.fillStyle = accent;
    p.fillRect(0, 0, w, h);
    p.strokeStyle = "#fff";
    p.lineWidth = 10;
    p.beginPath();
    p.roundRect(15, 15, w - 30, h - 30, 22);
    p.stroke();
    p.fillStyle = "#091d39";
    p.beginPath();
    p.roundRect(95, 48, 310, 224, 36);
    p.fill();
    p.stroke();
    lettering(p, route, 250, 168, 166, 264);
    lettering(p, region.name, 1540, 172, 237, 2170);
    p.beginPath();
    p.moveTo(2720, 161);
    p.lineTo(2820, 65);
    p.lineTo(2920, 161);
    p.moveTo(2820, 65);
    p.lineTo(2820, 265);
    p.lineWidth = 36;
    p.stroke();
  });
}

const enamel = board(1536, 192, (p, w, h) => {
  p.fillStyle = "#142738";
  p.fillRect(0, 0, w, h);
  p.lineWidth = 5;
  p.strokeStyle = "#e4eae7";
  p.strokeRect(10, 10, w - 20, h - 20);
  p.fillStyle = accent;
  p.fillRect(16, 16, 200, h - 32);
  lettering(p, route, 118, 102, 105, 144);
  lettering(p, crossing, 859, 103, 122, 1190);
});

const stone = new T.MeshStandardMaterial({ roughness: 0.82 });
const zinc = new T.MeshStandardMaterial({ roughness: 0.39, metalness: 0.53 });

// The local +Z axis is the outward normal of the bridge parapet.
export function bridgeName(b, x, y, z, yaw, width) {
  const h = width / 8;
  const add = (g, m, col, dx, dy, dz, w, height, d) =>
    b.add(
      g,
      m,
      col,
      x + Math.cos(yaw) * dx + Math.sin(yaw) * dz,
      y + dy,
      z + Math.cos(yaw) * dz - Math.sin(yaw) * dx,
      w,
      height,
      d,
      yaw,
    );
  add(box, zinc, 0x778695, 0, 0, 0, width + 0.12, h + 0.12, 0.145);
  add(quad, enamel, 0xffffff, 0, 0, 0.079, width, h, 1);
  for (const side of [-1, 1]) {
    add(
      box,
      zinc,
      0x384658,
      side * width * 0.34,
      0.06,
      -0.15,
      0.108,
      h + 0.46,
      0.21,
    );
    add(
      box,
      zinc,
      0x374356,
      side * width * 0.34,
      h * 0.5 + 0.12,
      0.12,
      0.45,
      0.105,
      0.51,
    );
    add(
      box,
      lamp,
      0xffe6be,
      side * width * 0.34,
      h * 0.5 + 0.059,
      0.25,
      0.38,
      0.021,
      0.16,
    );
  }
}
const lamp = new T.MeshBasicMaterial();

// Faded penumbra under each span. One instanced material for every width.
const shade = new T.MeshBasicMaterial({
  transparent: true,
  depthWrite: false,
  opacity: 0.55,
  map: paint(256, 128, (p) => {
    p.filter = "blur(10px)";
    p.fillStyle = "#06101e";
    p.fillRect(20, 27, 216, 74);
  }),
});
export function castShade(b, x, z, width, depth, yaw = 0) {
  b.add(quad, shade, 0xffffff, x, 0.009, z, width, depth, 1, yaw, -Math.PI / 2);
}

const names = [hotel, "CAFFÈ", "GALLERIA", "ATELIER"];
const nameBoards = names.map((name) =>
  board(1024, 160, (p, w, h) => {
    p.fillStyle = "#101f29";
    p.fillRect(0, 0, w, h);
    p.fillStyle = "#cdb17b";
    for (const y of [5, h - 10]) p.fillRect(0, y, w, 5);
    lettering(p, name.split("").join(" "), 512, 89, 110, 925, "#ffe5ad");
  }),
);
export function facadeName(b, x, y, z, yaw, width, index) {
  b.add(
    box,
    stone,
    0x303946,
    x,
    y,
    z,
    width + 0.15,
    width * 0.16 + 0.12,
    0.24,
    yaw,
  );
  b.add(
    quad,
    nameBoards[Math.abs(index) % names.length],
    0xffffff,
    x + Math.sin(yaw) * 0.13,
    y,
    z + Math.cos(yaw) * 0.13,
    width,
    width * 0.156,
    1,
    yaw,
  );
}
