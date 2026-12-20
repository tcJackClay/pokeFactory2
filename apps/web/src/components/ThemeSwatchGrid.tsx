import { useState } from 'react';
import {
  getUnlockedThemeIds,
  resolveActiveThemeId,
  UI_THEMES_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, TownStyleId, UiThemeDefinition, UiThemeGroup, UiThemeId } from '@rogue/shared';
import { Check, Lock } from 'lucide-react';

interface ThemeSwatchGridProps {
  profile: PlayerProfile | null | undefined;
  isDark?: boolean;
  onSelectTheme: (themeId: UiThemeId) => Promise<string | null>;
  onGoTownStyle?: (styleId: TownStyleId) => void;
  columns?: 2 | 3;
}

const GROUPS: Array<{ id: UiThemeGroup; label: string }> = [
  { id: 'legendary', label: '神兽主题' },
  { id: 'character', label: '角色主题' },
];

/**
 * Generates a fine-gauge tiled SVG background matching each theme's real interlocking pattern,
 * scaled cleanly for compact stationery swatch cards (zero character/Pokémon sprite clutter).
 */
function buildSwatchPatternStyle(
  kind: UiThemeDefinition['preview']['patternKind'],
  primary: string,
  secondary: string,
  isDark: boolean
): { backgroundImage: string; backgroundSize: string } {
  const p = encodeURIComponent(primary);
  const s = encodeURIComponent(secondary);
  const opA = isDark ? '0.26' : '0.22';
  const opB = isDark ? '0.32' : '0.26';

  let svg = '';
  let size = '28px 28px';

  switch (kind) {
    case 'rayquaza':
      size = '32px 32px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'><path d='M0 24A24 24 0 0 1 48 24M-24 48A24 24 0 0 1 24 48M24 48A24 24 0 0 1 72 48' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.1' fill='none'/><circle cx='24' cy='15' r='4.8' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.1' fill='none'/><circle cx='24' cy='15' r='2' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/></svg>`;
      break;
    case 'alpha':
      size = '32px 16px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='24' viewBox='0 0 48 24'><path d='M0 24A24 24 0 0 1 48 24M7 24A17 17 0 0 1 41 24M14 24A10 10 0 0 1 34 24M-24 12A24 24 0 0 1 24 12M-17 12A17 17 0 0 1 17 12M24 12A24 24 0 0 1 72 12M31 12A17 17 0 0 1 65 12' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.05' fill='none'/><path d='M24 19L26.2 21L24 23L21.8 21Z' fill='${s}' fill-opacity='${opB}'/></svg>`;
      break;
    case 'omega':
      size = '32px 32px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'><path d='M0 12H12L18 6H30L36 12H48M0 36H12L18 42H30L36 36H48M12 12V36M36 12V36' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.1' fill='none'/><path d='M18.5 27.5H21.2V25.5A3.2 3.2 0 1 1 26.8 25.5V27.5H29.5' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.2' stroke-linecap='round' fill='none'/></svg>`;
      break;
    case 'gracidea':
      size = '30px 30px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'><path d='M0 22L22 0L44 22L22 44Z' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><g transform='translate(22 22)' stroke='${p}' stroke-opacity='${opB}' stroke-width='1.05' fill='none'><ellipse rx='1.5' ry='4.2' transform='translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(60) translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(120) translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(180) translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(240) translate(0 -4.5)'/><ellipse rx='1.5' ry='4.2' transform='rotate(300) translate(0 -4.5)'/><circle r='1.3' stroke='${s}'/></g></svg>`;
      break;
    case 'lunala':
      size = '32px 32px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'><circle cx='0' cy='0' r='24' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><circle cx='48' cy='0' r='24' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><circle cx='0' cy='48' r='24' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><circle cx='48' cy='48' r='24' stroke='${p}' stroke-opacity='${opA}' stroke-width='1' fill='none'/><path d='M24 18L25.4 22.6L30 24L25.4 25.4L24 30L22.6 25.4L18 24L22.6 22.6Z' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.1' fill='none'/></svg>`;
      break;
    case 'tera':
      size = '32px 28px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='42' viewBox='0 0 48 42'><path d='M12 0L24 7V21L12 28L0 21V7Z M36 21L48 28V42L36 49L24 42V28Z M36 -21L48 -14V0L36 7L24 0V-14Z' stroke='${p}' stroke-opacity='${opB}' stroke-width='1.1' fill='none'/><path d='M12 0V28M0 7L24 21M24 7L0 21' stroke='${s}' stroke-opacity='${opA}' stroke-width='0.85'/></svg>`;
      break;
    case 'pokenav':
      size = '24px 24px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'><path d='M0 18H36M18 0V36' stroke='${p}' stroke-opacity='${opA}' stroke-width='1'/><path d='M18 14L22 18L18 22L14 18Z' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.1' fill='none'/></svg>`;
      break;
    case 'metagross':
      size = '28px 24px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='42' height='36' viewBox='0 0 42 36'><path d='M10.5 0L21 6V18L10.5 24L0 18V6Z M31.5 18L42 24V36L31.5 42L21 36V24Z' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.1' fill='none'/><path d='M6.5 8L14.5 16M14.5 8L6.5 16M27.5 26L35.5 34M35.5 26L27.5 34' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.2' stroke-linecap='round'/></svg>`;
      break;
    case 'cynthia':
      size = '30px 30px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'><path d='M0 22C11 22 11 0 22 0C33 0 33 22 44 22C33 22 33 44 22 44C11 44 11 22 0 22Z' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.1' fill='none'/><path d='M22 14C25.2 18.8 25.8 22.8 22 26.2C18.2 22.8 18.8 18.8 22 14Z' stroke='${p}' stroke-opacity='${opB}' stroke-width='1.1' fill='none'/></svg>`;
      break;
    case 'redcap':
      size = '28px 28px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'><path d='M0 10L20 0L40 10M0 16L20 6L40 16M0 30L20 20L40 30M0 36L20 26L40 36' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.1' fill='none'/><circle cx='20' cy='20' r='2.6' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.1' fill='none'/></svg>`;
      break;
    case 'ncube':
      size = '24px 28px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='42' viewBox='0 0 36 42'><polygon points='18,21 36,10.5 36,31.5 18,42' fill='${s}' fill-opacity='0.12'/><polygon points='18,0 36,10.5 18,21 0,10.5' fill='${p}' fill-opacity='0.1'/><path d='M18 0L36 10.5V31.5L18 42L0 31.5V10.5ZM18 21V42M18 21L36 10.5M18 21L0 10.5' stroke='${s}' stroke-opacity='${opB}' stroke-width='1.05' fill='none'/></svg>`;
      break;
    case 'marnie':
      size = '24px 24px';
      svg = `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'><path d='M0 18L18 0L36 18L18 36Z' stroke='${p}' stroke-opacity='${opA}' stroke-width='1.1' fill='none'/><path d='M0 0L36 36M36 0L0 36' stroke='${s}' stroke-opacity='0.14' stroke-width='0.9' stroke-dasharray='2.5 2.5'/><path d='M18 15L21 18L18 21L15 18Z' fill='${p}' fill-opacity='${opB}'/></svg>`;
      break;
  }

  return {
    backgroundImage: `url("data:image/svg+xml,${svg}")`,
    backgroundSize: size,
  };
}

