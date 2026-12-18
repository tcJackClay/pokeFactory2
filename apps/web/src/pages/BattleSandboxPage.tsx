import { useEffect, useState, type ReactNode } from 'react';
import { createRogueMon } from '@rogue/battle-adapter/battle';
import type {
  BattleConfig,
  BattleKind,
  PlayerProfile,
  RogueMonInstance,
  RoomType,
  RunBag,
} from '@rogue/shared';
import { BattleArena, type BattleFinishPayload } from '../components/BattleArena';
import { resolveBattleBiome } from '../components/battleStageThemes';
import { PixelIcon } from '../components/PixelIcon';
import { battleAudio } from '../utils/battleAudio';

const WILD_POOL = ['zigzagoon', 'taillow', 'ralts', 'shroomish', 'aron', 'electrike', 'pikachu', 'eevee', 'gible'];
const TRAINER_POOL = ['kirlia', 'breloom', 'manectric', 'swellow', 'lairon', 'gabite'];
const BOSS_POOL = ['grotle', 'combusken', 'marshtomp', 'metang', 'absol', 'flygon'];

const DEFAULT_BAG: RunBag = {
  balls: {
    'poke-ball': 6,
    'great-ball': 3,
    'ultra-ball': 2,
    'master-ball': 1,
    'quick-ball': 2,
    'dusk-ball': 1,
    'timer-ball': 1,
  },
  heals: {
    potion: 3,
    'super-potion': 2,
    'hyper-potion': 1,
    'full-restore': 1,
    revive: 1,
    'max-ether': 1,
  },
  heldItems: {},
  tms: {},
};

