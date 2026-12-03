import { expect, test } from 'vitest';
import { issueDecree } from '../sim/economy/orders';
import { addMemory } from '../sim/memory';
import { createWorld } from '../sim/world';
import { buildOrderMessages, parseOrderDecision } from './order-decision';

test('prompt da ordem tem o decreto, o modo e só as memórias do responsável', () => {
  const w = createWorld(1);
  addMemory(w, w.npcs.padeira, { timeMin: 360, text: 'SEGREDO_DA_PADEIRA', importance: 9, source: 'visto' });
  addMemory(w, w.npcs.aldric, { timeMin: 360, text: 'o rei me humilhou', importance: 8, source: 'vivido' });
  const r = issueDecree(w, { kind: 'comprar_comida', verba: 100 });
  if (!r.ok) throw new Error(r.error);
  const msgs = buildOrderMessages(w, r.order, w.npcs.aldric);
  const all = msgs.map((m) => m.content).join('\n');
  expect(msgs[0].content).toContain('MODO: ordem');
  expect(all).toContain('Comprar comida (100 de ouro)');
  expect(all).toContain('o rei me humilhou');
  expect(all).not.toContain('SEGREDO_DA_PADEIRA');
  expect(all).toMatch(/desviar/);
});

test('parse aceita cercas, limita percentual e exige modo válido', () => {
  const r = parseOrderDecision('```json\n{"pensamento":"p","modo":"desviar","percentual_desviado":"150","relato_ao_rei":"Feito"}\n```');
  expect(r).toEqual({ ok: true, decision: { pensamento: 'p', modo: 'desviar', percentual: 100, relato: 'Feito', escolhidos: [], escolhido: null } });
  expect(parseOrderDecision('{"pensamento":"p","modo":"roubar tudo","relato_ao_rei":"x"}').ok).toBe(false);
  expect(parseOrderDecision('{"pensamento":"p","modo":"bem","relato_ao_rei":"x"}')).toMatchObject({ ok: true, decision: { percentual: 0 } });
  expect(parseOrderDecision('nada').ok).toBe(false);
});
