import { Shield } from 'lucide-react';

export interface PrepTriggerButtonProps {
  onClick: () => void;
  badgeCount?: number;
  variant?: 'bar' | 'overlay' | 'tile';
  disabled?: boolean;
  className?: string;
}

export function PrepTriggerButton({
  onClick,
  badgeCount = 0,
  variant = 'bar',
  disabled = false,
  className = '',
}: PrepTriggerButtonProps) {
  const showBadge = badgeCount > 0;

  if (variant === 'tile') {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={`wf-btn wf-btn-cyan relative min-h-12 h-auto flex-col gap-0.5 py-1.5 text-[10px] leading-tight disabled:opacity-50 ${className}`}
      >
        <Shield className="h-4 w-4 shrink-0" />
        <span>整备</span>
        {showBadge && (
          <span className="wf-keep-white font-pixel-num absolute right-1.5 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black leading-none text-slate-950 shadow-xs">
            {badgeCount}
          </span>
        )}
      </button>
    );
  }

  if (variant === 'overlay') {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={`wf-keep-white inline-flex h-6 items-center gap-1 rounded-md border border-[color:var(--skin-accent)]/55 bg-slate-950/80 px-2 text-[10.5px] font-bold text-[color:var(--skin-accent-light)] shadow transition active:scale-95 disabled:opacity-50 ${className}`}
      >
        <span>整备</span>
        {showBadge && (
          <span className="wf-keep-white font-pixel-num inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black leading-none text-slate-950">
            {badgeCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`wf-btn wf-btn-cyan relative h-7 gap-1 !rounded-lg px-2.5 text-[10.5px] disabled:opacity-50 ${className}`}
    >
      <span>整备</span>
      {showBadge && (
        <span className="wf-keep-white font-pixel-num inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black leading-none text-slate-950">
          {badgeCount}
        </span>
      )}
    </button>
  );
}
