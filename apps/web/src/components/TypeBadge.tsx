import { getTypeZh } from '@rogue/assets/client';
import { withBase } from '../utils/basePath';

const VALID_TYPE_SLUGS = new Set([
  'normal',
  'fighting',
  'flying',
  'poison',
  'ground',
  'rock',
  'bug',
  'ghost',
  'steel',
  'fire',
  'water',
  'grass',
  'electric',
  'psychic',
  'ice',
  'dragon',
  'dark',
  'fairy',
]);

interface TypeBadgeProps {
  type: string;
  size?: '2xs' | 'xs' | 'sm';
  iconOnly?: boolean;
  className?: string;
}

/**
 * Unified Pokémon flat-vector circular type disc (`/type-icons/*.svg`),
 * matching the adventure map route icons at any DPI with zero pixelation.
 */
export function TypeBadge({ type, size = 'xs', iconOnly = false, className = '' }: TypeBadgeProps) {
  const raw = (type || 'normal').toLowerCase();
  const slug = VALID_TYPE_SLUGS.has(raw) ? raw : 'normal';
  const zh = getTypeZh(type);
  const dimCls =
    className ||
    (size === 'sm' ? 'h-[18px] w-[18px]' : size === '2xs' ? 'h-3.5 w-3.5' : 'h-4 w-4');

  const icon = (
    <img
      src={withBase(`/type-icons/${slug}.svg`)}
      alt={iconOnly ? zh : ''}
      title={zh}
      aria-label={iconOnly ? zh : undefined}
      draggable={false}
      loading="lazy"
      className={`${dimCls} pointer-events-none inline-block shrink-0 select-none object-contain`}
    />
  );

  if (iconOnly) return icon;

  return (
    <span title={zh} className="inline-flex shrink-0 items-center gap-1">
      {icon}
      <span
        className={
          size === 'sm'
            ? 'text-[10.5px] font-bold text-[var(--wf-ink)]'
            : 'text-[9.5px] font-bold text-[var(--wf-ink)]'
        }
      >
        {zh}
      </span>
    </span>
  );
}

/**
 * Unified flat-vector move category pill badges (Physical / Special / Status),
 * replacing legacy low-res pixel PNG slices.
 */
export function SkyCategoryBadge({
  category,
  size = 'sm',
  className = '',
}: {
  category: 'Physical' | 'Special' | 'Status';
  size?: 'xs' | 'sm';
  className?: string;
}) {
  const label = category === 'Physical' ? '物理' : category === 'Special' ? '特殊' : '变化';
  const dimCls = size === 'xs' ? 'h-3.5 w-6' : 'h-4 w-[30px]';

  if (category === 'Physical') {
    return (
      <span
        title={label}
        aria-label={label}
        className={`inline-flex ${dimCls} shrink-0 items-center justify-center ${className}`}
      >
        <svg viewBox="0 0 40 22" className="h-full w-full" aria-hidden="true">
          <rect x="0" y="0" width="40" height="22" rx="11" fill="#ea580c" />
          <path
            d="M20 3.2L22.1 7.6L27.4 5.2L25.4 9.7L30.8 11L25.4 12.3L27.4 16.8L22.1 14.4L20 18.8L17.9 14.4L12.6 16.8L14.6 12.3L9.2 11L14.6 9.7L12.6 5.2L17.9 7.6Z"
            fill="#ffffff"
          />
          <circle cx="20" cy="11" r="2.6" fill="#fde047" />
        </svg>
      </span>
    );
  }

  if (category === 'Special') {
    return (
      <span
        title={label}
        aria-label={label}
        className={`inline-flex ${dimCls} shrink-0 items-center justify-center ${className}`}
      >
        <svg viewBox="0 0 40 22" className="h-full w-full" aria-hidden="true">
          <rect x="0" y="0" width="40" height="22" rx="11" fill="#4f46e5" />
          <ellipse cx="20" cy="11" rx="10.2" ry="6.2" fill="none" stroke="#ffffff" strokeWidth="2.1" />
          <ellipse cx="20" cy="11" rx="5.4" ry="3.2" fill="none" stroke="#ffffff" strokeWidth="1.9" />
          <circle cx="20" cy="11" r="1.7" fill="#ffffff" />
        </svg>
      </span>
    );
  }

  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-flex ${dimCls} shrink-0 items-center justify-center ${className}`}
    >
      <svg viewBox="0 0 40 22" className="h-full w-full" aria-hidden="true">
        <rect x="0" y="0" width="40" height="22" rx="11" fill="#64748b" />
        <circle cx="20" cy="11" r="6.8" fill="none" stroke="#ffffff" strokeWidth="1.9" />
        <path
          d="M20 4.2A6.8 6.8 0 0 1 20 17.8A3.4 3.4 0 0 1 20 11A3.4 3.4 0 0 0 20 4.2Z"
          fill="#ffffff"
        />
      </svg>
    </span>
  );
}
