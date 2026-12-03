import { beforeEach, expect, test } from 'vitest';
import { locationAt } from '../map';
import type { World } from '../types';
import { createWorld, stepWorld } from '../world';
import { kingInCastle, kingLocationId, orderKingTo, stepKing, THRONE_POS } from './king';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

test('o rei começa vivo, no trono da sala do trono', () => {
  expect(w.king.alive).toBe(true);
  expect(locationAt(w.map, w.king.pos)?.id).toBe('sala_do_trono');
  expect(w.king.pos).toEqual(THRONE_POS(w));
  expect(w.king.destino).toBe('sala_do_trono');
  expect(kingLocationId(w)).toBe('sala_do_trono');
  expect(kingInCastle(w)).toBe(true);
});

test('mandado à praça, anda 1,5 tile/s e chega', () => {
  expect(orderKingTo(w, 'praca')).toEqual({ ok: true });
  const start = { ...w.king.pos };
  stepWorld(w, 1000);
  expect(Math.hypot(w.king.pos.x - start.x, w.king.pos.y - start.y)).toBeCloseTo(1.5);
  expect(kingLocationId(w)).toBeNull();
  stepWorld(w, 60_000);
  expect(kingLocationId(w)).toBe('praca');
  expect(kingInCastle(w)).toBe(false);
});

test('local inexistente é recusado', () => {
  expect(orderKingTo(w, 'lua').ok).toBe(false);
});

test('depois do fim do reinado a ordem é recusada', () => {
  w.economy.gameOver = { reason: 'x', timeMin: 0 };
  expect(orderKingTo(w, 'praca')).toEqual({ ok: false, error: 'O reinado acabou.' });
});

test('com o jogo pausado a ordem fica dada e o rei só anda quando o tempo correr', () => {
  w.clock.paused = true;
  const start = { ...w.king.pos };
  expect(orderKingTo(w, 'praca').ok).toBe(true);
  expect(w.king.destino).toBe('praca');
  expect(w.king.pos).toEqual(start);
});

test('rei morto não anda', () => {
  orderKingTo(w, 'praca');
  w.king.alive = false;
  const start = { ...w.king.pos };
  stepKing(w, 5000);
  expect(w.king.pos).toEqual(start);
  expect(kingLocationId(w)).toBeNull();
});
