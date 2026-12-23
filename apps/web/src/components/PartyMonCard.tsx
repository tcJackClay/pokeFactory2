import type { ReactNode } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { BareStatusIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';

const STATUS_LABEL_ZH: Record<string, string> = {
  brn: '灼伤',
  par: '麻痹',
  psn: '中毒',
  tox: '剧毒',
  slp: '睡眠',
  frz: '冰冻',
  fb: '冻伤',
};

interface PartyMonCardProps {
  speciesId: string;
  name: string;
  dexNum?: number;
  shiny?: boolean;
  costumeId?: string | null;
  level: number;
  hp: number;
  maxHp: number;
  item?: string;
  status?: string;
  highlighted?: boolean;
  fainted?: boolean;
  disabled?: boolean;
  badge?: ReactNode;
  onClick?: () => void;
}

/**
 * Shared compact 2-column party member card used across
 * BattleArena, RouteExploreView, Boss Foyer, and HoneyTreeView.
 */
export function PartyMonCard({
  speciesId,
  name,
  dexNum,
  shiny,
  costumeId,
  level,
  hp,
  maxHp,
  item,
  status,
  highlighted = false,
  fainted = false,
  disabled = false,
  badge,
  onClick,
}: PartyMonCardProps) {
  const pct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  const hpClr = pct > 50 ? 'bg-emerald-400' : pct > 20 ? 'bg-amber-400' : 'bg-rose-500';
  const statusZh = !fainted && status ? STATUS_LABEL_ZH[status] : undefined;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`wf-card wf-card-interactive flex w-full min-w-0 items-center gap-2 p-2 text-left active:translate-y-[1px] disabled:opacity-65 ${
        highlighted ? '!border-[color:var(--skin-accent)] ring-1 ring-[color:var(--skin-accent)]/35' : ''
      }`}
    >
      <PokemonSprite
        speciesId={speciesId}
        dexNum={dexNum}
        shiny={shiny}
        costumeId={costumeId}
        variant="sky-gen9"
        className={`h-11 w-11 shrink-0 object-contain ${fainted ? 'grayscale' : ''}`}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between gap-1 text-xs font-black text-[var(--wf-ink)]">
          <span className="flex min-w-0 items-center gap-1">
            {shiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
            <span className="truncate">{getSpeciesZh(speciesId, name)}</span>
            {item && <ItemSprite itemKey={item} className="h-3.5 w-3.5 shrink-0" />}
            {statusZh && status && (
              <span
                title={statusZh}
                aria-label={statusZh}
                className="inline-flex shrink-0 items-center justify-center"
              >
                <BareStatusIcon status={status} className="h-3.5 w-3.5" />
              </span>
            )}
          </span>
          <span className="font-pixel-num shrink-0 text-[10px] font-black text-[color:var(--skin-accent-strong)]">Lv.{level}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
          <div className={`h-full ${hpClr}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="font-pixel-num flex items-center justify-between gap-1 whitespace-nowrap text-[10px] font-bold text-[var(--wf-ink-muted)]">
          <span className="shrink-0">
            {hp}/{maxHp}
          </span>
          <span className="shrink-0">{badge}</span>
        </div>
      </div>
    </button>
  );
}
