import type { GoldBall } from "../math/engine";
import { ballCreditLabel } from "../math/engine";
import type { SymbolId } from "../math/config";

/** Draws one cabinet symbol into a cell. Original art, built from shapes. */

export function drawSymbol(
  ctx: CanvasRenderingContext2D,
  symbol: SymbolId,
  x: number,
  y: number,
  w: number,
  h: number,
  ball: GoldBall | null,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  switch (symbol) {
    case "COIN":
      drawBall(ctx, w, h, ball ? ballCreditLabel(ball) : "", ball?.kind ?? "credits", time);
      break;
    case "WILD":
      drawTrophy(ctx, w, h);
      break;
    case "SCATTER":
      drawJacket(ctx, w, h);
      break;
    case "BAG":
      drawBag(ctx, w, h);
      break;
    case "DRIVER":
      drawDriver(ctx, w, h);
      break;
    case "CART":
      drawCart(ctx, w, h);
      break;
    case "FLAG":
      drawFlag(ctx, w, h);
      break;
    default:
      drawCard(ctx, w, h, symbol === "T10" ? "10" : symbol);
  }
  ctx.restore();
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  label: string,
  kind: GoldBall["kind"] | "credits",
  time: number,
): void {
  const cx = w / 2;
  const cy = h / 2 + h * 0.02;
  const r = Math.min(w, h) * 0.36;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.45)";
  ctx.shadowBlur = r * 0.25;
  ctx.shadowOffsetY = r * 0.12;
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  g.addColorStop(0, "#fff8dc");
  g.addColorStop(0.45, "#f0c14b");
  g.addColorStop(0.78, "#c4841a");
  g.addColorStop(1, "#7a4e0c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "#fff3c4";
  ctx.lineWidth = Math.max(2, r * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(122, 78, 12, .28)";
  for (const [dx, dy] of [
    [-0.35, -0.15],
    [0.05, -0.38],
    [0.38, -0.05],
    [-0.2, 0.28],
    [0.22, 0.32],
  ]) {
    ctx.beginPath();
    ctx.arc(cx + dx * r, cy + dy * r, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }

  drawLaurel(ctx, cx, cy, r);

  const shine = 0.15 + 0.1 * Math.sin(time / 500);
  const sg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  sg.addColorStop(0, `rgba(255,255,255,${shine})`);
  sg.addColorStop(0.4, "rgba(255,255,255,0)");
  sg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  if (!label) return;
  const color =
    kind === "mini" ? "#e9fff0" : kind === "minor" ? "#e7f0ff" : kind === "major" ? "#f6e8ff" : "#3d2208";
  ctx.fillStyle = color;
  ctx.strokeStyle = kind === "credits" ? "rgba(255,236,180,.35)" : "rgba(0,0,0,.45)";
  ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = r * (label.length > 4 ? 0.42 : label.length > 2 ? 0.5 : 0.62);
  ctx.font = `700 ${size}px Oswald, sans-serif`;
  while (size > 8 && ctx.measureText(label).width > r * 1.35) {
    size -= 1;
    ctx.font = `700 ${size}px Oswald, sans-serif`;
  }
  ctx.strokeText(label, cx, cy + r * 0.02);
  ctx.fillText(label, cx, cy + r * 0.02);
}

function drawLaurel(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.strokeStyle = "#b8860b";
  ctx.fillStyle = "#d4a017";
  ctx.lineWidth = Math.max(1, r * 0.05);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.15, r * 1.18, side === -1 ? Math.PI * 0.72 : Math.PI * 0.28, side === -1 ? Math.PI * 1.22 : Math.PI * -0.22, side === -1);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = side === -1 ? Math.PI * (0.85 + i * 0.1) : Math.PI * (0.15 - i * 0.1);
      const px = cx + Math.cos(a) * r * 1.18;
      const py = cy + r * 0.15 + Math.sin(a) * r * 1.18;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a + (side === -1 ? -0.6 : 0.6));
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.1, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawTrophy(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  const top = h * 0.12;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.35)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  const g = ctx.createLinearGradient(cx - w * 0.2, top, cx + w * 0.2, top + h * 0.7);
  g.addColorStop(0, "#fff6d2");
  g.addColorStop(0.4, "#f0c14b");
  g.addColorStop(1, "#a56b12");
  ctx.fillStyle = g;
  ctx.strokeStyle = "#fff1c2";
  ctx.lineWidth = 2;
  roundCup(ctx, cx, top + h * 0.02, w * 0.34, h * 0.32);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - w * 0.2, top + h * 0.16, w * 0.09, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(cx + w * 0.2, top + h * 0.16, w * 0.09, Math.PI * 1.5, Math.PI * 0.5);
  ctx.lineWidth = Math.max(3, w * 0.035);
  ctx.stroke();
  ctx.fillRect(cx - w * 0.035, top + h * 0.32, w * 0.07, h * 0.12);
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.18, top + h * 0.46);
  ctx.lineTo(cx + w * 0.18, top + h * 0.46);
  ctx.lineTo(cx + w * 0.14, top + h * 0.54);
  ctx.lineTo(cx - w * 0.14, top + h * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#fff8e0";
  star(ctx, cx, top + h * 0.16, w * 0.06, w * 0.028);
  ctx.fill();

  ribbon(ctx, cx, top + h * 0.64, w * 0.46, h * 0.16, "WILD");
}

