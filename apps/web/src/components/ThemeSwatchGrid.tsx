import { useState } from 'react';
import {
  CHRISTMAS_THEME_ID,
  getUnlockedThemeIds,
  isChristmasEventActive,
  resolveActiveThemeId,
  UI_THEMES_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, TownStyleId, UiThemeDefinition, UiThemeId } from '@rogue/shared';
import { Check, Lock } from 'lucide-react';

interface ThemeSwatchGridProps {
  profile: PlayerProfile | null | undefined;
  isDark?: boolean;
  onSelectTheme: (themeId: UiThemeId) => Promise<string | null>;
  onGoTownStyle?: (styleId: TownStyleId) => void;
}

/** Unified display order: default -> 4 town styles (by price) -> 7 achievement themes -> seasonal theme. */
const UNIFIED_THEME_ORDER: readonly UiThemeId[] = [
  'wooden',
  'red_brick',
  'flowers',
  'gym_fort',
  'champion_hall',
  'n_cube',
  'red_silver',
  'marnie_punk',
  'rayquaza_jade',
  'kyogre_abyss',
  'rainbow_prism',
  'cynthia_gold',
  'christmas_eve',
];

const ORDERED_THEMES: readonly UiThemeDefinition[] = UNIFIED_THEME_ORDER.map((id) =>
  UI_THEMES_CATALOG.find((t) => t.id === id)
).filter((t): t is UiThemeDefinition => Boolean(t));

/**
 * Generates a fine-gauge tiled SVG background matching each theme's real interlocking pattern,
 * tuned for single-row horizontal theme bars so pattern and title coexist crisply.
 */
