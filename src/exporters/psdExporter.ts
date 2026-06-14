import { writePsdBuffer } from 'ag-psd';
import { getObjectBounds, renderSingleLayerToCanvas, type RenderAssets } from '../canvas/render';
import { drawStandardSymbol } from '../canvas/standardSymbols';
import { MANUAL_OUTLINE_LAYER_ID, diseaseByKey } from '../constants/diseases';
import type { ExportOptions, ProjectState, TemplatePlacement } from '../types';
import { canvasToBlob } from '../utils/canvas';
import { downloadBlob } from '../utils/download';

const DEFAULT_TITLE = '\u6587\u7269\u540d\u79f0\uff08\u6b63\u9762\uff09';
const TEMPLATE_SIZE = { width: 2483, height: 3512 };
const DIAGRAM_CONTENT_BOX = { x: 610, y: 525, width: 1260, height: 1260 };

interface SourceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function exportPsd(project: ProjectState, assets: RenderAssets, options: Pick<ExportOptions, 'blackWhite'>): Promise<void> {
  if (!project.imageSize) throw new Error('\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684 PSD \u5c3a\u5bf8');

  const children = project.layers
    .filter((layer) => layer.visible || (layer.kind === 'line' && assets.lineImages?.[layer.id]))
    .map((layer) => ({
      name: layer.psdName,
      opacity: Math.round((layer.opacity / 100) * 255),
      hidden: !layer.visible,
      canvas: renderSingleLayerToCanvas(project, assets, layer, options),
    }));

  const buffer = writePsdBuffer({ width: project.imageSize.width, height: project.imageSize.height, children });
  downloadBlob(new Blob([buffer], { type: 'image/vnd.adobe.photoshop' }), '\u6587\u7269\u75c5\u5bb3\u7ebf\u56fe_\u5206\u5c42.psd');
}

function pageCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TEMPLATE_SIZE.width;
  canvas.height = TEMPLATE_SIZE.height;
  return canvas;
}

function normalizedPlacement(placement?: TemplatePlacement): TemplatePlacement {
  return {
    scale: Math.max(0.45, Math.min(2.2, placement?.scale ?? 1)),
    offsetX: Math.max(-420, Math.min(420, placement?.offsetX ?? 0)),
    offsetY: Math.max(-420, Math.min(420, placement?.offsetY ?? 0)),
  };
}

function fitRect(sourceWidth: number, sourceHeight: number, placement?: TemplatePlacement): { x: number; y: number; width: number; height: number } {
  const normalized = normalizedPlacement(placement);
  const baseScale = Math.min(DIAGRAM_CONTENT_BOX.width / sourceWidth, DIAGRAM_CONTENT_BOX.height / sourceHeight);
  const scale = baseScale * normalized.scale;
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return {
    x: DIAGRAM_CONTENT_BOX.x + (DIAGRAM_CONTENT_BOX.width - width) / 2 + normalized.offsetX,
    y: DIAGRAM_CONTENT_BOX.y + (DIAGRAM_CONTENT_BOX.height - height) / 2 + normalized.offsetY,
    width,
    height,
  };
}

function clampSourceRect(rect: SourceRect, imageWidth: number, imageHeight: number): SourceRect {
  const x = Math.max(0, rect.x);
  const y = Math.max(0, rect.y);
  const right = Math.min(imageWidth, rect.x + rect.width);
  const bottom = Math.min(imageHeight, rect.y + rect.height);
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) };
}

export function getTemplateSourceRect(project: ProjectState, manualOnly: boolean): SourceRect {
  if (!project.imageSize) return { x: 0, y: 0, width: 1, height: 1 };
  const includedLayerIds = new Set(
    project.layers
      .filter((layer) => shouldIncludeFinalTemplateLayer(project, layer.id, manualOnly))
      .map((layer) => layer.id),
  );
  const bounds = project.annotations
    .filter((annotation) => includedLayerIds.has(annotation.layerId))
    .map(getObjectBounds)
    .filter((item) => Number.isFinite(item.x) && Number.isFinite(item.y) && item.width >= 0 && item.height >= 0);

  if (bounds.length === 0) return { x: 0, y: 0, width: project.imageSize.width, height: project.imageSize.height };

  const minX = Math.min(...bounds.map((item) => item.x));
  const minY = Math.min(...bounds.map((item) => item.y));
  const maxX = Math.max(...bounds.map((item) => item.x + item.width));
  const maxY = Math.max(...bounds.map((item) => item.y + item.height));
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const pad = Math.max(width, height) * 0.16;
  return clampSourceRect({ x: minX - pad, y: minY - pad, width: width + pad * 2, height: height + pad * 2 }, project.imageSize.width, project.imageSize.height);
}

