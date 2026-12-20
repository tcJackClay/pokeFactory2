import { useState } from 'react';
import { getTypeZh } from '@rogue/assets/client';

const SUPPLY_ITEM_ZH: Record<string, string> = {
  'poke-ball': '精灵球',
  'great-ball': '超级球',
  'ultra-ball': '高级球',
  'master-ball': '大师球',
  'quick-ball': '先机球',
  'dusk-ball': '黑暗球',
  'timer-ball': '计时球',
  potion: '伤药',
  'super-potion': '好伤药',
  'hyper-potion': '厉害伤药',
  'full-restore': '全复药',
  revive: '活力碎片',
  'max-ether': 'PP 多项全补剂',
};
import { getMaxPartySize } from '@rogue/core';
import type { FallenMonRecord, HideoutRaidData, RunBag, RunState } from '@rogue/shared';
import { CheckCircle2, Gift, Lock, Skull } from 'lucide-react';
import { BattleArena, type BattleFinishPayload } from './BattleArena';
import { ItemSprite } from './ItemSprite';
import {
  TACTICAL_INFO_BODY_CLASS,
  TacticalActionConsole,
  TacticalInfoCard,
  TacticalSceneShell,
  TacticalStageFrame,
} from './TacticalSceneShell';
import { TrainerAvatar } from './TrainerAvatar';
import { NoticeBar } from './WfUi';
import { useBattleEntry } from './BattleEntry';
import { resolveBattleBiome } from './battleStageThemes';
import { battleAudio } from '../utils/battleAudio';
import { getCachedAiConfig } from '../utils/aiConfigClient';

interface HideoutRaidViewProps {
  run: RunState;
  nodeId: string;
  raidData: HideoutRaidData;
  onSyncSubStep: (payload: {
    outcome: 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED' | 'LOOT';
    party: RunState['party'];
    bag: RunBag;
    moneyDelta: number;
    battleKind?: 'WILD' | 'TRAINER';
    faintedInBattle?: number;
    faintedPlayerUids?: string[];
    gimmickCharges?: import('@rogue/shared').GimmickChargeMap;
    claimedItemId?: string;
    clearedTrainerId?: string;
  }) => Promise<{ ok: boolean; releasedMons: FallenMonRecord[]; error?: string }>;
  onFinishBoss: (result: BattleFinishPayload) => Promise<boolean>;
  onFallenMons?: (fallen: FallenMonRecord[]) => void;
  onOpenPrep: () => void;
  readyEvoCount?: number;
  progressSyncTarget?: number;
  laggingProgressCount?: number;
  busySync?: boolean;
  onSyncProgressLevel?: () => void;
  onOpenEvoModal?: () => void;
  playerHabitPrior?: import('@rogue/shared').AiPlayerModelSnapshot;
}

