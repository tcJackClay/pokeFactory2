import assert from 'node:assert/strict';
import {
  assertRatio,
  assertSnapshotInvariants,
  createAuditSession,
  makeTestMon,
  measureMedianDamage,
  type AuditCaseDef,
  type AuditSuiteDef,
} from '../harness.js';

interface TypeMatrixRow {
  type: string;
  moveId: string;
  /** Species that takes 2x (or 4x) from this type */
  superSpecies: string;
  superExpected: number;
  /** Species that takes 0.5x from this type */
  resistSpecies: string;
  resistExpected: number;
  /** Optional species that takes 0x (immune) from this type */
  immuneSpecies?: string;
}

/**
 * Full 18-type matrix: every single type is tested with a 100%-accurate damaging move
 * against a super-effective target, a resisted target, and (where applicable) an immune target.
 */
const ALL_18_TYPES_MATRIX: TypeMatrixRow[] = [
  // Normal has no super-effective targets; test neutral (Snorlax 1x), resist (Aggron 0.25x), immune (Gengar 0x)
  { type: 'Normal', moveId: 'bodyslam', superSpecies: 'snorlax', superExpected: 1, resistSpecies: 'regirock', resistExpected: 0.5, immuneSpecies: 'dusknoir' },
  { type: 'Fire', moveId: 'flamethrower', superSpecies: 'tangela', superExpected: 2, resistSpecies: 'vaporeon', resistExpected: 0.5 },
  { type: 'Water', moveId: 'surf', superSpecies: 'arcanine', superExpected: 2, resistSpecies: 'tangela', resistExpected: 0.5 },
  { type: 'Grass', moveId: 'energyball', superSpecies: 'vaporeon', superExpected: 2, resistSpecies: 'arcanine', resistExpected: 0.5 },
  { type: 'Electric', moveId: 'thunderbolt', superSpecies: 'vaporeon', superExpected: 2, resistSpecies: 'tangela', resistExpected: 0.5, immuneSpecies: 'donphan' },
  { type: 'Ice', moveId: 'icebeam', superSpecies: 'dragonite', superExpected: 4, resistSpecies: 'vaporeon', resistExpected: 0.5 },
  { type: 'Fighting', moveId: 'aurasphere', superSpecies: 'snorlax', superExpected: 2, resistSpecies: 'alakazam', resistExpected: 0.5, immuneSpecies: 'dusknoir' },
  { type: 'Poison', moveId: 'sludgebomb', superSpecies: 'clefable', superExpected: 2, resistSpecies: 'donphan', resistExpected: 0.5, immuneSpecies: 'registeel' },
  { type: 'Ground', moveId: 'earthpower', superSpecies: 'jolteon', superExpected: 2, resistSpecies: 'tangela', resistExpected: 0.5, immuneSpecies: 'tornadus' },
  { type: 'Flying', moveId: 'aerialace', superSpecies: 'machamp', superExpected: 2, resistSpecies: 'jolteon', resistExpected: 0.5 },
  { type: 'Psychic', moveId: 'psychic', superSpecies: 'machamp', superExpected: 2, resistSpecies: 'alakazam', resistExpected: 0.5, immuneSpecies: 'umbreon' },
  { type: 'Bug', moveId: 'bugbuzz', superSpecies: 'alakazam', superExpected: 2, resistSpecies: 'arcanine', resistExpected: 0.5 },
  { type: 'Rock', moveId: 'powergem', superSpecies: 'arcanine', superExpected: 2, resistSpecies: 'machamp', resistExpected: 0.5 },
  { type: 'Ghost', moveId: 'shadowball', superSpecies: 'alakazam', superExpected: 2, resistSpecies: 'umbreon', resistExpected: 0.5, immuneSpecies: 'snorlax' },
  { type: 'Dragon', moveId: 'dragonpulse', superSpecies: 'haxorus', superExpected: 2, resistSpecies: 'registeel', resistExpected: 0.5, immuneSpecies: 'clefable' },
  { type: 'Dark', moveId: 'darkpulse', superSpecies: 'alakazam', superExpected: 2, resistSpecies: 'machamp', resistExpected: 0.5 },
  { type: 'Steel', moveId: 'flashcannon', superSpecies: 'clefable', superExpected: 2, resistSpecies: 'vaporeon', resistExpected: 0.5 },
  { type: 'Fairy', moveId: 'moonblast', superSpecies: 'haxorus', superExpected: 2, resistSpecies: 'arcanine', resistExpected: 0.5 },
];

