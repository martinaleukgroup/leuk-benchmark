/* ════════════════════════════════════════════════════════════════
   GENERADOR DE STOCK DIARIO (v61 = la v60 de la página de Claude, pasada a la
   plataforma). Qué hace cada fuente y dónde se guarda todo: ../README.md.
   Lo que habla con n8n, Supabase y las fotos está en conexion.js.
   ════════════════════════════════════════════════════════════════ */
const NUBE = { clasifRespaldo: {}, orgExcel: {} };

/* ════════════════════════════════════════════════════════════════
   LISTA DE PRECIOS — control de qué se comercializa
   Regla: un SKU puede tener precio y no tener stock, pero NUNCA debe
   tener stock sin figurar en la lista de precios. Si pasa, es un
   producto sin fin comercial (devolución de un discontinuado, muestra
   anticipada…) y no tiene que salir en el archivo de stock.
   Los ventiladores Laftdren se controlan contra su propia lista.
   Si una lista no se puede leer, se usa la última copia buena del equipo.
   ════════════════════════════════════════════════════════════════ */
let PRECIOS = null;            // Set de SKU con precio (Leuk Iluminación)
let PRECIOS_LAFT = null;       // Set de SKU con precio (ventiladores Laftdren)
let PRECIOS_ORIGEN = '';
const SIN_PRECIO = new Set();  // SKU con stock que no figuran en la lista
const NO_CONTROLADOS = [];     // ventiladores con stock (lista propia)
// v58 · Los productos sin precio van OCULTOS salvo los que se marcan uno por
// uno en el panel de Revisión. La elección se guarda para todo el equipo.
const LS_KEY_SIN_PRECIO_MOSTRAR = 'leuk_sin_precio_mostrar';
const SIN_PRECIO_MOSTRAR = (function () {
  try { return JSON.parse(localStorage.getItem(LS_KEY_SIN_PRECIO_MOSTRAR) || '{}') || {}; } catch (e) { return {}; }
})();
const seMuestraSinPrecio = sku => !!SIN_PRECIO_MOSTRAR[String(sku)];

function esVentilador(sku) {
  if (typeof VENT_MAP !== 'undefined' && VENT_MAP[sku]) return true;
  const p = STOCK_MAP[String(sku)];
  return !!(p && /VENTILADOR|LAFTDREN/i.test(p.nombre || ''));
}

/* BASE MKT DE LA LISTA (v50): sale del generador de Lista de precios
   · Precios: algunos SKU tienen precio en la base MKT pero todavía no
     figuran en la planilla de la web (ej. FORTE 7482 · 7484 · 7486). Se
     suman al control de precios, salvo los que la base marca como «no se
     publica», «retener» o «sale de lista».
   · Estados: lo que la base marca como «Reemplazado – últimas unidades» o
     «Últimas unidades (Stock final)» se trata como discontinuo: si tiene
     stock, va al final de su sección, bajo «Disponible hasta agotar stock». */
let LISTA = { estados: {}, conPrecio: [], origen: '' };
const LISTA_NO_PUBLICA = /no se publica|retener|sale de lista/i;
const LISTA_ULTIMAS = /^reemplazado\s*[–-]\s*últimas unidades|^últimas unidades \(stock final\)/i;
function sumarPreciosDeLista(set) {
  let n = 0;
  (LISTA.conPrecio || []).forEach(sku => {
    if (LISTA_NO_PUBLICA.test(LISTA.estados[String(sku)] || '')) return;
    if (!set.has(sku)) { set.add(sku); n++; }
  });
  return n;
}
function aplicarEstadosDeLista() {
  let n = 0;
  Object.keys(LISTA.estados || {}).forEach(k => {
    if (!LISTA_ULTIMAS.test(LISTA.estados[k] || '')) return;
    const sku = parseInt(k, 10);
    if (FAMILIAS_MAP[sku] && FAMILIAS_MAP[sku].estado !== 'Discontinuo') { FAMILIAS_MAP[sku].estado = 'Discontinuo'; n++; }
    if (VENT_MAP[sku] && VENT_MAP[sku].estado !== 'Discontinuo') { VENT_MAP[sku].estado = 'Discontinuo'; n++; }
  });
  return n;
}

function chequearPrecios() {
  SIN_PRECIO.clear(); NO_CONTROLADOS.length = 0;
  if (!PRECIOS) return;
  Object.keys(STOCK_MAP).forEach(k => {
    const p = STOCK_MAP[k], sku = parseInt(k, 10);
    if (!p || p.disp === 'SIN STOCK') return;
    if (typeof OMITIR !== 'undefined' && OMITIR[sku]) return;   // ya no se muestran
    if (esVentilador(sku)) {
      if (!PRECIOS_LAFT) { NO_CONTROLADOS.push(sku); return; }
      if (!PRECIOS_LAFT.has(sku)) SIN_PRECIO.add(sku);
      return;
    }
    if (!PRECIOS.has(sku)) SIN_PRECIO.add(sku);
  });
}

// SKU -> { nombre, estado } de los ventiladores Laftdren
let VENT_MAP = {};
// SKU -> nombre de archivo de la «Imagen destacada» del HUB
let IMG_DESTACADA = {};
// De dónde salió cada cosa, para el cartel del panel
const ORIGEN = { stock: '', org: '', vent: '', fotos: '', precios: '', preciosLaft: '' };
let FOTOS_ESTADO = 'pendiente';   // pendiente | cargando | listas

/* ── estado ──────────────────────────────────────────────────────
   El generador entiende tres estados: Nuevo, Activo y Discontinuo.
   «En salida» del HUB equivale a Activo. «A confirmar» también se trata
   como Activo: si tiene stock, se muestra como cualquier otro. */
/* Reglas de estado (actualizadas el 24/11/2026):
     · La columna «Estado» del HUB manda. El cartel «Nuevo» sale de ahí.
     · «Repo 6» → Activo (ya ingresó y dejó de ser novedad)
     · «Repo 7» → Nuevo (es el ingreso que se está comunicando)
     · «Reemplazado» → Discontinuo: se vende hasta agotar stock y va al
       cierre de su familia, bajo la banda «Disponible hasta agotar stock»
     · «Discontinuo» y «Discontinuo agotado» → Discontinuo
     · «En salida» → Activo
     · «A confirmar» → no se muestra (Omitir)
   Además, todo lo marcado MDD (muestras) se omite. */
function estadoNormal(v) {
  const s = String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  if (s.startsWith('a confirmar')) return 'Omitir';
  if (/^repo\s*0?7\b/.test(s)) return 'Nuevo';
  if (/^repo\s*0?6\b/.test(s)) return 'Activo';
  if (s.startsWith('nuevo')) return 'Nuevo';
  if (s.startsWith('discontinu') || s.startsWith('reemplaz')) return 'Discontinuo';
  return 'Activo';
}

/* ── HUB → organización ─────────────────────────────────────────
   Una familia ocupa varias filas: la de la familia (sin SKU Padre), que
   lleva la clasificación, y las de cada producto, que a veces la dejan
   vacía. Lo vacío se hereda de la fila de la familia. */
// true = la ubicación (vertical / familia / subfamilia / colección) sale de tu
// Excel «org familias maestro» cuando el HUB dice otra cosa.
// Cuando el HUB esté corregido, se puede poner en false.
const USAR_EXCEL_FAMILIAS = true;
let ORG_CONFLICTOS = [];
// SKU que no se muestran: A confirmar y muestras (MDD)
const OMITIR = {};
// v55 · SKU que el HUB todavía no tiene: SKU → [SKU hermano, nombre]
// (van a la misma sección que el hermano; cuando el HUB los cargue, manda el HUB)
const SKU_COMO = {
  7751: [7519, 'NUMA R NG/NG'],   // como NUMA R BL/BL
  7752: [7522, 'NUMA C NG/NG'],   // como NUMA C BL/BL
};
// v57 · Correcciones de clasificación mientras el maestro/HUB no se actualice
// (cuando el maestro esté bien, se puede borrar la línea)
const CORREGIR_ORG = {
  7563: { coleccion: 'Polar' },   // CONTROL BT TUYA → accesorios de la colección Polar
};
// v57 · Ajustes de orden dentro de una sección
//   antesDe: va justo delante de ese SKU · alFinal: va último en su sección
const AJUSTES_ORDEN = [
  { sku: 7240, antesDe: 7120 },   // MUST BL delante de MUST BLNG y MUST NG
  { sku: 7563, alFinal: true },   // CONTROL BT TUYA al final de Polar
];
// v54 · SKU que no se muestran nunca, aunque tengan stock
const SKU_OCULTOS = {
  7464: 'POCKET MODULO XII BLNG 2CCT (combo de comercial, no es un producto real)',
  6833: 'URBAN 3CCT (no se publica)',
  6836: 'FLIX 155W (no se publica)',
};
// SKU → SKU Padre del HUB (para mostrar en el selector las fotos de la misma familia)
const PADRE_DE = {};
const normClasif = v => { const s = String(v || '').trim(); return s === '-' ? '' : s.toUpperCase(); };
// En el HUB algunos modelos llevan «l» / «ll» (letra ele) en vez de I / II.
const nombreLimpio = n => String(n || '').replace(/\b(l{1,3})(?=\s|$)/g, m => 'I'.repeat(m.length));
function armarOrganizacion(filas) {
  if (!filas.length) return 0;
  ORG_CONFLICTOS = [];
  const enc = filas[0].map(h => String(h || '').trim().toLowerCase());
  const col = n => enc.findIndex(h => h === n);
  const c = {
    sku: col('sku'), padre: col('sku padre'), nombre: col('nombre'),
    coleccion: col('colección'), cat: col('categoría'), sub: col('subcategoría'),
    vert: col('vertical'), estado: col('estado'), img: col('imagen destacada'),
  };
  if (c.sku < 0 || c.nombre < 0) throw new Error('el HUB no tiene las columnas esperadas');
  const v = (r, k) => (c[k] >= 0 ? String(r[c[k]] == null ? '' : r[c[k]]).trim() : '');
  const vacio = s => !s || s === '-';
  const skuDe = s => { const n = parseInt(String(s).replace(/\D/g, ''), 10); return n || 0; };

  const familia = {}, porSku = {}, productos = [];
  filas.slice(1).forEach(r => {
    const sku = skuDe(v(r, 'sku'));
    if (!sku) return;
    const reg = {
      sku, padre: skuDe(v(r, 'padre')), nombre: v(r, 'nombre'),
      coleccion: v(r, 'coleccion'), fam: v(r, 'cat'), subfam: v(r, 'sub'),
      vert: v(r, 'vert'), estado: v(r, 'estado'), img: v(r, 'img'),
    };
    if (!reg.padre) familia[sku] = reg;
    if (!porSku[sku] || reg.padre) porSku[sku] = reg;
    productos.push(reg);
  });

  const nuevo = {}, imgs = {};
  const EXCEL = USAR_EXCEL_FAMILIAS ? (NUBE.orgExcel || {}) : {};
  Object.keys(OMITIR).forEach(k => delete OMITIR[k]);
  const esMDD = arr => arr.some(x => /^mdd$/i.test(String(x || '').trim()));
  const hubDe = {};
  productos.forEach(reg => {
    // La fila de familia sólo cuenta como producto si no hay otra fila
    // con el mismo SKU que apunte a ella como padre.
    if (hubDe[reg.sku] && !reg.padre) return;
    // Se sube por la cadena de SKU Padre hasta encontrar el dato.
    ['coleccion', 'fam', 'subfam', 'vert'].forEach(k => {
      let p = reg.padre, vistos = 0;
      while (vacio(reg[k]) && p && vistos++ < 6) {
        const arriba = familia[p] || porSku[p];
        if (!arriba) break;
        if (!vacio(arriba[k])) reg[k] = arriba[k];
        p = arriba.padre && arriba.padre !== p ? arriba.padre : 0;
      }
    });
    hubDe[reg.sku] = reg;
    if (reg.padre) PADRE_DE[String(reg.sku)] = String(reg.padre);
    if (reg.img) imgs[reg.sku] = reg.img;
  });

  /* Mezcla: manda tu Excel «org familias maestro» (viaja dentro de este
     archivo). Lo que el Excel no tenga —un dato vacío o un SKU que no está—
     se completa con el HUB. */
  const todos = new Set(Object.keys(hubDe).concat(Object.keys(EXCEL)).map(Number));
  todos.forEach(sku => {
    const h = hubDe[sku] || null;
    const ex = EXCEL[String(sku)] || null;
    const reg = { vert: '', fam: '', subfam: '', coleccion: '', nombre: '', estado: '' };
    const deExcel = v => String(v || '').trim();
    if (ex) {
      reg.vert = deExcel(ex[0]); reg.fam = deExcel(ex[1]); reg.subfam = deExcel(ex[2]);
      reg.coleccion = deExcel(ex[3]); reg.nombre = deExcel(ex[4]); reg.estado = deExcel(ex[5]);
    }
    if (h) {
      if (vacio(reg.vert)) reg.vert = h.vert;
      if (vacio(reg.fam)) reg.fam = h.fam;
      if (vacio(reg.subfam)) reg.subfam = h.subfam;
      // «-» en el Excel quiere decir «sin colección»: sólo se busca en el HUB
      // si la celda del Excel está en blanco.
      if (!reg.coleccion) reg.coleccion = h.coleccion;
      if (!reg.nombre) reg.nombre = h.nombre;
      // El ESTADO siempre sale del HUB: es lo que se actualiza con cada
      // ingreso (Repo 6 → Activo, Repo 7 → Nuevo, Reemplazado…). El Excel
      // de familias sólo se usa si el HUB no trae estado para ese SKU.
      if (String(h.estado || '').trim()) reg.estado = h.estado;
      else if (estadoNormal(reg.estado) === 'Nuevo') reg.estado = 'Activo';
      if (ex) {
        const a = [h.vert, h.fam, /^embutid/i.test(h.subfam) ? 'Empotrable' : h.subfam, h.coleccion].map(normClasif).join(' | ');
        const b = [reg.vert, reg.fam, reg.subfam, reg.coleccion].map(normClasif).join(' | ');
        if (a !== b) ORG_CONFLICTOS.push({ sku, nombre: reg.nombre, hub: a, excel: b });
      }
    }
    // Lo que siga vacío: clasificación de respaldo y, al final, el mapeo fijo viejo.
    const resp = (NUBE.clasifRespaldo || {})[String(sku)];
    if (resp) ['vert', 'fam', 'subfam', 'coleccion'].forEach((k, i) => {
      if (vacio(reg[k]) && resp[i]) reg[k] = resp[i];
    });
    if (vacio(reg.vert) || vacio(reg.fam) || vacio(reg.subfam)) {
      const fijo = seccionFijaDe(sku);
      if (fijo) ['vert', 'fam', 'subfam', 'coleccion'].forEach(k => {
        if (vacio(reg[k]) && fijo[k]) reg[k] = fijo[k];
      });
    }
    if (/^embutid/i.test(reg.subfam)) reg.subfam = 'Empotrable';
    let estado = esMDD([reg.vert, reg.fam, reg.subfam]) ? 'Omitir' : estadoNormal(reg.estado);
    // «Nuevo» sólo lo puede decir el HUB. Si el SKU no está en el HUB, el
    // Excel de familias (15/10) no puede ponerle el cartel: queda Activo.
    if (estado === 'Nuevo' && !h) estado = 'Activo';
    if (estado === 'Omitir') { OMITIR[sku] = esMDD([reg.vert, reg.fam, reg.subfam]) ? 'MDD (muestra)' : reg.estado; return; }
    nuevo[sku] = {
      nombre: nombreLimpio(reg.nombre), subfam: vacio(reg.subfam) ? '' : reg.subfam,
      fam: vacio(reg.fam) ? '' : reg.fam, vert: vacio(reg.vert) ? '' : reg.vert,
      coleccion: vacio(reg.coleccion) ? '' : reg.coleccion,
      estado,
    };
  });

  Object.keys(FAMILIAS_MAP).forEach(k => delete FAMILIAS_MAP[k]);
  Object.assign(FAMILIAS_MAP, nuevo);
  IMG_DESTACADA = imgs;
  if (ORG_CONFLICTOS.length) {
    console.warn(`[NUBE] ${ORG_CONFLICTOS.length} SKU donde el HUB no coincide con el Excel de familias (se usó el Excel):`);
    console.table(ORG_CONFLICTOS);
  }
  updateFamiliasPill();
  return Object.keys(nuevo).length;
}

/* La sección que el mapeo fijo del archivo (SECCIONES) le daba a un SKU,
   traducida a vertical / familia / subfamilia / colección. */
const COLECCIONES_FIJAS = { POCKET: 1, FIELTRO: 1, CIELO: 1, DYNA: 1, CARDÁNICO: 1,
  'CONFORT VISUAL': 1, NIAO: 1, CHILL: 1 };
function seccionFijaDe(sku) {
  const sec = (typeof SECCIONES !== 'undefined' ? SECCIONES : [])
    .find(x => (x.skus || []).includes(Number(sku)));
  if (!sec || !sec.path || sec.path.length < 2) return null;
  const [vert, a, b] = sec.path;
  if (sec.path.length === 2) {
    if (a === 'DE MESA') return { vert, fam: 'De Apoyo', subfam: 'Mesa' };
    return COLECCIONES_FIJAS[a] ? { vert, coleccion: a } : null;
  }
  if (a === 'DE PISO' && b === 'DE PIE') return { vert, fam: 'De Apoyo', subfam: 'Pie' };
  if (a === 'DE TECHO' && b === 'CARDÁNICO') return { vert, coleccion: 'CARDÁNICO' };
  if (a === 'LINEALES' && b === 'LINEAL') return { vert, fam: a, subfam: b, coleccion: 'DYNA' };
  return { vert, fam: a, subfam: b === 'EMBUTIDO' ? 'Empotrable' : b };
}

/* ── Maestro de ventiladores ──────────────────────────────────────
   «LAFTDREN 301 A» → «301 A»: la palabra ya está en el título de la sección. */
function armarVentiladores(filas) {
  if (!filas.length) return 0;
  const enc = filas[0].map(h => String(h || '').trim().toLowerCase());
  const iSku = enc.findIndex(h => h === 'sku');
  const iNom = enc.findIndex(h => h.startsWith('modelo descrip'));
  const iEst = enc.findIndex(h => h === 'estado');
  if (iSku < 0 || iNom < 0) throw new Error('el maestro de ventiladores no tiene las columnas esperadas');
  const mapa = {};
  filas.slice(1).forEach(r => {
    const sku = parseInt(String(r[iSku] || '').replace(/\D/g, ''), 10);
    if (!sku) return;
    const nombre = String(r[iNom] || '').replace(/\bLAFTDREN\b/ig, '').replace(/\s+/g, ' ').trim();
    mapa[sku] = { nombre, estado: estadoNormal(iEst >= 0 ? r[iEst] : '') };
  });
  VENT_MAP = mapa;
  return Object.keys(mapa).length;
}

/* ── fotos del Drive ──────────────────────────────────────────────
   Se bajan de a varias, se achican igual que las del zip y quedan en
   PHOTO_MAP como hasta ahora: el resto del generador no se entera de
   dónde vinieron. Google sirve estas imágenes con permiso para usarlas
   en la exportación, así que salen en el PDF y en los JPG.

   CATÁLOGO DE FOTOS (v46)
   Todas las PNG de las dos carpetas del Drive en una sola lista:
     W = «Fotos png para Claude / Web»  (una foto curada por SKU)
     P = «Productos Leuk: Recursos Técnicos y Visuales» (material gráfico)
   Cada archivo dice en el nombre a qué SKU sirve. Un nombre con varios
   SKU («6583-6585-6587FotoProducto0.png») vale para todos ellos.

   La lista la deja la corrida diaria de las fichas (ver listarFotos() en
   conexion.js): lo que se sube al Drive aparece al día siguiente. */


/* Productos nuevos que se ven IGUAL que uno anterior: si no tienen foto
   propia, usan la del equivalente. Clave = SKU nuevo, valor = SKU cuya
   foto sirve. (FORTE: el cuerpo es el mismo, cambia potencia/temperatura). */
const FOTO_EQUIVALENTE = {
  '7475': '7115', '7476': '7115', '7479': '7115', '7480': '7115',   // FORTE BL 7W / 12W  ← FORTE BL 12W
  '7477': '7114', '7478': '7114', '7481': '7114', '7482': '7114',   // FORTE NG 7W / 12W  ← FORTE NG 12W
  '7483': '7117', '7484': '7117',                                   // FORTE BL 18W       ← FORTE BL 18W
  '7485': '7116', '7486': '7116',                                   // FORTE NG 18W       ← FORTE NG 18W
};

let FOTOS_TODAS = [];        // [{ id, nombre, origen:'W'|'P', skus:[…], tipo, n }]
let FOTOS_POR_SKU = {};      // sku → [foto, …] ya ordenadas
let FOTOS_POR_CLAVE = {};    // nombre normalizado → foto (para la «Imagen destacada»)
let FOTOS_LISTA_ORIGEN = '';

const claveFoto = s => String(s || '').trim().toLowerCase()
  .replace(/\.(png|jpe?g|webp)$/, '').replace(/\s+/g, '');

// «6583-6585-6587FotoProducto2.png» → { skus:[6583,6585,6587], tipo:'producto', n:2 }
function leerNombreFoto(nombre) {
  const m = String(nombre || '').trim().match(/^((?:\d{4}\s*-\s*)*\d{4})(?!\d)\s*(.*)$/);
  if (!m) return { skus: [], tipo: 'otro', n: 99 };
  const skus = (m[1].match(/\d{4}/g) || []).map(Number);
  const resto = m[2].toLowerCase().replace(/\.(png|jpe?g|webp)$/, '').trim();
  if (!resto) return { skus, tipo: 'producto', n: 0 };   // «6368.png»: sólo el SKU = foto de producto
  const k = resto.match(/^foto\s*(producto|detalle|contexto)\s*(\d*)/);
  if (!k) return { skus, tipo: 'otro', n: 99 };
  return { skus, tipo: k[1], n: k[2] ? parseInt(k[2], 10) : 0 };
}

const PESO_TIPO = { producto: 0, detalle: 1, contexto: 2, otro: 3 };
function armarCatalogoFotos(lista, origenTxt) {
  FOTOS_TODAS = []; FOTOS_POR_SKU = {}; FOTOS_POR_CLAVE = {};
  const vistos = {};
  (lista || []).forEach(([id, nombre, origen]) => {
    if (!id || vistos[id]) return; vistos[id] = 1;
    const f = Object.assign({ id, nombre, origen }, leerNombreFoto(nombre));
    FOTOS_TODAS.push(f);
    const c = claveFoto(nombre);
    // Si el mismo nombre está en las dos carpetas, gana la de Web.
    if (!FOTOS_POR_CLAVE[c] || (origen === 'W' && FOTOS_POR_CLAVE[c].origen !== 'W')) FOTOS_POR_CLAVE[c] = f;
    f.skus.forEach(s => (FOTOS_POR_SKU[s] = FOTOS_POR_SKU[s] || []).push(f));
  });
  // Orden dentro de cada SKU: carpeta Web primero, foto propia antes que
  // compartida, FotoProducto antes que detalle/contexto, y por número.
  Object.values(FOTOS_POR_SKU).forEach(arr => arr.sort((a, b) =>
    (a.origen === 'W' ? 0 : 1) - (b.origen === 'W' ? 0 : 1) ||
    (a.skus.length > 1) - (b.skus.length > 1) ||
    PESO_TIPO[a.tipo] - PESO_TIPO[b.tipo] || a.n - b.n ||
    a.nombre.localeCompare(b.nombre)));
  FOTOS_LISTA_ORIGEN = origenTxt;
  return FOTOS_TODAS.length;
}

/* v59 · STOCK DESDE EL MAIL
   n8n busca el mensaje más nuevo cuyo asunto empiece con «Stock Leuk
   Iluminación» y traiga un Excel. Ese Excel manda: qué productos tienen stock
   y cuánto. El último leído (o subido a mano) queda guardado para el equipo. */
function filasDeExcel(buf) {
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
  const ws = wb.Sheets['DISPONIBILIDAD DE STOCK'] || wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false });
}
/* ── FOTOS ELEGIDAS A MANO ─────────────────────────────────────────
   Se guardan para todo el equipo (y en este navegador, de respaldo) y se
   usan automáticamente cada vez que se abre el generador. */
const LS_KEY_FOTOS_ELEGIDAS = 'leuk_fotos_elegidas';
const FOTOS_ELEGIDAS = (function () {
  try { return JSON.parse(localStorage.getItem(LS_KEY_FOTOS_ELEGIDAS) || '{}'); } catch (e) { return {}; }
})();
function guardarFotosElegidas() {
  LS.set(LS_KEY_FOTOS_ELEGIDAS, JSON.stringify(FOTOS_ELEGIDAS));
  guardarAjusteCompartido('elegidas', FOTOS_ELEGIDAS);
}

/* Orden de búsqueda de la foto de cada SKU (v46):
   0) La foto elegida a mano con el selector (si hay).
   1) Carpeta Web: la «Imagen destacada» del HUB si está ahí, si no la
      mejor del SKU.
   2) Carpeta Web del producto equivalente (FOTO_EQUIVALENTE).
   3) Productos Leuk: la «Imagen destacada» si es PNG, si no la mejor
      FotoProducto del SKU (propia antes que compartida).
   4) Productos Leuk del producto equivalente.
   Devuelve la lista de candidatas en orden; se usa la primera que baje bien. */
function idDeFoto(sku) {
  const s = String(sku);
  const destacada = IMG_DESTACADA[sku];
  const cand = [], vistos = {};
  const sumar = (f, metodo) => {
    if (!f || vistos[f.id]) return; vistos[f.id] = 1;
    cand.push({ id: f.id, metodo, archivo: f.nombre || '', soloPng: true });
  };
  if (FOTOS_ELEGIDAS[s] === 'ninguna') return null;   // se borró a mano: queda sin foto
  if (FOTOS_ELEGIDAS[s]) {
    const f = FOTOS_TODAS.find(x => x.id === FOTOS_ELEGIDAS[s]) || { id: FOTOS_ELEGIDAS[s], nombre: '' };
    sumar(f, 'elegida a mano');
  }
  const deSku = (n, origen) => (FOTOS_POR_SKU[n] || [])
    .filter(f => f.origen === origen && f.tipo === 'producto');
  const dest = destacada ? FOTOS_POR_CLAVE[claveFoto(destacada)] : null;
  const equiv = FOTO_EQUIVALENTE[s];
  if (dest && dest.origen === 'W') sumar(dest, 'Web · imagen destacada');
  deSku(s, 'W').forEach(f => sumar(f, 'Web'));
  if (equiv) deSku(equiv, 'W').forEach(f => sumar(f, `Web · equivalente SKU ${equiv}`));
  if (dest && dest.origen === 'P') sumar(dest, 'Productos Leuk · imagen destacada');
  deSku(s, 'P').forEach(f => sumar(f, 'Productos Leuk'));
  if (equiv) deSku(equiv, 'P').forEach(f => sumar(f, `Productos Leuk · equivalente SKU ${equiv}`));
  // Último recurso: la foto que las fichas usan para ese SKU.
  if (FOTO_DE_SKU[s]) sumar({ id: FOTO_DE_SKU[s], nombre: s + '.png' }, 'la de la ficha técnica');
  return cand.length ? cand : null;
}

// Pone (o saca) la foto de un SKU en las tarjetas que ya están dibujadas
function ponerFotoEnTarjetas(sku) {
  const url = PHOTO_MAP[sku];
  document.querySelectorAll(`#pdf-area .product-card[data-sku="${sku}"] .photo-inner`).forEach(inner => {
    inner.innerHTML = url ? `<img src="${url}" alt="" crossorigin="anonymous">` : '<div class="photo-placeholder">◌</div>';
  });
}

/* Carga las fotos sin trabar la pantalla: cada una aparece en su tarjeta
   apenas llega. */
