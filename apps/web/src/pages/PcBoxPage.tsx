import { useEffect, useMemo, useRef, useState } from 'react';
import { ReleaseButton } from '../components/ReleaseButton';
import { PcCleanupList } from '../components/ReleaseMembers';
import { getDexSpeciesById, getEffectiveSpeciesTypes, getHubEvolutionOptions } from '@rogue/battle-adapter/battle';
import { isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter/dex';
import { getNatureZh, getSpeciesZh } from '@rogue/assets/client';
import {
  classifyPcBoxBucket,
  getExoticTraitLabel,
  getMasteryAchievementsForSpecies,
  getPcBoxBucketCounts,
  hasHubUpgrade,
  reviewPcCleanup,
} from '@rogue/core';
import {
  PC_BOX_EXOTIC_CAPACITY,
  PC_BOX_LEGEND_CAPACITY,
  PC_BOX_REGULAR_CAPACITY,
  PC_BOX_UNIQUE_CAPACITY,
  STARTER_MON_LEVEL,
  type PlayerProfile,
  type SafariMonRecord,
} from '@rogue/shared';
import { Crown } from 'lucide-react';
import { ItemSprite } from '../components/ItemSprite';
import { PartnerCultivationSheet } from '../components/PartnerCultivationSheet';
import {
  PokemonActiveFilterChips,
  PokemonFilterModal,
  PokemonQuickFilterChips,
  PokemonSearchFilterRow,
  PokemonSortControl,
} from '../components/PokemonFilterControls';
import { PokemonSprite } from '../components/PokemonSprite';
import { ShinyIcon } from '../components/ShinyIcon';
import { ExoticTraitTag, UniqueBadge } from '../components/UniqueBadge';
import { NoticeBar, WfSegment } from '../components/WfUi';
import { apiFetch } from '../utils/basePath';
import { checkPcRelease } from '../utils/releaseResult';
import { battleAudio } from '../utils/battleAudio';
import {
  DEFAULT_COMMON_POKEMON_FILTER,
  PC_SORT_OPTIONS,
  buildNormalizedSpeciesIdSet,
  comparePokemonSortMetrics,
  countAdvancedPanelFilters,
  formatSortMetricBadge,
  getDefaultSortDirection,
  hasAnyCommonFilter,
  isSpeciesInNormalizedSet,
  matchesCommonPokemonFilters,
  resolveEffectiveSpeciesStats,
  type CommonPokemonFilterState,
  type PcSortKey,
  type SortDirection,
} from '../utils/pokemonFilters';
import { getIvTotal } from '../utils/pokemonStats';

type BoxTab = 'regular' | 'unique' | 'exotic' | 'legends';
const PC_BOX_PAGE_SIZE = 30;

interface PcBoxPageProps {
  profile: PlayerProfile | null;
  onProfileUpdated: (profile: PlayerProfile) => void;
  adventureLabel: string;
  onGoAdventure: () => void;
  onGoTown?: () => void;
}

/**
 * PC Storage Box (电脑): Manages the player's actually owned individual Pokémon
 * (stored pokéball, nature, ability, 6x 0-31 IVs, set default starter / daycare partner, release).
 * Shares unified search/type/gen/shiny/mastery/special filtering with Pokédex (图鉴).
 */
export function PcBoxPage({ profile, onProfileUpdated, adventureLabel, onGoAdventure, onGoTown }: PcBoxPageProps) {
  const [boxTab, setBoxTab] = useState<BoxTab>('regular');
  const [sortKey, setSortKey] = useState<PcSortKey>('recent');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [filters, setFilters] = useState<CommonPokemonFilterState>(DEFAULT_COMMON_POKEMON_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const listTopRef = useRef<HTMLDivElement>(null);
  const [busyCleanup, setBusyCleanup] = useState(false);

  const patchFilters = (patch: Partial<CommonPokemonFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters(DEFAULT_COMMON_POKEMON_FILTER);
    setPage(1);
  };

  const goToPage = (nextPage: number) => {
    setPage(nextPage);
    listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const [cleanupNotice, setCleanupNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const hasLegendsCave = hasHubUpgrade(profile?.hubUpgrades, 'hub_safari_legends');
  const daycareSlotSet = useMemo(() => new Set(profile?.daycareSlotUids ?? []), [profile?.daycareSlotUids]);
  const masteredSet = useMemo(
    () => buildNormalizedSpeciesIdSet(profile?.masteredSpeciesIds, getDexSpeciesById),
    [profile?.masteredSpeciesIds]
  );

  const storedMons = useMemo<SafariMonRecord[]>(() => {
    const raw = profile?.safariMons ?? [];
    if (raw.length > 0) return raw;
    // Fallback for legacy saves that only stored safariSpeciesIds
    const shinySet = new Set(profile?.shinySafariSpeciesIds ?? []);
    return (profile?.safariSpeciesIds ?? []).map((spId) => {
      const dex = getDexSpeciesById(spId);
      return {
        uid: `legacy-${spId}`,
        speciesId: spId,
        dexNum: dex?.num ?? 0,
        name: dex?.name ?? spId,
        nature: 'Hardy',
        ability: dex?.abilities?.['0'] ?? '',
        ivs: { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
        shiny: shinySet.has(spId),
        pokeball: 'poke-ball',
        isLegendary: false,
        caughtAt: '',
      };
    });
  }, [profile?.safariMons, profile?.safariSpeciesIds, profile?.shinySafariSpeciesIds]);

  const bucketCounts = useMemo(() => getPcBoxBucketCounts(storedMons), [storedMons]);
  const regularMons = useMemo(
    () => storedMons.filter((m) => classifyPcBoxBucket(m) === 'regular'),
    [storedMons]
  );
  const uniqueMons = useMemo(
    () => storedMons.filter((m) => classifyPcBoxBucket(m) === 'unique'),
    [storedMons]
  );
  const exoticMons = useMemo(
    () => storedMons.filter((m) => classifyPcBoxBucket(m) === 'exotic'),
    [storedMons]
  );
  const legendMons = useMemo(
    () => storedMons.filter((m) => classifyPcBoxBucket(m) === 'legend'),
    [storedMons]
  );
  const currentBucketMons = useMemo(
    () =>
      boxTab === 'legends'
        ? legendMons
        : boxTab === 'unique'
          ? uniqueMons
          : boxTab === 'exotic'
            ? exoticMons
            : regularMons,
    [boxTab, legendMons, uniqueMons, exoticMons, regularMons]
  );

  const bucketShinyCount = useMemo(
    () => currentBucketMons.reduce((acc, m) => acc + (m.shiny ? 1 : 0), 0),
    [currentBucketMons]
  );
  const bucketMasteredCount = useMemo(
    () =>
      currentBucketMons.reduce(
        (acc, m) => acc + (isSpeciesInNormalizedSet(m.speciesId, masteredSet, getDexSpeciesById) ? 1 : 0),
        0
      ),
    [currentBucketMons, masteredSet]
  );

  const review = useMemo(() => reviewPcCleanup(profile ?? {}), [profile]);
  const positions = useMemo(() => new Map(review.rows.map((row) => [row.mon.uid, row.position])), [review]);
  const cleanupPlan = review.plan;

  useEffect(() => {
    if (cleanupNotice) noticeRef.current?.focus();
  }, [cleanupNotice]);

  const handleBulkCleanup = async () => {
    if (!profile || busyCleanup || !cleanupPlan.removeCount) return;
    const removeUids = [...cleanupPlan.removeUids].sort();
    const actionExpected = { removeUids, refundMoney: cleanupPlan.refundMoney };
    setBusyCleanup(true);
    setCleanupNotice(null);
    try {
      const res = await apiFetch(
        `/api/profile/${profile.id}/pc-cleanup-duplicates`,
        {
          method: 'POST',
          body: JSON.stringify({ actionExpected }),
        },
        checkPcRelease(profile, removeUids, actionExpected.refundMoney)
      );
      const data = (await res.json()) as {
        removedCount: number;
        removedUids: string[];
        refundMoney: number;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setCleanupNotice({ tone: 'error', text: data.error ?? '请重新读取进度，核对仓库和金币。' });
        return;
      }
      onProfileUpdated(data.profile);
      setCleanupNotice({
        tone: 'success',
        text:
          '已清理 ' +
          data.removedCount +
          ' 只重复个体，研究补贴 +₽' +
          data.refundMoney.toLocaleString() +
          ' 已到账。',
      });
    } catch {
      setCleanupNotice({ tone: 'error', text: '结果待核对，请重新读取进度，查看仓库和金币。' });
    } finally {
      setBusyCleanup(false);
    }
  };

  const preferredStarter = profile?.preferredStarterSpeciesId ?? storedMons[0]?.speciesId;
  const preferredStarterUid = profile?.preferredStarterUid;
  const preferredPartner = profile?.preferredDaycarePartnerId;
  const preferredPartnerUid = profile?.preferredDaycarePartnerUid;

  const filteredMons = useMemo(() => {
    const isPatch = Boolean(profile?.patchMode);
    const enriched = currentBucketMons
      .map((mon, orderIndex) => {
        const dex = getDexSpeciesById(mon.speciesId);
        const effTypes = getEffectiveSpeciesTypes(mon.speciesId, isPatch);
        const isMastered = isSpeciesInNormalizedSet(mon.speciesId, masteredSet, getDexSpeciesById);
        const abilities = [mon.ability, ...Object.values(dex?.abilities ?? {})].filter(Boolean) as string[];
        const stats = resolveEffectiveSpeciesStats(mon.speciesId, dex?.baseStats, isPatch);
        const ivTotal = getIvTotal(mon.ivs);
        const level = Math.max(
          STARTER_MON_LEVEL,
          Math.min(100, Math.floor(mon.hubLevel ?? STARTER_MON_LEVEL))
        );
        const dexNum = mon.dexNum || dex?.num || 0;
        return {
          mon,
          isMastered,
          ivTotal,
          level,
          stats,
          subject: {
            speciesId: mon.speciesId,
            name: dex?.name ?? mon.name,
            zhName: getSpeciesZh(mon.speciesId, mon.name),
            num: dexNum,
            gen: dex?.gen ?? 0,
            types: effTypes,
            abilities,
            isShiny: Boolean(mon.shiny),
            isMastered,
            isLegendary: Boolean(mon.isLegendary) || isLegendaryOrMythicalSpecies(mon.speciesId),
            hasMasteryReward: getMasteryAchievementsForSpecies(mon.speciesId).length > 0,
            extraSearchTokens: [
              getNatureZh(mon.nature),
              getExoticTraitLabel(mon.uniqueMeta) ?? '',
              mon.uniqueMeta?.titleZh ?? '',
            ].filter(Boolean),
          },
          metrics: {
            dexNum,
            stats,
            orderIndex,
            ivTotal,
            level,
            isShiny: Boolean(mon.shiny),
          },
        };
      })
      .filter((entry) => matchesCommonPokemonFilters(entry.subject, filters));

    enriched.sort((a, b) => comparePokemonSortMetrics(a.metrics, b.metrics, sortKey, sortDir));
    return enriched;
  }, [currentBucketMons, filters, sortKey, sortDir, profile?.patchMode, masteredSet]);

  const advancedFilterCount = countAdvancedPanelFilters(filters);
  const anyFilterActive = hasAnyCommonFilter(filters);

  const starterRecord =
    (preferredStarterUid && storedMons.find((m) => m.uid === preferredStarterUid)) ||
    storedMons.find((m) => m.speciesId === preferredStarter);
  const partnerRecord =
    (preferredPartnerUid && storedMons.find((m) => m.uid === preferredPartnerUid)) ||
    (preferredPartner
      ? storedMons.find((m) => m.speciesId === preferredPartner && m.uid !== starterRecord?.uid)
      : undefined);

  const currentBucketMeta =
    boxTab === 'regular'
      ? { label: '常规仓', used: bucketCounts.regular, cap: PC_BOX_REGULAR_CAPACITY }
      : boxTab === 'unique'
        ? { label: '独特仓', used: bucketCounts.unique, cap: PC_BOX_UNIQUE_CAPACITY }
        : boxTab === 'exotic'
          ? { label: '异域仓', used: bucketCounts.exotic, cap: PC_BOX_EXOTIC_CAPACITY }
          : { label: '传说仓', used: bucketCounts.legend, cap: PC_BOX_LEGEND_CAPACITY };

  return (
    <div className="relative flex flex-col gap-2.5 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {/* Compact Active Partner Bar */}
      <div className="wf-panel flex items-center justify-between gap-2.5 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {starterRecord && (
            <PokemonSprite
              speciesId={starterRecord.speciesId}
              dexNum={starterRecord.dexNum || undefined}
              shiny={starterRecord.shiny}
              costumeId={starterRecord.uniqueMeta?.exoticTemplateId}
              variant="gen5"
              className="h-9 w-9 shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {starterRecord ? (
                <span className="inline-flex min-w-0 items-center gap-1 truncate text-sm font-black text-[var(--wf-ink)]">
                  {starterRecord.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                  <span className="truncate">
                    {getSpeciesZh(starterRecord.speciesId, starterRecord.name)}
                  </span>
                  <ExoticTraitTag source={starterRecord.uniqueMeta} compact />
                </span>
              ) : (
                <span className="text-sm font-black text-[var(--wf-ink)]">宝可梦电脑</span>
              )}
              {starterRecord && (
                <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                  出战搭档
                </span>
              )}
            </div>
            <div className="font-pixel-num truncate text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
              {starterRecord ? (
                <>
                  {getNatureZh(starterRecord.nature)} · IV {getIvTotal(starterRecord.ivs)} ·{' '}
                  <span className={currentBucketMeta.used >= currentBucketMeta.cap ? 'text-rose-600 dark:text-rose-400' : ''}>
                    {currentBucketMeta.label} {currentBucketMeta.used}/{currentBucketMeta.cap}
                  </span>
                </>
              ) : (
                <>
                  库存 {storedMons.length} 只 ·{' '}
                  <span className={currentBucketMeta.used >= currentBucketMeta.cap ? 'text-rose-600 dark:text-rose-400' : ''}>
                    {currentBucketMeta.label} {currentBucketMeta.used}/{currentBucketMeta.cap}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        {starterRecord && (
          <button
            type="button"
            onClick={onGoAdventure}
            className="wf-btn wf-btn-gold h-9 shrink-0 !rounded-xl px-3 text-xs"
          >
            {adventureLabel}
          </button>
        )}
      </div>

      {/* Box Selector & Aligned Filter Panel */}
      <div ref={listTopRef} className="wf-panel scroll-mt-2 space-y-2 p-2.5">
        <WfSegment
          size="sm"
          value={boxTab}
          onChange={(next) => {
            setBoxTab(next);
            setPage(1);
          }}
          options={[
            { id: 'regular', label: '常规', badge: regularMons.length, activeTone: 'cyan' },
            { id: 'unique', label: '独特', badge: uniqueMons.length, activeTone: 'emerald' },
            { id: 'exotic', label: '异域', badge: exoticMons.length, activeTone: 'rose' },
            { id: 'legends', label: '传说', badge: legendMons.length, activeTone: 'gold' },
          ]}
        />

        {/* Row 1: Wide Search + Filter Sheet Button */}
        <PokemonSearchFilterRow
          query={filters.query}
          onQueryChange={(val) => patchFilters({ query: val })}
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
              shinyCount={bucketShinyCount}
              onToggleShiny={() => patchFilters({ onlyShiny: !filters.onlyShiny })}
              masteryFilter={filters.masteryFilter}
              masteredCount={bucketMasteredCount}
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
            sortOptions={PC_SORT_OPTIONS}
            onSortChange={(next) => {
              setSortKey(next);
              setSortDir(getDefaultSortDirection(next));
              setPage(1);
            }}
            onToggleSortDir={() => {
              setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
              setPage(1);
            }}
          />
        </div>

        {/* Active Advanced Filter Chips (visible only when advanced filters applied) */}
        <PokemonActiveFilterChips
          state={filters}
          onChange={patchFilters}
          onReset={resetFilters}
        />

        {profile && cleanupPlan.removeCount > 0 && (
          <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2">
            <p className="text-xs font-bold text-[var(--wf-ink-muted)]">
              重复 {cleanupPlan.removeCount} 只
            </p>
            <ReleaseButton
              title="全仓清理重复"
              count={cleanupPlan.removeCount}
              disabled={busyCleanup}
              className="wf-btn wf-btn-slate min-h-11 shrink-0 px-3 text-xs"
              consequence={`全仓将放生 ${cleanupPlan.removeCount} 只，预计补贴 +₽${cleanupPlan.refundMoney.toLocaleString()}。放生后不可撤销。`}
              snapshot={[
                profile.id,
                profile.money,
                profile.safariMons,
                profile.preferredStarterUid,
                profile.preferredStarterSpeciesId,
                profile.preferredDaycarePartnerUid,
                profile.preferredDaycarePartnerId,
                profile.daycareSlotUids,
                boxTab,
                sortKey,
                sortDir,
                filters,
                page,
                selectedUid,
                cleanupPlan,
              ]}
              preview={() => <PcCleanupList rows={review.rows} />}
              onConfirm={handleBulkCleanup}
            >
              {busyCleanup ? '清理中…' : '全仓清理重复'}
            </ReleaseButton>
          </div>
        )}
        {review.ambiguous && <NoticeBar tone="warning">仓位信息有冲突，请重新读取进度后核对。</NoticeBar>}
        {cleanupNotice && (
          <div ref={noticeRef} tabIndex={-1}>
            <NoticeBar tone={cleanupNotice.tone} onDismiss={() => setCleanupNotice(null)}>
              {cleanupNotice.text}
            </NoticeBar>
          </div>
        )}
      </div>

      {/* Box Grid */}
      {!profile ? (
        <div className="wf-panel flex flex-col items-center gap-2 border-dashed px-4 py-8 text-center">
          <p className="text-xs font-bold text-[var(--wf-ink-muted)]">正在读取电脑存档…</p>
        </div>
      ) : filteredMons.length === 0 ? (
        <div className="wf-panel flex flex-col items-center gap-3 border-dashed px-4 py-8 text-center">
          <p className="text-xs font-bold text-[var(--wf-ink-muted)]">
            {anyFilterActive
              ? '暂无匹配当前筛选条件的宝可梦'
              : boxTab === 'legends'
                ? hasLegendsCave
                  ? '暂无传说宝可梦'
                  : '升级传说洞窟或捕获传说后解锁'
                : boxTab === 'unique'
                  ? '暂无独特宝可梦'
                  : boxTab === 'exotic'
                    ? '暂无异域宝可梦'
                    : '电脑盒子为空'}
          </p>
          {anyFilterActive ? (
            <button
              type="button"
              onClick={resetFilters}
              className="wf-btn wf-btn-slate h-8 px-4 text-xs"
            >
              重置筛选
            </button>
          ) : boxTab === 'regular' && storedMons.length === 0 ? (
            <button
              type="button"
              onClick={onGoAdventure}
              className="wf-btn wf-btn-gold h-9 px-4 text-xs"
            >
              {adventureLabel === '领养搭档' ? '去领养搭档 →' : adventureLabel}
            </button>
          ) : null}
        </div>
      ) : (
        (() => {
          const totalPages = Math.max(1, Math.ceil(filteredMons.length / PC_BOX_PAGE_SIZE));
          const safePage = Math.min(page, totalPages);
          const startIdx = (safePage - 1) * PC_BOX_PAGE_SIZE;
          const pageMons = filteredMons.slice(startIdx, startIdx + PC_BOX_PAGE_SIZE);
          return (
            <>
              <div className="grid grid-cols-3 gap-2">
                {pageMons.map(({ mon, isMastered, ivTotal, level: hubLevel, stats }) => {
                  const inDaycare = daycareSlotSet.has(mon.uid);
                  const sortMetricLabel = formatSortMetricBadge(sortKey, stats);
                  const canEvolveNow = getHubEvolutionOptions(mon.speciesId, hubLevel, {
                    uniqueMeta: mon.uniqueMeta,
                    item: mon.item,
                    evoItemBag: profile?.hubBag?.evoItems,
                    patchMode: Boolean(profile?.patchMode),
                  }).some((o) => o.eligible);
                  const isStarter = starterRecord
                    ? starterRecord.uid === mon.uid
                    : preferredStarter === mon.speciesId;
                  const isPartner = partnerRecord
                    ? partnerRecord.uid === mon.uid
                    : preferredPartner === mon.speciesId;
                  const isLegacyCard = !mon.uid || mon.uid.startsWith('legacy-') || review.ambiguous;
                  return (
                    <button
                      key={mon.uid}
                      type="button"
                      onClick={() => {
                        battleAudio.playCry(mon.speciesId);
                        if (!isLegacyCard) setSelectedUid(mon.uid);
                      }}
                      className={`wf-card wf-card-interactive relative flex flex-col items-center p-2 pt-3 text-center active:scale-[0.98] ${
                        isStarter
                          ? '!border-[color:var(--skin-accent)] ring-1 ring-[color:var(--skin-accent)]/35'
                          : isPartner
                            ? '!border-[#ff9421] ring-1 ring-[#ff9421]/35'
                            : ''
                      }`}
                    >
                      <div className="absolute left-1.5 top-1.5 flex items-center gap-0.5">
                        <ItemSprite itemKey={mon.pokeball || 'poke-ball'} className="h-3.5 w-3.5" />
                        {mon.item && <ItemSprite itemKey={mon.item} className="h-3.5 w-3.5" />}
                      </div>
                      <div className="absolute right-1.5 top-1.5 flex items-center gap-0.5">
                        {isMastered && <Crown className="h-3.5 w-3.5 text-[#0ea5e9] dark:text-sky-400" />}
                        {mon.shiny && <ShinyIcon className="h-3.5 w-3.5" pulse />}
                        {(mon.uniqueMeta || mon.isUniqueVariant) && (
                          <UniqueBadge rarity={mon.uniqueMeta?.rarity ?? 'EXOTIC'} iconOnly compact />
                        )}
                      </div>

                      <PokemonSprite
                        speciesId={mon.speciesId}
                        dexNum={mon.dexNum || undefined}
                        shiny={mon.shiny}
                        costumeId={mon.uniqueMeta?.exoticTemplateId}
                        variant="sky-gen9"
                        className="mt-2 h-14 w-14 object-contain"
                      />
                      <span className="mt-0.5 max-w-full truncate text-[11px] font-black text-[var(--wf-ink)]">
                        {getSpeciesZh(mon.speciesId, mon.name)}
                      </span>
                      <div className="font-pixel-num mt-0.5 flex items-center justify-center gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        <span className="font-black text-[color:var(--skin-accent-strong)]">Lv.{hubLevel}</span>
                        {sortMetricLabel ? (
                          <span className="rounded bg-[color:var(--skin-accent)]/14 px-1 text-[9.5px] font-black text-[color:var(--skin-accent-strong)]">
                            {sortMetricLabel}
                          </span>
                        ) : (
                          !isLegacyCard && positions.has(mon.uid) && <span>#{positions.get(mon.uid)}</span>
                        )}
                      </div>
                      <div className="mt-0.5 flex max-w-full flex-wrap items-center justify-center gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        <ExoticTraitTag source={mon.uniqueMeta} compact />
                        {isStarter && (
                          <span className="wf-keep-white rounded bg-[color:var(--skin-accent)] px-1 text-[10px] font-black leading-tight text-white">
                            搭档
                          </span>
                        )}
                        {!isStarter && isPartner && (
                          <span className="wf-keep-white rounded bg-[#ff9421] px-1 text-[10px] font-black leading-tight text-white">
                            双打
                          </span>
                        )}
                        {inDaycare && (
                          <span className="wf-keep-white rounded bg-[#0284c7] px-1 text-[10px] font-black leading-tight text-white">
                            寄放
                          </span>
                        )}
                        {canEvolveNow && (
                          <span className="wf-keep-white rounded bg-emerald-600 px-1 text-[10px] font-black leading-tight text-white">
                            可进化
                          </span>
                        )}
                        <span className="truncate">
                          {getNatureZh(mon.nature)}·
                          <strong className="font-pixel-num text-[#c2410c] dark:text-[#fbbf24]">
                            {ivTotal}
                          </strong>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {totalPages > 1 && (
                <div className="wf-panel mt-1 flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(Math.max(1, safePage - 1))}
                    className="wf-btn wf-btn-slate h-9 !rounded-lg px-2.5 text-[11px] disabled:opacity-40"
                  >
                    ‹ 上一页
                  </button>
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-[var(--wf-ink)]">
                    {totalPages > 2 ? (
                      <select
                        aria-label="选择页码"
                        value={safePage}
                        onChange={(e) => goToPage(Number(e.target.value) || 1)}
                        className="font-pixel-num h-9 rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2 text-[11px] font-black text-[var(--wf-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]"
                      >
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                          <option key={p} value={p}>
                            第 {p} / {totalPages} 页
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-pixel-num">
                        第 {safePage} / {totalPages} 页
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
                    className="wf-btn wf-btn-slate h-9 !rounded-lg px-2.5 text-[11px] disabled:opacity-40"
                  >
                    下一页 ›
                  </button>
                </div>
              )}
            </>
          );
        })()
      )}

      {/* Unified Filter Bottom Sheet */}
      <PokemonFilterModal
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        state={filters}
        onChange={patchFilters}
        onReset={resetFilters}
        matchedCount={filteredMons.length}
        totalCount={currentBucketMons.length}
        hasAnyFilter={anyFilterActive}
      />

      {/* Unified Partner Cultivation & PC Management Sheet */}
      {selectedUid && profile && (
        <PartnerCultivationSheet
          profile={profile}
          monUid={selectedUid}
          showPcActions
          onReleased={(text) => setCleanupNotice({ tone: 'success', text })}
          onProfileUpdated={onProfileUpdated}
          onClose={() => setSelectedUid(null)}
          onGoTown={onGoTown}
        />
      )}
    </div>
  );
}
