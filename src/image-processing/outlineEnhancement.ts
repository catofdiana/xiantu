import { close, dilate, erode, largestComponent, type BinaryImage } from './morphology';

export function extractObjectOutline(subjectMask: BinaryImage, width: number, height: number, strength: number): BinaryImage {
  const radius = Math.max(1, Math.round(strength));
  const solid = largestComponent(close(subjectMask, width, height, radius), width, height);
  const inner = erode(solid, width, height, 1);
  let outline: BinaryImage = new Uint8Array(solid.length);
  for (let i = 0; i < solid.length; i += 1) outline[i] = solid[i] && !inner[i] ? 1 : 0;
  outline = close(outline, width, height, Math.max(1, radius));
  return dilate(outline, width, height, 1);
}
