import { useEffect, useState } from 'react';
import { getTrainerSpriteUrl, resolveLocalTrainerSpriteKey } from '@rogue/assets/client';
import { getCardFrameById } from '@rogue/core';
import type { AvatarFrameMotif } from '@rogue/shared';
import { Crown } from 'lucide-react';
import { TRAINER_PORTRAIT_CROPS } from '../data/trainerPortraitCrops';
import { withBase } from '../utils/basePath';

interface FramedTrainerAvatarProps {
  sprite: string;
  alt: string;
  frameId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_PX: Record<NonNullable<FramedTrainerAvatarProps['size']>, string> = {
  xs: 'h-9 w-9',
  sm: 'h-11 w-11',
  md: 'h-14 w-14',
  lg: 'h-[72px] w-[72px]',
};

/** Mixes a #RRGGBB color toward white (t > 0) or black (t < 0) for crisp 3-tone pixel bevels. */
function shadeHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (ch: number) =>
    amount >= 0
      ? Math.round(ch + (255 - ch) * amount)
      : Math.round(ch * (1 + amount));
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

/** Renders a pixel-art sprite from an ASCII grid onto a crispEdges SVG coordinate offset. */
function PixelMatrix({
  rows,
  palette,
  ox,
  oy,
}: {
  rows: readonly string[];
  palette: Record<string, string>;
  ox: number;
  oy: number;
}) {
  const rects: Array<{ x: number; y: number; w: number; fill: string }> = [];
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    let c = 0;
    while (c < line.length) {
      const ch = line[c];
      const fill = palette[ch];
      if (!fill) {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < line.length && line[end] === ch) end++;
      rects.push({ x: ox + c, y: oy + r, w: end - c, fill });
      c = end;
    }
  }
  return (
    <>
      {rects.map((rc, i) => (
        <rect key={i} x={rc.x} y={rc.y} width={rc.w} height={1} fill={rc.fill} />
      ))}
    </>
  );
}

const PIXEL_POKEBALL = [
  '...kkkk...',
  '.kkRRRRkk.',
  '.kRWWWRRk.',
  'kRRRRRRRRk',
  'kRRkkkkRRk',
  'kkkkWWkkkk',
  'kWWkkkkWWk',
  '.kWWWWWWk.',
  '.kksssskk.',
  '...kkkk...',
];

const PIXEL_CROWN = [
  'k...k..k...k',
  'kGk.kGGk.kGk',
  'kGGkGGGGkGGk',
  'kGWGGRRGGWGk',
  'kGGGGGGGGGGk',
  '.kkkkkkkkkk.',
];

const PIXEL_SPARKLE = [
  '...k...',
  '..kGk..',
  '.kGWGk.',
  'kGWWWGk',
  '.kGWGk.',
  '..kGk..',
  '...k...',
];

const PIXEL_CRYSTAL = [
  '...kk...',
  '..kWWk..',
  '.kWMMMk.',
  'kWMMMMDk',
  'kMMMMDDk',
  '.kMMDDk.',
  '..kDDk..',
  '...kk...',
];

const PIXEL_FLAME = [
  '....k....',
  '...kRk...',
  '..kROk...',
  '.kROYRk..',
  'kROYYORk.',
  'kRYYYYRk.',
  '.kROORk..',
  '..kkkk...',
];

const PIXEL_VILLAIN = [
  '.kkkkkk..',
  'kRRRRRRk.',
  'kRRkkRRk.',
  'kRRRRRRk.',
  'kRRkRRk..',
  'kRRkkRRk.',
  '.kk..kk..',
];

const PIXEL_SHIELD = [
  '.kkkkkkk.',
  'kWWMMMMMk',
  'kWMMGGMMk',
  'kMMGGGGMk',
  '.kMMGGMk.',
  '..kMMMk..',
  '...kMk...',
  '....k....',
];

const PIXEL_BERRY_LEAF = [
  '....kkk..',
  '...kLGLk.',
  '.kkGLGk..',
  'kWRRk....',
  'kRRDk....',
  '.kkk.....',
];

