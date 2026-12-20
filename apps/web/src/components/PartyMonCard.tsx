import type { ReactNode } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';

const STATUS_TAG: Record<string, { label: string; cls: string }> = {
  brn: { label: '灼', cls: 'bg-rose-500 text-white' },
  par: { label: '麻', cls: 'bg-amber-500 text-white' },
  psn: { label: '毒', cls: 'bg-purple-600 text-white' },
  tox: { label: '剧', cls: 'bg-purple-700 text-white' },
  slp: { label: '眠', cls: 'bg-slate-500 text-white' },
  frz: { label: '冻', cls: 'bg-sky-500 text-white' },
};

interface PartyMonCardProps {
  speciesId: string;
  name: string;
  dexNum?: number;
  shiny?: boolean;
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
  const stMeta = !fainted && status ? STATUS_TAG[status] : undefined;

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
        variant="sky-gen9"
        className={`h-11 w-11 shrink-0 object-contain ${fainted ? 'grayscale' : ''}`}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between gap-1 text-xs font-black text-[var(--wf-ink)]">
          <span className="flex min-w-0 items-center gap-1">
            {shiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
            <span className="truncate">{getSpeciesZh(speciesId, name)}</span>
            {item && <ItemSprite itemKey={item} className="h-3.5 w-3.5 shrink-0" />}
            {stMeta && (
              <span className={`wf-keep-white shrink-0 rounded px-1 text-[8.5px] font-black leading-tight ${stMeta.cls}`}>
                {stMeta.label}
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
