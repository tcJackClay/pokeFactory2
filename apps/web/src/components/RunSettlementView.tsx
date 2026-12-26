import { getSpeciesZh } from '@rogue/assets/client';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import { getCharacterCardById } from '@rogue/core';
import type { PlayerProfile, RunState } from '@rogue/shared';
import { Check, Crown, Flame, Pencil, Sparkles, Trophy } from 'lucide-react';
import { PokemonSprite } from './PokemonSprite';
import { RunCharmsCursesTrigger } from './RunCharmsCursesTrigger';
import { TrainerAvatar } from './TrainerAvatar';
import { NoticeBar } from './WfUi';

export interface RunSettlementViewProps {
  run: RunState;
  profile: PlayerProfile | null;
  launchError: string | null;
  loading: boolean;
  busyNodeAction: boolean;
  hofNicknameInput: string;
  hofNameSaving: boolean;
  hofNameSaved: boolean;
  hofNameError: string | null;
  onHofNicknameChange: (next: string) => void;
  onSaveHofNickname: () => Promise<void>;
  onStartVictoryLap: () => void;
  onAbandonRun: () => Promise<boolean>;
  onGoTown: () => void;
}

const DIFF_ZH_MAP: Record<string, string> = {
  EASY: '简单',
  AVERAGE: '普通',
  BRUTAL: '残酷',
};

