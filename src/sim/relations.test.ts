import { expect, test } from 'vitest';
import { adjustRelation, describeRelation, getRelation } from './relations';
import { mkNpc } from './test-helpers';

test('adjustRelation limita', () => {
  const n = mkNpc();
  adjustRelation(n, 'b', { afinidade: 500, medo: -50 });
  expect(getRelation(n, 'b')).toMatchObject({ afinidade: 100, medo: 0, confianca: 30 });
  adjustRelation(n, 'b', { afinidade: -500, confianca: 500 });
  expect(getRelation(n, 'b')).toMatchObject({ afinidade: -100, confianca: 100 });
});

test('rei começa com medo 20', () => expect(getRelation(mkNpc(), 'rei').medo).toBe(20));

test('getRelation cria e persiste o padrão', () => {
  const n = mkNpc();
  getRelation(n, 'x').afinidade = 7;
  expect(getRelation(n, 'x').afinidade).toBe(7);
});

test('describeRelation inclui os números', () => {
  const t = describeRelation({ afinidade: 62, confianca: 25, medo: 0, romance: 0 });
  expect(t).toContain('62');
  expect(t).toContain('25');
});
