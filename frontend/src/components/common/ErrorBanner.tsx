import { Icon } from '../ui/Icon';

interface Props {
  message: string | null;
  onDismiss?: () => void;
}

export function ErrorBanner({ message, onDismiss }: Props) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 px-4 py-2.5 bg-(--danger)/10 border border-(--danger)/40 rounded-lg text-(--danger) text-sm mb-4 animate-[scale-in_200ms_var(--ease-out)]"
    >
      <span className="flex items-start gap-2">
        <Icon name="error" size={18} className="shrink-0 mt-px" />
        <span>{message}</span>
      </span>
      {onDismiss && (
        <button
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="btn-press shrink-0 opacity-70 hover:opacity-100"
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}
