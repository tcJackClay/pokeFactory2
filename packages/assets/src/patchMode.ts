import rawPatchMode from '../data/patch_mode.json' with { type: 'json' };

export interface PatchModeEvoEntry {
  to: string;
  lvl?: number;
  item?: string;
  move?: string;
  friend?: 'day' | 'night' | 'any';
}

export interface PatchModeSpeciesEntry {
  /** Base stats tuple: [hp, atk, def, spa, spd, spe] */
  bs?: [number, number, number, number, number, number];
  /** Revised types (1 or 2) */
  t?: string[];
  /** Revised ability slots [slot0, slot1, hidden] */
  ab?: string[];
  /** Level-up merge mode: 'R' = REPLACE, 'M' = MERGE */
  lm?: 'R' | 'M';
  /** Revised level-up learnset entries: [level, moveId] */
  lu?: Array<[number, string]>;
  /** Additional tutor/TM move IDs (always merged) */
  tm?: string[];
  /** Revised evolution rules */
  ev?: PatchModeEvoEntry[];
}

export interface PatchModeMoveEntry {
  bp?: number;
  acc?: number | true;
  pp?: number;
  t?: string;
  cat?: 'Physical' | 'Special' | 'Status';
  prio?: number;
  sec?: number;
  /** Frostbite (special-attack Burn + 1/16 EoT chip, Ice immune) replaces Freeze */
  fb?: 1;
  /** Strip legacy hazard-setting or self-stat-drop secondary */
  noSec?: 1;
  /** Always critical hit */
  crit?: 1;
  /** 33% recoil */
  recoil33?: 1;
  /** Force target switch-out */
  forceSwitch?: 1;
  /** Replace secondary status */
  status?: 'par' | 'brn';
  /** 10% self Atk +1 on hit (Strength) */
  selfAtkUp?: 1;
  /** SpD -1 instead of -2 (Lumina Crash) */
  spdDrop1?: 1;
}

interface PatchModePayload {
  species: Record<string, PatchModeSpeciesEntry>;
  moves: Record<string, PatchModeMoveEntry>;
}

const PATCH_DATA = rawPatchMode as unknown as PatchModePayload;

export const PATCH_MODE_SPECIES: Readonly<Record<string, PatchModeSpeciesEntry>> = PATCH_DATA.species;
export const PATCH_MODE_MOVES: Readonly<Record<string, PatchModeMoveEntry>> = PATCH_DATA.moves;

export function getRawPatchModeSpecies(speciesId: string): PatchModeSpeciesEntry | undefined {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  return PATCH_MODE_SPECIES[key];
}

export function getRawPatchModeMove(moveId: string): PatchModeMoveEntry | undefined {
  const key = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  return PATCH_MODE_MOVES[key];
}
