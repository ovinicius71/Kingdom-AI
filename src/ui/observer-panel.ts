import { describeAction } from '../mind/prompt';
import { economyTruthView } from './kingdom-panel';
import type { ConversationLog, ObserverLog, ThoughtLog } from '../observer/log';
import { formatGameMinutes } from '../sim/clock';
import { distance } from '../sim/map';
import { ESCOLTA_RAIO, onDuty } from '../sim/regicide/guard';
import { successionLine } from '../sim/regicide/attack';
import { gameMinutes } from '../sim/clock';
import { describeRelation, getRelation } from '../sim/relations';
import type { NpcId, World } from '../sim/types';

export interface NpcView {
  header: string;
  pensamento: string;
  intencao: string;
  plano: string[];
  tarefa: string;
  memorias: string[];
  relacoes: { nome: string; texto: string }[];
  ultimasConversas: ConversationLog[];
}

const MEMORIES_SHOWN = 15;
const CONVERSATIONS_SHOWN = 5;

export function npcView(world: World, log: ObserverLog, id: NpcId): NpcView {
  const n = world.npcs[id];
  const mind = n.mind;
  const intensity = (other: NpcId) => {
    const r = getRelation(n, other);
    return Math.abs(r.afinidade) + r.romance + r.medo;
  };
  const relacoes = Object.keys(n.relations)
    .sort((a, b) => intensity(b) - intensity(a))
    .map((other) => ({ nome: other === 'rei' ? 'o Rei' : (world.npcs[other]?.name ?? other), texto: describeRelation(getRelation(n, other)) }));
  if (!relacoes.some((r) => r.nome === 'o Rei')) relacoes.push({ nome: 'o Rei', texto: describeRelation(getRelation(n, 'rei')) });

  return {
    header: `${n.name}, ${n.role}, ${n.age} anos, ${n.purse} de ouro${n.alive ? '' : ' (morto)'}`,
    pensamento: mind?.currentThought || 'Ainda não pensou.',
    intencao: mind?.intention || '—',
    plano: mind?.plan.map((a) => describeAction(world, a)) ?? [],
    tarefa: n.task ? `${describeAction(world, n.task.action)}, ${n.task.phase === 'moving' ? 'a caminho' : n.task.phase === 'waiting' ? 'esperando' : 'fazendo'}` : 'nada',
    memorias: [...n.memories]
      .sort((a, b) => b.timeMin - a.timeMin)
      .slice(0, MEMORIES_SHOWN)
      .map((m) => `[${formatGameMinutes(m.timeMin)}] (${m.source}) ${m.text}`),
    relacoes,
    ultimasConversas: log.conversations.filter((c) => c.aId === id || c.bId === id).slice(-CONVERSATIONS_SHOWN).reverse(),
  };
}

/** A verdade sobre as ameaças ao rei (só o observador vê). */
export function againstKingView(world: World) {
  const nome = (id: NpcId) => world.npcs[id]?.name ?? id;
  return {
    conspiracoes: world.conspiracies.map((c) => ({ lider: nome(c.liderId), membros: c.membros.map(nome) })),
    contratos: world.contracts.map((c) => ({ contratante: nome(c.contratanteId), contratado: nome(c.contratadoId), valor: c.valor, pago: c.pago })),
    sementes: world.events
      .filter((e) => e.kind === 'semente')
      .slice(-5)
      .reverse()
      .map((e) => `${formatGameMinutes(e.timeMin)}: ${nome(e.actorId)}`),
    escalaReal: Object.entries(world.economy.escala).map(([id, turno]) => {
      const n = world.npcs[id];
      return { nome: nome(id), turno: turno === 'dia' ? 'de dia' : 'de noite', noPosto: !!n && onDuty(world, n) && distance(n.pos, world.king.pos) <= ESCOLTA_RAIO };
    }),
    guardaCostas: world.economy.cargos.guarda_costas ? nome(world.economy.cargos.guarda_costas) : null,
    tentativasVeneno: world.king.poisonAttempts.map(nome),
  };
}

