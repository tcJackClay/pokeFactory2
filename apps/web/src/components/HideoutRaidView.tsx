import { useState } from 'react';
import { getTypeZh } from '@rogue/assets';
import { getMaxPartySize } from '@rogue/core';
import type { FallenMonRecord, HideoutRaidData, RunBag, RunState } from '@rogue/shared';
import { CheckCircle2, Gift, Lock, Skull } from 'lucide-react';
import { BattleArena, type BattleFinishPayload } from './BattleArena';
import { ItemSprite } from './ItemSprite';
import { TrainerAvatar } from './TrainerAvatar';
import { battleAudio } from '../utils/battleAudio';

interface HideoutRaidViewProps {
  run: RunState;
  raidData: HideoutRaidData;
  onSyncSubStep: (payload: {
    outcome: 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED' | 'LOOT';
    party: RunState['party'];
    bag: RunBag;
    moneyDelta: number;
  }) => Promise<FallenMonRecord[]>;
  onFinishBoss: (result: BattleFinishPayload) => void;
  onOpenPrep: () => void;
}

export function HideoutRaidView({
  run,
  raidData,
  onSyncSubStep,
  onFinishBoss,
  onOpenPrep,
}: HideoutRaidViewProps) {
  const [gruntDefeated, setGruntDefeated] = useState(false);
  const [supplyLooted, setSupplyLooted] = useState(false);
  const [activeStage, setActiveStage] = useState<'hub' | 'grunt' | 'boss'>('hub');
  const [busyLoot, setBusyLoot] = useState(false);

  const handleLootSupply = async () => {
    if (!gruntDefeated || supplyLooted || busyLoot) return;
    setBusyLoot(true);
    try {
      const nextBag = structuredClone(run.bag);
      const bKey = raidData.supplyBox.grantBall.id;
      const hKey = raidData.supplyBox.grantHeal.id;
      nextBag.balls[bKey] = (nextBag.balls[bKey] ?? 0) + raidData.supplyBox.grantBall.count;
      nextBag.heals[hKey] = (nextBag.heals[hKey] ?? 0) + raidData.supplyBox.grantHeal.count;
      battleAudio.playHeal();
      await onSyncSubStep({
        outcome: 'LOOT',
        party: run.party,
        bag: nextBag,
        moneyDelta: 0,
      });
      setSupplyLooted(true);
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
          overLevel: Boolean(run.configLab?.overLevel),
          doubles: raidData.grunt.doubles && run.party.filter((m) => m.currentHp > 0).length >= 2,
          maxPartySize: getMaxPartySize(run.activeCurses),
          trainerSprite: raidData.grunt.trainerSprite,
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={async (result) => {
          await onSyncSubStep({
            outcome: result.outcome,
            party: result.syncedParty,
            bag: result.bag,
            moneyDelta: result.moneyReward + (result.outcome === 'WIN' ? raidData.grunt.rewardMoney : 0),
          });
          if (result.outcome === 'WIN') setGruntDefeated(true);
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
          overLevel: Boolean(run.configLab?.overLevel),
          doubles: raidData.boss.doubles && run.party.filter((m) => m.currentHp > 0).length >= 2,
          maxPartySize: getMaxPartySize(run.activeCurses),
          trainerSprite: raidData.boss.trainerSprite,
          specialtyType: raidData.boss.specialtyType,
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={(result) =>
          onFinishBoss({
            ...result,
            moneyReward: result.moneyReward + (result.outcome === 'WIN' ? raidData.boss.rewardMoney : 0),
          })
        }
      />
    );
  }

  return (
    <div className="flex h-full flex-col gap-3.5 overflow-y-auto bg-[var(--ui-canvas)] p-4 text-[var(--ui-text)]">
      <div className="rounded-2xl border border-rose-500/45 bg-[var(--ui-surface)] p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500 ring-1 ring-rose-500/35">
              <Skull className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[var(--ui-text)]">{raidData.teamNameZh}据点</h2>
              <p className="text-[11px] text-[var(--ui-text-muted)]">前哨战 → 补给箱 → 首领决战（战后恢复 50% HP）</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPrep}
            className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-500"
          >
            整备
          </button>
        </div>
      </div>

      {/* Step 1: Grunt Outpost */}
      <button
        type="button"
        disabled={gruntDefeated}
        onClick={() => setActiveStage('grunt')}
        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
          gruntDefeated
            ? 'border-emerald-500/35 bg-emerald-500/10 opacity-70'
            : 'border-rose-500/45 bg-[var(--ui-surface)] active:scale-[0.99]'
        }`}
      >
        <div className="flex items-center gap-3">
          <TrainerAvatar sprite={raidData.grunt.trainerSprite} alt={raidData.grunt.enemyName} variant="trainer" className="h-11 w-11" />
          <div>
            <div className="text-[10px] font-bold text-rose-500">阶段 1 · 前哨拦截</div>
            <div className="text-sm font-extrabold text-[var(--ui-text)]">{raidData.grunt.enemyName}</div>
            <div className="text-[11px] text-[var(--ui-text-muted)]">
              {raidData.grunt.enemyTeam.length} 只 · +₽{raidData.grunt.rewardMoney}
            </div>
          </div>
        </div>
        {gruntDefeated ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
        ) : (
          <span className="theme-keep-dark shrink-0 rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-black text-white">
            迎战
          </span>
        )}
      </button>

      {/* Step 2: Supply Box */}
      <button
        type="button"
        disabled={!gruntDefeated || supplyLooted || busyLoot}
        onClick={handleLootSupply}
        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
          supplyLooted
            ? 'border-emerald-500/35 bg-emerald-500/10 opacity-70'
            : gruntDefeated
              ? 'border-amber-500/45 bg-[var(--ui-surface)] active:scale-[0.99]'
              : 'border-[var(--ui-border)] bg-[var(--ui-surface-inset)] opacity-55'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15">
            <ItemSprite itemKey={raidData.supplyBox.grantBall.id} className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-1 text-[10px] font-bold text-amber-500">
              <Gift className="h-3 w-3" />
              阶段 2 · 军需补给
            </div>
            <div className="text-sm font-extrabold text-[var(--ui-text)]">{raidData.supplyBox.nameZh}</div>
            <div className="text-[11px] text-[var(--ui-text-muted)]">高级球 ×2、厉害伤药 ×1</div>
          </div>
        </div>
        {!gruntDefeated ? (
          <Lock className="h-4 w-4 shrink-0 text-[var(--ui-text-muted)]" />
        ) : supplyLooted ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
        ) : (
          <span className="theme-keep-dark shrink-0 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950">
            拾取
          </span>
        )}
      </button>

      {/* Step 3: Team Boss */}
      <button
        type="button"
        disabled={!gruntDefeated}
        onClick={() => setActiveStage('boss')}
        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
          gruntDefeated
            ? 'border-rose-500/60 bg-[var(--ui-surface)] active:scale-[0.99]'
            : 'border-[var(--ui-border)] bg-[var(--ui-surface-inset)] opacity-55'
        }`}
      >
        <div className="flex items-center gap-3">
          <TrainerAvatar sprite={raidData.boss.trainerSprite} alt={raidData.boss.enemyName} variant="evil" className="h-12 w-12" />
          <div>
            <div className="text-[10px] font-bold text-amber-500">阶段 3 · 首领决战</div>
            <div className="text-sm font-black text-[var(--ui-text)]">{raidData.boss.enemyName}</div>
            <div className="text-[11px] text-[var(--ui-text-secondary)]">
              {raidData.boss.enemyTeam.length} 只
              {raidData.boss.specialtyType ? ` · ${getTypeZh(raidData.boss.specialtyType)}系` : ''}
              {' · '}+₽{raidData.boss.rewardMoney} + 随机携带物
            </div>
          </div>
        </div>
        {!gruntDefeated ? (
          <Lock className="h-4 w-4 shrink-0 text-[var(--ui-text-muted)]" />
        ) : (
          <span className="theme-keep-dark shrink-0 rounded-xl bg-[var(--ui-accent)] px-3 py-1.5 text-xs font-black text-white">
            决战
          </span>
        )}
      </button>
    </div>
  );
}
