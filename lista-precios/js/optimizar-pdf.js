/* ── Optimizar PDF para Google Drive (nov 2026) ───────────────────────
   Chrome guarda los saltos internos (índice → hoja, botones entre tablas,
   casita → índice) como «destinos con nombre». Acrobat, el celular y
   WhatsApp los entienden; el visor de Google Drive no. Acá se reescribe cada
   uno como un salto directo a la página («andá a la hoja 34»), que lee
   cualquier visor. Los links a internet (ficha técnica, LDT, CAD, fotos) no
   se tocan. Todo pasa en la computadora: el PDF no sale a ningún lado. */
async function optimizarPDF(bytes) {
  const { PDFDocument, PDFName, PDFDict, PDFArray, PDFString, PDFHexString } = PDFLib;
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const ctx = pdf.context;
  const cat = pdf.catalog;
  const texto = o => (o instanceof PDFName) ? o.decodeText ? o.decodeText() : o.asString().replace(/^\//, '')
    : (o instanceof PDFString || o instanceof PDFHexString) ? o.decodeText() : null;
  const nombre = o => {
    if (o instanceof PDFName) return o.asString().slice(1).replace(/#([0-9A-Fa-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
    if (o instanceof PDFString || o instanceof PDFHexString) return o.decodeText();
    return null;
  };
  // Tabla nombre → destino: /Dests del catálogo (lo que escribe Chrome) y,
  // por si acaso, el árbol /Names /Dests.
  const tabla = new Map();
  const destino = v => {
    v = ctx.lookup(v);
    if (v instanceof PDFDict) v = ctx.lookup(v.get(PDFName.of('D')));
    return v instanceof PDFArray ? v : null;
  };
  const dests = ctx.lookup(cat.get(PDFName.of('Dests')));
  if (dests instanceof PDFDict) {
    dests.entries().forEach(([k, v]) => { const d = destino(v); if (d) tabla.set(nombre(k), d); });
  }
  const recorrer = nodo => {
    nodo = ctx.lookup(nodo);
    if (!(nodo instanceof PDFDict)) return;
    const nombres = ctx.lookup(nodo.get(PDFName.of('Names')));
    if (nombres instanceof PDFArray) {
      for (let i = 0; i + 1 < nombres.size(); i += 2) {
        const d = destino(nombres.get(i + 1));
        if (d) tabla.set(nombre(ctx.lookup(nombres.get(i))), d);
      }
    }
    const hijos = ctx.lookup(nodo.get(PDFName.of('Kids')));
    if (hijos instanceof PDFArray) for (let i = 0; i < hijos.size(); i++) recorrer(hijos.get(i));
  };
  const arbol = ctx.lookup(cat.get(PDFName.of('Names')));
  if (arbol instanceof PDFDict) recorrer(arbol.get(PDFName.of('Dests')));

  let cambiados = 0, sinDestino = 0;
  pdf.getPages().forEach(pg => {
    const annots = ctx.lookup(pg.node.get(PDFName.of('Annots')));
    if (!(annots instanceof PDFArray)) return;
    for (let i = 0; i < annots.size(); i++) {
      const a = ctx.lookup(annots.get(i));
      if (!(a instanceof PDFDict)) continue;
      let d = a.get(PDFName.of('Dest'));
      let accion = ctx.lookup(a.get(PDFName.of('A')));
      if (!d && accion instanceof PDFDict
          && nombre(accion.get(PDFName.of('S'))) === 'GoTo') d = accion.get(PDFName.of('D'));
      d = d && ctx.lookup(d);
      if (!d || d instanceof PDFArray) continue;       // ya es directo, o es un link a internet
      const n = nombre(d);
      const real = n != null ? tabla.get(n) : null;
      if (!real) { sinDestino++; continue; }
      a.delete(PDFName.of('A'));
      a.set(PDFName.of('Dest'), real);
      cambiados++;
    }
  });
  const salida = await pdf.save({ useObjectStreams: true, updateFieldAppearances: false });
  return { salida, cambiados, sinDestino };
}

window.optimizarPDF = optimizarPDF;
