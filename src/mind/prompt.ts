import type { ChatMessage } from '../ai/types';
import { ACTIONS } from '../sim/actions/catalog';
import { PRISONER_ACTIONS } from '../sim/actions/execute';
import { CARGO_NAMES, cargosOf } from '../sim/economy/orders';
import { formatGameMinutes, formatGameTime, gameMinutes } from '../sim/clock';
import { distance, locationAt, VISION_RADIUS } from '../sim/map';
import { selectRelevantMemories } from '../sim/memory';
import { describeRelation, getRelation } from '../sim/relations';
import type { Npc, PlannedAction, World } from '../sim/types';
import { BUILDINGS } from '../sim/economy/buildings';
import { daysUntilWinter, formatSeason } from '../sim/economy/calendar';
import { describeDecree, PUBLIC_DECREES } from '../sim/economy/orders';
import { foodText, STAGE_TEXT } from './order-decision';
import { coupleOf, partnerId } from '../sim/family/couples';
import { childrenOf } from '../sim/family/people';
import { CHILD_ACTIONS } from '../sim/family/growth';

export const KNOWN_PEOPLE = 8;

function fomeText(v: number): string {
  if (v < 30) return 'sem fome';
  if (v < 60) return 'com um pouco de fome';
  if (v < 90) return 'com fome';
  return 'faminto';
}

function energiaText(v: number): string {
  if (v > 70) return 'disposto';
  if (v > 30) return 'cansado';
  return 'exausto';
}

export function describeAction(world: World, a: PlannedAction): string {
  const parts = Object.entries(a.params).map(([k, v]) => {
    if (k === 'alvo') return `alvo: ${world.npcs[String(v)]?.name ?? v}`;
    if (k === 'local') return `local: ${world.map.locations[String(v)]?.name ?? v}`;
    return `${k}: ${v}`;
  });
  return parts.length ? `${a.tipo} (${parts.join(', ')})` : a.tipo;
}

const intensity = (npc: Npc, id: string) => {
  const r = getRelation(npc, id);
  return Math.abs(r.afinidade) + r.romance + r.medo;
};

const TAX_TEXT = { baixo: 'baixos', medio: 'médios', alto: 'altos' } as const;

/** O que todo morador sabe do reino: o efeito real dos decretos (impostos que paga, racionamento, obras). */
export function kingdomLines(world: World): string[] {
  const eco = world.economy;
  const now = gameMinutes(world.clock);
  const alive = Object.values(world.npcs).filter((n) => n.alive).length;
  const winter = daysUntilWinter(world);
  const obras = Object.values(eco.buildings).map((b) => `${BUILDINGS[b!.id].nome} (${b!.done ? 'pronto' : 'em obra'})`);
  const decretos = eco.orders
    .filter((o) => PUBLIC_DECREES.includes(o.decree.kind) && o.status !== 'cancelada')
    .slice(-3)
    .map((o) => describeDecree(o.decree));
  return [
    `- ${formatSeason(world)}; ${winter > 0 ? `inverno em ${winter} ${winter === 1 ? 'dia' : 'dias'}` : 'é inverno'}`,
    `- Impostos: ${TAX_TEXT[eco.taxLevel]}`,
    ...(eco.rationing ? ['- Comida racionada por ordem do rei'] : []),
    `- Comida no celeiro: ${foodText(eco.food, alive)}`,
    `- O povo está ${STAGE_TEXT[eco.stage]}`,
    ...(obras.length ? [`- Obras: ${obras.join(', ')}`] : []),
    ...(eco.banquetUntilMin > now ? ['- O rei deu um banquete: há festa no reino'] : []),
    ...(decretos.length ? [`- Decretos recentes: ${decretos.join('; ')}`] : []),
  ];
}

/** Família: cônjuge, namoro e filhos (os secretos, só para o pai verdadeiro). */
function familyLines(world: World, npc: Npc): string[] {
  const out: string[] = [];
  const c = coupleOf(world, npc.id);
  const par = c ? world.npcs[partnerId(c, npc.id)] : undefined;
  if (c && par) out.push(c.estado === 'casados' ? `- Seu cônjuge: ${par.name}` : `- Você namora ${par.name}`);
  const filhos = childrenOf(world, npc.id).filter((f) => f.alive);
  if (filhos.length) out.push(`- Seus filhos: ${filhos.map((f) => f.name).join(', ')}`);
  const secretos = Object.values(world.npcs).filter((f) => f.alive && f.paiVerdadeiroId === npc.id);
  if (secretos.length) out.push(`- Seus filhos (em segredo): ${secretos.map((f) => f.name).join(', ')}`);
  return out;
}

/** O que a pessoa combinou contra o rei (só ela e os cúmplices sabem). */
function plotLines(world: World, npc: Npc): string[] {
  const nome = (id: string) => world.npcs[id]?.name ?? id;
  const out: string[] = [];
  const c = world.conspiracies.find((x) => x.liderId === npc.id || x.membros.includes(npc.id));
  if (c) {
    const outros = [c.liderId, ...c.membros].filter((id) => id !== npc.id && world.npcs[id]?.alive);
    out.push(`- Você conspira contra o rei com: ${outros.map(nome).join(', ') || 'ninguém mais (os outros caíram)'}${c.liderId === npc.id ? ' (você lidera)' : ''}`);
  }
  for (const t of world.contracts) {
    if (t.contratadoId === npc.id) out.push(`- Você aceitou ${t.valor} de ouro de ${nome(t.contratanteId)} para matar o rei (já recebeu ${t.pago})`);
    if (t.contratanteId === npc.id) out.push(`- Você contratou ${nome(t.contratadoId)} para matar o rei por ${t.valor} de ouro (já pagou ${t.pago})`);
  }
  return out;
}

