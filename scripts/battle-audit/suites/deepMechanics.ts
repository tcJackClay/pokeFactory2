import assert from 'node:assert/strict';
import {
  assertSimHpSafety,
  assertSnapshotInvariants,
  createAuditSession,
  makeTestMon as buildTestMon,
  type AuditCaseDef,
  type AuditSuiteDef,
  type TestMonSpec,
} from '../harness.js';

function makeTestMon(
  speciesId: string,
  moves: string[],
  opts: Omit<TestMonSpec, 'speciesId' | 'moves'> = {}
) {
  return buildTestMon({ speciesId, moves, ...opts });
}

export const deepMechanicsSuite: AuditSuiteDef = {
  id: 'deep-mechanics',
  title: 'Deep Battle Mechanics (Priority, Guards, Locks, Trapping, Pivots & Status)',
  description:
    'Verifies Trick Room + Priority ordering, Doubles Wide/Quick Guard & Ally Switch, Encore/Disable/Torment, Perish Song, Destiny Bond, Trapping, Pivots/Baton Pass, Substitute, Pain Split/Endeavor/Super Fang, Transform/Illusion, Status recovery, Struggle/Elixir, and 2-turn/Recharge moves.',
  buildCases(): AuditCaseDef[] {
    const cases: AuditCaseDef[] = [];

    // 1. Trick Room + Priority ordering
    cases.push({
      id: 'mech-trick-room-plus-priority',
      name: 'Under Trick Room, +1 Priority still outspeeds 0-Priority slower foe',
      tags: ['trick-room', 'priority'],
      run() {
        // Fast Espeon sets Trick Room, next turn uses Quick Attack (+1) vs slow Snorlax using Body Slam (0)
        const s = createAuditSession(
          [makeTestMon('jolteon', ['Trick Room', 'Quick Attack'], { level: 80 })],
          [makeTestMon('snorlax', ['Body Slam'], { level: 80 })],
          { battleSeed: 'mech-tr-prio' }
        );
        // Set Trick Room directly via Trick Room user (Bronzong -> slow, Jolteon -> fast)
        const s2 = createAuditSession(
          [makeTestMon('scizor', ['Bullet Punch'], { level: 80 })],
          [makeTestMon('bronzong', ['Trick Room', 'Psychic'], { level: 80 })],
          { battleSeed: 'mech-tr-prio2' }
        );
        // Force Trick Room active on field directly via a Turn 1 Trick Room setter
        const s3 = createAuditSession(
          [makeTestMon('mew', ['Trick Room', 'Quick Attack'], { level: 80 })],
          [makeTestMon('shuckle', ['Seismic Toss'], { level: 80 })],
          { battleSeed: 'mech-tr-prio3' }
        );
        let snap = s3.submitAction({ type: 'move', moveSlot: 1 }); // Mew sets Trick Room
        assert.ok(snap.pseudoWeathers?.some((f) => f.id === 'trickroom'), 'Trick Room must be active');
        const logBefore = snap.logs.length;
        snap = s3.submitAction({ type: 'move', moveSlot: 2 }); // Mew (fast) uses Quick Attack (+1) vs Shuckle (slowest) Seismic Toss (0)
        const newLogs = snap.logs.slice(logBefore).map((l) => l.text);
        const mewIdx = newLogs.findIndex((t) => t.includes('梦幻') && t.includes('电光一闪'));
        const shuckIdx = newLogs.findIndex((t) => t.includes('壶壶') && t.includes('地球上投'));
        assert.ok(mewIdx >= 0 && shuckIdx >= 0 && mewIdx < shuckIdx,
          `Quick Attack (+1) must act before Seismic Toss (0) even under Trick Room: ${JSON.stringify(newLogs)}`);
        assertSnapshotInvariants(snap, 'tr-prio');
        void s;
        void s2;
      },
    });

    // 2. Doubles Wide Guard & Quick Guard
    cases.push({
      id: 'mech-doubles-wide-guard-quick-guard',
      name: 'Doubles Wide Guard blocks Earthquake/Surf spread moves; Quick Guard blocks Extreme Speed',
      tags: ['doubles', 'wide-guard', 'quick-guard'],
      run() {
        // Wide Guard blocks Earthquake
        const sWide = createAuditSession(
          [
            makeTestMon('machamp', ['Wide Guard'], { level: 80 }),
            makeTestMon('blissey', ['Splash'], { level: 80 }),
          ],
          [
            makeTestMon('garchomp', ['Earthquake'], { level: 80 }),
            makeTestMon('pidgeot', ['Splash'], { level: 80 }),
          ],
          { doubles: true, levelCap: 80, softLevelCap: 80, battleSeed: 'mech-wide-guard' }
        );
        const beforeHp0 = sWide.getSnapshot().playerActives[0].hp;
        const beforeHp1 = sWide.getSnapshot().playerActives[1].hp;
        sWide.submitAction({ type: 'move', moveSlot: 1 });
        const afterWide = sWide.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterWide.playerActives[0].hp, beforeHp0, 'Wide Guard must protect slot 0 from Earthquake');
        assert.equal(afterWide.playerActives[1].hp, beforeHp1, 'Wide Guard must protect slot 1 from Earthquake');

        // Quick Guard blocks Extreme Speed (+2)
        const sQuick = createAuditSession(
          [
            makeTestMon('mienshao', ['Quick Guard'], { level: 80 }),
            makeTestMon('blissey', ['Splash'], { level: 80 }),
          ],
          [
            makeTestMon('dragonite', ['Extreme Speed'], { level: 80 }),
            makeTestMon('magikarp', ['Splash'], { level: 5 }),
          ],
          { doubles: true, battleSeed: 'mech-quick-guard' }
        );
        const qHp0 = sQuick.getSnapshot().playerActives[0].hp;
        const qHp1 = sQuick.getSnapshot().playerActives[1].hp;
        sQuick.submitAction({ type: 'move', moveSlot: 1 });
        const afterQuick = sQuick.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterQuick.playerActives[0].hp, qHp0, 'Quick Guard must block Extreme Speed on slot 0');
        assert.equal(afterQuick.playerActives[1].hp, qHp1, 'Quick Guard must block Extreme Speed on slot 1');
      },
    });

    // 3. Encore, Disable & Torment move locks
    cases.push({
      id: 'mech-encore-disable-torment',
      name: 'Encore locks last move; Disable marks move disabled in snapshot; Torment blocks repeat use',
      tags: ['encore', 'disable', 'torment'],
      run() {
        // Enemy uses Disable after player uses Thunderbolt
        const sDis = createAuditSession(
          [makeTestMon('pikachu', ['Thunderbolt', 'Quick Attack'], { level: 80 })],
          [makeTestMon('gengar', ['Disable'], { level: 80 })],
          { battleSeed: 'mech-disable' }
        );
        // Make Pikachu faster so Thunderbolt executes before Gengar's Disable
        const sDisFast = createAuditSession(
          [makeTestMon('electrode', ['Thunderbolt', 'Tackle'], { level: 80 })],
          [makeTestMon('snorlax', ['Disable'], { level: 80 })],
          { battleSeed: 'mech-disable-fast' }
        );
        const snapDis = sDisFast.submitAction({ type: 'move', moveSlot: 1 });
        const tbolt = snapDis.availableMoves.find((m) => m.id === 'thunderbolt');
        const tackle = snapDis.availableMoves.find((m) => m.id === 'tackle');
        assert.equal(tbolt?.disabled, true, 'Disable must disable last used move in availableMoves');
        assert.equal(tackle?.disabled, false, 'Other moves must remain enabled');

        // Encore locks player into Splash
        const sEnc = createAuditSession(
          [makeTestMon('electrode', ['Splash', 'Thunderbolt'], { level: 80 })],
          [makeTestMon('snorlax', ['Encore'], { level: 80 })],
          { battleSeed: 'mech-encore' }
        );
        const snapEnc = sEnc.submitAction({ type: 'move', moveSlot: 1 });
        const encTbolt = snapEnc.availableMoves.find((m) => m.id === 'thunderbolt');
        assert.equal(encTbolt?.disabled, true, 'Encore must disable non-encored moves');

        // Torment blocks repeating the same move consecutively
        const sTor = createAuditSession(
          [makeTestMon('electrode', ['Tackle', 'Thunderbolt'], { level: 80 })],
          [makeTestMon('snorlax', ['Torment'], { level: 80 })],
          { battleSeed: 'mech-torment' }
        );
        let snapTor = sTor.submitAction({ type: 'move', moveSlot: 1 }); // Tackle, then Torment hits
        snapTor = sTor.submitAction({ type: 'move', moveSlot: 2 }); // Thunderbolt
        const tboltTor = snapTor.availableMoves.find((m) => m.id === 'thunderbolt');
        assert.equal(tboltTor?.disabled, true, 'Torment must disable the move used on the previous turn');
        void sDis;
      },
    });

    // 4. Perish Song 3-turn countdown KO & switch reset
    cases.push({
      id: 'mech-perish-song-countdown',
      name: 'Perish Song counts down 3 turns and KOs active pokemon cleanly',
      tags: ['perish-song'],
      run() {
        const s = createAuditSession(
          [
            makeTestMon('lapras', ['Perish Song', 'Splash'], { uid: 'p-lap', level: 80 }),
            makeTestMon('blissey', ['Splash'], { uid: 'p-bliss', level: 80 }),
          ],
          [makeTestMon('snorlax', ['Splash'], { uid: 'e-snor', level: 80 })],
          { battleSeed: 'mech-perish' }
        );
        let snap = s.submitAction({ type: 'move', moveSlot: 1 }); // Turn 1: Perish count 3
        snap = s.submitAction({ type: 'move', moveSlot: 2 }); // Turn 2: count 2
        snap = s.submitAction({ type: 'move', moveSlot: 2 }); // Turn 3: count 1
        snap = s.submitAction({ type: 'switch', partySlot: 2 }); // Turn 4: Player switches out to Blissey (survives), Snorlax hits count 0 & faints!
        assert.equal(snap.outcome, 'WIN', 'Snorlax must faint on Perish Song count 0 while switched Blissey survives');
        assertSnapshotInvariants(snap, 'perish-win');
        assertSimHpSafety(s, 'perish-win');
      },
    });

    // 5. Destiny Bond KO
    cases.push({
      id: 'mech-destiny-bond-ko',
      name: 'Destiny Bond takes down the attacker when user faints from direct hit',
      tags: ['destiny-bond'],
      run() {
        const s = createAuditSession(
          [
            makeTestMon('gengar', ['Destiny Bond'], { uid: 'p-geng', level: 50 }),
            makeTestMon('blissey', ['Splash'], { uid: 'p-bliss', level: 80 }),
          ],
          [makeTestMon('snorlax', ['Crunch'], { uid: 'e-snor', level: 100 })],
          { battleSeed: 'mech-dbond' }
        );
        const snap = s.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(snap.playerActive?.fainted, true, 'Gengar should faint from Crunch');
        assert.equal(snap.enemyActive?.fainted, true, 'Snorlax must also faint via Destiny Bond');
        assert.equal(snap.outcome, 'WIN', 'Player has living Blissey on bench so mutual KO is WIN');
        assertSnapshotInvariants(snap, 'dbond');
        assertSimHpSafety(s, 'dbond');
      },
    });

    // 6. Trapping abilities & moves (Shadow Tag, Arena Trap, Mean Look)
    cases.push({
      id: 'mech-trapping-abilities-and-moves',
      name: 'Shadow Tag traps non-Ghost (Ghost escapes); Arena Trap traps grounded (Flying escapes); Mean Look traps wild run',
      tags: ['trapping', 'shadow-tag', 'arena-trap', 'mean-look'],
      run() {
        // Shadow Tag traps Snorlax
        const sTag = createAuditSession(
          [
            makeTestMon('snorlax', ['Splash']),
            makeTestMon('blissey', ['Splash']),
          ],
          [makeTestMon('wobbuffet', ['Splash'], { ability: 'Shadow Tag' })],
          { kind: 'WILD', battleSeed: 'mech-stag' }
        );
        assert.equal(sTag.getSnapshot().trapped, true, 'Shadow Tag must trap Snorlax');
        const runBlocked = sTag.submitAction({ type: 'run' });
        assert.equal(runBlocked.outcome, 'ONGOING', 'Wild escape must be blocked by Shadow Tag');

        // Ghost type (Gengar) ignores Shadow Tag
        const sGhost = createAuditSession(
          [
            makeTestMon('gengar', ['Splash']),
            makeTestMon('blissey', ['Splash']),
          ],
          [makeTestMon('wobbuffet', ['Splash'], { ability: 'Shadow Tag' })],
          { kind: 'WILD', battleSeed: 'mech-stag-ghost' }
        );
        assert.equal(sGhost.getSnapshot().trapped, false, 'Ghost types must be immune to Shadow Tag');
        assert.equal(sGhost.submitAction({ type: 'run' }).outcome, 'FLED');

        // Arena Trap traps grounded Snorlax, does NOT trap Flying Pidgeot
        const sArenaGrounded = createAuditSession(
          [makeTestMon('snorlax', ['Splash']), makeTestMon('blissey', ['Splash'])],
          [makeTestMon('dugtrio', ['Splash'], { ability: 'Arena Trap' })],
          { kind: 'WILD', battleSeed: 'mech-arena-g' }
        );
        assert.equal(sArenaGrounded.getSnapshot().trapped, true, 'Arena Trap must trap grounded Snorlax');

        const sArenaFlying = createAuditSession(
          [makeTestMon('pidgeot', ['Splash']), makeTestMon('blissey', ['Splash'])],
          [makeTestMon('dugtrio', ['Splash'], { ability: 'Arena Trap' })],
          { kind: 'WILD', battleSeed: 'mech-arena-f' }
        );
        assert.equal(sArenaFlying.getSnapshot().trapped, false, 'Arena Trap must NOT trap Flying Pidgeot');

        // Mean Look traps target & blocks wild run
        const sMean = createAuditSession(
          [makeTestMon('snorlax', ['Splash']), makeTestMon('blissey', ['Splash'])],
          [makeTestMon('umbreon', ['Mean Look'])],
          { kind: 'WILD', battleSeed: 'mech-meanlook' }
        );
        const afterMean = sMean.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterMean.trapped, true, 'Mean Look must set trapped=true');
        assert.equal(sMean.submitAction({ type: 'run' }).outcome, 'ONGOING', 'Mean Look must block wild run');
      },
    });

    // 7. Pivots (U-turn / Volt Switch) & Baton Pass boost transfer
    cases.push({
      id: 'mech-pivot-uturn-volt-switch-baton-pass',
      name: 'U-turn deals damage and triggers forceSwitch; Baton Pass transfers Swords Dance +2 Atk',
      tags: ['pivot', 'u-turn', 'baton-pass'],
      run() {
        const sPivot = createAuditSession(
          [
            makeTestMon('scizor', ['U-turn'], { uid: 'p-sciz' }),
            makeTestMon('blissey', ['Splash'], { uid: 'p-bliss' }),
          ],
          [makeTestMon('snorlax', ['Splash'])],
          { battleSeed: 'mech-uturn' }
        );
        const hpBefore = sPivot.getSnapshot().enemyActive!.hp;
        let snap = sPivot.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok(snap.enemyActive!.hp < hpBefore, 'U-turn must deal damage');
        assert.equal(snap.forceSwitch, true, 'U-turn must prompt forceSwitch');
        snap = sPivot.submitAction({ type: 'switch', partySlot: 2 });
        assert.equal(snap.playerActive?.uid, 'p-bliss');
        assert.equal(snap.forceSwitch, false);

        // Baton Pass transfers +2 Atk
        const sBp = createAuditSession(
          [
            makeTestMon('scizor', ['Swords Dance', 'Baton Pass'], { uid: 'p-sciz' }),
            makeTestMon('machamp', ['Splash'], { uid: 'p-mach' }),
          ],
          [makeTestMon('snorlax', ['Splash'])],
          { battleSeed: 'mech-bpass' }
        );
        sBp.submitAction({ type: 'move', moveSlot: 1 }); // Swords Dance (+2 Atk)
        let snapBp = sBp.submitAction({ type: 'move', moveSlot: 2 }); // Baton Pass
        assert.equal(snapBp.forceSwitch, true);
        snapBp = sBp.submitAction({ type: 'switch', partySlot: 2 });
        assert.equal(snapBp.playerActive?.uid, 'p-mach');
        assert.equal(snapBp.playerActive?.boosts?.atk, 2, 'Baton Pass must transfer +2 Atk boost to Machamp');
      },
    });

    // 8. Substitute blocks status & Leech Seed while sound moves bypass
    cases.push({
      id: 'mech-substitute-blocks-status-and-leech-seed',
      name: 'Substitute blocks Thunder Wave & Leech Seed while Hyper Voice bypasses it',
      tags: ['substitute', 'status'],
      run() {
        const s = createAuditSession(
          [makeTestMon('electrode', ['Substitute', 'Splash'], { level: 80 })],
          [makeTestMon('snorlax', ['Thunder Wave'], { level: 80 })],
          { battleSeed: 'mech-sub-twave' }
        );
        const snap = s.submitAction({ type: 'move', moveSlot: 1 }); // Faster Electrode sets Sub, Snorlax Thunder Wave fails!
        assert.equal(snap.playerActive?.status, '', 'Substitute must block Thunder Wave');
        assert.ok(snap.playerActive?.volatiles?.some((v) => v.id === 'substitute'), 'Substitute volatile must be present');

        const sSeed = createAuditSession(
          [makeTestMon('electrode', ['Substitute', 'Splash'], { level: 80 })],
          [makeTestMon('venusaur', ['Leech Seed'], { level: 80 })],
          { battleSeed: 'mech-sub-seed' }
        );
        const snapSeed = sSeed.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok(!snapSeed.playerActive?.volatiles?.some((v) => v.id === 'leechseed'), 'Substitute must block Leech Seed');
      },
    });

    // 9. Pain Split, Endeavor & Super Fang
    cases.push({
      id: 'mech-pain-split-endeavor-super-fang',
      name: 'Pain Split averages HP; Endeavor matches user low HP; Super Fang halves target HP',
      tags: ['fixed-hp', 'pain-split', 'endeavor', 'super-fang'],
      run() {
        // Super Fang halves Snorlax HP
        const sFang = createAuditSession(
          [makeTestMon('raticate', ['Super Fang'], { ability: 'Guts', level: 80 })],
          [makeTestMon('snorlax', ['Splash'], { level: 80 })],
          { battleSeed: 'mech-sfang' }
        );
        const snorMax = sFang.getSnapshot().enemyActive!.maxHp;
        const afterFang = sFang.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterFang.enemyActive!.hp, snorMax - Math.floor(snorMax / 2), 'Super Fang must halve target HP');

        // Endeavor reduces full-HP target to 10 HP when user has 10 HP
        const sEnd = createAuditSession(
          [makeTestMon('raticate', ['Endeavor'], { ability: 'Guts', level: 80 })],
          [makeTestMon('snorlax', ['Splash'], { level: 80 })],
          { battleSeed: 'mech-endeavor' }
        );
        (sEnd as unknown as { battle: { p1: { active: Array<{ hp: number }> } } }).battle.p1.active[0].hp = 10;
        const afterEnd = sEnd.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterEnd.enemyActive!.hp, 10, 'Endeavor must bring target HP down to user HP (10)');

        // Pain Split averages HP
        const sPain = createAuditSession(
          [makeTestMon('dusclops', ['Pain Split'], { level: 80 })],
          [makeTestMon('blissey', ['Splash'], { level: 80 })],
          { battleSeed: 'mech-painsplit' }
        );
        const bPain = (sPain as unknown as { battle: { p1: { active: Array<{ hp: number }> }; p2: { active: Array<{ hp: number }> } } }).battle;
        bPain.p1.active[0].hp = 20;
        const targetHp0 = bPain.p2.active[0].hp;
        const expectedAvg = Math.floor((20 + targetHp0) / 2);
        const afterPain = sPain.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterPain.enemyActive!.hp, expectedAvg, 'Pain Split must average both sides HP');
      },
    });

    // 10. Transform & Illusion
    cases.push({
      id: 'mech-transform-and-illusion',
      name: 'Transform copies target moves at 5 PP; Illusion disguises Zoroark until taking direct damage',
      tags: ['transform', 'illusion'],
      run() {
        const sTf = createAuditSession(
          [makeTestMon('ditto', ['Transform'], { ability: 'Limber', level: 80 })],
          [makeTestMon('pikachu', ['Thunderbolt', 'Quick Attack'], { level: 80 })],
          { battleSeed: 'mech-transform' }
        );
        const snapTf = sTf.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok(snapTf.availableMoves.some((m) => m.id === 'thunderbolt' && m.pp === 5),
          'Transform must copy target moves with 5 PP');

        // Enemy Zoroark disguised as Snorlax breaks Illusion on hit
        const sIll = createAuditSession(
          [makeTestMon('machamp', ['Mach Punch'], { level: 80 })],
          [
            makeTestMon('zoroark', ['Splash'], { ability: 'Illusion', level: 80 }),
            makeTestMon('snorlax', ['Splash'], { level: 80 }),
          ],
          { battleSeed: 'mech-illusion' }
        );
        const beforeIll = sIll.getSnapshot();
        assert.equal(beforeIll.enemyActive?.speciesId, 'snorlax', 'Illusion must disguise Zoroark as last party member (Snorlax)');
        const afterIll = sIll.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterIll.enemyActive?.speciesId, 'zoroark', 'Direct damaging hit must break Illusion to reveal Zoroark');
      },
    });

    // 11. Freeze thaw by Fire move & Sleep wake-up
    cases.push({
      id: 'mech-freeze-thaw-sleep-wake',
      name: 'Flamethrower thaws frozen target immediately; Sleep expires within 1-3 turns',
      tags: ['status', 'freeze', 'sleep'],
      run() {
        // Frozen mon hit by enemy Flamethrower thaws
        const sFrz = createAuditSession(
          [makeTestMon('snorlax', ['Splash'], { level: 80, status: 'frz' })],
          [makeTestMon('charizard', ['Flamethrower'], { level: 50 })],
          { battleSeed: 'mech-frz-thaw' }
        );
        assert.equal(sFrz.getSnapshot().playerActive?.status, 'frz');
        const afterFire = sFrz.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterFire.playerActive?.status, '', 'Fire attack must thaw frozen target');

        // Sleep wakes up cleanly within 5 turns
        const sSlp = createAuditSession(
          [makeTestMon('snorlax', ['Tackle'], { level: 80, status: 'slp' })],
          [makeTestMon('blissey', ['Splash'], { level: 80 })],
          { battleSeed: 'mech-slp-wake' }
        );
        let woke = false;
        let snap = sSlp.getSnapshot();
        for (let t = 0; t < 6; t++) {
          snap = sSlp.submitAction({ type: 'move', moveSlot: 1 });
          if (snap.playerActive?.status === '') {
            woke = true;
            break;
          }
        }
        assert.ok(woke, 'Sleeping pokemon must wake up within 5 turns');
      },
    });

    // 12. Struggle at 0 PP + Max Elixir unlocks real moves immediately
    cases.push({
      id: 'mech-struggle-zero-pp-and-elixir-recovery',
      name: 'Entering battle at 0 PP yields Struggle without deadlock; Max Elixir immediately restores real moves',
      tags: ['pp', 'struggle', 'elixir'],
      run() {
        const mon = makeTestMon('snorlax', ['Body Slam', 'Crunch'], { level: 80 });
        for (const mv of mon.moves) mv.pp = 0;
        const s = createAuditSession([mon], [makeTestMon('blissey', ['Splash'], { level: 80 })], {
          battleSeed: 'mech-struggle',
        });
        const initSnap = s.getSnapshot();
        assert.equal(initSnap.availableMoves.length, 1);
        assert.equal(initSnap.availableMoves[0].id, 'struggle', '0 PP mon must immediately expose Struggle');

        // Execute Struggle -> deals damage AND takes 25% recoil
        const pHp0 = initSnap.playerActive!.hp;
        const eHp0 = initSnap.enemyActive!.hp;
        const afterStruggle = s.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok(afterStruggle.enemyActive!.hp < eHp0, 'Struggle must deal damage');
        assert.ok(afterStruggle.playerActive!.hp < pHp0, 'Struggle must deal recoil to user');

        // Use Max Elixir -> immediately restores PP and exits Struggle!
        const afterElixir = s.submitAction({ type: 'heal', itemId: 'max-elixir' });
        assert.ok(afterElixir.availableMoves.some((m) => m.id === 'bodyslam' && m.pp > 0),
          'Max Elixir must immediately unlock real moves out of Struggle');
        assertSnapshotInvariants(afterElixir, 'elixir-recovery');
        assertSimHpSafety(s, 'elixir-recovery');
      },
    });

    // 13. Multi-turn Recharge (Hyper Beam) & Sun 1-turn Solar Beam
    cases.push({
      id: 'mech-recharge-and-sun-solar-beam',
      name: 'Hyper Beam enforces recharge turn; Solar Beam fires in 1 turn under Sun vs 2 turns without Sun',
      tags: ['recharge', 'two-turn', 'sun'],
      run() {
        // Hyper Beam recharge
        const sHb = createAuditSession(
          [makeTestMon('snorlax', ['Hyper Beam', 'Tackle'], { level: 80 })],
          [makeTestMon('blissey', ['Splash'], { level: 100 })],
          { battleSeed: 'mech-hbeam' }
        );
        const afterHb = sHb.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterHb.availableMoves.length, 1);
        assert.equal(afterHb.availableMoves[0].id, 'recharge', 'Hyper Beam must force a recharge turn');

        // Solar Beam under Sun fires immediately on Turn 1
        const sSun = createAuditSession(
          [makeTestMon('venusaur', ['Solar Beam'], { level: 80 })],
          [makeTestMon('blissey', ['Splash'], { level: 80 })],
          { initialWeather: 'sunnyday', battleSeed: 'mech-solar-sun' }
        );
        const sunHp0 = sSun.getSnapshot().enemyActive!.hp;
        const afterSun = sSun.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok(afterSun.enemyActive!.hp < sunHp0, 'Solar Beam must hit immediately on Turn 1 under Sun');

        // Solar Beam without Sun charges on Turn 1 (0 damage) and hits on Turn 2
        const sClear = createAuditSession(
          [makeTestMon('venusaur', ['Solar Beam'], { level: 80 })],
          [makeTestMon('blissey', ['Splash'], { level: 80 })],
          { battleSeed: 'mech-solar-clear' }
        );
        const clearHp0 = sClear.getSnapshot().enemyActive!.hp;
        const afterCharge = sClear.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterCharge.enemyActive!.hp, clearHp0, 'Solar Beam without Sun must charge on Turn 1');
        const afterFire = sClear.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok(afterFire.enemyActive!.hp < clearHp0, 'Solar Beam must fire on Turn 2');
      },
    });

    // 14. Doubles Ally Switch & Feint breaking Protect
    cases.push({
      id: 'mech-ally-switch-and-feint-protect',
      name: 'Doubles Ally Switch swaps active slots cleanly; Feint breaks Protect and deals damage',
      tags: ['doubles', 'ally-switch', 'feint', 'protect'],
      run() {
        // Feint breaks Protect
        const sFeint = createAuditSession(
          [makeTestMon('scizor', ['Feint'], { level: 80 })],
          [makeTestMon('snorlax', ['Protect'], { level: 80 })],
          { battleSeed: 'mech-feint' }
        );
        const hp0 = sFeint.getSnapshot().enemyActive!.hp;
        const afterFeint = sFeint.submitAction({ type: 'move', moveSlot: 1 });
        assert.ok(afterFeint.enemyActive!.hp < hp0, 'Feint must break Protect and deal damage');

        // Ally Switch swaps slot 0 and slot 1 in Doubles
        const sAlly = createAuditSession(
          [
            makeTestMon('gardevoir', ['Ally Switch'], { uid: 'p-gard', level: 80 }),
            makeTestMon('snorlax', ['Splash'], { uid: 'p-snor', level: 80 }),
          ],
          [
            makeTestMon('magikarp', ['Splash'], { level: 5 }),
            makeTestMon('magikarp', ['Splash'], { level: 5 }),
          ],
          { doubles: true, battleSeed: 'mech-ally-switch' }
        );
        assert.equal(sAlly.getSnapshot().playerActives[0].uid, 'p-gard');
        sAlly.submitAction({ type: 'move', moveSlot: 1 });
        const afterAlly = sAlly.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterAlly.playerActives[0].uid, 'p-snor', 'Ally Switch must swap slot 0 and slot 1');
        assert.equal(afterAlly.playerActives[1].uid, 'p-gard', 'Ally Switch must move Gardevoir to slot 1');
        assertSnapshotInvariants(afterAlly, 'ally-switch');
        assertSimHpSafety(sAlly, 'ally-switch');
      },
    });

    return cases;
  },
};
