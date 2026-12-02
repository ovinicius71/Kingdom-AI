import { gameMinutes } from '../clock';
import type { World } from '../types';

export const MAX_ALERTS = 50;

export function addAlert(world: World, text: string): void {
  const alerts = world.economy.alerts;
  alerts.push({ timeMin: gameMinutes(world.clock), text });
  if (alerts.length > MAX_ALERTS) alerts.splice(0, alerts.length - MAX_ALERTS);
}

/** Alerta só se o mesmo texto não apareceu nas últimas `withinMin` (min de jogo). */
export function addAlertOnce(world: World, text: string, withinMin = 1440): void {
  const now = gameMinutes(world.clock);
  if (world.economy.alerts.some((a) => a.text === text && now - a.timeMin < withinMin)) return;
  addAlert(world, text);
}