const PIXEL_WAVE = [
  '....kkk..',
  '..kkWWBk.',
  '.kWWBBBk.',
  'kWBBkk...',
  'kBBBBBkk.',
  '.kkkkkkk.',
];

const PIXEL_BADGE_BAR = [
  '.kkkkkkkkkkkkkk.',
  'kRRkBBkGGkYYkPPk',
  'kWWkWWkWWkWWkWWk',
  '.kkkkkkkkkkkkkk.',
];

const PIXEL_LAUREL_L = [
  'kk.....',
  'kGk....',
  '.kGk...',
  '..kGGk.',
  '...kGGk',
  '....kkk',
];

const PIXEL_LAUREL_R = [
  '.....kk',
  '....kGk',
  '...kGk.',
  '.kGGk..',
  'kGGk...',
  'kkk....',
];

const PIXEL_IMPERIAL_CROWN = [
  'k..k...kk...k..k',
  'kGkGk.kWWk.kGkGk',
  'kGGGGkGGGGkGGGGk',
  'kGRGGEGWWGEGGRGk',
  'kGGGGGGGGGGGGGGk',
  '.kkkkkkkkkkkkkk.',
];

const PIXEL_MIRROR_SHARD = [
  '....k....',
  '...kWk...',
  '..kWCCk..',
  '.kWCCkIk.',
  'kWCCkkIIk',
  '.kCkIIPk.',
  '..kIIPk..',
  '...kPk...',
  '....k....',
];

const PIXEL_TOWN_CREST = [
  '....kk....',
  '...kGGk...',
  '..kRRRRk..',
  '.kRRRRRRk.',
  'kRkkkkkkRk',
  '.kWWGGWWk.',
  '.kWWYYWWk.',
  '.kWWkkWWk.',
  '.kkkkkkkk.',
];

const PIXEL_ELEMENT_STAR = [
  '....kkk....',
  '...kRRRk...',
  '.kk.kRk.kk.',
  'kGGkWWWkBBk',
  'kGGWWWWWBBk',
  '.kkkWWWkkk.',
  '..kYYkPPk..',
  '..kYYkPPk..',
  '...kk.kk...',
];

const PIXEL_WREATH_BOW = [
  '..kk..kk..kk..',
  '.kGGkkRRkkGGk.',
  'kGGLkRRRRkLGGk',
  '.kGGkRYYRkGGk.',
  '..kkkRkkRkkk..',
  '....kRkkRk....',
  '.....kkkk.....',
];

const PIXEL_HOLLY_CORNER = [
  '..kk..kk..',
  '.kGGkkLLk.',
  'kGGLRRLLGk',
  '.kGRRRRGk.',
  '..kkRRkk..',
  '...kYYk...',
  '....kk....',
];

/**
 * 40x40 crispEdges 3-tone beveled pixel border + bespoke corner/edge pixel ornaments.
 * ViewBox expands slightly (-2 -4 44 46) so crowns and corner badges overhang cleanly.
 */
