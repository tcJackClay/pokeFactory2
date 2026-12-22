import { useEffect, type ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Lock, Search, X } from 'lucide-react';
import type { NavTab } from '../layouts/MobileViewportShell';

export type WfBannerTone = 'mint' | 'gold' | 'rose' | 'indigo';

interface WfBannerProps {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: string;
  rightSlot?: ReactNode;
  bottomSlot?: ReactNode;
  tone?: WfBannerTone;
  className?: string;
}

const BANNER_TONE_CLASS: Record<WfBannerTone, string> = {
  mint: 'wf-banner',
  gold: 'wf-banner wf-banner-gold',
  rose: 'wf-banner wf-banner-rose',
  indigo: 'wf-banner wf-banner-indigo',
};

export function WfBanner({
  eyebrow,
  title,
  subtitle,
  rightSlot,
  bottomSlot,
  tone = 'mint',
  className = '',
}: WfBannerProps) {
  return (
    <section className={`${BANNER_TONE_CLASS[tone]} p-3 text-white ${className}`}>
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          {eyebrow && (
            <div className="wf-text-micro font-black tracking-widest text-white/90 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">{eyebrow}</div>
          )}
          <div className="wf-text-hero truncate font-black text-white drop-shadow-xs">
            {title}
          </div>
          {subtitle && (
            <div className="wf-text-caption mt-0.5 truncate font-bold text-white/95 drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">{subtitle}</div>
          )}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
      {bottomSlot && <div className="relative z-10 mt-2">{bottomSlot}</div>}
    </section>
  );
}

export interface WfSegmentOption<T extends string> {
  id: T;
  label: ReactNode;
  badge?: number | string;
  activeTone?: 'cyan' | 'gold' | 'emerald' | 'rose';
  locked?: boolean;
  title?: string;
  ariaLabel?: string;
}

interface WfSegmentProps<T extends string> {
  options: Array<WfSegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}

const SEG_ACTIVE_CLASS: Record<NonNullable<WfSegmentOption<string>['activeTone']>, string> = {
  cyan: 'wf-keep-white bg-gradient-to-b from-[color:var(--skin-btn-from)] to-[color:var(--skin-btn-to)] text-white shadow-xs',
  gold: 'wf-keep-white bg-gradient-to-b from-[#ffba38] to-[#ff8d1a] text-white shadow-xs',
  emerald: 'wf-keep-white bg-gradient-to-b from-[#4ade80] to-[#16a34a] text-white shadow-xs',
  rose: 'wf-keep-white bg-gradient-to-b from-[#fb7185] to-[#e11d48] text-white shadow-xs',
};

