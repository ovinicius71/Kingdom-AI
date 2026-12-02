import type { ProviderId, TaskKind } from './types';

/** Tarefas que vão para a nuvem; o resto vai para o modelo local. */
export const CLOUD_KINDS: readonly TaskKind[] = ['king_chat', 'order', 'high_risk'];

export interface RouteState { mode: 'fake' | 'real'; localUp: boolean; cloudUp: boolean; budgetExceeded: boolean }

export function routeTask(kind: TaskKind, s: RouteState): ProviderId | null {
  if (s.mode === 'fake') return 'fake';
  const cloudOk = s.cloudUp && !s.budgetExceeded;
  if (CLOUD_KINDS.includes(kind)) return cloudOk ? 'cloud' : s.localUp ? 'local' : null;
  return s.localUp ? 'local' : cloudOk ? 'cloud' : null;
}
