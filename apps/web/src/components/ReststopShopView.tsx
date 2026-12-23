import { useEffect, useMemo, useRef, useState } from 'react';
import { canSpeciesLearnMove, getItemEvolutionsForMon } from '@rogue/battle-adapter/battle';
import { getSpeciesZh } from '@rogue/assets/client';
import {
  BATTLE_ENHANCER_KEYS,
  BERRY_HELD_ITEMS,
  FORM_CHANGE_ITEMS_CATALOG,
  GMAX_CAPABLE_SPECIES,
  MEGA_STONES_CATALOG,
  NON_BERRY_HELD_ITEMS,
  RARE_FORM_HELD_ITEMS_CATALOG,
  Z_CRYSTALS_CATALOG,
  hasHubUpgrade,
} from '@rogue/core';
import type {
  EnterNodeResponse,
  PlayerProfile,
  RogueMonInstance,
  RunState,
  ShopItemDefinition,
} from '@rogue/shared';
import {
  HeartPulse,
  HelpCircle,
  Lock,
  Repeat2,
  ShoppingBag,
  Sprout,
  Swords,
  Tent,
  Zap,
} from 'lucide-react';
import { ItemUsageIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { PartyMonCard } from './PartyMonCard';
import type { PrepTab } from './PartyPrepDrawer';
import { ReststopStallPanel, type ReststopStallKind } from './ReststopStallPanel';
import { TrainerAvatar } from './TrainerAvatar';
import { TypeBadge } from './TypeBadge';
import { NoticeBar, WfModal, WfSegment, type NoticeTone, type WfSegmentOption } from './WfUi';

export const RESTSTOP_LABELS: Record<string, string> = {
  SHOP: '商店',
  BATTLE: '训练屋',
  DAYCARE: '培育屋',
  FULL: '综合休整站',
};

export type ShopCategoryId =
  | 'all'
  | 'rare'
  | 'ball'
  | 'heal'
  | 'move'
  | 'held'
  | 'enhance'
  | 'daycare'
  | 'supply'
  | 'gear'
  | 'special';
export type ReststopViewTab = 'shop' | ReststopStallKind;

export interface ShopBuyOptions {
  targetFormSpeciesId?: string;
  itemLabel?: string;
  quantity?: number;
  isHealService?: boolean;
}

export interface ReststopShopViewProps {
  profile: PlayerProfile | null;
  run: RunState;
  activeNodeData: EnterNodeResponse;
  daycareTargetUid: string;
  busyNodeAction: boolean;
  launchError: string | null;
  onDismissLaunchError: () => void;
  shopToast: string | null;
  onDismissShopToast: () => void;
  onRunUpdated: (run: RunState, profile?: PlayerProfile) => void;
  reststopRandomanOpen: boolean;
  onSetReststopRandomanOpen: (open: boolean) => void;
  reststopRandomanBusy: boolean;
  confirmFullSwap: boolean;
  onSetConfirmFullSwap: (confirm: boolean) => void;
  onBuyItem: (itemId: string, options?: ShopBuyOptions) => void | Promise<void>;
  onRandomanTrade: (giveMonUid?: string, fullPartySwap?: boolean) => void | Promise<void>;
  onChallengeRival?: () => void;
  onLeaveReststop: () => void | Promise<unknown>;
  initialCategory?: ShopCategoryId;
  initialConfirmKey?: string | null;
}

const BERRY_ID_SET = new Set(BERRY_HELD_ITEMS.map((b) => b.id));

const SHOP_GROUPS: ReadonlyArray<{
  id: 'rare' | 'ball' | 'heal' | 'move' | 'held' | 'enhance' | 'daycare';
  tabLabel: string;
  sectionTitle: string;
}> = [
  { id: 'rare', tabLabel: '稀有专属', sectionTitle: '稀有与专属' },
  { id: 'ball', tabLabel: '精灵球', sectionTitle: '精灵球柜' },
  { id: 'heal', tabLabel: '回复药', sectionTitle: '回复药品' },
  { id: 'move', tabLabel: '招式机', sectionTitle: '招式机' },
  { id: 'held', tabLabel: '携带', sectionTitle: '携带道具' },
  { id: 'enhance', tabLabel: '进化强化', sectionTitle: '进化与强化' },
  { id: 'daycare', tabLabel: '培育', sectionTitle: '树果与薄荷' },
];

const FULL_SHOP_GROUPS: ReadonlyArray<{
  id: 'supply' | 'move' | 'gear' | 'special';
  tabLabel: string;
  sectionTitle: string;
}> = [
  { id: 'supply', tabLabel: '补给', sectionTitle: '球类与回复' },
  { id: 'move', tabLabel: '招式', sectionTitle: '招式机' },
  { id: 'gear', tabLabel: '武装', sectionTitle: '携带与强化' },
  { id: 'special', tabLabel: '特供', sectionTitle: '稀有与培育' },
];

function normSpeciesId(speciesId: string): string {
  return speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getShopGroup(item: ShopItemDefinition): 'rare' | 'ball' | 'heal' | 'move' | 'held' | 'enhance' | 'daycare' {
  if (
    item.category === 'gimmick_item' ||
    item.category === 'form_item' ||
    (item.isRare && item.category !== 'ball')
  ) {
    return 'rare';
  }
  if (item.category === 'ball') return 'ball';
  if (item.category === 'heal') {
    return BATTLE_ENHANCER_KEYS.has(item.itemKey) ? 'enhance' : 'heal';
  }
  if (item.category === 'tm' || item.category === 'tr') return 'move';
  if (item.category === 'evo_item') return 'enhance';
  if (item.category === 'daycare') return 'daycare';
  if (item.category === 'held_item' && BERRY_ID_SET.has(item.itemKey)) return 'daycare';
  return 'held';
}

function getFullShopGroup(item: ShopItemDefinition): 'supply' | 'move' | 'gear' | 'special' {
  const base = getShopGroup(item);
  if (base === 'ball' || base === 'heal') return 'supply';
  if (base === 'move') return 'move';
  if (base === 'held' || base === 'enhance') return 'gear';
  return 'special';
}

interface PartyFitBadge {
  label: string;
  tone: 'emerald' | 'amber' | 'cyan';
}

function resolvePartyFitBadge(
  item: ShopItemDefinition,
  party: RogueMonInstance[],
  partyEvoMap: Map<string, string[]>
): PartyFitBadge | null {
  if (item.category === 'evo_item') {
    const names = partyEvoMap.get(item.itemKey);
    if (names && names.length > 0) {
      return {
        label: names.length === 1 ? `可进化·${names[0]}` : `可进化·${names[0]}等${names.length}只`,
        tone: 'emerald',
      };
    }
    return null;
  }

  if (item.meta?.gimmickKind === 'mega_stone') {
    const ms = MEGA_STONES_CATALOG.find((m) => m.id === item.itemKey);
    if (ms) {
      const matched = party.find((m) => ms.lineageIds.includes(normSpeciesId(m.speciesId)));
      if (matched) {
        return { label: `适配·${getSpeciesZh(matched.speciesId, matched.name)}`, tone: 'emerald' };
      }
    }
    return null;
  }

  if (item.meta?.gimmickKind === 'z_crystal') {
    const zc = Z_CRYSTALS_CATALOG.find((z) => z.id === item.itemKey);
    if (zc) {
      if (zc.speciesIds && zc.speciesIds.length > 0) {
        const matched = party.find((m) => zc.speciesIds!.includes(normSpeciesId(m.speciesId)));
        if (matched) {
          return { label: `专属·${getSpeciesZh(matched.speciesId, matched.name)}`, tone: 'amber' };
        }
      } else {
        const matchCount = party.filter((m) =>
          m.moves.some((mv) => mv.type.toLowerCase() === zc.type.toLowerCase())
        ).length;
        if (matchCount > 0) {
          return { label: `适配 ${matchCount}只`, tone: 'emerald' };
        }
      }
    }
    return null;
  }

  if (item.category === 'form_item') {
    const formDef = FORM_CHANGE_ITEMS_CATALOG.find((f) => f.id === item.itemKey);
    if (formDef) {
      const matched = party.find((m) => formDef.baseSpeciesIds.includes(m.speciesId));
      if (matched) {
        return { label: `适配·${getSpeciesZh(matched.speciesId, matched.name)}`, tone: 'cyan' };
      }
    }
    return null;
  }

  if (item.category === 'held_item') {
    const spHeld = NON_BERRY_HELD_ITEMS.find((h) => h.id === item.itemKey && h.speciesIds?.length);
    if (spHeld?.speciesIds) {
      const matched = party.find((m) => spHeld.speciesIds!.includes(normSpeciesId(m.speciesId)));
      if (matched) {
        return { label: `专属·${getSpeciesZh(matched.speciesId, matched.name)}`, tone: 'amber' };
      }
    }
    const rareForm = RARE_FORM_HELD_ITEMS_CATALOG.find((r) => r.id === item.itemKey);
    if (rareForm) {
      const matched = party.find((m) => {
        const sp = normSpeciesId(m.speciesId);
        const grp = sp.startsWith('arceus')
          ? 'arceus'
          : sp.startsWith('silvally')
            ? 'silvally'
            : sp.startsWith('genesect')
              ? 'genesect'
              : sp;
        return rareForm.speciesIds.includes(sp) || rareForm.speciesIds.includes(grp);
      });
      if (matched) {
        return { label: `专属·${getSpeciesZh(matched.speciesId, matched.name)}`, tone: 'amber' };
      }
    }
  }

  return null;
}

function resolveTargetBlockReason(
  item: ShopItemDefinition,
  targetMon: RogueMonInstance | undefined
): string | null {
  if (!targetMon) return null;
  if (item.category === 'daycare' && item.meta?.daycareAction === 'mint' && item.meta.natureName) {
    if (targetMon.nature === item.meta.natureName) return '已同性格';
  }
  if (item.category === 'gimmick_item') {
    if (item.meta?.gimmickKind === 'tera_shard' && item.meta.teraType) {
      if (targetMon.speciesId === 'terapagos' || targetMon.speciesId.startsWith('ogerpon')) {
        return '形态锁定';
      }
      const effTera = targetMon.teraType || targetMon.types?.[0] || 'Normal';
      if (effTera === item.meta.teraType) return '已同太晶';
    } else if (item.meta?.gimmickKind === 'max_mushrooms' || item.meta?.gimmickKind === 'max_soup') {
      if (!GMAX_CAPABLE_SPECIES.has(targetMon.speciesId)) return '不可超极巨';
      if (targetMon.gigantamax) return '已超极巨';
    }
  }
  return null;
}

const FIT_BADGE_TONE: Record<PartyFitBadge['tone'], string> = {
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  cyan: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
};

export function ReststopShopView({
  profile,
  run,
  activeNodeData,
  daycareTargetUid,
  busyNodeAction,
  launchError,
  onDismissLaunchError,
  shopToast,
  onDismissShopToast,
  onRunUpdated,
  reststopRandomanOpen,
  onSetReststopRandomanOpen,
  reststopRandomanBusy,
  confirmFullSwap,
  onSetConfirmFullSwap,
  onBuyItem,
  onRandomanTrade,
  onChallengeRival,
  onLeaveReststop,
  initialCategory = 'all',
  initialConfirmKey = null,
}: ReststopShopViewProps) {
  const [activeStall, setActiveStall] = useState<ReststopViewTab>('shop');
  const [stallNotice, setStallNotice] = useState<{ text: string; tone: NoticeTone } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<ShopCategoryId>(initialCategory);
  const [confirmShopKey, setConfirmShopKey] = useState<string | null>(initialConfirmKey);
  const [confirmSwapUid, setConfirmSwapUid] = useState<string | null>(null);
  const [rivalModalOpen, setRivalModalOpen] = useState(false);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setActiveStall('shop');
    setStallNotice(null);
    setCategoryFilter(initialCategory);
    setConfirmShopKey(initialConfirmKey);
    setConfirmSwapUid(null);
    setRivalModalOpen(false);
  }, [activeNodeData.node.id, initialCategory, initialConfirmKey]);

  useEffect(() => {
    if (!reststopRandomanOpen) setConfirmSwapUid(null);
  }, [reststopRandomanOpen]);

  useEffect(() => {
    if (!activeNodeData.reststopRival) {
      setRivalModalOpen(false);
    }
  }, [activeNodeData.reststopRival]);

  const pushStallNotice = (text: string, tone: NoticeTone) => {
    setStallNotice({ text, tone });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    if (tone === 'success') {
      noticeTimerRef.current = window.setTimeout(() => {
        noticeTimerRef.current = null;
        setStallNotice((cur) => (cur?.text === text ? null : cur));
      }, 2400);
    }
  };

  const shopItems = activeNodeData.shopItems ?? [];
  const selectedDaycareUid = run.party.some((m) => m.uid === daycareTargetUid)
    ? daycareTargetUid
    : (run.party[0]?.uid ?? '');
  const selectedTargetMon = run.party.find((m) => m.uid === selectedDaycareUid) ?? run.party[0];
  const selectedTargetNameZh = selectedTargetMon
    ? getSpeciesZh(selectedTargetMon.speciesId, selectedTargetMon.name)
    : '';

  const restSubType = activeNodeData.reststopSubType ?? 'SHOP';
  const restLabel = RESTSTOP_LABELS[restSubType] ?? '商店';
  const freeHealItem = shopItems.find((i) => i.price === 0);
  const paidShopItems = useMemo(() => shopItems.filter((i) => i.price > 0), [shopItems]);

  const partyNeedsHeal = run.party.some(
    (m) => m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp)
  );
  const flaskNeedsRefill = Boolean(
    run.healingFlaskEnabled && (run.flaskCharges ?? 0) < (run.flaskMaxCharges ?? 0)
  );
  const needsNurseHeal = partyNeedsHeal || flaskNeedsRefill;

  const tutorAvailable = Boolean(profile) && (restSubType === 'BATTLE' || restSubType === 'FULL');
  const courierAvailable = Boolean(profile) && (restSubType === 'DAYCARE' || restSubType === 'FULL');
  const phoneAvailable = Boolean(
    profile && restSubType === 'DAYCARE' && hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_phone')
  );

  const primaryShopLabel =
    restSubType === 'BATTLE'
      ? '武装货架'
      : restSubType === 'DAYCARE'
        ? '树果薄荷'
        : restSubType === 'FULL'
          ? '综合货架'
          : '货架';
  const stallTabs: Array<WfSegmentOption<ReststopViewTab>> = [
    { id: 'shop', label: primaryShopLabel, activeTone: 'cyan' },
  ];
  if (tutorAvailable) stallTabs.push({ id: 'tutor', label: '招式教学', activeTone: 'cyan' });
  if (courierAvailable) stallTabs.push({ id: 'courier', label: '道具快递', activeTone: 'cyan' });
  if (phoneAvailable) stallTabs.push({ id: 'phone', label: '培育电话', activeTone: 'cyan' });

  const resolvedStall: ReststopViewTab = stallTabs.some((t) => t.id === activeStall) ? activeStall : 'shop';

  const groupedSections = useMemo(() => {
    if (restSubType === 'FULL') {
      const bucket = new Map<'supply' | 'move' | 'gear' | 'special', ShopItemDefinition[]>();
      for (const item of paidShopItems) {
        const grp = getFullShopGroup(item);
        const list = bucket.get(grp);
        if (list) list.push(item);
        else bucket.set(grp, [item]);
      }
      return FULL_SHOP_GROUPS.map((g) => ({
        ...g,
        items: bucket.get(g.id) ?? [],
      })).filter((g) => g.items.length > 0);
    }

    const bucket = new Map<'rare' | 'ball' | 'heal' | 'move' | 'held' | 'enhance' | 'daycare', ShopItemDefinition[]>();
    for (const item of paidShopItems) {
      const grp = getShopGroup(item);
      const list = bucket.get(grp);
      if (list) list.push(item);
      else bucket.set(grp, [item]);
    }
    return SHOP_GROUPS.map((g) => ({
      ...g,
      items: bucket.get(g.id) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [paidShopItems, restSubType]);

  const activeFilter: ShopCategoryId =
    categoryFilter !== 'all' && !groupedSections.some((g) => g.id === categoryFilter)
      ? 'all'
      : categoryFilter;

  const visibleSections = useMemo(() => {
    if (activeFilter !== 'all') {
      const target = groupedSections.find((g) => g.id === activeFilter);
      return target ? [target] : [];
    }
    // Split berries vs mints visually when the entire reststop is DAYCARE
    if (groupedSections.length === 1 && groupedSections[0].id === 'daycare') {
      const berries = groupedSections[0].items.filter((i) => i.category === 'held_item');
      const mints = groupedSections[0].items.filter((i) => i.category === 'daycare');
      if (berries.length > 0 && mints.length > 0) {
        return [
          { id: 'daycare' as const, tabLabel: '培育', sectionTitle: '树果摊位', items: berries },
          { id: 'daycare' as const, tabLabel: '培育', sectionTitle: '性格薄荷', items: mints },
        ];
      }
    }
    return groupedSections;
  }, [activeFilter, groupedSections]);

  const showCategoryTabs = groupedSections.length > 1;

  const partyEvoMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const mon of run.party) {
      const monZh = getSpeciesZh(mon.speciesId, mon.name);
      for (const pair of getItemEvolutionsForMon(mon.speciesId, Boolean(run.patchMode))) {
        const list = map.get(pair.itemId);
        if (list) {
          if (!list.includes(monZh)) list.push(monZh);
        } else {
          map.set(pair.itemId, [monZh]);
        }
      }
    }
    return map;
  }, [run.party, run.patchMode]);

  const partyLearnCache = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of paidShopItems) {
      if (item.category === 'tm' || item.category === 'tr') {
        const count = run.party.filter((m) => canSpeciesLearnMove(m.speciesId, item.itemKey, Boolean(run.patchMode))).length;
        map.set(item.itemKey, count);
      }
    }
    return map;
  }, [paidShopItems, run.party, run.patchMode]);

  const renderStationIcon = () => {
    if (restSubType === 'BATTLE') {
      return <Swords className="h-4 w-4 shrink-0 text-[#6366f1] dark:text-[#818cf8]" />;
    }
    if (restSubType === 'DAYCARE') {
      return <Sprout className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />;
    }
    if (restSubType === 'FULL') {
      return <Tent className="h-4 w-4 shrink-0 text-[#d97706] dark:text-[#fbbf24]" />;
    }
    return <ShoppingBag className="h-4 w-4 shrink-0 text-[#0284c7] dark:text-[#38bdf8]" />;
  };

  const renderShopRow = (item: ShopItemDefinition) => {
    const isBoughtRare = Boolean(
      (item.isRare || item.category === 'tm') &&
        run.shopBoughtRareByNode?.[activeNodeData.node.id]?.includes(item.id)
    );
    const isOwnedTm = item.category === 'tm' && (run.bag.tms?.[item.itemKey] ?? 0) > 0;
    const isSoldOut = Boolean(item.soldOut || isBoughtRare || isOwnedTm);
    const totalCost = item.price;
    const totalBasePrice = item.basePrice && item.basePrice > item.price ? item.basePrice : undefined;

    const blockReason = !isSoldOut ? resolveTargetBlockReason(item, selectedTargetMon) : null;
    const canAfford = run.money >= totalCost && !isSoldOut && !blockReason;
    const isTargetedConsumable =
      item.category === 'daycare' ||
      item.category === 'gimmick_item' ||
      item.category === 'form_item';
    const needsConfirm = isTargetedConsumable || Boolean(item.isRare);
    const isConfirming = confirmShopKey === item.id;

    const ownedQty =
      item.category === 'ball'
        ? (run.bag.balls?.[item.itemKey as keyof typeof run.bag.balls] ?? 0)
        : item.category === 'heal'
          ? (run.bag.heals?.[item.itemKey as keyof typeof run.bag.heals] ?? 0)
          : item.category === 'held_item'
            ? (run.bag.heldItems?.[item.itemKey] ?? 0)
            : item.category === 'tr'
              ? (run.bag.trs?.[item.itemKey] ?? 0)
              : item.category === 'evo_item'
                ? (run.bag.evoItems?.[item.itemKey] ?? 0)
                : 0;

    const spriteSlug =
      item.category === 'tm' || item.category === 'tr'
        ? `tm-${(item.meta?.moveType ?? 'normal').toLowerCase()}`
        : item.meta?.daycareAction === 'mint'
          ? 'adamant-mint'
          : item.itemKey;

    const formDef =
      item.category === 'form_item'
        ? FORM_CHANGE_ITEMS_CATALOG.find((f) => f.id === item.itemKey)
        : undefined;
    const formTargetMon = formDef
      ? selectedTargetMon && formDef.baseSpeciesIds.includes(selectedTargetMon.speciesId)
        ? selectedTargetMon
        : run.party.find((m) => formDef.baseSpeciesIds.includes(m.speciesId))
      : undefined;
    const curFormToken =
      formDef && formTargetMon
        ? formDef.id === 'zygarde-cube'
          ? `${formTargetMon.speciesId}${formTargetMon.ability === 'Power Construct' ? ':pc' : ''}`
          : formTargetMon.speciesId
        : '';

    const fitBadge = resolvePartyFitBadge(item, run.party, partyEvoMap);
    const isMoveMachine = item.category === 'tm' || item.category === 'tr';
    const learnableCount = isMoveMachine ? (partyLearnCache.get(item.itemKey) ?? 0) : 0;

    const handleRowAction = () => {
      if (needsConfirm && !isConfirming) {
        setConfirmShopKey(item.id);
        return;
      }
      setConfirmShopKey(null);
      void onBuyItem(item.id, { itemLabel: item.nameZh, quantity: 1 });
    };

    return (
      <div key={item.id} className="px-3 py-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <ItemSprite itemKey={spriteSlug} alt={item.nameZh} className="h-7 w-7 shrink-0 object-contain" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1">
                <span className="truncate text-xs font-black text-[var(--wf-ink)]">{item.nameZh}</span>
                {item.category === 'tm' && (
                  <span className="shrink-0 rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-black leading-none text-sky-600 dark:text-sky-400">
                    TM
                  </span>
                )}
                {item.category === 'tr' && (
                  <span className="shrink-0 rounded bg-violet-500/15 px-1 py-0.5 text-[9px] font-black leading-none text-violet-600 dark:text-violet-400">
                    TR
                  </span>
                )}
                {isMoveMachine && item.meta?.moveType && (
                  <TypeBadge type={item.meta.moveType} size="xs" iconOnly />
                )}
                {isMoveMachine && (item.meta?.movePower ?? 0) > 0 && (
                  <span
                    className="font-pixel-num inline-flex shrink-0 items-center gap-0.5 text-[9.5px] font-bold text-[var(--wf-ink-muted)]"
                    title={`威力 ${item.meta?.movePower}`}
                  >
                    <Zap className="h-2.5 w-2.5 text-[#f59e0b]" aria-label="威力" />
                    {item.meta?.movePower}
                  </span>
                )}
                {item.meta?.usageMode && (
                  <ItemUsageIcon mode={item.meta.usageMode} className="h-3.5 w-3.5" />
                )}
                {item.isRare && (
                  <span className="shrink-0 rounded bg-[#ff9421]/15 px-1.5 py-0.5 text-[10px] font-black leading-none text-[#c2410c] dark:text-[#fdba74]">
                    稀有
                  </span>
                )}
                {item.discountBadgeZh && !isSoldOut && (
                  <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-black leading-none text-emerald-600 dark:text-emerald-400">
                    {item.discountBadgeZh}
                  </span>
                )}
                {fitBadge && (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black leading-none ${FIT_BADGE_TONE[fitBadge.tone]}`}
                  >
                    {fitBadge.label}
                  </span>
                )}
                {isMoveMachine && (
                  <span
                    className={`font-pixel-num shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black leading-none ${
                      learnableCount > 0
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {learnableCount > 0 ? `可学 ${learnableCount}/${run.party.length}` : '队内不可学'}
                  </span>
                )}
                {ownedQty > 0 && (
                  <span className="font-pixel-num shrink-0 rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9px] font-bold leading-none text-[var(--wf-ink-muted)]">
                    持有×{ownedQty}
                  </span>
                )}
              </div>
              <div className="mt-0.5 line-clamp-2 text-[10px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                {item.descZh}
              </div>
            </div>
          </div>

          {(!formDef || formDef.targetForms.length === 0) && (
            <button
              type="button"
              disabled={!canAfford || busyNodeAction}
              onClick={handleRowAction}
              className={`wf-btn font-pixel-num h-8 shrink-0 !rounded-lg px-2.5 text-xs ${
                isConfirming && canAfford
                  ? 'wf-btn-gold'
                  : canAfford
                    ? 'wf-btn-cyan'
                    : 'wf-btn-slate'
              }`}
            >
              {isSoldOut ? (
                <span>{isOwnedTm ? '已拥有' : '已售罄'}</span>
              ) : blockReason ? (
                <span className="font-sans text-[10.5px] font-black">{blockReason}</span>
              ) : isConfirming ? (
                <span className="flex items-center gap-1" title={isTargetedConsumable && selectedTargetNameZh ? `确认给${selectedTargetNameZh}使用` : undefined}>
                  <span className="font-sans text-[10.5px] font-black">
                    {isTargetedConsumable && selectedTargetNameZh
                      ? `给${selectedTargetNameZh.length > 4 ? `${selectedTargetNameZh.slice(0, 4)}…` : selectedTargetNameZh}`
                      : '确认'}
                  </span>
                  <span>₽{totalCost}</span>
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  {totalBasePrice && totalBasePrice > totalCost && (
                    <span className="text-[9.5px] line-through opacity-65">₽{totalBasePrice}</span>
                  )}
                  <span>₽{totalCost}</span>
                </span>
              )}
            </button>
          )}
          {formDef && formDef.targetForms.length > 0 && (
            <span className="font-pixel-num shrink-0 text-xs font-black text-[color:var(--skin-accent-ink)]">
              ₽{item.price}
            </span>
          )}
        </div>

        {formDef && formDef.targetForms.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5 pl-9">
            {formDef.targetForms.map((tf) => {
              const isCurrentForm = Boolean(curFormToken && tf.speciesId === curFormToken);
              const formConfirmKey = `${item.id}:${tf.speciesId}`;
              const isFormConfirming = confirmShopKey === formConfirmKey;
              const formCanAfford = run.money >= item.price && !isSoldOut && Boolean(formTargetMon) && !isCurrentForm;
              return (
                <button
                  key={tf.speciesId}
                  type="button"
                  disabled={!formCanAfford || busyNodeAction}
                  onClick={() => {
                    if (!isFormConfirming) {
                      setConfirmShopKey(formConfirmKey);
                      return;
                    }
                    setConfirmShopKey(null);
                    void onBuyItem(item.id, {
                      targetFormSpeciesId: tf.speciesId,
                      itemLabel: `${item.nameZh}·${tf.labelZh}`,
                      quantity: 1,
                    });
                  }}
                  className={`wf-btn h-7 !rounded-lg px-2 text-[10.5px] font-black ${
                    isFormConfirming && formCanAfford
                      ? 'wf-btn-gold'
                      : formCanAfford
                        ? 'wf-btn-cyan'
                        : 'wf-btn-slate'
                  }`}
                >
                  {isCurrentForm ? `${tf.labelZh}·当前` : isFormConfirming ? `确认·${tf.labelZh}` : tf.labelZh}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div key="view-reststop" className="relative flex h-full flex-col text-[var(--wf-ink)]">
      {/* Floating feedback pinned to Reststop viewport top so scrolling never hides toasts/errors */}
      {(launchError || shopToast || stallNotice) && (
        <div className="pointer-events-none absolute inset-x-3 top-2 z-40 flex flex-col gap-1.5">
          {launchError && (
            <NoticeBar
              tone="error"
              variant="floating"
              className="!bg-[var(--wf-bg-panel)]"
              onDismiss={onDismissLaunchError}
            >
              {launchError}
            </NoticeBar>
          )}
          {shopToast && (
            <NoticeBar
              tone="success"
              variant="floating"
              className="!bg-[var(--wf-bg-panel)]"
              onDismiss={onDismissShopToast}
            >
              {shopToast}
            </NoticeBar>
          )}
          {stallNotice && (
            <NoticeBar
              tone={stallNotice.tone}
              variant="floating"
              className="!bg-[var(--wf-bg-panel)]"
              onDismiss={() => setStallNotice(null)}
            >
              {stallNotice.text}
            </NoticeBar>
          )}
        </div>
      )}

      {/* Compact Fixed Station Controls (Middle Area Header — Zero Duplicate Party/Prep Chrome) */}
      <div className="shrink-0 space-y-2 border-b border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {renderStationIcon()}
            <h2 className="truncate text-[13px] font-black text-[var(--wf-ink)]">{restLabel}</h2>
            {(activeNodeData.reststopAutoHealed || activeNodeData.reststopFlaskRefilled) && !needsNurseHeal && (
              <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-600 dark:text-emerald-400">
                已恢复
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {activeNodeData.reststopRival && (
              <button
                type="button"
                onClick={() => setRivalModalOpen(true)}
                className="wf-btn wf-btn-danger h-7 gap-1 !rounded-lg px-2 text-[10.5px]"
              >
                <Swords className="h-3 w-3 shrink-0" />
                <span>劲敌</span>
              </button>
            )}
            {activeNodeData.reststopRandoman && (
              <button
                type="button"
                onClick={() => onSetReststopRandomanOpen(true)}
                className="wf-btn wf-btn-gold h-7 gap-1 !rounded-lg px-2 text-[10.5px]"
              >
                <Repeat2 className="h-3 w-3 shrink-0" />
                <span>神秘人</span>
              </button>
            )}
            {freeHealItem && needsNurseHeal && (
              <button
                type="button"
                disabled={busyNodeAction}
                onClick={() =>
                  void onBuyItem(freeHealItem.id, {
                    itemLabel: freeHealItem.nameZh,
                    quantity: 1,
                    isHealService: true,
                  })
                }
                className="wf-btn wf-btn-cyan h-7 gap-1 !rounded-lg px-2 text-[10.5px]"
              >
                <HeartPulse className="h-3.5 w-3.5 shrink-0" />
                <span>免费回血</span>
              </button>
            )}
          </div>
        </div>

        {stallTabs.length > 1 && (
          <WfSegment
            size="sm"
            value={resolvedStall}
            onChange={(next) => {
              setActiveStall(next);
              setConfirmShopKey(null);
              setStallNotice(null);
            }}
            options={stallTabs}
          />
        )}

        {resolvedStall === 'shop' && showCategoryTabs && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setConfirmShopKey(null);
              }}
              className={`flex-1 rounded-lg px-1.5 py-1 text-center text-[11px] font-black transition ${
                activeFilter === 'all'
                  ? 'wf-keep-white bg-gradient-to-b from-[color:var(--skin-btn-from)] to-[color:var(--skin-btn-to)] text-white shadow-xs'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
              }`}
            >
              全部
            </button>
            {groupedSections.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(g.id);
                  setConfirmShopKey(null);
                }}
                className={`flex-1 truncate rounded-lg px-1.5 py-1 text-center text-[11px] font-black transition ${
                  activeFilter === g.id
                    ? 'wf-keep-white bg-gradient-to-b from-[color:var(--skin-btn-from)] to-[color:var(--skin-btn-to)] text-white shadow-xs'
                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                }`}
              >
                {g.tabLabel}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable Middle Functional Workspace */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5">
        {resolvedStall !== 'shop' && profile ? (
          <ReststopStallPanel
            profile={profile}
            run={run}
            nodeId={activeNodeData.node.id}
            stallKind={resolvedStall}
            selectedMonUid={selectedDaycareUid}
            onRunUpdated={onRunUpdated}
            onFeedback={pushStallNotice}
          />
        ) : (
          <div data-testid="reststop-shelf" className="wf-panel overflow-hidden">
            {visibleSections.map((section, secIdx) => {
              const showSectionHeader = visibleSections.length > 1;
              return (
                <div
                  key={`${section.id}-${section.sectionTitle}`}
                  className={secIdx > 0 ? 'border-t border-[var(--wf-border-panel)]' : ''}
                >
                  {showSectionHeader && (
                    <div className="flex items-center justify-between bg-[var(--wf-bg-card)] px-3 py-1.5">
                      <span className="text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                        {section.sectionTitle}
                      </span>
                      <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)] opacity-75">
                        {section.items.length}
                      </span>
                    </div>
                  )}
                  <div className="divide-y divide-[var(--wf-border-card)]">
                    {section.items.map(renderShopRow)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky Bottom Leave Reststop / Rival Gatekeeper CTA */}
      <div className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-3 py-2">
        {activeNodeData.reststopRival ? (
          <button
            type="button"
            disabled={busyNodeAction}
            onClick={() => setRivalModalOpen(true)}
            className="wf-btn wf-btn-danger h-10 w-full gap-1.5 text-sm"
          >
            <Lock className="h-4 w-4 shrink-0" />
            <span>迎战劲敌 · 离站 →</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busyNodeAction}
            onClick={() => void onLeaveReststop()}
            className="wf-btn wf-btn-gold h-10 w-full text-sm"
          >
            继续冒险 →
          </button>
        )}
      </div>

      {/* Reststop Gatekeeper Rival Preview & Challenge Modal */}
      {rivalModalOpen && activeNodeData.reststopRival && (
        <WfModal
          variant="sheet"
          title="守门劲敌"
          headerRight={
            <span className="font-pixel-num rounded-lg bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-black text-[#be123c] dark:text-[#fda4af]">
              第 {activeNodeData.reststopRival.rivalEncounterIndex ?? 1} 战
            </span>
          }
          onClose={() => setRivalModalOpen(false)}
          panelClassName="max-w-[410px] md:!rounded-2xl"
        >
          {(() => {
            const rival = activeNodeData.reststopRival;
            return (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <TrainerAvatar
                    sprite={rival.trainerSprite}
                    alt={rival.enemyName}
                    variant="boss"
                    className="h-14 w-14"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-black text-[var(--wf-ink)]">
                      {rival.enemyName}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                      <span>{rival.enemyTeam.length} 只</span>
                      {rival.doubles && <span>· 双打</span>}
                      <span>· 无法逃跑</span>
                    </div>
                  </div>
                </div>
                {rival.rivalDialogueZh && (
                  <div className="rounded-xl bg-[var(--wf-bg-card)] px-3 py-2 text-xs font-bold leading-relaxed text-[var(--wf-ink)]">
                    「{rival.rivalDialogueZh}」
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRivalModalOpen(false)}
                    className="wf-btn wf-btn-slate h-10 text-xs"
                  >
                    先去整备
                  </button>
                  <button
                    type="button"
                    disabled={busyNodeAction}
                    onClick={() => {
                      setRivalModalOpen(false);
                      onChallengeRival?.();
                    }}
                    className="wf-btn wf-btn-danger h-10 text-xs"
                  >
                    确认迎战
                  </button>
                </div>
              </div>
            );
          })()}
        </WfModal>
      )}

      {/* Mystery Man Trade Modal */}
      {reststopRandomanOpen && activeNodeData.reststopRandoman && (
        <WfModal
          variant="sheet"
          title="神秘人 · 换宠"
          headerRight={
            <span className="font-pixel-num rounded-lg bg-[#f59e0b]/15 px-2 py-1 text-[11px] font-black text-[#d97706] dark:text-[#fbbf24]">
              ₽{run.money.toLocaleString()}
            </span>
          }
          onClose={() => onSetReststopRandomanOpen(false)}
          panelClassName="max-w-[410px] md:!rounded-2xl"
        >
          <div className="flex items-center gap-3 border-b border-[var(--wf-border-card)] pb-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#7c3aed]/12 text-[#7c3aed] ring-1 ring-[#7c3aed]/25 dark:bg-[#8b5cf6]/20 dark:text-[#c4b5fd]">
              <HelpCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-black text-[var(--wf-ink)]">
              <span className="truncate">神秘盲换 · ？？？</span>
              <span className="font-pixel-num shrink-0 text-xs text-[color:var(--skin-accent-strong)]">
                Lv.{Math.max(8, run.levelCap - 2)}
              </span>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[var(--wf-ink-muted)]">
              送出队友 · ₽1,000 · 保留携带物{run.money < 1000 ? ' · 资金不足' : ''}
            </span>
            {confirmFullSwap ? (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={reststopRandomanBusy}
                  onClick={() => onSetConfirmFullSwap(false)}
                  className="wf-btn wf-btn-slate h-7 !rounded-lg px-2 text-[10px]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={reststopRandomanBusy}
                  onClick={() => void onRandomanTrade(undefined, true)}
                  className="wf-btn wf-btn-danger h-7 !rounded-lg px-2 text-[10px]"
                >
                  确认全换
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={reststopRandomanBusy}
                onClick={() => onSetConfirmFullSwap(true)}
                className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
              >
                免费全队重抽
              </button>
            )}
          </div>
          {launchError && (
            <NoticeBar tone="error" variant="inline" className="mt-2" onDismiss={onDismissLaunchError}>
              {launchError}
            </NoticeBar>
          )}
          <div className="mt-2 grid max-h-[240px] grid-cols-2 gap-2 overflow-y-auto">
            {run.party.map((m) => {
              const isNurseStop = restSubType === 'DAYCARE' || restSubType === 'FULL';
              const faintedBlocked = !isNurseStop && m.currentHp <= 0;
              const isPicked = confirmSwapUid === m.uid;
              return (
                <PartyMonCard
                  key={m.uid}
                  speciesId={m.speciesId}
                  name={m.name}
                  dexNum={m.dexNum}
                  shiny={m.shiny}
                  costumeId={m.uniqueMeta?.exoticTemplateId}
                  level={m.level}
                  hp={m.currentHp}
                  maxHp={m.maxHp}
                  item={m.item}
                  fainted={m.currentHp <= 0}
                  highlighted={isPicked}
                  disabled={reststopRandomanBusy || run.money < 1000 || faintedBlocked}
                  onClick={() => setConfirmSwapUid(isPicked ? null : m.uid)}
                  badge={
                    faintedBlocked ? (
                      <span className="font-sans text-[10px] font-bold text-rose-500 dark:text-rose-400">濒死不可换</span>
                    ) : isPicked ? (
                      <span className="font-sans text-[10px] font-black text-[#c2410c] dark:text-[#fdba74]">已选</span>
                    ) : (
                      <span className="font-sans text-[10px] font-bold text-[#7c3aed] dark:text-[#c4b5fd]">交换</span>
                    )
                  }
                />
              );
            })}
          </div>
          {confirmSwapUid && (() => {
            const pickedMon = run.party.find((m) => m.uid === confirmSwapUid);
            if (!pickedMon) return null;
            return (
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2.5">
                <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                  送出「{getSpeciesZh(pickedMon.speciesId, pickedMon.name)}」盲换
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={reststopRandomanBusy}
                    onClick={() => setConfirmSwapUid(null)}
                    className="wf-btn wf-btn-slate h-8 !rounded-lg px-2.5 text-[11px]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={reststopRandomanBusy || run.money < 1000}
                    onClick={() => {
                      const uid = confirmSwapUid;
                      setConfirmSwapUid(null);
                      void onRandomanTrade(uid);
                    }}
                    className="wf-btn wf-btn-gold h-8 !rounded-lg px-3 text-[11px]"
                  >
                    确认 ₽1,000
                  </button>
                </div>
              </div>
            );
          })()}
        </WfModal>
      )}
    </div>
  );
}
