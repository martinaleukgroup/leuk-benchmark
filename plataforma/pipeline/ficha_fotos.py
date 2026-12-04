#!/usr/bin/env python3
"""
ficha_fotos.py — Trae las fotos de producto desde la carpeta de Drive de diseño y las deja
redimensionadas para web en app/assets/ficha/fotos/<SKU>.png. fichas_build.py las usa como
foto principal de cada ficha.

La carpeta es LA fuente de las fotos (pedido de la usuaria, 13/10/2026): lo que se sube o se
reemplaza ahí entra solo. Corre en cada actualizar_fichas.sh y baja SÓLO lo nuevo o cambiado:
compara cada archivo (id + fecha de modificación que muestra Drive) contra lo que bajó la
última vez, anotado en pipeline/ficha_fotos_estado.json.

  · Los archivos se nombran por SKU ("4169FotoProducto0.png", "7279.png"). Si hay varios de la
    misma SKU gana la toma principal; los "detalle" y las "copia" quedan últimos.
  · Los ZIP de la carpeta se ignoran (antes las fotos salían de uno, importado a mano).
  · Se bajan TODAS las SKU de la carpeta, no sólo las del catálogo: el Stock diario también las
    usa (pedido de la usuaria, 16/10/2026: el Stock saca las fotos siempre de esta carpeta).
  · Deja app/assets/ficha/fotos/indice.json = {SKU: versión}: el Stock lo lee para saber qué
    fotos hay y romper la caché cuando una cambia.
  · Una foto que se borra de la carpeta NO se borra de la app.
  · Si Drive no contesta o corta a mitad de camino, lo que falta se baja en la próxima corrida.

Carpeta:  https://drive.google.com/drive/folders/1OmHlMZ4sMK5890tNkRoeMoNZVgU15JLD
Uso:      cd ~/leuk-benchmark/pipeline && python3 ficha_fotos.py        (--todo: vuelve a bajar todas)
"""
import hashlib
import html
import io
import json
import re
import sys
import time
from datetime import date

import requests
from PIL import Image

import paths as P

FOLDER_ID = "1OmHlMZ4sMK5890tNkRoeMoNZVgU15JLD"
# Árbol de productos de diseño (Interior/Exterior/… /<PRODUCTO>/Fotos/…). Desde el 17/11/2026 las
# fotos de los productos Nuevo están ahí, nombradas con varias SKU ("7428-7430FotoProducto0.png").
# Se usan sólo para las SKU que NO tienen foto en la carpeta única de arriba (esa manda).
ARBOL_ID = "1EeWcZw0jQDyfpOX_cLQWfxZhfin_aDT_"
ARBOL_SALTEAR = re.compile(r"^(archivo cad|archivo ldt|ficha t|reemplazad|manual)", re.I)
DEST = P.ROOT / "app" / "assets" / "ficha" / "fotos"
ESTADO = P.ROOT / "pipeline" / "ficha_fotos_estado.json"
MAXW = 900          # ancho máximo para web
# Elección de foto desde el generador (Dai, 03/12/2026: "mirar qué imagen hay en el Drive y
# elegir la que me parezca mejor"). Cada SKU puede tener varias fotos en Drive: todas quedan
# como candidatas, con una miniatura liviana para mirarlas en el generador. Si Dai elige una,
# su id de Drive se anota en ELEGIDAS y esa le gana a la elección automática.
ELEGIDAS = P.ROOT / "pipeline" / "fotos_elegidas.json"     # {SKU: id de Drive}
CAND_DIR = DEST / "cand"                                   # miniaturas <id>.webp
CAND_W = 360
CAND_TOPE = 3000    # miniaturas nuevas por corrida (el resto en la próxima)
CAND_SEG = 480      # y no más de 8 minutos
PAUSA = 1.2         # segundos entre bajadas: Drive frena las ráfagas (cortó a las ~60 seguidas)
ESPERAS = [45, 90, 180]   # si igual frena: esperar y reintentar la misma foto
CORTE_FALLAS = 4    # tantas fotos fallidas seguidas (ya con sus esperas): se sigue en la próxima corrida
MESES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _load_js(path):
    txt = path.read_text()
    return json.loads(txt.split("=", 1)[1].rstrip().rstrip(";"))


