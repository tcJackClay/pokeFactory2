import assert from 'node:assert/strict';
import type { BattleGimmickId } from '../../../packages/shared/src/index.js';
import {
  assertSimHpSafety,
  assertSnapshotInvariants,
  createAuditSession,
  makeTestMon,
  pickAutoPlayerAction,
  seededRng,
  type AuditCaseDef,
  type AuditRunOptions,
  type AuditSuiteDef,
  type TestMonSpec,
} from '../harness.js';

interface RosterArchetype extends TestMonSpec {
  label: string;
}

/**
 * Diverse competitive archetypes spanning all 18 types, weather setters, terrain setters,
 * immunity/defense/offense/priority abilities, hazards, screens, and held items.
 */
const ARCHETYPE_POOL: RosterArchetype[] = [
  { label: '晴天喷火龙(MegaY)', speciesId: 'charizard', ability: 'Blaze', item: 'Charizardite Y', moves: ['flamethrower', 'airslash', 'solarbeam', 'dragonpulse'], teraType: 'Fire' },
  { label: '降雨大嘴鸥', speciesId: 'pelipper', ability: 'Drizzle', item: 'Heavy-Duty Boots', moves: ['surf', 'hurricane', 'icebeam', 'roost'], teraType: 'Water' },
  { label: '扬沙班基拉斯', speciesId: 'tyranitar', ability: 'Sand Stream', item: 'Assault Vest', moves: ['crunch', 'stoneedge', 'earthquake', 'icebeam'], teraType: 'Rock' },
  { label: '降雪阿罗拉九尾', speciesId: 'ninetalesalola', ability: 'Snow Warning', item: 'Light Clay', moves: ['blizzard', 'moonblast', 'auroraveil', 'freezedry'], teraType: 'Ice' },
  { label: '电气场地卡璞鸣鸣', speciesId: 'tapukoko', ability: 'Electric Surge', item: 'Life Orb', moves: ['thunderbolt', 'dazzlinggleam', 'grassknot', 'voltswitch'], teraType: 'Electric' },
  { label: '青草场地轰擂金刚猩', speciesId: 'rillaboom', ability: 'Grassy Surge', item: 'Choice Band', moves: ['grassyglide', 'woodhammer', 'knockoff', 'drainpunch'], teraType: 'Grass' },
  { label: '精神场地爱管侍', speciesId: 'indeedee', ability: 'Psychic Surge', item: 'Choice Specs', moves: ['expandingforce', 'shadowball', 'dazzlinggleam', 'hypervoice'], teraType: 'Psychic' },
  { label: '薄雾场地卡璞鳍鳍', speciesId: 'tapufini', ability: 'Misty Surge', item: 'Leftovers', moves: ['surf', 'moonblast', 'icebeam', 'calmmind'], teraType: 'Fairy' },
  { label: '破格双斧战龙', speciesId: 'haxorus', ability: 'Mold Breaker', item: 'Lum Berry', moves: ['dragonclaw', 'earthquake', 'poisonjab', 'swordsdance'], teraType: 'Dragon' },
  { label: '食土拖拖蚓', speciesId: 'orthworm', ability: 'Earth Eater', item: 'Rocky Helmet', moves: ['bodypress', 'ironhead', 'stealthrock', 'irondefense'], teraType: 'Steel' },
  { label: '飘浮拉帝欧斯', speciesId: 'latios', ability: 'Levitate', item: 'Soul Dew', moves: ['psychic', 'dragonpulse', 'aurasphere', 'thunderbolt'], teraType: 'Dragon' },
  { label: '技术高手巨钳螳螂', speciesId: 'scizor', ability: 'Technician', item: 'Life Orb', moves: ['bulletpunch', 'bugbite', 'aerialace', 'swordsdance'], teraType: 'Steel' },
  { label: '妖精皮肤仙子伊布', speciesId: 'sylveon', ability: 'Pixilate', item: 'Throat Spray', moves: ['hypervoice', 'psyshock', 'shadowball', 'calmmind'], teraType: 'Fairy' },
  { label: '洁净之盐盐石巨灵', speciesId: 'garganacl', ability: 'Purifying Salt', item: 'Leftovers', moves: ['saltcure', 'bodypress', 'recover', 'stealthrock'], teraType: 'Rock' },
  { label: '化学变化气体双弹瓦斯', speciesId: 'weezinggalar', ability: 'Neutralizing Gas', item: 'Black Sludge', moves: ['sludgebomb', 'strangesteam', 'flamethrower', 'willowisp'], teraType: 'Poison' },
  { label: '恶作剧之心风妖精', speciesId: 'whimsicott', ability: 'Prankster', item: 'Focus Sash', moves: ['moonblast', 'energyball', 'tailwind', 'taunt'], teraType: 'Grass' },
  { label: '大力士玛力露丽', speciesId: 'azumarill', ability: 'Huge Power', item: 'Sitrus Berry', moves: ['liquidation', 'playrough', 'aquajet', 'superpower'], teraType: 'Water' },
  { label: '纯朴沼王', speciesId: 'quagsire', ability: 'Unaware', item: 'Leftovers', moves: ['earthquake', 'scald', 'toxic', 'recover'], teraType: 'Ground' },
  { label: '画皮谜拟丘', speciesId: 'mimikyu', ability: 'Disguise', item: 'Life Orb', moves: ['shadowclaw', 'playrough', 'shadowsneak', 'swordsdance'], teraType: 'Ghost' },
  { label: '蓄电雷伊布', speciesId: 'jolteon', ability: 'Volt Absorb', item: 'Air Balloon', moves: ['thunderbolt', 'shadowball', 'alluringvoice', 'weatherball'], teraType: 'Electric' },
  { label: '不服输仆刀将军', speciesId: 'kingambit', ability: 'Defiant', item: 'Black Glasses', moves: ['kowtowcleave', 'ironhead', 'suckerpunch', 'swordsdance'], teraType: 'Dark' },
  { label: '多重鳞片快龙', speciesId: 'dragonite', ability: 'Multiscale', item: 'Heavy-Duty Boots', moves: ['extremespeed', 'earthquake', 'firepunch', 'dragondance'], teraType: 'Normal' },
  { label: '有色眼镜远古巨蜓', speciesId: 'yanmega', ability: 'Tinted Lens', item: 'Choice Specs', moves: ['bugbuzz', 'airslash', 'gigadrain', 'psychic'], teraType: 'Bug' },
  { label: '胆量袋兽', speciesId: 'kangaskhan', ability: 'Scrappy', item: 'Silk Scarf', moves: ['bodyslam', 'drainpunch', 'crunch', 'fakeout'], teraType: 'Normal' },
];

