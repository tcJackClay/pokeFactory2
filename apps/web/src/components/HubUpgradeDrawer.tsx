import { useMemo, useState } from 'react';
import {
  getHubUpgradeById,
  HUB_UPGRADES_CATALOG,
  isTownDistrictUnlocked,
  TOWN_DISTRICTS_CATALOG,
  TOWN_STYLES_CATALOG,
} from '@rogue/core';
import type { HubUpgradeId, PlayerProfile, TownDistrictId, TownStyleId } from '@rogue/shared';
import {
  Building2,
  CheckCircle2,
  Coins,
  FlaskConical,
  Hammer,
  HeartHandshake,
  Lock,
  Shield,
  ShoppingBag,
  Sparkles,
  Store,
  Trees,
  X,
} from 'lucide-react';
import { battleAudio } from '../utils/battleAudio';

const DISTRICT_ICONS: Record<TownDistrictId, typeof Building2> = {
  town_square: Building2,
  prof_lab: FlaskConical,
  safari_zone: Trees,
  marts: ShoppingBag,
  daycare: HeartHandshake,
  berry_field: Sparkles,
  challenge_frontier: Shield,
  market: Store,
};

interface HubUpgradeDrawerProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onClose: () => void;
}

/**
 * Interactive Town Construction Center (城镇建设):
 * - 8 authentic Town Districts (unlock plots + upgrade per-district facility trees)
 * - 4 Town visual styles persisted on player profile
 * - Unified dual-theme semantic tokens (--ui-*)
 */
