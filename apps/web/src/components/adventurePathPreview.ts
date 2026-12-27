import { getWildCountCharmDelta } from '@rogue/core';
import type { AdventureNode, RunState } from '@rogue/shared';

function reachableFrom(nodes: ReadonlyMap<string, AdventureNode>, starts: Iterable<string>) {
  const reachable = new Set(starts);
  // Set iteration visits newly added exits once, including paths that merge again.
  for (const id of reachable) {
    for (const nextId of nodes.get(id)?.nextIds ?? []) {
      if (nodes.has(nextId)) reachable.add(nextId);
    }
  }
  return reachable;
}

export function getPathPreview(
  nodes: ReadonlyMap<string, AdventureNode>,
  selectableNodeIds: readonly string[],
  selectedId?: string,
) {
  const choices = new Set(selectableNodeIds.filter(id => nodes.has(id)));
  const hasFork = choices.size > 1;
  const reachableFutureIds = reachableFrom(nodes, choices);
  const previewIds = hasFork && selectedId && choices.has(selectedId) ? reachableFrom(nodes, [selectedId]) : null;
  // At a fork even a repeated tap is only a preview. The bottom action commits it.
  const entersOnTap = (node: AdventureNode) =>
    !hasFork && choices.has(node.id) && (node.roomType === 'PASS' || node.id === selectedId);
  return { hasFork, reachableFutureIds, previewIds, entersOnTap };
}

// The route generator can discard duplicate encounters. Only promise its upper bound.
export function routePreviewText(run: Pick<RunState, 'activeCharms' | 'activeCurses'>, difficulty = 'AVERAGE') {
  const base = difficulty === 'TOUGH' ? 6 : difficulty === 'AVERAGE' ? 5 : 4;
  const delta = getWildCountCharmDelta(run.activeCharms, run.activeCurses);
  const limit = Math.max(2, Math.min(6, base + delta));
  const trainers = difficulty === 'CALM' ? 1 : 2;
  return `最多 ${limit} 处野生点 · ${trainers} 名训练家`;
}
