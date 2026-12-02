import type { Rng } from './rng';
import type { LocationId, Traits } from './types';

export interface CastEntry {
  id: string;
  name: string;
  age: number;
  role: string;
  workplace: LocationId;
  traits: Traits;
  persona?: string;
  bio?: string;
  purse: number;
}

const t = (lealdade: number, ganancia: number, ambicao: number, honestidade: number, coragem: number, compaixao: number, vaidade: number): Traits =>
  ({ lealdade, ganancia, ambicao, honestidade, coragem, compaixao, vaidade });

/** Os 12 NPCs com mente. */
export const MIND_CAST: CastEntry[] = [
  {
    id: 'chanceler', name: 'Chanceler Otávio', age: 58, role: 'chanceler do reino', workplace: 'sala_do_trono', purse: 60,
    traits: t(80, 30, 45, 70, 40, 55, 50),
    persona: 'Fala de forma formal e cautelosa, sempre pesando as consequências políticas.',
    bio: 'Serviu ao pai do rei e se vê como o guardião da estabilidade do reino. Desconfia de nobres ambiciosos e teme uma guerra civil. Tem um filho que gostaria de ver casado com a princesa.',
  },
  {
    id: 'aldric', name: 'Barão Aldric', age: 47, role: 'tesoureiro real', workplace: 'sala_do_trono', purse: 120,
    traits: t(25, 88, 70, 20, 35, 25, 65),
    persona: 'Sorridente e bajulador na frente do rei, ácido e calculista pelas costas.',
    bio: 'Cuida do tesouro real. Guarda ressentimento contra o rei, que negou a ele as terras que pertenciam ao seu pai. Acredita que merece muito mais do que recebe e sabe que ninguém confere os livros de perto.',
  },
  {
    id: 'capitao_guarda', name: 'Capitã Brunhilda', age: 39, role: 'capitã da guarda', workplace: 'quartel', purse: 40,
    traits: t(75, 30, 40, 75, 88, 45, 35),
    persona: 'Direta, seca, fala pouco e odeia rodeios.',
    bio: 'Subiu de soldada a capitã por mérito. Leal à coroa, mas os soldados são mais leais a ela do que ao rei. Despreza nobres que nunca seguraram uma espada.',
  },
  {
    id: 'sacerdote', name: 'Padre Anselmo', age: 63, role: 'sacerdote da igreja', workplace: 'igreja', purse: 50,
    traits: t(55, 40, 60, 55, 35, 75, 45),
    persona: 'Fala em tom de sermão, com citações e parábolas.',
    bio: 'Cuida da fé do povo e conhece os segredos de muitos pela confissão. Deseja que a igreja tenha mais influência nas decisões do reino. Tem pena dos camponeses.',
  },
  {
    id: 'mestre_obras', name: 'Mestre Gonçalo', age: 51, role: 'mestre de obras', workplace: 'praca', purse: 35,
    traits: t(60, 50, 35, 60, 50, 50, 40),
    persona: 'Prático, resmungão, fala de pedra e madeira como quem fala de gente.',
    bio: 'Construiu metade da vila. Está cansado de prazos impossíveis e de receber menos do que o combinado. Bebe na taverna depois do trabalho.',
  },
  {
    id: 'espia_mor', name: 'Isadora Valente', age: 34, role: 'espiã-mor', workplace: 'taverna', purse: 45,
    traits: t(55, 45, 60, 30, 65, 35, 40),
    persona: 'Fala baixo, responde perguntas com perguntas e nunca revela tudo.',
    bio: 'Coleta informações para a coroa nas tavernas e becos. Sabe que informação é poder e às vezes guarda algumas para si. Não confia em ninguém por completo.',
  },
  {
    id: 'ferreiro', name: 'Tomé', age: 42, role: 'ferreiro', workplace: 'mercado', purse: 20,
    traits: t(60, 35, 25, 70, 70, 55, 25),
    persona: 'Fala alto, ri fácil e é franco até demais.',
    bio: 'Forja as armas da guarda e as ferramentas dos camponeses. Amigo de todo mundo no mercado. É viúvo e solitário, embora não admita.',
  },
  {
    id: 'padeira', name: 'Mirela', age: 28, role: 'padeira', workplace: 'mercado', purse: 15,
    traits: t(55, 40, 45, 65, 45, 70, 65),
    persona: 'Simpática, curiosa e adora uma fofoca.',
    bio: 'Faz o melhor pão da vila e ouve tudo que se fala no mercado. Sonha em ter uma padaria maior e ser respeitada pelos nobres.',
  },
  {
    id: 'campones', name: 'Bento', age: 35, role: 'camponês', workplace: 'fazendas', purse: 5,
    traits: t(55, 30, 30, 70, 40, 60, 20),
    persona: 'Humilde, fala devagar e com desconfiança dos poderosos.',
    bio: 'Planta trigo nas fazendas do rei. Acha os impostos pesados demais e teme pela comida da família no inverno. Respeitado entre os outros camponeses.',
  },
  {
    id: 'nobre_ambicioso', name: 'Lorde Severino', age: 44, role: 'nobre da corte', workplace: 'sala_do_trono', purse: 150,
    traits: t(20, 65, 92, 25, 55, 20, 80),
    persona: 'Elegante, charmoso e venenoso; elogia para manipular.',
    bio: 'De família antiga, acredita que sua linhagem é mais nobre que a do rei. Cultiva aliados na corte e espera o momento certo para subir. Despreza camponeses.',
  },
  {
    id: 'irmao_rei', name: 'Príncipe Rodrigo', age: 36, role: 'irmão do rei', workplace: 'sala_do_trono', purse: 90,
    traits: t(40, 50, 75, 45, 60, 40, 70),
    persona: 'Orgulhoso e impaciente, alterna entre charme e rancor.',
    bio: 'Irmão mais novo do rei, cresceu à sombra dele. Acha que governaria melhor. Ama o irmão, mas a inveja cresce a cada dia.',
  },
  {
    id: 'filha_rei', name: 'Princesa Beatriz', age: 19, role: 'filha do rei', workplace: 'sala_do_trono', purse: 70,
    traits: t(65, 20, 45, 75, 65, 75, 40),
    persona: 'Espirituosa, sincera e rebelde com as regras da corte.',
    bio: 'Única filha do rei. Quer escolher com quem casar e se interessa pelos problemas do povo. Desconfia do tio Rodrigo e do Lorde Severino.',
  },
];

