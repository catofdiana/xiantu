import type { LineDrawingParams } from '../types';
import type { BinaryImage } from './morphology';

export function enhanceDarkCracks(gray: Uint8ClampedArray, mask: BinaryImage, width: number, height: number, params: LineDrawingParams): BinaryImage {
  const out = new Uint8Array(width * height);
  const sensitivity = Math.max(0.3, Math.min(1.4, params.edgeSensitivity / 58));
  const threshold = Math.max(8, 24 / sensitivity);
  const dirs = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ];

  for (let y = 2; y < height - 2; y += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      const i = y * width + x;
      if (!mask[i]) continue;
      const center = gray[i];
      let best = 0;
      for (const [dx, dy] of dirs) {
        const a = gray[(y + dy) * width + x + dx];
        const b = gray[(y - dy) * width + x - dx];
        const c = gray[(y + 2 * dy) * width + x + 2 * dx];
        const d = gray[(y - 2 * dy) * width + x - 2 * dx];
        const sideAverage = (a + b + c + d) / 4;
        best = Math.max(best, sideAverage - center);
      }
      if (best >= threshold) out[i] = 1;
    }
  }

  return out;
}