function buildInitialParty(): RogueMonInstance[] {
  return [
    createRogueMon({ speciesId: 'treecko', level: 15 }),
    createRogueMon({ speciesId: 'torchic', level: 14 }),
    createRogueMon({ speciesId: 'mudkip', level: 14 }),
  ];
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

interface SandboxEncounter {
  id: number;
  titleBadge: string;
  roomType: RoomType;
  enemyTeam: RogueMonInstance[];
  config: BattleConfig;
}

interface BattleSandboxPageProps {
  profile: PlayerProfile | null;
  onProfileUpdated?: (profile: PlayerProfile) => void;
  onTopBarStatusChange?: (region: string, balls: number) => void;
  onRegisterTestControls?: (node: ReactNode) => void;
}

export function BattleSandboxPage({
  onTopBarStatusChange,
  onRegisterTestControls,
}: BattleSandboxPageProps) {
  const [party, setParty] = useState<RogueMonInstance[]>(() => buildInitialParty());
  const [bag, setBag] = useState<RunBag>(() => structuredClone(DEFAULT_BAG));
  const [doublesMode, setDoublesMode] = useState(false);
  const [levelCap, setLevelCap] = useState(25);
  const [battleIndex, setBattleIndex] = useState(1);

  const createEncounter = (
    kind: BattleKind,
    nextIdx: number,
    useDoubles: boolean,
    cap: number
  ): SandboxEncounter => {
    const avgLv = Math.max(
      10,
      Math.round(party.reduce((s, m) => s + m.level, 0) / Math.max(1, party.length))
    );
    const pool = kind === 'BOSS' ? BOSS_POOL : kind === 'TRAINER' ? TRAINER_POOL : WILD_POOL;
    const count = kind === 'BOSS' ? (useDoubles ? 4 : 3) : kind === 'TRAINER' ? 2 : useDoubles ? 2 : 1;
    const enemyTeam = Array.from({ length: count }, (_, idx) =>
      createRogueMon({
        speciesId: pickRandom(pool),
        level: Math.min(cap, Math.max(8, avgLv + (kind === 'BOSS' ? 1 : -1) + (idx === count - 1 ? 1 : 0))),
      })
    );
    const enemyName =
      kind === 'BOSS' ? '道馆馆主' : kind === 'TRAINER' ? '训练家' : '野生';
    const roomType: RoomType =
      kind === 'BOSS' ? 'BOSS' : kind === 'TRAINER' ? 'BATTLE_SIM' : 'ROUTE';

    return {
      id: nextIdx,
      titleBadge: `#${nextIdx} ${enemyName}`,
      roomType,
      enemyTeam,
      config: {
        kind,
        enemyName,
        levelCap: cap,
        doubles: useDoubles,
        expAll: true,
        trainerSprite: kind === 'BOSS' ? 'steven' : kind === 'TRAINER' ? 'ace-trainer' : undefined,
        specialtyType: kind === 'BOSS' ? 'Steel' : undefined,
      },
    };
  };

  const [encounter, setEncounter] = useState<SandboxEncounter>(() =>
    createEncounter('WILD', 1, false, 25)
  );

  const launchNext = (kind: BattleKind, overrideDoubles?: boolean) => {
    const nextIdx = battleIndex + 1;
    const useDoubles = overrideDoubles ?? doublesMode;
    setBattleIndex(nextIdx);
    setEncounter(createEncounter(kind, nextIdx, useDoubles, levelCap));
  };

  const handleHealAll = () => {
    battleAudio.playHeal();
    setParty((prev) =>
      prev.map((m) => ({
        ...m,
        currentHp: m.maxHp,
        status: '',
        moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
      }))
    );
    launchNext(encounter.config.kind);
  };

  const handleResetSandbox = () => {
    const freshParty = buildInitialParty();
    setParty(freshParty);
    setBag(structuredClone(DEFAULT_BAG));
    setLevelCap(25);
    const nextIdx = battleIndex + 1;
    setBattleIndex(nextIdx);
    setEncounter(createEncounter('WILD', nextIdx, doublesMode, 25));
  };

  const handleBattleFinish = (result: BattleFinishPayload) => {
    setParty(result.syncedParty);
    setBag(result.bag);

    const nextCap = result.outcome === 'WIN' && encounter.config.kind === 'BOSS' ? Math.min(100, levelCap + 10) : levelCap;
    setLevelCap(nextCap);
    const nextIdx = battleIndex + 1;
    setBattleIndex(nextIdx);
    setEncounter(createEncounter(encounter.config.kind, nextIdx, doublesMode, nextCap));
  };

  const biome = resolveBattleBiome(encounter.roomType, encounter.config.kind, encounter.config.specialtyType);
  const totalBalls = Object.values(bag.balls).reduce((s, n) => s + (n ?? 0), 0);

  useEffect(() => {
    onTopBarStatusChange?.(biome.labelZh, totalBalls);
  }, [biome.labelZh, totalBalls, onTopBarStatusChange]);

  useEffect(() => {
    if (!onRegisterTestControls) return;
    onRegisterTestControls(
      <div className="flex flex-col gap-2">
        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">模拟对战设置（仅本地演练）</div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => launchNext('WILD')}
            className={`wf-btn h-8 !rounded-lg text-[11px] ${
              encounter.config.kind === 'WILD' ? 'wf-btn-emerald' : 'wf-btn-slate'
            }`}
          >
            野生
          </button>
          <button
            type="button"
            onClick={() => launchNext('TRAINER')}
            className={`wf-btn h-8 !rounded-lg text-[11px] ${
              encounter.config.kind === 'TRAINER' ? 'wf-btn-cyan' : 'wf-btn-slate'
            }`}
          >
            训练家
          </button>
          <button
            type="button"
            onClick={() => launchNext('BOSS')}
            className={`wf-btn h-8 !rounded-lg text-[11px] ${
              encounter.config.kind === 'BOSS' ? 'wf-btn-gold' : 'wf-btn-slate'
            }`}
          >
            Boss
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !doublesMode;
              setDoublesMode(next);
              launchNext(encounter.config.kind, next);
            }}
            className={`wf-btn font-pixel-num h-8 !rounded-lg text-[11px] ${
              doublesMode ? 'wf-btn-cyan' : 'wf-btn-slate'
            }`}
          >
            {doublesMode ? '2v2' : '1v1'}
          </button>
          <button
            type="button"
            onClick={handleHealAll}
            className="wf-btn wf-btn-emerald h-8 gap-1 !rounded-lg text-[11px]"
          >
            <PixelIcon name="heart" className="h-3.5 w-3.5" />
            治疗
          </button>
          <button
            type="button"
            onClick={handleResetSandbox}
            className="wf-btn wf-btn-slate h-8 gap-1 !rounded-lg text-[11px]"
          >
            <PixelIcon name="reset" className="h-3.5 w-3.5" />
            重置
          </button>
        </div>
      </div>
    );
    return () => onRegisterTestControls(null);
  }, [encounter.config.kind, doublesMode, battleIndex, party]);

  return (
    <div className="relative flex h-full flex-col bg-[#0b0e17]">
      <div className="min-h-0 flex-1">
        <BattleArena
          key={encounter.id}
          roomType={encounter.roomType}
          initialParty={party}
          enemyTeam={encounter.enemyTeam}
          initialBag={bag}
          config={encounter.config}
          onBallCountChange={(count) => onTopBarStatusChange?.(biome.labelZh, count)}
          onFinish={handleBattleFinish}
        />
      </div>
    </div>
  );
}
