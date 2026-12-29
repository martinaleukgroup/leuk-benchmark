/* ═══════════════════════════════════════════════════════════════════
   LEUK · Generador de Lista de Precios — conexión con la plataforma
   ---------------------------------------------------------------------
   Es lo primero que corre. Trae los datos, arma lo que el resto del programa
   espera encontrar (CATALOGO, BASE_MKT, PLANTILLA_INICIAL) y recién ahí carga
   los demás archivos. También es el único que guarda.

   De dónde sale cada cosa:
     · datos/catalogo.json ... PÚBLICO (este repo): familias, orden, dibujos y
                               links de Drive.
     · datos/tecnico.json .... PÚBLICO (este repo): datos técnicos del HUB y
                               fotos. Lo rehace la corrida diaria de GitHub.
     · comercial.json ........ PRIVADO (bucket «datos» de Supabase, carpeta
                               lista-precios/): precios, estados y reemplazos.
     · maestro.json .......... PRIVADO: potencia, marca de driver y material
                               del Maestro (pisan al HUB, como siempre).
     · plantilla.json ........ PRIVADO: la plantilla del equipo.

   REGLA: ningún precio, estado comercial ni condición de venta va al repo,
   ni el id de la planilla de precios (está abierta por enlace).
   Este repositorio se publica en internet.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
'use strict';

const CARPETA = 'lista-precios/';
const N8N_LISTA = 'https://martinaleukgroup.app.n8n.cloud/webhook/leuk-lista-precios';
const GUIONES = ['iconos', 'plantilla', 'paginas', 'indice', 'lista', 'fotos', 'app'];
const V = (document.currentScript.src.match(/\?v=(\d+)/) || ['', '0'])[1];
const ROLES = ['admin', 'lider', 'coordinacion'];      // los mismos que la política del bucket

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const fechaLinda = iso => {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

/* ── sesión: la de la plataforma, que es la página que contiene a esta ── */
const marco = (() => {
  try { return window.parent !== window && window.parent.LEUK_SESION ? window.parent : window; }
  catch (e) { return window; }                          // adentro de otro sitio
})();
const SES = () => marco.LEUK_SESION || null;
// El fetch de la plataforma renueva la sesión si está por vencer.
const pedir = (url, op) => marco.fetch(url, op);
const puedeGuardar = () => { const s = SES(); return !!s && ROLES.includes(s.rol()); };

/* ── almacenamiento privado ─────────────────────────────────────────── */
const urlPriv = n => `${SES().sbUrl}/storage/v1/object/datos/${CARPETA}${n}`;
async function leerPrivado(nombre) {
  const r = await pedir(`${urlPriv(nombre)}?_cb=${Date.now()}`, { headers: SES().head(), cache: 'no-store' });
  if (r.ok) return r.json();
  const t = await r.text().catch(() => '');
  if (r.status === 404 || /not[_ ]?found/i.test(t)) return null;     // todavía no se cargó
  throw new Error(`no se pudo leer ${nombre} (${r.status})`);
}
async function guardarPrivado(nombre, obj) {
  const r = await pedir(urlPriv(nombre), {
    method: 'POST',
    headers: Object.assign({}, SES().head(), { 'Content-Type': 'application/json', 'x-upsert': 'true' }),
    body: JSON.stringify(obj),
  });
  if (r.ok) return;
  if (r.status === 401 || r.status === 403 || /row-level|unauthorized/i.test(await r.text().catch(() => ''))) {
    throw new Error('tu usuario no tiene permiso para guardar (admin, líder o coordinación)');
  }
  throw new Error(`el almacenamiento respondió ${r.status}`);
}

