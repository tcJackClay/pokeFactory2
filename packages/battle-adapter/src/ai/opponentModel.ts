import { Dex } from '@pkmn/dex';
import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import type {
  AiHabitDelta,
  AiPlayerModelSnapshot,
  AiRemoteConfig,
} from '@rogue/shared';
import {
  estimateSwitchHazardCost,
  scoreStatusMove,
  type BattleSideId,
} from '../ai.js';
import { evaluateSpeedKoRace } from './speedRace.js';
import { evaluatePairwiseThreat } from './threatMatrix.js';

export interface OpponentCandidate {
  choice: string;
  prob: number;
  kind: 'move' | 'switch';
  /** Move accuracy factor for the candidate (1 for switches / guaranteed moves). */
  accuracy: number;
}

export interface HabitProbabilities {
  switchUnderThreat: number;
  protectRepeat: number;
  healLowHp: number;
}

export function computeHabitProbabilities(
  prior: AiRemoteConfig['playerModelPrior'],
  saved?: AiPlayerModelSnapshot,
  sessionDelta?: AiHabitDelta
): HabitProbabilities {
  const betaMean = (
    p: [number, number],
    s?: [number, number],
    d?: [number, number]
  ): number => {
    const a = p[0] + (s?.[0] ?? 0) + (d?.[0] ?? 0);
    const b = p[1] + (s?.[1] ?? 0) + (d?.[1] ?? 0);
    return a / Math.max(1e-6, a + b);
  };
  return {
    switchUnderThreat: betaMean(prior.switchUnderThreat, saved?.switchUnderThreat, sessionDelta?.switchUnderThreat),
    protectRepeat: betaMean(prior.protectRepeat, saved?.protectRepeat, sessionDelta?.protectRepeat),
    healLowHp: betaMean(prior.healLowHp, saved?.healLowHp, sessionDelta?.healLowHp),
  };
}

function needsDoublesExplicitTarget(target: string | undefined): boolean {
  return Boolean(
    target &&
      target !== 'self' &&
      target !== 'allAdjacentFoes' &&
      target !== 'allAdjacent' &&
      target !== 'all' &&
      target !== 'allySide' &&
      target !== 'foeSide' &&
      target !== 'randomNormal' &&
      target !== 'scripted'
  );
}

interface SlotActionScore {
  token: string;
  weight: number;
  kind: 'move' | 'switch';
  accuracy: number;
}

