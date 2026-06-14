import { useEffect, useMemo, useState } from 'react';
import { CanvasWorkspace } from './components/CanvasWorkspace';
import { DraftRecoveryBanner } from './components/DraftRecoveryBanner';
import { ExportPanel } from './components/ExportPanel';
import { HelpGuide } from './components/HelpGuide';
import { LayersPanel } from './components/LayersPanel';
import { LeftToolbar } from './components/LeftToolbar';
import { PanelTabs } from './components/PanelTabs';
import { ParametersPanel } from './components/ParametersPanel';
import { StatusBar } from './components/StatusBar';
import { TemplatePreviewModal } from './components/TemplatePreviewModal';
import { TextLabelDialog } from './components/TextLabelDialog';
import { Toolbar } from './components/Toolbar';
import { ToastStack } from './components/ToastStack';
import { MANUAL_OUTLINE_LAYER_ID, defaultLineParams, diseaseByKey, ensureLineLayers } from './constants/diseases';
import { validateExport } from './exporters/exportValidation';
import { exportPng } from './exporters/pngExporter';
import { createTemplatePreviewDataUrl, exportPsd, exportTemplatePng, exportTemplatePsd } from './exporters/psdExporter';
import { exportSvg } from './exporters/svgExporter';
import { generateMultiStageLineDrawing } from './image-processing/lineDrawing';
import { APP_VERSION, LOCAL_DRAFT_KEY, createInitialExportOptions, createInitialProject, createInitialStyle } from './project/defaults';
import { createProjectFileV3, normalizeProjectFile } from './project/projectFile';
import type { AnnotationObject, AnnotationStyle, ExportJobState, ExportOptions, Layer, PanelTab, Point, ProjectState, ToastMessage, Tool } from './types';
import { downloadText } from './utils/download';
import { uid } from './utils/id';
import { loadImage, readFileAsDataUrl } from './utils/image';

const initialProject = createInitialProject();
const initialStyle = createInitialStyle();
const initialExportOptions = createInitialExportOptions();

function snapshot(project: ProjectState): string {
  return JSON.stringify(project);
}

