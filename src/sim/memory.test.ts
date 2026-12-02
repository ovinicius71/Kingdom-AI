import { expect, test } from 'vitest';
import { addMemory, needsSummary, pickForSummary, relevanceScore, selectRelevantMemories } from './memory';
import { mkNpc, mkWorld } from './test-helpers';

test('memória importante e antiga vence trivial recente', () => {
  const n = mkNpc({ mind: true });
  const w = mkWorld([n]);
  addMemory(w, n, { timeMin: 0, text: 'vi um assassinato', importance: 9, source: 'visto' });
  addMemory(w, n, { timeMin: 2000, text: 'comi pão', importance: 1, source: 'vivido' });
  expect(selectRelevantMemories(n, 2000, 1)[0].text).toBe('vi um assassinato');
});

test('relevanceScore = importância + bônus de recência', () => {
  expect(relevanceScore({ id: 'm', timeMin: 100, text: '', importance: 3, source: 'visto' }, 100)).toBeCloseTo(8);
  expect(relevanceScore({ id: 'm', timeMin: 0, text: '', importance: 3, source: 'visto' }, 720)).toBeCloseTo(3 + 5 / Math.E);
});

test('ids são únicos e vêm de world.nextId', () => {
  const n = mkNpc();
  const w = mkWorld([n]);
  const a = addMemory(w, n, { timeMin: 0, text: 'a', importance: 1, source: 'visto' });
  const b = addMemory(w, n, { timeMin: 0, text: 'b', importance: 1, source: 'visto' });
  expect(a.id).not.toBe(b.id);
  expect(w.nextId).toBe(3);
});

test('NPC de fundo descarta a menos importante acima de 20', () => {
  const n = mkNpc();
  const w = mkWorld([n]);
  for (let i = 0; i < 21; i++) addMemory(w, n, { timeMin: i, text: `m${i}`, importance: i === 0 ? 1 : 5, source: 'visto' });
  expect(n.memories).toHaveLength(20);
  expect(n.memories.find((m) => m.text === 'm0')).toBeUndefined();
});

test('NPC com mente não descarta (vai para resumo)', () => {
  const n = mkNpc({ mind: true });
  const w = mkWorld([n]);
  for (let i = 0; i < 25; i++) addMemory(w, n, { timeMin: i, text: `m${i}`, importance: 3, source: 'visto' });
  expect(n.memories).toHaveLength(25);
  expect(needsSummary(n)).toBe(false);
});

test('pickForSummary preserva importância >= 8', () => {
  const n = mkNpc({ mind: true });
  const w = mkWorld([n]);
  for (let i = 0; i < 41; i++) addMemory(w, n, { timeMin: i, text: `m${i}`, importance: i === 0 ? 9 : 3, source: 'visto' });
  expect(needsSummary(n)).toBe(true);
  const picked = pickForSummary(n);
  expect(picked).toHaveLength(20);
  expect(picked.some((m) => m.text === 'm0')).toBe(false);
  expect(picked[0].text).toBe('m1');
});
