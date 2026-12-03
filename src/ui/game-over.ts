import { formatGameMinutes } from '../sim/clock';
import { formatSeason } from '../sim/economy/calendar';
import { heirOf } from '../sim/regicide/attack';
import type { World } from '../sim/types';
import { esc } from './kingdom-panel';

const TENTATIVAS = new Set(['tentativa_regicidio', 'tentativa_veneno', 'tentativa_golpe', 'regicidio', 'golpe']);

/** Crônica do reinado: contagens a partir dos eventos e alertas (verdade, como a crônica de um historiador). */
export function chronicle(world: World) {
  const count = (kind: string) => world.events.filter((e) => e.kind === kind).length;
  const crises = new Map<string, number>();
  for (const e of world.events) if (e.kind === 'crise') crises.set(e.description, (crises.get(e.description) ?? 0) + 1);
  const desviado = Object.values(world.economy.skimmedBy).reduce((a, b) => a + b, 0);
  return {
    quando: formatSeason(world),
    mortesFome: count('morte_fome'),
    assassinatos: count('assassinato'),
    desercoes: count('desercao'),
    colheitas: world.economy.alerts.filter((a) => a.text.startsWith('Colheita')).length,
    crises: [...crises.entries()].map(([d, n]) => `${d}${n > 1 ? ` (${n}×)` : ''}`),
    desviado: Math.round(desviado),
    tentativas: world.events
      .filter((e) => TENTATIVAS.has(e.kind))
      .map((e) => ({ quando: formatGameMinutes(e.timeMin), texto: e.description })),
    herdeiro: world.king.deposedBy ? (world.npcs[world.king.deposedBy]?.name ?? 'o usurpador') : heirOf(world),
  };
}

/** Mostra a tela de fim de jogo assim que a simulação marcar gameOver; pausa o relógio. */
export function mountGameOver(el: HTMLElement, world: World): void {
  el.classList.add('game-over');
  el.hidden = true;
  const timer = setInterval(() => {
    const go = world.economy.gameOver;
    if (!go) return;
    clearInterval(timer);
    world.clock.paused = true;
    const c = chronicle(world);
    el.innerHTML = `
      <div class="go-card" role="dialog" aria-modal="true" aria-labelledby="go-title">
        <h2 id="go-title">${esc(go.reason)}</h2>
        <p>${esc(c.quando)}</p>
        <ul>
          <li>Mortes por fome: ${c.mortesFome}</li>
          <li>Assassinatos: ${c.assassinatos}</li>
          <li>Deserções na guarda: ${c.desercoes}</li>
          <li>Colheitas: ${c.colheitas}</li>
          <li>Crises: ${c.crises.length ? c.crises.map(esc).join('; ') : 'nenhuma'}</li>
          <li>Ouro desviado pelos seus homens de confiança: ${c.desviado}</li>
          <li>Herdeiro: ${esc(c.herdeiro)}</li>
        </ul>
        ${c.tentativas.length ? `<h3>Tentativas contra o rei</h3><ul>${c.tentativas.map((t) => `<li>${esc(t.quando)}: ${esc(t.texto)}</li>`).join('')}</ul>` : ''}
        <button type="button" data-act="close">Ver o reino</button>
      </div>`;
    el.hidden = false;
    el.querySelector('[data-act="close"]')!.addEventListener('click', () => (el.hidden = true));
  }, 500);
}
