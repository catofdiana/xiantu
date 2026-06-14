import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { writePsdBuffer } from 'ag-psd';

const width = 320;
const height = 220;

function imageData(fill) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const [r, g, b, a] = fill(x, y);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return { data, width, height };
}

const background = imageData((x, y) => [235 - (x % 20), 230 - (y % 18), 218, 255]);
const lines = imageData((x, y) => {
  const hit = x % 38 === 0 || y % 42 === 0 || Math.abs((x - 160) * (x - 160) + (y - 110) * (y - 110) - 3600) < 420;
  return [0, 0, 0, hit ? 210 : 0];
});
const cracks = imageData((x, y) => {
  const hit = Math.abs(y - (0.42 * x + 32 + Math.sin(x / 12) * 12)) < 2;
  return [210, 40, 40, hit ? 255 : 0];
});

const psd = {
  width,
  height,
  children: [
    { name: 'Background / 原始照片层', imageData: background },
    { name: 'Generated Line Drawing / 自动线图层', imageData: lines },
    { name: 'Cracks / 裂隙层', imageData: cracks },
  ],
};

const out = resolve('test-output/psd-smoke.psd');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(writePsdBuffer(psd)));
console.log(`PSD smoke file written: ${out}`);
