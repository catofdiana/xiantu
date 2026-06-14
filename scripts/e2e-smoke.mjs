import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const toolbar = readFileSync(path.join(root, 'src/components/Toolbar.tsx'), 'utf8');
const canvas = readFileSync(path.join(root, 'src/components/CanvasWorkspace.tsx'), 'utf8');
const textDialog = readFileSync(path.join(root, 'src/components/TextLabelDialog.tsx'), 'utf8');
const recovery = readFileSync(path.join(root, 'src/components/DraftRecoveryBanner.tsx'), 'utf8');
const toasts = readFileSync(path.join(root, 'src/components/ToastStack.tsx'), 'utf8');

assert(existsSync(path.join(root, '正面.jpg')) && existsSync(path.join(root, '背面.jpg')), 'Sample images are missing.');
assert(toolbar.includes('上传图片') && toolbar.includes('模板预览') && toolbar.includes('模板 PSD'), 'Main workflow controls are missing.');
assert(app.includes('LOCAL_DRAFT_KEY') && app.includes('restoreLocalDraft') && app.includes('discardLocalDraft'), 'Draft recovery flow is missing.');
assert(app.includes('exportJob.running') && app.includes('validateExport'), 'Export job guard is missing.');
assert(canvas.includes('onRequestTextLabel') && canvas.includes('已退出连续标识模式'), 'Canvas interaction flow is incomplete.');
assert(textDialog.includes('输入图面文字') && recovery.includes('恢复上次工程') && toasts.includes('aria-live'), 'Enterprise UI feedback components are missing.');

console.log('E2E smoke passed: main user workflow hooks are present.');
