import { BUILDINGS } from '../sim/economy/buildings';
import { daysUntilWinter, formatSeason } from '../sim/economy/calendar';
import { CROPS } from '../sim/economy/farm';
import { CARGO_NAMES, cargosOf, describeDecree } from '../sim/economy/orders';
import { kingdomSatisfaction } from '../sim/economy/satisfaction';
import type { BuildingId, Cargo, CropId, Decree, TaxLevel, UnrestStage } from '../sim/economy/types';
import { formatGameMinutes } from '../sim/clock';
import { buildMapGrid, isHiddenIndoors, type BuildingMode } from '../art/layout';
import { setHtmlIfChanged } from './safe-ui';
import { locationAt } from '../sim/map';
import type { NpcId, World } from '../sim/types';

const STAGE_NAMES: Record<UnrestStage, string> = { calmo: 'calmo', agitacao: 'agitado', protesto: 'em protesto', revolta: 'em revolta' };
const ORDER_STATUS = { aguardando: 'aguardando resposta', executada: 'feito (segundo o responsável)', sem_responsavel: 'sem responsável', cancelada: 'substituída por um decreto mais novo' } as const;

export interface KingdomView {
  estacao: string;
  invernoEm: string;
  comida: string;
  comidaAlerta: boolean;
  lavoura: string;
  madeira: number;
  tesouro: number;
  povo: string;
  alertas: string[];
  ordens: { responsavel: string; decreto: string; status: string; relato: string }[];
  taxa: TaxLevel;
  racionamento: boolean;
  construcoes: string[];
}

function farmText(world: World): string {
  const f = world.economy.farm;
  const nome = CROPS[f.crop].nome;
  switch (f.state) {
    case 'vazia':
      return `vazia (próximo plantio: ${CROPS[f.nextCrop].nome})`;
    case 'plantando':
      return `plantando ${nome}`;
    case 'crescendo':
      return `${nome}, crescendo ${Math.floor(f.growth)}%, saúde ${Math.round(f.health)}`;
    case 'pronta':
      return `${nome} pronto para colher, saúde ${Math.round(f.health)}`;
    case 'colhendo':
      return `colhendo ${nome}`;
  }
}

/** O que o REI vê: valores declarados e relatos (podem ser mentira). */
export function kingdomView(world: World): KingdomView {
  const eco = world.economy;
  const alive = Object.values(world.npcs).filter((n) => n.alive).length;
  const days = alive ? Math.floor(eco.food / alive) : 0;
  const winterIn = daysUntilWinter(world);
  return {
    estacao: formatSeason(world),
    invernoEm: winterIn > 0 ? `Inverno em ${winterIn} ${winterIn === 1 ? "dia" : "dias"}` : "É inverno",
    comida: `${Math.floor(eco.food)} (−${alive}/dia, ~${days} ${days === 1 ? "dia" : "dias"})`,
    comidaAlerta: days < winterIn + 3,
    lavoura: farmText(world),
    madeira: Math.floor(eco.wood),
    tesouro: Math.floor(eco.treasuryDeclared),
    povo: `${Math.round(kingdomSatisfaction(world))} de satisfação, ${STAGE_NAMES[eco.stage]}`,
    alertas: eco.alerts.slice(-6).reverse().map((a) => a.text),
    ordens: eco.orders
      .slice(-8)
      .reverse()
      .map((o) => ({
        responsavel: o.responsibleId ? (world.npcs[o.responsibleId]?.name ?? o.responsibleId) : '—',
        decreto: describeDecree(o.decree),
        status: ORDER_STATUS[o.status],
        relato: o.relato ?? '',
      })),
    taxa: eco.taxLevelDeclared,
    racionamento: eco.rationingDeclared,
    construcoes: Object.values(eco.buildings).map((b) => `${BUILDINGS[b!.id].nome}: ${b!.done ? 'pronto' : `${Math.floor((b!.progressHours / b!.requiredHours) * 100)}%`}`),
  };
}