let FOTOS_AVANCE = '';
async function cargarFotosDelDrive() {
  const skus = Object.keys(STOCK_MAP)
    .filter(s => STOCK_MAP[s] && STOCK_MAP[s].disp !== 'SIN STOCK' && !OMITIR[s]);
  const tareas = skus.map(s => ({ sku: s, f: idDeFoto(parseInt(s, 10)) }));
  DIAG_LOG = [];
  Object.keys(PHOTO_MAP).forEach(k => { try { URL.revokeObjectURL(PHOTO_MAP[k]); } catch (e) {} delete PHOTO_MAP[k]; });

  let hechas = 0, ok = 0, delDrive = 0;
  const total = tareas.length;
  const pill = document.getElementById('fotos-pill');
  const avance = () => {
    FOTOS_AVANCE = `${hechas}/${total}`;
    if (pill) { pill.classList.add('activo'); pill.textContent = hechas < total ? `Fotos ${hechas}/${total}…` : `${ok} fotos cargadas`; }
  };
  avance();
  const trabajar = async t => {
    if (!t.f) {
      DIAG_LOG.push({ path: '', filename: '', carpetaProducto: '', carpetaPadre: '', textoBusqueda: '',
                      resultado: 'NO MATCH', sku: t.sku, metodo: 'sin foto en el Drive' });
    } else {
      let hecho = false, ultimoError = '';
      for (const f of t.f) {
        try {
          const blob = await blobDeFoto(f.id);
          if (f.soloPng && blob.type !== 'image/png') throw new Error('no es PNG (tiene fondo)');
          PHOTO_MAP[t.sku] = URL.createObjectURL(blob);
          FOTO_USADA[t.sku] = f.id;
          ok++; hecho = true;
          DIAG_LOG.push({ path: 'Drive · ' + f.id, filename: f.archivo || '', carpetaProducto: '',
                          carpetaPadre: '', textoBusqueda: '', resultado: 'OK', sku: t.sku, metodo: f.metodo });
          ponerFotoEnTarjetas(t.sku);
          break;
        } catch (e) { ultimoError = e.message; }
      }
      if (!hecho) {
        DIAG_LOG.push({ path: 'Drive', filename: '', carpetaProducto: '',
                        carpetaPadre: '', textoBusqueda: '', resultado: 'NO MATCH', sku: t.sku,
                        metodo: 'sin PNG utilizable (' + ultimoError + ')' });
      }
    }
    hechas++;
    if (hechas % 4 === 0 || hechas === total) avance();
  };
  const cola = tareas.slice();
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (cola.length) await trabajar(cola.shift());
  }));
  updateFotosPill();
  markFotosLoadedClass();
  const aMano = Object.keys(FOTOS_ELEGIDAS).length;
  ORIGEN.fotos = `${ok} de ${total} (lista de fotos: ${FOTOS_LISTA_ORIGEN})`
    + (aMano ? ` · ${aMano} elegidas a mano` : '');
  return ok;
}

/* ── todo junto ─────────────────────────────────────────────────── */
function pintarOrigen() {
  const el = document.getElementById('nube-pill');
  if (!el) return;
  el.textContent = `Stock: ${ORIGEN.stock} · Organización: ${ORIGEN.org} · Ventiladores: ${ORIGEN.vent}`
    + (ORIGEN.precios ? ` · Precios: ${ORIGEN.precios}` : '')
    + (ORIGEN.fotos ? ` · Fotos: ${ORIGEN.fotos}` : '');
  el.classList.add('activo');
}

function pintarConexion() {
  const el = document.getElementById('estado-conexion');
  if (!el) return;
  const linea = (ok, txtOk, txtMal) => ok ? `<b>✓</b> ${txtOk}` : `<span class="mal">✕ ${txtMal}</span>`;
  el.innerHTML = [
    linea(CONEXION.n8n, 'Mail de stock y planillas: leídos en vivo por n8n', `n8n no respondió (${escHTML(CONEXION.error)}): se usa la última copia del equipo`),
    linea(CONEXION.ajustes, 'Ajustes del equipo: leídos', 'Ajustes del equipo: no se pudieron leer, se usan los de este navegador'),
    linea(puedeGuardar(), 'Tus cambios se guardan para todo el equipo', 'Tus cambios quedan solo en este navegador (guardan admin, líder y coordinación)'),
  ].join('<br>');
}

async function actualizarDesdeLaNube() {
  const btnNube = document.getElementById('btn-nube');
  if (btnNube) btnNube.disabled = true;
  try {
  showOverlay('LEYENDO LOS DATOS', 'Mail de stock, HUB, familias, ventiladores y precios…', false);
  Object.keys(_FOTO_PROMESA).forEach(k => delete _FOTO_PROMESA[k]);
  FOTOS_ESTADO = 'pendiente';
  const pFotos = listarFotos();
  pFotos.catch(() => {});
  if (!Object.keys(NUBE.clasifRespaldo).length) NUBE.clasifRespaldo = await jsonPublico('datos/clasificacion.json').catch(() => ({}));
  const F = await leerFuentes();
  await cargarAjustesCompartidos();
  pintarConexion();
  LISTA = F.lista;
  const deCopia = x => `copia del ${x.fecha} (${x.error})`;

  // Excel «org familias maestro» + HUB.
  NUBE.orgExcel = F.org.mapa || {};
  const orgTxt = !F.org.mapa ? `no se pudo leer el Excel de familias (${F.org.error})`
    : `Excel de familias modificado el ${fechaDe(F.org.modificado)}` + (F.org.vivo ? '' : `, ${deCopia(F.org)}`);
  try {
    if (!F.hub.filas) throw new Error(F.hub.error);
    armarOrganizacion(F.hub.filas);
    ORIGEN.org = `${orgTxt} + HUB ${F.hub.vivo ? 'en vivo' : deCopia(F.hub)}`
      + (Object.keys(OMITIR).length ? ` (${Object.keys(OMITIR).length} omitidos: A confirmar o MDD)` : '');
  } catch (e) {
    armarOrganizacion([['SKU', 'Nombre']]);       // queda solo el Excel de familias
    ORIGEN.org = `${orgTxt} · no se pudo leer el HUB (${e.message})`;
  }

  try {
    if (!F.vent.filas) throw new Error(F.vent.error);
    const n = armarVentiladores(F.vent.filas);
    ORIGEN.vent = F.vent.vivo ? `maestro en vivo (${n})` : `maestro, ${deCopia(F.vent)}`;
  } catch (e) { ORIGEN.vent = `no se pudo leer el maestro (${e.message})`; }

  try {
    if (!F.stock.filas) throw new Error(F.stock.error);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(F.stock.filas), 'DISPONIBILIDAD DE STOCK');
    const n = procesarLibroStock(wb, true);
    if (!n) throw new Error('el Excel no tiene productos');
    ORIGEN.stock = `${F.stock.origen} (${n} productos)`;
  } catch (e) { ORIGEN.stock = 'no se pudo leer el stock (' + e.message + '). Subí el Excel en «Personalizar y cargar a mano»'; }
  // v54 · Productos que NUNCA se muestran (ni en las hojas ni en «sin precio»):
  //   · muestras: todo lo que en la web de stock empieza con «MDD»
  //   · la lista fija de abajo (para sumar uno: SKU y su nombre)
  Object.keys(STOCK_MAP).forEach(k => {
    const sku = parseInt(k, 10);
    const nombre = String((STOCK_MAP[k] && STOCK_MAP[k].nombre) || '').trim();
    if (SKU_OCULTOS[sku]) OMITIR[sku] = SKU_OCULTOS[sku];
    else if (/^MDD\b/i.test(nombre)) OMITIR[sku] = 'MDD (muestra)';
  });

  // v57 · correcciones de clasificación
  Object.keys(CORREGIR_ORG).forEach(k => {
    if (FAMILIAS_MAP[k]) Object.assign(FAMILIAS_MAP[k], CORREGIR_ORG[k]);
  });

  // v55 · SKU que todavía no están en el HUB pero ya sabemos dónde van:
  // se ubican igual que un producto «hermano» de la misma colección.
  Object.keys(SKU_COMO).forEach(k => {
    const sku = parseInt(k, 10), [hermano, nombre] = SKU_COMO[k];
    if (FAMILIAS_MAP[sku] || !STOCK_MAP[k]) return;
    const base = FAMILIAS_MAP[hermano] ||
      { vert: 'Interior', fam: 'De Techo', subfam: 'Empotrable', coleccion: 'Numa', estado: 'Nuevo' };
    FAMILIAS_MAP[sku] = Object.assign({}, base, { nombre: (STOCK_MAP[k].nombre || nombre) });
  });

  // SKU con stock que no están en el HUB ni en el maestro de ventiladores:
  // si el archivo ya los tenía ubicados en una sección, van ahí.
  Object.keys(STOCK_MAP).forEach(k => {
    const sku = parseInt(k, 10);
    if (FAMILIAS_MAP[sku] || VENT_MAP[sku] || OMITIR[sku]) return;
    // Primero tu Excel de familias; si tampoco está ahí, el mapeo fijo viejo.
    const ex = (NUBE.orgExcel || {})[k];
    if (ex && (ex[0] || ex[1] || ex[2]) && estadoNormal(ex[5]) !== 'Omitir') {
      FAMILIAS_MAP[sku] = { nombre: ex[4] || '', vert: ex[0], fam: ex[1], subfam: ex[2],
        coleccion: ex[3] === '-' ? '' : ex[3],
        estado: estadoNormal(ex[5]) === 'Nuevo' ? 'Activo' : estadoNormal(ex[5]) };   // «Nuevo» sólo desde el HUB
      return;
    }
    const fijo = seccionFijaDe(sku);
    if (fijo) FAMILIAS_MAP[sku] = Object.assign(
      { nombre: '', subfam: '', fam: '', vert: '', coleccion: '', estado: 'Activo' }, fijo);
  });

  // Listas de precios: n8n devuelve solo qué SKU tienen precio.
  PRECIOS = F.precios.skus ? new Set(F.precios.skus) : null;
  PRECIOS_ORIGEN = !PRECIOS ? `no se pudo leer la lista (${F.precios.error})`
    : F.precios.vivo ? `en vivo (${PRECIOS.size} SKU con precio)` : deCopia(F.precios);
  const sumados = PRECIOS ? sumarPreciosDeLista(PRECIOS) : 0;
  if (sumados) PRECIOS_ORIGEN += ` + ${sumados} de la ${LISTA.origen}`;
  ORIGEN.precios = PRECIOS_ORIGEN;
  const ultimas = aplicarEstadosDeLista();
  if (ultimas) ORIGEN.org += ` · ${ultimas} pasan a «hasta agotar stock» por la ${LISTA.origen}`;
  PRECIOS_LAFT = F.preciosLaft.skus ? new Set(F.preciosLaft.skus) : null;
  ORIGEN.preciosLaft = !PRECIOS_LAFT ? `no se pudo leer la lista (${F.preciosLaft.error})`
    : F.preciosLaft.vivo ? `en vivo (${PRECIOS_LAFT.size} SKU con precio)` : deCopia(F.preciosLaft);
  chequearPrecios();

  hideOverlay();
  pintarOrigen();
  render();

  // Fotos: lista en vivo y después cada foto (sin trabar la pantalla).
  FOTOS_ESTADO = 'cargando';
  actualizarReporte();
  try {
    const lista = await pFotos;
    if (!lista.length) throw new Error('las carpetas no tienen PNG');
    armarCatalogoFotos(lista, `copia diaria del Drive (${lista.length} PNG)`);
  } catch (e) {
    console.warn('[FOTOS] Lista en vivo no disponible:', e.message);
    armarCatalogoFotos([], `no se pudo leer (${e.message})`);
  }
  if (btnNube) btnNube.disabled = false;
  await cargarFotosDelDrive();
  FOTOS_ESTADO = 'listas';
  pintarOrigen();
  render();
  // Al terminar la carga, si hay algo para revisar se abre el reporte solo.
  if (contarAlertas() > 0) abrirRevision();
  } finally {
    hideOverlay();
    if (btnNube) btnNube.disabled = false;
  }
}


/* ----------------------------------------------------------------
   FUNCIÓN AUXILIAR — definida arriba para evitar errores de orden
   ---------------------------------------------------------------- */

// Reemplazo de terminología comercial — aplica a títulos de secciones,
// nombres de productos, y cualquier texto visible en el PDF.
// El Excel original NO se modifica; el cambio es puramente de presentación.
function reemplazoTerminologia(texto) {
  if (!texto) return texto;
  return String(texto)
    .replace(/\bEMPOTRABLES\b/gi, 'EMBUTIDOS')
    .replace(/\bEMPOTRABLE\b/gi,  'EMBUTIDO');
}

function secPathHTML(path) {
  const parts = path;
  if (parts.length === 1) {
    return `<span class="sec-part-bold">${reemplazoTerminologia(parts[0])}</span>`;
  }
  // Pesos según posición:
  //   índice 0 (vertical: INTERIOR / EXTERIOR) → Bold 700
  //   índice 1 (familia)                        → SemiBold 600
  //   índice final (subfamilia)                 → Medium 500
  // Con 2 partes: índice 0 = bold, índice 1 = light (subfamilia).
  // Con 3 partes: índice 0 = bold, índice 1 = semibold, índice 2 = light.
  const clsMap = (i, total) => {
    if (i === 0) return 'sec-part-bold';
    if (i === total - 1) return 'sec-part-light';
    return 'sec-part-semibold';
  };
  let html = '';
  parts.forEach((p, i) => {
    html += `<span class="${clsMap(i, parts.length)}">${reemplazoTerminologia(p)}</span>`;
    if (i < parts.length - 1) html += `<span class="sec-part-sep"> | </span>`;
  });
  return html;
}

/* ----------------------------------------------------------------
   DATOS EMBEBIDOS — generados desde el Excel 21/04
   ---------------------------------------------------------------- */
const SECCIONES = [{"id":"pocket","path":["INTERIOR","POCKET"],"nuevos":[],"skus":[7177,7178,7179,7180,7181,7182,7183,7184,7185,7186,7187,7188,7189,7190,7191,7192,7193,7194,7195,7196,7197,7198,7199,7200]},{"id":"fieltro","path":["INTERIOR","FIELTRO"],"nuevos":[],"skus":[7068,7069,7070,7067,7072,7032,7033,7030,7031,7024,7025,7026,7027,7034,7035]},{"id":"cielo","path":["INTERIOR","CIELO"],"nuevos":[],"skus":[7215]},{"id":"lin_lineal","path":["INTERIOR","LINEALES","LINEAL"],"nuevos":[],"skus":[7010,7011,7012,7013,7014,7015,7016,7017,6853,6854,6656,6657,6658,6659,6660,6661,6662,6663,6765,6766,6664,6665,6812,6627]},{"id":"lin_union","path":["INTERIOR","LINEALES","UNIÓN"],"nuevos":[],"skus":[6853,6854,7018,7019,7020,7021,7022,7023,6675,6676,6671,6672,6673,6674,6699,6700,6734,6735]},{"id":"lin_acc","path":["INTERIOR","LINEALES","ACCESORIO"],"nuevos":[],"skus":[6691,6692,6637,6636,7238,7239,6635,6670,6668,6667,6666,6669,6693,6628,6686,6687,6697,6698]},{"id":"riel_riel","path":["INTERIOR","RIELES","RIEL"],"nuevos":[],"skus":[7229,7230,7231,7232,6586,6587,6610,6611,6584,6585,6608,6609,6582,6583,6606,6607]},{"id":"riel_barral","path":["INTERIOR","RIELES","BARRAL LED"],"nuevos":[],"skus":[6857,6858,6859,6860]},{"id":"riel_cabezal","path":["INTERIOR","RIELES","CABEZAL"],"nuevos":[],"skus":[6622,6621,6624,6623,6626,6625]},{"id":"riel_union","path":["INTERIOR","RIELES","UNIÓN"],"nuevos":[],"skus":[6570,6571,6594,6595,6572,6573,6596,6597,6580,6581,6604,6605,6578,6579,6602,6603,6600,6601,6574,6575,6598,6599,6576,6577,6563]},{"id":"riel_acc","path":["INTERIOR","RIELES","ACCESORIO"],"nuevos":[],"skus":[7171,7172,7226,7227,6568,6569,6688,6689,6722,6723,6726,6727,6592,6593,6564,6565,6588,6589,6566,6567,6590,6591,6644,6645,6646,6647,6648,6649,6650,6651,6652,6653,6654,6655,6810,6811,6563,7228]},{"id":"perf_perfil","path":["INTERIOR","PERFILES","PERFIL"],"nuevos":[],"skus":[6664,6665,6667,6628,6627,6812]},{"id":"perf_acc","path":["INTERIOR","PERFILES","ACCESORIO"],"nuevos":[],"skus":[6669,6668,6666,6693,6686,6687,6670,6635,6821,6822,6825]},{"id":"techo_cabezal","path":["INTERIOR","DE TECHO","CABEZAL"],"nuevos":[],"skus":[6826,6827,6828,6850,6851,6852,7036,7037,7038,7039,7040,7041,6612,6626,6625]},{"id":"techo_plafon","path":["INTERIOR","DE TECHO","PLAFÓN"],"nuevos":[],"skus":[6786,6787,6776,6778,6788,6789,6790,6791,6711,6712,6713,6715,6714,6767,6768,6769,6770,6771,6772,6773,6774,6775,6777,6780,6781,6782,6783,6784,6785,6798,6799,6849]},{"id":"techo_acc_plafon","path":["INTERIOR","DE TECHO","ACCESORIO"],"nuevos":[],"skus":[6829,6830,6716,6728,6612,6613,7220,7221,7222,7223]},{"id":"techo_cardanico","path":["INTERIOR","DE TECHO","CARDÁNICO"],"nuevos":[],"skus":[6441,6440,6449,6448,6457,6456,6465,6464,6445,6444,6453,6452,6461,6460,6469,6468,6443,6442,6451,6450,6459,6458,6467,6466,6447,6446,6455,6454,6463,6462,6471,6470]},{"id":"techo_empotrable","path":["INTERIOR","DE TECHO","EMBUTIDO"],"nuevos":[],"skus":[7201,7202,7203,7204,7205,7206,7118,7119,7120,7121,7122,7123,7124,7125,7126,7127,7128,6434,6435,6432,6433,6438,6439,6329,6330,6331,6332,6099,6100,6101,6679,6680,6681,6097,6098,6324,6325,6327,6328,6431,6096,6685,6106,6112,6113,6114,6115,6116,6117,6118,6119,6120,6122,6123,6427,6428,6131,6104,6105,6134,6135,6136,6132,6133,6125,6126,6127,6128,6129,6130,6138,6677,6678,6804,6805,6806,6807,6808,6809,6840,6841,6838,6839,6323,6102,6103,6682,6683,6684,6108,6109,6436,6437]},{"id":"techo_colgante","path":["INTERIOR","DE TECHO","COLGANTE"],"nuevos":[],"skus":[7211,7212,7213,7214,7044,7043,7042,7046,7047,7045,7079,7080,7081,7082,7085,7086,7087,7088,7083,7084,7077,7078,7050,7051,7052,7066,7054,7073,7057,7058,7059,7060,7061,7062,7063,7064,6802,6803,6800,6801,6794,6795,6796,6797,6792,6793,7074,7075,7076,7055,7056]},{"id":"techo_aplique","path":["INTERIOR","DE TECHO","APLIQUE"],"nuevos":[],"skus":[6838,6839,6840,6841,6847,6848,7114,7115,7117,7116,6736,6737,6738,6739,6740,6741,4196,4197,4198,4199,4200,4201,4202,4203,4232,4233,4204,4205,6025,6046,6045,7044,7043,6614,6615,6618,6619,6620,7028,7029]},{"id":"pared_empotrable","path":["INTERIOR","DE PARED","EMBUTIDO"],"nuevos":[],"skus":[6631,6632]},{"id":"pared_aplique","path":["INTERIOR","DE PARED","APLIQUE"],"nuevos":[],"skus":[4204,4205,6855,6856,6842,6843,6844,6845,6846,6868,6869,6870,6871,6495,6496,6497,6498,6499,7072,7108,7109,7093,7094,7089,7090,6025,7097,7098,7110,7111,7099,7100,7101,7102,7103,7104]},{"id":"piso_pie","path":["INTERIOR","DE PISO","DE PIE"],"nuevos":[],"skus":[6490,6491,6492,6493,6494,7095,7096]},{"id":"mesa","path":["INTERIOR","DE MESA"],"nuevos":[],"skus":[6485,6486,6487,6488,6489,7091,7092,7048]},{"id":"ext_pared_aplique","path":["EXTERIOR","DE PARED","APLIQUE"],"nuevos":[],"skus":[7176,6869,6843,6868,6844,6870,6871,6845,6846,4182,4183,6816,6724,6725,6720,6721,6718,6719,4169,4170,4179,4180,6383,4217,4189,6037,4177,4181,4185,4184,6633,6634,7109,7108,7110,7111,7099,7100,7101,7102,7103,7104,4188,4186,4244,6641]},{"id":"ext_pared_empotrable","path":["EXTERIOR","DE PARED","EMBUTIDO"],"nuevos":[],"skus":[6696,6695,6033,6032,6642,6035,6034]},{"id":"ext_techo_colgante","path":["EXTERIOR","DE TECHO","COLGANTE"],"nuevos":[],"skus":[4195]},{"id":"ext_techo_aplique","path":["EXTERIOR","DE TECHO","APLIQUE"],"nuevos":[],"skus":[7216,7217,7218,7219]},{"id":"ext_piso_bolardo","path":["EXTERIOR","DE PISO","BOLARDO"],"nuevos":[],"skus":[7105,7106,7107,7112,7113,6751,6756,4218,6639,6694,6761,6762,6638,6755,6753,6754]},{"id":"ext_piso_aplique","path":["EXTERIOR","DE PISO","APLIQUE"],"nuevos":[],"skus":[7133,7134,6757,6817]},{"id":"ext_piso_empotrable","path":["EXTERIOR","DE PISO","EMBUTIDO"],"nuevos":[],"skus":[6819,6820,6760,6036,6038,6758,6818,6039]},{"id":"ext_estaca_aplique","path":["EXTERIOR","ESTACAS","APLIQUE"],"nuevos":[],"skus":[6742,6743,6744,6745,6746,6747,6748,6749,6750,6813,6814,6815,6690,6640]},{"id":"ext_estaca_estaca","path":["EXTERIOR","ESTACAS","ESTACA"],"nuevos":[],"skus":[6031,6752]},{"id":"ext_estaca_acc","path":["EXTERIOR","ESTACAS","ACCESORIO"],"nuevos":[],"skus":[6821,6822,6825,6763,6643,6823,6824,6764,7224,7225]},{"id":"ventiladores","path":["VENTILADORES"],"nuevos":[],"skus":[6549,6558,6371,7130,6705,6706,6369,6368,6370,6553,6554,6557,6559,6548,6372,6374,6373,6382,7131,6707,6708,6710,6709,7132]}];
const STOCK_MAP = {};      // se llena con el Excel de stock

/* ----------------------------------------------------------------
   CONFIGURACIÓN
   ---------------------------------------------------------------- */
const CONFIG = {
  empresa: "LEUK",
  fotoBase: "fotos/",   // fallback: si no cargaste zip, busca en /fotos/SKU.jpg
};

// Mapa de fotos cargadas desde el zip: { sku: objectURL }
const PHOTO_MAP = {};
// SKU → id del archivo del Drive que se está mostrando (para el selector)
const FOTO_USADA = {};

// Log de diagnóstico — se llena al cargar el zip
let DIAG_LOG = [];

// Mapa de organización: { sku: { nombre, subfam, fam, vert, estado, coleccion } }
// Se carga desde el Excel "Organización de Familias y Colecciones"
// Si está vacío, se usa el mapeo manual de SECCIONES como fallback
let FAMILIAS_MAP = {};
const LS_KEY_FAMILIAS = 'leuk_familias_map';

/* ----------------------------------------------------------------
   HELPERS DE FECHA
   La fecha mostrada en la portada sale del <input type="date">.
   Se persiste en localStorage para que no se pierda entre sesiones.
   ---------------------------------------------------------------- */
const LS_KEY_FECHA = 'leuk_fecha_portada';

const MESES_ES = [
  'enero','febrero','marzo','abril','mayo','junio',
  'julio','agosto','septiembre','octubre','noviembre','diciembre'
];

