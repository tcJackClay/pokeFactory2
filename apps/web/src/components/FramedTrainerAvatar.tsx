import { getCardFrameById } from '@rogue/core';
import type { AvatarFrameMotif } from '@rogue/shared';
import { TrainerAvatar } from './TrainerAvatar';

interface FramedTrainerAvatarProps {
  sprite: string;
  alt: string;
  frameId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_BOX: Record<NonNullable<FramedTrainerAvatarProps['size']>, { outer: string; inner: string }> = {
  xs: { outer: 'h-8 w-8 rounded-lg p-[2px]', inner: 'h-full w-full rounded-[6px]' },
  sm: { outer: 'h-10 w-10 rounded-xl p-[2.5px]', inner: 'h-full w-full rounded-[9px]' },
  md: { outer: 'h-13 w-13 rounded-xl p-[3px]', inner: 'h-full w-full rounded-[9px]' },
  lg: { outer: 'h-16 w-16 rounded-2xl p-[3.5px]', inner: 'h-full w-full rounded-[12px]' },
};

function FrameOrnamentSvg({
  motif,
  primary,
  secondary,
}: {
  motif: AvatarFrameMotif;
  primary: string;
  secondary: string;
}) {
  if (motif === 'minimal') return null;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {/* Crisp corner L-brackets shared by technical & prestige frames */}
      {(motif === 'radar' || motif === 'obsidian' || motif === 'shield' || motif === 'scholar') && (
        <>
          <path d="M3 11V4.5A1.5 1.5 0 0 1 4.5 3H11" stroke={primary} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M37 3H43.5A1.5 1.5 0 0 1 45 4.5V11" stroke={primary} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M45 37V43.5A1.5 1.5 0 0 1 43.5 45H37" stroke={primary} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M11 45H4.5A1.5 1.5 0 0 1 3 43.5V37" stroke={primary} strokeWidth="2.4" strokeLinecap="round" />
          {motif === 'radar' && (
            <>
              <path d="M24 1.5V5M24 43V46.5M1.5 24H5M43 24H46.5" stroke={secondary} strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}
          {motif === 'obsidian' && (
            <path d="M16 3H32M16 45H32" stroke={secondary} strokeWidth="1.6" strokeLinecap="round" />
          )}
        </>
      )}

      {/* Poké Ball center side notches & top crimson arc */}
      {motif === 'pokeball' && (
        <>
          <path d="M4 22V10A6 6 0 0 1 10 4H38A6 6 0 0 1 44 10V22" stroke={primary} strokeWidth="2.6" />
          <path d="M4 26V38A6 6 0 0 0 10 44H38A6 6 0 0 0 44 38V26" stroke={secondary} strokeWidth="2.2" />
          <circle cx="4" cy="24" r="2.2" fill="#ffffff" stroke="#334155" strokeWidth="1.5" />
          <circle cx="44" cy="24" r="2.2" fill="#ffffff" stroke="#334155" strokeWidth="1.5" />
        </>
      )}

      {/* Royal Crown / Laurel / Prism / Rainbow top crest */}
      {(motif === 'crown' || motif === 'laurel' || motif === 'prism' || motif === 'rainbow' || motif === 'aurora') && (
        <>
          <rect
            x="2.2"
            y="2.2"
            width="43.6"
            height="43.6"
            rx="9"
            stroke={primary}
            strokeWidth="2.2"
          />
          <path
            d="M19 3.5L21.5 1.2L24 3.5L26.5 1.2L29 3.5"
            stroke={secondary}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="5.5" cy="5.5" r="1.6" fill={secondary} />
          <circle cx="42.5" cy="5.5" r="1.6" fill={secondary} />
          <circle cx="5.5" cy="42.5" r="1.6" fill={secondary} />
          <circle cx="42.5" cy="42.5" r="1.6" fill={secondary} />
        </>
      )}

      {/* Elemental & Thematic Borders (wave, flame, ember, crystal, jade, wood, villain, badge, star, duo, spark) */}
      {(motif === 'wave' ||
        motif === 'flame' ||
        motif === 'ember' ||
        motif === 'crystal' ||
        motif === 'jade' ||
        motif === 'wood' ||
        motif === 'villain' ||
        motif === 'badge' ||
        motif === 'star' ||
        motif === 'duo' ||
        motif === 'spark') && (
        <>
          <rect
            x="2.2"
            y="2.2"
            width="43.6"
            height="43.6"
            rx="9"
            stroke={primary}
            strokeWidth="2.2"
          />
          {motif === 'villain' && (
            <>
              <path d="M5 10L10 5M38 5L43 10M43 38L38 43M10 43L5 38" stroke={secondary} strokeWidth="2.2" strokeLinecap="round" />
            </>
          )}
          {(motif === 'crystal' || motif === 'jade' || motif === 'badge') && (
            <>
              <path d="M24 1L26.5 3.5L24 6L21.5 3.5Z" fill={secondary} />
              <path d="M24 42L26.5 44.5L24 47L21.5 44.5Z" fill={secondary} />
            </>
          )}
          {(motif === 'star' || motif === 'spark') && (
            <>
              <path d="M40 4L41 7L44 8L41 9L40 12L39 9L36 8L39 7Z" fill={secondary} />
              <circle cx="7" cy="41" r="1.6" fill={secondary} />
            </>
          )}
          {(motif === 'wave' || motif === 'flame' || motif === 'ember' || motif === 'wood' || motif === 'duo') && (
            <>
              <path d="M14 2.2H34" stroke={secondary} strokeWidth="2.4" strokeLinecap="round" />
              <path d="M14 45.8H34" stroke={secondary} strokeWidth="2.4" strokeLinecap="round" />
            </>
          )}
        </>
      )}
    </svg>
  );
}

/**
 * Square Trainer Avatar wrapped in an unlocked Pixel/Geometric Avatar Frame.
 * High-visibility unit reused across Trainer Card, Leaderboard, Hall of Fame, and Battle VS Banner.
 */
export function FramedTrainerAvatar({
  sprite,
  alt,
  frameId,
  size = 'md',
  className = '',
}: FramedTrainerAvatarProps) {
  const frame = getCardFrameById(frameId);
  const motif: AvatarFrameMotif = frame.motif ?? 'minimal';
  const dim = SIZE_BOX[size];
  const isMinimal = motif === 'minimal';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${dim.outer} ${className}`}
      style={{
        backgroundColor: isMinimal ? 'var(--wf-bg-card)' : `${frame.accentHex}14`,
        border: isMinimal ? '1.5px solid var(--wf-border-panel)' : '1px solid transparent',
      }}
    >
      <TrainerAvatar
        sprite={sprite}
        alt={alt}
        variant="trainer"
        className={`${dim.inner} !border-0 !bg-transparent !shadow-none`}
      />
      <FrameOrnamentSvg
        motif={motif}
        primary={frame.accentHex}
        secondary={frame.secondaryHex ?? frame.accentHex}
      />
    </span>
  );
}
