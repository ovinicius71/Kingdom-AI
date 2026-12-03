import { gameMinutes } from '../clock';
import { emitEvent } from '../events';
import { addMemory } from '../memory';
import { personaFromTraits } from '../promotion';
import { withRng } from '../rng';
import { proclaim } from '../royal';
import type { Npc, NpcId, Traits, World } from '../types';
import { isRoyal, spouseOf } from './couples';
import { FEMALE_NAMES, isFertile, MALE_NAMES } from './people';

export const GRAVIDEZ_MIN = 3 * 1440;
export const GRAVIDEZ_CHANCE = 0.08;
export const GRAVIDEZ_CASO_CHANCE = 0.03;
export const MAX_FILHOS = 3;
export const MAX_MINDS = 20;

/** Fator de natalidade pela comida: 0 quase sem comida, 0,5 com pouca, 1 no resto. */
function foodFactor(world: World): number {
  const alive = Object.values(world.npcs).filter((n) => n.alive).length;
  const days = alive ? world.economy.food / alive : 0;
  return days < 2 ? 0 : days < 6 ? 0.5 : 1;
}

const TITULOS = new Set(['Chanceler', 'Barão', 'Baronesa', 'Capitã', 'Capitão', 'Padre', 'Mestre', 'Lorde', 'Lady', 'Príncipe', 'Princesa', 'Dom', 'Dona']);
/** Primeiro nome sem título nem profissão ("Capitã Brunhilda" → "Brunhilda", "Inês, filha de Tomé" → "Inês"). */
export const firstName = (n: Npc) =>
  n.name.split(',')[0].replace(/\s*\(.*?\)\s*/g, ' ').trim().split(' ').find((w) => !TITULOS.has(w)) ?? n.name;
const free = (n: Npc | undefined): n is Npc => !!n && n.alive && n.status === 'livre';

function filhosJuntos(world: World, mae: Npc, paiId: NpcId): number {
  return Object.values(world.npcs).filter((n) => n.maeId === mae.id && (n.paiId === paiId || n.paiVerdadeiroId === paiId)).length;
}

function engravidar(world: World, mae: Npc, paiVerdadeiro: Npc): void {
  const now = gameMinutes(world.clock);
  mae.gravidaAteMin = now + GRAVIDEZ_MIN;
  mae.gravidaDeId = paiVerdadeiro.id;
  emitEvent(world, { kind: 'gravidez', actorId: mae.id, pos: { ...mae.pos }, visibility: 'publico', importance: 4, description: `${mae.name} está grávida` });
  if (spouseOf(world, mae.id)?.id !== paiVerdadeiro.id) {
    addMemory(world, mae, { timeMin: now, text: `O filho que espero é de ${paiVerdadeiro.name}`, importance: 7, source: 'vivido' });
    addMemory(world, paiVerdadeiro, { timeMin: now, text: `O filho que ${mae.name} espera é meu`, importance: 7, source: 'vivido' });
  }
}

/** Às 6h: casais casados (e amantes, em segredo) podem engravidar. */
export function dailyPregnancies(world: World, roll: () => number = () => withRng(world, (r) => r.next())): void {
  const fator = foodFactor(world);
  const pares: [NpcId, NpcId, number][] = [
    ...world.couples.filter((c) => c.estado === 'casados').map((c): [NpcId, NpcId, number] => [c.aId, c.bId, GRAVIDEZ_CHANCE]),
    ...world.affairs.map((f): [NpcId, NpcId, number] => [f.aId, f.bId, GRAVIDEZ_CASO_CHANCE]),
  ];
  for (const [x, y, chance] of pares) {
    const [a, b] = [world.npcs[x], world.npcs[y]];
    if (!free(a) || !free(b) || a.sexo === b.sexo) continue;
    const [mae, pai] = a.sexo === 'f' ? [a, b] : [b, a];
    if (!isFertile(mae) || mae.gravidaAteMin !== undefined || filhosJuntos(world, mae, pai.id) >= MAX_FILHOS) continue;
    if (roll() < chance * fator) engravidar(world, mae, pai);
  }
}

