/* ═══════════════════════════════════════════════════════════════════
   Leuk · Lista de precios — el armado y la pantalla
   Las cinco partes se editan a mano y quedan en la plantilla; las hojas de
   productos y el índice se arman solos con los datos.

   El PDF sale de acá: tapa · condiciones · índice · (portada de sección +
   sus hojas) × N · contratapa, numerado de corrido.
   ═══════════════════════════════════════════════════════════════════ */
(() => {
'use strict';

const D = window.CATALOGO;
const P = window.PLANTILLA;
const PG = window.PAGINAS;
const INDICE = window.INDICE;
const LP = window.LISTA;
const F = window.BANCO;

const $ = (s, c = document) => c.querySelector(s);
const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const VISTAS = {
  menu:        { titulo: '' },
  tapa:        { titulo: 'Tapa y Contratapa' },
  referencias: { titulo: 'Condiciones de venta y referencias' },
  indice:      { titulo: 'Índice' },
  portadas:    { titulo: 'Portadas' },
  productos:   { titulo: 'Hojas de Productos' },
};

/* Las partes de la lista, en el orden del menú. */
const PARTES = [
  ['tapa', 'Tapa y Contratapa'],
  ['referencias', 'Condiciones de venta y referencias'],
  ['indice', 'Índice'],
  ['portadas', 'Portadas'],
  ['productos', 'Hojas de Productos'],
];

let vista = 'menu';
let seccionActiva = null;
let repintar = () => {};

/* ── de qué vertical es cada sección ──────────────────────────────── */
/* No está dicho en ningún lado: se lee de las fichas que tiene adentro. Es
   lo que agrupa el índice en INTERIOR y EXTERIOR.

   La de stock final es la excepción: tiene fichas de las dos, y dejarla que
   se decida por mayoría abría un segundo bloque INTERIOR al final del índice,
   con la numeración recomenzando en 1. Lleva el suyo. */
const VERT = { 'Disponible hasta agotar stock': 'DISPONIBLE HASTA AGOTAR STOCK',
  // Nov 2026: Terra abre el exterior, aunque la preceda una sección de interior.
  'Colección Terra': 'EXTERIOR' };
function verticalDe(seccion) {
  if (VERT[seccion]) return VERT[seccion];
  /* Nov 2026: una colección no abre vertical propia. Va bajo el mismo título
     que la sección que la precede (Terra después de Polar, Loop después de
     Confort Visual), así el índice no mete «EXTERIOR» ni salta de hoja en el
     medio del interior. La primera sección del documento usa la suya. No se
     guarda en VERT: depende del orden, que el equipo puede cambiar. */
  if (/^Colecci[oó]n\s/i.test(seccion)) {
    const orden = P.secciones();
    const k = orden.indexOf(seccion);
    if (k > 0) return verticalDe(orden[k - 1]);
  }
  const cuenta = {};
  P.fichasDe(seccion).forEach(f => {
    const v = (f.vertical || '').toUpperCase();
    if (v) cuenta[v] = (cuenta[v] || 0) + 1;
  });
  const orden = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]);
  return (VERT[seccion] = orden[0] || 'INTERIOR');
}

/* El vertical ya está en el encabezado del índice, así que el título de la
   familia no lo repite: «Exterior · De pared» se imprime «DE PARED». */
const tituloSeccion = s => String(s).replace(/^(Interior|Exterior)\s*·\s*/i, '');

/* Ordenar «Momo I, Momo II, Momo III» y «Dyna 60, 120, 180, 240» pide leer
   los números como números. El romano se busca solo en la última palabra:
   en el medio de un nombre, una palabra como «MIX» también se leería como
   número romano. */
const ROMANO = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
function valorRomano(s) {
  const v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    n += v[s[i]] < v[s[i + 1]] ? -v[s[i]] : v[s[i]];
  }
  return n;
}
function claveOrden(nombre) {
  const t = String(nombre).trim().split(/\s+/);
  return t.map((x, i) => {
    if (/^\d+$/.test(x)) return x.padStart(6, '0');
    const u = x.toUpperCase();
    if (i === t.length - 1 && u && ROMANO.test(u)) {
      return String(valorRomano(u)).padStart(6, '0');
    }
    return x.toLowerCase();
  }).join(' ');
}

/* ── de qué color sale cada recuadro del índice ───────────────────────
   Cada terminación tiene su propia foto, así que tomar siempre la primera
   deja páginas enteras del mismo blanco. En vez de eso se juntan todas las
   fotos disponibles del producto y después, con el índice ya armado, se
   recorren las celdas en el orden en que se imprimen alternando claro y
   oscuro: es el efecto de damero que rompe la monotonía.

   El tono lo decide la primera palabra del color de la planilla. «Blanco y
   Negro» cuenta como claro porque es lo que domina la foto; negro, gris,
   bordo, madera y terracota cuentan como oscuros. */
const esClaro = c => /^(blanco|beige|crema|plata|cromo)/i.test(String(c || '').trim());

/* Un candidato por foto distinta —diez SKU de Pocket III dan tres fotos— y en
   el orden de la planilla, que es el que ve el usuario en la ventanita. */
function candidatosDeFilas(filas, nombre, agrupacion) {
  const vistas = new Map();
  filas.forEach(x => {
    const u = x.sku && F.delBanco(null, x.sku, 'foto', [nombre, agrupacion], 'producto');
    if (u && !vistas.has(u)) {
      vistas.set(u, { sku: x.sku, color: x.color || '',
                      claro: esClaro(x.color), foto: u });
    }
  });
  const todos = [...vistas.values()];
  /* Nov 2026: si algún SKU del bloque tiene su foto de producto en PNG, el
     recuadro usa solo las PNG. Antes un SKU con JPG («7513Fotoproducto0»)
     le ganaba al PNG de su hermano de color («7512FotoProducto4.png»). */
  const png = new Set((F.fotosDeSkus ? F.fotosDeSkus(filas.map(x => x.sku)) : [])
    .filter(f => { const n = String(f.archivo).toLowerCase(); const i = n.indexOf('foto');
                   return /png/.test(i >= 0 ? n.slice(i + 4) : n)
                     || ((window.CATALOGO || {}).fotosPng || []).includes(f.archivo); })
    .map(f => f.url));
  const conPng = todos.filter(c => png.has(c.foto));
  return conPng.length ? conPng : todos;
}

/* Las opciones de cada recuadro, para la ventanita de la vista Índice. Se
   llena en cada armado, así que siempre refleja lo que hay en pantalla. */
const CANDIDATOS = new Map();
const claveCelda = c => c.ficha + '|' + c.producto;

/* Reparte las fotos sobre la tira de celdas ya paginada, pidiéndole a cada
   una que contraste con la anterior. Lo elegido a mano manda, y no corta la
   alternancia: la siguiente celda arranca del tono que quedó. */
function alternarFotos(celdas) {
  let claroPrevio = null;
  celdas.forEach(c => {
    CANDIDATOS.set(claveCelda(c), c.candidatos || []);
    const opciones = c.candidatos || [];
    /* Una foto elegida del Drive para este recuadro —cualquiera del producto,
       no solo la de su color— manda sobre la alternancia. */
    const delDrive = c.clave ? F.fotoAMano(c.clave) : '';
    if (delDrive) { c.foto = delDrive; return; }
    if (!opciones.length) { c.foto = ''; return; }

    const aMano = P.fotoElegida(c.ficha, c.producto);
    const elegido = (aMano && opciones.find(x => x.sku === aMano))
      || (claroPrevio === null ? null : opciones.find(x => x.claro !== claroPrevio))
      || opciones[0];
    c.foto = elegido.foto;
    c.sku = elegido.sku;
    claroPrevio = elegido.claro;
  });
}

/* Todas las celdas de un índice, en orden de impresión. */
const celdasDelIndice = secs =>
  secs.flatMap(o => o.subfamilias.flatMap(sf => sf.celdas));

/* La planilla escribe algunas subfamilias de dos maneras. Se unifican para
   mostrarlas, sin tocar la base: el día que se corrijan allá, esta tabla deja
   de hacer efecto sola. */
const SUBFAMILIA = { 'accesorios': 'Accesorio', 'de pie': 'Pie' };
const subfamiliaDe = f => {
  const s = (f.subcategoria || '').trim();
  return SUBFAMILIA[s.toLowerCase()] || s || 'Sin subfamilia';
};

/* ── la lista de precios ──────────────────────────────────────────── */
/* El precio viene del .xlsx que lee el pipeline. Un SKU que no está ahí sale
   con guion: hay productos que van a la lista antes de tener precio. */
const PRECIOS = D.precios || {};

/* El estado sale de la columna «Estado» del HUB de Marketing. «A confirmar»
   ni llega: el pipeline lo deja afuera. «Nuevo» lleva cartel en el título y
   etiqueta en su renglón; «Discontinuo», dentro de «Disponible hasta agotar
   stock», lleva el cartel STOCK FINAL. Activo y En salida van como siempre. */
const ESTADOS = D.estados || {};
const AGOTAR_SECCION = 'Disponible hasta agotar stock';
const estadoDe = sku => ESTADOS[String(sku)] || '';
function cartelDe(f, filas) {
  if (filas.some(x => x.estado === 'nuevo')) return 'nuevo';
  if (f.seccion === AGOTAR_SECCION && filas.some(x => x.estado === 'discontinuo')) return 'stock';
  return '';
}
function precioDe(sku) {
  const v = PRECIOS[sku];
  if (typeof v !== 'number') return '-';
  // Nov 2026: punto de miles, como en la Lista 17 («1.320,10»).
  const [ent, dec] = v.toFixed(2).split('.');
  return ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec;
}

/* La misma clasificación que en la ficha: vertical, colección si la hay,
   familia y subfamilia. Viaja en cuatro casillas porque la hoja después
   descarta las que no comparten todos sus productos. */
const migasDe = f => [
  f.vertical,
  f.coleccion && f.coleccion !== '-' ? 'Colección ' + f.coleccion
    : (/^Colección\s/.test(f.seccion || '') ? f.seccion : ''),
  f.categoria,
  f.subcategoria,
];
/* Nov 2026: productos cuya clasificación en el HUB no es la de su ficha. La
   hoja después muestra solo lo que comparten todos sus productos. */
const MIGAS_PRODUCTO = {
  'loop|Loop EM': { 0: 'Interior', 3: 'Embutido' },
  'katharo|Katharo SW': { 2: 'De Pared' },
};
function migasDeBloque(f, producto, filas, accesorio) {
  const m = migasDe(f);
  const o = MIGAS_PRODUCTO[f.id + '|' + producto];
  if (o) Object.keys(o).forEach(i => { m[i] = o[i]; });
  // Las hojas de solo accesorios dicen «Accesorio» como subfamilia.
  if (accesorio) m[3] = 'Accesorio';
  return m;
}
/* Nov 2026: correcciones de escritura de los nombres que vienen del HUB.
   Solo cambian el texto visible; las claves de fotos y orden quedan igual. */
const CORRIGE_NOMBRE = [
  [/\bALIMENTACION\b/g, 'ALIMENTACIÓN'], [/\bAlimentacion\b/g, 'Alimentación'],
  [/\bUNION\b/g, 'UNIÓN'], [/\bUnion\b/g, 'Unión'],
  [/\bSUSPENSION\b/g, 'SUSPENSIÓN'], [/\bSuspension\b/g, 'Suspensión'],
  [/\bMODULO\b/g, 'MÓDULO'], [/\bModulo\b/g, 'Módulo'],
  [/(\d) EF\b/g, '$1EF'],
];
const corregirNombre = s => CORRIGE_NOMBRE.reduce((t, r) => t.replace(r[0], r[1]), String(s == null ? '' : s));
/* Nov 2026: productos que se arman con las columnas de LED aunque el HUB no
   tenga cargada la fuente lumínica. */
const LED_FORZADO = new Set(['liv|Liv XL']);
/* Accesorios que se arman como producto (bloque de ancho completo). */
const COMO_PRODUCTO = new Set(['york|KIT SUSPENSIÓN SINTRA/YORK']);

const sinTilde = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

   // ángulo y UGR salen siempre (criterio N°17)

/* Con LED integrado la ficha tiene fotometría —flujo, eficacia, ángulo,
   UGR—; sin LED nada de eso existe, porque la lámpara la pone el cliente y
   en su lugar interesan la tensión, la frecuencia y el material. Lo dice la
   fuente lumínica, que es el dato que los distingue. */
const tieneLed = pr => /led/i.test(
  ((pr.specs || []).find(x => x.label === 'Fuente lumínica') || {}).valor || '');

/* La ficha que se está armando: la consultan las reglas de columnas que
   dependen de la familia (exterior, Cielo). */
let FICHA_EN_CURSO = null;

/* Notas fijas por familia (feedback lista N°17). Salen solas en cada
   edición, al pie de la tabla; se pueden corregir o borrar a mano desde la
   hoja y la corrección queda guardada en la plantilla. Van solo en las
   tablas de producto, no en las de accesorios. */
// Pocket y Dyna (lineal y de embutir), nov 2026: va en DIN Condensed y un
// punto más chica que el resto de las leyendas (clase «sutil»).
const NOTA_KIT = window.NOTA_KIT = 'Compatible con kit de emergencia (accesorio no incluido ni comercializado por nuestra empresa)';
const NOTAS_FAMILIA = [
  [/^POCKET\b/, NOTA_KIT],
  [/^DYNA( EM)?$/, NOTA_KIT],
  [/^(BARON|DUNA)$/, 'Instalación aplicada o suspendida.'],
  [/^LEIF$/, 'Luz directa e indirecta.'],
  [/^LUVA$/, 'Luz indirecta.'],
  [/^MEX\b/, 'Incluye 3 lentes intercambiables para modificar el ángulo de apertura.'],
  [/^CHILL$/, 'Incluye 3 lentes intercambiables y jabalina de instalación.'],
];
const notaDeFamilia = f => {
  const a = String(f.agrupacion || '').toUpperCase();
  const r = NOTAS_FAMILIA.find(([re]) => re.test(a));
  return r ? r[1] : '';
};

/* Aclaraciones con asterisco de la Lista N°17, por SKU. Se suman a la nota
   fija de la familia. En Mex y Chill la aclaración de la lista dice lo mismo
   que la nota de la familia, con más precisión, y la reemplaza. */
