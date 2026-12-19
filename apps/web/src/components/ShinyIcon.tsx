import { useId } from 'react';

interface ShinyIconProps {
  className?: string;
  pulse?: boolean;
  label?: string;
}

/**
 * Classic Gold Twin 4-Point Sparkle SVG (Gen 7-9 / Pokemon HOME style).
 * Replaces blurry red PNGs, thin outline Sparkles, and ambiguous text '★'.
 */
export function ShinyIcon({
  className = 'h-3.5 w-3.5',
  pulse = false,
  label = '闪光',
}: ShinyIconProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `shiny-gold-${uid}`;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      aria-label={label}
      className={`inline-block shrink-0 drop-shadow-[0_0_4px_rgba(250,204,21,0.55)] ${
        pulse ? 'animate-shiny-glint' : ''
      } ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#facc15" />
          <stop offset="80%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      {/* Main 4-point sparkle */}
      <path
        d="M10.5 2.5C11.15 7.1 12.9 8.85 17.5 9.5C12.9 10.15 11.15 11.9 10.5 16.5C9.85 11.9 8.1 10.15 3.5 9.5C8.1 8.85 9.85 7.1 10.5 2.5Z"
        fill={`url(#${gradId})`}
        stroke="#92400e"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Companion upper-right 4-point sparkle */}
      <path
        d="M18.2 12.5C18.55 15.05 19.45 15.95 22 16.3C19.45 16.65 18.55 17.55 18.2 20.1C17.85 17.55 16.95 16.65 14.4 16.3C16.95 15.95 17.85 15.05 18.2 12.5Z"
        fill={`url(#${gradId})`}
        stroke="#92400e"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Tiny lower-left diamond glint */}
      <path
        d="M6.2 16.8L7.1 18.9L9.2 19.8L7.1 20.7L6.2 22.8L5.3 20.7L3.2 19.8L5.3 18.9Z"
        fill="#fef08a"
        stroke="#92400e"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface ShinyBadgeProps {
  className?: string;
}

/** Compact gold translucent badge for summary headers and detail modals. */
export function ShinyBadge({ className = '' }: ShinyBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-[#f59e0b]/15 px-2 py-0.5 text-[10px] font-black text-[#d97706] dark:text-[#fde047] ${className}`}
    >
      <ShinyIcon className="h-3 w-3" pulse />
      <span>闪光</span>
    </span>
  );
}
