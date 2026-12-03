import type { AiGateway } from '../ai/gateway';
import { SupersededError, type ChatMessage, type TaskKind } from '../ai/types';
import type { ObserverLog } from '../observer/log';
import { formatGameTime } from '../sim/clock';
import { witnessesOf } from '../sim/events';
import type { Rng } from '../sim/rng';
import { isCriticalHunger } from '../sim/routine';
import type { Npc, NpcId, World } from '../sim/types';
import { applyInvestigation, applyOrderDecision, describeDecree, isFree, reassignOrphanOrders } from '../sim/economy/orders';
import type { Order } from '../sim/economy/types';
import { addChatLine } from '../sim/audiences';
import { gameMinutes } from '../sim/clock';
import type { Decree } from '../sim/economy/types';
import { addMemory } from '../sim/memory';
import { adjustRelation } from '../sim/relations';
import { ConversationSystem } from './conversation';
import { buildKingChatMessages, MAX_FALA, parseKingChat, type KingChatReply } from './king-chat';
import { buildInvestigationMessages, buildOrderMessages, parseInvestigation, parseOrderDecision, type ParsedOrderDecision } from './order-decision';
import { parseDecision, type Decision } from './parse';
import { buildThinkMessages } from './prompt';
import { SummarySystem } from './summary';
import { buildArrangedMessages, parseArranged } from './arranged-marriage';
import { answerArrangement, commonerAccepts } from '../sim/family/arranged';
import type { Arrangement } from '../sim/types';

export const THINK_MIN_MS = 30_000;
export const THINK_MAX_MS = 60_000;
export const IMPORTANT_THRESHOLD = 7;
export const IMPORTANT_COOLDOWN_MS = 10_000;
export const BUBBLE_MS = 4000;
/** Quantos NPCs têm "a vez" (pensam e agem) ao mesmo tempo. */
export const MAX_ACTIVE_TURNS = 4;
/** Uma vez dura no máximo isto (tempo real ativo); depois passa adiante. */
/** Vez máxima: cabe um plano de ~3 ações no passo de 1,5 tile/s (ida + meia hora de jogo no lugar). */
export const TURN_MAX_MS = 120_000;

/** Sob carga (fila do local ou, no modo só nuvem, da nuvem), os NPCs pensam com menos frequência (até 2x mais devagar). */
export function loadMultiplier(pendingLocal: number): number {
  return 1 + Math.min(1, pendingLocal / 5);
}

const eventSeq = (id: string) => Number(id.slice(1)) || 0;

export class MindSystem {
  activeMs = 0;
  private lastEventSeq = 0;
  private pendingImportant = new Set<NpcId>();
  /** NPCs com a vez → quando a receberam (activeMs). */
  private turns = new Map<NpcId, number>();
  private ordersInFlight = new Set<string>();
  private arrangementsInFlight = new Set<string>();
  private chatPending = new Set<NpcId>();
  private conversations: ConversationSystem;
  private summaries: SummarySystem;

  constructor(
    private world: World,
    private gateway: AiGateway,
    private log: ObserverLog,
    private rng: Rng,
  ) {
    this.conversations = new ConversationSystem(world, gateway, log);
    this.summaries = new SummarySystem(world, gateway, log);
  }

  /** Chamado a cada quadro com o tempo real decorrido. */
  update(realDtMs: number): void {
    if (this.world.clock.paused || this.world.economy.gameOver) return;
    this.activeMs += realDtMs;
    this.scanImportantEvents();
    this.releaseFinishedTurns();

    // reações a eventos importantes furam a fila e não ocupam vaga
    for (const npc of Object.values(this.world.npcs)) {
      if (!npc.mind || !npc.alive || npc.mind.thinking || !this.pendingImportant.has(npc.id)) continue;
      this.pendingImportant.delete(npc.id);
      void this.think(npc, 'think_important', 2);
    }
    this.grantTurns();
    this.processOrders();
    this.processArrangements();
    this.conversations.update();
    this.summaries.update();
  }

  /** Casamentos arranjados esperando resposta: cada noivo com mente decide (fura a fila, não ocupa vaga). */
  private processArrangements(): void {
    for (const arr of this.world.arrangements) {
      if (arr.status !== 'pendente') continue;
      for (const id of [arr.aId, arr.bId]) {
        const key = `${arr.id}:${id}`;
        const npc = this.world.npcs[id];
        if (arr.respostas[id] !== undefined || !npc?.mind || !npc.alive || this.arrangementsInFlight.has(key)) continue;
        this.arrangementsInFlight.add(key);
        void this.decideArrangement(arr, npc, key);
      }
    }
  }

