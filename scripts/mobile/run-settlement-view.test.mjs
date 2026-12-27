import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// Render both components with all image sources exhausted. No browser storage or network is needed.
const web = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const { renderToStaticMarkup } = web('react-dom/server');

function loadComponent(name, modules) {
  const file = new URL(`../../apps/web/src/components/${name}.tsx`, import.meta.url);
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file.pathname,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  runInNewContext(code, { exports, require: id => modules[id] });
  return exports;
}

const jsx = web('react/jsx-runtime');
const sprite = loadComponent('PokemonSprite', {
  react: web('react'),
  'react/jsx-runtime': jsx,
  '../utils/spriteCache': { getCachedSpriteUrls: () => ({ cacheKey: 'offline', urls: [] }) },
});
const { RunSettlementView } = loadComponent('RunSettlementView', {
  'react/jsx-runtime': jsx,
  'lucide-react': web('lucide-react'),
  '@rogue/assets/client': { getSpeciesZh: id => id },
  '@rogue/battle-adapter/dex': { getDexSpeciesById: id => id === 'flittle' ? { num: 955 } : undefined },
  './RunCharmsCursesTrigger': { RunCharmsCursesTrigger: () => '护符' },
  './PokemonSprite': sprite,
  './WfUi': { NoticeBar: ({ children }) => children },
});

const settlement = {
  score: 425, hubMoneyAwarded: 1550, buildingSuppliesAwarded: 1, difficultyRate: 0.85,
  scoreBreakdown: { baseTotal: 500 },
};
const party = [{ uid: 'one', speciesId: 'starter', level: 15 }];
const run = {
  status: 'DEFEAT', difficulty: 'AVERAGE', badges: 1, stats: { battlesWon: 4, monsCaught: 2 },
  party, partySnapshots: [{ stage: 0, labelZh: '起点', speciesIds: ['starter'] }], settlement,
};

function view(changes = {}, props = {}) {
  const tree = RunSettlementView({
    profile: { nickname: 'A', daycareGrowthCharges: 5 }, hofNicknameInput: 'B',
    ...props, run: { ...run, ...changes },
  });
  const html = renderToStaticMarkup(tree);
  function buttons(element) {
    if (Array.isArray(element)) return element.flatMap(buttons);
    if (!element?.props) return [];
    return element.type === 'button' ? [element.props] : buttons(element.props.children);
  }
  return { html, text: html.replace(/<[^>]+>/g, '').replace(/\s+/g, ''), buttons: buttons(tree) };
}

test('An ordinary result uses the actual final amounts once and keeps full scoreBreakdown collapsed by default', () => {
  const { html, text } = view();
  const paid = settlement.hubMoneyAwarded.toLocaleString().replace(/\s+/g, '');
  assert.equal(text, `冒险结算425分徽章1胜场4收服2城镇到账资金+₽${paid}建材+1再来一局返回城镇`);
  assert.doesNotMatch(html, /<details|<summary|奖励明细|积分明细|评分明细|战史快照/);
  assert.doesNotMatch(view({ settlement: undefined }).text, /到账|分|建材/);
  assert.match(view({ settlement: { score: 0, hubMoneyAwarded: 0, buildingSuppliesAwarded: 0 } }).text, /0分.*资金\+₽0建材\+0/);

  const detailed = view({
    settlement: {
      ...settlement,
      scoreBreakdown: {
        baseTotal: 500,
        totalMult: 0.85,
        difficultyLabelZh: '普通',
        difficultyMult: 1.0,
        baseItems: [
          { labelZh: '推进徽章', detailZh: '1 枚', points: 600 },
          { labelZh: '传说宝可梦扣分', points: -100 },
        ],
        additiveModifiers: [{ labelZh: '补丁模式', deltaPct: -0.15 }],
      },
    },
  });
  assert.match(detailed.html, /<details[^>]*><summary/);
  assert.doesNotMatch(detailed.html, /<details[^>]*\bopen\b/);
  assert.match(detailed.text, /评分明细基础500×0\.85▾推进徽章\(1枚\)\+600传说宝可梦扣分-100普通×1\.00补丁模式-15%/);
});

