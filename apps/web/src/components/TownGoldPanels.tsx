import { useMemo, useState } from 'react';
import { getCategoryZh, getMoveZh, getSpeciesZh, getTypeZh } from '@rogue/assets';
import { createRogueMon, getMonRelearnableMoves } from '@rogue/battle-adapter';
import {
  hasHubUpgrade,
  MAX_PRERUN_SUPPLIES,
  TM_CATALOG,
  TOWN_DOJO_MOVE_PRICE,
  TOWN_PRERUN_SUPPLIES_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, TownPreRunSupplyId } from '@rogue/shared';
import { BookOpen, CheckCircle2, ShoppingBag } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { battleAudio } from '../utils/battleAudio';

interface TownMoveDojoPanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

export function TownMoveDojoPanel({ profile, onProfileUpdated }: TownMoveDojoPanelProps) {
  const pcMons = profile.safariMons ?? [];
  const defaultUid =
    pcMons.find((m) => m.speciesId === profile.preferredStarterSpeciesId)?.uid ??
    pcMons[0]?.uid ??
    '';
  const [selectedUid, setSelectedUid] = useState(defaultUid);
  const [slotIdx, setSlotIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const activeMon = pcMons.find((m) => m.uid === selectedUid) ?? pcMons[0];

  const { currentMoveIds, learnableList } = useMemo(() => {
    if (!activeMon) return { currentMoveIds: [] as string[], learnableList: [] as Array<{ id: string; nameZh: string; type: string; power: number; category: string }> };
    const sample = createRogueMon({ speciesId: activeMon.speciesId, level: 40 });
    const baseMoves =
      activeMon.customMoveIds && activeMon.customMoveIds.length > 0
        ? activeMon.customMoveIds
        : createRogueMon({ speciesId: activeMon.speciesId, level: 10 }).moves.map((m) => m.id);
    const relearn = getMonRelearnableMoves(sample);
    const seen = new Set(baseMoves);
    const merged: Array<{ id: string; nameZh: string; type: string; power: number; category: string }> = [];
    for (const mv of relearn) {
      if (seen.has(mv.id)) continue;
      seen.add(mv.id);
      merged.push({
        id: mv.id,
        nameZh: getMoveZh(mv.id, mv.name),
        type: mv.type,
        power: mv.basePower,
        category: mv.category,
      });
    }
    if (hasHubUpgrade(profile.hubUpgrades, 'town_marts_tms')) {
      for (const tm of TM_CATALOG.slice(0, 12)) {
        if (seen.has(tm.moveId)) continue;
        seen.add(tm.moveId);
        merged.push({
          id: tm.moveId,
          nameZh: tm.nameZh,
          type: tm.type,
          power: tm.power,
          category: 'Special',
        });
      }
    }
    return { currentMoveIds: baseMoves, learnableList: merged.slice(0, 14) };
  }, [activeMon, profile.hubUpgrades]);

  const handleTeach = async (moveId: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town/dojo-learn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, moveId, slotIndex: slotIdx }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '教学失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      setNotice(`已定制起手招式「${getMoveZh(moveId, moveId)}」（下次出发直接生效）`);
    } finally {
      setBusy(false);
    }
  };

  if (pcMons.length === 0) {
    return (
      <div className="py-2 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
        电脑暂无搭档，先去冒险或原野区收编搭档吧
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
          <BookOpen className="h-3.5 w-3.5 text-[#0284c7]" />
          局外招式道场（永久定制起手配招）
        </span>
        <span className="font-pixel-num font-black text-[#e0760c]">₽{TOWN_DOJO_MOVE_PRICE}/次</span>
      </div>

      {notice && (
        <div className="rounded-lg bg-[#1fc3b3]/15 px-2.5 py-1 text-[10.5px] font-black text-[#128a7e]">
          {notice}
        </div>
      )}

      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {pcMons.map((m) => (
          <button
            key={m.uid}
            type="button"
            onClick={() => setSelectedUid(m.uid)}
            className={`flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-black ${
              activeMon?.uid === m.uid
                ? 'wf-keep-white bg-[#1fc3b3] text-white'
                : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
            }`}
          >
            <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} shiny={m.shiny} variant="gen5" className="h-5 w-5" />
            <span>{getSpeciesZh(m.speciesId, m.name)}</span>
          </button>
        ))}
      </div>

      {/* Current 4 move slots (pick slot to replace) */}
      <div className="grid grid-cols-2 gap-1">
        {[0, 1, 2, 3].map((idx) => {
          const mvId = currentMoveIds[idx];
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSlotIdx(idx)}
              className={`rounded-lg px-2 py-1 text-left text-[10.5px] font-black transition ${
                slotIdx === idx
                  ? 'bg-[#0284c7]/15 text-[#0284c7] ring-1 ring-[#0284c7]'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
              }`}
            >
              槽{idx + 1}：{mvId ? getMoveZh(mvId, mvId) : '空位'}
            </button>
          );
        })}
      </div>

      <div className="max-h-44 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
        {learnableList.map((mv) => (
          <div key={mv.id} className="flex items-center justify-between gap-2 py-1.5">
            <div className="min-w-0">
              <div className="truncate text-xs font-black text-[var(--wf-ink)]">{mv.nameZh}</div>
              <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                {getTypeZh(mv.type)} · {getCategoryZh(mv.category)}
                {mv.power > 0 ? ` · 威${mv.power}` : ''}
              </div>
            </div>
            <button
              type="button"
              disabled={busy || profile.money < TOWN_DOJO_MOVE_PRICE}
              onClick={() => handleTeach(mv.id)}
              className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                profile.money >= TOWN_DOJO_MOVE_PRICE ? 'wf-btn-cyan' : 'wf-btn-slate'
              }`}
            >
              ₽{TOWN_DOJO_MOVE_PRICE}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

interface TownPreRunSuppliesPanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

export function TownPreRunSuppliesPanel({
  profile,
  onProfileUpdated,
}: TownPreRunSuppliesPanelProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const equipped = profile.pendingPreRunSupplies ?? [];

  const handleBuy = async (supplyId: TownPreRunSupplyId) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town/buy-prerun-supply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplyId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '预购失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice('已装入下局携行箱，出发冒险自动带入背包！');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
          <ShoppingBag className="h-3.5 w-3.5 text-[#14998c]" />
          出发携行补给（花局外金币带入下局）
        </span>
        <span className="font-pixel-num font-black text-[#128a7e]">
          已装 {equipped.length}/{MAX_PRERUN_SUPPLIES}
        </span>
      </div>

      {notice && (
        <div className="rounded-lg bg-[#1fc3b3]/15 px-2.5 py-1 text-[10.5px] font-black text-[#128a7e]">
          {notice}
        </div>
      )}

      <div className="divide-y divide-[var(--wf-border-card)]">
        {TOWN_PRERUN_SUPPLIES_CATALOG.map((item) => {
          const unlocked =
            !item.requiresUpgradeId || hasHubUpgrade(profile.hubUpgrades, item.requiresUpgradeId);
          const bought = equipped.includes(item.id);
          const canBuy =
            unlocked && !bought && equipped.length < MAX_PRERUN_SUPPLIES && profile.money >= item.price;
          return (
            <div key={item.id} className="flex items-center justify-between gap-2 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <ItemSprite itemKey={item.spriteKey} className="h-6 w-6 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-[var(--wf-ink)]">{item.nameZh}</div>
                  <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {unlocked ? item.descZh : '需升级「携带物行商」解锁'}
                  </div>
                </div>
              </div>
              {bought ? (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#e6faf7] px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                  <CheckCircle2 className="h-3 w-3" />
                  已带
                </span>
              ) : (
                <button
                  type="button"
                  disabled={!canBuy || busy}
                  onClick={() => handleBuy(item.id)}
                  className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                    canBuy ? 'wf-btn-gold' : 'wf-btn-slate'
                  }`}
                >
                  ₽{item.price}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
