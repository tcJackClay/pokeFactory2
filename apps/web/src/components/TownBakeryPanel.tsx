import { useState } from 'react';
import { getAbilityZh, getNatureZh, getSpeciesZh } from '@rogue/assets/client';
import { getEffectiveDexAbilities } from '@rogue/battle-adapter/dex';
import {
  BAKERY_TREATS_CATALOG,
  hasHubUpgrade,
  isAllTownMaxed,
  LARGE_COIN_CASE_PRICE,
  MAX_LARGE_COIN_CASES,
  MAX_SMALL_COIN_CASES,
  NATURE_MINTS_CATALOG,
  SMALL_COIN_CASE_PRICE,
  SUPPLY_EXCHANGE_GOLD_RATE,
  TOWN_ABILITY_CAPSULE_PRICE,
  TOWN_ABILITY_PATCH_PRICE,
  TOWN_EMERGENCY_BERRY_PRICE,
  TOWN_MINT_PRICE,
} from '@rogue/core';
import type { BakeryTreatId, PlayerProfile, StatBlock } from '@rogue/shared';
import { Coins } from 'lucide-react';
import { BerryFlatIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { MonPickerStrip } from './MonPickerStrip';
import type { CultivationTab } from './PartnerCultivationSheet';
import { UniqueIcon } from './UniqueBadge';
import { NoticeBar, WfEmptyState, type NoticeTone } from './WfUi';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';
import { getStatLabelZh, STAT_IV_ROWS } from '../utils/pokemonStats';

interface TownBakeryPanelProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onOpenCultivate?: (tab?: CultivationTab, monUid?: string) => void;
}

const POPULAR_NATURE_MINTS = NATURE_MINTS_CATALOG.filter((m) => m.popular);

