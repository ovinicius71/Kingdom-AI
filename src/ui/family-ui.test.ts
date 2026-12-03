import { beforeEach, expect, test } from 'vitest';
import { createChild } from '../sim/family/births';
import { marry, startAffair } from '../sim/family/couples';
import { successionLine } from '../sim/regicide/attack';
import type { World } from '../sim/types';
import { createWorld } from '../sim/world';
import { subjectView } from './kingdom-panel';
import { familiesView } from './observer-panel';
import { peopleMenuView } from './people-menu';

let w: World;
beforeEach(() => {
  w = createWorld(1);
  marry(w, w.npcs.ferreiro, w.npcs.padeira, { arranjado: false });
});

test('a ficha mostra cônjuge e filhos, mas não o caso nem o pai verdadeiro', () => {
  const f = createChild(w, w.npcs.padeira, 'ferreiro', 'aldric');
  startAffair(w, w.npcs.padeira, w.npcs.aldric);
  const v = subjectView(w, 'padeira');
  expect(v.conjuge).toBe(w.npcs.ferreiro.name);
  expect(v.filhos).toEqual([f.name]);
  expect(JSON.stringify(v)).not.toContain(w.npcs.aldric.name);
  expect(subjectView(w, 'sacerdote').podeArranjar).toBe(false);
  expect(subjectView(w, f.id).podeArranjar).toBe(false);
  expect(subjectView(w, 'padeira').podeArranjar).toBe(false); // já casada
  expect(subjectView(w, 'mestre_obras').podeArranjar).toBe(true);
});

test('o observador mostra a verdade: casos, pai verdadeiro e a linha de sucessão', () => {
  const f = createChild(w, w.npcs.padeira, 'ferreiro', 'aldric');
  startAffair(w, w.npcs.padeira, w.npcs.aldric);
  w.npcs.espia_mor.gravidaAteMin = 1e9;
  w.npcs.espia_mor.gravidaDeId = 'aldric';
  const v = familiesView(w);
  expect(v.casais.some((c) => c.includes(w.npcs.ferreiro.name) && c.includes(w.npcs.padeira.name))).toBe(true);
  expect(v.casos.some((c) => c.includes(w.npcs.aldric.name))).toBe(true);
  expect(v.filhos.some((c) => c.includes(f.name) && c.includes(`pai verdadeiro: ${w.npcs.aldric.name}`))).toBe(true);
  expect(v.gravidas.some((g) => g.includes(w.npcs.espia_mor.name) && g.includes(w.npcs.aldric.name))).toBe(true);
  expect(v.sucessao).toEqual(successionLine(w).map((n) => n.name));
});

test('o menu acha casados, grávidas e crianças', () => {
  const f = createChild(w, w.npcs.padeira, 'ferreiro', 'ferreiro');
  w.npcs.padeira.gravidaAteMin = 1e9;
  const ids = (q: string) => peopleMenuView(w, 'telhados', { busca: q, todos: true }).map((r) => r.id);
  expect(ids('grávida')).toContain('padeira');
  expect(ids('criança')).toContain(f.id);
  expect(ids('casado')).toContain('ferreiro');
});
