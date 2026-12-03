import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../../mind/prompt';
import { chronicle } from '../../ui/game-over';
import { investigationFacts } from '../economy/orders';
import { hourlySatisfaction } from '../economy/satisfaction';
import type { World } from '../types';
import { createWorld } from '../world';
import { resolveAttack } from './attack';
import { joinConspiracy } from './plots';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

test('a investigação descobre conspiração, contrato e veneno', () => {
  joinConspiracy(w, 'nobre_ambicioso', 'aldric');
  joinConspiracy(w, 'nobre_ambicioso', 'capitao_guarda');
  expect(investigationFacts(w, 'aldric')).toContain(`Conspira contra o rei com ${w.npcs.nobre_ambicioso.name}, ${w.npcs.capitao_guarda.name}`);
  w.contracts.push({ id: 't1', contratanteId: 'chanceler', contratadoId: 'ferreiro', valor: 20, pago: 10, criadoMin: 0, veneno: false });
  expect(investigationFacts(w, 'chanceler')).toContain(`Contratou ${w.npcs.ferreiro.name} para matar o rei`);
  expect(investigationFacts(w, 'ferreiro')).toContain(`Foi contratado por ${w.npcs.chanceler.name} para matar o rei`);
  w.king.poisonAttempts.push('filha_rei');
  expect(investigationFacts(w, 'filha_rei')).toContain('Tentou envenenar o rei');
});

test('cada cúmplice sabe do próprio acordo no prompt', () => {
  joinConspiracy(w, 'nobre_ambicioso', 'aldric');
  expect(buildThinkMessages(w, w.npcs.aldric)[1].content).toContain(`Você conspira contra o rei com: ${w.npcs.nobre_ambicioso.name}`);
  w.contracts.push({ id: 't1', contratanteId: 'chanceler', contratadoId: 'ferreiro', valor: 20, pago: 10, criadoMin: 0, veneno: false });
  expect(buildThinkMessages(w, w.npcs.ferreiro)[1].content).toContain(`Você aceitou 20 de ouro de ${w.npcs.chanceler.name} para matar o rei (já recebeu 10)`);
});

test('a deposição pelo povo nomeia o líder dos camponeses', () => {
  Object.assign(w.economy, { stage: 'revolta', revoltSinceMin: -1e6, stageChangedAtMin: -1e6 });
  for (const n of Object.values(w.npcs)) n.satisfacao = 0;
  hourlySatisfaction(w);
  expect(w.economy.gameOver?.reason).toBe(`O povo, liderado por ${w.npcs.campones.name}, depôs o rei`);
});

test('a crônica conta as tentativas e diz quem herda', () => {
  const g = Object.values(w.npcs).find((n) => n.role === 'soldado')!;
  g.task = null;
  g.lealdadeRei = 100;
  g.pos = { x: w.king.pos.x + 1, y: w.king.pos.y };
  resolveAttack(w, w.npcs.ferreiro, ((v) => () => v.shift() ?? 0.99)([0.1, 0.1]));
  g.pos = { x: 1, y: 1 };
  resolveAttack(w, w.npcs.padeira, () => 0.99);
  const c = chronicle(w);
  expect(c.tentativas).toHaveLength(2);
  expect(c.tentativas[0].texto).toContain(w.npcs.ferreiro.name);
  expect(c.herdeiro).toBe(w.npcs.irmao_rei.name);
});