export function HideoutRaidView({
  run,
  nodeId,
  raidData,
  onSyncSubStep,
  onFinishBoss,
  onFallenMons,
  onOpenPrep,
  readyEvoCount = 0,
  progressSyncTarget,
  laggingProgressCount = 0,
  busySync = false,
  onSyncProgressLevel,
  onOpenEvoModal,
  playerHabitPrior,
}: HideoutRaidViewProps) {
  const savedProg = run.routeProgressByNode?.[nodeId];
  const [gruntDefeated, setGruntDefeated] = useState(() =>
    Boolean(savedProg?.clearedTrainerIds?.includes('hideout_grunt'))
  );
  const [supplyLooted, setSupplyLooted] = useState(() =>
    Boolean(savedProg?.claimedItemIds?.includes('hideout_supply'))
  );
  const [activeStage, setActiveStage] = useState<'hub' | 'grunt' | 'boss'>('hub');
  const [busyLoot, setBusyLoot] = useState(false);
  const battleEntry = useBattleEntry(run, `${nodeId}:${gruntDefeated}`, busySync || busyLoot || activeStage !== 'hub');
  const [stepError, setStepError] = useState<string | null>(null);

  const handleLootSupply = async () => {
    if (!gruntDefeated || supplyLooted || busyLoot) return;
    setBusyLoot(true);
    setStepError(null);
    try {
      const res = await onSyncSubStep({
        outcome: 'LOOT',
        party: run.party,
        bag: run.bag,
        moneyDelta: 0,
        claimedItemId: 'hideout_supply',
      });
      if (res.ok) {
        battleAudio.playHeal();
        setSupplyLooted(true);
      } else {
        setStepError(res.error ?? '拾取军需补给失败，请重试');
      }
    } finally {
      setBusyLoot(false);
    }
  };

  if (activeStage === 'grunt') {
    return (
      <BattleArena
        titleBadge={`据点前哨战 · ${raidData.grunt.enemyName}`}
        roomType="TEAM_HIDEOUT"
        initialParty={run.party}
        enemyTeam={raidData.grunt.enemyTeam}
        initialBag={run.bag}
        config={{
          kind: 'TRAINER',
          enemyName: raidData.grunt.enemyName,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          stage: run.stage,
          difficulty: run.difficulty,
          speciesCatchCounts: run.speciesCatchCounts,
          overLevel: Boolean(run.configLab?.overLevel),
          evGain: run.configLab?.evGain ?? true,
          doubles: raidData.grunt.doubles && run.party.filter((m) => m.currentHp > 0).length >= 2,
          releaseFainted: Boolean(run.configLab?.releaseOnFaint),
          maxPartySize: getMaxPartySize(run.activeCurses),
          trainerSprite: raidData.grunt.trainerSprite,
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          enabledGimmicks: run.enabledGimmicks,
          enemyGimmicksEnabled: Boolean(run.enemyGimmicksEnabled),
          gimmickCharges: run.gimmickCharges,
          cardExpMult: run.cardExpMult,
          trainerBountyMult: run.cardBountyMult,
          battleSeed: `${run.seed}-${nodeId}-hideout-grunt`,
          battleRole: 'OTHER',
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={async (result) => {
          setStepError(null);
          const res = await onSyncSubStep({
            outcome: result.outcome,
            party: result.syncedParty,
            bag: result.bag,
            moneyDelta: result.moneyReward,
            battleKind: 'TRAINER',
            faintedInBattle: result.faintedInBattle,
            faintedPlayerUids: result.faintedPlayerUids,
            gimmickCharges: result.gimmickCharges,
            clearedTrainerId: 'hideout_grunt',
          });
          if (!res.ok) {
            const msg = res.error ?? '战果同步失败，请重试';
            setStepError(msg);
            throw new Error(msg);
          }
          if (res.releasedMons.length > 0 && onFallenMons) onFallenMons(res.releasedMons);
          if (result.outcome === 'WIN') {
            setGruntDefeated(true);
          }
          setActiveStage('hub');
        }}
      />
    );
  }

  if (activeStage === 'boss') {
    return (
      <BattleArena
        titleBadge={`据点决战 · ${raidData.boss.enemyName}`}
        roomType="TEAM_HIDEOUT"
        initialParty={run.party}
        enemyTeam={raidData.boss.enemyTeam}
        initialBag={run.bag}
        config={{
          kind: 'BOSS',
          enemyName: raidData.boss.enemyName,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          stage: run.stage,
          difficulty: run.difficulty,
          speciesCatchCounts: run.speciesCatchCounts,
          overLevel: Boolean(run.configLab?.overLevel),
          evGain: run.configLab?.evGain ?? true,
          doubles: raidData.boss.doubles && run.party.filter((m) => m.currentHp > 0).length >= 2,
          releaseFainted: Boolean(run.configLab?.releaseOnFaint),
          maxPartySize: getMaxPartySize(run.activeCurses),
          trainerSprite: raidData.boss.trainerSprite,
          specialtyType: raidData.boss.specialtyType,
          initialWeather: raidData.boss.initialWeather,
          initialTerrain: raidData.boss.initialTerrain,
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          enabledGimmicks: run.enabledGimmicks,
          enemyGimmicksEnabled: Boolean(run.enemyGimmicksEnabled),
          gimmickCharges: run.gimmickCharges,
          isKeyBattle: true,
          battleRole: raidData.isLeaderHideout ? 'TEAM_BOSS' : 'OTHER',
          isTeamAdmin: !raidData.isLeaderHideout,
          aiConfig: getCachedAiConfig(),
          aiProfileId: run.profileId,
          playerHabitPrior,
          cardExpMult: run.cardExpMult,
          trainerBountyMult: run.cardBountyMult,
          battleSeed: `${run.seed}-${nodeId}-hideout-boss`,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={(result) => onFinishBoss(result)}
      />
    );
  }

  const biome = resolveBattleBiome('TEAM_HIDEOUT', 'BOSS', raidData.boss.specialtyType, run.stage, run.seed);
  const activeIntro = !gruntDefeated
    ? raidData.grunt.introZh
      ? `${raidData.grunt.enemyName}：「${raidData.grunt.introZh}」`
      : `前哨守卫 ${raidData.grunt.enemyName} 挡住了去路（${raidData.grunt.enemyTeam.length} 只）。`
    : !supplyLooted
      ? `前哨已突破！可先拾取「${raidData.supplyBox.nameZh}」，再迎战首领 ${raidData.boss.enemyName}。`
      : raidData.boss.introZh
        ? `${raidData.boss.enemyName}：「${raidData.boss.introZh}」`
        : `首领 ${raidData.boss.enemyName} 正在深处等待决战（${raidData.boss.enemyTeam.length} 只）。`;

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
          weather={raidData.boss.initialWeather}
          terrain={raidData.boss.initialTerrain}
        >
          <div className="relative z-20 flex items-center justify-between gap-1.5 px-2.5 pt-2">
            <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-md border border-rose-400/45 bg-slate-950/75 px-2 py-0.5 text-[10.5px] font-black text-rose-200 shadow">
              <Skull className="h-3 w-3 shrink-0 text-rose-400" />
              <span className="truncate">
                {raidData.teamNameZh}{raidData.isLeaderHideout ? '总坛' : '前哨据点'}
              </span>
            </span>
            <div className="flex shrink-0 items-center gap-1">
              {laggingProgressCount > 0 && progressSyncTarget && onSyncProgressLevel && (
                <button
                  type="button"
                  disabled={busySync}
                  onClick={onSyncProgressLevel}
                  className="rounded-md border border-cyan-400/50 bg-slate-950/80 px-2 py-0.5 text-[10.5px] font-bold text-cyan-200 shadow active:scale-95 disabled:opacity-50"
                >
                  同步Lv.{progressSyncTarget}
                </button>
              )}
              {readyEvoCount > 0 && onOpenEvoModal && (
                <button
                  type="button"
                  onClick={onOpenEvoModal}
                  className="rounded-md border border-amber-400/50 bg-slate-950/80 px-2 py-0.5 text-[10.5px] font-bold text-amber-200 shadow active:scale-95"
                >
                  进化({readyEvoCount})
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPrep}
                className="rounded-md border border-emerald-400/50 bg-slate-950/80 px-2 py-0.5 text-[10.5px] font-bold text-emerald-300 shadow active:scale-95"
              >
                整备
              </button>
            </div>
          </div>

          <div className="relative z-10 flex flex-1 items-center justify-center gap-5 px-3 pb-1">
            <button
              type="button"
              disabled={gruntDefeated}
              onClick={() => battleEntry.request(() => setActiveStage('grunt'))}
              className={`flex flex-col items-center transition ${
                gruntDefeated ? 'opacity-45 grayscale' : 'hover:scale-105 active:scale-95'
              }`}
            >
              <TrainerAvatar
                sprite={raidData.grunt.trainerSprite}
                alt={raidData.grunt.enemyName}
                variant="trainer"
                className="h-16 w-16 drop-shadow-[0_8px_12px_rgba(0,0,0,0.65)]"
              />
              <span className="mt-1 rounded-full border border-white/25 bg-slate-950/80 px-2 py-0.5 text-[10px] font-black text-slate-100">
                {gruntDefeated ? '✓ 前哨已破' : '1. 前哨守卫'}
              </span>
            </button>

            <button
              type="button"
              disabled={!gruntDefeated}
              onClick={() => battleEntry.request(() => setActiveStage('boss'))}
              className={`flex flex-col items-center transition ${
                !gruntDefeated ? 'opacity-55 grayscale-[40%]' : 'hover:scale-105 active:scale-95'
              }`}
            >
              <TrainerAvatar
                sprite={raidData.boss.trainerSprite}
                alt={raidData.boss.enemyName}
                variant="evil"
                className="h-20 w-20 drop-shadow-[0_10px_16px_rgba(0,0,0,0.75)]"
              />
              <span className="mt-1 rounded-full border border-rose-400/60 bg-slate-950/85 px-2.5 py-0.5 text-[10px] font-black text-rose-200">
                {gruntDefeated ? `决战 · ${raidData.boss.enemyName}` : `首领 · ${raidData.boss.enemyName}`}
              </span>
            </button>
          </div>
        </TacticalStageFrame>
      }
      infoPanel={
        <TacticalInfoCard
          header={
            <div className="flex items-center justify-between gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-3 py-1.5 text-[11px] font-bold">
              <span className="shrink-0 text-[var(--ui-text)]">据点情报</span>
              <span className="truncate text-[10.5px] font-black text-[#0f9d8e]">
                {raidData.clearRewardZh ?? '精选携带物'} · {raidData.healNoteZh ?? '通关回复'}
              </span>
            </div>
          }
        >
          <div className={`${TACTICAL_INFO_BODY_CLASS} px-3 py-1.5 text-[11px] font-medium leading-relaxed`}>
            {stepError ? (
              <NoticeBar tone="error" variant="inline" onDismiss={() => setStepError(null)}>
                {stepError}
              </NoticeBar>
            ) : (
              <div className="border-l-2 border-rose-400/75 pl-2 text-[var(--ui-text-secondary)]">
                {activeIntro}
              </div>
            )}
          </div>
        </TacticalInfoCard>
      }
      console={
        <TacticalActionConsole>
          <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
            {/* Step 1: Grunt Outpost */}
            <button
              type="button"
              disabled={gruntDefeated}
              onClick={() => battleEntry.request(() => setActiveStage('grunt'))}
              className={`flex w-full items-center justify-between gap-3 py-2.5 text-left transition ${
                gruntDefeated ? 'opacity-65' : 'active:opacity-85'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <TrainerAvatar sprite={raidData.grunt.trainerSprite} alt={raidData.grunt.enemyName} variant="trainer" className="h-10 w-10" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-[var(--wf-ink)]">{raidData.grunt.enemyName}</div>
                  <div className="font-pixel-num text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    {raidData.grunt.enemyTeam.length} 只
                    {raidData.grunt.rewardMoney > 0 ? ` · +₽${raidData.grunt.rewardMoney}` : ''}
                  </div>
                </div>
              </div>
              {gruntDefeated ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[color:var(--skin-accent-strong)]" />
              ) : (
                <span className="wf-btn wf-btn-danger h-9 shrink-0 !rounded-lg px-3.5 text-xs">迎战</span>
              )}
            </button>

            {/* Step 2: Supply Box */}
            <button
              type="button"
              disabled={!gruntDefeated || supplyLooted || busyLoot}
              onClick={handleLootSupply}
              className={`flex w-full items-center justify-between gap-3 py-2.5 text-left transition ${
                !gruntDefeated || supplyLooted ? 'opacity-60' : 'active:opacity-85'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <ItemSprite itemKey={raidData.supplyBox.grantBall.id} className="h-9 w-9 shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-xs font-black text-[var(--wf-ink)]">
                    <Gift className="h-3.5 w-3.5 text-[#e0760c]" />
                    <span className="truncate">{raidData.supplyBox.nameZh}</span>
                  </div>
                  <div className="text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    {SUPPLY_ITEM_ZH[raidData.supplyBox.grantBall.id] ?? raidData.supplyBox.grantBall.id} ×{raidData.supplyBox.grantBall.count}
                    {' · '}
                    {SUPPLY_ITEM_ZH[raidData.supplyBox.grantHeal.id] ?? raidData.supplyBox.grantHeal.id} ×{raidData.supplyBox.grantHeal.count}
                  </div>
                </div>
              </div>
              {!gruntDefeated ? (
                <Lock className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
              ) : supplyLooted ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[color:var(--skin-accent-strong)]" />
              ) : (
                <span className="wf-btn wf-btn-gold h-9 shrink-0 !rounded-lg px-3.5 text-xs">拾取</span>
              )}
            </button>

            {/* Step 3: Team Boss */}
            <button
              type="button"
              disabled={!gruntDefeated}
              onClick={() => battleEntry.request(() => setActiveStage('boss'))}
              className={`flex w-full items-center justify-between gap-3 py-2.5 text-left transition ${
                !gruntDefeated ? 'opacity-60' : 'active:opacity-85'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <TrainerAvatar sprite={raidData.boss.trainerSprite} alt={raidData.boss.enemyName} variant="evil" className="h-11 w-11" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-[var(--wf-ink)]">{raidData.boss.enemyName}</div>
                  <div className="font-pixel-num text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    {raidData.boss.enemyTeam.length} 只
                    {raidData.boss.specialtyType ? ` · ${getTypeZh(raidData.boss.specialtyType)}` : ''}
                    {raidData.boss.weatherLabelZh ? ` · ${raidData.boss.weatherLabelZh}` : ''}
                    {raidData.boss.rewardMoney > 0 ? ` · +₽${raidData.boss.rewardMoney}` : ''}
                  </div>
                </div>
              </div>
              {!gruntDefeated ? (
                <Lock className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
              ) : (
                <span className="wf-btn wf-btn-danger h-9 shrink-0 !rounded-lg px-3.5 text-xs">决战</span>
              )}
            </button>
          </div>
        </TacticalActionConsole>
      }
    />
  );
}
