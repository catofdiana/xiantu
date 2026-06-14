import type { LineDrawingParams, SubjectRegion } from '../types';
import { archiveLineMode, damageBoundaryMode, legacyMode, structureContourMode } from './edgeModes';
import { binaryToCanvas, cleanupLines } from './lineCleanup';
import { autoSubjectMask, intersectMask, union, type BinaryImage } from './morphology';
import { extractObjectOutline } from './outlineEnhancement';
import { preprocessImage, rasterizeSubjectRegion } from './preprocess';

export interface GeneratedLineLayer {
  id: string;
  name: string;
  psdName: string;
  canvas: HTMLCanvasElement;
}

export interface LineDrawingResult {
  finalCanvas: HTMLCanvasElement;
  layers: GeneratedLineLayer[];
}

function fullMask(width: number, height: number): BinaryImage {
  const mask = new Uint8Array(width * height);
  mask.fill(1);
  return mask;
}

function maskPixelCount(mask: BinaryImage): number {
  let count = 0;
  for (let i = 0; i < mask.length; i += 1) if (mask[i]) count += 1;
  return count;
}

function resolveMasks(
  image: ReturnType<typeof preprocessImage>,
  params: LineDrawingParams,
  subjectRegion: SubjectRegion | null,
): { workMask: BinaryImage; outlineMask: BinaryImage } {
  const roiMask = rasterizeSubjectRegion(subjectRegion, image.width, image.height, image.scale);
  const autoMask = autoSubjectMask(image.data, image.width, image.height, params.noiseSuppression);
  const workMask = roiMask ?? autoMask ?? fullMask(image.width, image.height);
  let outlineMask = roiMask ? intersectMask(autoMask, roiMask) : autoMask;
  if (maskPixelCount(outlineMask) < image.width * image.height * 0.015) outlineMask = workMask;
  return { workMask, outlineMask };
}

function modeOutput(
  mode: LineDrawingParams['mode'],
  archive: BinaryImage,
  structural: BinaryImage,
  damage: BinaryImage,
  legacy: BinaryImage,
): BinaryImage {
  if (mode === 'structure') return structural;
  if (mode === 'damage') return damage;
  if (mode === 'legacy') return legacy;
  return archive;
}

export function generateMultiStageLineDrawing(
  source: HTMLImageElement,
  params: LineDrawingParams,
  subjectRegion: SubjectRegion | null = null,
): LineDrawingResult {
  const image = preprocessImage(source, params);
  const { workMask, outlineMask } = resolveMasks(image, params, subjectRegion);
  const outline = params.outlineEnhancement
    ? extractObjectOutline(outlineMask, image.width, image.height, Math.max(1, params.closeStrength))
    : new Uint8Array(workMask.length);
  const structural = structureContourMode(image, workMask, params);
  const cracks = damageBoundaryMode(image, workMask, params);
  const textureSuppressed = archiveLineMode(image, workMask, params);
  const legacy = legacyMode(image, workMask, params);
  const selected = modeOutput(params.mode, textureSuppressed, structural, cracks, legacy);
  const finalBinary = cleanupLines(
    union(
      selected,
      params.outlineEnhancement ? outline : new Uint8Array(workMask.length),
      params.crackEnhancement && params.mode !== 'damage' ? cracks : new Uint8Array(workMask.length),
    ),
    workMask,
    image.width,
    image.height,
    params,
    { preserveFineLines: params.crackEnhancement },
  );

  const targetWidth = source.naturalWidth;
  const targetHeight = source.naturalHeight;
  const layers: GeneratedLineLayer[] = [
    {
      id: 'line-outline',
      name: '器物轮廓层',
      psdName: 'Object Outline / 器物轮廓层',
      canvas: binaryToCanvas(outline, image.width, image.height, targetWidth, targetHeight),
    },
    {
      id: 'line-structural',
      name: '结构线层',
      psdName: 'Structural Lines / 结构线层',
      canvas: binaryToCanvas(structural, image.width, image.height, targetWidth, targetHeight),
    },
    {
      id: 'line-cracks',
      name: '疑似裂隙线层',
      psdName: 'Fine Cracks Candidate / 疑似裂隙线层',
      canvas: binaryToCanvas(cracks, image.width, image.height, targetWidth, targetHeight),
    },
    {
      id: 'line-texture',
      name: '纹理抑制线图层',
      psdName: 'Surface Texture Suppressed / 表面纹理抑制后线图层',
      canvas: binaryToCanvas(textureSuppressed, image.width, image.height, targetWidth, targetHeight),
    },
    {
      id: 'line-legacy',
      name: '旧版算法对比层',
      psdName: 'Legacy Mode / 旧版算法对比层',
      canvas: binaryToCanvas(legacy, image.width, image.height, targetWidth, targetHeight),
    },
    {
      id: 'line',
      name: '最终线图层',
      psdName: 'Final Line Drawing / 最终线图层',
      canvas: binaryToCanvas(finalBinary, image.width, image.height, targetWidth, targetHeight),
    },
  ];

  return {
    finalCanvas: layers[layers.length - 1].canvas,
    layers,
  };
}

export function generateLineDrawing(source: HTMLImageElement, params: LineDrawingParams, subjectRegion: SubjectRegion | null = null): HTMLCanvasElement {
  return generateMultiStageLineDrawing(source, params, subjectRegion).finalCanvas;
}
