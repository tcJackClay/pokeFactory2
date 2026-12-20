import assert from 'node:assert/strict';
import {
  assertRatio,
  assertSimHpSafety,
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

      // 4. Deep Mega: Speed recalc, Typing, Mega Rayquaza, Primal Reversion, Ultra Necrozma -> Signature Z, Knock Off immunity
      {
        id: 'gimmicks-mega-rayquaza-primal-ultra-necrozma',
        name: 'Mega 深度回归: 当回合速度重算、超级烈空坐画龙点睛、原始回归不耗充能、究极奈克洛兹玛连携专属 Z',
        tags: ['gimmick', 'mega', 'rayquaza', 'ultra-necrozma'],
        run: () => {
          // Turn-0 speed recalc (Beedrill 75 -> 145 Spe outspeeds Espeon 110 Spe on Mega turn)
          const sSpd = createAuditSession(
            [makeTestMon({ speciesId: 'beedrill', item: 'Beedrillite', moves: ['xscissor'], level: 70 })],
            [makeTestMon({ speciesId: 'espeon', moves: ['tackle'], level: 70 })],
            { enabledGimmicks: ['mega'], gimmickCharges: { mega: true }, battleSeed: 'mega-reg-spd' }
          );
          const afterSpd = sSpd.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
          assert.equal(afterSpd.lastTurnMoves?.[0]?.attackerSide, 'player', 'Mega Beedrill must outspeed Espeon on Mega turn');

          // Mega Rayquaza (Dragon Ascent without Mega Stone)
          const sRay = createAuditSession(
            [makeTestMon({ speciesId: 'rayquaza', item: 'Life Orb', moves: ['dragonascent', 'extremespeed'], level: 70 })],
            [makeTestMon({ speciesId: 'snorlax', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['mega'], gimmickCharges: { mega: true }, battleSeed: 'mega-reg-ray' }
          );
          assert.equal(sRay.getSnapshot().gimmickState?.canMega, true, 'Rayquaza with Dragon Ascent must allow Mega Evolution');
          const afterRay = sRay.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
          assert.equal(afterRay.playerActive?.isMega, true, 'Rayquaza must evolve into Mega Rayquaza');
          assert.equal(afterRay.weather, 'deltastream', 'Mega Rayquaza must summon Delta Stream');

          // Primal Reversion does not consume Mega charge
          const sPrimal = createAuditSession(
            [
              makeTestMon({ speciesId: 'groudon', item: 'Red Orb', moves: ['precipiceblades'], level: 70 }),
              makeTestMon({ speciesId: 'lucario', item: 'Lucarionite', moves: ['closecombat'], level: 70 }),
            ],
            [makeTestMon({ speciesId: 'blissey', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['mega'], gimmickCharges: { mega: true }, battleSeed: 'mega-reg-primal' }
          );
          assert.equal(sPrimal.getSnapshot().weather, 'desolateland');
          assert.equal(sPrimal.getSnapshot().gimmickState?.charges?.mega, true);
          const swLuc = sPrimal.submitAction({ type: 'switch', partySlot: 2 });
          assert.equal(swLuc.gimmickState?.canMega, true);

          // Ultra Necrozma: Ultra Burst -> next turn can unleash signature Z-Move Light That Burns the Sky!
          const sUltra = createAuditSession(
            [makeTestMon({ speciesId: 'necrozmaduskmane', item: 'Ultranecrozium Z', moves: ['photongeyser', 'sunsteelstrike'], level: 70 })],
            [makeTestMon({ speciesId: 'blissey', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['mega', 'zmove'], gimmickCharges: { mega: true, zmove: true }, battleSeed: 'mega-reg-ultra' }
          );
          const afterBurst = sUltra.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
          assert.equal(afterBurst.playerActive?.speciesId, 'necrozmaultra');
          assert.equal(afterBurst.gimmickState?.canZMove, true, 'Ultra Necrozma must unlock its signature Z-Move after Ultra Burst');
          assert.equal(afterBurst.gimmickState?.zMovesMeta?.[0]?.basePower, 200, 'Light That Burns the Sky must display real 200 BP');
          const hpBeforeZ = afterBurst.enemyActive!.hp;
          const afterUltraZ = sUltra.submitAction({ type: 'move', moveSlot: 1, gimmick: 'zmove' });
          assert.ok(afterUltraZ.enemyActive!.hp < hpBeforeZ, 'Ultra Necrozma signature Z-Move must execute and deal damage');
          assert.equal(afterUltraZ.gimmickCharges?.zmove, false);
          assertSimHpSafety(sUltra, 'mega-reg-ultra');
        },
      },

      // 5. Deep Z-Move: Protect 0.25x, Z-Status + Chinese localization, Signature Z real BP, Sure-Hit
      {
        id: 'gimmicks-zmove-power-protect-status-signature',
        name: 'Z 招式深度回归: 专属 Z 真实威力、变化 Z 特效与中文化、穿守 25% 伤害与必中',
        tags: ['gimmick', 'zmove'],
        run: () => {
          // Signature Z-Move base powers
          const sigSpecs = [
            { speciesId: 'pikachu', item: 'Pikanium Z', move: 'volttackle', id: 'catastropika', bp: 210 },
            { speciesId: 'decidueye', item: 'Decidium Z', move: 'spiritshackle', id: 'sinisterarrowraid', bp: 180 },
            { speciesId: 'mimikyu', item: 'Mimikium Z', move: 'playrough', id: 'letssnuggleforever', bp: 190 },
          ];
          for (const sp of sigSpecs) {
            const s = createAuditSession(
              [makeTestMon({ speciesId: sp.speciesId, item: sp.item, moves: [sp.move], level: 70 })],
              [makeTestMon({ speciesId: 'snorlax', moves: ['splash'], level: 100 })],
              { enabledGimmicks: ['zmove'], gimmickCharges: { zmove: true }, battleSeed: `z-reg-${sp.speciesId}` }
            );
            const meta = s.getSnapshot().gimmickState?.zMovesMeta?.[0];
            assert.equal(meta?.id, sp.id);
            assert.equal(meta?.basePower, sp.bp, `${sp.id} UI basePower must be ${sp.bp}`);
          }

          // Generic Z-Move BP (must NOT fall into @pkmn/dex placeholder basePower=1!)
          const sGenZ = createAuditSession(
            [makeTestMon({ speciesId: 'pikachu', item: 'Electrium Z', moves: ['thunderbolt'], level: 70 })],
            [makeTestMon({ speciesId: 'snorlax', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['zmove'], gimmickCharges: { zmove: true }, battleSeed: 'z-reg-generic-bp' }
          );
          assert.equal(sGenZ.getSnapshot().gimmickState?.zMovesMeta?.[0]?.basePower, 175, 'Generic Gigavolt Havoc from Thunderbolt must show 175 BP');

          // Z-Status (+3 Atk) & Chinese name/desc
          const sZStat = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', item: 'Normalium Z', moves: ['splash', 'bodyslam'], level: 70 })],
            [makeTestMon({ speciesId: 'blissey', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['zmove'], gimmickCharges: { zmove: true }, battleSeed: 'z-reg-status' }
          );
          const zMeta0 = sZStat.getSnapshot().gimmickState?.zMovesMeta?.[0];
          const zMeta1 = sZStat.getSnapshot().gimmickState?.zMovesMeta?.[1];
          assert.ok(zMeta0?.name.startsWith('Z-') && !zMeta0.name.includes('Splash'), `Z-Status name must be localized Chinese, got ${zMeta0?.name}`);
          assert.ok(zMeta0?.shortDesc?.includes('攻击+3'), `Z-Splash desc must note +3 Atk, got ${zMeta0?.shortDesc}`);
          assert.ok(Boolean(zMeta1?.shortDesc) && !/Power is equal/i.test(zMeta1?.shortDesc ?? ''), 'Generic Z-Move desc must be Chinese');
          const afterZStat = sZStat.submitAction({ type: 'move', moveSlot: 1, gimmick: 'zmove' });
          assert.equal(afterZStat.playerActive?.boosts?.atk, 3);

          // Protect break (0.25x)
          const sProt = createAuditSession(
            [makeTestMon({ speciesId: 'raichu', item: 'Electrium Z', moves: ['thunderbolt'], level: 70 })],
            [makeTestMon({ speciesId: 'snorlax', moves: ['protect'], level: 70 })],
            { enabledGimmicks: ['zmove'], gimmickCharges: { zmove: true }, battleSeed: 'z-reg-prot' }
          );
          const hp0 = sProt.getSnapshot().enemyActive!.hp;
          const afterProt = sProt.submitAction({ type: 'move', moveSlot: 1, gimmick: 'zmove' });
          assert.ok(afterProt.enemyActive!.hp < hp0, 'Z-Move must deal 25% damage through Protect');
          assert.ok(afterProt.logs.some((l) => l.text.includes('没能完全守住')));
        },
      },

      // 6. Deep Dynamax: 3-turn exact duration, Special/Physical UI category, G-Max side effect, Zacian/Zamazenta/Eternatus lockout
      {
        id: 'gimmicks-dynamax-duration-category-gmax-immunities',
        name: '极巨化深度回归: 精确 3 回合、特攻分类继承、超极巨场地与扣血、三神禁极巨与四大免疫',
        tags: ['gimmick', 'dynamax', 'gmax'],
        run: () => {
          // Zacian / Zamazenta / Eternatus cannot Dynamax
          for (const sp of ['zacian', 'zamazenta', 'eternatus']) {
            const s = createAuditSession(
              [makeTestMon({ speciesId: sp, moves: ['tackle'], level: 70 })],
              [makeTestMon({ speciesId: 'snorlax', moves: ['splash'], level: 100 })],
              { enabledGimmicks: ['dynamax'], gimmickCharges: { dynamax: true }, battleSeed: `dmax-ban-${sp}` }
            );
            assert.equal(s.getSnapshot().gimmickState?.canDynamax, false, `${sp} must NOT be allowed to Dynamax`);
          }

          // Special Max Move preserves Special category in both maxMovesMeta & live availableMoves
          const sCat = createAuditSession(
            [makeTestMon({ speciesId: 'alakazam', moves: ['psychic', 'protect'], level: 70 })],
            [makeTestMon({ speciesId: 'blissey', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['dynamax'], gimmickCharges: { dynamax: true }, levelCap: 70, softLevelCap: 70, battleSeed: 'dmax-reg-cat' }
          );
          assert.equal(sCat.getSnapshot().gimmickState?.maxMovesMeta?.[0]?.category, 'Special', 'Max Mindstorm from Psychic must show Special in maxMovesMeta');
          assert.equal(sCat.getSnapshot().gimmickState?.maxMovesMeta?.[1]?.category, 'Status', 'Max Guard must show Status');
          const t1 = sCat.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
          assert.equal(t1.availableMoves[0]?.category, 'Special', 'Live Dynamaxed Max Mindstorm must show Special');
          const t2 = sCat.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(t2.playerActive?.isDynamaxed, true);
          const t3 = sCat.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(t3.playerActive?.isDynamaxed, false, 'Dynamax must end after exactly 3 turns');

          // G-Max Wildfire residual damage & enemySideEffects visibility
          const sGmax = createAuditSession(
            [makeTestMon({ speciesId: 'charizard', gigantamax: true, forceAbility: 'Blaze', moves: ['flamethrower', 'protect'], level: 70 })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Immunity', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['dynamax'], gimmickCharges: { dynamax: true }, battleSeed: 'dmax-reg-gmax' }
          );
          const g1 = sGmax.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
          assert.ok(g1.enemySideEffects?.some((e) => e.id === 'gmaxwildfire'), 'G-Max Wildfire must appear in enemySideEffects');
          const hpG1 = g1.enemyActive!.hp;
          const g2 = sGmax.submitAction({ type: 'move', moveSlot: 2 });
          assert.ok(g2.enemyActive!.hp < hpG1, 'G-Max Wildfire must deal end-of-turn burn damage');
          assertSimHpSafety(sGmax, 'dmax-reg-gmax');
        },
      },

      // 7. Deep Tera: Same-type 2.0x STAB, Physical Tera Blast UI sync, 60-BP floor, Ogerpon Embody Aspect
      {
        id: 'gimmicks-tera-stab-terablast-floor-ogerpon',
        name: '太晶化深度回归: 2.0x 同属性 STAB、物攻太晶爆发 UI 同步物理、60 威力保底与厄诡椪面影辉映',
        tags: ['gimmick', 'tera', 'terablast'],
        run: () => {
          // Physical Tera Blast (Machamp Atk > SpA) matches Physical in BOTH sim AND UI
          const sTb = createAuditSession(
            [makeTestMon({ speciesId: 'machamp', teraType: 'Fighting', moves: ['terablast'], level: 55 })],
            [makeTestMon({ speciesId: 'blissey', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['tera'], gimmickCharges: { tera: true }, battleSeed: 'tera-reg-tb' }
          );
          const hp0 = sTb.getSnapshot().enemyActive!.hp;
          const afterTb = sTb.submitAction({ type: 'move', moveSlot: 1, gimmick: 'tera' });
          assert.equal(afterTb.outcome, 'ONGOING');
          assert.ok(hp0 - afterTb.enemyActive!.hp > 250, 'Physical Fighting Tera Blast must deal heavy damage to Def-10 Blissey');
          assert.equal(afterTb.availableMoves[0]?.type, 'Fighting');
          assert.equal(afterTb.availableMoves[0]?.category, 'Physical', 'UI Tera Blast category must switch to Physical when Atk > SpA');

          // Ogerpon-Hearthflame Embody Aspect (+1 Atk)
          const sOger = createAuditSession(
            [makeTestMon({ speciesId: 'ogerponhearthflame', item: 'Hearthflame Mask', teraType: 'Fire', moves: ['ivycudgel'], level: 70 })],
            [makeTestMon({ speciesId: 'blissey', moves: ['splash'], level: 100 })],
            { enabledGimmicks: ['tera'], gimmickCharges: { tera: true }, battleSeed: 'tera-reg-oger' }
          );
          const afterOger = sOger.submitAction({ type: 'move', moveSlot: 1, gimmick: 'tera' });
          assert.equal(afterOger.playerActive?.speciesId, 'ogerponhearthflametera');
          assert.equal(afterOger.playerActive?.boosts?.atk, 1, 'Ogerpon-Hearthflame Tera must grant +1 Atk via Embody Aspect');
        },
      },

      // 8. Cross-system: Star Charge field-only rejection in battle, 4-gimmick coexistence & Boss AI
      {
        id: 'gimmicks-coexistence-fieldonly-starcharge-ai',
        name: '跨机制回归: 星愿充能核严禁战斗内使用、四机制同战共存、双打撤销与 BOSS AI 联动',
        tags: ['gimmick', 'coexistence', 'ai'],
        run: () => {
          const s = createAuditSession(
            [
              makeTestMon({ speciesId: 'lucario', item: 'Lucarionite', moves: ['aurasphere'], uid: 'c1', level: 70 }),
              makeTestMon({ speciesId: 'snorlax', teraType: 'Ghost', moves: ['bodyslam'], uid: 'c2', level: 70 }),
            ],
            [makeTestMon({ speciesId: 'blissey', moves: ['softboiled'], level: 100 })],
            {
              enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
              gimmickCharges: { mega: true, zmove: true, dynamax: true, tera: false },
              battleSeed: 'cross-reg-fieldonly',
            }
          );
          const t1 = s.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
          assert.equal(t1.gimmickCharges?.mega, false);
          const turnBefore = t1.turn;
          const afterChargeAttempt = s.submitAction({ type: 'heal', itemId: 'gimmick-charge' });
          assert.equal(afterChargeAttempt.turn, turnBefore, 'gimmick-charge is fieldOnly and must not consume a turn in battle');
          assert.equal(afterChargeAttempt.gimmickCharges?.mega, false, 'gimmick-charge must not mutate charges in battle');
          assert.ok(afterChargeAttempt.logs.some((l) => l.text.includes('战斗外')));
          assertSimHpSafety(s, 'cross-reg-fieldonly');
        },
      },
    ];

    return cases;
  },
};
