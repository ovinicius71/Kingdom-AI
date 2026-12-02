"""
Gera screenshots para conferir o visual sem abrir o navegador.

Uso:
    pip install playwright && playwright install chromium
    python tools/preview.py                 # seeds padrão
    python tools/preview.py 42 7 1234       # seeds específicas
    python tools/preview.py --size 26 --buildings 7 42

Saída em out/:
    vila_<seed>.png   -> mapa gerado
    tiles.png         -> folha com todos os tiles e amostras de cada construção
Também imprime erros de JavaScript da página, se houver.
"""
import argparse
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "out"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("seeds", nargs="*", type=int, default=[42, 7, 1234, 2026])
    ap.add_argument("--size", type=int, default=18)
    ap.add_argument("--buildings", type=int, default=0)
    args = ap.parse_args()

    OUT.mkdir(exist_ok=True)
    errors: list[str] = []
    with sync_playwright() as p:
        exe = os.environ.get("CHROME_PATH")  # opcional: usar um Chrome já instalado
        browser = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
        page = browser.new_page(viewport={"width": 1100, "height": 1400})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))

        for s in args.seeds:
            q = f"seed={s}&size={args.size}"
            if args.buildings:
                q += f"&buildings={args.buildings}"
            page.goto((ROOT / "index.html").as_uri() + "?" + q)
            page.locator("canvas").screenshot(path=str(OUT / f"vila_{s}.png"))

        page.goto((ROOT / "tiles.html").as_uri())
        page.screenshot(path=str(OUT / "tiles.png"), full_page=True)
        browser.close()

    print("Screenshots em", OUT)
    if errors:
        print("ERROS JS:")
        for e in errors:
            print("  ", e)
        return 1
    print("Sem erros de JS.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
