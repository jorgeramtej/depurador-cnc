"""Genera docs/manuales/INDICE.md: índice de códigos G/M, ciclos y sentencias
por control, con fichero Markdown y página PDF donde se define cada código.

Uso:
    python -I herramientas/manuales/indice.py

La parte automática sale de docs/manuales/md/<id>/ (marcas ``<!-- pág. N -->``).
Las correcciones hechas a mano tras revisar cada manual están en
``indice-correcciones.json`` (mismo directorio) y se fusionan en cada
ejecución, así que regenerar el índice no las pierde.

Criterio de «página»: siempre la página del PDF (marca ``<!-- pág. N -->``).
En los Haas el número impreso es la página PDF menos 34: nunca se cita.

Fuentes por control:
  - Fagor 8055T / 8055M: tabla de funciones G del capítulo 5 (8055M: además el
    apéndice A, pp. 437-438, que tiene la tabla limpia con los indicadores M/D/V),
    apartados de las funciones M (títulos ``M00.``...) y apéndice C de
    sentencias de alto nivel (8055T).
  - Haas: listas de códigos G y M de los capítulos 7 y 8 (la tabla de índice de
    00-preliminares.md está rota y no se usa). En las listas la 3.ª columna es el
    grupo y la 4.ª la página IMPRESA (+34 = página PDF); se usa solo como
    comprobación de la página del título de cada código.

Definitoria = título de sección que nombra el código (o, si no lo hay, el
apartado que la propia lista de funciones indica), no una mención en un ejemplo.
"""
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
MD = RAIZ / "docs" / "manuales" / "md"
SALIDA = RAIZ / "docs" / "manuales" / "INDICE.md"
CORRECCIONES = Path(__file__).resolve().parent / "indice-correcciones.json"

MARCA = re.compile(r"<!--\s*pág\.\s*(\d+)")
DESPLAZ_HAAS = 34  # página PDF = página impresa + 34

CONTROLES = [
    # id, título, familia
    ("8055T", "Fagor 8055 torno (8055T)", "fagor"),
    ("8055M", "Fagor 8055 fresadora (8055M)", "fagor"),
    ("HAAS-TORNO", "Haas torno", "haas"),
    ("HAAS-FRESA", "Haas fresadora (2025)", "haas"),
]

EXCLUIR_FICHEROS = re.compile(r"preliminares|indice|historico|apendice|nuevas-prestaciones")

# --------------------------------------------------------------------------
# Lectura de ficheros: líneas con su página PDF
# --------------------------------------------------------------------------


class Linea:
    __slots__ = ("fichero", "n", "texto", "pagina")

    def __init__(self, fichero, n, texto, pagina):
        self.fichero = fichero
        self.n = n
        self.texto = texto
        self.pagina = pagina


_cache = {}


def leer_control(id_):
    """Devuelve {fichero: [Linea]} con la página PDF vigente en cada línea."""
    if id_ in _cache:
        return _cache[id_]
    res = {}
    for f in sorted((MD / id_).glob("*.md")):
        pagina = None
        lineas = []
        for n, t in enumerate(f.read_text(encoding="utf-8").split("\n"), 1):
            m = MARCA.search(t)
            if m:
                pagina = int(m.group(1))
            lineas.append(Linea(f.name, n, t, pagina))
        res[f.name] = lineas
    _cache[id_] = res
    return res


def lineas_en_paginas(id_, fichero, pmin, pmax):
    return [l for l in leer_control(id_)[fichero]
            if l.pagina is not None and pmin <= l.pagina <= pmax]


# --------------------------------------------------------------------------
# Títulos
# --------------------------------------------------------------------------

RE_NUM = re.compile(r"^(\d+(?:\.\d+)*)\.?(?:\s+(.*))?$")


def limpiar_titulo(t):
    t = re.sub(r"^#+\s*", "", t)
    t = re.sub(r"</?(?:u|mark)>", "", t)
    t = t.replace("*", "").replace("~", "")
    t = re.sub(r"(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])", "", t)
    return re.sub(r"\s+", " ", t).strip()


# Algunos títulos del Markdown Haas salen como viñeta («- 7.1.7 G12 ...») y su
# segunda línea como «   - G13 ...».
RE_VINETA_TIT = re.compile(r"^- (\d+\.\d+\.\d+(?:\.\d+)*\s+\S.*)$")
# ... y otros como línea de texto plano («8.1.34 M83 Pistola ...»)
RE_PLANO_TIT = re.compile(r"^(\d+\.\d+\.\d+(?:\.\d+)*\s+\S.*[GM]\d{2,3}.*)$")
RE_VINETA_CONT = re.compile(r"^\s+-\s+(\S.*)$")


class Titulo:
    def __init__(self, fichero, n, pagina, texto, vineta=False):
        self.fichero = fichero
        self.n = n
        self.pagina = pagina
        self.vineta = vineta
        self.texto = texto
        m = RE_NUM.match(texto)
        self.num = m.group(1) if m else None
        self.sin_num = (m.group(2) or "") if m else texto

    def anadir(self, txt):
        self.texto += " " + txt
        self.sin_num += " " + txt


def titulos(id_, fichero_re=None):
    """Títulos de los ficheros de cuerpo, en orden.

    Son líneas que empiezan por ``#`` o viñetas numeradas (``- 7.1.7 ...``).
    Un título partido en dos líneas consecutivas se une en uno solo.
    """
    res = []
    for fich, lineas in leer_control(id_).items():
        if EXCLUIR_FICHEROS.search(fich):
            continue
        if fichero_re and not re.search(fichero_re, fich):
            continue
        ultimo = None  # último título si no hay texto entre él y la línea actual
        for l in lineas:
            if l.texto.startswith("#"):
                txt = limpiar_titulo(l.texto)
                if not txt:
                    continue
                if (ultimo is not None and ultimo.num and not ultimo.vineta
                        and not RE_NUM.match(txt)
                        and not re.match(r"^[GM]\d+\s+[A-Z]\d", txt)):
                    ultimo.anadir(txt)
                else:
                    ultimo = Titulo(fich, l.n, l.pagina, txt)
                    res.append(ultimo)
                continue
            mv = RE_VINETA_TIT.match(l.texto) or RE_PLANO_TIT.match(l.texto)
            if mv:
                ultimo = Titulo(fich, l.n, l.pagina, limpiar_titulo(mv.group(1)), vineta=True)
                res.append(ultimo)
                continue
            mc = RE_VINETA_CONT.match(l.texto)
            if mc and ultimo is not None and ultimo.vineta:
                ultimo.anadir(limpiar_titulo(mc.group(1)))
                ultimo.vineta = False  # solo una línea de continuación
                continue
            if l.texto.strip():
                ultimo = None
    return res


