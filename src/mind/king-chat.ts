import { kingdomLines } from './prompt';
import { z } from 'zod';
import type { ChatMessage } from '../ai/types';
import { resolveNpc } from '../sim/actions/execute';
import { formatGameMinutes, gameMinutes } from '../sim/clock';
import { CARGO_NAMES, cargosOf } from '../sim/economy/orders';
import type { Decree } from '../sim/economy/types';
import { selectRelevantMemories } from '../sim/memory';
import { describeRelation, getRelation } from '../sim/relations';
import type { Npc, World } from '../sim/types';
import { extractJson } from './parse';

export const CHAT_HISTORY_TO_LLM = 10;
export const MAX_FALA = 400;

export function buildKingChatMessages(world: World, npc: Npc, kingText: string): ChatMessage[] {
  const now = gameMinutes(world.clock);
  const cargos = cargosOf(world, npc.id).map((c) => CARGO_NAMES[c]);
  const system = [
    'MODO: chat',
    `Você é ${npc.name}, ${npc.role} de um reino medieval, falando agora diretamente com o rei.`,
    npc.mind?.persona ? `Jeito de ser: ${npc.mind.persona}` : '',
    npc.mind?.bio ? `Sua história: ${npc.mind.bio}` : '',
    cargos.length ? `Seus cargos: ${cargos.join(', ')}.` : '',
    npc.status === 'preso' ? 'Você está PRESO na prisão do castelo.' : '',
    '',
    'Regras:',
    '- Você só sabe o que está nas suas memórias. Não invente fatos que não viveu.',
    '- Você pode mentir, esconder, prometer, pedir e bajular, como seu personagem faria com o rei.',
    '- Responda curto (1 a 3 frases), em português do Brasil.',
    '- Se o rei der uma ordem que caiba num dos tipos do formato, preencha "ordem"; senão deixe null.',
    '- Responda APENAS com JSON.',
  ]
    .filter((l) => l !== '')
    .join('\n');

  const memories = selectRelevantMemories(npc, now, 8)
    .sort((a, b) => a.timeMin - b.timeMin)
    .map((m) => `- [${formatGameMinutes(m.timeMin)}] ${m.text}`);
  const history = (world.kingChats[npc.id] ?? []).slice(-CHAT_HISTORY_TO_LLM).map((l) => `${l.from === 'rei' ? 'Rei' : 'Você'}: ${l.text}`);

  const user = [
    '## O reino agora (o que todo morador sabe)',
    ...kingdomLines(world),
    '',
    '## O que você sente pelo rei',
    describeRelation(getRelation(npc, 'rei')),
    '',
    '## Suas memórias',
    ...(memories.length ? memories : ['- (nada marcante)']),
    '',
    '## Conversa até agora',
    ...(history.length ? history : ['(começando agora)']),
    '',
    '## O rei diz agora',
    kingText,
    '',
    '## Formato',
    '{"fala": "o que você responde ao rei", "pensamento": "o que você pensa de verdade (privado)", "memoria": "o que você vai lembrar desta conversa", "afinidade_rei": 0, "promessa": null, "ordem": null}',
    'afinidade_rei: de -10 a 10, quanto a conversa mudou o que você sente pelo rei. promessa: texto do que você prometeu, ou null.',
    'ordem (se houver), um de: {"tipo":"impostos","nivel":"baixo|medio|alto"} | {"tipo":"cultura","cultura":"trigo|cevada|nabo"} | {"tipo":"racionamento","ligar":true} | {"tipo":"comprar_comida","verba":100} | {"tipo":"construir","construcao":"celeiro|moinho|deposito"} | {"tipo":"reprimir"} | {"tipo":"banquete"} | {"tipo":"investigar","alvo":"nome ou id"} | {"tipo":"organizar_guarda","dia":1,"noite":1} | {"tipo":"recrutar","quantidade":2} | {"tipo":"escolher_guarda_costas"}',
  ].join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const OrderSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('impostos'), nivel: z.enum(['baixo', 'medio', 'alto']) }),
  z.object({ tipo: z.literal('cultura'), cultura: z.enum(['trigo', 'cevada', 'nabo']) }),
  z.object({ tipo: z.literal('racionamento'), ligar: z.boolean() }),
  z.object({ tipo: z.literal('comprar_comida'), verba: z.coerce.number().int().positive() }),
  z.object({ tipo: z.literal('construir'), construcao: z.enum(['celeiro', 'moinho', 'deposito']) }),
  z.object({ tipo: z.literal('reprimir') }),
  z.object({ tipo: z.literal('banquete') }),
  z.object({ tipo: z.literal('investigar'), alvo: z.string() }),
  z.object({ tipo: z.literal('organizar_guarda'), dia: z.coerce.number().int().min(0).max(4), noite: z.coerce.number().int().min(0).max(4) }),
  z.object({ tipo: z.literal('recrutar'), quantidade: z.coerce.number().int().min(1).max(3) }),
  z.object({ tipo: z.literal('escolher_guarda_costas') }),
]);

function toDecree(raw: unknown, world?: World): Decree | null {
  if (raw === null || raw === undefined) return null;
  const r = OrderSchema.safeParse(raw);
  if (!r.success) return null;
  const o = r.data;
  switch (o.tipo) {
    case 'impostos':
      return { kind: 'impostos', level: o.nivel };
    case 'cultura':
      return { kind: 'cultura', crop: o.cultura };
    case 'racionamento':
      return { kind: 'racionamento', on: o.ligar };
    case 'comprar_comida':
      return { kind: 'comprar_comida', verba: o.verba };
    case 'construir':
      return { kind: 'construir', building: o.construcao };
    case 'reprimir':
      return { kind: 'reprimir' };
    case 'banquete':
      return { kind: 'banquete' };
    case 'organizar_guarda':
      return { kind: 'organizar_guarda', dia: o.dia, noite: o.noite };
    case 'recrutar':
      return { kind: 'recrutar', quantidade: o.quantidade };
    case 'escolher_guarda_costas':
      return { kind: 'escolher_guarda_costas' };
    case 'investigar': {
      const n = world ? resolveNpc(world, o.alvo) : null;
      return n ? { kind: 'investigar', alvo: n.id, nome: n.name } : null;
    }
  }
}

const ReplySchema = z.object({
  fala: z.string().min(1),
  pensamento: z.string().default(''),
  memoria: z.string().default(''),
  afinidade_rei: z.coerce.number().catch(0).default(0),
  promessa: z.string().nullish(),
  ordem: z.unknown().optional(),
});

export interface KingChatReply { fala: string; pensamento: string; memoria: string; afinidade: number; promessa: string | null; ordem: Decree | null }

export function parseKingChat(text: string, world?: World): { ok: true; reply: KingChatReply } | { ok: false; error: string } {
  const json = extractJson(text);
  if (json === null) return { ok: false, error: 'JSON não encontrado' };
  const r = ReplySchema.safeParse(json);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  const d = r.data;
  const af = Number.isFinite(d.afinidade_rei) ? Math.max(-10, Math.min(10, d.afinidade_rei)) : 0;
  return {
    ok: true,
    reply: { fala: d.fala.slice(0, MAX_FALA), pensamento: d.pensamento, memoria: d.memoria, afinidade: af, promessa: d.promessa?.trim() || null, ordem: toDecree(d.ordem, world) },
  };
}
