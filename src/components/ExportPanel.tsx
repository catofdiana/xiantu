import type { ExportOptions } from '../types';

interface ExportPanelProps {
  options: ExportOptions;
  onOptionsChange: (options: ExportOptions) => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportPsd: () => void;
  onExportTemplatePng: () => void;
  onExportTemplatePsd: () => void;
}

function Toggle({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}): JSX.Element {
  return (
    <label className="toggle-row">
      <span>{label}</span>
      <input type="checkbox" disabled={disabled} checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

export function ExportPanel({ options, onOptionsChange, onExportPng, onExportSvg, onExportPsd, onExportTemplatePng, onExportTemplatePsd }: ExportPanelProps): JSX.Element {
  const patch = (partial: Partial<ExportOptions>) => onOptionsChange({ ...options, ...partial });

  return (
    <section className="panel export-panel">
      <div className="panel-heading">
        <h2>模板导出设置</h2>
        <p>正式出图默认只导出手绘轮廓和病害标注，生成全黑白模板 PNG 或分层 PSD。</p>
      </div>
      <Toggle label="包含原始照片层" disabled={options.manualOnly} checked={!options.manualOnly && options.includePhoto} onChange={(includePhoto) => patch({ includePhoto })} />
      <Toggle
        label="只导出手绘轮廓和病害"
        checked={options.manualOnly}
        onChange={(manualOnly) => patch({
          manualOnly,
          includePhoto: manualOnly ? false : options.includePhoto,
          blackWhite: manualOnly ? true : options.blackWhite,
        })}
      />
      <Toggle
        label="白色背景"
        checked={options.whiteBackground}
        onChange={(whiteBackground) => patch({
          whiteBackground,
          transparentBackground: !whiteBackground && options.transparentBackground,
        })}
      />
      <Toggle
        label="透明背景"
        checked={options.transparentBackground}
        onChange={(transparentBackground) => patch({
          transparentBackground,
          whiteBackground: transparentBackground ? false : options.whiteBackground,
        })}
      />
      <Toggle label="黑白制图样式" checked={options.blackWhite} onChange={(blackWhite) => patch({ blackWhite })} />
      <label className="field">
        <span>文物名称</span>
        <input type="text" value={options.artifactName} placeholder="例如：铜钱（背面）" onChange={(event) => patch({ artifactName: event.target.value })} />
      </label>
      <label className="field">
        <span>制图单位</span>
        <input type="text" value={options.drawingUnit} placeholder="例如：文物保护课程作业" onChange={(event) => patch({ drawingUnit: event.target.value })} />
      </label>
      <label className="field">
        <span>绘制日期</span>
        <input type="text" value={options.drawingDate} onChange={(event) => patch({ drawingDate: event.target.value })} />
      </label>
      <label className="field">
        <span>绘制人员</span>
        <input type="text" value={options.drawingPerson} placeholder="填写姓名" onChange={(event) => patch({ drawingPerson: event.target.value })} />
      </label>
      <label className="field">
        <span>导出倍率<b>{options.scale}×</b></span>
        <input type="range" min={1} max={4} step={1} value={options.scale} onChange={(event) => patch({ scale: Number(event.target.value) })} />
      </label>
      <div className="export-actions">
        <button className="button primary" onClick={onExportTemplatePng}>模板 PNG</button>
        <button className="button primary" onClick={onExportTemplatePsd}>模板 PSD</button>
        <button className="button" onClick={onExportPng}>普通 PNG</button>
        <button className="button" onClick={onExportSvg}>SVG</button>
        <button className="button" onClick={onExportPsd}>分层 PSD</button>
      </div>
    </section>
  );
}
