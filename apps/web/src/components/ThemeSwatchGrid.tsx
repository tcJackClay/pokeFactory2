import { useState } from 'react';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import {
  getUnlockedThemeIds,
  resolveActiveThemeId,
  UI_THEMES_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, TownStyleId, UiThemeDefinition, UiThemeGroup, UiThemeId } from '@rogue/shared';
import { Check, Lock } from 'lucide-react';
import { PokemonSprite } from './PokemonSprite';
import { TrainerAvatar } from './TrainerAvatar';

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

function SwatchPatternGlyph({
  kind,
  primary,
  secondary,
}: {
  kind: UiThemeDefinition['preview']['patternKind'];
  primary: string;
  secondary: string;
}) {
  return (
    <svg
      viewBox="0 0 48 36"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-3 h-full w-11 opacity-25"
    >
      {kind === 'rayquaza' && (
        <>
          <path d="M2 18H11M25 18H31M43 18H48" stroke={secondary} strokeWidth="1.5" />
          <circle cx="18" cy="18" r="6" stroke={primary} strokeWidth="1.4" />
          <circle cx="18" cy="18" r="2.6" stroke={secondary} strokeWidth="1.2" />
          <rect x="31" y="14" width="12" height="8" rx="4" stroke={primary} strokeWidth="1.3" />
        </>
      )}
      {kind === 'alpha' && (
        <>
          <path d="M25 9C16 9 10 13 10 18C10 23 16 27 25 27C30 27 33 22 36 14M36 22C33 14 30 9 25 9" stroke={primary} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M2 31Q14 27 26 31T48 31" stroke={secondary} strokeWidth="1.2" />
        </>
      )}
      {kind === 'omega' && (
        <>
          <path d="M9 26H15V22A8 8 0 1 1 29 22V26H35" stroke={primary} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 9L11 13L8 20" stroke={secondary} strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}
      {kind === 'gracidea' && (
        <g transform="translate(20 18)" stroke={primary} strokeWidth="1.2">
          <ellipse rx="2.2" ry="5.4" transform="translate(0 -5.6)" />
          <ellipse rx="2.2" ry="5.4" transform="rotate(60) translate(0 -5.6)" />
          <ellipse rx="2.2" ry="5.4" transform="rotate(120) translate(0 -5.6)" />
          <ellipse rx="2.2" ry="5.4" transform="rotate(180) translate(0 -5.6)" />
          <ellipse rx="2.2" ry="5.4" transform="rotate(240) translate(0 -5.6)" />
          <ellipse rx="2.2" ry="5.4" transform="rotate(300) translate(0 -5.6)" />
          <circle r="1.8" stroke={secondary} />
        </g>
      )}
      {kind === 'lunala' && (
        <>
          <path d="M18 8A9 9 0 1 0 28 24A7.2 7.2 0 1 1 18 8Z" stroke={primary} strokeWidth="1.4" />
          <path d="M36 12L37.5 16L41.5 17.5L37.5 19L36 23L34.5 19L30.5 17.5L34.5 16Z" stroke={secondary} strokeWidth="1.1" />
        </>
      )}
      {kind === 'tera' && (
        <>
          <path d="M22 5L34 11.5V24.5L22 31L10 24.5V11.5Z" stroke={primary} strokeWidth="1.3" />
          <path d="M22 11L27 18L22 25L17 18Z" stroke={secondary} strokeWidth="1.2" />
        </>
      )}
      {kind === 'pokenav' && (
        <>
          <path d="M2 18H46M22 2V34" stroke={primary} strokeWidth="1" />
          <circle cx="22" cy="18" r="5" stroke={primary} strokeWidth="1.3" />
          <circle cx="22" cy="18" r="1.5" fill={secondary} />
        </>
      )}
      {kind === 'metagross' && (
        <>
          <path d="M22 5L35 12V24L22 31L9 24V12Z" stroke={primary} strokeWidth="1.2" />
          <path d="M14 11L30 25M30 11L14 25" stroke={secondary} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {kind === 'cynthia' && (
        <>
          <path d="M22 7C27 14 28 20 22 25.5C16 20 17 14 22 7Z" stroke={primary} strokeWidth="1.4" />
          <circle cx="22" cy="19.5" r="2.2" stroke={primary} strokeWidth="1.1" />
          <path d="M8 25L11 22L14 25L11 28Z" stroke={secondary} strokeWidth="1.1" />
        </>
      )}
      {kind === 'redcap' && (
        <>
          <path d="M9 22A13 13 0 0 1 35 22Z" stroke={primary} strokeWidth="1.5" />
          <circle cx="22" cy="22" r="3.2" stroke={secondary} strokeWidth="1.3" />
          <path d="M6 22H18.8M25.2 22H38" stroke={primary} strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
      {kind === 'ncube' && (
        <>
          <path d="M22 5L35 12.5V26.5L22 33.5L9 26.5V12.5Z M22 19.5V33.5 M22 19.5L35 12.5 M22 19.5L9 12.5" stroke={secondary} strokeWidth="1.2" />
          <path d="M15.5 8.8L28.5 16.2M28.5 8.8L15.5 16.2" stroke={primary} strokeWidth="1" />
        </>
      )}
      {kind === 'marnie' && (
        <>
          <path d="M14 11L19 16L14 21L9 16Z" stroke={primary} strokeWidth="1.3" />
          <path d="M32 7L26 17H32L27 28" stroke={secondary} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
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
                const dexNum =
                  theme.iconKind === 'pokemon'
                    ? getDexSpeciesById(theme.iconId)?.num || undefined
                    : undefined;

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
                    {/* Editorial Swatch Band: Surface + Etched Motif + Accent Corner + Mini Sprite */}
                    <div
                      className="relative h-10 w-full overflow-hidden border-b border-black/5 dark:border-white/5"
                      style={{ backgroundColor: surfaceBg }}
                    >
                      <SwatchPatternGlyph
                        kind={theme.preview.patternKind}
                        primary={theme.preview.primary}
                        secondary={theme.preview.secondary}
                      />

                      {/* Clean diagonal accent corner */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-[44%]"
                        style={{
                          background: `linear-gradient(128deg, transparent 20%, ${theme.preview.primary} 20.5%)`,
                          opacity: owned ? 0.92 : 0.55,
                        }}
                      />

                      {/* Subtle pixel sprite anchor inside accent corner */}
                      <span className="pointer-events-none absolute bottom-0 right-1 z-10 flex h-9 w-9 items-end justify-center">
                        {theme.iconKind === 'pokemon' ? (
                          <PokemonSprite
                            speciesId={theme.iconId}
                            dexNum={dexNum}
                            variant="gen5"
                            className={`h-8 w-8 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] ${
                              owned ? '' : 'grayscale opacity-75'
                            }`}
                          />
                        ) : (
                          <TrainerAvatar
                            sprite={theme.iconId}
                            alt={theme.nameZh}
                            variant="trainer"
                            className={`h-8 w-8 !border-0 !bg-transparent !shadow-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] ${
                              owned ? '' : 'grayscale opacity-75'
                            }`}
                          />
                        )}
                      </span>

                      {/* Quiet status mark on the clean surface side */}
                      {active && (
                        <span
                          className="absolute left-1.5 top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full"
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
