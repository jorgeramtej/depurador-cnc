"""Convierte los manuales PDF a Markdown dividido por capítulos.

Uso:
    python -I herramientas/manuales/convertir.py <id>
    python -I herramientas/manuales/convertir.py --comprobar <id>

La configuración de cada manual está en manuales.json. Cada página del rango
se escribe una sola vez, precedida de la marca ``<!-- pág. N -->`` (N es el
número de página del PDF, empezando en 1).

Modos de corte (campo ``corte``):
  - ``marcadores``: capítulos = marcadores del PDF del nivel indicado (``nivel``).
  - ``titulos``: capítulos = líneas de título detectadas con ``patron`` (regex
    sobre el texto de una línea con letra de tamaño >= ``tamano_min``).
  - ``paginas``: lista explícita ``capitulos`` con la página de inicio de cada uno
    (para PDF cuyos marcadores son incorrectos y sin título detectable).

Opción ``guionBlando`` ("borrar" por defecto, o "guion"): qué hacer con U+00AD.
En los Haas de 2025 es el signo menos real (Z-0.62), por eso allí es "guion".
"""
import json
import re
import sys
import time
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
CARPETA_PDF = RAIZ / "docs" / "manuales"
CARPETA_MD = CARPETA_PDF / "md"
CONFIG = Path(__file__).resolve().parent / "manuales.json"
MARCA = re.compile(r"<!-- pág\. (\d+)(?::| -->)")


def cargar_config(id_manual):
    for m in json.loads(CONFIG.read_text(encoding="utf-8")):
        if m["id"] == id_manual:
            return m
    sys.exit(f"Manual desconocido: {id_manual}")


def limpiar_texto(texto, guion_blando="borrar"):
    """Normaliza espacios duros, U+00AD y el punto y coma griego.

    ``guion_blando``: "borrar" (U+00AD es un guion blando de maquetación) o
    "guion" (U+00AD es el signo menos/guion real, como en los Haas de 2025).
    """
    texto = texto.replace("\xad", "-" if guion_blando == "guion" else "")
    texto = texto.replace("\xa0", " ").replace("\u037e", ";").replace("\u200b", "")
    lineas = [re.sub(r"(?<=\S)[ \t]{2,}", " ", ln).rstrip() for ln in texto.split("\n")]
    return "\n".join(lineas)


def normalizar_linea(texto):
    return re.sub(r"\s+", " ", limpiar_texto(texto)).strip()


def nombre_archivo(indice, titulo):
    t = unicodedata.normalize("NFKD", titulo).encode("ascii", "ignore").decode()
    t = re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")
    return f"{indice:02d}-{t[:60].strip('-')}.md"


def inicios_marcadores(doc, cfg):
    ini, fin = cfg["paginas"]
    res = []
    for nivel, titulo, pag in doc.get_toc():
        if nivel == cfg["nivel"] and ini <= pag <= fin:
            m = re.match(r"^(\d+)\.\s*(.*)$", titulo.strip())
            num, tit = (int(m.group(1)), m.group(2)) if m else (None, titulo.strip())
            res.append({"titulo": tit, "pagina": pag, "num": num})
    return res


def inicios_titulos(doc, cfg):
    ini, fin = cfg["paginas"]
    patron = re.compile(cfg["patron"], re.IGNORECASE)
    res = []
    for n in range(ini, fin + 1):
        encontrado = None
        for bloque in doc[n - 1].get_text("dict")["blocks"]:
            for linea in bloque.get("lines", []):
                texto = normalizar_linea(
                    "".join(s["text"] for s in linea["spans"] if s["size"] >= cfg["tamano_min"])
                )
                m = patron.match(texto)
                if m:
                    encontrado = {"titulo": m.group(2).strip(), "pagina": n, "num": int(m.group(1))}
                    break
            if encontrado:
                break
        if encontrado:
            res.append(encontrado)
    return res


def capitulos(doc, cfg):
    """Devuelve [{titulo, num, inicio, fin}] cubriendo todo el rango sin huecos."""
    ini, fin = cfg["paginas"]
    if cfg["corte"] == "marcadores":
        inicios = inicios_marcadores(doc, cfg)
    elif cfg["corte"] == "titulos":
        inicios = inicios_titulos(doc, cfg)
    elif cfg["corte"] == "paginas":
        inicios = list(cfg["capitulos"])
    else:
        sys.exit(f"Tipo de corte desconocido: {cfg['corte']}")
    inicios.sort(key=lambda c: c["pagina"])
    if not inicios or inicios[0]["pagina"] > ini:
        inicios.insert(0, {"titulo": "Preliminares", "pagina": ini, "num": None})
    res = []
    for i, c in enumerate(inicios):
        siguiente = inicios[i + 1]["pagina"] if i + 1 < len(inicios) else fin + 1
        if siguiente <= c["pagina"]:
            continue  # dos inicios en la misma página: nos quedamos con el primero
        res.append({"titulo": c["titulo"], "num": c.get("num"), "inicio": c["pagina"], "fin": siguiente - 1})
    return res