def catalog_skus():
    """SKU que necesitan foto: las de las fichas (representativa + variantes) + las de los
    productos del benchmark (data.js). Así el set cubre las dos vistas de la app."""
    skus = set()
    fichas = _load_js(P.ROOT / "app" / "fichas-data.js")
    for f in fichas:
        if f.get("sku"):
            skus.add(str(f["sku"]))
        for s in (f.get("skus") or []):
            skus.add(str(s))
    try:
        bench = _load_js(P.ROOT / "app" / "data.js")
        for p in bench.get("productos", []):
            if p.get("sku"):
                skus.add(str(p["sku"]))
    except Exception as e:
        print("  (aviso) no pude leer data.js del benchmark:", e)
    return skus


# Que un archivo sea foto se decide por el TIPO, no por el nombre (Dai, 04/12/2026: "no solo en el
# nombre te das cuenta que es jpg o png, lo ves en el tipo de imagen"). En Drive hay fotos subidas
# sin extensión ("7509FotoProducto0", tipo image/png). La vista embebida muestra el tipo en el ícono;
# si no lo trae, un archivo sin extensión cuenta como posible foto y la miniatura lo confirma.
EXT_FOTO = (".png", ".jpg", ".jpeg", ".webp")
TIPO_RE = re.compile(r"/type/(image/[\w.+-]+)|\b(image/(?:png|jpe?g|webp))\b")


def es_foto(nombre, tipo=""):
    if tipo:
        return tipo.lower() in ("image/png", "image/jpeg", "image/jpg", "image/webp")
    low = nombre.lower().strip()
    if low.endswith(EXT_FOTO):
        return True
    return not re.search(r"\.[a-z0-9]{2,4}$", low)      # sin extensión: puede ser foto


def _bloques(texto):
    """[(id, href, nombre, modificado, tipo)] de una vista embebida de carpeta."""
    out = []
    for b in texto.split('id="entry-')[1:]:
        m_id = re.match(r"([-\w]{25,})", b)
        m_t = re.search(r'flip-entry-title">([^<]*)<', b)
        if not (m_id and m_t):
            continue
        m_h = re.search(r'href="([^"]*)"', b)
        m_m = re.search(r'flip-entry-last-modified"><div>([^<]*)<', b)
        m_ty = TIPO_RE.search(b)
        tipo = (m_ty.group(1) or m_ty.group(2)) if m_ty else ""
        out.append((m_id.group(1), m_h.group(1) if m_h else "", html.unescape(m_t.group(1)),
                    html.unescape(m_m.group(1)).strip() if m_m else "", tipo))
    return out


def listar(intentos=3):
    """[(id, nombre, modificado)] de la carpeta pública. La vista embebida trae todo en una sola
    página, con la fecha de modificación de cada archivo (gdown la descarta)."""
    url = f"https://drive.google.com/embeddedfolderview?id={FOLDER_ID}"
    for i in range(intentos):
        try:
            r = requests.get(url, timeout=60, headers={"Accept-Language": "en-US"})
            r.raise_for_status()
            out = _bloques(r.text)
            if out:
                return [(fid, n, m, t) for fid, h, n, m, t in out]
            raise RuntimeError("la carpeta vino sin archivos")
        except Exception as e:
            print(f"  ⚠ intento {i+1} falló ({str(e)[:70]}…)", flush=True)
            time.sleep(8 * (i + 1))
    return []


def _entradas(fid):
    """[(id, nombre, modificado, es_carpeta)] de una carpeta pública (vista embebida)."""
    r = requests.get(f"https://drive.google.com/embeddedfolderview?id={fid}", timeout=30,
                     headers={"Accept-Language": "en-US"})
    r.raise_for_status()
    return [(i, n, m, "/folders/" in h, t) for i, h, n, m, t in _bloques(r.text)]