/** Famílias (a verdade): casais, casos, filhos com o pai verdadeiro, grávidas e a linha de sucessão. */
export function familiesView(world: World) {
  const nome = (id: NpcId | undefined) => (id ? (world.npcs[id]?.name ?? id) : '—');
  const now = gameMinutes(world.clock);
  const dias = (min: number) => Math.floor((now - min) / 1440);
  return {
    casais: world.couples.map((c) => `${nome(c.aId)} e ${nome(c.bId)}: ${c.estado}${c.arranjado ? ' (arranjado pelo rei)' : ''}, há ${dias(c.desdeMin)} dia(s)${c.fingido ? `; ${nome(c.fingido)} só por interesse` : ''}`),
    casos: world.affairs.map((f) => `${nome(f.aId)} e ${nome(f.bId)}${f.descoberto ? ' (descoberto)' : ' (em segredo)'}`),
    filhos: Object.values(world.npcs)
      .filter((n) => n.alive && (n.maeId || n.paiId))
      .map((n) => `${n.name} (${n.age} anos): mãe ${nome(n.maeId)}, pai ${nome(n.paiId)}${n.paiVerdadeiroId ? `; pai verdadeiro: ${nome(n.paiVerdadeiroId)}` : ''}`),
    gravidas: Object.values(world.npcs)
      .filter((n) => n.alive && n.gravidaAteMin !== undefined)
      .map((n) => `${n.name}, de ${nome(n.gravidaDeId)}`),
    sucessao: successionLine(world).map((n) => n.name),
  };
}

export function relationMatrix(world: World): { ids: NpcId[]; nomes: string[]; afinidade: number[][] } {
  const minds = Object.values(world.npcs).filter((n) => n.mind);
  return {
    ids: minds.map((n) => n.id),
    nomes: minds.map((n) => n.name),
    afinidade: minds.map((a) => minds.map((b) => (a === b ? 0 : getRelation(a, b.id).afinidade))),
  };
}

export type TimelineEntry = ({ type: 'thought' } & ThoughtLog) | ({ type: 'conversation' } & ConversationLog);

/** Pensamentos e conversas intercalados, mais recentes primeiro; filtrável por NPC. */
export function timeline(log: ObserverLog, npcId?: NpcId): TimelineEntry[] {
  const items: TimelineEntry[] = [
    ...log.thoughts.map((t) => ({ type: 'thought' as const, ...t })),
    ...log.conversations.map((c) => ({ type: 'conversation' as const, ...c })),
  ];
  return items
    .filter((e) => !npcId || (e.type === 'thought' ? e.npcId === npcId : e.aId === npcId || e.bId === npcId))
    .sort((a, b) => b.id - a.id);
}

// ---------- DOM ----------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Afinidade -100..100 → vermelho..verde. */
const affinityColor = (v: number) => `hsl(${Math.round(((v + 100) / 200) * 120)}, 45%, ${30 + Math.abs(v) / 10}%)`;

type Tab = 'npc' | 'timeline' | 'relations' | 'economy' | 'rei' | 'familias' | 'calls';
const TABS: [Tab, string][] = [
  ['npc', 'Pessoa'],
  ['timeline', 'Linha do tempo'],
  ['relations', 'Relações'],
  ['economy', 'Economia'],
  ['rei', 'Contra o rei'],
  ['familias', 'Famílias'],
  ['calls', 'Chamadas'],
];

export interface ObserverPanel { show(): void; hide(): void; toggle(): void; selectNpc(id: NpcId): void; readonly visible: boolean }

