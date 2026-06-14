import type { ToastMessage } from '../types';

interface ToastStackProps {
  messages: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ messages, onDismiss }: ToastStackProps): JSX.Element | null {
  if (messages.length === 0) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {messages.map((message) => (
        <div className={`toast toast-${message.tone}`} key={message.id}>
          <span>{message.text}</span>
          <button onClick={() => onDismiss(message.id)} aria-label="关闭提示">×</button>
        </div>
      ))}
    </div>
  );
}
