import { useMemo, useState } from 'react';
import { getAbilityZh, getCategoryZh, getMoveZh, getNatureZh, getSpeciesZh, getTypeZh } from '@rogue/assets';
import {
  canSpeciesLearnMove,
  getItemEvolutionsForMon,
  getMonRelearnableMoves,
} from '@rogue/battle-adapter';
import { getEvoItemMeta, getHeldItemMeta, getHeldItemZh, getTmOrTrMeta } from '@rogue/core';
import type { BagHealItemId, RunState } from '@rogue/shared';
import { ArrowUpCircle, Backpack, BookOpen, Infinity as InfinityIcon, Sparkles, X } from 'lucide-react';
import { ItemUsageIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { WfSegment } from './WfUi';

const FIELD_HEAL_META: Array<{ id: BagHealItemId; label: string }> = [
  { id: 'potion', label: '伤药 +20' },
  { id: 'super-potion', label: '好伤药 +50' },
  { id: 'hyper-potion', label: '厉害伤药 +120' },
  { id: 'max-potion', label: '全满药' },
  { id: 'full-restore', label: '全复药' },
  { id: 'full-heal', label: '万灵药' },
  { id: 'revive', label: '活力碎片' },
  { id: 'max-revive', label: '活力块' },
  { id: 'ether', label: 'PP小补 +10' },
  { id: 'max-ether', label: 'PP单项全补' },
  { id: 'max-elixir', label: 'PP全招全补' },
  { id: 'pp-up', label: 'PP提升剂' },
  { id: 'rare-candy', label: '神奇糖果 +1级' },
  { id: 'ability-capsule', label: '特性胶囊' },
  { id: 'ability-patch', label: '特性膏药' },
];

interface PartyPrepDrawerProps {
  profileId: string;
  run: RunState;
  onRunUpdated: (run: RunState) => void;
  onClose: () => void;
}

export function PartyPrepDrawer({ profileId, run, onRunUpdated, onClose }: PartyPrepDrawerProps) {
  const [selectedUid, setSelectedUid] = useState<string>(run.party[0]?.uid ?? '');
  const [subTab, setSubTab] = useState<'items' | 'tms' | 'relearn' | 'heals'>('items');
  const [pendingTeach, setPendingTeach] = useState<{ moveId: string; kind: 'tm' | 'tr' | 'relearn' } | null>(null);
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

  const handleTeachMove = async (
    moveId: string,
    kind: 'tm' | 'tr' | 'relearn',
    replaceSlotIndex?: number
  ) => {
    if (!selectedMon) return;
    setPendingTeach(null);
    if (kind === 'relearn') {
      await postAndSync(
        `/api/runs/${profileId}/relearn-move`,
        { monUid: selectedMon.uid, moveId, replaceSlotIndex: replaceSlotIndex ?? 0 },
        `已免费回忆「${getMoveZh(moveId, moveId)}」！`
      );
      return;
    }
    await postAndSync(
      `/api/runs/${profileId}/use-tm`,
      { monUid: selectedMon.uid, moveId, replaceSlotIndex, isTr: kind === 'tr' },
      `已学会「${getMoveZh(moveId, moveId)}」${kind === 'tm' ? '（TM 可无限复用）' : ''}！`
    );
  };

  const handleUseHeal = async (itemId: BagHealItemId) => {
    if (!selectedMon) return;
    await postAndSync(
      `/api/runs/${profileId}/use-heal`,
      { monUid: selectedMon.uid, itemId },
      '道具已生效！'
    );
  };

  const handleUseEvoItem = async (targetSpeciesId: string, evoItemId: string) => {
    if (!selectedMon) return;
    await postAndSync(
      `/api/runs/${profileId}/evolve`,
      { monUid: selectedMon.uid, targetSpeciesId, useEvoStone: true, evoItemId },
      `已进化为 ${getSpeciesZh(targetSpeciesId, targetSpeciesId)}！`
    );
  };

  const everstoneBlocked = Boolean(run.activeCurses?.includes('curse_everstone'));
  const availableEvoButtons = useMemo(() => {
    if (!selectedMon || selectedMon.currentHp <= 0 || everstoneBlocked) return [];
    const bagEvos = run.bag.evoItems ?? {};
    const legacyStoneCount = bagEvos['evo-stone'] ?? 0;
    const pairs = getItemEvolutionsForMon(selectedMon.speciesId);
    const out: Array<{ targetSpeciesId: string; evoItemId: string; itemNameZh: string; count: number }> = [];
    for (const pair of pairs) {
      const exactCount = bagEvos[pair.itemId] ?? 0;
      if (exactCount > 0) {
        out.push({
          targetSpeciesId: pair.targetSpeciesId,
          evoItemId: pair.itemId,
          itemNameZh: getEvoItemMeta(pair.itemId)?.nameZh ?? pair.itemId,
          count: exactCount,
        });
      } else if (legacyStoneCount > 0) {
        out.push({
          targetSpeciesId: pair.targetSpeciesId,
          evoItemId: 'evo-stone',
          itemNameZh: '通用进化石',
          count: legacyStoneCount,
        });
      }
    }
    return out;
  }, [selectedMon, everstoneBlocked, run.bag.evoItems]);

  const relearnableMoves = useMemo(
    () => (selectedMon ? getMonRelearnableMoves(selectedMon) : []),
    [selectedMon]
  );

  const heldEntries = Object.entries(run.bag.heldItems ?? {}).filter(([, count]) => count > 0);
  const tmEntries = Object.entries(run.bag.tms ?? {}).filter(([, count]) => count > 0);
  const trEntries = Object.entries(run.bag.trs ?? {}).filter(([, count]) => count > 0);
  const ownedHeals = FIELD_HEAL_META.filter((h) => (run.bag.heals[h.id] ?? 0) > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/55 p-2 backdrop-blur-[2px] md:items-center"
      onClick={onClose}
    >
      <div
        className="wf-panel flex max-h-[88vh] w-full max-w-[420px] flex-col overflow-hidden text-[var(--wf-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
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
                  setPendingTeach(null);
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
                        太晶·{selectedMon.teraType === 'Stellar' ? '星晶' : getTypeZh(selectedMon.teraType)}
                      </span>
                    )}
                    {selectedMon.gigantamax && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-600">超极巨</span>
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

              {/* Authentic Individual GBA Evolution Items Trigger Row */}
              {availableEvoButtons.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2 text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                    <ItemSprite itemKey={availableEvoButtons[0].evoItemId} className="h-5 w-5" />
                    <span>可道具进化</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {availableEvoButtons.map((btn) => (
                      <button
                        key={`${btn.evoItemId}_${btn.targetSpeciesId}`}
                        type="button"
                        disabled={busy}
                        onClick={() => handleUseEvoItem(btn.targetSpeciesId, btn.evoItemId)}
                        className="wf-btn wf-btn-gold h-7 gap-1 !rounded-lg px-2.5 text-[10.5px]"
                      >
                        <span>{btn.itemNameZh}</span>
                        <span>→ {getSpeciesZh(btn.targetSpeciesId, btn.targetSpeciesId)}</span>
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

            <WfSegment
              size="sm"
              value={subTab}
              onChange={(v) => {
                setSubTab(v);
                setPendingTeach(null);
              }}
              options={[
                {
                  id: 'items',
                  label: '携带物',
                  badge: heldEntries.reduce((s, [, c]) => s + c, 0),
                  activeTone: 'gold',
                },
                {
                  id: 'tms',
                  label: 'TM/TR',
                  badge: tmEntries.length + trEntries.reduce((s, [, c]) => s + c, 0),
                  activeTone: 'cyan',
                },
                {
                  id: 'relearn',
                  label: '免费回忆',
                  badge: relearnableMoves.length,
                  activeTone: 'emerald',
                },
                { id: 'heals', label: '药品', badge: ownedHeals.length, activeTone: 'emerald' },
              ]}
            />

            {pendingTeach && (
              <div className="rounded-xl bg-[#e6faf7] p-2.5">
                <div className="text-xs font-black text-[#128a7e]">
                  替换招式 · 学习「{getMoveZh(pendingTeach.moveId, pendingTeach.moveId)}」
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {selectedMon.moves.map((mv, slotIdx) => (
                    <button
                      key={mv.id + slotIdx}
                      type="button"
                      disabled={busy}
                      onClick={() => handleTeachMove(pendingTeach.moveId, pendingTeach.kind, slotIdx)}
                      className="wf-btn wf-btn-slate justify-start !rounded-lg px-2 py-1.5 text-left text-[11px]"
                    >
                      替 {getMoveZh(mv.id, mv.name)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 1: Held Items */}
            {subTab === 'items' && (
              <div className="divide-y divide-[var(--wf-border-card)]">
                {heldEntries.length === 0 ? (
                  <p className="py-5 text-center text-xs font-bold text-[var(--wf-ink-muted)]">暂无携带物</p>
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

            {/* Tab 2: Reusable TMs (∞) & Consumable TRs (×N) with real @pkmn/sim learnset check */}
            {subTab === 'tms' && (
              <div className="divide-y divide-[var(--wf-border-card)]">
                {tmEntries.length === 0 && trEntries.length === 0 ? (
                  <p className="py-5 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                    暂无招式机（TM）或招式唱片（TR）
                  </p>
                ) : (
                  <>
                    {tmEntries.map(([moveId]) => {
                      const tm = getTmOrTrMeta(moveId);
                      const alreadyKnows = selectedMon.moves.some((m) => m.id === moveId);
                      const compatible = canSpeciesLearnMove(selectedMon.speciesId, moveId);
                      return (
                        <div key={`tm_${moveId}`} className="flex items-center justify-between gap-2 py-2 first:pt-0">
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <ItemSprite
                              itemKey={`tm-${(tm?.type ?? 'normal').toLowerCase()}`}
                              className="h-7 w-7 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                                <Sparkles className="h-3 w-3 shrink-0 text-[#0284c7]" />
                                <span className="truncate">{tm?.nameZh ?? getMoveZh(moveId, moveId)}</span>
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#0284c7]/15 px-1 text-[9px] font-black text-[#0284c7]">
                                  TM <InfinityIcon className="h-2.5 w-2.5" />
                                </span>
                              </div>
                              <div className="truncate text-[10px] font-medium text-[var(--wf-ink-muted)]">
                                {tm ? `${getTypeZh(tm.type)}${tm.power > 0 ? ` · 威${tm.power}` : ''}` : ''}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy || alreadyKnows || !compatible}
                            onClick={() =>
                              selectedMon.moves.length < 4
                                ? handleTeachMove(moveId, 'tm')
                                : setPendingTeach({ moveId, kind: 'tm' })
                            }
                            className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[11px] ${
                              alreadyKnows || !compatible ? 'wf-btn-slate' : 'wf-btn-cyan'
                            }`}
                          >
                            {alreadyKnows ? '已会' : !compatible ? '不兼容' : '学习'}
                          </button>
                        </div>
                      );
                    })}
                    {trEntries.map(([moveId, count]) => {
                      const tr = getTmOrTrMeta(moveId);
                      const alreadyKnows = selectedMon.moves.some((m) => m.id === moveId);
                      const compatible = canSpeciesLearnMove(selectedMon.speciesId, moveId);
                      return (
                        <div key={`tr_${moveId}`} className="flex items-center justify-between gap-2 py-2">
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <ItemSprite
                              itemKey={`tm-${(tr?.type ?? 'normal').toLowerCase()}`}
                              className="h-7 w-7 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                                <span className="truncate">{tr?.nameZh ?? getMoveZh(moveId, moveId)}</span>
                                <span className="font-pixel-num shrink-0 rounded bg-amber-500/15 px-1 text-[9px] font-black text-[#e0760c]">
                                  TR ×{count}
                                </span>
                              </div>
                              <div className="truncate text-[10px] font-medium text-[var(--wf-ink-muted)]">
                                {tr ? `${getTypeZh(tr.type)}${tr.power > 0 ? ` · 威${tr.power}` : ''}` : ''}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy || alreadyKnows || !compatible}
                            onClick={() =>
                              selectedMon.moves.length < 4
                                ? handleTeachMove(moveId, 'tr')
                                : setPendingTeach({ moveId, kind: 'tr' })
                            }
                            className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[11px] ${
                              alreadyKnows || !compatible ? 'wf-btn-slate' : 'wf-btn-gold'
                            }`}
                          >
                            {alreadyKnows ? '已会' : !compatible ? '不兼容' : '学习'}
                          </button>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}

            {/* Tab 3: Authentic GBA Free Level-Up Move Relearner (Accessible Anywhere!) */}
            {subTab === 'relearn' && (
              <div className="divide-y divide-[var(--wf-border-card)]">
                {relearnableMoves.length === 0 ? (
                  <p className="py-5 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                    当前等级暂无可免费回忆的升级招式
                  </p>
                ) : (
                  relearnableMoves.map((mv) => (
                    <div key={mv.id} className="flex items-center justify-between gap-2 py-2 first:pt-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                          <BookOpen className="h-3 w-3 shrink-0 text-[#14998c]" />
                          <span className="truncate">{getMoveZh(mv.id, mv.name)}</span>
                        </div>
                        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          {getTypeZh(mv.type)} · {getCategoryZh(mv.category)}
                          {mv.basePower > 0 ? ` · 威${mv.basePower}` : ''} · PP {mv.maxPp}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          selectedMon.moves.length < 4
                            ? handleTeachMove(mv.id, 'relearn')
                            : setPendingTeach({ moveId: mv.id, kind: 'relearn' })
                        }
                        className="wf-btn wf-btn-mint h-8 shrink-0 !rounded-lg px-3 text-[11px]"
                      >
                        免费回忆
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 4: Out-of-battle Heals / PP / Candy / Ability Items */}
            {subTab === 'heals' && (
              ownedHeals.length === 0 ? (
                <p className="py-5 text-center text-xs font-bold text-[var(--wf-ink-muted)]">暂无可用恢复或强化道具</p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {ownedHeals.map((h) => {
                    const count = run.bag.heals[h.id] ?? 0;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        disabled={busy || count <= 0}
                        onClick={() => handleUseHeal(h.id)}
                        className="wf-btn wf-btn-slate h-11 justify-between !rounded-xl px-2.5 text-[11px]"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <ItemSprite itemKey={h.id} className="h-5 w-5 shrink-0" />
                          <span className="truncate">{h.label}</span>
                        </span>
                        <span className="font-pixel-num shrink-0 font-black text-[#14998c]">×{count}</span>
                      </button>
                    );
                  })}
                </div>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
