import { useMemo, useState } from 'react';
import { getDexSpeciesList, type DexSpeciesSummary } from '@rogue/battle-adapter';
import { getAbilityDescZh, getAbilityZh, getSpeciesZh, getTypeZh, type SpriteVariant } from '@rogue/assets';
import type { PlayerProfile } from '@rogue/shared';
import { Crown, Volume2, X } from 'lucide-react';
import { PokemonSprite } from '../components/PokemonSprite';
import { TypeBadge } from '../components/TypeBadge';
import { WfBanner, WfSegment } from '../components/WfUi';
import { battleAudio } from '../utils/battleAudio';

const VARIANTS: Array<{ id: SpriteVariant; label: string }> = [
  { id: 'sky-gen9', label: '九代像素' },
  { id: 'sky-gen9-back', label: '九代背面' },
  { id: 'gen5', label: '5代像素' },
  { id: 'official', label: '官方立绘' },
];

const STAT_META: Array<{ key: keyof DexSpeciesSummary['baseStats']; label: string; color: string }> = [
  { key: 'hp', label: 'HP', color: 'bg-emerald-400' },
  { key: 'atk', label: '攻击', color: 'bg-orange-400' },
  { key: 'def', label: '防御', color: 'bg-amber-400' },
  { key: 'spa', label: '特攻', color: 'bg-sky-400' },
  { key: 'spd', label: '特防', color: 'bg-indigo-400' },
  { key: 'spe', label: '速度', color: 'bg-pink-400' },
];

const GENERATIONS = [
  { id: 0, label: '全部世代' },
  { id: 1, label: 'Gen 1 关都' },
  { id: 2, label: 'Gen 2 城都' },
  { id: 3, label: 'Gen 3 丰缘' },
  { id: 4, label: 'Gen 4 神奥' },
  { id: 5, label: 'Gen 5 合众' },
  { id: 6, label: 'Gen 6 卡洛斯' },
  { id: 7, label: 'Gen 7 阿罗拉' },
  { id: 8, label: 'Gen 8 伽勒尔' },
  { id: 9, label: 'Gen 9 帕底亚' },
];

const PAGE_SIZE = 60;

type EnrichedSpecies = DexSpeciesSummary & { zhName: string };
type CollectionFilter = 'all' | 'caught' | 'uncaught' | 'shiny' | 'mastered';