export function mountObserverPanel(el: HTMLElement, world: World, log: ObserverLog): ObserverPanel {
  let tab: Tab = 'npc';
  let selected: NpcId = Object.values(world.npcs).find((n) => n.mind)?.id ?? '';
  let filter: NpcId | '' = '';
  let visible = false;
  const openCalls = new Set<number>();
  let pending = false;
  let lastRender = 0;

  el.classList.add('observer');
  el.hidden = true;
  el.setAttribute('aria-label', 'Observador');
  el.innerHTML = `
    <nav class="ob-tabs" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}">${label}</button>`).join('')}</nav>
    <div class="ob-body"></div>`;
  const body = el.querySelector('.ob-body') as HTMLElement;

  const mindOptions = (current: string, withAll: boolean) =>
    (withAll ? `<option value="">Todos</option>` : '') +
    Object.values(world.npcs)
      .filter((n) => n.mind)
      .map((n) => `<option value="${n.id}"${n.id === current ? ' selected' : ''}>${esc(n.name)}</option>`)
      .join('');

  function renderNpc(): string {
    if (!world.npcs[selected]) return '<p>Clique em alguém no mapa.</p>';
    const v = npcView(world, log, selected);
    const list = (xs: string[], empty: string) => (xs.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="ob-muted">${empty}</p>`);
    return `
      <label class="ob-pick">Pessoa <select data-role="pick">${mindOptions(selected, false)}</select></label>
      <h2>${esc(v.header)}</h2>
      <section><h3>Pensamento</h3><blockquote>${esc(v.pensamento)}</blockquote></section>
      <section><h3>Intenção</h3><p>${esc(v.intencao)}</p></section>
      <section><h3>Fazendo agora</h3><p>${esc(v.tarefa)}</p></section>
      <section><h3>Plano</h3>${list(v.plano, 'Nenhum plano.')}</section>
      <section><h3>Relações</h3><ul>${v.relacoes.map((r) => `<li><strong>${esc(r.nome)}</strong>: ${esc(r.texto)}</li>`).join('')}</ul></section>
      <section><h3>Memórias recentes</h3>${list(v.memorias, 'Nada marcante ainda.')}</section>
      <section><h3>Conversas</h3>${
        v.ultimasConversas.length
          ? v.ultimasConversas.map((c) => `<div class="ob-conv"><div class="ob-muted">${esc(c.timeLabel)}, objetivo: ${esc(c.objetivo || '—')}</div>${c.falas.map((f) => `<p><strong>${esc(world.npcs[f.npcId]?.name ?? f.npcId)}:</strong> ${esc(f.texto)}</p>`).join('')}</div>`).join('')
          : '<p class="ob-muted">Nenhuma conversa ainda.</p>'
      }</section>`;
  }

  function renderTimeline(): string {
    const items = timeline(log, filter || undefined).slice(0, 150);
    const name = (id: NpcId) => esc(world.npcs[id]?.name ?? id);
    return `
      <label class="ob-pick">Filtrar <select data-role="filter">${mindOptions(filter, true)}</select></label>
      ${items.length ? '' : '<p class="ob-muted">Nada aconteceu ainda. Os primeiros pensamentos chegam em até 30 s.</p>'}
      <ol class="ob-timeline">${items
        .map((e) =>
          e.type === 'thought'
            ? `<li><div class="ob-muted">${esc(e.timeLabel)}</div><strong>${name(e.npcId)}</strong> ${e.kind === 'chat' ? 'falou com o rei e pensou' : e.kind === 'ordem' ? 'decidiu uma ordem e pensou' : 'pensou'}: <em>${esc(e.pensamento)}</em><div>Vai: ${esc(e.intencao)}</div></li>`
            : `<li class="ob-tl-conv"><div class="ob-muted">${esc(e.timeLabel)}</div><strong>${name(e.aId)}</strong> conversou com <strong>${name(e.bId)}</strong>: ${esc(e.resumo || e.objetivo)}</li>`,
        )
        .join('')}</ol>`;
  }

  function renderRelations(): string {
    const m = relationMatrix(world);
    const short = (s: string) => esc(s.split(' ').slice(-1)[0]);
    return `
      <p class="ob-muted">Quanto cada linha gosta de cada coluna (−100 a 100).</p>
      <div class="ob-matrix-wrap"><table class="ob-matrix">
        <thead><tr><th></th>${m.nomes.map((n) => `<th scope="col">${short(n)}</th>`).join('')}</tr></thead>
        <tbody>${m.ids
          .map(
            (_id, i) =>
              `<tr><th scope="row">${short(m.nomes[i])}</th>${m.afinidade[i]
                .map((v, j) => (i === j ? '<td class="ob-self"></td>' : `<td style="background:${affinityColor(v)}" title="${esc(m.nomes[i])} → ${esc(m.nomes[j])}: ${Math.round(v)}">${Math.round(v)}</td>`))
                .join('')}</tr>`,
          )
          .join('')}</tbody>
      </table></div>`;
  }

  function renderEconomy(): string {
    const t = economyTruthView(world);
    const diff = t.tesouroReal - t.tesouroDeclarado;
    const desvios = t.desvios.length
      ? `<ul>${t.desvios.map((d) => `<li>${esc(d.nome)}: ${d.total} de ouro</li>`).join('')}</ul>`
      : '<p class="ob-muted">Ninguém desviou nada (ainda).</p>';
    const ordens = t.ordens.length
      ? `<ul>${t.ordens.map((o) => `<li>${esc(o.decreto)}, ${esc(o.responsavel)}: <strong>${esc(o.modo)}</strong>${o.percentual ? ` (${o.percentual}%)` : ''}</li>`).join('')}</ul>`
      : '<p class="ob-muted">Nenhuma ordem executada.</p>';
    const livro = t.livro
      .map((l) => `<tr${l.diferenca ? ' class="ob-err"' : ''}><td>${esc(l.hora)}</td><td>${esc(l.descricao)}</td><td>${l.declarado.toFixed(1)}</td><td>${l.real.toFixed(1)}</td></tr>`)
      .join('');
    return `
      <section><h3>Tesouro</h3><p>Real: <strong>${t.tesouroReal}</strong>; o rei acha que tem: ${t.tesouroDeclarado}${diff ? ` <span class="ob-errmsg">(diferença ${diff > 0 ? '+' : ''}${diff})</span>` : ''}</p>
      <p>Taxa real: ${esc(t.taxaReal)}${t.desvioImpostos ? ` (o cobrador embolsa ${t.desvioImpostos}%)` : ''}</p></section>
      <section><h3>Quem desviou quanto</h3>${desvios}</section>
      <section><h3>Ordens: como foram cumpridas de verdade</h3>${ordens}</section>
      <section><h3>Livro-caixa (declarado × real)</h3><table class="ob-ledger"><thead><tr><th>Hora</th><th>O quê</th><th>Declarado</th><th>Real</th></tr></thead><tbody>${livro}</tbody></table></section>`;
  }

  function renderAgainstKing(): string {
    const v = againstKingView(world);
    const ul = (xs: string[], empty: string) => (xs.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="ob-muted">${empty}</p>`);
    return `
      <section><h3>Conspirações</h3>${ul(v.conspiracoes.map((c) => `${c.lider} lidera: ${c.membros.join(', ') || 'ninguém ainda'}`), 'Nenhuma conspiração.')}</section>
      <section><h3>Contratos para matar o rei</h3>${ul(v.contratos.map((c) => `${c.contratante} pagou ${c.pago} de ${c.valor} a ${c.contratado}`), 'Nenhum contrato.')}</section>
      <section><h3>Guarda real (a verdade)</h3>${ul(v.escalaReal.map((e) => `${e.nome}, ${e.turno}: ${e.noPosto ? 'no posto' : 'fora do posto'}`), 'Ninguém escalado.')}<p>Guarda-costas: ${esc(v.guardaCostas ?? 'nenhum')}</p></section>
      <section><h3>Ideias contra o rei (últimas)</h3>${ul(v.sementes, 'Ninguém pensou nisso ainda.')}</section>
      ${v.tentativasVeneno.length ? `<section><h3>Tentaram envenenar o rei</h3>${ul(v.tentativasVeneno, '')}</section>` : ''}`;
  }

  function renderFamilies(): string {
    const v = familiesView(world);
    const ul = (xs: string[], empty: string) => (xs.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="ob-muted">${empty}</p>`);
    return `
      <section><h3>Linha de sucessão</h3>${ul(v.sucessao, 'Ninguém para herdar.')}</section>
      <section><h3>Casais</h3>${ul(v.casais, 'Ninguém namora nem é casado.')}</section>
      <section><h3>Casos (traição)</h3>${ul(v.casos, 'Nenhum caso.')}</section>
      <section><h3>Grávidas</h3>${ul(v.gravidas, 'Ninguém grávida.')}</section>
      <section><h3>Filhos</h3>${ul(v.filhos, 'Nenhum filho nasceu ainda.')}</section>`;
  }

  function renderCalls(): string {
    const calls = [...log.calls].reverse().slice(0, 100);
    if (!calls.length) return '<p class="ob-muted">Nenhuma chamada à IA ainda.</p>';
    return calls
      .map(
        (c) => `<details class="ob-call${c.error ? ' ob-err' : ''}" data-call="${c.id}"${openCalls.has(c.id) ? ' open' : ''}>
          <summary><span>${esc(c.kind)}</span> <span>${esc(world.npcs[c.npcId ?? '']?.name ?? c.npcId ?? '')}</span>
            <span class="ob-muted">${esc(c.provider ?? 'nenhum')} / ${esc(c.model)}, ${(c.latencyMs / 1000).toFixed(1)} s, ${c.tokensIn}+${c.tokensOut} tokens, US$${c.costUsd.toFixed(4)}</span>
            ${c.error ? `<div class="ob-errmsg">${esc(c.error)}</div>` : ''}</summary>
          ${c.messages.map((m) => `<h4>${m.role}</h4><pre>${esc(m.content)}</pre>`).join('')}
          ${c.response !== undefined ? `<h4>resposta</h4><pre>${esc(c.response)}</pre>` : ''}
        </details>`,
      )
      .join('');
  }

  function render(): void {
    pending = false;
    lastRender = performance.now();
    if (!visible) return;
    const scroll = body.scrollTop;
    el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    body.innerHTML = tab === 'npc' ? renderNpc() : tab === 'timeline' ? renderTimeline() : tab === 'relations' ? renderRelations() : tab === 'economy' ? renderEconomy() : tab === 'rei' ? renderAgainstKing() : tab === 'familias' ? renderFamilies() : renderCalls();
    body.scrollTop = scroll;
  }

  /** No máximo 2 renderizações por segundo. */
  function schedule(): void {
    if (pending || !visible) return;
    pending = true;
    setTimeout(render, Math.max(0, 500 - (performance.now() - lastRender)));
  }

  el.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
    if (!b) return;
    tab = b.dataset.tab as Tab;
    body.scrollTop = 0;
    render();
  });
  el.addEventListener('change', (ev) => {
    const s = ev.target as HTMLSelectElement;
    if (s.dataset.role === 'pick') selected = s.value;
    if (s.dataset.role === 'filter') filter = s.value;
    render();
  });
  el.addEventListener(
    'toggle',
    (ev) => {
      const d = ev.target as HTMLDetailsElement;
      const id = Number(d.dataset.call);
      if (!id) return;
      if (d.open) openCalls.add(id);
      else openCalls.delete(id);
    },
    true,
  );
  log.subscribe(schedule);
  setInterval(() => (tab === 'npc' || tab === 'economy' || tab === 'rei' || tab === 'familias') && schedule(), 1000);

  return {
    show() {
      visible = true;
      el.hidden = false;
      render();
    },
    hide() {
      visible = false;
      el.hidden = true;
    },
    toggle() {
      if (visible) this.hide();
      else this.show();
    },
    selectNpc(id: NpcId) {
      if (!world.npcs[id]) return;
      selected = id;
      tab = 'npc';
      render();
    },
    get visible() {
      return visible;
    },
  };
}
