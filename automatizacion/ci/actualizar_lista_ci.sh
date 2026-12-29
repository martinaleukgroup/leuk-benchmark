#!/bin/bash
# ============================================================
# actualizar_lista_ci.sh — actualización diaria del Generador de Lista de Precios
# ============================================================
# Mismo esquema que actualizar_fichas_ci.sh:
#   1. Lee el HUB y las fotos del Drive (lista_precios.py) y rehace lista-precios/datos/tecnico.json
#   2. En modo real: commitea y publica en GitHub Pages, solo si algo cambió
#
# Variables:
#   MODO             prueba (default) | real
#   PERMITIR_CAIDA   true = acepta que desaparezcan más de 5% de los SKU o datos del HUB
#   SALIDA           carpeta donde quedan el log y el informe
#
# FRENOS: HUB o Drive ilegibles, caída de más de 5%, sin cambios → no publica.
# No maneja precios: son privados (ver lista-precios/README.md).
# ============================================================
set -u
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
MODO="${MODO:-prueba}"
SALIDA="${SALIDA:-$REPO/salida}"
DATO=lista-precios/datos/tecnico.json
mkdir -p "$SALIDA"
LOG="$SALIDA/actualizar_lista.log"
log() { echo "[$(TZ=America/Buenos_Aires date '+%d/%m/%Y %H:%M:%S')] $*" | tee -a "$LOG"; }
resumen() { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "$*" >> "$GITHUB_STEP_SUMMARY"; true; }

# Una línea como anotación: la lee la plataforma (función fichas-github, flujo «lista»).
RES=""; PLAT="sin terminar"
anotar() { echo "::notice title=Resumen lista::modo $MODO${RES:+ · $RES} · lista: $PLAT"; }
trap anotar EXIT

ROOT="${RUNNER_TEMP:-/tmp}/leuk-root-lista"
rm -rf "$ROOT"; mkdir -p "$ROOT"
ln -s "$REPO" "$ROOT/app"
ln -s "$REPO/plataforma/pipeline" "$ROOT/pipeline"
export LEUK_ROOT="$ROOT"
cd "$REPO" || exit 1

log "──────── arranca (modo $MODO) ────────"
resumen "## Lista de precios · modo **$MODO**"
EXTRA=""; [ "${PERMITIR_CAIDA:-false}" = "true" ] && EXTRA="--permitir-caida"
python3 automatizacion/ci/lista_precios.py --informe "$SALIDA/informe_lista.json" $EXTRA 2>&1 | tee -a "$LOG"
CODIGO=${PIPESTATUS[0]}

# Resumen legible de la corrida.
[ -f "$SALIDA/informe_lista.json" ] && python3 - "$SALIDA/informe_lista.json" "${GITHUB_STEP_SUMMARY:-/dev/null}" <<'PY'
import json, sys
d = json.load(open(sys.argv[1], encoding="utf-8"))
celda = lambda v: str(v or "—").replace("|", "/").replace("\n", " ")
with open(sys.argv[2], "a", encoding="utf-8") as f:
    if d["error"]:
        f.write(f"\n⛔ {d['error']}. No se publicó nada.\n")
    for a in d["avisos"]:
        f.write(f"\n⚠ {a}\n")
    if d["cambios"]:
        f.write(f"\n<details><summary>{len(d['cambios'])} datos técnicos</summary>\n\n| SKU | Dato | Antes | Ahora |\n|---|---|---|---|\n")
        f.writelines("| " + " | ".join(map(celda, c)) + " |\n" for c in d["cambios"][:500])
        f.write("\n</details>\n")
    if d["fotos"]:
        f.write(f"\n{len(d['fotos'])} SKU con fotos nuevas o cambiadas: {', '.join(d['fotos'][:200])}\n")
PY
if [ "$CODIGO" -ne 0 ]; then
  PLAT="⛔ $(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["error"])' "$SALIDA/informe_lista.json" 2>/dev/null || echo "falló, ver el log")"
  git checkout -- "$DATO" 2>/dev/null
  exit 1
fi
RES=$(python3 -c 'import json,sys;d=json.load(open(sys.argv[1]));print(len(d["cambios"]),"datos técnicos ·",len(d["fotos"]),"SKU con fotos cambiadas")' "$SALIDA/informe_lista.json")

if git diff --quiet -- "$DATO"; then
  log "· sin cambios"; PLAT="sin cambios"; resumen "Sin cambios."
  exit 0
fi
if [ "$MODO" != "real" ]; then
  log "· modo prueba: hay cambios, no se publican"; PLAT="con cambios, no publicada (prueba)"
  resumen "Hay cambios, **no publicados** (modo prueba)."
  git checkout -- "$DATO"
  exit 0
fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add "$DATO"
git commit -q -m "Lista de precios: HUB y fotos al día (automático, GitHub Actions)"
OK=0
for intento in 1 2 3; do
  git pull -q --rebase --autostash origin main && git push -q origin HEAD:main && { OK=1; break; }
  log "⚠ push falló (intento $intento)"
  sleep 10
done
[ "$OK" = 1 ] || { PLAT="⛔ no se pudo publicar"; resumen "⛔ No se pudo publicar (push)."; exit 1; }
if gh workflow run pages.yml --ref main >>"$LOG" 2>&1; then
  log "✓ publicación pedida"; PLAT="publicada"; resumen "Lista: **publicada**."
else
  log "⚠ correr 'Deploy static site to Pages' a mano"; PLAT="⚠ subida, falta publicar Pages"; resumen "⚠ Subido, pero no se pudo disparar Pages."
fi
