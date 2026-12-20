import { useState } from 'react';
import {
  getUnlockedThemeIds,
  resolveActiveThemeId,
  UI_THEMES_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, TownStyleId, UiThemeDefinition, UiThemeId } from '@rogue/shared';
import { Check, Lock, Sparkles } from 'lucide-react';

interface ThemeSwatchGridProps {
  profile: PlayerProfile | null | undefined;
  isDark?: boolean;
  onSelectTheme: (themeId: UiThemeId) => Promise<string | null>;
  onGoTownStyle?: (styleId: TownStyleId) => void;
  columns?: 2 | 3;
}

function MiniPatternOverlay({ kind, primary, secondary }: { kind: UiThemeDefinition['preview']['patternKind']; primary: string; secondary: string }) {
  switch (kind) {
    case 'brick':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-25" aria-hidden="true">
          <path d="M0 14H60M20 0V14M46 0V14M10 14V28M36 14V28" stroke={primary} strokeWidth="1" fill="none" />
        </svg>
      );
    case 'petal':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <ellipse cx="14" cy="10" rx="4.5" ry="2.2" transform="rotate(-25 14 10)" fill={primary} />
          <ellipse cx="44" cy="19" rx="4" ry="2" transform="rotate(22 44 19)" fill={secondary} />
          <circle cx="48" cy="8" r="1.6" fill={primary} />
        </svg>
      );
    case 'hex':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-25" aria-hidden="true">
          <path d="M12 3L22 8V19L12 24L2 19V8Z M38 3L48 8V19L38 24L28 19V8Z" stroke={primary} strokeWidth="1" fill="none" />
        </svg>
      );
    case 'diamond':
    case 'ruins':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
          <path d="M16 4L26 14L16 24L6 14Z M44 4L54 14L44 24L34 14Z" stroke={secondary} strokeWidth="1.1" fill="none" />
          <circle cx="16" cy="14" r="2" fill={secondary} />
          <circle cx="44" cy="14" r="2" fill={primary} />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
          <path d="M0 16Q15 8 30 16T60 16 M0 23Q15 15 30 23T60 23" stroke={primary} strokeWidth="1.2" fill="none" />
        </svg>
      );
    case 'cloud':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
          <path d="M4 18Q18 9 32 18T60 14" stroke={primary} strokeWidth="1.4" fill="none" />
          <circle cx="32" cy="15" r="2.2" fill={secondary} />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
          <path d="M16 7A6 6 0 1 0 22 15A4.6 4.6 0 1 1 16 7Z" fill={primary} />
          <circle cx="44" cy="18" r="2.2" fill={secondary} />
        </svg>
      );
    case 'plaid':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-20" aria-hidden="true">
          <rect x="0" y="0" width="15" height="14" fill={primary} />
          <rect x="30" y="14" width="15" height="14" fill={primary} />
          <path d="M0 14H60M15 0V28M30 0V28M45 0V28" stroke={secondary} strokeWidth="0.9" />
        </svg>
      );
    case 'prism':
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
          <path d="M0 14L15 0L30 14L15 28Z M30 14L45 0L60 14L45 28Z" stroke={primary} strokeWidth="1" fill="none" />
          <path d="M15 0V28M45 0V28" stroke={secondary} strokeWidth="0.9" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 60 28" className="pointer-events-none absolute inset-0 h-full w-full opacity-25" aria-hidden="true">
          <path d="M0 14H60M20 0V28M40 0V28" stroke={primary} strokeWidth="0.9" />
          <circle cx="20" cy="14" r="1.6" fill={secondary} />
          <circle cx="40" cy="14" r="1.6" fill={primary} />
        </svg>
      );
  }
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
      setHintMsg(`${theme.nameZh}：${theme.unlockConditionZh}`);
      return;
    }
    if (theme.id === activeThemeId) return;
    setBusyId(theme.id);
    const err = await onSelectTheme(theme.id);
    setBusyId(null);
    if (err) setHintMsg(err);
  };

  return (
    <div className="space-y-2">
      <div
        className={`grid gap-2 ${columns === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}
        role="radiogroup"
        aria-label="主题皮肤"
      >
        {UI_THEMES_CATALOG.map((theme) => {
          const owned = unlockedSet.has(theme.id);
          const active = activeThemeId === theme.id;
          const surfaceBg = isDark ? theme.preview.surfaceDark : theme.preview.surfaceLight;
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={busyId !== null}
              onClick={() => void handlePick(theme)}
              title={owned ? `${theme.nameZh} · ${theme.taglineZh}` : `${theme.nameZh} · ${theme.unlockConditionZh}`}
              className={`group relative flex flex-col overflow-hidden rounded-xl border-2 text-left transition active:scale-[0.98] ${
                active
                  ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/10 shadow-xs'
                  : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
              } ${owned ? '' : 'opacity-80'}`}
            >
              {/* Mini Curated Theme Swatch Canvas */}
              <div
                className="relative h-9 w-full overflow-hidden"
                style={{ backgroundColor: surfaceBg }}
              >
                {/* Dual-tone top trim */}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{
                    background: `linear-gradient(90deg, ${theme.preview.primary}, ${theme.preview.secondary}, ${theme.preview.primary})`,
                  }}
                />
                <MiniPatternOverlay
                  kind={theme.preview.patternKind}
                  primary={theme.preview.primary}
                  secondary={theme.preview.secondary}
                />
                {/* Mini primary + secondary pills */}
                <div className="relative z-10 flex h-full items-end justify-between px-1.5 pb-1.5">
                  <span
                    className="h-2.5 w-7 rounded-full shadow-2xs"
                    style={{ backgroundColor: theme.preview.primary }}
                  />
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-white/70"
                    style={{ backgroundColor: theme.preview.secondary }}
                  />
                </div>
                {active && (
                  <span className="wf-keep-white absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white shadow-xs">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
                {!owned && (
                  <span className="wf-keep-white absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900/75 text-white">
                    {theme.unlockType === 'achievement' ? (
                      <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                    ) : (
                      <Lock className="h-2.5 w-2.5" />
                    )}
                  </span>
                )}
              </div>

              {/* Label & concise source status */}
              <div className="px-1.5 py-1.5">
                <div className="truncate text-[10.5px] font-black leading-tight text-[var(--wf-ink)]">
                  {busyId === theme.id ? '切换中…' : theme.nameZh}
                </div>
                <div className="mt-0.5 truncate text-[9px] font-bold leading-tight text-[var(--wf-ink-muted)]">
                  {active
                    ? '使用中'
                    : owned
                      ? theme.taglineZh.split(' · ')[0]
                      : theme.unlockType === 'town' && theme.priceMoney
                        ? `城镇 ₽${(theme.priceMoney / 1000).toFixed(0)}k`
                        : '成就解锁'}
                </div>
              </div>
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
