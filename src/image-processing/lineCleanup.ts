import type { LineDrawingParams } from '../types';
import { applyMask, close, dilate, open, removeSmallComponents, type BinaryImage } from './morphology';
import { thin } from './thinning';

export interface CleanupOptions {
  preserveFineLines?: boolean;
}

export function cleanupLines(
  input: BinaryImage,
  mask: BinaryImage,
  width: number,
  height: number,
  params: LineDrawingParams,
  options: CleanupOptions = {},
): BinaryImage {
  const scaleBase = Math.sqrt((width * height) / (1600 * 1600));
  const minArea = Math.max(4, Math.round(params.minComponentArea * Math.max(0.45, scaleBase)));
  const minSpan = options.preserveFineLines
    ? Math.max(4, Math.round(params.minSegmentLength * 0.35))
    : Math.max(5, Math.round(params.minSegmentLength * Math.max(0.45, scaleBase)));
  const closeRadius = Math.max(0, Math.round(params.closeStrength));
  const openRadius = options.preserveFineLines ? 0 : Math.max(0, Math.round(params.openStrength));

  let lines = applyMask(input, mask);
  if (closeRadius > 0) lines = close(lines, width, height, closeRadius);
  if (openRadius > 0) lines = open(lines, width, height, openRadius);
  lines = removeSmallComponents(lines, width, height, minArea, minSpan);
  if (params.thinning > 0) lines = thin(lines, width, height, params.thinning);
  if (params.lineWidth > 1) lines = dilate(lines, width, height, Math.max(1, Math.round(params.lineWidth) - 1));
  return applyMask(lines, mask);
}

export function binaryToCanvas(
  lines: BinaryImage,
  width: number,
  height: number,
  targetWidth: number,
  targetHeight: number,
  opacity = 255,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建线图画布');
  const image = ctx.createImageData(width, height);
  for (let i = 0, j = 0; i < image.data.length; i += 4, j += 1) {
    image.data[i] = 0;
    image.data[i + 1] = 0;
    image.data[i + 2] = 0;
    image.data[i + 3] = lines[j] ? opacity : 0;
  }
  ctx.putImageData(image, 0, 0);
  if (width === targetWidth && height === targetHeight) return canvas;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetWidth;
  finalCanvas.height = targetHeight;
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) throw new Error('无法创建线图输出画布');
  finalCtx.imageSmoothingEnabled = false;
  finalCtx.drawImage(canvas, 0, 0, targetWidth, targetHeight);
  return finalCanvas;
}
