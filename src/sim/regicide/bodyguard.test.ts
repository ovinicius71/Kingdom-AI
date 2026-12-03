import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../../mind/prompt';
import { GAME_MS_PER_HOUR, START_HOUR } from '../clock';
import { appoint, dismiss, exile } from '../royal';
import { chooseRoutineTask } from '../routine';
import type { World } from '../types';
import { createWorld, stepWorld } from '../world';
import { defendersOf } from './attack';
import { bodyguardOf } from './guard';
import { orderKingTo } from './king';

let w: World;
const at = (h: number) => (w.clock.simMs = (((h - START_HOUR + 24) % 24) * GAME_MS_PER_HOUR));

beforeEach(() => {
  w = createWorld(1);
  w.npcs.ferreiro.needs.fome = 0;
});

test('nomeado guarda-costas, mora e trabalha no castelo; escolta de dia e dorme perto do rei à noite', () => {
  const f = w.npcs.ferreiro;
  const [casa, oficio] = [f.home, f.workplace];
  expect(appoint(w, 'ferreiro', 'guarda_costas').ok).toBe(true);
  expect(bodyguardOf(w)?.id).toBe('ferreiro');
  expect([f.home, f.workplace]).toEqual(['sala_do_trono', 'sala_do_trono']);
  expect([f.prevHome, f.prevWorkplace]).toEqual([casa, oficio]);
  at(10);
  expect(chooseRoutineTask(w, f)).toEqual({ tipo: 'escoltar', params: {} });
  at(23);
  expect(chooseRoutineTask(w, f)).toEqual({ tipo: 'descansar', params: { local: 'sala_do_trono' } });
  orderKingTo(w, 'praca');
  stepWorld(w, 60_000);
  expect(chooseRoutineTask(w, f)).toEqual({ tipo: 'descansar', params: { local: 'praca' } });
});

test('plebeu sem mente nomeado ganha mente', () => {
  const s = Object.values(w.npcs).find((n) => n.role === 'soldado')!;
  expect(s.mind).toBeNull();
  appoint(w, s.id, 'guarda_costas');
  expect(s.mind).not.toBeNull();
});

test('demitido, exilado ou trocado, volta à casa e ao ofício de antes', () => {
  const f = w.npcs.ferreiro;
  const antes = [f.home, f.workplace];
  appoint(w, 'ferreiro', 'guarda_costas');
  dismiss(w, 'guarda_costas');
  expect([f.home, f.workplace]).toEqual(antes);

  appoint(w, 'ferreiro', 'guarda_costas');
  appoint(w, 'padeira', 'guarda_costas');
  expect([f.home, f.workplace]).toEqual(antes);
  expect(w.npcs.padeira.home).toBe('sala_do_trono');

  const p = w.npcs.padeira;
  const antesP = [p.prevHome, p.prevWorkplace];
  exile(w, 'padeira');
  expect([p.home, p.workplace]).toEqual(antesP);
});

test('o guarda-costas vê o dever no prompt e defende quando está perto', () => {
  const f = w.npcs.ferreiro;
  appoint(w, 'ferreiro', 'guarda_costas');
  expect(buildThinkMessages(w, f)[1].content).toContain('Seu dever: ficar ao lado do rei e protegê-lo');
  f.pos = { x: w.king.pos.x + 1, y: w.king.pos.y };
  expect(defendersOf(w).map((n) => n.id)).toContain('ferreiro');
});
