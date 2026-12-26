import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  getDexSpeciesById,
  getDexSpeciesList,
  isLegendaryOrMythicalSpecies,
} from '@rogue/battle-adapter/dex';
import { getMoveZh, getSpeciesZh } from '@rogue/assets/client';
import { ExoticTraitTag } from '../components/UniqueBadge';
import {
  getExoticDexCollection,
  getMasteryAchievementsForSpecies,
  getVisibleExoticDexCatalog,
  type ExoticDexCatalogEntry,
} from '@rogue/core';
import type { PlayerProfile } from '@rogue/shared';
import { Crown, Sparkles } from 'lucide-react';
import { PatchModeIcon } from '../components/BattleIcons';
import {
  applyPatchModeToDexSpecies,
  PokedexDetailModal,
  type EnrichedDexSpecies,
} from '../components/PokedexDetailModal';
import {
  PokemonActiveFilterChips,
  PokemonFilterModal,
  PokemonQuickFilterChips,
  PokemonSearchFilterRow,
  PokemonSortControl,
} from '../components/PokemonFilterControls';
import { PokemonSprite } from '../components/PokemonSprite';
import { ShinyIcon } from '../components/ShinyIcon';
import { WfEmptyState, WfSearchInput, WfSegment } from '../components/WfUi';
import { battleAudio } from '../utils/battleAudio';
import {
  COMMON_SORT_OPTIONS,
  DEFAULT_COMMON_POKEMON_FILTER,
  buildNormalizedSpeciesIdSet,
  comparePokemonSortMetrics,
  countAdvancedPanelFilters,
  formatSortMetricBadge,
  getDefaultSortDirection,
  hasAnyCommonFilter,
  matchesCommonPokemonFilters,
  type CommonPokemonFilterState,
  type DexSortKey,
  type SortDirection,
} from '../utils/pokemonFilters';

const PAGE_SIZE = 60; // Exact multiple of 5-column (12 rows) grid

let cachedEnrichedSpecies: EnrichedDexSpecies[] | null = null;
function getEnrichedSpeciesList(): EnrichedDexSpecies[] {
  if (!cachedEnrichedSpecies) {
    cachedEnrichedSpecies = getDexSpeciesList().map((s) => ({
      ...s,
      zhName: getSpeciesZh(s.id, s.name),
    }));
  }
  return cachedEnrichedSpecies;
}

type DexMode = 'national' | 'exotic';
type CollectionFilter = 'all' | 'caught' | 'uncaught';

const COLLECTION_FILTERS: Array<{ id: CollectionFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'caught', label: '已登录' },
  { id: 'uncaught', label: '未登录' },
];

interface PokedexSpritePageProps {
  profile: PlayerProfile | null;
  focusMode?: { mode: DexMode; nonce: number } | null;
}

