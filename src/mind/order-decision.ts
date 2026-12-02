import { z } from 'zod';
import type { ChatMessage } from '../ai/types';
import { formatGameMinutes, gameMinutes } from '../sim/clock';
import { daysUntilWinter, formatSeason } from '../sim/economy/calendar';
import { describeDecree } from '../sim/economy/orders';
import type { Order, OrderMode } from '../sim/economy/types';
import { selectRelevantMemories } from '../sim/memory';
import { describeRelation, getRelation } from '../sim/relations';
import type { Npc, World } from '../sim/types';
import { extractJson } from './parse';

const STAGE_TEXT = { calmo: 'calmo', agitacao: 'agitado', protesto: 'em protesto', revolta: 'em revolta' } as const;

function foodText(food: number, alive: number): string {
  const days = alive ? food / alive : 0;
  if (days < 2) return 'quase acabando';
  if (days < 6) return 'pouca';
  if (days < 15) return 'razoável';
  return 'farta';
}

export function buildOrderMessages(world: World, order: Order, npc: Npc): ChatMessage[] {
  const alive = Object.values(world.npcs).filter((n) => n.alive).length;
  const now = gameMinutes(world.clock);
  const system = [
    'MODO: ordem',
    `Você é ${npc.name}, ${npc.role} de um reino medieval.`,
    npc.mind?.persona ? `Jeito de ser: ${npc.mind.persona}` : '',
    npc.mind?.bio ? `Sua história: ${npc.mind.bio}` : '',
    '',
    'O rei te deu uma ordem. Você decide como executar:',
    '- "bem": cumprir direito.',
    '- "parcial": cumprir pela metade.',
    '- "fingir": dizer ao rei que cumpriu, sem cumprir.',
    '- "desviar": cumprir, mas embolsar uma parte do ouro (diga quantos por cento).',
    'Mentiras e desvios podem ser descobertos e punidos pelo rei. Decida de acordo com sua personalidade, seus interesses e o que você sente pelo rei.',
    'Escreva em português do Brasil. Responda APENAS com JSON.',
  ]
    .filter((l) => l !== '')
    .join('\n');

  const memories = selectRelevantMemories(npc, now, 8)
    .sort((a, b) => a.timeMin - b.timeMin)
    .map((m) => `- [${formatGameMinutes(m.timeMin)}] ${m.text}`);

  const user = [
    '## A ordem do rei',
    describeDecree(order.decree),
    '',
    '## O reino agora (o que um morador vê)',
    `- ${formatSeason(world)}; inverno em ${daysUntilWinter(world)} dias`,
    `- Comida no celeiro: ${foodText(world.economy.food, alive)}`,
    `- O povo está ${STAGE_TEXT[world.economy.stage]}`,
    `- Seu ouro: ${Math.round(npc.purse)}`,
    '',
    '## O que você sente pelo rei',
    describeRelation(getRelation(npc, 'rei')),
    '',
    '## Suas memórias',
    ...(memories.length ? memories : ['- (nada marcante)']),
    '',
    '## Formato',
    '{"pensamento": "o que você pensa de verdade (privado)", "modo": "bem|parcial|fingir|desviar", "percentual_desviado": 0, "relato_ao_rei": "o que você diz ao rei que fez"}',
  ].join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const Schema = z.object({
  pensamento: z.string(),
  modo: z.enum(['bem', 'parcial', 'fingir', 'desviar']),
  percentual_desviado: z.coerce.number().catch(0).default(0),
  relato_ao_rei: z.string(),
});

export interface ParsedOrderDecision { pensamento: string; modo: OrderMode; percentual: number; relato: string }

export function parseOrderDecision(text: string): { ok: true; decision: ParsedOrderDecision } | { ok: false; error: string } {
  const json = extractJson(text);
  if (json === null) return { ok: false, error: 'JSON não encontrado' };
  const r = Schema.safeParse(json);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  const percentual = Math.max(0, Math.min(100, Number.isFinite(r.data.percentual_desviado) ? r.data.percentual_desviado : 0));
  return { ok: true, decision: { pensamento: r.data.pensamento, modo: r.data.modo, percentual, relato: r.data.relato_ao_rei } };
}
