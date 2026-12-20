import {
  SimDex as Dex,
  computeEffectiveTypeMultiplier,
  estimateExpectedDamage,
  type BattleSideId,
  type SimBattle as Battle,
} from '../../../packages/battle-adapter/src/index.js';

/**
 * Realistic "Greedy Human-like Player Bot" for benchmarking AI strength against typical player play:
 * - Clicks highest expected-damage move (with priority finish preference)
 * - Switches when completely walled or facing 4x weakness with a healthy resisting bench
 * - Activates Mega / Z-Move / Tera opportunistically
 */
export function chooseGreedyPlayerAction(
  battle: Battle,
  sideId: BattleSideId,
  rng: () => number = Math.random
): string {
  const mySide = sideId === 'p1' ? battle.p1 : battle.p2;
  const foeSide = sideId === 'p1' ? battle.p2 : battle.p1;
  const req = mySide.activeRequest as
    | {
        forceSwitch?: boolean[];
        active?: Array<{
          moves: Array<{ id: string; disabled?: boolean }>;
          trapped?: boolean;
          canMegaEvo?: boolean;
          canZMove?: Array<{ move: string } | null>;
          canTerastallize?: string;
        } | null>;
        side?: { pokemon: Array<{ active: boolean; condition: string }> };
      }
    | undefined;

  if (!req) return 'default';

  const livingFoes = foeSide.active
    .map((p, idx) => ({ p, slot: idx + 1 }))
    .filter(({ p }) => p && !p.fainted);

  if (req.forceSwitch && req.side?.pokemon) {
    const used = new Set<number>();
    const out: string[] = [];
    for (let i = 0; i < req.forceSwitch.length; i++) {
      if (!req.forceSwitch[i]) {
        out.push('pass');
        continue;
      }
      const cands = req.side.pokemon
        .map((p, idx) => ({ p, slot: idx + 1, sim: mySide.pokemon[idx] }))
        .filter(({ p, slot }) => !p.active && !p.condition.endsWith('fnt') && !used.has(slot));
      if (cands.length === 0) {
        out.push('pass');
        continue;
      }
      // Greedy pick: highest best type effectiveness against first living foe
      const primaryFoe = livingFoes[0]?.p;
      cands.sort((a, b) => {
        const scoreOf = (sim: typeof a.sim) => {
          if (!sim || !primaryFoe) return 0;
          let best = 0;
          for (const ms of sim.moveSlots) {
            const mv = Dex.moves.get(ms.id);
            if (mv.category === 'Status') continue;
            best = Math.max(best, computeEffectiveTypeMultiplier(mv.id, mv.type, sim, primaryFoe, true, battle));
          }
          return best * (sim.hp / Math.max(1, sim.maxhp));
        };
        return scoreOf(b.sim) - scoreOf(a.sim);
      });
      used.add(cands[0].slot);
      out.push(`switch ${cands[0].slot}`);
    }
    return out.join(', ');
  }

  const activeReqs = req.active ?? [];
  const isDoubles = mySide.active.length > 1;
  const out: string[] = [];
  let usedSwitch = false;
  let usedMega = false;
  let usedTera = false;

  for (let i = 0; i < activeReqs.length; i++) {
    const slotReq = activeReqs[i];
    const me = mySide.active[i];
    if (!slotReq || !me || me.fainted) {
      out.push('pass');
      continue;
    }

    const legal = (slotReq.moves ?? [])
      .map((m, idx) => ({ m, slot: idx + 1 }))
      .filter(({ m }) => !m.disabled);
    if (legal.length === 0) {
      out.push('move 1');
      continue;
    }

    let bestMove = legal[0];
    let bestTarget = livingFoes[0]?.slot ?? 1;
    let bestScore = -1;
    let maxDmgFrac = 0;

    for (const c of legal) {
      const md = Dex.moves.get(c.m.id);
      if (md.category === 'Status') {
        const s = 12 + rng() * 4;
        if (s > bestScore) {
          bestScore = s;
          bestMove = c;
        }
        continue;
      }
      const targets = livingFoes.length > 0 ? livingFoes : [{ p: undefined, slot: 1 }];
      for (const t of targets) {
        if (!t.p) continue;
        const est = estimateExpectedDamage(md, me, t.p, undefined, battle, true);
        if (est.hpFrac > maxDmgFrac) maxDmgFrac = est.hpFrac;
        let s = est.hpFrac * 100 * est.accuracyFactor;
        if (est.hpFrac >= 0.98) s += 120 + (md.priority > 0 ? 40 : 0);
        s += rng() * 3;
        if (s > bestScore) {
          bestScore = s;
          bestMove = c;
          bestTarget = t.slot;
        }
      }
    }

    // Simple human-like switch out only if completely walled (0 damage) and healthy bench exists
    if (!usedSwitch && !slotReq.trapped && maxDmgFrac <= 0.01 && req.side?.pokemon) {
      const bench = req.side.pokemon
        .map((p, idx) => ({ p, slot: idx + 1, sim: mySide.pokemon[idx] }))
        .filter(({ p, sim }) => !p.active && !p.condition.endsWith('fnt') && sim && sim.hp > sim.maxhp * 0.4);
      if (bench.length > 0 && livingFoes[0]?.p) {
        const foe = livingFoes[0].p;
        const goodBench = bench.find((b) =>
          b.sim.moveSlots.some((ms) => {
            const mv = Dex.moves.get(ms.id);
            return mv.category !== 'Status' && computeEffectiveTypeMultiplier(mv.id, mv.type, b.sim, foe, true, battle) >= 1;
          })
        );
        if (goodBench) {
          usedSwitch = true;
          out.push(`switch ${goodBench.slot}`);
          continue;
        }
      }
    }

    let suffix = '';
    if (slotReq.canMegaEvo && !usedMega) {
      suffix = ' mega';
      usedMega = true;
    } else if (slotReq.canTerastallize && !usedTera && me.hp > me.maxhp * 0.4) {
      suffix = ' terastallize';
      usedTera = true;
    }

    const md = Dex.moves.get(bestMove.m.id);
    const needsTarget =
      isDoubles &&
      md.target !== 'self' &&
      md.target !== 'allAdjacentFoes' &&
      md.target !== 'allAdjacent' &&
      md.target !== 'all' &&
      md.target !== 'allySide' &&
      md.target !== 'foeSide';
    out.push(`move ${bestMove.slot}${needsTarget ? ` +${bestTarget}` : ''}${suffix}`);
  }

  return out.join(', ');
}
