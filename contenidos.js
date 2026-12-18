/* ============================================================================
   MÓDULO CONTENIDOS — cronograma de la comunidad profesional de WhatsApp.

   Dos lecturas del MISMO mes, sin duplicar datos:
     · CALENDARIO → la grilla del mes, para ver el ritmo y qué falta cerrar.
     · FICHAS     → el formato largo: el copy tal cual se manda, más imagen,
                    link, CTA, notas, encuestas y variantes adaptativas.

   Quién hace qué (el permiso REAL lo aplica Supabase por RLS, esto sólo
   decide qué botones se dibujan — ver 2026-08-31-contenidos.sql):
     · admin / líder / coordinación → editan, comentan y aprueban
     · representante de marca       → lee y comenta

   Vive en un archivo aparte, igual que Fichas técnicas: app.js es una IIFE y
   el único contacto es window.LEUK_SESION.
   ========================================================================== */
(function () {
  "use strict";

  const $ = s => document.querySelector(s);
  const SES = () => window.LEUK_SESION || {};
  const url = p => `${SES().sbUrl}/rest/v1/${p}`;
  const head = extra => Object.assign({}, SES().head ? SES().head() : {}, extra || {});
  const puedeEditar = () => !!(SES().puedeEditarContenidos && SES().puedeEditarContenidos());

  /* ---- Canales ----------------------------------------------------------
     Un cronograma por canal, con la MISMA maquinaria: mes → piezas → estados
     → comentarios → sugerencias → avisos. Lo único que cambia por canal son
     las palabras y en qué contenedor se dibuja. La página la elige app.js y
     nos pasa el canal: acá no se navega.
     Sumar LinkedIn = una entrada acá + la página en app.js e index.html.     */
  const CANALES = {
    whatsapp: {
      label: "Comunidad de WhatsApp", corto: "WhatsApp", icono: "chat",
      caja: "#contenidos", pagina: "contenidos",
      unidad: "mensaje", art: "un", unidadPl: "mensajes", nuevo: "Nuevo mensaje",
      eyebrow: m => `Comunidad profesional de WhatsApp · ${cap(mesLabel(m))}`,
      lectura: "Podés leer todo el mes y dejar comentarios o sugerencias. Si revisás este canal, decidís en cada mensaje con «Con ajustes» o «Listo para publicar».",
    },
    instagram: {
      label: "Instagram", corto: "Instagram", icono: "photo_camera",
      caja: "#contenidos-ig", pagina: "contenidos-ig",
      unidad: "pieza", art: "una", unidadPl: "piezas", nuevo: "Pieza nueva",
      eyebrow: m => `Instagram · ${cap(mesLabel(m))}`,
      lectura: "Podés leer todo el mes y dejar comentarios o sugerencias. Si revisás este canal, decidís en cada pieza con «Con ajustes» o «Listo para publicar».",
    },
    instagram_laftdren: {
      label: "Instagram", corto: "Instagram Laftdren", icono: "photo_camera",
      caja: "#contenidos-ig", pagina: "contenidos-ig",
      unidad: "pieza", art: "una", unidadPl: "piezas", nuevo: "Pieza nueva",
      eyebrow: m => `Instagram Laftdren · ${cap(mesLabel(m))}`,
      lectura: "Podés leer todo el mes y dejar comentarios o sugerencias. Si revisás este canal, decidís en cada pieza con «Con ajustes» o «Listo para publicar».",
    },
    instagram_esseci: {
      label: "Instagram", corto: "Instagram Esse-Ci", icono: "photo_camera",
      caja: "#contenidos-ig", pagina: "contenidos-ig",
      unidad: "pieza", art: "una", unidadPl: "piezas", nuevo: "Pieza nueva",
      eyebrow: m => `Instagram Esse-Ci · ${cap(mesLabel(m))}`,
      lectura: "Podés leer todo el mes y dejar comentarios o sugerencias. Si revisás este canal, decidís en cada pieza con «Con ajustes» o «Listo para publicar».",
    },
    mailing: {
      label: "Mailing", corto: "Mailing", icono: "mail",
      caja: "#contenidos-mail", pagina: "contenidos-mail",
      unidad: "envío", art: "un", unidadPl: "envíos", nuevo: "Nuevo envío",
      eyebrow: m => `Mailing · ${cap(mesLabel(m))}`,
      lectura: "Podés leer todo el mes y dejar comentarios o sugerencias. Si revisás este canal, decidís en cada envío con «Con ajustes» o «Listo para publicar».",
    },
  };
  // Instagram tiene dos perfiles, cada uno un canal propio (sus meses, piezas, KPIs y responsables) pero
  // en UNA sola página: un selector arriba cambia de perfil. Sumar otro perfil = una entrada acá y en PERFILES.
  const PERFILES = [{ k: "instagram", t: "Leuk" }, { k: "instagram_laftdren", t: "Laftdren" }, { k: "instagram_esseci", t: "Esse-Ci" }];
  const esIG = c => PERFILES.some(p => p.k === c);
  /* La cabecera del Feed copia el perfil real. Los números NO salen de la API:
     se copian a mano del perfil cuando cambian (oct 2026: 890 / 44,7 mil / 947).
     Lo que falte (null) simplemente no se dibuja. */
  const PERFIL_IG = {
    instagram: {
      usuario: "leukiluminacion", nombre: "Leuk Iluminación", logo: "assets/logo-leuk-ilum.png", avatar: "oscuro",
      icono: "ajustes", botones: ["Editar perfil", "Ver archivo"],
      publicaciones: "890", seguidores: "44,7 mil", seguidos: "947",
      bio: ["El punto exacto entre diseño, tecnología y arquitectura.", "Leuk iluminación | Luz con intención.", "Atención a profesionales…"],
      direccion: "Av. Juan B. Justo 3330, Buenos Aires, Argentina", web: "www.leukiluminacion.com",
      destacadas: [["OBRAS", "Obras"], ["⌂", "Arq. Interior"], ["INFO", "Info"], ["▯", "Arq. Exterior"],
        ["LUZ EN ACCIÓN", "Luz en acción"], ["WORK SHOP", "Workshop"], ["LEUK TALKS", "Leuk Talks"]],
    },
    // Copiado del perfil visto desde la cuenta de Leuk (por eso "Siguiendo"): oct 2026.
    instagram_laftdren: {
      usuario: "laftdren.latam", nombre: "LAFTDREN", logo: "assets/logo-laftdren.png", avatar: "claro",
      icono: "mas", botones: ["Siguiendo ⌄", "Enviar mensaje"],
      publicaciones: "344", seguidores: "23,3 mil", seguidos: "0",
      bio: [], direccion: "", web: "laftdren.com.ar",
      // Las tapas de Laftdren son íconos de línea sobre gris: la tapa es un ícono de IG_TAPA.
      destacadas: [["@espacios", "Espacios"], ["@productos", "Productos"], ["@tecnologia", "Tecnologia"]],
    },
    // Esse-Ci (dic 2026): falta copiar usuario, números, logo y destacadas del perfil real.
    instagram_esseci: {
      usuario: "esseci", nombre: "Esse-Ci", logo: "", avatar: "claro",
      icono: "mas", botones: ["Siguiendo ⌄", "Enviar mensaje"],
      publicaciones: null, seguidores: null, seguidos: null,
      bio: [], direccion: "", web: "",
      destacadas: [],
    },
  };
  // A quién va cada mail (se guarda en la columna `tipo`). Cada destino tiene su propia conversión
  // en Resultados. Un mail que sale a los dos públicos se carga como dos envíos.
  const DESTINOS = { profesionales: "Profesionales", distribuidores: "Distribuidores" };
  const destinoDe = m => DESTINOS[m && m.tipo] ? m.tipo : "";

  /* ---- Estado en memoria ---- */
  let CANAL = "whatsapp";  // canal abierto; lo fija app.js al entrar a la página
  const C = () => CANALES[CANAL] || CANALES.whatsapp;
  const caja = () => $(C().caja);
  const enc = s => encodeURIComponent(s);
  const ULTIMO = {};     // canal -> último mes abierto, para volver donde estabas
  let MESES = [];        // [{mes, titulo, ...}] — para el selector
  let MES = "";          // mes abierto ('2026-09')
  let CAB = null;        // fila de contenidos_meses del mes abierto
  let MSGS = [];         // filas de contenidos, ordenadas
  let COMS = {};         // contenido_id -> [comentarios]
  let VISTA = "fichas";  // 'calendario' | 'fichas' | 'feed' | 'resultados' (KPIs, en resultados.js)
  let ABIERTOS = {};     // contenido_id -> true si el hilo de comentarios está desplegado
  let FOCO = "";         // ficha a resaltar al venir desde el calendario
  let FILTRO = "todos";  // recorte activo — responde "¿qué me falta mirar?"
  let TIMER = null;
  let PENDIENTE = null;  // {canal, id, mes} — aviso de otro canal, se abre al llegar
  let PLACA = {};        // contenido_id -> placa abierta en la ficha
  let PREV = [];         // piezas ya publicadas de meses anteriores (contexto del feed)
  let FEEDNOTA = "";     // qué pasó en el último arrastre, para no mover fechas a ciegas
  let CALNOTA = "";      // qué pieza se movió de día en el calendario, y a dónde
  let MOVIENDO = "";     // pieza "levantada" a mano: el próximo día que se toque es su fecha nueva
  let RENDER = {};       // "archivo|nodo" -> URL del render de Figma (vive lo que dure la pestaña)
  let SINRENDER = {};    // "archivo|nodo" -> 1 si Figma contestó sin imagen (frame vacío, oculto o borrado)
  let FEEDLIMPIO = (() => { try { return localStorage.getItem("ct-feed-limpio") === "1"; } catch (e) { return false; } })();
  let FEEDPL = {};       // contenido_id -> placa que se ve en la baldosa del feed (carrusel)
  let CONGELADAS = {};   // path en Storage -> URL firmada del PNG congelado
  // Por qué un estado y no un try/catch suelto: mientras no esté desplegada la
  // función o cargado el token, la vista tiene que explicarlo una vez y seguir
  // andando con los placeholders, no romperse ni reintentar en cada pintada.
  let FIGMA = { estado: "", msg: "", espera: 0 };  // "" | ok | sin-funcion | sin-token | error

  // Los nombres los eligió el equipo (sep 2026). Las claves de la base no cambian.
  const ESTADOS = {
    borrador:  { t: "Borrador" },
    revision:  { t: "Precisa feedback" },
    cambios:   { t: "Con ajustes" },
    aprobado:  { t: "Listo para publicar" },
    calendarizado: { t: "Calendarizado" },   // sólo Instagram: ya programada en la red, falta que salga
    publicado: { t: "Publicado" },
  };
  // Un .json puede traer el estado por su clave ("revision") o por el nombre que
  // ve el equipo ("Precisa feedback"); los dos caen en la misma clave de la base.
  const sinTildesE = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  const ESTADO_DE = {};
  Object.entries(ESTADOS).forEach(([k, v]) => { ESTADO_DE[k] = k; ESTADO_DE[sinTildesE(v.t)] = k; });
  const estadoDe = s => ESTADO_DE[sinTildesE(s)] || "";
  // "Publicado" es un paso más allá de "aprobado" (ya salió al canal), no una
  // vuelta a pendiente: para todo lo que cuenta avance, los dos cuentan igual.
  const yaAprobado = m => m.estado === "aprobado" || m.estado === "calendarizado" || m.estado === "publicado";
  // Los recortes salen de los datos: nadie tiene que mantener una lista de pendientes.
  const FILTROS = [
    { k: "todos",     t: "Todo",             f: () => true },
    { k: "abiertos",  t: "Sin terminar",     f: m => !yaAprobado(m) },
    { k: "revisar",   t: "Precisa feedback", f: m => m.estado === "revision" },
    { k: "ajustes",   t: "Con ajustes",      f: m => m.estado === "cambios" },
    { k: "sugerido",  t: "Con sugerencias",  f: m => (COMS[m.id] || []).some(c => c.tipo === "sugerencia" && !c.decision) },
    { k: "comentado", t: "Con comentarios",  f: m => (COMS[m.id] || []).some(c => c.tipo !== "sugerencia" && !c.resuelto) },
    { k: "aviso",     t: "Con aviso",        f: m => !!m.flag },
    { k: "aprobado",  t: "Listos para publicar", f: m => m.estado === "aprobado" },
    { k: "calendarizado", t: "Calendarizados", f: m => m.estado === "calendarizado" },
    { k: "publicado", t: "Publicados",       f: m => m.estado === "publicado" },
  ];
  const filtroActivo = () => (FILTROS.find(x => x.k === FILTRO) || FILTROS[0]).f;

  const MES_NOMBRE = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
                      "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIA_CORTO = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

  /* ---- Utilidades ---- */
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // 'YYYY-MM-DD' → Date local. Sin new Date(str): eso interpreta UTC y corre un día.
  const aFecha = s => { const p = String(s || "").split("-"); return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1); };
  const mesLabel = m => { const p = String(m || "").split("-"); return p.length < 2 ? m : `${MES_NOMBRE[(+p[1]) - 1] || ""} ${p[0]}`; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // Corta por palabra entera, no a la mitad: "…ambiente por" queda feo.
  const recorte = (s, n) => {
    s = String(s || "").trim();
    if (s.length <= n) return s;
    const c = s.slice(0, n);
    return c.slice(0, Math.max(c.lastIndexOf(" "), n - 12)).trim() + "…";
  };
  const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  // Un cronograma se lee en relación a hoy: "en 3 días" dice más que "11/09".
  function cuando(iso) {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const d = aFecha(iso); d.setHours(0, 0, 0, 0);
    const n = Math.round((d - hoy) / 864e5);
    if (n === 0) return { t: "hoy", c: "hoy" };
    if (n === 1) return { t: "mañana", c: "pronto" };
    if (n === -1) return { t: "ayer", c: "pasado" };
    if (n < 0) return { t: `hace ${-n} días`, c: "pasado" };
    return { t: `en ${n} días`, c: n <= 7 ? "pronto" : "" };
  }

  /* ---- Sugerencias sobre el copy (estilo Google Docs) -----------------------
     Una sugerencia apunta a un tramo del texto FUENTE (el que se guarda), no al
     HTML. Por eso todo acá traduce entre uno y otro:
       · el texto fuente se reconstruye leyendo los nodos de texto, salteando los
         marcados [data-virtual] (el texto propuesto, que todavía no existe en la
         fuente);
       · `original` se guarda además del offset, para poder re-anclar la
         sugerencia si el texto cambió abajo de ella.                          */
  const sugsDe = (m, campo) => (COMS[m.id] || [])
    .filter(c => c.tipo === "sugerencia" && c.campo === campo && !c.decision)
    .sort((a, b) => a.desde - b.desde);
  const sugsPendientes = m => (COMS[m.id] || []).filter(c => c.tipo === "sugerencia" && !c.decision);

  function caminante(cont) {
    return document.createTreeWalker(cont, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.parentElement && n.parentElement.closest("[data-virtual]"))
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
  }
  // Offset de (nodo, pos) dentro del texto fuente. -1 si el nodo no cuenta.
  function offsetFuente(cont, nodo, pos) {
    if (nodo.nodeType !== Node.TEXT_NODE) {
      // selección que arranca/termina en un borde de elemento
      const w0 = caminante(cont); let acc = 0, visto = false;
      while (w0.nextNode()) { if (w0.currentNode === nodo) { visto = true; break; } acc += w0.currentNode.data.length; }
      return visto ? acc : -1;
    }
    const w = caminante(cont); let acc = 0;
    while (w.nextNode()) {
      if (w.currentNode === nodo) return acc + pos;
      acc += w.currentNode.data.length;
    }
    return -1;
  }
  // El copy con las sugerencias pendientes incrustadas: viejo tachado, nuevo al lado.
  function copyConSugs(txt, sugs) {
    if (!sugs.length) return copyHTML(txt);
    let out = "", pos = 0;
    for (const g of sugs) {
      if (g.desde < pos || g.hasta > txt.length || txt.slice(g.desde, g.hasta) !== g.original) continue; // descolgada
      out += copyHTML(txt.slice(pos, g.desde));
      out += `<del class="ct-del" data-sug="${g.id}" title="Sugerencia de ${esc(g.autor || "")}">${esc(g.original)}</del>`;
      out += `<ins class="ct-ins" data-virtual="1" data-sug="${g.id}">${esc(g.propuesto)}</ins>`;
      pos = g.hasta;
    }
    return out + copyHTML(txt.slice(pos));
  }
  // Una sugerencia queda "descolgada" si el texto que citaba ya no está donde estaba.
  const descolgada = (fila, g) => {
    const txt = leerCampo(fila, g.campo);
    return typeof txt !== "string" || txt.slice(g.desde, g.hasta) !== g.original;
  };

  // El copy se muestra tal cual va a WhatsApp: los *asteriscos* son su negrita
  // y quedan A LA VISTA a propósito, porque se copian con el mensaje.
  function copyHTML(txt) {
    let h = esc(txt);
    h = h.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    h = h.replace(/\*([^*\n]+)\*/g, "<b>*$1*</b>");
    return h;
  }
  const iniciales = n => String(n || "?").trim().split(/\s+/).slice(0, 2).map(x => x[0] || "").join("") || "?";
  function hace(ts) {
    const s = Math.max(0, (Date.now() - Date.parse(ts)) / 1000);
    if (s < 60) return "recién";
    if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
    if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
    if (s < 604800) return `hace ${Math.floor(s / 86400)} d`;
    const d = new Date(ts); return `${d.getDate()}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  }
  // "meta.imagen" / "variantes.2.copy" → escribe en una copia y devuelve la COLUMNA a guardar
  /* Al vaciar del todo un cuadrante del brief (título y texto) o una fila de
     obras, se saca del mes y los demás se reacomodan. Se toca el DOM en vez de
     repintar para no perder el foco del campo al que saltaste.              */
  async function compactarCab(col) {
    if (col !== "brief" && col !== "obras") return;
    const lista = Array.isArray(CAB[col]) ? CAB[col] : [];
    if (!lista.some(vacia)) return;
    const nuevoIdx = {}; let j = 0;
    lista.forEach((o, i) => { if (!vacia(o)) nuevoIdx[i] = j++; });
    if (!(await guardarCab(col, lista.filter(o => !vacia(o))))) return;
    const cab = caja() && caja().querySelector(".ct-head"); if (!cab) return;
    cab.querySelectorAll(`[data-cabi^="${col}."]`).forEach(bloque => {
      const viejo = +bloque.dataset.cabi.split(".")[1];
      if (!(viejo in nuevoIdx)) { bloque.remove(); return; }
      bloque.dataset.cabi = `${col}.${nuevoIdx[viejo]}`;
      bloque.querySelectorAll("[data-cabc]").forEach(c => {
        const p = c.dataset.cabc.split("."); p[1] = nuevoIdx[viejo]; c.dataset.cabc = p.join(".");
      });
    });
    if (col === "obras" && !cab.querySelector("[data-cabi^='obras.']")) { const t = cab.querySelector(".ct-obras"); if (t) t.closest(".ct-scroll").remove(); }
    if (col === "brief" && !cab.querySelector("[data-cabi^='brief.']")) { const b = cab.querySelector(".ct-brief"); if (b) b.remove(); }
  }

  function conCampo(fila, ruta, valor) {
    const partes = ruta.split(".");
    const col = partes[0];
    if (partes.length === 1) return { col, val: valor };
    const raiz = JSON.parse(JSON.stringify(fila[col] == null ? (isNaN(partes[1]) ? {} : []) : fila[col]));
    let o = raiz;
    for (let i = 1; i < partes.length - 1; i++) {
      const k = partes[i];
      if (o[k] == null || typeof o[k] !== "object") o[k] = isNaN(partes[i + 1]) ? {} : [];
      o = o[k];
    }
    o[partes[partes.length - 1]] = valor;
    return { col, val: raiz };
  }
  function leerCampo(fila, ruta) {
    return ruta.split(".").reduce((o, k) => (o == null ? undefined : o[k]), fila);
  }

  /* ---- Instagram: placas ------------------------------------------------
     Una pieza de Instagram son N frames: un post o un reel tienen uno, un
     carrusel varios. Cada placa se aprueba SOLA y el copy es un ítem más; el
     estado de la pieza no se guarda, lo deriva el trigger de la base
     (ver 2026-09-03-canales.sql). Acá sólo se dibuja lo mismo que calcula él.  */
  const esURL = s => /^https?:\/\//i.test(String(s || "").trim());
  const placasDe = m => (Array.isArray(m.placas) && m.placas.length) ? m.placas : [];
  // La imagen sale del PNG congelado o del link cargado a mano. Cuando entre
  // Figma, `png` lo va a llenar el render y esto no cambia.
  // Cada placa puede venir de un archivo de Figma distinto (oct 2026: se carga
  // pegando el link del frame). Las de antes sólo tenían el archivo de la pieza.
  const archivoDe = (m, p) => (p && p.archivo) || m.figma_file || "";
  function imagenDe(m, i) {
    const pl = placasDe(m)[i] || {};
    const fk = archivoDe(m, pl);
    if (esURL(pl.png)) return pl.png;                       // URL pegada a mano
    if (pl.png && CONGELADAS[pl.png]) return CONGELADAS[pl.png];   // PNG congelado al aprobar
    if (fk && pl.nodo && RENDER[fk + "|" + pl.nodo])
      return RENDER[fk + "|" + pl.nodo];                    // render en vivo del frame
    if (esURL(pl.url)) return pl.url;
    if (i === 0 && esURL((m.meta || {}).imagen)) return m.meta.imagen;
    return "";
  }
  // Por qué una placa con link no tiene imagen. "" si la tiene o si no hay nada que decir.
  function sinImagenPor(m, i) {
    const pl = placasDe(m)[i];
    if (!pl || !conFigma(m, pl) || imagenDe(m, i)) return "";
    if (FIGMA.estado === "sin-token") return "Falta cargar el token de Figma en Supabase.";
    if (FIGMA.estado === "sin-funcion") return "Falta desplegar la función figma-render en Supabase.";
    if (FIGMA.estado === "error") return FIGMA.msg || "No se pudo traer la imagen de Figma.";
    if (SINRENDER[archivoDe(m, pl) + "|" + pl.nodo])
      return "Figma no devolvió imagen para este frame: revisá que el link sea de un frame con contenido y que no esté oculto ni borrado.";
    if (FIGMA.msg) return FIGMA.msg;
    return "Trayendo la imagen de Figma…";
  }
  // Comentarios sin resolver de UNA placa (1..n) o de la pieza entera (null).
  // Reusa `variante`, que existía para las variantes de WhatsApp y no se usaba.
  const comsPlaca = (m, n) => (COMS[m.id] || []).filter(c =>
    c.tipo !== "sugerencia" && !c.resuelto &&
    (n === null ? c.variante == null : +c.variante === n));
  const placasListas = m => placasDe(m).filter(p => p.estado === "aprobado").length;
  const figmaUrl = (m, p) => (p && esURL(p.link)) ? p.link
    : (archivoDe(m, p) && p && p.nodo)
    ? `https://www.figma.com/design/${encodeURIComponent(archivoDe(m, p))}/?node-id=${encodeURIComponent(String(p.nodo).replace(/:/g, "-"))}`
    : "";
  const conFigma = (m, p) => !!(p && p.nodo && archivoDe(m, p));
  // Una pieza de Instagram no avanza sin el diseño: todas sus placas con link de Figma.
  // En una historia una placa puede ser sólo un video de Drive (nov 2026): ese no pide Figma.
  const placaOk = (m, p) => conFigma(m, p) || (m.tipo === "historia" && !!p && esURL(p.video));
  const faltaFigma = m => !placasDe(m).length || placasDe(m).some(p => !placaOk(m, p));

  /* Del link que se copia en Figma (clic derecho en el frame → "Copiar link a la
     selección") salen los dos datos que pide la API: el archivo y el frame.
       https://www.figma.com/design/<ARCHIVO>/Nombre?node-id=12-345&t=...
     También /file/ y /proto/; en una rama manda la clave de la rama. */
  function leerFigma(txt) {
    const s = String(txt || "").trim();
    if (!s) return { error: "vacio" };
    let u;
    try { u = new URL(s); } catch (e) { return { error: "no-link" }; }
    if (!/(^|\.)figma\.com$/i.test(u.hostname)) return { error: "no-figma" };
    const r = /^\/(?:design|file|proto|board)\/([A-Za-z0-9]+)(?:\/[^/]*)?(?:\/branch\/([A-Za-z0-9]+))?/.exec(u.pathname);
    if (!r) return { error: "no-figma" };
    const nodo = decodeURIComponent(u.searchParams.get("node-id") || "").replace(/-/g, ":").trim();
    if (!/^\d+:\d+$/.test(nodo) || nodo === "0:1") return { error: "sin-frame" };
    return { archivo: r[2] || r[1], nodo, link: s };
  }
  const FIGMA_AYUDA = "En Figma: clic derecho sobre el frame de la placa → Copiar/Pegar como → Copiar link a la selección.";
  const FIGMA_ERR = {
    vacio: "Falta el link de Figma.",
    "no-link": "Eso no es un link.",
    "no-figma": "Ese link no es de un archivo de Figma.",
    "sin-frame": "Ese link es del archivo entero, no de la placa.",
  };
  // Las placas mandan sólo cuando existen: una pieza sin placas sigue el flujo viejo.
  const porPlacas = m => esIG(CANAL) && placasDe(m).length > 0;

  /* ========================= DATOS ========================= */
  // Al entrar se abre el mes corriente. Si todavía no está cargado, el último
  // anterior a hoy; si sólo hay meses futuros, el más cercano.
  function mesPorDefecto() {
    const d = new Date(), hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (!MESES.length) return "";
    const m = MESES.find(x => x.mes <= hoy) || MESES[MESES.length - 1];   // MESES viene de más nuevo a más viejo
    return m.mes;
  }
  async function traerMeses() {
    const r = await fetch(url(`contenidos_meses?canal=eq.${CANAL}&select=*&order=mes.desc`), { headers: head() });
    MESES = r.ok ? await r.json() : [];
  }
  async function traerMes(mes) {
    if (!mes) { CAB = null; MSGS = []; COMS = {}; return; }
    ULTIMO[CANAL] = mes;
    const [rc, rm] = await Promise.all([
      fetch(url(`contenidos_meses?mes=eq.${enc(mes)}&canal=eq.${CANAL}&select=*`), { headers: head() }),
      fetch(url(`contenidos?mes=eq.${enc(mes)}&canal=eq.${CANAL}&select=*&order=fecha.asc,orden.asc`), { headers: head() }),
    ]);
    CAB = rc.ok ? (await rc.json())[0] || null : null;
    MSGS = rm.ok ? await rm.json() : [];
    COMS = {};
    await traerPrevias();
    if (MSGS.length) {
      const ids = MSGS.map(m => m.id).join(",");
      const rk = await fetch(url(`contenidos_comentarios?contenido_id=in.(${ids})&select=*&order=creado.asc`), { headers: head() });
      if (rk.ok) (await rk.json()).forEach(c => { (COMS[c.contenido_id] = COMS[c.contenido_id] || []).push(c); });
    }
    // A propósito SIN await: la primera tanda de un mes puede tardar (Figma renderiza
    // por pedido) y el mes tiene que dibujarse igual, con los placeholders. Cuando las
    // imágenes llegan se vuelve a pintar solo.
    traerImagenes().then(hubo => {
      if (hubo) { pintar(); return; }
      // Si Figma cortó (token, función o cuota) esta carga automática se quedaba
      // muda: ni imagen ni aviso, como si no hubiera pasado nada. Ahora avisa igual,
      // para no tentar a resolverlo a fuerza de clics en "◈ Piezas" (eso sólo estira
      // el corte: cada click vuelve a pedir todo, ignorando el enfriamiento).
      const q = FIGMA.estado === "sin-token" ? "Falta cargar el token de Figma en Supabase."
        : FIGMA.estado === "sin-funcion" ? "Falta desplegar la función figma-render en Supabase."
        : FIGMA.estado === "error" ? (FIGMA.msg || "No se pudieron traer las imágenes.")
        : (FIGMA.estado === "ok" && FIGMA.msg) ? FIGMA.msg
        : "";
      if (!q) return;
      if (VISTA === "feed") FEEDNOTA = q; else CALNOTA = q;
      pintar();
      setTimeout(() => { FEEDNOTA = CALNOTA = ""; pintar(); }, 7000);
    });
  }
  // El feed necesita lo YA PUBLICADO de los meses anteriores: mirar la fila nueva
  // en el vacío no dice nada. Nueve alcanzan para ver tres filas de contexto.
  async function traerPrevias() {
    PREV = [];
    if (!esIG(CANAL) || !MES) return;
    const r = await fetch(url(`contenidos?canal=eq.${CANAL}&mes=lt.${enc(MES)}` +
      `&select=id,mes,fecha,criterio,tipo,placas,meta,estado,figma_file&order=fecha.desc&limit=9`), { headers: head() });
    if (r.ok) PREV = await r.json();
  }

  /* ---- Figma: las imágenes de las placas --------------------------------
     El token no puede vivir acá (app/ es un repo público), así que todo pasa por
     la Edge Function `figma-render`. Ver supabase/functions/figma-render.        */
  async function fnFigma(body) {
    if (FIGMA.estado === "sin-funcion" || FIGMA.estado === "sin-token") return null;  // ya sabemos, no insistir
    let r;
    try { r = await fetch(`${SES().sbUrl}/functions/v1/figma-render`, {
      method: "POST", headers: head(), body: JSON.stringify(body) }); }
    catch (e) { FIGMA = { estado: "error", msg: "No se pudo contactar al servidor." }; return null; }
    const d = await r.json().catch(() => ({}));
    if (r.status === 404) { FIGMA = { estado: "sin-funcion", msg: "" }; return null; }
    if (r.status === 503 && d.sin_token) { FIGMA = { estado: "sin-token", msg: "" }; return null; }
    if (!r.ok) { FIGMA = { estado: "error", msg: d.error || `Error ${r.status}` }; return null; }
    // `error` con 200 = respuesta parcial: Figma cortó por cuota. Medido en la prueba
    // real: el corte dura bastante más de un minuto, así que insistir en cada carga de
    // mes sólo lo estira. Se espera, y el botón ◈ Piezas sigue pudiendo forzar.
    const enfriar = d.reintentar_en ? (d.reintentar_en + 5) * 1000 : 5 * 60000;
    let msg = d.error || "";
    // La función lo dice en minutos; con los límites de Figma para el plan Starter
    // la espera puede ser de días, y "en 4320 minutos" no se entiende.
    if (msg && d.reintentar_en > 2 * 3600) {
      const h = Math.ceil(d.reintentar_en / 3600);
      msg = `Figma cortó por límite de renderizado: no da más imágenes hasta dentro de ${h > 48 ? Math.ceil(h / 24) + " días" : h + " horas"}. ` +
        "Suele pasar cuando el token de Figma es de un usuario con asiento de lectura (View/Collab).";
    }
    FIGMA = { estado: "ok", msg, espera: d.error ? Date.now() + enfriar : 0 };
    return d;
  }

  /* Una tanda por vista, nunca una por tarjeta: el plan Starter de Figma se queda
     sin cuota con ~30 imágenes por minuto. Lo congelado gana sobre lo renderizado:
     una placa aprobada tiene que mostrar lo que se aprobó, no lo que hay hoy. */
  async function traerImagenes(forzar) {
    if (!esIG(CANAL)) return false;
    if (!forzar && FIGMA.espera && Date.now() < FIGMA.espera) return false;
    const porArchivo = {}, paths = [];
    const juntar = m => (m.placas || []).forEach(p => {
      if (p.png && !esURL(p.png)) { if (!CONGELADAS[p.png] || forzar) paths.push(p.png); }
      else if (conFigma(m, p) && (forzar || !RENDER[archivoDe(m, p) + "|" + p.nodo]))
        (porArchivo[archivoDe(m, p)] = porArchivo[archivoDe(m, p)] || new Set()).add(p.nodo);
    });
    MSGS.forEach(juntar); PREV.forEach(juntar);

    const tareas = Object.keys(porArchivo).map(async fk => {
      const d = await fnFigma({ accion: "render", file_key: fk, forzar: !!forzar,
        nodos: [...porArchivo[fk]] });
      if (d) for (const [nodo, u] of Object.entries(d.urls || {})) { RENDER[fk + "|" + nodo] = u; delete SINRENDER[fk + "|" + nodo]; }
      // Pedido que volvió sin imagen y sin corte = Figma no tiene qué mostrar de ese frame.
      if (d && !d.error) [...porArchivo[fk]].forEach(nodo => { if (!(d.urls || {})[nodo]) SINRENDER[fk + "|" + nodo] = 1; });
    });
    if (paths.length) tareas.push((async () => {
      const d = await fnFigma({ accion: "ver", file_key: "-", paths: [...new Set(paths)] });
      if (d) Object.assign(CONGELADAS, d.urls || {});
    })());
    if (!tareas.length) return false;
    const antes = Object.keys(RENDER).length + Object.keys(CONGELADAS).length;
    await Promise.all(tareas);
    // Devuelve si hay algo nuevo que mostrar: repintar por nada es parpadeo gratis.
    return Object.keys(RENDER).length + Object.keys(CONGELADAS).length !== antes;
  }

  const guardarCampo = (id, col, val) => guardarCampos(id, { [col]: val });
  // Varias columnas de una: reordenar el feed toca fecha Y orden, y no tiene
  // sentido pegarle dos veces a la base por cada pieza que se corre.
  async function guardarCampos(id, body) {
    const r = await fetch(url(`contenidos?id=eq.${id}`), {
      method: "PATCH", headers: head({ Prefer: "return=representation" }), body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(await r.text());
    const fila = (await r.json())[0];
    const i = MSGS.findIndex(m => m.id === id);
    if (i >= 0 && fila) MSGS[i] = fila;
    return fila;
  }
  async function guardarCab(col, val) {
    const body = {}; body[col] = val;
    const r = await fetch(url(`contenidos_meses?mes=eq.${enc(MES)}&canal=eq.${CANAL}`), {
      method: "PATCH", headers: head({ Prefer: "return=representation" }), body: JSON.stringify(body),
    });
    if (r.ok) { const f = (await r.json())[0]; if (f) CAB = f; }
    return r.ok;
  }

  /* ========================= RENDER ========================= */
  // app.js pasa el canal de la página en la que se entró. Cambiar de canal es
  // vaciar lo que hay en memoria: cada uno trae sus meses, sus piezas y sus hilos.
  window.renderContenidos = async function (canal, exacto) {
    // La página de Instagram entra como "instagram" (`exacto` = lo eligió el selector, se respeta): si venimos de un aviso de Laftdren, o ya
    // estábamos en ese perfil, se queda ahí.
    if (canal === "instagram" && !exacto) {
      if (PENDIENTE && esIG(PENDIENTE.canal)) canal = PENDIENTE.canal;
      else if (esIG(CANAL)) canal = CANAL;
    }
    if (canal && CANALES[canal] && canal !== CANAL) {
      CANAL = canal;
      MESES = []; CAB = null; MSGS = []; COMS = {}; ABIERTOS = {};
      MES = ULTIMO[CANAL] || "";
      PANEL = false; FILTRO = "todos"; FOCO = ""; PREV = []; FEEDNOTA = ""; CALNOTA = ""; MOVIENDO = "";
      // El feed es de Instagram: volviendo a WhatsApp esa vista no existe.
      if (VISTA === "feed" && !esIG(CANAL)) VISTA = "fichas";
    }
    // ¿Venimos de un aviso de este canal? Abrir el mes y la pieza que lo disparó.
    let otroMes = false;
    if (PENDIENTE && PENDIENTE.canal === CANAL) {
      if (PENDIENTE.mes && PENDIENTE.mes !== MES) { MES = PENDIENTE.mes; otroMes = true; }
      VISTA = "fichas"; FOCO = PENDIENTE.id; ABIERTOS[PENDIENTE.id] = true;
      PENDIENTE = null;
    }
    const cont = caja(); if (!cont) return;
    if (!(SES().puedeVerContenidos && SES().puedeVerContenidos())) {
      cont.innerHTML = `<div class="empty">No tenés acceso a esta sección.</div>`; return;
    }
    if (!MESES.length) {
      cont.innerHTML = `<div class="empty-mini">Cargando cronograma…</div>`;
      await traerMeses();
      MES = MES || mesPorDefecto();
      await Promise.all([traerMes(MES), traerAvisos()]);
    } else if (otroMes) {
      await traerMes(MES);                       // los meses ya estaban: falta el de la pieza
    }
    pintar();
    arrancarRefresco();
    if (!window.__ctSel) { window.__ctSel = true; montarSeleccion(); }
  };

  function pintar() {
    const cont = caja(); if (!cont) return;
    const ed = puedeEditar();
    cont.className = ed ? "ct-edit" : "";

    if (!MESES.length) {
      // Un perfil de Instagram recién sumado arranca vacío: el selector tiene que seguir ahí para volver.
      cont.innerHTML = `${esIG(CANAL) ? `<header class="mh"><div class="mh-top"><div class="mh-tit"><h1>${esc(C().label)}</h1>${perfilesHTML()}${respHTML()}</div></div></header>` : ""}
        <div class="empty">
          <div class="big"><span class="msi">calendar_month</span></div>
          <p>Todavía no hay ningún mes cargado.</p>
          ${ed ? `<div class="ct-acc" style="justify-content:center;margin-top:14px">
                    <button class="btn-primary" data-acc="nuevo-mes">Crear un mes</button>
                    <button class="btn-ghost" data-acc="importar">⬆ Importar mes (.json)</button>
                  </div>`
                : `<p class="ct-com-vacio">Pedile a Coordinación que cargue el mes.</p>`}
        </div>`;
      enganchar(); return;
    }

    if (FOCO && VISTA === "fichas") {
      SEL[CANAL] = FOCO; VER_PANEL = true;
      if (!MSGS.filter(filtroActivo()).some(m => m.id === FOCO)) FILTRO = "todos";
    }
    // Resultados vive en resultados.js: acá sólo se le da el contenedor y lo que necesita saber.
    if (VISTA === "resultados" && window.LeukResultados) {
      cont.innerHTML = barraHTML(ed) + `<div class="rs-host"></div>`;
      pintarBadgeNav();
      enganchar();
      window.LeukResultados.montar(cont.querySelector(".rs-host"), {
        canal: CANAL, mes: MES, puedeCargar: puedoHacer(),
        irAFicha: async (id, mes) => {
          if (mes && mes !== MES) { MES = mes; await traerMes(MES); }
          VISTA = "fichas"; FOCO = id; pintar();
        },
      });
      return;
    }
    cont.innerHTML = barraHTML(ed) + (PANEL ? panelHTML() : "") + cabeceraHTML(ed) +
      (VISTA === "calendario" ? calendarioHTML()
       : VISTA === "feed" ? feedHTML(ed)
       : fichasHTML(ed));
    pintarBadgeNav();
    enganchar();

    if (FOCO) {
      const el = document.querySelector(`.ct-msg[data-id="${FOCO}"]`);
      if (el) { el.scrollIntoView({ block: "start", behavior: "smooth" }); el.classList.add("destacada"); }
      FOCO = "";
    }
  }

  /* Encabezado común de los módulos (.mh en styles.css), igual que Tareas y Acciones:
     título + a quién le toca · "⋯ Más" y el botón principal · contadores del mes (tocan el
     recorte) · barra fija con mes, vista y buscador · recortes. Sin campanita (sep 2026):
     lo que avisaba ahora está en Mi día y en las notificaciones. */
  let BUSCA = "";
  function barraHTML(ed) {
    const cuenta = k => MSGS.filter(FILTROS.find(f => f.k === k).f).length;
    const fem = C().art === "una";
    // Sólo se muestran los recortes que tienen algo adentro: una fila de ceros no ayuda.
    const chips = FILTROS.map(f => ({ f, n: MSGS.filter(f.f).length }))
      .filter(x => x.f.k === "todos" || x.n > 0 || x.f.k === FILTRO)
      .map(x => `<button class="ct-chipf ${x.f.k} ${x.f.k === FILTRO ? "on" : ""}" data-filtro="${x.f.k}">
                   ${x.f.t} <span class="c">${x.n}</span></button>`).join("");
    const kpi = (n, l, k, tono) => `<button class="mh-kpi ${FILTRO === k ? "on" : ""}" data-filtro="${k}">
      <b class="${n ? tono || "" : "cero"}">${n}</b><span>${l}</span></button>`;
    const mas = [
      `<button data-acc="refrescar">↻ Traer los últimos cambios</button>`,
      esIG(CANAL) ? `<button data-acc="figma">◈ Volver a traer las imágenes de Figma</button>` : "",
      ed ? `<button data-acc="nuevo-mes">＋ Nuevo mes</button>
            <button data-acc="importar">⬆ Importar un mes (.json)</button>
            <button data-acc="exportar">⬇ Bajar este mes (.json)</button>` : "",
      `<button data-acc="exportar-pdf">⬇ Bajar el calendario (PDF)</button>`,
      esAdminC() && RESP ? `<button data-acc="responsables"><span class="msi">group</span> Responsables del canal</button>` : "",
      // Borrar un mes: sólo admin, que es lo que deja la base (cm_del). Al final, aparte.
      esAdminC() && CAB ? `<button data-acc="borrar-mes" class="peligro"><span class="msi">delete</span> Eliminar este mes…</button>` : "",
    ].join("");

    return `
      <header class="mh">
        <div class="mh-top">
          <div class="mh-tit"><h1>${esc(C().label)}</h1>${perfilesHTML()}${respHTML()}</div>
          <div class="mh-acc">
            <details class="mh-mas"><summary class="btn-desc">⋯ Más</summary><div class="mh-mas-menu">${mas}</div></details>
            ${ed ? `<button class="btn-primary" data-acc="nuevo-msg">＋ ${esc(C().nuevo)}</button>` : ""}
          </div>
        </div>
        ${MSGS.length ? `<div class="mh-kpis">
          ${kpi(MSGS.length, `${C().unidadPl} en el mes`, "todos")}
          ${kpi(cuenta("revisar"), "precisan feedback", "revisar", "warn")}
          ${kpi(cuenta("ajustes"), "con ajustes", "ajustes", "no")}
          ${kpi(cuenta("aprobado"), fem ? "listas para publicar" : "listos para publicar", "aprobado", "ok")}
          ${esIG(CANAL) ? kpi(cuenta("calendarizado"), fem ? "calendarizadas" : "calendarizados", "calendarizado") : ""}
          ${kpi(cuenta("publicado"), fem ? "publicadas" : "publicados", "publicado")}
        </div>` : ""}
      </header>
      <div class="ct-bar">
        <div class="mh-bar">
          <select class="ct-mes" title="Elegí el mes">
            ${MESES.map(m => `<option value="${esc(m.mes)}" ${m.mes === MES ? "selected" : ""}>${cap(mesLabel(m.mes))} — ${esc(m.titulo || "sin título")}</option>`).join("")}
            ${ed ? `<option disabled>──────────</option><option value="__nuevo">＋ Nuevo mes…</option>` : ""}
          </select>
          <div class="ct-vistas">
            <button data-vista="calendario" class="${VISTA === "calendario" ? "on" : ""}"><span class="msi">calendar_month</span> Calendario</button>
            <button data-vista="fichas" class="${VISTA === "fichas" ? "on" : ""}"><span class="msi">view_list</span> Fichas</button>
            ${esIG(CANAL) ? `<button data-vista="feed" class="${VISTA === "feed" ? "on" : ""}"
              title="Cómo va a quedar la grilla del perfil">▦ Feed</button>` : ""}
            ${window.LeukResultados ? `<button data-vista="resultados" class="${VISTA === "resultados" ? "on" : ""}" title="KPIs del canal"><span class="msi">trending_up</span> Resultados</button>` : ""}
          </div>
          ${VISTA === "fichas" && MSGS.length ? `<input class="ct-busca" type="search" placeholder="Buscar ${esc(C().unidad)}…" value="${esc(BUSCA)}" autocomplete="off" aria-label="Buscar">` : ""}
        </div>
        ${MSGS.length && VISTA !== "resultados" ? `<div class="mh-chips ct-filtros">${chips}</div>` : ""}
      </div>
      ${ed ? "" : `<div class="ct-solo-lectura">${C().lectura}</div>`}`;
  }
  // Selector de perfil de Instagram (Leuk | Laftdren). En los demás canales no se dibuja.
  function perfilesHTML() {
    if (!esIG(CANAL)) return "";
    return `<div class="ct-vistas ct-perfiles" role="group" aria-label="Perfil de Instagram">${PERFILES.map(p =>
      `<button data-perfil="${p.k}" class="${p.k === CANAL ? "on" : ""}">${esc(p.t)}</button>`).join("")}</div>`;
  }
  // "Hace: Agustina · Revisa: Daiana" — a quién le toca mover las piezas de este canal
  function respHTML() {
    if (!RESP) return "";
    const h = nombresDe(CANAL, "hace"), r = nombresDe(CANAL, "revisa");
    if (!h.length && !r.length) return `<p class="mh-sub">Este canal todavía no tiene responsables: los avisos no le llegan a nadie.</p>`;
    return `<p class="mh-sub"><span>Hace: <b>${esc(h.join(", ") || "—")}</b></span><span>Revisa: <b>${esc(r.join(", ") || "—")}</b></span></p>`;
  }
  // Sólo admin: elegir quién hace y quién revisa el canal abierto
  async function abrirResponsables() {
    const r = await fetch(url("perfiles?select=email,nombre,rol&order=nombre"), { headers: head() });
    const ROLES_VEN = ["admin", "lider", "coordinacion", "diseno", "representante", "editor", "fichas"];
    const gente = (r.ok ? await r.json() : []).filter(p => ROLES_VEN.includes(p.rol));
    const tiene = (email, papel) => (RESP || []).some(x => x.canal === CANAL && x.papel === papel && String(x.email).toLowerCase() === String(email).toLowerCase());
    const col = papel => gente.map(p => `<label class="ct-resp-op"><input type="checkbox" data-papel="${papel}" value="${esc(p.email)}" data-nombre="${esc(p.nombre || "")}"
        ${tiene(p.email, papel) ? "checked" : ""}> ${esc(p.nombre || p.email)}</label>`).join("");
    const ov = document.createElement("div"); ov.className = "detail";
    ov.innerHTML = `<div class="detail-inner ct-resp-modal">
      <button class="detail-close" data-x>✕</button>
      <h2>Responsables · ${esc(C().label)}</h2>
      <p class="tenue">Los avisos de este canal van sólo a estas personas: a quien revisa cuando una pieza pasa a revisión; a quien hace cuando piden cambios, aprueban o comentan.</p>
      <div class="ct-resp-cols"><div><h3>Hace</h3>${col("hace")}</div><div><h3>Revisa</h3>${col("revisa")}</div></div>
      <p class="us-msg" data-msg></p>
      <div class="desc-actions"><button class="btn-ghost" data-x>Cancelar</button><button class="btn-primary" data-guardar>Guardar</button></div>
    </div>`;
    document.body.appendChild(ov);
    const cerrar = () => ov.remove();
    ov.querySelectorAll("[data-x]").forEach(b => b.onclick = cerrar);
    ov.addEventListener("click", e => { if (e.target === ov) cerrar(); });
    ov.querySelector("[data-guardar]").onclick = async ev => {
      ev.target.disabled = true;
      const filas = [...ov.querySelectorAll("input:checked")].map(i => ({ canal: CANAL, email: i.value.toLowerCase(), papel: i.dataset.papel, nombre: i.dataset.nombre || null }));
      const d = await fetch(url(`contenidos_responsables?canal=eq.${CANAL}`), { method: "DELETE", headers: head() });
      const n = !d.ok ? d : filas.length ? await fetch(url("contenidos_responsables"), { method: "POST", headers: head({ Prefer: "return=minimal" }), body: JSON.stringify(filas) }) : d;
      if (!d.ok || !n.ok) { ov.querySelector("[data-msg]").textContent = "No se pudo guardar."; ov.querySelector("[data-msg]").className = "us-msg px-err"; ev.target.disabled = false; return; }
      await traerResponsables(); cerrar(); pintar();
    };
  }

  // Un cuadrante del brief (o una fila de obras) sin ningún texto no se dibuja.
  const vacia = o => !o || Object.values(o).every(v => !String(v == null ? "" : v).trim());

  /* Objetivo, recursos y cadencia del mes (oct 2026). En el .json vienen arriba de
     todo, al lado del título; en la base viven como cuadrantes del brief con ese
     título (así ya estaban armados los meses viejos y no hace falta SQL). Los que
     se llaman así van primeros dentro del desplegable del brief.  */
  const CLAVES_MES = [["objetivo", "Objetivo"], ["recursos", "Recursos"], ["cadencia", "Cadencia"]];
  const claveDe = b => { const h = sinTildesE(b && b.h); return (CLAVES_MES.find(([k]) => k === h) || [])[0] || ""; };
  // Texto o lista de renglones → el texto del cuadrante.
  const textoClave = v => Array.isArray(v) ? v.map(x => String(x == null ? "" : x).trim()).filter(Boolean).join("\n") : String(v == null ? "" : v).trim();

  function cabeceraHTML(ed) {
    if (!CAB) return "";
    const e = ed ? ' contenteditable="true" spellcheck="false"' : "";
    const brief = Array.isArray(CAB.brief) ? CAB.brief : [];
    const obras = Array.isArray(CAB.obras) ? CAB.obras : [];
    const orden = k => CLAVES_MES.findIndex(c => c[0] === k);
    const claves = brief.map((b, i) => ({ b, i, k: claveDe(b) })).filter(x => x.k && !vacia(x.b))
      .sort((x, y) => orden(x.k) - orden(y.k));
    const cuadrante = (b, i) => `
            <section data-cabi="brief.${i}"><h4${e} data-cabc="brief.${i}.h">${esc(b.h || "")}</h4>
                     <p${e} data-cabc="brief.${i}.p">${esc(b.p || "")}</p></section>`;
    // El brief (objetivo, recursos y cadencia primero) y las obras son material de
    // consulta, no lo que venís a hacer: van plegados para que los mensajes queden
    // arriba de todo.
    const resto = brief.some((b, i) => !vacia(b) && !claveDe(b));
    const hayDetalle = claves.length || resto || obras.some(o => !vacia(o));
    return `
      <div class="ct-head">
        <p class="ct-eyebrow"${e} data-cabc="eyebrow">${esc(CAB.eyebrow || "")}</p>
        <h2 class="ct-titulo"${e} data-cabc="titulo">${esc(CAB.titulo || "")}</h2>
        <p class="ct-dek"${e} data-cabc="dek">${esc(CAB.dek || "")}</p>
        ${hayDetalle ? `<details class="ct-detalle">
          <summary>Brief y obras del mes${obras.length ? ` · ${obras.length} obras asignadas` : ""}</summary>
          ${claves.length ? `<div class="ct-brief ct-claves">${claves.map(x => cuadrante(x.b, x.i)).join("")}</div>` : ""}
          ${resto ? `<div class="ct-brief">${brief.map((b, i) => vacia(b) || claveDe(b) ? "" : cuadrante(b, i)).join("")}</div>` : ""}
          ${obras.length ? `<div class="ct-scroll"><table class="ct-obras">
            <thead><tr><th>Tipología</th><th>Obra</th><th>Productos</th></tr></thead>
            <tbody>${obras.map((o, i) => vacia(o) ? "" : `<tr data-cabi="obras.${i}">
              <td${e} data-cabc="obras.${i}.tipologia">${esc(o.tipologia || "")}</td>
              <td${e} data-cabc="obras.${i}.obra">${esc(o.obra || "")}</td>
              <td${e} data-cabc="obras.${i}.productos">${esc(o.productos || "")}</td></tr>`).join("")}</tbody>
          </table></div>` : ""}
        </details>` : ""}
      </div>`;
  }

  /* ---- Vista calendario ---- */
  // pdf = la versión para bajar: sin botones de edición ni filtros apagando piezas.
  function calendarioHTML(pdf) {
    const ed = !pdf && puedeEditar();
    const p = String(MES).split("-");
    const anio = +p[0], mesIdx = (+p[1]) - 1;
    const primero = new Date(anio, mesIdx, 1);
    const dias = new Date(anio, mesIdx + 1, 0).getDate();
    const offset = (primero.getDay() + 6) % 7;         // grilla arranca en lunes
    const hoy = hoyISO();

    const porDia = {};
    MSGS.forEach(m => { if (m.fecha) (porDia[m.fecha] = porDia[m.fecha] || []).push(m); });
    const sinFecha = MSGS.filter(m => !m.fecha);

    // TODOS los días son destino, los de relleno (mes anterior/siguiente) también:
    // soltar ahí manda la pieza al mes vecino, y moverFecha se encarga de cambiarle
    // también el `mes` de pertenencia y de abrir el mes al que fue a parar.
    const celda = (num, iso, fuera) => {
      // En Instagram, primero lo que va al feed y abajo las historias: se lee de
      // un vistazo qué queda en el perfil y qué se va a las 24 horas.
      const lista = (porDia[iso] || []).slice()
        .sort((a, b) => esIG(CANAL) ? (a.tipo === "historia") - (b.tipo === "historia") : 0);
      const moviendoAca = MOVIENDO && lista.some(m => m.id === MOVIENDO);
      return `<div class="ct-dia ${fuera ? "fuera" : ""} ${iso === hoy ? "hoy" : ""} ${lista.length ? "" : "vacio"}${moviendoAca ? " origen" : ""}"
          data-dia="${iso}">
        <span class="num">${num}</span>
        ${ed && !fuera && !MOVIENDO ? `<button class="ct-dia-add" data-acc="nuevo-msg" data-fecha="${iso}"
          title="Agregar ${C().art === "una" ? "una nueva" : "un nuevo"} ${esc(C().unidad)} este día">＋</button>` : ""}
        <div class="ct-chips">${lista.map(chip).join("")}</div>
      </div>`;
    };
    function chip(m) {
          const nc = (COMS[m.id] || []).filter(c => c.tipo !== "sugerencia" && !c.resuelto).length;
          const ns = (COMS[m.id] || []).filter(c => c.tipo === "sugerencia" && !c.decision).length;
          const nv = (m.variantes || []).length;
          const apagado = !pdf && !filtroActivo()(m) ? " apagado" : "";
          const alzada = MOVIENDO === m.id ? " alzada" : "";
          // Historia = tarjeta liviana (punteada, con el aro de las stories, sin copy);
          // post/carrusel/reel = tarjeta llena con el ícono de su formato.
          const ig = esIG(CANAL), hist = ig && m.tipo === "historia";
          const forma = ig ? (hist ? " t-historia" : " t-feed") : "";
          const icono = !ig ? "" : hist ? `<i class="ct-aro" aria-hidden="true"></i>`
            : `<i class="ct-formato" aria-hidden="true">${{ carrusel: "▦", reel: "▶" }[m.tipo] || "◻"}</i>`;
          return `<div class="ct-chip ${m.estado}${forma}${apagado}${alzada}" data-ir="${m.id}" ${ed ? 'draggable="true"' : ""}
              title="${esc(m.objetivo || "")}${ed ? " · arrastrá o tocá ✥ para cambiarle el día" : ""}">
            ${ed ? `<button class="ct-mover" data-mover="${m.id}"
              title="Mover a otro día">${MOVIENDO === m.id ? "✕" : "✥"}</button>` : ""}
            <b>${icono}${esc(m.criterio || "Sin título")}</b>
            ${hist ? "" : `<span class="sub">${esc((m.copy || (m.variantes || [])[0] && m.variantes[0].copy || "").replace(/\s+/g, " ").slice(0, 52))}…</span>`}
            <span class="marcas">${ESTADOS[m.estado] ? ESTADOS[m.estado].t : m.estado}
              ${ig ? ` · ${{ carrusel: "Carrusel", reel: "Reel", historia: "Historia" }[m.tipo] || "Post"}` : ""}
              ${CANAL === "mailing" ? ` · ${DESTINOS[destinoDe(m)] || "Sin destino"}` : ""}
              ${nv ? ` · ${nv} variantes` : ""}${ns ? ` · ✎ ${ns}` : ""}${nc ? ` · <span class="msi">chat_bubble</span>${nc}` : ""}</span>
          </div>`;
    }

    // Los días de relleno también llevan su fecha real: son destino como cualquier otro.
    const iso = (y, mi, d) => { const f = new Date(y, mi, d), z = n => String(n).padStart(2, "0");
      return `${f.getFullYear()}-${z(f.getMonth() + 1)}-${z(f.getDate())}`; };

    let celdas = "";
    // cola del mes anterior, para que la primera semana quede completa
    const prevDias = new Date(anio, mesIdx, 0).getDate();
    for (let i = offset - 1; i >= 0; i--) celdas += celda(prevDias - i, iso(anio, mesIdx - 1, prevDias - i), true);
    for (let d = 1; d <= dias; d++) celdas += celda(d, iso(anio, mesIdx, d), false);
    const resto = (7 - ((offset + dias) % 7)) % 7;
    for (let d = 1; d <= resto; d++) celdas += celda(d, iso(anio, mesIdx + 1, d), true);

    const alzada = MOVIENDO && MSGS.find(m => m.id === MOVIENDO);
    return `<div class="ct-cal">
      ${alzada
        ? `<p class="ct-cal-alzada">Elegí el día nuevo para <b>«${esc(recorte(alzada.criterio || C().unidad, 40))}»</b>
             — cualquier día del calendario, incluidos los grises del mes de al lado.
             <button class="btn-mini" data-mover="">Cancelar</button></p>`
        : ed ? `<p class="ct-cal-tip">Para cambiar el día: arrastrá ${C().art} ${C().unidad} adonde quieras,
             o tocá <b>✥</b> y después el día (así también anda en el celular).
             Los días grises del mes de al lado también sirven.</p>` : ""}
      ${esIG(CANAL) ? `<p class="ct-cal-leyenda"><span class="ct-ley t-feed"><i class="ct-formato">◻</i>Feed: post, carrusel ▦ o reel ▶</span>
        <span class="ct-ley t-historia"><i class="ct-aro"></i>Historia</span></p>` : ""}
      ${CALNOTA && !pdf ? `<p class="ct-cal-nota">${esc(CALNOTA)}</p>` : ""}
      ${sinFecha.length ? `<div class="ct-sinfecha"><span class="ct-sinfecha-t">Sin fecha · ${sinFecha.length}${ed ? " — arrastralas a un día o tocá ✥" : ""}</span>
        <div class="ct-chips">${sinFecha.map(chip).join("")}</div></div>` : ""}
      <div class="ct-cal-dias"><span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span></div>
      <div class="ct-cal-grid${MOVIENDO ? " eligiendo" : ""}">${celdas}</div>
    </div>`;
  }

  /* ---- Vista feed (sólo Instagram) --------------------------------------
     La grilla como la va a ver cualquiera que entre al perfil: lo más nuevo
     arriba a la izquierda. Arriba de la franja, lo que viene; abajo, lo que ya
     salió (incluidos los meses anteriores). Sin esa parte de abajo la fila
     nueva se mira en el vacío y no se ve que van tres fotos oscuras seguidas.  */
  function feedHTML(ed) {
    if (!MSGS.length) {
      return `<div class="empty"><div class="big"><span class="msi">photo_camera</span></div><p>Este mes todavía no tiene piezas.</p>
        ${ed ? `<button class="btn-primary" data-acc="nuevo-msg" style="margin-top:12px">Agregar la primera</button>` : ""}</div>`;
    }
    const hoy = hoyISO();
    // El feed dibuja el PERFIL, y una historia se va a las 24 horas sin dejar
    // baldosa. Van al calendario y a las fichas, pero acá desentonarían: mostrarían
    // una grilla que nadie va a ver nunca así.
    const enFeed = MSGS.filter(m => m.tipo !== "historia" && m.fecha);
    const historias = MSGS.length - enFeed.length;
    if (!enFeed.length) {
      return `<div class="empty"><div class="big"><span class="msi">photo_camera</span></div>
        <p>Este mes son todas historias: no dejan baldosa en el perfil.</p>
        ${historiasDelMes().length ? `<button class="btn-mini on" data-historias style="margin-top:10px">▶ Verlas como en Instagram</button>` : ""}
        <button class="btn-mini" data-vista="calendario" style="margin-top:10px">Verlas en el calendario</button></div>`;
    }
    const { vienen, salieron, contexto } = ordenFeed();

    const grilla = vienen.map(m => baldosaHTML(m, ed, false)).join("") +
      (!FEEDLIMPIO && (salieron.length || contexto.length)
        ? `<div class="ct-feed-corte"><span>↑ lo que viene · ↓ ya publicado</span></div>` : "") +
      salieron.map(m => baldosaHTML(m, ed, false)).join("") +
      contexto.map(m => baldosaHTML(m, ed, true)).join("");

    const aprob = enFeed.filter(yaAprobado).length;
    return `
      <div class="ct-feed${FEEDLIMPIO ? " limpio" : ""}">
        <div class="ct-feed-barra">
          <small>${esc(cap(mesLabel(MES)))} · ${enFeed.length} ${enFeed.length === 1 ? "pieza" : "piezas"} · ${aprob} aprobadas${historias ? ` · ${historias} historia${historias > 1 ? "s" : ""} aparte` : ""}</small>
          ${historiasDelMes().length ? `<button class="btn-mini" data-historias>▶ Historias (${historiasDelMes().length})</button>` : ""}
          <button class="btn-mini${FEEDLIMPIO ? " on" : ""}" data-feedlimpio title="Saca fechas, estados y la franja: la grilla como la ve cualquiera">${FEEDLIMPIO ? "◉ Como lo ve la gente" : "○ Como lo ve la gente"}</button>
          ${ed && !FEEDLIMPIO ? `<span class="ct-feed-tip">Tocá una pieza para verla en grande y bajar a las siguientes. Arrastrala para cambiarle el lugar en la grilla: las fechas se quedan quietas y las piezas se acomodan a ellas.</span>` : ""}
        </div>
        ${FEEDNOTA ? `<p class="ct-feed-nota">${esc(FEEDNOTA)}</p>` : ""}
        <div class="ct-ig">
          ${perfilIGHTML()}
          <div class="ct-grid">${grilla}</div>
        </div>
        ${FEEDLIMPIO ? "" : `<div class="ct-feed-ley">
          <span><i class="borrador"></i>Borrador</span>
          <span><i class="revision"></i>Precisa feedback</span>
          <span><i class="cambios"></i>Con ajustes</span>
          <span><i class="aprobado"></i>Listo para publicar</span>
          <span><i class="calendarizado"></i>Calendarizado</span>
          <span><i class="publicado"></i>Publicado</span>
          <span class="ct-feed-ley-nota">El punto es el estado de la pieza.</span>
        </div>`}
      </div>`;
  }

  // Íconos de Instagram, dibujados acá: sin fuentes ni imágenes de terceros.
  const IG_ICO = {
    ajustes: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5l2 2.6 3.2-.6.9 3.1 3 1.4-1.3 3 1.3 3-3 1.4-.9 3.1-3.2-.6-2 2.6-2-2.6-3.2.6-.9-3.1-3-1.4 1.3-3-1.3-3 3-1.4.9-3.1 3.2.6z" stroke-linejoin="round"/></svg>`,
    mas: `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>`,
    corazon: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20.5s-8-4.8-8-10.4A4.6 4.6 0 0112 7.3a4.6 4.6 0 018 2.8c0 5.6-8 10.4-8 10.4z" stroke-linejoin="round"/></svg>`,
    comentar: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20.7 16.4A9 9 0 103 12a9 9 0 0013.6 7.7L21 21z"/></svg>`,
    compartir: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M22 3L9.2 10.1M22 3l-7 18-4-8.8L2 9.4z"/></svg>`,
    guardar: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M19 21l-7-6.5L5 21V3h14z"/></svg>`,
    link: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 006.4 0l3-3a4.5 4.5 0 00-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 00-6.4 0l-3 3a4.5 4.5 0 006.4 6.4l1.2-1.2"/></svg>`,
    grilla: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/></svg>`,
    reels: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M3 8.5h18M9 3l3 5.5M14.5 3l3 5.5"/><path d="M10 12v5l4.5-2.5z" fill="currentColor" stroke="none"/></svg>`,
    etiquetas: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 4H5a2 2 0 00-2 2v13a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2h-4l-3-2z"/><circle cx="12" cy="10.5" r="3"/><path d="M6.5 20a5.5 5.5 0 0111 0"/></svg>`,
  };

  // Tapas de destacadas de Laftdren: trazos finos claros, como las reales.
  const IG_TAPA = {
    espacios: `<svg viewBox="0 0 40 40" fill="none" stroke="#eee" stroke-width=".9"><path d="M0 11h40M20 11v8M14 24c0-4 2.7-5 6-5s6 1 6 5zM6 24h28"/></svg>`,
    productos: `<svg viewBox="0 0 40 40" fill="none" stroke="#eee" stroke-width=".9" stroke-linecap="round"><path d="M20 8c-1.5 0-1.5 3 0 4v9M20 21l-8 6M20 21l9 3M20 21l-1 0"/><circle cx="20" cy="21" r="1.2"/></svg>`,
    tecnologia: `<svg viewBox="0 0 40 40" fill="none" stroke="#eee" stroke-width=".9" stroke-linecap="round"><path d="M20 9l9 5v4M31 22v4l-9 5M18 31l-9-5v-4M9 18v-4l9-5"/><path d="M16 14l-3 2v8l3 2M24 14l3 2v8l-3 2"/><circle cx="20" cy="9" r=".9"/><circle cx="31" cy="22" r=".9"/><circle cx="9" cy="18" r=".9"/><circle cx="20" cy="31" r=".9"/></svg>`,
  };

  // La cabecera del perfil, como se ve en Instagram desde la compu.
  function perfilIGHTML() {
    const p = PERFIL_IG[CANAL] || PERFIL_IG.instagram;
    const hayHist = historiasDelMes().length > 0;
    const num = (v, t) => v == null ? "" : `<span><b>${esc(v)}</b> ${t}</span>`;
    return `<header class="ct-ig-cab">
        <div class="ct-ig-av ${p.avatar || "oscuro"}${hayHist ? " con-hist" : ""}" ${hayHist ? `data-historias title="Ver las historias del mes"` : ""}>
          <span class="ct-ig-av-in">${p.logo ? `<img src="${esc(p.logo)}" alt="">` : `<span>${esc(p.nombre.charAt(0))}</span>`}</span></div>
        <div class="ct-ig-datos">
          <div class="ct-ig-usr"><h2>${esc(p.usuario)}</h2><span class="ct-ig-ico">${p.icono === "mas" ? IG_ICO.mas : IG_ICO.ajustes}</span></div>
          <div class="ct-ig-nombre">${esc(p.nombre)}</div>
          ${p.publicaciones || p.seguidores || p.seguidos ? `<div class="ct-ig-nums">${num(p.publicaciones, "publicaciones")}${num(p.seguidores, "seguidores")}${num(p.seguidos, "seguidos")}</div>` : ""}
        </div>
        <div class="ct-ig-txt">
          ${p.bio.length ? `<div class="ct-ig-bio">${p.bio.map(esc).join("<br>")} <span class="gris">más</span></div>` : ""}
          ${p.direccion ? `<div class="ct-ig-dir">${esc(p.direccion)}</div>` : ""}
          ${p.web ? `<div class="ct-ig-web">${IG_ICO.link}<span>${esc(p.web)}</span></div>` : ""}
        </div>
      </header>
      <div class="ct-ig-btns">${p.botones.map(b => `<span>${esc(b)}</span>`).join("")}</div>
      ${p.destacadas.length ? `<div class="ct-ig-dest">${p.destacadas.map(([tapa, nombre]) =>
        `<div><span class="ct-ig-dest-aro">${tapa.startsWith("@") && IG_TAPA[tapa.slice(1)]
          ? `<span class="ct-ig-dest-tapa icono">${IG_TAPA[tapa.slice(1)]}</span>`
          : `<span class="ct-ig-dest-tapa">${esc(tapa)}</span>`}</span><small>${esc(nombre)}</small></div>`).join("")}</div>` : ""}
      <div class="ct-ig-tabs"><span class="on">${IG_ICO.grilla}</span><span>${IG_ICO.reels}</span><span>${IG_ICO.etiquetas}</span></div>`;
  }

  // Orden de Instagram: descendente por fecha. `orden` desempata dentro del día.
  // Lo usan la grilla y el visor, que recorre las piezas en el MISMO orden.
  function ordenFeed() {
    const hoy = hoyISO();
    const orden = MSGS.filter(m => m.tipo !== "historia" && m.fecha)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.orden || 0) - (a.orden || 0));
    const vienen = orden.filter(m => m.fecha >= hoy);
    const salieron = orden.filter(m => m.fecha < hoy);
    const contexto = PREV.filter(p => p.tipo !== "historia" && !MSGS.some(m => m.id === p.id));
    return { vienen, salieron, contexto,
      todas: vienen.concat(salieron).map(m => ({ m, ajena: false })).concat(contexto.map(m => ({ m, ajena: true }))) };
  }

  function baldosaHTML(m, ed, ajena) {
    const pls = placasDe(m);
    // Un carrusel se pasa adentro de la baldosa, como en Instagram (flechas o deslizando).
    const k = pls.length > 1 ? Math.min(FEEDPL[m.id] || 0, pls.length - 1) : 0;
    const img = imagenDe(m, k);
    const f = aFecha(m.fecha);
    const fecha = `${String(f.getDate()).padStart(2, "0")}/${String(f.getMonth() + 1).padStart(2, "0")}`;
    const n = pls.length;
    const badge = m.tipo === "carrusel" ? `▦${n > 1 ? "&#8202;" + n : ""}` : m.tipo === "reel" ? "▶" : "";
    // La barra de tramos: uno por placa. Sin placas cargadas, un tramo con el
    // estado de la pieza — así una foto suelta y un carrusel se leen igual.
    const segs = (n ? pls.map(p => p.estado || "borrador") : [m.estado])
      .map(e => `<i class="${esc(e)}"></i>`).join("");

    return `<button class="ct-bald ${ajena ? "ajena" : ""}" data-ir="${m.id}" data-bald="${m.id}"
        ${ed && !ajena ? 'draggable="true"' : ""} title="${esc(m.criterio || "")}">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy">`
            : `<span class="ct-bald-ph"><span>${esc(m.criterio || "Sin título")}</span>${
                ajena || !esIG(CANAL) ? "" : faltaFigma(m) ? `<small class="ct-bald-falta">Falta el link de Figma</small>`
                : sinImagenPor(m, k) && !sinImagenPor(m, k).endsWith("…")
                  ? `<small class="ct-bald-falta" title="${esc(sinImagenPor(m, k))}">Figma no mandó la imagen</small>` : ""}</span>`}
      ${ajena ? "" : `<span class="ct-bald-est ${esc(m.estado)}"></span>`}
      ${badge ? `<span class="ct-bald-tipo">${badge}</span>` : ""}
      <span class="ct-bald-dia">${fecha}${ajena ? " · " + esc(mesLabel(m.mes).slice(0, 3)) : ""}</span>
      ${pls.length > 1 ? `
        ${k > 0 ? `<span class="ct-bald-fl izq" data-feedpl="${m.id}:-1" title="Placa anterior">‹</span>` : ""}
        ${k < pls.length - 1 ? `<span class="ct-bald-fl der" data-feedpl="${m.id}:1" title="Placa siguiente">›</span>` : ""}
        <span class="ct-bald-pts">${pls.map((_, j) => `<i class="${j === k ? "on" : ""}"></i>`).join("")}</span>` : ""}
      ${ajena ? "" : `<span class="ct-bald-segs">${segs}</span>`}
    </button>`;
  }
  function pasarPlacaFeed(id, paso) {
    const m = MSGS.find(x => x.id === id) || PREV.find(x => x.id === id); if (!m) return;
    const n = placasDe(m).length;
    FEEDPL[id] = Math.max(0, Math.min(n - 1, (FEEDPL[id] || 0) + paso));
    pintar();
  }

  /* ---- Visor: las piezas en grande, una debajo de otra --------------------
     Tocar una baldosa abre el posteo como en un perfil de Instagram: se baja a
     la siguiente, y un carrusel se pasa de costado. La ficha queda a un botón. */
  function abrirVisor(id) {
    const lista = ordenFeed().todas;
    if (!lista.length) return;
    const pf = PERFIL_IG[CANAL] || PERFIL_IG.instagram;
    const av = `<span class="ct-vs-av ${pf.avatar || "oscuro"}">${pf.logo ? `<img src="${esc(pf.logo)}" alt="">` : esc(pf.nombre.charAt(0))}</span>`;
    // El texto como lo muestra Instagram: el usuario en negrita adelante y los # y @ en azul.
    const pie = txt => esc(txt).replace(/(^|[\s(])([#@][\p{L}\p{N}_.]+)/gu, '$1<span class="ct-vs-tag">$2</span>');
    const chip = est => `<span class="ct-est ${esc(est)}">${ESTADOS[est] ? ESTADOS[est].t : esc(est)}</span>`;
    const post = ({ m, ajena }) => {
      const pls = placasDe(m);
      const n = Math.max(1, pls.length);
      const f = aFecha(m.fecha);
      const fecha = `${DIA_CORTO[f.getDay()]} ${f.getDate()} de ${MES_NOMBRE[f.getMonth()]}`;
      const video = ((m.meta || {}).video || "").trim();
      const fotos = Array.from({ length: n }, (_, j) => {
        const img = imagenDe(m, j);
        return `<div class="ct-vs-foto">${img ? `<img src="${esc(img)}" alt="" loading="lazy">`
          : `<span class="ct-vs-ph">${esc(m.criterio || "Sin título")}${
              ajena ? "" : faltaFigma(m) ? `<small>Falta el link de Figma</small>`
              : sinImagenPor(m, j) ? `<small>${esc(sinImagenPor(m, j))}</small>` : ""}</span>`}</div>`;
      }).join("");
      const copy = String(m.copy || "").trim();
      const largo = copy.split("\n").length > 2 || copy.length > 120;
      // Arriba, una franja NUESTRA (estado, criterio, ficha); de ahí para abajo, el post
      // tal cual lo va a ver la gente en Instagram.
      return `<article class="ct-vs-post" data-vspost="${m.id}">
        <div class="ct-vs-trabajo">
          <div><b>${esc(m.criterio || "Sin título")}</b><small>${esc(fecha)}${ajena ? " · ya publicado" : ""}</small></div>
          ${ajena ? "" : chip(m.estado)}
          ${m.tipo === "reel" && esURL(video) ? `<a class="btn-mini" href="${esc(video)}" target="_blank" rel="noopener">▶ Video</a>` : ""}
          ${ajena ? "" : `<button class="btn-mini on" data-vsficha="${m.id}">Abrir la ficha</button>`}
        </div>
        <header class="ct-vs-cab">${av}<b>${esc(pf.usuario)}</b><span class="ct-vs-mas">${IG_ICO.mas}</span></header>
        <div class="ct-vs-media">
          <div class="ct-vs-tira" data-vstira>${fotos}</div>
          ${n > 1 ? `<button class="ct-vs-fl izq" data-vsfl="-1" title="Anterior" hidden>‹</button>
            <button class="ct-vs-fl der" data-vsfl="1" title="Siguiente">›</button>
            <span class="ct-vs-n">1/${n}</span>` : ""}
          ${m.tipo === "reel" ? `<span class="ct-vs-reel">▶ Reel</span>` : ""}
        </div>
        <div class="ct-vs-iconos">
          <span>${IG_ICO.corazon}${IG_ICO.comentar}${IG_ICO.compartir}</span>
          ${n > 1 ? `<div class="ct-vs-pts">${Array.from({ length: n }, (_, j) => `<i class="${j ? "" : "on"}"></i>`).join("")}</div>` : ""}
          <span>${IG_ICO.guardar}</span>
        </div>
        <div class="ct-vs-txt">
          ${copy ? `<div class="ct-vs-copy${largo ? " corto" : ""}"><b>${esc(pf.usuario)}</b> ${pie(copy)}</div>
            ${largo ? `<button class="ct-vs-vermas" data-vsmas>más</button>` : ""}` : ""}
          <div class="ct-vs-fecha">${esc(f.getDate() + " de " + MES_NOMBRE[f.getMonth()])}</div>
        </div>
      </article>`;
    };
    const ov = document.createElement("div");
    ov.className = "ct-visor";
    ov.innerHTML = `<button class="ct-vs-x" data-vsx title="Cerrar (Esc)">✕</button>
      <div class="ct-vs-col" data-vscol>${lista.map(post).join("")}</div>`;
    document.body.appendChild(ov);
    document.body.classList.add("ct-visor-abierto");
    const col = ov.querySelector("[data-vscol]");
    const destino = col.querySelector(`[data-vspost="${CSS.escape(id)}"]`);
    if (destino) col.scrollTop = destino.offsetTop - 12;

    const cerrar = () => { ov.remove(); document.body.classList.remove("ct-visor-abierto"); document.removeEventListener("keydown", tecla); };
    const actual = () => [...col.querySelectorAll("[data-vspost]")].find(a => a.offsetTop + a.offsetHeight / 2 > col.scrollTop) || null;
    const tecla = e => {
      if (e.key === "Escape") { cerrar(); return; }
      const a = actual(); if (!a) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const otro = e.key === "ArrowDown" ? a.nextElementSibling : a.previousElementSibling;
        if (otro) col.scrollTo({ top: otro.offsetTop - 12, behavior: "smooth" });
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault(); correr(a.querySelector("[data-vstira]"), e.key === "ArrowRight" ? 1 : -1);
      }
    };
    document.addEventListener("keydown", tecla);
    const correr = (tira, paso) => { if (tira) tira.scrollBy({ left: paso * tira.clientWidth, behavior: "smooth" }); };
    // El carrusel es una tira con scroll de costado: con el dedo se desliza solo;
    // acá sólo se mantienen al día el contador, los puntitos y las flechas.
    const alDia = tira => {
      const media = tira.parentElement, total = tira.children.length;
      const j = Math.round(tira.scrollLeft / Math.max(1, tira.clientWidth));
      const nn = media.querySelector(".ct-vs-n"); if (nn) nn.textContent = `${j + 1}/${total}`;
      const iz = media.querySelector(".izq"), de = media.querySelector(".der");
      if (iz) iz.hidden = j <= 0; if (de) de.hidden = j >= total - 1;
      media.parentElement.querySelectorAll(".ct-vs-pts i").forEach((p, q) => p.classList.toggle("on", q === j));
    };
    ov.querySelectorAll("[data-vstira]").forEach(tira => tira.addEventListener("scroll", () => alDia(tira), { passive: true }));
    // Cada carrusel arranca en la placa que se estaba viendo en la baldosa.
    ov.querySelectorAll("[data-vspost]").forEach(a => {
      const j = FEEDPL[a.dataset.vspost] || 0, tira = a.querySelector("[data-vstira]");
      if (j && tira) { tira.scrollLeft = j * tira.clientWidth; alDia(tira); }
    });
    ov.addEventListener("click", e => {
      const t = e.target;
      if (t === ov || t.closest("[data-vsx]")) { cerrar(); return; }
      const fl = t.closest("[data-vsfl]");
      if (fl) { correr(fl.parentElement.querySelector("[data-vstira]"), +fl.dataset.vsfl); return; }
      const vm = t.closest("[data-vsmas]");
      if (vm) { vm.previousElementSibling.classList.remove("corto"); vm.remove(); return; }
      const fi = t.closest("[data-vsficha]");
      if (fi) { cerrar(); FOCO = fi.dataset.vsficha; VISTA = "fichas"; pintar(); }
    });
  }

  /* ---- Historias: el visor de pantalla completa, como en el celular ----
     Una barrita por placa de la historia; se avanza sola, tocar a la derecha o a la
     izquierda pasa de placa, mantener apretado pausa, deslizar de costado cambia de
     historia y deslizar para abajo cierra. Lo nuestro (criterio, estado, ficha) va
     debajo, afuera de la pantalla, para que la historia se vea tal cual.        */
  const HIST_SEG = 6000;   // lo que dura cada placa, como Instagram con una imagen
  const historiasDelMes = () => MSGS.filter(m => m.tipo === "historia" && m.fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.orden || 0) - (b.orden || 0));

  function abrirHistorias(id) {
    const lista = historiasDelMes();
    if (!lista.length || document.querySelector(".ct-hist")) return;   // ya hay uno abierto
    const pf = PERFIL_IG[CANAL] || PERFIL_IG.instagram;
    const hoy = hoyISO();
    let hi = id ? Math.max(0, lista.findIndex(m => m.id === id))
      : Math.max(0, lista.findIndex(m => m.fecha >= hoy));
    let pj = 0, transcurrido = 0, pausa = false, ultimo = 0, raf = 0;

    const ov = document.createElement("div");
    ov.className = "ct-hist";
    document.body.appendChild(ov);
    document.body.classList.add("ct-visor-abierto");

    const total = () => Math.max(1, placasDe(lista[hi]).length);
    const pintarH = () => {
      const m = lista[hi], n = total(), f = aFecha(m.fecha);
      const img = imagenDe(m, pj);
      const vid = String((placasDe(m)[pj] || {}).video || "").trim();
      const emb = esURL(vid) ? driveEmbed(vid) : "";
      const motivo = faltaFigma(m) ? "Falta el link de Figma" : sinImagenPor(m, pj);
      ov.innerHTML = `
        <button class="ct-hist-lado izq" data-hpaso="-1" ${hi === 0 && pj === 0 ? "hidden" : ""} title="Anterior">‹</button>
        <div class="ct-hist-col">
          <div class="ct-hist-pantalla ${emb ? "con-video" : ""}" data-hpant>
            ${emb ? `<iframe src="${esc(emb)}" allow="autoplay; fullscreen" allowfullscreen title="Video de la historia"></iframe>`
              : img ? `<img src="${esc(img)}" alt="">`
              : `<div class="ct-hist-ph"><span>${esc(m.criterio || "Sin título")}</span>${motivo && !motivo.endsWith("…") ? `<small>${esc(motivo)}</small>` : ""}</div>`}
            <div class="ct-hist-arriba">
              <div class="ct-hist-barras">${Array.from({ length: n }, (_, j) =>
                `<i><b style="width:${j < pj ? 100 : 0}%"></b></i>`).join("")}</div>
              <div class="ct-hist-cab">
                <span class="ct-vs-av ${pf.avatar || "oscuro"}">${pf.logo ? `<img src="${esc(pf.logo)}" alt="">` : esc(pf.nombre.charAt(0))}</span>
                <b>${esc(pf.usuario)}</b>
                <span class="ct-hist-cuando">${esc(f.getDate() + " de " + MES_NOMBRE[f.getMonth()])}</span>
                <span class="ct-hist-mas">${IG_ICO.mas}</span>
                <button class="ct-hist-x" data-hx title="Cerrar (Esc)">✕</button>
              </div>
            </div>
            ${emb ? "" : `<div class="ct-hist-abajo">
              <span class="ct-hist-msj">Enviar mensaje…</span>${IG_ICO.corazon}${IG_ICO.compartir}
            </div>`}
            ${pausa ? `<span class="ct-hist-pausa">❚❚</span>` : ""}
          </div>
          <div class="ct-hist-trabajo">
            <div><b>${esc(m.criterio || "Sin título")}</b>
              <small>Historia ${hi + 1} de ${lista.length}${n > 1 ? ` · placa ${pj + 1} de ${n}` : ""}${emb ? " · video" : ""}</small></div>
            ${emb ? `<button class="btn-mini ct-hist-cel" data-hpaso="-1" title="Anterior">‹</button><button class="btn-mini ct-hist-cel" data-hpaso="1" title="Siguiente">›</button>` : ""}
            ${esURL(vid) && !emb ? `<a class="btn-mini" href="${esc(vid)}" target="_blank" rel="noopener">▶ Video</a>` : ""}
            ${`<span class="ct-est ${esc(m.estado)}">${ESTADOS[m.estado] ? ESTADOS[m.estado].t : esc(m.estado)}</span>`}
            <button class="btn-mini on" data-hficha="${m.id}">Abrir la ficha</button>
          </div>
        </div>
        <button class="ct-hist-lado der" data-hpaso="1" ${hi === lista.length - 1 && pj === n - 1 ? "hidden" : ""} title="Siguiente">›</button>`;
    };
    // Sólo se mueve el ancho de la barrita actual: repintar todo 60 veces por segundo
    // haría parpadear la imagen.
    const barra = () => { const b = ov.querySelectorAll(".ct-hist-barras b")[pj]; if (b) b.style.width = Math.min(100, transcurrido / HIST_SEG * 100) + "%"; };
    const ir = (nh, np) => {
      if (nh < 0) { nh = 0; np = 0; }
      if (nh >= lista.length) { cerrar(); return; }
      hi = nh; pj = np; transcurrido = 0; pintarH();
    };
    const paso = d => {
      const n = total();
      if (d > 0) { if (pj < n - 1) ir(hi, pj + 1); else ir(hi + 1, 0); }
      else if (pj > 0) ir(hi, pj - 1);
      else if (hi > 0) ir(hi - 1, Math.max(1, placasDe(lista[hi - 1]).length) - 1);
      else { transcurrido = 0; barra(); }
    };
    const historia = d => ir(hi + d, 0);
    const tic = t => {
      if (!ultimo) ultimo = t;
      const conVideo = !!ov.querySelector(".con-video");
      if (!pausa && !conVideo && !document.hidden) { transcurrido += t - ultimo; if (transcurrido >= HIST_SEG) paso(1); else barra(); }
      ultimo = t;
      if (ov.isConnected) raf = requestAnimationFrame(tic);
    };
    const tecla = e => {
      if (e.key === "Escape") cerrar();
      else if (e.key === "ArrowRight") paso(1);
      else if (e.key === "ArrowLeft") paso(-1);
      else if (e.key === "ArrowDown") historia(1);
      else if (e.key === "ArrowUp") historia(-1);
      else if (e.key === " ") { e.preventDefault(); pausa = !pausa; pintarH(); barra(); }
    };
    function cerrar() {
      cancelAnimationFrame(raf); ov.remove();
      document.body.classList.remove("ct-visor-abierto"); document.removeEventListener("keydown", tecla);
    }

    // Toque corto = pasar placa (según el lado); mantener = pausa; deslizar = cambiar
    // de historia o cerrar. Todo con pointer, así anda igual con el dedo y el mouse.
    let ini = null;
    ov.addEventListener("pointerdown", e => {
      if (!e.target.closest("[data-hpant]") || e.target.closest("button")) return;
      ini = { x: e.clientX, y: e.clientY, t: Date.now() };
      pausa = true;
    });
    ov.addEventListener("pointerup", e => {
      if (!ini) return;
      const dx = e.clientX - ini.x, dy = e.clientY - ini.y, dt = Date.now() - ini.t;
      const pant = ov.querySelector("[data-hpant]").getBoundingClientRect();
      ini = null; pausa = false;
      if (dy > 90 && Math.abs(dy) > Math.abs(dx)) { cerrar(); return; }
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { historia(dx < 0 ? 1 : -1); return; }
      if (dt < 300) paso(e.clientX - pant.left < pant.width / 3 ? -1 : 1);
    });
    ov.addEventListener("pointercancel", () => { ini = null; pausa = false; });
    ov.addEventListener("click", e => {
      const t = e.target;
      if (t === ov || t.closest("[data-hx]")) { cerrar(); return; }
      const hp = t.closest("[data-hpaso]");
      if (hp) { paso(+hp.dataset.hpaso); return; }
      const fi = t.closest("[data-hficha]");
      if (fi) { cerrar(); FOCO = fi.dataset.hficha; VISTA = "fichas"; pintar(); }
    });
    document.addEventListener("keydown", tecla);
    pintarH();
    raf = requestAnimationFrame(tic);
  }

  /* Arrastrar = cambiar el lugar en la grilla. Las FECHAS se quedan donde
     están y las piezas se acomodan a ellas: el mes sigue teniendo la misma
     cadencia, lo que cambia es qué sale cada día. */
  async function reordenarFeed(desdeId, hastaId) {
    if (!desdeId || desdeId === hastaId) return;
    const orden = MSGS.filter(m => m.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.orden || 0) - (a.orden || 0));
    const i = orden.findIndex(x => x.id === desdeId), j = orden.findIndex(x => x.id === hastaId);
    if (i < 0 || j < 0) return;
    const fechas = orden.map(x => x.fecha);
    const [mov] = orden.splice(i, 1); orden.splice(j, 0, mov);

    // Además de la fecha se guarda el ORDEN, que es lo que desempata dos piezas
    // del mismo día: sin esto, moverlas entre sí no quedaba guardado.
    const total = orden.length;
    const cambios = [];
    orden.forEach((m, k) => {
      const fecha = fechas[k], ord = total - 1 - k;
      if (m.fecha !== fecha || (m.orden || 0) !== ord) cambios.push({ id: m.id, fecha, orden: ord });
    });
    if (!cambios.length) return;
    try {
      await Promise.all(cambios.map(c => guardarCampos(c.id, { fecha: c.fecha, orden: c.orden })));
    } catch (e) { lkAviso("No se pudo mover la pieza. Puede que no tengas permiso."); return; }

    const nueva = (cambios.find(c => c.id === desdeId) || {}).fecha;
    FEEDNOTA = `«${recorte(mov.criterio || "La pieza", 40)}» pasó al ${nueva ? nueva.slice(8) + "/" + nueva.slice(5, 7) : "nuevo lugar"}` +
               ` · ${cambios.length} pieza${cambios.length > 1 ? "s" : ""} reacomodada${cambios.length > 1 ? "s" : ""}.`;
    await traerMes(MES); pintar();
    setTimeout(() => { if (FEEDNOTA) { FEEDNOTA = ""; if (VISTA === "feed") pintar(); } }, 6000);
  }

  /* Cambiar el día de una pieza — por arrastre en el calendario o por el
     selector de fecha de la ficha. A diferencia del feed (donde arrastrar
     reordena y la fecha NO se toca), acá el día de destino ES la fecha nueva. */
  async function moverFecha(id, nuevaFecha, avisoFicha) {
    const m = MSGS.find(x => x.id === id);
    MOVIENDO = "";
    if (!m || !nuevaFecha || m.fecha === nuevaFecha) { if (VISTA === "calendario") pintar(); return; }
    // La fecha manda: si cae en otro mes, la pieza se muda de mes también. Antes
    // sólo se tocaba `fecha` y la pieza quedaba colgada — seguía perteneciendo al
    // mes viejo y desaparecía de su calendario. Por eso "no dejaba" mover.
    const mesNuevo = nuevaFecha.slice(0, 7);
    const cambiaMes = mesNuevo !== m.mes;
    if (cambiaMes && !(await asegurarMes(mesNuevo))) {
      const q = `No se pudo abrir ${mesLabel(mesNuevo)} para mudar ${C().art} ${C().unidad}.`;
      if (avisoFicha) avisar(id, "No se pudo mover la fecha", false); else lkAviso(q);
      return;
    }
    try { await guardarCampos(id, cambiaMes ? { fecha: nuevaFecha, mes: mesNuevo } : { fecha: nuevaFecha }); }
    catch (e) {
      if (avisoFicha) avisar(id, "No se pudo mover la fecha", false);
      else lkAviso("No se pudo mover la fecha. Puede que no tengas permiso.");
      return;
    }
    const corta = nuevaFecha.slice(8) + "/" + nuevaFecha.slice(5, 7);
    const dice = cambiaMes ? `${corta} (${mesLabel(mesNuevo)})` : corta;
    // Si se mudó de mes hay que seguirla: quedarse en el mes viejo es verla desaparecer.
    if (cambiaMes) { MES = mesNuevo; await traerMeses(); }
    if (avisoFicha) {
      FOCO = id; await traerMes(MES); pintar();
      avisar(id, `Pasó al ${dice} ✓`, true); return;
    }
    CALNOTA = `«${recorte(m.criterio || "La pieza", 40)}» pasó al ${dice}.` +
      (cambiaMes ? ` Abrimos ${mesLabel(mesNuevo)} para que la sigas viendo.` : "");
    FOCO = cambiaMes ? id : FOCO;
    await traerMes(MES); pintar();
    setTimeout(() => { if (CALNOTA) { CALNOTA = ""; if (VISTA === "calendario") pintar(); } }, 8000);
  }

  /* El mes destino tiene que existir en contenidos_meses: la FK de contenidos es
     (mes, canal). Si nadie lo abrió todavía se crea en el acto, vacío — mover una
     pieza a octubre no puede depender de acordarse de crear octubre antes. */
  async function asegurarMes(mes) {
    if (MESES.some(x => x.mes === mes)) return true;
    const r = await fetch(url("contenidos_meses"), {
      method: "POST", headers: head({ Prefer: "return=representation,resolution=merge-duplicates" }),
      body: JSON.stringify([{
        mes, canal: CANAL, titulo: "", eyebrow: C().eyebrow(mes),
        brief: [{ h: "Objetivo", p: "" }, { h: "Recursos", p: "" }, { h: "Cadencia", p: "" }],
        autor: SES().nombre ? SES().nombre() : "", autor_email: SES().email ? SES().email() : "",
      }]),
    });
    if (r.ok) await traerMeses();
    return r.ok;
  }

  /* ---- Vista fichas ---- */
  /* Vista Fichas = LISTA + PANEL (sep 2026, a pedido del equipo: "están todas pegadas").
     A la izquierda, una fila por pieza (fecha, título, estado y a quién le toca); a la
     derecha, la pieza elegida completa — la misma ficha de siempre, con su edición,
     placas, sugerencias y comentarios. En celular se ve una cosa por vez. */
  const SEL = {};            // canal → id de la pieza abierta en el panel
  let VER_PANEL = false;     // celular: true = se muestra el panel en vez de la lista
  function fichasHTML(ed) {
    if (!MSGS.length) {
      return `<div class="empty"><div class="big"><span class="msi">edit</span></div><p>Este mes todavía no tiene ${C().unidadPl}.</p>
        ${ed ? `<button class="btn-primary" data-acc="nuevo-msg" style="margin-top:12px">＋ Agregar ${C().art === "una" ? "una nueva" : "un nuevo"} ${C().unidad}</button>` : ""}</div>`;
    }
    const norm = x => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const q = norm(BUSCA.trim());
    const lista = MSGS.filter(filtroActivo()).filter(m => !q || norm(`${m.criterio} ${m.objetivo} ${m.flag} ${m.copy}`).includes(q));
    if (!lista.length) {
      const t = (FILTROS.find(x => x.k === FILTRO) || {}).t || "";
      return `<div class="empty"><div class="big">✓</div><p>${q ? `Nada que coincida con «${esc(BUSCA)}».` : `Nada en «${esc(t)}».`}</p>
        <button class="btn-mini" data-filtro="todos" data-limpiar="1" style="margin-top:10px">Ver todo el mes</button></div>`;
    }
    // La abierta: la que eligió la persona; si no está en el recorte, la primera que le toca mover; si no, la primera.
    if (!lista.some(m => m.id === SEL[CANAL])) SEL[CANAL] = (lista.find(m => meToca(m)) || lista[0]).id;
    const m = lista.find(x => x.id === SEL[CANAL]);
    if (ABIERTOS[m.id] === undefined) ABIERTOS[m.id] = true;      // en el panel, el feedback se ve de entrada
    return (CALNOTA ? `<p class="ct-cal-nota">${esc(CALNOTA)}</p>` : "") +
      `<div class="ct-split ${VER_PANEL ? "ver-panel" : ""}">
        <div class="ct-lista" role="list">${lista.map(filaHTML).join("")}${ed ? agregarHTML() : ""}</div>
        <div class="ct-panel-pieza">
          <button class="ct-volver" data-volver="1">← ${C().art === "una" ? "Todas las" : "Todos los"} ${C().unidadPl}</button>
          ${fichaHTML(m, ed)}
        </div>
      </div>` + notaPie();
  }
  // Abajo de la lista: sumar otra pieza en blanco, sin fecha (se completa en la ficha).
  const agregarHTML = () => `<button class="ct-fila-add" data-acc="nuevo-msg">＋ Agregar ${C().art === "una" ? "una nueva" : "un nuevo"} ${esc(C().unidad)}</button>`;
  function filaHTML(m) {
    const f = m.fecha ? aFecha(m.fecha) : null;
    const coms = COMS[m.id] || [];
    const pend = coms.filter(c => c.tipo === "sugerencia" ? !c.decision : !c.resuelto).length;
    const t = turno(m);
    return `<button class="ct-fila ${m.id === SEL[CANAL] ? "on" : ""} ${meToca(m) ? "me-toca" : ""}" data-sel="${m.id}" role="listitem">
      <span class="ct-fila-f">${f ? `<b>${String(f.getDate()).padStart(2, "0")}/${String(f.getMonth() + 1).padStart(2, "0")}</b><small>${DIA_CORTO[f.getDay()].slice(0, 3)}</small>`
        : `<b class="sin">—/—</b><small>Sin fecha</small>`}</span>
      <span class="ct-fila-t"><b>${esc(m.criterio || "Sin título")}</b>
        <small>${CANAL === "mailing" ? esc(DESTINOS[destinoDe(m)] || "Sin destino") + (t || pend ? " · " : "") : ""}${t ? esc(t) : ""}${pend ? `${t ? " · " : ""}<span class="msi">chat_bubble</span>${pend}` : ""}</small></span>
      <span class="ct-est ${m.estado}">${ESTADOS[m.estado] ? ESTADOS[m.estado].t : esc(m.estado)}</span>
    </button>`;
  }

  /* ---- A quién le toca: el turno de cada pieza según su estado y los responsables ---- */
  // Mismo criterio que la función contenidos_pasar de la base: el papel manda; admin puede
  // todo; si el canal no tiene a nadie en ese papel, lo puede hacer cualquiera que edite.
  const esAdminC = () => !!(SES().rol && SES().rol() === "admin");
  const puedoHacer = () => papelesEn(CANAL).includes("hace") || esAdminC()
    || (puedeEditar() && !nombresDe(CANAL, "hace").length);
  const puedoRevisar = () => papelesEn(CANAL).includes("revisa") || esAdminC()
    || (puedeEditar() && !nombresDe(CANAL, "revisa").length);
  function turno(m) {
    const h = nombresDe(CANAL, "hace").join(", "), r = nombresDe(CANAL, "revisa").join(", ");
    return ({
      borrador: h ? `La arma ${h}` : "",
      revision: r ? `Espera el feedback de ${r}` : "Espera feedback",
      cambios: h ? `Ajustes para ${h}` : "Tiene ajustes para hacer",
      aprobado: h ? `La publica ${h}` : "Lista para publicar",
      calendarizado: "Programada en la red",
      publicado: "",
    })[m.estado] || "";
  }
  // ¿La tengo que mover yo? (resalta la fila y elige qué abrir primero)
  function meToca(m) {
    const p = papelesEn(CANAL);
    if (m.estado === "revision") return p.includes("revisa");
    if (["borrador", "cambios", "aprobado"].includes(m.estado)) return p.includes("hace");
    return false;
  }

  // Una sola vez al pie, en vez de repetir la aclaración en cada ficha.
  const notaPie = () => CANAL === "mailing" ? "" : NOTA_PIE;
  const NOTA_PIE = `<p class="ct-nota">Los <b>*asteriscos*</b> son la negrita de WhatsApp: van tal cual en el mensaje y se copian con él.</p>`;

  // Destino del mail: el único dato propio de Mailing en la ficha. Sin elegir, Resultados no sabe qué conversión pedir.
  function destinoHTML(m, ed) {
    const d = destinoDe(m);
    if (!ed) return `<span class="ct-pill ${d ? "" : "sin-destino"}">${d ? DESTINOS[d] : "Sin destino"}</span>`;
    return `<select class="ct-tipo ${d ? "" : "sin-destino"}" data-tipo="${m.id}" title="A qué público va este mail">
      ${d ? "" : `<option value="" selected disabled>Elegí el destino</option>`}
      ${Object.keys(DESTINOS).map(k => `<option value="${k}" ${d === k ? "selected" : ""}>${DESTINOS[k]}</option>`).join("")}
    </select>`;
  }

  /* ---- Mailing: el mail es un archivo ---------------------------------------
     Casi siempre es un .html (hecho en Claude Design); a veces, varias imágenes apiladas.
     El archivo va al bucket privado `mailing` (ver 2026-10-03-mailing-archivos.sql) y en la
     fila queda sólo la referencia: meta.html = {path,nombre,tam,ts} · meta.imgs = [{…}] en orden.
     La vista previa es un iframe SIN scripts: lo que suba el equipo se ve, no se ejecuta.   */
  const BUCKET_MAIL = "mailing";
  const sto = p => `${SES().sbUrl}/storage/v1/${p}`;
  const MAIL_TXT = {};      // path -> texto del .html (vive lo que dure la pestaña)
  const MAIL_IMG = {};      // path -> URL local de la imagen
  const MAIL_VISTA = {};    // id -> "escritorio" | "celular"
  const MAIL_MAX = 25 * 1024 * 1024;
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  const nombreSeguro = n => String(n || "archivo").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
  const mailHtml = m => (m.meta || {}).html || null;
  const mailImgs = m => Array.isArray((m.meta || {}).imgs) ? m.meta.imgs : [];

  function mailHTML(m, ed) {
    const meta = m.meta || {}, h = mailHtml(m), imgs = mailImgs(m);
    const e = ed ? ' contenteditable="true" spellcheck="false"' : "";
    const vista = MAIL_VISTA[m.id] || "escritorio";
    const hay = !!(h || imgs.length);
    const fecha = r => r.ts ? ` · ${String(r.ts).slice(8, 10)}/${String(r.ts).slice(5, 7)}` : "";
    return `<div class="ct-body ct-mail">
      <dl class="ct-mail-datos">
        <div><dt>Preheader</dt><dd${e} data-c="meta.preheader">${esc(meta.preheader || "")}</dd></div>
        ${meta.notas || ed ? `<div><dt>Notas</dt><dd${e} data-c="meta.notas">${esc(meta.notas || "")}</dd></div>` : ""}
      </dl>
      <div class="ct-mail-blk">
        <div class="ct-mail-cab">
          <h5>El mail</h5>
          ${hay ? `<span class="ct-mail-vista" role="group" aria-label="Cómo se ve">
            <button data-mailvista="${m.id}:escritorio" class="${vista === "escritorio" ? "on" : ""}"><span class="msi">desktop_windows</span> Escritorio</button>
            <button data-mailvista="${m.id}:celular" class="${vista === "celular" ? "on" : ""}"><span class="msi">smartphone</span> Celular</button></span>` : ""}
          ${h ? `<button class="btn-mini" data-mailcopiar="${m.id}" title="Copiar el código para pegarlo en Odoo">⧉ Copiar el HTML</button>` : ""}
          ${ed ? `<label class="btn-mini on ct-mail-subir">⬆ ${hay ? "Subir otro archivo" : "Subir el mail"}
            <input type="file" hidden multiple accept=".html,.htm,text/html,image/*" data-mailfile="${m.id}"></label>` : ""}
          <span class="ct-mail-estado" data-mailestado="${m.id}"></span>
        </div>
        ${hay ? `<div class="ct-mail-lienzo ${vista}">
          ${h ? `<iframe class="ct-mail-frame" title="Vista previa del mail" sandbox="allow-same-origin allow-popups" data-mailpath="${esc(h.path)}"></iframe>` : ""}
          ${imgs.map((im, i) => `<div class="ct-mail-img">
              <img alt="${esc(im.nombre)}" data-mailimg="${esc(im.path)}">
              ${ed ? `<span class="ct-mail-imgacc"><button data-mailmover="${m.id}:${i}:-1" ${i === 0 ? "disabled" : ""} title="Subir un lugar">↑</button>
                <button data-mailmover="${m.id}:${i}:1" ${i === imgs.length - 1 ? "disabled" : ""} title="Bajar un lugar">↓</button>
                <button data-mailquitar="${m.id}:img:${i}" title="Quitar esta imagen">✕</button></span>` : ""}
            </div>`).join("")}
        </div>
        <p class="ct-mail-pie">${h ? `<b>${esc(h.nombre)}</b> · ${kb(h.tam || 0)}${fecha(h)}${ed ? ` <button class="btn-mini peligro" data-mailquitar="${m.id}:html" title="Quitar el .html">✕ Quitar</button>` : ""} · ` : ""}La vista previa es aproximada: Gmail y Outlook pueden verlo distinto. Probalo con el envío de prueba de Odoo.</p>`
        : `<p class="ct-mail-vacio">${ed ? "Todavía no está el mail. Subí el archivo <b>.html</b> (o las imágenes, en orden) y se ve acá." : "Todavía no subieron el mail."}</p>`}
      </div>
    </div>`;
  }

  // Después de cada pintada: trae los archivos y los muestra. Los .html van en un iframe sin scripts.
  async function cargarMail() {
    const cont = caja(); if (!cont) return;
    for (const fr of cont.querySelectorAll("iframe[data-mailpath]")) {
      const path = fr.dataset.mailpath;
      try {
        if (MAIL_TXT[path] == null) {
          const r = await fetch(sto(`object/authenticated/${BUCKET_MAIL}/${encodeURI(path)}`), { headers: head() });
          if (!r.ok) throw new Error("sin archivo");
          MAIL_TXT[path] = await r.text();
        }
        const medir = () => { try { fr.style.height = Math.max(240, fr.contentDocument.documentElement.scrollHeight + 4) + "px"; } catch (e) { } };
        fr.onload = () => { medir(); setTimeout(medir, 700); };
        fr.srcdoc = `<base target="_blank">` + MAIL_TXT[path];
      } catch (e) {
        fr.insertAdjacentHTML("afterend", `<p class="ct-mail-vacio">No se pudo traer el archivo. Probá recargar la página.</p>`); fr.remove();
      }
    }
    for (const im of cont.querySelectorAll("img[data-mailimg]")) {
      const path = im.dataset.mailimg;
      try {
        if (!MAIL_IMG[path]) {
          const r = await fetch(sto(`object/authenticated/${BUCKET_MAIL}/${encodeURI(path)}`), { headers: head() });
          if (!r.ok) throw new Error("sin archivo");
          MAIL_IMG[path] = URL.createObjectURL(await r.blob());
        }
        im.src = MAIL_IMG[path];
      } catch (e) { im.alt = "No se pudo traer la imagen"; }
    }
  }

  async function subirMail(id, files) {
    const m = MSGS.find(x => x.id === id); if (!m) return;
    const estado = caja().querySelector(`[data-mailestado="${id}"]`);
    const dec = t => { if (estado) estado.textContent = t; };
    const meta = JSON.parse(JSON.stringify(m.meta || {}));
    const sobran = [];   // el .html anterior se reemplaza: se borra del bucket al final
    let n = 0;
    for (const f of files) {
      const esHtml = /\.html?$/i.test(f.name) || f.type === "text/html";
      const esImg = /^image\//.test(f.type);
      if (!esHtml && !esImg) { dec(`«${f.name}» no es .html ni imagen: se salteó.`); continue; }
      if (f.size > MAIL_MAX) { dec(`«${f.name}» pesa más de 25 MB: se salteó.`); continue; }
      dec(`Subiendo ${f.name}…`);
      const path = `${id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${nombreSeguro(f.name)}`;
      const r = await fetch(sto(`object/${BUCKET_MAIL}/${encodeURI(path)}`), {
        method: "POST", headers: head({ "Content-Type": esHtml ? "text/html; charset=utf-8" : f.type, "x-upsert": "false" }), body: f });
      if (!r.ok) { lkAviso(`No se pudo subir «${f.name}».`); continue; }
      const ref = { path, nombre: f.name, tam: f.size, ts: new Date().toISOString() };
      if (esHtml) { if (meta.html) sobran.push(meta.html.path); meta.html = ref; }
      else meta.imgs = (Array.isArray(meta.imgs) ? meta.imgs : []).concat([ref]);
      n++;
    }
    if (n) {
      try { await guardarCampos(id, { meta }); } catch (e) { lkAviso("Se subió el archivo pero no se pudo guardar en la ficha."); }
      borrarMail(sobran);
    }
    pintar();
  }
  async function borrarMail(paths) {
    if (!paths.length) return;
    try { await fetch(sto(`object/${BUCKET_MAIL}`), { method: "DELETE", headers: head(), body: JSON.stringify({ prefixes: paths }) }); }
    catch (e) { /* queda huérfano en el bucket: no rompe nada */ }
  }
  async function quitarMail(id, cual, i) {
    const m = MSGS.find(x => x.id === id); if (!m) return;
    const meta = JSON.parse(JSON.stringify(m.meta || {}));
    let ref;
    if (cual === "html") { ref = meta.html; delete meta.html; }
    else { ref = (meta.imgs || [])[i]; meta.imgs = (meta.imgs || []).filter((_, k) => k !== i); }
    if (!ref || !(await lkConfirmar(`¿Quitar «${ref.nombre}» de este envío?`, { ok: "Quitar", peligro: true }))) return;
    try { await guardarCampos(id, { meta }); borrarMail([ref.path]); pintar(); }
    catch (e) { lkAviso("No se pudo quitar el archivo."); }
  }
  async function moverMail(id, i, d) {
    const m = MSGS.find(x => x.id === id); if (!m) return;
    const meta = JSON.parse(JSON.stringify(m.meta || {})), l = meta.imgs || [], j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]]; meta.imgs = l;
    try { await guardarCampos(id, { meta }); pintar(); } catch (e) { lkAviso("No se pudo reordenar."); }
  }
  async function copiarHtmlMail(id) {
    const m = MSGS.find(x => x.id === id), h = m && mailHtml(m); if (!h) return;
    try {
      if (MAIL_TXT[h.path] == null) {
        const r = await fetch(sto(`object/authenticated/${BUCKET_MAIL}/${encodeURI(h.path)}`), { headers: head() });
        if (!r.ok) throw new Error("sin archivo");
        MAIL_TXT[h.path] = await r.text();
      }
      await navigator.clipboard.writeText(MAIL_TXT[h.path]);
      avisar(id, "HTML copiado ✓", true);
    } catch (e) { avisar(id, "No se pudo copiar el HTML", false); }
  }

  function fichaHTML(m, ed) {
    const f = m.fecha ? aFecha(m.fecha) : null;
    const e = ed ? ' contenteditable="true" spellcheck="false"' : "";
    const coms = COMS[m.id] || [];
    const pendCom = coms.filter(c => c.tipo !== "sugerencia" && !c.resuelto).length;
    const pendSug = coms.filter(c => c.tipo === "sugerencia" && !c.decision).length;
    const vars = Array.isArray(m.variantes) ? m.variantes : [];

    return `<article class="ct-msg" data-id="${m.id}">
      <div class="ct-msg-bar">
        ${f ? `<span class="ct-fecha ${ed ? "editable" : ""}" title="${ed ? "Cambiar el día" : ""}">${String(f.getDate()).padStart(2, "0")}/${String(f.getMonth() + 1).padStart(2, "0")}
          <small>${DIA_CORTO[f.getDay()]}</small>
          ${ed ? `<input type="date" class="ct-fecha-input" value="${m.fecha}" data-fechainput="${m.id}">` : ""}</span>
        <span class="ct-cuando ${cuando(m.fecha).c}">${cuando(m.fecha).t}</span>`
        : `<span class="ct-fecha sin ${ed ? "editable" : ""}" title="${ed ? "Elegir el día" : ""}">${ed ? '<span class="msi">calendar_month</span> Poner fecha' : "Sin fecha"}
          ${ed ? `<input type="date" class="ct-fecha-input" value="" data-fechainput="${m.id}">` : ""}</span>`}
        <span class="ct-crit"${e} data-ph="Título" data-c="criterio">${esc(m.criterio || "")}</span>
        <span class="ct-obj"${e} data-ph="Objetivo" data-c="objetivo">${esc(m.objetivo || "")}</span>
        ${m.flag ? `<span class="ct-flag"${e} data-c="flag">${esc(m.flag)}</span>` : ""}
        ${CANAL === "mailing" ? destinoHTML(m, ed) : ""}
        <span class="ct-est ${m.estado}">${ESTADOS[m.estado] ? ESTADOS[m.estado].t : esc(m.estado)}</span>
      </div>

      ${CANAL === "mailing" ? mailHTML(m, ed) : vars.length ? "" : cuerpoHTML(m, "", ed, m)}

      ${vars.length ? `<div class="ct-vars">
        <p class="ct-lead"${e} data-c="lead">${esc(m.lead || "")}</p>
        ${vars.map((v, i) => `<details class="ct-v" ${i === 0 ? "open" : ""}>
          <summary><span${e} data-c="variantes.${i}.titulo">${esc(v.titulo || `Variante ${i + 1}`)}</span>
            ${ed ? `<button class="ct-v-del" data-delvar="${i}" title="Eliminar esta variante">✕</button>` : ""}</summary>
          ${cuerpoHTML(v, `variantes.${i}.`, ed, m)}
        </details>`).join("")}
        ${ed ? `<button class="btn-mini" data-addvar="1">+ Variante</button>` : ""}
      </div>` : ""}

      ${placasHTML(m, ed)}

      <div class="ct-pie">
        <button class="btn-mini ${ABIERTOS[m.id] ? "on" : ""}" data-coms="${m.id}">
          ${pendSug ? `<span class="ct-badge sug">✎ ${pendSug}</span>` : ""}
          ${pendCom ? `<span class="ct-badge"><span class="msi">chat_bubble</span>${pendCom}</span>` : ""}
          ${!pendSug && !pendCom ? `<span class="msi">chat_bubble</span> Comentarios${coms.length ? ` (${coms.length})` : ""}` : "sin resolver"}</button>
        <button class="btn-mini" data-copiar="${m.id}" title="${CANAL === "mailing" ? "Copiar el asunto y el preheader" : "Copiar el mensaje listo para pegar en WhatsApp"}">⧉ ${CANAL === "mailing" ? "Copiar el asunto" : "Copiar"}</button>
        <span class="ct-guardado" data-guardado="${m.id}"></span>
        <div class="ct-acciones">${accionesHTML(m, ed)}</div>
      </div>
      ${ABIERTOS[m.id] ? comentariosHTML(m) : ""}
    </article>`;
  }

  /* ---- Las placas dentro de la ficha (sólo Instagram) --------------------
     En la grilla se ve UNA placa, como en Instagram. Acá se ven todas, y cada
     una se aprueba sola: "la foto 3 no, el resto sí" es lo que se dice de
     verdad de un carrusel. El copy también se aprueba aparte.
     Regla heredada de WhatsApp: con comentarios sin resolver no se aprueba —
     pero acá traban SÓLO su placa, no la pieza entera.                       */
  function placasHTML(m, ed) {
    if (!esIG(CANAL)) return "";
    const pls = placasDe(m);
    const TIPOS = { post: "Post", carrusel: "Carrusel", reel: "Reel", historia: "Historia" };
    // Un reel es un video: la placa es su MINIATURA (la portada que queda en el
    // perfil, de Figma) y el video va aparte, como link de Drive.
    const reel = m.tipo === "reel";
    // Una historia mezcla imágenes y videos: cada placa puede llevar el suyo (nov 2026).
    const historia = m.tipo === "historia";
    const tipoSel = ed ? `<select class="ct-tipo" data-tipo="${m.id}" title="Cómo se publica">
          ${Object.keys(TIPOS).map(k => `<option value="${k}" ${(m.tipo || "post") === k ? "selected" : ""}>${TIPOS[k]}</option>`).join("")}
        </select>` : `<span class="ct-pill">${TIPOS[m.tipo] || "Post"}</span>`;

    if (!pls.length) {
      return `<div class="ct-placas-blk vacio">
        <div class="ct-placas-cab"><h5>${reel ? "El reel" : "La pieza"}</h5>${tipoSel}</div>
        <p>${reel
          ? "Este reel todavía no tiene miniatura. La miniatura es la portada que se ve en el perfil: se carga con el link de su frame en Figma."
          : "Esta pieza todavía no tiene placas. Cada placa se carga con el link de su frame en Figma, y de ahí sale la imagen."}</p>
        ${ed ? `<button class="btn-mini" data-addplaca="1">${reel ? "+ Sumar la miniatura de Figma" : "+ Agregar la primera placa"}</button>` : ""}
      </div>
      ${reel ? videoHTML(m, ed) : ""}`;
    }

    const i = Math.min(PLACA[m.id] || 0, pls.length - 1);
    const act = pls[i] || {};
    const traba = comsPlaca(m, i + 1).length;
    const e = ed ? ' contenteditable="true" spellcheck="false"' : "";
    const chip = est => `<span class="ct-est ${esc(est)}">${ESTADOS[est] ? ESTADOS[est].t : esc(est)}</span>`;

    return `<div class="ct-placas-blk">
      <div class="ct-placas-cab">
        <h5>${reel ? "El reel" : historia ? (pls.length > 1 ? `Historia de ${pls.length} placas` : "La historia") : pls.length > 1 ? `Carrusel de ${pls.length} placas` : "La pieza"}</h5>
        ${tipoSel}

      </div>

      <div class="ct-placas">
        ${pls.map((p, n) => {
          const img = imagenDe(m, n);
          const c = comsPlaca(m, n + 1).length;
          return `<button class="ct-placa ${n === i ? "on" : ""}" data-placa="${m.id}:${n}" title="${esc(p.pie || "Placa " + (n + 1))}">
            ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="ph">${conFigma(m, p) ? n + 1 : placaOk(m, p) ? "▶ Video" : "Sin link"}</span>`}
            <span class="ct-placa-est ${esc(p.estado || "borrador")}"></span>
            ${c ? `<span class="ct-placa-pin">${c}</span>` : ""}
            ${historia && esURL(p.video) ? `<span class="ct-placa-vid" title="Tiene video">▶</span>` : ""}
            <span class="ct-placa-n">${n + 1}</span>
          </button>`;
        }).join("")}
        ${ed && !reel ? `<button class="ct-placa mas" data-addplaca="1" title="Sumar una placa">+</button>` : ""}
      </div>

      <div class="ct-placa-cap">
        ${chip(act.estado || "borrador")}
        <b>${reel ? (pls.length > 1 ? `Miniatura ${i + 1} de ${pls.length}` : "Miniatura") : pls.length > 1 ? `Placa ${i + 1} de ${pls.length}` : "Imagen"}</b>
        <span class="ct-placa-pie"${e} data-c="placas.${i}.pie">${esc(act.pie || "")}</span>
        ${traba ? `<span class="ct-placa-traba">· ${traba} comentario${traba > 1 ? "s" : ""} sin resolver acá</span>` : ""}
      </div>

      ${ed ? `<label class="ct-figma ${placaOk(m, act) ? "" : "falta"}">
          <span>Link de Figma${reel ? " de la miniatura" : ""} ${historia ? `<b class="tenue">o el video de abajo</b>` : "<b>obligatorio</b>"}</span>
          <input type="url" data-figmalink="${m.id}:${i}" value="${esc(figmaUrl(m, act))}"
            placeholder="Pegá acá el link del frame de ${reel ? "la miniatura" : "esta placa"}" spellcheck="false" autocomplete="off">
        </label>` : ""}
      ${figmaUrl(m, act) ? `<p class="ct-placa-figma">
          <a href="${esc(figmaUrl(m, act))}" target="_blank" rel="noopener">◈ Abrir el frame en Figma</a>
          <span class="tenue">${
            act.png && !esURL(act.png)
              ? `Imagen congelada${act.png_ts ? " el " + String(act.png_ts).slice(8, 10) + "/" + String(act.png_ts).slice(5, 7) : ""}: esto es lo que se aprobó, aunque el frame haya cambiado después.`
            : esc(sinImagenPor(m, i) || "La imagen se trae de Figma y se congela al aprobar esta placa.")
          }</span></p>`
        : historia && placaOk(m, act) ? `<p class="ct-placa-figma tenue">Esta placa es un video: no hace falta Figma (si querés una portada, pegá el link del frame arriba).</p>`
        : historia ? `<p class="ct-placa-figma falta">Esta placa necesita el link de Figma o el del video en Drive (abajo). <span class="tenue">${esc(FIGMA_AYUDA)}</span></p>`
        : `<p class="ct-placa-figma falta">Esta placa todavía no tiene el link de Figma: sin él no se ve el diseño y la pieza no puede pedir feedback. <span class="tenue">${esc(FIGMA_AYUDA)}</span></p>`}

      ${historia ? videoPlacaHTML(m, i, ed) : ""}
      ${ed ? `<div class="ct-placa-accs">
        <button class="btn-mini peligro" data-delplaca="${m.id}:${i}" title="Eliminar esta placa">✕ Eliminar ${reel ? "miniatura" : "placa"}</button>
      </div>` : ""}
      ${reel ? videoHTML(m, ed) : ""}
    </div>`;
  }

  // El video del reel vive en Drive (pesa demasiado para la base): acá va el link.
  // Acepta también drive.usercontent.google.com y el link pegado sin "https://".
  const conProto = s => { s = String(s || "").trim(); return s && !/^https?:\/\//i.test(s) && /^[\w.-]*google\.com\//i.test(s) ? "https://" + s : s; };
  const esDrive = s => { try { return /(^|\.)(drive|docs|drive\.usercontent)\.google\.com$/i.test(new URL(conProto(s)).hostname); } catch (e) { return false; } };
  function videoHTML(m, ed) {
    const v = ((m.meta || {}).video || "").trim();
    return `<div class="ct-video">
      ${ed ? `<label class="ct-figma ct-video-in">
          <span>Video en Drive</span>
          <input type="url" data-videolink="${m.id}" value="${esc(v)}"
            placeholder="Pegá acá el link del video en Google Drive" spellcheck="false" autocomplete="off">
        </label>` : ""}
      ${esURL(v) ? `<p class="ct-placa-figma"><a href="${esc(v)}" target="_blank" rel="noopener">▶ Ver el video en Drive</a>
          <span class="tenue">En Drive, el video tiene que estar compartido con quien revisa.</span></p>`
        : `<p class="ct-placa-figma tenue">${ed ? "Todavía no hay link del video. En Drive: clic derecho sobre el video → Compartir → Copiar vínculo." : "Todavía no hay link del video."}</p>`}
    </div>`;
  }
  async function guardarVideo(pid, valor, inp) {
    const m = MSGS.find(x => x.id === pid); if (!m) return;
    const meta = m.meta || {};
    const v = conProto(valor);
    if (v === (meta.video || "")) return;
    if (v && !esDrive(v)) {
      if (inp) inp.value = meta.video || "";
      lkAviso("Ese link no es de Google Drive\n\nEn Drive: clic derecho sobre el video → Compartir → Copiar vínculo, y pegalo acá.");
      return;
    }
    avisar(pid, "Guardando…", false);
    try { await guardarCampo(pid, "meta", Object.assign({}, meta, { video: v })); }
    catch (e) { if (inp) inp.value = meta.video || ""; avisar(pid, "No se pudo guardar", false); return; }
    avisar(pid, v ? "Link del video guardado ✓" : "Link del video borrado", true);
    pintar();
  }
  // En una historia el video va POR PLACA (placas[i].video), opcional: la placa de
  // Figma sigue siendo la portada, y si hay video el visor de historias lo pasa.
  function videoPlacaHTML(m, i, ed) {
    const v = String((placasDe(m)[i] || {}).video || "").trim();
    return `<div class="ct-video">
      ${ed ? `<label class="ct-figma ct-video-in">
          <span>Video en Drive <b class="tenue">opcional</b></span>
          <input type="url" data-videoplaca="${m.id}:${i}" value="${esc(v)}"
            placeholder="Si esta placa es un video, pegá acá el link de Google Drive" spellcheck="false" autocomplete="off">
        </label>` : ""}
      ${esURL(v) ? `<p class="ct-placa-figma"><a href="${esc(v)}" target="_blank" rel="noopener">▶ Ver el video en Drive</a>
          <span class="tenue">Se reproduce en «▶ Historias». En Drive tiene que estar compartido con quien revisa.</span></p>`
        : ed ? `<p class="ct-placa-figma tenue">Si esta placa se sube como video, pegá el link. En Drive: clic derecho sobre el video → Compartir → Copiar vínculo.</p>` : ""}
    </div>`;
  }
  async function guardarVideoPlaca(pid, n, valor, inp) {
    const m = MSGS.find(x => x.id === pid); if (!m) return;
    const pls = placasDe(m).slice(); const p = pls[n]; if (!p) return;
    const v = conProto(valor);
    if (v === (p.video || "")) return;
    if (v && !esDrive(v)) {
      if (inp) inp.value = p.video || "";
      lkAviso("Ese link no es de Google Drive\n\nEn Drive: clic derecho sobre el video → Compartir → Copiar vínculo, y pegalo acá.");
      return;
    }
    pls[n] = Object.assign({}, p, { video: v });
    avisar(pid, "Guardando…", false);
    try { await guardarCampo(pid, "placas", pls); }
    catch (e) { if (inp) inp.value = p.video || ""; avisar(pid, "No se pudo guardar", false); return; }
    avisar(pid, v ? "Link del video guardado ✓" : "Link del video borrado", true);
    pintar();
  }
  // Para verlo adentro de la app: Drive deja embeber /file/d/<id>/preview.
  function driveEmbed(s) {
    try {
      const u = new URL(String(s).trim());
      const id = (u.pathname.match(/\/file\/d\/([\w-]+)/) || [])[1] || u.searchParams.get("id");
      return id ? `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview` : "";
    } catch (e) { return ""; }
  }

  function cuerpoHTML(o, pre, ed, m) {
    const e = ed ? ' contenteditable="true" spellcheck="false"' : "";
    const meta = o.meta || {};
    const enc = o.encuesta;
    const campo = (t, k) => `<div><dt>${t}</dt><dd${e} data-c="${pre}meta.${k}">${esc(meta[k] || "")}</dd></div>`;
    // Con sugerencias a la vista el copy NO es editable: el texto en pantalla ya
    // no es el texto guardado, y tipear encima lo corrompería. Se resuelven y vuelve.
    const sugs = m ? sugsDe(m, pre + "copy") : [];
    const eCopy = (ed && !sugs.length) ? e : "";
    return `<div class="ct-body">
      <div class="ct-copy ${sugs.length ? "con-sugs" : ""}"${eCopy} data-c="${pre}copy" data-raw="1">${copyConSugs(o.copy || "", sugs)}</div>
      ${sugs.length ? `<p class="ct-sug-aviso">✎ ${sugs.length} sugerencia${sugs.length > 1 ? "s" : ""} sin resolver — el copy se desbloquea al aceptarlas o descartarlas.</p>` : ""}
      <div class="ct-meta">
        ${enc ? encuestaHTML(enc, pre, ed)
          : ed && CANAL === "whatsapp" ? `<button class="btn-mini ct-poll-add" data-encadd="${pre}"><span class="msi">poll</span> Agregar encuesta</button>` : ""}
        <dl>
          ${campo("Imagen", "imagen")}
          ${meta.link || ed ? `<div><dt>Link</dt><dd${e} data-c="${pre}meta.link">${esc(meta.link || "")}</dd></div>` : ""}
          ${campo("CTA", "cta")}
          ${meta.notas || ed ? `<div><dt>Notas</dt><dd${e} data-c="${pre}meta.notas">${esc(meta.notas || "")}</dd></div>` : ""}
        </dl>
      </div>
    </div>`;
  }

  /* Encuesta de WhatsApp (oct 2026): antes sólo entraba importando un .json. Se arma
     igual que en WhatsApp: pregunta, de 2 a 12 opciones y si se puede elegir más de una.
     Vive en `encuesta` (o en `variantes.N.encuesta`) como {q, hint, opciones, multiple}. */
  const ENC_MAX = 12;
  function encuestaHTML(enc, pre, ed) {
    const e = ed ? ' contenteditable="true" spellcheck="false"' : "";
    const ops = Array.isArray(enc.opciones) ? enc.opciones : [];
    return `<div class="ct-poll" data-enc="${pre}">
      <div class="ct-poll-top"><span class="ct-poll-tit"><span class="msi">poll</span> Encuesta</span>
        ${ed ? `<span class="ct-poll-ctrl"><label class="ct-poll-multi"><input type="checkbox" data-encmulti="${pre}" ${enc.multiple ? "checked" : ""}> Varias respuestas</label>
               <button class="ct-poll-x" data-encdel="${pre}" title="Quitar la encuesta">✕</button></span>`
             : `<span class="ct-poll-multi">${enc.multiple ? "Varias respuestas" : "Una sola respuesta"}</span>`}</div>
      <p class="q"${e} data-ph="Pregunta de la encuesta" data-c="${pre}encuesta.q">${esc(enc.q || "")}</p>
      ${enc.hint || ed ? `<p class="hint"${e} data-ph="Aclaración para el equipo (opcional, no sale en WhatsApp)" data-c="${pre}encuesta.hint">${esc(enc.hint || "")}</p>` : ""}
      <ol>${ops.map((op, i) => `<li><span${e} data-ph="Opción ${i + 1}" data-c="${pre}encuesta.opciones.${i}">${esc(op)}</span>${
        ed && ops.length > 2 ? `<button class="ct-poll-x" data-encquitar="${pre}|${i}" title="Quitar esta opción">✕</button>` : ""}</li>`).join("")}</ol>
      ${ed && ops.length < ENC_MAX ? `<button class="btn-mini ct-poll-mas" data-encmas="${pre}">+ Opción</button>` : ""}
    </div>`;
  }
  async function cambiarEncuesta(id, pre, fn, foco) {
    const m = MSGS.find(x => x.id === id); if (!m) return;
    const ruta = `${pre}encuesta`;
    const actual = leerCampo(m, ruta);
    let copia = actual ? JSON.parse(JSON.stringify(actual)) : null;
    // Lo que está en pantalla manda: si recién escribiste una opción y tocaste "+ Opción",
    // el guardado de ese campo puede no haber vuelto todavía y se perdería.
    if (copia) document.querySelectorAll(`.ct-msg[data-id="${id}"] [data-c^="${ruta}."]`).forEach(el => {
      const k = el.dataset.c.slice(ruta.length + 1).split(".");
      if (k[0] === "opciones") { if (Array.isArray(copia.opciones)) copia.opciones[+k[1]] = el.textContent; }
      else copia[k[0]] = el.textContent;
    });
    const nueva = fn(copia);
    const { col, val } = conCampo(m, ruta, nueva);
    try { await guardarCampo(id, col, val); }
    catch (e) { lkAviso("No se pudo guardar la encuesta."); return; }
    pintar();
    if (foco) {
      const el = document.querySelector(`.ct-msg[data-id="${id}"] [data-c="${ruta}.${foco}"]`);
      if (el) el.focus();
    }
  }

  /* El flujo (sep 2026): Borrador → Precisa feedback → Con ajustes ↺ / Listo para publicar → Publicado.
     Cada botón llama a la función contenidos_pasar de la base, que valida el papel:
     quien HACE pide feedback y publica; quien REVISA decide. A quien no le toca, se le dice a quién. */
  function accionesHTML(m, ed) {
    const coms = COMS[m.id] || [];
    const sugs = coms.filter(c => c.tipo === "sugerencia" && !c.decision).length;
    const abiertos = coms.filter(c => c.tipo !== "sugerencia" && !c.resuelto).length;
    const del = ed && ["borrador", "cambios"].includes(m.estado) ? `<button class="btn-mini peligro" data-del="1" title="Eliminar">✕</button>` : "";
    const espera = t => `<span class="ct-espera">${esc(t)}</span>`;
    if (m.estado === "borrador")
      return puedoHacer() ? `${del}<button class="btn-mini on" data-paso="revision">Pedir feedback</button>` : espera(turno(m));
    if (m.estado === "cambios")
      return puedoHacer()
        ? `${del}${abiertos ? `<span class="ct-espera">${abiertos} ajuste${abiertos > 1 ? "s" : ""} por resolver</span>` : ""}
           <button class="btn-mini on" data-paso="revision">Pedir feedback de nuevo</button>`
        : espera(turno(m));
    if (m.estado === "revision")
      return puedoRevisar()
        ? `<button class="btn-mini peligro" data-paso="cambios">Con ajustes</button>` +
          (sugs ? `<button class="btn-mini trabado" data-trabado="${sugs}" title="Quedan ${sugs} sugerencias sin resolver">✓ Listo para publicar</button>`
                : `<button class="btn-mini on" data-paso="aprobado">✓ Listo para publicar</button>`)
        : espera(turno(m));
    if (m.estado === "aprobado")
      return puedoHacer()
        ? `<button class="btn-mini" data-paso="borrador" title="Volver a editarla (pide feedback de nuevo)">Volver a editar</button>
           ${esIG(CANAL)
             ? `<button class="btn-mini on" data-paso="calendarizado" title="Ya quedó programada en Instagram"><span class="msi">event_available</span> Marcar calendarizado</button>`
             : `<button class="btn-mini on" data-paso="publicado">✓ Marcar publicado</button>`}`
        : espera(turno(m));
    // Instagram: entre "listo" y "publicado" está "calendarizado" (ya programada en la red).
    if (m.estado === "calendarizado")
      return puedoHacer()
        ? `<button class="btn-mini" data-paso="borrador" title="Volver a editarla (pide feedback de nuevo)">Volver a editar</button>
           <button class="btn-mini on" data-paso="publicado">✓ Marcar publicado</button>`
        : espera(turno(m));
    return puedoHacer() ? `<button class="btn-mini" data-paso="borrador" title="Volver a abrirla">Reabrir</button>` : "";
  }

  const dondeCampo = c => {
    const v = /^variantes\.(\d+)\./.exec(c || "");
    return v ? ` en la variante ${(+v[1]) + 1}` : "";
  };

  function comentariosHTML(m) {
    const coms = COMS[m.id] || [];
    const yo = (SES().email && SES().email() || "").toLowerCase();
    const ed = puedeEditar();
    return `<div class="ct-coms">
      ${coms.length ? coms.map(c => {
        const mio = String(c.autor_email || "").toLowerCase() === yo;
        if (c.tipo === "sugerencia") {
          const suelta = !c.decision && descolgada(m, c);
          return `<div class="ct-com sug ${c.decision || ""}" data-sugcard="${c.id}">
            <span class="av">${esc(iniciales(c.autor))}</span>
            <div class="cuerpo">
              <div class="quien">${esc(c.autor || c.autor_email || "—")}
                <span class="ct-com-var">sugirió un cambio${dondeCampo(c.campo)}</span>
                <span class="cuando">${hace(c.creado)}</span></div>
              <div class="ct-sug-cambio"><del>${esc(c.original)}</del><span class="fl">→</span><ins>${esc(c.propuesto)}</ins></div>
              ${c.texto ? `<div class="texto">${conMenciones(c.texto)}</div>` : ""}
              ${suelta ? `<p class="ct-sug-suelta">El texto original cambió, así que esta sugerencia ya no engancha. Descartala y volvé a proponerla.</p>` : ""}
              ${c.decision ? `<p class="ct-sug-fallo ${c.decision}">${c.decision === "aceptada" ? "✓ Aceptada" : "✗ Descartada"}${c.decidido_por ? " por " + esc(c.decidido_por) : ""}</p>` : ""}
            </div>
            <div class="accs">
              ${(!c.decision && ed && !suelta) ? `<button class="acep" data-acepta="${c.id}" title="Aplicar este cambio al copy">✓</button>` : ""}
              ${(!c.decision && ed) ? `<button data-descarta="${c.id}" title="Descartar la sugerencia">✗</button>` : ""}
              ${mio && !c.decision ? `<button data-delcom="${c.id}" title="Eliminar"><span class="msi">delete</span></button>` : ""}
            </div>
          </div>`;
        }
        return `<div class="ct-com ${c.resuelto ? "resuelto" : ""}">
          <span class="av">${esc(iniciales(c.autor))}</span>
          <div class="cuerpo">
            <div class="quien">${esc(c.autor || c.autor_email || "—")}
              ${c.variante ? `<span class="ct-com-var">en la placa ${+c.variante}</span>` : ""}
              <span class="cuando">${hace(c.creado)}</span></div>
            <div class="texto">${conMenciones(c.texto)}</div>
          </div>
          <div class="accs">
            ${(mio || ed) ? `<button data-res="${c.id}" title="${c.resuelto ? "Reabrir" : "Marcar como resuelto"}">${c.resuelto ? "↺" : "✓"}</button>` : ""}
            ${mio ? `<button data-delcom="${c.id}" title="Eliminar">✕</button>` : ""}
          </div>
        </div>`;
      }).join("") : `<p class="ct-com-vacio">Sin comentarios todavía. Podés escribir acá abajo, o seleccionar un tramo del copy para sugerir cómo debería quedar.</p>`}
      <div class="ct-com-alta">
        ${placasDe(m).length > 1 ? `<select class="ct-com-placa" data-nuevoplaca="${m.id}" title="¿Sobre qué es el comentario?">
          <option value="">Toda la pieza</option>
          ${placasDe(m).map((p, n) => `<option value="${n + 1}" ${(PLACA[m.id] || 0) === n ? "selected" : ""}>Placa ${n + 1}${p.pie ? " · " + esc(p.pie.slice(0, 22)) : ""}</option>`).join("")}
        </select>` : ""}
        <textarea data-nuevo="${m.id}" placeholder="Escribí un comentario o un ajuste… Con @ mencionás a alguien · pegá o arrastrá capturas" rows="1"></textarea>
        <button class="btn-mini" data-enviar="${m.id}">Enviar</button>
      </div>
    </div>`;
  }

  /* ========================= INTERACCIÓN ========================= */
  function avisar(id, txt, ok) {
    const el = document.querySelector(`[data-guardado="${id}"]`); if (!el) return;
    el.textContent = txt; el.className = "ct-guardado" + (ok ? " ok" : "");
    if (ok) setTimeout(() => { if (el.textContent === txt) el.textContent = ""; }, 2500);
  }

  // Migas de pan (app.js): Instagram › Leuk › Fichas › la pieza abierta.
  const VISTA_T = { calendario: "Calendario", fichas: "Fichas", feed: "Feed", resultados: "Resultados" };
  function migas() {
    if (!window.lkMigas) return;
    const perfil = esIG(CANAL) ? PERFILES.find(p => p.k === CANAL) : null;
    // en celular (≤860px, como contenidos.css) la pieza sólo cuenta si está abierta, no con la lista a la vista
    const conPanel = VER_PANEL || !matchMedia("(max-width:860px)").matches;
    const pieza = MSGS.length && VISTA === "fichas" && conPanel ? MSGS.find(m => m.id === SEL[CANAL]) : null;
    const aLista = () => { VISTA = "fichas"; VER_PANEL = false; MOVIENDO = ""; pintar(); };
    window.lkMigas(C().pagina, [
      perfil && { t: perfil.t, ir: VISTA !== "fichas" || pieza ? aLista : null },
      MSGS.length && { t: VISTA_T[VISTA] || "", ir: pieza ? () => { VER_PANEL = false; pintar(); } : null },
      pieza && { t: pieza.criterio || "Sin título" },
    ]);
  }
  function enganchar() {
    migas();
    const cont = caja(); if (!cont) return;
    cont.querySelectorAll("[data-mailfile]").forEach(inp => {
      inp.onchange = () => { const fs = [...inp.files]; inp.value = ""; if (fs.length) subirMail(inp.dataset.mailfile, fs); };
    });
    if (CANAL === "mailing") cargarMail();

    // Buscador de Fichas: se re-dibuja al tipear y se devuelve el foco donde estaba
    const bu = cont.querySelector(".ct-busca");
    if (bu) bu.oninput = () => {
      const pos = bu.selectionStart; BUSCA = bu.value; pintar();
      const n = caja().querySelector(".ct-busca"); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    };
    if (cont.querySelector("[data-limpiar]")) cont.querySelector("[data-limpiar]").addEventListener("click", () => { BUSCA = ""; });

    const sel = cont.querySelector(".ct-mes");
    if (sel) sel.onchange = async () => {
      if (sel.value === "__nuevo") { sel.value = MES; abrirNuevoMes(); return; }
      MES = sel.value; ABIERTOS = {}; MOVIENDO = ""; await traerMes(MES); pintar(); };

    cont.querySelectorAll("[data-encmulti]").forEach(c => {
      c.onchange = () => cambiarEncuesta(c.closest(".ct-msg").dataset.id, c.dataset.encmulti, o => Object.assign(o, { multiple: c.checked }));
    });
    // Post / carrusel / reel: cambia el badge de la grilla, no el contenido.
    cont.querySelectorAll("[data-tipo]").forEach(s => {
      s.onchange = async () => {
        try { await guardarCampo(s.dataset.tipo, "tipo", s.value); pintar(); }
        catch (e) { lkAviso("No se pudo cambiar el tipo de pieza."); }
      };
    });
    // El link de Figma de cada placa: se guarda al pegarlo o al salir del campo.
    cont.querySelectorAll("[data-videolink]").forEach(inp => {
      inp.onchange = () => guardarVideo(inp.dataset.videolink, inp.value, inp);
      inp.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); inp.blur(); } };
    });
    cont.querySelectorAll("[data-videoplaca]").forEach(inp => {
      inp.onchange = () => { const [pid, n] = inp.dataset.videoplaca.split(":"); guardarVideoPlaca(pid, +n, inp.value, inp); };
      inp.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); inp.blur(); } };
    });
    cont.querySelectorAll("[data-figmalink]").forEach(inp => {
      inp.onchange = () => { const [pid, n] = inp.dataset.figmalink.split(":"); guardarFigma(pid, +n, inp.value, inp); };
      inp.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); inp.blur(); } };
    });

    // Deslizar el dedo sobre un carrusel del feed pasa sus placas, como en Instagram.
    cont.querySelectorAll(".ct-bald[data-bald]").forEach(b => {
      if (!b.querySelector(".ct-bald-pts")) return;
      let x0 = null;
      b.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
      b.addEventListener("touchend", e => {
        if (x0 == null) return;
        const dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 35) { e.preventDefault(); pasarPlacaFeed(b.dataset.bald, dx < 0 ? 1 : -1); }
      });
    });
    // Arrastrar baldosas del feed. Los listeners van por elemento (no se puede
    // delegar drag) y se vuelven a poner en cada pintado, que es cuando corre esto.
    let llevando = null;
    cont.querySelectorAll('.ct-bald[draggable="true"]').forEach(b => {
      b.addEventListener("dragstart", e => {
        llevando = b.dataset.bald; b.classList.add("llevando");
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", llevando); } catch (x) { }
      });
      b.addEventListener("dragend", () => { llevando = null; b.classList.remove("llevando"); });
      b.addEventListener("dragover", e => { e.preventDefault(); b.classList.add("destino"); });
      b.addEventListener("dragleave", () => b.classList.remove("destino"));
      b.addEventListener("drop", e => {
        e.preventDefault(); b.classList.remove("destino");
        const desde = llevando || (e.dataTransfer && e.dataTransfer.getData("text/plain"));
        reordenarFeed(desde, b.dataset.bald);
      });
    });

    // Arrastrar en el CALENDARIO: soltar sobre un día cambia la fecha real de la
    // pieza (al revés que en el feed). El drop se escucha en el día (.ct-dia), no
    // en cada chip, así soltar en un hueco vacío del día también funciona.
    let llevandoCal = null;
    cont.querySelectorAll('.ct-chip[draggable="true"]').forEach(ch => {
      ch.addEventListener("dragstart", e => {
        llevandoCal = ch.dataset.ir; ch.classList.add("llevando");
        e.dataTransfer.effectAllowed = "move";
        try { e.dataTransfer.setData("text/plain", llevandoCal); } catch (x) { }
      });
      ch.addEventListener("dragend", () => { llevandoCal = null; ch.classList.remove("llevando"); });
    });
    cont.querySelectorAll(".ct-dia[data-dia]").forEach(dia => {
      dia.addEventListener("dragover", e => { e.preventDefault(); dia.classList.add("destino"); });
      dia.addEventListener("dragleave", () => dia.classList.remove("destino"));
      dia.addEventListener("drop", e => {
        e.preventDefault(); dia.classList.remove("destino");
        const desde = llevandoCal || (e.dataTransfer && e.dataTransfer.getData("text/plain"));
        moverFecha(desde, dia.dataset.dia);
      });
    });

    // El selector de fecha de la ficha: alternativa al arrastre para quien no
    // puede arrastrar (celular) o quiere elegir un día puntual sin ir al calendario.
    cont.querySelectorAll("[data-fechainput]").forEach(inp => {
      inp.addEventListener("change", () => { if (inp.value) moverFecha(inp.dataset.fechainput, inp.value, true); });
    });

    cont.onclick = async ev => {
      const t = ev.target;

      // Levantar / soltar una pieza a mano. Va ANTES que data-ir (el ✥ vive dentro
      // del chip) y antes que data-dia, porque tocar el ✥ no es abrir la ficha.
      const mv = t.closest("[data-mover]");
      if (mv) {
        const q = mv.dataset.mover;
        MOVIENDO = (!q || q === MOVIENDO) ? "" : q;
        if (MOVIENDO) VISTA = "calendario";
        pintar(); return;
      }
      // Con una pieza alzada, el próximo día que se toca es su fecha nueva. Es el
      // camino que sí funciona en el celular: el arrastre nativo no anda con el dedo.
      if (MOVIENDO) {
        const d = t.closest(".ct-dia[data-dia]");
        if (d) { await moverFecha(MOVIENDO, d.dataset.dia); return; }
      }

      const pf = t.closest("[data-perfil]");
      if (pf) { if (pf.dataset.perfil !== CANAL) { MOVIENDO = ""; window.renderContenidos(pf.dataset.perfil, true); } return; }
      const v = t.closest("[data-vista]");
      if (v) {
        if (v.dataset.vista === "resultados" && VISTA !== "resultados" && window.LeukResultados) window.LeukResultados.invalidar();
        VISTA = v.dataset.vista; MOVIENDO = ""; pintar(); return;
      }

      const fl = t.closest("[data-filtro]");
      if (fl) { FILTRO = fl.dataset.filtro; if (VISTA === "resultados") VISTA = "fichas"; pintar(); return; }

      if (t.closest("[data-historias]")) { abrirHistorias(); return; }
      if (t.closest("[data-feedlimpio]")) {
        FEEDLIMPIO = !FEEDLIMPIO;
        try { localStorage.setItem("ct-feed-limpio", FEEDLIMPIO ? "1" : "0"); } catch (e) { }
        pintar(); return;
      }
      const fp = t.closest("[data-feedpl]");
      if (fp) { const [pid, paso] = fp.dataset.feedpl.split(":"); pasarPlacaFeed(pid, +paso); return; }
      const bd = t.closest(".ct-bald[data-bald]");
      if (bd) { abrirVisor(bd.dataset.bald); return; }
      const ir = t.closest("[data-ir]");
      if (ir) { FOCO = ir.dataset.ir; VISTA = "fichas"; pintar(); return; }

      if (t.closest("[data-campana]")) {
        PANEL = !PANEL;
        if (PANEL) { pintar(); marcarVisto(); pintarBadgeNav(); }   // se resalta lo nuevo, y recién ahí se da por visto
        else pintar();
        return;
      }
      if (t.closest("[data-cerrar-panel]")) { PANEL = false; pintar(); return; }

      // un aviso lleva a su pieza, cambiando de mes —y de canal— si hace falta
      const av = t.closest("[data-ir-aviso]");
      if (av) {
        const idm = av.dataset.irAviso;
        const dato = [...AVISOS.sale, ...AVISOS.tarde].find(x => x.id === idm)
          || [...AVISOS.sugs, ...AVISOS.coms, ...AVISOS.mias].map(x => x._m).find(x => x && x.id === idm);
        const destino = av.dataset.irCanal || CANAL;
        PANEL = false; VISTA = "fichas"; FILTRO = "todos";
        // Otro canal = otra página. Se deja anotado a dónde ir y se navega: al
        // volver a entrar, renderContenidos levanta la nota.
        if (destino !== CANAL && CANALES[destino] && SES().irA) {
          PENDIENTE = { canal: destino, id: idm, mes: dato && dato.mes };
          SES().irA(CANALES[destino].pagina);
          return;
        }
        FOCO = idm; ABIERTOS[idm] = true;
        if (dato && dato.mes && dato.mes !== MES) { MES = dato.mes; traerMes(MES).then(pintar); return; }
        pintar(); return;
      }

      const acc = t.closest("[data-acc]");
      if (acc) return accion(acc.dataset.acc, acc);

      const msg = t.closest(".ct-msg");
      const id = msg && msg.dataset.id;

      const coms = t.closest("[data-coms]");
      if (coms) { ABIERTOS[id] = !ABIERTOS[id]; pintar(); return; }

      const cop = t.closest("[data-copiar]");
      if (cop) return copiar(id);

      // Mailing: el mail es un archivo
      const mailV = t.closest("[data-mailvista]");
      if (mailV) { const [mid, v] = mailV.dataset.mailvista.split(":"); MAIL_VISTA[mid] = v; pintar(); return; }
      const mailC = t.closest("[data-mailcopiar]");
      if (mailC) return copiarHtmlMail(mailC.dataset.mailcopiar);
      const mailQ = t.closest("[data-mailquitar]");
      if (mailQ) { const [mid, cual, i] = mailQ.dataset.mailquitar.split(":"); return quitarMail(mid, cual, +i); }
      const mailM = t.closest("[data-mailmover]");
      if (mailM) { const [mid, i, d] = mailM.dataset.mailmover.split(":"); return moverMail(mid, +i, +d); }

      // Lista + panel: elegir una pieza / volver a la lista (celular)
      const sel = t.closest("[data-sel]");
      if (sel) { SEL[CANAL] = sel.dataset.sel; VER_PANEL = true; pintar(); return; }
      if (t.closest("[data-volver]")) { VER_PANEL = false; pintar(); return; }
      // Los pasos del flujo
      const paso = t.closest("[data-paso]");
      if (paso && id) { pasar(id, paso.dataset.paso, paso); return; }

      const est = t.closest("[data-est]");
      if (est) {
        const nuevo = est.dataset.est;
        try { await guardarCampo(id, "estado", nuevo); pintar(); }
        catch (e) { lkAviso("No se pudo cambiar el estado. Puede que no tengas permiso."); }
        return;
      }

      /* ---- Placas (Instagram) ---- */
      const pSel = t.closest("[data-placa]");
      if (pSel) {
        const [pid, n] = pSel.dataset.placa.split(":");
        PLACA[pid] = +n; pintar(); return;
      }
      const pEst = t.closest("[data-placaest]");
      if (pEst) {
        const [pid, n, nuevo] = pEst.dataset.placaest.split(":");
        const m = MSGS.find(x => x.id === pid); if (!m) return;
        const pls = placasDe(m).slice(); if (!pls[+n]) return;
        if (nuevo !== "borrador" && !placaOk(m, pls[+n])) {
          lkAviso(`Falta el link de Figma\n\nPegá el link de esta placa en el campo «Link de Figma» antes de cambiarle el estado.\n\n${FIGMA_AYUDA}`);
          return;
        }
        pls[+n] = Object.assign({}, pls[+n], { estado: nuevo });
        // El `estado` de la pieza lo recalcula el trigger de la base: no se manda.
        try { await guardarCampo(pid, "placas", pls); pintar(); }
        catch (e) { lkAviso("No se pudo cambiar el estado de la placa. Puede que no tengas permiso."); return; }
        // Aprobar es CONGELAR: Figma renderiza siempre el estado actual del frame,
        // así que sin guardar el PNG lo aprobado cambiaría solo cuando la
        // diseñadora siga trabajando. Si falla, la aprobación igual queda hecha.
        if (nuevo === "aprobado" && conFigma(m, pls[+n]) && !pls[+n].png) {
          avisar(pid, "Congelando la imagen aprobada…", true);
          const d = await fnFigma({ accion: "congelar", contenido_id: pid, placa: +n,
            file_key: archivoDe(m, pls[+n]), nodo: pls[+n].nodo });
          if (d && d.path) {
            const con = placasDe(MSGS.find(x => x.id === pid) || m).slice();
            con[+n] = Object.assign({}, con[+n], { png: d.path, png_ts: new Date().toISOString() });
            try { await guardarCampo(pid, "placas", con); } catch (e) { /* la aprobación ya está */ }
            if (d.url) CONGELADAS[d.path] = d.url;
            pintar(); avisar(pid, "Imagen congelada ✓", true);
          } else if (FIGMA.estado === "sin-token" || FIGMA.estado === "sin-funcion") {
            avisar(pid, "Aprobada. La imagen se congela cuando esté conectado Figma.", true);
          } else {
            avisar(pid, "Aprobada, pero no se pudo congelar la imagen.", false);
          }
        }
        return;
      }
      const cEst = t.closest("[data-copyest]");
      if (cEst) {
        const [pid, nuevo] = cEst.dataset.copyest.split(":");
        try { await guardarCampo(pid, "copy_estado", nuevo); pintar(); }
        catch (e) { lkAviso("No se pudo cambiar el estado del copy."); }
        return;
      }
      if (t.closest("[data-addplaca]")) {
        const m = MSGS.find(x => x.id === id); if (!m) return;
        // Sin link no hay placa: es de donde sale la imagen.
        const f = await pedirFigma(m.tipo === "reel" ? "la miniatura del reel" : `Placa ${placasDe(m).length + 1}`, m.tipo === "historia");
        if (!f) return;
        const pls = placasDe(m).slice();
        pls.push(f.video ? { pie: "", video: f.video, png: "", estado: "borrador" }
          : { pie: "", nodo: f.nodo, archivo: f.archivo, link: f.link, png: "", estado: "borrador" });
        await guardarCampo(id, "placas", pls);
        if (!f.video && !m.figma_file) { try { await guardarCampo(id, "figma_file", f.archivo); } catch (e) { } }
        traerImagenes().then(h => { if (h) pintar(); });
        PLACA[id] = pls.length - 1;
        // Con más de una placa ya es un carrusel; con una sola no se toca el tipo.
        // Una historia con varias placas sigue siendo historia.
        if (pls.length > 1 && !["carrusel", "historia"].includes(m.tipo)) await guardarCampo(id, "tipo", "carrusel");
        pintar(); return;
      }
      const dp = t.closest("[data-delplaca]");
      if (dp) {
        const [pid, n] = dp.dataset.delplaca.split(":");
        if (!(await lkConfirmar("¿Eliminar esta placa? Los comentarios que apunten a ella quedan sueltos.", { ok: "Eliminar", peligro: true }))) return;
        const m = MSGS.find(x => x.id === pid); if (!m) return;
        const pls = placasDe(m).slice(); pls.splice(+n, 1);
        await guardarCampo(pid, "placas", pls);
        PLACA[pid] = Math.max(0, +n - 1);
        if (pls.length < 2 && m.tipo === "carrusel") await guardarCampo(pid, "tipo", "post");
        pintar(); return;
      }
      const tp = t.closest("[data-trabaplaca]");
      if (tp) {
        lkAviso(`Quedan ${tp.dataset.trabaplaca} comentario(s) sin resolver acá. Resolvelos en el hilo antes de aprobar.`);
        return;
      }

      if (t.closest("[data-del]")) {
        if (!(await lkConfirmar("¿Eliminar este mensaje del cronograma? No se puede deshacer.", { ok: "Eliminar", peligro: true }))) return;
        await fetch(url(`contenidos?id=eq.${id}`), { method: "DELETE", headers: head() });
        await traerMes(MES); pintar(); return;
      }

      const dv = t.closest("[data-delvar]");
      if (dv) {
        ev.preventDefault();
        if (!(await lkConfirmar("¿Eliminar esta variante?", { ok: "Eliminar", peligro: true }))) return;
        const m = MSGS.find(x => x.id === id);
        const vs = (m.variantes || []).slice(); vs.splice(+dv.dataset.delvar, 1);
        await guardarCampo(id, "variantes", vs); pintar(); return;
      }
      const ea = t.closest("[data-encadd]");
      if (ea) return cambiarEncuesta(id, ea.dataset.encadd, () => ({ q: "", hint: "", opciones: ["", ""], multiple: false }), "q");
      const ed_ = t.closest("[data-encdel]");
      if (ed_) {
        if (!(await lkConfirmar("¿Quitar la encuesta de este mensaje?", { ok: "Quitar", peligro: true }))) return;
        return cambiarEncuesta(id, ed_.dataset.encdel, () => null);
      }
      const em = t.closest("[data-encmas]");
      if (em) {
        const m = MSGS.find(x => x.id === id), n = ((leerCampo(m, em.dataset.encmas + "encuesta") || {}).opciones || []).length;
        return cambiarEncuesta(id, em.dataset.encmas, o => Object.assign(o, { opciones: (o.opciones || []).concat([""]) }), `opciones.${n}`);
      }
      const eq = t.closest("[data-encquitar]");
      if (eq) {
        const [pre, i] = eq.dataset.encquitar.split("|");
        return cambiarEncuesta(id, pre, o => { o.opciones.splice(+i, 1); return o; });
      }
      if (t.closest("[data-addvar]")) {
        const m = MSGS.find(x => x.id === id);
        const vs = (m.variantes || []).concat([{ titulo: "Nueva variante", copy: "", meta: {} }]);
        await guardarCampo(id, "variantes", vs); pintar(); return;
      }

      const ac = t.closest("[data-acepta]");
      if (ac) return aceptarSugerencia(ac.dataset.acepta);
      const ds = t.closest("[data-descarta]");
      if (ds) return descartarSugerencia(ds.dataset.descarta);
      const tr = t.closest("[data-trabado]");
      if (tr) { lkAviso(`Quedan ${tr.dataset.trabado} sugerencia(s) sin resolver. Aceptalas o descartalas antes de aprobar el mensaje.`); return; }
      // click en un tramo sugerido → abre el hilo y resalta la ficha de esa sugerencia
      const dl = t.closest("[data-sug]");
      if (dl) {
        ABIERTOS[id] = true; pintar();
        const card = document.querySelector(`[data-sugcard="${dl.dataset.sug}"]`);
        if (card) { card.scrollIntoView({ block: "center", behavior: "smooth" }); card.classList.add("pulso"); }
        return;
      }

      const env = t.closest("[data-enviar]");
      if (env) return enviarComentario(env.dataset.enviar);

      const res = t.closest("[data-res]");
      if (res) {
        const c = (COMS[id] || []).find(x => x.id === res.dataset.res);
        await fetch(url(`contenidos_comentarios?id=eq.${res.dataset.res}`), {
          method: "PATCH", headers: head(), body: JSON.stringify({ resuelto: !(c && c.resuelto) }),
        });
        await traerMes(MES); pintar(); return;
      }
      const dc = t.closest("[data-delcom]");
      if (dc) {
        await fetch(url(`contenidos_comentarios?id=eq.${dc.dataset.delcom}`), { method: "DELETE", headers: head() });
        await traerMes(MES); pintar(); return;
      }
    };

    // Enter manda el comentario; Shift+Enter hace salto de línea.
    // onkeydown (y no addEventListener): enganchar() corre en CADA repintado y los
    // listeners se irían acumulando → el mismo Enter publicaría N comentarios.
    cont.onkeydown = ev => {
      const ta = ev.target.closest("[data-nuevo]");
      if (ta && ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); enviarComentario(ta.dataset.nuevo); }
    };

    if (!puedeEditar()) return;

    // ---- Edición inline: se guarda al salir del campo, sólo si cambió ----
    cont.querySelectorAll('[contenteditable="true"]').forEach(el => {
      el.dataset.orig = el.dataset.raw ? el.innerText : el.textContent;
      // pegar siempre como texto plano: si entra HTML, el copy deja de ser fiel al de WhatsApp
      el.addEventListener("paste", ev => {
        ev.preventDefault();
        document.execCommand("insertText", false, (ev.clipboardData || window.clipboardData).getData("text/plain"));
      });
      el.addEventListener("blur", () => guardarEdicion(el));
      // Escape descarta lo tipeado y deja el valor anterior
      el.addEventListener("keydown", ev => {
        if (ev.key === "Escape") { el.textContent = el.dataset.orig; el.blur(); }
      });
    });
  }

  async function guardarEdicion(el) {
    const nuevo = (el.dataset.raw ? el.innerText : el.textContent).replace(/\r\n/g, "\n").replace(/\u00a0/g, " ");
    if (nuevo === el.dataset.orig) return;

    // Campos de la cabecera del mes
    if (el.dataset.cabc) {
      const { col, val } = conCampo(CAB, el.dataset.cabc, nuevo);
      const ok = await guardarCab(col, val);
      if (ok) { el.dataset.orig = nuevo; CAB[col] = val; if (!nuevo.trim()) await compactarCab(col); }
      else { el.textContent = el.dataset.orig; lkAviso("No se pudo guardar."); }
      return;
    }
    const msg = el.closest(".ct-msg"); if (!msg) return;
    const id = msg.dataset.id;
    const fila = MSGS.find(m => m.id === id); if (!fila) return;
    const { col, val } = conCampo(fila, el.dataset.c, nuevo);
    avisar(id, "Guardando…", false);
    try {
      await guardarCampo(id, col, val);
      el.dataset.orig = nuevo;
      if (el.dataset.raw) el.innerHTML = copyHTML(nuevo);   // re-marca los *asteriscos*
      avisar(id, "Guardado ✓", true);
    } catch (e) {
      el.textContent = el.dataset.orig;
      avisar(id, "No se pudo guardar", false);
    }
  }

  // Pide el link hasta que sea uno válido o se cancele. Devuelve {archivo, nodo, link} o null.
  // conVideo (historias): también vale el link de un video en Drive → {video}.
  async function pedirFigma(que, conVideo) {
    let txt = "", err = "";
    for (;;) {
      const r = await lkPedir(`${err ? FIGMA_ERR[err] + " Probá de nuevo." : conVideo ? `Pegá el link de Figma o del video en Drive de ${que.toLowerCase()}` : `Pegá el link de Figma de ${que.toLowerCase()}`}\n\n${FIGMA_AYUDA}${conVideo ? "\nSi es un video: en Drive, clic derecho sobre el video → Compartir → Copiar vínculo." : ""}`,
        txt, { ok: "Guardar" });
      if (r == null) return null;
      txt = String(r).trim();
      if (!txt) return null;
      if (conVideo && esDrive(txt)) return { video: conProto(txt) };
      const f = leerFigma(txt);
      if (!f.error) return f;
      err = f.error;
    }
  }
  async function guardarFigma(pid, n, valor, inp) {
    const m = MSGS.find(x => x.id === pid); if (!m) return;
    const pls = placasDe(m).slice(); const p = pls[n]; if (!p) return;
    const volver = () => { if (inp) inp.value = figmaUrl(m, p); };
    const f = leerFigma(valor);
    if (f.error) {
      volver();
      lkAviso(`${FIGMA_ERR[f.error]}\n\n${f.error === "vacio" ? "Cada placa de Instagram necesita su link de Figma: es de donde sale la imagen. " : ""}${FIGMA_AYUDA}`);
      return;
    }
    if (f.nodo === p.nodo && f.archivo === archivoDe(m, p)) {      // mismo frame: sólo se guarda el link
      if (f.link !== p.link) { pls[n] = Object.assign({}, p, { link: f.link }); try { await guardarCampo(pid, "placas", pls); } catch (e) { } }
      return;
    }
    // Otro frame = otro diseño: lo aprobado ya no vale, y la imagen congelada tampoco.
    const aprobada = p.estado === "aprobado";
    if (aprobada && !(await lkConfirmar("Esta placa ya estaba aprobada\n\nCon otro link es otro diseño: vuelve a borrador y hay que pedir feedback de nuevo.", { ok: "Cambiar el link" }))) { volver(); return; }
    pls[n] = Object.assign({}, p, { nodo: f.nodo, archivo: f.archivo, link: f.link, png: "", png_ts: null },
      aprobada ? { estado: "borrador" } : {});
    avisar(pid, "Guardando…", false);
    try {
      await guardarCampo(pid, "placas", pls);
      if (!m.figma_file) await guardarCampo(pid, "figma_file", f.archivo);
    } catch (e) { volver(); avisar(pid, "No se pudo guardar", false); return; }
    avisar(pid, "Link guardado ✓ · trayendo el diseño…", true);
    pintar();
    if (await traerImagenes()) pintar();
    else if (FIGMA.estado && FIGMA.estado !== "ok") pintar();      // que se vea el motivo
  }

  async function pasar(id, a, boton) {
    const m = MSGS.find(x => x.id === id); if (!m) return;
    // Instagram no avanza sin el diseño (oct 2026): cada placa con su link de Figma.
    if (esIG(CANAL) && ["revision", "aprobado", "calendarizado", "publicado"].includes(a) && faltaFigma(m)) {
      const pls = placasDe(m);
      const sin = pls.map((p, n) => placaOk(m, p) ? 0 : n + 1).filter(Boolean);
      if (sin.length) PLACA[id] = sin[0] - 1;
      pintar();
      lkAviso(!pls.length
        ? (m.tipo === "reel"
          ? "Falta la miniatura de Figma\n\nEste reel todavía no tiene miniatura. Sumala con el link de su frame en Figma y después seguí."
          : "Falta el link de Figma\n\nEsta pieza todavía no tiene placas. Sumá la primera con el link de su frame en Figma y después pedí feedback.")
        : `Falta el link de Figma\n\n${pls.length > 1 ? `${sin.length > 1 ? "Las placas" : "La placa"} ${sin.join(", ")} no ${sin.length > 1 ? "tienen" : "tiene"}` : "La placa no tiene"} link de Figma. Pegalo en el campo «Link de Figma» de la ficha y después seguí.\n\n${FIGMA_AYUDA}`);
      return;
    }
    const coms = COMS[id] || [];
    const abiertos = coms.filter(c => c.tipo !== "sugerencia" && !c.resuelto);
    if (a === "cambios" && !abiertos.length &&!coms.some(c => c.tipo === "sugerencia" && !c.decision)) {
      // "Con ajustes" sin decir qué ajustar no le sirve a nadie: se pide el texto
      const txt = ((await lkPedir("¿Qué hay que ajustar?\n\nQueda como comentario en la pieza.", "", { ok: "Guardar comentario" })) || "").trim();
      if (!txt) return;
      const r = await fetch(url("contenidos_comentarios"), { method: "POST", headers: head({ Prefer: "return=minimal" }),
        body: JSON.stringify([{ contenido_id: id, texto: txt, variante: null, autor: SES().nombre ? SES().nombre() : "", autor_email: SES().email ? SES().email() : "" }]) });
      if (!r.ok) { lkAviso("No se pudo guardar el comentario."); return; }
    }
    if (a === "aprobado" && abiertos.length &&
        !(await lkConfirmar(`Quedan ${abiertos.length} comentario${abiertos.length > 1 ? "s" : ""} sin resolver. ¿La marcás lista para publicar igual?`, { ok: "Marcarla lista" }))) return;
    if (a === "borrador" && !(await lkConfirmar("¿Volver a editarla? Va a tener que pedir feedback de nuevo.", { ok: "Volver a editar" }))) return;
    if (boton) boton.disabled = true;
    const r = await fetch(url("rpc/contenidos_pasar"), { method: "POST", headers: head(), body: JSON.stringify({ p_id: id, p_a: a }) });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      lkAviso(r.status === 404 ? "Falta correr el SQL del flujo de Contenidos en Supabase."
        : /desconocido/.test(d.message || "") && a === "calendarizado" ? "Falta correr en Supabase el SQL del paso Calendarizado (2026-10-16-contenidos-calendarizado.sql)."
        : (d.message || "No se pudo cambiar el estado."));
      if (boton) boton.disabled = false; return;
    }
    await traerMes(MES);
    if (a === "aprobado") await congelarPiezas(MSGS.find(x => x.id === id));
    pintar();
    avisar(id, { revision: "Listo: se le avisó a quien revisa.", cambios: "Listo: se le avisó a quien la arma.",
      aprobado: "Lista para publicar ✓", calendarizado: "Marcada como calendarizada ✓", publicado: "Marcada como publicada ✓", borrador: "Volvió a borrador." }[a], true);
  }
  // Aprobar es CONGELAR: Figma renderiza siempre el estado actual del frame, así que sin
  // guardar el PNG lo aprobado cambiaría solo. Si falla, la pieza igual queda lista.
  async function congelarPiezas(m) {
    if (!m) return;
    const pls = placasDe(m);
    for (let n = 0; n < pls.length; n++) {
      if (!conFigma(m, pls[n]) || pls[n].png) continue;
      const d = await fnFigma({ accion: "congelar", contenido_id: m.id, placa: n, file_key: archivoDe(m, pls[n]), nodo: pls[n].nodo });
      if (!d || !d.path) continue;
      const act = MSGS.find(x => x.id === m.id) || m;
      const con = placasDe(act).slice();
      con[n] = Object.assign({}, con[n], { png: d.path, png_ts: new Date().toISOString() });
      try { await guardarCampo(m.id, "placas", con); } catch (e) { }
      if (d.url) CONGELADAS[d.path] = d.url;
    }
  }

  async function enviarComentario(id) {
    const ta = document.querySelector(`[data-nuevo="${id}"]`); if (!ta) return;
    if (window.LK_IMG && LK_IMG.esperar(ta)) return;
    const texto = window.LK_IMG ? LK_IMG.texto(ta) : ta.value.trim(); if (!texto) return;   // + imágenes adjuntas
    // En un carrusel el comentario apunta a una placa: es lo que traba SU aprobación.
    const selP = document.querySelector(`[data-nuevoplaca="${id}"]`);
    const variante = selP && selP.value ? +selP.value : null;
    ta.disabled = true;
    const r = await fetch(url("contenidos_comentarios"), {
      method: "POST", headers: head({ Prefer: "return=representation" }),
      body: JSON.stringify([{ contenido_id: id, texto, variante,
        autor: SES().nombre ? SES().nombre() : "", autor_email: SES().email ? SES().email() : "" }]),
    });
    ta.disabled = false;
    if (!r.ok) { lkAviso("No se pudo publicar el comentario."); return; }
    ta.value = "";
    if (window.LK_IMG) LK_IMG.limpiar(ta);
    await traerMes(MES); pintar();
  }

  function copiar(id) {
    const m = MSGS.find(x => x.id === id); if (!m) return;
    const vs = m.variantes || [];
    let txt = m.copy || "";
    if (CANAL === "mailing") txt = [m.criterio, (m.meta || {}).preheader].filter(Boolean).join("\n");
    if (vs.length) {
      // con variantes se copia la que está abierta; si hay varias, todas rotuladas
      const abiertas = Array.from(document.querySelectorAll(`.ct-msg[data-id="${id}"] details.ct-v`))
        .map((d, i) => d.open ? i : -1).filter(i => i >= 0);
      const elegidas = abiertas.length ? abiertas : vs.map((_, i) => i);
      txt = elegidas.map(i => (elegidas.length > 1 ? `— ${vs[i].titulo} —\n` : "") + (vs[i].copy || "")).join("\n\n");
    }
    navigator.clipboard.writeText(txt)
      .then(() => avisar(id, "Copiado ✓", true))
      .catch(() => avisar(id, "No se pudo copiar", false));
  }

  /* ---- Acciones de la barra ---- */
  async function accion(a, boton) {
    if (a === "responsables") return abrirResponsables();
    if (a === "refrescar") {
      await traerMeses(); await Promise.all([traerMes(MES), traerAvisos()]);
      if (VISTA === "resultados" && window.LeukResultados) await window.LeukResultados.refrescar();
      pintar(); return;
    }

    // Sin webhooks (plan Starter) nadie avisa que un diseño cambió: se vuelve a pedir.
    // Sólo se repiden las NO congeladas; lo aprobado no se toca, para eso se congeló.
    if (a === "figma") {
      if (FIGMA.estado === "sin-funcion" || FIGMA.estado === "sin-token") FIGMA = { estado: "", msg: "", espera: 0 };
      RENDER = {};
      FEEDNOTA = CALNOTA = "";
      await traerImagenes(true);
      const n = Object.keys(RENDER).length;
      const q = FIGMA.estado === "ok"
        // Con un corte no tiene sentido abrir con "0 imágenes traídas": lo que hay
        // que leer es cuánto esperar, no el marcador.
        ? (FIGMA.msg ? FIGMA.msg : `${n} ${n === 1 ? "imagen traída" : "imágenes traídas"} de Figma.`)
        : FIGMA.estado === "sin-token" ? "Falta cargar el token de Figma en Supabase."
        : FIGMA.estado === "sin-funcion" ? "Falta desplegar la función figma-render en Supabase."
        : FIGMA.msg || "No se pudieron traer las imágenes.";
      if (VISTA === "feed") FEEDNOTA = q; else CALNOTA = q;
      pintar();
      setTimeout(() => { FEEDNOTA = CALNOTA = ""; pintar(); }, 7000);
      return;
    }

    if (a === "nuevo-mes") return abrirNuevoMes();
    if (a === "borrar-mes") return borrarMes();

    if (a === "nuevo-msg") {
      if (!MES) return;
      // Desde el "＋" de un día del calendario la pieza nace con esa fecha y se abre
      // su ficha para completarla; desde el botón de arriba nace sin fecha.
      const r = await crearEnBlanco(MES, null, (boton && boton.dataset.fecha) || null);
      if (!r.ok) { lkAviso(await faltaSQL(r) ? FALTA_SQL : `No se pudo crear ${C().art === "una" ? "la" : "el"} ${C().unidad}.`); return; }
      VISTA = "fichas"; FILTRO = "todos"; BUSCA = ""; await traerMes(MES);
      FOCO = ((await r.json())[0] || {}).id || ""; pintar(); return;
    }

    if (a === "exportar") return exportar();
    if (a === "exportar-pdf") return exportarPDF();

    if (a === "importar") {
      // Un input propio, colgado del body y no de la vista: el refresco de cada 30 s
      // repinta la vista y, si pasaba mientras elegías el archivo, se llevaba el input
      // y la importación se perdía sin aviso (oct 2026).
      const f = document.createElement("input");
      f.type = "file"; f.accept = ".json,application/json"; f.hidden = true;
      document.body.appendChild(f);
      f.onchange = () => {
        const file = f.files[0]; f.remove();
        if (file) importar(file).catch(e => lkAviso("No se pudo importar el mes: " + e.message));
      };
      f.click(); return;
    }
  }

  /* Plantilla (oct 2026, pedido de la usuaria): cada pieza nace en blanco y SIN fecha —
     la fecha se completa como cualquier otro dato. Necesita contenidos.fecha nullable
     (supabase/sql/2026-10-16-contenidos-sin-fecha.sql): sin ese SQL la base la rechaza. */
  const FALTA_SQL = "Falta correr en Supabase el SQL que deja crear piezas sin fecha (2026-10-16-contenidos-sin-fecha.sql).";
  const faltaSQL = async r => /fecha/.test(await r.clone().text().catch(() => "")) && r.status === 400;
  function crearEnBlanco(mes, n, fecha) {
    return fetch(url("contenidos"), {
      method: "POST", headers: head({ Prefer: "return=representation" }),
      body: JSON.stringify([{
        mes, canal: CANAL, fecha: fecha || null, criterio: "", objetivo: "", copy: "", meta: {},
        orden: n == null ? MSGS.length : n, autor: SES().nombre ? SES().nombre() : "", autor_email: SES().email ? SES().email() : "",
      }]),
    });
  }

  /* ---- Nuevo mes (oct 2026) ----
     Antes eran dos prompt() ("AAAA-MM" y el título). Ahora es un panel: se elige el
     mes en una grilla (los ya cargados se ven y abren ese mes), título y bajada en el
     mismo lugar, y el brief puede arrancar desde el del mes anterior. Todo mes nace
     con una pieza en blanco y sin fecha: la plantilla que el equipo completa.        */
  const sumarMes = (m, n) => { const p = m.split("-"); const d = new Date(+p[0], +p[1] - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const MES_CORTO = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  function abrirNuevoMes() {
    const hechos = new Set(MESES.map(x => x.mes));
    const hoyMes = hoyISO().slice(0, 7);
    // Sugerido: el que sigue al último cargado (o el de hoy, si no hay nada o quedó atrás).
    const ultimo = MESES.map(x => x.mes).sort().pop();
    let elegido = ultimo && sumarMes(ultimo, 1) > hoyMes ? sumarMes(ultimo, 1) : hoyMes;
    if (hechos.has(elegido)) elegido = sumarMes(elegido, 1);
    let anio = +elegido.slice(0, 4);
    let base = "blanco";
    const fuenteDe = m => MESES.map(x => x.mes).filter(x => x < m).sort().pop() || "";

    const ov = document.createElement("div"); ov.className = "detail";
    ov.innerHTML = `<div class="detail-inner ct-nm" role="dialog" aria-label="Nuevo mes">
      <button class="detail-close" data-x aria-label="Cerrar">✕</button>
      <p class="ct-eyebrow"><span class="msi">${esc(C().icono)}</span> ${esc(C().corto)}</p>
      <h2>Nuevo mes</h2>
      <div class="ct-nm-sec">
        <div class="ct-nm-anio"><button type="button" data-anio="-1" aria-label="Año anterior">‹</button><b data-anio-t></b><button type="button" data-anio="1" aria-label="Año siguiente">›</button></div>
        <div class="ct-nm-grilla" data-grilla></div>
      </div>
      <label class="ct-nm-campo"><span>Título del mes <i>el eje del cronograma</i></span>
        <input type="text" data-titulo maxlength="120" placeholder="Ej: Luz en obra" autocomplete="off"></label>
      <label class="ct-nm-campo"><span>Bajada <i>opcional</i></span>
        <input type="text" data-dek maxlength="240" placeholder="Una línea sobre el foco del mes" autocomplete="off"></label>
      <div class="ct-nm-sec" data-bases></div>
      <p class="us-msg" data-msg></p>
      <div class="desc-actions"><button class="btn-ghost" data-x>Cancelar</button><button class="btn-primary" data-crear></button></div>
    </div>`;
    document.body.appendChild(ov);
    const q = s => ov.querySelector(s);
    const cerrar = () => { ov.remove(); document.removeEventListener("keydown", tecla); };
    const tecla = e => { if (e.key === "Escape") cerrar(); };
    document.addEventListener("keydown", tecla);
    ov.querySelectorAll("[data-x]").forEach(b => b.onclick = cerrar);
    ov.addEventListener("click", e => { if (e.target === ov) cerrar(); });

    function pintarNM() {
      q("[data-anio-t]").textContent = anio;
      q("[data-grilla]").innerHTML = MES_CORTO.map((t, i) => {
        const m = `${anio}-${String(i + 1).padStart(2, "0")}`;
        const ya = hechos.has(m);
        return `<button type="button" data-m="${m}" class="${m === elegido ? "on" : ""} ${ya ? "ya" : ""} ${m === hoyMes ? "hoy" : ""}"
          title="${ya ? "Ya está cargado: abrirlo" : cap(mesLabel(m))}">${t}${ya ? `<small>cargado</small>` : m === hoyMes ? `<small>este mes</small>` : ""}</button>`;
      }).join("");
      const fuente = fuenteDe(elegido);
      if (!fuente && base !== "blanco") base = "blanco";
      const op = (k, t, d, off) => `<label class="ct-nm-op ${base === k ? "on" : ""} ${off ? "off" : ""}">
        <input type="radio" name="nm-base" value="${k}" ${base === k ? "checked" : ""} ${off ? "disabled" : ""}>
        <span><b>${t}</b><small>${d}</small></span></label>`;
      const fl = fuente ? cap(mesLabel(fuente)) : "";
      q("[data-bases]").innerHTML = `<h4>¿Cómo arranca?</h4>` +
        op("blanco", "Brief en blanco", "Objetivo, recursos y cadencia vacíos.") +
        (fuente ? op("brief", `Con el brief de ${fl}`, "Objetivo, recursos y cadencia para retocar. Sin las obras.") : "") +
        `<p class="ct-nm-nota">El mes arranca con ${C().art} ${C().unidad} en blanco, sin fecha: se completa todo en la ficha y abajo de la lista está <b>＋ Agregar ${C().art === "una" ? "una nueva" : "un nuevo"} ${esc(C().unidad)}</b>.</p>`;
      q("[data-crear]").textContent = `Crear ${mesLabel(elegido)}`;
    }
    pintarNM();
    q("[data-titulo]").focus();

    ov.addEventListener("click", async e => {
      const b = e.target.closest("button[data-m], button[data-anio]");
      if (!b) return;
      if (b.dataset.anio) { anio += +b.dataset.anio; pintarNM(); return; }
      const m = b.dataset.m;
      if (hechos.has(m)) {                       // ya existe: lo más útil es llevarte ahí
        cerrar(); MES = m; ABIERTOS = {}; MOVIENDO = ""; await traerMes(MES); pintar(); return;
      }
      elegido = m; pintarNM();
    });
    ov.addEventListener("change", e => { if (e.target.name === "nm-base") { base = e.target.value; pintarNM(); } });
    ov.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("input[type=text]")) q("[data-crear]").click(); });

    q("[data-crear]").onclick = async ev => {
      const msg = q("[data-msg]");
      const falla = t => { msg.textContent = t; msg.className = "us-msg px-err"; ev.target.disabled = false; };
      ev.target.disabled = true; msg.textContent = "Creando…"; msg.className = "us-msg";
      const m = elegido, fuente = fuenteDe(m);
      const autor = SES().nombre ? SES().nombre() : "", autor_email = SES().email ? SES().email() : "";
      let brief = [{ h: "Objetivo", p: "" }, { h: "Recursos", p: "" }, { h: "Cadencia", p: "" }];
      if (base === "brief" && fuente) {
        const rc = await fetch(url(`contenidos_meses?mes=eq.${enc(fuente)}&canal=eq.${CANAL}&select=brief`), { headers: head() });
        const cab = rc.ok ? (await rc.json())[0] : null;
        if (cab && Array.isArray(cab.brief) && cab.brief.length) brief = cab.brief.map(x => ({ h: x.h || "", p: x.p || "" }));
      }
      const r = await fetch(url("contenidos_meses"), {
        method: "POST", headers: head({ Prefer: "return=representation" }),
        body: JSON.stringify([{
          mes: m, canal: CANAL, titulo: q("[data-titulo]").value.trim(), dek: q("[data-dek]").value.trim(),
          eyebrow: C().eyebrow(m), brief, autor, autor_email,
        }]),
      });
      if (!r.ok) return falla("No se pudo crear el mes. Puede que no tengas permiso.");
      const rp = await crearEnBlanco(m, 0);
      if (!rp.ok) lkAviso(await faltaSQL(rp) ? `El mes se creó, pero sin ${C().art} ${C().unidad} en blanco. ${FALTA_SQL}` : `El mes se creó, pero no se pudo sumar ${C().art} ${C().unidad} en blanco.`);
      cerrar();
      MES = m; ABIERTOS = {}; MOVIENDO = ""; FILTRO = "todos"; VISTA = "fichas";
      await traerMeses(); await traerMes(MES); pintar();
    };
  }

  /* Eliminar un mes (oct 2026): para el que se creó por error. La base borra en
     cascada sus piezas y los comentarios. Con RLS un DELETE sin permiso no da error,
     borra 0 filas: por eso se pide la fila de vuelta y se mira que haya venido. */
  async function borrarMes() {
    if (!CAB || !MES) return;
    const n = MSGS.length;
    const conAlgo = MSGS.filter(m => (m.copy || "").trim() || (m.criterio || "").trim() || (m.objetivo || "").trim() || m.fecha).length;
    const nombre = `${cap(mesLabel(MES))}${CAB.titulo ? ` — ${CAB.titulo}` : ""}`;
    const detalle = !n ? "El mes no tiene nada cargado."
      : conAlgo ? `Se borran también ${n === 1 ? `${C().art === "una" ? "la" : "el"} ${C().unidad}` : `${C().art === "una" ? "las" : "los"} ${n} ${C().unidadPl}`} con sus comentarios, y ${conAlgo === 1 ? "hay 1 que ya tiene" : `hay ${conAlgo} que ya tienen`} contenido cargado.`
      : `Se borra${n === 1 ? "" : "n"} también ${n === 1 ? `${C().art} ${C().unidad}` : `${n} ${C().unidadPl}`} en blanco.`;
    if (!(await lkConfirmar(`¿Eliminar el mes «${nombre}» de ${C().corto}?\n\n${detalle} No se puede deshacer.`, { ok: "Eliminar el mes", peligro: true }))) return;
    const r = await fetch(url(`contenidos_meses?mes=eq.${enc(MES)}&canal=eq.${CANAL}`), {
      method: "DELETE", headers: head({ Prefer: "return=representation" }),
    });
    const fuera = r.ok ? await r.json().catch(() => []) : [];
    if (!fuera.length) { lkAviso("No se pudo eliminar el mes. Sólo un administrador puede hacerlo."); return; }
    if (ULTIMO[CANAL] === MES) delete ULTIMO[CANAL];
    await traerMeses();
    MES = mesPorDefecto(); ABIERTOS = {}; MOVIENDO = ""; FILTRO = "todos"; BUSCA = "";
    await traerMes(MES); pintar();
  }

  function exportar() {
    if (!CAB) return;
    // Objetivo / recursos / cadencia salen arriba, como se importan; el brief, sin ellos.
    const brief = Array.isArray(CAB.brief) ? CAB.brief : [];
    const claves = {};
    brief.forEach(b => { const k = claveDe(b); if (k && !vacia(b) && !(k in claves)) claves[k] = b.p || ""; });
    const d = {
      mes: CAB.mes, canal: CAB.canal || CANAL,
      titulo: CAB.titulo, eyebrow: CAB.eyebrow, dek: CAB.dek,
      objetivo: claves.objetivo, recursos: claves.recursos, cadencia: claves.cadencia,
      brief: brief.filter(b => !(claveDe(b) && claves[claveDe(b)] === (b.p || ""))), obras: CAB.obras,
      mensajes: MSGS.map(m => ({
        fecha: m.fecha, criterio: m.criterio, objetivo: m.objetivo, flag: m.flag || undefined,
        estado: m.estado, copy: m.copy || undefined, meta: m.meta,
        encuesta: m.encuesta || undefined,
        lead: m.lead || undefined,
        variantes: (m.variantes || []).length ? m.variantes : undefined,
        // Instagram: el carrusel y su aprobación por placa. WhatsApp no los trae.
        tipo: m.tipo && m.tipo !== "post" ? m.tipo : undefined,
        placas: (m.placas || []).length ? m.placas : undefined,
        copy_estado: (m.placas || []).length ? m.copy_estado : undefined,
        figma_file: m.figma_file || undefined,
      })),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));
    // El canal va en el nombre: un mes puede estar dos veces en la misma carpeta.
    a.download = `contenidos-${CANAL}-${CAB.mes}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // El calendario del mes tal como se ve en pantalla, en un PDF A4 apaisado.
  // Se dibuja aparte, a ancho de escritorio (así en el celular tampoco sale la lista),
  // y se pasa a imagen con html2canvas + jsPDF, las mismas que usan las fichas.
  async function exportarPDF() {
    if (!CAB) return;
    if (!window.jspdf || !window.html2canvas) {
      lkAviso("No se pudieron cargar las librerías para generar el PDF. Recargá la página (Cmd+Shift+R) e intentá de nuevo.");
      return;
    }
    const ANCHO = 1400;
    const p = String(MES).split("-");
    const nombreMes = MES_NOMBRE[(+p[1]) - 1] || "";
    const titulo = `${C().corto} · ${nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1)} ${p[0]}`;
    const movia = MOVIENDO; MOVIENDO = "";
    const hoja = document.createElement("div");
    hoja.className = "ct-pdf-hoja";
    hoja.style.width = ANCHO + "px";
    hoja.innerHTML = `<header class="ct-pdf-cab"><span>Cronograma de contenidos · Leuk</span>
        <h1>${esc(titulo)}</h1>${CAB.titulo ? `<p>${esc(CAB.titulo)}</p>` : ""}</header>
      ${calendarioHTML(true)}`;
    MOVIENDO = movia;
    document.body.appendChild(hoja);
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const cv = await html2canvas(hoja, { scale: 2, backgroundColor: "#FAFAFA", logging: false,
        windowWidth: ANCHO + 40 });
      const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true });
      // Entra entero en una hoja: se achica por el lado que primero toque el borde.
      const W = 297, H = 210, M = 8;
      const k = Math.min((W - 2 * M) / cv.width, (H - 2 * M) / cv.height);
      const w = cv.width * k, h = cv.height * k;
      pdf.addImage(cv.toDataURL("image/jpeg", 0.92), "JPEG", (W - w) / 2, M, w, h);
      pdf.save(`Cronograma ${C().corto} - ${nombreMes} ${p[0]}.pdf`);
    } catch (e) {
      lkAviso("No se pudo generar el PDF: " + e.message);
    } finally {
      hoja.remove();
    }
  }

  // Importa un mes entero. Si el mes ya existe pide confirmación y REEMPLAZA sus
  // mensajes (los comentarios se van con ellos: por eso el aviso es explícito).
  async function importar(file) {
    let d; try { d = JSON.parse(await file.text()); } catch (e) { lkAviso("Ese archivo no es un .json válido."); return; }
    if (!d || !d.mes || !Array.isArray(d.mensajes)) { lkAviso("Al .json le falta 'mes' o 'mensajes'."); return; }

    // Un .json sin canal es de antes de los canales: es de WhatsApp. Y si trae uno
    // que no es el que estás mirando, se avisa en vez de mezclar los cronogramas.
    const canalJson = d.canal || "whatsapp";
    if (canalJson !== CANAL) {
      lkAviso(`Ese archivo es del cronograma de ${(CANALES[canalJson] || {}).corto || canalJson}` +
            ` y estás parada en ${C().corto}.\n\nAbrí la solapa de ${(CANALES[canalJson] || {}).corto || canalJson} e importalo desde ahí.`);
      return;
    }

    const existe = MESES.some(x => x.mes === d.mes);
    if (existe && !(await lkConfirmar(`${cap(mesLabel(d.mes))} de ${C().corto} ya está cargado.\n\nImportar REEMPLAZA sus ${C().unidadPl} y borra los comentarios que tengan. ¿Seguir?`, { ok: "Reemplazar", peligro: true }))) return;

    // Estados por clave o por nombre ("precisa feedback"). Uno que no se reconoce
    // entra como borrador y se avisa, en vez de guardar algo que nada sabe mostrar.
    const raros = [...new Set(d.mensajes.map(m => m.estado).filter(s => s && !estadoDe(s)))];
    if (raros.length && !(await lkConfirmar(`Estos estados no los conozco: ${raros.map(s => `"${s}"`).join(", ")}.\n\n` +
        `Esos ${C().unidadPl} entran como Borrador. Los que valen: ${Object.values(ESTADOS).map(v => v.t).join(", ")}. ¿Seguir?`, { ok: "Importar igual" }))) return;

    // Objetivo / recursos / cadencia de arriba van como los primeros cuadrantes del
    // brief; si el brief ya traía uno con ese título, gana el de arriba.
    const arriba = CLAVES_MES.filter(([k]) => textoClave(d[k])).map(([k, h]) => ({ k, h, p: textoClave(d[k]) }));
    const brief = [
      ...arriba.map(({ h, p }) => ({ h, p })),
      ...(Array.isArray(d.brief) ? d.brief : []).filter(b => !arriba.some(a => a.k === claveDe(b))),
    ];

    const autor = SES().nombre ? SES().nombre() : "", email = SES().email ? SES().email() : "";
    const cab = {
      mes: d.mes, canal: CANAL, titulo: d.titulo || "", eyebrow: d.eyebrow || "", dek: d.dek || "",
      brief, obras: d.obras || [],
      autor, autor_email: email,
    };
    let r = await fetch(url("contenidos_meses"), {
      method: "POST", headers: head({ Prefer: "resolution=merge-duplicates,return=minimal" }), body: JSON.stringify([cab]),
    });
    if (!r.ok) { lkAviso("No se pudo crear el mes. ¿Corriste el SQL de contenidos?"); return; }

    if (existe) await fetch(url(`contenidos?mes=eq.${enc(d.mes)}&canal=eq.${CANAL}`), { method: "DELETE", headers: head() });

    const filas = d.mensajes.map((m, i) => ({
      mes: d.mes, canal: CANAL, fecha: m.fecha, criterio: m.criterio || "", objetivo: m.objetivo || "",
      flag: m.flag || "", copy: m.copy || "", meta: m.meta || {},
      encuesta: m.encuesta || null, lead: m.lead || "", variantes: m.variantes || [],
      tipo: m.tipo || "post", placas: m.placas || [], copy_estado: m.copy_estado || "borrador",
      figma_file: m.figma_file || null,
      estado: estadoDe(m.estado) || "borrador", orden: i, autor, autor_email: email,
    }));
    r = await fetch(url("contenidos"), { method: "POST", headers: head({ Prefer: "return=minimal" }), body: JSON.stringify(filas) });
    if (!r.ok) { lkAviso(`El mes se creó pero fallaron ${C().unidadPl}:\n` + (await r.text()).slice(0, 300)); }

    MES = d.mes; await traerMeses(); await traerMes(MES); pintar();
  }

  /* ===================== AVISOS (la campanita) =====================
     No hay mail: los avisos ESPERAN a la persona en la plataforma. Por eso el
     contenido del panel se calcula SIEMPRE contra la base (lo que está pendiente
     de verdad, sin importar el mes abierto) y la marca de "visto" sólo decide
     qué se resalta como nuevo.

     Esa marca vive en localStorage, o sea que es por dispositivo. Es a propósito:
     evita otra migración y no se pierde nada, porque si se desincroniza lo único
     que cambia es el número del globo, nunca la lista.                        */
  const VISTO_KEY = "contenidos_visto_v1";
  const vistoEn = () => { try { return +localStorage.getItem(VISTO_KEY) || 0; } catch (e) { return 0; } };
  const marcarVisto = () => { try { localStorage.setItem(VISTO_KEY, String(Date.now())); } catch (e) { } };
  let AVISOS = { sale: [], tarde: [], sugs: [], coms: [], mias: [], cargado: false };
  /* Responsables por canal (tabla contenidos_responsables): quién HACE y quién REVISA.
     Deciden a quién le llegan los avisos y qué ve cada uno en Mi día. null = la tabla
     todavía no existe (falta el SQL): en ese caso se sigue como antes, todo a quien edita. */
  let RESP = null;
  const yoC = () => (SES().email ? SES().email() : "").toLowerCase();
  const papelesEn = canal => RESP ? RESP.filter(r => r.canal === canal && String(r.email).toLowerCase() === yoC()).map(r => r.papel)
                                  : (puedeEditar() ? ["hace", "revisa"] : []);
  const misCanales = () => Object.keys(CANALES).filter(c => papelesEn(c).length);
  const nombresDe = (canal, papel) => (RESP || []).filter(r => r.canal === canal && r.papel === papel).map(r => r.nombre || r.email.split("@")[0]);
  async function traerResponsables() {
    try {
      const [r, rE] = await Promise.all([
        fetch(url("contenidos_responsables?select=canal,email,papel,nombre"), { headers: head() }),
        EQUIPO_RPC ? fetch(url("rpc/equipo_contenidos"), { method: "POST", headers: head(), body: "{}" }) : null,
      ]);
      RESP = r.ok ? await r.json() : (r.status === 404 ? null : RESP);
      if (rE && rE.ok) EQUIPO = await rE.json();
      else if (rE && rE.status === 404) EQUIPO_RPC = false;   // falta 2026-10-21-contenidos-menciones.sql
    } catch (e) { }
  }

  /* ---- Menciones (@Nombre) en los comentarios ----------------------------
     Mismo criterio que Tareas y Acciones: se guardan como texto plano ("@Carla Ruiz")
     y se reconocen contra los nombres del equipo de Contenidos. Sin el SQL, el equipo
     son los responsables de los canales. Te "mencionan" sólo si lo escribió otra persona. */
  let EQUIPO = [];          // [{email, nombre}] — quién entra a Contenidos
  let EQUIPO_RPC = true;
  let MENC = null;          // {el, desde, lista, i} mientras está abierto el desplegable de @
  const lowC = s => String(s || "").toLowerCase();
  const sinTildesC = s => lowC(s).normalize("NFD").replace(/[̀-ͯ]/g, "");
  function equipo() {
    if (EQUIPO.length) return EQUIPO;
    const vistos = {};
    (RESP || []).forEach(r => { if (r.nombre && !vistos[lowC(r.email)]) vistos[lowC(r.email)] = { email: r.email, nombre: r.nombre }; });
    return Object.values(vistos).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }
  const escReC = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function reMenciones(escapar) {
    const nombres = equipo().map(p => p.nombre).filter(Boolean).sort((a, b) => b.length - a.length);
    if (!nombres.length) return null;
    return new RegExp(`@(${nombres.map(n => escReC(escapar ? esc(n) : n)).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  }
  function mencionesEn(texto) {
    const re = texto && texto.includes("@") && reMenciones(false);
    if (!re) return [];
    const out = new Set();
    for (const m of texto.matchAll(re)) { const p = equipo().find(x => lowC(x.nombre) === lowC(m[1])); if (p) out.add(lowC(p.email)); }
    return [...out];
  }
  // Texto de comentario → HTML escapado con las menciones resaltadas (la tuya, en otro color).
  function conMenciones(texto) {
    const h = esc(texto), re = reMenciones(true);
    const out = re ? h.replace(re, (m, n) => {
      const p = equipo().find(x => esc(lowC(x.nombre)) === lowC(n));
      return `<span class="ct-arroba ${p && lowC(p.email) === yoC() ? "yo" : ""}">${m}</span>`;
    }) : h;
    return window.LK_IMG ? LK_IMG.html(out) : out;   // [img:…] → miniatura (comentarios-img.js)
  }
  const meNombra = c => !!yoC() && lowC(c.autor_email) !== yoC() && mencionesEn(c.texto).includes(yoC());

  // Autocompletar: escribir @ en un comentario abre la lista del equipo.
  function buscarMencion(el) {
    const pos = el.selectionStart;
    const m = el.value.slice(0, pos).match(/(^|\s)@([^@\n]{0,30})$/);
    if (!m) return cerrarMenc();
    const q = sinTildesC(m[2]);
    // Recién elegida ("@Carla Ruiz "): no volver a abrir la lista.
    if (/\s$/.test(m[2]) && equipo().some(p => sinTildesC(p.nombre) === q.trim())) return cerrarMenc();
    const lista = equipo().filter(p => {
      const n = sinTildesC(p.nombre);
      return !q || n.startsWith(q) || n.split(/\s+/).some(w => w.startsWith(q));
    }).slice(0, 6);
    if (!lista.length) return cerrarMenc();
    const i = MENC && MENC.el === el ? Math.min(MENC.i, lista.length - 1) : 0;
    MENC = { el, desde: pos - m[2].length - 1, lista, i };
    pintarMenc();
  }
  function pintarMenc() {
    let d = document.querySelector(".ct-menc");
    if (!d) { d = document.createElement("div"); d.className = "ct-menc"; d.setAttribute("role", "listbox"); document.body.appendChild(d); }
    d.innerHTML = MENC.lista.map((p, i) => `<button type="button" class="${i === MENC.i ? "on" : ""}" data-menc="${i}" role="option" aria-selected="${i === MENC.i}">
      <span class="av">${esc(iniciales(p.nombre))}</span><span>${esc(p.nombre)}${lowC(p.email) === yoC() ? " (vos)" : ""}</span></button>`).join("");
    const r = MENC.el.getBoundingClientRect(), alto = d.offsetHeight;
    d.style.left = Math.max(8, Math.min(r.left, innerWidth - d.offsetWidth - 8)) + "px";
    d.style.top = (r.bottom + 4 + alto > innerHeight ? Math.max(8, r.top - alto - 4) : r.bottom + 4) + "px";
  }
  function cerrarMenc() {
    MENC = null;
    const d = document.querySelector(".ct-menc"); if (d) d.remove();
  }
  function elegirMenc(i) {
    if (!MENC || !MENC.lista[i]) return;
    const { el, desde } = MENC, p = MENC.lista[i];
    const ins = `@${p.nombre} `;
    el.value = el.value.slice(0, desde) + ins + el.value.slice(el.selectionStart);
    const caret = desde + ins.length;
    cerrarMenc();
    el.focus(); el.setSelectionRange(caret, caret);
  }
  // Una sola vez para todo el documento: enganchar() corre en cada repintado.
  // keydown va en captura para ganarle al Enter que manda el comentario.
  (function engancharMenciones() {
    const campo = t => t instanceof Element && t.matches("textarea[data-nuevo]");
    document.addEventListener("input", ev => { if (campo(ev.target)) buscarMencion(ev.target); });
    document.addEventListener("keydown", ev => {
      if (!MENC || ev.target !== MENC.el) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault(); ev.stopPropagation();
        MENC.i = (MENC.i + (ev.key === "ArrowDown" ? 1 : -1) + MENC.lista.length) % MENC.lista.length;
        return pintarMenc();
      }
      if ((ev.key === "Enter" && !ev.shiftKey) || ev.key === "Tab") { ev.preventDefault(); ev.stopPropagation(); return elegirMenc(MENC.i); }
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); return cerrarMenc(); }
    }, true);
    // Elegir con el mouse sin que el campo pierda el foco.
    document.addEventListener("mousedown", ev => {
      const b = ev.target instanceof Element && ev.target.closest(".ct-menc [data-menc]"); if (!b) return;
      ev.preventDefault(); elegirMenc(+b.dataset.menc);
    });
    document.addEventListener("focusout", ev => {
      if (MENC && ev.target === MENC.el) setTimeout(() => { if (MENC && document.activeElement !== MENC.el) cerrarMenc(); }, 150);
    });
    document.addEventListener("scroll", ev => { if (MENC && !campo(ev.target)) cerrarMenc(); }, true);
  })();
  let PANEL = false;

  async function traerAvisos() {
    if (!(SES().puedeVerContenidos && SES().puedeVerContenidos())) return;
    const hoy = hoyISO();
    const atras = new Date(); atras.setDate(atras.getDate() - 10);
    const desde = `${atras.getFullYear()}-${String(atras.getMonth() + 1).padStart(2, "0")}-${String(atras.getDate()).padStart(2, "0")}`;
    try {
      const pResp = traerResponsables();
      const [rm, rs, rc, rk] = await Promise.all([
        // La campanita NO se filtra por canal: es una sola y avisa de todos.
        fetch(url(`contenidos?fecha=gte.${desde}&fecha=lte.${hoy}&select=id,mes,canal,fecha,criterio,estado&order=fecha.asc`), { headers: head() }),
        fetch(url("contenidos_comentarios?tipo=eq.sugerencia&select=*&order=creado.desc&limit=60"), { headers: head() }),
        fetch(url("contenidos_comentarios?tipo=eq.comentario&resuelto=is.false&select=*&order=creado.desc&limit=40"), { headers: head() }),
        // Comentarios con @ de los últimos 30 días: de ahí salen las menciones (de cualquier canal).
        fetch(url(`contenidos_comentarios?texto=like.*%40*&creado=gte.${new Date(Date.now() - 30 * 864e5).toISOString()}&select=*&order=creado.desc&limit=80`), { headers: head() }),
      ]);
      await pResp;
      const msgs = rm.ok ? await rm.json() : [];
      const sugs = rs.ok ? await rs.json() : [];
      const coms = rc.ok ? await rc.json() : [];
      const conArroba = rk.ok ? await rk.json() : [];
      const yo = (SES().email() || "").toLowerCase();

      AVISOS = {
        // Lo que sale hoy, y lo que ya debería haber salido sin estar aprobado.
        sale:  msgs.filter(m => m.fecha === hoy),
        tarde: msgs.filter(m => m.fecha < hoy && !yaAprobado(m)),
        sugs:  sugs.filter(g => !g.decision),
        coms:  coms.filter(c => String(c.autor_email || "").toLowerCase() !== yo),
        // Para quien sugiere: en qué terminó lo suyo.
        mias:  sugs.filter(g => g.decision && String(g.autor_email || "").toLowerCase() === yo),
        // Donde te mencionaron (aunque no seas responsable de ese canal).
        menc:  conArroba.filter(meNombra),
        cargado: true,
      };
      // Para el número del menú: piezas que te toca mover (a revisar si revisás; con ajustes si hacés)
      const enCurso = await piezasEnCurso(misCanales());
      AVISOS.meToca = enCurso.filter(m => (m.estado === "revision" && papelesEn(m.canal).includes("revisa"))
                                       || (m.estado === "cambios" && papelesEn(m.canal).includes("hace"))).length;
      // nombre del mensaje al que pertenece cada sugerencia/comentario
      const ids = [...new Set([...AVISOS.sugs, ...AVISOS.coms, ...AVISOS.mias, ...AVISOS.menc].map(x => x.contenido_id))];
      if (ids.length) {
        const r = await fetch(url(`contenidos?id=in.(${ids.join(",")})&select=id,mes,canal,fecha,criterio`), { headers: head() });
        if (r.ok) {
          const por = {}; (await r.json()).forEach(m => { por[m.id] = m; });
          [...AVISOS.sugs, ...AVISOS.coms, ...AVISOS.mias, ...AVISOS.menc].forEach(x => { x._m = por[x.contenido_id]; });
        }
      }
    } catch (e) { }
  }

  // Cuántos avisos son NUEVOS desde la última vez que se abrió el panel.
  // El número del menú: las piezas que te toca mover (lo mismo que cuenta Mi día)
  function cuentaAvisos() { return AVISOS.meToca || 0; }


  // El contador también en la solapa del módulo, para verlo desde cualquier lado.
  function pintarBadgeNav() {
    const b = document.querySelector('#nav [data-mod="contenidos"]'); if (!b) return;
    const n = cuentaAvisos();
    let p = b.querySelector(".ct-navpunto");
    if (!n) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement("span"); p.className = "ct-navpunto"; b.appendChild(p); }
    p.textContent = n > 9 ? "9+" : String(n);
  }

  // app.js llama a esto al terminar de arrancar, para que el contador aparezca
  // aunque la persona todavía no haya entrado al módulo.
  window.avisosContenidos = async function () { await traerAvisos(); pintarBadgeNav(); };

  /* ---- Mi día (Inicio) y notificaciones: según tu PAPEL en cada canal ----
     Quien HACE un canal ve lo que está atrasado o sale pronto sin aprobar y lo que le
     pidieron corregir; quien lo REVISA, lo que le mandaron a revisar. Los dos, los
     comentarios y sugerencias de la otra parte. Quien no es responsable de ningún canal
     sólo se entera de qué pasó con sus propias sugerencias.
     Devuelven datos; el dibujo lo hace app.js. */
  const dias = f => f ? Math.round((aFecha(f) - aFecha(hoyISO())) / 864e5) : null;   // null = todavía sin fecha
  const isoMas = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  // Las piezas "en curso" de mis canales: en revisión o con cambios pedidos, del último mes para acá.
  async function piezasEnCurso(canales) {
    if (!canales.length) return [];
    try {
      const r = await fetch(url(`contenidos?canal=in.(${canales.join(",")})&or=(fecha.gte.${isoMas(-30)},fecha.is.null)&select=id,mes,canal,fecha,criterio,estado&order=fecha.asc`), { headers: head() });
      return r.ok ? await r.json() : [];
    } catch (e) { return []; }
  }
  window.miDiaContenidos = async function () {
    if (!(SES().puedeVerContenidos && SES().puedeVerContenidos())) return null;
    await traerAvisos();
    const hoy = hoyISO(), canales = misCanales();
    const pieza = (m, extra) => Object.assign({ id: m.id, canal: m.canal, mes: m.mes, titulo: m.criterio || "Sin título",
      canalT: (CANALES[m.canal] || {}).corto || m.canal, estado: (ESTADOS[m.estado] || {}).t || m.estado }, extra);
    const out = [];
    out.papeles = [...new Set(canales.flatMap(papelesEn))];
    // Tus sugerencias: en qué terminaron (última semana) — para cualquiera
    const semana = Date.now() - 7 * 864e5;
    AVISOS.mias.filter(g => g._m && Date.parse(g.decidido_en || g.creado) > semana)
      .forEach(g => out.push(pieza(g._m, { tipo: "decision", aceptada: g.decision === "aceptada" })));
    if (!canales.length) return out;

    const todas = await piezasEnCurso(canales);
    const tomadas = new Set();
    todas.forEach(m => {
      const p = papelesEn(m.canal);
      if (m.estado === "revision" && p.includes("revisa")) { out.push(pieza(m, { tipo: "revisar", dias: dias(m.fecha) })); tomadas.add(m.id); }
      else if (m.estado === "cambios" && p.includes("hace")) { out.push(pieza(m, { tipo: "corregir", dias: dias(m.fecha) })); tomadas.add(m.id); }
    });
    const enMis = m => canales.includes(m.canal) && !tomadas.has(m.id);
    AVISOS.sale.filter(enMis).forEach(m => out.push(pieza(m, { tipo: "pieza", dias: 0, ok: yaAprobado(m) })));
    AVISOS.tarde.filter(enMis).forEach(m => out.push(pieza(m, { tipo: "pieza", dias: Math.min(-1, dias(m.fecha)), ok: false })));
    todas.filter(m => enMis(m) && m.fecha > hoy && m.fecha <= isoMas(7) && !yaAprobado(m) && papelesEn(m.canal).includes("hace"))
      .forEach(m => out.push(pieza(m, { tipo: "pieza", dias: dias(m.fecha), ok: false })));

    const hilos = {};                            // comentarios y sugerencias abiertos de OTROS, por pieza
    [...AVISOS.sugs.map(x => [x, "sugs"]), ...AVISOS.coms.map(x => [x, "coms"])].forEach(([x, k]) => {
      if (!x._m || !canales.includes(x._m.canal) || String(x.autor_email || "").toLowerCase() === yoC()) return;
      const h = hilos[x.contenido_id] = hilos[x.contenido_id] || pieza(x._m, { tipo: "hilo", sugs: 0, coms: 0 });
      h[k]++;
    });
    const res = out.concat(Object.values(hilos));
    res.papeles = out.papeles;                   // concat no copia la propiedad: app.js la usa para los contadores
    return res;
  };

  /* Notificaciones: comentarios/sugerencias de otros en mis canales, respuestas a mis
     sugerencias, y los cambios de estado que me tocan (a revisar si reviso; pidieron
     cambios o aprobaron si hago). El estado no guarda cuándo cambió: se compara contra
     el último visto (localStorage, por persona); la primera vez sólo se anota. */
  window.notisContenidos = async function () {
    if (!(SES().puedeVerContenidos && SES().puedeVerContenidos())) return null;
    await traerAvisos(); pintarBadgeNav();
    const donde = m => m ? `${m.criterio || "Sin título"} · ${(CANALES[m.canal] || {}).corto || m.canal}` : "";
    const ir = m => () => m && window.irAPieza(m.id, m.canal, m.mes);
    const out = AVISOS.mias.filter(g => g._m).map(g => ({ key: `ct-d-${g.id}`, ts: g.decidido_en || g.creado,
      ic: g.decision === "aceptada" ? "check_circle" : "cancel",
      tit: g.decision === "aceptada" ? "Aceptaron tu sugerencia" : "Descartaron tu sugerencia", txt: donde(g._m), ir: ir(g._m) }));
    // Menciones: le llegan a quien nombraron, sea o no responsable del canal.
    (AVISOS.menc || []).filter(c => c._m).forEach(c => out.push({ key: `ct-${c.id}`, ts: c.creado, ic: "alternate_email",
      tit: `${c.autor || "Alguien"} te mencionó`, txt: donde(c._m), ir: ir(c._m) }));
    const canales = misCanales();
    if (!canales.length) return out;
    [...AVISOS.sugs, ...AVISOS.coms]
      .filter(x => x._m && canales.includes(x._m.canal) && String(x.autor_email || "").toLowerCase() !== yoC() && !meNombra(x))
      .forEach(x => out.push({ key: `ct-${x.id}`, ts: x.creado, ic: "rate_review",
        tit: `${x.autor || "Alguien"} ${x.tipo === "sugerencia" ? "sugirió un cambio" : "comentó"}`, txt: donde(x._m), ir: ir(x._m) }));

    const KEY = "notis_ct_estados:" + yoC();
    let antes = null; try { antes = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    const ahora = {}, TXT = { revision: ["Te piden feedback", "revisa"], cambios: ["Dejaron ajustes en una pieza", "hace"], aprobado: ["Una pieza quedó lista para publicar", "hace"] };
    (await piezasEnCurso(canales)).forEach(m => {
      ahora[m.id] = m.estado;
      const t = TXT[m.estado];
      if (antes && antes[m.id] !== m.estado && t && papelesEn(m.canal).includes(t[1]))
        out.push({ key: `ct-e-${m.id}-${m.estado}-${Date.now()}`, ts: new Date().toISOString(), ic: m.estado === "aprobado" ? "check_circle" : "rate_review",
          tit: t[0], txt: donde(m), ir: ir(m) });
    });
    try { localStorage.setItem(KEY, JSON.stringify(ahora)); } catch (e) { }
    return out;
  };

  window.irAPieza = (id, canal, mes) => {
    if (!CANALES[canal] || !SES().irA) return;
    PENDIENTE = { canal, id, mes };
    SES().irA(CANALES[canal].pagina);
  };

  function panelHTML() {
    const ed = puedeEditar(), v = vistoEn();
    const nuevo = ts => Date.parse(ts) > v ? " nuevo" : "";
    // Cada aviso sabe de qué canal es: si no es el que estás mirando, lo dice y
    // el click cambia de solapa antes de llevarte a la pieza.
    const linea = (id, cls, ic, txt, sub, canal) => {
      const cn = canal || CANAL;
      const otro = cn !== CANAL && CANALES[cn] ? ` <span class="ct-aviso-canal"><span class="msi">${CANALES[cn].icono}</span> ${esc(CANALES[cn].corto)}</span>` : "";
      return `<button class="ct-aviso${cls}" data-ir-aviso="${id}" data-ir-canal="${esc(cn)}"><span class="ic"><span class="msi">${ic}</span></span>
        <span class="tx">${txt}${otro}${sub ? `<small>${sub}</small>` : ""}</span></button>`;
    };
    const cuando2 = f => { const c = cuando(f); return c.t; };

    let cuerpo = "";
    const menc = (AVISOS.menc || []).filter(c => c._m).slice(0, 10);
    if (menc.length) cuerpo += `<h5>Te mencionaron</h5>` +
      menc.map(c => linea(c.contenido_id, nuevo(c.creado), "@",
        `${esc(c.autor || "Alguien")} en <b>${esc(c._m.criterio || "algo del mes")}</b>`,
        esc((window.LK_IMG ? LK_IMG.plano(c.texto || "") : (c.texto || "")).slice(0, 60)), c._m.canal)).join("");
    if (ed) {
      if (AVISOS.tarde.length) cuerpo += `<h5>Ya tendrían que haber salido</h5>` +
        AVISOS.tarde.map(m => linea(m.id, " urgente", "!", esc(m.criterio || "Sin título"),
          `${m.fecha.slice(8)}/${m.fecha.slice(5, 7)} · ${ESTADOS[m.estado] ? ESTADOS[m.estado].t : m.estado} · ${cuando2(m.fecha)}`,
          m.canal)).join("");
      if (AVISOS.sale.length) cuerpo += `<h5>Sale hoy</h5>` +
        AVISOS.sale.map(m => linea(m.id, "", "send", esc(m.criterio || "Sin título"),
          ESTADOS[m.estado] ? ESTADOS[m.estado].t : m.estado, m.canal)).join("");

      // Las sugerencias se agrupan por día: un bloque, no un aviso por cada una.
      if (AVISOS.sugs.length) {
        const porDia = {};
        AVISOS.sugs.forEach(g => { const d = String(g.creado).slice(0, 10); (porDia[d] = porDia[d] || []).push(g); });
        cuerpo += `<h5>Sugerencias sin resolver</h5>`;
        Object.keys(porDia).sort().reverse().forEach(d => {
          const c = cuando(d);
          cuerpo += `<p class="ct-aviso-dia">${c.t === "hoy" ? "Hoy" : c.t === "ayer" ? "Ayer" : d.slice(8) + "/" + d.slice(5, 7)} · ${porDia[d].length}</p>` +
            porDia[d].map(g => linea(g.contenido_id, nuevo(g.creado), "✎",
              `${esc(g.autor || "Alguien")} en <b>${esc((g._m || {}).criterio || "algo del mes")}</b>`,
              `«${esc((g.original || "").slice(0, 40))}» → «${esc((g.propuesto || "").slice(0, 40))}»`,
              (g._m || {}).canal)).join("");
        });
      }
      const coms = AVISOS.coms.filter(c => !meNombra(c));   // las que te nombran ya están arriba
      if (coms.length) cuerpo += `<h5>Comentarios sin resolver</h5>` +
        coms.map(c => linea(c.contenido_id, nuevo(c.creado), "chat_bubble",
          `${esc(c.autor || "Alguien")} en <b>${esc((c._m || {}).criterio || "algo del mes")}</b>`,
          esc((window.LK_IMG ? LK_IMG.plano(c.texto || "") : (c.texto || "")).slice(0, 60)), (c._m || {}).canal)).join("");
    }
    if (!ed && AVISOS.mias.length) {
      cuerpo += `<h5>Tus sugerencias</h5>` +
        AVISOS.mias.slice(0, 15).map(g => linea(g.contenido_id, nuevo(g.decidido_en || g.creado),
          g.decision === "aceptada" ? "✓" : "✗",
          `<b>${g.decision === "aceptada" ? "Aceptada" : "Descartada"}</b>${g.decidido_por ? " por " + esc(g.decidido_por) : ""}`,
          `«${esc((g.original || "").slice(0, 45))}»`, (g._m || {}).canal)).join("");
    }

    return `<div class="ct-panel">
      <div class="ct-panel-cab"><b>Avisos</b><button data-cerrar-panel="1" title="Cerrar">✕</button></div>
      ${cuerpo || `<p class="ct-com-vacio" style="padding:14px">Nada pendiente por ahora.</p>`}
    </div>`;
  }

  /* ===================== SUGERIR UN CAMBIO ===================== 
     Se selecciona un tramo del copy y aparece un botón flotante. Los offsets se
     calculan CONTRA EL TEXTO FUENTE en el momento de la selección, así que el
     botón puede robar el foco sin problema.                                     */
  let TOOL = null;
  function ocultarTool() { if (TOOL) { TOOL.remove(); TOOL = null; } }

  function montarSeleccion() {
    document.addEventListener("mouseup", ev => {
      if (ev.target.closest && ev.target.closest(".ct-seltool")) return;   // click dentro del propio panel
      setTimeout(verSeleccion, 0);
    });
    document.addEventListener("keyup", ev => { if (ev.key === "Escape") ocultarTool(); });
    // El botón chico se esconde al hacer scroll, pero el cuadro ABIERTO no:
    // ahí ya hay texto tipeado y perderlo por moverse un poco sería inaceptable.
    window.addEventListener("scroll", () => {
      if (TOOL && !TOOL.classList.contains("abierto")) ocultarTool();
    }, true);
  }

  function verSeleccion() {
    ocultarTool();
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    const nodo = r.startContainer.nodeType === Node.TEXT_NODE ? r.startContainer.parentElement : r.startContainer;
    const cont = nodo && nodo.closest && nodo.closest(".ct-copy[data-c]");
    if (!cont || !cont.contains(r.endContainer)) return;

    const desde = offsetFuente(cont, r.startContainer, r.startOffset);
    const hasta = offsetFuente(cont, r.endContainer, r.endOffset);
    if (desde < 0 || hasta < 0 || hasta <= desde) return;

    const msg = cont.closest(".ct-msg"); if (!msg) return;
    const m = MSGS.find(x => x.id === msg.dataset.id); if (!m) return;
    const campo = cont.dataset.c;
    const txt = leerCampo(m, campo);
    if (typeof txt !== "string" || txt.slice(desde, hasta) !== r.toString()) return;  // desalineado: no arriesgamos
    // no permitir dos sugerencias sobre el mismo tramo
    if (sugsDe(m, campo).some(g => desde < g.hasta && hasta > g.desde)) return;

    const caja = r.getBoundingClientRect();
    TOOL = document.createElement("div");
    TOOL.className = "ct-seltool";
    TOOL.dataset.id = m.id; TOOL.dataset.campo = campo;
    TOOL.dataset.desde = desde; TOOL.dataset.hasta = hasta;
    TOOL.innerHTML = `<button data-abrir="1">✎ Sugerir cambio</button>`;
    document.body.appendChild(TOOL);
    TOOL.style.top = Math.min(innerHeight - 60, caja.bottom + 8) + "px";
    TOOL.style.left = Math.max(8, Math.min(innerWidth - TOOL.offsetWidth - 8, caja.left)) + "px";

    TOOL.onclick = ev => {
      if (ev.target.closest("[data-abrir]")) return abrirComposer(txt.slice(desde, hasta));
      if (ev.target.closest("[data-cancelar]")) return ocultarTool();
      if (ev.target.closest("[data-enviar-sug]")) return enviarSugerencia();
    };
  }

  function abrirComposer(original) {
    TOOL.classList.add("abierto");
    TOOL.innerHTML = `
      <p class="ct-seltool-t">Cómo debería quedar</p>
      <div class="ct-seltool-orig"><del>${esc(original)}</del></div>
      <textarea class="ct-seltool-ta" rows="2" spellcheck="false" placeholder="Escribí cómo debería quedar"></textarea>
      <div class="ct-seltool-accs">
        <button class="btn-mini" data-cancelar="1">Cancelar</button>
        <button class="btn-mini on" data-enviar-sug="1">Sugerir</button>
      </div>`;
    const ta = TOOL.querySelector(".ct-seltool-ta");
    // Arranca vacío (pedido del equipo, oct 2026): el original ya se ve tachado arriba.
    ta.focus({ preventScroll: true });
    TOOL.dataset.original = original;
    ta.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); enviarSugerencia(); }
      if (ev.key === "Escape") ocultarTool();
    });
    // Al abrirse el cuadro crece mucho: hay que reubicarlo en los DOS ejes o se
    // sale de la pantalla (se notaba en celular, donde ocupa casi todo el ancho).
    const caja = TOOL.getBoundingClientRect();
    if (caja.bottom > innerHeight - 8) TOOL.style.top = Math.max(8, innerHeight - caja.height - 8) + "px";
    TOOL.style.left = Math.max(8, Math.min(innerWidth - caja.width - 8, caja.left)) + "px";
  }

  async function enviarSugerencia() {
    const t = TOOL; if (!t) return;
    const propuesto = t.querySelector(".ct-seltool-ta").value;
    const original = t.dataset.original;
    if (propuesto === original) { lkAviso("El texto propuesto es igual al original."); return; }
    if (!propuesto.trim() && !(await lkConfirmar("El cuadro está vacío: ¿sugerís borrar este fragmento?", { ok: "Sugerir borrarlo" }))) return;
    const fila = {
      contenido_id: t.dataset.id, tipo: "sugerencia", campo: t.dataset.campo,
      desde: +t.dataset.desde, hasta: +t.dataset.hasta, original, propuesto,
      texto: "", autor: SES().nombre ? SES().nombre() : "", autor_email: SES().email ? SES().email() : "",
    };
    const id = t.dataset.id;
    ocultarTool();
    const r = await fetch(url("contenidos_comentarios"), {
      method: "POST", headers: head({ Prefer: "return=minimal" }), body: JSON.stringify([fila]),
    });
    if (!r.ok) { lkAviso("No se pudo guardar la sugerencia."); return; }
    ABIERTOS[id] = true;
    await traerMes(MES); pintar();
  }

  const patchCom = (id, datos) => fetch(url(`contenidos_comentarios?id=eq.${id}`), {
    method: "PATCH", headers: head(), body: JSON.stringify(datos),
  });

  // Aceptar = aplicar el reemplazo al copy de verdad, y correr las demás
  // sugerencias del mismo campo para que sigan apuntando donde corresponde.
  async function aceptarSugerencia(id) {
    const m = MSGS.find(x => (COMS[x.id] || []).some(c => c.id === id)); if (!m) return;
    const g = (COMS[m.id] || []).find(c => c.id === id); if (!g) return;
    const txt = leerCampo(m, g.campo);
    if (typeof txt !== "string" || txt.slice(g.desde, g.hasta) !== g.original) {
      lkAviso("El texto original ya cambió, así que esta sugerencia no se puede aplicar. Descartala y volvé a proponerla.");
      return;
    }
    const nuevo = txt.slice(0, g.desde) + g.propuesto + txt.slice(g.hasta);
    const { col, val } = conCampo(m, g.campo, nuevo);
    try { await guardarCampo(m.id, col, val); }
    catch (e) { lkAviso("No se pudo aplicar el cambio. Puede que no tengas permiso."); return; }

    const delta = g.propuesto.length - g.original.length;
    for (const o of (COMS[m.id] || [])) {
      if (o.id === id || o.tipo !== "sugerencia" || o.decision || o.campo !== g.campo) continue;
      const esperado = o.desde >= g.hasta ? o.desde + delta : o.desde;
      let d = null;
      if (nuevo.slice(esperado, esperado + o.original.length) === o.original) d = esperado;
      else { const i = nuevo.indexOf(o.original); if (i >= 0) d = i; }
      if (d != null && d !== o.desde) await patchCom(o.id, { desde: d, hasta: d + o.original.length });
    }
    await patchCom(id, { decision: "aceptada", decidido_por: SES().nombre ? SES().nombre() : "", decidido_en: new Date().toISOString() });
    await traerMes(MES); pintar();
  }

  async function descartarSugerencia(id) {
    await patchCom(id, { decision: "descartada", decidido_por: SES().nombre ? SES().nombre() : "", decidido_en: new Date().toISOString() });
    await traerMes(MES); pintar();
  }

  /* ---- Refresco suave: trae comentarios y cambios de otros sin pisar lo que estás escribiendo ---- */
  function arrancarRefresco() {
    if (TIMER) return;
    TIMER = setInterval(async () => {
      const sec = $("#page-" + C().pagina);
      if (!sec || sec.classList.contains("hidden") || document.hidden) return;
      const foco = document.activeElement;
      // estás editando (también un link de Figma/Drive a medio pegar): no toco nada
      if (foco && (foco.isContentEditable || foco.tagName === "TEXTAREA" || foco.tagName === "INPUT" || foco.tagName === "SELECT")) return;
      if (VISTA === "resultados") return;   // ahí se cargan números: repintar borraría lo que estás tipeando
      await Promise.all([traerMes(MES), traerAvisos()]); pintar();
    }, 30000);
  }
})();
