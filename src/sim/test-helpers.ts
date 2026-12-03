import { createEconomy } from './economy/index';
import { createDefaultMap } from './map';
import { createKing } from './regicide/king';
import type { Npc, World } from './types';

let counter = 0;

/** NPC mínimo para testes. `mind: true` cria um MindState vazio. */
export function mkNpc(over: { mind?: boolean } & Partial<Omit<Npc, 'mind'>> = {}): Npc {
  const { mind, ...rest } = over;
  const id = rest.id ?? `npc_t${++counter}`;
  return {
    id,
    name: rest.name ?? id,
    age: 30,
    role: 'camponês',
    sexo: 'm',
    home: 'casa_1',
    workplace: 'fazendas',
    pos: { x: 10, y: 10 },
    traits: { lealdade: 50, ganancia: 50, ambicao: 50, honestidade: 50, coragem: 50, compaixao: 50, vaidade: 50 },
    needs: { fome: 0, energia: 100 },
    purse: 10,
    alive: true,
    memories: [],
    relations: {},
    task: null,
    satisfacao: 60,
    status: 'livre',
    mind: mind
      ? { persona: '', bio: '', summary: '', currentThought: '', intention: '', plan: [], thinking: false, nextThinkAtMs: 0, lastImportantTriggerMs: -Infinity }
      : null,
    ...rest,
  };
}

export function mkWorld(npcs: Npc[]): World {
  const map = createDefaultMap(20);
  return {
    clock: { simMs: 0, speed: 1, paused: false },
    map,
    npcs: Object.fromEntries(npcs.map((n) => [n.id, n])),
    events: [],
    pendingConversations: [],
    bubbles: [],
    rngState: 1,
    nextId: 1,
    economy: createEconomy(),
    seed: 1,
    audiences: [],
    kingChats: {},
    king: createKing(map),
    conspiracies: [],
    contracts: [],
    couples: [],
    affairs: [],
    arrangements: [],
  };
}