/* ── avisos ─────────────────────────────────────────────────────────── */
const cola = [];
let abierto = false;
function siguiente() {
  if (abierto || !cola.length) return;
  abierto = true;
  const { html, botones, resolver } = cola.shift();
  const m = $('#modal');
  m.querySelector('.nb-cuerpo').innerHTML = html;
  const z = m.querySelector('.nb-btns');
  z.innerHTML = '';
  botones.forEach((b, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'nb-btn' + (i === 0 ? ' pri' : '');
    el.textContent = b.txt;
    el.onclick = async () => {
      if (b.antes) { await b.antes(el); return; }
      cerrarModal(); resolver(b.valor);
    };
    z.appendChild(el);
  });
  m.classList.add('on');
}
function cerrarModal() { $('#modal').classList.remove('on'); abierto = false; setTimeout(siguiente, 30); }
const dialogo = (html, botones) => new Promise(resolver => {
  cola.push({ html, botones: botones || [{ txt: 'Entendido', valor: true }], resolver });
  siguiente();
});
const textoPlano = t => '<pre class="nb-pre">' + esc(t) + '</pre>';
window.alert = msg => { dialogo(textoPlano(msg)); };
window.confirmar = msg => dialogo(textoPlano(msg), [{ txt: 'Sí', valor: true }, { txt: 'Cancelar', valor: false }]);
let relojFlash = null;
function flash(txt, tipo) {
  const f = $('#flash');
  f.textContent = txt;
  f.className = 'on ' + (tipo || '');
  clearTimeout(relojFlash);
  relojFlash = setTimeout(() => { f.className = ''; }, 4200);
}
function descargar(nombre, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ── borrador en este navegador ─────────────────────────────────────── */
const base = new Promise(res => {
  try {
    const r = indexedDB.open('leuk-lista-precios', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
  } catch (e) { res(null); }
});
// Cada usuario tiene su borrador: en una compu compartida no se mezclan.
const claveBorrador = () => 'borrador|' + (SES() ? SES().email() : '');
async function enBase(modo, fn) {
  const d = await base;
  if (!d) throw new Error('sin almacenamiento');
  return new Promise((res, rej) => {
    const t = d.transaction('k', modo), q = fn(t.objectStore('k'));
    t.oncomplete = () => res(q.result);
    t.onerror = t.onabort = () => rej(t.error || new Error('sin espacio'));
  });
}
let equipoBase = '';        // `guardado` de la plantilla del equipo de la que se partió
let sinGuardar = false;     // hay cambios que el equipo no tiene
let avisadoEspacio = false;
function guardarBorrador(archivo) {
  sinGuardar = true;
  pintarEstado();
  enBase('readwrite', s => s.put({ equipoBase, archivo }, claveBorrador()))
    .then(() => { avisadoEspacio = false; })
    .catch(() => {
      if (avisadoEspacio) return;
      avisadoEspacio = true;
      alert('El navegador no pudo guardar el borrador.\n\nTu trabajo sigue en pantalla, pero si cerrás se pierde. '
        + 'Tocá «Guardar para el equipo» o bajá la plantilla (.json) ahora.');
    });
}
const borrarBorrador = () => enBase('readwrite', s => s.delete(claveBorrador())).catch(() => {});

/* ── la plantilla del equipo ────────────────────────────────────────── */
let guardando = false;
async function guardarEquipo() {
  if (guardando) return;
  guardando = true;
  try {
    const actual = await leerPrivado('plantilla.json');
    if (actual && (actual.guardado || '') !== equipoBase) {
      const si = await dialogo('<h3>Hay una versión más nueva del equipo</h3><p>'
        + esc(actual.por || 'Otra persona') + ' guardó la plantilla el ' + esc(fechaLinda(actual.guardado))
        + ', después de que abriste la tuya. Si seguís, la tuya queda como la del equipo y la otra pasa al historial.</p>',
        [{ txt: 'No guardar', valor: false }, { txt: 'Reemplazar por la mía', valor: true }]);
      if (!si) return;
    }
    // La anterior queda en el historial, por si hay que volver atrás.
    if (actual) {
      const sello = String(actual.guardado || new Date().toISOString()).replace(/[:.]/g, '-');
      await guardarPrivado(`historial/plantilla-${sello}.json`, actual);
    }
    const o = window.PLANTILLA.comoArchivo();
    o.guardado = new Date().toISOString();
    o.por = SES().nombre() || '';
    await guardarPrivado('plantilla.json', o);
    equipoBase = o.guardado;
    sinGuardar = false;
    await borrarBorrador();
    pintarEstado();
    flash('✓ Plantilla guardada para el equipo');
  } catch (e) { alert('No se guardó para el equipo: ' + e.message + '\n\nTu borrador sigue en este navegador.'); }
  finally { guardando = false; }
}
async function elegirPlantilla(equipo) {
  equipoBase = (equipo && equipo.guardado) || '';
  let b = null;
  try { b = await enBase('readonly', s => s.get(claveBorrador())); } catch (e) { /* sin borrador */ }
  if (!b || !b.archivo) return equipo;
  if (b.equipoBase === equipoBase) { sinGuardar = true; return b.archivo; }
  const r = await dialogo('<h3>Tenés un borrador sin guardar</h3><p>Es del ' + esc(fechaLinda(b.archivo.guardado))
    + ', pero el equipo guardó una versión más nueva el ' + esc(fechaLinda(equipoBase))
    + (equipo.por ? ' (' + esc(equipo.por) + ')' : '') + '. ¿Con cuál seguís?</p>',
    [{ txt: 'La del equipo', valor: 'equipo' }, { txt: 'Mi borrador', valor: 'mio' }]);
  if (r === 'mio') { equipoBase = b.equipoBase; sinGuardar = true; return b.archivo; }
  descargar('Plantilla Lista Leuk (borrador anterior).json',
    new Blob([JSON.stringify(b.archivo)], { type: 'application/json' }));
  await borrarBorrador();
  return equipo;
}

/* ── armado de los datos ────────────────────────────────────────────── */
let COMERCIAL = null, MAESTRO = null, TECNICO = null;
const pisar = (dest, src) => { Object.keys(dest).forEach(k => delete dest[k]); Object.assign(dest, src); };
const sinDato = v => !v || /^(n\/?a|-|—|\?+|s\/d|no aplica|no hay dato)$/i.test(String(v).trim());
const normW = v => String(v || '').toLowerCase().replace(/\s+/g, '').replace(/w$/, '');

/* Potencia y marca de driver: manda el Maestro. El material sale del Maestro
   solo para los SKU que no están en el HUB. */
function conMaestro(hubSku, enHub) {
  const M = (MAESTRO || {}).skus || {};
  const out = {};
  Object.keys(hubSku).forEach(s => {
    const o = Object.assign({}, hubSku[s]), m = M[s];
    if (m) {
      if (!sinDato(m.pot)) {
        const conW = /w|m[aá]x/i.test(m.pot) ? m.pot : m.pot + ' W';
        if (normW(conW) !== normW(o['Potencia'])) o['Potencia'] = conW;
      }
      if (!sinDato(m.marca)) o['Marca Driver'] = m.marca;
      if (!enHub.has(s) && !sinDato(m.mat)) { o['Materialidad'] = m.mat; delete o['Difusor']; }
    }
    out[s] = o;
  });
  return out;
}
function armarDatos(catalogo) {
  const c = COMERCIAL;
  window.CATALOGO = Object.assign({}, catalogo, {
    hubSku: conMaestro(TECNICO.hubSku, new Set(Object.keys(TECNICO.coleccion || {}))),
    fotos: TECNICO.fotos, fotoIds: TECNICO.fotoIds,
    precios: Object.assign({}, c.precios), estados: Object.assign({}, c.estados),
    reemplazados: c.reemplazados.slice(), reemplazan: c.reemplazan.slice(),
    notasLista: c.notasLista || {}, precioMeta: c.precioMeta || {},
  });
  window.BASE_MKT = c.base;
}
// Recargar es lo más seguro: varios módulos calculan tablas al arrancar.
function recargar() { location.reload(); }

function skusDeFichas(D) {
  const s = new Set();
  (D.fichas || []).forEach(f => {
    (f.productos || []).forEach(p => {
      (p.skus || []).forEach(k => s.add(String(k)));
      ((p.variantes || {}).filas || []).forEach(x => x.sku && s.add(String(x.sku)));
    });
    (f.accesorios || []).forEach(a => a.sku && s.add(String(a.sku)));
  });
  return s;
}

/* Lo que el generador no puede resolver solo y necesita una decisión. */
function pendientes() {
  const D = window.CATALOGO, B = COMERCIAL.base, col = TECNICO.coleccion || {};
  const enFichas = skusDeFichas(D);
  const fuera = /sale de lista|no publicar|componente de kit/i;
  const esperan = COMERCIAL.esperan || {};
  const out = [];
  B.filas.forEach(r => {
    const s = String(r.sku);
    if (fuera.test(r.estado || '') || esperan[s] || enFichas.has(s) || D.estados[s] === 'fuera') return;
    out.push(`SKU ${s} (${r.producto}, ${r.estado}): está en la base de precios pero no tiene familia asignada en el generador.`);
  });
  D.fichas.forEach(f => {
    const suya = String(f.coleccion || '').trim().toLowerCase();
    new Set((f.productos || []).flatMap(p => p.skus || []).map(String)).forEach(s => {
      const h = col[s];
      if (!h || h === '-' || D.estados[s] === 'fuera' || h.toLowerCase() === suya) return;
      out.push(`SKU ${s} (${f.titulo}): en el HUB es de la Colección «${h}» y en el generador está en «${f.coleccion || 'sin colección'}».`);
    });
  });
  (TECNICO.sinFotoProducto || []).forEach(s => out.push(`SKU ${s}: su foto de producto ya no está en la carpeta del Drive (se sigue usando la anterior).`));
  Object.keys(esperan).forEach(s => out.push(`SKU ${s}: en espera (${esperan[s]}).`));
  return [...new Set(out)];
}
function verPendientes() {
  const p = pendientes();
  dialogo('<h3>Pendientes de armado</h3>' + (p.length
    ? '<p>Cosas que el generador no puede resolver solo:</p>' + textoPlano(p.map(x => '· ' + x).join('\n'))
    : '<p>No hay nada pendiente.</p>'),
    [{ txt: 'Cerrar', valor: true }].concat(p.length ? [{ txt: 'Copiar', antes: async el => {
      try { await navigator.clipboard.writeText(p.join('\n')); el.textContent = '✓ Copiado'; }
      catch (e) { el.textContent = 'No se pudo copiar'; }
    } }] : []));
}

/* ── precios y estados ──────────────────────────────────────────────── */
function aNumero(v) {
  if (typeof v === 'number') return v;
  let t = String(v == null ? '' : v).replace(/u\$?[ds]?\$?d?/i, '').replace(/[^\d.,-]/g, '');
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  const n = parseFloat(t);
  return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}
const sinTilde = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
/* Encuentra el renglón de encabezados y las columnas por su nombre. */
function leerFilas(tabla, pedidas) {
  for (let i = 0; i < Math.min(tabla.length, 15); i++) {
    const enc = (tabla[i] || []).map(sinTilde);
    const iSku = enc.indexOf('SKU');
    if (iSku < 0) continue;
    const col = {};
    // Cada dato acepta uno o varios nombres de columna, en orden de preferencia.
    Object.entries(pedidas).forEach(([k, res]) => {
      col[k] = [].concat(res).reduce((v, re) => (v >= 0 ? v : enc.findIndex(x => re.test(x))), -1);
    });
    return { col, filas: tabla.slice(i + 1).map(r => ({ sku: String(r[iSku] == null ? '' : r[iSku]).trim(), r }))
      .filter(x => /^\d{4}$/.test(x.sku)) };
  }
  throw new Error('no encontré la columna SKU');
}
/* La planilla de precios, en vivo. Se pide como <script> porque Google no
   siempre deja leerla con fetch; está compartida por enlace. */
function leerSheet(s) {
  return new Promise((resolve, reject) => {
    const cb = '__leukGviz' + Date.now();
    const tag = document.createElement('script');
    const fin = (err, v) => { clearTimeout(reloj); tag.remove(); delete window[cb]; err ? reject(err) : resolve(v); };
    const reloj = setTimeout(() => fin(new Error('Google no respondió')), 15000);
    window[cb] = x => {
      if (!x || x.status === 'error') return fin(new Error('la planilla no está compartida por enlace'));
      const t = x.table;
      const celda = c => (!c || c.v == null ? '' : typeof c.v === 'number' ? c.v : String(c.v));
      fin(null, [t.cols.map(c => c.label || '')].concat(t.rows.map(f => (f.c || []).map(celda))));
    };
    tag.onerror = () => fin(new Error('sin conexión con Google'));
    // La fila 3 trae los encabezados: arriba van el título y el número de lista.
    tag.src = `https://docs.google.com/spreadsheets/d/${s.id}/gviz/tq?tqx=out:json;responseHandler:${cb}`
      + `&headers=1&range=A3:C&sheet=${encodeURIComponent(s.hoja)}&_=${Date.now()}`;
    document.head.appendChild(tag);
  });
}
const cargarGuion = src => new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = src; s.onload = res; s.onerror = () => rej(new Error('no se pudo cargar ' + src));
  document.body.appendChild(s);
});
async function leerExcel(file) {
  if (!window.XLSX) await cargarGuion('../vendor/xlsx.full.min.js');
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
  return wb.SheetNames.map(n => window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }));
}
// De un libro con varias hojas, la primera que tenga lo que se busca.
function primeraHoja(hojas, pedidas, obligatorias) {
  for (const h of hojas) {
    try { const x = leerFilas(h, pedidas); if (x.filas.length && obligatorias.every(k => x.col[k] >= 0)) return x; }
    catch (e) { /* otra hoja */ }
  }
  throw new Error('no encontré una hoja con las columnas SKU y ' + obligatorias.join(', '));
}