export function RunSettlementView({
  run,
  profile,
  launchError,
  loading,
  busyNodeAction,
  hofNicknameInput,
  hofNameSaving,
  hofNameSaved,
  hofNameError,
  onHofNicknameChange,
  onSaveHofNickname,
  onStartVictoryLap,
  onAbandonRun,
  onGoTown,
}: RunSettlementViewProps) {
  const isWin = run.status === 'VICTORY';
  const isChristmasRun = Boolean(run.seasonalEventId);
  const settlement = run.settlement;
  const vlSettlement = run.victoryLap?.settlement;
  const isDefaultGuestName = Boolean(profile?.nickname && /^训练家-[A-F0-9]{4}$/i.test(profile.nickname));
  const ranked = isWin && !isChristmasRun && run.difficulty !== 'EASY';
  const contract = settlement?.scoreBreakdown?.contractStatus;
  const title = vlSettlement
    ? '冠军连战终局'
    : isChristmasRun
      ? isWin ? '冬夜收集通关！' : '冬夜收集结算'
      : isWin ? '荣登名人堂！' : '冒险结算';

  return (
    <div key="view-summary" className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-3 text-[var(--wf-ink)]">
      {launchError && <NoticeBar tone="error" variant="inline">{launchError}</NoticeBar>}
      <div className="wf-panel mx-auto my-auto w-full max-w-md shrink-0 overflow-hidden text-center">
        <div
          className="wf-keep-white flex flex-wrap items-center justify-between gap-2 bg-[#123a35] px-4 py-5 text-white"
          style={{
            backgroundImage: 'linear-gradient(120deg, color-mix(in srgb, var(--skin-btn-to) 18%, #102925), color-mix(in srgb, var(--skin-btn-to) 56%, #082e29))',
          }}
        >
          <h2 className="flex items-center gap-1.5 text-xl font-black">
            {isWin && <Crown aria-hidden="true" className="h-6 w-6 text-amber-300" />}
            {title}
          </h2>
          {settlement && !vlSettlement && (
            <span className="flex items-baseline gap-1 text-sm font-bold">
              <strong className="font-pixel-num text-[32px] leading-tight">{settlement.score.toLocaleString()}</strong>
              分
            </span>
          )}
        </div>
        <div className="flex flex-col gap-3 px-3.5 py-4">
          {isWin && !vlSettlement && (
            isChristmasRun ? (
              <span className="inline-flex self-center items-center gap-1 rounded-full bg-[#15803d]/15 px-2.5 py-0.5 text-[10.5px] font-black text-[#166534] dark:bg-emerald-500/20 dark:text-emerald-300">
                圣诞轻冒险 · 3 关通关（已解锁节日纪念）
              </span>
            ) : run.difficulty === 'EASY' ? (
              <span className="inline-flex self-center items-center gap-1 rounded-full bg-[var(--wf-seg-bg)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                简单难度 · 不计入榜单与名人堂
              </span>
            ) : (
              <span className="inline-flex self-center items-center gap-1 rounded-full bg-[#f59e0b]/15 px-2.5 py-0.5 text-[10.5px] font-black text-[#b45309] dark:text-[#fbbf24]">
                <Sparkles className="h-3 w-3" />
                {DIFF_ZH_MAP[run.difficulty] ?? '普通'}难度 · 已入榜
              </span>
            )
          )}
          {/* Hall of Fame signature, including after a victory lap. */}
          {ranked && profile && (
            <div
              className={`flex flex-col gap-1.5 border-t pt-2.5 text-left ${
                isDefaultGuestName ? 'border-[#f59e0b]/60' : 'border-[var(--wf-border-card)]'
              }`}
            >
              <div className="flex items-center justify-between text-[10.5px] font-black">
                <span className="inline-flex items-center gap-1 text-[#b45309] dark:text-[#fbbf24]">
                  <Pencil className="h-3 w-3" />
                  名人堂署名
                </span>
                {hofNameSaved ? (
                  <span className="inline-flex items-center gap-0.5 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                    <Check className="h-3 w-3" />
                    已同步榜单
                  </span>
                ) : hofNameError ? (
                  <span className="text-[#e11d48] dark:text-[#fda4af]">{hofNameError}</span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label="名人堂署名"
                  maxLength={16}
                  value={hofNicknameInput}
                  onChange={(e) => onHofNicknameChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void onSaveHofNickname();
                  }}
                  placeholder="输入你的训练家姓名"
                  className="h-10 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-2 text-xs font-bold text-[var(--wf-ink)]"
                />
                <button
                  type="button"
                  disabled={
                    hofNameSaving ||
                    !hofNicknameInput.trim() ||
                    hofNicknameInput.trim() === profile.nickname
                  }
                  onClick={() => void onSaveHofNickname()}
                  className="wf-btn wf-btn-emerald h-10 shrink-0 px-3 text-[11px] disabled:opacity-45"
                >
                  {hofNameSaving ? '保存中…' : '确认署名'}
                </button>
              </div>
            </div>
          )}

          {/* Victory Lap Final Report (Shown after Victory Lap concludes) */}
          {vlSettlement && (
            <div className="flex flex-col gap-2.5 border-t border-[var(--wf-border-card)] pt-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-black text-[#b45309] dark:text-[#fbbf24]">
                  <Flame className="h-3.5 w-3.5" />
                  {DIFF_ZH_MAP[vlSettlement.difficulty] ?? '普通'}榜战果
                </span>
                {vlSettlement.isNewPersonalBest && vlSettlement.totalWins > 0 && (
                  <span className="wf-keep-white rounded-full bg-[#f59e0b] px-2 py-0.5 text-[10px] font-black text-white">
                    新纪录！
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 divide-x divide-[var(--wf-border-card)] text-center">
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">本次连胜</div>
                  <div className="font-pixel-num text-sm font-black text-[#b45309] dark:text-[#fbbf24]">
                    {vlSettlement.totalWins} 胜
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">连战金币</div>
                  <div className="font-pixel-num text-sm font-black text-[#0f9d8e] dark:text-emerald-400">
                    +₽{vlSettlement.hubMoneyAwarded.toLocaleString()}
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">连战建材</div>
                  <div className="font-pixel-num text-sm font-black text-[#0284c7] dark:text-sky-400">
                    +{vlSettlement.buildingSuppliesAwarded + vlSettlement.milestoneSuppliesAwarded}
                  </div>
                </div>
              </div>
              {vlSettlement.newlyClaimedMilestones.length > 0 && (
                <div className="flex items-center justify-center gap-1 rounded-lg bg-[#f59e0b]/15 px-2.5 py-1.5 text-center text-[10.5px] font-black text-[#b45309] dark:text-[#fbbf24]">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    首次达成 {vlSettlement.newlyClaimedMilestones.join(' / ')} 连胜里程碑，额外 +
                    {vlSettlement.milestoneSuppliesAwarded} 建材
                  </span>
                </div>
              )}
              {vlSettlement.hubLevelsGained && vlSettlement.hubLevelsGained.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-[var(--wf-border-card)] pt-1.5 text-[10.5px]">
                  <div className="font-black text-[var(--wf-ink-muted)]">连战局外成长</div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {vlSettlement.hubLevelsGained.map((g) => (
                      <span
                        key={`vl-${g.monUid}-${g.source}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--wf-seg-bg)] px-2 py-0.5 font-black text-[var(--wf-ink)]"
                      >
                        <PokemonSprite
                          speciesId={g.speciesId}
                          dexNum={getDexSpeciesById(g.speciesId)?.num || undefined}
                          variant="gen5"
                          className="h-4 w-4 shrink-0"
                        />
                        <span>{g.nameZh || getSpeciesZh(g.speciesId, g.speciesId)}</span>
                        <span className="font-pixel-num text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                          Lv.{g.fromLevel}→{g.toLevel}
                        </span>
                        {g.source === 'daycare' && (
                          <span className="rounded bg-[#0284c7]/15 px-1 text-[10px] text-[#0369a1] dark:text-[#7dd3fc]">寄放</span>
                        )}
                        {g.canEvolveNow && (
                          <span className="rounded bg-emerald-500/15 px-1 text-[10px] text-emerald-700 dark:text-emerald-300">
                            可进化
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {vlSettlement.defeatedOpponents.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                    本次击败冠军 · {vlSettlement.defeatedOpponents.length} 位
                  </div>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
                    {vlSettlement.defeatedOpponents.map((opp) => {
                      const card = getCharacterCardById(opp.equippedCardId);
                      return (
                        <div
                          key={`${opp.matchNumber}-${opp.championId}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-[var(--wf-bg-card)] px-2.5 py-1.5"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="font-pixel-num text-[10px] font-black text-[#b45309] dark:text-[#fbbf24]">
                              #{opp.matchNumber}
                            </span>
                            <TrainerAvatar
                              sprite={card.trainerSprite}
                              alt={opp.nickname}
                              variant="trainer"
                              className="h-7 w-7 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                                {opp.nickname}
                                {opp.isSelfMirror && (
                                  <span className="ml-1 rounded bg-[#7c3aed]/15 px-1 text-[9px] text-[#7c3aed] dark:text-[#c4b5fd]">
                                    镜像
                                  </span>
                                )}
                              </div>
                              <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                                {DIFF_ZH_MAP[opp.sourceDifficulty] ?? '普通'}冠军
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            {opp.partySpeciesIds.slice(0, 6).map((spId, sIdx) => (
                              <PokemonSprite
                                key={`${opp.matchNumber}-${spId}-${sIdx}`}
                                speciesId={spId}
                                dexNum={getDexSpeciesById(spId)?.num || undefined}
                                variant="gen5"
                                className="h-5 w-5 object-contain"
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {vlSettlement && settlement && (
            <div className="flex items-center justify-between border-t border-[var(--wf-border-card)] pt-3 text-sm font-black">
              <span>冒险战绩</span>
              <span>{settlement.score.toLocaleString()} 分</span>
            </div>
          )}
          <dl className="grid grid-cols-3 divide-x divide-[var(--wf-border-card)]">
            <div>
              <dt className="text-[13px] font-bold text-[var(--wf-ink-muted)]">徽章</dt>
              <dd className="font-pixel-num mt-0.5 text-2xl font-black">{run.badges}</dd>
            </div>
            <div>
              <dt className="text-[13px] font-bold text-[var(--wf-ink-muted)]">胜场</dt>
              <dd className="font-pixel-num mt-0.5 text-2xl font-black">{run.stats.battlesWon}</dd>
            </div>
            <div>
              <dt className="text-[13px] font-bold text-[var(--wf-ink-muted)]">收服</dt>
              <dd className="font-pixel-num mt-0.5 text-2xl font-black">{run.stats.monsCaught}</dd>
            </div>
          </dl>

          {settlement && (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-1.5 border-t border-dashed border-[var(--wf-border-panel)] pt-3 text-[13px] font-black">
                <span className="font-bold text-[var(--wf-ink-muted)]">{vlSettlement ? '冒险到账' : '城镇到账'}</span>
                <span className="whitespace-nowrap text-[#086654] dark:text-emerald-300">
                  资金 <b className="font-pixel-num">+₽{settlement.hubMoneyAwarded.toLocaleString()}</b>
                </span>
                <span className="whitespace-nowrap text-[#086654] dark:text-emerald-300">
                  建材 <b className="font-pixel-num">+{settlement.buildingSuppliesAwarded}</b>
                </span>
              </div>
              {((settlement.berriesMatured ?? 0) > 0 ||
                (settlement.safariBallsAwarded ?? 0) > 0 ||
                Boolean(settlement.daycareGrowthAwarded)) && (
                <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[var(--wf-border-card)] pt-1.5 text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                  {(settlement.berriesMatured ?? 0) > 0 && (
                    <span className="text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                      树果待收 +{settlement.berriesMatured} 颗
                    </span>
                  )}
                  {(settlement.safariBallsAwarded ?? 0) > 0 && (
                    <span className="text-[#0369a1] dark:text-[#7dd3fc]">
                      原野球 +{settlement.safariBallsAwarded}
                    </span>
                  )}
                  {settlement.daycareGrowthAwarded && (
                    <span className="text-[#b45309] dark:text-[#fbbf24]">
                      培育屋免费特训{profile?.daycareGrowthCharges != null ? `可用 ${profile.daycareGrowthCharges} 次` : ''}
                    </span>
                  )}
                </div>
              )}
              {settlement.hubLevelsGained && settlement.hubLevelsGained.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-[var(--wf-border-card)] pt-1.5 text-[10.5px]">
                  <div className="font-black text-[var(--wf-ink-muted)]">局外成长</div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {settlement.hubLevelsGained.map((g) => (
                      <span
                        key={`${g.monUid}-${g.source}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--wf-seg-bg)] px-2 py-0.5 font-black text-[var(--wf-ink)]"
                      >
                        <PokemonSprite
                          speciesId={g.speciesId}
                          dexNum={getDexSpeciesById(g.speciesId)?.num || undefined}
                          variant="gen5"
                          className="h-4 w-4 shrink-0"
                        />
                        <span>{g.nameZh || getSpeciesZh(g.speciesId, g.speciesId)}</span>
                        <span className="font-pixel-num text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                          Lv.{g.fromLevel}→{g.toLevel}
                        </span>
                        {g.source === 'daycare' && (
                          <span className="rounded bg-[#0284c7]/15 px-1 text-[10px] text-[#0369a1] dark:text-[#7dd3fc]">寄放</span>
                        )}
                        {g.canEvolveNow && (
                          <span className="rounded bg-emerald-500/15 px-1 text-[10px] text-emerald-700 dark:text-emerald-300">
                            可进化
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {contract?.hasContract && (
            <div className="text-xs font-bold text-[var(--wf-ink-muted)]">
              {contract.labelZh} · {contract.intact ? '契约有效' : '契约失效'}
            </div>
          )}
          {((run.activeCharms?.length ?? 0) > 0 || (run.activeCurses?.length ?? 0) > 0) && (
            <div className="flex justify-center">
              <RunCharmsCursesTrigger
                activeCharms={run.activeCharms}
                activeCurses={run.activeCurses}
                variant="bar"
              />
            </div>
          )}

          {isWin && run.party.length > 0 && (
            <div className="flex flex-wrap justify-center gap-3 border-t border-[var(--wf-border-card)] pt-3">
              {run.party.map((m) => (
                <div key={m.uid} className="flex flex-col items-center">
                  <PokemonSprite
                    speciesId={m.speciesId}
                    dexNum={m.dexNum}
                    shiny={m.shiny}
                    costumeId={m.uniqueMeta?.exoticTemplateId}
                    variant="sky-gen9"
                    className="h-11 w-11"
                  />
                  <span className="text-[10px] font-extrabold text-[var(--wf-ink)]">{getSpeciesZh(m.speciesId, m.name)}</span>
                  <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">Lv.{m.level}</span>
                </div>
              ))}
            </div>
          )}

          {isWin && run.partySnapshots && run.partySnapshots.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-[var(--wf-border-card)] pt-3 text-left">
              <div className="text-[11px] font-black text-[var(--wf-ink-muted)]">战史快照</div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {run.partySnapshots.map((snap, snapIdx) => (
                  <div
                    key={`${snapIdx}-${snap.stage}-${snap.labelZh}`}
                    className="flex shrink-0 flex-col gap-1 overflow-hidden rounded-xl bg-[var(--wf-bg-card)] px-2.5 py-1.5"
                  >
                    <span className="text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">{snap.labelZh}</span>
                    <div className="flex items-center gap-1">
                      {snap.speciesIds.map((spId, idx) => (
                        <PokemonSprite
                          key={`${snapIdx}-${spId}-${idx}`}
                          speciesId={spId}
                          dexNum={getDexSpeciesById(spId)?.num || undefined}
                          variant="gen5"
                          className="h-6 w-6 shrink-0 object-contain"
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2 bg-[var(--wf-bg-card)] p-3.5">
          {ranked && !vlSettlement && (
            <button
              type="button"
              disabled={busyNodeAction || loading}
              onClick={onStartVictoryLap}
              className="wf-btn wf-btn-gold h-11 w-full gap-1.5 text-sm disabled:opacity-50"
            >
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>开启冠军连战</span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyNodeAction || loading}
              onClick={() => void onAbandonRun()}
              className="wf-btn wf-btn-cyan h-11 text-sm"
            >
              再来一局
            </button>
            <button
              type="button"
              disabled={busyNodeAction || loading}
              onClick={async () => {
                if (await onAbandonRun()) onGoTown();
              }}
              className="wf-btn wf-btn-slate h-11 text-sm"
            >
              返回城镇
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
