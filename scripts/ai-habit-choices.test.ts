import assert from 'node:assert/strict';
import test from 'node:test';
import { RogueBattleSession, createRogueMon } from '../packages/battle-adapter/src/index.js';

function trainer(opts: { doubles?: boolean; noBench?: boolean; injured?: boolean; blocked?: boolean; secondThreat?: boolean } = {}) {
  const mon = (speciesId: string, ability: string, customMoves: string[]) => createRogueMon({
    uid: speciesId, speciesId, ability, customMoves, fixedIv: 31, level: 50, nature: 'Serious', rng: () => 0.35,
  });
  const lead = mon('garchomp', 'Rough Skin', ['protect', 'earthquake', 'dragonclaw', 'rockslide']);
  if (opts.injured) lead.currentHp = Math.ceil(lead.maxHp * 0.27);
  const players = [lead];
  const foes = [mon('blastoise', 'Torrent', ['icebeam', 'protect', 'surf', 'bite'])];
  if (opts.doubles) {
    players.push(mon('snorlax', 'Thick Fat', ['protect', 'rest', 'bodyslam', 'crunch']));
    foes.push(opts.secondThreat
      ? mon('machamp', 'No Guard', ['closecombat', 'protect'])
      : mon('pikachu', 'Static', ['quickattack', 'thunderbolt', 'protect', 'nuzzle']));
  }
  if (!opts.noBench) players.push(mon('venusaur', 'Overgrow', ['protect', 'sludgebomb', 'gigadrain', 'sleeppowder']));
  return new RogueBattleSession(players, foes, {
    kind: 'BOSS', enemyName: 'test', levelCap: 50, stage: 3, difficulty: 'AVERAGE',
    battleRole: 'RIVAL', doubles: opts.doubles, battleSeed: 'pair-doubles',
    activeCurses: opts.blocked ? ['curse_no_battle_heal'] : [],
  });
}

const protect = { type: 'move', moveSlot: 1 } as const;
const delta = (s: RogueBattleSession) => s.getAiBattleReport()?.habitDelta;

test('Queued or undone doubles actions do not teach an uncommitted switch', async () => {
  const plain = trainer({ doubles: true });
  const retry = trainer({ doubles: true });
  for (let i = 0; i < 2; i++) {
    await retry.submitActionAsync({ type: 'switch', partySlot: 3 });
    assert.equal(delta(retry), undefined);
    await retry.submitActionAsync({ type: 'undo' });
    assert.equal(delta(retry), undefined);
  }
  for (const s of [plain, retry]) {
    await s.submitActionAsync(protect);
    assert.equal(delta(s), undefined);
    await s.submitActionAsync(protect);
    assert.deepEqual(delta(s)?.switchUnderThreat, [0, 1]);
  }
  assert.deepEqual(delta(plain), delta(retry));
  assert.deepEqual(plain.getAiBattleReport()?.rivalIntelDelta, retry.getAiBattleReport()?.rivalIntelDelta);
  plain.dispose();
  retry.dispose();
});

test('No bench, a locked switch, or a rejected instruction is not a decision to stay', () => {
  const alone = trainer({ noBench: true, injured: true, blocked: true });
  alone.submitAction(protect, true);
  assert.equal(delta(alone), undefined);
  alone.dispose();

  const trapped = trainer();
  const p1 = (trapped as unknown as { battle: { p1: { activeRequest: { active: Array<{ trapped: boolean }> } } } }).battle.p1;
  p1.activeRequest.active[0].trapped = true;
  trapped.submitAction(protect);
  assert.equal(delta(trapped), undefined);
  trapped.dispose();

  const invalid = trainer();
  invalid.submitAction({ type: 'switch', partySlot: 99 });
  assert.equal(delta(invalid), undefined);
  invalid.dispose();
});

test('A legal voluntary switch still counts once, including after a rejected duplicate switch', () => {
  const s = trainer({ doubles: true });
  s.submitAction({ type: 'switch', partySlot: 3 });
  s.submitAction({ type: 'switch', partySlot: 3 });
  assert.equal(delta(s), undefined);
  s.submitAction(protect);
  assert.deepEqual(delta(s)?.switchUnderThreat, [1, 0]);
  s.dispose();
});

test('Only a known, legal HP item can create a missed healing opportunity', async () => {
  for (const available of [undefined, false, true]) {
    const s = trainer({ noBench: true, injured: true });
    await s.submitActionAsync(protect, available);
    if (available) assert.deepEqual(delta(s)?.healLowHp, [0, 1]);
    else assert.equal(delta(s), undefined);
    s.dispose();
  }
});

test('Actual HP restoration counts at pre-heal HP, rejected or non-HP items do not', async () => {
  const restore = { type: 'heal', itemId: 'max-potion', partySlot: 1 } as const;
  const blocked = trainer({ injured: true, blocked: true });
  const snapshot = await blocked.submitActionAsync(restore, true);
  assert.ok(snapshot.lastHealRejected);
  assert.equal(delta(blocked), undefined);
  assert.equal((blocked as unknown as { playerUsedHealInBattle: boolean }).playerUsedHealInBattle, false);
  blocked.dispose();

  const boost = trainer({ injured: true });
  boost.submitAction({ type: 'heal', itemId: 'x-attack' });
  assert.equal(delta(boost), undefined);
  boost.dispose();

  const s = trainer({ injured: true });
  const accepted = s.submitAction(restore, true);
  assert.ok(!accepted.lastHealRejected);
  assert.deepEqual(delta(s)?.healLowHp, [1, 0]);
  s.dispose();
});

test('Doubles slots cannot both use the same last bench member', () => {
  const s = trainer({ doubles: true, secondThreat: true });
  s.submitAction({ type: 'switch', partySlot: 3 });
  s.submitAction(protect);
  assert.deepEqual(delta(s)?.switchUnderThreat, [1, 0]);
  s.dispose();
});

test('Repeated Protect is observed only when both Protect and an alternative were legal', () => {
  for (const [moveSlot, disabled, expected] of [
    [1, false, [1, 0]], [2, false, [0, 1]], [2, true, undefined],
  ] as const) {
    const s = trainer({ noBench: true });
    s.submitAction(protect);
    if (disabled) {
      const internal = s as unknown as {
        battle: { p1: { activeRequest: { active: Array<{ moves: Array<{ disabled: boolean }> }> } } };
      };
      internal.battle.p1.activeRequest.active[0].moves[0].disabled = true;
    }
    s.submitAction({ type: 'move', moveSlot });
    assert.deepEqual(delta(s)?.protectRepeat, expected);
    s.dispose();
  }
});
