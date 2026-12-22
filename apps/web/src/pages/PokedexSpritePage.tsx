import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { getDexSpeciesById, getDexSpeciesList } from '@rogue/battle-adapter/dex';
import { getMoveZh, getRawPatchModeSpecies, getSpeciesZh, getTypeZh } from '@rogue/assets/client';
import { UNIQUE_LAB_SIGNALS_CATALOG } from '@rogue/core';
import type { PlayerProfile, UniqueLabSignalDefinition } from '@rogue/shared';
import { Crown } from 'lucide-react';
import {
  applyPatchModeToDexSpecies,
  PokedexDetailModal,
  type EnrichedDexSpecies,
} from '../components/PokedexDetailModal';
import { PokemonSprite } from '../components/PokemonSprite';
import { ShinyIcon } from '../components/ShinyIcon';
import { WfEmptyState, WfSearchInput, WfSegment } from '../components/WfUi';
import { battleAudio } from '../utils/battleAudio';

const GENERATIONS = [
  { id: 0, label: '全世代' },
  { id: 1, label: 'G1 关都' },
  { id: 2, label: 'G2 城都' },
  { id: 3, label: 'G3 丰缘' },
  { id: 4, label: 'G4 神奥' },
  { id: 5, label: 'G5 合众' },
  { id: 6, label: 'G6 卡洛斯' },
  { id: 7, label: 'G7 阿罗拉' },
  { id: 8, label: 'G8 伽勒尔' },
  { id: 9, label: 'G9 帕底亚' },
];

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
  const [query, setQuery] = useState('');
  const [selectedGen, setSelectedGen] = useState(0);
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>('all');
  const [onlyShiny, setOnlyShiny] = useState(false);
  const [onlyMastered, setOnlyMastered] = useState(false);
  const [exoticFilter, setExoticFilter] = useState<CollectionFilter>('all');
  const [exoticOnlyShiny, setExoticOnlyShiny] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<EnrichedDexSpecies | null>(null);
  const [selectedExotic, setSelectedExotic] = useState<UniqueLabSignalDefinition | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focusMode) return;
    setDexMode(focusMode.mode);
  }, [focusMode]);

  const caughtSet = useMemo(() => new Set(profile?.safariSpeciesIds ?? []), [profile?.safariSpeciesIds]);
  const shinySet = useMemo(() => new Set(profile?.shinySafariSpeciesIds ?? []), [profile?.shinySafariSpeciesIds]);
  const masteredSet = useMemo(() => new Set(profile?.masteredSpeciesIds ?? []), [profile?.masteredSpeciesIds]);
  const isPatchMode = Boolean(profile?.patchMode);
  const exoticNormalSet = useMemo(() => new Set(profile?.collectedExoticIds ?? []), [profile?.collectedExoticIds]);
  const exoticShinySet = useMemo(
    () => new Set(profile?.collectedShinyExoticIds ?? []),
    [profile?.collectedShinyExoticIds]
  );
  const totalExotics = UNIQUE_LAB_SIGNALS_CATALOG.length;

  const deferredQuery = useDeferredValue(query);
  const allSpecies = useMemo<EnrichedDexSpecies[]>(() => {
    const base = getEnrichedSpeciesList();
    if (!isPatchMode) return base;
    return base.map((s) => {
      const pm = getRawPatchModeSpecies(s.id);
      if (!pm) return s;
      const types = pm.t && pm.t.length > 0 ? pm.t : s.types;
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
          : s.baseStats;
      const bst =
        baseStats.hp + baseStats.atk + baseStats.def + baseStats.spa + baseStats.spd + baseStats.spe;
      let abilities = s.abilities;
      if (pm.ab && pm.ab.length > 0) {
        const nextAb: Record<string, string> = {};
        if (pm.ab[0]) nextAb['0'] = pm.ab[0];
        if (pm.ab[1] && pm.ab[1] !== pm.ab[0]) nextAb['1'] = pm.ab[1];
        if (pm.ab[2]) nextAb['H'] = pm.ab[2];
        abilities = nextAb;
      }
      return { ...s, types, baseStats, bst, abilities };
    });
  }, [isPatchMode]);

  useEffect(() => {
    setSelected((cur) => (cur ? (allSpecies.find((s) => s.id === cur.id) ?? cur) : null));
  }, [allSpecies]);

  const caughtCount = useMemo(
    () => allSpecies.reduce((acc, s) => acc + (caughtSet.has(s.id) ? 1 : 0), 0),
    [allSpecies, caughtSet]
  );

  const matched = useMemo(() => {
    const kw = deferredQuery.trim().toLowerCase();
    return allSpecies.filter((s) => {
      if (selectedGen > 0 && s.gen !== selectedGen) return false;
      if (collectionFilter === 'caught' && !caughtSet.has(s.id)) return false;
      if (collectionFilter === 'uncaught' && caughtSet.has(s.id)) return false;
      if (onlyShiny && !shinySet.has(s.id)) return false;
      if (onlyMastered && !masteredSet.has(s.id)) return false;
      if (!kw) return true;
      return (
        s.zhName.toLowerCase().includes(kw) ||
        s.name.toLowerCase().includes(kw) ||
        s.id.includes(kw) ||
        String(s.num) === kw ||
        s.types.some((t) => t.toLowerCase().includes(kw) || getTypeZh(t).includes(kw))
      );
    });
  }, [allSpecies, deferredQuery, selectedGen, collectionFilter, onlyShiny, onlyMastered, caughtSet, shinySet, masteredSet]);

  const exoticLoggedSet = useMemo(
    () => new Set([...exoticNormalSet, ...exoticShinySet]),
    [exoticNormalSet, exoticShinySet]
  );

  const filteredExotics = useMemo(() => {
    const kw = deferredQuery.trim().toLowerCase();
    return UNIQUE_LAB_SIGNALS_CATALOG.filter((sig) => {
      const isLogged = exoticLoggedSet.has(sig.id);
      if (exoticFilter === 'caught' && !isLogged) return false;
      if (exoticFilter === 'uncaught' && isLogged) return false;
      if (exoticOnlyShiny && !exoticShinySet.has(sig.id)) return false;
      if (!kw) return true;
      const moveNames = [sig.signatureMoveId, ...(sig.extraMoveIds ?? [])]
        .map((id) => getMoveZh(id, id).toLowerCase())
        .join(' ');
      return (
        sig.nameZh.toLowerCase().includes(kw) ||
        sig.speciesId.toLowerCase().includes(kw) ||
        sig.abilityZh.toLowerCase().includes(kw) ||
        moveNames.includes(kw)
      );
    });
  }, [deferredQuery, exoticFilter, exoticOnlyShiny, exoticLoggedSet, exoticShinySet]);

  const filtered = useMemo(() => matched.slice(0, visibleCount), [matched, visibleCount]);
  const hasMore = dexMode === 'national' && visibleCount < matched.length;
  const dexPct = allSpecies.length > 0 ? Math.round((caughtCount / allSpecies.length) * 100) : 0;
  const exoticPct =
    totalExotics > 0 ? Math.round((exoticLoggedSet.size / totalExotics) * 100) : 0;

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
      {/* Unified Top Mode Switch + Compact Progress + Filter Panel */}
      <div className="wf-panel space-y-2 p-2.5">
        <WfSegment
          size="sm"
          value={dexMode}
          onChange={(next) => {
            setDexMode(next);
            setQuery('');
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
            {/* Progress Strip + Orthogonal Shiny/Mastered Toggle Chips */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1.5">
                <div className="font-pixel-num flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] font-black text-[var(--wf-ink)]">
                  <span className="shrink-0 text-[color:var(--skin-accent-strong)]">
                    {caughtCount}/{allSpecies.length}
                    <span className="ml-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">({dexPct}%)</span>
                  </span>
                  <button
                    type="button"
                    aria-pressed={onlyShiny}
                    onClick={() => {
                      const next = !onlyShiny;
                      setOnlyShiny(next);
                      if (next && collectionFilter === 'uncaught') setCollectionFilter('all');
                      setVisibleCount(PAGE_SIZE);
                    }}
                    title="筛选已收录闪光（可与精通叠加）"
                    className={`inline-flex h-6 shrink-0 items-center gap-0.5 rounded-full border px-2 text-[10.5px] font-black transition active:scale-95 ${
                      onlyShiny
                        ? 'border-[#f59e0b] bg-amber-500/25 text-[#92400e] dark:bg-amber-400/25 dark:text-[#fde047]'
                        : 'border-amber-500/25 bg-amber-500/12 text-[#b45309] dark:text-[#fbbf24]'
                    }`}
                  >
                    <ShinyIcon className="h-3 w-3" />
                    <span>{shinySet.size}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={onlyMastered}
                    onClick={() => {
                      const next = !onlyMastered;
                      setOnlyMastered(next);
                      if (next && collectionFilter === 'uncaught') setCollectionFilter('all');
                      setVisibleCount(PAGE_SIZE);
                    }}
                    title="筛选名人堂精通（可与闪光叠加）"
                    className={`inline-flex h-6 shrink-0 items-center gap-0.5 rounded-full border px-2 text-[10.5px] font-black transition active:scale-95 ${
                      onlyMastered
                        ? 'border-[#0284c7] bg-sky-500/22 text-[#0369a1] dark:border-sky-400 dark:bg-sky-400/25 dark:text-sky-200'
                        : 'border-sky-500/25 bg-sky-500/12 text-[#0369a1] dark:text-sky-300'
                    }`}
                  >
                    <Crown className="h-3 w-3" />
                    <span>{masteredSet.size}</span>
                  </button>
                  {isPatchMode && (
                    <span className="rounded-full bg-[#7c3aed]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#7c3aed] dark:text-[#c4b5fd]">
                      补丁
                    </span>
                  )}
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[color:var(--skin-accent)] to-[#f59e0b] transition-[width] duration-300"
                  style={{ width: `${dexPct}%` }}
                />
              </div>
            </div>

            {/* Row 1: Search Input + Compact Generation Select */}
            <div className="flex items-center gap-1.5">
              <WfSearchInput
                value={query}
                onChange={(v) => {
                  setQuery(v);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder="搜索名称 / 编号 / 属性..."
                className="min-w-0 flex-1"
              />
              <select
                aria-label="筛选世代"
                value={selectedGen}
                onChange={(e) => {
                  setSelectedGen(Number(e.target.value));
                  setVisibleCount(PAGE_SIZE);
                }}
                className="h-9 shrink-0 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2 text-xs font-black text-[var(--wf-ink)] focus:border-[color:var(--skin-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/40"
              >
                {GENERATIONS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Row 2: Pure Mutually Exclusive 3-State Collection Filter */}
            <WfSegment
              size="sm"
              value={collectionFilter}
              onChange={(v) => {
                setCollectionFilter(v);
                if (v === 'uncaught') {
                  setOnlyShiny(false);
                  setOnlyMastered(false);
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
            {/* Exotic Progress Strip + Orthogonal Shiny Chip (Matches National Layout 1:1) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-pixel-num flex items-center gap-1.5 text-[11px] font-black text-[var(--wf-ink)]">
                  <span className="text-[color:var(--skin-accent-strong)]">
                    {exoticLoggedSet.size}/{totalExotics}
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
                    className={`inline-flex h-6 shrink-0 items-center gap-0.5 rounded-full border px-2 text-[10.5px] font-black transition active:scale-95 ${
                      exoticOnlyShiny
                        ? 'border-[#f59e0b] bg-amber-500/25 text-[#92400e] dark:bg-amber-400/25 dark:text-[#fde047]'
                        : 'border-amber-500/25 bg-amber-500/12 text-[#b45309] dark:text-[#fbbf24]'
                    }`}
                  >
                    <ShinyIcon className="h-3 w-3" />
                    <span>{exoticShinySet.size}</span>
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
              value={query}
              onChange={setQuery}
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

      {/* Main Content: National 4/5-Col Grid OR Exotic Dual-Color List */}
      {dexMode === 'exotic' ? (
        filteredExotics.length === 0 ? (
          <div className="wf-panel flex flex-col items-center gap-2 py-6">
            <WfEmptyState size="sm">暂无匹配异域宝可梦</WfEmptyState>
            {(query.trim() || exoticFilter !== 'all' || exoticOnlyShiny) && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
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
              return (
                <button
                  key={sig.id}
                  type="button"
                  title={dexNum > 0 ? `#${String(dexNum).padStart(3, '0')} ${sig.nameZh}` : sig.nameZh}
                  aria-label={sig.nameZh}
                  onClick={() => {
                    battleAudio.playCry(sig.speciesId);
                    if (baseSpecies) {
                      setSelectedExotic(sig);
                      setSelected({
                        ...applyPatchModeToDexSpecies(baseSpecies, isPatchMode),
                        zhName: sig.nameZh,
                      });
                    }
                  }}
                  className={`pokedex-cell wf-card wf-card-interactive relative flex flex-col items-center justify-center !rounded-lg px-1 py-1.5 active:scale-95 ${
                    isLogged ? '!border-rose-500/65' : 'opacity-55'
                  }`}
                >
                  <div className="flex w-full items-center justify-between leading-none">
                    <span className="font-pixel-num text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                      {dexNum > 0 ? String(dexNum).padStart(3, '0') : '---'}
                    </span>
                    <span className="flex items-center gap-0.5">
                      {isShinyCaught && <ShinyIcon className="h-3 w-3" />}
                    </span>
                  </div>
                  <PokemonSprite
                    speciesId={sig.speciesId}
                    dexNum={dexNum || undefined}
                    shiny={isShinyCaught}
                    variant="sky-gen9"
                    alt={sig.nameZh}
                    className={`h-10 w-10 object-contain ${isLogged ? '' : 'grayscale-[65%]'}`}
                  />
                  <span className="mt-0.5 w-full truncate text-center text-[9.5px] font-black leading-tight text-[var(--wf-ink)]">
                    {sig.nameZh}
                  </span>
                </button>
              );
            })}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="wf-panel flex flex-col items-center gap-2 py-6">
          <WfEmptyState size="sm">暂无匹配宝可梦</WfEmptyState>
          {(query || selectedGen > 0 || collectionFilter !== 'all' || onlyShiny || onlyMastered) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedGen(0);
                setCollectionFilter('all');
                setOnlyShiny(false);
                setOnlyMastered(false);
                setVisibleCount(PAGE_SIZE);
              }}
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
            const pmEntry = isPatchMode ? getRawPatchModeSpecies(mon.id) : undefined;
            const isPatchProfileRevised = Boolean(pmEntry && (pmEntry.bs || pmEntry.t || pmEntry.ab));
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
                    {isPatchProfileRevised && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#7c3aed]" title="补丁模式改版" />
                    )}
                    {isMastered && <Crown className="h-3 w-3 text-[#0ea5e9]" />}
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
