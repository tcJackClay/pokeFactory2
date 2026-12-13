import { useEffect, useMemo, useState } from 'react';
import { getPokemonSpriteUrls, type SpriteVariant } from '@rogue/assets';

interface PokemonSpriteProps {
  speciesId: string;
  dexNum?: number;
  shiny?: boolean;
  variant?: SpriteVariant;
  alt?: string;
  className?: string;
}

export function PokemonSprite({
  speciesId,
  dexNum,
  shiny = false,
  variant = 'sky-gen9',
  alt,
  className = 'h-20 w-20 object-contain',
}: PokemonSpriteProps) {
  const urls = useMemo(
    () => getPokemonSpriteUrls({ speciesId, dexNum, shiny, variant }),
    [speciesId, dexNum, shiny, variant]
  );
  const [urlIndex, setUrlIndex] = useState(0);

  useEffect(() => {
    setUrlIndex(0);
  }, [urls]);

  const currentUrl = urls[urlIndex];

  if (!currentUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg bg-slate-800/80 text-xs text-slate-400 ${className}`}
      >
        #{dexNum ?? '?'}
      </div>
    );
  }

  const isPixel = variant !== 'official' && !currentUrl.includes('official-artwork');

  return (
    <img
      src={currentUrl}
      alt={alt ?? speciesId}
      loading="lazy"
      decoding="async"
      onError={() => setUrlIndex((prev) => prev + 1)}
      className={`${className} ${isPixel ? 'pixelated' : ''}`}
    />
  );
}