  private async decideArrangement(arr: Arrangement, npc: Npc, key: string): Promise<void> {
    const base = { kind: 'order', priority: 2, npcId: npc.id } as const;
    const timeLabel = () => formatGameTime(this.world.clock);
    let decision: { aceita: boolean; pensamento: string; fala: string } | null = null;
    try {
      const res = await this.gateway.request({ ...base, messages: buildArrangedMessages(this.world, arr, npc) });
      const parsed = parseArranged(res.text);
      if (parsed.ok) decision = parsed.decision;
      else this.log.addError({ timeLabel: timeLabel(), npcId: npc.id, message: `Resposta ao casamento inválida: ${parsed.error}` });
    } catch (e) {
      this.log.addError({ timeLabel: timeLabel(), npcId: npc.id, message: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    } finally {
      this.arrangementsInFlight.delete(key);
    }
    // sem resposta válida da IA, decide como quem não tem mente
    const d = decision ?? { aceita: commonerAccepts(npc), pensamento: '(sem decisão da IA)', fala: '' };
    answerArrangement(this.world, arr.id, npc.id, d.aceita, d.fala);
    this.log.addThought({ timeLabel: timeLabel(), npcId: npc.id, kind: 'ordem', pensamento: d.pensamento, intencao: `Casamento arranjado → ${d.aceita ? 'aceitou' : 'recusou'}`, acoes: [], dropped: [], provider: 'fake', model: '' });
  }

  /** Ordens do rei aguardando: o responsável decide como executar (fura a fila, não ocupa vaga). */
  private processOrders(): void {
    reassignOrphanOrders(this.world);
    for (const order of this.world.economy.orders) {
      if (order.status !== 'aguardando' || !order.responsibleId || this.ordersInFlight.has(order.id)) continue;
      const npc = this.world.npcs[order.responsibleId];
      if (!npc?.alive) continue;
      this.ordersInFlight.add(order.id);
      if (order.decree.kind === 'investigar') void this.decideInvestigation(order, npc);
      else void this.decideOrder(order, npc);
    }
  }

  private async decideInvestigation(order: Order, npc: Npc): Promise<void> {
    const base = { kind: 'order', priority: 2, npcId: npc.id } as const;
    const timeLabel = () => formatGameTime(this.world.clock);
    let decision: { pensamento: string; relato: string; verdade: boolean } | null = null;
    let provider: Parameters<ObserverLog['addThought']>[0]['provider'] = 'fake';
    let model = '';
    try {
      const messages = buildInvestigationMessages(this.world, order, npc);
      let res = await this.gateway.request({ ...base, messages });
      let parsed = parseInvestigation(res.text);
      if (!parsed.ok) {
        res = await this.gateway.request({
          ...base,
          messages: [...messages, { role: 'assistant', content: res.text }, { role: 'user', content: `Sua resposta foi inválida: ${parsed.error}. Responda apenas com o JSON no formato pedido.` }],
        });
        parsed = parseInvestigation(res.text);
      }
      provider = res.provider;
      model = res.model;
      if (parsed.ok) decision = parsed.decision;
      else this.log.addError({ timeLabel: timeLabel(), npcId: npc.id, message: `Investigação inválida: ${parsed.error}` });
    } catch (e) {
      this.log.addError({ timeLabel: timeLabel(), npcId: npc.id, message: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    } finally {
      this.ordersInFlight.delete(order.id);
    }
    if (order.status !== 'aguardando' || order.responsibleId !== npc.id || !isFree(npc)) return;
    const d = decision ?? { pensamento: '(sem decisão da IA)', relato: 'Não encontrei nada, majestade.', verdade: false };
    applyInvestigation(this.world, order, d);
    this.log.addThought({
      timeLabel: timeLabel(),
      npcId: npc.id,
      kind: 'ordem',
      pensamento: d.pensamento,
      intencao: `${describeDecree(order.decree)} → ${d.verdade ? 'contou a verdade' : 'mentiu ou escondeu'}`,
      acoes: [],
      dropped: [],
      provider,
      model,
    });
  }

  private async decideOrder(order: Order, npc: Npc): Promise<void> {
    const base = { kind: 'order', priority: 2, npcId: npc.id } as const;
    const timeLabel = () => formatGameTime(this.world.clock);
    let decision: ParsedOrderDecision | null = null;
    let provider: Parameters<ObserverLog['addThought']>[0]['provider'] = 'fake';
    let model = '';
    try {
      const messages = buildOrderMessages(this.world, order, npc);
      let res = await this.gateway.request({ ...base, messages });
      let parsed = parseOrderDecision(res.text);
      if (!parsed.ok) {
        res = await this.gateway.request({
          ...base,
          messages: [...messages, { role: 'assistant', content: res.text }, { role: 'user', content: `Sua resposta foi inválida: ${parsed.error}. Responda apenas com o JSON no formato pedido.` }],
        });
        parsed = parseOrderDecision(res.text);
      }
      provider = res.provider;
      model = res.model;
      if (parsed.ok) decision = parsed.decision;
      else this.log.addError({ timeLabel: timeLabel(), npcId: npc.id, message: `Decisão de ordem inválida: ${parsed.error}` });
    } catch (e) {
      this.log.addError({ timeLabel: timeLabel(), npcId: npc.id, message: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    } finally {
      this.ordersInFlight.delete(order.id);
    }
    // a ordem pode ter sido reatribuída enquanto a IA pensava
    if (order.status !== 'aguardando' || order.responsibleId !== npc.id || !isFree(npc)) return;
    const d = decision ?? { modo: 'bem' as const, percentual: 0, relato: 'Feito, majestade.', pensamento: '(sem decisão da IA)' };
    applyOrderDecision(this.world, order, d);
    this.log.addThought({
      timeLabel: timeLabel(),
      npcId: npc.id,
      kind: 'ordem',
      pensamento: d.pensamento,
      intencao: `Ordem: ${describeDecree(order.decree)} → ${d.modo}${d.modo === 'desviar' ? ` (${d.percentual}%)` : ''}`,
      acoes: [],
      dropped: [],
      provider,
      model,
    });
  }

  isAwaitingReply(npcId: NpcId): boolean {
    return this.chatPending.has(npcId);
  }

  /** O rei fala com um súdito. Funciona com o jogo pausado; uma mensagem por vez por NPC. */
  async sendKingMessage(npcId: NpcId, text: string): Promise<{ ok: true; ordem: Decree | null } | { ok: false; error: string }> {
    const npc = this.world.npcs[npcId];
    if (!npc?.mind || !npc.alive) return { ok: false, error: 'Essa pessoa não pode conversar com o rei.' };
    if (this.chatPending.has(npcId)) return { ok: false, error: 'Espere a resposta antes de falar de novo.' };
    const t = text.trim().slice(0, MAX_FALA);
    if (!t) return { ok: false, error: 'Escreva alguma coisa.' };
    addChatLine(this.world, npcId, 'rei', t);
    this.chatPending.add(npcId);
    const timeLabel = () => formatGameTime(this.world.clock);
    const base = { kind: 'king_chat', priority: 1, npcId } as const;
    try {
      const messages = buildKingChatMessages(this.world, npc, t);
      let res = await this.gateway.request({ ...base, messages });
      let parsed = parseKingChat(res.text, this.world);
      if (!parsed.ok && npc.alive) {
        res = await this.gateway.request({
          ...base,
          messages: [...messages, { role: 'assistant', content: res.text }, { role: 'user', content: `Sua resposta foi inválida: ${parsed.error}. Responda apenas com o JSON no formato pedido.` }],
        });
        parsed = parseKingChat(res.text, this.world);
      }
      if (!npc.alive) return { ok: false, error: `${npc.name} não pode mais responder.` };
      if (!parsed.ok) {
        addChatLine(this.world, npcId, 'npc', '(sem resposta)');
        this.log.addError({ timeLabel: timeLabel(), npcId, message: `Resposta do chat inválida: ${parsed.error}` });
        return { ok: false, error: 'Sem resposta.' };
      }
      this.applyChatReply(npc, t, parsed.reply, res.provider, res.model);
      return { ok: true, ordem: parsed.reply.ordem };
    } catch (e) {
      if (npc.alive) addChatLine(this.world, npcId, 'npc', '(sem resposta)');
      this.log.addError({ timeLabel: timeLabel(), npcId, message: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
      return { ok: false, error: 'Sem resposta.' };
    } finally {
      this.chatPending.delete(npcId);
    }
  }

  private applyChatReply(npc: Npc, kingText: string, r: KingChatReply, provider: Parameters<ObserverLog['addThought']>[0]['provider'], model: string): void {
    const now = gameMinutes(this.world.clock);
    addChatLine(this.world, npc.id, 'npc', r.fala);
    addMemory(this.world, npc, { timeMin: now, text: r.memoria || `O rei me disse: "${kingText.slice(0, 120)}"`, importance: 5, source: 'vivido' });
    if (r.promessa) addMemory(this.world, npc, { timeMin: now, text: `Prometi ao rei: ${r.promessa}`, importance: 7, source: 'vivido' });
    adjustRelation(npc, 'rei', { afinidade: r.afinidade });
    this.log.addThought({
      timeLabel: formatGameTime(this.world.clock),
      npcId: npc.id,
      kind: 'chat',
      pensamento: r.pensamento,
      intencao: `Respondeu ao rei: "${r.fala}"`,
      acoes: [],
      dropped: [],
      provider,
      model,
    });
  }

  /** Quem tem a vez agora (para o observador e testes). */
  activeTurns(): NpcId[] {
    return [...this.turns.keys()];
  }

  /** A vez acaba quando o NPC terminou o que planejou (ou depois de TURN_MAX_MS). */
  private releaseFinishedTurns(): void {
    for (const [id, grantedAt] of this.turns) {
      const npc = this.world.npcs[id];
      const mind = npc?.mind;
      const t = npc?.task;
      const busy = !!mind && (mind.thinking || mind.plan.length > 0 || (!!t && (t.fromPlan || t.phase === 'waiting')));
      if (npc?.alive && busy && this.activeMs - grantedAt < TURN_MAX_MS) continue;
      this.turns.delete(id);
      if (mind) {
        const load = loadMultiplier(Math.max(this.gateway.pendingCount('local'), this.gateway.pendingCount('cloud')));
        mind.nextThinkAtMs = this.activeMs + this.rng.int(THINK_MIN_MS, THINK_MAX_MS) * load;
      }
    }
  }

  /** Dá a vez a quem espera há mais tempo, até preencher as vagas. */
  private grantTurns(): void {
    const free = MAX_ACTIVE_TURNS - this.turns.size;
    if (free <= 0) return;
    const candidates = Object.values(this.world.npcs)
      .filter((n) => n.mind && n.alive && n.status === 'livre' && !n.mind.thinking && !this.turns.has(n.id) && this.activeMs >= n.mind.nextThinkAtMs && n.task?.phase !== 'waiting')
      .sort((a, b) => a.mind!.nextThinkAtMs - b.mind!.nextThinkAtMs)
      .slice(0, free);
    for (const npc of candidates) {
      this.turns.set(npc.id, this.activeMs);
      void this.think(npc, 'think', 3);
    }
  }

  private scanImportantEvents(): void {
    for (const e of this.world.events) {
      const seq = eventSeq(e.id);
      if (seq <= this.lastEventSeq) continue;
      this.lastEventSeq = seq;
      if (e.importance < IMPORTANT_THRESHOLD) continue;
      const involved = new Set([e.actorId, ...(e.targetId ? [e.targetId] : []), ...witnessesOf(this.world, e), ...(e.notified ?? [])]);
      for (const id of involved) {
        const n = this.world.npcs[id];
        if (!n?.mind || !n.alive) continue;
        if (this.activeMs - n.mind.lastImportantTriggerMs < IMPORTANT_COOLDOWN_MS) continue;
        n.mind.lastImportantTriggerMs = this.activeMs;
        this.pendingImportant.add(id);
      }
    }
  }

  private async think(npc: Npc, kind: TaskKind, priority: 2 | 3): Promise<void> {
    const mind = npc.mind!;
    mind.thinking = true;
    const base = { kind, priority, dedupeKey: `think:${npc.id}`, npcId: npc.id } as const;
    try {
      const messages = buildThinkMessages(this.world, npc);
      let res = await this.gateway.request({ ...base, messages });
      let parsed = parseDecision(res.text, this.world, npc);
      if (!parsed.ok) {
        const retry: ChatMessage[] = [
          ...messages,
          { role: 'assistant', content: res.text },
          { role: 'user', content: `Sua resposta foi inválida: ${parsed.error}. Responda apenas com o JSON no formato pedido.` },
        ];
        res = await this.gateway.request({ ...base, messages: retry });
        parsed = parseDecision(res.text, this.world, npc);
      }
      if (!parsed.ok) {
        this.log.addError({ timeLabel: formatGameTime(this.world.clock), npcId: npc.id, message: `Decisão inválida: ${parsed.error}` });
      } else if (npc.alive) {
        this.apply(npc, parsed.decision, res.provider, res.model);
      }
    } catch (e) {
      if (!(e instanceof SupersededError)) {
        this.log.addError({ timeLabel: formatGameTime(this.world.clock), npcId: npc.id, message: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
      }
    } finally {
      mind.thinking = false;
    }
  }

  private apply(npc: Npc, d: Decision, provider: Parameters<ObserverLog['addThought']>[0]['provider'], model: string): void {
    const mind = npc.mind!;
    mind.currentThought = d.pensamento;
    mind.intention = d.intencao;
    mind.plan = [...d.acoes];
    const t = npc.task;
    const keep = t && (t.fromPlan || t.phase === 'waiting' || (t.action.tipo === 'comer' && isCriticalHunger(npc)));
    if (t && !keep) npc.task = null;
    if (d.fala) this.world.bubbles.push({ npcId: npc.id, text: d.fala, untilSimMs: this.world.clock.simMs + BUBBLE_MS });
    this.log.addThought({
      timeLabel: formatGameTime(this.world.clock),
      npcId: npc.id,
      pensamento: d.pensamento,
      intencao: d.intencao,
      acoes: d.acoes,
      dropped: d.dropped,
      provider,
      model,
    });
  }
}
