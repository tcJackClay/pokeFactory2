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

export const abilitiesSuite: AuditSuiteDef = {
  id: 'abilities',
  title: '全类别特性机制与交互检查',
  description: '覆盖属性免疫/吸收、标志免疫、减伤/增伤、属性改写、破格穿透、先制/延后、威吓/反威吓、魔法镜、化学变化气体与回复类特性',
  buildCases: () => {
    const cases: AuditCaseDef[] = [
      // 1. Type immunity & absorb abilities (+ UI effectiveness = 0 parity!)
      {
        id: 'ability-type-immunities',
        name: '属性免疫/吸收特性 (飘浮/食土/储水/引水/干燥皮肤/蓄电/避雷针/电气引擎/引火/焦香之躯/食草)',
        tags: ['ability', 'immunity'],
        run: () => {
          const table: Array<{ ability: string; species: string; move: string }> = [
            { ability: 'Levitate', species: 'latios', move: 'earthquake' },
            { ability: 'Earth Eater', species: 'orthworm', move: 'earthquake' },
            { ability: 'Earth Eater', species: 'orthworm', move: 'thousandarrows' }, // Earth Eater absorbs even Thousand Arrows!
            { ability: 'Water Absorb', species: 'vaporeon', move: 'surf' },
            { ability: 'Storm Drain', species: 'gastrodon', move: 'surf' },
            { ability: 'Dry Skin', species: 'toxicroak', move: 'surf' },
            { ability: 'Volt Absorb', species: 'jolteon', move: 'thunderbolt' },
            { ability: 'Lightning Rod', species: 'raichu', move: 'thunderbolt' },
            { ability: 'Motor Drive', species: 'electivire', move: 'thunderbolt' },
            { ability: 'Flash Fire', species: 'arcanine', move: 'flamethrower' },
            { ability: 'Well-Baked Body', species: 'dachsbun', move: 'flamethrower' },
            { ability: 'Sap Sipper', species: 'azumarill', move: 'energyball' },
          ];
          for (const row of table) {
            const s = createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: [row.move] })],
              [makeTestMon({ speciesId: row.species, ability: row.ability, moves: ['splash'], currentHpRatio: 0.7 })],
              { battleSeed: `ab-imm-${row.ability}-${row.move}` }
            );
            const s0 = s.getSnapshot();
            assert.equal(
              s0.availableMoves[0].effectiveness,
              0,
              `UI effectiveness for ${row.move} vs ${row.ability} must be 0`
            );
            const s1 = s.submitAction({ type: 'move', moveSlot: 1 });
            assertSnapshotInvariants(s1, `ab-imm-${row.ability}-${row.move}`);
            assert.ok(
              (s1.enemyActive?.hp ?? 0) >= (s0.enemyActive?.hp ?? 0),
              `${row.ability} must take 0 damage (or heal) from ${row.move}`
            );
          }
        },
      },

      // 2. Flag immunity abilities (Soundproof, Bulletproof, Wind Rider) & Wonder Guard
      {
        id: 'ability-flag-immunities-and-wonderguard',
        name: '招式标志免疫 (隔音/防弹/乘风) 与 神奇守护',
        tags: ['ability', 'immunity', 'wonderguard'],
        run: () => {
          const flagRows = [
            { ability: 'Soundproof', species: 'electrode', move: 'hypervoice' },
            { ability: 'Bulletproof', species: 'chesnaught', move: 'shadowball' },
            { ability: 'Wind Rider', species: 'brambleghast', move: 'hurricane' },
          ];
          for (const row of flagRows) {
            const s = createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: [row.move] })],
              [makeTestMon({ speciesId: row.species, ability: row.ability, moves: ['splash'] })],
              { battleSeed: `ab-flag-${row.ability}` }
            );
            const s0 = s.getSnapshot();
            assert.equal(s0.availableMoves[0].effectiveness, 0, `UI effectiveness for ${row.move} vs ${row.ability} must be 0`);
            const s1 = s.submitAction({ type: 'move', moveSlot: 1 });
            assert.equal(s1.enemyActive?.hp, s0.enemyActive?.hp, `${row.ability} must block ${row.move}`);
          }

          // Wonder Guard (Shedinja: Bug/Ghost): blocks neutral Thunderbolt (0), hit by super-effective Flamethrower
          const wg = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['thunderbolt', 'flamethrower'] })],
            [makeTestMon({ speciesId: 'shedinja', ability: 'Wonder Guard', moves: ['splash'] })],
            { battleSeed: 'ab-wonderguard' }
          );
          const wg0 = wg.getSnapshot();
          assert.equal(wg0.availableMoves[0].effectiveness, 0, 'Wonder Guard must show 0x for neutral Thunderbolt');
          assert.equal(wg0.availableMoves[1].effectiveness, 2, 'Wonder Guard must show 2x for super-effective Flamethrower');
          const wg1 = wg.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(wg1.enemyActive?.hp, 1, 'Wonder Guard must block neutral Thunderbolt');
          const wg2 = wg.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(wg2.outcome, 'WIN', 'Wonder Guard must be KOed by super-effective Flamethrower');
        },
      },

      // 3. Defensive multiplier abilities (Thick Fat, Purifying Salt, Fluffy, Water Bubble, Filter, Multiscale, Fur Coat)
      {
        id: 'ability-defensive-modifiers',
        name: '减伤防御特性 (厚脂肪/洁净之盐/毛茸茸/水泡/过滤/多重鳞片/毛皮大衣)',
        tags: ['ability', 'defense'],
        run: () => {
          // Thick Fat halves Fire
          const tfBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'snorlax', ability: 'Immunity', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'tf-base'
          );
          const tfOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'snorlax', ability: 'Thick Fat', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'tf-on'
          );
          assertRatio(tfOn.median, tfBase.median, 0.5, 'Thick Fat halves Fire damage');

          // Purifying Salt halves Ghost & blocks status
          const psBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['shadowball'] })],
              [makeTestMon({ speciesId: 'garganacl', ability: 'Sturdy', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'ps-base'
          );
          const psOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['shadowball', 'toxic'] })],
              [makeTestMon({ speciesId: 'garganacl', ability: 'Purifying Salt', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'ps-on'
          );
          assertRatio(psOn.median, psBase.median, 0.5, 'Purifying Salt halves Ghost damage');
          const psStatus = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['toxic'] })],
            [makeTestMon({ speciesId: 'garganacl', ability: 'Purifying Salt', moves: ['splash'] })],
            { battleSeed: 'ps-status' }
          ).submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(psStatus.enemyActive?.status, '', 'Purifying Salt must block Toxic');

          // Multiscale halves incoming damage at full HP (vs 90% pre-battle HP on player side)
          const msFullSamples: number[] = [];
          const msDamagedSamples: number[] = [];
          for (let i = 0; i < 7; i++) {
            const sFull = createAuditSession(
              [makeTestMon({ speciesId: 'dragonite', ability: 'Multiscale', moves: ['splash'], level: 70 })],
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] })],
              { battleSeed: `ms-full-${i}` }
            );
            const f0 = sFull.getSnapshot();
            const f1 = sFull.submitAction({ type: 'move', moveSlot: 1 });
            msFullSamples.push((f0.playerActive?.hp ?? 0) - (f1.playerActive?.hp ?? 0));

            const sDmg = createAuditSession(
              [makeTestMon({ speciesId: 'dragonite', ability: 'Multiscale', currentHpRatio: 0.9, moves: ['splash'], level: 70 })],
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] })],
              { battleSeed: `ms-dmg-${i}` }
            );
            const d0 = sDmg.getSnapshot();
            const d1 = sDmg.submitAction({ type: 'move', moveSlot: 1 });
            msDamagedSamples.push((d0.playerActive?.hp ?? 0) - (d1.playerActive?.hp ?? 0));
          }
          msFullSamples.sort((a, b) => a - b);
          msDamagedSamples.sort((a, b) => a - b);
          assertRatio(msFullSamples[3], msDamagedSamples[3], 0.5, 'Multiscale halves damage at full HP');

          // Fluffy halves Contact physical damage & doubles Fire damage
          const flContactBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'bewear', ability: 'Klutz', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'fl-c-base'
          );
          const flContactOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'bewear', ability: 'Fluffy', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'fl-c-on'
          );
          assertRatio(flContactOn.median, flContactBase.median, 0.5, 'Fluffy halves Contact damage');

          const flFireBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'bewear', ability: 'Klutz', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'fl-f-base'
          );
          const flFireOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'bewear', ability: 'Fluffy', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'fl-f-on'
          );
          assertRatio(flFireOn.median, flFireBase.median, 2.0, 'Fluffy doubles Fire damage');

          // Filter reduces super-effective damage to 0.75x
          const filBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['earthpower'] })],
              [makeTestMon({ speciesId: 'aggronmega', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'fil-base'
          );
          const filOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['earthpower'] })],
              [makeTestMon({ speciesId: 'aggronmega', forceAbility: 'Filter', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'fil-on'
          );
          assertRatio(filOn.median, filBase.median, 0.75, 'Filter reduces super-effective damage to 0.75x');

          // Fur Coat halves physical damage
          const fcBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'furfrou', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'fc-base'
          );
          const fcOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'furfrou', ability: 'Fur Coat', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'fc-on'
          );
          assertRatio(fcOn.median, fcBase.median, 0.5, 'Fur Coat halves physical damage');
        },
      },

      // 4. Offensive power abilities (Huge Power, Adaptability, Technician, Tinted Lens, Guts, Water Bubble)
      {
        id: 'ability-offensive-modifiers',
        name: '进攻增伤特性 (大力士/适应力/技术高手/有色眼镜/毅力/水泡)',
        tags: ['ability', 'offense'],
        run: () => {
          // Huge Power doubles physical attack
          const hpBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'azumarill', ability: 'Thick Fat', moves: ['waterfall'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'hp-base'
          );
          const hpOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'azumarill', ability: 'Huge Power', moves: ['waterfall'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'hp-on'
          );
          assertRatio(hpOn.median, hpBase.median, 2.0, 'Huge Power doubles physical damage');

          // Adaptability boosts STAB from 1.5x to 2.0x (ratio 4/3 = 1.333)
          const adBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'porygonz', ability: 'Download', moves: ['triattack'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'ad-base'
          );
          const adOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'porygonz', ability: 'Adaptability', moves: ['triattack'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'ad-on'
          );
          // Use Snorlax with higher Def vs SpD? Actually Download gives +1 Atk vs Snorlax (Def 65 < SpD 110), so Tri Attack (Special) is unaffected!
          assertRatio(adOn.median, adBase.median, 4 / 3, 'Adaptability raises STAB 1.5x -> 2.0x');

          // Technician boosts BP <= 60 moves by 1.5x
          const techBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'scizor', ability: 'Swarm', moves: ['aerialace'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'tech-base'
          );
          const techOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'scizor', ability: 'Technician', moves: ['aerialace'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'tech-on'
          );
          assertRatio(techOn.median, techBase.median, 1.5, 'Technician boosts 60-BP Aerial Ace by 1.5x');

          // Tinted Lens doubles resisted hits (Bug Buzz vs Registeel 0.5x -> 1x)
          const tlBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'yanmega', ability: 'Speed Boost', moves: ['bugbuzz'] })],
              [makeTestMon({ speciesId: 'registeel', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'tl-base'
          );
          const tlOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'yanmega', ability: 'Tinted Lens', moves: ['bugbuzz'] })],
              [makeTestMon({ speciesId: 'registeel', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'tl-on'
          );
          assertRatio(tlOn.median, tlBase.median, 2.0, 'Tinted Lens doubles resisted damage');

          // Guts boosts Atk 1.5x when Burned AND ignores Burn physical halving (ratio 3.0x vs non-Guts burned, 1.5x vs healthy)
          const gutsHealthy = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'ursaring', ability: 'Guts', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'guts-ok'
          );
          const gutsBurned = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'ursaring', ability: 'Guts', status: 'brn', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'guts-brn'
          );
          assertRatio(gutsBurned.median, gutsHealthy.median, 1.5, 'Guts with Burn deals 1.5x (ignores Burn drop)');

          // Water Bubble doubles Water damage & prevents Burn
          const wbBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'araquanid', ability: 'Water Absorb', moves: ['surf'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'wbub-base'
          );
          const wbOn = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'araquanid', ability: 'Water Bubble', moves: ['surf'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'wbub-on'
          );
          assertRatio(wbOn.median, wbBase.median, 2.0, 'Water Bubble doubles Water damage');
        },
      },

      // 5. Type conversion (-ate, Liquid Voice), Scrappy, Mold Breaker
      {
        id: 'ability-type-change-scrappy-moldbreaker',
        name: '皮肤系属性改写 (妖精/冰冻/飞行/电气皮肤/湿润之声)、胆量打幽灵与破格无视防御特性',
        tags: ['ability', 'ate', 'scrappy', 'moldbreaker'],
        run: () => {
          // Pixilate converts Normal Hyper Voice -> Fairy (hits Ghost Dusknoir & UI shows 1x, hits Dragon 2x!)
          const pix = createAuditSession(
            [makeTestMon({ speciesId: 'sylveon', ability: 'Pixilate', moves: ['hypervoice'] })],
            [makeTestMon({ speciesId: 'haxorus', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: 'ab-pixilate' }
          );
          const p0 = pix.getSnapshot();
          assert.equal(p0.availableMoves[0].effectiveness, 2, 'Pixilate Hyper Voice UI effectiveness vs Dragon must be 2x');
          const p1 = pix.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((p1.enemyActive?.hp ?? 0) < (p0.enemyActive?.hp ?? 0), 'Pixilate Hyper Voice must damage Dragon');

          // Liquid Voice converts Hyper Voice -> Water (2x vs Arcanine)
          const lv = createAuditSession(
            [makeTestMon({ speciesId: 'primarina', ability: 'Liquid Voice', moves: ['hypervoice'] })],
            [makeTestMon({ speciesId: 'arcanine', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: 'ab-liquidvoice' }
          );
          assert.equal(lv.getSnapshot().availableMoves[0].effectiveness, 2, 'Liquid Voice Hyper Voice must show 2x vs Fire');

          // Scrappy hits Ghost with Normal/Fighting
          const scrappy = createAuditSession(
            [makeTestMon({ speciesId: 'kangaskhan', ability: 'Scrappy', moves: ['bodyslam', 'brickbreak'] })],
            [makeTestMon({ speciesId: 'dusknoir', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: 'ab-scrappy' }
          );
          const sc0 = scrappy.getSnapshot();
          assert.equal(sc0.availableMoves[0].effectiveness, 1, 'Scrappy Normal move vs Ghost must be 1x');
          assert.equal(sc0.availableMoves[1].effectiveness, 1, 'Scrappy Fighting move vs Ghost must be 1x');
          const sc1 = scrappy.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((sc1.enemyActive?.hp ?? 0) < (sc0.enemyActive?.hp ?? 0), 'Scrappy must damage Ghost with Normal move');

          // Mold Breaker pierces Levitate & Sturdy!
          const mbLev = createAuditSession(
            [makeTestMon({ speciesId: 'haxorus', ability: 'Mold Breaker', moves: ['earthquake'] })],
            [makeTestMon({ speciesId: 'latios', ability: 'Levitate', moves: ['splash'], level: 70 })],
            { battleSeed: 'ab-mb-levitate' }
          );
          const ml0 = mbLev.getSnapshot();
          assert.equal(ml0.availableMoves[0].effectiveness, 1, 'Mold Breaker Earthquake UI effectiveness vs Levitate must be 1x');
          const ml1 = mbLev.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((ml1.enemyActive?.hp ?? 0) < (ml0.enemyActive?.hp ?? 0), 'Mold Breaker must pierce Levitate');

          const mbSturdy = createAuditSession(
            [makeTestMon({ speciesId: 'haxorus', level: 80, ability: 'Mold Breaker', moves: ['earthquake'] })],
            [makeTestMon({ speciesId: 'magnemite', level: 10, ability: 'Sturdy', moves: ['splash'] })],
            { battleSeed: 'ab-mb-sturdy' }
          );
          const ms1 = mbSturdy.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(ms1.outcome, 'WIN', 'Mold Breaker must OHKO through Sturdy');
        },
      },

      // 6. Priority & Turn Order Abilities (Prankster vs Dark / foeSide, Gale Wings, Triage, Queenly Majesty, Mycelium Might)
      {
        id: 'ability-priority-and-order',
        name: '先制与行动顺位特性 (恶作剧之心/疾风之翼/先行治疗/女王的威严/菌丝之力)',
        tags: ['ability', 'priority'],
        run: () => {
          // Prankster blocked by Dark type on Thunder Wave, allowed on Stealth Rock (foeSide)
          const prk = createAuditSession(
            [makeTestMon({ speciesId: 'whimsicott', ability: 'Prankster', moves: ['thunderwave', 'stealthrock'] })],
            [makeTestMon({ speciesId: 'umbreon', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: 'ab-prankster-dark' }
          );
          const p0 = prk.getSnapshot();
          assert.equal(p0.availableMoves[0].priority, 1, 'Prankster Thunder Wave priority must be +1');
          const p1 = prk.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(p1.enemyActive?.status, '', 'Dark-type Umbreon must be immune to Prankster Thunder Wave');
          const p2 = prk.submitAction({ type: 'move', moveSlot: 2 });
          assert.ok(p2.enemyHazards?.some((h) => h.includes('隐形岩')), 'Prankster Stealth Rock (foeSide) must succeed vs Dark foe');

          // Gale Wings gives Flying move +1 at full HP (slow Talonflame Lv.30 outspeeds Regieleki Lv.50!)
          const gw = createAuditSession(
            [makeTestMon({ speciesId: 'talonflame', level: 30, ability: 'Gale Wings', moves: ['aerialace'] })],
            [makeTestMon({ speciesId: 'regieleki', level: 50, forceAbility: 'Run Away', moves: ['tackle'] })],
            { battleSeed: 'ab-galewings' }
          );
          assert.equal(gw.getSnapshot().availableMoves[0].priority, 1, 'Gale Wings at full HP must grant +1 priority');
          const gw1 = gw.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(gw1.lastTurnMoves?.[0]?.attackerSide, 'player', 'Gale Wings Aerial Ace must outspeed Regieleki');

          // Triage gives Giga Drain +3 priority (outspeeds Extreme Speed +2!)
          const tr = createAuditSession(
            [makeTestMon({ speciesId: 'comfey', ability: 'Triage', moves: ['gigadrain'] })],
            [makeTestMon({ speciesId: 'lucario', forceAbility: 'Run Away', moves: ['extremespeed'] })],
            { battleSeed: 'ab-triage' }
          );
          assert.equal(tr.getSnapshot().availableMoves[0].priority, 3, 'Triage Giga Drain priority must be +3');
          const tr1 = tr.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(tr1.lastTurnMoves?.[0]?.attackerSide, 'player', 'Triage (+3) must outspeed Extreme Speed (+2)');

          // Queenly Majesty blocks Extreme Speed
          const qm = createAuditSession(
            [makeTestMon({ speciesId: 'lucario', forceAbility: 'Run Away', moves: ['extremespeed'] })],
            [makeTestMon({ speciesId: 'tsareena', ability: 'Queenly Majesty', moves: ['splash'] })],
            { battleSeed: 'ab-qm' }
          );
          const q0 = qm.getSnapshot();
          const q1 = qm.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(q1.enemyActive?.hp, q0.enemyActive?.hp, 'Queenly Majesty must block Extreme Speed');

          // Mycelium Might moves last on Spore but pierces Magic Bounce!
          const mm = createAuditSession(
            [makeTestMon({ speciesId: 'toedscruel', ability: 'Mycelium Might', moves: ['spore'] })],
            [makeTestMon({ speciesId: 'espeon', ability: 'Magic Bounce', moves: ['tackle'] })],
            { battleSeed: 'ab-mycelium' }
          );
          const m1 = mm.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(m1.lastTurnMoves?.[0]?.attackerSide, 'enemy', 'Mycelium Might must delay Spore behind Espeon');
          assert.equal(m1.enemyActive?.status, 'slp', 'Mycelium Might Spore must bypass Magic Bounce');
        },
      },

      // 7. Stat / Suppression / Utility Abilities (Intimidate vs Clear Body / Defiant / Contrary, Unaware, Neutralizing Gas, Sturdy, Magic Guard, Disguise)
      {
        id: 'ability-stat-suppression-utility',
        name: '能力与压制特性 (威吓/恒净之躯/不服输/唱反调/纯朴/化学变化气体/结实/魔法防守/画皮)',
        tags: ['ability', 'stat', 'suppression'],
        run: () => {
          // Intimidate drops normal foe Atk -1, blocked by Clear Body, triggers Defiant (+1 net!), reversed by Contrary (+1!)
          const intimNorm = createAuditSession(
            [makeTestMon({ speciesId: 'arcanine', ability: 'Intimidate', moves: ['splash'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { battleSeed: 'ab-intim-norm' }
          ).getSnapshot();
          assert.equal(intimNorm.enemyActive?.boosts.atk, -1, 'Intimidate must lower foe Atk by -1');

          const intimClear = createAuditSession(
            [makeTestMon({ speciesId: 'arcanine', ability: 'Intimidate', moves: ['splash'] })],
            [makeTestMon({ speciesId: 'metagross', ability: 'Clear Body', moves: ['splash'] })],
            { battleSeed: 'ab-intim-clear' }
          ).getSnapshot();
          assert.equal(intimClear.enemyActive?.boosts.atk ?? 0, 0, 'Clear Body must block Intimidate');

          const intimDefiant = createAuditSession(
            [makeTestMon({ speciesId: 'arcanine', ability: 'Intimidate', moves: ['splash'] })],
            [makeTestMon({ speciesId: 'kingambit', ability: 'Defiant', moves: ['splash'] })],
            { battleSeed: 'ab-intim-defiant' }
          ).getSnapshot();
          assert.equal(intimDefiant.enemyActive?.boosts.atk, 1, 'Defiant must turn Intimidate (-1 +2) into +1 Atk');

          const intimContrary = createAuditSession(
            [makeTestMon({ speciesId: 'arcanine', ability: 'Intimidate', moves: ['splash'] })],
            [makeTestMon({ speciesId: 'serperior', ability: 'Contrary', moves: ['splash'] })],
            { battleSeed: 'ab-intim-contrary' }
          ).getSnapshot();
          assert.equal(intimContrary.enemyActive?.boosts.atk, 1, 'Contrary must invert Intimidate into +1 Atk');

          // Neutralizing Gas suppresses Levitate so Earthquake hits!
          const ng = createAuditSession(
            [makeTestMon({ speciesId: 'weezinggalar', ability: 'Neutralizing Gas', moves: ['earthquake'] })],
            [makeTestMon({ speciesId: 'latios', ability: 'Levitate', moves: ['splash'], level: 70 })],
            { battleSeed: 'ab-ngas' }
          );
          const ng0 = ng.getSnapshot();
          const ng1 = ng.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((ng1.enemyActive?.hp ?? 0) < (ng0.enemyActive?.hp ?? 0), 'Neutralizing Gas must suppress Levitate');

          // Sturdy survives fatal hit at 1 HP
          const st = createAuditSession(
            [makeTestMon({ speciesId: 'haxorus', level: 80, forceAbility: 'Run Away', moves: ['earthquake'] })],
            [makeTestMon({ speciesId: 'magnemite', level: 10, ability: 'Sturdy', moves: ['splash'] })],
            { battleSeed: 'ab-sturdy' }
          );
          const st1 = st.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(st1.enemyActive?.hp, 1, 'Sturdy must survive lethal hit at 1 HP');

          // Magic Guard blocks Sandstorm & Burn residual damage
          const mg = createAuditSession(
            [makeTestMon({ speciesId: 'clefable', ability: 'Magic Guard', status: 'brn', moves: ['splash'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { initialWeather: 'sandstorm', battleSeed: 'ab-magicguard' }
          );
          const mg0 = mg.getSnapshot();
          const mg1 = mg.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(mg1.playerActive?.hp, mg0.playerActive?.hp, 'Magic Guard must block both Sandstorm and Burn chip');

          // Disguise absorbs first hit (1/8 chip in Gen 8/9) instead of full lethal hit
          const dg = createAuditSession(
            [makeTestMon({ speciesId: 'mew', level: 80, forceAbility: 'Run Away', moves: ['shadowball'] })],
            [makeTestMon({ speciesId: 'mimikyu', level: 20, ability: 'Disguise', moves: ['splash'] })],
            { battleSeed: 'ab-disguise' }
          );
          const dg1 = dg.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((dg1.enemyActive?.hp ?? 0) > 0, 'Disguise must block lethal Shadow Ball and leave Mimikyu alive');

          // Unaware defender ignores attacker +6 Attack boosts
          const unaSession = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['bellydrum', 'bodyslam'] })],
            [makeTestMon({ speciesId: 'quagsire', ability: 'Unaware', moves: ['splash'], level: 80 })],
            { battleSeed: 'ab-unaware-boosted' }
          );
          const u1 = unaSession.submitAction({ type: 'move', moveSlot: 1 }); // +6 Atk
          const hpU1 = u1.enemyActive?.hp ?? 0;
          const u2 = unaSession.submitAction({ type: 'move', moveSlot: 2 });
          const dmgBoosted = hpU1 - (u2.enemyActive?.hp ?? 0);

          const unaBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'quagsire', ability: 'Unaware', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 5, 'ab-unaware-base'
          );
          assertRatio(dmgBoosted, unaBase.median, 1.0, 'Unaware Quagsire ignores +6 Attack Belly Drum', 0.22);
        },
      },
    ];

    return cases;
  },
};
