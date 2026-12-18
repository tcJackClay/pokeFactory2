import { useEffect, useMemo, useState } from 'react';
import {
  getAbilityZh,
  getCategoryZh,
  getNatureZh,
  getSpeciesZh,
} from '@rogue/assets';
import { getDexSpeciesById } from '@rogue/battle-adapter';
import {
  BAKERY_TREATS_CATALOG,
  FORM_CHANGE_ITEMS_CATALOG,
  getHeldItemMeta,
  getHeldItemZh,
  getMaxStartPartners,
  hasHubUpgrade,
  isTownDistrictUnlocked,
  TOWN_ABILITY_CAPSULE_PRICE,
  TOWN_ABILITY_PATCH_PRICE,
  TOWN_EMERGENCY_BERRY_PRICE,
  TOWN_MINT_PRICE,
} from '@rogue/core';
import type { BakeryTreatId, PlayerProfile, SafariMonRecord, StatBlock } from '@rogue/shared';
import { ArrowUp, Check, RotateCcw, Sparkles, Star, Trash2, Volume2, X } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { TypeBadge } from './TypeBadge';
import { WfSegment } from './WfUi';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';

export type CultivationTab = 'iv' | 'nature' | 'moves' | 'item';

interface LegalDojoMove {
  id: string;
  nameZh: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  price: number;
  source: 'owned_tm' | 'level' | 'tm' | 'egg' | 'tutor';
  requiresDojo: boolean;
}

interface CurrentMoveSlot {
  id: string;
  nameZh: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  pp: number;
}

const IV_ROWS: Array<{ key: keyof StatBlock; label: string }> = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '攻击' },
  { key: 'def', label: '防御' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速度' },
];

const POPULAR_NATURES = [
  { id: 'Adamant', label: '固执(+攻-特)' },
  { id: 'Jolly', label: '爽朗(+速-特)' },
  { id: 'Modest', label: '内敛(+特-攻)' },
  { id: 'Timid', label: '胆小(+速-攻)' },
  { id: 'Bold', label: '大胆(+防-攻)' },
  { id: 'Calm', label: '温和(+特防-攻)' },
  { id: 'Impish', label: '淘气(+防-特)' },
  { id: 'Careful', label: '慎重(+特防-特)' },
] as const;

function getIvTotal(ivs: StatBlock): number {
  return ivs.hp + ivs.atk + ivs.def + ivs.spa + ivs.spd + ivs.spe;
}

export interface PartnerCultivationSheetProps {
  profile: PlayerProfile;
  monUid: string;
  initialTab?: CultivationTab;
  showPcActions?: boolean;
  allowPartnerSwitch?: boolean;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onClose: () => void;
  onGoTown?: () => void;
}

