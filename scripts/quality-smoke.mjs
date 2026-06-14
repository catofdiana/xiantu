import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const scanRoots = ['src', 'scripts', 'README.md', 'package.json'];
const sourceExtensions = new Set(['.css', '.html', '.js', '.json', '.md', '.mjs', '.ts', '.tsx']);
const mojibakeTokens = ['�', 'Ã', 'Â', '鍥', '鐥', '鏂', '瀵', '鈥', '脳', '宸蹭', '紭鍖', '绾垮', '閫'];

function walk(target, files = []) {
  const absolute = path.join(root, target);
  if (!existsSync(absolute)) return files;
  const stat = statSync(absolute);
  if (stat.isFile()) {
    if (sourceExtensions.has(path.extname(absolute))) files.push(absolute);
    return files;
  }
  for (const entry of readdirSync(absolute)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.npm-cache') continue;
    walk(path.join(target, entry), files);
  }
  return files;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const files = scanRoots.flatMap((target) => walk(target));
const mojibakeHits = [];

for (const file of files) {
  if (path.basename(file) === 'quality-smoke.mjs') continue;
  const text = readFileSync(file, 'utf8');
  for (const token of mojibakeTokens) {
    if (text.includes(token)) {
      mojibakeHits.push(`${path.relative(root, file)} contains ${token}`);
    }
  }
}

assert(mojibakeHits.length === 0, `Mojibake tokens found:\n${mojibakeHits.join('\n')}`);

const requiredFiles = [
  'src/App.tsx',
  'src/components/CanvasWorkspace.tsx',
  'src/components/TemplatePreviewModal.tsx',
  'src/exporters/psdExporter.ts',
  'src/canvas/drawingAssist.ts',
];

for (const file of requiredFiles) {
  assert(existsSync(path.join(root, file)), `Required file missing: ${file}`);
}

const toolbar = readFileSync(path.join(root, 'src/components/Toolbar.tsx'), 'utf8');
const preview = readFileSync(path.join(root, 'src/components/TemplatePreviewModal.tsx'), 'utf8');
const exporter = readFileSync(path.join(root, 'src/exporters/psdExporter.ts'), 'utf8');
const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

assert(toolbar.includes('手绘轮廓') && toolbar.includes('模板预览') && toolbar.includes('操作教程'), 'Toolbar is missing primary workflow labels.');
assert(preview.includes('主体缩放') && preview.includes('导出模板 PSD'), 'Template preview controls are incomplete.');
assert(exporter.includes('00_Template Base') && exporter.includes('Template Info'), 'Template PSD layer names are missing.');
assert(app.includes('ProjectFileV3') && app.includes('runExport'), 'Project save/export safeguards are missing.');
assert(pkg.scripts?.build && pkg.scripts?.['test:psd'] && pkg.scripts?.['test:quality'], 'Package scripts are incomplete.');

console.log(`Quality smoke passed: ${files.length} source files scanned.`);
