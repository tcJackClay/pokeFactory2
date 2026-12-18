import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Dex } from '../packages/battle-adapter/node_modules/@pkmn/dex/build/index.mjs';
const SimDex = Dex.forGen(9);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');
const SOURCE_REPO = path.resolve(WEB_ROOT, '..', 'pokeemerald-rogue_ToChinese');
const SOURCE_REF = process.env.ROGUE_SOURCE_REF || 'pr-2';
const OUT_DIR = path.join(WEB_ROOT, 'packages', 'assets', 'data');

fs.mkdirSync(OUT_DIR, { recursive: true });

function gitShow(repoPath) {
  return execFileSync('git', ['-C', SOURCE_REPO, 'show', `${SOURCE_REF}:${repoPath}`], {
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
  });
}

function gitListDir(dirPath) {
  const out = execFileSync('git', ['-C', SOURCE_REPO, 'ls-tree', '--name-only', SOURCE_REF, `${dirPath}/`], {
    encoding: 'utf8',
  });
  return out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function stripTrailingCommas(jsonText) {
  return jsonText.replace(/,\s*([}\]])/g, '$1');
}

function parseRogueJson(repoPath) {
  const raw = gitShow(repoPath);
  try {
    return JSON.parse(stripTrailingCommas(raw));
  } catch (err) {
    console.warn(`[warn] Failed to parse ${repoPath}: ${err.message}`);
    return null;
  }
}

