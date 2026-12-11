"""Suma a plataforma/pipeline/fotos_elegidas.json lo que Dai eligió en el panel de fichas
de la plataforma (foto, zoom, corrimiento, espejo). Llega como JSON en la variable FOTOS:
  {"<SKU de la hoja>": {"id": "<id Drive>" | null, "zoom": 1.3, "x": 0, "y": 0, "espejo": true},
   "<SKU>": null}            ← null = volver a la foto y el encuadre automáticos
Solo cambian los campos que vienen; "id": null vuelve a la foto automática.
Valida todo: lo que no tenga forma correcta se descarta (Dai, 11/12/2026)."""
import json, os, re, sys
from pathlib import Path

ruta = Path(sys.argv[1])
crudo = (os.environ.get("FOTOS") or "").strip()
if not crudo:
    sys.exit(0)
try:
    pedido = json.loads(crudo)
    assert isinstance(pedido, dict) and len(pedido) <= 60
except Exception:
    print("⚠ FOTOS no es un JSON válido: se ignora"); sys.exit(0)
try:
    actual = json.loads(ruta.read_text())
except Exception:
    actual = {}
num = lambda v, lo, hi: isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi
n = 0
for sku, v in pedido.items():
    sku = str(sku).strip()
    if not re.fullmatch(r"[0-9A-Za-z._-]{1,20}", sku):
        continue
    if v is None:
        actual.pop(sku, None); n += 1; continue
    if not isinstance(v, dict):
        continue
    # Se suma a lo que ya había: solo cambian los campos que vienen. "id": null = volver a la
    # foto automática (se mantiene el encuadre).
    nuevo = dict(actual.get(sku) or {})
    if "id" in v:
        if isinstance(v["id"], str) and re.fullmatch(r"[A-Za-z0-9_-]{10,100}", v["id"]):
            nuevo["id"] = v["id"]
        elif v["id"] is None:
            nuevo.pop("id", None)
    if num(v.get("zoom"), 0.3, 5): nuevo["zoom"] = round(float(v["zoom"]), 3)
    for c in ("x", "y"):
        if num(v.get(c), -200, 200): nuevo[c] = round(float(v[c]), 1)
    if "espejo" in v:
        if v["espejo"] is True: nuevo["espejo"] = True
        else: nuevo.pop("espejo", None)
    if not nuevo or (set(nuevo) <= {"zoom", "x", "y"} and nuevo.get("zoom", 1) == 1
                     and not nuevo.get("x") and not nuevo.get("y")):
        actual.pop(sku, None)      # todo en automático: no hace falta anotarlo
    else:
        actual[sku] = nuevo
    n += 1
ruta.write_text(json.dumps(actual, ensure_ascii=False, indent=1) + "\n")
print(f"✓ fotos elegidas en el panel: {n} hoja(s)")
