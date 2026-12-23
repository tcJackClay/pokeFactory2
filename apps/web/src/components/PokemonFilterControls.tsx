import { getTypeZh } from '@rogue/assets/client';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  ChevronDown,
  Crown,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ShinyIcon } from './ShinyIcon';
import { TypeBadge } from './TypeBadge';
import { WfModal, WfSearchInput } from './WfUi';
import {
  ALL_POKEMON_TYPES,
  POKEMON_GENERATIONS,
  countAdvancedPanelFilters,
  toggleTypeSelection,
  type CommonPokemonFilterState,
  type MasteryFilter,
  type SortDirection,
  type SpecialPoolFilter,
} from '../utils/pokemonFilters';

export interface SortOption<T extends string> {
  id: T;
  label: string;
}

interface PokemonSearchFilterRowProps {
  query: string;
  onQueryChange: (next: string) => void;
  placeholder: string;
  filterOpen: boolean;
  onOpenFilter: () => void;
  advancedFilterCount: number;
}

export function PokemonSearchFilterRow({
  query,
  onQueryChange,
  placeholder,
  filterOpen,
  onOpenFilter,
  advancedFilterCount,
}: PokemonSearchFilterRowProps) {
  const filterHighlighted = filterOpen || advancedFilterCount > 0;
  return (
    <div className="flex items-center gap-1.5">
      <WfSearchInput
        value={query}
        onChange={onQueryChange}
        placeholder={placeholder}
        className="min-w-0 flex-1"
      />
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={filterOpen}
        onClick={onOpenFilter}
        className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-black transition active:scale-95 ${
          filterHighlighted
            ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)]'
            : 'border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] text-[var(--wf-ink)]'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span>筛选</span>
        {advancedFilterCount > 0 && (
          <span className="wf-keep-white font-pixel-num inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[color:var(--skin-accent)] px-1 text-[9.5px] font-black leading-none text-white">
            {advancedFilterCount}
          </span>
        )}
      </button>
    </div>
  );
}

interface PokemonSortControlProps<TSort extends string> {
  sortValue: TSort;
  sortDir: SortDirection;
  sortOptions: Array<SortOption<TSort>>;
  onSortChange: (next: TSort) => void;
  onToggleSortDir: () => void;
  sortAriaLabel?: string;
}