export function WfSegment<T extends string>({
  options,
  value,
  onChange,
  className = '',
  size = 'md',
}: WfSegmentProps<T>) {
  const padClass = size === 'sm' ? 'min-h-9 py-1 wf-text-caption' : 'min-h-10 py-1.5 wf-text-body';
  return (
    <div className={`wf-segment ${className}`} role="tablist">
      {options.map((opt) => {
        const active = opt.id === value;
        const tone = opt.activeTone ?? 'cyan';
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            title={opt.title}
            aria-label={opt.ariaLabel}
            onClick={() => onChange(opt.id)}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-1.5 font-black transition ${padClass} ${
              active
                ? SEG_ACTIVE_CLASS[tone]
                : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
            } ${opt.locked ? 'opacity-55' : ''}`}
          >
            {opt.locked && <Lock className="h-3 w-3 shrink-0" />}
            <span className="inline-flex items-center justify-center truncate">{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={`font-pixel-num wf-text-micro rounded-full px-1.5 font-black ${
                  active
                    ? 'bg-black/20 text-white'
                    : 'bg-[var(--wf-bg-panel)] text-[var(--wf-ink-muted)]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function WfNavIcon({ id, active }: { id: NavTab; active: boolean }) {
  const stroke = active ? '#ffffff' : 'currentColor';
  const accent = active ? '#fef08a' : 'var(--skin-accent)';

  switch (id) {
    case 'town':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 10.5L12 3l9 7.5" />
          <path d="M5.5 9.5V20h13V9.5" />
          <path d="M9.5 20v-5.5h5V20" stroke={accent} />
        </svg>
      );
    case 'adventure':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 3v18" />
          <path
            d="M6 4h11l-2.5 4.5L17 13H6"
            fill={
              active
                ? 'rgba(254,240,138,0.28)'
                : 'color-mix(in srgb, var(--skin-accent) 20%, transparent)'
            }
          />
        </svg>
      );
    case 'safari':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="8" />
          <path d="M4.2 12h5.3M14.5 12h5.3" />
          <circle cx="12" cy="12" r="2.5" fill={accent} />
        </svg>
      );
    case 'pc':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3.5" y="4.5" width="17" height="12" rx="2.5" />
          <path d="M8 20h8M12 16.5V20" />
          <circle cx="12" cy="10.5" r="2.2" fill={accent} stroke="none" />
        </svg>
      );
    case 'pokedex':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="4.5" y="3.5" width="15" height="17" rx="2.5" />
          <circle cx="9.5" cy="8.5" r="1.8" fill={accent} stroke="none" />
          <path d="M13.5 8.5h3M8.5 14h7M8.5 17h4.5" />
        </svg>
      );
    case 'achievements':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
          <path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17" stroke={accent} />
          <path d="M12 14v5M8.5 19h7" />
        </svg>
      );
    case 'profile':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
          <path
            d="M18.5 5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"
            fill={accent}
            stroke="none"
          />
        </svg>
      );
  }
}

export type NoticeTone = 'success' | 'warning' | 'error' | 'info';

export interface NoticeBarProps {
  tone?: NoticeTone;
  variant?: 'floating' | 'inline';
  icon?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const NOTICE_FLOATING_TONE: Record<NoticeTone, string> = {
  success: '!border-[color:var(--skin-accent)] text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]',
  warning: '!border-[#f59e0b] text-[#b45309] dark:text-[#fde047]',
  error: '!border-[#fb7185] text-[#be123c] dark:text-[#fda4af]',
  info: '!border-[#38bdf8] text-[#0369a1] dark:text-[#7dd3fc]',
};

const NOTICE_INLINE_TONE: Record<NoticeTone, string> = {
  success: 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]',
  warning: 'bg-[#f59e0b]/15 text-[#b45309] dark:text-[#fde047]',
  error: 'bg-rose-500/15 text-[#be123c] dark:text-[#fda4af]',
  info: 'bg-sky-500/15 text-[#0369a1] dark:text-[#7dd3fc]',
};

function DefaultNoticeIcon({ tone }: { tone: NoticeTone }) {
  switch (tone) {
    case 'success':
      return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />;
    case 'warning':
      return <AlertTriangle className="h-3.5 w-3.5 shrink-0" />;
    case 'error':
      return <AlertCircle className="h-3.5 w-3.5 shrink-0" />;
    case 'info':
      return <Info className="h-3.5 w-3.5 shrink-0" />;
  }
}

/**
 * Compact unified notification bar across the app (floating toasts & inline alerts).
 */
