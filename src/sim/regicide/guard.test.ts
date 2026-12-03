import { beforeEach, expect, test } from 'vitest';
import { GAME_MS_PER_HOUR, START_HOUR } from '../clock';
import { distance } from '../map';
import { exile, imprison, setShift } from '../royal';
import { chooseRoutineTask } from '../routine';
import type { Npc, World } from '../types';
import { createWorld, stepWorld } from '../world';
import { ESCOLTA_RAIO, onDuty } from './guard';
import { orderKingTo } from './king';

/** Lê a tarefa sem o estreitamento de tipo de `n.task = null`. */
const taskOf = (n: Npc) => n.task;
let w: World;
let diurno: Npc;
let noturno: Npc;
const at = (h: number) => (w.clock.simMs = (((h - START_HOUR + 24) % 24) * GAME_MS_PER_HOUR));

beforeEach(() => {
  w = createWorld(1);
  const soldiers = Object.values(w.npcs).filter((n) => n.role === 'soldado');
  diurno = soldiers[0];
  noturno = soldiers[1];
  for (const n of [diurno, noturno]) n.needs.fome = 0;
});

test('escala inicial: o primeiro soldado de dia, o segundo de noite; a capitã fora', () => {
  expect(w.economy.escala).toEqual({ [diurno.id]: 'dia', [noturno.id]: 'noite' });
  expect(w.economy.escalaRelatada).toEqual(w.economy.escala);
});

test('às 10h o diurno escolta e o noturno dorme no quartel; às 23h, o contrário', () => {
  at(10);
  expect(onDuty(w, diurno)).toBe(true);
  expect(chooseRoutineTask(w, diurno)).toEqual({ tipo: 'escoltar', params: {} });
  expect(onDuty(w, noturno)).toBe(false);
  expect(chooseRoutineTask(w, noturno)).toEqual({ tipo: 'descansar', params: { local: 'quartel' } });
  at(23);
  expect(onDuty(w, noturno)).toBe(true);
  expect(chooseRoutineTask(w, noturno)).toEqual({ tipo: 'escoltar', params: {} });
  expect(onDuty(w, diurno)).toBe(false);
});

test('a escolta segue o rei até a praça', () => {
  at(10);
  orderKingTo(w, 'praca');
  diurno.task = null;
  stepWorld(w, 120_000);
  expect(distance(diurno.pos, w.king.pos)).toBeLessThanOrEqual(ESCOLTA_RAIO);
});

test('o rei muda o turno de um guarda; só vale para quem é da guarda', () => {
  expect(setShift(w, 'capitao_guarda', 'noite')).toEqual({ ok: true });
  at(23);
  expect(onDuty(w, w.npcs.capitao_guarda)).toBe(true);
  expect(w.economy.escalaRelatada.capitao_guarda).toBe('noite');
  expect(setShift(w, 'padeira', 'dia').ok).toBe(false);
  expect(setShift(w, diurno.id, null).ok).toBe(true);
  expect(w.economy.escala[diurno.id]).toBeUndefined();
});

test('guarda escalado preso, exilado ou morto não está de serviço (o relatado continua)', () => {
  at(10);
  imprison(w, diurno.id);
  expect(onDuty(w, diurno)).toBe(false);
  expect(w.economy.escalaRelatada[diurno.id]).toBe('dia');
  at(23);
  exile(w, noturno.id);
  expect(onDuty(w, noturno)).toBe(false);
  const outro = Object.values(w.npcs).filter((n) => n.role === 'soldado')[2];
  setShift(w, outro.id, 'noite');
  outro.alive = false;
  expect(onDuty(w, outro)).toBe(false);
});

test('de serviço, fome 70 não tira do posto (fome crítica ainda tira, no passo do NPC)', () => {
  at(10);
  diurno.needs.fome = 70;
  expect(chooseRoutineTask(w, diurno).tipo).toBe('escoltar');
  diurno.needs.fome = 95;
  diurno.task = null;
  stepWorld(w, 100);
  expect(taskOf(diurno)?.action.tipo).toBe('comer');
});

test('no início do turno o guarda larga o descanso e vai para o lado do rei', () => {
  at(6);
  diurno.task = { action: { tipo: 'descansar', params: { local: 'quartel' } }, fromPlan: false, phase: 'performing', target: { ...diurno.pos }, remainingMs: GAME_MS_PER_HOUR, elapsedMs: 0 };
  stepWorld(w, 100);
  expect(taskOf(diurno)?.action.tipo).toBe('escoltar');
});