function generateFoeSlotActions(
  battle: Battle,
  foeSide: Battle['p1'],
  aiSide: Battle['p1'],
  slotIdx: number,
  isDoubles: boolean,
  habits: HabitProbabilities,
  maxPerSlot: number
): SlotActionScore[] {
  const foeMon = foeSide.active[slotIdx];
  if (!foeMon || foeMon.fainted) return [{ token: 'pass', weight: 1, kind: 'move', accuracy: 1 }];

  const req = foeSide.activeRequest as
    | {
        active?: Array<{
          moves: Array<{ id: string; disabled?: boolean; target?: string }>;
          trapped?: boolean;
          maybeTrapped?: boolean;
        } | null>;
        side?: { pokemon: Array<{ active: boolean; condition: string }> };
      }
    | undefined;

  const slotReq = req?.active?.[slotIdx];
  const aiActives = aiSide.active
    .map((p, idx) => ({ p, slot: idx + 1 }))
    .filter(({ p }) => p && !p.fainted);

  if (aiActives.length === 0) return [{ token: 'move 1', weight: 1, kind: 'move', accuracy: 1 }];

  const legalMoves = (slotReq?.moves ?? foeMon.moveSlots.map((ms) => ({ id: ms.id, disabled: ms.disabled, target: ms.target })))
    .map((m, idx) => ({ m, slot: idx + 1 }))
    .filter(({ m }) => !m.disabled);

  const actions: SlotActionScore[] = [];
  let bestFoeOffense = 0;
  let worstIncomingThreat = 0;

  // Cache pairwise threats once per AI active mon (cuts Doubles opponent-model latency!)
  const foeToAiThreat = new Map<SimPokemon, ReturnType<typeof evaluatePairwiseThreat>>();
  const aiToFoeThreat = new Map<SimPokemon, ReturnType<typeof evaluatePairwiseThreat>>();
  for (const t of aiActives) {
    const incoming = evaluatePairwiseThreat(battle, t.p, foeMon, false);
    aiToFoeThreat.set(t.p, incoming);
    foeToAiThreat.set(t.p, evaluatePairwiseThreat(battle, foeMon, t.p, false));
    if (incoming.expectedHpFrac > worstIncomingThreat) {
      worstIncomingThreat = incoming.expectedHpFrac;
    }
  }

  for (const { m, slot } of legalMoves) {
    const dexMv = Dex.moves.get(m.id);
    if (!dexMv.exists) continue;
    const acc = dexMv.accuracy === true ? 1 : (dexMv.accuracy ?? 100) / 100;

    if (dexMv.category === 'Status') {
      const stalled = Boolean((foeMon.volatiles as Record<string, unknown> | undefined)?.stall);
      const isProtect =
        dexMv.id === 'protect' ||
        dexMv.id === 'detect' ||
        dexMv.id === 'kingsshield' ||
        dexMv.id === 'spikyshield' ||
        dexMv.id === 'banefulbunker' ||
        dexMv.id === 'silktrap' ||
        dexMv.id === 'burningbulwark';
      const effTarget = m.target ?? dexMv.target;
      const statusTargets =
        isDoubles && needsDoublesExplicitTarget(effTarget) ? aiActives : [aiActives[0]];
      let bestS = -Infinity;
      let bestTgtSlot = aiActives[0].slot;
      for (const st of statusTargets) {
        let s = scoreStatusMove(battle, dexMv, foeMon, st.p, { isDoubles });
        if (isProtect && stalled) {
          s = Math.round(s * habits.protectRepeat * 2);
        } else if (isProtect && !stalled) {
          s = Math.max(s, isDoubles ? 55 : 22);
        }
        if (s > bestS) {
          bestS = s;
          bestTgtSlot = st.slot;
        }
      }
      if (bestS > 12) {
        const tgtStr = isDoubles && needsDoublesExplicitTarget(effTarget) ? ` +${bestTgtSlot}` : '';
        actions.push({
          token: `move ${slot}${tgtStr}`,
          weight: bestS / 80,
          kind: 'move',
          accuracy: acc,
        });
      }
      continue;
    }

    const effTarget = m.target ?? dexMv.target;
    const isSpread = isDoubles && (effTarget === 'allAdjacentFoes' || effTarget === 'allAdjacent');
    if (isSpread) {
      const spreadMult = aiActives.length > 1 ? 0.75 : 1.0;
      let spreadDmg = 0;
      let koCount = 0;
      for (const t of aiActives) {
        const threat = foeToAiThreat.get(t.p)!;
        const mvDetail = threat.moves.find((d) => d.moveId === dexMv.id);
        const dmg = (mvDetail?.expectedHpFrac ?? 0) * spreadMult;
        spreadDmg += dmg;
        if (dmg > bestFoeOffense) bestFoeOffense = dmg;
        if (dmg >= 0.96) koCount += 1;
      }
      const w = Math.max(0.05, spreadDmg * 2.4 + koCount * 3.4 + (spreadDmg >= 0.9 ? 1.0 : 0));
      actions.push({
        token: `move ${slot}`,
        weight: w,
        kind: 'move',
        accuracy: acc,
      });
      continue;
    }

    const targets = isDoubles && needsDoublesExplicitTarget(effTarget)
      ? aiActives
      : [aiActives[0]];

    for (const t of targets) {
      const threat = foeToAiThreat.get(t.p)!;
      const mvDetail = threat.moves.find((d) => d.moveId === dexMv.id);
      const dmg = mvDetail?.expectedHpFrac ?? 0;
      if (dmg > bestFoeOffense) bestFoeOffense = dmg;

      const koBonus =
        dmg >= 0.96
          ? 3.4 + (dexMv.priority > 0 ? 0.9 : 0)
          : dmg >= 0.5
            ? 1.0
            : 0;
      const w = Math.max(0.05, dmg * 2.4 + koBonus);
      const tgtStr = isDoubles && needsDoublesExplicitTarget(effTarget) ? ` +${t.slot}` : '';
      actions.push({
        token: `move ${slot}${tgtStr}`,
        weight: w,
        kind: 'move',
        accuracy: acc,
      });
    }
  }

  // Evaluate top defensive bench switch-in when foe is threatened or walled (across ALL active AI mons in Doubles)
  const isTrapped = Boolean(slotReq?.trapped || slotReq?.maybeTrapped);
  if (!isTrapped) {
    let curAdvSum = 0;
    for (const t of aiActives) {
      const curOff = foeToAiThreat.get(t.p)!;
      const curDef = aiToFoeThreat.get(t.p)!;
      curAdvSum += evaluateSpeedKoRace(battle, foeMon, t.p, curOff, curDef).advantageScore;
    }
    const curAdv = curAdvSum / aiActives.length;

    const benchScored: Array<{ slot: number; score: number }> = [];
    for (let bIdx = 0; bIdx < foeSide.pokemon.length; bIdx++) {
      const bMon = foeSide.pokemon[bIdx];
      if (!bMon || bMon.fainted || bMon.isActive) continue;
      const { hpLossFrac } = estimateSwitchHazardCost(bMon, battle);
      const postHp = bMon.hp / Math.max(1, bMon.maxhp) - hpLossFrac;
      if (postHp <= 0.25) continue;

      let bAdvSum = 0;
      let worstSwitchHit = 0;
      for (const t of aiActives) {
        const bOff = evaluatePairwiseThreat(battle, bMon, t.p, false);
        const bDef = evaluatePairwiseThreat(battle, t.p, bMon, false);
        bAdvSum += evaluateSpeedKoRace(battle, bMon, t.p, bOff, bDef).advantageScore;
        if (bDef.expectedHpFrac > worstSwitchHit) worstSwitchHit = bDef.expectedHpFrac;
      }
      const improve = bAdvSum / aiActives.length - curAdv;
      // Only consider switching into a genuinely safer resist/check
      if (improve >= 0.35 && worstSwitchHit < 0.65) {
        benchScored.push({ slot: bIdx + 1, score: improve * postHp });
      }
    }

    benchScored.sort((a, b) => b.score - a.score);
    const walledOrLethal = worstIncomingThreat >= 0.9 || bestFoeOffense < 0.12;
    const maxSwitches = walledOrLethal ? 2 : 1;
    for (const sw of benchScored.slice(0, maxSwitches)) {
      const swWeight = walledOrLethal
        ? (3.2 + sw.score * 1.4) * Math.max(0.45, habits.switchUnderThreat)
        : (1.2 + sw.score * 0.9) * Math.max(0.2, habits.switchUnderThreat);
      actions.push({
        token: `switch ${sw.slot}`,
        weight: swWeight,
        kind: 'switch',
        accuracy: 1,
      });
    }
  }

  if (actions.length === 0) {
    return [{ token: 'move 1', weight: 1, kind: 'move', accuracy: 1 }];
  }

  // Deduplicate tokens keeping highest weight
  const dedup = new Map<string, SlotActionScore>();
  for (const a of actions) {
    const prev = dedup.get(a.token);
    if (!prev || a.weight > prev.weight) dedup.set(a.token, a);
  }

  return Array.from(dedup.values())
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxPerSlot);
}

