import type { ChangeEvent } from 'react';

interface ToolbarProps {
  onUpload: (file: File) => void;
  onGenerateLine: () => void;
  onStartManualOutline: () => void;
  onStartDiseaseMarking: () => void;
  onQuickExportPng: () => void;
  onQuickExportSvg: () => void;
  onQuickExportPsd: () => void;
  onQuickExportTemplatePng: () => void;
  onQuickExportTemplatePsd: () => void;
  onOpenTemplatePreview: () => void;
  onSaveProject: () => void;
  onImportProject: (file: File) => void;
  onOpenGuide: () => void;
  onOpenExportPanel: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function Toolbar(props: ToolbarProps): JSX.Element {
  const upload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) props.onUpload(file);
    event.target.value = '';
  };
  const project = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) props.onImportProject(file);
    event.target.value = '';
  };

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">文</span>
        <div>
          <strong>文物病害线图绘制系统</strong>
          <small>Conservation Mapping Workbench</small>
        </div>
      </div>

      <div className="toolbar-group primary-flow" aria-label="主要流程">
        <label className="button">
          上传图片
          <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
        </label>
        <button className="button primary" onClick={props.onStartManualOutline}>手绘轮廓</button>
        <button className="button" onClick={props.onStartDiseaseMarking}>病害标注</button>
        <button className="button" onClick={props.onOpenTemplatePreview}>模板预览</button>
      </div>

      <div className="toolbar-group">
        <div className="menu">
          <button className="button">导出</button>
          <div className="menu-popover">
            <button onClick={props.onOpenTemplatePreview}>模板预览</button>
            <button onClick={props.onQuickExportTemplatePng}>模板 PNG</button>
            <button onClick={props.onQuickExportTemplatePsd}>模板 PSD</button>
            <button onClick={props.onQuickExportPng}>普通 PNG</button>
            <button onClick={props.onQuickExportSvg}>SVG</button>
            <button onClick={props.onQuickExportPsd}>分层 PSD</button>
            <button onClick={props.onOpenExportPanel}>更多导出设置</button>
          </div>
        </div>
        <div className="menu">
          <button className="button">工程</button>
          <div className="menu-popover">
            <button onClick={props.onSaveProject}>保存工程 JSON</button>
            <label>
              导入工程 JSON
              <input hidden type="file" accept="application/json" onChange={project} />
            </label>
          </div>
        </div>
        <button className="button subtle" onClick={props.onOpenGuide}>操作教程</button>
        <button className="button subtle" onClick={props.onGenerateLine}>辅助线图</button>
      </div>

      <div className="topbar-spacer" />
      <div className="toolbar-group history-actions" aria-label="历史操作">
        <button className="icon-button" disabled={!props.canUndo} onClick={props.onUndo} title="撤销">↶</button>
        <button className="icon-button" disabled={!props.canRedo} onClick={props.onRedo} title="重做">↷</button>
      </div>
    </header>
  );
}