const NOTAS_LISTA = D.notasLista || {};
// Dic 2026: notas pedidas por Marketing que no estaban en la Lista N°17.
const NOTAS_EXTRA = {
  '7487': ['Incorpora sensor de movimiento. Permite encender, apagar y regular la intensidad de la luz.'],
  '7526': ['Viene con lente de 36° incluido.'], '7527': ['Viene con lente de 36° incluido.'],
  '7530': ['Viene con lente de 36° incluido.'], '7531': ['Viene con lente de 36° incluido.'],
  '7105': ['Incluye conector 3 Polos IP68.'], '7106': ['Incluye conector 3 Polos IP68.'],
};
const NOTAS_AZ = {"6692": ["Protocolo DALI-2. Salida: 9-42 Vdc, 300 a 750 mA."], "6636": ["Protocolo DALI-2. Salida: 25-42 Vdc, 1100 a 1500 mA."], "6691": ["Salida: 26-42 Vdc, 550 a 700 mA."], "6637": ["Salida: 26-42 Vdc, 900 a 1050 mA."], "6586": ["Soporta 10 A."], "6587": ["Soporta 10 A."], "6584": ["Soporta 10 A."], "6585": ["Soporta 10 A."], "6582": ["Soporta 10 A."], "6583": ["Soporta 10 A."], "6564": ["Soporta 10 A."], "6565": ["Soporta 10 A."], "6568": ["Soporta 10 A."], "6569": ["Soporta 10 A."], "7171": ["Soporta 10 A."], "7172": ["Soporta 10 A."], "6570": ["Soporta 10 A."], "6571": ["Soporta 10 A."], "6572": ["Soporta 10 A."], "6573": ["Soporta 10 A."], "6574": ["Soporta 10 A."], "6575": ["Soporta 10 A."], "6576": ["Soporta 10 A."], "6577": ["Soporta 10 A."], "6578": ["Soporta 10 A."], "6579": ["Soporta 10 A."], "6580": ["Soporta 10 A."], "6581": ["Soporta 10 A."], "7241": ["Soporta 10 A. Conductores internos de cobre puro."], "7229": ["Soporta 10 A. Conductores internos de cobre puro."], "7230": ["Soporta 10 A. Conductores internos de cobre puro."], "7231": ["Soporta 10 A. No incluye tapas extremas. Conductores internos de cobre puro."], "7232": ["Soporta 10 A. No incluye tapas extremas. Conductores internos de cobre puro."], "6588": ["Soporta 10 A."], "6589": ["Soporta 10 A."], "6592": ["Soporta 10 A."], "6593": ["Soporta 10 A."], "7227": ["Soporta 10 A."], "7226": ["Soporta 10 A."], "6594": ["Soporta 10 A."], "6595": ["Soporta 10 A."], "6596": ["Soporta 10 A."], "6597": ["Soporta 10 A."], "6598": ["Soporta 10 A."], "6599": ["Soporta 10 A."], "6600": ["Soporta 10 A."], "6601": ["Soporta 10 A."], "6602": ["Soporta 10 A."], "6603": ["Soporta 10 A."], "6604": ["Soporta 10 A."], "6605": ["Soporta 10 A."], "6726": ["Soporta 10 A."], "6727": ["Soporta 10 A."], "6621": ["Cabezal orientable. Con adaptador 1EF."], "6622": ["Cabezal orientable. Con adaptador 1EF."], "6623": ["Cabezal orientable. Con adaptador 3EF."], "6624": ["Cabezal orientable. Con adaptador 3EF."], "7606": ["Soporta 10 A."], "7607": ["Soporta 10 A."], "7079": ["Cuenta con pantalla reversible."], "7080": ["Cuenta con pantalla reversible."], "7081": ["Cuenta con pantalla reversible."], "7082": ["Cuenta con pantalla reversible."], "7085": ["Cuenta con pantalla reversible."], "7086": ["Cuenta con pantalla reversible."], "7087": ["Cuenta con pantalla reversible."], "7088": ["Cuenta con pantalla reversible."], "7083": ["Cuenta con pantalla reversible."], "7084": ["Cuenta con pantalla reversible."], "7508": ["Batería de 600 mAh. Incluye cable USB tipo C. No incluye cargador."], "7509": ["Batería de 2000 mAh. Incluye cable USB tipo C. No incluye cargador."], "7473": ["Colgante de 2000 mm. Tensores deslizables."], "7474": ["Colgante de 2000 mm. Tensores deslizables."], "7514": ["Movimiento 90°."], "7515": ["Movimiento 90°."], "6677": ["Movimiento ±15°."], "6678": ["Movimiento ±15°."], "7128": ["Movimiento ±15°."], "7522": ["Apto para MR16. No incluye zócalo."], "7752": ["Apto para MR16. No incluye zócalo."], "7519": ["Apto para MR16. No incluye zócalo."], "7751": ["Apto para MR16. No incluye zócalo."], "7048": ["Largo total de cable 2250 mm."], "7428": ["Con lente HoneyComb."], "7429": ["Con lente HoneyComb."], "7430": ["Con lente HoneyComb."], "7431": ["Con lente HoneyComb."], "7432": ["Con lente HoneyComb."], "7433": ["Con lente HoneyComb."], "7434": ["Con lente HoneyComb."], "7435": ["Con lente HoneyComb."], "7436": ["Con switch de secuencia para elegir entre ambas luces."], "7437": ["Con switch de secuencia para elegir entre ambas luces."], "7438": ["Con switch de secuencia para elegir entre ambas luces."], "7439": ["Con switch de secuencia para elegir entre ambas luces."], "7440": ["Con switch de secuencia para elegir entre ambas luces."], "7441": ["Con switch de secuencia para elegir entre ambas luces."], "7610": ["Incluye conector IP44. Suspensión máx. 1200 mm."], "7611": ["Incluye conector IP44. Suspensión máx. 1200 mm."], "6870": ["Policarbonato resistente a rayos UV para uso exterior."], "6871": ["Policarbonato resistente a rayos UV para uso exterior."], "6846": ["Policarbonato resistente a rayos UV para uso exterior."], "6845": ["Policarbonato resistente a rayos UV para uso exterior."], "6868": ["Policarbonato resistente a rayos UV para uso exterior."], "6869": ["Policarbonato resistente a rayos UV para uso exterior."], "6843": ["Policarbonato resistente a rayos UV para uso exterior."], "6844": ["Policarbonato resistente a rayos UV para uso exterior."], "7099": ["ABS y policarbonato resistentes a rayos UV para uso exterior. Selector de temperatura 3CCT."], "7100": ["ABS y policarbonato resistentes a rayos UV para uso exterior. Selector de temperatura 3CCT."], "7101": ["ABS y policarbonato resistentes a rayos UV para uso exterior. Selector de temperatura 3CCT."], "7102": ["ABS y policarbonato resistentes a rayos UV para uso exterior. Selector de temperatura 3CCT."], "7103": ["ABS y policarbonato resistentes a rayos UV para uso exterior. Selector de temperatura 3CCT."], "7104": ["ABS y policarbonato resistentes a rayos UV para uso exterior. Selector de temperatura 3CCT."], "6821": ["Hebilla de aluminio."], "6701": ["Cabezal orientable. Universal."], "6702": ["Cabezal orientable. Universal."], "6096": ["Policarbonato con protección UV y retardador de incendios."], "6685": ["Policarbonato con protección UV y retardador de incendios."], "6432": ["Policarbonato con protección UV y retardador de incendios."], "6433": ["Policarbonato con protección UV y retardador de incendios."], "6132": ["Policarbonato con protección UV y retardador de incendios."], "6138": ["Policarbonato con protección UV y retardador de incendios."], "6135": ["Policarbonato con protección UV y retardador de incendios."], "6136": ["Policarbonato con protección UV y retardador de incendios."], "6102": ["Policarbonato con protección UV y retardador de incendios."], "6103": ["Policarbonato con protección UV y retardador de incendios."], "6099": ["Policarbonato con protección UV y retardador de incendios."], "6100": ["Policarbonato con protección UV y retardador de incendios."], "6101": ["Policarbonato con protección UV y retardador de incendios."], "6113": ["Policarbonato con protección UV y retardador de incendios."], "6131": ["Policarbonato con protección UV y retardador de incendios."], "6118": ["Policarbonato con protección UV y retardador de incendios."], "6119": ["Policarbonato con protección UV y retardador de incendios."], "6106": ["Policarbonato con protección UV y retardador de incendios."], "6805": ["Policarbonato con protección UV y retardador de incendios."], "6807": ["Policarbonato con protección UV y retardador de incendios."], "6434": ["Policarbonato con protección UV y retardador de incendios."], "6435": ["Policarbonato con protección UV y retardador de incendios."], "6439": ["Frente Trimless para instalación húmeda. Policarbonato con protección UV y retardador de incendios."], "6682": ["Policarbonato con protección UV y retardador de incendios."], "6683": ["Policarbonato con protección UV y retardador de incendios."], "6684": ["Policarbonato con protección UV y retardador de incendios."], "6438": ["Frente Trimless para instalación húmeda. Policarbonato con protección UV y retardador de incendios."], "6679": ["Policarbonato con protección UV y retardador de incendios."], "6680": ["Policarbonato con protección UV y retardador de incendios."], "6681": ["Policarbonato con protección UV y retardador de incendios."], "6123": ["Policarbonato con protección UV y retardador de incendios."], "6427": ["Policarbonato con protección UV y retardador de incendios."], "6428": ["Policarbonato con protección UV y retardador de incendios."], "6126": ["Policarbonato con protección UV y retardador de incendios."], "6127": ["Policarbonato con protección UV y retardador de incendios."], "6128": ["Policarbonato con protección UV y retardador de incendios."], "6129": ["Policarbonato con protección UV y retardador de incendios."], "6130": ["Policarbonato con protección UV y retardador de incendios."], "6097": ["Policarbonato con protección UV y retardador de incendios."], "6323": ["Policarbonato con protección UV y retardador de incendios."], "6324": ["Policarbonato con protección UV y retardador de incendios."], "6109": ["Policarbonato con protección UV y retardador de incendios."], "6325": ["Policarbonato con protección UV y retardador de incendios."], "6436": ["Con movimiento. Policarbonato con protección UV y retardador de incendios."], "6329": ["Policarbonato con protección UV y retardador de incendios."], "6330": ["Policarbonato con protección UV y retardador de incendios."], "6331": ["Policarbonato con protección UV y retardador de incendios."], "6332": ["Policarbonato con protección UV y retardador de incendios."]};
Object.keys(NOTAS_AZ).forEach(k => { NOTAS_EXTRA[k] = (NOTAS_EXTRA[k] || []).concat(NOTAS_AZ[k]); });
window.NOTAS_AZ = NOTAS_AZ;
const PRESET_REEMPLAZABLE = /^(MEX\b|CHILL$)/;
function notaDeBloque(f, filas, accesorio) {
  const pdf = [];
  (filas || []).forEach(x => (NOTAS_LISTA[String(x.sku)] || []).concat(NOTAS_EXTRA[String(x.sku)] || []).forEach(t => {
    if (pdf.indexOf(t) < 0) pdf.push(t);
  }));
  const fam = notaDeFamilia(f);
  // Las notas de familia van solo en las tablas de producto, no en accesorios.
  const usarFam = fam && !accesorio && !(pdf.length && PRESET_REEMPLAZABLE.test(String(f.agrupacion || '').toUpperCase()));
  return (usarFam ? [fam] : []).concat(pdf).join('\n');
}

/* ── orden de la lista ────────────────────────────────────────────────
   Los productos de cada sección salen en el orden de la Lista N°17: cada
   bloque se ubica donde aparece su primer SKU en el PDF, y los renglones de
   la tabla, en el orden de sus SKU. Un producto que la N°17 no tiene (los
   nuevos) va detrás del último bloque de su misma familia, o al final de la
   sección. Encima de eso manda el orden a mano, que se guarda en la
   plantilla por sección (ordenBloques). */
const ORDEN_LISTA = D.ordenLista || {};
const posSku = (sku, cerca) => {
  const l = ORDEN_LISTA[String(sku)];
  if (!l || !l.length) return null;
  if (l.length === 1 || cerca == null) return l[0];
  return l.reduce((a, b) => Math.abs(b - cerca) < Math.abs(a - cerca) ? b : a);
};
const claveBloque = (f, b) => f.id + '|' + (b.producto || b.nombre);

/* Forte (nov 2026): de menor a mayor potencia; en cada potencia, blanco antes
   que negro y 2700K antes que 3000K. */
