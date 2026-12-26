import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getAbilityZh,
  getNatureZh,
  getSpeciesZh,
} from '@rogue/assets/client';
import {
  createRogueMon,
  getDexSpeciesById,
  getEffectiveSpeciesAbilities,
  getEffectiveSpeciesTypes,
  getHubEvolutionOptions,
} from '@rogue/battle-adapter/battle';
import {
  BAKERY_TREATS_CATALOG,
  FORM_CHANGE_ITEMS_CATALOG,
  GMAX_CAPABLE_SPECIES,
  getEvoItemMeta,
  getGimmickConsumableMeta,
  getHeldItemMeta,
  getHeldItemZh,
  hasHubUpgrade,
  isPermanentRareHeldItem,
  reviewPcCleanup,
  isDoublesUnlocked,
  isTownDistrictUnlocked,
  NATURE_MINTS_CATALOG,
  TOWN_ABILITY_CAPSULE_PRICE,
  TOWN_ABILITY_PATCH_PRICE,
  TOWN_EMERGENCY_BERRY_PRICE,
  TOWN_MINT_PRICE,
} from '@rogue/core';
import {
  STARTER_MON_LEVEL,
  type BakeryTreatId,
  type PlayerProfile,
  type SafariMonRecord,
  type StatBlock,
} from '@rogue/shared';
import { ArrowUp, Check, RotateCcw, Sparkles, Star, Trash2, Volume2, X, Zap } from 'lucide-react';
import { BerryFlatIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { ReleaseButton } from './ReleaseButton';
import { ReleaseMember, pcPosition } from './ReleaseMembers';
import { MoveOptionRow } from './MoveOptionRow';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { SkyCategoryBadge, TypeBadge } from './TypeBadge';
import { ExoticTraitTag, UniqueBadge, UniqueIcon } from './UniqueBadge';
import { NoticeBar, WfEmptyState, WfModal, WfSearchInput, WfSegment } from './WfUi';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';
import { checkPcRelease } from '../utils/releaseResult';
import { getIvTotal, getStatLabelZh, STAT_IV_ROWS } from '../utils/pokemonStats';

export type CultivationTab = 'iv' | 'nature' | 'moves' | 'item';

interface LegalDojoMove {
  id: string;
  nameZh: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  price: number;
  source: 'unique' | 'owned_tm' | 'level' | 'tm' | 'egg' | 'tutor';
  requiresDojo: boolean;
}

interface CurrentMoveSlot {
  id: string;
  nameZh: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  pp: number;
  basePp?: number;
  ppUps?: number;
  ppCap?: number;
}

const POPULAR_NATURE_MINTS = NATURE_MINTS_CATALOG.filter((m) => m.popular);

export interface PartnerCultivationSheetProps {
  profile: PlayerProfile;
  monUid: string;
  initialTab?: CultivationTab;
  initialMoveQuery?: string;
  showPcActions?: boolean;
  onReleased?: (text: string) => void;
  allowPartnerSwitch?: boolean;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onClose: () => void;
  onGoTown?: () => void;
}

export function PartnerCultivationSheet({
  profile,
  monUid,
  initialTab = 'iv',
  initialMoveQuery = '',
  showPcActions = false,
  onReleased,
  allowPartnerSwitch = false,
  onProfileUpdated,
  onClose,
  onGoTown,
}: PartnerCultivationSheetProps) {
  const pcMons = profile.safariMons ?? [];
  const [activeUid, setActiveUid] = useState(monUid);
  const [tab, setTab] = useState<CultivationTab>(initialTab);
  const [showAllMints, setShowAllMints] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Move tab state
  const [slotIdx, setSlotIdx] = useState(0);
  const [moveQuery, setMoveQuery] = useState(initialMoveQuery);
  const [moveFilter, setMoveFilter] = useState<'all' | 'free' | 'tm' | 'egg' | 'tutor'>('all');
  const [legalMoves, setLegalMoves] = useState<LegalDojoMove[]>([]);
  const [currentMoves, setCurrentMoves] = useState<CurrentMoveSlot[]>([]);
  const [isCustomMoves, setIsCustomMoves] = useState(false);
  const [loadingMoves, setLoadingMoves] = useState(false);
  const dojoMovesCacheRef = useRef<
    Record<
      string,
      {
        moves: LegalDojoMove[];
        currentMoves: CurrentMoveSlot[];
        isCustomMoves: boolean;
      }
    >
  >({});

  // Item tab state
  const [itemQuery, setItemQuery] = useState('');
  const [confirmDropIvKey, setConfirmDropIvKey] = useState<keyof StatBlock | null>(null);
  const [confirmDeleteMoveIdx, setConfirmDeleteMoveIdx] = useState<number | null>(null);
  const [confirmActionKey, setConfirmActionKey] = useState<string | null>(null);
  const [organizingMoves, setOrganizingMoves] = useState(false);

  useEffect(() => {
    setActiveUid(monUid);
    setConfirmDropIvKey(null);
    setConfirmDeleteMoveIdx(null);
    setConfirmActionKey(null);
    setOrganizingMoves(false);
  }, [monUid]);

  useEffect(() => {
    if (initialMoveQuery) {
      setMoveQuery(initialMoveQuery);
      setMoveFilter('all');
    }
  }, [initialMoveQuery]);

  const activeMon: SafariMonRecord | undefined = useMemo(
    () => pcMons.find((m) => m.uid === activeUid) ?? pcMons.find((m) => m.uid === monUid) ?? pcMons[0],
    [pcMons, activeUid, monUid]
  );

  const dex = activeMon ? getDexSpeciesById(activeMon.speciesId) : null;
  const effectiveTypes = activeMon
    ? getEffectiveSpeciesTypes(activeMon.speciesId, Boolean(profile.patchMode))
    : [];
  const hasMarket = isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, 'market');
  const hasBakery = hasHubUpgrade(profile.hubUpgrades, 'town_market_bakery');
  const hasTreats = hasHubUpgrade(profile.hubUpgrades, 'town_market_treats');
  const hasGrowth = hasHubUpgrade(profile.hubUpgrades, 'town_daycare_exp');
  const hasDojo = hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner');
  const hasDoublesPartnerSlot = isDoublesUnlocked(profile.hubUpgrades);

  const preferredStarter = profile.preferredStarterSpeciesId ?? pcMons[0]?.speciesId;
  const preferredPartner = profile.preferredDaycarePartnerId;
  const starterRec =
    (profile.preferredStarterUid && pcMons.find((m) => m.uid === profile.preferredStarterUid)) ||
    pcMons.find((m) => m.speciesId === preferredStarter);
  const partnerRec =
    (profile.preferredDaycarePartnerUid && pcMons.find((m) => m.uid === profile.preferredDaycarePartnerUid)) ||
    (preferredPartner
      ? pcMons.find((m) => m.speciesId === preferredPartner && m.uid !== starterRec?.uid)
      : undefined);
  const isStarter = Boolean(activeMon && (starterRec ? starterRec.uid === activeMon.uid : preferredStarter === activeMon.speciesId));
  const isPartner = Boolean(activeMon && (partnerRec ? partnerRec.uid === activeMon.uid : preferredPartner === activeMon.speciesId));
  const releaseItem = activeMon?.item;
  const releaseItemKey = getHeldItemMeta(releaseItem)?.id ?? releaseItem?.toLowerCase().replace(/[^a-z0-9]/g, '');
  const isReleaseItemPermanent = Boolean(releaseItemKey && isPermanentRareHeldItem(releaseItemKey));
  const atItemLimit = !isReleaseItemPermanent && !!releaseItemKey && (profile.hubBag?.heldItems?.[releaseItemKey] ?? 0) >= 99;
  const releaseRow = useMemo(() => {
    if (!showPcActions || !activeMon || activeMon.uid !== activeUid || pcMons.length <= 1 ||
        activeMon.uid.startsWith('legacy-')) return;
    return reviewPcCleanup(profile).rows.find(row => row.mon.uid === activeUid);
  }, [showPcActions, activeMon, activeUid, pcMons.length, profile]);

  const berries = profile.hubBerries ?? 0;
  const charges = profile.daycareGrowthCharges ?? 0;
  const cupcake = BAKERY_TREATS_CATALOG[0];
  const pie = BAKERY_TREATS_CATALOG[1];
  const weakenTea = BAKERY_TREATS_CATALOG[2];

  const activeHubLevel = activeMon
    ? Math.max(STARTER_MON_LEVEL, Math.min(100, Math.floor(activeMon.hubLevel ?? STARTER_MON_LEVEL)))
    : STARTER_MON_LEVEL;

  const dojoCacheKey = activeMon
    ? `${activeMon.uid}|${activeMon.speciesId}|${activeHubLevel}|${profile.hubUpgrades?.length ?? 0}|${profile.hubBag?.tms?.length ?? 0}|${profile.patchMode ? 1 : 0}`
    : '';

  // Fetch legal moves & current move details when opening Moves tab or switching Pokémon (cached per monUid)
  useEffect(() => {
    if (!activeMon || tab !== 'moves') return;
    const cached = dojoMovesCacheRef.current[dojoCacheKey];
    if (cached) {
      setLegalMoves(cached.moves);
      setCurrentMoves(cached.currentMoves);
      setSlotIdx((prev) => Math.min(prev, Math.max(0, cached.currentMoves.length - 1)));
      setIsCustomMoves(cached.isCustomMoves);
      setLoadingMoves(false);
      return;
    }
    let alive = true;
    setLoadingMoves(true);
    apiFetch(`/api/profile/${profile.id}/town/dojo-moves/${activeMon.uid}`)
      .then((r) => r.json())
      .then(
        (data: {
          moves?: LegalDojoMove[];
          currentMoves?: CurrentMoveSlot[];
          isCustomMoves?: boolean;
        }) => {
          if (!alive) return;
          const nextMoves = Array.isArray(data.moves) ? data.moves : [];
          const nextCurrent = Array.isArray(data.currentMoves) ? data.currentMoves : [];
          const nextCustom = Boolean(data.isCustomMoves);
          if (Array.isArray(data.moves)) setLegalMoves(nextMoves);
          if (Array.isArray(data.currentMoves)) {
            setCurrentMoves(nextCurrent);
            setSlotIdx((prev) => Math.min(prev, Math.max(0, nextCurrent.length - 1)));
          }
          setIsCustomMoves(nextCustom);
          if (Array.isArray(data.moves) && Array.isArray(data.currentMoves)) {
            dojoMovesCacheRef.current[dojoCacheKey] = {
              moves: nextMoves,
              currentMoves: nextCurrent,
              isCustomMoves: nextCustom,
            };
          }
        }
      )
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
    profile.id,
    activeMon?.uid,
    dojoCacheKey,
    tab,
  ]);

  const filteredMoves = useMemo(() => {
    const curSet = new Set(currentMoves.map((m) => m.id));
    const kw = moveQuery.trim().toLowerCase();
    return legalMoves.filter((m) => {
      if (curSet.has(m.id)) return false;
      if (moveFilter === 'free' && m.price > 0) return false;
      if (moveFilter === 'tm' && m.source !== 'owned_tm') return false;
      if (moveFilter === 'egg' && m.source !== 'egg') return false;
      if (moveFilter === 'tutor' && m.source !== 'tutor') return false;
      if (!kw) return true;
      return m.nameZh.toLowerCase().includes(kw) || m.id.includes(kw);
    });
  }, [legalMoves, currentMoves, moveFilter, moveQuery]);

  const freeMoveCount = useMemo(() => {
    const curSet = new Set(currentMoves.map((m) => m.id));
    return legalMoves.filter((m) => !curSet.has(m.id) && m.price === 0).length;
  }, [legalMoves, currentMoves]);

  const tmMoveCount = useMemo(() => {
    const curSet = new Set(currentMoves.map((m) => m.id));
    return legalMoves.filter((m) => !curSet.has(m.id) && m.source === 'owned_tm').length;
  }, [legalMoves, currentMoves]);

  // Held items in Hub Bag & on other PC partners (union legacy-equipped permanent rare items so they stay freely equippable)
  const hubHeldEntries = useMemo(() => {
    const kw = itemQuery.trim().toLowerCase();
    const qtyByKey = new Map<string, number>();
    for (const [key, qty] of Object.entries(profile.hubBag?.heldItems ?? {})) {
      if (qty > 0) qtyByKey.set(key, isPermanentRareHeldItem(key) ? 1 : qty);
    }
    for (const m of pcMons) {
      if (!m.item) continue;
      const meta = getHeldItemMeta(m.item);
      const id = meta?.id ?? m.item.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (id && isPermanentRareHeldItem(id) && !qtyByKey.has(id)) {
        qtyByKey.set(id, 1);
      }
    }
    return Array.from(qtyByKey.entries())
      .map(([key, qty]) => {
        const meta = getHeldItemMeta(key);
        return {
          key,
          qty,
          isPermanent: isPermanentRareHeldItem(key),
          nameZh: meta?.nameZh ?? getHeldItemZh(key),
          descZh: meta?.descZh ?? '',
        };
      })
      .filter((it) => !kw || it.nameZh.toLowerCase().includes(kw) || it.key.includes(kw));
  }, [profile.hubBag?.heldItems, pcMons, itemQuery]);

  const otherPartnerItems = useMemo(() => {
    if (!activeMon) return [];
    const kw = itemQuery.trim().toLowerCase();
    return pcMons
      .filter((m) => m.uid !== activeMon.uid && Boolean(m.item))
      .map((m) => {
        const meta = getHeldItemMeta(m.item!);
        const itemKey = meta?.id ?? m.item!;
        return {
          fromMon: m,
          itemKey,
          nameZh: meta?.nameZh ?? getHeldItemZh(m.item!),
          descZh: meta?.descZh ?? '',
          ownerNameZh: getSpeciesZh(m.speciesId, m.name),
        };
      })
      .filter(
        (it) =>
          !isPermanentRareHeldItem(it.itemKey) &&
          (!kw ||
            it.nameZh.toLowerCase().includes(kw) ||
            it.ownerNameZh.toLowerCase().includes(kw) ||
            it.itemKey.includes(kw))
      );
  }, [pcMons, activeMon, itemQuery]);

  const totalBagHeldCount = useMemo(
    () => Object.values(profile.hubBag?.heldItems ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0),
    [profile.hubBag?.heldItems]
  );

  const hubGimmickConsumables = useMemo(() => {
    return Object.entries(profile.hubBag?.evoItems ?? {})
      .filter(([, qty]) => qty > 0)
      .map(([key, qty]) => {
        const meta = getGimmickConsumableMeta(key);
        return meta ? { ...meta, qty } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [profile.hubBag?.evoItems]);

  const hubEvoOptions = useMemo(() => {
    if (!activeMon) return [];
    const isPatch = Boolean(profile.patchMode);
    const startLvl = STARTER_MON_LEVEL + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
    const moveIds =
      activeMon.customMoveIds && activeMon.customMoveIds.length > 0
        ? activeMon.customMoveIds
        : createRogueMon({ speciesId: activeMon.speciesId, level: startLvl, patchMode: isPatch }).moves.map((m) => m.id);
    const tempMon = createRogueMon({
      speciesId: activeMon.speciesId,
      level: activeHubLevel,
      nature: activeMon.nature,
      customMoves: moveIds,
      patchMode: isPatch,
    });
    tempMon.ivs = { ...activeMon.ivs };
    tempMon.item = activeMon.item ?? '';
    return getHubEvolutionOptions(activeMon.speciesId, activeHubLevel, {
      mon: tempMon,
      uniqueMeta: activeMon.uniqueMeta,
      evoItemBag: profile.hubBag?.evoItems,
      patchMode: isPatch,
    });
  }, [activeMon, activeHubLevel, profile.hubUpgrades, profile.hubBag?.evoItems, profile.patchMode]);

  if (!activeMon) return null;

  const ivTotal = getIvTotal(activeMon.ivs);
  const hasLockedUniqueAbility = Boolean(activeMon.uniqueMeta?.exoticAbility);
  const effAbilities = getEffectiveSpeciesAbilities(activeMon.speciesId, Boolean(profile.patchMode));
  const ability0 = effAbilities['0'];
  const ability1 = effAbilities['1'];
  const hiddenAbility = effAbilities['H'];
  const hasAltRegular =
    !hasLockedUniqueAbility &&
    (!hiddenAbility || activeMon.ability !== hiddenAbility) &&
    Boolean(ability0 && ability1 && ability0 !== ability1);
  const canPatch =
    !hasLockedUniqueAbility &&
    Boolean(hiddenAbility && (activeMon.ability !== hiddenAbility || (ability0 && ability0 !== hiddenAbility)));
  const isCurrentlyHidden = Boolean(hiddenAbility && activeMon.ability === hiddenAbility);

  const showMsg = (tone: 'ok' | 'err', text: string) => setNotice({ tone, text });

  const handleBake = async (stat: keyof StatBlock, treatId: BakeryTreatId) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/bakery/bake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, stat, treatId }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '烘焙失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      const statLabel = getStatLabelZh(stat);
      const tMeta = BAKERY_TREATS_CATALOG.find((t) => t.id === treatId);
      const delta = tMeta?.deltaIv ?? 0;
      showMsg('ok', `${statLabel} ${delta > 0 ? `+${delta}` : delta} IV`);
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleGrowthTrain = async (stat: keyof StatBlock) => {
    if (busy || charges <= 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/daycare-growth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, stat }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '特训失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      const statLabel = getStatLabelZh(stat);
      showMsg('ok', `${statLabel} +2 IV`);
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleBuyBerries = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/buy-berry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: 3 }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '购买失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      showMsg('ok', '树果 +3');
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleCultivate = async (action: 'mint' | 'capsule' | 'patch', nature?: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const wasHidden = isCurrentlyHidden;
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/cultivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, action, nature }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '修改失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      showMsg(
        'ok',
        action === 'mint' && nature
          ? `性格已改为「${getNatureZh(nature)}」`
          : action === 'patch'
            ? wasHidden
              ? '已切回普通特性！'
              : '已觉醒隐藏特性！'
            : '已切换普通特性！'
      );
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleTeachMove = async (mv: LegalDojoMove) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/dojo-learn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, moveId: mv.id, slotIndex: slotIdx }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        currentMoves?: CurrentMoveSlot[];
        isCustomMoves?: boolean;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '习得失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      if (Array.isArray(data.currentMoves)) setCurrentMoves(data.currentMoves);
      const nextCustom = Boolean(data.isCustomMoves ?? true);
      setIsCustomMoves(nextCustom);
      if (dojoCacheKey && dojoMovesCacheRef.current[dojoCacheKey] && Array.isArray(data.currentMoves)) {
        dojoMovesCacheRef.current[dojoCacheKey] = {
          ...dojoMovesCacheRef.current[dojoCacheKey],
          currentMoves: data.currentMoves,
          isCustomMoves: nextCustom,
        };
      }
      showMsg('ok', `已配招「${mv.nameZh}」`);
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleUsePpUp = async (mv: CurrentMoveSlot) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/partner/use-pp-up`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, moveId: mv.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        currentMoves?: CurrentMoveSlot[];
        newMaxPp?: number;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || 'PP 提升失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      if (Array.isArray(data.currentMoves)) {
        setCurrentMoves(data.currentMoves);
        if (dojoCacheKey && dojoMovesCacheRef.current[dojoCacheKey]) {
          dojoMovesCacheRef.current[dojoCacheKey] = {
            ...dojoMovesCacheRef.current[dojoCacheKey],
            currentMoves: data.currentMoves,
          };
        }
      }
      showMsg('ok', `「${mv.nameZh}」最大 PP 永久提升至 ${data.newMaxPp ?? mv.pp}！`);
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleManageMove = async (
    action: 'delete' | 'reorder' | 'reset',
    index?: number,
    targetIndex?: number
  ) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/partner/manage-moves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monUid: activeMon.uid,
          action,
          slotIndex: index,
          targetIndex,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        currentMoves?: CurrentMoveSlot[];
        isCustomMoves?: boolean;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '操作失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      if (Array.isArray(data.currentMoves)) {
        setCurrentMoves(data.currentMoves);
        setSlotIdx((prev) => Math.min(prev, Math.max(0, data.currentMoves!.length - 1)));
      }
      const nextCustom = Boolean(data.isCustomMoves);
      setIsCustomMoves(nextCustom);
      if (dojoCacheKey && dojoMovesCacheRef.current[dojoCacheKey] && Array.isArray(data.currentMoves)) {
        dojoMovesCacheRef.current[dojoCacheKey] = {
          ...dojoMovesCacheRef.current[dojoCacheKey],
          currentMoves: data.currentMoves,
          isCustomMoves: nextCustom,
        };
      }
      if (action === 'reset') showMsg('ok', '已恢复默认配招');
      else if (action === 'delete') showMsg('ok', '已遗忘招式');
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleEquipItem = async (itemId: string, fromMonUid?: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/partner/equip-item`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, itemId, fromMonUid }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '装配失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      showMsg(
        'ok',
        itemId
          ? `${fromMonUid ? '已转装' : '已装备'}「${getHeldItemZh(itemId)}」`
          : '已卸下携带物回局外背包'
      );
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleUseGimmickItem = async (itemKey: string, label: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/partner/use-gimmick-item`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, itemKey }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '使用失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      showMsg('ok', `已对搭档使用「${label}」`);
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePartnerForm = async (formItemId: string, targetFormSpeciesId?: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/partner/change-form`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monUid: activeMon.uid,
          formItemId,
          ...(targetFormSpeciesId ? { targetFormSpeciesId } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '形态切换失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      showMsg('ok', '已完成形态切换！');
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleHubEvolve = async (targetSpeciesId: string, evoItemKey?: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/partner/evolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monUid: activeMon.uid,
          targetSpeciesId,
          ...(evoItemKey ? { evoItemKey } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '进化失败');
        return;
      }
      dojoMovesCacheRef.current = {};
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      showMsg('ok', `已进化为 ${getSpeciesZh(targetSpeciesId, targetSpeciesId)}`);
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectRole = async (role: 'starter' | 'partner', speciesId: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/pc-select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, speciesId, uid: speciesId ? activeMon.uid : undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '设置失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      showMsg('ok', role === 'starter' ? '已设为冒险搭档' : speciesId ? '已设为双打副搭档' : '已取消双打副搭档');
    } catch {
      showMsg('err', '网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleRelease = async () => {
    if (busy || !releaseRow || releaseRow.mon.uid !== activeMon.uid) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/pc-release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: activeMon.uid }),
      }, checkPcRelease(profile, [activeMon.uid], 0, activeMon));
      const data = (await res.json()) as { profile?: PlayerProfile; returnedItem?: string | null; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '请重新读取进度，核对原仓位。');
        return;
      }
      const name = getSpeciesZh(activeMon.speciesId, activeMon.name);
      let text = '已放生原' + pcPosition(releaseRow).replace('仓 ', '仓') + ' ' + name + '。图鉴保留。';
      if (data.returnedItem) {
        const item = data.returnedItem;
        const key = getHeldItemMeta(item)?.id ?? item.toLowerCase().replace(/[^a-z0-9]/g, '');
        const before = profile.hubBag?.heldItems?.[key] ?? 0;
        const after = data.profile.hubBag?.heldItems?.[key] ?? 0;
        if (isPermanentRareHeldItem(key)) {
          text += getHeldItemZh(item) + (after >= 1 ? '为永久道具，继续保留在城镇背包中。' : '库存异常，请核对城镇背包。');
        } else {
          text += getHeldItemZh(item) + (after > before ? '已退回城镇背包。'
            : atItemLimit ? '已达 99 件上限，库存未增加。' : '库存未增加，请核对城镇背包。');
        }
      }
      onProfileUpdated(data.profile);
      onReleased?.(text);
      onClose();
    } catch {
      showMsg('err', '结果待核对，请重新读取进度，查看仓库和背包。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <WfModal
      variant="sheet"
      onClose={onClose}
      panelClassName="h-[min(92dvh,680px)] max-h-[92dvh] p-3.5 pb-[max(0.875rem,var(--sab))]"
    >
      {/* Header: Bare Sprite + Name + Meta + Cry/Close */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <PokemonSprite
              speciesId={activeMon.speciesId}
              dexNum={activeMon.dexNum || undefined}
              shiny={activeMon.shiny}
              costumeId={activeMon.uniqueMeta?.exoticTemplateId}
              variant="sky-gen9"
              className="h-14 w-14 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <ItemSprite itemKey={activeMon.pokeball || 'poke-ball'} className="h-4 w-4 shrink-0" />
                <h3 className="inline-flex min-w-0 items-center gap-1 truncate text-base font-black text-[var(--wf-ink)]">
                  {activeMon.shiny && <ShinyIcon className="h-4 w-4 shrink-0" pulse />}
                  <span className="truncate">
                    {getSpeciesZh(activeMon.speciesId, activeMon.name)}
                  </span>
                </h3>
                {(activeMon.uniqueMeta || activeMon.isUniqueVariant) && (
                  <UniqueBadge rarity={activeMon.uniqueMeta?.rarity ?? 'EXOTIC'} iconOnly />
                )}
                <ExoticTraitTag source={activeMon.uniqueMeta} compact />
                {activeMon.dexNum > 0 && (
                  <span className="font-pixel-num shrink-0 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                    #{String(activeMon.dexNum).padStart(3, '0')}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                <div className="flex shrink-0 items-center gap-1">
                  {effectiveTypes.map((t) => (
                    <TypeBadge key={t} type={t} size="xs" iconOnly />
                  ))}
                </div>
                <span className="font-pixel-num shrink-0 font-black text-[color:var(--skin-accent-strong)]">
                  Lv.{activeHubLevel}
                </span>
                <span className="font-pixel-num shrink-0 font-black text-[#c2410c] dark:text-[#fbbf24]">
                  IV {ivTotal}
                </span>
              </div>
              <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                <span className="min-w-0 truncate">
                  {[
                    getNatureZh(activeMon.nature),
                    activeMon.ability ? getAbilityZh(activeMon.ability, activeMon.ability) : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {activeMon.item && tab !== 'item' && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-black text-[color:var(--skin-accent-ink)]">
                    <ItemSprite itemKey={activeMon.item} className="h-3.5 w-3.5 shrink-0" />
                    <span className="max-w-[84px] truncate">{getHeldItemZh(activeMon.item)}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => battleAudio.playCry(activeMon.speciesId)}
                className="wf-btn wf-btn-cyan h-9 w-9 !rounded-lg p-0"
                aria-label="播放叫声"
              >
                <Volume2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="wf-btn wf-btn-slate h-9 w-9 !rounded-lg p-0"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <span className="font-pixel-num rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-[#c45f05] dark:text-[#fde047]">
              ₽{profile.money.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Optional Quick Partner Switcher (Town entry mode) */}
        {allowPartnerSwitch && pcMons.length > 1 && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto border-t border-[var(--wf-border-card)] pt-2">
            {pcMons.map((m) => (
              <button
                key={m.uid}
                type="button"
                onClick={() => {
                  setActiveUid(m.uid);
                  setNotice(null);
                  setConfirmDropIvKey(null);
                  setConfirmDeleteMoveIdx(null);
                  setConfirmActionKey(null);
                }}
                className={`flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[10.5px] font-black ${
                  activeMon.uid === m.uid
                    ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                }`}
              >
                <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} shiny={m.shiny} costumeId={m.uniqueMeta?.exoticTemplateId} variant="gen5" className="h-5 w-5" />
                <span>{getSpeciesZh(m.speciesId, m.name)}</span>
              </button>
            ))}
          </div>
        )}

        {/* 4-Tab Unified Cultivation Bar */}
        <div className="mt-2.5">
          <WfSegment
            size="sm"
            value={tab}
            onChange={(next) => {
              setTab(next);
              setNotice(null);
              setConfirmActionKey(null);
              setConfirmDropIvKey(null);
              setConfirmDeleteMoveIdx(null);
            }}
            options={[
              { id: 'iv', label: '个体', activeTone: 'emerald' },
              { id: 'nature', label: '性格', activeTone: 'cyan' },
              { id: 'moves', label: '配招', activeTone: 'cyan' },
              { id: 'item', label: '携带', badge: totalBagHeldCount || undefined, activeTone: 'gold' },
            ]}
          />
        </div>

        {/* Inline Feedback Toast */}
        {notice && (
          <NoticeBar tone={notice.tone === 'ok' ? 'success' : 'error'} variant="inline" className="mt-2">
            {notice.text}
          </NoticeBar>
        )}

        {/* Scrollable Tab Body (Form Changer & Hub Evolution live inside scroll area to protect short 360x660 viewports) */}
        <div className="mt-2.5 min-h-0 flex-1 overflow-y-auto pr-0.5">
          {/* Optional Out-of-Run Form Changer Bar */}
          {(() => {
            const matchingForm = FORM_CHANGE_ITEMS_CATALOG.find((f) =>
              f.baseSpeciesIds.includes(activeMon.speciesId)
            );
            if (!matchingForm) return null;
            const canAffordForm = profile.money >= 1500;
            return (
              <div className="mb-2.5 border-b border-[var(--wf-border-card)] pb-2">
                <div className="mb-1 flex items-center justify-between text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                  <span>形态切换 · {matchingForm.nameZh}</span>
                  <span className="font-pixel-num text-[color:var(--skin-accent-ink)]">₽1,500</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {matchingForm.targetForms.length > 0 ? (
                    matchingForm.targetForms.map((tf) => {
                      const isCurrent =
                        tf.speciesId === activeMon.speciesId &&
                        !(activeMon.speciesId.startsWith('zygarde') && activeMon.ability === 'Power Construct');
                      const isCurrentPc =
                        tf.speciesId === `${activeMon.speciesId}:pc` &&
                        activeMon.ability === 'Power Construct';
                      const activeForm = isCurrent || isCurrentPc;
                      const formKey = `form:${tf.speciesId}`;
                      const isConfirming = confirmActionKey === formKey;
                      return (
                        <button
                          key={tf.speciesId}
                          type="button"
                          disabled={busy || activeForm || !canAffordForm}
                          onClick={() => {
                            if (!isConfirming) {
                              setConfirmActionKey(formKey);
                              return;
                            }
                            setConfirmActionKey(null);
                            void handleChangePartnerForm(matchingForm.id, tf.speciesId);
                          }}
                          className={`wf-btn h-8 !rounded-lg px-2.5 text-[10.5px] font-black ${
                            activeForm
                              ? 'wf-btn-emerald'
                              : isConfirming
                                ? 'wf-btn-danger'
                                : canAffordForm
                                  ? 'wf-btn-cyan'
                                  : 'wf-btn-slate'
                          }`}
                        >
                          {activeForm ? (
                            <>
                              <Check className="mr-0.5 h-3 w-3 shrink-0" />
                              <span>{tf.labelZh}</span>
                            </>
                          ) : isConfirming ? (
                            `确认 ${tf.labelZh}`
                          ) : (
                            tf.labelZh
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !canAffordForm}
                      onClick={() => {
                        if (confirmActionKey !== 'form:toggle') {
                          setConfirmActionKey('form:toggle');
                          return;
                        }
                        setConfirmActionKey(null);
                        void handleChangePartnerForm(matchingForm.id);
                      }}
                      className={`wf-btn h-8 !rounded-lg px-2.5 text-[10.5px] font-black ${
                        confirmActionKey === 'form:toggle'
                          ? 'wf-btn-danger'
                          : canAffordForm
                            ? 'wf-btn-cyan'
                            : 'wf-btn-slate'
                      }`}
                    >
                      {confirmActionKey === 'form:toggle' ? '确认切换 ₽1,500' : '切换化身 / 灵兽形态'}
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Optional Out-of-Run Hub Evolution Bar */}
          {hubEvoOptions.length > 0 && (
            <div className="mb-2.5 border-b border-[var(--wf-border-card)] pb-2">
              <div className="mb-1 flex items-center justify-between text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                <span>局外进化</span>
                <span className="font-pixel-num text-[color:var(--skin-accent-strong)]">Lv.{activeHubLevel}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {hubEvoOptions.map((opt) => {
                  const targetZh = getSpeciesZh(opt.targetSpeciesId, opt.targetSpeciesId);
                  let label: string;
                  if (opt.kind === 'item' && opt.itemId) {
                    const meta = getEvoItemMeta(opt.itemId);
                    const stock = profile.hubBag?.evoItems?.[opt.itemId] ?? 0;
                    const itemZh = meta?.nameZh ?? opt.itemId;
                    label = opt.eligible ? `进化为 ${targetZh} · ${itemZh}×${stock}` : `${targetZh} · 缺${itemZh}`;
                  } else if (opt.blockedByEverstone) {
                    label = `${targetZh} · 不变之石`;
                  } else if (opt.eligible) {
                    label = `进化为 ${targetZh}`;
                  } else if (opt.requiresFairyMove) {
                    label = `${targetZh} · 需 Lv.15+妖精招`;
                  } else {
                    label = `${targetZh} · 需 Lv.${opt.reqLevel ?? 20}`;
                  }
                  return (
                    <button
                      key={`${opt.kind}-${opt.targetSpeciesId}-${opt.itemId ?? ''}`}
                      type="button"
                      disabled={busy || !opt.eligible}
                      onClick={() => handleHubEvolve(opt.targetSpeciesId, opt.kind === 'item' ? opt.itemId : undefined)}
                      className={`wf-btn h-8 !rounded-lg px-2.5 text-[10.5px] font-black ${
                        opt.eligible ? 'wf-btn-emerald' : 'wf-btn-slate'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── TAB 1: IV (Bakery + Daycare Growth Sync) ── */}
          {tab === 'iv' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--wf-border-card)] pb-2 text-[11px] font-black">
                <div className="flex items-center gap-2.5">
                  <span className="font-pixel-num inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <ItemSprite itemKey="sitrusberry" className="h-4 w-4" />
                    果仓 {berries}
                  </span>
                </div>
                {hasMarket && (
                  <button
                    type="button"
                    disabled={busy || profile.money < TOWN_EMERGENCY_BERRY_PRICE * 3}
                    onClick={handleBuyBerries}
                    aria-label={`+3果 ₽${TOWN_EMERGENCY_BERRY_PRICE * 3}`}
                    className="wf-btn wf-btn-gold h-6 gap-0.5 !rounded-md px-2 text-[10px]"
                  >
                    <span>+3</span>
                    <BerryFlatIcon className="h-3 w-3" />
                    <span>₽{TOWN_EMERGENCY_BERRY_PRICE * 3}</span>
                  </button>
                )}
              </div>

              {(hasGrowth || hasBakery) && (
                <div className="font-pixel-num flex flex-wrap items-center gap-1.5 text-[10px] font-black">
                  {hasGrowth && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[#0f766e] dark:text-[color:var(--skin-accent-light)]">
                      <Sparkles className="h-2.5 w-2.5" />
                      同步 +2 · {charges}/5
                    </span>
                  )}
                  {hasBakery && (
                    <>
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                        <span>+1：{cupcake.berryCost}</span>
                        <BerryFlatIcon className="h-2.5 w-2.5" />
                        <span>/₽{cupcake.moneyCost}</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-[#c45f05] dark:text-amber-300">
                        <span>+5：{pie.berryCost}</span>
                        <BerryFlatIcon className="h-2.5 w-2.5" />
                        <span>/₽{pie.moneyCost}</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[var(--wf-ink-muted)]">
                        <span>-5：{weakenTea.berryCost}</span>
                        <BerryFlatIcon className="h-2.5 w-2.5" />
                        <span>/₽{weakenTea.moneyCost}</span>
                      </span>
                    </>
                  )}
                </div>
              )}

              <div className="divide-y divide-[var(--wf-border-card)]">
                {STAT_IV_ROWS.map(({ key, label }) => {
                  const val = activeMon.ivs[key];
                  const isMax = val >= 31;
                  const canSync = !busy && hasGrowth && charges > 0 && !isMax;
                  const canP1 =
                    !busy && hasBakery && !isMax && berries >= cupcake.berryCost && profile.money >= cupcake.moneyCost;
                  const canP5 =
                    !busy && hasBakery && !isMax && berries >= pie.berryCost && profile.money >= pie.moneyCost;
                  const canM5 =
                    !busy && hasBakery && val > 0 && berries >= weakenTea.berryCost && profile.money >= weakenTea.moneyCost;
                  return (
                    <div key={key} className="flex items-center justify-between gap-2 py-1.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="w-7 shrink-0 text-[11px] font-black text-[var(--wf-ink)]">
                          {label}
                        </span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                          <div
                            className={`h-full rounded-full transition-[width] ${
                              isMax ? 'bg-[#ff9421]' : val >= 25 ? 'bg-[color:var(--skin-accent)]' : 'bg-[#0284c7]'
                            }`}
                            style={{ width: `${Math.round((val / 31) * 100)}%` }}
                          />
                        </div>
                        <span
                          className={`font-pixel-num w-8 shrink-0 text-right text-[11px] font-black ${
                            isMax ? 'text-[#c2410c] dark:text-[#fbbf24]' : 'text-[var(--wf-ink)]'
                          }`}
                        >
                          {isMax ? '31 V' : val}
                        </span>
                      </div>

                      {(hasGrowth || hasBakery) && (
                        <div className="flex shrink-0 items-center gap-1">
                          {!isMax && hasGrowth && charges > 0 && (
                            <button
                              type="button"
                              disabled={!canSync}
                              onClick={() => handleGrowthTrain(key)}
                              title="消耗 1 次培育屋生长同步，该项个体 +2"
                              className={`wf-btn h-7 gap-0.5 !rounded-md px-1.5 text-[10px] ${
                                canSync ? 'wf-btn-cyan' : 'wf-btn-slate'
                              }`}
                            >
                              <Sparkles className="h-2.5 w-2.5" />
                              同步
                            </button>
                          )}
                          {hasBakery && (
                            <>
                              {!isMax && (
                                <>
                                  <button
                                    type="button"
                                    disabled={!canP1}
                                    onClick={() => handleBake(key, 'cupcake')}
                                    className={`wf-btn h-7 !rounded-md px-2 text-[10px] ${
                                      canP1 ? 'wf-btn-emerald' : 'wf-btn-slate'
                                    }`}
                                  >
                                    +1
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canP5}
                                    onClick={() => handleBake(key, 'pie')}
                                    className={`wf-btn h-7 !rounded-md px-2 text-[10px] ${
                                      canP5 ? 'wf-btn-gold' : 'wf-btn-slate'
                                    }`}
                                  >
                                    +5
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                disabled={!canM5}
                                onClick={() => {
                                  if (confirmDropIvKey !== key) {
                                    setConfirmDropIvKey(key);
                                    return;
                                  }
                                  setConfirmDropIvKey(null);
                                  void handleBake(key, 'weaken_tea');
                                }}
                                className={`wf-btn h-7 !rounded-md px-2 text-[10px] ${
                                  confirmDropIvKey === key ? 'wf-btn-danger' : 'wf-btn-slate'
                                }`}
                              >
                                {confirmDropIvKey === key ? '-5?' : '-5'}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!hasBakery && !hasGrowth && (
                <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                  <span>需解锁「烘焙坊」或「成长同步」修改个体</span>
                  {onGoTown && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoTown();
                      }}
                      className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                    >
                      去城镇 →
                    </button>
                  )}
                </div>
              )}

              {showPcActions && releaseRow && (
                <div className="mt-6 flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-4">
                  <span className="text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    永久移出电脑并保留图鉴
                  </span>
                  <ReleaseButton
                    title="确认放生"
                    count={1}
                    label="放生这只宝可梦"
                    disabled={busy}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-rose-400/50 bg-rose-500/8 px-3 text-xs font-black text-[#be123c] transition active:scale-95 dark:text-rose-300"
                    consequence="将从电脑永久放生这只伙伴，保留图鉴记录。此操作不可撤销。"
                    snapshot={[profile.id, profile.safariMons, profile.money, profile.hubBag?.heldItems, profile.hubBag?.evoItems, profile.preferredStarterUid, profile.preferredStarterSpeciesId,
                      profile.preferredDaycarePartnerUid, profile.preferredDaycarePartnerId, activeUid, monUid, tab]}
                    preview={() => (
                      <>
                        <ReleaseMember mon={activeMon} place={pcPosition(releaseRow)} />
                        {isStarter && <p>当前搭档将更换为另一位成员。</p>}
                        {isPartner && <p>这只伙伴将不再担任双打副手。</p>}
                        {activeMon.item && <p>{isReleaseItemPermanent
                          ? '永久道具保留在城镇背包中，其他搭档可继续共用。'
                          : atItemLimit
                            ? '城镇背包中该道具已达 99 件上限，放生后库存不会增加。'
                            : '携带道具退回城镇背包，同类最多存放 99 件。'}</p>}
                      </>
                    )}
                    onConfirm={handleRelease}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>放生这只宝可梦</span>
                  </ReleaseButton>
                </div>
              )}
            </div>
          )}

          {/* ── TAB 2: NATURE & ABILITY ── */}
          {tab === 'nature' && (
            <div className="flex flex-col gap-2.5">
              {!hasTreats ? (
                <div className="flex items-center justify-between gap-2 py-4 text-xs font-bold text-[var(--wf-ink-muted)]">
                  <span>需在「城镇集市」解锁薄荷/特性摊位</span>
                  {onGoTown && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoTown();
                      }}
                      className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                    >
                      去城镇 →
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-black text-[var(--wf-ink)]">薄荷改性格</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAllMints((v) => !v)}
                        className="rounded-md bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[10px] font-black text-[#0369a1] transition hover:opacity-80 dark:text-sky-300"
                      >
                        {showAllMints ? '收起常用 ▴' : `全部 ${NATURE_MINTS_CATALOG.length} 种 ▾`}
                      </button>
                      <span className="font-pixel-num font-black text-[#c2410c] dark:text-[#fbbf24]">
                        ₽{TOWN_MINT_PRICE.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(showAllMints ? NATURE_MINTS_CATALOG : POPULAR_NATURE_MINTS).map((n) => {
                      const isCur = activeMon.nature === n.nature;
                      const mintKey = `mint:${n.nature}`;
                      const isConfirming = confirmActionKey === mintKey;
                      return (
                        <button
                          key={n.nature}
                          type="button"
                          disabled={busy || isCur || profile.money < TOWN_MINT_PRICE}
                          onClick={() => {
                            if (!isConfirming) {
                              setConfirmActionKey(mintKey);
                              return;
                            }
                            setConfirmActionKey(null);
                            void handleCultivate('mint', n.nature);
                          }}
                          className={`h-8 rounded-lg px-2 text-[10.5px] font-black transition ${
                            isCur
                              ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                              : isConfirming
                                ? 'wf-keep-white bg-[#ff9421] text-white'
                                : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink)] disabled:opacity-45'
                          }`}
                        >
                          {isConfirming ? `确认 ${n.shortLabelZh}` : n.shortLabelZh}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col gap-2 border-t border-[var(--wf-border-card)] pt-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-black text-[var(--wf-ink)]">切换特性</span>
                      {hasLockedUniqueAbility ? (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-500/12 px-1.5 py-0.5 text-[9.5px] font-black text-rose-700 dark:text-rose-300">
                          <UniqueIcon rarity={activeMon.uniqueMeta?.rarity ?? 'EXOTIC'} className="h-3 w-3" />
                          特异特性已锁定
                        </span>
                      ) : isCurrentlyHidden && ability0 ? (
                        <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          普特：{getAbilityZh(ability0, ability0)}
                        </span>
                      ) : hiddenAbility ? (
                        <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          梦特：{getAbilityZh(hiddenAbility, hiddenAbility)}
                        </span>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy || !hasAltRegular || profile.money < TOWN_ABILITY_CAPSULE_PRICE}
                        onClick={() => {
                          if (confirmActionKey !== 'capsule') {
                            setConfirmActionKey('capsule');
                            return;
                          }
                          setConfirmActionKey(null);
                          void handleCultivate('capsule');
                        }}
                        className={`wf-btn h-8 !rounded-lg text-[10.5px] ${
                          confirmActionKey === 'capsule'
                            ? 'wf-btn-danger'
                            : hasAltRegular && profile.money >= TOWN_ABILITY_CAPSULE_PRICE
                              ? 'wf-btn-cyan'
                              : 'wf-btn-slate'
                        }`}
                      >
                        {confirmActionKey === 'capsule'
                          ? `确认 ₽${TOWN_ABILITY_CAPSULE_PRICE.toLocaleString()}`
                          : `特性胶囊 ₽${TOWN_ABILITY_CAPSULE_PRICE.toLocaleString()}`}
                      </button>
                      <button
                        type="button"
                        disabled={busy || !canPatch || profile.money < TOWN_ABILITY_PATCH_PRICE}
                        onClick={() => {
                          if (confirmActionKey !== 'patch') {
                            setConfirmActionKey('patch');
                            return;
                          }
                          setConfirmActionKey(null);
                          void handleCultivate('patch');
                        }}
                        className={`wf-btn h-8 !rounded-lg text-[10.5px] ${
                          confirmActionKey === 'patch'
                            ? 'wf-btn-danger'
                            : canPatch && profile.money >= TOWN_ABILITY_PATCH_PRICE
                              ? 'wf-btn-gold'
                              : 'wf-btn-slate'
                        }`}
                      >
                        {confirmActionKey === 'patch'
                          ? `确认 ₽${TOWN_ABILITY_PATCH_PRICE.toLocaleString()}`
                          : `${isCurrentlyHidden ? '切普特膏药' : '梦特膏药'} ₽${TOWN_ABILITY_PATCH_PRICE.toLocaleString()}`}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── TAB 3: MOVES (Current 4 Slots + Free Owned TMs + Free Relearn + Dojo) ── */}
          {tab === 'moves' && (() => {
            const ppUpCount = profile.hubBag?.heals?.['pp-up'] ?? 0;
            return (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-black text-[var(--wf-ink)]">
                  {organizingMoves ? '整理配招' : '起手配招'}
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-pixel-num rounded-full px-2 py-0.5 text-[10px] font-black ${
                      ppUpCount > 0
                        ? 'bg-[#f59e0b]/15 text-[#b45309] dark:text-[#fbbf24]'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                    title="可在城镇药店购买 PP 提升剂，直接用于永久提升招式最大 PP"
                  >
                    PP提升剂 ×{ppUpCount}
                  </span>
                  {isCustomMoves && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (confirmActionKey !== 'moves:reset') {
                          setConfirmActionKey('moves:reset');
                          return;
                        }
                        setConfirmActionKey(null);
                        void handleManageMove('reset');
                      }}
                      className={`inline-flex h-7 items-center gap-0.5 rounded-md px-1.5 text-[10.5px] font-black ${
                        confirmActionKey === 'moves:reset'
                          ? 'bg-rose-500/18 text-[#be123c] dark:text-[#fda4af]'
                          : 'text-[#0369a1] dark:text-sky-300'
                      }`}
                    >
                      <RotateCcw className="h-3 w-3" />
                      {confirmActionKey === 'moves:reset' ? '确认重置' : '默认'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOrganizingMoves((v) => !v);
                      setConfirmDeleteMoveIdx(null);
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
                {[0, 1, 2, 3].map((idx) => {
                  const mv = currentMoves[idx];
                  const ppUps = mv?.ppUps ?? 0;
                  const canBoostPp = Boolean(
                    mv && ppUpCount > 0 && ppUps < 3 && (mv.ppCap ?? mv.pp) > mv.pp
                  );
                  const isSelected = !organizingMoves && slotIdx === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => {
                        if (!organizingMoves) setSlotIdx(idx);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[var(--wf-ink)] transition ${
                        organizingMoves
                          ? 'bg-[var(--wf-seg-bg)]'
                          : isSelected
                            ? 'cursor-pointer bg-[color:var(--skin-accent)]/14 ring-2 ring-[color:var(--skin-accent)]'
                            : 'cursor-pointer bg-[var(--wf-seg-bg)] hover:bg-[var(--wf-seg-bg)]/80'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[11.5px] font-black">
                            {mv ? mv.nameZh : `#${idx + 1} 空位`}
                          </span>
                          {isSelected && (
                            <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/20 px-1 py-0.5 text-[9px] font-black text-[color:var(--skin-accent-ink)]">
                              替换
                            </span>
                          )}
                        </div>
                        {mv && (
                          <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            <TypeBadge type={mv.type} size="xs" iconOnly />
                            <SkyCategoryBadge category={mv.category} size="xs" />
                            {mv.power > 0 && (
                              <span className="font-pixel-num inline-flex items-center gap-0.5 text-[var(--wf-ink)]" title={`威力 ${mv.power}`}>
                                <Zap className="h-2.5 w-2.5 text-[#f59e0b]" aria-label="威力" />
                                {mv.power}
                              </span>
                            )}
                            <span className="font-pixel-num">PP{mv.pp}</span>
                            {ppUps > 0 && (
                              <span className="ml-1 text-[#b45309] dark:text-[#fbbf24]">
                                {ppUps >= 3 ? 'MAX' : `+${ppUps}`}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      {mv && !organizingMoves && canBoostPp && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleUsePpUp(mv);
                          }}
                          title="消耗 1 个 PP 提升剂永久提高最大 PP"
                          className="font-pixel-num h-7 shrink-0 rounded bg-[#ff9421]/18 px-2 text-[10px] font-black text-[#c45f05] hover:bg-[#ff9421]/30 dark:text-[#fbbf24]"
                        >
                          +PP
                        </button>
                      )}
                      {mv && organizingMoves && (
                        <div className="flex shrink-0 items-center gap-2">
                          {idx > 1 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleManageMove('reorder', idx, 0);
                              }}
                              className="wf-btn wf-btn-slate h-9 min-w-[48px] !rounded-lg px-2 text-[11px]"
                              aria-label="置顶"
                            >
                              置顶
                            </button>
                          )}
                          {idx > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleManageMove('reorder', idx, idx - 1);
                              }}
                              className="wf-btn wf-btn-slate h-9 min-w-[48px] gap-0.5 !rounded-lg px-2 text-[11px]"
                              aria-label="上移"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                              上移
                            </button>
                          )}
                          {currentMoves.length > 1 &&
                            (confirmDeleteMoveIdx === idx ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteMoveIdx(null);
                                  void handleManageMove('delete', idx);
                                }}
                                className="wf-btn wf-btn-danger h-9 min-w-[56px] !rounded-lg px-2.5 text-[11px]"
                              >
                                确认删
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteMoveIdx(idx);
                                }}
                                className="wf-btn wf-btn-slate h-9 min-w-[48px] !rounded-lg px-2 text-[11px] !text-[#be123c] dark:!text-rose-300"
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

              {/* Search & Source Filter (wraps cleanly on 360px portrait) */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
                <WfSearchInput
                  value={moveQuery}
                  onChange={setMoveQuery}
                  placeholder="搜招式名称…"
                  className="min-w-[120px] flex-1"
                  inputClassName="h-7 text-[11px]"
                />
                <div className="flex shrink-0 items-center gap-1">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'free', label: `免费 ${freeMoveCount}` },
                    { id: 'tm', label: `TM ${tmMoveCount}` },
                    { id: 'egg', label: '蛋招' },
                    { id: 'tutor', label: '教学' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMoveFilter(f.id)}
                    className={`h-7 shrink-0 rounded-lg px-2 text-[10px] font-black ${
                      moveFilter === f.id
                        ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                </div>
              </div>

              {!hasDojo && (
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  <span>升级与已购TM免费 · 建「招式道场」解锁蛋招与教学</span>
                  {onGoTown && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoTown();
                      }}
                      className="shrink-0 font-black text-[#c2410c] dark:text-[#fbbf24]"
                    >
                      去建 →
                    </button>
                  )}
                </div>
              )}

              <div className="divide-y divide-[var(--wf-border-card)]">
                {loadingMoves ? (
                  <WfEmptyState size="sm">加载可学招式中…</WfEmptyState>
                ) : filteredMoves.length === 0 ? (
                  <WfEmptyState size="sm">暂无符合条件的可学招式</WfEmptyState>
                ) : (
                  filteredMoves.map((mv) => {
                    const lockedByDojo = mv.requiresDojo && !hasDojo;
                    const canAfford = mv.price === 0 || profile.money >= mv.price;
                    const badgeLabel =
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
                              : '升级';
                    return (
                      <MoveOptionRow
                        key={mv.id}
                        nameZh={mv.nameZh}
                        badge={
                          mv.source === 'unique' ? (
                            <UniqueBadge
                              rarity={activeMon.uniqueMeta?.rarity ?? 'EXOTIC'}
                              iconOnly
                              compact
                            />
                          ) : (
                            <span
                              className={`shrink-0 rounded px-1 text-[9px] font-black ${
                                mv.price === 0
                                  ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)]'
                                  : 'bg-[#0284c7]/12 text-[#0369a1] dark:text-sky-400'
                              }`}
                            >
                              {badgeLabel}
                            </span>
                          )
                        }
                        type={mv.type}
                        category={mv.category}
                        power={mv.power}
                        action={
                          <button
                            type="button"
                            disabled={busy || lockedByDojo || !canAfford}
                            onClick={() => handleTeachMove(mv)}
                            className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                              lockedByDojo
                                ? 'wf-btn-slate'
                                : mv.price === 0
                                  ? 'wf-btn-emerald'
                                  : canAfford
                                    ? 'wf-btn-cyan'
                                    : 'wf-btn-slate'
                            }`}
                          >
                            {lockedByDojo ? '需道场' : mv.price === 0 ? '免费' : `₽${mv.price}`}
                          </button>
                        }
                      />
                    );
                  })
                )}
              </div>
            </div>
            );
          })()}

          {/* ── TAB 4: HELD ITEM (Equip / Unequip / 1-Tap Transfer from Other Partners) ── */}
          {tab === 'item' && (
            <div className="flex flex-col gap-2">
              {activeMon.item && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5 font-black text-[#c2410c] dark:text-[#fbbf24]">
                      <ItemSprite itemKey={activeMon.item} className="h-5 w-5 shrink-0" />
                      <span className="truncate">{getHeldItemZh(activeMon.item)}</span>
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleEquipItem('')}
                      className="wf-btn wf-btn-danger h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                    >
                      卸下
                    </button>
                  </div>
                  <div className="border-b border-[var(--wf-border-card)]" />
                </div>
              )}

              {(totalBagHeldCount + otherPartnerItems.length > 6 || itemQuery) && (
                <WfSearchInput
                  value={itemQuery}
                  onChange={setItemQuery}
                  placeholder="搜携带道具名称…"
                  inputClassName="h-7 text-[11px]"
                />
              )}

              <div className="divide-y divide-[var(--wf-border-card)]">
                {hubHeldEntries.map((it) => {
                  const activeItemKey = activeMon.item
                    ? (getHeldItemMeta(activeMon.item)?.id ?? activeMon.item.toLowerCase().replace(/[^a-z0-9]/g, ''))
                    : '';
                  const alreadyEquipped = Boolean(activeItemKey && activeItemKey === it.key);
                  return (
                    <div key={it.key} className="flex items-center justify-between gap-2 py-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <ItemSprite itemKey={it.key} className="h-6 w-6 shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                            <span className="truncate">{it.nameZh}</span>
                            {it.isPermanent ? (
                              (() => {
                                const sharedCount = pcMons.filter((pm) => {
                                  if (!pm.item) return false;
                                  const pmKey =
                                    getHeldItemMeta(pm.item)?.id ??
                                    pm.item.toLowerCase().replace(/[^a-z0-9]/g, '');
                                  return pmKey === it.key;
                                }).length;
                                return (
                                  <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/15 px-1 text-[9px] font-black text-[color:var(--skin-accent-ink)]">
                                    {sharedCount > 0 ? `永久 · ${sharedCount}只共用` : '永久'}
                                  </span>
                                );
                              })()
                            ) : (
                              <span className="font-pixel-num shrink-0 text-[10px] text-[color:var(--skin-accent-strong)]">
                                ×{it.qty}
                              </span>
                            )}
                          </div>
                          {it.descZh && (
                            <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              {it.descZh}
                            </div>
                          )}
                        </div>
                      </div>
                      {alreadyEquipped ? (
                        <span className="shrink-0 rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                          已装备
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleEquipItem(it.key)}
                          className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                        >
                          装备
                        </button>
                      )}
                    </div>
                  );
                })}

                {otherPartnerItems.map((it) => (
                  <div
                    key={`${it.fromMon.uid}-${it.itemKey}`}
                    className="flex items-center justify-between gap-2 py-1.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <ItemSprite itemKey={it.itemKey} className="h-6 w-6 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                          <span className="truncate">{it.nameZh}</span>
                          <span className="shrink-0 rounded bg-[#ff9421]/15 px-1 text-[9px] font-black text-[#c2410c] dark:text-[#fbbf24]">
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
                      disabled={busy}
                      onClick={() => handleEquipItem(it.itemKey, it.fromMon.uid)}
                      className="wf-btn wf-btn-cyan h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                    >
                      转装
                    </button>
                  </div>
                ))}

                {hubHeldEntries.length === 0 && otherPartnerItems.length === 0 && (
                  <div className="flex flex-col items-center gap-2 py-4 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    <span>局外背包暂无携带物</span>
                    {onGoTown && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onGoTown();
                        }}
                        className="wf-btn wf-btn-gold h-7 !rounded-lg px-3 text-[10.5px]"
                      >
                        去城镇商店采购 →
                      </button>
                    )}
                  </div>
                )}
              </div>

              {(() => {
                const effTera = activeMon.teraType || effectiveTypes[0] || dex?.types?.[0] || 'Normal';
                const hasGmax = Boolean(
                  activeMon.gigantamax || profile.unlockedGmaxSpeciesIds?.includes(activeMon.speciesId)
                );
                const canGmax = GMAX_CAPABLE_SPECIES.has(activeMon.speciesId);
                const teraLocked = activeMon.speciesId === 'terapagos' || activeMon.speciesId.startsWith('ogerpon');
                if (hubGimmickConsumables.length === 0 && !activeMon.teraType && !hasGmax) return null;
                return (
                  <div className="mt-1 flex flex-col gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-black text-[var(--wf-ink-muted)]">机制培养（太晶 / 超极巨）</span>
                      <div className="flex items-center gap-1.5">
                        <TypeBadge type={effTera} size="xs" />
                        {hasGmax && (
                          <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-black text-rose-600 dark:text-rose-400">
                            超极巨因子
                          </span>
                        )}
                      </div>
                    </div>
                    {hubGimmickConsumables.length > 0 && (
                      <div className="divide-y divide-[var(--wf-border-card)]">
                        {hubGimmickConsumables.map((it) => {
                          const disabled =
                            busy ||
                            (it.kind === 'tera_shard' && (teraLocked || effTera === it.teraType)) ||
                            (it.kind === 'max_mushrooms' && (!canGmax || hasGmax));
                          return (
                            <div key={it.id} className="flex items-center justify-between gap-2 py-1.5">
                              <div className="flex min-w-0 items-center gap-2">
                                <ItemSprite itemKey={it.id} className="h-6 w-6 shrink-0" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                                    <span className="truncate">{it.nameZh}</span>
                                    <span className="font-pixel-num shrink-0 text-[10px] text-[color:var(--skin-accent-strong)]">
                                      ×{it.qty}
                                    </span>
                                  </div>
                                  <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                                    {it.descZh}
                                  </div>
                                </div>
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
                                  ? hasGmax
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
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Optional PC Box Footer Actions (Set Starter / 2nd Partner only; Release moved into IV tab bottom) */}
        {showPcActions && (
          <div className="mt-2.5 flex flex-col gap-1.5 border-t border-[var(--wf-border-card)] pt-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy || isStarter}
                  onClick={() => handleSelectRole('starter', activeMon.speciesId)}
                  className={`wf-btn h-9 flex-1 gap-1 text-xs ${
                    isStarter ? 'wf-btn-slate' : 'wf-btn-gold'
                  }`}
                >
                  {isStarter ? <Check className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />}
                  <span>{isStarter ? '当前搭档' : '设为搭档'}</span>
                </button>
                {hasDoublesPartnerSlot && (
                  <button
                    type="button"
                    disabled={busy || isStarter}
                    onClick={() =>
                      handleSelectRole('partner', isPartner ? '' : activeMon.speciesId)
                    }
                    className={`wf-btn h-9 flex-1 text-xs ${
                      isPartner ? 'wf-btn-slate' : 'wf-btn-cyan'
                    }`}
                  >
                    {isPartner ? '取消双打副手' : '设为双打副手'}
                  </button>
                )}
              </div>
          </div>
        )}
    </WfModal>
  );
}
