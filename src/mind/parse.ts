import { z } from 'zod';
import { validateAction, type RawAction } from '../sim/actions/execute';
import type { Npc, PlannedAction, World } from '../sim/types';

export interface Decision {
  pensamento: string;
  intencao: string;
  acoes: PlannedAction[];
  fala?: string;
  dropped: string[];
}

export const MAX_ACTIONS = 3;

/** Remove cercas ```json e pega do primeiro '{' ao último '}'. */
export function extractJson(text: string): unknown | null {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

const DecisionSchema = z.object({
  pensamento: z.string(),
  intencao: z.string(),
  acoes: z.array(z.looseObject({ tipo: z.string() })).min(1),
  fala: z.string().nullish(),
});

export function parseDecision(text: string, world: World, npc: Npc): { ok: true; decision: Decision } | { ok: false; error: string } {
  const json = extractJson(text);
  if (json === null) return { ok: false, error: 'JSON não encontrado' };
  const parsed = DecisionSchema.safeParse(json);
  if (!parsed.success) {
    const why = parsed.error.issues.map((i) => `${i.path.join('.') || '(raiz)'}: ${i.message}`).join('; ');
    return { ok: false, error: `formato inválido — ${why}` };
  }
  const acoes: PlannedAction[] = [];
  const dropped: string[] = [];
  for (const raw of parsed.data.acoes.slice(0, MAX_ACTIONS)) {
    const v = validateAction(world, npc, raw as RawAction);
    if (v.ok) acoes.push(v.action);
    else dropped.push(v.error);
  }
  if (!acoes.length) return { ok: false, error: `nenhuma ação válida — ${dropped.join('; ')}` };
  const fala = parsed.data.fala?.trim();
  return {
    ok: true,
    decision: { pensamento: parsed.data.pensamento, intencao: parsed.data.intencao, acoes, fala: fala || undefined, dropped },
  };
}
