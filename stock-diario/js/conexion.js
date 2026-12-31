/* ════════════════════════════════════════════════════════════════
   LEUK · Generador de Stock diario: conexión con la plataforma
   Reemplaza al «puente con Claude» de la v60. Desde acá:
     · se piden las planillas y el Excel del mail a n8n (solo lectura),
       con la sesión de quien abre el generador;
     · se guardan para el equipo los ajustes (fotos elegidas, tamaños,
       cortes y productos sin precio a mostrar) y la última copia buena
       de cada fuente, en el bucket privado «datos» de Supabase;
     · se leen las fotos que la plataforma ya copia del Drive cada día.

   REGLA: este repositorio es PÚBLICO. Acá no van niveles de stock,
   precios, estados comerciales ni los códigos de las listas de precios.
   ════════════════════════════════════════════════════════════════ */
const CARPETA = 'stock-diario/';
const N8N_STOCK = 'https://martinaleukgroup.app.n8n.cloud/webhook/leuk-stock-diario';
const ROLES_GUARDAR = ['admin', 'lider', 'coordinacion'];   // los mismos que la política del bucket
const esperar = ms => new Promise(r => setTimeout(r, ms));

/* ── sesión: la de la plataforma, que es la página que contiene a esta ── */
const marco = (() => {
  try { return window.parent !== window && window.parent.LEUK_SESION ? window.parent : window; }
  catch (e) { return window; }
})();
const SES = () => marco.LEUK_SESION || null;
const puedeGuardar = () => { const s = SES(); return !!s && ROLES_GUARDAR.includes(s.rol()); };
// El fetch de la plataforma renueva la sesión si está por vencer.
const pedir = (url, op) => marco.fetch(url, op);

/* ── almacenamiento privado del equipo ─────────────────────────── */
const urlPriv = ruta => `${SES().sbUrl}/storage/v1/object/datos/${ruta}`;
async function leerPrivado(nombre, carpeta) {
  const r = await pedir(`${urlPriv((carpeta == null ? CARPETA : carpeta) + nombre)}?_cb=${Date.now()}`,
    { headers: SES().head(), cache: 'no-store' });
  if (r.ok) return r.json();
  const t = await r.text().catch(() => '');
  if (r.status === 404 || /not[_ ]?found/i.test(t)) return null;      // todavía no se guardó nada
  throw new Error(`no se pudo leer ${nombre} (${r.status})`);
}
async function guardarPrivado(nombre, obj) {
  if (!puedeGuardar()) throw new Error('tu usuario no puede guardar para el equipo (admin, líder o coordinación)');
  const r = await pedir(urlPriv(CARPETA + nombre), {
    method: 'POST',
    headers: Object.assign({}, SES().head(), { 'Content-Type': 'application/json', 'x-upsert': 'true' }),
    body: JSON.stringify(obj),
  });
  if (!r.ok) throw new Error(`el almacenamiento respondió ${r.status}`);
}

/* ── Avisos propios (la página no puede usar alert / confirm) ───── */
function _cajaAviso() {
  let m = document.getElementById('aviso-modal');
  if (m) return m;
  m = document.createElement('div');
  m.id = 'aviso-modal';
  m.className = 'aviso-modal';
  m.innerHTML = '<div class="aviso-box"><pre class="aviso-txt"></pre><div class="aviso-btns"></div></div>';
  document.body.appendChild(m);
  return m;
}
const _colaAvisos = [];
let _avisoAbierto = false;
function _siguienteAviso() {
  if (_avisoAbierto || !_colaAvisos.length) return;
  _avisoAbierto = true;
  const { txt, botones, resolver } = _colaAvisos.shift();
  const m = _cajaAviso();
  m.querySelector('.aviso-txt').textContent = txt;
  const zona = m.querySelector('.aviso-btns');
  zona.innerHTML = '';
  botones.forEach((b, i) => {
    const el = document.createElement('button');
    el.className = 'rev-btn' + (i === 0 ? ' aviso-pri' : '');
    el.textContent = b.txt;
    el.onclick = () => { m.classList.remove('on'); _avisoAbierto = false; resolver(b.valor); setTimeout(_siguienteAviso, 50); };
    zona.appendChild(el);
  });
  m.classList.add('on');
  const pri = zona.querySelector('button'); if (pri) pri.focus();
}
function mostrarAviso(txt, botones) {
  return new Promise(resolver => {
    _colaAvisos.push({ txt: String(txt == null ? '' : txt), botones: botones || [{ txt: 'Entendido', valor: true }], resolver });
    if (document.body) _siguienteAviso(); else document.addEventListener('DOMContentLoaded', _siguienteAviso);
  });
}
window.alert = msg => { mostrarAviso(msg); };
const preguntar = (txt, si, no) => mostrarAviso(txt, [{ txt: si || 'Sí', valor: true }, { txt: no || 'Cancelar', valor: false }]);

