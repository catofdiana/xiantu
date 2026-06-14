import type { Tool } from '../types';

const tools: Array<{ id: Tool; label: string; icon: string; shortcut?: string }> = [
  { id: 'select', label: '选择', icon: '⌖', shortcut: 'V' },
  { id: 'brush', label: '轮廓笔', icon: '✎', shortcut: 'B' },
  { id: 'symbol', label: '病害符号', icon: '※', shortcut: 'S' },
  { id: 'polygon', label: '病害区', icon: '⬠', shortcut: 'P' },
  { id: 'line', label: '直线', icon: '╱', shortcut: 'L' },
  { id: 'rect', label: '矩形', icon: '□', shortcut: 'R' },
  { id: 'text', label: '文字', icon: 'T', shortcut: 'T' },
  { id: 'eraser', label: '橡皮', icon: '⌫', shortcut: 'E' },
  { id: 'subjectRect', label: '主体框', icon: '▣' },
  { id: 'subjectPolygon', label: '主体区', icon: '⬡' },
  { id: 'move', label: '移动', icon: '✥', shortcut: 'H' },
  { id: 'zoom', label: '缩放', icon: '⌕', shortcut: 'Z' },
];

interface LeftToolbarProps {
  activeTool: Tool;
  onChange: (tool: Tool) => void;
}

export function LeftToolbar({ activeTool, onChange }: LeftToolbarProps): JSX.Element {
  return (
    <aside className="left-tools" aria-label="绘制工具">
      {tools.map((tool) => (
        <button
          key={tool.id}
          className={activeTool === tool.id ? 'tool active' : 'tool'}
          onClick={() => onChange(tool.id)}
          title={tool.shortcut ? `${tool.label} (${tool.shortcut})` : tool.label}
          aria-label={tool.label}
        >
          <span>{tool.icon}</span>
          <strong>{tool.label}</strong>
          <em>{tool.shortcut}</em>
        </button>
      ))}
    </aside>
  );
}
