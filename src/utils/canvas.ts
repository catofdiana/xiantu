export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Canvas 导出失败，未生成有效文件。'));
        return;
      }
      resolve(blob);
    }, type, quality);
  });
}
