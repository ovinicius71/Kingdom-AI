import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../../mind/prompt';
import { validateAction } from '../actions/execute';
import { GAME_MS_PER_HOUR, START_HOUR } from '../clock';
import { appoint, execute } from '../royal';
import { chooseRoutineTask, updateNeeds } from '../routine';
import type { Npc, World } from '../types';
import { createWorld } from '../world';
import { arrangeMarriage } from './arranged';
import { createChild } from './births';
import { marry } from './couples';
import { CRESCER_MIN, hourlyGrowth } from './growth';

let w: World;
let crianca: Npc;
const passMin = (min: number) => (w.clock.simMs += (min / 60) * GAME_MS_PER_HOUR);
beforeEach(() => {
  w = createWorld(1);
  marry(w, w.npcs.ferreiro, w.npcs.padeira, { arranjado: false });
  crianca = createChild(w, w.npcs.padeira, 'ferreiro', 'ferreiro');
});

test('criança não trabalha: de dia brinca em casa, na praça ou na igreja', () => {
  w.clock.simMs = (10 - START_HOUR) * GAME_MS_PER_HOUR;
  crianca.needs.fome = 0;
  for (let i = 0; i < 20; i++) {
    const t = chooseRoutineTask(w, crianca);
    expect(t.tipo).toBe('ir_a');
    expect([crianca.home, 'praca', 'igreja']).toContain(t.params.local);
  }
});

test('criança come metade', () => {
  const adulto = w.npcs.mestre_obras;
  crianca.needs.fome = 0;
  adulto.needs.fome = 0;
  updateNeeds(crianca, GAME_MS_PER_HOUR * 4);
  updateNeeds(adulto, GAME_MS_PER_HOUR * 4);
  expect(crianca.needs.fome).toBeCloseTo(adulto.needs.fome / 2);
});

test('cresce 16 anos em 12 dias de jogo; na metade tem 8', () => {
  passMin(CRESCER_MIN / 2);
  hourlyGrowth(w);
  expect(crianca.age).toBe(8);
  expect(crianca.role).toBe('criança');
  passMin(CRESCER_MIN / 2);
  hourlyGrowth(w);
  expect(crianca.age).toBe(16);
  expect(crianca.role).not.toBe('criança');
  expect(crianca.name).not.toContain('filh');
  expect(['ferreiro', 'padeira']).toContain(crianca.role);
  expect(w.events.find((e) => e.kind === 'cresceu')?.description).toBe(`${crianca.name} cresceu`);
});

test('filho do povo, ao crescer, vai para a casa com menos gente e ganha o ofício de um dos pais', () => {
  const mae = Object.values(w.npcs).find((n) => !n.mind && n.sexo === 'f' && n.age >= 16 && w.map.locations[n.home].kind === 'casa')!;
  const f = createChild(w, mae, undefined, undefined);
  passMin(CRESCER_MIN);
  hourlyGrowth(w);
  expect(f.role).toBe(mae.role);
  const moradores = (h: string) => Object.values(w.npcs).filter((n) => n.alive && n.home === h).length;
  const casas = Object.values(w.map.locations).filter((l) => l.kind === 'casa').map((l) => moradores(l.id));
  expect(moradores(f.home)).toBeLessThanOrEqual(Math.min(...casas) + 1);
  expect(f.name).toBe(`${f.name.split(' ')[0]} (${mae.role})`);
});

test('filho da realeza vira jovem da corte', () => {
  const neto = createChild(w, w.npcs.filha_rei, 'nobre_ambicioso', 'nobre_ambicioso');
  passMin(CRESCER_MIN);
  hourlyGrowth(w);
  expect(neto.role).toBe('jovem da corte');
});

test('criança não se executa, não se nomeia, não se casa e só faz o que criança faz', () => {
  expect(execute(w, crianca.id)).toEqual({ ok: false, error: 'Não se executa uma criança.' });
  expect(appoint(w, crianca.id, 'chanceler').ok).toBe(false);
  expect(arrangeMarriage(w, crianca.id, 'mestre_obras').ok).toBe(false);
  const cat = buildThinkMessages(w, crianca)[1].content;
  for (const a of ['cortejar', 'pedir_namoro', 'contratar_assassino', 'conspirar_com', 'atacar_rei', 'assassinar', 'ter_um_caso', 'trabalhar']) expect(cat).not.toContain(`- ${a}(`);
  expect(cat).toContain('- ir_a(');
  expect(validateAction(w, crianca, { tipo: 'assassinar', alvo: 'aldric' }).ok).toBe(false);
  expect(validateAction(w, w.npcs.aldric, { tipo: 'cortejar', alvo: crianca.id }).ok).toBe(false);
});
