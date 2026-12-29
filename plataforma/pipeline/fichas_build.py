#!/usr/bin/env python3
"""
fichas_build.py — Genera `app/fichas.js` para la página de FICHAS TÉCNICAS.

Fuente canónica: BASE ÚNICA (Maestro_Marketing.xlsx). Regla de negocio: las columnas
cuyo ENCABEZADO está en AZUL (tema 4 del Excel) son las filas de la tabla técnica;
las vacías se ocultan por producto. Los campos de identificación y los assets van
siempre. Se excluye "Tolerancia Cromática".

La FOTO se reutiliza de la URL que el benchmark ya resuelve (benchmark_data.json).
Los demás assets (dibujo, curvas, LDT, CAD) se guardan por nombre de archivo; su
resolución a URL de Drive se agrega en un paso posterior (manifiestos).

Re-ejecutable. No modifica ningún archivo del pipeline existente.
"""
import json
import re

import openpyxl

import paths as P

# Fuente: Google Sheet "Hub de marketing" (pestaña Base + Referencia; desde 09/10/2026). Se baja por link (export xlsx).
SHEET_ID = "1r38Tdw8MlNbxQcgiI-dM79yOMINohAwEYKcTAsQnBBg"
SHEET_URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/export?format=xlsx"
CACHE = P.ROOT / "pipeline" / "base_unica.xlsx"
LOCAL_FALLBACK = P.WORK.parent / "Generador de fichas técnicas" / "Maestro_Marketing.xlsx"
HOJA = "Base"
OUT = P.ROOT / "app" / "fichas-data.js"

# --- Filtro por stock (Martina, 05/11/2026) ---------------------------------------
# Un producto solo va en la ficha técnica si su SKU figura en el Excel de stock
# "STOCK LEUK ILUMINACIÓN" (pestaña DISPONIBILIDAD DE STOCK, compartido por link).
# No importa la disponibilidad ("SIN STOCK" también cuenta): lo que manda es que
# el SKU esté en el archivo. Si a una ficha no le queda ningún SKU, sale de la
# plataforma. Lo quitado queda en fichas-sin-stock.json (raíz del repo).
# Excepción (Martina, 05/11): los productos con Estado "Repo X" (Repo 7, Repo 8…) se quedan
# aunque no estén en el Excel: son lanzamientos que todavía no se cargaron al stock.
# Desde el 16/11 tambien cuenta "Nuevo" (Martina): los Repo 7 pasaron en el Maestro de "REPO 7" a "Nuevo".
# Para apagarlo sin tocar código: FICHAS_FILTRO_STOCK=0.
STOCK_SHEET_ID = "11qFGvlamJwTLwfs5KYAMUNnFL0KwwSWlb3jb-maSJEM"
STOCK_URL = f"https://docs.google.com/spreadsheets/d/{STOCK_SHEET_ID}/export?format=xlsx"
STOCK_CACHE = P.ROOT / "pipeline" / "stock_leuk.xlsx"
STOCK_MIN_SKUS = 200        # freno: menos SKU que esto = lectura rota → no se filtra nada
SIN_STOCK_OUT = P.ROOT / "app" / "fichas-sin-stock.json"
ESTADO_REPO = re.compile(r"^\s*(repo|nuevo)\b", re.I)    # "Repo 7", "REPO 8", "Nuevo"… → no se filtra


def _buscar_hoja(wb):
    """Encuentra la pestaña de BASE ÚNICA sin depender de mayúsculas ni tildes.

    En agosto de 2026 alguien la renombró de "BASE ÚNICA" a "Base única" y el
    match exacto dejó de funcionar: el script caía al xlsx local (de julio) y
    seguía andando como si nada, generando fichas con datos viejos. La
    comparación floja evita que un renombre cosmético rompa el pipeline.
    """
    def norm(t):
        import unicodedata
        t = unicodedata.normalize("NFD", str(t)).encode("ascii", "ignore").decode()
        return " ".join(t.upper().split())
    objetivo = norm(HOJA)
    for n in wb.sheetnames:
        if norm(n) == objetivo:
            return n
    return None


USO_FALLBACK = False       # True si no se pudo leer el Sheet y se usó el xlsx local


def get_workbook():
    """Devuelve (workbook, nombre_real_de_la_hoja).

    Si el Sheet no se puede bajar, avisa FUERTE y cae al xlsx local. Antes el
    aviso era una línea perdida entre otras veinte y nadie lo veía: el pipeline
    llevaba semanas generando desde una copia vieja sin que se notara.
    """
    import urllib.request
    try:
        urllib.request.urlretrieve(SHEET_URL, str(CACHE))
        wb = openpyxl.load_workbook(CACHE, data_only=True)
        hoja = _buscar_hoja(wb)
        if not hoja:
            raise RuntimeError(
                f"bajé el Sheet pero no tiene ninguna pestaña parecida a {HOJA!r}. "
                f"Tiene: {wb.sheetnames}")
        if hoja != HOJA:
            print(f"  (ojo) la pestaña se llama {hoja!r}, no {HOJA!r}. Sigo igual.")
        print(f"  {hoja}: leída del Google Sheet (export xlsx)")
        return wb, hoja
    except Exception as e:
        global USO_FALLBACK
        USO_FALLBACK = True
        print("")
        print("  " + "=" * 66)
        print("  ATENCIÓN: NO pude leer el Google Sheet. Uso el xlsx LOCAL, que")
        print("  puede estar viejo. Las fichas que salgan de acá NO reflejan la")
        print("  planilla de hoy.")
        print(f"  Motivo: {e}")
        print("  " + "=" * 66)
        print("")
        wb = openpyxl.load_workbook(LOCAL_FALLBACK, data_only=True)
        return wb, (_buscar_hoja(wb) or HOJA)


def skus_de_stock(wb):
    """SKU listados en el Excel de stock.

    La pestaña tiene varios bloques lado a lado (COLGANTES | APLIQUES …) y cada
    bloque repite su propio encabezado "SKU" más abajo (CARDÁNICOS, RIELES…).
    Se toman las columnas donde aparece una celda "SKU" y, de ellas, todo valor
    que sea un código numérico. Las otras pestañas (LOG_CAMBIOS…) no se leen.
    """
    def norm(t):
        import unicodedata
        t = unicodedata.normalize("NFD", str(t)).encode("ascii", "ignore").decode()
        return " ".join(t.upper().split())
    hoja = next((n for n in wb.sheetnames if "DISPONIBILIDAD" in norm(n)), wb.sheetnames[0])
    ws = wb[hoja]
    cols = set()
    for row in ws.iter_rows():
        for c in row:
            if c.value is not None and norm(c.value) == "SKU":
                cols.add(c.column)
    skus = set()
    for row in ws.iter_rows():
        for c in row:
            if c.column in cols:
                v = fmt(c.value)
                if re.fullmatch(r"\d{3,6}", v):
                    skus.add(v)
    return hoja, skus


STOCK_FALLO = ""            # motivo si el Excel de stock no se pudo usar (→ no publicar)


def cargar_stock():
    """Devuelve el set de SKU del Excel de stock, o None si no se pudo leer bien.

    None = no se filtra nada (nunca vaciar las fichas por una lectura rota).
    """
    global STOCK_FALLO
    import os
    import urllib.request
    if os.environ.get("FICHAS_FILTRO_STOCK", "1").strip() in ("0", "no", "false"):
        print("  filtro de stock: APAGADO (FICHAS_FILTRO_STOCK=0)")
        return None
    try:
        urllib.request.urlretrieve(STOCK_URL, str(STOCK_CACHE))
        hoja, skus = skus_de_stock(openpyxl.load_workbook(STOCK_CACHE, data_only=True))
    except Exception as e:
        STOCK_FALLO = f"no pude leer el Excel de stock ({e})"
        print(f"  ⚠ filtro de stock: {STOCK_FALLO}. NO se quita ningún SKU.")
        return None
    if len(skus) < STOCK_MIN_SKUS:
        STOCK_FALLO = (f"el Excel de stock trae solo {len(skus)} SKU (mínimo {STOCK_MIN_SKUS}); "
                       f"parece una lectura rota")
        print(f"  ⚠ filtro de stock: {STOCK_FALLO}. NO se quita ningún SKU.")
        return None
    print(f"  filtro de stock: {len(skus)} SKU en «{hoja}»")
    return skus

# --- Config de la ficha (espejo del molde de diseño) ---
FIXED_TOP = [("SKU", "Código de producto"), ("EAN", "EAN"), ("Descripción corta", "Descripción del producto")]
# Columnas técnicas, en el orden en que se muestran en la ficha. La etiqueta de cada fila
# es el NOMBRE DE LA COLUMNA de BASE ÚNICA tal cual: si en la planilla se renombra un
# encabezado, la ficha lo toma solo.
TECH_COLS = [
    "Material", "Difusor", "Color producto", "Fuente Lumínica",
    "Marca LED", "Marca Driver",
    "Dimensión producto", "Medidas Florón", "Largo Total",
    "Alimentación", "Frecuencia", "Potencia", "Factor de potencia",
    "Lúmenes LED", "Eficacia lumínica LED",
    "Flujo lumínico", "Eficacia lumínica", "Ángulo de apertura",
    "Índice de reproducción cromatica", "Índice de deslumbramiento unificado", "Temperatura color",
    "Control", "Fijación", "Garantía", "Índice de protección", "Clase de aislación",
    "Medida", "Temp. Operativa", "Vida útil",
    # "Dimensión calado" y "Profundidad calado" NO van como fila: se muestran juntas
    # abajo de la tabla, con el ícono de calado (ver calado_info()).
]
TECH = [(h, h) for h in TECH_COLS]
EXCLUDE = {"Tolerancia Cromática"}
ALIAS_HUB = {"Material": "Materialidad", "Índice de deslumbramiento unificado (UGR)": "UGR", "Situación": "Estado"}
# De la hoja "Referencia" (cruce por SKU): columna BD = Nombre Ficha Técnica, D = EAN, H = Marca Driver.
REF_HUB = {"Agrupación de fichas técnicas": "Nombre Ficha Técnica", "EAN": "EAN", "Marca Driver": "Marca Driver"}
COL_POTENCIA_REAL = "Potencia real [W]"      # Referencia: la medida, no la nominal (solo para FICHA_PROPIA)
# Columnas técnicas ("azules"). El export de Google Sheets NO conserva el color, así que
# se usan como config; si el archivo trae el color azul (theme 4), ese detecta y manda.
BLUE_COLS = {"Medida", "Fuente Lumínica", "Marca LED", "Marca Driver", "Control", "Alimentación", "Frecuencia",
             "Potencia", "Factor de potencia", "Lúmenes LED", "Eficacia lumínica LED", "Flujo lumínico",
             "Eficacia lumínica", "Temperatura color", "Índice de reproducción cromatica", "Ángulo de apertura",
             "Índice de deslumbramiento unificado", "Índice de protección", "Clase de aislación", "Fijación",
             "Dimensión producto", "Dimensión calado", "Profundidad calado", "Material", "Difusor",
             "Color producto", "Temp. Operativa", "Vida útil", "Garantía"}
