// Read-only projections from ordinary UI actions. Source identifiers stay in
// WeakMaps so a saved result or a failed assertion cannot expose them.
import { tag } from './harness.mjs';

const stats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const natures = new Set([
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
]);
const uid = new WeakMap();
const id = value => typeof value === 'string' && value.length > 0 ? value : null;
const same = (a,b) => Boolean(a && b && uid.get(a) && uid.get(a) === uid.get(b));
const exact = (a,b) => Boolean(a && b && a.species === b.species && a.nature === b.nature &&
  a.shiny === b.shiny && stats.every(k => a.ivs[k] === b.ivs[k]));
const unchanged = (a,b) => same(a,b) && exact(a,b);
const rebuilt = (a,b) => exact(a,b) && !same(a,b);

export function individual(mon) {
  if (!id(mon?.uid) || !id(mon.speciesId) || !/^[a-z0-9-]{1,48}$/i.test(mon.speciesId) ||
      !natures.has(mon.nature) || typeof mon.shiny !== 'boolean' ||
      !stats.every(k => Number.isInteger(mon.ivs?.[k]) && mon.ivs[k] >= 0 && mon.ivs[k] <= 31)) return null;
  const result = {
    identity:tag(mon.uid), species:mon.speciesId, nature:mon.nature, shiny:mon.shiny,
    ivs:Object.fromEntries(stats.map(k => [k,mon.ivs[k]])),
  };
  uid.set(result,mon.uid);
  return result;
}

function find(pool, key) {
  if (!id(key) || !Array.isArray(pool)) return null;
  const matches = pool.filter(m => m.uid === key);
  return matches.length === 1 ? individual(matches[0]) : null;
}

// A capture can go to the safari pool without joining the active team. Do not
// infer origin from party position, species or an aggregate IV total.
export function captureTrace(caughtMon, previous, confirmed) {
  const before = previous?.safariWildPool, after = confirmed?.safariWildPool;
  const additions = Array.isArray(before) && Array.isArray(after)
    ? after.filter(m => !before.some(old => old.uid === m.uid)) : [];
  const battle = individual(caughtMon);
  const wild = additions.length === 1 ? individual(additions[0]) : null;
  return { battle, additions:additions.length, wild, rebuiltInPool:rebuilt(battle,wild) };
}

export function confirmPool(record, profile) {
  for (const { capture } of record.battles) {
    if (!capture?.wild) continue;
    capture.reloaded = find(profile.safariWildPool,uid.get(capture.wild));
    capture.persisted = unchanged(capture.wild,capture.reloaded);
  }
}

export function intakeTrace(attempts, targetUid, before, caught) {
  const target = find(before?.safariWildPool,targetUid);
  const origins = attempts.flatMap(a => a.battles.flatMap((b,i) =>
    same(b.capture?.wild,target) ? [{ run:a.run, battle:i+1, capture:b.capture }] : []));
  const origin = origins.length === 1 ? origins[0] : null;
  const removed = Boolean(target && Array.isArray(caught.profile?.safariWildPool) &&
    !caught.profile.safariWildPool.some(m => m.uid === targetUid));
  const receipt = individual(caught.caughtRecord);
  const pc = find(caught.profile?.safariMons,uid.get(receipt));
  return {
    origin, target, removed, receipt, pc,
    fromAdventure:Boolean(origin?.capture.rebuiltInPool && origin.capture.persisted &&
      unchanged(origin.capture.reloaded,target)),
    rebuiltInPc:removed && rebuilt(target,receipt) && unchanged(receipt,pc),
  };
}

export function selectedTrace(trace, requested, profile) {
  trace.selected = find(profile.safariMons,profile.preferredStarterUid);
  trace.requestedSelection = tag(id(requested?.uid));
  trace.selectionConfirmed = Boolean(trace.selected && requested?.uid === uid.get(trace.selected) &&
    requested?.speciesId === trace.selected.species && unchanged(trace.pc,trace.selected));
}

export function launchedTrace(trace, requested, profile, starter) {
  trace.atLaunch = find(profile.safariMons,requested?.starterUid);
  trace.requestedStarter = tag(id(requested?.starterUid));
  trace.starter = individual(starter);
  trace.rebuiltAsStarter = Boolean(trace.atLaunch && requested?.isTemporaryRandomStarter === false &&
    requested.starterSpeciesId === trace.atLaunch.species &&
    profile.preferredStarterUid === requested.starterUid &&
    unchanged(trace.selected,trace.atLaunch) && rebuilt(trace.atLaunch,trace.starter));
  trace.verified = Boolean(trace.fromAdventure && trace.rebuiltInPc &&
    trace.selectionConfirmed && trace.rebuiltAsStarter);
}
