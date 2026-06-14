import type { ImageSize, Point, ViewState } from '../types';

interface StatusBarProps {
  view: ViewState;
  imageSize: ImageSize | null;
  cursor: Point | null;
}

export function StatusBar({ view, imageSize, cursor }: StatusBarProps): JSX.Element {
  return (
    <footer className="statusbar">
      <span>缩放：{Math.round(view.zoom * 100)}%</span>
      <span>图像尺寸：{imageSize ? `${imageSize.width} × ${imageSize.height}px` : '未载入'}</span>
      <span>坐标：{cursor ? `${Math.round(cursor.x)}, ${Math.round(cursor.y)}` : '-'}</span>
      <span>PSD：按应用图层分别栅格化写入</span>
    </footer>
  );
}