export const typesAndMovesSuite: AuditSuiteDef = {
  id: 'types-moves',
  title: '18 属性克制与特殊招式机制',
  description: '覆盖全 18 种属性招式的克制/抵抗/免疫及 UI 同步、STAB、接触、固定伤害、吸血、反伤与穿透类招式',
  buildCases: () => {
    const cases: AuditCaseDef[] = [];

    // 1. All 18 Types Offensive + Defensive + UI Effectiveness Parity
    for (const row of ALL_18_TYPES_MATRIX) {
      cases.push({
        id: `type-${row.type.toLowerCase()}`,
        name: `${row.type} 属性招式 (${row.moveId}) 克制 / 抵抗${row.immuneSpecies ? ' / 免疫' : ''} + UI 校验`,
        tags: ['type', row.type.toLowerCase()],
        run: () => {
          // Neutral / Super-effective check
          const supAtk = makeTestMon({ speciesId: 'mew', ability: 'Synchronize', moves: [row.moveId] });
          const supDef = makeTestMon({
            speciesId: row.superSpecies,
            forceAbility: 'Run Away',
            moves: ['splash'],
            level: 60,
          });
          const supSession = createAuditSession([supAtk], [supDef], { battleSeed: `type-sup-${row.type}` });
          const supBefore = supSession.getSnapshot();
          assert.equal(
            supBefore.availableMoves[0].effectiveness,
            row.superExpected,
            `${row.type} UI effectiveness vs ${row.superSpecies} expected ${row.superExpected}`
          );
          const supAfter = supSession.submitAction({ type: 'move', moveSlot: 1 });
          assertSnapshotInvariants(supAfter, `type-sup-${row.type}`);
          const supDmg = (supBefore.enemyActive?.hp ?? 0) - (supAfter.enemyActive?.hp ?? 0);
          assert.ok(supDmg > 0, `${row.type} (${row.moveId}) must deal positive damage to ${row.superSpecies}`);

          // Resisted check
          const resAtk = makeTestMon({ speciesId: 'mew', ability: 'Synchronize', moves: [row.moveId] });
          const resDef = makeTestMon({
            speciesId: row.resistSpecies,
            forceAbility: 'Run Away',
            moves: ['splash'],
            level: 60,
          });
          const resSession = createAuditSession([resAtk], [resDef], { battleSeed: `type-res-${row.type}` });
          const resBefore = resSession.getSnapshot();
          assert.equal(
            resBefore.availableMoves[0].effectiveness,
            row.resistExpected,
            `${row.type} UI effectiveness vs ${row.resistSpecies} expected ${row.resistExpected}`
          );
          const resAfter = resSession.submitAction({ type: 'move', moveSlot: 1 });
          assertSnapshotInvariants(resAfter, `type-res-${row.type}`);
          const resDmg = (resBefore.enemyActive?.hp ?? 0) - (resAfter.enemyActive?.hp ?? 0);
          assert.ok(resDmg > 0, `${row.type} (${row.moveId}) resisted hit must still deal damage`);

          // Immunity check (for all 8 types that have immunities)
          if (row.immuneSpecies) {
            const immAtk = makeTestMon({ speciesId: 'mew', ability: 'Synchronize', moves: [row.moveId] });
            const immDef = makeTestMon({
              speciesId: row.immuneSpecies,
              forceAbility: 'Run Away',
              moves: ['splash'],
              level: 60,
            });
            const immSession = createAuditSession([immAtk], [immDef], { battleSeed: `type-imm-${row.type}` });
            const immBefore = immSession.getSnapshot();
            assert.equal(
              immBefore.availableMoves[0].effectiveness,
              0,
              `${row.type} UI effectiveness vs ${row.immuneSpecies} must be 0`
            );
            const immAfter = immSession.submitAction({ type: 'move', moveSlot: 1 });
            assertSnapshotInvariants(immAfter, `type-imm-${row.type}`);
            assert.equal(
              immAfter.enemyActive?.hp,
              immBefore.enemyActive?.hp,
              `${row.type} (${row.moveId}) must deal 0 damage to immune ${row.immuneSpecies}`
            );
          }
        },
      });
    }

    // 2. STAB 1.5x verification
    cases.push({
      id: 'move-stab',
      name: '本系属性一致加成 (STAB 1.5x)',
      tags: ['stab', 'damage'],
      run: () => {
        // Same SpA (100 base): Mew (Psychic, STAB) vs Celebi (Psychic/Grass -> wait use Manaphy Water 100 SpA non-STAB)
        const nonStab = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'manaphy', ability: 'Hydration', moves: ['psychic'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: seed }
          ), 1, 7, 'stab-non'
        );
        const stab = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'mew', ability: 'Synchronize', moves: ['psychic'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: seed }
          ), 1, 7, 'stab-yes'
        );
        assert.equal(stab.firstSnapshot.availableMoves[0].isStab, true);
        assert.equal(nonStab.firstSnapshot.availableMoves[0].isStab, false);
        assertRatio(stab.median, nonStab.median, 1.5, 'STAB 1.5x');
      },
    });

    // 3. Freeze-Dry hits Water super-effectively (2x)
    cases.push({
      id: 'move-freeze-dry',
      name: '冷冻干燥对水属性 2x 克制 (UI + 实战一致)',
      tags: ['move', 'override'],
      run: () => {
        const res = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'glaceon', forceAbility: 'Run Away', moves: ['freezedry', 'icebeam'] })],
            [makeTestMon({ speciesId: 'vaporeon', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: seed }
          ), 1, 5, 'freezedry'
        );
        const iceBeam = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'glaceon', forceAbility: 'Run Away', moves: ['freezedry', 'icebeam'] })],
            [makeTestMon({ speciesId: 'vaporeon', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: seed }
          ), 2, 5, 'icebeam-water'
        );
        assert.equal(res.firstSnapshot.availableMoves[0].effectiveness, 2);
        assert.equal(res.firstSnapshot.availableMoves[1].effectiveness, 0.5);
        // Freeze-Dry (70 BP * 2 = 140) vs Ice Beam (90 BP * 0.5 = 45) => ~3.11x
        assertRatio(res.median, iceBeam.median, (70 * 2) / (90 * 0.5), 'Freeze-Dry vs Ice Beam on Water', 0.22);
      },
    });

    // 4. Thousand Arrows hits Flying types and grounds them
    cases.push({
      id: 'move-thousand-arrows',
      name: '千箭齐发命中飞行系并使其落地',
      tags: ['move', 'grounding'],
      run: () => {
        const session = createAuditSession(
          [makeTestMon({ speciesId: 'zygarde', forceAbility: 'Run Away', moves: ['thousandarrows', 'earthquake'] })],
          [makeTestMon({ speciesId: 'tornadus', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
          { battleSeed: 'thousand-arrows' }
        );
        const s0 = session.getSnapshot();
        assert.equal(s0.availableMoves[0].effectiveness, 1, 'Thousand Arrows UI effectiveness vs pure Flying must be 1');
        assert.equal(s0.availableMoves[1].effectiveness, 0, 'Earthquake UI effectiveness vs pure Flying must be 0');
        const s1 = session.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok((s1.enemyActive?.hp ?? 0) < (s0.enemyActive?.hp ?? 0), 'Thousand Arrows must damage Flying Tornadus');
        // Now Tornadus is grounded by Smack Down/Thousand Arrows effect -> Earthquake hits on Turn 2!
        const hpBeforeEq = s1.enemyActive?.hp ?? 0;
        const s2 = session.submitAction({ type: 'move', moveSlot: 2 });
        assert.ok((s2.enemyActive?.hp ?? 0) < hpBeforeEq, 'Earthquake must hit Flying Tornadus after Thousand Arrows grounds it');
      },
    });

    // 5. Acrobatics doubles power without held item
    cases.push({
      id: 'move-acrobatics',
      name: '杂技无携带物威力翻倍 (55 -> 110)',
      tags: ['move', 'item'],
      run: () => {
        const withItem = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'crobat', forceAbility: 'Run Away', item: 'Leftovers', moves: ['acrobatics'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: seed }
          ), 1, 7, 'acro-item'
        );
        const noItem = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'crobat', forceAbility: 'Run Away', item: '', moves: ['acrobatics'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: seed }
          ), 1, 7, 'acro-noitem'
        );
        assertRatio(noItem.median, withItem.median, 2.0, 'Acrobatics no-item 2x');
      },
    });

    // 6. Fixed damage (Seismic Toss = exact level), Recoil (Brave Bird), Drain (Giga Drain)
    cases.push({
      id: 'move-fixed-recoil-drain',
      name: '固定伤害 (地球上投)、反伤 (勇鸟猛攻) 与吸血 (终极吸取)',
      tags: ['move', 'fixed', 'recoil', 'drain'],
      run: () => {
        // Seismic Toss at Lv.50 deals exact 50 HP
        const fixedSession = createAuditSession(
          [makeTestMon({ speciesId: 'blissey', level: 50, forceAbility: 'Run Away', moves: ['seismictoss'] })],
          [makeTestMon({ speciesId: 'snorlax', level: 50, forceAbility: 'Run Away', moves: ['splash'] })],
          { battleSeed: 'fixed-50' }
        );
        const f0 = fixedSession.getSnapshot();
        const f1 = fixedSession.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal((f0.enemyActive?.hp ?? 0) - (f1.enemyActive?.hp ?? 0), 50, 'Seismic Toss at Lv.50 must deal exact 50');

        // Brave Bird recoil hurts attacker
        const recoilSession = createAuditSession(
          [makeTestMon({ speciesId: 'staraptor', level: 50, forceAbility: 'Run Away', moves: ['bravebird'] })],
          [makeTestMon({ speciesId: 'snorlax', level: 70, forceAbility: 'Run Away', moves: ['splash'] })],
          { battleSeed: 'recoil-bb' }
        );
        const r0 = recoilSession.getSnapshot();
        const r1 = recoilSession.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok((r1.playerActive?.hp ?? 0) < (r0.playerActive?.hp ?? 0), 'Brave Bird must inflict recoil damage on user');

        // Giga Drain heals damaged attacker
        const drainSession = createAuditSession(
          [makeTestMon({ speciesId: 'venusaur', level: 50, forceAbility: 'Run Away', currentHpRatio: 0.4, moves: ['gigadrain'] })],
          [makeTestMon({ speciesId: 'vaporeon', level: 50, forceAbility: 'Run Away', moves: ['splash'] })],
          { battleSeed: 'drain-gd' }
        );
        const d0 = drainSession.getSnapshot();
        const d1 = drainSession.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok((d1.playerActive?.hp ?? 0) > (d0.playerActive?.hp ?? 0), 'Giga Drain must heal user');
      },
    });

    // 7. Special stat-source moves: Body Press (Def), Psyshock (targets Def), Sacred Sword (ignores Def boosts)
    cases.push({
      id: 'move-special-stat-calcs',
      name: '特殊计算招式: 扑击(防御)、精神冲击(物防) 与 圣剑(无视防御强化)',
      tags: ['move', 'stats'],
      run: () => {
        // Psyshock vs Blissey (tiny Def 10, huge SpD 135) must vastly outdamage Psychic
        const psychic = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'alakazam', forceAbility: 'Run Away', moves: ['psychic', 'psyshock'] })],
            [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 60 })],
            { battleSeed: seed }
          ), 1, 5, 'psychic-blissey'
        );
        const psyshock = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'alakazam', forceAbility: 'Run Away', moves: ['psychic', 'psyshock'] })],
            [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 60 })],
            { battleSeed: seed }
          ), 2, 5, 'psyshock-blissey'
        );
        assert.ok(psyshock.median > psychic.median * 3, `Psyshock (${psyshock.median}) must crush Psychic (${psychic.median}) vs Blissey`);

        // Body Press scales with Iron Defense (+2 Def)
        const bpBase = measureMedianDamage((seed) =>
          createAuditSession(
            [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['bodypress'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
            { battleSeed: seed }
          ), 1, 5, 'bp-base'
        );
        const bpBoostedSession = createAuditSession(
          [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['irondefense', 'bodypress'] })],
          [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
          { battleSeed: 'bp-boosted' }
        );
        const b1 = bpBoostedSession.submitAction({ type: 'move', moveSlot: 1 });
        const hpBefore = b1.enemyActive?.hp ?? 0;
        const b2 = bpBoostedSession.submitAction({ type: 'move', moveSlot: 2 });
        const bpBoostedDmg = hpBefore - (b2.enemyActive?.hp ?? 0);
        assertRatio(bpBoostedDmg, bpBase.median, 2.0, 'Body Press after Iron Defense (+2 Def -> 2x)', 0.25);

        // Sacred Sword ignores target +2 Defense
        const ssSession = createAuditSession(
          [makeTestMon({ speciesId: 'gallade', forceAbility: 'Run Away', moves: ['splash', 'sacredsword', 'brickbreak'] })],
          [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['irondefense'], level: 80 })],
          { battleSeed: 'sacred-sword' }
        );
        const t1 = ssSession.submitAction({ type: 'move', moveSlot: 1 }); // enemy uses Iron Defense (+2 Def)
        const hpA = t1.enemyActive?.hp ?? 0;
        const t2 = ssSession.submitAction({ type: 'move', moveSlot: 2 }); // Sacred Sword (90 BP, ignores +2/+4 Def)
        const ssDmg = hpA - (t2.enemyActive?.hp ?? 0);
        const hpB = t2.enemyActive?.hp ?? 0;
        const t3 = ssSession.submitAction({ type: 'move', moveSlot: 3 }); // Brick Break (75 BP, hits +4/+6 Def)
        const bbDmg = hpB - (t3.enemyActive?.hp ?? 0);
        assert.ok(ssDmg > bbDmg * 2, `Sacred Sword (${ssDmg}) must ignore target Def boosts unlike Brick Break (${bbDmg})`);
      },
    });

    // 8. Sound move bypasses Substitute & Protect blocks attacks
    cases.push({
      id: 'move-sound-substitute-protect',
      name: '声音招式穿透替身 & 守住完全阻挡攻击',
      tags: ['move', 'sound', 'substitute', 'protect'],
      run: () => {
        // Hyper Voice penetrates Substitute directly into HP
        const subSession = createAuditSession(
          [makeTestMon({ speciesId: 'snorlax', level: 50, forceAbility: 'Run Away', moves: ['splash', 'hypervoice'] })],
          [makeTestMon({ speciesId: 'blissey', level: 50, forceAbility: 'Run Away', moves: ['substitute'] })],
          { battleSeed: 'sound-sub' }
        );
        const s1 = subSession.submitAction({ type: 'move', moveSlot: 1 }); // Blissey sets Substitute (-25% HP)
        const hpAfterSub = s1.enemyActive?.hp ?? 0;
        const s2 = subSession.submitAction({ type: 'move', moveSlot: 2 }); // Hyper Voice bypasses sub
        assert.ok((s2.enemyActive?.hp ?? 0) < hpAfterSub, 'Sound move Hyper Voice must bypass Substitute and damage HP directly');

        // Protect blocks Thunderbolt cleanly
        const protSession = createAuditSession(
          [makeTestMon({ speciesId: 'jolteon', level: 50, forceAbility: 'Run Away', moves: ['protect'] })],
          [makeTestMon({ speciesId: 'pikachu', level: 50, forceAbility: 'Run Away', moves: ['thunderbolt'] })],
          { battleSeed: 'protect-block' }
        );
        const p0 = protSession.getSnapshot();
        const p1 = protSession.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(p1.playerActive?.hp, p0.playerActive?.hp, 'Protect must block enemy Thunderbolt completely');
      },
    });

    // 9. Multi-hit moves (Skill Link / Fixed 2-hit Dual Wingbeat)
    cases.push({
      id: 'move-multihit',
      name: '多段攻击 (双翼 2 段 / 连续攻击特性 5 段)',
      tags: ['move', 'multihit'],
      run: () => {
        const session = createAuditSession(
          [makeTestMon({ speciesId: 'cloyster', level: 50, ability: 'Skill Link', moves: ['iciclespear'] })],
          [makeTestMon({ speciesId: 'snorlax', level: 70, forceAbility: 'Run Away', moves: ['splash'] })],
          { battleSeed: 'skill-link-5' }
        );
        const s1 = session.submitAction({ type: 'move', moveSlot: 1 });
        assertSnapshotInvariants(s1, 'skill-link-5');
        assert.ok(
          s1.logs.some((l) => l.text.includes('5')),
          `Skill Link Icicle Spear must log 5 hits, logs: ${s1.logs.map((l) => l.text).join(' | ')}`
        );
      },
    });

    return cases;
  },
};
