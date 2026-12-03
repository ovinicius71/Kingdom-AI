import Phaser from 'phaser';
import './ui/styles.css';
import { readAiConfig } from './ai/config';
import { AiGateway, DEFAULT_GATEWAY } from './ai/gateway';
import { FakeProvider } from './ai/providers/fake';
import { OllamaProvider } from './ai/providers/ollama';
import { OpenRouterProvider } from './ai/providers/openrouter';
import type { LlmProvider, ProviderId } from './ai/types';
import { MindSystem } from './mind/mind-system';
import { ObserverLog } from './observer/log';
import type { BuildingMode } from './art/layout';
import { readMode, saveMode, shortcutAction } from './ui/safe-ui';
import { WorldScene } from './render/world-scene';
import { advanceClock, formatGameTime } from './sim/clock';
import { createRng } from './sim/rng';
import { createWorld, stepWorld } from './sim/world';
import { dismissAudience, receiveAudience } from './sim/audiences';
import { issueDecree } from './sim/economy/orders';
import type { Cargo } from './sim/economy/types';
import { appoint, arrangeMarriage, dismiss, execute, exile, giveGold, imprison, release, setShift, type RoyalResult } from './sim/royal';
import { orderKingTo } from './sim/regicide/king';
import { cargosOf } from './sim/economy/orders';
import { mountGameOver } from './ui/game-over';
import { mountKingdomPanel } from './ui/kingdom-panel';
import { mountObserverPanel } from './ui/observer-panel';
import { mountTopBar } from './ui/top-bar';
import { mountPeopleMenu } from './ui/people-menu';

const cfg = readAiConfig();
const seed = Date.now() % 1e9;
const world = createWorld(seed);

const providers: Partial<Record<ProviderId, LlmProvider>> = {};
if (cfg.mode === 'fake') providers.fake = new FakeProvider(undefined, 400);
else {
  if (cfg.mode === 'real') providers.local = new OllamaProvider('/api/ollama', cfg.localModel);
  if (cfg.cloudModel) providers.cloud = new OpenRouterProvider('/api/openrouter', cfg.cloudModel, cfg.cloudPriceIn, cfg.cloudPriceOut);
}
const gateway = new AiGateway(providers, {
  ...DEFAULT_GATEWAY,
  mode: cfg.mode === 'fake' ? 'fake' : 'real',
  budgetUsd: cfg.budgetUsd,
  cloudPerMinute: cfg.cloudPerMinute,
});
const log = new ObserverLog();
gateway.onCall = (c) => log.addCall(c);
const mind = new MindSystem(world, gateway, log, createRng(seed + 1));

const app = document.getElementById('app')!;
app.innerHTML = '<header id="top-bar"></header><main id="game"><aside id="kingdom"></aside><aside id="observer"></aside><div id="people"></div><div id="game-over"></div></main>';

const observer = mountObserverPanel(document.getElementById('observer')!, world, log);
const err = (r: RoyalResult | { ok: true } | { ok: false; error: string }) => (r.ok ? null : r.error);
const kingdom = mountKingdomPanel(document.getElementById('kingdom')!, world, {
  issue: (d) => err(issueDecree(world, d)),
  goTo: (local) => err(orderKingTo(world, local)),
  royal: (acao, npcId, extra) => {
    switch (acao) {
      case 'nomear':
        return err(appoint(world, npcId, extra as Cargo));
      case 'demitir': {
        const c = cargosOf(world, npcId)[0];
        return c ? err(dismiss(world, c)) : 'Essa pessoa não tem cargo.';
      }
      case 'prender':
        return err(imprison(world, npcId));
      case 'soltar':
        return err(release(world, npcId));
      case 'exilar':
        return err(exile(world, npcId));
      case 'executar':
        return err(execute(world, npcId));
      case 'dar_ouro':
        return err(giveGold(world, npcId, Number(extra)));
      case 'investigar':
        return err(issueDecree(world, { kind: 'investigar', alvo: npcId, nome: world.npcs[npcId]?.name ?? npcId }));
      case 'arranjar':
        return err(arrangeMarriage(world, npcId, String(extra ?? '')));
      case 'turno':
        return err(setShift(world, npcId, extra === 'dia' || extra === 'noite' ? extra : null));
    }
    return null;
  },
  chat: async (npcId, text) => {
    const r = await mind.sendKingMessage(npcId, text);
    return r.ok ? { ordem: r.ordem } : { ordem: null, error: r.error };
  },
  awaiting: (npcId) => mind.isAwaitingReply(npcId),
  receive: (id) => receiveAudience(world, id)?.npcId ?? null,
  dismiss: (id) => void dismissAudience(world, id),
  mode: () => mode,
  select: (id) => selectEverywhere(id),
});
mountGameOver(document.getElementById('game-over')!, world);