# Códigos de color (de la hoja "Colores"); respaldo si esa hoja no está en la fuente.
DEFAULT_CODES = {"NG", "BL", "BLNG", "NGNG", "DR", "AZ", "VR", "BD", "MD", "GR", "MDBL", "MDNG", "BLOR", "NGOR", "CB", "PL", "CO"}
# Paleta oficial, tomada de la guía "Íconos y dibujos índice" (sección COLORES).
COLORS = {"negro": "#1d1d1b", "blanco": "#ffffff", "gris": "#565655", "natural": "#9a9999",
          "terracota": "#bb614b", "madera": "#ae7e49", "dorado": "#c18f13", "oro": "#c18f13",
          "azul": "#55a3be", "verde": "#799967", "bordó": "#7e0f0f", "bordo": "#7e0f0f",
          # no están en la guía: aproximaciones
          "plata": "#c4c4c4", "cobre": "#b87333", "bronce": "#9c6b30", "champagne": "#d8c9a3",
          "rojo": "#9c2b28"}

_NODATA = {"", "-", "--", "n/a", "#n/a", "n/d", "#n/d", "s/d", "sd", "no hay dato",
           "sin dato", "sin datos", "none", "null", "nan", "#ref!", "#value!", "#error!"}


def EMPTY(v):
    s = ("" if v is None else str(v)).strip().lower()
    if not s or "?" in s or s in _NODATA:             # cualquier "?" = sin dato
        return True
    first = s.split()[0]                              # "n/a mm", "s/d mm"…
    return first in _NODATA

# --- Resolución de assets a URL de Drive (manifiesto de ficha_assets_manifest.py) ---
def load_manifest():
    p = P.ROOT / "pipeline" / "ficha_assets_manifest.json"
    if p.exists():
        return json.loads(p.read_text())
    return {"by_name": {}, "dibujo_by_sku": {}, "curva_by_sku": {}}


def load_manuales_publicos():
    """Manuales de Instalación de la carpeta PÚBLICA de Drive (manuales_publicos.json).
    Los PDF se llaman 'SKU-SKU-...-manual.pdf' (a veces 'SKU-Familia-manual.pdf').
    Devuelve dict con:
      by_sku: SKU (4 dígitos del nombre) → id del PDF  (match principal)
      lista:  [{id, t}] con el título en minúsculas    (fallback por nombre de familia)"""
    p = P.ROOT / "pipeline" / "manuales_publicos.json"
    by_sku, lista = {}, []
    if not p.exists():
        return {"by_sku": by_sku, "lista": lista}
    for m in json.loads(p.read_text()).get("manuales", []):
        lista.append({"id": m["id"], "t": m.get("t", "").lower()})
        for sku in re.findall(r"\d{4}", m.get("t", "")):
            by_sku.setdefault(sku, m["id"])    # si un SKU aparece en 2 PDF, gana el primero
    return {"by_sku": by_sku, "lista": lista}

IMG = lambda fid: (f"https://lh3.googleusercontent.com/d/{fid}=w1200" if fid else "")
DL = lambda fid: (f"https://drive.google.com/uc?export=download&id={fid}" if fid else "")
VIEW = lambda fid: (f"https://drive.google.com/file/d/{fid}/view" if fid else "")  # abre el PDF en Drive


# Una celda de assets del Hub puede nombrar VARIOS archivos separados por coma
# ("SINTRA.ldt,YORK.ldt"; los tres ángulos de CHILL). Antes se buscaba la celda entera
# en el índice de Drive: no matcheaba y el botón desaparecía sin que nadie se enterara.
SIN_RESOLVER = []          # (SKU, tipo, nombre) de lo que el Hub nombra y no está en Drive
# En el Hub cada asset se carga como "chip" de archivo: la celda trae el nombre Y el link al
# archivo en Drive. El link es el dato más confiable — no depende de en qué carpeta esté
# guardado ni de cómo se llame — así que manda sobre la búsqueda por nombre. Antes se tiraba:
# los LDT y CAD de LUVA, EKO, AXIS y los POCKET estaban subidos pero fuera de las carpetas
# que se indexan, y la ficha salía sin el botón (reporte de Mati, 20/10/2026).
# OJO: si la celda tiene VARIOS chips (los tres LDT de CHILL), el export trae sólo el link
# del primero; del segundo en adelante se sigue resolviendo por nombre.
COLS_CON_LINK = ("Archivos LDT", "Archivo CAD", "Dibujo técnico")
RESUELTOS = {"link": 0, "nombre": 0, "sku": 0}


# Manuales sin SKU en el nombre: ficha → archivo en MANUALES DE INSTALACIÓN - PÚBLICOS. El id sale
# del índice de Drive de cada corrida, así el botón sigue al archivo si lo reemplazan
# (Dai, 29/12/2026: "debería tener el botón que te lleve al manual"). TERRA LED sale de TERRA.
MANUAL_POR_FICHA = {"TERRA": "manual de instalación terra track.pdf"}


def id_de_link(url):
    """ID del archivo de Drive adentro de un link de chip (…/file/d/<id>/view)."""
    u = str(url or "")
    m = re.search(r"/d/([A-Za-z0-9_-]{20,})", u) or re.search(r"[?&]id=([A-Za-z0-9_-]{20,})", u)
    return m.group(1) if m else None


# "No aplica" en el Hub (viene del Maestro, lo escribe el Proceso 2): ese archivo NO va a ese
# producto. No es un faltante ni un nombre de archivo: no se busca, no se avisa y no se muestra
# el botón, aunque en Drive haya un archivo con ese SKU (Martina, 16/11/2026). Vale para dibujo,
# LDT, CAD, manual de instalación y curvas fotométricas.
def NO_APLICA(v):
    return fmt(v).strip().lower().rstrip(".") == "no aplica"


def resolver_archivos(celda, byname, sku="", tipo="", link=None):
    """[(nombre, fileId), …] de los archivos que el Hub nombra en `celda`.

    1. por nombre exacto, como está en la carpeta de Drive;
    2. si no está, por SKU: al Hub le suman SKU al nombre y el archivo de Drive sigue
       con el nombre viejo ('6742-6743-7303-cad.dwg' en el Hub, '6742-6743-cad.dwg' en
       la carpeta). Vale el archivo de la misma extensión cuyos SKU se crucen.
    Lo que no resuelve queda en SIN_RESOLVER y se avisa al final de la corrida.
    """
    salida = []
    for i, nombre in enumerate([n.strip() for n in fmt(celda).split(",") if n.strip()]):
        fid = id_de_link(link) if i == 0 else None     # el chip de la celda manda
        if fid:
            RESUELTOS["link"] += 1
            salida.append((nombre, fid))
            continue
        fid = byname.get(nombre.lower())
        if fid:
            RESUELTOS["nombre"] += 1
        if not fid and "." in nombre:
            ext = "." + nombre.rsplit(".", 1)[-1].lower()
            skus = set(re.findall(r"\d{4}", nombre))
            if skus:
                fid = next((i for n, i in byname.items()
                            if n.endswith(ext) and skus & set(re.findall(r"\d{4}", n))), None)
                if fid:
                    RESUELTOS["sku"] += 1
        if fid:
            salida.append((nombre, fid))
        else:
            SIN_RESOLVER.append((sku, tipo, nombre))
    return salida


def is_blue(cell):
    c = cell.font.color
    return c is not None and c.type == "theme" and c.theme == 4


def fmt(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v).strip()


def fmt_dato(v):
    """Valor técnico para mostrar en la ficha. Los números con decimales que llegan como número
    desde la planilla (p. ej. factor de potencia 0.95) se escriben con coma, como el resto de los
    datos de la ficha ("0,95"). Los textos quedan tal cual."""
    if isinstance(v, float) and not v.is_integer():
        return f"{round(v, 6):g}".replace(".", ",")
    return fmt(v)


def _hex_one(part):
    """Hex de un color simple; gana la coincidencia más larga (p.ej. 'dorado' antes que 'oro')."""
    n = (part or "").lower()
    best = None
    for k, h in COLORS.items():
        if k in n and (best is None or len(k) > len(best[0])):
            best = (k, h)
    return best[1] if best else "#1a1a1a"


def swatch_hexes(name):
    """Lista de hex de un color. Los bicolores ('Blanco y Negro', 'Negro/Madera')
    devuelven 2 → el ícono se dibuja partido al medio, como en la guía de íconos."""
    n = (name or "").strip()
    if EMPTY(n):
        return []
    partes = [p for p in re.split(r"\s+y\s+|\s*/\s*|\s*\+\s*", n, flags=re.I) if p.strip()]
    hexes = []
    for p in partes[:2]:
        h = _hex_one(p)
        if h not in hexes:
            hexes.append(h)
    return hexes or ["#1a1a1a"]


def swatch_hex(name):
    hs = swatch_hexes(name)
    return hs[0] if hs else "#1a1a1a"


CODES = set()  # códigos de color (NG, BL, …) — de la hoja "Colores"


def load_color_codes(wb):
    CODES.update(DEFAULT_CODES)
    try:
        ws = wb["Colores"]
        for r in ws.iter_rows(min_row=2, values_only=True):
            if r and r[0]:
                CODES.add(str(r[0]).strip().upper())
    except Exception:
        pass


def load_comentarios(wb):
    """La columna 'Comentarios' vive en la hoja 'Maestro' (no en BASE ÚNICA).
    Devuelve {sku: comentario} para poder joinear por SKU."""
    out = {}
    try:
        ws = wb["Maestro"]
        hdr = [str(c.value).strip() if c.value else "" for c in ws[1]]
        sku_i = next((i for i, h in enumerate(hdr) if h.upper() == "SKU"), 0)
        com_i = next((i for i, h in enumerate(hdr) if h.lower() == "comentarios"), None)
        if com_i is None:
            return out
        for r in ws.iter_rows(min_row=2, values_only=True):
            s = fmt(r[sku_i])
            if not EMPTY(s) and r[com_i]:
                out[s] = str(r[com_i]).strip()
    except Exception:
        pass
    return out


def lente_info(coment):
    """Del comentario del maestro extrae la nota de lentes intercambiables, normalizada.
    Patrón: 'lente 36° ... 15° y 24°' (kit de lentes de CHILL/MEX). MEX suma la rosca.
    KRONE ('Lentes ovalados') no matchea y queda afuera."""
    c = fmt(coment)
    if not re.search(r"lente\s*36\s*°?.*?15\s*°?\s*y\s*24\s*°?", c, re.I | re.S):
        return None
    txt = "Incluye lente 36° + 2 lentes intercambiables: 15° y 24°."
    if re.search(r"rosca", c, re.I):
        txt += " Con Rosca hembra + entrerrosca para unión universal."
    return txt


def strip_color(nombre):
    toks = fmt(nombre).split()
    if CODES:
        toks = [t for t in toks if t.upper() not in CODES]
        return " ".join(toks).strip()
    return re.sub(r"\s+[A-ZÀ-Ú]{1,3}$", "", fmt(nombre)).strip()


