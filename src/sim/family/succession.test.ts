import { beforeEach, expect, test } from 'vitest';
import { chronicle } from '../../ui/game-over';
import { GAME_MS_PER_HOUR } from '../clock';
import { heirOf, successionLine } from '../regicide/attack';
import type { World } from '../types';
import { createWorld } from '../world';
import { createChild } from './births';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

test('princesa → filhos dela (o mais velho primeiro) → príncipe → filhos dele', () => {
  const velho = createChild(w, w.npcs.filha_rei, 'nobre_ambicioso', 'nobre_ambicioso');
  w.clock.simMs += GAME_MS_PER_HOUR;
  const novo = createChild(w, w.npcs.filha_rei, 'nobre_ambicioso', 'nobre_ambicioso');
  const sobrinho = createChild(w, w.npcs.capitao_guarda, 'irmao_rei', 'irmao_rei');
  expect(successionLine(w).map((n) => n.id)).toEqual(['filha_rei', velho.id, novo.id, 'irmao_rei', sobrinho.id]);
  expect(heirOf(w)).toBe(w.npcs.filha_rei.name);
  w.npcs.filha_rei.alive = false;
  expect(heirOf(w)).toBe(`${velho.name} (criança)`);
  for (const id of [velho.id, novo.id, 'irmao_rei', sobrinho.id]) w.npcs[id].alive = false;
  expect(heirOf(w)).toBe('ninguém');
});

test('a crônica mostra o herdeiro criança', () => {
  w.npcs.filha_rei.alive = false;
  const f = createChild(w, w.npcs.capitao_guarda, 'irmao_rei', 'irmao_rei');
  w.npcs.irmao_rei.alive = false;
  expect(chronicle(w).herdeiro).toBe(`${f.name} (criança)`);
});
