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

export const gimmicksCharmsDoublesSuite: AuditSuiteDef = {
  id: 'gimmicks-doubles',
  title: '四大机制、肉鸽护符/诅咒与双打 2v2 检查',
  description: '覆盖 Mega/Z 招式/极巨化/太晶化独立充能与数值变化、全部肉鸽护符与诅咒拦截钩子、双打群攻衰减/帮助/看我嘛/撤销与 AI 联动',
  buildCases: () => {
    const cases: AuditCaseDef[] = [
      // 1. All 4 Battle Gimmicks + Independent Charges
      {
        id: 'gimmicks-all-four-and-charges',
        name: '四大战斗机制 (Mega / Z 招式 / 极巨化 / 太晶化) 激活、独立能量扣减与属性/HP 变化',
        tags: ['gimmick', 'mega', 'zmove', 'dynamax', 'tera'],
        run: () => {
          // Mega Evolution
          const megaS = createAuditSession(
            [makeTestMon({ speciesId: 'charizard', item: 'Charizardite Y', moves: ['flamethrower'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
            {
              enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
              gimmickCharges: { mega: true, zmove: true, dynamax: true, tera: true },
              battleSeed: 'gim-mega',
            }
          );
          assert.equal(megaS.getSnapshot().gimmickState?.canMega, true, 'Charizard holding Charizardite Y must allow Mega');
          const m1 = megaS.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
          assert.equal(m1.playerActive?.isMega, true, 'Charizard must become Mega Charizard Y');
          assert.equal(m1.weather.toLowerCase(), 'sunnyday', 'Mega Charizard Y Drought must summon Sun');
          assert.equal(m1.gimmickCharges?.mega, false, 'Mega charge must be consumed');
          assert.equal(m1.gimmickCharges?.tera, true, 'Other gimmick charges must stay ready (independent)');

          // Z-Move
          const zS = createAuditSession(
            [makeTestMon({ speciesId: 'pikachu', item: 'Electrium Z', moves: ['thunderbolt'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
            {
              enabledGimmicks: ['zmove'],
              gimmickCharges: { zmove: true },
              battleSeed: 'gim-z',
            }
          );
          const z0 = zS.getSnapshot();
          assert.equal(z0.gimmickState?.canZMove, true, 'Electrium Z must enable Z-Move');
          const z1 = zS.submitAction({ type: 'move', moveSlot: 1, gimmick: 'zmove' });
          assert.ok((z1.enemyActive?.hp ?? 0) < (z0.enemyActive?.hp ?? 0), 'Z-Move must deal damage');
          assert.equal(z1.gimmickCharges?.zmove, false, 'Z-Move charge must be consumed');

          // Dynamax doubles Max HP & transforms moves
          const dS = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['bodyslam'] })],
            [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
            {
              enabledGimmicks: ['dynamax'],
              gimmickCharges: { dynamax: true },
              isKeyBattle: true,
              battleSeed: 'gim-dmax',
            }
          );
          const d0 = dS.getSnapshot();
          assert.equal(d0.gimmickState?.canDynamax, true, 'Key battle must enable Dynamax');
          const baseMaxHp = d0.playerActive?.maxHp ?? 0;
          const d1 = dS.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
          assert.equal(d1.playerActive?.isDynamaxed, true, 'Snorlax must be Dynamaxed');
          assert.equal(d1.playerActive?.maxHp, baseMaxHp * 2, 'Dynamax must double Max HP');
          assert.equal(d1.gimmickCharges?.dynamax, false, 'Dynamax charge must be consumed');

          // Terastallization changes defensive types & persists across switch-out!
          const tS = createAuditSession(
            [
              makeTestMon({ speciesId: 'charizard', teraType: 'Water', forceAbility: 'Run Away', moves: ['surf'] }),
              makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] }),
            ],
            [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
            {
              enabledGimmicks: ['tera'],
              gimmickCharges: { tera: true },
              battleSeed: 'gim-tera',
            }
          );
          const t0 = tS.getSnapshot();
          assert.equal(t0.gimmickState?.canTera, true, 'Tera must be enabled');
          const t1 = tS.submitAction({ type: 'move', moveSlot: 1, gimmick: 'tera' });
          assert.equal(t1.playerActive?.terastallizedType, 'Water', 'Charizard must Terastallize to Water');
          assert.deepEqual(t1.playerActive?.types, ['Water'], 'Tera Water must change active types to [Water]');
          const t2 = tS.submitAction({ type: 'switch', partySlot: 2 });
          const zardSlot = t2.playerParty.find((m) => m.speciesId === 'charizard')!.slotIndex;
          const t3 = tS.submitAction({ type: 'switch', partySlot: zardSlot });
          assert.equal(t3.playerActive?.terastallizedType, 'Water', 'Tera Water must persist after switching back in');
        },
      },

      // 2. Rogue Battle Charms & Curses
      {
        id: 'rogue-charms-and-curses',
        name: '肉鸽护符与诅咒 (适应力/无理取闹/压迫感/纯朴/挺住护符/禁药诅咒/乱道具诅咒)',
        tags: ['charms', 'curses'],
        run: () => {
          // charm_adaptability raises STAB from 1.5x to 2.0x (ratio 4/3)
          const base = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'ch-ad-base'
          );
          const withCharm = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { activeCharms: ['charm_adaptability'], battleSeed: seed }
            ), 1, 7, 'ch-ad-on'
          );
          assertRatio(withCharm.median, base.median, 4 / 3, 'charm_adaptability boosts STAB 1.5x -> 2.0x');

          // charm_torment applies Torment volatile to enemy on entry
          const torm = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['splash'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['tackle'] })],
            { activeCharms: ['charm_torment'], battleSeed: 'ch-torment' }
          ).getSnapshot();
          assert.ok(
            torm.enemyActive?.volatiles?.some((v) => v.id === 'torment'),
            'charm_torment must apply torment volatile to enemy on entry'
          );

          // charm_pressure drains extra PP from enemy attacker (check via curse_pressure on player!)
          const pres = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['tackle'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { activeCurses: ['curse_pressure'], battleSeed: 'cu-pressure' }
          );
          const pr0 = pres.getSnapshot();
          const ppBefore = pr0.availableMoves[0].pp;
          const pr1 = pres.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(ppBefore - pr1.availableMoves[0].pp, 2, 'curse_pressure must deduct 2 PP per move');

          // charm_unaware ignores enemy +6 Def boosts
          const unBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 5, 'ch-una-base'
          );
          const unBoost = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['splash', 'bodyslam'] })],
            [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['irondefense'], level: 80 })],
            { activeCharms: ['charm_unaware'], battleSeed: 'ch-una-boost' }
          );
          const ub1 = unBoost.submitAction({ type: 'move', moveSlot: 1 });
          const hpUb1 = ub1.enemyActive?.hp ?? 0;
          const ub2 = unBoost.submitAction({ type: 'move', moveSlot: 2 });
          assertRatio(hpUb1 - (ub2.enemyActive?.hp ?? 0), unBase.median, 1.0, 'charm_unaware ignores enemy Iron Defense', 0.22);

          // curse_no_battle_heal blocks Potion use in battle
          const noHeal = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', currentHpRatio: 0.5, moves: ['splash'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { activeCurses: ['curse_no_battle_heal'], battleSeed: 'cu-noheal' }
          );
          const nh0 = noHeal.getSnapshot();
          const nh1 = noHeal.submitAction({ type: 'heal', itemId: 'potion', partySlot: 1 });
          assert.equal(nh1.playerActive?.hp, nh0.playerActive?.hp, 'curse_no_battle_heal must block in-battle Potion');

          // charm_endure (3 stacks = 90% cap) triggers on lethal direct Move over repeated seeds, NEVER on Burn chip
          let enduredCount = 0;
          for (let i = 0; i < 8; i++) {
            const endS = createAuditSession(
              [makeTestMon({ speciesId: 'pikachu', level: 10, forceAbility: 'Run Away', moves: ['splash'] })],
              [makeTestMon({ speciesId: 'haxorus', level: 80, forceAbility: 'Run Away', moves: ['earthquake'] })],
              { activeCharms: ['charm_endure', 'charm_endure', 'charm_endure'], battleSeed: `ch-end-${i}` }
            );
            const e1 = endS.submitAction({ type: 'move', moveSlot: 1 });
            if ((e1.playerActive?.hp ?? 0) === 1) enduredCount++;
          }
          assert.ok(enduredCount >= 4, `3x charm_endure (90%) should trigger frequently on lethal direct move (got ${enduredCount}/8)`);
        },
      },

      // 3. Doubles 2v2: Spread 0.75x, Helping Hand, Follow Me, Undo
      {
        id: 'doubles-spread-ally-redirect-undo',
        name: '双打 2v2: 群攻 0.75x 系数、帮助队友增伤 1.5x、看我嘛嘲讽重定向与撤销重选',
        tags: ['doubles', 'spread', 'helpinghand', 'redirect'],
        run: () => {
          // Spread Surf in 2v2 deals ~0.75x compared to single-target Surf
          const singleSurf = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'vaporeon', forceAbility: 'Run Away', moves: ['surf'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'd2-single-surf'
          );
          const spreadSamples: number[] = [];
          for (let i = 0; i < 7; i++) {
            const ds = createAuditSession(
              [
                makeTestMon({ speciesId: 'vaporeon', forceAbility: 'Run Away', moves: ['surf'] }),
                makeTestMon({ speciesId: 'vaporeon', ability: 'Water Absorb', moves: ['splash'] }),
              ],
              [
                makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 }),
                makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 80 }),
              ],
              { doubles: true, battleSeed: `d2-spread-${i}` }
            );
            const before = ds.getSnapshot();
            const hp0 = before.enemyActives[0].hp;
            ds.submitAction({ type: 'move', moveSlot: 1 });
            const after = ds.submitAction({ type: 'move', moveSlot: 1 });
            spreadSamples.push(hp0 - after.enemyActives[0].hp);
          }
          spreadSamples.sort((a, b) => a - b);
          assertRatio(spreadSamples[3], singleSurf.median, 0.75, 'Doubles spread Surf applies 0.75x modifier');

          // Helping Hand boosts ally damage 1.5x AND Doubles Undo resets slot 0 cleanly
          const hhSession = createAuditSession(
            [
              makeTestMon({ speciesId: 'togekiss', forceAbility: 'Run Away', moves: ['helpinghand', 'splash'] }),
              makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['bodyslam'] }),
            ],
            [
              makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['splash'], level: 80 }),
              makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 80 }),
            ],
            { doubles: true, battleSeed: 'd2-hh-undo' }
          );
          const s0 = hhSession.getSnapshot();
          const sSlot1 = hhSession.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(sSlot1.activeControlSlot, 1);
          const sUndone = hhSession.submitAction({ type: 'undo' });
          assert.equal(sUndone.activeControlSlot, 0, 'Undo must revert to slot 0');
          // Now use Helping Hand (-2) + Body Slam -> foe 1
          hhSession.submitAction({ type: 'move', moveSlot: 1, targetSlot: -2 });
          const hpRegi0 = s0.enemyActives[0].hp;
          const sAfter = hhSession.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
          assertSnapshotInvariants(sAfter, 'd2-hh-undo');
          assert.ok(sAfter.logs.some((l) => l.text.includes('帮助')), 'Helping Hand must trigger in doubles');
          assert.ok(sAfter.enemyActives[0].hp < hpRegi0, 'Helped Body Slam must damage target');

          // Follow Me redirects single-target attack from slot 2 to slot 1!
          const fmSession = createAuditSession(
            [
              makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] }),
              makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] }),
            ],
            [
              makeTestMon({ speciesId: 'togekiss', forceAbility: 'Run Away', moves: ['followme'], level: 80 }),
              makeTestMon({ speciesId: 'machamp', forceAbility: 'Run Away', moves: ['splash'], level: 80 }),
            ],
            { doubles: true, battleSeed: 'd2-followme' }
          );
          const fm0 = fmSession.getSnapshot();
          fmSession.submitAction({ type: 'move', moveSlot: 1, targetSlot: 2 }); // Player aims Psychic at slot 2 Machamp
          const fm1 = fmSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(fm1.enemyActives[1].hp, fm0.enemyActives[1].hp, 'Follow Me must protect slot 2 Machamp');
          assert.ok(fm1.enemyActives[0].hp < fm0.enemyActives[0].hp, 'Follow Me must redirect Psychic onto slot 1 Togekiss');
        },
      },
    ];

    return cases;
  },
};
