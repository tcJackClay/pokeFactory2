import { useEffect, useMemo, useState } from 'react';
import { getDexSpeciesList, type DexSpeciesSummary } from '@rogue/battle-adapter';
import { getAbilityDescZh, getAbilityZh, getSpeciesZh, getTypeZh } from '@rogue/assets';
import type { PlayerProfile } from '@rogue/shared';
import { BarChart3, CheckCircle2, CircleDashed, Crown, Gem, Volume2, X } from 'lucide-react';
import { PokemonSprite } from '../components/PokemonSprite';
import { ShinyIcon } from '../components/ShinyIcon';
import { TypeBadge } from '../components/TypeBadge';
import { WfSegment } from '../components/WfUi';
import { battleAudio } from '../utils/battleAudio';

const STAT_META: Array<{ key: keyof DexSpeciesSummary['baseStats']; label: string; color: string }> = [
  { key: 'hp', label: 'HP', color: 'bg-emerald-400' },
  { key: 'atk', label: '攻击', color: 'bg-orange-400' },
  { key: 'def', label: '防御', color: 'bg-amber-400' },
  { key: 'spa', label: '特攻', color: 'bg-sky-400' },
  { key: 'spd', label: '特防', color: 'bg-indigo-400' },
  { key: 'spe', label: '速度', color: 'bg-pink-400' },
];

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

const PAGE_SIZE = 120; // 20 exact rows in 6-column grid

type EnrichedSpecies = DexSpeciesSummary & { zhName: string };
type CollectionFilter = 'all' | 'caught' | 'uncaught' | 'shiny';

const COLLECTION_FILTERS: Array<{ id: CollectionFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'caught', label: '已登录' },
  { id: 'uncaught', label: '未登录' },
  { id: 'shiny', label: '闪光' },
];

interface PokedexSpritePageProps {
  profile: PlayerProfile | null;
}