function drawJacket(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const x = (px: number) => w * px;
  const y = (py: number) => h * py;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.4)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.moveTo(x(0.22), y(0.28));
  ctx.lineTo(x(0.34), y(0.16));
  ctx.lineTo(x(0.44), y(0.3));
  ctx.lineTo(x(0.5), y(0.22));
  ctx.lineTo(x(0.56), y(0.3));
  ctx.lineTo(x(0.66), y(0.16));
  ctx.lineTo(x(0.78), y(0.28));
  ctx.lineTo(x(0.9), y(0.58));
  ctx.lineTo(x(0.76), y(0.66));
  ctx.lineTo(x(0.7), y(0.48));
  ctx.lineTo(x(0.68), y(0.82));
  ctx.lineTo(x(0.32), y(0.82));
  ctx.lineTo(x(0.3), y(0.48));
  ctx.lineTo(x(0.24), y(0.66));
  ctx.lineTo(x(0.1), y(0.58));
  ctx.closePath();
  ctx.fillStyle = "#15924c";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#f6e2a4";
  ctx.lineWidth = Math.max(2, w * 0.028);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#f7f3e8";
  ctx.beginPath();
  ctx.moveTo(x(0.5), y(0.26));
  ctx.lineTo(x(0.42), y(0.42));
  ctx.lineTo(x(0.58), y(0.42));
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#08381c";
  ctx.lineWidth = Math.max(1.5, w * 0.02);
  ctx.beginPath();
  ctx.moveTo(x(0.44), y(0.3));
  ctx.lineTo(x(0.36), y(0.62));
  ctx.moveTo(x(0.56), y(0.3));
  ctx.lineTo(x(0.64), y(0.62));
  ctx.stroke();

  ctx.fillStyle = "#f0c14b";
  for (const py of [0.5, 0.62, 0.74]) {
    ctx.beginPath();
    ctx.arc(x(0.5), y(py), Math.max(2.2, w * 0.032), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBag(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w / 2;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "#e6ebf0";
  ctx.lineWidth = Math.max(2.5, w * 0.035);
  const clubs = [
    { x: -0.16, head: "#f0c14b", r: 0.055 },
    { x: 0, head: "#d5dbe2", r: 0.045 },
    { x: 0.16, head: "#9aa6b2", r: 0.05 },
  ];
  for (const club of clubs) {
    ctx.beginPath();
    ctx.moveTo(cx + w * club.x * 0.45, h * 0.4);
    ctx.lineTo(cx + w * club.x, h * 0.16);
    ctx.stroke();
    ctx.fillStyle = club.head;
    ctx.beginPath();
    ctx.arc(cx + w * club.x, h * 0.14, w * club.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowColor = "rgba(0,0,0,.35)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  const g = ctx.createLinearGradient(cx - w * 0.2, h * 0.3, cx + w * 0.2, h);
  g.addColorStop(0, "#c4894a");
  g.addColorStop(0.45, "#8a4e24");
  g.addColorStop(1, "#4a2812");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.16, h * 0.4);
  ctx.bezierCurveTo(cx - w * 0.28, h * 0.55, cx - w * 0.26, h * 0.78, cx - w * 0.12, h * 0.86);
  ctx.quadraticCurveTo(cx, h * 0.94, cx + w * 0.12, h * 0.86);
  ctx.bezierCurveTo(cx + w * 0.26, h * 0.78, cx + w * 0.28, h * 0.55, cx + w * 0.16, h * 0.4);
  ctx.quadraticCurveTo(cx, h * 0.32, cx - w * 0.16, h * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#2a160c";
  ctx.beginPath();
  ctx.ellipse(cx, h * 0.4, w * 0.15, h * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f0c14b";
  roundRect(ctx, cx - w * 0.07, h * 0.55, w * 0.14, h * 0.05, 3);
  ctx.fill();
}

function drawDriver(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.35)";
  ctx.shadowBlur = 6;
  ctx.translate(w * 0.68, h * 0.28);
  ctx.rotate(-0.35);
  const g = ctx.createLinearGradient(-w * 0.2, 0, w * 0.16, 0);
  g.addColorStop(0, "#f7f8f8");
  g.addColorStop(0.62, "#d5dbe1");
  g.addColorStop(0.63, "#5d666e");
  g.addColorStop(1, "#2f363c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w * 0.22, -h * 0.06);
  ctx.quadraticCurveTo(-w * 0.02, -h * 0.16, w * 0.16, -h * 0.05);
  ctx.lineTo(w * 0.16, h * 0.07);
  ctx.quadraticCurveTo(-w * 0.02, h * 0.16, -w * 0.22, h * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "#d5dbe1";
  ctx.lineWidth = Math.max(4, w * 0.04);
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.78);
  ctx.lineTo(w * 0.58, h * 0.36);
  ctx.stroke();
  ctx.strokeStyle = "#7a4520";
  ctx.lineWidth = Math.max(7, w * 0.075);
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.78);
  ctx.lineTo(w * 0.32, h * 0.66);
  ctx.stroke();
  ctx.restore();
}

function drawCart(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const y = h * 0.42;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.3)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#f4f1e6";
  roundRect(ctx, w * 0.16, y, w * 0.62, h * 0.24, 8);
  ctx.fill();
  ctx.fillStyle = "#e7d7a4";
  ctx.beginPath();
  ctx.moveTo(w * 0.28, y);
  ctx.lineTo(w * 0.36, y - h * 0.16);
  ctx.lineTo(w * 0.7, y - h * 0.16);
  ctx.lineTo(w * 0.74, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(w * 0.4, y + h * 0.04, w * 0.16, h * 0.08);
  ctx.fillStyle = "#222";
  for (const x of [w * 0.3, w * 0.66]) {
    ctx.beginPath();
    ctx.arc(x, y + h * 0.28, w * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cfcfcf";
    ctx.beginPath();
    ctx.arc(x, y + h * 0.28, w * 0.035, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#222";
  }
  ctx.fillStyle = "#8d5a2b";
  roundRect(ctx, w * 0.62, y - h * 0.02, w * 0.12, h * 0.16, 3);
  ctx.fill();
}

function drawFlag(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const x = w * 0.42;
  ctx.fillStyle = "#1f7a3a";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.78, w * 0.28, h * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f4f4f4";
  ctx.lineWidth = Math.max(3, w * 0.03);
  ctx.beginPath();
  ctx.moveTo(x, h * 0.74);
  ctx.lineTo(x, h * 0.16);
  ctx.stroke();
  ctx.fillStyle = "#d23a3a";
  ctx.beginPath();
  ctx.moveTo(x, h * 0.18);
  ctx.lineTo(x + w * 0.28, h * 0.28);
  ctx.lineTo(x, h * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f7f7f7";
  ctx.beginPath();
  ctx.arc(w * 0.58, h * 0.74, w * 0.045, 0, Math.PI * 2);
  ctx.fill();
}

function drawCard(ctx: CanvasRenderingContext2D, w: number, h: number, letter: string): void {
  const cx = w / 2;
  const cy = h / 2;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.4)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  const g = ctx.createLinearGradient(0, cy - h * 0.3, 0, cy + h * 0.3);
  g.addColorStop(0, "#fff6d4");
  g.addColorStop(0.45, "#f2c94c");
  g.addColorStop(1, "#a87416");
  ctx.fillStyle = g;
  ctx.strokeStyle = "rgba(90, 50, 8, .45)";
  ctx.lineWidth = Math.max(2, w * 0.02);
  ctx.font = `900 ${letter === "10" ? h * 0.42 : h * 0.52}px Cinzel, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.strokeText(letter, cx, cy + h * 0.02);
  ctx.fillText(letter, cx, cy + h * 0.02);
  ctx.restore();

  ctx.fillStyle = "#d4a84b";
  leafSprig(ctx, w * 0.16, cy, -0.8, w);
  leafSprig(ctx, w * 0.84, cy, 0.8, w);
}

function leafSprig(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, w: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.035, w * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function ribbon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  text: string,
): void {
  ctx.save();
  ctx.fillStyle = "#8e1d1d";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy - h / 2);
  ctx.lineTo(cx + w / 2 + w * 0.08, cy);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2 - w * 0.08, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff6d8";
  ctx.font = `700 ${h * 0.62}px Cinzel, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 1);
  ctx.restore();
}

function roundCup(ctx: CanvasRenderingContext2D, cx: number, top: number, width: number, height: number): void {
  ctx.beginPath();
  ctx.moveTo(cx - width / 2, top);
  ctx.lineTo(cx + width / 2, top);
  ctx.quadraticCurveTo(cx + width * 0.42, top + height, cx + width * 0.16, top + height);
  ctx.lineTo(cx - width * 0.16, top + height);
  ctx.quadraticCurveTo(cx - width * 0.42, top + height, cx - width / 2, top);
  ctx.closePath();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + i * (Math.PI / 5);
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawEmptyTee(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + h * 0.08, w * 0.22, h * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(240, 215, 140, .18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(w, h) * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawLockRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number,
): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const pulse = 0.55 + 0.45 * Math.sin(time / 220);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 226, 140, ${0.45 + pulse * 0.5})`;
  ctx.lineWidth = 3;
  ctx.shadowColor = "rgba(255, 200, 60, .8)";
  ctx.shadowBlur = 12;
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 12);
  ctx.stroke();
  ctx.restore();
  void cx;
  void cy;
}
