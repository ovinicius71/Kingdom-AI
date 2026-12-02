import type { MemoryEntry, Npc, World } from './types';

export const MAX_MIND_MEMORIES = 40;
export const MAX_BACKGROUND_MEMORIES = 20;
export const SUMMARY_BATCH = 20;
export const KEEP_IMPORTANCE = 8;
export const RELEVANT_COUNT = 12;

export function addMemory(world: World, npc: Npc, m: Omit<MemoryEntry, 'id'>): MemoryEntry {
  const entry: MemoryEntry = { ...m, id: `m${world.nextId++}` };
  npc.memories.push(entry);
  if (!npc.mind && npc.memories.length > MAX_BACKGROUND_MEMORIES) {
    // descarta a de menor importância; no empate, a mais antiga
    let worst = 0;
    for (let i = 1; i < npc.memories.length; i++) {
      const a = npc.memories[i], b = npc.memories[worst];
      if (a.importance < b.importance || (a.importance === b.importance && a.timeMin < b.timeMin)) worst = i;
    }
    npc.memories.splice(worst, 1);
  }
  return entry;
}

export function relevanceScore(m: MemoryEntry, nowMin: number): number {
  return m.importance + 5 * Math.exp(-(nowMin - m.timeMin) / 720);
}

export function selectRelevantMemories(npc: Npc, nowMin: number, n = RELEVANT_COUNT): MemoryEntry[] {
  return [...npc.memories].sort((a, b) => relevanceScore(b, nowMin) - relevanceScore(a, nowMin)).slice(0, n);
}

export function needsSummary(npc: Npc): boolean {
  return npc.mind !== null && npc.memories.length > MAX_MIND_MEMORIES;
}

export function pickForSummary(npc: Npc): MemoryEntry[] {
  return [...npc.memories]
    .filter((m) => m.importance < KEEP_IMPORTANCE)
    .sort((a, b) => a.timeMin - b.timeMin)
    .slice(0, SUMMARY_BATCH);
}
