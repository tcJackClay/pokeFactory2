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
  const [activeBait, setActiveBait] = useState<string | undefined>(honeyTree.activeBaitType);
  const [baitAppliedHere, setBaitAppliedHere] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inBattle, setInBattle] = useState(false);
  const [logs, setLogs] = useState<string[]>(() => {
    const monName = getSpeciesZh(honeyTree.attractedMon.speciesId, honeyTree.attractedMon.name);
    const list = [`甜蜜树散发出浓郁香气，野生 ${monName} 被吸引了过来。`];
    if (honeyTree.activeBaitType) {
      list.unshift(`上次涂抹的 ${getTypeZh(honeyTree.activeBaitType)}系宝可方块正在生效。`);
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
      };
      if (!res.ok || !data.run) return;
      triggerHaptic(14);
      battleAudio.playHeal();
      onRunUpdated(data.run);
      setActiveBait(targetType);
      setBaitAppliedHere(true);
      if (data.attractedMon) {
        setCurrentMon(data.attractedMon);
        const name = getSpeciesZh(data.attractedMon.speciesId, data.attractedMon.name);
        setLogs((prev) => [
          ...prev,
          `涂抹 ${getTypeZh(targetType)}系宝可方块，吸引来野生 ${name}（下次甜蜜树同样生效）。`,
        ]);
        setTab('encounter');
      } else {
        setLogs((prev) => [
          ...prev,
          `已为下次甜蜜树预涂 ${getTypeZh(targetType)}系宝可方块。`,
        ]);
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
          overLevel: Boolean(run.configLab?.overLevel),
          doubles: false,
          maxPartySize: getMaxPartySize(run.activeCurses),
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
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
              甜蜜树{activeBait ? ` · ${getTypeZh(activeBait)}诱饵` : ''}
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
              <span className="text-[10.5px] font-semibold text-amber-500">
                {activeBait ? `当前方块：${getTypeZh(activeBait)}系` : '可涂抹宝可方块'}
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
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition ${
                  tab === 'encounter'
                    ? 'border-b-2 border-amber-400 bg-[var(--ui-surface-raised)] text-[var(--ui-text)] shadow-sm'
                    : 'text-[var(--ui-text-muted)]'
                }`}
              >
                <Swords className="h-3.5 w-3.5" />
                遭遇
              </button>
              <button
                type="button"
                aria-pressed={tab === 'bait'}
                onClick={() => setTab('bait')}
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition ${
                  tab === 'bait'
                    ? 'border-b-2 border-emerald-400 bg-[var(--ui-surface-raised)] text-[var(--ui-text)] shadow-sm'
                    : 'text-[var(--ui-text-muted)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                方块
              </button>
              <button
                type="button"
                aria-pressed={tab === 'pokemon'}
                onClick={() => setTab('pokemon')}
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-bold transition ${
                  tab === 'pokemon'
                    ? 'border-b-2 border-sky-400 bg-[var(--ui-surface-raised)] text-[var(--ui-text)] shadow-sm'
                    : 'text-[var(--ui-text-muted)]'
                }`}
              >
                <PixelIcon name="swap" className="h-4 w-4" />
                宝可梦
              </button>
              <button
                type="button"
                onClick={onLeaveTree}
                className="theme-keep-dark flex h-9 items-center justify-center gap-1 rounded-lg bg-emerald-500 text-xs font-black text-slate-950 shadow-sm active:opacity-90"
              >
                离开 »
              </button>
            </TacticalTabBar>
          }
        >
          {tab === 'encounter' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-inset)]">
                    <PokemonSprite
                      speciesId={currentMon.speciesId}
                      dexNum={currentMon.dexNum}
                      shiny={currentMon.shiny}
                      variant="sky-gen9"
                      className="h-11 w-11 object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate text-sm font-black text-[var(--ui-text)]">
                        {currentMon.shiny ? '★ ' : ''}
                        {getSpeciesZh(currentMon.speciesId, currentMon.name)}
                      </span>
                      <span className="font-pixel-num text-xs font-bold text-amber-500">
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
                  className="theme-keep-dark h-10 shrink-0 rounded-xl border-b-[3px] border-rose-800 bg-[var(--ui-accent)] px-4 text-xs font-black text-white shadow active:translate-y-[1px] active:border-b"
                >
                  发起遭遇
                </button>
              </div>
              <button
                type="button"
                onClick={() => setTab('bait')}
                className="flex items-center justify-between rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2.5 text-left text-xs font-bold text-[var(--ui-text)] active:opacity-85"
              >
                <span>涂抹属性宝可方块（吸引指定属性）</span>
                <span className="text-amber-500">选择属性 →</span>
              </button>
            </div>
          )}

          {tab === 'bait' && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-5 gap-1.5">
                {POKEBLOCK_TYPES.map((tp) => {
                  const selected = activeBait === tp;
                  return (
                    <button
                      key={tp}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSmearPokeblock(tp)}
                      className={`flex h-10 items-center justify-center rounded-xl border text-xs font-bold transition active:scale-95 disabled:opacity-45 ${
                        selected
                          ? 'border-amber-400 bg-amber-500/20 text-amber-500'
                          : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text)]'
                      }`}
                    >
                      {getTypeZh(tp)}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[var(--ui-text-muted)]">
                首次涂抹立即重随当前甜蜜树精灵，同时影响下一棵甜蜜树的吸引属性。
              </p>
            </div>
          )}

          {tab === 'pokemon' && (
            <div className="grid grid-cols-2 gap-2">
              {run.party.map((m, idx) => (
                <PartyMonCard
                  key={m.uid}
                  speciesId={m.speciesId}
                  name={m.name}
                  dexNum={m.dexNum}
                  shiny={m.shiny}
                  level={m.level}
                  hp={m.currentHp}
                  maxHp={m.maxHp}
                  highlighted={idx === 0}
                  fainted={m.currentHp <= 0}
                  disabled
                  badge={
                    idx === 0 ? (
                      <span className="font-sans font-bold text-emerald-500">★ 首发</span>
                    ) : m.currentHp <= 0 ? (
                      <span className="font-sans font-bold text-rose-500">濒死</span>
                    ) : null
                  }
                />
              ))}
            </div>
          )}
        </TacticalActionConsole>
      }
    />
  );
}
