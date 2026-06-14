import { MANUAL_OUTLINE_LAYER_ID } from '../constants/diseases';
import type { AnnotationObject, DrawingAssistOptions, Point, ShapeKind } from '../types';
import { getObjectBounds } from './render';

export interface AssistResult {
  annotation: AnnotationObject;
  message?: string;
}

export function pathLength(points: Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return length;
}

function signedPolygonArea(points: Point[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function makeCirclePoints(center: Point, radius: number, steps = 96): Point[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = (index / steps) * Math.PI * 2;
    return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
  });
}

function makeEllipsePoints(center: Point, radiusX: number, radiusY: number, steps = 96): Point[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = (index / steps) * Math.PI * 2;
    return { x: center.x + Math.cos(angle) * radiusX, y: center.y + Math.sin(angle) * radiusY };
  });
}

function makeRectPoints(bounds: { x: number; y: number; width: number; height: number }, square: boolean): Point[] {
  let { x, y, width, height } = bounds;
  if (square) {
    const size = Math.max(width, height);
    x += (width - size) / 2;
    y += (height - size) / 2;
    width = size;
    height = size;
  }
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
    { x, y },
  ];
}

function smoothPoints(points: Point[]): Point[] {
  if (points.length < 5) return points;
  const output = [points[0]];
  for (let i = 1; i < points.length - 1; i += 1) {
    const previous = points[i - 1];
    const current = points[i];
    const next = points[i + 1];
    output.push({
      x: previous.x * 0.22 + current.x * 0.56 + next.x * 0.22,
      y: previous.y * 0.22 + current.y * 0.56 + next.y * 0.22,
    });
  }
  output.push(points[points.length - 1]);
  return output;
}

function compactPoints(points: Point[], minDistance = 1.6): Point[] {
  if (points.length <= 2) return points;
  const output = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    const last = output[output.length - 1];
    const point = points[i];
    if (Math.hypot(point.x - last.x, point.y - last.y) >= minDistance || i === points.length - 1) {
      output.push(point);
    }
  }
  return output;
}

function withOriginal(annotation: AnnotationObject, type: ShapeKind, points: Point[], message: string): AssistResult {
  return {
    annotation: {
      ...annotation,
      type,
      points,
      originalShape: {
        type: annotation.type,
        points: annotation.points,
        x: annotation.x,
        y: annotation.y,
        width: annotation.width,
        height: annotation.height,
        style: annotation.style,
      },
    },
    message,
  };
}

export function applyDrawingAssist(annotation: AnnotationObject, options: DrawingAssistOptions): AssistResult {
  const smoothed = options.smoothBrush && annotation.type === 'freehand'
    ? { ...annotation, points: compactPoints(smoothPoints(annotation.points)) }
    : annotation;

  if (smoothed.layerId !== MANUAL_OUTLINE_LAYER_ID || smoothed.type !== 'freehand') {
    return { annotation: smoothed };
  }
  if (!options.autoShape) return { annotation: smoothed };
  if (smoothed.points.length < 6) return { annotation: smoothed };

  const bounds = getObjectBounds(smoothed);
  const size = Math.max(bounds.width, bounds.height);
  if (size < 18) return { annotation: smoothed };

  const first = smoothed.points[0];
  const last = smoothed.points[smoothed.points.length - 1];
  const closeDistance = Math.hypot(first.x - last.x, first.y - last.y);
  const perimeter = pathLength(smoothed.points);
  const straightDistance = Math.hypot(first.x - last.x, first.y - last.y);
  const straightness = perimeter > 0 ? straightDistance / perimeter : 0;

  if (options.autoStraightLine && straightDistance >= 18 && straightness >= 0.82) {
    return withOriginal(smoothed, 'line', [first, last], '已优化为直线');
  }

  if (smoothed.points.length < 18) return { annotation: smoothed };
  const aspect = Math.min(bounds.width, bounds.height) / Math.max(bounds.width, bounds.height);
  const closed = closeDistance <= size * 0.28;
  const area = Math.abs(signedPolygonArea(smoothed.points));
  const circularity = perimeter > 0 ? (4 * Math.PI * area) / (perimeter * perimeter) : 0;

  if (closed && options.autoCircle && aspect >= 0.82 && circularity >= 0.62) {
    const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    const radius = (bounds.width + bounds.height) / 4;
    return withOriginal(smoothed, 'freehand', makeCirclePoints(center, radius), '已优化为圆形');
  }

  if (closed && options.autoEllipse && aspect >= 0.48 && aspect < 0.82 && circularity >= 0.42) {
    const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    return withOriginal(smoothed, 'freehand', makeEllipsePoints(center, bounds.width / 2, bounds.height / 2), '已优化为椭圆形');
  }

  if (closed && options.autoRectangle) {
    const square = aspect >= 0.86;
    return withOriginal(smoothed, 'freehand', makeRectPoints(bounds, square), square ? '已优化为正方形' : '已优化为矩形');
  }

  return { annotation: smoothed };
}

export function restoreOriginalShape(annotation: AnnotationObject): AnnotationObject {
  if (!annotation.originalShape) return annotation;
  return {
    ...annotation,
    type: annotation.originalShape.type,
    points: annotation.originalShape.points,
    x: annotation.originalShape.x,
    y: annotation.originalShape.y,
    width: annotation.originalShape.width,
    height: annotation.originalShape.height,
    style: annotation.originalShape.style,
    originalShape: undefined,
  };
}
