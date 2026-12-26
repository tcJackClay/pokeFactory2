import { useMemo, useState } from 'react';
import type { SpriteVariant } from '@rogue/assets/client';
import {
  getCachedSpriteUrls,
  isSpriteReady,
  markSpriteResolved,
  markSpriteUrlFailed,
} from '../utils/spriteCache';

interface PokemonSpriteProps {
  speciesId: string;
  dexNum?: number;
  shiny?: boolean;
  costumeId?: string | null;
  variant?: SpriteVariant;
  priority?: 'eager' | 'lazy';
  alt?: string;
  draggable?: boolean;
  hideFallbackDex?: boolean;
  onBattlefield?: boolean;
  className?: string;
}

export function PokemonSprite({
  speciesId,
  dexNum,
  shiny = false,
  costumeId,
  variant = 'sky-gen9',
  priority = 'lazy',
  alt,
  draggable,
  hideFallbackDex = false,
  onBattlefield = false,
  className = 'h-20 w-20 object-contain',
}: PokemonSpriteProps) {
  const isBackVariant =
    variant === 'sky-gen9-back' || variant === 'gen5-back' || variant === 'ani-back';

  const { cacheKey, urls, seasonalUrl } = useMemo(
    () => getCachedSpriteUrls({ speciesId, dexNum, shiny, variant, costumeId }),
    [speciesId, dexNum, shiny, variant, costumeId]
  );
  const [visibleUrl, setVisibleUrl] = useState<string | null>(null);

  // Pair attempt index with cacheKey synchronously to eliminate 1-frame stale-index flicker
  const [attempt, setAttempt] = useState<{ key: string; idx: number }>(() => ({
    key: cacheKey,
    idx: 0,
  }));
  const urlIndex = attempt.key === cacheKey ? attempt.idx : 0;
  const currentUrl = urls[urlIndex];

  if (!currentUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg bg-slate-800/80 text-xs font-black text-slate-400 ${className}`}
      >
        {hideFallbackDex ? '?' : `#${dexNum ?? '?'}`}
      </div>
    );
  }

  const usingSeasonalSprite = Boolean(seasonalUrl && currentUrl === seasonalUrl);
  const isPixel = usingSeasonalSprite || (variant !== 'official' && !currentUrl.includes('official-artwork'));

  const pending = onBattlefield && visibleUrl !== currentUrl && !isSpriteReady(cacheKey, currentUrl);
  const image = (
    <img
      key={currentUrl}
      src={currentUrl}
      alt={alt ?? speciesId}
      draggable={draggable}
      loading={priority}
      decoding="async"
      onLoad={() => {
        markSpriteResolved(cacheKey, currentUrl);
        if (onBattlefield) setVisibleUrl(currentUrl);
      }}
      style={pending ? { visibility: 'hidden' } : undefined}
      onError={() => {
        markSpriteUrlFailed(currentUrl);
        setAttempt({ key: cacheKey, idx: urlIndex + 1 });
      }}
      className={`${className} ${isPixel ? 'pixelated' : ''} ${
        usingSeasonalSprite && isBackVariant ? '-scale-x-100' : ''
      }`}
    />
  );
  if (!onBattlefield) return image;
  return (
    <span className="relative block">
      {image}
      {pending && (
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-xs font-black text-slate-200">
          {hideFallbackDex ? '?' : `#${dexNum ?? '?'}`}
        </span>
      )}
    </span>
  );
}
