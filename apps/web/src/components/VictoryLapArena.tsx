import { Suspense, useEffect, useState } from 'react';
import { lazyAdventure as lazy } from './AdventureRecovery';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import {
  getCampaignById,
  getCardFrameById,
  getCharacterCardById,
  getMaxPartySize,
  getTitleById,
  RARITY_STYLE_MAP,
} from '@rogue/core';
import type { PlayerProfile, RunState, VictoryLapDifficulty } from '@rogue/shared';
import { Crown, Flame, Shield, ShieldAlert, Sparkles } from 'lucide-react';
import type { BattleFinishPayload } from './BattleArena';
import { progressUi } from '../data/uiStrings';
import { FramedTrainerAvatar } from './FramedTrainerAvatar';
import { PokemonSprite } from './PokemonSprite';
import { RunCharmsCursesTrigger } from './RunCharmsCursesTrigger';
import { ShinyIcon } from './ShinyIcon';
import { NoticeBar } from './WfUi';
import { useBattleEntry } from './BattleEntry';
import { battleEntryUi } from '../data/uiStrings';
import type { SaveRoomStep } from '../utils/runRecovery';
import { preloadPokemonSprites } from '../utils/spriteCache';

const BattleArena = lazy(() => import('./BattleArena').then((m) => ({ default: m.BattleArena })));

const DIFF_LABEL_ZH: Record<VictoryLapDifficulty, string> = {
  EASY: '简单',
  AVERAGE: '普通',
  BRUTAL: '残酷',
};

interface VictoryLapArenaProps {
  profile: PlayerProfile;
  saveRoomStep: SaveRoomStep;
  onReviewProgress: () => void;
  run: RunState;
  onRunAndProfileUpdated: (run: RunState, profile?: PlayerProfile) => void;
}

/**
 * Authentic GBA Victory Lap back-to-back gauntlet with 100% real cleared player opponents:
 * - Zero between-battle team editing, zero reststop/staging buttons
 * - Brief 2.5s VS Matchup Card (tap anywhere to start immediately) showing real player card + 6 open sprites
 * - Seamless transition directly into the next battle until defeat or in-battle forfeit
 */
