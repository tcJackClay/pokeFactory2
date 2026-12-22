import { useEffect, useMemo, useState } from 'react';
import {
  getAbilityDescZh,
  getAbilityZh,
  getMoveZh,
  getRawPatchModeSpecies,
  getSpeciesZh,
} from '@rogue/assets/client';
import {
  getDexSpeciesById,
  getDexSpeciesForms,
  type DexFormEntry,
  type DexSpeciesSummary,
} from '@rogue/battle-adapter/dex';
import type {
  DexEvolutionEdge,
  DexSpeciesMoveEntry,
  DexSpeciesMoveSource,
} from '@rogue/battle-adapter/battle';
import { getEvoItemMeta, getHeldItemZh } from '@rogue/core';
import type { UniqueLabSignalDefinition } from '@rogue/shared';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CircleDashed,
  Crown,
  Gem,
  Volume2,
  Zap,
} from 'lucide-react';
import { PatchModeIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { SkyCategoryBadge, TypeBadge } from './TypeBadge';
import { UniqueBadge } from './UniqueBadge';
import { WfEmptyState, WfModal, WfSegment } from './WfUi';
import { battleAudio } from '../utils/battleAudio';

export type EnrichedDexSpecies = DexSpeciesSummary & { zhName: string };

type DetailTab = 'stats' | 'moves' | 'evos' | 'forms';
type MoveFilter = 'all' | DexSpeciesMoveSource;

const STAT_META: Array<{ key: keyof DexSpeciesSummary['baseStats']; label: string; color: string }> = [
  { key: 'hp', label: 'HP', color: 'bg-emerald-400' },
  { key: 'atk', label: '攻击', color: 'bg-orange-400' },
  { key: 'def', label: '防御', color: 'bg-amber-400' },
  { key: 'spa', label: '特攻', color: 'bg-sky-400' },
  { key: 'spd', label: '特防', color: 'bg-indigo-400' },
  { key: 'spe', label: '速度', color: 'bg-pink-400' },
];

const movesCache = new Map<string, DexSpeciesMoveEntry[]>();
const evoTreeCache = new Map<string, DexEvolutionEdge[]>();

let battleAdapterPromise: Promise<typeof import('@rogue/battle-adapter/battle')> | null = null;
function loadBattleAdapter() {
  if (!battleAdapterPromise) {
    battleAdapterPromise = import('@rogue/battle-adapter/battle');
  }
  return battleAdapterPromise;
}

export function applyPatchModeToDexSpecies<T extends DexSpeciesSummary>(
  sp: T,
  patchMode: boolean
): T {
  if (!patchMode) return sp;
  const pm = getRawPatchModeSpecies(sp.id);
  if (!pm) return sp;
  const types = pm.t && pm.t.length > 0 ? pm.t : sp.types;
  const baseStats =
    pm.bs && pm.bs.length === 6
      ? {
          hp: pm.bs[0],
          atk: pm.bs[1],
          def: pm.bs[2],
          spa: pm.bs[3],
          spd: pm.bs[4],
          spe: pm.bs[5],
        }
      : sp.baseStats;
  const bst =
    baseStats.hp + baseStats.atk + baseStats.def + baseStats.spa + baseStats.spd + baseStats.spe;
  let abilities = sp.abilities;
  if (pm.ab && pm.ab.length > 0) {
    const nextAb: Record<string, string> = {};
    if (pm.ab[0]) nextAb['0'] = pm.ab[0];
    if (pm.ab[1] && pm.ab[1] !== pm.ab[0]) nextAb['1'] = pm.ab[1];
    if (pm.ab[2]) nextAb['H'] = pm.ab[2];
    abilities = nextAb;
  }
  return { ...sp, types, baseStats, bst, abilities };
}

function getFormDisplayLabel(entry: DexFormEntry): string {
  if (entry.category === 'base') return '基础形态';
  const rawZh = getSpeciesZh(entry.species.id, entry.species.name);
  const baseZh = entry.species.baseSpecies
    ? getSpeciesZh(
        entry.species.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, ''),
        entry.species.baseSpecies
      )
    : '';
  if (rawZh && rawZh !== baseZh && rawZh !== entry.species.name) {
    return rawZh;
  }
  const forme = entry.species.forme ?? '';
  if (/^mega-x$/i.test(forme)) return '超级进化 X';
  if (/^mega-y$/i.test(forme)) return '超级进化 Y';
  if (/^mega-z$/i.test(forme)) return '超级进化 Z';
  if (/^mega$/i.test(forme)) return '超级进化';
  if (/^gmax$/i.test(forme)) return '超极巨化';
  if (/^primal$/i.test(forme)) return '原始回归';
  if (/^ultra$/i.test(forme)) return '究极爆发';
  if (/^alola$/i.test(forme)) return '阿罗拉形态';
  if (/^galar$/i.test(forme)) return '伽勒尔形态';
  if (/^hisui$/i.test(forme)) return '洗翠形态';
  if (/^paldea$/i.test(forme)) return '帕底亚形态';
  return forme || entry.categoryLabelZh;
}