def regex_codigo(cod):
    """Regex que reconoce el código (G0 = G00 = G000) como palabra completa."""
    letra, num = cod[0], cod[1:]
    m = re.match(r"(\d+)", num)
    n = str(int(m.group(1)))
    return re.compile(r"(?<![A-Za-z0-9])" + letra + r"0*" + n + r"(?!\d)")


def codigos_de_titulo(texto, letra):
    """Códigos G (o M) citados en un título, expandiendo rangos G54-G59."""
    out = set()
    for m in re.finditer(letra + r"(\d+)\s*-\s*" + letra + r"?(\d+)", texto):
        a, b = int(m.group(1)), int(m.group(2))
        if 0 < b - a <= 20:
            for k in range(a, b + 1):
                out.add(fmt_codigo(letra, k))
    for m in re.finditer(r"(?<![A-Za-z0-9])" + letra + r"(\d+)(?!\d)", texto):
        out.add(fmt_codigo(letra, int(m.group(1))))
    return out


def fmt_codigo(letra, n):
    return f"{letra}{n:02d}"


def clave_orden(cod):
    m = re.match(r"([A-Z])(\d+)(.*)", cod)
    return (m.group(1), int(m.group(2)), m.group(3)) if m else (cod, 0, "")


# --------------------------------------------------------------------------
# Filas de tabla
# --------------------------------------------------------------------------


def celdas(linea):
    t = linea.strip()
    if not t.startswith("|"):
        return None
    t = t[1:]
    if t.endswith("|"):
        t = t[:-1]
    return [c.strip() for c in t.split("|")]


def partes_br(c):
    return [p.strip() for p in re.split(r"<br\s*/?>", c) if p.strip()]


def quitar_formato(c):
    return re.sub(r"\*\*|__|<br\s*/?>", " ", c).strip()


def limpiar_desc(t):
    t = re.sub(r"<br\s*/?>", " ", t)
    t = re.sub(r"\.{3,}.*$", "", t)  # puntos guía y apartado final
    t = re.sub(r"\s+", " ", t).strip(" .")
    return t


RE_COD_G = re.compile(r"^G\d{1,3}(?:\s?[A-Z])?(?:-G\d{1,3})?$")


def flags_de(cm, cd, cv):
    f = []
    if "*" in cm:
        f.append("M")
    if "*" in cd:
        f.append("D")
    elif "?" in cd:
        f.append("D?")
    if "*" in cv:
        f.append("V")
    return f


def tokens_apartado(t):
    return re.findall(r"\d+(?:\.\d+)*", t)


class Fila:
    """Entrada del índice."""

    def __init__(self, codigo, desc, fichero=None, pagina=None):
        self.codigo = codigo
        self.desc = desc
        self.fichero = fichero
        self.pagina = pagina
        self.pag_lista = None
        self.fich_lista = None
        self.notas = []
        self.ciclo = False
        self.manual = False   # corregida/añadida a mano
        self.extra = {}       # datos auxiliares (apartado, grupo, flags...)


def parse_tabla_fagor(id_, fichero, pmin, pmax):
    """Filas de la tabla de funciones G del manual Fagor en las páginas dadas.

    Devuelve {codigo: Fila} con extra: apartados, flags (o None si no fiables).
    """
    filas = {}
    for l in lineas_en_paginas(id_, fichero, pmin, pmax):
        c = celdas(l.texto)
        if not c or len(c) < 4:
            continue
        codigos = partes_br(c[0])
        if not codigos or not all(RE_COD_G.match(x) for x in codigos):
            continue
        # celda de descripción: primera después de la columna 0 con >= 4 letras
        idesc = None
        for i in range(1, len(c)):
            if len(re.findall(r"[A-Za-zÁÉÍÓÚáéíóúñ]", re.sub(r"<br\s*/?>", "", c[i]))) >= 4:
                idesc = i
                break
        if idesc is None:
            continue
        celdas_flags = c[1:idesc]
        desc_raw = c[idesc]
        resto = c[idesc + 1] if idesc + 1 < len(c) else ""
        # apartado: tras los puntos guía de la descripción o en la celda siguiente
        m = re.search(r"\.{3,}\s*(.*)$", desc_raw)
        trozo_apt = (m.group(1) if m else "") + " " + (resto if not m or not tokens_apartado(m.group(1)) else "")
        # descripción por código
        dparts = [limpiar_desc(p) for p in partes_br(desc_raw)]
        dparts = [p for p in dparts if p]
        if len(codigos) > 1 and len(dparts) == len(codigos):
            descs = dparts
        else:
            descs = [limpiar_desc(desc_raw)] * len(codigos)
        # apartados por código
        aparts_por_cod = [[]] * len(codigos)
        if len(codigos) > 1:
            ap_partes = [tokens_apartado(p) for p in partes_br(resto if not m else trozo_apt)]
            ap_partes = [p for p in ap_partes if p]
            if len(ap_partes) == len(codigos):
                aparts_por_cod = ap_partes
            else:
                aparts_por_cod = [tokens_apartado(trozo_apt)] * len(codigos)
        else:
            aparts_por_cod = [tokens_apartado(trozo_apt)]
        # flags
        flags = [None] * len(codigos)
        if len(celdas_flags) == 3:
            tr = [partes_br(x) or [""] for x in celdas_flags]
            if len(codigos) == 1:
                flags = [flags_de(*[" ".join(x) for x in tr])]
            elif all(len(x) == len(codigos) for x in tr):
                flags = [flags_de(tr[0][k], tr[1][k], tr[2][k]) for k in range(len(codigos))]
        for k, cod in enumerate(codigos):
            f = Fila(cod, descs[k])
            f.pag_lista = l.pagina
            f.fich_lista = fichero
            f.extra["apartados"] = aparts_por_cod[k]
            f.extra["flags"] = flags[k]
            filas[cod] = f
    return filas


