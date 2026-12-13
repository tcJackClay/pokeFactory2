import type { ReactNode } from 'react';
import { getSpeciesZh } from '@rogue/assets';
import { PokemonSprite } from './PokemonSprite';

interface PartyMonCardProps {
  speciesId: string;
  name: string;
  dexNum?: number;
  shiny?: boolean;
  level: number;
  hp: number;
  maxHp: number;
  highlighted?: boolean;
  fainted?: boolean;
  disabled?: boolean;
  badge?: ReactNode;
  onClick?: () => void;
}

/**
 * Shared compact 2-column party member card used in both
 * BattleArena (switch tab) and RouteExploreView (party tab).
 */
export function PartyMonCard({
  speciesId,
  name,
  dexNum,
  shiny,
  level,
  hp,
  maxHp,
  highlighted = false,
  fainted = false,
  disabled = false,
  badge,
  onClick,
}: PartyMonCardProps) {
  const pct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  const hpClr = pct > 50 ? 'bg-emerald-400' : pct > 20 ? 'bg-amber-400' : 'bg-rose-500';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`wf-card wf-card-interactive flex items-center gap-2 p-2 text-left active:translate-y-[1px] disabled:opacity-65 ${
        highlighted ? '!border-[#1fc3b3] ring-1 ring-[#1fc3b3]/35' : ''
      }`}
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)]">
        <PokemonSprite
          speciesId={speciesId}
          dexNum={dexNum}
          shiny={shiny}
          variant="sky-gen9"
          className={`h-10 w-10 object-contain ${fainted ? 'grayscale' : ''}`}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between gap-1 text-xs font-black text-[var(--wf-ink)]">
          <span className="truncate">{getSpeciesZh(speciesId, name)}</span>
          <span className="font-pixel-num shrink-0 text-[10px] font-black text-[#14998c]">Lv.{level}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
          <div className={`h-full ${hpClr}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="font-pixel-num flex items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)]">
          <span>
            {hp}/{maxHp}
          </span>
          {badge}
        </div>
      </div>
    </button>
  );
}
