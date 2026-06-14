import type { StandardSymbol } from '../types';

export function drawStandardSymbol(
  ctx: CanvasRenderingContext2D,
  symbol: StandardSymbol,
  x: number,
  y: number,
  size: number,
  color = '#111',
): void {
  const half = size / 2;
  const left = x - half;
  const top = y - half;
  const right = x + half;
  const bottom = y + half;
  const w = Math.max(2, size / 15);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);

  if (symbol === 'layeredDeposit') {
    ctx.strokeRect(left + size * 0.22, top + size * 0.28, size * 0.56, size * 0.44);
    for (let i = 0; i < 5; i += 1) {
      const sx = left + size * (0.24 + i * 0.12);
      ctx.beginPath();
      ctx.moveTo(sx + size * 0.02, top + size * 0.70);
      ctx.lineTo(sx + size * 0.18, top + size * 0.30);
      ctx.stroke();
    }
  } else if (symbol === 'surfaceEncrustation') {
    ctx.beginPath();
    ctx.moveTo(x, top + size * 0.22);
    ctx.lineTo(right - size * 0.18, y);
    ctx.lineTo(x, bottom - size * 0.22);
    ctx.lineTo(left + size * 0.18, y);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(left + size * 0.18, y);
    ctx.lineTo(right - size * 0.18, y);
    ctx.stroke();
  } else if (symbol === 'pitting') {
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const cx = left + size * (0.25 + col * 0.25);
        const cy = top + size * (0.30 + row * 0.36);
        ctx.beginPath();
        ctx.moveTo(cx - size * 0.08, cy - size * 0.10);
        ctx.lineTo(cx, cy + size * 0.12);
        ctx.lineTo(cx + size * 0.08, cy - size * 0.10);
        ctx.stroke();
      }
    }
  } else if (symbol === 'hole' || symbol === 'mineralization') {
    const r = symbol === 'hole' ? size * 0.20 : size * 0.15;
    const centers = symbol === 'hole'
      ? [[x, y]]
      : [[x - size * 0.20, y - size * 0.12], [x + size * 0.20, y - size * 0.12], [x, y + size * 0.16]];
    centers.forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, size * 0.035), 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (symbol === 'fracture') {
    ctx.beginPath();
    ctx.moveTo(left + size * 0.12, y);
    ctx.lineTo(left + size * 0.32, y);
    ctx.lineTo(left + size * 0.39, top + size * 0.20);
    ctx.lineTo(left + size * 0.48, bottom - size * 0.18);
    ctx.lineTo(left + size * 0.58, top + size * 0.20);
    ctx.lineTo(left + size * 0.68, bottom - size * 0.18);
    ctx.lineTo(left + size * 0.76, y);
    ctx.lineTo(right - size * 0.12, y);
    ctx.stroke();
  } else if (symbol === 'crack') {
    ctx.beginPath();
    ctx.moveTo(left + size * 0.12, bottom - size * 0.10);
    ctx.lineTo(left + size * 0.32, top + size * 0.60);
    ctx.lineTo(left + size * 0.45, top + size * 0.50);
    ctx.lineTo(left + size * 0.58, top + size * 0.62);
    ctx.lineTo(left + size * 0.74, top + size * 0.22);
    ctx.lineTo(right - size * 0.10, top + size * 0.12);
    ctx.stroke();
    for (const bx of [0.38, 0.55, 0.72]) {
      ctx.beginPath();
      ctx.moveTo(left + size * bx, top + size * (0.56 - bx * 0.15));
      ctx.lineTo(left + size * (bx + 0.04), top + size * (0.42 - bx * 0.05));
      ctx.stroke();
    }
  } else if (symbol === 'loss') {
    ctx.beginPath();
    ctx.moveTo(left + size * 0.10, bottom - size * 0.12);
    ctx.lineTo(left + size * 0.18, top + size * 0.32);
    ctx.lineTo(left + size * 0.48, top + size * 0.12);
    ctx.lineTo(right - size * 0.08, top + size * 0.54);
    ctx.lineTo(right - size * 0.20, bottom - size * 0.12);
    ctx.closePath();
    ctx.stroke();
    for (let i = -1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(left + size * (0.16 + i * 0.20), bottom - size * 0.18);
      ctx.lineTo(left + size * (0.50 + i * 0.20), top + size * 0.24);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(left + size * (0.22 + i * 0.20), top + size * 0.25);
      ctx.lineTo(left + size * (0.58 + i * 0.20), bottom - size * 0.20);
      ctx.stroke();
    }
  } else if (symbol === 'deformation') {
    ctx.beginPath();
    ctx.moveTo(left + size * 0.10, top + size * 0.70);
    ctx.bezierCurveTo(left + size * 0.30, top + size * 0.55, left + size * 0.42, top + size * 0.10, left + size * 0.62, top + size * 0.20);
    ctx.lineTo(right - size * 0.08, top + size * 0.62);
    ctx.stroke();
  } else if (symbol === 'microorganism') {
    for (let col = 0; col < 3; col += 1) {
      for (let row = 0; row < 2; row += 1) {
        const cx = left + size * (0.25 + col * 0.25);
        const cy = top + size * (0.28 + row * 0.36);
        ctx.beginPath();
        ctx.moveTo(cx, cy + size * 0.12);
        ctx.lineTo(cx, cy - size * 0.12);
        ctx.moveTo(cx, cy - size * 0.12);
        ctx.lineTo(cx - size * 0.07, cy - size * 0.04);
        ctx.moveTo(cx, cy - size * 0.12);
        ctx.lineTo(cx + size * 0.07, cy - size * 0.04);
        ctx.stroke();
      }
    }
  } else {
    ctx.beginPath();
    ctx.arc(x, y, size * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - size * 0.18, y);
    ctx.lineTo(x + size * 0.18, y);
    ctx.moveTo(x, y - size * 0.18);
    ctx.lineTo(x, y + size * 0.18);
    ctx.stroke();
  }

  ctx.restore();
}