/**
 * M3 Opponent Action Predictor:
 * Produces top `oppK` realistic opponent joint actions with normalized prior+habit probabilities.
 */
export function predictOpponentActions(opts: {
  battle: Battle;
  aiSideId: BattleSideId;
  oppK: number;
  habits: HabitProbabilities;
}): OpponentCandidate[] {
  const { battle, aiSideId, oppK, habits } = opts;
  const aiSide = aiSideId === 'p1' ? battle.p1 : battle.p2;
  const foeSide = aiSideId === 'p1' ? battle.p2 : battle.p1;
  const isDoubles = foeSide.active.length > 1;

  if (!isDoubles) {
    const slot0 = generateFoeSlotActions(battle, foeSide, aiSide, 0, false, habits, Math.max(1, oppK));
    const total = slot0.reduce((s, a) => s + a.weight, 0) || 1;
    return slot0.map((a) => ({
      choice: a.token,
      prob: a.weight / total,
      kind: a.kind,
      accuracy: a.accuracy,
    }));
  }

  // Doubles: take top 2-3 per slot and combine into top oppK valid joint actions
  const perSlotCap = Math.min(3, Math.max(2, Math.ceil(Math.sqrt(oppK * 2))));
  const s0 = generateFoeSlotActions(battle, foeSide, aiSide, 0, true, habits, perSlotCap);
  const s1 = generateFoeSlotActions(battle, foeSide, aiSide, 1, true, habits, perSlotCap);

  const joint: OpponentCandidate[] = [];
  for (const a0 of s0) {
    for (const a1 of s1) {
      // Never switch both slots to the exact same bench slot
      if (a0.kind === 'switch' && a1.kind === 'switch' && a0.token === a1.token) continue;
      joint.push({
        choice: `${a0.token}, ${a1.token}`,
        prob: a0.weight * a1.weight,
        kind: a0.kind === 'switch' || a1.kind === 'switch' ? 'switch' : 'move',
        accuracy: Math.min(a0.accuracy, a1.accuracy),
      });
    }
  }

  joint.sort((a, b) => b.prob - a.prob);
  const sliced = joint.slice(0, Math.max(1, oppK));
  const total = sliced.reduce((s, x) => s + x.prob, 0) || 1;
  for (const x of sliced) x.prob /= total;
  return sliced;
}

