import { Dex, assert } from './common.mjs';
const accuracy = m => m.accuracy === true ? 1 : m.accuracy / 100;

// 固定的进攻脚本。只看自己的招式、双攻、双方当前属性和可用选项。不读对手招式、道具、能力值或 AI 选择。
function pick(p, foe, list) {
  let best = -1, slot = 0;
  for (const [i, el] of list.entries()) {
    if (el.disabled || el.pp === 0) continue;
    const m = Dex.moves.get(el.id);
    const typeMult = Dex.getImmunity(m.type, foe)
      ? 2 ** Dex.getEffectiveness(m.type, foe) : 0;
    const atk = p.storedStats[m.category === 'Physical' ? 'atk' : 'spa'];
    const score = typeMult * (m.basePower || 0) * accuracy(m) * atk * (p.getTypes().includes(m.type) ? 1.5 : 1);
    if (score > best) { best = score; slot = i + 1; }
  }
  return { slot: slot || 1, best };
}

function decide(sim) {
  const side = sim.p1;
  const req = side.activeRequest;
  const enemy = sim.p2.active[0];
  const foe = enemy ? (enemy.illusion ?? enemy).getTypes() : ['Normal'];
  if (req?.forceSwitch?.[0]) {
    const slots = side.pokemon.map((p, i) => ({ p, i }))
      .filter(({ p }) => !p.fainted && !p.isActive && p.hp > 0)
      .map(({ p, i }) => ({ slot: i + 1, rank: pick(p, foe, p.moveSlots).best }))
      .sort((a, b) => b.rank - a.rank);
    assert(slots.length);
    return { type: 'switch', partySlot: slots[0].slot };
  }
  assert(req?.active?.[0]?.moves?.length);
  return { type: 'move', moveSlot: pick(side.active[0], foe, req.active[0].moves).slot };
}

export { accuracy, decide };
