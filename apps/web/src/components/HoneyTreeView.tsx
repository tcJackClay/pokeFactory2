import { useEffect, useMemo, useRef, useState } from 'react';
import { getSpeciesZh, getTypeZh } from '@rogue/assets/client';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import { countHoneyTreeMatchingSpecies } from '@rogue/battle-adapter/encounters';
import { getHeldItemZh, getMaxPartySize, getPlayerBattleExpCap } from '@rogue/core';
import { count, type HoneyTreeData, type RogueMonInstance, type RunState } from '@rogue/shared';
import { validHoneyTree } from '../utils/roomValidation';
import { Sparkles, Swords } from 'lucide-react';
import { BattleArena, type BattleFinishPayload } from './BattleArena';
import { BattleActionIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { PartyMonCard } from './PartyMonCard';
import type { PrepTab } from './PartyPrepDrawer';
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
  TacticalTabBar,
} from './TacticalSceneShell';
import { TypeBadge } from './TypeBadge';
import { UniqueBadge } from './UniqueBadge';
import { resolveBattleBiome, triggerHaptic } from './battleStageThemes';
import { NoticeBar } from './WfUi';
import { getCachedAiConfig } from '../utils/aiConfigClient';
import { battleAudio } from '../utils/battleAudio';
import type { SaveRoomStep } from '../utils/runRecovery';
import { progressUi } from '../data/uiStrings';
import { useBattleEntry } from './BattleEntry';

const ALL_18_TYPES = [
  'Normal',
  'Fire',
  'Water',
  'Grass',
  'Electric',
  'Ice',
  'Fighting',
  'Poison',
  'Ground',
  'Flying',
  'Psychic',
  'Bug',
  'Rock',
  'Ghost',
  'Dragon',
  'Dark',
  'Steel',
  'Fairy',
] as const;

interface HoneyTreeViewProps {
  profileId: string;
  saveRoomStep: SaveRoomStep;
  run: RunState;
  nodeId: string;
  honeyTree: HoneyTreeData;
  caughtSpeciesIds?: string[];
  busyNodeAction?: boolean;
  onRunUpdated: (run: RunState) => void;
  onOpenPrep: () => void;
  onOpenPrepForMon?: (monUid: string, tab?: PrepTab) => void;
  prepBadgeCount?: number;
  onFinishEncounter: (result: BattleFinishPayload, wildSpeciesId?: string) => Promise<boolean>;
  onLeaveTree: () => void;
}

