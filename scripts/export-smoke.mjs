import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const psdExporter = readFileSync(path.join(root, 'src/exporters/psdExporter.ts'), 'utf8');
const pngExporter = readFileSync(path.join(root, 'src/exporters/pngExporter.ts'), 'utf8');
const svgExporter = readFileSync(path.join(root, 'src/exporters/svgExporter.ts'), 'utf8');
const validation = readFileSync(path.join(root, 'src/exporters/exportValidation.ts'), 'utf8');
const diseases = readFileSync(path.join(root, 'src/constants/diseases.ts'), 'utf8');

[
  '00_Template Base',
  'Legend /',
  'Template Info',
].forEach((token) => assert(psdExporter.includes(token), `Template PSD contract missing token: ${token}`));

assert(diseases.includes('Manual Object Outline') && diseases.includes('手绘轮廓层'), 'Manual outline PSD layer contract is missing.');
assert(psdExporter.includes('writePsdBuffer'), 'PSD writer is missing.');
assert(psdExporter.includes('canvasToBlob'), 'Template PNG must use Promise based canvasToBlob.');
assert(pngExporter.includes('async function exportPng') && pngExporter.includes('canvasToBlob'), 'PNG exporter is not Promise based.');
assert(svgExporter.includes('async function exportSvg'), 'SVG exporter is not Promise based.');
assert(
  validation.includes('template-png') && validation.includes('template-psd') && validation.includes('PSD 没有可写入的图层'),
  'Export validation does not cover template and PSD cases.',
);

console.log('Export smoke passed: exporter contracts are present.');