const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();
let mode: BuildingMode = readMode(storage);

const toggleMode = () => {
  mode = mode === 'telhados' ? 'corte' : 'telhados';
  saveMode(storage, mode);
};

const togglePause = () => (world.clock.paused = !world.clock.paused);
const setSpeed = (s: 1 | 2 | 3) => (world.clock.speed = s);

const topBar = mountTopBar(document.getElementById('top-bar')!, {
  getStatus: () => {
    const h = gateway.health();
    return {
      time: formatGameTime(world.clock),
      paused: world.clock.paused,
      speed: world.clock.speed,
      spentUsd: gateway.budget.spentUsd,
      capUsd: gateway.budget.capUsd,
      localUp: h.localUp,
      cloudUp: h.cloudUp,
      pendingLocal: gateway.pendingCount('local'),
      pendingCloud: gateway.pendingCount('cloud'),
      mode: cfg.mode,
    };
  },
  onTogglePause: togglePause,
  onSpeed: setSpeed,
  onToggleObserver: () => observer.toggle(),
  onToggleKingdom: () => kingdom.toggle(),
  onTogglePeople: () => people.toggle(),
  getMode: () => mode,
  onToggleMode: toggleMode,
});

const scene = new WorldScene({
  world,
  onTick: (real) => {
    stepWorld(world, advanceClock(world.clock, real));
    mind.update(real);
  },
  getActiveTurns: () => mind.activeTurns(),
  getMode: () => mode,
  onSelectNpc: (id) => selectEverywhere(id),
});

let selectedId: string | null = null;

/** Menu Personagens: escolher alguém pelo nome ou cargo e abrir a ficha ou o observador. */
const people = mountPeopleMenu(document.getElementById('people')!, {
  world,
  mode: () => mode,
  selected: () => selectedId,
  onFicha: (id) => {
    selectEverywhere(id);
    kingdom.show();
  },
  onObservar: (id) => {
    selectEverywhere(id);
    observer.show();
  },
});

/** Seleciona a pessoa no mapa, no observador e na ficha do rei. */
function selectEverywhere(id: string): void {
  selectedId = id;
  scene.selectNpc(id);
  observer.selectNpc(id);
  kingdom.selectNpc(id);
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0d1424',
  pixelArt: true,
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  scene,
});

window.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  const action = shortcutAction(e, people.visible, !!t.closest('input, textarea, select'));
  if (!action) return;
  // espaço rolaria a página; P viraria letra na busca que acabou de ganhar o foco
  if (action === 'pause' || action === 'people') e.preventDefault();
  if (action === 'pause') togglePause();
  else if (action.startsWith('speed')) setSpeed(Number(action.slice(5)) as 1 | 2 | 3);
  else if (action === 'observer') observer.toggle();
  else if (action === 'kingdom') kingdom.toggle();
  else if (action === 'mode') toggleMode();
  else if (action === 'people') people.toggle();
  else if (action === 'closePeople') people.hide();
  topBar.refresh();
});

setInterval(() => gateway.pump(), 1000);
setInterval(() => topBar.refresh(), 250);
void gateway.pollHealth();
setInterval(() => void gateway.pollHealth(), 15_000);

// Só em desenvolvimento: acesso para depurar e testar no console do navegador.
if (import.meta.env.DEV) (window as unknown as { __reino: unknown }).__reino = { world, mind, kingdom, observer, gateway, log };
