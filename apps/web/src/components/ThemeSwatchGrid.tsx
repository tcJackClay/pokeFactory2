import { useState } from 'react';
import {
  getUnlockedThemeIds,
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
  columns?: 2 | 3;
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
              className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition active:scale-[0.98] ${
                active
                  ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/8 ring-1 ring-[color:var(--skin-accent)]/30'
                  : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
              } ${owned ? '' : 'opacity-70'}`}
            >
              {/* Minimalist 2-Zone Editorial Material Swatch */}
              <div
                className="relative h-7 w-full overflow-hidden border-b border-black/5 dark:border-white/5"
                style={{ backgroundColor: surfaceBg }}
              >
                {/* Clean diagonal accent corner */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-[38%]"
                  style={{
                    background: `linear-gradient(135deg, transparent 22%, ${theme.preview.primary} 22.5%)`,
                    opacity: owned ? 0.92 : 0.55,
                  }}
                />
                {/* Quiet status mark on the clean surface side */}
                {active && (
                  <span
                    className="absolute left-1.5 top-1/2 flex h-3.5 w-3.5 -translate-y-1/2 items-center justify-center rounded-full"
                    style={{ backgroundColor: theme.preview.primary }}
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3] text-white" />
                  </span>
                )}
                {!owned && (
                  <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[var(--wf-ink-muted)]">
                    <Lock className="h-3 w-3" />
                  </span>
                )}
              </div>

              {/* Clean Typographic Footer */}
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
                        : '成就主题'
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
