import type { RunState } from '@rogue/shared';
import { DUAL_EVO_TO_HELD_ITEM_ID, getCharacterCardById } from '@rogue/core';
import { evolveRogueMon, getEffectiveSpeciesBst } from '@rogue/battle-adapter/battle';

type Member = RunState['party'][number];

// Use the same ability slot, patch data and battle forms as the trainer battle check.
// Preview only the selected branch. The actual party and supplies must stay untouched.
export function trialEvolutionWarning(run: RunState, member: Member, target: string, evoItem?: string) {
  if (run.status !== 'ACTIVE' || run.victoryLap?.active || !run.equippedCardId ||
      getCharacterCardById(run.equippedCardId).leaderboardContract !== 'low_bst' ||
      (run.stats.maxMonBstUsed ?? 0) > 450) return null;
  const patch = !!run.patchMode;
  const bst = (m: Member) => getEffectiveSpeciesBst(m.speciesId, m.item, m.ability, patch);
  const before = bst(member);
  if (!before || before > 450) return null;
  const preview = structuredClone(member);
  if (!evolveRogueMon(preview, target, !!evoItem, evoItem, patch)) return null;
  const dual = evoItem && DUAL_EVO_TO_HELD_ITEM_ID[evoItem];
  if (dual && !run.bag.evoItems?.[evoItem!] && !run.bag.heldItems?.[dual] &&
      member.item?.toLowerCase().replace(/[^a-z0-9]/g, '') === dual) {
    preview.item = '';
  }
  const after = bst(preview);
  return after > 450 ? `${before} → ${after}，超出试炼上限 450` : null;
}
