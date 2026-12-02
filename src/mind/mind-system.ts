import type { AiGateway } from '../ai/gateway';
import { SupersededError, type ChatMessage, type TaskKind } from '../ai/types';
import type { ObserverLog } from '../observer/log';
import { formatGameTime } from '../sim/clock';
import { witnessesOf } from '../sim/events';
import type { Rng } from '../sim/rng';
import { isCriticalHunger } from '../sim/routine';
import type { Npc, NpcId, World } from '../sim/types';
import { ConversationSystem } from './conversation';
import { parseDecision, type Decision } from './parse';
import { buildThinkMessages } from './prompt';
import { SummarySystem } from './summary';

export const THINK_MIN_MS = 30_000;
export const THINK_MAX_MS = 60_000;
export const IMPORTANT_THRESHOLD = 7;
export const IMPORTANT_COOLDOWN_MS = 10_000;
export const BUBBLE_MS = 4000;

/** Sob carga (fila do local ou, no modo só nuvem, da nuvem), os NPCs pensam com menos frequência (até 2x mais devagar). */
export function loadMultiplier(pendingLocal: number): number {
  return 1 + Math.min(1, pendingLocal / 5);
}

const eventSeq = (id: string) => Number(id.slice(1)) || 0;

export class MindSystem {
  activeMs = 0;
  private lastEventSeq = 0;
  private pendingImportant = new Set<NpcId>();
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
    if (this.world.clock.paused) return;
    this.activeMs += realDtMs;
    this.scanImportantEvents();

    for (const npc of Object.values(this.world.npcs)) {
      const mind = npc.mind;
      if (!mind || !npc.alive || mind.thinking) continue;
      if (this.pendingImportant.has(npc.id)) {
        this.pendingImportant.delete(npc.id);
        void this.think(npc, 'think_important', 2);
      } else if (this.activeMs >= mind.nextThinkAtMs) {
        void this.think(npc, 'think', 3);
      }
    }
    this.conversations.update();
    this.summaries.update();
  }

  private scanImportantEvents(): void {
    for (const e of this.world.events) {
      const seq = eventSeq(e.id);
      if (seq <= this.lastEventSeq) continue;
      this.lastEventSeq = seq;
      if (e.importance < IMPORTANT_THRESHOLD) continue;
      const involved = new Set([e.actorId, ...(e.targetId ? [e.targetId] : []), ...witnessesOf(this.world, e)]);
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
      mind.nextThinkAtMs = this.activeMs + this.rng.int(THINK_MIN_MS, THINK_MAX_MS) * loadMultiplier(Math.max(this.gateway.pendingCount('local'), this.gateway.pendingCount('cloud')));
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