export function PokemonSortControl<TSort extends string>({
  sortValue,
  sortDir,
  sortOptions,
  onSortChange,
  onToggleSortDir,
  sortAriaLabel = '排序方式',
}: PokemonSortControlProps<TSort>) {
  const activeSortLabel = sortOptions.find((opt) => opt.id === sortValue)?.label ?? sortOptions[0]?.label ?? '';
  return (
    <div className="inline-flex h-8 shrink-0 items-stretch overflow-hidden rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] focus-within:border-[color:var(--skin-accent)] focus-within:ring-2 focus-within:ring-[color:var(--skin-accent)]/40">
      <div className="relative inline-flex items-center gap-0.5 pl-2 pr-1.5 text-[11px] font-black text-[var(--wf-ink)]">
        <span className="whitespace-nowrap">{activeSortLabel}</span>
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--wf-ink-muted)]" />
        <select
          aria-label={sortAriaLabel}
          value={sortValue}
          onChange={(e) => onSortChange(e.target.value as TSort)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        >
          {sortOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        onClick={onToggleSortDir}
        aria-label={sortDir === 'desc' ? '当前降序，切换升序' : '当前升序，切换降序'}
        title={sortDir === 'desc' ? '降序（点击切换升序）' : '升序（点击切换降序）'}
        className="inline-flex w-8 shrink-0 items-center justify-center border-l border-[var(--wf-border-card)] text-[color:var(--skin-accent-strong)] transition hover:bg-[var(--wf-seg-bg)] active:scale-95"
      >
        {sortDir === 'desc' ? (
          <ArrowDownWideNarrow className="h-3.5 w-3.5" />
        ) : (
          <ArrowUpNarrowWide className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}

interface PokemonQuickFilterChipsProps {
  onlyShiny: boolean;
  shinyCount: number;
  onToggleShiny: () => void;
  masteryFilter: MasteryFilter;
  masteredCount: number;
  onToggleMastery: () => void;
}

export function PokemonQuickFilterChips({
  onlyShiny,
  shinyCount,
  onToggleShiny,
  masteryFilter,
  masteredCount,
  onToggleMastery,
}: PokemonQuickFilterChipsProps) {
  const isMasteredActive = masteryFilter === 'mastered';
  const isUnmasteredActive = masteryFilter === 'unmastered';
  return (
    <>
      <button
        type="button"
        aria-pressed={onlyShiny}
        onClick={onToggleShiny}
        title="筛选闪光"
        className={`inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full border px-2.5 text-[10.5px] font-black transition active:scale-95 ${
          onlyShiny
            ? 'border-[#f59e0b] bg-amber-500/25 text-[#92400e] dark:bg-amber-400/25 dark:text-[#fde047]'
            : 'border-amber-500/25 bg-amber-500/12 text-[#b45309] dark:text-[#fbbf24]'
        }`}
      >
        <ShinyIcon className="h-3 w-3" />
        <span className="font-pixel-num">{shinyCount}</span>
      </button>
      <button
        type="button"
        aria-pressed={masteryFilter !== 'all'}
        onClick={onToggleMastery}
        title={isUnmasteredActive ? '当前：未精通（点击切换）' : '筛选名人堂精通'}
        className={`inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full border px-2.5 text-[10.5px] font-black transition active:scale-95 ${
          isMasteredActive
            ? 'border-[#0284c7] bg-sky-500/22 text-[#0369a1] dark:border-sky-400 dark:bg-sky-400/25 dark:text-sky-200'
            : isUnmasteredActive
              ? 'border-[#f59e0b] bg-amber-500/20 text-[#92400e] dark:border-amber-400 dark:bg-amber-400/20 dark:text-amber-200'
              : 'border-sky-500/25 bg-sky-500/12 text-[#0369a1] dark:text-sky-300'
        }`}
      >
        <Crown className="h-3 w-3" />
        {isUnmasteredActive ? <span>未精通</span> : <span className="font-pixel-num">{masteredCount}</span>}
      </button>
    </>
  );
}

interface PokemonActiveFilterChipsProps {
  state: CommonPokemonFilterState;
  onChange: (patch: Partial<CommonPokemonFilterState>) => void;
  onReset: () => void;
}

export function PokemonActiveFilterChips({
  state,
  onChange,
  onReset,
}: PokemonActiveFilterChipsProps) {
  const advancedCount = countAdvancedPanelFilters(state);
  if (advancedCount === 0) return null;

  const genMeta =
    state.selectedGen > 0 ? POKEMON_GENERATIONS.find((g) => g.id === state.selectedGen) : null;

  return (
    <div className="flex flex-wrap items-center gap-1 pt-0.5">
      {state.masteryFilter !== 'all' && (
        <button
          type="button"
          onClick={() => onChange({ masteryFilter: 'all' })}
          className="inline-flex h-6 items-center gap-0.5 rounded-full border border-sky-500/35 bg-sky-500/12 px-2 text-[10px] font-black text-[#0369a1] transition active:scale-95 dark:text-sky-300"
        >
          <span>{state.masteryFilter === 'mastered' ? '已精通' : '未精通'}</span>
          <X className="h-2.5 w-2.5" />
        </button>
      )}
      {state.specialFilter !== 'all' && (
        <button
          type="button"
          onClick={() => onChange({ specialFilter: 'all' })}
          className="inline-flex h-6 items-center gap-0.5 rounded-full border border-amber-500/40 bg-amber-500/12 px-2 text-[10px] font-black text-[#b45309] transition active:scale-95 dark:text-[#fbbf24]"
        >
          <span>{state.specialFilter === 'legendary' ? '传说·幻兽' : '含专属解锁'}</span>
          <X className="h-2.5 w-2.5" />
        </button>
      )}
      {genMeta && (
        <button
          type="button"
          onClick={() => onChange({ selectedGen: 0 })}
          className="inline-flex h-6 items-center gap-0.5 rounded-full border border-[color:var(--skin-accent)]/40 bg-[color:var(--skin-accent)]/12 px-2 text-[10px] font-black text-[color:var(--skin-accent-strong)] transition active:scale-95"
        >
          <span>{genMeta.shortLabel}</span>
          <X className="h-2.5 w-2.5" />
        </button>
      )}
      {state.selectedTypes.map((type) => (
        <button
          key={type}
          type="button"
          onClick={() =>
            onChange({ selectedTypes: state.selectedTypes.filter((t) => t !== type) })
          }
          className="inline-flex h-6 items-center gap-0.5 rounded-full border border-[color:var(--skin-accent)]/40 bg-[color:var(--skin-accent)]/12 px-2 text-[10px] font-black text-[var(--wf-ink)] transition active:scale-95"
        >
          <TypeBadge type={type} size="2xs" iconOnly className="h-3 w-3" />
          <span>{getTypeZh(type)}</span>
          <X className="h-2.5 w-2.5 text-[var(--wf-ink-muted)]" />
        </button>
      ))}
      <button
        type="button"
        onClick={onReset}
        className="ml-auto inline-flex h-6 items-center gap-0.5 rounded-full bg-[var(--wf-seg-bg)] px-2 text-[10px] font-black text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]"
      >
        <RotateCcw className="h-2.5 w-2.5" />
        <span>重置</span>
      </button>
    </div>
  );
}

interface PokemonFilterModalProps {
  open: boolean;
  onClose: () => void;
  state: CommonPokemonFilterState;
  onChange: (patch: Partial<CommonPokemonFilterState>) => void;
  onReset: () => void;
  matchedCount: number;
  totalCount: number;
  hasAnyFilter: boolean;
}

const MASTERY_OPTIONS: Array<{ id: MasteryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'mastered', label: '已精通' },
  { id: 'unmastered', label: '未精通' },
];

const SPECIAL_OPTIONS: Array<{ id: SpecialPoolFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'legendary', label: '传说·幻兽' },
  { id: 'has_mastery_reward', label: '含专属解锁' },
];

export function PokemonFilterModal({
  open,
  onClose,
  state,
  onChange,
  onReset,
  matchedCount,
  totalCount,
  hasAnyFilter,
}: PokemonFilterModalProps) {
  if (!open) return null;
  const activeCount = countAdvancedPanelFilters(state);

  return (
    <WfModal
      variant="sheet"
      title={
        <span className="inline-flex items-center gap-1.5">
          <span>筛选条件</span>
          <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)]">
            {matchedCount}/{totalCount}
          </span>
        </span>
      }
      onClose={onClose}
    >
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
        {/* 1. Mastery */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-black text-[var(--wf-ink-muted)]">名人堂精通</div>
          <div className="grid grid-cols-3 gap-1.5">
            {MASTERY_OPTIONS.map((opt) => {
              const active = state.masteryFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ masteryFilter: opt.id })}
                  className={`h-8.5 rounded-lg border text-[11.5px] font-black transition active:scale-95 ${
                    active
                      ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/16 text-[color:var(--skin-accent-strong)]'
                      : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Special Group */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-black text-[var(--wf-ink-muted)]">特殊分组</div>
          <div className="grid grid-cols-3 gap-1.5">
            {SPECIAL_OPTIONS.map((opt) => {
              const active = state.specialFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ specialFilter: opt.id })}
                  className={`h-8.5 rounded-lg border px-1 text-[11.5px] font-black transition active:scale-95 ${
                    active
                      ? 'border-[#f59e0b] bg-amber-500/18 text-[#b45309] dark:text-[#fbbf24]'
                      : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Generation (5-col region labels, max 3 chars, zero wrap at 360px) */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-black text-[var(--wf-ink-muted)]">世代</div>
          <div className="grid grid-cols-5 gap-1.5">
            {POKEMON_GENERATIONS.map((g) => {
              const active = state.selectedGen === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ selectedGen: g.id })}
                  className={`h-8 whitespace-nowrap rounded-lg border px-1 text-[11px] font-black transition active:scale-95 ${
                    active
                      ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/16 text-[color:var(--skin-accent-strong)]'
                      : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {g.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. 18 Types (4-col wide pills: icon + full 2-char Chinese label, zero truncation at 360px) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-[var(--wf-ink-muted)]">属性（最多选 2 个）</span>
            {state.selectedTypes.length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ selectedTypes: [] })}
                className="text-[10.5px] font-black text-[color:var(--skin-accent-strong)]"
              >
                清空属性
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {ALL_POKEMON_TYPES.map((type) => {
              const active = state.selectedTypes.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChange({ selectedTypes: toggleTypeSelection(state.selectedTypes, type, 2) })
                  }
                  className={`inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-1.5 text-[11px] font-black transition active:scale-95 ${
                    active
                      ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/18 text-[var(--wf-ink)] ring-1 ring-[color:var(--skin-accent)]/35'
                      : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  <TypeBadge type={type} size="2xs" iconOnly className="h-3.5 w-3.5" />
                  <span>{getTypeZh(type)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Fixed Bottom Action Footer */}
      <div className="mt-3 flex shrink-0 items-center gap-2 border-t border-[var(--wf-border-card)] pt-3">
        <button
          type="button"
          disabled={!hasAnyFilter && activeCount === 0}
          onClick={onReset}
          className="wf-btn wf-btn-slate h-10 gap-1 px-4 text-xs disabled:opacity-45"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>重置</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="wf-btn wf-btn-cyan h-10 flex-1 text-xs"
        >
          查看 {matchedCount} 只结果
        </button>
      </div>
    </WfModal>
  );
}
