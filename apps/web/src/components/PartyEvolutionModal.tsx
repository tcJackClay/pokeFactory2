import { useMemo, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets';
import { getItemEvolutionsForMon, getMonPendingEvoIds } from '@rogue/battle-adapter';
import { DUAL_EVO_TO_HELD_ITEM_ID, getEvoItemMeta } from '@rogue/core';
import type { RogueMonInstance, RunState } from '@rogue/shared';
import { Bell, BellOff, BookOpen, Sparkles, X } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';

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
        itemNameZh: totalStock > 0 ? (meta?.nameZh ?? pair.itemId) : '进化奇石(通用)',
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
  onRunUpdated: (run: RunState) => void;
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
      const data = (await res.json()) as { run?: RunState; error?: string };
      if (!res.ok || !data.run) {
        setFeedback({ tone: 'err', text: data.error || '进化失败' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onRunUpdated(data.run);
      const updatedMon = data.run.party.find((m) => m.uid === mon.uid);
      const nextEvos = updatedMon ? getMonPendingEvoIds(updatedMon) : [];
      setFeedback({
        tone: 'ok',
        text:
          nextEvos.length > 0
            ? `${oldNameZh} 进化为 ${newNameZh}！（可继续二段进化）`
            : `${oldNameZh} 进化为 ${newNameZh}！`,
      });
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
      const data = (await res.json()) as { run?: RunState; error?: string };
      if (res.ok && data.run) {
        onRunUpdated(data.run);
        setFeedback({
          tone: 'ok',
          text: nextSuppressed
            ? `已隐藏 ${getSpeciesZh(mon.speciesId, mon.name)} 的进化红点（仍可随时手动进化）`
            : `已恢复 ${getSpeciesZh(mon.speciesId, mon.name)} 的进化提醒`,
        });
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/55 p-2.5 backdrop-blur-[2px] md:items-center"
      onClick={onClose}
    >
      <div
        className="wf-panel flex max-h-[82dvh] w-full max-w-[420px] flex-col overflow-hidden p-4 text-[var(--wf-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 pb-2.5">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[#e0760c]" />
            <h3 className="text-sm font-black">队伍手动进化清单</h3>
            <span className="font-pixel-num rounded-md bg-[#ff9421]/15 px-1.5 py-0.5 text-[10px] font-black text-[#e0760c]">
              {entries.length} 只可进化
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wf-btn wf-btn-slate h-8 w-8 !rounded-lg p-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="shrink-0 pb-2 text-[11px] font-bold text-[var(--wf-ink-muted)]">
          所有进化均为纯手动触发，支持多段连续进化；携带进化奇石可点右侧铃铛静音红点。
        </p>

        {feedback && (
          <div
            className={`mb-2 shrink-0 rounded-xl px-3 py-1.5 text-xs font-black ${
              feedback.tone === 'ok'
                ? 'bg-[#1fc3b3]/15 text-[#128a7e]'
                : 'bg-rose-500/15 text-[#be123c]'
            }`}
          >
            {feedback.text}
          </div>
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
      </div>
    </div>
  );
}