function ordenForte(filas) {
  const k = x => {
    const n = String(x.nombre || '').toUpperCase();
    const w = +((n.match(/(\d+)\s*W\b/) || [0, 99])[1]);
    const c = /\bNG\b/.test(n) ? 1 : 0;
    const t = +((n.match(/(\d{4})\s*K\b/) || [0, 2700])[1]);
    return w * 1e5 + c * 1e4 + t;
  };
  return filas.map((x, i) => [k(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(z => z[2]);
}
function ordenarFilas(filas) {
  const pos = filas.map((x, i) => [posSku(x.sku), i]);
  return pos.slice().sort((a, b) => (a[0] == null ? 1e9 : a[0]) - (b[0] == null ? 1e9 : b[0]) || a[1] - b[1])
    .map(([, i]) => filas[i]);
}

/* Arrastrar un producto (por las tres líneas de su izquierda) para cambiarlo
   de lugar dentro de la sección. Al soltarlo sobre otro bloque, queda antes
   o después según la mitad donde se suelte; el orden completo de la sección
   se guarda en la plantilla y la hoja se vuelve a armar. */
function moverBloques(sec, d, items) {
  const lienzo = $('#lienzo');
  let arrastrado = null;
  const limpiar = () => lienzo.querySelectorAll('.lp-antes,.lp-despues,.lp-levantado')
    .forEach(x => x.classList.remove('lp-antes', 'lp-despues', 'lp-levantado'));
  lienzo.querySelectorAll('.lp-asa').forEach(a => {
    a.addEventListener('dragstart', ev => {
      const bl = a.closest('.lp-bloque');
      arrastrado = bl.dataset.clave;
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', arrastrado);
      try { ev.dataTransfer.setDragImage(bl, 30, 20); } catch (e) { /* sin imagen */ }
      setTimeout(() => bl.classList.add('lp-levantado'), 0);
    });
    a.addEventListener('dragend', () => { arrastrado = null; limpiar(); });
  });
  lienzo.querySelectorAll('.lp-bloque[data-clave]').forEach(bl => {
    bl.addEventListener('dragover', ev => {
      if (!arrastrado) return;
      ev.preventDefault();
      const r = bl.getBoundingClientRect();
      const antes = ev.clientY < r.top + r.height / 2;
      lienzo.querySelectorAll('.lp-antes,.lp-despues')
        .forEach(x => x.classList.remove('lp-antes', 'lp-despues'));
      bl.classList.add(antes ? 'lp-antes' : 'lp-despues');
    });
    bl.addEventListener('drop', ev => {
      ev.preventDefault();
      if (!arrastrado) return;
      const destino = bl.dataset.clave;
      const antes = bl.classList.contains('lp-antes');
      const movido = arrastrado;
      arrastrado = null;
      limpiar();
      if (destino === movido) return;
      const claves = items.map(b => b.claveOrden).filter(k => k !== movido);
      let j = claves.indexOf(destino);
      if (j < 0) return;
      if (!antes) j++;
      claves.splice(j, 0, movido);
      d.ordenBloques = d.ordenBloques || {};
      d.ordenBloques[sec] = claves;
      P.guardar();
      vistaProductos();
    });
  });
}

/* Los SKU que en el HUB están «En Salida» (estado 'salida') son
   discontinuos: salen de su sección y pasan a «Disponible hasta agotar
   stock» con el cartel STOCK FINAL. Se mueven los renglones, no la familia:
   si un producto tiene SKU activos y en salida, queda en su sección con los
   activos y aparece también en Stock final con los que salen. El bloque
   conserva su clave (ficha|producto), así no se pierden las fotos elegidas. */
const esSalida = x => estadoDe(x.sku) === 'salida';
function bloquesEnSalida(d) {
  const out = [];
  (D.fichas || []).forEach(f => {
    if (P.seccionDeFicha(f) === AGOTAR_SECCION || FUERA_DE_LISTA.test(f.agrupacion || '')) return;
    bloquesDeFicha(f, d).forEach(b => {
      const sal = (b.filas || []).filter(x => esSalida(x) && estadoDe(x.sku) !== 'fuera');
      if (!sal.length) return;
      out.push({ b: Object.assign({}, b, { filas: sal, cartel: 'stock' }), f });
    });
  });
  return out;
}

/* Las fotos se eligen con los renglones que quedan a la vista (nov 2026):
   un SKU que salió de la tabla (Stock final, fuera de lista) no ocupa caja. */
function rehacerFotos(b, f) {
  if (!b.fotosDe || b.fotosDe.length === (b.filas || []).length) return;
  b.fotos = fotosDeFilas(b.filas, b.producto || b.nombre, f.agrupacion, b.accesorio);
}

/* Caten IP44: el HUB lo clasifica Exterior (solo cambia el encabezado). Se
   decide con los renglones que quedan en cada sección, porque Caten 30 de
   Stock final no es IP44. */
function migasPorFilas(b, f) {
  if (f.id !== 'caten' || !b.migas) return;
  b.migas = b.migas.slice();
  b.migas[0] = (b.filas || []).some(x => /\bIP44\b/i.test(x.nombre || '')) ? 'Exterior' : f.vertical;
}

/* Notas al pie de tabla que dependen de los renglones que quedan en cada
   sección (nov 2026). */
const NOTA_PIEDRA = 'Las imágenes son ilustrativas. Las vetas pueden variar según el corte natural de la piedra.';
window.NOTA_PIEDRA_VIEJA = NOTA_PIEDRA;
/* Lista N°18 corregida (nov 2026): la leyenda de piedra nombra el material y
   va con asterisco; el circulito de textura de la foto lleva el mismo nombre. */
const PIEDRA = {
  alabastro: { rotulo: 'Alabastro', nota: '* Alabastro 100% natural. Cada pieza es única: sus vetas y tonalidades varían según el corte natural de la piedra. Imágenes ilustrativas.' },
  travertino: { rotulo: 'Travertino', nota: '* Travertino 100% natural. Cada pieza es única: su textura y tonalidades varían según el corte natural de la piedra. Imágenes ilustrativas.' },
  marmol: { rotulo: 'Mármol', nota: '* Cada pieza es única: su textura y tonalidades varían según el corte natural de la piedra. Imágenes ilustrativas.' },
};
function piedraDe(filas) {
  const t = sinTilde((filas || []).map(x => {
    const h = HUB_SKU[String(x.sku)] || {};
    return [h['Materialidad'], h['Difusor']].join(' ');
  }).join(' ')).toLowerCase();
  if (/alabastro/.test(t)) return PIEDRA.alabastro;
  if (/travertino/.test(t)) return PIEDRA.travertino;
  if (/marmol/.test(t)) return PIEDRA.marmol;
  return null;
}
function notaPotenciaDe(filas) {
  const pots = filas.map(x => String((HUB_SKU[String(x.sku)] || {})['Potencia'] || ''));
  for (const v of pots) {
    const m = v.match(/(\d+(?:[.,]\d+)?)\s*\+\s*(\d+(?:[.,]\d+)?)/);
    if (m) return '*Potencia: LED directo + LED indirecto (Ej.: ' + m[1] + '+' + m[2] + ' W = '
      + m[1] + ' W directo + ' + m[2] + ' W indirecto).';
  }
  return '';
}
/* Productos que cambian de SKU por mejora (Lista N°18): la nota va al lado
   del cartel. Los SKU que reemplazan y los reemplazados salen de la columna
   «Reemplaza a» de la base MKT. */
const MEJORA = [
  [/^pocket-(iii|iv|vi|xii)(-triac)?$/, 'Pocket', 'Ahora con 2 temperaturas de color (2CCT).'],
  [/^laiva$/, 'Laiva', 'Ahora con control TRIAC.'],
  [/^caten$/, 'Caten', 'Ahora IP44 y con 3 temperaturas de color (3CCT).'],
];
const REEMPLAZADOS = new Set(D.reemplazados || []);
const REEMPLAZAN = new Set(D.reemplazan || []);
// Rieles Polar de 2 y 3 m: el material lo aclara Marketing (nov 2026).
const MATERIAL_SKU = {};
['7535', '7536', '7537', '7538', '7539', '7540', '7541', '7542']
  .forEach(k => { MATERIAL_SKU[k] = 'Aluminio con pistas 100% cobre'; });
function marcarBloque(b, f, sec) {
  const filas = b.filas || [];
  // Rieles 3EF que se van (agotar stock): nota propia, distinta de la de los
  // rieles nuevos (dic 2026). Su leyenda editable también va aparte.
  if (sec === AGOTAR_SECCION && f.id === 'rieles-3ef' && /^Riel (1MT|3MTS) 3EF$/i.test(b.producto || b.nombre)) {
    b.notaFija = 'Soporta 10 A. Incluye tapas extremas.';
    b.leySufijo = '|stock';
  }
  const fam = MEJORA.find(m => m[0].test(f.id));
  b.cartelNota = null;
  if (fam && b.cartel === 'nuevo' && sec !== AGOTAR_SECCION
      && (fam[1] === 'Pocket' || filas.some(x => REEMPLAZAN.has(String(x.sku))))) {
    b.cartelNota = ['Nuevo ingreso con mejora en el producto.', fam[2]];
  }
  b.cambioSku = false;
  if (fam && b.cartel === 'stock' && filas.some(x => REEMPLAZADOS.has(String(x.sku)))) {
    b.cartelNota = ['Últimas unidades de este código.', fam[1] + ' continúa en catálogo con un nuevo SKU.'];
    b.cambioSku = true;
  }
  // Numa Módulo: IP65, apto exterior aunque viva en una colección de interior.
  b.tagPie = (f.id === 'numa-modulo' && filas.some(x =>
    /IP6[5-8]/i.test(String((HUB_SKU[String(x.sku)] || {})['Índice de protección'] || '')))) ? 'APTO EXTERIOR · IP65' : '';
  // Numa Módulo: el ángulo de apertura es su dato distintivo (dic 2026).
  const angs = f.id === 'numa-modulo' ? [...new Set(filas.map(x =>
    String((HUB_SKU[String(x.sku)] || {})['Ángulo de apertura'] || '').replace(/\s+/g, '').trim()).filter(Boolean))] : [];
  b.tagAngulo = angs.length === 1 ? 'ÁNG. APERTURA ' + angs[0] : '';
  const pz = piedraDe(filas);
  b.piedra = pz ? pz.rotulo : '';
  b.notaPiedra = pz ? pz.nota : '';
  b.notaPotencia = notaPotenciaDe(filas);
}
/* Colección con productos de interior y de exterior (Loop): cada bloque dice
   cuál es, al lado del cartel. */
const PARTIR_VERTICAL = new Set(['Colección Loop']);
function marcarVerticales(items, sec) {
  if (!PARTIR_VERTICAL.has(sec)) return;
  const vs = new Set(items.map(it => String((it.b.migas || [])[0] || '').toUpperCase()).filter(Boolean));
  items.forEach(it => { it.b.tagVertical = vs.size > 1 ? String((it.b.migas || [])[0] || '').toUpperCase() : ''; });
}
const NOTA_TRIAC_LAIVA = 'Luz dimerizable mediante driver TRIAC.';
/* Diferenciales de producto de la Lista N°17 (negritas de los párrafos de
   introducción), elegidos y corregidos por Marketing. Van por bloque
   (ficha|producto). No se repite lo que ya dice la tabla, la franja o una
   nota que el bloque ya tenga. */
const DIF_TRIAC = 'Luz dimerizable mediante driver TRIAC.';
const DIF_SWITCH = 'Switch para cambio de temperatura de color.';
const DIF_MOV = 'Con movimiento.';
const DIF_MOV_INT = 'Con movimiento interno.';
const DIF_PROT = 'Incluye una pieza de protección.';
const DIF_PROT_PL = 'Incluye una pieza plástica de protección.';
const DIF_24V = 'Versión 24V: consumo de 125 mA.';
const NOTAS_DIFERENCIALES = (() => {
  const m = {};
  const pon = (claves, t) => claves.forEach(c => { m[c] = (m[c] ? m[c] + ' ' : '') + t; });
  pon(['pocket-iii-triac|Pocket III', 'pocket-iv-triac|Pocket IV', 'pocket-vi-triac|Pocket VI',
    'pocket-xii-triac|Pocket XII', 'ulan|Ulán NG', 'bator|Bator NG', 'altai|Altai NG',
    'darjan|Darjan NG', 'bulgan|Bulgan NG', 'krone|Krone', 'niao-ms|Niao MS', 'axis|Axis BL',
    'axis|Axis II BL', 'valk|Valk', 'freya|Freya', 'neula|Neula', 'trakke|Trakke', 'drabe|Drabe',
    'kartio|Kartio', 'sagsai|Sagsai NG', 'mardai|Mardai', 'mardai|Mardai II NG', 'walle|Walle NG'], DIF_TRIAC);
  pon(['duna|Duna GR 15W', 'duna|Duna GR 18W', 'baron|Baron GR 15W', 'baron|Baron GR 28W',
    'miracle|Miracle S', 'miracle|Miracle 180 S', 'miracle-ii|Miracle II S', 'miracle-ii|Miracle II 180 S',
    'cosmo|Cosmo', 'pietro|Pietro S', 'arkansas|Arkansas-3 S', 'camboya|Camboya S',
    'prisma|Prisma', 'prisma-ip44|Prisma', 'camboya-ap|Camboya AP', 'xapo|Xapo',
    'sintra|Sintra BL 10W', 'sintra|Sintra BL 18W', 'smoky|Smoky', 'sweet|Sweet', 'dakota|Dakota',
    'bela|Bela', 'bony|Bony BL', 'caramel|Caramel Blmd', 'chester|Chester', 'city|City',
    'marley|Marley', 'nichi|Nichi'], DIF_SWITCH);
  pon(['miracle-ii|Miracle II S', 'miracle-ii|Miracle II 180 S'], 'Cuenta con iluminación bidireccional directa e indirecta.');
  pon(['laiva|Laiva II'], 'Cuenta con iluminación bidireccional.');
  pon(['leif|Leif'], 'Ofrece luz directa e indirecta dimerizable a través de driver TRIAC.');
  pon(['luva|Luva'], 'Luz dimerizable a través de driver TRIAC.');
  pon(['ren|Ren 30x60', 'ren|Ren 30x120'], 'Blanco dinámico con ciclo circadiano. Flicker Free.');
  pon(['ren|Ren Slim'], 'Tecnología Flicker Free y luz dimerizable Downlight. Compatible con el marco Ren Slim (opcional).');
  pon(['sun|Sun 60x60', 'sun|Sun 120x120'], 'Flicker Free. Efecto cielo con sol.');
  pon(['zar|Zar'], 'Flicker Free.');
  pon(['dyna|Dyna 60', 'dyna|Dyna 120', 'dyna|Dyna 180', 'dyna|Dyna 240', 'dyna-em|Dyna EM 60',
    'dyna-em|Dyna EM 120', 'dyna-em|Dyna EM 180', 'dyna-em|Dyna EM 240'], 'Luz blanca dinámica.');
  pon(['biz|Biz Universal'], 'Cabezal orientable con adaptador universal.');
  pon(['mex|Mex'], 'Compatible con rieles 1EF y 3EF, instalación en techo, pared o en el sistema lineal Dyna mediante la Unión cabezal.');
  pon(['niao-ap|Niao AP'], 'Cuenta con pantalla reversible.');
  pon(['must|Must', 'stupa|Stupa'], 'Cuenta con movimiento ±20°.');
  pon(['shir|Shir I', 'shir|Shir II'], 'Regulador de ángulo permite ajustar la luz según necesidad. *Opcional: Este producto también puede aplicarse en rieles.');
  pon(['sintra-2700|Sintra BL 2700K', 'york-2700|York'], 'No incluye control remoto.');
  pon(['york|York'], 'Equipado con control remoto para cambio de temperatura de color. Luz dimerizable.');
  pon(['acru|Acru'], 'Apto para embutir o aplicar. Sistema de encendido con Switch.');
  pon(['leia|Leia'], 'El módulo LED puede rotar 360°.');
  pon(['louta|Louta 60', 'louta|Louta 35'], 'Cuenta con pieza giratoria de 270° que permite orientar la luz.');
  pon(['riu|Riu I'], 'Incorpora luminaria direccionable.');
  pon(['riu|Riu II'], 'Incorpora luminarias direccionables.');
  pon(['rony|Rony'], 'Incorpora luminarias direccionables. Incluye Conector 3 Polos de IP68.');
  pon(['polux|Polux', 'leto|Leto', 'patoma|Patoma'], DIF_PROT_PL);
  pon(['kim|Kim I', 'kim|Kim II', 'elon|Elon'], DIF_PROT);
  pon(['lex|Lex', 'kim|Kim I', 'kim|Kim II', 'elon|Elon'], DIF_24V);
  pon(['gum|Gum'], 'Puede instalarse con estaca en suelo.');
  pon(['conector|CONECTOR 3 POLOS', 'conector|CONECTOR T 3 POLOS'], 'Diseño estanco.');
  pon(['nema|Nema'], 'Para interiores de roperos y placares.');
  pon(['ake|Ake I', 'zalo|Zalo I BL'], DIF_MOV_INT);
  pon(['roy|Roy I', 'matt|Matt I', 'matt|Matt II NG', 'matt|Matt III', 'emi|Emi I BL', 'ori|Ori I',
    'olu|Olu I', 'laru|Laru I', 'nik|Nik I BL', 'pra|Pra I BL', 'ona|Ona I', 'ona|Ona II',
    'axe|Axe I', 'axe|Axe II', 'fach|Fach I NG', 'fach|Fach II BL'], DIF_MOV);
  pon(['mag|Mag I', 'nat|Nat I'], 'Con movimiento 360° horizontal y 90° vertical.');
  return m;
})();
function notasPorFilas(b, f) {
  const filas = b.filas || [];
  const hub = x => HUB_SKU[String(x.sku)] || {};
  const extra = [];
  // Productos de piedra: alabastro, travertino, travertino y piedra.
  // La leyenda de piedra va aparte (marcarBloque), con el texto de la N°18.
  // Colgantes Laiva nuevos con control TRIAC.
  if (f.id === 'laiva' && filas.some(x => x.estado === 'nuevo' && /triac/i.test(String(hub(x)['Control'] || '')))) {
    extra.push(NOTA_TRIAC_LAIVA);
  }
  const dif = NOTAS_DIFERENCIALES[f.id + '|' + (b.producto || b.nombre)];
  if (dif) extra.push(dif);
  if (!extra.length) return;
  const actual = b.notaFija ? String(b.notaFija).split('\n') : [];
  b.notaFija = actual.concat(extra.filter(t => actual.indexOf(t) < 0)).join('\n');
}

/* Botones al pie de tabla que llevan a la otra versión del producto, en otra
   sección (nov 2026). Cada bloque lleva un ancla única por sección; si el
   destino no quedó en la lista, `numerar` saca el botón. */
const anclaDe = (sec, clave) => 'b-' + String(sec + '-' + clave).normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
const SEC_STOCK = 'Disponible hasta agotar stock';
const ENLACES = (() => {
  const m = {};
  const pon = (sec, clave, destSec, destClave, antes, despues) => {
    const k = sec + '||' + clave;
    (m[k] = m[k] || []).push({ ancla: anclaDe(destSec, destClave), antes, despues: despues || '' });
  };
  ['pocket-iii|Pocket III', 'pocket-iv|Pocket IV', 'pocket-vi|Pocket VI', 'pocket-xii|Pocket XII',
    'pocket-iii-triac|Pocket III', 'pocket-iv-triac|Pocket IV', 'pocket-vi-triac|Pocket VI',
    'pocket-xii-triac|Pocket XII'].forEach(c =>
    pon(SEC_STOCK, c, 'Colección Pocket', c, 'Conocé su versión 2CCT haciendo '));
  pon('Colección Confort Visual', 'laiva|Laiva', SEC_STOCK, 'laiva|Laiva', 'Conocé su versión ON/OFF haciendo ');
  pon('Colección Confort Visual', 'laiva|Laiva', 'Interior · De pared', 'laiva-ap|Laiva AP MD', 'Conocé su versión aplique haciendo ');
  pon(SEC_STOCK, 'laiva|Laiva', 'Colección Confort Visual', 'laiva|Laiva', 'Conocé su versión TRIAC haciendo ');
  pon('Interior · De pared', 'laiva-ap|Laiva AP MD', 'Colección Confort Visual', 'laiva|Laiva', 'Conocé su versión colgante haciendo ');
  pon('Apliques de techo', 'prisma|Prisma', 'Exterior · De techo', 'prisma-ip44|Prisma', 'Conocé su versión IP44 - Uso exterior haciendo ');
  pon('Exterior · De techo', 'prisma-ip44|Prisma', 'Apliques de techo', 'prisma|Prisma', 'Conocé su versión IP20 - Uso interior haciendo ');
  ['sintra|Sintra BL', 'sintra-2700|Sintra BL 2700K'].forEach(c =>
    pon(SEC_STOCK, c, 'Apliques de techo', 'sintra|Sintra BL 10W', 'Conocé más opciones de este producto haciendo '));
  pon(SEC_STOCK, 'caten|Caten 30', 'Colección Caten', 'caten|Caten 60 CR 3CCT Ip44', 'Conocé su versión 3CCT IP44 - Uso exterior haciendo ');
  ['rieles-3ef|Riel 1MT 3EF', 'rieles-3ef|Riel 3MTS 3EF'].forEach(c =>
    pon(SEC_STOCK, c, 'Rieles', c, 'Conocé más opciones de este producto haciendo '));
  return m;
})();
// Laiva colgante TRIAC (nov 2026): el nombre dice el control.
const NOMBRE_SKU = { '7470': 'LAIVA NGNG 3000K TRIAC', '7471': 'LAIVA NG 3000K TRIAC', '7472': 'LAIVA NG 2700K TRIAC' };
// Prisma: las notas «Disponible en versión IP…» las reemplaza el botón.
const NOTA_PRISMA = /^Disponible en versión IP(44|20)\b/;
/* Color de los SKU que la planilla deja sin color (nov 2026). Cromo usa el
   ícono de Gris. */
const COLOR_SKU = { '7442': 'Gris', '7444': 'Gris', '7446': 'Gris',
  // Beige (BG) usa Madera; verde oliva, Verde. Drop (natural y marrón
  // metalizado, dic 2026): ícono propio Natural y Madera.
  '7424': 'Madera', '7501': 'Madera', '7503': 'Madera', '7489': 'Natural y Madera', '7425': 'Verde',
  // Acero inoxidable usa Gris.
  '6032': 'Gris', '6038': 'Gris' };
function enlacesDe(sec, b, f) {
  (b.filas || []).forEach(x => { if (!x.color && COLOR_SKU[String(x.sku)]) x.color = COLOR_SKU[String(x.sku)]; });
  b.ancla = anclaDe(sec, b.claveOrden);
  b.enlaces = ENLACES[sec + '||' + b.claveOrden] || [];
  (b.filas || []).forEach(x => { if (NOMBRE_SKU[String(x.sku)]) x.nombre = NOMBRE_SKU[String(x.sku)]; });
  if (/^prisma(-ip44)?$/.test(f.id) && b.notaFija) {
    b.notaFija = String(b.notaFija).split('\n').filter(l => !NOTA_PRISMA.test(l.trim())).join('\n');
  }
}

function itemsDeSeccion(sec, d) {
  const items = [];
  fichasDeLista(sec).forEach(f => bloquesDeFicha(f, d).forEach(b => {
    // Fuera de lista (planilla de discontinuos): no van en ninguna sección.
    b.filas = (b.filas || []).filter(x => estadoDe(x.sku) !== 'fuera');
    if (!b.filas.length) return;
    if (sec !== AGOTAR_SECCION) {
      const quedan = (b.filas || []).filter(x => !esSalida(x));
      if (!quedan.length) return;
      b.filasOrden = b.filas;          // el lugar lo siguen marcando todos sus SKU
      b.filas = quedan;
    }
    b.filas = f.id === 'forte' ? ordenForte(b.filas || []) : ordenarFilas(b.filas || []);
    b.claveOrden = claveBloque(f, b);
    rehacerFotos(b, f);
    migasPorFilas(b, f);
    notasPorFilas(b, f);
    enlacesDe(sec, b, f);
    marcarBloque(b, f, sec);
    // Repetido fuera de su colección (Petra, Alabastro, Niao): la hoja no
    // dice «Colección …» en el encabezado.
    if (P.seccionDeFicha(f) !== sec && b.migas && /^Colecci/i.test(b.migas[1] || '')) {
      b.migas = b.migas.slice(); b.migas[1] = '';
    }
    items.push({ b, f });
  }));
  if (sec === AGOTAR_SECCION) {
    bloquesEnSalida(d).forEach(({ b, f }) => {
      b.filas = ordenarFilas(b.filas);
      b.claveOrden = claveBloque(f, b);
      rehacerFotos(b, f);
      migasPorFilas(b, f);
      notasPorFilas(b, f);
      enlacesDe(sec, b, f);
      marcarBloque(b, f, sec);
      items.push({ b, f });
    });
  }
  marcarVerticales(items, sec);
  // Posición de referencia de la sección, para los SKU que la lista
  // repite en dos secciones (Niao de mesa).
  const todas = [];
  items.forEach(it => it.b.filas.forEach(x => {
    const l = ORDEN_LISTA[String(x.sku)];
    if (l && l.length === 1) todas.push(l[0]);
  }));
  todas.sort((a, b) => a - b);
  const centro = todas.length ? todas[Math.floor(todas.length / 2)] : null;
  items.forEach((it, i) => {
    const ps = (it.b.filasOrden || it.b.filas).map(x => posSku(x.sku, centro)).filter(v => v != null);
    it.pos = ps.length ? Math.min.apply(null, ps) : null;
    it.i = i;
  });
  // Los que no están en la N°17 heredan la posición del último de su familia.
  const ultimoDe = {};
  items.filter(it => it.pos != null).forEach(it => {
    ultimoDe[it.f.id] = Math.max(ultimoDe[it.f.id] == null ? -1 : ultimoDe[it.f.id], it.pos);
  });
  items.forEach(it => {
    it.clave = it.pos != null ? it.pos
      : ultimoDe[it.f.id] != null ? ultimoDe[it.f.id] + 0.5 : 1e9;
  });
  let orden = items.slice().sort((a, b) => a.clave - b.clave || a.i - b.i);
  // En Pocket los accesorios (drivers) van todos juntos al final.
  // Pocket y Polar (nov 2026): los accesorios van al final de la colección.
  // En Polar el Control BT Tuya queda así justo después del Kit de suspensión.
  if (sec === 'Colección Pocket' || sec === 'Colección Polar') {
    orden = orden.filter(it => !it.b.accesorio).concat(orden.filter(it => it.b.accesorio));
  }

  // Orden a mano: lo guardado manda; lo que no estaba guardado (un producto
  // nuevo) entra detrás del que lo precede en el orden automático.
  const guardado = ((d.ordenBloques || {})[sec]) || [];
  if (guardado.length) {
    const porClave = new Map(orden.map(it => [it.b.claveOrden, it]));
    const res = guardado.filter(k => porClave.has(k)).map(k => porClave.get(k));
    const puestos = new Set(res);
    orden.forEach((it, k) => {
      if (puestos.has(it)) return;
      let j = -1;
      for (let q = k - 1; q >= 0 && j < 0; q--) j = res.indexOf(orden[q]);
      res.splice(j + 1, 0, it);
      puestos.add(it);
    });
    orden = res;
  }
  return ordenarPorTamano(ordenFijo(sec, orden)).map(({ b, f }) => ({ b, f }));
}

/* Tablas que son el mismo producto en distintos largos (rieles, housing,
   Polar, Terra…) van siempre del más corto al más largo, también por encima
   del orden a mano. Los colgantes Niao quedan como están. */
const TAMANO = /\s*\b(\d+(?:[.,]\d+)?)\s*(?:MTS?|M)\b/i;
/* Orden pedido por Marketing (nov 2026): manda sobre el de la N°17 y sobre
   el orden a mano. «primero»: esos productos, en ese orden, donde estaba el
   primero de ellos; «ultimo»: al final de la sección; «mover» van justo
   después de «despuesDe». */
const ORDEN_FIJO = {
  'Colección Polar': { primero: ['polar|Polar Track 2M', 'polar|Polar Track 3M',
    'polar|Polar Track 2M AP', 'polar|Polar Track 3M AP'] },
  'Colección Terra': { primero: ['terra|Terra Track 2M NG', 'terra|Terra Track 3M NG',
    'terra-grid|Terra Grid', 'terra-chill|Terra Chill', 'terra-point|Terra Point'] },
  'Colección Numa': { primero: ['numa|Numa C', 'numa|Numa R', 'numa-point|Numa Point Blng'] },
  'Colección Petra': { primero: ['pin|Pin NG', 'petra-line|Petra Line', 'dot|Dot', 'koko|Koko'] },
  'Exterior · De piso': { despuesDe: 'elon|Elon', mover: ['polux|Polux', 'leto|Leto'] },
};
function ordenFijo(sec, orden) {
  const r = ORDEN_FIJO[sec];
  if (!r) return orden;
  const tomar = l => (l || []).map(k => orden.find(it => it.b.claveOrden === k)).filter(Boolean);
  if (r.despuesDe) {
    const mov = tomar(r.mover);
    const resto = orden.filter(it => mov.indexOf(it) < 0);
    const k = resto.findIndex(it => it.b.claveOrden === r.despuesDe);
    if (k < 0) return orden;
    return resto.slice(0, k + 1).concat(mov, resto.slice(k + 1));
  }
  const pri = tomar(r.primero), ult = tomar(r.ultimo);
  const resto = orden.filter(it => pri.indexOf(it) < 0 && ult.indexOf(it) < 0);
  if (!pri.length) return resto.concat(ult);
  const k = orden.findIndex(it => pri.indexOf(it) >= 0);
  const antes = orden.slice(0, k).filter(it => resto.indexOf(it) >= 0);
  return antes.concat(pri, resto.filter(it => antes.indexOf(it) < 0), ult);
}

function ordenarPorTamano(orden) {
  const grupos = new Map();
  orden.forEach((it, i) => {
    if (/^niao/.test(it.f.id)) return;
    const n = String(it.b.nombre || '');
    const m = n.match(TAMANO);
    if (!m) return;
    const base = it.f.id + '|' + n.replace(TAMANO, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!grupos.has(base)) grupos.set(base, []);
    grupos.get(base).push({ i, it, largo: parseFloat(m[1].replace(',', '.')) });
  });
  const res = orden.slice();
  grupos.forEach(g => {
    if (g.length < 2) return;
    const lugares = g.map(x => x.i);
    g.slice().sort((a, b) => a.largo - b.largo).forEach((x, k) => { res[lugares[k]] = x.it; });
  });
  return res;
}

/* ── tabla y franja (propuesta de plantilla V2) ───────────────────
   Orden fijo: SKU, Nombre, W, [Vac], Lm, Ang°, Temp. color, CRI, UGR, IP,
   [Medidas, Material, Control], Precio. Sin lámpara: Zócalo, W, [Vac], IP.

   · Cada renglón lee los datos de SU SKU en el HUB (hubSku); la ficha del
     producto queda de respaldo para un SKU que el HUB no tenga.
   · Una columna aparece si al menos un SKU del bloque tiene el dato; al que
     le falta se le pone «—».
   · Medidas, material y control van en la franja de íconos debajo del título
     cuando son iguales en todo el bloque; si cambian, pasan a columna al
     final de la tabla.
   · La tensión (Vac) va a la derecha de la potencia en exterior, o en
     cualquier bloque donde cambie entre SKU.
   · TW (Ren): columna «TW (rango K)» en lugar de la temperatura, y el control
     siempre como columna. Varias temperaturas en un SKU: «Seleccionable en el
     equipo» en la franja. */
const HUB_SKU = D.hubSku || {};
const COL_HUB = {
  'Zócalo': 'Fuente Lumínica', 'Potencia': 'Potencia', 'Vac': 'Alimentación',
  'Flujo lumínico': 'Flujo lumínico', 'Ángulo de apertura': 'Ángulo de apertura',
  'Temperatura color': 'Temperatura color', 'TW': 'Temperatura color',
  'CRI': 'Índice de reproducción cromatica',
  'Índice de reproducción cromatica': 'Índice de reproducción cromatica',
  'UGR': 'UGR', 'IP': 'Índice de protección', 'Control': 'Control',
  'Medidas': 'Dimensión producto',
};
// La misma columna con el nombre que usa la ficha del producto.
const COL_FICHA = {
  'Zócalo': 'Fuente lumínica', 'Vac': 'Alimentación', 'TW': 'Temperatura color',
  'Índice de reproducción cromatica': 'CRI',
};
const sinDato = v => !v || /^(n\/?a|-|—|\?+|s\/d)$/i.test(String(v).trim());

function crudoDe(x, col) {
  const h = HUB_SKU[String(x.sku)];
  const k = COL_HUB[col];
  if (h && k) return sinDato(h[k]) ? '' : String(h[k]).trim();
  // Respaldo: lo que dice la ficha del producto.
  const v = x.v || {};
  if (col === 'UGR' || col === 'IP') return (((v.iconos || {})[col]) || {}).valor || '';
  if (col === 'Medidas') return ((v.medidas || {}).producto || '').trim();
  const lab = COL_FICHA[col] || col;
  const e = (v.specs || []).find(s => s.label === lab || s.col === lab || s.col === k);
  return e && !sinDato(e.valor) ? String(e.valor).trim() : '';
}

function formatear(col, v) {
  v = String(v || '').trim();
  if (!v) return '';
  const num = s => s.replace(/\s+/g, ' ').trim();
  switch (col) {
    case 'Zócalo':
      if (/led/i.test(v)) return '';
      // «1 x GU10 Dicro» -> «1xGU10»; «AR111» se deja porque distingue la lámpara.
      return v.replace(/\bdicro\b/ig, '').replace(/\s*x\s*/ig, 'x').replace(/\s+/g, ' ').trim();
    case 'Potencia': {
      if (/m[aá]x/i.test(v)) {
        const m = v.match(/(\d+)\s*x\s*(\d+(?:[.,]\d+)?)\s*W/i) || v.match(/()(\d+(?:[.,]\d+)?)\s*W/i);
        return m ? 'Máx. ' + (m[1] && m[1] !== '1' ? m[1] + 'x' : '') + m[2] + ' W' : v;
      }
      return num(v.replace(/\s*W$/i, ''));
    }
    case 'Vac': {
      const m = v.match(/(\d[\d/.,-]*)\s*V(dc)?/i);
      return m ? m[1] + (m[2] ? ' Vdc' : '') : v;
    }
    case 'Flujo lumínico': return num(v.replace(/\s*lm$/i, ''));
    case 'Temperatura color': {
      const s = v.replace(/\s*K$/i, '').trim();
      if (s.includes('/')) return s.split('/').map(x => x.trim()).join(' / ') + ' K';
      return s + ' K';
    }
    case 'TW': return v.replace(/\s*K$/i, '').replace(/\s*[~–-]\s*/, '–').trim() + ' K';
    case 'UGR': return v.replace(/\s+/g, '');
    case 'Control': return /smart\s*\/\s*app/i.test(v) ? 'Tuya' : v;
    case 'Medidas': return v.replace(/\s+x\s+/gi, ' × ');
    default: return v;
  }
}

/* Material con la palabra completa: el cuerpo y el difusor juntos, sin
   siglas y sin repetir. «Aluminio · Policarbonato (PC)» -> «Aluminio y
   policarbonato». «Acero Inox» se escribe «acero inoxidable». PMMA, ABS y
   PVC quedan exactamente como los escribe el HUB. */
const PALABRA_MATERIAL = { 'acero inox': 'acero inoxidable', 'pc': 'policarbonato' };
function materialCompleto(texto) {
  const CON = '\u0001';
  const partes = String(texto || '').replace(/\([^)]*\)/g, ' ')
    .replace(/\s*\bc\s*\/\s*/gi, ' ' + CON)
    .split(/\s*(?:·|,|\/|\+|\by\b)\s*/i).map(x => x.trim()).filter(x => x && !sinDato(x));
  const vistos = new Set(), out = [];
  partes.forEach(p => {
    const k = sinTilde(p).toLowerCase();
    let w = PALABRA_MATERIAL[k] || p;
    // «PMMA c/ Honeycomb»: va tal cual está escrito en el Maestro.
    if (w.indexOf(CON) >= 0) w = w.split(CON).join('c/ ').replace(/\s+/g, ' ');
    else w = /^[A-Z]{2,4}$/.test(w) ? w : w.toLowerCase();
    const clave = sinTilde(w).toLowerCase();
    if (!vistos.has(clave)) { vistos.add(clave); out.push(w); }
  });
  if (!out.length) return '';
  const s = out.length === 1 ? out[0] : out.slice(0, -1).join(', ') + ' y ' + out[out.length - 1];
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function materialDe(x) {
  if (MATERIAL_SKU[String(x.sku)]) return MATERIAL_SKU[String(x.sku)];
  const h = HUB_SKU[String(x.sku)];
  if (h) return materialCompleto([h['Materialidad'], h['Difusor']].filter(Boolean).join(' · '));
  return materialCompleto((x.v || {}).materiales || '');
}

const EN_FRANJA = ['Material', 'Control', 'Medidas'];

function armarTabla(f, d, base, led) {
  let juego = ((led ? d.columnasLed : d.columnasSinLed) || [])
    .filter(c => EN_FRANJA.indexOf(c) < 0);
  if (!led && juego.indexOf('Zócalo') < 0) juego = ['Zócalo'].concat(juego);
  const val = (x, c) => formatear(c, crudoDe(x, c));

  const tw = led && base.some(x => /~/.test(crudoDe(x, 'Temperatura color')));
  if (tw) juego = juego.map(c => c === 'Temperatura color' ? 'TW' : c);

  const exterior = /exterior/i.test(f.vertical || '');
  const tensiones = new Set(base.map(x => val(x, 'Vac')).filter(Boolean));
  // Dic 2026: colecciones que muestran la tensión en todas sus tablas aunque
  // sean de interior: Spy mezcla productos de 220 V y de 24 V.
  const VAC_COLECCION = /^spy$/i;
  if (exterior || tensiones.size > 1 || VAC_COLECCION.test(String(f.coleccion || '').trim())) {
    if (juego.indexOf('Vac') < 0) {
      const i = juego.indexOf('Potencia');
      juego = juego.slice(0, i + 1).concat(['Vac'], juego.slice(i + 1));
    }
  } else juego = juego.filter(c => c !== 'Vac');

  const columnas = juego.filter(c => base.some(x => val(x, c)));

  const franja = [];
  if (tw) franja.push({ icono: 'tw', rotulo: 'TW', valor: 'Temperatura regulable' });
  // «Temperatura · Seleccionable en el equipo» no va: lo dice la nota al pie
  // de esos productos (switch para cambio de temperatura de color).
  const finales = {};
  const repartir = (col, fn, icono, siempreColumna) => {
    const vals = base.map(fn);
    const distintos = [...new Set(vals.filter(Boolean))];
    if (!distintos.length) return;
    if (distintos.length === 1 && !siempreColumna) {
      franja.push({ icono, rotulo: col, valor: distintos[0] });
    } else finales[col] = vals;
  };
  repartir('Medidas', x => val(x, 'Medidas'), 'medidas');
  repartir('Material', materialDe, 'material');
  repartir('Control', x => val(x, 'Control'), 'control', tw);
  if (!led && base.some(x => val(x, 'Zócalo'))) {
    franja.push({ icono: 'lampara', rotulo: 'Lámpara', valor: 'No incluida' });
  }
  const todas = columnas.concat(EN_FRANJA.filter(c => finales[c]).sort(
    (a, b) => ['Medidas', 'Material', 'Control'].indexOf(a) - ['Medidas', 'Material', 'Control'].indexOf(b)));
  const valores = base.map((x, i) => todas.map(c => finales[c] ? (finales[c][i] || '') : val(x, c)));
  return { columnas: todas, valores, franja };
}

/* Productos que en la planilla comparten nombre pero en la lista van en
   tablas separadas (nov 2026): Krone (TRIAC) y Krone 3CCT (ON/OFF). Solo
   cambia el nombre del bloque en la lista; el catálogo no se toca. */
const KRONE_3CCT = new Set(['7211', '7212', '7213', '7214']);
function nombreEnLista(f, pr) {
  // Forte (nov 2026): una sola tabla; «Forte NG 12W» entra con el resto.
  if (f.id === 'forte') return 'Forte';
  if (f.id === 'krone' && (pr.skus || []).some(k => KRONE_3CCT.has(String(k)))) return 'Krone 3CCT';
  return pr.nombre;
}

function bloquesDe(f, d) {
  FICHA_EN_CURSO = f;
  // Dos versiones pueden compartir nombre —Prisma IP44 tiene la de 12 W y la
  // de 20 W, las dos llamadas «Prisma»—. Van a un solo bloque, con una foto
  // y todos sus SKU: descartar la segunda dejaría esos SKU fuera de la lista.
  const grupos = new Map();
  (f.productos || []).forEach(pr => {
    const n = nombreEnLista(f, pr);
    if (!grupos.has(n)) grupos.set(n, []);
    grupos.get(n).push(pr);
  });

  return [...grupos.entries()]
    .sort((a, b) => claveOrden(a[0]).localeCompare(claveOrden(b[0]), 'es'))
    .map(([nombre, versiones]) => {
      const pr = versiones[0];
      // Un renglón por SKU, con la versión a la que pertenece para lo que el
      // HUB no tenga.
      const base = [];
      versiones.forEach(v => {
        const rows = (v.variantes && v.variantes.filas && v.variantes.filas.length
          ? v.variantes.filas
          : v.skus.map(k => ({ sku: k, etiqueta: '' })));
        rows.filter(x => !SKU_RETIRADOS.has(String(x.sku))).forEach(x => base.push({
          // El nombre es el que la planilla le da a ese SKU ("ACACIA BL"); si
          // falta, se arma con el producto y su variante.
          nombre: x.nombre || (v.nombre + ' ' + (x.etiqueta || '')).trim(),
          sku: x.sku, v, color: x.color || '', estado: estadoDe(x.sku),
        }));
      });
      const t = armarTabla(f, d, base, tieneLed(pr) || LED_FORZADO.has(f.id + '|' + nombre));
      const filas = base.map((x, i) => ({
        nombre: corregirNombre(x.nombre), sku: x.sku, valores: t.valores[i], color: x.color,
        precio: precioDe(x.sku), estado: x.estado,
      }));

      return {
        nombre: corregirNombre(nombre.toUpperCase()),
        migas: migasDeBloque(f, pr.nombre, filas, false),
        columnas: t.columnas,
        franja: t.franja,
        garantia: ((pr.iconos || {}).Garantia || {}).svg || '',
        notas: [],
        notaFija: notaDeBloque(f, filas),
        fotos: fotosDeFilas(filas, pr.nombre, f.agrupacion),
        fotosDe: filas.map(x => x.sku),
        ficha: f.id,
        producto: nombre,
        candidatos: candidatosDeFilas(filas, pr.nombre, f.agrupacion),
        filas,
        cartel: cartelDe(f, filas),
      };
    });
}

/* Una foto por variante de color, sin repetir: si el producto viene en blanco
   y en negro, a la izquierda de la tabla van los dos. Se resuelve por SKU
   —cada SKU es una terminación— y se descartan las repetidas, que es lo que
   pasa cuando varias variantes comparten la misma imagen. */
/* Una caja por terminación, tenga foto o no: es lo que la tabla de al lado
   anuncia, y si de un color todavía no hay foto la caja queda a la espera y
   se completa a mano. Antes el recuento salía de las fotos encontradas, así
   que un producto de dos colores con una sola foto cargada mostraba un solo
   recuadro y no había dónde poner la otra.

   Si dos terminaciones caen en la misma foto, la segunda queda vacía: repetir
   la imagen haría creer que son distintas cuando lo que falta es el archivo. */
function fotosDeFilas(filas, nombre, agrupacion, accesorio) {
  const porColor = new Map();
  (filas || []).forEach(x => {
    const c = (x.color || '').trim();
    if (!porColor.has(c)) porColor.set(c, []);
    porColor.get(c).push(x.sku);
  });
  if (!porColor.size) return ['', ''];

  const usadas = new Set();
  const cajas = [...porColor.keys()].slice(0, 6).map(c => {
    let compartida = false;
    for (const sku of porColor.get(c)) {
      const u = F.delBanco(null, sku, 'foto', [nombre, agrupacion], 'producto');
      if (u && !usadas.has(u)) { usadas.add(u); return u; }
      // Una foto que el Drive nombra con varios SKU («7097-7442Foto…») sirve
      // a propósito para todos: no falta el archivo, así que no deja hueco.
      if (u && usadas.has(u) && fotoCompartida(sku, u)) compartida = true;
    }
    return compartida ? null : '';
  }).filter(u => u !== null)
    // Un color sin foto no deja su recuadro vacío adelante (Trazo, nov 2026):
    // las fotos que hay van primero y los huecos al final.
    .sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1));

  /* Mínimo dos fotos por producto: un producto de una sola terminación
     completa la segunda caja con otra foto suya del Drive. Primero otra de
     producto en PNG (FotoProducto1, 2…), después cualquier otra de producto,
     y por último una de detalle o de contexto. Si el Drive no tiene ninguna
     más, la caja queda vacía para completarla a mano. */
  /* Y siempre en número par —2, 4, 6—: con tres terminaciones se suma una
     cuarta caja, nunca se saca una. */
  /* Plantilla V2: una columna de fotos cuadradas. Se preparan hasta cuatro
     —una por color y, si faltan, otras del Drive— y la hoja deja las que
     entran en el alto del bloque: mínimo dos, y una sola cuando la tabla
     tiene un único SKU. */
  // Dos siempre, también con un solo SKU; los accesorios (drivers, kits,
  // uniones…) van con una.
  const minimo = accesorio ? 1 : MIN_FOTOS;
  cajas.splice(MAX_FOTOS);
  if (cajas.length < MAX_FOTOS) {
    const extra = otrasFotos(filas, usadas);
    while (cajas.length < MAX_FOTOS && extra.length) cajas.push(extra.shift());
  }
  while (cajas.length < minimo) cajas.push('');
  return cajas;
}

const MIN_FOTOS = 2, MAX_FOTOS = 4;
function fotoCompartida(sku, url) {
  const banco = (F.estado && F.estado.bancoPorSku) || new Map();
  return (banco.get(String(sku)) || []).some(f =>
    f && f.url === url && /^\s*\d{4}\s*[-_]\s*\d{4}/.test(String(f.name || '')));
}
function otrasFotos(filas, usadas) {
  const banco = (F.estado && F.estado.bancoPorSku) || new Map();
  const tipo = f => {
    const n = String(f.name || '').toLowerCase();
    const i = n.indexOf('foto');
    const resto = i >= 0 ? n.slice(i + 4) : n;
    if (resto.startsWith('producto')) return (/png/.test(resto) || (D.fotosPng || []).includes(f.name)) ? 0 : 1;
    if (resto.startsWith('detalle')) return 2;
    if (resto.startsWith('contexto')) return 3;
    return 4;
  };
  const cands = [];
  (filas || []).forEach((x, orden) => {
    (banco.get(String(x.sku)) || []).forEach((f, k) => {
      if (f && f.url) cands.push({ url: f.url, t: tipo(f), orden, k });
    });
  });
  cands.sort((a, b) => a.t - b.t || a.orden - b.orden || a.k - b.k);
  const out = [];
  cands.forEach(c => {
    if (!usadas.has(c.url)) { usadas.add(c.url); out.push(c.url); }
  });
  return out;
}

/* Los accesorios van a la lista igual que los productos: son SKU que se
   venden y que en el catálogo ya aparecen. Los pares de color —«TAPA 1EF BL»
   y «TAPA 1EF NG»— se juntan en un bloque, como pasa con los productos: dos
   fotos y dos renglones. Los códigos de color que usa la planilla al final
   del nombre son estos tres y nada más, así que se recortan solo esos: si un
   nombre termina en «RIEL» o en «3MTS», queda entero. */
const COLOR_CODIGO = ['BL', 'NG', 'MD'];

function grupoAccesorio(nombre) {
  const t = String(nombre).trim().split(/\s+/);
  if (t.length > 1 && COLOR_CODIGO.includes(t[t.length - 1].toUpperCase())) {
    return t.slice(0, -1).join(' ');
  }
  return t.join(' ');
}

/* Con qué se juntan dos accesorios. El nombre visible no sirve de clave: la
   planilla escribe el mismo producto de dos maneras —«UNION C/MOVIMIENTO
   1 EF BL» y «UNION C/MOVIMIENTO 1EF NG»—, y por un espacio salían en dos
   tablas separadas con el mismo precio. La clave unifica la abreviatura de
   efecto y descarta la puntuación; el rótulo se decide aparte. */
function claveAccesorio(nombre) {
  return grupoAccesorio(nombre).toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\bEFECTOS?\b/g, 'EF')
    .replace(/(\d)\s+EF\b/g, '$1EF')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

// Retirados de la lista (dic 2026): 7564 Control BT Tuya BL (queda el negro 7563).
const SKU_RETIRADOS = new Set(['7564']);
function bloquesAccesorios(f, d) {
  FICHA_EN_CURSO = f;
  const grupos = new Map();
  (f.accesorios || []).filter(a => !SKU_RETIRADOS.has(String(a.sku))).forEach(a => {
    // `grupoLista` junta en una tabla accesorios de nombres distintos (los
    // drivers Pocket ON/OFF y TRIAC de cada tamaño, nov 2026).
    const k = claveAccesorio(a.grupoLista || a.nombrePlanilla || a.nombre);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(a);
  });

  // De las dos escrituras se imprime la más corta, y a igual largo la
  // primera: hace falta una regla para que el rótulo no dependa del orden en
  // que la planilla haya cargado los SKU.
  const rotulo = items => items
    .map(a => a.grupoLista || grupoAccesorio(a.nombrePlanilla || a.nombre))
    .sort((x, y) => x.length - y.length || x.localeCompare(y, 'es'))[0];

  return [...grupos.entries()].map(([clave, items]) => {
    const nombre = rotulo(items);
    const base = items.map(a => ({
      nombre: a.nombrePlanilla || a.nombre, sku: a.sku, v: a,
      color: a.color || '', estado: estadoDe(a.sku),
    }));
    const t = armarTabla(f, d, base, tieneLed(items[0]));
    /* Accesorios (nov 2026): el título ya es el nombre, así que la tabla
       lleva SKU, la marca del driver y el precio. Sin marca cargada, va la
       medida en su lugar (y deja de ir debajo del título). */
    const marca = base.map(x => String((HUB_SKU[String(x.sku)] || {})['Marca Driver'] || '').trim());
    const medida = base.map(x => formatear('Medidas', crudoDe(x, 'Medidas')));
    // IP (nov 2026): se suma como columna cuando algún SKU del grupo lo
    // tiene cargado; se escribe como en las tablas comunes («IP20»).
    const ip = base.map(x => {
      const v = String(crudoDe(x, 'IP') || '').replace(/^\s*IP\s*/i, '').trim();
      return v ? 'IP' + v : '';
    });
    // Marca (columna «Marca Driver» del Maestro): solo en los drivers, y
    // como primera columna después del SKU.
    const esDriver = /\bdriver\b/i.test(nombre);
    // Nov 2026: los accesorios que dan luz llevan potencia y flujo; los
    // drivers (y el Terra Drive), la potencia.
    const daLuz = tieneLed(items[0]) || base.some(x =>
      /led/i.test(String((HUB_SKU[String(x.sku)] || {})['Fuente Lumínica'] || '')));
    const conW = daLuz || /\bdriver?\b/i.test(nombre);
    const pot = base.map(x => conW ? formatear('Potencia', crudoDe(x, 'Potencia')) : '');
    const flujo = base.map(x => daLuz ? formatear('Flujo lumínico', crudoDe(x, 'Flujo lumínico')) : '');
    const comoProducto = COMO_PRODUCTO.has(f.id + '|' + nombre);
    // Con `modeloLista` (drivers Pocket agrupados) la primera columna dice
    // para qué modelo es cada renglón.
    const modelo = base.map(x => String(x.v.modeloLista || ''));
    const colAcc = (modelo.some(Boolean) ? ['Modelo'] : [])
      .concat(esDriver && marca.some(Boolean) ? ['Marca'] : [])
      .concat(pot.some(Boolean) ? ['Potencia'] : [])
      .concat(flujo.some(Boolean) ? ['Flujo lumínico'] : [])
      .concat(medida.some(Boolean) ? ['Medidas'] : [])
      .concat(ip.some(Boolean) ? ['IP'] : []);
    const valAcc = base.map((_, i) => colAcc.map(c => c === 'Modelo' ? modelo[i] : c === 'Marca' ? marca[i]
      : c === 'Potencia' ? pot[i] : c === 'Flujo lumínico' ? flujo[i]
      : c === 'Medidas' ? medida[i] : c === 'IP' ? ip[i] : ''));
    const franjaAcc = (t.franja || []).filter(x => !(colAcc.includes('Medidas') && x.icono === 'medidas'));
    const filasAcc = base.map((x, i) => ({
      nombre: corregirNombre(x.nombre), sku: x.sku, valores: valAcc[i], color: x.color,
      precio: precioDe(x.sku), estado: x.estado,
    }));
    return {
      cartel: cartelDe(f, filasAcc),
      notaFija: notaDeBloque(f, filasAcc, true),
      nombre: corregirNombre(nombre.toUpperCase()),
      migas: migasDeBloque(f, nombre, filasAcc, !comoProducto),
      columnas: colAcc,
      franja: franjaAcc,
      garantia: '',
      accesorio: !comoProducto,
      fotos: fotosDeFilas(items.map(a => ({ sku: a.sku, color: a.color || '' })),
                          items[0].nombre, f.agrupacion, true),
      ficha: f.id,
      producto: nombre,
      candidatos: candidatosDeFilas(
        items.map(a => ({ sku: a.sku, color: a.color || '' })),
        items[0].nombre, f.agrupacion),
      filas: filasAcc,
    };
  });
}

/* Todo lo que hay en una ficha, en el orden en que se imprime. */
const bloquesDeFicha = (f, d) => bloquesDe(f, d).concat(bloquesAccesorios(f, d));

const hayFoto = c => (c.candidatos || []).length > 0;

/* Numera la lista de precios. Cada sección abre con su portada y sigue con
   sus hojas de productos, de a `porHoja`. */
/* Cómo se escribe una familia cuando le toca desempatar. La planilla dice
   «YORK 2700» y en la lista se lee «YORK 2700K», que es como lo nombra el
   equipo. La planilla no se toca: es un rótulo. */
const ROTULO_FAMILIA = {
  'YORK 2700': 'YORK 2700K',
};

/* Dos bloques pueden llamarse igual sin que haya nada mal agrupado: el rótulo
   es el nombre del producto, y MEX y MEX 3CCT —o YORK y YORK 2700, o PRISMA y
   PRISMA IP44— comparten nombre aunque sean productos distintos: cambia la
   temperatura de color, el control o el índice de protección. Cuando pasa,
   los bloques toman el nombre de su familia, que es lo que sí los separa. El
   que ya se llama como su familia se queda como está, así el principal
   conserva el nombre corto y solo se aclara el otro.

   Solo desempata entre familias distintas: el mismo nombre repetido dentro de
   una ficha es otra cosa y no se toca. */
function desambiguar(secs) {
  const porNombre = new Map();
  secs.forEach(o => o.items.forEach(it => {
    if (!porNombre.has(it.b.nombre)) porNombre.set(it.b.nombre, []);
    porNombre.get(it.b.nombre).push(it);
  }));

  porNombre.forEach(items => {
    if (new Set(items.map(x => x.f.agrupacion)).size < 2) return;
    items.forEach(it => {
      const fam = (it.f.agrupacion || '').toUpperCase();
      if (fam && fam !== it.b.nombre) it.b.nombre = corregirNombre(ROTULO_FAMILIA[fam] || fam);
    });
  });
}

/* Qué familias van en cada sección de la LISTA. Dos excepciones del feedback
   N°17: Sona no se publica, y Niao de mesa se repite al final de las
   luminarias de apoyo (además de seguir en su colección).
   Nov 2026: Nodo y Drop (Colección Alabastro) se repiten igual. */
// Nov 2026: tampoco van Pocket Módulo ni la Valija Línea Pocket.
const FUERA_DE_LISTA = /^(SONA\b|POCKET MODULO\b|VALIJA\b)/i;
// Nov 2026: los productos de la Colección Petra se repiten en su familia.
const REPETIR_EN_LISTA = {
  'Interior · De apoyo': ['niao-ms', 'nodo', 'drop', 'koko'],
  'Colgantes': ['petra-line', 'pin'],
  'Interior · De pared': ['dot'],
};
function fichasDeLista(sec) {
  const l = P.fichasDe(sec).filter(f => !FUERA_DE_LISTA.test(f.agrupacion || ''));
  (REPETIR_EN_LISTA[sec] || []).forEach(id => {
    const f = D.fichas.find(x => x.id === id);
    if (f && !l.includes(f)) l.push(f);
  });
  return l;
}

/* Las hojas agregadas a mano en la lista van ancladas al producto que tienen
   después («antesDe» = su clave de orden), o al final de la sección. Cortan
   la paginación: lo de antes llena sus hojas, sigue la agregada y el
   producto ancla arranca hoja nueva. */
function segmentosLista(sec, items) {
  const extras = P.hojasDeSeccion(sec);
  const claves = new Set(items.map(it => it.b.claveOrden));
  const segs = [];
  let actual = [];
  items.forEach(it => {
    const ex = extras.filter(h => h.antesDe === it.b.claveOrden);
    if (ex.length) {
      if (actual.length) segs.push({ items: actual });
      actual = [];
      ex.forEach(h => segs.push({ hoja: h }));
    }
    actual.push(it);
  });
  if (actual.length) segs.push({ items: actual });
  extras.filter(h => !claves.has(h.antesDe)).forEach(h => segs.push({ hoja: h }));
  return segs;
}

function estructuraLista(ixPags) {
  const d = P.doc;
  const secs = P.secciones().map(sec => {
    const items = itemsDeSeccion(sec, d);
    return { seccion: sec, vertical: verticalDe(sec), titulo: tituloSeccion(sec), items };
  }).filter(o => o.items.length);

  desambiguar(secs);

  // Cuántos productos entran en cada hoja no se calcula: lo dice el armador,
  // que los mide. Se le pide el reparto y se numera con eso.
  let n = 3 + ixPags;                 // tapa, condiciones de venta, índice
  secs.forEach(o => {
    o.pagina = n++;                   // la portada de la sección
    // Las hojas agregadas a mano cuentan en la numeración y corren los
    // números de página del índice.
    o.segs = segmentosLista(o.seccion, o.items);
    const desde = n;
    o.segs.forEach(sg => {
      if (sg.hoja) { sg.pagina = n++; return; }
      const reparto = LP.repartir(sg.items.map(x => x.b), { moneda: d.moneda });
      let k = 0;
      reparto.forEach((cuantos, hoja) => {
        for (let i = 0; i < cuantos; i++) sg.items[k++].pagina = n + hoja;
      });
      n += reparto.length;
    });
    o.hojas = n - desde;
  });
  return { secs, fin: n };
}

/* El índice de la lista apunta a la hoja donde está cada producto, no a una
   ficha: en la lista no hay fichas. */
function indiceLista(secs) {
  /* Nov 2026: una colección con productos de interior y de exterior (Loop)
     figura en el índice de los dos lados, cada uno con lo suyo. */
  const partidas = [];
  secs.forEach(o => {
    const vs = [...new Set(o.items.map(it => String((it.b.migas || [])[0] || '').toUpperCase()))];
    if (!PARTIR_VERTICAL.has(o.seccion) || vs.length < 2 || vs.some(v => !v)) { partidas.push(o); return; }
    vs.sort((a, b) => (a === 'INTERIOR' ? 0 : 1) - (b === 'INTERIOR' ? 0 : 1)).forEach(v => partidas.push(Object.assign({}, o, {
      vertical: v, partida: true,
      items: o.items.filter(it => String((it.b.migas || [])[0] || '').toUpperCase() === v),
    })));
  });
  return partidas.map(o => {
    const g = new Map();
    o.items.forEach(it => {
      // Nov 2026: las versiones TRIAC de Pocket no repiten recuadro en el
      // índice de su colección (ya está el modelo madre). En «Disponible
      // hasta agotar stock» siguen saliendo.
      if (it.f.ocultarEnIndice && o.seccion === it.f.seccion) return;
      const k = (o.partida && it.b.migas && it.b.migas[3]) || subfamiliaDe(it.f);
      if (!g.has(k)) g.set(k, { nombre: k, celdas: [] });
      g.get(k).celdas.push({
        // Dic 2026: el mismo nombre que el título de la hoja (POCKET III
        // 2CCT); en «Disponible hasta agotar stock» queda sin 2CCT.
        nombre: it.b.nombre + (!it.b.accesorio && it.b.cartel !== 'stock'
          && /^pocket-(iii|iv|vi|xii)(-triac)?$/.test(it.b.ficha || it.f.id || '') ? ' 2CCT' : ''),
        pagina: it.pagina,
        // El índice de la lista no lleva a una ficha, pero el recuadro se
        // identifica igual para poder elegirle la foto a mano.
        ficha: it.f.id, producto: it.b.producto || it.b.nombre,
        clave: 'ix|' + it.f.id + '|' + (it.b.producto || it.b.nombre),
        skus: (it.b.filas || []).map(x => String(x.sku)).filter(Boolean),
        candidatos: it.b.candidatos || [], foto: '',
      });
    });
    let subs = [...g.values()];
    // Sin foto no se indexa, salvo que la sección entera no tenga ninguna
    // todavía (colecciones nuevas como Polar y Terra): ahí van todas, con
    // la caja vacía para cargarle la foto a mano.
    if (F.estado.banco.size) {
      const conFoto = subs.filter(x => x.celdas.some(hayFoto));
      if (conFoto.length) subs = conFoto;
    }
    return { vertical: o.vertical, titulo: o.titulo, subfamilias: subs };
  }).filter(o => o.subfamilias.length);
}

function planLista() {
  const d = P.doc;
  let ixPags = d.indice.paginas || 1;
  let e = null, ix = null;
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    e = estructuraLista(ixPags);
    const secs = indiceLista(e.secs);
    // La alternancia se resuelve sobre la tira entera y no sección por
    // sección: si no, cada sección arrancaría de cero y el blanco volvería.
    alternarFotos(celdasDelIndice(secs));
    ix = INDICE.armar(d.indice, secs, { cols: d.indice.cols || 5 });
    if (ix.n === ixPags) break;
    ixPags = ix.n;
  }
  d.indice.paginas = ixPags;

  const paginas = [
    { html: PG.tapa(d.tapa, 1), rotulo: '' },
    // En la lista no hay hoja de referencias propia: la leyenda va al pie de
    // las condiciones de venta, que son las que tienen que mandar acá.
    { html: PG.condiciones(d.condiciones, 2, d.referencias), rotulo: '' },
  ];
  ix.html.forEach(h => paginas.push({ html: h, rotulo: '' }));
  e.secs.forEach(o => {
    paginas.push({ html: PG.portada(o.seccion, P.portada(o.seccion), o.pagina),
                   rotulo: o.seccion });
    o.segs.forEach(sg => {
      if (sg.hoja) {
        paginas.push({ html: PG.hojaImagenLista(sg.hoja), rotulo: o.seccion });
        return;
      }
      LP.hojasDeSeccion({ bloques: sg.items.map(x => x.b) },
                        { moneda: d.moneda, rotulo: d.rotuloPie })
        .forEach(h => paginas.push({ html: h, rotulo: o.seccion }));
    });
  });
  paginas.push({ html: PG.contratapa(d.contratapa, e.fin), rotulo: '' });

  return { paginas, secs: e.secs, indice: ix, total: e.fin };
}

