import { getSpeciesZh } from '@rogue/assets/client';
import type { UniqueMonMeta } from '@rogue/shared';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { UniqueBadge } from './UniqueBadge';

export interface MonPickerItem {
  uid: string;
  speciesId: string;
  dexNum?: number;
  name: string;
  shiny?: boolean;
  isUniqueVariant?: boolean;
  uniqueMeta?: UniqueMonMeta;
  suffix?: string;
}

interface MonPickerStripProps {
  items: MonPickerItem[];
  selectedUid?: string;
  onSelect: (uid: string) => void;
  showSprite?: boolean;
  activeTone?: 'cyan' | 'gold';
  className?: string;
}

/**
 * Compact horizontal scrollable Pokémon selector strip used across Town, Party, and Reststop panels.
 */
export function MonPickerStrip({
  items,
  selectedUid,
  onSelect,
  showSprite = true,
  activeTone = 'cyan',
  className = '',
}: MonPickerStripProps) {
  const activeCls =
    activeTone === 'gold'
      ? 'wf-keep-white bg-[#ff9421] text-white'
      : 'wf-keep-white bg-[color:var(--skin-accent)] text-white';

  return (
    <div className={`no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5 ${className}`}>
      {items.map((m) => {
        const isActive = selectedUid === m.uid;
        return (
          <button
            key={m.uid}
            type="button"
            onClick={() => onSelect(m.uid)}
            className={`flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-black transition ${
              isActive
                ? activeCls
                : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
            }`}
          >
            {showSprite && (
              <PokemonSprite
                speciesId={m.speciesId}
                dexNum={m.dexNum}
                shiny={m.shiny}
                costumeId={m.uniqueMeta?.exoticTemplateId}
                variant="gen5"
                className="h-5 w-5"
              />
            )}
            {m.shiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
            {(m.uniqueMeta || m.isUniqueVariant) && (
              <UniqueBadge rarity={m.uniqueMeta?.rarity ?? 'EXOTIC'} iconOnly compact />
            )}
            <span>
              {getSpeciesZh(m.speciesId, m.name)}
              {m.suffix ?? ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}