function PixelAvatarFrameSvg({
  motif,
  primary,
  secondary,
}: {
  motif: AvatarFrameMotif;
  primary: string;
  secondary: string;
}) {
  const isMinimal = motif === 'minimal';
  const isObsidian = motif === 'obsidian';
  const isPokeball = motif === 'pokeball';
  const isPrismBand = motif === 'rainbow' || motif === 'aurora';
  const isDuo = motif === 'duo' || motif === 'mirror';
  const isElement = motif === 'element';

  const ink = '#141720';
  const main = isMinimal ? '#64748b' : isObsidian ? '#262932' : primary;
  const hi = isMinimal ? '#cbd5e1' : isObsidian ? '#eab308' : shadeHex(main, 0.36);
  const lo = isMinimal ? '#334155' : isObsidian ? '#0f1117' : shadeHex(main, -0.35);
  const secHi = shadeHex(secondary, 0.3);
  const secLo = shadeHex(secondary, -0.32);

  // Outer 1px stepped pixel outline (asymmetric pixel chamfer: TL/BR 3px, TR/BL 2px)
  // Base frame box occupies x: 0..39, y: 0..39; inner window sits at x: 4..35, y: 4..35.
  return (
    <svg
      viewBox="-3 -3 46 46"
      fill="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[7.5%] h-[115%] w-[115%] overflow-visible"
    >
      {/* 1. Outer crisp 1px dark ink outline */}
      <rect x="3" y="0" width="35" height="1" fill={ink} />
      <rect x="2" y="1" width="1" height="1" fill={ink} />
      <rect x="1" y="2" width="1" height="1" fill={ink} />
      <rect x="38" y="1" width="1" height="1" fill={ink} />
      <rect x="0" y="3" width="1" height="35" fill={ink} />
      <rect x="39" y="2" width="1" height="35" fill={ink} />
      <rect x="1" y="38" width="1" height="1" fill={ink} />
      <rect x="38" y="37" width="1" height="1" fill={ink} />
      <rect x="37" y="38" width="1" height="1" fill={ink} />
      <rect x="2" y="39" width="35" height="1" fill={ink} />

      {/* 2. Main 3px beveled pixel rim */}
      {isPokeball ? (
        <>
          {/* Top crimson half */}
          <rect x="3" y="1" width="35" height="1" fill="#ff7075" />
          <rect x="2" y="2" width="37" height="1" fill="#e11d48" />
          <rect x="1" y="3" width="3" height="16" fill="#e11d48" />
          <rect x="36" y="3" width="3" height="16" fill="#be123c" />
          <rect x="1" y="3" width="1" height="16" fill="#ff7075" />
          {/* Black equator band */}
          <rect x="1" y="19" width="3" height="2" fill="#18181b" />
          <rect x="36" y="19" width="3" height="2" fill="#18181b" />
          {/* Bottom pearl-white half */}
          <rect x="1" y="21" width="3" height="17" fill="#f1f5f9" />
          <rect x="36" y="21" width="3" height="16" fill="#cbd5e1" />
          <rect x="2" y="37" width="36" height="1" fill="#cbd5e1" />
          <rect x="2" y="38" width="35" height="1" fill="#94a3b8" />
        </>
      ) : isPrismBand ? (
        <>
          {/* Iridescent multi-segment pixel bevel */}
          <rect x="3" y="1" width="12" height="2" fill="#f59e0b" />
          <rect x="15" y="1" width="12" height="2" fill="#10b981" />
          <rect x="27" y="1" width="11" height="2" fill="#0ea5e9" />
          <rect x="3" y="1" width="35" height="1" fill="#ffffff" fillOpacity="0.42" />
          <rect x="1" y="3" width="3" height="17" fill="#f43f5e" />
          <rect x="1" y="20" width="3" height="18" fill="#a855f7" />
          <rect x="1" y="3" width="1" height="34" fill="#ffffff" fillOpacity="0.32" />
          <rect x="36" y="2" width="3" height="18" fill="#0ea5e9" />
          <rect x="36" y="20" width="3" height="17" fill="#ec4899" />
          <rect x="38" y="3" width="1" height="34" fill="#000000" fillOpacity="0.25" />
          <rect x="2" y="36" width="12" height="3" fill="#a855f7" />
          <rect x="14" y="36" width="12" height="3" fill="#06b6d4" />
          <rect x="26" y="36" width="11" height="3" fill="#ec4899" />
          <rect x="2" y="38" width="35" height="1" fill="#000000" fillOpacity="0.28" />
        </>
      ) : isElement ? (
        <>
          {/* Five-element segmented pixel bevel (Fire / Water / Grass / Electric / Psychic) */}
          <rect x="3" y="1" width="17" height="3" fill="#ef4444" />
          <rect x="20" y="1" width="18" height="3" fill="#0284c7" />
          <rect x="3" y="1" width="35" height="1" fill="#ffffff" fillOpacity="0.38" />
          <rect x="1" y="3" width="3" height="35" fill="#10b981" />
          <rect x="1" y="3" width="1" height="35" fill="#6ee7b7" />
          <rect x="36" y="2" width="3" height="35" fill="#f59e0b" />
          <rect x="38" y="2" width="1" height="35" fill="#b45309" />
          <rect x="2" y="36" width="36" height="3" fill="#8b5cf6" />
          <rect x="2" y="38" width="35" height="1" fill="#4c1d95" />
        </>
      ) : isDuo ? (
        <>
          {/* Split cyan-left / amber-right pixel rim */}
          <rect x="3" y="1" width="17" height="3" fill={main} />
          <rect x="20" y="1" width="18" height="3" fill={secondary} />
          <rect x="3" y="1" width="17" height="1" fill={hi} />
          <rect x="20" y="1" width="18" height="1" fill={secHi} />
          <rect x="1" y="3" width="3" height="35" fill={main} />
          <rect x="1" y="3" width="1" height="35" fill={hi} />
          <rect x="36" y="2" width="3" height="35" fill={secondary} />
          <rect x="38" y="2" width="1" height="35" fill={secLo} />
          <rect x="2" y="36" width="18" height="3" fill={lo} />
          <rect x="20" y="36" width="17" height="3" fill={secLo} />
        </>
      ) : (
        <>
          {/* Top rim (highlight + core) */}
          <rect x="3" y="1" width="35" height="1" fill={hi} />
          <rect x="2" y="2" width="37" height="2" fill={main} />
          {/* Left rim */}
          <rect x="1" y="3" width="1" height="35" fill={hi} />
          <rect x="2" y="3" width="2" height="35" fill={main} />
          {/* Right rim */}
          <rect x="36" y="2" width="2" height="35" fill={main} />
          <rect x="38" y="2" width="1" height="35" fill={lo} />
          {/* Bottom rim */}
          <rect x="2" y="36" width="36" height="2" fill={main} />
          <rect x="2" y="38" width="35" height="1" fill={lo} />
          {/* Top-left bright specular pixel glint */}
          <rect x="3" y="2" width="3" height="1" fill="#ffffff" fillOpacity="0.55" />
          <rect x="2" y="3" width="1" height="3" fill="#ffffff" fillOpacity="0.45" />
          {/* Secondary inlaid corner accents for non-minimal frames */}
          {!isMinimal && (
            <>
              <rect x="3" y="2" width="2" height="2" fill={secondary} />
              <rect x="35" y="2" width="2" height="2" fill={secondary} />
              <rect x="2" y="36" width="2" height="2" fill={secondary} />
              <rect x="35" y="36" width="2" height="2" fill={secondary} />
            </>
          )}
        </>
      )}

      {/* 3. Inner 1px crisp dark lip framing the bust portrait */}
      <rect x="4" y="3" width="32" height="1" fill={ink} fillOpacity="0.88" />
      <rect x="3" y="4" width="1" height="32" fill={ink} fillOpacity="0.88" />
      <rect x="36" y="4" width="1" height="32" fill={ink} fillOpacity="0.88" />
      <rect x="4" y="36" width="32" height="1" fill={ink} fillOpacity="0.88" />

      {/* 4. Bespoke Pixel-Art Corner & Edge Emblems */}
      {isPokeball && (
        <PixelMatrix
          rows={PIXEL_POKEBALL}
          ox={31}
          oy={31}
          palette={{ k: ink, R: '#e11d48', W: '#ffffff', s: '#cbd5e1' }}
        />
      )}

      {motif === 'crown' && (
        <>
          <PixelMatrix
            rows={PIXEL_CROWN}
            ox={14}
            oy={-3}
            palette={{ k: ink, G: '#facc15', W: '#fef9c3', R: primary }}
          />
          <rect x="14" y="36" width="2" height="2" fill={secondary} />
          <rect x="19" y="36" width="2" height="2" fill="#ffffff" />
          <rect x="24" y="36" width="2" height="2" fill={secondary} />
        </>
      )}

      {(motif === 'spark' || motif === 'star') && (
        <>
          <PixelMatrix
            rows={PIXEL_SPARKLE}
            ox={33}
            oy={-1}
            palette={{ k: ink, G: secondary, W: '#ffffff' }}
          />
          <PixelMatrix
            rows={PIXEL_SPARKLE}
            ox={-1}
            oy={32}
            palette={{ k: ink, G: hi, W: '#ffffff' }}
          />
        </>
      )}

      {(motif === 'rainbow' || motif === 'aurora') && (
        <>
          <PixelMatrix
            rows={PIXEL_SPARKLE}
            ox={33}
            oy={-1}
            palette={{ k: ink, G: '#fde047', W: '#ffffff' }}
          />
          <PixelMatrix
            rows={PIXEL_SPARKLE}
            ox={-1}
            oy={33}
            palette={{ k: ink, G: '#38bdf8', W: '#ffffff' }}
          />
        </>
      )}

      {(motif === 'crystal' || motif === 'prism') && (
        <PixelMatrix
          rows={PIXEL_CRYSTAL}
          ox={32}
          oy={31}
          palette={{ k: ink, W: '#ffffff', M: hi, D: primary }}
        />
      )}

      {(motif === 'flame' || motif === 'ember') && (
        <PixelMatrix
          rows={PIXEL_FLAME}
          ox={32}
          oy={31}
          palette={{ k: ink, R: '#dc2626', O: '#f97316', Y: '#fef08a' }}
        />
      )}

      {motif === 'villain' && (
        <>
          <rect x="1" y="1" width="5" height="2" fill={ink} />
          <rect x="2" y="2" width="3" height="1" fill="#e11d48" />
          <PixelMatrix
            rows={PIXEL_VILLAIN}
            ox={32}
            oy={32}
            palette={{ k: ink, R: '#e11d48' }}
          />
        </>
      )}

      {motif === 'wood' && (
        <PixelMatrix
          rows={PIXEL_BERRY_LEAF}
          ox={32}
          oy={-1}
          palette={{ k: ink, G: '#16a34a', L: '#86efac', R: '#e11d48', W: '#fda4af', D: '#9f1239' }}
        />
      )}

      {motif === 'wave' && (
        <PixelMatrix
          rows={PIXEL_WAVE}
          ox={32}
          oy={33}
          palette={{ k: ink, B: '#0284c7', W: '#e0f2fe' }}
        />
      )}

      {motif === 'radar' && (
        <>
          {/* Corner tech ticks + bright radar indicator */}
          <rect x="18" y="0" width="4" height="2" fill={secondary} />
          <rect x="18" y="38" width="4" height="2" fill={secondary} />
          <rect x="0" y="18" width="2" height="4" fill={secondary} />
          <rect x="38" y="18" width="2" height="4" fill={secondary} />
          <rect x="34" y="2" width="3" height="3" fill={ink} />
          <rect x="35" y="3" width="1" height="1" fill="#4ade80" />
        </>
      )}

      {motif === 'badge' && (
        <PixelMatrix
          rows={PIXEL_BADGE_BAR}
          ox={12}
          oy={36}
          palette={{ k: ink, R: '#ef4444', B: '#3b82f6', G: '#10b981', Y: '#facc15', P: '#a855f7', W: '#ffffff' }}
        />
      )}

      {motif === 'scholar' && (
        <>
          {/* Classic PokéDex top-left lens + RGB micro LEDs */}
          <rect x="1" y="-1" width="6" height="6" fill={ink} />
          <rect x="2" y="0" width="4" height="4" fill="#38bdf8" />
          <rect x="2" y="0" width="2" height="2" fill="#e0f2fe" />
          <rect x="8" y="1" width="2" height="2" fill="#ef4444" />
          <rect x="11" y="1" width="2" height="2" fill="#facc15" />
          <rect x="14" y="1" width="2" height="2" fill="#22c55e" />
        </>
      )}

      {motif === 'shield' && (
        <PixelMatrix
          rows={PIXEL_SHIELD}
          ox={32}
          oy={31}
          palette={{ k: ink, W: '#f8fafc', M: '#94a3b8', G: '#eab308' }}
        />
      )}

      {(motif === 'laurel' || motif === 'jade') && (
        <>
          <PixelMatrix rows={PIXEL_LAUREL_L} ox={-1} oy={34} palette={{ k: ink, G: secondary }} />
          <PixelMatrix rows={PIXEL_LAUREL_R} ox={34} oy={34} palette={{ k: ink, G: secondary }} />
        </>
      )}

      {motif === 'obsidian' && (
        <>
          <rect x="2" y="1" width="8" height="2" fill="#eab308" />
          <rect x="30" y="1" width="8" height="2" fill="#eab308" />
          <rect x="2" y="37" width="8" height="2" fill="#eab308" />
          <rect x="30" y="37" width="8" height="2" fill="#eab308" />
          <PixelMatrix
            rows={PIXEL_CRYSTAL}
            ox={16}
            oy={-3}
            palette={{ k: ink, W: '#fef9c3', M: '#facc15', D: '#b45309' }}
          />
        </>
      )}

      {motif === 'duo' && (
        <>
          <rect x="18" y="0" width="4" height="4" fill={ink} />
          <rect x="19" y="1" width="1" height="2" fill={main} />
          <rect x="20" y="1" width="1" height="2" fill={secondary} />
          <rect x="18" y="36" width="4" height="4" fill={ink} />
          <rect x="19" y="37" width="1" height="2" fill={main} />
          <rect x="20" y="37" width="1" height="2" fill={secondary} />
        </>
      )}

      {motif === 'ten_crowns' && (
        <>
          <PixelMatrix
            rows={PIXEL_IMPERIAL_CROWN}
            ox={12}
            oy={-3}
            palette={{ k: ink, G: '#facc15', W: '#fef9c3', R: '#ef4444', E: '#10b981' }}
          />
          <PixelMatrix rows={PIXEL_LAUREL_L} ox={-1} oy={34} palette={{ k: ink, G: '#facc15' }} />
          <PixelMatrix rows={PIXEL_LAUREL_R} ox={34} oy={34} palette={{ k: ink, G: '#facc15' }} />
          <rect x="0" y="18" width="3" height="4" fill={ink} />
          <rect x="1" y="19" width="1" height="2" fill="#ef4444" />
          <rect x="37" y="18" width="3" height="4" fill={ink} />
          <rect x="38" y="19" width="1" height="2" fill="#10b981" />
        </>
      )}

      {motif === 'mirror' && (
        <>
          <PixelMatrix
            rows={PIXEL_MIRROR_SHARD}
            ox={31}
            oy={-1}
            palette={{ k: ink, W: '#ffffff', C: '#38bdf8', I: '#6366f1', P: '#a855f7' }}
          />
          <PixelMatrix
            rows={PIXEL_MIRROR_SHARD}
            ox={-1}
            oy={31}
            palette={{ k: ink, W: '#ffffff', C: '#38bdf8', I: '#6366f1', P: '#a855f7' }}
          />
          <rect x="18" y="0" width="4" height="2" fill="#e0f2fe" />
          <rect x="18" y="38" width="4" height="2" fill="#c7d2fe" />
        </>
      )}

      {motif === 'town' && (
        <>
          <rect x="2" y="2" width="2" height="2" fill="#fbbf24" />
          <rect x="36" y="2" width="2" height="2" fill="#fbbf24" />
          <rect x="2" y="36" width="2" height="2" fill="#fbbf24" />
          <PixelMatrix
            rows={PIXEL_TOWN_CREST}
            ox={30}
            oy={31}
            palette={{ k: ink, G: '#10b981', R: '#d97706', W: '#f8fafc', Y: '#facc15' }}
          />
        </>
      )}

      {motif === 'element' && (
        <>
          <PixelMatrix
            rows={PIXEL_ELEMENT_STAR}
            ox={29}
            oy={31}
            palette={{
              k: ink,
              R: '#ef4444',
              B: '#0ea5e9',
              G: '#10b981',
              Y: '#facc15',
              P: '#a855f7',
              W: '#ffffff',
            }}
          />
          <PixelMatrix
            rows={PIXEL_SPARKLE}
            ox={-1}
            oy={-1}
            palette={{ k: ink, G: '#facc15', W: '#ffffff' }}
          />
        </>
      )}

      {motif === 'wreath' && (
        <>
          <PixelMatrix
            rows={PIXEL_WREATH_BOW}
            ox={13}
            oy={-3}
            palette={{
              k: ink,
              G: '#15803d',
              L: '#4ade80',
              R: '#dc2626',
              Y: '#facc15',
            }}
          />
          <PixelMatrix
            rows={PIXEL_HOLLY_CORNER}
            ox={30}
            oy={32}
            palette={{
              k: ink,
              G: '#15803d',
              L: '#4ade80',
              R: '#ef4444',
              Y: '#fde047',
            }}
          />
          <PixelMatrix
            rows={PIXEL_SPARKLE}
            ox={-1}
            oy={-1}
            palette={{ k: ink, G: '#fde047', W: '#ffffff' }}
          />
        </>
      )}
    </svg>
  );
}

