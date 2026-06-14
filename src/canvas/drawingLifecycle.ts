import type { AnnotationObject, DrawingAssistOptions, Point } from '../types';
import { applyDrawingAssist, pathLength } from './drawingAssist';
import { getObjectBounds } from './render';

export interface FinalizedDrawing {
  annotation: AnnotationObject;
  message?: string;
}

function makeDotPoints(center: Point, radius: number): Point[] {
  const steps = 18;
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = (index / steps) * Math.PI * 2;
    return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
  });
}

function makeVisibleMinimalMark(annotation: AnnotationObject, minLength: number): FinalizedDrawing {
  const first = annotation.points[0] ?? { x: annotation.x ?? 0, y: annotation.y ?? 0 };
  const radius = Math.max(2, annotation.style.lineWidth * 0.65, minLength / 3);

  if (annotation.type === 'line') {
    return {
      annotation: {
        ...annotation,
        points: [
          { x: first.x - minLength / 2, y: first.y },
          { x: first.x + minLength / 2, y: first.y },
        ],
      },
      message: '已保留为短线',
    };
  }

  if (annotation.type === 'rect') {
    return {
      annotation: {
        ...annotation,
        x: first.x - radius,
        y: first.y - radius,
        width: radius * 2,
        height: radius * 2,
      },
      message: '已保留为小矩形',
    };
  }

  return {
    annotation: {
      ...annotation,
      type: 'freehand',
      points: makeDotPoints(first, radius),
    },
    message: '已保留为可见点',
  };
}

export function finalizeDrawingAnnotation(annotation: AnnotationObject, assistOptions: DrawingAssistOptions): FinalizedDrawing {
  const minLength = Math.max(2, assistOptions.minVisibleStrokeLength);
  const bounds = getObjectBounds(annotation);
  const markLength = annotation.type === 'freehand' || annotation.type === 'line' ? pathLength(annotation.points) : Math.max(bounds.width, bounds.height);

  if (annotation.type !== 'text' && annotation.type !== 'symbol' && markLength < minLength) {
    return makeVisibleMinimalMark(annotation, minLength);
  }

  const result = applyDrawingAssist(annotation, assistOptions);
  const finalBounds = getObjectBounds(result.annotation);
  if (finalBounds.width <= 0 && finalBounds.height <= 0 && result.annotation.type !== 'text' && result.annotation.type !== 'symbol') {
    return makeVisibleMinimalMark(result.annotation, minLength);
  }

  return { annotation: result.annotation, message: result.message };
}
