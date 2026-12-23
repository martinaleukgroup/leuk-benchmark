/* ===================== FICHAS TÉCNICAS · PANTALLA =====================
   Desde el 02/11/2026 las fichas se generan solas (GitHub Actions, lun–vie 7:12, o el
   botón "⟳ Regenerar fichas"), así que ya no hay estados que alguien marque a mano
   (Solicitada / A actualizar / Finalizada): se apagaron, junto con la API de Apps Script
   que los leía (Martina, 02/11/2026).

   Desde el 11/12/2026 cada ficha tiene un estado con color (ver ETIQUETAS abajo) y el editor de
   fotos del generador (cambiar, agrandar, mover, espejar) vive en este panel.

   En su lugar, etiquetas automáticas que salen de lo que hizo el proceso
   (fichas-historial.json, lo escribe automatizacion/ci/fichas_cambiadas.py):
     · Nueva        la ficha se creó en los últimos DIAS_RECIENTE días
     · Actualizada  cambió en los últimos DIAS_RECIENTE días (con qué cambió)
     · Falta foto   alguna hoja de producto no tiene foto: lo único que pide trabajo
     · Discontinuada  todos sus colores/variantes discontinuados (dato del Hub)

   Si el historial no carga, la vista NO se rompe: se ven y descargan las fichas igual.
   ==================================================================== */