export function buildThinkMessages(world: World, npc: Npc): ChatMessage[] {
  const mind = npc.mind;
  const now = gameMinutes(world.clock);

  const system = [
    `Você é ${npc.name}, ${npc.role} de um reino medieval. Você tem ${npc.age} anos.`,
    mind?.persona ? `Jeito de ser: ${mind.persona}` : '',
    mind?.bio ? `Sua história: ${mind.bio}` : '',
    '',
    'Regras:',
    '- Você só sabe o que está nas suas memórias e o que vê agora. Não invente fatos que não viveu.',
    '- Aja de acordo com sua personalidade e seus interesses, inclusive contra o rei, se fizer sentido para você.',
    '- Escolha de 1 a 3 ações do catálogo, na ordem em que vai fazê-las.',
    '- Só use conversar_com quando tiver um motivo concreto: pedir algo, contar algo que você sabe, combinar um plano ou resolver um conflito. Não puxe conversa à toa.',
    '- Use os ids exatos das pessoas e dos locais.',
    '- Escreva tudo em português do Brasil.',
    '- Responda APENAS com o JSON no formato pedido, sem texto antes ou depois.',
  ]
    .join('\n');

  const here = locationAt(world.map, npc.pos);
  const agora = [
    `- Hora: ${formatGameTime(world.clock)}`,
    `- Onde você está: ${here?.name ?? 'pelas ruas da vila'}`,
    `- Como está: ${fomeText(npc.needs.fome)}, ${energiaText(npc.needs.energia)}`,
    `- Seu ouro: ${npc.purse}`,
    ...(cargosOf(world, npc.id).length ? [`- Seus cargos: ${cargosOf(world, npc.id).map((c) => CARGO_NAMES[c]).join(', ')}`] : []),
    ...(world.economy.cargos.guarda_costas === npc.id ? ['- Seu dever: ficar ao lado do rei e protegê-lo (de dia o acompanha; à noite dorme perto dele).'] : []),
    ...familyLines(world, npc),
    ...plotLines(world, npc),
    ...(npc.status === 'preso' ? ['- Você está PRESO na prisão do castelo.'] : []),
    `- Fazendo agora: ${npc.task ? describeAction(world, npc.task.action) : 'nada'}`,
  ];

  const nearby = Object.values(world.npcs)
    .filter((n) => n.alive && n.id !== npc.id && distance(n.pos, npc.pos) <= VISION_RADIUS)
    .map((n) => `- ${n.id}: ${n.name}, ${n.role}${n.task ? ` (${n.task.action.tipo.replace(/_/g, ' ')})` : ''}`);

  const known = Object.keys(npc.relations)
    .filter((id) => id !== 'rei' && world.npcs[id]?.alive)
    .sort((a, b) => intensity(npc, b) - intensity(npc, a))
    .slice(0, KNOWN_PEOPLE)
    .map((id) => `- ${id}: ${world.npcs[id].name}, ${world.npcs[id].role} — ${describeRelation(getRelation(npc, id))}`);
  known.push(`- rei: o Rei — ${describeRelation(getRelation(npc, 'rei'))}`);

  const memories = selectRelevantMemories(npc, now)
    .sort((a, b) => a.timeMin - b.timeMin)
    .map((m) => `- [${formatGameMinutes(m.timeMin)}] ${m.text}`);

  const plan = mind?.plan.length ? mind.plan.map((a) => `- ${describeAction(world, a)}`) : ['- (nenhum)'];
  if (mind?.intention) plan.unshift(`Intenção: ${mind.intention}`);

  const actions = Object.values(ACTIONS)
    .filter((d) => !d.available || d.available(world, npc))
    .filter((d) => npc.status !== 'preso' || PRISONER_ACTIONS.includes(d.tipo))
    .filter((d) => npc.role !== 'criança' || CHILD_ACTIONS.includes(d.tipo))
    .map((d) => `- ${d.tipo}(${d.params.map((p) => p.name).join(', ')}): ${d.descricao}`);
  const locais = Object.values(world.map.locations)
    .filter((l) => l.kind !== 'casa' || l.id === npc.home)
    .map((l) => `${l.id}${l.id === npc.home ? ' (sua casa)' : ''}`)
    .join(', ');

  const formato = [
    'Responda com este JSON:',
    '{"pensamento": "o que você pensa de verdade, em primeira pessoa (privado)", "intencao": "resumo curto do que pretende", "acoes": [{"tipo": "ir_a", "local": "id_do_local"}], "fala": "opcional: algo que você diz em voz alta agora"}',
    'Cada ação tem "tipo" e os parâmetros listados no catálogo como campos do próprio objeto.',
  ];

  const user = [
    '## Agora', ...agora, '',
    '## O reino agora (o que todo morador sabe)', ...kingdomLines(world), '',
    '## Pessoas por perto', ...(nearby.length ? nearby : ['- ninguém']), '',
    '## Pessoas que você conhece', ...known, '',
    '## Suas memórias', ...(mind?.summary ? [`Resumo do passado: ${mind.summary}`] : []), ...(memories.length ? memories : ['- (nada marcante ainda)']), '',
    '## Seu plano atual', ...plan, '',
    '## Ações possíveis', ...actions, `Locais: ${locais}`, '',
    '## Formato', ...formato,
  ].join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}
