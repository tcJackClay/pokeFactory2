import { useState } from 'react';
import { getSpeciesZh, getTypeZh } from '@rogue/assets';
import { getMaxPartySize } from '@rogue/core';
import type { CatchingContestData, RunBag, RunState } from '@rogue/shared';
import { Award, Compass, Sparkles } from 'lucide-react';
import { BattleArena, type BattleFinishPayload } from './BattleArena';
import { PokemonSprite } from './PokemonSprite';
import { battleAudio } from '../utils/battleAudio';

interface CatchingContestViewProps {
  run: RunState;
  contestData: CatchingContestData;
  onFinishContest: (payload: {
    outcome: 'CAUGHT' | 'EVENT_DONE' | 'LOSE';
    party: RunState['party'];
    bag: RunBag;
    moneyDelta: number;
    caughtMon?: RunState['party'][number] | null;
  }) => void;
}

export function CatchingContestView({
  run,
  contestData,
  onFinishContest,
}: CatchingContestViewProps) {
  const [selectedCandidate, setSelectedCandidate] = useState<
    CatchingContestData['candidates'][number] | null
  >(null);
  const [scoreSummary, setScoreSummary] = useState<{
    monName: string;
    score: number;
    wonPrize: boolean;
    payload: {
      outcome: 'CAUGHT' | 'EVENT_DONE';
      party: RunState['party'];
      bag: RunBag;
      moneyDelta: number;
      caughtMon?: RunState['party'][number] | null;
    };
  } | null>(null);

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

    const handleContestBattleEnd = (result: BattleFinishPayload) => {
      if (result.outcome === 'LOSE') {
        onFinishContest({
          outcome: 'LOSE',
          party: result.syncedParty,
          bag: run.bag,
          moneyDelta: 0,
        });
        return;
      }

      if (result.outcome === 'CAUGHT' && result.caughtMon) {
        const themeBonus = selectedCandidate.types.includes(contestData.themeType) ? 80 : 0;
        const shinyBonus = result.caughtMon.shiny ? 120 : 0;
        const totalScore = selectedCandidate.bst + result.caughtMon.level * 4 + themeBonus + shinyBonus;
        const wonPrize = totalScore >= contestData.targetScore;
        if (wonPrize) battleAudio.playCaptureSuccess();

        setScoreSummary({
          monName: getSpeciesZh(result.caughtMon.speciesId, result.caughtMon.name),
          score: totalScore,
          wonPrize,
          payload: {
            outcome: wonPrize ? 'CAUGHT' : 'EVENT_DONE',
            party: result.syncedParty,
            bag: { ...run.bag, heals: result.bag.heals },
            moneyDelta: wonPrize ? 900 : 250,
            caughtMon: result.caughtMon,
          },
        });
      } else {
        setScoreSummary({
          monName: '未成功收服',
          score: 0,
          wonPrize: false,
          payload: {
            outcome: 'EVENT_DONE',
            party: result.syncedParty,
            bag: { ...run.bag, heals: result.bag.heals },
            moneyDelta: 150,
          },
        });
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
          overLevel: Boolean(run.configLab?.overLevel),
          doubles: false,
          maxPartySize: getMaxPartySize(run.activeCurses),
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={handleContestBattleEnd}
      />
    );
  }

  if (scoreSummary) {
    return (
      <div className="flex h-full flex-col justify-between gap-4 bg-[var(--ui-canvas)] p-4 text-[var(--ui-text)]">
        <div
          className={`rounded-3xl border p-5 text-center ${
            scoreSummary.wonPrize
              ? 'border-amber-400/50 bg-amber-500/10'
              : 'border-[var(--ui-border)] bg-[var(--ui-surface)]'
          }`}
        >
          <Award
            className={`mx-auto h-11 w-11 ${
              scoreSummary.wonPrize ? 'text-amber-500' : 'text-[var(--ui-text-muted)]'
            }`}
          />
          <h2 className="mt-2 text-lg font-black text-[var(--ui-text)]">
            {scoreSummary.wonPrize ? '荣获大赛冠军' : '捕捉大赛结算'}
          </h2>
          <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">参赛精灵：{scoreSummary.monName}</p>
          <div className="mt-3 flex items-center justify-center gap-3">
            <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-4 py-2">
              <div className="text-[10px] text-[var(--ui-text-muted)]">评委得分</div>
              <div className="font-pixel-num text-lg font-black text-amber-500">{scoreSummary.score}</div>
            </div>
            <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-4 py-2">
              <div className="text-[10px] text-[var(--ui-text-muted)]">夺冠线</div>
              <div className="font-pixel-num text-lg font-black text-emerald-500">{contestData.targetScore}</div>
            </div>
          </div>
          <p className="mt-3 text-xs font-semibold text-emerald-500">
            {scoreSummary.wonPrize
              ? '奖励：随机携带物 ×1、₽900'
              : `参与奖：₽${scoreSummary.payload.moneyDelta}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onFinishContest(scoreSummary.payload)}
          className="theme-keep-dark h-12 w-full rounded-2xl bg-emerald-500 text-sm font-black text-slate-950 active:bg-emerald-400"
        >
          领取奖励并继续 →
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between gap-3.5 overflow-y-auto bg-[var(--ui-canvas)] p-4 text-[var(--ui-text)]">
      <div className="flex flex-col gap-3">
        <div className="rounded-2xl border border-lime-500/40 bg-[var(--ui-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 rounded-full bg-lime-500/15 px-2.5 py-0.5 text-[10px] font-black text-lime-500">
              <Compass className="h-3 w-3" />
              捕捉大赛 · {contestData.contestBalls} 球
            </span>
            <span className="font-pixel-num text-xs font-black text-amber-500">
              目标分 {contestData.targetScore}
            </span>
          </div>
          <h2 className="mt-2 text-base font-black text-[var(--ui-text)]">
            主题：{getTypeZh(contestData.themeType)}系 (+80)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ui-text-secondary)]">
            挑选 1 只候选精灵限时捕捉，达标可获随机携带物与 ₽900。
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          {contestData.candidates.map((cand) => {
            const matchTheme = cand.types.includes(contestData.themeType);
            const estScore = cand.bst + cand.mon.level * 4 + (matchTheme ? 80 : 0) + (cand.mon.shiny ? 120 : 0);
            return (
              <button
                key={cand.id}
                type="button"
                onClick={() => setSelectedCandidate(cand)}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.99] ${
                  matchTheme
                    ? 'border-lime-500/55 bg-lime-500/10'
                    : 'border-[var(--ui-border)] bg-[var(--ui-surface)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <PokemonSprite
                    speciesId={cand.mon.speciesId}
                    dexNum={cand.mon.dexNum}
                    shiny={cand.mon.shiny}
                    variant="sky-gen9"
                    className="h-14 w-14 shrink-0 object-contain"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-black text-[var(--ui-text)]">
                        {cand.mon.shiny ? '★ ' : ''}
                        {getSpeciesZh(cand.mon.speciesId, cand.mon.name)}
                      </span>
                      <span className="font-pixel-num text-xs font-bold text-emerald-500">
                        Lv.{cand.mon.level}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {cand.types.map((t) => (
                        <span
                          key={t}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            t === contestData.themeType
                              ? 'theme-keep-dark bg-lime-400 text-slate-950'
                              : 'bg-[var(--ui-surface-inset)] text-[var(--ui-text-secondary)]'
                          }`}
                        >
                          {getTypeZh(t)}
                        </span>
                      ))}
                      <span className="font-pixel-num text-[10px] text-amber-500">约 {estScore} 分</span>
                    </div>
                  </div>
                </div>
                <span className="theme-keep-dark flex shrink-0 items-center gap-1 rounded-xl bg-lime-400 px-3 py-1.5 text-xs font-black text-slate-950">
                  <Sparkles className="h-3.5 w-3.5" />
                  挑战
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() =>
          onFinishContest({
            outcome: 'EVENT_DONE',
            party: run.party,
            bag: run.bag,
            moneyDelta: 0,
          })
        }
        className="h-11 w-full rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-xs font-bold text-[var(--ui-text-secondary)]"
      >
        放弃离开
      </button>
    </div>
  );
}
