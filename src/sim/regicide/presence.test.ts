import { beforeEach, expect, test } from 'vitest';
import { canRequestAudience } from '../audiences';
import { workingAt } from '../economy/stock';
import { startTask } from '../actions/execute';
import { getRelation } from '../relations';
import type { Npc, World } from '../types';
import { createWorld, stepWorld } from '../world';
import { orderKingTo } from './king';
import { hourlyPresence } from './presence';

let w: World;
const irPara = (local: string) => {
  orderKingTo(w, local);
  stepWorld(w, 60_000);
};
function trabalhando(n: Npc, local: string) {
  n.pos = { ...w.map.locations[local].entry };
  startTask(w, n, { tipo: 'trabalhar', params: {} }, false);
  n.task!.phase = 'performing';
  n.pos = { ...w.map.locations[local].entry };
}

beforeEach(() => {
  w = createWorld(1);
});

test('quem trabalha onde o rei está rende 25% a mais', () => {
  irPara('fazendas');
  for (const n of Object.values(w.npcs)) n.task = null;
  const [a, b] = Object.values(w.npcs).filter((n) => n.role === 'camponês');
  trabalhando(a, 'fazendas');
  trabalhando(b, 'fazendas');
  expect(workingAt(w, 'camponês', 'fazendas')).toBe(2.5);
  orderKingTo(w, 'sala_do_trono');
  w.king.pos = { x: 1, y: 1 }; // a caminho
  expect(workingAt(w, 'camponês', 'fazendas')).toBe(2);
});

test('povo do lugar: em tempo calmo anima; em protesto só um pouco', () => {
  irPara('praca');
  const p = Object.values(w.npcs).find((n) => !n.mind)!;
  p.pos = { ...w.map.locations.praca.entry };
  p.satisfacao = 50;
  const af = getRelation(p, 'rei').afinidade;
  hourlyPresence(w);
  expect(p.satisfacao).toBe(53);
  expect(getRelation(p, 'rei').afinidade).toBe(af + 2);
  w.economy.stage = 'protesto';
  hourlyPresence(w);
  expect(p.satisfacao).toBe(54);
  expect(getRelation(p, 'rei').afinidade).toBe(af + 2);
});

test('a chegada do rei a um lugar é vista por quem está lá', () => {
  const p = Object.values(w.npcs).find((n) => !n.mind)!;
  p.pos = { ...w.map.locations.praca.entry };
  p.task = { action: { tipo: 'ir_a', params: { local: 'praca' } }, fromPlan: false, phase: 'performing', target: { ...p.pos }, remainingMs: 1e9, elapsedMs: 0 };
  irPara('praca');
  const ev = w.events.find((e) => e.kind === 'visita_rei')!;
  expect(ev).toMatchObject({ visibility: 'publico', importance: 6, description: 'O rei veio à Praça' });
  expect(p.memories.some((m) => m.eventId === ev.id)).toBe(true);
});

test('audiência sem fila quando o rei está no mesmo lugar', () => {
  for (let i = 0; i < 3; i++) w.audiences.push({ id: `x${i}`, npcId: `ninguem${i}`, motivo: '', atMin: 0, status: 'pendente' });
  const f = w.npcs.ferreiro;
  expect(canRequestAudience(w, f)).toBe(false);
  irPara('praca');
  f.pos = { ...w.map.locations.praca.entry };
  expect(canRequestAudience(w, f)).toBe(true);
});
