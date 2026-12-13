import { useEffect, useState } from 'react';
import { getItemSpriteUrl } from '@rogue/assets';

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
      src={getItemSpriteUrl(itemKey)}
      alt={alt ?? itemKey}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`pixelated shrink-0 ${className}`}
    />
  );
}