def listar_arbol(hilos=12, tope_seg=900):
    """Fotos de producto del árbol de diseño: archivos dentro de carpetas "Fotos" (a cualquier
    profundidad). Lee las carpetas en paralelo y con un tope de tiempo; si algo falla, devuelve
    lo que alcanzó a leer: nunca corta la corrida."""
    from concurrent.futures import ThreadPoolExecutor, FIRST_COMPLETED, wait
    inicio = time.time()
    fotos, vistas, fallas = [], 0, 0
    with ThreadPoolExecutor(max_workers=hilos) as ex:
        vivos = {ex.submit(_entradas, ARBOL_ID): ("", 0)}
        while vivos:
            listos, _ = wait(vivos, timeout=60, return_when=FIRST_COMPLETED)
            for fut in listos:
                ruta, prof = vivos.pop(fut)
                try:
                    ents = fut.result()
                except Exception:
                    fallas += 1
                    continue
                vistas += 1
                for i, nombre, mod, carpeta, tipo in ents:
                    if carpeta:
                        if prof < 8 and not ARBOL_SALTEAR.match(nombre) and time.time() - inicio < tope_seg:
                            vivos[ex.submit(_entradas, i)] = (f"{ruta}/{nombre}", prof + 1)
                    elif es_foto(nombre, tipo):
                        # cualquier foto del árbol, esté o no en una carpeta "Fotos" (Dai, 04/12/2026)
                        fotos.append((i, nombre, mod, ruta))
            if time.time() - inicio > tope_seg + 120:
                print("  ⚠ árbol de fotos: se pasó del tiempo; sigo con lo leído.", flush=True)
                for f in vivos:
                    f.cancel()
                break
    print(f"  árbol de fotos: {vistas} carpetas ({fallas} sin leer) · {len(fotos)} fotos (png/jpg por tipo)"
          f" · {time.time() - inicio:.0f}s", flush=True)
    return fotos


def skus_del_nombre(low):
    """'7428-7430fotoproducto0.png' → ['7428', '7430']; '4169fotoproducto0.png' → ['4169']."""
    m = re.match(r"(\d{4,}(?:\s*-\s*\d{4,})*)", low)
    return re.findall(r"\d{4,}", m.group(1)) if m else []


def puntaje(low):
    """Cuál elegir cuando hay varias fotos de la misma SKU."""
    if "copia" in low:
        return 0
    if "detalle" in low or "contexto" in low or "ambiente" in low:
        return 1
    if re.fullmatch(r"\d+(\.\w+)?", low) or re.search(r"producto\s*0?(\.\w+)?$", low):
        return 3
    return 2


def firma_fecha(mod):
    """Lo modificado hoy Drive lo muestra como hora ("10:32 AM"): se anota como la fecha de hoy
    para que mañana, cuando pase a mostrar "Oct 13", no parezca un cambio nuevo."""
    if ":" in mod:
        hoy = date.today()
        return f"{MESES[hoy.month - 1]} {hoy.day}"
    return mod


def bajar(fid):
    """Bytes de la imagen. Cuando Drive frena no devuelve un error sino una página HTML: por
    eso se mira el tipo de contenido, y se espera antes de reintentar."""
    url = f"https://drive.usercontent.google.com/download?id={fid}&export=download"
    ultimo = ""
    for espera in [0] + ESPERAS:
        if espera:
            print(f"    Drive frenó ({ultimo}); espero {espera}s…", flush=True)
            time.sleep(espera)
        try:
            r = requests.get(url, timeout=60)
            if r.status_code == 200 and r.headers.get("Content-Type", "").startswith("image/"):
                return r.content
            ultimo = f"{r.status_code} {r.headers.get('Content-Type', '')[:20]}"
            if r.status_code == 404:
                break
        except Exception as e:
            ultimo = str(e)[:40]
    raise RuntimeError(f"Drive no entregó el archivo ({ultimo})")