function classifyQuestCategory(flags = [], displayGroup = '') {
  const joined = `${flags.join(' ')} ${displayGroup}`.toUpperCase();
  if (joined.includes('MASTERY') || joined.includes('MON_MASTERY')) return 'MON_MASTERY';
  if (joined.includes('CHALLENGE')) return 'CHALLENGE';
  return 'MAIN';
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function toShowdownId(constSuffix) {
  return constSuffix.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isCanonicalDexSpecies(sp) {
  if (!sp || !sp.exists || sp.num <= 0) return false;
  if (sp.isNonstandard && sp.isNonstandard !== 'Past') return false;
  if (sp.isMega || sp.isPrimal || sp.battleOnly) return false;
  const simSp = SimDex.species.get(sp.id);
  if (!simSp || !simSp.exists || simSp.num > 1025) return false;
  return true;
}

function resolveDexSpeciesId(speciesConst) {
  const rawSuffix = speciesConst.replace(/^SPECIES_/, '');
  if (!rawSuffix || rawSuffix === 'NONE' || rawSuffix.startsWith('EGG')) return null;

  const candidates = [
    toShowdownId(rawSuffix),
    rawSuffix.toLowerCase().replace(/_/g, '-'),
    toShowdownId(rawSuffix.replace(/_(ALOLAN|ALOLA)$/, 'alola')),
    toShowdownId(rawSuffix.replace(/_(GALARIAN|GALAR)$/, 'galar')),
    toShowdownId(rawSuffix.replace(/_(HISUIAN|HISUI)$/, 'hisui')),
    toShowdownId(rawSuffix.replace(/_(PALDEAN|PALDEA)$/, 'paldea')),
  ];

  for (const cand of candidates) {
    const sp = Dex.species.get(cand);
    if (isCanonicalDexSpecies(sp)) {
      return sp.id;
    }
  }

  // Fallback: try base species prefix before form underscore
  const parts = rawSuffix.split('_');
  if (parts.length > 1) {
    const baseSp = Dex.species.get(toShowdownId(parts[0]));
    if (isCanonicalDexSpecies(baseSp)) {
      return baseSp.id;
    }
  }
  return null;
}

function extractQuests() {
  const files = gitListDir('src/data/rogue/quests').filter(
    (f) => f.endsWith('.json') && !f.endsWith('template.json')
  );
  const quests = [];
  const seenIds = new Set();

  for (const file of files) {
    const doc = parseRogueJson(file);
    if (!doc || !doc.quest_groups) continue;

    const defaults = doc.defaults || {};
    const defaultFlags = Array.isArray(defaults.flags) ? defaults.flags : [];
    const defaultGroup = defaults.display_group || 'default_quests';

    for (const [groupKey, list] of Object.entries(doc.quest_groups)) {
      if (groupKey.startsWith('#if') && !groupKey.includes('ROGUE_EXPANSION')) continue;
      if (!Array.isArray(list)) continue;

      for (const item of list) {
        if (!item || !item.name) continue;
        const baseId = slugify(item.name);
        let id = baseId;
        let idx = 2;
        while (seenIds.has(id)) {
          id = `${baseId}_${idx++}`;
        }
        seenIds.add(id);

        const flags = Array.isArray(item.flags) ? item.flags : defaultFlags;
        const displayGroup = item.display_group || defaultGroup;

        quests.push({
          id,
          name: item.name,
          nameZh: item.name_zh || item.name,
          description: item.description || '',
          descriptionZh: item.description_zh || item.description || '',
          displayGroup,
          category: classifyQuestCategory(flags, displayGroup),
          flags,
          triggers: Array.isArray(item.triggers) ? item.triggers : [],
          rewards: Array.isArray(item.rewards) ? item.rewards : [],
          sourceFile: path.basename(file),
        });
      }
    }
  }

  return quests;
}

function extractTrainers() {
  const files = gitListDir('src/data/rogue/trainers').filter(
    (f) => f.endsWith('.json') && !f.endsWith('template.json') && !f.endsWith('debug.json')
  );
  const trainers = [];
  const seenIds = new Set();

  for (const file of files) {
    const doc = parseRogueJson(file);
    if (!doc || !doc.trainers) continue;

    const defaults = doc.defaults || {};
    const defaultFlags = Array.isArray(defaults.trainer_flags) ? defaults.trainer_flags : [];
    const defaultClass = defaults.trainer_class || 'TRAINER_CLASS_TRAINER';
    const defaultMusic = defaults.music_player;
    const region = path.basename(file, '.json').toUpperCase();

    for (const [groupKey, list] of Object.entries(doc.trainers)) {
      if (groupKey.startsWith('#if') && !groupKey.includes('ROGUE_EXPANSION')) continue;
      if (!Array.isArray(list)) continue;

      for (const item of list) {
        if (!item || !item.name) continue;
        const baseId = `${slugify(region)}_${slugify(item.name)}`;
        let id = baseId;
        let idx = 2;
        while (seenIds.has(id)) {
          id = `${baseId}_${idx++}`;
        }
        seenIds.add(id);

        trainers.push({
          id,
          name: item.name,
          nameZh: item.name_zh || item.name,
          region,
          trainerClass: item.trainer_class || defaultClass,
          trainerFlags: Array.isArray(item.trainer_flags) ? item.trainer_flags : defaultFlags,
          classFlags: Array.isArray(item.class_flags) ? item.class_flags : [],
          typeAssignment: item.type_assignment || defaults.type_assignment || 'NONE',
          gfxSuffix: item.gfx_suffix || item.name,
          musicPlayer: item.music_player || defaultMusic,
          sourceFile: path.basename(file),
        });
      }
    }
  }

  return trainers;
}

function extractPokedexVariants() {
  const constHeader = gitShow('include/constants/rogue_pokedex.h');
  const dataHeader = gitShow('src/data/rogue_pokedex.h');

  // 1. Parse variant Chinese names: const u8 sRogueDexVariantName_ROGUE_MODERN[] = _("现代");
  const variantNamesZh = {};
  const varNameRe = /sRogueDexVariantName_([A-Z0-9_]+)\[\]\s*=\s*_\("([^"]+)"\)/g;
  let m;
  while ((m = varNameRe.exec(dataHeader)) !== null) {
    variantNamesZh[m[1]] = m[2];
  }

  // 2. Parse region Chinese names: const u8 sRogueDexRegionName_HOENN[] = _("丰缘");
  const regionNamesZh = {};
  const regNameRe = /sRogueDexRegionName_([A-Z0-9_]+)\[\]\s*=\s*_\("([^"]+)"\)/g;
  while ((m = regNameRe.exec(dataHeader)) !== null) {
    regionNamesZh[m[1]] = m[2];
  }

  // 3. Parse species arrays: const u16 sRogueDexVariant_ROGUE_MODERN[] = { SPECIES_..., };
  const variantSpecies = {};
  const listRe = /const\s+u16\s+sRogueDexVariant_([A-Z0-9_]+)\[\]\s*=\s*\{([\s\S]*?)\};/g;
  while ((m = listRe.exec(dataHeader)) !== null) {
    const suffix = m[1];
    const body = m[2];
    const speciesSet = new Set();
    const spRe = /\b(SPECIES_[A-Z0-9_]+)\b/g;
    let sm;
    while ((sm = spRe.exec(body)) !== null) {
      const resolved = resolveDexSpeciesId(sm[1]);
      if (resolved) speciesSet.add(resolved);
    }
    variantSpecies[suffix] = Array.from(speciesSet);
  }

  // 4. Parse genLimit from variant table blocks: [POKEDEX_VARIANT_X] = { ... .genLimit = 9, }
  const variantGenLimit = {};
  const blockRe = /\[(POKEDEX_VARIANT_[A-Z0-9_]+)\]\s*=\s*\{([\s\S]*?)\}/g;
  while ((m = blockRe.exec(dataHeader)) !== null) {
    const gm = /\.genLimit\s*=\s*(\d+)/.exec(m[2]);
    if (gm) variantGenLimit[m[1]] = Number(gm[1]);
  }

  const variants = [];
  const defRe = /^#define\s+(POKEDEX_VARIANT_([A-Z0-9_]+))\s+(\d+)/gm;
  while ((m = defRe.exec(constHeader)) !== null) {
    const key = m[1];
    const suffix = m[2];
    const id = Number(m[3]);
    if (key === 'POKEDEX_VARIANT_START' || key === 'POKEDEX_VARIANT_NONE') continue;

    const regionKey = suffix.split('_')[0] || 'ROGUE';
    const regionZh = regionNamesZh[regionKey] || regionKey;
    const rawVariantZh = variantNamesZh[suffix] || suffix.replace(/_/g, ' ');
    const fullNameZh =
      rawVariantZh.includes(regionZh) || regionKey === 'ROGUE' || regionKey === 'NATIONAL' || regionKey === 'EXTRAS'
        ? `${regionZh} · ${rawVariantZh}`
        : `${regionZh} · ${rawVariantZh}`;

    variants.push({
      id,
      key,
      label: suffix.replace(/_/g, ' '),
      nameZh: fullNameZh,
      regionKey,
      regionNameZh: regionZh,
      genLimit: variantGenLimit[key] || 9,
      speciesIds: variantSpecies[suffix] || [],
    });
  }

  return variants.sort((a, b) => a.id - b.id);
}