function drawTemplateBase(options: ExportOptions): HTMLCanvasElement {
  const canvas = pageCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('\u65e0\u6cd5\u521b\u5efa\u6a21\u677f\u753b\u5e03');

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const titleBox = { x: 842, y: 145, width: 800, height: 175 };
  ctx.strokeStyle = '#c7c7c7';
  ctx.lineWidth = 3;
  ctx.strokeRect(titleBox.x, titleBox.y, titleBox.width, titleBox.height);
  ctx.fillStyle = '#111';
  ctx.font = '64px SimSun, "Microsoft YaHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(options.artifactName || DEFAULT_TITLE, canvas.width / 2, titleBox.y + titleBox.height / 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = '50px SimSun, "Microsoft YaHei", serif';
  ctx.fillText('\u6bd4\u4f8b\u5c3a\uff1a', 1770, 2446);
  ctx.fillText('\u75c5\u5bb3\u56fe\u5236\u4f5c\u5355\u4f4d\uff1a', 1735, 2940);
  ctx.fillText('\u7ed8\u5236\u65f6\u95f4\uff1a', 1735, 3048);
  ctx.fillText('\u7ed8\u5236\u4eba\u5458\uff1a', 1735, 3156);

  const barX = 2040;
  const barY = 2392;
  const segW = 90;
  const segH = 48;
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#111' : '#fff';
    ctx.fillRect(barX + i * segW, barY, segW, segH);
    ctx.strokeRect(barX + i * segW, barY, segW, segH);
  }
  ctx.fillStyle = '#111';
  ['0', '1', '2', '3cm'].forEach((text, index) => ctx.fillText(text, barX + index * segW - 6, barY + 95));
  return canvas;
}

function drawTemplateInfo(options: ExportOptions): HTMLCanvasElement {
  const canvas = pageCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('\u65e0\u6cd5\u521b\u5efa\u5236\u56fe\u4fe1\u606f\u753b\u5e03');
  ctx.fillStyle = '#111';
  ctx.font = '38px SimSun, "Microsoft YaHei", serif';
  ctx.fillText(options.drawingUnit || '', 2050, 2940);
  ctx.fillText(options.drawingDate || todayText(), 1965, 3048);
  ctx.fillText(options.drawingPerson || '', 1965, 3156);
  return canvas;
}

function todayText(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = `${now.getMonth() + 1}`.padStart(2, '0');
  const d = `${now.getDate()}`.padStart(2, '0');
  return `${y}\u5e74${m}\u6708${d}\u65e5`;
}

function drawTemplateLegend(project: ProjectState): HTMLCanvasElement {
  const canvas = pageCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('\u65e0\u6cd5\u521b\u5efa\u6a21\u677f\u56fe\u4f8b\u753b\u5e03');
  const used = Array.from(new Set(project.annotations.map((annotation) => annotation.diseaseKey).filter(Boolean))).map((key) => diseaseByKey(String(key)));

  const startX = 135;
  const startY = 2180;
  const cellW = 390;
  const cellH = 285;

  ctx.font = '44px SimSun, "Microsoft YaHei", serif';
  ctx.fillStyle = '#111';
  ctx.fillText('\u75c5\u5bb3\u56fe\u4f8b', 135, 2115);

  used.slice(0, 10).forEach((disease, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const x = startX + col * cellW;
    const y = startY + row * cellH;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 210, 165);
    drawStandardSymbol(ctx, disease.standardSymbol ?? 'generic', x + 105, y + 82, 118, '#111');
    ctx.font = '42px SimSun, "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#111';
    ctx.fillText(disease.zh, x + 105, y + 225);
    ctx.textAlign = 'left';
  });
  return canvas;
}

function shouldIncludeFinalTemplateLayer(project: ProjectState, layerId: string, manualOnly: boolean): boolean {
  const layer = project.layers.find((item) => item.id === layerId);
  if (!layer || !layer.visible) return false;
  if (!manualOnly) return layer.id !== 'legend' && layer.id !== 'original';
  if (layer.id === MANUAL_OUTLINE_LAYER_ID || layer.kind === 'text') return true;
  return layer.kind === 'annotation' && Boolean(layer.diseaseKey) && project.annotations.some((annotation) => annotation.layerId === layer.id);
}