/** A verdade, só para o observador. */
export function economyTruthView(world: World) {
  const eco = world.economy;
  return {
    tesouroReal: Math.floor(eco.treasuryReal),
    tesouroDeclarado: Math.floor(eco.treasuryDeclared),
    taxaReal: eco.taxLevel,
    desvioImpostos: Math.round(eco.taxSkimPct * 100),
    livro: eco.ledger
      .slice(-30)
      .reverse()
      .map((l) => ({ hora: formatGameMinutes(l.timeMin), descricao: l.descricao, declarado: l.declarado, real: l.real, diferenca: l.real - l.declarado })),
    desvios: Object.entries(eco.skimmedBy)
      .map(([id, total]) => ({ nome: world.npcs[id]?.name ?? id, total: Math.round(total * 10) / 10 }))
      .sort((a, b) => b.total - a.total),
    ordens: eco.orders
      .filter((o) => o.status === 'executada')
      .slice(-15)
      .reverse()
      .map((o) => ({ decreto: describeDecree(o.decree), responsavel: o.responsibleId ? (world.npcs[o.responsibleId]?.name ?? '') : '', modo: o.mode ?? '', percentual: o.skimPct ?? 0 })),
  };
}

const STATUS_TEXT = { livre: 'livre', preso: 'preso', exilado: 'exilado', executado: 'executado' } as const;

/** Ficha pública do súdito (o que o rei sabe): sem pensamentos, relações ou bolsa. */
export function subjectView(world: World, id: NpcId) {
  const n = world.npcs[id];
  return {
    nome: n.name,
    profissao: n.role,
    cargos: cargosOf(world, id).map((c) => CARGO_NAMES[c]),
    situacao: !n.alive && n.status === 'livre' ? 'morto' : STATUS_TEXT[n.status],
    temMente: !!n.mind,
    podePrender: n.alive && n.status === 'livre',
    podeSoltar: n.alive && n.status === 'preso',
    vivo: n.alive,
    chat: (world.kingChats[id] ?? []).map((l) => ({ quem: l.from === 'rei' ? 'Rei' : n.name, texto: l.text })),
  };
}

