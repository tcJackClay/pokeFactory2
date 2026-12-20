import { ItemSprite } from './ItemSprite';

interface BagItemButtonProps {
  itemKey: string;
  label: string;
  count: number;
  accent?: 'emerald' | 'amber' | 'neutral';
  disabled?: boolean;
  onClick?: () => void;
}

const ACCENT_STYLES: Record<NonNullable<BagItemButtonProps['accent']>, { border: string; count: string }> = {
  emerald: { border: '!border-[color:var(--skin-accent)]/60', count: 'text-[color:var(--skin-accent-strong)]' },
  amber: { border: '!border-[#ff9421]/65', count: 'text-[#e0760c]' },
  neutral: { border: '', count: 'text-[color:var(--skin-accent-strong)]' },
};

/**
 * Shared h-11 bag item button (pokeballs / heals) used in both
 * BattleArena and RouteExploreView.
 */
export function BagItemButton({
  itemKey,
  label,
  count,
  accent = 'neutral',
  disabled = false,
  onClick,
}: BagItemButtonProps) {
  const style = ACCENT_STYLES[accent];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`wf-btn wf-btn-slate h-11 justify-between gap-1.5 !rounded-xl px-2.5 text-xs disabled:opacity-55 ${style.border}`}
    >
      <span className="flex min-w-0 items-center gap-1.5 truncate">
        <ItemSprite itemKey={itemKey} className="h-5 w-5 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      <span className={`font-pixel-num shrink-0 font-black ${style.count}`}>×{count}</span>
    </button>
  );
}
