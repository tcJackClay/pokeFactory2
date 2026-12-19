import { useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { getMaxPartySize } from '@rogue/core';
import type { CatchingContestData, EnterNodeResponse, RunBag, RunState } from '@rogue/shared';
import { Award, Compass, Sparkles } from 'lucide-react';
import { BattleArena, type BattleFinishPayload } from './BattleArena';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { TypeBadge } from './TypeBadge';
import { battleAudio } from '../utils/battleAudio';
import { apiFetch } from '../utils/basePath';

const HINT_TIER_META: Record<'S' | 'A' | 'B' | 'C', { label: string; cls: string }> = {
  S: { label: 'S 夺冠热门', cls: 'bg-[#ff9421]/18 text-[#e0760c]' },
  A: { label: 'A 潜力黑马', cls: 'bg-[#1fc3b3]/15 text-[#128a7e]' },
  B: { label: 'B 中规中矩', cls: 'bg-sky-500/15 text-[#0284c7]' },
  C: { label: 'C 爆冷挑战', cls: 'bg-slate-500/15 text-[var(--wf-ink-muted)]' },
};

interface CatchingContestViewProps {
  profileId: string;
  nodeId: string;
  run: RunState;
  contestData: CatchingContestData;
  initialSettled?: EnterNodeResponse['catchingContestSettled'];
  caughtSpeciesIds?: string[];
  busyNodeAction?: boolean;
  onRunUpdated?: (run: RunState) => void;
  onOpenPrep?: () => void;
  onFinishContest: (payload: {
    outcome: 'CAUGHT' | 'WIN' | 'FLED' | 'EVENT_DONE' | 'LOSE';
    party: RunState['party'];
    bag: RunBag;
    moneyDelta: number;
    caughtMon?: RunState['party'][number] | null;
    contestCapturedMon?: RunState['party'][number] | null;
    wildSpeciesId?: string;
    faintedInBattle?: number;
    gimmickEnergyRemaining?: number;
    contestWonPrize?: boolean;
  }) => void;
}

export function CatchingContestView({
  profileId,
  nodeId,
  run,
  contestData,
  initialSettled,
  caughtSpeciesIds,
  busyNodeAction = false,
  onRunUpdated,
  onOpenPrep,
  onFinishContest,
}: CatchingContestViewProps) {
  const [selectedCandidate, setSelectedCandidate] = useState<
    CatchingContestData['candidates'][number] | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [scoreSummary, setScoreSummary] = useState<{
    monName: string;
    score: number;
    wonPrize: boolean;
    rewardMoney: number;
    prizeItemNameZh?: string;
    payload: {
      outcome: 'CAUGHT' | 'WIN' | 'FLED' | 'EVENT_DONE';
      party: RunState['party'];
      bag: RunBag;
      moneyDelta: number;
      caughtMon?: RunState['party'][number] | null;
      contestCapturedMon?: RunState['party'][number] | null;
      wildSpeciesId?: string;
      faintedInBattle?: number;
      gimmickEnergyRemaining?: number;
      contestWonPrize?: boolean;
    };
  } | null>(() => {
    if (!initialSettled) return null;
    return {
      monName: initialSettled.outcome === 'CAUGHT' ? initialSettled.monName : '未成功收服',
      score: initialSettled.totalScore,
      wonPrize: initialSettled.wonPrize,
      rewardMoney: initialSettled.rewardMoney,
      prizeItemNameZh: initialSettled.prizeItemNameZh,
      payload: {
        outcome: initialSettled.outcome,
        party: run.party,
        bag: run.bag,
        moneyDelta: 0,
        caughtMon: initialSettled.caughtMon ?? null,
        contestCapturedMon: initialSettled.caughtMon ?? null,
        wildSpeciesId: initialSettled.speciesId,
        contestWonPrize: initialSettled.wonPrize,
      },
    };
  });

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
        onFinishContest({
          outcome: 'LOSE',
          party: result.syncedParty,
          bag: mergedBag,
          moneyDelta: 0,
          wildSpeciesId: selectedCandidate.mon.speciesId,
          faintedInBattle: result.faintedInBattle,
          gimmickEnergyRemaining: result.gimmickEnergyRemaining,
          contestWonPrize: false,
        });
        return;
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
        const res = await apiFetch(`/api/runs/${profileId}/catching-contest-submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nodeId,
            candidateId: selectedCandidate.id,
            outcome: normalizedOutcome,
            caughtMon: normalizedOutcome === 'CAUGHT' ? result.caughtMon : null,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          run?: RunState;
          settledResult?: NonNullable<EnterNodeResponse['catchingContestSettled']>;
        };
        if (!res.ok || !data.settledResult) {
          const msg = data.error ?? '评委计分同步失败，请稍后重试';
          setSubmitError(msg);
          throw new Error(msg);
        }
        if (data.run && onRunUpdated) onRunUpdated(data.run);
        const settled = data.settledResult;
        if (settled.wonPrize) battleAudio.playCaptureSuccess();
        setScoreSummary({
          monName: settled.outcome === 'CAUGHT' ? settled.monName : '未成功收服',
          score: settled.totalScore,
          wonPrize: settled.wonPrize,
          rewardMoney: settled.rewardMoney,
          prizeItemNameZh: settled.prizeItemNameZh,
          payload: {
            outcome: settled.outcome,
            party: result.syncedParty,
            bag: mergedBag,
            moneyDelta: 0,
            caughtMon: settled.caughtMon ?? null,
            contestCapturedMon: settled.caughtMon ?? null,
            wildSpeciesId: settled.speciesId,
            faintedInBattle: result.faintedInBattle,
            gimmickEnergyRemaining: result.gimmickEnergyRemaining,
            contestWonPrize: settled.wonPrize,
          },
        });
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
        titleBadge={`捕捉大赛（限 ${contestData.contestBalls} 颗大赛球）· ${getSpeciesZh(
          selectedCandidate.mon.speciesId,
          selectedCandidate.mon.name
        )}`}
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
          gimmickEnergy: run.gimmickEnergy,
          gimmickEnergyMax: run.gimmickEnergyMax,
          wildCaptureBonusMult: run.wildCaptureBonusMult,
          battleSeed: `${run.seed}-contest-${selectedCandidate.mon.speciesId}`,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={handleContestBattleEnd}
      />
    );
  }

  if (scoreSummary) {
    return (
      <div className="flex h-full flex-col justify-between gap-3 p-3 text-[var(--wf-ink)]">
        <div className="wf-panel flex flex-col items-center gap-3 p-5 text-center">
          <Award
            className={`h-11 w-11 ${
              scoreSummary.wonPrize ? 'text-[#f59e0b]' : 'text-[var(--wf-ink-muted)]'
            }`}
          />
          <div>
            <h2 className="text-lg font-black text-[var(--wf-ink)]">
              {scoreSummary.wonPrize ? '大赛冠军！' : '捕捉大赛结算'}
            </h2>
            <p className="mt-0.5 text-xs font-bold text-[var(--wf-ink-muted)]">{scoreSummary.monName}</p>
          </div>
          <div className="grid w-full grid-cols-2 divide-x divide-[var(--wf-border-card)] border-y border-[var(--wf-border-card)] py-2.5">
            <div>
              <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">得分</div>
              <div className="font-pixel-num text-lg font-black text-[#e0760c]">{scoreSummary.score}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">夺冠线</div>
              <div className="font-pixel-num text-lg font-black text-[#14998c]">{contestData.targetScore}</div>
            </div>
          </div>
          <p className="text-xs font-black text-[#14998c]">
            {scoreSummary.wonPrize
              ? `${scoreSummary.prizeItemNameZh ?? '精选携带物'} ×1 · +₽${scoreSummary.rewardMoney.toLocaleString()}`
              : scoreSummary.rewardMoney > 0
                ? `参与纪念奖 +₽${scoreSummary.rewardMoney.toLocaleString()}`
                : '本次未获名次奖励'}
          </p>
        </div>

        <button
          type="button"
          disabled={busyNodeAction || submitting}
          onClick={() => onFinishContest(scoreSummary.payload)}
          className="wf-btn wf-btn-emerald h-12 w-full text-sm disabled:opacity-50"
        >
          {busyNodeAction ? '结算中…' : '领取奖励 →'}
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between gap-3 overflow-y-auto p-3 text-[var(--wf-ink)]">
      <div className="flex flex-col gap-2.5">
        <div className="wf-panel flex items-center justify-between gap-2 p-3">
          <div className="flex min-w-0 items-center gap-2">
            <Compass className="h-5 w-5 shrink-0 text-[#16a34a]" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-sm font-black text-[var(--wf-ink)]">捕捉大赛</h2>
                <TypeBadge type={contestData.themeType} size="xs" />
                {contestData.scoringStatZh && (
                  <span className="rounded-full bg-[#1fc3b3]/15 px-1.5 py-0.5 text-[10px] font-black text-[#128a7e]">
                    {contestData.scoringStatZh}权重
                  </span>
                )}
              </div>
              <div className="font-pixel-num text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                限 {contestData.contestBalls} 球 · 夺冠线 {contestData.targetScore} 分
              </div>
            </div>
          </div>
          {onOpenPrep && (
            <button
              type="button"
              onClick={onOpenPrep}
              className="wf-btn wf-btn-emerald h-8 shrink-0 !rounded-lg px-2.5 text-xs"
            >
              整备
            </button>
          )}
        </div>

        <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
          {contestData.candidates.map((cand) => {
            const tierMeta = cand.hintTier ? HINT_TIER_META[cand.hintTier] : undefined;
            return (
              <button
                key={cand.id}
                type="button"
                onClick={() => setSelectedCandidate(cand)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition active:opacity-85"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <PokemonSprite
                    speciesId={cand.mon.speciesId}
                    dexNum={cand.mon.dexNum}
                    shiny={cand.mon.shiny}
                    variant="sky-gen9"
                    className="h-14 w-14 shrink-0 object-contain"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex min-w-0 items-center gap-1 truncate text-sm font-black text-[var(--wf-ink)]">
                        {cand.mon.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                        <span className="truncate">{getSpeciesZh(cand.mon.speciesId, cand.mon.name)}</span>
                      </span>
                      <span className="font-pixel-num text-xs font-black text-[#14998c]">
                        Lv.{cand.mon.level}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {cand.types.map((t) => (
                        <TypeBadge key={t} type={t} size="xs" />
                      ))}
                      {tierMeta && (
                        <span className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${tierMeta.cls}`}>
                          {tierMeta.label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <span className="wf-btn wf-btn-emerald h-8 shrink-0 gap-1 !rounded-lg px-3 text-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  挑战
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {submitError && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/12 px-3 py-2 text-xs font-black text-[#be123c]">
          {submitError}
        </div>
      )}

      <button
        type="button"
        disabled={busyNodeAction || submitting}
        onClick={() =>
          onFinishContest({
            outcome: 'EVENT_DONE',
            party: run.party,
            bag: run.bag,
            moneyDelta: 0,
          })
        }
        className="wf-btn wf-btn-slate h-11 w-full text-xs disabled:opacity-50"
      >
        离开
      </button>
    </div>
  );
}
