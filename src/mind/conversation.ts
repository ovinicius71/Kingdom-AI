import { z } from 'zod';
import type { AiGateway } from '../ai/gateway';
import type { ChatMessage } from '../ai/types';
import type { ObserverLog } from '../observer/log';
import { formatGameTime, gameMinutes } from '../sim/clock';
import { emitEvent } from '../sim/events';
import { addMemory, selectRelevantMemories } from '../sim/memory';
import { adjustRelation, describeRelation, getRelation } from '../sim/relations';
import type { Npc, PendingConversation, World } from '../sim/types';
import { applyProposal, type PropostaResposta } from '../sim/regicide/plots';
import { extractJson } from './parse';

export const MAX_CONVERSATION_DELTA = 15;
export const MAX_FALAS = 8;
export const FALA_MS = 3000;
const MEMORIES_PER_SIDE = 8;

export interface SideOutcome { afinidade: number; confianca: number; romance?: number; memoria: string; compartilhou: string[] }
export interface ConversationOutcome {
  falas: { quem: 'a' | 'b'; texto: string }[];
  resultado: { a: SideOutcome; b: SideOutcome };
  resumo: string;
  /** Só em propostas contra o rei: a decisão de B. */
  resposta_b?: PropostaResposta;
}

const Side = z.object({
  afinidade: z.coerce.number().catch(0),
  confianca: z.coerce.number().catch(0),
  romance: z.coerce.number().catch(0).default(0),
  memoria: z.string(),
  compartilhou: z.array(z.coerce.string()).catch([]).default([]),
});

const Outcome = z.object({
  falas: z.array(z.object({ quem: z.enum(['a', 'b']), texto: z.string() })).min(1),
  resultado: z.object({ a: Side, b: Side }),
  resumo: z.string().default(''),
  resposta_b: z.enum(['aceitou', 'recusou', 'fingiu_aceitar']).optional().catch(undefined),
});

function profile(world: World, me: Npc, other: Npc, aboutKing = false): string[] {
  const now = gameMinutes(world.clock);
  const mems = selectRelevantMemories(me, now, MEMORIES_PER_SIDE).map((m) => `- [${m.id}] ${m.text}`);
  return [
    `Nome: ${me.name} (${me.role}, ${me.age} anos)`,
    me.mind?.persona ? `Jeito de ser: ${me.mind.persona}` : `Traços: lealdade ${me.traits.lealdade}, ganância ${me.traits.ganancia}, honestidade ${me.traits.honestidade}`,
    me.mind?.bio ? `História: ${me.mind.bio}` : '',
    me.mind?.intention ? `Intenção atual (pode ser secreta): ${me.mind.intention}` : '',
    `O que sente por ${other.name}: ${describeRelation(getRelation(me, other.id))}`,
    // numa proposta contra o rei, o que pesa é o que cada um sente por ele (e a lealdade da farda)
    aboutKing ? `O que sente pelo rei: ${describeRelation(getRelation(me, 'rei'))}` : '',
    aboutKing && me.lealdadeRei !== undefined ? `Lealdade ao rei: ${Math.round(me.lealdadeRei)}` : '',
    me.mind?.summary ? `Resumo do passado: ${me.mind.summary}` : '',
    'Memórias:',
    ...(mems.length ? mems : ['- (nada marcante)']),
  ].filter(Boolean);
}

