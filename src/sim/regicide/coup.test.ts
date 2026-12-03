import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../../mind/prompt';
import { GAME_MS_PER_HOUR, gameMinutes, START_HOUR } from '../clock';
import type { Npc, World } from '../types';
import { createWorld, stepWorld } from '../world';
import { coupDefense, coupStrength, tryCoup, tryPoison } from './coup';
import { orderKingTo } from './king';
import { joinConspiracy } from './plots';

let w: World;
let soldados: Npc[];
const rolls = (...vs: number[]) => () => vs.shift() ?? 0.99;
const catalog = (n: Npc) => buildThinkMessages(w, n)[1].content;
const taskOf = (n: Npc) => n.task;

beforeEach(() => {
  w = createWorld(1);
  w.clock.simMs = (10 - START_HOUR) * GAME_MS_PER_HOUR;
  soldados = Object.values(w.npcs).filter((n) => n.role === 'soldado');
  w.economy.escala = {};
});

test('envenenar: só quem mora ou trabalha no castelo, com motivo e com o rei lá', () => {
  const servo = Object.values(w.npcs).find((n) => n.role === 'servo do castelo')!;
  servo.relations.rei = { afinidade: -50, confianca: 0, medo: 0, romance: 0 };
  expect(catalog(w.npcs.filha_rei)).not.toContain('- envenenar_rei(');
  w.npcs.filha_rei.relations.rei.afinidade = -50;
  expect(catalog(w.npcs.filha_rei)).toContain('- envenenar_rei(');
  const f = w.npcs.ferreiro;
  f.relations.rei.afinidade = -50;
  expect(catalog(f)).not.toContain('- envenenar_rei(');
  orderKingTo(w, 'praca');
  stepWorld(w, 60_000);
  expect(catalog(w.npcs.filha_rei)).not.toContain('- envenenar_rei(');
});

test('veneno: 35% mata; se falha, todos sabem da tentativa, mas não de quem', () => {
  const f = w.npcs.filha_rei;
  expect(tryPoison(w, f, rolls(0.5))).toBe(false);
  const ev = w.events.find((e) => e.kind === 'tentativa_veneno')!;
  expect(ev.description).not.toContain(f.name);
  expect(w.king.poisonAttempts).toContain(f.id);
  expect(tryPoison(w, f, rolls(0.2))).toBe(true);
  expect(w.economy.gameOver?.reason).toContain('envenenado');
});

test('veneno contratado vence: com o rei no castelo o servo envenena; fora, reagenda', () => {
  const servo = Object.values(w.npcs).find((n) => n.role === 'servo do castelo')!;
  w.contracts.push({ id: 't1', contratanteId: 'aldric', contratadoId: servo.id, valor: 20, pago: 10, criadoMin: 0, veneno: true });
  servo.needs.fome = 0;
  const now = gameMinutes(w.clock);
  w.economy.scheduled.push({ atMin: now + 60, kind: 'veneno_contratado', npcId: servo.id });
  w.clock.simMs += GAME_MS_PER_HOUR;
  stepWorld(w, 0);
  expect(taskOf(servo)?.action.tipo).toBe('envenenar_rei');

  servo.task = null;
  orderKingTo(w, 'praca');
  stepWorld(w, 60_000);
  w.economy.scheduled.push({ atMin: gameMinutes(w.clock) + 60, kind: 'veneno_contratado', npcId: servo.id });
  w.clock.simMs += GAME_MS_PER_HOUR;
  stepWorld(w, 0);
  expect(taskOf(servo)?.action.tipo).not.toBe('envenenar_rei');
  expect(w.economy.scheduled.find((s) => s.kind === 'veneno_contratado')?.atMin).toBeGreaterThan(gameMinutes(w.clock) + 1000);
});

function prepararGolpe(membros: Npc[], leais: { perto: Npc[]; longe: Npc[] }) {
  const usados = new Set([...membros, ...leais.perto, ...leais.longe].map((n) => n.id));
  for (const s of soldados) if (!usados.has(s.id)) s.alive = false;
  const lider = w.npcs.nobre_ambicioso;
  for (const m of membros) joinConspiracy(w, lider.id, m.id);
  for (const n of leais.perto) {
    n.lealdadeRei = 60;
    n.task = null; // acordado
    n.pos = { x: w.king.pos.x + 1, y: w.king.pos.y };
  }
  for (const n of leais.longe) n.pos = { x: 1, y: 1 };
  for (const m of membros) m.pos = { x: w.king.pos.x - 1, y: w.king.pos.y };
  lider.pos = { x: w.king.pos.x, y: w.king.pos.y + 1 };
  return lider;
}

test('golpe fraco fracassa: líder e membros por perto vão presos e todos sabem', () => {
  const lider = prepararGolpe(soldados.slice(0, 1), { perto: [soldados[1]], longe: [soldados[2]] });
  const c = w.conspiracies[0];
  expect(coupStrength(w, c)).toBe(1.5); // 1 soldado + o líder nobre (0,5)
  expect(coupDefense(w, c)).toBeCloseTo(0.51 + 0.5 + 1);
  expect(tryCoup(w, lider)).toBe('fracassou');
  expect(lider.status).toBe('preso');
  expect(soldados[0].status).toBe('preso');
  const ev = w.events.find((e) => e.kind === 'tentativa_golpe')!;
  expect(ev).toMatchObject({ visibility: 'publico', importance: 10 });
  expect(ev.description).toContain(lider.name);
  expect(ev.description).not.toContain(soldados[0].name);
  expect(w.king.alive).toBe(true);
});

test('golpe forte depõe o rei', () => {
  const lider = prepararGolpe([...soldados.slice(0, 3), w.npcs.capitao_guarda], { perto: [], longe: [] });
  const c = w.conspiracies[0];
  expect(coupStrength(w, c)).toBe(4.5);
  expect(coupDefense(w, c)).toBeLessThanOrEqual(1);
  expect(tryCoup(w, lider)).toBe('deposto');
  expect(w.king.deposedBy).toBe(lider.id);
  expect(w.economy.gameOver?.reason).toBe(`${lider.name} tomou o trono`);
});

test('tentar_golpe só aparece para o líder de uma conspiração com membros', () => {
  const lider = w.npcs.nobre_ambicioso;
  expect(catalog(lider)).not.toContain('- tentar_golpe(');
  joinConspiracy(w, lider.id, soldados[0].id);
  expect(catalog(lider)).toContain('- tentar_golpe(');
  w.npcs.aldric.relations.rei.afinidade = -60;
  joinConspiracy(w, lider.id, 'aldric');
  expect(catalog(w.npcs.aldric)).not.toContain('- tentar_golpe(');
});