/* ── Descargas ─────────────────────────────────────────────────── */
async function guardarArchivo(nombre, datos) {
  const blob = datos instanceof Blob ? datos : new Blob([datos], { type: 'text/plain;charset=utf-8' });
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    if (typeof showFlash === 'function') showFlash('✓ ' + nombre);
    return true;
  } catch (e) { alert('No se pudo guardar el archivo: ' + e.message); return false; }
}

// Mira los primeros bytes para saber si es PNG / JPG / WEBP
async function tipoDeImagen(blob) {
  try {
    const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
    if (b[0] === 0xFF && b[1] === 0xD8) return 'image/jpeg';
    if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
  } catch (e) {}
  return blob.type || '';
}
// data:…;base64 → ArrayBuffer (sin fetch: la página no puede pedir data: URLs)
function dataUrlABuffer(dataUrl) {
  const s = String(dataUrl || '');
  const i = s.indexOf(',');
  const meta = s.slice(0, i), cuerpo = s.slice(i + 1);
  if (/;base64/i.test(meta)) {
    const bin = atob(cuerpo);
    const u8 = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
    return u8.buffer;
  }
  return new TextEncoder().encode(decodeURIComponent(cuerpo)).buffer;
}

/* ── Guardado en el navegador, a prueba de errores ─────────────── */
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};