function extractZhDictionary() {
  const species = {};
  const moves = {};
  const moveDescriptions = {};
  const abilities = {};
  const abilityDescriptions = {};

  // 1. Extract 1~9 gen species names from species_info/gen_1.h .. gen_9.h
  for (let gen = 1; gen <= 9; gen++) {
    let text = '';
    try {
      text = gitShow(`src/data/pokemon/species_info/gen_${gen}.h`);
    } catch {
      continue;
    }

    const macroNames = {};
    const macroRegex = /#define\s+([A-Z0-9_]+)\b[\s\S]*?\.speciesName\s*=\s*_\("([^"]+)"\)/g;
    let mm;
    while ((mm = macroRegex.exec(text)) !== null) {
      macroNames[mm[1]] = mm[2];
    }

    const lines = text.split(/\r?\n/);
    let currentSpecies = null;
    for (const line of lines) {
      const spMatch = /\[SPECIES_([A-Z0-9_]+)\]\s*=/.exec(line);
      if (spMatch) {
        currentSpecies = toShowdownId(spMatch[1]);
        continue;
      }
      if (!currentSpecies) continue;

      const nameMatch = /\.speciesName\s*=\s*_\("([^"]+)"\)/.exec(line);
      if (nameMatch) {
        if (!species[currentSpecies]) species[currentSpecies] = nameMatch[1];
        currentSpecies = null;
        continue;
      }

      for (const [macroKey, zhName] of Object.entries(macroNames)) {
        if (line.includes(macroKey)) {
          if (!species[currentSpecies]) species[currentSpecies] = zhName;
          currentSpecies = null;
          break;
        }
      }
    }
  }

  // 2. Extract move names from src/data/text/move_names.h
  try {
    const moveNamesText = gitShow('src/data/text/move_names.h');
    const moveRegex = /\[MOVE_([A-Z0-9_]+)\]\s*=\s*_\("([^"]+)"\)/g;
    let m;
    while ((m = moveRegex.exec(moveNamesText)) !== null) {
      const id = toShowdownId(m[1]);
      if (id && id !== 'none' && !moves[id]) {
        moves[id] = m[2];
      }
    }
  } catch (err) {
    console.warn('[warn] Failed to extract move_names.h:', err.message);
  }

  // 3. Extract move descriptions from src/data/text/move_descriptions.h
  try {
    const descText = gitShow('src/data/text/move_descriptions.h');
    const descRegex = /static const u8 s([A-Za-z0-9]+)Description\[\]\s*=\s*_\(([\s\S]*?)\);/g;
    let d;
    while ((d = descRegex.exec(descText)) !== null) {
      const id = toShowdownId(d[1]);
      if (!id || id === 'null') continue;
      const strings = [];
      const strRegex = /"((?:\\.|[^"\\])*)"/g;
      let s;
      while ((s = strRegex.exec(d[2])) !== null) {
        strings.push(s[1]);
      }
      const combined = strings.join('').replace(/\\n/g, '').replace(/\s+/g, ' ').trim();
      if (combined && !moveDescriptions[id]) {
        moveDescriptions[id] = combined;
      }
    }
  } catch (err) {
    console.warn('[warn] Failed to extract move_descriptions.h:', err.message);
  }

  // 4. Extract ability names & descriptions from src/data/text/abilities.h
  try {
    const abText = gitShow('src/data/text/abilities.h');
    const abNameRe = /\[ABILITY_([A-Z0-9_]+)\]\s*=\s*_\("([^"]+)"\)/g;
    let am;
    while ((am = abNameRe.exec(abText)) !== null) {
      const id = toShowdownId(am[1]);
      if (id && id !== 'none' && !abilities[id]) {
        abilities[id] = am[2];
      }
    }

    const abDescRe = /static const u8 s([A-Za-z0-9]+)Description\[\]\s*=\s*_\(([\s\S]*?)\);/g;
    let ad;
    while ((ad = abDescRe.exec(abText)) !== null) {
      const id = toShowdownId(ad[1]);
      if (!id || id === 'none') continue;
      const strings = [];
      const strRegex = /"((?:\\.|[^"\\])*)"/g;
      let s;
      while ((s = strRegex.exec(ad[2])) !== null) {
        strings.push(s[1]);
      }
      const combined = strings.join('').replace(/\\n/g, '').replace(/\s+/g, ' ').trim();
      if (combined && !abilityDescriptions[id]) {
        abilityDescriptions[id] = combined;
      }
    }
  } catch (err) {
    console.warn('[warn] Failed to extract abilities.h:', err.message);
  }

  return { species, moves, moveDescriptions, abilities, abilityDescriptions };
}

