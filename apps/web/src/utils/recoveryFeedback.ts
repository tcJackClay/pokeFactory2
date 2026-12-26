import type { RunState } from '@rogue/shared';

type RecoveryOptions = Pick<RunState, 'healingFlaskEnabled' | 'enabledGimmicks'>;

export const flaskAction = '使用疗伤水壶恢复未倒下的队员';
export const livingPartyRestored = '未倒下的队员已完全恢复';

export function rivalWinMessage(name: string, run: RecoveryOptions) {
  const recovery = run.healingFlaskEnabled ? '未倒下的队员回复一半 HP' : livingPartyRestored;
  const charge = run.enabledGimmicks?.length ? ' · 获得星愿充能核 ×1' : '';
  return `击败 ${name} · 出口解封 · ${recovery}${charge}`;
}

export function nurseMessage(run: Pick<RunState, 'healingFlaskEnabled'>) {
  return run.healingFlaskEnabled ? '全队已恢复，水壶已补满' : '全队已恢复';
}
