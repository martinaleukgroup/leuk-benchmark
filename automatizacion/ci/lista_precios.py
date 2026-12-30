#!/usr/bin/env python3
"""
lista_precios.py — rehace lista-precios/datos/tecnico.json (Generador de Lista de Precios).

Lee, sin contraseña:
  · el HUB de Marketing (hoja Base): los datos técnicos por SKU
  · la carpeta «Productos Leuk: Recursos Técnicos y Visuales» del Drive: qué fotos hay

NO lee ni escribe precios, estados ni condiciones: eso es privado y vive en Supabase
(ver lista-precios/README.md). Este repo es público.

Escribe un informe (--informe) con lo que cambió, y termina con:
  0 = listo (haya o no cambios)   1 = no se pudo leer una fuente   2 = saltó un freno
"""
import argparse
import csv
import io
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import requests

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "plataforma" / "pipeline"))
import ficha_fotos as FF  # noqa: E402  (lector de carpetas públicas de Drive)

DATOS = REPO / "lista-precios" / "datos"
HUB_ID = "1r38Tdw8MlNbxQcgiI-dM79yOMINohAwEYKcTAsQnBBg"
HUB_GID = "838493439"          # hoja «Base»
FOTOS_ID = "1EeWcZw0jQDyfpOX_cLQWfxZhfin_aDT_"
CAMPOS = ["Fuente Lumínica", "Potencia", "Alimentación", "Flujo lumínico", "Ángulo de apertura",
          "Temperatura color", "Índice de reproducción cromatica", "Índice de protección", "Control",
          "Dimensión producto", "Materialidad", "Difusor", "UGR"]
SIN_DATO = re.compile(r"^(n/?a|-|—|\?+|s/d|no aplica|no hay dato)$", re.I)
CAIDA = 0.95


class Corte(Exception):
    """No se pudo leer una fuente: no se publica nada."""


def limpio(v):
    v = str(v or "").strip()
    return "" if SIN_DATO.match(v) else v


# ── HUB ──────────────────────────────────────────────────────────────
def leer_hub():
    """{sku: [fila, ...]} con los valores tal como se ven en la planilla."""
    url = f"https://docs.google.com/spreadsheets/d/{HUB_ID}/export?format=csv&gid={HUB_GID}"
    error = None
    for i in range(3):
        try:
            r = requests.get(url, timeout=90)
            r.raise_for_status()
            r.encoding = "utf-8"
            if r.text.lstrip().startswith("<"):
                raise RuntimeError("no está compartido por enlace")
            filas = list(csv.reader(io.StringIO(r.text)))
            enc = [x.strip() for x in filas[0]]
            faltan = [c for c in ["SKU", "Colección"] + CAMPOS if c not in enc]
            if faltan:
                raise Corte("al HUB le faltan columnas: " + ", ".join(faltan))
            out = {}
            for f in filas[1:]:
                d = dict(zip(enc, f))
                sku = d.get("SKU", "").strip()
                if re.fullmatch(r"\d{4}", sku):
                    out.setdefault(sku, []).append(d)
            return out
        except Corte:
            raise
        except Exception as e:  # noqa: BLE001  (red: se reintenta)
            error = e
            time.sleep(5 * (i + 1))
    raise Corte(f"no se pudo leer el HUB ({error})")


def tecnica(hub, previo, skus):
    """Datos técnicos por SKU. Lo que no sale del HUB se conserva, y un SKU que no está en el
    HUB queda como estaba. La potencia y el driver del Maestro los suma la app (es privado)."""
    out = {}
    for s in sorted(skus):
        prev = previo.get(s, {})
        o = {k: v for k, v in prev.items() if k not in CAMPOS}
        for c in CAMPOS:
            if s in hub:
                vals = [v for v in (limpio(f.get(c)) for f in hub[s]) if v]
                if vals:
                    o[c] = vals[-1]
            elif prev.get(c):
                o[c] = prev[c]
        out[s] = o
    return out


