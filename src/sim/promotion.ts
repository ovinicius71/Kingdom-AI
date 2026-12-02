import { CARGO_NAMES } from './economy/orders';
import type { Cargo } from './economy/types';
import type { Npc, Traits } from './types';

/** Adjetivo para traços marcantes (alto ≥ 65, baixo ≤ 35). */
const TRAIT_WORDS: Record<keyof Traits, [alto: string, baixo: string]> = {
  lealdade: ['leal à coroa', 'de lealdade duvidosa'],
  ganancia: ['ganancioso', 'desapegado do dinheiro'],
  ambicao: ['ambicioso', 'sem grandes ambições'],
  honestidade: ['honesto', 'dado a pequenas mentiras'],
  coragem: ['corajoso', 'medroso'],
  compaixao: ['bondoso', 'frio com os outros'],
  vaidade: ['vaidoso', 'modesto'],
};

/** Personalidade a partir dos traços, sem chamada de IA. */
export function personaFromTraits(t: Traits): string {
  const words: string[] = [];
  for (const [k, [alto, baixo]] of Object.entries(TRAIT_WORDS) as [keyof Traits, [string, string]][]) {
    if (t[k] >= 65) words.push(alto);
    else if (t[k] <= 35) words.push(baixo);
  }
  return `Gente simples que subiu de repente; ${words.length ? words.join(', ') : 'reservado e cauteloso'}. Fala de forma direta, sem os floreios da corte.`;
}

/** Um NPC de fundo nomeado para um cargo ganha mente (passa a pensar, conversar e agir como os outros). */
export function promoteToMind(npc: Npc, cargo: Cargo): void {
  if (npc.mind) return;
  npc.mind = {
    persona: personaFromTraits(npc.traits),
    bio: `Era ${npc.role} no reino até receber do rei o cargo de ${CARGO_NAMES[cargo]}. Não está acostumado à corte nem aos nobres.`,
    summary: '',
    currentThought: '',
    intention: '',
    plan: [],
    thinking: false,
    nextThinkAtMs: 0,
    lastImportantTriggerMs: -Infinity,
  };
}