# --------------------------------------------------------------------------
# Búsqueda de la sección definitoria en Fagor
# --------------------------------------------------------------------------


def seccion_texto(id_, tit, todos):
    """Texto de la sección que empieza en el título ``tit``."""
    lineas = leer_control(id_)[tit.fichero]
    i0 = tit.n - 1
    fin = len(lineas)
    prof = tit.num.count(".") if tit.num else 0
    sigs = [t for t in todos if t.fichero == tit.fichero and t.n > tit.n and t.num]
    for t in sigs:
        if t.num.count(".") <= prof:
            fin = t.n - 1
            break
    return "\n".join(x.texto for x in lineas[i0:fin])


def prefijo_comun(a, b):
    n = 0
    for x, y in zip(a.split("."), b.split(".")):
        if x != y:
            break
        n += 1
    return n


def buscar_definicion_fagor(id_, fila, todos):
    """Rellena fichero/página de la fila con el título definitorio.

    Orden: (1) títulos numerados que nombran el código; entre ellos se elige el
    más cercano al apartado que indica la tabla (mayor prefijo común y, a igual
    prefijo, el más profundo); (2) el apartado de la tabla, verificando que su
    sección contiene el código; (3) la página de la lista.
    """
    base = re.match(r"G\d+", fila.codigo).group(0)
    rx = regex_codigo(base)
    aps = fila.extra.get("apartados") or []
    cand = [t for t in todos if t.num and rx.search(t.sin_num)]
    if cand:
        def puntos(t):
            pc = max((prefijo_comun(t.num, a) for a in aps), default=0)
            return (pc, t.num.count("."))
        mejor = max(cand, key=lambda t: (puntos(t), -cand.index(t)))
        fila.fichero, fila.pagina = mejor.fichero, mejor.pagina
        fila.extra["via"] = f"título {mejor.num}"
        if aps and not any(mejor.num == a or a.startswith(mejor.num + ".") or mejor.num.startswith(a + ".") for a in aps):
            fila.notas.append(f"la tabla del manual da el apartado {aps[0]}; el título con el código es el {mejor.num}")
        return
    for ap in aps:
        for t in todos:
            if t.num == ap:
                if rx.search(seccion_texto(id_, t, todos)):
                    fila.fichero, fila.pagina = t.fichero, t.pagina
                    fila.extra["via"] = f"apartado {ap}"
                    fila.notas.append(f"sin código en el título: apartado {ap} de la tabla")
                    return
                break
    fila.fichero, fila.pagina = fila.fich_lista, fila.pag_lista
    fila.notas.append("definición no localizada en el cuerpo: se cita la tabla de funciones")


def fagor_g(id_):
    if id_ == "8055T":
        fich = "08-programacion-segun-codigo-iso.md"
        filas = parse_tabla_fagor(id_, fich, 274, 275)
        apend = None
    else:
        fich = "06-programacion-segun-codigo-iso.md"
        filas = parse_tabla_fagor(id_, fich, 62, 64)
        apend = parse_tabla_fagor(id_, "18-apendices.md", 437, 438)
        # flags fiables del apéndice (la tabla de la pág. 63 tiene D/V fusionadas)
        for cod, f in filas.items():
            if cod in apend:
                if f.extra["flags"] is not None and f.extra["flags"] != apend[cod].extra["flags"]:
                    f.notas.append("indicadores de la pág. 62-64 distintos a los del apéndice A; se usan los del apéndice")
                f.extra["flags"] = apend[cod].extra["flags"]
            elif f.pag_lista == 63:
                f.extra["flags"] = None
        for cod in apend:
            if cod not in filas:
                filas[cod] = apend[cod]
                filas[cod].notas.append("solo en el apéndice A (no en pp. 62-64)")
    todos = titulos(id_)
    for f in filas.values():
        buscar_definicion_fagor(id_, f, todos)
        txt = f.desc.lower()
        f.ciclo = txt.startswith("ciclo fijo")
        fl = f.extra["flags"]
        if fl:
            f.notas.insert(0, "Indicadores: " + " ".join(fl))
    return filas


def fagor_m(id_):
    """Funciones M: títulos de las secciones ``M00.``, ``M41, M42...``."""
    filas = {}
    for t in titulos(id_):
        if not t.num or not re.match(r"^M\d", t.sin_num):
            continue
        cods = []
        for m in re.finditer(r"(?<![A-Za-z0-9])M(\d+)", t.sin_num.split(".")[0] if "." in t.sin_num else t.sin_num):
            cods.append(fmt_codigo("M", int(m.group(1))))
        desc = re.sub(r"^(?:M\d+[,\s]*)+\.?\s*", "", t.sin_num).strip(" .")
        desc = desc[:1].upper() + desc[1:].lower() if desc else desc
        for cod in cods:
            if cod in filas:
                continue
            f = Fila(cod, desc, t.fichero, t.pagina)
            f.pag_lista = t.pagina
            f.fich_lista = t.fichero
            f.extra["via"] = f"título {t.num}"
            if len(cods) > 1:
                f.notas.append("sección compartida con " + ", ".join(c for c in cods if c != cod))
            filas[cod] = f
    return filas


# --------------------------------------------------------------------------
# Haas
# --------------------------------------------------------------------------

RE_CELDA_COD = {
    "G": re.compile(r"^(G\d{1,3})(?:\s*/\s*(G\d{1,3}))?\s*/?$"),
}


