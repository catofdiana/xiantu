import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const scanRoots = ['src', 'scripts'];
const extensions = new Set(['.ts', '.tsx', '.mjs', '.css']);
const failures = [];

function walk(target) {
  const full = path.join(root, target);
  const stat = statSync(full);
  if (stat.isDirectory()) {
    for (const entry of readdirSync(full)) walk(path.join(target, entry));
    return;
  }
  if (!extensions.has(path.extname(full))) return;
  const text = readFileSync(full, 'utf8');
  if (/\t/.test(text)) failures.push(`${target}: contains tabs`);
  if (/\r\n/.test(text)) failures.push(`${target}: uses CRLF; keep LF for stable diffs`);
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    if (/[ \t]$/.test(line)) failures.push(`${target}:${index + 1}: trailing whitespace`);
    if (line.length > 180) failures.push(`${target}:${index + 1}: line longer than 180 chars`);
  });
}

scanRoots.forEach(walk);

if (failures.length) {
  throw new Error(`Format check failed:\n${failures.slice(0, 80).join('\n')}`);
}

console.log('Format check passed.');
