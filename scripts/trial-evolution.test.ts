import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon } from '../packages/battle-adapter/src/monFactory.js';
import { evolveRogueMon, getEffectiveSpeciesBst } from '../packages/battle-adapter/src/battleClient.js';
import type { RunState } from '../packages/shared/src/index.js';
import { trialEvolutionWarning } from '../apps/web/src/utils/trialEvolution.js';

function scenario(speciesId: string, patchMode = false) {
  const mon = createRogueMon({ speciesId, level: 40, patchMode });
  const run = { status: 'ACTIVE', equippedCardId: 'wally', party: [mon], patchMode,
    stats: { maxMonBstUsed: 405 }, bag: { evoItems: { 'thunder-stone': 1 } } } as unknown as RunState;
  return { run, mon };
}

test('Wally sees the danger before Combusken evolves without changing any party member', () => {
  const { run, mon } = scenario('combusken');
  const saved = structuredClone(run);
  assert.equal(trialEvolutionWarning(run, mon, 'blaziken'), '405 → 530，超出试炼上限 450');
  assert.deepEqual(run, saved);
  for (const card of ['brendan', undefined] as const) {
    assert.equal(trialEvolutionWarning({ ...run, equippedCardId: card }, mon, 'blaziken'), null);
  }
  run.stats.maxMonBstUsed = 451;
  assert.equal(trialEvolutionWarning(run, mon, 'blaziken'), null);
});

test('safe evolution, impossible branch and already over-limit Pokémon stay quiet', () => {
  for (const [id, target] of [['torchic','combusken'],['combusken','raichu'],['dragonair','dragonite']]) {
    const { run, mon } = scenario(id);
    assert.equal(trialEvolutionWarning(run, mon, target), null);
  }
});

test('item evolutions agree with real standard and patch forms without spending the stone', () => {
  for (const patch of [false, true]) {
    const { run, mon } = scenario('pikachu', patch);
    const copy = structuredClone(mon);
    const before = getEffectiveSpeciesBst(mon.speciesId, mon.item, mon.ability, patch);
    assert.ok(evolveRogueMon(copy, 'raichu', true, 'thunder-stone', patch));
    const after = getEffectiveSpeciesBst(copy.speciesId, copy.item, copy.ability, patch);
    assert.equal(trialEvolutionWarning(run, mon, 'raichu', 'thunder-stone'),
      before <= 450 && after > 450 ? `${before} → ${after}，超出试炼上限 450` : null);
    assert.equal(run.bag.evoItems?.['thunder-stone'], 1);
  }
});