/* El estado que imprime la lista, a partir del texto de la base de Marketing. */
function estadoDeBase(txt, previo) {
  const t = String(txt || '').toLowerCase();
  if (/sale de lista|no publicar/.test(t)) return 'fuera';
  if (/^nuevo|^preventa|componente de kit/.test(t)) return 'nuevo';
  if (/^reemplazado/.test(t)) return 'salida';
  // «Últimas unidades»: con cartel STOCK FINAL (discontinuo) o sin él (salida).
  if (/^[uú]ltimas unidades/.test(t)) return previo === 'salida' ? 'salida' : 'discontinuo';
  if (/^vigente/.test(t)) return 'activo';
  return null;
}

/* Compara lo nuevo con lo vigente. Un estado cuyo texto no cambió conserva lo
   que el equipo había corregido a mano. No modifica nada: devuelve la propuesta. */
function proponer(nuevas, conEstado, archivo) {
  const c = COMERCIAL;
  const p = JSON.parse(JSON.stringify(c));
  const antes = new Map(c.base.filas.map(f => [String(f.sku), f]));
  const vistos = new Set(), repetidos = [], sinEntender = [], precios = [], estados = [], altas = [];
  const reemp = { reemplazados: new Set(c.reemplazados.map(String)), reemplazan: new Set(c.reemplazan.map(String)) };
  nuevas.forEach(n => {
    if (vistos.has(n.sku)) { repetidos.push(n.sku); return; }
    vistos.add(n.sku);
    const a = antes.get(n.sku), viejo = c.precios[n.sku];
    if (!a && viejo === undefined) altas.push(n);
    // Un SKU que sale de lista no lleva precio aunque la base lo traiga.
    const sale = conEstado && estadoDeBase(n.estado) === 'fuera';
    if (n.precio != null && !sale) {
      if (n.precio !== viejo) precios.push({ sku: n.sku, producto: n.producto || (a || {}).producto || '', antes: viejo, ahora: n.precio });
      p.precios[n.sku] = n.precio;
    }
    if (conEstado && n.estado && (!a || a.estado !== n.estado)) {
      const e = estadoDeBase(n.estado, c.estados[n.sku]);
      if (!e) sinEntender.push(`${n.sku} («${n.estado}»)`);
      else {
        if (e !== c.estados[n.sku]) estados.push({ sku: n.sku, producto: n.producto, antes: c.estados[n.sku], ahora: e });
        p.estados[n.sku] = e;
        if (e === 'fuera') delete p.precios[n.sku];
        const t = n.estado.toLowerCase();
        const marca = (lista, si) => { si ? reemp[lista].add(n.sku) : reemp[lista].delete(n.sku); };
        marca('reemplazados', /^reemplazado/.test(t));
        marca('reemplazan', /^nuevo.*reemplaza/.test(t));
      }
    }
  });
  p.reemplazados = [...reemp.reemplazados]; p.reemplazan = [...reemp.reemplazan];
  const faltan = Object.keys(c.precios).filter(s => !vistos.has(s) && c.estados[s] !== 'fuera');
  if (conEstado) {
    p.base = { archivo, fecha: c.base.fecha, filas: nuevas.filter((n, i) => nuevas.findIndex(x => x.sku === n.sku) === i) };
  } else {
    p.base.filas.forEach(f => { if (p.precios[f.sku] != null) f.precio = p.precios[f.sku]; });
  }
  p.precioMeta = { archivo, total: vistos.size };
  p.actualizado = new Date().toISOString();
  p.por = SES().nombre() || '';
  return { p, precios, estados, altas, faltan, repetidos, sinEntender, total: vistos.size };
}
const tablaHTML = (enc, filas) => '<div class="nb-tabla"><table><tr>' + enc.map(x => '<th>' + esc(x) + '</th>').join('') + '</tr>'
  + filas.map(f => '<tr>' + f.map(x => '<td>' + esc(x == null ? '—' : x) + '</td>').join('') + '</tr>').join('') + '</table></div>';