/** Todos os súditos com mente, para achar quem está dentro de casa (modo telhados). */
export function peopleView(world: World, mode: BuildingMode): { id: NpcId; nome: string; onde: string; escondido: boolean }[] {
  const grid = mode === 'telhados' ? buildMapGrid(world, mode) : undefined;
  return Object.values(world.npcs)
    .filter((n) => n.mind && n.alive)
    .map((n) => ({ id: n.id, nome: n.name, onde: locationAt(world.map, n.pos)?.name ?? 'pelas ruas', escondido: isHiddenIndoors(world, n, mode, grid) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
}

export function audiencesView(world: World): { id: string; nome: string; motivo: string }[] {
  return world.audiences.filter((a) => a.status === 'pendente').map((a) => ({ id: a.id, nome: world.npcs[a.npcId]?.name ?? a.npcId, motivo: a.motivo }));
}

// ---------- DOM ----------

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const CONFIRM_MS = 5000;
/** A confirmação de um ato perigoso só vale por alguns segundos. */
export function isConfirmFresh(startedAt: number, now: number): boolean {
  return now - startedAt <= CONFIRM_MS;
}

export type RoyalAction = 'nomear' | 'demitir' | 'prender' | 'soltar' | 'exilar' | 'executar' | 'dar_ouro' | 'investigar';

export interface KingdomDeps {
  issue(d: Decree): string | null;
  royal(acao: RoyalAction, npcId: NpcId, extra?: string | number): string | null;
  chat(npcId: NpcId, text: string): Promise<{ ordem: Decree | null; error?: string }>;
  awaiting(npcId: NpcId): boolean;
  receive(audienceId: string): NpcId | null;
  dismiss(audienceId: string): void;
  mode(): BuildingMode;
  /** Seleciona em todo lugar (mapa, observador e esta ficha). */
  select?(npcId: NpcId): void;
}

export interface KingdomPanel { show(): void; hide(): void; toggle(): void; selectNpc(id: NpcId): void; readonly visible: boolean }

export function mountKingdomPanel(el: HTMLElement, world: World, deps: KingdomDeps): KingdomPanel {
  let visible = false;
  let selected: NpcId | null = null;
  let confirming: RoyalAction | null = null;
  let confirmingAt = 0;
  let pendingOrder: { npcId: NpcId; decree: Decree } | null = null;
  let subjectFeedback = '';

  el.classList.add('kingdom');
  el.hidden = true;
  el.setAttribute('aria-label', 'Reino');
  const cropOptions = (Object.keys(CROPS) as CropId[]).map((c) => `<option value="${c}">${CROPS[c].nome}</option>`).join('');
  const buildOptions = (Object.keys(BUILDINGS) as BuildingId[])
    .map((b) => `<option value="${b}">${BUILDINGS[b].nome} (${BUILDINGS[b].ouro} ouro, ${BUILDINGS[b].madeira} madeira)</option>`)
    .join('');
  const cargoOptions = (Object.keys(CARGO_NAMES) as Cargo[]).map((c) => `<option value="${c}">${CARGO_NAMES[c]}</option>`).join('');
  el.innerHTML = `
    <section class="kg-audiences"></section>
    <div class="kg-status"></div>
    <section class="kg-subject" hidden>
      <div class="kg-subject-info"></div>
      <div class="kg-row kg-powers">
        <select data-role="cargo" aria-label="Cargo">${cargoOptions}</select><button type="button" data-royal="nomear">Nomear</button>
        <button type="button" data-royal="demitir">Demitir</button>
      </div>
      <div class="kg-row kg-powers">
        <button type="button" data-royal="prender">Prender</button><button type="button" data-royal="soltar">Soltar</button>
        <button type="button" data-royal="exilar">Exilar</button><button type="button" data-royal="executar">Executar</button>
      </div>
      <div class="kg-row kg-powers">
        <input type="number" min="1" step="10" value="20" data-role="ouro" aria-label="Ouro a dar" /><button type="button" data-royal="dar_ouro">Dar ouro</button>
        <button type="button" data-royal="investigar">Mandar investigar</button>
      </div>
      <p class="kg-feedback kg-subject-feedback" role="status"></p>
      <div class="kg-chat">
        <ol class="kg-chat-log" aria-live="polite"></ol>
        <div class="kg-chat-order"></div>
        <form class="kg-chat-form"><input type="text" maxlength="400" placeholder="Fale com o súdito…" aria-label="Mensagem" /><button type="submit">Falar</button></form>
      </div>
    </section>
    <section class="kg-decrees">
      <h3>Decretos</h3>
      <div class="kg-row"><span>Impostos</span>
        <button type="button" data-tax="baixo">baixos</button><button type="button" data-tax="medio">médios</button><button type="button" data-tax="alto">altos</button></div>
      <div class="kg-row"><span>Plantar</span><select data-role="crop">${cropOptions}</select><button type="button" data-act="crop">Decretar</button></div>
      <div class="kg-row"><span>Racionamento</span><button type="button" data-act="ration"></button></div>
      <div class="kg-row"><span>Comprar comida</span><input type="number" min="1" step="10" value="100" data-role="verba" aria-label="Verba em ouro" /><button type="button" data-act="buy">Comprar</button></div>
      <div class="kg-row"><span>Construir</span><select data-role="build">${buildOptions}</select><button type="button" data-act="build">Mandar construir</button></div>
      <div class="kg-row"><button type="button" data-act="repress">Reprimir protestos</button><button type="button" data-act="banquet">Dar um banquete</button></div>
      <p class="kg-feedback kg-decree-feedback" role="status"></p>
    </section>
    <section><h3>Ordens</h3><ol class="kg-orders"></ol></section>
    <details class="kg-people"><summary>Pessoas</summary><ul class="kg-people-list"></ul></details>`;
  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  const decreeFeedback = q<HTMLParagraphElement>('.kg-decree-feedback');
  q<HTMLDetailsElement>('.kg-people').addEventListener('toggle', () => renderPeople());

  const send = (d: Decree) => {
    const err = deps.issue(d);
    decreeFeedback.textContent = err ?? `Decreto enviado: ${describeDecree(d)}.`;
    decreeFeedback.classList.toggle('kg-error', !!err);
    render();
  };

  const DANGEROUS: RoyalAction[] = ['executar', 'exilar'];
  const CONFIRM_TEXT: Partial<Record<RoyalAction, string>> = { executar: 'Confirmar execução?', exilar: 'Confirmar exílio?' };

  function doRoyal(acao: RoyalAction): void {
    if (!selected) return;
    if (DANGEROUS.includes(acao) && (confirming !== acao || !isConfirmFresh(confirmingAt, Date.now()))) {
      confirming = acao;
      confirmingAt = Date.now();
      render();
      return;
    }
    confirming = null;
    const extra = acao === 'nomear' ? q<HTMLSelectElement>('[data-role="cargo"]').value : acao === 'dar_ouro' ? Math.floor(Number(q<HTMLInputElement>('[data-role="ouro"]').value)) : undefined;
    const err = deps.royal(acao, selected, extra);
    subjectFeedback = err ?? 'Feito.';
    render();
  }

  el.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.royal) return doRoyal(b.dataset.royal as RoyalAction);
    if (confirming) confirming = null;
    if (b.dataset.tax) return send({ kind: 'impostos', level: b.dataset.tax as TaxLevel });
    if (b.dataset.receive) {
      const npcId = deps.receive(b.dataset.receive);
      if (npcId) {
        if (deps.select) deps.select(npcId);
        else selectNpc(npcId);
      }
      return render();
    }
    if (b.dataset.person) {
      if (deps.select) deps.select(b.dataset.person);
      else selectNpc(b.dataset.person);
      return;
    }
    if (b.dataset.dismiss) {
      deps.dismiss(b.dataset.dismiss);
      return render();
    }
    switch (b.dataset.act) {
      case 'crop':
        return send({ kind: 'cultura', crop: q<HTMLSelectElement>('[data-role="crop"]').value as CropId });
      case 'ration':
        return send({ kind: 'racionamento', on: !world.economy.rationingDeclared });
      case 'buy':
        return send({ kind: 'comprar_comida', verba: Math.floor(Number(q<HTMLInputElement>('[data-role="verba"]').value)) });
      case 'build':
        return send({ kind: 'construir', building: q<HTMLSelectElement>('[data-role="build"]').value as BuildingId });
      case 'repress':
        return send({ kind: 'reprimir' });
      case 'banquet':
        return send({ kind: 'banquete' });
      case 'order-yes':
        if (pendingOrder) send(pendingOrder.decree);
        pendingOrder = null;
        return render();
      case 'order-no':
        pendingOrder = null;
        return render();
    }
  });

  q<HTMLFormElement>('.kg-chat-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!selected) return;
    const input = q<HTMLInputElement>('.kg-chat-form input');
    const text = input.value.trim();
    if (!text || deps.awaiting(selected)) return;
    input.value = '';
    const npcId = selected;
    const p = deps.chat(npcId, text);
    render();
    void p.then((r) => {
      if (r.ordem) pendingOrder = { npcId, decree: r.ordem };
      if (r.error && selected === npcId) subjectFeedback = r.error;
      render();
    });
  });

  function renderAudiences(): void {
    const list = audiencesView(world);
    setHtmlIfChanged(q<HTMLElement>('.kg-audiences'), list.length
      ? `<h3>Audiências (${list.length})</h3><ul class="kg-aud-list">${list
          .map((a) => `<li><strong>${esc(a.nome)}</strong>: ${esc(a.motivo)}<div class="kg-row"><button type="button" data-receive="${esc(a.id)}">Receber</button><button type="button" data-dismiss="${esc(a.id)}">Dispensar</button></div></li>`)
          .join('')}</ul>`
      : '');
  }

  function renderSubject(): void {
    const box = q<HTMLElement>('.kg-subject');
    if (!selected || !world.npcs[selected]) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const v = subjectView(world, selected);
    q('.kg-subject-info').innerHTML = `
      <h3>${esc(v.nome)}</h3>
      <p class="kg-muted">${esc(v.profissao)}${v.cargos.length ? `; cargos: ${esc(v.cargos.join(', '))}` : ''}; situação: ${esc(v.situacao)}</p>`;
    const set = (sel: string, show: boolean) => {
      const b = q<HTMLButtonElement>(sel);
      b.hidden = !show;
    };
    set('[data-royal="prender"]', v.podePrender);
    set('[data-royal="soltar"]', v.podeSoltar);
    set('[data-royal="exilar"]', v.vivo);
    set('[data-royal="executar"]', v.vivo);
    set('[data-royal="nomear"]', v.vivo && v.situacao === 'livre');
    set('[data-royal="demitir"]', v.cargos.length > 0);
    set('[data-royal="dar_ouro"]', v.vivo);
    set('[data-royal="investigar"]', v.vivo);
    q('[data-royal="executar"]').textContent = confirming === 'executar' ? CONFIRM_TEXT.executar! : 'Executar';
    q('[data-royal="exilar"]').textContent = confirming === 'exilar' ? CONFIRM_TEXT.exilar! : 'Exilar';
    q('.kg-subject-feedback').textContent = subjectFeedback;

    el.querySelectorAll<HTMLElement>('.kg-powers').forEach((row) => (row.hidden = !v.vivo));
    const chatBox = q<HTMLElement>('.kg-chat');
    chatBox.hidden = !v.temMente || !v.vivo;
    if (v.temMente) {
      const waiting = deps.awaiting(selected);
      q('.kg-chat-log').innerHTML =
        v.chat.map((l) => `<li class="${l.quem === 'Rei' ? 'kg-from-king' : 'kg-from-npc'}"><strong>${esc(l.quem)}:</strong> ${esc(l.texto)}</li>`).join('') +
        (waiting ? `<li class="kg-muted">${esc(v.nome)} está pensando…</li>` : '');
      const form = q<HTMLFormElement>('.kg-chat-form');
      form.querySelector('button')!.disabled = waiting || !v.vivo;
      const order = pendingOrder && pendingOrder.npcId === selected ? pendingOrder : null;
      q('.kg-chat-order').innerHTML = order
        ? `<p>Entendi a ordem: <strong>${esc(describeDecree(order.decree))}</strong>.</p><div class="kg-row"><button type="button" data-act="order-yes">Confirmar</button><button type="button" data-act="order-no">Ignorar</button></div>`
        : '';
    }
  }

  function renderPeople(): void {
    const box = q<HTMLDetailsElement>('.kg-people');
    if (!box.open) return; // só redesenha aberta (evita engolir cliques à toa)
    setHtmlIfChanged(q<HTMLElement>('.kg-people-list'), peopleView(world, deps.mode())
      .map((p) => `<li><button type="button" data-person="${esc(p.id)}" class="kg-person${p.id === selected ? ' kg-person-sel' : ''}">${esc(p.nome)}</button> <span class="kg-muted">${esc(p.onde)}${p.escondido ? ' (dentro)' : ''}</span></li>`)
      .join(''));
  }

  function render(): void {
    if (!visible) return;
    renderPeople();
    if (confirming && !isConfirmFresh(confirmingAt, Date.now())) confirming = null;
    renderAudiences();
    renderSubject();
    const v = kingdomView(world);
    q('.kg-status').innerHTML = `
      <h2>${esc(v.estacao)}</h2>
      <p class="kg-muted">${esc(v.invernoEm)}</p>
      <dl>
        <dt>Comida</dt><dd class="${v.comidaAlerta ? 'kg-warn' : ''}">${esc(v.comida)}</dd>
        <dt>Lavoura</dt><dd>${esc(v.lavoura)}</dd>
        <dt>Madeira</dt><dd>${v.madeira}</dd>
        <dt>Tesouro</dt><dd>${v.tesouro} de ouro</dd>
        <dt>Povo</dt><dd>${esc(v.povo)}</dd>
        ${v.construcoes.length ? `<dt>Obras</dt><dd>${v.construcoes.map(esc).join('<br>')}</dd>` : ''}
      </dl>
      ${v.alertas.length ? `<ul class="kg-alerts">${v.alertas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}`;
    el.querySelectorAll<HTMLButtonElement>('[data-tax]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tax === v.taxa)));
    q('[data-act="ration"]').textContent = v.racionamento ? 'Acabar com o racionamento' : 'Racionar a comida';
    q('.kg-orders').innerHTML = v.ordens.length
      ? v.ordens
          .map((o) => `<li><strong>${esc(o.responsavel)}</strong>: ${esc(o.decreto)} <span class="kg-muted">(${esc(o.status)})</span>${o.relato ? `<div class="kg-relato">“${esc(o.relato)}”</div>` : ''}</li>`)
          .join('')
      : '<li class="kg-muted">Nenhuma ordem ainda.</li>';
  }

  function selectNpc(id: NpcId): void {
    if (!world.npcs[id]) return;
    if (selected !== id) {
      subjectFeedback = '';
      confirming = null;
    }
    selected = id;
    if (!visible) {
      visible = true;
      el.hidden = false;
    }
    render();
  }

  setInterval(render, 500);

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
    selectNpc,
    get visible() {
      return visible;
    },
  };
}
