interface HelpGuideProps {
  open: boolean;
  onClose: () => void;
}

const steps = [
  { title: '1. 上传照片', body: '支持 JPG、PNG、WEBP。照片只作为参考层保留，不会进入默认模板成图。' },
  { title: '2. 手绘轮廓', body: '点击“手绘轮廓”，先描器物外轮廓、孔洞、边界和主要结构线。基础形状自动规整可帮助圆、方形、矩形和直线变得标准。' },
  { title: '3. 标注病害', body: '在右侧选择病害类型，使用画笔、多边形或标识工具进行记录。病害层会独立保存，便于 PSD 后续编辑。' },
  { title: '4. 预览模板', body: '点击“模板预览”检查主体大小、位置、标题、图例和制图信息，必要时微调主体位置和缩放。' },
  { title: '5. 导出成果', body: '确认后导出模板 PNG 或模板 PSD。默认输出全黑白，不包含原始照片，保留手绘轮廓和各病害图层。' },
];

export function HelpGuide({ open, onClose }: HelpGuideProps): JSX.Element | null {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="guide-panel" role="dialog" aria-modal="true" aria-labelledby="guide-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="guide-header">
          <div>
            <p className="eyebrow">快速上手</p>
            <h2 id="guide-title">文物病害线图操作教程</h2>
          </div>
          <button className="icon-button quiet" onClick={onClose} aria-label="关闭教程">×</button>
        </div>
        <div className="guide-steps">
          {steps.map((step) => (
            <article className="guide-step" key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>
        <div className="guide-notes">
          <span>快捷键：Enter 完成多边形或主体区域，Esc 取消当前多边形或关闭提示。</span>
          <span>建议：模板导出前检查“手绘轮廓层”和各病害层是否显示，自动线图层默认不进入最终模板。</span>
        </div>
      </section>
    </div>
  );
}