async function revisarYAplicar(x, origen) {
  const vigentes = Object.keys(COMERCIAL.precios).length;
  const saltos = x.precios.filter(c => c.antes && Math.abs(c.ahora / c.antes - 1) > 0.3);
  // Frenos: los mismos criterios que la corrida de fichas.
  const frenos = [];
  if (x.total < vigentes * 0.7) frenos.push(`Trae ${x.total} SKU y la lista vigente tiene ${vigentes}: parece incompleta.`);
  if (x.repetidos.length) frenos.push(`SKU repetidos (se toma el primero): ${x.repetidos.join(', ')}.`);
  if (saltos.length) frenos.push(`${saltos.length} precios cambian más de 30%: revisalos abajo.`);
  if (x.sinEntender.length) frenos.push(`Estados que no reconozco (queda el anterior): ${x.sinEntender.join(', ')}.`);
  if (!x.precios.length && !x.estados.length && !x.altas.length && !x.sinEntender.length) {
    return dialogo(`<h3>Precios al día</h3><p>${esc(origen)}: ${x.total} SKU leídos, ningún cambio.</p>`);
  }
  const orden = x.precios.slice().sort((a, b) => (saltos.includes(b) - saltos.includes(a)));
  const si = await dialogo(`<h3>Actualizar precios y estados</h3><p>Leído de ${esc(origen)}. Revisá antes de aplicar: queda para todo el equipo.</p>`
    + (frenos.length ? '<div class="nb-freno">' + frenos.map(f => '⚠ ' + esc(f)).join('<br>') + '</div>' : '')
    + `<ul class="nb-res"><li><b>${x.precios.length}</b> precios cambian</li><li><b>${x.estados.length}</b> estados cambian</li>`
    + `<li><b>${x.altas.length}</b> SKU nuevos</li><li><b>${x.faltan.length}</b> SKU de la lista no vinieron (conservan su precio)</li></ul>`
    + (orden.length ? '<details open><summary>Precios</summary>' + tablaHTML(['SKU', 'Producto', 'Antes', 'Ahora'],
        orden.map(c => [c.sku, c.producto, c.antes, c.ahora])) + '</details>' : '')
    + (x.estados.length ? '<details><summary>Estados</summary>' + tablaHTML(['SKU', 'Producto', 'Antes', 'Ahora'],
        x.estados.map(c => [c.sku, c.producto, c.antes, c.ahora])) + '</details>' : '')
    + (x.faltan.length ? '<details><summary>SKU que no vinieron</summary>' + textoPlano(x.faltan.join(', ')) + '</details>' : ''),
    [{ txt: 'Cancelar', valor: false }, { txt: 'Aplicar para el equipo', valor: true }]);
  if (!si) return;
  try {
    // Si otra persona aplicó precios mientras se revisaba, no se le pisa el cambio.
    const actual = await leerPrivado('comercial.json');
    if (actual && actual.actualizado !== COMERCIAL.actualizado) {
      await dialogo('<h3>No se aplicó</h3><p>' + esc(actual.por || 'Otra persona') + ' actualizó los precios mientras revisabas. '
        + 'Se recarga con esa versión: volvé a intentar.</p>');
      return recargar();
    }
    await guardarPrivado(`historial/comercial-${String(COMERCIAL.actualizado || 'inicial').replace(/[:.]/g, '-')}.json`, COMERCIAL);
    await guardarPrivado('comercial.json', x.p);
    await dialogo('<h3>Listo</h3><p>Precios y estados actualizados para el equipo. Se vuelve a armar la lista.</p>');
    recargar();
  } catch (e) { alert('No se aplicó: ' + e.message); }
}
async function preciosDeSheet() {
  try {
    // El id de la planilla es privado: está abierta por enlace y este repo es público.
    const hoja = COMERCIAL.planillaPrecios;
    if (!hoja || !hoja.id) throw new Error('falta el id de la planilla en los datos privados');
    const { col, filas } = leerFilas(await leerSheet(hoja), { producto: /^PRODUCTO/, precio: /^PRECIO/ });
    if (col.precio < 0) throw new Error('no encontré la columna PRECIO');
    const n = filas.map(x => ({ sku: x.sku, producto: String(x.r[col.producto] || ''), precio: aNumero(x.r[col.precio]) }));
    await revisarYAplicar(proponer(n, false, 'Lista de precios Leuk (Google Sheet)'), 'la planilla de precios de Google');
  } catch (e) { alert('No se pudieron leer los precios: ' + e.message); }
}
async function preciosDeExcel(file) {
  try {
    const x = primeraHoja(await leerExcel(file), { producto: /^(PRODUCTO|NOMBRE|DESCRIPCION)/, estado: [/^ESTADO N/, /^ESTADO/],
      linea: /^(LINEA|FAMILIA)/, precio: /^PRECIO/, reemplaza: /^REEMPLAZA/ }, ['precio']);
    const v = (r, k) => (x.col[k] < 0 ? '' : String(r[x.col[k]] == null ? '' : r[x.col[k]]).trim());
    const n = x.filas.map(({ sku, r }) => ({ sku, producto: v(r, 'producto'), estado: v(r, 'estado'),
      linea: v(r, 'linea'), precio: aNumero(r[x.col.precio]), reemplaza: v(r, 'reemplaza') }));
    await revisarYAplicar(proponer(n, x.col.estado >= 0, file.name), '«' + file.name + '»');
  } catch (e) { alert('No se pudo leer el Excel: ' + e.message); }
}
async function maestroDeExcel(file) {
  try {
    const x = primeraHoja(await leerExcel(file), { pot: /^POTENCIA \[W\]/, marca: /^MARCA DRIVER/, mat: /^MATERIAL$/ }, ['pot', 'marca']);
    const skus = {};
    x.filas.forEach(({ sku, r }) => {
      const o = {};
      ['pot', 'marca', 'mat'].forEach(k => { const v = x.col[k] < 0 ? '' : String(r[x.col[k]]).trim(); if (!sinDato(v)) o[k] = v; });
      if (Object.keys(o).length) skus[sku] = o;
    });
    await aplicarMaestro(skus);
  } catch (e) { alert('No se pudo leer el Maestro: ' + e.message); }
}
async function maestroDeN8n() {
  flash('Leyendo el Maestro…');
  try {
    const d = await fnN8n({ accion: 'maestro' });
    const skus = {};
    Object.keys(d.skus).forEach(s => {
      const o = {};
      Object.keys(d.skus[s]).forEach(k => { if (!sinDato(d.skus[s][k])) o[k] = d.skus[s][k]; });
      if (Object.keys(o).length) skus[s] = o;
    });
    await aplicarMaestro(skus);
  } catch (e) { alert('No se pudo leer el Maestro: ' + e.message); }
}
/* Muestra qué cambia y, si se acepta, lo guarda para el equipo. */
async function aplicarMaestro(skus) {
    const total = Object.keys(skus).length, nuevo = { actualizado: new Date().toISOString(), por: SES().nombre() || '', completo: true, skus };
    const previo = MAESTRO, antes = window.CATALOGO.hubSku, enHub = new Set(Object.keys(TECNICO.coleccion || {}));
    MAESTRO = nuevo;
    const despues = conMaestro(TECNICO.hubSku, enHub);
    MAESTRO = previo;
    const cambios = [];
    Object.keys(despues).forEach(s => ['Potencia', 'Marca Driver', 'Materialidad'].forEach(k => {
      if ((antes[s] || {})[k] !== despues[s][k]) cambios.push([s, k, (antes[s] || {})[k], despues[s][k]]);
    }));
    const si = await dialogo('<h3>Actualizar Maestro</h3>'
      + (total < 300 ? `<div class="nb-freno">⚠ Trae solo ${total} SKU: parece incompleto.</div>` : '')
      + `<p>${total} SKU leídos. <b>${cambios.length}</b> datos cambian en la lista.</p>`
      + (cambios.length ? tablaHTML(['SKU', 'Dato', 'Antes', 'Ahora'], cambios) : ''),
      [{ txt: 'Cancelar', valor: false }, { txt: 'Aplicar para el equipo', valor: true }]);
    if (!si) return;
    await guardarPrivado('maestro.json', nuevo);
    recargar();
}

