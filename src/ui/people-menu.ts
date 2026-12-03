import { cachedMapGrid, isHiddenIndoors, type BuildingMode } from '../art/layout';
import { CARGO_NAMES, cargosOf } from '../sim/economy/orders';
import { locationAt } from '../sim/map';
import type { Npc, NpcId, World } from '../sim/types';
import { esc } from './kingdom-panel';
import { spouseOf } from '../sim/family/couples';

export interface PersonRow {
  id: NpcId;
  nome: string;
  /** Cargos do reino, ou a profissão de quem não tem cargo. */
  cargo: string;
  onde: string;
  /** Está dentro de um prédio coberto no modo telhados (não aparece no mapa). */
  escondido: boolean;
}

const ROYAL_IDS = new Set(['irmao_rei', 'filha_rei']);
/** Sem acento e em minúsculas, para a busca. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** 0 = realeza, 1 = quem tem cargo do reino, 2 = demais com mente, 3 = povo. */
function rank(world: World, n: Npc): number {
  if (ROYAL_IDS.has(n.id)) return 0;
  if (cargosOf(world, n.id).length > 0) return 1;
  return n.mind ? 2 : 3;
}

/** Palavras de busca pela família (o que é público: casado, grávida, criança). */
function familyTags(world: World, id: NpcId): string {
  const n = world.npcs[id];
  return [spouseOf(world, id) ? 'casado casada' : '', n.gravidaAteMin !== undefined ? 'grávida gravida' : '', n.role === 'criança' ? 'criança crianca' : ''].join(' ');
}

/** Lista do menu Personagens: filtrada pela busca e ordenada com a corte primeiro. */
export function peopleMenuView(world: World, mode: BuildingMode, opts: { busca: string; todos: boolean }): PersonRow[] {
  const grid = mode === 'telhados' ? cachedMapGrid(world, mode) : undefined;
  const q = fold(opts.busca.trim());
  return Object.values(world.npcs)
    .filter((n) => n.alive && (opts.todos || n.mind))
    .map((n) => {
      const cargos = cargosOf(world, n.id).map((c) => CARGO_NAMES[c]);
      const row: PersonRow = {
        id: n.id,
        nome: n.name.replace(/\s*\(.*?\)\s*/g, ' ').trim(),
        cargo: cargos.length ? cargos.join(', ') : n.role,
        onde: locationAt(world.map, n.pos)?.name ?? 'pelas ruas',
        escondido: isHiddenIndoors(world, n, mode, grid),
      };
      return { row, rank: rank(world, n) };
    })
    .filter(({ row }) => !q || fold(`${row.nome} ${row.cargo} ${row.onde} ${familyTags(world, row.id)}`).includes(q))
    .sort((a, b) => a.rank - b.rank || a.row.nome.localeCompare(b.row.nome, 'pt'))
    .map(({ row }) => row);
}

export interface PeopleMenuDeps {
  world: World;
  mode(): BuildingMode;
  selected(): NpcId | null;
  /** Seleciona e abre a ficha no painel do rei. */
  onFicha(id: NpcId): void;
  /** Seleciona e abre o observador na pessoa. */
  onObservar(id: NpcId): void;
}

export interface PeopleMenu { show(): void; hide(): void; toggle(): void; readonly visible: boolean }

export function mountPeopleMenu(el: HTMLElement, deps: PeopleMenuDeps): PeopleMenu {
  el.classList.add('people-menu');
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Personagens');
  el.innerHTML = `
    <div class="pm-head">
      <h2>Personagens</h2>
      <button type="button" class="pm-close" data-act="close" aria-label="Fechar" title="Tecla P ou Esc">✕</button>
    </div>
    <input type="search" class="pm-search" placeholder="Buscar por nome, cargo ou lugar" aria-label="Buscar personagem" />
    <label class="pm-all"><input type="checkbox" class="pm-todos" /> mostrar também o povo</label>
    <ul class="pm-list"></ul>
    <p class="pm-empty" hidden>Ninguém com esse nome, cargo ou lugar.</p>`;
  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  const search = q<HTMLInputElement>('.pm-search');
  const todos = q<HTMLInputElement>('.pm-todos');
  const list = q<HTMLUListElement>('.pm-list');
  let visible = false;

  /**
   * Linhas por pessoa: se a ordem não mudou, só o texto de cada linha é atualizado e os
   * botões continuam os mesmos (o clique não se perde enquanto as pessoas andam).
   */
  function render(): void {
    if (!visible) return;
    const rows = peopleMenuView(deps.world, deps.mode(), { busca: search.value, todos: todos.checked });
    const key = rows.map((r) => r.id).join('|');
    if (list.dataset.key !== key) {
      list.dataset.key = key;
      list.innerHTML = rows
        .map(
          (r) => `<li data-id="${esc(r.id)}">
            <div class="pm-who"><strong class="pm-name"></strong><span class="pm-cargo"></span><span class="pm-where"></span></div>
            <div class="pm-acts"><button type="button" data-ficha="${esc(r.id)}">Ficha</button><button type="button" data-observar="${esc(r.id)}">Observar</button></div>
          </li>`,
        )
        .join('');
    }
    const sel = deps.selected();
    rows.forEach((r, i) => {
      const li = list.children[i] as HTMLElement;
      li.classList.toggle('pm-sel', r.id === sel);
      const set = (cls: string, text: string) => {
        const span = li.querySelector(cls) as HTMLElement;
        if (span.textContent !== text) span.textContent = text;
      };
      set('.pm-name', r.nome);
      set('.pm-cargo', r.cargo);
      set('.pm-where', r.onde + (r.escondido ? ' (dentro)' : ''));
    });
    q<HTMLElement>('.pm-empty').hidden = rows.length > 0;
  }

  el.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.act === 'close') return menu.hide();
    const id = b.dataset.ficha ?? b.dataset.observar;
    if (!id) return;
    if (b.dataset.ficha) deps.onFicha(id);
    else deps.onObservar(id);
    menu.hide(); // o painel escolhido abre no lugar do menu
  });
  search.addEventListener('input', render);
  todos.addEventListener('change', render);
  setInterval(render, 500);

  const menu: PeopleMenu = {
    show() {
      visible = true;
      el.hidden = false;
      render();
      search.focus();
      search.select();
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
  return menu;
}
