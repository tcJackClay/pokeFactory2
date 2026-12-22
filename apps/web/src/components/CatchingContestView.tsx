import { useEffect, useState } from 'react';
import { getSpeciesZh, getTypeZh } from '@rogue/assets/client';
import { getMaxPartySize } from '@rogue/core';
import { contestBasis, validContest, type CatchingContestData, type ContestScore,
  type EnterNodeResponse, type RunBag, type RunState } from '@rogue/shared';
import { Award, Compass, Sparkles } from 'lucide-react';
import { BattleArena, type BattleFinishPayload } from './BattleArena';
import { PokemonSprite } from './PokemonSprite';
import { PrepTriggerButton } from './PrepTriggerButton';
import { RunCharmsCursesTrigger } from './RunCharmsCursesTrigger';
import { ShinyIcon } from './ShinyIcon';
import {
  TACTICAL_INFO_BODY_CLASS,
  TacticalActionConsole,
  TacticalInfoCard,
  TacticalSceneShell,
  TacticalStageFrame,
} from './TacticalSceneShell';
import { TypeBadge } from './TypeBadge';
import { NoticeBar } from './WfUi';
import { resolveBattleBiome } from './battleStageThemes';
import { getCachedAiConfig } from '../utils/aiConfigClient';
import { battleAudio } from '../utils/battleAudio';
import { progressUi } from '../data/uiStrings';
import { useBattleEntry } from './BattleEntry';
import type { SaveRoomStep } from '../utils/runRecovery';

const HINT_TIER_META: Record<'S' | 'A' | 'B' | 'C', { label: string; cls: string }> = {
  S: { label: 'S 夺冠热门', cls: 'bg-[#ff9421]/18 text-[#c2410c] dark:text-[#fbbf24]' },
  A: { label: 'A 潜力黑马', cls: 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)]' },
  B: { label: 'B 中规中矩', cls: 'bg-sky-500/15 text-[#0369a1] dark:text-sky-300' },
  C: { label: 'C 爆冷挑战', cls: 'bg-slate-500/15 text-[var(--wf-ink-muted)]' },
};

interface CatchingContestViewProps {
  saveRoomStep: SaveRoomStep;
  nodeId: string;
  run: RunState;
  contestData: CatchingContestData;
  initialSettled?: EnterNodeResponse['catchingContestSettled'];
  caughtSpeciesIds?: string[];
  busyNodeAction?: boolean;
  onRunUpdated?: (run: RunState) => void;
  onOpenPrep?: () => void;
  prepBadgeCount?: number;
  onReviewProgress: () => void;
  onReturnToMap: () => void;
  checkpointVersion?: 1;
  claimRejected?: boolean;
  onFinishContest: (payload: {
    outcome: 'CAUGHT' | 'WIN' | 'FLED' | 'EVENT_DONE' | 'LOSE';
    party: RunState['party'];
    bag: RunBag;
    moneyDelta: number;
    caughtMon?: RunState['party'][number] | null;
    contestCapturedMon?: RunState['party'][number] | null;
    wildSpeciesId?: string;
    faintedInBattle?: number;
    faintedPlayerUids?: string[];
    gimmickCharges?: import('@rogue/shared').GimmickChargeMap;
    contestWonPrize?: boolean;
    contestAction?: 'claim' | 'continue' | 'legacy';
    contestRunId?: string;
  }) => Promise<boolean>;
}

