import { renderProjectToCanvas, type RenderAssets } from '../canvas/render';
import type { ExportOptions, ProjectState } from '../types';
import { canvasToBlob } from '../utils/canvas';
import { downloadBlob } from '../utils/download';

export async function exportPng(project: ProjectState, assets: RenderAssets, options: ExportOptions): Promise<void> {
  const canvas = renderProjectToCanvas(project, assets, {
    includePhoto: options.manualOnly ? false : options.includePhoto,
    scale: options.scale,
    blackWhite: options.manualOnly ? true : options.blackWhite,
    manualOnly: options.manualOnly,
    forceMonochrome: options.manualOnly,
  });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建 PNG 导出上下文');

  if (options.whiteBackground && !options.transparentBackground) {
    const composited = document.createElement('canvas');
    composited.width = canvas.width;
    composited.height = canvas.height;
    const cctx = composited.getContext('2d');
    if (!cctx) throw new Error('无法创建 PNG 背景合成上下文');
    cctx.fillStyle = '#fff';
    cctx.fillRect(0, 0, composited.width, composited.height);
    cctx.drawImage(canvas, 0, 0);
    downloadBlob(await canvasToBlob(composited, 'image/png'), '文物病害线图.png');
    return;
  }

  downloadBlob(await canvasToBlob(canvas, 'image/png'), '文物病害线图.png');
}
