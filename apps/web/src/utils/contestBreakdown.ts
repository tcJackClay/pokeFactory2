import { getTypeZh } from '@rogue/assets/client';
import { getEffectiveSpeciesBaseStats, getEffectiveSpeciesTypes } from '@rogue/battle-adapter/battle';
import type { CatchingContestData, ContestScore } from '@rogue/shared';

const labels = { hp: 'HP', atk: '物攻', def: '防御', spa: '特攻', spd: '特防', spe: '速度' };

// Reconstruct only the already judged catch. If a prior version used a different
// formula or data, keep its displayed total instead of inventing a breakdown.
export function contestBreakdown(data: CatchingContestData, result?: ContestScore, patchMode = false) {
  if (result?.outcome !== 'CAUGHT' || !result.caughtMon) return null;
  const found = data.candidates.find(c => c.mon.speciesId === result.speciesId);
  if (!found || result.caughtMon.speciesId !== found.mon.speciesId) return null;
  const { mon } = found;
  const stat = data.scoringStat ?? 'spe';
  const name = data.scoringStatZh || labels[stat];
  const base = getEffectiveSpeciesBaseStats(mon.speciesId, patchMode);
  if (!base) return null;
  const bst = base.hp + base.atk + base.def + base.spa + base.spd + base.spe;
  const iv = mon.ivs[stat] ?? 15;
  const typeMatch = getEffectiveSpeciesTypes(mon.speciesId, patchMode).includes(data.themeType);
  const rows = [
    { label: `${name}种族值 ${base[stat]} × 2.5`, value: base[stat] * 2.5 },
    { label: `种族值合计 ${bst} × 0.4`, value: Number((bst * 0.4).toFixed(1)) },
    { label: `${name}个体值 ${iv} × 2`, value: iv * 2 },
    { label: typeMatch ? `${getTypeZh(data.themeType)}系符合主题` : '未符合主题', value: typeMatch ? 65 : 0 },
  ];
  if (mon.shiny) rows.push({ label: '异色加分', value: 90 });
  const raw = rows.reduce((sum, row) => sum + row.value, 0);
  if (Math.round(raw) !== result.totalScore) return null;
  return {
    rows,
    rounded: !Number.isInteger(raw),
    withoutTheme: typeMatch ? result.totalScore - 65 : null,
  };
}
