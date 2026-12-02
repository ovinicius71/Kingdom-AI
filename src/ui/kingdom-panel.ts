import { BUILDINGS } from '../sim/economy/buildings';
import { daysUntilWinter, formatSeason } from '../sim/economy/calendar';
import { CROPS } from '../sim/economy/farm';
import { describeDecree } from '../sim/economy/orders';
import { kingdomSatisfaction } from '../sim/economy/satisfaction';
import type { BuildingId, CropId, Decree, TaxLevel, UnrestStage } from '../sim/economy/types';
import { formatGameMinutes } from '../sim/clock';
import type { World } from '../sim/types';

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

// ---------- DOM ----------

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface KingdomPanel { show(): void; hide(): void; toggle(): void; readonly visible: boolean }

export function mountKingdomPanel(el: HTMLElement, world: World, deps: { issue(d: Decree): string | null }): KingdomPanel {
  let visible = false;
  el.classList.add('kingdom');
  el.hidden = true;
  el.setAttribute('aria-label', 'Reino');
  const cropOptions = (Object.keys(CROPS) as CropId[]).map((c) => `<option value="${c}">${CROPS[c].nome}</option>`).join('');
  const buildOptions = (Object.keys(BUILDINGS) as BuildingId[])
    .map((b) => `<option value="${b}">${BUILDINGS[b].nome} (${BUILDINGS[b].ouro} ouro, ${BUILDINGS[b].madeira} madeira)</option>`)
    .join('');
  el.innerHTML = `
    <div class="kg-status"></div>
    <section class="kg-decrees">
      <h3>Decretos</h3>
      <div class="kg-row"><span>Impostos</span>
        <button type="button" data-tax="baixo">baixos</button><button type="button" data-tax="medio">médios</button><button type="button" data-tax="alto">altos</button></div>
      <div class="kg-row"><span>Plantar</span><select data-role="crop">${cropOptions}</select><button type="button" data-act="crop">Decretar</button></div>
      <div class="kg-row"><span>Racionamento</span><button type="button" data-act="ration"></button></div>
      <div class="kg-row"><span>Comprar comida</span><input type="number" min="1" step="10" value="100" data-role="verba" aria-label="Verba em ouro" /><button type="button" data-act="buy">Comprar</button></div>
      <div class="kg-row"><span>Construir</span><select data-role="build">${buildOptions}</select><button type="button" data-act="build">Mandar construir</button></div>
      <div class="kg-row"><button type="button" data-act="repress">Reprimir protestos</button><button type="button" data-act="banquet">Dar um banquete</button></div>
      <p class="kg-feedback" role="status"></p>
    </section>
    <section><h3>Ordens</h3><ol class="kg-orders"></ol></section>`;
  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  const feedback = q<HTMLParagraphElement>('.kg-feedback');

  const send = (d: Decree) => {
    const err = deps.issue(d);
    feedback.textContent = err ?? `Decreto enviado: ${describeDecree(d)}.`;
    feedback.classList.toggle('kg-error', !!err);
    render();
  };

  el.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.tax) return send({ kind: 'impostos', level: b.dataset.tax as TaxLevel });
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
    }
  });

  function render(): void {
    if (!visible) return;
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
    get visible() {
      return visible;
    },
  };
}
