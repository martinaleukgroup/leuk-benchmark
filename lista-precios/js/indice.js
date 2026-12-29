/* ═══════════════════════════════════════════════════════════════════
   Leuk · Catálogo — el índice desglosado
   Un desglose visual de todo lo que hay adentro: por vertical, por familia
   o colección, por subfamilia, y dentro una grilla con la foto de cada
   producto, su nombre y la página donde está su ficha.

   Cada celda es un enlace a la hoja de su ficha, así el PDF queda
   navegable.

   La estética es la del índice impreso; el formato de la celda —recuadro
   gris, nombre a la izquierda y página a la derecha— es el que pidió el
   equipo.
   ═══════════════════════════════════════════════════════════════════ */
window.INDICE = (() => {
'use strict';

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const M = 42.5;              // margen izquierdo y derecho
const ANCHO = 595.28, ALTO = 841.89;
const TOPE = 64.7;           // donde empieza el contenido, igual que las otras hojas
const FONDO = 60;            // aire de abajo, arriba del pie de página
const UTIL = ALTO - TOPE - FONDO;
const SANGRIA = 78;          // lo que baja el contenido en la hoja que abre un vertical
const PIE_Y = 815.0;   // debajo del pie propio de la ficha

const pt = n => Number(n).toFixed(2) + 'pt';

/* ── una celda de producto ────────────────────────────────────────── */
/* El enlace apunta a la hoja de la ficha (#p12). En la app se intercepta y
   abre la vista de fichas; en el PDF, Chrome lo convierte en un salto
   interno. */
function celdaHTML(c) {
  const F = window.BANCO;
  const estilo = c.clave && F && F.estiloEncuadre ? F.estiloEncuadre(c.clave) : '';
  const img = c.foto
    ? '<img src="' + esc(c.foto) + '" alt=""' + (estilo ? ' style="' + estilo + '"' : '') + '>'
    : '<span>Fotografía</span>';
  const datos = c.clave
    ? ' data-clave="' + esc(c.clave) + '" data-skus="' + esc((c.skus || []).join(',')) + '"'
    : '';
  return '<a class="ix-celda" href="#p' + c.pagina + '" data-ficha="' + esc(c.ficha) + '"'
    + ' data-prod="' + esc(c.producto || c.nombre) + '">'
    + '<div class="ix-caja"' + datos + '>' + img + '</div>'
    + '<div class="ix-rot"><span class="n">' + esc(c.nombre) + '</span>'
    + '<span class="p">p.&nbsp;' + c.pagina + '</span></div></a>';
}

const filaHTML = celdas => '<div class="ix-fila">' + celdas.map(celdaHTML).join('') + '</div>';

/* ── las unidades que se pueden paginar ───────────────────────────── */
/* Cada unidad es un bloque que no se parte. Los títulos viajan pegados a su
   primera fila: un rótulo solo al pie de una página no dice nada. */
function unidades(secciones) {
  const u = [];
  let vertAnterior = null, nro = 0;

  secciones.forEach(sec => {
    let cab = '';
    /* Una sección que es ella sola su vertical —la de stock final— no lleva
       el título grande arriba de la hoja: su nombre es un título de sección
       como los demás, con la misma tipografía y el mismo cuerpo. Va sin
       número, porque no entra en la numeración de ningún vertical. */
    const propia = String(sec.titulo).toUpperCase() === String(sec.vertical).toUpperCase();
    if (sec.vertical !== vertAnterior) {
      vertAnterior = sec.vertical;
      nro = 0;                                  // la numeración recomienza por vertical
      // El vertical no va en el flujo: ocupa arriba de la hoja el lugar que
      // antes tenía «ÍNDICE», y por eso abre hoja nueva. La sección propia
      // abre hoja igual, pero sin ese título: el suyo va en el flujo.
      u.push({ html: null, salto: true, vertical: propia ? '' : sec.vertical });
    }
    if (!propia) nro++;
    cab += '<div class="ix-sec">'
      + (propia ? '' : nro + '. ') + esc(sec.titulo) + '</div>';

    sec.subfamilias.forEach(sub => {
      // Sin rango de páginas: cada producto ya lleva la suya al pie de la foto.
      const rotulo = '<div class="ix-sub"><div class="ix-sub-rot">'
        + esc(sub.nombre) + '</div><div class="ix-sub-regla"></div></div>';

      const filas = [];
      for (let k = 0; k < sub.celdas.length; k += sub.cols) {
        filas.push(sub.celdas.slice(k, k + sub.cols));
      }
      // El encabezado, el rótulo y la primera fila van juntos.
      u.push({ html: cab + rotulo + filaHTML(filas[0] || []) });
      cab = '';
      filas.slice(1).forEach(f => u.push({ html: filaHTML(f) }));
    });
  });
  return u.filter(x => x.salto || x.html);
}

/* ── medición y paginado ──────────────────────────────────────────── */
/* Las alturas no se calculan: se miden. Un nombre de producto puede caer en
   uno, dos o tres renglones según la tipografía, y adivinarlo a mano sería
   inventar.

   Se miden todas juntas, no una por una. Entre un bloque y el siguiente hay
   márgenes —y reglas que dependen de qué viene antes, como el aire extra
   delante de una familia nueva—: medir cada unidad aislada se los pierde y
   el paginado se queda corto. Puestas en fila, la distancia entre el arranque
   de una y el de la siguiente es exactamente el lugar que ocupa.

   Cuando una unidad cae al principio de una hoja, su margen de arriba se
   descarta y ocupa un poco menos de lo medido. El error va para el lado
   seguro: se corta antes, nunca de más. */
function medir(u, cols) {
  const m = document.createElement('div');
  m.className = 'ix-medidor';
  m.style.setProperty('--ix-cols', cols);
  document.body.appendChild(m);

  const tpl = document.createElement('div');
  const cuantos = u.map(x => {
    tpl.innerHTML = x.html || '';
    return tpl.children.length;
  });

  m.innerHTML = u.map(x => x.html || '').join('');
  const hijos = m.children;
  const arranque = [];
  let n = 0;
  cuantos.forEach(c => { arranque.push(n); n += c; });

  const total = m.offsetHeight;
  const topeDe = i => {
    for (let k = i; k < u.length; k++) {
      if (cuantos[k]) return hijos[arranque[k]].offsetTop;
    }
    return total;
  };
  u.forEach((x, i) => { x.alto = cuantos[i] ? topeDe(i + 1) - topeDe(i) : 0; });
  // Dic 2026: lo que ocupa el bloque sin el aire que lo separa del siguiente.
  // Es lo que cuenta cuando el bloque queda último en la hoja.
  u.forEach((x, i) => {
    if (!cuantos[i]) { x.altoPropio = 0; return; }
    const ult = hijos[arranque[i] + cuantos[i] - 1];
    x.altoPropio = ult.offsetTop + ult.offsetHeight - topeDe(i);
  });

  const k = m.offsetWidth ? (ANCHO - 2 * M) / m.offsetWidth : 1;   // px → pt
  m.remove();
  u.forEach(x => { x.alto *= k; x.altoPropio *= k; });
}

/* La hoja que abre un vertical tiene menos lugar: arriba va el título. */
function paginar(u) {
  const paginas = [];
  let actual = null, y = 0, tope = UTIL;
  const nueva = vert => {
    actual = { vertical: vert || '', bloques: [] };
    paginas.push(actual);
    y = 0;
    tope = vert ? UTIL - SANGRIA : UTIL;
  };
  nueva();

  u.forEach(x => {
    if (x.salto) { if (y > 0 || x.vertical) nueva(x.vertical); return; }
    if (y > 0 && y + (x.altoPropio || x.alto) > tope) nueva();
    actual.bloques.push(x.html);
    y += x.alto;
  });
  return paginas.filter(p => p.bloques.length);
}

/* ── armado ───────────────────────────────────────────────────────── */
/* Devuelve una hoja de índice por página. */
function armar(t, secciones, opts) {
  const cols = Math.max(2, Math.min(6, (opts && opts.cols) || 5));
  secciones.forEach(s => s.subfamilias.forEach(f => { f.cols = cols; }));

  const u = unidades(secciones);
  medir(u, cols);
  const paginas = paginar(u);

  const html = paginas.map(pag =>
    '<div class="hoja doc ix" style="--ix-cols:' + cols + '">'
    + (pag.vertical
        ? '<div class="d-tit" style="top:' + pt(TOPE) + '">' + esc(pag.vertical) + '</div>'
        : '')
    + '<div class="ix-cuerpo" style="top:' + pt(pag.vertical ? TOPE + SANGRIA : TOPE)
    + ';left:' + pt(M) + ';right:' + pt(M) + ';bottom:' + pt(FONDO) + '">'
    + pag.bloques.join('') + '</div>'
    + '<div class="pie-cat" style="top:' + pt(PIE_Y) + '"></div></div>');

  return { html, n: html.length };
}

return { armar };
})();