const plan = planLista;

/* ── numeración ───────────────────────────────────────────────────── */
/* Las hojas de ficha no traen número: el diseño de la ficha es el que aprobó
   el equipo y no se toca. Se les cuelga acá, solo cuando forman parte del
   catálogo armado.

   Va centrado y por debajo del pie propio de la ficha —el isologo a la
   izquierda y «Catálogo 2026» a la derecha—, que ocupa el ancho entero de la
   hoja. Antes el número iba a la derecha y la sección a la izquierda, y los
   tres se pisaban. */
const NOTA_INDICE = 'Índice interactivo: hacé clic en las imágenes de los productos para acceder a toda su información.';
function numerar(cont) {
  const hojas = [...cont.querySelectorAll('.hoja')];
  /* Lista (nov 2026): el índice y las portadas llevan el mismo pie que las
     hojas de producto. El índice suma la casita y la leyenda del índice
     interactivo; las portadas no llevan casita y toman el color del título. */
  if (window.LISTA && LISTA.pieHTML) {
    hojas.forEach(h => {
      const esIx = h.classList.contains('ix');
      // Las hojas diseñadas a mano (lx) llevan el mismo pie que las portadas.
      if (!(esIx || h.classList.contains('portada')) || h.classList.contains('sin-nro')) return;
      if (h.querySelector(':scope > .lp-pie')) return;
      h.querySelectorAll(':scope > .pie-cat').forEach(x => x.remove());
      h.insertAdjacentHTML('beforeend', LISTA.pieHTML((P.doc || {}).rotuloPie,
        esIx ? { nota: NOTA_INDICE } : { sinHome: true }));
      // En la portada, si el título baja hasta el pie, sube lo justo para que
      // el número de hoja no le quede pegado.
      if (!esIx) {
        const hr = h.getBoundingClientRect();
        if (!hr.width) return;
        const k = 595.28 / hr.width, tope = 795.8 - 9;
        h.querySelectorAll(':scope > .cap, :scope > .cap-img').forEach(c => {
          const abajo = (c.getBoundingClientRect().bottom - hr.top) * k;
          if (abajo > tope) c.style.marginTop = '-' + (abajo - tope).toFixed(1) + 'pt';
        });
      }
    });
  }
  hojas.forEach((h, i) => {
    h.id = 'p' + (i + 1);                 // destino de los enlaces del índice
    // La hoja de la lista trae su propio pie —rótulo, número y el botón que
    // vuelve al índice—; las demás llevan solo el número, centrado.
    if (h.classList.contains('sin-nro')) return;   // tapa y contratapa
    const nro = h.querySelector('.lp-nro');
    if (nro) { nro.textContent = String(i + 1); return; }
    let pie = h.querySelector('.pie-cat');
    if (!pie) {
      pie = document.createElement('div');
      pie.className = 'pie-cat';
      h.appendChild(pie);
    }
    pie.textContent = String(i + 1);
  });

  // El botón que vuelve al índice se cuelga de la hoja, no del marco: adentro
  // sobresaldría por debajo del contenido y la hoja se daría por desbordada.
  const svgHome = ((window.ICONOS || {}).Botones || {}).home;
  if (svgHome) {
    cont.querySelectorAll('.hoja .pie').forEach(pie => {
      const hoja = pie.closest('.hoja');
      if (hoja.querySelector(':scope > .cat-home')) return;
      const a = document.createElement('a');
      a.className = 'cat-home lp-home';
      a.href = '#';
      a.innerHTML = svgHome;
      hoja.appendChild(a);
    });
  }

  // El botón HOME lleva a la primera hoja del índice, que recién ahora se
  // sabe cuál es.
  const ix = hojas.findIndex(h => h.classList.contains('ix'));
  if (ix >= 0) {
    cont.querySelectorAll('.lp-home').forEach(a => { a.href = '#p' + (ix + 1); });
  }
  // Un botón a otra versión cuyo destino no quedó en la lista no se muestra.
  cont.querySelectorAll('a.lp-ir').forEach(a => {
    const id = (a.getAttribute('href') || '').slice(1);
    if (!id || !document.getElementById(id)) {
      const l = a.closest('.lp-enlace');
      if (l) l.remove();
    }
  });
}