/** Por hora: grávidas no fim da gestação dão à luz. */
export function hourlyBirths(world: World): void {
  const now = gameMinutes(world.clock);
  for (const mae of Object.values(world.npcs)) {
    if (!mae.alive || mae.gravidaAteMin === undefined || mae.gravidaAteMin > now) continue;
    const verdadeiro = mae.gravidaDeId;
    createChild(world, mae, spouseOf(world, mae.id)?.id, verdadeiro); // mãe solteira: sem pai oficial
  }
}

const clampT = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** Nasce uma criança: mora com a mãe, herda os traços, e nasce com mente se um dos pais tem (até MAX_MINDS). */
export function createChild(world: World, mae: Npc, paiOficialId: NpcId | undefined, paiVerdadeiroId: NpcId | undefined): Npc {
  const now = gameMinutes(world.clock);
  const pai = paiVerdadeiroId ? world.npcs[paiVerdadeiroId] : undefined;
  const oficial = paiOficialId ? world.npcs[paiOficialId] : undefined;
  const { sexo, first, ruido } = withRng(world, (r) => {
    const s: 'f' | 'm' = r.next() < 0.5 ? 'f' : 'm';
    const traitsNoise = Array.from({ length: 7 }, () => r.int(-10, 10));
    return { sexo: s, first: r.pick(s === 'f' ? FEMALE_NAMES : MALE_NAMES), ruido: traitsNoise };
  });
  const keys = Object.keys(mae.traits) as (keyof Traits)[];
  const traits = Object.fromEntries(keys.map((k, i) => [k, clampT(((mae.traits[k] + (pai ?? mae).traits[k]) / 2) + ruido[i])])) as unknown as Traits;
  const de = oficial ?? mae;
  const comMente = !!(mae.mind || pai?.mind) && Object.values(world.npcs).filter((n) => n.alive && n.mind).length < MAX_MINDS;
  const id = `nasc_${world.nextId++}`;
  const child: Npc = {
    id,
    name: `${first}, ${sexo === 'f' ? 'filha' : 'filho'} de ${firstName(de)}`,
    sexo,
    age: 0,
    role: 'criança',
    home: mae.home,
    workplace: mae.home,
    pos: { ...mae.pos },
    traits,
    needs: { fome: 0, energia: 100 },
    purse: 0,
    alive: true,
    memories: [],
    relations: {},
    task: null,
    satisfacao: 60,
    status: 'livre',
    maeId: mae.id,
    ...(paiOficialId ? { paiId: paiOficialId } : {}),
    ...(paiVerdadeiroId && paiVerdadeiroId !== paiOficialId ? { paiVerdadeiroId } : {}),
    nasceuMin: now,
    mind: comMente
      ? {
          persona: personaFromTraits(traits),
          bio: `${sexo === 'f' ? 'Filha' : 'Filho'} de ${mae.name}${oficial ? ` e ${oficial.name}` : ''}. Nasceu e cresceu no reino.`,
          summary: '',
          currentThought: '',
          intention: '',
          plan: [],
          thinking: false,
          nextThinkAtMs: 0,
          lastImportantTriggerMs: -Infinity,
        }
      : null,
  };
  world.npcs[id] = child;
  // afeto mútuo com os pais (o oficial e, se diferente, o verdadeiro)
  for (const p of [mae, oficial, pai].filter((x): x is Npc => !!x)) {
    child.relations[p.id] = { afinidade: 60, confianca: 60, medo: 0, romance: 0 };
    p.relations[id] = { afinidade: 60, confianca: 60, medo: 0, romance: 0 };
  }
  child.relations.rei = { afinidade: Math.round((traits.lealdade - 50) / 2), confianca: 30, medo: 20, romance: 0 };
  delete mae.gravidaAteMin;
  delete mae.gravidaDeId;
  const desc = `Nasceu ${child.name}`;
  if (isRoyal(mae.id) || (oficial && isRoyal(oficial.id))) proclaim(world, 'nascimento', desc, 6);
  else emitEvent(world, { kind: 'nascimento', actorId: mae.id, targetId: id, pos: { ...mae.pos }, visibility: 'publico', importance: 5, description: desc });
  return child;
}
