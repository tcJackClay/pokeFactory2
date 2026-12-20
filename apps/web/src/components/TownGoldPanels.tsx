import { useEffect, useMemo, useState } from 'react';
import { getAbilityZh, getMoveZh, getNatureZh, getSpeciesZh } from '@rogue/assets/client';
import { createRogueMon, getDexSpeciesById, getDirectEvolutionIds, getHubEvolutionOptions, isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter/battle';
import {
  BREEDER_EGG_NORMAL_PRICE,
  BREEDER_EGG_RARE_PRICE,
  buildHubMartCatalog,
  EVO_ITEMS_CATALOG,
  getDaycareExpShareRatio,
  getDaycareExpSlotCount,
  getEvoItemMeta,
  getGimmickConsumableMeta,
  getHeldItemZh,
  getUniqueLabMaxLocked,
  getUniqueLabSlotCount,
  getUniqueLabUnlockedRarities,
  hasHubUpgrade,
  RESTSTOP_SHOP_ITEMS,
  TM_CATALOG,
  TOWN_DOJO_MOVE_PRICE,
  UNIQUE_LAB_REFRESH_COST,
  UNIQUE_LAB_SIGNALS_CATALOG,
  UNIQUE_RARITY_STYLE_MAP,
} from '@rogue/core';
import { STARTER_MON_LEVEL, type DynamicUniqueOffer, type PlayerProfile, type StatBlock, type UniqueMonRarity } from '@rogue/shared';
import { BookOpen, CheckCircle2, Clock, Egg, Gift, Lock, Radio, RefreshCw, Sparkles, Unlock } from 'lucide-react';
import { PokeballStatusIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { MonPickerStrip } from './MonPickerStrip';
import { MoveOptionRow } from './MoveOptionRow';
import type { CultivationTab } from './PartnerCultivationSheet';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { UniqueBadge, UniqueIcon } from './UniqueBadge';
import { NoticeBar, WfEmptyState, WfModal, WfSearchInput, WfSegment, type NoticeTone } from './WfUi';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';
import { getStatLabelZh, STAT_IV_ROWS } from '../utils/pokemonStats';

interface TownMoveDojoPanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onBallGuyAwarded?: (msg: string) => void;
  onOpenCultivate?: (tab?: CultivationTab, monUid?: string) => void;
}

interface LegalDojoMove {
  id: string;
  nameZh: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  price?: number;
  source: 'unique' | 'owned_tm' | 'level' | 'tm' | 'egg' | 'tutor';
  requiresDojo?: boolean;
}

export function TownMoveDojoPanel({
  profile,
  onProfileUpdated,
  onBallGuyAwarded,
  onOpenCultivate,
}: TownMoveDojoPanelProps) {
  const hasDojo = hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner');
  const hasAllTms = hasHubUpgrade(profile.hubUpgrades, 'town_marts_tms_plus');
  const starterBaseLevel = 10 + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
  const pcMons = profile.safariMons ?? [];
  const defaultUid =
    (profile.preferredStarterUid && pcMons.find((m) => m.uid === profile.preferredStarterUid)?.uid) ||
    pcMons.find((m) => m.speciesId === profile.preferredStarterSpeciesId)?.uid ||
    pcMons[0]?.uid ||
    '';
  const [selectedUid, setSelectedUid] = useState(defaultUid);
  const [slotIdx, setSlotIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: NoticeTone } | null>(null);
  const [legalMoves, setLegalMoves] = useState<LegalDojoMove[]>([]);
  const [serverCurrentMoveIds, setServerCurrentMoveIds] = useState<string[] | null>(null);
  const [loadingMoves, setLoadingMoves] = useState(false);

  const activeMon = pcMons.find((m) => m.uid === selectedUid) ?? pcMons[0];

  const currentMoveIds = useMemo(() => {
    if (serverCurrentMoveIds && serverCurrentMoveIds.length > 0) return serverCurrentMoveIds;
    if (!activeMon) return [] as string[];
    return activeMon.customMoveIds && activeMon.customMoveIds.length > 0
      ? activeMon.customMoveIds
      : createRogueMon({ speciesId: activeMon.speciesId, level: starterBaseLevel }).moves.map((m) => m.id);
  }, [activeMon, serverCurrentMoveIds, starterBaseLevel]);

  useEffect(() => {
    if (!hasDojo || !activeMon) {
      setLegalMoves([]);
      setServerCurrentMoveIds(null);
      return;
    }
    let alive = true;
    setLoadingMoves(true);
    setServerCurrentMoveIds(null);
    apiFetch(`/api/profile/${profile.id}/town/dojo-moves/${activeMon.uid}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: { moves?: LegalDojoMove[]; currentMoves?: Array<{ id: string }> }) => {
        if (!alive) return;
        if (Array.isArray(data.moves)) setLegalMoves(data.moves);
        if (Array.isArray(data.currentMoves)) {
          setServerCurrentMoveIds(data.currentMoves.map((m) => m.id));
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
  }, [
    hasDojo,
    profile.id,
    activeMon?.uid,
    activeMon?.speciesId,
    activeMon?.hubLevel,
    profile.hubUpgrades?.length,
    profile.hubBag?.tms?.length,
  ]);

  const learnableList = useMemo(() => {
    const curSet = new Set(currentMoveIds);
    return legalMoves.filter((m) => !curSet.has(m.id));
  }, [legalMoves, currentMoveIds]);

  const handleTeach = async (moveId: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/dojo-learn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, moveId, slotIndex: slotIdx }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        currentMoves?: Array<{ id: string }>;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '教学失败', tone: 'error' });
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      if (Array.isArray(data.currentMoves)) {
        setServerCurrentMoveIds(data.currentMoves.map((m) => m.id));
      }
      setNotice({ text: `已定制起手招式「${getMoveZh(moveId, moveId)}」`, tone: 'success' });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleClaimBallGuy = async () => {
    if (busy || !profile.ballGuyAvailable) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/ball-guy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        awardedBall?: { nameZh: string };
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '领取失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      const awardMsg = `球哥赠予「${data.awardedBall?.nameZh ?? '精灵球'} ×1」，已存入局外背包`;
      if (onBallGuyAwarded) {
        onBallGuyAwarded(awardMsg);
      } else {
        setNotice({
          text: awardMsg,
          tone: 'success',
        });
      }
      onProfileUpdated(data.profile);
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {profile.ballGuyAvailable && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#f59e0b]/15 px-2.5 py-2">
          <span className="flex items-center gap-1.5 text-xs font-black text-[#e0760c]">
            <Gift className="h-4 w-4 shrink-0" />
            球哥赠礼 · 永久随机球 ×1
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

      {notice && (
        <NoticeBar tone={notice.tone} variant="inline">
          {notice.text}
        </NoticeBar>
      )}

      {!hasDojo ? null : pcMons.length === 0 ? (
        <WfEmptyState size="sm">电脑暂无搭档</WfEmptyState>
      ) : (
        <>
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
              <BookOpen className="h-3.5 w-3.5 text-[#0284c7]" />
              起手配招
            </span>
            {onOpenCultivate ? (
              <button
                type="button"
                onClick={() => onOpenCultivate('moves', activeMon?.uid)}
                className="font-black text-[color:var(--skin-accent-ink)]"
              >
                全功能培养 →
              </button>
            ) : (
              <span className="font-pixel-num font-black text-[#e0760c]">按招式计价</span>
            )}
          </div>

      <MonPickerStrip
        items={pcMons}
        selectedUid={activeMon?.uid}
        onSelect={setSelectedUid}
      />

      {/* Current 4 move slots (pick slot to replace when all 4 slots are filled) */}
      {currentMoveIds.length < 4 && (
        <div className="text-[10px] font-bold text-[color:var(--skin-accent-ink)]">
          存在空位，学新招直接填入
        </div>
      )}
      <div className="grid grid-cols-2 gap-1">
        {[0, 1, 2, 3].map((idx) => {
          const mvId = currentMoveIds[idx];
          const highlightReplace = currentMoveIds.length >= 4 && slotIdx === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSlotIdx(idx)}
              className={`rounded-lg px-2 py-1 text-left text-[10.5px] font-black transition ${
                highlightReplace
                  ? 'bg-[#0284c7]/15 text-[#0284c7] ring-1 ring-[#0284c7]'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
              }`}
            >
              #{idx + 1} {mvId ? getMoveZh(mvId, mvId) : '空位'}
            </button>
          );
        })}
      </div>

      <div className="max-h-48 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
        {loadingMoves ? (
          <WfEmptyState size="sm">加载可学招式中…</WfEmptyState>
        ) : learnableList.length === 0 ? (
          <WfEmptyState size="sm">
            {hasAllTms
              ? '已掌握全部可学招式'
              : '暂无可学招式，升商店区全套 TM 可扩充'}
          </WfEmptyState>
        ) : (
          learnableList.map((mv) => {
            const mvPrice = mv.price ?? TOWN_DOJO_MOVE_PRICE;
            const isFree = mvPrice === 0;
            const badgeText =
              mv.source === 'unique'
                ? ''
                : mv.source === 'owned_tm'
                ? '永久TM'
                : mv.source === 'egg'
                  ? '蛋招'
                  : mv.source === 'tutor'
                    ? '教学'
                    : mv.source === 'tm'
                      ? 'TM'
                      : isFree
                        ? '回忆'
                        : '';
            return (
              <MoveOptionRow
                key={mv.id}
                nameZh={mv.nameZh}
                badge={
                  mv.source === 'unique' ? (
                    <UniqueBadge
                      rarity={activeMon?.uniqueMeta?.rarity ?? 'EXOTIC'}
                      iconOnly
                      compact
                    />
                  ) : badgeText ? (
                    <span
                      className={`shrink-0 rounded px-1 text-[9px] font-black ${
                        isFree
                          ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)]'
                          : 'bg-[#0284c7]/12 text-[#0284c7]'
                      }`}
                    >
                      {badgeText}
                    </span>
                  ) : undefined
                }
                type={mv.type}
                category={mv.category}
                power={mv.power}
                action={
                  <button
                    type="button"
                    disabled={busy || (!isFree && profile.money < mvPrice)}
                    onClick={() => handleTeach(mv.id)}
                    className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                      isFree
                        ? 'wf-btn-emerald'
                        : profile.money >= mvPrice
                          ? 'wf-btn-cyan'
                          : 'wf-btn-slate'
                    }`}
                  >
                    {isFree ? '免费' : `₽${mvPrice}`}
                  </button>
                }
              />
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
  onOpenCultivate?: (tab?: CultivationTab, monUid?: string) => void;
}

