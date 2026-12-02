export interface StatusInput {
  time: string;
  paused: boolean;
  speed: 1 | 2 | 3;
  spentUsd: number;
  capUsd: number;
  localUp: boolean;
  cloudUp: boolean;
  pendingLocal: number;
  pendingCloud: number;
  mode: 'fake' | 'real' | 'cloud';
}

export interface StatusView { clock: string; cost: string; providers: string; warning: string | null }

export function formatStatus(s: StatusInput): StatusView {
  const budgetExceeded = s.spentUsd >= s.capUsd;
  const cloudUsable = s.cloudUp && !budgetExceeded;
  let warning: string | null = null;
  if (s.mode === 'cloud') {
    if (budgetExceeded) warning = 'Teto de gasto atingido — NPCs só na rotina';
    else if (!s.cloudUp) warning = 'Nuvem sem modelo configurado — NPCs só na rotina';
  } else if (s.mode === 'real') {
    if (!s.localUp && !cloudUsable) warning = 'Sem IA disponível — NPCs só na rotina';
    else if (!s.localUp) warning = 'Ollama fora do ar — usando nuvem';
    else if (budgetExceeded) warning = 'Teto de gasto atingido — só modelo local';
  }
  return {
    clock: `${s.time} (${s.paused ? 'pausado' : `${s.speed}x`})`,
    cost: `US$${s.spentUsd.toFixed(2)} / ${s.capUsd.toFixed(2)}`,
    providers:
      s.mode === 'fake'
        ? 'IA falsa'
        : s.mode === 'cloud'
          ? `Só nuvem (${s.pendingCloud} na fila)`
          : `Local ${s.localUp ? 'ligado' : 'fora do ar'} (${s.pendingLocal} na fila), nuvem ${s.cloudUp ? 'ligada' : 'desligada'} (${s.pendingCloud} na fila)`,
    warning,
  };
}

export interface TopBarDeps {
  getStatus(): StatusInput;
  onTogglePause(): void;
  onSpeed(speed: 1 | 2 | 3): void;
  onToggleObserver(): void;
  onToggleKingdom(): void;
  onTogglePeople(): void;
  getMode(): 'telhados' | 'corte';
  onToggleMode(): void;
}

export function mountTopBar(el: HTMLElement, deps: TopBarDeps): { refresh(): void } {
  el.classList.add('top-bar');
  el.innerHTML = `
    <button type="button" class="tb-kingdom" data-act="kingdom" title="Tecla R">Reino</button>
    <button type="button" class="tb-people" data-act="people" title="Tecla P">Personagens</button>
    <div class="tb-clock" aria-live="off"></div>
    <div class="tb-controls" role="group" aria-label="Tempo">
      <button type="button" data-act="pause" title="Espaço"></button>
      <button type="button" data-speed="1" title="Tecla 1">1x</button>
      <button type="button" data-speed="2" title="Tecla 2">2x</button>
      <button type="button" data-speed="3" title="Tecla 3">3x</button>
    </div>
    <div class="tb-warning" role="status"></div>
    <div class="tb-meta">
      <span class="tb-providers"></span>
      <span class="tb-cost" title="Gasto com a nuvem nesta sessão / teto"></span>
    </div>
    <button type="button" class="tb-mode" data-act="mode" title="Tecla T: alterna entre telhados e corte"></button>
    <button type="button" class="tb-observer" data-act="observer" title="Tecla O">Observador</button>
  `;
  const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  el.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.act === 'pause') deps.onTogglePause();
    else if (b.dataset.act === 'observer') deps.onToggleObserver();
    else if (b.dataset.act === 'kingdom') deps.onToggleKingdom();
    else if (b.dataset.act === 'people') deps.onTogglePeople();
    else if (b.dataset.act === 'mode') deps.onToggleMode();
    else if (b.dataset.speed) deps.onSpeed(Number(b.dataset.speed) as 1 | 2 | 3);
    refresh();
  });

  function refresh(): void {
    const s = deps.getStatus();
    const v = formatStatus(s);
    q('.tb-clock').textContent = v.clock;
    q('.tb-cost').textContent = v.cost;
    q('.tb-providers').textContent = v.providers;
    const w = q('.tb-warning');
    w.textContent = v.warning ?? '';
    w.hidden = !v.warning;
    q('[data-act="pause"]').textContent = s.paused ? 'Continuar' : 'Pausar';
    q('[data-act="mode"]').textContent = deps.getMode() === 'telhados' ? 'Prédios: telhados' : 'Prédios: corte';
    el.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === s.speed)));
  }

  refresh();
  return { refresh };
}
