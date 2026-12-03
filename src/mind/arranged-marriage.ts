import { z } from 'zod';
import type { ChatMessage } from '../ai/types';
import { formatGameMinutes, gameMinutes } from '../sim/clock';
import { coupleOf, partnerId } from '../sim/family/couples';
import { selectRelevantMemories } from '../sim/memory';
import { describeRelation, getRelation } from '../sim/relations';
import type { Arrangement, Npc, World } from '../sim/types';
import { extractJson } from './parse';

/** A mente decide se aceita o casamento que o rei arranjou. */
export function buildArrangedMessages(world: World, arr: Arrangement, npc: Npc): ChatMessage[] {
  const outro = world.npcs[arr.aId === npc.id ? arr.bId : arr.aId];
  const now = gameMinutes(world.clock);
  const c = coupleOf(world, npc.id);
  const namoro = c && partnerId(c, npc.id) !== outro?.id ? world.npcs[partnerId(c, npc.id)] : null;
  const system = [
    'MODO: casamento_arranjado',
    `Você é ${npc.name}, ${npc.role} de um reino medieval.`,
    npc.mind?.persona ? `Jeito de ser: ${npc.mind.persona}` : '',
    npc.mind?.bio ? `Sua história: ${npc.mind.bio}` : '',
    '',
    `O rei ordenou que você se case com ${outro?.name ?? '?'}. Você decide se aceita.`,
    'Recusar uma ordem do rei tem custo: ele fica ofendido, todos ficam sabendo e ele pode punir. Aceitar a contragosto também é possível.',
    'Decida pela sua personalidade, pelo que sente pela pessoa e pelo rei e pelos seus interesses.',
    'Escreva em português do Brasil. Responda APENAS com JSON.',
  ]
    .filter((l) => l !== '')
    .join('\n');
  const memories = selectRelevantMemories(npc, now, 8)
    .sort((a, b) => a.timeMin - b.timeMin)
    .map((m) => `- [${formatGameMinutes(m.timeMin)}] ${m.text}`);
  const user = [
    '## Com quem o rei quer te casar',
    outro ? `${outro.name}, ${outro.role}, ${outro.age} anos` : '?',
    `O que você sente por ${outro?.name ?? 'essa pessoa'}: ${outro ? describeRelation(getRelation(npc, outro.id)) : '—'}`,
    ...(namoro ? [`Você namora ${namoro.name} (o casamento acabaria com esse namoro).`] : []),
    '',
    '## O que você sente pelo rei',
    describeRelation(getRelation(npc, 'rei')),
    '',
    '## Suas memórias',
    ...(memories.length ? memories : ['- (nada marcante)']),
    '',
    '## Formato',
    '{"aceita": true, "pensamento": "o que você pensa de verdade (privado)", "fala": "o que você responde ao rei"}',
  ].join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const Schema = z.object({ aceita: z.boolean(), pensamento: z.string().default(''), fala: z.string().default('') });

export function parseArranged(text: string): { ok: true; decision: { aceita: boolean; pensamento: string; fala: string } } | { ok: false; error: string } {
  const json = extractJson(text);
  if (json === null) return { ok: false, error: 'JSON não encontrado' };
  const r = Schema.safeParse(json);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  return { ok: true, decision: r.data };
}
