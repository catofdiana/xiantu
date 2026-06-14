import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const types = readFileSync(path.join(root, 'src/types/index.ts'), 'utf8');
const defaults = readFileSync(path.join(root, 'src/project/defaults.ts'), 'utf8');
const projectFile = readFileSync(path.join(root, 'src/project/projectFile.ts'), 'utf8');
const drawingAssist = readFileSync(path.join(root, 'src/canvas/drawingAssist.ts'), 'utf8');
const drawingLifecycle = readFileSync(path.join(root, 'src/canvas/drawingLifecycle.ts'), 'utf8');
const validation = readFileSync(path.join(root, 'src/exporters/exportValidation.ts'), 'utf8');

assert(types.includes('ProjectFileV3'), 'ProjectFileV3 type is missing.');
assert(types.includes('ExportValidationResult'), 'ExportValidationResult type is missing.');
assert(defaults.includes('createInitialProject') && defaults.includes('createInitialExportOptions'), 'Default factories are missing.');
assert(projectFile.includes('normalizeProjectFile') && projectFile.includes('schemaVersion: 3'), 'Project V3 migration is missing.');
assert(projectFile.includes('sanitizeAnnotations') && projectFile.includes('isDataImage'), 'Project import validation is incomplete.');
assert(
  drawingAssist.includes('makeCirclePoints') && drawingAssist.includes('makeEllipsePoints') && drawingAssist.includes('makeRectPoints'),
  'Shape regularization helpers are missing.',
);
assert(drawingAssist.includes('autoStraightLine') && drawingAssist.includes('autoRectangle'), 'Shape regularization options are incomplete.');
assert(drawingLifecycle.includes('finalizeDrawingAnnotation') && drawingLifecycle.includes('makeVisibleMinimalMark'), 'Drawing lifecycle visibility guard is missing.');
assert(types.includes('DrawingModeState') && types.includes('minVisibleStrokeLength'), 'Drawing workflow types are incomplete.');
assert(validation.includes('validateExport') && validation.includes('手绘轮廓'), 'Export validation is missing manual outline guard.');

console.log('Unit smoke passed: core enterprise contracts are present.');
