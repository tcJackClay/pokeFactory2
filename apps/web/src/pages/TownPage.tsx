import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { withBase, apiFetch } from '../utils/basePath';
import { getSpeciesZh } from '@rogue/assets/client';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import {
  BERRY_MAX_PENDING_ROUNDS,
  getBerryYieldPerRound,
  getCharacterCardById,
  getHubShopDiscount,
  getHubStartMoneyBonus,
  getHubUpgradeById,
  getMaxFlaskCharges,
  getTownDistrictById,
  getTownDistrictStatus,
  getUniqueLabMaxLocked,
  getUnlockedGimmicks,
  HUB_UPGRADES_CATALOG,
  isCampaignsUnlocked,
  isDoublesUnlocked,
  isHardDifficultyUnlocked,
  isHealingFlaskUnlocked,
  isLabDexRulesUnlocked,
  TOWN_DISTRICTS_CATALOG,
  TOWN_STYLES_CATALOG,
} from '@rogue/core';
import type {
  HubUpgradeDefinition,
  HubUpgradeId,
  PlayerProfile,
  RunLaunchConfig,
  TownDistrictId,
  TownDistrictStatus,
  TownStyleId,
} from '@rogue/shared';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Coins,
  Hammer,
  Lock,
  Moon,
  Palette,
  Sun,
} from 'lucide-react';
import { BerryFlatIcon, GimmickIcon, PokeballStatusIcon, SafariGrassIcon, StorageCrateIcon } from '../components/BattleIcons';
import type { CultivationTab } from '../components/PartnerCultivationSheet';
import { ItemSprite } from '../components/ItemSprite';
import { PokemonSprite } from '../components/PokemonSprite';
import { ShinyIcon } from '../components/ShinyIcon';
import { NoticeBar, WfEmptyState, WfSegment } from '../components/WfUi';
import { battleAudio } from '../utils/battleAudio';

const PartnerCultivationSheet = lazy(() =>
  import('../components/PartnerCultivationSheet').then((m) => ({ default: m.PartnerCultivationSheet }))
);
const TownBakeryPanel = lazy(() =>
  import('../components/TownBakeryPanel').then((m) => ({ default: m.TownBakeryPanel }))
);
const TownDaycarePanel = lazy(() =>
  import('../components/TownGoldPanels').then((m) => ({ default: m.TownDaycarePanel }))
);
const TownMoveDojoPanel = lazy(() =>
  import('../components/TownGoldPanels').then((m) => ({ default: m.TownMoveDojoPanel }))
);
const TownPreRunSuppliesPanel = lazy(() =>
  import('../components/TownGoldPanels').then((m) => ({ default: m.TownPreRunSuppliesPanel }))
);
const TownUniqueLabPanel = lazy(() =>
  import('../components/TownGoldPanels').then((m) => ({ default: m.TownUniqueLabPanel }))
);

const TOWN_STYLE_THEMES: Record<TownStyleId, { dayBg: string; nightBg: string }> = {
  wooden: {
    dayBg: 'linear-gradient(180deg, #56ccf2 0%, #9ce7df 55%, #7ad899 100%)',
    nightBg: 'linear-gradient(180deg, #132245 0%, #1d3563 55%, #194240 100%)',
  },
  red_brick: {
    dayBg: 'linear-gradient(180deg, #fb923c 0%, #fdba74 52%, #b45309 100%)',
    nightBg: 'linear-gradient(180deg, #2b1725 0%, #4a2030 55%, #3b1d1a 100%)',
  },
  flowers: {
    dayBg: 'linear-gradient(180deg, #f472b6 0%, #fbcfe8 52%, #6ee7b7 100%)',
    nightBg: 'linear-gradient(180deg, #2d1b4e 0%, #4c1d59 55%, #1e3a4c 100%)',
  },
  gym_fort: {
    dayBg: 'linear-gradient(180deg, #38bdf8 0%, #818cf8 55%, #475569 100%)',
    nightBg: 'linear-gradient(180deg, #0f172a 0%, #1e1b4b 55%, #1e293b 100%)',
  },
  champion_hall: {
    dayBg: 'linear-gradient(180deg, #f59e0b 0%, #fde68a 52%, #fb923c 100%)',
    nightBg: 'linear-gradient(180deg, #1f1636 0%, #422006 55%, #312e81 100%)',
  },
};

type StateFilter = 'ALL' | TownDistrictStatus;

interface TownPageProps {
  profile: PlayerProfile | null;
  ensureProfile: () => Promise<PlayerProfile | null>;
  onProfileUpdated: (profile: PlayerProfile) => void;
  launchConfig: RunLaunchConfig;
  focusDistrict?: { id: TownDistrictId; nonce: number } | null;
  focusStyle?: { id: TownStyleId; nonce: number } | null;
  onGoPcBox: () => void;
  onGoAdventure?: () => void;
  onGoSafari?: () => void;
}

interface UpgradeBranchGroup {
  branchId: string;
  branchZh: string;
  items: HubUpgradeDefinition[];
}

function groupUpgradesByBranch(upgrades: HubUpgradeDefinition[]): UpgradeBranchGroup[] {
  const map = new Map<string, UpgradeBranchGroup>();
  for (const u of upgrades) {
    const existing = map.get(u.branchId);
    if (existing) {
      existing.items.push(u);
    } else {
      map.set(u.branchId, { branchId: u.branchId, branchZh: u.branchZh, items: [u] });
    }
  }
  const groups = Array.from(map.values());
  for (const g of groups) {
    g.items.sort((a, b) => (a.tier ?? 1) - (b.tier ?? 1));
  }
  return groups;
}