// Devuelve la fecha actual del input, o la de hoy si está vacío
function getFechaElegida() {
  const el = document.getElementById('opt-fecha');
  if (el && el.value) {
    // input value = "YYYY-MM-DD" — lo parseamos como fecha local (sin TZ shift)
    const [y, m, d] = el.value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date();
}

// "27/04"  (formato que usa el subtítulo tipo "STOCK ACTUALIZADO LEUK 27/04")
function fechaCortaElegida() {
  const d = getFechaElegida();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

// "20 de abril de 2026"  (texto descriptivo bajo el subtítulo)
function fechaLargaElegida() {
  const d = getFechaElegida();
  return `${d.getDate()} de ${MESES_ES[d.getMonth()]} de ${d.getFullYear()}`;
}

// "2026-04-20"  (para el nombre del archivo PDF)
function fechaISOElegida() {
  const d = getFechaElegida();
  const y  = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${mm}-${dd}`;
}

// Se dispara cuando cambia el input de fecha
function onFechaChange() {
  const el = document.getElementById('opt-fecha');
  if (el && el.value) {
    LS.set(LS_KEY_FECHA, el.value);
  }
  render();
}

// Inicializa el input: restaura desde localStorage, o usa hoy como default
function initFecha() {
  const el = document.getElementById('opt-fecha');
  const saved = LS.get(LS_KEY_FECHA);
  if (saved) {
    el.value = saved;
  } else {
    const d = new Date();
    const y  = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    el.value = `${y}-${mm}-${dd}`;
  }
}

// Alias retrocompatibles — el nombre del PDF usa la fecha elegida
const fechaISO = fechaISOElegida;

// v52 · nombre de los archivos exportados: «STOCK TOTAL 24-11» (día-mes, sin año)
function nombreExport() {
  const d = getFechaElegida();
  return `STOCK TOTAL ${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/* ----------------------------------------------------------------
   HELPERS
   ---------------------------------------------------------------- */

// Devuelve el nombre tal cual viene del Excel, con un único reemplazo:
// Reemplaza terminología comercial en el nombre de un producto.
function abreviar(nombre) {
  return reemplazoTerminologia(String(nombre || '').trim());
}

/* ----------------------------------------------------------------
   NOTAS TÉCNICAS POR SKU
   Aclaración corta que se imprime como SEGUNDA LÍNEA debajo del nombre
   del producto, sólo para los SKUs listados acá. Si el SKU no aparece
   en este mapa, la tarjeta se arma igual que siempre (sin línea extra).

   Es una lista blanca deliberada: no se infiere nada del nombre ni del
   Excel. Para sumar una nota nueva, agregar la línea correspondiente.
   La nota se muestra únicamente si el SKU llegó a renderizarse, es decir
   si vino con stock en el Excel del día.
   ---------------------------------------------------------------- */
/* ----------------------------------------------------------------
   ESTADOS DE DISPONIBILIDAD
   ----------------------------------------------------------------
   Única fuente de verdad para las etiquetas de stock y para el punteo
   de referencias de la portada: los dos se generan desde esta tabla,
   así que no pueden quedar desfasados.

   El dato de entrada es el campo `disp` de STOCK_MAP, que ya viene del
   Excel de stock que se carga con el botón "Stock Excel". No hace falta
   ningún archivo adicional.

   La paleta parte de la del Excel (columna DISPONIBILIDAD) pero suaviza
   los tonos saturados para que los carteles no compitan con la foto del
   producto: ALTO conserva el verde original #A9D08E, MEDIO y BAJO pasan
   a pastel (#FBEF97 y #F8CBAD) y ÚLTIMAS UNIDADES —que en el Excel no
   tiene relleno— se muestra como STOCK MUY BAJO en gris K 20%.
   Los valores concretos viven en el CSS (.badge-disp-*).

   SIN STOCK no figura acá a propósito: esos productos no se renderizan,
   así que una etiqueta para ese estado nunca se vería.
   Los textos de referencia salen de las columnas J/K del Excel.
   ---------------------------------------------------------------- */
const ESTADOS_DISP = [
  { disp: 'ALTO',             etiqueta: 'Alto',     clase: 'badge-disp-alto',    ref: 'Más de 50 unidades en stock' },
  { disp: 'MEDIO',            etiqueta: 'Medio',    clase: 'badge-disp-medio',   ref: 'Entre 50 y 10 unidades en stock' },
  { disp: 'BAJO',             etiqueta: 'Bajo',     clase: 'badge-disp-bajo',    ref: 'Entre 10 y 5 unidades en stock' },
  { disp: 'ULTIMAS UNIDADES', etiqueta: 'Muy bajo', clase: 'badge-disp-ultimas', ref: 'Menos de 5 unidades en stock' },
];

// Índice por valor de `disp`. Se normaliza a mayúsculas y sin espacios
// sobrantes porque en el Excel algunos rótulos vienen con espacio final
// (por ejemplo "MEDIO ").
const ESTADO_DISP_POR_CLAVE = {};
ESTADOS_DISP.forEach(e => { ESTADO_DISP_POR_CLAVE[e.disp] = e; });

/* Sinónimos del Excel → nombre canónico de ESTADOS_DISP.
   El Excel de stock pasó a rotular "MUY BAJO STOCK" lo que antes decía
   "ULTIMAS UNIDADES" (su propia columna REFERENCIAS lo define igual:
   "menos de 5 unidades en stock"). Es el MISMO estado, así que se traduce
   en vez de agregar una fila nueva a ESTADOS_DISP: esa tabla también emite
   el punteo de referencias de la portada y quedarían dos líneas repitiendo
   el mismo rango. Se sigue aceptando el rótulo viejo por si vuelve a
   aparecer en un Excel anterior. */
const ALIAS_DISP = {
  'MUY BAJO STOCK': 'ULTIMAS UNIDADES',
};
const normalizarDisp = s => ALIAS_DISP[s] || s;

function estadoDisponibilidad(sku) {
  const p = STOCK_MAP[String(sku)];
  if (!p || !p.disp) return null;
  return ESTADO_DISP_POR_CLAVE[String(p.disp).trim().toUpperCase()] || null;
}

const NOTAS_SKU = {
  // --- v56 · productos de exterior que se muestran en una sección de interior
  //     (IP según el HUB y el Maestro Iluminación Leuk, 04/12/2026) ---
  '7526': 'IP65 - USO EXTERIOR',   // NUMA MODULO 8W 3000K
  '7527': 'IP65 - USO EXTERIOR',   // NUMA MODULO 8W 2700K
  '7530': 'IP65 - USO EXTERIOR',   // NUMA MODULO 15W 3000K
  '7531': 'IP65 - USO EXTERIOR',   // NUMA MODULO 15W 2700K
  '7428': 'IP44 - USO EXTERIOR',   // LOOP BL 3000K
  '7429': 'IP44 - USO EXTERIOR',   // LOOP NG 3000K
  '7430': 'IP44 - USO EXTERIOR',   // LOOP BL 2700K
  '7431': 'IP44 - USO EXTERIOR',   // LOOP NG 2700K

  // --- Adaptadores versión SLIM ---
  '7226': 'SLIM*',   // ACCESORIO ADAPTADOR 3EF II NG
  '7227': 'SLIM*',   // ACCESORIO ADAPTADOR 3EF II BL

  // --- Prisma IP20 (interior): existe gemelo IP44 para exterior ---
  '6736': '*DISPONIBLE EN VERSIÓN IP44 (USO EXTERIOR)',   // APLIQUE PRISMA NEGRO 12W 3CCT
  '6737': '*DISPONIBLE EN VERSIÓN IP44 (USO EXTERIOR)',   // APLIQUE PRISMA BLANCO 12W 3CCT
  '6847': '*DISPONIBLE EN VERSIÓN IP44 (USO EXTERIOR)',   // APLIQUE PRISMA BLANCO 20W 3CCT
  '6848': '*DISPONIBLE EN VERSIÓN IP44 (USO EXTERIOR)',   // APLIQUE PRISMA NEGRO 20W 3CCT

  // --- Prisma IP44 (exterior): existe gemelo IP20 para interior ---
  '7216': '*DISPONIBLE EN VERSIÓN IP20 (USO INTERIOR)',   // APLIQUE PRISMA BL 12W IP44
  '7217': '*DISPONIBLE EN VERSIÓN IP20 (USO INTERIOR)',   // APLIQUE PRISMA NG 12W IP44
  '7218': '*DISPONIBLE EN VERSIÓN IP20 (USO INTERIOR)',   // APLIQUE PRISMA BL 20W IP44
  '7219': '*DISPONIBLE EN VERSIÓN IP20 (USO INTERIOR)',   // APLIQUE PRISMA NG 20W IP44
  '7248': '*DISPONIBLE EN VERSIÓN IP20 (USO INTERIOR)',
  '7249': '*DISPONIBLE EN VERSIÓN IP20 (USO INTERIOR)',
};

/* ----------------------------------------------------------------
   NOTAS INTERACTIVAS — SALTO ENTRE VERSIONES
   ----------------------------------------------------------------
   Los PRISMA existen en dos versiones que viven en secciones distintas
   y lejanas del archivo (INTERIOR · DE TECHO · APLIQUE  vs
   EXTERIOR · DE TECHO · APLIQUE). El cliente no recorre todo el PDF,
   así que la nota de cada versión funciona como link a la otra.

   El destino NO se define por nombre de sección (los títulos se arman
   dinámicamente desde el Excel de familias y pueden cambiar): se define
   por SKU.

   MODO DE DESTINO — es distinto en cada dirección:
     • 'seccion'  (interior → exterior): los PRISMA de exterior son una
       familia chica y exclusiva, así que saltar al título de la sección
       muestra el conjunto completo de un vistazo.
     • 'producto' (exterior → interior): la sección INTERIOR · DE TECHO ·
       APLIQUE es enorme; caer en su título dejaría al PRISMA perdido
       entre decenas de productos. Se salta directo al PRIMER PRISMA de
       interior que aparezca en el documento.

   REGLA DE RECIPROCIDAD: la nota completa (texto + ícono) sólo se muestra
   si hay al menos UN producto de la otra punta en el archivo del día. Si
   una de las dos puntas quedó sin stock, la nota desaparece de ambos
   lados: no queda ni botón que no lleve a ningún lado ni una bajada que
   prometa una versión que no está publicada. Ver activarLinksNota().
   ---------------------------------------------------------------- */
const PRISMA_INTERIOR = ['6736', '6737', '6847', '6848'];
const PRISMA_EXTERIOR = ['7216', '7217', '7218', '7219', '7248', '7249'];

// SKU → { destinos: SKUs de la otra versión, modo: cómo aterrizar }
const LINKS_NOTA = {};
PRISMA_INTERIOR.forEach(sku => { LINKS_NOTA[sku] = { destinos: PRISMA_EXTERIOR, modo: 'seccion'  }; });
PRISMA_EXTERIOR.forEach(sku => { LINKS_NOTA[sku] = { destinos: PRISMA_INTERIOR, modo: 'producto' }; });

/* Ícono de puntero de mouse. SVG inline (verificado: html2canvas 1.4.1 lo
   rasteriza bien) con fill="currentColor" para que herede el verde de la
   nota automáticamente. */
const ICONO_CURSOR =
  '<svg class="nota-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<path d="M4 2 L4 19 L8.4 14.8 L11.3 21 L14 19.7 L11.1 13.6 L17.5 13.4 Z"/></svg>';

/* ----------------------------------------------------------------
   RENDER
   ---------------------------------------------------------------- */
/* ----------------------------------------------------------------
   CONSTRUIR SECCIONES DINÁMICAS desde FAMILIAS_MAP
   Si tenemos el archivo de organización cargado, generamos las secciones
   automáticamente agrupando por Vertical > Familia > Subfamilia.
   Si no, devolvemos el array SECCIONES estático como fallback.
   ---------------------------------------------------------------- */

// ====================================================================
// ORDEN ABSOLUTO DE SECCIONES — definido por el cliente
// Cada entrada es una lista [vertical, familia, subfamilia] o [vertical, 'COLECCIÓN', nombre]
// "VENTILADORES" es un caso especial al final (productos sin organización en el Excel)
// ====================================================================
const ORDEN_SECCIONES = [
  // VENTILADORES (v53 · temporada de verano): PRIMERA sección del archivo,
  // activos y «hasta agotar stock». Para volver a mandarlos al final, mover
  // esta línea debajo de la última sección de exterior.
  ['VENTILADORES LAFTDREN'],

  // INTERIOR
  ['INTERIOR', 'COLECCIÓN', 'POCKET'],          //  1
  ['INTERIOR', 'COLECCIÓN', 'FIELTRO'],         //  2
  ['INTERIOR', 'COLECCIÓN', 'CIELO'],           //  3
  ['INTERIOR', 'COLECCIÓN', 'DYNA'],            //  4  (ex Lineales|Lineal)
  ['INTERIOR', 'LINEALES', 'UNIÓN'],            //  5
  ['INTERIOR', 'LINEALES', 'ACCESORIO'],        //  6
  ['INTERIOR', 'RIELES', 'RIEL'],               //  7
  ['INTERIOR', 'RIELES', 'BARRAL LED'],         //  8
  ['INTERIOR', 'RIELES', 'CABEZAL'],            //  9
  ['INTERIOR', 'RIELES', 'UNIÓN'],              // 10
  ['INTERIOR', 'RIELES', 'ACCESORIO'],          // 11
  ['INTERIOR', 'COLECCIÓN', 'POLAR'],           // v45 · rieles magnéticos, junto a los rieles
  ['INTERIOR', 'PERFILES', 'PERFIL'],           // 12
  ['INTERIOR', 'PERFILES', 'ACCESORIO'],        // 13
  ['INTERIOR', 'DE TECHO', 'CABEZAL'],          // 14
  ['INTERIOR', 'DE TECHO', 'APLIQUE'],          // 15
  ['INTERIOR', 'DE TECHO', 'ACCESORIO'],        // 16
  ['INTERIOR', 'COLECCIÓN', 'CARDÁNICO'],       // 17
  ['INTERIOR', 'DE TECHO', 'EMPOTRABLE'],       // 18
  ['COLECCIÓN', 'DE TECHO', 'NUMA'],            // v48 · excepción: toda NUMA junta (interior + exterior), después de los embutidos
  ['INTERIOR', 'COLECCIÓN', 'SPY'],             // v51 · después de NUMA
  ['INTERIOR', 'COLECCIÓN', 'CONFORT VISUAL'],  // 19
  ['INTERIOR', 'DE TECHO', 'COLGANTE'],         // 20
  ['INTERIOR', 'COLECCIÓN', 'NIAO'],            // 21
  ['INTERIOR', 'DE PARED', 'EMPOTRABLE'],       // 22
  ['INTERIOR', 'DE PARED', 'APLIQUE'],          // 23
  ['INTERIOR', 'COLECCIÓN', 'ALABASTRO'],       // v51 · justo antes de «De Apoyo»
  ['INTERIOR', 'COLECCIÓN', 'PETRA'],           // v51 · junto a Alabastro
  ['INTERIOR', 'DE APOYO', 'MESA'],             // 24
  ['INTERIOR', 'DE APOYO', 'PIE'],              // 25
  // ← acá entran las secciones NUEVAS de interior que todavía no están en esta lista
  ['COLECCIÓN', 'DE TECHO', 'LOOP'],            // v50 · interior + exterior juntos, cierra interior

  // EXTERIOR
  ['EXTERIOR', 'COLECCIÓN', 'TERRA'],           // v50 · abre exterior
  ['EXTERIOR', 'DE PARED', 'APLIQUE'],          // 26
  ['EXTERIOR', 'COLECCIÓN', 'CATEN'],           // v45 · apliques de pared IP44, junto a los apliques
  ['EXTERIOR', 'DE PARED', 'EMPOTRABLE'],       // 27
  ['EXTERIOR', 'DE PISO', 'BOLARDO'],           // 28
  ['EXTERIOR', 'DE PISO', 'APLIQUE'],           // 29
  ['EXTERIOR', 'DE PISO', 'EMPOTRABLE'],        // 30
  ['EXTERIOR', 'DE TECHO', 'COLGANTE'],         // 31
  ['EXTERIOR', 'DE TECHO', 'APLIQUE'],          // 32
  ['EXTERIOR', 'DE TECHO', 'ACCESORIO'],        // v60 · justo después de Aplique
  ['EXTERIOR', 'COLECCIÓN', 'CHILL'],           // 33
  ['EXTERIOR', 'DE PISO', 'PROYECTOR'],         // (ex Estacas | Proyector)
  ['EXTERIOR', 'DE PISO', 'ESTACA'],            // (ex Estacas | Estaca)
  ['EXTERIOR', 'DE PISO', 'ACCESORIO'],         // (ex Estacas | Accesorio)
  ['EXTERIOR', 'ESTACAS', 'APLIQUE'],           // 34
  ['EXTERIOR', 'ESTACAS', 'PROYECTOR'],         // 35
  ['EXTERIOR', 'ESTACAS', 'ESTACA'],            // 36
  ['EXTERIOR', 'ESTACAS', 'ACCESORIO'],         // 37

  // ← acá entran las secciones NUEVAS de exterior (y las sin clasificar)
];

// Devuelve el índice exacto de una sección en ORDEN_SECCIONES, o 999 si no está
function indiceOrdenSeccion(path) {
  for (let i = 0; i < ORDEN_SECCIONES.length; i++) {
    const ref = ORDEN_SECCIONES[i];
    if (ref.length !== path.length) continue;
    let match = true;
    for (let j = 0; j < ref.length; j++) {
      if (ref[j] !== path[j]) { match = false; break; }
    }
    if (match) return i;
  }
  return 999;
}

// v50 · bloque fijo de algunas colecciones
const VERT_DE_COLECCION = { PETRA: 'INTERIOR', SPY: 'INTERIOR', ALABASTRO: 'INTERIOR', TERRA: 'EXTERIOR' };

function construirSeccionesDinamicas() {
  // Si no hay familias cargadas, fallback al mapeo estático
  if (Object.keys(FAMILIAS_MAP).length === 0) {
    console.log('[SECCIONES] Usando mapeo estático (no hay archivo de familias)');
    return SECCIONES;
  }

  // Detectar si un valor de "colección" es válido (no vacío, no "-")
  const tieneColeccion = c => {
    if (!c) return false;
    const s = String(c).trim();
    return s.length > 0 && s !== '-';
  };

  // Cada SKU se asigna a una key normalizada que coincide con ORDEN_SECCIONES
  // ej: ["INTERIOR","COLECCIÓN","FIELTRO"] o ["INTERIOR","DE TECHO","CABEZAL"]
  const grupos = {};   // keyStr → { path: [...], skus: [], nuevos: [] }
  const ventiladores = [];
  const ventiladoresDesc = [];   // del Maestro de Ventiladores, estado Discontinuo
  const sinClasificar = [];
  const seccionesNoListadas = {};  // combinaciones que aparecen pero no están en ORDEN_SECCIONES

  const claveDePath = path => path.join(' | ');

  for (const skuStr of Object.keys(STOCK_MAP)) {
    const sku = parseInt(skuStr);
    const org = FAMILIAS_MAP[sku];
    const stockProd = STOCK_MAP[skuStr];

    // Ventiladores Laftdren: los reconoce el Maestro de Ventiladores (el HUB
    // no los tiene). Su estado decide si van a «Disponible hasta agotar stock».
    if (typeof OMITIR !== 'undefined' && OMITIR[sku]) continue;   // A confirmar / MDD
    const vent = (typeof VENT_MAP !== 'undefined') ? VENT_MAP[sku] : null;
    if (vent && vent.estado === 'Omitir') continue;
    if (vent) {
      ventiladores.push(sku);
      if (vent.estado === 'Discontinuo') ventiladoresDesc.push(sku);
      continue;
    }

    // Sin entrada en familias → ventilador o sin clasificar
    if (!org) {
      if (stockProd.nombre && stockProd.nombre.toUpperCase().includes('VENTILADOR')) {
        ventiladores.push(sku);
      } else {
        sinClasificar.push(sku);
      }
      continue;
    }

    // Estado Discontinuo: ANTES se ocultaba. Ahora se muestra con el
    // cartel "ÚLTIMAS UNIDADES" y se ordena al final de su sección.

    const vert = (org.vert || '').toUpperCase();
    const fam    = (org.fam    || '?').toUpperCase();
    const subfam = (org.subfam || '?').toUpperCase();

    // Construir el path según si tiene colección o no
    let path;
    if (tieneColeccion(org.coleccion)) {
      const colName = String(org.coleccion).trim().toUpperCase();

      // REGLA ESPECIAL: La colección DYNA agrupa SOLO los productos lineales.
      // Las uniones / accesorios / perfiles DYNA salen a sus secciones normales:
      //   • Subfam Unión + Familia Lineales → INTERIOR | LINEALES | UNIÓN
      //   • Subfam Accesorio + Familia Lineales → INTERIOR | LINEALES | ACCESORIO
      //   • Subfam Perfil + Familia Perfiles → INTERIOR | PERFILES | PERFIL
      //   • Subfam Accesorio + Familia Perfiles → INTERIOR | PERFILES | ACCESORIO
      if (colName === 'DYNA' && subfam !== 'LINEAL') {
        path = [vert, fam, subfam];
      } else if (colName === 'NUMA' || colName === 'LOOP') {
        // EXCEPCIÓN NUMA (v48) y LOOP (v50): toda la colección va junta bajo
        // un solo título, sin separar Interior / Exterior.
        path = ['COLECCIÓN', 'DE TECHO', colName];
      } else {
        // Colecciones que van siempre en el mismo bloque, diga lo que diga la fila
        path = [VERT_DE_COLECCION[colName] || vert, 'COLECCIÓN', colName];
      }
    } else {
      path = [vert, fam, subfam];
    }

    const key = claveDePath(path);

    // Si la combinación no figura en ORDEN_SECCIONES, la guardamos aparte para alertar
    if (indiceOrdenSeccion(path) === 999) {
      if (!seccionesNoListadas[key]) {
        seccionesNoListadas[key] = { path, skus: [], nuevos: [], descontinuados: [] };
      }
      seccionesNoListadas[key].skus.push(sku);
      if (org.estado === 'Nuevo') seccionesNoListadas[key].nuevos.push(sku);
      if (org.estado === 'Discontinuo') seccionesNoListadas[key].descontinuados.push(sku);
      continue;
    }

    if (!grupos[key]) {
      grupos[key] = { path, skus: [], nuevos: [], descontinuados: [] };
    }
    grupos[key].skus.push(sku);
    if (org.estado === 'Nuevo') grupos[key].nuevos.push(sku);
    if (org.estado === 'Discontinuo') grupos[key].descontinuados.push(sku);
  }

  // Agregar VENTILADORES al grupo si hay
  if (ventiladores.length > 0) {
    grupos[claveDePath(['VENTILADORES LAFTDREN'])] = {
      path: ['VENTILADORES LAFTDREN'],
      skus: ventiladores,
      nuevos: ventiladores.filter(s => VENT_MAP[s] && VENT_MAP[s].estado === 'Nuevo'),
      descontinuados: ventiladoresDesc,
    };
  }

  // Construir el array final SIGUIENDO EXACTAMENTE el orden de ORDEN_SECCIONES.
  // v50: las secciones nuevas (no listadas) ya no van al final de todo:
  //   · las de INTERIOR, al cierre de interior (antes de LOOP)
  //   · las de EXTERIOR y las sin clasificar, antes de los ventiladores
  // Los ventiladores Laftdren quedan SIEMPRE últimos.
  const iLoop = ORDEN_SECCIONES.findIndex(p => p.join(' | ') === 'COLECCIÓN | DE TECHO | LOOP');
  // v53 · las secciones nuevas de exterior y las sin clasificar van al final de todo
  const iVent = ORDEN_SECCIONES.length;
  const lugar = [];
  for (const refPath of ORDEN_SECCIONES) {
    const key = claveDePath(refPath);
    if (grupos[key] && grupos[key].skus.length > 0) lugar.push({ orden: indiceOrdenSeccion(refPath), g: grupos[key] });
  }

  // Secciones que aparecen en datos pero no están en ORDEN_SECCIONES (warn)
  const noListadas = Object.values(seccionesNoListadas);
  if (noListadas.length > 0) {
    console.warn('[SECCIONES] Combinaciones encontradas en el Excel pero NO listadas en ORDEN_SECCIONES:');
    noListadas.forEach((g, i) => {
      console.warn(`  • ${g.path.join(' | ')}  (${g.skus.length} productos)`);
      const orden = g.path[0] === 'INTERIOR' ? iLoop - 0.5 + i / 1000 : iVent - 0.5 + i / 1000;
      lugar.push({ orden, g });
    });
  }

  // SKUs sin clasificar: antes de los ventiladores
  if (sinClasificar.length > 0) {
    lugar.push({ orden: iVent - 0.1, g: { path: ['OTROS', 'SIN CLASIFICAR'], nuevos: [], descontinuados: [], skus: sinClasificar } });
  }

  lugar.sort((a, b) => a.orden - b.orden);
  const secciones = lugar.map((x, i) => ({
    id: x.g.path.join(' | ') === 'OTROS | SIN CLASIFICAR' ? 'sin_clasificar' : 'sec_' + i,
    path: x.g.path,
    nuevos: x.g.nuevos,
    descontinuados: x.g.descontinuados || [],
    skus: x.g.skus,
  }));

  // ============================================================
  // ORDEN INTERNO PERSONALIZADO POR SECCIÓN
  // Reglas específicas pedidas por el cliente:
  //   • POCKET           : Empotrable → Aplique
  //   • FIELTRO          : Colgante → Plafón → Aplique
  //   • CHILL            : Proyector → Accesorio
  //   • CONFORT VISUAL   : KRONE primero (juntos), después el resto
  //   • RIELES|ACCESORIO : HOUSING y COBERTOR al final
  // ============================================================
  aplicarOrdenInterno(secciones);
  aplicarAjustesDeOrden(secciones);

  console.log(`[SECCIONES] ${secciones.length} secciones · ${ventiladores.length} ventiladores · ${sinClasificar.length} sin clasificar · ${noListadas.length} no listadas`);
  return secciones;
}

// Devuelve un peso para ordenar SKUs dentro de una sección por subfamilia
function pesoSubfamilia(sku, ordenSubfamilias) {
  const org = FAMILIAS_MAP[sku];
  if (!org) return 999;
  const subfam = (org.subfam || '').toLowerCase();
  for (let i = 0; i < ordenSubfamilias.length; i++) {
    if (subfam === ordenSubfamilias[i].toLowerCase()) return i;
  }
  return 999;
}

// Devuelve un peso para ordenar SKUs dentro de una sección por la línea de
// producto a la que pertenecen, según aparezca en el nombre. Sirve para
// mantener juntas las familias comerciales (LAIVA, KRONE…) dentro de una
// misma sección. Los que no coinciden con ninguna caen al final.
function pesoLinea(sku, ordenLineas) {
  const nombre = ((FAMILIAS_MAP[sku] && FAMILIAS_MAP[sku].nombre) ||
                  (STOCK_MAP[sku]    && STOCK_MAP[sku].nombre)    || '').toUpperCase();
  for (let i = 0; i < ordenLineas.length; i++) {
    if (nombre.includes(ordenLineas[i])) return i;
  }
  return 999;
}

// v57 · mueve SKU puntuales dentro de su sección (ver AJUSTES_ORDEN)
function aplicarAjustesDeOrden(secciones) {
  for (const regla of AJUSTES_ORDEN) {
    for (const sec of secciones) {
      for (const lista of [sec.skus, sec.descontinuados || []]) {
        const i = lista.indexOf(regla.sku);
        if (i < 0) continue;
        lista.splice(i, 1);
        const j = regla.antesDe != null ? lista.indexOf(regla.antesDe) : -1;
        if (j >= 0) lista.splice(j, 0, regla.sku);
        else lista.push(regla.sku);
      }
    }
  }
}

function aplicarOrdenInterno(secciones) {
  for (const sec of secciones) {
    const path = sec.path.join(' | ');

    // POCKET: Empotrable primero, después Aplique
    if (path === 'INTERIOR | COLECCIÓN | POCKET') {
      const orden = ['Empotrable', 'Aplique'];
      sec.skus.sort((a, b) => {
        const pa = pesoSubfamilia(a, orden);
        const pb = pesoSubfamilia(b, orden);
        if (pa !== pb) return pa - pb;
        return a - b;  // dentro del mismo grupo, por SKU
      });
    }

    // FIELTRO: Colgante → Plafón → Aplique
    else if (path === 'INTERIOR | COLECCIÓN | FIELTRO') {
      const orden = ['Colgante', 'Plafón', 'Aplique'];
      sec.skus.sort((a, b) => {
        const pa = pesoSubfamilia(a, orden);
        const pb = pesoSubfamilia(b, orden);
        if (pa !== pb) return pa - pb;
        return a - b;
      });
    }

    // CHILL: Proyector primero, después Accesorio
    else if (path === 'EXTERIOR | COLECCIÓN | CHILL') {
      const orden = ['Proyector', 'Accesorio'];
      sec.skus.sort((a, b) => {
        const pa = pesoSubfamilia(a, orden);
        const pb = pesoSubfamilia(b, orden);
        if (pa !== pb) return pa - pb;
        return a - b;
      });
    }

    // CONFORT VISUAL: LAIVA primero, después KRONE, después el resto.
    //
    // Por qué LAIVA va primero: las LAIVA nuevas (I y II) ya encabezan la
    // sección porque el render pone SIEMPRE los productos NUEVO al comienzo,
    // antes que el resto. Las LAIVA que no son nuevas (7065 / 7066) caían
    // al final del bloque "resto" y quedaban separadas de sus compañeras
    // por todas las KRONE y MIRACLE del medio. Poniéndolas al comienzo del
    // resto quedan pegadas a las nuevas y la línea se lee como un conjunto.
    //
    // Esto NO toca el criterio de nuevos-primero ni ninguna otra lógica:
    // sólo cambia el orden dentro de esta sección. KRONE sigue agrupada,
    // ahora detrás de LAIVA.
    else if (path === 'INTERIOR | COLECCIÓN | CONFORT VISUAL') {
      const orden = ['LAIVA', 'KRONE'];
      sec.skus.sort((a, b) => {
        const pa = pesoLinea(a, orden);
        const pb = pesoLinea(b, orden);
        if (pa !== pb) return pa - pb;
        return a - b;  // dentro de la misma línea, por SKU
      });
    }

    // Colecciones nuevas (v45): se agrupan por tipo de producto para que
    // la familia se lea como sistema (primero la pieza principal, después
    // cabezales/módulos y al final los accesorios).
    //   • POLAR / TERRA : Riel → Cabezal → Unión → Accesorio
    //   • NUMA          : Empotrable → Accesorio (módulos y lentes incluidos)
    //   • ALABASTRO     : Colgante → Mesa
    else if (/^(INTERIOR|EXTERIOR) \| COLECCIÓN \| (POLAR|TERRA)$/.test(path) ||
             path === 'COLECCIÓN | DE TECHO | NUMA' ||
             path === 'COLECCIÓN | DE TECHO | LOOP' ||
             path === 'INTERIOR | COLECCIÓN | SPY' ||
             path === 'INTERIOR | COLECCIÓN | ALABASTRO') {
      const orden = /POLAR|TERRA/.test(path) ? ['Riel', 'Cabezal', 'Unión', 'Accesorio']
                  : /NUMA/.test(path)        ? ['Empotrable', 'Accesorio']
                  : /LOOP|SPY/.test(path)    ? ['Empotrable', 'Aplique', 'Accesorio']
                  :                            ['Colgante', 'Mesa'];
      sec.skus.sort((a, b) => {
        const pa = pesoSubfamilia(a, orden);
        const pb = pesoSubfamilia(b, orden);
        if (pa !== pb) return pa - pb;
        return a - b;
      });
    }

    // INTERIOR | RIELES | ACCESORIO: HOUSING y COBERTOR al final
    else if (path === 'INTERIOR | RIELES | ACCESORIO') {
      sec.skus.sort((a, b) => {
        const nA = ((FAMILIAS_MAP[a] && FAMILIAS_MAP[a].nombre) || (STOCK_MAP[a] && STOCK_MAP[a].nombre) || '').toUpperCase();
        const nB = ((FAMILIAS_MAP[b] && FAMILIAS_MAP[b].nombre) || (STOCK_MAP[b] && STOCK_MAP[b].nombre) || '').toUpperCase();
        const aFinal = nA.includes('HOUSING') || nA.includes('COBERTOR');
        const bFinal = nB.includes('HOUSING') || nB.includes('COBERTOR');
        if (aFinal && !bFinal) return  1;
        if (!aFinal && bFinal) return -1;
        return 0;
      });
    }
  }
}

function render() {
  try {
    const hayFotos = Object.keys(PHOTO_MAP).length > 0;
    const area = document.getElementById('pdf-area');
    area.innerHTML = '';

    console.log(`[RENDER] STOCK_MAP: ${Object.keys(STOCK_MAP).length} productos · PHOTO_MAP: ${Object.keys(PHOTO_MAP).length} fotos`);

    // PORTADA (con logo custom si existe, o texto LEUK/GROUP de fallback)
    const logoHTML = CUSTOM.logoUrl
      ? `<img src="${CUSTOM.logoUrl}" class="leuk-logo-img-custom" alt="LEUK Group">`
      : `<div class="leuk-logo-txt">LEUK</div>
         <div class="leuk-logo-sub">GROUP</div>`;

    // Referencias: se arman desde ESTADOS_DISP, la misma tabla que emite
    // los badges de las tarjetas, así que la leyenda no puede quedar
    // desactualizada respecto de lo que realmente se imprime.
    // Se reparten en dos columnas partiendo la lista al medio, así que si
    // mañana se agrega o saca un estado el reparto se reacomoda solo.
    const mitad = Math.ceil(ESTADOS_DISP.length / 2);
    const columnaHTML = grupo => `
      <div class="ref-disp-col">
        ${grupo.map(e => `
          <span class="ref-disp-txt">${e.ref}</span>
          <span class="ref-disp-chip"><span class="badge-disp ${e.clase}">${e.etiqueta}</span></span>`
        ).join('')}
      </div>`;
    const refDispHTML = `
      <div class="ref-disp">
        <div class="ref-disp-inner">
          <div class="ref-disp-titulo">Referencias</div>
          <div class="ref-disp-cols">
            ${columnaHTML(ESTADOS_DISP.slice(0, mitad))}
            ${columnaHTML(ESTADOS_DISP.slice(mitad))}
          </div>
        </div>
      </div>`;

    const portada = document.createElement('div');
    portada.className = 'portada';
    portada.dataset.corte = 'portada';
    portada.innerHTML = `
      <div class="leuk-logo-wrap">${logoHTML}</div>
      <div class="titulo-stock">STOCK ACTUALIZADO LEUK ${fechaCortaElegida()}</div>
      ${refDispHTML}
    `;
    area.appendChild(portada);

    // Si no hay productos, avisar visualmente
    if (Object.keys(STOCK_MAP).length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding: 80px 40px; text-align: center; color: #888; font-size: 1rem;';
      empty.innerHTML = '<p style="margin-bottom: 12px; font-size: 1.2rem; color: #555;">⚠️ No hay productos cargados</p>' +
                        '<p>Subí un archivo Excel con la lista de stock para ver el catálogo.</p>';
      area.appendChild(empty);
      document.getElementById('st-prods').textContent = 0;
      document.getElementById('st-secs').textContent  = 0;
      document.getElementById('st-fecha').textContent = fechaLargaElegida();
      return;
    }

    // Contar productos visibles
    let totalMostrados = 0;

    // Set para evitar duplicados: cada SKU aparece solo en su PRIMERA sección
    const skusYaMostrados = new Set();

    // SECCIONES dinámicas si hay archivo de familias, fallback al estático si no
    const seccionesActivas = construirSeccionesDinamicas();

    // Iterar secciones
    seccionesActivas.forEach(sec => {
      // Filtrar: existe en stock + tiene stock + no fue mostrado en sección previa
      let skusVisibles = sec.skus.filter(sku => {
        if (skusYaMostrados.has(sku)) return false;     // dedupe
        if (SIN_PRECIO.has(Number(sku)) && !seMuestraSinPrecio(sku)) return false;  // sin precio: oculto salvo que se marque
        const p = STOCK_MAP[sku];
        if (!p) return false;
        if (p.disp === 'SIN STOCK') return false;
        return true;
      });
      if (skusVisibles.length === 0) return;

      // Marcar como mostrados
      skusVisibles.forEach(sku => skusYaMostrados.add(sku));

      const nuevosSet = new Set(sec.nuevos);
      const descontinuadosSet = new Set(sec.descontinuados || []);
      // Un SKU discontinuado nunca se trata como "nuevo" ni como "resto":
      // va siempre al bloque final con el cartel "ÚLTIMAS UNIDADES".
      const nuevosVisibles        = skusVisibles.filter(s => nuevosSet.has(s) && !descontinuadosSet.has(s));
      const descontinuadosVisibles = skusVisibles.filter(s => descontinuadosSet.has(s));
      const restoVisibles          = skusVisibles.filter(s => !nuevosSet.has(s) && !descontinuadosSet.has(s));

      // Caso borde: la familia entera está discontinuada (no queda ningún
      // producto activo). Ahí la banda de cierre quedaría inmediatamente
      // debajo del título de la familia, dando dos franjas grises pegadas
      // sin nada en el medio. En ese caso se fusionan en una sola banda:
      //   EXTERIOR | ESTACAS | ESTACA | DISPONIBLE HASTA AGOTAR STOCK
      const soloDescontinuados =
        descontinuadosVisibles.length > 0 &&
        (nuevosVisibles.length + restoVisibles.length) === 0;

      totalMostrados += skusVisibles.length;

      // Contenedor de sección
      const secEl = document.createElement('section');
      secEl.className = 'seccion';
      secEl.dataset.corte = sec.path.join(' | ');   // identifica la sección para los cortes guardados

      // Header de la sección
      const header = document.createElement('div');
      header.className = 'sec-header';
      // El texto de cierre se suma como un tramo más del título, con el
      // mismo separador. Va en .sec-part-bold, que es exactamente el mismo
      // estilo que usa .sub-header-txt en la banda separada, así que el
      // cartel se lee igual esté fusionado o no. Además .sec-part-bold ya
      // está en INVISIBLE_TEXT_SELECTORS: el texto sigue siendo buscable
      // en el PDF sin tocar nada más.
      header.innerHTML = secPathHTML(sec.path) + (soloDescontinuados
        ? '<span class="sec-part-sep"> | </span>' +
          '<span class="sec-part-bold">Disponible hasta agotar stock</span>'
        : '');
      secEl.appendChild(header);

      // Grilla de productos ACTIVOS.
      // Orden: 1) NUEVOS (badge verde) · 2) resto de activos.
      // Los discontinuados ya no van acá: desde v30 tienen su propio
      // bloque al cierre de la familia (ver más abajo).
      const grid = document.createElement('div');
      const claseGrid = 'product-grid' + (sec.id === 'ventiladores' ? ' grid-venti' : '');
      grid.className = claseGrid;

      nuevosVisibles.forEach(sku => {
        grid.appendChild(renderCard(sku, true, hayFotos));            // es nuevo → badge verde
      });
      restoVisibles.forEach(sku => {
        grid.appendChild(renderCard(sku, false, hayFotos));           // producto normal
      });

      // La grilla de activos sólo se agrega si tiene algo. Puede quedar
      // vacía si TODOS los productos de la familia están discontinuados:
      // en ese caso la sección muestra su título y directamente la banda
      // de "disponible hasta agotar stock".
      if (grid.children.length > 0) secEl.appendChild(grid);

      // CIERRE DE FAMILIA: productos discontinuados bajo su propia banda.
      // El título explica el estado del grupo entero, así que las tarjetas
      // no llevan cartel individual.
      // Si soloDescontinuados, el aviso ya se fusionó arriba en el título
      // de la familia y acá sólo va la grilla.
      if (descontinuadosVisibles.length > 0) {
        if (!soloDescontinuados) {
          const subHeader = document.createElement('div');
          subHeader.className = 'sub-header';
          subHeader.innerHTML = '<span class="sub-header-txt">Disponible hasta agotar stock</span>';
          secEl.appendChild(subHeader);
        }

        const gridDesc = document.createElement('div');
        gridDesc.className = claseGrid;
        descontinuadosVisibles.forEach(sku => {
          gridDesc.appendChild(renderCard(sku, false, hayFotos, true));
        });
        secEl.appendChild(gridDesc);
      }

      area.appendChild(secEl);
    });

    console.log(`[RENDER] ${totalMostrados} productos mostrados en el PDF`);

    // Actualizar stats
    document.getElementById('st-prods').textContent = totalMostrados;
    document.getElementById('st-secs').textContent  = seccionesActivas.length;
    document.getElementById('st-fecha').textContent = fechaLargaElegida();

    // Edición: enganchar click handlers + zonas de "+ insertar corte"
    attachCardClickHandler();
    attachInsertBreakZones();
    markFotosLoadedClass();
    actualizarReporte();
    activarLinksNota();
    // Si ya había una foto en el portapapeles antes del render (p.ej. cargaste
    // un Excel mientras tenías una foto copiada), sincronizar los botones nuevos.
    updatePasteButtons();
  } catch(err) {
    console.error('[RENDER] Error:', err);
    const area = document.getElementById('pdf-area');
    area.innerHTML = `<div style="padding: 80px 40px; text-align: center; color: #c00;">
      <p style="font-size: 1.2rem; margin-bottom: 12px;">⚠️ Error al renderizar</p>
      <p style="font-size: 0.85rem;">${err.message}</p>
      <p style="margin-top: 16px; font-size: 0.7rem; color: #888;">Mirá la consola del navegador (F12) para más detalles.</p>
    </div>`;
  }
}

function renderCard(sku, esNuevo, hayFotos, esDescontinuado) {
  const p = STOCK_MAP[sku];
  const card = document.createElement('div');
  card.className = 'product-card';
  card.dataset.sku = sku;
  card.dataset.cardId = `card-${sku}-${Math.random().toString(36).slice(2,7)}`;
  // Tamaño de foto guardado de una sesión anterior
  if (typeof FOTOS_ESCALA !== 'undefined' && FOTOS_ESCALA[String(sku)]) {
    card.dataset.photoScale = FOTOS_ESCALA[String(sku)];
    card.style.setProperty('--photo-scale', FOTOS_ESCALA[String(sku)]);
  }

  // El nombre se toma del Excel de Familias si está cargado (es más limpio,
  // sin specs técnicas). Si no está, usamos el del Excel de Stock como fallback.
  const orgInfo  = FAMILIAS_MAP[sku];
  let nombre    = (orgInfo && orgInfo.nombre) ? String(orgInfo.nombre).trim() : p.nombre;

  // Caso especial: ventiladores LAFTDREN — el prefijo "VENTILADOR DE TECHO LAFTDREN"
  // ya está implícito en el título de la sección, así que lo quitamos del nombre.
  // Ej: "VENTILADOR DE TECHO LAFTDREN 441 A" → "441 A"
  nombre = nombre.replace(/^VENTILADOR\s+DE\s+TECHO\s+LAFTDREN\s+/i, '').trim();
  // Con el Maestro de Ventiladores, el nombre sale de ahí ya sin «LAFTDREN».
  if (typeof VENT_MAP !== 'undefined' && VENT_MAP[sku] && VENT_MAP[sku].nombre) {
    nombre = VENT_MAP[sku].nombre;
  }

  const nombreCorto = abreviar(nombre);

  // Nota técnica opcional (ver NOTAS_SKU). Se inyecta DENTRO de .prod-name
  // como bloque, así cae siempre en su propia línea justo debajo del nombre,
  // sin importar si el nombre ocupó una o dos líneas.
  const notaSku   = NOTAS_SKU[String(sku)] || '';
  const linkCfg   = LINKS_NOTA[String(sku)] || null;
  let   notaHTML  = '';
  if (notaSku) {
    notaHTML = linkCfg
      // Candidata a link. activarLinksNota() confirma después del render si
      // la otra versión existe; si no, elimina la nota entera.
      ? `<span class="prod-nota prod-nota-link" data-destinos="${linkCfg.destinos.join(',')}"` +
        ` data-modo="${linkCfg.modo}"` +
        ` title="Ver la otra versión de este producto">${notaSku}${ICONO_CURSOR}</span>`
      : `<span class="prod-nota">${notaSku}</span>`;
  }

  let photoHTML = '';
  if (hayFotos && PHOTO_MAP[sku]) {
    // Foto extraída del zip
    photoHTML = `<img src="${PHOTO_MAP[sku]}" alt="${nombreCorto}" crossorigin="anonymous">`;
  } else if (hayFotos) {
    // No hay foto para este SKU → placeholder con "sin foto"
    photoHTML = `<div class="photo-placeholder" title="Falta foto del SKU ${sku}">◌</div>`;
  } else {
    // Sin fotos cargadas
    photoHTML = `<div class="photo-placeholder">◌</div>`;
  }

  // Pila de badges en la esquina superior derecha de la foto:
  // "Nuevo" arriba y el de disponibilidad debajo (ver .badge-stack).
  // Ya NO se emite el badge individual "Stock Final": desde v30 los
  // discontinuados van agrupados bajo la banda "DISPONIBLE HASTA AGOTAR
  // STOCK" al final de su familia, que cumple la misma función.
  const badges = [];
  if (esNuevo && !esDescontinuado) badges.push('<span class="badge-nuevo">Nuevo</span>');

  const estadoDisp = estadoDisponibilidad(sku);
  if (estadoDisp) {
    badges.push(`<span class="badge-disp ${estadoDisp.clase}">${estadoDisp.etiqueta}</span>`);
  }

  const estadoBadge = badges.length
    ? `<div class="badge-stack">${badges.join('')}</div>`
    : '';

  // Toolbar flotante (oculto hasta que se selecciona la tarjeta).
  // Acciones SOLO sobre la foto: la tarjeta (nombre + SKU) viene del Excel
  // y no se toca.
  const toolbarHTML = `
    <div class="foto-toolbar" onclick="event.stopPropagation()">
      <button type="button" title="Achicar foto (mantiene proporciones)" onclick="resizePhoto(this, -1)">➖</button>
      <button type="button" title="Agrandar foto (mantiene proporciones)" onclick="resizePhoto(this, +1)">➕</button>
      <button type="button" title="Copiar esta foto al portapapeles" onclick="copyPhoto(this)">📋 Copiar</button>
      <button type="button" class="btn-paste" title="Pegar la foto copiada en este recuadro" onclick="pastePhoto(this)" disabled>📥 Pegar</button>
      <button type="button" title="Elegir otra foto del Drive para este producto (queda guardada)" onclick="abrirSelectorFoto(this)">🖼️ Elegir</button>
      <button type="button" class="danger" title="Quitar la foto (queda placeholder)" onclick="deletePhoto(this)">🗑️ Borrar</button>
    </div>`;

  card.innerHTML = `
    ${toolbarHTML}
    ${estadoBadge}
    <div class="photo-box"><div class="photo-inner">${photoHTML}</div></div>
    <div class="prod-name" title="${nombre}${notaSku ? ' ' + notaSku : ''}">${nombreCorto}${notaHTML}</div>
    <div class="prod-sku">SKU ${sku}</div>
  `;
  return card;
}

/* ----------------------------------------------------------------
   NOTAS INTERACTIVAS — RESOLUCIÓN DE DESTINO
   ----------------------------------------------------------------
   Un "bloque" es un hijo directo de #pdf-area (portada o sección). Es la
   unidad que el exportador pega en el PDF, así que todo destino termina
   expresándose como bloque + desplazamiento dentro del bloque.
   ---------------------------------------------------------------- */

// Primera tarjeta de la lista que aparezca EN ORDEN DE DOCUMENTO.
// Ojo: no es el orden de la lista de SKUs. Dentro de una sección las
// tarjetas se reordenan (nuevos primero, discontinuados al final), así
// que el "primero que aparece en el PDF" hay que preguntárselo al DOM.
// querySelector con selectores separados por coma devuelve exactamente eso.
function primeraTarjetaDeSkus(skus) {
  const area = document.getElementById('pdf-area');
  if (!area || !skus || !skus.length) return null;
  const sel = skus.map(s => `.product-card[data-sku="${s}"]`).join(',');
  return area.querySelector(sel);
}

// Sube desde cualquier nodo hasta el hijo directo de #pdf-area.
function bloqueDe(el) {
  const area = document.getElementById('pdf-area');
  if (!area || !el) return null;
  let b = el;
  while (b.parentElement && b.parentElement !== area) b = b.parentElement;
  return (b.parentElement === area) ? b : null;
}

// Resuelve el destino de una nota a partir de sus data-attributes.
// Devuelve { ancla, bloque } o null si la otra versión no está publicada.
//   modo 'producto' → el ancla es la tarjeta (aterriza sobre el producto)
//   modo 'seccion'  → el ancla es el bloque  (aterriza en el título)
function destinoDeNota(destinos, modo) {
  const card = primeraTarjetaDeSkus(destinos);
  if (!card) return null;
  const bloque = bloqueDe(card);
  if (!bloque) return null;
  return { ancla: (modo === 'producto' ? card : bloque), bloque };
}

function destinoDeElemento(el) {
  const destinos = (el.dataset.destinos || '').split(',').filter(Boolean);
  return destinoDeNota(destinos, el.dataset.modo);
}

// Después de cada render: la nota sobrevive SÓLO si la otra versión existe
// en el archivo del día. Si no, se elimina completa (texto + ícono), para
// no publicar una bajada que promete algo que no está ni un botón que no
// lleva a ningún lado. Como la regla es recíproca y ambos grupos se
// apuntan entre sí, alcanza con que una punta quede vacía para que las
// notas desaparezcan de los dos lados.
function activarLinksNota() {
  const area = document.getElementById('pdf-area');
  if (!area) return;
  let vivas = 0, quitadas = 0;
  area.querySelectorAll('.prod-nota-link').forEach(el => {
    if (destinoDeElemento(el)) { vivas++; return; }
    el.remove();
    quitadas++;
  });
  console.log(`[NOTAS] interactivas: ${vivas} · quitadas por falta de la otra versión: ${quitadas}`);
}

// Click en la nota dentro del preview: scrollear al destino y resaltar un
// instante las tarjetas de la otra versión.
function irADestinoNota(el) {
  const destino = destinoDeElemento(el);
  if (!destino) return;
  const esProducto = el.dataset.modo === 'producto';
  destino.ancla.scrollIntoView({
    behavior: 'smooth',
    // Sobre un producto puntual conviene centrarlo; sobre una sección
    // entera, arrancar desde el título.
    block: esProducto ? 'center' : 'start'
  });
  const skus = (el.dataset.destinos || '').split(',').filter(Boolean);
  skus.forEach(sku => {
    const c = document.querySelector(`#pdf-area .product-card[data-sku="${sku}"]`);
    if (!c) return;
    c.classList.remove('nota-flash');
    void c.offsetWidth;              // forzar reinicio de la animación
    c.classList.add('nota-flash');
    setTimeout(() => c.classList.remove('nota-flash'), 1700);
  });
}

/* ----------------------------------------------------------------
   PERSONALIZACIÓN: LOGO + TIPOGRAFÍAS
   Guardamos logo como base64 y fuentes como base64 en localStorage
   para que no haya que re-subirlos cada vez.
   ---------------------------------------------------------------- */
const CUSTOM = {
  logoUrl: null,      // objectURL del logo cargado
  fonts: {            // nombres de familia custom activas
    titulo: null,
    nombre: null,
    sku:    null,
  }
};

const LS_KEY_LOGO  = 'leuk_custom_logo';
const LS_KEY_FONTS = 'leuk_custom_fonts';

// Convierte un File a base64 string (sin prefijo data:)
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload  = () => resolve(r.result);   // r.result ya viene como data URL
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function toggleCustom() {
  const panel = document.getElementById('panel-custom');
  const btn   = document.getElementById('btn-custom');
  panel.classList.toggle('on');
  btn.classList.toggle('activo');
}

/* ----- LOGO ----- */
async function loadLogo(file) {
  if (!file) return;
  try {
    const dataUrl = await fileToBase64(file);
    applyLogo(dataUrl, file.name);
    localStorage.setItem(LS_KEY_LOGO, JSON.stringify({ dataUrl, name: file.name }));
  } catch(err) {
    alert('Error cargando el logo: ' + err.message);
  }
}

function applyLogo(dataUrl, filename) {
  CUSTOM.logoUrl = dataUrl;
  const preview = document.getElementById('preview-logo');
  preview.src = dataUrl;
  preview.style.display = 'block';
  document.getElementById('up-logo').classList.add('loaded');
  document.getElementById('up-logo-txt').textContent = '✓ ' + (filename || 'logo cargado');
  render();
}

/* ----- FUENTES ----- */
async function loadFont(file, tipo) {
  if (!file) return;
  if (!['titulo','nombre','sku'].includes(tipo)) return;

  try {
    const dataUrl  = await fileToBase64(file);
    await applyFont(dataUrl, file.name, tipo);

    // Persistir
    const saved = JSON.parse(localStorage.getItem(LS_KEY_FONTS) || '{}');
    saved[tipo] = { dataUrl, name: file.name };
    localStorage.setItem(LS_KEY_FONTS, JSON.stringify(saved));
  } catch(err) {
    alert(`Error cargando la fuente (${tipo}): ${err.message}`);
  }
}

async function applyFont(dataUrl, filename, tipo) {
  // Convertir data URL → ArrayBuffer para FontFace
  const buf  = dataUrlABuffer(dataUrl);

  const familyName = `leuk-custom-${tipo}`;
  const face = new FontFace(familyName, buf);
  await face.load();
  document.fonts.add(face);

  CUSTOM.fonts[tipo] = familyName;

  // Aplicar al CSS var
  document.documentElement.style.setProperty(
    `--font-${tipo}`,
    `"${familyName}", sans-serif`
  );

  // Update UI
  document.getElementById(`up-font-${tipo}`).classList.add('loaded');
  document.getElementById(`up-font-${tipo}-txt`).textContent = '✓ ' + (filename || 'fuente cargada');

  // El preview del panel de control se refresca solo por CSS var,
  // pero forzamos render para que actualicen las tarjetas del PDF
  render();
}

/* ----- RESET ----- */
async function resetCustom() {
  if (!(await preguntar('¿Quitar logo y tipografías personalizadas y volver a los valores por defecto?', 'Quitar', 'Cancelar'))) return;

  LS.del(LS_KEY_LOGO);
  LS.del(LS_KEY_FONTS);

  CUSTOM.logoUrl = null;
  CUSTOM.fonts = { titulo:null, nombre:null, sku:null };

  // Limpiar CSS vars (vuelven a los defaults Barlow)
  document.documentElement.style.removeProperty('--font-titulo');
  document.documentElement.style.removeProperty('--font-nombre');
  document.documentElement.style.removeProperty('--font-sku');

  // Limpiar UI
  const preview = document.getElementById('preview-logo');
  preview.style.display = 'none';
  preview.src = '';

  ['logo','font-titulo','font-nombre','font-sku'].forEach(id => {
    const el  = document.getElementById('up-' + id);
    const txt = document.getElementById('up-' + id + '-txt');
    if (el)  el.classList.remove('loaded');
    if (txt) txt.textContent = id === 'logo'
      ? 'Elegir PNG / JPG / SVG…'
      : 'Elegir TTF / OTF / WOFF…';
  });

  render();
}

/* ----- RESTAURAR DESDE LOCALSTORAGE AL INICIAR ----- */
async function restoreCustom() {
  // Logo
  try {
    const raw = localStorage.getItem(LS_KEY_LOGO);
    if (raw) {
      const { dataUrl, name } = JSON.parse(raw);
      applyLogo(dataUrl, name);
    }
  } catch {}

  // Fuentes
  try {
    const raw = localStorage.getItem(LS_KEY_FONTS);
    if (raw) {
      const saved = JSON.parse(raw);
      for (const tipo of ['titulo','nombre','sku']) {
        if (saved[tipo]) {
          try {
            await applyFont(saved[tipo].dataUrl, saved[tipo].name, tipo);
          } catch(err) {
            console.warn(`No se pudo restaurar la fuente ${tipo}:`, err);
          }
        }
      }
    }
  } catch {}
}

/* ----------------------------------------------------------------
   OVERLAY HELPERS
   ---------------------------------------------------------------- */
function showOverlay(title, sub, withBar) {
  document.getElementById('ov-title').textContent = title;
  document.getElementById('ov-sub').textContent = sub;
  document.getElementById('ov-bar-wrap').style.display = withBar ? 'block' : 'none';
  document.getElementById('ov-bar').style.width = '0%';
  document.getElementById('overlay').classList.add('on');
}
function updateOverlayProgress(pct, sub) {
  document.getElementById('ov-bar').style.width = pct + '%';
  if (sub) document.getElementById('ov-sub').textContent = sub;
}
function hideOverlay() {
  document.getElementById('overlay').classList.remove('on');
}
function updateFotosPill() {
  const count = Object.keys(PHOTO_MAP).length;
  const pill = document.getElementById('fotos-pill');
  if (count > 0) {
    pill.classList.add('activo');
    pill.textContent = count + ' fotos cargadas';
  } else {
    pill.classList.remove('activo');
    pill.textContent = 'Sin fotos cargadas';
  }
}

/* ----------------------------------------------------------------
   CARGAR EXCEL DE ORGANIZACIÓN DE FAMILIAS
   Estructura esperada: SKU | Nombre | Subfamilia | Familia | Vertical | Colección | Estado
   El "Estado" determina si el producto es Nuevo / Activo / Discontinuo
   La sección del PDF se construye como: Vertical > Familia > Subfamilia
   ---------------------------------------------------------------- */
function updateFamiliasPill() {
  const count = Object.keys(FAMILIAS_MAP).length;
  const pill = document.getElementById('familias-pill');
  if (count > 0) {
    pill.classList.add('activo');
    pill.textContent = count + ' SKUs en organización';
  } else {
    pill.classList.remove('activo');
    pill.textContent = 'Sin familias cargadas';
  }
}

function loadFamilias(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = e => {
    try {
      console.log('[FAMILIAS] Iniciando lectura:', file.name);
      const wb = XLSX.read(e.target.result, { type: 'array' });
      console.log('[FAMILIAS] Hojas:', wb.SheetNames);

      const ws = wb.Sheets['Luminaría'] || wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

      // Detectar fila de header
      let headerRow = -1;
      for (let i = 0; i < Math.min(rows.length, 5); i++) {
        const row = rows[i] || [];
        const txt = row.map(c => String(c||'').toLowerCase()).join(' ');
        if (txt.includes('sku') && txt.includes('nombre') && txt.includes('subfamilia')) {
          headerRow = i; break;
        }
      }
      if (headerRow < 0) {
        alert('⚠️ No se reconoce la estructura del archivo de familias.\nEl archivo debe tener columnas: SKU, Nombre, Subfamilia, Familia, Vertical, Colección, Estado');
        return;
      }

      const headers = rows[headerRow].map(h => String(h||'').toLowerCase().trim());
      const idxSKU       = headers.findIndex(h => h === 'sku');
      const idxNombre    = headers.findIndex(h => h === 'nombre');
      const idxSubfam    = headers.findIndex(h => h.includes('subfamilia'));
      const idxFamilia   = headers.findIndex(h => h === 'familia');
      const idxVertical  = headers.findIndex(h => h === 'vertical');
      const idxColeccion = headers.findIndex(h => h.includes('colecc'));
      const idxEstado    = headers.findIndex(h => h === 'estado');

      console.log('[FAMILIAS] Columnas:', { idxSKU, idxNombre, idxSubfam, idxFamilia, idxVertical, idxColeccion, idxEstado });

      const nuevoMap = {};
      let conteoEstados = {};

      for (let i = headerRow + 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row) continue;
        const skuRaw = row[idxSKU];
        const skuVal = typeof skuRaw === 'number' ? skuRaw : parseFloat(String(skuRaw || '').trim());
        if (!skuVal || isNaN(skuVal)) continue;

        const estado = String(row[idxEstado] || '').trim();
        nuevoMap[Math.round(skuVal)] = {
          nombre:    row[idxNombre] || '',
          subfam:    row[idxSubfam] || '',
          fam:       row[idxFamilia] || '',
          vert:      row[idxVertical] || '',
          coleccion: row[idxColeccion] || '',
          estado:    estado,
        };
        conteoEstados[estado] = (conteoEstados[estado] || 0) + 1;
      }

      console.log(`[FAMILIAS] Total parseados: ${Object.keys(nuevoMap).length}`);
      console.log('[FAMILIAS] Estados:', conteoEstados);

      if (Object.keys(nuevoMap).length === 0) {
        alert('⚠️ No se encontraron SKUs en el archivo. Verificá que tenga la estructura correcta.');
        return;
      }

      // Reemplazar
      Object.keys(FAMILIAS_MAP).forEach(k => delete FAMILIAS_MAP[k]);
      Object.assign(FAMILIAS_MAP, nuevoMap);

      // Persistir en localStorage (puede pesar bastante, usamos try/catch)
      try {
        localStorage.setItem(LS_KEY_FAMILIAS, JSON.stringify(nuevoMap));
      } catch(err) {
        console.warn('[FAMILIAS] No se pudo persistir en localStorage:', err);
      }

      updateFamiliasPill();

      // Cuántos SKUs del stock están mapeados
      const skusStock = new Set(Object.keys(STOCK_MAP).map(Number));
      const skusOrg   = new Set(Object.keys(nuevoMap).map(Number));
      const enAmbos   = [...skusStock].filter(s => skusOrg.has(s));
      const sinMapeo  = [...skusStock].filter(s => !skusOrg.has(s));

      let msg = `✓ Familias cargadas correctamente.\n\n`;
      msg += `Total SKUs en archivo: ${skusOrg.size}\n`;
      msg += `SKUs del stock con mapeo: ${enAmbos.length}\n`;
      msg += `SKUs del stock SIN mapeo: ${sinMapeo.length}\n\n`;
      msg += `Estados:\n`;
      for (const [e, n] of Object.entries(conteoEstados)) msg += `  • ${e}: ${n}\n`;
      if (sinMapeo.length > 0 && sinMapeo.length <= 30) {
        msg += `\nSKUs sin mapeo:\n`;
        sinMapeo.slice(0, 10).forEach(s => msg += `  • ${s}\n`);
        if (sinMapeo.length > 10) msg += `  ... y ${sinMapeo.length - 10} más (estos van a "Sin clasificar")\n`;
      }
      alert(msg);

      render();
    } catch(err) {
      console.error('[FAMILIAS] Error:', err);
      alert('Error leyendo el Excel de familias: ' + err.message);
    }
  };
  r.readAsArrayBuffer(file);
}

function restoreFamilias() {
  try {
    const raw = localStorage.getItem(LS_KEY_FAMILIAS);
    if (!raw) return;
    const data = JSON.parse(raw);
    Object.keys(FAMILIAS_MAP).forEach(k => delete FAMILIAS_MAP[k]);
    Object.assign(FAMILIAS_MAP, data);
    updateFamiliasPill();
    console.log(`[FAMILIAS] Restaurado desde localStorage: ${Object.keys(FAMILIAS_MAP).length} SKUs`);
  } catch(err) {
    console.warn('[FAMILIAS] Error restaurando:', err);
  }
}


/* ----------------------------------------------------------------
   LEER EXCEL DE STOCK — versión ULTRA permisiva
   Detecta columnas SKU / Nombre / Disponibilidad de 3 formas:
     1. Por header: busca "SKU" y "DISPONIBILIDAD" en las primeras 10 filas
     2. Por contenido: busca columnas con valores ALTO/MEDIO/BAJO/SIN STOCK
     3. Si todo falla, vuelca un dump de las primeras 10 filas para diagnóstico
   ---------------------------------------------------------------- */
/* El análisis del libro de stock, separado de la lectura del archivo: lo
   usan tanto el botón manual como la lectura en vivo desde Google Sheets.
   Devuelve cuántos productos encontró (0 = no tocó nada). */
function procesarLibroStock(wb, silencioso) {
    const nuevoMap = {};
    let totalFilasEscaneadas = 0;
    const dumpHojas = [];   // para diagnóstico si falla todo

    // 'MUY BAJO STOCK' es como el Excel rotula hoy a 'ULTIMAS UNIDADES'
    // (ver ALIAS_DISP). Tiene que estar acá o esos productos ni siquiera
    // pasan el filtro de fila y desaparecen del PDF.
    const VALORES_DISP = ['ALTO','MEDIO','BAJO','ULTIMAS UNIDADES','SIN STOCK','ÚLTIMAS UNIDADES','ULTIMAS','ÚLTIMAS','MUY BAJO STOCK','SIN','S/STOCK'];

    const esValorDisp = v => {
      if (!v) return false;
      const s = String(v).trim().toUpperCase();
      return VALORES_DISP.some(d => s === d || s.startsWith(d));
    };

    // Igual que VALORES_DISP pero para comparación EXACTA: sirve para
    // decidir si una celda ES un rótulo de disponibilidad y no un nombre
    // de producto que casualmente empieza igual (SINTRA, ULTRA…).
    const DISP_EXACTOS = new Set(['ALTO','MEDIO','BAJO','SIN STOCK','ULTIMAS UNIDADES',
      'ÚLTIMAS UNIDADES','ULTIMAS','ÚLTIMAS','MUY BAJO STOCK','S/STOCK','SIN']);

    const esDispExacto = v => {
      if (!v) return false;
      return DISP_EXACTOS.has(String(v).trim().toUpperCase());
    };

    // Recorrer todas las hojas
    wb.SheetNames.forEach(nombreHoja => {
      const ws = wb.Sheets[nombreHoja];
      if (!ws) return;
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, blankrows: false });
      totalFilasEscaneadas += rows.length;

      console.log(`\n[XLSX] === Hoja "${nombreHoja}" - ${rows.length} filas ===`);
      if (rows.length > 0) {
        console.log('[XLSX] Primera fila:', JSON.stringify(rows[0]));
        console.log('[XLSX] Segunda fila:', JSON.stringify(rows[1]));
      }

      // Guardar dump por si falla todo
      dumpHojas.push({
        nombre: nombreHoja,
        totalFilas: rows.length,
        primerasFilas: rows.slice(0, 5)
      });

      const tripletas = [];

      // ESTRATEGIA 1: Buscar headers "SKU" y "DISPONIBILIDAD"
      for (let rowIdx = 0; rowIdx < Math.min(rows.length, 10); rowIdx++) {
        const row = rows[rowIdx] || [];
        for (let c = 0; c < row.length; c++) {
          const cell = row[c];
          if (!cell) continue;
          const norm = String(cell).trim().toUpperCase();
          if (norm === 'SKU' || norm === 'CÓDIGO' || norm === 'CODIGO') {
            // Buscar "DISPONIBILIDAD" a la derecha
            for (let d = c + 1; d < Math.min(c + 6, row.length); d++) {
              const cc = row[d];
              if (cc && String(cc).trim().toUpperCase().includes('DISPONIB')) {
                if (!tripletas.some(t => t.skuCol === c)) {
                  tripletas.push({ skuCol: c, nomCol: c + 1, dispCol: d, metodo: 'header' });
                }
                break;
              }
            }
          }
        }
      }

      // ESTRATEGIA 2: Si no encontró por header, buscar por contenido
      // Una columna es "Disponibilidad" si tiene >5 valores ALTO/MEDIO/BAJO/SIN STOCK
      if (tripletas.length === 0 && rows.length > 5) {
        const numCols = Math.max(...rows.map(r => (r || []).length));
        const conteoDisp = new Array(numCols).fill(0);
        // Conteo estricto: cuántas celdas de la columna son EXACTAMENTE un
        // rótulo de disponibilidad. Se usa para descartar tripletas falsas
        // (ver más abajo); no reemplaza a conteoDisp, que sigue siendo el
        // criterio permisivo para detectar la columna de disponibilidad.
        const conteoDispExacto = new Array(numCols).fill(0);

        rows.forEach(row => {
          if (!row) return;
          for (let c = 0; c < numCols; c++) {
            if (esValorDisp(row[c]))   conteoDisp[c]++;
            if (esDispExacto(row[c]))  conteoDispExacto[c]++;
          }
        });

        console.log('[XLSX] Conteo de valores tipo disponibilidad por columna:', conteoDisp);

        // Para cada columna que parece disponibilidad, asumir que SKU está 2 a la izquierda y Nombre 1 a la izquierda
        conteoDisp.forEach((conteo, dispCol) => {
          if (conteo >= 5 && dispCol >= 2) {
            const skuCol = dispCol - 2;
            const nomCol = dispCol - 1;

            // La columna candidata a NOMBRE no puede ser, a su vez, una
            // columna de disponibilidad. Sin este chequeo las hojas de log
            // del Excel de stock (LOG_CAMBIOS: Fecha | SKU | Anterior | Nuevo)
            // se leen como si fueran una tabla de productos: "Anterior" pasa
            // por nombre y "Nuevo" por disponibilidad, y cada fila del log
            // pisa el dato real del SKU en nuevoMap. El filtro por fila que
            // hay más abajo no alcanza, porque sólo descarta los rótulos
            // conocidos: un valor como "MUY BAJO STOCK" se cuela como nombre
            // y arrastra la disponibilidad vieja del log (ej. SKU 6843, que
            // con stock MEDIO quedaba marcado SIN STOCK y desaparecía del PDF).
            if (conteoDispExacto[nomCol] >= 5) {
              console.log(`[XLSX] Descartada tripleta ${skuCol}/${nomCol}/${dispCol}: la columna ${nomCol} es de disponibilidad, no de nombres.`);
              return;
            }

            if (!tripletas.some(t => t.skuCol === skuCol)) {
              tripletas.push({ skuCol, nomCol, dispCol, metodo: 'contenido' });
            }
          }
        });
      }

      console.log(`[XLSX] Tripletas detectadas en "${nombreHoja}":`, tripletas);

      // Extraer productos
      let productosHoja = 0;
      rows.forEach((row, rowIdx) => {
        if (!row) return;
        tripletas.forEach(({ skuCol, nomCol, dispCol }) => {
          const sku = row[skuCol];
          const nom = row[nomCol];
          const dis = row[dispCol];
          if (!nom || !dis) return;

          let skuNum = null;
          if (typeof sku === 'number') skuNum = Math.round(sku);
          else if (typeof sku === 'string' && /^\d+$/.test(sku.trim())) skuNum = parseInt(sku.trim());

          // Rechazar valores fuera del rango realista de SKUs (evita fechas Excel ~46000)
          if (!skuNum || skuNum < 1000 || skuNum > 19999) return;

          // Validar que la disponibilidad parezca un valor válido
          const dispStr = String(dis).trim().toUpperCase();
          if (!esValorDisp(dispStr)) return;

          const clean = String(nom).replace(/\s*LEUK\s*$/i, '').trim().toUpperCase();

          // Si el "nombre" es exactamente un valor de disponibilidad, la columna está
          // mal detectada. Usamos comparación EXACTA (no startsWith) para no filtrar
          // productos cuyo nombre empiece con "SIN" (ej: SINTRA) o "ULTRA" etc.
          if (DISP_EXACTOS.has(clean)) return;

          // Se guarda ya traducido al vocabulario de ESTADOS_DISP: STOCK_MAP
          // es la única fuente que leen el render, los badges y las stats,
          // así que el alias se resuelve acá una sola vez.
          nuevoMap[skuNum] = { nombre: clean, disp: normalizarDisp(dispStr) };
          productosHoja++;
        });
      });
      console.log(`[XLSX] Productos extraídos de "${nombreHoja}": ${productosHoja}`);
    });

    console.log(`[XLSX] === TOTAL: ${Object.keys(nuevoMap).length} productos ===`);

    if (Object.keys(nuevoMap).length === 0) {
      // Imprimir dump completo en consola para diagnosticar
      console.error('[XLSX] No se pudo extraer ningún producto. Dump de hojas:');
      dumpHojas.forEach(h => {
        console.error(`\n--- Hoja "${h.nombre}" (${h.totalFilas} filas) ---`);
        h.primerasFilas.forEach((row, i) => {
          console.error(`  Fila ${i}:`, JSON.stringify(row));
        });
      });

      if (!silencioso) alert(
        '⚠️ No se encontraron productos en el Excel.\n\n' +
        'Se mantienen los datos actuales.\n\n' +
        'Hojas encontradas: ' + wb.SheetNames.join(', ') + '\n' +
        'Filas escaneadas: ' + totalFilasEscaneadas + '\n\n' +
        '🔍 Abrí la consola del navegador (F12 → Console)\n' +
        '   para ver el contenido de las primeras filas\n' +
        '   y diagnosticar el problema.'
      );
      return 0;
    }

    // Reemplazar STOCK_MAP solo si el nuevo tiene datos
    Object.keys(STOCK_MAP).forEach(k => delete STOCK_MAP[k]);
    Object.keys(nuevoMap).forEach(k => STOCK_MAP[k] = nuevoMap[k]);

    // Contar por estado
    const stats = { ALTO:0, MEDIO:0, BAJO:0, 'ULTIMAS UNIDADES':0, 'SIN STOCK':0, OTROS:0 };
    Object.values(STOCK_MAP).forEach(p => {
      if (stats.hasOwnProperty(p.disp)) stats[p.disp]++;
      else stats.OTROS++;
    });

    const stockOK = stats.ALTO + stats.MEDIO + stats.BAJO + stats['ULTIMAS UNIDADES'];
    if (!silencioso) alert(
      `✓ Excel cargado correctamente.\n\n` +
      `Total productos: ${Object.keys(nuevoMap).length}\n` +
      `Con stock: ${stockOK}\n` +
      `Sin stock: ${stats['SIN STOCK']}\n` +
      (stats.OTROS > 0 ? `Con disponibilidad desconocida: ${stats.OTROS}\n` : '') +
      `\nDetalle: ALTO=${stats.ALTO}, MEDIO=${stats.MEDIO}, BAJO=${stats.BAJO}, ÚLTIMAS=${stats['ULTIMAS UNIDADES']}`
    );

    return Object.keys(nuevoMap).length;
}

function loadXLSX(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = e => {
    try {
      console.log('[XLSX] Iniciando lectura del archivo:', file.name, file.size, 'bytes');
      const wb = XLSX.read(e.target.result, { type: 'array' });
      console.log('[XLSX] Hojas encontradas:', wb.SheetNames);

      const n = procesarLibroStock(wb, false);
      const hoy = new Date();
      const st = { filas: filasDeExcel(e.target.result), ts: Date.now(), asunto: file.name,
        fecha: `${String(hoy.getDate()).padStart(2, '0')}/${String(hoy.getMonth() + 1).padStart(2, '0')}/${hoy.getFullYear()}` };
      ORIGEN.stock = `Excel subido a mano «${file.name}» (${n} productos)`;
      guardarStockCompartido(st, `Excel subido a mano «${file.name}» el ${st.fecha}`);
      chequearPrecios();
      pintarOrigen();
      render();
    } catch(err) {
      console.error('[XLSX] Error:', err);
      alert('Error leyendo Excel: ' + err.message + '\n\nMirá la consola (F12) para más detalles.\n\nLos datos actuales se mantienen sin cambios.');
    }
  };
  r.onerror = err => {
    console.error('[XLSX] FileReader error:', err);
    alert('Error leyendo el archivo. Asegurate de que sea un .xlsx válido.');
  };
  r.readAsArrayBuffer(file);
}

/* ----------------------------------------------------------------
   LEER ZIP DE FOTOS
   Espera archivos con el SKU en el nombre:
     6792.jpg, 6793.png, foto_6792.jpg, COLGANTE-PIETRO-6792.jpg, etc.
   Busca un número de 4 o 5 dígitos en el nombre y lo matchea con STOCK_MAP.
   ---------------------------------------------------------------- */
/* ----------------------------------------------------------------
   COMPRIMIR IMAGEN — redimensiona y convierte a JPEG
   Esto evita que el navegador colapse con cientos de PNG pesados.
   Una imagen de 5MB se reduce a ~50KB sin perder calidad visible
   en tarjetas pequeñas del PDF.
   ---------------------------------------------------------------- */
async function comprimirImagen(blob, anchoMax = 600, calidad = 0.85) {
  try {
    // Crear bitmap desde el blob (más rápido que Image en memoria)
    const bitmap = await createImageBitmap(blob);

    // Calcular nuevas dimensiones manteniendo proporción
    let { width, height } = bitmap;
    if (width > anchoMax) {
      height = Math.round(height * (anchoMax / width));
      width  = anchoMax;
    }

    // Renderizar en canvas off-screen
    const canvas = document.createElement('canvas');
    canvas.width  = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Los PNG conservan el fondo transparente (antes se pintaban de blanco
    // y se pasaban a JPG: por eso aparecían con fondo). El resto sigue igual.
    const esPng = /png/i.test(blob.type || '');
    if (!esPng) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();   // liberar memoria

    return await new Promise(resolve => {
      if (esPng) canvas.toBlob(b => resolve(b || blob), 'image/png');
      else canvas.toBlob(b => resolve(b || blob), 'image/jpeg', calidad);
    });
  } catch (err) {
    // Si algo falla (formato raro, etc.), devolvemos el blob original
    console.warn('[ZIP] No se pudo comprimir imagen, se usa original:', err);
    return blob;
  }
}

async function loadZipPhotos(file) {
  if (!file) return;
  if (typeof JSZip === 'undefined') {
    alert('JSZip no cargó. Revisá la conexión a internet y recargá la página.');
    return;
  }

  showOverlay('LEYENDO ZIP', 'Descomprimiendo archivo…', true);
  DIAG_LOG = [];   // reset diagnóstico

  try {
    const zip = await JSZip.loadAsync(file);

    // Filtrar solo imágenes
    const imagenes = [];
    zip.forEach((path, entry) => {
      if (entry.dir) return;
      const ext = path.split('.').pop().toLowerCase();
      if (['jpg','jpeg','png','webp','gif'].includes(ext)) {
        imagenes.push({ path, entry });
      }
    });

    if (imagenes.length === 0) {
      hideOverlay();
      alert('El zip no contiene imágenes (jpg/png/webp).');
      return;
    }

    // Liberar objectURLs previos
    Object.values(PHOTO_MAP).forEach(url => URL.revokeObjectURL(url));
    Object.keys(PHOTO_MAP).forEach(k => delete PHOTO_MAP[k]);

    // Construir lista de SKUs válidos
    const skusValidos = new Set(Object.keys(STOCK_MAP).map(Number));
    console.log(`[ZIP] SKUs válidos en el catálogo: ${skusValidos.size}`);
    console.log(`[ZIP] Archivos de imagen en el zip: ${imagenes.length}`);

    // ============================================================
    // DICCIONARIO DE ABREVIATURAS Y SINÓNIMOS
    // Mapea forma corta → forma canónica (la palabra que debería tener el match)
    // Las claves se buscan como palabras completas en filenames
    // ============================================================
    const ABREVIATURAS = {
      // Colores básicos
      'bl':    'blanco',
      'ng':    'negro',
      'blng':  'blanconegro',     // combinación blanco+negro
      'ngbl':  'blanconegro',
      'vr':    'verde',
      'az':    'azul',
      'cb':    'terracota',
      'tc':    'terracota',
      'md':    'madera',
      'mad':   'madera',
      'gr':    'gris',
      'bd':    'bordo',
      'dr':    'dorado',
      'crm':   'cromo',
      'pl':    'plateado',
      'mr':    'marron',

      // Variantes
      'i':     '1',
      'ii':    '2',
      'iii':   '3',
      'iv':    '4',
      'v':     '5',

      // Números/cantidad
      '1ef':   '1ef',
      '3ef':   '3ef',
    };

    // Palabras del nombre del producto que se asocian con cada forma canónica
    const SINONIMOS_PRODUCTO = {
      'blanco':       ['blanco','bl'],
      'negro':        ['negro','ng'],
      'blanconegro':  ['blanco','negro','y'],   // si el producto dice "BLANCO Y NEGRO"
      'verde':        ['verde','militar','vr'],
      'azul':         ['azul','marino','az'],
      'terracota':    ['terracota','cb','tc'],
      'madera':       ['madera','mad','md'],
      'gris':         ['gris','gr'],
      'bordo':        ['bordo','bd'],
      'dorado':       ['dorado','dr'],
      'cromo':        ['cromo','crm'],
      'plateado':     ['plateado','pl'],
      'marron':       ['marron','mr'],
      '1':            ['1','i'],
      '2':            ['2','ii'],
      '3':            ['3','iii'],
      '4':            ['4','iv'],
      '5':            ['5','v'],
    };

    // Detectar el "color/variante" presente en una lista de palabras
    // Devuelve forma canónica o null
    const detectarColor = (palabras) => {
      const set = new Set(palabras);
      // Caso especial: BLANCO Y NEGRO o BLNG → blanconegro
      if ((set.has('blanco') && set.has('negro')) || set.has('blng') || set.has('ngbl')) {
        return 'blanconegro';
      }
      const ordenColores = ['blanco','negro','verde','azul','terracota','madera','gris','bordo','dorado','cromo','plateado','marron'];
      for (const color of ordenColores) {
        const sinos = SINONIMOS_PRODUCTO[color] || [];
        for (const s of sinos) if (set.has(s)) return color;
      }
      return null;
    };

    const detectarRomano = (palabras) => {
      const set = new Set(palabras);
      const orden = ['5','4','3','2','1'];   // primero más altos para no confundir "iii" con "i"
      for (const num of orden) {
        const sinos = SINONIMOS_PRODUCTO[num] || [];
        for (const s of sinos) if (set.has(s)) return num;
      }
      return null;
    };

    // Normaliza y expande abreviaturas conocidas a su forma canónica
    const normalizar = s => String(s)
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Tokeniza y devuelve también una versión "canonizada" (con colores expandidos)
    const tokenizarCanon = s => {
      const tokens = normalizar(s).split(' ').filter(Boolean);
      const canon  = tokens.map(t => {
        // Si el token es una abreviatura conocida, la convierto a canónica
        if (ABREVIATURAS[t]) return ABREVIATURAS[t];
        return t;
      });
      return { tokens, canon };
    };

    // Construir índice del catálogo: cada producto tiene tokens canonicos + color + romano
    // así podemos comparar archivo vs producto con scoring.
    const indiceProductos = [];   // [{ sku, tokens, color, romano, nombreOrig }]
    for (const [sku, prod] of Object.entries(STOCK_MAP)) {
      const { canon } = tokenizarCanon(prod.nombre);
      indiceProductos.push({
        sku: parseInt(sku),
        tokens: canon,
        color:  detectarColor(canon),
        romano: detectarRomano(canon),
        nombreOrig: prod.nombre
      });
    }
    console.log(`[ZIP] Índice del catálogo: ${indiceProductos.length} productos`);

    // STOPWORDS — palabras irrelevantes para matching
    const STOPWORDS = new Set([
      'de','la','el','con','para','por','del','los','las','en','y','o','a','sin',
      // genéricas que aparecen en muchos productos
      'leuk','luminaria','exterior','techo','pared','piso','mesa',
      // unidades técnicas que muchas veces no están en el filename
      'cri','ip','ip20','ip65','ip44','ip55','lm','w','k','3cct',
    ]);

    let matched = 0;
    let noMatch = 0;
    let duplicados = 0;
    const archivosSinMatch = [];
    const skusSinFoto      = new Set(skusValidos);
    const stats = { exacto:0, sku:0, scoring:0 };

    for (let i = 0; i < imagenes.length; i++) {
      const { path, entry } = imagenes[i];
      const filename = path.split('/').pop();
      const sinExt   = filename.replace(/\.[^.]+$/, '');

      // ============================================================
      // INFO DE LA RUTA COMPLETA
      // El producto puede estar identificado por:
      //   - El filename:   "ACRU-BL.png"
      //   - La subcarpeta: ".../EMPOTRABLES/ACRU BL/foto.png"  ← caso típico LEUK
      //   - Combinación de ambos
      // ============================================================
      const partesPath = path.split('/').filter(p => p && !p.match(/\.(jpg|jpeg|png|webp|gif)$/i));
      // partesPath ahora son las carpetas (sin el archivo)
      // ej: ["DE PARED", "EMPOTRABLES", "ACRU BL"]

      // Tomamos las últimas 2 carpetas para tener más contexto
      // (a veces la carpeta más cercana es "v2/" o similar y el producto está en la padre)
      const carpetaProducto = partesPath[partesPath.length - 1] || '';
      const carpetaPadre    = partesPath[partesPath.length - 2] || '';

      // Construimos un texto compuesto con las 2 últimas carpetas + filename
      // para capturar tanto el nombre del producto como variantes
      const textoBusqueda = (carpetaPadre + ' ' + carpetaProducto + ' ' + sinExt).trim();

      // Tokens del filename solo (para SKU/numbers)
      const { canon: tokensFilename } = tokenizarCanon(sinExt);

      // Tokens combinados (carpeta + filename) para scoring por nombre
      const { canon: tokensArchivo } = tokenizarCanon(textoBusqueda);
      const colorArchivo  = detectarColor(tokensArchivo);
      const romanoArchivo = detectarRomano(tokensArchivo);

      let skuEncontrado = null;
      let metodoMatch = '';

      // ESTRATEGIA 1: SKU directo en el filename o en la ruta
      // Los SKU de LEUK son SIEMPRE de 4 dígitos exactos (no 3, no 5).
      // El \b (word boundary) y la lookahead/lookbehind aseguran que matcheamos
      // un grupo de exactamente 4 dígitos, ignorando 1234567 o 567.
      const nums = path.match(/(?<!\d)\d{4}(?!\d)/g) || [];
      for (const n of nums) {
        const parsed = parseInt(n);
        if (skusValidos.has(parsed)) {
          skuEncontrado = parsed;
          metodoMatch = 'sku';
          stats.sku++;
          break;
        }
      }

      // ESTRATEGIA 2: Scoring por palabras + COLOR + ROMANO
      // Calculamos el score contra cada producto del catálogo y ganamos el de mejor score.
      if (skuEncontrado === null) {
        // Palabras "significativas" del archivo (no stopwords, ni números cortos sueltos
        // a menos que sean número romano o de modelo)
        const palabrasArchivo = tokensArchivo.filter(p =>
          (p.length >= 3 && !STOPWORDS.has(p)) || /^\d+$/.test(p)
        );
        const setArchivo = new Set(palabrasArchivo);

        if (palabrasArchivo.length >= 1) {
          let mejorScore = 0;
          let mejorSku   = null;

          for (const prod of indiceProductos) {
            const palabrasProd = prod.tokens.filter(p =>
              (p.length >= 3 && !STOPWORDS.has(p)) || /^\d+$/.test(p)
            );
            const setProd = new Set(palabrasProd);

            // Contar palabras compartidas
            let coincidencias = 0;
            for (const w of palabrasArchivo) if (setProd.has(w)) coincidencias++;
            if (coincidencias === 0) continue;

            // BONUS / PENALIZACIONES por color
            let bonus = 0;
            if (colorArchivo && prod.color) {
              if (colorArchivo === prod.color) bonus += 5;       // mismo color = +5
              else                              bonus -= 10;      // distinto color = -10 (descalifica)
            } else if (colorArchivo && !prod.color) {
              // archivo dice color, producto no tiene → no penalizar tanto
              bonus -= 1;
            } else if (!colorArchivo && prod.color) {
              // archivo no dice color, producto sí → leve penalización
              bonus -= 1;
            }

            // BONUS por número romano coincidente
            if (romanoArchivo && prod.romano) {
              if (romanoArchivo === prod.romano) bonus += 3;
              else                                bonus -= 5;
            }

            // BONUS por wattage coincidente (ej. 6W, 12W, 28W, 36W, 45W)
            // Buscamos patrones tipo "6w", "12w", "20w" en ambos
            const reW = /(\d+)w\b/g;
            const wattsArchivo = [...textoBusqueda.toLowerCase().matchAll(reW)].map(m => m[1]);
            const wattsProd    = [...prod.nombreOrig.toLowerCase().matchAll(reW)].map(m => m[1]);
            if (wattsArchivo.length > 0 && wattsProd.length > 0) {
              const setWP = new Set(wattsProd);
              const algunoCoincide = wattsArchivo.some(w => setWP.has(w));
              if (algunoCoincide) bonus += 3;
              else                bonus -= 5;
            }

            // Score = coincidencias + bonus
            // Ratio sobre el archivo: cuántas palabras del archivo están en el producto
            const ratio = coincidencias / Math.max(palabrasArchivo.length, 1);
            const score = coincidencias * 2 + bonus + ratio * 3;

            // Solo competir si tenemos al menos 1 coincidencia significativa
            // y el ratio sobre el archivo es decente
            if (score > mejorScore && coincidencias >= 1 && ratio >= 0.4) {
              mejorScore = score;
              mejorSku   = prod.sku;
            }
          }

          if (mejorSku && mejorScore >= 4) {
            skuEncontrado = mejorSku;
            metodoMatch = `scoring (${mejorScore.toFixed(1)})`;
            stats.scoring++;
          }
        }
      }

      // Aplicar match
      if (skuEncontrado === null) {
        noMatch++;
        if (archivosSinMatch.length < 50) archivosSinMatch.push(filename);
        // Diagnóstico: guardar info completa
        DIAG_LOG.push({ path, filename, carpetaProducto, carpetaPadre, textoBusqueda, resultado: 'NO MATCH', sku: null, metodo: null });
      } else if (PHOTO_MAP[skuEncontrado]) {
        duplicados++;
        DIAG_LOG.push({ path, filename, carpetaProducto, carpetaPadre, textoBusqueda, resultado: 'DUPLICADO', sku: skuEncontrado, metodo: metodoMatch });
      } else {
        const blobOriginal = await entry.async('blob');
        // Comprimir/redimensionar para que el navegador no se trabe con muchas fotos
        const blobChico = await comprimirImagen(blobOriginal, 600, 0.85);
        PHOTO_MAP[skuEncontrado] = URL.createObjectURL(blobChico);
        skusSinFoto.delete(skuEncontrado);
        matched++;
        DIAG_LOG.push({ path, filename, carpetaProducto, carpetaPadre, textoBusqueda, resultado: 'OK', sku: skuEncontrado, metodo: metodoMatch });
      }

      // Actualizar progreso cada 15 archivos para no trabar la UI
      if (i % 15 === 0 || i === imagenes.length - 1) {
        const pct = Math.round(((i+1) / imagenes.length) * 100);
        updateOverlayProgress(pct, `${i+1}/${imagenes.length} archivos · ${matched} vinculadas`);
        await new Promise(r => setTimeout(r, 0));
      }
    }

    hideOverlay();
    updateFotosPill();
    FOTOS_ESTADO = 'listas';

    // Logs detallados en consola
    console.log(`[ZIP] Resumen: ${matched} vinculadas, ${noMatch} sin SKU, ${duplicados} duplicados`);
    if (archivosSinMatch.length > 0) {
      console.warn('[ZIP] Archivos cuyos nombres NO contienen un SKU reconocible:');
      archivosSinMatch.forEach(n => console.warn('  → ' + n));
    }
    if (skusSinFoto.size > 0 && skusSinFoto.size <= 50) {
      console.warn('[ZIP] SKUs sin foto:', [...skusSinFoto].sort((a,b)=>a-b).join(', '));
    } else if (skusSinFoto.size > 50) {
      console.warn(`[ZIP] ${skusSinFoto.size} SKUs quedaron sin foto`);
    }

    let msg = `✓ ${matched} fotos vinculadas a productos.\n\n`;
    msg += `📦 Archivos en el zip: ${imagenes.length}\n`;
    msg += `📋 SKUs en el catálogo: ${skusValidos.size}\n`;
    if (noMatch > 0) {
      msg += `\n⚠️ ${noMatch} archivos NO se vincularon.\n`;
      msg += `Ejemplos de los nombres:\n`;
      archivosSinMatch.slice(0, 8).forEach(n => msg += `   • ${n}\n`);
      if (archivosSinMatch.length > 8) msg += `   ... y ${archivosSinMatch.length - 8} más (ver consola)\n`;
    }
    if (duplicados > 0) msg += `\n↻ ${duplicados} archivos con SKU repetido (se usó el primero)`;
    if (skusSinFoto.size > 0) {
      msg += `\n\n${skusSinFoto.size} productos del catálogo quedaron SIN foto.`;
    }
    alert(msg);

    render();

  } catch(err) {
    hideOverlay();
    alert('Error leyendo el zip: ' + err.message);
  }
}

/* ----------------------------------------------------------------
   DRAG & DROP — ambos drop-zones aceptan cualquier tipo
   ---------------------------------------------------------------- */
function wireDrop(el) {
  ['dragover','dragenter'].forEach(ev => el.addEventListener(ev, e => {
    e.preventDefault(); el.classList.add('drag');
  }));
  ['dragleave','dragend'].forEach(ev => el.addEventListener(ev, () => el.classList.remove('drag')));
  el.addEventListener('drop', e => {
    e.preventDefault();
    el.classList.remove('drag');
    const f = e.dataTransfer.files[0];
    if (!f) return;
    if (f.name.match(/\.zip$/i)) {
      loadZipPhotos(f);
    } else if (f.name.match(/\.xlsx$/i)) {
      // Detectar si es familias o stock por nombre del archivo
      const nombre = f.name.toLowerCase();
      if (nombre.includes('famil') || nombre.includes('organi') || nombre.includes('colecc')) {
        loadFamilias(f);
      } else {
        loadXLSX(f);
      }
    } else {
      alert('Formato no soportado. Subí un .xlsx o un .zip de fotos.');
    }
  });
}
wireDrop(document.getElementById('drop-zip'));
wireDrop(document.getElementById('drop-xlsx'));
wireDrop(document.getElementById('drop-familias'));

/* ----------------------------------------------------------------
   EXPORTAR DIAGNÓSTICO DEL ZIP
   Genera un .txt con info completa para debuggear el matching de fotos
   ---------------------------------------------------------------- */
function exportarDiagnostico() {
  if (DIAG_LOG.length === 0) {
    alert('Todavía no hay fotos cargadas. Esperá a que terminen de bajar del Drive (o cargá un zip) y probá de nuevo.');
    return;
  }

  const skusValidos = new Set(Object.keys(STOCK_MAP).map(Number));
  const skusConFoto = new Set(Object.keys(PHOTO_MAP).map(Number));
  const skusSinFoto = [...skusValidos].filter(s => !skusConFoto.has(s));

  let txt = '';
  txt += '═══════════════════════════════════════════════════════════════\n';
  txt += '  DIAGNÓSTICO DEL MATCHING DE FOTOS — LEUK STOCK\n';
  txt += '═══════════════════════════════════════════════════════════════\n\n';

  txt += 'RESUMEN\n';
  txt += '─────────────────────────────────────────────────────────────\n';
  txt += `Archivos en el zip: ${DIAG_LOG.length}\n`;
  txt += `SKUs en el catálogo: ${skusValidos.size}\n`;
  txt += `SKUs con foto: ${skusConFoto.size}\n`;
  txt += `SKUs SIN foto: ${skusSinFoto.length}\n\n`;

  const ok        = DIAG_LOG.filter(x => x.resultado === 'OK');
  const noMatch   = DIAG_LOG.filter(x => x.resultado === 'NO MATCH');
  const duplicados = DIAG_LOG.filter(x => x.resultado === 'DUPLICADO');

  txt += `Vinculadas correctamente: ${ok.length}\n`;
  txt += `Sin match (no encontró producto): ${noMatch.length}\n`;
  txt += `Duplicadas (mismo SKU varias veces): ${duplicados.length}\n\n\n`;

  // === ARCHIVOS QUE NO MATCHEARON ===
  txt += '═══════════════════════════════════════════════════════════════\n';
  txt += `  ARCHIVOS SIN MATCH (${noMatch.length})\n`;
  txt += '═══════════════════════════════════════════════════════════════\n\n';
  noMatch.forEach((x, i) => {
    txt += `${i+1}. RUTA: ${x.path}\n`;
    txt += `   Carpeta padre:    "${x.carpetaPadre}"\n`;
    txt += `   Carpeta producto: "${x.carpetaProducto}"\n`;
    txt += `   Texto búsqueda:   "${x.textoBusqueda}"\n\n`;
  });

  // === ARCHIVOS QUE SÍ MATCHEARON ===
  txt += '\n═══════════════════════════════════════════════════════════════\n';
  txt += `  ARCHIVOS VINCULADOS (${ok.length})\n`;
  txt += '═══════════════════════════════════════════════════════════════\n\n';
  ok.forEach((x, i) => {
    const prod = STOCK_MAP[x.sku];
    const nombreProd = prod ? prod.nombre : '???';
    txt += `${i+1}. ${x.path}  →  SKU ${x.sku} (${x.metodo})\n`;
    txt += `   Producto: ${nombreProd}\n\n`;
  });

  // === DUPLICADOS ===
  if (duplicados.length > 0) {
    txt += '\n═══════════════════════════════════════════════════════════════\n';
    txt += `  ARCHIVOS DUPLICADOS — mismo SKU vinculado a otra foto antes (${duplicados.length})\n`;
    txt += '═══════════════════════════════════════════════════════════════\n\n';
    duplicados.forEach((x, i) => {
      txt += `${i+1}. ${x.path}  →  SKU ${x.sku} (ya estaba vinculado)\n`;
    });
  }

  // === SKUs SIN FOTO ===
  txt += '\n\n═══════════════════════════════════════════════════════════════\n';
  txt += `  PRODUCTOS DEL CATÁLOGO QUE QUEDARON SIN FOTO (${skusSinFoto.length})\n`;
  txt += '═══════════════════════════════════════════════════════════════\n\n';
  skusSinFoto.sort((a,b) => a-b).forEach(sku => {
    const prod = STOCK_MAP[sku];
    txt += `SKU ${sku}: ${prod.nombre}  [${prod.disp}]\n`;
  });

  guardarArchivo(`LEUK_diagnostico_fotos_${fechaISOElegida()}.txt`,
    new Blob([txt], { type: 'text/plain;charset=utf-8' }));
}

/* ----------------------------------------------------------------
   MODO EDICIÓN — INTERACCIONES SOBRE EL PDF EN LA PREVIEW
   - Click en una imagen / placeholder → selecciona la tarjeta y muestra
     el toolbar flotante (borrar / duplicar / achicar / agrandar).
   - Cortes de página: zonas "+ insertar corte" entre secciones.
   - Guías A4: líneas rojas que muestran dónde caería el corte automático.
   ---------------------------------------------------------------- */

let SELECTED_CARD = null;

function deselectCard() {
  if (SELECTED_CARD) {
    SELECTED_CARD.classList.remove('is-selected');
    SELECTED_CARD = null;
  }
}

function selectCard(card) {
  if (SELECTED_CARD === card) return;
  deselectCard();
  card.classList.add('is-selected');
  SELECTED_CARD = card;
  // Sincronizar el estado enabled/disabled del botón "📥 Pegar" del toolbar
  // recién mostrado con el portapapeles actual.
  updatePasteButtons();
  // Reposiciona el toolbar si está cerca del borde superior (queda fuera de la grilla)
  const tb = card.querySelector('.foto-toolbar');
  if (tb) {
    const rect = card.getBoundingClientRect();
    if (rect.top < 60) {
      tb.style.top = 'auto';
      tb.style.bottom = '-40px';
    } else {
      tb.style.top = '';
      tb.style.bottom = '';
    }
  }
}

// Las acciones del toolbar se invocan desde el HTML con `this` apuntando al botón.
// Subimos al .product-card más cercano para operar sobre él.
function _cardFromBtn(btn) {
  return btn.closest('.product-card');
}

/* === PORTAPAPELES DE FOTOS ===
   Solo se copia / pega la imagen. El nombre del producto y el SKU son del
   Excel y NO se modifican: si pegás una foto en el recuadro de "EMPOTRABLE
   ACRU", el nombre y el SKU se mantienen — únicamente cambia la imagen. */
let CLIPBOARD_PHOTO = null;   // { src: 'blob:...' , fromSku: '6792' }

function showFlash(msg, kind) {
  let flash = document.getElementById('photo-flash');
  if (!flash) {
    flash = document.createElement('div');
    flash.id = 'photo-flash';
    flash.className = 'photo-flash';
    document.body.appendChild(flash);
  }
  flash.className = 'photo-flash' + (kind ? ' ' + kind : '');
  flash.textContent = msg;
  // Forzar reflow para reiniciar la animación si se llama dos veces seguidas
  void flash.offsetWidth;
  flash.classList.add('show');
  clearTimeout(flash._t);
  flash._t = setTimeout(() => flash.classList.remove('show'), 2400);
}

// Habilita/deshabilita los botones "📥 Pegar" según haya algo copiado.
// También activa la clase global `has-clipboard` en el #pdf-area, que
// prende el highlight azul en las demás tarjetas para invitar a pegar.
function updatePasteButtons() {
  const pdfArea = document.getElementById('pdf-area');
  const has = !!CLIPBOARD_PHOTO;
  if (pdfArea) pdfArea.classList.toggle('has-clipboard', has);
  document.querySelectorAll('.foto-toolbar .btn-paste').forEach(btn => {
    btn.disabled = !has;
  });
  // Marcar la tarjeta fuente con outline azul punteado
  document.querySelectorAll('.is-clipboard-source').forEach(c => c.classList.remove('is-clipboard-source'));
  if (has) {
    const src = document.querySelector(`.product-card[data-card-id="${CLIPBOARD_PHOTO.fromCardId}"]`);
    if (src) src.classList.add('is-clipboard-source');
  }
}

function copyPhoto(btn) {
  const card = _cardFromBtn(btn);
  if (!card) return;
  const img = card.querySelector('.photo-box img');
  if (!img || !img.src) {
    showFlash('Esta tarjeta no tiene foto para copiar', 'warn');
    return;
  }
  CLIPBOARD_PHOTO = {
    src: img.src,
    fromSku: card.dataset.sku || '?',
    fromCardId: card.dataset.cardId
  };
  showFlash(`📋 Foto copiada (SKU ${CLIPBOARD_PHOTO.fromSku}) · click en otra para pegar`);
  updatePasteButtons();
}

function pastePhoto(btn) {
  const card = _cardFromBtn(btn);
  if (!card || !CLIPBOARD_PHOTO) return;
  const inner = card.querySelector('.photo-box .photo-inner');
  if (!inner) return;
  // Si esta es la misma tarjeta de la que se copió, no tiene sentido pegar
  if (card.dataset.cardId === CLIPBOARD_PHOTO.fromCardId) {
    showFlash('Es la misma tarjeta de origen', 'warn');
    return;
  }
  // Reemplazar el contenido del photo-inner (puede tener un <img> o el placeholder ◌)
  inner.innerHTML = `<img src="${CLIPBOARD_PHOTO.src}" alt="" crossorigin="anonymous">`;
  // Si la foto copiada es un archivo del Drive, queda guardada como elegida.
  const skuP = card.dataset.sku, idP = FOTO_USADA[CLIPBOARD_PHOTO.fromSku];
  if (skuP && idP) {
    FOTOS_ELEGIDAS[skuP] = idP; guardarFotosElegidas();
    PHOTO_MAP[skuP] = PHOTO_MAP[CLIPBOARD_PHOTO.fromSku]; FOTO_USADA[skuP] = idP;
    showFlash(`✓ Foto pegada y guardada en SKU ${skuP}`);
  } else {
    showFlash(`✓ Foto pegada en SKU ${skuP || '?'} (sólo por esta vez)`);
  }
}

function deletePhoto(btn) {
  const card = _cardFromBtn(btn);
  if (!card) return;
  const inner = card.querySelector('.photo-box .photo-inner');
  if (!inner) return;
  inner.innerHTML = '<div class="photo-placeholder">◌</div>';
  const skuB = card.dataset.sku;
  if (skuB) {
    FOTOS_ELEGIDAS[skuB] = 'ninguna'; guardarFotosElegidas();
    if (PHOTO_MAP[skuB]) { try { URL.revokeObjectURL(PHOTO_MAP[skuB]); } catch (e) {} delete PHOTO_MAP[skuB]; }
    delete FOTO_USADA[skuB];
  }
  showFlash('Foto borrada y guardada así · se recupera con 🖼️ Elegir → Volver a la automática');
}

/* === RESIZE DE LA FOTO ===
   Aplica un transform: scale() a la <img> mediante la variable CSS
   --photo-scale. El recuadro NO cambia: solo la imagen crece o se achica,
   centrada, manteniendo proporciones (object-fit contain garantiza que
   nunca se deforme; overflow visible garantiza que nunca se recorte aunque
   la agrandes más allá del recuadro). */
const PHOTO_SCALE_STEPS = [0.4, 0.55, 0.7, 0.85, 1, 1.15, 1.3, 1.5];

/* EDICIÓN GUARDADA (v47)
   El tamaño de cada foto (➖ / ➕) se recuerda por SKU en este navegador,
   igual que los cortes de página y las fotos elegidas: al volver a abrir
   el archivo, cada tarjeta arranca con el tamaño que se le dejó. */
const LS_KEY_FOTOS_ESCALA = 'leuk_fotos_escala';
const FOTOS_ESCALA = (function () {
  try { return JSON.parse(localStorage.getItem(LS_KEY_FOTOS_ESCALA) || '{}'); } catch (e) { return {}; }
})();
function guardarFotosEscala() {
  LS.set(LS_KEY_FOTOS_ESCALA, JSON.stringify(FOTOS_ESCALA));
  guardarAjusteCompartido('escala', FOTOS_ESCALA);
}

function resizePhoto(btn, delta) {
  const card = _cardFromBtn(btn);
  if (!card) return;
  const current = parseFloat(card.dataset.photoScale || '1');
  let idx = PHOTO_SCALE_STEPS.indexOf(current);
  if (idx === -1) {
    // No es exactamente uno de los steps → buscar el más cercano
    idx = PHOTO_SCALE_STEPS.reduce((best, s, i) => (
      Math.abs(s - current) < Math.abs(PHOTO_SCALE_STEPS[best] - current) ? i : best
    ), 3);
  }
  idx = Math.max(0, Math.min(PHOTO_SCALE_STEPS.length - 1, idx + delta));
  const next = PHOTO_SCALE_STEPS[idx];
  card.dataset.photoScale = next;
  card.style.setProperty('--photo-scale', next);
  // Guardar (1 = tamaño normal: no hace falta recordarlo)
  const skuEsc = card.dataset.sku;
  if (skuEsc) {
    if (next === 1) delete FOTOS_ESCALA[skuEsc]; else FOTOS_ESCALA[skuEsc] = next;
    guardarFotosEscala();
  }
  // Si ya está en el extremo, parpadeo del botón para indicar tope
  if (next === current) {
    btn.style.transform = 'scale(0.85)';
    setTimeout(() => btn.style.transform = '', 120);
  }
}

// Click delegado sobre #pdf-area: selecciona tarjeta al tocar la foto/placeholder.
function attachCardClickHandler() {
  const area = document.getElementById('pdf-area');
  if (!area || area._editingWired) return;
  area._editingWired = true;

  area.addEventListener('click', (e) => {
    // Si clickearon adentro del toolbar, no hacer nada (los botones tienen su propio onclick)
    if (e.target.closest('.foto-toolbar')) return;
    // Click en una nota interactiva → saltar a la otra versión del producto.
    // Va ANTES de todo lo demás para que no se dispare la selección de tarjeta.
    const notaLink = e.target.closest('.prod-nota-link');
    if (notaLink) {
      irADestinoNota(notaLink);
      e.stopPropagation();
      return;
    }
    // Si clickearon una "X" de un corte de página, manejarlo aparte
    if (e.target.classList && e.target.classList.contains('remove-break')) {
      const brk = e.target.closest('.pdf-page-break');
      if (brk) {
        if (brk.dataset.corte) { CORTES_GUARDADOS.delete(brk.dataset.corte); guardarCortes(); }
        brk.remove();
      }
      e.stopPropagation();
      return;
    }
    // Si clickearon una zona "+ insertar corte"
    if (e.target.classList && e.target.classList.contains('insert-break-zone')) {
      insertPageBreakAt(e.target);
      e.stopPropagation();
      return;
    }
    // Si clickearon dentro de una imagen / placeholder → seleccionar tarjeta
    const photoTarget = e.target.closest('.photo-box, .photo-placeholder');
    if (photoTarget) {
      const card = photoTarget.closest('.product-card');
      if (card) {
        selectCard(card);
        e.stopPropagation();
        return;
      }
    }
    // Click en cualquier otro lado → deseleccionar
    deselectCard();
  });

  // También deseleccionar si se clickea fuera del #pdf-area
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#pdf-area')) deselectCard();
  });

  // ESC también deselecciona
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') deselectCard();
  });
}