def quitar_fondo_blanco(im, umbral=18):
    """Fotos con fondo blanco opaco (no PNG transparente): el blanco que toca los bordes
    pasa a transparente, así la foto queda sobre el gris del recuadro como las demás.
    Solo actúa si las cuatro esquinas son blancas y opacas; el blanco del producto que
    no toca el borde se respeta. Devuelve True si cambió algo. (Dai, 26/11/2026: SPY.)"""
    from PIL import ImageDraw
    W, H = im.size
    esquinas = [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)]
    if not all(im.getpixel(p)[3] == 255 and min(im.getpixel(p)[:3]) >= 245 for p in esquinas):
        return False
    marca = (255, 0, 255)
    rgb = im.convert("RGB")
    for p in esquinas:
        if rgb.getpixel(p) != marca:
            ImageDraw.floodfill(rgb, p, marca, thresh=umbral)
    px, a = rgb.load(), im.getchannel("A")
    ap = a.load()
    for y in range(H):
        for x in range(W):
            if px[x, y] == marca:
                ap[x, y] = 0
    im.putalpha(a)
    return True


def versiones_webp():
    """Copia WebP de cada foto (<SKU>.webp, ~5 veces más liviana que el PNG). Las fichas y el
    generador usan la WebP; el PNG queda para el Stock. Se rehace solo si el PNG es más nuevo.
    (Dai, 03/12/2026: "que las imágenes no sean muy pesadas".)"""
    hechas = 0
    for png in DEST.glob("*.png"):
        w = png.with_suffix(".webp")
        if w.exists() and w.stat().st_mtime >= png.stat().st_mtime:
            continue
        try:
            Image.open(png).save(w, "WEBP", quality=82, method=4)
            hechas += 1
        except Exception as ex:
            print(f"  (aviso) webp {png.name}: {str(ex)[:60]}", flush=True)
    if hechas:
        print(f"  fotos WebP nuevas o actualizadas: {hechas}", flush=True)