export function TownPage({
  profile,
  ensureProfile,
  onProfileUpdated,
  launchConfig,
  focusDistrict,
  focusStyle,
  onGoPcBox,
  onGoAdventure,
  onGoSafari,
}: TownPageProps) {
  const cardContainerRefs = useRef<Partial<Record<TownDistrictId, HTMLDivElement | null>>>({});
  const stageRef = useRef<HTMLElement | null>(null);
  const [highlightStyleId, setHighlightStyleId] = useState<TownStyleId | null>(null);

  const [isNight, setIsNight] = useState(false);
  const [stylePickerOpen, setStylePickerOpen] = useState(false);
  const [styleError, setStyleError] = useState<string | null>(null);
  const [townNotice, setTownNotice] = useState<string | null>(null);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [stateFilter, setStateFilter] = useState<StateFilter>('ALL');
  const [expandedDistrictId, setExpandedDistrictId] = useState<TownDistrictId | null>(null);
  const [districtSubTab, setDistrictSubTab] = useState<Partial<Record<TownDistrictId, 'use' | 'upgrade'>>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!focusDistrict) return;
    setStateFilter('ALL');
    setExpandedDistrictId(focusDistrict.id);
    setDistrictSubTab((prev) => ({ ...prev, [focusDistrict.id]: 'upgrade' }));
    const timer = window.setTimeout(() => {
      cardContainerRefs.current[focusDistrict.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusDistrict]);

  // Deep link from Settings → 主题皮肤: open the style picker and spotlight the requested skin
  useEffect(() => {
    if (!focusStyle) return;
    setStyleError(null);
    setStylePickerOpen(true);
    setHighlightStyleId(focusStyle.id);
    const timer = window.setTimeout(() => {
      stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    const clear = window.setTimeout(() => setHighlightStyleId(null), 2600);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clear);
    };
  }, [focusStyle]);

  const supplies = profile?.buildingSupplies ?? 0;
  const money = profile?.money ?? 0;
  const hubBerries = profile?.hubBerries ?? 0;
  const pendingBerryHarvest = profile?.pendingBerryHarvest ?? 0;
  const pendingBerryRounds = profile?.pendingBerryRounds ?? 0;
  const safariWildCount = profile?.safariWildPool?.length ?? 0;
  const safariBalls = profile?.safariBag?.safari ?? profile?.safariBalls ?? 3;
  const builtSet = useMemo(() => new Set(profile?.hubUpgrades ?? []), [profile?.hubUpgrades]);
  const activeStyleId: TownStyleId = profile?.townStyle ?? 'wooden';
  const unlockedStyleSet = useMemo(
    () => new Set<TownStyleId>(profile?.unlockedTownStyles ?? ['wooden']),
    [profile?.unlockedTownStyles]
  );
  const activeStyleMeta =
    TOWN_STYLES_CATALOG.find((s) => s.id === activeStyleId) ?? TOWN_STYLES_CATALOG[0];

  const hardDiffUnlocked = isHardDifficultyUnlocked(profile?.hubUpgrades);
  const doublesUnlocked = isDoublesUnlocked(profile?.hubUpgrades);
  const campaignsUnlocked = isCampaignsUnlocked(profile?.hubUpgrades);
  const labDexRulesUnlocked = isLabDexRulesUnlocked(profile?.hubUpgrades);
  const flaskUnlocked = isHealingFlaskUnlocked(profile?.hubUpgrades);
  const maxFlaskCharges = getMaxFlaskCharges(profile?.hubUpgrades);
  const unlockedGimmicks = getUnlockedGimmicks(profile?.hubUpgrades);
  const berryYieldPerRound = getBerryYieldPerRound(profile?.townDistricts, profile?.hubUpgrades);
  const hubShopDiscount = getHubShopDiscount(profile?.townDistricts, profile?.hubUpgrades);
  const activeCard = getCharacterCardById(profile?.equippedCardId || 'brendan');
  const cardStartBonus = activeCard?.startBonusMoney ?? 0;
  const effectiveBagWipe = labDexRulesUnlocked && Boolean(launchConfig.bagWipe);
  const bankStartBonus = effectiveBagWipe
    ? 0
    : getHubStartMoneyBonus(profile?.townDistricts, profile?.hubUpgrades, profile?.hubBag?.coinCases);
  const startMoneyPreview = 600 + cardStartBonus + bankStartBonus;
  const [cultivateSheet, setCultivateSheet] = useState<{ tab: CultivationTab; uid?: string } | null>(null);
  const pcMons = profile?.safariMons ?? [];
  const defaultCultivateUid =
    (profile?.preferredStarterUid && pcMons.find((m) => m.uid === profile.preferredStarterUid)?.uid) ||
    pcMons.find((m) => m.speciesId === profile?.preferredStarterSpeciesId)?.uid ||
    pcMons[0]?.uid ||
    '';

  const ownedChoices = useMemo(() => {
    const ids = Array.from(new Set(profile?.safariSpeciesIds ?? []));
    const shinySet = new Set(profile?.shinySafariSpeciesIds ?? []);
    return ids.map((id) => {
      const dex = getDexSpeciesById(id);
      return {
        id,
        dexNum: dex?.num ?? 0,
        zhName: getSpeciesZh(id, dex?.name ?? id),
        shiny: shinySet.has(id),
      };
    });
  }, [profile?.safariSpeciesIds, profile?.shinySafariSpeciesIds]);

  const preferredStarter = profile?.preferredStarterSpeciesId ?? ownedChoices[0]?.id ?? '';
  const preferredPartner = profile?.preferredDaycarePartnerId ?? '';

  const starterMonInfo = useMemo(() => {
    const rec =
      (profile?.preferredStarterUid && pcMons.find((m) => m.uid === profile.preferredStarterUid)) ||
      pcMons.find((m) => m.speciesId === preferredStarter);
    if (rec) {
      const dex = getDexSpeciesById(rec.speciesId);
      return {
        id: rec.speciesId,
        dexNum: dex?.num ?? rec.dexNum ?? 0,
        zhName: rec.uniqueMeta?.titleZh || getSpeciesZh(rec.speciesId, dex?.name ?? rec.name ?? rec.speciesId),
        shiny: Boolean(rec.shiny),
      };
    }
    return ownedChoices.find((c) => c.id === preferredStarter) ?? null;
  }, [pcMons, ownedChoices, preferredStarter, profile?.preferredStarterUid]);
  const partnerMonInfo = useMemo(() => {
    const rec =
      (profile?.preferredDaycarePartnerUid &&
        pcMons.find((m) => m.uid === profile.preferredDaycarePartnerUid)) ||
      (preferredPartner ? pcMons.find((m) => m.speciesId === preferredPartner) : undefined);
    if (rec) {
      const dex = getDexSpeciesById(rec.speciesId);
      return {
        id: rec.speciesId,
        dexNum: dex?.num ?? rec.dexNum ?? 0,
        zhName: rec.uniqueMeta?.titleZh || getSpeciesZh(rec.speciesId, dex?.name ?? rec.name ?? rec.speciesId),
        shiny: Boolean(rec.shiny),
      };
    }
    return ownedChoices.find((c) => c.id === preferredPartner) ?? null;
  }, [pcMons, ownedChoices, preferredPartner, profile?.preferredDaycarePartnerUid]);

  const enrichedDistricts = useMemo(
    () =>
      TOWN_DISTRICTS_CATALOG.map((dist) => {
        const status = getTownDistrictStatus(
          profile?.townDistricts,
          profile?.hubUpgrades,
          dist.id,
          { hallOfFameCount: profile?.hallOfFameCount ?? 0 }
        );
        const upgrades = HUB_UPGRADES_CATALOG.filter((u) => u.districtId === dist.id);
        const branches = groupUpgradesByBranch(upgrades);
        const builtCount = upgrades.filter((u) => builtSet.has(u.id)).length;
        const canConstruct =
          status === 'BUILDABLE' && supplies >= dist.costSupplies && money >= dist.costMoney;
        const canUpgrade =
          status === 'BUILT' &&
          upgrades.some(
            (u) =>
              !builtSet.has(u.id) &&
              (!u.requiresUpgradeId || builtSet.has(u.requiresUpgradeId)) &&
              supplies >= u.costSupplies &&
              money >= u.costMoney
          );
        const hasPendingAction =
          status === 'BUILT' &&
          ((dist.id === 'town_square' && Boolean(profile?.ballGuyAvailable)) ||
            (dist.id === 'berry_field' && pendingBerryHarvest > 0) ||
            (dist.id === 'daycare' &&
              (profile?.pendingBreederEgg?.gymsRemaining === 0 ||
                (builtSet.has('town_daycare_exp') && (profile?.daycareGrowthCharges ?? 0) > 0))));

        const berrySummary =
          pendingBerryHarvest > 0 ? (
            <span className="inline-flex items-center gap-0.5">
              <span>可收 {pendingBerryHarvest}</span>
              <BerryFlatIcon className="h-3 w-3" />
              <span>· {pendingBerryRounds}/{BERRY_MAX_PENDING_ROUNDS}轮</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex items-center gap-0.5">
                <span>{berryYieldPerRound}</span>
                <BerryFlatIcon className="h-3 w-3" />
                <span>/轮</span>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5" title={`树果仓 ${hubBerries}`}>
                <StorageCrateIcon className="h-3 w-3" />
                <span>{hubBerries}</span>
              </span>
            </span>
          );
        const martDiscount = hubShopDiscount <= 0.9 ? '9折' : '95折';

        const safariTags = [
          builtSet.has('hub_safari_expand') ? '8槽' : '',
          builtSet.has('hub_safari_radar') ? '雷达' : '',
          builtSet.has('hub_safari_legends') ? '传说' : '',
        ]
          .filter(Boolean)
          .join(' · ');

        const summaryLine: import('react').ReactNode =
          dist.id === 'town_square'
            ? [
                hardDiffUnlocked ? '双打·残酷·种子' : '基础难度',
                campaignsUnlocked ? '特殊挑战' : '',
                builtSet.has('hub_move_relearner') ? '招式道场' : '',
              ]
                .filter(Boolean)
                .join(' · ')
            : dist.id === 'prof_lab'
              ? [
                  labDexRulesUnlocked ? '进阶规则' : '基础规则',
                  builtSet.has('town_lab_starter_iv') ? '随机/新领2V·野怪+4' : '',
                  builtSet.has('town_lab_shiny_research') ? '闪光×2' : '',
                  builtSet.has('town_lab_unique_mon')
                    ? `独特 ${(profile?.uniqueLabOffers ?? []).filter((o) => o.locked).length}/${getUniqueLabMaxLocked(profile?.hubUpgrades)}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : dist.id === 'safari_zone'
                ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-0.5" title={`原野池 ${safariWildCount}`}>
                      <SafariGrassIcon className="h-3 w-3" />
                      <span>{safariWildCount}</span>
                    </span>
                    <span className="inline-flex items-center gap-0.5" title={`原野球 ${safariBalls}`}>
                      <PokeballStatusIcon alive className="h-3 w-3" />
                      <span>{safariBalls}</span>
                    </span>
                    {safariTags && <span>· {safariTags}</span>}
                  </span>
                )
                : dist.id === 'challenge_frontier'
                  ? `台座 ${unlockedGimmicks.length}/4`
                  : dist.id === 'daycare'
                    ? [
                        builtSet.has('town_daycare_exp')
                          ? `特训 ${profile?.daycareGrowthCharges ?? 0}`
                          : '',
                        builtSet.has('hub_daycare_phone') ? '无线电话' : '',
                        builtSet.has('hub_daycare_breeder')
                          ? profile?.pendingBreederEgg
                            ? `孵蛋 ${profile.pendingBreederEgg.gymsRemaining}馆`
                            : '寻蛋师'
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || '已建成'
                    : dist.id === 'berry_field'
                      ? (
                        <span className="inline-flex items-center gap-1">
                          <span>{flaskUnlocked ? `水壶 ${maxFlaskCharges}/3次` : '待研水壶'} ·</span>
                          {berrySummary}
                        </span>
                      )
                      : dist.id === 'market'
                        ? [
                            effectiveBagWipe ? `启动 ₽${startMoneyPreview}(裸包)` : `启动 ₽${startMoneyPreview}`,
                            builtSet.has('town_market_bakery') ? '烘焙坊' : '',
                            builtSet.has('town_market_treats') ? '薄荷铺' : '',
                            builtSet.has('hub_market_bank') ? '派息10%(上限800)' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : [
                            `全商店${martDiscount}`,
                            builtSet.has('town_marts_pokeballs') ? '特殊球' : '',
                            builtSet.has('town_marts_tms') ? 'TM' : '',
                            builtSet.has('town_marts_enhancers') ? '进化铺' : '',
                            builtSet.has('town_marts_held') ? '携带物' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ');

        return {
          ...dist,
          status,
          upgrades,
          branches,
          builtCount,
          totalCount: upgrades.length,
          canConstruct,
          canUpgrade,
          hasPendingAction,
          summaryLine,
          imageSrc: withBase(`/town-buildings/${dist.id}.png`),
        };
      }),
    [
      profile?.townDistricts,
      profile?.hubUpgrades,
      profile?.hallOfFameCount,
      profile?.ballGuyAvailable,
      builtSet,
      supplies,
      money,
      hardDiffUnlocked,
      campaignsUnlocked,
      labDexRulesUnlocked,
      flaskUnlocked,
      maxFlaskCharges,
      unlockedGimmicks.length,
      berryYieldPerRound,
      hubBerries,
      pendingBerryHarvest,
      pendingBerryRounds,
      safariWildCount,
      safariBalls,
      hubShopDiscount,
      startMoneyPreview,
      effectiveBagWipe,
      profile?.uniqueLabOffers,
      profile?.daycareGrowthCharges,
      profile?.pendingBreederEgg?.gymsRemaining,
    ]
  );

  const builtList = useMemo(
    () => enrichedDistricts.filter((d) => d.status === 'BUILT'),
    [enrichedDistricts]
  );
  const buildableList = useMemo(
    () => enrichedDistricts.filter((d) => d.status === 'BUILDABLE'),
    [enrichedDistricts]
  );
  const lockedList = useMemo(
    () => enrichedDistricts.filter((d) => d.status === 'LOCKED'),
    [enrichedDistricts]
  );

  const totalBuiltUpgrades = builtSet.size;
  const totalUpgrades = HUB_UPGRADES_CATALOG.length;

  const toggleExpandCard = (id: TownDistrictId) => {
    setErrorMsg(null);
    if (expandedDistrictId === id) {
      setExpandedDistrictId(null);
      return;
    }
    setExpandedDistrictId(id);
    window.requestAnimationFrame(() => {
      cardContainerRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const jumpToDistrict = (id: TownDistrictId) => {
    setStateFilter('ALL');
    setErrorMsg(null);
    setExpandedDistrictId(id);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        cardContainerRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  };

  const withProfile = async (): Promise<PlayerProfile | null> =>
    profile ?? (await ensureProfile());

  const handleConstructDistrict = async (districtId: TownDistrictId) => {
    if (busyKey) return;
    const p = await withProfile();
    if (!p) return;
    setBusyKey(`district:${districtId}`);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/profile/${p.id}/town-unlock-district`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ districtId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setErrorMsg(data.error || '建造失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setExpandedDistrictId(districtId);
    } catch {
      setErrorMsg('网络异常，建造失败');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuildUpgrade = async (upgradeId: HubUpgradeId) => {
    if (busyKey) return;
    const p = await withProfile();
    if (!p) return;
    setBusyKey(`upgrade:${upgradeId}`);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/profile/${p.id}/hub-upgrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upgradeId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setErrorMsg(data.error || '升级失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
    } catch {
      setErrorMsg('网络异常，升级失败');
    } finally {
      setBusyKey(null);
    }
  };

  const handleHarvestBerries = async () => {
    if (busyKey) return;
    const p = await withProfile();
    if (!p) return;
    setBusyKey('berry:harvest');
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/profile/${p.id}/berry-harvest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        harvested?: number;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setErrorMsg(data.error || '采摘失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
    } catch {
      setErrorMsg('网络异常，采摘失败');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSelectOrUnlockStyle = async (styleId: TownStyleId) => {
    if (busyKey) return;
    const styleMeta = TOWN_STYLES_CATALOG.find((s) => s.id === styleId);
    if (!styleMeta) return;
    const p = await withProfile();
    if (!p) return;
    const isUnlocked = styleMeta.price === 0 || unlockedStyleSet.has(styleId);
    setBusyKey(`style:${styleId}`);
    setStyleError(null);
    try {
      const endpoint = isUnlocked
        ? `/api/profile/${p.id}/town-style`
        : `/api/profile/${p.id}/town/unlock-style`;
      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ styleId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        profile?: PlayerProfile;
        error?: string;
      };
      if (res.ok && data.profile) {
        if (isUnlocked) battleAudio.playHeal();
        else battleAudio.playCaptureSuccess();
        onProfileUpdated(data.profile);
        setStylePickerOpen(false);
        setStyleError(null);
      } else {
        setStyleError(data.error || '切换城镇风貌失败');
      }
    } catch {
      setStyleError('网络异常，切换城镇风貌失败');
    } finally {
      setBusyKey(null);
    }
  };

  const renderBranchUpgrades = (
    dist: (typeof enrichedDistricts)[number],
    interactive: boolean
  ) => (
    <div className="divide-y divide-[var(--wf-border-card)]">
      {dist.branches.map((branch) => {
        const builtCount = branch.items.filter((u) => builtSet.has(u.id)).length;
        const totalLevels = branch.items.length;
        const nextItem = branch.items.find((u) => !builtSet.has(u.id));
        const item = nextItem ?? branch.items[totalLevels - 1];
        const isMaxed = !nextItem;
        const missingPrereq =
          !isMaxed && item.requiresUpgradeId && !builtSet.has(item.requiresUpgradeId)
            ? getHubUpgradeById(item.requiresUpgradeId)
            : null;
        const canAfford =
          interactive &&
          !isMaxed &&
          !missingPrereq &&
          supplies >= item.costSupplies &&
          money >= item.costMoney;
        const isBusy = busyKey === `upgrade:${item.id}`;

        return (
          <div
            key={branch.branchId}
            className="flex items-center justify-between gap-2.5 py-2 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-extrabold text-[var(--wf-ink)]">
                  {item.nameZh}
                </span>
                {totalLevels > 1 && (
                  <span
                    className={`font-pixel-num shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                      isMaxed
                        ? 'bg-emerald-500/15 text-emerald-600'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    Lv.{builtCount}/{totalLevels}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--wf-ink-muted)]">
                {item.descZh}
              </p>
              {missingPrereq && (
                <p className="mt-0.5 text-[10px] font-bold text-[#e0760c]">
                  需先升级「{missingPrereq.nameZh}」
                </p>
              )}
            </div>

            {!interactive ? (
              <span className="font-pixel-num shrink-0 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                ◈{item.costSupplies}
              </span>
            ) : isMaxed ? (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-[color:var(--skin-accent)]/15 px-2.5 py-1 text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                <CheckCircle2 className="h-3 w-3" />
                满级
              </span>
            ) : (
              <button
                type="button"
                disabled={!canAfford || Boolean(busyKey)}
                onClick={() => handleBuildUpgrade(item.id)}
                className={`wf-btn shrink-0 flex-col px-2.5 py-1 text-[10.5px] ${
                  canAfford ? 'wf-btn-gold' : 'wf-btn-slate'
                }`}
              >
                <span>{isBusy ? '升级中…' : '升级'}</span>
                <span className="font-pixel-num text-[9.5px] font-bold opacity-95">
                  ◈{item.costSupplies}
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderUnlockedSummaryStrip = (dist: (typeof enrichedDistricts)[number]) => {
    if (dist.id === 'town_square' || dist.id === 'prof_lab' || dist.id === 'challenge_frontier') {
      return (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2 text-[11px]">
          <span className="flex items-center gap-1.5 font-bold text-[color:var(--skin-accent-strong)]">
            {dist.id === 'challenge_frontier' && <GimmickIcon kind="mega" className="h-3.5 w-3.5" />}
            <span>已生效：{dist.summaryLine}</span>
          </span>
          {onGoAdventure && (
            <button
              type="button"
              onClick={onGoAdventure}
              className="shrink-0 font-black text-[#0284c7]"
            >
              冒险配置 →
            </button>
          )}
        </div>
      );
    }

    if (dist.id === 'safari_zone') {
      return (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2 text-[11px]">
          <span className="font-bold text-[color:var(--skin-accent-strong)]">原野放归池 {safariWildCount} 只</span>
          {onGoSafari && (
            <button
              type="button"
              onClick={onGoSafari}
              className="wf-btn wf-btn-emerald h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
            >
              前往原野区 ›
            </button>
          )}
        </div>
      );
    }

    if (dist.id === 'daycare') {
      return (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2 text-[11px]">
          <span className="font-bold text-[color:var(--skin-accent-strong)]">已生效：{dist.summaryLine}</span>
          <button
            type="button"
            onClick={onGoPcBox}
            className="shrink-0 font-black text-[color:var(--skin-accent-strong)]"
          >
            电脑 →
          </button>
        </div>
      );
    }

    if (dist.id === 'berry_field') {
      return (
        <div className="flex flex-col gap-2 border-b border-[var(--wf-border-card)] pb-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-black">
            <span className="inline-flex items-center gap-1.5 text-emerald-600">
              <ItemSprite itemKey="sitrusberry" className="h-4.5 w-4.5" />
              <span>
                待收篮 {pendingBerryHarvest} 颗
                <span className="font-pixel-num ml-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  ({pendingBerryRounds}/{BERRY_MAX_PENDING_ROUNDS}轮 · {berryYieldPerRound}颗/轮)
                </span>
              </span>
            </span>
            <button
              type="button"
              disabled={pendingBerryHarvest <= 0 || Boolean(busyKey)}
              onClick={handleHarvestBerries}
              className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                pendingBerryHarvest > 0 ? 'wf-btn-emerald' : 'wf-btn-slate'
              }`}
            >
              {busyKey === 'berry:harvest' ? '采摘中…' : '一键全收'}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold">
            <span className="inline-flex items-center gap-1 text-[color:var(--skin-accent-strong)]">
              <GimmickIcon kind="healing_flask" className="h-3.5 w-3.5" />
              {flaskUnlocked ? `随身水壶 ${maxFlaskCharges}/3 次（自动携带）` : '水壶未解锁'}
            </span>
            <span className="font-pixel-num text-[var(--wf-ink-muted)]">
              树果仓 {hubBerries} 颗（过关成熟）
            </span>
          </div>
        </div>
      );
    }

    if (dist.id === 'marts') {
      return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--wf-border-card)] pb-2 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 text-[color:var(--skin-accent-strong)]">
            <ItemSprite itemKey="greatball" className="h-4 w-4" />
            永久局外背包 · 全商店 {hubShopDiscount <= 0.9 ? '9 折' : '95 折'}
          </span>
          {builtSet.has('town_marts_pokeballs') && (
            <span className="inline-flex items-center gap-1 text-[#e0760c]">
              <ItemSprite itemKey="ultraball" className="h-4 w-4" />
              {builtSet.has('town_marts_pokeballs_plus') ? '全系特种球柜' : '基础球柜'}
            </span>
          )}
          {builtSet.has('town_marts_tms') && (
            <span className="inline-flex items-center gap-1 text-[#6366f1]">
              <ItemSprite itemKey="tm-normal" className="h-4 w-4" />
              {builtSet.has('town_marts_tms_plus') ? '全套永久TM' : '基础TM柜'}
            </span>
          )}
          {builtSet.has('town_marts_enhancers') && (
            <span className="inline-flex items-center gap-1 text-[#0f766e]">
              <ItemSprite itemKey="firestone" className="h-4 w-4" />
              进化强化铺
            </span>
          )}
          {builtSet.has('town_marts_held') && (
            <span className="inline-flex items-center gap-1 text-[#0284c7]">
              <ItemSprite itemKey="leftovers" className="h-4 w-4" />
              携带道具行商
            </span>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2 text-[11px] font-bold">
        <span className="inline-flex items-center gap-1 text-[#e0760c]">
          <ItemSprite itemKey="amuletcoin" className="h-4 w-4" />
          出发资金 ₽{startMoneyPreview}
          {effectiveBagWipe && (
            <span className="rounded bg-rose-500/15 px-1 text-[9.5px] font-black text-rose-600">
              裸包
            </span>
          )}
        </span>
        <span
          className={
            builtSet.has('hub_market_bank')
              ? 'inline-flex items-center gap-1 text-[color:var(--skin-accent-strong)]'
              : 'text-[var(--wf-ink-muted)]'
          }
        >
          <Coins className="h-3.5 w-3.5" />
          {builtSet.has('hub_market_bank') ? 'Boss 10% 派息(上限₽800)' : '树果摊已开放'}
        </span>
      </div>
    );
  };

  const renderDistrictCard = (dist: (typeof enrichedDistricts)[number]) => {
    const isExpanded = expandedDistrictId === dist.id;
    const isMaxed =
      dist.status === 'BUILT' && dist.totalCount > 0 && dist.builtCount >= dist.totalCount;
    const prereqDistrict = dist.requiresDistrictId
      ? getTownDistrictById(dist.requiresDistrictId)
      : undefined;

    const cardFrameCls =
      dist.status === 'BUILT'
        ? isExpanded
          ? 'wf-panel !border-[color:var(--skin-accent)] ring-2 ring-[color:var(--skin-accent)]/25'
          : 'wf-panel wf-card-interactive'
        : dist.status === 'BUILDABLE'
          ? isExpanded
            ? 'wf-panel !border-[#ff9421] ring-2 ring-[#ff9421]/25'
            : 'wf-panel !border-dashed !border-[#ff9421]/75'
          : isExpanded
            ? 'wf-panel !border-[var(--wf-border-panel)]'
            : 'wf-card !border-dashed opacity-85';

    return (
      <div
        key={dist.id}
        ref={(el) => {
          cardContainerRefs.current[dist.id] = el;
        }}
        className={`overflow-hidden transition ${cardFrameCls}`}
      >
        <div className="flex items-stretch">
          <button
            type="button"
            onClick={() => toggleExpandCard(dist.id)}
            aria-expanded={isExpanded}
            className="theme-keep-dark relative h-[90px] w-[122px] shrink-0 overflow-hidden border-r border-[var(--wf-border-card)] bg-slate-900 text-left"
          >
            <img
              src={dist.imageSrc}
              alt={dist.nameZh}
              draggable={false}
              className={`pixelated h-full w-full object-cover ${
                dist.status === 'BUILT'
                  ? ''
                  : dist.status === 'BUILDABLE'
                    ? 'brightness-90 saturate-75'
                    : 'brightness-60 grayscale'
              }`}
            />
            <span
              className={`wf-keep-white font-pixel-num absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-black shadow ${
                dist.status === 'BUILT'
                  ? isMaxed
                    ? 'bg-[#16a34a] text-white'
                    : 'bg-[#243447]/85 text-white'
                  : dist.status === 'BUILDABLE'
                    ? 'bg-[#ff9421] text-white'
                    : 'bg-[#243447]/85 text-slate-200'
              }`}
            >
              {dist.status === 'LOCKED' && <Lock className="h-2.5 w-2.5" />}
              {dist.status === 'BUILT'
                ? isMaxed
                  ? '满级'
                  : `${dist.builtCount}/${dist.totalCount}`
                : dist.status === 'BUILDABLE'
                  ? '待建造'
                  : '待解锁'}
            </span>
          </button>

          <div className="flex min-w-0 flex-1 flex-col justify-between p-2.5">
            <button
              type="button"
              onClick={() => toggleExpandCard(dist.id)}
              aria-expanded={isExpanded}
              className="min-w-0 text-left"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h3 className="truncate text-[13px] font-black text-[var(--wf-ink)]">
                    {dist.nameZh}
                  </h3>
                  {dist.branches.length > 1 && !isMaxed && (
                    <span className="shrink-0 rounded-full bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9px] font-black text-[var(--wf-ink-muted)]">
                      {dist.branches.length}条升级线
                    </span>
                  )}
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[var(--wf-ink-muted)] transition-transform duration-150 ${
                    isExpanded ? 'rotate-180 text-[color:var(--skin-accent-strong)]' : ''
                  }`}
                />
              </div>
              <p className="mt-0.5 line-clamp-1 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                {dist.status === 'BUILT'
                  ? dist.summaryLine
                  : dist.status === 'BUILDABLE'
                    ? dist.descZh
                    : dist.unlockConditionZh ?? '未满足解锁条件'}
              </p>
            </button>

            <div className="mt-1.5 flex items-center justify-between gap-1.5">
              {dist.status === 'BUILT' ? (
                <div className="flex items-center gap-1.5">
                  {(() => {
                    const ENTRY_CLS =
                      'wf-btn-slate !border-[color:var(--skin-accent)]/60 !text-[color:var(--skin-accent-ink)] dark:!text-[color:var(--skin-accent-light)]';
                    const pending: { label: string } | null =
                      dist.id === 'town_square' && profile?.ballGuyAvailable
                        ? { label: '球哥赠球!' }
                        : dist.id === 'berry_field' && pendingBerryHarvest > 0
                          ? { label: `收果 +${pendingBerryHarvest}` }
                          : dist.id === 'daycare' && profile?.pendingBreederEgg?.gymsRemaining === 0
                            ? { label: '可孵化!' }
                            : dist.id === 'daycare' &&
                                builtSet.has('town_daycare_exp') &&
                                (profile?.daycareGrowthCharges ?? 0) > 0
                              ? { label: `特训(${profile?.daycareGrowthCharges})` }
                              : null;
                    const entryLabel =
                      dist.id === 'market'
                        ? '培养/银行'
                        : dist.id === 'town_square' && builtSet.has('hub_move_relearner')
                          ? '进入道场'
                          : dist.id === 'marts'
                            ? '商店/背包'
                            : dist.id === 'daycare' &&
                                (builtSet.has('town_daycare_exp') || builtSet.has('hub_daycare_breeder'))
                              ? '培育屋'
                              : dist.id === 'prof_lab' && builtSet.has('town_lab_unique_mon')
                                ? '独特实验'
                                : null;
                    const actions: Array<{ key: string; label: string; tab: 'use' | 'upgrade'; cls: string; onClick?: () => void }> = [];
                    if (dist.id === 'safari_zone' && onGoSafari) {
                      actions.push({ key: 'go', label: '去原野 ›', tab: 'use', cls: 'wf-btn-emerald', onClick: onGoSafari });
                    }
                    if (pending) {
                      actions.push({ key: 'pending', label: pending.label, tab: 'use', cls: 'wf-btn-emerald' });
                    } else if (entryLabel) {
                      actions.push({ key: 'entry', label: entryLabel, tab: 'use', cls: ENTRY_CLS });
                    }
                    if (dist.canUpgrade) {
                      actions.push({ key: 'upgrade', label: '可升级', tab: 'upgrade', cls: 'wf-btn-gold' });
                    } else if (actions.length === 0) {
                      actions.push({ key: 'detail', label: isMaxed ? '查看详情' : '升级线', tab: 'upgrade', cls: 'wf-btn-slate' });
                    }
                    const activeTab = districtSubTab[dist.id];
                    return actions.slice(0, 2).map((a) => {
                      const isCurrent = isExpanded && !a.onClick && (activeTab ? activeTab === a.tab : true);
                      return (
                        <button
                          key={a.key}
                          type="button"
                          aria-pressed={isCurrent}
                          onClick={
                            a.onClick ??
                            (() => {
                              setDistrictSubTab((prev) => ({ ...prev, [dist.id]: a.tab }));
                              if (!isExpanded) toggleExpandCard(dist.id);
                            })
                          }
                          className={`wf-btn !rounded-lg px-2.5 py-1 text-[10.5px] ${a.cls} ${
                            isCurrent ? 'ring-2 ring-[color:var(--skin-accent)]/45' : ''
                          }`}
                        >
                          {a.label}
                        </button>
                      );
                    });
                  })()}
                </div>
              ) : dist.status === 'BUILDABLE' ? (
                <>
                  <span className="font-pixel-num text-[10.5px] font-black text-[#e0760c]">
                    ◈{dist.costSupplies} 建材
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleExpandCard(dist.id)}
                    className={`wf-btn !rounded-lg px-2.5 py-1 text-[10.5px] ${
                      dist.canConstruct ? 'wf-btn-gold' : 'wf-btn-slate'
                    }`}
                  >
                    {isExpanded ? '收起' : dist.canConstruct ? '去建造' : '蓝图'}
                  </button>
                </>
              ) : (
                <>
                  <span className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {prereqDistrict ? `需先建 ${prereqDistrict.nameZh}` : '未解锁'}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleExpandCard(dist.id)}
                    className="wf-btn wf-btn-slate shrink-0 !rounded-lg px-2.5 py-0.5 text-[10px]"
                  >
                    {isExpanded ? '收起' : '详情'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {isExpanded && (
          <div className="border-t border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] px-3 py-2.5">
            {errorMsg && (
              <NoticeBar
                tone="error"
                variant="inline"
                onDismiss={() => setErrorMsg(null)}
                className="mb-2"
              >
                {errorMsg}
              </NoticeBar>
            )}

            {dist.status === 'BUILT' && (() => {
              const hasAnyMarketUpgrade =
                builtSet.has('town_market_bakery') ||
                builtSet.has('town_market_treats') ||
                builtSet.has('hub_market_bank');
              const hasInteractiveUse =
                (dist.id === 'town_square' &&
                  (builtSet.has('hub_move_relearner') || Boolean(profile?.ballGuyAvailable))) ||
                dist.id === 'marts' ||
                dist.id === 'market' ||
                (dist.id === 'daycare' &&
                  (builtSet.has('town_daycare_exp') || builtSet.has('hub_daycare_breeder'))) ||
                (dist.id === 'prof_lab' && builtSet.has('town_lab_unique_mon'));
              const defaultSubTab: 'use' | 'upgrade' =
                (dist.id === 'market' && !hasAnyMarketUpgrade) || (dist.canUpgrade && !dist.hasPendingAction)
                  ? 'upgrade'
                  : 'use';
              const activeSubTab = hasInteractiveUse
                ? (districtSubTab[dist.id] ?? defaultSubTab)
                : 'upgrade';
              const useTabLabel =
                dist.id === 'town_square'
                  ? profile?.ballGuyAvailable
                    ? '球哥/道场'
                    : '招式道场 (₽)'
                  : dist.id === 'marts'
                    ? '局外商店/背包'
                    : dist.id === 'daycare'
                      ? '成长/寻蛋'
                      : dist.id === 'prof_lab'
                        ? '独特实验室'
                        : '培养/银行 (₽)';

              return (
                <div className="flex flex-col gap-2">
                  {hasInteractiveUse && (
                    <WfSegment
                      size="sm"
                      value={activeSubTab}
                      onChange={(v) =>
                        setDistrictSubTab((prev) => ({ ...prev, [dist.id]: v }))
                      }
                      options={[
                        {
                          id: 'use',
                          label: useTabLabel,
                          activeTone: 'emerald',
                        },
                        {
                          id: 'upgrade',
                          label: `建筑升级 (${dist.builtCount}/${dist.totalCount})`,
                          badge: dist.canUpgrade ? '可升' : undefined,
                          activeTone: 'gold',
                        },
                      ]}
                    />
                  )}

                  <Suspense
                    fallback={
                      <div className="py-6 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                        正在打开设施面板…
                      </div>
                    }
                  >
                    {activeSubTab === 'use' && dist.id === 'town_square' && profile ? (
                      <TownMoveDojoPanel
                        profile={profile}
                        onProfileUpdated={onProfileUpdated}
                        onBallGuyAwarded={(msg) => setTownNotice(msg)}
                        onOpenCultivate={
                          defaultCultivateUid
                            ? (tab, uid) => setCultivateSheet({ tab: tab ?? 'moves', uid })
                            : undefined
                        }
                      />
                    ) : activeSubTab === 'use' && dist.id === 'marts' && profile ? (
                      <TownPreRunSuppliesPanel
                        profile={profile}
                        onProfileUpdated={onProfileUpdated}
                        onOpenCultivate={
                          defaultCultivateUid
                            ? (tab, uid) => setCultivateSheet({ tab: tab ?? 'item', uid })
                            : undefined
                        }
                      />
                    ) : activeSubTab === 'use' && dist.id === 'market' && profile ? (
                      <TownBakeryPanel
                        profile={profile}
                        onProfileUpdated={onProfileUpdated}
                        onOpenCultivate={
                          defaultCultivateUid
                            ? (tab, uid) => setCultivateSheet({ tab: tab ?? 'iv', uid })
                            : undefined
                        }
                      />
                    ) : activeSubTab === 'use' && dist.id === 'daycare' && profile ? (
                      <TownDaycarePanel
                        profile={profile}
                        onProfileUpdated={onProfileUpdated}
                      />
                    ) : activeSubTab === 'use' && dist.id === 'prof_lab' && profile ? (
                      <TownUniqueLabPanel
                        profile={profile}
                        onProfileUpdated={onProfileUpdated}
                      />
                    ) : (
                      <>
                        {renderUnlockedSummaryStrip(dist)}
                        {renderBranchUpgrades(dist, true)}
                      </>
                    )}
                  </Suspense>
                </div>
              );
            })()}

            {dist.status === 'BUILDABLE' && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2">
                  <div className="font-pixel-num flex items-center gap-3 text-xs font-black">
                    <span
                      className={`flex items-center gap-1 ${
                        supplies >= dist.costSupplies ? 'text-[color:var(--skin-accent-strong)]' : 'text-[#e11d48]'
                      }`}
                    >
                      <Hammer className="h-3.5 w-3.5" />
                      建材 {supplies}/{dist.costSupplies}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!dist.canConstruct || Boolean(busyKey)}
                    onClick={() => handleConstructDistrict(dist.id)}
                    className={`wf-btn h-8 shrink-0 px-3.5 text-xs ${
                      dist.canConstruct ? 'wf-btn-gold' : 'wf-btn-slate'
                    }`}
                  >
                    {busyKey === `district:${dist.id}` ? '建造中…' : '立即建造'}
                  </button>
                </div>

                {renderBranchUpgrades(dist, false)}
              </div>
            )}

            {dist.status === 'LOCKED' && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2">
                  <span className="flex items-center gap-1.5 text-xs font-black text-[#e0760c]">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    {dist.unlockConditionZh}
                  </span>
                  {prereqDistrict && (
                    <button
                      type="button"
                      onClick={() => jumpToDistrict(prereqDistrict.id)}
                      className="wf-btn wf-btn-gold shrink-0 gap-1 !rounded-lg px-2.5 py-1 text-[10.5px]"
                    >
                      <span>去建{prereqDistrict.nameZh}</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {renderBranchUpgrades(dist, false)}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const activeTownTheme = TOWN_STYLE_THEMES[activeStyleId] ?? TOWN_STYLE_THEMES.wooden;
  const townTips = [
    starterMonInfo
      ? `「${starterMonInfo.zhName}整装待发 · 升级解锁 ${totalBuiltUpgrades}/${totalUpgrades}」`
      : '「前往冒险领养首位搭档！」',
    `「启动资金 ₽${startMoneyPreview}${flaskUnlocked ? ` · 随身水壶 ${maxFlaskCharges} 次` : ''}」`,
    `「已建区域 ${builtList.length}/${enrichedDistricts.length} · 冒险页可一站配置规则」`,
  ];

  return (
    <div className="flex flex-col gap-2.5 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {/* 1. Living Town Stage */}
      <section ref={stageRef} className="wf-panel relative scroll-mt-2 overflow-hidden border-2 border-white">
        <div
          className="relative overflow-hidden transition-[background] duration-500"
          style={{
            background: isNight ? activeTownTheme.nightBg : activeTownTheme.dayBg,
          }}
        >
          <img
            src={withBase('/town-buildings/town_square.png')}
            alt=""
            draggable={false}
            className={`pixelated pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
              isNight ? 'opacity-28 brightness-55' : 'opacity-38'
            }`}
          />
          <div
            className={`pointer-events-none absolute inset-0 ${
              isNight
                ? 'bg-gradient-to-b from-[#0f172a]/35 via-transparent to-[#0f172a]/55'
                : 'bg-gradient-to-b from-[#0f4c5c]/15 via-transparent to-[#0f172a]/30'
            }`}
          />

          <div className="relative z-10 flex h-32 items-end justify-center px-2 pt-2">
            <div className="absolute left-2 top-2 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={onGoPcBox}
                className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-[10px]"
              >
                电脑
              </button>
            </div>

            <div className="absolute right-2 top-2 z-20 flex flex-col items-end gap-1.5">
              {onGoAdventure && (
                <button
                  type="button"
                  onClick={onGoAdventure}
                  className="wf-btn wf-btn-gold !rounded-lg px-3 py-1 text-[10.5px]"
                >
                  去冒险 →
                </button>
              )}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => {
                    setStyleError(null);
                    setStylePickerOpen((v) => !v);
                  }}
                  className="wf-btn wf-btn-slate gap-1 !rounded-lg px-2 py-1 text-[10px]"
                  title="切换或用金币解锁城镇风貌"
                >
                  <Palette className="h-3 w-3 text-[color:var(--skin-accent-strong)]" />
                  {activeStyleMeta.nameZh}
                </button>
                <button
                  type="button"
                  onClick={() => setIsNight((v) => !v)}
                  className="wf-btn wf-btn-slate !rounded-lg px-2 py-1 text-[10px]"
                  aria-label="切换昼夜"
                >
                  {isNight ? (
                    <Moon className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-300" aria-hidden="true" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!starterMonInfo) {
                  onGoAdventure?.();
                } else {
                  setQuoteIdx((i) => (i + 1) % townTips.length);
                }
              }}
              title={starterMonInfo ? '与搭档互动' : '前往冒险领养搭档'}
              className={`wf-town-unit relative flex items-end justify-center drop-shadow-[0_6px_8px_rgba(15,23,42,0.45)] transition active:scale-95 ${
                starterMonInfo ? 'mb-11' : 'mb-15'
              }`}
            >
              {starterMonInfo ? (
                <PokemonSprite
                  speciesId={starterMonInfo.id}
                  dexNum={starterMonInfo.dexNum || undefined}
                  shiny={starterMonInfo.shiny}
                  variant="sky-gen9"
                  className="pixelated h-24 w-24 object-contain"
                />
              ) : (
                <div className="wf-btn wf-btn-gold px-3.5 py-1.5 text-xs">
                  前往冒险 →
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQuoteIdx((i) => (i + 1) % townTips.length)}
              className="absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between gap-2 rounded-xl border border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)]/95 px-2.5 py-1.5 text-left shadow-sm"
            >
              <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-black text-[var(--wf-ink)]">
                {starterMonInfo ? (
                  <>
                    {starterMonInfo.shiny && <ShinyIcon className="h-3 w-3 shrink-0" pulse />}
                    <span>{starterMonInfo.zhName}</span>
                  </>
                ) : (
                  '城镇'
                )}
                {doublesUnlocked && partnerMonInfo && (
                  <span className="ml-1 hidden text-[9.5px] font-bold text-[var(--wf-ink-muted)] sm:inline">
                    +{partnerMonInfo.zhName}
                  </span>
                )}
              </span>
              <span className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                {townTips[quoteIdx % townTips.length]}
              </span>
            </button>
          </div>
        </div>
        {stylePickerOpen && (
          <div className="border-t border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] px-2.5 py-2">
            <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-black">
              <span className="text-[var(--wf-ink)]">城镇风貌（金币解锁永久收藏）</span>
              <button
                type="button"
                onClick={() => {
                  setStyleError(null);
                  setStylePickerOpen(false);
                }}
                className="text-[var(--wf-ink-muted)]"
              >
                收起
              </button>
            </div>
            {styleError && (
              <NoticeBar
                tone="error"
                variant="inline"
                onDismiss={() => setStyleError(null)}
                className="mb-1.5"
              >
                {styleError}
              </NoticeBar>
            )}
            <div className="flex flex-wrap gap-1.5">
              {TOWN_STYLES_CATALOG.map((st) => {
                const owned = st.price === 0 || unlockedStyleSet.has(st.id);
                const equipped = activeStyleId === st.id;
                const canBuy = !owned && money >= st.price;
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={Boolean(busyKey) || equipped || (!owned && !canBuy)}
                    onClick={() => handleSelectOrUnlockStyle(st.id)}
                    className={`wf-btn h-7 !rounded-lg px-2 text-[10px] ${
                      equipped
                        ? 'wf-btn-cyan'
                        : owned
                          ? 'wf-btn-slate'
                          : canBuy
                            ? 'wf-btn-gold'
                            : 'wf-btn-slate opacity-60'
                    } ${highlightStyleId === st.id ? 'animate-pulse ring-2 ring-[#f59e0b]' : ''}`}
                  >
                    {!owned && <Lock className="mr-0.5 h-2.5 w-2.5" />}
                    {st.nameZh}
                    {!owned ? ` ₽${(st.price / 1000).toFixed(0)}k` : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {townNotice && (
        <NoticeBar
          tone="success"
          variant="inline"
          onDismiss={() => setTownNotice(null)}
        >
          {townNotice}
        </NoticeBar>
      )}

      {/* 2. 3-State Building Filter (Auto-hidden when all districts are already built) */}
      {(buildableList.length > 0 || lockedList.length > 0) && (
        <WfSegment
          size="sm"
          value={stateFilter}
          onChange={setStateFilter}
          options={[
            { id: 'ALL', label: '全部', badge: enrichedDistricts.length, activeTone: 'cyan' },
            { id: 'BUILT', label: '已建成', badge: builtList.length, activeTone: 'emerald' },
            { id: 'BUILDABLE', label: '待建造', badge: buildableList.length, activeTone: 'gold' },
            { id: 'LOCKED', label: '待解锁', badge: lockedList.length, activeTone: 'cyan' },
          ]}
        />
      )}

      {/* 3. State Group 1: BUILT */}
      {(buildableList.length === 0 && lockedList.length === 0
        ? true
        : stateFilter === 'ALL' || stateFilter === 'BUILT') &&
        builtList.length > 0 && (
        <section aria-label="已建成建筑" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black text-[color:var(--skin-accent-strong)]">
              已建成 ({builtList.length})
            </span>
            <span className="h-px flex-1 bg-[var(--wf-border-panel)]" />
          </div>
          {builtList.map(renderDistrictCard)}
        </section>
      )}

      {/* 4. State Group 2: BUILDABLE */}
      {(stateFilter === 'ALL' || stateFilter === 'BUILDABLE') && buildableList.length > 0 && (
        <section aria-label="待建造建筑" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black text-[#e0760c]">
              待建造 ({buildableList.length})
            </span>
            <span className="h-px flex-1 bg-[var(--wf-border-panel)]" />
          </div>
          {buildableList.map(renderDistrictCard)}
        </section>
      )}
      {stateFilter === 'BUILDABLE' && buildableList.length === 0 && (
        <WfEmptyState size="sm">当前没有待建造的区域，去升级已建建筑或推进冒险解锁新区域吧</WfEmptyState>
      )}

      {/* 5. State Group 3: LOCKED */}
      {(stateFilter === 'ALL' || stateFilter === 'LOCKED') && lockedList.length > 0 && (
        <section aria-label="待解锁建筑" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black text-[var(--wf-ink-muted)]">
              待解锁 ({lockedList.length})
            </span>
            <span className="h-px flex-1 bg-[var(--wf-border-panel)]" />
          </div>
          {lockedList.map(renderDistrictCard)}
        </section>
      )}
      {stateFilter === 'LOCKED' && lockedList.length === 0 && (
        <WfEmptyState size="sm">所有城镇区域均已解锁！</WfEmptyState>
      )}

      {/* Unified Partner Cultivation Sheet (Opened from Town Dojo / Mart / Bakery) */}
      {cultivateSheet && profile && (cultivateSheet.uid || defaultCultivateUid) && (
        <Suspense fallback={null}>
          <PartnerCultivationSheet
            profile={profile}
            monUid={cultivateSheet.uid || defaultCultivateUid}
            initialTab={cultivateSheet.tab}
            allowPartnerSwitch
            onProfileUpdated={onProfileUpdated}
            onClose={() => setCultivateSheet(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