// Inserta un corte de página ANTES del elemento siguiente al "insert-zone" clickeado.
function crearCorte(zone, clave) {
  const brk = document.createElement('div');
  brk.className = 'pdf-page-break';
  if (clave) brk.dataset.corte = clave;
  brk.innerHTML = '<button type="button" class="remove-break" title="Quitar corte de página">×</button>';
  zone.parentNode.insertBefore(brk, zone.nextSibling);
  return brk;
}
function insertPageBreakAt(zone) {
  // Si ya hay un corte en ese lugar, no se duplica
  if (zone.nextSibling && zone.nextSibling.classList &&
      zone.nextSibling.classList.contains('pdf-page-break')) return;
  const bloque = zone.previousElementSibling;
  const clave = bloque && bloque.dataset ? bloque.dataset.corte : '';
  crearCorte(zone, clave);
  if (clave) { CORTES_GUARDADOS.add(clave); guardarCortes(); }
}

/* ----------------------------------------------------------------
   CORTES DE PÁGINA GUARDADOS
   Cada corte se recuerda por el nombre de la sección que lo precede
   (ej. «INTERIOR | DE TECHO | APLIQUE»), no por su posición: así cae
   en el mismo lugar aunque cambie el stock de la semana. Si una
   semana esa sección no sale (nada con stock), el corte no se dibuja
   pero queda guardado para cuando vuelva.
   Se guardan en este navegador (localStorage).
   ---------------------------------------------------------------- */
