import type { AnnotationStyle } from '../types';

export function applyStrokePattern(ctx: CanvasRenderingContext2D, pattern: AnnotationStyle['strokePattern']): void {
  if (pattern === 'dash') ctx.setLineDash([10, 7]);
  else if (pattern === 'dot') ctx.setLineDash([2, 7]);
  else ctx.setLineDash([]);
}

export function makeFillPattern(ctx: CanvasRenderingContext2D, style: AnnotationStyle, blackWhite = false): CanvasPattern | string | null {
  if (style.fillPattern === 'none') return null;
  if (style.fillPattern === 'solid') return blackWhite ? `rgba(80,80,80,${style.fillOpacity})` : style.color;

  const tile = document.createElement('canvas');
  tile.width = 12;
  tile.height = 12;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;
  tctx.strokeStyle = blackWhite ? '#555' : style.color;
  tctx.fillStyle = blackWhite ? '#555' : style.color;
  tctx.lineWidth = 1.4;
  tctx.globalAlpha = Math.max(0.25, style.fillOpacity);

  if (style.fillPattern === 'diagonal') {
    tctx.beginPath();
    tctx.moveTo(-3, 12);
    tctx.lineTo(12, -3);
    tctx.moveTo(3, 15);
    tctx.lineTo(15, 3);
    tctx.stroke();
  }

  if (style.fillPattern === 'crosshatch') {
    tctx.beginPath();
    tctx.moveTo(0, 6);
    tctx.lineTo(12, 6);
    tctx.moveTo(6, 0);
    tctx.lineTo(6, 12);
    tctx.stroke();
  }

  if (style.fillPattern === 'dots') {
    tctx.beginPath();
    tctx.arc(3, 3, 1.3, 0, Math.PI * 2);
    tctx.arc(9, 9, 1.3, 0, Math.PI * 2);
    tctx.fill();
  }

  return ctx.createPattern(tile, 'repeat');
}
