import { useEffect, useMemo, useRef, useState } from 'react';
import { getSpeciesZh, getTypeZh } from '@rogue/assets/client';
import { getEffectiveSpeciesBst } from '@rogue/battle-adapter/dex';
import { evaluateCardLeaderboardContract, getMaxPartySize } from '@rogue/core';
import type { AdventureNode, FallenMonRecord, RoomType, RunState } from '@rogue/shared';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Lock,
  Shield,
  Skull,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { CharmFlatIcon, CurseFlatIcon, FlatCrownIcon, GimmickIcon } from './BattleIcons';
import { ItemSprite } from './ItemSprite';
import { getMapBiome, MapBiomeDecor } from './mapBiomes';
import { MapRoomIcon } from './MapRoomIcons';
import { PokemonSprite } from './PokemonSprite';
import { PrepTriggerButton } from './PrepTriggerButton';
import { ShinyIcon } from './ShinyIcon';
import { NoticeBar } from './WfUi';
import { battleEntryUi, progressUi } from '../data/uiStrings';
import { allFainted, hasReachableNurse, hasRevive } from '../utils/battleEntry';
import { resumeHint } from '../utils/runRecovery';

export interface AdventureMapRoomMeta {
  label: string;
  desc: string;
  accentHex: string;
  tintBg: string;
  borderHex: string;
  itemIcon?: string;
}

const ROOM_VISUAL_META: Record<RoomType, AdventureMapRoomMeta> = {
  ROUTE: {
    label: '野生路线',
    desc: '探索草丛遇野怪、巡逻训练家与路边补给。',
    accentHex: '#10b981',
    tintBg: '#ecfdf5',
    borderHex: '#6ee7b7',
  },
  PASS: {
    label: '安全捷径',
    desc: '无遭遇通道，直达下层。',
    accentHex: '#78716c',
    tintBg: '#f5f5f4',
    borderHex: '#d6d3d1',
  },
  RESTSTOP: {
    label: '休息站',
    desc: '选购补给或服务；仅培育屋/休整站提供护士满血与水壶补满。',
    accentHex: '#0284c7',
    tintBg: '#e0f2fe',
    borderHex: '#7dd3fc',
    itemIcon: 'super-potion',
  },
  LEGENDARY: {
    label: '传说遭遇',
    desc: '传说宝可梦现身，可发起挑战或收服。',
    accentHex: '#d97706',
    tintBg: '#fef3c7',
    borderHex: '#fcd34d',
    itemIcon: 'master-ball',
  },
  TEAM_HIDEOUT: {
    label: '反派据点',
    desc: '突破干员、拾取军需并迎战反派首领。',
    accentHex: '#e11d48',
    tintBg: '#ffe4e6',
    borderHex: '#fda4af',
  },
  WILD_DEN: {
    label: '野生巢穴',
    desc: '高规格野生宝可梦巢穴，闪光概率更高。',
    accentHex: '#0d9488',
    tintBg: '#ccfbf1',
    borderHex: '#5eead4',
    itemIcon: 'ultra-ball',
  },
  HONEY_TREE: {
    label: '甜蜜树',
    desc: '遭遇被吸引的精灵，可涂抹属性宝可方块。',
    accentHex: '#ca8a04',
    tintBg: '#fef9c3',
    borderHex: '#fde047',
    itemIcon: 'sitrusberry',
  },
  GAMESHOW: {
    label: '趣味节目',
    desc: '1～3 轮问答竞猜，支持见好就收或加码。',
    accentHex: '#c026d3',
    tintBg: '#fae8ff',
    borderHex: '#f0abfc',
  },
  DARK_DEAL: {
    label: '暗黑交易',
    desc: '3 选 1 护符契约，附带 1 项随机诅咒。',
    accentHex: '#7c3aed',
    tintBg: '#f3e8ff',
    borderHex: '#c4b5fd',
  },
  LAB: {
    label: '博士实验室',
    desc: '3 选 1 领养阵亡伙伴同类或培育精灵。',
    accentHex: '#4f46e5',
    tintBg: '#e0e7ff',
    borderHex: '#a5b4fc',
    itemIcon: 'poke-ball',
  },
  SHRINE: {
    label: '古老神殿',
    desc: '以诅咒换复活、回血、个体强化或护符。',
    accentHex: '#0891b2',
    tintBg: '#cffafe',
    borderHex: '#67e8f9',
  },
  CATCHING_CONTEST: {
    label: '捕捉大赛',
    desc: '限 3 颗大赛球捕捉并由评委打分领奖。',
    accentHex: '#65a30d',
    tintBg: '#ecfccb',
    borderHex: '#bef264',
    itemIcon: 'great-ball',
  },
  SIGN: {
    label: '神秘路标',
    desc: '免费查看本关专精属性，可付费侦察首发与王牌。',
    accentHex: '#475569',
    tintBg: '#f1f5f9',
    borderHex: '#cbd5e1',
  },
  BATTLE_SIM: {
    label: '对战模拟',
    desc: '3v3 租借赌注战，胜赢大奖、负付代价。',
    accentHex: '#ea580c',
    tintBg: '#ffedd5',
    borderHex: '#fdba74',
  },
  MINIBOSS: {
    label: '劲敌遭遇',
    desc: '劲敌拦路挑战，胜出获高额赏金与携带物。',
    accentHex: '#b45309',
    tintBg: '#fef3c7',
    borderHex: '#fbbf24',
  },
  BOSS: {
    label: '道馆/Boss',
    desc: '进入战前备战厅并挑战守关强敌。',
    accentHex: '#dc2626',
    tintBg: '#fef2f2',
    borderHex: '#f59e0b',
  },
};

const MAJOR_ROOM_TYPES = new Set<RoomType>(['LEGENDARY', 'TEAM_HIDEOUT', 'MINIBOSS', 'SHRINE', 'DARK_DEAL']);

