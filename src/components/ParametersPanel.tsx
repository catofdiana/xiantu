import { diseaseTypes } from '../constants/diseases';
import type { AnnotationStyle, DrawingAssistOptions, LineDrawingParams, LinePreviewLayerId, PanelTab, SubjectRegion } from '../types';

interface ParametersPanelProps {
  mode: Extract<PanelTab, 'line' | 'disease'>;
  params: LineDrawingParams;
  onParamsChange: (params: LineDrawingParams) => void;
  linePreviewLayerId: LinePreviewLayerId;
  onLinePreviewLayerChange: (id: LinePreviewLayerId) => void;
  subjectRegion: SubjectRegion | null;
  onClearSubjectRegion: () => void;
  activeDiseaseKey: string;
  onDiseaseChange: (key: string) => void;
  style: AnnotationStyle;
  onStyleChange: (style: AnnotationStyle) => void;
  drawingAssist: DrawingAssistOptions;
  onDrawingAssistChange: (options: DrawingAssistOptions) => void;
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}): JSX.Element {
  return (
    <label className="field">
      <span>{label}<b>{value}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export function ParametersPanel({
  mode,
  params,
  onParamsChange,
  linePreviewLayerId,
  onLinePreviewLayerChange,
  subjectRegion,
  onClearSubjectRegion,
  activeDiseaseKey,
  onDiseaseChange,
  style,
  onStyleChange,
  drawingAssist,
  onDrawingAssistChange,
}: ParametersPanelProps): JSX.Element {
  if (mode === 'line') {
    return (
      <section className="panel">
        <div className="panel-heading">
          <h2>辅助线图参数</h2>
          <p>自动线图仅作为参考，正式模板默认使用手绘轮廓和人工病害标注。</p>
        </div>
        <label className="field">
          <span>线图模式</span>
          <select value={params.mode} onChange={(event) => onParamsChange({ ...params, mode: event.target.value as LineDrawingParams['mode'] })}>
            <option value="archive">档案线稿模式</option>
            <option value="structure">结构轮廓模式</option>
            <option value="damage">病害边界模式</option>
            <option value="legacy">旧版算法对比</option>
          </select>
        </label>
        <label className="field">
          <span>预览对比</span>
          <select value={linePreviewLayerId} onChange={(event) => onLinePreviewLayerChange(event.target.value as LinePreviewLayerId)}>
            <option value="line">当前最终线图</option>
            <option value="original">只看原图</option>
            <option value="line-outline">器物轮廓层</option>
            <option value="line-structural">结构线层</option>
            <option value="line-cracks">疑似裂隙线层</option>
            <option value="line-texture">纹理抑制线图层</option>
            <option value="line-legacy">旧版算法层</option>
            <option value="layers">按图层面板显示</option>
          </select>
        </label>
        <div className="subject-status">
          <span>{subjectRegion ? `主体区域：${subjectRegion.type === 'rect' ? '矩形框' : '多边形'}，生成时优先处理区域内。` : '主体区域：未指定，系统会自动估计器物主体。'}</span>
          {subjectRegion && <button className="text-button" onClick={onClearSubjectRegion}>清除</button>}
        </div>
        <Slider label="边缘灵敏度" value={params.edgeSensitivity} min={20} max={120} onChange={(value) => onParamsChange({ ...params, edgeSensitivity: value })} />
        <Slider label="黑白阈值" value={params.threshold} min={40} max={220} onChange={(value) => onParamsChange({ ...params, threshold: value })} />
        <Slider label="背景抑制" value={params.backgroundSuppression} min={0} max={100} onChange={(value) => onParamsChange({ ...params, backgroundSuppression: value })} />
        <Slider label="噪声抑制" value={params.noiseSuppression} min={0} max={100} onChange={(value) => onParamsChange({ ...params, noiseSuppression: value })} />
        <Slider label="线条粗细" value={params.lineWidth} min={1} max={4} onChange={(value) => onParamsChange({ ...params, lineWidth: value })} />
        <Slider label="线图透明度" value={params.opacity} min={0} max={100} onChange={(value) => onParamsChange({ ...params, opacity: value })} />
      </section>
    );
  }

  const commonKeys = ['cracks', 'loss', 'flaking', 'pitting', 'mineralization', 'surfaceEncrustation'];

  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>手绘轮廓与病害标注</h2>
        <p>先用轮廓画笔描器物外形，再选择病害类型绘制或连续放置符号。</p>
      </div>
      <div className="workflow-card">
        <span>1 上传照片</span>
        <span>2 手绘轮廓</span>
        <span>3 标注病害</span>
        <span>4 模板导出</span>
      </div>
      <div className="outline-note">
        <b>轮廓层规则</b>
        <small>手绘轮廓固定黑色实线，适合最终黑白模板；病害层才使用符号、线型和填充区分。</small>
      </div>
      <div className="quick-diseases">
        {commonKeys.map((key) => {
          const disease = diseaseTypes.find((item) => item.key === key);
          if (!disease) return null;
          return (
            <button key={key} className={key === activeDiseaseKey ? 'active' : ''} onClick={() => onDiseaseChange(key)}>
              {disease.zh}
            </button>
          );
        })}
      </div>
      <label className="field">
        <span>病害类型</span>
        <select value={activeDiseaseKey} onChange={(event) => onDiseaseChange(event.target.value)}>
          {diseaseTypes.map((disease) => (
            <option key={disease.key} value={disease.key}>{disease.zh} / {disease.en}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>颜色</span>
        <input className="color-input" type="color" value={style.color} onChange={(event) => onStyleChange({ ...style, color: event.target.value })} />
      </label>
      <Slider label="线宽" value={style.lineWidth} min={1} max={18} onChange={(value) => onStyleChange({ ...style, lineWidth: value })} />
      <Slider label="透明度" value={Math.round(style.opacity * 100)} min={10} max={100} onChange={(value) => onStyleChange({ ...style, opacity: value / 100 })} />
      <label className="field">
        <span>线型</span>
        <select value={style.strokePattern} onChange={(event) => onStyleChange({ ...style, strokePattern: event.target.value as AnnotationStyle['strokePattern'] })}>
          <option value="solid">实线</option>
          <option value="dash">虚线</option>
          <option value="dot">点线</option>
        </select>
      </label>
      <label className="toggle-row assist-toggle">
        <span>
          <b>基础形状自动规整</b>
          <small>只作用于手绘轮廓层，接近圆、椭圆、方形、矩形或直线时自动优化。</small>
        </span>
        <input
          type="checkbox"
          checked={drawingAssist.autoShape}
          onChange={(event) => onDrawingAssistChange({ ...drawingAssist, autoShape: event.target.checked })}
        />
      </label>
      <div className="assist-options" aria-label="规整子选项">
        <label>
          <input
            type="checkbox"
            checked={drawingAssist.autoCircle}
            disabled={!drawingAssist.autoShape}
            onChange={(event) => onDrawingAssistChange({ ...drawingAssist, autoCircle: event.target.checked })}
          />
          圆
        </label>
        <label>
          <input
            type="checkbox"
            checked={drawingAssist.autoEllipse}
            disabled={!drawingAssist.autoShape}
            onChange={(event) => onDrawingAssistChange({ ...drawingAssist, autoEllipse: event.target.checked })}
          />
          椭圆
        </label>
        <label>
          <input
            type="checkbox"
            checked={drawingAssist.autoRectangle}
            disabled={!drawingAssist.autoShape}
            onChange={(event) => onDrawingAssistChange({ ...drawingAssist, autoRectangle: event.target.checked })}
          />
          矩形/方形
        </label>
        <label>
          <input
            type="checkbox"
            checked={drawingAssist.autoStraightLine}
            disabled={!drawingAssist.autoShape}
            onChange={(event) => onDrawingAssistChange({ ...drawingAssist, autoStraightLine: event.target.checked })}
          />
          直线
        </label>
      </div>
      <label className="toggle-row assist-toggle">
        <span>
          <b>画笔平滑</b>
          <small>轻量减少手抖和密集点，不改变病害裂隙的基本走向。</small>
        </span>
        <input
          type="checkbox"
          checked={drawingAssist.smoothBrush}
          onChange={(event) => onDrawingAssistChange({ ...drawingAssist, smoothBrush: event.target.checked })}
        />
      </label>
      <Slider
        label="最短可见线"
        value={drawingAssist.minVisibleStrokeLength}
        min={2}
        max={18}
        onChange={(value) => onDrawingAssistChange({ ...drawingAssist, minVisibleStrokeLength: value })}
      />
      <label className="field">
        <span>填充</span>
        <select value={style.fillPattern} onChange={(event) => onStyleChange({ ...style, fillPattern: event.target.value as AnnotationStyle['fillPattern'] })}>
          <option value="none">无</option>
          <option value="solid">半透明覆盖</option>
          <option value="diagonal">斜线填充</option>
          <option value="crosshatch">网格填充</option>
          <option value="dots">点状填充</option>
        </select>
      </label>
    </section>
  );
}
