import * as T from "three/webgpu";
import { seed } from "./drive";
export function paint(w, h, draw, raw = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const p = c.getContext("2d");
  draw(p, w, h);
  const t = new T.CanvasTexture(c);
  if (!raw) t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function gradient(p, h, ...colors) {
  const g = p.createLinearGradient(0, 0, 0, h);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  p.fillStyle = g;
}
export const halo = () =>
  paint(128, 128, (p) => {
    const g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
    ["#fff", "#ffffff72", "#ffffff21", "#ffffff09", "#ffffff00"].forEach(
      (c, i) => g.addColorStop([0, 0.1, 0.32, 0.68, 1][i], c),
    );
    p.fillStyle = g;
    p.fillRect(0, 0, 128, 128);
  });
export function noise() {
  const r = seed(97);
  return paint(
    512,
    512,
    (p, w, h) => {
      const img = p.createImageData(w, h);
      for (let i = 0; i < img.data.length; i += 4) {
        img.data[i] = r() * 255;
        img.data[i + 1] = r() * 255;
        img.data[i + 2] = r() * 255;
        img.data[i + 3] = 255;
      }
      p.putImageData(img, 0, 0);
    },
    true,
  );
}
// One junction and four half-blocks. Distances match the driving grid in metres.
export function asphalt() {
  const random = seed(1231),
    wear = seed(714);
  return paint(3072, 3072, (p, w) => {
    const white = "#eeeae0",
      amber = "#f3ae36";
    p.translate(w / 2, w / 2);
    p.scale(w / 112, w / 112);
    function rect(color, x, y, width, height) {
      p.fillStyle = color;
      p.fillRect(x, y, width, height);
    }
    function line(color, width, points) {
      p.beginPath();
      for (const [x, y] of points) p.lineTo(x, y);
      p.strokeStyle = color;
      p.lineWidth = width;
      p.stroke();
    }
    rect("#4a4b50", -56, -56, 112, 112);
    for (let a = 0; a < 4; a++) {
      // Slightly different paving passes with a smooth, worn tyre path.
      for (const x of [-7.55, -2.6, 2.6, 7.55]) {
        const pass = p.createLinearGradient(x - 2.5, 0, x + 2.5, 0);
        for (const [t, tone] of [
          [0, "#383940"],
          [0.05, "#48494e"],
          [0.19, "#4b4d52"],
          [0.34, "#404146"],
          [0.5, "#4e5055"],
          [0.66, "#404146"],
          [0.84, "#4b4d52"],
          [1, "#424348"],
        ])
          pass.addColorStop(t, tone);
        rect(pass, x - 2.5, -56, 5, 45.5);
        for (let j = 0; j < 185; j++) {
          const y = -55 + random() * 39;
          rect(
            random() < 0.5 ? "#cecab10a" : "#1318210e",
            x - 2.35 + random() * 4.7,
            y,
            0.018 + random() * 0.073,
            random() * 5,
          );
        }
      }
      // Cold joints between passes of the paver. Slight meander keeps them
      // independent of the precisely surveyed road paint.
      for (const seam of [-4.81, 0.41, 4.87]) {
        const points = [];
        for (let i = 0; i < 90; i++)
          points.push([
            seam + 0.05 * Math.sin(i * 0.13 + a) + wear() * 0.028,
            -56 + i * 0.5,
          ]);
        line("#1719218a", 0.044, points);
        line(
          "#ddd5bc25",
          0.021,
          points.map(([x, y]) => [x + 0.035, y]),
        );
      }
      // Flush cast-iron covers with concentric rims and a ribbed centre.
      for (const [x, y] of [
        [-6.17, -39 + a * 2],
        [3.92, -28 - a * 5],
      ]) {
        p.save();
        p.translate(x, y);
        for (const [r, col] of [
          [0.45, "#37383b"],
          [0.39, "#1c1e22"],
          [0.36, "#777674"],
          [0.33, "#303236"],
          [0.3, "#54565a"],
        ]) {
          p.beginPath();
          p.arc(0, 0, r, 0, Math.PI * 2);
          p.fillStyle = col;
          p.fill();
        }
        p.rotate(0.6);
        for (let k = -4; k <= 4; k++) {
          const len = Math.sqrt(0.078 - (k * 0.061) ** 2);
          rect("#2e3036", k * 0.061 - 0.014, -len, 0.028, 2 * len);
        }
        p.restore();
      }
      // Double amber centre, inset markers, full white edge lines.
      for (const side of [-1, 1]) {
        rect(amber, side * 0.16 - 0.073, -56, 0.146, 44.2);
        for (let i = 0; i < 6; i++) {
          const y = -55 + i * 7.4;
          rect(white, side * 5.12 - 0.087, y, 0.174, 3.46);
          rect("#16191e", side * 5.12 - 0.09, y + 3.62, 0.18, 0.135);
          rect("#fbf5dd", side * 5.12 - 0.053, y + 3.63, 0.106, 0.055);
        }
        rect("#242731", side * 9.82 - 0.68, -56, 1.36, 45.5);
        rect(white, side * 9.18 - 0.085, -56, 0.17, 45.5);
        rect("#568689", side * 9.48 - 0.142, -56, 0.284, 45.5);
        // Angled rumble strips sit flush with the outside drainage channel.
        for (let n = 0; n < 30; n++) {
          const y = -56 + n * 1.515;
          p.beginPath();
          p.moveTo(side * 9.68, y);
          p.lineTo(side * 10.28, y + 0.3);
          p.lineTo(side * 10.28, y + 1.815);
          p.lineTo(side * 9.68, y + 1.515);
          p.closePath();
          p.fillStyle = n % 2 ? "#e6e3dc" : "#d74a3b";
          p.fill();
        }
        for (let n = 0; n < 3; n++) {
          const y = -22 - 14 * n;
          rect("#272932", side * 9.84 - 0.285, y, 0.57, 0.88);
          for (let i = 0; i < 8; i++)
            rect(
              "#626267",
              side * 9.84 - 0.25,
              y + 0.055 + 0.103 * i,
              0.5,
              0.032,
            );
        }
      }
      for (let i = 0; i < 11; i++) {
        rect("#242325", -0.073, -54 + i * 4, 0.146, 0.17);
        rect("#ffcc5e", -0.05, -53.985 + i * 4, 0.1, 0.103);
      }
      // Compact zebra crossing and stop line, keeping the junction clear.
      for (let i = -9; i <= 9; i++)
        rect("#deddd7", i * 0.96 - 0.206, -13, 0.412, 2.32);
      rect(white, 0.31, -14.11, 8.95, 0.28);
      for (const x of [2.6, 7.55]) {
        rect("#e5e3db", x - 0.106, -23, 0.212, 4.2);
        line("#e5e3db", 0.235, [
          [x - 0.61, -20.31],
          [x, -18.62],
          [x + 0.61, -20.31],
        ]);
      }
      // Rubber dust and stone chips break up the otherwise solid paint.
      for (let i = 0; i < 3400; i++) {
        const y = -56 + wear() * 45;
        const x =
          i % 3 === 0
            ? (wear() - 0.5) * 0.6
            : (wear() < 0.5 ? -1 : 1) *
              ((i % 2 ? 9.18 : 5.12) + (wear() - 0.5) * 0.2);
        rect("#24252840", x, y, 0.01 + wear() * 0.04, 0.018 + wear() * 0.13);
      }
      for (let k = 0; k < 2; k++) {
        const x = 2.6 + k * 4.95;
        for (const side of [-1, 1]) {
          const track = p.createLinearGradient(0, -35, 0, -10);
          track.addColorStop(0, "#17191e00");
          track.addColorStop(0.82, "#17191e58");
          track.addColorStop(1, "#17191e00");
          for (let t = 0; t < 6; t++)
            rect(track, x + 0.85 * side - 0.138 + t * 0.05, -35, 0.042, 25);
        }
      }
      // Curved traces of turning traffic softened into the intersection.
      for (let n = 0; n < 52; n++) {
        p.beginPath();
        p.arc(
          10.5,
          -10.5,
          7.9 + (n % 2 ? 1 : -1) * 0.83 + random() * 0.56 - 0.28,
          Math.PI / 2,
          Math.PI,
        );
        p.strokeStyle = "#2526300b";
        p.lineWidth = random() * 0.16;
        p.stroke();
      }
      p.rotate(Math.PI / 2);
    }
  });
}
// Crop five whole floors between matching lintels. Separate tiles let mipmaps
// wrap vertically without bleeding adjacent buildings into the skyline.
export function facade(image, type) {
  const rows = [
    [6, 580],
    [10, 590],
    [635, 1210],
    [637, 1237],
  ];
  const [top, bottom] = rows[type];
  const sx = image.width / 1254,
    sy = image.height / 1254;
  return paint(640, 576, (p, w, h) => {
    p.drawImage(
      image,
      ((type % 2) * 627 + 2) * sx,
      top * sy,
      623 * sx,
      (bottom - top) * sy,
      0,
      0,
      w,
      h,
    );
  });
}

export function lawn() {
  const r = seed(932);
  return paint(512, 512, (p, w, h) => {
    p.fillStyle = "#445a36";
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < 95; i++) {
      const x = r() * w,
        y = r() * h,
        radius = r() * 90 + 10;
      const patch = p.createRadialGradient(x, y, 0, x, y, radius);
      patch.addColorStop(0, r() < 0.5 ? "#9a9e5461" : "#1c372774");
      patch.addColorStop(1, "#42573100");
      p.fillStyle = patch;
      p.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    p.lineWidth = 0.9;
    for (let i = 0; i < 49000; i++) {
      const x = r() * w,
        y = r() * h;
      p.strokeStyle = r() < 0.5 ? "#b7b96d75" : "#19362575";
      p.beginPath();
      p.moveTo(x, y);
      p.lineTo(x + r() * 4 - 2, y - r() * 5);
      p.stroke();
    }
  });
}
export function paving() {
  const r = seed(912);
  return paint(512, 512, (p, w, h) => {
    p.fillStyle = "#444342";
    p.fillRect(0, 0, w, h);
    for (let row = 0; row < 16; row++)
      for (let col = -1; col < 8; col++) {
        const x = col * 64 + (row % 2) * 32,
          y = row * 32;
        const tone = 144 + Math.floor(r() * 30);
        p.fillStyle = "rgb(" + [tone, tone - 1, tone - 3].join(",") + ")";
        p.fillRect(x, y, 63, 31);
        p.fillStyle = "#fff8ef66";
        p.fillRect(x, y, 62, 1);
        p.fillStyle = "#2e2c3240";
        p.fillRect(x, y + 29, 62, 2);
      }
    for (let i = 0; i < 25000; i++) {
      p.fillStyle = r() > 0.5 ? "#fff8ef38" : "#20212635";
      p.fillRect(r() * w, r() * h, 1.5, 1.5);
    }
  });
}
const signs = [
  ["歌舞伎町", "KABUKICHO", "#ff2554", "#fff6d2"],
  ["電脳都市", "CYBER CITY", "#071e37", "#38ffef"],
  ["ラーメン", "RAMEN", "#ffdd9d", "#c02323"],
  ["楽園", "PARADISE", "#39082e", "#ff4b96"],
  ["天空酒店", "SKY HOTEL", "#0a1429", "#ffb33a"],
  ["新宿駅", "SHINJUKU", "#bafaff", "#103567"],
  ["居酒屋", "IZAKAYA", "#961723", "#ffe8b3"],
  ["未来技研", "MIRAI LABS", "#28214f", "#c7acff"],
  ["極楽温泉", "ONSEN", "#161731", "#ff7465"],
  ["ゲーム", "ARCADE", "#155468", "#b0fff3"],
  ["自動車", "MOTORS", "#ff4e24", "#ffe9bf"],
  ["深夜営業", "24 HOURS", "#161535", "#ffda3f"],
  ["東京", "TOKYO", "#191938", "#ff3356"],
  ["寿司", "SUSHI", "#e4edde", "#1f1c28"],
  ["夜市", "MARKET", "#11283a", "#4affdb"],
  ["地下鉄", "METRO", "#20466b", "#fff9dc"],
];
export function signage() {
  return paint(2048, 3072, (p) => {
    signs.forEach(([jp, en, bg, ink], i) => {
      p.save();
      p.translate((i % 8) * 256, Math.floor(i / 8) * 1024);
      p.fillStyle = bg;
      p.fillRect(0, 0, 256, 1024);
      p.lineWidth = 5;
      p.strokeStyle = ink;
      p.strokeRect(13, 14, 230, 996);
      p.textAlign = "center";
      p.textBaseline = "middle";
      p.fillStyle = ink;
      p.shadowColor = ink;
      p.shadowBlur = 13;
      p.font = '900 180px "Yu Gothic",sans-serif';
      [...jp].forEach((char, j) => {
        const y = 112 + (796 / jp.length) * (j + 0.5);
        p.fillText(char, 128, y);
        p.strokeText(char, 128, y);
      });
      p.font = "bold 29px Arial";
      p.fillText(en, 128, 956, 201);
      p.beginPath();
      p.arc(128, 78, 36, 0, 7);
      p.fill();
      p.fillStyle = bg;
      p.fillRect(75, 74, 106, 6);
      p.restore();
      p.save();
      p.translate((i % 4) * 512, 2048 + Math.floor(i / 4) * 256);
      p.fillStyle = bg;
      p.fillRect(0, 0, 512, 256);
      p.fillStyle = ink;
      p.font = 'bold 147px "Yu Gothic",sans-serif';
      p.textAlign = "center";
      p.save();
      p.translate(145, 0);
      p.scale(0.34, 1);
      p.fillText(jp, 0, 170);
      p.restore();
      p.font = "bold 96px Arial";
      p.fillText(en, 377, 157, 202);
      p.fillRect(253, 59, 2, 132);
      p.fillRect(24, 18, 464, 4);
      p.fillRect(24, 232, 464, 4);
      p.restore();
    });
  });
}
export function environment(panorama, azimuth) {
  const r = seed(29);
  return paint(1024, 512, (p, w, h) => {
    // Three's equirectangular maps face -Z at u=0.25. Match the dome's
    // angular offset and horizon before adding the surrounding street.
    const shift = (0.25 + azimuth / (2 * Math.PI) - 0.469) * w;
    const height = (h * 2) / Math.PI;
    gradient(p, h, "#15345d", "#aa8780", "#292933", "#121920");
    p.fillRect(0, 0, w, h);
    for (const x of [shift, shift + w])
      p.drawImage(panorama, x, h * 0.5 - height * 0.573, w, height);
    const skyline = ["#202638", "#35343d", "#191f2d", "#45404a"];
    for (let x = 0; x < w;) {
      const width = 22 + Math.floor(r() * 63);
      const street = Math.abs(Math.cos((x / w) * 2 * Math.PI)) < 0.19;
      const roof = h * (street ? 0.46 : 0.21 + r() * 0.19);
      p.fillStyle = skyline[Math.floor(r() * skyline.length)];
      p.fillRect(x, roof, width, h * 0.53 - roof);
      for (let y = roof + 3; y < h * 0.505; y += 11)
        for (let j = x + 2; j < x + width - 7; j += 9) {
          p.fillStyle =
            r() > 0.75 ? (r() > 0.5 ? "#ffd093" : "#e5f4ff") : "#526177";
          p.fillRect(j, y, 7, 6);
        }
      if (!street && r() > 0.38) {
        p.fillStyle = ["#ff904c", "#fd5342", "#78ddff", "#fff9ea"][
          Math.floor(r() * 4)
        ];
        p.fillRect(x + 1, roof + 7, 4, h * 0.47 - roof);
      }
      x += width;
    }
    const asphalt = p.createLinearGradient(0, h * 0.52, 0, h);
    asphalt.addColorStop(0, "#524546");
    asphalt.addColorStop(0.4, "#272835");
    asphalt.addColorStop(1, "#0c101b");
    p.fillStyle = asphalt;
    p.fillRect(0, h * 0.52, w, h * 0.48);
  });
}
export function foliage() {
  // High-detail botanical broadleaf cluster with pointed leaves, midribs, and shaded inner depth.
  const rng = seed(15);
  return paint(512, 512, (p) => {
    // Slender interior branching twigs
    p.strokeStyle = "#3f3229";
    p.lineCap = "round";
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + (rng() - 0.5) * 0.4;
      p.lineWidth = 4 + rng() * 3;
      p.beginPath();
      p.moveTo(256, 256);
      p.quadraticCurveTo(
        256 + Math.cos(a + 0.2) * 85,
        256 + Math.sin(a + 0.2) * 85,
        256 + Math.cos(a) * 165,
        256 + Math.sin(a) * 165,
      );
      p.stroke();
    }
    // Draw layered pointed leaves from dark inner crown to bright sunlit tips
    for (let i = 0; i < 760; i++) {
      const d = Math.pow(rng(), 0.58) * 218;
      const a = rng() * 6.283;
      const x = 256 + Math.sin(a) * d;
      const y = 256 + Math.cos(a) * d;
      const len = 14 + rng() * 18;
      const wid = len * (0.38 + rng() * 0.16);
      const rot = a + (rng() - 0.5) * 1.1;
      const sun = clamp01(
        0.32 + (1 - y / 512) * 0.45 + (d / 220) * 0.28 + rng() * 0.18,
      );
      const l = Math.round(92 + sun * 155);
      p.save();
      p.translate(x, y);
      p.rotate(rot);
      p.fillStyle = `rgb(${l},${Math.min(255, Math.round(l * 1.04))},${Math.round(l * 0.94)})`;
      p.beginPath();
      p.moveTo(-len * 0.2, 0);
      p.quadraticCurveTo(len * 0.25, -wid, len, 0);
      p.quadraticCurveTo(len * 0.25, wid, -len * 0.2, 0);
      p.fill();
      // Subtle center midrib vein for realism
      p.strokeStyle = `rgba(255,255,245,${0.2 + sun * 0.25})`;
      p.lineWidth = 1;
      p.beginPath();
      p.moveTo(-len * 0.1, 0);
      p.lineTo(len * 0.82, 0);
      p.stroke();
      p.restore();
    }
  });
}
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
export function blossom() {
  // Real Japanese sakura cherry blossom clusters with 5 notched petals and golden stamens.
  const rng = seed(411);
  return paint(512, 512, (p) => {
    p.strokeStyle = "#4d2c36";
    p.lineCap = "round";
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      p.lineWidth = 3.5;
      p.beginPath();
      p.moveTo(256, 256);
      p.lineTo(256 + Math.cos(a) * 165, 256 + Math.sin(a) * 165);
      p.stroke();
    }
    for (let i = 0; i < 375; i++) {
      const d = Math.pow(rng(), 0.56) * 212;
      const a = rng() * 6.283;
      const x = 256 + Math.sin(a) * d;
      const y = 256 + Math.cos(a) * d;
      const rad = 8 + rng() * 12;
      const bright = clamp01(0.45 + (1 - y / 512) * 0.4 + rng() * 0.2);
      const rCol = Math.round(215 + bright * 40);
      const gCol = Math.round(140 + bright * 90);
      const bCol = Math.round(168 + bright * 72);
      p.save();
      p.translate(x, y);
      p.rotate(rng() * 6.283);
      for (let k = 0; k < 5; k++) {
        p.save();
        p.rotate((k * Math.PI * 2) / 5);
        p.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
        p.beginPath();
        p.moveTo(0, 0);
        p.bezierCurveTo(
          -rad * 0.65,
          -rad * 0.5,
          -rad * 0.45,
          -rad * 1.15,
          -rad * 0.1,
          -rad * 0.96,
        );
        p.lineTo(0, -rad * 0.78);
        p.lineTo(rad * 0.1, -rad * 0.96);
        p.bezierCurveTo(rad * 0.45, -rad * 1.15, rad * 0.65, -rad * 0.5, 0, 0);
        p.fill();
        p.restore();
      }
      p.fillStyle = "#b83b68";
      p.beginPath();
      p.arc(0, 0, rad * 0.22, 0, 6.283);
      p.fill();
      p.fillStyle = "#ffe58c";
      for (let st = 0; st < 4; st++) {
        const sa = st * 1.57 + 0.3;
        p.fillRect(
          Math.cos(sa) * rad * 0.24 - 1,
          Math.sin(sa) * rad * 0.24 - 1,
          2,
          2,
        );
      }
      p.restore();
    }
  });
}
export function frond() {
  // Real pinnate palm frond with tapered rachis and sweeping feather leaflets.
  const rng = seed(829);
  return paint(512, 512, (p) => {
    p.strokeStyle = "#8ca860";
    p.lineWidth = 10;
    p.lineCap = "round";
    p.beginPath();
    p.moveTo(256, 495);
    p.lineTo(256, 18);
    p.stroke();
    for (let i = 0; i < 38; i++) {
      const t = i / 37;
      const y = 472 - t * 442;
      const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * 218 + 18;
      const bright = Math.round(135 + t * 90 + rng() * 25);
      for (const side of [-1, 1]) {
        const tipX = 256 + side * span * (0.88 + rng() * 0.14);
        const tipY = y - 28 - t * 24 + rng() * 14;
        p.fillStyle = `rgb(${Math.round(bright * 0.74)},${Math.min(255, bright)},${Math.round(bright * 0.62)})`;
        p.beginPath();
        p.moveTo(256, y + 6);
        p.quadraticCurveTo(256 + side * span * 0.48, y - 16, tipX, tipY);
        p.quadraticCurveTo(256 + side * span * 0.44, y + 6, 256, y - 6);
        p.fill();
      }
    }
  });
}
export function bark() {
  const rng = seed(331);
  return paint(256, 256, (p, w, h) => {
    p.fillStyle = "#3b2c2a";
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const bw = 2 + rng() * 7;
      const bh = 24 + rng() * 75;
      p.fillStyle =
        rng() > 0.55 ? "#251a19" : rng() > 0.25 ? "#543f38" : "#434c3a"; // subtle moss tone
      p.fillRect(x, y, bw, bh);
      p.fillRect(x, y - h, bw, bh);
    }
  });
}
