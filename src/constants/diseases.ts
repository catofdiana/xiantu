import type { DiseaseType, Layer, LineDrawingParams } from '../types';

export const MANUAL_OUTLINE_LAYER_ID = 'manual-outline';

export const diseaseTypes: DiseaseType[] = [
  { key: 'mineralization', zh: '矿化', en: 'Mineralization', color: '#475569', gray: 35, strokePattern: 'solid', fillPattern: 'dots', standardSymbol: 'mineralization' },
  { key: 'layeredDeposit', zh: '层状堆积', en: 'Layered Deposit', color: '#6b5b2a', gray: 45, strokePattern: 'solid', fillPattern: 'diagonal', standardSymbol: 'layeredDeposit' },
  { key: 'hole', zh: '孔洞', en: 'Hole', color: '#0f172a', gray: 20, strokePattern: 'solid', fillPattern: 'none', standardSymbol: 'hole' },
  { key: 'cracks', zh: '裂隙', en: 'Cracks', color: '#d44747', gray: 28, strokePattern: 'solid', fillPattern: 'none', standardSymbol: 'crack' },
  { key: 'pitting', zh: '点腐蚀', en: 'Pitting Corrosion', color: '#8b5cf6', gray: 65, strokePattern: 'solid', fillPattern: 'none', standardSymbol: 'pitting' },
  { key: 'fracture', zh: '断裂', en: 'Fracture', color: '#111827', gray: 25, strokePattern: 'solid', fillPattern: 'none', standardSymbol: 'fracture' },
  { key: 'loss', zh: '残缺', en: 'Loss', color: '#3d78d8', gray: 58, strokePattern: 'solid', fillPattern: 'crosshatch', standardSymbol: 'loss' },
  {
    key: 'surfaceEncrustation',
    zh: '表面硬结物',
    en: 'Surface Encrustation',
    color: '#7c2d12',
    gray: 82,
    strokePattern: 'solid',
    fillPattern: 'none',
    standardSymbol: 'surfaceEncrustation',
  },
  { key: 'deformation', zh: '变形', en: 'Deformation', color: '#0f766e', gray: 100, strokePattern: 'dash', fillPattern: 'none', standardSymbol: 'deformation' },
  { key: 'microorganism', zh: '微生物损害', en: 'Microorganism Damage', color: '#15803d', gray: 120, strokePattern: 'solid', fillPattern: 'none', standardSymbol: 'microorganism' },
  { key: 'flaking', zh: '剥落', en: 'Flaking', color: '#d88933', gray: 72, strokePattern: 'dash', fillPattern: 'dots', standardSymbol: 'generic' },
  { key: 'powdering', zh: '酥粉', en: 'Powdering', color: '#6c9b58', gray: 88, strokePattern: 'dot', fillPattern: 'crosshatch', standardSymbol: 'generic' },
  { key: 'pollution', zh: '污染', en: 'Pollution', color: '#7b63bd', gray: 110, strokePattern: 'dash', fillPattern: 'solid', standardSymbol: 'generic' },
  { key: 'discoloration', zh: '变色', en: 'Discoloration', color: '#c79b25', gray: 138, strokePattern: 'dot', fillPattern: 'diagonal', standardSymbol: 'generic' },
  { key: 'salt', zh: '盐害', en: 'Salt Damage', color: '#20a7b4', gray: 165, strokePattern: 'dash', fillPattern: 'crosshatch', standardSymbol: 'generic' },
  { key: 'repair', zh: '修补痕迹', en: 'Repair Traces', color: '#6b7785', gray: 96, strokePattern: 'solid', fillPattern: 'diagonal', standardSymbol: 'generic' },
  { key: 'other', zh: '其他', en: 'Other', color: '#222222', gray: 45, strokePattern: 'dot', fillPattern: 'none', standardSymbol: 'generic' },
];

