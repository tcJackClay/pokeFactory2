interface ShinyIconProps {
  className?: string;
  pulse?: boolean;
  label?: string;
}

/**
 * Unified flat-vector Twin 4-Point Sparkle SVG (Pokémon HOME flat style).
 * Zero dark outlines, zero gradients, zero blurry glow — razor-sharp at 12–32px on light and dark surfaces.
 */
export function ShinyIcon({
  className = 'h-3.5 w-3.5',
  pulse = false,
  label = '闪光',
}: ShinyIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      aria-label={label}
      className={`inline-block shrink-0 ${pulse ? 'animate-shiny-glint' : ''} ${className}`}
    >
      {/* Primary luminous amber-gold 4-point sparkle */}
      <path
        d="M9.6 1.6C10.4 6.8 12.8 9.2 18 10C12.8 10.8 10.4 13.2 9.6 18.4C8.8 13.2 6.4 10.8 1.2 10C6.4 9.2 8.8 6.8 9.6 1.6Z"
        fill="#f59e0b"
      />
      {/* Companion sunlit gold 4-point sparkle */}
      <path
        d="M17.6 12.2C18.1 15.3 19.5 16.7 22.6 17.2C19.5 17.7 18.1 19.1 17.6 22.2C17.1 19.1 15.7 17.7 12.6 17.2C15.7 16.7 17.1 15.3 17.6 12.2Z"
        fill="#fbbf24"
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