def is_light(hexcol):
    try:
        h = hexcol.lstrip("#")
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        return (0.299 * r + 0.587 * g + 0.114 * b) > 150
    except Exception:
        return False


FINISHES = {"satinado", "satinada", "mate", "brillante"}   # solo terminación; no distinguen modelo


def color_short(name):
    """Nombre de color para las filas SKU/EAN. Saca solo la TERMINACIÓN (Satinado/Mate/
    Brillante) y conserva lo que sí distingue el modelo: 'Negro y Madera', 'Blanco y Negro'…
    (Antes tomaba solo la 1ª palabra y 'Negro y Madera' colapsaba a 'Negro' → confusión.)"""
    toks = [t for t in fmt(name).split() if t.lower() not in FINISHES]
    return " ".join(toks).strip() or fmt(name)


def fix_roman(text):
    """Arrastre del maestro: los números romanos I/II/III fueron cargados con 'l' minúscula
    (que con esta tipografía se lee como L). Convierte 'l','ll','lll' sueltas → I, II, III."""
    return re.sub(r"\bl{1,3}\b", lambda m: "I" * len(m.group()), fmt(text))


def tidy_square(text):
    """Cuadrado (perfil cuadrado, U+20DE) pegado a los números o con doble espacio →
    exactamente un espacio: '⃞86' / '⃞  170' → '⃞ 86' / '⃞ 170'."""
    return re.sub("⃞\\s*", "⃞ ", fmt(text)).strip()


def color_sort_key(name):
    n = fmt(name).lower()
    return 0 if "negro" in n else (2 if "blanco" in n else 1)


def calado_info(p):
    """Calado: 'Dimensión calado' x 'Profundidad calado' en una sola línea con ícono.
    El asterisco viene de la planilla y es el que dispara la nota al pie."""
    dim, prof = fmt(p.get("Dimensión calado")), fmt(p.get("Profundidad calado"))
    vac_d, vac_p = EMPTY(dim), EMPTY(prof)
    if vac_d and vac_p:
        return None
    # La nota aclara que la profundidad incluye la dicroica y el zócalo → aplica SÓLO a los
    # spots. El asterisco de la planilla está cargado a mano y falta en varios, así que se
    # deduce de la fuente lumínica (GU10/dicro/AR111). Los cardánicos (Karol/Mila) también
    # usan GU10/dicro pero NO llevan esta aclaración → se excluyen de la deducción.
    fuente = fmt(p.get("Fuente Lumínica"))
    es_cardanico = bool(re.search(r"card[áa]nico", fmt(p.get("Colección")), re.I))
    deduce = (not es_cardanico) and bool(re.search(r"gu\s?10|dicro|ar\s?111", fuente, re.I))
    nota = ("*" in dim or "*" in prof) or deduce

    def limpio(v):
        return re.sub(r"\s*mm\s*$", "", v.replace("*", ""), flags=re.I).strip()

    d = "" if vac_d else limpio(dim)
    pr = "" if vac_p else limpio(prof)
    txt = f"{d} x {pr} mm" if d and pr else f"{d or pr} mm"
    return {"txt": tidy_square(txt + ("*" if nota else "")), "nota": nota}


def notas_info(variantes):
    """Comentarios de Base (col. J del Hub) → notas al pie de la tabla, con asterisco.
    Cada renglón es una nota. Si ya trae sus asteriscos (*, **, ***) se respetan; si no,
    se le pone uno. Los colores de una misma hoja suman sus notas sin repetir.
    'Kit de suspensión: …' no va: es la marca de compatibilidad para la hoja de accesorios."""
    out, vistos = [], set()
    for v in variantes:
        for ln in re.split(r"[\r\n]+", fmt(v.get("_coment_base"))):
            ln = ln.strip().rstrip(",;").strip()
            if not ln or re.search(r"kit\s+de\s+suspensi", ln, re.I):
                continue
            m = re.match(r"^(\*+)\s*(.*)$", ln)
            marca, txt = (m.group(1), m.group(2).strip()) if m else ("*", ln)
            if not txt:
                continue
            if not re.search(r"[.!?):]$", txt):
                txt += "."
            clave = re.sub(r"\W+", "", txt.lower())
            if clave in vistos:
                continue
            vistos.add(clave)
            out.append({"m": marca, "t": txt})
    return out


def badge(dim):
    m = re.search(r"Ø?\s?\d+[.,]?\d*", dim or "")
    return m.group(0).replace(" ", "") if m else ""


# Renombres puntuales de productos cuyo nombre nuevo todavía no está en el maestro.
NOMBRE_OVERRIDE = {
    "6829": "KIT SUSPENSIÓN 3 TENSORES + ALIMENTACIÓN",
    "6830": "KIT SUSPENSIÓN 3 TENSORES + ALIMENTACIÓN",
}


def build_ficha(variants, blue, MAN):
    variants = sorted(variants, key=lambda v: color_sort_key(v.get("Color producto")))
    p = variants[0]                    # variante primaria (Negro primero)
    multi = len(variants) > 1
    sku = fmt(p.get("SKU"))
    byname = MAN.get("by_name", {})
    na_dib, na_ldt, na_cad = (NO_APLICA(p.get(c)) for c in ("Dibujo técnico", "Archivos LDT", "Archivo CAD"))
    na_manual = NO_APLICA(p.get("Manual de instalación"))
    dib_fn = "" if na_dib else fmt(p.get("Dibujo técnico"))
    ldt_fn = "" if na_ldt else fmt(p.get("Archivos LDT"))
    cad_fn = "" if na_cad else fmt(p.get("Archivo CAD"))
    links = p.get("_links") or {}
    # para el dibujo sigue ganando el índice por SKU: evita el "dibujo prestado" que a veces
    # queda cargado en la fila (ver foreign_dib). El link entra como segunda opción.
    dib_id = None if na_dib else (MAN.get("dibujo_by_sku", {}).get(sku) or id_de_link(links.get("Dibujo técnico"))
                                  or byname.get(dib_fn.lower()))
    ldts = [] if na_ldt else resolver_archivos(ldt_fn, byname, sku, "LDT", links.get("Archivos LDT"))
    cads = [] if na_cad else resolver_archivos(cad_fn, byname, sku, "CAD", links.get("Archivo CAD"))
    na_curvas = NO_APLICA(p.get("Curvas Fotométricas"))
    cur = {} if na_curvas else MAN.get("curva_by_sku", {}).get(sku, {})
    nombre = fix_roman(strip_color(fmt(p.get("Nombre"))))   # 'MATT ll' → 'MATT II'
    # Renombres puntuales que todavía no están cargados en el maestro
    _ov = next((NOMBRE_OVERRIDE[s] for s in [fmt(v.get("SKU")) for v in variants] if s in NOMBRE_OVERRIDE), None)
    if _ov:
        nombre = _ov
    # Breadcrumb: Colección - Vertical - Familia - Subfamilia (sin Colección si no tiene)
    coleccion = fmt(p.get("Colección"))
    partes = ([f"Colección: {coleccion}"] if not EMPTY(coleccion) else []) + \
        [x for x in [fmt(p.get("Vertical")), fmt(p.get("Categoría")), fmt(p.get("Subcategoría"))] if not EMPTY(x)]
    linea_txt = " - ".join(partes).upper()

    colores = []
    for v in variants:
        nom = fmt(v.get("Color producto"))
        hs = swatch_hexes(nom)
        colores.append({"nombre": nom, "hexes": hs, "hex": hs[0] if hs else "#1a1a1a",
                        "light": bool(hs) and any(is_light(h) for h in hs), "sku": fmt(v.get("SKU"))})

    # Rótulo de color para las filas por color. Si dos variantes dan el mismo rótulo corto
    # (Negro Mate y Negro Brillante → 'Negro'), se usa el nombre completo para que se distingan.
    _cortos = [color_short(v.get("Color producto")) for v in variants]
    _rot = [c if _cortos.count(c) == 1 else fmt(v.get("Color producto")) for c, v in zip(_cortos, variants)]

    def combined(field):
        return " | ".join(f"{r}: {'—' if EMPTY(v.get(field)) else fmt(v.get(field))}" for r, v in zip(_rot, variants))

    filas = []
    filas.append({"k": "SKU", "v": combined("SKU") if multi else fmt(p.get("SKU"))})
    # (EAN quitado de las fichas a pedido)
    switch_cct = False                 # ¿tiene switch de cambio de temperatura de color?
    for h, label in TECH:
        if h in EXCLUDE or h not in blue:
            continue
        if h == "Color producto":
            if multi:
                filas.append({"k": label, "v": " | ".join(c["nombre"] for c in colores)})
            elif not EMPTY(p.get(h)):
                # sin punto de color: los íconos de color van solo en el título de la sección
                filas.append({"k": label, "v": fmt(p.get(h))})
            continue
        if multi and len({"" if EMPTY(x.get(h)) else fmt_dato(x.get(h)) for x in variants}) > 1:
            # el dato cambia según el color (colores del mismo producto unidos en una tabla)
            filas.append({"k": label, "v": " | ".join(
                f"{r}: {'—' if EMPTY(x.get(h)) else fmt_dato(x.get(h))}"
                for r, x in zip(_rot, variants))})
            continue
        if EMPTY(p.get(h)):
            continue
        v = fmt_dato(p.get(h))
        if h == "Clase de aislación":
            v = fix_roman(v)                 # 'Clase l' → 'Clase I'
        elif h == "Dimensión producto":
            v = tidy_square(v)               # cuadrado pegado a las medidas → con espacio
        elif h == "Control" and v.strip().upper() in DIMERIZABLES:
            # Los drivers no llevan ficha propia: lo que hace falta que se lea
            # es que el producto se dimeriza y con qué protocolo.
            v = f"Dimerizable por {v.strip()}"
        elif h == "Temperatura color" and re.search(r"[/~]", v):
            # varios valores de temperatura → el producto trae switch para cambiarla.
            # Asterisco pegado al valor + nota al pie (igual que el calado).
            switch_cct = True
            v = v + "*"
        filas.append({"k": label, "v": v})

    # Clase de aislación como número romano (I/II/III), para elegir el sello al pie
    _cm = re.search(r"\b(III|II|I)\b", fix_roman(fmt(p.get("Clase de aislación"))))
    clase_aisl = _cm.group(1) if _cm else ""

    curvas = [] if na_curvas else [x for x in re.split(r"[,\s]+", fmt(p.get("Curvas Fotométricas"))) if x]
    ag = fmt(p.get("Agrupación de fichas técnicas"))
    if EMPTY(ag) or set(ag) <= {"?"} or ag.upper() in ("#N/A", "N/A", "#N/D", "#REF!"):
        ag = nombre                    # sin agrupación válida → la ficha es su propio documento

    # Manual de Instalación: PDF de la carpeta pública. 1º por SKU (nombre 'SKU-...-manual.pdf');
    # si ninguno matchea, fallback por nombre de familia/agrupación en el título (ej. 'Dyna',
    # 'Chill'). Si nada matchea → sin botón de manual.
    manual_map = MAN.get("manual_by_sku", {})
    _skus_ficha = [fmt(p.get("SKU"))] + [c["sku"] for c in colores]
    manual_id = None if na_manual else next((manual_map[s] for s in _skus_ficha if s in manual_map), None)
    if manual_id is None and not na_manual and len(ag.strip()) >= 3:
        ag_l = ag.lower().strip()
        manual_id = next((m["id"] for m in MAN.get("manuales_lista", []) if ag_l in m["t"]), None)
    if manual_id is None and not na_manual:
        manual_id = byname.get(MANUAL_POR_FICHA.get(ag.upper().strip(), ""))

    return {
        "sku": fmt(p.get("SKU")),
        "skus": [c["sku"] for c in colores],
        "titulo": nombre,
        "agrupacion": ag,
        "linea": linea_txt,
        "subcat": fmt(p.get("Subcategoría")),
        "vertical": fmt(p.get("Vertical")),
        # True sólo si TODOS los colores están discontinuados. Se usa para que un
        # accesorio dado de baja no siga apareciendo en la grilla de accesorios
        # (ver split_accesorios). Un producto discontinuado SÍ conserva su ficha:
        # se sigue consultando por instalaciones ya hechas.
        # "Reemplazado" cuenta igual (Dai, 10/12/2026: ALIMENTACION CENTRAL 1EF 6688/6689
        # reemplazada por la II 7606/7607).
        "discontinuado": all(
            str(v.get("Situación") or "").strip().lower().startswith(("discontinu", "reemplaz"))
            for v in variants),
        "badge": badge(fmt(p.get("Dimensión producto"))),
        "descripcion": fmt(p.get("Descripción corta")),
        "filas": filas,
        "switch_cct": switch_cct,
        "clase_aisl": clase_aisl,   # I/II/III → sello al pie: círculo / cuadrado / rombo
        "lente": lente_info(p.get("Comentarios") or p.get("_coment_base")),
        "notas": notas_info([p] + [v for v in variants if v is not p]),
        # El maestro marca en Comentarios qué plafones aceptan el kit de suspensión
        # ("Kit de suspensión: Opcional"). Es la única fuente de compatibilidad.
        "kit_susp": any(re.search(r"kit\s+de\s+suspensi", " ".join((fmt(v.get("Comentarios")), fmt(v.get("_coment_base")))), re.I)
                        for v in [p] + list(variants)),
        "calado": calado_info(p),
        "colores": colores,
        "assets": {
            "foto": fmt(p.get("Imagen destacada")),
            "dibujo": dib_fn,
            "dibujo_url": IMG(dib_id),
            "curva_polar": next((c for c in curvas if re.search(r"polar", c, re.I)), ""),
            "curva_cono": next((c for c in curvas if re.search(r"cono", c, re.I)), ""),
            "curva_polar_url": IMG(cur.get("polar") or byname.get(next((c for c in curvas if re.search(r"polar", c, re.I)), "").lower())),
            "curva_cono_url": IMG(cur.get("cono") or byname.get(next((c for c in curvas if re.search(r"cono", c, re.I)), "").lower())),
            "ldt": ldt_fn,
            "ldt_url": DL(ldts[0][1]) if ldts else "",
            # una ficha puede tener varios LDT (CHILL: uno por ángulo) → un botón por archivo
            "ldt_files": [{"n": n, "url": DL(i)} for n, i in ldts],
            "cad": cad_fn,
            "cad_url": DL(cads[0][1]) if cads else "",
            "cad_files": [{"n": n, "url": DL(i)} for n, i in cads],
            "manual_url": VIEW(manual_id),
        },
    }