const LS_KEY_CORTES = 'leuk_cortes_pagina';
const CORTES_GUARDADOS = new Set((function () {
  try { return JSON.parse(localStorage.getItem(LS_KEY_CORTES) || '[]'); } catch (e) { return []; }
})());
function guardarCortes() {
  LS.set(LS_KEY_CORTES, JSON.stringify([...CORTES_GUARDADOS]));
  const m = {}; CORTES_GUARDADOS.forEach(k => { m[k] = true; });
  guardarAjusteCompartido('cortes', m);
}

/* Al abrir manda lo que guardó el equipo. */
async function cargarAjustesCompartidos() {
  const a = await leerAjustesCompartidos();
  if (!a) return false;
  const { elegidas: el, escala: es, cortes: co, sinprecio: sp } = a;
  const aplicar = (nombre, remoto, objLocal, poner) => {
    poner(remoto);
  };
  aplicar('elegidas', el, FOTOS_ELEGIDAS, r => {
    Object.keys(FOTOS_ELEGIDAS).forEach(k => delete FOTOS_ELEGIDAS[k]); Object.assign(FOTOS_ELEGIDAS, r);
    LS.set(LS_KEY_FOTOS_ELEGIDAS, JSON.stringify(FOTOS_ELEGIDAS));
  });
  aplicar('escala', es, FOTOS_ESCALA, r => {
    Object.keys(FOTOS_ESCALA).forEach(k => delete FOTOS_ESCALA[k]); Object.assign(FOTOS_ESCALA, r);
    LS.set(LS_KEY_FOTOS_ESCALA, JSON.stringify(FOTOS_ESCALA));
  });
  const cortesObj = {}; CORTES_GUARDADOS.forEach(k => { cortesObj[k] = true; });
  aplicar('cortes', co, cortesObj, r => {
    CORTES_GUARDADOS.clear(); Object.keys(r).forEach(k => CORTES_GUARDADOS.add(k));
    LS.set(LS_KEY_CORTES, JSON.stringify([...CORTES_GUARDADOS]));
  });
  aplicar('sinprecio', sp, SIN_PRECIO_MOSTRAR, r => {
    Object.keys(SIN_PRECIO_MOSTRAR).forEach(k => delete SIN_PRECIO_MOSTRAR[k]); Object.assign(SIN_PRECIO_MOSTRAR, r);
    LS.set(LS_KEY_SIN_PRECIO_MOSTRAR, JSON.stringify(SIN_PRECIO_MOSTRAR));
  });
  return true;
}
function restaurarCortes() {
  const area = document.getElementById('pdf-area');
  if (!area || !CORTES_GUARDADOS.size) return;
  area.querySelectorAll('.portada, section.seccion').forEach(el => {
    const clave = el.dataset.corte;
    if (!clave || !CORTES_GUARDADOS.has(clave)) return;
    const zone = el.nextElementSibling;
    if (!zone || !zone.classList.contains('insert-break-zone')) return;
    const sig = zone.nextElementSibling;
    if (sig && sig.classList.contains('pdf-page-break')) return;
    crearCorte(zone, clave);
  });
}

