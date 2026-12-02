import { beforeEach, expect, test } from 'vitest';
import { emitEvent, witnessesOf } from './events';
import { mkNpc, mkWorld } from './test-helpers';
import type { World } from './types';

let w: World;
const npc = (id: string) => w.npcs[id];
const base = { kind: 'insulto', actorId: 'a', targetId: 'b', pos: { x: 10, y: 10 }, importance: 5, description: 'A insultou B' } as const;

beforeEach(() => {
  w = mkWorld([
    mkNpc({ id: 'a', pos: { x: 10, y: 10 } }),
    mkNpc({ id: 'b', pos: { x: 11, y: 10 } }),
    mkNpc({ id: 'c', pos: { x: 12, y: 10 } }),
    mkNpc({ id: 'd', pos: { x: 15, y: 10 } }),
    mkNpc({ id: 'e', pos: { x: 20, y: 10 } }),
  ]);
});

test('público: até 6 tiles', () => {
  const e = emitEvent(w, { ...base, visibility: 'publico' });
  expect(witnessesOf(w, e).sort()).toEqual(['c', 'd']);
  expect(npc('e').memories).toHaveLength(0);
});

test('discreto: até 3 tiles', () => {
  const e = emitEvent(w, { ...base, visibility: 'discreto' });
  expect(witnessesOf(w, e)).toEqual(['c']);
  expect(npc('d').memories).toHaveLength(0);
});

test('secreto: só participantes', () => {
  const e = emitEvent(w, { ...base, visibility: 'secreto' });
  expect(witnessesOf(w, e)).toEqual([]);
  expect(npc('a').memories.at(-1)?.source).toBe('vivido');
  expect(npc('b').memories).toHaveLength(1);
  expect(npc('c').memories).toHaveLength(0);
});

test('testemunha recebe "Vi:" com importância -1', () => {
  emitEvent(w, { ...base, visibility: 'publico' });
  expect(npc('c').memories.at(-1)).toMatchObject({ text: 'Vi: A insultou B', importance: 4, source: 'visto' });
});

test('mortos não testemunham', () => {
  npc('c').alive = false;
  const e = emitEvent(w, { ...base, visibility: 'publico' });
  expect(witnessesOf(w, e)).not.toContain('c');
  expect(npc('c').memories).toHaveLength(0);
});

test('evento recebe id, horário e fica no histórico (máx. 1000)', () => {
  const e = emitEvent(w, { ...base, visibility: 'secreto' });
  expect(e.id).toBeTruthy();
  expect(e.timeMin).toBe(360);
  for (let i = 0; i < 1005; i++) emitEvent(w, { ...base, visibility: 'secreto' });
  expect(w.events).toHaveLength(1000);
});