def candidatas_y_miniaturas(candidatas, elegida, skus):
    """Deja DEST/candidatas.json = {SKU: [{id, nombre, origen, actual}]} para las SKU del catálogo y
    una miniatura WebP liviana (~10 KB) de cada candidata en DEST/cand/<id>.webp. Las miniaturas
    ya bajadas no se vuelven a pedir (el id de Drive cambia si se sube otro archivo)."""
    CAND_DIR.mkdir(parents=True, exist_ok=True)
    out, faltan = {}, []
    for sku in sorted(skus):
        cs = sorted(candidatas.get(sku, []), key=lambda c: (-c["pts"], c["nombre"]))
        if not cs:
            continue
        act = (elegida.get(sku) or {}).get("id")
        out[sku] = [{"id": c["id"], "nombre": c["nombre"], "origen": c["origen"], "actual": c["id"] == act} for c in cs]
        if len(cs) > 1:      # con una sola foto no hay nada que elegir: no hace falta miniatura
            faltan += [c["id"] for c in cs if not (CAND_DIR / f"{c['id']}.webp").exists()
                       and not (CAND_DIR / f"{c['id']}.no").exists()]
    faltan = list(dict.fromkeys(faltan))
    from concurrent.futures import ThreadPoolExecutor
    inicio = time.time()

    def una(fid):
        if time.time() - inicio > CAND_SEG:
            return False
        for intento in range(2):
            try:
                r = requests.get(f"https://drive.google.com/thumbnail?id={fid}&sz=w{CAND_W * 2}", timeout=25,
                                 headers={"User-Agent": "Mozilla/5.0"})
                r.raise_for_status()
                if not r.headers.get("content-type", "").startswith("image/"):
                    (CAND_DIR / f"{fid}.no").write_text("")      # no es una imagen
                    return False
                im = Image.open(io.BytesIO(r.content)).convert("RGBA")
                im.thumbnail((CAND_W, CAND_W), Image.LANCZOS)
                im.save(CAND_DIR / f"{fid}.webp", "WEBP", quality=72, method=4)
                return True
            except Exception:
                time.sleep(2)
        return False

    with ThreadPoolExecutor(max_workers=6) as ex:     # en paralelo: de a una tardaba ~2 s cada miniatura
        bajadas = sum(ex.map(una, faltan[:CAND_TOPE]))
    out = {k: [c for c in v if not (CAND_DIR / f"{c['id']}.no").exists()] for k, v in out.items()}
    out = {k: v for k, v in out.items() if v}
    (DEST / "candidatas.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    varias = sum(1 for v in out.values() if len(v) > 1)
    print(f"  candidatas: {len(out)} SKU con foto · {varias} con más de una · miniaturas nuevas {bajadas}"
          f" · faltan {max(0, len(faltan) - bajadas)}", flush=True)


def guardar(estado):
    ESTADO.write_text(json.dumps(estado, ensure_ascii=False, indent=1, sort_keys=True), encoding="utf-8")
    indice = {sku: e.get("v", "") for sku, e in estado.items() if (DEST / f"{sku}.png").exists()}
    (DEST / "indice.json").write_text(json.dumps(indice, sort_keys=True, separators=(",", ":")), encoding="utf-8")


def main():
    todo = "--todo" in sys.argv
    DEST.mkdir(parents=True, exist_ok=True)
    archivos = listar()
    if not archivos:
        print("⛔ no pude listar la carpeta de fotos. Quedan las que ya estaban.")
        sys.exit(1)

    # una foto por SKU
    elegida, candidatas = {}, {}
    for fid, nombre, mod, tipo in archivos:
        low = nombre.lower()
        m = re.match(r"(\d{3,})", low)
        if not m or not es_foto(nombre, tipo):
            continue
        sku, pts = m.group(1), puntaje(low)
        candidatas.setdefault(sku, []).append({"id": fid, "nombre": nombre, "mod": firma_fecha(mod), "pts": pts, "origen": "carpeta"})
        if sku not in elegida or pts > elegida[sku]["pts"]:
            elegida[sku] = {"id": fid, "nombre": nombre, "mod": firma_fecha(mod), "pts": pts}

    # SKU sin foto en la carpeta única: buscarlas en el árbol de diseño (productos Nuevo).
    extra = {}
    try:
        arbol = listar_arbol()
        # Fotos sin SKU en el nombre: toman las SKU de las otras fotos de la misma carpeta.
        por_carpeta = {}
        for fid, nombre, mod, ruta in arbol:
            por_carpeta.setdefault(ruta, set()).update(skus_del_nombre(nombre.lower()))
        for fid, nombre, mod, ruta in arbol:
            low = nombre.lower()
            pts = puntaje(re.sub(r"^[\d\s-]+", "0", low))
            skus_f = skus_del_nombre(low) or sorted(por_carpeta.get(ruta, ()))
            # la elección automática sigue siendo una foto de producto; las demás quedan como opción
            auto = "fotoproducto" in low.replace(" ", "")
            for sku in skus_f:
                if not any(c["id"] == fid for c in candidatas.get(sku, [])):
                    candidatas.setdefault(sku, []).append({"id": fid, "nombre": nombre, "mod": firma_fecha(mod), "pts": pts, "origen": "arbol"})
                if sku in elegida or not auto:
                    continue
                if sku not in extra or pts > extra[sku]["pts"] or (pts == extra[sku]["pts"] and nombre < extra[sku]["nombre"]):
                    extra[sku] = {"id": fid, "nombre": nombre, "mod": firma_fecha(mod), "pts": pts}
    except Exception as e:
        print(f"  ⚠ árbol de fotos: {str(e)[:80]}. Sigo sólo con la carpeta única.", flush=True)
    if extra:
        print(f"  árbol de fotos: {len(extra)} SKU nuevas con foto (no estaban en la carpeta única)", flush=True)
    elegida.update(extra)

    # La foto que Dai eligió en el generador le gana a la automática.
    try:
        # {SKU: id} o {SKU: {"id": …, "zoom": …, "x": …, "y": …}} (el ajuste lo usa fichas_build.py)
        elegidas = {}
        for k, v in json.loads(ELEGIDAS.read_text()).items():
            fid = v.get("id") if isinstance(v, dict) else v
            if fid:
                elegidas[str(k)] = str(fid)
    except Exception:
        elegidas = {}
    usadas = 0
    for sku, fid in elegidas.items():
        # puede ser una foto de otra SKU de la misma hoja (otro color): se busca en todas
        c = next((c for cs in candidatas.values() for c in cs if c["id"] == fid), None)
        if c:
            elegida[sku] = dict(c)
            usadas += 1
        else:
            print(f"  ⚠ foto elegida para {sku} ya no está en Drive ({fid}); queda la automática", flush=True)
    if elegidas:
        print(f"  fotos elegidas en el generador: {usadas} de {len(elegidas)}", flush=True)

    try:
        estado = json.loads(ESTADO.read_text())
    except Exception:
        estado = {}

    skus = catalog_skus()
    pendientes = []
    for sku in sorted(elegida):
        e, ant = elegida[sku], estado.get(sku) or {}
        if todo or ant.get("id") != e["id"] or ant.get("mod") != e["mod"] or not (DEST / f"{sku}.png").exists():
            pendientes.append(sku)
    print(f"carpeta: {len(archivos)} archivos · {len(elegida)} SKU con foto · a bajar: {len(pendientes)}", flush=True)

    nuevas, cambiadas, seguidas = [], [], 0
    for n, sku in enumerate(pendientes, 1):
        e = elegida[sku]
        existia = (DEST / f"{sku}.png").exists()
        try:
            im = Image.open(io.BytesIO(bajar(e["id"]))).convert("RGBA")
            if im.width > MAXW:
                im = im.resize((MAXW, round(im.height * MAXW / im.width)), Image.LANCZOS)
            if quitar_fondo_blanco(im):
                print(f"  {sku}: fondo blanco quitado", flush=True)
            im.save(DEST / f"{sku}.png", optimize=True)
            estado[sku] = {"id": e["id"], "mod": e["mod"], "nombre": e["nombre"],
                           "v": hashlib.md5(f'{e["id"]}|{e["mod"]}'.encode()).hexdigest()[:6]}
            (cambiadas if existia else nuevas).append(sku)
            seguidas = 0
        except Exception as ex:
            seguidas += 1
            print(f"  (aviso) {sku} «{e['nombre']}»: {' '.join(str(ex).split())[:70]}", flush=True)
            if seguidas >= CORTE_FALLAS:
                print(f"  ⚠ {seguidas} fotos fallidas seguidas: Drive está frenando. Lo que falta queda para la próxima corrida.", flush=True)
                break
        if n % 25 == 0:      # guardar seguido: si se corta, no se vuelve a bajar lo que ya está
            guardar(estado)
            print(f"  … {n}/{len(pendientes)}", flush=True)
        time.sleep(PAUSA)

    guardar(estado)
    versiones_webp()
    candidatas_y_miniaturas(candidatas, elegida, skus)

    faltan = sorted(skus - set(elegida))
    quedan = len(pendientes) - len(nuevas) - len(cambiadas)
    print(f"✓ Fotos: {len(nuevas)} nuevas · {len(cambiadas)} actualizadas · {quedan} sin bajar todavía. "
          f"SKU del catálogo sin foto en la carpeta: {len(faltan)}")
    if nuevas:
        print("  nuevas:", " ".join(nuevas[:40]) + (" …" if len(nuevas) > 40 else ""))
    if cambiadas and len(cambiadas) <= 40:
        print("  actualizadas:", " ".join(cambiadas))
    if faltan:
        print("  faltan en la carpeta:", " ".join(faltan[:40]) + (" …" if len(faltan) > 40 else ""))


if __name__ == "__main__":
    main()
