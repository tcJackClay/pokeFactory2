// Both sides opt in by exact template. Unknown endpoints never acquire the
// privileges of a profile endpoint by adding or removing a path segment.
export const ACTION_PROTOCOL = 1;
export const ACTION_REVISION = /^[a-f0-9]{32}$/;
export const ACTION_ID = /^[a-f0-9]{32}\.[a-f0-9]{32}$/;
export const EMPTY_RUN = 'none';
export const ACTION_CHECK = '/api/profile/:id/once/action-check';

const templates = {
  '/api/profile/:id/safari/buy-item': 'update',
  '/api/profile/:id/safari/refresh-field': 'free',
  '/api/profile/:id/safari/throw': 'update',
  '/api/profile/:id/hub-mart/buy': 'update',
  '/api/profile/:id/town/buy-berry': 'update',
  '/api/profile/:id/bakery/bake': 'update',
  '/api/profile/:id/town/exchange-supplies': 'update',
  '/api/profile/:id/town/unique-lab/refresh': 'update',
  '/api/profile/:id/town/unique-lab/lock': 'update',
  '/api/profile/:id/town/cultivate': 'update',
  '/api/profile/:id/partner/change-form': 'update',
  '/api/profile/:id/town/dojo-learn': 'update',
  '/api/profile/:id/town/breeder-order': 'update',
  '/api/profile/:id/pc-release': 'keep',
  '/api/profile/:id/pc-cleanup-duplicates': 'update',
  '/api/achievements/claim': 'keep',
  '/api/achievements/claim-all': 'update',
  '/api/runs/start': 'update',
  '/api/runs/:profileId/abandon': 'update',
  '/api/runs/:profileId/enter-node': 'update',
  '/api/runs/:profileId/sync-route-step': 'update',
  '/api/runs/:profileId/complete-node': 'update',
  '/api/runs/:profileId/catching-contest-submit': 'keep',
  '/api/runs/:profileId/catching-contest-throw': 'update',
  '/api/runs/:profileId/victory-lap': 'update',
  '/api/runs/:profileId/victory-lap/report': 'update',
  '/api/runs/:profileId/release-mon': 'update',
  '/api/runs/:profileId/shop-buy': 'update',
  '/api/runs/:profileId/reststop-randoman-trade': 'update',
  '/api/runs/:profileId/honey-tree-bait': 'update',
  '/api/runs/:profileId/gameshow-answer': 'update',
  '/api/runs/:profileId/sign-buy-intel': 'update',
  '/api/runs/:profileId/boss-prep-heal': 'update',
  '/api/runs/:profileId/sync-level': 'update',
  '/api/runs/:profileId/courier-order': 'update',
  '/api/runs/:profileId/daycare-phone': 'update',
  '/api/runs/:profileId/tutor-move': 'update',
  '/api/runs/:profileId/route-reroll-wild': 'update',
} as const;

export type ActionPath = keyof typeof templates;
export type ActionOutcome = 'APPLIED' | 'REJECTED' | 'CANCELLED' | 'STALE';

export const ACTION_ROUTES = (Object.keys(templates) as ActionPath[]).map(path => {
  const parts = path.split('/');
  const hasId = parts[3].startsWith(':');
  const index = hasId ? 4 : 3;
  const name = [parts[2], ...parts.slice(index)].join('/');
  const once = [...parts.slice(0, index), 'once', ...parts.slice(index)].join('/');
  return { path, once, name, hasId, legacy: templates[path] };
});
export type ActionRoute = (typeof ACTION_ROUTES)[number];

const byPath = new Map<string, ActionRoute>(ACTION_ROUTES.map(row => [row.path, row]));
export const actionRoute = (template: string) => byPath.get(template);

export function resolveAction(pathname: string) {
  let route = byPath.get(pathname);
  if (route && !route.hasId) return { route, url: route.once };
  const parts = pathname.split('/');
  if (parts[0] || parts[1] !== 'api' || !parts[3] || !['profile', 'runs'].includes(parts[2])) return;
  const id = parts[3];
  parts[3] = parts[2] === 'profile' ? ':id' : ':profileId';
  route = byPath.get(parts.join('/'));
  if (route) return { route, profileId: decodeURIComponent(id), url: route.once.replace(parts[3], () => id) };
}
