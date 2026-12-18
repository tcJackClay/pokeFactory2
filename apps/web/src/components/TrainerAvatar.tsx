import { useEffect, useState } from 'react';
import { getTrainerSpriteUrl } from '@rogue/assets/client';
import { Crown, Skull, Swords } from 'lucide-react';
import { withBase } from '../utils/basePath';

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
        src={withBase(getTrainerSpriteUrl(sprite))}
        alt={alt}
        onError={() => setFailed(true)}
        className={`pixelated shrink-0 object-contain ${className}`}
      />
    );
  }

  const FallbackIcon = variant === 'boss' ? Crown : variant === 'evil' ? Skull : Swords;
  const toneCls =
    variant === 'boss'
      ? 'text-rose-500'
      : variant === 'evil'
        ? 'text-amber-500'
        : 'text-amber-500';

  return (
    <div className={`flex shrink-0 items-center justify-center ${toneCls} ${className}`}>
      <FallbackIcon className="h-2/3 w-2/3" />
    </div>
  );
}
