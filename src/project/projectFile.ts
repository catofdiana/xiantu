import { createDefaultLayers, defaultLineParams, diseaseByKey, ensureLineLayers } from '../constants/diseases';
import type { AnnotationObject, ExportOptions, NormalizedProjectFile, ProjectFileV2, ProjectFileV3, ProjectState } from '../types';
import { APP_VERSION, createInitialExportOptions, createInitialProject } from './defaults';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isDataImage(value: unknown): value is string {
  return typeof value === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function sanitizeAnnotations(value: unknown, warnings: string[]): AnnotationObject[] {
  if (!Array.isArray(value)) return [];
  const output: AnnotationObject[] = [];
  value.forEach((item, index) => {
    if (!isObject(item) || typeof item.id !== 'string' || typeof item.layerId !== 'string' || !Array.isArray(item.points) || !isObject(item.style)) {
      warnings.push(`已忽略第 ${index + 1} 个无效标注对象。`);
      return;
    }
    const points = item.points
      .filter((point): point is { x: number; y: number } => isObject(point) && Number.isFinite(point.x) && Number.isFinite(point.y))
      .map((point) => ({ x: point.x, y: point.y }));
    if (points.length === 0 && item.type !== 'text') {
      warnings.push(`已忽略没有有效坐标的标注：${item.id}`);
      return;
    }
    const diseaseKey = typeof item.diseaseKey === 'string' ? diseaseByKey(item.diseaseKey).key : undefined;
    output.push({
      id: item.id,
      layerId: item.layerId,
      diseaseKey,
      type: ['freehand', 'polygon', 'line', 'rect', 'text', 'symbol'].includes(String(item.type)) ? item.type as AnnotationObject['type'] : 'freehand',
      points,
      x: typeof item.x === 'number' ? item.x : undefined,
      y: typeof item.y === 'number' ? item.y : undefined,
      width: typeof item.width === 'number' ? item.width : undefined,
      height: typeof item.height === 'number' ? item.height : undefined,
      text: typeof item.text === 'string' ? item.text : undefined,
      symbol: typeof item.symbol === 'string' ? item.symbol as AnnotationObject['symbol'] : undefined,
      symbolSize: typeof item.symbolSize === 'number' ? item.symbolSize : undefined,
      style: {
        color: typeof item.style.color === 'string' ? item.style.color : '#111111',
        opacity: clamp(finiteNumber(item.style.opacity, 1), 0, 1),
        lineWidth: clamp(finiteNumber(item.style.lineWidth, 3), 1, 60),
        strokePattern: item.style.strokePattern === 'dash' || item.style.strokePattern === 'dot' ? item.style.strokePattern : 'solid',
        fillPattern: ['none', 'solid', 'diagonal', 'crosshatch', 'dots'].includes(String(item.style.fillPattern))
          ? item.style.fillPattern as AnnotationObject['style']['fillPattern']
          : 'none',
        fillOpacity: clamp(finiteNumber(item.style.fillOpacity, 0.2), 0, 1),
      },
    });
  });
  return output;
}

function sanitizeProject(input: Partial<ProjectState>, warnings: string[]): ProjectState {
  const base = createInitialProject();
  const imageDataUrl = input.imageDataUrl && isDataImage(input.imageDataUrl) ? input.imageDataUrl : null;
  if (input.imageDataUrl && !imageDataUrl) warnings.push('工程中的原始图片格式无效，已移除图片引用。');
  const width = finiteNumber(input.imageSize?.width, 0);
  const height = finiteNumber(input.imageSize?.height, 0);
  return {
    ...base,
    ...input,
    imageDataUrl,
    lineDataUrl: input.lineDataUrl && isDataImage(input.lineDataUrl) ? input.lineDataUrl : null,
    lineDataUrls: isObject(input.lineDataUrls) ? Object.fromEntries(Object.entries(input.lineDataUrls).filter(([, url]) => isDataImage(url))) : {},
    imageSize: width > 0 && height > 0 ? { width, height } : null,
    lineParams: { ...defaultLineParams, ...input.lineParams },
    layers: ensureLineLayers(input.layers?.length ? input.layers : createDefaultLayers()),
    annotations: sanitizeAnnotations(input.annotations, warnings),
    subjectRegion: input.subjectRegion ?? null,
    drawingAssist: { ...base.drawingAssist, ...input.drawingAssist },
    view: {
      zoom: clamp(finiteNumber(input.view?.zoom, 1), 0.05, 8),
      panX: finiteNumber(input.view?.panX, 0),
      panY: finiteNumber(input.view?.panY, 0),
    },
  };
}

function sanitizeExportOptions(input: Partial<ExportOptions> | undefined): ExportOptions {
  const base = createInitialExportOptions();
  return {
    ...base,
    ...input,
    scale: clamp(finiteNumber(input?.scale, base.scale), 1, 4),
    templatePlacement: {
      scale: clamp(finiteNumber(input?.templatePlacement?.scale, 1), 0.45, 2.2),
      offsetX: clamp(finiteNumber(input?.templatePlacement?.offsetX, 0), -420, 420),
      offsetY: clamp(finiteNumber(input?.templatePlacement?.offsetY, 0), -420, 420),
    },
    manualOnly: input?.manualOnly ?? base.manualOnly,
    blackWhite: input?.blackWhite ?? base.blackWhite,
    exportLayerMode: input?.exportLayerMode ?? base.exportLayerMode,
    templatePresetId: input?.templatePresetId ?? base.templatePresetId,
  };
}

export function createProjectFileV3(project: ProjectState, exportOptions: ExportOptions, createdAt = new Date().toISOString()): ProjectFileV3 {
  return {
    schemaVersion: 3,
    appVersion: APP_VERSION,
    createdAt,
    updatedAt: new Date().toISOString(),
    project,
    exportOptions,
  };
}

export function normalizeProjectFile(input: unknown): NormalizedProjectFile {
  const warnings: string[] = [];
  if (!isObject(input)) throw new Error('工程文件不是有效 JSON 对象。');

  let projectInput: Partial<ProjectState>;
  let exportInput: Partial<ExportOptions> | undefined;

  if (input.schemaVersion === 3) {
    const file = input as unknown as ProjectFileV3;
    projectInput = file.project;
    exportInput = file.exportOptions;
  } else if (input.version === 2 && isObject(input.project)) {
    const file = input as unknown as ProjectFileV2;
    projectInput = file.project;
    exportInput = file.exportOptions;
    warnings.push('已从 V2 工程格式迁移到 V3。');
  } else {
    projectInput = input as Partial<ProjectState>;
    exportInput = undefined;
    warnings.push('已从旧版工程格式迁移到 V3。');
  }

  return {
    project: sanitizeProject(projectInput, warnings),
    exportOptions: sanitizeExportOptions(exportInput),
    warnings,
  };
}
