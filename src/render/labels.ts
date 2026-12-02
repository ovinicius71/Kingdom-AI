/** Nome curto para o rótulo no mapa: sem "(profissão)", sem números, última palavra (tira títulos como "Barão"). */
export function shortName(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .filter((w) => w && !/^\d+$/.test(w));
  return words.at(-1) ?? name;
}
