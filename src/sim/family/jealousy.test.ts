import { beforeEach, expect, test } from 'vitest';
import { progressTask, startTask } from '../actions/execute';
import { getRelation } from '../relations';
import type { World } from '../types';
import { createWorld } from '../world';
import { marry, startAffair } from './couples';
import { hourlyAffairs } from './jealousy';

let w: World;
beforeEach(() => {
  w = createWorld(1);
  marry(w, w.npcs.ferreiro, w.npcs.padeira, { arranjado: false });
});
const junto = (id: string, x: number, y: number) => (w.npcs[id].pos = { x, y });

test('amantes juntos são vistos; com o cônjuge por perto, o caso é descoberto', () => {
  startAffair(w, w.npcs.ferreiro, w.npcs.espia_mor);
  junto('ferreiro', 10, 10);
  junto('espia_mor', 11, 10);
  junto('padeira', 40, 40);
  hourlyAffairs(w);
  expect(w.events.find((e) => e.kind === 'vistos_juntos')?.visibility).toBe('discreto');
  expect(w.affairs[0].descoberto).toBe(false);
  const [rival, conj] = [getRelation(w.npcs.padeira, 'espia_mor').afinidade, getRelation(w.npcs.padeira, 'ferreiro').afinidade];
  junto('padeira', 12, 10);
  hourlyAffairs(w);
  expect(w.affairs[0].descoberto).toBe(true);
  expect(getRelation(w.npcs.padeira, 'espia_mor').afinidade).toBe(rival - 30);
  expect(getRelation(w.npcs.padeira, 'ferreiro').afinidade).toBe(conj - 20);
  expect(w.npcs.padeira.memories.some((m) => m.importance === 8 && m.text.includes('traindo'))).toBe(true);
  hourlyAffairs(w); // não repete o efeito
  expect(getRelation(w.npcs.padeira, 'espia_mor').afinidade).toBe(rival - 30);
});

test('cortejar alguém na frente do cônjuge dá ciúme, mesmo sem caso', () => {
  const f = w.npcs.ferreiro;
  junto('ferreiro', 10, 10);
  junto('espia_mor', 10.5, 10);
  junto('padeira', 12, 10);
  const rival = getRelation(w.npcs.padeira, 'espia_mor').afinidade;
  startTask(w, f, { tipo: 'cortejar', params: { alvo: 'espia_mor' } }, true);
  for (let i = 0; i < 40 && f.task; i++) progressTask(w, f, 100);
  expect(getRelation(w.npcs.padeira, 'espia_mor').afinidade).toBe(rival - 30);
});
