import type { BuildingMode } from '../art/layout';

export const MODE_KEY = 'reino.modo';

/** Lê o modo salvo sem quebrar se o navegador bloquear o armazenamento. */
export function readMode(storage: Pick<Storage, 'getItem'> | null | undefined): BuildingMode {
  try {
    return storage?.getItem(MODE_KEY) === 'corte' ? 'corte' : 'telhados';
  } catch {
    return 'telhados';
  }
}

export function saveMode(storage: Pick<Storage, 'setItem'> | null | undefined, mode: BuildingMode): void {
  try {
    storage?.setItem(MODE_KEY, mode);
  } catch {
    // armazenamento bloqueado: o modo só não fica salvo
  }
}

/** Só troca o HTML quando ele muda: redesenhar no meio de um clique faz o clique se perder. */
export function setHtmlIfChanged(el: { innerHTML: string; dataset: Record<string, string | undefined> }, html: string): void {
  if (el.dataset.html === html) return;
  el.dataset.html = html;
  el.innerHTML = html;
}