# --- Página de accesorios (grilla) --------------------------------------------------
# Chill / Rieles / Dyna llevan todos sus accesorios juntos en UNA hoja, en vez de una
# ficha por accesorio. El criterio es la columna Subcategoría = "Accesorio"
# (las "Unión" y el producto en sí siguen teniendo su ficha propia).
ACC_GRUPOS = ("CHILL", "RIELES", "DYNA", "REN")   # REN: el MARCO REN SLIM va como hoja de accesorios
ACC_EXCLUIR = ("DYNA DRIVERS",)         # no entran a la grilla (ver AGRUPACIONES_SIN_FICHA)
# Documentos donde los accesorios SIN dibujo técnico (kits, conectores) van a la hoja de
# accesorios en vez de tener hoja propia: con la foto alcanza. Los que tienen dibujo
# (conectores lineal y flex) siguen con su hoja. Dai, 26/11/2026. Coincidencia exacta.
ACC_GRILLA_SIN_DIBUJO = ("POLAR",)
# 30/11/2026, Dai: "accesorios de cualquier tipo siempre mostralos como los de DYNA". Todo
# accesorio (Subcategoría = Accesorio) de un documento que también tiene productos va a la
# grilla de accesorios. Quedan con hoja propia: los documentos que son sólo el accesorio
# (ESTACA, CONECTOR, CABEZALES, CABLE TENSOR…), YORK/SINTRA (los resuelve Dai) y las uniones
# y conectores de los documentos de DUO_DOCS, que van de a dos por hoja.
ACC_TODOS = True
# Documentos hechos solo de accesorios que igual van en grilla (Dai, 02/12/2026: NUMA MODULO
# con módulos, lentes y HONEY todos juntos). Coincidencia exacta.
ACC_SOLO_GRILLA = ("NUMA MODULO",)
ACC_NO_TOCAR = ("YORK", "SINTRA")
# Uniones y conectores de a dos por hoja (Dai, 30/11/2026).
UNIONES_POR_HOJA = 3      # Dai, 02/12/2026: "Plantilla de uniones" (tres por hoja)
DUO_DOCS = ("POLAR", "TERRA", "DYNA", "RIELES 1EF", "RIELES 3EF")    # coincidencia exacta
DUO_RE = re.compile(r"\b(UNION|UNIÓN|CONECTOR|NODO)\b", re.I)


def es_union(f):
    ag = (f.get("agrupacion") or f.get("titulo") or "").upper()
    return (ag in DUO_DOCS and not f.get("tipo")
            and (fmt(f.get("subcat")).lower() in ("unión", "union") or bool(DUO_RE.search(fmt(f.get("titulo"))))))

# Agrupaciones que NO generan ficha (Mati, 20/08/2026):
#   · DYNA DRIVERS         → los drivers no llevan ficha. Lo que tiene que verse
#                            es la leyenda "Dimerizable por…" en las fichas de
#                            los productos que los usan (ver DIMERIZABLES).
#   · RIELES 2EF 2NEUTROS  → esa ficha no existe. Son dos accesorios sueltos
#                            (ADAPTADOR 2EF 2N, 6726/6727); se hizo una ficha en
#                            su momento y después se anuló.
#   · DYNA VACIO           → el perfil vacío no lleva ficha técnica (Dai, 02/12/2026).
AGRUPACIONES_SIN_FICHA = ("DYNA DRIVERS", "RIELES 2EF 2NEUTROS", "DYNA VACIO")

# El tensor va en RIELES y DYNA, y en NINGUNA otra. Ojo: antes esto se
# comparaba con startswith y por eso el tensor se colaba en "DYNA EM" (que se
# embute, no se cuelga) y en "RIELES 2EF 2NEUTROS". Ahora es coincidencia EXACTA.
ACC_CON_TENSOR = ("RIELES 1EF", "RIELES 3EF", "DYNA")
TENSOR_SKU = "7228"                      # CABLE TENSOR CORRIENTE 7MTS

# --- Hoja de texto al final de un documento ----------------------------------------
# Contenido que NO está en BASE ÚNICA (no son productos Leuk): va como última hoja
# del documento. Copiado de la última hoja del PDF de diseño "Ficha técnica - DYNA"
# (15/09/2026). Si cambian modelos o proveedores, se edita acá.
HOJAS_FINALES = {
    "DYNA": {
        "tipo": "emergencia",
        "titulo": "DYNA",
        "linea": "INTERIOR | LINEAL",
        "seccion": "Equipo de emergencia",
        "intro": "Los lineales Dyna son compatibles con diferentes equipos de emergencia, lo que "
                 "permite su funcionamiento frente a un corte de suministro.",
        "intro_destacado": "Actualmente Leuk Iluminación no comercializa estos productos.",
        "bajada": "A continuación, compartimos un listado de empresas y los equipos correspondientes. "
                  "Para cualquier ajuste o modificación, por favor, consultar directamente con ellos.",
        "proveedores": [
            {"nombre": "GAMASONIC", "web": "www.gamasonic.com.ar",
             "desc": "Equipos para instalación externa al Dyna.",
             "equipos": [
                 {"largo": "DYNA 1200 mm", "modelo": "EBMPLUS-40 / 9.6V 6Ah", "autonomia": "90 minutos", "rendimiento": "100%"},
                 {"largo": "DYNA 1800 mm", "modelo": "EBMPLUS-80 / 9.6V 12Ah", "autonomia": "90 minutos", "rendimiento": "100%"},
                 {"largo": "DYNA 2400 mm", "modelo": "EBMPLUS-80 / 11,1V 10Ah", "autonomia": "90 minutos", "rendimiento": "100%"},
             ]},
            {"nombre": "COSMEL", "web": "www.cosmel.com.ar",
             "desc": "Equipos para instalación interna y externa al Dyna. Para instalación interna "
                     "solicitarlo sin carcasa y con aislación de Mylar.",
             "equipos": [
                 {"largo": "DYNA 600 mm", "modelo": "SA-NP LED 3,7V-2A", "autonomia": "100min aprox.", "rendimiento": "30%"},
                 {"largo": "DYNA 1200 mm", "modelo": "SA-NP LED 7,4V-2A", "autonomia": "100min aprox.", "rendimiento": "30%"},
                 {"largo": "DYNA 1800 mm", "modelo": "SA-NP LED 7,4V-2A", "autonomia": "75min aprox.", "rendimiento": "30%"},
                 {"largo": "DYNA 2400 mm", "modelo": "SA-NP LED 7,4V-2A", "autonomia": "50min aprox.", "rendimiento": "30%"},
             ]},
            {"nombre": "ATOMLUX", "web": "www.atomlux.com.ar",
             "desc": "Equipos para instalación externa al Dyna.",
             "equipos": [
                 {"largo": "DYNA 600 mm", "modelo": "ATOMLUX 1606-PANEL-LED", "autonomia": "90min aprox.", "rendimiento": "30%"},
                 {"largo": "DYNA 1200 mm", "modelo": "ATOMLUX 1606-PANEL-LED", "autonomia": "50min aprox.", "rendimiento": "30%"},
                 {"largo": "DYNA 1800 mm", "modelo": "ATOMLUX 1601 LITIO LED", "autonomia": "75min aprox.", "rendimiento": "30%"},
                 {"largo": "DYNA 2400 mm", "modelo": "ATOMLUX 1601 LITIO LED", "autonomia": "50min aprox.", "rendimiento": "30%"},
             ]},
        ],
    },
}

# Valores de la columna Control que significan que el producto se dimeriza.
# En la ficha se escriben como "Dimerizable por TRIAC" en vez de sólo "TRIAC".
DIMERIZABLES = ("TRIAC", "DALI", "DALI + PUSH")


