import { useEffect, useState } from 'react';
import { getItemSpriteUrl } from '@rogue/assets';
import { withBase } from '../utils/basePath';

/**
 * Local transparent GBA pixel icon overrides for Rogue-specific / gimmick items
 * so Mega Stones, Z-Crystals, Tera Shards, Max Soup, Evo Stone & Healing Flask
 * NEVER depend on external CDNs or fall back to dark ◆ boxes.
 */
function resolveLocalItemUrl(itemKey: string): string | null {
  const k = itemKey.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const compact = k.replace(/[_-]/g, '');
  if (compact === 'evostone' || compact === 'evolutionstone') return withBase('/items/evo-stone.png');
  if (compact === 'healingflask' || compact === 'healall') return withBase('/items/healing-flask.png');
  if (compact === 'maxsoup' || compact === 'dynamaxband') return withBase('/items/dynamax-ball.png');
  if (compact === 'teraorb') return withBase('/items/tera-orb.png');
  if (compact.startsWith('terashard')) return withBase('/items/tera-shard.png');
  if (compact === 'megaring' || /ite[xy]?$/.test(compact) && compact !== 'eviolite') {
    return withBase('/items/mega-stone.png');
  }
  if (compact === 'zpowerring' || /iumz$/.test(compact)) {
    return withBase('/items/z-crystal.png');
  }
  return null;
}

interface ItemSpriteProps {
  itemKey: string;
  alt?: string;
  className?: string;
}

export function ItemSprite({ itemKey, alt, className = 'h-6 w-6 object-contain' }: ItemSpriteProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [itemKey]);

  const localSrc = itemKey ? resolveLocalItemUrl(itemKey) : null;

  if (!itemKey || failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-md bg-slate-800/90 text-[10px] text-amber-300 ${className}`}
        aria-hidden="true"
      >
        ◆
      </span>
    );
  }

  return (
    <img
      src={localSrc ?? getItemSpriteUrl(itemKey)}
      alt={alt ?? itemKey}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`pixelated shrink-0 ${className}`}
    />
  );
}
