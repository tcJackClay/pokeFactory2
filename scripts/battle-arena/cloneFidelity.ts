import {
  SimBattle as Battle,
  SimTeams as Teams,
  attachRogueBattleHooks,
  cloneBattleWithHooks,
  createRogueMon,
  toShowdownSet,
  type RogueBattleHookConfig,
} from '../../packages/battle-adapter/src/index.js';

export interface FidelityCaseResult {
  name: string;
  passed: boolean;
  detail: string;
}

function makeDetRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function extractBattleStateSignature(battle: Battle): string {
  const sideSig = (side: Battle['p1']) =>
    side.pokemon
      .map((p) => {
        const boosts = JSON.stringify(p.boosts);
        const pp = p.moveSlots.map((m) => `${m.id}:${m.pp}`).join(',');
        return `${p.species.id}|hp=${p.hp}/${p.maxhp}|fnt=${p.fainted}|st=${p.status}|tera=${(p as unknown as { terastallized?: string }).terastallized ?? ''}|b=${boosts}|pp=${pp}`;
      })
      .join(';');
  return `t=${battle.turn}|end=${battle.ended}|w=${battle.field.weather}|ter=${battle.field.terrain}|p1=[${sideSig(battle.p1)}]|p2=[${sideSig(battle.p2)}]`;
}

function runFidelityCase(
  name: string,
  opts: {
    doubles?: boolean;
    p1Sets: ReturnType<typeof toShowdownSet>[];
    p2Sets: ReturnType<typeof toShowdownSet>[];
    hookConfig: Omit<RogueBattleHookConfig, 'teraMap' | 'onLog' | 'rng'>;
    p1Choice: string;
    p2Choice: string;
    seed: [number, number, number, number];
  }
): FidelityCaseResult {
  const formatid = opts.doubles ? 'gen9doublescustomgame' : 'gen9customgame';
  const live = new Battle({
    formatid: formatid as never,
    seed: opts.seed as never,
    p1: { name: 'P1', team: opts.p1Sets as never },
    p2: { name: 'P2', team: opts.p2Sets as never },
  });
  attachRogueBattleHooks(live, {
    ...opts.hookConfig,
    rng: makeDetRng(`hook:${name}`),
  });
  if ((live.p1.activeRequest as { teamPreview?: boolean } | undefined)?.teamPreview) {
    live.makeChoices('default', 'default');
  }

  const snapStr = JSON.stringify(live.toJSON());
  const clone = cloneBattleWithHooks(snapStr, {
    ...opts.hookConfig,
    rng: makeDetRng(`hook:${name}`),
  });

  live.makeChoices(opts.p1Choice, opts.p2Choice);
  clone.makeChoices(opts.p1Choice, opts.p2Choice);

  const liveSig = extractBattleStateSignature(live);
  const cloneSig = extractBattleStateSignature(clone);
  const passed = liveSig === cloneSig;
  return {
    name,
    passed,
    detail: passed ? '100% identical state after 1 turn' : `MISMATCH:\n  live : ${liveSig}\n  clone: ${cloneSig}`,
  };
}

export function runCloneFidelitySuite(): FidelityCaseResult[] {
  const charizard = createRogueMon({
    speciesId: 'charizard',
    level: 60,
    customMoves: ['flamethrower', 'airslash', 'dragonpulse', 'roost'],
    item: 'charizarditey',
    ability: 'Blaze',
    teraType: 'Fire',
  });
  const blastoise = createRogueMon({
    speciesId: 'blastoise',
    level: 60,
    customMoves: ['surf', 'icebeam', 'aurasphere', 'protect'],
    item: 'leftovers',
    ability: 'Torrent',
    teraType: 'Water',
  });
  const garchomp = createRogueMon({
    speciesId: 'garchomp',
    level: 65,
    customMoves: ['earthquake', 'dragonclaw', 'swordsdance', 'rockslide'],
    item: 'lifeorb',
    ability: 'Rough Skin',
    teraType: 'Ground',
  });
  const corviknight = createRogueMon({
    speciesId: 'corviknight',
    level: 65,
    customMoves: ['ironhead', 'bodypress', 'roost', 'defog'],
    item: 'rockyhelmet',
    ability: 'Pressure',
    teraType: 'Steel',
  });

  const cases: FidelityCaseResult[] = [
    runFidelityCase('singles-baseline-damage-and-pp', {
      p1Sets: [toShowdownSet(garchomp), toShowdownSet(corviknight)],
      p2Sets: [toShowdownSet(blastoise), toShowdownSet(charizard)],
      hookConfig: { teraEnabled: true },
      p1Choice: 'move 1',
      p2Choice: 'move 2',
      seed: [1, 2, 3, 4],
    }),
    runFidelityCase('charms-adaptability-crit-pressure-flinch', {
      p1Sets: [toShowdownSet(garchomp)],
      p2Sets: [toShowdownSet(corviknight)],
      hookConfig: {
        activeCharms: ['charm_adaptability', 'charm_crit', 'charm_flinch', 'charm_pressure'],
        activeCurses: ['curse_adaptability', 'curse_pressure'],
        teraEnabled: true,
      },
      p1Choice: 'move 2',
      p2Choice: 'move 1',
      seed: [11, 22, 33, 44],
    }),
    runFidelityCase('charms-unaware-and-endure-and-torment', {
      p1Sets: [toShowdownSet(garchomp)],
      p2Sets: [toShowdownSet(blastoise)],
      hookConfig: {
        activeCharms: ['charm_unaware', 'charm_endure', 'charm_torment'],
        activeCurses: ['curse_unaware', 'curse_endure'],
        teraEnabled: true,
      },
      p1Choice: 'move 3',
      p2Choice: 'move 2',
      seed: [55, 66, 77, 88],
    }),
    runFidelityCase('mega-and-terastallize-gimmicks', {
      p1Sets: [toShowdownSet(charizard)],
      p2Sets: [toShowdownSet(garchomp)],
      hookConfig: { teraEnabled: true },
      p1Choice: 'move 1 mega',
      p2Choice: 'move 4 terastallize',
      seed: [9, 8, 7, 6],
    }),
    runFidelityCase('doubles-spread-and-protect', {
      doubles: true,
      p1Sets: [toShowdownSet(garchomp), toShowdownSet(corviknight)],
      p2Sets: [toShowdownSet(blastoise), toShowdownSet(charizard)],
      hookConfig: {
        activeCharms: ['charm_adaptability'],
        activeCurses: ['curse_crit'],
        teraEnabled: true,
      },
      p1Choice: 'move 4, move 1 +1',
      p2Choice: 'move 4, move 1 +2',
      seed: [101, 202, 303, 404],
    }),
  ];

  return cases;
}
