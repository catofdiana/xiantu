export type Tool =
  | 'select'
  | 'brush'
  | 'symbol'
  | 'polygon'
  | 'line'
  | 'rect'
  | 'text'
  | 'eraser'
  | 'subjectRect'
  | 'subjectPolygon'
  | 'move'
  | 'zoom';

export type LayerKind = 'image' | 'line' | 'annotation' | 'text' | 'legend';
export type ShapeKind = 'freehand' | 'polygon' | 'line' | 'rect' | 'text' | 'symbol';
export type FillPattern = 'none' | 'solid' | 'diagonal' | 'crosshatch' | 'dots';
export type StrokePattern = 'solid' | 'dash' | 'dot';
export type DrawingModeState = 'idle' | 'drawing' | 'moving' | 'panning' | 'polygon' | 'subject' | 'placing-symbol';
export type StandardSymbol =
  | 'mineralization'
  | 'layeredDeposit'
  | 'hole'
  | 'crack'
  | 'pitting'
  | 'fracture'
  | 'loss'
  | 'surfaceEncrustation'
  | 'deformation'
  | 'microorganism'
  | 'generic';

export interface Point {
  x: number;
  y: number;
}

export interface ImageSize {
  width: number;
  height: number;
}

export interface DiseaseType {
  key: string;
  zh: string;
  en: string;
  color: string;
  gray: number;
  strokePattern: StrokePattern;
  fillPattern: FillPattern;
  standardSymbol?: StandardSymbol;
}

export interface AnnotationStyle {
  color: string;
  opacity: number;
  lineWidth: number;
  strokePattern: StrokePattern;
  fillPattern: FillPattern;
  fillOpacity: number;
  blackWhiteMode?: boolean;
}

export interface AnnotationObject {
  id: string;
  layerId: string;
  diseaseKey?: string;
  type: ShapeKind;
  points: Point[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  symbol?: StandardSymbol;
  symbolSize?: number;
  originalShape?: Pick<AnnotationObject, 'type' | 'points' | 'x' | 'y' | 'width' | 'height' | 'style'>;
  style: AnnotationStyle;
}

export interface Layer {
  id: string;
  name: string;
  psdName: string;
  kind: LayerKind;
  diseaseKey?: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

export type LineDrawingMode = 'archive' | 'structure' | 'damage' | 'legacy';

export type LinePreviewLayerId =
  | 'original'
  | 'line'
  | 'line-outline'
  | 'line-structural'
  | 'line-cracks'
  | 'line-texture'
  | 'line-legacy'
  | 'layers';

export interface SubjectRegion {
  type: 'rect' | 'polygon';
  points: Point[];
}

export interface LineDrawingParams {
  mode: LineDrawingMode;
  edgeStrength: number;
  threshold: number;
  denoise: number;
  lineWidth: number;
  contrast: number;
  opacity: number;
  minComponentArea: number;
  minSegmentLength: number;
  closeStrength: number;
  openStrength: number;
  thinning: number;
  edgeSensitivity: number;
  noiseSuppression: number;
  backgroundSuppression: number;
  crackEnhancement: boolean;
  outlineEnhancement: boolean;
}

export interface ViewState {
  zoom: number;
  panX: number;
  panY: number;
}

export interface DrawingAssistOptions {
  autoCircle: boolean;
  autoShape: boolean;
  autoEllipse: boolean;
  autoRectangle: boolean;
  autoStraightLine: boolean;
  smoothBrush: boolean;
  minVisibleStrokeLength: number;
}

export interface TemplatePlacement {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface ProjectState {
  imageDataUrl: string | null;
  lineDataUrl: string | null;
  lineDataUrls: Record<string, string>;
  linePreviewLayerId: LinePreviewLayerId;
  subjectRegion: SubjectRegion | null;
  imageSize: ImageSize | null;
  lineParams: LineDrawingParams;
  layers: Layer[];
  annotations: AnnotationObject[];
  activeLayerId: string;
  activeDiseaseKey: string;
  view: ViewState;
  drawingAssist: DrawingAssistOptions;
}

export interface ExportOptions {
  includePhoto: boolean;
  whiteBackground: boolean;
  transparentBackground: boolean;
  scale: number;
  blackWhite: boolean;
  artifactName: string;
  drawingUnit: string;
  drawingDate: string;
  drawingPerson: string;
  templatePlacement: TemplatePlacement;
  manualOnly: boolean;
  templatePresetId?: string;
  exportLayerMode?: 'visible' | 'manual-template' | 'all-editable';
  lastValidatedAt?: string;
}

export type PanelTab = 'line' | 'disease' | 'layers' | 'export';

export interface ProjectFileV3 {
  schemaVersion: 3;
  appVersion: string;
  createdAt: string;
  updatedAt: string;
  project: ProjectState;
  exportOptions: ExportOptions;
}

export interface ProjectFileV2 {
  version: 2;
  project: ProjectState;
  exportOptions: ExportOptions;
}

export interface NormalizedProjectFile {
  project: ProjectState;
  exportOptions: ExportOptions;
  warnings: string[];
}

export interface ExportValidationResult {
  ok: boolean;
  warnings: string[];
  errors: string[];
}

export interface ExportJobState {
  running: boolean;
  label: string | null;
}

export interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  text: string;
}
