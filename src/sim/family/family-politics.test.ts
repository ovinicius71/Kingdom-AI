import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../../mind/prompt';
import { getRelation } from '../relations';
import { imprison } from '../royal';
import { coupStrength } from '../regicide/coup';
import { joinConspiracy } from '../regicide/plots';
import { seedIdeas } from '../regicide/unrest';
import type { World } from '../types';
import { createWorld } from '../world';
import { marry, startDating } from './couples';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});
const user = (id: string) => buildThinkMessages(w, w.npcs[id])[1].content;
function filho(id: string, maeId: string, paiId: string | undefined, extra: Partial<(typeof w.npcs)[string]> = {}) {
  w.npcs[id] = { ...structuredClone(w.npcs.campones), id, name: id, maeId, paiId, relations: {}, memories: [], ...extra };
  return w.npcs[id];
}

test('a mente vê cônjuge, namoro e filhos (e os filhos secretos)', () => {
  marry(w, w.npcs.ferreiro, w.npcs.padeira, { arranjado: false });
  filho('menina', 'padeira', 'ferreiro');
  filho('bastardo', 'espia_mor', undefined, { paiVerdadeiroId: 'ferreiro' });
  const t = user('ferreiro');
  expect(t).toContain(`- Seu cônjuge: ${w.npcs.padeira.name}`);
  expect(t).toContain('- Seus filhos: menina');
  expect(t).toContain('- Seus filhos (em segredo): bastardo');
  startDating(w, w.npcs.aldric, w.npcs.capitao_guarda);
  expect(user('aldric')).toContain(`- Você namora ${w.npcs.capitao_guarda.name}`);
});

test('a família ressente em dobro, mesmo sem afinidade', () => {
  const f = filho('menina', 'padeira', 'ferreiro');
  f.relations.padeira = { afinidade: 0, confianca: 30, medo: 0, romance: 0 };
  const amigo = w.npcs.aldric;
  amigo.relations.padeira.afinidade = 40;
  const [rf, ra] = [getRelation(f, 'rei').afinidade, getRelation(amigo, 'rei').afinidade];
  imprison(w, 'padeira');
  expect(getRelation(f, 'rei').afinidade).toBe(rf - 20);
  expect(getRelation(amigo, 'rei').afinidade).toBe(ra - 10);
});

test('o consorte real é tentado com menos ambição', () => {
  const s = w.npcs.mestre_obras;
  marry(w, s, w.npcs.filha_rei, { arranjado: false });
  Object.assign(s.traits, { ambicao: 65 });
  s.relations.rei.afinidade = -45;
  s.satisfacao = 60;
  seedIdeas(w);
  expect(w.events.some((e) => e.kind === 'semente' && e.actorId === 'mestre_obras')).toBe(true);
});

test('consorte e filho adulto da realeza contam no golpe', () => {
  marry(w, w.npcs.mestre_obras, w.npcs.filha_rei, { arranjado: false });
  filho('neto', 'filha_rei', 'mestre_obras', { age: 18, mind: structuredClone(w.npcs.aldric.mind) });
  joinConspiracy(w, 'ferreiro', 'mestre_obras');
  joinConspiracy(w, 'ferreiro', 'neto');
  expect(coupStrength(w, w.conspiracies[0])).toBe(1);
});