// Después de cada render(), insertar zonas "+ insertar corte" entre cada
// par de secciones consecutivas.
function attachInsertBreakZones() {
  const area = document.getElementById('pdf-area');
  if (!area) return;
  // Limpiar zonas previas (si llamamos render() dos veces)
  area.querySelectorAll('.insert-break-zone').forEach(z => z.remove());

  // Insertar una zona después de la portada y entre cada sección
  const breakables = area.querySelectorAll('.portada, section.seccion');
  breakables.forEach(el => {
    const zone = document.createElement('div');
    zone.className = 'insert-break-zone';
    if (el.nextSibling) {
      el.parentNode.insertBefore(zone, el.nextSibling);
    } else {
      el.parentNode.appendChild(zone);
    }
  });
  restaurarCortes();
}

/* ----------------------------------------------------------------
   SELECTOR DE FOTO
   ----------------------------------------------------------------
   Clic en la foto → 🖼️ Elegir. Muestra todas las PNG del Drive que
   sirven para ese SKU (las propias, las compartidas con otros SKU y
   las del producto equivalente), las de los productos de la misma
   familia del HUB y un buscador sobre todas las fotos.
   La elegida se guarda en este navegador y se usa sola la próxima vez
   que se abra el archivo (igual que los cortes de página).
   ---------------------------------------------------------------- */
let SEL_SKU = null;

function hermanosDe(sku) {
  // Productos de la misma familia en el HUB (mismo SKU Padre)
  const padre = PADRE_DE[sku];
  if (!padre) return [];
  return Object.keys(PADRE_DE).filter(k => PADRE_DE[k] === padre && k !== String(sku));
}

function itemFotoHTML(f, sku) {
  const usada = FOTO_USADA[sku] === f.id;
  const elegida = FOTOS_ELEGIDAS[sku] === f.id;
  const carpeta = f.origen === 'W' ? '<span class="sel-tag w">WEB</span>' : '<span class="sel-tag">PRODUCTOS</span>';
  return `<div class="sel-item${usada ? ' actual' : ''}${elegida ? ' elegida' : ''}"
      onclick="elegirFoto('${sku}','${f.id}')" title="${escHTML(f.nombre).replace(/"/g, '&quot;')}">
    <div class="sel-thumb"><img data-foto="${escHTML(f.id)}" alt=""></div>
    <div class="sel-cap">${carpeta}${elegida ? '<b>✓ elegida · </b>' : usada ? '<b>en uso · </b>' : ''}${escHTML(f.nombre)}</div>
  </div>`;
}

function grillaFotos(lista, sku, vacio) {
  return lista.length
    ? `<div class="sel-grid">${lista.map(f => itemFotoHTML(f, sku)).join('')}</div>`
    : `<p class="sel-vacio">${vacio}</p>`;
}

function abrirSelectorFoto(btn) {
  const card = btn.closest ? btn.closest('.product-card') : null;
  const sku = card ? card.dataset.sku : String(btn);
  if (!sku) return;
  SEL_SKU = sku;
  pintarSelectorFoto('');
  document.getElementById('sel-modal').classList.add('on');
  setTimeout(() => { const i = document.getElementById('sel-buscar'); if (i) i.focus(); }, 50);
}