# Accesorios compartidos: una misma ficha de accesorio que se repite como última hoja de
# varios documentos. Cada entrada es (SKU del accesorio, regla de a qué documentos va).
# Reglas posibles: "prefijos" (la agrupación empieza así) y/o "subcat" + "fijacion".
ACC_COMPARTIDOS = [
    ("6716", {"prefijos": ("YORK", "SINTRA")}),                 # KIT SUSPENSIÓN SINTRA/YORK
    # Sólo los productos que en el maestro dicen "Kit de suspensión: Opcional".
    # Antes se adivinaba por aplique + "Suspender" y caía en BILUNE, DUNA y BARON,
    # que no son compatibles (BILUNE lleva su KIT BILUNE 7610/7611). Dai, 26/11/2026.
    # York y Sintra quedan afuera: llevan su propio kit (el 6716).
    ("6829", {"kit_susp": True, "excepto": ("YORK", "SINTRA")}),  # KIT SUSPENSIÓN 3 TENSORES
    # Mati, 20/08/2026:
    ("6810", {"agrupaciones": ("RIELES 3EF",)}),                # COBERTOR RIEL: va en 1EF y 3EF
                                                                # (en 1EF ya está por agrupación propia)
    ("6697", {"agrupaciones": ("RIELES 1EF", "RIELES 3EF")}),   # FLORON LINEAL: va en ambos rieles
                                                                # (su agrupación propia es DYNA y ahí queda)
]


def _fijacion(f):
    return next((r["v"] for r in f.get("filas", []) if r["k"] == "Fijación"), "")


def _aplica(f, regla):
    ag = (f.get("agrupacion") or "").upper()
    if regla.get("excepto") and ag.startswith(regla["excepto"]):
        return False
    if "prefijos" in regla:
        return ag.startswith(regla["prefijos"])
    if regla.get("kit_susp") and not f.get("kit_susp"):
        return False
    if regla.get("subcat") and fmt(f.get("subcat")).lower() != regla["subcat"]:
        return False
    if regla.get("fijacion") and regla["fijacion"] not in _fijacion(f).lower():
        return False
    return True


def add_compartidos(fichas):
    extra = []
    for sku, regla in ACC_COMPARTIDOS:
        base = next((f for f in fichas if f.get("sku") == sku or sku in (f.get("skus") or [])), None)
        if base is None:
            print(f"  (aviso) accesorio compartido SKU {sku}: no lo encontré")
            continue
        propia = base.get("agrupacion")
        # Lista explícita de destinos: para accesorios que van a agrupaciones
        # puntuales, sin regla que las adivine.
        if "agrupaciones" in regla:
            existentes = {(f.get("agrupacion") or f.get("titulo") or "") for f in fichas}
            destinos = [a for a in regla["agrupaciones"] if a != propia and a in existentes]
            faltan = [a for a in regla["agrupaciones"] if a not in existentes]
            if faltan:
                print(f"  (aviso) accesorio {sku}: no existe la agrupación {faltan}")
            for a in destinos:
                copia = dict(base); copia["agrupacion"] = a; extra.append(copia)
            print(f"  accesorio compartido «{base['titulo']}» → {len(destinos)} documentos")
            continue

        destinos, vistas = [], set()
        for f in fichas:
            a = f.get("agrupacion") or f.get("titulo") or ""
            if a and a != propia and a not in vistas and _aplica(f, regla):
                vistas.add(a)
                destinos.append(a)
        for a in destinos:
            copia = dict(base)
            copia["agrupacion"] = a
            extra.append(copia)
        print(f"  accesorio compartido «{base['titulo']}» → {len(destinos)} documentos")
    return fichas + extra


def acc_lineas(f):
    """Una línea por SKU: 'SKU 6645 - HOUSING 1EF 1MT BLANCO'."""
    if f.get("_lineas"):               # unido por largo: están los SKU de todos los largos
        return [{"sku": l["sku"], "nombre": l["nombre"]} for l in f["_lineas"]]
    cols = f.get("colores") or []
    if len(cols) > 1:
        return [{"sku": c["sku"], "nombre": f"{f['titulo']} {color_short(c['nombre']).upper()}".strip()}
                for c in cols if c.get("sku")]
    return [{"sku": f["sku"], "nombre": f["titulo"]}]


def build_acc_page(ag, accs):
    vert = next((a.get("vertical") for a in accs if a.get("vertical")), "")
    return {
        "tipo": "accesorios",
        "sku": "",
        "skus": [l["sku"] for a in accs for l in acc_lineas(a)],
        "titulo": ag,
        "agrupacion": ag,
        "linea": (f"{vert} | ACCESORIOS" if vert else "ACCESORIOS").upper(),
        "items": [it for a in accs for it in acc_items(a)],
        "filas": [], "colores": [], "assets": {},
    }


def acc_items(a):
    """Un recuadro por color cuando cada color tiene su foto (Dai, 03/12/2026: el kit blanco y
    el negro se muestran los dos). Si hay una sola foto, un recuadro con todos los SKU."""
    lineas = acc_lineas(a)
    fc = a.get("fotos_color") or []
    if len(fc) > 1:
        if a.get("_lineas"):
            # varios largos: cada foto de color lleva los SKU de ese color en todos los largos
            color_de = {str(l["sku"]): l["color"] for l in a["_lineas"]}
            return [{"foto_url": x["foto_url"],
                     "lineas": [l for l in lineas if color_de[str(l["sku"])] == color_de.get(str(x["sku"]))]}
                    for x in fc]
        por_sku = {str(l["sku"]): l for l in lineas}
        items = [{"foto_url": x["foto_url"], "lineas": [por_sku[x["sku"]]]} for x in fc if x["sku"] in por_sku]
        resto = [l for l in lineas if str(l["sku"]) not in {x["sku"] for x in fc}]
        if resto:
            items.append({"foto_url": a.get("foto_url") or "", "lineas": resto})
        return items
    return [{"foto_url": a.get("foto_url") or "", "lineas": lineas}]


# Mismo producto en otro largo = misma hoja (Dai, 02/12/2026: "los rieles de 1/2/3 metros,
# polar, etc., todo lo que solo cambia la medida pero la tabla es igual va en una misma hoja").
# Se unen las hojas de un documento cuyo título es igual sacando el largo ("3MTS", "2M", "1MT")
# y cuyas especificaciones son iguales salvo SKU, color, dimensión y medida. SKU y dimensión
# se muestran por largo; los colores se suman.
_LARGO_RE = re.compile(r"\s*\b(\d+(?:[.,]\d+)?)\s*(MTS?|M|CM)\b", re.I)
_VARIA_X_LARGO = ("SKU", "Dimensión producto", "Medida", "Color producto")
# En las fichas propias (tiras) la potencia también cambia con el largo: se muestra por largo.
_DATOS_X_LARGO = ("Potencia", "Potencia real", "Flujo lumínico", "Eficacia lumínica")


# Accesorios que ADEMÁS de figurar en la grilla de su documento llevan ficha propia, por pedido
# expreso (Dai, 23/12/2026: la tira TERRA LED necesita consumo, tensión, CRI, etc. para poder
# dimensionar el driver). Clave = SKU → documento nuevo.
FICHA_PROPIA = {"7632": "TERRA LED", "7633": "TERRA LED"}
# Filas que no están en Base. Montaje y conexión salen del "Manual de instalación Terra Track"
# (pasos 7 y 8); el driver es el 7636 del mismo sistema (salida 48Vdc).
FILAS_PROPIAS = {
    "TERRA LED": [
        ("Montaje", "A presión, en la ranura del riel TERRA TRACK"),
        ("Driver compatible", "TERRA DRIVE 200W (SKU 7636)"),
    ],
}
NOTAS_PROPIAS = {
    "TERRA LED": ["Los pines del driver y de las luminarias se conectan sobre la tira TERRA FLEX, "
                  "nunca sobre la tira TERRA LED."],
}


def add_fichas_propias(fichas, potencia_real):
    """Suma una copia del accesorio como documento propio; el original sigue en su grilla."""
    extra = []
    for f in fichas:
        doc = FICHA_PROPIA.get(str(f.get("sku")))
        if not doc or f.get("agrupacion") == doc:
            continue
        copia = dict(f)
        copia["agrupacion"] = doc
        filas = []
        for r in f.get("filas") or []:
            filas.append(r)
            real = potencia_real.get(str(f.get("sku")))
            if r["k"] == "Potencia" and not EMPTY(real):
                filas.append({"k": "Potencia real", "v": f"{fmt(real)} W"})
            if r["k"] == "Fijación":
                filas += [{"k": k, "v": v} for k, v in FILAS_PROPIAS.get(doc, [])]
        copia["filas"] = filas
        copia["notas"] = list(f.get("notas") or []) + [{"m": "*", "t": t} for t in NOTAS_PROPIAS.get(doc, [])]
        extra.append(copia)
    if extra:
        print(f"  accesorios con ficha propia: {', '.join(sorted({f['agrupacion'] for f in extra}))}")
    return fichas + extra


def _largo(titulo):
    m = _LARGO_RE.search(titulo or "")
    if not m:
        return None, None
    n = float(m.group(1).replace(",", "."))
    unidad = m.group(2).upper()
    metros = n / 100 if unidad == "CM" else n
    base = re.sub(r"\s+", " ", _LARGO_RE.sub("", titulo, count=1)).strip()
    etiqueta = (f"{n:g} cm" if unidad == "CM" else f"{n:g} m").replace(".", ",")
    return base, (metros, etiqueta)


def unir_por_medida(fichas):
    grupos, orden = {}, []
    for i, f in enumerate(fichas):
        if f.get("tipo"):
            continue
        base, largo = _largo(f.get("titulo"))
        if not base:
            continue
        varia = _VARIA_X_LARGO + (_DATOS_X_LARGO if f.get("agrupacion") in FICHA_PROPIA.values() else ())
        firma = tuple((r["k"], r["v"]) for r in f.get("filas") or [] if r["k"] not in varia)
        k = (f.get("agrupacion") or "", base, firma)
        grupos.setdefault(k, []).append((i, largo, f))
    quitar, unidas = set(), []
    for (ag, base, _), fs in grupos.items():
        if len(fs) < 2:
            continue
        fs.sort(key=lambda x: x[1][0])
        prim = fs[0][2]
        filas = []
        for r in prim.get("filas") or []:
            k = r["k"]
            if k == "SKU":
                for _, (_, et), f in fs:
                    v = next((x["v"] for x in f["filas"] if x["k"] == "SKU"), "")
                    filas.append({"k": f"SKU {et}", "v": v})
            elif k == "Color producto":
                vistos = []
                for _, _, f in fs:
                    for c in f.get("colores") or []:
                        if c["nombre"] not in vistos:
                            vistos.append(c["nombre"])
                filas.append({"k": k, "v": " | ".join(vistos)})
            elif k == "Dimensión producto" or (k in _DATOS_X_LARGO and ag in FICHA_PROPIA.values()):
                filas.append({"k": k, "v": " | ".join(
                    f"{et}: {next((x['v'] for x in f['filas'] if x['k'] == k), '—')}" for _, (_, et), f in fs)})
            elif k == "Medida":
                continue
            else:
                filas.append(r)
        colores, vistos = [], set()
        for _, _, f in fs:
            for c in f.get("colores") or []:
                if c["nombre"] not in vistos:
                    vistos.add(c["nombre"]); colores.append(c)
        nueva = dict(prim)
        nueva.update({"titulo": base, "filas": filas, "colores": colores,
                      "skus": [s for _, _, f in fs for s in (f.get("skus") or [f.get("sku")])],
                      # Para la grilla de accesorios: un renglón por SKU, con su largo y color. Sin
                      # esto solo salía el primer largo (TERRA FLEX mostraba 7634 y no 7635).
                      "_lineas": [{**l, "color": next((c["nombre"] for c in f.get("colores") or []
                                                       if str(c.get("sku")) == str(l["sku"])), "")}
                                  for _, _, f in fs for l in acc_lineas(f)]})
        fichas[fs[0][0]] = nueva
        quitar.update(i for i, _, _ in fs[1:])
        unidas.append(f"{ag}: {base} ({', '.join(et for _, (_, et), _ in fs)})")
    if unidas:
        print(f"  mismo producto en otro largo, en una hoja: {len(unidas)} · " + "; ".join(unidas))
    return [f for i, f in enumerate(fichas) if i not in quitar]