export const defaultLineParams: LineDrawingParams = {
  mode: 'archive',
  edgeStrength: 70,
  threshold: 132,
  denoise: 4,
  lineWidth: 1,
  contrast: 38,
  opacity: 88,
  minComponentArea: 42,
  minSegmentLength: 18,
  closeStrength: 2,
  openStrength: 1,
  thinning: 4,
  edgeSensitivity: 58,
  noiseSuppression: 72,
  backgroundSuppression: 78,
  crackEnhancement: false,
  outlineEnhancement: true,
};

export const generatedLineLayers: Layer[] = [
  { id: 'line-outline', name: '器物轮廓层', psdName: 'Object Outline / 器物轮廓层', kind: 'line', visible: false, locked: false, opacity: 100 },
  { id: 'line-structural', name: '结构线层', psdName: 'Structural Lines / 结构线层', kind: 'line', visible: false, locked: false, opacity: 100 },
  { id: 'line-cracks', name: '疑似裂隙线层', psdName: 'Fine Cracks Candidate / 疑似裂隙线层', kind: 'line', visible: false, locked: false, opacity: 100 },
  { id: 'line-texture', name: '纹理抑制线图层', psdName: 'Surface Texture Suppressed / 表面纹理抑制后线图层', kind: 'line', visible: false, locked: false, opacity: 100 },
  { id: 'line-legacy', name: '旧版算法对比层', psdName: 'Legacy Mode / 旧版算法对比层', kind: 'line', visible: false, locked: false, opacity: 100 },
];

export const manualOutlineLayer: Layer = {
  id: MANUAL_OUTLINE_LAYER_ID,
  name: '手绘轮廓层',
  psdName: 'Manual Object Outline / 手绘轮廓层',
  kind: 'annotation',
  visible: true,
  locked: false,
  opacity: 100,
};

export function createDefaultLayers(): Layer[] {
  const base: Layer[] = [
    { id: 'original', name: '原始照片层', psdName: 'Background / 原始照片层', kind: 'image', visible: true, locked: true, opacity: 100 },
    ...generatedLineLayers,
    { id: 'line', name: '最终线图层', psdName: 'Final Line Drawing / 最终线图层', kind: 'line', visible: true, locked: false, opacity: 88 },
    manualOutlineLayer,
  ];

  const diseaseLayers = diseaseTypes.map((disease) => ({
    id: `disease-${disease.key}`,
    name: `${disease.zh}标注层`,
    psdName: `${disease.en} / ${disease.zh}层`,
    kind: 'annotation' as const,
    diseaseKey: disease.key,
    visible: true,
    locked: false,
    opacity: 100,
  }));

  return [
    ...base,
    ...diseaseLayers,
    { id: 'text', name: '文字说明层', psdName: 'Text Labels / 文字标注层', kind: 'text', visible: true, locked: false, opacity: 100 },
    { id: 'legend', name: '图例层', psdName: 'Legend / 图例层', kind: 'legend', visible: true, locked: false, opacity: 100 },
  ];
}

export function ensureLineLayers(layers: Layer[]): Layer[] {
  const required = [
    ...generatedLineLayers,
    {
      id: 'line',
      name: '最终线图层',
      psdName: 'Final Line Drawing / 最终线图层',
      kind: 'line' as const,
      visible: true,
      locked: false,
      opacity: 88,
    },
    manualOutlineLayer,
  ];
  const existing = new Map(layers.map((layer) => [layer.id, layer]));
  const output = layers.filter((layer) => !required.some((requiredLayer) => requiredLayer.id === layer.id));
  const originalIndex = output.findIndex((layer) => layer.id === 'original');
  const insertIndex = originalIndex >= 0 ? originalIndex + 1 : 0;
  const merged = required.map((layer) => ({ ...layer, ...existing.get(layer.id) }));
  output.splice(insertIndex, 0, ...merged);
  return output;
}

export function diseaseByKey(key: string): DiseaseType {
  return diseaseTypes.find((disease) => disease.key === key) ?? diseaseTypes[diseaseTypes.length - 1];
}
