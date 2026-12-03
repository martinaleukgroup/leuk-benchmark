/* ============================================================================
   STOCK DE MATERIALES — página "materiales" (grupo Planificación)
   ----------------------------------------------------------------------------
   Pedido 2026-12-03: registrar el stock de linternas, valijas, exhibidores y merch.
   Ella no tenía los números, así que se eligió ENTRADAS Y SALIDAS + CONTEO:
     · ingreso  → suma (compra, devolución…)
     · salida   → resta (evento, distribuidor, cliente… y a quién)
     · conteo   → "conté N": fija el stock en N y deja a la vista la diferencia
   El stock no se guarda: se recalcula con los movimientos en orden (fecha, creado).
   Por ítem: categoría, marca (Leuk / Laftdren / Ambas), ubicación y stock mínimo
   (alerta "Reponer").
   Permiso: equipo de marketing (= Tareas). SQL: supabase/sql/2026-12-03-stock-materiales.sql
   ========================================================================== */
(function () {
  "use strict";

  const $ = s => document.querySelector(s);
  const SES = () => window.LEUK_SESION || {};
  const url = p => `${SES().sbUrl}/rest/v1/${p}`;
  const head = extra => Object.assign({ "Content-Type": "application/json" }, SES().head ? SES().head() : {}, extra || {});
  const caja = () => $("#materiales");
  const enc = encodeURIComponent;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const low = s => String(s || "").toLowerCase();
  const sinTildes = s => low(s).normalize("NFD").replace(/[̀-ͯ]/g, "");
  const pad = n => String(n).padStart(2, "0");
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const fecha = s => { if (!s) return "—"; const p = s.split("-"); return `${+p[2]} ${MES[+p[1] - 1]} ${p[0].slice(2)}`; };
  const n = v => Number(v || 0).toLocaleString("es-AR");
  const yo = () => low(SES().email ? SES().email() : "");

  /* ---- Vocabulario ---- */
  const CATS = [
    { k: "linternas", t: "Linternas", ic: "flashlight_on" },
    { k: "valijas", t: "Valijas", ic: "luggage" },
    { k: "exhibidores", t: "Exhibidores", ic: "storefront" },
    { k: "merch", t: "Merch", ic: "redeem" },
  ];
  const CAT = Object.fromEntries(CATS.map(c => [c.k, c]));
  const MARCAS = { leuk: "Leuk", laftdren: "Laftdren", ambas: "Leuk y Laftdren" };
  const TIPOS = {
    ingreso: { t: "Ingreso", verbo: "Ingresaron", signo: "+", motivos: ["Compra / producción", "Devolución", "Otro"] },
    salida: { t: "Salida", verbo: "Salieron", signo: "−", motivos: ["Evento", "Distribuidor", "Cliente / profesional", "Showroom", "Uso interno", "Otro"] },
    conteo: { t: "Conteo", verbo: "Se contaron", signo: "=", motivos: [] },
  };

  /* ---- Estado ---- */
  let ITEMS = [], MOVS = {};
  let CARGADO = false, ERROR = "";
  let CAT_F = "", MARCA_F = "", BUSCA = "", FILTRO = "", VER_ARCH = false;
  let ABIERTO = null;

  /* ---- Datos ---- */
  async function traer() {
    try {
      const [rI, rM] = await Promise.all([
        fetch(url("materiales?select=*&order=nombre.asc"), { headers: head() }),
        fetch(url("materiales_movimientos?select=*&order=fecha.asc,creado.asc"), { headers: head() }),
      ]);
      if (!rI.ok || !rM.ok) { ERROR = (rI.status === 404 || rM.status === 404) ? "sql" : "red"; return; }
      ITEMS = await rI.json();
      const movs = {};
      (await rM.json()).forEach(m => { (movs[m.material_id] = movs[m.material_id] || []).push(m); });
      MOVS = movs; ERROR = ""; CARGADO = true;
    } catch (e) { ERROR = "red"; }
  }
  async function pedir(ruta, metodo, cuerpo) {
    try {
      const r = await fetch(url(ruta), { method: metodo, headers: head({ Prefer: "return=representation" }), body: cuerpo ? JSON.stringify(cuerpo) : undefined });
      if (!r.ok) return null;
      const j = await r.json();
      return Array.isArray(j) ? j : [j];
    } catch (e) { return null; }
  }

  // Recorre los movimientos en orden y devuelve el stock y el historial con el saldo de cada paso.
  function calcular(id) {
    const movs = (MOVS[id] || []).slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (a.creado < b.creado ? -1 : 1)));
    let s = 0, contado = false, ultConteo = null;
    const hist = movs.map(m => {
      const antes = s; let dif = null;
      if (m.tipo === "ingreso") s += m.cantidad;
      else if (m.tipo === "salida") s -= m.cantidad;
      else { dif = contado || antes ? m.cantidad - antes : null; s = m.cantidad; contado = true; ultConteo = m.fecha; }
      return Object.assign({}, m, { saldo: s, dif });
    });
    return { stock: s, contado, ultConteo, hist, nuevo: !movs.length };
  }
  const reponer = (it, c) => it.minimo != null && c.contado && c.stock <= it.minimo;

  /* ---- Filtros ---- */
  function visibles() {
    const q = sinTildes(BUSCA);
    return ITEMS.filter(it => (VER_ARCH ? !it.activo : it.activo))
      .filter(it => !MARCA_F || it.marca === MARCA_F || it.marca === "ambas")
      .filter(it => !q || sinTildes(`${it.nombre} ${it.ubicacion} ${it.notas}`).includes(q));
  }
  function filtrados() {
    return visibles().filter(it => !CAT_F || it.categoria === CAT_F).filter(it => {
      if (!FILTRO) return true;
      const c = calcular(it.id);
      return FILTRO === "reponer" ? reponer(it, c) : FILTRO === "sincontar" ? !c.contado : true;
    });
  }

  /* ---- Pintar ---- */
  function esqueleto() {
    caja().innerHTML = `
      <header class="mh">
        <div class="mh-top">
          <div class="mh-tit"><h1>Stock de materiales</h1><p class="mh-sub">Linternas, valijas, exhibidores y merch</p></div>
          <div class="mh-acc">
            <details class="mh-mas"><summary class="mt-btn">⋯ Más</summary>
              <div class="mh-mas-menu">
                <button data-a="excel">Descargar Excel</button>
                <button data-a="archivados"></button>
              </div></details>
            <button class="btn-primary" data-a="nuevo">＋ Nuevo ítem</button>
          </div>
        </div>
        <div class="mh-kpis mt-kpis"></div>
      </header>
      <div class="mt-bar">
        <div class="mh-bar">
          <input class="mt-busca" type="search" placeholder="Buscar ítem o ubicación…" autocomplete="off" aria-label="Buscar">
          <select class="mt-sel" data-f="marca" aria-label="Marca">
            <option value="">Todas las marcas</option><option value="leuk">Leuk</option><option value="laftdren">Laftdren</option>
          </select>
        </div>
        <div class="mh-chips mt-chips"></div>
      </div>
      <div class="mt-cuerpo"></div>
      <div class="mt-panel-wrap"></div>`;
  }

  function pintar() { pintarBarra(); pintarCuerpo(); pintarPanel(); }

  function pintarBarra() {
    const c = caja(); if (!c || !c.querySelector(".mt-bar")) return;
    const vis = visibles();
    const calcs = vis.map(it => [it, calcular(it.id)]);
    const unidades = calcs.reduce((s, [, x]) => s + Math.max(0, x.stock), 0);
    const nRep = calcs.filter(([it, x]) => reponer(it, x)).length;
    const nSin = calcs.filter(([, x]) => !x.contado).length;
    const kpi = (k, v, t, cls) => `<button class="mh-kpi${FILTRO === k ? " on" : ""}" data-a="kpi" data-k="${k}">
      <b class="${v ? cls || "" : "cero"}">${n(v)}</b><span>${t}</span></button>`;
    c.querySelector(".mt-kpis").innerHTML = VER_ARCH ? "" :
      kpi("", vis.length, vis.length === 1 ? "ítem" : "ítems") +
      `<div class="mh-kpi"><b class="${unidades ? "" : "cero"}">${n(unidades)}</b><span>unidades en stock</span></div>` +
      kpi("reponer", nRep, "para reponer", "no") +
      kpi("sincontar", nSin, "sin contar todavía", "warn");
    c.querySelector(".mt-chips").innerHTML = [{ k: "", t: "Todo" }].concat(CATS).map(x => {
      const cant = vis.filter(it => !x.k || it.categoria === x.k).length;
      return `<button class="mt-chip${CAT_F === x.k ? " on" : ""}" data-a="cat" data-k="${x.k}">${x.ic ? `<span class="msi">${x.ic}</span>` : ""}${x.t} <span class="c">${cant}</span></button>`;
    }).join("");
    c.querySelector('[data-a="archivados"]').textContent = VER_ARCH ? "Volver al stock" : "Ver archivados";
    c.querySelector('[data-a="nuevo"]').classList.toggle("hidden", VER_ARCH);
  }

  function tarjeta(it) {
    const c = calcular(it.id);
    const rep = reponer(it, c);
    const meta = [MARCAS[it.marca] || "", it.ubicacion ? `<span class="msi">location_on</span>${esc(it.ubicacion)}` : ""].filter(Boolean).join(" · ");
    const estado = !c.contado ? `<span class="mt-tag warn">Sin contar</span>`
      : rep ? `<span class="mt-tag no">Reponer</span>` : "";
    return `<article class="mt-card${rep ? " rep" : ""}${ABIERTO === it.id ? " on" : ""}" data-id="${it.id}">
      <button class="mt-card-cab" data-a="abrir" data-id="${it.id}">
        <span class="mt-card-tit">${esc(it.nombre) || "<i>Sin nombre</i>"}</span>
        <span class="mt-card-meta">${meta}</span>
        <span class="mt-num"><b class="${c.contado ? "" : "gris"}">${c.contado || !c.nuevo ? n(c.stock) : "—"}</b>
          <span>${it.minimo != null ? `mín. ${n(it.minimo)}` : "unidades"}</span></span>
        <span class="mt-card-est">${estado}${c.ultConteo ? `<span class="mt-ult">Contado el ${fecha(c.ultConteo)}</span>` : ""}</span>
      </button>
      ${it.activo ? `<div class="mt-card-acc">
        <button data-a="mov" data-t="ingreso" data-id="${it.id}" title="Registrar un ingreso">＋ Ingreso</button>
        <button data-a="mov" data-t="salida" data-id="${it.id}" title="Registrar una salida">− Salida</button>
        <button data-a="mov" data-t="conteo" data-id="${it.id}" title="Anotar cuántos hay después de contarlos">Conteo</button>
      </div>` : ""}
    </article>`;
  }

  function pintarCuerpo() {
    const c = caja(); if (!c) return;
    const cu = c.querySelector(".mt-cuerpo"); if (!cu) return;
    if (ERROR === "sql") { cu.innerHTML = `<div class="mt-vacio"><b>Falta activar la sección en la base.</b><p>Hay que correr una vez el SQL <code>2026-12-03-stock-materiales.sql</code> en Supabase.</p></div>`; return; }
    if (ERROR && !CARGADO) { cu.innerHTML = `<div class="mt-vacio"><b>No se pudo cargar el stock.</b><p>Revisá la conexión y volvé a entrar.</p></div>`; return; }
    if (!CARGADO) { cu.innerHTML = `<div class="mt-vacio"><p>Cargando…</p></div>`; return; }
    if (!ITEMS.some(it => it.activo) && !VER_ARCH) {
      cu.innerHTML = `<div class="mt-vacio mt-arranque">
        <b>Empezá cargando los ítems</b>
        <ol><li>Tocá <b>＋ Nuevo ítem</b> por cada cosa distinta (ej. “Linterna Leuk negra”, “Valija de muestras”, “Taza Laftdren”). Si ya sabés cuántos hay, ponelo ahí mismo.</li>
        <li>Si no sabés cuántos hay, contalos cuando puedas y anotalo con <b>Conteo</b>.</li>
        <li>Desde ahí, anotá cada <b>Ingreso</b> y cada <b>Salida</b> (para qué evento, distribuidor o cliente). El stock se calcula solo.</li></ol>
        <button class="btn-primary" data-a="nuevo">＋ Nuevo ítem</button></div>`;
      return;
    }
    const lista = filtrados();
    if (!lista.length) { cu.innerHTML = `<div class="mt-vacio"><p>${VER_ARCH ? "No hay ítems archivados." : "Nada coincide con el filtro."}</p></div>`; return; }
    cu.innerHTML = CATS.filter(k => lista.some(it => it.categoria === k.k)).map(k => {
      const its = lista.filter(it => it.categoria === k.k);
      return `<section class="mt-grupo"><h2><span class="msi">${k.ic}</span>${k.t} <span class="c">${its.length}</span></h2>
        <div class="mt-grilla">${its.map(tarjeta).join("")}</div></section>`;
    }).join("");
  }

  function pintarPanel() {
    const w = caja() && caja().querySelector(".mt-panel-wrap"); if (!w) return;
    const it = ITEMS.find(x => x.id === ABIERTO);
    if (!it) { w.innerHTML = ""; return; }
    const c = calcular(it.id);
    const opt = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${k === v ? " selected" : ""}>${esc(t)}</option>`).join("");
    const esAdmin = SES().rol && SES().rol() === "admin";
    const hist = c.hist.slice().reverse().map(m => {
      const T = TIPOS[m.tipo];
      const cant = m.tipo === "conteo" ? `= ${n(m.cantidad)}` : `${T.signo}${n(m.cantidad)}`;
      const dif = m.dif ? ` <span class="mt-dif ${m.dif < 0 ? "no" : "ok"}">${m.dif > 0 ? "+" : "−"}${n(Math.abs(m.dif))} vs. lo anotado</span>` : "";
      const que = [m.motivo, m.detalle].filter(Boolean).map(esc).join(" · ");
      const borrar = (low(m.autor_email) === yo() || esAdmin) ? `<button class="mt-x" data-a="borrarmov" data-id="${m.id}" title="Borrar este movimiento">×</button>` : "";
      return `<li class="mt-h ${m.tipo}"><span class="mt-h-cant">${cant}</span>
        <span class="mt-h-txt"><b>${T.t}</b>${que ? ` · ${que}` : ""}${dif}<small>${fecha(m.fecha)}${m.autor ? ` · ${esc(m.autor)}` : ""}</small></span>
        <span class="mt-h-saldo" title="Stock después de este movimiento">${n(m.saldo)}</span>${borrar}</li>`;
    }).join("");
    w.innerHTML = `<div class="mt-velo" data-a="cerrar"></div>
      <aside class="mt-panel" role="dialog" aria-label="${esc(it.nombre)}">
        <div class="mt-p-top"><span class="mt-tag">${CAT[it.categoria] ? CAT[it.categoria].t : ""}</span>
          <button class="mt-x" data-a="cerrar" aria-label="Cerrar">×</button></div>
        <div class="mt-p-stock"><b>${c.contado || !c.nuevo ? n(c.stock) : "—"}</b><span>en stock${c.ultConteo ? ` · contado el ${fecha(c.ultConteo)}` : " · todavía sin contar"}</span></div>
        ${it.activo ? `<div class="mt-card-acc mt-p-acc">
          <button data-a="mov" data-t="ingreso" data-id="${it.id}">＋ Ingreso</button>
          <button data-a="mov" data-t="salida" data-id="${it.id}">− Salida</button>
          <button data-a="mov" data-t="conteo" data-id="${it.id}">Conteo</button></div>` : ""}
        <form class="mt-form" data-id="${it.id}">
          <label class="ancho">Nombre<input name="nombre" value="${esc(it.nombre)}" required></label>
          <label>Categoría<select name="categoria">${opt(Object.fromEntries(CATS.map(x => [x.k, x.t])), it.categoria)}</select></label>
          <label>Marca<select name="marca">${opt(MARCAS, it.marca)}</select></label>
          <label>Ubicación<input name="ubicacion" value="${esc(it.ubicacion)}" placeholder="Oficina, depósito…"></label>
          <label>Stock mínimo<input name="minimo" type="number" min="0" inputmode="numeric" value="${it.minimo == null ? "" : it.minimo}" placeholder="Sin alerta"></label>
          <label class="ancho">Notas<textarea name="notas" rows="2">${esc(it.notas)}</textarea></label>
          <div class="ancho mt-form-bot"><button class="btn-primary" type="submit">Guardar cambios</button>
            <button type="button" class="mt-btn" data-a="archivar" data-id="${it.id}">${it.activo ? "Archivar" : "Volver a activar"}</button></div>
        </form>
        <h3>Movimientos</h3>
        ${hist ? `<ul class="mt-hist">${hist}</ul>` : `<p class="mt-nada">Todavía no hay movimientos. Empezá con un <b>Conteo</b>.</p>`}
      </aside>`;
  }

  /* ---- Diálogo propio (usa las clases de dialogos.js) ---- */
  function formulario(titulo, html, okTxt) {
    return new Promise(resolve => {
      const d = document.createElement("div");
      d.className = "lk-dlg mt-dlg";
      d.innerHTML = `<form class="lk-dlg-inner"><p class="lk-dlg-tit">${titulo}</p><div class="mt-dlg-campos">${html}</div>
        <div class="lk-dlg-bot"><button type="button" class="lk-dlg-no">Cancelar</button><button type="submit" class="lk-dlg-si">${okTxt}</button></div></form>`;
      document.body.appendChild(d);
      const f = d.querySelector("form");
      const cerrar = v => { d.remove(); document.removeEventListener("keydown", tecla); resolve(v); };
      const tecla = e => { if (e.key === "Escape") cerrar(null); };
      document.addEventListener("keydown", tecla);
      d.addEventListener("mousedown", e => { if (e.target === d) cerrar(null); });
      d.querySelector(".lk-dlg-no").onclick = () => cerrar(null);
      f.onsubmit = e => { e.preventDefault(); cerrar(Object.fromEntries(new FormData(f).entries())); };
      const pri = f.querySelector("input,select"); if (pri) setTimeout(() => pri.focus(), 30);
    });
  }

  async function nuevoItem() {
    const opt = o => Object.entries(o).map(([k, t]) => `<option value="${k}"${k === CAT_F ? " selected" : ""}>${esc(t)}</option>`).join("");
    const r = await formulario("Nuevo ítem", `
      <label>Nombre<input name="nombre" required placeholder="Ej. Linterna Leuk negra"></label>
      <div class="mt-dos"><label>Categoría<select name="categoria">${opt(Object.fromEntries(CATS.map(x => [x.k, x.t])))}</select></label>
      <label>Marca<select name="marca">${Object.entries(MARCAS).map(([k, t]) => `<option value="${k}"${k === (MARCA_F || "leuk") ? " selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <div class="mt-dos"><label>Ubicación<input name="ubicacion" placeholder="Oficina, depósito…"></label>
      <label>Stock mínimo<input name="minimo" type="number" min="0" inputmode="numeric" placeholder="Opcional"></label></div>
      <label>¿Cuántos hay hoy? <small>(si no sabés, dejalo vacío y hacé el conteo después)</small><input name="cantidad" type="number" min="0" inputmode="numeric"></label>`, "Crear");
    if (!r || !r.nombre.trim()) return;
    const it = await pedir("materiales", "POST", {
      nombre: r.nombre.trim(), categoria: r.categoria, marca: r.marca, ubicacion: r.ubicacion.trim(),
      minimo: r.minimo === "" ? null : Math.max(0, parseInt(r.minimo, 10) || 0), autor_email: yo(),
    });
    if (!it) { lkAviso("No se pudo crear el ítem. Probá de nuevo."); return; }
    ITEMS.push(it[0]);
    if (r.cantidad !== "") await guardarMov(it[0].id, { tipo: "conteo", cantidad: r.cantidad, fecha: hoy() });
    pintar();
  }

  async function movimiento(id, tipo) {
    const it = ITEMS.find(x => x.id === id); if (!it) return;
    const T = TIPOS[tipo], c = calcular(id);
    const tit = tipo === "conteo" ? `Conteo · ${esc(it.nombre)}` : `${T.t} · ${esc(it.nombre)}`;
    const ayuda = tipo === "conteo"
      ? `<p class="lk-dlg-txt">Contá cuántos hay físicamente y anotalo. ${c.contado || !c.nuevo ? `Hoy figuran <b>${n(c.stock)}</b>: si no coincide, queda registrada la diferencia.` : "Este va a ser el punto de partida."}</p>`
      : `<p class="lk-dlg-txt">Hoy hay <b>${c.contado || !c.nuevo ? n(c.stock) : "—"}</b>.</p>`;
    const r = await formulario(tit, `${ayuda}
      <div class="mt-dos"><label>${tipo === "conteo" ? "Cantidad contada" : "Cantidad"}<input name="cantidad" type="number" min="${tipo === "conteo" ? 0 : 1}" inputmode="numeric" required></label>
      <label>Fecha<input name="fecha" type="date" value="${hoy()}" max="${hoy()}" required></label></div>
      ${T.motivos.length ? `<label>${tipo === "salida" ? "¿Para qué?" : "¿De dónde?"}<select name="motivo">${T.motivos.map(m => `<option>${m}</option>`).join("")}</select></label>
      <label>${tipo === "salida" ? "¿A quién / qué evento?" : "Detalle"}<input name="detalle" placeholder="${tipo === "salida" ? "Ej. Luz en Acción, Distribuidora Norte…" : "Opcional"}"></label>` : `<label>Nota<input name="detalle" placeholder="Opcional"></label>`}`,
      tipo === "conteo" ? "Guardar conteo" : `Registrar ${T.t.toLowerCase()}`);
    if (!r) return;
    const cant = parseInt(r.cantidad, 10);
    if (!(cant >= 0)) return;
    if (tipo === "salida" && (c.contado || !c.nuevo) && cant > c.stock &&
      !(await lkConfirmar(`Figuran ${n(c.stock)} y vas a sacar ${n(cant)}.\n\nEl stock va a quedar en negativo. Conviene hacer un conteo. ¿Registrar igual?`, { ok: "Registrar igual" }))) return;
    if (!(await guardarMov(id, Object.assign({ tipo }, r, { cantidad: cant })))) lkAviso("No se pudo guardar el movimiento. Probá de nuevo.");
    pintar();
  }

  async function guardarMov(id, m) {
    const r = await pedir("materiales_movimientos", "POST", {
      material_id: id, tipo: m.tipo, cantidad: Math.max(0, parseInt(m.cantidad, 10) || 0), fecha: m.fecha || hoy(),
      motivo: m.motivo || "", detalle: (m.detalle || "").trim(), autor: SES().nombre ? SES().nombre() : "", autor_email: yo(),
    });
    if (!r) return false;
    (MOVS[id] = MOVS[id] || []).push(r[0]);
    return true;
  }

  /* ---- Excel ---- */
  function excel() {
    if (!window.XLSX) { lkAviso("No se pudo armar el Excel."); return; }
    const activos = ITEMS.filter(it => it.activo);
    const stock = activos.map(it => {
      const c = calcular(it.id);
      return { "Ítem": it.nombre, "Categoría": (CAT[it.categoria] || {}).t || it.categoria, "Marca": MARCAS[it.marca] || it.marca,
        "Ubicación": it.ubicacion, "Stock": c.contado || !c.nuevo ? c.stock : "", "Mínimo": it.minimo == null ? "" : it.minimo,
        "Estado": !c.contado ? "Sin contar" : reponer(it, c) ? "Reponer" : "OK", "Último conteo": c.ultConteo || "", "Notas": it.notas };
    });
    const movs = [];
    ITEMS.forEach(it => calcular(it.id).hist.forEach(m => movs.push({
      "Fecha": m.fecha, "Ítem": it.nombre, "Categoría": (CAT[it.categoria] || {}).t || "", "Tipo": TIPOS[m.tipo].t,
      "Cantidad": m.cantidad, "Motivo": m.motivo, "Detalle": m.detalle, "Stock después": m.saldo, "Cargó": m.autor || m.autor_email || "",
    })));
    movs.sort((a, b) => a.Fecha < b.Fecha ? -1 : 1);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(stock), "Stock");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(movs), "Movimientos");
    XLSX.writeFile(wb, `Stock de materiales ${hoy()}.xlsx`);
  }

  /* ---- Eventos ---- */
  let ENGANCHADO = false;
  function enganchar() {
    if (ENGANCHADO) return; ENGANCHADO = true;
    const c = caja();
    c.addEventListener("click", async ev => {
      const b = ev.target.closest("[data-a]"); if (!b) return;
      const a = b.dataset.a;
      if (a !== "excel" && a !== "archivados") { const m = c.querySelector(".mh-mas[open]"); if (m) m.open = false; }
      if (a === "nuevo") nuevoItem();
      else if (a === "kpi") { FILTRO = FILTRO === b.dataset.k ? "" : b.dataset.k; pintar(); }
      else if (a === "cat") { CAT_F = b.dataset.k; pintar(); }
      else if (a === "abrir") { ABIERTO = b.dataset.id; pintar(); migas(); }
      else if (a === "cerrar") { ABIERTO = null; pintar(); migas(); }
      else if (a === "mov") { ev.stopPropagation(); movimiento(b.dataset.id, b.dataset.t); }
      else if (a === "excel") { b.closest(".mh-mas").open = false; excel(); }
      else if (a === "archivados") { b.closest(".mh-mas").open = false; VER_ARCH = !VER_ARCH; FILTRO = ""; pintar(); }
      else if (a === "archivar") {
        const it = ITEMS.find(x => x.id === b.dataset.id); if (!it) return;
        if (it.activo && !(await lkConfirmar(`¿Archivar “${it.nombre}”?\n\nDeja de aparecer en el stock, pero el historial se guarda. Lo podés recuperar desde ⋯ Más → Ver archivados.`, { ok: "Archivar" }))) return;
        const r = await pedir(`materiales?id=eq.${enc(it.id)}`, "PATCH", { activo: !it.activo });
        if (!r) { lkAviso("No se pudo guardar."); return; }
        Object.assign(it, r[0]); ABIERTO = null; pintar(); migas();
      }
      else if (a === "borrarmov") {
        const id = b.dataset.id;
        if (!(await lkConfirmar("¿Borrar este movimiento?\n\nEl stock se recalcula sin él.", { ok: "Borrar", peligro: true }))) return;
        const r = await pedir(`materiales_movimientos?id=eq.${enc(id)}`, "DELETE");
        if (!r || !r.length) { lkAviso("No se pudo borrar (sólo quien lo cargó o un admin)."); return; }
        Object.keys(MOVS).forEach(k => { MOVS[k] = MOVS[k].filter(m => m.id !== id); });
        pintar();
      }
    });
    c.addEventListener("input", ev => {
      if (ev.target.classList.contains("mt-busca")) { BUSCA = ev.target.value; pintarBarra(); pintarCuerpo(); }
    });
    c.addEventListener("change", ev => {
      if (ev.target.dataset.f === "marca") { MARCA_F = ev.target.value; pintarBarra(); pintarCuerpo(); }
    });
    c.addEventListener("submit", async ev => {
      const f = ev.target.closest(".mt-form"); if (!f) return;
      ev.preventDefault();
      const it = ITEMS.find(x => x.id === f.dataset.id); if (!it) return;
      const v = Object.fromEntries(new FormData(f).entries());
      const campos = { nombre: v.nombre.trim(), categoria: v.categoria, marca: v.marca, ubicacion: v.ubicacion.trim(),
        minimo: v.minimo === "" ? null : Math.max(0, parseInt(v.minimo, 10) || 0), notas: v.notas.trim() };
      const r = await pedir(`materiales?id=eq.${enc(it.id)}`, "PATCH", campos);
      if (!r) { lkAviso("No se pudo guardar."); return; }
      Object.assign(it, r[0]); pintar(); migas();
    });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && ABIERTO && !document.querySelector(".lk-dlg")) { ABIERTO = null; pintar(); migas(); } });
  }
  function migas() {
    if (!window.lkMigas) return;
    const it = ITEMS.find(x => x.id === ABIERTO);
    window.lkMigas("materiales", it ? [{ t: it.nombre }] : [], it ? () => { ABIERTO = null; pintar(); migas(); } : null);
  }

  window.renderMateriales = async function () {
    const c = caja(); if (!c) return;
    if (!SES().puedeVerTareas || !SES().puedeVerTareas()) { c.innerHTML = ""; return; }
    if (!c.querySelector(".mt-bar")) esqueleto();
    enganchar();
    pintar();
    await traer();
    pintar(); migas();
  };
})();
