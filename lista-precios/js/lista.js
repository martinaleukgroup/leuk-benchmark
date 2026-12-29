/* ═══════════════════════════════════════════════════════════════════
   Leuk · Lista de precios — la hoja de productos
   Es la hoja que en el catálogo ocupa la ficha técnica, pero mucho más
   simple: sin dibujo técnico y sin descripción. Cada producto lleva sus
   fotos por color, sus botones, y una tabla con una fila por SKU.

   La geometría está medida sobre la plantilla 17ª que pasó el equipo
   (A4 595,28 × 841,89 pt, márgenes 44,1 pt).

   Los bloques no tienen alto fijo: lo alto que sea la tabla o la grilla de
   fotos —lo que mande— define el bloque, y las hojas se llenan con lo que
   entra. Así que se miden y se reparten, igual que el índice.
   ═══════════════════════════════════════════════════════════════════ */
window.LISTA = (() => {
'use strict';

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ── medidas de la plantilla ──────────────────────────────────────── */
const M = 44.1;                      // margen izquierdo; el derecho cierra en 551,8
const ANCHO = 595.28;
// El isologo se cuelga del margen derecho en vez de apoyarse en una x fija:
// así cerrar por la derecha no depende de acertarle al ancho que le da la
// altura. Antes se pasaba del margen unos 17 pt.
const LOGO = { y: 44.5, alto: 14.1 };
const MIGAS_Y = 43.3;
const TOPE = 107.3;                  // tope del nombre del primer producto
const FONDO = 62;                    // aire de abajo, arriba del pie
const UTIL = 841.89 - TOPE - FONDO;

/* La columna de fotos: cajas cuadradas de 80,3 pt, hasta dos por fila. No se
   achican con la tabla —Galactic tiene cuatro fotos y una tabla de cuatro
   renglones, y las cajas siguen cuadradas—: el bloque crece por donde haga
   falta. */
/* Plantilla V2: una sola columna de fotos cuadradas, apiladas. La tabla se
   queda con el ancho que antes ocupaba la segunda columna. */
/* Fotos apaisadas 3:2 (como la maqueta V2), mínimo dos por producto. */
const FOTO = { ancho: 88, alto: 58.7, gap: 5.8, cols: 1 };
const COL_FOTOS = FOTO.ancho;
// Accesorios: van de a dos por renglón, con una foto más chica y cuadrada.
const FOTO_ACC = { ancho: 62, alto: 62 };
const PIE_Y = 795.8, HOME_Y = 812;

const pt = n => Number(n).toFixed(2) + 'pt';

/* Cómo se abrevia cada columna en el encabezado. Lo que no está acá va con
   su nombre completo. */
const ABREVIA = {
  'Potencia': 'W',
  'Alimentación': 'Vac',
  'Ángulo de apertura': 'Ang°',
  'Flujo lumínico': 'Lm',
  'Eficacia lumínica': 'Lm/W',
  'Temperatura color': 'Temp. color',
  'TW': 'TW',
  'Índice de reproducción cromatica': 'CRI',
  'Factor de potencia': 'FP',
  'Vida útil': 'Vida',
};
const abrevia = c => ABREVIA[c] || c;

/* ── las fotos ────────────────────────────────────────────────────── */
/* Una caja por color: en fila hasta dos, y de tres para arriba en dos
   columnas. Con cuatro queda la grilla de dos por dos de Galactic. */
/* Un producto de una sola fotografía deja su caja contra la tabla, no contra
   el margen: así el aire entre la foto y la tabla es el mismo tenga una foto
   o cuatro. Lo hace el `margin-left:auto` de `.lp-fotos`. */
function fotosHTML(b) {
  const fotos = b.fotos || [];
  const n = Math.max(1, fotos.length);
  const cols = Math.min(FOTO.cols, n);
  // Los SKU de la tabla de al lado son los que la caja ofrece cuando se la
  // toca para cambiar la foto a mano.
  const skus = (b.filas || []).map(x => x.sku).filter(Boolean).join(',');
  const F = window.BANCO;
  const P = window.PLANTILLA;
  // Un producto se puede dejar con una sola foto a mano (botón «−» junto a
  // las fotos); el «+» la devuelve. Los accesorios van siempre con una.
  const claveB = (b.ficha || '') + '|' + (b.producto || b.nombre);
  // Sin marca a mano, un producto con una sola foto (del banco o elegida a
  // mano) va con una sola caja; el botón −/+ deja la marca y manda.
  const claveCaja = i => 'lp|' + (b.ficha || '') + '|' + (b.producto || b.nombre) + '|' + i;
  const reales = fotos.filter((f, i) => f || (F && F.fotoAMano && F.fotoAMano(claveCaja(i)))).length;
  const marca = P && P.unaFoto ? P.unaFoto(claveB) : undefined;
  const sola = !b.accesorio && (marca === undefined ? reales <= 1 : marca);
  const minimo = (b.accesorio || sola) ? 1 : 2;     // accesorios: una foto
  const T = b.accesorio ? FOTO_ACC : FOTO;
  const lista = sola ? fotos.slice(0, 1) : fotos;
  const boton = b.accesorio ? '' : '<button type="button" class="lp-unafoto" data-bloque="'
    + esc(claveB) + '" data-sola="' + (sola ? '1' : '0') + '" title="' + (sola ? 'Volver a mostrar la segunda foto' : 'Dejar una sola foto')
    + '">' + (sola ? '+' : '−') + '</button>';
  return '<div class="lp-fotos" data-min="' + minimo + '" style="gap:' + pt(FOTO.gap)
    + ';width:' + pt(T.ancho) + '">'
    + lista.map((f, i) => {
        const clave = 'lp|' + (b.ficha || '') + '|' + (b.producto || b.nombre) + '|' + i;
        const aMano = F && F.fotoAMano ? F.fotoAMano(clave) : '';
        const src = aMano || f;
        const estilo = F && F.estiloEncuadre ? F.estiloEncuadre(clave) : '';
        return '<div class="lp-foto" data-clave="' + esc(clave) + '"'
          + (skus ? ' data-skus="' + esc(skus) + '"' : '')
          + ' style="width:' + pt(T.ancho) + ';height:' + pt(T.alto) + '">'
          + (src ? '<img src="' + esc(src) + '" alt=""' + (estilo ? ' style="' + estilo + '"' : '') + '>'
               : '<span>Foto producto</span>')
          + (i === 0 && b.piedra ? texturaHTML(b, lista, skus) : '')
          + '</div>';
      }).join('')
    + boton
    + '</div>';
}

/* El circulito de textura de los productos de piedra (nov 2026). Es un zoom
   de una foto del mismo producto: por defecto la segunda caja (la de
   contexto), o la primera si es la única. Se toca para elegir otra foto y
   ajustar el zoom y el corrimiento, como cualquier caja de la lista. */
const ZOOM_TEXTURA = 'width:100%;height:100%;max-width:none;max-height:none;object-fit:cover;'
  + 'object-position:50% 50%;transform:scale(2.6);transform-origin:50% 50%';
/* Dic 2026 · el círculo de materialidad usa las muestras de la carpeta
   «Materialidad» del Drive (una por material y color), no fotos de producto.
   La clave es nueva (tm|): los encuadres hechos sobre las fotos viejas no se
   arrastran. Si se elige otra a mano, manda esa. */
const TX = id => 'https://lh3.googleusercontent.com/d/' + id + '=w1600';
const TX_ALABASTRO = TX('18k_6g6xXikAjozY5LAgdUy14adznLxSb');
const TEXTURA_FOTO = {
  'pin': TX('1gwBZv0SW5SYt6sVT7QKmC9y5b4pAOwkV'),          // Travertino negro
  'petra-line': TX('1FUF5-uxa4MJsXz_lntwJ3O8LI36gUbHF'),   // Travertino Beige
  'dot': TX('1WM8qbGiVnFmTeJWn-cMjTh7fjaWGkjHw'),          // Travertino y Piedra
  'koko': TX('1ahqj0MizhKCggxRO9tmDKvHpxyxU4cb5'),         // Mármol
  'aura': TX_ALABASTRO, 'orbis': TX_ALABASTRO, 'rise': TX_ALABASTRO,
  'drop': TX_ALABASTRO, 'nodo': TX_ALABASTRO,
};
function texturaHTML(b, fotos, skus) {
  const F = window.BANCO;
  const clave = 'tm|' + (b.ficha || '') + '|' + (b.producto || b.nombre);
  const aMano = F && F.fotoAMano ? F.fotoAMano(clave) : '';
  const base = aMano || TEXTURA_FOTO[b.ficha] || (b.fotos || [])[1] || (b.fotos || [])[0] || '';
  if (!base) return '';
  const estilo = (F && F.estiloEncuadre ? F.estiloEncuadre(clave) : '') || ZOOM_TEXTURA;
  return '<div class="lp-textura"><b class="lp-tx-rot">' + esc(b.piedra) + ' *</b>'
    + '<svg class="lp-tx-flecha" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1.5 L7.2 7.4 M7.4 4.6 L7.4 7.6 L4.4 7.6"'
    + ' fill="none" stroke="#000" stroke-width=".9"/></svg>'
    + '<div class="lp-foto lp-tx-circ" data-clave="' + esc(clave) + '"'
    + (skus ? ' data-skus="' + esc(skus) + '"' : '') + '>'
    + '<img src="' + esc(base) + '" alt="" style="' + estilo + '"></div></div>';
}

/* ── la tabla ─────────────────────────────────────────────────────── */
/* El círculo de color abre cada renglón, con los mismos dibujos que usan las
   versiones de color en el catálogo. */
/* Dic 2026: en alabastro el «natural» es el tono de la piedra, no un gris de
   metal sin pintar: esos SKU usan el círculo beige. El nombre sigue siendo
   «Natural». */
const ICONO_COLOR_SKU = { '7508': 'Natural Alabastro',
  // Koko: base oscura y piedra clara, mismo ícono que el Drop.
  '7509': 'Natural y Madera' };
function colorHTML(nombre, sku) {
  const banco = (window.ICONOS || {}).COLOR || {};
  const icono = (sku && ICONO_COLOR_SKU[String(sku)]) || nombre;
  const svg = nombre && banco[icono];
  return svg ? '<span class="lp-color" title="' + esc(nombre) + '">' + svg + '</span>' : '';
}

/* Plantilla V2: el SKU abre la fila, seguido del círculo de color y, si es
   nuevo, la etiqueta NUEVO; después el nombre. Un dato que falta en un SKU
   va con raya, nunca vacío. */
function tablaHTML(b, moneda) {
  // Una columna sin ningún dato en todo el bloque no se muestra (nov 2026):
  // su ancho lo reparte ajustar() entre las que quedan.
  const vacio = v => { const t = String(v == null ? '' : v).trim(); return !t || /^[-–—]$/.test(t); };
  const vivas = (b.columnas || []).map((_, k) => (b.filas || []).some(f => !vacio((f.valores || [])[k])));
  const cols = b.columnas.filter((_, k) => vivas[k]);
  b = Object.assign({}, b, { filas: (b.filas || []).map(f =>
    Object.assign({}, f, { valores: (f.valores || []).filter((_, k) => vivas[k]) })) });
  // Accesorios: sin columna de nombre (el título ya lo dice) y el NUEVO va
  // solo en el título, no en los renglones.
  const acc = !!b.accesorio;
  const enc = '<tr><th class="sku">SKU</th>' + (acc ? '' : '<th class="nom">Nombre</th>')
    // Accesorios: la primera columna después del SKU va a la izquierda,
    // como el «Nombre» de las tablas comunes, para seguir la misma grilla.
    + cols.map((c, k) => '<th' + (acc && k === 0 ? ' class="izq"' : '') + '>' + esc(abrevia(c)) + '</th>').join('')
    + '<th class="precio">Precio<br>' + esc(moneda) + '</th></tr>';

  const filas = b.filas.map(f =>
    '<tr><td class="sku">' + esc(f.sku) + colorHTML(f.color, f.sku)
    + (!acc && f.estado === 'nuevo' ? tagHTML('lp-etiqueta', 'NUEVO') : '') + '</td>'
    + (acc ? '' : '<td class="nom">' + esc(f.nombre) + '</td>')
    + f.valores.map((v, k) => '<td' + (acc && k === 0 ? ' class="izq"' : '') + '>' + esc(v || '—') + '</td>').join('')
    + '<td class="precio">' + esc(f.precio) + '</td></tr>').join('');

  return '<table class="lp-tabla">'
    + '<thead>' + enc + '</thead><tbody>' + filas + '</tbody></table>';
}

/* ── los botones ──────────────────────────────────────────────────── */
/* A la derecha del nombre van los años de garantía y dos vínculos de verdad,
   que en el PDF exportado quedan cliqueables: la ficha técnica del producto y
   sus fotos en alta. Los dos apuntan a una carpeta del Drive y no a un
   archivo, porque valen para todas las versiones del producto: no hay una
   ficha que diga «Forte 12W NG», hay una carpeta «Ficha Técnica» adentro de
   «Forte», y con las fotos pasa lo mismo.

   Un botón sin destino no se dibuja. No todos los productos tienen ficha
   —los accesorios, los rieles y las uniones no suelen tener— y ahí el ícono
   sería un botón muerto. Fotos tienen que tener todos: si falta alguno, el
   build lo avisa por nombre, porque es un error de carga en el Drive y no una
   decisión de diseño. */
/* Dic 2026: manuales de instalación publicados en Contenido clientes. */
const MANUAL_DRIVE = {
  '7626': 'https://drive.google.com/drive/folders/1nqrTKeNdKu_0TgfLofP4MFJzFBHbWIuH',
  '7627': 'https://drive.google.com/drive/folders/1nqrTKeNdKu_0TgfLofP4MFJzFBHbWIuH',
};
function carpetaDrive(b, mapa) {
  const m = mapa === 'manualDrive' ? MANUAL_DRIVE : ((window.CATALOGO || {})[mapa] || {});
  // Alcanza con el primer SKU del bloque que tenga carpeta: todos los de un
  // bloque son versiones del mismo producto y comparten las dos.
  const fila = (b.filas || []).find(f => m[String(f.sku)]);
  return fila ? m[String(fila.sku)] : '';
}

/* Nov 2026: botones con destino corregido a mano. Un valor null saca el
   botón; un id de carpeta lo reemplaza. */
const DRIVE_CARPETA = id => 'https://drive.google.com/drive/folders/' + id;
const FOTOS_POCKET = {
  'iii': '12BJkqTx6kErza_x-AaFdmbJ7--RNjwZo', 'iv': '1W7u0FQpaYbQhOEFPS6Ebpocf5fG1G5Lu',
  'vi': '1yF-VECGNBojf2n4uh65NpTTeqSspPoFq', 'xii': '1gCtbkPVImO48CtnBElZdRPMfaoTzaJ7t',
  'iv-ap': '1U8mySud-Km9b1UjR-NliiA-ARL4Uasd4', 'vi-ap': '1-OqF3-u9izatWPXbt2pkqTJZuwKRa9_H',
  'xii-ap': '1YGypm-7EVCo3_oB7DjuuGAHYESx7_PAq',
};
const FOTOS_MINI_POCKET = { 'VI': '1TNGIqyViWBeAHdU-QkYe-qE9jGQFE0yw', 'XII': '1mUWn2xejxNe03zDsogbs5drI0v9ensjR' };
const BOTONES = {
  'cabezal-accesorios|EMBUTIDO CABEZAL': { 'fotos': '1WMjScoSAoo_RcKS3QvXN5e9hOFohCxTk' },
  'cabezal-accesorios|APLIQUE CABEZAL': { 'fotos': '1WMjScoSAoo_RcKS3QvXN5e9hOFohCxTk' },
  'city|KIT SUSPENSION 3 TENSORES + ALIMENTACIÓN': { 'Ficha Técnica': null },
  'york|KIT SUSPENSIÓN SINTRA/YORK': { 'Ficha Técnica': null, 'Archivo LDT': null, 'Archivo CAD': null,
    'fotos': '1N8qtOvBoZofSLAvuz7lwtCXd7-x-TV-n' },
};
function botonesDe(b) {
  const o = Object.assign({}, BOTONES[(b.ficha || '') + '|' + (b.producto || b.nombre)] || {});
  // Pocket: las fotos van a la carpeta general del modelo, sin importar
  // color, temperatura, control ni si es 2CCT o de Stock final.
  const p = /^pocket-(iii|iv|vi|xii)(-triac|-ap)?$/.exec(b.ficha || '');
  if (p && FOTOS_POCKET[p[1] + (p[2] === '-ap' ? '-ap' : '')]) o['fotos'] = FOTOS_POCKET[p[1] + (p[2] === '-ap' ? '-ap' : '')];
  if (b.ficha === 'mini-pocket') {
    const m = /\b(VI|XII)\b/i.exec(b.producto || b.nombre || '');
    if (m) o['fotos'] = FOTOS_MINI_POCKET[m[1].toUpperCase()];
  }
  return o;
}

function marcasHTML(b) {
  const excepciones = botonesDe(b);
  const banco = window.ICONOS || {};
  const gar = b.garantia && (banco.Garantia || {})[b.garantia];
  const marcas = [];
  // Llevan familia y nombre como los chips del catálogo: con eso
  // `recortarIconos` les saca el aire lateral que trae el SVG y los tres
  // quedan con la misma separación óptica que en la ficha técnica.
  if (gar) marcas.push('<i class="lp-marca" data-fam="Garantia" data-svg="'
    + esc(b.garantia) + '">' + gar + '</i>');
  // Plantilla V2: IP y UGR volvieron a la tabla. Se suman LDT y CAD, con sus
  // íconos de siempre; cada botón lleva a la carpeta del producto en el Drive
  // y sale solo si el producto tiene ese archivo cargado en el HUB.
  [['Ficha Técnica', 'fichasDrive'], ['Manual de Instalación', 'manualDrive'], ['Archivo LDT', 'ldtDrive'],
   ['Archivo CAD', 'cadDrive'], ['fotos', 'fotosDrive']].forEach(par => {
    const svg = (banco.Botones || {})[par[0]];
    let url = Object.prototype.hasOwnProperty.call(excepciones, par[0])
      ? (excepciones[par[0]] ? DRIVE_CARPETA(excepciones[par[0]]) : '')
      : carpetaDrive(b, par[1]);
    if (!svg || !url) return;
    Object.keys(LINK_PUBLICO).forEach(k => { if (url.indexOf(k) >= 0) url = url.split(k).join(LINK_PUBLICO[k]); });
    if (LINK_QUITAR.some(k => url.indexOf(k) >= 0)) return;
    marcas.push('<a class="lp-marca" data-fam="Botones" data-svg="'
      + esc(par[0]) + '" href="' + esc(url) + '" target="_blank"'
      + ' rel="noopener">' + svg + '</a>');
  });
  return marcas.length ? '<div class="lp-marcas">' + marcas.join('') + '</div>' : '';
}

/* La leyenda del pie de tabla y el botón que la agrega. El botón es una
   herramienta de trabajo: vive fuera del margen de la tabla y no se imprime. */
function leyendaHTML(b) {
  const P = window.PLANTILLA;
  const NOTA_KIT = window.NOTA_KIT || '', NOTA_KIT_VIEJA = window.NOTA_KIT_VIEJA || '';
  const clave = 'ley|' + (b.ficha || '') + '|' + (b.producto || b.nombre) + (b.leySufijo || '');
  let guardada = P && P.leyenda ? P.leyenda(clave) : undefined;
  // Dic 2026: las frases aprobadas del Maestro (columna AZ) se ven aunque la
  // leyenda se haya editado o borrado a mano antes de aprobarlas.
  if (guardada !== undefined && window.NOTAS_AZ) {
    const az = [];
    (b.fotosDe || []).forEach(k => (window.NOTAS_AZ[String(k)] || []).forEach(t => {
      if (String(guardada).indexOf(t) < 0 && az.indexOf(t) < 0) az.push(t);
    }));
    if (az.length) guardada = [String(guardada).trim()].concat(az).filter(Boolean).join('\n');
  }
  const fija = b.notaFija || '';
  // Una leyenda guardada con la nota vieja de emergencia toma la nueva.
  if (NOTA_KIT && guardada !== undefined && fija.indexOf(NOTA_KIT) >= 0
      && String(guardada).indexOf(NOTA_KIT_VIEJA) >= 0) {
    guardada = String(guardada).split(NOTA_KIT_VIEJA).join(NOTA_KIT);
  }
  let texto0 = guardada === undefined ? fija : guardada;
  // Nov 2026: la leyenda vieja de piedra (si quedó guardada a mano) la
  // reemplaza la nueva, que va aparte.
  const VIEJA = window.NOTA_PIEDRA_VIEJA || '';
  if (VIEJA) texto0 = String(texto0 || '').split('\n').filter(l => l.trim() !== VIEJA).join('\n').trim();
  /* Nov 2026: el aviso del kit de emergencia no es una nota más. Va siempre
     último, aparte, en DIN Condensed de 8 pt; arriba quedan las notas y los
     botones que llevan a la otra versión del producto. */
  const sinKit = t => !NOTA_KIT ? String(t || '')
    : String(t || '').split('\n').filter(l => l.trim() !== NOTA_KIT).join('\n').trim();
  const conKit = !!NOTA_KIT && (String(fija).indexOf(NOTA_KIT) >= 0 || String(texto0).indexOf(NOTA_KIT) >= 0);
  const fijaN = sinKit(fija), texto = sinKit(texto0);
  // Las automáticas (medidas, temperatura de Cielo) salen de la planilla y
  // no se editan acá; la de abajo es la fija de la familia o la escrita a mano.
  const auto = (b.notas || []).map(t => '<div class="lp-leyenda auto">' + esc(t) + '</div>').join('');
  const enlaces = (b.enlaces || []).map(e => '<div class="lp-leyenda lp-enlace">' + esc(e.antes)
    + '<a class="lp-ir" href="#' + esc(e.ancla) + '">click aquí</a>' + esc(e.despues || '') + '</div>').join('');
  return '<div class="lp-pie-tabla">' + auto
    + (b.notaPiedra ? '<div class="lp-leyenda auto sutil">' + esc(b.notaPiedra) + '</div>' : '')
    + (texto ? '<div class="lp-leyenda" contenteditable="true" spellcheck="false" data-ley="'
        + esc(clave) + '" data-fija="' + esc(fijaN) + '">' + esc(texto) + '</div>' : '')
    + enlaces
    + (b.notaPotencia ? '<div class="lp-leyenda auto sutil">' + esc(b.notaPotencia) + '</div>' : '')
    + (conKit ? '<div class="lp-leyenda sutil">' + esc(NOTA_KIT) + '</div>' : '')
    + '<button type="button" class="lp-mas" data-ley="' + esc(clave) + '" data-fija="'
    + esc(fijaN) + '" title="'
    + (texto ? 'Editar la leyenda' : 'Agregar una leyenda al pie de la tabla') + '">+</button>'
    + '</div>';
}

/* La franja de íconos debajo del título: lo que se repite en todo el bloque
   (medidas, material, control) y los avisos de temperatura y lámpara. */
const ICONO_FRANJA = (() => {
  const g = d => '<svg viewBox="0 0 16 16" aria-hidden="true"><g fill="none" stroke="currentColor"'
    + ' stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">' + d + '</g></svg>';
  const rayos = [0, 45, 90, 135, 180, 225, 270, 315].map(a => {
    const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return '<path d="M' + (8 + 4.6 * c).toFixed(2) + ' ' + (8 + 4.6 * s).toFixed(2)
      + 'L' + (8 + 6.4 * c).toFixed(2) + ' ' + (8 + 6.4 * s).toFixed(2) + '"/>';
  }).join('');
  return {
    medidas: g('<g transform="rotate(-45 8 8)"><rect x="1" y="5.4" width="14" height="5.2" rx=".6"/>'
      + '<path d="M3.8 5.4v1.8M6.4 5.4v2.8M9 5.4v1.8M11.6 5.4v2.8"/></g>'),
    material: g('<path d="M8 1.8l5.6 3.1v6.2L8 14.2l-5.6-3.1V4.9z"/><path d="M2.4 4.9L8 8l5.6-3.1M8 8v6.2"/>'),
    control: g('<path d="M8 1.9v5.6"/><path d="M4.7 4.1a5.3 5.3 0 1 0 6.6 0"/>'),
    lampara: g('<path d="M5.7 11.3c0-1.7-2-2.6-2-5.1A4.3 4.3 0 0 1 8 1.9a4.3 4.3 0 0 1 4.3 4.3c0 2.5-2 3.4-2 5.1z"/>'
      + '<path d="M5.9 13.1h4.2M6.6 14.7h2.8"/>'),
    temperatura: g('<circle cx="8" cy="8" r="2.7"/>' + rayos),
    tw: g('<path d="M1.6 12.2a6.4 6.4 0 0 1 12.8 0"/><path d="M4.3 12.2a3.7 3.7 0 0 1 7.4 0"/>'
      + '<path d="M7 12.2a1 1 0 0 1 2 0"/>'),
  };
})();
function franjaHTML(b) {
  const items = b.franja || [];
  if (!items.length) return '';
  return '<div class="lp-franja">' + items.map(x =>
    '<span class="lp-fr">' + (ICONO_FRANJA[x.icono] || '')
    + '<b>' + esc(x.rotulo) + '</b>' + esc(x.valor) + '</span>').join('') + '</div>';
}

/* Dic 2026 · los carteles (NUEVO, STOCK FINAL, la etiqueta de la tabla y los
   rótulos con borde) llevan la caja y la letra dibujadas juntas en un SVG. Con
   texto HTML, Chrome acomoda la letra al píxel según dónde cae el cartel en la
   hoja y quedaba más arriba o más abajo de un cartel a otro. El <i> oculto da
   el ancho; el SVG centra la mayúscula en los dos sentidos. */
function tagHTML(clase, texto, etiqueta) {
  const t = etiqueta || 'span';
  return '<' + t + ' class="' + clase + ' lp-tsvg"><i>' + esc(texto) + '</i>'
    + '<svg aria-hidden="true"><rect width="100%" height="100%"/>'
    + '<text x="50%" y="50%">' + esc(texto) + '</text></svg></' + t + '>';
}
const ASA = '<svg viewBox="0 0 14 12" aria-hidden="true"><path d="M1 2h12M1 6h12M1 10h12"'
  + ' stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
// Pocket de embutir (ON/OFF y TRIAC): el título lleva «2CCT» al final.
// Solo cambia el texto visible; las claves de fotos y orden quedan iguales.
const POCKET_2CCT = /^pocket-(iii|iv|vi|xii)(-triac)?$/;
// En «Disponible hasta agotar stock» no lleva «2CCT»: esos son los Pocket
// viejos y la palabra los confunde con la colección vigente (nov 2026).
const tituloBloque = b => b.nombre + (!b.accesorio && b.cartel !== 'stock'
  && POCKET_2CCT.test(b.ficha || '') ? ' 2CCT' : '');
// Títulos que se parten en un lugar fijo (pedido de Marketing, dic 2026).
const LINK_PUBLICO = {
  '1K1bd6SKT44pmnUJLHEhdVmRUrGCEYn_h': '1etPtzNqShAJV4Ic3ene2pT2fw9Zy_pg3',   // Numa Módulo · Ficha técnica
  '1XviG_KUVDXbwPbEgda1co23Tiwx8ibdn': '1ev6UiNMByF6IUyU_Q7eLIZyj2zUEDfwf',   // Trazo · Fotos (la vieja no existe)
  // Polar: conectores lineal y flex, uniones L/T.P./T, kit unión, kit suspensión → ficha de Polar Track.
  '1WGaitkPNh1HeigHaQKRm7CwwHMeMgWAW': '1xVzxFTzOGsVig0EQlpwxtQL-X8WdIH-M',
  '1iChQVqF99qUyVkpT-2D4iDgq2zePSAy_': '1xVzxFTzOGsVig0EQlpwxtQL-X8WdIH-M',
  '15RhysEidduYWkvNo_fut09EboeYyRCDa': '1xVzxFTzOGsVig0EQlpwxtQL-X8WdIH-M',
  '1Sn6168HWSdaGSsSVuOj_Vb3wOy6GI6P-': '1xVzxFTzOGsVig0EQlpwxtQL-X8WdIH-M',
  // Terra: base, nodo, unión L, unión lineal → ficha de Terra Track.
  '1GqaZUhbA4QLCIEoe9BuWxhElw3dvnSBO': '1O_mXEtFgWY-6MFEv-MOOiiND6B_UD9Fp',
  '1c4z2Jlon433aeo5VNvlZ6iHgJzf7iGzM': '1O_mXEtFgWY-6MFEv-MOOiiND6B_UD9Fp',
  '1dG5b80diHD3rMp1chOBNtOLMyLvJBNUu': '1O_mXEtFgWY-6MFEv-MOOiiND6B_UD9Fp',
  '1R5Q6Yx9qq8mbmRwfB03_gItiz1iZAO7V': '1O_mXEtFgWY-6MFEv-MOOiiND6B_UD9Fp',
};
// Carpetas privadas y vacías: el botón no sale (accesorios Polar y Terra).
const LINK_QUITAR = ['1l5W9EcmnpVoAaJM-xxxk4Tf7xxXVb4Sl', '1CYXax25jCZRx3PEcPcBwuCyoLi9_fJGE',
  '1R5Q6Yx9qq8mbmRwfB03_gItiz1iZAO7V', '1dG5b80diHD3rMp1chOBNtOLMyLvJBNUu', '1c4z2Jlon433aeo5VNvlZ6iHgJzf7iGzM',
  '1GqaZUhbA4QLCIEoe9BuWxhElw3dvnSBO', '1Sn6168HWSdaGSsSVuOj_Vb3wOy6GI6P-', '15RhysEidduYWkvNo_fut09EboeYyRCDa',
  '1laiMs-xLh3pPnMPYkVsuN7ay_K98mqhX', '1iChQVqF99qUyVkpT-2D4iDgq2zePSAy_', '1WGaitkPNh1HeigHaQKRm7CwwHMeMgWAW'];
const CORTE_TITULO = { 'ADAPTADOR HEMBRA 1EF II': ['ADAPTADOR', 'HEMBRA 1EF II'] };
function bloqueHTML(b, opts) {
  return '<div class="lp-bloque' + (b.accesorio ? ' acc' : '') + '"'
    + (b.ancla ? ' id="' + esc(b.ancla) + '"' : '')
    + (b.claveOrden ? ' data-clave="' + esc(b.claveOrden) + '"' : '') + '>'
    + (b.claveOrden ? '<div class="lp-asa" draggable="true" title="Arrastrar para mover el producto">'
        + ASA + '</div>' : '')
    + '<div class="lp-izq" style="width:' + pt(b.accesorio ? FOTO_ACC.ancho : COL_FOTOS) + '">'
    + fotosHTML(b) + '</div>'
    + '<div class="lp-der">'
    + '<div class="lp-cab"><div class="lp-nombre">' + (CORTE_TITULO[tituloBloque(b)]
        ? CORTE_TITULO[tituloBloque(b)].map(esc).join('<br>') : esc(tituloBloque(b)))
    + (b.cartel === 'nuevo' ? tagHTML('lp-cartel lp-nuevo', 'NUEVO')
      : b.cartel === 'stock' ? tagHTML('lp-cartel lp-stock', 'STOCK FINAL') : '')
    // 6 · Numa: APTO EXTERIOR · IP65 va pegado al cartel, del mismo alto.
    + (b.tagPie ? tagHTML('lp-tagv lp-tagx', b.tagPie) : '')
    + (b.tagAngulo ? tagHTML('lp-tagv lp-tagx', b.tagAngulo) : '')
    + (b.tagVertical ? tagHTML('lp-tagv', b.tagVertical) : '')
    + '</div>'
    + (b.cartelNota ? '<div class="lp-cnota"><b>' + esc(b.cartelNota[0]) + '</b>'
        + esc(b.cartelNota[1]) + '</div>' : '')
    + marcasHTML(b) + '</div>'
    + franjaHTML(b)
    + tablaHTML(b, opts.moneda || 'U$D')
    + leyendaHTML(b)
    + '</div></div>';
}

/* ── medición y ajuste ────────────────────────────────────────────── */
/* Las columnas se miden por su contenido, pero no tabla por tabla: todas las
   que comparten el mismo juego de columnas se alinean entre sí. Si cada
   producto midiera lo suyo, Berdy I y Berdy II tendrían el SKU en distinto
   lugar y la hoja se vería descuadrada.

   El sobrante se reparte en partes iguales entre todas las columnas, así la
   separación queda pareja: al sacar una columna sin datos, las que quedan se
   abren, no queda un hueco donde estaba.

   Ningún renglón se parte en dos. Si con el ancho justo no entra —un nombre
   muy largo—, se le baja el cuerpo a las tablas de ese juego hasta que entre. */
const TAM_TABLA = 9, TAM_MIN = 6.6;
const PAD = 2;                       // aire mínimo a cada lado de la celda, en pt
const PX = 0.75;                     // px -> pt

/* Plantilla V2 · grilla fija. En todas las tablas el SKU ocupa el mismo
   ancho —así el nombre arranca siempre en la misma línea— y el precio
   también, así su casilla no cambia de producto a producto. Única excepción:
   si la tabla tiene la etiqueta NUEVO, la columna del SKU se ensancha para
   que la etiqueta no pegue contra el nombre.

   Lo que se reparte es el medio: el nombre toma lo que pide, y las columnas
   técnicas se llevan el sobrante en partes iguales, así queda el mismo aire
   entre todas. Si no entran, se baja el cuerpo de esa tabla (SKU y precio
   no cambian de ancho). Sin columnas técnicas, el sobrante queda en el
   nombre. */
// El precio más ancho de la lista (Sun 120x120, «6606,72») mide 25,8 pt;
// la casilla le deja 4 pt de cada lado y es la misma para todos.
const ANCHO_SKU = 40, ANCHO_SKU_NUEVO = 70, ANCHO_PRECIO = 34;   // pt

function ajustar(m) {
  m.querySelectorAll('.lp-tabla').forEach(t => {
    t.style.fontSize = '';
    t.style.tableLayout = 'auto';
    t.style.width = 'auto';
    const ths = [...t.querySelectorAll('thead th')];
    ths.forEach(th => { th.style.width = ''; });
    const caja = t.parentElement.offsetWidth;
    if (!ths.length || !caja) { t.style.width = ''; return; }
    const px = v => v / PX;                                  // pt -> px
    const wSku = px(t.querySelector('.lp-etiqueta') ? ANCHO_SKU_NUEVO : ANCHO_SKU);
    const wPre = px(ANCHO_PRECIO);
    // Lo que pide cada columna se mide sobre el texto de sus celdas (el más
    // ancho, encabezado incluido) más el aire de los costados: el ancho
    // automático de la tabla reparte de más en las columnas largas y el
    // espacio entre columnas quedaba desparejo.
    const rng = document.createRange();
    const filas = [...t.rows];
    const nat = ths.map((th, k) => {
      let mx = 0;
      filas.forEach(tr => {
        const c = tr.cells[k];
        if (!c) return;
        rng.selectNodeContents(c);
        mx = Math.max(mx, rng.getBoundingClientRect().width);
      });
      return mx + 2 * px(PAD) + 2;
    });
    // Sin columna «Nombre» (accesorios) todo el medio es técnico.
    const conNombre = !!ths[1] && ths[1].classList.contains('nom');
    if (!conNombre) nat.splice(1, 0, 0);
    const tec = nat.slice(2, -1);
    const pide = nat[1] + tec.reduce((a, b) => a + b, 0);
    const libre = caja - wSku - wPre;
    let escala = 1;
    if (pide > libre) escala = Math.max(TAM_MIN / TAM_TABLA, libre / pide);
    const resto = Math.max(0, libre - pide * escala);
    const extra = tec.length ? resto / tec.length : 0;
    const anchos = [wSku, nat[1] * escala + (tec.length ? 0 : resto)]
      .concat(tec.map(w => w * escala + extra), [wPre]);
    t.style.width = '';
    t.style.tableLayout = 'fixed';
    if (escala < 1) t.style.fontSize = (TAM_TABLA * escala).toFixed(2) + 'pt';
    if (!conNombre) {
      // Sin nombre ni columnas técnicas (solo SKU y precio), el sobrante va
      // al SKU: el precio conserva su casilla de siempre.
      if (!tec.length) anchos[0] += anchos[1];
      anchos.splice(1, 1);
    }
    ths.forEach((th, k) => { th.style.width = (anchos[k] * PX).toFixed(2) + 'pt'; });
  });
}

/* Cuántas fotos entran: las que caben en el alto de la columna derecha
   (título, franja, tabla y nota), con mínimo dos —una cuando la tabla tiene
   un solo SKU— y máximo cuatro. Las cajas vacías a la espera de foto cuentan
   solo hasta el mínimo. */
function recortarFotos(m) {
  m.querySelectorAll('.lp-bloque').forEach(bl => {
    const col = bl.querySelector('.lp-fotos');
    const der = bl.querySelector('.lp-der');
    if (!col || !der) return;
    const cajas = [...col.querySelectorAll(':scope > .lp-foto')];
    if (!cajas.length) return;
    const minimo = +col.dataset.min || 2;
    const alto = cajas[0].offsetHeight;
    const gap = alto * FOTO.gap / FOTO.alto;
    const entran = Math.floor((der.offsetHeight + gap + 0.5) / (alto + gap));
    const reales = cajas.filter(c => c.querySelector('img')).length;
    const quiero = minimo === 1 ? 1 : Math.max(2, Math.min(4, entran));
    const n = Math.max(minimo, Math.min(quiero, Math.max(reales, minimo)));
    cajas.slice(n).forEach(c => c.remove());
  });
}

/* Nov 2026: si el cartel (NUEVO, STOCK FINAL) no entra en el renglón del
   nombre, baja a la franja de medidas, material y control, primero a la
   izquierda. El nombre no cambia de lugar ni de tamaño. */
function moverCarteles(m) {
  m.querySelectorAll('.lp-nombre').forEach(n => {
    const cs = [...n.querySelectorAll('.lp-cartel,.lp-tagx')];
    if (!cs.length) return;
    const cab = n.closest('.lp-cab');
    // Accesorios (dic 2026): el nombre se parte en dos renglones parejos al
    // lado de los íconos. Los carteles de texto van siempre a su fila;
    // NUEVO se queda al final del título solo si no le agrega un renglón.
    if (n.closest('.lp-bloque.acc')) {
      const fila = document.createElement('div');
      fila.className = 'lp-carteles';
      const nuevo = cs.filter(c => c.classList.contains('lp-cartel'));
      cs.filter(c => !c.classList.contains('lp-cartel')).forEach(c => { c.classList.add('en-fila'); fila.appendChild(c); });
      nuevo.forEach(c => {
        const con = n.getBoundingClientRect().height;
        c.remove();
        const sin = n.getBoundingClientRect().height;
        if (con > sin + 0.5) { c.classList.add('en-fila'); fila.insertBefore(c, fila.firstChild); }
        else n.appendChild(c);
      });
      if (fila.children.length) cab.after(fila);
      return;
    }
    // Dic 2026: el nombre no se achica (si se achica aunque sea una fracción
    // de punto, el cartel salta de renglón); la nota de al lado es la que
    // cede. Si aun así no entran nombre, cartel e íconos, los carteles bajan
    // juntos a un renglón propio, antes de medidas, material y control.
    n.classList.add('fijo');
    const cabe = () => {
      const kids = [...cab.children];
      const gap = parseFloat(getComputedStyle(cab).columnGap) || 0;
      const suma = kids.reduce((t, k) => t + k.getBoundingClientRect().width, 0) + gap * (kids.length - 1);
      return suma <= cab.getBoundingClientRect().width + 0.5;
    };
    if (cabe()) return;
    n.classList.remove('fijo');
    const fila = document.createElement('div');
    fila.className = 'lp-carteles';
    cs.forEach(c => { c.classList.add('en-fila'); fila.appendChild(c); });
    // Sin los carteles, el nombre vuelve a no achicarse si entra entero.
    n.classList.add('fijo');
    if (!cabe()) n.classList.remove('fijo');
    cab.after(fila);
  });
}

function preparar(htmls) {
  const m = document.createElement('div');
  m.className = 'lp-medidor';
  document.body.appendChild(m);
  m.innerHTML = htmls.join('');
  if (window.BANCO && BANCO.recortarIconos) BANCO.recortarIconos(m);
  moverCarteles(m);
  ajustar(m);
  recortarFotos(m);

  const hijos = m.children;
  const total = m.offsetHeight;
  const k = m.offsetWidth ? (ANCHO - 2 * M) / m.offsetWidth : 1;   // px → pt
  const altos = [], salida = [], colas = [];
  htmls.forEach((_, i) => {
    const desde = hijos[i].offsetTop;
    const hasta = i + 1 < hijos.length ? hijos[i + 1].offsetTop : total;
    altos.push((hasta - desde) * k);
    // Lo que un bloque deja debajo de sí —el aire y el filete que lo separan
    // del siguiente— no hace falta cuando es el último de la hoja.
    const cs = getComputedStyle(hijos[i]);
    const cola = (parseFloat(cs.marginBottom) || 0) + (parseFloat(cs.paddingBottom) || 0)
      + (parseFloat(cs.borderBottomWidth) || 0);
    colas.push(cola * k);
    salida.push(hijos[i].outerHTML);         // ya con el cuerpo ajustado
  });
  m.remove();
  return { html: salida, altos, colas };
}

/* ── las hojas de una sección ─────────────────────────────────────── */
/* No hay cantidad fija de productos por hoja: se llenan con lo que entra.
   Lo único que fuerza un salto es el cambio de sección, que arranca con su
   portada — de eso se ocupa quien llama. */
function paginar(bloques, altos, saltos, colas) {
  const paginas = [];
  let actual = null, y = 0;
  const nueva = () => { actual = []; paginas.push(actual); y = 0; };
  nueva();
  bloques.forEach((_, i) => {
    // Entra si cabe sin su cola: siendo el último de la hoja, el aire de
    // abajo se lo da el pie. Así no se manda a la hoja siguiente un producto
    // que entraba por unos puntos, dejando media carilla en blanco.
    const neto = altos[i] - ((colas && colas[i]) || 0);
    if (actual.length && ((saltos && saltos[i]) || y + neto > UTIL)) nueva();
    actual.push(i);
    y += altos[i];
  });
  return paginas.filter(p => p.length);
}

/* Cuántos productos caen en cada hoja. El plan del catálogo lo necesita para
   numerar antes de dibujar. */
/* Los accesorios seguidos van de a dos por renglón. Cada «unidad» es lo que
   se mide y se pagina: un producto, o un par de accesorios (si queda uno
   solo, ocupa su mitad y la otra queda vacía). */
function unidades(bloques, opts) {
  const out = [];
  for (let i = 0; i < bloques.length; i++) {
    const b = bloques[i];
    if (b.accesorio) {
      const c = bloques[i + 1] && bloques[i + 1].accesorio ? bloques[i + 1] : null;
      out.push({ bloques: c ? [b, c] : [b],
        html: '<div class="lp-par">' + bloqueHTML(b, opts)
          + (c ? bloqueHTML(c, opts) : '<div class="lp-bloque acc lp-vacio"></div>') + '</div>' });
      if (c) i++;
    } else out.push({ bloques: [b], html: bloqueHTML(b, opts) });
  }
  return out;
}

/* Saltos de hoja antes de los accesorios (nov 2026): una tanda de más de
   dos accesorios seguidos arranca hoja nueva, para no quedar pegada debajo
   de las tablas de producto, y el producto que viene después de la tanda
   también arranca hoja. Con uno o dos no se justifica una hoja casi vacía:
   siguen donde entren. */
const MIN_ACC_HOJA = 3;
function saltosAccesorios(u) {
  const acc = i => !!(u[i] && u[i].bloques[0].accesorio);
  // Cuántos accesorios tiene la tanda que contiene a la unidad i.
  const tanda = i => {
    let a = i, n = 0;
    while (acc(a - 1)) a--;
    for (let k = a; acc(k); k++) n += u[k].bloques.length;
    return n;
  };
  return u.map((x, i) => {
    if (i === 0 || acc(i) === acc(i - 1)) return false;
    // Arranca una tanda grande de accesorios: hoja nueva. Lo que sigue
    // después de la tanda aprovecha el lugar que quede (nov 2026: optimizar
    // la cantidad de hojas).
    return acc(i) ? tanda(i) >= MIN_ACC_HOJA : false;
  });
}

function repartir(bloques, opts) {
  const u = unidades(bloques, opts);
  const { html, altos, colas } = preparar(u.map(x => x.html));
  return paginar(html, altos, saltosAccesorios(u), colas).map(p => p.reduce((n, i) => n + u[i].bloques.length, 0));
}

/* La clasificación de la hoja dice solo lo que vale para todos los productos
   que están en ella. Si en una carilla conviven colgantes y apliques, la
   subfamilia se calla; si además cambia la colección, también. */
function migasDeHoja(bloques) {
  const partes = [];
  for (let i = 0; i < 4; i++) {
    const v = bloques[0].migas[i];
    if (v && bloques.every(b => b.migas[i] === v)) partes.push(v);
  }
  return partes.join(' · ');
}

/* El pie: el rótulo del documento a la izquierda, el número a la derecha y,
   centrado, el botón que vuelve al índice. El destino lo completa el armador
   cuando ya sabe en qué hoja quedó el índice. */
function pieHTML(rotulo, o) {
  o = o || {};
  const home = o.sinHome ? '' : ((window.ICONOS || {}).Botones || {}).home;
  return '<div class="lp-pie" style="top:' + pt(PIE_Y) + '">'
    + '<span>' + esc(rotulo || '') + '</span><span class="lp-nro"></span></div>'
    + (o.nota ? '<div class="lp-pie-nota" style="top:' + pt(PIE_Y - 0.3) + '">' + esc(o.nota) + '</div>' : '')
    + (home ? '<a class="lp-home" href="#" style="top:' + pt(HOME_Y) + '">'
              + home + '</a>' : '');
}

function hojasDeSeccion(sec, opts) {
  const u = unidades(sec.bloques, opts);
  const { html: bloques, altos, colas } = preparar(u.map(x => x.html));
  const paginas = paginar(bloques, altos, saltosAccesorios(u), colas).map(idx => ({
    html: idx.map(i => bloques[i]),
    migas: migasDeHoja([].concat(...idx.map(i => u[i].bloques))),
  }));

  return paginas.map(p =>
    '<div class="hoja lista">'
    + '<img class="lp-logo" src="data:image/png;base64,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" alt="Leuk Iluminación" style="right:'
    + pt(M) + ';top:' + pt(LOGO.y) + ';height:' + pt(LOGO.alto) + '">'
    + '<div class="lp-migas" style="top:' + pt(MIGAS_Y) + '">' + esc(p.migas) + '</div>'
    + '<div class="lp-cuerpo" style="left:' + pt(M) + ';right:' + pt(M)
    + ';top:' + pt(TOPE) + ';bottom:' + pt(FONDO) + '">' + p.html.join('') + '</div>'
    + pieHTML(opts.rotulo) + '</div>');
}

return { hojasDeSeccion, repartir, pieHTML, moverCarteles };
})();