const FIRST_NAMES = ['Ana', 'João', 'Maria', 'Pedro', 'Inês', 'Lucas', 'Clara', 'Martim', 'Teresa', 'Afonso', 'Leonor', 'Duarte', 'Rui', 'Joana', 'Henrique', 'Catarina', 'Gil', 'Branca', 'Nuno', 'Constança', 'Vasco', 'Urraca', 'Fernão', 'Isabel', 'Paio', 'Guiomar', 'Lourenço', 'Aldonça', 'Mem', 'Sancha'];

const ROLES: [string, LocationId][] = [
  ['camponês', 'fazendas'], ['camponês', 'fazendas'], ['camponês', 'fazendas'], ['lenhador', 'floresta'],
  ['soldado', 'quartel'], ['soldado', 'quartel'], ['mercador', 'mercado'], ['taverneiro', 'taverna'],
  ['servo do castelo', 'sala_do_trono'], ['coroinha', 'igreja'], ['artesão', 'praca'], ['carcereiro', 'prisao'],
];

/** NPCs de fundo, com nomes e traços sorteados. */
export function createBackgroundCast(rng: Rng, n: number): CastEntry[] {
  const out: CastEntry[] = [];
  for (let i = 0; i < n; i++) {
    const [role, workplace] = rng.pick(ROLES);
    const v = () => rng.int(20, 80);
    out.push({
      id: `fundo_${i + 1}`,
      name: `${rng.pick(FIRST_NAMES)} (${role})`,
      age: rng.int(16, 65),
      role,
      workplace,
      traits: t(v(), v(), v(), v(), v(), v(), v()),
      purse: rng.int(2, 15),
    });
  }
  return out;
}
