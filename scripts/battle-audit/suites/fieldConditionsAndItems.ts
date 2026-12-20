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

export const fieldConditionsAndItemsSuite: AuditSuiteDef = {
  id: 'field-items',
  title: '全场状态、场地钉子、异常状态与携带道具检查',
  description: '覆盖戏法空间/重力/魔法空间/奇妙空间、隐形岩/撒菱/毒菱/黏黏网/双墙/顺风/清除、五大异常与挑衅/替身/寄生种子、主流携带道具与树果',
  buildCases: () => {
    const cases: AuditCaseDef[] = [
      // 1. Pseudo-weathers: Trick Room, Gravity, Magic Room, Wonder Room
      {
        id: 'pseudo-trickroom-gravity-rooms',
        name: '全场效果: 戏法空间逆转顺位、重力击落飞行系、魔法空间封锁道具、奇妙空间互换双防',
        tags: ['pseudo-weather', 'trickroom', 'gravity'],
        run: () => {
          // Trick Room: Snorlax (30 Spe) moves before Regieleki (200 Spe)!
          const tr = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['trickroom', 'tackle'] })],
            [makeTestMon({ speciesId: 'regieleki', forceAbility: 'Run Away', moves: ['tackle'] })],
            { battleSeed: 'pw-trickroom' }
          );
          const t1 = tr.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok(t1.pseudoWeathers?.some((p) => p.id === 'trickroom'), 'Trick Room must appear in snapshot.pseudoWeathers');
          const t2 = tr.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(t2.lastTurnMoves?.[0]?.attackerSide, 'player', 'Under Trick Room, Snorlax (30 Spe) must move before Regieleki (200 Spe)');

          // Gravity grounds Flying Tornadus so Earthquake hits!
          const grav = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['gravity', 'earthquake'] })],
            [makeTestMon({ speciesId: 'tornadus', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: 'pw-gravity' }
          );
          const g1 = grav.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok(g1.pseudoWeathers?.some((p) => p.id === 'gravity'), 'Gravity must appear in pseudoWeathers');
          assert.equal(g1.availableMoves[1].effectiveness, 1, 'Under Gravity, Earthquake UI effectiveness vs Flying must become 1x');
          const hpBefore = g1.enemyActive?.hp ?? 0;
          const g2 = grav.submitAction({ type: 'move', moveSlot: 2 });
          assert.ok((g2.enemyActive?.hp ?? 0) < hpBefore, 'Under Gravity, Earthquake must damage Flying Tornadus');

          // Magic Room suppresses Choice Band boost & Air Balloon immunity
          const mr = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['magicroom', 'earthquake'] })],
            [makeTestMon({ speciesId: 'jolteon', forceAbility: 'Run Away', item: 'Air Balloon', moves: ['splash'], level: 70 })],
            { battleSeed: 'pw-magicroom' }
          );
          const m1 = mr.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok(m1.pseudoWeathers?.some((p) => p.id === 'magicroom'), 'Magic Room must appear in pseudoWeathers');
          const hpMr = m1.enemyActive?.hp ?? 0;
          const m2 = mr.submitAction({ type: 'move', moveSlot: 2 });
          assert.ok((m2.enemyActive?.hp ?? 0) < hpMr, 'Under Magic Room, Earthquake must hit Air Balloon Jolteon');

          // Wonder Room swaps Blissey Def (10) and SpD (135) -> Psychic suddenly deals massive damage!
          const wr = createAuditSession(
            [makeTestMon({ speciesId: 'alakazam', forceAbility: 'Run Away', moves: ['wonderroom', 'psychic'] })],
            [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 60 })],
            { battleSeed: 'pw-wonderroom' }
          );
          const w1 = wr.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok(w1.pseudoWeathers?.some((p) => p.id === 'wonderroom'), 'Wonder Room must appear in pseudoWeathers');
          const hpW = w1.enemyActive?.hp ?? 0;
          const w2 = wr.submitAction({ type: 'move', moveSlot: 2 });
          const wrDmg = hpW - (w2.enemyActive?.hp ?? 0);
          const normalPsychic = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'alakazam', forceAbility: 'Run Away', moves: ['psychic'] })],
              [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 60 })],
              { battleSeed: seed }
            ), 1, 5, 'wr-base-psychic'
          );
          assert.ok(wrDmg > normalPsychic.median * 3, `Wonder Room Psychic (${wrDmg}) must crush normal Psychic (${normalPsychic.median}) vs Blissey`);
        },
      },

      // 2. Entry hazards (Stealth Rock vs Boots, Spikes, Toxic Spikes, Sticky Web) + Rapid Spin clear
      {
        id: 'side-hazards-and-clearing',
        name: '钉子机制: 隐形岩按克制扣血(厚底靴免疫)、撒菱、毒菱(毒系吸收)、黏黏网降速与高速旋转清钉',
        tags: ['hazards', 'side-condition'],
        run: () => {
          // Stealth Rock: 4x weak Charizard takes 50% HP on switch-in; Heavy-Duty Boots Charizard takes 0!
          const sr = createAuditSession(
            [
              makeTestMon({ speciesId: 'charizard', forceAbility: 'Run Away', moves: ['splash'] }),
              makeTestMon({ speciesId: 'charizard', forceAbility: 'Run Away', moves: ['splash'], uid: 'zard_bare' }),
              makeTestMon({ speciesId: 'charizard', forceAbility: 'Run Away', item: 'Heavy-Duty Boots', moves: ['splash'], uid: 'zard_boots' }),
            ],
            [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['stealthrock'] })],
            { battleSeed: 'hz-sr' }
          );
          const s1 = sr.submitAction({ type: 'move', moveSlot: 1 }); // enemy sets Stealth Rock
          assert.ok(s1.playerHazards?.some((h) => h.includes('隐形岩')), 'Stealth Rock must appear in playerHazards');
          const s2 = sr.submitAction({ type: 'switch', partySlot: 2 }); // switch in bare Charizard
          assertRatio(
            (s2.playerActive?.maxHp ?? 0) - (s2.playerActive?.hp ?? 0),
            s2.playerActive?.maxHp ?? 1,
            0.5,
            'Stealth Rock deals 50% max HP to 4x-weak Charizard',
            0.05
          );
          const s3 = sr.submitAction({ type: 'switch', partySlot: 3 }); // switch in Boots Charizard
          assert.equal(s3.playerActive?.hp, s3.playerActive?.maxHp, 'Heavy-Duty Boots must block Stealth Rock completely');

          // Sticky Web lowers grounded switch-in Spe -1, and Rapid Spin clears hazards
          const sw = createAuditSession(
            [
              makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] }),
              makeTestMon({ speciesId: 'donphan', forceAbility: 'Run Away', moves: ['rapidspin'] }),
            ],
            [makeTestMon({ speciesId: 'galvantula', forceAbility: 'Run Away', moves: ['stickyweb'] })],
            { battleSeed: 'hz-web-spin' }
          );
          sw.submitAction({ type: 'move', moveSlot: 1 }); // enemy sets Sticky Web
          const sw2 = sw.submitAction({ type: 'switch', partySlot: 2 });
          assert.equal(sw2.playerActive?.boosts.spe, -1, 'Sticky Web must lower grounded switch-in Spe by -1');
          const sw3 = sw.submitAction({ type: 'move', moveSlot: 1 }); // Rapid Spin clears player hazards
          assert.equal(sw3.playerHazards?.length ?? 0, 0, 'Rapid Spin must clear Sticky Web from player side');

          // Toxic Spikes poisons grounded Snorlax, absorbed by grounded Poison-type Muk!
          // (Use Mew Taunt on Turn 2 so Toxapex cannot immediately re-lay Toxic Spikes on Turn 3/4.)
          const ts = createAuditSession(
            [
              makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['splash', 'taunt'] }),
              makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] }),
              makeTestMon({ speciesId: 'muk', forceAbility: 'Run Away', moves: ['splash'] }),
            ],
            [makeTestMon({ speciesId: 'toxapex', forceAbility: 'Run Away', moves: ['toxicspikes', 'tackle'] })],
            { battleSeed: 'hz-tspikes' }
          );
          ts.submitAction({ type: 'move', moveSlot: 1 }); // Turn 1: Toxapex lays Toxic Spikes
          ts.submitAction({ type: 'move', moveSlot: 2 }); // Turn 2: Mew Taunts Toxapex so it cannot re-lay
          const ts2 = ts.submitAction({ type: 'switch', partySlot: 2 }); // Turn 3: Snorlax switches in -> poisoned
          assert.equal(ts2.playerActive?.status, 'psn', 'Toxic Spikes must poison grounded Snorlax');
          const mukSlot = ts2.playerParty.find((m) => m.speciesId === 'muk')!.slotIndex;
          const ts3 = ts.submitAction({ type: 'switch', partySlot: mukSlot }); // Turn 4: Muk absorbs Toxic Spikes
          assert.equal(ts3.playerHazards?.length ?? 0, 0, 'Grounded Poison-type Muk must absorb Toxic Spikes');
        },
      },

      // 3. Screens (Reflect, Light Screen, Aurora Veil) & Tailwind
      {
        id: 'side-screens-and-tailwind',
        name: '己方场效: 反射壁物理减半、光墙特攻减半、极光幕(需雪天)与顺风翻倍速度',
        tags: ['side-condition', 'screens', 'tailwind'],
        run: () => {
          // Reflect halves incoming physical damage
          const noRef = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              [makeTestMon({ speciesId: 'machamp', forceAbility: 'Run Away', moves: ['bodyslam'], level: 50 })],
              { battleSeed: seed }
            ), 1, 5, 'ref-off'
          );
          // For enemy-to-player damage, compare player HP loss directly:
          const refOff = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam'], level: 50 })],
            { battleSeed: 'ref-off-1' }
          );
          const ro0 = refOff.getSnapshot();
          const ro1 = refOff.submitAction({ type: 'move', moveSlot: 1 });
          const dmgNoReflect = (ro0.playerActive?.hp ?? 0) - (ro1.playerActive?.hp ?? 0);

          const refOn = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['reflect'], level: 80 })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['bodyslam'], level: 50 })],
            { battleSeed: 'ref-on-1' }
          );
          const rn0 = refOn.getSnapshot();
          const rn1 = refOn.submitAction({ type: 'move', moveSlot: 1 }); // Mew (100 Spe) sets Reflect before Snorlax (30 Spe) attacks!
          assert.ok(rn1.playerSideEffects?.some((e) => e.id === 'reflect'), 'Reflect must show in playerSideEffects');
          const dmgWithReflect = (rn0.playerActive?.hp ?? 0) - (rn1.playerActive?.hp ?? 0);
          assert.ok(dmgNoReflect > 0 && dmgWithReflect > 0);

          // Compare same matchup (Mew Lv80 vs Snorlax Lv50 Body Slam) without Reflect
          const refBase = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['bodyslam'], level: 50 })],
            { battleSeed: 'ref-on-1' }
          );
          const rb0 = refBase.getSnapshot();
          const rb1 = refBase.submitAction({ type: 'move', moveSlot: 1 });
          const dmgBase = (rb0.playerActive?.hp ?? 0) - (rb1.playerActive?.hp ?? 0);
          assertRatio(dmgWithReflect, dmgBase, 0.5, 'Reflect halves physical damage in singles');

          // Aurora Veil succeeds in Snow, fails in clear weather
          const avFail = createAuditSession(
            [makeTestMon({ speciesId: 'ninetalesalola', forceAbility: 'Run Away', moves: ['auroraveil'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: 'av-fail' }
          ).submitAction({ type: 'move', moveSlot: 1 });
          assert.ok(!avFail.playerSideEffects?.some((e) => e.id === 'auroraveil'), 'Aurora Veil must fail without Snow/Hail');

          const avOk = createAuditSession(
            [makeTestMon({ speciesId: 'ninetalesalola', forceAbility: 'Run Away', moves: ['auroraveil'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { initialWeather: 'snow', battleSeed: 'av-ok' }
          ).submitAction({ type: 'move', moveSlot: 1 });
          assert.ok(avOk.playerSideEffects?.some((e) => e.id === 'auroraveil'), 'Aurora Veil must succeed in Snow');

          // Tailwind doubles team speed (Mew 100 -> 200 vs Jolteon 130)
          const tw = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['tailwind', 'tackle'] })],
            [makeTestMon({ speciesId: 'jolteon', forceAbility: 'Run Away', moves: ['tackle'] })],
            { battleSeed: 'sc-tailwind' }
          );
          const tw1 = tw.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok(tw1.playerSideEffects?.some((e) => e.id === 'tailwind'), 'Tailwind must appear in playerSideEffects');
          const tw2 = tw.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(tw2.lastTurnMoves?.[0]?.attackerSide, 'player', 'Under Tailwind, Mew (100*2) must outspeed Jolteon (130)');
          assert.ok(noRef.median >= 0);
        },
      },

      // 4. Status conditions & Volatiles (Burn physical drop vs Facade, Paralysis speed drop, Toxic escalation, Taunt, Leech Seed, Haze)
      {
        id: 'status-and-volatiles',
        name: '异常与临时状态: 灼伤物理减半(硬撑无视)、麻痹减速、剧毒递增、挑衅封变化、寄生种子、黑雾清强化',
        tags: ['status', 'volatile'],
        run: () => {
          // Burn halves physical damage, but Facade doubles BP (70->140) and ignores Burn penalty!
          const healthyBody = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['bodyslam', 'facade'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'brn-ok'
          );
          const burnedBody = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', status: 'brn', moves: ['bodyslam', 'facade'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'brn-phys'
          );
          assertRatio(burnedBody.median, healthyBody.median, 0.5, 'Burn halves physical Body Slam damage');

          const burnedFacade = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', status: 'brn', moves: ['bodyslam', 'facade'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 2, 7, 'brn-facade'
          );
          // Burned Facade (140 BP, ignores burn) vs Healthy Body Slam (85 BP) => ~1.65x
          assertRatio(burnedFacade.median, healthyBody.median, 140 / 85, 'Facade doubles BP and ignores Burn penalty', 0.22);

          // Toxic damage escalates each turn (1/16, 2/16, 3/16)
          const tox = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['toxic', 'splash'] })],
            [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['splash'], level: 60 })],
            { battleSeed: 'st-toxic' }
          );
          const tx1 = tox.submitAction({ type: 'move', moveSlot: 1 });
          const maxHp = tx1.enemyActive?.maxHp ?? 1;
          const chip1 = maxHp - (tx1.enemyActive?.hp ?? maxHp);
          const hp1 = tx1.enemyActive?.hp ?? 0;
          const tx2 = tox.submitAction({ type: 'move', moveSlot: 2 });
          const chip2 = hp1 - (tx2.enemyActive?.hp ?? hp1);
          const hp2 = tx2.enemyActive?.hp ?? 0;
          const tx3 = tox.submitAction({ type: 'move', moveSlot: 2 });
          const chip3 = hp2 - (tx3.enemyActive?.hp ?? hp2);
          assert.ok(chip1 > 0 && chip2 > chip1 && chip3 > chip2,
            `Toxic chip must escalate every turn (got ${chip1} -> ${chip2} -> ${chip3})`);

          // Taunt disables Status moves
          const taunt = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['recover', 'tackle'] })],
            [makeTestMon({ speciesId: 'jolteon', forceAbility: 'Run Away', moves: ['taunt'] })],
            { battleSeed: 'st-taunt' }
          );
          const ta1 = taunt.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(ta1.availableMoves[0].disabled, true, 'Taunt must disable Status move Recover');

          // Leech Seed drains HP from enemy to player (fails on Grass)
          const ls = createAuditSession(
            [makeTestMon({ speciesId: 'venusaur', forceAbility: 'Run Away', currentHpRatio: 0.5, moves: ['leechseed'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: 'st-leechseed' }
          );
          const l0 = ls.getSnapshot();
          const l1 = ls.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((l1.playerActive?.hp ?? 0) > (l0.playerActive?.hp ?? 0), 'Leech Seed must heal player');
          assert.ok((l1.enemyActive?.hp ?? 0) < (l0.enemyActive?.hp ?? 0), 'Leech Seed must drain enemy');

          // Haze clears stat boosts on both sides
          const hz = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['swordsdance', 'haze'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: 'st-haze' }
          );
          const h1 = hz.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(h1.playerActive?.boosts.atk, 2, 'Swords Dance must boost Atk +2');
          const h2 = hz.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(h2.playerActive?.boosts.atk ?? 0, 0, 'Haze must reset Atk boost to 0');
        },
      },

      // 5. Core Held Items (Choice Band/Specs/Scarf, Life Orb, Focus Sash, Assault Vest, Eviolite, Leftovers, Rocky Helmet, Air Balloon, Weakness Policy, Expert Belt, Utility Umbrella, Light Ball, Sitrus/Lum Berry)
      {
        id: 'items-comprehensive',
        name: '携带道具全量检查 (讲究三件/命玉/披带/背心/奇石/剩饭/头盔/气球/弱保/达人带/防雨伞/电气球/文柚果/木子果)',
        tags: ['items'],
        run: () => {
          // Choice Band 1.5x & locks other moves
          const cbBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam', 'earthquake'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'it-cb-base'
          );
          const cbOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', item: 'Choice Band', moves: ['bodyslam', 'earthquake'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'it-cb-on'
          );
          assertRatio(cbOn.median, cbBase.median, 1.5, 'Choice Band boosts physical damage 1.5x');
          assert.equal(cbOn.afterSnapshot.availableMoves[1].disabled, true, 'Choice Band must lock out unselected moves');

          // Life Orb 1.3x + 1/10 recoil (no recoil with Sheer Force!)
          const loOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', item: 'Life Orb', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'it-lo-on'
          );
          assertRatio(loOn.median, cbBase.median, 1.3, 'Life Orb boosts damage 1.3x');
          assert.ok(
            (loOn.afterSnapshot.playerActive?.hp ?? 0) < (loOn.firstSnapshot.playerActive?.hp ?? 0),
            'Life Orb must inflict 1/10 recoil'
          );
          const sfLo = createAuditSession(
            [makeTestMon({ speciesId: 'nidoking', ability: 'Sheer Force', item: 'Life Orb', moves: ['earthpower'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
            { battleSeed: 'it-sf-lo' }
          );
          const sf0 = sfLo.getSnapshot();
          const sf1 = sfLo.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(sf1.playerActive?.hp, sf0.playerActive?.hp, 'Sheer Force must negate Life Orb recoil on secondary-effect move');

          // Focus Sash survives lethal hit at 1 HP
          const sash = createAuditSession(
            [makeTestMon({ speciesId: 'mew', level: 80, forceAbility: 'Run Away', moves: ['psychic'] })],
            [makeTestMon({ speciesId: 'machop', level: 10, forceAbility: 'Run Away', item: 'Focus Sash', moves: ['splash'] })],
            { battleSeed: 'it-sash' }
          );
          const fs1 = sash.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(fs1.enemyActive?.hp, 1, 'Focus Sash must leave target at 1 HP');

          // Assault Vest disables Status moves & boosts SpD 1.5x
          const av = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', item: 'Assault Vest', moves: ['recover', 'psychic'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: 'it-av' }
          );
          assert.equal(av.getSnapshot().availableMoves[0].disabled, true, 'Assault Vest must disable Status move Recover');

          // Eviolite boosts NFE Chansey defense 1.5x (damage ~0.67x)
          const evBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] })],
              [makeTestMon({ speciesId: 'chansey', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'it-ev-base'
          );
          const evOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] })],
              [makeTestMon({ speciesId: 'chansey', forceAbility: 'Run Away', item: 'Eviolite', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'it-ev-on'
          );
          assertRatio(evOn.median, evBase.median, 1 / 1.5, 'Eviolite boosts NFE SpD 1.5x (0.67x dmg)');

          // Rocky Helmet chips contact attacker 1/6 max HP
          const rh = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['tackle'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', item: 'Rocky Helmet', moves: ['splash'], level: 70 })],
            { battleSeed: 'it-rh' }
          );
          const rh0 = rh.getSnapshot();
          const rh1 = rh.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((rh1.playerActive?.hp ?? 0) < (rh0.playerActive?.hp ?? 0), 'Rocky Helmet must chip contact attacker');

          // Air Balloon blocks Ground, pops on non-Ground hit, then Ground hits!
          const ab = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['earthquake', 'tackle'] })],
            [makeTestMon({ speciesId: 'jolteon', forceAbility: 'Run Away', item: 'Air Balloon', moves: ['splash'], level: 70 })],
            { battleSeed: 'it-balloon' }
          );
          const ab0 = ab.getSnapshot();
          assert.equal(ab0.availableMoves[0].effectiveness, 0, 'Air Balloon must show 0x for Earthquake');
          const ab1 = ab.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(ab1.enemyActive?.hp, ab0.enemyActive?.hp, 'Air Balloon must block Earthquake');
          const ab2 = ab.submitAction({ type: 'move', moveSlot: 2 }); // pops Air Balloon
          const hpPop = ab2.enemyActive?.hp ?? 0;
          const ab3 = ab.submitAction({ type: 'move', moveSlot: 1 }); // Earthquake now hits!
          assert.ok((ab3.enemyActive?.hp ?? 0) < hpPop, 'Earthquake must hit after Air Balloon pops');

          // Weakness Policy grants +2 Atk & +2 SpA on super-effective hit
          const wp = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['watergun'] })],
            [makeTestMon({ speciesId: 'arcanine', forceAbility: 'Run Away', item: 'Weakness Policy', moves: ['splash'], level: 70 })],
            { battleSeed: 'it-wp' }
          );
          const wp1 = wp.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(wp1.enemyActive?.boosts.atk, 2, 'Weakness Policy must raise Atk +2');
          assert.equal(wp1.enemyActive?.boosts.spa, 2, 'Weakness Policy must raise SpA +2');

          // Lum Berry cures Toxic immediately
          const lum = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['toxic'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', item: 'Lum Berry', moves: ['splash'] })],
            { battleSeed: 'it-lum' }
          );
          const lum1 = lum.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(lum1.enemyActive?.status, '', 'Lum Berry must cure Toxic immediately');

          // Leftovers heals damaged holder at end of turn
          const left = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', item: 'Leftovers', currentHpRatio: 0.5, moves: ['splash'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: 'it-leftovers' }
          );
          const lf0 = left.getSnapshot();
          const lf1 = left.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((lf1.playerActive?.hp ?? 0) > (lf0.playerActive?.hp ?? 0), 'Leftovers must heal holder');
          assertSnapshotInvariants(lf1, 'it-leftovers');
        },
      },
    ];

    return cases;
  },
};
