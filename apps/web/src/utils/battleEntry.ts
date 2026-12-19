import type { AdventureNode, RunBag, RunState } from '@rogue/shared';

/** A preflight warning, never a source of battle results. */
export function allFainted(party: readonly { currentHp: number }[] | undefined) {
  return !!party?.length && party.every(mon => mon?.currentHp === 0);
}

/** Never fall back to the player's own team when a rental response is incomplete. */
export function rentalRoster<T>(ordered: T[], offered?: T[]) {
  return ordered.length ? ordered : offered ?? [];
}

export function hasRevive(heals: RunBag['heals']) {
  return (heals.revive ?? 0) > 0 || (heals['max-revive'] ?? 0) > 0;
}

export function hasReachableNurse(
  run: Pick<RunState, 'activeNodeId' | 'completedNodeIds'> & {
    nodes: Pick<AdventureNode, 'id' | 'roomType' | 'subType'>[];
  },
  selectable: string[],
) {
  return run.nodes.some(node =>
    node.roomType === 'RESTSTOP' && (node.subType === 'DAYCARE' || node.subType === 'FULL') &&
    (!run.activeNodeId || run.activeNodeId === node.id) && !run.completedNodeIds.includes(node.id) &&
    selectable.includes(node.id));
}