/**
 * Pixel-Art Framed Trainer Bust Portrait.
 * Crops the trainer's head & upper shoulders using measured sprite head centroids,
 * framed by a 3-tone beveled crispEdges pixel border and bespoke pixel emblems.
 */
export function FramedTrainerAvatar({
  sprite,
  alt,
  frameId,
  size = 'md',
  className = '',
}: FramedTrainerAvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [sprite]);

  const frame = getCardFrameById(frameId);
  const motif: AvatarFrameMotif = frame.motif ?? 'minimal';
  const localKey = resolveLocalTrainerSpriteKey(sprite);
  const [headCx, topFrac, scale] = TRAINER_PORTRAIT_CROPS[localKey] ?? [0.5, 0.08, 1.88];
  const tx = 50 - headCx * scale * 100;
  const ty = 7 - topFrac * scale * 100;

  return (
    <span className={`relative inline-flex shrink-0 select-none items-center justify-center ${SIZE_PX[size]} ${className}`}>
      {/* Inner Bust Portrait Window */}
      <span
        className="relative h-[82%] w-[82%] overflow-hidden rounded-tl-[6px] rounded-tr-[3px] rounded-br-[6px] rounded-bl-[3px]"
        style={{
          background: `linear-gradient(180deg, ${frame.accentHex}38 0%, ${frame.secondaryHex ?? frame.accentHex}24 100%), linear-gradient(180deg, #242b3d 0%, #141926 100%)`,
        }}
      >
        {/* Subtle geometric Poké Ball background watermark */}
        <svg
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]"
        >
          <circle cx="16" cy="16" r="11" stroke="#ffffff" strokeWidth="1.5" />
          <path d="M5 16H12.5M19.5 16H27" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="16" cy="16" r="3.2" stroke="#ffffff" strokeWidth="1.5" />
        </svg>

        {/* Head & Shoulders Bust Portrait Crop */}
        {sprite && !failed ? (
          <img
            src={withBase(getTrainerSpriteUrl(sprite))}
            alt={alt}
            onError={() => setFailed(true)}
            style={{
              transformOrigin: '0 0',
              transform: `translate(${tx.toFixed(1)}%, ${ty.toFixed(1)}%) scale(${scale})`,
            }}
            className="pixelated pointer-events-none absolute left-0 top-0 h-full w-full max-w-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)]"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-amber-300">
            <Crown className="h-1/2 w-1/2" />
          </span>
        )}

        {/* Ultra-subtle scanline & bottom edge depth */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, transparent 28%, transparent 74%, rgba(0,0,0,0.32) 100%)',
          }}
        />
      </span>

      {/* 3-Tone Beveled Pixel Border + Corner Emblems */}
      <PixelAvatarFrameSvg
        motif={motif}
        primary={frame.accentHex}
        secondary={frame.secondaryHex ?? frame.accentHex}
      />
    </span>
  );
}