/**
 * Lightweight in-battle player habit observer for C3/P8 (`aiPlayerModel` delta collection).
 */
export class BattleHabitObserver {
  private switchHits = 0;
  private switchOpps = 0;
  private protectRepeatHits = 0;
  private protectRepeatOpps = 0;
  private healHits = 0;
  private healOpps = 0;

  /**
   * Evaluate the final choices against the board as it was when the command was made.
   * The caller installs this candidate only if the simulator accepts the player's choices.
   * Nothing is learned from a partially queued pair, Undo, a forced pick or auto-default.
   */
  public afterChoices(battle: Battle, choices: string, canHealHp: boolean): BattleHabitObserver {
    const side = battle.p1;
    const req = side.activeRequest;
    if (!req || !('active' in req)) return this;

    const candidate = Object.assign(new BattleHabitObserver(), this);
    const bench = new Set<number>();
    side.pokemon.forEach((mon, idx) => {
      if (!mon.fainted && mon.hp > 0 && !side.active.includes(mon)) bench.add(idx + 1);
    });
    const tokens = choices.split(',').map(token => token.trim());
    const firstSlot = side.active.findIndex(mon => mon && !mon.fainted && mon.hp > 0);
    for (const [idx, token] of tokens.entries()) {
      if (token === 'pass') continue;
      const slot = req.active[idx];
      const actor = side.active[idx];
      const match = /^(move|switch) (\d+)(?: |$)/.exec(token);
      if (!slot || !actor || actor.fainted || !match) return this;
      const actionType = match[1] === 'switch' ? 'switch' : 'move';
      const index = Number(match[2]);
      const move = actionType === 'move' ? slot.moves[index - 1] : undefined;
      const canSwitch = !slot.trapped && !actor.trapped && bench.size > 0;
      if (actionType === 'move' && (!move || move.disabled)) return this;
      if (actionType === 'switch' && (!canSwitch || !bench.delete(index))) return this;

      candidate.observePlayerAction({
        battle, playerActive: actor, enemyActives: battle.p2.active, actionType, moveId: move?.id,
        canSwitch, hasHealInBag: canHealHp && idx === firstSlot,
      });
    }
    return candidate;
  }