/* ── pintar hojas ─────────────────────────────────────────────────── */
function mostrar(html, rotulos) {
  const l = $('#lienzo');
  l.innerHTML = html;
  F.recortarIconos(l);
  if (window.LISTA && LISTA.moverCarteles) LISTA.moverCarteles(l);
  F.alinearFiletes(l);
  F.agrandarDibujos(l);
  if (rotulos) numerar(l);
  l.querySelectorAll('.hoja').forEach(h => {
    const m = h.querySelector('.marco');
    if (m && m.scrollHeight > m.clientHeight + 2 && !h.querySelector('.desborde')) {
      const a = document.createElement('div');
      a.className = 'faltan desborde';
      a.textContent = 'No entra en la hoja';
      h.appendChild(a);
    }
  });
  F.escalar();
}

/* ── arrastrar para reordenar ─────────────────────────────────────── */
/* El orden de las secciones y el de las fichas dentro de cada una se cambian
   arrastrando en el panel de la izquierda. Lo que se suelta encima de otro
   toma su lugar y el resto se corre.

   Va con la API de arrastre del navegador y no con eventos de puntero: es la
   que ya sabe autoscrollear la lista cuando el destino queda fuera de la
   vista, que en veinte secciones o treinta fichas hace falta. */
function arrastrable(cont, sel, alSoltar, selDestino) {
  let origen = null;
  const limpiar = () => cont.querySelectorAll('.arrastrando,.encima')
    .forEach(x => x.classList.remove('arrastrando', 'encima'));

  // Un rótulo de sección se puede soltar encima, pero no se arrastra.
  cont.querySelectorAll(selDestino ? sel + ',' + selDestino : sel).forEach(el => {
    el.draggable = el.matches(sel);
    el.addEventListener('dragstart', e => {
      origen = el;
      el.classList.add('arrastrando');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', '');   // Firefox no arranca sin esto
    });
    el.addEventListener('dragend', () => { origen = null; limpiar(); });
    el.addEventListener('dragover', e => {
      if (!origen || origen === el) return;
      e.preventDefault();
      el.classList.add('encima');
    });
    el.addEventListener('dragleave', () => el.classList.remove('encima'));
    el.addEventListener('drop', e => {
      e.preventDefault();
      const o = origen;
      limpiar();
      if (!o || o === el) return;
      alSoltar(o, el);
    });
  });
}

/* Reordenar fichas: dentro de su sección cambian de lugar, y soltadas sobre
   otra sección se mudan de familia. Es la excepción que pidió el equipo —la
   planilla sigue diciendo lo suyo—, así que queda guardada en la plantilla de
   este documento y no toca la base. */
function soltarFicha(origen, destino, despues) {
  const id = origen.dataset.id;
  const desde = origen.dataset.sec;
  const hasta = destino.dataset.sec;
  if (!id || !hasta) return;

  if (desde === hasta) {
    const ids = P.fichasDe(desde).map(f => f.id);
    const j = destino.dataset.id ? ids.indexOf(destino.dataset.id) : ids.length - 1;
    P.moverFicha(desde, ids.indexOf(id), j);
  } else {
    const ids = P.fichasDe(hasta).map(f => f.id);
    const j = destino.dataset.id ? ids.indexOf(destino.dataset.id) : 0;
    P.cambiarSeccion(id, hasta, j);
  }
  P.guardar();
  if (despues) despues();
}

