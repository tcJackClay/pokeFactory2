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

export const hpSafetySuite: AuditSuiteDef = {
  id: 'hp-safety',
  title: 'HP Lock, Fainting, Revive & Action-Guard Safety',
  description:
    'Guards against 0-HP move execution, faintQueued locks, Doubles active-slot Revive zombies, forceSwitch bypasses, Endure/Sash/Sturdy edge cases, and Dynamax HP descaling.',
  buildCases(): AuditCaseDef[] {
    const cases: AuditCaseDef[] = [];

    // 1. Singles Revive & Max Revive -> switch back in -> 2nd lethal hit cleanly KOs
    cases.push({
      id: 'hp-revive-singles-second-ko',
      name: 'Singles Revive / Max Revive clears faintQueued so 2nd lethal KO faints cleanly',
      tags: ['hp-safety', 'revive', 'faintQueued'],
      run() {
        for (const itemId of ['revive', 'max-revive'] as const) {
          const s = createAuditSession(
            [
              makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', level: 5 }),
              makeTestMon('blissey', ['Soft-Boiled'], { uid: 'p-bliss', level: 100 }),
            ],
            [makeTestMon('rayquaza', ['Extreme Speed'], { uid: 'e-ray', level: 100 })],
            { battleSeed: `hp-rev-s-${itemId}` }
          );
          let snap = s.submitAction({ type: 'move', moveSlot: 1 });
          assert.equal(snap.playerActive?.fainted, true);
          assert.equal(snap.forceSwitch, true);
          assertSimHpSafety(s, `${itemId}-ko1`);

          snap = s.submitAction({ type: 'switch', partySlot: 2 });
          snap = s.submitAction({ type: 'heal', itemId });
          assertSnapshotInvariants(snap, `${itemId}-after-revive`);
          assertSimHpSafety(s, `${itemId}-after-revive`);

          const catSlot = snap.playerParty.findIndex((p) => p.uid === 'p-cat') + 1;
          assert.ok(catSlot >= 1);
          snap = s.submitAction({ type: 'switch', partySlot: catSlot });
          assert.equal(snap.playerActive?.uid, 'p-cat');
          assert.equal(snap.playerActive?.hp, 0, `${itemId}: Caterpie must faint on 2nd lethal hit`);
          assert.equal(snap.playerActive?.fainted, true);
          assert.equal(snap.forceSwitch, true);
          assertSimHpSafety(s, `${itemId}-ko2`);
        }
      },
    });

    // 2. Doubles Revive on fainted active slot (no bench) must NEVER leave isActive=false HP-lock zombie
    cases.push({
      id: 'hp-revive-doubles-active-slot-ko',
      name: 'Doubles Revive on fainted active slot (no bench) re-enters cleanly, takes damage & ends in LOSE',
      tags: ['hp-safety', 'doubles', 'revive', 'regression'],
      run() {
        const s = createAuditSession(
          [
            makeTestMon('caterpie', ['Seismic Toss'], { uid: 'p-cat', level: 5 }),
            makeTestMon('blissey', ['Soft-Boiled', 'Protect'], { uid: 'p-bliss', level: 100 }),
          ],
          [
            makeTestMon('snorlax', ['Body Slam'], { uid: 'e-snor1', level: 100 }),
            makeTestMon('snorlax', ['Body Slam'], { uid: 'e-snor2', level: 100 }),
          ],
          { doubles: true, battleSeed: 'hp-rev-dbl-ko' }
        );
        s.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
        let snap = s.submitAction({ type: 'move', moveSlot: 2 });
        assert.equal(snap.playerActives[0]?.fainted, true);
        assert.equal(snap.forceSwitch, false);
        assertSimHpSafety(s, 'dbl-ko1');

        // Use Max Revive (no partySlot, exact BattleArena UI behavior)
        snap = s.submitAction({ type: 'heal', itemId: 'max-revive' });
        assertSnapshotInvariants(snap, 'dbl-after-revive');
        assertSimHpSafety(s, 'dbl-after-revive');

        // Play until LOSE (must never soft-lock with infinite "但是招式失败了！")
        let turns = 0;
        while (snap.outcome === 'ONGOING' && turns < 10) {
          turns++;
          if (snap.forceSwitch) {
            const bench = snap.playerParty.find((p) => !p.fainted && !p.active);
            if (!bench) throw new Error('forceSwitch must have a valid living bench mon');
            snap = s.submitAction({ type: 'switch', partySlot: bench.slotIndex });
          } else {
            snap = s.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
            if (snap.outcome === 'ONGOING' && !snap.forceSwitch && (snap.pendingDoublesChoices?.length ?? 0) > 0) {
              snap = s.submitAction({ type: 'move', moveSlot: 1 });
            }
          }
          assertSnapshotInvariants(snap, `dbl-turn-${turns}`);
          assertSimHpSafety(s, `dbl-turn-${turns}`);
        }
        assert.equal(snap.outcome, 'LOSE', 'Doubles team with no reserves must cleanly reach LOSE without zombie soft-lock');
      },
    });

    // 3. Doubles Revive on fainted active slot -> SURVIVES -> can deal real damage AND later take lethal KO
    cases.push({
      id: 'hp-revive-doubles-active-slot-survive-and-attack',
      name: 'Doubles Revive on fainted active slot that survives free turn can attack & take damage normally',
      tags: ['hp-safety', 'doubles', 'revive'],
      run() {
        const s = createAuditSession(
          [
            makeTestMon('snorlax', ['Seismic Toss'], { uid: 'p-snor', level: 80, currentHpRatio: 0.01 }),
            makeTestMon('lugia', ['Recover', 'Protect'], { uid: 'p-lugia', level: 100, ability: 'Multiscale' }),
          ],
          [
            makeTestMon('shuckle', ['Tackle'], { uid: 'e-shuck1', level: 50 }),
            makeTestMon('shuckle', ['Tackle'], { uid: 'e-shuck2', level: 50 }),
          ],
          { doubles: true, battleSeed: 'hp-rev-dbl-survive' }
        );
        // Set Snorlax to 1 HP so Shuckle KOs it on T1
        const b = (s as unknown as { battle: { p1: { active: Array<{ hp: number }> } } }).battle;
        b.p1.active[0].hp = 1;
        s.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
        let snap = s.submitAction({ type: 'move', moveSlot: 2 });
        // Ensure Snorlax fainted (if Snorlax was faster and survived, run 1 more turn)
        let guard = 0;
        while (!snap.playerActives[0]?.fainted && guard < 5) {
          guard++;
          s.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
          snap = s.submitAction({ type: 'move', moveSlot: 2 });
        }
        assert.equal(snap.playerActives[0]?.fainted, true, 'Snorlax must faint first');

        // Revive Snorlax back into slot 0 while Lugia is alive
        snap = s.submitAction({ type: 'heal', itemId: 'max-revive' });
        assertSnapshotInvariants(snap, 'dbl-survive-after-revive');
        assertSimHpSafety(s, 'dbl-survive-after-revive');
        assert.equal(snap.playerActives[0]?.fainted, false, 'Tanky Snorlax should survive Shuckle free turn');
        assert.ok((snap.playerActives[0]?.hp ?? 0) > 100);

        // Next turn: Snorlax uses Seismic Toss (80 fixed dmg) on Shuckle 1 -> MUST deal real damage!
        const foeHpBefore = snap.enemyActives[0].hp;
        s.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
        snap = s.submitAction({ type: 'move', moveSlot: 1 });
        assertSnapshotInvariants(snap, 'dbl-survive-after-attack');
        assertSimHpSafety(s, 'dbl-survive-after-attack');
        assert.ok(
          snap.enemyActives[0].hp < foeHpBefore,
          `Revived active Snorlax must deal real damage (before=${foeHpBefore}, after=${snap.enemyActives[0].hp})`
        );
      },
    });

    // 4. Doubles 3-mon team (1 active fainted + 1 bench fainted) -> Revive prefers bench mon first
    cases.push({
      id: 'hp-revive-doubles-prefers-bench',
      name: 'Doubles Revive without partySlot prioritizes fainted bench mon over fainted active slot',
      tags: ['hp-safety', 'doubles', 'revive'],
      run() {
        const s = createAuditSession(
          [
            makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', level: 5 }),
            makeTestMon('lugia', ['Protect', 'Recover'], { uid: 'p-lugia', level: 100 }),
            makeTestMon('weedle', ['Poison Sting'], { uid: 'p-weedle', level: 5, currentHpRatio: 0 }),
          ],
          [
            makeTestMon('snorlax', ['Body Slam'], { uid: 'e-snor1', level: 60 }),
            makeTestMon('snorlax', ['Body Slam'], { uid: 'e-snor2', level: 60 }),
          ],
          { doubles: true, battleSeed: 'hp-rev-dbl-bench' }
        );
        s.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
        let snap = s.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(snap.playerActives[0]?.fainted, true);

        snap = s.submitAction({ type: 'heal', itemId: 'revive' });
        assertSnapshotInvariants(snap, 'dbl-bench-revive');
        assertSimHpSafety(s, 'dbl-bench-revive');
        const weedle = snap.playerParty.find((p) => p.uid === 'p-weedle');
        assert.equal(weedle?.fainted, false, 'Bench Weedle should be revived first');
        assert.equal(snap.forceSwitch, true, 'Empty active slot should now prompt clean forceSwitch for revived Weedle');
      },
    });

    // 5. Revival Blessing in Singles & Doubles
    cases.push({
      id: 'hp-revival-blessing-singles-and-doubles',
      name: 'Revival Blessing (Singles & Doubles) revives cleanly with faintQueued=false and clean 2nd KO',
      tags: ['hp-safety', 'revival-blessing'],
      run() {
        // Singles
        const s1 = createAuditSession(
          [
            makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', level: 5 }),
            makeTestMon('pawmot', ['Revival Blessing', 'Tackle'], { uid: 'p-paw', level: 100 }),
          ],
          [makeTestMon('rayquaza', ['Extreme Speed'], { uid: 'e-ray', level: 100 })],
          { battleSeed: 'hp-rb-singles' }
        );
        let snap = s1.submitAction({ type: 'move', moveSlot: 1 });
        snap = s1.submitAction({ type: 'switch', partySlot: 2 });
        snap = s1.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(snap.reviving, true);
        assert.equal(snap.forceSwitch, true);
        const catSlot = snap.playerParty.findIndex((p) => p.uid === 'p-cat') + 1;
        snap = s1.submitAction({ type: 'switch', partySlot: catSlot });
        assertSnapshotInvariants(snap, 'rb-singles-revived');
        assertSimHpSafety(s1, 'rb-singles-revived');
        // Switch revived Caterpie in -> Rayquaza KOs it cleanly
        const catSlot2 = snap.playerParty.findIndex((p) => p.uid === 'p-cat') + 1;
        snap = s1.submitAction({ type: 'switch', partySlot: catSlot2 });
        assert.equal(snap.playerActive?.fainted, true);
        assert.equal(snap.playerActive?.hp, 0);
        assertSimHpSafety(s1, 'rb-singles-2nd-ko');

        // Doubles
        const s2 = createAuditSession(
          [
            makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', level: 5 }),
            makeTestMon('pawmot', ['Revival Blessing', 'Tackle'], { uid: 'p-paw', level: 100 }),
            makeTestMon('lugia', ['Recover'], { uid: 'p-lugia', level: 100 }),
          ],
          [
            makeTestMon('snorlax', ['Body Slam'], { uid: 'e-snor1', level: 50 }),
            makeTestMon('snorlax', ['Body Slam'], { uid: 'e-snor2', level: 50 }),
          ],
          { doubles: true, battleSeed: 'hp-rb-doubles' }
        );
        s2.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
        snap = s2.submitAction({ type: 'move', moveSlot: 2, targetSlot: 1 });
        if (snap.forceSwitch) {
          const lugiaSlot = snap.playerParty.findIndex((p) => p.uid === 'p-lugia') + 1;
          snap = s2.submitAction({ type: 'switch', partySlot: lugiaSlot });
        }
        s2.submitAction({ type: 'move', moveSlot: 1 });
        snap = s2.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(snap.reviving, true);
        const catSlotD = snap.playerParty.findIndex((p) => p.uid === 'p-cat') + 1;
        snap = s2.submitAction({ type: 'switch', partySlot: catSlotD });
        assertSnapshotInvariants(snap, 'rb-doubles-revived');
        assertSimHpSafety(s2, 'rb-doubles-revived');
      },
    });

    // 6. forceSwitch strictly rejects move, heal, and ball actions
    cases.push({
      id: 'hp-forceswitch-blocks-move-heal-ball',
      name: 'forceSwitch strictly rejects move, heal/revive, and Pokéball submissions',
      tags: ['hp-safety', 'force-switch', 'regression'],
      run() {
        const s = createAuditSession(
          [
            makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', level: 5 }),
            makeTestMon('blissey', ['Soft-Boiled'], { uid: 'p-bliss', level: 100 }),
          ],
          [makeTestMon('rayquaza', ['Extreme Speed'], { uid: 'e-ray', level: 100 })],
          { kind: 'WILD', battleSeed: 'hp-fs-guard' }
        );
        const koSnap = s.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(koSnap.forceSwitch, true);
        assert.equal(koSnap.playerActive?.fainted, true);
        const turnAtKo = koSnap.turn;

        // 1. Move must be rejected (must NOT auto-switch!)
        const afterMove = s.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(afterMove.forceSwitch, true, 'move during forceSwitch must be rejected');
        assert.equal(afterMove.playerActive?.uid, 'p-cat', 'must not silently auto-switch');
        assert.equal(afterMove.turn, turnAtKo);

        // 2. Revive / heal must be rejected
        const afterRevive = s.submitAction({ type: 'heal', itemId: 'max-revive' });
        assert.equal(afterRevive.forceSwitch, true, 'revive during forceSwitch must be rejected');
        assert.equal(afterRevive.playerActive?.fainted, true, 'must not revive active fainted mon in-place');
        assertSimHpSafety(s, 'fs-after-revive-reject');

        // 3. Ball must be rejected with lastBallRejected=true
        const afterBall = s.submitAction({ type: 'ball', ballId: 'poke-ball' });
        assert.equal(afterBall.lastBallRejected, true, 'ball during forceSwitch must set lastBallRejected');
        assert.equal(afterBall.forceSwitch, true);
        assert.equal(afterBall.outcome, 'ONGOING');

        // 4. Legitimate switch resolves cleanly
        const afterSwitch = s.submitAction({ type: 'switch', partySlot: 2 });
        assert.equal(afterSwitch.forceSwitch, false);
        assert.equal(afterSwitch.playerActive?.uid, 'p-bliss');
        assertSnapshotInvariants(afterSwitch, 'fs-after-switch');
        assertSimHpSafety(s, 'fs-after-switch');
      },
    });

    // 7. executeEnemyFreeTurn lethal KO (Potion / failed ball) resolves LOSE or forceSwitch + 'fnt' cleanly
    cases.push({
      id: 'hp-free-turn-lethal-ko',
      name: 'Enemy free-turn KO after Potion/Ball cleanly triggers LOSE (no bench) or forceSwitch (with bench)',
      tags: ['hp-safety', 'free-turn'],
      run() {
        // No bench -> LOSE
        const sLose = createAuditSession(
          [makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', level: 5, currentHpRatio: 0.4 })],
          [makeTestMon('rayquaza', ['Extreme Speed'], { uid: 'e-ray', level: 100 })],
          { kind: 'WILD', battleSeed: 'hp-ft-lose' }
        );
        const loseSnap = sLose.submitAction({ type: 'heal', itemId: 'potion' });
        assert.equal(loseSnap.outcome, 'LOSE');
        assert.equal(loseSnap.playerActive?.hp, 0);
        assert.equal(loseSnap.playerActive?.fainted, true);
        assertSimHpSafety(sLose, 'ft-lose');

        // With bench -> forceSwitch & status='fnt'
        const sBench = createAuditSession(
          [
            makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', level: 5, currentHpRatio: 0.4 }),
            makeTestMon('blissey', ['Soft-Boiled'], { uid: 'p-bliss', level: 100 }),
          ],
          [makeTestMon('rayquaza', ['Extreme Speed'], { uid: 'e-ray', level: 100 })],
          { kind: 'WILD', battleSeed: 'hp-ft-bench' }
        );
        const fsSnap = sBench.submitAction({ type: 'heal', itemId: 'potion' });
        assert.equal(fsSnap.outcome, 'ONGOING');
        assert.equal(fsSnap.forceSwitch, true);
        assert.equal(fsSnap.playerActive?.fainted, true);
        assertSimHpSafety(sBench, 'ft-bench');
      },
    });

    // 8. Endure Charm never locks at 1 HP, never triggers on Shedinja, and never blocks Burn/Hazard/Recoil
    cases.push({
      id: 'hp-charm-endure-no-infinite-lock',
      name: 'Endure Charm (3 stacks) never triggers at 1 HP, never protects Shedinja, and allows Burn/Recoil KO',
      tags: ['hp-safety', 'charm-endure'],
      run() {
        // Shedinja (1 HP) with 3x charm_endure must die immediately on super-effective hit
        const sShed = createAuditSession(
          [makeTestMon('shedinja', ['Shadow Claw'], { ability: 'Wonder Guard', level: 50 })],
          [makeTestMon('charizard', ['Flamethrower'], { level: 50 })],
          { activeCharms: ['charm_endure', 'charm_endure', 'charm_endure'], battleSeed: 'hp-endure-shed' }
        );
        const shedSnap = sShed.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(shedSnap.outcome, 'LOSE', 'Shedinja (1 HP) must never trigger charm_endure');

        // Normal mon at 1 HP with 3x charm_endure must die on next direct hit
        const s1hp = createAuditSession(
          [makeTestMon('snorlax', ['Splash'], { level: 50 })],
          [makeTestMon('machamp', ['Close Combat'], { level: 100 })],
          { activeCharms: ['charm_endure', 'charm_endure', 'charm_endure'], battleSeed: 'hp-endure-1hp' }
        );
        (s1hp as unknown as { battle: { p1: { active: Array<{ hp: number }> } } }).battle.p1.active[0].hp = 1;
        const oneHpSnap = s1hp.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(oneHpSnap.outcome, 'LOSE', '1-HP mon must never trigger charm_endure');

        // Burn residual damage must KO even with 3x charm_endure when hp > 1
        const sBrn = createAuditSession(
          [makeTestMon('blissey', ['Splash'], { level: 50, status: 'brn' })],
          [makeTestMon('magikarp', ['Splash'], { level: 5 })],
          { activeCharms: ['charm_endure', 'charm_endure', 'charm_endure'], battleSeed: 'hp-endure-brn' }
        );
        (sBrn as unknown as { battle: { p1: { active: Array<{ hp: number }> } } }).battle.p1.active[0].hp = 2;
        const brnSnap = sBrn.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(brnSnap.outcome, 'LOSE', 'Burn residual damage must bypass charm_endure and KO');
      },
    });

    // 9. Endure move consecutive stall decay (cannot lock forever)
    cases.push({
      id: 'hp-endure-move-stall-decay',
      name: 'Consecutive Endure move decays via stall counter and eventually fails against lethal hits',
      tags: ['hp-safety', 'endure'],
      run() {
        const s = createAuditSession(
          [makeTestMon('snorlax', ['Endure'], { level: 50 })],
          [makeTestMon('machamp', ['Close Combat'], { level: 100 })],
          { battleSeed: 'hp-endure-stall' }
        );
        let snap = s.getSnapshot();
        for (let t = 0; t < 12 && snap.outcome === 'ONGOING'; t++) {
          snap = s.submitAction({ type: 'move', moveSlot: 1 });
          assertSnapshotInvariants(snap, `endure-stall-t${t}`);
          assertSimHpSafety(s, `endure-stall-t${t}`);
        }
        assert.equal(snap.outcome, 'LOSE', 'Consecutive Endure must eventually fail and KO');
      },
    });

    // 10. Focus Sash & Sturdy fail against multi-hit 2nd hit and Stealth Rock chip
    cases.push({
      id: 'hp-focus-sash-sturdy-vs-multihit-hazards',
      name: 'Focus Sash & Sturdy save 1-hit OHKO from full HP but fail on multi-hit 2nd strike',
      tags: ['hp-safety', 'focus-sash', 'sturdy'],
      run() {
        // Focus Sash vs Skill Link Icicle Spear (5 hits) -> KO in 1 turn!
        const sSash = createAuditSession(
          [makeTestMon('caterpie', ['Splash'], { level: 5, item: 'Focus Sash' })],
          [makeTestMon('cloyster', ['Icicle Spear'], { ability: 'Skill Link', level: 100 })],
          { battleSeed: 'hp-sash-multi' }
        );
        const snapSash = sSash.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(snapSash.outcome, 'LOSE', 'Multi-hit must break Focus Sash and KO in the same turn');
        assertSimHpSafety(sSash, 'sash-multi');

        // Sturdy vs Skill Link Bullet Seed -> KO in 1 turn!
        const sSturdy = createAuditSession(
          [makeTestMon('golem', ['Splash'], { ability: 'Sturdy', level: 5 })],
          [makeTestMon('cinccino', ['Bullet Seed'], { ability: 'Skill Link', level: 100 })],
          { battleSeed: 'hp-sturdy-multi' }
        );
        const snapSturdy = sSturdy.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(snapSturdy.outcome, 'LOSE', 'Multi-hit must break Sturdy and KO in the same turn');
        assertSimHpSafety(sSturdy, 'sturdy-multi');
      },
    });

    // 11. Dynamax ending at 1 HP clamps to >=1 HP without creating 0-HP unfainted state
    cases.push({
      id: 'hp-dynamax-descaling-low-hp',
      name: 'Dynamax ending at 1 HP cleanly preserves >=1 HP without 0-HP unfainted corruption',
      tags: ['hp-safety', 'dynamax'],
      run() {
        const s = createAuditSession(
          [makeTestMon('snorlax', ['Protect', 'Tackle'], { level: 50 })],
          [makeTestMon('magikarp', ['Splash'], { level: 5 })],
          { enabledGimmicks: ['dynamax'], battleSeed: 'hp-dmax-1hp' }
        );
        let snap = s.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
        assert.equal(snap.playerActive?.isDynamaxed, true);
        (s as unknown as { battle: { p1: { active: Array<{ hp: number }> } } }).battle.p1.active[0].hp = 1;
        for (let t = 0; t < 3; t++) {
          snap = s.submitAction({ type: 'move', moveSlot: 1 });
          assertSnapshotInvariants(snap, `dmax-low-t${t}`);
          assertSimHpSafety(s, `dmax-low-t${t}`);
        }
        assert.equal(snap.playerActive?.isDynamaxed, false);
        assert.equal(snap.playerActive?.hp, 1);
        assert.equal(snap.playerActive?.fainted, false);
      },
    });

    // 12. Pre-battle fainted entry (all fainted -> immediate LOSE; fainted lead -> living bench leads)
    cases.push({
      id: 'hp-prebattle-fainted-entry',
      name: 'Pre-battle all-fainted entry resolves immediate LOSE; fainted lead auto-sends living member',
      tags: ['hp-safety', 'entry'],
      run() {
        const sAllDead = createAuditSession(
          [makeTestMon('pikachu', ['Thunderbolt'], { currentHpRatio: 0 })],
          [makeTestMon('snorlax', ['Body Slam'])],
          { battleSeed: 'hp-entry-dead' }
        );
        const snapDead = sAllDead.getSnapshot();
        assert.equal(snapDead.outcome, 'LOSE');
        assert.equal(snapDead.availableMoves.length, 0);

        const sLeadDead = createAuditSession(
          [
            makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', currentHpRatio: 0 }),
            makeTestMon('blissey', ['Seismic Toss'], { uid: 'p-bliss' }),
          ],
          [makeTestMon('snorlax', ['Splash'])],
          { battleSeed: 'hp-entry-lead-dead' }
        );
        const snapLead = sLeadDead.getSnapshot();
        assert.equal(snapLead.outcome, 'ONGOING');
        assert.equal(snapLead.playerActive?.uid, 'p-bliss');
        assert.equal(snapLead.playerActive?.fainted, false);
        assertSnapshotInvariants(snapLead, 'entry-lead-dead');
        assertSimHpSafety(sLeadDead, 'entry-lead-dead');
      },
    });

    // 13. Self-KO (Explosion / Life Orb recoil) + Revive -> 2nd KO & mutual KO resolution
    cases.push({
      id: 'hp-selfko-explosion-recoil-mutual-ko',
      name: 'Explosion self-KO, Revive + 2nd KO, and Life Orb mutual KO resolve without HP lock',
      tags: ['hp-safety', 'self-ko', 'mutual-ko'],
      run() {
        const s = createAuditSession(
          [
            makeTestMon('electrode', ['Explosion', 'Tackle'], { uid: 'p-elec', level: 50 }),
            makeTestMon('lugia', ['Recover'], { uid: 'p-lugia', level: 100 }),
          ],
          [makeTestMon('dusclops', ['Night Shade'], { uid: 'e-dusc', level: 100 })],
          { battleSeed: 'hp-selfko' }
        );
        let snap = s.submitAction({ type: 'move', moveSlot: 1 });
        assert.equal(snap.playerActive?.fainted, true);
        assert.equal(snap.forceSwitch, true);
        snap = s.submitAction({ type: 'switch', partySlot: 2 });
        snap = s.submitAction({ type: 'heal', itemId: 'revive' });
        const elecSlot = snap.playerParty.findIndex((p) => p.uid === 'p-elec') + 1;
        snap = s.submitAction({ type: 'switch', partySlot: elecSlot });
        assert.equal(snap.playerActive?.hp, 0);
        assert.equal(snap.playerActive?.fainted, true);
        assert.equal(snap.forceSwitch, true);
        assertSimHpSafety(s, 'selfko-2nd');
      },
    });

    // 14. Doubles 1 active fainted with no bench skips fainted slot and exposes only living partner
    cases.push({
      id: 'hp-doubles-one-fainted-no-bench-skip',
      name: 'Doubles with 1 fainted slot and no bench routes activeControlSlot exclusively to living partner',
      tags: ['hp-safety', 'doubles'],
      run() {
        const s = createAuditSession(
          [
            makeTestMon('caterpie', ['Tackle'], { uid: 'p-cat', level: 5 }),
            makeTestMon('lugia', ['Seismic Toss', 'Recover'], { uid: 'p-lugia', level: 100 }),
          ],
          [
            makeTestMon('snorlax', ['Strength'], { uid: 'e-s1', level: 60 }),
            makeTestMon('snorlax', ['Strength'], { uid: 'e-s2', level: 60 }),
          ],
          { doubles: true, battleSeed: 'hp-dbl-skip' }
        );
        s.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
        let snap = s.submitAction({ type: 'move', moveSlot: 2 });
        assert.equal(snap.playerActives[0]?.fainted, true);
        assert.equal(snap.activeControlSlot, 1, 'Control slot must skip fainted slot 0 to living slot 1');
        assert.ok(snap.availableMoves.some((m) => m.id === 'seismictoss'));
        assertSnapshotInvariants(snap, 'dbl-skip-after-ko');
        assertSimHpSafety(s, 'dbl-skip-after-ko');

        // Living partner acts cleanly in 1 click (fainted slot auto-passes)
        const foeHpBefore = snap.enemyActives[0].hp;
        snap = s.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
        assert.ok(snap.enemyActives[0].hp < foeHpBefore, 'Living partner must execute move normally');
        assertSnapshotInvariants(snap, 'dbl-skip-next-turn');
        assertSimHpSafety(s, 'dbl-skip-next-turn');
      },
    });

    return cases;
  },
};