def skus_catalogo(cat):
    s = set()
    for f in cat["fichas"]:
        for p in f.get("productos") or []:
            s.update(str(k) for k in p.get("skus") or [])
            s.update(str(x["sku"]) for x in (p.get("variantes") or {}).get("filas") or [] if x.get("sku"))
        s.update(str(a["sku"]) for a in f.get("accesorios") or [] if a.get("sku"))
    return s


# ── fotos ────────────────────────────────────────────────────────────
def listar_fotos(tope_seg=900):
    """({nombre: [id, ...]}, carpetas sin leer). Recorre todo el árbol, con reintentos."""
    inicio, fotos, fallas, nivel, vistas = time.time(), {}, 0, [FOTOS_ID], set()

    def leer(fid):
        for i in range(3):
            try:
                return FF._entradas(fid)
            except Exception:  # noqa: BLE001
                time.sleep(3 * (i + 1))
        return None

    with ThreadPoolExecutor(max_workers=12) as ex:
        while nivel:
            if time.time() - inicio > tope_seg:
                fallas += len(nivel)
                break
            vistas.update(nivel)
            sig = []
            for ents in ex.map(leer, nivel):
                if ents is None:
                    fallas += 1
                    continue
                for fid, nombre, _mod, carpeta, tipo in ents:
                    if carpeta:
                        if fid not in vistas:
                            sig.append(fid)
                    elif "foto" in nombre.lower() and FF.es_foto(nombre, tipo):
                        fotos.setdefault(nombre, []).append(fid)
            nivel = list(dict.fromkeys(sig))
    return fotos, fallas


def skus_de_nombre(n):
    m = re.match(r"\s*(\d{4}(?:\s*[-_]\s*\d{4})*)", n)
    return re.findall(r"\d{4}", m.group(1)) if m else []


def clave_foto(n):
    """Producto primero, después contexto y detalle; adentro, por número."""
    low = n.lower()
    i = low.find("foto")
    r = low[i + 4:] if i >= 0 else low
    t = 0 if r.startswith("producto") else 1 if r.startswith("contexto") else 2 if r.startswith("detalle") else 3
    m = re.match(r"\D*?(\d+)", r)
    return (t, int(m.group(1)) if m else -1, low, n)


def es_producto(n):
    return re.search(r"foto\s*producto", n, re.I) is not None


def cruzar_fotos(vivas, previo, completo):
    """«_alias» son nombres viejos de fotos renombradas: no es un SKU. Sus ids quedan en fotoIds
    (de ahí nunca se borra nada), así lo que el equipo eligió con el nombre viejo sigue andando.
    Si la carpeta se leyó entera, manda lo que hay. Si faltó leer algo, nada se quita."""
    por_sku = {}
    for n in vivas:
        for s in skus_de_nombre(n):
            por_sku.setdefault(s, set()).add(n)
    fotos = dict(previo["fotos"])
    sin_producto = []
    for s, ns in por_sku.items():
        antes = fotos.get(s, [])
        if not completo:
            ns = ns | set(antes)
        lista = sorted(ns, key=clave_foto)
        # Si la foto de producto desapareció, se sigue usando la anterior y se avisa.
        if not any(map(es_producto, lista)) and any(map(es_producto, antes)):
            lista = [n for n in antes if es_producto(n)] + lista
            sin_producto.append(s)
        fotos[s] = lista
    # SKU al que le borraron todas las fotos: queda la anterior, pero se avisa.
    if completo:
        sin_producto += [s for s, ns in fotos.items()
                         if s != "_alias" and s not in por_sku and any(map(es_producto, ns))]
    ids = dict(previo["fotoIds"])
    for n, lista in vivas.items():
        if ids.get(n) not in lista:      # el mismo nombre en dos carpetas: no ir y venir
            ids[n] = sorted(lista)[0]
    return dict(sorted(fotos.items())), dict(sorted(ids.items())), sorted(sin_producto)