const COLLECTION_FILTERS: Array<{ id: CollectionFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'caught', label: '已登录' },
  { id: 'uncaught', label: '未登录' },
  { id: 'shiny', label: '闪光' },
  { id: 'mastered', label: '大师' },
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
  const [variant, setVariant] = useState<SpriteVariant>('sky-gen9');
  const [selected, setSelected] = useState<EnrichedSpecies | null>(null);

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
      if (collectionFilter === 'mastered' && !masteredSet.has(s.id)) return false;
      if (!kw) return true;
      return (
        s.zhName.toLowerCase().includes(kw) ||
        s.name.toLowerCase().includes(kw) ||
        s.id.includes(kw) ||
        String(s.num) === kw ||
        s.types.some((t) => t.toLowerCase().includes(kw) || getTypeZh(t).includes(kw))
      );
    });
  }, [allSpecies, query, selectedGen, collectionFilter, caughtSet, shinySet, masteredSet]);

  const filtered = useMemo(() => matched.slice(0, visibleCount), [matched, visibleCount]);
  const hasMore = visibleCount < matched.length;
  const dexPct = allSpecies.length > 0 ? Math.round((caughtCount / allSpecies.length) * 100) : 0;

  return (
    <div className="relative flex flex-col gap-2.5 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {/* Pokédex Progress Banner (No redundant eyebrow) */}
      <WfBanner
        title="精灵图鉴"
        subtitle={`${caughtCount}/${allSpecies.length} (${dexPct}%) · ★${shinySet.size} · 👑${masteredSet.size}`}
        rightSlot={
          <button
            type="button"
            onClick={() => setShiny((v) => !v)}
            className={`wf-btn px-2.5 py-1.5 text-[11px] ${
              shiny ? 'wf-btn-gold' : 'wf-btn-slate'
            }`}
          >
            {shiny ? '★ 闪光' : '☆ 普通'}
          </button>
        }
        bottomSlot={
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-[#fef08a] transition-all duration-300"
              style={{ width: `${dexPct}%` }}
            />
          </div>
        }
      />

      {/* Filter & Search Panel */}
      <div className="wf-panel space-y-2 p-2.5">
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

        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          placeholder="搜索名称 / 编号 / 属性..."
          className="h-8 w-full rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[#1fc3b3] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap gap-1">
            {VARIANTS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVariant(v.id)}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-black transition ${
                  variant === v.id
                    ? 'wf-keep-white bg-[#1fc3b3] text-white shadow-xs'
                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <span className="font-pixel-num text-[10px] font-black text-[#14998c]">
            {filtered.length}/{matched.length}
          </span>
        </div>

        {/* Gen 1 ~ Gen 9 Wrapped Pill Filter (Zero Edge Clipping on 390px) */}
        <div className="flex flex-wrap gap-1">
          {GENERATIONS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setSelectedGen(g.id);
                setVisibleCount(PAGE_SIZE);
              }}
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black transition ${
                selectedGen === g.id
                  ? 'wf-keep-white bg-[#ff9421] text-white shadow-xs'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {/* Species Grid */}
      <div className="grid grid-cols-3 gap-2">
        {filtered.map((mon) => {
          const isCaught = caughtSet.has(mon.id);
          const isShinyCaught = shinySet.has(mon.id);
          const isMastered = masteredSet.has(mon.id);
          return (
            <button
              key={mon.id}
              type="button"
              onClick={() => {
                setSelected(mon);
                battleAudio.playCry(mon.id);
              }}
              className={`wf-card wf-card-interactive relative flex flex-col items-center p-2 text-center active:scale-[0.98] ${
                isCaught ? '!border-[#1fc3b3]/65' : 'opacity-65'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <div className="flex items-center gap-0.5">
                  <span className="font-pixel-num text-[8.5px] font-bold text-[var(--wf-ink-muted)]">
                    #{String(mon.num).padStart(3, '0')}
                  </span>
                  {mon.types.map((t) => (
                    <TypeBadge key={t} type={t} size="xs" iconOnly />
                  ))}
                </div>
                <div className="flex items-center gap-0.5">
                  {isMastered && <Crown className="h-3 w-3 text-[#0ea5e9]" />}
                  {isShinyCaught && <span className="text-[10px] font-black text-[#f59e0b]">★</span>}
                  {isCaught && <span className="h-2 w-2 rounded-full bg-[#1fc3b3]" title="已登录" />}
                </div>
              </div>
              <PokemonSprite
                speciesId={mon.id}
                dexNum={mon.num}
                shiny={shiny || isShinyCaught}
                variant={variant}
                alt={mon.zhName}
                className={`h-15 w-15 object-contain ${isCaught ? '' : 'grayscale-[55%]'}`}
              />
              <span className="mt-0.5 max-w-full truncate text-[11px] font-black text-[var(--wf-ink)]">
                {mon.zhName}
              </span>
            </button>
          );
        })}
      </div>

      {hasMore && (
        <button
          type="button"
          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          className="wf-btn wf-btn-slate h-10 w-full text-xs"
        >
          加载更多宝可梦（剩余 {matched.length - filtered.length} 种）
        </button>
      )}

      {/* Pokedex Detail Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-[#0f172a]/55 p-3 backdrop-blur-[2px] md:items-center"
          onClick={() => setSelected(null)}
        >
          <div
            className="wf-panel w-full max-w-[410px] p-4 text-[var(--wf-ink)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-pixel-num text-xs font-bold text-[var(--wf-ink-muted)]">
                    #{String(selected.num).padStart(3, '0')} · Gen {selected.gen}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9.5px] font-black ${
                      caughtSet.has(selected.id)
                        ? 'bg-[#e6faf7] text-[#128a7e]'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {caughtSet.has(selected.id) ? '已登录图鉴' : '未登录'}
                  </span>
                </div>
                <h3 className="mt-0.5 text-lg font-black text-[var(--wf-ink)]">
                  {selected.zhName}{' '}
                  <span className="text-xs font-bold text-[var(--wf-ink-muted)]">{selected.name}</span>
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => battleAudio.playCry(selected.id)}
                  className="wf-btn wf-btn-cyan h-8 w-8 !rounded-lg p-0"
                  aria-label="播放叫声"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="wf-btn wf-btn-slate h-8 w-8 !rounded-lg p-0"
                  aria-label="关闭"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-4 border-t border-[var(--wf-border-card)] pt-3">
              <PokemonSprite
                speciesId={selected.id}
                dexNum={selected.num}
                shiny={shiny}
                variant="official"
                alt={selected.zhName}
                className="h-24 w-24 shrink-0 object-contain"
              />
              <div className="flex flex-1 flex-col gap-1.5 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {selected.types.map((t) => (
                    <TypeBadge key={t} type={t} size="xs" />
                  ))}
                </div>
                <div className="text-[11px] font-bold text-[var(--wf-ink)]">
                  特性：
                  {Object.values(selected.abilities)
                    .filter(Boolean)
                    .map((ab) => getAbilityZh(ab, ab))
                    .join(' / ')}
                </div>
                {selected.abilities['0'] && getAbilityDescZh(selected.abilities['0']) && (
                  <div className="text-[10px] font-medium text-[var(--wf-ink-muted)]">
                    {getAbilityDescZh(selected.abilities['0'])}
                  </div>
                )}
                <div className="font-pixel-num text-xs font-black text-[#e0760c]">
                  BST {selected.bst}
                </div>
              </div>
            </div>

            {/* 6-Stat Bars */}
            <div className="mt-3 flex flex-col gap-1.5">
              {STAT_META.map((st) => {
                const val = selected.baseStats[st.key];
                const pct = Math.min(100, Math.round((val / 200) * 100));
                return (
                  <div key={st.key} className="flex items-center gap-2 text-xs">
                    <span className="w-8 shrink-0 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                      {st.label}
                    </span>
                    <span className="font-pixel-num w-8 shrink-0 text-right text-[11px] font-black text-[var(--wf-ink)]">
                      {val}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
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
