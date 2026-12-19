import { useMemo, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { getItemEvolutionsForMon, getMonPendingEvoIds } from '@rogue/battle-adapter/battle';
import { DUAL_EVO_TO_HELD_ITEM_ID, getEvoItemMeta, getMaxPartySize } from '@rogue/core';
import type { PlayerProfile, RogueMonInstance, RunState } from '@rogue/shared';
import { Bell, BellOff, BookOpen, Sparkles } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { NoticeBar, WfModal } from './WfUi';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';
import { actionUi } from '../data/uiStrings';

export interface ReadyEvoItemOption {
  targetSpeciesId: string;
  itemId: string;
  itemNameZh: string;
  stockQty: number;
  usable: boolean;
}

export interface PartyReadyEvoEntry {
  mon: RogueMonInstance;
  levelTargets: string[];
  itemOptions: ReadyEvoItemOption[];
}

export function getPartyReadyEvoEntries(
  run: RunState,
  includeSuppressed = true
): PartyReadyEvoEntry[] {
  if (run.activeCurses?.includes('curse_everstone')) return [];
  const entries: PartyReadyEvoEntry[] = [];
  const evoStoneStock = run.bag.evoItems?.['evo-stone'] ?? 0;

  for (const mon of run.party) {
    if (mon.currentHp <= 0) continue;
    if (!includeSuppressed && mon.suppressEvoPrompt) continue;
    const levelTargets = getMonPendingEvoIds(mon);
    const equippedNorm = mon.item ? mon.item.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
    const rawItemPairs = getItemEvolutionsForMon(mon.speciesId);
    const itemOptions: ReadyEvoItemOption[] = [];
    for (const pair of rawItemPairs) {
      const exactStock = run.bag.evoItems?.[pair.itemId] ?? 0;
      const dualHeldId = DUAL_EVO_TO_HELD_ITEM_ID[pair.itemId];
      const dualHeldStock = dualHeldId ? (run.bag.heldItems?.[dualHeldId] ?? 0) : 0;
      const dualEquipped = Boolean(dualHeldId && equippedNorm === dualHeldId);
      const totalStock = exactStock + dualHeldStock + (dualEquipped ? 1 : 0);
      const usable = totalStock > 0 || evoStoneStock > 0;
      if (!usable) continue;
      const meta = getEvoItemMeta(pair.itemId);
      itemOptions.push({
        targetSpeciesId: pair.targetSpeciesId,
        itemId: totalStock > 0 ? pair.itemId : 'evo-stone',
        itemNameZh: totalStock > 0 ? (meta?.nameZh ?? pair.itemId) : '通用进化石',
        stockQty: totalStock > 0 ? totalStock : evoStoneStock,
        usable: true,
      });
    }
    if (levelTargets.length > 0 || itemOptions.length > 0) {
      entries.push({ mon, levelTargets, itemOptions });
    }
  }
  return entries;
}

interface PartyEvolutionModalProps {
  profileId: string;
  run: RunState;
  onRunUpdated: (run: RunState, profile?: PlayerProfile) => void;
  onJumpToMoves?: (monUid: string) => void;
  onClose: () => void;
}

export function PartyEvolutionModal({
  profileId,
  run,
  onRunUpdated,
  onJumpToMoves,
  onClose,
}: PartyEvolutionModalProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const everstoneBlocked = Boolean(run.activeCurses?.includes('curse_everstone'));
  const entries = useMemo(() => getPartyReadyEvoEntries(run, true), [run]);

  const handleEvolve = async (mon: RogueMonInstance, targetSpeciesId: string, evoItemId?: string) => {
    if (busyKey) return;
    const key = `${mon.uid}-${targetSpeciesId}-${evoItemId ?? 'lv'}`;
    setBusyKey(key);
    setFeedback(null);
    const oldNameZh = getSpeciesZh(mon.speciesId, mon.name);
    const newNameZh = getSpeciesZh(targetSpeciesId, targetSpeciesId);
    try {
      const res = await apiFetch(`/api/runs/${profileId}/evolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monUid: mon.uid,
          targetSpeciesId,
          ...(evoItemId ? { useEvoStone: true, evoItemId } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        run?: RunState;
        profile?: PlayerProfile;
        clonedShedinja?: boolean;
        error?: string;
      };
      if (!res.ok || !data.run) {
        setFeedback({ tone: 'err', text: data.error || '进化失败' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onRunUpdated(data.run, data.profile);
      const updatedMon = data.run.party.find((m) => m.uid === mon.uid);
      const nextEvos = updatedMon ? getMonPendingEvoIds(updatedMon) : [];
      const shedinjaNote = data.clonedShedinja ? ' 附赠脱壳忍者入队！' : '';
      setFeedback({
        tone: 'ok',
        text:
          nextEvos.length > 0
            ? `${oldNameZh} 进化为 ${newNameZh}！${shedinjaNote}（可继续二段进化）`
            : `${oldNameZh} 进化为 ${newNameZh}！${shedinjaNote}`,
      });
    } catch {
      setFeedback({ tone: 'err', text: actionUi.evolutionPending });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleSuppress = async (mon: RogueMonInstance) => {
    if (busyKey) return;
    setBusyKey(`mute-${mon.uid}`);
    try {
      const nextSuppressed = !mon.suppressEvoPrompt;
      const res = await apiFetch(`/api/runs/${profileId}/toggle-evo-prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: mon.uid, suppressed: nextSuppressed }),
      });
      const data = (await res.json().catch(() => ({}))) as { run?: RunState; error?: string };
      if (!res.ok || !data.run) {
        setFeedback({ tone: 'err', text: data.error || '切换提醒状态失败' });
        return;
      }
      onRunUpdated(data.run);
      setFeedback({
        tone: 'ok',
        text: nextSuppressed
          ? `已隐藏 ${getSpeciesZh(mon.speciesId, mon.name)} 的进化红点（仍可随时手动进化）`
          : `已恢复 ${getSpeciesZh(mon.speciesId, mon.name)} 的进化提醒`,
      });
    } catch {
      setFeedback({ tone: 'err', text: '网络异常，请稍后重试' });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <WfModal
      variant="sheet"
      onClose={onClose}
      panelClassName="max-h-[82dvh] max-w-[420px] md:!rounded-2xl"
      title={
        <>
          <Sparkles className="h-4 w-4 text-[#e0760c]" />
          <span>队伍手动进化清单</span>
          <span className="font-pixel-num rounded-md bg-[#ff9421]/15 px-1.5 py-0.5 text-[10px] font-black text-[#e0760c]">
            {entries.length} 只可进化
          </span>
        </>
      }
    >
        <p className="shrink-0 pb-2 text-[11px] font-bold text-[var(--wf-ink-muted)]">
          所有进化均为纯手动触发，支持多段连续进化；携带进化奇石可点右侧铃铛静音红点。
        </p>

        {feedback && (
          <NoticeBar
            tone={feedback.tone === 'ok' ? 'success' : 'error'}
            variant="inline"
            className="mb-2 shrink-0"
          >
            {feedback.text}
          </NoticeBar>
        )}

        <div className="min-h-0 flex-1 divide-y divide-[var(--wf-border-card)] overflow-y-auto pr-0.5">
          {everstoneBlocked ? (
            <div className="py-8 text-center text-xs font-bold text-rose-500">
              【不变之石诅咒】生效中，本局无法进化
            </div>
          ) : entries.length === 0 ? (
            <div className="py-8 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
              当前队伍均已完成进化或暂未达到进化条件
            </div>
          ) : (
            entries.map(({ mon, levelTargets, itemOptions }) => {
              const pendingMoveCount = mon.pendingLearnMoves?.length ?? 0;
              return (
                <div key={mon.uid} className="flex flex-col gap-2 py-2.5 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <PokemonSprite
                        speciesId={mon.speciesId}
                        dexNum={mon.dexNum}
                        shiny={mon.shiny}
                        variant="gen5"
                        className="h-10 w-10 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-black">
                          {mon.shiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
                          <span className="truncate">{getSpeciesZh(mon.speciesId, mon.name)}</span>
                          <span className="font-pixel-num text-[10.5px] text-[#0284c7]">
                            Lv.{mon.level}
                          </span>
                        </div>
                        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          HP {mon.currentHp}/{mon.maxHp}
                          {mon.suppressEvoPrompt ? ' · 已静音红点' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {pendingMoveCount > 0 && onJumpToMoves && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onJumpToMoves(mon.uid);
                          }}
                          className="wf-btn wf-btn-cyan h-7 gap-1 !rounded-lg px-2 text-[10px]"
                        >
                          <BookOpen className="h-3 w-3" />
                          <span>新招×{pendingMoveCount}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleToggleSuppress(mon)}
                        title={mon.suppressEvoPrompt ? '恢复进化红点提示' : '忽略进化红点（适合进化奇石）'}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                          mon.suppressEvoPrompt
                            ? 'bg-slate-500/15 text-[var(--wf-ink-muted)]'
                            : 'bg-[#ff9421]/15 text-[#e0760c]'
                        }`}
                      >
                        {mon.suppressEvoPrompt ? (
                          <BellOff className="h-3.5 w-3.5" />
                        ) : (
                          <Bell className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {mon.speciesId === 'nincada' && run.party.length >= getMaxPartySize(run.activeCurses) && (
                    <div className="rounded-lg bg-amber-500/12 px-2 py-1 text-[10px] font-bold text-[#b45309] dark:text-[#fbbf24]">
                      当前队伍已满，土居忍士进化后不会附赠脱壳忍者（需空出 1 个队位）。
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {levelTargets.map((targetId) => (
                      <button
                        key={`lv-${targetId}`}
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleEvolve(mon, targetId)}
                        className="wf-btn wf-btn-gold h-8 flex-1 gap-1 !rounded-lg px-2.5 text-[11px]"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          免费进化 → {getSpeciesZh(targetId, targetId)}
                        </span>
                      </button>
                    ))}
                    {itemOptions.map((opt) => (
                      <button
                        key={`it-${opt.targetSpeciesId}-${opt.itemId}`}
                        type="button"
                        disabled={Boolean(busyKey) || !opt.usable}
                        onClick={() => handleEvolve(mon, opt.targetSpeciesId, opt.itemId)}
                        className="wf-btn wf-btn-emerald h-8 flex-1 gap-1 !rounded-lg px-2.5 text-[11px]"
                      >
                        <ItemSprite itemKey={opt.itemId} className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          {opt.itemNameZh}(余{opt.stockQty}) → {getSpeciesZh(opt.targetSpeciesId, opt.targetSpeciesId)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
    </WfModal>
  );
}