function extractBestGenLevelMoves(learnsetObj) {
  if (!learnsetObj) return [];
  for (let gen = 9; gen >= 3; gen--) {
    const prefix = `${gen}L`;
    const entries = [];
    for (const [moveId, sources] of Object.entries(learnsetObj)) {
      if (!Array.isArray(sources)) continue;
      for (const code of sources) {
        if (code.startsWith(prefix)) {
          const lvl = Number(code.slice(prefix.length)) || 1;
          const mv = Dex.moves.get(moveId);
          const simMv = SimDex.moves.get(moveId);
          if (
            mv &&
            mv.exists &&
            simMv &&
            simMv.exists &&
            simMv.gen <= 9 &&
            !simMv.isZ &&
            !simMv.isMax &&
            (!mv.isNonstandard || mv.isNonstandard === 'Past')
          ) {
            entries.push([lvl, mv.id]);
            break;
          }
        }
      }
    }
    if (entries.length >= 2) {
      return entries.sort((a, b) => a[0] - b[0]);
    }
  }
  return [];
}

async function extractLearnsets() {
  const allSpecies = Dex.species.all().filter(isCanonicalDexSpecies);
  const rawMap = new Map();

  for (const sp of allSpecies) {
    let ls = await Dex.learnsets.get(sp.id);
    if ((!ls || !ls.learnset) && sp.baseSpecies && sp.baseSpecies !== sp.name) {
      ls = await Dex.learnsets.get(toShowdownId(sp.baseSpecies));
    }
    rawMap.set(sp.id, extractBestGenLevelMoves(ls?.learnset));
  }

  // Merge prevo chain learnsets so stone/trade evolutions retain full level-up progression
  const result = {};
  for (const sp of allSpecies) {
    const chain = [];
    let cur = sp;
    const visited = new Set();
    while (cur && cur.exists && !visited.has(cur.id)) {
      visited.add(cur.id);
      chain.unshift(cur);
      cur = cur.prevo ? Dex.species.get(cur.prevo) : null;
    }

    const mergedByMove = new Map();
    for (const stageSp of chain) {
      const entries = rawMap.get(stageSp.id) || [];
      for (const [lvl, moveId] of entries) {
        // Prefer the current stage's learned level if > 1, else preserve prevo's learned level
        if (!mergedByMove.has(moveId) || lvl > 1) {
          mergedByMove.set(moveId, lvl);
        }
      }
    }

    const sorted = Array.from(mergedByMove.entries())
      .map(([moveId, lvl]) => [lvl, moveId])
      .sort((a, b) => a[0] - b[0]);

    if (sorted.length > 0) {
      result[sp.id] = sorted;
    }
  }

  return result;
}