(function () {

  const $ = s => document.querySelector(s);
  const esc = s => (s == null ? "" : String(s))
    .replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const DIAS_RECIENTE = 15;
  const CARPETA_FOTOS = "https://drive.google.com/drive/folders/1OmHlMZ4sMK5890tNkRoeMoNZVgU15JLD";
  const ANCHO_A4 = 794;          // 210mm a 96dpi, el ancho fijo de .f-page

  // Estado de cada ficha, un color por estado (Dai, 11/12/2026):
  //   rojo    = para actualizar: cambió en el Hub o en Drive (fotos, carpetas) y todavía no está
  //             subida a Drive y la web, o tiene un problema (falta foto, sin carpeta, error)
  //   verde   = actualizada hace poco y ya subida a Drive y la web
  //   azul    = sin modificaciones
  //   violeta = nueva
  // Una ficha nueva que falta subir se ve violeta, con un punto rojo, y cuenta en "Para actualizar".
  // Los chips son filtros; "Falta foto", "Sin carpeta" y "Discontinuada" se suman como filtros chicos.
  const ETIQUETAS = [
    { k: "pendiente", txt: "Para actualizar", uno: "Para actualizar", cls: "fe-pendiente", tip: "Cambió en el Hub o en Drive y falta subirla, o tiene un problema" },
    { k: "nueva", txt: "Nuevas", uno: "Nueva", cls: "fe-nueva", tip: "Creadas en los últimos 15 días" },
    { k: "subida", txt: "Actualizadas y subidas", uno: "Actualizada y subida", cls: "fe-subida", tip: "Cambiaron en los últimos 15 días y ya están en Drive y la web" },
    { k: "igual", txt: "Sin cambios", cls: "fe-igual", tip: "No tuvieron modificaciones en los últimos 15 días" },
    { k: "foto", txt: "Falta foto", cls: "fe-foto", chico: true },
    { k: "drive", txt: "Sin carpeta en Drive", cls: "fe-foto", chico: true },
    { k: "discontinuada", txt: "Discontinuada", cls: "fe-discontinuada", chico: true },
  ];
  const ETQ = {}; ETIQUETAS.forEach(e => { ETQ[e.k] = e; });

  /* ---- estado en memoria ---- */
  let ITEMS = [];       // { ag, doc, h, etq: [k...], skus: [] }
  let HIST = {};        // agrupación → { creada, actualizada, cambios, falta_foto }
  let sel = null;       // agrupación seleccionada
  let FILTRO = "";      // "" = todas; si no, una clave de ETIQUETAS
  let BUSCA = "";
  let AVISO = "";       // el historial no cargó: se avisa pero la vista sigue
  let AMPLIADO = false; // la ficha sola, sin lista ni buscador
  let montado = false;
  // Editor de fotos (el "generador" dentro de la plataforma, Dai 11/12/2026)
  let CAND = null;      // assets/ficha/fotos/candidatas.json: {SKU: [{id, nombre, origen, actual}]}
  let ELEG = {};        // plataforma/pipeline/fotos_elegidas.json: {SKU hoja: {id?, zoom, x, y, espejo?}}
  const CAMB = {};      // cambios sin guardar: agrupación → {SKU hoja: {id?, zoom, x, y, espejo}}
  let VER_FOTOS = null; // SKU de la hoja con la grilla de fotos abierta
  let FN_VERSION = 0;   // versión de la función fichas-github (2 = acepta fotos)

  const ses = () => window.LEUK_SESION || {};
  const item = ag => ITEMS.filter(x => x.ag === ag)[0] || null;

  /* ================= DATOS ================= */

  const diasDesde = iso => {
    if (!iso) return Infinity;
    const d = new Date(iso + "T12:00:00");
    return (Date.now() - d.getTime()) / 86400000;
  };
  const fecha = iso => iso ? iso.split("-").reverse().join("/") : "";

  function construir() {
    const docs = (window.FichasDoc && window.FichasDoc.docs()) || [];
    ITEMS = docs.map(d => {
      const h = HIST[d.ag] || {};
      const etq = [];
      const dv = h.drive || {};
      const falta = (h.falta_foto || []).length > 0;
      const sinCarpeta = ["sin_carpeta", "ambigua", "error"].indexOf(dv.estado) !== -1;
      const pend = falta || sinCarpeta || pendienteSubir(h);
      const nueva = diasDesde(h.creada) <= DIAS_RECIENTE;
      // el primero manda el color
      if (nueva) etq.push("nueva");
      if (pend) etq.push("pendiente");
      if (!nueva && !pend) etq.push(diasDesde(h.actualizada) <= DIAS_RECIENTE ? "subida" : "igual");
      if (falta) etq.push("foto");
      if (sinCarpeta) etq.push("drive");
      const prod = d.fichas.filter(f => !f.tipo);
      if (prod.length && prod.every(f => f.discontinuado)) etq.push("discontinuada");
      const skus = [];
      d.fichas.forEach(f => (f.skus || [f.sku]).forEach(s => { if (s && skus.indexOf(String(s)) === -1) skus.push(String(s)); }));
      return { ag: d.ag, doc: d, h, etq, skus };
    });
    ITEMS.sort((a, b) => a.ag.localeCompare(b.ag, "es"));
  }

  async function cargar() {
    AVISO = "";
    try {
      const r = await fetch(`fichas-historial.json?t=${Date.now()}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      HIST = (await r.json()).fichas || {};
    } catch (e) {
      HIST = {};
      AVISO = "No pude leer el historial de las fichas: no se ven las etiquetas. Las fichas se ven y descargan igual.";
    }
    construir();
  }

  /* ================= ARMADO DE LA PANTALLA ================= */

  function mount() {
    const page = $("#page-fichas");
    if (!page) return;
    montado = true;

    page.innerHTML = `
      <div class="fp-chips" id="fpChips"></div>
      <div class="fp-bar">
        <input id="fpSearch" class="intg-search" type="search" autocomplete="off"
               placeholder="Buscá por nombre de ficha o por SKU…">
        <button id="fpZip" class="btn-desc" title="Genera un ZIP con todas las fichas en PDF">⬇ Todas (ZIP)</button>
        <button id="fpGH" class="btn-desc" hidden title="Vuelve a leer el Hub, regenera las fichas y sus PDF (corre en GitHub)">⟳ Regenerar fichas</button>
        <button id="fpTodo" class="btn-desc" hidden title="Regenera todas las fichas y sus PDF, los sube a Drive (reemplazando los anteriores) y después a la web">⇪ Subir todo a Drive y web</button>
        <button id="fpWeb" class="btn-desc" hidden title="Sube a la web los PDF de fichas que estén en el Hub y reemplaza los viejos (Proceso 7 de n8n)">⇪ Actualizar fichas en la web</button>
        <span class="intg-stat" id="fpMeta"></span>
      </div>
      <div class="fp-gh" id="fpGHEstado" hidden></div>
      <div class="us-msg" id="fpAviso"></div>
      <div class="us-msg" id="fpMsg"></div>
      <div class="fp-split">
        <div class="fp-side" id="fpSide"></div>
        <div class="fp-main">
          <div id="fpHead"></div>
          <div id="fpFotos"></div>
          <div id="ficha-stage" class="fp-visor f-host"></div>
        </div>
      </div>`;

    $("#fpSearch").oninput = ev => {
      BUSCA = ev.target.value;
      if (pintarLista()) pintarDetalle();
    };
    $("#fpZip").onclick = ev => window.FichasDoc.descargarTodas(ev.currentTarget, $("#fpMeta"));
    $("#fpGH").onclick = () => pedirGH("");
    if (puedeGH()) { $("#fpGH").hidden = false; refrescarGH(); }
    $("#fpTodo").onclick = () => pedirSubida("");
    if (puedeGH()) $("#fpTodo").hidden = false;
    $("#fpWeb").onclick = () => pedirWeb();
    if (puedeGH()) $("#fpWeb").hidden = false;
    $("#fpChips").onclick = ev => {
      const c = ev.target.closest("[data-etq]"); if (!c) return;
      FILTRO = (FILTRO === c.dataset.etq) ? "" : c.dataset.etq;
      pintarTodo();
    };
    $("#fpSide").onclick = ev => {
      const it = ev.target.closest("[data-ag]"); if (!it) return;
      sel = it.dataset.ag; pintarLista(); pintarDetalle();
    };
    $("#fpHead").onclick = onClickAcciones;
    $("#fpFotos").onclick = onClickFotos;

    // Al cambiar el ancho de la ventana hay que recalcular el zoom de la hoja.
    let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(escalar, 150); });
    // Escape sale del modo ampliado (si no hay un modal abierto, que tiene lo suyo).
    document.addEventListener("keydown", ev => {
      if (ev.key === "Escape" && AMPLIADO && !$("#fpModal")) ampliar(false);
    });

    construir();                   // primero lo local: la vista ya sirve
    pintarTodo();
    cargar().then(pintarTodo);     // después se le suman las etiquetas
  }

  function pintarTodo() { pintarChips(); pintarLista(); pintarDetalle(); pintarMeta(); }

  function pintarMeta() {
    const m = $("#fpMeta"); if (m) m.textContent = `${ITEMS.length} fichas`;
    const a = $("#fpAviso");
    if (a) { a.className = AVISO ? "us-msg px-err" : "us-msg"; a.textContent = AVISO; }
  }

  function pintarChips() {
    const c = {}; ETIQUETAS.forEach(e => { c[e.k] = 0; });
    ITEMS.forEach(x => x.etq.forEach(k => { c[k]++; }));
    $("#fpChips").innerHTML = ETIQUETAS
      .filter(e => c[e.k] > 0 || !e.chico)
      .map(e => `<button class="fe-chip ${e.cls} ${e.chico ? "fe-chico" : ""} ${FILTRO === e.k ? "on" : ""}" data-etq="${e.k}"
          title="${esc(e.tip || "")}"><b>${c[e.k]}</b> <span>${esc(e.txt)}</span></button>`).join("");
  }

  function visibles() {
    const q = BUSCA.trim().toLowerCase();
    return ITEMS.filter(x => {
      if (FILTRO && x.etq.indexOf(FILTRO) === -1) return false;
      if (!q) return true;
      return (x.doc._s || (x.ag + " " + x.skus.join(" ")).toLowerCase()).indexOf(q) !== -1;
    });
  }

  const claseDe = x => x.etq.length ? ETQ[x.etq[0]].cls : "";

  // Devuelve true si la selección cambió, para que quien llame repinte el detalle.
  function pintarLista() {
    const lista = visibles();
    const antes = sel;
    if (lista.length && !lista.some(x => x.ag === sel)) sel = lista[0].ag;
    if (!lista.length) sel = null;

    $("#fpSide").innerHTML = lista.length
      ? lista.map(x => `<div class="fp-it ${claseDe(x)} ${x.etq[0] !== "pendiente" && x.etq.indexOf("pendiente") !== -1 ? "fp-pend" : ""} ${x.ag === sel ? "on" : ""}" data-ag="${esc(x.ag)}"
            title="${esc(x.etq.map(k => ETQ[k].txt).join(" · "))}">
            <i class="fp-dot"></i><b>${esc(x.ag)}</b><span>${x.skus.length}</span></div>`).join("")
      : `<div class="fp-vacio">Nada coincide con el filtro.</div>`;
    return sel !== antes;
  }

  function pintarDetalle() {
    const head = $("#fpHead"), stage = $("#ficha-stage");
    if (!head || !stage) return;

    const x = sel ? item(sel) : null;
    if (!x) {
      head.innerHTML = "";
      stage.innerHTML = `<div class="fp-vacio">Elegí una ficha de la lista.</div>`;
      pintarFotos();
      return;
    }

    const h = x.h;
    const badges = x.etq.map(k => `<span class="fe-badge ${ETQ[k].cls}">${esc(ETQ[k].uno || ETQ[k].txt)}</span>`).join("");
    const hojas = x.doc.fichas.length > 1 ? `${x.doc.fichas.length} hojas` : "";
    const lineas = [];
    if (h.creada) lineas.push(`Creada el ${esc(fecha(h.creada))}`);
    const dv = h.drive || {};
    if (dv.estado === "subida") lineas.push(`En Drive desde el ${esc(fecha(dv.fecha))}${
      dv.url ? ` · <a href="${esc(dv.url)}" target="_blank" rel="noopener">abrir PDF</a>` : ""}`);
    if (h.actualizada) lineas.push(`Actualizada el ${esc(fecha(h.actualizada))}${
      (h.cambios || []).length ? ` · cambió: ${esc(h.cambios.join(", "))}` : ""}`);

    head.innerHTML = `<div class="fp-head ${claseDe(x)}">
      <div class="fp-title">
        <span class="fp-h1">${esc(x.ag)}</span>${badges}
        <span class="fp-meta">${x.skus.length} SKU</span>
        ${hojas ? `<span class="fp-meta">· ${hojas}</span>` : ""}
      </div>
      ${x.skus.length ? `<div class="fp-skus">${esc(x.skus.join(", "))}</div>` : ""}
      ${(h.falta_foto || []).length ? `<div class="fp-motivo fe-foto">Falta la foto de producto de
        <b>${esc(h.falta_foto.join(", "))}</b>. Subila a la
        <a href="${CARPETA_FOTOS}" target="_blank" rel="noopener">carpeta de fotos de Drive</a>
        (nombrada con el SKU, ej. <i>${esc(h.falta_foto[0])}FotoProducto0.png</i>) y la ficha se completa
        sola en la próxima actualización. Mientras tanto su PDF no se sube a Drive.</div>` : ""}
      ${["sin_carpeta", "ambigua", "error"].indexOf(dv.estado) !== -1 ? `<div class="fp-motivo fe-foto">${
        dv.estado === "error" ? "No se pudo subir el PDF a Drive" : "El PDF no se subió a Drive: el producto no tiene carpeta en la carpeta oficial"}
        (${esc(fecha(dv.fecha))}). ${esc(dv.aviso || dv.error || "")}
        ${dv.estado === "error" ? "Se vuelve a intentar en la próxima actualización." :
          "Creá la carpeta del producto (con sus fotos, nombradas con el SKU) y la ficha se sube sola en la próxima actualización."}</div>` : ""}
      ${lineas.length ? `<div class="fp-fecha">${lineas.join(" · ")}</div>` : ""}
      ${puedeGH() && pendienteSubir(h) ? `<div class="fp-motivo fe-pendiente">Esta ficha cambió y todavía no está
        actualizada en Drive ni en la web. Con <b>⇪ Actualizar en Drive y web</b> se sube ahora.</div>` : ""}
      <div class="fp-acc">
        <button class="btn-ghost" data-pdf="1">⬇ Descargar PDF</button>
        ${puedeGH() ? `<button class="btn-ghost" data-gh="1"
               title="Vuelve a generar esta ficha desde el Hub y su PDF, aunque no haya cambiado">⟳ Reimprimir</button>` : ""}
        ${puedeGH() ? `<button class="${pendienteSubir(h) ? "btn-primary" : "btn-ghost"}" data-subir="1"
               title="Genera el PDF de esta ficha, lo sube a su carpeta de Drive (el anterior va a Reemplazados) y después a la web">⇪ Actualizar en Drive y web</button>` : ""}
        <button class="btn-ghost" data-ampliar="1">${AMPLIADO ? "⤡ Volver a la lista" : "⤢ Ampliar"}</button>
      </div>
    </div>`;

    const fs = fichasConCambios(x);
    const htmls = fs.map(f => window._fichaHTML ? window._fichaHTML(f) : window.FichasDoc.html({ fichas: [f] }));
    stage.innerHTML = htmls.join("");
    if (puedeGH()) editorFotos(x, fs, htmls);
    pintarFotos();
    escalar();
    window.FichasDoc.autofit(stage);
    setTimeout(escalar, 500);      // el autofit puede cambiar el alto de la hoja
  }

  // La hoja mide 210mm de ancho fijo. Se la achica para que entre en el panel,
  // y se compensa el hueco que deja el scale (que no afecta al layout).
  //   · normal:   entra a lo ancho, nunca más del 100%
  //   · ampliado: usa todo el ancho que dejó la lista al esconderse, y SÍ puede
  //               pasar del 100% — ese es el punto: leer la letra chica.
  function escalar() {
    const stage = $("#ficha-stage"); if (!stage) return;
    const porAncho = (stage.clientWidth - 36) / ANCHO_A4;
    const z = Math.min(AMPLIADO ? 2 : 1, porAncho);
    stage.querySelectorAll(".f-page").forEach(p => {
      const alto = p.offsetHeight || 1123;                 // 297mm a 96dpi
      p.style.transform = `scale(${z})`;
      p.style.marginBottom = Math.round(14 - (1 - z) * alto) + "px";
    });
  }


  /* ================= EDITOR DE FOTOS =================
     Lo mismo que el generador: en cada hoja de producto se puede cambiar la foto por otra de
     Drive, agrandarla o achicarla (+ −), moverla arrastrando, espejarla (⇋) o volver al
     encuadre original (↺). Los cambios se ven al instante; con "Guardar" se manda una corrida
     de GitHub que los anota en fotos_elegidas.json, regenera la ficha y (si se pide) la sube
     a Drive y la web. Miniaturas: assets/ficha/fotos/cand/<id>.webp (las arma ficha_fotos.py). */

  const MINI = id => `assets/ficha/fotos/cand/${encodeURIComponent(id)}.webp`;

  async function cargarFotos() {
    if (CAND) return;
    CAND = {};
    try { const r = await fetch(`assets/ficha/fotos/candidatas.json?t=${Date.now()}`); if (r.ok) CAND = await r.json(); } catch (e) {}
    try { const r = await fetch(`plataforma/pipeline/fotos_elegidas.json?t=${Date.now()}`); if (r.ok) ELEG = await r.json(); } catch (e) {}
  }

  const hojaSku = f => (!f.tipo && f.sku) ? String(f.sku) : "";

  function candidatasDe(f) {
    const skus = [String(f.sku)].concat((f.colores || []).map(c => c.sku).filter(Boolean).map(String));
    const vistos = {}, out = [];
    skus.forEach(s => (CAND && CAND[s] || []).forEach(c => {
      if (vistos[c.id]) return; vistos[c.id] = 1;
      out.push({ id: c.id, nombre: c.nombre, origen: c.origen, actual: !!c.actual && s === String(f.sku) });
    }));
    return out;
  }

  // Las hojas del documento con los cambios sin guardar aplicados (para la vista previa).
  function fichasConCambios(x) {
    const cm = CAMB[x.ag] || {};
    return x.doc.fichas.map(f => {
      const c = cm[hojaSku(f)];
      if (!c) return f;
      const g = Object.assign({}, f);
      if (c.id) { g.foto_url = MINI(c.id); g.foto_zoom = undefined; }
      g.foto_ajuste = { zoom: c.zoom, x: c.x, y: c.y, espejo: !!c.espejo };
      return g;
    });
  }

  function editorFotos(x, fs, htmls) {
    const stage = $("#ficha-stage");
    const pags = [].slice.call(stage.querySelectorAll(".f-page"));
    let i = 0;
    x.doc.fichas.forEach((f, k) => {
      const pg = pags[i]; i += Math.max(1, (htmls[k].match(/class="f-page[ "]/g) || []).length);
      const sku = hojaSku(f);
      if (!pg || !sku) return;
      let ph = pg.querySelector(".f-photo");
      const img = ph && ph.querySelector("img");
      if (!ph) {   // hoja sin foto: no lleva recuadro, pero acá queda el botón "Elegir foto"
        ph = document.createElement("div"); ph.className = "fp-sinfoto";
        pg.querySelector(".f-hr").after(ph);
      }
      ph.classList.add("fp-elegible");
      const aj = fs[k].foto_ajuste || {};
      const st = { zoom: Number(aj.zoom || f.foto_zoom || 1), x: Number(aj.x || 0), y: Number(aj.y || 0), espejo: !!aj.espejo };
      const aplicar = () => { if (img) img.style.transform = `translate(${st.x}%,${st.y}%) scale(${st.zoom})${st.espejo ? " scaleX(-1)" : ""}`; };
      const anotar = () => {
        const cm = CAMB[x.ag] = CAMB[x.ag] || {};
        cm[sku] = Object.assign({}, cm[sku] || {}, { zoom: st.zoom, x: st.x, y: st.y, espejo: st.espejo });
        pintarFotos();
      };
      const bar = document.createElement("div");
      bar.className = "fp-ajuste";
      bar.innerHTML = (img ? `<button data-a="menos" title="Achicar">−</button><button data-a="mas" title="Agrandar">+</button>
        <button data-a="espejo" title="Espejar la foto">⇋</button><button data-a="reset" title="Volver al encuadre original">↺</button>` : "")
        + `<button data-a="cambiar" title="Elegir otra foto de Drive">${img ? "Cambiar foto" : "Elegir foto"}</button>`;
      ph.appendChild(bar);
      bar.onpointerdown = e => e.stopPropagation();
      bar.onclick = e => {
        const b = e.target.closest("button"); if (!b) return;
        const a = b.dataset.a;
        if (a === "cambiar") {
          VER_FOTOS = VER_FOTOS === sku ? null : sku;
          cargarFotos().then(() => { pintarFotos(); const el = $("#fpFotos"); if (el && VER_FOTOS) el.scrollIntoView({ behavior: "smooth", block: "start" }); });
          return;
        }
        if (a === "mas") st.zoom = Math.min(4, +(st.zoom + 0.1).toFixed(2));
        if (a === "menos") st.zoom = Math.max(0.4, +(st.zoom - 0.1).toFixed(2));
        if (a === "espejo") st.espejo = !st.espejo;
        if (a === "reset") { st.zoom = 1; st.x = 0; st.y = 0; st.espejo = false; }
        aplicar(); anotar();
      };
      if (!img) return;
      // arrastrar para mover: el corrimiento se guarda en % del tamaño de la foto
      let drag = null;
      const escala = () => { const m = /scale\(([\d.]+)\)/.exec(pg.style.transform || ""); return m ? parseFloat(m[1]) : 1; };
      ph.onpointerdown = e => {
        drag = { x0: e.clientX, y0: e.clientY, x: st.x, y: st.y, w: img.offsetWidth || 1, h: img.offsetHeight || 1, z: escala() };
        ph.setPointerCapture(e.pointerId); e.preventDefault();
      };
      ph.onpointermove = e => {
        if (!drag) return;
        st.x = +(drag.x + (e.clientX - drag.x0) / drag.z / drag.w * 100).toFixed(1);
        st.y = +(drag.y + (e.clientY - drag.y0) / drag.z / drag.h * 100).toFixed(1);
        aplicar();
      };
      ph.onpointerup = () => { if (!drag) return; const movio = st.x !== drag.x || st.y !== drag.y; drag = null; if (movio) anotar(); };
    });
  }

  // Barra de "cambios sin guardar" + grilla de fotos de la hoja elegida.
  function pintarFotos() {
    const box = $("#fpFotos"); if (!box) return;
    const x = sel ? item(sel) : null;
    if (!x || !puedeGH()) { box.innerHTML = ""; return; }
    const cm = CAMB[x.ag] || {};
    const n = Object.keys(cm).length;
    const otras = Object.keys(CAMB).filter(ag => ag !== x.ag && Object.keys(CAMB[ag]).length);
    let html = "";
    if (n) html += `<div class="fp-guardar">
        <span>Cambiaste la foto de ${n} hoja${n > 1 ? "s" : ""}. Así se ve; todavía no está guardado.</span>
        <button class="btn-ghost" data-f="descartar">Descartar</button>
        <button class="btn-ghost" data-f="guardar" title="Guarda la foto, regenera la ficha y la publica en la plataforma (no toca Drive ni la web)">Guardar</button>
        <button class="btn-primary" data-f="subir" title="Guarda, regenera la ficha y la sube a Drive y la web">Guardar y subir a Drive y web</button>
      </div>`;
    if (otras.length) html += `<div class="fp-motivo fe-pendiente">También hay fotos sin guardar en: ${otras.map(ag =>
      `<a href="#" data-ir="${esc(ag)}">${esc(ag)}</a>`).join(", ")}.</div>`;
    const f = VER_FOTOS && x.doc.fichas.filter(y => hojaSku(y) === VER_FOTOS)[0];
    if (f) {
      if (!CAND) { html += `<div class="fp-cands-box">Cargando las fotos de Drive…</div>`; cargarFotos().then(pintarFotos); }
      else {
        const cs = candidatasDe(f);
        const camb = cm[VER_FOTOS] || {}, eleg = ELEG[VER_FOTOS] || {};
        const enUso = "id" in camb ? camb.id : eleg.id;
        html += `<div class="fp-cands-box"><div class="fp-cands-tit">
            <b>Fotos de ${esc(f.titulo || VER_FOTOS)}</b> <span>SKU ${esc(VER_FOTOS)} · ${cs.length} en Drive</span>
            ${enUso ? `<button class="btn-ghost" data-f="auto">Volver a la automática</button>` : ""}
            <button class="btn-ghost" data-f="cerrar">Cerrar</button></div>
          ${cs.length ? `<div class="fp-cands">${cs.map(c => {
            const es = enUso ? enUso === c.id : c.actual;
            return `<button class="fp-cand ${es ? "on" : ""}" data-id="${esc(c.id)}" title="${esc(c.nombre)}">
              <img src="${MINI(c.id)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'fp-cand-ph',textContent:'Sin miniatura todavía'}))">
              <span class="fp-cand-tag">${es ? "En uso" : ""}</span><span class="fp-cand-n">${esc(c.nombre)}</span></button>`;
          }).join("")}</div>` : `<div class="fp-vacio">No hay fotos de esta hoja en Drive. Subilas a la carpeta del producto y aparecen en la próxima actualización.</div>`}
        </div>`;
      }
    }
    box.innerHTML = html;
  }

  async function onClickFotos(ev) {
    const x = sel ? item(sel) : null; if (!x) return;
    const ir = ev.target.closest("[data-ir]");
    if (ir) { ev.preventDefault(); sel = ir.dataset.ir; FILTRO = ""; BUSCA = ""; const q = $("#fpSearch"); if (q) q.value = ""; pintarTodo(); return; }
    const c = ev.target.closest(".fp-cand");
    if (c && VER_FOTOS) {
      const cm = CAMB[x.ag] = CAMB[x.ag] || {};
      cm[VER_FOTOS] = Object.assign({ zoom: 1, x: 0, y: 0, espejo: false }, cm[VER_FOTOS] || {}, { id: c.dataset.id });
      pintarDetalle(); return;
    }
    const b = ev.target.closest("[data-f]"); if (!b) return;
    const a = b.dataset.f;
    if (a === "cerrar") { VER_FOTOS = null; pintarFotos(); return; }
    if (a === "auto") {
      const cm = CAMB[x.ag] = CAMB[x.ag] || {};
      cm[VER_FOTOS] = Object.assign({ zoom: 1, x: 0, y: 0, espejo: false }, cm[VER_FOTOS] || {}, { id: null });
      pintarDetalle(); return;
    }
    if (a === "descartar") { delete CAMB[x.ag]; VER_FOTOS = null; pintarDetalle(); return; }
    if (a === "guardar" || a === "subir") guardarFotos(x.ag, a === "subir", b);
  }

  async function guardarFotos(ag, subir, btn) {
    const cm = CAMB[ag]; if (!cm || !Object.keys(cm).length) return;
    const box = $("#fpFotos");
    box.querySelectorAll("button").forEach(b => b.disabled = true);
    if (FN_VERSION < 2) { const e = await fnGH({ accion: "estado" }); FN_VERSION = e.version || 0; }
    if (FN_VERSION < 2) {
      box.querySelectorAll("button").forEach(b => b.disabled = false);
      avisar("Para guardar fotos hay que actualizar la función fichas-github en Supabase (pegar el index.ts nuevo). Los cambios siguen acá, sin guardar.", false);
      return;
    }
    const d = await fnGH({ accion: "correr", modo: "real", solo: ag, fotos: cm, subir_drive: subir, subir_web: subir });
    if (d.error) {
      box.querySelectorAll("button").forEach(b => b.disabled = false);
      avisar(d.error + (d.url ? " (hay una corrida en curso)" : ""), false);
      return;
    }
    delete CAMB[ag]; VER_FOTOS = null;
    GH_PEDIDO = Date.now();
    ["#fpGH", "#fpTodo"].forEach(id => { const b = $(id); if (b) b.disabled = true; });
    pintarGH(`📷 Guardando la foto de ${esc(ag)}${subir ? " y subiéndola a Drive y web" : ""}… arrancando (unos 5 a 10 minutos). Cuando termine, recargá la página.`, "px-run");
    GH_TIMER = setTimeout(refrescarGH, 8000);
    pintarDetalle();
  }

  /* ================= ACCIONES ================= */

  function onClickAcciones(ev) {
    const x = sel ? item(sel) : null; if (!x) return;
    if (ev.target.closest("[data-pdf]")) { window.FichasDoc.imprimir(x.ag); return; }
    if (ev.target.closest("[data-ampliar]")) { ampliar(!AMPLIADO); return; }
    if (ev.target.closest("[data-gh]")) { pedirGH(x.ag); return; }
    if (ev.target.closest("[data-subir]")) { pedirSubida(x.ag); return; }
  }

  function ampliar(si) {
    AMPLIADO = si;
    const page = $("#page-fichas"); if (!page) return;
    page.classList.toggle("fp-ancho", AMPLIADO);
    const b = page.querySelector("[data-ampliar]");
    if (b) b.textContent = AMPLIADO ? "⤡ Volver a la lista" : "⤢ Ampliar";
    escalar();
    if (AMPLIADO) window.scrollTo({ top: 0 });
  }

  function avisar(texto, ok) {
    const m = $("#fpMsg"); if (!m) return;
    m.className = "us-msg " + (ok ? "px-ok" : "px-err");
    m.textContent = texto;
    setTimeout(() => { if (m.textContent === texto) { m.textContent = ""; m.className = "us-msg"; } }, 6000);
  }

  /* ================= REGENERAR EN GITHUB =================
     El botón dispara el workflow "Fichas técnicas · actualización diaria" (el mismo de
     las 7:12) a través de la Edge Function `fichas-github`, que guarda el token de
     GitHub y valida el rol. Ver supabase/functions/fichas-github y automatizacion/ci.
     Sólo admin, líder y coordinación (Martina, 02/11/2026). */

  const ROLES_GH = ["admin", "lider", "coordinacion"];
  const puedeGH = () => ROLES_GH.includes(ses().rol ? ses().rol() : "");
  let GH_TIMER = null, GH_PEDIDO = 0;

  async function fnGH(body) {
    try {
      const r = await fetch(`${ses().sbUrl}/functions/v1/fichas-github`, {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, ses().head ? ses().head() : {}),
        body: JSON.stringify(body)
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 404) return { error: "Falta desplegar la función fichas-github en Supabase." };
      if (!r.ok) return Object.assign({ error: `Error ${r.status}` }, d);
      return d;
    } catch (e) { return { error: "No se pudo contactar al servidor." }; }
  }

  const hora = iso => iso ? new Date(iso).toLocaleString("es-AR",
    { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

  function pintarGH(html, cls) {
    const box = $("#fpGHEstado"); if (!box) return;
    box.hidden = !html; box.className = "fp-gh " + (cls || ""); box.innerHTML = html || "";
  }

  async function refrescarGH() {
    clearTimeout(GH_TIMER);
    const d = await fnGH({ accion: "estado" });
    if (d.version) FN_VERSION = d.version;
    // Sin función o sin token todavía: no ensuciar la pantalla; el aviso sale al tocar el botón
    if (d.error) { pintarGH(/Falta/.test(d.error) || d.sin_token ? "" : esc(d.error), "px-err"); return; }
    const c = d.corrida;
    if (!c) { pintarGH(""); return; }
    const link = c.url ? ` · <a href="${esc(c.url)}" target="_blank" rel="noopener">ver en GitHub</a>` : "";
    const enCurso = c.estado === "queued" || c.estado === "in_progress";
    // Recién pedida y GitHub todavía no la muestra: seguir esperando
    const vieja = GH_PEDIDO && new Date(c.inicio).getTime() < GH_PEDIDO - 15000;
    if (enCurso || vieja) {
      pintarGH(`⟳ Regenerando fichas… ${enCurso ? `desde las ${esc(hora(c.inicio))}` : "arrancando"} (unos 5 minutos; si es «Subir todo», entre 1 y 2 horas)${enCurso ? link : ""}`, "px-run");
      GH_TIMER = setTimeout(refrescarGH, 15000);
      return;
    }
    const recien = !!GH_PEDIDO; GH_PEDIDO = 0;
    ["#fpGH", "#fpTodo"].forEach(id => { const b = $(id); if (b) b.disabled = false; });
    if (c.resultado === "success") {
      const publicada = /plataforma: publicada/.test(c.resumen || "");
      pintarGH(`✓ Última corrida (${esc(c.origen)}, ${esc(hora(c.fin || c.inicio))}): ${esc(c.resumen || "terminó bien")}${link}${
        recien && publicada ? "<br><b>Recargá la página en 1–2 minutos para ver las fichas nuevas.</b>" : ""}`, "px-ok");
    } else {
      pintarGH(`⛔ La última corrida (${esc(c.origen)}, ${esc(hora(c.fin || c.inicio))}) no terminó bien${
        c.resumen ? `: ${esc(c.resumen)}` : ""}${link}`, "px-err");
    }
  }

  function pedirGH(ag) {
    if (!puedeGH()) return;
    const ov = document.createElement("div");
    ov.className = "detail"; ov.id = "fpModal";
    ov.innerHTML = `<div class="detail-inner fp-modal fp-modal-lote">
      <button class="detail-close" id="fpClose">✕</button>
      <h2>${ag ? `Reimprimir ${esc(ag)}` : "Regenerar fichas"}</h2>
      <div class="fp-conflicto"><div>${ag
        ? `Vuelve a leer el Hub y genera de nuevo esta ficha y su PDF, aunque no haya cambiado.
           También se actualizan las demás fichas que hayan cambiado.`
        : `Vuelve a leer el Hub, actualiza las fichas que cambiaron y genera sus PDF.
           Es lo mismo que corre solo de lunes a viernes a las 7:12.`}
        Tarda unos 5 minutos.</div></div>
      <div class="fp-modal-caja"><span>Solo probar</span><div>Muestra qué cambiaría y genera los PDF, sin publicar nada.</div></div>
      <div class="fp-modal-caja"><span>Publicar</span><div>Actualiza las fichas en la plataforma para todo el equipo. No toca Drive.</div></div>
      ${ag ? `<div class="fp-modal-caja"><span>Publicar y subir a Drive</span><div>Además sube el PDF a la carpeta "Ficha Técnica" del producto en Drive. Usalo cuando la ficha ya esté lista.</div></div>` : ""}
      <div class="us-msg" id="fpModalMsg"></div>
      <div class="desc-actions">
        <button class="btn-ghost" id="fpCancel">Cancelar</button>
        <button class="btn-ghost" id="fpProbar">Solo probar</button>
        <button class="btn-primary" id="fpPublicar">Publicar</button>
        ${ag ? `<button class="btn-primary" id="fpDrive">Publicar y subir a Drive</button>` : ""}
      </div>
    </div>`;
    document.body.appendChild(ov);
    const cerrar = () => ov.remove();
    ov.querySelector("#fpClose").onclick = cerrar;
    ov.querySelector("#fpCancel").onclick = cerrar;
    ov.addEventListener("click", e => { if (e.target === ov) cerrar(); });

    const correr = async (modo, subirDrive) => {
      const msg = ov.querySelector("#fpModalMsg");
      ov.querySelectorAll("button").forEach(b => b.disabled = true);
      msg.className = "us-msg"; msg.textContent = "Pidiéndoselo a GitHub…";
      const d = await fnGH({ accion: "correr", modo, solo: ag || "", subir_drive: !!subirDrive });
      if (d.error) {
        ov.querySelectorAll("button").forEach(b => b.disabled = false);
        msg.className = "us-msg px-err";
        msg.innerHTML = esc(d.error) + (d.url ? ` · <a href="${esc(d.url)}" target="_blank" rel="noopener">ver la que está corriendo</a>` : "");
        return;
      }
      cerrar();
      GH_PEDIDO = Date.now();
      const btn = $("#fpGH"); if (btn) btn.disabled = true;
      pintarGH("⟳ Regenerando fichas… arrancando (tarda unos 5 minutos)", "px-run");
      GH_TIMER = setTimeout(refrescarGH, 8000);
    };
    ov.querySelector("#fpProbar").onclick = () => correr("prueba");
    ov.querySelector("#fpPublicar").onclick = () => correr("real");
    const bd = ov.querySelector("#fpDrive"); if (bd) bd.onclick = () => correr("real", true);
  }

  /* ================= SUBIR A DRIVE Y WEB (Dai, 10/12/2026) =================
     Por ficha: genera su PDF, lo sube a la carpeta "Ficha Técnica" del producto en Drive
     (el anterior pasa a Reemplazados), el Proceso 2 pone el chip en el Hub y el Proceso 7
     lo sube a la web. General ("Subir todo"): lo mismo con todas las fichas, como reemplazo
     completo. Todo en una corrida de GitHub (inputs subir_drive, subir_web y todas). */

  // La ficha cambió (o es nueva) después de la última vez que se subió a Drive.
  function pendienteSubir(h) {
    const ultimo = [h.creada || "", h.actualizada || ""].sort().pop();
    if (!ultimo || (h.falta_foto || []).length) return false;
    const dv = h.drive || {};
    return dv.estado !== "subida" || (dv.fecha || "") < ultimo;
  }

  function pedirSubida(ag) {
    if (!puedeGH()) return;
    const ov = document.createElement("div");
    ov.className = "detail"; ov.id = "fpModal";
    ov.innerHTML = `<div class="detail-inner fp-modal fp-modal-lote">
      <button class="detail-close" id="fpClose">✕</button>
      <h2>${ag ? `Actualizar ${esc(ag)} en Drive y web` : "Subir todas las fichas a Drive y web"}</h2>
      <div class="fp-conflicto"><div>${ag
        ? `Vuelve a leer el Hub, genera el PDF de esta ficha y lo sube a la carpeta "Ficha Técnica"
           del producto en Drive (el anterior pasa a Reemplazados). Después se pone el chip en el Hub
           y se sube a la web. Tarda unos 10 minutos.`
        : `<b>Reemplazo general.</b> Vuelve a leer el Hub, genera el PDF de <b>todas</b> las fichas y
           los sube a Drive reemplazando los anteriores. Después se ponen los chips en el Hub y se
           suben a la web. Tarda entre 1 y 2 horas; mientras corre no se puede pedir otra.`}
        Las fichas a las que les falta la foto de producto no se suben.</div></div>
      <div class="us-msg" id="fpModalMsg"></div>
      <div class="desc-actions">
        <button class="btn-ghost" id="fpCancel">Cancelar</button>
        <button class="btn-primary" id="fpSubir">${ag ? "Actualizar en Drive y web" : "Subir todo"}</button>
      </div>
    </div>`;
    document.body.appendChild(ov);
    const cerrar = () => ov.remove();
    ov.querySelector("#fpClose").onclick = cerrar;
    ov.querySelector("#fpCancel").onclick = cerrar;
    ov.addEventListener("click", e => { if (e.target === ov) cerrar(); });
    ov.querySelector("#fpSubir").onclick = async () => {
      const msg = ov.querySelector("#fpModalMsg");
      ov.querySelectorAll("button").forEach(b => b.disabled = true);
      msg.className = "us-msg"; msg.textContent = "Pidiéndoselo a GitHub…";
      const d = await fnGH({ accion: "correr", modo: "real", solo: ag || "", subir_drive: true, subir_web: true, todas: !ag });
      if (d.error) {
        ov.querySelectorAll("button").forEach(b => b.disabled = false);
        msg.className = "us-msg px-err";
        msg.innerHTML = esc(d.error) + (d.url ? ` · <a href="${esc(d.url)}" target="_blank" rel="noopener">ver la que está corriendo</a>` : "");
        return;
      }
      cerrar();
      GH_PEDIDO = Date.now();
      ["#fpGH", "#fpTodo"].forEach(id => { const b = $(id); if (b) b.disabled = true; });
      pintarGH(`⇪ Subiendo ${ag ? esc(ag) : "todas las fichas"} a Drive y web… arrancando`, "px-run");
      GH_TIMER = setTimeout(refrescarGH, 8000);
    };
  }

  /* ================= FICHAS → WEB (n8n, Proceso 7) =================
     Sube a WordPress los PDF de "Fichas técnicas" del Hub que cambiaron, los asigna a
     productos y variantes y borra los PDF viejos. Corre solo de lunes a viernes a las 9:00;
     este botón lo adelanta. Pasa por la Edge Function `fichas-github` (accion "web"), que
     guarda la clave de n8n. Tope: 40 PDF por corrida. Resultado en la hoja "Log Fichas Web". */

  function pedirWeb() {
    if (!puedeGH()) return;
    const ov = document.createElement("div");
    ov.className = "detail"; ov.id = "fpModal";
    ov.innerHTML = `<div class="detail-inner fp-modal fp-modal-lote">
      <button class="detail-close" id="fpClose">✕</button>
      <h2>Actualizar fichas en la web</h2>
      <div class="fp-conflicto"><div>Compara la ficha de cada producto de la web con el PDF de
        la columna "Fichas técnicas" del Hub. Si cambió, sube el PDF nuevo, lo pone en el producto
        y sus variantes y borra el viejo. Es lo mismo que corre solo de lunes a viernes a las 9:00.
        Tarda unos 3 minutos; sube hasta 40 PDF por vez (si hay más, volvé a tocarlo).</div></div>
      <label class="fp-modal-caja"><span>Solo estos SKU</span>
        <div><input id="fpWebSkus" class="intg-search" placeholder="Opcional, ej.: 4169, 4177 (vacío = todas)"></div></label>
      <div class="fp-modal-caja"><span>Solo probar</span><div>No toca la web: deja en el log qué cambiaría.</div></div>
      <div class="fp-modal-caja"><span>Actualizar la web</span><div>Sube los PDF y los cambia en la web.</div></div>
      <div class="us-msg" id="fpModalMsg"></div>
      <div class="desc-actions">
        <button class="btn-ghost" id="fpCancel">Cancelar</button>
        <button class="btn-ghost" id="fpProbar">Solo probar</button>
        <button class="btn-primary" id="fpPublicar">Actualizar la web</button>
      </div>
    </div>`;
    document.body.appendChild(ov);
    const cerrar = () => ov.remove();
    ov.querySelector("#fpClose").onclick = cerrar;
    ov.querySelector("#fpCancel").onclick = cerrar;
    ov.addEventListener("click", e => { if (e.target === ov) cerrar(); });
    const correr = async modo => {
      const msg = ov.querySelector("#fpModalMsg");
      ov.querySelectorAll("button").forEach(b => b.disabled = true);
      msg.className = "us-msg"; msg.textContent = "Pidiéndoselo a n8n…";
      const skus = ov.querySelector("#fpWebSkus").value.trim();
      const d = await fnGH({ accion: "web", modo, skus });
      if (d.error) {
        ov.querySelectorAll("button").forEach(b => b.disabled = false);
        msg.className = "us-msg px-err"; msg.textContent = d.error;
        return;
      }
      cerrar();
      const btn = $("#fpWeb"); if (btn) { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 180000); }
      pintarGH(`⇪ ${modo === "real" ? "Actualizando las fichas de la web" : "Probando la actualización de la web"}${
        skus ? ` (SKU ${esc(skus)})` : ""}… tarda unos 3 minutos. El resultado queda en la hoja <b>Log Fichas Web</b> del Hub de marketing.`, "px-run");
    };
    ov.querySelector("#fpProbar").onclick = () => correr("prueba");
    ov.querySelector("#fpPublicar").onclick = () => correr("real");
  }

  // app.js la llama al entrar a la página (goToPage 'fichas').
  window.renderFichas = function () { if (!montado) mount(); };
})();
