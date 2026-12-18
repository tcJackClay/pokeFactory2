import { getTypeZh } from '@rogue/assets/client';
import { withBase } from '../utils/basePath';

/**
 * Exact row index inside SkyFangames/La-Base-de-Sky `types_ico.png` & `cursor_fight.png` (19 rows).
 */
export const SKY_TYPE_ROW: Record<string, number> = {
  Normal: 0,
  Fighting: 1,
  Flying: 2,
  Poison: 3,
  Ground: 4,
  Rock: 5,
  Bug: 6,
  Ghost: 7,
  Steel: 8,
  Fire: 10,
  Water: 11,
  Grass: 12,
  Electric: 13,
  Psychic: 14,
  Ice: 15,
  Dragon: 16,
  Dark: 17,
  Fairy: 18,
};

interface TypeBadgeProps {
  type: string;
  size?: 'xs' | 'sm';
  iconOnly?: boolean;
}

/**
 * Authentic La-Base-de-Sky Gen 9 pixel type badge (`types_ico.png` spritesheet).
 */
export function TypeBadge({ type, size = 'xs', iconOnly = false }: TypeBadgeProps) {
  const row = SKY_TYPE_ROW[type] ?? 0;
  const zh = getTypeZh(type);
  const scale = size === 'sm' ? 1.25 : 1;
  const w = Math.round(32 * scale);
  const h = Math.round(13 * scale);
  const sheetH = Math.round(247 * scale);
  const offsetY = Math.round(row * 13 * scale);

  const sprite = (
    <span
      title={zh}
      aria-label={zh}
      className="pixelated inline-block shrink-0"
      style={{
        width: `${w}px`,
        height: `${h}px`,
        backgroundImage: `url('${withBase('/sky-ui/battle/types_ico.png')}')`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${w}px ${sheetH}px`,
        backgroundPosition: `0 -${offsetY}px`,
      }}
    />
  );

  if (iconOnly) return sprite;

  return (
    <span title={zh} className="inline-flex shrink-0 items-center gap-1">
      {sprite}
      <span className={size === 'sm' ? 'text-[10px] font-bold text-[var(--wf-ink)]' : 'text-[9.5px] font-bold text-[var(--wf-ink)]'}>
        {zh}
      </span>
    </span>
  );
}

/**
 * Authentic La-Base-de-Sky move category badge (`category.png`: 64x84 -> 3 rows x 28px).
 */
export function SkyCategoryBadge({
  category,
  className = '',
}: {
  category: 'Physical' | 'Special' | 'Status';
  className?: string;
}) {
  const row = category === 'Physical' ? 0 : category === 'Special' ? 1 : 2;
  const label = category === 'Physical' ? '物理' : category === 'Special' ? '特殊' : '变化';
  // Display at crisp 0.5x (32x14)
  return (
    <span
      title={label}
      aria-label={label}
      className={`pixelated inline-block shrink-0 ${className}`}
      style={{
        width: '32px',
        height: '14px',
        backgroundImage: `url('${withBase('/sky-ui/category.png')}')`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: '32px 42px',
        backgroundPosition: `0 -${row * 14}px`,
      }}
    />
  );
}
