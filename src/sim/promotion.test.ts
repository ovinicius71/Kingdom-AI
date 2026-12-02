import { afterEach, expect, test } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../ai/gateway';
import { FakeProvider } from '../ai/providers/fake';
import { MindSystem } from '../mind/mind-system';
import { buildThinkMessages } from '../mind/prompt';
import { ObserverLog } from '../observer/log';
import { shortName } from '../render/labels';
import { subjectView } from '../ui/kingdom-panel';
import { createRng } from './rng';
import { appoint } from './royal';
import { createWorld } from './world';

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 1));
};
afterEach(flush);

const someFarmer = (w: ReturnType<typeof createWorld>) => Object.values(w.npcs).find((n) => !n.mind && n.role === 'camponês')!;

test('nomear um camponês dá mente a ele, com personalidade a partir dos traços', () => {
  const w = createWorld(1);
  const c = someFarmer(w);
  expect(appoint(w, c.id, 'tesoureiro')).toEqual({ ok: true });
  expect(c.mind).not.toBeNull();
  expect(c.mind!.persona.length).toBeGreaterThan(10);
  expect(c.mind!.bio).toContain('tesoureiro real');
  expect(c.mind!.bio).toContain('camponês');
  expect(c.mind!.nextThinkAtMs).toBe(0);
  expect(subjectView(w, c.id).temMente).toBe(true);
  expect(buildThinkMessages(w, c)[0].content).toContain(c.mind!.bio);
});

test('quem já tem mente mantém a personalidade ao ser nomeado', () => {
  const w = createWorld(1);
  const bio = w.npcs.padeira.mind!.bio;
  appoint(w, 'padeira', 'chanceler');
  expect(w.npcs.padeira.mind!.bio).toBe(bio);
});

test('o camponês nomeado conversa com o rei', async () => {
  const w = createWorld(1);
  const c = someFarmer(w);
  appoint(w, c.id, 'mestre_obras');
  const gw = new AiGateway({ fake: new FakeProvider(undefined, 0) }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 });
  const ms = new MindSystem(w, gw, new ObserverLog(), createRng(1));
  expect((await ms.sendKingMessage(c.id, 'Bem-vindo à corte.')).ok).toBe(true);
  expect(w.kingChats[c.id].at(-1)!.from).toBe('npc');
});

test('nome curto no mapa: sem título nem profissão entre parênteses', () => {
  expect(shortName('Maria 3 (camponês)')).toBe('Maria');
  expect(shortName('Maria (camponês)')).toBe('Maria');
  expect(shortName('Barão Aldric')).toBe('Aldric');
  expect(shortName('Tomé')).toBe('Tomé');
});