export function PokedexSpritePage({ profile, focusMode }: PokedexSpritePageProps) {
  const [dexMode, setDexMode] = useState<DexMode>(focusMode?.mode ?? 'national');
  const [filters, setFilters] = useState<CommonPokemonFilterState>(DEFAULT_COMMON_POKEMON_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortKey, setSortKey] = useState<DexSortKey>('dex');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>('all');
  const [exoticQuery, setExoticQuery] = useState('');
  const [exoticFilter, setExoticFilter] = useState<CollectionFilter>('all');
  const [exoticOnlyShiny, setExoticOnlyShiny] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<EnrichedDexSpecies | null>(null);
  const [selectedExotic, setSelectedExotic] = useState<ExoticDexCatalogEntry | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const patchFilters = (patch: Partial<CommonPokemonFilterState>) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      if ((patch.onlyShiny || patch.masteryFilter === 'mastered') && collectionFilter === 'uncaught') {
        setCollectionFilter('all');
      }
      return next;
    });
    setVisibleCount(PAGE_SIZE);
  };

  const resetNationalFilters = () => {
    setFilters(DEFAULT_COMMON_POKEMON_FILTER);
    setCollectionFilter('all');
    setVisibleCount(PAGE_SIZE);
  };

  useEffect(() => {
    if (!focusMode) return;
    setDexMode(focusMode.mode);
  }, [focusMode]);

  const caughtSet = useMemo(
    () => buildNormalizedSpeciesIdSet(profile?.safariSpeciesIds, getDexSpeciesById),
    [profile?.safariSpeciesIds]
  );
  const shinySet = useMemo(
    () => buildNormalizedSpeciesIdSet(profile?.shinySafariSpeciesIds, getDexSpeciesById),
    [profile?.shinySafariSpeciesIds]
  );
  const masteredSet = useMemo(
    () => buildNormalizedSpeciesIdSet(profile?.masteredSpeciesIds, getDexSpeciesById),
    [profile?.masteredSpeciesIds]
  );
  const isPatchMode = Boolean(profile?.patchMode);
  const { shinySet: exoticShinySet, loggedSet: exoticLoggedSet } = useMemo(
    () => getExoticDexCollection(profile),
    [
      profile?.collectedExoticIds,
      profile?.collectedShinyExoticIds,
      profile?.christmasEvent,
      profile?.safariMons,
      profile?.safariWildPool,
    ]
  );
  const exoticCatalog = useMemo(
    () => getVisibleExoticDexCatalog(profile),
    [
      profile?.collectedExoticIds,
      profile?.collectedShinyExoticIds,
      profile?.christmasEvent,
      profile?.safariMons,
      profile?.safariWildPool,
    ]
  );
  const totalExotics = exoticCatalog.length;
  const exoticLoggedCount = useMemo(
    () => exoticCatalog.reduce((acc, sig) => acc + (exoticLoggedSet.has(sig.id) ? 1 : 0), 0),
    [exoticCatalog, exoticLoggedSet]
  );
  const exoticShinyCount = useMemo(
    () => exoticCatalog.reduce((acc, sig) => acc + (exoticShinySet.has(sig.id) ? 1 : 0), 0),
    [exoticCatalog, exoticShinySet]
  );

  const deferredQuery = useDeferredValue(filters.query);
  const deferredExoticQuery = useDeferredValue(exoticQuery);

  const allSpecies = useMemo<EnrichedDexSpecies[]>(() => {
    const base = getEnrichedSpeciesList();
    if (!isPatchMode) return base;
    return base.map((s) => applyPatchModeToDexSpecies(s, true));
  }, [isPatchMode]);

  useEffect(() => {
    setSelected((cur) => (cur ? (allSpecies.find((s) => s.id === cur.id) ?? cur) : null));
  }, [allSpecies]);

  const caughtCount = useMemo(
    () => allSpecies.reduce((acc, s) => acc + (caughtSet.has(s.id) ? 1 : 0), 0),
    [allSpecies, caughtSet]
  );
  const shinyCount = useMemo(
    () => allSpecies.reduce((acc, s) => acc + (shinySet.has(s.id) ? 1 : 0), 0),
    [allSpecies, shinySet]
  );
  const masteredCount = useMemo(
    () => allSpecies.reduce((acc, s) => acc + (masteredSet.has(s.id) ? 1 : 0), 0),
    [allSpecies, masteredSet]
  );

  const matched = useMemo(() => {
    const effectiveFilter: CommonPokemonFilterState = { ...filters, query: deferredQuery };
    const list = allSpecies.filter((s) => {
      if (collectionFilter === 'caught' && !caughtSet.has(s.id)) return false;
      if (collectionFilter === 'uncaught' && caughtSet.has(s.id)) return false;
      return matchesCommonPokemonFilters(
        {
          speciesId: s.id,
          name: s.name,
          zhName: s.zhName,
          num: s.num,
          gen: s.gen,
          types: s.types,
          abilities: Object.values(s.abilities).filter(Boolean) as string[],
          isShiny: shinySet.has(s.id),
          isMastered: masteredSet.has(s.id),
          isLegendary: isLegendaryOrMythicalSpecies(s.id),
          hasMasteryReward: getMasteryAchievementsForSpecies(s.id).length > 0,
        },
        effectiveFilter
      );
    });
    return [...list].sort((a, b) =>
      comparePokemonSortMetrics(
        { dexNum: a.num, stats: { ...a.baseStats, bst: a.bst } },
        { dexNum: b.num, stats: { ...b.baseStats, bst: b.bst } },
        sortKey,
        sortDir
      )
    );
  }, [allSpecies, filters, deferredQuery, collectionFilter, caughtSet, shinySet, masteredSet, sortKey, sortDir]);

  const filteredExotics = useMemo(() => {
    const kw = deferredExoticQuery.trim().toLowerCase();
    return exoticCatalog.filter((sig) => {
      const isLogged = exoticLoggedSet.has(sig.id);
      if (exoticFilter === 'caught' && !isLogged) return false;
      if (exoticFilter === 'uncaught' && isLogged) return false;
      if (exoticOnlyShiny && !exoticShinySet.has(sig.id)) return false;
      if (!kw) return true;
      const moveNames = [sig.signatureMoveId, ...(sig.extraMoveIds ?? [])]
        .map((id) => getMoveZh(id, id).toLowerCase())
        .join(' ');
      const speciesZh = getSpeciesZh(sig.speciesId, sig.speciesId).toLowerCase();
      return (
        speciesZh.includes(kw) ||
        sig.traitZh.toLowerCase().includes(kw) ||
        sig.nameZh.toLowerCase().includes(kw) ||
        sig.speciesId.toLowerCase().includes(kw) ||
        sig.abilityZh.toLowerCase().includes(kw) ||
        (sig.seasonalLabelZh?.toLowerCase().includes(kw) ?? false) ||
        moveNames.includes(kw)
      );
    });
  }, [exoticCatalog, deferredExoticQuery, exoticFilter, exoticOnlyShiny, exoticLoggedSet, exoticShinySet]);

  const filtered = useMemo(() => matched.slice(0, visibleCount), [matched, visibleCount]);
  const hasMore = dexMode === 'national' && visibleCount < matched.length;
  const dexPct = allSpecies.length > 0 ? Math.round((caughtCount / allSpecies.length) * 100) : 0;
  const exoticPct =
    totalExotics > 0 ? Math.round((exoticLoggedCount / totalExotics) * 100) : 0;

  const advancedFilterCount = countAdvancedPanelFilters(filters);
  const anyNationalFilterActive = hasAnyCommonFilter(filters) || collectionFilter !== 'all';

  useEffect(() => {
    if (!hasMore) return;
    const target = loadMoreRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((c) => Math.min(matched.length, c + PAGE_SIZE));
        }
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, matched.length]);

  return (
    <div className="relative flex flex-col gap-2 px-3 pb-5 pt-2 text-[var(--wf-ink)]">
      {/* Unified Top Mode Switch + Compact Progress + Aligned Filter Panel */}
      <div className="wf-panel space-y-2 p-2.5">
        <WfSegment
          size="sm"
          value={dexMode}
          onChange={(next) => {
            setDexMode(next);
            setVisibleCount(PAGE_SIZE);
          }}
          options={[
            { id: 'national', label: '全国图鉴', badge: caughtCount, activeTone: 'cyan' },
            {
              id: 'exotic',
              label: '异域图鉴',
              badge: `${exoticLoggedSet.size}/${totalExotics}`,
              activeTone: 'rose',
            },
          ]}
        />

        {dexMode === 'national' ? (
          <>
            {/* Compact Progress Strip */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)]">
                  {caughtCount}/{allSpecies.length}
                  <span className="ml-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">({dexPct}%)</span>
                </span>
                {isPatchMode && (
                  <span
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#7c3aed]/35 bg-[#7c3aed]/14"
                    title="补丁模式已开启"
                    aria-label="补丁模式已开启"
                  >
                    <PatchModeIcon variant="badge" className="h-4 w-4" />
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[color:var(--skin-accent)] to-[#f59e0b] transition-[width] duration-300"
                  style={{ width: `${dexPct}%` }}
                />
              </div>
            </div>

            {/* Row 1: Wide Search + Filter Sheet Button */}
            <PokemonSearchFilterRow
              query={filters.query}
              onQueryChange={(v) => patchFilters({ query: v })}
              placeholder="搜索名称 / 编号 / 属性 / 特性..."
              filterOpen={filterOpen}
              onOpenFilter={() => setFilterOpen(true)}
              advancedFilterCount={advancedFilterCount}
            />

            {/* Row 2: Quick Shiny/Mastery Chips + Joined Sort & Direction Control */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <PokemonQuickFilterChips
                  onlyShiny={filters.onlyShiny}
                  shinyCount={shinyCount}
                  onToggleShiny={() => patchFilters({ onlyShiny: !filters.onlyShiny })}
                  masteryFilter={filters.masteryFilter}
                  masteredCount={masteredCount}
                  onToggleMastery={() =>
                    patchFilters({
                      masteryFilter: filters.masteryFilter === 'mastered' ? 'all' : 'mastered',
                    })
                  }
                />
              </div>
              <PokemonSortControl
                sortValue={sortKey}
                sortDir={sortDir}
                sortOptions={COMMON_SORT_OPTIONS}
                onSortChange={(next) => {
                  setSortKey(next);
                  setSortDir(getDefaultSortDirection(next));
                  setVisibleCount(PAGE_SIZE);
                }}
                onToggleSortDir={() => {
                  setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                  setVisibleCount(PAGE_SIZE);
                }}
              />
            </div>

            {/* Active Advanced Filter Chips */}
            <PokemonActiveFilterChips
              state={filters}
              onChange={patchFilters}
              onReset={resetNationalFilters}
            />

            {/* Mutually Exclusive 3-State Collection Filter */}
            <WfSegment
              size="sm"
              value={collectionFilter}
              onChange={(v) => {
                setCollectionFilter(v);
                if (v === 'uncaught') {
                  setFilters((prev) => ({
                    ...prev,
                    onlyShiny: false,
                    masteryFilter: prev.masteryFilter === 'mastered' ? 'all' : prev.masteryFilter,
                  }));
                }
                setVisibleCount(PAGE_SIZE);
              }}
              options={COLLECTION_FILTERS.map((f) => ({
                id: f.id,
                label: f.label,
                activeTone: 'cyan',
              }))}
            />
          </>
        ) : (
          <>
            {/* Exotic Progress Strip + Orthogonal Shiny Chip */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-pixel-num flex items-center gap-1.5 text-[11px] font-black text-[var(--wf-ink)]">
                  <span className="text-[color:var(--skin-accent-strong)]">
                    {exoticLoggedCount}/{totalExotics}
                    <span className="ml-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">({exoticPct}%)</span>
                  </span>
                  <button
                    type="button"
                    aria-pressed={exoticOnlyShiny}
                    onClick={() => {
                      const next = !exoticOnlyShiny;
                      setExoticOnlyShiny(next);
                      if (next && exoticFilter === 'uncaught') setExoticFilter('all');
                    }}
                    title="筛选已收录异域闪光"
                    className={`inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full border px-2.5 text-[10.5px] font-black transition active:scale-95 ${
                      exoticOnlyShiny
                        ? 'border-[#f59e0b] bg-amber-500/25 text-[#92400e] dark:bg-amber-400/25 dark:text-[#fde047]'
                        : 'border-amber-500/25 bg-amber-500/12 text-[#b45309] dark:text-[#fbbf24]'
                    }`}
                  >
                    <ShinyIcon className="h-3 w-3" />
                    <span>{exoticShinyCount}</span>
                  </button>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 to-[#f59e0b] transition-[width] duration-300"
                  style={{ width: `${exoticPct}%` }}
                />
              </div>
            </div>

            <WfSearchInput
              value={exoticQuery}
              onChange={setExoticQuery}
              placeholder="搜索异域名称 / 特性 / 专属招式..."
            />

            <WfSegment
              size="sm"
              value={exoticFilter}
              onChange={(v) => {
                setExoticFilter(v);
                if (v === 'uncaught') setExoticOnlyShiny(false);
              }}
              options={COLLECTION_FILTERS.map((f) => ({
                id: f.id,
                label: f.label,
                activeTone: 'rose',
              }))}
            />
          </>
        )}
      </div>

      {/* Main Content: National 5-Col Grid OR Exotic Grid */}
      {dexMode === 'exotic' ? (
        filteredExotics.length === 0 ? (
          <div className="wf-panel flex flex-col items-center gap-2 py-6">
            <WfEmptyState size="sm">暂无匹配异域宝可梦</WfEmptyState>
            {(exoticQuery.trim() || exoticFilter !== 'all' || exoticOnlyShiny) && (
              <button
                type="button"
                onClick={() => {
                  setExoticQuery('');
                  setExoticFilter('all');
                  setExoticOnlyShiny(false);
                }}
                className="wf-btn wf-btn-slate h-9 !rounded-lg px-3.5 text-xs"
              >
                重置筛选
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-1">
            {filteredExotics.map((sig) => {
              const isLogged = exoticLoggedSet.has(sig.id);
              const isShinyCaught = exoticShinySet.has(sig.id);
              const baseSpecies = getDexSpeciesById(sig.speciesId);
              const dexNum = baseSpecies?.num ?? 0;
              const speciesZh = getSpeciesZh(sig.speciesId, baseSpecies?.name ?? sig.speciesId);
              return (
                <button
                  key={sig.id}
                  type="button"
                  title={dexNum > 0 ? `#${String(dexNum).padStart(3, '0')} ${speciesZh} · ${sig.traitZh}` : `${speciesZh} · ${sig.traitZh}`}
                  aria-label={`${speciesZh} ${sig.traitZh}`}
                  onClick={() => {
                    battleAudio.playCry(sig.speciesId);
                    if (baseSpecies) {
                      setSelectedExotic(sig);
                      setSelected({
                        ...applyPatchModeToDexSpecies(baseSpecies, isPatchMode),
                        zhName: speciesZh,
                      });
                    }
                  }}
                  className={`pokedex-cell wf-card wf-card-interactive relative flex flex-col items-center justify-center !rounded-lg px-1 py-1.5 active:scale-95 ${
                    isLogged
                      ? sig.seasonalEventId
                        ? '!border-emerald-500/65'
                        : '!border-rose-500/65'
                      : 'opacity-55'
                  }`}
                >
                  <div className="flex w-full items-center justify-between leading-none">
                    <span className="font-pixel-num text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                      {dexNum > 0 ? String(dexNum).padStart(3, '0') : '---'}
                    </span>
                    <span className="flex items-center gap-0.5">
                      {sig.seasonalLabelZh && (
                        <span title={sig.seasonalLabelZh} aria-label={sig.seasonalLabelZh}>
                          <Sparkles className="h-2.5 w-2.5 text-[#15803d] dark:text-emerald-400" />
                        </span>
                      )}
                      {isShinyCaught && <ShinyIcon className="h-3 w-3" />}
                    </span>
                  </div>
                  <PokemonSprite
                    speciesId={sig.speciesId}
                    dexNum={dexNum || undefined}
                    shiny={isShinyCaught}
                    costumeId={sig.id}
                    variant="sky-gen9"
                    alt={speciesZh}
                    className={`h-10 w-10 object-contain ${isLogged ? '' : 'grayscale-[65%]'}`}
                  />
                  <span className="mt-0.5 w-full truncate text-center text-[9.5px] font-black leading-tight text-[var(--wf-ink)]">
                    {speciesZh}
                  </span>
                  <ExoticTraitTag label={sig.traitZh} compact className="mt-0.5 max-w-full truncate text-[8.5px]" />
                </button>
              );
            })}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="wf-panel flex flex-col items-center gap-2 py-6">
          <WfEmptyState size="sm">暂无匹配宝可梦</WfEmptyState>
          {anyNationalFilterActive && (
            <button
              type="button"
              onClick={resetNationalFilters}
              className="wf-btn wf-btn-slate h-9 !rounded-lg px-3.5 text-xs"
            >
              重置筛选
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-1">
          {filtered.map((mon) => {
            const isCaught = caughtSet.has(mon.id);
            const isShinyCaught = shinySet.has(mon.id);
            const isMastered = masteredSet.has(mon.id);
            const sortMetricLabel = formatSortMetricBadge(sortKey, { ...mon.baseStats, bst: mon.bst });
            return (
              <button
                key={mon.id}
                type="button"
                title={`#${String(mon.num).padStart(3, '0')} ${mon.zhName}`}
                aria-label={`#${mon.num} ${mon.zhName}`}
                onClick={() => {
                  setSelectedExotic(null);
                  setSelected(mon);
                  battleAudio.playCry(mon.id);
                }}
                className={`pokedex-cell wf-card wf-card-interactive relative flex flex-col items-center justify-center !rounded-lg px-1 py-1.5 active:scale-95 ${
                  isCaught ? '!border-[color:var(--skin-accent)]/65' : 'opacity-55'
                }`}
              >
                <div className="flex w-full items-center justify-between leading-none">
                  <span className="font-pixel-num text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                    {String(mon.num).padStart(3, '0')}
                  </span>
                  <span className="flex items-center gap-0.5">
                    {isMastered && <Crown className="h-3 w-3 text-[#0ea5e9] dark:text-sky-400" />}
                    {isShinyCaught && <ShinyIcon className="h-3 w-3" />}
                  </span>
                </div>
                <PokemonSprite
                  speciesId={mon.id}
                  dexNum={mon.num}
                  shiny={isShinyCaught}
                  variant="sky-gen9"
                  alt={mon.zhName}
                  className={`h-10 w-10 object-contain ${isCaught ? '' : 'grayscale-[65%]'}`}
                />
                <span className="mt-0.5 w-full truncate text-center text-[9.5px] font-black leading-tight text-[var(--wf-ink)]">
                  {mon.zhName}
                </span>
                {sortMetricLabel && (
                  <span className="font-pixel-num mt-0.5 rounded bg-[color:var(--skin-accent)]/14 px-1 text-[8.5px] font-black leading-tight text-[color:var(--skin-accent-strong)]">
                    {sortMetricLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div ref={loadMoreRef} className="py-1">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => Math.min(matched.length, c + PAGE_SIZE))}
            className="wf-btn wf-btn-slate h-9 w-full text-xs"
          >
            加载更多 · 余 {matched.length - filtered.length}
          </button>
        </div>
      )}

      {/* Unified Filter Bottom Sheet (National Dex) */}
      <PokemonFilterModal
        open={dexMode === 'national' && filterOpen}
        onClose={() => setFilterOpen(false)}
        state={filters}
        onChange={patchFilters}
        onReset={resetNationalFilters}
        matchedCount={matched.length}
        totalCount={allSpecies.length}
        hasAnyFilter={anyNationalFilterActive}
      />

      {/* 4-Tab Detail Modal (Stats / Moves / Evolutions / Forms) */}
      {selected && (
        <PokedexDetailModal
          species={selected}
          exotic={selectedExotic}
          patchMode={isPatchMode}
          initialShiny={
            selectedExotic
              ? exoticShinySet.has(selectedExotic.id)
              : shinySet.has(selected.id)
          }
          isLogged={selectedExotic ? exoticLoggedSet.has(selectedExotic.id) : caughtSet.has(selected.id)}
          isShinyLogged={selectedExotic ? exoticShinySet.has(selectedExotic.id) : shinySet.has(selected.id)}
          isMastered={!selectedExotic && masteredSet.has(selected.id)}
          onClose={() => {
            setSelected(null);
            setSelectedExotic(null);
          }}
          onSelectSpecies={(next) => {
            setSelectedExotic(null);
            setSelected(applyPatchModeToDexSpecies(next, isPatchMode));
          }}
        />
      )}
    </div>
  );
}
