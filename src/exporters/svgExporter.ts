import { diseaseByKey } from '../constants/diseases';
import type { AnnotationObject, ProjectState } from '../types';
import { downloadText } from '../utils/download';

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]!));
}

function points(points: AnnotationObject['points']): string {
  return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
}

function dash(pattern: string): string {
  if (pattern === 'dash') return ' stroke-dasharray="10 7"';
  if (pattern === 'dot') return ' stroke-dasharray="2 7"';
  return '';
}

function objectToSvg(object: AnnotationObject, blackWhite: boolean): string {
  const disease = object.diseaseKey ? diseaseByKey(object.diseaseKey) : null;
  const color = blackWhite && disease ? `rgb(${disease.gray},${disease.gray},${disease.gray})` : object.style.color;
  const strokeDash = dash(blackWhite && disease ? disease.strokePattern : object.style.strokePattern);
  const common = [
    `stroke="${color}"`,
    `stroke-width="${object.style.lineWidth}"`,
    'stroke-linecap="round"',
    'stroke-linejoin="round"',
    strokeDash.trim(),
    `opacity="${object.style.opacity}"`,
  ].filter(Boolean).join(' ');
  if (object.type === 'freehand') return `<polyline points="${points(object.points)}" fill="none" ${common}/>`;
  if (object.type === 'polygon') return `<polygon points="${points(object.points)}" fill="${color}" fill-opacity="${object.style.fillOpacity}" ${common}/>`;
  if (object.type === 'line' && object.points.length >= 2) {
    return `<line x1="${object.points[0].x}" y1="${object.points[0].y}" x2="${object.points[1].x}" y2="${object.points[1].y}" ${common}/>`;
  }
  if (object.type === 'rect') {
    return [
      `<rect x="${object.x ?? 0}" y="${object.y ?? 0}"`,
      `width="${object.width ?? 0}" height="${object.height ?? 0}"`,
      `fill="${color}" fill-opacity="${object.style.fillOpacity}" ${common}/>`,
    ].join(' ');
  }
  if (object.type === 'text') {
    const fontSize = Math.max(14, object.style.lineWidth * 7);
    return [
      `<text x="${object.x ?? 0}" y="${object.y ?? 0}" fill="${color}"`,
      `font-size="${fontSize}" font-family="Microsoft YaHei, sans-serif">`,
      `${esc(object.text ?? '')}</text>`,
    ].join(' ');
  }
  return '';
}

export async function exportSvg(project: ProjectState, blackWhite = false): Promise<void> {
  if (!project.imageSize) throw new Error('没有可导出的 SVG 尺寸');
  const { width, height } = project.imageSize;
  const groups = project.layers
    .filter((layer) => layer.visible && ['annotation', 'text'].includes(layer.kind))
    .map((layer) => {
      const objects = project.annotations
        .filter((annotation) => annotation.layerId === layer.id)
        .map((annotation) => objectToSvg(annotation, blackWhite))
        .join('\n');
      return `<g id="${esc(layer.psdName)}" opacity="${layer.opacity / 100}">\n${objects}\n</g>`;
    })
    .join('\n');
  const lineImage = project.lineDataUrl
    ? `<image id="Generated Line Drawing" href="${project.lineDataUrl}" width="${width}" height="${height}" opacity="${project.lineParams.opacity / 100}"/>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="100%" height="100%" fill="white"/>
${lineImage}
${groups}
</svg>`;
  downloadText(svg, '文物病害线图.svg', 'image/svg+xml');
}