/* ── Fuentes: n8n lee, y queda la última copia buena para el equipo ── */
const CONEXION = { n8n: null, ajustes: null, error: '' };      // para el panel «Conexión»
async function pedirAN8n() {
  await leerPrivado('ajustes.json').catch(() => null);         // de paso, renueva la sesión si está por vencer
  let r;
  try {
    r = await fetch(N8N_STOCK, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ sesion: SES().token() }), signal: AbortSignal.timeout(90000) });
  } catch (e) { throw new Error(e.name === 'TimeoutError' ? 'n8n tardó demasiado en responder' : 'n8n no respondió'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(d.error || (r.status === 404 ? 'el flujo de n8n no está activado' : `n8n respondió ${r.status}`));
  return d;
}
const _dd = n => String(n).padStart(2, '0');
const fechaDe = x => { const d = new Date(x); return `${_dd(d.getDate())}/${_dd(d.getMonth() + 1)}/${d.getFullYear()}`; };

/* Devuelve { hub, vent, org, precios, preciosLaft, stock, lista }. Cada una trae
   su dato, `vivo` y, si se usó la copia, `fecha` y `error`. Sin dato: solo `error`. */
let _copia = {};
async function leerFuentes() {
  let vivo = {}, falla = '';
  const [copia] = await Promise.all([
    leerPrivado('fuentes.json').catch(() => null),
    pedirAN8n().then(d => { vivo = d; }).catch(e => { falla = e.message; }),
  ]);
  _copia = copia || {};
  CONEXION.n8n = !falla; CONEXION.error = falla;
  const out = {};
  let hayNuevo = false;
  ['hub', 'vent', 'org', 'precios', 'preciosLaft'].forEach(k => {
    const v = vivo[k];
    if (v && !v.error) {
      out[k] = Object.assign({ vivo: true }, v);
      _copia[k] = Object.assign({ leido: vivo.leido }, v); hayNuevo = true;
    } else {
      const error = (v && v.error) || falla || 'sin respuesta';
      out[k] = _copia[k] ? Object.assign({}, _copia[k], { vivo: false, fecha: fechaDe(_copia[k].leido), error }) : { vivo: false, error };
    }
  });
  // Stock: gana lo más nuevo entre el mail y lo guardado (puede ser un Excel subido a mano).
  let mail = null, errMail = falla;
  if (vivo.stock && vivo.stock.xlsx) {
    try {
      mail = { filas: filasDeExcel(await base64ABlob(vivo.stock.xlsx).arrayBuffer()), ts: vivo.stock.ts,
        origen: `mail «${vivo.stock.asunto}» del ${fechaDe(vivo.stock.ts)}` };
    } catch (e) { errMail = 'el Excel del mail no se pudo abrir'; }
  } else if (vivo.stock) errMail = vivo.stock.error;
  if (mail && (!_copia.stock || mail.ts > _copia.stock.ts)) { _copia.stock = mail; hayNuevo = true; }
  out.stock = _copia.stock
    ? { filas: _copia.stock.filas, origen: _copia.stock.origen + (mail ? '' : `, guardado por el equipo (${errMail})`) }
    : { error: errMail || 'todavía no hay ningún Excel de stock cargado' };
  // Base MKT de la lista: la que ya usa el generador de Lista de precios; si no está, la que trae n8n.
  out.lista = await listaMkt(vivo.lista || _copia.lista);
  if (vivo.lista) _copia.lista = vivo.lista;
  if (vivo.sinprecioInicial) _copia.sinprecioInicial = vivo.sinprecioInicial;
  if (hayNuevo && puedeGuardar()) guardarPrivado('fuentes.json', _copia).catch(e => console.warn('[FUENTES]', e.message));
  return out;
}
async function listaMkt(respaldo) {
  try {
    const c = await leerPrivado('comercial.json', 'lista-precios/');
    const filas = (c && c.base && c.base.filas) || [];
    if (filas.length >= 300) {
      const estados = {}, conPrecio = [];
      filas.forEach(f => {
        estados[String(f.sku)] = String(f.estado || '').trim();
        if (Number(f.precio) > 0) conPrecio.push(Number(f.sku));
      });
      return { estados, conPrecio, origen: `Lista de precios de la plataforma${c.lista ? ' ' + c.lista : ''}` };
    }
  } catch (e) { console.warn('[LISTA]', e.message); }
  const r = respaldo || { conPrecio: [], ultimas: [], fecha: '?' };
  const estados = {};
  r.ultimas.forEach(s => { estados[String(s)] = 'Últimas unidades (Stock final)'; });
  return { estados, conPrecio: r.conPrecio, origen: `base MKT N°18 del ${r.fecha}` };
}
async function guardarStockCompartido(st, origen) {
  try {
    const c = (await leerPrivado('fuentes.json')) || _copia;
    c.stock = { filas: st.filas, ts: st.ts, origen };
    await guardarPrivado('fuentes.json', c);
    _copia = c;
    showFlash('✓ Excel guardado para el equipo');
  } catch (e) { alert('El Excel se usa en esta pantalla, pero no quedó guardado para el equipo: ' + e.message); }
}
function base64ABlob(b64, mime) {
  const bin = atob(String(b64).replace(/\s+/g, ''));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime || '' });
}

/* ── Fotos ─────────────────────────────────────────────────────────
   La corrida diaria de las fichas ya copia del Drive la foto principal de
   cada SKU (assets/ficha/fotos/<SKU>.png) y la lista de candidatas de las dos
   carpetas. Se usa esa copia; lo que no esté copiado se pide a Google por su
   código, de a una (corta con «429» si se piden muchas seguidas), y queda
   guardado en este navegador. */
