import { MANUAL_OUTLINE_LAYER_ID } from '../constants/diseases';
import type { ExportValidationResult, ProjectState } from '../types';
import { getTemplateSourceRect } from './psdExporter';

type ExportKind = 'png' | 'svg' | 'psd' | 'template-png' | 'template-psd';

export function validateExport(project: ProjectState, kind: ExportKind, manualOnly: boolean): ExportValidationResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  if (!project.imageSize) errors.push('请先上传图片并生成工作区。');

  const visibleLayers = project.layers.filter((layer) => layer.visible);
  if (visibleLayers.length === 0) errors.push('没有可导出的可见图层。');

  if (manualOnly || kind.startsWith('template')) {
    const outlineCount = project.annotations.filter((annotation) => annotation.layerId === MANUAL_OUTLINE_LAYER_ID).length;
    const diseaseCount = project.annotations.filter((annotation) => Boolean(annotation.diseaseKey)).length;
    if (outlineCount === 0) errors.push('正式模板导出前请先绘制手绘轮廓。');
    if (diseaseCount === 0) warnings.push('当前没有病害标注，模板将只包含手绘轮廓和制图信息。');
  }

  if (kind === 'template-png' || kind === 'template-psd') {
    const rect = getTemplateSourceRect(project, manualOnly);
    if (rect.width <= 1 || rect.height <= 1) errors.push('模板主体裁切范围无效。');
    if (project.imageSize && (rect.width > project.imageSize.width * 0.98 || rect.height > project.imageSize.height * 0.98)) {
      warnings.push('模板将使用接近整张图片的范围；建议只绘制主体轮廓后再导出。');
    }
  }

  if (kind === 'psd' || kind === 'template-psd') {
    const candidateLayers = project.layers.filter((layer) => layer.visible || layer.kind === 'line');
    if (candidateLayers.length === 0) errors.push('PSD 没有可写入的图层。');
  }

  return { ok: errors.length === 0, warnings, errors };
}