function buildSwatchPatternStyle(
  kind: UiThemeDefinition['preview']['patternKind'],
  primary: string,
  secondary: string,
  isDark: boolean
): { backgroundImage: string; backgroundSize: string } {
  const p = encodeURIComponent(primary);
  const s = encodeURIComponent(secondary);
  const opA = isDark ? '0.2' : '0.17';
  const opB = isDark ? '0.25' : '0.21';

  let svg = '';
  let size = '26px 26px';

  switch (kind) {
    case 'rayquaza':
      size = '30px 30px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'><path d='M0 24A24 24 0 0 1 48 24M-24 48A24 24 0 0 1 24 48M24 48A24 24 0 0 1 72 48' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.05' fill='none'/><circle cx='24' cy='15' r='4.8' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.05' fill='none'/><circle cx='24' cy='15' r='2' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/></svg>`;
      break;
    case 'alpha':
      size = '30px 15px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='24' viewBox='0 0 48 24'><path d='M0 24A24 24 0 0 1 48 24M7 24A17 17 0 0 1 41 24M14 24A10 10 0 0 1 34 24M-24 12A24 24 0 0 1 24 12M-17 12A17 17 0 0 1 17 12M24 12A24 24 0 0 1 72 12M31 12A17 17 0 0 1 65 12' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><path d='M24 19L26.2 21L24 23L21.8 21Z' fill='${s}' fill-opacity='${opB}'/></svg>`;
      break;
    case 'omega':
      size = '30px 30px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'><path d='M0 12H12L18 6H30L36 12H48M0 36H12L18 42H30L36 36H48M12 12V36M36 12V36' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.05' fill='none'/><path d='M18.5 27.5H21.2V25.5A3.2 3.2 0 1 1 26.8 25.5V27.5H29.5' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.15' stroke-linecap='round' fill='none'/></svg>`;
      break;
    case 'gracidea':
      size = '28px 28px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'><path d='M0 22L22 0L44 22L22 44Z' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><g transform='translate(22 22)' stroke='${p}' stroke-opacity='${opB}' stroke-width='1' fill='none'><ellipse rx='1.5' ry='4.2' transform='translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(60) translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(120) translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(180) translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(240) translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(300) translate(0 -4.5)'/><circle r='1.3' stroke='${s}'/></g></svg>`;
      break;
    case 'lunala':
      size = '30px 30px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'><circle cx='0' cy='0' r='24' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><circle cx='48' cy='0' r='24' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><circle cx='0' cy='48' r='24' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><circle cx='48' cy='48' r='24' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><path d='M24 18L25.4 22.6L30 24L25.4 25.4L24 30L22.6 25.4L18 24L22.6 22.6Z' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.05' fill='none'/></svg>`;
      break;
    case 'tera':
      size = '30px 26px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='42' viewBox='0 0 48 42'><path d='M12 0L24 7V21L12 28L0 21V7Z M36 21L48 28V42L36 49L24 42V28Z M36 -21L48 -14V0L36 7L24 0V-14Z' stroke='${p}' stroke-opacity='${opB}' stroke-width='1.05' fill='none'/><path d='M12 0V28M0 7L24 21M24 7L0 21' stroke='${s}' stroke-opacity='${opA}' stroke-width='0.8'/></svg>`;
      break;
    case 'pokenav':
      size = '22px 22px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'><path d='M0 18H36M18 0V36' stroke='${p}' stroke-opacity='${opA}' stroke-width='1'/><path d='M18 14L22 18L18 22L14 18Z' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.05' fill='none'/></svg>`;
      break;
    case 'metagross':
      size = '26px 22px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='42' height='36' viewBox='0 0 42 36'><path d='M10.5 0L21 6V18L10.5 24L0 18V6Z M31.5 18L42 24V36L31.5 42L21 36V24Z' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.05' fill='none'/><path d='M6.5 8L14.5 16M14.5 8L6.5 16M27.5 26L35.5 34M35.5 26L27.5 34' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.1' stroke-linecap='round'/></svg>`;
      break;
    case 'cynthia':
      size = '28px 28px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'><path d='M0 22C11 22 11 0 22 0C33 0 33 22 44 22C33 22 33 44 22 44C11 44 11 22 0 22Z' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.05' fill='none'/><path d='M22 14C25.2 18.8 25.8 22.8 22 26.2C18.2 22.8 18.8 18.8 22 14Z' stroke='${p}' stroke-opacity='${opB}' stroke-width='1.05' fill='none'/></svg>`;
      break;
    case 'redcap':
      size = '26px 26px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'><path d='M0 10L20 0L40 10M0 16L20 6L40 16M0 30L20 20L40 30M0 36L20 26L40 36' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.05' fill='none'/><circle cx='20' cy='20' r='2.6' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.05' fill='none'/></svg>`;
      break;
    case 'ncube':
      size = '22px 26px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='42' viewBox='0 0 36 42'><polygon points='18,21 36,10.5 36,31.5 18,42' fill='${s}' fill-opacity='0.09'/><polygon points='18,0 36,10.5 18,21 0,10.5' fill='${p}' fill-opacity='0.08'/><path d='M18 0L36 10.5V31.5L18 42L0 31.5V10.5ZM18 21V42M18 21L36 10.5M18 21L0 10.5' stroke='${s}' stroke-opacity='${opB}' stroke-width='1' fill='none'/></svg>`;
      break;
    case 'marnie':
      size = '22px 22px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'><path d='M0 18L18 0L36 18L18 36Z' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.05' fill='none'/><path d='M0 0L36 36M36 0L0 36' stroke='${s}' stroke-opacity='0.12' stroke-width='0.85' stroke-dasharray='2.5 2.5'/><path d='M18 15L21 18L18 21L15 18Z' fill='${p}' fill-opacity='${opB}'/></svg>`;
      break;
    case 'snowflake':
      size = '26px 26px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'><g stroke='${p}' stroke-opacity='${opB}' stroke-width='1.05' stroke-linecap='round' fill='none'><path d='M20 9V31M10.5 14.5L29.5 25.5M29.5 14.5L10.5 25.5'/></g><circle cx='20' cy='20' r='2.1' fill='${s}' fill-opacity='${opB}'/></svg>`;
      break;
  }

  return {
    backgroundImage: `url("data:image/svg+xml,${svg}")`,
    backgroundSize: size,
  };
}

/**
 * 20x20 crisp pixel-art 3-tone beveled dual-color enamel gem matching the pixel avatar frame craft.
 */
function PixelThemeBadge({
  primary,
  secondary,
  isDark,
  locked,
}: {
  primary: string;
  secondary: string;
  isDark: boolean;
  locked: boolean;
}) {
  const ink = isDark ? '#070b14' : '#1e293b';
  return (
    <svg
      viewBox="0 0 10 10"
      width="20"
      height="20"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`h-5 w-5 shrink-0 ${locked ? 'opacity-75' : ''}`}
    >
      {/* 1px notched pixel ink outline */}
      <rect x="1" y="0" width="8" height="1" fill={ink} />
      <rect x="1" y="9" width="8" height="1" fill={ink} />
      <rect x="0" y="1" width="1" height="8" fill={ink} />
      <rect x="9" y="1" width="1" height="8" fill={ink} />

      {/* Primary enamel face */}
      <rect x="1" y="1" width="8" height="8" fill={primary} />

      {/* Crisp stepped diagonal secondary inlay */}
      <rect x="8" y="2" width="1" height="1" fill={secondary} />
      <rect x="7" y="3" width="2" height="1" fill={secondary} />
      <rect x="6" y="4" width="3" height="1" fill={secondary} />
      <rect x="5" y="5" width="4" height="1" fill={secondary} />
      <rect x="4" y="6" width="5" height="1" fill={secondary} />
      <rect x="3" y="7" width="6" height="1" fill={secondary} />
      <rect x="2" y="8" width="7" height="1" fill={secondary} />

      {/* Top/left 1px highlight bevel + corner gem glint */}
      <rect x="1" y="1" width="7" height="1" fill="#ffffff" fillOpacity="0.45" />
      <rect x="1" y="2" width="1" height="5" fill="#ffffff" fillOpacity="0.35" />
      <rect x="2" y="2" width="2" height="1" fill="#ffffff" fillOpacity="0.88" />
      <rect x="2" y="3" width="1" height="1" fill="#ffffff" fillOpacity="0.7" />

      {/* Bottom/right 1px shadow bevel */}
      <rect x="2" y="8" width="7" height="1" fill="#000000" fillOpacity="0.28" />
      <rect x="8" y="2" width="1" height="6" fill="#000000" fillOpacity="0.24" />
    </svg>
  );
}

export function ThemeSwatchGrid({
  profile,
  isDark = false,
  onSelectTheme,
  onGoTownStyle,
}: ThemeSwatchGridProps) {
  const [busyId, setBusyId] = useState<UiThemeId | null>(null);
  const [hintMsg, setHintMsg] = useState<string | null>(null);

  const activeThemeId = resolveActiveThemeId(profile);
  const unlockedSet = new Set<UiThemeId>(profile ? getUnlockedThemeIds(profile) : ['wooden']);
  const visibleThemes = ORDERED_THEMES.filter(
    (t) => t.id !== CHRISTMAS_THEME_ID || isChristmasEventActive() || unlockedSet.has(t.id)
  );

  const handlePick = async (theme: UiThemeDefinition) => {
    setHintMsg(null);
    if (busyId) return;
    const owned = unlockedSet.has(theme.id);
    if (!owned) {
      if (theme.unlockType === 'town' && theme.townStyleId && onGoTownStyle) {
        onGoTownStyle(theme.townStyleId);
        return;
      }
      setHintMsg(`${theme.nameZh} · ${theme.unlockConditionZh}`);
      return;
    }
    if (theme.id === activeThemeId) return;
    setBusyId(theme.id);
    const err = await onSelectTheme(theme.id);
    setBusyId(null);
    if (err) setHintMsg(err);
  };

  return (
    <div className="space-y-2" role="radiogroup" aria-label="主题皮肤">
      <div className="grid grid-cols-2 gap-1.5">
        {visibleThemes.map((theme) => {
          const owned = unlockedSet.has(theme.id);
          const active = activeThemeId === theme.id;
          const surfaceBg = isDark ? theme.preview.surfaceDark : theme.preview.surfaceLight;
          const patternStyle = buildSwatchPatternStyle(
            theme.preview.patternKind,
            theme.preview.primary,
            theme.preview.secondary,
            isDark
          );

          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={busyId !== null}
              onClick={() => void handlePick(theme)}
              title={owned ? `${theme.nameZh} · ${theme.taglineZh}` : `${theme.nameZh} · ${theme.unlockConditionZh}`}
              className={`group relative flex h-[42px] items-center gap-1.5 overflow-hidden rounded-xl border px-2 text-left transition active:scale-[0.98] ${
                owned ? '' : 'opacity-78'
              }`}
              style={{
                backgroundColor: surfaceBg,
                ...patternStyle,
                borderColor: active
                  ? theme.preview.primary
                  : isDark
                    ? 'rgba(255,255,255,0.11)'
                    : 'rgba(15,23,42,0.11)',
                boxShadow: active ? `0 0 0 1.5px ${theme.preview.primary}` : undefined,
              }}
            >
              <PixelThemeBadge
                primary={theme.preview.primary}
                secondary={theme.preview.secondary}
                isDark={isDark}
                locked={!owned}
              />

              <span
                className="min-w-0 flex-1 truncate text-[11.5px] font-black leading-none tracking-tight"
                style={{
                  color: isDark ? '#f1f5f9' : '#0f172a',
                  textShadow: isDark
                    ? '0 1px 2px rgba(0,0,0,0.75)'
                    : '0 1px 0 rgba(255,255,255,0.85)',
                }}
              >
                {busyId === theme.id ? '切换中…' : theme.nameZh}
              </span>

              {active ? (
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full shadow-2xs"
                  style={{ backgroundColor: theme.preview.primary }}
                >
                  <Check className="h-2.5 w-2.5 stroke-[3] text-white" />
                </span>
              ) : !owned && theme.unlockType === 'town' && theme.priceMoney ? (
                <span
                  className="font-pixel-num inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-black"
                  style={{
                    backgroundColor: isDark ? 'rgba(0,0,0,0.42)' : 'rgba(255,255,255,0.78)',
                    color: isDark ? '#cbd5e1' : '#334155',
                  }}
                >
                  <Lock className="h-2.5 w-2.5" />
                  <span>₽{(theme.priceMoney / 1000).toFixed(0)}k</span>
                </span>
              ) : !owned ? (
                <Lock
                  className="h-3 w-3 shrink-0"
                  style={{ color: isDark ? 'rgba(226,232,240,0.55)' : 'rgba(51,65,85,0.5)' }}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {hintMsg && (
        <p
          role="status"
          className="rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--wf-ink)]"
        >
          {hintMsg}
        </p>
      )}
    </div>
  );
}