def expandir_rangos(texto, letra):
    """Códigos de un texto de fila: M21-M25 -> M21..M25, M08 / M09, etc."""
    out = []
    usados = set()
    for m in re.finditer(r"(?<![A-Za-z0-9])" + letra + r"(\d+)\s*-\s*" + letra + r"?(\d+)(?!\d)", texto):
        a, b = int(m.group(1)), int(m.group(2))
        if 0 < b - a <= 20:
            usados.add((m.start(), m.end()))
            out += [fmt_codigo(letra, k) for k in range(a, b + 1)]
    for m in re.finditer(r"(?<![A-Za-z0-9])" + letra + r"(\d{2,3})(?!\d)", texto):
        if not any(a <= m.start() < b for a, b in usados):
            out.append(fmt_codigo(letra, int(m.group(1))))
    seen = []
    for c in out:
        if c not in seen:
            seen.append(c)
    return seen


def haas_lista(id_, fichero, letra, ini_re, fin_re):
    """Filas de la lista de códigos G/M (entre el título de la lista y el 1.º código)."""
    lineas = leer_control(id_)[fichero]
    en = False
    filas = {}
    for l in lineas:
        if not en:
            if re.match(ini_re, l.texto):
                en = True
            continue
        if re.match(fin_re, l.texto):
            break
        c = celdas(l.texto)
        if not c or len(c) < 3:
            continue
        if set("".join(c)) <= set("-: "):
            continue
        if re.search(r"Descripci|Configuraci", c[1] if len(c) > 1 else ""):
            continue
        fila_txt = " ".join(c)
        pag_impresa = None
        if c[-1].strip().isdigit():
            pag_impresa = int(c[-1])
        grupo = c[-2].strip() if letra == "G" and len(c) >= 4 else None
        codigos = []
        limpio = c[0] == "" or re.match(r"^(" + letra + r"\d{1,3})(\s*[-/]\s*" + letra + r"?\d{1,3})?\s*/?(\s+[A-Za-z]+)?\s*$", c[0])
        codigos = expandir_rangos(c[0] if limpio else fila_txt, letra)
        if letra == "M" and not limpio:
            # la fila mezcla código y descripción en celdas partidas: el código
            # puede estar en cualquier celda
            codigos = expandir_rangos(fila_txt, letra)
        if letra == "G":
            codigos = expandir_rangos(c[0], "G") if re.match(r"^G\d", c[0]) else []
        if not codigos:
            continue
        if letra == "M":
            desc = " ".join(c[1:-1]) if limpio else " ".join(c[:-1])
            desc = re.sub(r"(?<![A-Za-z0-9])M\d{2,3}(?:\s*[-/]\s*M?\d{2,3})*", "", desc)
            desc = re.sub(r"\s+", " ", desc).strip(" /-")
        else:
            desc = c[1]
        for cod in codigos:
            f = Fila(cod, desc)
            f.pag_lista = l.pagina
            f.fich_lista = fichero
            f.extra["impresa"] = pag_impresa
            f.extra["grupo"] = grupo if grupo and grupo != "-" else None
            f.extra["limpia"] = bool(limpio)
            if cod not in filas:
                filas[cod] = f
    return filas


def haas_definiciones(id_, fichero, letra):
    """{codigo: Titulo} del primer título numerado que nombra cada código."""
    res = {}
    for t in titulos(id_, re.escape(fichero)):
        if not t.num:
            continue
        for cod in codigos_de_titulo(t.sin_num, letra):
            res.setdefault(cod, t)
    return res


def haas_codigos(id_, letra):
    if letra == "G":
        fich, ini, fin = "07-codigos-g.md", r"^## 7\.1 Lista de c", r"^# 7\.1\.1 "
    else:
        fich, ini, fin = "08-codigos-m.md", r"^## 8\.1 Lista de c", r"^# 8\.1\.1 "
    filas = haas_lista(id_, fich, letra, ini, fin)
    defs = haas_definiciones(id_, fich, letra)
    for cod, f in filas.items():
        imp = f.extra.get("impresa")
        pag_lista_pdf = imp + DESPLAZ_HAAS if imp else None
        t = defs.get(cod)
        if t:
            f.fichero, f.pagina = t.fichero, t.pagina
            if pag_lista_pdf and pag_lista_pdf != t.pagina:
                f.notas.append(f"la lista del manual apunta a la pág. PDF {pag_lista_pdf} (impresa {imp} + 34); se usa la del título {t.num}")
        else:
            f.fichero = fich
            f.pagina = pag_lista_pdf if pag_lista_pdf else f.pag_lista
            f.notas.append("sin título propio: página de la lista (impresa + 34), no verificada" if pag_lista_pdf
                           else "sin título propio ni página en la lista")
        if letra == "G" and f.extra.get("grupo"):
            f.notas.insert(0, "Grupo " + f.extra["grupo"])
        txt = f.desc.lower()
        f.ciclo = bool(re.search(r"ciclo|enlatad", txt)) or (letra == "G" and f.extra.get("grupo") == "09")
        if letra == "M" and not f.extra.get("limpia"):
            f.notas.append("fila de la lista con el código partido entre celdas; descripción reconstruida")
    return filas, defs


def haas_2023(letra):
    """{codigo: página PDF de la lista} en HAAS-FRESA-2023."""
    id_ = "HAAS-FRESA-2023"
    res = {}
    if letra == "G":
        fich, pmin, pmax = "16-codigos-g.md", 163, 167
    else:
        fich, pmin, pmax = "17-codigos-m.md", 177, 179
    for l in lineas_en_paginas(id_, fich, pmin, pmax):
        c = celdas(l.texto)
        if not c:
            continue
        idx = [0, 3] if letra == "G" and len(c) >= 6 else [0]
        for i in idx:
            if i < len(c) and len(c[i]) < 40:
                for cod in expandir_rangos(quitar_formato(c[i]) if letra == "M" else c[i], letra):
                    res.setdefault(cod, l.pagina)
    return res


# --------------------------------------------------------------------------
# Sentencias
# --------------------------------------------------------------------------

