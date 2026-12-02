import { hourOfDay } from '../clock';
import { isNight } from '../routine';
import type { Npc, NpcId, Vec2, World } from '../types';

export type ParamKind = 'npc' | 'location' | 'gold' | 'text';

export interface ParamSpec { name: string; kind: ParamKind; required: boolean; descricao: string }

export type Destination = { kind: 'pos'; pos: Vec2 } | { kind: 'npc'; id: NpcId } | null;

export interface ActionDef {
  tipo: string;
  descricao: string;
  params: ParamSpec[];
  durationMs: number;
  /** true = ação de rotina (também disponível para a mente). */
  routine: boolean;
  /** Para onde ir antes de agir (null = age onde está). */
  destination(world: World, actor: Npc, params: Record<string, string | number>): Destination;
  /** Aplica o efeito ao fim de `performing`. */
  execute(world: World, actor: Npc, params: Record<string, string | number>): void;
  /** Se true ao fim da duração, repete mais um bloco de `durationMs`. */
  extendWhile?(world: World, actor: Npc): boolean;
}

const LOCAL: ParamSpec = { name: 'local', kind: 'location', required: true, descricao: 'id do local' };

const toLocation = (world: World, params: Record<string, string | number>): Destination => {
  const l = world.map.locations[String(params.local)];
  return l ? { kind: 'pos', pos: { ...l.entry } } : null;
};

const routineDefs: ActionDef[] = [
  {
    tipo: 'ir_a',
    descricao: 'ir até um local',
    params: [LOCAL],
    durationMs: 0,
    routine: true,
    destination: (w, _a, p) => toLocation(w, p),
    execute: () => {},
  },
  {
    tipo: 'comer',
    descricao: 'comer (no mercado custa 1 de ouro; em casa é de graça)',
    params: [{ ...LOCAL, required: false }],
    durationMs: 10_000,
    routine: true,
    destination: (w, a, p) => toLocation(w, { local: p.local ?? a.home }),
    execute: (_w, a, p) => {
      a.needs.fome = 0;
      if (p.local === 'mercado' && a.purse >= 1) a.purse -= 1;
    },
  },
  {
    tipo: 'descansar',
    descricao: 'descansar ou dormir em casa',
    params: [],
    durationMs: 20_000,
    routine: true,
    destination: (w, a) => toLocation(w, { local: a.home }),
    execute: () => {},
    extendWhile: (w, a) => isNight(hourOfDay(w.clock)) && a.needs.energia < 100,
  },
  {
    tipo: 'trabalhar',
    descricao: 'trabalhar no seu local de trabalho',
    params: [],
    durationMs: 40_000,
    routine: true,
    destination: (w, a) => toLocation(w, { local: a.workplace }),
    execute: () => {},
  },
];

export const ACTIONS: Record<string, ActionDef> = Object.fromEntries(routineDefs.map((d) => [d.tipo, d]));
