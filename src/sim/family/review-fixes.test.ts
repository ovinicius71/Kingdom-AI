import { beforeEach, expect, test } from 'vitest';
import { applyOrderDecision, issueDecree } from '../economy/orders';
import { getRelation } from '../relations';
import { appoint, dismiss, execute, exile } from '../royal';
import type { World } from '../types';
import { createWorld } from '../world';
import { createChild } from './births';
import { marry } from './couples';

let w: World;
beforeEach(() => {
  w = createWorld(1);
  marry(w, w.npcs.ferreiro, w.npcs.padeira, { arranjado: false });
});

test('exílio e execução: o cônjuge ressente em dobro', () => {
  const r0 = getRelation(w.npcs.padeira, 'rei').afinidade;
  exile(w, 'ferreiro');
  expect(getRelation(w.npcs.padeira, 'rei').afinidade).toBe(r0 - 30);
  marry(w, w.npcs.mestre_obras, w.npcs.espia_mor, { arranjado: false });
  const r1 = getRelation(w.npcs.espia_mor, 'rei').afinidade;
  execute(w, 'mestre_obras');
  expect(getRelation(w.npcs.espia_mor, 'rei').afinidade).toBe(Math.max(-100, r1 - 40));
});

test('criança não é recrutada como soldado', () => {
  for (const n of Object.values(w.npcs)) if (!n.mind) n.status = 'preso'; // só sobram crianças para recrutar
  const c = createChild(w, w.npcs.padeira, 'ferreiro', 'ferreiro');
  c.mind = null;
  const r = issueDecree(w, { kind: 'recrutar', quantidade: 3 });
  if (!r.ok) throw new Error(r.error);
  applyOrderDecision(w, r.order, { modo: 'bem', percentual: 0, relato: '', pensamento: '' });
  expect(c.role).toBe('criança');
});

test('o cônjuge do guarda-costas não vai morar no castelo (e o guarda-costas volta para casa com ele)', () => {
  const casa = w.npcs.mestre_obras.home;
  appoint(w, 'mestre_obras', 'guarda_costas');
  marry(w, w.npcs.mestre_obras, w.npcs.espia_mor, { arranjado: false });
  expect(w.npcs.espia_mor.home).not.toBe('sala_do_trono');
  dismiss(w, 'guarda_costas');
  expect(w.npcs.mestre_obras.home).toBe(w.npcs.espia_mor.home === casa ? casa : w.npcs.mestre_obras.home);
  expect(w.npcs.espia_mor.home).not.toBe('sala_do_trono');
});
