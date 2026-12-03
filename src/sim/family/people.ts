import type { Npc, NpcId, World } from '../types';

export const FEMALE_NAMES = ['Ana', 'Maria', 'Inês', 'Clara', 'Teresa', 'Leonor', 'Joana', 'Catarina', 'Branca', 'Constança', 'Urraca', 'Isabel', 'Guiomar', 'Aldonça', 'Sancha'];
export const MALE_NAMES = ['João', 'Pedro', 'Lucas', 'Martim', 'Afonso', 'Duarte', 'Rui', 'Henrique', 'Gil', 'Nuno', 'Vasco', 'Fernão', 'Paio', 'Lourenço', 'Mem'];

/** Sexo das mentes (o povo tira do primeiro nome). */
export const MIND_SEXO: Record<string, 'f' | 'm'> = {
  capitao_guarda: 'f',
  espia_mor: 'f',
  padeira: 'f',
  filha_rei: 'f',
};

export function sexoFromName(name: string): 'f' | 'm' {
  return FEMALE_NAMES.includes(name.split(' ')[0]) ? 'f' : 'm';
}

export const ADULT_AGE = 16;
export const FERTIL_MAX = 45;

export const isAdult = (n: Npc) => n.age >= ADULT_AGE;
export const isChild = (n: Npc) => n.role === 'criança';

/** Pode namorar, casar e ter casos: adulto, vivo, livre e não é o padre. */
export function canRomance(n: Npc | undefined): n is Npc {
  return !!n && n.alive && n.status === 'livre' && isAdult(n) && !isChild(n) && n.id !== 'sacerdote';
}

export const isFertile = (n: Npc) => n.sexo === 'f' && n.age >= ADULT_AGE && n.age <= FERTIL_MAX;

/** Filhos oficiais (pelo pai oficial ou pela mãe). */
export function childrenOf(world: World, id: NpcId): Npc[] {
  return Object.values(world.npcs).filter((n) => n.paiId === id || n.maeId === id);
}

export function parentsOf(world: World, n: Npc): Npc[] {
  return [n.paiId, n.maeId].filter((x): x is string => !!x).map((x) => world.npcs[x]).filter(Boolean);
}