export function ThemeSwatchGrid({
  profile,
  isDark = false,
  onSelectTheme,
  onGoTownStyle,
  columns = 3,
}: ThemeSwatchGridProps) {
  const [busyId, setBusyId] = useState<UiThemeId | null>(null);
  const [hintMsg, setHintMsg] = useState<string | null>(null);

  const activeThemeId = resolveActiveThemeId(profile);
  const unlockedSet = new Set<UiThemeId>(profile ? getUnlockedThemeIds(profile) : ['wooden']);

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
    <div className="space-y-3" role="radiogroup" aria-label="主题皮肤">
      {GROUPS.map((grp) => {
        const list = UI_THEMES_CATALOG.filter((t) => t.group === grp.id);
        return (
          <div key={grp.id} className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-black text-[var(--wf-ink-muted)]">
              <span>{grp.label}</span>
              <span className="font-pixel-num">
                {list.filter((t) => unlockedSet.has(t.id)).length}/{list.length}
              </span>
            </div>
            <div className={`grid gap-2 ${columns === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {list.map((theme) => {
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
                    className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition active:scale-[0.98] ${
                      active
                        ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/8 ring-1 ring-[color:var(--skin-accent)]/30'
                        : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                    } ${owned ? '' : 'opacity-72'}`}
                  >
                    {/* Pure Editorial Material Swatch: Interlocking Pattern + 2-Tone Diagonal Accent */}
                    <div
                      className="relative h-9 w-full overflow-hidden border-b border-black/5 dark:border-white/5"
                      style={{
                        backgroundColor: surfaceBg,
                        ...patternStyle,
                      }}
                    >
                      {/* Crisp 2-tone diagonal accent wedge (secondary hairline inlay + primary fill) */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-[38%]"
                        style={{
                          background: `linear-gradient(125deg, transparent 22%, ${theme.preview.secondary} 22.5%, ${theme.preview.secondary} 29%, ${theme.preview.primary} 29.5%)`,
                          opacity: owned ? 0.94 : 0.55,
                        }}
                      />

                      {/* Quiet status mark on top-left */}
                      {active && (
                        <span
                          className="absolute left-1.5 top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full shadow-2xs"
                          style={{ backgroundColor: theme.preview.primary }}
                        >
                          <Check className="h-2.5 w-2.5 stroke-[3] text-white" />
                        </span>
                      )}
                      {!owned && (
                        <span className="absolute left-1.5 top-1.5 text-[var(--wf-ink-muted)]">
                          <Lock className="h-3 w-3" />
                        </span>
                      )}
                    </div>

                    {/* Clean 4-Char Poetic Title + Compact Status */}
                    <div className="px-2 py-1.5">
                      <div className="truncate text-[10.5px] font-black leading-tight text-[var(--wf-ink)]">
                        {busyId === theme.id ? '切换中…' : theme.nameZh}
                      </div>
                      <div className="mt-0.5 truncate text-[9px] font-semibold leading-tight text-[var(--wf-ink-muted)]">
                        {active
                          ? '使用中'
                          : owned
                            ? theme.unlockType === 'town'
                              ? '城镇风貌'
                              : '成就解锁'
                            : theme.unlockType === 'town' && theme.priceMoney
                              ? `城镇 ₽${(theme.priceMoney / 1000).toFixed(0)}k`
                              : theme.unlockConditionZh}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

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
