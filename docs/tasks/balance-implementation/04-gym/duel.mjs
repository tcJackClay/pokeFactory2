// Offline paired battles, using the original study's fixed teams and pilot.
// Run with node --import tsx docs/tasks/balance-implementation/04-gym/duel.mjs
import assert from 'node:assert/strict';
import { balanceRoom } from '../../../../scripts/balance-run-fixture.ts';
import { fixture, play } from '../../gameplay-balance/evidence/reference.mjs';

const start = Number(process.argv[2] ?? 0);
const end = Number(process.argv[3] ?? 192);
assert(Number.isInteger(start) && Number.isInteger(end) && end > start && start >= 0);
const tally = { games: end - start, beforeWins: 0, afterWins: 0, improved: 0, lost: 0, beforeAlive: 0, afterAlive: 0 };
console.log('seed,line,second,before,after,aliveBefore,aliveAfter,turnsBefore,turnsAfter,fallbackBefore,fallbackAfter,timeoutBefore,timeoutAfter');
for (let i = start; i < end; i++) {
  const { seed, line, enc, party, battleSeed } = fixture(i, 3);
  const game = await balanceRoom(seed, 3, 'BOSS');
  game.run.party = structuredClone(party);
  const { encounter } = await game.enter();
  assert.equal(encounter.battleEnemyName ?? encounter.enemyName, enc.enemyName);
  assert.equal(encounter.initialWeather, enc.initialWeather);
  assert.equal(encounter.initialTerrain, enc.initialTerrain);
  const team = encounter.enemyTeam;
  assert.equal(team.length, 5);
  // The original study gives enemies positional IDs. Keep that convention for both arms.
  team.forEach((m, j) => {
    m.uid = 'e' + j;
    if (j !== 1) assert.deepEqual(m, enc.enemyTeam[j]);
    assert.equal(m.speciesId, enc.enemyTeam[j].speciesId);
    assert.equal(m.level, enc.enemyTeam[j].level);
  });
  const a = play(3, battleSeed, party, enc, enc.enemyTeam);
  const b = play(3, battleSeed, party, enc, team);
  for (const r of [a, b]) {
    assert.ok(['WIN', 'LOSE'].includes(r[0]), seed + ' unfinished');
    assert.equal(r[5], 0, seed + ' AI timeout');
  }
  tally.beforeWins += Number(a[0] === 'WIN');
  tally.afterWins += Number(b[0] === 'WIN');
  tally.improved += Number(a[0] === 'LOSE' && b[0] === 'WIN');
  tally.lost += Number(a[0] === 'WIN' && b[0] === 'LOSE');
  tally.beforeAlive += a[1];
  tally.afterAlive += b[1];
  console.log([seed, line, team[1].speciesId, a[0], b[0], a[1], b[1], a[3], b[3], a[4], b[4], a[5], b[5]].join(','));
}
console.error(JSON.stringify(tally));