export function buildConversationMessages(world: World, conv: PendingConversation): ChatMessage[] {
  const a = world.npcs[conv.aId];
  const b = world.npcs[conv.bId];
  const system = [
    'MODO: conversa',
    'Você escreve uma conversa curta entre dois moradores de um reino medieval, em português do Brasil.',
    'Cada personagem só sabe o que está nas próprias memórias e só revela o que faria sentido revelar.',
    'Intenções secretas não aparecem nas falas, a não ser que o personagem escolha contar.',
    `Escreva de 2 a ${MAX_FALAS} falas, alternando, começando por A.`,
    'Responda APENAS com JSON.',
  ].join('\n');
  const tipo = conv.proposta?.tipo;
  const proposta =
    tipo === 'conspiracao' || tipo === 'contrato'
      ? [
          `## Objetivo secreto de A: ${conv.objetivo}`,
          'É uma traição contra o rei. B decide pela própria personalidade, lealdade e interesses: aceitar, recusar ou fingir que aceita (para delatar depois).',
          '',
        ]
      : tipo === 'caso'
        ? [
            `## Objetivo secreto de A: ${conv.objetivo}`,
            'A é casado(a) e propõe um caso escondido. B decide pelo que sente e pelos próprios interesses: aceitar, recusar ou fingir que aceita (por interesse).',
            '',
          ]
        : tipo
          ? [`## Objetivo de A: ${conv.objetivo}`, 'B decide pelo que sente de verdade: aceitar, recusar ou fingir que aceita (por interesse: dinheiro, posição, proteção).', '']
          : [`## Objetivo de A: ${conv.objetivo || 'conversar'}`];
  const user = [
    ...proposta,
    '',
    '## Pessoa A',
    ...profile(world, a, b, tipo === 'conspiracao' || tipo === 'contrato'),
    '',
    '## Pessoa B',
    ...profile(world, b, a, tipo === 'conspiracao' || tipo === 'contrato'),
    '',
    '## Formato',
    '{"falas": [{"quem": "a", "texto": "..."}, {"quem": "b", "texto": "..."}],',
    ' "resultado": {',
    '   "a": {"afinidade": <mudança de -15 a 15 no que A sente por B>, "confianca": <-15 a 15>, "romance": <-10 a 15, se surgiu atração (0 se não)>, "memoria": "o que A vai lembrar desta conversa", "compartilhou": ["ids das memórias de A que A contou para B"]},',
    '   "b": {"afinidade": <-15 a 15>, "confianca": <-15 a 15>, "romance": <-10 a 15>, "memoria": "o que B vai lembrar", "compartilhou": ["ids das memórias de B que B contou para A"]}',
    ' },',
    conv.proposta ? ' "resumo": "uma frase resumindo a conversa",\n "resposta_b": "aceitou|recusou|fingiu_aceitar"}' : ' "resumo": "uma frase resumindo a conversa"}',
  ].join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

export function parseConversation(text: string): { ok: true; outcome: ConversationOutcome } | { ok: false; error: string } {
  const json = extractJson(text);
  if (json === null) return { ok: false, error: 'JSON não encontrado' };
  const r = Outcome.safeParse(json);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  return { ok: true, outcome: { ...r.data, falas: r.data.falas.slice(0, MAX_FALAS) } };
}

const clampDelta = (v: number) => Math.max(-MAX_CONVERSATION_DELTA, Math.min(MAX_CONVERSATION_DELTA, Number.isFinite(v) ? v : 0));

function releaseTask(n: Npc | undefined, partnerId: string): void {
  const t = n?.task;
  if (t && t.phase === 'waiting' && t.action.params.alvo === partnerId) n!.task = null;
}

function removePending(world: World, conv: PendingConversation): void {
  world.pendingConversations = world.pendingConversations.filter((c) => c.id !== conv.id);
  releaseTask(world.npcs[conv.aId], conv.bId);
  releaseTask(world.npcs[conv.bId], conv.aId);
}

export function applyConversation(world: World, conv: PendingConversation, o: ConversationOutcome): void {
  const a = world.npcs[conv.aId];
  const b = world.npcs[conv.bId];
  const now = gameMinutes(world.clock);
  const sides: [Npc, Npc, SideOutcome][] = [
    [a, b, o.resultado.a],
    [b, a, o.resultado.b],
  ];
  for (const [me, other, s] of sides) {
    if (!me?.alive || !other) continue;
    const romance = Math.max(-10, Math.min(15, Number.isFinite(s.romance) ? (s.romance ?? 0) : 0));
    adjustRelation(me, other.id, { afinidade: clampDelta(s.afinidade), confianca: clampDelta(s.confianca), romance });
    if (s.memoria) addMemory(world, me, { timeMin: now, text: s.memoria, importance: 3, source: 'vivido' });
  }
  for (const [me, other, s] of sides) {
    if (!me || !other?.alive) continue;
    for (const id of s.compartilhou) {
      const m = me.memories.find((x) => x.id === id);
      if (!m) continue;
      addMemory(world, other, { timeMin: now, text: `Ouvi de ${me.name}: ${m.text}`, importance: Math.max(1, m.importance - 1), source: 'ouvido', fromNpcId: me.id });
    }
  }
  const start = world.clock.simMs;
  o.falas.forEach((f, i) => {
    world.bubbles.push({ npcId: f.quem === 'a' ? a.id : b.id, text: f.texto, fromSimMs: start + i * FALA_MS, untilSimMs: start + (i + 1) * FALA_MS });
  });
  if (conv.proposta) applyProposal(world, conv, o.resposta_b ?? 'recusou');
  if (a && b) {
    emitEvent(world, { kind: 'conversa', actorId: a.id, targetId: b.id, pos: { ...a.pos }, visibility: 'discreto', importance: 3, description: `${a.name} conversou com ${b.name}` });
  }
  removePending(world, conv);
}

export class ConversationSystem {
  private inFlight = new Set<string>();

  constructor(
    private world: World,
    private gateway: AiGateway,
    private log: ObserverLog,
  ) {}

  update(): void {
    for (const conv of [...this.world.pendingConversations]) {
      if (this.inFlight.has(conv.id)) {
        // enquanto a IA responde, os dois continuam esperando (o gateway tem o próprio timeout)
        for (const [id, partner] of [[conv.aId, conv.bId], [conv.bId, conv.aId]]) {
          const t = this.world.npcs[id]?.task;
          if (t?.phase === 'waiting' && t.action.params.alvo === partner) t.elapsedMs = 0;
        }
        continue;
      }
      this.inFlight.add(conv.id);
      void this.run(conv);
    }
  }

  private async run(conv: PendingConversation): Promise<void> {
    const timeLabel = () => formatGameTime(this.world.clock);
    try {
      const res = await this.gateway.request({ kind: 'conversation', priority: 3, npcId: conv.aId, messages: buildConversationMessages(this.world, conv) });
      const parsed = parseConversation(res.text);
      if (!parsed.ok) throw new Error(`conversa inválida: ${parsed.error}`);
      applyConversation(this.world, conv, parsed.outcome);
      this.log.addConversation({
        timeLabel: timeLabel(),
        aId: conv.aId,
        bId: conv.bId,
        objetivo: conv.objetivo,
        falas: parsed.outcome.falas.map((f) => ({ npcId: f.quem === 'a' ? conv.aId : conv.bId, texto: f.texto })),
        resumo: parsed.outcome.resumo,
      });
    } catch (e) {
      removePending(this.world, conv);
      this.log.addError({ timeLabel: timeLabel(), npcId: conv.aId, message: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    } finally {
      this.inFlight.delete(conv.id);
    }
  }
}