export function TownBakeryPanel({
  profile,
  onProfileUpdated,
  onOpenCultivate,
}: TownBakeryPanelProps) {
  const hasBakery = hasHubUpgrade(profile.hubUpgrades, 'town_market_bakery');
  const hasTreats = hasHubUpgrade(profile.hubUpgrades, 'town_market_treats');
  const hasBank = hasHubUpgrade(profile.hubUpgrades, 'hub_market_bank');
  const allMaxed = isAllTownMaxed(profile.townDistricts, profile.hubUpgrades);

  const pcMons = profile.safariMons ?? [];
  const defaultMonUid =
    (profile.preferredStarterUid && pcMons.find((m) => m.uid === profile.preferredStarterUid)?.uid) ||
    pcMons.find((m) => m.speciesId === profile.preferredStarterSpeciesId)?.uid ||
    pcMons[0]?.uid ||
    '';
  const [selectedUid, setSelectedUid] = useState<string>(defaultMonUid);
  const [showAllMints, setShowAllMints] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: NoticeTone } | null>(null);

  const activeMon = pcMons.find((m) => m.uid === selectedUid) ?? pcMons[0];
  const activeAbilities = activeMon
    ? getEffectiveDexAbilities(activeMon.speciesId, Boolean(profile.patchMode))
    : null;
  const berries = profile.hubBerries ?? 0;

  const cupcake = BAKERY_TREATS_CATALOG[0];
  const pie = BAKERY_TREATS_CATALOG[1];
  const weakenTea = BAKERY_TREATS_CATALOG[2];

  const handleBake = async (stat: keyof StatBlock, treatId: BakeryTreatId) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/bakery/bake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, stat, treatId }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '烘焙失败', tone: 'error' });
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      const statLabel = getStatLabelZh(stat);
      const tMeta = BAKERY_TREATS_CATALOG.find((t) => t.id === treatId);
      setNotice({
        text: `${getSpeciesZh(activeMon.speciesId, activeMon.name)} ${statLabel} ${
          (tMeta?.deltaIv ?? 0) > 0 ? `+${tMeta?.deltaIv}` : tMeta?.deltaIv
        } IV！`,
        tone: 'success',
      });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleBuyEmergencyBerries = async () => {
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
        setNotice({ text: data.error || '购买失败', tone: 'error' });
        return;
      }
      battleAudio.playHeal();
      onProfileUpdated(data.profile);
      setNotice({ text: '已购入 3 颗培育树果入仓！', tone: 'success' });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCultivate = async (action: 'mint' | 'capsule' | 'patch', nature?: string) => {
    if (busy || !activeMon) return;
    setBusy(true);
    setNotice(null);
    const wasHidden = Boolean(hiddenAbility && activeMon.ability === hiddenAbility);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/cultivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monUid: activeMon.uid, action, nature }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '培养失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice({
        text:
          action === 'mint' && nature
            ? `已修改性格为「${getNatureZh(nature)}」`
            : action === 'patch'
              ? wasHidden
                ? '已切回普通特性！'
                : '已觉醒隐藏特性！'
              : '已切换普通特性！',
        tone: 'success',
      });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleExchangeSupplies = async (amount: number) => {
    if (busy || amount <= 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/town/exchange-supplies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: PlayerProfile;
        exchanged?: number;
        goldGain?: number;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '兑换失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice({ text: `已兑换 ◈${data.exchanged} → +₽${data.goldGain?.toLocaleString()}`, tone: 'success' });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleBuyCoinCase = async (size: 'small' | 'large') => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/hub-mart/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entryId: size === 'large' ? 'hub_coin_case_large' : 'hub_coin_case_small',
          quantity: 1,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (!res.ok || !data.profile) {
        setNotice({ text: data.error || '购入失败', tone: 'error' });
        return;
      }
      battleAudio.playCaptureSuccess();
      onProfileUpdated(data.profile);
      setNotice({
        text:
          size === 'large'
            ? '已购入大硬币盒，开局 +₽10,000'
            : '已购入小硬币盒，开局 +₽1,000',
        tone: 'success',
      });
    } catch {
      setNotice({ text: '网络异常，请稍后重试', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const smallCases = profile.hubBag?.coinCases?.small ?? 0;
  const largeCases = profile.hubBag?.coinCases?.large ?? 0;

  const hasLockedUniqueAbility = Boolean(activeMon?.uniqueMeta?.exoticAbility);
  const ability0 = activeAbilities?.['0'];
  const ability1 = activeAbilities?.['1'];
  const hiddenAbility = activeAbilities?.['H'];
  const hasAltRegular = Boolean(
    activeMon &&
      !hasLockedUniqueAbility &&
      (!hiddenAbility || activeMon.ability !== hiddenAbility) &&
      ability0 &&
      ability1 &&
      ability0 !== ability1
  );
  const canPatch = Boolean(
    activeMon &&
      !hasLockedUniqueAbility &&
      hiddenAbility &&
      (activeMon.ability !== hiddenAbility || (ability0 && ability0 !== hiddenAbility))
  );
  const isCurrentlyHidden = Boolean(activeMon && hiddenAbility && activeMon.ability === hiddenAbility);

  return (
    <div className="flex flex-col gap-2.5">
      {/* Stock & Immediate Emergency Berry Stall */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-black">
          <span className="font-pixel-num inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <ItemSprite itemKey="sitrusberry" className="h-4 w-4" />
            树果仓 {berries}
          </span>
          <div className="flex items-center gap-1.5">
            {onOpenCultivate && (hasBakery || hasTreats) && (
              <button
                type="button"
                onClick={() => onOpenCultivate(hasBakery ? 'iv' : 'nature', activeMon?.uid)}
                className="text-[10.5px] font-black text-[color:var(--skin-accent-ink)]"
              >
                综合培养 →
              </button>
            )}
            <button
              type="button"
              disabled={busy || profile.money < TOWN_EMERGENCY_BERRY_PRICE * 3}
              onClick={handleBuyEmergencyBerries}
              aria-label={`+3果 ₽${TOWN_EMERGENCY_BERRY_PRICE * 3}`}
              className="wf-btn wf-btn-gold h-8 gap-0.5 !rounded-lg px-2 text-[10.5px]"
            >
              <span>+3</span>
              <BerryFlatIcon className="h-3 w-3" />
              <span>₽{TOWN_EMERGENCY_BERRY_PRICE * 3}</span>
            </button>
          </div>
        </div>
        <div className="border-b border-[var(--wf-border-card)]" />
      </div>

      {notice && (
        <NoticeBar tone={notice.tone} variant="inline">
          {notice.text}
        </NoticeBar>
      )}

      {/* Shared PC Pokémon Selector for Bakery & Mint/Ability Shop */}
      {(hasBakery || hasTreats) && (
        <>
          {pcMons.length === 0 ? (
            <WfEmptyState size="sm">电脑暂无宝可梦</WfEmptyState>
          ) : (
            <MonPickerStrip
              items={pcMons}
              selectedUid={activeMon?.uid}
              onSelect={(uid) => {
                setSelectedUid(uid);
                setConfirmKey(null);
              }}
            />
          )}
        </>
      )}

      {/* 1. Bakery: Out-of-Run IV Baking */}
      {hasBakery && activeMon && (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
            <span className="font-black text-[var(--wf-ink)]">树果烘焙 · 个体 IV</span>
            <span className="font-pixel-num inline-flex flex-wrap items-center gap-1 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
              <span className="inline-flex items-center gap-0.5">
                +1:{cupcake.berryCost}
                <BerryFlatIcon className="h-2.5 w-2.5" />
                /₽{cupcake.moneyCost}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5">
                +5:{pie.berryCost}
                <BerryFlatIcon className="h-2.5 w-2.5" />
                /₽{pie.moneyCost}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5">
                -5:{weakenTea.berryCost}
                <BerryFlatIcon className="h-2.5 w-2.5" />
                /₽{weakenTea.moneyCost}
              </span>
            </span>
          </div>
          <div className="divide-y divide-[var(--wf-border-card)]">
            {STAT_IV_ROWS.map(({ key, label }) => {
              const val = activeMon.ivs[key];
              const canPlus1 =
                !busy && val < 31 && berries >= cupcake.berryCost && profile.money >= cupcake.moneyCost;
              const canPlus5 =
                !busy && val < 31 && berries >= pie.berryCost && profile.money >= pie.moneyCost;
              const canMinus5 =
                !busy && val > 0 && berries >= weakenTea.berryCost && profile.money >= weakenTea.moneyCost;
              return (
                <div key={key} className="flex items-center justify-between gap-2 py-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="w-7 shrink-0 text-[11px] font-black text-[var(--wf-ink)]">
                      {label}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                      <div
                        className={`h-full rounded-full transition-[width] ${
                          val >= 31 ? 'bg-[color:var(--skin-accent)]' : val >= 25 ? 'bg-[#0284c7]' : 'bg-[#ff9421]'
                        }`}
                        style={{ width: `${Math.round((val / 31) * 100)}%` }}
                      />
                    </div>
                    <span
                      className={`font-pixel-num w-6 shrink-0 text-right text-[11px] font-black ${
                        val >= 31 ? 'text-[color:var(--skin-accent-ink)]' : 'text-[var(--wf-ink)]'
                      }`}
                    >
                      {val}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={!canPlus1}
                      onClick={() => handleBake(key, 'cupcake')}
                      className={`wf-btn h-7 !rounded-md px-2 text-[10px] ${
                        canPlus1 ? 'wf-btn-emerald' : 'wf-btn-slate'
                      }`}
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      disabled={!canPlus5}
                      onClick={() => handleBake(key, 'pie')}
                      className={`wf-btn h-7 !rounded-md px-2 text-[10px] ${
                        canPlus5 ? 'wf-btn-gold' : 'wf-btn-slate'
                      }`}
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      disabled={!canMinus5}
                      onClick={() => handleBake(key, 'weaken_tea')}
                      className="wf-btn wf-btn-slate h-7 !rounded-md px-2 text-[10px]"
                    >
                      -5
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Mint & Ability Cultivation (Gold Only) */}
      {hasTreats && activeMon && (
        <div
          className={`flex flex-col gap-2 ${
            hasBakery ? 'border-t border-[var(--wf-border-card)] pt-2' : ''
          }`}
        >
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
              <span className="font-pixel-num font-black text-[#c2410c] dark:text-[#fbbf24]">₽{TOWN_MINT_PRICE}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {(showAllMints ? NATURE_MINTS_CATALOG : POPULAR_NATURE_MINTS).map((n) => {
              const isCurrent = activeMon.nature === n.nature;
              const mintKey = `mint:${n.nature}`;
              const isConfirming = confirmKey === mintKey;
              return (
                <button
                  key={n.nature}
                  type="button"
                  disabled={busy || isCurrent || profile.money < TOWN_MINT_PRICE}
                  onClick={() => {
                    if (!isConfirming) {
                      setConfirmKey(mintKey);
                      return;
                    }
                    setConfirmKey(null);
                    void handleCultivate('mint', n.nature);
                  }}
                  className={`rounded-lg px-2 py-1 text-[10px] font-black transition ${
                    isCurrent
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

          <div className="flex items-center justify-between gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
            <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-black text-[var(--wf-ink-muted)]">
              <span className="truncate">特性：{getAbilityZh(activeMon.ability)}</span>
              {hasLockedUniqueAbility && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/12 px-1 py-0.5 text-[9px] font-black text-rose-700 dark:text-rose-300">
                  <UniqueIcon rarity={activeMon.uniqueMeta?.rarity ?? 'EXOTIC'} className="h-2.5 w-2.5" />
                  已锁
                </span>
              )}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={busy || !hasAltRegular || profile.money < TOWN_ABILITY_CAPSULE_PRICE}
                onClick={() => {
                  if (confirmKey !== 'capsule') {
                    setConfirmKey('capsule');
                    return;
                  }
                  setConfirmKey(null);
                  void handleCultivate('capsule');
                }}
                className={`wf-btn h-7 !rounded-lg px-2 text-[10px] ${
                  confirmKey === 'capsule'
                    ? 'wf-btn-danger'
                    : hasAltRegular && profile.money >= TOWN_ABILITY_CAPSULE_PRICE
                      ? 'wf-btn-cyan'
                      : 'wf-btn-slate'
                }`}
              >
                {confirmKey === 'capsule'
                  ? `确认 ₽${TOWN_ABILITY_CAPSULE_PRICE}`
                  : `胶囊 ₽${TOWN_ABILITY_CAPSULE_PRICE}`}
              </button>
              <button
                type="button"
                disabled={busy || !canPatch || profile.money < TOWN_ABILITY_PATCH_PRICE}
                onClick={() => {
                  if (confirmKey !== 'patch') {
                    setConfirmKey('patch');
                    return;
                  }
                  setConfirmKey(null);
                  void handleCultivate('patch');
                }}
                className={`wf-btn h-7 !rounded-lg px-2 text-[10px] ${
                  confirmKey === 'patch'
                    ? 'wf-btn-danger'
                    : canPatch && profile.money >= TOWN_ABILITY_PATCH_PRICE
                      ? 'wf-btn-gold'
                      : 'wf-btn-slate'
                }`}
              >
                {confirmKey === 'patch'
                  ? `确认 ₽${TOWN_ABILITY_PATCH_PRICE}`
                  : `${isCurrentlyHidden ? '切普特' : '梦特'} ₽${TOWN_ABILITY_PATCH_PRICE}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Adventure Bank: Coin Cases + Gym Interest + Endgame Supply Exchange */}
      {hasBank && (
        <div
          className={`flex flex-col gap-2 text-[11px] ${
            hasBakery || hasTreats ? 'border-t border-[var(--wf-border-card)] pt-2' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="flex items-center gap-1 font-black text-[#c2410c] dark:text-[#fbbf24]">
              <Coins className="h-3.5 w-3.5 shrink-0" />
              硬币盒开局 +₽{(smallCases * 1000 + largeCases * 10000).toLocaleString()}
            </span>
            {allMaxed && profile.buildingSupplies > 0 && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleExchangeSupplies(1)}
                  className="wf-btn wf-btn-gold h-6 !rounded-md px-2 text-[10px]"
                >
                  ◈1→₽{SUPPLY_EXCHANGE_GOLD_RATE}
                </button>
                {profile.buildingSupplies > 1 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleExchangeSupplies(profile.buildingSupplies)}
                    className="wf-btn wf-btn-emerald h-6 !rounded-md px-2 text-[10px]"
                  >
                    全兑 ◈{profile.buildingSupplies}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={busy || smallCases >= MAX_SMALL_COIN_CASES || profile.money < SMALL_COIN_CASE_PRICE}
              onClick={() => {
                if (confirmKey !== 'coin:small') {
                  setConfirmKey('coin:small');
                  return;
                }
                setConfirmKey(null);
                void handleBuyCoinCase('small');
              }}
              className={`wf-btn min-h-10 flex-col gap-0.5 !rounded-lg px-2 py-1 text-[10px] leading-tight ${
                confirmKey === 'coin:small'
                  ? 'wf-btn-danger'
                  : smallCases < MAX_SMALL_COIN_CASES && profile.money >= SMALL_COIN_CASE_PRICE
                    ? 'wf-btn-gold'
                    : 'wf-btn-slate'
              }`}
            >
              {smallCases >= MAX_SMALL_COIN_CASES ? (
                <span>小硬币盒 已满</span>
              ) : confirmKey === 'coin:small' ? (
                <span>确认购买 ₽{SMALL_COIN_CASE_PRICE.toLocaleString()}</span>
              ) : (
                <>
                  <span>小硬币盒 {smallCases}/{MAX_SMALL_COIN_CASES}</span>
                  <span className="font-pixel-num text-[9.5px] opacity-95">
                    ₽{SMALL_COIN_CASE_PRICE.toLocaleString()} · +₽1k/局
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={busy || largeCases >= MAX_LARGE_COIN_CASES || profile.money < LARGE_COIN_CASE_PRICE}
              onClick={() => {
                if (confirmKey !== 'coin:large') {
                  setConfirmKey('coin:large');
                  return;
                }
                setConfirmKey(null);
                void handleBuyCoinCase('large');
              }}
              className={`wf-btn min-h-10 flex-col gap-0.5 !rounded-lg px-2 py-1 text-[10px] leading-tight ${
                confirmKey === 'coin:large'
                  ? 'wf-btn-danger'
                  : largeCases < MAX_LARGE_COIN_CASES && profile.money >= LARGE_COIN_CASE_PRICE
                    ? 'wf-btn-gold'
                    : 'wf-btn-slate'
              }`}
            >
              {largeCases >= MAX_LARGE_COIN_CASES ? (
                <span>大硬币盒 已满</span>
              ) : confirmKey === 'coin:large' ? (
                <span>确认购买 ₽{LARGE_COIN_CASE_PRICE.toLocaleString()}</span>
              ) : (
                <>
                  <span>大硬币盒 {largeCases}/{MAX_LARGE_COIN_CASES}</span>
                  <span className="font-pixel-num text-[9.5px] opacity-95">
                    ₽{LARGE_COIN_CASE_PRICE.toLocaleString()} · +₽10k/局
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
