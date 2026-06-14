import { useEffect, useMemo, useRef, useState } from 'react';
import { restoreOriginalShape } from '../canvas/drawingAssist';
import { finalizeDrawingAnnotation } from '../canvas/drawingLifecycle';
import { drawAnnotation, getObjectBounds, renderProjectOnContext, type RenderAssets } from '../canvas/render';
import { MANUAL_OUTLINE_LAYER_ID, diseaseByKey } from '../constants/diseases';
import { EmptyCanvasGuide } from './EmptyCanvasGuide';
import type { AnnotationObject, AnnotationStyle, DrawingAssistOptions, Point, ProjectState, SubjectRegion, Tool, ViewState } from '../types';
import { uid } from '../utils/id';

interface CanvasWorkspaceProps {
  project: ProjectState;
  assets: RenderAssets;
  tool: Tool;
  onToolChange: (tool: Tool) => void;
  style: AnnotationStyle;
  selectedId: string | null;
  onSelectedIdChange: (id: string | null) => void;
  onAddAnnotation: (annotation: AnnotationObject) => void;
  onUpdateAnnotation: (annotation: AnnotationObject) => void;
  onDeleteAnnotation: (id: string) => void;
  onViewChange: (view: ViewState) => void;
  onCursorChange: (point: Point | null) => void;
  onUpload: (file: File) => void;
  onOpenGuide: () => void;
  onSubjectRegionChange: (region: SubjectRegion | null) => void;
  onStartManualOutline: () => void;
  onRequestTextLabel: (point: Point) => void;
  onTransientMessage: (message: string) => void;
  drawingAssist: DrawingAssistOptions;
}

interface Transform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

function hitTest(objects: AnnotationObject[], point: Point): AnnotationObject | null {
  for (let i = objects.length - 1; i >= 0; i -= 1) {
    const object = objects[i];
    const bounds = getObjectBounds(object);
    const pad = Math.max(12, object.style.lineWidth + 6);
    if (point.x < bounds.x - pad || point.x > bounds.x + bounds.width + pad || point.y < bounds.y - pad || point.y > bounds.y + bounds.height + pad) continue;
    if (object.type === 'line' && object.points.length >= 2 && distanceToSegment(point, object.points[0], object.points[1]) > pad) continue;
    return object;
  }
  return null;
}

function moveObject(object: AnnotationObject, dx: number, dy: number): AnnotationObject {
  return {
    ...object,
    x: object.x === undefined ? undefined : object.x + dx,
    y: object.y === undefined ? undefined : object.y + dy,
    points: object.points.map((point) => ({ x: point.x + dx, y: point.y + dy })),
  };
}

