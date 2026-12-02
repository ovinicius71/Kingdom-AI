import { expect, test } from 'vitest';
import { formatStatus, type StatusInput } from './top-bar';

const base: StatusInput = { time: 'Dia 1, 06:00', paused: false, speed: 1, spentUsd: 0.03, capUsd: 0.5, localUp: true, cloudUp: true, pendingLocal: 2, pendingCloud: 0, mode: 'real' };

test('custo com duas casas', () => {
  expect(formatStatus(base).cost).toBe('US$0.03 / 0.50');
  expect(formatStatus({ ...base, spentUsd: 0.1234, capUsd: 2 }).cost).toBe('US$0.12 / 2.00');
});

test('relógio mostra velocidade ou pausa', () => {
  expect(formatStatus(base).clock).toBe('Dia 1, 06:00 (1x)');
  expect(formatStatus({ ...base, paused: true }).clock).toBe('Dia 1, 06:00 (pausado)');
});

test('sem aviso quando tudo está bem', () => expect(formatStatus(base).warning).toBeNull());

test('Ollama caiu e a nuvem está de pé', () => {
  expect(formatStatus({ ...base, localUp: false }).warning).toBe('Ollama fora do ar — usando nuvem');
});

test('nenhuma IA disponível', () => {
  expect(formatStatus({ ...base, localUp: false, cloudUp: false }).warning).toBe('Sem IA disponível — NPCs só na rotina');
});

test('teto de gasto atingido', () => {
  expect(formatStatus({ ...base, spentUsd: 0.5 }).warning).toBe('Teto de gasto atingido — só modelo local');
});

test('Ollama caiu e o orçamento acabou: sem IA', () => {
  expect(formatStatus({ ...base, localUp: false, spentUsd: 0.6 }).warning).toBe('Sem IA disponível — NPCs só na rotina');
});

test('modo falso', () => {
  const s = formatStatus({ ...base, mode: 'fake', localUp: false, cloudUp: false });
  expect(s.providers).toBe('IA falsa');
  expect(s.warning).toBeNull();
});

test('provedores com fila', () => {
  expect(formatStatus(base).providers).toBe('Local ligado (2 na fila), nuvem ligada (0 na fila)');
});

test('modo só nuvem: sem aviso de Ollama', () => {
  const s = formatStatus({ ...base, mode: 'cloud', localUp: false, pendingCloud: 3 });
  expect(s.warning).toBeNull();
  expect(s.providers).toBe('Só nuvem (3 na fila)');
});

test('modo só nuvem: sem modelo/chave ou teto atingido avisa', () => {
  expect(formatStatus({ ...base, mode: 'cloud', localUp: false, cloudUp: false }).warning).toBe('Nuvem sem modelo configurado — NPCs só na rotina');
  expect(formatStatus({ ...base, mode: 'cloud', localUp: false, spentUsd: 0.5 }).warning).toBe('Teto de gasto atingido — NPCs só na rotina');
});
