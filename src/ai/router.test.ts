import { expect, test } from 'vitest';
import { BudgetTracker } from './budget';
import { routeTask } from './router';
import type { TaskKind } from './types';

test.each([
  ['think', { localUp: true, cloudUp: true, budgetExceeded: false }, 'local'],
  ['think', { localUp: false, cloudUp: true, budgetExceeded: false }, 'cloud'],
  ['think', { localUp: false, cloudUp: true, budgetExceeded: true }, null],
  ['conversation', { localUp: true, cloudUp: true, budgetExceeded: false }, 'local'],
  ['summary', { localUp: false, cloudUp: false, budgetExceeded: false }, null],
  ['king_chat', { localUp: true, cloudUp: true, budgetExceeded: true }, 'local'],
  ['order', { localUp: true, cloudUp: true, budgetExceeded: false }, 'cloud'],
  ['high_risk', { localUp: true, cloudUp: false, budgetExceeded: false }, 'local'],
  ['order', { localUp: false, cloudUp: false, budgetExceeded: false }, null],
])('%s %o → %s', (k, s, exp) => expect(routeTask(k as TaskKind, { mode: 'real', ...s })).toBe(exp));

test('modo fake sempre usa o falso', () => {
  expect(routeTask('order', { mode: 'fake', localUp: false, cloudUp: false, budgetExceeded: true })).toBe('fake');
});

test('orçamento estoura no teto', () => {
  const b = new BudgetTracker(0.5);
  b.add(0.3);
  expect(b.exceeded).toBe(false);
  expect(b.spentUsd).toBeCloseTo(0.3);
  b.add(0.2);
  expect(b.exceeded).toBe(true);
});