function renderLayerOnTemplate(
  project: ProjectState,
  assets: RenderAssets,
  layerId: string,
  blackWhite: boolean,
  forceMonochrome = false,
  sourceRect?: SourceRect,
  placement?: TemplatePlacement,
): HTMLCanvasElement | null {
  if (!project.imageSize) return null;
  const sourceLayer = project.layers.find((layer) => layer.id === layerId);
  if (!sourceLayer || (!sourceLayer.visible && !(sourceLayer.kind === 'line' && assets.lineImages?.[sourceLayer.id]))) return null;
  const layerCanvas = renderSingleLayerToCanvas(project, assets, sourceLayer, { blackWhite }, forceMonochrome);
  const source = sourceRect ?? { x: 0, y: 0, width: project.imageSize.width, height: project.imageSize.height };
  const rect = fitRect(source.width, source.height, placement);
  const canvas = pageCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('\u65e0\u6cd5\u521b\u5efa\u6a21\u677f\u56fe\u5c42\u753b\u5e03');
  ctx.drawImage(layerCanvas, source.x, source.y, source.width, source.height, rect.x, rect.y, rect.width, rect.height);
  return canvas;
}

function renderTemplateComposite(project: ProjectState, assets: RenderAssets, options: ExportOptions): HTMLCanvasElement {
  const canvas = drawTemplateBase(options);
  const ctx = canvas.getContext('2d');
  if (!ctx || !project.imageSize) throw new Error('\u65e0\u6cd5\u521b\u5efa\u6a21\u677f PNG \u753b\u5e03');
  const sourceRect = getTemplateSourceRect(project, options.manualOnly);
  project.layers
    .filter((layer) => shouldIncludeFinalTemplateLayer(project, layer.id, options.manualOnly))
    .forEach((layer) => {
      const layerCanvas = renderLayerOnTemplate(project, assets, layer.id, true, true, sourceRect, options.templatePlacement);
      if (layerCanvas) ctx.drawImage(layerCanvas, 0, 0);
    });
  ctx.drawImage(drawTemplateLegend(project), 0, 0);
  ctx.drawImage(drawTemplateInfo(options), 0, 0);
  return canvas;
}

export function createTemplatePreviewDataUrl(project: ProjectState, assets: RenderAssets, options: ExportOptions): string {
  if (!project.imageSize) throw new Error('\u6ca1\u6709\u53ef\u9884\u89c8\u7684\u6a21\u677f\u5c3a\u5bf8');
  return renderTemplateComposite(project, assets, options).toDataURL('image/png');
}

export async function exportTemplatePng(project: ProjectState, assets: RenderAssets, options: ExportOptions): Promise<void> {
  if (!project.imageSize) throw new Error('\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684\u6a21\u677f PNG \u5c3a\u5bf8');
  const canvas = renderTemplateComposite(project, assets, options);
  downloadBlob(await canvasToBlob(canvas, 'image/png'), '\u6587\u7269\u75c5\u5bb3\u56fe_\u6a21\u677f\u9ed1\u767d.png');
}

export async function exportTemplatePsd(project: ProjectState, assets: RenderAssets, options: ExportOptions): Promise<void> {
  if (!project.imageSize) throw new Error('\u6ca1\u6709\u53ef\u5bfc\u51fa\u7684\u6a21\u677f PSD \u5c3a\u5bf8');

  const children: Array<{ name: string; opacity?: number; hidden?: boolean; canvas: HTMLCanvasElement }> = [
    { name: '00_Template Base / \u57fa\u7840\u6a21\u677f', canvas: drawTemplateBase(options) },
  ];
  const sourceRect = getTemplateSourceRect(project, options.manualOnly);

  project.layers
    .filter((layer) => shouldIncludeFinalTemplateLayer(project, layer.id, options.manualOnly))
    .forEach((layer) => {
      const canvas = renderLayerOnTemplate(project, assets, layer.id, true, true, sourceRect, options.templatePlacement);
      if (canvas) {
        children.push({
          name: layer.psdName,
          opacity: Math.round((layer.opacity / 100) * 255),
          hidden: !layer.visible,
          canvas,
        });
      }
    });

  children.push({ name: 'Legend / \u56fe\u4f8b\u5c42\uff08\u53c2\u8003\u6a21\u677f\uff09', canvas: drawTemplateLegend(project) });
  children.push({ name: 'Template Info / \u5236\u56fe\u4fe1\u606f', canvas: drawTemplateInfo(options) });

  const buffer = writePsdBuffer({ width: TEMPLATE_SIZE.width, height: TEMPLATE_SIZE.height, children });
  downloadBlob(new Blob([buffer], { type: 'image/vnd.adobe.photoshop' }), '\u6587\u7269\u75c5\u5bb3\u56fe_\u53c2\u8003\u6a21\u677f_\u5206\u5c42.psd');
}