export function VictoryLapArena({
  profile,
  run,
  saveRoomStep,
  onReviewProgress,
  onRunAndProfileUpdated,
}: VictoryLapArenaProps) {
  const vl = run.victoryLap;
  const opponent = vl?.currentOpponent ?? null;
  const [phase, setPhase] = useState<'VS_CARD' | 'BATTLE'>('VS_CARD');
  const [reporting, setReporting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [countdownMs, setCountdownMs] = useState(2500);
  const [charmsOpen, setCharmsOpen] = useState(false);

  const matchKey = opponent ? `${opponent.matchNumber}-${opponent.championId}` : 'none';
  const { request, needsConfirmation } = useBattleEntry(run, matchKey, reporting || phase !== 'VS_CARD', 'lap');

  useEffect(() => {
    if (!opponent) return;
    setPhase('VS_CARD');
    setReportError(null);
    setCountdownMs(2500);
    // Warm battle chunk & both teams during the 2.5s VS matchup card so battle starts with zero pop-in
    // This warm-up is optional. The lazy render handles a failed battle chunk.
    void import('./BattleArena').catch(() => {});
    preloadPokemonSprites([
      ...run.party.map((m) => ({
        speciesId: m.speciesId,
        dexNum: m.dexNum,
        shiny: m.shiny,
        variant: 'sky-gen9-back' as const,
      })),
      ...opponent.enemyTeam.map((m) => ({
        speciesId: m.speciesId,
        dexNum: m.dexNum,
        shiny: m.shiny,
        variant: 'sky-gen9' as const,
      })),
    ]);
  }, [matchKey]);

  useEffect(() => {
    if (phase !== 'VS_CARD' || !opponent || reporting || needsConfirmation || charmsOpen) return;
    let lastTick = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = Math.max(0, now - lastTick);
      lastTick = now;
      setCountdownMs((prev) => {
        const remaining = Math.max(0, prev - delta);
        if (remaining <= 0) {
          window.clearInterval(timer);
          setPhase('BATTLE');
        }
        return remaining;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [phase, opponent, reporting, matchKey, needsConfirmation, charmsOpen]);

  if (!vl || !opponent) return null;

  const handleBattleFinish = async (payload: BattleFinishPayload) => {
    if (reporting) return;
    setReporting(true);
    setReportError(null);
    try {
      const outcome: 'WIN' | 'LOSE' | 'FLED' =
        payload.outcome === 'WIN' ? 'WIN' : payload.outcome === 'FLED' ? 'FLED' : 'LOSE';
      const data = await saveRoomStep('victory-lap/report', {
        outcome,
        party: payload.syncedParty,
        bag: payload.bag,
      }, value => !!value.profile && (outcome === 'WIN'
        ? value.run.status === 'ACTIVE' && value.run.victoryLap?.active === true &&
          value.run.victoryLap.currentOpponent?.matchNumber === opponent.matchNumber + 1
        : value.run.status === 'VICTORY' && !!value.run.victoryLap?.settlement));
      setReportError(null);
      onRunAndProfileUpdated(data.run, data.profile);
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '网络波动，同步战果失败，请重试';
      setReportError(msg);
      return false;
    } finally {
      setReporting(false);
    }
  };

  if (phase === 'VS_CARD') {
    const progressPct = Math.max(0, Math.min(100, ((2500 - countdownMs) / 2500) * 100));
    const livingCount = run.party.filter((m) => m.currentHp > 0).length;
    const isNoHealCurse = run.activeCurses?.includes('curse_no_battle_heal');
    const isEnduranceMode = vl.streak >= 15;
    const oppTitle = getTitleById(opponent.equippedTitleId);
    const oppFrame = getCardFrameById(opponent.equippedFrameId);
    const oppCard = getCharacterCardById(opponent.equippedCardId);

    return (
      <div className="flex h-full flex-col justify-between gap-3 p-3 text-[var(--wf-ink)] select-none">
        {/* Top Victory Lap Progress Header (kept outside interactive skip zone for valid a11y) */}
        <div className="wf-panel flex items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="wf-keep-white inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ea580c] px-2.5 py-0.5 text-[11px] font-black text-white">
              <Crown className="h-3 w-3" />
              冠军连战 · 第 {opponent.matchNumber} 战
            </span>
            <span className="rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
              {DIFF_LABEL_ZH[vl.difficulty]}榜
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <RunCharmsCursesTrigger
              activeCharms={run.activeCharms}
              activeCurses={run.activeCurses}
              variant="bar"
              onOpenChange={setCharmsOpen}
            />
            <div className="font-pixel-num flex items-center gap-1 text-xs font-black text-[#b45309] dark:text-[#fbbf24]">
              <Flame className="h-3.5 w-3.5" />
              <span>{vl.streak} 连胜</span>
            </div>
          </div>
        </div>

        {/* Milestone / Cycle Sweep Notices */}
        {(vl.milestoneNotice || vl.cycleResetNotice) && (
          <div className="space-y-1.5">
            {vl.milestoneNotice && (
              <NoticeBar tone="warning" variant="inline">
                {vl.milestoneNotice}
              </NoticeBar>
            )}
            {vl.cycleResetNotice && (
              <NoticeBar tone="success" variant="inline">
                {vl.cycleResetNotice}
              </NoticeBar>
            )}
          </div>
        )}

        {/* Clickable VS Card + Countdown Skip Area */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => request(() => setPhase('BATTLE'))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (!e.repeat) request(() => setPhase('BATTLE'));
            }
          }}
          className="flex flex-1 cursor-pointer flex-col justify-between gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/50"
        >
        {/* Center Real-Player Opponent VS Card (1.A: Open 6 Sprites, Hidden Moves & Held Items) */}
        <div
          className={`wf-panel relative flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden p-4 text-center ${
            opponent.isMilestoneBoss
              ? '!border-[#f59e0b] ring-2 ring-[#f59e0b]/35'
              : opponent.isSelfMirror
                ? '!border-[#8b5cf6] ring-2 ring-[#8b5cf6]/30'
                : `${oppFrame.borderClass} ${oppFrame.surfaceTintClass}`
          }`}
        >
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {opponent.isMilestoneBoss && (
              <span className="wf-keep-white inline-flex items-center gap-1 rounded-full bg-[#f59e0b] px-2.5 py-0.5 text-[10.5px] font-black text-white">
                <Crown className="h-3 w-3" />
                里程碑王者点名
              </span>
            )}
            {opponent.isSelfMirror && (
              <span className="wf-keep-white inline-flex items-center gap-1 rounded-full bg-[#7c3aed] px-2.5 py-0.5 text-[10.5px] font-black text-white">
                <Sparkles className="h-3 w-3" />
                时空镜像 · 曾经的自己
              </span>
            )}
            {opponent.isCrossDifficulty && (
              <span className="rounded-full bg-[#e11d48]/15 px-2.5 py-0.5 text-[10.5px] font-black text-[#be123c] dark:text-[#fda4af]">
                跨阶强敌 · {DIFF_LABEL_ZH[opponent.sourceDifficulty]}
              </span>
            )}
            {!opponent.isSelfMirror && !opponent.isCrossDifficulty && (
              <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-2.5 py-0.5 text-[10.5px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                全服真实冠军 · {getCampaignById(opponent.campaignId).nameZh}
              </span>
            )}
          </div>

          <FramedTrainerAvatar
            sprite={opponent.trainerSprite}
            alt={opponent.nickname}
            frameId={opponent.equippedFrameId}
            size="lg"
          />

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-center gap-1.5">
              {typeof opponent.trainerRank === 'number' && (
                <span className="wf-keep-white font-pixel-num inline-flex items-center rounded-md bg-[linear-gradient(180deg,var(--skin-btn-from)_0%,var(--skin-btn-to)_100%)] px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                  RANK {opponent.trainerRank}
                </span>
              )}
              {oppTitle && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-black ${
                    RARITY_STYLE_MAP[oppTitle.rarity].pillClass
                  }`}
                >
                  <Crown className="h-3 w-3" />
                  {oppTitle.nameZh}
                </span>
              )}
              <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
                <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                {oppCard.nameZh}
              </span>
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <h2 className="text-xl font-black tracking-tight text-[var(--wf-ink)]">
                {opponent.nickname}
              </h2>
            </div>
            <p className="font-pixel-num mt-0.5 text-[11px] font-bold text-[var(--wf-ink-muted)]">
              最高 {opponent.bestStreak} 连胜 · {opponent.score.toLocaleString()} 分
            </p>
          </div>

          {/* 1.A: 6 Open Pokémon Sprites (Moves & Held Items intentionally hidden) */}
          <div className="w-full border-t border-[var(--wf-border-card)] pt-3">
            <div className="mb-1.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
              对手阵容
            </div>
            <div className="grid grid-cols-6 gap-1">
              {opponent.partySpeciesIds.slice(0, 6).map((spId, idx) => {
                const isShiny = Boolean(opponent.partyShinyFlags?.[idx]);
                return (
                  <div
                    key={`${spId}-${idx}`}
                    className="relative flex h-12 items-center justify-center"
                  >
                    <PokemonSprite
                      speciesId={spId}
                      dexNum={getDexSpeciesById(spId)?.num || undefined}
                      shiny={isShiny}
                      variant="sky-gen9"
                      priority="eager"
                      className="h-11 w-11 object-contain"
                    />
                    {isShiny && (
                      <ShinyIcon className="absolute right-0.5 top-0.5 h-3 w-3" pulse />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Rules / Team Status Strip */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
            <span>
              我方存活 <strong className="font-pixel-num text-[color:var(--skin-accent-strong)]">{livingCount}/{run.party.length}</strong>
            </span>
            {(run.enabledGimmicks?.length ?? 0) > 0 && (
              <span className="rounded-full bg-[color:var(--skin-accent)]/12 px-2 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                每场机制充能重置
              </span>
            )}
            {isNoHealCurse && (
              <span className="inline-flex items-center gap-0.5 text-[#be123c] dark:text-[#fda4af]">
                <ShieldAlert className="h-3 w-3" />
                战中禁药生效
              </span>
            )}
            {isEnduranceMode && (
              <span className="text-[#b45309] dark:text-[#fbbf24]">耐力期 · 战后不回血</span>
            )}
          </div>
        </div>

        {/* Auto-advance Countdown Bar (Zero extra staging buttons; tap card to skip) */}
        <div className="wf-panel overflow-hidden px-3.5 py-2.5 text-center">
          <div className="text-xs font-black text-[var(--wf-ink)]">
            {reporting ? '同步战果中…' : needsConfirmation ? battleEntryUi.lapPrompt : charmsOpen ? '已暂停倒计时' : '即将开战 · 轻点跳过'}
          </div>
          {!needsConfirmation && <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[color:var(--skin-accent)] to-[#f59e0b] transition-[width] duration-75"
              style={{ width: `${reporting ? 100 : progressPct}%` }}
            />
          </div>}
        </div>
        </div>
      </div>
    );
  }

  const canDoubles =
    run.battleFormat === 'DOUBLES' &&
    opponent.enemyTeam.length >= 2 &&
    run.party.filter((m) => m.currentHp > 0).length >= 2;
  const enemyGimmicksActive =
    vl.streak >= 5 || (opponent.enabledGimmicks?.length ?? 0) > 0 || Boolean(run.enemyGimmicksEnabled);
  const resolvedEnemyGimmicks = enemyGimmicksActive
    ? opponent.enabledGimmicks && opponent.enabledGimmicks.length > 0
      ? opponent.enabledGimmicks
      : (['mega', 'zmove', 'dynamax', 'tera'] as const).slice()
    : undefined;

  return (
    <div className="relative h-full w-full">
      <Suspense
        fallback={
          <div className="flex h-full min-h-[260px] items-center justify-center p-6 text-xs font-bold text-[var(--wf-ink-muted)]">
            正在准备冠军连战舞台…
          </div>
        }
      >
        <BattleArena
          key={`vl-battle-${opponent.matchNumber}-${opponent.championId}`}
          roomType="BOSS"
          allowSurrender
          initialParty={run.party}
          enemyTeam={opponent.enemyTeam}
          initialBag={run.bag}
          config={{
            kind: 'BOSS',
            enemyName: opponent.isSelfMirror
              ? `镜像 · ${opponent.nickname}`
              : opponent.nickname,
            levelCap: 100,
            softLevelCap: 100,
            stage: 12,
            difficulty: run.difficulty,
            speciesCatchCounts: run.speciesCatchCounts,
            caughtSpeciesIds: profile.safariSpeciesIds,
            overLevel: false,
            evGain: false,
            doubles: canDoubles,
            releaseFainted: false,
            maxPartySize: getMaxPartySize(run.activeCurses),
            trainerSprite: opponent.trainerSprite,
            activeCharms: run.activeCharms,
            activeCurses: run.activeCurses,
            enabledGimmicks: run.enabledGimmicks,
            enemyEnabledGimmicks: resolvedEnemyGimmicks,
            enemyGimmicksEnabled: enemyGimmicksActive,
            isKeyBattle: true,
            battleRole: 'OTHER',
            battleSeed: `${run.seed}-vl-${opponent.matchNumber}-${opponent.championId}`,
            expAll: true,
            patchMode: Boolean(run.patchMode),
          }}
          onFinish={handleBattleFinish}
        />
      </Suspense>

      {(reporting || reportError) && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]">
          <div className="wf-panel flex w-full max-w-xs flex-col items-center gap-3 p-4 text-center">
            <div className="text-sm font-black text-[var(--wf-ink)]">
              {reporting ? '正在同步战果…' : '战果同步失败'}
            </div>
            {reportError && (
              <p role="alert" className="text-xs font-bold text-rose-500">{reportError}</p>
            )}
            {!reporting && reportError && (
              <button
                type="button"
                onClick={onReviewProgress}
                className="wf-btn wf-btn-emerald min-h-11 w-full text-xs"
              >
                {progressUi.reload}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
