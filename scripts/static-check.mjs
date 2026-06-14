import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const files = [];
const banned = [
  { pattern: /window\.alert\(/, message: 'Use ToastStack instead of window.alert.' },
  { pattern: /window\.prompt\(/, message: 'Use TextLabelDialog instead of window.prompt.' },
  { pattern: /as any\b/, message: 'Avoid as any in production source.' },
  { pattern: /TODO|FIXME/, message: 'Resolve TODO/FIXME before release.' },
];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry)) files.push(full);
  }
}

walk(path.join(root, 'src'));

const failures = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const rule of banned) {
    if (rule.pattern.test(text)) {
      failures.push(`${path.relative(root, file)}: ${rule.message}`);
    }
  }
}

if (failures.length) {
  throw new Error(`Static check failed:\n${failures.join('\n')}`);
}

console.log(`Static check passed: ${files.length} TypeScript files scanned.`);
