/* ═══════════════════════════════════════════════════════════════════
   Leuk · Fichas técnicas — render
   Sin dependencias. Todo lo que muestra sale de window.CATALOGO,
   generado por pipeline/build.py.
   ═══════════════════════════════════════════════════════════════════ */
(() => {
'use strict';

const D = window.CATALOGO;
const $ = (s, c = document) => c.querySelector(s);

const estado = {
  ficha: null,
  verVacios: false,
  soloPendientes: false,
  banco: new Map(),     // nombre de archivo en minúsculas -> File o foto del Drive
  bancoPorSku: new Map(), // sku -> [entradas]
  bancoNorm: [],        // [{n: nombre normalizado, f: entrada}] para buscar por nombre
  urls: new Map(),      // File -> objectURL (se crea una sola vez)
};

/* ── banco de imágenes ───────────────────────────────────────────────
   El equipo tiene el Drive sincronizado en el disco. En vez de pedir archivo
   por archivo, se elige la carpeta una vez y la app resuelve cada slot por el
   nombre que ya trae la planilla (Imagen destacada, Dibujo técnico) y, si no
   aparece, por cualquier archivo cuyo nombre contenga el SKU.              */

const normaliza = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toUpperCase().replace(/[^A-Z0-9]+/g, '');

/* El banco del equipo mezcla dos convenciones: los archivos que indexa el bot
   se llaman por SKU ("6034Fotoproducto0.png") y los de la carpeta de fotos por
   nombre de producto ("ACACIA NG (1).jpg"). Se buscan las dos. */
function porNombre(clave) {
  const k = normaliza(clave || '');
  if (k.length < 3 || !estado.bancoNorm) return [];
  return estado.bancoNorm
    .filter(x => x.n.startsWith(k) && !/^[A-Z]/.test(x.n.slice(k.length, k.length + 1)))
    .map(x => x.f);
}

/* Una entrada del banco es un File de la carpeta local o una foto del Drive
   que el pipeline ya bajó. La del Drive trae su URL hecha —el archivo servido
   desde app/fotos/, o embebido cuando el HTML es portable—; la local se
   resuelve una sola vez. */
function urlDe(f) {
  if (!f) return null;
  if (f.url) return f.url;
  if (!estado.urls.has(f)) estado.urls.set(f, URL.createObjectURL(f));
  return estado.urls.get(f);
}

/* El banco arranca con lo que el pipeline bajó del Drive de la empresa: el
   archivo se abre y ya tiene las fotos, sin que nadie elija una carpeta.

   Vienen en el orden que fijó el pipeline —la principal primero, después las
   secundarias—, así que el primer candidato que cumple el criterio es el que
   corresponde.

   La carpeta local sigue existiendo y pisa a esto: sirve para probar material
   que todavía no se subió al Drive. */
/* Las imágenes ya no viajan dentro del archivo ni se bajan a la máquina: se
   leen del Drive de la empresa por el id de cada archivo. Si el servidor de
   imágenes de Google no responde, el manejador de abajo prueba la vista
   previa del Drive. Hace falta internet para verlas. */
const driveImg = id => 'https://lh3.googleusercontent.com/d/' + id + '=w1600';
const DRIVE_RESPALDOS = [
  id => 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1600',
  id => 'https://drive.google.com/uc?export=view&id=' + id,
];
document.addEventListener('error', ev => {
  const img = ev.target;
  if (!img || img.tagName !== 'IMG') return;
  const m = String(img.src).match(/googleusercontent\.com\/d\/([\w-]+)|[?&]id=([\w-]+)/);
  if (!m) return;
  const id = m[1] || m[2];
  const paso = Number(img.dataset.respaldo || 0);
  if (paso >= DRIVE_RESPALDOS.length) return;
  // Se reintenta antes de que el hueco dé la foto por perdida: el manejador
  // propio de cada recuadro recién actúa si fallan también los respaldos.
  ev.stopImmediatePropagation();
  img.dataset.respaldo = paso + 1;
  img.src = DRIVE_RESPALDOS[paso](id);
}, true);

function sembrarDrive() {
  const mapa = (D.fotos || {});
  const ids = (D.fotoIds || {});
  const fuente = window.FOTOS || {};
  Object.keys(mapa).forEach(sku => {
    (mapa[sku] || []).forEach(nombre => {
      const clave = nombre.toLowerCase();
      let e = estado.banco.get(clave);
      if (!e) {
        // Sirviendo la carpeta, la URL se arma; en el portable la foto ya
        // viene embebida. El nombre se codifica: hay archivos con espacios.
        e = { name: nombre, drive: true,
              url: ids[nombre] ? driveImg(ids[nombre])
                 : (fuente[nombre] || 'fotos/' + encodeURIComponent(nombre)) };
        estado.banco.set(clave, e);
        estado.bancoNorm.push({ n: normaliza(nombre.replace(/\.[^.]+$/, '')), f: e });
      }
      if (!estado.bancoPorSku.has(sku)) estado.bancoPorSku.set(sku, []);
      const lista = estado.bancoPorSku.get(sku);
      if (!lista.includes(e)) lista.push(e);
    });
  });
  estado.bancoNorm.sort((a, b) => a.n.localeCompare(b.n));
}

/* ── qué foto le toca a cada documento ───────────────────────────────
   Las fotos se llaman por SKU y por tipo: 6444FotoProducto0.png,
   6444FotoContexto0.jpg. El nombre no viene prolijo —hay «Fotoproducto» en
   minúscula, sin número, con la extensión repetida («…0.png.png») y a veces
   sin punto («…0jpg»)—, así que el tipo y el formato se leen de lo que dice
   el nombre después de la palabra «Foto», no de la extensión.

   Y el mismo producto pide fotos distintas según dónde se imprima:

     · la ficha del catálogo prefiere la de contexto; si no hay, la de
       producto con fondo gris —que es el archivo que no es PNG—; y como
       última opción el PNG recortado.
     · el índice y la lista de precios usan siempre la de producto, con el
       PNG primero, porque van sobre un recuadro gris propio. */
function tipoFoto(f) {
  const n = f.name.toLowerCase();
  if (n.includes('fotocontexto')) return 'contexto';
  if (n.includes('fotodetalle')) return 'detalle';
  if (n.includes('fotoproducto')) return 'producto';
  return '';
}

function esPng(f) {
  const n = f.name.toLowerCase();
  const i = n.indexOf('foto');
  // Nov 2026: hay PNG que el Drive guarda sin extensión («7506FotoProducto0»);
  // el escaneo los anota en `fotosPng` para no tratarlos como JPG.
  return /png/.test(i >= 0 ? n.slice(i + 4) : n)
    || ((D && D.fotosPng) || []).includes(f.name);
}

const CRITERIO = {
  ficha: [
    f => tipoFoto(f) === 'contexto',
    f => tipoFoto(f) === 'producto' && !esPng(f),
    f => tipoFoto(f) === 'producto',
  ],
  producto: [
    f => tipoFoto(f) === 'producto' && esPng(f),
    f => tipoFoto(f) === 'producto',
  ],
  // El primer plano no reemplaza a nada: o hay una foto de detalle o la caja
  // queda vacía. `delBanco` descarta los detalles en sus respaldos, así que
  // este criterio se usa derecho contra el banco, sin pasar por ahí.
  detalle: [f => tipoFoto(f) === 'detalle'],
};

function fotoDeSku(sku, criterio) {
  const cands = (sku && estado.bancoPorSku.get(sku)) || [];
  if (!cands.length) return null;
  for (const prueba of (CRITERIO[criterio] || CRITERIO.producto)) {
    const f = cands.find(prueba);
    if (f) return urlDe(f);
  }
  return null;
}

/* Busca la imagen de un slot: primero por nombre exacto de la planilla,
   después por SKU + palabra clave, y al final cualquiera con ese SKU. */
function delBanco(nombre, sku, clase, alias, criterio) {
  const esDibujo0 = clase === 'dibujo' || clase === 'dib';

  /* Los dibujos técnicos se enlazan desde la carpeta de Drive, no se bajan:
     el pipeline arma el mapa SKU → URL leyendo la vista pública de esa
     carpeta, y acá solo se usa. Si el enlace no carga —sin internet— el
     hueco queda y la carpeta local, si está elegida, lo cubre. */
  if (esDibujo0 && sku) {
    const archivo = (D.dibujos || {})[sku];
    // En el HTML portable los dibujos vienen embebidos; sirviendo la carpeta
    // app/ se leen del disco. Con cualquiera de los dos, sin internet.
    const idDib = archivo && (D.dibujoIds || {})[archivo];
    if (idDib) return driveImg(idDib);
    if (archivo) return (window.DIBUJOS || {})[archivo] || 'dibujos/' + archivo;
  }

  if (!estado.banco.size) return null;

  // 1. el criterio por tipo de foto: es la regla del equipo y va primero,
  //    porque el nombre que trae la planilla siempre apunta al PNG y taparía
  //    la foto de contexto que la ficha necesita.
  if (!esDibujo0) {
    const r = fotoDeSku(sku, criterio || 'producto');
    if (r) return r;
  }

  // 2. el nombre exacto que trae la planilla
  if (nombre) {
    const exacto = estado.banco.get(nombre.toLowerCase());
    if (exacto) return urlDe(exacto);
    const base = nombre.replace(/\.[^.]+$/, '').toLowerCase();
    for (const [k, f] of estado.banco) {
      if (k.startsWith(base + '.')) return urlDe(f);
    }
  }

  const esDibujo = esDibujo0;
  const pista = esDibujo ? /dibujo|plano|tecnic|corte/i : /producto|foto/i;
  const elegir = cands => {
    // Una foto de detalle es un primer plano: no reemplaza a la de producto ni
    // a la de contexto. Si de un SKU solo hay detalles, el slot queda vacío.
    cands = cands.filter(f => tipoFoto(f) !== 'detalle');
    if (!cands.length) return null;
    // un dibujo nunca es una foto de producto, y viceversa
    const filtrados = cands.filter(f => esDibujo === /dibujo|plano|tecnic|corte/i.test(f.name));
    const lote = filtrados.length ? filtrados : (esDibujo ? [] : cands);
    if (!lote.length) return null;
    return urlDe(lote.find(f => pista.test(f.name)) || lote[0]);
  };

  // 3. por SKU
  const porSku = elegir((sku && estado.bancoPorSku.get(sku)) || []);
  if (porSku) return porSku;

  // 4. por nombre de producto o de familia
  for (const a of (alias || [])) {
    const r = elegir(porNombre(a));
    if (r) return r;
  }
  return null;
}

/* Todas las fotos del banco que llevan alguno de estos SKU, sin repetir. Es
   lo que se ofrece cuando el equipo corrige a mano la foto de una caja: de un
   producto de cuatro colores salen sus cuatro fotos, sus contextos y sus
   detalles, y de ahí se elige. */
function fotosDeSkus(skus) {
  const vistos = new Set(), out = [];
  (skus || []).forEach(sku => {
    (estado.bancoPorSku.get(String(sku)) || []).forEach(f => {
      if (vistos.has(f.name)) return;
      vistos.add(f.name);
      out.push({ archivo: f.name, url: urlDe(f), sku: String(sku),
                 tipo: tipoFoto(f) || 'foto' });
    });
  });
  return out;
}

/* Lo que se eligió a mano para una caja, si ese archivo sigue en el banco.
   Se guarda el nombre del archivo, no la URL: las URL de objeto se rehacen
   en cada sesión, el nombre no. */
function fotoAMano(clave) {
  const P = window.PLANTILLA;
  if (!P) return '';
  // Una foto cargada desde el disco vive adentro de la plantilla y manda.
  const propia = P.imagenDeCaja ? P.imagenDeCaja(clave) : '';
  if (propia) return propia;
  const n = P.fotoElegida ? P.fotoElegida(clave) : '';
  const f = n && estado.banco.get(String(n).toLowerCase());
  if (f) return urlDe(f);
  return (n && P.urlFotoElegida) ? P.urlFotoElegida(clave) : '';
}

/* El encuadre guardado de una caja, como estilo para su <img>. Lo usan las
   cajas de la lista de precios y los recuadros del índice; las de la ficha
   lo arman en slotSrc. Sin encuadre guardado devuelve '' y manda el CSS. */
function estiloEncuadre(clave) {
  const P = window.PLANTILLA;
  const e = (P && P.encuadre) ? P.encuadre(clave) : null;
  if (!e) return '';
  const foco = `${(50 + (e.dx || 0)).toFixed(1)}% ${(50 + (e.dy || 0)).toFixed(1)}%`;
  const k = (Math.max(20, e.escala || 100) / 100).toFixed(3);
  const fit = (e.ajuste || 'llenar') === 'entera' ? 'contain' : 'cover';
  // Espejado: el mismo escalado con signo negativo en el eje que se invierte.
  const sx = (e.fh ? -k : +k).toFixed(3), sy = (e.fv ? -k : +k).toFixed(3);
  return `width:100%;height:100%;max-width:none;max-height:none;object-fit:${fit};`
    + `object-position:${foco};transform:scale(${sx},${sy});transform-origin:${foco}`;
}

/* Todas las fotos del banco, para las galerías que no van atadas a un SKU
   (las portadas). */
const todasLasFotos = () => [...estado.banco.values()];

/* Cada SVG trae su propio aire lateral, así que con una separación pareja en
   CSS los huecos se ven distintos. Hay que recortar al ancho real, y "real"
   es la TINTA: `getBBox()` devuelve el contorno geométrico e ignora el grosor
   del trazo, que en estos íconos no es el mismo —los marcos de UGR e IP son
   filetes finos, los de las marcas son macizos—. Por eso se rasteriza cada
   ícono una vez y se busca la primera y la última columna con pintura. */
const TINTA = new Map();

/* Le saca a cada ícono el aire lateral que trae el SVG, para que la fila
   respire por la separación que decide el CSS y no por el encuadre del
   archivo. Vale para los chips de la ficha y para las marcas del encabezado
   de la lista, que siguen el mismo criterio. */
function recortarIconos(cont) {
  cont.querySelectorAll('.chip,.lp-marca').forEach(chip => {
    const svg = chip.querySelector('svg');
    if (!svg) return;
    const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
    if (vb.length !== 4) return;
    const t = TINTA.get(chip.dataset.fam + '/' + chip.dataset.svg);
    if (t) {
      svg.setAttribute('viewBox', `${t.x} ${vb[1]} ${t.w} ${vb[3]}`);
      return;
    }
    let bb;                                    // respaldo si no se pudo medir
    try { bb = svg.getBBox(); } catch (e) { return; }
    if (!bb || !bb.width) return;
    svg.setAttribute('viewBox', `${bb.x - 1.2} ${vb[1]} ${bb.width + 2.4} ${vb[3]}`);
  });
}

/* El dibujo técnico de la plantilla A crece hasta donde llegue el aire que
   deja el contenido de arriba. No se puede fijar un alto para todas: Pocket
   III llena la hoja y no sobra nada, mientras que una ficha de una sola
   versión deja medio cuerpo de hoja libre. Así que se mide hoja por hoja y
   cada dibujo se queda con lo que hay, sin apretar lo de arriba.

   El tope existe para que en las fichas más vacías el dibujo no quede
   desproporcionado contra el resto de la página. */
const DIB_MIN = 150, DIB_MAX = 260, DIB_AIRE = 14;

function agrandarDibujos(cont) {
  cont.querySelectorAll('.hoja.pA').forEach(h => {
    const medio = h.querySelector('.medio');
    const abajo = h.querySelector('.abajo');
    const dib = h.querySelector('.dibujo');
    if (!medio || !abajo || !dib) return;
    dib.style.height = '';
    const alto0 = h.getBoundingClientRect().height;
    if (!alto0) return;                       // hoja fuera de la vista
    const k = alto0 / 841.89;                 // px por pt, con el zoom incluido
    const hueco = (abajo.getBoundingClientRect().top
                   - medio.getBoundingClientRect().bottom) / k;
    const alto = Math.min(DIB_MAX, DIB_MIN + Math.max(0, hueco - DIB_AIRE));
    if (alto > DIB_MIN + 1) dib.style.height = alto.toFixed(1) + 'pt';
  });
}

/* No todos los productos de una hoja tienen la misma cantidad de datos
   propios, así que sus tablas terminan a distinta altura y el filete que las
   separa de los SKU queda escalonado. Se iguala al alto de la tabla más larga
   de cada hoja, y los filetes caen todos en la misma línea. */
function alinearFiletes(cont) {
  cont.querySelectorAll('.hoja').forEach(hoja => {
    const datos = [...hoja.querySelectorAll('.col > .datos')];
    if (datos.length < 2) return;
    datos.forEach(d => { d.style.minHeight = ''; });
    const alto = Math.max(...datos.map(d => d.offsetHeight));
    datos.forEach(d => { d.style.minHeight = alto + 'px'; });
  });
}

/* ── escala para que la hoja entre en pantalla ───────────────────── */
/* zoom (no transform) para que el alto de la página acompañe la escala */
function escalar() {
  const lienzo = $('#lienzo');
  const hojas = lienzo.querySelectorAll('.hoja');
  if (!hojas.length) return;
  hojas.forEach(h => { h.style.zoom = ''; });
  const disponible = lienzo.clientWidth - 40;
  if (disponible <= 0) return;          // panel oculto o ventana minimizada
  const k = Math.min(1, disponible / hojas[0].offsetWidth);
  hojas.forEach(h => { h.style.zoom = String(k); });
}

/* ── arranque ────────────────────────────────────────────────────── */

/* El banco se siembra al cargar: exportar desde el menú no pasa por ninguna
   vista y sin esto la lista saldría con las cajas de fotos vacías. */
sembrarDrive();

window.BANCO = { escalar, recortarIconos, alinearFiletes, agrandarDibujos, delBanco,
         fotosDeSkus, fotoAMano, estado, estiloEncuadre, todasLasFotos };
})();
