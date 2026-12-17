import { useState } from 'react';
import { getAbilityZh, getMoveZh, getNatureZh, getSpeciesZh, getTypeZh } from '@rogue/assets';
import { getItemEvolutionIds } from '@rogue/battle-adapter';
import { getHeldItemMeta, getHeldItemZh, TM_CATALOG } from '@rogue/core';
import type { BagHealItemId, RunState } from '@rogue/shared';
import { ArrowUpCircle, Backpack, Sparkles, X } from 'lucide-react';
import { ItemUsageIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { WfSegment } from './WfUi';

const HEAL_META: Array<{ id: BagHealItemId; label: string }> = [
  { id: 'potion', label: '伤药 +20' },
  { id: 'super-potion', label: '好伤药 +60' },
  { id: 'hyper-potion', label: '厉害伤药 +120' },
  { id: 'full-restore', label: '全复药' },
  { id: 'revive', label: '活力碎片' },
  { id: 'max-ether', label: 'PP 多项全补剂' },
];

interface PartyPrepDrawerProps {
  profileId: string;
  run: RunState;
  onRunUpdated: (run: RunState) => void;
  onClose: () => void;
}

export function PartyPrepDrawer({ profileId, run, onRunUpdated, onClose }: PartyPrepDrawerProps) {
  const [selectedUid, setSelectedUid] = useState<string>(run.party[0]?.uid ?? '');
  const [subTab, setSubTab] = useState<'items' | 'tms' | 'heals'>('items');
  const [pendingTmId, setPendingTmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const selectedIdx = Math.max(
    0,
    run.party.findIndex((m) => m.uid === selectedUid)
  );
  const selectedMon = run.party[selectedIdx] ?? run.party[0];

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 2200);
  };

  const postAndSync = async (url: string, body: unknown, okMsg: string) => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok && data.run) {
        onRunUpdated(data.run as RunState);
        flash(okMsg);
      } else {
        flash(data?.error || '操作失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSetLead = async (idx: number) => {
    if (idx === 0) return;
    await postAndSync(
      `/api/runs/${profileId}/reorder-party`,
      { fromIndex: idx, toIndex: 0 },
      '已设为首发'
    );
  };

  const handleEquipItem = async (itemId: string) => {
    if (!selectedMon) return;
    await postAndSync(
      `/api/runs/${profileId}/equip-item`,
      { monUid: selectedMon.uid, itemId },
      itemId ? `已装备「${getHeldItemZh(itemId)}」` : '已卸下携带道具'
    );
  };

  const handleUseTm = async (moveId: string, replaceSlotIndex?: number) => {
    if (!selectedMon) return;
    setPendingTmId(null);
    await postAndSync(
      `/api/runs/${profileId}/use-tm`,
      { monUid: selectedMon.uid, moveId, replaceSlotIndex },
      `已学会招式「${getMoveZh(moveId, moveId)}」！`
    );
  };

  const handleUseHeal = async (itemId: BagHealItemId) => {
    if (!selectedMon) return;
    await postAndSync(
      `/api/runs/${profileId}/use-heal`,
      { monUid: selectedMon.uid, itemId },
      '恢复道具已生效！'
    );
  };

  const handleUseEvoStone = async (targetSpeciesId: string) => {
    if (!selectedMon) return;
    await postAndSync(
      `/api/runs/${profileId}/evolve`,
      { monUid: selectedMon.uid, targetSpeciesId, useEvoStone: true },
      `已进化为 ${getSpeciesZh(targetSpeciesId, targetSpeciesId)}！`
    );
  };

  const evoStoneCount = run.bag.evoItems?.['evo-stone'] ?? 0;
  const everstoneBlocked = Boolean(run.activeCurses?.includes('curse_everstone'));
  const directEvoTargets =
    selectedMon && selectedMon.currentHp > 0 && evoStoneCount > 0 && !everstoneBlocked
      ? getItemEvolutionIds(selectedMon.speciesId)
      : [];

  const heldEntries = Object.entries(run.bag.heldItems ?? {}).filter(([, count]) => count > 0);
  const tmEntries = Object.entries(run.bag.tms ?? {}).filter(([, count]) => count > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/55 p-2 backdrop-blur-[2px] md:items-center"
      onClick={onClose}
    >
      <div
        className="wf-panel flex max-h-[88vh] w-full max-w-[420px] flex-col overflow-hidden text-[var(--wf-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Header (No redundant subtitle) */}
        <div className="flex items-center justify-between border-b border-[var(--wf-border-card)] px-4 py-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-[var(--wf-ink)]">
            <Backpack className="h-4 w-4 text-[#14998c]" />
            队伍整备
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="wf-btn wf-btn-slate h-8 w-8 !rounded-lg p-0"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Party Selector Strip (Flat borderless tiles) */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] p-2">
          {run.party.map((mon, idx) => {
            const active = selectedMon?.uid === mon.uid;
            const hpPct = Math.max(0, Math.min(100, (mon.currentHp / Math.max(1, mon.maxHp)) * 100));
            return (
              <button
                key={mon.uid}
                type="button"
                onClick={() => {
                  setSelectedUid(mon.uid);
                  setPendingTmId(null);
                }}
                className={`relative flex w-full min-w-0 items-center gap-1.5 rounded-xl bg-[var(--wf-bg-panel)] p-1.5 text-left transition ${
                  active ? 'ring-2 ring-[#1fc3b3]' : 'opacity-80'
                }`}
              >
                {idx === 0 && (
                  <span className="wf-keep-white absolute -top-1.5 left-1 rounded bg-[#ff9421] px-1 text-[8px] font-black text-white">
                    首发
                  </span>
                )}
                <PokemonSprite
                  speciesId={mon.speciesId}
                  dexNum={mon.dexNum}
                  shiny={mon.shiny}
                  variant="sky-gen9"
                  className="h-9 w-9 shrink-0 object-contain"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10px] font-black text-[var(--wf-ink)]">
                    {getSpeciesZh(mon.speciesId, mon.name)}
                  </div>
                  <div className="font-pixel-num text-[9px] font-bold text-[#14998c]">Lv.{mon.level}</div>
                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                    <div
                      className={`h-full ${hpPct > 50 ? 'bg-emerald-400' : hpPct > 20 ? 'bg-amber-400' : 'bg-rose-500'}`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {msg && (
          <div className="bg-[#e6faf7] px-4 py-1.5 text-center text-[11px] font-black text-[#127a70]">
            {msg}
          </div>
        )}

        {/* Selected Mon Details + Bag Tabs (Zero nested borders — flat dividers) */}
        {selectedMon && (
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5">
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-black text-[var(--wf-ink)]">
                      {selectedMon.shiny ? '★ ' : ''}
                      {getSpeciesZh(selectedMon.speciesId, selectedMon.name)}
                    </span>
                    <span className="font-pixel-num text-xs font-black text-[#14998c]">Lv.{selectedMon.level}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                    {selectedMon.types.map((t) => (
                      <span key={t} className="rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[var(--wf-ink)]">
                        {getTypeZh(t)}
                      </span>
                    ))}
                    <span className="rounded bg-[#e6faf7] px-1.5 py-0.5 text-[#128a7e]">
                      {getAbilityZh(selectedMon.ability, selectedMon.ability)}
                    </span>
                    <span className="rounded bg-[#fff4e6] px-1.5 py-0.5 text-[#e0760c]">
                      {getNatureZh(selectedMon.nature)}
                    </span>
                    {selectedMon.teraType && (
                      <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[#0891b2]">
                        太晶·{getTypeZh(selectedMon.teraType)}
                      </span>
                    )}
                    {selectedMon.gigantamax && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-600">
                        超极巨
                      </span>
                    )}
                  </div>
                </div>

                {selectedIdx > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSetLead(selectedIdx)}
                    className="wf-btn wf-btn-gold shrink-0 gap-1 !rounded-lg px-2.5 py-1 text-[10px]"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" />
                    设为首发
                  </button>
                )}
              </div>

              {/* Held Item Row */}
              <div className="flex items-center justify-between border-t border-[var(--wf-border-card)] pt-2 text-xs">
                <span className="flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                  {selectedMon.item && <ItemSprite itemKey={selectedMon.item} className="h-5 w-5" />}
                  <span>
                    携带物：
                    <strong className="font-black text-[#e0760c]">
                      {selectedMon.item ? getHeldItemZh(selectedMon.item) : '无'}
                    </strong>
                  </span>
                </span>
                {selectedMon.item && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleEquipItem('')}
                    className="wf-btn wf-btn-danger !rounded-lg px-2 py-0.5 text-[10px]"
                  >
                    卸下
                  </button>
                )}
              </div>

              {/* Evolution Stone Trigger Row (Only when player holds evo-stone & mon can evolve) */}
              {directEvoTargets.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2 text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                    <ItemSprite itemKey="evo-stone" className="h-5 w-5" />
                    <span>
                      进化石 <strong className="font-pixel-num text-[#e0760c]">×{evoStoneCount}</strong>
                    </span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {directEvoTargets.map((targetId) => (
                      <button
                        key={targetId}
                        type="button"
                        disabled={busy}
                        onClick={() => handleUseEvoStone(targetId)}
                        className="wf-btn wf-btn-gold h-7 !rounded-lg px-2.5 text-[10.5px]"
                      >
                        → {getSpeciesZh(targetId, targetId)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Flat 6-Column IV Strip */}
              <div className="border-y border-[var(--wf-border-card)] py-1.5">
                <div className="mb-1 flex items-center justify-between text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                  <span>个体值 (IV · 满值 31)</span>
                  <span className="font-pixel-num">
                    总和{' '}
                    {selectedMon.ivs.hp +
                      selectedMon.ivs.atk +
                      selectedMon.ivs.def +
                      selectedMon.ivs.spa +
                      selectedMon.ivs.spd +
                      selectedMon.ivs.spe}
                  </span>
                </div>
                <div className="grid grid-cols-6 divide-x divide-[var(--wf-border-card)] text-center text-[9.5px]">
                {(
                  [
                    ['HP', selectedMon.ivs.hp],
                    ['攻', selectedMon.ivs.atk],
                    ['防', selectedMon.ivs.def],
                    ['特攻', selectedMon.ivs.spa],
                    ['特防', selectedMon.ivs.spd],
                    ['速', selectedMon.ivs.spe],
                  ] as Array<[string, number]>
                ).map(([label, val]) => (
                  <div key={label}>
                    <div className="font-bold text-[var(--wf-ink-muted)]">{label}</div>
                    <div
                      className={`font-pixel-num font-black ${
                        val >= 31 ? 'text-[#e0760c]' : 'text-[var(--wf-ink)]'
                      }`}
                    >
                      {val}
                    </div>
                  </div>
                ))}
                </div>
              </div>
            </div>

            {/* Sub-tabs */}
            <WfSegment
              size="sm"
              value={subTab}
              onChange={setSubTab}
              options={[
                {
                  id: 'items',
                  label: '携带物',
                  badge: heldEntries.reduce((s, [, c]) => s + c, 0),
                  activeTone: 'gold',
                },
                {
                  id: 'tms',
                  label: '招式机',
                  badge: tmEntries.reduce((s, [, c]) => s + c, 0),
                  activeTone: 'cyan',
                },
                { id: 'heals', label: '恢复药', activeTone: 'emerald' },
              ]}
            />

            {/* Tab 1: Held Items */}
            {subTab === 'items' && (
              <div className="divide-y divide-[var(--wf-border-card)]">
                {heldEntries.length === 0 ? (
                  <p className="py-5 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                    暂无携带物
                  </p>
                ) : (
                  heldEntries.map(([itemId, count]) => {
                    const meta = getHeldItemMeta(itemId);
                    return (
                      <div key={itemId} className="flex items-center justify-between gap-2 py-2 first:pt-0">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <ItemSprite itemKey={itemId} className="h-7 w-7 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                              <span className="truncate">{meta?.nameZh ?? itemId}</span>
                              {meta?.usageMode && (
                                <ItemUsageIcon mode={meta.usageMode} className="h-3.5 w-3.5" />
                              )}
                              <span className="font-pixel-num shrink-0 text-[10px] text-[#e0760c]">×{count}</span>
                            </div>
                            <div className="line-clamp-2 text-[10px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                              {meta?.descZh}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleEquipItem(itemId)}
                          className="wf-btn wf-btn-gold h-8 shrink-0 !rounded-lg px-3 text-[11px]"
                        >
                          装备
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Tab 2: TMs */}
            {subTab === 'tms' && (
              <div className="flex flex-col gap-2">
                {pendingTmId && (
                  <div className="rounded-xl bg-[#e6faf7] p-2.5">
                    <div className="text-xs font-black text-[#128a7e]">
                      替换招式 · 学习「{getMoveZh(pendingTmId, pendingTmId)}」
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {selectedMon.moves.map((mv, slotIdx) => (
                        <button
                          key={mv.id + slotIdx}
                          type="button"
                          disabled={busy}
                          onClick={() => handleUseTm(pendingTmId, slotIdx)}
                          className="wf-btn wf-btn-slate justify-start !rounded-lg px-2 py-1.5 text-left text-[11px]"
                        >
                          替 {getMoveZh(mv.id, mv.name)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {tmEntries.length === 0 ? (
                  <p className="py-5 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                    暂无招式机
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--wf-border-card)]">
                    {tmEntries.map(([moveId, count]) => {
                      const tm = TM_CATALOG.find((t) => t.moveId === moveId);
                      const alreadyKnows = selectedMon.moves.some((m) => m.id === moveId);
                      return (
                        <div key={moveId} className="flex items-center justify-between gap-2 py-2 first:pt-0">
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <ItemSprite
                              itemKey={`tm-${(tm?.type ?? 'normal').toLowerCase()}`}
                              className="h-7 w-7 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-black text-[var(--wf-ink)]">
                                <Sparkles className="mr-1 inline h-3 w-3 text-[#14998c]" />
                                {tm?.nameZh ?? getMoveZh(moveId, moveId)}{' '}
                                <span className="font-pixel-num text-[10px] text-[#14998c]">×{count}</span>
                              </div>
                              <div className="line-clamp-2 text-[10px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                                {tm?.descZh}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy || alreadyKnows}
                            onClick={() =>
                              selectedMon.moves.length < 4 ? handleUseTm(moveId) : setPendingTmId(moveId)
                            }
                            className={`wf-btn h-8 shrink-0 !rounded-lg px-3 text-[11px] ${
                              alreadyKnows ? 'wf-btn-slate' : 'wf-btn-cyan'
                            }`}
                          >
                            {alreadyKnows ? '已会' : '学习'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Out-of-battle Heals */}
            {subTab === 'heals' && (
              <div className="grid grid-cols-2 gap-1.5">
                {HEAL_META.map((h) => {
                  const count = run.bag.heals[h.id] ?? 0;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      disabled={busy || count <= 0}
                      onClick={() => handleUseHeal(h.id)}
                      className="wf-btn wf-btn-slate h-11 justify-between !rounded-xl px-3 text-[11px] disabled:opacity-35"
                    >
                      <span className="flex items-center gap-1.5">
                        <ItemSprite itemKey={h.id} className="h-5 w-5" />
                        <span>{h.label}</span>
                      </span>
                      <span className="font-pixel-num font-black text-[#14998c]">×{count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