/* ── n8n: Maestro y PDF publicado en Drive ──────────────────────────── */
// Va la sesión del usuario: n8n le pregunta a Supabase qué rol tiene. No hay claves en el código.
async function fnN8n(datos, pdf) {
  await leerPrivado('maestro.json');                     // de paso, renueva la sesión si está por vencer
  const f = new FormData();
  Object.entries(Object.assign({ sesion: SES().token() }, datos)).forEach(([k, v]) => f.append(k, v));
  if (pdf) f.append('pdf', pdf, 'lista.pdf');
  let r;
  try { r = await fetch(N8N_LISTA, { method: 'POST', body: f }); }
  catch (e) { throw new Error('n8n no respondió. Puede que el flujo «Lista de precios → Drive y Maestro» no esté activado.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(d.error || (r.status === 404 ? 'el flujo de n8n no está activado' : 'n8n respondió ' + r.status));
  return d;
}
/* Reemplaza el PDF publicado, con el mismo link. Antes lo optimiza, para que
   los links del índice anden en Drive. */
async function subirPdf(file) {
  const nota = $('.m-pie > .m-nota:last-child');
  try {
    nota.textContent = 'Preparando «' + file.name + '»…';
    const { salida, paginas } = await optimizar(file);
    const mb = n => (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
    const lista = String(COMERCIAL.lista || '').replace(/\D/g, '');
    const { actual } = await fnN8n({ accion: 'revisar', lista });
    nota.textContent = '';
    const si = await dialogo('<h3>Reemplazar el PDF publicado</h3>'
      + (sinGuardar ? '<div class="nb-freno">⚠ Tenés cambios sin guardar para el equipo.</div>' : '')
      + tablaHTML(['', 'Publicado', 'El tuyo'], [
        ['Archivo', actual.nombre, file.name],
        ['Fecha', fechaLinda(actual.modificado), fechaLinda(file.lastModified)],
        ['Peso', mb(actual.mb * 1048576), mb(salida.length)], ['Páginas', '', paginas]])
      + '<p>Los clientes ven el nuevo apenas termina, con el mismo link. El anterior queda en el historial de versiones de Drive.</p>',
      [{ txt: 'Cancelar', valor: false }, { txt: 'Reemplazar en Drive', valor: true }]);
    if (!si) return;
    nota.textContent = 'Subiendo a Drive…';
    const d = await fnN8n({ accion: 'subir', lista, bytes: salida.length, paginas, visto: actual.modificado },
      new Blob([salida], { type: 'application/pdf' }));
    nota.textContent = 'PDF actualizado en Drive.';
    await dialogo('<h3>PDF actualizado en Drive</h3><p>Es el mismo link de siempre: <a href="' + esc(d.link)
      + '" target="_blank" rel="noopener">abrir el PDF</a>.</p>');
  } catch (e) { nota.textContent = ''; alert('No se subió el PDF: ' + e.message); }
}
async function optimizar(file) {
  if (!window.PDFLib) await cargarGuion('vendor/pdf-lib.min.js');
  if (!window.optimizarPDF) await cargarGuion(`js/optimizar-pdf.js?v=${V}`);
  const { salida, cambiados } = await window.optimizarPDF(new Uint8Array(await file.arrayBuffer()));
  const paginas = (await window.PDFLib.PDFDocument.load(salida)).getPageCount();
  return { salida, cambiados, paginas };
}

/* ── HUB y fotos: corrida de GitHub ─────────────────────────────────── */
async function fnGitHub(body) {
  try {
    const r = await pedir(`${SES().sbUrl}/functions/v1/fichas-github`, {
      method: 'POST', headers: SES().head(), body: JSON.stringify(Object.assign({ flujo: 'lista' }, body)) });
    if (r.status === 404) return { error: 'La función fichas-github no está desplegada en Supabase.' };
    return await r.json();
  } catch (e) { return { error: 'No pude hablar con Supabase: ' + e.message }; }
}
let relojGH = null;
async function refrescarGH(corriendo) {
  clearTimeout(relojGH);
  const d = await fnGitHub({ accion: 'estado' });
  const e = $('#gh-estado');
  // La función anterior no conoce «flujo» y contestaría por las fichas.
  if (d.flujo !== 'lista') {
    e.textContent = d.error || 'Falta actualizar la función fichas-github en Supabase.';
    return false;
  }
  const c = d.corrida;
  if (!c) { e.textContent = 'Todavía no corrió ninguna actualización.'; return true; }
  if (c.estado !== 'completed') {
    e.textContent = 'Actualizando HUB y fotos… (tarda unos minutos)';
    relojGH = setTimeout(() => refrescarGH(true), 15000);
    return true;
  }
  e.innerHTML = esc(`Última (${c.origen}) ${fechaLinda(c.fin)}: ${c.resumen || (c.resultado === 'success' ? 'terminó bien' : 'falló')}`)
    + ` <a href="${esc(c.url)}" target="_blank" rel="noopener">ver</a>`;
  if (corriendo && /publicada/.test(c.resumen || '')) flash('Datos nuevos publicados: recargá en un par de minutos para verlos');
  return true;
}
async function actualizarInfo() {
  const modo = await dialogo('<h3>Actualizar HUB y fotos</h3><p>Vuelve a leer el HUB de Marketing y las fotos del Drive. '
    + 'Es lo mismo que corre solo de lunes a viernes a la mañana.</p><p><b>Publicar</b> lo deja para todos. '
    + '<b>Solo probar</b> muestra qué cambiaría, sin tocar nada.</p>',
    [{ txt: 'Publicar', valor: 'real' }, { txt: 'Solo probar', valor: 'prueba' }, { txt: 'Cancelar', valor: false }]);
  if (!modo) return;
  // Primero se confirma que la función ya conoce la lista: la versión vieja
  // ignoraría «flujo» y dispararía la corrida de las fichas.
  if (!(await refrescarGH(false))) return alert($('#gh-estado').textContent);
  const r = await fnGitHub({ accion: 'correr', modo });
  if (r.error) return alert('No arrancó: ' + r.error);
  $('#gh-estado').textContent = 'En marcha…';
  relojGH = setTimeout(() => refrescarGH(true), 8000);
}

/* ── pantalla ───────────────────────────────────────────────────────── */
function sello() {
  const p = COMERCIAL;
  return `${window.CATALOGO.fichas.length} familias · HUB y fotos al ${fechaLinda(TECNICO.fecha)}`
    + ` · precios ${p.lista || ''} al ${fechaLinda(p.actualizado)}`;
}
function pintarEstado() {
  document.querySelectorAll('.estado-equipo').forEach(e => {
    e.textContent = sinGuardar ? '● Cambios sin guardar para el equipo'
      : equipoBase ? 'Al día con el equipo' : '';
    e.classList.toggle('falta', sinGuardar);
  });
}
function portada(html) { $('#carga').hidden = false; $('#carga div').innerHTML = html; }

/* Primera vez: los datos privados se suben una sola vez con el archivo de
   inicio, que no está en el repo. */
function primeraCarga() {
  portada('<h2>Primera carga</h2>' + (puedeGuardar()
    ? '<p>Faltan los datos privados de la lista (precios, estados y plantilla). Elegí el archivo de inicio: '
      + 'se guarda en el almacenamiento privado de la plataforma y no hace falta volver a subirlo.</p>'
      + '<label class="m-btn oscuro">Elegir archivo de inicio (.json)<input type="file" accept=".json" hidden></label><p id="pc"></p>'
    : '<p>Todavía no se cargaron los datos privados de la lista. Lo hace una sola vez alguien con rol admin, líder o coordinación.</p>'));
  const inp = $('#carga input');
  if (inp) inp.addEventListener('change', async () => {
    const f = inp.files[0];
    if (!f) return;
    try {
      const o = JSON.parse(await f.text());
      if (o.tipo !== 'lista-precios-inicio' || !o.comercial || !o.plantilla) throw new Error('no es el archivo de inicio');
      $('#pc').textContent = 'Subiendo…';
      // Lo que ya esté cargado no se pisa.
      for (const n of ['maestro', 'plantilla', 'comercial']) {
        if (o[n] && !(await leerPrivado(n + '.json'))) await guardarPrivado(n + '.json', o[n]);
      }
      recargar();
    } catch (e) { $('#pc').textContent = 'No se pudo cargar: ' + e.message; }
  });
}

window.CONEXION = { guardarBorrador, descargar, sello };

async function arrancar() {
  if (!SES()) {
    return portada('<h2>Lista de Precios</h2><p>El generador se abre desde la plataforma de marketing, con tu usuario.</p>'
      + '<p><a class="m-btn oscuro" href="../#/lista-precios">Ir a la plataforma</a></p>');
  }
  const publico = n => fetch(`datos/${n}.json?t=${Date.now()}`).then(r => {
    if (!r.ok) throw new Error(`falta datos/${n}.json`);
    return r.json();
  });
  const [catalogo, tecnico, comercial, maestro, equipo] = await Promise.all([
    publico('catalogo'), publico('tecnico'),
    leerPrivado('comercial.json'), leerPrivado('maestro.json'), leerPrivado('plantilla.json')]);
  if (!comercial || !equipo) return primeraCarga();
  TECNICO = tecnico; COMERCIAL = comercial; MAESTRO = maestro;
  armarDatos(catalogo);
  window.PLANTILLA_INICIAL = await elegirPlantilla(equipo);
  for (const g of GUIONES) await cargarGuion(`js/${g}.js?v=${V}`);
  $('#carga').hidden = true;

  const puede = puedeGuardar();
  document.querySelectorAll('[data-rol]').forEach(e => { e.hidden = !puede; });
  document.querySelectorAll('.guardar-equipo').forEach(b => b.addEventListener('click', guardarEquipo));
  $('#act-info').addEventListener('click', actualizarInfo);
  $('#act-sheet').addEventListener('click', preciosDeSheet);
  const archivo = (id, fn) => $(id).addEventListener('change', e => {
    const f = e.target.files[0]; e.target.value = ''; if (f) fn(f);
  });
  archivo('#act-excel', preciosDeExcel);
  archivo('#act-maestro', maestroDeExcel);
  $('#act-n8n').addEventListener('click', maestroDeN8n);
  archivo('#sub-pdf', subirPdf);
  archivo('#opt-pdf', async f => {
    const nota = $('.m-pie > .m-nota:last-child');
    try {
      nota.textContent = 'Optimizando «' + f.name + '»…';
      const { salida, cambiados } = await optimizar(f);
      descargar(f.name.replace(/\.pdf$/i, '') + ' (Drive).pdf', new Blob([salida], { type: 'application/pdf' }));
      nota.textContent = 'Listo: ' + cambiados + ' links internos convertidos.';
    } catch (e) { nota.textContent = 'No se pudo optimizar el PDF: ' + e.message; }
  });
  const n = pendientes().length;
  $('#ver-pend').textContent = n ? `Pendientes de armado (${n})` : 'Pendientes de armado';
  $('#ver-pend').addEventListener('click', verPendientes);
  pintarEstado();
  if (puede) refrescarGH(false);
}
arrancar().catch(e => {
  console.error(e);
  portada('<h2>No se pudo abrir la lista</h2><p>' + esc(e.message) + '</p><p>Revisá la conexión y recargá la página.</p>');
});
})();