test('Only earned extras appear, and capped training charges are not reported as a new credit', () => {
  const { text } = view({
    activeCharms: ['charm_wild_count'],
    settlement: {
      ...settlement, berriesMatured: 3, safariBallsAwarded: 2, daycareGrowthAwarded: true,
      hubLevelsGained: [{ monUid: 'a', speciesId: 'starter', source: 'daycare', fromLevel: 6, toLevel: 7, canEvolveNow: true }],
    },
  });
  assert.match(text, /树果待收\+3颗.*原野球\+2.*免费特训可用5次/);
  assert.match(text, /starterLv\.6→7寄放可进化.*护符/);
});

test('Small growth icons leave the name and levels clear when images fail in either settlement', () => {
  const hubLevelsGained = [
    { monUid: 'a', speciesId: 'flittle', nameZh: '飘飘雏', source: 'starter', fromLevel: 10, toLevel: 15 },
  ];
  const ordinary = view({ settlement: { ...settlement, hubLevelsGained } });
  const lap = view({
    status: 'VICTORY',
    victoryLap: { settlement: {
      totalWins: 1, difficulty: 'BRUTAL', hubMoneyAwarded: 0, buildingSuppliesAwarded: 0,
      milestoneSuppliesAwarded: 0, newlyClaimedMilestones: [], hubLevelsGained,
    } },
  });
  for (const { text } of [ordinary, lap]) {
    assert.match(text, /局外成长.*飘飘雏Lv\.10→15/);
    assert.doesNotMatch(text, /#955/);
  }
  const team = view({ status: 'VICTORY', party: [{ uid: 'a', speciesId: 'flittle', dexNum: 955, level: 35 }] });
  assert.match(team.text, /#955flittleLv\.35/, 'full-size fallback is unchanged');
});

test('Ranked victories keep the signature and next challenge. Easy and seasonal clears remain ineligible', () => {
  const win = { status: 'VICTORY' };
  const report = view(win).text;
  assert.match(report, /荣登名人堂！.*确认署名.*starterLv\.15.*开启冠军连战/);
  assert.doesNotMatch(report, /战史快照|起点/);
  for (const change of [{ difficulty: 'EASY' }, { seasonalEventId: 'christmas' }]) {
    const unranked = view({ ...win, ...change }).text;
    assert.match(unranked, change.difficulty ? /冒险通关！.*不计入榜单与名人堂/ : /冬夜收集通关！/);
    assert.doesNotMatch(unranked, /荣登名人堂|确认署名|开启冠军连战|战史快照|起点/);
  }
  const lap = { settlement: {
    totalWins: 6, difficulty: 'BRUTAL', hubMoneyAwarded: 700, buildingSuppliesAwarded: 3,
    milestoneSuppliesAwarded: 2, newlyClaimedMilestones: [5],
    defeatedOpponents: [{ nickname: '逐场名单', matchNumber: 1, partySpeciesIds: ['starter'] }],
  } };
  const { text } = view({ ...win, victoryLap: lap });
  assert.match(text, /冠军连战终局.*6胜.*连战金币\+₽700.*连战建材\+5.*5连胜里程碑.*冒险战绩425分.*冒险到账/);
  assert.match(text, /已含5连胜里程碑奖励2建材/);
  assert.doesNotMatch(text, /开启冠军连战|逐场名单|本次击败冠军|战史快照|起点/);
});

test('Retry and return still use the existing close action. Failed close keeps the player here', async () => {
  const calls = [];
  let ok = false;
  const { buttons } = view({}, {
    onAbandonRun: async () => { calls.push('finish'); return ok; },
    onGoTown: () => calls.push('town'),
  });
  assert.deepEqual(calls, []);
  const [retry, town] = buttons;
  await town.onClick();
  assert.deepEqual(calls, ['finish']);
  ok = true;
  retry.onClick();
  await town.onClick();
  assert.deepEqual(calls, ['finish', 'finish', 'finish', 'town']);
  assert(view({}, { busyNodeAction: true }).buttons.every(b => b.disabled));
});
