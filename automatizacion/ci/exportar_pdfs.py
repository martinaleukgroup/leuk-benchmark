#!/usr/bin/env python3
"""
exportar_pdfs.py — Imprime a PDF solo las fichas indicadas, igual que "Imprimir" del
navegador (Chrome headless sobre la misma página de la plataforma).

Uso:
    python3 exportar_pdfs.py --repo <raíz del repo> --lista cambiadas.txt --salida pdfs/

Cada agrupación sale como "Ficha Técnica - <AGRUPACIÓN>.pdf", el nombre que espera el
Proceso 2 (Archivos Drive → Base) para poner el chip en la columna Fichas técnicas.

Basado en plataforma/pipeline/fichas_export_pdf.py (que exporta TODAS a un ZIP en la Mac).
"""
import argparse
import html
import http.client
import http.server
import os
import re
import shutil
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

HARNESS = """<!doctype html><html lang="es"><head><meta charset="utf-8">
<link rel="stylesheet" href="fichas.css"></head>
<body class="fichas-printing"><div id="ficha-stage" class="f-host"></div>
<script src="fichas-data.js"></script><script src="fichas-ui.js"></script>
<script>
  var ag = new URLSearchParams(location.search).get('ag');
  var d = (window._fichasDocs || []).find(function (x) { return x.ag === ag; });
  // Las imágenes de Drive se sirven desde acá (ver Imagenes): Chrome no se las pide a Google.
  var html = d ? d.fichas.map(window._fichaHTML).join('').split('src="https://lh3.googleusercontent.com/').join('src="/_img/') : '';
  // con lista=1 no se carga nada: solo se lee qué imágenes lleva la ficha
  var stage = document.getElementById('ficha-stage');
  if (new URLSearchParams(location.search).get('lista')) stage.innerHTML = '<template>' + html + '</template>';
  else stage.innerHTML = html;
</script></body></html>"""

PORT = 8799