function App(): JSX.Element {
  const [project, setProject] = useState<ProjectState>(initialProject);
  const [originalImage, setOriginalImage] = useState<HTMLImageElement | null>(null);
  const [lineImage, setLineImage] = useState<HTMLImageElement | null>(null);
  const [lineImages, setLineImages] = useState<Record<string, HTMLImageElement>>({});
  const [tool, setTool] = useState<Tool>('select');
  const [style, setStyle] = useState<AnnotationStyle>(initialStyle);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [templatePreviewOpen, setTemplatePreviewOpen] = useState(false);
  const [templatePreviewUrl, setTemplatePreviewUrl] = useState<string | null>(null);
  const [activePanelTab, setActivePanelTab] = useState<PanelTab>('disease');
  const [exportOptions, setExportOptions] = useState<ExportOptions>(initialExportOptions);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [exportJob, setExportJob] = useState<ExportJobState>({ running: false, label: null });
  const [draftAvailable, setDraftAvailable] = useState(false);
  const [textDraft, setTextDraft] = useState<{ point: Point; value: string } | null>(null);

  const assets = useMemo(() => ({ originalImage, lineImage, lineImages }), [lineImage, lineImages, originalImage]);

  const pushToast = (text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = uid('toast');
    setToasts((current) => [...current.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((message) => message.id !== id)), 5200);
  };

  const commit = (next: ProjectState) => {
    setUndoStack((stack) => [...stack.slice(-59), snapshot(project)]);
    setRedoStack([]);
    setProject(next);
  };

  const patchProject = (partial: Partial<ProjectState>, history = true) => {
    const next = { ...project, ...partial };
    if (history) commit(next);
    else setProject(next);
  };

  const handleUpload = async (file: File) => {
    if (file.size > 18 * 1024 * 1024) {
      pushToast('图片文件较大，预览和导出可能变慢；原始尺寸仍会保留。', 'warning');
    }
    const dataUrl = await readFileAsDataUrl(file);
    const image = await loadImage(dataUrl);
    setOriginalImage(image);
    setLineImage(null);
    setLineImages({});
    setSelectedId(null);
    setTool('brush');
    setStyle({ ...initialStyle });
    commit({
      ...createInitialProject(),
      imageDataUrl: dataUrl,
      imageSize: { width: image.naturalWidth, height: image.naturalHeight },
    });
    pushToast('图片已载入，请先描绘手绘轮廓。', 'success');
  };

  const handleGenerateLine = async () => {
    if (!originalImage) {
      pushToast('\u8bf7\u5148\u4e0a\u4f20\u6587\u7269\u7167\u7247', 'warning');
      return;
    }
    const result = generateMultiStageLineDrawing(originalImage, { ...defaultLineParams, ...project.lineParams }, project.subjectRegion);
    const entries = Object.fromEntries(result.layers.map((layer) => [layer.id, layer.canvas.toDataURL('image/png')]));
    const dataUrl = entries.line;
    const loadedEntries = await Promise.all(Object.entries(entries).map(async ([id, url]) => [id, await loadImage(url)] as const));
    const nextLineImages = Object.fromEntries(loadedEntries);
    setLineImage(await loadImage(dataUrl));
    setLineImages(nextLineImages);
    commit({
      ...project,
      lineDataUrl: dataUrl,
      lineDataUrls: entries,
      linePreviewLayerId: 'line',
      layers: ensureLineLayers(project.layers).map((layer) => (layer.id === 'line' ? { ...layer, opacity: project.lineParams.opacity, visible: true } : layer)),
    });
  };

  const handleLayerChange = (layer: Layer) => {
    patchProject({ layers: project.layers.map((item) => (item.id === layer.id ? layer : item)) });
  };

  const handleDeleteLayer = (id: string) => {
    const layer = project.layers.find((item) => item.id === id);
    if (!layer || layer.kind === 'image' || layer.kind === 'line') return;
    commit({
      ...project,
      layers: project.layers.filter((item) => item.id !== id),
      annotations: project.annotations.filter((annotation) => annotation.layerId !== id),
      activeLayerId: project.layers.find((item) => item.id !== id && item.kind === 'annotation')?.id ?? 'text',
    });
  };

  const handleMoveLayer = (id: string, direction: -1 | 1) => {
    const index = project.layers.findIndex((layer) => layer.id === id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= project.layers.length) return;
    const layers = [...project.layers];
    const [layer] = layers.splice(index, 1);
    layers.splice(nextIndex, 0, layer);
    patchProject({ layers });
  };

  const addAnnotation = (annotation: AnnotationObject) => {
    const layer = project.layers.find((item) => item.id === annotation.layerId);
    if (layer?.locked) {
      pushToast('当前图层已锁定，不能添加标注。', 'warning');
      return;
    }
    if (layer && !layer.visible) {
      pushToast('当前图层已隐藏，不能添加标注。', 'warning');
      return;
    }
    commit({ ...project, annotations: [...project.annotations, annotation] });
  };

  const updateAnnotation = (annotation: AnnotationObject) => {
    commit({ ...project, annotations: project.annotations.map((item) => (item.id === annotation.id ? annotation : item)) });
  };

  const deleteAnnotation = (id: string) => {
    commit({ ...project, annotations: project.annotations.filter((annotation) => annotation.id !== id) });
    if (selectedId === id) setSelectedId(null);
  };

  const duplicateSelected = () => {
    const selected = project.annotations.find((annotation) => annotation.id === selectedId);
    if (!selected) return;
    const copy: AnnotationObject = {
      ...selected,
      id: uid('annotation'),
      x: selected.x === undefined ? undefined : selected.x + 18,
      y: selected.y === undefined ? undefined : selected.y + 18,
      points: selected.points.map((point) => ({ x: point.x + 18, y: point.y + 18 })),
    };
    addAnnotation(copy);
    setSelectedId(copy.id);
  };

  const handleDiseaseChange = (key: string) => {
    const disease = diseaseByKey(key);
    patchProject({
      activeDiseaseKey: key,
      activeLayerId: project.layers.find((layer) => layer.diseaseKey === key)?.id ?? project.activeLayerId,
    }, false);
    setStyle((current) => ({ ...current, color: disease.color, strokePattern: disease.strokePattern, fillPattern: disease.fillPattern }));
  };

  const startManualOutline = () => {
    patchProject({ activeLayerId: MANUAL_OUTLINE_LAYER_ID }, false);
    setTool('brush');
    setStyle({ color: '#111111', opacity: 1, lineWidth: 3, strokePattern: 'solid', fillPattern: 'none', fillOpacity: 0 });
    setActivePanelTab('disease');
  };

  const startDiseaseMarking = () => {
    const disease = diseaseByKey(project.activeDiseaseKey);
    patchProject({
      activeLayerId: project.layers.find((layer) => layer.diseaseKey === disease.key)?.id ?? project.activeLayerId,
    }, false);
    setTool('symbol');
    setStyle((current) => ({
      ...current,
      color: disease.color,
      strokePattern: disease.strokePattern,
      fillPattern: disease.fillPattern,
      lineWidth: Math.max(2, current.lineWidth),
    }));
    setActivePanelTab('disease');
    pushToast('已进入病害标注：可连续放置符号，按 Esc 退出。', 'info');
  };

  const confirmTextLabel = () => {
    if (!textDraft || !textDraft.value.trim()) {
      setTextDraft(null);
      return;
    }
    addAnnotation({
      id: uid('text'),
      layerId: 'text',
      type: 'text',
      points: [textDraft.point],
      x: textDraft.point.x,
      y: textDraft.point.y,
      text: textDraft.value.trim(),
      style,
    });
    setTextDraft(null);
  };

  const handleSaveProject = () => {
    const payload = createProjectFileV3(project, exportOptions);
    downloadText(JSON.stringify(payload, null, 2), '\u6587\u7269\u75c5\u5bb3\u7ebf\u56fe\u5de5\u7a0b.json');
    pushToast(`工程已保存为 V3 格式（${APP_VERSION}）。`, 'success');
  };

  const handleImportProject = async (file: File) => {
    try {
      const text = await file.text();
      const normalized = normalizeProjectFile(JSON.parse(text));
      setProject(normalized.project);
      setOriginalImage(normalized.project.imageDataUrl ? await loadImage(normalized.project.imageDataUrl) : null);
      setLineImage(normalized.project.lineDataUrl ? await loadImage(normalized.project.lineDataUrl) : null);
      const loadedEntries = await Promise.all(Object.entries(normalized.project.lineDataUrls).map(async ([id, url]) => [id, await loadImage(url)] as const));
      setLineImages(Object.fromEntries(loadedEntries));
      setExportOptions(normalized.exportOptions);
      setUndoStack([]);
      setRedoStack([]);
      pushToast(normalized.warnings.length ? `工程已导入：${normalized.warnings.join(' ')}` : '工程已导入。', normalized.warnings.length ? 'warning' : 'success');
    } catch (error) {
      console.error(error);
      pushToast('工程 JSON 读取失败，请确认文件来自本项目并且没有损坏。', 'error');
    }
  };

  const requireImage = () => {
    if (!project.imageSize || !originalImage) {
      pushToast('\u8bf7\u5148\u4e0a\u4f20\u56fe\u7247\u5e76\u751f\u6210\u5de5\u4f5c\u533a', 'warning');
      return false;
    }
    return true;
  };

  const openTemplatePreview = () => {
    if (!requireImage()) return;
    setTemplatePreviewUrl(createTemplatePreviewDataUrl(project, assets, exportOptions));
    setTemplatePreviewOpen(true);
  };

  const runExport = async (name: string, kind: Parameters<typeof validateExport>[1], action: () => Promise<void>) => {
    if (!requireImage()) return;
    if (exportJob.running) {
      pushToast('已有导出任务正在进行，请稍后。', 'warning');
      return;
    }
    const validation = validateExport(project, kind, exportOptions.manualOnly);
    validation.warnings.forEach((warning) => pushToast(warning, 'warning'));
    if (!validation.ok) {
      pushToast(validation.errors.join(' '), 'error');
      return;
    }
    try {
      setExportJob({ running: true, label: name });
      await action();
      pushToast(`${name}已触发下载。`, 'success');
    } catch (error) {
      console.error(error);
      pushToast(`${name}失败，请检查图层、模板设置或重新生成预览后再试。`, 'error');
    } finally {
      setExportJob({ running: false, label: null });
    }
  };

  const undo = () => {
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    setRedoStack((stack) => [...stack, snapshot(project)]);
    setUndoStack((stack) => stack.slice(0, -1));
    setProject(JSON.parse(previous) as ProjectState);
  };

  const redo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setUndoStack((stack) => [...stack, snapshot(project)]);
    setRedoStack((stack) => stack.slice(0, -1));
    setProject(JSON.parse(next) as ProjectState);
  };

  useEffect(() => {
    if (!project.imageDataUrl || originalImage) return;
    loadImage(project.imageDataUrl).then(setOriginalImage).catch(() => undefined);
  }, [originalImage, project.imageDataUrl]);

  useEffect(() => {
    if (!project.lineDataUrl || lineImage) return;
    loadImage(project.lineDataUrl).then(setLineImage).catch(() => undefined);
  }, [lineImage, project.lineDataUrl]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setDraftAvailable(Boolean(window.localStorage.getItem(LOCAL_DRAFT_KEY)) && !project.imageSize);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !project.imageSize) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(createProjectFileV3(project, exportOptions)));
      } catch (error) {
        console.error(error);
        pushToast('自动保存草稿失败，可能是浏览器存储空间不足。', 'warning');
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [exportOptions, project]);

  const restoreLocalDraft = async () => {
    const raw = window.localStorage.getItem(LOCAL_DRAFT_KEY);
    if (!raw) {
      setDraftAvailable(false);
      return;
    }
    try {
      const normalized = normalizeProjectFile(JSON.parse(raw));
      setProject(normalized.project);
      setOriginalImage(normalized.project.imageDataUrl ? await loadImage(normalized.project.imageDataUrl) : null);
      setLineImage(normalized.project.lineDataUrl ? await loadImage(normalized.project.lineDataUrl) : null);
      const loadedEntries = await Promise.all(Object.entries(normalized.project.lineDataUrls).map(async ([id, url]) => [id, await loadImage(url)] as const));
      setLineImages(Object.fromEntries(loadedEntries));
      setExportOptions(normalized.exportOptions);
      setDraftAvailable(false);
      setUndoStack([]);
      setRedoStack([]);
      pushToast('已恢复上次本地草稿。', 'success');
    } catch (error) {
      console.error(error);
      window.localStorage.removeItem(LOCAL_DRAFT_KEY);
      setDraftAvailable(false);
      pushToast('本地草稿损坏，已清除。', 'error');
    }
  };

  const discardLocalDraft = () => {
    window.localStorage.removeItem(LOCAL_DRAFT_KEY);
    setDraftAvailable(false);
    pushToast('已新建空白工程。', 'info');
  };

  useEffect(() => {
    const missing = Object.entries(project.lineDataUrls).filter(([id]) => !lineImages[id]);
    if (missing.length === 0) return;
    Promise.all(missing.map(async ([id, url]) => [id, await loadImage(url)] as const))
      .then((loaded) => setLineImages((current) => ({ ...current, ...Object.fromEntries(loaded) })))
      .catch(() => undefined);
  }, [lineImages, project.lineDataUrls]);

  useEffect(() => {
    if (!templatePreviewOpen || !project.imageSize) return;
    setTemplatePreviewUrl(createTemplatePreviewDataUrl(project, assets, exportOptions));
  }, [assets, exportOptions, project, templatePreviewOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        undo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        duplicateSelected();
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault();
        deleteAnnotation(selectedId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [project, selectedId, undoStack, redoStack]);

  return (
    <div className="app-shell">
      <Toolbar
        onUpload={handleUpload}
        onGenerateLine={handleGenerateLine}
        onStartManualOutline={startManualOutline}
        onStartDiseaseMarking={startDiseaseMarking}
        onQuickExportPng={() => runExport('PNG 导出', 'png', () => exportPng(project, assets, exportOptions))}
        onQuickExportSvg={() => runExport('SVG 导出', 'svg', () => exportSvg(project, exportOptions.blackWhite))}
        onQuickExportPsd={() => runExport('PSD 导出', 'psd', () => exportPsd(project, assets, { blackWhite: exportOptions.blackWhite }))}
        onQuickExportTemplatePng={() => runExport('模板 PNG 导出', 'template-png', () => exportTemplatePng(project, assets, exportOptions))}
        onQuickExportTemplatePsd={() => runExport('模板 PSD 导出', 'template-psd', () => exportTemplatePsd(project, assets, exportOptions))}
        onOpenTemplatePreview={openTemplatePreview}
        onSaveProject={handleSaveProject}
        onImportProject={handleImportProject}
        onOpenGuide={() => setHelpOpen(true)}
        onOpenExportPanel={() => setActivePanelTab('export')}
        onUndo={undo}
        onRedo={redo}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
      />
      <DraftRecoveryBanner visible={draftAvailable} onRestore={restoreLocalDraft} onDiscard={discardLocalDraft} />
      <div className="main-grid">
        <LeftToolbar activeTool={tool} onChange={setTool} />
        <CanvasWorkspace
          project={project}
          assets={assets}
          tool={tool}
          onToolChange={setTool}
          style={style}
          selectedId={selectedId}
          onSelectedIdChange={setSelectedId}
          onAddAnnotation={addAnnotation}
          onUpdateAnnotation={updateAnnotation}
          onDeleteAnnotation={deleteAnnotation}
          onViewChange={(view) => patchProject({ view }, false)}
          onCursorChange={setCursor}
          onUpload={handleUpload}
          onOpenGuide={() => setHelpOpen(true)}
          onSubjectRegionChange={(subjectRegion) => patchProject({ subjectRegion }, false)}
          onStartManualOutline={startManualOutline}
          onRequestTextLabel={(point) => setTextDraft({ point, value: '文字标注' })}
          onTransientMessage={(message) => pushToast(message, 'warning')}
          drawingAssist={project.drawingAssist}
        />
        <aside className="right-sidebar">
          <PanelTabs activeTab={activePanelTab} onChange={setActivePanelTab} />
          {(activePanelTab === 'line' || activePanelTab === 'disease') && (
            <ParametersPanel
              mode={activePanelTab}
              params={project.lineParams}
              onParamsChange={(lineParams) => patchProject({ lineParams }, false)}
              linePreviewLayerId={project.linePreviewLayerId}
              onLinePreviewLayerChange={(linePreviewLayerId) => patchProject({ linePreviewLayerId }, false)}
              subjectRegion={project.subjectRegion}
              onClearSubjectRegion={() => patchProject({ subjectRegion: null }, false)}
              activeDiseaseKey={project.activeDiseaseKey}
              onDiseaseChange={handleDiseaseChange}
              style={style}
              onStyleChange={setStyle}
              drawingAssist={project.drawingAssist}
              onDrawingAssistChange={(drawingAssist) => patchProject({ drawingAssist }, false)}
            />
          )}
          {activePanelTab === 'layers' && (
            <LayersPanel
              layers={project.layers}
              activeLayerId={project.activeLayerId}
              activeDiseaseKey={project.activeDiseaseKey}
              onActiveLayerChange={(activeLayerId) => patchProject({ activeLayerId }, false)}
              onLayerChange={handleLayerChange}
              onDeleteLayer={handleDeleteLayer}
              onMoveLayer={handleMoveLayer}
            />
          )}
          {activePanelTab === 'export' && (
            <ExportPanel
              options={exportOptions}
              onOptionsChange={setExportOptions}
              onExportPng={() => runExport('PNG 导出', 'png', () => exportPng(project, assets, exportOptions))}
              onExportSvg={() => runExport('SVG 导出', 'svg', () => exportSvg(project, exportOptions.blackWhite))}
              onExportPsd={() => runExport('PSD 导出', 'psd', () => exportPsd(project, assets, { blackWhite: exportOptions.blackWhite }))}
              onExportTemplatePng={() => runExport('模板 PNG 导出', 'template-png', () => exportTemplatePng(project, assets, exportOptions))}
              onExportTemplatePsd={() => runExport('模板 PSD 导出', 'template-psd', () => exportTemplatePsd(project, assets, exportOptions))}
            />
          )}
        </aside>
      </div>
      <StatusBar view={project.view} imageSize={project.imageSize} cursor={cursor} />
      <HelpGuide open={helpOpen} onClose={() => setHelpOpen(false)} />
      <TemplatePreviewModal
        open={templatePreviewOpen}
        previewUrl={templatePreviewUrl}
        options={exportOptions}
        onClose={() => setTemplatePreviewOpen(false)}
        onOptionsChange={setExportOptions}
        onExportPng={() => runExport('模板 PNG 导出', 'template-png', () => exportTemplatePng(project, assets, exportOptions))}
        onExportPsd={() => runExport('模板 PSD 导出', 'template-psd', () => exportTemplatePsd(project, assets, exportOptions))}
      />
      <TextLabelDialog
        open={Boolean(textDraft)}
        value={textDraft?.value ?? ''}
        onChange={(value) => setTextDraft((current) => (current ? { ...current, value } : current))}
        onCancel={() => setTextDraft(null)}
        onConfirm={confirmTextLabel}
      />
      <ToastStack messages={toasts} onDismiss={(id) => setToasts((current) => current.filter((message) => message.id !== id))} />
      {exportJob.running && <div className="export-busy">{exportJob.label}处理中...</div>}
    </div>
  );
}

export default App;