# ── principal ────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--informe", default="informe_lista.json")
    ap.add_argument("--permitir-caida", action="store_true")
    a = ap.parse_args()
    destino = DATOS / "tecnico.json"
    previo = json.loads(destino.read_text(encoding="utf-8"))
    catalogo = json.loads((DATOS / "catalogo.json").read_text(encoding="utf-8"))
    informe = {"cambios": [], "fotos": [], "avisos": [], "error": ""}

    def cerrar(codigo, error=""):
        informe["error"] = error
        Path(a.informe).write_text(json.dumps(informe, ensure_ascii=False, indent=1), encoding="utf-8")
        if error:
            print("⛔ " + error)
        return codigo

    try:
        hub = leer_hub()
        vivas, fallas = listar_fotos()
        if not vivas:
            raise Corte("no se pudo leer la carpeta de fotos del Drive")
    except Corte as e:
        return cerrar(1, str(e))
    print(f"HUB: {len(hub)} SKU · Drive: {len(vivas)} fotos ({fallas} carpetas sin leer)")

    skus = set(previo["hubSku"]) | skus_catalogo(catalogo)
    # Freno: SKU de la lista que ayer estaban en el HUB y hoy no.
    antes = set(previo.get("coleccion") or {})
    perdidos = sorted(antes - set(hub))
    if antes and len(antes & set(hub)) < len(antes) * CAIDA and not a.permitir_caida:
        return cerrar(2, f"freno: {len(perdidos)} SKU desaparecieron del HUB (de {len(antes)})")
    if len(hub) < 300:
        return cerrar(2, f"freno: el HUB trae solo {len(hub)} SKU")
    if perdidos:
        informe["avisos"].append("Ya no están en el HUB (se conservan sus datos): " + ", ".join(perdidos))

    if fallas:
        informe["avisos"].append(f"{fallas} carpetas del Drive no se pudieron leer: hoy no se quitan fotos")
    antes_f = {n for s, ns in previo["fotos"].items() if s != "_alias" for n in ns}
    quedan = len(antes_f & set(vivas))
    if not fallas and quedan < len(antes_f) * CAIDA and not a.permitir_caida:
        return cerrar(2, f"freno: faltan {len(antes_f) - quedan} fotos en el Drive (de {len(antes_f)})")
    fotos, ids, sin_producto = cruzar_fotos(vivas, previo, fallas == 0)
    tec = tecnica(hub, previo["hubSku"], skus)

    if sin_producto:
        informe["avisos"].append("Sin foto de producto en el Drive (se usa la anterior): " + ", ".join(sin_producto))
    for s in sorted(tec):
        x, y = previo["hubSku"].get(s, {}), tec[s]
        for c in CAMPOS:
            if x.get(c, "") != y.get(c, ""):
                informe["cambios"].append([s, c, x.get(c, ""), y.get(c, "")])
    informe["fotos"] = [s for s in fotos if fotos[s] != previo["fotos"].get(s)]
    quitados = [c for c in informe["cambios"] if c[2] and not c[3]]
    con_dato = sum(1 for o in previo["hubSku"].values() for c in CAMPOS if o.get(c))
    if len(quitados) > con_dato * (1 - CAIDA) and not a.permitir_caida:
        return cerrar(2, f"freno: se borran {len(quitados)} datos técnicos del HUB")

    nuevo = {"hubSku": tec,
             "coleccion": {s: (hub[s][-1].get("Colección") or "").strip() for s in sorted(hub)},
             "fotos": fotos, "fotoIds": ids, "sinFotoProducto": sin_producto}
    if any(nuevo[k] != previo.get(k) for k in nuevo):
        nuevo = {"fecha": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), **nuevo}
        destino.write_text(json.dumps(nuevo, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"{len(informe['cambios'])} datos técnicos y {len(informe['fotos'])} SKU con fotos cambian")
    return cerrar(0)


if __name__ == "__main__":
    sys.exit(main())