export function NoticeBar({
  tone = 'info',
  variant = 'inline',
  icon,
  children,
  action,
  onDismiss,
  className = '',
}: NoticeBarProps) {
  const baseCls =
    variant === 'floating'
      ? `wf-panel pointer-events-auto flex items-center justify-between gap-2 !rounded-xl px-2.5 py-1.5 text-[11px] font-black shadow-lg ${NOTICE_FLOATING_TONE[tone]}`
      : `flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-black ${NOTICE_INLINE_TONE[tone]}`;

  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`${baseCls} ${className}`}>
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {icon ?? <DefaultNoticeIcon tone={tone} />}
        <span className="min-w-0 leading-snug">{children}</span>
      </div>
      {(action || onDismiss) && (
        <div className="flex shrink-0 items-center gap-1">
          {action}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="关闭提示"
              className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md opacity-75 transition hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export interface WfModalProps {
  variant?: 'sheet' | 'dialog';
  positioning?: 'fixed' | 'absolute';
  title?: ReactNode;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  closeDisabled?: boolean;
  panelClassName?: string;
  children: ReactNode;
}

const wfModalEscStack: Array<symbol> = [];

/**
 * Unified modal / bottom-sheet container with top-most Escape key support, uniform backdrop,
 * and optional standard header + close button.
 */
export function WfModal({
  variant = 'sheet',
  positioning = 'fixed',
  title,
  subtitle,
  headerRight,
  onClose,
  closeOnBackdrop = true,
  closeDisabled = false,
  panelClassName = '',
  children,
}: WfModalProps) {
  useEffect(() => {
    if (!onClose || closeDisabled) return;
    const token = Symbol('wf-modal');
    wfModalEscStack.push(token);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && wfModalEscStack[wfModalEscStack.length - 1] === token) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      const idx = wfModalEscStack.lastIndexOf(token);
      if (idx >= 0) wfModalEscStack.splice(idx, 1);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, closeDisabled]);

  const backdropPos =
    variant === 'sheet' ? 'items-end justify-center' : 'items-center justify-center p-3.5';
  const defaultPanel =
    variant === 'sheet'
      ? 'wf-panel flex max-h-[85dvh] w-full max-w-[430px] flex-col overflow-hidden !rounded-b-none !rounded-t-3xl p-4 pb-[max(1rem,var(--sab))] text-[var(--wf-ink)]'
      : 'wf-panel flex max-h-[90dvh] w-full max-w-[360px] flex-col overflow-hidden p-4 text-[var(--wf-ink)]';

  return (
    <div
      className={`${positioning} inset-0 z-50 flex ${backdropPos} bg-[#0f172a]/55 backdrop-blur-[2px]`}
      onClick={() => {
        if (onClose && closeOnBackdrop && !closeDisabled) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`${defaultPanel} ${panelClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        {title !== undefined && (
          <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-sm font-black text-[var(--wf-ink)]">
                {title}
              </div>
              {subtitle && (
                <div className="wf-text-caption mt-0.5 font-bold text-[var(--wf-ink-muted)]">
                  {subtitle}
                </div>
              )}
            </div>
            {(headerRight || onClose) && (
              <div className="flex shrink-0 items-center gap-1.5">
                {headerRight}
                {onClose && (
                  <button
                    type="button"
                    disabled={closeDisabled}
                    onClick={onClose}
                    aria-label="关闭"
                    className="wf-btn wf-btn-slate h-9 w-9 shrink-0 !rounded-lg p-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export interface WfSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
}

/**
 * Compact search input with leading Search icon and one-tap clear button.
 */
export function WfSearchInput({
  value,
  onChange,
  placeholder = '搜索…',
  className = '',
  inputClassName = '',
  ariaLabel,
}: WfSearchInputProps) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--wf-ink-muted)]" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className={`h-9 w-full rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] pl-8 pr-9 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[color:var(--skin-accent)] focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/40 ${inputClassName}`}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="清空搜索"
          className="absolute right-0.5 flex h-8 w-8 items-center justify-center rounded-md text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export interface WfEmptyStateProps {
  children: ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Compact standardized empty-state placeholder for lists and sub-views.
 */
export function WfEmptyState({ children, size = 'md', className = '' }: WfEmptyStateProps) {
  const sizeCls =
    size === 'sm' ? 'py-3 text-[11px]' : 'py-6 text-xs';
  return (
    <div className={`text-center font-bold text-[var(--wf-ink-muted)] ${sizeCls} ${className}`}>
      {children}
    </div>
  );
}
