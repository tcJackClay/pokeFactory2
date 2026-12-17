import { useEffect, useMemo, useState } from 'react';
import { getCategoryZh, getMoveZh, getSpeciesZh, getTypeZh } from '@rogue/assets';
import { createRogueMon, getDexSpeciesById, getDirectEvolutionIds, isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter';
import {
  BREEDER_EGG_NORMAL_PRICE,
  BREEDER_EGG_RARE_PRICE,
  buildHubMartCatalog,
  getHeldItemZh,
  hasHubUpgrade,
  MAX_ACTIVE_UNIQUE_SIGNALS,
  TOWN_DOJO_MOVE_PRICE,
  UNIQUE_LAB_SIGNALS_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, StatBlock } from '@rogue/shared';
import { BookOpen, CheckCircle2, Egg, Gift, Radio, ShoppingBag, Sparkles } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { WfSegment } from './WfUi';
import { battleAudio } from '../utils/battleAudio';

interface TownMoveDojoPanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

interface LegalDojoMove {
  id: string;
  nameZh: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  price?: number;
  source: 'level' | 'tm' | 'egg' | 'tutor';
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
  const [legalMoves, setLegalMoves] = useState<LegalDojoMove[]>([]);
  const [loadingMoves, setLoadingMoves] = useState(false);

  const activeMon = pcMons.find((m) => m.uid === selectedUid) ?? pcMons[0];

  const currentMoveIds = useMemo(() => {
    if (!activeMon) return [] as string[];
    return activeMon.customMoveIds && activeMon.customMoveIds.length > 0
      ? activeMon.customMoveIds
      : createRogueMon({ speciesId: activeMon.speciesId, level: 10 }).moves.map((m) => m.id);
  }, [activeMon]);

  useEffect(() => {
    if (!activeMon) {
      setLegalMoves([]);
      return;
    }
    let alive = true;
    setLoadingMoves(true);
    fetch(`/api/profile/${profile.id}/town/dojo-moves/${activeMon.uid}`)
      .then((r) => r.json())
      .then((data: { moves?: LegalDojoMove[] }) => {
        if (alive && Array.isArray(data.moves)) {
          setLegalMoves(data.moves);
        }
      })
      .catch(() => {
        if (alive) setLegalMoves([]);
      })
      .finally(() => {
        if (alive) setLoadingMoves(false);
      });
    return () => {
      alive = false;
    };
  }, [profile.id, activeMon?.uid, profile.hubUpgrades?.length]);

  const learnableList = useMemo(() => {
    const curSet = new Set(currentMoveIds);
    return legalMoves.filter((m) => !curSet.has(m.id));
  }, [legalMoves, currentMoveIds]);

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

  const handleClaimBallGuy = async () => {
    if (busy || !profile.ballGuyAvailable) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town/ball-guy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        profile?: PlayerProfile;
        awardedBall?: { nameZh: string };
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '领取失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice(`球哥赠予「${data.awardedBall?.nameZh ?? '精灵球'} ×1」（已入局外背包，每局自动携带！）`);
    } finally {
      setBusy(false);
    }
  };

  const hasDojo = hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner');

  return (
    <div className="flex flex-col gap-2">
      {profile.ballGuyAvailable && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#fff4e6] px-2.5 py-2">
          <span className="flex items-center gap-1.5 text-xs font-black text-[#e0760c]">
            <Gift className="h-4 w-4 shrink-0" />
            球哥赠礼（每局后领 1 颗永久随机球）
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={handleClaimBallGuy}
            className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
          >
            免费领球
          </button>
        </div>
      )}

      {!hasDojo ? null : pcMons.length === 0 ? (
        <div className="py-2 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
          电脑暂无搭档，先去冒险或原野区收编搭档吧
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
              <BookOpen className="h-3.5 w-3.5 text-[#0284c7]" />
              招式道场（蛋招/教学/起手配招）
            </span>
            <span className="font-pixel-num font-black text-[#e0760c]">按招式计价</span>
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

      <div className="max-h-48 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
        {loadingMoves ? (
          <div className="py-3 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
            加载可学招式中…
          </div>
        ) : learnableList.length === 0 ? (
          <div className="py-3 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
            暂无更多可学招式（升级商店区 TM 专柜可扩充）
          </div>
        ) : (
          learnableList.map((mv) => {
            const mvPrice = mv.price ?? TOWN_DOJO_MOVE_PRICE;
            return (
              <div key={mv.id} className="flex items-center justify-between gap-2 py-1.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                    <span className="truncate">{mv.nameZh}</span>
                    {mv.source !== 'level' && (
                      <span className="rounded bg-[#0284c7]/12 px-1 text-[9px] font-black text-[#0284c7]">
                        {mv.source === 'egg' ? '蛋招' : mv.source === 'tutor' ? '教学' : 'TM'}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {getTypeZh(mv.type)} · {getCategoryZh(mv.category)}
                    {mv.power > 0 ? ` · 威${mv.power}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || profile.money < mvPrice}
                  onClick={() => handleTeach(mv.id)}
                  className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                    profile.money >= mvPrice ? 'wf-btn-cyan' : 'wf-btn-slate'
                  }`}
                >
                  ₽{mvPrice}
                </button>
              </div>
            );
          })
        )}
      </div>
        </>
      )}
    </div>
  );
}

interface TownPreRunSuppliesPanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

/**
 * Decision #2: Authentic GBA Persistent Hub Mart + Hub Bag + Partner Held Item Equip Panel
 * Items bought here live permanently in `profile.hubBag` — snapshotted into every run & restored intact on run end!
 */
export function TownPreRunSuppliesPanel({
  profile,
  onProfileUpdated,
}: TownPreRunSuppliesPanelProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<'shop' | 'equip'>('shop');
  const [section, setSection] = useState<'general' | 'balls' | 'tms' | 'enhancers' | 'held' | 'rare_mastery' | 'bank'>('general');

  const catalog = useMemo(() => buildHubMartCatalog(profile), [profile]);
  const sectionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of catalog) counts[c.section] = (counts[c.section] ?? 0) + 1;
    return counts;
  }, [catalog]);

  const activeSection = (sectionCounts[section] ?? 0) > 0 ? section : (catalog[0]?.section ?? 'general');
  const visibleEntries = useMemo(
    () => catalog.filter((c) => c.section === activeSection),
    [catalog, activeSection]
  );

  const pcMons = profile.safariMons ?? [];
  const [selectedUid, setSelectedUid] = useState(
    pcMons.find((m) => m.speciesId === profile.preferredStarterSpeciesId)?.uid ?? pcMons[0]?.uid ?? ''
  );
  const activeMon = pcMons.find((m) => m.uid === selectedUid) ?? pcMons[0];
  const hubHeldEntries = Object.entries(profile.hubBag?.heldItems ?? {}).filter(([, c]) => c > 0);

  const handleBuy = async (entryId: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/hub-mart/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entryId, quantity: 1 }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '购买失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice('已存入永久局外背包（每局快照带入，局后无损保留！）');
    } finally {
      setBusy(false);
    }
  };

  const handleEquipPartner = async (itemId: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/partner/equip-item`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, itemId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '装配失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      setNotice(itemId ? `已为搭档装备「${getHeldItemZh(itemId)}」` : '已卸下携带物回局外背包');
    } finally {
      setBusy(false);
    }
  };

  const allSectionTabs: Array<{ id: typeof section; label: string }> = [
    { id: 'general', label: '药品' },
    { id: 'balls', label: '球柜' },
    { id: 'tms', label: '永久TM' },
    { id: 'enhancers', label: '进化' },
    { id: 'held', label: '携带' },
    { id: 'rare_mastery', label: '大师稀有' },
    { id: 'bank', label: '硬币盒' },
  ];
  const sectionTabs = allSectionTabs.filter((t) => (sectionCounts[t.id] ?? 0) > 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
          <ShoppingBag className="h-3.5 w-3.5 text-[#14998c]" />
          局外商店 · 永久背包（局后无损恢复）
        </span>
      </div>

      <WfSegment
        size="sm"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'shop', label: '采购入包', activeTone: 'gold' },
          { id: 'equip', label: '搭档装配', badge: hubHeldEntries.length, activeTone: 'emerald' },
        ]}
      />

      {notice && (
        <div className="rounded-lg bg-[#1fc3b3]/15 px-2.5 py-1 text-[10.5px] font-black text-[#128a7e]">
          {notice}
        </div>
      )}

      {tab === 'shop' ? (
        <>
          <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5">
            {sectionTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`shrink-0 rounded-lg px-2 py-1 text-[10.5px] font-black transition ${
                  activeSection === t.id
                    ? 'wf-keep-white bg-[#1fc3b3] text-white'
                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="max-h-60 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
            {visibleEntries.map((item) => {
              const ownedTm = item.category === 'tm' && item.ownedQty > 0;
              const canBuy = !ownedTm && profile.money >= item.price;
              return (
                <div key={item.id} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <ItemSprite
                      itemKey={item.category === 'tm' ? 'tm-normal' : item.itemKey}
                      className="h-6 w-6 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                        <span className="truncate">{item.nameZh}</span>
                        {item.ownedQty > 0 && (
                          <span className="font-pixel-num shrink-0 text-[10px] text-[#14998c]">
                            {item.category === 'tm' ? '已拥' : `×${item.ownedQty}`}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        {item.descZh}
                      </div>
                    </div>
                  </div>
                  {ownedTm ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#e6faf7] px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                      <CheckCircle2 className="h-3 w-3" />
                      永久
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
                      ₽{item.price.toLocaleString()}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-2">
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

          {activeMon && (
            <div className="flex items-center justify-between border-y border-[var(--wf-border-card)] py-1.5 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                {activeMon.item && <ItemSprite itemKey={activeMon.item} className="h-5 w-5" />}
                <span>
                  出发携带：<strong className="font-black text-[#e0760c]">{activeMon.item ? getHeldItemZh(activeMon.item) : '无'}</strong>
                </span>
              </span>
              {activeMon.item && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleEquipPartner('')}
                  className="wf-btn wf-btn-danger h-6 !rounded-md px-2 text-[10px]"
                >
                  卸下
                </button>
              )}
            </div>
          )}

          <div className="max-h-48 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
            {hubHeldEntries.length === 0 ? (
              <div className="py-4 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
                局外背包暂无携带物（在「采购入包 → 携带 / 大师稀有」购买）
              </div>
            ) : (
              hubHeldEntries.map(([itemKey, qty]) => (
                <div key={itemKey} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <ItemSprite itemKey={itemKey} className="h-6 w-6 shrink-0" />
                    <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                      {getHeldItemZh(itemKey)} <span className="font-pixel-num text-[#14998c]">×{qty}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !activeMon}
                    onClick={() => handleEquipPartner(itemKey)}
                    className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                  >
                    装备
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface TownDaycarePanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

const STAT_LABELS: Array<{ key: keyof StatBlock; label: string }> = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '攻' },
  { key: 'def', label: '防' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速' },
];

export function TownDaycarePanel({ profile, onProfileUpdated }: TownDaycarePanelProps) {
  const hasGrowth = hasHubUpgrade(profile.hubUpgrades, 'town_daycare_exp');
  const hasBreeder = hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_breeder');
  const pcMons = profile.safariMons ?? [];
  const defaultUid =
    pcMons.find((m) => m.speciesId === profile.preferredStarterSpeciesId)?.uid ??
    pcMons[0]?.uid ??
    '';
  const [selectedUid, setSelectedUid] = useState(defaultUid);
  const [eggQuery, setEggQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const activeMon = pcMons.find((m) => m.uid === selectedUid) ?? pcMons[0];
  const charges = profile.daycareGrowthCharges ?? 0;
  const pendingEgg = profile.pendingBreederEgg ?? null;

  const { breedableChoices, totalBreedableMatches } = useMemo(() => {
    const registered = profile.safariSpeciesIds ?? [];
    const seenBase = new Set<string>();
    const list: Array<{ id: string; dexNum: number; nameZh: string; price: number; isRare: boolean }> = [];
    for (const spId of registered) {
      let cur = getDexSpeciesById(spId);
      if (!cur) continue;
      if (isLegendaryOrMythicalSpecies(cur.id)) continue;
      let guard = 0;
      while (cur.prevo && guard++ < 4) {
        const pre = getDexSpeciesById(cur.prevo);
        if (!pre) break;
        cur = pre;
      }
      if (seenBase.has(cur.id) || isLegendaryOrMythicalSpecies(cur.id)) continue;
      seenBase.add(cur.id);
      // Compute full evolution lineage max BST (matches backend Breeder pricing: e.g. Gible -> Garchomp 600 -> Rare ₽8,000)
      let maxLineageBst = cur.bst;
      const queue = [cur.id];
      const visited = new Set<string>([cur.id]);
      while (queue.length > 0) {
        const nextId = queue.shift()!;
        for (const evoId of getDirectEvolutionIds(nextId)) {
          if (visited.has(evoId)) continue;
          visited.add(evoId);
          const evoDex = getDexSpeciesById(evoId);
          if (evoDex) {
            if (evoDex.bst > maxLineageBst) maxLineageBst = evoDex.bst;
            queue.push(evoDex.id);
          }
        }
      }
      const isRare = maxLineageBst >= 560;
      list.push({
        id: cur.id,
        dexNum: cur.num,
        nameZh: getSpeciesZh(cur.id, cur.name),
        price: isRare ? BREEDER_EGG_RARE_PRICE : BREEDER_EGG_NORMAL_PRICE,
        isRare,
      });
    }
    const q = eggQuery.trim().toLowerCase();
    const matched = q
      ? list.filter((x) => x.nameZh.toLowerCase().includes(q) || x.id.includes(q))
      : list;
    return {
      breedableChoices: matched.slice(0, 12),
      totalBreedableMatches: matched.length,
    };
  }, [profile.safariSpeciesIds, eggQuery]);

  const handleGrowthTrain = async (stat?: keyof StatBlock) => {
    if (busy || !activeMon || charges <= 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town/daycare-growth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, stat }),
      });
      const data = (await res.json()) as {
        profile?: PlayerProfile;
        boostedStat?: keyof StatBlock;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '特训失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      const sLabel = STAT_LABELS.find((s) => s.key === data.boostedStat)?.label ?? '';
      setNotice(`${getSpeciesZh(activeMon.speciesId, activeMon.name)} ${sLabel} +2 IV！`);
    } finally {
      setBusy(false);
    }
  };

  const handleOrderEgg = async (speciesId: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town/breeder-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speciesId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '委托失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice('已委托寻蛋，在冒险中击败 3 位道馆主后即可孵化 3V！');
    } finally {
      setBusy(false);
    }
  };

  const handleHatchEgg = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town/breeder-hatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        profile?: PlayerProfile;
        hatchedMon?: { speciesId: string; name: string; shiny?: boolean };
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '孵化失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      const hm = data.hatchedMon;
      setNotice(
        hm
          ? `孵化出 ${hm.shiny ? '★' : ''}${getSpeciesZh(hm.speciesId, hm.name)}（保底 3V），已入电脑！`
          : '孵化成功，已入电脑！'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      {notice && (
        <div className="rounded-lg bg-[#1fc3b3]/15 px-2.5 py-1 text-[10.5px] font-black text-[#128a7e]">
          {notice}
        </div>
      )}

      {/* 1. Daycare Free Growth Sync */}
      {hasGrowth && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
              <Sparkles className="h-3.5 w-3.5 text-[#14998c]" />
              成长同步（免费 +2 IV）
            </span>
            <span className="font-pixel-num font-black text-[#128a7e]">余 {charges}/5 次</span>
          </div>
          {pcMons.length > 0 && activeMon ? (
            <>
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {pcMons.map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => setSelectedUid(m.uid)}
                    className={`flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-black ${
                      activeMon.uid === m.uid
                        ? 'wf-keep-white bg-[#1fc3b3] text-white'
                        : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} shiny={m.shiny} variant="gen5" className="h-5 w-5" />
                    <span>{getSpeciesZh(m.speciesId, m.name)}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {STAT_LABELS.map(({ key, label }) => {
                  const val = activeMon.ivs[key];
                  const canBoost = !busy && charges > 0 && val < 31;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!canBoost}
                      onClick={() => handleGrowthTrain(key)}
                      className={`wf-btn h-7 !rounded-lg px-2 text-[10px] ${
                        canBoost ? 'wf-btn-emerald' : 'wf-btn-slate'
                      }`}
                    >
                      {label} {val}{val < 31 ? '+2' : ''}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
              打通 ≥3 道馆自动获 1 次免费特训
            </div>
          )}
        </div>
      )}

      {/* 2. Daycare Breeder (Dex Egg Commission) */}
      {hasBreeder && (
        <div
          className={`flex flex-col gap-1.5 ${
            hasGrowth ? 'border-t border-[var(--wf-border-card)] pt-2' : ''
          }`}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
              <Egg className="h-3.5 w-3.5 text-[#e0760c]" />
              图鉴寻蛋师（保底 3×31V）
            </span>
            <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
              过3道馆孵化
            </span>
          </div>

          {pendingEgg ? (
            <div className="flex items-center justify-between gap-2 py-1">
              <div className="flex min-w-0 items-center gap-2">
                <PokemonSprite speciesId={pendingEgg.speciesId} variant="gen5" className="h-8 w-8 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-[var(--wf-ink)]">
                    {pendingEgg.nameZh} 的蛋
                  </div>
                  <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {pendingEgg.gymsRemaining > 0
                      ? `还需击败 ${pendingEgg.gymsRemaining} 位道馆主`
                      : '已就绪！点击孵化领取 3V 个体'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={busy || pendingEgg.gymsRemaining > 0}
                onClick={handleHatchEgg}
                className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                  pendingEgg.gymsRemaining <= 0 ? 'wf-btn-emerald' : 'wf-btn-slate'
                }`}
              >
                {pendingEgg.gymsRemaining <= 0 ? '孵化领取' : `剩 ${pendingEgg.gymsRemaining} 馆`}
              </button>
            </div>
          ) : (
            <>
              <input
                type="text"
                value={eggQuery}
                onChange={(e) => setEggQuery(e.target.value)}
                placeholder="筛选已收录图鉴物种…"
                className="h-7 rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2 text-[11px] font-bold text-[var(--wf-ink)] outline-none focus:border-[#1fc3b3]"
              />
              <div className="max-h-36 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
                {breedableChoices.length === 0 ? (
                  <div className="py-2 text-center text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                    暂无匹配的已收录非传说物种
                  </div>
                ) : (
                  breedableChoices.map((sp) => (
                    <div key={sp.id} className="flex items-center justify-between gap-2 py-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <PokemonSprite speciesId={sp.id} dexNum={sp.dexNum} variant="gen5" className="h-6 w-6 shrink-0" />
                        <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                          {sp.nameZh}
                        </span>
                        {sp.isRare && (
                          <span className="rounded bg-[#ff9421]/15 px-1 text-[9px] font-black text-[#e0760c]">
                            稀有
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busy || profile.money < sp.price}
                        onClick={() => handleOrderEgg(sp.id)}
                        className={`wf-btn h-6 shrink-0 !rounded-md px-2 text-[10px] ${
                          profile.money >= sp.price ? 'wf-btn-gold' : 'wf-btn-slate'
                        }`}
                      >
                        ₽{sp.price.toLocaleString()}
                      </button>
                    </div>
                  ))
                )}
              </div>
              {totalBreedableMatches > 12 && (
                <div className="text-center text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  显示前 12 / {totalBreedableMatches} 种，输入名称筛选更多
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface TownUniqueLabPanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

export function TownUniqueLabPanel({ profile, onProfileUpdated }: TownUniqueLabPanelProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const activeIds = profile.activeUniqueSignalIds ?? [];

  const handleToggle = async (signalId: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town/toggle-unique-signal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signalId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice(data.error || '切换失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
          <Radio className="h-3.5 w-3.5 text-[#0284c7]" />
          异域信号仪（冒险偶遇特异变体）
        </span>
        <span className="font-pixel-num font-black text-[#0284c7]">
          已激活 {activeIds.length}/{MAX_ACTIVE_UNIQUE_SIGNALS}
        </span>
      </div>

      {notice && (
        <div className="rounded-lg bg-rose-500/12 px-2.5 py-1 text-[10.5px] font-black text-rose-600">
          {notice}
        </div>
      )}

      <div className="max-h-52 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
        {UNIQUE_LAB_SIGNALS_CATALOG.map((sig) => {
          const isOn = activeIds.includes(sig.id);
          return (
            <div key={sig.id} className="flex items-center justify-between gap-2 py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <PokemonSprite speciesId={sig.speciesId} variant="gen5" className="h-7 w-7 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-[var(--wf-ink)]">{sig.nameZh}</div>
                  <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {sig.abilityZh} · 绝招「{sig.signatureMoveZh}」
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={busy || (!isOn && activeIds.length >= MAX_ACTIVE_UNIQUE_SIGNALS)}
                onClick={() => handleToggle(sig.id)}
                className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                  isOn ? 'wf-btn-cyan' : 'wf-btn-slate'
                }`}
              >
                {isOn ? '追踪中' : '激活'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
