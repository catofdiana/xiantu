import type { PanelTab } from '../types';

const tabs: Array<{ id: PanelTab; label: string }> = [
  { id: 'disease', label: '手绘标注' },
  { id: 'layers', label: '图层' },
  { id: 'export', label: '模板导出' },
  { id: 'line', label: '辅助线图' },
];

interface PanelTabsProps {
  activeTab: PanelTab;
  onChange: (tab: PanelTab) => void;
}

export function PanelTabs({ activeTab, onChange }: PanelTabsProps): JSX.Element {
  return (
    <nav className="panel-tabs" aria-label="右侧面板">
      {tabs.map((tab) => (
        <button key={tab.id} className={activeTab === tab.id ? 'active' : ''} onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
