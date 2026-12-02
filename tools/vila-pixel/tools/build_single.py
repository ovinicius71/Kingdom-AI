"""Gera dist/vila.html: index.html com todos os scripts de src/ embutidos (um arquivo só, para compartilhar)."""
import pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
html = (ROOT / "index.html").read_text(encoding="utf-8")
def inline(m):
    return "<script>\n" + (ROOT / m.group(1)).read_text(encoding="utf-8") + "\n</script>"
out = re.sub(r'<script src="(src/[^"]+)"></script>', inline, html)
(ROOT / "dist").mkdir(exist_ok=True)
(ROOT / "dist" / "vila.html").write_text(out, encoding="utf-8")
print("dist/vila.html gerado")
