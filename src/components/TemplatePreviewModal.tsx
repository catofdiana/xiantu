import type { ExportOptions } from '../types';

interface TemplatePreviewModalProps {
  open: boolean;
  previewUrl: string | null;
  options: ExportOptions;
  onClose: () => void;
  onOptionsChange: (options: ExportOptions) => void;
  onExportPng: () => void;
  onExportPsd: () => void;
}

export function TemplatePreviewModal({
  open,
  previewUrl,
  options,
  onClose,
  onOptionsChange,
  onExportPng,
  onExportPsd,
}: TemplatePreviewModalProps): JSX.Element | null {
  if (!open) return null;
  const placement = options.templatePlacement;
  const patch = (partial: Partial<ExportOptions>) => onOptionsChange({ ...options, ...partial });
  const patchPlacement = (partial: Partial<typeof placement>) => {
    onOptionsChange({ ...options, templatePlacement: { ...placement, ...partial } });
  };
  const nudge = 36;

  return (
    <div className="modal-backdrop">
      <section className="template-preview-panel">
        <div className="guide-header">
          <div>
            <p className="eyebrow">模板预览</p>
            <h2>确认黑白出图效果</h2>
          </div>
          <button className="icon-button" onClick={onClose}>×</button>
        </div>
        <div className="template-preview-layout">
          <div className="template-preview-frame">
            {previewUrl ? <img src={previewUrl} alt="模板预览" /> : <span>暂无预览，请先上传图片并绘制轮廓。</span>}
          </div>
          <div className="template-preview-controls">
            <div className="template-form">
              <label className="field">
                <span>文物名称</span>
                <input type="text" value={options.artifactName} onChange={(event) => patch({ artifactName: event.target.value })} />
              </label>
              <label className="field">
                <span>制图单位</span>
                <input type="text" value={options.drawingUnit} onChange={(event) => patch({ drawingUnit: event.target.value })} />
              </label>
              <label className="field">
                <span>绘制日期</span>
                <input type="text" value={options.drawingDate} onChange={(event) => patch({ drawingDate: event.target.value })} />
              </label>
              <label className="field">
                <span>绘制人员</span>
                <input type="text" value={options.drawingPerson} onChange={(event) => patch({ drawingPerson: event.target.value })} />
              </label>
            </div>
            <label className="field">
              <span>主体缩放<b>{placement.scale.toFixed(2)}×</b></span>
              <input type="range" min={0.6} max={1.8} step={0.05} value={placement.scale} onChange={(event) => patchPlacement({ scale: Number(event.target.value) })} />
            </label>
            <p className="template-placement-readout">位置：X {Math.round(placement.offsetX)} / Y {Math.round(placement.offsetY)}</p>
            <div className="nudge-grid">
              <button className="button" onClick={() => patchPlacement({ offsetY: placement.offsetY - nudge })}>上移</button>
              <button className="button" onClick={() => patchPlacement({ offsetX: placement.offsetX - nudge })}>左移</button>
              <button className="button" onClick={() => patchPlacement({ offsetX: placement.offsetX + nudge })}>右移</button>
              <button className="button" onClick={() => patchPlacement({ offsetY: placement.offsetY + nudge })}>下移</button>
            </div>
            <button className="button" onClick={() => patchPlacement({ scale: 1, offsetX: 0, offsetY: 0 })}>重置自动适配</button>
            <div className="export-actions">
              <button className="button primary" onClick={onExportPng}>导出模板 PNG</button>
              <button className="button primary" onClick={onExportPsd}>导出模板 PSD</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