function getFormTriggerLabel(entry: DexFormEntry): { itemKey?: string; text: string } | null {
  if (entry.requiredItem) {
    const itemKey = entry.requiredItem.toLowerCase().replace(/[^a-z0-9]/g, '');
    return { itemKey, text: getHeldItemZh(entry.requiredItem) };
  }
  if (entry.requiredMove) {
    const mvId = entry.requiredMove.toLowerCase().replace(/[^a-z0-9]/g, '');
    return { text: `招式 · ${getMoveZh(mvId, entry.requiredMove)}` };
  }
  if (entry.requiredAbility) {
    return { text: `特性 · ${getAbilityZh(entry.requiredAbility, entry.requiredAbility)}` };
  }
  return null;
}

export interface PokedexDetailModalProps {
  species: EnrichedDexSpecies;
  exotic?: UniqueLabSignalDefinition | null;
  patchMode?: boolean;
  initialShiny: boolean;
  isLogged: boolean;
  isShinyLogged: boolean;
  isMastered: boolean;
  onClose: () => void;
  onSelectSpecies: (next: EnrichedDexSpecies) => void;
}

export function PokedexDetailModal({
  species,
  exotic,
  patchMode = false,
  initialShiny,
  isLogged,
  isShinyLogged,
  isMastered,
  onClose,
  onSelectSpecies,
}: PokedexDetailModalProps) {
  const [detailTab, setDetailTab] = useState<DetailTab>('stats');
  const [activeSpecies, setActiveSpecies] = useState<EnrichedDexSpecies>(species);
  const [viewPatchMode, setViewPatchMode] = useState<boolean>(patchMode);
  const [detailShiny, setDetailShiny] = useState(initialShiny);
  const [activeAbilityKey, setActiveAbilityKey] = useState<string>('0');
  const [moveFilter, setMoveFilter] = useState<MoveFilter>('all');
  const [expandedMoveId, setExpandedMoveId] = useState<string | null>(null);
  const initCacheKey = `${species.id}:${patchMode ? 1 : 0}`;
  const [moves, setMoves] = useState<DexSpeciesMoveEntry[] | null>(() => movesCache.get(initCacheKey) ?? null);
  const [loadingMoves, setLoadingMoves] = useState(false);
  const [evoEdges, setEvoEdges] = useState<DexEvolutionEdge[] | null>(() => evoTreeCache.get(initCacheKey) ?? null);
  const [loadingEvos, setLoadingEvos] = useState(false);

  // Sync local patch preview toggle when global patchMode changes
  useEffect(() => {
    setViewPatchMode(patchMode);
  }, [patchMode]);

  // Reset when jumping to a different species (also refresh when species data updates)
  useEffect(() => {
    setActiveSpecies(species);
    setDetailShiny(initialShiny);
    setExpandedMoveId(null);
    setMoveFilter('all');
  }, [species, exotic?.id, initialShiny]);

  const displayedSpecies = useMemo<EnrichedDexSpecies>(() => {
    const raw = getDexSpeciesById(activeSpecies.id);
    if (!raw) return activeSpecies;
    return applyPatchModeToDexSpecies({ ...raw, zhName: activeSpecies.zhName }, viewPatchMode);
  }, [activeSpecies, viewPatchMode]);

  const hasPatchRevision = Boolean(getRawPatchModeSpecies(displayedSpecies.id));

  const forms = useMemo(
    () =>
      getDexSpeciesForms(species.id).map((entry) => ({
        ...entry,
        species: applyPatchModeToDexSpecies(entry.species, viewPatchMode),
      })),
    [species.id, viewPatchMode]
  );
  const activeFormEntry = useMemo(
    () => forms.find((f) => f.species.id === displayedSpecies.id) ?? forms[0] ?? null,
    [forms, displayedSpecies.id]
  );
  const isAltFormPreview = Boolean(displayedSpecies.id !== species.id);

  // Sync active ability selection when displayedSpecies / exotic changes
  useEffect(() => {
    if (exotic && !isAltFormPreview) {
      setActiveAbilityKey('EXOTIC');
      return;
    }
    const keys = Object.keys(displayedSpecies.abilities).filter((k) => Boolean(displayedSpecies.abilities[k]));
    setActiveAbilityKey(keys[0] ?? '0');
  }, [displayedSpecies.id, displayedSpecies.abilities, exotic, isAltFormPreview]);

  // Lazy-load Moves when visiting Moves tab (keyed by species + patchMode)
  useEffect(() => {
    if (detailTab !== 'moves') return;
    const cacheKey = `${displayedSpecies.id}:${viewPatchMode ? 1 : 0}`;
    const cached = movesCache.get(cacheKey);
    if (cached) {
      setMoves(cached);
      setLoadingMoves(false);
      return;
    }
    let alive = true;
    setMoves(null);
    setLoadingMoves(true);
    loadBattleAdapter()
      .then((mod) => {
        if (!alive) return;
        const list = mod.getDexSpeciesMoves(displayedSpecies.id, viewPatchMode);
        movesCache.set(cacheKey, list);
        setMoves(list);
      })
      .catch(() => {
        if (alive) setMoves([]);
      })
      .finally(() => {
        if (alive) setLoadingMoves(false);
      });
    return () => {
      alive = false;
    };
  }, [detailTab, displayedSpecies.id, viewPatchMode]);

  // Lazy-load Evolution tree when visiting Evos tab (keyed by species + patchMode)
  useEffect(() => {
    if (detailTab !== 'evos') return;
    const cacheKey = `${displayedSpecies.id}:${viewPatchMode ? 1 : 0}`;
    const cached = evoTreeCache.get(cacheKey);
    if (cached) {
      setEvoEdges(cached);
      setLoadingEvos(false);
      return;
    }
    let alive = true;
    setEvoEdges(null);
    setLoadingEvos(true);
    loadBattleAdapter()
      .then((mod) => {
        if (!alive) return;
        const list = mod.getDexSpeciesEvolutionTree(displayedSpecies.id, viewPatchMode);
        evoTreeCache.set(cacheKey, list);
        setEvoEdges(list);
      })
      .catch(() => {
        if (alive) setEvoEdges([]);
      })
      .finally(() => {
        if (alive) setLoadingEvos(false);
      });
    return () => {
      alive = false;
    };
  }, [detailTab, displayedSpecies.id, viewPatchMode]);

  const abilityEntries = useMemo(() => {
    if (exotic && !isAltFormPreview) {
      return [
        {
          slot: 'EXOTIC',
          name: exotic.ability,
          isHidden: false,
          zhName: exotic.abilityZh || getAbilityZh(exotic.ability, exotic.ability),
          descZh: getAbilityDescZh(exotic.ability) || '',
        },
      ];
    }
    const seen = new Set<string>();
    return Object.entries(displayedSpecies.abilities)
      .filter(([, name]) => {
        if (!name || seen.has(name)) return false;
        seen.add(name);
        return true;
      })
      .map(([slot, name]) => ({
        slot,
        name,
        isHidden: slot === 'H',
        zhName: getAbilityZh(name, name),
        descZh: getAbilityDescZh(name) || '',
      }));
  }, [displayedSpecies.abilities, exotic, isAltFormPreview]);

  const activeAbility =
    abilityEntries.find((a) => a.slot === activeAbilityKey) ?? abilityEntries[0];

  const exoticMoves = useMemo(
    () => (exotic ? [exotic.signatureMoveId, ...(exotic.extraMoveIds ?? [])].slice(0, 4) : []),
    [exotic]
  );

  const statVals = useMemo(
    () => STAT_META.map((s) => displayedSpecies.baseStats[s.key]),
    [displayedSpecies.baseStats]
  );
  const maxStatVal = Math.max(...statVals);
  const minStatVal = Math.min(...statVals);

  const moveCounts = useMemo(() => {
    const counts = { all: 0, level: 0, tm: 0, egg: 0, tutor: 0 };
    if (!moves) return counts;
    counts.all = moves.length;
    for (const m of moves) counts[m.source] += 1;
    return counts;
  }, [moves]);

  const visibleMoves = useMemo(() => {
    if (!moves) return [];
    if (moveFilter === 'all') return moves;
    return moves.filter((m) => m.source === moveFilter);
  }, [moves, moveFilter]);

  const handleJumpToSpecies = (targetId: string) => {
    const rawSp = getDexSpeciesById(targetId);
    if (!rawSp) return;
    const sp = applyPatchModeToDexSpecies(rawSp, viewPatchMode);
    battleAudio.playCry(sp.id);
    if (sp.id === displayedSpecies.id) return;
    // If target is an alt form of current species, switch active form directly; else navigate base species
    const matchingForm = forms.find((f) => f.species.id === sp.id);
    if (matchingForm) {
      setActiveSpecies({ ...matchingForm.species, zhName: getSpeciesZh(sp.id, sp.name) });
      return;
    }
    onSelectSpecies({ ...sp, zhName: getSpeciesZh(sp.id, sp.name) });
  };

  return (
    <WfModal
      variant="sheet"
      onClose={onClose}
      panelClassName="h-[min(88dvh,640px)] max-h-[90dvh] p-3.5 pb-[max(0.875rem,var(--sab))]"
      title={
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-pixel-num shrink-0 text-xs font-bold text-[var(--wf-ink-muted)]">
            #{String(displayedSpecies.num).padStart(3, '0')}
          </span>
          <span className="truncate text-base font-black text-[var(--wf-ink)]">
            {isAltFormPreview ? displayedSpecies.zhName : species.zhName}
          </span>
          {exotic && !isAltFormPreview && <UniqueBadge rarity="EXOTIC" iconOnly compact />}
          {isLogged ? (
            <span
              className="inline-flex shrink-0 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]"
              title="已登录图鉴"
              aria-label="已登录图鉴"
            >
              <CheckCircle2 className="h-4 w-4" />
            </span>
          ) : (
            <span
              className="inline-flex shrink-0 text-[var(--wf-ink-muted)] opacity-60"
              title="未登录图鉴"
              aria-label="未登录图鉴"
            >
              <CircleDashed className="h-4 w-4" />
            </span>
          )}
          {isShinyLogged && (
            <span className="inline-flex shrink-0" title="已收录闪光" aria-label="已收录闪光">
              <ShinyIcon className="h-3.5 w-3.5" pulse />
            </span>
          )}
          {isMastered && (
            <span className="inline-flex shrink-0 text-[#0ea5e9] dark:text-sky-400" title="名人堂精通" aria-label="名人堂精通">
              <Crown className="h-3.5 w-3.5" />
            </span>
          )}
          {hasPatchRevision && (
            <button
              type="button"
              onClick={() => setViewPatchMode((v) => !v)}
              title={viewPatchMode ? '当前：补丁模式（点击切换原版对照）' : '当前：原版数值（点击切换补丁对照）'}
              aria-label={viewPatchMode ? '补丁模式数值（点击切换原版）' : '原版数值（点击切换补丁）'}
              aria-pressed={viewPatchMode}
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                viewPatchMode
                  ? 'bg-[#7c3aed]/16 ring-1 ring-[#7c3aed]/40'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] ring-1 ring-[var(--wf-border-card)]'
              }`}
            >
              <PatchModeIcon
                variant={viewPatchMode ? 'badge' : 'glyph'}
                className={viewPatchMode ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5 opacity-55'}
              />
            </button>
          )}
        </div>
      }
      headerRight={
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDetailShiny((v) => !v)}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition active:scale-95 ${
              detailShiny
                ? 'border-amber-400/80 bg-amber-950/90 text-amber-300 shadow-xs'
                : 'wf-btn wf-btn-slate border-transparent p-0'
            }`}
            aria-label="切换闪光预览"
            aria-pressed={detailShiny}
            title="切换闪光预览"
          >
            <ShinyIcon className="h-4 w-4" pulse={detailShiny} />
          </button>
          <button
            type="button"
            onClick={() => battleAudio.playCry(displayedSpecies.id)}
            className="wf-btn wf-btn-cyan h-8 w-8 !rounded-lg p-0"
            aria-label="播放叫声"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
        {/* Compact Persistent Header: Bare Sprite + Types + Active Form Chip + BST */}
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setDetailShiny((v) => !v);
              battleAudio.playCry(displayedSpecies.id);
            }}
            className="shrink-0 transition active:scale-95"
            title="点击切换闪光并播放叫声"
          >
            <PokemonSprite
              speciesId={displayedSpecies.id}
              dexNum={displayedSpecies.num}
              shiny={detailShiny}
              variant="sky-gen9"
              alt={displayedSpecies.zhName}
              className="h-14 w-14 object-contain"
            />
          </button>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {displayedSpecies.types.map((t) => (
                  <TypeBadge key={t} type={t} size="xs" />
                ))}
              </div>
              <span
                className="font-pixel-num inline-flex shrink-0 items-center gap-1 text-xs font-black text-[#c2410c] dark:text-[#fbbf24]"
                title="种族值总和"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                {displayedSpecies.bst}
              </span>
            </div>
            {isAltFormPreview && activeFormEntry && (() => {
              const displayLabel = getFormDisplayLabel(activeFormEntry);
              const showCatPrefix =
                displayLabel !== activeFormEntry.categoryLabelZh &&
                !(activeFormEntry.category === 'mega' && displayLabel.startsWith('超级'));
              return (
              <div className="flex items-center justify-between gap-1.5 text-[10px]">
                <span className="truncate rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                  {showCatPrefix ? `${activeFormEntry.categoryLabelZh} · ${displayLabel}` : displayLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSpecies(species)}
                  className="min-h-7 shrink-0 rounded-md bg-sky-500/12 px-2 py-0.5 text-[10.5px] font-black text-[#0369a1] transition active:scale-95 dark:text-sky-300"
                >
                  回基础
                </button>
              </div>
              );
            })()}
          </div>
        </div>

        {/* 4-Tab Bar Aligned with Authentic GBA Rogue Pokédex */}
        <div className="shrink-0">
          <WfSegment
            size="sm"
            value={detailTab}
            onChange={(next) => {
              setDetailTab(next);
              setExpandedMoveId(null);
            }}
            options={[
              { id: 'stats', label: '资料', activeTone: 'cyan' },
              { id: 'moves', label: '招式', activeTone: 'cyan' },
              { id: 'evos', label: '进化', activeTone: 'emerald' },
              {
                id: 'forms',
                label: '形态',
                badge: forms.length > 1 ? forms.length : undefined,
                activeTone: 'gold',
              },
            ]}
          />
        </div>

        {/* Scrollable Tab Content */}
        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
          {/* ── TAB 1: STATS & ABILITIES ── */}
          {detailTab === 'stats' && (
            <div className="flex flex-col gap-2.5">
              {/* Clickable Ability Pills */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {abilityEntries.map((ab) => {
                    const isActive = activeAbility?.slot === ab.slot;
                    return (
                      <button
                        key={ab.slot}
                        type="button"
                        onClick={() => setActiveAbilityKey(ab.slot)}
                        title={ab.isHidden ? `${ab.zhName} · 隐藏特性` : ab.zhName}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-black transition ${
                          isActive
                            ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                            : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        {ab.isHidden && (
                          <Gem
                            className={`h-3 w-3 shrink-0 ${isActive ? 'text-[#fef08a]' : 'text-[#7c3aed] dark:text-purple-300'}`}
                            aria-label="隐藏特性"
                          />
                        )}
                        {ab.zhName}
                      </button>
                    );
                  })}
                </div>
                {activeAbility?.descZh && (
                  <p className="text-[11px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                    {activeAbility.descZh}
                  </p>
                )}
              </div>

              {/* Optional Exotic Signature Moves Strip */}
              {exoticMoves.length > 0 && !isAltFormPreview && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--wf-border-card)] pt-2.5">
                  <span className="text-[10.5px] font-black text-[var(--wf-ink-muted)]">专属招式</span>
                  {exoticMoves.map((mvId) => (
                    <span
                      key={mvId}
                      className="rounded-md bg-[#8b5cf6]/14 px-2 py-0.5 text-[10.5px] font-black text-[#6d28d9] dark:text-[#c4b5fd]"
                    >
                      {getMoveZh(mvId, mvId)}
                    </span>
                  ))}
                </div>
              )}

              {/* 6-Stat Bars with Authentic GBA Best/Worst Highlight (+ Patch Mode Delta) */}
              {(() => {
                const origSp = viewPatchMode ? getDexSpeciesById(displayedSpecies.id) : null;
                return (
              <div className="flex flex-col gap-1.5 border-t border-[var(--wf-border-card)] pt-2.5">
                {STAT_META.map((st) => {
                  const val = displayedSpecies.baseStats[st.key];
                  const delta = origSp ? val - origSp.baseStats[st.key] : 0;
                  const pct = Math.min(100, Math.round((val / 200) * 100));
                  const isBest = val === maxStatVal && maxStatVal !== minStatVal;
                  const isWorst = val === minStatVal && maxStatVal !== minStatVal;
                  return (
                    <div key={st.key} className="flex items-center gap-2">
                      <span className="w-7 shrink-0 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                        {st.label}
                      </span>
                      <span
                        className={`font-pixel-num w-8 shrink-0 text-right text-[11px] font-black ${
                          isBest
                            ? 'text-[color:var(--skin-accent-strong)] dark:text-[color:var(--skin-accent-light)]'
                            : isWorst
                              ? 'text-[#be123c] dark:text-[#fda4af]'
                              : 'text-[var(--wf-ink)]'
                        }`}
                      >
                        {val}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                        <div className={`h-full rounded-full ${st.color}`} style={{ width: `${pct}%` }} />
                      </div>
                      {viewPatchMode && delta !== 0 && (
                        <span
                          className={`font-pixel-num w-8 shrink-0 text-right text-[10px] font-black ${
                            delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
                );
              })()}
            </div>
          )}

          {/* ── TAB 2: MOVES (Level / TM / Egg / Tutor) ── */}
          {detailTab === 'moves' && (
            <div className="flex flex-col gap-2">
              {loadingMoves && !moves ? (
                <WfEmptyState size="sm">加载招式表中…</WfEmptyState>
              ) : !moves || moves.length === 0 ? (
                <WfEmptyState size="sm">暂无招式数据</WfEmptyState>
              ) : (
                <>
                  <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
                    {(
                      [
                        { id: 'all', label: `全部 ${moveCounts.all}`, count: moveCounts.all },
                        { id: 'level', label: `升级 ${moveCounts.level}`, count: moveCounts.level },
                        { id: 'tm', label: `TM ${moveCounts.tm}`, count: moveCounts.tm },
                        { id: 'egg', label: `蛋招 ${moveCounts.egg}`, count: moveCounts.egg },
                        { id: 'tutor', label: `教学 ${moveCounts.tutor}`, count: moveCounts.tutor },
                      ] as Array<{ id: MoveFilter; label: string; count: number }>
                    )
                      .filter((f) => f.id === 'all' || f.count > 0)
                      .map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setMoveFilter(f.id)}
                          className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-black transition ${
                            moveFilter === f.id
                              ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                              : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                  </div>

                  <div className="divide-y divide-[var(--wf-border-card)]">
                    {visibleMoves.map((mv) => {
                      const isExpanded = expandedMoveId === mv.id;
                      const srcBadge =
                        mv.source === 'level'
                          ? `Lv.${mv.level ?? 1}`
                          : mv.source === 'tm'
                            ? 'TM'
                            : mv.source === 'egg'
                              ? '蛋招'
                              : '教学';
                      return (
                        <button
                          key={mv.id}
                          type="button"
                          onClick={() => setExpandedMoveId(isExpanded ? null : mv.id)}
                          className="flex w-full flex-col gap-1 py-1.5 text-left transition hover:bg-[var(--wf-seg-bg)]/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className={`font-pixel-num w-9 shrink-0 rounded py-0.5 text-center text-[9.5px] font-black ${
                                  mv.source === 'level'
                                    ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)]'
                                    : mv.source === 'tm'
                                      ? 'bg-[#0284c7]/15 text-[#0369a1] dark:text-sky-300'
                                      : mv.source === 'egg'
                                        ? 'bg-amber-500/18 text-[#b45309] dark:text-[#fbbf24]'
                                        : 'bg-[#8b5cf6]/15 text-[#6d28d9] dark:text-[#c4b5fd]'
                                }`}
                              >
                                {srcBadge}
                              </span>
                              <TypeBadge type={mv.type} size="xs" iconOnly />
                              <SkyCategoryBadge category={mv.category} size="xs" />
                              <span className="truncate text-[11.5px] font-black text-[var(--wf-ink)]">
                                {getMoveZh(mv.id, mv.name)}
                              </span>
                              {mv.priority > 0 && (
                                <span className="shrink-0 rounded bg-amber-500/18 px-1 text-[9px] font-black text-[#b45309] dark:text-[#fbbf24]">
                                  先制+{mv.priority}
                                </span>
                              )}
                            </div>
                            <div className="font-pixel-num flex shrink-0 items-center gap-2 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              <span className="inline-flex w-9 items-center justify-end gap-0.5 text-[var(--wf-ink)]">
                                {mv.basePower > 0 ? (
                                  <>
                                    <Zap className="h-2.5 w-2.5 text-[#f59e0b] dark:text-amber-400" />
                                    {mv.basePower}
                                  </>
                                ) : (
                                  '—'
                                )}
                              </span>
                              <span className="w-8 text-right">PP{mv.pp}</span>
                            </div>
                          </div>
                          {isExpanded && mv.shortDesc && (
                            <p className="pl-10.5 pr-1 text-[10.5px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                              {mv.shortDesc}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── TAB 3: EVOLUTIONS (Authentic Rogue Conditions) ── */}
          {detailTab === 'evos' && (
            <div className="flex flex-col gap-1.5">
              {loadingEvos && !evoEdges ? (
                <WfEmptyState size="sm">加载进化链中…</WfEmptyState>
              ) : !evoEdges || evoEdges.length === 0 ? (
                <WfEmptyState size="sm">无进化分支</WfEmptyState>
              ) : (
                <div className="divide-y divide-[var(--wf-border-card)]">
                  {evoEdges.map((edge) => {
                    const fromSp = getDexSpeciesById(edge.fromId);
                    const toSp = getDexSpeciesById(edge.toId);
                    if (!fromSp || !toSp) return null;
                    const fromZh = getSpeciesZh(fromSp.id, fromSp.name);
                    const toZh = getSpeciesZh(toSp.id, toSp.name);
                    const isFromCur = fromSp.id === activeSpecies.id;
                    const isToCur = toSp.id === activeSpecies.id;
                    const itemMeta = edge.itemId ? getEvoItemMeta(edge.itemId) : null;
                    const condLabel = edge.noteZh
                      ? edge.noteZh
                      : edge.kind === 'item' && edge.itemId
                        ? itemMeta?.nameZh ?? getHeldItemZh(edge.itemId)
                        : edge.kind === 'move' && edge.reqMoveId
                          ? `Lv.${edge.earlyMoveLevel ?? 20}+${getMoveZh(edge.reqMoveId, edge.reqMoveId)} / Lv.${edge.reqLevel ?? 38}`
                          : `Lv.${edge.reqLevel ?? 20}`;
                    return (
                      <div
                        key={`${edge.fromId}->${edge.toId}`}
                        className="flex items-center justify-between gap-1.5 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => handleJumpToSpecies(fromSp.id)}
                          className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1.5 py-1 text-left transition active:scale-95 ${
                            isFromCur
                              ? 'bg-[color:var(--skin-accent)]/14 ring-1 ring-[color:var(--skin-accent)]'
                              : 'hover:bg-[var(--wf-seg-bg)]/60'
                          }`}
                        >
                          <PokemonSprite
                            speciesId={fromSp.id}
                            dexNum={fromSp.num}
                            shiny={detailShiny}
                            variant="gen5"
                            className="h-9 w-9 shrink-0"
                          />
                          <span className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                            {fromZh}
                          </span>
                        </button>

                        <div className="flex shrink-0 flex-col items-center gap-0.5 px-1 text-center">
                          <ArrowRight className="h-3.5 w-3.5 text-[var(--wf-ink-muted)]" />
                          <span
                            title={condLabel}
                            className="inline-flex max-w-[92px] items-center justify-center gap-0.5 rounded-md bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9.5px] font-black leading-tight text-[var(--wf-ink)]"
                          >
                            {edge.itemId && (
                              <ItemSprite itemKey={edge.itemId} className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="whitespace-normal break-words text-center">{condLabel}</span>
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleJumpToSpecies(toSp.id)}
                          className={`flex min-w-0 flex-1 items-center justify-end gap-1.5 rounded-lg px-1.5 py-1 text-right transition active:scale-95 ${
                            isToCur
                              ? 'bg-[color:var(--skin-accent)]/14 ring-1 ring-[color:var(--skin-accent)]'
                              : 'hover:bg-[var(--wf-seg-bg)]/60'
                          }`}
                        >
                          <span className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                            {toZh}
                          </span>
                          <PokemonSprite
                            speciesId={toSp.id}
                            dexNum={toSp.num}
                            shiny={detailShiny}
                            variant="gen5"
                            className="h-9 w-9 shrink-0"
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 4: FORMS (Regional / Mega / Primal / Gmax / Tera / Alt) ── */}
          {detailTab === 'forms' && (
            <div className="flex flex-col gap-2">
              {forms.length <= 1 ? (
                <WfEmptyState size="sm">无其他形态</WfEmptyState>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {forms.map((entry) => {
                    const isSelected = entry.species.id === activeSpecies.id;
                    const trigger = getFormTriggerLabel(entry);
                    return (
                      <button
                        key={entry.species.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          battleAudio.playCry(entry.species.id);
                          setActiveSpecies({
                            ...entry.species,
                            zhName: getSpeciesZh(entry.species.id, entry.species.name),
                          });
                        }}
                        className={`flex flex-col gap-1 rounded-xl p-2 text-left transition active:scale-[0.98] ${
                          isSelected
                            ? 'bg-[color:var(--skin-accent)]/14 ring-2 ring-[color:var(--skin-accent)]'
                            : 'bg-[var(--wf-seg-bg)] hover:bg-[var(--wf-seg-bg)]/80'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <PokemonSprite
                            speciesId={entry.species.id}
                            dexNum={entry.species.num}
                            shiny={detailShiny}
                            variant="sky-gen9"
                            className="h-11 w-11 shrink-0 object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                              {getFormDisplayLabel(entry)}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1">
                              {entry.species.types.map((t) => (
                                <TypeBadge key={t} type={t} size="xs" iconOnly />
                              ))}
                              <span className="font-pixel-num ml-auto text-[10px] font-black text-[#c2410c] dark:text-[#fbbf24]">
                                {entry.species.bst}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[9.5px] font-bold">
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 font-black ${
                              entry.category === 'mega' || entry.category === 'primal'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : entry.category === 'gmax' || entry.category === 'tera'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : entry.category === 'regional'
                                    ? 'bg-sky-500/15 text-[#0369a1] dark:text-sky-300'
                                    : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
                            }`}
                          >
                            {entry.categoryLabelZh}
                          </span>
                          {trigger && (
                            <span className="inline-flex min-w-0 items-center gap-0.5 truncate text-[var(--wf-ink-muted)]">
                              {trigger.itemKey && (
                                <ItemSprite itemKey={trigger.itemKey} className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span className="truncate">{trigger.text}</span>
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </WfModal>
  );
}
