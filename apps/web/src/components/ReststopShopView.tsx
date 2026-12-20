import { useEffect, useMemo, useState } from 'react';
import { canSpeciesLearnMove, getItemEvolutionsForMon } from '@rogue/battle-adapter/battle';
import {
  getAbilityZh,
  getMoveZh,
  getNatureZh,
  getSpeciesZh,
  getTypeZh,
} from '@rogue/assets/client';
import {
  BATTLE_ENHANCER_KEYS,
  BERRY_HELD_ITEMS,
  FORM_CHANGE_ITEMS_CATALOG,
  GMAX_CAPABLE_SPECIES,
  MEGA_STONES_CATALOG,
  NON_BERRY_HELD_ITEMS,
  RARE_FORM_HELD_ITEMS_CATALOG,
  Z_CRYSTALS_CATALOG,
  getCharacterCardById,
  hasHubUpgrade,
  isLeonDiscountEligibleItem,
} from '@rogue/core';
import type {
  EnterNodeResponse,
  PlayerProfile,
  RogueMonInstance,
  RunState,
  ShopItemDefinition,
} from '@rogue/shared';
import {
  BookOpen,
  Repeat2,
  ShoppingBag,
  Sparkles,
  Sprout,
  Tent,
  Zap,
} from 'lucide-react';
import { GimmickIcon, ItemUsageIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { PartyMonCard } from './PartyMonCard';
import type { PrepTab } from './PartyPrepDrawer';
import { PokemonSprite } from './PokemonSprite';
import { ReststopStallPanel, type ReststopStallKind } from './ReststopStallPanel';
import { ShinyIcon } from './ShinyIcon';
import { TypeBadge } from './TypeBadge';
import { NoticeBar, WfModal, WfSegment, type NoticeTone, type WfSegmentOption } from './WfUi';

export const RESTSTOP_LABELS: Record<string, string> = {
  SHOP: '补给商店',
  BATTLE: '备战道场',
  DAYCARE: '培育屋特训',
  FULL: '综合休整站',
};

export type ShopCategoryId = 'all' | 'rare' | 'ball' | 'heal' | 'move' | 'held' | 'enhance' | 'daycare';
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
  onSelectDaycareTarget: (uid: string) => void;
  busyNodeAction: boolean;
  launchError: string | null;
  onDismissLaunchError: () => void;
  shopToast: string | null;
  onDismissShopToast: () => void;
  readyEvoCount: number;
  pendingMoveCount: number;
  onOpenPrep: (monUid?: string, tab?: PrepTab) => void;
  onOpenEvoModal: () => void;
  onRunUpdated: (run: RunState, profile?: PlayerProfile) => void;
  reststopRandomanOpen: boolean;
  onSetReststopRandomanOpen: (open: boolean) => void;
  reststopRandomanBusy: boolean;
  confirmFullSwap: boolean;
  onSetConfirmFullSwap: (confirm: boolean) => void;
  onBuyItem: (itemId: string, options?: ShopBuyOptions) => void | Promise<void>;
  onRandomanTrade: (giveMonUid?: string, fullPartySwap?: boolean) => void | Promise<void>;
  onLeaveReststop: () => void | Promise<unknown>;
  initialCategory?: ShopCategoryId;
  initialBuyQty?: 1 | 5;
  initialConfirmKey?: string | null;
}

const BERRY_ID_SET = new Set(BERRY_HELD_ITEMS.map((b) => b.id));

const SHOP_GROUPS: ReadonlyArray<{
  id: Exclude<ShopCategoryId, 'all'>;
  tabLabel: string;
  sectionTitle: string;
}> = [
  { id: 'rare', tabLabel: '稀有', sectionTitle: '稀有与专属' },
  { id: 'ball', tabLabel: '球类', sectionTitle: '精灵球柜' },
  { id: 'heal', tabLabel: '药品', sectionTitle: '回复药品' },
  { id: 'move', tabLabel: '招式', sectionTitle: '招式机' },
  { id: 'held', tabLabel: '携带', sectionTitle: '携带道具' },
  { id: 'enhance', tabLabel: '强化', sectionTitle: '进化与强化' },
  { id: 'daycare', tabLabel: '培育', sectionTitle: '树果与薄荷' },
];

