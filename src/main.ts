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
import { WorldScene } from './render/world-scene';
import { advanceClock, formatGameTime } from './sim/clock';
import { createRng } from './sim/rng';
import { createWorld, stepWorld } from './sim/world';
import { issueDecree } from './sim/economy/orders';
import { mountGameOver } from './ui/game-over';
import { mountKingdomPanel } from './ui/kingdom-panel';
import { mountObserverPanel } from './ui/observer-panel';
import { mountTopBar } from './ui/top-bar';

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
app.innerHTML = '<header id="top-bar"></header><main id="game"><aside id="kingdom"></aside><aside id="observer"></aside><div id="game-over"></div></main>';

const observer = mountObserverPanel(document.getElementById('observer')!, world, log);
const kingdom = mountKingdomPanel(document.getElementById('kingdom')!, world, {
  issue: (d) => {
    const r = issueDecree(world, d);
    return r.ok ? null : r.error;
  },
});
mountGameOver(document.getElementById('game-over')!, world);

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
});

const scene = new WorldScene({
  world,
  onTick: (real) => {
    stepWorld(world, advanceClock(world.clock, real));
    mind.update(real);
  },
  getActiveTurns: () => mind.activeTurns(),
  onSelectNpc: (id) => {
    scene.selectNpc(id);
    observer.selectNpc(id);
  },
});

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#2a1f17',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  scene,
});

window.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('input, textarea, select')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePause();
  } else if (e.key === '1' || e.key === '2' || e.key === '3') setSpeed(Number(e.key) as 1 | 2 | 3);
  else if (e.key.toLowerCase() === 'o') observer.toggle();
  else if (e.key.toLowerCase() === 'r') kingdom.toggle();
  else return;
  topBar.refresh();
});

setInterval(() => gateway.pump(), 1000);
setInterval(() => topBar.refresh(), 250);
void gateway.pollHealth();
setInterval(() => void gateway.pollHealth(), 15_000);