export function PartnerCultivationSheet({
  profile,
  monUid,
  initialTab = 'iv',
  showPcActions = false,
  allowPartnerSwitch = false,
  onProfileUpdated,
  onClose,
  onGoTown,
}: PartnerCultivationSheetProps) {
  const pcMons = profile.safariMons ?? [];
  const [activeUid, setActiveUid] = useState(monUid);
  const [tab, setTab] = useState<CultivationTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [confirmRelease, setConfirmRelease] = useState(false);

  // Move tab state
  const [slotIdx, setSlotIdx] = useState(0);
  const [moveQuery, setMoveQuery] = useState('');
  const [moveFilter, setMoveFilter] = useState<'all' | 'free' | 'egg' | 'tutor'>('all');
  const [legalMoves, setLegalMoves] = useState<LegalDojoMove[]>([]);
  const [currentMoves, setCurrentMoves] = useState<CurrentMoveSlot[]>([]);
  const [isCustomMoves, setIsCustomMoves] = useState(false);
  const [loadingMoves, setLoadingMoves] = useState(false);

  // Item tab state
  const [itemQuery, setItemQuery] = useState('');

  useEffect(() => {
    setActiveUid(monUid);
  }, [monUid]);

  const activeMon: SafariMonRecord | undefined = useMemo(
    () => pcMons.find((m) => m.uid === activeUid) ?? pcMons.find((m) => m.uid === monUid) ?? pcMons[0],
    [pcMons, activeUid, monUid]
  );

  const dex = activeMon ? getDexSpeciesById(activeMon.speciesId) : null;
  const hasMarket = isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, 'market');
  const hasBakery = hasHubUpgrade(profile.hubUpgrades, 'town_market_bakery');
  const hasTreats = hasHubUpgrade(profile.hubUpgrades, 'town_market_treats');
  const hasGrowth = hasHubUpgrade(profile.hubUpgrades, 'town_daycare_exp');
  const hasDojo = hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner');
  const hasDaycarePartner = getMaxStartPartners(profile.townDistricts, profile.hubUpgrades) >= 2;

  const preferredStarter = profile.preferredStarterSpeciesId ?? pcMons[0]?.speciesId;
  const preferredPartner = profile.preferredDaycarePartnerId;
  const isStarter = Boolean(activeMon && preferredStarter === activeMon.speciesId);
  const isPartner = Boolean(activeMon && preferredPartner === activeMon.speciesId);
  const canRelease = Boolean(activeMon && pcMons.length > 1 && !activeMon.uid.startsWith('legacy-'));

  const berries = profile.hubBerries ?? 0;
  const charges = profile.daycareGrowthCharges ?? 0;
  const cupcake = BAKERY_TREATS_CATALOG[0];
  const pie = BAKERY_TREATS_CATALOG[1];
  const weakenTea = BAKERY_TREATS_CATALOG[2];

  // Fetch legal moves & current move details when opening Moves tab or switching Pokémon
  useEffect(() => {
    if (!activeMon || tab !== 'moves') return;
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
          if (Array.isArray(data.moves)) setLegalMoves(data.moves);
          if (Array.isArray(data.currentMoves)) {
            setCurrentMoves(data.currentMoves);
            setSlotIdx((prev) => Math.min(prev, Math.max(0, data.currentMoves!.length - 1)));
          }
          setIsCustomMoves(Boolean(data.isCustomMoves));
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
    tab,
    profile.hubUpgrades?.length,
    profile.hubBag?.tms?.length,
  ]);

  const filteredMoves = useMemo(() => {
    const curSet = new Set(currentMoves.map((m) => m.id));
    const kw = moveQuery.trim().toLowerCase();
    return legalMoves.filter((m) => {
      if (curSet.has(m.id)) return false;
      if (moveFilter === 'free' && m.price > 0) return false;
      if (moveFilter === 'egg' && m.source !== 'egg') return false;
      if (moveFilter === 'tutor' && m.source !== 'tutor' && m.source !== 'tm') return false;
      if (!kw) return true;
      return m.nameZh.toLowerCase().includes(kw) || m.id.includes(kw);
    });
  }, [legalMoves, currentMoves, moveFilter, moveQuery]);

  const freeMoveCount = useMemo(() => {
    const curSet = new Set(currentMoves.map((m) => m.id));
    return legalMoves.filter((m) => !curSet.has(m.id) && m.price === 0).length;
  }, [legalMoves, currentMoves]);

  // Held items in Hub Bag & on other PC partners
  const hubHeldEntries = useMemo(() => {
    const kw = itemQuery.trim().toLowerCase();
    return Object.entries(profile.hubBag?.heldItems ?? {})
      .filter(([, qty]) => qty > 0)
      .map(([key, qty]) => {
        const meta = getHeldItemMeta(key);
        return {
          key,
          qty,
          nameZh: meta?.nameZh ?? getHeldItemZh(key),
          descZh: meta?.descZh ?? '',
        };
      })
      .filter((it) => !kw || it.nameZh.toLowerCase().includes(kw) || it.key.includes(kw));
  }, [profile.hubBag?.heldItems, itemQuery]);

  const otherPartnerItems = useMemo(() => {
    if (!activeMon) return [];
    const kw = itemQuery.trim().toLowerCase();
    return pcMons
      .filter((m) => m.uid !== activeMon.uid && Boolean(m.item))
      .map((m) => {
        const meta = getHeldItemMeta(m.item!);
        return {
          fromMon: m,
          itemKey: meta?.id ?? m.item!,
          nameZh: meta?.nameZh ?? getHeldItemZh(m.item!),
          descZh: meta?.descZh ?? '',
          ownerNameZh: getSpeciesZh(m.speciesId, m.name),
        };
      })
      .filter(
        (it) =>
          !kw ||
          it.nameZh.toLowerCase().includes(kw) ||
          it.ownerNameZh.toLowerCase().includes(kw) ||
          it.itemKey.includes(kw)
      );
  }, [pcMons, activeMon, itemQuery]);

  const totalBagHeldCount = useMemo(
    () => Object.values(profile.hubBag?.heldItems ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0),
    [profile.hubBag?.heldItems]
  );

  if (!activeMon) return null;

  const ivTotal = getIvTotal(activeMon.ivs);
  const regulars = dex
    ? ([dex.abilities?.['0'], dex.abilities?.['1']].filter(Boolean) as string[])
    : [];
  const hasAltRegular = regulars.some((ab) => ab !== activeMon.ability);
  const hiddenAbility = dex?.abilities?.['H'];
  const canPatch = Boolean(hiddenAbility && activeMon.ability !== hiddenAbility);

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
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '烘焙失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      const statLabel = IV_ROWS.find((r) => r.key === stat)?.label ?? stat;
      const tMeta = BAKERY_TREATS_CATALOG.find((t) => t.id === treatId);
      const delta = tMeta?.deltaIv ?? 0;
      showMsg('ok', `${statLabel} ${delta > 0 ? `+${delta}` : delta} IV`);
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
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '特训失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      const statLabel = IV_ROWS.find((r) => r.key === stat)?.label ?? stat;
      showMsg('ok', `${statLabel} +2 IV`);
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
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '购买失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      showMsg('ok', '树果 +3');
    } finally {
      setBusy(false);
    }
  };

  const handleCultivate = async (action: 'mint' | 'capsule' | 'patch', nature?: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/cultivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, action, nature }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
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
            ? '已觉醒隐藏特性！'
            : '已切换普通特性！'
      );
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
      const data = (await res.json()) as {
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
      setIsCustomMoves(Boolean(data.isCustomMoves ?? true));
      showMsg('ok', `已配招「${mv.nameZh}」`);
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
      const data = (await res.json()) as {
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
      setIsCustomMoves(Boolean(data.isCustomMoves));
      if (action === 'reset') showMsg('ok', '已恢复默认配招');
      else if (action === 'delete') showMsg('ok', '已遗忘招式');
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
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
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
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '形态切换失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      showMsg('ok', '已完成形态切换！');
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
        body: JSON.stringify({ role, speciesId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '设置失败');
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      showMsg('ok', role === 'starter' ? '已设为冒险搭档' : speciesId ? '已设为同行搭档' : '已取消同行搭档');
    } finally {
      setBusy(false);
    }
  };

  const handleRelease = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/pc-release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: activeMon.uid }),
      });
      const data = (await res.json()) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        showMsg('err', data.error || '放生失败');
        return;
      }
      onProfileUpdated(data.profile);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/55 p-2.5 backdrop-blur-[2px] md:items-center"
      onClick={onClose}
    >
      <div
        className="wf-panel flex max-h-[86vh] w-full max-w-[420px] flex-col overflow-hidden p-3.5 text-[var(--wf-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Bare Sprite + Name + Meta + Cry/Close */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <PokemonSprite
              speciesId={activeMon.speciesId}
              dexNum={activeMon.dexNum || undefined}
              shiny={activeMon.shiny}
              variant="sky-gen9"
              className="h-14 w-14 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <ItemSprite itemKey={activeMon.pokeball || 'poke-ball'} className="h-4 w-4 shrink-0" />
                <h3 className="inline-flex min-w-0 items-center gap-1 truncate text-base font-black text-[var(--wf-ink)]">
                  {activeMon.shiny && <ShinyIcon className="h-4 w-4 shrink-0" pulse />}
                  <span className="truncate">{getSpeciesZh(activeMon.speciesId, activeMon.name)}</span>
                </h3>
                {activeMon.dexNum > 0 && (
                  <span className="font-pixel-num shrink-0 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                    #{String(activeMon.dexNum).padStart(3, '0')}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                {(dex?.types ?? []).map((t) => (
                  <TypeBadge key={t} type={t} size="xs" />
                ))}
                <span>{getNatureZh(activeMon.nature)}</span>
                {activeMon.ability && (
                  <>
                    <span>·</span>
                    <span>{getAbilityZh(activeMon.ability, activeMon.ability)}</span>
                  </>
                )}
                <span>·</span>
                <span className="font-pixel-num font-black text-[#e0760c]">IV {ivTotal}</span>
              </div>
              {activeMon.item && (
                <div className="mt-0.5 flex items-center gap-1 text-[10.5px] font-black text-[#128a7e]">
                  <ItemSprite itemKey={activeMon.item} className="h-4 w-4 shrink-0" />
                  <span className="truncate">{getHeldItemZh(activeMon.item)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => battleAudio.playCry(activeMon.speciesId)}
              className="wf-btn wf-btn-cyan h-8 w-8 !rounded-lg p-0"
              aria-label="播放叫声"
            >
              <Volume2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="wf-btn wf-btn-slate h-8 w-8 !rounded-lg p-0"
              aria-label="关闭"
            >
              <X className="h-4 w-4" />
            </button>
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
                  setConfirmRelease(false);
                }}
                className={`flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[10.5px] font-black ${
                  activeMon.uid === m.uid
                    ? 'wf-keep-white bg-[#1fc3b3] text-white'
                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                }`}
              >
                <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} shiny={m.shiny} variant="gen5" className="h-5 w-5" />
                <span>{getSpeciesZh(m.speciesId, m.name)}</span>
              </button>
            ))}
          </div>
        )}

        {/* Optional Out-of-Run Form Changer Bar (Rotom, Deoxys, Shaymin, Genies, Hoopa, Oricorio, Kyurem, Necrozma, Zygarde, Calyrex) */}
        {(() => {
          const matchingForm = FORM_CHANGE_ITEMS_CATALOG.find((f) =>
            f.baseSpeciesIds.includes(activeMon.speciesId)
          );
          if (!matchingForm) return null;
          const canAffordForm = profile.money >= 1500;
          return (
            <div className="mt-2 border-t border-[var(--wf-border-card)] pt-2">
              <div className="mb-1 flex items-center justify-between text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                <span>形态切换 · {matchingForm.nameZh}</span>
                <span className="font-pixel-num text-[#128a7e]">₽1,500</span>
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
                    return (
                      <button
                        key={tf.speciesId}
                        type="button"
                        disabled={busy || activeForm || !canAffordForm}
                        onClick={() => handleChangePartnerForm(matchingForm.id, tf.speciesId)}
                        className={`wf-btn h-7 !rounded-lg px-2 text-[10.5px] font-black ${
                          activeForm ? 'wf-btn-emerald' : canAffordForm ? 'wf-btn-cyan' : 'wf-btn-slate'
                        }`}
                      >
                        {activeForm ? `✓ ${tf.labelZh}` : tf.labelZh}
                      </button>
                    );
                  })
                ) : (
                  <button
                    type="button"
                    disabled={busy || !canAffordForm}
                    onClick={() => handleChangePartnerForm(matchingForm.id)}
                    className={`wf-btn h-7 !rounded-lg px-2.5 text-[10.5px] font-black ${
                      canAffordForm ? 'wf-btn-cyan' : 'wf-btn-slate'
                    }`}
                  >
                    切换化身 / 灵兽形态
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* 4-Tab Unified Cultivation Bar */}
        <div className="mt-2.5">
          <WfSegment
            size="sm"
            value={tab}
            onChange={(next) => {
              setTab(next);
              setNotice(null);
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
          <div
            className={`mt-2 rounded-lg px-2.5 py-1 text-center text-[11px] font-black ${
              notice.tone === 'ok'
                ? 'bg-[#1fc3b3]/15 text-[#128a7e]'
                : 'bg-rose-500/15 text-[#be123c]'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Scrollable Tab Body */}
        <div className="mt-2.5 flex-1 overflow-y-auto pr-0.5">
          {/* ── TAB 1: IV (Bakery + Daycare Growth Sync) ── */}
          {tab === 'iv' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--wf-border-card)] pb-2 text-[11px] font-black">
                <div className="flex items-center gap-2.5">
                  <span className="font-pixel-num inline-flex items-center gap-1 text-emerald-600">
                    <ItemSprite itemKey="sitrusberry" className="h-4 w-4" />
                    果仓 {berries}
                  </span>
                  {hasGrowth && (
                    <span className="font-pixel-num inline-flex items-center gap-0.5 text-[#128a7e]">
                      <Sparkles className="h-3.5 w-3.5" />
                      同步 {charges}/5
                    </span>
                  )}
                </div>
                {hasMarket && (
                  <button
                    type="button"
                    disabled={busy || profile.money < TOWN_EMERGENCY_BERRY_PRICE * 3}
                    onClick={handleBuyBerries}
                    className="wf-btn wf-btn-gold h-6 !rounded-md px-2 text-[10px]"
                  >
                    +3果 ₽{TOWN_EMERGENCY_BERRY_PRICE * 3}
                  </button>
                )}
              </div>

              {hasBakery && (
                <div className="font-pixel-num flex items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  <span>+1：{cupcake.berryCost}果/₽{cupcake.moneyCost}</span>
                  <span>+5：{pie.berryCost}果/₽{pie.moneyCost}</span>
                  <span>-5：{weakenTea.berryCost}果/₽{weakenTea.moneyCost}</span>
                </div>
              )}

              <div className="divide-y divide-[var(--wf-border-card)]">
                {IV_ROWS.map(({ key, label }) => {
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
                              isMax ? 'bg-[#ff9421]' : val >= 25 ? 'bg-[#1fc3b3]' : 'bg-[#0284c7]'
                            }`}
                            style={{ width: `${Math.round((val / 31) * 100)}%` }}
                          />
                        </div>
                        <span
                          className={`font-pixel-num w-8 shrink-0 text-right text-[11px] font-black ${
                            isMax ? 'text-[#e0760c]' : 'text-[var(--wf-ink)]'
                          }`}
                        >
                          {isMax ? '31 V' : val}
                        </span>
                      </div>

                      {(hasGrowth || hasBakery) && (
                        <div className="flex shrink-0 items-center gap-1">
                          {hasGrowth && charges > 0 && (
                            <button
                              type="button"
                              disabled={!canSync}
                              onClick={() => handleGrowthTrain(key)}
                              className={`wf-btn h-6 !rounded-md px-1.5 text-[10px] ${
                                canSync ? 'wf-btn-cyan' : 'wf-btn-slate'
                              }`}
                            >
                              +2
                            </button>
                          )}
                          {hasBakery && (
                            <>
                              <button
                                type="button"
                                disabled={!canP1}
                                onClick={() => handleBake(key, 'cupcake')}
                                className={`wf-btn h-6 !rounded-md px-1.5 text-[10px] ${
                                  canP1 ? 'wf-btn-emerald' : 'wf-btn-slate'
                                }`}
                              >
                                +1
                              </button>
                              <button
                                type="button"
                                disabled={!canP5}
                                onClick={() => handleBake(key, 'pie')}
                                className={`wf-btn h-6 !rounded-md px-1.5 text-[10px] ${
                                  canP5 ? 'wf-btn-gold' : 'wf-btn-slate'
                                }`}
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                disabled={!canM5}
                                onClick={() => handleBake(key, 'weaken_tea')}
                                className="wf-btn wf-btn-slate h-6 !rounded-md px-1.5 text-[10px]"
                              >
                                -5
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
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-black text-[var(--wf-ink)]">
                      薄荷改性格 · 当前「{getNatureZh(activeMon.nature)}」
                    </span>
                    <span className="font-pixel-num font-black text-[#e0760c]">
                      ₽{TOWN_MINT_PRICE.toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {POPULAR_NATURES.map((n) => {
                      const isCur = activeMon.nature === n.id;
                      return (
                        <button
                          key={n.id}
                          type="button"
                          disabled={busy || isCur || profile.money < TOWN_MINT_PRICE}
                          onClick={() => handleCultivate('mint', n.id)}
                          className={`h-8 rounded-lg px-2 text-[10.5px] font-black transition ${
                            isCur
                              ? 'wf-keep-white bg-[#1fc3b3] text-white'
                              : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink)] disabled:opacity-45'
                          }`}
                        >
                          {n.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col gap-2 border-t border-[var(--wf-border-card)] pt-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-black text-[var(--wf-ink)]">
                        当前特性：{getAbilityZh(activeMon.ability, activeMon.ability || '未知')}
                      </span>
                      {hiddenAbility && (
                        <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          梦特：{getAbilityZh(hiddenAbility, hiddenAbility)}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy || !hasAltRegular || profile.money < TOWN_ABILITY_CAPSULE_PRICE}
                        onClick={() => handleCultivate('capsule')}
                        className={`wf-btn h-8 !rounded-lg text-[10.5px] ${
                          hasAltRegular && profile.money >= TOWN_ABILITY_CAPSULE_PRICE
                            ? 'wf-btn-cyan'
                            : 'wf-btn-slate'
                        }`}
                      >
                        特性胶囊 ₽{TOWN_ABILITY_CAPSULE_PRICE.toLocaleString()}
                      </button>
                      <button
                        type="button"
                        disabled={busy || !canPatch || profile.money < TOWN_ABILITY_PATCH_PRICE}
                        onClick={() => handleCultivate('patch')}
                        className={`wf-btn h-8 !rounded-lg text-[10.5px] ${
                          canPatch && profile.money >= TOWN_ABILITY_PATCH_PRICE
                            ? 'wf-btn-gold'
                            : 'wf-btn-slate'
                        }`}
                      >
                        梦特膏药 ₽{TOWN_ABILITY_PATCH_PRICE.toLocaleString()}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── TAB 3: MOVES (Current 4 Slots + Free Owned TMs + Free Relearn + Dojo) ── */}
          {tab === 'moves' && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-black text-[var(--wf-ink)]">
                  起手配招（点选要替换的槽位）
                </span>
                {isCustomMoves && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleManageMove('reset')}
                    className="inline-flex items-center gap-0.5 text-[10.5px] font-black text-[#0284c7]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    恢复默认
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {[0, 1, 2, 3].map((idx) => {
                  const mv = currentMoves[idx];
                  const selectedSlot = slotIdx === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => setSlotIdx(idx)}
                      className={`flex cursor-pointer items-center justify-between gap-1 rounded-lg px-2 py-1.5 transition ${
                        selectedSlot
                          ? 'bg-[#0284c7]/15 text-[#0284c7] ring-1 ring-[#0284c7]'
                          : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-black">
                          {mv ? mv.nameZh : `槽${idx + 1} 空`}
                        </div>
                        {mv && (
                          <div className="truncate text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                            {getCategoryZh(mv.category)}
                            {mv.power > 0 ? ` · 威${mv.power}` : ''}
                          </div>
                        )}
                      </div>
                      {mv && (
                        <div className="flex shrink-0 items-center gap-0.5">
                          {idx > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleManageMove('reorder', idx, idx - 1);
                              }}
                              className="flex h-5 w-5 items-center justify-center rounded text-[var(--wf-ink-muted)] hover:bg-black/10"
                              aria-label="上移"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                          )}
                          {currentMoves.length > 1 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleManageMove('delete', idx);
                              }}
                              className="flex h-5 w-5 items-center justify-center rounded text-[#be123c] hover:bg-rose-500/15"
                              aria-label="遗忘"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Search & Source Filter */}
              <div className="flex items-center gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
                <input
                  type="search"
                  value={moveQuery}
                  onChange={(e) => setMoveQuery(e.target.value)}
                  placeholder="搜招式名称…"
                  className="h-7 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2 text-[11px] font-bold text-[var(--wf-ink)] outline-none focus:border-[#1fc3b3]"
                />
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'free', label: `免费(${freeMoveCount})` },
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
                        ? 'wf-keep-white bg-[#1fc3b3] text-white'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {!hasDojo && (
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  <span>已购永久 TM 与回忆招式免费学；建「招式道场」开放蛋招/教学</span>
                  {onGoTown && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoTown();
                      }}
                      className="shrink-0 font-black text-[#e0760c]"
                    >
                      去建 →
                    </button>
                  )}
                </div>
              )}

              <div className="max-h-48 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
                {loadingMoves ? (
                  <div className="py-4 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    加载可学招式中…
                  </div>
                ) : filteredMoves.length === 0 ? (
                  <div className="py-4 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    暂无符合条件的可学招式
                  </div>
                ) : (
                  filteredMoves.map((mv) => {
                    const lockedByDojo = mv.requiresDojo && !hasDojo;
                    const canAfford = mv.price === 0 || profile.money >= mv.price;
                    const badgeLabel =
                      mv.source === 'owned_tm'
                        ? '永久TM'
                        : mv.source === 'egg'
                          ? '蛋招'
                          : mv.source === 'tutor'
                            ? '教学'
                            : mv.source === 'tm'
                              ? 'TM'
                              : mv.price === 0
                                ? '回忆'
                                : '升级';
                    return (
                      <div key={mv.id} className="flex items-center justify-between gap-2 py-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
                            <span className="truncate">{mv.nameZh}</span>
                            <span
                              className={`shrink-0 rounded px-1 text-[9px] font-black ${
                                mv.price === 0
                                  ? 'bg-[#1fc3b3]/15 text-[#128a7e]'
                                  : 'bg-[#0284c7]/12 text-[#0284c7]'
                              }`}
                            >
                              {badgeLabel}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            <TypeBadge type={mv.type} size="xs" />
                            <span>
                              {getCategoryZh(mv.category)}
                              {mv.power > 0 ? ` · 威${mv.power}` : ''}
                            </span>
                          </div>
                        </div>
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
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ── TAB 4: HELD ITEM (Equip / Unequip / 1-Tap Transfer from Other Partners) ── */}
          {tab === 'item' && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                  {activeMon.item && <ItemSprite itemKey={activeMon.item} className="h-5 w-5 shrink-0" />}
                  <span className="truncate">
                    当前携带：
                    <strong className="font-black text-[#e0760c]">
                      {activeMon.item ? getHeldItemZh(activeMon.item) : '无'}
                    </strong>
                  </span>
                </span>
                {activeMon.item && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleEquipItem('')}
                    className="wf-btn wf-btn-danger h-6 shrink-0 !rounded-md px-2 text-[10px]"
                  >
                    卸下
                  </button>
                )}
              </div>

              {(totalBagHeldCount + otherPartnerItems.length > 6 || itemQuery) && (
                <input
                  type="search"
                  value={itemQuery}
                  onChange={(e) => setItemQuery(e.target.value)}
                  placeholder="搜携带道具名称…"
                  className="h-7 rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2 text-[11px] font-bold text-[var(--wf-ink)] outline-none focus:border-[#1fc3b3]"
                />
              )}

              <div className="max-h-52 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
                {hubHeldEntries.map((it) => (
                  <div key={it.key} className="flex items-center justify-between gap-2 py-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <ItemSprite itemKey={it.key} className="h-6 w-6 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                          <span className="truncate">{it.nameZh}</span>
                          <span className="font-pixel-num shrink-0 text-[10px] text-[#14998c]">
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
                      disabled={busy}
                      onClick={() => handleEquipItem(it.key)}
                      className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                    >
                      装备
                    </button>
                  </div>
                ))}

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
                          <span className="shrink-0 rounded bg-[#ff9421]/15 px-1 text-[9px] font-black text-[#e0760c]">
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
            </div>
          )}
        </div>

        {/* Optional PC Box Footer Actions (Set Starter / 2nd Partner / Release) */}
        {showPcActions && (
          <div className="mt-2.5 flex flex-col gap-1.5 border-t border-[var(--wf-border-card)] pt-2.5">
            {!confirmRelease ? (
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
                {hasDaycarePartner && (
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
                    {isPartner ? '取消同行' : '设为同行'}
                  </button>
                )}
                {canRelease && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmRelease(true)}
                    className="wf-btn wf-btn-danger h-9 w-10 shrink-0 p-0"
                    aria-label="放生"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#be123c]">
                  确认放生？{activeMon.item ? '携带物自动回包' : '图鉴保留'}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmRelease(false)}
                    className="wf-btn wf-btn-slate h-7 !rounded-lg px-2.5 text-[11px]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRelease}
                    className="wf-btn wf-btn-danger h-7 !rounded-lg px-2.5 text-[11px]"
                  >
                    确认
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
