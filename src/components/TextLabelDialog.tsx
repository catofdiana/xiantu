interface TextLabelDialogProps {
  open: boolean;
  value: string;
  onChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function TextLabelDialog({ open, value, onChange, onCancel, onConfirm }: TextLabelDialogProps): JSX.Element | null {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onCancel}>
      <section className="text-dialog" role="dialog" aria-modal="true" aria-labelledby="text-dialog-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="guide-header">
          <div>
            <p className="eyebrow">文字标注</p>
            <h2 id="text-dialog-title">输入图面文字</h2>
          </div>
          <button className="icon-button" onClick={onCancel}>×</button>
        </div>
        <label className="field">
          <span>标注内容</span>
          <input autoFocus type="text" value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => {
            if (event.key === 'Enter') onConfirm();
            if (event.key === 'Escape') onCancel();
          }} />
        </label>
        <div className="export-actions">
          <button className="button" onClick={onCancel}>取消</button>
          <button className="button primary" onClick={onConfirm}>添加文字</button>
        </div>
      </section>
    </div>
  );
}
