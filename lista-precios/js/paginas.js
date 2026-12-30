/* ═══════════════════════════════════════════════════════════════════
   Leuk · Catálogo — las páginas que no son fichas
   Tapa, contratapa, portada de sección, referencias e índice.

   La geometría de arranque está medida sobre el catálogo impreso (A4
   595,28 × 841,89 pt, márgenes 42,5 pt). A partir de ahí, la tapa, la
   contratapa y las portadas son componibles: cada texto y cada logo lleva
   su posición y su cuerpo en la plantilla, y la foto su encuadre.
   ═══════════════════════════════════════════════════════════════════ */
window.PAGINAS = (() => {
'use strict';

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ── medidas del impreso ──────────────────────────────────────────── */
const M = 42.5;              // margen izquierdo y derecho
const ANCHO = 595.28;
const TIT_Y = 64.7;          // tope de la caja del título grande (48 pt)
       // tope del primer rótulo de grupo (13 pt)
const PIE_Y = 815.0;   // debajo del pie propio de la ficha         // tope del pie de página (9 pt)

/* Referencias. El paso y el ancho de columna del impreso, por cantidad de
   columnas; para un armado que no exista ahí se reparte el ancho útil. */
const RF = { y0: 174.2, ico: 30, rotulo: 32.2, aire: 17 };
const PASO = { 2: 49.2, 4: 42.8 };
const pasoDe = c => PASO[c] || 45;

/* ── ayudas ───────────────────────────────────────────────────────── */
const pt = n => Number(n).toFixed(2) + 'pt';
const pc = n => Number(n).toFixed(2) + '%';

const ALINEA = { izq: 'left', centro: 'center', der: 'right' };
const TINTE = { blanco: 'brightness(0) invert(1)', negro: 'brightness(0)' };

/* Una fotografía a sangre. El encuadre son tres números: cuánto se acerca y
   sobre qué punto. El punto es el mismo para el recorte (object-position) y
   para el zoom (transform-origin), así que acercarse no corre la imagen: la
   agranda alrededor de lo que se está mirando. Y como parte de un recorte
   que ya cubre la hoja, ningún valor puede dejar un borde en blanco. */
function fotoHTML(f, leyenda) {
  if (!f || !f.src) {
    return '<div class="fondo slot"><span>' + esc(leyenda) + '</span></div>';
  }
  const foco = pc(f.x) + ' ' + pc(f.y);
  const k = Math.max(100, f.zoom || 100) / 100;
  // Espejado horizontal o vertical: el escalado con signo negativo.
  const sx = (f.fh ? -k : k).toFixed(3), sy = (f.fv ? -k : k).toFixed(3);
  return '<img class="fondo" alt="" src="' + esc(f.src) + '" style="object-position:'
    + foco + ';transform:scale(' + sx + ',' + sy
    + ');transform-origin:' + foco + '">';
}

/* Un texto suelto. Se ancla por su alineación: el que está alineado a la
   derecha crece hacia la izquierda y no se le mueve el borde.

   La caja llega siempre hasta el borde opuesto de la hoja, no hasta el punto
   de anclaje. Antes se acomodaba al contenido, y como una caja absoluta solo
   dispone del espacio que le queda a su derecha, un título anclado al margen
   derecho tenía siete centímetros de ancho y partía cada palabra en un
   renglón. Ahora el corte lo decide quien escribe, con "/". */
function cajaTexto(t) {
  const x = Number(t.x);
  const w = Number(t.ancho) > 0 ? Number(t.ancho) : 0;
  /* Con ancho puesto, la caja lo respeta y se ancla por donde alinea: es lo
     que necesita un párrafo, que en una hoja A4 no puede ocupar los 21 cm.
     Sin ancho, sigue llegando al borde opuesto, como venía. */
  if (w) {
    if (t.align === 'der') return 'right:' + pc(100 - x) + ';width:' + pc(w);
    if (t.align === 'centro') {
      return 'left:' + pc(x) + ';width:' + pc(w) + ';transform:translateX(-50%)';
    }
    return 'left:' + pc(x) + ';width:' + pc(w);
  }
  if (t.align === 'der') return 'left:0;right:' + pc(100 - x);
  if (t.align === 'centro') {
    // Caja de ancho completo corrida hasta que su centro caiga en x.
    return 'left:0;right:0;transform:translateX(' + pc(x - 50) + ')';
  }
  return 'left:' + pc(x) + ';right:0';
}

function textoHTML(t, clase) {
  if (!t || !t.texto) return '';
  const lineas = String(t.texto).split('/').map(esc).join('<br>');
  return '<div class="cap ' + (clase || '') + '" style="' + cajaTexto(t)
    + ';top:' + pc(t.y)
    + ';font-size:' + pt(t.tam)
    + ';line-height:' + pt(t.tam * (Number(t.inter) > 0 ? Number(t.inter) : 1))
    + ';font-weight:' + (t.peso || 400)
    + ';text-align:' + (ALINEA[t.align] || 'left') + '">' + lineas + '</div>';
}

/* El logo. Es una imagen que carga el equipo, así que no se le impone color:
   si solo hay un archivo y hace falta al revés, el tinte lo resuelve. */
function graficoHTML(g, clase) {
  if (!g || !g.src) return '';
  const f = TINTE[g.tinte];
  return '<img class="cap-img ' + (clase || '') + '" alt="" src="' + esc(g.src)
    + '" style="left:' + pc(g.x) + ';top:' + pc(g.y) + ';width:' + pt(g.ancho)
    + (f ? ';filter:' + f : '') + '">';
}

/* El pie es solo el número de página, centrado. La bajada con la sección que
   llevaba a la izquierda se sacó: en la ficha caía justo encima del isologo. */
function pie(nro) {
  return '<div class="pie-cat" style="top:' + pt(PIE_Y) + '">'
       + (nro == null ? '' : nro) + '</div>';
}

const extrasHTML = o => (o.extras || []).map(t => textoHTML(t)).join('');

/* ── tapa y contratapa ────────────────────────────────────────────── */
function tapa(t, nro) {
  // Tapa y contratapa van sin número de página (lista y catálogo).
  return '<div class="hoja portada sin-nro" data-tono="' + esc(t.tono || 'oscuro') + '">'
    + fotoHTML(t.foto, 'FOTOGRAFÍA DE TAPA')
    + graficoHTML(t.logo) + textoHTML(t.titulo) + extrasHTML(t)
    + '</div>';
}

function contratapa(t, nro) {
  // Tapa y contratapa van sin número de página (lista y catálogo).
  return '<div class="hoja portada sin-nro" data-tono="' + esc(t.tono || 'claro') + '">'
    + fotoHTML(t.foto, 'FOTOGRAFÍA DE CONTRATAPA')
    + graficoHTML(t.logo) + textoHTML(t.titulo) + extrasHTML(t)
    + '</div>';
}

/* ── portada de sección ───────────────────────────────────────────── */
/* Foto a sangre, el nombre de la sección y, más abajo, los tipos de pieza
   que hay adentro.

   Una diferencia con el impreso, a propósito: ahí la última miniatura se sale
   14 pt del margen derecho —la caja del dibujo es más ancha que el dibujo, y
   nadie lo nota—. Acá la fila se alinea al margen, como todo lo demás. */
function portada(seccion, o, nro) {
  /* En la lista de precios la portada es la fotografía, el título y el logo.
     Las miniaturas son del catálogo, donde anticipan qué tipos de pieza hay
     adentro; en una lista de precios no aportan. */
  // Las miniaturas y los textos extra se sacaron de las portadas (catálogo
  // y lista): quedan la fotografía, el título y el logo.
  const conMinis = false;
  const minis = conMinis
    ? (o.minis || []).filter(m => m.label || m.imagen || m.svg) : [];
  const cajas = minis.map(m => {
    // La caja la fija la fila; el dibujo de adentro tiene su propio zoom y su
    // corrimiento, porque no todos vienen del mismo tamaño ni con el mismo aire.
    const k = (m.escala == null ? 100 : m.escala) / 100;
    const mueve = (m.dx || m.dy || k !== 1)
      ? ';transform:translate(' + pt(m.dx || 0) + ',' + pt(m.dy || 0) + ') scale('
        + k.toFixed(3) + ')'
      : '';
    // El dibujo del banco va inline y hereda el color de la portada; un
    // archivo cargado a mano pisa al del banco y se pinta con el filtro.
    const arte = m.imagen
      ? '<img src="' + esc(m.imagen) + '" alt="" style="' + mueve.slice(1) + '">'
      : m.svg
        ? '<i class="p-mini-arte" style="' + mueve.slice(1) + '">' + m.svg + '</i>'
        : '<i class="slot"></i>';
    return '<div class="p-mini" style="width:' + pt(o.minisAncho || 74.4) + '">'
      + '<div class="p-mini-rot" style="font-size:' + pt(o.minisTam || 12) + '">'
      + esc(m.label) + '</div>'
      + '<div class="p-mini-dib" style="height:' + pt(o.minisAlto || 30) + '">'
      + arte + '</div></div>';
  }).join('');

  return '<div class="hoja portada" data-tono="' + esc(o.tono || 'claro') + '">'
    + fotoHTML(o.foto, 'FOTOGRAFÍA DE PORTADA')
    + graficoHTML(o.logo) + textoHTML(o.titulo)
    + (minis.length
        ? '<div class="p-minis" style="top:' + pc(o.minisY || 88.34) + '">' + cajas + '</div>'
        : '')
    + pie(nro) + '</div>';
}

/* ── referencias ──────────────────────────────────────────────────── */
/* La leyenda ya no está escrita en el programa: vive en la plantilla, en
   grupos con su título y su cantidad de columnas, y desde la app se agregan
   y se sacan filas. El dibujo de cada fila sale del banco de íconos
   (`fam`/`svg`) o de un archivo cargado a mano (`img`); sin ninguno de los
   dos, se imprime el hueco. */
function svgDe(e) {
  const banco = window.ICONOS || {};
  return (e && e.fam && ((banco[e.fam] || {})[e.svg])) || '';
}

const dibujoDe = e => e && e.img
  ? '<img src="' + esc(e.img) + '" alt="">'
  : (svgDe(e) || '<i class="slot"></i>');

/* Cuántas filas de la leyenda todavía no tienen dibujo. */
function faltanIconos(t) {
  let n = 0;
  (t.grupos || []).forEach(g => g.items.forEach(e => {
    if (e.texto && !e.img && !svgDe(e)) n++;
  }));
  return n;
}

function celdaRef(e, x, y, ancho) {
  if (!e || !e.texto) return '';
  return '<div class="d-fila" style="left:' + pt(x) + ';top:' + pt(y)
    + ';width:' + pt(ancho) + '">'
    + '<div class="d-ico" style="width:' + pt(RF.ico) + ';height:' + pt(RF.ico) + '">'
    + dibujoDe(e) + '</div>'
    + '<div class="d-txt">' + esc(e.texto) + '</div></div>';
}

function condiciones(t, nro, refs) {
  const bloques = (t.bloques || []).map(b => {
    if (b.tipo === 'titulo') {
      return '<h2 class="cv-tit">' + esc(b.texto) + '</h2>';
    }
    if (b.tipo === 'destacados') {
      return '<div class="cv-destacados">' + (b.items || []).map(x =>
        '<div class="cv-caja"><b>' + esc(x.fuerte) + '</b><span>'
        + esc(x.suave) + '</span></div>').join('') + '</div>';
    }
    if (b.tipo === 'nota') return '<div class="cv-nota">' + esc(b.texto) + '</div>';
    if (b.tipo === 'pie') return '<div class="cv-pie">' + esc(b.texto) + '</div>';
    return '<p class="cv-p">' + esc(b.texto) + '</p>';
  }).join('');

  // La leyenda de la lista va acá abajo, en el aire que deja el texto: son
  // cuatro íconos y no justifican una hoja propia.
  let ref = '';
  if (refs && (refs.grupos || []).length) {
    const g = refs.grupos[0] || {};
    const cols = Math.max(1, g.cols || 2);
    // El ancho de columna se reparte el cuerpo de la hoja y no toma el de la
    // hoja de referencias del catálogo: ahí la grilla arranca en el margen de
    // la hoja, acá adentro del cuerpo, y con aquel paso la segunda columna se
    // salía y la definición más larga quedaba cortada en vez de pasar a dos
    // renglones.
    const pitch = (ANCHO - 2 * M) / cols, paso = pasoDe(cols);
    ref = '<div class="cv-ref">'
      + '<div class="cv-ref-tit">' + esc(refs.titulo || 'REFERENCIAS') + '</div>'
      + '<div class="cv-ref-rot">' + esc(g.titulo || '') + '</div>'
      + '<div class="cv-ref-caja" style="height:'
      + pt(Math.ceil((g.items || []).length / cols) * paso) + '">'
      + (g.items || []).map((e, i) => celdaRef(
          e, (i % cols) * pitch, Math.floor(i / cols) * paso, pitch - 12)).join('')
      + '</div></div>';
  }

  // Plantilla V2: el material va con la palabra completa, así que la tabla
  // de siglas ya no sale.
  const mat = '';
  return '<div class="hoja doc cv">'
    + '<div class="cv-cuerpo" style="left:' + pt(M) + ';right:' + pt(M)
    + ';top:' + pt(TIT_Y) + ';bottom:60pt">' + bloques + ref + mat + '</div>'
    + pie(nro) + '</div>';
}

/* Hoja agregada a mano en la lista de precios: una imagen a toda la hoja
   (una explicación de la colección, una foto de contexto…). */
function hojaImagenLista(h) {
  return '<div class="hoja portada lx" data-extra="' + esc(h.id) + '" data-tono="' + esc(h.tono || 'claro') + '">'
    + fotoHTML(h.foto, 'HOJA AGREGADA · CARGAR IMAGEN') + '</div>';
}

return { tapa, contratapa, portada, condiciones, hojaImagenLista, faltanIconos,
         svgDe };
})();
