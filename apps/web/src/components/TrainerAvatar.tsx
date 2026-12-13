import { useEffect, useState } from 'react';
import { getTrainerSpriteUrl } from '@rogue/assets';
import { Crown, Skull, Swords } from 'lucide-react';

interface TrainerAvatarProps {
  sprite?: string;
  alt: string;
  variant?: 'boss' | 'trainer' | 'evil';
  className?: string;
}

/**
 * Shared trainer portrait avatar with graceful icon fallback when an external
 * Showdown trainer sprite slug fails to load.
 */
export function TrainerAvatar({
  sprite,
  alt,
  variant = 'trainer',
  className = 'h-12 w-12',
}: TrainerAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [sprite]);

  if (sprite && !failed) {
    return (
      <img
        src={getTrainerSpriteUrl(sprite)}
        alt={alt}
        onError={() => setFailed(true)}
        className={`pixelated shrink-0 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] object-contain p-1 ${className}`}
      />
    );
  }

  const FallbackIcon = variant === 'boss' ? Crown : variant === 'evil' ? Skull : Swords;
  const toneCls =
    variant === 'boss'
      ? 'bg-rose-500/15 text-rose-500'
      : variant === 'evil'
        ? 'bg-rose-500/15 text-amber-500'
        : 'bg-amber-500/15 text-amber-500';

  return (
    <div className={`flex shrink-0 items-center justify-center rounded-xl ${toneCls} ${className}`}>
      <FallbackIcon className="h-1/2 w-1/2" />
    </div>
  );
}