export function PokedexSpritePage({ profile }: PokedexSpritePageProps) {
  const [query, setQuery] = useState('');
  const [selectedGen, setSelectedGen] = useState(0);
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [shiny, setShiny] = useState(false);
  const [selected, setSelected] = useState<EnrichedSpecies | null>(null);
  const [detailShiny, setDetailShiny] = useState(false);
  const [activeAbilityKey, setActiveAbilityKey] = useState<string>('0');

  const caughtSet = useMemo(() => new Set(profile?.safariSpeciesIds ?? []), [profile?.safariSpeciesIds]);
  const shinySet = useMemo(() => new Set(profile?.shinySafariSpeciesIds ?? []), [profile?.shinySafariSpeciesIds]);
  const masteredSet = useMemo(() => new Set(profile?.masteredSpeciesIds ?? []), [profile?.masteredSpeciesIds]);

  const allSpecies = useMemo<EnrichedSpecies[]>(
    () =>
      getDexSpeciesList().map((s) => ({
        ...s,
        zhName: getSpeciesZh(s.id, s.name),
      })),
    []
  );

  const caughtCount = useMemo(
    () => allSpecies.reduce((acc, s) => acc + (caughtSet.has(s.id) ? 1 : 0), 0),
    [allSpecies, caughtSet]
  );

  const matched = useMemo(() => {
    const kw = query.trim().toLowerCase();
    return allSpecies.filter((s) => {
      if (selectedGen > 0 && s.gen !== selectedGen) return false;
      if (collectionFilter === 'caught' && !caughtSet.has(s.id)) return false;
      if (collectionFilter === 'uncaught' && caughtSet.has(s.id)) return false;
      if (collectionFilter === 'shiny' && !shinySet.has(s.id)) return false;
      if (!kw) return true;
      return (
        s.zhName.toLowerCase().includes(kw) ||
        s.name.toLowerCase().includes(kw) ||
        s.id.includes(kw) ||
        String(s.num) === kw ||
        s.types.some((t) => t.toLowerCase().includes(kw) || getTypeZh(t).includes(kw))
      );
    });
  }, [allSpecies, query, selectedGen, collectionFilter, caughtSet, shinySet]);

  const filtered = useMemo(() => matched.slice(0, visibleCount), [matched, visibleCount]);
  const hasMore = visibleCount < matched.length;
  const dexPct = allSpecies.length > 0 ? Math.round((caughtCount / allSpecies.length) * 100) : 0;

  useEffect(() => {
    if (!selected) return;
    setDetailShiny(shiny || shinySet.has(selected.id));
    const keys = Object.keys(selected.abilities).filter((k) => Boolean(selected.abilities[k]));
    setActiveAbilityKey(keys[0] ?? '0');
  }, [selected, shiny, shinySet]);

  const selectedAbilityEntries = useMemo(() => {
    if (!selected) return [];
    const seen = new Set<string>();
    return Object.entries(selected.abilities)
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
  }, [selected]);

  const activeAbility =
    selectedAbilityEntries.find((a) => a.slot === activeAbilityKey) ?? selectedAbilityEntries[0];

  return (
    <div className="relative flex flex-col gap-2 px-3 pb-5 pt-2 text-[var(--wf-ink)]">
      {/* Unified Compact Progress + 2-Row Filter Panel (~118px total height) */}
      <div className="wf-panel space-y-2 p-2.5">
        {/* Progress Strip + Shiny Preview Toggle */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="font-pixel-num flex items-center gap-2 text-[11px] font-black text-[var(--wf-ink)]">
              <span className="text-[#14998c]">
                {caughtCount}/{allSpecies.length}
                <span className="ml-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">({dexPct}%)</span>
              </span>
              <span className="inline-flex items-center gap-0.5 text-[#d97706]" title="已收录闪光">
                <ShinyIcon className="h-3 w-3" />
                {shinySet.size}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[#0284c7]" title="名人堂精通">
                <Crown className="h-3 w-3" />
                {masteredSet.size}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShiny((v) => !v)}
              aria-label={shiny ? '关闭闪光预览' : '开启闪光预览'}
              title={shiny ? '闪光预览：开' : '闪光预览：关'}
              className={`wf-btn h-7 w-7 shrink-0 !rounded-full p-0 ${
                shiny ? 'wf-btn-gold' : 'wf-btn-slate'
              }`}
            >
              <ShinyIcon className="h-3.5 w-3.5" pulse={shiny} />
            </button>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#1fc3b3] to-[#f59e0b] transition-[width] duration-300"
              style={{ width: `${dexPct}%` }}
            />
          </div>
        </div>

        {/* Row 1: Search Input + Compact Generation Select */}
        <div className="flex items-center gap-1.5">
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="搜索名称 / 编号 / 属性..."
            className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[#1fc3b3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1fc3b3]/40"
          />
          <select
            aria-label="筛选世代"
            value={selectedGen}
            onChange={(e) => {
              setSelectedGen(Number(e.target.value));
              setVisibleCount(PAGE_SIZE);
            }}
            className="h-8 shrink-0 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2 text-[11px] font-black text-[var(--wf-ink)] focus:border-[#1fc3b3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1fc3b3]/40"
          >
            {GENERATIONS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </div>

        {/* Row 2: 4-Segment Collection Filter */}
        <WfSegment
          size="sm"
          value={collectionFilter}
          onChange={(v) => {
            setCollectionFilter(v);
            setVisibleCount(PAGE_SIZE);
          }}
          options={COLLECTION_FILTERS.map((f) => ({
            id: f.id,
            label: f.label,
            activeTone: f.id === 'shiny' ? 'gold' : 'cyan',
          }))}
        />
      </div>

      {/* Plan C: 6-Column Ultra-Dense Icon-Only Pokédex Wall (32x32px Sprites) */}
      {filtered.length === 0 ? (
        <div className="wf-panel py-8 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
          当前筛选条件下暂无宝可梦
        </div>
      ) : (
        <div className="grid grid-cols-6 gap-1">
          {filtered.map((mon) => {
            const isCaught = caughtSet.has(mon.id);
            const isShinyCaught = shinySet.has(mon.id);
            const isMastered = masteredSet.has(mon.id);
            return (
              <button
                key={mon.id}
                type="button"
                title={`#${String(mon.num).padStart(3, '0')} ${mon.zhName}`}
                aria-label={`#${mon.num} ${mon.zhName}`}
                onClick={() => {
                  setSelected(mon);
                  battleAudio.playCry(mon.id);
                }}
                className={`wf-card wf-card-interactive relative flex flex-col items-center justify-center !rounded-lg px-0.5 py-1 active:scale-95 ${
                  isCaught ? '!border-[#1fc3b3]/65' : 'opacity-55'
                }`}
              >
                <div className="flex w-full items-center justify-between px-0.5 leading-none">
                  <span className="font-pixel-num text-[7.5px] font-bold text-[var(--wf-ink-muted)]">
                    {String(mon.num).padStart(3, '0')}
                  </span>
                  <span className="flex items-center gap-0.5">
                    {isMastered && <Crown className="h-2.5 w-2.5 text-[#0ea5e9]" />}
                    {isShinyCaught && <ShinyIcon className="h-2.5 w-2.5" />}
                  </span>
                </div>
                <PokemonSprite
                  speciesId={mon.id}
                  dexNum={mon.num}
                  shiny={shiny || isShinyCaught}
                  variant="sky-gen9"
                  alt={mon.zhName}
                  className={`h-8 w-8 object-contain ${isCaught ? '' : 'grayscale-[65%]'}`}
                />
              </button>
            );
          })}
        </div>
      )}

      {hasMore && (
        <button
          type="button"
          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          className="wf-btn wf-btn-slate h-9 w-full text-xs"
        >
          加载更多（剩余 {matched.length - filtered.length} 只）
        </button>
      )}

      {/* Slim Pixel Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/55 p-3 backdrop-blur-[2px] md:items-center"
          onClick={() => setSelected(null)}
        >
          <div
            className="wf-panel w-full max-w-[390px] p-3.5 text-[var(--wf-ink)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="font-pixel-num shrink-0 text-xs font-bold text-[var(--wf-ink-muted)]">
                  #{String(selected.num).padStart(3, '0')}
                </span>
                <h3 className="truncate text-base font-black text-[var(--wf-ink)]">{selected.zhName}</h3>
                {caughtSet.has(selected.id) ? (
                  <span className="inline-flex shrink-0 text-[#128a7e]" title="已登录图鉴" aria-label="已登录图鉴">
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
                {shinySet.has(selected.id) && (
                  <span className="inline-flex shrink-0" title="已收录闪光" aria-label="已收录闪光">
                    <ShinyIcon className="h-3.5 w-3.5" pulse />
                  </span>
                )}
                {masteredSet.has(selected.id) && (
                  <span className="inline-flex shrink-0 text-[#0ea5e9]" title="名人堂精通" aria-label="名人堂精通">
                    <Crown className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDetailShiny((v) => !v)}
                  className={`wf-btn h-7 w-7 !rounded-lg p-0 ${
                    detailShiny ? 'wf-btn-gold' : 'wf-btn-slate'
                  }`}
                  aria-label="切换闪光预览"
                  title="切换闪光预览"
                >
                  <ShinyIcon className="h-3.5 w-3.5" pulse={detailShiny} />
                </button>
                <button
                  type="button"
                  onClick={() => battleAudio.playCry(selected.id)}
                  className="wf-btn wf-btn-cyan h-7 w-7 !rounded-lg p-0"
                  aria-label="播放叫声"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="wf-btn wf-btn-slate h-7 w-7 !rounded-lg p-0"
                  aria-label="关闭"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Compact 64px Pixel Sprite + Types + Clickable Abilities */}
            <div className="mt-2.5 flex items-center gap-3 border-t border-[var(--wf-border-card)] pt-2.5">
              <button
                type="button"
                onClick={() => {
                  setDetailShiny((v) => !v);
                  battleAudio.playCry(selected.id);
                }}
                className="shrink-0 transition active:scale-95"
                title="点击切换闪光并播放叫声"
              >
                <PokemonSprite
                  speciesId={selected.id}
                  dexNum={selected.num}
                  shiny={detailShiny}
                  variant="sky-gen9"
                  alt={selected.zhName}
                  className="h-16 w-16 object-contain"
                />
              </button>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {selected.types.map((t) => (
                      <TypeBadge key={t} type={t} size="xs" />
                    ))}
                  </div>
                  <span
                    className="font-pixel-num inline-flex shrink-0 items-center gap-1 text-xs font-black text-[#e0760c]"
                    title="种族值总和"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    {selected.bst}
                  </span>
                </div>

                {/* Clickable Ability Pills (Hidden Ability marked with Gem icon, zero text label) */}
                <div className="flex flex-wrap gap-1">
                  {selectedAbilityEntries.map((ab) => {
                    const isActive = activeAbility?.slot === ab.slot;
                    return (
                      <button
                        key={ab.slot}
                        type="button"
                        onClick={() => setActiveAbilityKey(ab.slot)}
                        title={ab.isHidden ? `${ab.zhName}（隐藏特性）` : ab.zhName}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black transition ${
                          isActive
                            ? 'wf-keep-white bg-[#1fc3b3] text-white'
                            : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        {ab.isHidden && (
                          <Gem
                            className={`h-3 w-3 shrink-0 ${isActive ? 'text-[#fef08a]' : 'text-[#7c3aed]'}`}
                            aria-label="隐藏特性"
                          />
                        )}
                        {ab.zhName}
                      </button>
                    );
                  })}
                </div>

                {activeAbility?.descZh && (
                  <p className="text-[10.5px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                    {activeAbility.descZh}
                  </p>
                )}
              </div>
            </div>

            {/* Tight 6-Stat Bars */}
            <div className="mt-2.5 flex flex-col gap-1 border-t border-[var(--wf-border-card)] pt-2.5">
              {STAT_META.map((st) => {
                const val = selected.baseStats[st.key];
                const pct = Math.min(100, Math.round((val / 200) * 100));
                return (
                  <div key={st.key} className="flex items-center gap-2">
                    <span className="w-7 shrink-0 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                      {st.label}
                    </span>
                    <span className="font-pixel-num w-7 shrink-0 text-right text-[10.5px] font-black text-[var(--wf-ink)]">
                      {val}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                      <div className={`h-full rounded-full ${st.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
