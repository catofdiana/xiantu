import type { BinaryImage } from './morphology';

function transitions(p: number[]): number {
  let count = 0;
  for (let i = 0; i < 8; i += 1) {
    if (p[i] === 0 && p[(i + 1) % 8] === 1) count += 1;
  }
  return count;
}

function neighborCount(p: number[]): number {
  return p.reduce((sum, value) => sum + value, 0);
}

export function thin(input: BinaryImage, width: number, height: number, iterations: number): BinaryImage {
  if (iterations <= 0) return new Uint8Array(input);
  let current = new Uint8Array(input);
  const maxIterations = Math.max(1, Math.min(12, iterations));

  for (let pass = 0; pass < maxIterations; pass += 1) {
    let changed = false;
    for (let step = 0; step < 2; step += 1) {
      const remove: number[] = [];
      for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
          const i = y * width + x;
          if (!current[i]) continue;
          const p2 = current[i - width];
          const p3 = current[i - width + 1];
          const p4 = current[i + 1];
          const p5 = current[i + width + 1];
          const p6 = current[i + width];
          const p7 = current[i + width - 1];
          const p8 = current[i - 1];
          const p9 = current[i - width - 1];
          const p = [p2, p3, p4, p5, p6, p7, p8, p9];
          const n = neighborCount(p);
          const s = transitions(p);
          const m1 = step === 0 ? p2 * p4 * p6 : p2 * p4 * p8;
          const m2 = step === 0 ? p4 * p6 * p8 : p2 * p6 * p8;
          if (n >= 2 && n <= 6 && s === 1 && m1 === 0 && m2 === 0) remove.push(i);
        }
      }
      remove.forEach((i) => {
        current[i] = 0;
        changed = true;
      });
    }
    if (!changed) break;
  }

  return current;
}

