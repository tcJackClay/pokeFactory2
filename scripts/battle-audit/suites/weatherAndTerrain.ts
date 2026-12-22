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

export const weatherAndTerrainSuite: AuditSuiteDef = {
  id: 'weather-terrain',
  title: '天气与场地全量规则检查',
  description: '覆盖晴/雨/沙/雪/终结之地/始源之海/德尔塔气流及电气/青草/精神/薄雾四大场地的伤害、速度、异常、先制、接地与覆盖机制',
  buildCases: () => {
    const cases: AuditCaseDef[] = [
      // ── WEATHERS ──
      {
        id: 'weather-sun-fire-water',
        name: '晴天: 火系 1.5x 增强、水系 0.5x 削弱、日光束免蓄力',
        tags: ['weather', 'sun'],
        run: () => {
          const baseFire = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'sun-fire-base'
          );
          const sunFire = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialWeather: 'sunnyday', battleSeed: seed }
            ), 1, 7, 'sun-fire-boost'
          );
          assertRatio(sunFire.median, baseFire.median, 1.5, 'Sun boosts Fire 1.5x');

          const baseWater = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['surf'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'sun-water-base'
          );
          const sunWater = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['surf'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialWeather: 'sunnyday', battleSeed: seed }
            ), 1, 7, 'sun-water-nerf'
          );
          assertRatio(sunWater.median, baseWater.median, 0.5, 'Sun halves Water 0.5x');

          // Solar Beam fires immediately on Turn 1 in Sun
          const sbSession = createAuditSession(
            [makeTestMon({ speciesId: 'venusaur', forceAbility: 'Run Away', moves: ['solarbeam'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { initialWeather: 'sunnyday', battleSeed: 'sun-solarbeam' }
          );
          const s0 = sbSession.getSnapshot();
          const s1 = sbSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((s1.enemyActive?.hp ?? 0) < (s0.enemyActive?.hp ?? 0), 'Solar Beam must hit immediately on Turn 1 in Sun');
        },
      },
      {
        id: 'weather-rain-water-fire-thunder',
        name: '雨天: 水系 1.5x 增强、火系 0.5x 削弱、打雷必中',
        tags: ['weather', 'rain'],
        run: () => {
          const baseWater = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['surf'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'rain-water-base'
          );
          const rainWater = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['surf'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialWeather: 'raindance', battleSeed: seed }
            ), 1, 7, 'rain-water-boost'
          );
          assertRatio(rainWater.median, baseWater.median, 1.5, 'Rain boosts Water 1.5x');

          const baseFire = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'rain-fire-base'
          );
          const rainFire = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialWeather: 'raindance', battleSeed: seed }
            ), 1, 7, 'rain-fire-nerf'
          );
          assertRatio(rainFire.median, baseFire.median, 0.5, 'Rain halves Fire 0.5x');

          // Thunder never misses across 8 turns in Rain
          const thSession = createAuditSession(
            [makeTestMon({ speciesId: 'jolteon', forceAbility: 'Run Away', moves: ['thunder'] })],
            [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['recover'], level: 90 })],
            { initialWeather: 'raindance', battleSeed: 'rain-thunder-acc' }
          );
          for (let t = 0; t < 6; t++) {
            const snap = thSession.submitAction({ type: 'move', moveSlot: 1 });
            assert.ok(!snap.lastTurnMoves?.some((m) => m.attackerSide === 'player' && m.missed),
              `Thunder must never miss in Rain (turn ${t + 1})`);
          }
        },
      },
      {
        id: 'weather-sandstorm-chip-and-rock-spd',
        name: '沙暴: 非岩/地/钢扣血 1/16 & 岩石系特防 1.5x',
        tags: ['weather', 'sandstorm'],
        run: () => {
          // Sandstorm chips Snorlax (Normal) but NOT Regirock (Rock)
          const chipSession = createAuditSession(
            [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['splash'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { initialWeather: 'sandstorm', battleSeed: 'sand-chip' }
          );
          const s0 = chipSession.getSnapshot();
          const s1 = chipSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(s1.playerActive?.hp, s0.playerActive?.hp, 'Rock-type Regirock must be immune to Sandstorm chip');
          assert.ok((s1.enemyActive?.hp ?? 0) < (s0.enemyActive?.hp ?? 0), 'Normal-type Snorlax must take Sandstorm chip');

          // Sandstorm boosts Rock SpD 1.5x -> special damage drops to ~0.67x
          const baseSp = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] })],
              [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'sand-spd-base'
          );
          const sandSp = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['psychic'] })],
              [makeTestMon({ speciesId: 'regirock', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialWeather: 'sandstorm', battleSeed: seed }
            ), 1, 7, 'sand-spd-boost'
          );
          assertRatio(sandSp.median, baseSp.median, 1 / 1.5, 'Sandstorm boosts Rock SpD 1.5x (0.67x dmg)');
        },
      },
      {
        id: 'weather-snow-ice-def-blizzard',
        name: '下雪: 冰系防御 1.5x & 暴风雪必中',
        tags: ['weather', 'snow'],
        run: () => {
          const basePhys = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'glaceon', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'snow-def-base'
          );
          const snowPhys = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['bodyslam'] })],
              [makeTestMon({ speciesId: 'glaceon', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialWeather: 'snow', battleSeed: seed }
            ), 1, 7, 'snow-def-boost'
          );
          assertRatio(snowPhys.median, basePhys.median, 1 / 1.5, 'Snow boosts Ice Def 1.5x (0.67x physical dmg)');

          const blizSession = createAuditSession(
            [makeTestMon({ speciesId: 'glaceon', forceAbility: 'Run Away', moves: ['blizzard'] })],
            [makeTestMon({ speciesId: 'blissey', forceAbility: 'Run Away', moves: ['recover'], level: 90 })],
            { initialWeather: 'snow', battleSeed: 'snow-blizzard-acc' }
          );
          for (let t = 0; t < 6; t++) {
            const snap = blizSession.submitAction({ type: 'move', moveSlot: 1 });
            assert.ok(!snap.lastTurnMoves?.some((m) => m.attackerSide === 'player' && m.missed),
              `Blizzard must never miss in Snow (turn ${t + 1})`);
          }
        },
      },
      {
        id: 'weather-primal-evaporation-and-deltastream',
        name: '原始天气: 终结之地蒸发水系、始源之海熄灭火系、德尔塔气流消除飞行弱点',
        tags: ['weather', 'primal'],
        run: () => {
          // Desolate Land (Primal Groudon via Red Orb) evaporates Water
          const dlSession = createAuditSession(
            [makeTestMon({ speciesId: 'vaporeon', forceAbility: 'Run Away', moves: ['surf'] })],
            [makeTestMon({ speciesId: 'groudon', item: 'Red Orb', moves: ['splash'], level: 70 })],
            { battleSeed: 'primal-sun', enabledGimmicks: ['mega'], enemyGimmicksEnabled: true, isKeyBattle: true }
          );
          const dl0 = dlSession.getSnapshot();
          assert.equal(dl0.weather.toLowerCase(), 'desolateland', 'Groudon holding Red Orb must trigger Desolate Land');
          const dl1 = dlSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(dl1.enemyActive?.hp, dl0.enemyActive?.hp, 'Desolate Land must evaporate Water moves');

          // Primordial Sea (Primal Kyogre via Blue Orb) fizzles Fire
          const psSession = createAuditSession(
            [makeTestMon({ speciesId: 'arcanine', forceAbility: 'Run Away', moves: ['flamethrower'] })],
            [makeTestMon({ speciesId: 'kyogre', item: 'Blue Orb', moves: ['splash'], level: 70 })],
            { battleSeed: 'primal-rain', enabledGimmicks: ['mega'], enemyGimmicksEnabled: true, isKeyBattle: true }
          );
          const ps0 = psSession.getSnapshot();
          assert.equal(ps0.weather.toLowerCase(), 'primordialsea', 'Kyogre holding Blue Orb must trigger Primordial Sea');
          const ps1 = psSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(ps1.enemyActive?.hp, ps0.enemyActive?.hp, 'Primordial Sea must extinguish Fire moves');

          // Delta Stream removes Flying weakness (Ice Beam vs Rayquaza-Mega: 2x instead of 4x!)
          const normalRay = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['icebeam'] })],
              [makeTestMon({ speciesId: 'rayquaza', forceAbility: 'Run Away', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'ray-normal-ice'
          );
          const deltaRay = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['icebeam'] })],
              [makeTestMon({ speciesId: 'rayquaza', forceAbility: 'Delta Stream', moves: ['splash'], level: 80 })],
              { battleSeed: seed }
            ), 1, 7, 'ray-delta-ice'
          );
          assertRatio(deltaRay.median, normalRay.median, 0.5, 'Delta Stream removes Flying weakness (4x -> 2x)');
        },
      },
      {
        id: 'weather-ball-and-speed-abilities-and-cloud-nine',
        name: '气象球四天气变属性 + 速度翻倍特性 (叶绿素/悠游自如/拨沙/拨雪) + 无关天气抑制',
        tags: ['weather', 'speed', 'weatherball'],
        run: () => {
          // Weather Ball changes to Fire in Sun -> hits Tangela 2x (and UI reports 2x!)
          const wbSession = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['weatherball'] })],
            [makeTestMon({ speciesId: 'tangela', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { initialWeather: 'sunnyday', battleSeed: 'wb-sun' }
          );
          const wb0 = wbSession.getSnapshot();
          assert.equal(wb0.availableMoves[0].effectiveness, 2, 'Weather Ball in Sun must show 2x vs Grass');

          // Weather Speed doublers: slow mon outspeeds faster opponent under matching weather
          const speedPairs: Array<{ weather: string; species: string; ability: string }> = [
            { weather: 'sunnyday', species: 'venusaur', ability: 'Chlorophyll' }, // 80 Spe -> 160 in Sun > 110 Gengar
            { weather: 'raindance', species: 'kingdra', ability: 'Swift Swim' },  // 85 Spe -> 170 in Rain > 110
            { weather: 'sandstorm', species: 'excadrill', ability: 'Sand Rush' }, // 88 Spe -> 176 in Sand > 110
            { weather: 'snow', species: 'beartic', ability: 'Slush Rush' },       // 50 Spe -> 100? Use Cetitan (73 -> 146)
          ];
          speedPairs[3].species = 'cetitan';
          for (const pair of speedPairs) {
            const s = createAuditSession(
              [makeTestMon({ speciesId: pair.species, ability: pair.ability, moves: ['tackle'] })],
              [makeTestMon({ speciesId: 'espeon', forceAbility: 'Run Away', moves: ['tackle'] })], // 110 Spe
              { initialWeather: pair.weather, battleSeed: `speed-${pair.ability}` }
            );
            const after = s.submitAction({ type: 'move', moveSlot: 1 });
            assert.equal(
              after.lastTurnMoves?.[0]?.attackerSide,
              'player',
              `${pair.ability} under ${pair.weather} must outspeed 110-Spe Espeon`
            );
          }

          // Cloud Nine suppresses Sun boost on Fire
          const sunWithCloudNine = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'golduck', ability: 'Cloud Nine', moves: ['splash'], level: 70 })],
              { initialWeather: 'sunnyday', battleSeed: seed }
            ), 1, 7, 'cloud9-sun'
          );
          const clearWithCloudNine = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['flamethrower'] })],
              [makeTestMon({ speciesId: 'golduck', ability: 'Cloud Nine', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'cloud9-clear'
          );
          assertRatio(sunWithCloudNine.median, clearWithCloudNine.median, 1.0, 'Cloud Nine suppresses Sun Fire boost');
        },
      },
      {
        id: 'weather-domain-override',
        name: '场地固有天气被首发特性覆盖 (如固有晴天 -> 降雨覆盖为雨天)',
        tags: ['weather', 'override'],
        run: () => {
          const s = createAuditSession(
            [makeTestMon({ speciesId: 'pelipper', ability: 'Drizzle', moves: ['splash'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { initialWeather: 'sunnyday', battleSeed: 'weather-override' }
          );
          const snap = s.getSnapshot();
          assert.equal(snap.weather.toLowerCase(), 'raindance', 'Lead Drizzle must override initialWeather sunnyday');
        },
      },

      // ── TERRAINS ──
      {
        id: 'terrain-electric-boost-sleep-risingvoltage-surgesurfer',
        name: '电气场地: 接地电系 1.3x、免疫睡眠、电力上升翻倍、冲浪之尾双速',
        tags: ['terrain', 'electric'],
        run: () => {
          const baseElec = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['thunderbolt'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'et-base'
          );
          const etElec = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['thunderbolt'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialTerrain: 'electricterrain', battleSeed: seed }
            ), 1, 7, 'et-boost'
          );
          assertRatio(etElec.median, baseElec.median, 1.3, 'Electric Terrain boosts grounded Electric 1.3x');

          // Rising Voltage doubles base power (70 -> 140) + 1.3x terrain when target is grounded
          const rvBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['risingvoltage'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'rv-base'
          );
          const rvEt = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['risingvoltage'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialTerrain: 'electricterrain', battleSeed: seed }
            ), 1, 7, 'rv-et'
          );
          assertRatio(rvEt.median, rvBase.median, 2.6, 'Rising Voltage in Electric Terrain (2x BP * 1.3x terrain)', 0.2);

          // Blocks Spore on grounded target
          const sleepSession = createAuditSession(
            [makeTestMon({ speciesId: 'breloom', forceAbility: 'Run Away', moves: ['spore'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { initialTerrain: 'electricterrain', battleSeed: 'et-no-sleep' }
          );
          const s1 = sleepSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(s1.enemyActive?.status, '', 'Electric Terrain must block Sleep on grounded target');

          // Surge Surfer doubles speed (Raichu-Alola 110 -> 220 > Regieleki 200)
          const ssSession = createAuditSession(
            [makeTestMon({ speciesId: 'raichualola', ability: 'Surge Surfer', moves: ['tackle'] })],
            [makeTestMon({ speciesId: 'regieleki', forceAbility: 'Run Away', moves: ['tackle'] })],
            { initialTerrain: 'electricterrain', battleSeed: 'et-surgesurfer' }
          );
          const ss1 = ssSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(ss1.lastTurnMoves?.[0]?.attackerSide, 'player', 'Surge Surfer in Electric Terrain must outspeed Regieleki');
        },
      },
      {
        id: 'terrain-grassy-boost-eq-halve-heal-glide',
        name: '青草场地: 接地草系 1.3x、地震/重踏伤害减半、回合回血 1/16、青草滑梯先制 +1',
        tags: ['terrain', 'grassy'],
        run: () => {
          const baseGrass = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['energyball'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'gt-grass-base'
          );
          const gtGrass = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['energyball'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialTerrain: 'grassyterrain', battleSeed: seed }
            ), 1, 7, 'gt-grass-boost'
          );
          const grassTargetMaxHp = gtGrass.firstSnapshot.enemyActive?.maxHp ?? 0;
          const grassEotHeal = Math.floor(grassTargetMaxHp / 16);
          assertRatio(gtGrass.median + grassEotHeal, baseGrass.median, 1.3, 'Grassy Terrain boosts grounded Grass 1.3x');

          // Earthquake halved in Grassy Terrain!
          const baseEq = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['earthquake'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'gt-eq-base'
          );
          const gtEq = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['earthquake'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialTerrain: 'grassyterrain', battleSeed: seed }
            ), 1, 7, 'gt-eq-halve'
          );
          // Account for 1/16 end-of-turn Grassy Terrain heal on Snorlax when comparing net HP delta -> check via damage ratio with safety margin or ungrounded target? Wait Snorlax heals 1/16 at EOT!
          // Let's compare against a target at full HP using Toxic/Heal Block or compute exact damage without EOT heal:
          // Even cleaner: compute exact EOT heal (Math.floor(maxHp / 16)) and add it back!
          const snorlaxMaxHp = gtEq.firstSnapshot.enemyActive?.maxHp ?? 0;
          const eotHeal = Math.floor(snorlaxMaxHp / 16);
          assertRatio(gtEq.median + eotHeal, baseEq.median, 0.5, 'Grassy Terrain halves Earthquake damage (0.5x)');

          // End-of-turn 1/16 heal on grounded damaged mon (not on Flying mon)
          const healSession = createAuditSession(
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', currentHpRatio: 0.5, moves: ['splash'] })],
            [makeTestMon({ speciesId: 'tornadus', forceAbility: 'Run Away', currentHpRatio: 0.5, moves: ['splash'] })],
            { initialTerrain: 'grassyterrain', battleSeed: 'gt-heal' }
          );
          const h0 = healSession.getSnapshot();
          const h1 = healSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((h1.playerActive?.hp ?? 0) > (h0.playerActive?.hp ?? 0), 'Grassy Terrain must heal grounded Snorlax');
          assert.equal(h1.enemyActive?.hp, h0.enemyActive?.hp, 'Grassy Terrain must NOT heal airborne Tornadus');

          // Grassy Glide gets +1 priority in Grassy Terrain (slow Rillaboom outspeeds fast Regieleki!)
          const glideSession = createAuditSession(
            [makeTestMon({ speciesId: 'rillaboom', forceAbility: 'Run Away', moves: ['grassyglide'] })],
            [makeTestMon({ speciesId: 'regieleki', forceAbility: 'Run Away', moves: ['tackle'] })],
            { initialTerrain: 'grassyterrain', battleSeed: 'gt-glide' }
          );
          assert.equal(glideSession.getSnapshot().availableMoves[0].priority, 1, 'Grassy Glide UI priority must be +1 in Grassy Terrain');
          const g1 = glideSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(g1.lastTurnMoves?.[0]?.attackerSide, 'player', 'Grassy Glide must move before Regieleki in Grassy Terrain');
        },
      },
      {
        id: 'terrain-psychic-boost-priority-block-airborne',
        name: '精神场地: 接地超能 1.3x、封锁对接地目标先制招式、不封锁对飞行目标先制、广域战力增强',
        tags: ['terrain', 'psychic'],
        run: () => {
          // Priority blocked vs grounded Snorlax
          const blockSession = createAuditSession(
            [makeTestMon({ speciesId: 'lucario', forceAbility: 'Run Away', moves: ['extremespeed'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { initialTerrain: 'psychicterrain', battleSeed: 'pt-block' }
          );
          const b0 = blockSession.getSnapshot();
          const b1 = blockSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(b1.enemyActive?.hp, b0.enemyActive?.hp, 'Psychic Terrain must block Extreme Speed against grounded Snorlax');

          // Priority ALLOWED vs airborne Tornadus (Flying)
          const airSession = createAuditSession(
            [makeTestMon({ speciesId: 'lucario', forceAbility: 'Run Away', moves: ['extremespeed'] })],
            [makeTestMon({ speciesId: 'tornadus', forceAbility: 'Run Away', moves: ['splash'] })],
            { initialTerrain: 'psychicterrain', battleSeed: 'pt-airborne' }
          );
          const a0 = airSession.getSnapshot();
          const a1 = airSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((a1.enemyActive?.hp ?? 0) < (a0.enemyActive?.hp ?? 0), 'Psychic Terrain must NOT block priority against airborne Tornadus');

          // Expanding Force gets 1.5x BP + 1.3x terrain (~1.95x)
          const efBase = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['expandingforce'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'ef-base'
          );
          const efPt = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['expandingforce'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialTerrain: 'psychicterrain', battleSeed: seed }
            ), 1, 7, 'ef-pt'
          );
          assertRatio(efPt.median, efBase.median, 1.95, 'Expanding Force in Psychic Terrain (1.5x BP * 1.3x terrain)', 0.2);
        },
      },
      {
        id: 'terrain-misty-dragon-halve-status-block',
        name: '薄雾场地: 对接地目标龙系伤害减半 & 接地目标免疫异常状态',
        tags: ['terrain', 'misty'],
        run: () => {
          const baseDrag = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['dragonpulse'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { battleSeed: seed }
            ), 1, 7, 'mt-drag-base'
          );
          const mtDrag = measureMedianDamage((seed) =>
            createAuditSession(
              [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['dragonpulse'] })],
              [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
              { initialTerrain: 'mistyterrain', battleSeed: seed }
            ), 1, 7, 'mt-drag-halve'
          );
          assertRatio(mtDrag.median, baseDrag.median, 0.5, 'Misty Terrain halves Dragon damage vs grounded target');

          // Blocks Thunder Wave & Toxic on grounded target
          const stSession = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['thunderwave', 'toxic'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'] })],
            { initialTerrain: 'mistyterrain', battleSeed: 'mt-status' }
          );
          const s1 = stSession.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(s1.enemyActive?.status, '', 'Misty Terrain must block Paralysis on grounded target');
          const s2 = stSession.submitAction({ type: 'move', moveSlot: 2 });
          assert.equal(s2.enemyActive?.status, '', 'Misty Terrain must block Toxic on grounded target');
        },
      },
      {
        id: 'terrain-pulse-and-steel-roller',
        name: '大地波动随场地变属性 & 铁滚轮破场地(无场地失败)',
        tags: ['terrain', 'steelroller'],
        run: () => {
          // Steel Roller succeeds and removes Electric Terrain
          const srHit = createAuditSession(
            [makeTestMon({ speciesId: 'registeel', forceAbility: 'Run Away', moves: ['steelroller'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { initialTerrain: 'electricterrain', battleSeed: 'sr-hit' }
          );
          const h0 = srHit.getSnapshot();
          const h1 = srHit.submitAction({ type: 'move', moveSlot: 1 });
          assert.ok((h1.enemyActive?.hp ?? 0) < (h0.enemyActive?.hp ?? 0), 'Steel Roller must hit when terrain exists');
          assert.equal(h1.terrain, '', 'Steel Roller must destroy active terrain');

          // Steel Roller fails when no terrain exists
          const srFail = createAuditSession(
            [makeTestMon({ speciesId: 'registeel', forceAbility: 'Run Away', moves: ['steelroller'] })],
            [makeTestMon({ speciesId: 'snorlax', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { battleSeed: 'sr-fail' }
          );
          const f0 = srFail.getSnapshot();
          const f1 = srFail.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(f1.enemyActive?.hp, f0.enemyActive?.hp, 'Steel Roller must fail with 0 damage when no terrain exists');

          // Terrain Pulse becomes Electric in Electric Terrain -> 2x vs Vaporeon
          const tpSession = createAuditSession(
            [makeTestMon({ speciesId: 'mew', forceAbility: 'Run Away', moves: ['terrainpulse'] })],
            [makeTestMon({ speciesId: 'vaporeon', forceAbility: 'Run Away', moves: ['splash'], level: 70 })],
            { initialTerrain: 'electricterrain', battleSeed: 'tp-elec' }
          );
          assert.equal(tpSession.getSnapshot().availableMoves[0].effectiveness, 2, 'Terrain Pulse in Electric Terrain must show 2x vs Water');
          assertSnapshotInvariants(tpSession.submitAction({ type: 'move', moveSlot: 1 }), 'tp-elec');
        },
      },
    ];

    return cases;
  },
};
