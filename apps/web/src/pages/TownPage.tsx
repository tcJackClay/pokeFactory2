import { useId, useMemo, useRef, useState } from 'react';
import { withBase } from '../utils/basePath';
import {
  getPokedexVariantByKey,
  getSpeciesZh,
  POKEDEX_VARIANTS,
} from '@rogue/assets';
import { getDexSpeciesById } from '@rogue/battle-adapter';
import {
  CAMPAIGNS_CATALOG,
  CHARMS_CATALOG,
  CURSES_CATALOG,
  FRONTIER_PEDESTALS_CATALOG,
  getBountyMultiplier,
  getCampaignById,
  getHubShopDiscount,
  getHubStartMoneyBonus,
  getHubUpgradeById,
  getMaxFlaskCharges,
  getMaxStartCharms,
  getTownDistrictById,
  getTownDistrictStatus,
  hasHubUpgrade,
  HUB_UPGRADES_CATALOG,
  isHealingFlaskUnlocked,
  isTownDistrictUnlocked,
  TOWN_DISTRICTS_CATALOG,
  TOWN_STYLES_CATALOG,
} from '@rogue/core';
import type {
  BattleGimmickId,
  DifficultyPreset,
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
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  Hammer,
  Lock,
  Sparkles,
} from 'lucide-react';
import { GimmickIcon } from '../components/BattleIcons';
import { ItemSprite } from '../components/ItemSprite';
import { PokemonSprite } from '../components/PokemonSprite';
import { WfSegment } from '../components/WfUi';
import { battleAudio } from '../utils/battleAudio';

const DIFFICULTIES: Array<{ id: DifficultyPreset; label: string; activeBtn: string }> = [
  { id: 'EASY', label: '简单', activeBtn: 'wf-btn wf-btn-emerald' },
  { id: 'AVERAGE', label: '普通', activeBtn: 'wf-btn wf-btn-cyan' },
  { id: 'HARD', label: '困难', activeBtn: 'wf-btn wf-btn-gold' },
  { id: 'BRUTAL', label: '残酷', activeBtn: 'wf-btn wf-btn-danger' },
];

const PASSIVE_DISTRICTS = new Set<TownDistrictId>(['marts', 'market']);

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
};

type StateFilter = 'ALL' | TownDistrictStatus;

interface TownPageProps {
  profile: PlayerProfile | null;
  ensureProfile: () => Promise<PlayerProfile | null>;
  onProfileUpdated: (profile: PlayerProfile) => void;
  launchConfig: RunLaunchConfig;
  onLaunchConfigChange: (next: RunLaunchConfig) => void;
  onGoPcBox: () => void;
  onGoAdventure?: () => void;
}

interface AccessibleSwitchRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  accentCls: string;
  onChange: (next: boolean) => void;
}

