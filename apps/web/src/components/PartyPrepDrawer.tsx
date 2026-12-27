import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getAbilityZh,
  getMoveZh,
  getNatureZh,
  getSpeciesZh,
  getTypeZh,
} from '@rogue/assets/client';
import {
  canSpeciesLearnMove,
  getDexSpeciesById,
  getEffectiveSpeciesAbilities,
  getEffectiveSpeciesBaseStats,
  getEffectiveSpeciesBst,
  getItemEvolutionsForMon,
  getMonPendingEvoIds,
  getMonRelearnableMoves,
  getMoveLearnPreview,
  getPatchModeMove,
} from '@rogue/battle-adapter/battle';
import {
  DUAL_EVO_TO_HELD_ITEM_ID,
  evaluateCardLeaderboardContract,
  GMAX_CAPABLE_SPECIES,
  getEvoItemMeta,
  getGimmickConsumableMeta,
  getHeldItemMeta,
  getHeldItemZh,
  getMaxPartySize,
  getProgressSyncTargetLevel,
  getRareCandyAllowance,
  getTmOrTrMeta,
} from '@rogue/core';
import type { BagHealItemId, PlayerProfile, RunState, StatBlock } from '@rogue/shared';
import {
  ArrowLeftRight,
  ArrowUp,
  Bell,
  BellOff,
  ChevronDown,
  Crosshair,
  Droplets,
  Infinity as InfinityIcon,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { FlatCrownIcon, GimmickIcon, ItemUsageIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { ReleaseButton } from './ReleaseButton';
import { isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter/dex';
import { SafariCapacityWarning } from './SafariDeparture';
import { returnsToSafari } from '../utils/safariDeparture';
import { ReleaseMember } from './ReleaseMembers';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { ExoticTraitTag, UniqueBadge } from './UniqueBadge';
import { SkyCategoryBadge, TypeBadge } from './TypeBadge';
import { NoticeBar, WfEmptyState, WfModal, WfSearchInput, WfSegment } from './WfUi';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';
import { actionUi, progressUi } from '../data/uiStrings';
import { checkPartyRelease } from '../utils/releaseResult';
import { STAT_IV_ROWS } from '../utils/pokemonStats';
import { getPartyReadyEvoEntries } from '../utils/partyEvolution';
import { trialEvolutionWarning } from '../utils/trialEvolution';

export type PrepTab = 'moves' | 'items' | 'heals' | 'stats';

const STATUS_PILL: Record<string, { label: string; cls: string }> = {
  brn: { label: '灼伤', cls: 'bg-rose-500 text-white' },
  par: { label: '麻痹', cls: 'bg-amber-500 text-white' },
  psn: { label: '中毒', cls: 'bg-purple-600 text-white' },
  tox: { label: '剧毒', cls: 'bg-purple-700 text-white' },
  slp: { label: '睡眠', cls: 'bg-slate-500 text-white' },
  frz: { label: '冰冻', cls: 'bg-sky-500 text-white' },
};

const RECOVERY_HEAL_META: Array<{ id: BagHealItemId; label: string }> = [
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
];

const CULTIVATION_ITEM_META: Array<{ id: BagHealItemId; label: string }> = [
  { id: 'rare-candy', label: '神奇糖果 +1级' },
  { id: 'ability-capsule', label: '特性胶囊' },
  { id: 'ability-patch', label: '特性膏药' },
];

const BATTLE_X_META: Array<{ id: BagHealItemId; label: string }> = [
  { id: 'x-attack', label: '力量强化' },
  { id: 'x-defense', label: '防御强化' },
  { id: 'x-sp-atk', label: '特攻强化' },
  { id: 'x-speed', label: '速度强化' },
  { id: 'dire-hit', label: '要害攻击' },
];

const NATURE_MODS: Record<string, { plus?: keyof StatBlock; minus?: keyof StatBlock }> = {
  Lonely: { plus: 'atk', minus: 'def' },
  Brave: { plus: 'atk', minus: 'spe' },
  Adamant: { plus: 'atk', minus: 'spa' },
  Naughty: { plus: 'atk', minus: 'spd' },
  Bold: { plus: 'def', minus: 'atk' },
  Relaxed: { plus: 'def', minus: 'spe' },
  Impish: { plus: 'def', minus: 'spa' },
  Lax: { plus: 'def', minus: 'spd' },
  Timid: { plus: 'spe', minus: 'atk' },
  Hasty: { plus: 'spe', minus: 'def' },
  Jolly: { plus: 'spe', minus: 'spa' },
  Naive: { plus: 'spe', minus: 'spd' },
  Modest: { plus: 'spa', minus: 'atk' },
  Mild: { plus: 'spa', minus: 'def' },
  Quiet: { plus: 'spa', minus: 'spe' },
  Rash: { plus: 'spa', minus: 'spd' },
  Calm: { plus: 'spd', minus: 'atk' },
  Gentle: { plus: 'spd', minus: 'def' },
  Sassy: { plus: 'spd', minus: 'spe' },
  Careful: { plus: 'spd', minus: 'spa' },
};

function computeStatValue(
  key: keyof StatBlock,
  base: number,
  iv: number,
  ev: number,
  level: number,
  nature: string
): number {
  if (key === 'hp') {
    if (base === 1) return 1;
    return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + level + 10;
  }
  const core = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5;
  const mod = NATURE_MODS[nature];
  if (mod?.plus === key) return Math.floor(core * 1.1);
  if (mod?.minus === key) return Math.floor(core * 0.9);
  return core;
}

interface PartyPrepDrawerProps {
  profileId: string;
  profile?: PlayerProfile;
  run: RunState;
  initialMonUid?: string;
  initialTab?: PrepTab;
  syncMode?: 'boss' | 'progress';
  bossNodeId?: string;
  onRunUpdated: (run: RunState, profile?: PlayerProfile) => void;
  onUseFlask?: () => Promise<{ ok: boolean; error?: string } | void> | void;
  flaskBusy?: boolean;
  onResumeContest?: () => void;
  onClose: () => void;
}

export function PartyPrepDrawer({
  profileId,
  profile,
  run,
  initialMonUid,
  initialTab = 'moves',
  syncMode = 'progress',
  bossNodeId,
  onRunUpdated,
  onUseFlask,
  flaskBusy = false,
  onResumeContest,
  onClose,
}: PartyPrepDrawerProps) {
  const [selectedUid, setSelectedUid] = useState<string>(
    initialMonUid && run.party.some((m) => m.uid === initialMonUid)
      ? initialMonUid
      : (run.party[0]?.uid ?? '')
  );
  const [subTab, setSubTab] = useState<PrepTab>(initialTab);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);
  const [selectedLearnKey, setSelectedLearnKey] = useState<string | null>(null);
  const [sessionNewMovesByUid, setSessionNewMovesByUid] = useState<Record<string, string[]>>({});
  const ackPendingRef = useRef<Set<string>>(new Set());
  const onRunUpdatedRef = useRef(onRunUpdated);
  onRunUpdatedRef.current = onRunUpdated;
  const [moveQuery, setMoveQuery] = useState('');
  const [moveFilter, setMoveFilter] = useState<'all' | 'relearn' | 'tm' | 'tr'>('all');
  const [itemQuery, setItemQuery] = useState('');
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);
  const [organizingMoves, setOrganizingMoves] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{
    tone: 'ok' | 'err';
    text: string;
    evoCta?: boolean;
    movesMonUid?: string;
  } | null>(null);

  useEffect(() => {
    if (initialMonUid && run.party.some((m) => m.uid === initialMonUid)) {
      setSelectedUid(initialMonUid);
    }
  }, [initialMonUid]);

  useEffect(() => {
    setSubTab(initialTab);
    setOrganizingMoves(false);
    setConfirmDeleteIdx(null);
  }, [initialTab]);

  useEffect(() => {
    setOrganizingMoves(false);
    setConfirmDeleteIdx(null);
  }, [selectedUid]);

  const selectedIdx = Math.max(
    0,
    run.party.findIndex((m) => m.uid === selectedUid)
  );
  const selectedMon = run.party[selectedIdx] ?? run.party[0];
  const dex = selectedMon ? getDexSpeciesById(selectedMon.speciesId) : null;
  const isDoubles = run.battleFormat === 'DOUBLES';
  const everstoneCurse = Boolean(run.activeCurses?.includes('curse_everstone'));
  const syncTargetLevel = syncMode === 'boss' ? run.levelCap : getProgressSyncTargetLevel(run);
  const laggingPartyCount = run.party.filter((m) => m.currentHp > 0 && m.level < syncTargetLevel).length;
  const faintedLaggingCount = run.party.filter((m) => m.currentHp <= 0 && m.level < syncTargetLevel).length;
  const selectedCanSync = Boolean(selectedMon && selectedMon.currentHp > 0 && selectedMon.level < syncTargetLevel);
  const selectedFaintedLagging = Boolean(selectedMon && selectedMon.currentHp <= 0 && selectedMon.level < syncTargetLevel);
  const canRelease = Boolean(
    selectedMon && selectedMon.uid === selectedUid && !onResumeContest &&
      run.party.length > 1 &&
      run.party.some((m) => m.uid !== selectedMon.uid && m.currentHp > 0)
  );

  const handleReleaseMon = async () => {
    if (busy || !selectedMon || !canRelease) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/runs/${profileId}/release-mon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: selectedMon.uid }),
      }, checkPartyRelease(run, selectedMon));
      const data = (await res.json().catch(() => ({}))) as {
        run?: RunState;
        profile?: PlayerProfile;
        returnedItem?: string | null;
        error?: string;
      };
      if (!res.ok || !data.run) {
        flash('err', data.error || '请重新读取进度，核对队伍。');
        return;
      }
      const releasedName = getSpeciesZh(selectedMon.speciesId, selectedMon.name);
      const next = data.run.party[0];
      onRunUpdated(data.run, data.profile);
      setSelectedUid(next.uid);
      const itemText = data.returnedItem ? '，' + getHeldItemZh(data.returnedItem) + '已退回背包' : '';
      const sent = run.initialStarterUid === selectedMon.uid && !run.randomStarterArchivedToSafari &&
        data.run.randomStarterArchivedToSafari;
      setMsg({ tone: 'ok', text: '已放生原第 ' + (selectedIdx + 1) + ' 位 ' + releasedName + itemText +
        '。现查看第 1 位 ' + getSpeciesZh(next.speciesId, next.name) + '。' +
        (sent ? '临时搭档已送回，请在原野名录核对。' : '') });
    } catch {
      flash('err', '结果待核对，请重新读取进度，查看队伍和背包。');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncLevel = async (monUid?: string) => {
    if (busy || onResumeContest) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/runs/${profileId}/sync-level`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: syncMode,
          ...(syncMode === 'boss' && bossNodeId ? { nodeId: bossNodeId } : {}),
          ...(monUid ? { monUid } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        run?: RunState;
        targetLevel?: number;
        syncedCount?: number;
        skippedFaintedCount?: number;
        unlockedEvoCount?: number;
        newPendingMoveCount?: number;
        error?: string;
      };
      if (!res.ok || !data.run) {
        flash('err', data.error || '等级同步失败');
        return;
      }
      battleAudio.playHeal();
      onRunUpdated(data.run);
      const extras: string[] = [];
      if ((data.unlockedEvoCount ?? 0) > 0) extras.push(`${data.unlockedEvoCount} 只可进化`);
      if ((data.newPendingMoveCount ?? 0) > 0) extras.push(`${data.newPendingMoveCount} 个新招`);
      if ((data.skippedFaintedCount ?? 0) > 0) extras.push(`另有 ${data.skippedFaintedCount} 只濒死复活后可同步`);
      const monWithMove =
        (data.newPendingMoveCount ?? 0) > 0
          ? data.run.party.find((m) => (m.pendingLearnMoves?.length ?? 0) > 0)?.uid
          : undefined;
      setMsg({
        tone: 'ok',
        text: `已同步至 Lv.${data.targetLevel ?? syncTargetLevel}${extras.length > 0 ? ` · ${extras.join(' · ')}` : ''}`,
        evoCta: (data.unlockedEvoCount ?? 0) > 0,
        movesMonUid: monWithMove,
      });
    } catch {
      flash('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSuppressEvo = async () => {
    if (busy || !selectedMon) return;
    setBusy(true);
    try {
      const nextSuppressed = !selectedMon.suppressEvoPrompt;
      const res = await apiFetch(`/api/runs/${profileId}/toggle-evo-prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: selectedMon.uid, suppressed: nextSuppressed }),
      });
      const data = (await res.json().catch(() => ({}))) as { run?: RunState; error?: string };
      if (!res.ok || !data.run) {
        flash('err', data.error || '切换提醒状态失败');
        return;
      }
      onRunUpdated(data.run);
      flash('ok', nextSuppressed ? '已隐藏该宝可梦进化红点提示' : '已恢复进化红点提示');
    } catch {
      flash('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (selectedMon && selectedSlotIdx >= selectedMon.moves.length) {
      setSelectedSlotIdx(Math.max(0, selectedMon.moves.length - 1));
    }
  }, [selectedMon?.uid, selectedMon?.moves.length, selectedSlotIdx]);

  const selectedPendingKey = selectedMon?.pendingLearnMoves?.join(',') ?? '';

  useEffect(() => {
    if (subTab !== 'moves' || !selectedMon || onResumeContest || !selectedPendingKey || busy) return;
    const monUid = selectedMon.uid;
    const pendingList = selectedMon.pendingLearnMoves ?? [];
    if (pendingList.length === 0) return;

    const isPatch = Boolean(run.patchMode);
    const relearnableIds = new Set(getMonRelearnableMoves(selectedMon, isPatch).map((m) => m.id));
    const curMoveIds = new Set(selectedMon.moves.map((m) => m.id));
    // Only auto-ack pending badge when every pending move is already freely relearnable or already known
    const allSafelyRelearnable = pendingList.every((mvId) => relearnableIds.has(mvId) || curMoveIds.has(mvId));
    if (!allSafelyRelearnable) return;

    setSessionNewMovesByUid((prev) => {
      const existing = prev[monUid] ?? [];
      const merged = Array.from(new Set([...pendingList, ...existing]));
      if (merged.length === existing.length) return prev;
      return { ...prev, [monUid]: merged };
    });

    const ackKey = `${monUid}:${selectedPendingKey}`;
    if (ackPendingRef.current.has(ackKey)) return;
    ackPendingRef.current.add(ackKey);

    let cancelled = false;
    void apiFetch(`/api/runs/${profileId}/learn-move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monUid, moveId: '', replaceSlotIndex: 'skip_all' }),
    })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json().catch(() => ({}))) as { run?: RunState };
        if (data.run && !cancelled) onRunUpdatedRef.current(data.run);
      })
      .catch(() => {
        ackPendingRef.current.delete(ackKey);
      });

    return () => {
      cancelled = true;
    };
  }, [subTab, selectedMon?.uid, selectedPendingKey, profileId, onResumeContest, busy, run.patchMode]);

  useEffect(() => {
    setSelectedLearnKey(null);
  }, [selectedMon?.uid, moveFilter]);

  const flash = (tone: 'ok' | 'err', text: string) => {
    setMsg({ tone, text });
    window.setTimeout(() => {
      setMsg((cur) => (cur?.text === text ? null : cur));
    }, 2400);
  };

  // Unified learnable move list (New Level-Up + Free Relearn + Permanent TMs + Consumable TRs)
  const unifiedMoves = useMemo(() => {
    if (!selectedMon) return [];
    const curIds = new Set(selectedMon.moves.map((m) => m.id));
    const list: Array<{
      key: string;
      moveId: string;
      nameZh: string;
      type: string;
      category: 'Physical' | 'Special' | 'Status';
      power: number;
      accuracy: number | true;
      pp: number;
      priority: number;
      kind: 'relearn' | 'tm' | 'tr';
      qty: number;
      compatible: boolean;
      level?: number;
      shortDesc?: string;
      isUniqueMove?: boolean;
      isPending?: boolean;
      isNewHighlight?: boolean;
      relearnable?: boolean;
    }> = [];

    const pendingList = selectedMon.pendingLearnMoves ?? [];
    const pendingIds = new Set(pendingList);
    const sessionNewIds = new Set(sessionNewMovesByUid[selectedMon.uid] ?? []);
    const uniqueExoticSet = new Set(selectedMon.uniqueMeta?.exoticMoveIds ?? []);
    const emittedRelearnIds = new Set<string>();

    const isPatch = Boolean(run.patchMode);
    for (const rm of getMonRelearnableMoves(selectedMon, isPatch)) {
      if (curIds.has(rm.id)) continue;
      emittedRelearnIds.add(rm.id);
      const preview = getMoveLearnPreview(rm.id);
      const pm = isPatch ? getPatchModeMove(rm.id, true) : undefined;
      const isUniqueMove = uniqueExoticSet.has(rm.id);
      list.push({
        key: `relearn-${rm.id}`,
        moveId: rm.id,
        nameZh: getMoveZh(rm.id, rm.name),
        type: pm?.t ?? rm.type,
        category: pm?.cat ?? rm.category,
        power: pm?.bp ?? rm.basePower,
        accuracy: pm?.acc ?? preview?.accuracy ?? rm.accuracy,
        pp: pm?.pp ?? rm.maxPp,
        priority: pm?.prio ?? preview?.priority ?? 0,
        kind: 'relearn',
        qty: 1,
        compatible: true,
        isUniqueMove,
        isPending: pendingIds.has(rm.id),
        isNewHighlight: pendingIds.has(rm.id) || sessionNewIds.has(rm.id),
        relearnable: true,
        shortDesc: isUniqueMove
          ? `独特绝招 · ${preview?.shortDesc || ''}`
          : preview?.shortDesc,
      });
    }

    // Any newly unlocked pending move not yet in relearn list (e.g. evo-exclusive move)
    for (const mvId of pendingList) {
      if (curIds.has(mvId) || emittedRelearnIds.has(mvId)) continue;
      const preview = getMoveLearnPreview(mvId);
      const pm = isPatch ? getPatchModeMove(mvId, true) : undefined;
      list.push({
        key: `relearn-${mvId}`,
        moveId: mvId,
        nameZh: getMoveZh(mvId, preview?.name ?? mvId),
        type: pm?.t ?? preview?.type ?? 'Normal',
        category: pm?.cat ?? preview?.category ?? 'Status',
        power: pm?.bp ?? preview?.basePower ?? 0,
        accuracy: pm?.acc ?? preview?.accuracy ?? 100,
        pp: pm?.pp ?? preview?.maxPp ?? 15,
        priority: pm?.prio ?? preview?.priority ?? 0,
        kind: 'relearn',
        qty: 1,
        compatible: true,
        isPending: true,
        isNewHighlight: true,
        relearnable: false,
        shortDesc: preview?.shortDesc,
      });
    }

    for (const [moveId, count] of Object.entries(run.bag.tms ?? {})) {
      if (count <= 0 || curIds.has(moveId)) continue;
      const meta = getTmOrTrMeta(moveId);
      if (!meta) continue;
      const preview = getMoveLearnPreview(moveId);
      const pm = isPatch ? getPatchModeMove(moveId, true) : undefined;
      list.push({
        key: `tm-${moveId}`,
        moveId,
        nameZh: meta.nameZh,
        type: pm?.t ?? preview?.type ?? meta.type,
        category: pm?.cat ?? preview?.category ?? (meta.power > 0 ? 'Physical' : 'Status'),
        power: pm?.bp ?? preview?.basePower ?? meta.power,
        accuracy: pm?.acc ?? preview?.accuracy ?? 100,
        pp: pm?.pp ?? preview?.maxPp ?? 15,
        priority: pm?.prio ?? preview?.priority ?? 0,
        kind: 'tm',
        qty: count,
        compatible: canSpeciesLearnMove(selectedMon.speciesId, moveId, isPatch),
        shortDesc: preview?.shortDesc || meta.descZh,
      });
    }

    for (const [moveId, count] of Object.entries(run.bag.trs ?? {})) {
      if (count <= 0 || curIds.has(moveId)) continue;
      const meta = getTmOrTrMeta(moveId);
      if (!meta) continue;
      const preview = getMoveLearnPreview(moveId);
      const pm = isPatch ? getPatchModeMove(moveId, true) : undefined;
      list.push({
        key: `tr-${moveId}`,
        moveId,
        nameZh: meta.nameZh,
        type: pm?.t ?? preview?.type ?? meta.type,
        category: pm?.cat ?? preview?.category ?? (meta.power > 0 ? 'Physical' : 'Status'),
        power: pm?.bp ?? preview?.basePower ?? meta.power,
        accuracy: pm?.acc ?? preview?.accuracy ?? 100,
        pp: pm?.pp ?? preview?.maxPp ?? 15,
        priority: pm?.prio ?? preview?.priority ?? 0,
        kind: 'tr',
        qty: count,
        compatible: canSpeciesLearnMove(selectedMon.speciesId, moveId, isPatch),
        shortDesc: preview?.shortDesc || meta.descZh,
      });
    }

    const kw = moveQuery.trim().toLowerCase();
    return list
      .filter((m) => {
        if (moveFilter !== 'all' && m.kind !== moveFilter) return false;
        if (!kw) return true;
        return (
          m.nameZh.toLowerCase().includes(kw) ||
          m.moveId.includes(kw) ||
          getTypeZh(m.type).includes(kw)
        );
      })
      .sort(
        (a, b) =>
          Number(b.compatible) - Number(a.compatible) ||
          Number(Boolean(b.isNewHighlight)) - Number(Boolean(a.isNewHighlight)) ||
          Number(Boolean(b.isUniqueMove)) - Number(Boolean(a.isUniqueMove)) ||
          (a.kind === 'relearn' ? 0 : a.kind === 'tm' ? 1 : 2) -
            (b.kind === 'relearn' ? 0 : b.kind === 'tm' ? 1 : 2) ||
          b.power - a.power
      );
  }, [selectedMon, sessionNewMovesByUid, run.bag.tms, run.bag.trs, run.patchMode, moveQuery, moveFilter]);

  // Bag held items + teammates' held items for 1-tap transfer/swap
  const heldBagEntries = useMemo(() => {
    const kw = itemQuery.trim().toLowerCase();
    return Object.entries(run.bag.heldItems ?? {})
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const meta = getHeldItemMeta(id);
        return {
          id,
          qty,
          nameZh: meta?.nameZh ?? getHeldItemZh(id),
          descZh: meta?.descZh ?? '',
          usageMode: meta?.usageMode,
        };
      })
      .filter((it) => !kw || it.nameZh.toLowerCase().includes(kw) || it.id.includes(kw));
  }, [run.bag.heldItems, itemQuery]);

  const teammateItems = useMemo(() => {
    if (!selectedMon) return [];
    const kw = itemQuery.trim().toLowerCase();
    return run.party
      .filter((m) => m.uid !== selectedMon.uid && Boolean(m.item))
      .map((m) => {
        const meta = getHeldItemMeta(m.item);
        return {
          fromMon: m,
          itemId: meta?.id ?? m.item,
          nameZh: meta?.nameZh ?? getHeldItemZh(m.item),
          descZh: meta?.descZh ?? '',
          ownerNameZh: getSpeciesZh(m.speciesId, m.name),
        };
      })
      .filter(
        (it) =>
          !kw ||
          it.nameZh.toLowerCase().includes(kw) ||
          it.ownerNameZh.toLowerCase().includes(kw) ||
          it.itemId.includes(kw)
      );
  }, [run.party, selectedMon, itemQuery]);

  // Level-up & Item Evolutions for selectedMon
  const levelEvoTargets = useMemo(() => {
    if (!selectedMon || everstoneCurse || selectedMon.currentHp <= 0) return [];
    return getMonPendingEvoIds(selectedMon, Boolean(run.patchMode));
  }, [selectedMon, everstoneCurse, run.patchMode]);

  const evoItemOptions = useMemo(() => {
    if (!selectedMon || everstoneCurse || selectedMon.currentHp <= 0) return [];
    const pairs = getItemEvolutionsForMon(selectedMon.speciesId, Boolean(run.patchMode), selectedMon.uniqueMeta);
    const bagEvos = run.bag.evoItems ?? {};
    const bagHeld = run.bag.heldItems ?? {};
    const hasWildcard = (bagEvos['evo-stone'] ?? 0) > 0;
    const equippedNorm = selectedMon.item
      ? selectedMon.item.toLowerCase().replace(/[^a-z0-9]/g, '')
      : '';
    return pairs.map((p) => {
      const dualHeld = DUAL_EVO_TO_HELD_ITEM_ID[p.itemId];
      const bagCount =
        (bagEvos[p.itemId] ?? 0) +
        (dualHeld ? bagHeld[dualHeld] ?? 0 : 0) +
        (dualHeld && equippedNorm === dualHeld ? 1 : 0);
      const count = bagCount > 0 ? bagCount : hasWildcard ? bagEvos['evo-stone'] ?? 0 : 0;
      const meta = getEvoItemMeta(p.itemId);
      const useWildcardFallback = bagCount <= 0 && hasWildcard;
      return {
        targetSpeciesId: p.targetSpeciesId,
        itemId: useWildcardFallback ? 'evo-stone' : p.itemId,
        itemNameZh: useWildcardFallback ? '通用进化石' : (meta?.nameZh ?? p.itemId),
        count,
        usable: count > 0,
      };
    });
  }, [selectedMon, everstoneCurse, run.bag.evoItems, run.bag.heldItems, run.patchMode]);

  const ownedEvoBagEntries = useMemo(
    () =>
      Object.entries(run.bag.evoItems ?? {})
        .filter(([id, q]) => q > 0 && !getGimmickConsumableMeta(id))
        .map(([id, qty]) => ({ id, qty, nameZh: getEvoItemMeta(id)?.nameZh ?? id })),
    [run.bag.evoItems]
  );

  const ownedGimmickConsumables = useMemo(
    () =>
      Object.entries(run.bag.evoItems ?? {})
        .filter(([, q]) => q > 0)
        .map(([id, qty]) => {
          const meta = getGimmickConsumableMeta(id);
          return meta ? { ...meta, qty } : null;
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [run.bag.evoItems]
  );

  const ownedXEntries = useMemo(
    () =>
      BATTLE_X_META.filter((x) => (run.bag.heals[x.id] ?? 0) > 0).map((x) => ({
        ...x,
        qty: run.bag.heals[x.id] ?? 0,
      })),
    [run.bag.heals]
  );

  if (!selectedMon) return null;

  const heldBagTotal = Object.values(run.bag.heldItems ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0);
  const pendingMoveCount = selectedMon.pendingLearnMoves?.length ?? 0;
  const hasReadyEvo = levelEvoTargets.length > 0 || evoItemOptions.some((o) => o.usable);

  const postRunAction = async (
    path: string,
    body: Record<string, unknown>,
    okText: string | ((data: { run?: RunState; clonedShedinja?: boolean; syncedToHub?: boolean }) => string)
  ) => {
    if (busy || (onResumeContest && path !== 'reorder-party')) return false;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/runs/${profileId}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        run?: RunState;
        profile?: PlayerProfile;
        clonedShedinja?: boolean;
        syncedToHub?: boolean;
        error?: string;
      };
      if (!res.ok || !data.run) {
        flash('err', data.error || '操作失败');
        return false;
      }
      onRunUpdated(data.run, data.profile);
      const finalOk = typeof okText === 'function' ? okText(data) : okText;
      if (finalOk) flash('ok', finalOk);
      return true;
    } catch {
      flash('err', path === 'evolve' ? actionUi.evolutionPending : '网络异常，请稍后重试');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleReorderParty = async (fromIndex: number, toIndex: number, okText: string) => {
    const ok = await postRunAction('reorder-party', { fromIndex, toIndex }, okText);
    if (ok) battleAudio.playHeal();
  };

  const handleTeachMove = async (mv: (typeof unifiedMoves)[number]) => {
    const replaceIdx = selectedMon.moves.length < 4 ? selectedMon.moves.length : selectedSlotIdx;
    if (mv.isPending && !mv.relearnable) {
      const ok = await postRunAction(
        'learn-move',
        { monUid: selectedMon.uid, moveId: mv.moveId, replaceSlotIndex: replaceIdx },
        `已学会「${mv.nameZh}」`
      );
      if (ok) {
        setSelectedLearnKey(null);
        battleAudio.playHeal();
      }
      return;
    }
    if (mv.kind === 'relearn') {
      const ok = await postRunAction(
        'relearn-move',
        { monUid: selectedMon.uid, moveId: mv.moveId, replaceSlotIndex: replaceIdx },
        mv.isNewHighlight ? `已学会「${mv.nameZh}」` : `已回忆「${mv.nameZh}」`
      );
      if (ok) {
        setSelectedLearnKey(null);
        battleAudio.playHeal();
      }
    } else {
      const ok = await postRunAction(
        'use-tm',
        {
          monUid: selectedMon.uid,
          moveId: mv.moveId,
          replaceSlotIndex: replaceIdx,
          isTr: mv.kind === 'tr',
        },
        `已学会「${mv.nameZh}」`
      );
      if (ok) {
        setSelectedLearnKey(null);
        battleAudio.playHeal();
      }
    }
  };

  const handleMoveReorder = async (fromIndex: number, toIndex: number) => {
    const ok = await postRunAction('reorder-moves', { monUid: selectedMon.uid, fromIndex, toIndex }, '');
    if (ok) battleAudio.playHeal();
  };

  const handleMoveDelete = async (slotIndex: number) => {
    setConfirmDeleteIdx(null);
    const ok = await postRunAction(
      'delete-move',
      { monUid: selectedMon.uid, slotIndex },
      '已遗忘招式'
    );
    if (ok) battleAudio.playHeal();
  };

  const handleEquip = async (itemId: string, fromMonUid?: string) => {
    const ok = await postRunAction(
      'equip-item',
      { monUid: selectedMon.uid, itemId, fromMonUid },
      itemId
        ? `${fromMonUid ? '已转装' : '已装备'}「${getHeldItemZh(itemId)}」`
        : '已卸下携带物回背包'
    );
    if (ok) battleAudio.playHeal();
  };

  const handleUseHeal = async (itemId: BagHealItemId, label: string) => {
    const needsSlot = itemId === 'ether' || itemId === 'max-ether' || itemId === 'pp-up';
    const ok = await postRunAction(
      'use-heal',
      {
        monUid: selectedMon.uid,
        itemId,
        ...(needsSlot ? { moveSlotIndex: selectedSlotIdx } : {}),
      },
      `已使用 ${label}`
    );
    if (ok) battleAudio.playHeal();
  };

  const handleUseGimmickItem = async (itemKey: string, label: string) => {
    const ok = await postRunAction(
      'use-gimmick-item',
      { monUid: selectedMon.uid, itemKey },
      `已使用「${label}」`
    );
    if (ok) battleAudio.playHeal();
  };

  const handleEvolve = async (targetSpeciesId: string, evoItemId?: string) => {
    const ok = await postRunAction(
      'evolve',
      {
        monUid: selectedMon.uid,
        targetSpeciesId,
        ...(evoItemId ? { useEvoStone: true, evoItemId } : {}),
      },
      (data) =>
        `进化为 ${getSpeciesZh(targetSpeciesId, targetSpeciesId)}！${data.clonedShedinja ? ' 附赠脱壳忍者入队！' : ''}`
    );
    if (ok) battleAudio.playCaptureSuccess();
  };

  const flaskCharges = run.flaskCharges ?? 3;
  const flaskMax = run.flaskMaxCharges ?? 3;
  const partyNeedsHeal = run.party.some(
    (m) => m.currentHp > 0 && (m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp))
  );
  const enabledGimmicks = run.enabledGimmicks ?? [];
  const hasEnabledGimmicks = enabledGimmicks.length > 0;
  const hasDepletedGimmick = enabledGimmicks.some((g) => run.gimmickCharges?.[g] === false);
  const gimmickChargeQty = run.bag.heals['gimmick-charge'] ?? 0;
  const partyReadyEvoEntries = useMemo(() => getPartyReadyEvoEntries(run, false), [run]);
  const partyReadyEvoUids = useMemo(
    () => new Set(partyReadyEvoEntries.map((e) => e.mon.uid)),
    [partyReadyEvoEntries]
  );
  const ownedRecoveryHeals = RECOVERY_HEAL_META.filter((h) => (run.bag.heals[h.id] ?? 0) > 0);
  const ownedCultivationItems = CULTIVATION_ITEM_META.filter((h) => (run.bag.heals[h.id] ?? 0) > 0);
  const ppUpQty = run.bag.heals['pp-up'] ?? 0;
  const hasSlotTargetRecovery = ownedRecoveryHeals.some(
    (h) => h.id === 'ether' || h.id === 'max-ether'
  );
  const ownedCultivationTotal = ownedCultivationItems.length + ownedGimmickConsumables.length;
  const stMeta = selectedMon.currentHp > 0 && selectedMon.status ? STATUS_PILL[selectedMon.status] : undefined;
  const hasLockedUniqueAbility = Boolean(selectedMon.uniqueMeta?.exoticAbility);
  const isPatchRun = Boolean(run.patchMode);
  const evolutionWarning = (target: string, item?: string) => {
    if (onResumeContest) return null;
    const warning = trialEvolutionWarning(run, selectedMon, target, item);
    return warning && (
      <span className="basis-full text-[11px] font-black leading-normal">{warning}</span>
    );
  };
  const effectiveAbilities = getEffectiveSpeciesAbilities(selectedMon.speciesId, isPatchRun);
  const effectiveBaseStats = getEffectiveSpeciesBaseStats(selectedMon.speciesId, isPatchRun);
  const ability0 = effectiveAbilities['0'];
  const ability1 = effectiveAbilities['1'];
  const hiddenAbility = effectiveAbilities['H'];
  const hasAltRegular =
    !hasLockedUniqueAbility &&
    (!hiddenAbility || selectedMon.ability !== hiddenAbility) &&
    Boolean(ability0 && ability1 && ability0 !== ability1);
  const canPatch =
    !hasLockedUniqueAbility &&
    Boolean(hiddenAbility && (selectedMon.ability !== hiddenAbility || (ability0 && ability0 !== hiddenAbility)));
  const otherReadyEvoEntries = useMemo(
    () => partyReadyEvoEntries.filter((e) => e.mon.uid !== selectedMon.uid),
    [partyReadyEvoEntries, selectedMon.uid]
  );
  const showEvoJumpPill = !onResumeContest && otherReadyEvoEntries.length > 0;
  const showTeamToolbar =
    (laggingPartyCount > 0 && !onResumeContest) ||
    Boolean(run.healingFlaskEnabled && onUseFlask) ||
    hasEnabledGimmicks ||
    showEvoJumpPill;
  const totalXCount = ownedXEntries.reduce((sum, x) => sum + x.qty, 0);
  const otherEvoBagEntries = ownedEvoBagEntries.filter(
    (e) => !evoItemOptions.some((opt) => opt.itemId === e.id)
  );

  return (
    <WfModal
      variant="sheet"
      onClose={onClose}
      panelClassName="h-[92dvh] max-h-[94dvh] sm:h-[84dvh] sm:max-h-[86dvh] p-3 pb-[max(0.75rem,var(--sab))]"
    >
      {/* 1. Slim Horizontal Party Strip (Inner border-2 avoids overflow-x clipping!) */}
        <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto pb-2 pt-0.5">
          {run.party.map((m, idx) => {
            const active = m.uid === selectedMon.uid;
            const fainted = m.currentHp <= 0;
            const hpPct = Math.max(0, Math.min(100, (m.currentHp / Math.max(1, m.maxHp)) * 100));
            const hasMonTodo =
              partyReadyEvoUids.has(m.uid) ||
              (m.pendingLearnMoves?.length ?? 0) > 0 ||
              (!fainted && m.level < syncTargetLevel);
            return (
              <button
                key={m.uid}
                type="button"
                onClick={() => {
                  setSelectedUid(m.uid);
                  setConfirmDeleteIdx(null);
                  setMsg(null);
                }}
                className={`relative flex shrink-0 items-center gap-1.5 rounded-xl border-2 px-2 py-1 transition ${
                  active
                    ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)]'
                    : 'border-transparent bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                }`}
              >
                {hasMonTodo && (
                  <span
                    aria-label="有待整备项"
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-400 ring-1 ring-slate-900/20"
                  />
                )}
                <PokemonSprite
                  speciesId={m.speciesId}
                  dexNum={m.dexNum}
                  shiny={m.shiny}
                  costumeId={m.uniqueMeta?.exoticTemplateId}
                  variant="gen5"
                  className={`h-7 w-7 shrink-0 ${fainted ? 'grayscale opacity-60' : ''}`}
                />
                <div className="min-w-0 text-left">
                  <div className="flex items-center gap-0.5 text-[10.5px] font-black leading-tight">
                    {idx === 0 && (
                      <span
                        title="首发"
                        aria-label="首发"
                        className="wf-keep-white inline-flex items-center justify-center rounded bg-[color:var(--skin-accent)] p-0.5 text-white"
                      >
                        <FlatCrownIcon className="h-2.5 w-2.5" />
                      </span>
                    )}
                    {isDoubles && idx === 1 && (
                      <span
                        title="副手"
                        aria-label="副手"
                        className="wf-keep-white inline-flex items-center justify-center rounded bg-[#0284c7] p-0.5 text-white"
                      >
                        <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      </span>
                    )}
                    <span className="max-w-[56px] truncate">{getSpeciesZh(m.speciesId, m.name)}</span>
                    {m.uniqueMeta && <UniqueBadge rarity={m.uniqueMeta.rarity} iconOnly compact />}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1">
                    <div className="h-1 w-10 overflow-hidden rounded-full bg-black/15 dark:bg-white/15">
                      <div
                        className={`h-full ${
                          hpPct > 50 ? 'bg-emerald-500' : hpPct > 20 ? 'bg-amber-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                    {m.item && <ItemSprite itemKey={m.item} className="h-3 w-3 shrink-0" />}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* 1b. Unified Single-Row Team-Wide Action Strip (Zero height jump across tabs) */}
        {showTeamToolbar && (
          <div className="no-scrollbar mb-2 flex shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl bg-[var(--wf-bg-card)] px-2 py-1.5">
            {laggingPartyCount > 0 && !onResumeContest && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSyncLevel()}
                title={
                  faintedLaggingCount > 0
                    ? `同步全队存活队友至 Lv.${syncTargetLevel}（另有 ${faintedLaggingCount} 只濒死复活后可同步）`
                    : `一键同步至 Lv.${syncTargetLevel}`
                }
                className="wf-btn wf-btn-cyan h-7 shrink-0 gap-1 !rounded-lg px-2 text-[10.5px]"
              >
                <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                <span>
                  同步 Lv.{syncTargetLevel}
                  {laggingPartyCount > 1 ? ` · ${laggingPartyCount}只` : ''}
                </span>
              </button>
            )}

            {run.healingFlaskEnabled && onUseFlask && (
              <button
                type="button"
                disabled={busy || flaskBusy || !!onResumeContest || flaskCharges <= 0 || !partyNeedsHeal}
                onClick={async () => {
                  try {
                    const res = await onUseFlask();
                    if (res && !res.ok && res.error) {
                      flash('err', res.error);
                    }
                  } catch {
                    flash('err', '疗伤水壶使用失败');
                  }
                }}
                className={`wf-btn h-7 shrink-0 gap-1 !rounded-lg px-2 text-[10.5px] ${
                  flaskCharges > 0 && partyNeedsHeal && !onResumeContest
                    ? 'wf-btn-emerald'
                    : 'wf-btn-slate opacity-65'
                }`}
              >
                <Droplets className="h-3.5 w-3.5 shrink-0" />
                <span className="font-pixel-num">水壶 {flaskCharges}/{flaskMax}</span>
              </button>
            )}

            {showEvoJumpPill && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const nextEvoUid = otherReadyEvoEntries[0]?.mon.uid;
                  if (nextEvoUid) setSelectedUid(nextEvoUid);
                  setSubTab('stats');
                  setMsg(null);
                }}
                className="wf-btn wf-btn-gold h-7 shrink-0 gap-1 !rounded-lg px-2 text-[10.5px]"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>进化 {otherReadyEvoEntries.length}</span>
              </button>
            )}

            {hasEnabledGimmicks && (
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {enabledGimmicks.map((gId) => {
                  const isCharged = run.gimmickCharges?.[gId] !== false;
                  const nameZh =
                    gId === 'mega'
                      ? '超级进化'
                      : gId === 'zmove'
                        ? 'Z 招式'
                        : gId === 'dynamax'
                          ? '极巨化'
                          : '太晶化';
                  const glowCls =
                    gId === 'mega'
                      ? 'bg-pink-500/15 ring-1.5 ring-pink-500/80'
                      : gId === 'zmove'
                        ? 'bg-amber-500/15 ring-1.5 ring-amber-500/80'
                        : gId === 'dynamax'
                          ? 'bg-rose-500/15 ring-1.5 ring-rose-500/80'
                          : 'bg-sky-500/15 ring-1.5 ring-sky-500/80';
                  const hintText = isCharged
                    ? `${nameZh}：已充能就绪`
                    : `${nameZh}：本关能量已用，过关后自动回满或使用星愿充能核立即恢复`;
                  return (
                    <button
                      key={gId}
                      type="button"
                      title={hintText}
                      aria-label={hintText}
                      onClick={() => setMsg({ tone: isCharged ? 'ok' : 'err', text: hintText })}
                      className={`relative inline-flex h-7 w-7 items-center justify-center rounded-full transition active:scale-95 ${
                        isCharged
                          ? glowCls
                          : 'bg-[var(--wf-seg-bg)] opacity-45 grayscale ring-1 ring-slate-400/35'
                      }`}
                    >
                      <GimmickIcon kind={gId} className="h-3.5 w-3.5" />
                      {!isCharged && (
                        <span
                          aria-hidden="true"
                          className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[var(--wf-bg-card)] bg-rose-500"
                        />
                      )}
                    </button>
                  );
                })}
                {hasDepletedGimmick && gimmickChargeQty > 0 && !onResumeContest && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUseHeal('gimmick-charge', '星愿充能核')}
                    className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2 text-[10px]"
                  >
                    充能 ×{gimmickChargeQty}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {(() => {
          const contract = evaluateCardLeaderboardContract(run, {
            getEffectiveBst: (m) => {
              if (isPatchRun) {
                const bs = getEffectiveSpeciesBaseStats(m.speciesId, true);
                return bs.hp + bs.atk + bs.def + bs.spa + bs.spd + bs.spe;
              }
              return getEffectiveSpeciesBst(m.speciesId, m.item, m.ability);
            },
          });
          if (!contract.hasContract) return null;
          return (
            <div
              className={`mb-2 flex shrink-0 items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                contract.intact
                  ? 'bg-[#f59e0b]/12 text-[#b45309] dark:text-[#fbbf24]'
                  : 'bg-[#e11d48]/10 text-[#e11d48] dark:text-[#fda4af]'
              }`}
            >
              <span className="shrink-0 font-black">{contract.labelZh}</span>
              <span className="truncate text-right">{contract.statusZh}</span>
            </div>
          );
        })()}

        {/* 2. Selected Pokémon Header (Single-row right actions, zero second action strip) */}
        <div className="flex shrink-0 items-center justify-between gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => battleAudio.playCry(selectedMon.speciesId)}
              title="点击播放叫声"
              aria-label="播放叫声"
              className="shrink-0 rounded-lg transition active:scale-95"
            >
              <PokemonSprite
                speciesId={selectedMon.speciesId}
                dexNum={selectedMon.dexNum}
                shiny={selectedMon.shiny}
                costumeId={selectedMon.uniqueMeta?.exoticTemplateId}
                variant="sky-gen9"
                className={`h-10 w-10 object-contain ${selectedMon.currentHp <= 0 ? 'grayscale' : ''}`}
              />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1 overflow-hidden">
                <ItemSprite itemKey={selectedMon.pokeball || 'poke-ball'} className="h-4 w-4 shrink-0" />
                <h3 className="inline-flex min-w-0 items-center gap-1 truncate text-sm font-black text-[var(--wf-ink)]">
                  {selectedMon.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                  <span className="truncate">{getSpeciesZh(selectedMon.speciesId, selectedMon.name)}</span>
                </h3>
                {selectedMon.uniqueMeta && (
                  <UniqueBadge rarity={selectedMon.uniqueMeta.rarity} iconOnly />
                )}
                <ExoticTraitTag source={selectedMon.uniqueMeta} compact />
                <span className="font-pixel-num shrink-0 text-[11px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                  Lv.{selectedMon.level}
                </span>
                {selectedCanSync && (
                  <button
                    type="button"
                    disabled={busy || Boolean(onResumeContest)}
                    onClick={() => handleSyncLevel(selectedMon.uid)}
                    title={`免费同步至 Lv.${syncTargetLevel}`}
                    className="font-pixel-num inline-flex h-6 shrink-0 items-center gap-0.5 rounded-full bg-[color:var(--skin-accent)]/18 px-2 text-[10px] font-black text-[color:var(--skin-accent-ink)] transition active:scale-95 disabled:opacity-45 dark:text-[color:var(--skin-accent-light)]"
                  >
                    <TrendingUp className="h-2.5 w-2.5 shrink-0" />
                    <span>升至 Lv.{syncTargetLevel}</span>
                  </button>
                )}
                {selectedFaintedLagging && (
                  <span className="shrink-0 rounded-full bg-slate-500/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    复活后可同步
                  </span>
                )}
                {stMeta && (
                  <span className={`wf-keep-white shrink-0 rounded px-1 text-[10px] font-black ${stMeta.cls}`}>
                    {stMeta.label}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                {selectedMon.types.map((t) => (
                  <TypeBadge key={t} type={t} size="xs" iconOnly />
                ))}
                <span className="truncate">{getNatureZh(selectedMon.nature)}·{getAbilityZh(selectedMon.ability, selectedMon.ability)}</span>
                <span className="font-pixel-num shrink-0 font-black text-[var(--wf-ink)]">
                  HP {selectedMon.currentHp}/{selectedMon.maxHp}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {selectedIdx > 0 && (
              <button
                type="button"
                disabled={busy || selectedMon.currentHp <= 0}
                onClick={() => handleReorderParty(selectedIdx, 0, '已设为首发！')}
                className="wf-btn wf-btn-gold h-8 !rounded-lg px-2 text-[10.5px]"
              >
                {isDoubles ? '首发' : '设为首发'}
              </button>
            )}
            {isDoubles && selectedIdx > 1 && (
              <button
                type="button"
                disabled={busy || selectedMon.currentHp <= 0}
                onClick={() => handleReorderParty(selectedIdx, 1, '已设为副手！')}
                className="wf-btn wf-btn-cyan h-8 !rounded-lg px-2 text-[10.5px]"
              >
                副手
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="wf-btn wf-btn-slate h-8 w-8 shrink-0 !rounded-lg p-0"
              aria-label="关闭"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 4. Unified 4-Tab Bar */}
        <div className="mt-1.5 shrink-0">
          <WfSegment
            size="sm"
            value={subTab}
            onChange={(next) => {
              setSubTab(next);
              setMsg(null);
            }}
            options={[
              { id: 'moves', label: '配招', badge: pendingMoveCount || undefined, activeTone: 'cyan' },
              { id: 'items', label: '携带', badge: heldBagTotal || undefined, activeTone: 'gold' },
              { id: 'heals', label: '回复', badge: ownedRecoveryHeals.length || undefined, activeTone: 'emerald' },
              {
                id: 'stats',
                label: '培养',
                badge:
                  hasReadyEvo && !selectedMon.suppressEvoPrompt
                    ? '进化'
                    : ownedCultivationTotal || undefined,
                activeTone: 'gold',
              },
            ]}
          />
        </div>

        {onResumeContest && (
          <div className="mt-2 flex items-center gap-2 text-xs" role="status">
            <span>{progressUi.prizeGuard}</span>
            <button type="button" className="wf-btn wf-btn-cyan shrink-0 px-2 py-2"
              disabled={busy || flaskBusy} onClick={onResumeContest}>
              {progressUi.continuePrize}
            </button>
          </div>
        )}
        {msg && (
          <NoticeBar
            tone={msg.tone === 'ok' ? 'success' : 'error'}
            variant="inline"
            className="mt-2"
            onDismiss={() => setMsg(null)}
            action={
              msg.tone === 'ok' && (msg.evoCta || msg.movesMonUid) ? (
                <div className="flex shrink-0 items-center gap-1">
                  {msg.evoCta && (
                    <button
                      type="button"
                      onClick={() => {
                        setMsg(null);
                        const firstEvoUid = partyReadyEvoEntries[0]?.mon.uid;
                        if (firstEvoUid) setSelectedUid(firstEvoUid);
                        setSubTab('stats');
                      }}
                      className="wf-btn wf-btn-gold h-7 !rounded-lg px-2 text-[10px]"
                    >
                      去进化
                    </button>
                  )}
                  {msg.movesMonUid && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetUid = msg.movesMonUid!;
                        setMsg(null);
                        setSelectedUid(targetUid);
                        setSubTab('moves');
                      }}
                      className="wf-btn wf-btn-cyan h-7 !rounded-lg px-2 text-[10px]"
                    >
                      去配招
                    </button>
                  )}
                </div>
              ) : undefined
            }
          >
            {msg.text}
          </NoticeBar>
        )}

        {/* 5. Scrollable Tab Content */}
        <div className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
          {/* ── TAB 1: MOVES (Current 4 Slots + PP Up + Pending Moves + Unified Relearn/TM/TR) ── */}
          {subTab === 'moves' && (() => {
            const activeSlotMove = selectedMon.moves[selectedSlotIdx] ?? selectedMon.moves[0];
            const activeSlotPreview = activeSlotMove ? getMoveLearnPreview(activeSlotMove.id, isPatchRun) : null;
            const activeMoveBaseMax = activeSlotMove
              ? (activeSlotPreview?.maxPp ?? activeSlotMove.maxPp)
              : 0;
            const ppUpMaxed = !activeSlotMove || activeSlotMove.maxPp >= Math.floor(activeMoveBaseMax * 1.6);
            const selectedLearnMove = selectedLearnKey
              ? unifiedMoves.find((m) => m.key === selectedLearnKey) ?? null
              : null;
            const showReplaceSlotRing =
              Boolean(selectedLearnMove) && !organizingMoves && selectedMon.moves.length >= 4;
            return (
            <div role="tabpanel" aria-label="配招" className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-black text-[var(--wf-ink)]">
                  {organizingMoves ? '整理配招' : '当前配招'}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {ppUpQty > 0 && !organizingMoves && activeSlotMove && (
                    <button
                      type="button"
                      disabled={busy || selectedMon.currentHp <= 0 || ppUpMaxed || Boolean(onResumeContest)}
                      onClick={() => void handleUseHeal('pp-up', 'PP提升剂')}
                      title={
                        ppUpMaxed
                          ? `「${getMoveZh(activeSlotMove.id, activeSlotMove.name)}」PP 已达上限`
                          : `对「${getMoveZh(activeSlotMove.id, activeSlotMove.name)}」使用 PP 提升剂`
                      }
                      className={`wf-btn h-7 gap-1 !rounded-lg px-2 text-[10px] ${
                        ppUpMaxed || selectedMon.currentHp <= 0 ? 'wf-btn-slate opacity-60' : 'wf-btn-gold'
                      }`}
                    >
                      <ItemSprite itemKey="pp-up" className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-pixel-num">
                        {ppUpMaxed ? 'PP已满' : `+PP ×${ppUpQty}`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={Boolean(onResumeContest)}
                    onClick={() => {
                      setOrganizingMoves((v) => !v);
                      setConfirmDeleteIdx(null);
                    }}
                    className={`wf-btn h-7 !rounded-lg px-2.5 text-[10.5px] ${
                      organizingMoves ? 'wf-btn-cyan' : 'wf-btn-slate'
                    }`}
                  >
                    {organizingMoves ? '完成' : '整理'}
                  </button>
                </div>
              </div>
              <div className={organizingMoves ? 'flex flex-col gap-1.5' : 'grid grid-cols-2 gap-1.5'}>
                {selectedMon.moves.map((mv, idx) => {
                  const isTargetReplace = showReplaceSlotRing && selectedSlotIdx === idx;
                  const pm = isPatchRun ? getPatchModeMove(mv.id, true) : undefined;
                  const dispType = pm?.t ?? mv.type;
                  const dispCategory = pm?.cat ?? mv.category;
                  const dispPower = pm?.bp ?? mv.basePower;
                  return (
                    <div
                      key={mv.id + idx}
                      onClick={() => {
                        if (!organizingMoves) setSelectedSlotIdx(idx);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-lg bg-[var(--wf-seg-bg)] px-2.5 py-2 text-[var(--wf-ink)] transition ${
                        organizingMoves ? '' : 'cursor-pointer'
                      } ${
                        isTargetReplace
                          ? 'ring-2 ring-[color:var(--skin-accent)]'
                          : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-black">
                          {getMoveZh(mv.id, mv.name)}
                        </div>
                        <div className="font-pixel-num mt-0.5 flex items-center gap-1 whitespace-nowrap text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          <TypeBadge type={dispType} size="xs" iconOnly />
                          <SkyCategoryBadge category={dispCategory} size="xs" />
                          {dispPower > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[var(--wf-ink)]" title={`威力 ${dispPower}`}>
                              <Zap className="h-2.5 w-2.5 text-[#f59e0b]" aria-label="威力" />
                              {dispPower}
                            </span>
                          )}
                          <span>{mv.pp}/{mv.maxPp}</span>
                        </div>
                      </div>
                      {organizingMoves && (
                        <div className="flex shrink-0 items-center gap-1">
                          {idx > 1 && confirmDeleteIdx !== idx && (
                            <button
                              type="button"
                              disabled={busy || Boolean(onResumeContest)}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMoveReorder(idx, 0);
                              }}
                              className="wf-btn wf-btn-slate h-8 min-w-[40px] !rounded-lg px-1.5 text-[10.5px]"
                              aria-label="置顶"
                            >
                              置顶
                            </button>
                          )}
                          {idx > 0 && confirmDeleteIdx !== idx && (
                            <button
                              type="button"
                              disabled={busy || Boolean(onResumeContest)}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMoveReorder(idx, idx - 1);
                              }}
                              className="wf-btn wf-btn-slate h-8 min-w-[44px] gap-0.5 !rounded-lg px-1.5 text-[10.5px]"
                              aria-label="上移"
                            >
                              <ArrowUp className="h-3 w-3" />
                              上移
                            </button>
                          )}
                          {selectedMon.moves.length > 1 &&
                            (confirmDeleteIdx === idx ? (
                              <button
                                type="button"
                                disabled={busy || Boolean(onResumeContest)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleMoveDelete(idx);
                                }}
                                className="wf-btn wf-btn-danger h-8 min-w-[50px] !rounded-lg px-2 text-[10.5px]"
                              >
                                确认删
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy || Boolean(onResumeContest)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteIdx(idx);
                                }}
                                className="wf-btn wf-btn-slate h-8 min-w-[40px] !rounded-lg px-1.5 text-[10.5px] !text-[#be123c] dark:!text-rose-300"
                                aria-label="遗忘"
                              >
                                遗忘
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Search & Source Filter */}
              <div className="flex items-center gap-1 border-t border-[var(--wf-border-card)] pt-2">
                <WfSearchInput
                  value={moveQuery}
                  onChange={setMoveQuery}
                  placeholder="搜招式…"
                  className="min-w-[82px] flex-1"
                  inputClassName="h-8 text-[11px]"
                />
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'relearn', label: '回忆' },
                    { id: 'tm', label: 'TM' },
                    { id: 'tr', label: 'TR' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMoveFilter(f.id)}
                    className={`h-8 shrink-0 rounded-lg px-2 text-[10px] font-black ${
                      moveFilter === f.id
                        ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* 2-Column Compact Learnable Move Cards (tap to preview & confirm in sticky footer bar) */}
              {unifiedMoves.length === 0 ? (
                <WfEmptyState size="sm">暂无符合条件的可学招式</WfEmptyState>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {unifiedMoves.map((mv) => {
                    const isPicked = selectedLearnKey === mv.key;
                    return (
                      <button
                        key={mv.key}
                        type="button"
                        onClick={() => setSelectedLearnKey(isPicked ? null : mv.key)}
                        className={`flex min-w-0 flex-col justify-between rounded-xl border px-2 py-1.5 text-left transition active:scale-[0.98] ${
                          !mv.compatible
                            ? 'border-transparent bg-[var(--wf-bg-card)]/65 opacity-55'
                            : isPicked
                              ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/12 ring-1 ring-[color:var(--skin-accent)]/45'
                              : mv.isNewHighlight
                                ? 'border-amber-400/60 bg-amber-500/8'
                                : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                        }`}
                      >
                        <div className="flex w-full min-w-0 items-center justify-between gap-1">
                          <span className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                            {mv.nameZh}
                          </span>
                          {mv.isNewHighlight ? (
                            <span className="shrink-0 rounded bg-amber-500/20 px-1 py-[1px] text-[10px] font-black text-[#b45309] dark:text-[#fbbf24]">
                              NEW
                            </span>
                          ) : mv.isUniqueMove ? (
                            <UniqueBadge
                              rarity={selectedMon.uniqueMeta?.rarity ?? 'EXOTIC'}
                              iconOnly
                              compact
                            />
                          ) : mv.kind === 'tm' ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#0284c7]/12 px-1 py-[1px] text-[10px] font-black text-[#0369a1] dark:text-[#7dd3fc]">
                              <InfinityIcon className="h-2.5 w-2.5" />
                              TM
                            </span>
                          ) : mv.kind === 'tr' ? (
                            <span className="font-pixel-num shrink-0 rounded bg-[#ff9421]/15 px-1 py-[1px] text-[10px] font-black text-[#c2410c] dark:text-[#fdba74]">
                              TR×{mv.qty}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex w-full items-center justify-between gap-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          <span className="inline-flex min-w-0 items-center gap-1 truncate">
                            <TypeBadge type={mv.type} size="xs" iconOnly />
                            <SkyCategoryBadge category={mv.category} size="xs" />
                            {mv.power > 0 && (
                              <span className="font-pixel-num inline-flex items-center gap-0.5 text-[var(--wf-ink)]">
                                <Zap className="h-2.5 w-2.5 text-[#f59e0b]" aria-label="威力" />
                                {mv.power}
                              </span>
                            )}
                            <span className="font-pixel-num truncate">PP {mv.pp}</span>
                          </span>
                          {!mv.compatible && (
                            <span className="shrink-0 text-[10px] font-black text-rose-500 dark:text-rose-400">不可学</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            );
          })()}

          {/* ── TAB 2: HELD ITEMS (Bag + 1-Tap Teammate Transfer/Swap + Collapsed X-Items) ── */}
          {subTab === 'items' && (
            <div role="tabpanel" aria-label="携带" className="flex flex-col gap-2">
              {selectedMon.item && (
                <div>
                  <div className="flex items-center justify-between gap-2 pb-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5 font-black text-[#c2410c] dark:text-[#fdba74]">
                      <ItemSprite itemKey={selectedMon.item} className="h-5 w-5 shrink-0" />
                      <span className="truncate">{getHeldItemZh(selectedMon.item)}</span>
                    </span>
                    <button
                      type="button"
                      disabled={busy || Boolean(onResumeContest)}
                      onClick={() => handleEquip('')}
                      className="wf-btn wf-btn-danger h-7 shrink-0 !rounded-md px-2 text-[10px]"
                    >
                      卸下
                    </button>
                  </div>
                  <div className="border-b border-[var(--wf-border-card)]" />
                </div>
              )}

              {(heldBagTotal + teammateItems.length > 6 || itemQuery) && (
                <WfSearchInput
                  value={itemQuery}
                  onChange={setItemQuery}
                  placeholder="搜携带道具…"
                  inputClassName="h-8 text-[11px]"
                />
              )}

              <div className="divide-y divide-[var(--wf-border-card)]">
                {heldBagEntries.map((it) => (
                  <div key={it.id} className="flex items-center justify-between gap-2 py-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <ItemSprite itemKey={it.id} className="h-6 w-6 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                          <span className="truncate">{it.nameZh}</span>
                          {it.usageMode && <ItemUsageIcon mode={it.usageMode} />}
                          <span className="font-pixel-num shrink-0 text-[10px] text-[color:var(--skin-accent-strong)]">
                            ×{it.qty}
                          </span>
                        </div>
                        {it.descZh && (
                          <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            {it.descZh}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || Boolean(onResumeContest)}
                      onClick={() => handleEquip(it.id)}
                      className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                    >
                      装备
                    </button>
                  </div>
                ))}

                {teammateItems.map((it) => (
                  <div
                    key={`${it.fromMon.uid}-${it.itemId}`}
                    className="flex items-center justify-between gap-2 py-1.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <ItemSprite itemKey={it.itemId} className="h-6 w-6 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                          <span className="truncate">{it.nameZh}</span>
                          <span className="shrink-0 rounded bg-[#ff9421]/15 px-1 text-[10px] font-black text-[#c2410c] dark:text-[#fdba74]">
                            {it.ownerNameZh}携带
                          </span>
                        </div>
                        {it.descZh && (
                          <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            {it.descZh}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || Boolean(onResumeContest)}
                      onClick={() => handleEquip(it.itemId, it.fromMon.uid)}
                      className="wf-btn wf-btn-cyan h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                    >
                      {selectedMon.item ? '互换' : '转交'}
                    </button>
                  </div>
                ))}

                {heldBagEntries.length === 0 && teammateItems.length === 0 && (
                  <WfEmptyState size="sm" className="py-5">
                    背包与队友暂无可装配的携带道具
                  </WfEmptyState>
                )}
              </div>

              {ownedXEntries.length > 0 && (
                <details className="group border-t border-[var(--wf-border-card)] pt-2 text-[10.5px]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-black text-[var(--wf-ink-muted)]">
                    <span>对战强化 · {totalXCount}件</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-bold text-[var(--wf-ink-muted)]">
                    {ownedXEntries.map((x) => (
                      <span key={x.id} className="inline-flex items-center gap-0.5">
                        <ItemSprite itemKey={x.id} className="h-3.5 w-3.5" />
                        <span>
                          {x.label}×{x.qty}
                        </span>
                      </span>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}

          {/* ── TAB 3: RECOVERY (HP · Status · Revive · PP Restore Only) ── */}
          {subTab === 'heals' && (
            <div role="tabpanel" aria-label="回复" className="flex flex-col gap-2">
              {hasSlotTargetRecovery && selectedMon.moves.length > 0 && (
                <div className="border-b border-[var(--wf-border-card)] pb-2">
                  <div className="mb-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    PP 回复目标招式
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {selectedMon.moves.map((mv, idx) => (
                      <button
                        key={mv.id + idx}
                        type="button"
                        onClick={() => setSelectedSlotIdx(idx)}
                        className={`flex items-center justify-between rounded-lg px-2 py-1 text-[10px] font-black ${
                          selectedSlotIdx === idx
                            ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)] ring-1 ring-[color:var(--skin-accent)]'
                            : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        <span className="truncate">{getMoveZh(mv.id, mv.name)}</span>
                        <span className="font-pixel-num ml-1 shrink-0">
                          {mv.pp}/{mv.maxPp}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {ownedRecoveryHeals.length === 0 ? (
                <WfEmptyState size="sm" className="py-5">
                  暂无回复道具
                </WfEmptyState>
              ) : (
                <div className="divide-y divide-[var(--wf-border-card)]">
                  {ownedRecoveryHeals.map((h) => {
                    const qty = run.bag.heals[h.id] ?? 0;
                    const fainted = selectedMon.currentHp <= 0;
                    const fullHp = selectedMon.currentHp >= selectedMon.maxHp;
                    const selMove = selectedMon.moves[selectedSlotIdx];
                    const itemDisabled =
                      busy ||
                      Boolean(onResumeContest) ||
                      ((h.id === 'revive' || h.id === 'max-revive') && !fainted) ||
                      (h.id !== 'revive' && h.id !== 'max-revive' && fainted) ||
                      ((h.id === 'potion' || h.id === 'super-potion' || h.id === 'hyper-potion' || h.id === 'max-potion') &&
                        fullHp) ||
                      (h.id === 'full-restore' && fullHp && !selectedMon.status) ||
                      (h.id === 'full-heal' && !selectedMon.status) ||
                      ((h.id === 'ether' || h.id === 'max-ether') &&
                        (!selMove || selMove.pp >= selMove.maxPp)) ||
                      (h.id === 'max-elixir' && selectedMon.moves.every((m) => m.pp >= m.maxPp));

                    return (
                      <div key={h.id} className="flex items-center justify-between gap-2 py-1.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <ItemSprite itemKey={h.id} className="h-6 w-6 shrink-0" />
                          <div className="flex min-w-0 items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                            <span className="truncate">{h.label}</span>
                            <span className="font-pixel-num shrink-0 text-[10px] text-[color:var(--skin-accent-strong)]">
                              ×{qty}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={itemDisabled}
                          onClick={() => handleUseHeal(h.id, h.label)}
                          className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                            itemDisabled ? 'wf-btn-slate' : 'wf-btn-emerald'
                          }`}
                        >
                          使用
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 4: CULTIVATION & STATS (Evo · Growth/Ability/Gimmick Items · Stats · Release) ── */}
          {subTab === 'stats' && (
            <div role="tabpanel" aria-label="培养" className="flex flex-col gap-2.5">
              {/* Evolution Actions (Both Level-Up & Item/Dual-Held Evo!) */}
              {(levelEvoTargets.length > 0 || evoItemOptions.length > 0) && (
                <div className="flex flex-col gap-1.5 border-b border-[var(--wf-border-card)] pb-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-black text-[#c2410c] dark:text-[#fdba74]">
                    <span className="flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>进化</span>
                    </span>
                    <button
                      type="button"
                      disabled={busy || Boolean(onResumeContest)}
                      onClick={handleToggleSuppressEvo}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)] disabled:opacity-50"
                    >
                      {selectedMon.suppressEvoPrompt ? (
                        <>
                          <BellOff className="h-3 w-3" />
                          <span>已静音红点</span>
                        </>
                      ) : (
                        <>
                          <Bell className="h-3 w-3 text-[#c2410c] dark:text-[#fdba74]" />
                          <span>忽略红点</span>
                        </>
                      )}
                    </button>
                  </div>
                  {selectedMon.speciesId === 'nincada' && levelEvoTargets.includes('ninjask') &&
                    run.party.length < getMaxPartySize(run.activeCurses) &&
                    !(run.activeCurses?.includes('curse_species_clause') && run.party.some(m => m.speciesId === 'shedinja')) && (
                    <SafariCapacityWarning profile={profile} legendary={false} />
                  )}
                  {selectedMon.speciesId === 'nincada' && run.party.length >= getMaxPartySize(run.activeCurses) && (
                    <div className="rounded-lg bg-amber-500/12 px-2 py-1 text-[10px] font-bold text-[#b45309] dark:text-[#fbbf24]">
                      队伍已满，进化后不附赠脱壳忍者
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {levelEvoTargets.map((targetId) => (
                      <button
                        key={`lv-${targetId}`}
                        type="button"
                        disabled={busy || Boolean(onResumeContest)}
                        onClick={() => handleEvolve(targetId)}
                        className="wf-btn wf-btn-gold min-h-8 flex-wrap gap-1 !rounded-lg px-2.5 py-1 text-[11px]"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>升级进化 → {getSpeciesZh(targetId, targetId)}</span>
                        {evolutionWarning(targetId)}
                      </button>
                    ))}
                    {evoItemOptions.map((opt) => (
                      <button
                        key={`it-${opt.targetSpeciesId}-${opt.itemId}`}
                        type="button"
                        disabled={busy || Boolean(onResumeContest) || !opt.usable}
                        onClick={() => handleEvolve(opt.targetSpeciesId, opt.itemId)}
                        className={`wf-btn min-h-8 flex-wrap gap-1 !rounded-lg px-2.5 py-1 text-[11px] ${
                          opt.usable ? 'wf-btn-emerald' : 'wf-btn-slate'
                        }`}
                      >
                        <ItemSprite itemKey={opt.itemId} className="h-4 w-4" />
                        <span>
                          {opt.itemNameZh}
                          {opt.count > 0 ? `×${opt.count}` : ''} → {getSpeciesZh(opt.targetSpeciesId, opt.targetSpeciesId)}
                        </span>
                        {opt.usable && evolutionWarning(opt.targetSpeciesId, opt.itemId)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Single-Mon Cultivation Consumables: Rare Candy · Ability Capsule/Patch · Tera Shards · Max Mushrooms */}
              {(ownedCultivationItems.length > 0 || ownedGimmickConsumables.length > 0) && (() => {
                const effTera = selectedMon.teraType || selectedMon.types?.[0] || 'Normal';
                const teraLocked =
                  selectedMon.speciesId === 'terapagos' || selectedMon.speciesId.startsWith('ogerpon');
                const canGmax = GMAX_CAPABLE_SPECIES.has(selectedMon.speciesId);
                return (
                  <div className="flex flex-col gap-1 border-b border-[var(--wf-border-card)] pb-2.5">
                    <div className="text-[11px] font-black text-[var(--wf-ink)]">成长道具</div>
                    <div className="divide-y divide-[var(--wf-border-card)]">
                      {ownedCultivationItems.map((h) => {
                        const qty = run.bag.heals[h.id] ?? 0;
                        const fainted = selectedMon.currentHp <= 0;
                        const candyAllowance =
                          h.id === 'rare-candy' ? getRareCandyAllowance(run, selectedMon.uid) : null;
                        const itemDisabled =
                          busy ||
                          Boolean(onResumeContest) ||
                          fainted ||
                          (h.id === 'rare-candy' && !candyAllowance?.allowed) ||
                          (h.id === 'ability-capsule' && !hasAltRegular) ||
                          (h.id === 'ability-patch' && !canPatch);
                        const metaTag =
                          h.id === 'rare-candy' && candyAllowance?.allowed && candyAllowance.wouldExceedHardCap
                            ? `可破 Lv.${candyAllowance.hardCap}`
                            : h.id === 'ability-patch' && hiddenAbility
                              ? selectedMon.ability === hiddenAbility && ability0
                                ? getAbilityZh(ability0, ability0)
                                : `梦特·${getAbilityZh(hiddenAbility, hiddenAbility)}`
                              : h.id === 'ability-capsule' && hasAltRegular
                                ? getAbilityZh(
                                    selectedMon.ability === ability0 ? ability1! : ability0!,
                                    selectedMon.ability === ability0 ? ability1! : ability0!
                                  )
                                : undefined;
                        return (
                          <div key={h.id} className="flex items-center justify-between gap-2 py-1.5">
                            <div className="flex min-w-0 items-center gap-2">
                              <ItemSprite itemKey={h.id} className="h-5 w-5 shrink-0" />
                              <div className="flex min-w-0 flex-wrap items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                                <span className="truncate">{h.label}</span>
                                <span className="font-pixel-num shrink-0 text-[10px] text-[color:var(--skin-accent-strong)]">
                                  ×{qty}
                                </span>
                                {metaTag && (
                                  <span className="rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                                    {metaTag}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={itemDisabled}
                              onClick={() => handleUseHeal(h.id, h.label)}
                              className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                                itemDisabled ? 'wf-btn-slate' : 'wf-btn-gold'
                              }`}
                            >
                              使用
                            </button>
                          </div>
                        );
                      })}

                      {ownedGimmickConsumables.map((it) => {
                        const disabled =
                          busy ||
                          Boolean(onResumeContest) ||
                          (it.kind === 'tera_shard' && (teraLocked || effTera === it.teraType)) ||
                          (it.kind === 'max_mushrooms' && (!canGmax || Boolean(selectedMon.gigantamax)));
                        return (
                          <div key={it.id} className="flex items-center justify-between gap-2 py-1.5">
                            <div className="flex min-w-0 items-center gap-2">
                              <ItemSprite itemKey={it.id} className="h-5 w-5 shrink-0" />
                              <span className="truncate text-xs font-black text-[var(--wf-ink)]">{it.nameZh}</span>
                              <span className="font-pixel-num shrink-0 text-[10px] text-[color:var(--skin-accent-strong)]">
                                ×{it.qty}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => handleUseGimmickItem(it.id, it.nameZh)}
                              className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                                disabled ? 'wf-btn-slate' : 'wf-btn-cyan'
                              }`}
                            >
                              {it.kind === 'max_mushrooms'
                                ? selectedMon.gigantamax
                                  ? '已拥有'
                                  : canGmax
                                    ? '使用'
                                    : '不可用'
                                : teraLocked
                                  ? '锁定'
                                  : effTera === it.teraType
                                    ? '同属性'
                                    : '使用'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* 6-Stat Table: Computed Stat + IV + EV */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[10.5px] font-black">
                  <span className="text-[var(--wf-ink)]">实数 · IV · EV</span>
                  <span className="font-pixel-num text-[#c2410c] dark:text-[#fdba74]">
                    IV {Object.values(selectedMon.ivs).reduce((a, b) => a + b, 0)} · EV{' '}
                    {Object.values(selectedMon.evs).reduce((a, b) => a + b, 0)}
                  </span>
                </div>
                <div className="divide-y divide-[var(--wf-border-card)]">
                  {STAT_IV_ROWS.map(({ key, label }) => {
                    const iv = selectedMon.ivs[key];
                    const ev = selectedMon.evs[key];
                    const base = effectiveBaseStats[key] ?? dex?.baseStats?.[key] ?? 60;
                    const realVal =
                      key === 'hp'
                        ? selectedMon.maxHp
                        : computeStatValue(key, base, iv, ev, selectedMon.level, selectedMon.nature);
                    const mod = NATURE_MODS[selectedMon.nature];
                    const isPlus = mod?.plus === key;
                    const isMinus = mod?.minus === key;
                    return (
                      <div key={key} className="flex items-center gap-2 py-1 text-[11px]">
                        <span
                          className={`w-8 shrink-0 font-black ${
                            isPlus
                              ? 'text-rose-500 dark:text-rose-400'
                              : isMinus
                                ? 'text-sky-600 dark:text-sky-400'
                                : 'text-[var(--wf-ink)]'
                          }`}
                        >
                          {label}
                          {isPlus ? '+' : isMinus ? '-' : ''}
                        </span>
                        <span className="font-pixel-num w-8 shrink-0 text-right font-black text-[var(--wf-ink)]">
                          {realVal}
                        </span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                          <div
                            className={`h-full rounded-full ${
                              iv >= 31 ? 'bg-[#ff9421]' : iv >= 25 ? 'bg-[color:var(--skin-accent)]' : 'bg-[#0284c7]'
                            }`}
                            style={{ width: `${Math.round((iv / 31) * 100)}%` }}
                          />
                        </div>
                        <span
                          className={`font-pixel-num w-10 shrink-0 text-right text-[10px] font-black ${
                            iv >= 31 ? 'text-[#c2410c] dark:text-[#fdba74]' : 'text-[var(--wf-ink-muted)]'
                          }`}
                        >
                          IV {iv}
                        </span>
                        <span className="font-pixel-num w-11 shrink-0 text-right text-[10px] font-bold text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                          EV {ev}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Nature Modifier Explanation Strip */}
              {(() => {
                const mod = NATURE_MODS[selectedMon.nature];
                const statLabelMap: Partial<Record<keyof StatBlock, string>> = {
                  atk: '攻击',
                  def: '防御',
                  spa: '特攻',
                  spd: '特防',
                  spe: '速度',
                };
                return (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--wf-bg-card)] px-2.5 py-2 text-[11px] font-bold">
                    <span className="text-[var(--wf-ink-muted)]">性格修正</span>
                    {mod?.plus && mod?.minus ? (
                      <span className="font-pixel-num flex items-center gap-1.5 font-black">
                        <span className="text-rose-500 dark:text-rose-400">{statLabelMap[mod.plus]} +10%</span>
                        <span className="text-[var(--wf-ink-muted)]">/</span>
                        <span className="text-sky-600 dark:text-sky-400">{statLabelMap[mod.minus]} -10%</span>
                      </span>
                    ) : (
                      <span className="font-black text-[var(--wf-ink)]">无修正</span>
                    )}
                  </div>
                );
              })()}

              {(() => {
                const effTera = selectedMon.teraType || selectedMon.types?.[0] || 'Normal';
                return (
                  <div className="flex items-center justify-between border-t border-[var(--wf-border-card)] pt-2 text-[11px]">
                    <span className="font-bold text-[var(--wf-ink-muted)]">太晶 / 超极巨</span>
                    <div className="flex items-center gap-1.5">
                      <TypeBadge type={effTera} size="xs" />
                      {selectedMon.gigantamax && (
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-black text-rose-600 dark:text-rose-300">
                          超极巨因子
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {otherEvoBagEntries.length > 0 && (
                <details className="group border-t border-[var(--wf-border-card)] pt-2 text-[10.5px]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-black text-[var(--wf-ink-muted)]">
                    <span>其他进化道具 · {otherEvoBagEntries.reduce((s, e) => s + e.qty, 0)}件</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-bold text-[var(--wf-ink-muted)]">
                    {otherEvoBagEntries.map((e) => (
                      <span key={e.id} className="inline-flex items-center gap-0.5">
                        <ItemSprite itemKey={e.id} className="h-3.5 w-3.5" />
                        <span>
                          {e.nameZh}×{e.qty}
                        </span>
                      </span>
                    ))}
                  </div>
                </details>
              )}

              {canRelease && (
                <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2 text-xs">
                  <span className="font-bold text-[var(--wf-ink-muted)]">放生同伴</span>
                  <ReleaseButton
                    title="确认放生" count={1} label="放生" disabled={busy}
                    className="wf-btn wf-btn-danger min-h-11 shrink-0 gap-1 !rounded-lg px-3"
                    consequence="这只伙伴将离开本局队伍。放生后不可撤销。"
                    snapshot={[profileId, run.id, run.money, run.party, run.bag.heldItems, run.bag.evoItems, run.updatedAt, run.randomStarterArchivedToSafari, selectedUid, subTab, profile?.safariWildPool]}
                    preview={() => (
                      <>
                        <ReleaseMember mon={selectedMon}
                          place={'第 ' + (selectedIdx + 1) + ' 位' + (selectedIdx === 0 ? ' · 首发' : '')} />
                        {selectedMon.item && <p>携带道具将退回本局背包。</p>}
                        {returnsToSafari(run, selectedMon) && (
                          <>
                            <p>这只临时搭档将送回原野，仍需收编才能存入电脑。</p>
                            <SafariCapacityWarning profile={profile} legendary={isLegendaryOrMythicalSpecies(selectedMon.speciesId)} />
                          </>
                        )}
                      </>
                    )}
                    onConfirm={handleReleaseMon}
                  >
                    <Trash2 className="h-3 w-3" />放生
                  </ReleaseButton>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 6. Standalone Non-Scrolling Move Learn Confirm Footer (Zero list clipping + 1-tap slot cycling!) */}
        {subTab === 'moves' && selectedLearnKey && (() => {
          const selectedLearnMove = unifiedMoves.find((m) => m.key === selectedLearnKey) ?? null;
          if (!selectedLearnMove) return null;
          const activeSlotMove = selectedMon.moves[selectedSlotIdx] ?? selectedMon.moves[0];
          const canCycleSlot = selectedMon.moves.length >= 4 && selectedLearnMove.compatible;
          return (
            <div className="mt-2 flex shrink-0 flex-col gap-1.5 rounded-xl border border-[color:var(--skin-accent)] bg-[var(--wf-bg-panel)] px-2.5 py-2 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1 text-[11px] font-black text-[var(--wf-ink)]">
                    <TypeBadge type={selectedLearnMove.type} size="xs" iconOnly />
                    <span className="truncate">{selectedLearnMove.nameZh}</span>
                    <SkyCategoryBadge category={selectedLearnMove.category} size="xs" />
                    {selectedLearnMove.power > 0 && (
                      <span
                        className="font-pixel-num inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-[var(--wf-ink)]"
                        title={`威力 ${selectedLearnMove.power}`}
                      >
                        <Zap className="h-2.5 w-2.5 text-[#f59e0b]" aria-label="威力" />
                        {selectedLearnMove.power}
                      </span>
                    )}
                    <span
                      className="font-pixel-num inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]"
                      title={selectedLearnMove.accuracy === true ? '必中' : `命中 ${selectedLearnMove.accuracy}%`}
                    >
                      <Crosshair className="h-2.5 w-2.5 text-[#0ea5e9]" aria-label="命中" />
                      {selectedLearnMove.accuracy === true ? '必中' : `${selectedLearnMove.accuracy}%`}
                    </span>
                    <span className="font-pixel-num shrink-0 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      PP {selectedLearnMove.pp}
                    </span>
                    {selectedLearnMove.priority !== 0 && (
                      <span
                        className={`font-pixel-num shrink-0 rounded px-1 py-[1px] text-[10px] font-black ${
                          selectedLearnMove.priority > 0
                            ? 'bg-amber-500/18 text-[#b45309] dark:text-[#fbbf24]'
                            : 'bg-violet-500/18 text-[#7c3aed] dark:text-[#c4b5fd]'
                        }`}
                      >
                        {selectedLearnMove.priority > 0
                          ? `先制+${selectedLearnMove.priority}`
                          : `后制${selectedLearnMove.priority}`}
                      </span>
                    )}
                  </div>
                  {selectedLearnMove.shortDesc && (
                    <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[var(--wf-ink-muted)]">
                      {selectedLearnMove.shortDesc}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy || !selectedLearnMove.compatible || Boolean(onResumeContest)}
                  onClick={() => void handleTeachMove(selectedLearnMove)}
                  className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                    !selectedLearnMove.compatible
                      ? 'wf-btn-slate'
                      : selectedLearnMove.isNewHighlight
                        ? 'wf-btn-gold'
                        : selectedLearnMove.kind === 'relearn'
                          ? 'wf-btn-emerald'
                          : selectedLearnMove.kind === 'tm'
                            ? 'wf-btn-cyan'
                            : 'wf-btn-gold'
                  }`}
                >
                  {!selectedLearnMove.compatible
                    ? '不可学'
                    : selectedMon.moves.length < 4
                      ? '填入空槽'
                      : '确认学习'}
                </button>
              </div>
              {canCycleSlot && activeSlotMove && (
                <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-1.5 text-[10px]">
                  <span className="font-bold text-[var(--wf-ink-muted)]">替换招式</span>
                  <button
                    type="button"
                    onClick={() => setSelectedSlotIdx((prev) => (prev + 1) % selectedMon.moves.length)}
                    className="inline-flex h-6 items-center gap-1 rounded-md bg-[var(--wf-seg-bg)] px-2 font-black text-[color:var(--skin-accent-ink)] transition active:scale-95 dark:text-[color:var(--skin-accent-light)]"
                    title="点击切换要替换的招式槽位"
                  >
                    <ArrowLeftRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="max-w-[140px] truncate">
                      {selectedSlotIdx + 1}. {getMoveZh(activeSlotMove.id, activeSlotMove.name)}
                    </span>
                  </button>
                </div>
              )}
            </div>
          );
        })()}
    </WfModal>
  );
}
