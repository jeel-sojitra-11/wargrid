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
    1024,
    1024,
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
export function asphalt() {
  const r = seed(23);
  return paint(2048, 2048, (p, w) => {
    const k = w / 112;
    p.translate(w / 2, w / 2);
    p.scale(k, k);
    p.fillStyle = "#414348";
    p.fillRect(-56, -56, 112, 112);
    for (let a = 0; a < 4; a++) {
      for (let x = -10; x <= 10; x += 5) {
        p.fillStyle = "#201f3080";
        p.fillRect(x - 0.044, -56, 0.088, 45);
        for (let j = 0; j < 47; j++) {
          p.fillStyle = "#15162210";
          p.fillRect(
            x + 1.12 + (r() > 0.5 ? 2.24 : 0) + r() * 0.8,
            -56,
            r() * 0.23,
            45,
          );
        }
      }
      // Accumulated tyre wear along the four lane centres.
      for (const lane of [-7.6, -2.6, 2.6, 7.6])
        for (const offset of [-0.81, 0.81]) {
          const x = lane + offset;
          const wear = p.createLinearGradient(x - 0.6, 0, x + 0.6, 0);
          wear.addColorStop(0, "#13171c00");
          wear.addColorStop(0.5, "#1519245c");
          wear.addColorStop(1, "#13171c00");
          p.fillStyle = wear;
          p.fillRect(x - 0.6, -56, 1.2, 45);
        }
      p.fillStyle = "#dfa54b";
      p.fillRect(-0.21, -56, 0.131, 44);
      p.fillRect(0.079, -56, 0.132, 44);
      p.fillStyle = "#f0e7dc";
      for (const x of [-9.78, -5.21, 5.21, 9.78]) {
        if (Math.abs(x) > 7) p.fillRect(x - 0.083, -56, 0.166, 45);
        else
          for (let i = -56; i < -15; i += 7)
            p.fillRect(x - 0.084, i, 0.168, 3.34);
      }
      for (let x = -9.67; x < 9.8; x += 0.958)
        p.fillRect(x, -10.64, 0.484, 3.426);
      p.fillRect(0.111, -12.39, 9.73, 0.32);
      for (const x of [2.61, 7.61]) {
        p.fillRect(x - 0.129, -23, 0.258, 5);
        p.beginPath();
        p.moveTo(x - 0.74, -19);
        p.lineTo(x, -16.6);
        p.lineTo(x + 0.74, -19);
        p.lineTo(x, -18.43);
        p.fill();
      }
      p.fillStyle = "#171825";
      p.fillRect(10, -56, 0.5, 46);
      for (let j = -55; j < -11; j += 2.27) {
        p.fillStyle = "#696779";
        p.fillRect(10.03, j, 0.39, 2.204);
        if (j % 4 < -2)
          for (let i = 0; i < 9; i++) {
            p.fillStyle = "#101221";
            p.fillRect(10.078, j + i * 0.093, 0.282, 0.046);
          }
      }
      for (let i = 0; i < 4; i++) {
        const x = r() * 16 - 8,
          y = -14 - r() * 40;
        for (let j = 0; j < 6; j++) {
          p.beginPath();
          p.arc(x, y, 0.45 - j * 0.072, 0, Math.PI * 2);
          p.strokeStyle = j % 2 ? "#666471" : "#161729";
          p.lineWidth = 0.06;
          p.stroke();
        }
      }
      p.rotate(Math.PI / 2);
    }
    for (let i = 0; i < 21000; i++) {
      p.fillStyle = r() < 0.5 ? "#1d192844" : "#938b9626";
      p.fillRect(r() * 112 - 56, r() * 112 - 56, r() * 0.23, r() * 0.096);
    }
    for (let i = 0; i < 100; i++) {
      p.beginPath();
      let x = r() * 21 - 10.5,
        y = r() * 112 - 56;
      p.moveTo(x, y);
      for (let j = 0; j < 13; j++) {
        x += r() * 0.32 - 0.116;
        y += r() * 0.45 - 0.12;
        p.lineTo(x, y);
      }
      p.lineWidth = 0.025;
      p.strokeStyle = "#161728";
      p.stroke();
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
  return paint(1536, 768, (p, w, h) => {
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