/* ═══ panel: piezas de formulario ═════════════════════════════════ */
/* Cada control escribe en la plantilla y vuelve a dibujar solo la hoja, no
   el panel: si se rehiciera el panel, el deslizador perdería el foco a
   mitad de arrastre. El panel se rearma únicamente cuando cambia su propia
   estructura —una fila que se agrega o se borra—. */

const campo = (id, rot, val) =>
  `<label for="${id}">${esc(rot)}</label>`
  + `<input type="text" id="${id}" value="${esc(val || '')}">`;

const area = (id, rot, val) =>
  `<label for="${id}">${esc(rot)}</label><textarea id="${id}">${esc(val || '')}</textarea>`;

const opciones = (val, lista) => lista.map(([v, r]) =>
  `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(r)}</option>`).join('');

const menuSel = (id, rot, val, lista) =>
  `<label for="${id}">${esc(rot)}</label><select id="${id}">${opciones(val, lista)}</select>`;

/* Deslizador con el valor a la vista, como en el ejemplo del equipo. */
const rango = (id, rot, val, min, max, paso, suf) =>
  `<div class="ctrl"><label for="${id}">${esc(rot)}`
  + `<b id="${id}_v">${val}${esc(suf || '')}</b></label>`
  + `<input type="range" id="${id}" min="${min}" max="${max}" step="${paso}" value="${val}"></div>`;

/* Espejar una imagen: horizontal, vertical o los dos. Guarda fh / fv. */
const OPC_ESPEJO = [['no', 'Sin espejar'], ['h', 'Horizontal'], ['v', 'Vertical'],
                    ['hv', 'Horizontal y vertical']];
const espejoDe = o => (o && o.fh ? 'h' : '') + (o && o.fv ? 'v' : '') || 'no';
const ponerEspejo = (o, v) => { o.fh = /h/.test(v); o.fv = /v/.test(v); };
const ctrlEspejo = (id, o) => menuSel(id, 'Espejar', espejoDe(o), OPC_ESPEJO);

const botonFoto = (id, rot) =>
  `<label class="pbtn" for="${id}">${esc(rot)}</label>`
  + `<input type="file" id="${id}" accept="image/*" hidden>`;

function alDeslizar(id, poner, suf) {
  const n = $('#' + id), v = $('#' + id + '_v');
  if (!n) return;
  n.addEventListener('input', () => {
    const x = parseFloat(n.value);
    if (v) v.textContent = x + (suf || '');
    poner(x); P.guardarPronto(); repintar();
  });
}

function alEscribir(id, poner) {
  const n = $('#' + id);
  if (!n) return;
  const f = () => { poner(n.value); P.guardarPronto(); repintar(); };
  n.addEventListener('input', f);
  n.addEventListener('change', f);
}

/* Conecta un input de archivo con un campo de la plantilla. `tipo` decide si
   se trata como fotografía (JPEG liviano) o como gráfico (se respeta la
   transparencia). Al terminar sí se rearma el panel: cambió la miniatura. */
function alElegirImagen(id, poner, tipo) {
  const inp = $('#' + id);
  if (!inp) return;
  inp.addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      poner(await P.leerImagen(f, tipo || 'foto'));
      P.guardar();
      abrir(vista, seccionActiva);
    } catch (err) { alert('No se pudo leer la imagen: ' + err.message); }
  });
}

/* ── grupos de controles reutilizables ────────────────────────────── */
/* Los usan la tapa, la contratapa y las portadas: son las mismas piezas. */

function ctrlTexto(pref, t, rot, quitable) {
  return `<h2>${esc(rot)}${quitable ? `<button class="x" id="${pref}_q">✕</button>` : ''}</h2>`
    + campo(pref + '_t', 'Texto (usá "/" para dos renglones)', t.texto)
    + rango(pref + '_s', 'Tamaño', t.tam, 6, 140, 0.5, ' pt')
    + rango(pref + '_x', 'Posición horizontal', t.x, 0, 100, 0.1, ' %')
    + rango(pref + '_y', 'Posición vertical', t.y, 0, 100, 0.1, ' %')
    + menuSel(pref + '_a', 'Alineación', t.align,
        [['izq', 'Izquierda'], ['centro', 'Centro'], ['der', 'Derecha']])
    + menuSel(pref + '_p', 'Peso', t.peso,
        [[300, 'Light'], [400, 'Regular'], [500, 'Medium']])
    /* Un título se maneja bien sin esto: la caja llega al borde opuesto y los
       renglones van sólidos. Un párrafo necesita lo contrario, así que los dos
       controles existen y en cero no hacen nada. */
    + rango(pref + '_w', 'Ancho de la caja (0 = hasta el borde)',
            t.ancho || 0, 0, 100, 0.5, ' %')
    + rango(pref + '_i', 'Interlínea', t.inter || 1, 1, 2, 0.05, '×');
}

function bindTexto(pref, t, alQuitar) {
  alEscribir(pref + '_t', v => { t.texto = v; });
  alDeslizar(pref + '_w', v => { t.ancho = v; }, ' %');
  alDeslizar(pref + '_i', v => { t.inter = v; }, '×');
  alDeslizar(pref + '_s', v => { t.tam = v; }, ' pt');
  alDeslizar(pref + '_x', v => { t.x = v; }, ' %');
  alDeslizar(pref + '_y', v => { t.y = v; }, ' %');
  alEscribir(pref + '_a', v => { t.align = v; });
  alEscribir(pref + '_p', v => { t.peso = +v; });
  const q = $('#' + pref + '_q');
  if (q && alQuitar) q.addEventListener('click', () => {
    alQuitar(); P.guardar(); abrir(vista, seccionActiva);
  });
}

/* Los textos sueltos que se agreguen además del título. */
function ctrlExtras(o) {
  return (o.extras || []).map((t, i) =>
    ctrlTexto('ex' + i, t, 'Texto ' + (i + 1), true)).join('')
    + '<button class="pbtn" id="masTexto">Agregar texto</button>';
}

function bindExtras(o) {
  (o.extras || []).forEach((t, i) =>
    bindTexto('ex' + i, t, () => { o.extras.splice(i, 1); }));
  $('#masTexto').addEventListener('click', () => {
    o.extras.push(P.texto('TEXTO', 18, 8, 50, 'izq', 400));
    P.guardar(); abrir(vista, seccionActiva);
  });
}

const ctrlTono = (id, val) => menuSel(id, 'Color de los textos sobre la foto', val,
  [['claro', 'Claro (foto oscura)'], ['oscuro', 'Oscuro (foto clara)']]);

/* ── vista: tapa y contratapa ─────────────────────────────────────── */
let ladoTapa = 'tapa';

function vistaTapa() {
  const t = P.doc;
  const o = t[ladoTapa];
  const pest = ['tapa', 'contratapa'].map(k =>
    `<button class="pest${k === ladoTapa ? ' on' : ''}" data-k="${k}">`
    + (k === 'tapa' ? 'Tapa' : 'Contratapa') + '</button>').join('');

  $('#panel').innerHTML = `<div class="pests">${pest}</div>`
    + ctrlFotoDrive('ft', o.foto, 'Fotografía',
        'Del Drive de productos: fotos de contexto y de detalle.')
    + ctrlLogoDrive('lg', o.logo, 'Logo')
    + ctrlTexto('tt', o.titulo, 'Título')
    + ctrlExtras(o)
    + '<h2>Página</h2>' + ctrlTono('tn', o.tono);

  $('#panel').querySelectorAll('.pest').forEach(b =>
    b.addEventListener('click', () => { ladoTapa = b.dataset.k; vistaTapa(); }));
  bindFotoDrive('ft', o.foto, CONTEXTO_O_DETALLE, null);
  bindLogoDrive('lg', o.logo);
  bindTexto('tt', o.titulo);
  bindExtras(o);
  alEscribir('tn', v => { o.tono = v; });

  repintar = () => mostrar(PG.tapa(t.tapa, null) + PG.contratapa(t.contratapa, null));
  repintar();
}

/* ── vista: portadas ──────────────────────────────────────────────── */
/* ── galerías del Drive ──────────────────────────────────────────────
   Las fotografías de tapa, contratapa y portadas, y los logos, ya no se
   cargan desde la computadora: se eligen de una galería que lee el Drive de
   la empresa.

     · Portadas ............ fotos «…FotoContexto…» (cualquier SKU y número)
     · Tapa y contratapa ... «…FotoContexto…» y «…FotoDetalle…»
     · Logos ............... la carpeta institucional de logos Leuk

   Las de los productos de la sección van primero; el buscador filtra por
   familia, SKU o nombre de archivo. */
function familiaPorSku() {
  const m = new Map();
  D.fichas.forEach(f => {
    (f.productos || []).flatMap(p => p.skus || [])
      .concat((f.accesorios || []).map(a => a.sku))
      .forEach(k => { m.set(String(k), f.agrupacion); });
  });
  return m;
}

function fotosDelDrive(patron, seccion) {
  const familia = familiaPorSku();
  const propios = new Set();
  if (seccion) P.fichasDe(seccion).forEach(f => {
    (f.productos || []).forEach(p => (p.skus || []).forEach(k => propios.add(String(k))));
  });
  return F.todasLasFotos()
    .filter(f => patron.test(f.name) && f.url)
    .map(f => {
      const pre = (String(f.name).match(/^\s*((?:\d{4}\s*[-_]?\s*)+)/) || ['', ''])[1];
      const skus = pre.match(/\d{4}/g) || [];
      const fam = [...new Set(skus.map(k => familia.get(k)).filter(Boolean))].join(' · ');
      return { url: f.url, nombre: f.name, rotulo: fam || f.name, fam,
               propia: skus.some(k => propios.has(k)) };
    })
    .sort((x, y) => (y.propia - x.propia) || x.nombre.localeCompare(y.nombre, 'es'));
}

const logosDelDrive = () => (D.logosDrive || []).map(l => ({
  url: 'https://lh3.googleusercontent.com/d/' + l.id + '=w1600',
  nombre: l.nombre, rotulo: l.nombre.replace(/\.[^.]+$/, ''), fam: '', propia: false,
}));

const enTamano = (url, w) => String(url).replace(/=w\d+$/, '=w' + w);

/* Abre o cierra la galería debajo de su botón. `elegir` recibe la URL. */
function galeriaDrive(btnId, galId, fuente, elegir, opciones) {
  const btn = $('#' + btnId), gal = $('#' + galId);
  if (!btn || !gal) return;
  const op = opciones || {};
  btn.addEventListener('click', () => {
    gal.hidden = !gal.hidden;
    if (gal.hidden || gal.children.length) return;
    const todas = fuente();
    gal.innerHTML = (op.sinBuscador ? ''
        : '<input type="search" placeholder="Buscar por familia o SKU…">')
      + '<div class="gal-cuenta"></div><div class="gal-grilla'
      + (op.logos ? ' logos' : '') + '"></div>';
    const grilla = gal.querySelector('.gal-grilla');
    const cuenta = gal.querySelector('.gal-cuenta');
    const pintar = filtro => {
      const q = String(filtro || '').trim().toLowerCase();
      const vis = todas.filter(x => !q || x.nombre.toLowerCase().includes(q)
                                     || x.fam.toLowerCase().includes(q));
      cuenta.textContent = vis.length + ' ' + (op.rotulo || 'fotos')
        + (!q && op.seccion ? ' · primero las de esta sección' : '');
      grilla.innerHTML = vis.slice(0, 300).map(x =>
        `<a data-i="${todas.indexOf(x)}" title="${esc(x.nombre)}"${x.propia ? ' class="propia"' : ''}>`
        + `<img loading="lazy" src="${esc(enTamano(x.url, 320))}" alt="">`
        + `<span>${esc(x.rotulo)}</span></a>`).join('')
        || '<div class="gal-cuenta">No hay archivos que coincidan.</div>';
    };
    pintar('');
    const buscar = gal.querySelector('input[type=search]');
    if (buscar) buscar.addEventListener('input', ev => pintar(ev.target.value));
    grilla.addEventListener('click', ev => {
      const el = ev.target.closest('a[data-i]');
      if (!el) return;
      elegir(todas[+el.dataset.i].url);
      P.guardar();
      abrir(vista, seccionActiva);
    });
  });
}

/* La fotografía de fondo, elegida del Drive. Zoom y encuadre, como siempre. */
function ctrlFotoDrive(pref, f, rot, rotuloFuente) {
  return `<h2>${esc(rot)}</h2>`
    + `<button class="pbtn" id="${pref}_d">${f.src ? 'Cambiar' : 'Elegir'} fotografía del Drive</button>`
    + `<div class="gal-drive" id="${pref}_g" hidden></div>`
    + `<div class="aviso nota">${esc(rotuloFuente)}</div>`
    + botonFoto(pref + '_a', 'Cargar fotografía desde la computadora')
    + (f.src ? `<button class="pbtn" id="${pref}_q">Quitar fotografía</button>` : '')
    + rango(pref + '_z', 'Zoom', f.zoom, 100, 300, 1, ' %')
    + rango(pref + '_x', 'Encuadre horizontal', f.x, 0, 100, 0.5, ' %')
    + rango(pref + '_y', 'Encuadre vertical', f.y, 0, 100, 0.5, ' %')
    + ctrlEspejo(pref + '_e', f);
}

function bindFotoDrive(pref, f, patron, seccion) {
  alEscribir(pref + '_e', v => { ponerEspejo(f, v); });
  galeriaDrive(pref + '_d', pref + '_g', () => fotosDelDrive(patron, seccion),
    // Para una hoja a sangre en A4 se pide grande.
    url => { f.src = enTamano(url, 2400); },
    { seccion, rotulo: 'fotos' });
  alElegirImagen(pref + '_a', v => { f.src = v; }, 'foto');
  const q = $('#' + pref + '_q');
  if (q) q.addEventListener('click', () => {
    f.src = ''; P.guardar(); abrir(vista, seccionActiva);
  });
  alDeslizar(pref + '_z', v => { f.zoom = v; }, ' %');
  alDeslizar(pref + '_x', v => { f.x = v; }, ' %');
  alDeslizar(pref + '_y', v => { f.y = v; }, ' %');
}

/* El logo, de la carpeta institucional del Drive. */
function ctrlLogoDrive(pref, g, rot) {
  return `<h2>${esc(rot)}</h2>`
    + (g.src ? `<div class="vista-logo"><img src="${esc(g.src)}"></div>` : '')
    + `<button class="pbtn" id="${pref}_d">${g.src ? 'Cambiar' : 'Elegir'} logo del Drive</button>`
    + `<div class="gal-drive" id="${pref}_g" hidden></div>`
    // Alternativa si el Drive no responde: el archivo desde la computadora.
    + botonFoto(pref + '_a', 'Cargar logo desde la computadora')
    + (g.src ? `<button class="pbtn" id="${pref}_q">Quitar logo</button>` : '')
    + rango(pref + '_w', 'Ancho', g.ancho, 10, 400, 1, ' pt')
    + rango(pref + '_x', 'Posición horizontal', g.x, 0, 100, 0.1, ' %')
    + rango(pref + '_y', 'Posición vertical', g.y, 0, 100, 0.1, ' %')
    + menuSel(pref + '_t', 'Teñir', g.tinte || 'natural',
        [['natural', 'Como el archivo'], ['blanco', 'Blanco'], ['negro', 'Negro']]);
}

function bindLogoDrive(pref, g) {
  galeriaDrive(pref + '_d', pref + '_g', logosDelDrive,
    url => { g.src = url; }, { sinBuscador: true, logos: true, rotulo: 'logos Leuk' });
  alElegirImagen(pref + '_a', v => { g.src = v; }, 'grafico');
  const q = $('#' + pref + '_q');
  if (q) q.addEventListener('click', () => {
    g.src = ''; P.guardar(); abrir(vista, seccionActiva);
  });
  alDeslizar(pref + '_w', v => { g.ancho = v; }, ' pt');
  alDeslizar(pref + '_x', v => { g.x = v; }, ' %');
  alDeslizar(pref + '_y', v => { g.y = v; }, ' %');
  alEscribir(pref + '_t', v => { g.tinte = v; });
}

const SOLO_CONTEXTO = /fotocontexto/i;
const CONTEXTO_O_DETALLE = /fotocontexto|fotodetalle/i;

function vistaPortadas() {
  const secs = P.secciones();
  if (!seccionActiva || !secs.includes(seccionActiva)) seccionActiva = secs[0];
  const o = P.portada(seccionActiva);

  const lista = secs.map(x =>
    `<a data-sec="${esc(x)}" class="${x === seccionActiva ? 'on' : ''}" title="Arrastrar para reordenar">`
    + `<span class="p">${P.portada(x).foto.src ? '●' : '○'}</span>${esc(x)}</a>`).join('');

  /* La portada se simplificó: imagen de fondo, título de la sección y, si
     hace falta, un logo Leuk. Las miniaturas de subfamilias y los textos
     extra ya no se editan ni se imprimen. El tono —texto claro u oscuro—
     queda con el título, porque es lo que lo hace legible sobre la foto. */
  $('#panel').innerHTML =
    `<h2>Secciones (${secs.length})</h2>`
    + '<div class="aviso nota">Arrastrá una sección para cambiar el orden en '
    + 'que sale en el documento y en el índice.</div>'
    + `<div class="secs">${lista}</div>`
    + `<div class="ficha-sec">${esc(seccionActiva)}</div>`
    + ctrlFotoDrive('ft', o.foto, 'Imagen de fondo',
        'Del Drive de productos: fotos de contexto. Primero las de esta sección.')
    + ctrlTexto('tt', o.titulo, 'Título de la sección')
    + ctrlTono('tn', o.tono)
    + ctrlLogoDrive('lg', o.logo, 'Logo Leuk (opcional)');

  $('#panel').querySelectorAll('.secs a').forEach(a =>
    a.addEventListener('click', () => { seccionActiva = a.dataset.sec; vistaPortadas(); }));

  arrastrable($('#panel'), '.secs a', (origen, destino) => {
    const ids = secs;
    P.moverSeccion(ids.indexOf(origen.dataset.sec), ids.indexOf(destino.dataset.sec));
    P.guardar();
    vistaPortadas();
  });

  bindFotoDrive('ft', o.foto, SOLO_CONTEXTO, seccionActiva);
  bindTexto('tt', o.titulo);
  alEscribir('tn', v => { o.tono = v; });
  bindLogoDrive('lg', o.logo);

  repintar = () => mostrar(PG.portada(seccionActiva, o, null));
  repintar();
}

/* ── vista: referencias ───────────────────────────────────────────── */
/* La leyenda es una lista editable: se agregan y se sacan filas, y cada una
   toma su dibujo del banco de íconos o de un archivo cargado a mano. */
function opcionesBanco(e) {
  const banco = window.ICONOS || {};
  let h = `<option value="">— sin dibujo del banco —</option>`;
  Object.keys(banco).sort().forEach(fam => {
    h += `<optgroup label="${esc(fam)}">`;
    Object.keys(banco[fam]).forEach(svg => {
      const v = fam + '\u0000' + svg;
      const sel = e.fam === fam && e.svg === svg ? ' selected' : '';
      h += `<option value="${esc(v)}"${sel}>${esc(svg)}</option>`;
    });
    h += '</optgroup>';
  });
  return h;
}

let ladoRef = 'referencias';

