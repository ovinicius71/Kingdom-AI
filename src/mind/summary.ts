import { z } from 'zod';
import type { AiGateway } from '../ai/gateway';
import type { ChatMessage } from '../ai/types';
import type { ObserverLog } from '../observer/log';
import { formatGameMinutes, formatGameTime } from '../sim/clock';
import { needsSummary, pickForSummary } from '../sim/memory';
import type { MemoryEntry, Npc, NpcId, World } from '../sim/types';
import { extractJson } from './parse';

export function buildSummaryMessages(npc: Npc, batch: MemoryEntry[]): ChatMessage[] {
  const system = [
    'MODO: resumo',
    `Você resume as lembranças antigas de ${npc.name} (${npc.role}) em primeira pessoa, em português do Brasil.`,
    'Mantenha o que importa para relações, segredos, promessas e ressentimentos. Descarte o trivial.',
    'No máximo ~120 palavras. Responda APENAS com JSON: {"resumo": "..."}',
  ].join('\n');
  const user = [
    `Resumo anterior: ${npc.mind?.summary || '(nenhum)'}`,
    '',
    'Lembranças para incorporar:',
    ...batch.map((m) => `- [${formatGameMinutes(m.timeMin)}] ${m.text}`),
  ].join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/** Depois de uma falha, espera este tempo de jogo antes de tentar resumir o mesmo NPC de novo. */
export const SUMMARY_RETRY_SIM_MS = 60_000;

const SummarySchema = z.object({ resumo: z.string().min(1) });

export class SummarySystem {
  private inFlight = new Set<NpcId>();
  private retryAt = new Map<NpcId, number>();

  constructor(
    private world: World,
    private gateway: AiGateway,
    private log: ObserverLog,
  ) {}

  update(): void {
    for (const npc of Object.values(this.world.npcs)) {
      if (!npc.alive || this.inFlight.has(npc.id) || !needsSummary(npc)) continue;
      if ((this.retryAt.get(npc.id) ?? -Infinity) > this.world.clock.simMs) continue;
      const batch = pickForSummary(npc);
      if (!batch.length) continue;
      this.inFlight.add(npc.id);
      void this.run(npc, batch);
    }
  }

  private async run(npc: Npc, batch: MemoryEntry[]): Promise<void> {
    try {
      const res = await this.gateway.request({ kind: 'summary', priority: 3, dedupeKey: `summary:${npc.id}`, npcId: npc.id, messages: buildSummaryMessages(npc, batch) });
      const parsed = SummarySchema.safeParse(extractJson(res.text));
      if (!parsed.success) throw new Error('resumo inválido');
      if (npc.mind) npc.mind.summary = parsed.data.resumo;
      const ids = new Set(batch.map((m) => m.id));
      npc.memories = npc.memories.filter((m) => !ids.has(m.id));
      this.retryAt.delete(npc.id);
    } catch (e) {
      this.retryAt.set(npc.id, this.world.clock.simMs + SUMMARY_RETRY_SIM_MS);
      this.log.addError({ timeLabel: formatGameTime(this.world.clock), npcId: npc.id, message: `Resumo de memória falhou: ${e instanceof Error ? e.message : String(e)}` });
    } finally {
      this.inFlight.delete(npc.id);
    }
  }
}