  /** Count HP restored to a living active, using the HP before the item took effect. */
  public observeHpRecovery(before: number, maxHp: number): void {
    if (before > 0 && before / Math.max(1, maxHp) < 0.35) {
      this.healOpps += 1;
      this.healHits += 1;
    }
  }

  public observePlayerAction(opts: {
    actionType: 'move' | 'switch' | 'heal' | 'ball' | 'run' | 'undo';
    moveId?: string;
    playerActive?: SimPokemon;
    enemyActives: SimPokemon[];
    battle: Battle;
    hasHealInBag?: boolean;
    canSwitch?: boolean;
  }): void {
    const { actionType, moveId, playerActive, enemyActives, battle } = opts;
    if (!playerActive || playerActive.fainted) return;
    if (actionType === 'undo' || actionType === 'run') return;

    // 1. Switch under >= 2x or heavy damage threat
    let threatened = false;
    for (const foe of enemyActives) {
      if (!foe || foe.fainted) continue;
      const th = evaluatePairwiseThreat(battle, foe, playerActive, false);
      if (th.expectedHpFrac >= 0.65 || th.bestEff >= 2) {
        threatened = true;
        break;
      }
    }
    const canSwitch = opts.canSwitch ?? (!playerActive.trapped && playerActive.side.pokemon.some(
      mon => !mon.fainted && mon.hp > 0 && !playerActive.side.active.includes(mon)
    ));
    if (canSwitch && threatened && (actionType === 'move' || actionType === 'switch')) {
      this.switchOpps += 1;
      if (actionType === 'switch') this.switchHits += 1;
    }

    // 2. Consecutive Protect (when `volatiles.stall` is present)
    const stalled = Boolean((playerActive.volatiles as Record<string, unknown> | undefined)?.stall);
    if (stalled && actionType === 'move') {
      const req = playerActive.side.activeRequest;
      const slot = req && 'active' in req ? req.active[playerActive.side.active.indexOf(playerActive)] : undefined;
      const legal = slot?.moves.filter(m => !m.disabled && m.pp !== 0) ?? [];
      const protect = new Set(['protect', 'detect', 'kingsshield', 'spikyshield', 'banefulbunker']);
      if (legal.some(m => protect.has(m.id)) && legal.some(m => !protect.has(m.id))) {
        this.protectRepeatOpps += 1;
        if (moveId && protect.has(moveId)) this.protectRepeatHits += 1;
      }
    }

    // 3. Heal when low HP (< 35%)
    const hpFrac = playerActive.hp / Math.max(1, playerActive.maxhp);
    if (hpFrac < 0.35 && (actionType === 'heal' || actionType === 'move' || actionType === 'switch')) {
      if (opts.hasHealInBag === true || actionType === 'heal') {
        this.healOpps += 1;
        if (actionType === 'heal') this.healHits += 1;
      }
    }
  }

  public getDelta(): AiHabitDelta {
    // Store Beta [success, failure] increments
    return {
      switchUnderThreat: [this.switchHits, Math.max(0, this.switchOpps - this.switchHits)],
      protectRepeat: [this.protectRepeatHits, Math.max(0, this.protectRepeatOpps - this.protectRepeatHits)],
      healLowHp: [this.healHits, Math.max(0, this.healOpps - this.healHits)],
    };
  }

  public hasObservations(): boolean {
    return this.switchOpps > 0 || this.protectRepeatOpps > 0 || this.healOpps > 0;
  }
}