function pintarSelectorFoto(busqueda) {
  const sku = SEL_SKU;
  const box = document.getElementById('sel-box');
  const propias = FOTOS_POR_SKU[sku] || [];
  const ids = new Set(propias.map(f => f.id));
  const equiv = FOTO_EQUIVALENTE[sku];
  const deEquiv = equiv ? (FOTOS_POR_SKU[equiv] || []).filter(f => !ids.has(f.id)) : [];
  deEquiv.forEach(f => ids.add(f.id));
  const familia = [];
  hermanosDe(sku).forEach(h => (FOTOS_POR_SKU[h] || []).forEach(f => {
    if (!ids.has(f.id) && f.tipo === 'producto') { ids.add(f.id); familia.push(f); }
  }));

  let h = `<div class="sel-head"><h2>Foto del SKU ${escHTML(sku)}
      <small>${escHTML(nombreDe(sku))} · lista de fotos: ${escHTML(FOTOS_LISTA_ORIGEN)}</small></h2>
    <button class="rev-x" onclick="cerrarSelectorFoto()" title="Cerrar">×</button></div>`;

  h += `<div class="sel-sec"><h3>Fotos de este SKU (${propias.length})</h3>
    <p>Incluye las fotos que comparte con otros SKU (el nombre del archivo lleva varios SKU). Azul = la que se está usando · verde = elegida a mano.</p>
    ${grillaFotos(propias, sku, 'No hay ninguna PNG con este SKU en el nombre.')}</div>`;
  if (equiv) h += `<div class="sel-sec"><h3>Producto equivalente · SKU ${escHTML(equiv)} (${deEquiv.length})</h3>
    ${grillaFotos(deEquiv, sku, 'El equivalente tampoco tiene fotos.')}</div>`;
  if (familia.length) h += `<div class="sel-sec"><h3>Misma familia en el HUB (${familia.length})</h3>
    ${grillaFotos(familia.slice(0, 60), sku, '')}</div>`;

  const q = String(busqueda || '').trim().toLowerCase();
  let encontradas = [];
  if (q.length >= 2) {
    // Coincide por nombre de archivo o por nombre del producto (HUB / stock):
    // buscar «forte» trae las fotos de todos los SKU que se llaman FORTE.
    const porNombre = new Set();
    const nombres = Object.assign({}, ...Object.keys(STOCK_MAP).map(k => ({ [k]: STOCK_MAP[k].nombre })),
      ...Object.keys(FAMILIAS_MAP).map(k => ({ [k]: FAMILIAS_MAP[k].nombre })));
    Object.keys(nombres).forEach(k => { if (String(nombres[k] || '').toLowerCase().includes(q)) porNombre.add(Number(k)); });
    encontradas = FOTOS_TODAS.filter(f => f.nombre.toLowerCase().includes(q) || f.skus.some(s => porNombre.has(s)))
      .sort((a, b) => (a.origen === 'W' ? 0 : 1) - (b.origen === 'W' ? 0 : 1) || PESO_TIPO[a.tipo] - PESO_TIPO[b.tipo])
      .slice(0, 80);
  }
  h += `<div class="sel-sec"><h3>Buscar en todas las fotos del Drive</h3>
    <div class="sel-search"><input id="sel-buscar" type="text" placeholder="SKU, nombre del producto o del archivo (ej. 7115, forte, Fotodetalle)…"
      value="${escHTML(busqueda || '').replace(/"/g, '&quot;')}" oninput="clearTimeout(this._t); const v=this.value; this._t=setTimeout(()=>pintarSelectorFoto(v),250)"></div>
    <div style="margin-top:10px">${q.length >= 2 ? grillaFotos(encontradas, sku, 'Sin resultados.') : ''}</div></div>`;

  const n = Object.keys(FOTOS_ELEGIDAS).length;
  h += `<div class="sel-actions">
    <span class="nota">${CONEXION.ajustes && puedeGuardar() ? 'Guardado para todo el equipo' : 'Guardado en este navegador'}: ${n} foto${n === 1 ? '' : 's'} elegida${n === 1 ? '' : 's'} a mano · ${Object.keys(FOTOS_ESCALA).length} con tamaño ajustado. Las vistas previas que todavía no están guardadas se bajan del Drive y pueden tardar unos segundos.</span>
    ${FOTOS_ELEGIDAS[sku] ? `<button class="rev-btn" onclick="volverAFotoAutomatica('${sku}')">↺ Volver a la foto automática</button>` : ''}
    ${FOTOS_ESCALA[sku] ? `<button class="rev-btn" onclick="restablecerTamano('${sku}')">↔ Tamaño normal</button>` : ''}
    <button class="rev-btn" onclick="cerrarSelectorFoto()">Cerrar</button></div>`;
  box.innerHTML = h;
  cargarMiniaturas(box);
  const i = document.getElementById('sel-buscar');
  if (i && busqueda) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

// Las miniaturas se cargan a medida que aparecen en pantalla
const MINI_URL = {};
let _miniObs = null;
function cargarMiniaturas(box) {
  if (_miniObs) _miniObs.disconnect();
  const poner = img => {
    const id = img.dataset.foto;
    if (!id || img.dataset.pedida) return;
    img.dataset.pedida = '1';
    if (MINI_URL[id]) { img.src = MINI_URL[id]; return; }
    if (FOTO_MINI.has(id)) { img.onerror = () => { img.onerror = null; FOTO_MINI.delete(id); delete img.dataset.pedida; poner(img); }; img.src = `${FOTOS_DIR}cand/${id}.webp`; return; }
    blobDeFoto(id).then(b => {
      MINI_URL[id] = MINI_URL[id] || URL.createObjectURL(b);
      img.src = MINI_URL[id];
    }).catch(() => {
      const t = img.parentNode;
      if (t) t.innerHTML = '<span class="sel-err">sin vista previa</span>';
    });
  };
  if (!('IntersectionObserver' in window)) { box.querySelectorAll('img[data-foto]').forEach(poner); return; }
  _miniObs = new IntersectionObserver(ents => ents.forEach(en => {
    if (en.isIntersecting) { _miniObs.unobserve(en.target); poner(en.target); }
  }), { root: document.getElementById('sel-modal'), rootMargin: '300px' });
  box.querySelectorAll('img[data-foto]').forEach(img => _miniObs.observe(img));
}

function cerrarSelectorFoto() { document.getElementById('sel-modal').classList.remove('on'); SEL_SKU = null; }

// Baja una foto del Drive y la pone en todas las tarjetas de ese SKU.
async function aplicarFotoASku(sku, id) {
  const chico = await blobDeFoto(id);
  // (no se revoca la anterior: puede estar compartida con otra tarjeta por «Pegar»)
  PHOTO_MAP[sku] = URL.createObjectURL(chico);
  FOTO_USADA[sku] = id;
  document.querySelectorAll(`#pdf-area .product-card[data-sku="${sku}"] .photo-inner`).forEach(inner => {
    inner.innerHTML = `<img src="${PHOTO_MAP[sku]}" alt="" crossorigin="anonymous">`;
  });
  updateFotosPill(); markFotosLoadedClass(); actualizarReporte();
}

async function elegirFoto(sku, id) {
  try {
    showFlash('Cargando foto…');
    await aplicarFotoASku(sku, id);
    FOTOS_ELEGIDAS[sku] = id;
    guardarFotosElegidas();
    showFlash(`✓ Foto guardada para el SKU ${sku}`);
    cerrarSelectorFoto();
  } catch (e) {
    showFlash('No se pudo bajar esa foto (' + e.message + ')', 'error');
  }
}

function restablecerTamano(sku) {
  delete FOTOS_ESCALA[sku]; guardarFotosEscala();
  document.querySelectorAll(`#pdf-area .product-card[data-sku="${sku}"]`).forEach(c => {
    delete c.dataset.photoScale; c.style.removeProperty('--photo-scale');
  });
  showFlash(`SKU ${sku}: tamaño normal`); pintarSelectorFoto('');
}

async function volverAFotoAutomatica(sku) {
  delete FOTOS_ELEGIDAS[sku];
  guardarFotosElegidas();
  const cand = idDeFoto(parseInt(sku, 10)) || [];
  for (const f of cand) {
    try { await aplicarFotoASku(sku, f.id); showFlash(`↺ SKU ${sku}: foto automática`); cerrarSelectorFoto(); return; }
    catch (e) {}
  }
  document.querySelectorAll(`#pdf-area .product-card[data-sku="${sku}"] .photo-inner`)
    .forEach(inner => { inner.innerHTML = '<div class="photo-placeholder">◌</div>'; });
  delete PHOTO_MAP[sku]; delete FOTO_USADA[sku];
  showFlash(`SKU ${sku}: no hay foto automática`, 'warn');
  cerrarSelectorFoto();
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.getElementById('sel-modal').classList.contains('on')) cerrarSelectorFoto();
});

/* ----------------------------------------------------------------
   REVISIÓN DE LA CARGA
   Junta en un solo lugar lo que puede haber salido mal:
     1. Planillas que no se pudieron leer en vivo
     2. Productos con stock que no están en la lista de precios
     3. Productos que salen en el archivo y no tienen foto
   ---------------------------------------------------------------- */
const escHTML = t => String(t == null ? '' : t)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function nombreDe(sku) {
  const o = FAMILIAS_MAP[sku];
  if (o && o.nombre) return o.nombre;
  const p = STOCK_MAP[String(sku)];
  return p ? p.nombre : '';
}

function estadoFuentes() {
  const nivel = txt => {
    if (!txt) return 'warn';
    if (/no se pudo|sin datos/i.test(txt)) return 'err';
    if (/copia/i.test(txt)) return 'warn';
    return 'ok';
  };
  return [
    { nombre: 'Stock (Excel del mail «Stock Leuk Iluminación»)', txt: ORIGEN.stock },
    { nombre: 'Organización (HUB de Marketing)', txt: ORIGEN.org },
    { nombre: 'Ventiladores (maestro Laftdren)', txt: ORIGEN.vent },
    { nombre: 'Lista de precios Leuk', txt: ORIGEN.precios },
    { nombre: 'Lista de precios Laftdren', txt: ORIGEN.preciosLaft },
  ].map(f => Object.assign(f, { nivel: nivel(f.txt) }));
}

function productosSinFoto() {
  if (FOTOS_ESTADO !== 'listas') return null;
  const area = document.getElementById('pdf-area');
  if (!area) return [];
  const vistos = new Set(), out = [];
  area.querySelectorAll('.product-card[data-sku]').forEach(card => {
    const sku = card.dataset.sku;
    if (vistos.has(sku) || PHOTO_MAP[sku]) return;
    vistos.add(sku);
    const sec = card.closest('section.seccion');
    const diag = (DIAG_LOG || []).filter(d => String(d.sku) === sku).pop();
    out.push({ sku, nombre: nombreDe(sku), seccion: sec ? sec.dataset.corte : '',
               motivo: diag ? diag.metodo : '' });
  });
  return out;
}

function contarAlertas() {
  const fotos = productosSinFoto() || [];
  const fuentes = estadoFuentes().filter(f => f.nivel === 'err').length;
  return SIN_PRECIO.size + fotos.length + fuentes;
}

function actualizarReporte() {
  const btn = document.getElementById('btn-revision');
  const cnt = document.getElementById('rev-count');
  if (!btn || !cnt) return;
  const n = contarAlertas();
  const enCurso = !ORIGEN.stock || FOTOS_ESTADO !== 'listas';
  cnt.textContent = enCurso && n === 0 ? '…' : (n === 0 ? '✓' : n);
  btn.classList.toggle('rev-warn', n > 0);
  btn.classList.toggle('rev-ok', n === 0 && !enCurso);
  if (document.getElementById('rev-modal').classList.contains('on')) pintarRevision();
}

function pintarRevision() {
  const box = document.getElementById('rev-box');
  const fuentes = estadoFuentes();
  const sinFoto = productosSinFoto();
  const sinPrecio = [...SIN_PRECIO].sort((a, b) => a - b);
  const tagFuente = { ok: ['ok', 'OK'], warn: ['warn', 'COPIA'], err: ['err', 'FALLÓ'] };

  let h = `<div class="rev-head"><h2>Revisión de la carga</h2>
    <button class="rev-x" onclick="cerrarRevision()" title="Cerrar">×</button></div>
    <div class="rev-sub">Archivo del ${escHTML(fechaLargaElegida())}</div>`;

  // 1) Fuentes
  h += `<div class="rev-sec"><h3>1 · Planillas</h3>
    <p>«COPIA» quiere decir que la planilla no se pudo leer en ese momento y se usó la última que leyó el equipo.</p>
    <table class="rev-table">`;
  fuentes.forEach(f => {
    const [cls, lbl] = tagFuente[f.nivel];
    h += `<tr><td style="width:34%"><span class="rev-tag ${cls}">${lbl}</span>${escHTML(f.nombre)}</td>
      <td>${escHTML(f.txt || 'todavía no se leyó')}</td></tr>`;
  });
  h += `</table></div>`;

  // 2) Sin precio
  h += `<div class="rev-sec"><h3>2 · Con stock pero sin precio (${sinPrecio.length})</h3>`;
  if (!PRECIOS) {
    h += `<p>La lista de precios todavía no se cargó.</p>`;
  } else if (!sinPrecio.length) {
    h += `<p class="rev-empty">✓ Todos los productos con stock figuran en su lista de precios (Leuk o Laftdren).</p>`;
  } else {
    const nMostrar = sinPrecio.filter(seMuestraSinPrecio).length;
    h += `<p>Tienen stock en el depósito pero no figuran en la lista de precios
      (devoluciones de discontinuados, muestras anticipadas…). Van ocultos del PDF:
      marcá «Mostrar» en los que sí querés que aparezcan. La elección queda guardada.
      ${nMostrar ? `<b style="color:#c8a84c">Se muestran ${nMostrar} de ${sinPrecio.length}.</b>` : ''}</p>
      <div class="rev-sp-btns">
        <button class="rev-btn" onclick="marcarTodosSinPrecio(true)">Mostrar todos</button>
        <button class="rev-btn" onclick="marcarTodosSinPrecio(false)">Ocultar todos</button>
      </div>
      <table class="rev-table"><tr><th style="width:74px">Mostrar</th><th>SKU</th><th>Producto</th><th>Disponibilidad</th></tr>`;
    sinPrecio.forEach(sku => {
      const p = STOCK_MAP[String(sku)] || {};
      const on = seMuestraSinPrecio(sku);
      h += `<tr class="${on ? 'rev-sp-on' : ''}">
        <td><label class="rev-check"><input type="checkbox" ${on ? 'checked' : ''}
          onchange="setMostrarSinPrecio(${Number(sku)}, this.checked)" aria-label="Mostrar SKU ${sku} en el PDF"></label></td>
        <td class="sku">${sku}</td><td>${escHTML(nombreDe(sku))}</td><td>${escHTML(p.disp || '')}</td></tr>`;
    });
    h += `</table>`;
  }
  if (NO_CONTROLADOS.length) {
    h += `<p style="margin-top:8px;color:#777">No se pudieron controlar ${NO_CONTROLADOS.length} ventiladores Laftdren con stock: la lista de precios Laftdren no se cargó.</p>`;
  }
  h += `</div>`;

  // 3) Sin foto
  h += `<div class="rev-sec"><h3>3 · En el archivo pero sin foto${sinFoto ? ` (${sinFoto.length})` : ''}</h3>`;
  if (sinFoto === null) {
    h += `<p>Las fotos todavía se están cargando…</p>`;
  } else if (!sinFoto.length) {
    h += `<p class="rev-empty">✓ Todos los productos del archivo tienen foto.</p>`;
  } else {
    h += `<p>Salen en el PDF con el recuadro vacío. Se puede elegir otra foto del Drive (clic en la foto → 🖼️ Elegir; queda guardada para la próxima) o subirla al Drive: aparece al día siguiente.</p>
      <table class="rev-table"><tr><th>SKU</th><th>Producto</th><th>Sección</th><th>Por qué</th></tr>`;
    sinFoto.forEach(f => {
      h += `<tr><td class="sku">${f.sku}</td><td>${escHTML(f.nombre)}</td>
        <td>${escHTML(reemplazoTerminologia(f.seccion))}</td><td style="color:#888">${escHTML(f.motivo)}</td></tr>`;
    });
    h += `</table>`;
  }
  h += `</div>`;

  h += `<div class="rev-actions">
    <span style="flex:1"></span>
    <button class="rev-btn" onclick="descargarRevision()">⬇ Descargar reporte (.txt)</button>
    <button class="rev-btn" onclick="cerrarRevision()">Cerrar</button></div>`;
  box.innerHTML = h;
}

function abrirRevision() { pintarRevision(); document.getElementById('rev-modal').classList.add('on'); }
function cerrarRevision() { document.getElementById('rev-modal').classList.remove('on'); }

function guardarSinPrecioMostrar() {
  LS.set(LS_KEY_SIN_PRECIO_MOSTRAR, JSON.stringify(SIN_PRECIO_MOSTRAR));
  guardarAjusteCompartido('sinprecio', SIN_PRECIO_MOSTRAR);
}
function setMostrarSinPrecio(sku, v) {
  if (v) SIN_PRECIO_MOSTRAR[String(sku)] = true; else delete SIN_PRECIO_MOSTRAR[String(sku)];
  guardarSinPrecioMostrar();
  const scroll = document.getElementById('rev-modal').scrollTop;
  render();
  pintarRevision();
  document.getElementById('rev-modal').scrollTop = scroll;
}
function marcarTodosSinPrecio(v) {
  [...SIN_PRECIO].forEach(sku => {
    if (v) SIN_PRECIO_MOSTRAR[String(sku)] = true; else delete SIN_PRECIO_MOSTRAR[String(sku)];
  });
  guardarSinPrecioMostrar();
  const scroll = document.getElementById('rev-modal').scrollTop;
  render();
  pintarRevision();
  document.getElementById('rev-modal').scrollTop = scroll;
}

function descargarRevision() {
  const L = [];
  L.push('REVISIÓN DE LA CARGA — LEUK STOCK', 'Archivo del ' + fechaLargaElegida(), '');
  L.push('1 · PLANILLAS');
  estadoFuentes().forEach(f => L.push(`  [${f.nivel === 'ok' ? 'OK' : f.nivel === 'warn' ? 'COPIA' : 'FALLÓ'}] ${f.nombre}: ${f.txt || 'sin leer'}`));
  L.push('', `2 · CON STOCK PERO SIN PRECIO (${SIN_PRECIO.size})`);
  [...SIN_PRECIO].sort((a, b) => a - b).forEach(sku =>
    L.push(`  SKU ${sku}  ${nombreDe(sku)}  [${(STOCK_MAP[String(sku)] || {}).disp || ''}]` +
      (seMuestraSinPrecio(sku) ? '  — SE MUESTRA en el PDF' : '  — oculto')));
  const sf = productosSinFoto();
  L.push('', '3 · EN EL ARCHIVO PERO SIN FOTO' + (sf ? ` (${sf.length})` : ' (fotos todavía cargando)'));
  (sf || []).forEach(f => L.push(`  SKU ${f.sku}  ${f.nombre}  —  ${reemplazoTerminologia(f.seccion)}${f.motivo ? '  (' + f.motivo + ')' : ''}`));
  guardarArchivo(`LEUK_revision_${fechaISOElegida()}.txt`,
    new Blob([L.join('\n')], { type: 'text/plain;charset=utf-8' }));
}

// Toggle de las guías A4
function toggleGuides() {
  const area = document.getElementById('pdf-area');
  const btn  = document.getElementById('btn-guides');
  area.classList.toggle('show-guides');
  btn.classList.toggle('activo', area.classList.contains('show-guides'));
}

// Marca cuando hay fotos cargadas (cambia el cursor sobre las imágenes)
function markFotosLoadedClass() {
  const area = document.getElementById('pdf-area');
  if (!area) return;
  area.classList.toggle('fotos-loaded', Object.keys(PHOTO_MAP).length > 0);
}

// Espera a que TODAS las imágenes del #pdf-area estén decodificadas.
// Esto soluciona las "fotos blancas" al inicio del PDF: html2canvas
// snapshotea el DOM antes de que blob:URLs grandes terminen de decodificar.
function waitForAllImages(root) {
  const imgs = Array.from(root.querySelectorAll('img'));
  return Promise.all(imgs.map(img => {
    if (img.complete && img.naturalWidth > 0) {
      // Si ya está cargada, decode() devuelve una promesa que resuelve enseguida
      return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    }
    return new Promise(resolve => {
      const done = () => resolve();
      img.addEventListener('load',  done, { once: true });
      img.addEventListener('error', done, { once: true });
      // timeout defensivo: si una imagen nunca carga, no bloqueamos el PDF para siempre
      setTimeout(done, 8000);
    }).then(() => img.decode ? img.decode().catch(() => {}) : null);
  }));
}

/* ----------------------------------------------------------------
   ESPERAR FUENTES — fix de "tipografía bold/espaciada en el export"
   ----------------------------------------------------------------
   Síntoma: en la preview las tipografías se ven correctas (Barlow
   Condensed liviana, espaciado normal) pero al exportar el PDF/JPG
   aparecen con tracking aumentado y aspecto bold/negrita falsa.

   Causa: las Google Fonts se cargan con &display=swap, que le
   indica al browser que mientras la fuente no esté lista MUESTRE
   el texto con la fuente de fallback de sistema (Arial/Helvetica).
   html2canvas no espera fuentes — solo espera imágenes — así que
   captura el DOM antes de que Barlow Condensed esté disponible
   y rasteriza Arial. Como Arial es más ancha que Barlow Condensed
   y los font-weight 700/800 no existen en Arial regular, el
   browser hace "fake bold sintético" (engrosado por software) →
   las letras aparecen más gruesas y el letter-spacing del CSS
   se aplica sobre glifos más anchos → tracking visible.

   Solución (estándar CSS Font Loading API):
     1) document.fonts.load(spec) → fuerza el download de cada
        peso usado en el catálogo (no es opcional: el browser
        sólo descarga los pesos que cree necesitar, y en cards
        invisibles puede no haberlos pedido todavía).
     2) document.fonts.ready → resuelve cuando TODAS las fuentes
        usadas están listas para renderizar.

   Robustez: si una fuente nunca carga (sin internet, CDN bloqueado),
   el .catch silencioso permite que el export siga con fallback en
   vez de bloquearse para siempre. timeout defensivo igual que
   waitForAllImages.
   ---------------------------------------------------------------- */
const FONTS_CRITICAS = [
  // Cada entrada es un CSS font shorthand: "<weight> <size> <family>"
  // El size no afecta la elección de fuente, sólo es requerido por la API.
  '300 16px "Roboto"',
  '400 16px "Roboto"',
  '500 16px "Roboto"',
  '600 16px "Roboto"',
  '700 16px "Roboto"',
  '300 16px "Roboto Condensed"',
  '400 16px "Roboto Condensed"',
  '600 16px "Roboto Condensed"',
  '700 16px "Roboto Condensed"',
];

function waitForAllFonts(timeoutMs = 8000) {
  // Si la API no existe (browsers muy viejos), salir limpio.
  if (!document.fonts || !document.fonts.load) return Promise.resolve();

  // Forzar carga de cada peso crítico. Cada .load() rechaza si la
  // fuente no resuelve — lo silenciamos para que un peso suelto roto
  // no bloquee el resto.
  const loads = FONTS_CRITICAS.map(spec =>
    document.fonts.load(spec).catch(() => {})
  );

  // Promesa que rechaza después del timeout (no bloquear el export
  // si el CDN está caído).
  const timeout = new Promise(resolve => setTimeout(resolve, timeoutMs));

  // Race: lo que ocurra primero — todas las fuentes listas, o timeout.
  return Promise.race([
    Promise.all(loads).then(() => document.fonts.ready),
    timeout
  ]);
}

/* ----------------------------------------------------------------
   GENERAR PDF
   ---------------------------------------------------------------- */
/* ----------------------------------------------------------------
   GENERAR PDF — HOJAS DE ALTO VARIABLE, CORTE DONDE EL USUARIO DICE.
   Modelo nuevo:
     • El catálogo se parte en SEGMENTOS por los cortes manuales que
       insertó el usuario (.pdf-page-break). Si no hay cortes, todo es
       UN segmento.
     • Cada segmento se exporta como UNA hoja del PDF. El alto de esa
       hoja es exactamente la suma de los altos de los bloques que la
       componen — NO se rellena a A4. Si el segmento mide menos que A4,
       la hoja queda más corta. Si mide más, queda más larga.
     • Las hojas tienen ancho fijo (210mm = A4 width) y alto variable.
     • No hay cortes automáticos por límite de página: solo los manuales.
   Por qué cambió respecto a la versión anterior:
     El usuario reportó que el PDF metía espacios en blanco al final de
     páginas A4 y cortaba imágenes a la mitad cuando el contenido excedía
     A4 sin un corte manual. Ahora el usuario controla EXACTAMENTE dónde
     cortan las hojas; las imágenes nunca se rompen porque dentro de un
     segmento todo va seguido en una sola "página larga".
   ---------------------------------------------------------------- */
async function generatePDF() {
  if (FOTOS_ESTADO === 'cargando' &&
      (await preguntar(`Todavía se están cargando fotos del Drive (${FOTOS_AVANCE}).\nSi exportás ahora, las que falten salen con el recuadro vacío.`, 'Esperar', 'Exportar igual'))) return;
  showOverlay('GENERANDO PDF', 'Preparando exportación…', false);
  document.getElementById('btn-pdf').disabled = true;

  const filename = `${nombreExport()}.pdf`;
  const el = document.getElementById('pdf-area');

  // Detección robusta de las librerías (ver scripts en <head>)
  const _html2canvas = window.html2canvas
                    || (window.html2pdf && window.html2pdf.html2canvas);
  const _jsPDF = (window.jspdf && window.jspdf.jsPDF)
              || window.jsPDF
              || (window.html2pdf && window.html2pdf.jsPDF);
  if (!_html2canvas || !_jsPDF) {
    const missing = [];
    if (!_html2canvas) missing.push('html2canvas');
    if (!_jsPDF) missing.push('jsPDF');
    alert(
      'No se pudieron cargar las librerías de PDF (' + missing.join(', ') + ').\n\n' +
      'Posibles causas:\n' +
      '• Estás abriendo el archivo sin conexión a internet (las librerías se descargan de un CDN la primera vez).\n' +
      '• Un bloqueador de scripts / red corporativa está bloqueando cdnjs.cloudflare.com.\n\n' +
      'Solución: refrescá la página estando conectado a internet. Una vez cargadas, el navegador las cachea.'
    );
    document.getElementById('btn-pdf').disabled = false;
    hideOverlay();
    return;
  }

  deselectCard();
  const teniaGuides = el.classList.contains('show-guides');
  if (teniaGuides) el.classList.remove('show-guides');

  try {
    // 1) Esperar a que TODAS las imágenes terminen de decodificarse.
    showOverlay('GENERANDO PDF', 'Esperando que carguen todas las fotos…', false);
    await waitForAllImages(el);

    // 1.bis) Esperar a que las tipografías web (Roboto / Roboto Condensed)
    //        estén disponibles. Sin esto, html2canvas captura con el
    //        fallback de sistema y el texto sale con tracking y bold falso.
    //        Ver comentario completo en la definición de waitForAllFonts().
    showOverlay('GENERANDO PDF', 'Esperando que carguen las tipografías…', false);
    await waitForAllFonts();

    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 80)));

    // 2) Agrupar los hijos del #pdf-area en SEGMENTOS. Un segmento es la
    //    lista de bloques (portada, secciones) entre dos cortes manuales
    //    (o entre el principio y un corte, o entre un corte y el final).
    const segments = [];
    let current = [];
    for (const child of Array.from(el.children)) {
      if (child.classList && child.classList.contains('pdf-page-break')) {
        if (current.length) segments.push(current);
        current = [];
        continue;
      }
      if (child.classList && child.classList.contains('insert-break-zone')) continue;
      if (child.id === 'photo-flash') continue;
      current.push(child);
    }
    if (current.length) segments.push(current);
    if (segments.length === 0) throw new Error('No hay contenido para exportar.');

    // 3) Activar modo export (CSS .exporting: oculta toolbars, desactiva
    //    mix-blend-mode que html2canvas no soporta, etc).
    el.classList.add('exporting');

    const SCALE = 4;           // resolución del canvas (4× → ~300 DPI en A4, trazos tipográficos nítidos)
    const PAGE_W_MM = 210;     // ancho de hoja en mm (A4 width)

    let pdf = null;
    let robotoAvailable = false;
    const totalBlocks = segments.reduce((s, seg) => s + seg.length, 0);
    let renderedBlocks = 0;

    // Contabilidad para los links internos de las notas (ver
    // recolectarLinksNota / aplicarLinksNota).
    const blockPos    = new Map();   // bloque DOM → { page, yMm }
    const pageHeights = [];          // alto en mm por página (1-based)
    const linksNota   = [];          // rectángulos clickeables pendientes

    showOverlay('GENERANDO PDF', `Hoja 0 / ${segments.length}…`, true);

    // 4) Procesar cada segmento → una hoja del PDF
    for (let si = 0; si < segments.length; si++) {
      const seg = segments[si];

      // 4.1) Renderizar TODOS los bloques del segmento a sus canvases
      //      individuales. Hacemos uno por uno (no todos juntos) para
      //      respetar el límite de canvas del navegador.
      const blockCanvases = [];
      for (let bi = 0; bi < seg.length; bi++) {
        const block = seg[bi];

        const canvas = await _html2canvas(block, {
          scale: SCALE,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          imageTimeout: 15000
        });
        blockCanvases.push(canvas);
        renderedBlocks++;

        const pct = Math.round((renderedBlocks / totalBlocks) * 100);
        updateOverlayProgress(pct,
          `Hoja ${si + 1} / ${segments.length} — bloque ${bi + 1} / ${seg.length}…`);
        await new Promise(r => setTimeout(r, 0));
      }

      // 4.2) Calcular alto total del segmento en mm.
      //      Usamos el ancho del #pdf-area como referencia fija (todos los
      //      bloques deben tener ese mismo ancho en px * SCALE).
      //      Si algún canvas difiere por 1-2px de antialiasing, normalizamos.
      const refWidthPx = el.offsetWidth * SCALE;   // ancho canónico esperado
      const totalPx = blockCanvases.reduce((s, c) => s + c.height, 0);
      // Para el ratio usamos el ancho real del primer canvas (el más fiable)
      const widthPx = blockCanvases[0] ? blockCanvases[0].width : refWidthPx;
      const pageHmm = (totalPx / widthPx) * PAGE_W_MM;

      // 4.3) Crear o agregar la hoja con DIMENSIONES CUSTOM.
      //      jsPDF permite ancho×alto arbitrarios por página.
      //
      //      ★ FIX: jsPDF v2.5.1, cuando recibe `format: [W, H]` con
      //      `orientation: 'portrait'` y W > H, detecta que es
      //      matemáticamente landscape y SWAP las dimensiones para
      //      forzar portrait (queda H × W en vez de W × H). Resultado:
      //      `addImage(image, 0, 0, W, H)` dibuja con ancho W en una
      //      hoja que en realidad mide H de ancho, y la imagen se
      //      desborda por la derecha → COLUMNAS CORTADAS.
      //      Pasa cuando un segmento es corto (pageHmm < PAGE_W_MM,
      //      o sea cuando la hoja resulta de menos de 210mm de alto).
      //      Solución: pasar la orientation correcta así jsPDF no
      //      necesita swap.
      const orientation = pageHmm < PAGE_W_MM ? 'landscape' : 'portrait';
      if (pdf === null) {
        pdf = new _jsPDF({
          unit: 'mm',
          format: [PAGE_W_MM, pageHmm],
          orientation,
          compress: true
        });
        // Registrar Roboto en jsPDF para la capa de texto invisible.
        // Se hace una sola vez después de crear la primera instancia,
        // ya que addFileToVFS queda en el prototipo global.
        showOverlay('GENERANDO PDF', 'Registrando tipografía Roboto…', false);
        robotoAvailable = await ensureRobotoInJsPDF(pdf);
      } else {
        pdf.addPage([PAGE_W_MM, pageHmm], orientation);
      }
      pageHeights[si + 1] = pageHmm;   // las páginas de jsPDF son 1-based

      // 4.4) Colocar cada bloque a su Y correspondiente, uno debajo del otro.
      //      Usamos siempre widthPx como referencia para que la proporción
      //      mm/px sea consistente aunque algún canvas difiera 1-2px.
      //
      //      NUEVO (PDF buscable): después de pegar la imagen rasterizada
      //      de cada bloque, superponemos una capa de TEXTO INVISIBLE
      //      con el contenido real (nombres, SKUs, títulos). Esta capa
      //      no se ve pero es seleccionable con el mouse y encontrable
      //      con Ctrl+F. Es la misma técnica que usan los PDFs creados
      //      con OCR (Adobe Acrobat, ABBYY): el aspecto visual viene
      //      100% del raster, y el texto buscable se monta encima
      //      en modo "invisible rendering" (PDF text rendering mode 3).
      let cursorPx = 0;
      for (let bi = 0; bi < blockCanvases.length; bi++) {
        const c = blockCanvases[bi];
        const cHmm = (c.height / widthPx) * PAGE_W_MM;
        const cYmm = (cursorPx  / widthPx) * PAGE_W_MM;
        // Ancho siempre PAGE_W_MM para llenar la hoja de borde a borde
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG',
                     0, cYmm, PAGE_W_MM, cHmm);

        // Capa de texto invisible para este bloque. Posicionada en la
        // misma Y que la imagen, usando el bloque DOM original para
        // leer textos y bounding boxes.
        addInvisibleTextLayer(pdf, seg[bi], cYmm, PAGE_W_MM, robotoAvailable);

        // Pasada 1 de los links internos: dónde quedó este bloque y qué
        // notas clickeables contiene.
        blockPos.set(seg[bi], { page: si + 1, yMm: cYmm });
        recolectarLinksNota(seg[bi], cYmm, PAGE_W_MM, si + 1, linksNota);

        cursorPx += c.height;
      }
    }

    // Pasada 2: ahora que existen todas las hojas, resolver los destinos.
    showOverlay('GENERANDO PDF', 'Escribiendo links internos…', false);
    aplicarLinksNota(pdf, linksNota, blockPos, pageHeights, PAGE_W_MM);

    showOverlay('GENERANDO PDF', 'Listo · confirmá la descarga', false);
    await guardarArchivo(filename, pdf.output('blob'));

  } catch(err) {
    console.error('[PDF]', err);
    alert('Error generando PDF: ' + ((err && err.message) || err));
  } finally {
    el.classList.remove('exporting');
    if (teniaGuides) el.classList.add('show-guides');
    hideOverlay();
    document.getElementById('btn-pdf').disabled = false;
  }
}