# 8055T: apéndice C (pp. 501-502) = lista completa de sentencias de alto nivel
SENTENCIAS_8055T = [
    ("= (asignación)", "Sentencia de asignación: da valor a un parámetro o variable", r"ASIGNACI.N"),
    ("Operadores y funciones", "Operadores aritméticos, relacionales y lógicos y funciones (SIN, COS, SQRT...) para expresiones", r"^OPERADORES$"),
    ("Pn (parámetros)", "Parámetros o variables de propósito general", r"PAR.METROS O VARIABLES DE PROP.SITO GENERAL"),
    ("ERROR", "Detiene el programa y visualiza un error", r"ERROR"),
    ("MSG", "Visualiza un mensaje", r"MSG"),
    ("ESBLK", "Ejecuta varios bloques como si fueran uno (hasta DSBLK)", r"ESBLK"),
    ("DSBLK", "Fin del tratamiento de bloques como uno solo", r"DSBLK"),
    ("ESTOP", "Habilita la tecla Stop y la señal de stop externa", r"ESTOP"),
    ("DSTOP", "Inhabilita la tecla Stop y la señal de stop externa", r"DSTOP"),
    ("EFHOLD", "Habilita la señal Feed-hold", r"EFHOLD"),
    ("DFHOLD", "Inhabilita la señal Feed-hold", r"DFHOLD"),
    ("GOTO", "Salto incondicional a una etiqueta N", r"GOTO"),
    ("RPT", "Repetición de un tramo de programa entre dos etiquetas N", r"RPT"),
    ("IF", "Condicional IF ... ELSE", r"IF"),
    ("SUB", "Definición de subrutina", r"SUB"),
    ("RET", "Fin de subrutina", r"RET"),
    ("CALL", "Llamada a subrutina", r"CALL"),
    ("PCALL", "Llamada a subrutina con parámetros locales", r"PCALL"),
    ("MCALL", "Subrutina modal con parámetros locales", r"MCALL"),
    ("MDOFF", "Anulación de subrutina modal", r"MDOFF"),
    ("PROBE", "Ciclo fijo de palpador (con parámetros)", r"PROBE"),
    ("REPOS", "Reposicionamiento en subrutinas de interrupción", r"REPOS"),
    ("EXEC", "Comienza la ejecución de un programa", r"EXEC"),
    ("OPEN", "Comienza la edición de un programa nuevo", r"OPEN"),
    ("WRITE", "Añade un bloque al programa en edición", r"WRITE"),
    ("PAGE", "Visualiza una página de usuario o de sistema", r"PAGE"),
    ("SYMBOL", "Visualiza un símbolo en pantalla", r"SYMBOL"),
    ("IB", "Entrada de datos del usuario (INPUT)", r"IB"),
    ("ODW", "Define una ventana de datos", r"ODW"),
    ("DW", "Visualiza datos en ventanas", r"DW"),
    ("SK", "Define un menú de softkeys", r"SK"),
    ("WKEY", "Espera a que se pulse una tecla", r"WKEY"),
    ("WBUF", "Escribe en el buffer de entrada de datos", r"WBUF"),
    ("SYSTEM", "Finaliza el programa de personalización", r"SYSTEM"),
]

# Haas: (nombre, descripción, regex del título numerado del cap. 6)
SENTENCIAS_HAAS = [
    ("#n (variables macro)", "Variables macro (#1-#33 locales, #100... globales, #1000... de sistema)", r"^Variables macro$"),
    ("#n locales", "Variables locales", r"^Variables locales$"),
    ("#n globales", "Variables globales", r"^Variables globales$"),
    ("#n del sistema", "Variables del sistema", r"^Variables del sistema$"),
    ("Funciones y operadores", "Funciones (SIN, COS, ...) y operadores en expresiones macro", r"^Funciones$"),
    ("GOTO nnn", "Rama incondicional (GOTOnnn y M99 Pnnnn)", r"^Rama incondicional"),
    ("GOTO #n / [expr]", "Rama calculada", r"^Rama calculada"),
    ("IF", "Rama condicional (IF ... THEN / GOTO)", r"^Rama condicional"),
    ("WHILE DO END", "Bucle WHILE ... DO ... END", r"^Iteraci.n/Bucle"),
    ("DPRNT[ ]", "Salida formateada de texto/valores a puerto o archivo", r"DPRNT\[ \]$"),
]


SENTENCIAS_8055M_EXTRA = [
    ("DGWZ", "Define una zona de gráficos de simulación (solo 8055M)", r"DGWZ"),
    ("MEXEC", "Ejecución de programa con subrutina modal (solo 8055M)", r"MEXEC"),
    ("INIPAR", "Inicializa parámetros de cinemática (solo 8055M)", r"INIPAR"),
]


def fagor_sentencias(id_, filas_corr):
    lista = SENTENCIAS_8055T + (SENTENCIAS_8055M_EXTRA if id_ == "8055M" else [])
    todos = titulos(id_)
    lineas_cap12 = leer_control(id_)["15-sentencias-de-control-de-los-programas.md"]
    res = {}
    for nombre, desc, kw in lista:
        f = Fila(nombre, desc)
        rx = re.compile(r"(?<![A-Za-z0-9])" + kw + r"(?![A-Za-z0-9])")
        hit = None
        if nombre == "= (asignación)":
            hit = next((t for t in todos if t.num and re.search(r"SENTENCIAS DE ASIGNACI.N", t.sin_num, re.I)), None)
        elif nombre.startswith(("Pn", "Operadores")):
            hit = next((t for t in todos if t.num and re.search(kw, t.sin_num, re.I)), None)
        else:
            # primer título de sentencia «( ... )» del capítulo 12 con la palabra
            for t in todos:
                if t.fichero.startswith("15-") and t.texto.lstrip().startswith("(") and rx.search(t.texto):
                    hit = t
                    break
            if not hit:
                # título de capítulo 12 que la nombra sin paréntesis
                for t in todos:
                    if t.fichero.startswith("15-") and rx.search(t.texto):
                        hit = t
                        break
        if hit:
            f.fichero, f.pagina = hit.fichero, hit.pagina
            f.extra["via"] = f"título {hit.num or hit.texto[:30]}"
            if not (re.search(r"\([^()]*(?<![A-Za-z0-9])" + kw + r"(?![A-Za-z0-9])", hit.texto) or nombre.startswith(("=", "Pn", "Operadores"))):
                f.notas.append("sin título propio: aparece en el título «" + hit.texto[:60] + "»")
        else:
            # sin título: primera aparición como sentencia «( KW» en el cap. 12
            for l in lineas_cap12:
                if re.search(r"\(\s*" + kw + r"(?![A-Za-z0-9])", l.texto):
                    f.fichero, f.pagina = l.fichero, l.pagina
                    f.notas.append("sin título propio: primera aparición como sentencia en el capítulo 12")
                    break
        if f.fichero is None:
            f.notas.append("no localizada")
        res[nombre] = f
    return res


