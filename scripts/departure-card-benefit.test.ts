import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTER_CARDS, getCampaignById, getCharacterCardById } from '../packages/rogue-core/src/index.js';
import { departureCardBenefit } from '../apps/web/src/utils/departureCardBenefit.js';

const show = (id: string, bagWipe = false, maxPokeballs?: number) =>
  departureCardBenefit(getCharacterCardById(id), bagWipe, maxPokeballs);

test('The two free options name their real starting advantage and follow configured amounts', () => {
  assert.equal(show('brendan'), '多带 500 元');
  assert.equal(show('may'), '多带 2 个超级球');
  assert.equal(departureCardBenefit({ ...getCharacterCardById('may'), startBonusGreatBalls: 4 }, false), '多带 4 个超级球');
});

test('Bag wipe removes gifts but keeps money and remaining passives', () => {
  assert.equal(show('brendan', true), show('brendan'));
  assert.equal(show('may', true), '野生捕获率 +8%');
  assert.equal(show('wally', true), '等级上限提升更快');
  assert.equal(show('dawn', true), '野生个体值下限 +3');
  assert.equal(show('steven', true), '裸包不赠携带物');
  assert.equal(show('marnie', true), '休息站精灵球 8.5 折');
});

test('The ball limit replaces every bonus ball and leaves non-ball items intact', () => {
  const limit = getCampaignById('pokeball_limit').maxPokeballsOverride;
  assert.notEqual(limit, undefined);
  assert.equal(show('may', false, limit), '野生捕获率 +8%');
  assert.equal(show('marnie', false, limit), '全复药×1');
  assert.equal(show('wally', false, limit), '进化奇石×1');
  assert.equal(show('dawn', false, limit), '文柚果×1 · 木子果×1');
});

test('Every current card has a concrete short label without mutating the card catalogue', () => {
  const before = structuredClone(CHARACTER_CARDS);
  for (const card of CHARACTER_CARDS) {
    for (const wipe of [true, false]) {
      const label = departureCardBenefit(card, wipe);
      assert.notEqual(label, card.passiveTagZh, card.id);
      assert.doesNotMatch(label, /undefined|NaN|\n/);
    }
  }
  assert.deepEqual(CHARACTER_CARDS, before);
});
