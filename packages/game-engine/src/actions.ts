import { getAchievementById, planPcDuplicateCleanup } from '@rogue/core';
import {
  ACTION_CHECK,
  ACTION_ID,
  ACTION_ROUTES,
  EMPTY_RUN,
  actionRoute,
  count,
  textId,
  type ActionOutcome,
  type ActionPath,
  type ActionRoute,
} from '@rogue/shared';
import { sha256Hex } from './cryptoCompat.js';
import type { LocalApp, LocalReply, LocalRequest, RouteGeneric } from './router.js';
import { ROUTE_REROLL, requireSync, validRerollSpot, type LocalProfileStore } from './storage.js';

type Json = Record<string, unknown>;
type Reply = { status: number; json: Json; revision?: string; key?: string };
const message = '操作状态已变化，请重新读取进度。';

function object(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function error(status: number, reason: string, code?: string): Reply {
  return { status, json: { error: reason, ...(code && { code }) } };
}

function send(reply: LocalReply, result: Reply) {
  if (result.key) reply.header('X-Action-Id', result.key);
  if (result.revision) reply.header('X-Action-Revision', result.revision);
  return reply.code(result.status).send(result.json);
}

function digest(value: unknown): string {
  const ordered = JSON.stringify(value, (_key, v: unknown) =>
    object(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v
  );
  return sha256Hex(ordered);
}

function isSet(actual: unknown, expected: string[]) {
  if (
    !Array.isArray(actual) ||
    actual.length !== expected.length ||
    actual.some((x) => typeof x !== 'string') ||
    new Set(actual).size !== expected.length
  ) {
    return false;
  }
  const sorted = [...expected].sort();
  return [...actual].sort().every((x, i) => x === sorted[i]);
}

class Rejection extends Error {
  constructor(readonly status: number, readonly body: Json) {
    super(String(body.error));
  }
}

export const domainReply = {
  code(status: number) {
    return {
      send(body: Json): never {
        throw new Rejection(status, body);
      },
    };
  },
};

function verifySelection(store: LocalProfileStore, owner: string, name: string, body: Json) {
  if (name !== 'profile/pc-cleanup-duplicates' && name !== 'achievements/claim-all') return;
  const expected = body.actionExpected;
  const profile = store.get(owner)!;
  if (object(expected)) {
    if (name === 'profile/pc-cleanup-duplicates') {
      const plan = planPcDuplicateCleanup(profile);
      if (isSet(expected.removeUids, plan.removeUids) && expected.refundMoney === plan.refundMoney) return;
    } else {
      const claimed = new Set(profile.claimedQuests);
      const eligible = profile.completedQuests.filter((id) => !claimed.has(id) && Boolean(getAchievementById(id)));
      if (isSet(expected.questIds, eligible)) return;
    }
  }
  throw new Rejection(409, { error: '确认时的对象已变化，请重新读取进度后再确认。' });
}

function authorized(store: LocalProfileStore, req: LocalRequest, owner: string, legacy: boolean) {
  if (!owner) return error(400, '缺少档案标识');
  if (!store.hasProfile(owner)) return error(404, 'Profile not found');
  const token = req.headers['x-profile-token'];
  if (!(legacy && !store.hasToken(owner)) && !store.verifyToken(owner, typeof token === 'string' ? token : undefined)) {
    return error(401, '身份凭证无效，请刷新页面或重新导入存档');
  }
}

function marked(result: Reply, key: string, revision: string, outcome?: ActionOutcome): Reply {
  return {
    ...result,
    key,
    revision,
    json: outcome ? { ...result.json, outcome } : result.json,
  };
}

function check(store: LocalProfileStore, req: LocalRequest, owner: string): Reply {
  const auth = authorized(store, req, owner, false);
  if (auth) return auth;
  const body = req.body;
  if (
    !object(body) ||
    Object.keys(body).length !== 2 ||
    typeof body.action !== 'string' ||
    !ACTION_ROUTES.some((a) => a.name === body.action) ||
    typeof body.actionId !== 'string' ||
    !ACTION_ID.test(body.actionId) ||
    req.headers['x-action-id'] !== undefined ||
    req.headers['x-run-id'] !== undefined ||
    req.headers['x-action-revision'] !== undefined
  ) {
    return error(400, '无法识别待核对的操作');
  }
  const { actionId: key, action } = body;
  const ledger = store.actions;
  const existing = ledger.find(owner, key);
  const revision = ledger.revision(owner);
  if (existing && existing.action !== action) return marked(error(409, message, 'ACTION_CONFLICT'), key, revision);
  if (existing) {
    const json = existing.result_code ? { resultCode: existing.result_code } : {};
    return marked({ status: 200, json }, key, revision, existing.outcome);
  }
  if (!key.startsWith(revision + '.')) return marked({ status: 200, json: {} }, key, revision, 'STALE');
  const next = ledger.record(owner, key, action, null, 'CANCELLED');
  return marked({ status: 200, json: {} }, key, next, 'CANCELLED');
}

function execute(
  store: LocalProfileStore,
  req: LocalRequest,
  route: ActionRoute,
  legacy: boolean,
  apply: () => object & { then?: never },
  localMode = false
): Reply {
  const params = req.params as Json;
  const body = req.body ?? {};
  if (!object(body) || req.body === null) return error(400, '无效的请求参数');
  const subject = route.hasId ? (params.id ?? params.profileId) : body.profileId;
  if (typeof subject !== 'string' || !subject || ('profileId' in body && body.profileId !== subject)) {
    return error(400, '档案不一致');
  }
  const auth = authorized(store, req, subject, legacy);
  if (auth) return auth;
  if (req.headers['x-action-revision'] !== undefined) return error(400, '请求不能携带响应版本头');
  const ledger = store.actions;
  const key = req.headers['x-action-id'];
  const runId = req.headers['x-run-id'];
  if (legacy) {
    if (
      !localMode && (
        key !== undefined ||
        runId !== undefined ||
        route.legacy === 'update' ||
        (route.legacy === 'free' && Boolean(body.paid))
      )
    ) {
      return error(409, '页面版本已更新，请刷新后核对已保存进度', 'ACTION_UPDATE_REQUIRED');
    }
    try {
      const result = ledger.business(() => {
        if (localMode && body.actionExpected !== undefined) {
          verifySelection(store, subject, route.name, body);
        }
        return apply();
      }) as Json;
      if (localMode && route.name === ROUTE_REROLL) {
        const activeRun = store.getActiveRun(subject);
        const { run, newSpot } = result;
        if (
          activeRun &&
          object(run) &&
          run.profileId === subject &&
          run.id === activeRun.id &&
          activeRun.activeNodeId &&
          textId(body.targetType) &&
          count(run.routeRerollCount) &&
          validRerollSpot(newSpot, run.routeRerollCount)
        ) {
          const syntheticKey = `${ledger.revision(subject)}.${sha256Hex(`${activeRun.id}:${activeRun.stage}:${activeRun.activeNodeId}:${run.routeRerollCount}`).slice(0, 32)}`;
          const next = ledger.record(subject, syntheticKey, route.name, null, 'APPLIED');
          ledger.saveRouteReroll(subject, syntheticKey, {
            runId: activeRun.id,
            stage: activeRun.stage,
            nodeId: activeRun.activeNodeId,
            rollCount: run.routeRerollCount,
            targetType: body.targetType,
            newSpot,
          });
          return { status: 200, json: { ...result }, revision: next };
        }
      }
      return { status: 200, json: { ...result }, revision: ledger.advance(subject) };
    } catch (e) {
      if (e instanceof Rejection) return { status: e.status, json: e.body };
      throw e;
    }
  }
  const inRun = route.name.startsWith('runs/');
  if (
    typeof key !== 'string' ||
    !ACTION_ID.test(key) ||
    (inRun ? typeof runId !== 'string' || !runId || runId.includes(',') : runId !== undefined)
  ) {
    return error(400, '无效的操作标识');
  }
  const hash = digest([route.name, subject, key, runId ?? null, body]);
  const existing = ledger.find(subject, key);
  const revision = ledger.revision(subject);
  if (existing) {
    if (existing.action !== route.name || (existing.request_hash !== null && existing.request_hash !== hash)) {
      return marked(error(409, message, 'ACTION_CONFLICT'), key, revision);
    }
    return marked(error(409, message, 'ACTION_REPLAY'), key, revision, existing.outcome);
  }
  const current = inRun ? store.getActiveRun(subject) : null;
  if (
    !key.startsWith(revision + '.') ||
    (inRun && (current ? current.profileId !== subject || current.id !== runId : runId !== EMPTY_RUN || route.name !== 'runs/start'))
  ) {
    return marked(error(409, message, 'ACTION_STALE'), key, revision, 'STALE');
  }

  let result: Json;
  try {
    result = ledger.business(() => {
      verifySelection(store, subject, route.name, body);
      const value = apply();
      if (!object(value) || typeof (value as { then?: unknown }).then === 'function') {
        throw new TypeError('Expected a synchronous action result');
      }
      return value;
    });
  } catch (e) {
    if (!(e instanceof Rejection) || e.status < 400 || e.status >= 500 || typeof e.body.error !== 'string') throw e;
    const next = ledger.record(subject, key, route.name, hash, 'REJECTED');
    return marked({ status: e.status, json: { ...e.body, code: 'ACTION_REJECTED' } }, key, next, 'REJECTED');
  }
  if (result.profile !== undefined) {
    if (!object(result.profile) || result.profile.id !== subject) throw new Error('Invalid action subject');
    const committed = store.get(subject);
    if (!committed) throw new Error('Missing saved profile');
    result = { ...result, profile: committed };
  }
  const resultCode =
    route.name === 'profile/safari/throw' && typeof result.result === 'string' ? result.result : undefined;
  const next = ledger.record(subject, key, route.name, hash, 'APPLIED', resultCode);
  if (route.name === ROUTE_REROLL) {
    const { run, newSpot } = result;
    if (
      !current ||
      !object(run) ||
      run.profileId !== subject ||
      run.id !== current.id ||
      run.stage !== current.stage ||
      !current.activeNodeId ||
      run.activeNodeId !== current.activeNodeId ||
      body.nodeId !== current.activeNodeId ||
      !textId(body.targetType) ||
      !count(run.routeRerollCount) ||
      run.routeRerollCount !== (current.routeRerollCount ?? 0) + 1 ||
      !validRerollSpot(newSpot, run.routeRerollCount)
    ) {
      throw new Error('Invalid paid route reroll result');
    }
    ledger.saveRouteReroll(subject, key, {
      runId: current.id,
      stage: current.stage,
      nodeId: current.activeNodeId,
      rollCount: run.routeRerollCount,
      targetType: body.targetType,
      newSpot,
    });
  }
  return marked({ status: 200, json: result }, key, next, 'APPLIED');
}

export function registerActions(app: LocalApp, store: LocalProfileStore, localMode = false) {
  app.post<{ Params: { id: string } }>(ACTION_CHECK, (req, reply) =>
    send(reply, store.runInTransaction(() => check(store, req, req.params.id)))
  );
  return function protectedPost<T extends RouteGeneric>(
    path: ActionPath,
    handler: (req: Pick<LocalRequest<T>, 'params' | 'body'>, reply: typeof domainReply) => object & { then?: never }
  ) {
    requireSync(handler);
    const route = actionRoute(path)!;
    for (const target of [route.path, route.once]) {
      app.post<{ Params: T['Params']; Body: T['Body'] }>(target, (req, reply) => {
        const result = store.runInTransaction(() =>
          execute(store, req, route, target === route.path, () => handler(req, domainReply), localMode)
        );
        send(reply, result);
      });
    }
  };
}