def haas_sentencias(id_):
    todos = titulos(id_, r"06-programacion-de-opciones")
    res = {}
    for nombre, desc, rx in SENTENCIAS_HAAS:
        f = Fila(nombre, desc)
        for t in todos:
            if re.search(rx, t.sin_num if t.num else t.texto):
                f.fichero, f.pagina = t.fichero, t.pagina
                f.extra["via"] = f"título {t.num or ''}".strip()
                break
        if f.fichero is None:
            f.notas.append("no localizada")
        res[nombre] = f
    return res


# --------------------------------------------------------------------------
# Correcciones manuales
# --------------------------------------------------------------------------


def cargar_correcciones():
    if CORRECCIONES.exists():
        return json.loads(CORRECCIONES.read_text(encoding="utf-8"))
    return {}


def resolver_titulo(id_, patron_fichero=None):
    """Función num -> Titulo (para el campo ``titulo`` de las correcciones)."""
    ts = titulos(id_, patron_fichero)

    def f(num):
        for t in ts:
            if t.num == num:
                return t
        sys.exit(f"Corrección con título inexistente: {id_} {num}")
    return f


def _fijar_ubicacion(fila, c, resolver):
    if "titulo" in c and resolver:
        t = resolver(c["titulo"])
        fila.fichero, fila.pagina = t.fichero, t.pagina
    for campo, attr in (("descripcion", "desc"), ("fichero", "fichero"), ("pagina", "pagina")):
        if campo in c:
            setattr(fila, attr, c[campo])
    if fila.fichero and fila.pagina:
        fila.notas = [n for n in fila.notas if n != "no localizada"]


def aplicar_correcciones(filas, corr, extras, resolver=None):
    """Fusiona las correcciones sobre ``filas`` (dict código->Fila).

    ``corr``: {código: {descripcion, fichero, pagina, nota, ciclo}}; si el
    código no existe en la parte automática se añade como fila nueva.
    ``extras``: lista de filas adicionales (código repetido, p. ej. G50 del torno).
    Devuelve (lista ordenada de filas, (nº corregidas, nº solo anotadas), nº añadidas, avisos).
    """
    corregidas = añadidas = anotadas = 0
    avisos = []
    for cod, c in corr.items():
        if cod.startswith("_"):
            continue
        f = filas.get(cod)
        nueva = f is None
        if nueva:
            f = Fila(cod, c.get("descripcion", ""))
            filas[cod] = f
            añadidas += 1
        elif set(c) <= {"nota"}:
            anotadas += 1   # solo se añade un aviso, los datos automáticos eran correctos
        else:
            corregidas += 1
        _fijar_ubicacion(f, c, resolver)
        if "ciclo" in c:
            f.ciclo = bool(c["ciclo"])
        if "nota" in c:
            f.notas.append(c["nota"])
        f.manual = True
        f.extra["nueva"] = nueva
    filas_lista = list(filas.values())
    for e in extras:
        fe = Fila(e["codigo"], e.get("descripcion", ""))
        _fijar_ubicacion(fe, e, resolver)
        if e.get("nota"):
            fe.notas.append(e["nota"])
        fe.ciclo = bool(e.get("ciclo"))
        fe.manual = True
        fe.extra["nueva"] = True
        filas_lista.append(fe)
        añadidas += 1
    filas_lista.sort(key=lambda f: clave_orden(f.codigo))
    return filas_lista, (corregidas, anotadas), añadidas, avisos


# --------------------------------------------------------------------------
# Salida
# --------------------------------------------------------------------------


def esc(t):
    return (t or "").replace("|", "\\|")


