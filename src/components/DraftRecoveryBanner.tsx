interface DraftRecoveryBannerProps {
  visible: boolean;
  onRestore: () => void;
  onDiscard: () => void;
}

export function DraftRecoveryBanner({ visible, onRestore, onDiscard }: DraftRecoveryBannerProps): JSX.Element | null {
  if (!visible) return null;
  return (
    <div className="recovery-banner">
      <span>检测到上次未保存的本地草稿，可以恢复继续编辑。</span>
      <button className="button primary" onClick={onRestore}>恢复上次工程</button>
      <button className="button" onClick={onDiscard}>新建工程</button>
    </div>
  );
}