export function CatchingContestView({
  saveRoomStep,
  nodeId,
  run,
  contestData,
  initialSettled,
  caughtSpeciesIds,
  busyNodeAction = false,
  onRunUpdated,
  onOpenPrep,
  prepBadgeCount = 0,
  onReviewProgress,
  onReturnToMap,
  checkpointVersion,
  claimRejected,
  onFinishContest,
}: CatchingContestViewProps) {
  const [selectedCandidate, setSelectedCandidate] = useState<
    CatchingContestData['candidates'][number] | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const battleEntry = useBattleEntry(run, nodeId, submitting || busyNodeAction || !!selectedCandidate);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [scoreSummary, setScoreSummary] = useState<ContestScore | undefined>(initialSettled);

  useEffect(() => {
    if (!confirmLeave) return;
    const t = window.setTimeout(() => setConfirmLeave(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmLeave]);

  if (selectedCandidate && !scoreSummary) {
    // Contest-limited bag: strictly 3 Ultra Balls (Contest Balls) + current heals
    const contestBag: RunBag = {
      ...structuredClone(run.bag),
      balls: {
        'poke-ball': 0,
        'great-ball': 0,
        'ultra-ball': contestData.contestBalls,
        'master-ball': 0,
        'quick-ball': 0,
        'dusk-ball': 0,
        'timer-ball': 0,
      },
    };

    const handleContestBattleEnd = async (result: BattleFinishPayload) => {
      // Preserve player's real Poké Balls while keeping post-battle heals & heldItems restoration!
      const mergedBag: RunBag = {
        ...result.bag,
        balls: structuredClone(run.bag.balls),
      };

      if (result.outcome === 'LOSE') {
        return onFinishContest({
          outcome: 'LOSE',
          party: result.syncedParty,
          bag: mergedBag,
          moneyDelta: 0,
          wildSpeciesId: selectedCandidate.mon.speciesId,
          faintedInBattle: result.faintedInBattle,
          faintedPlayerUids: result.faintedPlayerUids,
          gimmickCharges: result.gimmickCharges,
          contestWonPrize: false,
        });
      }

      const normalizedOutcome: 'CAUGHT' | 'WIN' | 'FLED' =
        result.outcome === 'CAUGHT' && result.caughtMon
          ? 'CAUGHT'
          : result.outcome === 'WIN'
            ? 'WIN'
            : 'FLED';

      setSubmitting(true);
      setSubmitError(null);
      try {
        if (!result.contestBattle) throw new Error(progressUi.contestMissing);
        const data = await saveRoomStep<{ run: RunState; settledResult: ContestScore }>(
          'catching-contest-submit', {
            nodeId, candidateId: selectedCandidate.id, outcome: normalizedOutcome,
            caughtMon: normalizedOutcome === 'CAUGHT' ? result.caughtMon : null,
            battle: result.contestBattle,
            expected: contestBasis(run),
          }, value => {
            const locked = value.run.catchingContestByNode?.[nodeId];
            const score = value.settledResult;
            return !!locked && !!score && value.run.activeNodeId === nodeId &&
              validContest(locked.data, score, value.run, nodeId) && !score.awardApplied &&
              (checkpointVersion !== 1 || score.pendingBattle?.candidateId === selectedCandidate.id) &&
              score.outcome === normalizedOutcome && score.speciesId === selectedCandidate.mon.speciesId &&
              JSON.stringify(score) === JSON.stringify(locked.settledResult);
          });
        onRunUpdated?.(data.run);
        if (data.settledResult.wonPrize) battleAudio.playCaptureSuccess();
        setScoreSummary(data.settledResult);
      } catch (err) {
        const msg = err instanceof Error && err.message ? err.message : '网络波动，评委计分同步失败';
        setSubmitError(msg);
        throw new Error(msg);
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <BattleArena
        titleBadge={`捕捉大赛 · 限 ${contestData.contestBalls} 球`}
        roomType="CATCHING_CONTEST"
        initialParty={run.party}
        enemyTeam={[selectedCandidate.mon]}
        initialBag={contestBag}
        config={{
          kind: 'WILD',
          enemyName: `大赛目标 · ${getSpeciesZh(selectedCandidate.mon.speciesId, selectedCandidate.mon.name)}`,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          stage: run.stage,
          difficulty: run.difficulty,
          speciesCatchCounts: run.speciesCatchCounts,
          caughtSpeciesIds,
          overLevel: Boolean(run.configLab?.overLevel),
          evGain: run.configLab?.evGain ?? true,
          doubles: false,
          releaseFainted: Boolean(run.configLab?.releaseOnFaint),
          maxPartySize: getMaxPartySize(run.activeCurses),
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          enabledGimmicks: run.enabledGimmicks,
          gimmickCharges: run.gimmickCharges,
          wildCaptureBonusMult: run.wildCaptureBonusMult,
          cardExpMult: run.cardExpMult,
          aiConfig: getCachedAiConfig(),
          aiProfileId: run.profileId,
          battleSeed: `${run.seed}-contest-${selectedCandidate.mon.speciesId}`,
          expAll: run.configLab?.expAll ?? true,
          patchMode: Boolean(run.patchMode),
        }}
        onFinish={handleContestBattleEnd}
        onReviewProgress={onReviewProgress}
      />
    );
  }

  const biome = resolveBattleBiome('CATCHING_CONTEST', 'WILD', contestData.themeType, run.stage, run.seed);

  if (scoreSummary) {
    const { pendingBattle: pending, awardApplied } = scoreSummary;
    const choice = pending?.choice;
    const target = choice?.kind === 'replace' ? run.party.find(mon => mon.uid === choice.uid) : undefined;
    const destination = target ? progressUi.contestReplace(getSpeciesZh(target.speciesId, target.name))
      : choice?.kind === 'join' ? progressUi.contestJoin
      : choice?.kind === 'safari' ? progressUi.contestSafari
      : choice?.kind === 'restricted' ? progressUi.contestRestricted : '';
    // Both freshly judged and restored scores use the same server-owned record.
    const collect = () => onFinishContest({
      outcome: scoreSummary.outcome, party: run.party, bag: run.bag, moneyDelta: 0,
      caughtMon: scoreSummary.caughtMon ?? null, contestCapturedMon: scoreSummary.caughtMon ?? null,
      wildSpeciesId: scoreSummary.speciesId, contestWonPrize: scoreSummary.wonPrize,
      contestRunId: run.id, contestAction: awardApplied ? 'continue' : pending ? 'claim' : 'legacy',
    });
    return (
      <TacticalSceneShell
        stage={
          <TacticalStageFrame
            bgImage={biome.bgImage}
            bgAlt={biome.labelZh}
            biomeId={biome.id}
            bgFilter={biome.bgFilter}
            atmosphereGradient={biome.atmosphereGradient}
            horizonGlow={biome.horizonGlow}
          >
            <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 pt-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-emerald-400/45 bg-slate-950/75 px-2 text-[10.5px] font-black text-emerald-200 shadow">
                  <Compass className="h-3 w-3" />
                  捕捉大赛
                </span>
                <span className="wf-keep-white inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-white/15 bg-slate-950/75 px-1.5 text-[10.5px] font-bold text-slate-100 shadow">
                  <TypeBadge type={contestData.themeType} size="xs" iconOnly />
                  <span>{getTypeZh(contestData.themeType)}系</span>
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <RunCharmsCursesTrigger
                  activeCharms={run.activeCharms}
                  activeCurses={run.activeCurses}
                  variant="overlay"
                />
                {onOpenPrep && (
                  <PrepTriggerButton
                    variant="overlay"
                    badgeCount={prepBadgeCount}
                    onClick={onOpenPrep}
                  />
                )}
              </div>
            </div>

            <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-1 pb-2 text-center">
              <Award
                className={`h-14 w-14 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] ${
                  scoreSummary.wonPrize ? 'text-[#fbbf24]' : 'text-slate-300'
                }`}
              />
              <span className="rounded-full border border-white/25 bg-slate-950/85 px-3 py-0.5 text-xs font-black text-white shadow">
                {scoreSummary.wonPrize ? '大赛冠军！' : '未达夺冠线'} · {scoreSummary.outcome === 'CAUGHT' ? scoreSummary.monName : '未收服'}
              </span>
            </div>
          </TacticalStageFrame>
        }
        infoPanel={
          <TacticalInfoCard
            header={
              <div className="flex items-center justify-between border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-3 py-1.5 text-[11px] font-bold">
                <span className="text-[var(--ui-text)]">评委终审</span>
              </div>
            }
          >
            <div className={`${TACTICAL_INFO_BODY_CLASS} flex items-center px-3 text-xs font-black text-[color:var(--skin-accent-strong)]`}>
              {awardApplied ? progressUi.prizeComplete : scoreSummary.wonPrize
                ? `${scoreSummary.prizeItemNameZh ?? '精选携带物'} ×1 · +₽${scoreSummary.rewardMoney.toLocaleString()}`
                : scoreSummary.rewardMoney > 0
                  ? `参与纪念奖 +₽${scoreSummary.rewardMoney.toLocaleString()}`
                  : '本次未获名次奖励'}
            </div>
          </TacticalInfoCard>
        }
        console={
          <TacticalActionConsole>
            <div className="flex h-full flex-col justify-between gap-2.5">
              <div className="wf-panel grid grid-cols-2 divide-x divide-[var(--wf-border-card)] py-3 text-center">
                <div>
                  <div className="text-[11px] font-bold text-[var(--wf-ink-muted)]">参赛得分</div>
                  <div className="font-pixel-num mt-0.5 text-xl font-black text-[#c2410c] dark:text-[#fbbf24]">
                    {scoreSummary.totalScore}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[var(--wf-ink-muted)]">夺冠线</div>
                  <div className="font-pixel-num mt-0.5 text-xl font-black text-[color:var(--skin-accent-strong)]">
                    {contestData.targetScore}
                  </div>
                </div>
              </div>

              {!awardApplied && (
                <p role="status" className="text-center text-xs font-bold leading-snug text-[var(--wf-ink-muted)]">
                  {pending ? progressUi.prizePending : progressUi.prizeLegacy}
                  {destination && <span className="block">{destination}</span>}
                </p>
              )}
              {!claimRejected && <div className="flex gap-2">
                <button type="button" disabled={busyNodeAction || submitting} onClick={onReturnToMap}
                  className="wf-btn wf-btn-slate h-11 flex-1 text-sm">
                  {progressUi.returnToMap}
                </button>
                <button type="button" disabled={busyNodeAction || submitting} onClick={collect}
                  className="wf-btn wf-btn-emerald h-11 flex-[1.5] text-sm disabled:opacity-50">
                  {busyNodeAction ? '结算中…' : awardApplied ? progressUi.continueRun : '领取奖励 →'}
                </button>
              </div>}
            </div>
          </TacticalActionConsole>
        }
      />
    );
  }

  return (
    <TacticalSceneShell
      stage={
        <TacticalStageFrame
          bgImage={biome.bgImage}
          bgAlt={biome.labelZh}
          biomeId={biome.id}
          bgFilter={biome.bgFilter}
          atmosphereGradient={biome.atmosphereGradient}
          horizonGlow={biome.horizonGlow}
        >
          <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 pt-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-emerald-400/45 bg-slate-950/75 px-2 text-[10.5px] font-black text-emerald-200 shadow">
                <Compass className="h-3 w-3" />
                捕捉大赛
              </span>
              <span className="wf-keep-white inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-white/15 bg-slate-950/75 px-1.5 text-[10.5px] font-bold text-slate-100 shadow">
                <TypeBadge type={contestData.themeType} size="xs" iconOnly />
                <span>{getTypeZh(contestData.themeType)}系</span>
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <RunCharmsCursesTrigger
                activeCharms={run.activeCharms}
                activeCurses={run.activeCurses}
                variant="overlay"
              />
              {onOpenPrep && (
                <PrepTriggerButton
                  variant="overlay"
                  badgeCount={prepBadgeCount}
                  onClick={onOpenPrep}
                />
              )}
            </div>
          </div>

          <div className="relative z-10 flex flex-1 items-end justify-around gap-1 px-2 pb-2">
            {contestData.candidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                disabled={busyNodeAction || submitting}
                onClick={() => battleEntry.request(() => setSelectedCandidate(cand))}
                className="flex flex-col items-center transition hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                <PokemonSprite
                  speciesId={cand.mon.speciesId}
                  dexNum={cand.mon.dexNum}
                  shiny={cand.mon.shiny}
                  variant="sky-gen9"
                  className="animate-sprite-idle h-16 w-16 object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.65)]"
                />
                {cand.hintTier && (
                  <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full border border-white/25 bg-slate-950/80 px-2 py-0.5 text-[10px] font-black text-white">
                    {cand.mon.shiny && <ShinyIcon className="h-2.5 w-2.5 shrink-0" pulse />}
                    {cand.hintTier}
                  </span>
                )}
              </button>
            ))}
          </div>
        </TacticalStageFrame>
      }
      infoPanel={
        <TacticalInfoCard
          header={
            <div className="flex items-center justify-between gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-3 py-1.5 text-[11px] font-bold">
              <span className="font-pixel-num text-[var(--ui-text)]">
                限 {contestData.contestBalls} 球 · 夺冠线 {contestData.targetScore} 分
              </span>
              {contestData.scoringStatZh && (
                <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                  {contestData.scoringStatZh}权重
                </span>
              )}
            </div>
          }
        >
          <div className={`${TACTICAL_INFO_BODY_CLASS} flex items-center px-3 py-1.5 text-[11px] font-medium leading-relaxed`}>
            {submitError ? (
              <NoticeBar tone="error" variant="inline" onDismiss={() => setSubmitError(null)}>
                {submitError}
              </NoticeBar>
            ) : (
              <div className="flex w-full items-center justify-between gap-2 text-[var(--ui-text-secondary)]">
                <span className="font-black text-[var(--wf-ink)]">
                  单战定胜负 · 捕满即结
                </span>
                <span className="font-pixel-num text-[10.5px] font-bold">
                  候选 {contestData.candidates.length} 只
                </span>
              </div>
            )}
          </div>
        </TacticalInfoCard>
      }
      console={
        <TacticalActionConsole>
          <div className="flex flex-col gap-2">
            <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
              {contestData.candidates.map((cand) => {
                const tierMeta = cand.hintTier ? HINT_TIER_META[cand.hintTier] : undefined;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    disabled={busyNodeAction || submitting}
                    onClick={() => battleEntry.request(() => setSelectedCandidate(cand))}
                    className="flex w-full items-center justify-between gap-2.5 py-2 text-left transition active:opacity-85 disabled:opacity-50"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <PokemonSprite
                        speciesId={cand.mon.speciesId}
                        dexNum={cand.mon.dexNum}
                        shiny={cand.mon.shiny}
                        variant="sky-gen9"
                        className="h-11 w-11 shrink-0 object-contain"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex min-w-0 items-center gap-1 truncate text-xs font-black text-[var(--wf-ink)]">
                            {cand.mon.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                            <span className="truncate">{getSpeciesZh(cand.mon.speciesId, cand.mon.name)}</span>
                          </span>
                          <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)]">
                            Lv.{cand.mon.level}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          {cand.types.map((t) => (
                            <TypeBadge key={t} type={t} size="xs" iconOnly />
                          ))}
                          {tierMeta && (
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${tierMeta.cls}`}>
                              {tierMeta.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="wf-btn wf-btn-emerald h-9 shrink-0 gap-1 !rounded-lg px-3 text-xs">
                      <Sparkles className="h-3.5 w-3.5" />
                      挑战
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={busyNodeAction || submitting}
              onClick={() => {
                if (!confirmLeave) {
                  setConfirmLeave(true);
                  return;
                }
                setConfirmLeave(false);
                onFinishContest({
                  outcome: 'EVENT_DONE',
                  party: run.party,
                  bag: run.bag,
                  moneyDelta: 0,
                });
              }}
              className={`wf-btn h-10 w-full text-xs disabled:opacity-50 ${
                confirmLeave ? 'wf-btn-danger' : 'wf-btn-slate'
              }`}
            >
              {confirmLeave ? '确认放弃本届大赛并离开' : '离开'}
            </button>
          </div>
        </TacticalActionConsole>
      }
    />
  );
}
