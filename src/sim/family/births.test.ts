import { afterEach, beforeEach, expect, test } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../../ai/gateway';
import { FakeProvider } from '../../ai/providers/fake';
import { MindSystem } from '../../mind/mind-system';
import { ObserverLog } from '../../observer/log';
import { GAME_MS_PER_HOUR, gameMinutes } from '../clock';
import { getRelation } from '../relations';
import { exile } from '../royal';
import { createRng } from '../rng';
import type { Npc, World } from '../types';
import { createWorld } from '../world';
import { createChild, dailyPregnancies, GRAVIDEZ_MIN, hourlyBirths } from './births';
import { marry, startAffair } from './couples';

let w: World;
let mae: Npc;
let pai: Npc;
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 1));
};
afterEach(flush);
beforeEach(() => {
  w = createWorld(1);
  w.couples = []; // só o casal do teste
  mae = w.npcs.padeira;
  pai = w.npcs.ferreiro;
  marry(w, pai, mae, { arranjado: false });
});
const parir = () => {
  w.clock.simMs += (GRAVIDEZ_MIN / 60) * GAME_MS_PER_HOUR;
  hourlyBirths(w);
  return Object.values(w.npcs).find((n) => n.maeId === mae.id)!;
};

test('chance de gravidez: 8%, metade com pouca comida, zero quase sem comida', () => {
  dailyPregnancies(w, () => 0.05);
  expect(mae.gravidaAteMin).toBe(gameMinutes(w.clock) + GRAVIDEZ_MIN);
  expect(w.events.find((e) => e.kind === 'gravidez')?.description).toBe(`${mae.name} está grávida`);
  delete mae.gravidaAteMin;
  w.economy.food = 52 * 4; // "pouca": 4 dias
  dailyPregnancies(w, () => 0.05);
  expect(mae.gravidaAteMin).toBeUndefined();
  dailyPregnancies(w, () => 0.03);
  expect(mae.gravidaAteMin).toBeDefined();
  delete mae.gravidaAteMin;
  w.economy.food = 10; // quase acabando
  dailyPregnancies(w, () => 0);
  expect(mae.gravidaAteMin).toBeUndefined();
});

test('com 3 filhos o casal não tem mais', () => {
  for (let i = 0; i < 3; i++) createChild(w, mae, pai.id, pai.id);
  dailyPregnancies(w, () => 0);
  expect(mae.gravidaAteMin).toBeUndefined();
});

test('caso: o pai oficial é o cônjuge, o verdadeiro é o amante, e os dois amantes sabem', () => {
  startAffair(w, w.npcs.aldric, mae);
  dailyPregnancies(w, (() => { const v = [0.5, 0.02]; return () => v.shift() ?? 0.99; })());
  expect(mae.gravidaDeId).toBe('aldric');
  expect(w.npcs.aldric.memories.some((m) => m.text.includes('é meu'))).toBe(true);
  const f = parir();
  expect(f.paiId).toBe(pai.id);
  expect(f.paiVerdadeiroId).toBe('aldric');
});

test('nascimento: criança na casa da mãe, nome de família, traços dos pais, afeto mútuo, com mente', () => {
  dailyPregnancies(w, () => 0);
  const f = parir();
  expect(f).toMatchObject({ role: 'criança', age: 0, home: mae.home, maeId: mae.id, paiId: pai.id, alive: true });
  expect(f.name).toMatch(/, (filho|filha) de Tomé$/);
  for (const k of Object.keys(f.traits) as (keyof Npc['traits'])[]) {
    expect(f.traits[k]).toBeGreaterThanOrEqual(Math.min(mae.traits[k], pai.traits[k]) - 10);
    expect(f.traits[k]).toBeLessThanOrEqual(Math.max(mae.traits[k], pai.traits[k]) + 10);
  }
  expect(getRelation(f, mae.id).afinidade).toBe(60);
  expect(getRelation(pai, f.id).afinidade).toBe(60);
  expect(f.mind).not.toBeNull();
  expect(mae.gravidaAteMin).toBeUndefined();
  expect(w.events.find((e) => e.kind === 'nascimento')?.visibility).toBe('publico');
});

test('com 20 mentes, a criança nasce sem mente; mãe solteira dá o próprio nome', () => {
  let i = 0;
  while (Object.values(w.npcs).filter((n) => n.alive && n.mind).length < 20) createChild(w, mae, pai.id, pai.id).id + i++;
  expect(createChild(w, mae, pai.id, pai.id).mind).toBeNull();
  const solteira = w.npcs.espia_mor;
  expect(createChild(w, solteira, undefined, 'aldric').name).toMatch(/, (filho|filha) de Isadora$/);
});

test('nascimento na realeza é proclamado', () => {
  createChild(w, w.npcs.filha_rei, 'nobre_ambicioso', 'nobre_ambicioso');
  const ev = w.events.find((e) => e.kind === 'nascimento')!;
  expect(ev.actorId).toBe('rei');
  expect(ev.notified?.length).toBeGreaterThan(0);
});

test('se a mãe sai do reino na gravidez, ninguém nasce', () => {
  dailyPregnancies(w, () => 0);
  exile(w, mae.id);
  w.clock.simMs += (GRAVIDEZ_MIN / 60) * GAME_MS_PER_HOUR;
  hourlyBirths(w);
  expect(Object.values(w.npcs).some((n) => n.maeId === mae.id)).toBe(false);
});

test('a criança com mente pensa como as outras mentes', async () => {
  const f = createChild(w, mae, pai.id, pai.id);
  for (const n of Object.values(w.npcs)) if (n.mind && n !== f) n.mind.nextThinkAtMs = Infinity;
  const fake = new FakeProvider(() => JSON.stringify({ pensamento: 'quero brincar', intencao: 'brincar', acoes: [{ tipo: 'ir_a', local: 'praca' }] }), 0);
  const ms = new MindSystem(w, new AiGateway({ fake }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 }), new ObserverLog(), createRng(3));
  ms.update(16);
  await flush();
  expect(f.mind!.currentThought).toBe('quero brincar');
});