const WEATHERS = ['', 'sunnyday', 'raindance', 'sandstorm', 'snow'] as const;
const TERRAINS = ['', 'electricterrain', 'grassyterrain', 'psychicterrain', 'mistyterrain'] as const;
const CHARM_POOL = ['charm_crit', 'charm_adaptability', 'charm_grace', 'charm_flinch', 'charm_priority', 'charm_endure', 'charm_pressure', 'charm_unaware', 'charm_torment'];
const CURSE_POOL = ['curse_crit', 'curse_adaptability', 'curse_flinch', 'curse_pressure', 'curse_unaware', 'curse_torment', 'curse_item_shuffle'];
const GIMMICK_SETS: BattleGimmickId[][] = [
  ['mega', 'tera'],
  ['dynamax', 'tera'],
  ['mega', 'zmove', 'dynamax', 'tera'],
  [],
];

function pickDistinct<T>(arr: readonly T[], count: number, rand: () => number): T[] {
  const copy = [...arr];
  const out: T[] = [];
  for (let i = 0; i < count && copy.length > 0; i++) {
    const idx = Math.floor(rand() * copy.length);
    out.push(copy.splice(idx, 1)[0]);
  }
  return out;
}

export const multiRoundFuzzSuite: AuditSuiteDef = {
  id: 'multi-round',
  title: '多轮随机组合实战压力与不变量巡检',
  description: '在单打/双打、多天气、多场地、多特性、多道具、护符/诅咒与四大机制组合下连续执行多轮多回合实战，逐回合验证不变量',
  buildCases: (opts: AuditRunOptions) => {
    const rounds = Math.max(4, opts.rounds);
    const cases: AuditCaseDef[] = [];

    for (let r = 0; r < rounds; r++) {
      const roundSeed = `${opts.seed}-r${r + 1}`;
      const rand = seededRng(roundSeed);
      const isDoubles = r % 3 === 2;
      const weather = WEATHERS[r % WEATHERS.length];
      const terrain = TERRAINS[Math.floor(r / 2) % TERRAINS.length];
      const teamSize = isDoubles ? 4 : 3;
      const playerSpecs = pickDistinct(ARCHETYPE_POOL, teamSize, rand);
      const enemySpecs = pickDistinct(ARCHETYPE_POOL, teamSize, rand);
      const gimmicks = GIMMICK_SETS[r % GIMMICK_SETS.length];
      const activeCharms = r % 2 === 0 ? [CHARM_POOL[r % CHARM_POOL.length]] : [];
      const activeCurses = r % 4 === 1 ? [CURSE_POOL[r % CURSE_POOL.length]] : [];
      const difficulty = (['EASY', 'AVERAGE', 'BRUTAL'] as const)[r % 3];

      const envLabel = [
        isDoubles ? '2v2' : '1v1',
        difficulty,
        weather || '无天气',
        terrain || '无场地',
        activeCharms[0] ?? '无护符',
      ].join(' / ');

      cases.push({
        id: `multi-round-${String(r + 1).padStart(2, '0')}`,
        name: `第 ${r + 1}/${rounds} 轮综合实战 [${envLabel}]`,
        tags: ['multi-round', isDoubles ? 'doubles' : 'singles', difficulty.toLowerCase()],
        run: () => {
          const pMons = playerSpecs.map((sp, i) =>
            makeTestMon({ ...sp, level: 55, uid: `r${r}_p${i}_${sp.speciesId}` })
          );
          const eMons = enemySpecs.map((sp, i) =>
            makeTestMon({ ...sp, level: 55, uid: `r${r}_e${i}_${sp.speciesId}` })
          );

          const session = createAuditSession(pMons, eMons, {
            kind: r % 4 === 0 ? 'BOSS' : 'TRAINER',
            doubles: isDoubles,
            difficulty,
            stage: (r % 12) + 1,
            initialWeather: weather || undefined,
            initialTerrain: terrain || undefined,
            enabledGimmicks: gimmicks,
            enemyEnabledGimmicks: gimmicks,
            enemyGimmicksEnabled: gimmicks.length > 0 && r % 2 === 1,
            gimmickCharges: Object.fromEntries(gimmicks.map((g) => [g, true])),
            isKeyBattle: true,
            activeCharms,
            activeCurses,
            battleSeed: roundSeed,
          });

          let snap = session.getSnapshot();
          assertSnapshotInvariants(snap, `${roundSeed}:init`);
          assertSimHpSafety(session, `${roundSeed}:init`);

          const maxSteps = isDoubles ? 36 : 18;
          let turnsProgressed = 0;
          let lastTurn = snap.turn;
          let usedReviveInRound = false;

          for (let step = 0; step < maxSteps && snap.outcome === 'ONGOING'; step++) {
            // Exercise mid-battle Revive once per fuzz round when a teammate has fainted and not force-switching
            const canExerciseRevive =
              !usedReviveInRound &&
              !snap.forceSwitch &&
              !snap.reviving &&
              (snap.pendingDoublesChoices?.length ?? 0) === 0 &&
              snap.playerParty.some((m) => m.fainted);
            const action = canExerciseRevive
              ? ({ type: 'heal', itemId: r % 2 === 0 ? 'revive' : 'max-revive' } as const)
              : pickAutoPlayerAction(snap, rand);
            if (canExerciseRevive) usedReviveInRound = true;
            snap = session.submitAction(action);
            assertSnapshotInvariants(snap, `${roundSeed}:step${step + 1}:t${snap.turn}`);
            assertSimHpSafety(session, `${roundSeed}:step${step + 1}:t${snap.turn}`);
            if (snap.turn > lastTurn) {
              turnsProgressed++;
              lastTurn = snap.turn;
            }
          }

          assert.ok(
            turnsProgressed >= 1 || snap.outcome !== 'ONGOING',
            `${roundSeed}: battle stalled without progressing any turn (outcome=${snap.outcome}, turn=${snap.turn})`
          );
        },
      });
    }

    return cases;
  },
};