def split_accesorios(fichas):
    tensor = next((f for f in fichas if f.get("sku") == TENSOR_SKU), None)
    resto, pend, orden, fuera_acc = [], {}, [], []
    _acc = lambda f: fmt(f.get("subcat")).lower() == "accesorio"
    con_productos = {(f.get("agrupacion") or f.get("titulo") or "") for f in fichas
                     if not _acc(f) and not f.get("tipo")}
    for f in fichas:
        ag = f.get("agrupacion") or f.get("titulo") or ""
        if tensor is not None and f is tensor:
            # El tensor va en la grilla de RIELES 1EF, RIELES 3EF y DYNA; no tiene ficha propia
            # (Dai, 02/12/2026: "es un accesorio que aplica en más de una ficha").
            continue
        es_acc = (ag.upper().startswith(ACC_GRUPOS) and ag.upper() not in ACC_EXCLUIR
                  and fmt(f.get("subcat")).lower() == "accesorio")
        if _acc(f) and ag.upper() in ACC_SOLO_GRILLA:
            # Los módulos llevan su ficha con tabla; lentes y HONEY van a la grilla de
            # accesorios al final (Dai, 03/12/2026).
            es_acc = not re.search(r"\bM[OÓ]DULO\b", fmt(f.get("titulo")), re.I)
        if (ACC_TODOS and _acc(f) and ag in con_productos and ag.upper() not in ACC_EXCLUIR
                and not ag.upper().startswith(ACC_NO_TOCAR) and not es_union(f)):
            es_acc = True
        if (ag.upper() in ACC_GRILLA_SIN_DIBUJO and fmt(f.get("subcat")).lower() == "accesorio"
                and not (f.get("assets") or {}).get("dibujo_url")):
            es_acc = True
        if es_acc and f.get("discontinuado"):
            # Accesorio dado de baja: no va a la grilla ni tiene ficha propia.
            # Casos reales (21/08/2026): TAPA 3 EF (7233/7234), reemplazada por
            # TAPA 3EF (6590/6591); y ADAPTADOR HEMBRA 1EF (6722/6723),
            # reemplazado por el II (7171/7172).
            fuera_acc.append(ag)
            continue
        if es_acc:
            if ag not in pend:
                pend[ag] = []
                orden.append(ag)
            pend[ag].append(f)
        else:
            resto.append(f)
    for ag in orden:
        accs = pend[ag]
        if ag.upper() in ACC_CON_TENSOR and tensor and tensor not in accs:
            accs = accs + [tensor]
        resto.append(build_acc_page(ag, accs))
    if fuera_acc:
        print(f"  accesorios discontinuados fuera de la grilla: {len(fuera_acc)}")
    return resto, orden