def markdown_pagina(doc, n, guion_blando="borrar"):
    """Markdown de la página n (1-based) o None si no tiene texto."""
    pagina = doc[n - 1]
    if not pagina.get_text("text").strip():
        return None
    import pymupdf4llm

    try:
        md = pymupdf4llm.to_markdown(doc, pages=[n - 1])
    except Exception as e:  # respaldo: texto plano
        print(f"  aviso: pymupdf4llm falló en pág. {n} ({e}); uso texto plano", flush=True)
        md = pagina.get_text("text")
    return limpiar_texto(md, guion_blando).strip()


def convertir(id_manual):
    import pymupdf

    cfg = cargar_config(id_manual)
    doc = pymupdf.open(CARPETA_PDF / cfg["pdf"])
    ini, fin = cfg["paginas"]
    caps = capitulos(doc, cfg)
    destino = CARPETA_MD / id_manual
    destino.mkdir(parents=True, exist_ok=True)
    for viejo in destino.glob("*.md"):
        viejo.unlink()
    sin_texto = []
    t0 = time.time()
    print(f"{id_manual}: {len(caps)} capítulos, páginas {ini}-{fin}", flush=True)
    for i, cap in enumerate(caps):
        partes = []
        cabecera = f"Capítulo {cap['num']}: {cap['titulo']}" if cap["num"] else cap["titulo"]
        partes.append(
            f"<!-- manual: {id_manual} | {cabecera} | págs. {cap['inicio']}-{cap['fin']} -->\n\n# {cabecera}\n"
        )
        for n in range(cap["inicio"], cap["fin"] + 1):
            md = markdown_pagina(doc, n, cfg.get("guionBlando", "borrar"))
            if md is None:
                sin_texto.append(n)
                partes.append(f"<!-- pág. {n}: SIN TEXTO -->\n")
            else:
                partes.append(f"<!-- pág. {n} -->\n\n{md}\n")
            if (n - ini + 1) % 25 == 0:
                print(f"  {n - ini + 1}/{fin - ini + 1} págs. ({time.time() - t0:.0f} s)", flush=True)
        (destino / nombre_archivo(i, cap["titulo"])).write_text("\n".join(partes), encoding="utf-8", newline="\n")
        print(f"  {nombre_archivo(i, cap['titulo'])}: págs. {cap['inicio']}-{cap['fin']}", flush=True)
    print(f"Páginas sin texto ({len(sin_texto)}): {sin_texto}")
    print(f"Tiempo: {time.time() - t0:.0f} s")
    return comprobar(id_manual)


def comprobar(id_manual):
    """Cuenta las marcas de página y las compara con el rango. Devuelve 0 si es correcto."""
    cfg = cargar_config(id_manual)
    ini, fin = cfg["paginas"]
    carpeta = CARPETA_MD / id_manual
    ficheros = sorted(carpeta.glob("*.md"))
    if not ficheros:
        print(f"{id_manual}: ERROR, no hay ficheros en {carpeta}")
        return 1
    cuenta = {}
    for f in ficheros:
        for m in MARCA.finditer(f.read_text(encoding="utf-8")):
            n = int(m.group(1))
            cuenta[n] = cuenta.get(n, 0) + 1
    esperadas = set(range(ini, fin + 1))
    faltan = sorted(esperadas - set(cuenta))
    sobran = sorted(set(cuenta) - esperadas)
    repetidas = sorted(n for n, c in cuenta.items() if c > 1)
    total = sum(cuenta.values())
    if faltan or sobran or repetidas:
        print(f"{id_manual}: ERROR faltan={faltan} fuera_de_rango={sobran} duplicadas={repetidas}")
        return 1
    print(f"{id_manual}: OK, {total} páginas (rango {ini}-{fin}) en {len(ficheros)} ficheros")
    return 0


def main(argv):
    if len(argv) == 3 and argv[1] == "--comprobar":
        return comprobar(argv[2])
    if len(argv) == 2 and not argv[1].startswith("-"):
        return convertir(argv[1])
    print(__doc__)
    return 2


if __name__ == "__main__":
    for flujo in (sys.stdout, sys.stderr):
        flujo.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv))
