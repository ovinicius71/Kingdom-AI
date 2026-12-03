import { beforeEach, expect, test } from 'vitest';
import { GAME_MS_PER_HOUR, gameMinutes, START_HOUR } from '../clock';
import { getRelation } from '../relations';
import { imprison } from '../royal';
import type { Npc, World } from '../types';
import { createWorld, stepWorld } from '../world';
import { orderKingTo } from './king';
import { driftCommonersAnger, rollOutburst, seedIdeas } from './unrest';

let w: World;
const seeds = (id: string) => w.events.filter((e) => e.kind === 'semente' && e.actorId === id).length;
const passHours = (h: number) => (w.clock.simMs += h * GAME_MS_PER_HOUR);
const taskOf = (n: Npc) => n.task;
const plebeus = () => Object.values(w.npcs).filter((n) => !n.mind && n.role === 'camponês');

beforeEach(() => {
  w = createWorld(1);
});

test('semente: ódio ao rei + insatisfação; uma vez a cada 2 dias', () => {
  const a = w.npcs.aldric;
  a.relations.rei.afinidade = -45;
  a.satisfacao = 20;
  seedIdeas(w);
  expect(seeds('aldric')).toBe(1);
  expect(w.events.find((e) => e.kind === 'semente')).toMatchObject({ visibility: 'secreto', importance: 7 });
  passHours(1);
  seedIdeas(w);
  expect(seeds('aldric')).toBe(1);
  passHours(48);
  seedIdeas(w);
  expect(seeds('aldric')).toBe(2);
});

test('sem ódio suficiente ou sem outro motivo, não há semente', () => {
  const a = w.npcs.aldric;
  a.relations.rei.afinidade = -30;
  a.satisfacao = 10;
  seedIdeas(w);
  expect(seeds('aldric')).toBe(0);
  a.relations.rei.afinidade = -45;
  a.satisfacao = 60;
  a.traits.ambicao = 50;
  seedIdeas(w);
  expect(seeds('aldric')).toBe(0);
  a.lostCargoMin = gameMinutes(w.clock);
  seedIdeas(w);
  expect(seeds('aldric')).toBe(1);
});

test('semente: amigo preso pelo rei há pouco', () => {
  const a = w.npcs.padeira;
  a.relations.rei.afinidade = -45;
  a.satisfacao = 60;
  a.traits.ambicao = 50;
  a.relations.ferreiro.afinidade = 50;
  imprison(w, 'ferreiro');
  a.relations.rei.afinidade = -45; // a prisão do amigo já mexeu na relação
  seedIdeas(w);
  expect(seeds('padeira')).toBe(1);
});

test('raiva do povo: a afinidade com o rei acompanha a satisfação', () => {
  const [p, q] = plebeus();
  p.satisfacao = 0;
  q.satisfacao = 50;
  driftCommonersAnger(w);
  expect(getRelation(p, 'rei').afinidade).toBeCloseTo(-3);
  expect(getRelation(q, 'rei').afinidade).toBeCloseTo(0);
});

function desesperado(n: Npc) {
  Object.assign(n, { satisfacao: 5 });
  n.needs.fome = 95;
  n.relations.rei = { afinidade: -50, confianca: 0, medo: 0, romance: 0 };
}

test('surto: 3% por hora, um por dia no reino', () => {
  const [p, q] = plebeus();
  desesperado(p);
  desesperado(q);
  rollOutburst(w, () => 0.05);
  expect(taskOf(p)?.action.tipo).not.toBe('atacar_rei');
  rollOutburst(w, () => 0.01);
  expect(taskOf(p)?.action.tipo).toBe('atacar_rei');
  expect(taskOf(q)?.action.tipo).not.toBe('atacar_rei');
  expect(w.economy.lastSurtoMin).toBe(gameMinutes(w.clock));
  passHours(2);
  rollOutburst(w, () => 0.01);
  expect(taskOf(q)?.action.tipo).not.toBe('atacar_rei');
});

test('surto: com o rei no mesmo lugar em tempo de protesto, a chance vira 15%', () => {
  const [p] = plebeus();
  orderKingTo(w, 'praca');
  stepWorld(w, 60_000);
  desesperado(p); // depois de andar o tempo (senão ele já teria ido comer)
  p.pos = { ...w.map.locations.praca.entry };
  p.task = null;
  w.economy.stage = 'protesto';
  rollOutburst(w, () => 0.05);
  expect(taskOf(p)?.action.tipo).toBe('atacar_rei');
});

test('surto também de madrugada', () => {
  const [p] = plebeus();
  desesperado(p);
  w.clock.simMs = ((26 - START_HOUR) % 24) * GAME_MS_PER_HOUR; // 2h
  rollOutburst(w, () => 0.01);
  expect(taskOf(p)?.action.tipo).toBe('atacar_rei');
});
