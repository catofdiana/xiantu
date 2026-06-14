import type { LineDrawingParams, SubjectRegion } from '../types';

export interface ProcessingImage {
  width: number;
  height: number;
  scale: number;
  data: Uint8ClampedArray;
  gray: Uint8ClampedArray;
  enhanced: Uint8ClampedArray;
  normalized: Uint8ClampedArray;
}

export function clamp(value: number, min = 0, max = 255): number {
  return Math.max(min, Math.min(max, value));
}

export function drawSourceToProcessingCanvas(source: HTMLImageElement, maxSide = 1800): HTMLCanvasElement {
  const sourceWidth = source.naturalWidth;
  const sourceHeight = source.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('无法创建图像处理画布');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function rgbToGray(data: Uint8ClampedArray, contrast: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length / 4);
  const safeContrast = Math.max(-180, Math.min(180, contrast));
  const factor = (259 * (safeContrast + 255)) / (255 * (259 - safeContrast));
  for (let i = 0, j = 0; i < data.length; i += 4, j += 1) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    out[j] = clamp(factor * (gray - 128) + 128);
  }
  return out;
}

export function boxBlur(input: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  if (radius <= 0) return new Uint8ClampedArray(input);
  const horizontal = new Float32Array(input.length);
  const out = new Uint8ClampedArray(input.length);
  const diameter = radius * 2 + 1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let x = -radius; x <= radius; x += 1) sum += input[row + Math.max(0, Math.min(width - 1, x))];
    for (let x = 0; x < width; x += 1) {
      horizontal[row + x] = sum / diameter;
      const removeX = Math.max(0, x - radius);
      const addX = Math.min(width - 1, x + radius + 1);
      sum += input[row + addX] - input[row + removeX];
    }
  }

  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let y = -radius; y <= radius; y += 1) sum += horizontal[Math.max(0, Math.min(height - 1, y)) * width + x];
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = clamp(Math.round(sum / diameter));
      const removeY = Math.max(0, y - radius);
      const addY = Math.min(height - 1, y + radius + 1);
      sum += horizontal[addY * width + x] - horizontal[removeY * width + x];
    }
  }

  return out;
}

export function medianBlur(input: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  if (radius <= 0) return new Uint8ClampedArray(input);
  const out = new Uint8ClampedArray(input.length);
  const values: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      values.length = 0;
      for (let yy = -radius; yy <= radius; yy += 1) {
        const ny = Math.max(0, Math.min(height - 1, y + yy));
        for (let xx = -radius; xx <= radius; xx += 1) {
          const nx = Math.max(0, Math.min(width - 1, x + xx));
          values.push(input[ny * width + nx]);
        }
      }
      values.sort((a, b) => a - b);
      out[y * width + x] = values[Math.floor(values.length / 2)];
    }
  }
  return out;
}

export function normalizeIllumination(gray: Uint8ClampedArray, width: number, height: number, params: LineDrawingParams): Uint8ClampedArray {
  const radius = Math.max(18, Math.round(Math.min(width, height) * 0.035 + params.denoise * 4));
  const background = boxBlur(gray, width, height, radius);
  const out = new Uint8ClampedArray(gray.length);
  const strength = Math.max(0, Math.min(1, params.backgroundSuppression / 100));
  for (let i = 0; i < gray.length; i += 1) {
    out[i] = clamp(gray[i] - (background[i] - 128) * strength);
  }
  return out;
}

export function localContrastEnhance(gray: Uint8ClampedArray, width: number, height: number, params: LineDrawingParams): Uint8ClampedArray {
  const localRadius = Math.max(4, Math.round(Math.min(width, height) * 0.008));
  const localMean = boxBlur(gray, width, height, localRadius);
  const out = new Uint8ClampedArray(gray.length);
  const gain = 1.12 + params.contrast / 140;
  for (let i = 0; i < gray.length; i += 1) {
    const localDetail = gray[i] - localMean[i];
    out[i] = clamp(128 + (gray[i] - 128) * 0.22 + localDetail * gain);
  }
  return out;
}

export function preprocessImage(source: HTMLImageElement, params: LineDrawingParams): ProcessingImage {
  const canvas = drawSourceToProcessingCanvas(source);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('无法读取处理画布');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const gray = rgbToGray(image.data, params.contrast);
  const denoiseRadius = params.denoise >= 4 ? 1 : 0;
  const median = medianBlur(gray, canvas.width, canvas.height, denoiseRadius);
  const smooth = boxBlur(median, canvas.width, canvas.height, Math.max(1, Math.round(params.denoise * 0.9)));
  const normalized = normalizeIllumination(smooth, canvas.width, canvas.height, params);
  const enhanced = localContrastEnhance(normalized, canvas.width, canvas.height, params);
  return {
    width: canvas.width,
    height: canvas.height,
    scale: canvas.width / source.naturalWidth,
    data: image.data,
    gray,
    enhanced,
    normalized,
  };
}

export function estimateBorderColor(data: Uint8ClampedArray, width: number, height: number): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  const step = Math.max(6, Math.floor(Math.min(width, height) / 160));
  const add = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    count += 1;
  };
  for (let x = 0; x < width; x += step) {
    add(x, 0);
    add(x, height - 1);
  }
  for (let y = 0; y < height; y += step) {
    add(0, y);
    add(width - 1, y);
  }
  return [r / count, g / count, b / count];
}

export function rasterizeSubjectRegion(region: SubjectRegion | null, width: number, height: number, scale: number): Uint8Array<ArrayBufferLike> | null {
  if (!region || region.points.length < 2) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  if (region.type === 'rect') {
    const a = region.points[0];
    const b = region.points[1];
    const x = Math.min(a.x, b.x) * scale;
    const y = Math.min(a.y, b.y) * scale;
    const w = Math.abs(b.x - a.x) * scale;
    const h = Math.abs(b.y - a.y) * scale;
    ctx.rect(x, y, w, h);
  } else {
    region.points.forEach((point, index) => {
      const x = point.x * scale;
      const y = point.y * scale;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }
  ctx.fill();
  const image = ctx.getImageData(0, 0, width, height).data;
  const mask = new Uint8Array(width * height);
  for (let i = 0, j = 3; i < mask.length; i += 1, j += 4) mask[i] = image[j] > 0 ? 1 : 0;
  return mask;
}