/* ----------------------------------------------------------------
   CAPA DE TEXTO INVISIBLE (PDF buscable)
   ----------------------------------------------------------------
   Recorre todos los elementos de texto visibles dentro de `block`
   (un nodo DOM del #pdf-area) y los dibuja en el PDF con
   renderingMode='invisible'. Cada texto queda posicionado en su
   bounding box real (relativo al bloque), de modo que coincide
   con lo que el ojo ve en la imagen rasterizada.

   Por qué invisible y no blanco/transparente:
     - El render-mode 3 de PDF marca el texto como "no se dibuja
       pero se selecciona/busca". Es el estándar para PDFs OCR.
     - Si usáramos color blanco, el texto sería seleccionable pero
       el cursor de selección "tacharía" el texto cuando el fondo
       no sea blanco (banners negros, headers grises) y se notaría
       en algunos visores.

   Por qué Helvetica (default jsPDF) y no la tipo custom del usuario:
     - El aspecto visual viene 100% de la imagen JPEG ya pegada
       (que SÍ usa la tipo custom porque html2canvas la respetó).
     - La capa invisible solo necesita TEXTO + POSICIÓN para
       Ctrl+F y selección. No hace falta cargar la fuente custom
       en jsPDF (que sería un dolor de cabeza con TTF/OTF).
   ---------------------------------------------------------------- */
/* ----------------------------------------------------------------
   ROBOTO EN jsPDF — capa de texto invisible
   ----------------------------------------------------------------
   Para que la capa invisible use Roboto (igual que la capa visual),
   necesitamos embeber la fuente en jsPDF como base64. jsPDF solo
   incluye Helvetica/Courier/Times de fábrica; cualquier otra fuente
   requiere registro explícito vía addFileToVFS + addFont.

   Cargamos dos pesos desde Google Fonts CSS API v2:
     - Regular (400) → para prod-sku, sec-part-light, leuk-logo-sub
     - Bold (700)    → para prod-name, sec-part-bold, leuk-logo-txt

   El flujo es:
     1) Fetch del CSS de Google Fonts → extraer URL del .woff2
     2) Fetch del .woff2 → convertir a base64
     3) addFileToVFS + addFont en jsPDF
   Se ejecuta UNA sola vez (lazy, al primer export). Si falla (sin
   internet, CDN bloqueado), silenciamos y usamos Helvetica como
   fallback — el PDF se genera igual, solo pierde la coincidencia
   de fuente en la capa invisible.

   IMPORTANTE — formato TTF, no woff2:
   jsPDF espera TTF/OTF. Si se le pasa woff2 (que es lo que Google
   Fonts CSS entrega por defecto), el campo /BBox de la fuente queda
   mal formado y Acrobat muestra un warning de "cuadro /BBox erróneo"
   aunque el PDF se visualice correctamente. Cargamos los TTF
   directamente desde el repositorio oficial de Google Fonts en GitHub
   (raw.githubusercontent.com) para evitar ese problema.
   ---------------------------------------------------------------- */
let _robotoJsPdfReady = null;   // null = no iniciado, Promise = en curso/resuelto

async function ensureRobotoInJsPDF(pdf) {
  // Memoizar: si ya lo intentamos (éxito o fallo), no repetir.
  if (_robotoJsPdfReady === null) {
    _robotoJsPdfReady = (async () => {
      try {
        // Roboto viaja con la página (fuentes.js): no hace falta bajarla.
        if (!window.ROBOTO_TTF) throw new Error('fuentes.js no cargó');
        const b64Regular = window.ROBOTO_TTF.regular, b64Bold = window.ROBOTO_TTF.bold;

        // Registrar ambas variantes en la instancia global de jsPDF.
        // addFileToVFS registra el binario; addFont lo asocia a un nombre.
        // Cada instancia de jsPDF (new _jsPDF(...)) hereda el VFS global
        // del prototipo, así que esto vale para todo el export.
        pdf.addFileToVFS('Roboto-Regular.ttf', b64Regular);
        pdf.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
        pdf.addFileToVFS('Roboto-Bold.ttf', b64Bold);
        pdf.addFont('Roboto-Bold.ttf', 'Roboto', 'bold');

        console.log('[PDF] Roboto TTF registrada en jsPDF OK — sin warnings de /BBox');
        return true;
      } catch(err) {
        console.warn('[PDF] No se pudo cargar Roboto en jsPDF, usando Helvetica como fallback:', err);
        return false;
      }
    })();
  }
  return _robotoJsPdfReady;
}

const INVISIBLE_TEXT_SELECTORS = [
  '.titulo-stock',
  '.leuk-logo-txt',
  '.leuk-logo-sub',
  '.sec-part-bold',
  '.sec-part-semibold',
  '.sec-part-light',
  '.sec-part-sep',
  '.banner-nuevos',
  '.badge-nuevo',
  '.badge-descontinuado',
  '.badge-disp',
  '.ref-disp-titulo',
  '.ref-disp-txt',
  '.sub-header-txt',
  '.prod-name',
  '.prod-sku'
].join(',');

/* ----------------------------------------------------------------
   LINKS INTERNOS EN EL PDF (notas interactivas)
   ----------------------------------------------------------------
   Se resuelven en DOS PASADAS porque un link puede apuntar hacia
   adelante, a una página que todavía no existe cuando se dibuja la
   página de origen.

     Pasada 1 (durante el loop de export): se anota el rectángulo
       clickeable de cada nota, en mm y ya referido a su página.
     Pasada 2 (una vez creadas todas las hojas): se resuelve el destino
       a página + Y y se escriben las anotaciones /Link.

   Detalle fino de jsPDF 2.5.1: para el destino se usa magFactor 'FitH',
   que escribe el valor de `top` CRUDO en el PDF. Los otros modos pasan
   por getVerticalCoordinate(), que convierte usando el alto de la página
   ACTIVA en el momento de guardar — y acá las hojas tienen alto variable,
   así que esa conversión daría destinos corridos. Con 'FitH' calculamos
   nosotros el punto exacto contra el alto de la hoja destino.
   ---------------------------------------------------------------- */
function recolectarLinksNota(block, blockOffsetYmm, pageWmm, pageNumber, out) {
  if (!block || !block.querySelectorAll) return;
  const blockRect = block.getBoundingClientRect();
  if (blockRect.width <= 0) return;
  const mmPerPx = pageWmm / blockRect.width;

  // Un poco de área extra alrededor del texto: el target real de click en
  // un visor de PDF conviene que sea algo más generoso que el glifo.
  const PAD_MM = 1.2;

  block.querySelectorAll('.prod-nota-link').forEach(el => {
    const destinos = (el.dataset.destinos || '').split(',').filter(Boolean);
    if (!destinos.length) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    out.push({
      pageNumber,
      x: (r.left - blockRect.left) * mmPerPx - PAD_MM,
      y: (r.top  - blockRect.top ) * mmPerPx + blockOffsetYmm - PAD_MM,
      w: r.width  * mmPerPx + PAD_MM * 2,
      h: r.height * mmPerPx + PAD_MM * 2,
      destinos,
      modo: el.dataset.modo || 'seccion'
    });
  });
}

function aplicarLinksNota(pdf, links, blockPos, pageHeights, pageWmm) {
  if (!links || !links.length) return 0;
  const SF = pdf.internal.scaleFactor;      // mm → pt
  const MARGEN_MM = 4;                      // aire arriba del destino
  let aplicados = 0;

  for (const L of links) {
    const destino = destinoDeNota(L.destinos, L.modo);
    if (!destino) continue;
    const pos = blockPos.get(destino.bloque);
    if (!pos) continue;
    const hDestMm = pageHeights[pos.page];
    if (!hDestMm) continue;

    // Desplazamiento del ancla DENTRO de su bloque. En modo 'seccion' el
    // ancla es el bloque mismo, así que da 0 y se aterriza en el título.
    // En modo 'producto' da la altura hasta la tarjeta del PRISMA.
    const bRect = destino.bloque.getBoundingClientRect();
    let offsetMm = 0;
    if (bRect.width > 0 && destino.ancla !== destino.bloque) {
      const aRect = destino.ancla.getBoundingClientRect();
      offsetMm = (aRect.top - bRect.top) * (pageWmm / bRect.width);
    }

    // Y destino medida desde el TOPE de la hoja → punto PDF desde abajo
    const yDestMm = Math.max(0, pos.yMm + offsetMm - MARGEN_MM);
    const topPt   = (hDestMm - yDestMm) * SF;

    // setPage antes de link(): el rectángulo de origen se convierte contra
    // el alto de la página activa, y acá cada hoja mide distinto.
    pdf.setPage(L.pageNumber);
    pdf.link(L.x, L.y, L.w, L.h, {
      pageNumber: pos.page,
      magFactor: 'FitH',
      top: topPt
    });
    aplicados++;
  }
  console.log(`[PDF] links internos escritos: ${aplicados} / ${links.length}`);
  return aplicados;
}

function addInvisibleTextLayer(pdf, block, blockOffsetYmm, pageWmm, robotoAvailable) {
  if (!block || !block.getBoundingClientRect) return;
  const blockRect = block.getBoundingClientRect();
  if (blockRect.width <= 0) return;

  const mmPerPx = pageWmm / blockRect.width;

  // Recolectar elementos de texto. Si el bloque mismo coincide
  // con uno de los selectores (ej. un header de sección), también
  // lo incluimos.
  const els = Array.from(block.querySelectorAll(INVISIBLE_TEXT_SELECTORS));
  if (block.matches && block.matches(INVISIBLE_TEXT_SELECTORS)) {
    els.unshift(block);
  }

  for (const el of els) {
    // Filtrar elementos no visibles o sin texto
    const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;

    const xPx = r.left - blockRect.left;
    const yPx = r.top  - blockRect.top;
    const wPx = r.width;
    const hPx = r.height;

    const xMm = xPx * mmPerPx;
    const yMm = yPx * mmPerPx + blockOffsetYmm;
    const wMm = wPx * mmPerPx;
    const hMm = hPx * mmPerPx;

    // Tomar font-size del estilo computado y convertir a pt
    // (jsPDF usa pt para setFontSize: 1pt = 1/72 inch = 25.4/72 mm)
    const styles = window.getComputedStyle(el);
    const fontSizePx = parseFloat(styles.fontSize) || 10;
    const fontSizeMm = fontSizePx * mmPerPx;
    const fontSizePt = fontSizeMm * 72 / 25.4;

    pdf.setFontSize(fontSizePt);

    // Seleccionar fuente: Roboto si está disponible, Helvetica como fallback.
    // Detectar bold según font-weight computado (≥ 600 → bold).
    if (robotoAvailable) {
      const fw = parseInt(styles.fontWeight) || 400;
      const style = fw >= 600 ? 'bold' : 'normal';
      pdf.setFont('Roboto', style);
    } else {
      pdf.setFont('helvetica', 'normal');
    }

    // text-align del DOM → align de jsPDF
    const ta = styles.textAlign || 'left';
    let alignX, align;
    if (ta === 'center' || ta === '-webkit-center') {
      alignX = xMm + wMm / 2; align = 'center';
    } else if (ta === 'right' || ta === 'end') {
      alignX = xMm + wMm; align = 'right';
    } else {
      alignX = xMm; align = 'left';
    }

    // Soporte de multilínea: usamos splitTextToSize de jsPDF que
    // hace word-wrap según ancho disponible. Si el texto cabe en
    // una sola línea, devuelve un array de 1.
    let lines;
    try {
      lines = pdf.splitTextToSize(text, Math.max(wMm, fontSizeMm));
    } catch(e) {
      lines = [text];
    }
    if (!Array.isArray(lines)) lines = [lines];

    // Altura de línea: usamos line-height computado del CSS si está
    // disponible, sino 1.2 × font-size (default tipográfico estándar).
    let lineHeightMm;
    const lh = styles.lineHeight;
    if (lh && lh !== 'normal' && !isNaN(parseFloat(lh))) {
      lineHeightMm = parseFloat(lh) * mmPerPx;
    } else {
      lineHeightMm = fontSizeMm * 1.2;
    }

    // Si CSS sólo tiene una línea pero splitTextToSize devolvió
    // varias, distribuirlas verticalmente dentro de hMm.
    // Baseline de la primera línea ≈ top + ascent ≈ top + 0.8 × fontSize
    // (aproximación que funciona bien para sans-serif).
    const ascentMm = fontSizeMm * 0.8;

    // Si solo hay 1 línea y el bloque DOM tiene altura mayor que la fuente,
    // centramos verticalmente para que la selección caiga sobre el texto
    // visible (importante para tarjetas donde el texto tiene padding).
    let firstBaselineY;
    if (lines.length === 1 && hMm > fontSizeMm * 1.4) {
      firstBaselineY = yMm + hMm / 2 + ascentMm / 2;
    } else {
      firstBaselineY = yMm + ascentMm;
    }

    for (let i = 0; i < lines.length; i++) {
      const line = String(lines[i] || '');
      if (!line) continue;
      try {
        // CLAVE: renderingMode='invisible' debe pasarse en CADA llamada a
        // pdf.text(). El método global pdf.setTextRenderingMode(3) NO
        // funciona porque jsPDF genera un nuevo bloque BT/ET en cada
        // text() y solo respeta options.renderingMode adentro de ese
        // bloque. Verificado en el código fuente de jspdf 2.5.1:
        // text() lee `i.renderingMode` y emite `3 Tr` solo si está
        // presente, ignorando cualquier seteo global previo.
        pdf.text(line, alignX, firstBaselineY + i * lineHeightMm, {
          align,
          renderingMode: 'invisible'
        });
      } catch(e) { /* defensive: nunca abortar PDF por un texto raro */ }
    }
  }
}

/* ----------------------------------------------------------------
   GENERAR JPG (ZIP) — UN JPG POR HOJA, 300 DPI
   ----------------------------------------------------------------
   Mismo motor de segmentación que generatePDF:
     - Cada segmento manual (separado por .pdf-page-break) es UNA hoja.
     - Cada hoja sale como un .jpg dentro de un .zip.
     - Ancho de hoja = 210mm (A4 width), alto = variable según contenido.
     - Resolución: 300 DPI reales. Para A4 (210mm) eso son 2480 px de ancho.
       Calculamos el scale exacto de html2canvas para llegar a ese ancho
       desde el tamaño en pixels del #pdf-area.
     - Después de renderizar el JPG con canvas.toBlob, parcheamos el
       header JFIF para que el archivo declare 300 DPI (los navegadores
       guardan los JPGs como 72 DPI por defecto, lo que confunde a
       Photoshop/InDesign aunque los píxeles sean los correctos).
   ---------------------------------------------------------------- */
async function generateJPGs() {
  if (FOTOS_ESTADO === 'cargando' &&
      (await preguntar(`Todavía se están cargando fotos del Drive (${FOTOS_AVANCE}).\nSi exportás ahora, las que falten salen con el recuadro vacío.`, 'Esperar', 'Exportar igual'))) return;
  showOverlay('GENERANDO JPGs', 'Preparando exportación…', false);
  const btn = document.getElementById('btn-jpg');
  if (btn) btn.disabled = true;
  // También deshabilitamos el de PDF mientras se procesa (mismo motor)
  const btnPdf = document.getElementById('btn-pdf');
  if (btnPdf) btnPdf.disabled = true;

  const el = document.getElementById('pdf-area');

  const _html2canvas = window.html2canvas
                    || (window.html2pdf && window.html2pdf.html2canvas);
  const _JSZip = window.JSZip;
  if (!_html2canvas || !_JSZip) {
    const missing = [];
    if (!_html2canvas) missing.push('html2canvas');
    if (!_JSZip) missing.push('JSZip');
    alert(
      'No se pudieron cargar las librerías de JPG/ZIP (' + missing.join(', ') + ').\n\n' +
      'Posibles causas:\n' +
      '• Estás abriendo el archivo sin conexión a internet (las librerías se descargan de un CDN la primera vez).\n' +
      '• Un bloqueador de scripts está bloqueando cdnjs.cloudflare.com.\n\n' +
      'Solución: refrescá la página estando conectado a internet.'
    );
    if (btn) btn.disabled = false;
    if (btnPdf) btnPdf.disabled = false;
    hideOverlay();
    return;
  }

  deselectCard();
  const teniaGuides = el.classList.contains('show-guides');
  if (teniaGuides) el.classList.remove('show-guides');

  try {
    // 1) Esperar imágenes (mismo waitForAllImages que el PDF)
    showOverlay('GENERANDO JPGs', 'Esperando que carguen todas las fotos…', false);
    await waitForAllImages(el);

    // 1.bis) Esperar tipografías (mismo motivo y misma función que el PDF).
    //        Ver comentario completo en la definición de waitForAllFonts().
    showOverlay('GENERANDO JPGs', 'Esperando que carguen las tipografías…', false);
    await waitForAllFonts();

    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 80)));

    // 2) Segmentar igual que el PDF (cortes manuales = una hoja c/u)
    const segments = [];
    let current = [];
    for (const child of Array.from(el.children)) {
      if (child.classList && child.classList.contains('pdf-page-break')) {
        if (current.length) segments.push(current);
        current = [];
        continue;
      }
      if (child.classList && child.classList.contains('insert-break-zone')) continue;
      if (child.id === 'photo-flash') continue;
      current.push(child);
    }
    if (current.length) segments.push(current);
    if (segments.length === 0) throw new Error('No hay contenido para exportar.');

    // 3) Activar modo export (oculta toolbars, etc — igual que el PDF)
    el.classList.add('exporting');

    // 4) Calcular SCALE para llegar a 300 DPI a 210mm de ancho.
    //    El #pdf-area mide N px en pantalla. Esos N px se mapean a 210mm
    //    en la hoja final. Para que la hoja tenga 300 DPI:
    //      ancho_target_px = 210mm / 25.4 * 300 = 2480 px
    //      scale = 2480 / N
    const TARGET_DPI = 300;
    const PAGE_W_MM = 210;
    const TARGET_W_PX = Math.round(PAGE_W_MM / 25.4 * TARGET_DPI); // 2480
    const baseWpx = el.offsetWidth;
    const SCALE = TARGET_W_PX / baseWpx;

    const zip = new _JSZip();
    const totalBlocks = segments.reduce((s, seg) => s + seg.length, 0);
    let renderedBlocks = 0;

    showOverlay('GENERANDO JPGs', `Hoja 0 / ${segments.length}…`, true);

    // 5) Procesar segmento por segmento
    for (let si = 0; si < segments.length; si++) {
      const seg = segments[si];

      // 5.1) Renderizar bloques del segmento (mismo patrón que PDF
      //      pero con scale apuntando a 300 DPI exactos)
      const blockCanvases = [];
      for (let bi = 0; bi < seg.length; bi++) {
        const block = seg[bi];
        const canvas = await _html2canvas(block, {
          scale: SCALE,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          imageTimeout: 15000
        });
        blockCanvases.push(canvas);
        renderedBlocks++;
        const pct = Math.round((renderedBlocks / totalBlocks) * 90); // dejamos 10% para zip
        updateOverlayProgress(pct,
          `Hoja ${si + 1} / ${segments.length} — bloque ${bi + 1} / ${seg.length}…`);
        await new Promise(r => setTimeout(r, 0));
      }

      // 5.2) Componer todos los canvases del segmento en uno solo
      //      (concatenación vertical). Esto es la "hoja" final.
      const W = blockCanvases[0].width;
      const totalH = blockCanvases.reduce((s, c) => s + c.height, 0);

      // Defensivo: si el resultado excede el límite de canvas del browser
      // (típicamente 16384px de lado en Chrome/Firefox), abortamos con
      // un mensaje claro para que el usuario meta más cortes manuales.
      const MAX_CANVAS_SIDE = 16384;
      if (totalH > MAX_CANVAS_SIDE) {
        throw new Error(
          `La hoja ${si + 1} es demasiado larga (${totalH}px) para exportar a 300 DPI.\n` +
          `Insertá un corte manual ("+ insertar corte") en algún punto intermedio ` +
          `para dividirla en hojas más cortas.`
        );
      }

      const finalCanvas = document.createElement('canvas');
      finalCanvas.width = W;
      finalCanvas.height = totalH;
      const ctx = finalCanvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, totalH);
      let y = 0;
      for (const c of blockCanvases) {
        ctx.drawImage(c, 0, y);
        y += c.height;
      }

      // 5.3) Convertir a JPG (calidad 0.92 igual que el PDF) e inyectar
      //      la metadata de 300 DPI en el header JFIF.
      const blob = await new Promise(res =>
        finalCanvas.toBlob(res, 'image/jpeg', 0.92)
      );
      const arrayBuf = await blob.arrayBuffer();
      const u8 = new Uint8Array(arrayBuf);
      const u8WithDpi = setJPEGDensity(u8, TARGET_DPI);

      // 5.4) Agregar al zip. Nombre con padding cero (hoja_01, hoja_02…)
      //      para que el orden alfabético = orden de hojas.
      const pad = String(si + 1).padStart(2, '0');
      const filename = `${nombreExport()}-${pad}.jpg`;
      zip.file(filename, u8WithDpi);

      // Liberar memoria del canvas (importante con 300 DPI: cada hoja
      // puede pesar 50-100MB en RAM si es larga)
      finalCanvas.width = 0; finalCanvas.height = 0;
      for (const c of blockCanvases) { c.width = 0; c.height = 0; }
    }

    // 6) Generar el zip y descargarlo
    updateOverlayProgress(92, 'Comprimiendo ZIP…');
    const zipBlob = await zip.generateAsync(
      { type: 'blob', compression: 'STORE' }, // JPGs ya están comprimidos,
      // STORE evita CPU innecesaria sin reducir tamaño significativo
      (meta) => {
        // meta.percent: 0–100 del proceso de zipear
        const pct = 92 + Math.round(meta.percent * 0.08);
        updateOverlayProgress(pct, `Comprimiendo ZIP… ${Math.round(meta.percent)}%`);
      }
    );

    showOverlay('GENERANDO JPGs', 'Listo · confirmá la descarga', false);
    await guardarArchivo(`${nombreExport()}.zip`, zipBlob);

  } catch(err) {
    console.error('[JPG]', err);
    alert('Error generando JPGs: ' + ((err && err.message) || err));
  } finally {
    el.classList.remove('exporting');
    if (teniaGuides) el.classList.add('show-guides');
    hideOverlay();
    if (btn) btn.disabled = false;
    if (btnPdf) btnPdf.disabled = false;
  }
}

/* ----------------------------------------------------------------
   PARCHE JFIF: SET 300 DPI EN UN JPEG
   ----------------------------------------------------------------
   Un JPEG generado por canvas.toBlob suele venir con un APP0/JFIF
   declarando 72 DPI (o units=0 = "aspect ratio sin DPI"). Esto
   confunde a Photoshop/InDesign/Illustrator: el archivo aparece
   con las dimensiones físicas erradas aunque los píxeles sean los
   correctos. La solución estándar es modificar 5 bytes del header:
     - byte de "units" → 0x01 (DPI)
     - 2 bytes Xdensity → dpi (big-endian)
     - 2 bytes Ydensity → dpi (big-endian)
   Si el JPEG no tiene segmento JFIF, lo insertamos justo después
   del marcador SOI (FFD8).
   Referencia: https://www.w3.org/Graphics/JPEG/jfif3.pdf §A.1
   ---------------------------------------------------------------- */
function setJPEGDensity(u8, dpi) {
  // Validar SOI
  if (u8.length < 4 || u8[0] !== 0xFF || u8[1] !== 0xD8) return u8;
  const dpiHi = (dpi >> 8) & 0xFF;
  const dpiLo = dpi & 0xFF;

  // Caso A: ya hay un APP0/JFIF justo después del SOI (lo más común).
  // Estructura: FF E0 [len:2] "JFIF\0" [v1:1] [v2:1] [units:1] [Xden:2] [Yden:2] ...
  if (u8[2] === 0xFF && u8[3] === 0xE0 && u8.length >= 20 &&
      u8[6] === 0x4A && u8[7] === 0x46 && u8[8] === 0x49 && u8[9] === 0x46 && u8[10] === 0x00) {
    const out = new Uint8Array(u8);
    out[13] = 0x01;      // units = DPI
    out[14] = dpiHi;     // Xdensity high
    out[15] = dpiLo;     // Xdensity low
    out[16] = dpiHi;     // Ydensity high
    out[17] = dpiLo;     // Ydensity low
    return out;
  }

  // Caso B: no hay JFIF. Insertarlo entre SOI y el resto del archivo.
  const jfif = new Uint8Array([
    0xFF, 0xE0,                  // APP0
    0x00, 0x10,                  // length = 16
    0x4A, 0x46, 0x49, 0x46, 0x00,// "JFIF\0"
    0x01, 0x01,                  // version 1.01
    0x01,                        // units = DPI
    dpiHi, dpiLo,                // Xdensity
    dpiHi, dpiLo,                // Ydensity
    0x00, 0x00                   // Xthumbnail, Ythumbnail
  ]);
  const out = new Uint8Array(2 + jfif.length + (u8.length - 2));
  out[0] = 0xFF; out[1] = 0xD8;
  out.set(jfif, 2);
  out.set(u8.subarray(2), 2 + jfif.length);
  return out;
}

/* ----------------------------------------------------------------
   INIT
   ---------------------------------------------------------------- */
initFecha();        // Carga la fecha guardada o pone hoy como default
updateFotosPill();
// restoreFamilias() ya no se llama al arrancar: la organización sale del HUB.
// Un Excel de familias viejo guardado en el navegador traía estados vencidos
// (p. ej. productos de Repo 6 todavía como «Nuevo»).
LS.del(LS_KEY_FAMILIAS);
render();
// Restaurar logo + fuentes guardadas (async, no bloquea el render inicial)
restoreCustom();

// Datos en vivo. Sin sesión no se pide nada: se abre desde la plataforma.
if (!SES()) {
  showOverlay('STOCK DIARIO', 'Abrilo desde la plataforma de marketing, con tu usuario.', false);
} else setTimeout(() => { actualizarDesdeLaNube().catch(e => { console.error('[NUBE]', e); hideOverlay(); }); }, 50);

// WARMUP de tipografías: disparar el download en background apenas
// se abre la página, para que estén en caché cuando el usuario
// aprete "GENERAR PDF/JPG". No bloquea nada — los export ya tienen
// su propio waitForAllFonts() de salvataje. Esto es pura optimización
// de UX: elimina el delay perceptible del primer export.
if (document.fonts && document.fonts.load) {
  FONTS_CRITICAS.forEach(spec => {
    document.fonts.load(spec).catch(() => {});
  });
}