const TYPE_ACCENT_HEX: Record<string, { accent: string; tint: string; border: string }> = {
  Normal: { accent: '#78716c', tint: '#f5f5f4', border: '#d6d3d1' },
  Fire: { accent: '#ea580c', tint: '#fff7ed', border: '#fdba74' },
  Water: { accent: '#0284c7', tint: '#f0f9ff', border: '#7dd3fc' },
  Grass: { accent: '#16a34a', tint: '#f0fdf4', border: '#86efac' },
  Electric: { accent: '#ca8a04', tint: '#fefce8', border: '#fde047' },
  Ice: { accent: '#0891b2', tint: '#ecfeff', border: '#67e8f9' },
  Fighting: { accent: '#dc2626', tint: '#fef2f2', border: '#fca5a5' },
  Poison: { accent: '#9333ea', tint: '#faf5ff', border: '#d8b4fe' },
  Ground: { accent: '#b45309', tint: '#fffbeb', border: '#fcd34d' },
  Flying: { accent: '#4f46e5', tint: '#eef2ff', border: '#a5b4fc' },
  Psychic: { accent: '#db2777', tint: '#fdf2f8', border: '#f9a8d4' },
  Bug: { accent: '#65a30d', tint: '#f7fee7', border: '#bef264' },
  Rock: { accent: '#a16207', tint: '#fefce8', border: '#fcd34d' },
  Ghost: { accent: '#6d28d9', tint: '#f5f3ff', border: '#c4b5fd' },
  Dragon: { accent: '#4338ca', tint: '#eef2ff', border: '#818cf8' },
  Dark: { accent: '#334155', tint: '#f8fafc', border: '#94a3b8' },
  Steel: { accent: '#475569', tint: '#f8fafc', border: '#cbd5e1' },
  Fairy: { accent: '#ec4899', tint: '#fdf2f8', border: '#f9a8d4' },
};

const SUBTYPE_SHORT_ZH: Record<string, string> = {
  CALM: '轻松',
  AVERAGE: '标准',
  TOUGH: '险峻',
  SHOP: '补给',
  BATTLE: '道场',
  DAYCARE: '培育',
  FULL: '休整站',
  RIVAL: '劲敌',
  CHAMPION: '冠军战',
};

function formatSubTypeShort(subType?: string): string {
  if (!subType) return '';
  if (SUBTYPE_SHORT_ZH[subType]) return SUBTYPE_SHORT_ZH[subType];
  const gymMatch = /^GYM_(\d+)$/.exec(subType);
  if (gymMatch) return `第${gymMatch[1]}道馆`;
  const eliteMatch = /^ELITE_(\d+)$/.exec(subType);
  if (eliteMatch) return `四天王 ${eliteMatch[1]}`;
  return subType;
}

function renderRoomIcon(node: AdventureNode, sizeCls = 'h-8 w-8', evilTeamId?: string) {
  return <MapRoomIcon node={node} evilTeamId={evilTeamId} className={sizeCls} />;
}

interface AdventurePathMapProps {
  run: RunState;
  selectableNodeIds: string[];
  selectedNode: AdventureNode | null;
  onSelectNode: (node: AdventureNode | null) => void;
  onEnterNode: (node: AdventureNode) => void;
  loading: boolean;
  busyNodeAction: boolean;
  onUseFlask: () => void;
  onOpenPrep: () => void;
  onOpenPrepForMon?: (monUid: string, tab?: 'moves' | 'items' | 'heals' | 'stats') => void;
  onQuickSetLead?: (index: number) => void;
  prepBadgeCount?: number;
  readyEvoUids?: string[];
  todoMonUids?: string[];
  onRequestAbandon: () => void;
  fallenNotice: FallenMonRecord[];
  onDismissFallenNotice: () => void;
}