function normSpeciesId(speciesId: string): string {
  return speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getShopGroup(item: ShopItemDefinition): Exclude<ShopCategoryId, 'all'> {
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

function isSingleUnitShopItem(item: ShopItemDefinition): boolean {
  return Boolean(
    item.isRare ||
      item.category === 'tm' ||
      item.category === 'service' ||
      item.category === 'daycare' ||
      item.category === 'gimmick_item' ||
      item.category === 'form_item'
  );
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
  onSelectDaycareTarget,
  busyNodeAction,
  launchError,
  onDismissLaunchError,
  shopToast,
  onDismissShopToast,
  readyEvoCount,
  pendingMoveCount,
  onOpenPrep,
  onOpenEvoModal,
  onRunUpdated,
  reststopRandomanOpen,
  onSetReststopRandomanOpen,
  reststopRandomanBusy,
  confirmFullSwap,
  onSetConfirmFullSwap,
  onBuyItem,
  onRandomanTrade,
  onLeaveReststop,
  initialCategory = 'all',
  initialBuyQty = 1,
  initialConfirmKey = null,
}: ReststopShopViewProps) {
  const [activeStall, setActiveStall] = useState<ReststopViewTab>('shop');
  const [stallNotice, setStallNotice] = useState<{ text: string; tone: NoticeTone } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<ShopCategoryId>(initialCategory);
  const [buyQty, setBuyQty] = useState<1 | 5>(initialBuyQty);
  const [confirmShopKey, setConfirmShopKey] = useState<string | null>(initialConfirmKey);

  useEffect(() => {
    setActiveStall('shop');
    setStallNotice(null);
    setCategoryFilter(initialCategory);
    setBuyQty(initialBuyQty);
    setConfirmShopKey(initialConfirmKey);
  }, [activeNodeData.node.id, initialCategory, initialBuyQty, initialConfirmKey]);

  const pushStallNotice = (text: string, tone: NoticeTone) => {
    setStallNotice({ text, tone });
    if (tone === 'success') {
      window.setTimeout(() => {
        setStallNotice((cur) => (cur?.text === text ? null : cur));
      }, 2400);
    }
  };

  const shopItems = activeNodeData.shopItems ?? [];
  const firstWithPendingMove = run.party.find((m) => (m.pendingLearnMoves?.length ?? 0) > 0);
  const selectedDaycareUid = run.party.some((m) => m.uid === daycareTargetUid)
    ? daycareTargetUid
    : (run.party[0]?.uid ?? '');
  const selectedTargetMon = run.party.find((m) => m.uid === selectedDaycareUid) ?? run.party[0];

  const restSubType = activeNodeData.reststopSubType ?? 'SHOP';
  const restLabel = RESTSTOP_LABELS[restSubType] ?? '冒险休息站';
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

  const stallTabs: Array<WfSegmentOption<ReststopViewTab>> = [{ id: 'shop', label: '货架', activeTone: 'cyan' }];
  if (tutorAvailable) stallTabs.push({ id: 'tutor', label: '招式教学', activeTone: 'cyan' });
  if (courierAvailable) stallTabs.push({ id: 'courier', label: '道具快递', activeTone: 'gold' });
  if (phoneAvailable) stallTabs.push({ id: 'phone', label: '培育屋电话', activeTone: 'emerald' });

  const resolvedStall: ReststopViewTab = stallTabs.some((t) => t.id === activeStall) ? activeStall : 'shop';

  const equippedCard = getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan');
  const leonDiscountActive = Boolean(!run.leonDiscountUsed && equippedCard.firstTmOrGimmickDiscountMult);

  const groupedSections = useMemo(() => {
    const bucket = new Map<Exclude<ShopCategoryId, 'all'>, ShopItemDefinition[]>();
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
  }, [paidShopItems]);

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

  const visibleItems = useMemo(
    () => visibleSections.flatMap((sec) => sec.items),
    [visibleSections]
  );

  const hasStackableVisible = useMemo(
    () => visibleItems.some((item) => !isSingleUnitShopItem(item)),
    [visibleItems]
  );

  const visibleHasMint = visibleItems.some(
    (i) => i.category === 'daycare' && i.meta?.daycareAction === 'mint'
  );
  const visibleHasTera = visibleItems.some(
    (i) => i.category === 'gimmick_item' && i.meta?.gimmickKind === 'tera_shard'
  );
  const visibleHasGmax = visibleItems.some(
    (i) =>
      i.category === 'gimmick_item' &&
      (i.meta?.gimmickKind === 'max_mushrooms' || i.meta?.gimmickKind === 'max_soup')
  );
  const visibleHasForm = visibleItems.some((i) => i.category === 'form_item');
  const showTargetPicker = visibleHasMint || visibleHasTera || visibleHasGmax || visibleHasForm;
  const showCategoryTabs = groupedSections.length > 1;
  const showStickyControls = showCategoryTabs || hasStackableVisible || showTargetPicker;

  const partyEvoMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const mon of run.party) {
      const monZh = getSpeciesZh(mon.speciesId, mon.name);
      for (const pair of getItemEvolutionsForMon(mon.speciesId)) {
        const list = map.get(pair.itemId);
        if (list) {
          if (!list.includes(monZh)) list.push(monZh);
        } else {
          map.set(pair.itemId, [monZh]);
        }
      }
    }
    return map;
  }, [run.party]);

  const partyLearnCache = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of paidShopItems) {
      if (item.category === 'tm' || item.category === 'tr') {
        const count = run.party.filter((m) => canSpeciesLearnMove(m.speciesId, item.itemKey)).length;
        map.set(item.itemKey, count);
      }
    }
    return map;
  }, [paidShopItems, run.party]);

  const renderStationIcon = () => {
    if (restSubType === 'BATTLE') {
      return <BookOpen className="h-4.5 w-4.5 shrink-0 text-[#0284c7] dark:text-[#38bdf8]" />;
    }
    if (restSubType === 'DAYCARE') {
      return <Sprout className="h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />;
    }
    if (restSubType === 'FULL') {
      return <Tent className="h-4.5 w-4.5 shrink-0 text-[#d97706] dark:text-[#fbbf24]" />;
    }
    return <ShoppingBag className="h-4.5 w-4.5 shrink-0 text-[color:var(--skin-accent-strong)]" />;
  };

  const renderShopRow = (item: ShopItemDefinition) => {
    const isBoughtRare = Boolean(
      (item.isRare || item.category === 'tm') &&
        run.shopBoughtRareByNode?.[activeNodeData.node.id]?.includes(item.id)
    );
    const isOwnedTm = item.category === 'tm' && (run.bag.tms?.[item.itemKey] ?? 0) > 0;
    const isSoldOut = Boolean(item.soldOut || isBoughtRare || isOwnedTm);
    const isSingleUnit = isSingleUnitShopItem(item);
    const effectiveQty = isSingleUnit ? 1 : buyQty;
    const totalCost =
      leonDiscountActive && isLeonDiscountEligibleItem(item) && effectiveQty > 1 && item.basePrice
        ? item.price + item.basePrice * (effectiveQty - 1)
        : item.price * effectiveQty;
    const totalBasePrice =
      item.basePrice && item.basePrice > item.price ? item.basePrice * effectiveQty : undefined;

    const blockReason = !isSoldOut ? resolveTargetBlockReason(item, selectedTargetMon) : null;
    const canAfford = run.money >= totalCost && !isSoldOut && !blockReason;
    const needsConfirm =
      item.category === 'daycare' ||
      item.category === 'gimmick_item' ||
      item.category === 'form_item' ||
      Boolean(item.isRare);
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
      void onBuyItem(item.id, { itemLabel: item.nameZh, quantity: effectiveQty });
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
                  <span className="shrink-0 rounded bg-[#ff9421]/15 px-1.5 py-0.5 text-[9.5px] font-black leading-none text-[#e0760c]">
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
                    ? 'wf-btn-emerald'
                    : 'wf-btn-slate'
              }`}
            >
              {isSoldOut ? (
                <span>{isOwnedTm ? '已拥有' : '已售罄'}</span>
              ) : blockReason ? (
                <span className="font-sans text-[10.5px] font-black">{blockReason}</span>
              ) : isConfirming ? (
                <span className="flex items-center gap-1">
                  <span className="font-sans text-[10.5px] font-black">确认</span>
                  <span>₽{totalCost}</span>
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  {effectiveQty > 1 && (
                    <span className="rounded bg-black/15 px-1 text-[9.5px] font-black">×{effectiveQty}</span>
                  )}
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
              className="!bg-[#ffffff] dark:!bg-[#182235]"
              onDismiss={onDismissLaunchError}
            >
              {launchError}
            </NoticeBar>
          )}
          {shopToast && (
            <NoticeBar
              tone="success"
              variant="floating"
              className="!bg-[#ffffff] dark:!bg-[#182235]"
              onDismiss={onDismissShopToast}
            >
              {shopToast}
            </NoticeBar>
          )}
          {stallNotice && (
            <NoticeBar
              tone={stallNotice.tone}
              variant="floating"
              className="!bg-[#ffffff] dark:!bg-[#182235]"
              onDismiss={() => setStallNotice(null)}
            >
              {stallNotice.text}
            </NoticeBar>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2.5">
        {/* Compact Reststop Header & Inline Stall Switcher */}
        <div className="wf-panel p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {renderStationIcon()}
              <h2 className="truncate text-sm font-black text-[var(--wf-ink)]">{restLabel}</h2>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {activeNodeData.reststopFlaskRefilled && (
                <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                  水壶满
                </span>
              )}
              {(activeNodeData.reststopAutoHealed || (freeHealItem && !needsNurseHeal)) && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                  全队满血
                </span>
              )}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {profile && (
              <button
                type="button"
                onClick={() => onOpenPrep()}
                className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-[11px]"
              >
                整备
              </button>
            )}
            {activeNodeData.reststopRandoman && (
              <button
                type="button"
                onClick={() => onSetReststopRandomanOpen(true)}
                className="wf-btn wf-btn-gold !rounded-lg gap-1 px-2.5 py-1 text-[11px]"
              >
                <Repeat2 className="h-3 w-3" />
                神秘人
              </button>
            )}
            {readyEvoCount > 0 && (
              <button
                type="button"
                onClick={onOpenEvoModal}
                className="wf-btn wf-btn-gold !rounded-lg gap-1 px-2.5 py-1 text-[11px]"
              >
                <Sparkles className="h-3 w-3" />
                进化 {readyEvoCount}
              </button>
            )}
            {pendingMoveCount > 0 && firstWithPendingMove && (
              <button
                type="button"
                onClick={() => onOpenPrep(firstWithPendingMove.uid, 'moves')}
                className="wf-btn wf-btn-cyan !rounded-lg px-2.5 py-1 text-[11px]"
              >
                学招 {pendingMoveCount}
              </button>
            )}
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
              className="mt-2.5"
            />
          )}
        </div>

        {/* 1-Tap Free Nurse Heal CTA (shown only when party or healing flask actually needs recovery) */}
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
            className="wf-btn wf-btn-emerald mt-2.5 h-11 w-full justify-between px-3.5 text-xs"
          >
            <span className="flex items-center gap-2">
              <ItemSprite itemKey={freeHealItem.itemKey} alt={freeHealItem.nameZh} className="h-5 w-5" />
              <span>{freeHealItem.nameZh}</span>
            </span>
            <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10.5px] font-black">免费</span>
          </button>
        )}

        {resolvedStall !== 'shop' && profile ? (
          <ReststopStallPanel
            profile={profile}
            run={run}
            nodeId={activeNodeData.node.id}
            stallKind={resolvedStall}
            onRunUpdated={onRunUpdated}
            onFeedback={pushStallNotice}
          />
        ) : (
          <>
            {/* Sticky Shop Controls: Category Pills + ×1/×5 Toggle + Contextual Target Mon Strip */}
            {showStickyControls && (
          <div
            className="sticky top-0 z-20 -mx-3 mt-2.5 space-y-2 border-b border-[var(--wf-border-card)] px-3 py-2 backdrop-blur-md"
            style={{ backgroundColor: 'color-mix(in srgb, var(--wf-bg-shell) 92%, transparent)' }}
          >
            {(showCategoryTabs || hasStackableVisible) && (
              <div className="flex items-center gap-2">
                {showCategoryTabs ? (
                  <div
                    className={`no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto ${
                      groupedSections.length > 4
                        ? 'pr-4 [mask-image:linear-gradient(to_right,black_calc(100%-18px),transparent)]'
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter('all');
                        setConfirmShopKey(null);
                      }}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-black transition ${
                        activeFilter === 'all'
                          ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-xs'
                          : 'bg-[var(--wf-bg-panel)] text-[var(--wf-ink-muted)]'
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
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-black transition ${
                          activeFilter === g.id
                            ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-xs'
                            : 'bg-[var(--wf-bg-panel)] text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        {g.tabLabel}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="min-w-0 flex-1 text-[11px] font-black text-[var(--wf-ink-muted)]">
                    批量购买
                  </span>
                )}

                {hasStackableVisible && (
                  <div
                    role="group"
                    aria-label="购买数量"
                    className="flex shrink-0 items-center rounded-lg border border-[var(--wf-seg-border)] bg-[var(--wf-seg-bg)] p-0.5"
                  >
                    {([1, 5] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setBuyQty(q);
                          setConfirmShopKey(null);
                        }}
                        className={`font-pixel-num rounded-md px-2 py-0.5 text-[10.5px] font-black transition ${
                          buyQty === q
                            ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-xs'
                            : 'text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        ×{q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {showTargetPicker && (
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 text-[10px] font-black text-[var(--wf-ink-muted)]">作用</span>
                <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
                  {run.party.map((m) => {
                    const effTera = m.teraType || m.types?.[0] || 'Normal';
                    const active = selectedDaycareUid === m.uid;
                    return (
                      <button
                        key={m.uid}
                        type="button"
                        onClick={() => {
                          onSelectDaycareTarget(m.uid);
                          setConfirmShopKey(null);
                        }}
                        className={`flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[10.5px] font-black transition ${
                          active
                            ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-xs'
                            : 'bg-[var(--wf-bg-panel)] text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} variant="gen5" className="h-5 w-5" />
                        <span>{getSpeciesZh(m.speciesId, m.name)}</span>
                        {visibleHasMint && <span className="opacity-85">·{getNatureZh(m.nature)}</span>}
                        {visibleHasTera && (
                          <span className="inline-flex items-center" title={`太晶·${getTypeZh(effTera)}`}>
                            <GimmickIcon kind="tera" teraType={effTera} className="h-3.5 w-3.5" />
                          </span>
                        )}
                        {visibleHasGmax &&
                          (m.gigantamax ? (
                            <span className="opacity-90">·已超极巨</span>
                          ) : GMAX_CAPABLE_SPECIES.has(m.speciesId) ? (
                            <span className="opacity-85">·可超极巨</span>
                          ) : null)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

            {/* Grouped Single-Panel Shop Shelf */}
            <div data-testid="reststop-shelf" className="wf-panel mt-2.5 overflow-hidden">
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
          </>
        )}
      </div>

      {/* Sticky Bottom Leave Reststop CTA */}
      <div className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-3.5 py-2.5">
        <button
          type="button"
          disabled={busyNodeAction}
          onClick={() => void onLeaveReststop()}
          className="wf-btn wf-btn-gold h-11 w-full text-sm"
        >
          继续冒险 →
        </button>
      </div>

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
          {(() => {
            const offer = activeNodeData.reststopRandoman.offerMon;
            return (
              <div className="border-b border-[var(--wf-border-card)] pb-3">
                <div className="flex items-center gap-3">
                  <PokemonSprite
                    speciesId={offer.speciesId}
                    dexNum={offer.dexNum}
                    shiny={offer.shiny}
                    variant="sky-gen9"
                    className="h-14 w-14 shrink-0 object-contain"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black text-[#7c3aed] dark:text-[#c4b5fd]">可换得</span>
                      <div className="flex items-center gap-0.5">
                        {(offer.types ?? []).map((t) => (
                          <TypeBadge key={t} type={t} size="xs" iconOnly />
                        ))}
                      </div>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 truncate text-sm font-black text-[var(--wf-ink)]">
                      {offer.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                      <span className="truncate">{getSpeciesZh(offer.speciesId, offer.name)}</span>
                      <span className="font-pixel-num ml-1 shrink-0 text-xs text-[color:var(--skin-accent-strong)]">
                        Lv.{Math.max(8, run.levelCap - 2)}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                      {getNatureZh(offer.nature)} · {getAbilityZh(offer.ability, offer.ability)}
                    </div>
                  </div>
                </div>
                {offer.moves.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {offer.moves.slice(0, 4).map((mv, idx) => (
                      <span
                        key={`${mv.id}-${idx}`}
                        className="inline-flex items-center gap-1 rounded-md bg-[var(--wf-bg-card)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--wf-ink)]"
                      >
                        <TypeBadge type={mv.type} size="xs" iconOnly />
                        <span>{getMoveZh(mv.id, mv.name)}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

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
            {run.party.map((m) => (
              <PartyMonCard
                key={m.uid}
                speciesId={m.speciesId}
                name={m.name}
                dexNum={m.dexNum}
                shiny={m.shiny}
                level={m.level}
                hp={m.currentHp}
                maxHp={m.maxHp}
                item={m.item}
                disabled={reststopRandomanBusy || run.money < 1000}
                onClick={() => void onRandomanTrade(m.uid)}
                badge={<span className="font-sans text-[10px] font-bold text-[#7c3aed] dark:text-[#c4b5fd]">交换</span>}
              />
            ))}
          </div>
        </WfModal>
      )}
    </div>
  );
}
