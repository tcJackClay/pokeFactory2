// 输入 sparring.mjs、middle.mjs、levels.mjs、gear.mjs、available.mjs 按行输出的文件。不接受漏种子、重复样本或错组。
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const raw = process.argv.slice(2).flatMap(file =>
  readFileSync(file, 'utf8').trim().split(/\r?\n/).filter(Boolean).flatMap(line => JSON.parse(line)));
const stages = [3, 4, 5, 6, 7, 13, 14];
const groups = Object.fromEntries(stages.map(stage => [stage, []]));
const records = raw.filter(r => r.stage).sort((a, b) => a.i - b.i || a.stage - b.stage);
const levels = new Map(raw.filter(r => r.result).map(r => [r.i, r]));
assert.equal(levels.size, 192);
assert.equal(raw.length, 192 * 13);
const fifth = new Map(records.filter(r => r.stage === 5).map(r => [r.i, r]));
for (const { mid, ...r } of raw.filter(r => r.mid)) {
  assert.equal(r.i % 2, r.line);
  if (mid === 5) {
    const existing = fifth.get(r.i);
    assert(existing && !existing.after && r.after);
    Object.assign(existing, r);
  } else {
    assert([6, 7].includes(mid) && r.before);
    records.push({ ...r, stage: mid });
  }
}
records.sort((a, b) => a.i - b.i || a.stage - b.stage);
const equipment = new Map(raw.filter(r => r.gearStage).map(r => [r.i + '/' + r.gearStage, r]));
assert.equal(equipment.size, 384);
const reachable = new Map(raw.filter(r => r.shelfStage).map(r => [r.i + '/' + r.shelfStage, r]));
assert.equal(reachable.size, 384);
for (const r of records) {
  if ([6, 7].includes(r.stage)) {
    const gear = equipment.get(r.i + '/' + r.stage);
    assert.equal(gear.line, r.line);
    r.geared = gear.geared;
    assert(r.geared);
    const shelf = reachable.get(r.i + '/' + r.stage);
    assert(shelf && shelf.line === r.line && Number.isInteger(shelf.mask) && shelf.mask >= 0 && shelf.mask <= 7);
    r.mask = shelf.mask;
    r.sourced = shelf.mask === 0 ? r.before : shelf.mask === 7 ? r.geared : shelf.sourced;
    assert(r.sourced);
  }
  assert.equal(r.line, r.i % 2);
  assert.equal(r.i, groups[r.stage].length);
  if (r.stage === 4) {
    const extra = levels.get(r.i);
    assert.equal(extra.line, r.line);
    r.lower = extra.result;
    assert.equal(r.changed.length, 1);
  }
  if ([5, 6].includes(r.stage)) assert.equal(r.changed.length, 1);
  if (r.stage === 14 && !r.changed.length) assert.deepEqual(r.before, r.after);
  for (const result of [r.before, r.after, r.lower, r.geared, r.sourced].filter(Boolean)) {
    const [status, p, e, turn, fallback, timeout] = result;
    assert(['WIN', 'LOSE', 'ONGOING'].includes(status));
    assert([p, e, turn, fallback, timeout].every(n => Number.isInteger(n) && n >= 0));
    assert(p <= 6 && e <= 6 && turn <= 60);
  }
  groups[r.stage].push(r);
}
for (const rows of Object.values(groups)) assert.equal(rows.length, 192);

const win = res => res[0] === 'WIN';
const complete = res => res[0] !== 'ONGOING';
const altered = res => Boolean(res[4] || res[5]);
const sum = (rows, fn) => rows.reduce((s, r) => s + Number(fn(r)), 0);
const mean = (rows, fn) => rows.length ? sum(rows, fn) / rows.length : null;
function metrics(rows) {
  const done = rows.filter(complete);
  return {
    n: rows.length, done: done.length, wins: sum(done, win), playerLeft: mean(done, r => r[1]),
    enemyLeft: mean(done, r => r[2]), turns: mean(done, r => r[3]),
    fallbackBattles: sum(rows, r => r[4] > 0), fallbackDecisions: sum(rows, r => r[4]),
    timeouts: sum(rows, r => r[5]),
  };
}

function paired(rows, key) {
  const pairs = rows.filter(r => complete(r.before) && complete(r[key]));
  return {
    n: rows.length, done: pairs.length,
    before: metrics(pairs.map(r => r.before)), after: metrics(pairs.map(r => r[key])),
    becameWin: sum(pairs, r => !win(r.before) && win(r[key])),
    becameLoss: sum(pairs, r => win(r.before) && !win(r[key])),
    improved: sum(pairs, r => r[key][1] > r.before[1]),
    worsened: sum(pairs, r => r[key][1] < r.before[1]),
    leftChange: mean(pairs, r => r[key][1] - r.before[1]),
    turnChange: mean(pairs, r => r[key][3] - r.before[3]),
  };
}
function split(rows, key) {
  return {
    all: paired(rows, key),
    firstLine: paired(rows.filter(r => r.line === 0), key),
    secondLine: paired(rows.filter(r => r.line === 1), key),
    noFallback: paired(rows.filter(r => !altered(r[key]) && !altered(r.before)), key),
    first80: paired(rows.filter(r => r.i % 48 < 20), key),
    remaining112: paired(rows.filter(r => r.i % 48 >= 20), key),
  };
}

const actual = records.flatMap(r => [r.before, r.lower, r.geared,
  ...(r.mask > 0 && r.mask < 7 ? [r.sourced] : []), ...(r.changed?.length ? [r.after] : [])].filter(Boolean));
const totals = {
  actual: metrics(actual),
  controls: Object.fromEntries(stages.map(k => [k, metrics(groups[k].map(r => r.before))])),
  fewerSets: split(groups[4], 'after'), lower: split(groups[4], 'lower'),
  gym5: split(groups[5], 'after'), gym6: split(groups[6], 'after'),
  gear6: split(groups[6], 'geared'), gear7: split(groups[7], 'geared'),
  sourced6: split(groups[6], 'sourced'), sourced7: split(groups[7], 'sourced'),
  rival: split(groups[14], 'after'),
  rivalTouched: split(groups[14].filter(r => r.changed.length), 'after'),
};
console.log(JSON.stringify({ totals, records }));
