import { estimateBorderColor, clamp } from './preprocess';

export type BinaryImage = Uint8Array<ArrayBufferLike>;

export function cloneBinary(input: BinaryImage): BinaryImage {
  return new Uint8Array(input);
}

export function dilate(input: BinaryImage, width: number, height: number, radius: number): BinaryImage {
  if (radius <= 0) return cloneBinary(input);
  const out = new Uint8Array(input.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let on = false;
      for (let yy = -radius; yy <= radius && !on; yy += 1) {
        const ny = y + yy;
        if (ny < 0 || ny >= height) continue;
        for (let xx = -radius; xx <= radius; xx += 1) {
          const nx = x + xx;
          if (nx >= 0 && nx < width && input[ny * width + nx]) {
            on = true;
            break;
          }
        }
      }
      out[y * width + x] = on ? 1 : 0;
    }
  }
  return out;
}

export function erode(input: BinaryImage, width: number, height: number, radius: number): BinaryImage {
  if (radius <= 0) return cloneBinary(input);
  const out = new Uint8Array(input.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let on = true;
      for (let yy = -radius; yy <= radius && on; yy += 1) {
        const ny = y + yy;
        if (ny < 0 || ny >= height) {
          on = false;
          break;
        }
        for (let xx = -radius; xx <= radius; xx += 1) {
          const nx = x + xx;
          if (nx < 0 || nx >= width || !input[ny * width + nx]) {
            on = false;
            break;
          }
        }
      }
      out[y * width + x] = on ? 1 : 0;
    }
  }
  return out;
}

export function open(input: BinaryImage, width: number, height: number, radius: number): BinaryImage {
  return dilate(erode(input, width, height, radius), width, height, radius);
}

export function close(input: BinaryImage, width: number, height: number, radius: number): BinaryImage {
  return erode(dilate(input, width, height, radius), width, height, radius);
}

export function intersectMask(a: BinaryImage, b: BinaryImage): BinaryImage {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i += 1) out[i] = a[i] && b[i] ? 1 : 0;
  return out;
}

export function applyMask(lines: BinaryImage, mask: BinaryImage): BinaryImage {
  const out = new Uint8Array(lines.length);
  for (let i = 0; i < lines.length; i += 1) out[i] = lines[i] && mask[i] ? 1 : 0;
  return out;
}

export function union(...images: BinaryImage[]): BinaryImage {
  const out = new Uint8Array(images[0]?.length ?? 0);
  images.forEach((image) => {
    for (let i = 0; i < image.length; i += 1) if (image[i]) out[i] = 1;
  });
  return out;
}

export function removeSmallComponents(input: BinaryImage, width: number, height: number, minArea: number, minSpan = 0): BinaryImage {
  const out = new Uint8Array(input.length);
  const visited = new Uint8Array(input.length);
  const queue = new Int32Array(input.length);
  const component: number[] = [];
  const neighbors = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1];

  for (let start = 0; start < input.length; start += 1) {
    if (!input[start] || visited[start]) continue;
    let head = 0;
    let tail = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    component.length = 0;
    queue[tail] = start;
    tail += 1;
    visited[start] = 1;

    while (head < tail) {
      const i = queue[head];
      head += 1;
      component.push(i);
      const x = i % width;
      const y = Math.floor(i / width);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);

      for (const offset of neighbors) {
        const ni = i + offset;
        if (ni < 0 || ni >= input.length || visited[ni] || !input[ni]) continue;
        const nx = ni % width;
        if (Math.abs(nx - x) > 1) continue;
        visited[ni] = 1;
        queue[tail] = ni;
        tail += 1;
      }
    }

    const span = Math.max(maxX - minX + 1, maxY - minY + 1);
    if (component.length >= minArea && span >= minSpan) {
      component.forEach((i) => {
        out[i] = 1;
      });
    }
  }

  return out;
}

export function largestComponent(input: BinaryImage, width: number, height: number): BinaryImage {
  const visited = new Uint8Array(input.length);
  const queue = new Int32Array(input.length);
  let best: number[] = [];
  const component: number[] = [];
  const neighbors = [-width, -1, 1, width];

  for (let start = 0; start < input.length; start += 1) {
    if (!input[start] || visited[start]) continue;
    let head = 0;
    let tail = 0;
    component.length = 0;
    queue[tail] = start;
    tail += 1;
    visited[start] = 1;
    while (head < tail) {
      const i = queue[head];
      head += 1;
      component.push(i);
      const x = i % width;
      for (const offset of neighbors) {
        const ni = i + offset;
        if (ni < 0 || ni >= input.length || visited[ni] || !input[ni]) continue;
        const nx = ni % width;
        if (Math.abs(nx - x) > 1 && (offset === -1 || offset === 1)) continue;
        visited[ni] = 1;
        queue[tail] = ni;
        tail += 1;
      }
    }
    if (component.length > best.length) best = [...component];
  }

  const out = new Uint8Array(input.length);
  best.forEach((i) => {
    out[i] = 1;
  });
  return out;
}

export function autoSubjectMask(data: Uint8ClampedArray, width: number, height: number, noiseSuppression: number): BinaryImage {
  const [br, bg, bb] = estimateBorderColor(data, width, height);
  const score = new Uint8ClampedArray(width * height);
  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.hypot(cx, cy);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 1) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const maxc = Math.max(r, g, b);
    const minc = Math.min(r, g, b);
    const x = j % width;
    const y = Math.floor(j / width);
    const centerBias = 1 - Math.min(1, Math.hypot(x - cx, y - cy) / maxDist);
    const colorDistance = Math.hypot(r - br, g - bg, b - bb);
    score[j] = clamp(colorDistance * 0.72 + (maxc - minc) * 0.52 + centerBias * 20);
  }

  const hist = new Uint32Array(256);
  for (let i = 0; i < score.length; i += 1) hist[score[i]] += 1;
  const target = Math.floor(score.length * 0.7);
  let seen = 0;
  let threshold = 28;
  for (let i = 0; i < 256; i += 1) {
    seen += hist[i];
    if (seen >= target) {
      threshold = Math.max(18, i);
      break;
    }
  }

  let mask: BinaryImage = new Uint8Array(score.length);
  let count = 0;
  for (let i = 0; i < score.length; i += 1) {
    if (score[i] >= threshold) {
      mask[i] = 1;
      count += 1;
    }
  }
  const ratio = count / score.length;
  if (ratio < 0.025 || ratio > 0.92) {
    mask.fill(1);
    return mask;
  }

  const radius = Math.max(1, Math.round(1 + noiseSuppression / 35));
  mask = close(mask, width, height, radius);
  mask = open(mask, width, height, Math.max(1, radius - 1));
  return largestComponent(mask, width, height);
}