function AccessibleSwitchRow({
  label,
  hint,
  checked,
  accentCls,
  onChange,
}: AccessibleSwitchRowProps) {
  const inputId = useId();
  return (
    <label
      htmlFor={inputId}
      className="flex cursor-pointer items-center justify-between gap-2 py-1.5 select-none"
    >
      <span className="flex min-w-0 items-baseline gap-1.5">
        <span className="text-xs font-bold text-[var(--ui-text)]">{label}</span>
        {hint && <span className="truncate text-[10px] text-[var(--ui-text-muted)]">{hint}</span>}
      </span>
      <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
        <input
          id={inputId}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={`h-5 w-9 rounded-full border transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-amber-400 ${
            checked
              ? accentCls
              : 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-raised)]'
          }`}
        />
        <span
          className={`pointer-events-none absolute left-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
    </label>
  );
}

interface UpgradeBranchGroup {
  branchId: string;
  branchZh: string;
  items: HubUpgradeDefinition[];
}

function groupUpgradesByBranch(upgrades: HubUpgradeDefinition[]): UpgradeBranchGroup[] {
  const map = new Map<string, UpgradeBranchGroup>();
  for (const u of upgrades) {
    let group = map.get(u.branchId);
    if (!group) {
      group = { branchId: u.branchId, branchZh: u.branchZh, items: [] };
      map.set(u.branchId, group);
    }
    group.items.push(u);
  }
  return Array.from(map.values()).map((g) => ({
    ...g,
    items: [...g.items].sort((a, b) => (a.tier ?? 1) - (b.tier ?? 1)),
  }));
}

/**
 * Town Page (冒险城镇):
 * - Explicit 3-State Building Lifecycle:
 *   1. BUILT (使用): Built & usable, supports multi-branch upgrade directions (升级方向).
 *   2. BUILDABLE (待建造): Unlock prerequisite met, waiting to construct with supplies & money.
 *   3. LOCKED (待解锁): Prerequisite district not yet built, displays clear unlock path.
 * - Inline Accordion Expansion directly beneath each horizontal authentic GBA pixel building card
 *   (zero modal popups for buildings).
 */
export function TownPage({
  profile,
  ensureProfile,
  onProfileUpdated,
  launchConfig,
  onLaunchConfigChange,
  onGoPcBox,
  onGoAdventure,
}: TownPageProps) {
  const tabBaseId = useId();
  const cardContainerRefs = useRef<Partial<Record<TownDistrictId, HTMLDivElement | null>>>({});

  const [isNight, setIsNight] = useState(false);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [stateFilter, setStateFilter] = useState<StateFilter>('BUILT');
  const [expandedDistrictId, setExpandedDistrictId] = useState<TownDistrictId | null>(null);
  const [expandedTab, setExpandedTab] = useState<'use' | 'upgrade'>('use');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dexQuery, setDexQuery] = useState('');
  const [focusedBadge, setFocusedBadge] = useState<{
    kind: 'charm' | 'curse';
    nameZh: string;
    descZh: string;
    bonusText?: string;
  } | null>(null);

  const supplies = profile?.buildingSupplies ?? 0;
  const money = profile?.money ?? 0;
  const builtSet = useMemo(() => new Set(profile?.hubUpgrades ?? []), [profile?.hubUpgrades]);
  const activeStyleId: TownStyleId = profile?.townStyle ?? 'wooden';

  const maxStartCharms = getMaxStartCharms(profile?.hubUpgrades);
  const flaskUnlocked = isHealingFlaskUnlocked(profile?.hubUpgrades);
  const frontierBuilt = isTownDistrictUnlocked(
    profile?.townDistricts,
    profile?.hubUpgrades,
    'challenge_frontier'
  );
  const maxFlaskCharges = getMaxFlaskCharges(profile?.hubUpgrades);
  const hubShopDiscount = getHubShopDiscount(profile?.townDistricts, profile?.hubUpgrades);
  const bountyMult = getBountyMultiplier(
    frontierBuilt ? launchConfig.selectedCharms : [],
    frontierBuilt ? launchConfig.selectedCurses : [],
    flaskUnlocked && Boolean(launchConfig.healingFlaskMode)
  );
  const activeCampaign = getCampaignById(launchConfig.campaignId);
  const activeDexVariant = getPokedexVariantByKey(launchConfig.pokedexVariant);
  const filteredDexVariants = useMemo(() => {
    const kw = dexQuery.trim().toLowerCase();
    return kw
      ? POKEDEX_VARIANTS.filter((v) => v.nameZh.toLowerCase().includes(kw))
      : POKEDEX_VARIANTS;
  }, [dexQuery]);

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

  const starterMonInfo = useMemo(
    () => ownedChoices.find((c) => c.id === preferredStarter) ?? null,
    [ownedChoices, preferredStarter]
  );
  const partnerMonInfo = useMemo(
    () => ownedChoices.find((c) => c.id === preferredPartner) ?? null,
    [ownedChoices, preferredPartner]
  );

  const startMoneyPreview =
    1200 + getHubStartMoneyBonus(profile?.townDistricts, profile?.hubUpgrades);
  const shinyOwnedCount = useMemo(
    () => ownedChoices.filter((c) => c.shiny).length,
    [ownedChoices]
  );

  const activeDiffLabel =
    DIFFICULTIES.find((d) => d.id === launchConfig.difficulty)?.label ?? '普通';
  const activeFormatLabel = launchConfig.battleFormat === 'DOUBLES' ? '双打' : '单打';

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

        const canUsePartner =
          hasHubUpgrade(profile?.hubUpgrades, 'hub_daycare_partner') ||
          launchConfig.battleFormat === 'DOUBLES';
        const berryCountSummary = builtSet.has('town_berry_harvest') ? '文柚×2·木子×1' : '文柚果×1';
        const martDiscountLabel = hubShopDiscount <= 0.9 ? '9折' : hubShopDiscount < 1 ? '95折' : '';

        const summaryLine =
          dist.id === 'town_square'
            ? `${activeDiffLabel} · ${activeFormatLabel} · ${activeCampaign.nameZh}`
            : dist.id === 'prof_lab'
              ? `${activeDexVariant.nameZh} · ${launchConfig.releaseOnFaint ? '经典' : '休闲'}`
              : dist.id === 'safari_zone'
                ? starterMonInfo
                  ? `搭档 ${starterMonInfo.shiny ? '★' : ''}${starterMonInfo.zhName} · 收录 ${ownedChoices.length}`
                  : '选择搭档'
                : dist.id === 'challenge_frontier'
                  ? `机制 ${launchConfig.enabledGimmicks?.length ?? 0}/4 · 护符 ${launchConfig.selectedCharms.length}/${maxStartCharms} · 赏金 ${bountyMult.toFixed(2)}×`
                  : dist.id === 'daycare'
                    ? partnerMonInfo
                      ? `同行 ${partnerMonInfo.zhName}`
                      : canUsePartner
                        ? '同行空位'
                        : '需建同伴槽'
                    : dist.id === 'berry_field'
                      ? flaskUnlocked
                        ? `${launchConfig.healingFlaskMode ? `水壶 ${maxFlaskCharges}次已开` : '水壶待开启'} · ${berryCountSummary}`
                        : `${berryCountSummary} · 可研水壶`
                      : dist.id === 'market'
                        ? `启动 ₽${startMoneyPreview}${builtSet.has('town_market_blender') ? ' · 同属诱饵' : ''}`
                        : `${martDiscountLabel || '商业街'}${builtSet.has('hub_marts_stock') ? ' · 稀有货架' : ''}${builtSet.has('town_marts_pokeballs') ? ' · 球专柜' : ''}${builtSet.has('town_marts_held') ? ' · 携带物' : ''}`;

        return {
          ...dist,
          status,
          upgrades,
          branches,
          builtCount,
          totalCount: upgrades.length,
          canConstruct,
          canUpgrade,
          summaryLine,
          imageSrc: withBase(`/town-buildings/${dist.id}.png`),
        };
      }),
    [
      profile?.townDistricts,
      profile?.hubUpgrades,
      profile?.hallOfFameCount,
      builtSet,
      supplies,
      money,
      activeDiffLabel,
      activeFormatLabel,
      activeCampaign.nameZh,
      activeDexVariant.nameZh,
      launchConfig.releaseOnFaint,
      launchConfig.battleFormat,
      launchConfig.selectedCharms.length,
      launchConfig.selectedCurses.length,
      launchConfig.enabledGimmicks,
      launchConfig.healingFlaskMode,
      starterMonInfo,
      partnerMonInfo,
      ownedChoices.length,
      maxStartCharms,
      bountyMult,
      maxFlaskCharges,
      flaskUnlocked,
      hubShopDiscount,
      startMoneyPreview,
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

  const toggleExpandCard = (id: TownDistrictId, targetTab?: 'use' | 'upgrade') => {
    setErrorMsg(null);
    if (expandedDistrictId === id) {
      if (targetTab && targetTab !== expandedTab) {
        setExpandedTab(targetTab);
        return;
      }
      setExpandedDistrictId(null);
      return;
    }
    setExpandedDistrictId(id);
    setExpandedTab(targetTab ?? 'use');
    window.requestAnimationFrame(() => {
      cardContainerRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const jumpToDistrict = (id: TownDistrictId) => {
    setStateFilter('ALL');
    setErrorMsg(null);
    setExpandedDistrictId(id);
    setExpandedTab('use');
    window.requestAnimationFrame(() => {
      cardContainerRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const withProfile = async (): Promise<PlayerProfile | null> =>
    profile ?? (await ensureProfile());

  const handleConstructDistrict = async (districtId: TownDistrictId) => {
    const p = await withProfile();
    if (!p) return;
    setBusyKey(`district:${districtId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/profile/${p.id}/town-unlock-district`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ districtId }),
      });
      const data = (await res.json()) as {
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
      setExpandedTab('upgrade');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuildUpgrade = async (upgradeId: HubUpgradeId) => {
    const p = await withProfile();
    if (!p) return;
    setBusyKey(`upgrade:${upgradeId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/profile/${p.id}/hub-upgrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upgradeId }),
      });
      const data = (await res.json()) as {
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
    } finally {
      setBusyKey(null);
    }
  };

  const handleSwitchStyle = async (styleId: TownStyleId) => {
    if (styleId === activeStyleId || busyKey) return;
    const p = await withProfile();
    if (!p) return;
    setBusyKey(`style:${styleId}`);
    try {
      const res = await fetch(`/api/profile/${p.id}/town-style`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ styleId }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        battleAudio.playHeal();
        onProfileUpdated(data.profile);
      } else {
        setErrorMsg(data.error || '切换城镇风格失败');
      }
    } catch {
      setErrorMsg('网络异常，切换城镇风格失败');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSelectRole = async (role: 'starter' | 'partner', speciesId: string) => {
    const p = await withProfile();
    if (!p || busyKey) return;
    setBusyKey(`role:${role}:${speciesId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/profile/${p.id}/pc-select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, speciesId }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        battleAudio.playHeal();
        onProfileUpdated(data.profile);
      } else {
        setErrorMsg(data.error || '设置搭档失败');
      }
    } catch {
      setErrorMsg('网络异常，设置搭档失败');
    } finally {
      setBusyKey(null);
    }
  };

  const toggleCharm = (id: string) => {
    const prev = launchConfig.selectedCharms;
    const next = prev.includes(id)
      ? prev.filter((x) => x !== id)
      : prev.length >= maxStartCharms
        ? [...prev.slice(prev.length - maxStartCharms + 1), id]
        : [...prev, id];
    onLaunchConfigChange({ ...launchConfig, selectedCharms: next });
    const meta = CHARMS_CATALOG.find((c) => c.id === id);
    if (meta) setFocusedBadge({ kind: 'charm', nameZh: meta.nameZh, descZh: meta.descZh });
  };

  const toggleCurse = (id: string) => {
    const prev = launchConfig.selectedCurses;
    const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    onLaunchConfigChange({ ...launchConfig, selectedCurses: next });
    const meta = CURSES_CATALOG.find((c) => c.id === id);
    if (meta) {
      setFocusedBadge({
        kind: 'curse',
        nameZh: meta.nameZh,
        descZh: meta.descZh,
        bonusText: `赏金 +${meta.rewardBonusPct}%`,
      });
    }
  };

  const renderBranchUpgrades = (
    dist: (typeof enrichedDistricts)[number],
    interactive: boolean
  ) => (
    <div className="divide-y divide-[var(--ui-border)]">
      {dist.branches.map((branch) => {
        const builtCount = branch.items.filter((u) => builtSet.has(u.id)).length;
        const totalLevels = branch.items.length;
        // Show ONLY the current next upgradable tier (or final maxed tier if all built)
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
                <span className="truncate text-xs font-extrabold text-[var(--ui-text)]">
                  {item.nameZh}
                </span>
                {totalLevels > 1 && (
                  <span
                    className={`font-pixel-num shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                      isMaxed
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-[var(--ui-surface-inset)] text-[var(--ui-text-muted)]'
                    }`}
                  >
                    Lv.{builtCount}/{totalLevels}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--ui-text-muted)]">
                {item.descZh}
              </p>
            </div>

            {!interactive ? (
              <span className="font-pixel-num shrink-0 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                ◈{item.costSupplies} · ₽{item.costMoney}
              </span>
            ) : isMaxed ? (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#e6faf7] px-2.5 py-1 text-[10px] font-black text-[#128a7e]">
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
                <span className="font-pixel-num text-[9px] font-bold opacity-95">
                  ◈{item.costSupplies}·₽{item.costMoney}
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderUseBody = (dist: (typeof enrichedDistricts)[number]) => (
    <div className="flex flex-col gap-2.5">
      {dist.id === 'town_square' && (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {DIFFICULTIES.map((d) => {
              const active = launchConfig.difficulty === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onLaunchConfigChange({ ...launchConfig, difficulty: d.id })}
                  className={`h-8 !rounded-lg text-xs font-black transition ${
                    active ? d.activeBtn : 'wf-btn wf-btn-slate'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>

          <WfSegment
            size="sm"
            value={launchConfig.battleFormat}
            onChange={(battleFormat) => onLaunchConfigChange({ ...launchConfig, battleFormat })}
            options={[
              { id: 'SINGLES', label: '单打 1v1', activeTone: 'cyan' },
              { id: 'DOUBLES', label: '双打 2v2', activeTone: 'gold' },
            ]}
          />

          <div>
            <div className="flex flex-wrap gap-1.5">
              {CAMPAIGNS_CATALOG.map((camp) => (
                <button
                  key={camp.id}
                  type="button"
                  onClick={() => onLaunchConfigChange({ ...launchConfig, campaignId: camp.id })}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-black transition ${
                    launchConfig.campaignId === camp.id
                      ? 'wf-keep-white bg-[#ff9421] text-white shadow-xs'
                      : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                  }`}
                >
                  {camp.nameZh}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[10.5px] font-medium text-[var(--wf-ink-muted)]">
              {activeCampaign.descZh}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor={`${tabBaseId}-seed`}
              className="shrink-0 text-[11px] font-black text-[var(--wf-ink-muted)]"
            >
              种子
            </label>
            <input
              id={`${tabBaseId}-seed`}
              type="text"
              value={launchConfig.seed}
              onChange={(e) => onLaunchConfigChange({ ...launchConfig, seed: e.target.value })}
              placeholder="留空随机"
              className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[#1fc3b3] focus:outline-none"
            />
          </div>

          <div className="border-t border-[var(--wf-border-card)] pt-2">
            <div className="mb-1.5 text-[10.5px] font-black text-[var(--wf-ink-muted)]">
              城镇风貌
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {TOWN_STYLES_CATALOG.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => handleSwitchStyle(st.id)}
                  className={`py-1 text-[10.5px] font-black transition ${
                    st.id === activeStyleId
                      ? 'wf-btn wf-btn-cyan !rounded-lg'
                      : 'wf-btn wf-btn-slate !rounded-lg'
                  }`}
                >
                  {st.nameZh}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {dist.id === 'prof_lab' && (
        <>
          <div className="divide-y divide-[var(--ui-border)]">
            <AccessibleSwitchRow
              label="全队经验共享"
              checked={launchConfig.expAll}
              accentCls="border-emerald-400/60 bg-emerald-500"
              onChange={(v) => onLaunchConfigChange({ ...launchConfig, expAll: v })}
            />
            <AccessibleSwitchRow
              label="突破等级上限"
              checked={launchConfig.overLevel}
              accentCls="border-amber-400/60 bg-amber-500"
              onChange={(v) => onLaunchConfigChange({ ...launchConfig, overLevel: v })}
            />
            <AccessibleSwitchRow
              label="战后性格努力值"
              checked={launchConfig.evGain ?? true}
              accentCls="border-sky-400/60 bg-sky-500"
              onChange={(v) => onLaunchConfigChange({ ...launchConfig, evGain: v })}
            />
            <AccessibleSwitchRow
              label="濒死永久离队"
              hint="关=休闲"
              checked={launchConfig.releaseOnFaint}
              accentCls="border-rose-400/60 bg-rose-500"
              onChange={(v) => onLaunchConfigChange({ ...launchConfig, releaseOnFaint: v })}
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-bold text-sky-500">
                图鉴：{activeDexVariant.nameZh} ({activeDexVariant.speciesIds.length})
              </span>
              <input
                type="search"
                value={dexQuery}
                onChange={(e) => setDexQuery(e.target.value)}
                placeholder="筛选变体"
                className="h-7 w-28 shrink-0 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface-inset)] px-2 text-[11px] text-[var(--ui-text)] placeholder:text-[var(--ui-text-muted)] focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div className="no-scrollbar mt-1.5 flex max-h-24 flex-wrap gap-1 overflow-y-auto">
              {filteredDexVariants.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => onLaunchConfigChange({ ...launchConfig, pokedexVariant: v.key })}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                    launchConfig.pokedexVariant === v.key
                      ? 'theme-keep-dark bg-sky-400 text-slate-950'
                      : 'bg-[var(--ui-surface-inset)] text-[var(--ui-text-secondary)]'
                  }`}
                >
                  {v.nameZh}
                </button>
              ))}
            </div>
          </div>

          {onGoAdventure && (
            <button
              type="button"
              onClick={onGoAdventure}
              className="wf-btn wf-btn-cyan h-8 w-full gap-1.5 text-xs"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>{ownedChoices.length === 0 ? '前往冒险领养搭档' : '前往冒险'}</span>
            </button>
          )}
        </>
      )}

      {dist.id === 'safari_zone' && (
        <>
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-[var(--wf-ink-muted)]">
              已收录 {ownedChoices.length}
              {shinyOwnedCount > 0 ? ` · 闪光 ${shinyOwnedCount}` : ''}
              {builtSet.has('hub_safari_legends') ? ' · 准神已入库' : ''}
            </span>
            <button
              type="button"
              onClick={onGoPcBox}
              className="font-black text-[#14998c]"
            >
              电脑 →
            </button>
          </div>
          {ownedChoices.length === 0 ? (
            <div className="flex items-center justify-between py-1.5 text-xs text-[var(--wf-ink-muted)]">
              <span>暂无搭档</span>
              {onGoAdventure && (
                <button
                  type="button"
                  onClick={onGoAdventure}
                  className="wf-btn wf-btn-cyan !rounded-lg px-2.5 py-1 text-[10.5px]"
                >
                  去冒险领养 →
                </button>
              )}
            </div>
          ) : (
            <div className="grid max-h-[168px] grid-cols-4 gap-1.5 overflow-y-auto">
              {ownedChoices.map((sp) => {
                const active = preferredStarter === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => handleSelectRole('starter', sp.id)}
                    className={`relative flex flex-col items-center rounded-lg p-1.5 text-center transition ${
                      active
                        ? 'bg-[#e6faf7] ring-2 ring-[#1fc3b3]'
                        : 'bg-[var(--wf-bg-card)]'
                    }`}
                  >
                    {active && (
                      <Check className="absolute right-1 top-1 h-3 w-3 text-[#14998c]" />
                    )}
                    <PokemonSprite
                      speciesId={sp.id}
                      dexNum={sp.dexNum || undefined}
                      shiny={sp.shiny}
                      variant="sky-gen9"
                      className="h-9 w-9 object-contain"
                    />
                    <span className="line-clamp-1 text-[10px] font-bold text-[var(--wf-ink)]">
                      {sp.shiny ? '★' : ''}
                      {sp.zhName}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {dist.id === 'challenge_frontier' && (() => {
        const activeGimmicks = launchConfig.enabledGimmicks ?? [];
        const hasBothDmaxTera = activeGimmicks.includes('dynamax') && activeGimmicks.includes('tera');
        const togglePedestal = (id: BattleGimmickId) => {
          const meta = FRONTIER_PEDESTALS_CATALOG.find((p) => p.id === id);
          if (meta) {
            setFocusedBadge({ kind: 'charm', nameZh: meta.itemNameZh, descZh: meta.descZh });
          }
          const next = activeGimmicks.includes(id)
            ? activeGimmicks.filter((g) => g !== id)
            : [...activeGimmicks, id];
          onLaunchConfigChange({ ...launchConfig, enabledGimmicks: next });
        };
        return (
        <>
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-black text-[#ec4899]">
              对战特殊机制台座
            </span>
            <span className="font-pixel-num font-black text-[#e0760c]">
              赏金 {bountyMult.toFixed(2)}×
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {FRONTIER_PEDESTALS_CATALOG.map((p) => {
              const active = activeGimmicks.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePedestal(p.id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-black transition ${
                    active
                      ? 'wf-keep-white text-white shadow-xs'
                      : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                  }`}
                  style={active ? { backgroundColor: p.accentHex } : undefined}
                >
                  <GimmickIcon kind={p.id} className="h-3.5 w-3.5" />
                  {p.nameZh}
                </button>
              );
            })}
          </div>
          {hasBothDmaxTera && (
            <p className="text-[10px] font-bold text-[#e0760c]">
              提示：极巨腕带与太晶珠同时携带时，每场战斗随机激活其中之一。
            </p>
          )}

          <div className="flex items-center justify-between border-t border-[var(--wf-border-card)] pt-2 text-[11px]">
            <span className="font-black text-[#14998c]">
              护符 {launchConfig.selectedCharms.length}/{maxStartCharms}
            </span>
            <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
              诅咒 {launchConfig.selectedCurses.length}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {CHARMS_CATALOG.map((c) => {
              const active = launchConfig.selectedCharms.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCharm(c.id)}
                  className={`rounded-md px-2 py-1 text-[10.5px] font-black transition ${
                    active
                      ? 'wf-keep-white bg-[#1fc3b3] text-white'
                      : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                  }`}
                >
                  {c.nameZh}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1 pt-0.5">
            {CURSES_CATALOG.map((c) => {
              const active = launchConfig.selectedCurses.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCurse(c.id)}
                  className={`rounded-md px-2 py-1 text-[10.5px] font-black transition ${
                    active
                      ? 'wf-keep-white bg-[#e11d48] text-white'
                      : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                  }`}
                >
                  {c.nameZh} +{c.rewardBonusPct}%
                </button>
              );
            })}
          </div>

          {focusedBadge && (
            <p className="text-[10.5px] text-[var(--wf-ink-muted)]">
              <span className="font-black text-[var(--wf-ink)]">{focusedBadge.nameZh}：</span>
              {focusedBadge.descZh}
            </p>
          )}
        </>
        );
      })()}

      {dist.id === 'daycare' &&
        (hasHubUpgrade(profile?.hubUpgrades, 'hub_daycare_partner') ||
        launchConfig.battleFormat === 'DOUBLES' ? (
          <>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-black text-[#e0760c]">同行搭档</span>
              {preferredPartner && (
                <button
                  type="button"
                  onClick={() => handleSelectRole('partner', '')}
                  className="font-bold text-[var(--wf-ink-muted)]"
                >
                  卸下
                </button>
              )}
            </div>
            <div className="grid max-h-[156px] grid-cols-4 gap-1.5 overflow-y-auto">
              {ownedChoices
                .filter((s) => s.id !== preferredStarter)
                .map((sp) => {
                  const active = preferredPartner === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleSelectRole('partner', active ? '' : sp.id)}
                      className={`relative flex flex-col items-center rounded-lg p-1.5 text-center transition ${
                        active
                          ? 'bg-[#fef3c7] ring-2 ring-[#ff9421]'
                          : 'bg-[var(--wf-bg-card)]'
                      }`}
                    >
                      {active && (
                        <Check className="absolute right-1 top-1 h-3 w-3 text-[#e0760c]" />
                      )}
                      <PokemonSprite
                        speciesId={sp.id}
                        dexNum={sp.dexNum || undefined}
                        shiny={sp.shiny}
                        variant="sky-gen9"
                        className="h-9 w-9 object-contain"
                      />
                      <span className="line-clamp-1 text-[10px] font-bold">{sp.zhName}</span>
                    </button>
                  );
                })}
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[var(--wf-ink-muted)]">需升级「同伴出战槽」</span>
            <button
              type="button"
              onClick={() => setExpandedTab('upgrade')}
              className="shrink-0 font-black text-[#e0760c]"
            >
              去升级 →
            </button>
          </div>
        ))}

      {dist.id === 'berry_field' && (
        <div className="divide-y divide-[var(--wf-border-card)] text-xs">
          <div className="pb-2">
            {flaskUnlocked ? (
              <>
                <AccessibleSwitchRow
                  label={`疗伤水壶模式（${maxFlaskCharges}次药）`}
                  hint="赏金 +15%"
                  checked={Boolean(launchConfig.healingFlaskMode)}
                  accentCls="border-emerald-400/60 bg-emerald-500"
                  onChange={(v) => onLaunchConfigChange({ ...launchConfig, healingFlaskMode: v })}
                />
                <p className="mt-0.5 text-[10px] text-[var(--wf-ink-muted)]">
                  开启后取消关键战后自动回满，改由随身水壶手动全队满恢复。
                </p>
              </>
            ) : (
              <div className="flex items-center justify-between gap-2 py-0.5">
                <span className="flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                  <GimmickIcon kind="healing_flask" className="h-4 w-4" />
                  需升级「疗伤水壶 Lv.1」解锁模式开关
                </span>
                <button
                  type="button"
                  onClick={() => setExpandedTab('upgrade')}
                  className="shrink-0 font-black text-[#e0760c]"
                >
                  去升级 →
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="flex items-center gap-1.5 font-bold">
              <ItemSprite itemKey="sitrusberry" className="h-4 w-4" />
              每次出发树果
            </span>
            <span className="font-bold text-emerald-600">
              {builtSet.has('town_berry_harvest') ? '文柚果×2 · 木子果×1' : '文柚果×1（基础）'}
            </span>
          </div>
        </div>
      )}

      {dist.id === 'marts' && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--wf-border-card)] pb-2 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 text-[#14998c]">
            <ItemSprite itemKey="greatball" className="h-4 w-4" />
            休息站 {hubShopDiscount <= 0.9 ? '9 折 · 稀有货架 · 超级球×2' : '95 折（基础）'}
          </span>
          {builtSet.has('town_marts_pokeballs') && (
            <span className="inline-flex items-center gap-1 text-[#e0760c]">
              <ItemSprite itemKey="ultraball" className="h-4 w-4" />
              高级球×2 · 先机球×1
            </span>
          )}
          {builtSet.has('town_marts_held') && (
            <span className="inline-flex items-center gap-1 text-[#0284c7]">
              <ItemSprite itemKey="leftovers" className="h-4 w-4" />
              出发随机携带物×1
            </span>
          )}
        </div>
      )}

      {dist.id === 'market' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 text-[#e0760c]">
            <ItemSprite itemKey="amuletcoin" className="h-4 w-4" />
            出发资金 ₽{startMoneyPreview}
          </span>
          <span className={builtSet.has('town_market_blender') ? 'inline-flex items-center gap-1 text-[#14998c]' : 'text-[var(--wf-ink-muted)]'}>
            <Sparkles className="h-3.5 w-3.5" />
            {builtSet.has('town_market_blender') ? '甜蜜树默认搭档属性诱饵' : '未建方块搅拌机'}
          </span>
        </div>
      )}
    </div>
  );

  const renderDistrictCard = (dist: (typeof enrichedDistricts)[number]) => {
    const isExpanded = expandedDistrictId === dist.id;
    const isMaxed = dist.status === 'BUILT' && dist.totalCount > 0 && dist.builtCount >= dist.totalCount;
    const prereqDistrict = dist.requiresDistrictId
      ? getTownDistrictById(dist.requiresDistrictId)
      : undefined;

    const cardFrameCls =
      dist.status === 'BUILT'
        ? isExpanded
          ? 'wf-panel !border-[#1fc3b3] ring-2 ring-[#1fc3b3]/25'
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
        {/* Horizontal GBA Pixel Building Banner Card */}
        <div className="flex items-stretch">
          <button
            type="button"
            onClick={() => toggleExpandCard(dist.id)}
            aria-expanded={isExpanded}
            className="theme-keep-dark relative h-[92px] w-[126px] shrink-0 overflow-hidden border-r border-[var(--wf-border-card)] bg-slate-900 text-left"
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
                  ? '满级 ★'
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
                  {dist.branches.length > 1 && (
                    <span className="shrink-0 rounded-full bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9px] font-black text-[var(--wf-ink-muted)]">
                      {dist.branches.length}方向
                    </span>
                  )}
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[var(--wf-ink-muted)] transition-transform duration-150 ${
                    isExpanded ? 'rotate-180 text-[#14998c]' : ''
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
                PASSIVE_DISTRICTS.has(dist.id) ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleExpandCard(dist.id, 'upgrade')}
                      className={`wf-btn !rounded-lg px-3 py-1 text-[10.5px] ${
                        isExpanded
                          ? 'wf-btn-cyan'
                          : dist.canUpgrade
                            ? 'wf-btn-gold'
                            : 'wf-btn-slate'
                      }`}
                    >
                      {isExpanded ? '收起' : dist.canUpgrade ? '可升级' : '详情/升级'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleExpandCard(dist.id, 'use')}
                      className={`wf-btn !rounded-lg px-2.5 py-1 text-[10.5px] ${
                        isExpanded && expandedTab === 'use' ? 'wf-btn-cyan' : 'wf-btn-slate'
                      }`}
                    >
                      使用
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpandCard(dist.id, 'upgrade')}
                      className={`wf-btn !rounded-lg px-2.5 py-1 text-[10.5px] ${
                        isExpanded && expandedTab === 'upgrade'
                          ? 'wf-btn-gold'
                          : dist.canUpgrade
                            ? 'wf-btn-gold'
                            : 'wf-btn-slate'
                      }`}
                    >
                      {dist.canUpgrade ? '可升级' : '升级方向'}
                    </button>
                  </div>
                )
              ) : dist.status === 'BUILDABLE' ? (
                <>
                  <span className="font-pixel-num text-[10.5px] font-black text-[#e0760c]">
                    ◈{dist.costSupplies} · ₽{dist.costMoney}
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

        {/* Inline Expanded Panel Directly Beneath the Horizontal Card (Flat, Compact, Zero Nested Boxes) */}
        {isExpanded && (
          <div className="border-t border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] px-3 py-2.5">
            {errorMsg && (
              <div className="mb-2 rounded-lg bg-rose-500/12 px-2.5 py-1 text-[11px] font-bold text-rose-600">
                {errorMsg}
              </div>
            )}

            {/* STATE 1: BUILT (被动建筑单屏合并当前收益+升级方向；交互建筑由卡片双按钮切使用/升级) */}
            {dist.status === 'BUILT' && (
              <div
                role="tabpanel"
                aria-labelledby={`${tabBaseId}-${dist.id}-${expandedTab}`}
              >
                {PASSIVE_DISTRICTS.has(dist.id) ? (
                  <div className="flex flex-col gap-2">
                    {renderUseBody(dist)}
                    {renderBranchUpgrades(dist, true)}
                  </div>
                ) : expandedTab === 'use' ? (
                  renderUseBody(dist)
                ) : (
                  renderBranchUpgrades(dist, true)
                )}
              </div>
            )}

            {/* STATE 2: BUILDABLE (待建造) */}
            {dist.status === 'BUILDABLE' && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2">
                  <div className="font-pixel-num flex items-center gap-3 text-xs font-black">
                    <span
                      className={`flex items-center gap-1 ${
                        supplies >= dist.costSupplies ? 'text-[#14998c]' : 'text-[#e11d48]'
                      }`}
                    >
                      <Hammer className="h-3.5 w-3.5" />
                      {supplies}/{dist.costSupplies}
                    </span>
                    <span
                      className={`flex items-center gap-1 ${
                        money >= dist.costMoney ? 'text-[#14998c]' : 'text-[#e11d48]'
                      }`}
                    >
                      <Coins className="h-3.5 w-3.5" />
                      ₽{dist.costMoney}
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

            {/* STATE 3: LOCKED (待解锁) */}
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
      ? `「${starterMonInfo.zhName}整装待发 · ${activeDiffLabel}·${activeFormatLabel}」`
      : '「点击领养首位搭档！」',
    `「${activeCampaign.nameZh} · 启动 ₽${startMoneyPreview}${bountyMult > 1 ? ` · 赏金 ${bountyMult.toFixed(2)}×` : ''}」`,
    flaskUnlocked || frontierBuilt
      ? `「${flaskUnlocked ? `水壶 ${launchConfig.healingFlaskMode ? `${maxFlaskCharges}次已开` : '可开启'}` : ''}${flaskUnlocked && frontierBuilt ? ' · ' : ''}${frontierBuilt ? `护符 ${launchConfig.selectedCharms.length}/${maxStartCharms}` : ''}」`
      : `「已建区域 ${builtList.length}/${enrichedDistricts.length} · 点击下方建筑管理升级」`,
  ];

  return (
    <div className="flex flex-col gap-2.5 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {/* 1. Living Town Stage (Reflects selected TownStyle + Day/Night cleanly) */}
      <section className="wf-panel relative overflow-hidden border-2 border-white">
        <div
          className="relative overflow-hidden transition-all duration-500"
          style={{
            background: isNight ? activeTownTheme.nightBg : activeTownTheme.dayBg,
          }}
        >
          {/* Subtle GBA Town Plaza Backdrop */}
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

          {/* Interactive Stage with Corner Actions, Bobbing Starter & Speech Bubble */}
          <div className="relative z-10 flex h-44 items-end justify-center px-2 pt-2">
            {/* Left Quick Actions */}
            <div className="absolute left-2 top-2 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={onGoPcBox}
                className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-[10px]"
              >
                电脑
              </button>
              {ownedChoices.length > 0 && (
                <button
                  type="button"
                  onClick={() => jumpToDistrict('safari_zone')}
                  className="wf-btn wf-btn-cyan !rounded-lg px-2.5 py-1 text-[10px]"
                >
                  换搭档
                </button>
              )}
            </div>

            {/* Right Quick Actions + Day/Night Toggle */}
            <div className="absolute right-2 top-2 z-20 flex flex-col items-end gap-1.5">
              {onGoAdventure && (
                <button
                  type="button"
                  onClick={onGoAdventure}
                  className="wf-btn wf-btn-gold !rounded-lg px-3 py-1 text-[10.5px]"
                >
                  出发 →
                </button>
              )}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => jumpToDistrict('town_square')}
                  className="wf-btn wf-btn-slate !rounded-lg px-2 py-1 text-[10px]"
                >
                  {activeDiffLabel}·{activeFormatLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setIsNight((v) => !v)}
                  className="wf-btn wf-btn-slate !rounded-lg px-2 py-1 text-[10px]"
                  aria-label="切换昼夜"
                >
                  {isNight ? '🌙' : '☀'}
                </button>
              </div>
            </div>

            {/* Center Bobbing Starter Sprite */}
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

            {/* Compact Crisp Speech Bubble */}
            <button
              type="button"
              onClick={() => setQuoteIdx((i) => (i + 1) % townTips.length)}
              className="absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between gap-2 rounded-xl border border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)]/95 px-2.5 py-1.5 text-left shadow-sm"
            >
              <span className="shrink-0 text-[10.5px] font-black text-[var(--wf-ink)]">
                {starterMonInfo
                  ? `${starterMonInfo.shiny ? '★ ' : ''}${starterMonInfo.zhName}`
                  : '城镇'}
                {partnerMonInfo && (
                  <span className="ml-1 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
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
      </section>

      {/* 2. World Flipper Segmented 3-State Building Filter */}
      <WfSegment
        size="sm"
        value={stateFilter}
        onChange={setStateFilter}
        options={[
          { id: 'ALL', label: '全部', badge: enrichedDistricts.length, activeTone: 'cyan' },
          { id: 'BUILT', label: '使用', badge: builtList.length, activeTone: 'emerald' },
          { id: 'BUILDABLE', label: '待建造', badge: buildableList.length, activeTone: 'gold' },
          { id: 'LOCKED', label: '待解锁', badge: lockedList.length, activeTone: 'cyan' },
        ]}
      />

      {/* 3. State Group 1: BUILT (使用中) */}
      {(stateFilter === 'ALL' || stateFilter === 'BUILT') && builtList.length > 0 && (
        <section aria-label="使用中建筑" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black text-[#14998c]">
              使用中 ({builtList.length})
            </span>
            <span className="h-px flex-1 bg-[var(--wf-border-panel)]" />
          </div>
          {builtList.map(renderDistrictCard)}
        </section>
      )}

      {/* 4. State Group 2: BUILDABLE (待建造) */}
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

      {/* 5. State Group 3: LOCKED (待解锁) */}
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
    </div>
  );
}
