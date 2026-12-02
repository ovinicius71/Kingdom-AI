import { beforeEach, expect, test } from 'vitest';
import type { World } from '../sim/types';
import { createWorld } from '../sim/world';
import { cachedMapGrid } from '../art/layout';
import { peopleMenuView } from './people-menu';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

test('por padrão: só quem tem mente e está vivo, com o lugar e se está escondido no modo telhados', () => {
  const f = w.npcs.ferreiro;
  f.pos = { x: w.map.locations[f.home].rect.x + 1.5, y: w.map.locations[f.home].rect.y + 1.5 };
  w.npcs.padeira.pos = { ...w.map.locations.praca.entry };
  w.npcs.aldric.alive = false;
  const a = peopleMenuView(w, 'telhados', { busca: '', todos: false });
  expect(a.every((p) => w.npcs[p.id].mind)).toBe(true);
  expect(a.find((p) => p.id === 'aldric')).toBeUndefined();
  expect(a.find((p) => p.id === 'ferreiro')).toMatchObject({ escondido: true });
  expect(a.find((p) => p.id === 'padeira')).toMatchObject({ onde: 'Praça', escondido: false });
  expect(peopleMenuView(w, 'corte', { busca: '', todos: false }).find((p) => p.id === 'ferreiro')!.escondido).toBe(false);
});

test('realeza e corte primeiro, depois os demais por nome; "todos" inclui o povo no fim', () => {
  const a = peopleMenuView(w, 'corte', { busca: '', todos: false });
  const idx = (id: string) => a.findIndex((p) => p.id === id);
  for (const nobre of ['irmao_rei', 'filha_rei', 'aldric', 'chanceler']) expect(idx(nobre), nobre).toBeLessThan(idx('ferreiro'));
  const todos = peopleMenuView(w, 'corte', { busca: '', todos: true });
  expect(todos.length).toBe(Object.values(w.npcs).filter((n) => n.alive).length);
  const firstCommoner = todos.findIndex((p) => !w.npcs[p.id].mind);
  expect(todos.slice(firstCommoner).every((p) => !w.npcs[p.id].mind)).toBe(true);
});

test('cargo do reino no lugar da profissão; povo sem "(profissão)" no nome', () => {
  const a = peopleMenuView(w, 'corte', { busca: '', todos: true });
  expect(a.find((p) => p.id === 'aldric')!.cargo).toContain('tesoureiro real');
  expect(a.find((p) => p.id === 'ferreiro')!.cargo).toBe('ferreiro');
  const povo = a.find((p) => !w.npcs[p.id].mind)!;
  expect(povo.nome).not.toContain('(');
  expect(povo.cargo).toBe(w.npcs[povo.id].role);
});

test('busca ignora acento e maiúsculas, e procura no nome, no cargo e no lugar', () => {
  const ids = (busca: string, todos = false) => peopleMenuView(w, 'corte', { busca, todos }).map((p) => p.id);
  expect(ids('tome')).toEqual(['ferreiro']);
  expect(ids('TOMÉ')).toEqual(['ferreiro']);
  expect(ids('tesoureiro')).toContain('aldric');
  w.npcs.padeira.pos = { ...w.map.locations.praca.entry };
  expect(ids('praca')).toContain('padeira');
  expect(ids('soldado', true).length).toBeGreaterThan(0);
  expect(ids('   ')).toHaveLength(peopleMenuView(w, 'corte', { busca: '', todos: false }).length);
});

test('a realeza vem antes de todos, inclusive de quem tem cargo', () => {
  const a = peopleMenuView(w, 'corte', { busca: '', todos: false });
  expect(a.slice(0, 2).map((p) => p.id).sort()).toEqual(['filha_rei', 'irmao_rei']);
});

test('grid do mapa fica em cache enquanto nada visível muda', () => {
  const g1 = cachedMapGrid(w, 'telhados');
  expect(cachedMapGrid(w, 'telhados')).toBe(g1);
  expect(cachedMapGrid(w, 'corte')).not.toBe(g1);
});
