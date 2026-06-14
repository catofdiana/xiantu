import { diseaseByKey } from '../constants/diseases';
import type { AnnotationObject, ExportOptions, ImageSize, Layer, ProjectState } from '../types';
import { applyStrokePattern, makeFillPattern } from './patterns';
import { drawStandardSymbol } from './standardSymbols';

export interface RenderAssets {
  originalImage: HTMLImageElement | null;
  lineImage: HTMLImageElement | null;
  lineImages?: Record<string, HTMLImageElement>;
}

interface RenderOptions {
  scale?: number;
  includePhoto?: boolean;
  blackWhite?: boolean;
  manualOnly?: boolean;
  forceMonochrome?: boolean;
  selectedId?: string | null;
}

export function drawAnnotation(ctx: CanvasRenderingContext2D, object: AnnotationObject, blackWhite = false, forceMonochrome = false): void {
  ctx.save();
  const style = object.style;
  const disease = object.diseaseKey ? diseaseByKey(object.diseaseKey) : null;
  const gray = forceMonochrome ? 17 : disease ? disease.gray : 30;
  ctx.globalAlpha = style.opacity;
  ctx.strokeStyle = blackWhite ? `rgb(${gray},${gray},${gray})` : style.color;
  ctx.fillStyle = blackWhite ? `rgba(${gray},${gray},${gray},${forceMonochrome ? Math.min(style.fillOpacity, 0.18) : style.fillOpacity})` : style.color;
  ctx.lineWidth = style.lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  applyStrokePattern(ctx, blackWhite && disease ? disease.strokePattern : style.strokePattern);

  const fill = makeFillPattern(ctx, blackWhite && disease ? { ...style, fillPattern: disease.fillPattern } : style, blackWhite);
  if (fill) ctx.fillStyle = fill;

  if (object.type === 'freehand') {
    ctx.beginPath();
    object.points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
  }

  if (object.type === 'polygon') {
    ctx.beginPath();
    object.points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    if (fill) ctx.fill();
    ctx.stroke();
  }

  if (object.type === 'line' && object.points.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(object.points[0].x, object.points[0].y);
    ctx.lineTo(object.points[1].x, object.points[1].y);
    ctx.stroke();
  }

  if (object.type === 'rect') {
    const x = object.x ?? 0;
    const y = object.y ?? 0;
    const width = object.width ?? 0;
    const height = object.height ?? 0;
    if (fill) ctx.fillRect(x, y, width, height);
    ctx.strokeRect(x, y, width, height);
  }

  if (object.type === 'text') {
    ctx.setLineDash([]);
    ctx.font = `${Math.max(14, style.lineWidth * 7)}px "Microsoft YaHei", "Noto Sans SC", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = blackWhite ? '#111' : style.color;
    ctx.fillText(object.text ?? '', object.x ?? object.points[0]?.x ?? 0, object.y ?? object.points[0]?.y ?? 0);
  }

  if (object.type === 'symbol') {
    const symbol = object.symbol ?? disease?.standardSymbol ?? 'generic';
    const point = object.points[0] ?? { x: object.x ?? 0, y: object.y ?? 0 };
    drawStandardSymbol(ctx, symbol, point.x, point.y, object.symbolSize ?? 56, blackWhite ? '#111' : String(ctx.strokeStyle));
  }

  ctx.restore();
}

function drawLegend(ctx: CanvasRenderingContext2D, project: ProjectState, size: ImageSize, blackWhite = false): void {
  const visibleDiseaseKeys = new Set(project.annotations.map((annotation) => annotation.diseaseKey).filter(Boolean));
  if (visibleDiseaseKeys.size === 0) return;
  const layer = project.layers.find((item) => item.id === 'legend');
  if (!layer?.visible) return;

  const entries = Array.from(visibleDiseaseKeys).map((key) => diseaseByKey(String(key)));
  const width = 250;
  const rowHeight = 28;
  const height = 42 + entries.length * rowHeight;
  const x = Math.max(24, size.width - width - 28);
  const y = Math.max(24, size.height - height - 28);

  ctx.save();
  ctx.globalAlpha = layer.opacity / 100;
  ctx.fillStyle = blackWhite ? '#fff' : 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = '#1c2530';
  ctx.lineWidth = 1;
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = '#111';
  ctx.font = '18px "Microsoft YaHei", sans-serif';
  ctx.fillText('病害图例', x + 16, y + 14);
  ctx.font = '14px "Microsoft YaHei", sans-serif';

  entries.forEach((disease, index) => {
    const rowY = y + 42 + index * rowHeight;
    ctx.save();
    if (disease.standardSymbol && disease.standardSymbol !== 'generic') {
      drawStandardSymbol(ctx, disease.standardSymbol, x + 39, rowY + 10, 25, blackWhite ? '#111' : disease.color);
    } else {
      ctx.strokeStyle = blackWhite ? `rgb(${disease.gray},${disease.gray},${disease.gray})` : disease.color;
      ctx.lineWidth = 3;
      applyStrokePattern(ctx, disease.strokePattern);
      ctx.beginPath();
      ctx.moveTo(x + 16, rowY + 10);
      ctx.lineTo(x + 62, rowY + 10);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#111';
    ctx.fillText(`${index + 1}. ${disease.zh} / ${disease.en}`, x + 76, rowY + 2);
  });
  ctx.restore();
}

export function renderProjectToCanvas(
  project: ProjectState,
  assets: RenderAssets,
  options: RenderOptions = {},
): HTMLCanvasElement {
  if (!project.imageSize) throw new Error('没有可导出的图像尺寸');
  const scale = options.scale ?? 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(project.imageSize.width * scale);
  canvas.height = Math.round(project.imageSize.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建导出画布');

  ctx.scale(scale, scale);
  renderProjectOnContext(ctx, project, assets, options);
  return canvas;
}

export function renderProjectOnContext(
  ctx: CanvasRenderingContext2D,
  project: ProjectState,
  assets: RenderAssets,
  options: RenderOptions = {},
): void {
  if (!project.imageSize) return;
  const imageSize = project.imageSize;
  const includePhoto = options.includePhoto ?? true;
  const manualOnly = options.manualOnly ?? false;
  const imageLayer = project.layers.find((layer) => layer.id === 'original');
  const lineLayer = project.layers.find((layer) => layer.id === 'line');

  if (includePhoto && imageLayer?.visible && assets.originalImage) {
    ctx.save();
    ctx.globalAlpha = imageLayer.opacity / 100;
    ctx.drawImage(assets.originalImage, 0, 0, imageSize.width, imageSize.height);
    ctx.restore();
  }

  if (manualOnly) {
    // 最终手绘制图导出不包含任何自动线图层。
  } else if (project.linePreviewLayerId === 'original') {
    // 原图对比模式只跳过自动线图层，手工标注仍继续渲染。
  } else if (project.linePreviewLayerId && project.linePreviewLayerId !== 'layers') {
    const previewLayer = project.layers.find((layer) => layer.id === project.linePreviewLayerId);
    const previewImage = assets.lineImages?.[project.linePreviewLayerId] ?? (project.linePreviewLayerId === 'line' ? assets.lineImage : null);
    if (previewImage) {
      ctx.save();
      ctx.globalAlpha = ((previewLayer?.opacity ?? lineLayer?.opacity ?? 100) / 100) * (project.lineParams.opacity / 100);
      ctx.drawImage(previewImage, 0, 0, imageSize.width, imageSize.height);
      ctx.restore();
    }
  } else if (assets.lineImages) {
    project.layers.forEach((layer) => {
      if (!layer.visible || layer.kind !== 'line') return;
      const image = assets.lineImages?.[layer.id] ?? (layer.id === 'line' ? assets.lineImage : null);
      if (!image) return;
      ctx.save();
      ctx.globalAlpha = (layer.opacity / 100) * (project.lineParams.opacity / 100);
      ctx.drawImage(image, 0, 0, imageSize.width, imageSize.height);
      ctx.restore();
    });
  } else if (lineLayer?.visible && assets.lineImage) {
    ctx.save();
    ctx.globalAlpha = (lineLayer.opacity / 100) * (project.lineParams.opacity / 100);
    ctx.drawImage(assets.lineImage, 0, 0, imageSize.width, imageSize.height);
    ctx.restore();
  }

  project.layers.forEach((layer) => {
    if (!layer.visible || layer.kind !== 'annotation') return;
    if (manualOnly && layer.id !== 'manual-outline' && !layer.diseaseKey) return;
    ctx.save();
    ctx.globalAlpha = layer.opacity / 100;
    project.annotations
      .filter((annotation) => annotation.layerId === layer.id)
      .forEach((annotation) => drawAnnotation(ctx, annotation, options.blackWhite, options.forceMonochrome));
    ctx.restore();
  });

  const textLayer = project.layers.find((layer) => layer.id === 'text');
  if (textLayer?.visible) {
    ctx.save();
    ctx.globalAlpha = textLayer.opacity / 100;
    project.annotations
      .filter((annotation) => annotation.layerId === textLayer.id)
      .forEach((annotation) => drawAnnotation(ctx, annotation, options.blackWhite, options.forceMonochrome));
    ctx.restore();
  }

  if (!manualOnly) drawLegend(ctx, project, project.imageSize, options.blackWhite);
}

export function renderSingleLayerToCanvas(
  project: ProjectState,
  assets: RenderAssets,
  layer: Layer,
  exportOptions: Pick<ExportOptions, 'blackWhite'> = { blackWhite: false },
  forceMonochrome = false,
): HTMLCanvasElement {
  if (!project.imageSize) throw new Error('没有可导出的图像尺寸');
  const canvas = document.createElement('canvas');
  canvas.width = project.imageSize.width;
  canvas.height = project.imageSize.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建 PSD 图层画布');
  ctx.globalAlpha = layer.opacity / 100;

  if (layer.kind === 'image' && assets.originalImage) {
    ctx.drawImage(assets.originalImage, 0, 0, project.imageSize.width, project.imageSize.height);
  } else if (layer.kind === 'line') {
    const lineImage = assets.lineImages?.[layer.id] ?? (layer.id === 'line' ? assets.lineImage : null);
    if (!lineImage) return canvas;
    ctx.globalAlpha = (layer.opacity / 100) * (project.lineParams.opacity / 100);
    ctx.drawImage(lineImage, 0, 0, project.imageSize.width, project.imageSize.height);
  } else if (layer.kind === 'annotation') {
    project.annotations
      .filter((annotation) => annotation.layerId === layer.id)
      .forEach((annotation) => drawAnnotation(ctx, annotation, exportOptions.blackWhite, forceMonochrome));
  } else if (layer.kind === 'text') {
    project.annotations
      .filter((annotation) => annotation.layerId === layer.id)
      .forEach((annotation) => drawAnnotation(ctx, annotation, exportOptions.blackWhite, forceMonochrome));
  } else if (layer.kind === 'legend') {
    drawLegend(ctx, project, project.imageSize, exportOptions.blackWhite);
  }

  return canvas;
}

export function getObjectBounds(object: AnnotationObject): { x: number; y: number; width: number; height: number } {
  if (object.type === 'rect') {
    const x = object.x ?? 0;
    const y = object.y ?? 0;
    const width = object.width ?? 0;
    const height = object.height ?? 0;
    return {
      x: Math.min(x, x + width),
      y: Math.min(y, y + height),
      width: Math.abs(width),
      height: Math.abs(height),
    };
  }
  if (object.type === 'text') {
    return { x: object.x ?? 0, y: object.y ?? 0, width: 160, height: 32 };
  }
  if (object.type === 'symbol') {
    const point = object.points[0] ?? { x: object.x ?? 0, y: object.y ?? 0 };
    const size = object.symbolSize ?? 56;
    return { x: point.x - size / 2, y: point.y - size / 2, width: size, height: size };
  }
  const xs = object.points.map((point) => point.x);
  const ys = object.points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
