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
import { TrainerAvatar } from './TrainerAvatar';
import { battleAudio } from '../utils/battleAudio';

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
    gimmickEnergyRemaining?: number;
    claimedItemId?: string;
    clearedTrainerId?: string;
  }) => Promise<{ ok: boolean; releasedMons: FallenMonRecord[]; error?: string }>;
  onFinishBoss: (result: BattleFinishPayload) => void;
  onFallenMons?: (fallen: FallenMonRecord[]) => void;
  onOpenPrep: () => void;
  readyEvoCount?: number;
  progressSyncTarget?: number;
  laggingProgressCount?: number;
  busySync?: boolean;
  onSyncProgressLevel?: () => void;
  onOpenEvoModal?: () => void;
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
          gimmickEnergy: run.gimmickEnergy,
          gimmickEnergyMax: run.gimmickEnergyMax,
          cardExpMult: run.cardExpMult,
          trainerBountyMult: run.cardBountyMult,
          battleSeed: `${run.seed}-${nodeId}-hideout-grunt`,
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
            gimmickEnergyRemaining: result.gimmickEnergyRemaining,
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
          gimmickEnergy: run.gimmickEnergy,
          gimmickEnergyMax: run.gimmickEnergyMax,
          isKeyBattle: true,
          cardExpMult: run.cardExpMult,
          trainerBountyMult: run.cardBountyMult,
          battleSeed: `${run.seed}-${nodeId}-hideout-boss`,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={(result) => onFinishBoss(result)}
      />
    );
  }

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto p-3 text-[var(--wf-ink)]">
      <div className="wf-panel flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Skull className="h-5 w-5 shrink-0 text-[#e11d48]" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-black text-[var(--wf-ink)]">
              {raidData.teamNameZh}{raidData.isLeaderHideout ? '总坛' : '前哨据点'}
            </h2>
            <div className="text-[10.5px] font-bold leading-snug text-[#0f9d8e]">
              {raidData.clearRewardZh ?? '精选携带物'} · {raidData.healNoteZh ?? '通关回复'}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          {laggingProgressCount > 0 && progressSyncTarget && onSyncProgressLevel && (
            <button
              type="button"
              disabled={busySync}
              onClick={onSyncProgressLevel}
              className="wf-btn wf-btn-cyan h-8 shrink-0 !rounded-lg px-2 text-[10.5px]"
            >
              同步Lv.{progressSyncTarget}
            </button>
          )}
          {readyEvoCount > 0 && onOpenEvoModal && (
            <button
              type="button"
              onClick={onOpenEvoModal}
              className="wf-btn wf-btn-gold h-8 shrink-0 !rounded-lg px-2 text-[10.5px]"
            >
              进化({readyEvoCount})
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPrep}
            className="wf-btn wf-btn-emerald h-8 shrink-0 !rounded-lg px-3 text-xs"
          >
            整备
          </button>
        </div>
      </div>

      {stepError && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/12 px-3 py-2 text-xs font-black text-[#be123c]">
          {stepError}
        </div>
      )}

      {/* Single Flat 3-Stage Raid Panel (Hairline dividers, zero stacked cards) */}
      <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
        {/* Step 1: Grunt Outpost */}
        <button
          type="button"
          disabled={gruntDefeated}
          onClick={() => setActiveStage('grunt')}
          className={`flex w-full items-center justify-between gap-3 py-3 text-left transition ${
            gruntDefeated ? 'opacity-65' : 'active:opacity-85'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <TrainerAvatar sprite={raidData.grunt.trainerSprite} alt={raidData.grunt.enemyName} variant="trainer" className="h-11 w-11" />
            <div className="min-w-0">
              <div className="truncate text-sm font-black text-[var(--wf-ink)]">{raidData.grunt.enemyName}</div>
              <div className="font-pixel-num text-[11px] font-bold text-[var(--wf-ink-muted)]">
                {raidData.grunt.enemyTeam.length} 只
                {raidData.grunt.rewardMoney > 0 ? ` · +₽${raidData.grunt.rewardMoney}` : ''}
              </div>
              {raidData.grunt.introZh && (
                <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  “{raidData.grunt.introZh}”
                </div>
              )}
            </div>
          </div>
          {gruntDefeated ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#14998c]" />
          ) : (
            <span className="wf-btn wf-btn-danger h-8 shrink-0 !rounded-lg px-3 text-xs">迎战</span>
          )}
        </button>

        {/* Step 2: Supply Box */}
        <button
          type="button"
          disabled={!gruntDefeated || supplyLooted || busyLoot}
          onClick={handleLootSupply}
          className={`flex w-full items-center justify-between gap-3 py-3 text-left transition ${
            !gruntDefeated || supplyLooted ? 'opacity-60' : 'active:opacity-85'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <ItemSprite itemKey={raidData.supplyBox.grantBall.id} className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-sm font-black text-[var(--wf-ink)]">
                <Gift className="h-3.5 w-3.5 text-[#e0760c]" />
                <span>{raidData.supplyBox.nameZh}</span>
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
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#14998c]" />
          ) : (
            <span className="wf-btn wf-btn-gold h-8 shrink-0 !rounded-lg px-3 text-xs">拾取</span>
          )}
        </button>

        {/* Step 3: Team Boss */}
        <button
          type="button"
          disabled={!gruntDefeated}
          onClick={() => setActiveStage('boss')}
          className={`flex w-full items-center justify-between gap-3 py-3 text-left transition ${
            !gruntDefeated ? 'opacity-60' : 'active:opacity-85'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <TrainerAvatar sprite={raidData.boss.trainerSprite} alt={raidData.boss.enemyName} variant="evil" className="h-12 w-12" />
            <div className="min-w-0">
              <div className="truncate text-sm font-black text-[var(--wf-ink)]">{raidData.boss.enemyName}</div>
              <div className="font-pixel-num text-[11px] font-bold text-[var(--wf-ink-muted)]">
                {raidData.boss.enemyTeam.length} 只
                {raidData.boss.specialtyType ? ` · ${getTypeZh(raidData.boss.specialtyType)}` : ''}
                {raidData.boss.weatherLabelZh ? ` · ${raidData.boss.weatherLabelZh}` : ''}
                {raidData.boss.rewardMoney > 0 ? ` · +₽${raidData.boss.rewardMoney}` : ''}
              </div>
              {raidData.boss.introZh && (
                <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  “{raidData.boss.introZh}”
                </div>
              )}
            </div>
          </div>
          {!gruntDefeated ? (
            <Lock className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
          ) : (
            <span className="wf-btn wf-btn-danger h-8 shrink-0 !rounded-lg px-3 text-xs">决战</span>
          )}
        </button>
      </div>
    </div>
  );
}
