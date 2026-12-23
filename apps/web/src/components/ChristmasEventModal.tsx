import { useEffect, useState } from 'react';
import { getAbilityZh, getMoveZh, getNatureZh, getSpeciesZh } from '@rogue/assets/client';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import {
  CHRISTMAS_EVENT_MILESTONE_STAGES,
  CHRISTMAS_EVENT_REFRESH_COST,
  CHRISTMAS_FRAME_ID,
  CHRISTMAS_THEME_ID,
  CHRISTMAS_UNIQUE_CATALOG,
  resolveActiveThemeId,
  resolveEquippedTrainerSprite,
} from '@rogue/core';
import type { PlayerProfile } from '@rogue/shared';

type ChristmasEventState = NonNullable<PlayerProfile['christmasEvent']>;
import { Check, Gift, RefreshCw, Snowflake, Sparkles, Target } from 'lucide-react';
import { apiFetch } from '../utils/basePath';
import { battleAudio } from '../utils/battleAudio';
import { FramedTrainerAvatar } from './FramedTrainerAvatar';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { UniqueBadge } from './UniqueBadge';
import { NoticeBar, WfModal } from './WfUi';

interface ChristmasEventModalProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onClose: () => void;
}

export function ChristmasEventModal({
  profile,
  onProfileUpdated,
  onClose,
}: ChristmasEventModalProps) {
  const [eventState, setEventState] = useState<ChristmasEventState | null>(
    profile.christmasEvent ?? null
  );
  const [loading, setLoading] = useState(!profile.christmasEvent?.offer);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch(`/api/profile/${profile.id}/events/christmas`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; state?: ChristmasEventState; profile?: PlayerProfile } | null) => {
        if (!active || !data?.ok) return;
        if (data.state) setEventState(data.state);
        if (data.profile) onProfileUpdated(data.profile);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile.id]);

  const effectiveState = eventState ?? profile.christmasEvent ?? null;
  const offer = effectiveState?.offer ?? null;
  const tracking = Boolean(effectiveState?.tracking);
  const caughtNormalSet = new Set(effectiveState?.caughtTemplateIds ?? []);
  const caughtShinySet = new Set(effectiveState?.caughtShinyTemplateIds ?? []);
  const themeClaimed =
    Boolean(effectiveState?.themeClaimed) ||
    Boolean(profile.unlockedThemeIds?.includes(CHRISTMAS_THEME_ID));
  const themeEquipped = resolveActiveThemeId(profile) === CHRISTMAS_THEME_ID;
  const milestoneEligible = Boolean(effectiveState?.milestoneEligible);
  const milestoneClaimed = Boolean(effectiveState?.milestoneClaimed);
  const canAffordRefresh = profile.money >= CHRISTMAS_EVENT_REFRESH_COST;
  const trainerSprite = resolveEquippedTrainerSprite(profile);

  const handleToggleTrack = async () => {
    if (busyKey || !offer) return;
    setBusyKey('track');
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/events/christmas/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracking: !tracking }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        tracking?: boolean;
        state?: ChristmasEventState;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice({ tone: 'error', text: data.error ?? '操作失败' });
        return;
      }
      if (data.state) setEventState(data.state);
      if (data.profile) onProfileUpdated(data.profile);
      setNotice({
        tone: 'success',
        text: data.tracking ? '已开启活动追踪，下局野外必遇' : '已取消活动追踪',
      });
    } catch {
      setNotice({ tone: 'error', text: '网络异常，请稍后重试' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRefreshOffer = async () => {
    if (busyKey || !canAffordRefresh) return;
    setBusyKey('refresh');
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/events/christmas/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        state?: ChristmasEventState;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice({ tone: 'error', text: data.error ?? '刷新失败' });
        return;
      }
      if (data.state) setEventState(data.state);
      if (data.profile) onProfileUpdated(data.profile);
      setNotice({ tone: 'success', text: '已切换新的圣诞独特信号' });
    } catch {
      setNotice({ tone: 'error', text: '网络异常，刷新失败' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimOrEquipTheme = async () => {
    if (busyKey) return;
    setBusyKey('theme');
    setNotice(null);
    try {
      const endpoint = themeClaimed
        ? '/api/cosmetics/theme'
        : `/api/profile/${profile.id}/events/christmas/claim-theme`;
      const payload = themeClaimed
        ? { profileId: profile.id, themeId: CHRISTMAS_THEME_ID }
        : { equip: true };
      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        state?: ChristmasEventState;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ tone: 'error', text: data.error ?? '换肤失败' });
        return;
      }
      battleAudio.playCaptureSuccess();
      if (data.state) setEventState(data.state);
      onProfileUpdated(data.profile);
      setNotice({
        tone: 'success',
        text: themeClaimed ? '已切换「冬夜暖灯」皮肤' : '已永久领取并换上「冬夜暖灯」',
      });
    } catch {
      setNotice({ tone: 'error', text: '网络异常，请重试' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimMilestone = async () => {
    if (busyKey || !milestoneEligible || milestoneClaimed) return;
    setBusyKey('milestone');
    setNotice(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/events/christmas/claim-milestone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        state?: ChristmasEventState;
        profile?: PlayerProfile;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        setNotice({ tone: 'error', text: data.error ?? '领取失败' });
        return;
      }
      battleAudio.playCaptureSuccess();
      if (data.state) setEventState(data.state);
      onProfileUpdated(data.profile);
      setNotice({
        tone: 'success',
        text: '已领取圣诞花环、雪夜送礼人称号与圣诞雪星徽章',
      });
    } catch {
      setNotice({ tone: 'error', text: '网络异常，请重试' });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <WfModal
      onClose={onClose}
      variant="sheet"
      title="冬夜圣诞活动"
      headerRight={
        <span className="inline-flex items-center gap-1 rounded-full bg-[#15803d]/15 px-2 py-0.5 text-[10px] font-black text-[#166534] dark:bg-emerald-500/18 dark:text-emerald-300">
          <Snowflake className="h-3 w-3 shrink-0" />
          <span className="font-pixel-num">12/23–1/05</span>
        </span>
      }
      panelClassName="max-w-md"
    >
      <div className="flex flex-col gap-3 text-[var(--wf-ink)]">
        {notice && (
          <NoticeBar tone={notice.tone} variant="inline" onDismiss={() => setNotice(null)}>
            {notice.text}
          </NoticeBar>
        )}

        {/* Section 1: Seasonal Unique Activity Tracking */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
              <Sparkles className="h-3.5 w-3.5 text-[#dc2626] dark:text-rose-400" />
              <span>活动独特</span>
            </span>
            <span className="font-pixel-num text-[10.5px] font-black text-[var(--wf-ink-muted)]">
              已收 {caughtNormalSet.size}/{CHRISTMAS_UNIQUE_CATALOG.length}
            </span>
          </div>

          {loading && !offer ? (
            <div className="py-5 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
              正在感应冬夜信号…
            </div>
          ) : offer ? (
            <div
              className={`flex flex-col gap-2 pl-2.5 ${
                tracking
                  ? 'border-l-2 border-l-[#15803d] dark:border-l-emerald-400'
                  : offer.isShiny
                    ? 'border-l-2 border-l-amber-400'
                    : 'border-l-2 border-l-[#dc2626]/65'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PokemonSprite
                    speciesId={offer.speciesId}
                    dexNum={offer.dexNum}
                    shiny={Boolean(offer.isShiny)}
                    variant="gen5"
                    className="h-12 w-12 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      {offer.isShiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                      <span className="truncate text-[13px] font-black text-[var(--wf-ink)]">
                        {offer.titleZh || getSpeciesZh(offer.speciesId, offer.name)}
                      </span>
                      <UniqueBadge rarity="EXOTIC" iconOnly />
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                      <span>{getNatureZh(offer.nature)}</span>
                      <span>·</span>
                      <span className="font-pixel-num">4V</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 text-[10px] font-black">
                {offer.exoticAbility && (
                  <span className="rounded bg-[#15803d]/15 px-1.5 py-0.5 text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300">
                    特性·{getAbilityZh(offer.exoticAbility, offer.exoticAbility)}
                  </span>
                )}
                {offer.exoticMoveIds.map((mvId) => (
                  <span
                    key={mvId}
                    className="rounded bg-[#dc2626]/12 px-1.5 py-0.5 text-[#b91c1c] dark:bg-rose-500/20 dark:text-rose-300"
                  >
                    {getMoveZh(mvId, mvId)}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => void handleToggleTrack()}
                  className={`wf-btn h-8 flex-1 gap-1 !rounded-lg text-xs ${
                    tracking ? 'wf-btn-emerald' : 'wf-btn-gold'
                  }`}
                >
                  <Target className="h-3.5 w-3.5" />
                  <span>
                    {busyKey === 'track'
                      ? '处理中…'
                      : tracking
                        ? '已开启活动追踪'
                        : '活动追踪'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyKey) || !canAffordRefresh}
                  onClick={() => void handleRefreshOffer()}
                  className={`wf-btn h-8 shrink-0 gap-1 !rounded-lg px-2.5 text-[11px] ${
                    canAffordRefresh ? 'wf-btn-slate' : 'wf-btn-slate opacity-55'
                  }`}
                >
                  <RefreshCw className={`h-3 w-3 ${busyKey === 'refresh' ? 'animate-spin' : ''}`} />
                  <span className="font-pixel-num">换一只 ₽{CHRISTMAS_EVENT_REFRESH_COST}</span>
                </button>
              </div>
            </div>
          ) : null}

          {/* 3-Species Collection Strip */}
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {CHRISTMAS_UNIQUE_CATALOG.map((tpl) => {
              const dex = getDexSpeciesById(tpl.speciesId);
              const isCurrent = offer?.exoticTemplateId === tpl.id;
              const caughtNormal = caughtNormalSet.has(tpl.id);
              const caughtShiny = caughtShinySet.has(tpl.id);
              const shortName = getSpeciesZh(tpl.speciesId, dex?.name ?? tpl.speciesId);
              return (
                <div
                  key={tpl.id}
                  className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 ${
                    isCurrent
                      ? 'bg-[#15803d]/12 ring-1 ring-[#15803d]/45 dark:bg-emerald-500/15 dark:ring-emerald-400/45'
                      : 'bg-[var(--wf-seg-bg)]'
                  }`}
                >
                  <PokemonSprite
                    speciesId={tpl.speciesId}
                    dexNum={dex?.num}
                    shiny={caughtShiny}
                    variant="gen5"
                    className={`h-7 w-7 shrink-0 ${caughtNormal || caughtShiny ? '' : 'opacity-65'}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10px] font-black text-[var(--wf-ink)]">
                      {shortName}
                    </div>
                    <div className="mt-0.5 flex items-center gap-0.5 text-[9px] font-black">
                      {caughtShiny ? (
                        <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-300">
                          <ShinyIcon className="h-2.5 w-2.5" />
                          闪光
                        </span>
                      ) : caughtNormal ? (
                        <span className="inline-flex items-center gap-0.5 text-[#15803d] dark:text-emerald-300">
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          已收
                        </span>
                      ) : (
                        <span className="text-[var(--wf-ink-muted)]">未收</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[10.5px] font-bold leading-snug text-[var(--wf-ink-muted)]">
            开启活动追踪后下局必遇，与博士实验室及固定种子互不冲突；捕获后立即切换下一只。
          </p>
        </section>

        {/* Section 2: Permanent Festive Cosmetics */}
        <section className="flex flex-col divide-y divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)] pt-2">
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
              <Gift className="h-3.5 w-3.5 text-[#15803d] dark:text-emerald-400" />
              <span>永久节日纪念</span>
            </span>
          </div>

          {/* Row 1: Free Permanent Theme */}
          <div className="flex items-center justify-between gap-2.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#15803d]/40"
                style={{
                  background: 'linear-gradient(135deg, #15803d 0%, #15803d 52%, #dc2626 52%, #dc2626 100%)',
                }}
              >
                <Snowflake className="h-4 w-4 text-white drop-shadow" />
              </span>
              <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                「冬夜暖灯」主题皮肤
              </span>
            </div>
            <button
              type="button"
              disabled={Boolean(busyKey) || themeEquipped}
              onClick={() => void handleClaimOrEquipTheme()}
              className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[11px] ${
                themeEquipped
                  ? 'wf-btn-slate opacity-75'
                  : themeClaimed
                    ? 'wf-btn-cyan'
                    : 'wf-btn-emerald'
              }`}
            >
              {busyKey === 'theme'
                ? '处理中…'
                : themeEquipped
                  ? '使用中'
                  : themeClaimed
                    ? '换上'
                    : '领取并换上'}
            </button>
          </div>

          {/* Row 2: Milestone Frame + Title + Badge */}
          <div className="flex items-center justify-between gap-2.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <FramedTrainerAvatar
                sprite={trainerSprite}
                alt={profile.nickname}
                frameId={CHRISTMAS_FRAME_ID}
                size="sm"
              />
              <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                圣诞花环 · 雪夜送礼人 · 圣诞雪星
              </span>
            </div>
            {milestoneClaimed ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#15803d]/15 px-2.5 py-1 text-[10.5px] font-black text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300">
                <Check className="h-3 w-3" strokeWidth={3} />
                已领取
              </span>
            ) : (
              <button
                type="button"
                disabled={Boolean(busyKey) || !milestoneEligible}
                onClick={() => void handleClaimMilestone()}
                className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[11px] ${
                  milestoneEligible ? 'wf-btn-gold' : 'wf-btn-slate opacity-60'
                }`}
              >
                {busyKey === 'milestone' ? '领取中…' : milestoneEligible ? '领取纪念' : '未达成'}
              </button>
            )}
          </div>
          {!milestoneEligible && !milestoneClaimed && (
            <p className="pt-2 text-[10.5px] font-bold leading-snug text-[var(--wf-ink-muted)]">
              解锁条件：捕 1 只圣诞独特，或单局推进满 {CHRISTMAS_EVENT_MILESTONE_STAGES} 关。
            </p>
          )}
        </section>
      </div>
    </WfModal>
  );
}