function vistaReferencias() {
  const d = P.doc;
  if (!d.condiciones) ladoRef = 'referencias';
  if (ladoRef === 'condiciones') return vistaCondiciones();

  const t = d.referencias;
  const falta = PG.faltanIconos(t);

  const grupos = t.grupos.map((g, gi) => {
    const filas = g.items.map((e, i) => {
      const id = `g${gi}i${i}`;
      const dib = e.img ? `<img src="${esc(e.img)}">`
                        : (PG.svgDe(e) || '');
      return `<div class="ref-fila">
          <label class="dib" for="${id}_f" title="Cargar un dibujo">${dib}
            <input type="file" id="${id}_f" accept="image/*"></label>
          <div class="ref-campos">
            <input type="text" id="${id}_t" value="${esc(e.texto)}" placeholder="Definición">
            <select id="${id}_s">${opcionesBanco(e)}</select>
          </div>
          <button class="x" id="${id}_q" title="Eliminar">✕</button>
        </div>`;
    }).join('');
    return `<h2>Grupo ${gi + 1}<button class="x" id="g${gi}_q" title="Eliminar grupo">✕</button></h2>`
      + campo(`g${gi}_t`, 'Título del grupo', g.titulo)
      + menuSel(`g${gi}_c`, 'Columnas', g.cols, [[1, '1'], [2, '2'], [3, '3'], [4, '4']])
      + `<div class="refs">${filas}</div>`
      + `<button class="pbtn" id="g${gi}_mas">Agregar ícono</button>`;
  }).join('');

  $('#panel').innerHTML = pestanasRef()
    + '<h2>Hoja de referencias</h2>' + campo('cRefTit', 'Título', t.titulo)
    + (falta ? `<div class="aviso">${falta} fila${falta === 1 ? '' : 's'} sin dibujo. `
        + 'Se imprimen con el hueco: cargá el archivo o elegí uno del banco.</div>' : '')
    + grupos
    + '<button class="pbtn" id="masGrupo">Agregar grupo</button>';

  bindPestanasRef();
  alEscribir('cRefTit', v => { t.titulo = v; });
  t.grupos.forEach((g, gi) => {
    alEscribir(`g${gi}_t`, v => { g.titulo = v; });
    alEscribir(`g${gi}_c`, v => { g.cols = +v; });
    $(`#g${gi}_mas`).addEventListener('click', () => {
      g.items.push({ texto: 'Definición nueva' }); P.guardar(); vistaReferencias();
    });
    $(`#g${gi}_q`).addEventListener('click', async () => {
      if (!(await (window.confirmar || (m => Promise.resolve(confirm(m))))(`¿Eliminar el grupo «${g.titulo}» y sus ${g.items.length} filas?`))) return;
      t.grupos.splice(gi, 1); P.guardar(); vistaReferencias();
    });
    g.items.forEach((e, i) => {
      const id = `g${gi}i${i}`;
      alEscribir(`${id}_t`, v => { e.texto = v; });
      alElegirImagen(`${id}_f`, v => { e.img = v; }, 'grafico');
      const s = $(`#${id}_s`);
      s.addEventListener('change', () => {
        const [fam, svg] = s.value.split('\u0000');
        e.fam = fam || undefined; e.svg = svg || undefined;
        if (fam) e.img = undefined;               // el banco pisa el archivo suelto
        P.guardar(); vistaReferencias();
      });
      $(`#${id}_q`).addEventListener('click', () => {
        g.items.splice(i, 1); P.guardar(); vistaReferencias();
      });
    });
  });
  $('#masGrupo').addEventListener('click', () => {
    t.grupos.push({ titulo: 'GRUPO NUEVO', cols: 2, items: [{ texto: 'Definición nueva' }] });
    P.guardar(); vistaReferencias();
  });

  // En la lista la leyenda se ve en su lugar definitivo: al pie de las
  // condiciones de venta.
  repintar = () => mostrar(PG.condiciones(P.doc.condiciones, null, t));
  repintar();
}

/* Las dos hojas que arma la misma parte del menú en la lista de precios. */
function pestanasRef() {
  if (!P.doc.condiciones) return '';
  return '<div class="pests">'
    + ['referencias', 'condiciones'].map(k =>
        `<button class="pest${k === ladoRef ? ' on' : ''}" data-k="${k}">`
        + (k === 'referencias' ? 'Referencias' : 'Condiciones') + '</button>').join('')
    + '</div>';
}

function bindPestanasRef() {
  $('#panel').querySelectorAll('.pest[data-k]').forEach(b =>
    b.addEventListener('click', () => { ladoRef = b.dataset.k; vistaReferencias(); }));
}

/* ── vista: condiciones de venta ──────────────────────────────────── */
/* Una lista de bloques de texto: títulos, párrafos, los recuadros de
   descuento y las notas chicas. Se agregan, se sacan y se mueven. */
const TIPOS_CV = [['titulo', 'Título'], ['parrafo', 'Párrafo'],
                  ['destacados', 'Recuadros'], ['nota', 'Nota fuerte'],
                  ['pie', 'Nota chica']];

function vistaCondiciones() {
  const t = P.doc.condiciones;
  const bloques = t.bloques.map((b, i) => {
    let cuerpo;
    if (b.tipo === 'destacados') {
      cuerpo = (b.items || []).map((x, k) =>
        campo(`cv${i}f${k}`, 'Recuadro ' + (k + 1) + ' — línea fuerte', x.fuerte)
        + campo(`cv${i}s${k}`, 'línea suave', x.suave)).join('');
    } else {
      cuerpo = area(`cv${i}t`, 'Texto', b.texto);
    }
    return `<h2>${esc((TIPOS_CV.find(x => x[0] === b.tipo) || ['', 'Bloque'])[1])}`
      + `<button class="x" id="cv${i}q" title="Eliminar">✕</button>`
      + `<button class="x" id="cv${i}u" title="Subir">↑</button></h2>`
      + menuSel(`cv${i}k`, 'Tipo', b.tipo, TIPOS_CV) + cuerpo;
  }).join('');

  $('#panel').innerHTML = pestanasRef()
    + '<div class="aviso nota">Es la hoja que va pegada a las referencias, '
    + 'antes del índice.</div>' + bloques
    + '<button class="pbtn" id="cvMas">Agregar bloque</button>';

  bindPestanasRef();
  t.bloques.forEach((b, i) => {
    alEscribir(`cv${i}k`, v => {
      b.tipo = v;
      if (v === 'destacados' && !b.items) {
        b.items = [{ fuerte: '', suave: '' }, { fuerte: '', suave: '' }];
      }
      P.guardar(); vistaCondiciones();
    });
    if (b.tipo === 'destacados') {
      (b.items || []).forEach((x, k) => {
        alEscribir(`cv${i}f${k}`, v => { x.fuerte = v; });
        alEscribir(`cv${i}s${k}`, v => { x.suave = v; });
      });
    } else {
      alEscribir(`cv${i}t`, v => { b.texto = v; });
    }
    $(`#cv${i}q`).addEventListener('click', () => {
      t.bloques.splice(i, 1); P.guardar(); vistaCondiciones();
    });
    $(`#cv${i}u`).addEventListener('click', () => {
      if (!i) return;
      t.bloques.splice(i - 1, 0, t.bloques.splice(i, 1)[0]);
      P.guardar(); vistaCondiciones();
    });
  });
  $('#cvMas').addEventListener('click', () => {
    t.bloques.push({ tipo: 'parrafo', texto: 'Texto nuevo' });
    P.guardar(); vistaCondiciones();
  });

  repintar = () => mostrar(PG.condiciones(t, null, P.doc.referencias));
  repintar();
}

/* ── vista: hojas de productos (lista de precios) ─────────────────── */
/* Entre hoja y hoja (y arriba de la primera) aparece un «+» al pasar el
   mouse: agrega una hoja con imagen en ese lugar. Clic en una hoja agregada
   la abre para editarla en el panel. */
let hojaListaActiva = null;
function agregarHojasLista(sec) {
  const lienzo = $('#lienzo');
  const hojas = [...lienzo.querySelectorAll('.hoja')];
  const extras = P.hojasDeSeccion(sec);
  // A qué se ancla una hoja nueva puesta justo antes de la hoja «h».
  const anclaDe = h => {
    if (h.dataset.extra) {
      const e = extras.find(x => x.id === h.dataset.extra);
      return { antesDe: e ? e.antesDe : '__fin', ref: e };
    }
    const b = h.querySelector('.lp-bloque[data-clave]');
    return { antesDe: b ? b.dataset.clave : '__fin', ref: null };
  };
  const zona = ancla => {
    const z = document.createElement('div');
    z.className = 'lp-mas-hoja';
    z.innerHTML = '<button type="button" title="Agregar una hoja con imagen acá">+</button>';
    z.querySelector('button').addEventListener('click', () => {
      const nueva = P.agregarHoja('entera', sec);
      nueva.antesDe = ancla.antesDe;
      if (ancla.ref) {                      // antes de otra hoja agregada
        const l = P.hojas();
        l.splice(l.indexOf(nueva), 1);
        l.splice(l.indexOf(ancla.ref), 0, nueva);
      }
      P.guardar();
      hojaListaActiva = nueva.id;
      vistaProductos();
    });
    return z;
  };
  hojas.forEach(h => h.parentNode.insertBefore(zona(anclaDe(h)), h));
  if (hojas.length) {
    const ult = hojas[hojas.length - 1];
    ult.parentNode.insertBefore(zona({ antesDe: '__fin', ref: null }), ult.nextSibling);
  }
  lienzo.querySelectorAll('.hoja[data-extra]').forEach(h => {
    h.classList.toggle('lx-activa', h.dataset.extra === hojaListaActiva);
    h.addEventListener('click', () => { hojaListaActiva = h.dataset.extra; vistaProductos(); });
  });
}

function vistaProductos() {
  const d = P.doc;
  const secs = P.secciones();
  if (!seccionActiva || !secs.includes(seccionActiva)) seccionActiva = secs[0];

  const lista = secs.map(x =>
    `<a data-sec="${esc(x)}" class="${x === seccionActiva ? 'on' : ''}" title="Arrastrar para reordenar">`
    + `${esc(x)}</a>`).join('');

  // Las familias de la sección, para poder cambiarlas de orden o mudarlas a
  // otra sección sin salir de esta vista.
  const fichas = P.fichasDe(seccionActiva).map(f =>
    `<a data-id="${esc(f.id)}" data-sec="${esc(seccionActiva)}" title="Arrastrar para reordenar">`
    + `<span>${esc(f.agrupacion)}</span><span class="p">${f.cantidadSkus}</span></a>`).join('');

  const disponibles = [...new Set(D.tabla.map(x => x.label))]
    .concat(['UGR', 'IP', 'Vac', 'Hz']);
  const listaCols = (clave, pref) => (d[clave] || []).map((c, i) =>
    `<div class="mini"><input type="text" id="${pref}${i}" value="${esc(c)}" list="colsBase">`
    + `<button class="x" id="${pref}q${i}">✕</button></div>`).join('');

  const hx = hojaListaActiva && P.hojasDeSeccion(seccionActiva).find(h => h.id === hojaListaActiva);
  if (!hx) hojaListaActiva = null;
  const panelHoja = hx
    ? '<div class="hx-editor"><h2>Hoja agregada</h2>'
      + '<div class="aviso nota">Cargá la imagen de la hoja (una explicación de la '
      + 'colección, una foto de contexto…). Cuenta en la numeración y en el índice.</div>'
      + ctrlFotoDrive('hx', hx.foto, 'Imagen de la hoja',
          'Del Drive de productos, o desde la computadora.')
      + '<button class="pbtn" id="hxQuitar">Quitar esta hoja</button>'
      + '<button class="pbtn" id="hxListo">Listo</button></div>'
    : '';

  $('#panel').innerHTML = panelHoja +
    `<h2>Secciones (${secs.length})</h2>`
    + '<div class="aviso nota">Arrastrá para cambiar el orden en que salen las '
    + 'secciones y las familias. El índice lo toma solo.</div>'
    + `<div class="secs">${lista}</div>`
    + `<div class="ficha-sec">${esc(seccionActiva)}</div>`
    + `<h2>Familias de la sección</h2><div class="secs fichas">${fichas}</div>`
    + `<datalist id="colsBase">${disponibles.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`
    + '<h2>Columnas · con LED integrado</h2>'
    + `<div class="minis">${listaCols('columnasLed', 'cl')}</div>`
    + '<button class="pbtn" id="clMas">Agregar columna</button>'
    + '<h2>Columnas · sin LED integrado</h2>'
    + `<div class="minis">${listaCols('columnasSinLed', 'cs')}</div>`
    + '<button class="pbtn" id="csMas">Agregar columna</button>'
    + '<div class="aviso nota">Cada producto usa el juego que le toca según su '
    + 'fuente lumínica, y de ese juego se omiten las columnas sin dato.</div>'
    + '<h2>Hoja</h2>' + campo('lpMoneda', 'Moneda', d.moneda)
    + campo('lpRotulo', 'Rótulo del pie', d.rotuloPie)
    + '<div class="aviso nota">Las hojas se llenan con lo que entra. El salto '
    + 'lo marca el cambio de sección, que arranca con su portada.</div>'
    + `<div class="aviso nota" id="lpCuenta"></div>`
    + '<h2>Orden de los productos</h2>'
    + '<div class="aviso nota">En la hoja, pasá el mouse a la izquierda de la foto y '
    + 'arrastrá las tres líneas para mover el producto. El orden queda guardado.</div>'
    + `<button class="pbtn" id="lpOrdenCero"${((d.ordenBloques || {})[seccionActiva] || []).length ? '' : ' disabled'}>`
    + 'Volver al orden de la Lista N°17</button>';

  $('#panel').querySelectorAll('.secs:not(.fichas) a').forEach(a =>
    a.addEventListener('click', () => { seccionActiva = a.dataset.sec; vistaProductos(); }));

  arrastrable($('#panel'), '.secs:not(.fichas) a', (o, dst) => {
    P.moverSeccion(secs.indexOf(o.dataset.sec), secs.indexOf(dst.dataset.sec));
    P.guardar();
    vistaProductos();
  });
  // Una familia se suelta sobre otra para cambiar de orden, o sobre una
  // sección de la lista de arriba para mudarse ahí.
  arrastrable($('#panel'), '.secs.fichas a',
    (o, dst) => soltarFicha(o, dst, vistaProductos),
    '.secs:not(.fichas) a');
  [['columnasLed', 'cl'], ['columnasSinLed', 'cs']].forEach(([clave, pref]) => {
    (d[clave] || []).forEach((c, i) => {
      alEscribir(pref + i, v => { d[clave][i] = v; });
      $('#' + pref + 'q' + i).addEventListener('click', () => {
        d[clave].splice(i, 1); P.guardar(); vistaProductos();
      });
    });
    $('#' + pref + 'Mas').addEventListener('click', () => {
      d[clave].push('Potencia'); P.guardar(); vistaProductos();
    });
  });
  alEscribir('lpMoneda', v => { d.moneda = v; });
  alEscribir('lpRotulo', v => { d.rotuloPie = v; });
  if (hx) {
    bindFotoDrive('hx', hx.foto, CONTEXTO_O_DETALLE, seccionActiva);
    $('#hxQuitar').addEventListener('click', () => {
      P.quitarHoja(hx.id); hojaListaActiva = null; P.guardar(); vistaProductos();
    });
    $('#hxListo').addEventListener('click', () => { hojaListaActiva = null; vistaProductos(); });
  }
  $('#lpOrdenCero').addEventListener('click', () => {
    if (d.ordenBloques) delete d.ordenBloques[seccionActiva];
    P.guardar();
    vistaProductos();
  });

  repintar = () => {
    const its = itemsDeSeccion(seccionActiva, d);
    desambiguar(P.secciones().map(s => ({
      items: s === seccionActiva ? its : itemsDeSeccion(s, d) })));
    const items = its.map(x => x.b);
    const hojas = [];
    segmentosLista(seccionActiva, its).forEach(sg => {
      if (sg.hoja) { hojas.push(PG.hojaImagenLista(sg.hoja)); return; }
      LP.hojasDeSeccion({ bloques: sg.items.map(x => x.b) },
        { moneda: d.moneda, rotulo: d.rotuloPie }).forEach(h => hojas.push(h));
    });
    mostrar(hojas.join(''));
    moverBloques(seccionActiva, d, items);
    agregarHojasLista(seccionActiva);
    const c = $('#lpCuenta');
    if (c) c.textContent = `${items.length} productos · ${hojas.length} hojas`;
  };
  repintar();
}

/* ── vista: índice ────────────────────────────────────────────────── */
/* La alternancia acierta casi siempre, pero no sabe qué foto luce mejor.
   Haciendo clic en un recuadro se abre esta ventanita con las terminaciones
   que tienen foto, y la elección queda guardada en la plantilla —no en la
   base—, así que sobrevive al próximo armado y a la próxima descarga. */
function cerrarElector() {
  const v = $('#elector');
  if (v) v.remove();
}

/* La misma ventanita del índice, para una caja de fotografía de la ficha o
   de la hoja de productos. Ofrece las fotos del banco que llevan alguno de
   los SKU de esa hoja —las que el equipo ve en la tabla de al lado—, más
   «Automático» para volver a lo que resuelve la app y «Cargar archivo…» para
   una imagen que no esté en el banco. */
function abrirElectorCaja(caja) {
  cerrarElector();
  const clave = caja.dataset.clave;
  const skus = (caja.dataset.skus || '').split(',').filter(Boolean);
  if (!clave || !skus.length) return;
  /* Primero los PNG de producto (FotoProducto0 antes que FotoProducto1), después
     las demás de producto, las de contexto y las de detalle. Todas se pueden
     elegir: la prioridad es solo el orden en que se muestran. */
  const rangoFoto = o => {
    const n = String(o.archivo).toLowerCase();
    const i = n.indexOf('foto'), resto = i >= 0 ? n.slice(i + 4) : n;
    const t = o.tipo === 'producto' ? (/png/.test(resto) ? 0 : 1)
      : o.tipo === 'contexto' ? 2 : o.tipo === 'detalle' ? 3 : 4;
    const num = (resto.match(/^\D*(\d+)/) || [0, 0])[1];
    return t * 1000 + Number(num);
  };
  const ops = F.fotosDeSkus(skus).map((o, i) => ({ o, i }))
    .sort((a, b) => rangoFoto(a.o) - rangoFoto(b.o) || a.i - b.i).map(x => x.o);
  const elegido = P.fotoElegida(clave);

  const v = document.createElement('div');
  v.id = 'elector';
  v.classList.add('ancho');
  v.innerHTML = `<h3>${esc(skus.join(' · '))}</h3>`
    + (ops.length ? '' : '<div class="vacio">No hay fotos de estos SKU en la '
        + 'carpeta elegida.</div>')
    + '<div class="ops">'
    + `<a data-archivo="" class="${elegido ? '' : 'on'}"><span class="auto">Automático</span>`
    + '<span class="rot">como la resuelve la app</span></a>'
    + ops.map(o => `<a data-archivo="${esc(o.archivo)}" class="${o.archivo === elegido ? 'on' : ''}">`
        + `<img src="${esc(o.url)}" alt="">`
        + `<span class="rot">${esc(o.sku)} · ${esc(o.tipo)}</span></a>`).join('')
    + '</div>'
    + '<a class="cargar" id="elEncuadre">Editar encuadre</a>'
    + '<div class="enc" id="elEnc" hidden></div>'
    + '<a class="cargar" id="elCargar">Cargar archivo…</a>';

  ubicarElector(v, caja);

  /* El encuadre: la foto llena la caja, y desde ahí se la agranda o se la
     corre para elegir qué queda adentro. Los corrimientos van en % del lado
     de la caja, así el ajuste vale igual en pantalla que impreso y no depende
     del zoom con que se esté mirando la hoja. */
  const enc = v.querySelector('#elEnc');
  v.querySelector('#elEncuadre').addEventListener('click', () => {
    enc.hidden = !enc.hidden;
    if (enc.hidden || enc.children.length) return;
    const e = P.encuadre(clave)
      || { ajuste: clave.startsWith('ix|') ? 'entera' : 'llenar', escala: 100, dx: 0, dy: 0 };
    enc.innerHTML =
        menuSel('encF', 'Cómo entra', e.ajuste || 'llenar',
                [['llenar', 'Llena la caja (recorta)'],
                 ['entera', 'Entra entera (deja aire)']])
      + rango('encE', 'Zoom', e.escala == null ? 100 : e.escala, 20, 300, 1, ' %')
      + rango('encX', 'Corrimiento horizontal', e.dx || 0, -50, 50, 0.5, ' %')
      + rango('encY', 'Corrimiento vertical', e.dy || 0, -50, 50, 0.5, ' %')
      + ctrlEspejo('encM', e)
      + '<a class="cargar" id="encCero">Volver al encuadre original</a>';
    const guardar = () => {
      const m = $('#encM').value;
      P.ponerEncuadre(clave, {
        ajuste: $('#encF').value, escala: +$('#encE').value,
        dx: +$('#encX').value, dy: +$('#encY').value, fh: /h/.test(m), fv: /v/.test(m) });
    };
    alEscribir('encF', guardar);
    alEscribir('encM', guardar);
    alDeslizar('encE', guardar, ' %');
    alDeslizar('encX', guardar, ' %');
    alDeslizar('encY', guardar, ' %');
    enc.querySelector('#encCero').addEventListener('click', () => {
      P.ponerEncuadre(clave, null);
      P.guardar();
      cerrarElector();
      repintar();
    });
  });

  v.querySelectorAll('.ops a').forEach(a => a.addEventListener('click', () => {
    const im = a.querySelector('img');
    P.elegirFoto(clave, undefined, a.dataset.archivo, im ? im.getAttribute('src') : '');
    P.guardar();
    cerrarElector();
    repintar();
  }));
  const inp = caja.querySelector('input[type=file]');
  const cargar = v.querySelector('#elCargar');
  if (inp) cargar.addEventListener('click', () => { cerrarElector(); inp.click(); });
  else cargar.remove();

}

