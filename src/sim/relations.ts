import type { Npc, NpcId, Relation } from './types';

export function defaultRelation(otherId: NpcId): Relation {
  return { afinidade: 0, confianca: 30, medo: otherId === 'rei' ? 20 : 0, romance: 0 };
}

export function getRelation(npc: Npc, otherId: NpcId): Relation {
  return (npc.relations[otherId] ??= defaultRelation(otherId));
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function adjustRelation(npc: Npc, otherId: NpcId, delta: Partial<Relation>): Relation {
  const r = getRelation(npc, otherId);
  r.afinidade = clamp(r.afinidade + (delta.afinidade ?? 0), -100, 100);
  r.confianca = clamp(r.confianca + (delta.confianca ?? 0), 0, 100);
  r.medo = clamp(r.medo + (delta.medo ?? 0), 0, 100);
  r.romance = clamp(r.romance + (delta.romance ?? 0), 0, 100);
  return r;
}

function afinidadeText(v: number): string {
  if (v <= -60) return 'odeia';
  if (v <= -20) return 'não gosta';
  if (v < 20) return 'é indiferente';
  if (v < 60) return 'gosta';
  return 'gosta muito';
}

function nivel(v: number): string {
  if (v < 20) return 'nada';
  if (v < 40) return 'pouco';
  if (v < 70) return 'razoavelmente';
  return 'muito';
}

/** Texto curto em pt-BR para o prompt. */
export function describeRelation(r: Relation): string {
  const parts = [`${afinidadeText(r.afinidade)} (afinidade ${Math.round(r.afinidade)})`, `confia ${nivel(r.confianca)} (${Math.round(r.confianca)})`];
  if (r.medo >= 20) parts.push(`teme ${nivel(r.medo)} (${Math.round(r.medo)})`);
  if (r.romance >= 10) parts.push(`atração ${nivel(r.romance)} (${Math.round(r.romance)})`);
  return parts.join(', ');
}
