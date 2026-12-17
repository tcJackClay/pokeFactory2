import { useState } from 'react';
import { getSpeciesZh, getTypeZh } from '@rogue/assets';
import { getDexSpeciesById } from '@rogue/battle-adapter';
import { getMaxPartySize } from '@rogue/core';
import type { HoneyTreeData, RogueMonInstance, RunState } from '@rogue/shared';
import { Sparkles, Swords } from 'lucide-react';
import { BattleArena, type BattleFinishPayload } from './BattleArena';
import { PartyMonCard } from './PartyMonCard';
import { PixelIcon } from './PixelIcon';
import { PokemonSprite } from './PokemonSprite';
import {
  TACTICAL_INFO_BODY_CLASS,
  TacticalActionConsole,
  TacticalInfoCard,
  TacticalSceneShell,
  TacticalStageFrame,
  TacticalTabBar,
} from './TacticalSceneShell';
import { TypeBadge } from './TypeBadge';
import { resolveBattleBiome, triggerHaptic } from './battleStageThemes';
import { battleAudio } from '../utils/battleAudio';

const POKEBLOCK_TYPES = [
  'Grass',
  'Fire',
  'Water',
  'Electric',
  'Ice',
  'Fighting',
  'Psychic',
  'Dark',
  'Dragon',
  'Fairy',
] as const;

interface HoneyTreeViewProps {
  profileId: string;
  run: RunState;
  nodeId: string;
  honeyTree: HoneyTreeData;
  onRunUpdated: (run: RunState) => void;
  onOpenPrep: () => void;
  onFinishEncounter: (result: BattleFinishPayload) => void;
  onLeaveTree: () => void;
}