function drawSubjectRegion(ctx: CanvasRenderingContext2D, region: SubjectRegion, scale: number): void {
  ctx.save();
  ctx.strokeStyle = '#0b65d8';
  ctx.fillStyle = 'rgba(11, 101, 216, 0.08)';
  ctx.lineWidth = 2 / scale;
  ctx.setLineDash([10 / scale, 6 / scale]);
  ctx.beginPath();
  if (region.type === 'rect' && region.points.length >= 2) {
    const a = region.points[0];
    const b = region.points[1];
    ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  } else {
    region.points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    if (region.points.length > 2) ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `${13 / scale}px "Microsoft YaHei", sans-serif`;
  ctx.fillStyle = '#0b4f9f';
  const first = region.points[0];
  if (first) ctx.fillText('\u4e3b\u4f53\u533a\u57df', first.x + 8 / scale, first.y + 18 / scale);
  ctx.restore();
}

export function CanvasWorkspace(props: CanvasWorkspaceProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 1000, height: 700 });
  const [draft, setDraft] = useState<AnnotationObject | null>(null);
  const [subjectDraft, setSubjectDraft] = useState<SubjectRegion | null>(null);
  const [movingDraft, setMovingDraft] = useState<AnnotationObject | null>(null);
  const [polygonPoints, setPolygonPoints] = useState<Point[]>([]);
  const [subjectPolygonPoints, setSubjectPolygonPoints] = useState<Point[]>([]);
  const [assistNotice, setAssistNotice] = useState<{ message: string; annotation: AnnotationObject } | null>(null);
  const dragRef = useRef<{ mode: 'draw' | 'pan' | 'move'; start: Point; last: Point; object?: AnnotationObject } | null>(null);
  const draftRef = useRef<AnnotationObject | null>(null);

  const transform = useMemo<Transform>(() => {
    const size = props.project.imageSize;
    if (!size) return { scale: 1, offsetX: 0, offsetY: 0 };
    const fit = Math.min((canvasSize.width - 48) / size.width, (canvasSize.height - 48) / size.height);
    const scale = Math.max(0.02, fit * props.project.view.zoom);
    return {
      scale,
      offsetX: canvasSize.width / 2 - (size.width * scale) / 2 + props.project.view.panX,
      offsetY: canvasSize.height / 2 - (size.height * scale) / 2 + props.project.view.panY,
    };
  }, [canvasSize.height, canvasSize.width, props.project.imageSize, props.project.view.panX, props.project.view.panY, props.project.view.zoom]);

  const screenToImage = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - transform.offsetX) / transform.scale,
      y: (event.clientY - rect.top - transform.offsetY) / transform.scale,
    };
  };

  useEffect(() => {
    const resize = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setCanvasSize({ width: Math.max(300, rect.width), height: Math.max(300, rect.height) });
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvasSize.width * window.devicePixelRatio;
    canvas.height = canvasSize.height * window.devicePixelRatio;
    canvas.style.width = `${canvasSize.width}px`;
    canvas.style.height = `${canvasSize.height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, canvasSize.width, canvasSize.height);
    ctx.fillStyle = '#e9edf2';
    ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);

    if (!props.project.imageSize) return;

    ctx.save();
    ctx.translate(transform.offsetX, transform.offsetY);
    ctx.scale(transform.scale, transform.scale);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, props.project.imageSize.width, props.project.imageSize.height);
    const previewProject = movingDraft
      ? { ...props.project, annotations: props.project.annotations.filter((item) => item.id !== movingDraft.id) }
      : props.project;
    renderProjectOnContext(ctx, previewProject, props.assets, { includePhoto: true, blackWhite: false });
    if (props.project.subjectRegion) drawSubjectRegion(ctx, props.project.subjectRegion, transform.scale);
    if (subjectDraft) drawSubjectRegion(ctx, subjectDraft, transform.scale);
    if (subjectPolygonPoints.length > 0) drawSubjectRegion(ctx, { type: 'polygon', points: subjectPolygonPoints }, transform.scale);
    if (draft) drawAnnotation(ctx, draft);
    if (movingDraft) drawAnnotation(ctx, movingDraft);
    if (polygonPoints.length > 0) {
      const disease = diseaseByKey(props.project.activeDiseaseKey);
      drawAnnotation(ctx, {
        id: 'draft-polygon',
        layerId: props.project.activeLayerId,
        diseaseKey: disease.key,
        type: 'freehand',
        points: polygonPoints,
        style: { ...props.style, color: disease.color },
      });
    }
    const selected = movingDraft ?? props.project.annotations.find((item) => item.id === props.selectedId);
    if (selected) {
      const bounds = getObjectBounds(selected);
      ctx.save();
      ctx.strokeStyle = '#0b65d8';
      ctx.lineWidth = 2 / transform.scale;
      ctx.setLineDash([8 / transform.scale, 5 / transform.scale]);
      ctx.strokeRect(bounds.x - 6, bounds.y - 6, bounds.width + 12, bounds.height + 12);
      ctx.fillStyle = '#0b65d8';
      const handle = 5 / transform.scale;
      [
        [bounds.x - 6, bounds.y - 6],
        [bounds.x + bounds.width + 6, bounds.y - 6],
        [bounds.x - 6, bounds.y + bounds.height + 6],
        [bounds.x + bounds.width + 6, bounds.y + bounds.height + 6],
      ].forEach(([x, y]) => ctx.fillRect(x - handle / 2, y - handle / 2, handle, handle));
      ctx.restore();
    }
    ctx.restore();
  }, [canvasSize, draft, movingDraft, polygonPoints, props.assets, props.project, props.selectedId, props.style, subjectDraft, subjectPolygonPoints, transform]);

  const activeLayer = props.project.layers.find((layer) => layer.id === props.project.activeLayerId);
  const layerForDisease = props.project.layers.find((layer) => layer.diseaseKey === props.project.activeDiseaseKey);
  const drawingLayerId = activeLayer?.kind === 'annotation' ? activeLayer.id : layerForDisease?.id ?? props.project.activeLayerId;
  const selectableAnnotations = props.project.annotations.filter((annotation) => props.project.layers.find((layer) => layer.id === annotation.layerId)?.visible);
  const canDrawOnCurrentLayer = (): boolean => {
    const targetLayer = props.project.layers.find((layer) => layer.id === drawingLayerId);
    if (!targetLayer) return true;
    if (targetLayer.locked) {
      props.onTransientMessage('当前图层已锁定，不能绘制。');
      return false;
    }
    if (!targetLayer.visible) {
      props.onTransientMessage('当前图层已隐藏，不能绘制。');
      return false;
    }
    return true;
  };

  const makeAnnotation = (type: AnnotationObject['type'], point: Point): AnnotationObject => {
    const disease = diseaseByKey(props.project.activeDiseaseKey);
    const layerId = type === 'text' ? 'text' : drawingLayerId;
    const isManualOutline = layerId === MANUAL_OUTLINE_LAYER_ID;
    return {
      id: uid('annotation'),
      layerId,
      diseaseKey: type === 'text' || isManualOutline ? undefined : disease.key,
      type,
      points: [point],
      x: type === 'text' || type === 'rect' ? point.x : undefined,
      y: type === 'text' || type === 'rect' ? point.y : undefined,
      width: type === 'rect' ? 0 : undefined,
      height: type === 'rect' ? 0 : undefined,
      text: type === 'text' ? '\u6587\u5b57\u6807\u6ce8' : undefined,
      style: isManualOutline
        ? { ...props.style, color: '#111111', opacity: 1, fillPattern: 'none', fillOpacity: 0, strokePattern: 'solid' }
        : { ...props.style, color: disease.color },
    };
  };

  const finishPolygon = () => {
    if (polygonPoints.length < 3) return;
    const disease = diseaseByKey(props.project.activeDiseaseKey);
    const isManualOutline = drawingLayerId === MANUAL_OUTLINE_LAYER_ID;
    props.onAddAnnotation({
      id: uid('polygon'),
      layerId: drawingLayerId,
      diseaseKey: isManualOutline ? undefined : disease.key,
      type: 'polygon',
      points: polygonPoints,
      style: isManualOutline
        ? { ...props.style, color: '#111111', opacity: 1, fillPattern: 'none', fillOpacity: 0, strokePattern: 'solid' }
        : { ...props.style, color: disease.color, fillPattern: props.style.fillPattern === 'none' ? disease.fillPattern : props.style.fillPattern },
    });
    setPolygonPoints([]);
  };

  const finishSubjectPolygon = () => {
    if (subjectPolygonPoints.length < 3) return;
    props.onSubjectRegionChange({ type: 'polygon', points: subjectPolygonPoints });
    setSubjectPolygonPoints([]);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!props.project.imageSize) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = screenToImage(event);
    props.onCursorChange(point);

    if (props.tool === 'move') {
      dragRef.current = { mode: 'pan', start: { x: event.clientX, y: event.clientY }, last: { x: event.clientX, y: event.clientY } };
      return;
    }

    if (props.tool === 'zoom') {
      props.onViewChange({ ...props.project.view, zoom: Math.min(8, props.project.view.zoom * 1.18) });
      return;
    }

    if (props.tool === 'select') {
      const hit = hitTest(selectableAnnotations, point);
      props.onSelectedIdChange(hit?.id ?? null);
      const hitLayer = hit ? props.project.layers.find((layer) => layer.id === hit.layerId) : null;
      if (hit && hitLayer?.locked) {
        props.onTransientMessage('当前图层已锁定，不能移动对象。');
        return;
      }
      if (hit) dragRef.current = { mode: 'move', start: point, last: point, object: hit };
      return;
    }

    if (props.tool === 'eraser') {
      const hit = hitTest(selectableAnnotations, point);
      if (hit) props.onDeleteAnnotation(hit.id);
      return;
    }

    if (props.tool === 'text') {
      if (!canDrawOnCurrentLayer()) return;
      props.onRequestTextLabel(point);
      return;
    }

    if (props.tool === 'subjectPolygon') {
      const next = [...subjectPolygonPoints, point];
      setSubjectPolygonPoints(next);
      if (event.detail >= 2 && next.length >= 3) {
        props.onSubjectRegionChange({ type: 'polygon', points: next });
        setSubjectPolygonPoints([]);
      }
      return;
    }

    if (props.tool === 'polygon') {
      if (!canDrawOnCurrentLayer()) return;
      const next = [...polygonPoints, point];
      setPolygonPoints(next);
      if (event.detail >= 2 && next.length >= 3) {
        props.onAddAnnotation({ ...makeAnnotation('polygon', point), points: next });
        setPolygonPoints([]);
      }
      return;
    }

    if (props.tool === 'symbol') {
      if (!canDrawOnCurrentLayer()) return;
      const disease = diseaseByKey(props.project.activeDiseaseKey);
      props.onAddAnnotation({
        ...makeAnnotation('symbol', point),
        symbol: disease.standardSymbol ?? 'generic',
        symbolSize: 64,
        points: [point],
      });
      return;
    }

    if (props.tool === 'subjectRect') {
      setSubjectDraft({ type: 'rect', points: [point, point] });
      dragRef.current = { mode: 'draw', start: point, last: point };
      return;
    }

    const type = props.tool === 'brush' ? 'freehand' : props.tool === 'line' ? 'line' : 'rect';
    if (!canDrawOnCurrentLayer()) return;
    const annotation = makeAnnotation(type, point);
    if (type === 'line') annotation.points = [point, point];
    draftRef.current = annotation;
    setDraft(annotation);
    dragRef.current = { mode: 'draw', start: point, last: point };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = screenToImage(event);
    props.onCursorChange(point);
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === 'pan') {
      const dx = event.clientX - drag.last.x;
      const dy = event.clientY - drag.last.y;
      drag.last = { x: event.clientX, y: event.clientY };
      props.onViewChange({ ...props.project.view, panX: props.project.view.panX + dx, panY: props.project.view.panY + dy });
      return;
    }

    if (drag.mode === 'move' && drag.object) {
      const dx = point.x - drag.last.x;
      const dy = point.y - drag.last.y;
      drag.last = point;
      const current = movingDraft ?? props.project.annotations.find((item) => item.id === drag.object?.id);
      if (current) setMovingDraft(moveObject(current, dx, dy));
      return;
    }

    if (subjectDraft && props.tool === 'subjectRect') {
      setSubjectDraft({ type: 'rect', points: [drag.start, point] });
      return;
    }

    const currentDraft = draftRef.current;
    if (currentDraft) {
      let next = currentDraft;
      if (currentDraft.type === 'freehand') next = { ...currentDraft, points: [...currentDraft.points, point] };
      if (currentDraft.type === 'line') next = { ...currentDraft, points: [drag.start, point] };
      if (currentDraft.type === 'rect') next = { ...currentDraft, x: drag.start.x, y: drag.start.y, width: point.x - drag.start.x, height: point.y - drag.start.y };
      draftRef.current = next;
      setDraft(next);
    }
  };

  const handlePointerUp = () => {
    if (subjectDraft && subjectDraft.points.length >= 2) {
      props.onSubjectRegionChange(subjectDraft);
      setSubjectDraft(null);
    }
    if (movingDraft) {
      props.onUpdateAnnotation(movingDraft);
      setMovingDraft(null);
    }
    const completedDraft = draftRef.current ?? draft;
    if (completedDraft) {
      const result = finalizeDrawingAnnotation(completedDraft, props.drawingAssist);
      props.onAddAnnotation(result.annotation);
      setAssistNotice(result.message ? { message: result.message, annotation: result.annotation } : null);
      draftRef.current = null;
      setDraft(null);
    }
    dragRef.current = null;
  };

  const handleWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.08 : 0.92;
    props.onViewChange({ ...props.project.view, zoom: Math.max(0.05, Math.min(8, props.project.view.zoom * factor)) });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter') finishPolygon();
      if (event.key === 'Enter') finishSubjectPolygon();
      if (event.key === 'Escape') {
        setPolygonPoints([]);
        setSubjectPolygonPoints([]);
        setSubjectDraft(null);
        setMovingDraft(null);
        setAssistNotice(null);
        if (props.tool === 'symbol') {
          props.onToolChange('select');
          props.onTransientMessage('已退出连续标识模式。');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <main ref={containerRef} className="workspace">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      />
      {!props.project.imageSize && <EmptyCanvasGuide onUpload={props.onUpload} onOpenGuide={props.onOpenGuide} />}
      {props.project.imageSize && props.project.annotations.filter((item) => item.layerId === MANUAL_OUTLINE_LAYER_ID).length === 0 && (
        <div className="manual-outline-hint">
          <strong>{'\u5148\u63cf\u6587\u7269\u8f6e\u5ed3'}</strong>
          <span>
            {'\u7528\u753b\u7b14\u5728\u201c\u624b\u7ed8\u8f6e\u5ed3\u5c42\u201d\u63cf\u51fa\u5668\u7269\u5916\u8f6e\u5ed3\u548c'}
            {'\u4e3b\u8981\u7ed3\u6784\u7ebf\uff0c\u518d\u5207\u6362\u75c5\u5bb3\u7c7b\u578b\u8fdb\u884c\u6807\u8bb0\u3002'}
          </span>
          <button className="button primary" onClick={props.onStartManualOutline}>{'\u5f00\u59cb\u624b\u7ed8\u8f6e\u5ed3'}</button>
        </div>
      )}
      {polygonPoints.length > 0 && (
        <button className="floating-action" onClick={finishPolygon}>{'\u5b8c\u6210\u591a\u8fb9\u5f62 Enter'}</button>
      )}
      {subjectPolygonPoints.length > 0 && (
        <button className="floating-action secondary" onClick={finishSubjectPolygon}>{'\u5b8c\u6210\u4e3b\u4f53\u533a\u57df Enter'}</button>
      )}
      {assistNotice && (
        <div className="assist-notice">
          <span>{assistNotice.message}</span>
          {assistNotice.annotation.originalShape && (
            <button
              className="text-button"
              onClick={() => {
                props.onUpdateAnnotation(restoreOriginalShape(assistNotice.annotation));
                setAssistNotice(null);
              }}
            >
              {'\u8fd8\u539f\u624b\u7ed8'}
            </button>
          )}
          <button className="text-button" onClick={() => setAssistNotice(null)}>{'\u5173\u95ed'}</button>
        </div>
      )}
    </main>
  );
}
