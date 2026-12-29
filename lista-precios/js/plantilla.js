/* ═══════════════════════════════════════════════════════════════════
   Leuk · Catálogo — la PLANTILLA
   Todo lo que el equipo compone a mano: tapa, contratapa, portadas de
   sección, textos de referencias y del índice. Las fichas NO están acá:
   salen de la planilla y se rearman solas en cada build.

   El borrador vive en este navegador (IndexedDB) y la versión del equipo en
   el almacenamiento privado de la plataforma; también se baja y se carga como
   .json. Las imágenes cargadas a mano viajan adentro, reducidas.
   ═══════════════════════════════════════════════════════════════════ */
window.PLANTILLA = (() => {
'use strict';

const VERSION = 19;

/* Lado mayor al que se reduce cada fotografía. 1750 px sobre una A4 son
   ~210 dpi: suficiente para imprimir y diez veces más liviano que el
   original de cámara. Los logos y los íconos no pasan por acá salvo que
   sean enormes: se guardan tal cual para no perder la transparencia. */
const LADO_MAX = 1750;
/* Una foto cargada a mano en una caja de ficha. La caja más grande mide
   262,8 pt —unos 9,3 cm—, así que 1400 px pasan los 300 dpi y sobran. Es la
   misma medida con la que el pipeline guarda las fotos del Drive. */
const CAJA_MAX = 1400;
const CALIDAD = 0.82;
const GRAFICO_MAX = 1200;

/* La hoja, en pt. Las posiciones se guardan en % de la hoja para que los
   deslizadores vayan de 0 a 100; las medidas del impreso se convierten acá. */
const ANCHO = 595.28, ALTO = 841.89;
const px = v => +(v / ANCHO * 100).toFixed(2);   // pt → % horizontal
const py = v => +(v / ALTO * 100).toFixed(2);    // pt → % vertical

const D = () => window.CATALOGO || { secciones: [] };

/* ── piezas ───────────────────────────────────────────────────────── */
/* Una fotografía a sangre. `zoom` nunca baja de 100 y el recorte es
   object-fit:cover, así que la hoja siempre queda cubierta: no hay manera
   de dejar un borde blanco moviendo los deslizadores. */
const foto = () => ({ src: '', zoom: 100, x: 50, y: 50 });

/* Un texto suelto: qué dice, de qué cuerpo y dónde se ancla. Con "/" se
   parte en dos renglones. */
/* Un texto suelto. `ancho` e `inter` son opcionales y no existían: sin
   ellos la caja llega hasta el borde opuesto de la hoja y los renglones van
   sólidos, que es lo que quiere un título. Un párrafo necesita lo contrario
   —una columna angosta y aire entre renglones—, y por eso se agregaron. */
const texto = (t, tam, x, y, align, peso) =>
  ({ texto: t, tam, x, y, align: align || 'izq', peso: peso || 400 });

/* Una imagen suelta (el logo). Se ancla arriba a la izquierda. */
const grafico = (ancho, x, y) => ({ src: '', ancho, x, y });

/* ── el modelo ────────────────────────────────────────────────────── */
/* Los valores de fábrica son los del impreso, convertidos a %. */
function documento() {
  const d = {
    tapa: {
      tono: 'oscuro',
      foto: foto(),
      logo: grafico(107, px(37), py(38.5)),
      titulo: texto('LISTA DE PRECIOS',
                    42, px(552.8), py(747.5), 'der', 300),
      extras: [],
    },
    contratapa: {
      tono: 'claro',
      foto: foto(),
      logo: grafico(103, px(246.5), py(40)),
      titulo: texto('', 42, px(552.8), py(747.5), 'der', 300),
      extras: [],
    },
    referencias: { titulo: 'REFERENCIAS', grupos: null },   // se siembra al cargar

    /* El orden lo pone el pipeline —la secuencia del catálogo impreso—, y acá
       se guarda solo lo que el equipo movió a mano. Vacío quiere decir «como
       viene»; así, cuando entra una familia nueva, cae en su lugar sola en vez
       de quedar colgada al final de una lista congelada. */
    orden: {
      secciones: [],          // nombres de sección que se movieron de lugar
      fichas: {},             // sección -> ids de ficha que se movieron
      seccionDe: {},          // ficha -> sección, cuando se la cambió de familia
    },
    /* Qué SKU se muestra en cada recuadro del índice, cuando la elección
       automática no convence. Clave: id de ficha + nombre del producto. */
    fotos: {},
    /* Cuántos recuadros de fotografía lleva la plantilla A de cada ficha.
       Sólo las que se apartaron de las tres de fábrica. */
    cajas: {},
    /* Una foto que no está en el banco, cargada desde el disco a una caja.
       De esta no alcanza con guardar el nombre —no habría dónde volver a
       buscarla—, así que se guarda la imagen entera, igual que las de tapa y
       portadas. Es lo que hace que una ficha terminada siga terminada al
       reabrir la app, y lo que la hace viajar en el .json.
       Clave: la misma que la elección y el encuadre. */
    imagenes: {},
    encuadres: {},      // clave -> {escala, dx, dy} del recorte de una foto
    indice: { titulo: 'ÍNDICE', cols: 5, paginas: 1 },
    portadas: {},
    /* Las hojas sueltas que el equipo intercala entre las fichas: una
       fotografía a toda página, dos mitades, o la presentación de una
       colección. No se estandarizan —el criterio es de comercial—, así que
       se agregan y se sacan de a una. */
    hojas: [],
  };
  // La hoja que va pegada a las referencias, antes del índice.
    d.condiciones = { bloques: null };
    /* Dos juegos de columnas, según el producto tenga o no LED integrado.
       Un artefacto sin LED no tiene flujo, ni eficacia, ni ángulo, ni UGR:
       esos datos son de la fuente, y la fuente la pone el cliente. En su
       lugar van la tensión, la frecuencia y el material. */
    /* El ángulo y el UGR sólo salen si el producto se destaca en eso —lo
       decide `TOPE_COLUMNA` en el shell—; el material sale siempre. */
    /* Criterio N°17: SKU | W | lm | Ángulo | Temperatura | CRI | Material |
       Control. El IP y el UGR pasaron a íconos junto al nombre, y las
       medidas a la nota al pie. Sin LED: zócalo, potencia máxima y tensión. */
    /* Plantilla V2 (nov 2026): orden fijo SKU | Nombre | W | Lm | Ang° |
       Temp. color | CRI | UGR | IP | Precio. Medidas, material y control van
       en la franja debajo del título (o al final si cambian entre SKU), y la
       tensión al lado de la potencia solo en exterior o si cambia. */
    d.columnasLed = ['Potencia', 'Flujo lumínico', 'Ángulo de apertura',
                     'Temperatura color', 'CRI', 'UGR', 'IP'];
    d.columnasSinLed = ['Zócalo', 'Potencia', 'IP'];
    d.rotuloPie = 'LISTA DE PRECIOS N°18';
    d.moneda = 'U$D';
  return d;
}

function porDefecto() {
  return {
    version: VERSION,
    guardado: null,
    lista: documento(),
    pie: { mostrar: true },
    pruebas: { huecos: false },
  };
}

let p = porDefecto();

/* La leyenda de la lista de precios es otra cosa que la del catálogo: son
   cuatro íconos y no veintiséis, y en la lista lo que tiene que mandar son
   las condiciones de venta. Por eso viven juntas en una sola hoja, y esta
   leyenda va debajo del texto, en el espacio que sobra. */
const REFERENCIAS_LISTA = () => [
  { titulo: 'ICONOGRAFÍA', cols: 2, items: [
    { texto: 'Años de Garantía.', fam: 'Garantia', svg: '8 años' },
    { texto: 'Presionando este ícono, puede consultar las fotografías del producto.',
      fam: 'Botones', svg: 'fotos' },
    { texto: 'Presionando este ícono, puede consultar la ficha técnica del producto.',
      fam: 'Botones', svg: 'Ficha Técnica' },
    { texto: 'Archivo LDT. Presionando este ícono, puede consultar las curvas fotométricas del producto.',
      fam: 'Botones', svg: 'Archivo LDT' },
    { texto: 'Bloque CAD. Presionando este ícono, puede consultar la representación gráfica del producto.',
      fam: 'Botones', svg: 'Archivo CAD' },
    { texto: 'Presionando este ícono, puede regresar al índice de esta lista.',
      fam: 'Botones', svg: 'home' },
  ] },
];

/* ── condiciones de venta ─────────────────────────────────────────── */
/* Las condiciones reales (descuentos, envíos, devoluciones) viajan en la
   plantilla del equipo, que es privada: este repositorio es público. Esto es
   solo el punto de partida de una plantilla vacía: los bloques se
   editan, se agregan y se sacan desde el panel. */
const CONDICIONES_INICIALES = () => [
  { tipo: 'titulo', texto: 'CONDICIONES DE VENTA' },
  { tipo: 'parrafo', texto: 'Cargá acá las condiciones vigentes.' },
];

/* ── portadas ─────────────────────────────────────────────────────── */
/* El título de una portada son dos renglones. Se parte el nombre de la
   sección por donde ya viene partido en el impreso: «Colección Pocket» es
   COLECCIÓN / POCKET, «Exterior · De pared» es EXTERIOR / DE PARED. */
function tituloDe(seccion) {
  const s = String(seccion || '');
  if (s.includes('·')) return s.split('·').map(x => x.trim().toUpperCase()).join('/');
  const pal = s.trim().split(/\s+/);
  if (pal.length > 1) return pal[0].toUpperCase() + '/' + pal.slice(1).join(' ').toUpperCase();
  return s.toUpperCase();
}

/* El documento que se está editando. Todo lo demás trabaja sobre él. */
const doc = () => p.lista;

/* Portadas que arrancan con su foto ya elegida (nov 2026). */
const PORTADA_SEMILLA = {
  'Colección Petra': { tono: 'claro',
    src: 'https://lh3.googleusercontent.com/d/1EKiYQg4ptbU5VX_s39NyyVbKh1mi60gA=w2400' },
};
/* Dic 2026: portadas cuya foto se borró del Drive. Se cambian solo si la
   portada todavía tiene la foto borrada; si ya se eligió otra, queda esa. */
const CAMBIO_PORTADA = {
  'Interior · De apoyo': { de: '1jFB-0S3SULSR7I2jfq4ofhiURdwh0z8P',
    a: 'https://lh3.googleusercontent.com/d/1XYZdlCe29oxZuiX_5RPRzfXN2aJQcDkU=w2400' },
};
function portada(seccion) {
  const d = doc();
  const cambio = CAMBIO_PORTADA[seccion], actual = d.portadas[seccion];
  if (cambio && actual && actual.foto
      && String(actual.foto.src || '').indexOf(cambio.de) >= 0) {
    actual.foto = Object.assign({}, actual.foto, { src: cambio.a, zoom: 100, x: 50, y: 50 });
  }
  const semilla = PORTADA_SEMILLA[seccion];
  if (!d.portadas[seccion] && semilla) {
    d.portadas[seccion] = {
      tono: semilla.tono,
      foto: { src: semilla.src, zoom: 100, x: 50, y: 50 },
      logo: { src: '', ancho: 107, x: 6.22, y: 4.57 },
      titulo: { texto: tituloDe(seccion).toUpperCase().replace(/^COLECCI[OÓ]N\s+/, 'COLECCIÓN/'),
                tam: 48, x: 92.86, y: 84, align: 'der', peso: 400 },
      extras: [], minis: [], minisY: 88.34, minisAncho: 74.4, minisAlto: 30, minisTam: 12,
    };
  }
  if (!d.portadas[seccion]) {
    d.portadas[seccion] = {
      // Arranca con los textos y los dibujos en negro: la portada se edita
      // antes de tener la fotografía, y sobre el gris del hueco el blanco no
      // se lee. Con la foto puesta se cambia de un clic.
      tono: 'oscuro',
      foto: foto(),
      logo: grafico(107, px(37), py(38.5)),
      // Lista (nov 2026): la caja del título va al 84 % de alto.
      titulo: texto(tituloDe(seccion), 48, px(552.8), 84, 'der', 400),
      extras: [],
      // La lista de precios no lleva miniaturas de subfamilia: su portada es
      // la fotografía, el título y el logo.
      minis: [],
      minisY: py(743.7), minisAncho: 74.4, minisAlto: 30, minisTam: 12,
    };
  }
  const o = d.portadas[seccion];
  o.minis = [];
  return o;
}

/* ── el orden ──────────────────────────────────────────────────────── */
/* Reordenar es correr una cosa de lugar, no escribir una lista nueva. Se
   guarda la secuencia que dejó el equipo y, al leerla, se cruza con lo que
   hay hoy: lo que ya no existe se cae, y lo que apareció después se mete en
   el lugar que le daba el pipeline. Así una familia nueva no queda colgada al
   final por el solo hecho de que alguien ordenó las de antes. */
function acomodar(base, guardado) {
  const hay = new Set(base);
  const fijos = (guardado || []).filter(x => hay.has(x));
  if (!fijos.length) return base.slice();
  const puestos = new Set(fijos);
  const nuevos = base.filter(x => !puestos.has(x));

  // Cada uno que no estaba en la lista guardada vuelve al lugar relativo que
  // tenía: detrás del último de sus vecinos que sí esté.
  const salida = fijos.slice();
  nuevos.forEach(x => {
    const i = base.indexOf(x);
    let donde = salida.length;
    for (let k = i - 1; k >= 0; k--) {
      const j = salida.indexOf(base[k]);
      if (j >= 0) { donde = j + 1; break; }
    }
    salida.splice(donde, 0, x);
  });
  return salida;
}

/* La sección donde va cada ficha: la que dice la planilla, salvo que se la
   haya movido a mano. */
function seccionDeFicha(f) {
  const d = doc();
  return (d.orden && d.orden.seccionDe && d.orden.seccionDe[f.id]) || f.seccion;
}

/* Secciones que existen hoy, en el orden del documento. */
function secciones() {
  const base = (D().secciones || []).filter(
    s => (D().fichas || []).some(f => seccionDeFicha(f) === s));
  const d = doc();
  return acomodar(base, d.orden && d.orden.secciones);
}

/* Las fichas de una sección, en su orden. */
function fichasDe(seccion) {
  const base = (D().fichas || []).filter(f => seccionDeFicha(f) === seccion);
  const d = doc();
  const guardado = (d.orden && d.orden.fichas && d.orden.fichas[seccion]) || [];
  const porId = new Map(base.map(f => [f.id, f]));
  return acomodar(base.map(f => f.id), guardado).map(id => porId.get(id));
}

/* Mover algo de lugar. Se guarda la secuencia completa que queda, que es lo
   que después `acomodar` usa de referencia. */
function moverSeccion(desde, hasta) {
  const lista = secciones();
  lista.splice(hasta, 0, lista.splice(desde, 1)[0]);
  doc().orden.secciones = lista;
  return lista;
}

function moverFicha(seccion, desde, hasta) {
  const lista = fichasDe(seccion).map(f => f.id);
  lista.splice(hasta, 0, lista.splice(desde, 1)[0]);
  doc().orden.fichas[seccion] = lista;
  return lista;
}

/* Llevar una ficha a otra familia. Es la excepción, no la regla: la planilla
   sigue diciendo lo suyo y esto la pisa solo para este documento. */
function cambiarSeccion(fichaId, seccion, posicion) {
  const d = doc();
  d.orden.seccionDe[fichaId] = seccion;
  const lista = fichasDe(seccion).map(f => f.id).filter(x => x !== fichaId);
  lista.splice(posicion == null ? lista.length : posicion, 0, fichaId);
  d.orden.fichas[seccion] = lista;
}

/* Qué foto se eligió a mano para un recuadro del índice. */
/* La clave de una foto elegida a mano. El índice la arma con ficha y
   producto; las cajas de la ficha y de la lista traen la suya hecha. */
const claveFoto = (a, b) => (b === undefined ? String(a) : a + '|' + b);
function fotoElegida(fichaId, producto) {
  return (doc().fotos || {})[claveFoto(fichaId, producto)] || '';
}
/* El encuadre de una caja: cuánto se agranda la foto y hacia dónde se corre.
   La foto llena la caja por defecto, y esto corrige lo que el recorte deja
   afuera. Se guarda con la misma clave que la elección de la foto. */
function encuadre(clave) {
  return (doc().encuadres || {})[claveFoto(clave)] || null;
}

function ponerEncuadre(clave, v) {
  const d = doc();
  if (!d.encuadres) d.encuadres = {};
  const k = claveFoto(clave);
  // Lo de fábrica —la foto llenando la caja, sin zoom ni corrimiento— no se
  // guarda: la plantilla solo lleva lo que el equipo decidió cambiar.
  // El índice es la excepción: su caja muestra la foto entera por defecto,
  // así que «llenar» sin corrimientos sí es un cambio y se guarda.
  const deFabrica = !v || (!k.startsWith('ix|') && (v.ajuste || 'llenar') === 'llenar'
    && (v.escala == null || v.escala === 100) && !v.dx && !v.dy && !v.fh && !v.fv);
  if (deFabrica) delete d.encuadres[k];
  else d.encuadres[k] = v;
}

/* ── hojas sueltas ─────────────────────────────────────────────────
   Van ancladas a una sección y, adentro, «antes de» una ficha. Sin ancla
   —o si la ficha que nombraban ya no existe— caen al final de su sección.
   Anclar a la ficha y no a un número de página es lo que hace que sigan en
   su lugar cuando entran productos nuevos y todo se corre. */
function hojaNueva(tipo, seccion) {
  return {
    id: 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    tipo: tipo || 'entera',
    // Arranca con los textos en negro, como las portadas: la hoja se compone
    // antes de tener la fotografía y sobre el gris del hueco el blanco no se lee.
    tono: 'oscuro',
    seccion: seccion || '',
    antesDe: '',
    foto: foto(),
    foto2: foto(),
    banda: 42,                       // alto de la banda de fotografía, en %
    titulo: texto('', 34, px(45), py(430), 'izq', 300),
    imagen: grafico(200, px(300), py(480)),
    extras: [],
  };
}

function hojas() {
  const d = doc();
  if (!Array.isArray(d.hojas)) d.hojas = [];
  return d.hojas;
}

/* Las de una sección, en el orden en que están guardadas. */
function hojasDeSeccion(seccion) {
  return hojas().filter(h => h.seccion === seccion);
}

function agregarHoja(tipo, seccion) {
  const h = hojaNueva(tipo, seccion);
  hojas().push(h);
  return h;
}

function quitarHoja(id) {
  const l = hojas();
  const i = l.findIndex(h => h.id === id);
  if (i >= 0) l.splice(i, 1);
}

/* La foto propia de una caja. Manda sobre la del banco: si hay una cargada
   a mano, es la que el equipo decidió. */
function imagenDeCaja(clave) {
  return (doc().imagenes || {})[claveFoto(clave)] || '';
}

/* La leyenda al pie de la tabla de un producto de la lista: una bajada
   corta que el equipo escribe a mano. Vacía no se guarda. */
/* Devuelve undefined si nadie la tocó: ahí manda la nota fija de la familia.
   Una cadena vacía es «la borraron a propósito». */
function leyenda(clave) {
  const l = doc().leyendas || {};
  return Object.prototype.hasOwnProperty.call(l, String(clave)) ? l[String(clave)] : undefined;
}

/* Bloques con una sola foto (nov 2026). La clave es la del bloque
   —ficha|producto—. true = una foto, false = dos fotos (lo eligió el
   equipo con el botón −/+). Sin marcar (undefined), decide la lista: una
   sola caja si el producto tiene una sola foto. */
function unaFoto(clave) {
  const m = doc().unaFoto || {};
  return Object.prototype.hasOwnProperty.call(m, String(clave)) ? !!m[String(clave)] : undefined;
}
function ponerUnaFoto(clave, si) {
  const d = doc();
  if (!d.unaFoto) d.unaFoto = {};
  d.unaFoto[String(clave)] = !!si;
}

function ponerLeyenda(clave, texto, fija) {
  const d = doc();
  if (!d.leyendas) d.leyendas = {};
  const v = String(texto || '').replace(/\u00a0/g, ' ').trim();
  const f = String(fija || '').trim();
  if (v === f) delete d.leyendas[String(clave)];          // volvió a la de fábrica
  else d.leyendas[String(clave)] = v;                     // '' = borrada a mano
}

function elegirFoto(fichaId, producto, sku, url) {
  const d = doc();
  if (!d.fotos) d.fotos = {};
  if (!d.fotosUrl) d.fotosUrl = {};
  const k = claveFoto(fichaId, producto);
  if (sku) d.fotos[k] = sku;
  else delete d.fotos[k];
  // La dirección de la imagen elegida queda de respaldo: si al exportar el
  // banco de fotos todavía no tiene ese archivo, la caja igual sale con ella.
  if (sku && url) d.fotosUrl[k] = url;
  else delete d.fotosUrl[k];
}
function urlFotoElegida(clave) {
  return ((doc().fotosUrl || {})[claveFoto(clave)]) || '';
}

/* ── imágenes ─────────────────────────────────────────────────────── */
/* Dos tratos distintos. Una fotografía de cámara puede pesar 8 MB y se
   reduce a JPEG. Un logo o un ícono, en cambio, se guarda tal cual: pasarlo
   a JPEG le comería la transparencia y le dejaría un fondo blanco. */
function leerImagen(file, tipo) {
  const esGrafico = tipo === 'grafico';
  // Una foto de caja se achica menos y, si venía en PNG, sigue en PNG: son
  // recortes de producto con fondo transparente, y pasarlos a JPEG les
  // dejaría un fondo sólido.
  const esCaja = tipo === 'caja';
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('sin archivo'));
    const fr = new FileReader();
    fr.onerror = () => reject(fr.error);
    fr.onload = () => {
      // Un SVG no se rasteriza nunca: es texto y escala solo.
      if (/^data:image\/svg/.test(fr.result)) return resolve(fr.result);
      const img = new Image();
      img.onerror = () => reject(new Error('no se pudo leer la imagen'));
      img.onload = () => {
        const max = esGrafico ? GRAFICO_MAX : (esCaja ? CAJA_MAX : LADO_MAX);
        const k = Math.min(1, max / Math.max(img.width, img.height));
        if (k === 1 && (esGrafico || file.size < 900 * 1024)) return resolve(fr.result);
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const conAlfa = esGrafico || (esCaja && /png/i.test(file.type || ''));
        resolve(conAlfa ? c.toDataURL('image/png')
                        : c.toDataURL('image/jpeg', CALIDAD));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/* Cada documento siembra lo suyo la primera vez. */
function sembrar() {
  ['lista'].forEach(function (k) {
    const d = p[k];
    if (!d) return;
    if (!d.referencias.grupos) {
      d.referencias.grupos = REFERENCIAS_LISTA();
    }
    if (d.condiciones && !d.condiciones.bloques) {
      d.condiciones.bloques = CONDICIONES_INICIALES();
    }
  });
}

/* Retoques que no son una migración entera: cuando cambian los valores de
   fábrica de algo que el equipo no compone a mano, se ponen al día solos. */
function alDia(guardada) {
  const v = guardada.version || 1;
  /* Lista N°17: columnas nuevas, IP y UGR como íconos (con su referencia) y
     Eko vuelve a ubicarse solo, después de Bog. */
  if (v < 12 && guardada.lista) {
    const L = guardada.lista;
    const nuevo = documento();
    L.columnasLed = nuevo.columnasLed;
    L.columnasSinLed = nuevo.columnasSinLed;
    const g = ((L.referencias || {}).grupos || [])[0];
    if (g && Array.isArray(g.items)) {
      REFERENCIAS_LISTA()[0].items.forEach(it => {
        if (!g.items.some(x => x.fam === it.fam && (it.fam !== 'Botones' || x.svg === it.svg))) {
          g.items.push(it);
        }
      });
    }
  }
  /* Plantilla V2: columnas nuevas; IP y UGR vuelven a la tabla y salen de la
     iconografía, que suma LDT y CAD. */
  if (v < 13 && guardada.lista) {
    const L = guardada.lista;
    const nuevo = documento();
    L.columnasLed = nuevo.columnasLed;
    L.columnasSinLed = nuevo.columnasSinLed;
    const g = ((L.referencias || {}).grupos || [])[0];
    if (g && Array.isArray(g.items)) {
      g.items = g.items.filter(x => x.fam !== 'IP' && x.fam !== 'UGR');
      const i = g.items.findIndex(x => x.fam === 'Botones' && x.svg === 'Ficha Técnica');
      REFERENCIAS_LISTA()[0].items.filter(it => it.svg === 'Archivo LDT' || it.svg === 'Archivo CAD')
        .reverse().forEach(it => {
          if (!g.items.some(x => x.svg === it.svg)) g.items.splice(i < 0 ? g.items.length : i + 1, 0, it);
        });
    }
  }
  if (v < 12) {
    ['lista'].forEach(k => {
      const o = (guardada[k] || {}).orden;
      if (!o || !o.fichas) return;
      Object.keys(o.fichas).forEach(s => {
        o.fichas[s] = (o.fichas[s] || []).filter(id => id !== 'eko');
      });
      if (o.seccionDe) delete o.seccionDe.eko;
    });
  }
  /* Nov 2026: los títulos de las portadas de la lista pasan al 84 % de alto
     (antes, alrededor del 70 %). Solo se mueve la posición vertical; el
     texto, el tamaño y lo demás de cada portada quedan como estaban. */
  if (v < 14 && guardada.lista && guardada.lista.portadas) {
    Object.values(guardada.lista.portadas).forEach(o => {
      if (o && o.titulo) o.titulo.y = 84;
    });
  }
  /* Nov 2026: el pie pasa a la Lista N°18. Solo se cambia el número;
     si el rótulo fue reescrito a mano con otro texto, se respeta. */
  if (v < 15 && guardada.lista && typeof guardada.lista.rotuloPie === 'string') {
    guardada.lista.rotuloPie = guardada.lista.rotuloPie.replace(/N°\s*17\b/, 'N°18');
  }
  /* Nov 2026: bloques que cambiaron de ficha o se unieron. Lo elegido a mano
     para el bloque viejo (fotos, encuadres, imágenes, leyenda, recuadro del
     índice) pasa al nuevo, salvo que el nuevo ya tenga lo suyo. */
  if (v < 16) {
    const MUDANZAS = [
      ['polar-grid|Polar Grid Movil 6W', 'polar-grid-movil|Polar Grid Movil 6W'],
      ['polar-grid|Polar Grid Movil 12W', 'polar-grid-movil|Polar Grid Movil 12W'],
      ['spy-em|EMBUTIDO CABEZAL', 'cabezal-accesorios|EMBUTIDO CABEZAL'],
      ['spy-ap|APLIQUE CABEZAL', 'cabezal-accesorios|APLIQUE CABEZAL'],
      ['luva|Luva NG', 'luva|Luva'], ['luva|Luva BL', 'luva|Luva'],
      ['pocket-iii|POCKET DRIVER ON-OFF III/IV', 'pocket-drivers|POCKET DRIVER ON/OFF'],
      ['pocket-iii-triac|POCKET DRIVER TRIAC III/IV', 'pocket-drivers|POCKET DRIVER TRIAC'],
    ];
    const mover = k => {
      for (const [a, b] of MUDANZAS) {
        for (const p of ['', 'ix|', 'ley|']) if (k === p + a) return p + b;
        if (k.startsWith('lp|' + a + '|')) return 'lp|' + b + k.slice(('lp|' + a).length);
      }
      return null;
    };
    ['lista', 'catalogo'].forEach(doc => {
      const g = guardada[doc];
      if (!g) return;
      ['fotos', 'fotosUrl', 'encuadres', 'imagenes', 'leyendas'].forEach(campo => {
        const m = g[campo];
        if (!m) return;
        Object.keys(m).forEach(k => {
          const n = mover(k);
          if (n && !(n in m)) m[n] = m[k];
        });
      });
    });
  }
  /* Nov 2026 (correcciones de comercial): los romanos de Matt, Ona, Axe,
     Fach y Yana se escriben con I, no con «l». Cambia el nombre del bloque,
     así que lo elegido a mano para el nombre viejo pasa al nuevo. */
  if (v < 17) {
    const R = [['axe|Axe ll', 'axe|Axe II'], ['fach|Fach l NG', 'fach|Fach I NG'],
      ['fach|Fach ll BL', 'fach|Fach II BL'], ['matt|Matt l', 'matt|Matt I'],
      ['matt|Matt ll NG', 'matt|Matt II NG'], ['ona|Ona l', 'ona|Ona I'],
      ['ona|Ona ll', 'ona|Ona II'], ['yana|Yana l BL', 'yana|Yana I BL']];
    const mover = k => {
      for (const [a, b] of R) {
        for (const p of ['', 'ix|', 'ley|']) if (k === p + a) return p + b;
        if (k.startsWith('lp|' + a + '|')) return 'lp|' + b + k.slice(('lp|' + a).length);
      }
      return null;
    };
    ['lista', 'catalogo'].forEach(doc => {
      const g = guardada[doc];
      if (!g) return;
      ['fotos', 'fotosUrl', 'encuadres', 'imagenes', 'leyendas', 'unaFoto'].forEach(campo => {
        const m = g[campo];
        if (!m) return;
        Object.keys(m).forEach(k => {
          const n = mover(k);
          if (n && !(n in m)) m[n] = m[k];
        });
      });
      Object.values(g.ordenBloques || {}).forEach(lista => {
        if (Array.isArray(lista)) lista.forEach((k, i) => { const n = mover(k); if (n) lista[i] = n; });
      });
    });
  }
  /* Nov 2026: «de esta lista» va en minúscula en la leyenda de la lista. */
  if (v < 18) {
    ['lista'].forEach(k => {
      const ref = (guardada[k] || {}).referencias;
      (ref && ref.grupos || []).forEach(g => (g.items || []).forEach(it => {
        if (it && typeof it.texto === 'string') it.texto = it.texto.replace('de esta Lista', 'de esta lista');
      }));
    });
  }
  /* Nov 2026: las portadas de la lista que estaban guardadas como imagen
     entera pasan a ser un link a la carpeta de portadas del Drive. Pesan
     mucho menos y la plantilla vuelve a entrar en el navegador. Solo se
     reemplazan las que siguen siendo una imagen guardada: una portada que ya
     se eligió del Drive queda como está (salvo Cielo, que tiene foto nueva). */
  if (v < 19 && guardada.lista && guardada.lista.portadas) {
    const enlace = id => 'https://lh3.googleusercontent.com/d/' + id + '=w2400';
    const PORTADAS_DRIVE = {
      'Colección Pocket': '1-klQfZ_RHZmvcTElZEKMeayjFzAiFiZN',
      'Colección Fieltro': '13-V-UbFDJrm_1k6wUz1jdtw46q5Uu_L8',
      'Colección Dyna': '1hxknFJsRQsJixOxQf0gIQFkw92d_cA3F',
      'Rieles': '1RgceLqhEuC1AsEiYml_sx1bdp7MAV6NF',
      'Perfiles': '1NhkFMqJbgoMn1vjRKinYfCGwZljePVu-',
      'Embutidos': '1iW9uyCiV44H0W62KcEEh9SEdZcn1ACit',
      'Colección Polar': '16PBHIgyP-KFo316SOtaj14zUoWQQWEjN',
      'Colección Terra': '1sDHvuhfTfCkRp9p7_KwR95Rexq0FOT2Q',
      'Colección Numa': '1VXvmCYo3bepjZT_fsLa5qQu5jGwhlUBz',
      'Colección Spy': '11UmixbAUg3yHGKcDVv91MwNLFJUhmFKS',
    };
    const P = guardada.lista.portadas;
    Object.keys(PORTADAS_DRIVE).forEach(sec => {
      const o = P[sec];
      if (o && o.foto && /^data:/.test(o.foto.src || '')) o.foto.src = enlace(PORTADAS_DRIVE[sec]);
    });
    if (P['Colección Cielo'] && P['Colección Cielo'].foto) {
      P['Colección Cielo'].foto.src = enlace('1DQ8XojtpgxQC2MFZ-tY1dc61SGFwZOoM');
    }
  }
  if (v < 4 && guardada.lista) delete guardada.lista.porHoja;
  if (v < 6) {
    ['lista'].forEach(k => {
      if (!guardada[k]) return;
      guardada[k].orden = guardada[k].orden
        || { secciones: [], fichas: {}, seccionDe: {} };
      guardada[k].fotos = guardada[k].fotos || {};
    });
  }
  // La lista dejó de tener hoja de referencias propia: su leyenda son cuatro
  // íconos al pie de las condiciones de venta. La que estuviera guardada es
  // la del catálogo, que no va acá, así que se reemplaza por la corta.
  if (v < 10 && guardada.lista && guardada.lista.referencias) {
    guardada.lista.referencias.grupos = REFERENCIAS_LISTA();
  }
  // Factor de potencia, CRI y ángulo de apertura salieron de la leyenda: no
  // se usan ni en el catálogo ni en la lista. Se sacan también de lo que ya
  // esté guardado, que si no quedaban tres renglones con el hueco del dibujo.
  if (v < 9) {
    const fuera = ['FACTOR DE POTENCIA', 'ÍNDICE DE REPRODUCCIÓN CROMÁTICA',
                   'ÁNGULO DE APERTURA'];
    ['lista'].forEach(k => {
      const ref = (guardada[k] || {}).referencias;
      (ref && ref.grupos || []).forEach(g => {
        g.items = (g.items || []).filter(it => !fuera.some(
          f => String(it.texto || '').toUpperCase().indexOf(f) === 0));
      });
    });
  }
  /* La portada de la lista se simplificó a fotografía, título y logo. Las
     miniaturas que estuvieran guardadas se vacían: además de no ir, cada una
     se llevaba su SVG adentro y eran 88 KB de plantilla. */
  if (v < 11 && guardada.lista && guardada.lista.portadas) {
    Object.keys(guardada.lista.portadas).forEach(sec => {
      guardada.lista.portadas[sec].minis = [];
    });
  }
  /* El material pasó a ir en todas las tablas por igual, también en las de LED
     integrado: es el dato que ocupa el lugar de las columnas que se caen. */
  if (v < 11 && guardada.lista
      && Array.isArray(guardada.lista.columnasLed)
      && guardada.lista.columnasLed.indexOf('Material') < 0) {
    guardada.lista.columnasLed.push('Material');
  }
  // Los rótulos de las miniaturas pasaron a ir en plural. Se corrigen los
  // que todavía dicen lo que decía la planilla —cada propuesta trae de qué
  // singular viene—; un rótulo escrito a mano no coincide con ninguno y no
  // se toca. Una sola vez, al subir de versión.
  if (v < 8) {
    const prop = D().minisPorSeccion || {};
    ['lista'].forEach(k => {
      const d = guardada[k];
      if (!d || !d.portadas) return;
      Object.keys(d.portadas).forEach(sec => {
        const minis = (d.portadas[sec] || {}).minis || [];
        minis.forEach(m => {
          const p = (prop[sec] || []).find(
            x => (x.previos || []).indexOf(m.label) >= 0);
          if (p) m.label = p.label;
        });
      });
    });
  }
  // El tono de fábrica de las portadas pasó a ser oscuro —textos y dibujos
  // en negro—, que es lo que se lee mientras todavía no hay fotografía. Se
  // corrige solo en las que siguen sin foto: donde ya hay una, el tono fue
  // una decisión y se respeta. Una sola vez, al subir de versión.
  if (v < 7) {
    ['lista'].forEach(k => {
      const d = guardada[k];
      if (!d || !d.portadas) return;
      Object.keys(d.portadas).forEach(sec => {
        const o = d.portadas[sec];
        if (o && o.tono === 'claro' && !(o.foto && o.foto.src)) o.tono = 'oscuro';
      });
    });
  }
  if (v < 5 && guardada.lista) {
    const nuevo = documento();
    guardada.lista.columnasLed = nuevo.columnasLed;
    guardada.lista.columnasSinLed = nuevo.columnasSinLed;
    guardada.lista.rotuloPie = nuevo.rotuloPie;
    delete guardada.lista.columnas;
  }
  return guardada;
}

function cargar() {
  const g = window.PLANTILLA_INICIAL;
  if (g && g.datos) poner(g);
  sembrar();
  return p;
}

/* Pone un archivo de plantilla ({version, guardado, datos}) como documento
   actual. Los retoques de `alDia` corren siempre: una plantilla de una versión
   anterior no puede volver a pisar lo que el programa ya cambió. */
function poner(o) {
  if (!o || typeof o !== 'object') throw new Error('no es una plantilla');
  if (o.version > VERSION) throw new Error('la hizo una versión más nueva del programa');
  if (o.documento && o.documento !== 'lista') throw new Error('es la plantilla del catálogo');
  const datos = o.datos || o.lista;
  if (!datos) throw new Error('no trae la plantilla de la lista de precios');
  const caja = alDia({ version: o.version || 1, lista: datos });
  p.lista = Object.assign(documento(), caja.lista);
  p.guardado = o.guardado || null;
}

/* La plantilla en su forma de archivo: la que se baja, se comparte y se lee. */
const comoArchivo = () => ({ version: VERSION, documento: 'lista',
                             guardado: p.guardado, datos: p.lista });

/* Guarda el borrador en este navegador (IndexedDB: la plantilla pesa más de lo
   que entra en localStorage). Para que lo vea el equipo está el botón «Guardar
   para el equipo», que es una decisión y no algo automático. */

function guardar() {
  p.guardado = new Date().toISOString();
  window.CONEXION.guardarBorrador(comoArchivo());
  return true;
}

/* Los deslizadores disparan decenas de cambios por segundo; escribir en
   localStorage en cada uno traba el dibujo. Se guarda cuando la mano para. */
let reloj = null;
function guardarPronto() {
  clearTimeout(reloj);
  reloj = setTimeout(guardar, 400);
}

function exportar() {
  const blob = new Blob([JSON.stringify(comoArchivo(), null, 1)], { type: 'application/json' });
  window.CONEXION.descargar('Plantilla Lista Leuk.json', blob);
}

async function importar(file) {
  poner(JSON.parse(await file.text()));
  sembrar();
  guardar();
  return p;
}

/* Cuánto ocupa: se muestra al pie del menú para que nadie descubra tarde que
   la plantilla se volvió pesada. */
function peso() {
  try { return JSON.stringify(p).length; } catch (e) { return 0; }
}

/* Qué falta componer. El menú lo usa para marcar cada tarea. */
function pendientes() {
  const d = doc(), secs = secciones();
  const r = {
    tapa: !d.tapa.foto.src,
    contratapa: !d.contratapa.foto.src,
    portadas: secs.filter(function (x) { return !portada(x).foto.src; }).length,
    portadasTotal: secs.length,
  };
  return r;
}

cargar();

return { get datos() { return p; }, get doc() { return doc(); }, portada, secciones,
         fichasDe, seccionDeFicha, moverSeccion, moverFicha, cambiarSeccion,
         fotoElegida, elegirFoto, urlFotoElegida, encuadre, ponerEncuadre,
         imagenDeCaja, leyenda, ponerLeyenda, unaFoto, ponerUnaFoto, hojas,
         hojasDeSeccion, agregarHoja, quitarHoja, leerImagen, cargar, comoArchivo,
         guardar, guardarPronto, exportar, importar, peso, pendientes,
         texto };
})();