export function HoneyTreeView({
  profileId,
  run,
  nodeId,
  honeyTree,
  onRunUpdated,
  onOpenPrep,
  onFinishEncounter,
  onLeaveTree,
}: HoneyTreeViewProps) {
  const [tab, setTab] = useState<'encounter' | 'bait' | 'pokemon'>('encounter');
  const [currentMon, setCurrentMon] = useState<RogueMonInstance>(honeyTree.attractedMon);
  const [activeBaitTypes, setActiveBaitTypes] = useState<string[]>(() =>
    honeyTree.activeBaitTypes && honeyTree.activeBaitTypes.length > 0
      ? honeyTree.activeBaitTypes
      : honeyTree.activeBaitType
        ? [honeyTree.activeBaitType]
        : []
  );
  const [baitAppliedHere, setBaitAppliedHere] = useState(() =>
    Boolean(run.honeyBaitAttractedNodes?.includes(nodeId))
  );
  const [busy, setBusy] = useState(false);
  const [inBattle, setInBattle] = useState(false);
  const [logs, setLogs] = useState<string[]>(() => {
    const monName = getSpeciesZh(honeyTree.attractedMon.speciesId, honeyTree.attractedMon.name);
    const list = [`吸引野生 ${monName}`];
    const initTypes =
      honeyTree.activeBaitTypes && honeyTree.activeBaitTypes.length > 0
        ? honeyTree.activeBaitTypes
        : honeyTree.activeBaitType
          ? [honeyTree.activeBaitType]
          : [];
    if (initTypes.length > 0) {
      list.unshift(`生效诱饵：${initTypes.map((t) => getTypeZh(t)).join('/')}`);
    }
    return list;
  });

  const biome = resolveBattleBiome('HONEY_TREE', 'WILD');
  const dex = getDexSpeciesById(currentMon.speciesId);

  const handleSmearPokeblock = async (targetType: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/runs/${profileId}/honey-tree-bait`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId,
          targetType,
          attractNow: !baitAppliedHere,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        run?: RunState;
        attractedMon?: RogueMonInstance;
        activeBaitTypes?: string[];
      };
      if (!res.ok || !data.run) return;
      triggerHaptic(14);
      battleAudio.playHeal();
      onRunUpdated(data.run);
      const nextTypes = data.activeBaitTypes ?? [targetType];
      setActiveBaitTypes(nextTypes);
      setBaitAppliedHere(true);
      if (data.attractedMon) {
        setCurrentMon(data.attractedMon);
        const name = getSpeciesZh(data.attractedMon.speciesId, data.attractedMon.name);
        setLogs((prev) => [...prev, `涂抹${getTypeZh(targetType)}方块 · 吸引 ${name}`]);
        setTab('encounter');
      } else {
        setLogs((prev) => [...prev, `叠加诱饵：${nextTypes.map((t) => getTypeZh(t)).join('/')}`]);
      }
    } finally {
      setBusy(false);
    }
  };

  if (inBattle) {
    return (
      <BattleArena
        roomType="HONEY_TREE"
        initialParty={run.party}
        enemyTeam={[currentMon]}
        initialBag={run.bag}
        config={{
          kind: 'WILD',
          enemyName: `野生 ${getSpeciesZh(currentMon.speciesId, currentMon.name)}`,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          stage: run.stage,
          difficulty: run.difficulty,
          speciesCatchCounts: run.speciesCatchCounts,
          overLevel: Boolean(run.configLab?.overLevel),
          evGain: run.configLab?.evGain ?? true,
          doubles: false,
          releaseFainted: Boolean(run.configLab?.releaseOnFaint),
          maxPartySize: getMaxPartySize(run.activeCurses),
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          enabledGimmicks: run.enabledGimmicks,
          wildCaptureBonusMult: run.wildCaptureBonusMult,
          battleSeed: `${run.seed}-${nodeId}-honey-${currentMon.speciesId}`,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={onFinishEncounter}
      />
    );
  }

  return (
    <TacticalSceneShell
      stage={
        <TacticalStageFrame bgImage={biome.bgImage} bgAlt={biome.labelZh} biomeId={biome.id}>
          <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 pt-2">
            <span className="truncate rounded-md border border-amber-300/40 bg-slate-950/75 px-2 py-0.5 text-[10.5px] font-bold text-amber-200 shadow">
              甜蜜树{activeBaitTypes.length > 0 ? ` · ${activeBaitTypes.map((t) => getTypeZh(t)).join('/')}` : ''}
            </span>
            <button
              type="button"
              onClick={onOpenPrep}
              className="rounded-md border border-emerald-400/45 bg-slate-950/80 px-2 py-0.5 text-[10.5px] font-bold text-emerald-300 shadow active:scale-95"
            >
              整备
            </button>
          </div>

          <div className="relative z-10 flex flex-1 flex-col items-center justify-center pb-2">
            <button
              type="button"
              onClick={() => setInBattle(true)}
              className="group flex flex-col items-center transition-transform hover:scale-105 active:scale-95"
            >
              <PokemonSprite
                speciesId={currentMon.speciesId}
                dexNum={currentMon.dexNum}
                shiny={currentMon.shiny}
                variant="sky-gen9"
                className="animate-sprite-idle h-28 w-28 object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.6)]"
              />
              <span className="font-pixel-num -mt-1 flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-[#0d121d]/85 px-3 py-1 text-[11px] font-extrabold text-amber-200 shadow-lg">
                <span>
                  {currentMon.shiny ? '★ ' : ''}
                  {getSpeciesZh(currentMon.speciesId, currentMon.name)} Lv.{currentMon.level}
                </span>
              </span>
            </button>
          </div>
        </TacticalStageFrame>
      }
      infoPanel={
        <TacticalInfoCard
          header={
            <div className="flex items-center justify-between border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-3 py-1.5 text-[11px] font-bold">
              <span className="text-[var(--ui-text)]">甜蜜树情报</span>
              <span className="flex items-center gap-1 text-[10.5px] font-semibold text-amber-500">
                {activeBaitTypes.length > 0
                  ? activeBaitTypes.map((t) => <TypeBadge key={t} type={t} size="xs" />)
                  : '可涂抹 1~3 种方块'}
              </span>
            </div>
          }
        >
          <div className={`${TACTICAL_INFO_BODY_CLASS} px-3 py-2 text-[11px] font-medium leading-relaxed`}>
            {logs.map((line, idx) => (
              <div key={idx} className="border-l-2 border-amber-400/70 py-0.5 pl-2 text-[var(--ui-text-secondary)]">
                {line}
              </div>
            ))}
          </div>
        </TacticalInfoCard>
      }
      console={
        <TacticalActionConsole
          tabBar={
            <TacticalTabBar>
              <button
                type="button"
                aria-pressed={tab === 'encounter'}
                onClick={() => setTab('encounter')}
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                  tab === 'encounter'
                    ? 'border-b-2 border-[#ff9421] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-ink-muted)]'
                }`}
              >
                <Swords className="h-3.5 w-3.5" />
                遭遇
              </button>
              <button
                type="button"
                aria-pressed={tab === 'bait'}
                onClick={() => setTab('bait')}
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                  tab === 'bait'
                    ? 'border-b-2 border-[#1fc3b3] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-ink-muted)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                方块
              </button>
              <button
                type="button"
                aria-pressed={tab === 'pokemon'}
                onClick={() => setTab('pokemon')}
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                  tab === 'pokemon'
                    ? 'border-b-2 border-[#0ea5e9] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-ink-muted)]'
                }`}
              >
                <PixelIcon name="swap" className="h-4 w-4" />
                宝可梦
              </button>
              <button
                type="button"
                onClick={onLeaveTree}
                className="wf-btn wf-btn-emerald h-9 !rounded-lg gap-1 text-xs"
              >
                离开 »
              </button>
            </TacticalTabBar>
          }
        >
          {tab === 'encounter' && (
            <div className="flex flex-col gap-2">
              <div className="wf-panel flex items-center justify-between gap-3 p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PokemonSprite
                    speciesId={currentMon.speciesId}
                    dexNum={currentMon.dexNum}
                    shiny={currentMon.shiny}
                    variant="sky-gen9"
                    className="h-12 w-12 shrink-0 object-contain"
                  />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate text-sm font-black text-[var(--wf-ink)]">
                        {currentMon.shiny ? '★ ' : ''}
                        {getSpeciesZh(currentMon.speciesId, currentMon.name)}
                      </span>
                      <span className="font-pixel-num text-xs font-black text-[#e0760c]">
                        Lv.{currentMon.level}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {(dex?.types ?? []).map((t) => (
                        <TypeBadge key={t} type={t} size="xs" />
                      ))}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInBattle(true)}
                  className="wf-btn wf-btn-gold h-10 shrink-0 px-4 text-xs"
                >
                  遭遇
                </button>
              </div>
              <button
                type="button"
                onClick={() => setTab('bait')}
                className="wf-btn wf-btn-slate h-10 w-full justify-between px-3 text-xs"
              >
                <span>涂抹属性方块</span>
                <span className="text-[#e0760c]">切换 →</span>
              </button>
            </div>
          )}

          {tab === 'bait' && (
            <div className="grid grid-cols-5 gap-1.5">
              {POKEBLOCK_TYPES.map((tp) => {
                const selected = activeBaitTypes.includes(tp);
                return (
                  <button
                    key={tp}
                    type="button"
                    disabled={busy}
                    onClick={() => handleSmearPokeblock(tp)}
                    className={`wf-btn h-10 !rounded-xl text-xs ${
                      selected ? 'wf-btn-gold' : 'wf-btn-slate'
                    }`}
                  >
                    {getTypeZh(tp)}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'pokemon' && (
            <div className="grid grid-cols-2 gap-2">
              {run.party.map((m, idx) => {
                const isLead = idx === 0;
                const fainted = m.currentHp <= 0;
                return (
                  <PartyMonCard
                    key={m.uid}
                    speciesId={m.speciesId}
                    name={m.name}
                    dexNum={m.dexNum}
                    shiny={m.shiny}
                    level={m.level}
                    hp={m.currentHp}
                    maxHp={m.maxHp}
                    item={m.item}
                    status={m.status}
                    highlighted={isLead}
                    fainted={fainted}
                    disabled={isLead || fainted || busy}
                    onClick={async () => {
                      if (isLead || fainted || busy) return;
                      setBusy(true);
                      try {
                        const res = await fetch(`/api/runs/${profileId}/reorder-party`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ fromIndex: idx, toIndex: 0 }),
                        });
                        const data = (await res.json()) as { run?: RunState };
                        if (res.ok && data.run) {
                          battleAudio.playHeal();
                          onRunUpdated(data.run);
                        }
                      } finally {
                        setBusy(false);
                      }
                    }}
                    badge={
                      isLead ? (
                        <span className="font-sans font-bold text-emerald-500">★ 首发</span>
                      ) : fainted ? (
                        <span className="font-sans font-bold text-rose-500">濒死</span>
                      ) : (
                        <span className="font-sans text-[9px]">设为首发</span>
                      )
                    }
                  />
                );
              })}
            </div>
          )}
        </TacticalActionConsole>
      }
    />
  );
}