const FOTOS_DIR = '../assets/ficha/fotos/';
const FOTO_LOCAL = {};            // código del Drive → «SKU.png?v=…»
const FOTO_DE_SKU = {};           // SKU → código de la foto copiada
const FOTO_MINI = new Set();      // códigos con miniatura
const _FOTO_PROMESA = {};
const jsonPublico = async (u, obligatorio) => {
  const r = await fetch(u, { cache: 'no-cache' });
  if (r.ok) return r.json();
  if (obligatorio) throw new Error(`falta ${u.split('/').pop()} (${r.status})`);
  return {};
};
// [[código, nombre, 'W' (carpeta Web) | 'P' (Productos Leuk)], …], solo PNG
async function listarFotos() {
  const [indice, cand, estado] = await Promise.all([
    jsonPublico(FOTOS_DIR + 'indice.json', true),
    jsonPublico(FOTOS_DIR + 'candidatas.json'),
    jsonPublico('../plataforma/pipeline/ficha_fotos_estado.json'),
  ]);
  const lista = [], vistos = new Set();
  const sumar = (id, nombre, origen) => {
    if (!id || vistos.has(id) || /\.(jpe?g|webp)$/i.test(nombre || '')) return;
    vistos.add(id); lista.push([id, nombre || '', origen]);
  };
  Object.keys(FOTO_LOCAL).forEach(k => delete FOTO_LOCAL[k]);
  Object.keys(FOTO_DE_SKU).forEach(k => delete FOTO_DE_SKU[k]);
  Object.values(cand).forEach(l => l.forEach(c => {
    if (l.length > 1) FOTO_MINI.add(c.id);
    sumar(c.id, c.nombre, c.origen === 'carpeta' ? 'W' : 'P');
  }));
  Object.keys(indice).forEach(sku => {
    const e = estado[sku] || {}, id = e.id || 'sku-' + sku;
    FOTO_LOCAL[id] = `${sku}.png?v=${indice[sku]}`;
    FOTO_DE_SKU[sku] = id;
    if (e.id) sumar(id, e.nombre || `${sku}.png`, 'W');
  });
  return lista;
}
const _idb = (() => {
  let p = null;
  return () => p || (p = new Promise(res => {
    try {
      const r = indexedDB.open('leuk-stock-fotos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('f');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  }));
})();
async function idbLeer(k) {
  const d = await _idb(); if (!d) return null;
  return new Promise(res => {
    try { const q = d.transaction('f').objectStore('f').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }
    catch (e) { res(null); }
  });
}
async function idbGuardar(k, v) {
  const d = await _idb(); if (!d) return;
  try { d.transaction('f', 'readwrite').objectStore('f').put(v, k); } catch (e) {}
}

let _turno = Promise.resolve();
function deGoogle(id) {
  const p = _turno.then(async () => {
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch(`https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w600`, { signal: AbortSignal.timeout(20000) });
        if (r.ok) { await esperar(250); return await r.blob(); }
        if (r.status !== 429) throw Object.assign(new Error('Google respondió ' + r.status), { fin: true });
      } catch (e) { if (e.fin || i === 2) throw e; }
      await esperar(4000 * (i + 1));
    }
    throw new Error('Google frenó el pedido');
  });
  _turno = p.catch(() => {});
  return p;
}
// La foto lista para usar, achicada a 600 px.
function blobDeFoto(id) {
  if (_FOTO_PROMESA[id]) return _FOTO_PROMESA[id];
  return _FOTO_PROMESA[id] = (async () => {
    const local = FOTO_LOCAL[id];
    if (!local) {
      const g = await idbLeer(id);
      if (g && g.blob && g.blob.size) return g.blob;
    }
    let b;
    if (local) {
      const r = await fetch(FOTOS_DIR + local);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      b = await r.blob();
    } else b = await deGoogle(id);
    const chico = await comprimirImagen(new Blob([b], { type: await tipoDeImagen(b) }), 600, 0.85);
    if (!local) idbGuardar(id, { blob: chico });
    return chico;
  })().catch(e => { delete _FOTO_PROMESA[id]; throw e; });
}

/* ── Ajustes compartidos por todo el equipo ────────────────────────
   Fotos elegidas, tamaños, cortes de página y productos sin precio a mostrar:
   un solo archivo, ajustes.json. Al guardar se relee y se aplica solo lo que
   cambió esta persona, para no pisar lo de otra. */
const AJUSTES = ['elegidas', 'escala', 'cortes', 'sinprecio'];
const copiaDe = o => JSON.parse(JSON.stringify(o || {}));
const _ajPrev = {};
let _ajPend = {}, _ajReloj = null, _ajGuardando = false;
// null = no se pudieron leer: se sigue con lo de este navegador, sin guardar encima.
async function leerAjustesCompartidos() {
  let a;
  try { a = await leerPrivado('ajustes.json'); }
  catch (e) { CONEXION.ajustes = false; console.warn('[AJUSTES]', e.message); return null; }
  CONEXION.ajustes = true;
  if (!a) {     // primera vez: lo que el equipo ya tenía guardado en la página de Claude (31/12/2026)
    a = await jsonPublico('datos/ajustes-inicio.json', true);
    if (_copia.sinprecioInicial) {
      a.sinprecio = {};
      _copia.sinprecioInicial.forEach(s => { a.sinprecio[s] = true; });
      if (puedeGuardar()) await guardarPrivado('ajustes.json', a).catch(e => console.warn('[AJUSTES]', e.message));
    }
  }
  AJUSTES.forEach(n => { a[n] = a[n] || {}; _ajPrev[n] = copiaDe(a[n]); });
  return a;
}
function guardarAjusteCompartido(nombre, obj) {
  if (!CONEXION.ajustes) { showFlash('Guardado solo en este navegador', 'warn'); return; }
  const prev = _ajPrev[nombre] || {}, dif = _ajPend[nombre] = _ajPend[nombre] || {};
  Object.keys(obj).forEach(k => { if (JSON.stringify(obj[k]) !== JSON.stringify(prev[k])) dif[k] = obj[k]; });
  Object.keys(prev).forEach(k => { if (!(k in obj)) dif[k] = null; });
  _ajPrev[nombre] = copiaDe(obj);
  clearTimeout(_ajReloj);
  _ajReloj = setTimeout(volcarAjustes, 700);
}
async function volcarAjustes() {
  if (_ajGuardando || !Object.values(_ajPend).some(d => Object.keys(d).length)) return;
  if (!puedeGuardar()) { _ajPend = {}; showFlash('Tu usuario no guarda para el equipo: queda solo en este navegador', 'warn'); return; }
  _ajGuardando = true;
  const lote = _ajPend; _ajPend = {};
  try {
    const a = (await leerPrivado('ajustes.json')) || {};
    Object.keys(lote).forEach(n => {
      a[n] = a[n] || {};
      Object.keys(lote[n]).forEach(k => { if (lote[n][k] === null) delete a[n][k]; else a[n][k] = lote[n][k]; });
    });
    a.guardado = new Date().toISOString(); a.por = SES().nombre() || '';
    await guardarPrivado('ajustes.json', a);
  } catch (e) {
    // Lo que no se pudo guardar se reintenta con el próximo cambio.
    Object.keys(lote).forEach(n => { _ajPend[n] = Object.assign({}, lote[n], _ajPend[n]); });
    showFlash('No se guardó para el equipo: ' + e.message, 'error');
    _ajGuardando = false;
    return;
  }
  _ajGuardando = false;
  volcarAjustes();
}
window.addEventListener('beforeunload', ev => {
  if (_ajGuardando || Object.values(_ajPend).some(d => Object.keys(d).length)) { volcarAjustes(); ev.preventDefault(); }
});
