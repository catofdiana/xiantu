import type { LineDrawingParams } from '../types';
import { enhanceDarkCracks } from './crackEnhancement';
import { cleanupLines } from './lineCleanup';
import { applyMask, close, removeSmallComponents, union, type BinaryImage } from './morphology';
import { boxBlur, clamp, type ProcessingImage } from './preprocess';

interface SobelResult {
  mag: Uint8ClampedArray;
  gx: Int16Array;
  gy: Int16Array;
}

function sobel(input: Uint8ClampedArray, width: number, height: number, gain: number): SobelResult {
  const mag = new Uint8ClampedArray(width * height);
  const gxOut = new Int16Array(width * height);
  const gyOut = new Int16Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const gx =
        -input[i - width - 1] + input[i - width + 1] -
        2 * input[i - 1] + 2 * input[i + 1] -
        input[i + width - 1] + input[i + width + 1];
      const gy =
        -input[i - width - 1] - 2 * input[i - width] - input[i - width + 1] +
        input[i + width - 1] + 2 * input[i + width] + input[i + width + 1];
      gxOut[i] = gx;
      gyOut[i] = gy;
      mag[i] = clamp(Math.sqrt(gx * gx + gy * gy) * gain);
    }
  }
  return { mag, gx: gxOut, gy: gyOut };
}

function nonMaximumSuppression({ mag, gx, gy }: SobelResult, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(mag.length);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const ax = Math.abs(gx[i]);
      const ay = Math.abs(gy[i]);
      let a = i - 1;
      let b = i + 1;
      if (ay > ax * 2) {
        a = i - width;
        b = i + width;
      } else if (ax <= ay * 2) {
        if (gx[i] * gy[i] > 0) {
          a = i - width - 1;
          b = i + width + 1;
        } else {
          a = i - width + 1;
          b = i + width - 1;
        }
      }
      out[i] = mag[i] >= mag[a] && mag[i] >= mag[b] ? mag[i] : 0;
    }
  }
  return out;
}

function percentileThreshold(values: Uint8ClampedArray, mask: BinaryImage, percentile: number): number {
  const hist = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < values.length; i += 1) {
    if (!mask[i] || values[i] === 0) continue;
    hist[values[i]] += 1;
    count += 1;
  }
  if (count === 0) return 255;
  const target = Math.max(1, Math.floor(count * percentile));
  let seen = 0;
  for (let i = 0; i < 256; i += 1) {
    seen += hist[i];
    if (seen >= target) return i;
  }
  return 255;
}

function thresholdEdges(values: Uint8ClampedArray, mask: BinaryImage, params: LineDrawingParams, basePercentile: number): BinaryImage {
  const sensitivity = Math.max(0.35, Math.min(1.8, params.edgeSensitivity / 58));
  const percentile = Math.max(0.5, Math.min(0.96, basePercentile + (params.threshold - 128) / 520 - (sensitivity - 1) * 0.12));
  const threshold = Math.max(8, percentileThreshold(values, mask, percentile));
  const out = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i += 1) out[i] = mask[i] && values[i] >= threshold ? 1 : 0;
  return out;
}

function adaptiveDarkThreshold(gray: Uint8ClampedArray, mask: BinaryImage, width: number, height: number, params: LineDrawingParams): BinaryImage {
  const radius = Math.max(5, Math.round(Math.min(width, height) * 0.01));
  const mean = boxBlur(gray, width, height, radius);
  const out = new Uint8Array(gray.length);
  const threshold = Math.max(5, 20 - params.edgeSensitivity / 8);
  for (let i = 0; i < gray.length; i += 1) {
    if (mask[i] && mean[i] - gray[i] > threshold) out[i] = 1;
  }
  return out;
}

function differenceOfGaussian(gray: Uint8ClampedArray, width: number, height: number, smallRadius: number, largeRadius: number): Uint8ClampedArray {
  const small = boxBlur(gray, width, height, smallRadius);
  const large = boxBlur(gray, width, height, largeRadius);
  const out = new Uint8ClampedArray(gray.length);
  for (let i = 0; i < gray.length; i += 1) out[i] = clamp((large[i] - small[i]) * 4 + 128);
  return out;
}

export function structureContourMode(image: ProcessingImage, mask: BinaryImage, params: LineDrawingParams): BinaryImage {
  const blur = boxBlur(image.normalized, image.width, image.height, Math.max(3, params.denoise * 2));
  const response = nonMaximumSuppression(sobel(blur, image.width, image.height, Math.max(0.5, params.edgeStrength / 80)), image.width, image.height);
  let lines = thresholdEdges(response, mask, params, 0.74);
  lines = close(lines, image.width, image.height, Math.max(1, params.closeStrength));
  lines = removeSmallComponents(lines, image.width, image.height, Math.max(18, params.minComponentArea), Math.max(8, params.minSegmentLength));
  return cleanupLines(lines, mask, image.width, image.height, params);
}

export function damageBoundaryMode(image: ProcessingImage, mask: BinaryImage, params: LineDrawingParams): BinaryImage {
  const dog = differenceOfGaussian(image.enhanced, image.width, image.height, 1, Math.max(4, params.denoise + 4));
  const dogEdges = thresholdEdges(dog, mask, params, 0.82);
  const dark = adaptiveDarkThreshold(image.enhanced, mask, image.width, image.height, params);
  const cracks = params.crackEnhancement ? enhanceDarkCracks(image.enhanced, mask, image.width, image.height, params) : new Uint8Array(mask.length);
  return cleanupLines(union(dogEdges, dark, cracks), mask, image.width, image.height, params, { preserveFineLines: true });
}

export function archiveLineMode(image: ProcessingImage, mask: BinaryImage, params: LineDrawingParams): BinaryImage {
  const small = boxBlur(image.enhanced, image.width, image.height, Math.max(1, Math.round(params.denoise * 0.6)));
  const large = boxBlur(image.enhanced, image.width, image.height, Math.max(5, Math.round(params.denoise * 2.4 + 8)));
  const response = new Uint8ClampedArray(image.width * image.height);
  for (let i = 0; i < response.length; i += 1) {
    const darkLine = Math.max(0, large[i] - small[i]) * 2.6;
    const tonalBreak = Math.abs(image.normalized[i] - large[i]) * 0.55;
    response[i] = clamp(darkLine + tonalBreak);
  }
  const xdog = thresholdEdges(response, mask, params, 0.86);
  const structural = structureContourMode(image, mask, { ...params, minComponentArea: params.minComponentArea * 1.4, minSegmentLength: params.minSegmentLength * 1.3 });
  const blend = union(xdog, applyMask(structural, mask));
  return cleanupLines(blend, mask, image.width, image.height, params);
}

export function legacyMode(image: ProcessingImage, mask: BinaryImage, params: LineDrawingParams): BinaryImage {
  const blur = boxBlur(image.gray, image.width, image.height, Math.max(1, Math.round(params.denoise + 1)));
  const response = nonMaximumSuppression(sobel(blur, image.width, image.height, Math.max(0.5, params.edgeStrength / 70)), image.width, image.height);
  return cleanupLines(thresholdEdges(response, mask, params, 0.68), mask, image.width, image.height, { ...params, closeStrength: 0, openStrength: 0, thinning: 0 });
}

