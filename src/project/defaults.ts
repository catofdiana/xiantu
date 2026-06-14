import { MANUAL_OUTLINE_LAYER_ID, createDefaultLayers, defaultLineParams } from '../constants/diseases';
import type { AnnotationStyle, ExportOptions, ProjectState } from '../types';

export const APP_VERSION = '0.2.0-enterprise-local';
export const LOCAL_DRAFT_KEY = 'heritage-disease-line-map:last-project-v3';

export function defaultDateText(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = `${now.getMonth() + 1}`.padStart(2, '0');
  const d = `${now.getDate()}`.padStart(2, '0');
  return `${y}\u5e74${m}\u6708${d}\u65e5`;
}

export function createInitialProject(): ProjectState {
  return {
    imageDataUrl: null,
    lineDataUrl: null,
    lineDataUrls: {},
    linePreviewLayerId: 'line',
    subjectRegion: null,
    imageSize: null,
    lineParams: defaultLineParams,
    layers: createDefaultLayers(),
    annotations: [],
    activeLayerId: MANUAL_OUTLINE_LAYER_ID,
    activeDiseaseKey: 'cracks',
    view: { zoom: 1, panX: 0, panY: 0 },
    drawingAssist: {
      autoCircle: true,
      autoShape: true,
      autoEllipse: true,
      autoRectangle: true,
      autoStraightLine: true,
      smoothBrush: true,
      minVisibleStrokeLength: 6,
    },
  };
}

export function createInitialStyle(): AnnotationStyle {
  return {
    color: '#111111',
    opacity: 0.95,
    lineWidth: 3,
    strokePattern: 'solid',
    fillPattern: 'none',
    fillOpacity: 0.22,
  };
}

export function createInitialExportOptions(): ExportOptions {
  return {
    includePhoto: false,
    whiteBackground: true,
    transparentBackground: false,
    scale: 1,
    blackWhite: true,
    artifactName: '\u6587\u7269\u540d\u79f0\uff08\u6b63\u9762\uff09',
    drawingUnit: '',
    drawingDate: defaultDateText(),
    drawingPerson: '',
    templatePlacement: { scale: 1, offsetX: 0, offsetY: 0 },
    manualOnly: true,
    templatePresetId: 'reference-a4',
    exportLayerMode: 'manual-template',
  };
}
