import { beforeEach, expect, test } from 'vitest';
import { getRelation } from '../relations';
import type { World } from '../types';
import { createWorld } from '../world';
import { canRomance, FEMALE_NAMES, isAdult, MALE_NAMES } from './people';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

test('sexo das mentes e do povo (o primeiro nome bate com o sexo)', () => {
  for (const id of ['capitao_guarda', 'espia_mor', 'padeira', 'filha_rei']) expect(w.npcs[id].sexo, id).toBe('f');
  for (const id of ['chanceler', 'aldric', 'sacerdote', 'mestre_obras', 'ferreiro', 'campones', 'nobre_ambicioso', 'irmao_rei']) expect(w.npcs[id].sexo, id).toBe('m');
  for (const n of Object.values(w.npcs).filter((n) => !n.mind)) {
    const first = n.name.split(' ')[0];
    expect((n.sexo === 'f' ? FEMALE_NAMES : MALE_NAMES).includes(first), n.name).toBe(true);
  }
});

test('o padre não namora; menor de 16 não é adulto', () => {
  expect(canRomance(w.npcs.sacerdote)).toBe(false);
  expect(canRomance(w.npcs.padeira)).toBe(true);
  expect(isAdult({ ...w.npcs.padeira, age: 15 })).toBe(false);
});

test('o reino começa com 4 casais do povo, morando juntos', () => {
  const casados = w.couples.filter((c) => c.estado === 'casados');
  expect(casados).toHaveLength(4);
  for (const c of casados) {
    const [a, b] = [w.npcs[c.aId], w.npcs[c.bId]];
    expect(a.mind ?? b.mind).toBeNull();
    expect(a.sexo).not.toBe(b.sexo);
    expect(isAdult(a) && isAdult(b)).toBe(true);
    expect(a.home).toBe(b.home);
  }
  expect(w.affairs).toEqual([]);
});

test('mentes adultas começam com uma atração leve entre si', () => {
  const minds = Object.values(w.npcs).filter((n) => n.mind && canRomance(n));
  let algum = false;
  for (const a of minds)
    for (const b of minds) {
      if (a === b) continue;
      const r = getRelation(a, b.id).romance;
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(20);
      if (r > 0) algum = true;
    }
  expect(algum).toBe(true);
  expect(getRelation(w.npcs.sacerdote, 'padeira').romance).toBe(0);
});