def tabla(filas, columna_lista=True, con_ciclo=True, col_codigo="Código"):
    cab = f"| {col_codigo} | Descripción | Fichero | Pág. PDF |" + (" Pág. lista |" if columna_lista else "") + " Notas |"
    sep = "|---|---|---|---|" + ("---|" if columna_lista else "") + "---|"
    out = [cab, sep]
    for f in filas:
        desc = f.desc or ""
        if con_ciclo and f.ciclo and not desc.lower().startswith("ciclo fijo"):
            desc = "Ciclo fijo: " + desc
        notas = list(f.notas)
        if f.manual:
            notas = ["**[revisado a mano]**"] + notas
        fich = f"`{f.fichero}`" if f.fichero else "—"
        pag = str(f.pagina) if f.pagina else "—"
        fila = f"| {esc(f.codigo)} | {esc(desc)} | {fich} | {pag} |"
        if columna_lista:
            fila += f" {f.pag_lista if f.pag_lista else '—'} |"
        fila += f" {esc('; '.join(notas))} |"
        out.append(fila)
    return "\n".join(out)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    corr_all = cargar_correcciones()
    resultados = {}  # id -> dict(G, M, S, stats)

    # HAAS 2023 (secundario)
    g23 = haas_2023("G")
    m23 = haas_2023("M")

    for id_, titulo, fam in CONTROLES:
        corr = corr_all.get(id_, {})
        if fam == "fagor":
            g = fagor_g(id_)
            m = fagor_m(id_)
            s = fagor_sentencias(id_, None)
        else:
            g, defs_g = haas_codigos(id_, "G")
            m, defs_m = haas_codigos(id_, "M")
            s = haas_sentencias(id_)
            if id_ == "HAAS-FRESA":
                for cod, f in g.items():
                    if cod in g23:
                        f.notas.append(f"también en 2023: pág. {g23[cod]} (lista)")
                for cod, f in m.items():
                    if cod in m23:
                        f.notas.append(f"también en 2023: pág. {m23[cod]} (lista)")
        auto = {"G": len(g), "M": len(m), "S": len(s)}
        # fila G65 en sentencias Haas: apunta a la entrada de G65
        if fam == "haas" and "G65" in g:
            f65 = Fila("G65", "Llamada a subprograma macro (con argumentos)", g["G65"].fichero, g["G65"].pagina)
            f65.notas.append("ver también la fila G65 de las funciones G")
            s["G65"] = f65
        stats = {}
        if fam == "haas":
            rg, rm, rs = (resolver_titulo(id_, "07-codigos-g"), resolver_titulo(id_, "08-codigos-m"),
                          resolver_titulo(id_, "06-programacion-de-opciones"))
        else:
            rg = rm = rs = resolver_titulo(id_)
        lg, c1, a1, _ = aplicar_correcciones(g, corr.get("G", {}), corr.get("G_extra", []), rg)
        lm, c2, a2, _ = aplicar_correcciones(m, corr.get("M", {}), corr.get("M_extra", []), rm)
        ls, c3, a3, _ = aplicar_correcciones(s, corr.get("S", {}), corr.get("S_extra", []), rs)
        if fam == "fagor" or True:
            ls = sorted(ls, key=lambda f: list(s).index(f.codigo) if f.codigo in s else 999)
        stats = dict(auto=auto, corr=(c1[0], c2[0], c3[0]), nota=(c1[1], c2[1], c3[1]), add=(a1, a2, a3),
                     final=(len(lg), len(lm), len(ls)))
        resultados[id_] = dict(titulo=titulo, G=lg, M=lm, S=ls, stats=stats, fam=fam)

    # ---- 2023: códigos solo presentes en 2023 -----------------------------
    solo23 = {}
    fres = resultados["HAAS-FRESA"]
    cg = {f.codigo for f in fres["G"]}
    cm = {f.codigo for f in fres["M"]}
    solo23["G"] = sorted(set(g23) - cg, key=clave_orden)
    solo23["M"] = sorted(set(m23) - cm, key=clave_orden)
    solo_2025 = {"G": sorted(cg - set(g23), key=clave_orden), "M": sorted(cm - set(m23), key=clave_orden)}

    # ---- Markdown ----------------------------------------------------------
    o = []
    o.append("# Índice de códigos G/M, ciclos y sentencias por control\n")
    o.append("> Generado por `herramientas/manuales/indice.py` (`python -I herramientas/manuales/indice.py`). "
             "No editar a mano: las correcciones están en `herramientas/manuales/indice-correcciones.json` "
             "y se fusionan en cada ejecución.\n")
    o.append("Sirve para saltar, desde un código (G00, M06, G83...), al fichero Markdown de `docs/manuales/md/<id>/` "
             "y a la **página del PDF** donde el manual lo define. Antes de fiarse de un fichero, leer "
             "`docs/manuales/CALIDAD.md` (dice qué tablas del Markdown son fiables y cuáles hay que leer en el PDF).\n")
    o.append("## Cómo leerlo\n")
    o.append("- **Pág. PDF** es siempre el N de la marca `<!-- pág. N -->` del fichero (página 1 = primera del PDF). "
             "Nunca se citan números impresos. En los Haas el número impreso es la página PDF menos 34; las listas "
             "de códigos de Haas dan el número impreso y aquí ya está convertido.")
    o.append("- **Fichero** es el de `docs/manuales/md/<id>/`; la página es la del título de la sección que define el código "
             "(*definitoria*), no una mención suelta en un ejemplo. Si el código no tiene título propio, se cita la página "
             "del apartado que indica la propia tabla del manual, o la de la lista de funciones (y se avisa en Notas).")
    o.append("- **Pág. lista** es la página PDF de la tabla/lista de funciones del manual donde sale el código (comprobación cruzada).")
    o.append("- **Descripción** conserva el texto del manual (en Haas es una traducción automática: «ciclo enlatado» = ciclo fijo, "
             "«grifo» = macho de roscar, «picoteo» = taladrado intermitente...). Los **ciclos fijos** reales se reconocen "
             "porque su descripción empieza por «Ciclo fijo»: en Fagor es el propio texto del manual («Ciclo fijo de ...»); en Haas se antepone "
             "«Ciclo fijo: » al texto del manual. Las anulaciones y retornos (G80, G98, G99) no son ciclos y no llevan la marca.")
    o.append("- **Notas**: indicadores del Fagor (columnas M/D/V de su tabla: M modal, D por defecto, D? por defecto según parámetro máquina, V visible), "
             "grupo del código Haas, avisos de la búsqueda automática y las correcciones manuales "
             "(marcadas con **[revisado a mano]**: filas corregidas o añadidas tras cruzarlas con la lista de funciones del manual).")
    o.append("- Orden de los controles: 8055T, 8055M, HAAS-TORNO, HAAS-FRESA. **HAAS-FRESA-2023** es secundario: no tiene "
             "sección por código propia en este índice; en las filas de HAAS-FRESA se añade en Notas "
             "«también en 2023: pág. N» con la página de su lista de códigos (pp. 163-166 para G y 177-178 para M).")
    o.append("- Códigos con rango en el manual (M21-M25, M51-M56...) se listan uno por uno, apuntando a la misma sección. "
             "Un código con varias entradas (G50 del torno Haas sale dos veces en su lista) tiene una fila por entrada.")
    o.append("- En 8055M los indicadores de G50-G145 se toman del apéndice A (pp. 437-438), porque en la tabla de la pág. 63 "
             "las columnas D y V están fusionadas (ver CALIDAD.md). Las descripciones de las funciones M de Fagor salen del título "
             "de su sección; las de Haas, de la lista del manual (con el código partido entre celdas en algunas filas, corregidas a mano).")
    o.append("- Las **sentencias de alto nivel** (Fagor 8055T y 8055M: GOTO, RPT, IF, SUB, CALL, PCALL, MCALL, parámetros P...) y las "
             "**instrucciones de macro Haas** (variables `#`, GOTO, IF, WHILE, DPRNT y G65) van en su propia tabla por control. "
             "La lista de sentencias del 8055T sale del apéndice C (pp. 501-502); el 8055M reutiliza la misma lista más DGWZ, MEXEC e INIPAR.\n")
    o.append("## Cómo se ha revisado\n")
    o.append("1. **Pasada automática** (`indice.py`): lee las tablas/listas de funciones G y M de cada manual y busca, para cada código, "
             "el título de sección que lo define (título numerado que nombra el código; si no existe, el apartado que indica la tabla; "
             "si tampoco, la página de la lista). Los títulos que el Markdown representa como viñeta o como línea de texto se reconocen también.")
    o.append("2. **Revisión a mano contra la lista de cada manual**: se extrajo el texto de las páginas de la lista de funciones G y M del PDF "
             "(8055T pp. 274-275 y 288-290; 8055M pp. 62-64, 437-438 y 74-80; Haas torno pp. 349-354 y 465-468; Haas fresadora pp. 351-356 y "
             "467-470) y se comprobó que **todo código de la lista está en este índice**. También se comprobó que la página citada contiene el "
             "código en el PDF (salvo los miembros de rangos como G114-G129, que el manual no nombra uno a uno). Se compararon además los "
             "títulos de las secciones con las listas para detectar códigos definidos en el cuerpo pero ausentes de la lista (p. ej. M140-M142 "
             "en la fresadora Haas, G212 y M147 en el torno Haas).")
    o.append("3. **Correcciones**: se guardan en `herramientas/manuales/indice-correcciones.json` y sobreviven a la regeneración. "
             "En el resumen, *corregidas* = datos automáticos cambiados (descripción, ciclo fijo...), *solo anotadas* = aviso añadido "
             "(p. ej. figura o fórmula que solo está en el PDF) y *añadidas* = filas que la pasada automática no encontró.\n")

    # resumen
    o.append("## Resumen de contenido\n")
    o.append("| Control | Funciones G | Funciones M | Sentencias / macro | Filas automáticas (G/M/sent.) | Corregidas a mano (G/M/sent.) | Solo anotadas a mano (G/M/sent.) | Añadidas a mano (G/M/sent.) |")
    o.append("|---|---|---|---|---|---|---|---|")
    for id_, titulo, fam in CONTROLES:
        r = resultados[id_]
        st = r["stats"]
        o.append(f"| {id_} | {st['final'][0]} | {st['final'][1]} | {st['final'][2] if st['final'][2] else '—'} | "
                 f"{st['auto']['G']}/{st['auto']['M']}/{st['auto']['S']} | {'/'.join(map(str, st['corr']))} | {'/'.join(map(str, st['nota']))} | {'/'.join(map(str, st['add']))} |")
    o.append("")
    o.append("En HAAS-TORNO y HAAS-FRESA el número de funciones G/M cuenta cada código por separado "
             "(`G66/G67` son dos filas, `M21-M25` son cinco).\n")

    for id_, titulo, fam in CONTROLES:
        r = resultados[id_]
        o.append(f"## {id_} — {titulo}\n")
        if fam == "fagor":
            o.append("Fuente de la lista: tabla de funciones G del capítulo 5"
                     + (" y apéndice A (pp. 437-438), que es la copia limpia con los indicadores M/D/V" if id_ == "8055M" else
                        " (pp. 274-275; el apéndice A, pp. 494-495, es copia de la misma tabla)")
                     + "; funciones M: secciones del apartado de la función auxiliar (M). "
                     "Los códigos de forma de herramienta (T) y demás tablas no son funciones G/M.\n")
        else:
            o.append("Fuente de la lista: lista de códigos G (cap. 7) y M (cap. 8) del manual; la página del título de cada "
                     "código se contrasta con la de la lista (impresa + 34). No se usan las tablas de índice de "
                     "`00-preliminares.md`.\n")
        o.append(f"### Funciones G de {id_} ({len(r['G'])})\n")
        o.append(tabla(r["G"]))
        o.append("")
        o.append(f"### Funciones M de {id_} ({len(r['M'])})\n")
        o.append(tabla(r["M"]))
        o.append("")
        if r["S"]:
            if fam == "fagor":
                o.append(f"### Sentencias de lenguaje de alto nivel de {id_} ({len(r['S'])})\n")
                o.append("Lista completa del apéndice C (pp. 501-502) más asignación y parámetros P. "
                         "Los ejemplos de GOTO/RPT/CALL aparecen aplanados en el Markdown (ver CALIDAD.md).\n")
            else:
                o.append(f"### Sentencias de macro de {id_} ({len(r['S'])})\n")
                o.append("Instrucciones del lenguaje macro (opción de macros): variables `#`, GOTO, IF, WHILE y G65. "
                         "Los comentarios y bloques de los ejemplos están aplanados en el Markdown (ver CALIDAD.md).\n")
            o.append(tabla(r["S"], columna_lista=False, col_codigo="Sentencia"))
            o.append("")

    o.append("## Diferencias entre HAAS-FRESA (2025) y HAAS-FRESA-2023\n")
    o.append("Códigos de las listas que están solo en una de las dos ediciones (comprobación automática):\n")
    o.append("- G solo en 2025: " + (", ".join(solo_2025["G"]) or "ninguno"))
    o.append("- G solo en 2023: " + (", ".join(solo23["G"]) or "ninguno"))
    o.append("- M solo en 2025: " + (", ".join(solo_2025["M"]) or "ninguno"))
    o.append("- M solo en 2023: " + (", ".join(solo23["M"]) or "ninguno"))
    o.append("")
    SALIDA.write_text("\n".join(o), encoding="utf-8", newline="\n")

    # ---- Informe por pantalla ----------------------------------------------
    for id_, titulo, fam in CONTROLES:
        st = resultados[id_]["stats"]
        print(f"{id_}: G={st['final'][0]} M={st['final'][1]} sent={st['final'][2]} "
              f"| auto G/M/S={st['auto']['G']}/{st['auto']['M']}/{st['auto']['S']} "
              f"| corregidas={st['corr']} anotadas={st['nota']} añadidas={st['add']}")
    print("Escrito", SALIDA)


if __name__ == "__main__":
    main()