def main():
    wb, hoja = get_workbook()
    ws = wb[hoja]
    headers, blue = {}, set()
    for c in ws[1]:
        if c.value is None:
            continue
        name = str(c.value).strip()
        headers[c.column] = name
        if is_blue(c):
            blue.add(name)
    if not blue:                       # el export de Sheets no trae el color → usar config fija
        blue = set(BLUE_COLS)
        print(f"  (sin color en la fuente → uso las {len(blue)} columnas técnicas por config)")

    load_color_codes(wb)
    COMENTARIOS = load_comentarios(wb)
    MAN = load_manifest()
    _mp = load_manuales_publicos()                     # manuales de la carpeta pública
    MAN["manual_by_sku"] = _mp["by_sku"]
    MAN["manuales_lista"] = _mp["lista"]

    # SKU Padre que faltan en el maestro (rompen la unificación por color → fichas repetidas).
    # Corrección puntual; lo ideal es cargarlos en la planilla y este override sobra.
    PADRE_OVERRIDE = {
        "7251": "7065",   # LAIVA BL 3000K → familia LAIVA 3000K (con 7065/7250)
        "7253": "7252",   # LAIVA II NG 3000K → familia LAIVA II 3000K (con 7252)
    }

    REF, POT_REAL = {}, {}
    _wr = wb["Referencia"]
    _hr = {str(c.value).strip(): c.column for c in _wr[1] if c.value}
    for _r in _wr.iter_rows(min_row=2, values_only=True):
        _sku = fmt(_r[_hr["SKU"] - 1])
        if _sku:
            REF[_sku] = {k: _r[_hr[v] - 1] for k, v in REF_HUB.items()}
            if _sku in FICHA_PROPIA and COL_POTENCIA_REAL in _hr:
                POT_REAL[_sku] = _r[_hr[COL_POTENCIA_REAL] - 1]

    rows = []
    for row in ws.iter_rows(min_row=2):
        obj = {headers[c.column]: c.value for c in row if c.column in headers}
        obj["_links"] = {headers[c.column]: c.hyperlink.target for c in row
                         if c.column in headers and headers[c.column] in COLS_CON_LINK
                         and c.hyperlink and c.hyperlink.target}
        for _n, _v in ALIAS_HUB.items():
            if _v in obj and _n not in obj:
                obj[_n] = obj[_v]
        for _k, _v in REF.get(fmt(obj.get("SKU")), {}).items():
            if not EMPTY(_v):
                obj[_k] = _v
        # descartar filas con SKU inválido/sin asignar (#N/D, #N/A, vacío): generan fichas fantasma
        if EMPTY(obj.get("SKU")):
            continue
        pv = PADRE_OVERRIDE.get(fmt(obj.get("SKU")))
        if pv:
            obj["SKU Padre"] = pv
        # Comentarios del maestro (hoja aparte) → para notas al pie (lentes, etc.)
        # La columna Comentarios de Base (sincronizada del maestro) se guarda aparte: de ahí sale
        # la compatibilidad con el kit de suspensión. "Comentarios" sigue viniendo de la hoja
        # Maestro, que hoy el Hub no trae, para no mover las notas de lentes.
        obj["_coment_base"] = fmt(obj.get("Comentarios"))
        obj["Comentarios"] = COMENTARIOS.get(fmt(obj.get("SKU")), "")
        rows.append(obj)

    # Accesorio MARCO REN SLIM (SKU 7279): todavía no está cargado en BASE ÚNICA, así que lo
    # inyectamos como fila sintética para que salga como hoja de accesorio del documento REN.
    # Datos tomados de la hoja Maestro. La foto va en el set curado (fotos/7279.png).
    # OJO: el marco es sólo para el REN SLIM (30x60), no para los otros REN. La hoja de
    # accesorios lo dice en el nombre ("MARCO REN SLIM"), que es lo que lee quien la mira.
    rows.append({
        "Nombre": "MARCO REN SLIM",
        "SKU": "7279",
        "Vertical": "Interior",
        "Categoría": "De Techo",
        "Subcategoría": "Accesorio",
        "Fijación": "Aplicar",
        "Dimensión producto": "300 x 600 mm",
        "Material": "Aluminio",
        "Color producto": "Blanco Satinado",
        "Garantía": "4 Años",
        "Agrupación de fichas técnicas": "REN",
        "Comentarios": "",
    })

    # Clasificación heredada: las filas hijas dejan Colección/Categoría/Subcategoría/Vertical
    # vacías y la info vive en la fila padre. Sin esto la mayoría de las fichas quedan sin
    # breadcrumb y sin Subcategoría (que es lo que separa Accesorio / Unión / producto).
    CLASIF = ("Colección", "Categoría", "Subcategoría", "Vertical")
    meta = {}
    for o in rows:
        s = fmt(o.get("SKU"))
        if not s or EMPTY(o.get("Categoría")):
            continue
        # la fila "cabecera" (sin SKU Padre) manda sobre las hijas
        if s not in meta or EMPTY(o.get("SKU Padre")):
            meta[s] = {k: o.get(k) for k in CLASIF}
    for o in rows:
        for src in (fmt(o.get("SKU")), fmt(o.get("SKU Padre"))):
            m = meta.get(src)
            if not m:
                continue
            for k in CLASIF:
                if EMPTY(o.get(k)) and not EMPTY(m.get(k)):
                    o[k] = m[k]

    # Filas marcadas "no subir" en la columna SKU Padre del Hub: no llevan ficha (drivers de
    # POCKET y POLAR, POCKET MODULO 2CCT). Pedido de Dai, 26/11/2026: "no hacer ficha POCKET
    # DRIVER" y los drivers de POLAR afuera. La marca vive en el Hub, así que sacarla ahí
    # devuelve la ficha sin tocar código.
    _antes = len(rows)
    rows = [o for o in rows if fmt(o.get("SKU Padre")).strip().lower() != "no subir"]
    if _antes != len(rows):
        print(f"  sin ficha por 'no subir' en SKU Padre: {_antes - len(rows)} fila(s)")

    # Filtro por stock: fuera las filas cuyo SKU no está en el Excel de stock. Va DESPUÉS
    # de heredar la clasificación (la fila padre puede salir y sus hijas la necesitan) y
    # ANTES de agrupar, así una ficha con colores pierde solo la variante que no está.
    STOCK = cargar_stock()
    quitadas = []
    if STOCK is not None:
        def _doc(o):
            ag = fmt(o.get("Agrupación de fichas técnicas"))
            return ag if not EMPTY(ag) and not set(ag) <= {"?"} else fix_roman(strip_color(fmt(o.get("Nombre"))))
        # SKU en Repo: alcanza con que una de sus filas (padre o variante) diga "Repo X"
        en_repo = {fmt(o.get("SKU")) for o in rows
                   if ESTADO_REPO.match(fmt(o.get("Estado")) or fmt(o.get("Situación")))}
        quedan, vistos = [], set()
        for o in rows:
            s = fmt(o.get("SKU"))
            if s in STOCK or s in en_repo:
                quedan.append(o)
            elif s not in vistos:            # la fila padre repite el SKU de su 1ª variante
                vistos.add(s)
                quitadas.append({"sku": s, "nombre": fmt(o.get("Nombre")), "ficha": _doc(o)})
        docs_antes = {_doc(o) for o in rows}
        docs_despues = {_doc(o) for o in quedan}
        fichas_fuera = sorted(d for d in docs_antes - docs_despues if d)
        rows = quedan
        print(f"  filtro de stock: {len(en_repo - STOCK)} SKU en Repo se quedan aunque no estén en el Excel")
        print(f"  filtro de stock: {len(quitadas)} SKU fuera de las fichas (no están en el Excel de stock); "
              f"{len(fichas_fuera)} ficha(s) quedan sin ningún SKU y salen de la plataforma")
        SIN_STOCK_OUT.write_text(json.dumps({
            "skus": sorted(quitadas, key=lambda q: (q["ficha"], q["sku"])),
            "fichas_fuera": fichas_fuera,
        }, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    # dedupe por (SKU, Color): quedarnos con la fila que tenga MÁS datos (padre o hija según el caso)
    def richness(o):
        return sum(1 for k, v in o.items() if not k.startswith("_") and not EMPTY(v))

    def foreign_dib(o):
        # fila con un dibujo "prestado" de otro modelo (su SKU no está en el nombre del archivo).
        # Arrastre del maestro: p.ej. SKU 6122 cargado como 'MATT l NG' con el dibujo del MATT I.
        dib, s = fmt(o.get("Dibujo técnico")), fmt(o.get("SKU"))
        if NO_APLICA(dib):
            return False
        return bool(dib) and bool(s) and s not in dib

    def rank(o):
        return (0 if foreign_dib(o) else 1, richness(o))   # 1º evitar dibujo prestado, 2º más datos

    best = {}
    for o in rows:
        key = (fmt(o.get("SKU")), fmt(o.get("Color producto")))
        if key not in best or rank(o) > rank(best[key]):
            best[key] = o
    uniq = list(best.values())

    # agrupar por (base + firma de specs SIN color) → fusiona variantes de color
    blue_sig = sorted(h for h in blue if h != "Color producto")

    def _celda(o, h):
        """Valor de una spec para comparar. 'N/A' y '-' son los dos "sin dato", pero
        comparados como texto son distintos y partían la ficha en dos hojas (MUST, y
        la mitad de los casos en que una variante de color se carga con otro guion)."""
        v = o.get(h)
        return "" if EMPTY(v) else fmt(v)

    def spec_sig(o):
        return tuple(_celda(o, h) for h in blue_sig)

    # Variantes de color cargadas SIN "SKU Padre": quedaban como hoja aparte del documento
    # en vez de sumarse como una columna de color a la tabla de su hermana (pedido de
    # diseño por los POCKET negros, ago/2026). Si una fila huérfana tiene EXACTAMENTE las
    # mismas specs técnicas que un grupo que sí tiene padre, en el mismo documento y con un
    # color que ese grupo todavía no tiene, es la misma luminaria en otro color: adopta el
    # padre. Los tres filtros juntos son lo que hace segura la regla — hoy alcanza solo a
    # las 24 filas de POCKET, las únicas del maestro en esa situación. Igual el arreglo de
    # fondo es cargar el SKU Padre en la planilla; esto es la red que evita la hoja repetida.
    MIN_SPECS = 8                       # specs casi vacías matchean con cualquiera
    con_padre = {}
    for o in uniq:
        if not EMPTY(o.get("SKU Padre")):
            con_padre.setdefault(spec_sig(o), []).append(o)

    adoptadas = []
    for o in uniq:
        if not EMPTY(o.get("SKU Padre")):
            continue
        sig = spec_sig(o)
        if sum(1 for v in sig if not EMPTY(v)) < MIN_SPECS:
            continue
        ag = fmt(o.get("Agrupación de fichas técnicas"))
        mates = [m for m in con_padre.get(sig, [])
                 if fmt(m.get("Agrupación de fichas técnicas")) == ag]
        padres = {fmt(m.get("SKU Padre")) for m in mates}
        if len(padres) != 1:                                   # ninguno o ambiguo
            continue
        if fmt(o.get("Color producto")) in {fmt(m.get("Color producto")) for m in mates}:
            continue                                           # ese color ya está en el grupo
        o["SKU Padre"] = padres.pop()
        adoptadas.append(fmt(o.get("SKU")))
    if adoptadas:
        print(f"  variantes de color sin SKU Padre unidas a su ficha: {len(adoptadas)} "
              f"({', '.join(adoptadas)})")

    def gkey(o):
        padre = fmt(o.get("SKU Padre"))
        base = padre if not EMPTY(padre) else fmt(o.get("SKU"))
        return (base,) + tuple(_celda(o, h) for h in blue_sig)

    groups, order = {}, []
    for o in uniq:
        k = gkey(o)
        if k not in groups:
            groups[k] = []
            order.append(k)
        groups[k].append(o)

    # Mismo producto en otro color = misma tabla (Dai, 30/11/2026: "si el producto tiene variante en
    # blanco y negro no se hace una ficha por color, sino que se agrupa en la tabla"). Si dos grupos
    # del mismo documento tienen el mismo nombre de producto y colores distintos, van a una sola
    # hoja aunque alguna spec difiera: ese dato se muestra por color ("Negro: … | Blanco: …").
    # Si comparten algún color no se unen (ej. LAIVA 3000K TRIAC y ON/OFF: son productos distintos).
    # Vale también para YORK y SINTRA (Dai, 02/12/2026: el YORK 2700K salía en una hoja por color).
    def _nombre_prod(o):
        return fix_roman(strip_color(fmt(o.get("Nombre"))))

    def _ag_doc(o):
        return fmt(o.get("Agrupación de fichas técnicas"))

    por_prod, unidas = {}, []
    for k in list(order):
        g = groups[k]
        clave = (_ag_doc(g[0]), _nombre_prod(g[0]))
        colores_g = {fmt(o.get("Color producto")) for o in g}
        destino = next((d for d in por_prod.get(clave, [])
                        if not colores_g & {fmt(o.get("Color producto")) for o in groups[d]}), None)
        if destino is None:
            por_prod.setdefault(clave, []).append(k)
            continue
        groups[destino].extend(g)
        del groups[k]
        order.remove(k)
        unidas.append(f"{clave[1]} ({', '.join(fmt(o.get('SKU')) for o in g)})")
    if unidas:
        print(f"  colores del mismo producto unidos en una tabla: {len(unidas)} · " + "; ".join(unidas))

    fichas = [build_ficha(groups[k], blue, MAN) for k in order]

    # Un accesorio que sirve para varias fichas viene en el Maestro con los nombres separados
    # por " | " (o " y " si es accesorio) (ej. NUMA HONEY: "NUMA | NUMA MODULO"; accesorios DYNA: "DYNA | DYNA VACIO").
    # Antes eso armaba un documento nuevo con ese nombre; ahora va a cada documento nombrado
    # (y no a los que no llevan ficha).
    _multi = []
    # Documentos que tienen al menos un producto (no accesorio). Un accesorio compartido va
    # solo a esos: si el producto de una ficha ya no está (discontinuado o sin stock), no se
    # arma un documento con el accesorio solo (Dai, 09/12/2026: "no tiene ficha por sí solo").
    con_prod = {fmt(f.get("agrupacion")).strip().upper() for f in fichas
                if fmt(f.get("subcat")).lower() != "accesorio"}
    sin_prod = []
    for f in fichas:
        ag = f.get("agrupacion") or ""
        # "|" siempre separa; " y " y "," solo en accesorios (Dai, 02/12/2026: "siempre que
        # aparezca más de una ficha y sea un accesorio"), ej. CONTROL BT TUYA: "POLAR y REN".
        sep = r"\s*\|\s*" if fmt(f.get("subcat")).lower() != "accesorio" else r"\s*\|\s*|\s+[yY]\s+|\s*,\s*"
        if len(re.split(sep, ag)) < 2:
            continue
        partes = []
        for a in (x.strip() for x in re.split(sep, ag)):
            if a and a not in partes and a.upper() not in AGRUPACIONES_SIN_FICHA:
                partes.append(a)
        if not partes:
            continue
        if fmt(f.get("subcat")).lower() == "accesorio":
            quedan = [a for a in partes if a.upper() in con_prod]
            fuera = [a for a in partes if a.upper() not in con_prod]
            if fuera and quedan:
                sin_prod.append(f"{f.get('titulo')} ({', '.join(fuera)})")
                partes = quedan
        f["agrupacion"] = partes[0]
        for a in partes[1:]:
            copia = dict(f); copia["agrupacion"] = a; _multi.append(copia)
        print(f"  ficha en varios documentos: {f.get('titulo')} → {', '.join(partes)}")
    if sin_prod:
        print(f"  accesorio no va a fichas sin producto: {len(sin_prod)} · " + "; ".join(sin_prod))
    fichas += _multi
    fichas = add_fichas_propias(fichas, POT_REAL)
    fichas = unir_por_medida(fichas)
    unificadas = sum(1 for f in fichas if len(f.get("colores", [])) > 1)

    # Overrides de documento: re-etiquetan la agrupación DESPUÉS de armar la ficha.
    # Vacío a propósito. Acá vivía {"7215": "REN SLIM"}, que sacaba al REN SLIM del
    # documento REN para poder colgarle su marco. Martina confirmó (21/08/2026) que el
    # REN SLIM va adentro de la ficha de REN, y en BASE ÚNICA su agrupación ya dice "REN".
    # Un override así le gana al dato en silencio: si hace falta uno, que sea temporal
    # y con fecha, o el maestro deja de ser la fuente de verdad.
    AGRUP_DOC = {}
    for f in fichas:
        if f.get("sku") in AGRUP_DOC:
            f["agrupacion"] = AGRUP_DOC[f["sku"]]

    # foto: reusar la URL que el benchmark ya resuelve
    photo = {}
    try:
        bench = json.loads(P.OUT_JSON.read_text())
        for p in bench.get("productos", []):
            photo[str(p.get("sku"))] = p.get("imagen")
    except Exception as e:
        print("  (aviso) no pude leer benchmark_data.json:", e)
    # Fotos corregidas a mano (la del maestro está mal). Ganan sobre todo.
    # 7228 (tensor 7mts) ya está bien en el ZIP actualizado → usa el PNG curado, sin override.
    FOTO_OVERRIDE = {}
    # La foto sale SIEMPRE de la carpeta de diseño en Drive: ficha_fotos.py baja en cada corrida
    # las nuevas o cambiadas a app/assets/ficha/fotos/<SKU>.png. (No se enlaza directo a Drive:
    # lh3.googleusercontent.com responde 429 apenas se piden unas cuantas fotos seguidas.)
    FOTOS_DIR = P.ROOT / "app" / "assets" / "ficha" / "fotos"
    # ?v= cambia cuando cambia la foto en Drive, para que el navegador no muestre la vieja.
    try:
        FOTO_VER = {s: e.get("v", "") for s, e in json.loads(
            (P.ROOT / "pipeline" / "ficha_fotos_estado.json").read_text()).items()}
    except Exception:
        FOTO_VER = {}

    def foto_rel(s):
        """WebP liviana si está (la deja ficha_fotos.py), si no el PNG."""
        ext = "webp" if (FOTOS_DIR / f"{s}.webp").exists() else "png"
        return f"assets/ficha/fotos/{s}.{ext}" + (f"?v={FOTO_VER[s]}" if FOTO_VER.get(s) else "")

    def mejor_foto(f):
        sku = str(f["sku"])
        if sku in FOTO_OVERRIDE:
            return FOTO_OVERRIDE[sku]
        # probar la SKU representativa y luego cualquier variante de color
        for s in [sku] + [str(x) for x in (f.get("skus") or [])]:
            if (FOTOS_DIR / f"{s}.png").exists():   # foto de la carpeta > foto del benchmark
                return foto_rel(s)
        return photo.get(sku)

    # Fotos con mucho aire alrededor del producto: se agrandan dentro del recuadro (la
    # imagen se recorta por el borde del recuadro, no por el producto). Clave = SKU de la
    # foto que usa la hoja. Dai, 26/11/2026: "CATEN agranden la foto del primero", "RISE
    # agrandar foto". Si diseño sube una foto ya encuadrada, sacar la entrada.
    FOTO_ZOOM = {
        "7097": 1.8,   # CATEN 30
        "7442": 1.8,   # CATEN 30 CR 3CCT IP44
        "7701": 2.2,   # RISE
    }

    # Zoom y corrimiento de la foto elegidos en el generador (pipeline/fotos_elegidas.json).
    AJUSTES = {}
    try:
        _el = json.loads((P.ROOT / "pipeline" / "fotos_elegidas.json").read_text())
    except Exception:
        _el = {}
    for _k, _v in _el.items():
        if isinstance(_v, dict):
            _a = {c: round(float(_v[c]), 3) for c in ("zoom", "x", "y") if isinstance(_v.get(c), (int, float))}
            if _v.get("espejo") is True:
                _a["espejo"] = True
            if _a and (_a.get("zoom", 1) != 1 or _a.get("x") or _a.get("y") or _a.get("espejo")):
                AJUSTES[str(_k)] = _a

    def fotos_color(f):
        """Una foto por color (para la hoja de uniones): solo las que están en la carpeta."""
        cols = f.get("colores") or []
        out = []
        for c in cols:
            s = str(c.get("sku") or "")
            if s and (FOTOS_DIR / f"{s}.png").exists():
                out.append({"sku": s, "foto_url": foto_rel(s)})
        return out if len(out) > 1 else []

    con_foto = de_drive = 0
    for f in fichas:
        f["foto_url"] = mejor_foto(f)
        _fc = fotos_color(f)
        if _fc:
            f["fotos_color"] = _fc
        _z = FOTO_ZOOM.get(str(f.get("sku")))
        if _z and f["foto_url"]:
            f["foto_zoom"] = _z
        _aj = AJUSTES.get(str(f.get("sku")))
        if _aj and f["foto_url"]:
            f["foto_ajuste"] = _aj
        if f["foto_url"]:
            con_foto += 1
            de_drive += f["foto_url"].startswith("assets/ficha/fotos/")

    # Fuera las agrupaciones que no llevan ficha. Va ANTES de repartir accesorios
    # para no copiar nada hacia un documento que no va a existir.
    antes = len(fichas)
    fichas = [f for f in fichas
              if (f.get("agrupacion") or f.get("titulo") or "").upper() not in AGRUPACIONES_SIN_FICHA]
    if antes != len(fichas):
        print(f"  sin ficha por decisión de producto: {antes - len(fichas)} hoja(s) "
              f"({', '.join(AGRUPACIONES_SIN_FICHA)})")

    fichas = add_compartidos(fichas)             # accesorios que se repiten en varios documentos
    # kit_susp sólo sirve para decidir el kit compartido: no va a fichas-data.js (si quedara,
    # todas las fichas figurarían "con datos distintos" y se regenerarían todos los PDF).
    fichas = [{k: v for k, v in f.items() if k != "kit_susp"} for f in fichas]
    fichas, acc_ags = split_accesorios(fichas)   # accesorios de Chill/Rieles/Dyna → 1 hoja por documento
    # _lineas solo sirve para armar la grilla: no va a fichas-data.js.
    fichas = [{k: v for k, v in f.items() if k != "_lineas"} for f in fichas]
    if acc_ags:
        print(f"  hojas de accesorios: {', '.join(acc_ags)}")

    # Orden de páginas dentro de los documentos RIELES: primero los RIELES, después las
    # UNIONES y al final la hoja de ACCESORIOS. El resto de los documentos queda igual
    # (rank 0 + orden estable → sin cambios).
    RIELES_RANK = {"riel": 0, "unión": 1, "union": 1}
    _first = {}
    for i, f in enumerate(fichas):
        _first.setdefault(f.get("agrupacion") or f.get("titulo") or "", i)

    # Hojas que van primero dentro de su documento (Dai, 26/11/2026): se busca el patrón en el
    # título y en las filas de la hoja. Las demás quedan abajo, en el orden de siempre.
    PRIMERO = [
        ("CATEN", re.compile(r"\bIP44\b", re.I)),    # primero IP44, abajo IP20
        ("POCKET", re.compile(r"\b2CCT\b", re.I)),   # primero 2CCT, abajo el resto
        ("LAIVA", re.compile(r"\bTRIAC\b", re.I)),   # primero TRIAC, abajo ON/OFF
    ]

    def _primero(ag, f):
        for pref, pat in PRIMERO:
            if ag.upper().startswith(pref):
                txt = " ".join([fmt(f.get("titulo"))] + [fmt(x.get("v")) for x in f.get("filas") or []])
                return 0 if pat.search(txt) else 1
        return 0

    def _page_key(i_f):
        i, f = i_f
        ag = f.get("agrupacion") or f.get("titulo") or ""
        r = RIELES_RANK.get(fmt(f.get("subcat")).lower(), 2) if ag.upper().startswith("RIELES") else 0
        return (_first[ag], _primero(ag, f), r, i)

    fichas = [f for _, f in sorted(enumerate(fichas), key=_page_key)]

    # Pocos accesorios (kit de suspensión, KIT BILUNE…): antes iban en un recuadro en la hoja
    # anterior (Dai, 30/11/2026). Desde el 02/12/2026 van siempre en hoja aparte, para que se
    # vean grandes ("se ven muy pequeños"). 0 = nunca en la hoja anterior.
    MAX_ACC_EN_HOJA = 0
    salida, movidas = [], []
    for f in fichas:
        prev = salida[-1] if salida else None
        if (f.get("tipo") == "accesorios" and len(f.get("items") or []) <= MAX_ACC_EN_HOJA and prev
                and not prev.get("tipo") and (prev.get("agrupacion") or "") == (f.get("agrupacion") or "")
                and not prev.get("acc_mini")):
            prev["acc_mini"] = f["items"]
            prev["skus"] = list(prev.get("skus") or []) + [x for x in f.get("skus") or [] if x not in (prev.get("skus") or [])]
            movidas.append(f.get("agrupacion") or "")
            continue
        salida.append(f)
    fichas = salida
    if movidas:
        print(f"  accesorios en la hoja anterior (sin hoja aparte): {len(movidas)} · {', '.join(movidas)}")

    # Uniones y conectores de a dos por hoja (DUO_DOCS). La hoja doble va donde estaba la
    # primera unión del par; si quedan impares, la última va sola en una hoja doble.
    pares, pendiente, salida = 0, {}, []
    for f in fichas:
        if not es_union(f):
            salida.append(f)
            continue
        ag = f.get("agrupacion") or f.get("titulo") or ""
        if ag in pendiente:
            duo = pendiente[ag]
            duo["fichas"].append(f)
            duo["skus"] = duo["skus"] + list(f.get("skus") or [])
            if len(duo["fichas"]) >= UNIONES_POR_HOJA:
                pendiente.pop(ag)
                pares += 1
        else:
            duo = {"tipo": "duo", "sku": f.get("sku", ""), "skus": list(f.get("skus") or []),
                   "titulo": f.get("titulo", ""), "agrupacion": ag, "linea": f.get("linea", ""),
                   "subcat": f.get("subcat", ""), "vertical": f.get("vertical", ""),
                   "foto_url": f.get("foto_url", ""), "fichas": [f],
                   "filas": [], "colores": [], "assets": {}}
            pendiente[ag] = duo
            salida.append(duo)
    fichas = salida
    if pares:
        print(f"  uniones y conectores de a {UNIONES_POR_HOJA} por hoja: {pares} hojas completas")

    # Hojas de texto: van al final del documento → se agregan después de ordenar.
    ags = {f.get("agrupacion") or f.get("titulo") or "" for f in fichas}
    for ag, hoja in HOJAS_FINALES.items():
        if ag not in ags:
            print(f"  (aviso) hoja final de {ag}: el documento no existe, no se agrega")
            continue
        fichas.append({**hoja, "sku": "", "skus": [], "agrupacion": ag,
                       "filas": [], "colores": [], "assets": {}})

    # Lo que el Hub nombra y no está en la carpeta de Drive: la ficha sale sin ese botón.
    # Antes pasaba en silencio; así queda en el log de actualizar_fichas.sh.
    if SIN_RESOLVER:
        por_archivo = {}
        for s, tipo, nombre in SIN_RESOLVER:
            por_archivo.setdefault((tipo, nombre), set()).add(s)
        print(f"  (aviso) {len(por_archivo)} archivo(s) que el Hub nombra y NO están en la "
              f"carpeta de Drive → esas fichas salen sin el botón:")
        for (tipo, nombre), skus in sorted(por_archivo.items()):
            print(f"      {tipo}: {nombre}  (SKU {', '.join(sorted(skus)[:6])})")

    print(f"  assets resueltos: {RESUELTOS['link']} por el link del Hub · "
          f"{RESUELTOS['nombre']} por nombre en la carpeta · {RESUELTOS['sku']} por SKU")

    OUT.write_text("window.FICHAS = " + json.dumps(fichas, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"✓ fichas.js: {len(fichas)} fichas ({unificadas} unificadas por color) · {len(blue)} columnas azules · foto resuelta en {con_foto} ({de_drive} de la carpeta de fotos de Drive)")
    print(f"  → {OUT}")

    # Corriendo solo (sin nadie mirando el log), publicar desde el xlsx local
    # sería peor que no publicar: quedarían fichas viejas sin que nadie se
    # entere. El código de salida 2 le avisa a actualizar_fichas.sh que NO siga.
    if USO_FALLBACK:
        print("\n⛔ Se generó desde el xlsx LOCAL, no desde la planilla. NO publicar.")
        raise SystemExit(2)
    # Sin el Excel de stock las fichas volverían a traer los productos que no están en
    # stock: mejor no publicar ese día que publicarlos y sacarlos al siguiente.
    if STOCK_FALLO:
        print(f"\n⛔ Filtro de stock: {STOCK_FALLO}. NO publicar.")
        raise SystemExit(3)


if __name__ == "__main__":
    main()