const HUB_BAG_BALL_NAMES: Record<string, string> = Object.fromEntries(
  RESTSTOP_SHOP_ITEMS.filter((i) => i.category === 'ball').map((i) => [i.itemKey, i.nameZh])
);
const HUB_BAG_HEAL_NAMES: Record<string, string> = Object.fromEntries(
  RESTSTOP_SHOP_ITEMS.filter((i) => i.category === 'heal').map((i) => [i.itemKey, i.nameZh])
);
const HUB_BAG_EVO_NAMES: Record<string, string> = Object.fromEntries(
  EVO_ITEMS_CATALOG.map((e) => [e.id, e.nameZh])
);
const HUB_BAG_TM_MAP = new Map(TM_CATALOG.map((t) => [t.moveId, t]));

/**
 * Decision #2: Authentic GBA Persistent Hub Mart + Full Hub Bag Overview
 * Items bought here live permanently in `profile.hubBag` — snapshotted into every run & restored intact on run end!
 */
export function TownPreRunSuppliesPanel({
  profile,
  onProfileUpdated,
  onOpenCultivate,
}: TownPreRunSuppliesPanelProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: NoticeTone } | null>(null);
  const [tab, setTab] = useState<'shop' | 'bag'>('shop');
  const [buyQty, setBuyQty] = useState<1 | 5>(1);
  const [section, setSection] = useState<'general' | 'balls' | 'tms' | 'enhancers' | 'held' | 'rare_mastery'>('general');

  // Exclude Coin Cases ('bank') here since Market Bank already provides dedicated Coin Case purchasing
  const catalog = useMemo(
    () => buildHubMartCatalog(profile).filter((c) => c.section !== 'bank'),
    [profile]
  );
  const sectionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of catalog) counts[c.section] = (counts[c.section] ?? 0) + 1;
    return counts;
  }, [catalog]);

  const activeSection = (sectionCounts[section] ?? 0) > 0 ? section : ((catalog[0]?.section as typeof section | undefined) ?? 'general');
  const visibleEntries = useMemo(
    () => catalog.filter((c) => c.section === activeSection),
    [catalog, activeSection]
  );

  const hubBag = profile.hubBag;
  const bagBalls = Object.entries(hubBag?.balls ?? {}).filter(([, c]) => (c ?? 0) > 0);
  const bagHeals = Object.entries(hubBag?.heals ?? {}).filter(([, c]) => (c ?? 0) > 0);
  const bagHeld = Object.entries(hubBag?.heldItems ?? {}).filter(([, c]) => c > 0);
  const bagTms = hubBag?.tms ?? [];
  const bagEvos = Object.entries(hubBag?.evoItems ?? {}).filter(([, c]) => c > 0);
  const smallCases = hubBag?.coinCases?.small ?? 0;
  const largeCases = hubBag?.coinCases?.large ?? 0;
  const totalBagKinds =
    bagBalls.length +
    bagHeals.length +
    bagHeld.length +
    bagTms.length +
    bagEvos.length +
    (smallCases > 0 ? 1 : 0) +
    (largeCases > 0 ? 1 : 0);

  const handleBuy = async (entryId: string, qty: number, itemKey?: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/hub-mart/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entryId, quantity: qty }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        boughtQty?: number;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '购买失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      const count = data.boughtQty ?? qty;
      setNotice({
        text:
          itemKey === 'pp-up'
            ? `已购入 PP 提升剂 ×${count}，可在搭档配招中永久提升 PP`
            : `已存入局外背包 ×${count}，局后无损恢复`,
        tone: 'success',
      });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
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
  ];
  const sectionTabs = allSectionTabs.filter((t) => (sectionCounts[t.id] ?? 0) > 0);

  return (
    <div className="flex flex-col gap-2">
      {onOpenCultivate && tab === 'shop' && (
        <div className="flex justify-end text-[11px]">
          <button
            type="button"
            onClick={() => onOpenCultivate('item')}
            className="shrink-0 font-black text-[#e0760c]"
          >
            搭档装配 →
          </button>
        </div>
      )}

      <WfSegment
        size="sm"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'shop', label: '采购入包', activeTone: 'gold' },
          { id: 'bag', label: '局外背包', badge: totalBagKinds, activeTone: 'emerald' },
        ]}
      />

      {notice && (
        <NoticeBar tone={notice.tone} variant="inline">
          {notice.text}
        </NoticeBar>
      )}

      {tab === 'shop' ? (
        <>
          <div className="flex items-center justify-between gap-1.5">
            <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto pb-0.5">
              {sectionTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSection(t.id)}
                  className={`shrink-0 rounded-lg px-2 py-1 text-[10.5px] font-black transition ${
                    activeSection === t.id
                      ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                      : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {activeSection !== 'tms' && (
              <div className="flex shrink-0 items-center rounded-lg bg-[var(--wf-seg-bg)] p-0.5 text-[10px] font-black">
                <button
                  type="button"
                  onClick={() => setBuyQty(1)}
                  className={`rounded-md px-1.5 py-0.5 ${
                    buyQty === 1 ? 'wf-keep-white bg-[#ff9421] text-white' : 'text-[var(--wf-ink-muted)]'
                  }`}
                >
                  ×1
                </button>
                <button
                  type="button"
                  onClick={() => setBuyQty(5)}
                  className={`rounded-md px-1.5 py-0.5 ${
                    buyQty === 5 ? 'wf-keep-white bg-[#ff9421] text-white' : 'text-[var(--wf-ink-muted)]'
                  }`}
                >
                  ×5
                </button>
              </div>
            )}
          </div>

          {activeSection === 'balls' && (
            <div className="text-[10px] font-bold text-[color:var(--skin-accent-ink)]">
              冒险专用球 · 独立于原野区
            </div>
          )}

          <div className="max-h-60 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
            {visibleEntries.map((item) => {
              const cap = item.category === 'tm' ? 1 : 99;
              const ownedTm = item.category === 'tm' && item.ownedQty > 0;
              const atCap = item.ownedQty >= cap;
              const effectiveQty =
                item.category === 'tm' ? 1 : Math.min(buyQty, Math.max(1, cap - item.ownedQty));
              const totalPrice = item.price * effectiveQty;
              const canBuy = !ownedTm && !atCap && profile.money >= totalPrice;
              const inRunOnly =
                item.category === 'evo_item' ||
                item.itemKey === 'ability-capsule' ||
                item.itemKey === 'ability-patch';
              const isHubConsumable = item.itemKey === 'pp-up';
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
                        {inRunOnly && (
                          <span className="shrink-0 rounded bg-[#0284c7]/12 px-1 text-[9px] font-black text-[#0284c7]">
                            局内用
                          </span>
                        )}
                        {isHubConsumable && (
                          <span className="shrink-0 rounded bg-[#ff9421]/15 px-1 text-[9px] font-black text-[#e0760c]">
                            局外消耗
                          </span>
                        )}
                        {item.ownedQty > 0 && item.category !== 'tm' && (
                          <span className="font-pixel-num shrink-0 text-[10px] text-[color:var(--skin-accent-strong)]">
                            ×{item.ownedQty}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        {item.descZh}
                      </div>
                    </div>
                  </div>
                  {ownedTm ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                      <CheckCircle2 className="h-3 w-3" />
                      永久
                    </span>
                  ) : atCap ? (
                    <span className="shrink-0 rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
                      已满
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canBuy || busy}
                      onClick={() => handleBuy(item.id, effectiveQty, item.itemKey)}
                      className={`wf-btn h-7 shrink-0 !rounded-lg px-2 text-[10.5px] ${
                        canBuy ? 'wf-btn-gold' : 'wf-btn-slate'
                      }`}
                    >
                      {effectiveQty > 1 ? `×${effectiveQty} ` : ''}₽{totalPrice.toLocaleString()}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="max-h-64 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
          {totalBagKinds === 0 ? (
            <WfEmptyState>局外背包为空</WfEmptyState>
          ) : (
            <>
              {(smallCases > 0 || largeCases > 0) && (
                <div className="py-1.5">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-black text-[#e0760c]">
                    <span>硬币盒 · 开局折现</span>
                    <span className="font-pixel-num">
                      +₽{(smallCases * 1000 + largeCases * 10000).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] font-black">
                    {smallCases > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <ItemSprite itemKey="amuletcoin" className="h-4 w-4" />
                        小硬币盒 ×{smallCases}
                      </span>
                    )}
                    {largeCases > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <ItemSprite itemKey="amuletcoin" className="h-4 w-4" />
                        大硬币盒 ×{largeCases}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {bagBalls.length > 0 && (
                <div className="py-1.5">
                  <div className="mb-1 text-[10px] font-black text-[color:var(--skin-accent-ink)]">冒险精灵球</div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-black">
                    {bagBalls.map(([k, qty]) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <ItemSprite itemKey={k} className="h-4 w-4" />
                        <span>{HUB_BAG_BALL_NAMES[k] ?? k}</span>
                        <span className="font-pixel-num text-[color:var(--skin-accent-strong)]">×{qty}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {bagHeals.length > 0 && (
                <div className="py-1.5">
                  <div className="mb-1 text-[10px] font-black text-[#0284c7]">回复与强化药</div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-black">
                    {bagHeals.map(([k, qty]) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <ItemSprite itemKey={k} className="h-4 w-4" />
                        <span>{HUB_BAG_HEAL_NAMES[k] ?? k}</span>
                        <span className="font-pixel-num text-[#0284c7]">×{qty}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {bagHeld.length > 0 && (
                <div className="py-1.5">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-black text-[#e0760c]">
                    <span>携带道具</span>
                    {onOpenCultivate && (
                      <button
                        type="button"
                        onClick={() => onOpenCultivate('item')}
                        className="text-[color:var(--skin-accent-ink)]"
                      >
                        去装配 →
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-black">
                    {bagHeld.map(([k, qty]) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <ItemSprite itemKey={k} className="h-4 w-4" />
                        <span>{getHeldItemZh(k)}</span>
                        <span className="font-pixel-num text-[#e0760c]">×{qty}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {bagTms.length > 0 && (
                <div className="py-1.5">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-black text-[#0284c7]">
                    <span>永久招式机 TM</span>
                    {onOpenCultivate && (
                      <button
                        type="button"
                        onClick={() => onOpenCultivate('moves')}
                        className="text-[color:var(--skin-accent-ink)]"
                      >
                        去配招 →
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] font-black">
                    {bagTms.map((mvId) => {
                      const tm = HUB_BAG_TM_MAP.get(mvId);
                      return (
                        <span key={mvId} className="inline-flex items-center gap-1">
                          <ItemSprite itemKey="tm-normal" className="h-4 w-4" />
                          <span>{tm?.nameZh ?? getMoveZh(mvId, mvId)}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {bagEvos.length > 0 && (
                <div className="py-1.5">
                  <div className="mb-1 text-[10px] font-black text-[var(--wf-ink-muted)]">
                    进化与机制道具
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-black">
                    {bagEvos.map(([k, qty]) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <ItemSprite itemKey={k} className="h-4 w-4" />
                        <span>{getGimmickConsumableMeta(k)?.nameZh ?? getEvoItemMeta(k)?.nameZh ?? HUB_BAG_EVO_NAMES[k] ?? k}</span>
                        <span className="font-pixel-num text-[color:var(--skin-accent-strong)]">×{qty}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface TownDaycarePanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onOpenCultivate?: (tab?: CultivationTab, monUid?: string) => void;
}

export function TownDaycarePanel({ profile, onProfileUpdated, onOpenCultivate }: TownDaycarePanelProps) {
  const hasGrowth = hasHubUpgrade(profile.hubUpgrades, 'town_daycare_exp');
  const hasBreeder = hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_breeder');
  const slotCap = getDaycareExpSlotCount(profile.hubUpgrades);
  const shareRatio = getDaycareExpShareRatio(profile.hubUpgrades);
  const pcMons = profile.safariMons ?? [];
  const defaultUid =
    (profile.preferredStarterUid && pcMons.find((m) => m.uid === profile.preferredStarterUid)?.uid) ||
    pcMons.find((m) => m.speciesId === profile.preferredStarterSpeciesId)?.uid ||
    pcMons[0]?.uid ||
    '';
  const [selectedUid, setSelectedUid] = useState(defaultUid);
  const [eggQuery, setEggQuery] = useState('');
  const [showAllBreedable, setShowAllBreedable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: NoticeTone } | null>(null);

  const activeMon = pcMons.find((m) => m.uid === selectedUid) ?? pcMons[0];
  const charges = profile.daycareGrowthCharges ?? 0;
  const pendingEgg = profile.pendingBreederEgg ?? null;
  const slottedUids = useMemo(() => {
    const owned = new Set(pcMons.map((m) => m.uid));
    return (profile.daycareSlotUids ?? []).filter((u) => owned.has(u)).slice(0, slotCap);
  }, [pcMons, profile.daycareSlotUids, slotCap]);
  const slottedMons = useMemo(
    () => slottedUids.map((u) => pcMons.find((m) => m.uid === u)).filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [slottedUids, pcMons]
  );

  const { breedableChoices, totalBreedableMatches } = useMemo(() => {
    const REGIONAL_EGG_FORMES = new Set(['Alola', 'Galar', 'Hisui', 'Paldea']);
    const registered = profile.safariSpeciesIds ?? [];
    const seenBase = new Set<string>();
    const list: Array<{
      id: string;
      dexNum: number;
      nameZh: string;
      searchText: string;
      price: number;
      isRare: boolean;
    }> = [];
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
      if (cur.forme && !REGIONAL_EGG_FORMES.has(cur.forme) && cur.baseSpecies) {
        const canonical = getDexSpeciesById(cur.baseSpecies);
        if (canonical) cur = canonical;
      }
      if (seenBase.has(cur.id) || isLegendaryOrMythicalSpecies(cur.id)) continue;
      seenBase.add(cur.id);
      // Compute full evolution lineage max BST & searchable lineage names (e.g. searching 烈咬陆鲨 matches 圆陆鲨)
      let maxLineageBst = cur.bst;
      const searchTerms = new Set<string>([
        cur.id.toLowerCase(),
        cur.name.toLowerCase(),
        getSpeciesZh(cur.id, cur.name).toLowerCase(),
      ]);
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
            searchTerms.add(evoDex.id.toLowerCase());
            searchTerms.add(evoDex.name.toLowerCase());
            searchTerms.add(getSpeciesZh(evoDex.id, evoDex.name).toLowerCase());
            queue.push(evoDex.id);
          }
        }
      }
      const isRare = maxLineageBst >= 560;
      list.push({
        id: cur.id,
        dexNum: cur.num,
        nameZh: getSpeciesZh(cur.id, cur.name),
        searchText: Array.from(searchTerms).join(' '),
        price: isRare ? BREEDER_EGG_RARE_PRICE : BREEDER_EGG_NORMAL_PRICE,
        isRare,
      });
    }
    list.sort((a, b) => a.dexNum - b.dexNum || a.id.localeCompare(b.id));
    const q = eggQuery.trim().toLowerCase();
    const matched = q ? list.filter((x) => x.searchText.includes(q)) : list;
    return {
      breedableChoices: showAllBreedable ? matched : matched.slice(0, 12),
      totalBreedableMatches: matched.length,
    };
  }, [profile.safariSpeciesIds, eggQuery, showAllBreedable]);

  const handleSaveDaycareSlots = async (nextUids: string[], okText: string) => {
    if (busy || slotCap <= 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/daycare-slots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUids: nextUids }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '寄放更新失败', tone: 'error' });
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      setNotice({ text: okText, tone: 'success' });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleGrowthTrain = async (stat?: keyof StatBlock) => {
    if (busy || !activeMon || charges <= 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/daycare-growth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, stat }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        boostedStat?: keyof StatBlock;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '特训失败', tone: 'error' });
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      const sLabel = data.boostedStat ? getStatLabelZh(data.boostedStat) : '';
      setNotice({ text: `${getSpeciesZh(activeMon.speciesId, activeMon.name)} ${sLabel} +2 IV！`, tone: 'success' });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleOrderEgg = async (speciesId: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/breeder-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speciesId }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '委托失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice({ text: '已委托寻蛋，在冒险中击败 3 位道馆主后即可孵化 3V！', tone: 'success' });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleHatchEgg = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/breeder-hatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        hatchedMon?: { speciesId: string; name: string; shiny?: boolean };
        intakeStatus?: 'new' | 'upgraded' | 'kept_existing';
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '孵化失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      const hm = data.hatchedMon;
      const intakeSuffix =
        data.intakeStatus === 'upgraded'
          ? '已刷新电脑更高个体'
          : data.intakeStatus === 'kept_existing'
            ? '电脑已有更高个体，保留原个体'
            : '已收录入电脑';
      setNotice({
        text: hm
          ? `孵化出 ${hm.shiny ? '★' : ''}${getSpeciesZh(hm.speciesId, hm.name)} · 保底 3V，${intakeSuffix}`
          : `孵化成功，${intakeSuffix}`,
        tone: 'success',
      });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      {notice && (
        <NoticeBar tone={notice.tone} variant="inline">
          {notice.text}
        </NoticeBar>
      )}

      {/* 1. Daycare EXP Share Slots + Free Growth Sync */}
      {hasGrowth && (
        <div className="flex flex-col gap-2">
          {slotCap > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-black text-[var(--wf-ink)]">
                  寄放经验槽 · 共享 {Math.round(shareRatio * 100)}%
                </span>
                <span className="font-pixel-num font-black text-[color:var(--skin-accent-ink)]">
                  {slottedMons.length}/{slotCap}
                </span>
              </div>
              {slottedMons.length > 0 ? (
                <div className="divide-y divide-[var(--wf-border-card)]">
                  {slottedMons.map((m) => {
                    const lvl = Math.max(STARTER_MON_LEVEL, Math.min(100, Math.floor(m.hubLevel ?? STARTER_MON_LEVEL)));
                    const canEvo = getHubEvolutionOptions(m.speciesId, lvl, {
                      item: m.item,
                      evoItemBag: profile.hubBag?.evoItems,
                    }).some((o) => o.eligible);
                    return (
                      <div key={m.uid} className="flex items-center justify-between gap-2 py-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} shiny={m.shiny} variant="gen5" className="h-6 w-6 shrink-0" />
                          <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                            {m.uniqueMeta?.titleZh || getSpeciesZh(m.speciesId, m.name)}
                          </span>
                          <span className="font-pixel-num shrink-0 text-[10px] font-black text-[color:var(--skin-accent-strong)]">
                            Lv.{lvl}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {canEvo && onOpenCultivate && (
                            <button
                              type="button"
                              onClick={() => onOpenCultivate('iv', m.uid)}
                              className="wf-btn wf-btn-emerald h-6 !rounded-md px-2 text-[10px]"
                            >
                              可进化
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleSaveDaycareSlots(
                                slottedUids.filter((u) => u !== m.uid),
                                `已将 ${getSpeciesZh(m.speciesId, m.name)} 移出寄放槽`
                              )
                            }
                            className="wf-btn wf-btn-slate h-6 !rounded-md px-2 text-[10px]"
                          >
                            移出
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  暂无寄放搭档
                </div>
              )}
            </div>
          )}

          <div className={`flex flex-col gap-1.5 ${slotCap > 0 ? 'border-t border-[var(--wf-border-card)] pt-2' : ''}`}>
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1 font-black text-[var(--wf-ink)]">
                <Sparkles className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
                成长同步 · 免费 +2 IV
              </span>
              <span className="font-pixel-num font-black text-[color:var(--skin-accent-ink)]">{charges}/5 次</span>
            </div>
            {pcMons.length > 0 && activeMon ? (
              <>
                <MonPickerStrip
                  items={pcMons}
                  selectedUid={activeMon.uid}
                  onSelect={setSelectedUid}
                />
                {slotCap > 0 && (
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-pixel-num font-bold text-[var(--wf-ink-muted)]">
                      {getSpeciesZh(activeMon.speciesId, activeMon.name)} · Lv.{Math.max(STARTER_MON_LEVEL, Math.min(100, Math.floor(activeMon.hubLevel ?? STARTER_MON_LEVEL)))}
                    </span>
                    {slottedUids.includes(activeMon.uid) ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleSaveDaycareSlots(
                            slottedUids.filter((u) => u !== activeMon.uid),
                            `已将 ${getSpeciesZh(activeMon.speciesId, activeMon.name)} 移出寄放槽`
                          )
                        }
                        className="wf-btn wf-btn-slate h-6 !rounded-md px-2 text-[10px]"
                      >
                        移出寄放
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || slottedUids.length >= slotCap}
                        onClick={() =>
                          handleSaveDaycareSlots(
                            [...slottedUids, activeMon.uid],
                            `已寄放 ${getSpeciesZh(activeMon.speciesId, activeMon.name)}`
                          )
                        }
                        className={`wf-btn h-6 !rounded-md px-2 text-[10px] ${
                          slottedUids.length < slotCap ? 'wf-btn-cyan' : 'wf-btn-slate'
                        }`}
                      >
                        {slottedUids.length < slotCap ? '放入寄放槽' : '寄放槽已满'}
                      </button>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-3 gap-1">
                  {STAT_IV_ROWS.map(({ key, label }) => {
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
              图鉴寻蛋师 · 保底 3×31V
            </span>
            {!pendingEgg && (
              <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                过3道馆孵化
              </span>
            )}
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
                      ? '孵化中'
                      : '可孵化'}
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
                {pendingEgg.gymsRemaining <= 0 ? (
                  '孵化领取'
                ) : (
                  <span className="inline-flex items-center gap-0.5">
                    <Clock className="h-3 w-3 shrink-0" aria-label="剩余" />
                    <span>{pendingEgg.gymsRemaining} 馆</span>
                  </span>
                )}
              </button>
            </div>
          ) : (
            <>
              <WfSearchInput
                value={eggQuery}
                onChange={setEggQuery}
                placeholder="筛选已收录图鉴物种…"
                inputClassName="h-7 text-[11px]"
              />
              <div className="max-h-36 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
                {breedableChoices.length === 0 ? (
                  <WfEmptyState size="sm">暂无匹配的已收录非传说物种</WfEmptyState>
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
                <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  <span>
                    {showAllBreedable
                      ? `已展示全部 ${totalBreedableMatches} 种`
                      : `显示前 12 / ${totalBreedableMatches} 种`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllBreedable((v) => !v)}
                    className="font-black text-[#0284c7]"
                  >
                    {showAllBreedable ? '收起' : '展开全部'}
                  </button>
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
  const [offers, setOffers] = useState<DynamicUniqueOffer[]>(profile.uniqueLabOffers ?? []);
  const [collectedExoticIds, setCollectedExoticIds] = useState<string[]>(profile.collectedExoticIds ?? []);
  const [collectedShinyExoticIds, setCollectedShinyExoticIds] = useState<string[]>(
    profile.collectedShinyExoticIds ?? []
  );
  const [showExoticDex, setShowExoticDex] = useState(false);
  const [dexShowShinySprite, setDexShowShinySprite] = useState(false);
  const [dexFilter, setDexFilter] = useState<'all' | 'missing_normal' | 'missing_shiny'>('all');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: NoticeTone } | null>(null);

  const slotCount = getUniqueLabSlotCount(profile.hubUpgrades);
  const maxLocked = getUniqueLabMaxLocked(profile.hubUpgrades);
  const unlockedRarities = getUniqueLabUnlockedRarities(profile.hubUpgrades);
  const lockedCount = offers.filter((o) => o.locked).length;
  const hasUnlockedSlots = offers.some((o) => !o.locked);

  const collectedNormalSet = useMemo(() => new Set(collectedExoticIds), [collectedExoticIds]);
  const collectedShinySet = useMemo(() => new Set(collectedShinyExoticIds), [collectedShinyExoticIds]);
  const totalExotics = UNIQUE_LAB_SIGNALS_CATALOG.length;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    apiFetch(`/api/profile/${profile.id}/town/unique-lab`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(
        (
          data: {
            profile?: PlayerProfile;
            offers?: DynamicUniqueOffer[];
            collectedExoticIds?: string[];
            collectedShinyExoticIds?: string[];
            mutated?: boolean;
          } | null
        ) => {
          if (!alive || !data) return;
          if (data.offers) setOffers(data.offers);
          if (data.collectedExoticIds) setCollectedExoticIds(data.collectedExoticIds);
          if (data.collectedShinyExoticIds) setCollectedShinyExoticIds(data.collectedShinyExoticIds);
          if (data.mutated && data.profile) onProfileUpdated(data.profile);
        }
      )
      .catch(() => {
        if (alive) setLoadError('独特实验室信号加载失败，请重试');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [profile.id, slotCount, unlockedRarities.length, reloadNonce]);

  const handleToggleLock = async (offer: DynamicUniqueOffer) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/unique-lab/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId: offer.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        offers?: DynamicUniqueOffer[];
        action?: 'locked' | 'unlocked';
        paid?: number;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '操作失败', tone: 'error' });
        return;
      }
      battleAudio.playHeal();
      if (data.offers) setOffers(data.offers);
      onProfileUpdated(data.profile);
      setNotice({
        text:
          data.action === 'locked'
            ? (data.paid ?? 0) > 0
              ? `已锁定追踪 -₽${(data.paid ?? offer.lockCost).toLocaleString()}，下局必遇`
              : '已免费重锁，下局必遇'
            : '已解除锁定，重锁免费',
        tone: 'success',
      });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (busy || !hasUnlockedSlots) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/unique-lab/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        offers?: DynamicUniqueOffer[];
        collectedExoticIds?: string[];
        collectedShinyExoticIds?: string[];
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '刷新失败', tone: 'error' });
        return;
      }
      battleAudio.playHeal();
      if (data.offers) setOffers(data.offers);
      if (data.collectedExoticIds) setCollectedExoticIds(data.collectedExoticIds);
      if (data.collectedShinyExoticIds) setCollectedShinyExoticIds(data.collectedShinyExoticIds);
      onProfileUpdated(data.profile);
      setNotice({ text: '已刷新未锁定槽位', tone: 'success' });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const allTiers: UniqueMonRarity[] = ['COMMON', 'RARE', 'EPIC', 'EXOTIC'];

  return (
    <div className="flex flex-col gap-2">
      {/* Compact Header Strip: Tracking Counter + Exotic Pokédex Toggle + Paid Refresh */}
      <div className="flex items-center justify-between gap-1.5 text-[10.5px]">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="font-pixel-num inline-flex items-center gap-1 rounded-full bg-[#0284c7]/15 px-2 py-0.5 text-[10px] font-black text-[#0284c7]">
            <Radio className="h-3 w-3 shrink-0" />
            追踪 {lockedCount}/{maxLocked}
          </span>
          <button
            type="button"
            onClick={() => setShowExoticDex((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-black transition ${
              showExoticDex
                ? 'border-rose-500/60 bg-rose-500/18 text-rose-700 dark:text-rose-300'
                : 'border-[var(--wf-border-card)] bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
            }`}
          >
            <BookOpen className="h-2.5 w-2.5" />
            <span>图鉴 {collectedNormalSet.size}/{totalExotics}</span>
            <span>·</span>
            <ShinyIcon className="h-2.5 w-2.5" />
            <span>{collectedShinySet.size}/{totalExotics}</span>
          </button>
        </div>
        <button
          type="button"
          disabled={busy || loading || !hasUnlockedSlots || profile.money < UNIQUE_LAB_REFRESH_COST}
          onClick={() => {
            if (confirmKey !== 'refresh') {
              setConfirmKey('refresh');
              return;
            }
            setConfirmKey(null);
            void handleRefresh();
          }}
          className={`wf-btn h-7 shrink-0 gap-1 !rounded-lg px-2 text-[10px] ${
            confirmKey === 'refresh'
              ? 'wf-btn-gold'
              : hasUnlockedSlots && profile.money >= UNIQUE_LAB_REFRESH_COST
                ? 'wf-btn-slate'
                : 'wf-btn-slate opacity-55'
          }`}
        >
          <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
          {confirmKey === 'refresh' ? `确认 ₽${UNIQUE_LAB_REFRESH_COST}` : `刷新 ₽${UNIQUE_LAB_REFRESH_COST}`}
        </button>
      </div>

      {/* Show rarity unlock progress strip only while tiers remain locked */}
      {unlockedRarities.length < allTiers.length && (
        <div className="flex flex-wrap items-center gap-1 text-[9.5px]">
          {allTiers.map((tier) => {
            const isUnlocked = unlockedRarities.includes(tier);
            const meta = UNIQUE_RARITY_STYLE_MAP[tier];
            return (
              <span
                key={tier}
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-black ${
                  isUnlocked ? meta.pillClass : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-55'
                }`}
              >
                {!isUnlocked ? <Lock className="h-2.5 w-2.5" /> : <UniqueIcon rarity={tier} className="h-3 w-3" />}
                {meta.labelZh}
              </span>
            );
          })}
        </div>
      )}

      {/* 24-Species Exotic Dual-Color Pokédex Sheet Modal (Zero Nested Scroll + Missing-Color Filters) */}
      {showExoticDex && (() => {
        const filteredExotics = UNIQUE_LAB_SIGNALS_CATALOG.filter((sig) => {
          if (dexFilter === 'missing_normal') return !collectedNormalSet.has(sig.id);
          if (dexFilter === 'missing_shiny') return !collectedShinySet.has(sig.id);
          return true;
        });
        return (
          <WfModal
            variant="sheet"
            title={
              <>
                <UniqueIcon rarity="EXOTIC" className="h-4 w-4 text-rose-500" />
                <span>异域双色图鉴</span>
              </>
            }
            subtitle={`普色 ${collectedNormalSet.size}/${totalExotics} · 闪光 ${collectedShinySet.size}/${totalExotics}`}
            onClose={() => setShowExoticDex(false)}
          >
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'all', label: `全部 ${totalExotics}` },
                      { id: 'missing_normal', label: `缺普色 ${totalExotics - collectedNormalSet.size}` },
                      { id: 'missing_shiny', label: `缺闪光 ${totalExotics - collectedShinySet.size}` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDexFilter(f.id)}
                      className={`rounded-lg px-2 py-1 text-[10px] font-black transition ${
                        dexFilter === f.id
                          ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                          : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setDexShowShinySprite((v) => !v)}
                  className="inline-flex items-center gap-0.5 rounded-lg bg-rose-500/18 px-2 py-1 text-[10px] font-black text-rose-700 dark:text-rose-200"
                >
                  <ShinyIcon className="h-3 w-3" />
                  {dexShowShinySprite ? '预览闪光' : '预览普色'}
                </button>
              </div>

              {filteredExotics.length === 0 ? (
                <WfEmptyState size="sm">当前筛选下已全部集齐！</WfEmptyState>
              ) : (
                <div className="grid grid-cols-1 gap-1.5">
                  {filteredExotics.map((sig) => {
                    const hasNorm = collectedNormalSet.has(sig.id);
                    const hasShiny = collectedShinySet.has(sig.id);
                    const allMoves = [sig.signatureMoveId, ...(sig.extraMoveIds ?? [])].slice(0, 4);
                    return (
                      <div
                        key={sig.id}
                        className={`flex flex-col gap-1 rounded-lg border p-2 text-[10px] ${
                          hasNorm && hasShiny
                            ? 'border-amber-400/75 bg-amber-500/10'
                            : hasNorm || hasShiny
                              ? 'border-teal-400/50 bg-[var(--wf-bg-card)]'
                              : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] opacity-85'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <PokemonSprite
                            speciesId={sig.speciesId}
                            shiny={dexShowShinySprite || (!hasNorm && hasShiny)}
                            variant="gen5"
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate font-black text-[var(--wf-ink)]">{sig.nameZh}</span>
                              <div className="flex shrink-0 items-center gap-1">
                                <span
                                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-black ${
                                    hasNorm
                                      ? 'bg-teal-500/20 text-teal-700 dark:text-teal-300'
                                      : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                                  }`}
                                  title={hasNorm ? '普色已收录' : '普色未收录'}
                                >
                                  <PokeballStatusIcon alive={hasNorm} className="h-2.5 w-2.5" />
                                  <span>{hasNorm ? '✓' : '·'}</span>
                                </span>
                                <span
                                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-black ${
                                    hasShiny
                                      ? 'bg-amber-500/25 text-amber-800 dark:text-amber-300'
                                      : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                                  }`}
                                >
                                  <ShinyIcon className="h-2.5 w-2.5" />
                                  <span>{hasShiny ? '✓' : '·'}</span>
                                </span>
                              </div>
                            </div>
                            <div className="truncate text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                              特性「{sig.abilityZh}」· {sig.taglineZh}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1 text-[9px] font-bold text-[#6d28d9] dark:text-[#c4b5fd]">
                          {allMoves.map((mvId) => (
                            <span key={mvId} className="rounded bg-[#8b5cf6]/12 px-1.5 py-0.5">
                              {getMoveZh(mvId, mvId)}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </WfModal>
        );
      })()}

      {loadError && (
        <NoticeBar tone="error" variant="inline">
          <div className="flex items-center justify-between gap-2">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="shrink-0 font-black underline"
            >
              重试
            </button>
          </div>
        </NoticeBar>
      )}

      {notice && (
        <NoticeBar tone={notice.tone} variant="inline">
          {notice.text}
        </NoticeBar>
      )}

      {/* Dynamic Rolling Unique Offer Cards (mutually exclusive: loading -> error-without-data -> empty -> list) */}
      {loading && offers.length === 0 ? (
        <WfEmptyState size="sm">正在扫描异域波形…</WfEmptyState>
      ) : loadError && offers.length === 0 ? null : offers.length === 0 ? (
        <WfEmptyState size="sm">暂无活跃独特信号</WfEmptyState>
      ) : (
        <div className="flex flex-col gap-1.5">
          {offers.map((offer) => {
            const styleMeta = UNIQUE_RARITY_STYLE_MAP[offer.rarity];
            const displayName = offer.titleZh || getSpeciesZh(offer.speciesId, offer.name);
            const alreadyPaid = Boolean(offer.paid);
            const canAfford = alreadyPaid || profile.money >= offer.lockCost;
            const atLimit = !offer.locked && lockedCount >= maxLocked;
            const tplId =
              offer.rarity === 'EXOTIC'
                ? offer.exoticTemplateId ??
                  UNIQUE_LAB_SIGNALS_CATALOG.find((s) => offer.id.startsWith(s.id))?.id
                : undefined;
            const isColorCollected = tplId
              ? offer.isShiny
                ? collectedShinySet.has(tplId)
                : collectedNormalSet.has(tplId)
              : false;
            return (
              <div
                key={offer.id}
                className={`wf-card flex flex-col gap-1.5 p-2 ${
                  offer.locked
                    ? '!border-[color:var(--skin-accent)] ring-1 ring-[color:var(--skin-accent)]/35'
                    : offer.isShiny
                      ? '!border-amber-400 ring-1 ring-amber-400/45'
                      : styleMeta.borderClass
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <PokemonSprite
                      speciesId={offer.speciesId}
                      dexNum={offer.dexNum}
                      shiny={Boolean(offer.isShiny)}
                      variant="gen5"
                      className="h-9 w-9 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        {offer.isShiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                        <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                          {displayName}
                        </span>
                        <UniqueBadge rarity={offer.rarity} iconOnly />
                        {tplId && (
                          <span
                            className={`rounded px-1 py-0.5 text-[8.5px] font-black ${
                              isColorCollected
                                ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            }`}
                          >
                            {isColorCollected ? '✓' : 'NEW'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        <span>{getNatureZh(offer.nature)}</span>
                        <span>·</span>
                        <span>{offer.rarity === 'EXOTIC' ? '4V' : '3V'}</span>
                        {!offer.locked && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="h-2.5 w-2.5 shrink-0" aria-label="剩余" />
                              <span>{offer.runsRemaining}局</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || loading || (!offer.locked && (atLimit || !canAfford))}
                    onClick={() => {
                      const needConfirm = !offer.locked && !alreadyPaid && offer.lockCost >= 2000;
                      const key = `lock:${offer.id}`;
                      if (needConfirm && confirmKey !== key) {
                        setConfirmKey(key);
                        return;
                      }
                      setConfirmKey(null);
                      void handleToggleLock(offer);
                    }}
                    className={`wf-btn h-7 shrink-0 gap-1 !rounded-lg px-2 text-[10px] ${
                      offer.locked
                        ? 'wf-btn-cyan'
                        : confirmKey === `lock:${offer.id}`
                          ? 'wf-btn-danger'
                          : !atLimit && canAfford
                            ? alreadyPaid
                              ? 'wf-btn-emerald'
                              : 'wf-btn-gold'
                            : 'wf-btn-slate'
                    }`}
                  >
                    {offer.locked ? (
                      <>
                        <Unlock className="h-3 w-3" />
                        追踪中
                      </>
                    ) : atLimit ? (
                      <>
                        <Lock className="h-3 w-3" />
                        槽位已满
                      </>
                    ) : alreadyPaid ? (
                      <>
                        <Lock className="h-3 w-3" />
                        免费重锁
                      </>
                    ) : confirmKey === `lock:${offer.id}` ? (
                      <>
                        <Lock className="h-3 w-3" />
                        确认 ₽{offer.lockCost.toLocaleString()}
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3" />
                        ₽{offer.lockCost.toLocaleString()} 锁定
                      </>
                    )}
                  </button>
                </div>

                {/* Exotic Trait & Cross-Species Moves Pills */}
                <div className="flex flex-wrap items-center gap-1 border-t border-[var(--wf-border-card)] pt-1.5 text-[9.5px] font-black">
                  {offer.exoticAbility && (
                    <span className="rounded bg-[#0ea5e9]/15 px-1.5 py-0.5 text-[#0369a1] dark:text-[#7dd3fc]">
                      特性·{getAbilityZh(offer.exoticAbility, offer.exoticAbility)}
                    </span>
                  )}
                  {offer.exoticMoveIds.map((mvId) => (
                    <span
                      key={mvId}
                      className="rounded bg-[#8b5cf6]/15 px-1.5 py-0.5 text-[#6d28d9] dark:text-[#c4b5fd]"
                    >
                      {getMoveZh(mvId, mvId)}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[10px] font-bold leading-snug text-[var(--wf-ink-muted)]">
        锁定后下局必遇，未捕获不消耗
      </p>
    </div>
  );
}