export function HoneyTreeView({
  profileId,
  saveRoomStep,
  run,
  nodeId,
  honeyTree,
  caughtSpeciesIds,
  busyNodeAction = false,
  onRunUpdated,
  onOpenPrep,
  onOpenPrepForMon,
  prepBadgeCount = 0,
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
    Boolean(honeyTree.usedPaidBait || run.honeyBaitAttractedNodes?.includes(nodeId))
  );
  const [selectedBaitTypes, setSelectedBaitTypes] = useState<string[]>(() =>
    honeyTree.activeBaitTypes && honeyTree.activeBaitTypes.length > 0 ? honeyTree.activeBaitTypes : []
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inBattle, setInBattle] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!confirmLeave) return;
    const t = window.setTimeout(() => setConfirmLeave(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmLeave]);

  useEffect(() => {
    setConfirmLeave(false);
  }, [tab]);
  const battleEntry = useBattleEntry(run, `${nodeId}:${currentMon.uid}`, busyNodeAction || busy || inBattle);
  const singleCost = honeyTree.singleCost ?? 600;
  const dualCost = honeyTree.dualCost ?? 1200;
  const currentBaitCost = selectedBaitTypes.length >= 2 ? dualCost : selectedBaitTypes.length === 1 ? singleCost : 0;
  const matchPreview = useMemo(
    () => countHoneyTreeMatchingSpecies(run.pokedexVariant, run.stage, selectedBaitTypes),
    [run.pokedexVariant, run.stage, selectedBaitTypes]
  );

  const [logs, setLogs] = useState<string[]>(() => {
    const monName = getSpeciesZh(honeyTree.attractedMon.speciesId, honeyTree.attractedMon.name);
    const list = [`吸引野生 ${monName}`];
    if (honeyTree.usedPaidBait && honeyTree.activeBaitTypes && honeyTree.activeBaitTypes.length > 0) {
      list.unshift(`精准方块生效：${honeyTree.activeBaitTypes.map((t) => getTypeZh(t)).join('+')} · 保底 3V 携物`);
    }
    return list;
  });

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs.length]);

  const biome = resolveBattleBiome('HONEY_TREE', 'WILD');
  const dex = getDexSpeciesById(currentMon.speciesId);

  const toggleTypeSelection = (tp: string) => {
    if (baitAppliedHere || busy) return;
    setErrorMsg(null);
    setSelectedBaitTypes((prev) => {
      if (prev.includes(tp)) return prev.filter((x) => x !== tp);
      if (prev.length >= 2) return [prev[1], tp];
      return [...prev, tp];
    });
  };

  const handleConfirmPaidBait = async () => {
    if (busy || baitAppliedHere || selectedBaitTypes.length === 0) return;
    if (run.money < currentBaitCost) {
      setErrorMsg(`资金不足，需 ₽${currentBaitCost}`);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const data = await saveRoomStep<{
        run: RunState;
        attractedMon: RogueMonInstance;
        activeBaitTypes?: string[];
        cost?: number;
      }>('honey-tree-bait', { nodeId, targetTypes: selectedBaitTypes },
        value => value.run.activeNodeId === nodeId && validHoneyTree(value) &&
          (value.cost == null || count(value.cost)) &&
          value.run.honeyTreeEncounterByNode?.[nodeId]?.mon.uid === value.attractedMon.uid);
      triggerHaptic(16);
      battleAudio.playHeal();
      onRunUpdated(data.run);
      const nextTypes = data.activeBaitTypes ?? selectedBaitTypes;
      setActiveBaitTypes(nextTypes);
      setBaitAppliedHere(true);
      setCurrentMon(data.attractedMon);
      const name = getSpeciesZh(data.attractedMon.speciesId, data.attractedMon.name);
      setLogs((prev) => [
        ...prev,
        `花费 ₽${data.cost ?? currentBaitCost} 涂抹${nextTypes.map((t) => getTypeZh(t)).join('+')}方块 → 吸引 ${data.attractedMon?.shiny ? '闪光 ' : ''}${name}`,
      ]);
      setTab('encounter');
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : progressUi.baitError);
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
          softLevelCap: getPlayerBattleExpCap(run),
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
          battleSeed: `${run.seed}-${nodeId}-honey-${currentMon.speciesId}`,
          expAll: run.configLab?.expAll ?? true,
          patchMode: Boolean(run.patchMode),
        }}
        onFinish={(result) => onFinishEncounter(result, currentMon.speciesId)}
      />
    );
  }

  return (
    <TacticalSceneShell
      stage={
        <TacticalStageFrame bgImage={biome.bgImage} bgAlt={biome.labelZh} biomeId={biome.id}>
          <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 pt-2">
            <span className="inline-flex h-6 items-center truncate rounded-md border border-amber-300/40 bg-slate-950/75 px-2 text-[10.5px] font-bold text-amber-200 shadow">
              甜蜜树
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <RunCharmsCursesTrigger
                activeCharms={run.activeCharms}
                activeCurses={run.activeCurses}
                variant="overlay"
              />
              <PrepTriggerButton
                variant="overlay"
                badgeCount={prepBadgeCount}
                onClick={onOpenPrep}
              />
            </div>
          </div>

          <div className="relative z-10 flex flex-1 flex-col items-center justify-center pb-2">
            <button
              type="button"
              onClick={() => battleEntry.request(() => setInBattle(true))}
              className="group flex flex-col items-center transition-transform hover:scale-105 active:scale-95"
            >
              <PokemonSprite
                speciesId={currentMon.speciesId}
                dexNum={currentMon.dexNum}
                shiny={currentMon.shiny}
                costumeId={currentMon.uniqueMeta?.exoticTemplateId}
                variant="sky-gen9"
                className="animate-sprite-idle h-[clamp(84px,14dvh,112px)] w-[clamp(84px,14dvh,112px)] object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.6)]"
              />
              <span className="font-pixel-num -mt-1 flex items-center gap-1 rounded-full border border-amber-300/60 bg-[#0d121d]/85 px-3 py-1 text-[11px] font-extrabold text-amber-200 shadow-lg">
                {currentMon.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                {currentMon.uniqueMeta && <UniqueBadge rarity={currentMon.uniqueMeta.rarity} iconOnly compact />}
                <span>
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
              <span className="text-[var(--ui-text)]">情报</span>
              {activeBaitTypes.length > 0 && (
                <span className="flex items-center gap-1 text-[10.5px] font-semibold text-amber-500">
                  {activeBaitTypes.map((t) => <TypeBadge key={t} type={t} size="xs" iconOnly />)}
                </span>
              )}
            </div>
          }
        >
          <div className={`${TACTICAL_INFO_BODY_CLASS} px-3 py-2 text-[11px] font-medium leading-relaxed`}>
            {logs.map((line, idx) => (
              <div key={idx} className="border-l-2 border-amber-400/70 py-0.5 pl-2 text-[var(--ui-text-secondary)]">
                {line}
              </div>
            ))}
            <div ref={logEndRef} />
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
                className={`flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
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
                className={`flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                  tab === 'bait'
                    ? 'border-b-2 border-[color:var(--skin-accent)] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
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
                className={`flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                  tab === 'pokemon'
                    ? 'border-b-2 border-[#0ea5e9] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-ink-muted)]'
                }`}
              >
                <BattleActionIcon kind="party" className="h-4 w-4" />
                宝可梦
              </button>
              <button
                type="button"
                disabled={busy || busyNodeAction}
                onClick={() => {
                  if (!confirmLeave) {
                    setConfirmLeave(true);
                    return;
                  }
                  setConfirmLeave(false);
                  onLeaveTree();
                }}
                className={`wf-btn h-8 !rounded-lg gap-1 text-xs disabled:opacity-50 ${
                  confirmLeave ? 'wf-btn-danger' : 'wf-btn-emerald'
                }`}
              >
                {confirmLeave ? '确认离开' : '离开 »'}
              </button>
            </TacticalTabBar>
          }
        >
          {errorMsg && (
            <div className="mb-2">
              <NoticeBar tone="error" variant="inline" onDismiss={() => setErrorMsg(null)}>
                {errorMsg}
              </NoticeBar>
            </div>
          )}
          {tab === 'encounter' && (
            <div className="flex flex-col gap-2">
              <div className="wf-panel flex items-center justify-between gap-3 p-3">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {(dex?.types ?? []).map((t) => (
                    <TypeBadge key={t} type={t} size="xs" iconOnly />
                  ))}
                  {currentMon.item && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-black text-[#c2410c] dark:text-[#fbbf24]">
                      <ItemSprite itemKey={currentMon.item} className="h-4 w-4" />
                      {getHeldItemZh(currentMon.item)}
                    </span>
                  )}
                  {baitAppliedHere && (
                    <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-black text-[#b45309] dark:text-[#fbbf24]">
                      保底 3V
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy || busyNodeAction}
                  onClick={() => battleEntry.request(() => setInBattle(true))}
                  className="wf-btn wf-btn-gold h-10 shrink-0 px-4 text-xs disabled:opacity-50"
                >
                  开战
                </button>
              </div>
              {!baitAppliedHere && (
                <button
                  type="button"
                  onClick={() => setTab('bait')}
                  className="wf-btn wf-btn-slate h-10 w-full justify-between px-3 text-xs"
                >
                  <span>精准涂抹 · 保底 3V 携物</span>
                  <span className="font-pixel-num text-[#c2410c] dark:text-[#fbbf24]">₽{singleCost}/{dualCost} →</span>
                </button>
              )}
            </div>
          )}

          {tab === 'bait' && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-6 gap-1">
                {ALL_18_TYPES.map((tp) => {
                  const selected = selectedBaitTypes.includes(tp);
                  return (
                    <button
                      key={tp}
                      type="button"
                      disabled={busy || baitAppliedHere}
                      onClick={() => toggleTypeSelection(tp)}
                      className={`wf-btn h-9 !rounded-lg px-1 text-[11px] disabled:opacity-55 ${
                        selected ? 'wf-btn-gold' : 'wf-btn-slate'
                      }`}
                    >
                      {getTypeZh(tp)}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="min-w-0 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  {baitAppliedHere ? (
                    <span className="text-[color:var(--skin-accent-strong)]">本树已完成精准涂抹</span>
                  ) : selectedBaitTypes.length === 0 ? (
                    <span>点选 1~2 种属性 · 保底 3V 携物</span>
                  ) : selectedBaitTypes.length === 2 ? (
                    <span>
                      {selectedBaitTypes.map((t) => getTypeZh(t)).join('+')} ·{' '}
                      <strong className={matchPreview.exactDualCount > 0 ? 'text-[color:var(--skin-accent-strong)]' : 'text-[#c2410c] dark:text-[#fbbf24]'}>
                        {matchPreview.exactDualCount > 0
                          ? `双属性交集 ${matchPreview.exactDualCount} 种`
                          : `无双属性交集，按并集 ${matchPreview.unionCount} 种`}
                      </strong>
                    </span>
                  ) : (
                    <span>
                      {getTypeZh(selectedBaitTypes[0])}系 ·{' '}
                      <strong className="text-[color:var(--skin-accent-strong)]">匹配 {matchPreview.unionCount} 种</strong>
                    </span>
                  )}
                </div>
                {!baitAppliedHere && (
                  <button
                    type="button"
                    disabled={busy || selectedBaitTypes.length === 0 || run.money < currentBaitCost}
                    onClick={() => void handleConfirmPaidBait()}
                    className="wf-btn wf-btn-gold font-pixel-num h-9 shrink-0 px-3 text-xs disabled:opacity-50"
                  >
                    {busy ? '吸引中…' : currentBaitCost > 0 ? `涂抹 ₽${currentBaitCost}` : '请选属性'}
                  </button>
                )}
              </div>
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
                    costumeId={m.uniqueMeta?.exoticTemplateId}
                    level={m.level}
                    hp={m.currentHp}
                    maxHp={m.maxHp}
                    item={m.item}
                    status={m.status}
                    highlighted={isLead}
                    fainted={fainted}
                    disabled={busy}
                    onClick={async () => {
                      if (busy) return;
                      if (isLead) {
                        if (onOpenPrepForMon) onOpenPrepForMon(m.uid, 'moves');
                        else onOpenPrep();
                        return;
                      }
                      if (fainted) {
                        if (onOpenPrepForMon) onOpenPrepForMon(m.uid, 'heals');
                        else onOpenPrep();
                        return;
                      }
                      setBusy(true);
                      try {
                        setErrorMsg(null);
                        const data = await saveRoomStep<{ run: RunState }>(
                          'reorder-party',
                          { fromIndex: idx, toIndex: 0 },
                          (value) => Array.isArray(value.run?.party) && value.run.party.length > 0
                        );
                        if (data.run) {
                          battleAudio.playHeal();
                          onRunUpdated(data.run);
                        }
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : '网络波动，更换首发失败');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    badge={
                      isLead ? (
                        <span className="font-sans font-bold text-emerald-700 dark:text-emerald-400">首发·整备</span>
                      ) : fainted ? (
                        <span className="font-sans font-bold text-rose-600 dark:text-rose-400">濒死·复活</span>
                      ) : (
                        <span className="font-sans text-[10px] font-bold text-[color:var(--skin-accent-strong)]">点换首发</span>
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
