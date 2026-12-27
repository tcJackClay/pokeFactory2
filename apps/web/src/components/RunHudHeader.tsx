import { getSpeciesZh } from '@rogue/assets/client';
import { getEffectiveSpeciesBst } from '@rogue/battle-adapter/dex';
import { evaluateCardLeaderboardContract, getMaxPartySize } from '@rogue/core';
import type { RunState } from '@rogue/shared';
import { Droplets, Lock, Shield, Snowflake, Star, Trophy } from 'lucide-react';
import { FlatCrownIcon, GimmickIcon, PatchModeIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import type { PrepTab } from './PartyPrepDrawer';
import { PokemonSprite } from './PokemonSprite';
import { PrepTriggerButton } from './PrepTriggerButton';
import { flaskAction } from '../utils/recoveryFeedback';
import { RunCharmsCursesTrigger } from './RunCharmsCursesTrigger';
import { ShinyIcon } from './ShinyIcon';

export interface RunHudHeaderProps {
  run: RunState;
  busyNodeAction: boolean;
  onUseFlask: () => void;
  onOpenPrep: () => void;
  onOpenPrepForMon?: (monUid: string, tab?: PrepTab) => void;
  prepBadgeCount?: number;
  readyEvoUids?: string[];
  todoMonUids?: string[];
  onRequestAbandon?: () => void;
  partyMode?: 'map' | 'select';
  selectedMonUid?: string;
  onSelectMonUid?: (monUid: string) => void;
  compact?: boolean;
}

export function RunHudHeader({
  run,
  busyNodeAction,
  onUseFlask,
  onOpenPrep,
  onOpenPrepForMon,
  prepBadgeCount = 0,
  readyEvoUids = [],
  todoMonUids = [],
  onRequestAbandon,
  partyMode = 'map',
  selectedMonUid,
  onSelectMonUid,
  compact = false,
}: RunHudHeaderProps) {
  const isSeasonalRun = Boolean(run.seasonalEventId);
  const seasonalTotalStages = run.maxStages ?? 3;
  const stageLabel =
    isSeasonalRun
      ? `冬夜收集 ${Math.min(run.stage + 1, seasonalTotalStages)}/${seasonalTotalStages}`
      : (run.victoryLapCount ?? 0) > 0
        ? `冠军连战 #${run.victoryLapCount}`
        : run.stage < 8
          ? `道馆 ${run.stage + 1}/8`
          : run.stage < 12
            ? `四天王 ${run.stage - 7}/4`
            : run.stage === 12
              ? '冠军战'
              : '最终冠军';

  const flaskCharges = run.flaskCharges ?? 3;
  const flaskMax = run.flaskMaxCharges ?? 3;
  const partyNeedsHeal = run.party.some(
    (m) => m.currentHp > 0 && (m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp))
  );
  const maxParty = getMaxPartySize(run.activeCurses);
  const activeSelectedUid =
    partyMode === 'select'
      ? (selectedMonUid && run.party.some((m) => m.uid === selectedMonUid)
          ? selectedMonUid
          : run.party[0]?.uid)
      : null;

  return (
    <>
      {/* 1. Shared Run Status & Action Bar (anchored single-line action bar + optional compact meta strip) */}
      <div className="shrink-0 border-b-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-2.5 py-1.5 shadow-[0_2px_6px_rgba(36,52,71,0.06)]">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1">
            <span
              className={`wf-keep-white inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-black text-white shadow-xs ${
                isSeasonalRun
                  ? 'bg-gradient-to-r from-[#15803d] to-[#dc2626]'
                  : run.stage >= 12
                    ? 'bg-gradient-to-r from-[#f59e0b] to-[#ea580c]'
                    : run.stage >= 8
                      ? 'bg-gradient-to-r from-[#8b5cf6] to-[#6366f1]'
                      : 'bg-gradient-to-r from-[color:var(--skin-btn-from)] to-[color:var(--skin-btn-to)]'
              }`}
            >
              {isSeasonalRun ? (
                <Snowflake className="h-3 w-3 shrink-0" />
              ) : (
                <Shield className="h-3 w-3 shrink-0" />
              )}
              {stageLabel}
            </span>
            {run.patchMode && (
              <span
                className="inline-flex shrink-0 items-center"
                title="补丁模式"
                aria-label="补丁模式"
              >
                <PatchModeIcon
                  variant="badge"
                  className="h-5 w-5 drop-shadow-[0_1px_2px_rgba(124,58,237,0.45)]"
                />
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {run.healingFlaskEnabled && (
              <button
                type="button"
                disabled={busyNodeAction || flaskCharges <= 0 || !partyNeedsHeal}
                onClick={onUseFlask}
                className={`wf-btn h-8 !rounded-lg px-2 text-[10.5px] ${
                  flaskCharges > 0 && partyNeedsHeal ? 'wf-btn-cyan' : 'wf-btn-slate opacity-60'
                }`}
                title={flaskAction}
                aria-label={`${flaskAction}，剩余 ${flaskCharges}/${flaskMax}`}
              >
                <Droplets className="mr-0.5 h-3 w-3" />
                <span className="font-pixel-num">
                  {flaskCharges}/{flaskMax}
                </span>
              </button>
            )}
            <PrepTriggerButton
              variant="bar"
              badgeCount={prepBadgeCount}
              onClick={onOpenPrep}
              className="!h-8 !px-2 !text-[10.5px]"
            />
            {onRequestAbandon && (
              <div className="ml-0.5 border-l border-[var(--wf-border-card)] pl-1">
                <button
                  type="button"
                  onClick={onRequestAbandon}
                  className="wf-btn wf-btn-slate h-8 !rounded-lg px-2 text-[10.5px] !text-[#be123c] dark:!text-[#fda4af]"
                >
                  {run.badges >= 1 ? '结束' : '放弃'}
                </button>
              </div>
            )}
          </div>
        </div>

        {((run.activeCharms?.length ?? 0) > 0 ||
          (run.activeCurses?.length ?? 0) > 0 ||
          (run.enabledGimmicks?.length ?? 0) > 0) && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <RunCharmsCursesTrigger
              activeCharms={run.activeCharms}
              activeCurses={run.activeCurses}
              variant="bar"
            />
            {(run.enabledGimmicks?.length ?? 0) > 0 && (
              <span
                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-pink-500/12 px-1.5 py-0.5"
                title="已启用对战特殊机制"
              >
                {(run.enabledGimmicks ?? []).map((g) => (
                  <GimmickIcon key={g} kind={g} className="h-3 w-3" />
                ))}
              </span>
            )}
          </div>
        )}

        {/* Grouped Journey Progress (3-stage Winter Expedition vs 14-Stage Orthodox) */}
        {!compact &&
          (isSeasonalRun ? (
            <div className="mt-1.5 flex items-center gap-2">
              <div className="flex flex-1 items-center gap-1.5">
                <span className="shrink-0 text-[10px] font-black text-[#166534] dark:text-emerald-300">
                  雪原远征
                </span>
                <div className="flex flex-1 items-center gap-1">
                  {Array.from({ length: seasonalTotalStages }, (_, idx) => {
                    const done = idx < run.stage;
                    const curr = idx === run.stage;
                    return (
                      <span
                        key={idx}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          done
                            ? 'bg-[#15803d] dark:bg-emerald-400'
                            : curr
                              ? 'bg-[#22c55e] ring-2 ring-[#22c55e]/35'
                              : 'bg-[var(--wf-seg-bg)]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
              {run.seasonalUniqueOffer && (
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-black ${
                    run.seasonalUniqueResolved
                      ? 'bg-[#15803d]/15 text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-[#dc2626]/12 text-[#b91c1c] dark:bg-rose-500/20 dark:text-rose-300'
                  }`}
                >
                  {run.seasonalUniqueResolved
                    ? '活动独特已收 ✓'
                    : `目标·${getSpeciesZh(run.seasonalUniqueOffer.speciesId, run.seasonalUniqueOffer.name)}`}
                </span>
              )}
            </div>
          ) : (
        <div className="mt-1.5 flex items-center gap-2">
          <div className="flex flex-1 items-center gap-1">
            <span className="shrink-0 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">道馆</span>
            <div className="flex flex-1 items-center gap-0.5">
              {Array.from({ length: 8 }, (_, idx) => {
                const done = idx < run.stage;
                const curr = idx === run.stage;
                return (
                  <span
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      done
                        ? 'bg-[color:var(--skin-accent)]'
                        : curr
                          ? 'bg-[color:var(--skin-accent)] ring-2 ring-[color:var(--skin-accent)]/35'
                          : 'bg-[var(--wf-seg-bg)]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
          <div className="flex w-[26%] items-center gap-1">
            <span className="shrink-0 text-[10px] font-black text-[#7c3aed] dark:text-[#c4b5fd]">天王</span>
            <div className="flex flex-1 items-center gap-0.5">
              {Array.from({ length: 4 }, (_, i) => {
                const idx = 8 + i;
                const done = idx < run.stage;
                const curr = idx === run.stage;
                return (
                  <span
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      done
                        ? 'bg-[#8b5cf6]'
                        : curr
                          ? 'bg-[#a855f7] ring-2 ring-[#a855f7]/35'
                          : 'bg-[#a855f7]/20'
                    }`}
                  />
                );
              })}
            </div>
          </div>
          <div className="flex w-[16%] items-center gap-1" title="冠军战">
            <FlatCrownIcon className="h-3 w-3 text-[#d97706] dark:text-[#fbbf24]" />
            <div className="flex flex-1 items-center gap-0.5">
              {Array.from({ length: 2 }, (_, i) => {
                const idx = 12 + i;
                const done = idx < run.stage;
                const curr = idx === run.stage;
                return (
                  <span
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      done
                        ? 'bg-[#f59e0b]'
                        : curr
                          ? 'bg-[#fbbf24] ring-2 ring-[#fbbf24]/45'
                          : 'bg-[#f59e0b]/25'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
          ))}

        {!isSeasonalRun && (() => {
          const contract = evaluateCardLeaderboardContract(run, {
            getEffectiveBst: (m) =>
              getEffectiveSpeciesBst(m.speciesId, m.item, m.ability, Boolean(run.patchMode)),
          });
          if (!contract.hasContract) return null;
          return (
            <div
              className={`mt-1.5 flex items-center justify-between gap-2 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                contract.intact
                  ? 'bg-[#f59e0b]/12 text-[#b45309] dark:text-[#fbbf24]'
                  : 'bg-[#e11d48]/10 text-[#e11d48] dark:text-[#fda4af]'
              }`}
            >
              <span className="inline-flex shrink-0 items-center gap-1 font-black">
                <Trophy className="h-3 w-3 shrink-0" />
                {contract.labelZh}
              </span>
              <span className="truncate text-right">{contract.statusZh}</span>
            </div>
          );
        })()}
      </div>

      {/* 2. Shared Interactive 6-Slot Party Strip */}
      <div className="shrink-0 border-b border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2 py-1.5">
        <div className="grid grid-cols-6 gap-1">
          {Array.from({ length: 6 }, (_, i) => {
            if (i >= maxParty) {
              return (
                <div
                  key={i}
                  className="flex h-[54px] flex-col items-center justify-center rounded-xl border border-dashed border-[#f43f5e]/45 bg-[#f43f5e]/12 text-[10px] font-black text-[#e11d48] dark:text-[#fda4af]"
                >
                  <Lock className="h-3 w-3" />
                  <span>锁定</span>
                </div>
              );
            }
            const m = run.party[i];
            if (!m) {
              return (
                <div
                  key={i}
                  aria-label="空队位"
                  className="flex h-[54px] items-center justify-center rounded-xl border border-dashed border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)]/40"
                />
              );
            }
            const pct = Math.max(0, Math.min(100, (m.currentHp / Math.max(1, m.maxHp)) * 100));
            const hpColor = pct > 50 ? 'bg-[#22c55e]' : pct > 22 ? 'bg-[#f59e0b]' : 'bg-[#ef4444]';
            const isSelected = activeSelectedUid === m.uid;
            const isDoubles = run.battleFormat === 'DOUBLES';
            const hasMonTodo =
              todoMonUids.includes(m.uid) ||
              (m.pendingLearnMoves?.length ?? 0) > 0 ||
              readyEvoUids.includes(m.uid);
            return (
              <button
                key={m.uid}
                type="button"
                aria-label={`${getSpeciesZh(m.speciesId, m.name)} Lv.${m.level}`}
                aria-pressed={partyMode === 'select' ? isSelected : undefined}
                onClick={() => {
                  if (partyMode === 'select') {
                    onSelectMonUid?.(m.uid);
                    return;
                  }
                  const isFainted = m.currentHp <= 0;
                  const canEvo = readyEvoUids.includes(m.uid);
                  const hasPendingMoves = (m.pendingLearnMoves?.length ?? 0) > 0;
                  const needsHeal = isFainted || m.currentHp < m.maxHp || Boolean(m.status);
                  const targetTab: PrepTab = isFainted
                    ? 'heals'
                    : canEvo
                      ? 'stats'
                      : hasPendingMoves
                        ? 'moves'
                        : needsHeal
                          ? 'heals'
                          : 'moves';
                  if (onOpenPrepForMon) onOpenPrepForMon(m.uid, targetTab);
                  else onOpenPrep();
                }}
                className={`wf-card relative flex h-[54px] flex-col items-center justify-between overflow-hidden px-1 py-0.5 transition active:scale-[0.97] ${
                  isSelected
                    ? '!border-[color:var(--skin-accent)] ring-2 ring-[color:var(--skin-accent)]/45'
                    : i === 0 && partyMode === 'map'
                      ? '!border-[color:var(--skin-accent)]/70'
                      : ''
                }`}
              >
                {i === 0 ? (
                  <span
                    title="首发"
                    aria-label="首发"
                    className="wf-keep-white absolute left-0 top-0 inline-flex items-center justify-center rounded-br bg-[color:var(--skin-accent)] p-0.5 text-white"
                  >
                    <FlatCrownIcon className="h-2.5 w-2.5" />
                  </span>
                ) : isDoubles && i === 1 ? (
                  <span
                    title="副手"
                    aria-label="副手"
                    className="wf-keep-white absolute left-0 top-0 inline-flex items-center justify-center rounded-br bg-[#0284c7] p-0.5 text-white"
                  >
                    <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  </span>
                ) : null}
                {m.shiny && (
                  <ShinyIcon
                    className={`absolute h-3 w-3 ${
                      i === 0 || (isDoubles && i === 1) ? 'left-0.5 top-3.5' : 'left-0.5 top-0.5'
                    }`}
                  />
                )}

                <div className="absolute right-0.5 top-0.5 flex items-center gap-0.5">
                  {hasMonTodo && (
                    <span
                      title="有待整备项"
                      className="h-1.5 w-1.5 rounded-full bg-amber-400 ring-1 ring-slate-900/20"
                    />
                  )}
                  {m.status && <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444]" />}
                  {m.item && <ItemSprite itemKey={m.item} className="h-3.5 w-3.5" />}
                </div>

                <PokemonSprite
                  speciesId={m.speciesId}
                  dexNum={m.dexNum}
                  shiny={m.shiny}
                  costumeId={m.uniqueMeta?.exoticTemplateId}
                  variant="sky-gen9"
                  className={`h-9 w-9 object-contain ${m.currentHp <= 0 ? 'grayscale opacity-60' : ''}`}
                />
                <div className="flex w-full items-center gap-0.5">
                  <span className="font-pixel-num shrink-0 text-[8px] font-black leading-none text-[var(--wf-ink-muted)]">
                    {m.level}
                  </span>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                    <div className={`h-full transition-[width] ${hpColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
