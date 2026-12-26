// 只读离线测算。运行方法见同目录 README.md。无需启动游戏，无存档或网络访问。
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import * as adapter from '../../../../packages/battle-adapter/src/index.ts';
import * as core from '../../../../packages/rogue-core/src/index.ts';

const requireDex = createRequire(new URL('../../../../packages/battle-adapter/package.json', import.meta.url));
const { Dex } = requireDex('@pkmn/dex');
const variant = 'POKEDEX_VARIANT_ROGUE_MODERN';
const seedCount = 1000;
const species = id => Dex.species.get(id);
const pools = adapter.getVariantSpeciesPools(variant);
const inPool = new Set(pools.allRegular.map(s => s.id));
const starterSpeciesId = 'mudkip';

function trainerPlan(seed) {
  const evilTeamId = adapter.pickEvilTeamForSeed(seed, 'ROGUE').id;
  const plan = adapter.createRunTrainerPlan({
    seed, pokedexVariant: variant, starterSpeciesId, evilTeamId, rainbowMode: false,
  });
  return { ...plan, evilTeamId, pokedexVariant: variant };
}

function boss(seed, plan, stage, difficulty = 'AVERAGE') {
  return adapter.generateTrainerEncounter({
    ...plan, seed: seed + '-s' + stage + '-boss-scout', bossTrainerId: plan.bossTrainerIds[stage],
    stage, levelCap: stage === 0 ? 16 : core.getLevelCapForStage(stage),
    diffBonus: { EASY: -2, AVERAGE: 0, BRUTAL: 2 }[difficulty],
    difficulty, roomType: 'BOSS', doubles: false, patchMode: false,
  });
}

const eligible = s => s.exists && inPool.has(s.id) && s.gen <= 9 && adapter.isSimBattleSpecies(s.id)
  && (!s.isNonstandard || s.isNonstandard === 'Past');
function walkFamily(initial, skipBranches) {
  let cur = initial;
  for (let i = 0; i < 2; i++) {
    const next = cur.evos.map(species).filter(eligible);
    if (!next.length || (skipBranches && next.length !== 1)) break;
    cur = next[0];
  }
  return cur;
}


const protect = new Set(['eviolite', 'thickclub', 'lightball', 'everstone']);
const normalizedItem = m => (m.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function considerTeam(team, limit, protectRoles) {
  const base = team.map(m => species(m.speciesId));
  const idx = base.map((_, i) => i).sort((a, b) => base[a].bst - base[b].bst || a - b);
  const copy = base.slice();
  let applied = 0;
  for (const i of idx) {
    if (applied >= limit) break;
    const from = base[i];
    if (protectRoles && protect.has(normalizedItem(team[i]))) continue;
    if (!from.evos.map(species).some(e => eligible(e) && e.isNonstandard === 'Past')) continue;
    const to = walkFamily(from, protectRoles);
    if (to.bst <= from.bst || copy.some(s => s.id === to.id)) continue;
    copy[i] = to;
    applied++;
  }
  return { copy, applied };
}

export { adapter, core, Dex, assert, variant, seedCount, starterSpeciesId, species, pools, inPool,
  trainerPlan, boss, eligible, protect, normalizedItem, considerTeam };