export function AdventurePathMap({
  run,
  selectableNodeIds,
  selectedNode,
  onSelectNode,
  onEnterNode,
  loading,
  busyNodeAction,
  onUseFlask,
  onOpenPrep,
  onOpenPrepForMon,
  onQuickSetLead,
  prepBadgeCount = 0,
  readyEvoUids = [],
  todoMonUids = [],
  onRequestAbandon,
  fallenNotice,
  onDismissFallenNotice,
}: AdventurePathMapProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [quickSlotUid, setQuickSlotUid] = useState<string | null>(null);

  const stageLabel =
    (run.victoryLapCount ?? 0) > 0
      ? `冠军连战 #${run.victoryLapCount}`
      : run.stage < 8
        ? `道馆 ${run.stage + 1}/8`
        : run.stage < 12
          ? `四天王 ${run.stage - 7}/4`
          : run.stage === 12
            ? '冠军战'
            : '最终冠军';

  const mapFlaskCharges = run.flaskCharges ?? 3;
  const mapFlaskMax = run.flaskMaxCharges ?? 3;
  const mapNeedsHeal = run.party.some(
    (m) => m.currentHp > 0 && (m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp))
  );

  // Organize nodes by depth (0 = bottom entrance, top = Boss)
  const { layers, nodeMap } = useMemo(() => {
    const byDepth = new Map<number, AdventureNode[]>();
    const map = new Map<string, AdventureNode>();
    let maxD = 0;
    for (const n of run.nodes) {
      map.set(n.id, n);
      if (n.depth > maxD) maxD = n.depth;
      const arr = byDepth.get(n.depth) ?? [];
      arr.push(n);
      byDepth.set(n.depth, arr);
    }
    const ordered: AdventureNode[][] = [];
    for (let d = 0; d <= maxD; d++) {
      const arr = (byDepth.get(d) ?? []).sort((a, b) => (a.gridY ?? a.lane) - (b.gridY ?? b.lane));
      ordered.push(arr);
    }
    return { layers: ordered, nodeMap: map };
  }, [run.nodes]);

  // Compute future reachable set (BFS forward from selectableNodeIds) to distinguish reachable vs sealed/missed nodes
  const reachableFutureIds = useMemo(() => {
    const set = new Set<string>();
    const queue = [...selectableNodeIds];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (set.has(id)) continue;
      set.add(id);
      const node = nodeMap.get(id);
      if (!node) continue;
      for (const nextId of node.nextIds) {
        if (!set.has(nextId)) queue.push(nextId);
      }
    }
    return set;
  }, [selectableNodeIds, nodeMap]);

  // Layout geometry tuned for 360px–390px mobile portrait (zero horizontal overflow)
  const MAP_W = 332;
  const TRACK_X = [50, 166, 282] as const;
  const ROW_H = 90;
  const PAD_TOP = 52;
  const PAD_BOTTOM = 72;
  const totalLayers = Math.max(1, layers.length);
  const MAP_H = PAD_TOP + PAD_BOTTOM + (totalLayers - 1) * ROW_H;

  const posMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const layer of layers) {
      const count = layer.length;
      layer.forEach((node, idx) => {
        const y = PAD_TOP + (totalLayers - 1 - node.depth) * ROW_H;
        let x: number;
        if (node.roomType === 'BOSS' && count === 1) {
          x = TRACK_X[1];
        } else if (typeof node.gridY === 'number' && node.gridY >= 0 && node.gridY <= 2) {
          x = TRACK_X[node.gridY];
        } else {
          x = (MAP_W / (count + 1)) * (idx + 1);
        }
        map.set(node.id, { x, y });
      });
    }
    return map;
  }, [layers, totalLayers]);

  const posMapRef = useRef(posMap);
  posMapRef.current = posMap;
  const biome = getMapBiome(run.stage, run.victoryLapCount ?? 0);
  const decorObstacles = useMemo(
    () =>
      run.nodes.flatMap((n) => {
        const p = posMap.get(n.id);
        if (!p) return [];
        if (n.roomType === 'BOSS') return [{ x: p.x, y: p.y, halfW: 112, halfH: 40 }];
        if (n.roomType === 'PASS') return [{ x: p.x, y: p.y, halfW: 24, halfH: 24 }];
        return [{ x: p.x, y: p.y, halfW: 32, halfH: 32 }];
      }),
    [run.nodes, posMap]
  );
  const leadMon = run.party.find((m) => m.currentHp > 0) ?? run.party[0];
  const tokenPos = (() => {
    const cur = run.currentNodeId ? posMap.get(run.currentNodeId) : null;
    const curNode = run.currentNodeId ? nodeMap.get(run.currentNodeId) : null;
    if (cur) {
      const dx = curNode?.roomType === 'BOSS' ? 112 : curNode?.roomType === 'PASS' ? 30 : 38;
      return { x: cur.x - dx, y: cur.y - 18 };
    }
    return { x: MAP_W / 2, y: MAP_H - 18 };
  })();
  const previewTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const selectableScrollKey = selectableNodeIds.join(',');

  // Auto-scroll smoothly ONLY when stage, active position, or selectable nodes change (never hijacks scroll on Flask/Prep!)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const targetId = selectableNodeIds[0] ?? run.currentNodeId;
    const pos = targetId ? posMapRef.current.get(targetId) : null;
    if (!pos) {
      el.scrollTop = el.scrollHeight;
      return;
    }
    const desiredTop = Math.max(0, pos.y - el.clientHeight * 0.62);
    el.scrollTo({ top: desiredTop, behavior: 'smooth' });
  }, [run.stage, run.currentNodeId, selectableScrollKey]);

  // Only scroll when the selected node is actually hidden behind the preview bar or above the viewport
  useEffect(() => {
    if (!selectedNode) return;
    const el = scrollRef.current;
    if (!el) return;
    const pos = posMapRef.current.get(selectedNode.id);
    if (!pos) return;
    const raf = window.requestAnimationFrame(() => {
      const nodeTop = pos.y - 52;
      const nodeBottom = pos.y + 52;
      const viewTop = el.scrollTop;
      const viewBottom = el.scrollTop + el.clientHeight;
      if (nodeBottom > viewBottom || nodeTop < viewTop) {
        el.scrollTo({ top: Math.max(0, pos.y - el.clientHeight * 0.45), behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [selectedNode?.id]);

  const handleNodeTap = (node: AdventureNode) => {
    const isSelectable = selectableNodeIds.includes(node.id);
    // Instant traversal for safe PASS shortcut tiles when selectable
    if (node.roomType === 'PASS' && isSelectable && !loading) {
      onEnterNode(node);
      return;
    }
    // Re-tapping an already selected selectable node enters immediately
    if (selectedNode?.id === node.id && isSelectable && !loading) {
      onEnterNode(node);
      return;
    }
    onSelectNode(node);
  };

  const selectedIsSelectable = selectedNode ? selectableNodeIds.includes(selectedNode.id) : false;
  const sameDepthSiblings = useMemo(() => {
    if (!selectedNode) return [];
    const pool = selectedIsSelectable
      ? run.nodes.filter((n) => n.depth === selectedNode.depth && selectableNodeIds.includes(n.id))
      : run.nodes.filter((n) => n.depth === selectedNode.depth);
    return [...pool].sort((a, b) => (posMap.get(a.id)?.x ?? 0) - (posMap.get(b.id)?.x ?? 0));
  }, [selectedNode, selectedIsSelectable, run.nodes, selectableNodeIds, posMap]);
  const selectedSiblingIndex = selectedNode
    ? sameDepthSiblings.findIndex((n) => n.id === selectedNode.id)
    : -1;
  const cycleSiblingNode = (delta: -1 | 1) => {
    if (sameDepthSiblings.length <= 1 || selectedSiblingIndex < 0) return;
    const nextIdx = (selectedSiblingIndex + delta + sameDepthSiblings.length) % sameDepthSiblings.length;
    onSelectNode(sameDepthSiblings[nextIdx]);
  };
  const resuming = selectedIsSelectable && selectedNode?.id === run.activeNodeId && selectedNode?.roomType !== 'PASS';
  const selectedIsVisited = selectedNode
    ? selectedNode.visited || run.completedNodeIds.includes(selectedNode.id)
    : false;
  const selectedIsBlocked = selectedNode
    ? !selectedIsVisited && !reachableFutureIds.has(selectedNode.id)
    : false;

  const maxParty = getMaxPartySize(run.activeCurses);
  const currentDepth =
    run.currentNodeId && nodeMap.get(run.currentNodeId)
      ? nodeMap.get(run.currentNodeId)!.depth
      : -1;

  return (
    <div className="relative flex h-full flex-col bg-[var(--wf-bg-canvas)] text-[var(--wf-ink)]">
      {/* 1. Compact Bright Status & Action Bar (.wf-panel style, zero zoom clutter) */}
      <div className="shrink-0 border-b-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-2.5 py-2 shadow-[0_2px_6px_rgba(36,52,71,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <span
              className={`wf-keep-white inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black text-white shadow-xs ${
                run.stage >= 12
                  ? 'bg-gradient-to-r from-[#f59e0b] to-[#ea580c]'
                  : run.stage >= 8
                    ? 'bg-gradient-to-r from-[#8b5cf6] to-[#6366f1]'
                    : 'bg-gradient-to-r from-[color:var(--skin-accent)] to-[#10b981]'
              }`}
            >
              <Shield className="h-3 w-3" />
              {stageLabel}
            </span>
            {run.evilTeamNameZh && (
              <span className="truncate rounded-full border border-[#f43f5e]/45 bg-[#f43f5e]/12 px-2 py-0.5 text-[10px] font-black text-[#e11d48]">
                {run.evilTeamNameZh}
              </span>
            )}
            {(run.activeCharms?.length > 0 || run.activeCurses?.length > 0) && (
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--wf-border-card)] bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9.5px] font-black text-[var(--wf-ink-muted)]"
                title={`护符 ${run.activeCharms?.length ?? 0} · 诅咒 ${run.activeCurses?.length ?? 0}`}
                aria-label={`护符 ${run.activeCharms?.length ?? 0} · 诅咒 ${run.activeCurses?.length ?? 0}`}
              >
                <span className="inline-flex items-center gap-0.5 text-[#10b981]">
                  <CharmFlatIcon className="h-3 w-3" />
                  <span className="font-pixel-num">{run.activeCharms?.length ?? 0}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 text-[#e11d48]">
                  <CurseFlatIcon className="h-3 w-3" />
                  <span className="font-pixel-num">{run.activeCurses?.length ?? 0}</span>
                </span>
              </span>
            )}
            {(run.enabledGimmicks?.length ?? 0) > 0 && (
              <span
                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-pink-500/12 px-1.5 py-0.5"
                title="已启用对战特殊机制"
              >
                {(run.enabledGimmicks ?? []).map((g) => (
                  <GimmickIcon key={g} kind={g} className="h-3.5 w-3.5" />
                ))}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {run.healingFlaskEnabled && (
              <button
                type="button"
                disabled={busyNodeAction || mapFlaskCharges <= 0 || !mapNeedsHeal}
                onClick={onUseFlask}
                className={`wf-btn h-7 !rounded-lg px-2 text-[10px] ${
                  mapFlaskCharges > 0 && mapNeedsHeal ? 'wf-btn-cyan' : 'wf-btn-slate opacity-60'
                }`}
                title="使用疗伤水壶全队恢复"
              >
                <Droplets className="mr-0.5 h-3 w-3" />
                <span className="font-pixel-num">
                  {mapFlaskCharges}/{mapFlaskMax}
                </span>
              </button>
            )}
            <PrepTriggerButton
              variant="bar"
              badgeCount={prepBadgeCount}
              onClick={onOpenPrep}
            />
            <button
              type="button"
              onClick={onRequestAbandon}
              className="wf-btn wf-btn-slate h-7 !rounded-lg px-2 text-[10px] !text-[#e11d48]"
            >
              放弃
            </button>
          </div>
        </div>

        {/* Grouped 14-Stage Journey Progress (8 Gyms · 4 E4 · 2 Champ) */}
        <div className="mt-2 flex items-center gap-2">
          <div className="flex flex-1 items-center gap-1">
            <span className="shrink-0 text-[9px] font-black text-[#0f9d8e]">道馆</span>
            <div className="flex flex-1 items-center gap-0.5">
              {Array.from({ length: 8 }, (_, idx) => {
                const done = idx < run.stage;
                const curr = idx === run.stage;
                return (
                  <span
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      done
                        ? 'bg-[#10b981]'
                        : curr
                          ? 'bg-[color:var(--skin-accent)] ring-2 ring-[color:var(--skin-accent)]/35'
                          : 'bg-[var(--wf-seg-bg)]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
          <div className="flex w-[26%] items-center gap-1">
            <span className="shrink-0 text-[9px] font-black text-[#7c3aed]">天王</span>
            <div className="flex flex-1 items-center gap-0.5">
              {Array.from({ length: 4 }, (_, i) => {
                const idx = 8 + i;
                const done = idx < run.stage;
                const curr = idx === run.stage;
                return (
                  <span
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      done
                        ? 'bg-[#8b5cf6]'
                        : curr
                          ? 'bg-[#a855f7] ring-2 ring-[#a855f7]/35'
                          : 'bg-[#a855f7]/20'
                    }`}
                  />
                );
              })}
            </div>
          </div>
          <div className="flex w-[16%] items-center gap-1" title="冠军战">
            <FlatCrownIcon className="h-3 w-3 text-[#d97706]" />
            <div className="flex flex-1 items-center gap-0.5">
              {Array.from({ length: 2 }, (_, i) => {
                const idx = 12 + i;
                const done = idx < run.stage;
                const curr = idx === run.stage;
                return (
                  <span
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      done
                        ? 'bg-[#f59e0b]'
                        : curr
                          ? 'bg-[#fbbf24] ring-2 ring-[#fbbf24]/45'
                          : 'bg-[#f59e0b]/25'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
        {(() => {
          const contract = evaluateCardLeaderboardContract(run, {
            getEffectiveBst: (m) => getEffectiveSpeciesBst(m.speciesId, m.item, m.ability),
          });
          if (!contract.hasContract) return null;
          return (
            <div
              className={`mt-1.5 flex items-center justify-between gap-2 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                contract.intact
                  ? 'bg-[#f59e0b]/12 text-[#b45309] dark:text-[#fbbf24]'
                  : 'bg-[#e11d48]/10 text-[#e11d48]'
              }`}
            >
              <span className="inline-flex shrink-0 items-center gap-1 font-black">
                <Trophy className="h-3 w-3 shrink-0" />
                {contract.labelZh}
              </span>
              <span className="truncate text-right">{contract.statusZh}</span>
            </div>
          );
        })()}
      </div>

      {/* 2. Interactive 6-Slot Party Strip (Direct 1-Tap Slot Select -> Instant Lead Swap or Jump to Mon Tab) */}
      <div className="shrink-0 border-b border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2 py-1.5">
        <div className="grid grid-cols-6 gap-1">
          {Array.from({ length: 6 }, (_, i) => {
            if (i >= maxParty) {
              return (
                <div
                  key={i}
                  className="flex h-[54px] flex-col items-center justify-center rounded-xl border border-dashed border-[#f43f5e]/45 bg-[#f43f5e]/12 text-[9px] font-black text-[#e11d48]"
                >
                  <Lock className="h-3 w-3" />
                  <span>锁定</span>
                </div>
              );
            }
            const m = run.party[i];
            if (!m) {
              return (
                <div
                  key={i}
                  aria-label="空队位"
                  className="flex h-[54px] items-center justify-center rounded-xl border border-dashed border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)]/40"
                />
              );
            }
            const pct = Math.max(0, Math.min(100, (m.currentHp / Math.max(1, m.maxHp)) * 100));
            const hpColor = pct > 50 ? 'bg-[#22c55e]' : pct > 22 ? 'bg-[#f59e0b]' : 'bg-[#ef4444]';
            const isSelected = quickSlotUid === m.uid;
            const isDoubles = run.battleFormat === 'DOUBLES';
            const hasMonTodo =
              todoMonUids.includes(m.uid) ||
              (m.pendingLearnMoves?.length ?? 0) > 0 ||
              readyEvoUids.includes(m.uid);
            return (
              <button
                key={m.uid}
                type="button"
                onClick={() => setQuickSlotUid((prev) => (prev === m.uid ? null : m.uid))}
                className={`wf-card relative flex h-[54px] flex-col items-center justify-between overflow-hidden px-1 py-0.5 transition active:scale-[0.97] ${
                  isSelected
                    ? '!border-[color:var(--skin-accent)] ring-2 ring-[color:var(--skin-accent)]/40'
                    : i === 0
                      ? '!border-[color:var(--skin-accent)]/70'
                      : ''
                }`}
              >
                {i === 0 ? (
                  <span
                    title="首发"
                    aria-label="首发"
                    className="wf-keep-white absolute left-0 top-0 inline-flex items-center justify-center rounded-br bg-[color:var(--skin-accent)] p-0.5 text-white"
                  >
                    <FlatCrownIcon className="h-2.5 w-2.5" />
                  </span>
                ) : isDoubles && i === 1 ? (
                  <span
                    title="副手"
                    aria-label="副手"
                    className="wf-keep-white absolute left-0 top-0 inline-flex items-center justify-center rounded-br bg-[#0284c7] p-0.5 text-white"
                  >
                    <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  </span>
                ) : null}
                {m.shiny && (
                  <ShinyIcon
                    className={`absolute h-3 w-3 ${
                      i === 0 || (isDoubles && i === 1) ? 'left-0.5 top-3.5' : 'left-0.5 top-0.5'
                    }`}
                  />
                )}

                <div className="absolute right-0.5 top-0.5 flex items-center gap-0.5">
                  {hasMonTodo && (
                    <span
                      title="有待整备项"
                      className="h-1.5 w-1.5 rounded-full bg-amber-400 ring-1 ring-slate-900/20"
                    />
                  )}
                  {m.status && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#ef4444]" />
                  )}
                  {m.item && <ItemSprite itemKey={m.item} className="h-3.5 w-3.5" />}
                </div>

                <PokemonSprite
                  speciesId={m.speciesId}
                  dexNum={m.dexNum}
                  shiny={m.shiny}
                  variant="sky-gen9"
                  className={`h-9 w-9 object-contain ${m.currentHp <= 0 ? 'grayscale opacity-60' : ''}`}
                />
                <div className="flex w-full items-center gap-0.5">
                  <span className="font-pixel-num shrink-0 text-[8px] font-black leading-none text-[var(--wf-ink-muted)]">
                    {m.level}
                  </span>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                    <div className={`h-full transition-[width] ${hpColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Inline 1-Row Quick Action Bar for Selected Party Slot (No Modal Needed to Swap Lead!) */}
        {quickSlotUid && (() => {
          const slotIdx = run.party.findIndex((m) => m.uid === quickSlotUid);
          const mon = slotIdx >= 0 ? run.party[slotIdx] : null;
          if (!mon) return null;
          const isFainted = mon.currentHp <= 0;
          const needsRecovery = isFainted || mon.currentHp < mon.maxHp || Boolean(mon.status);
          const canEvoThisMon = readyEvoUids.includes(mon.uid);
          return (
            <div className="mt-1.5 flex items-center justify-between gap-1.5 border-t border-[var(--wf-border-card)] pt-1.5 text-[10.5px]">
              <span className="inline-flex min-w-0 items-center gap-1 truncate font-black text-[var(--wf-ink)]">
                {mon.shiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
                <span className="truncate">{getSpeciesZh(mon.speciesId, mon.name)}</span>
                <span className="font-pixel-num ml-1 shrink-0 font-bold text-[var(--wf-ink-muted)]">
                  {mon.currentHp}/{mon.maxHp}
                </span>
              </span>
              <div className="flex shrink-0 items-center gap-1">
                {isFainted ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const uid = mon.uid;
                        setQuickSlotUid(null);
                        if (onOpenPrepForMon) onOpenPrepForMon(uid, 'heals');
                        else onOpenPrep();
                      }}
                      className="wf-btn wf-btn-emerald h-6 !rounded-md px-2 text-[10px]"
                    >
                      去复活
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const uid = mon.uid;
                        setQuickSlotUid(null);
                        if (onOpenPrepForMon) onOpenPrepForMon(uid, 'stats');
                        else onOpenPrep();
                      }}
                      className="wf-btn wf-btn-slate h-6 !rounded-md px-2 text-[10px]"
                    >
                      培养
                    </button>
                  </>
                ) : (
                  <>
                    {slotIdx > 0 && onQuickSetLead && (
                      <button
                        type="button"
                        disabled={busyNodeAction}
                        onClick={() => {
                          onQuickSetLead(slotIdx);
                          setQuickSlotUid(null);
                        }}
                        className="wf-btn wf-btn-gold h-6 !rounded-md px-2 text-[10px]"
                      >
                        设首发
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const uid = mon.uid;
                        setQuickSlotUid(null);
                        if (onOpenPrepForMon) onOpenPrepForMon(uid, 'moves');
                        else onOpenPrep();
                      }}
                      className="wf-btn wf-btn-cyan h-6 !rounded-md px-2 text-[10px]"
                    >
                      配招
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const uid = mon.uid;
                        setQuickSlotUid(null);
                        if (onOpenPrepForMon) onOpenPrepForMon(uid, 'items');
                        else onOpenPrep();
                      }}
                      className="wf-btn wf-btn-slate h-6 !rounded-md px-2 text-[10px]"
                    >
                      携带
                    </button>
                    {canEvoThisMon ? (
                      <button
                        type="button"
                        onClick={() => {
                          const uid = mon.uid;
                          setQuickSlotUid(null);
                          if (onOpenPrepForMon) onOpenPrepForMon(uid, 'stats');
                          else onOpenPrep();
                        }}
                        className="wf-btn wf-btn-gold h-6 !rounded-md px-2 text-[10px]"
                      >
                        进化
                      </button>
                    ) : needsRecovery ? (
                      <button
                        type="button"
                        onClick={() => {
                          const uid = mon.uid;
                          setQuickSlotUid(null);
                          if (onOpenPrepForMon) onOpenPrepForMon(uid, 'heals');
                          else onOpenPrep();
                        }}
                        className="wf-btn wf-btn-emerald h-6 !rounded-md px-2 text-[10px]"
                      >
                        回复
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const uid = mon.uid;
                          setQuickSlotUid(null);
                          if (onOpenPrepForMon) onOpenPrepForMon(uid, 'stats');
                          else onOpenPrep();
                        }}
                        className="wf-btn wf-btn-emerald h-6 !rounded-md px-2 text-[10px]"
                      >
                        培养
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Fallen Mons Notice (Compact Unified NoticeBar) */}
      {fallenNotice.length > 0 && (
        <NoticeBar
          tone="error"
          variant="inline"
          icon={<Skull className="h-3.5 w-3.5 shrink-0 text-[#e11d48]" />}
          onDismiss={onDismissFallenNotice}
          className="mx-2 mt-1.5 shrink-0"
        >
          离队：{fallenNotice.map((f) => `${getSpeciesZh(f.speciesId, f.name)} Lv.${f.level}`).join('、')}
          {fallenNotice.some((f) => f.heldItemReturned) ? ' · 道具已回收' : ''}
        </NoticeBar>
      )}

      {/* 3. Sunlit Meadow & Sand-Trail 5-Layer Adventure Path Canvas */}
      <div
        ref={scrollRef}
        onClick={() => onSelectNode(null)}
        className={`wf-map-canvas relative flex-1 overflow-y-auto overflow-x-auto px-2 pt-2 ${
          selectedNode ? 'pb-32' : 'pb-2'
        }`}
      >
        <div
          className={`map-biome-${biome.id} relative mx-auto`}
          style={{ width: MAP_W, minWidth: MAP_W, height: MAP_H }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-2 inset-y-0 rounded-xl"
            style={{ background: 'var(--biome-ground)' }}
          />
          {/* SVG Terrain Decor + Sand-Trail & Path Connections */}
          <svg
            width={MAP_W}
            height={MAP_H}
            className="pointer-events-none absolute inset-0 overflow-visible"
          >
            <MapBiomeDecor
              biome={biome.id}
              seedKey={`${run.id}:${run.stage}`}
              width={MAP_W}
              height={MAP_H}
              obstacles={decorObstacles}
            />
            {run.nodes.flatMap((from) => {
              const p1 = posMap.get(from.id);
              if (!p1) return [];
              const fromVisited = from.visited || run.completedNodeIds.includes(from.id);
              const fromIsCurrent = run.currentNodeId === from.id;

              return from.nextIds.map((toId) => {
                const p2 = posMap.get(toId);
                if (!p2) return null;
                const toVisited = run.completedNodeIds.includes(toId);
                const isCompletedEdge = fromVisited && toVisited;
                const isActiveEdge = fromIsCurrent && selectableNodeIds.includes(toId);
                const isFutureEdge =
                  !isCompletedEdge &&
                  !isActiveEdge &&
                  reachableFutureIds.has(from.id) &&
                  reachableFutureIds.has(toId);

                const midY = (p1.y + p2.y) / 2;
                const d = `M ${p1.x} ${p1.y} C ${p1.x} ${midY}, ${p2.x} ${midY}, ${p2.x} ${p2.y}`;

                return (
                  <g key={`${from.id}-${toId}`}>
                    {/* Warm Sand-Road Base Trail */}
                    <path
                      d={d}
                      fill="none"
                      stroke={isCompletedEdge || isActiveEdge || isFutureEdge ? '#e6dcc8' : '#e2e8f0'}
                      strokeWidth={isCompletedEdge || isActiveEdge ? 10 : 8}
                      strokeLinecap="round"
                      opacity={isCompletedEdge || isActiveEdge || isFutureEdge ? 0.92 : 0.45}
                    />
                    {/* Semantic Center Track */}
                    {isCompletedEdge ? (
                      <>
                        <path
                          d={d}
                          fill="none"
                          stroke="#14b8a6"
                          strokeWidth={4}
                          strokeLinecap="round"
                          opacity={0.55}
                        />
                        <path
                          d={d}
                          fill="none"
                          stroke="#0f766e"
                          strokeWidth={3.2}
                          strokeDasharray="0.1 9"
                          strokeLinecap="round"
                        />
                      </>
                    ) : isActiveEdge ? (
                      <path
                        d={d}
                        fill="none"
                        style={{ stroke: 'var(--skin-accent)' }}
                        strokeWidth={3.5}
                        strokeDasharray="7 5"
                        strokeLinecap="round"
                        className="animate-dash-flow"
                      />
                    ) : isFutureEdge ? (
                      <path
                        d={d}
                        fill="none"
                        stroke="#b5a68c"
                        strokeWidth={2}
                        strokeDasharray="4 5"
                        strokeLinecap="round"
                      />
                    ) : (
                      <path
                        d={d}
                        fill="none"
                        stroke="#cbd5e1"
                        strokeWidth={1.75}
                        strokeDasharray="3 5"
                        strokeLinecap="round"
                        opacity={0.7}
                      />
                    )}
                  </g>
                );
              });
            })}
          </svg>

          {/* Tactile Bright White-Card Entity Nodes */}
          {run.nodes.map((node) => {
            const pos = posMap.get(node.id);
            if (!pos) return null;

            const isSelectable = selectableNodeIds.includes(node.id);
            const isVisited = node.visited || run.completedNodeIds.includes(node.id);
            const isCurrent = run.currentNodeId === node.id;
            const isSelected = selectedNode?.id === node.id;
            const isFuture = !isVisited && !isSelectable && reachableFutureIds.has(node.id);
            const isBlocked =
              !isVisited && !isSelectable && !isFuture && (run.currentNodeId !== null || node.depth <= currentDepth);

            const meta = ROOM_VISUAL_META[node.roomType];
            const routeColors =
              node.roomType === 'ROUTE' && node.routeTypeHint
                ? TYPE_ACCENT_HEX[node.routeTypeHint]
                : undefined;
            const accentHex = routeColors?.accent ?? meta.accentHex;
            const borderHex = routeColors?.border ?? meta.borderHex;

            // Landmark Gym / Boss Arch (tier 1)
            if (node.roomType === 'BOSS') {
              const bossTitle = formatSubTypeShort(node.subType) || meta.label;
              const scouted = run.signIntelBought?.[`s${run.stage}`];
              return (
                <button
                  key={node.id}
                  type="button"
                  aria-label={`${bossTitle}${isSelectable ? '，可进入备战' : isVisited ? '，已通过' : '，守关'}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNodeTap(node);
                  }}
                  style={{ left: pos.x, top: pos.y }}
                  className={`absolute flex w-[220px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-b-2xl rounded-t-[56px] border-2 px-3.5 pb-2.5 pt-2 transition active:scale-[0.98] ${
                    isSelectable
                      ? 'z-20 border-[#f59e0b] bg-gradient-to-b from-[#fffbeb] to-[var(--wf-bg-panel)] shadow-[0_6px_18px_rgba(245,158,11,0.34)] ring-4 ring-[#fbbf24]/35 dark:from-[#3a2a0c]'
                      : isSelected
                        ? 'z-20 border-[#f59e0b] bg-[var(--wf-bg-panel)] shadow-md ring-2 ring-[#f59e0b]/40'
                        : 'z-10 border-[#fcd34d] bg-[var(--wf-bg-panel)] shadow-sm'
                  }`}
                >
                  <span className="wf-keep-white -mt-5 flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-gradient-to-b from-[#fbbf24] to-[#d97706] shadow-md">
                    {renderRoomIcon(node, 'h-7 w-7', run.evilTeamId)}
                  </span>
                  <span className="mt-1 flex max-w-full items-center gap-1.5">
                    <span className="truncate whitespace-nowrap text-[13px] font-black text-[var(--wf-ink)]">
                      {bossTitle}
                    </span>
                    {isVisited && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10b981]" />}
                  </span>
                  <span className="text-[10px] font-bold text-[#d97706]">
                    {isSelectable ? '备战 →' : scouted ? '已侦察' : `${biome.labelZh} · 守关`}
                  </span>
                </button>
              );
            }

            // Safe Passage Shortcut Tile (PASS / icon-only circular badge)
            if (node.roomType === 'PASS') {
              return (
                <button
                  key={node.id}
                  type="button"
                  title="安全捷径"
                  aria-label={`安全捷径${isSelectable ? '，可通过' : isVisited ? '，已通过' : isBlocked ? '，已封路' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNodeTap(node);
                  }}
                  style={{ left: pos.x, top: pos.y }}
                  className={`absolute flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 transition active:scale-95 ${
                    isSelectable
                      ? 'z-20 border-[color:var(--skin-accent)] bg-[var(--wf-bg-panel)] shadow-[0_4px_12px_rgba(31,195,179,0.28)] ring-4 ring-[color:var(--skin-accent)]/25'
                      : isCurrent
                        ? 'z-[15] border-[#10b981] bg-[var(--wf-bg-panel)] shadow-sm ring-2 ring-[#10b981]/40'
                        : isVisited
                          ? 'z-10 border-[#6ee7b7] bg-[color:var(--skin-accent)]/15 opacity-85'
                          : isBlocked
                            ? 'z-0 border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] opacity-45'
                            : 'z-10 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] shadow-xs'
                  }`}
                >
                  {renderRoomIcon(node, 'h-6 w-6', run.evilTeamId)}
                  {isVisited && !isCurrent && (
                    <CheckCircle2 className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-[var(--wf-bg-panel)] text-[#10b981]" />
                  )}
                </button>
              );
            }

            // Icon-Only Tactile Map Badges (3 distinct silhouettes: rounded-square ROUTE, circular special, chamfered major)
            const primaryLabel =
              node.roomType === 'ROUTE' && node.routeTypeHint
                ? `${getTypeZh(node.routeTypeHint)}系`
                : node.roomType === 'RESTSTOP'
                  ? '休息站'
                  : meta.label;
            const subLabel = formatSubTypeShort(node.subType);
            const diffStars =
              node.roomType === 'ROUTE'
                ? node.subType === 'TOUGH'
                  ? 3
                  : node.subType === 'AVERAGE'
                    ? 2
                    : node.subType === 'CALM'
                      ? 1
                      : 0
                : 0;
            const isMajor = MAJOR_ROOM_TYPES.has(node.roomType);
            const isRoute = node.roomType === 'ROUTE';
            const restBorderHex =
              node.roomType === 'RESTSTOP'
                ? node.subType === 'DAYCARE' || node.subType === 'FULL'
                  ? '#fb7185'
                  : node.subType === 'BATTLE'
                    ? '#818cf8'
                    : '#38bdf8'
                : undefined;
            const effectiveBorderHex = restBorderHex ?? borderHex;
            const nodeAriaLabel = `${primaryLabel}${subLabel ? `·${subLabel}` : ''}${
              isSelectable ? '，可进入' : isVisited ? '，已完成' : isBlocked ? '，已封路' : ''
            }`;

            return (
              <button
                key={node.id}
                type="button"
                title={subLabel ? `${primaryLabel} · ${subLabel}` : primaryLabel}
                aria-label={nodeAriaLabel}
                onClick={(e) => {
                  e.stopPropagation();
                  handleNodeTap(node);
                }}
                style={{
                  left: pos.x,
                  top: pos.y,
                  borderColor: isSelectable
                    ? 'var(--skin-accent)'
                    : isSelected
                      ? accentHex
                      : isCurrent
                        ? '#10b981'
                        : isVisited
                          ? '#6ee7b7'
                          : isBlocked
                            ? '#cbd5e1'
                            : effectiveBorderHex,
                }}
                className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center border-2 bg-[var(--wf-bg-panel)] transition active:scale-95 ${
                  isMajor
                    ? 'h-[58px] w-[58px] rounded-[20px_7px_20px_7px]'
                    : isRoute
                      ? 'h-[58px] w-[58px] gap-0.5 rounded-2xl'
                      : 'h-[56px] w-[56px] rounded-full'
                } ${
                  isSelectable
                    ? 'z-20 shadow-[0_6px_16px_rgba(31,195,179,0.28)] ring-4 ring-[color:var(--skin-accent)]/25'
                    : isSelected
                      ? 'z-20 scale-105 shadow-md ring-2 ring-[color:var(--skin-accent)]/35'
                      : isCurrent
                        ? 'z-[15] shadow-sm ring-2 ring-[#10b981]/40'
                        : isVisited
                          ? 'z-10 opacity-85 shadow-2xs'
                          : isBlocked
                            ? 'z-0 opacity-42 grayscale-[40%]'
                            : 'z-10 shadow-xs'
                }`}
              >
                {/* Major encounter halo (tier 2) */}
                {isMajor && !isVisited && !isBlocked && (
                  <span
                    aria-hidden="true"
                    className="map-major-glow pointer-events-none absolute -inset-1.5 -z-10 rounded-[24px_10px_24px_10px]"
                    style={{ boxShadow: `0 0 0 2px ${accentHex}55, 0 0 14px ${accentHex}66` }}
                  />
                )}
                {isVisited && !isCurrent && (
                  <CheckCircle2 className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-[var(--wf-bg-panel)] text-[#10b981] shadow-2xs" />
                )}
                {isBlocked && (
                  <span
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]"
                    title="已封路"
                  >
                    <Lock className="h-2.5 w-2.5" />
                  </span>
                )}

                {/* Authentic Pokémon Sprite Emblem (zero node text) */}
                <div className="flex items-center justify-center">
                  {renderRoomIcon(node, isRoute ? 'h-7 w-7' : 'h-9 w-9', run.evilTeamId)}
                </div>

                {diffStars > 0 && (
                  <span
                    className="text-[9px] font-black leading-none tracking-[1px]"
                    aria-hidden="true"
                  >
                    <span style={{ color: accentHex }}>{'★'.repeat(diffStars)}</span>
                    <span className="text-[var(--wf-border-panel)]">{'★'.repeat(3 - diffStars)}</span>
                  </span>
                )}
              </button>
            );
          })}

          {/* Lead partner token: walks along the trail to the current node */}
          {leadMon && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-500 ease-out motion-reduce:transition-none"
              style={{ left: tokenPos.x, top: tokenPos.y }}
            >
              <span className="absolute bottom-0 left-1/2 h-1.5 w-7 -translate-x-1/2 rounded-full bg-black/25 blur-[1px]" />
              <PokemonSprite
                speciesId={leadMon.speciesId}
                dexNum={leadMon.dexNum}
                shiny={leadMon.shiny}
                variant="gen5"
                className="relative h-10 w-10 object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]"
              />
            </div>
          )}
        </div>
      </div>

      {/* 4. Compact Floating Bottom Action Strip (Only when a node is selected) */}
      {selectedNode && (
        <div
          onTouchStart={(e) => {
            const touch = e.touches[0];
            if (touch) previewTouchStartRef.current = { x: touch.clientX, y: touch.clientY };
          }}
          onTouchEnd={(e) => {
            const start = previewTouchStartRef.current;
            previewTouchStartRef.current = null;
            const touch = e.changedTouches[0];
            if (!start || !touch || sameDepthSiblings.length <= 1) return;
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              cycleSiblingNode(dx < 0 ? 1 : -1);
            }
          }}
          className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-3 py-2.5 shadow-[0_-4px_14px_rgba(36,52,71,0.12)]"
        >
          {sameDepthSiblings.length > 1 && selectedSiblingIndex >= 0 && (
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-1.5">
              <span className="font-pixel-num text-[10.5px] font-black text-[color:var(--skin-accent-strong)]">
                {selectedIsSelectable ? '同层可选' : '同层节点'} {selectedSiblingIndex + 1}/{sameDepthSiblings.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => cycleSiblingNode(-1)}
                  aria-label="上一个同层节点"
                  className="wf-btn wf-btn-slate h-7 w-7 !rounded-md p-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => cycleSiblingNode(1)}
                  aria-label="下一个同层节点"
                  className="wf-btn wf-btn-slate h-7 w-7 !rounded-md p-0"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center">
              {renderRoomIcon(selectedNode, 'h-8 w-8', run.evilTeamId)}
            </div>

            <div className="min-w-0 flex-1">
              <span className="block truncate text-xs font-black text-[var(--wf-ink)]">
                {selectedNode.roomType === 'BOSS'
                  ? formatSubTypeShort(selectedNode.subType) || ROOM_VISUAL_META.BOSS.label
                  : (
                    <>
                      {selectedNode.roomType === 'ROUTE' && selectedNode.routeTypeHint
                        ? `${getTypeZh(selectedNode.routeTypeHint)}系`
                        : ROOM_VISUAL_META[selectedNode.roomType].label}
                      {selectedNode.subType &&
                      !(selectedNode.roomType === 'MINIBOSS' && selectedNode.subType === 'RIVAL')
                        ? ` · ${formatSubTypeShort(selectedNode.subType)}`
                        : ''}
                    </>
                  )}
              </span>
              {(() => {
                const restSubDesc: Record<string, string> = {
                  SHOP: '精灵球 / 药品 / TM·TR · 无护士',
                  BATTLE: '携带物 / 进化石 / 稀有店 / 招式教学 · 无护士',
                  DAYCARE: '护士满血+补满水壶 · 树果 / 薄荷 / 快递与电话',
                  FULL: '全摊位开放 · 护士满血+补满水壶 · 教学与快递',
                };
                const routeSubDesc: Record<string, string> = {
                  CALM: '4 处野生点 + 1 名训练家',
                  AVERAGE: '5 处野生点 + 2 名训练家',
                  TOUGH: '6 处高阶野生点 + 2 名强力训练家',
                };
                let previewDesc = ROOM_VISUAL_META[selectedNode.roomType].desc;
                if (selectedNode.roomType === 'RESTSTOP' && selectedNode.subType && restSubDesc[selectedNode.subType]) {
                  previewDesc = restSubDesc[selectedNode.subType];
                } else if (selectedNode.roomType === 'ROUTE' && selectedNode.subType && routeSubDesc[selectedNode.subType]) {
                  previewDesc = routeSubDesc[selectedNode.subType];
                }
                if (selectedNode.roomType === 'BOSS') {
                  const scouted = run.signIntelBought?.[`s${run.stage}`];
                  if (scouted) {
                    const parts: string[] = [];
                    if (scouted.bossName) parts.push(scouted.bossName);
                    if (scouted.weatherLabelZh) parts.push(scouted.weatherLabelZh);
                    if (scouted.leadMon) parts.push(`首发:${getSpeciesZh(scouted.leadMon.speciesId, scouted.leadMon.name)}`);
                    if (scouted.aceMon) parts.push(`王牌:${getSpeciesZh(scouted.aceMon.speciesId, scouted.aceMon.name)}`);
                    if (parts.length > 0) {
                      return (
                        <span className="block truncate text-[10px] font-bold text-[#0284c7]">
                          {parts.join(' · ')}
                        </span>
                      );
                    }
                  }
                }
                const lockHint =
                  !selectedIsSelectable && !selectedIsVisited && !selectedIsBlocked && run.activeNodeId && run.activeNodeId !== selectedNode.id
                    ? '先完成当前节点'
                    : null;
                return (
                  <span className="block truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {lockHint ? `${lockHint} · ${previewDesc}` : previewDesc}
                  </span>
                );
              })()}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {selectedIsSelectable ? (
                <button
                  type="button"
                  disabled={loading || busyNodeAction}
                  onClick={() => onEnterNode(selectedNode)}
                  className="wf-btn wf-btn-gold h-11 px-4 text-sm"
                >
                  {loading ? '进入中…' : resuming ? progressUi.resume : selectedNode.roomType === 'PASS' ? '通过' : '进入'}
                </button>
              ) : (
                <span className="rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-seg-bg)] px-2.5 py-1.5 text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                  {selectedIsVisited ? '已完成' : selectedIsBlocked ? '已封路' : '后续路径'}
                </span>
              )}
              <button
                type="button"
                onClick={() => onSelectNode(null)}
                className="wf-btn wf-btn-slate h-11 w-11 !rounded-lg p-0"
                aria-label="关闭预览"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {selectedIsSelectable && allFainted(run.party) && (
            <div role="status" className="mt-1.5 text-xs font-bold leading-snug text-[var(--wf-ink)]">
              {selectedNode.roomType === 'BATTLE_SIM' ? battleEntryUi.rentalMap : (
                <>
                  {battleEntryUi.map}
                  {hasRevive(run.bag.heals) && battleEntryUi.revive}
                  {hasReachableNurse(run, selectableNodeIds) && battleEntryUi.nurse}
                </>
              )}
            </div>
          )}
          {resuming && (
            <div role="status" className="mt-1.5 text-xs font-bold leading-snug text-[var(--wf-ink)]">
              <span className="mr-2 text-[var(--wf-ink-muted)]">{progressUi.at(run.stage, selectedNode.depth)}</span>
              {resumeHint(run, selectedNode)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