const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const onlySet = onlyArg
  ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean))
  : null;
const want = (key) => !onlySet || onlySet.has(key);

console.log(`Extracting data from ${SOURCE_REPO} (${SOURCE_REF})...${onlySet ? ` [only=${[...onlySet].join(',')}]` : ''}`);

if (want('quests')) {
  const quests = extractQuests();
  fs.writeFileSync(path.join(OUT_DIR, 'quests.json'), JSON.stringify(quests, null, 2), 'utf8');
  console.log(`  quests.json: ${quests.length} entries`);
}
if (want('trainers')) {
  const trainers = extractTrainers();
  fs.writeFileSync(path.join(OUT_DIR, 'trainers.json'), JSON.stringify(trainers, null, 2), 'utf8');
  console.log(`  trainers.json: ${trainers.length} entries`);
}
if (want('variants')) {
  const pokedexVariants = extractPokedexVariants();
  fs.writeFileSync(path.join(OUT_DIR, 'pokedex_variants.json'), JSON.stringify(pokedexVariants, null, 2), 'utf8');
  console.log(`  pokedex_variants.json: ${pokedexVariants.length} entries (ROGUE_MODERN: ${pokedexVariants[0]?.speciesIds.length}, PALDEA_FULLDLC: ${pokedexVariants.find((v) => v.key === 'POKEDEX_VARIANT_PALDEA_FULLDLC')?.speciesIds.length})`);
}
if (want('zh')) {
  const zhDict = extractZhDictionary();
  fs.writeFileSync(path.join(OUT_DIR, 'zh_dict.json'), JSON.stringify(zhDict), 'utf8');
  console.log(`  zh_dict.json: ${Object.keys(zhDict.species).length} species, ${Object.keys(zhDict.moves).length} moves, ${Object.keys(zhDict.abilities).length} abilities`);
}
if (want('learnsets')) {
  const learnsets = await extractLearnsets();
  fs.writeFileSync(path.join(OUT_DIR, 'learnsets.json'), JSON.stringify(learnsets), 'utf8');
  console.log(`  learnsets.json: ${Object.keys(learnsets).length} species level-up tables`);
}
console.log(`Done!`);