def chrome():
    for c in [os.environ.get("CHROME"), "google-chrome", "google-chrome-stable", "chromium",
              "chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]:
        if c and (Path(c).exists() or shutil.which(c)):
            return c
    return None


def safe(name):
    """Mismo criterio que fichas_export_pdf.py: el nombre del archivo es la agrupación."""
    return (re.sub(r"[^\w\- .]", "_", name).strip() or "ficha")[:80]


# Hoja de producto sin foto: la hoja lleva data-sin-foto; si la foto no cargó, su recuadro
# queda oculto con la clase f-ph.
FOTO_VACIA = re.compile(r'class="f-page[^>]*\bdata-sin-foto\b|class="[^"]*\bf-photo\b[^"]*\bf-ph\b|class="[^"]*\bf-ph\b[^"]*\bf-photo\b')


# Recuadro cuya imagen (foto, dibujo o curva) se pidió y no cargó: lo marca _fichaImgErr.
# Pasaba con los dibujos de POLAR LINE (Google corta con 429 si se piden muchas imágenes
# seguidas) y el PDF salía con el cartel "image" en vez del dibujo.
IMG_ROTA = re.compile(r'class="[^"]*\bf-err\b')


class Imagenes:
    """Baja las imágenes de Drive de a una, las guarda y las reintenta si Google las frena.

    Antes las pedía Chrome, todas juntas y de nuevo en cada intento: en la corrida 148
    (30/12/2026) 29 de 30 fichas se quedaron sin PDF. Así cada imagen se pide una sola vez.
    """
    BASE = "https://lh3.googleusercontent.com/"
    ESPERAS = (5, 15, 30)

    def __init__(self, base=BASE):
        self.base = base
        self.ok = {}          # ruta → (tipo, bytes)
        self.definitivas = set()   # no existen o no son públicas: no se reintentan
        self.codigos = Counter()   # respuestas malas, para el resumen
        self.agotadas = 0

    def _pedir(self, ruta):
        """(resultado, espera pedida por Google)"""
        req = urllib.request.Request(self.base + ruta, headers={"User-Agent": "Mozilla/5.0"})
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                tipo, datos = resp.headers.get_content_type(), resp.read()
            if tipo.startswith("image/") and datos:
                self.ok[ruta] = (tipo, datos)
                return "ok", 0
            self.codigos["no es imagen"] += 1
            return "otro", 0
        except urllib.error.HTTPError as e:
            self.codigos[e.code] += 1
            pedida = e.headers.get("Retry-After") or ""
            return ("no existe" if e.code in (404, 410) else "otro"), int(pedida) if pedida.isdigit() else 0
        except (OSError, http.client.HTTPException) as e:
            self.codigos[type(e).__name__] += 1
            return "otro", 0

    def bajar(self, rutas):
        for ruta in dict.fromkeys(rutas):
            if ruta in self.ok or ruta in self.definitivas:
                continue
            # si ya van varias que no salen ni esperando, no estirar la corrida
            esperas = self.ESPERAS if self.agotadas < 5 else ()
            for espera in (*esperas, None):
                res, pedida = self._pedir(ruta)
                if res == "no existe":
                    self.definitivas.add(ruta)
                if res != "otro":
                    break
                if espera is None:
                    self.agotadas += 1
                else:
                    time.sleep(min(max(espera, pedida), 60))
            time.sleep(0.2)


def imagenes_de(exe, extra, url):
    """Rutas (sin el host) de las imágenes de Drive que lleva la ficha."""
    r = subprocess.run([exe, "--headless=new", "--disable-gpu", *extra, "--virtual-time-budget=5000",
                        "--dump-dom", url + "&lista=1"], capture_output=True, text=True, timeout=120)
    return [html.unescape(x) for x in re.findall(r'src="/_img/([^"]+)"', r.stdout or "")]


def revisar(exe, extra, url, budget=10000):
    """(sin_foto, imagenes_rotas) de la ficha tal como la ve Chrome."""
    r = subprocess.run([exe, "--headless=new", "--disable-gpu", *extra, f"--virtual-time-budget={budget}",
                        "--dump-dom", url], capture_output=True, text=True, timeout=120)
    dom = r.stdout or ""
    return bool(FOTO_VACIA.search(dom)), len(IMG_ROTA.findall(dom))


def sin_foto(exe, extra, url):
    """True si alguna hoja de la ficha quedó sin foto."""
    return revisar(exe, extra, url)[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--lista", required=True)
    ap.add_argument("--salida", required=True)
    a = ap.parse_args()

    repo, out = Path(a.repo), Path(a.salida)
    ags = [l.strip() for l in Path(a.lista).read_text(encoding="utf-8").splitlines() if l.strip()]
    out.mkdir(parents=True, exist_ok=True)
    if not ags:
        print("· no hay fichas para imprimir")
        return
    exe = chrome()
    if not exe:
        print("⛔ no encuentro Chrome; no puedo generar los PDF")
        sys.exit(1)

    (repo / "_export.html").write_text(HARNESS, encoding="utf-8")
    imagenes = Imagenes()
    class Silencioso(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if not self.path.startswith("/_img/"):
                return super().do_GET()
            img = imagenes.ok.get(self.path[len("/_img/"):])
            if not img:
                return self.send_error(404)
            self.send_response(200)
            self.send_header("Content-Type", img[0])
            self.send_header("Content-Length", str(len(img[1])))
            self.end_headers()
            self.wfile.write(img[1])
    handler = lambda *x, **k: Silencioso(*x, directory=str(repo), **k)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    time.sleep(1)

    extra = ["--no-sandbox"] if sys.platform.startswith("linux") else []
    fallidas, pendientes = [], []
    pend = out.parent / "pdfs_pendientes_foto"
    try:
        for i, ag in enumerate(ags, 1):
            destino = out / f"Ficha Técnica - {safe(ag)}.pdf"
            url = f"http://127.0.0.1:{PORT}/_export.html?ag={urllib.parse.quote(ag)}"
            # Si algún dibujo o curva no carga, se espera y se reintenta (hasta 3 veces, con
            # más tiempo cada vez). Si sigue sin cargar, la ficha NO se sube: queda la anterior.
            rotas = 0
            rutas = imagenes_de(exe, extra, url)
            for intento, budget in enumerate((10000, 20000, 30000), 1):
                if intento > 1:
                    time.sleep(15)
                imagenes.bajar(rutas)
                foto_falta, rotas = revisar(exe, extra, url, budget)
                if not rotas or foto_falta:
                    break
                print(f"  … {ag}: {rotas} imagen(es) sin cargar, reintento {intento}")
            subprocess.run([exe, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", *extra,
                            f"--virtual-time-budget={budget}", f"--print-to-pdf={destino}", url],
                           capture_output=True, timeout=120)
            # una ficha vacía (agrupación no encontrada) sale como PDF de ~1 KB
            if not destino.exists() or destino.stat().st_size < 5000:
                fallidas.append(ag)
                destino.unlink(missing_ok=True)
                print(f"  ✗ {ag}: no se pudo generar")
            elif rotas and not foto_falta:
                fallidas.append(ag)
                destino.unlink(missing_ok=True)
                print(f"  ✗ {ag}: {rotas} dibujo(s)/curva(s) no cargaron; no se sube (queda la ficha anterior)")
            elif foto_falta:
                pend.mkdir(parents=True, exist_ok=True)
                destino.replace(pend / destino.name)
                pendientes.append(ag)
                print(f"  ◌ {destino.name}: sin foto de producto → pendiente (no se sube)")
            else:
                print(f"  ✓ {destino.name} ({destino.stat().st_size // 1024} KB)")
    finally:
        httpd.shutdown()
        (repo / "_export.html").unlink(missing_ok=True)

    listos = len(ags) - len(fallidas) - len(pendientes)
    malas = ", ".join(f"{c} ×{n}" for c, n in imagenes.codigos.most_common())
    print(f"· imágenes de Drive bajadas: {len(imagenes.ok)}" + (f" · respuestas malas: {malas}" if malas else ""))
    print(f"→ PDF listos para subir: {listos} · pendientes de foto: {len(pendientes)} · fallidos: {len(fallidas)}")
    (out.parent / "pendientes_foto.txt").write_text("\n".join(pendientes) + ("\n" if pendientes else ""), encoding="utf-8")
    if fallidas:
        (out.parent / "pdf_fallidos.txt").write_text("\n".join(fallidas) + "\n", encoding="utf-8")
        sys.exit(3)


if __name__ == "__main__":
    main()