/* Dónde cae la ventanita: debajo de lo que se tocó, y si no entra, encima. */
function ubicarElector(v, ancla) {
  const raiz = document.documentElement;
  const ancho = innerWidth || raiz.clientWidth;
  const alto = innerHeight || raiz.clientHeight;
  const r = ancla.getBoundingClientRect();
  /* Al costado de la imagen, nunca encima: a la derecha si hay lugar y si
     no a la izquierda, así mientras se ajusta el encuadre la foto se ve
     entera. Alineada con el borde de arriba de la caja y dentro de la
     ventana; si se alarga (al abrir el encuadre) se vuelve a acomodar. */
  const w = v.classList.contains('ancho') ? 312 : 250;
  const izq = r.right + 12 + w <= ancho - 8 ? r.right + 12 : Math.max(8, r.left - 12 - w);
  v.style.left = izq + 'px';
  document.body.appendChild(v);
  const acomodar = () => {
    const h = v.offsetHeight;
    v.style.top = Math.max(8, Math.min(r.top, alto - h - 8)) + 'px';
  };
  acomodar();
  if (window.ResizeObserver) new ResizeObserver(acomodar).observe(v);
}

function abrirElector(celda) {
  cerrarElector();
  const ficha = celda.dataset.ficha, prod = celda.dataset.prod;
  const ops = CANDIDATOS.get(ficha + '|' + prod) || [];
  if (ops.length < 2) return;                 // sin alternativas no hay qué elegir

  const elegido = P.fotoElegida(ficha, prod);
  const v = document.createElement('div');
  v.id = 'elector';
  v.innerHTML = `<h3>${esc(prod)}</h3>`
    + '<div class="ops">'
    + `<a data-sku="" class="${elegido ? '' : 'on'}"><span class="auto">Automático</span>`
    + '<span class="rot">alterna</span></a>'
    + ops.map(o => `<a data-sku="${esc(o.sku)}" class="${o.sku === elegido ? 'on' : ''}">`
        + `<img src="${esc(o.foto)}" alt="">`
        + `<span class="rot">${esc(o.color || o.sku)}</span></a>`).join('')
    + '</div>';

  ubicarElector(v, celda);

  v.querySelectorAll('.ops a').forEach(a => a.addEventListener('click', () => {
    P.elegirFoto(ficha, prod, a.dataset.sku);
    P.guardar();
    cerrarElector();
    repintar();
  }));
}

function vistaIndice() {
  const t = P.doc;
  $('#panel').innerHTML =
    '<h2>Índice</h2>' + campo('cIxTit', 'Rótulo del pie de página', t.indice.titulo)
    + menuSel('cIxCols', 'Productos por fila', t.indice.cols || 5,
        [[3, '3'], [4, '4'], [5, '5'], [6, '6']])
    + '<div class="aviso nota">El desglose se arma solo: familias, subfamilias, '
    + 'productos y números de página salen de la planilla. Las fotos '
    + 'salen del Drive de productos.</div>'
    + '<div class="aviso nota">Las terminaciones se van alternando entre claras '
    + 'y oscuras para que la grilla no quede toda blanca. Si una no convence, '
    + 'clic en el recuadro y elegí otra.</div>'
    + '<div class="aviso nota" id="ixCuenta"></div>';

  alEscribir('cIxTit', v => { t.indice.titulo = v; });
  alEscribir('cIxCols', v => { t.indice.cols = +v; });

  repintar = () => {
    const ix = plan().indice;
    mostrar(ix.html.join(''));
    const celdas = $('#lienzo').querySelectorAll('.ix-celda').length;
    $('#ixCuenta').textContent = `${ix.n} hojas · ${celdas} productos`;
  };
  repintar();
}

/* ── menú ─────────────────────────────────────────── */
function pintarPanelMenu(panel) {
  const pend = P.pendientes();
  const estados = {
    tapa: pend.tapa && pend.contratapa ? 'falta tapa y contratapa'
      : pend.tapa ? 'falta la tapa' : pend.contratapa ? 'falta la contratapa' : 'listas',
    portadas: pend.portadas
      ? `${pend.portadas} de ${pend.portadasTotal} sin foto`
      : `${pend.portadasTotal} listas`,
    productos: `${D.fichas.length} automáticas`,
  };

  panel.querySelector('.m-lista').innerHTML = PARTES.map(([v, rot], k) =>
    `<button class="m-item" data-v="${v}"><span class="n">${k + 1}.</span>`
    + `<span>${esc(rot)}</span>`
    + `<span class="e${/falta|sin foto/.test(estados[v] || '') ? '' : ' ok'}">`
    + `${esc(estados[v] || '')}</span></button>`).join('');
  panel.querySelectorAll('.m-item').forEach(b =>
    b.addEventListener('click', () => ir(b.dataset.v)));

  const kb = Math.round(P.peso() / 1024);
  const g = P.datos.guardado;
  panel.querySelector('.m-pie > .m-nota:last-child').textContent =
    (g ? 'Guardada ' + new Date(g).toLocaleString('es-AR') : 'Sin guardar')
    + ' · ' + (kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB');
}

function pintarMenu() {
  document.querySelectorAll('#menu .m-panel').forEach(pintarPanelMenu);
}

/* ── navegación ──────────────────────────────────── */
/* La ruta es la parte: #portadas, #productos. */
function abrir(v, sec) {
  vista = v;
  if (sec) seccionActiva = sec;
  document.body.dataset.vista = v;
  $('#volver').hidden = v === 'menu';
  $('#imprimir').hidden = v === 'menu';
  $('#vistaTit').textContent = v === 'menu' ? ''
    : (VISTAS[v] ? VISTAS[v].titulo : '');
  $('#estado').textContent = '';

  if (v === 'menu') { pintarMenu(); repintar = () => {}; return; }
  if (v === 'tapa') return vistaTapa();
  if (v === 'referencias') return vistaReferencias();
  if (v === 'indice') return vistaIndice();
  if (v === 'portadas') return vistaPortadas();
  if (v === 'productos') return vistaProductos();
}

function ir(v) { location.hash = v; }

function desdeHash() {
  const partes = decodeURIComponent(location.hash.slice(1) || 'menu').split('/');
  if (VISTAS[partes[0]]) return abrir(partes[0], partes[1]);
  // Un salto a una hoja —lo que hacen el índice y el botón HOME— no es una
  // vista: se muestra esa hoja y se deja todo como está.
  if (/^p\d+$/.test(partes[0])) {
    const hoja = document.getElementById(partes[0]);
    if (hoja) { hoja.scrollIntoView({ block: 'start' }); return; }
  }
  abrir('menu');
}

/* ── exportar el catálogo completo ────────────────────────────────── */
/* Son más de doscientas hojas A4: se arma por tandas para que el navegador
   no se congele y para poder mostrar en qué va.

   Armar y mandar a imprimir son dos cosas separadas a propósito. El catálogo
   queda en pantalla —vista de revisión— y desde ahí se imprime las veces que
   haga falta. Antes se borraba con un temporizador apenas se llamaba a
   print(): si el navegador tardaba en abrir el diálogo, se vaciaba el
   documento justo cuando lo estaba por leer, y no salía nada. */
async function armarCatalogo() {
  const { paginas } = plan();
  const l = $('#lienzo');
  document.body.dataset.vista = 'armada';   // el lienzo tiene que estar a la vista
  document.body.classList.add('armando');
  $('#panel').innerHTML = '';
  l.innerHTML = '';

  const TANDA = 25;
  for (let i = 0; i < paginas.length; i += TANDA) {
    const trozo = paginas.slice(i, i + TANDA);
    l.insertAdjacentHTML('beforeend', trozo.map(p => p.html).join(''));
    $('#progTxt').textContent =
      `Armando la lista… ${Math.min(i + TANDA, paginas.length)} de ${paginas.length} páginas`;
    $('#progBar').style.width = (100 * (i + TANDA) / paginas.length) + '%';
    await new Promise(r => setTimeout(r, 0));
  }

  F.recortarIconos(l);
  if (window.LISTA && LISTA.moverCarteles) LISTA.moverCarteles(l);
  F.alinearFiletes(l);
  F.agrandarDibujos(l);
  numerar(l);
  return paginas.length;
}

/* El diálogo de impresión toma la página tal como está en ese instante, y no
   alcanza con que la imagen haya terminado de bajar: hasta que el navegador no
   la descomprime, el recuadro sale en blanco. Con doscientas y pico de hojas
   encima eso es lo que pasaba en el catálogo — las fichas salían sin fotos
   mientras el índice y las portadas, más livianas, salían bien.

   Por eso se le pide decode() a cada imagen, que es lo único que garantiza que
   está lista para dibujarse, y se va de a tandas para no pedirle al navegador
   todas juntas. El tope crece con la cantidad: media hoja por segundo, nunca
   menos de veinte segundos. */
async function esperarImagenes(cont, aviso = null, porImagen = 120, piso = 20000) {
  const fotos = [...cont.querySelectorAll('img')];
  if (!fotos.length) return 0;

  const tope = Math.max(piso, fotos.length * porImagen);
  const hasta = Date.now() + tope;
  const TANDA = 24;
  let listas = 0;

  for (let i = 0; i < fotos.length; i += TANDA) {
    if (Date.now() > hasta) return -1;             // se acabó la paciencia
    const tanda = fotos.slice(i, i + TANDA);
    await Promise.all(tanda.map(im => (
      im.decode ? im.decode() : Promise.resolve()
    ).catch(() => {})));                            // una rota no frena al resto
    listas += tanda.length;
    if (aviso) aviso(listas, fotos.length);
    await new Promise(r => setTimeout(r, 0));       // aire para el navegador
  }
  return listas;
}

async function exportarTodo() {
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const total = await armarCatalogo();
    document.body.classList.remove('armando');
    document.body.classList.add('revisando');
    $('#ctrl-cat').hidden = false;
    $('#imprimir').hidden = false;             // se venía del menú, donde no está
    $('#catCuenta').textContent = `${total} páginas armadas`;
    $('#imprimir').textContent = 'Imprimir / Guardar PDF';
    // Preparar las imágenes es lo que más tarda: se avisa en la barra de
    // revisión, que es lo que se está mirando.
    await esperarImagenes($('#lienzo'), (v, n) => {
      $('#catCuenta').textContent = `${total} páginas · preparando imágenes ${v} de ${n}`;
    });
    $('#catCuenta').textContent = `${total} páginas armadas`;
    F.escalar();
    imprimir();
  } catch (e) {
    document.body.classList.remove('armando');
    console.error(e);
    alert('No se pudo armar la lista:\n' + (e && e.message ? e.message : e));
    cerrarCatalogo();
  }
}

function cerrarCatalogo() {
  document.body.classList.remove('revisando', 'imprimiendo');
  $('#ctrl-cat').hidden = true;
  $('#imprimir').textContent = 'Exportar PDF';
  $('#lienzo').innerHTML = '';               // 200 hojas en el DOM frenan todo
  abrir('menu');
}

/* Restaurar después de imprimir se hace con el evento, no con un
   temporizador: cuánto tarda el diálogo no lo decide el programa. El
   temporizador queda solo como red para los navegadores que no lo disparan. */
let redImpresion = null;
function terminarImpresion() {
  clearTimeout(redImpresion);
  document.body.classList.remove('imprimiendo');
  F.escalar();
}

function imprimir() {
  document.body.classList.add('imprimiendo');
  document.body.classList.toggle('huecos', !!(P.datos.pruebas || {}).huecos);
  document.querySelectorAll('.hoja').forEach(h => { h.style.zoom = ''; });
  // Un respiro para que el navegador rehaga la maqueta a tamaño real antes de
  // leerla. Con requestAnimationFrame no alcanza: si la pestaña no está a la
  // vista el cuadro no llega nunca y el diálogo no abre jamás.
  setTimeout(() => {
    try { window.print(); }
    catch (e) { alert('El navegador no dejó abrir la impresión: ' + e.message); }
    redImpresion = setTimeout(terminarImpresion, 60000);
  }, 80);
}

/* ── arranque ─────────────────────────────────────── */
function init() {
  P.cargar();
  window.LEUK_REPINTAR = () => { desdeHash(); };

  $('#volver').addEventListener('click', () => { location.hash = 'menu'; });
  $('#imprimir').addEventListener('click', imprimir);
  $('#catSalir').addEventListener('click', cerrarCatalogo);

  const panel = $('#menu .m-panel');
  panel.querySelector('[data-accion=exportar]').addEventListener('click', exportarTodo);
  panel.querySelector('[data-accion=guardar]').addEventListener('click', () => {
    P.exportar(); pintarMenu();
  });
  panel.querySelector('input.plantilla').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try { await P.importar(f); abrir('menu'); }
    catch (err) { alert('No se pudo leer la plantilla: ' + err.message); }
    e.target.value = '';
  });
  const hu = panel.querySelector('[data-accion=huecos]');
  hu.checked = !!(P.datos.pruebas || {}).huecos;
  hu.addEventListener('change', () => { P.datos.pruebas = { huecos: hu.checked }; });
  

  window.addEventListener('afterprint', terminarImpresion);

  

  

  // El índice se pagina midiendo texto real: con las fuentes a medio cargar
  // las alturas mienten. Cuando terminan, se rehace.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { if (vista === 'indice') vistaIndice(); });
  }
  /* Las tablas de la lista se miden con el texto real: si DIN todavía no
     cargó, se mide con la letra de reemplazo (más ancha) y las columnas
     quedan desparejas. Se piden todas las variantes de entrada y, cuando
     están, se vuelve a dibujar lo que esté a la vista. */
  if (document.fonts && document.fonts.load) {
    Promise.all(['300 9pt DINc', '400 9pt DINc', '500 9pt DINc', '400 9pt DIN',
                 '500 9pt DIN', '700 9pt DIN']
      .map(f => document.fonts.load(f).catch(() => null)))
      .then(() => { try { repintar(); } catch (e) { /* nada a la vista */ } });
  }

  // Clic en una caja o en un recuadro del índice: elegir o encuadrar la foto.
  $('#lienzo').addEventListener('click', ev => {
    const caja = ev.target.closest('.slot[data-skus],.lp-foto[data-skus]');
    if (caja) {
      if (document.body.classList.contains('revisando')) return;
      ev.preventDefault();
      abrirElectorCaja(caja);
      return;
    }
    // − / + junto a las fotos: una sola foto, o volver a las de siempre.
    const una = ev.target.closest('.lp-unafoto');
    if (una) {
      ev.preventDefault();
      if (document.body.classList.contains('revisando')) return;
      P.ponerUnaFoto(una.dataset.bloque, una.dataset.sola !== '1');
      P.guardar();
      repintar();
      return;
    }
    // El «+» de la tabla: agrega la leyenda (o lleva a editarla si ya está).
    const mas = ev.target.closest('.lp-mas');
    if (mas) {
      ev.preventDefault();
      if (document.body.classList.contains('revisando')) return;
      let ley = mas.parentElement.querySelector('.lp-leyenda');
      if (!ley) {
        ley = document.createElement('div');
        ley.className = 'lp-leyenda';
        ley.contentEditable = 'true';
        ley.spellcheck = false;
        ley.dataset.ley = mas.dataset.ley;
        ley.dataset.fija = mas.dataset.fija || '';
        mas.parentElement.insertBefore(ley, mas);
      }
      ley.focus();
      const r = document.createRange();
      r.selectNodeContents(ley); r.collapse(false);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      return;
    }
    if (ev.target.closest('.lp-leyenda')) return;
    const cajaIx = vista === 'indice' && ev.target.closest('.ix-caja[data-skus]');
    if (cajaIx && cajaIx.dataset.skus) {
      if (document.body.classList.contains('revisando')) return;
      ev.preventDefault();
      abrirElectorCaja(cajaIx);
      return;
    }
    const a = ev.target.closest('.ix-celda');
    if (!a) return;
    if (document.body.classList.contains('revisando')) return;   // ahí sí salta
    ev.preventDefault();
    if (vista === 'indice') abrirElector(a);
  });

  /* La leyenda se guarda al salir del texto: recién ahí se vuelve a armar
     la hoja, porque el renglón nuevo puede empujar un producto a la siguiente. */
  $('#lienzo').addEventListener('focusout', ev => {
    const ley = ev.target.closest && ev.target.closest('.lp-leyenda');
    if (!ley) return;
    P.ponerLeyenda(ley.dataset.ley, ley.innerText, ley.dataset.fija || '');
    P.guardar();
    repintar();
  });
  $('#lienzo').addEventListener('keydown', ev => {
    if (!ev.target.closest || !ev.target.closest('.lp-leyenda')) return;
    if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); ev.target.blur(); }
    if (ev.key === 'Escape') { ev.preventDefault(); ev.target.blur(); }
  });

  document.addEventListener('mousedown', ev => {
    if (!ev.target.closest('#elector') && !ev.target.closest('.ix-celda')
        && !ev.target.closest('.lp-foto') && !ev.target.closest('.slot')) cerrarElector();
  });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') cerrarElector(); });

  window.addEventListener('hashchange', desdeHash);
  window.addEventListener('resize', () => { if (vista !== 'menu') F.escalar(); });

  $('#sello').textContent = window.CONEXION.sello();
  desdeHash();
}

// Los datos se cargan antes que este archivo (ver conexion.js): ya se puede arrancar.
init();
})();
