import { useMemo, useState } from 'react';
import type { Layer } from '../types';

interface LayersPanelProps {
  layers: Layer[];
  activeLayerId: string;
  activeDiseaseKey: string;
  onActiveLayerChange: (id: string) => void;
  onLayerChange: (layer: Layer) => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayer: (id: string, direction: -1 | 1) => void;
}

export function LayersPanel({ layers, activeLayerId, activeDiseaseKey, onActiveLayerChange, onLayerChange, onDeleteLayer, onMoveLayer }: LayersPanelProps): JSX.Element {
  const [showAll, setShowAll] = useState(false);
  const compactLayers = useMemo(() => {
    const priority = new Set(['original', 'manual-outline', 'line', 'line-outline', 'line-structural', 'line-cracks', 'text', 'legend', activeLayerId]);
    const activeDiseaseLayer = layers.find((layer) => layer.diseaseKey === activeDiseaseKey);
    if (activeDiseaseLayer) priority.add(activeDiseaseLayer.id);
    return layers.filter((layer) => priority.has(layer.id));
  }, [activeDiseaseKey, activeLayerId, layers]);

  const visibleLayers = showAll ? layers : compactLayers;

  return (
    <section className="panel layer-panel">
      <div className="panel-heading split">
        <div>
          <h2>图层</h2>
          <p>PSD 会按这里的图层结构导出。</p>
        </div>
        <button className="text-button" onClick={() => setShowAll((value) => !value)}>
          {showAll ? '精简' : '全部'}
        </button>
      </div>
      <div className="layers">
        {[...visibleLayers].reverse().map((layer) => (
          <div key={layer.id} className={activeLayerId === layer.id ? 'layer-row active' : 'layer-row'} onClick={() => onActiveLayerChange(layer.id)}>
            <button title="显示/隐藏" aria-label="显示或隐藏图层" onClick={(event) => { event.stopPropagation(); onLayerChange({ ...layer, visible: !layer.visible }); }}>
              {layer.visible ? '●' : '○'}
            </button>
            <input
              value={layer.name}
              title={layer.name}
              onChange={(event) => onLayerChange({
                ...layer,
                name: event.target.value,
                psdName: layer.psdName.includes('/')
                  ? `${layer.psdName.split('/')[0].trim()} / ${event.target.value}`
                  : event.target.value,
              })}
            />
            <button title="锁定/解锁" aria-label="锁定或解锁图层" onClick={(event) => { event.stopPropagation(); onLayerChange({ ...layer, locked: !layer.locked }); }}>
              {layer.locked ? '锁' : '开'}
            </button>
            <input
              className="opacity"
              aria-label="图层透明度"
              type="number"
              min={0}
              max={100}
              value={layer.opacity}
              onChange={(event) => onLayerChange({ ...layer, opacity: Number(event.target.value) })}
            />
            <button title="上移" onClick={(event) => { event.stopPropagation(); onMoveLayer(layer.id, 1); }}>↑</button>
            <button title="下移" onClick={(event) => { event.stopPropagation(); onMoveLayer(layer.id, -1); }}>↓</button>
            <button disabled={layer.kind === 'image' || layer.kind === 'line'} title="删除" onClick={(event) => { event.stopPropagation(); onDeleteLayer(layer.id); }}>×</button>
          </div>
        ))}
      </div>
    </section>
  );
}
