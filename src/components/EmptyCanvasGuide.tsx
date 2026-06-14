interface EmptyCanvasGuideProps {
  onUpload: (file: File) => void;
  onOpenGuide: () => void;
}

export function EmptyCanvasGuide({ onUpload, onOpenGuide }: EmptyCanvasGuideProps): JSX.Element {
  return (
    <div className="empty-guide">
      <p className="eyebrow">开始制图</p>
      <h2>上传文物照片，手绘轮廓并标注病害</h2>
      <div className="empty-steps">
        <span>1 上传照片</span>
        <span>2 手绘轮廓</span>
        <span>3 标注病害</span>
        <span>4 模板预览导出</span>
      </div>
      <div className="empty-actions">
        <label className="button primary">
          上传图片
          <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onUpload(file);
            event.target.value = '';
          }} />
        </label>
        <button className="button" onClick={onOpenGuide}>查看教程</button>
      </div>
    </div>
  );
}