export function HubUpgradeDrawer({ profile, onProfileUpdated, onClose }: HubUpgradeDrawerProps) {
  const [selectedDistrict, setSelectedDistrict] = useState<TownDistrictId>('town_square');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const builtSet = useMemo(() => new Set(profile.hubUpgrades ?? []), [profile.hubUpgrades]);
  const unlockedDistrictCount = useMemo(
    () =>
      TOWN_DISTRICTS_CATALOG.filter((d) =>
        isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, d.id)
      ).length,
    [profile.townDistricts, profile.hubUpgrades]
  );

  const activeStyleId: TownStyleId = profile.townStyle ?? 'wooden';
  const activeStyle =
    TOWN_STYLES_CATALOG.find((s) => s.id === activeStyleId) ?? TOWN_STYLES_CATALOG[0];

  const activeDistrictDef =
    TOWN_DISTRICTS_CATALOG.find((d) => d.id === selectedDistrict) ?? TOWN_DISTRICTS_CATALOG[0];
  const activeDistrictUnlocked = isTownDistrictUnlocked(
    profile.townDistricts,
    profile.hubUpgrades,
    activeDistrictDef.id
  );
  const districtUpgrades = useMemo(
    () => HUB_UPGRADES_CATALOG.filter((u) => u.districtId === activeDistrictDef.id),
    [activeDistrictDef.id]
  );

  const handleUnlockDistrict = async (districtId: TownDistrictId) => {
    setBusyKey(`district:${districtId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town-unlock-district`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ districtId }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setErrorMsg(data.error || '区域开辟失败');
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuildFacility = async (upgradeId: HubUpgradeId) => {
    setBusyKey(`upgrade:${upgradeId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/hub-upgrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upgradeId }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setErrorMsg(data.error || '设施建造失败');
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
    setBusyKey(`style:${styleId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/profile/${profile.id}/town-style`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ styleId }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        battleAudio.playHeal();
        onProfileUpdated(data.profile);
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs md:items-center md:p-3"
      onClick={onClose}
    >
      <div
        className="wf-panel flex max-h-[88dvh] w-full max-w-[430px] flex-col overflow-hidden !rounded-b-none !rounded-t-3xl text-[var(--wf-ink)] md:!rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Header (No redundant subtitle, single resource bar) */}
        <div
          className={`relative border-b border-[var(--wf-border-card)] bg-gradient-to-b ${activeStyle.accentCls} px-4 pb-3 pt-3.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-base font-black text-[var(--wf-ink)]">
              <Hammer className="h-4 w-4 text-[#e0760c]" />
              <span>城镇建设</span>
              <span className="font-pixel-num rounded-full bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#d97706]">
                {unlockedDistrictCount}/{TOWN_DISTRICTS_CATALOG.length} · 设施 {builtSet.size}/{HUB_UPGRADES_CATALOG.length}
              </span>
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="wf-btn wf-btn-slate h-8 w-8 shrink-0 !rounded-lg p-0"
              aria-label="关闭"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <div className="font-pixel-num flex items-center gap-3 font-black">
              <span className="flex items-center gap-1 text-[#d97706]">
                <Hammer className="h-3.5 w-3.5" />
                {profile.buildingSupplies}
              </span>
              <span className="flex items-center gap-1 text-[#0f9d8e]">
                <Coins className="h-3.5 w-3.5" />
                ₽{profile.money}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {TOWN_STYLES_CATALOG.map((st) => {
                const active = st.id === activeStyleId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => handleSwitchStyle(st.id)}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-black transition ${
                      active
                        ? 'wf-keep-white bg-[#1fc3b3] text-white'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {st.nameZh}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Scrollable Town Map & Selected District Facilities */}
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-3 py-1.5 text-[11px] font-bold text-rose-500">
              {errorMsg}
            </div>
          )}

          {/* 8-District Visual Town Map Grid */}
          <div className="grid grid-cols-4 gap-1.5">
            {TOWN_DISTRICTS_CATALOG.map((dist) => {
              const Icon = DISTRICT_ICONS[dist.id] ?? Building2;
              const unlocked = isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, dist.id);
              const totalFac = HUB_UPGRADES_CATALOG.filter((u) => u.districtId === dist.id).length;
              const builtFac = HUB_UPGRADES_CATALOG.filter(
                (u) => u.districtId === dist.id && builtSet.has(u.id)
              ).length;
              const selected = selectedDistrict === dist.id;
              return (
                <button
                  key={dist.id}
                  type="button"
                  onClick={() => {
                    setSelectedDistrict(dist.id);
                    setErrorMsg(null);
                  }}
                  className={`relative flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2.5 text-center transition active:scale-95 ${
                    selected
                      ? 'border-amber-400 bg-amber-500/12 ring-1 ring-amber-400/45'
                      : unlocked
                        ? 'border-[var(--ui-border-strong)] bg-[var(--ui-surface-raised)]'
                        : 'border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-inset)] opacity-75'
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                      unlocked
                        ? builtFac === totalFac
                          ? 'bg-emerald-500/20 text-emerald-500'
                          : 'bg-sky-500/15 text-sky-500'
                        : 'bg-[var(--ui-surface)] text-[var(--ui-text-muted)]'
                    }`}
                  >
                    {unlocked ? <Icon className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                  </div>
                  <span className="line-clamp-1 text-[10.5px] font-extrabold text-[var(--ui-text)]">
                    {dist.nameZh}
                  </span>
                  <span className="font-pixel-num text-[9px] font-bold text-[var(--ui-text-muted)]">
                    {unlocked ? `${builtFac}/${totalFac}` : '未开辟'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected District Detail & Facility Tree (Flat dividers, no nested borders) */}
          <div className="border-t border-[var(--wf-border-card)] pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black text-[var(--wf-ink)]">{activeDistrictDef.nameZh}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-black ${
                    activeDistrictUnlocked
                      ? 'bg-[#e6faf7] text-[#128a7e]'
                      : 'bg-[#fef3c7] text-[#d97706]'
                  }`}
                >
                  {activeDistrictUnlocked ? '已开辟' : '待开辟'}
                </span>
              </div>
              {!activeDistrictUnlocked && (
                <button
                  type="button"
                  disabled={
                    Boolean(busyKey) ||
                    profile.buildingSupplies < activeDistrictDef.costSupplies ||
                    profile.money < activeDistrictDef.costMoney
                  }
                  onClick={() => handleUnlockDistrict(activeDistrictDef.id)}
                  className="wf-btn wf-btn-gold h-8 shrink-0 px-3 text-xs"
                >
                  {busyKey === `district:${activeDistrictDef.id}`
                    ? '开辟中…'
                    : `开辟 ◈${activeDistrictDef.costSupplies}·₽${activeDistrictDef.costMoney}`}
                </button>
              )}
            </div>

            {activeDistrictUnlocked && (
              <div className="mt-2 divide-y divide-[var(--wf-border-card)]">
                {districtUpgrades.map((item) => {
                  const isBuilt = builtSet.has(item.id);
                  const missingPrereq =
                    item.requiresUpgradeId && !builtSet.has(item.requiresUpgradeId)
                      ? getHubUpgradeById(item.requiresUpgradeId)
                      : null;
                  const canAfford =
                    !missingPrereq &&
                    profile.buildingSupplies >= item.costSupplies &&
                    profile.money >= item.costMoney;
                  const isBusy = busyKey === `upgrade:${item.id}`;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[var(--wf-ink)]">{item.nameZh}</div>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--wf-ink-muted)]">
                          {item.descZh}
                        </p>
                        {missingPrereq && (
                          <p className="mt-0.5 text-[10px] font-bold text-[#d97706]">
                            前置：{missingPrereq.nameZh}
                          </p>
                        )}
                      </div>
                      {isBuilt ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#e6faf7] px-2 py-1 text-[10px] font-black text-[#128a7e]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          已建
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford || Boolean(busyKey)}
                          onClick={() => handleBuildFacility(item.id)}
                          className={`wf-btn shrink-0 flex-col px-2.5 py-1 text-[10.5px] ${
                            canAfford ? 'wf-btn-gold' : 'wf-btn-slate'
                          }`}
                        >
                          <span>{isBusy ? '建造中…' : '建造'}</span>
                          <span className="font-pixel-num text-[9px] font-bold">
                            ◈{item.costSupplies}·₽{item.costMoney}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
