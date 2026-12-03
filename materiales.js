/* ============================================================================
   STOCK DE MATERIALES — página "materiales" (grupo Planificación)
   ----------------------------------------------------------------------------
   Pedido 2026-12-03: registrar el stock de linternas, valijas, exhibidores y merch.
   Tercera versión (a pedido): SÓLO NÚMEROS. Cuatro contadores, uno por categoría,
   sin ítems con nombre. Se suma/resta con − y + (los toques se juntan y a los
   1,5 s se guardan como UN movimiento) o se escribe el número (= conteo).
   Cada contador por dentro es una fila de `materiales` (la más vieja activa de esa
   categoría; si no hay, se crea al primer toque) y sus movimientos:
     ingreso → suma · salida → resta · conteo → fija el número
   Al tocar "Ver cambios": historial, stock mínimo (alerta Reponer) y salida con detalle.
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
  const pad = n => String(n).padStart(2, "0");
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const fecha = s => { if (!s) return "—"; const p = s.split("-"); return `${+p[2]} ${MES[+p[1] - 1]} ${p[0].slice(2)}`; };
  const n = v => Number(v || 0).toLocaleString("es-AR");
  const yo = () => low(SES().email ? SES().email() : "");

  // Tarjetas de la pantalla. Cada una tiene uno o varios contadores ("subs": [clave, nombre]).
  // `pre` arma el nombre completo (para el panel y el Excel). `vieja` = la clave que tenía
  // la tarjeta antes de dividirla: si quedó un número cargado ahí, aparece como
  // "Sin dividir" hasta que lo dejen en 0 (2026-12-03: Valijas y Merch).
  const TARJETAS = [
    // subs: [clave, nombre en pantalla, grupo dentro de la tarjeta, nombre completo (panel y Excel)]
    { g: "linternas", t: "Linternas", ic: "flashlight_on", subs: [["linternas"]] },
    { g: "exhibidores", t: "Exhibidores", ic: "storefront", subs: [["exhibidores"]] },
    { g: "valijas", t: "Valijas", ic: "luggage", total: true, vieja: "valijas", subs: [
      ["valijas_numa", "Numa", "", "Valijas Numa"], ["valijas_pocket", "Pocket", "", "Valijas Pocket"]] },
    { g: "merch", t: "Merch", ic: "redeem", ancha: true, vieja: "merch", subs: [
      ["merch_bolsas_leuk_grises", "Leuk Iluminación · Grises", "Bolsas", "Bolsas Leuk Iluminación - Grises"],
      ["merch_bolsas_leuk_negras", "Leuk Iluminación · Negras", "Bolsas", "Bolsas Leuk Iluminación - Negras"],
      ["merch_bolsas_esseci", "Esse-Ci", "Bolsas", "Bolsas Esse-Ci"],
      ["merch_lapices_leuk", "Leuk Iluminación", "Lápices", "Lápices Leuk Iluminación"],
      ["merch_lapices_group_esseci", "Leuk Group + Esse-Ci", "Lápices", "Lápices Leuk Group + Esse-Ci"],
      ["merch_lapiceras_leuk", "Leuk Iluminación", "Lapiceras", "Lapiceras Leuk Iluminación"],
      ["merch_lapiceras_group_esseci", "Leuk Group + Esse-Ci", "Lapiceras", "Lapiceras Leuk Group + Esse-Ci"],
      ["merch_anotadores_leuk", "Leuk Iluminación", "Anotadores", "Anotadores Leuk Iluminación"],
      ["merch_anotadores_experience", "Leuk Experience", "Anotadores", "Anotadores Leuk Experience"],
      ["merch_pantoneras_leuk", "Pantoneras", "Otros · Leuk Iluminación", "Pantoneras Leuk Iluminación"],
      ["merch_juegos_leuk", "Juegos de mesa", "Otros · Leuk Iluminación", "Juegos de mesa Leuk Iluminación"]] },
    { g: "tarjetones", t: "Tarjetones", ic: "style", ancha: true, subs: [
      ["tarj_cielo", "Cielo", "Colecciones", "Tarjetón Cielo"],
      ["tarj_fieltro", "Fieltro", "Colecciones", "Tarjetón Fieltro"],
      ["tarj_pocket_1", "Pocket I", "Colecciones", "Tarjetón Colección Pocket I"],
      ["tarj_pocket_2", "Pocket II", "Colecciones", "Tarjetón Colección Pocket II"],
      ["tarj_polar", "Polar", "Colecciones", "Tarjetón Colección Polar"],
      ["tarj_foa_1", "Casa FOA I", "Casa FOA", "Tarjetón Casa FOA I"],
      ["tarj_foa_2", "Casa FOA II", "Casa FOA", "Tarjetón Casa FOA II"],
      ["tarj_foa_3", "Casa FOA III", "Casa FOA", "Tarjetón Casa FOA III"]] },
  ];
  TARJETAS.forEach(t => { t.cats = t.subs.map(x => x[0]); });
  const CATS = [], CAT = {};
  TARJETAS.forEach(t => {
    t.subs.forEach(([k, sn, gr, completo]) => CATS.push({ k, s: sn || t.t, gr: gr || "", t: completo || t.t, ic: t.ic, g: t.t }));
    if (t.vieja) CAT[t.vieja] = { k: t.vieja, s: "Sin dividir", gr: "", t: `${t.t} (sin dividir)`, ic: t.ic, g: t.t, vieja: true };
  });
  CATS.forEach(c => { CAT[c.k] = c; });
  const viejaVisible = k => { const c = calcular(k); return !c.nuevo && c.stock !== 0; };
  const catsDe = t => t.vieja && viejaVisible(t.vieja) ? t.cats.concat(t.vieja) : t.cats;
  const visibles = () => TARJETAS.flatMap(t => catsDe(t).map(k => CAT[k]));
  const TARJETA_DE = cat => TARJETAS.find(x => x.cats.includes(cat) || x.vieja === cat) || TARJETAS[0];
  const TIPOS = {
    ingreso: { t: "Ingreso", signo: "+", motivos: ["Compra / producción", "Devolución", "Otro"] },
    salida: { t: "Salida", signo: "−", motivos: ["Evento", "Distribuidor", "Cliente / profesional", "Showroom", "Uso interno", "Otro"] },
    conteo: { t: "Conteo", signo: "=", motivos: [] },
  };

  /* ---- Estado ---- */
  let ITEMS = [], MOVS = {};
  let CARGADO = false, ERROR = "";
  let ABIERTO = null;                       // categoría con el panel abierto
  const PEND = {}, TIMER = {};              // categoría -> número tocado aún sin guardar

  /* ---- Datos ---- */
  async function traer() {
    try {
      const [rI, rM] = await Promise.all([
        fetch(url("materiales?select=*&activo=is.true&order=creado.asc"), { headers: head() }),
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
      const r = await fetch(url(ruta), { method: metodo, keepalive: true, headers: head({ Prefer: "return=representation" }), body: cuerpo ? JSON.stringify(cuerpo) : undefined });
      if (!r.ok) return null;
      const j = await r.json();
      return Array.isArray(j) ? j : [j];
    } catch (e) { return null; }
  }

  const principal = cat => ITEMS.find(it => it.activo && it.categoria === cat) || null;
  const CREANDO = {};
  function asegurar(cat) {                  // la fila de la categoría; se crea la primera vez
    const it = principal(cat); if (it) return Promise.resolve(it);
    if (!CREANDO[cat]) CREANDO[cat] = pedir("materiales", "POST", { nombre: CAT[cat].t, categoria: cat, marca: "ambas", autor_email: yo() })
      .then(r => { delete CREANDO[cat]; if (!r) return null; ITEMS.push(r[0]); return r[0]; });
    return CREANDO[cat];
  }

  // Recorre los movimientos en orden: número actual + historial con el saldo de cada paso.
  function calcular(cat) {
    const it = principal(cat);
    const movs = (it ? MOVS[it.id] || [] : []).slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (a.creado < b.creado ? -1 : 1)));
    let s = 0;
    const hist = movs.map(m => {
      const antes = s; let dif = null;
      if (m.tipo === "ingreso") s += m.cantidad;
      else if (m.tipo === "salida") s -= m.cantidad;
      else { dif = m.cantidad - antes; s = m.cantidad; }
      return Object.assign({}, m, { saldo: s, dif });
    });
    return { it, stock: s, hist, nuevo: !movs.length, ultimo: movs[movs.length - 1] || null };
  }
  const mostrar = cat => { if (PEND[cat] != null) return PEND[cat]; const c = calcular(cat); return c.nuevo ? null : c.stock; };

  /* ---- Pintar ---- */
  function esqueleto() {
    caja().innerHTML = `
      <header class="mh">
        <div class="mh-top">
          <div class="mh-tit"><h1>Stock de materiales</h1><p class="mh-sub">Tocá − o +, o escribí el número: se guarda solo. Tocá un nombre para ver su historial.</p></div>
          <div class="mh-acc"><span class="mt-nota" role="status"></span>
            <button class="mt-btn" data-a="excel"><span class="msi">table_chart</span> Descargar Excel</button></div>
        </div>
      </header>
      <div class="mt-cuerpo"></div>
      <div class="mt-panel-wrap"></div>`;
  }
  function pintar() { pintarCuerpo(); pintarPanel(); }

  const stepper = (k, v) => `<div class="mt-step">
        <button data-a="menos" data-cat="${k.k}" aria-label="Restar una"${!v ? " disabled" : ""}>−</button>
        <input class="mt-cant" data-cat="${k.k}" type="text" inputmode="numeric" pattern="[0-9]*" value="${v == null ? "" : v}" placeholder="?" aria-label="Cantidad de ${k.t.toLowerCase()}">
        <button data-a="mas" data-cat="${k.k}" aria-label="Sumar una">+</button></div>`;
  const aReponer = cat => { const it = principal(cat), v = mostrar(cat); return !!(it && it.minimo != null && v != null && v <= it.minimo); };
  const ultimoTxt = cat => { const u = calcular(cat).ultimo, it = principal(cat);
    return (u ? `Último cambio: ${fecha(u.fecha)}${u.autor ? ` · ${esc(u.autor.split(" ")[0])}` : ""}` : mostrar(cat) == null ? "Escribí cuántas hay" : "") +
      (it && it.minimo != null ? ` · mín. ${n(it.minimo)}` : ""); };

  function fila(c) {
    const k = CAT[c], rep = aReponer(c);
    return `<div class="mt-fila${rep ? " rep" : ""}${k.vieja ? " vieja" : ""}">
      <button class="mt-nom" data-a="abrir" data-cat="${c}" title="Ver el historial de ${esc(k.t)}">
        <span>${esc(k.s)}</span>${rep ? `<span class="mt-tag no">Reponer</span>` : ""}</button>
      ${stepper(k, mostrar(c))}</div>`;
  }
  function tarjeta(t) {
    const cats = catsDe(t);
    const rep = cats.some(aReponer);
    if (cats.length === 1) {                        // un solo número, grande
      const k = CAT[cats[0]];
      return `<article class="mt-cont mt-uno${rep ? " rep" : ""}" data-g="${t.g}">
        <h2><span class="msi">${t.ic}</span>${t.t}${rep ? `<span class="mt-tag no">Reponer</span>` : ""}</h2>
        ${stepper(k, mostrar(k.k))}
        <button class="mt-ver" data-a="abrir" data-cat="${k.k}"><span>${ultimoTxt(k.k)}</span><span class="mt-ver-l">Historial ›</span></button>
      </article>`;
    }
    // varios: una lista; si tienen grupo, un bloque por grupo
    const grupos = [];
    cats.forEach(c => { const gr = CAT[c].gr; let b = grupos.find(x => x.gr === gr); if (!b) grupos.push(b = { gr, cats: [] }); b.cats.push(c); });
    const tot = t.total ? cats.reduce((s, c) => s + (mostrar(c) || 0), 0) : null;
    return `<article class="mt-cont mt-varios${t.ancha ? " mt-ancha" : ""}" data-g="${t.g}">
      <h2><span class="msi">${t.ic}</span>${t.t}${tot != null ? `<span class="mt-tot">${n(tot)} en total</span>` : ""}</h2>
      <div class="mt-grupos">${grupos.map(b => `<section class="mt-gr">${b.gr ? `<h3>${esc(b.gr)}</h3>` : ""}${b.cats.map(fila).join("")}</section>`).join("")}</div>
    </article>`;
  }
  function repintar(cat) {
    const t = TARJETA_DE(cat);
    const el = caja().querySelector(`.mt-cont[data-g="${t.g}"]`);
    if (el) el.outerHTML = tarjeta(t);
  }
  function pintarCuerpo() {
    const cu = caja() && caja().querySelector(".mt-cuerpo"); if (!cu) return;
    if (ERROR === "sql") { cu.innerHTML = `<div class="mt-vacio"><b>Falta activar la sección en la base.</b><p>Hay que correr una vez el SQL <code>2026-12-03-stock-materiales.sql</code> en Supabase.</p></div>`; return; }
    if (ERROR && !CARGADO) { cu.innerHTML = `<div class="mt-vacio"><b>No se pudo cargar el stock.</b><p>Revisá la conexión y volvé a entrar.</p></div>`; return; }
    if (!CARGADO) { cu.innerHTML = `<div class="mt-vacio"><p>Cargando…</p></div>`; return; }
    cu.innerHTML = `<div class="mt-conts">${TARJETAS.map(tarjeta).join("")}</div>`;
  }

  function pintarPanel() {
    const w = caja() && caja().querySelector(".mt-panel-wrap"); if (!w) return;
    if (!ABIERTO) { w.innerHTML = ""; return; }
    const k = CAT[ABIERTO], c = calcular(ABIERTO), it = c.it;
    const esAdmin = SES().rol && SES().rol() === "admin";
    const hist = c.hist.slice().reverse().map(m => {
      const T = TIPOS[m.tipo];
      const cant = m.tipo === "conteo" ? (m.dif ? `${m.dif > 0 ? "+" : "−"}${n(Math.abs(m.dif))}` : `= ${n(m.cantidad)}`) : `${T.signo}${n(m.cantidad)}`;
      const txt = m.tipo === "conteo" ? (m.dif == null || m.dif === m.cantidad ? "Cantidad inicial" : `Se corrigió a ${n(m.cantidad)}`)
        : m.tipo === "ingreso" ? "Entraron" : "Salieron";
      const que = [m.motivo, m.detalle].filter(Boolean).map(esc).join(" · ");
      const clase = m.tipo === "conteo" ? (m.dif > 0 ? "ingreso" : m.dif < 0 ? "salida" : "conteo") : m.tipo;
      const borrar = (low(m.autor_email) === yo() || esAdmin) ? `<button class="mt-x" data-a="borrarmov" data-id="${m.id}" title="Borrar este cambio">×</button>` : "";
      return `<li class="mt-h ${clase}"><span class="mt-h-cant">${cant}</span>
        <span class="mt-h-txt">${txt}${que ? ` · ${que}` : ""}<small>${fecha(m.fecha)}${m.autor ? ` · ${esc(m.autor)}` : ""}</small></span>
        <span class="mt-h-saldo" title="Quedaron">${n(m.saldo)}</span>${borrar}</li>`;
    }).join("");
    w.innerHTML = `<div class="mt-velo" data-a="cerrar"></div>
      <aside class="mt-panel" role="dialog" aria-label="${k.t}">
        <div class="mt-p-top"><h2><span class="msi">${k.ic}</span>${k.t}</h2>
          <button class="mt-x" data-a="cerrar" aria-label="Cerrar">×</button></div>
        <div class="mt-p-stock"><b>${c.nuevo ? "—" : n(c.stock)}</b><span>hoy</span></div>
        <div class="mt-p-acc">
          <button data-a="mov" data-t="salida" data-cat="${k.k}">Salida con detalle</button>
          <button data-a="mov" data-t="ingreso" data-cat="${k.k}">Ingreso con detalle</button></div>
        <p class="mt-p-nota">Opcional: para anotar a qué evento, distribuidor o cliente fueron.</p>
        <form class="mt-form" data-cat="${k.k}">
          <label>Avisar cuando queden<input name="minimo" type="text" inputmode="numeric" pattern="[0-9]*" value="${it && it.minimo != null ? it.minimo : ""}" placeholder="Sin aviso"></label>
          <button class="btn-primary" type="submit">Guardar</button>
        </form>
        <h3>Cambios</h3>
        ${hist ? `<ul class="mt-hist">${hist}</ul>` : `<p class="mt-nada">Todavía no hay cambios.</p>`}
      </aside>`;
  }

  /* ---- − / + y número ---- */
  function tocar(cat, d) {
    const base = mostrar(cat);
    PEND[cat] = Math.max(0, (base == null ? 0 : base) + d);
    repintar(cat);
    clearTimeout(TIMER[cat]);
    TIMER[cat] = setTimeout(() => volcar(cat), 1500);
  }
  async function volcar(cat) {
    clearTimeout(TIMER[cat]);
    if (PEND[cat] == null) return;
    const meta = PEND[cat]; delete PEND[cat];
    const c = calcular(cat);
    let ok = true;
    if (c.nuevo) ok = await guardarMov(cat, { tipo: "conteo", cantidad: meta });
    else if (meta !== c.stock) ok = await guardarMov(cat, { tipo: meta > c.stock ? "ingreso" : "salida", cantidad: Math.abs(meta - c.stock) });
    if (!ok) lkAviso("No se pudo guardar el cambio. Probá de nuevo."); else nota();
    repintar(cat);
    if (ABIERTO === cat) pintarPanel();
  }
  const volcarTodo = () => Object.keys(PEND).forEach(volcar);
  async function fijar(cat, txt) {
    clearTimeout(TIMER[cat]); delete PEND[cat];
    const v = parseInt(String(txt).replace(/\D/g, ""), 10);
    const c = calcular(cat);
    if (isNaN(v) || (!c.nuevo && v === c.stock)) { repintar(cat); return; }
    if (!(await guardarMov(cat, { tipo: "conteo", cantidad: v }))) lkAviso("No se pudo guardar. Probá de nuevo."); else nota();
    repintar(cat);
    if (ABIERTO === cat) pintarPanel();
  }
  async function guardarMov(cat, m) {
    const it = await asegurar(cat); if (!it) return false;
    const r = await pedir("materiales_movimientos", "POST", {
      material_id: it.id, tipo: m.tipo, cantidad: Math.max(0, parseInt(m.cantidad, 10) || 0), fecha: m.fecha || hoy(),
      motivo: m.motivo || "", detalle: (m.detalle || "").trim(), autor: SES().nombre ? SES().nombre() : "", autor_email: yo(),
    });
    if (!r) return false;
    (MOVS[it.id] = MOVS[it.id] || []).push(r[0]);
    return true;
  }
  let NOTA_T;
  function nota() {
    const el = caja() && caja().querySelector(".mt-nota"); if (!el) return;
    el.textContent = "✓ Guardado"; el.classList.add("on");
    clearTimeout(NOTA_T); NOTA_T = setTimeout(() => el.classList.remove("on"), 1800);
  }

  /* ---- Salida / ingreso con detalle (opcional, desde el panel) ---- */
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
      const pri = f.querySelector("input"); if (pri) setTimeout(() => pri.focus(), 30);
    });
  }
  async function movimiento(cat, tipo) {
    await volcar(cat);
    const T = TIPOS[tipo];
    const r = await formulario(`${T.t} · ${CAT[cat].t}`, `
      <div class="mt-dos"><label>Cantidad<input name="cantidad" type="text" inputmode="numeric" pattern="[0-9]*" required></label>
      <label>Fecha<input name="fecha" type="date" value="${hoy()}" max="${hoy()}" required></label></div>
      <label>${tipo === "salida" ? "¿Para qué?" : "¿De dónde?"}<select name="motivo">${T.motivos.map(m => `<option>${m}</option>`).join("")}</select></label>
      <label>${tipo === "salida" ? "¿A quién / qué evento?" : "Detalle"}<input name="detalle" placeholder="${tipo === "salida" ? "Ej. Luz en Acción, Distribuidora Norte…" : "Opcional"}"></label>`,
      `Registrar ${T.t.toLowerCase()}`);
    if (!r) return;
    const cant = parseInt(String(r.cantidad).replace(/\D/g, ""), 10);
    if (!(cant > 0)) return;
    if (!(await guardarMov(cat, Object.assign({ tipo }, r, { cantidad: cant })))) lkAviso("No se pudo guardar. Probá de nuevo."); else nota();
    pintar();
  }

  /* ---- Excel ---- */
  function excel() {
    if (!window.XLSX) { lkAviso("No se pudo armar el Excel."); return; }
    const stock = visibles().map(k => { const c = calcular(k.k);
      return { "Grupo": k.g, "Material": k.t, "Cantidad": c.nuevo ? "" : c.stock, "Avisar cuando queden": c.it && c.it.minimo != null ? c.it.minimo : "" }; });
    const movs = [];
    visibles().forEach(k => calcular(k.k).hist.forEach(m => movs.push({
      "Fecha": m.fecha, "Grupo": k.g, "Material": k.t, "Cambio": m.tipo === "conteo" ? (m.dif == null || m.dif === m.cantidad ? "Cantidad inicial" : "Corrección") : m.tipo === "ingreso" ? "Entraron" : "Salieron",
      "Cantidad": m.tipo === "conteo" ? (m.dif == null ? m.cantidad : m.dif) : (m.tipo === "salida" ? -m.cantidad : m.cantidad),
      "Quedaron": m.saldo, "Motivo": m.motivo, "Detalle": m.detalle, "Cargó": m.autor || m.autor_email || "",
    })));
    movs.sort((a, b) => a.Fecha < b.Fecha ? -1 : 1);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(stock), "Stock");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(movs), "Cambios");
    XLSX.writeFile(wb, `Stock de materiales ${hoy()}.xlsx`);
  }

  /* ---- Eventos ---- */
  let ENGANCHADO = false;
  function enganchar() {
    if (ENGANCHADO) return; ENGANCHADO = true;
    const c = caja();
    const cerrar = () => { ABIERTO = null; pintarPanel(); migas(); };
    c.addEventListener("click", async ev => {
      const b = ev.target.closest("[data-a]"); if (!b) return;
      const a = b.dataset.a;
      if (a === "mas" || a === "menos") tocar(b.dataset.cat, a === "mas" ? 1 : -1);
      else if (a === "abrir") { await volcar(b.dataset.cat); ABIERTO = b.dataset.cat; pintarPanel(); migas(); }
      else if (a === "cerrar") cerrar();
      else if (a === "mov") movimiento(b.dataset.cat, b.dataset.t);
      else if (a === "excel") { volcarTodo(); excel(); }
      else if (a === "borrarmov") {
        const id = b.dataset.id;
        if (!(await lkConfirmar("¿Borrar este cambio?\n\nEl número se recalcula sin él.", { ok: "Borrar", peligro: true }))) return;
        const r = await pedir(`materiales_movimientos?id=eq.${enc(id)}`, "DELETE");
        if (!r || !r.length) { lkAviso("No se pudo borrar (sólo quien lo cargó o un admin)."); return; }
        Object.keys(MOVS).forEach(k => { MOVS[k] = MOVS[k].filter(m => m.id !== id); });
        pintar();
      }
    });
    c.addEventListener("focusin", ev => { if (ev.target.classList.contains("mt-cant")) ev.target.select(); });
    c.addEventListener("keydown", ev => {
      if (ev.target.classList.contains("mt-cant") && ev.key === "Enter") { ev.preventDefault(); ev.target.blur(); }
    });
    c.addEventListener("change", ev => {
      if (ev.target.classList.contains("mt-cant")) fijar(ev.target.dataset.cat, ev.target.value);
    });
    c.addEventListener("submit", async ev => {
      const f = ev.target.closest(".mt-form"); if (!f) return;
      ev.preventDefault();
      const it = await asegurar(f.dataset.cat); if (!it) { lkAviso("No se pudo guardar."); return; }
      const v = parseInt(String(f.minimo.value).replace(/\D/g, ""), 10);
      const r = await pedir(`materiales?id=eq.${enc(it.id)}`, "PATCH", { minimo: isNaN(v) ? null : v });
      if (!r) { lkAviso("No se pudo guardar."); return; }
      Object.assign(it, r[0]); nota(); pintar();
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) volcarTodo(); });
    window.addEventListener("pagehide", volcarTodo);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && ABIERTO && !document.querySelector(".lk-dlg")) cerrar(); });
  }
  function migas() {
    if (!window.lkMigas) return;
    window.lkMigas("materiales", ABIERTO ? [{ t: CAT[ABIERTO].t }] : [], ABIERTO ? () => { ABIERTO = null; pintarPanel(); migas(); } : null);
  }

  window.renderMateriales = async function () {
    const c = caja(); if (!c) return;
    if (!SES().puedeVerTareas || !SES().puedeVerTareas()) { c.innerHTML = ""; return; }
    if (!c.querySelector(".mt-cuerpo")) esqueleto();
    enganchar();
    pintar();
    await traer();
    pintar(); migas();
  };
})();
