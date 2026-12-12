const cfg = window.AUKAN_CONFIG;
if (cfg.apiUrl) { // servidor propio (api/): catálogo y pedidos salen de ahí
  const api = cfg.apiUrl.replace(/\/+$/, "");
  // Modo pruebas: lo activa el usuario dev desde el panel, en este mismo navegador.
  let pruebas = false;
  try { pruebas = localStorage.getItem("aukan_entorno") === "pruebas"; } catch { /* sin almacenamiento */ }
  const e = pruebas ? "?e=pruebas" : "";
  cfg.catalogoCsvUrl = api + "/api/productos.csv" + e;
  cfg.pedidosUrl = api + "/api/pedidos" + e;
  if (pruebas) document.addEventListener("DOMContentLoaded", () => document.body.prepend(Object.assign(document.createElement("p"),
    { className: "banda-pruebas", textContent: `Tienda en modo pruebas (${cfg.version}): los pedidos van a la base de pruebas.` })));
}
const $ = (s) => document.querySelector(s);
const pesos = (n) => (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("es-UY");

let productos = [];
let resenas = []; // reseñas públicas (llegan con /api/tienda)
let listos = new Set(); // ids con stock hecho: entrega inmediata (llegan con /api/tienda)
let populares = new Map(); // id -> puesto en ventas (llega con /api/tienda); sin datos, "Popular" deja el orden del catálogo
const filtro = { cat: "Todo", sub: "", q: "", orden: "", fav: false };
const waLink = (texto) => `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(texto)}`;
const carrito = new Map(); // id -> cantidad (se guarda en el dispositivo: no se pierde al recargar)
const MAX = 99; // mismo tope por producto que el servidor (api: MAX_CANT)
const guardarCarrito = () => escribir("aukan_carrito", carrito.size ? [...carrito] : null);
const favs = new Set(leerJson("aukan_favoritos", []));
let enDetalle = null;
// Visitas: una por sesión (de dónde llegó y si es celular) y cada producto abierto, una vez por sesión. El servidor guarda solo contadores por día.
const visitaUrl = cfg.apiUrl && cfg.pedidosUrl.replace("/api/pedidos", "/api/visita");
const contados = (() => { try { return JSON.parse(sessionStorage.getItem("aukan_contados")) || {}; } catch { return {}; } })();
function unaVez(clave, datos) {
  if (!visitaUrl || contados[clave]) return;
  contados[clave] = 1;
  try { sessionStorage.setItem("aukan_contados", JSON.stringify(contados)); navigator.sendBeacon(visitaUrl, JSON.stringify(datos)); } catch { /* sin almacenamiento o sin conexión */ }
}
{
  let ref = new URLSearchParams(location.search).get("utm_source") || "";
  try { const u = new URL(document.referrer); if (!ref && u.host !== location.host) ref = u.hostname; } catch { /* entró directo */ }
  unaVez("visita", { tipo: "visita", ref: ref.slice(0, 80), disp: matchMedia("(pointer: coarse)").matches ? "cel" : "compu" });
}
let pagina = 1;
let porPagina = 20;
try { porPagina = [10, 20, 50].includes(+localStorage.aukan_por_pagina) ? +localStorage.aukan_por_pagina : 20; } catch { /* sin storage */ }

function el(tag, { dataset, ...props } = {}, ...hijos) {
  const e = Object.assign(document.createElement(tag), props);
  if (dataset) Object.assign(e.dataset, dataset);
  e.append(...hijos);
  return e;
}

async function cargar() {
  try {
    let csv = window.PRODUCTOS_CSV; // copia local, funciona abriendo index.html con doble clic
    if (cfg.catalogoCsvUrl) {
      const res = await fetch(cfg.catalogoCsvUrl, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status);
      csv = await res.text();
    }
    productos = productosDesdeCsv(csv);
  } catch (e) {
    $("#estado").replaceChildren("No pudimos cargar el catálogo. ",
      el("button", { className: "link-btn", type: "button", textContent: "Reintentar", onclick: () => { $("#estado").textContent = "Cargando catálogo…"; cargar(); } }),
      " o ", el("a", { href: waHola, target: "_blank", rel: "noopener", textContent: "pedinos por WhatsApp" }), ".");
    return;
  }
  for (const [id, cant] of leerJson("aukan_carrito", [])) if (productos.some((p) => p.id === id && p.precio)) carrito.set(id, Math.min(cant, MAX));
  $("#n-modelos").textContent = productos.length;
  pintar();
  if (location.hash) mostrarVista();
  // Enlace directo a un producto (?p=ID), por ejemplo el que manda el panel al avisar que hay stock.
  const directo = productos.find((p) => p.id === new URLSearchParams(location.search).get("p"));
  if (directo) abrirDetalle(directo);
}

function opcion(texto, activo, elegir) {
  return el("button", { className: "menu-item", type: "button", textContent: texto, ariaPressed: String(activo),
    onclick: () => { elegir(); cerrarMenu(); verCatalogo(); irA(1); } });
}

function cerrarMenu() {
  document.querySelectorAll("#menu details[open]").forEach((d) => d.removeAttribute("open"));
}

// Menú de categorías arriba; las que tienen subcategorías (Crochet) se despliegan por personaje.
const porNombre = (a, b) => a.localeCompare(b, "es");
// Ideas personalizadas va al final del menú, separada y en otro color (V1.33).
const ESPECIAL = "Ideas personalizadas";
const esEspecial = (c) => porNombre(c, ESPECIAL) === 0 || c.toLowerCase() === ESPECIAL.toLowerCase();
const categorias = () => [...new Set(productos.map((p) => p.categoria))].sort((a, b) => esEspecial(a) - esEspecial(b) || porNombre(a, b));
const subcategorias = (c) => [...new Set(productos.filter((p) => p.categoria === c && p.subcategoria).map((p) => p.subcategoria))].sort(porNombre);

function pintarFiltros() {
  if (MENU_A) return pintarMega();
  const cats = ["Todo", ...categorias()];
  $("#menu").replaceChildren(...cats.map((c) => {
    const subs = subcategorias(c);
    const elegida = filtro.cat === c;
    if (!subs.length) return opcion(c, elegida, () => { filtro.cat = c; filtro.sub = ""; });
    const titulo = el("summary", { className: "menu-item" + (elegida ? " on" : "") }, c);
    const panel = el("div", { className: "drop-panel" },
      opcion(`Todo ${c}`, elegida && !filtro.sub, () => { filtro.cat = c; filtro.sub = ""; }),
      ...subs.map((s) => opcion(s, elegida && filtro.sub === s, () => { filtro.cat = c; filtro.sub = s; })));
    return el("details", { className: "drop" }, titulo, panel);
  }), ...enlacesInfo("link-info"), el("details", { className: "drop mas" },
    el("summary", { className: "menu-item" }, "Más"), el("div", { className: "drop-panel" }, ...enlacesInfo(""))));
}

// Opción A (?menu=a o menu: "a" en config.js): un botón "Categorías" abre un panel grande con
// categorías, subcategorías de la que se señala y una foto. En el celular baja como acordeón.
const MENU_A = new URLSearchParams(location.search).get("menu") === "a" || cfg.menu === "a";
let megaActiva = null; // categoría señalada en el panel
const conHover = () => matchMedia("(hover: hover) and (min-width: 720px)").matches;
function elegirCat(c, sub = "") { filtro.cat = c; filtro.sub = sub; cerrarMenu(); verCatalogo(); irA(1); }

function pintarMega() {
  const cats = categorias();
  if (megaActiva === null) megaActiva = filtro.cat !== "Todo" ? filtro.cat : cats.find((c) => subcategorias(c).length) || cats[0];
  const panel = el("div", { className: "mega-panel" });
  llenarMega(panel, cats);
  const titulo = filtro.cat === "Todo" ? "Categorías" : filtro.cat + (filtro.sub ? ` · ${filtro.sub}` : "");
  $("#menu").replaceChildren(
    el("details", { className: "drop mega" }, el("summary", { className: "menu-item" + (filtro.cat !== "Todo" ? " on" : "") },
      el("span", { className: "mega-ico", ariaHidden: "true" }), titulo), panel),
    el("span", { className: "mega-hueco" }), ...enlacesInfo("link-info-a"));
}

function llenarMega(panel, cats) {
  const n = (c) => productos.filter((p) => p.categoria === c).length;
  const subs = subcategorias(megaActiva);
  const chipsSub = (clase) => el("div", { className: clase },
    opcionA(`Todo ${megaActiva}`, filtro.cat === megaActiva && !filtro.sub, () => elegirCat(megaActiva)),
    ...subs.map((s) => opcionA(s, filtro.cat === megaActiva && filtro.sub === s, () => elegirCat(megaActiva, s))));
  const fila = (c) => {
    const tiene = subcategorias(c).length > 0, activa = c === megaActiva;
    const b = el("button", { className: "mega-cat" + (activa ? " activa" : "") + (esEspecial(c) ? " especial" : ""), type: "button", ariaPressed: String(filtro.cat === c),
      ariaExpanded: tiene ? String(activa) : null,
      onclick: () => { if (!tiene || conHover()) return elegirCat(c); megaActiva = activa ? "" : c; llenarMega(panel, cats); [...panel.querySelectorAll(".mega-cat")].find((x) => x.dataset.cat === c)?.focus(); },
      onmouseenter: () => conHover() && marcar(c), onfocus: () => conHover() && marcar(c) },
      c, el("small", { textContent: n(c) + (tiene ? " ›" : "") }));
    b.dataset.cat = c;
    return activa && tiene ? [b, chipsSub("mega-subs-cel")] : [b];
  };
  const marcar = (c) => {
    if (c === megaActiva) return;
    megaActiva = c;
    panel.querySelectorAll(".mega-cat").forEach((b) => b.classList.toggle("activa", b.dataset.cat === c));
    panel.querySelector(".mega-lado").replaceWith(lado());
  };
  const lado = () => {
    const subsAhora = subcategorias(megaActiva);
    const dest = productos.find((p) => p.categoria === megaActiva && p.portada && p.foto) || productos.find((p) => p.categoria === megaActiva && p.foto);
    return el("div", { className: "mega-lado" },
      el("div", { className: "mega-subs" },
        el("p", { className: "mega-titulo", textContent: subsAhora.length ? `${megaActiva} por personaje` : megaActiva }),
        subsAhora.length ? el("div", { className: "mega-subs-grid" }, ...subsAhora.map((s) =>
          opcionA(s, filtro.cat === megaActiva && filtro.sub === s, () => elegirCat(megaActiva, s))))
          : el("p", { className: "mega-n", textContent: `${n(megaActiva)} productos` }),
        el("button", { className: "mega-todo", type: "button", textContent: `Ver todo ${megaActiva} ›`, onclick: () => elegirCat(megaActiva) })),
      dest ? el("button", { className: "mega-foto", type: "button", onclick: () => { cerrarMenu(); abrirDetalle(dest); } },
        el("img", { src: dest.foto, alt: "", loading: "lazy", referrerPolicy: "no-referrer" }),
        el("span", {}, dest.nombre, el("small", { textContent: [dest.categoria, dest.subcategoria].filter(Boolean).join(" · ") }))) : "");
  };
  panel.replaceChildren(
    el("div", { className: "mega-cats" },
      el("button", { className: "mega-cat", type: "button", ariaPressed: String(filtro.cat === "Todo"), onclick: () => elegirCat("Todo") },
        "Todo el catálogo", el("small", { textContent: productos.length })),
      ...cats.flatMap(fila)),
    lado(),
    el("div", { className: "mega-info" }, ...enlacesInfo("")));
}
const opcionA = (texto, activo, elegir) => el("button", { className: "mega-sub", type: "button", textContent: texto, ariaPressed: String(activo), onclick: elegir });

// Galería, Nosotros y Preguntas son pantallas aparte (#galeria, etc.); sin # se ve el catálogo.
// En pantallas chicas sus botones van dentro de "Más".
const INFO = [["#eventos", "Eventos"], ["#galeria", "Galería"], ["#nosotros", "Nosotros"], ["#preguntas", "Preguntas frecuentes"]];
const enlacesInfo = (clase) => INFO.map(([href, texto]) =>
  el("a", { className: `menu-item ${clase}`, href, textContent: clase && href === "#preguntas" ? "Preguntas" : texto, ariaCurrent: location.hash === href ? "page" : null, onclick: cerrarMenu }));

const CUENTA = ["#mis-pedidos", "#historial", "#mis-datos"]; // pantallas de la cuenta (menú del usuario)
const VISTAS = [...INFO.map(([h]) => h), ...CUENTA];
function mostrarVista() {
  const vista = VISTAS.includes(location.hash) ? location.hash.slice(1) : "";
  $("#hero").hidden = $("#catalogo").hidden = !!vista;
  $("#opiniones").hidden = !!vista || !resenas.length;
  $("#proximo").hidden = !!vista || !proximos.length;
  for (const h of VISTAS) $(h).hidden = h.slice(1) !== vista;
  vista ? (document.body.dataset.vista = vista) : delete document.body.dataset.vista;
  pintarFiltros();
  scrollTo(0, 0);
  cargarMapas();
}
// El mapa se carga recién cuando su pantalla está visible: cargado oculto, Google lo dibuja chiquito (iPhone).
function cargarMapas() {
  if (location.hash === "#eventos") requestAnimationFrame(() =>
    document.querySelectorAll("iframe[data-src]:not([src])").forEach((f) => { f.src = f.dataset.src; }));
}
function mapaDiferido(ev) {
  const f = el("iframe", { className: "evento-mapa", title: `Mapa: ${ev.lugar}`, referrerPolicy: "no-referrer-when-downgrade" });
  f.dataset.src = mapaUrl(ev);
  return f;
}

function verCatalogo() {
  if (location.hash) history.pushState(null, "", location.pathname + location.search);
  mostrarVista();
}
addEventListener("hashchange", mostrarVista);
addEventListener("popstate", mostrarVista);

document.addEventListener("click", (e) => { if (e.target.isConnected && !e.target.closest("#menu details")) cerrarMenu(); }); // isConnected: el panel A se repinta al tocar
document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarMenu(); });
$("#menu").addEventListener("toggle", (e) => { // una sola abierta a la vez
  if (e.target.open) document.querySelectorAll("#menu details[open]").forEach((d) => d !== e.target && d.removeAttribute("open"));
}, true);

function visibles() {
  const q = normalizar(filtro.q.trim());
  const lista = productos.filter((p) =>
    (filtro.cat === "Todo" || p.categoria === filtro.cat) &&
    (!filtro.sub || p.subcategoria === filtro.sub) &&
    (!filtro.fav || favs.has(p.id)) &&
    (!q || normalizar(`${p.nombre} ${p.categoria} ${p.subcategoria}`).includes(q)));
  const precio = (p) => p.precio || Infinity; // "Consultar" va al final
  if (filtro.orden === "menor") lista.sort((a, b) => precio(a) - precio(b));
  if (filtro.orden === "mayor") lista.sort((a, b) => (b.precio || -1) - (a.precio || -1));
  if (filtro.orden === "az") lista.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  if (filtro.orden === "za") lista.sort((a, b) => b.nombre.localeCompare(a.nombre, "es"));
  if (!filtro.orden || filtro.orden === "oferta") { const puesto = (p) => populares.get(p.id) ?? Infinity; lista.sort((a, b) => puesto(a) - puesto(b)); }
  if (filtro.orden === "oferta") lista.sort((a, b) => !!quedanEnOferta(b) - !!quedanEnOferta(a)); // en descuento primero; el resto sigue por Popular
  return lista;
}

// Filtros activos como etiquetas con ×, arriba de la grilla (se ven aunque no haya resultados).
function pintarActivos() {
  const chip = (texto, quitar) => el("button", { className: "chip", type: "button", ariaLabel: `Quitar filtro ${texto}`, onclick: () => { quitar(); irA(1); } }, texto, el("span", { ariaHidden: "true", textContent: " ×" }));
  const chips = [
    filtro.cat !== "Todo" && chip([filtro.cat, filtro.sub].filter(Boolean).join(" · "), () => { filtro.cat = "Todo"; filtro.sub = ""; }),
    filtro.q.trim() && chip(`"${filtro.q.trim()}"`, () => { filtro.q = $("#buscar").value = ""; }),
    filtro.fav && chip("Favoritos", () => { filtro.fav = false; }),
  ].filter(Boolean);
  $("#activos").replaceChildren(...chips);
  $("#activos").hidden = !chips.length;
  $("#buscar-borrar").hidden = !filtro.q;
  $("#solo-fav").ariaPressed = String(filtro.fav);
  $("#solo-fav").textContent = `♥ Favoritos${favs.size ? ` (${favs.size})` : ""}`;
}

function foto(p) {
  return p.foto
    ? el("img", { src: p.foto, alt: p.nombre, loading: "lazy", referrerPolicy: "no-referrer",
        onerror() { this.replaceWith(el("div", { className: "nofoto", textContent: "3D" })); } })
    : el("div", { className: "nofoto", textContent: "3D" });
}

// "Agregar" y, una vez en el pedido, el selector − n +. Igual en la tarjeta, la ficha y el carrito.
// data-foco permite devolver el foco al mismo botón después de repintar.
function control(p, pre = "") {
  const cant = carrito.get(p.id) || 0;
  const mas = (e) => { volar(e.currentTarget.closest(".card")?.querySelector(".foto img")); cambiar(p.id, 1); };
  if (!cant) return el("button", { className: "add", type: "button", textContent: "Agregar", ariaLabel: `Agregar ${p.nombre} al pedido`, onclick: mas, dataset: { foco: `${pre}${p.id}:add` } });
  return el("span", { className: "qty" },
    el("button", { type: "button", textContent: "−", ariaLabel: `Quitar uno de ${p.nombre}`, onclick: () => cambiar(p.id, -1), dataset: { foco: `${pre}${p.id}:-` } }),
    el("output", { textContent: cant, ariaLabel: `${cant} en el pedido` }),
    el("button", { type: "button", textContent: "+", ariaLabel: `Sumar uno de ${p.nombre}`, disabled: cant >= MAX, onclick: mas, dataset: { foco: `${pre}${p.id}:+` } }));
}

const precioTexto = (p) => (p.precio ? pesos(p.precio) : "Consultar");
// Oferta (V1.34): precio de antes tachado y cuántas unidades quedan con descuento.
const precioNodos = (p) => (quedanEnOferta(p) ? [el("s", { className: "antes" }, el("span", { className: "sr", textContent: "Antes " }), pesos(p.precio)), " ",
  el("span", { className: "sr", textContent: "Ahora " }), pesos(p.oferta.precio)] : [precioTexto(p)]);
const etiquetaOferta = (p, corto) => { const n = quedanEnOferta(p); return n ? el("span", { className: "card-oferta", textContent: corto ? `${n} con descuento` : n === 1 ? "Queda 1 con descuento" : `Quedan ${n} con descuento` }) : ""; };
const waConsulta = (p) => waLink(`¡Hola, Aukan3D! Quiero consultar por: ${p.nombre}`);

// Reseñas de clientes (llegan con /api/tienda): estrellas por producto, en el detalle y en el inicio.
const coma = (n) => n.toLocaleString("es-UY", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const estrellasDe = (n) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));
function resumenResenas(lista) {
  return lista.length ? { n: lista.length, prom: lista.reduce((t, r) => t + r.estrellas, 0) / lista.length } : null;
}
const resenasDe = (p) => resenas.filter((r) => r.productos.includes(String(p.id)));
// Primero las que tienen comentario y más estrellas; entre iguales, la más nueva.
const mejores = (lista, n) => [...lista].sort((a, b) => !!b.comentario - !!a.comentario || b.estrellas - a.estrellas || b.fecha.localeCompare(a.fecha)).slice(0, n);
const mesAnio = (f) => new Date(f + "T12:00").toLocaleDateString("es-UY", { month: "long", year: "numeric" });
function tarjetaOpinion(r, conProducto) {
  const nombres = conProducto ? r.productos.map((id) => productos.find((p) => String(p.id) === id)?.nombre).filter(Boolean).slice(0, 2) : [];
  return el("figure", { className: "opinion" },
    el("span", { className: "estrellas", role: "img", ariaLabel: `${r.estrellas} de 5 estrellas`, textContent: estrellasDe(r.estrellas) }),
    r.comentario ? el("blockquote", { textContent: r.comentario }) : "",
    el("figcaption", { textContent: [r.nombre || "Cliente", nombres.join(", "), mesAnio(r.fecha)].filter(Boolean).join(" · ") }));
}
function pintarOpiniones() {
  const t = resumenResenas(resenas);
  $("#opiniones").hidden = !t || !!document.body.dataset.vista;
  if (!t) return;
  $("#opiniones-resumen").replaceChildren(el("span", { className: "estrellas", role: "img", ariaLabel: `${coma(t.prom)} de 5 estrellas`, textContent: estrellasDe(t.prom) }),
    ` ${coma(t.prom)} de 5 · ${t.n} ${t.n === 1 ? "reseña" : "reseñas"} de compras entregadas`);
  $("#opiniones-lista").replaceChildren(...mejores(resenas.filter((r) => r.comentario), 6).map((r) => tarjetaOpinion(r, true)));
}
function pintarResenasDetalle(p) {
  const lista = resenasDe(p), t = resumenResenas(lista);
  $("#detalle-resenas").hidden = !t;
  if (!t) return;
  $("#detalle-resenas").replaceChildren(
    el("p", { className: "detalle-resenas-cab" }, el("span", { className: "estrellas", role: "img", ariaLabel: `${coma(t.prom)} de 5 estrellas`, textContent: estrellasDe(t.prom) }),
      ` ${coma(t.prom)} · ${t.n} ${t.n === 1 ? "reseña" : "reseñas"}`),
    ...mejores(lista.filter((r) => r.comentario), 3).map((r) => tarjetaOpinion(r, false)));
}

function tarjeta(p) {
  const fav = favs.has(p.id);
  return el("article", { className: "card" },
    el("button", { className: "foto", type: "button", ariaLabel: `Ver ${p.nombre}`, onclick: () => abrirDetalle(p) }, foto(p),
      p.fotos.length > 1 ? el("span", { className: "n-fotos", textContent: `${p.fotos.length} fotos` }) : ""),
    el("button", { className: "fav", type: "button", textContent: fav ? "♥" : "♡", ariaPressed: String(fav), ariaLabel: `Guardar ${p.nombre} en favoritos`,
      dataset: { foco: `f${p.id}:fav` }, onclick: () => { fav ? favs.delete(p.id) : favs.add(p.id); escribir("aukan_favoritos", [...favs]); conFoco(pintar); } }),
    el("div", { className: "info" },
      el("span", { className: "sub", textContent: p.subcategoria || p.categoria }),
      el("h3", { textContent: p.nombre }),
      listos.has(p.id) ? el("span", { className: "card-listo", textContent: "Listo para entregar" }) : "",
      etiquetaOferta(p, true), // corto: en la tarjeta del celular no entra la frase entera
      (() => { const t = resumenResenas(resenasDe(p)); return t ? el("span", { className: "card-estrellas", ariaLabel: `${coma(t.prom)} de 5 estrellas, ${t.n} ${t.n === 1 ? "reseña" : "reseñas"}`, textContent: `★ ${coma(t.prom)} (${t.n})` }) : ""; })(),
      el("div", { className: "row" },
        el("strong", { className: "precio" }, ...precioNodos(p)),
        p.precio ? control(p) : botonPedir(p, "Pedir"))));
}

// Entrega inmediata (hay stock hecho) o a pedido con "Avisame".
function pintarPlazo(p) {
  const listo = listos.has(p.id);
  $("#detalle-plazo").hidden = !p.precio;
  $("#detalle-plazo").textContent = listo ? "Listo para entregar · ya lo tenemos hecho" : "Se imprime a pedido · listo en 3 o más días hábiles";
  $("#detalle-plazo").classList.toggle("listo", listo);
  $("#avisame").hidden = listo || !cfg.pedidosUrl;
}
function abrirDetalle(p) {
  enDetalle = p;
  unaVez("p:" + p.id, { tipo: "producto", id: p.id });
  $("#detalle-foto").replaceChildren(...carrusel(p));
  $("#detalle-sub").textContent = [p.categoria, p.subcategoria].filter(Boolean).join(" · ");
  $("#detalle-nombre").textContent = p.nombre;
  $("#detalle-precio").replaceChildren(...precioNodos(p), etiquetaOferta(p));
  $("#detalle-datos").textContent = [p.tamano, p.material].filter(Boolean).join(" · ");
  $("#detalle-ficha").hidden = !p.ficha?.length; $("#detalle-ficha").open = false;
  $("#detalle-ficha-lista").replaceChildren(...(p.ficha || []).map((t) => el("li", { textContent: t })));
  pintarPlazo(p);
  $("#avisame").open = false; $("#avisame-msj").textContent = "";
  const yo = sesion(), fa = $("#f-avisame");
  fa.hidden = false; fa.nombre.value = yo?.nombre || ""; fa.whatsapp.value = yo?.whatsapp || "";
  pintarResenasDetalle(p);
  pintarDetalle();
  $("#detalle").showModal();
}

// Carrusel con scroll-snap: se desliza con el dedo; flechas y puntos para PC.
// Animación de "enviar al carrito": la foto vuela hasta el botón del carrito y los perros
// del inicio levantan la cabeza mientras viaja. Sin movimiento si el sistema lo pide.
function volar(img) {
  const destino = $("#ver-carrito"), perros = $(".mascotas");
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const latido = () => destino.animate([{ transform: "scale(1)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }], { duration: 350 });
  if (quieto || !img?.complete || !img.naturalWidth) return latido();
  const a = img.getBoundingClientRect(), b = destino.getBoundingClientRect();
  const clon = el("img", { src: img.src, alt: "", className: "volando" });
  Object.assign(clon.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
  document.body.append(clon);
  perros.classList.add("miran");
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  clon.animate([
    { transform: "translate(0, 0) scale(1)", opacity: 1, borderRadius: "16px" },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 80}px) scale(.5)`, opacity: 1, borderRadius: "50%", offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: .6, borderRadius: "50%" },
  ], { duration: 750, easing: "cubic-bezier(.5,0,.6,1)" }).finished.then(() => {
    clon.remove();
    latido();
    setTimeout(() => perros.classList.remove("miran"), 250);
  });
}

function carrusel(p) {
  const fotos = p.fotos.length ? p.fotos : [""];
  const pista = el("div", { className: "carrusel" }, ...fotos.map((f) => foto({ ...p, foto: f })));
  if (fotos.length < 2) return [pista];
  const ir = (d) => pista.scrollBy({ left: d * pista.clientWidth, behavior: "smooth" });
  const puntos = el("div", { className: "puntos" }, ...fotos.map((_, i) =>
    el("button", { type: "button", ariaLabel: `Foto ${i + 1}`, onclick: () => pista.scrollTo({ left: i * pista.clientWidth, behavior: "smooth" }) })));
  const marcar = () => {
    const i = Math.round(pista.scrollLeft / pista.clientWidth);
    [...puntos.children].forEach((b, k) => { b.ariaCurrent = k === i ? "true" : null; });
  };
  pista.addEventListener("scroll", marcar, { passive: true });
  requestAnimationFrame(marcar);
  return [pista,
    el("button", { className: "car-btn ant", type: "button", ariaLabel: "Foto anterior", textContent: "‹", onclick: () => ir(-1) }),
    el("button", { className: "car-btn sig", type: "button", ariaLabel: "Foto siguiente", textContent: "›", onclick: () => ir(1) }),
    puntos];
}

function pintarDetalle() {
  if (!enDetalle) return;
  $("#detalle-control").replaceChildren(enDetalle.precio ? control(enDetalle, "d") : botonPedir(enDetalle, "Pedir a medida"));
}

// Productos sin precio (Ideas personalizadas, V1.32): "Pedir" abre una solicitud que llega al panel sin pago;
// el precio se arregla por WhatsApp y se carga en el pedido. No pasan por el carrito, así no se mezclan con lo que se paga ya.
// Sin servidor queda el WhatsApp de siempre.
const botonPedir = (p, texto) => cfg.pedidosUrl
  ? el("button", { className: "add", type: "button", textContent: texto, ariaLabel: `Pedir ${p.nombre}`, onclick: () => abrirSolicitud(p) })
  : el("a", { className: "add", href: waConsulta(p), target: "_blank", rel: "noopener", textContent: "Consultar" });
let pidiendo = null;
function abrirSolicitud(p) {
  pidiendo = p;
  const f = $("#f-solicitud"), yo = sesion();
  f.reset(); f.nombre.value = yo?.nombre || ""; f.whatsapp.value = yo?.whatsapp || "";
  $("#solicitud-titulo").textContent = p.nombre;
  $("#solicitud-alta").hidden = false; $("#solicitud-listo").hidden = true; $("#solicitud-error").textContent = "";
  $("#solicitud").showModal();
}
$("#solicitud-cerrar").addEventListener("click", () => $("#solicitud").close());
$("#f-solicitud").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, b = $("#solicitud-enviar"), err = $("#solicitud-error");
  if (!f.reportValidity() || !pidiendo) return;
  const d = Object.fromEntries(new FormData(f));
  b.disabled = true; b.textContent = "Enviando…"; err.textContent = "";
  let r = {};
  try {
    r = await (await fetch(cfg.pedidosUrl, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ presupuesto: true,
      cliente: { nombre: d.nombre, whatsapp: d.whatsapp, comentario: d.comentario, web: d.web, entrega: "A coordinar" }, items: [{ id: pidiendo.id, cant: d.cant }], cuenta: sesion()?.token }) })).json();
  } catch { /* sin conexión */ }
  b.disabled = false; b.textContent = "Enviar solicitud";
  if (!r.ok) { err.textContent = r.error === "limite" ? "Mandaste varias seguidas. Esperá unos minutos y probá de nuevo." : r.error === "datos" ? "Revisá tu nombre y tu WhatsApp." : "No pudimos enviarla. Probá de nuevo o escribinos por WhatsApp."; return; }
  $("#solicitud-alta").hidden = true; $("#solicitud-listo").hidden = false;
  $("#solicitud-estado").textContent = `¡Listo! Recibimos tu solicitud N° ${r.numero}. Te escribimos al ${d.whatsapp} con el precio.`;
  $("#solicitud-wa").href = waLink(`¡Hola! Te mando la referencia para mi solicitud N° ${r.numero} (${pidiendo.nombre}).`);
});

// 1 … 4 5 6 … 17: primera, última y las vecinas de la actual.
function numerosPagina(actual, total) {
  const nums = [...new Set([1, actual - 1, actual, actual + 1, total])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  return nums.flatMap((n, i) => (i && n - nums[i - 1] > 1 ? ["…", n] : [n]));
}

function irA(n) {
  pagina = n;
  pintar();
  const y = $("main").getBoundingClientRect().top + scrollY - $(".top").offsetHeight;
  scrollTo({ top: y, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function pintarPaginas(total) {
  const nav = $("#paginas");
  nav.hidden = total <= 1;
  if (nav.hidden) return nav.replaceChildren();
  const boton = (texto, n, extra = {}) => el("button", { type: "button", className: "pag", textContent: texto, onclick: () => irA(n), ...extra });
  nav.replaceChildren(
    boton("‹", pagina - 1, { disabled: pagina === 1, ariaLabel: "Página anterior" }),
    ...numerosPagina(pagina, total).map((n) => n === "…"
      ? el("span", { className: "pag-gap", textContent: "…" })
      : boton(String(n), n, { ariaCurrent: n === pagina ? "page" : null, ariaLabel: `Página ${n}` })),
    boton("›", pagina + 1, { disabled: pagina === total, ariaLabel: "Página siguiente" }));
}

function pintar() {
  pintarFiltros();
  pintarActivos();
  const lista = visibles();
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  pagina = Math.min(pagina, paginas);
  const desde = (pagina - 1) * porPagina;
  $("#estado").textContent = lista.length ? "" : "No encontramos productos con esa búsqueda.";
  $("#lista-barra").hidden = !lista.length;
  const hasta = Math.min(desde + porPagina, lista.length);
  $("#conteo").textContent = `${desde + 1}${hasta > desde + 1 ? "–" + hasta : ""} de ${lista.length} productos`;
  $("#por-pagina").value = String(porPagina);
  $("#grilla").replaceChildren(...lista.slice(desde, desde + porPagina).map(tarjeta));
  $("#grilla").querySelectorAll(".foto img").forEach((im, i) => { if (i < 4) { im.loading = "eager"; if (!i) im.fetchPriority = "high"; } }); // las primeras se ven al abrir
  if (!lista.length && $("#activos").hidden === false) $("#estado").append(" ", el("button", { className: "link-btn", type: "button", textContent: "Quitar filtros", onclick: () => { Object.assign(filtro, { cat: "Todo", sub: "", q: "", fav: false }); $("#buscar").value = ""; irA(1); } }));
  // Sin resultados: lo que no está se puede imprimir a pedido (Ideas personalizadas o WhatsApp).
  if (!lista.length) $("#estado").append(" ", el("a", { className: "link-btn", href: waLink(`¡Hola! Busqué "${filtro.q || ""}" en la tienda y no lo encontré. ¿Lo pueden imprimir?`),
    target: "_blank", rel: "noopener", textContent: "¿No está? Lo imprimimos a pedido", onclick: irAIdeas }));
  pintarPaginas(paginas);
  pintarCarrito();
}

// Un renglón por precio: si parte va en oferta, el mismo producto sale en dos (el servidor recalcula igual).
function itemsCarrito() {
  return [...carrito].flatMap(([id, cant]) => { const p = productos.find((x) => x.id === id);
    return lineasOferta(p, cant).map((l) => ({ ...p, ...l, oferta: !!l.oferta, nombre: l.oferta ? p.nombre + " (oferta)" : p.nombre })); }); // oferta: sí/no del renglón (p.oferta es el objeto del catálogo)
}

const sumar = (items) => items.reduce((s, i) => s + i.precio * i.cant, 0);
// Código de descuento: lo valida el servidor (/api/cupon) y lo vuelve a aplicar al hacer el pedido (misma cuenta que acá).
let cupon = null; // { codigo, tipo: "%" | "$", valor, acumula }
// Sin "acumula" (V1.73) el código no se suma a las unidades en oferta: descuenta solo lo que va a precio normal (igual que el servidor).
const descuentoCupon = (items) => { if (!cupon) return 0; const suma = sumar(items.filter((i) => cupon.acumula || !i.oferta));
  return Math.min(cupon.tipo === "%" ? Math.round((suma * cupon.valor) / 100) : cupon.valor, suma); };
const usarCupon = (c) => { cupon = { codigo: c.codigo, tipo: c.tipo, valor: c.valor, acumula: !!c.acumula }; };
const MOTIVO_CUPON = { "no-existe": "Ese código no existe.", vencido: "Ese código ya venció.", agotado: "Ese código ya se usó todas las veces posibles.", limite: "Probaste muchas veces. Esperá unos minutos." };
async function aplicarCupon() {
  const c = $("#cupon-c").value.trim().toUpperCase(), msj = $("#cupon-msj");
  if (!c) return;
  msj.className = "cupon-msj"; msj.textContent = "Revisando…";
  let r = {};
  try { r = await (await fetch(cfg.pedidosUrl.replace("/api/pedidos", "/api/cupon") + (cfg.pedidosUrl.includes("?") ? "&" : "?") + "c=" + encodeURIComponent(c))).json(); } catch { /* sin conexión */ }
  if (!r.ok) { msj.className = "cupon-msj mal"; msj.textContent = MOTIVO_CUPON[r.error] || "No pudimos revisar el código. Probá de nuevo."; return; }
  usarCupon(r);
  msj.textContent = ""; $("#cupon").open = false;
  pintarCarrito();
}
function quitarCupon(texto = "") {
  cupon = null;
  $("#cupon-msj").className = "cupon-msj mal"; $("#cupon-msj").textContent = texto;
  if (texto) $("#cupon").open = true;
  pintarCarrito();
}

// Ventana del cupón que se promociona en el panel (V1.72): una vez por visita; si lo usa, sigue aplicado al recargar.
function ofrecerPromo(p) {
  let visto = "";
  try { visto = sessionStorage.getItem("aukan_promo") || ""; } catch { /* sin almacenamiento */ }
  if (visto === "usado:" + p.codigo) { if (!cupon) { usarCupon(p); pintarCarrito(); } return; }
  if (visto || cupon) return;
  const d = $("#promo");
  $("#promo-valor").textContent = p.tipo === "%" ? `${p.valor}\u00a0%` : pesos(p.valor);
  $("#promo-codigo").textContent = p.codigo;
  $("#promo-vence").textContent = [p.vence ? `Vale hasta el ${new Date(p.vence + "T12:00").toLocaleDateString("es-UY", { day: "numeric", month: "long" })}.` : "",
    p.acumula ? "" : "No se suma a los productos que ya están en oferta."].filter(Boolean).join(" ");
  d.onclose = () => {
    const usar = d.returnValue === "usar";
    try { sessionStorage.setItem("aukan_promo", usar ? "usado:" + p.codigo : "visto"); } catch { /* sin almacenamiento */ }
    if (!usar) return;
    usarCupon(p); // el servidor lo vuelve a validar al hacer el pedido
    pintarCarrito();
    avisar(`Listo: el descuento ${p.codigo} ya está en tu carrito.`);
  };
  // Un rato después de entrar, y nunca encima de otra ventana (vuelta de Mercado Pago, un producto abierto).
  setTimeout(() => { if (!document.querySelector("dialog[open]") && !cupon) { d.returnValue = ""; d.showModal(); } }, 1500);
}

function cambiar(id, d) {
  const antes = carrito.get(id) || 0, n = Math.min(MAX, antes + d);
  n > 0 ? carrito.set(id, n) : carrito.delete(id);
  guardarCarrito();
  conFoco(() => { pintar(); pintarDetalle(); });
  const p = productos.find((x) => x.id === id);
  if (!n && antes) avisar(`Quitaste ${p.nombre}`, () => cambiar(id, antes));
  else if (n > antes) $("#anuncio").textContent = `Agregado: ${p.nombre} (${n})`;
}

// Repinta y devuelve el foco al mismo botón (o a otro del mismo producto) para no perderlo con el teclado.
function conFoco(repintar) {
  const k = document.activeElement?.dataset?.foco;
  repintar();
  if (!k) return;
  const [pre] = k.split(":"), q = (sel) => document.querySelector(`[data-foco${sel}]`);
  (q(`="${CSS.escape(k.replace(":add", ":+"))}"`) || q(`="${CSS.escape(k)}"`) || q(`^="${CSS.escape(pre)}:"`))?.focus();
}

// Aviso abajo con "Deshacer" (5 s).
let avisoT;
function avisar(texto, deshacer) {
  clearTimeout(avisoT);
  $("#aviso-txt").textContent = texto;
  $("#aviso-btn").hidden = !deshacer;
  $("#aviso-btn").onclick = () => { $("#aviso").hidden = true; deshacer(); };
  $("#aviso").hidden = false;
  avisoT = setTimeout(() => { $("#aviso").hidden = true; }, 5000);
}

function pintarCarrito() {
  const items = itemsCarrito();
  const n = items.reduce((s, i) => s + i.cant, 0);
  const bruto = sumar(items), desc = descuentoCupon(items), suma = bruto - desc, total = pesos(suma);
  $("#cupon").hidden = !cfg.pedidosUrl || !n || !!cupon;
  $("#cupon-linea").hidden = !cupon || !n;
  if (cupon) { $("#cupon-txt").textContent = `Descuento ${cupon.codigo}` + (cupon.tipo === "%" ? ` (${cupon.valor}\u00a0%)` : ""); $("#cupon-monto").textContent = "−" + pesos(desc); }
  // Por qué el código descuenta menos (o nada): los productos en oferta ya tienen su descuento.
  const sinSumar = !!cupon && !cupon.acumula && items.some((i) => i.oferta);
  $("#cupon-nota").hidden = !sinSumar || !n;
  $("#cupon-nota").textContent = !sinSumar ? "" : items.every((i) => i.oferta) ? "Este código no se suma a las ofertas, y todo tu pedido ya tiene descuento."
    : "Este código no se suma a las ofertas: descuenta solo los productos a precio normal.";
  $("#cart-count").textContent = n;
  $("#total").textContent = total;
  $("#barra").hidden = !n;
  $("#barra-cant").textContent = n === 1 ? "1 producto" : `${n} productos`;
  $("#barra-total").textContent = total;
  $("#plazo").textContent = suma ? `Se imprime a pedido: listo en 3 o más días hábiles · Seña 50 %: ${pesos(montoSena(suma))}` : "";
  $("#monto-sena").textContent = suma ? `(${pesos(montoSena(suma))})` : "";
  $("#monto-todo").textContent = suma ? `(${total})` : "";
  $("#enviar").disabled = !n;
  $("#carrito").classList.toggle("vacio", !n); // vacío: sin formulario, solo la invitación a elegir (V1.45)
  $("#items").replaceChildren(...(items.length ? [...carrito.keys()].map((id) => {
    const ls = items.filter((i) => i.id === id), of = ls.find((i) => i.oferta), p = productos.find((x) => x.id === id);
    return el("li", {},
      el("span", { className: "nombre" }, p.nombre, of ? el("small", { className: "nota-oferta", textContent: ls.length > 1 ? `${of.cant} con descuento` : "Con descuento" }) : ""),
      control(p, "c"),
      el("strong", { textContent: pesos(sumar(ls)) }));
  })
    : [el("li", { className: "vacio" }, "Todavía no agregaste productos.",
      el("button", { className: "primary ver-catalogo", type: "button", textContent: "Ver el catálogo", onclick: () => { $("#carrito").close(); if (VISTAS.includes(location.hash)) location.hash = ""; } }))]));
}

async function enviar(ev) {
  ev.preventDefault();
  const form = ev.target;
  const cliente = Object.fromEntries(new FormData(form));
  // Agencia: dirección y departamento. Retiro: el shopping elegido. Los campos ocultos van deshabilitados y no llegan.
  const agencia = cliente.entrega === "Envío por agencia";
  cliente.envio = [cliente.envio_dir, cliente.envio_depto, cliente.retiro_punto].filter(Boolean).join(", ");
  delete cliente.envio_dir; delete cliente.envio_depto; delete cliente.retiro_punto;
  const items = itemsCarrito(), sena = cliente.modo !== "total";
  const desc = descuentoCupon(items), suma = sumar(items) - desc;
  const conDescuento = (d) => (d > 0 ? [...items, { id: "descuento", nombre: `Descuento ${cupon.codigo}`, precio: -d, cant: 1 }] : items);
  const perfil = sesion();
  const direccion = (agencia && cliente.envio) || [...new Set([perfil?.direccion, perfil?.barrio, perfil?.ciudad, perfil?.departamento].filter(Boolean))].join(", ");
  // El pedido guarda sus propios datos (cliente y dirección): el comprobante no mezcla con otra cuenta.
  const registro = (numero, total = suma) => { ultimoPedido = guardarPedido({ numero, total, sena, entrega: cliente.entrega + (!agencia && cliente.envio ? " · " + cliente.envio : ""), direccion,
    cliente: { nombre: cliente.nombre, whatsapp: cliente.whatsapp, email: cliente.email },
    items: conDescuento(desc).map(({ id, nombre, precio, cant }) => ({ id, nombre, precio, cant })) }); };
  const texto = resumenPedido(conDescuento(desc), cliente);
  if (!cfg.pedidosUrl) { // sin servidor: el pedido llega solo si el cliente manda el WhatsApp
    registro();
    const msj = `${texto}\nPedido N° ${ultimoPedido.numero}`;
    const abierto = window.open(waLink(msj), "_blank");
    return mostrarPago({ texto: msj, sena, recibido: false, bloqueado: !abierto, total: suma });
  }
  $("#enviar").disabled = true;
  $("#enviar-txt").textContent = "Enviando…";
  let r = {};
  try {
    // text/plain evita el preflight CORS que Apps Script no responde.
    const res = await fetch(cfg.pedidosUrl, { method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ cliente, items: items.map((i) => ({ id: i.id, cant: i.cant })), ...(cupon ? { cupon: cupon.codigo } : {}), cuenta: sesion()?.token }) });
    r = await res.json();
  } catch { /* sin respuesta: queda el WhatsApp */ }
  $("#enviar-txt").textContent = TEXTO_ENVIAR;
  $("#enviar").disabled = false;
  if (r.error === "cupon") return quitarCupon((MOTIVO_CUPON[r.motivo] || "El código ya no vale.") + " Lo sacamos del pedido: revisá el total y volvé a enviarlo.");
  // Los montos del servidor mandan; si falló, los calculamos acá y el pedido sale por WhatsApp.
  registro(r.ok ? r.numero : undefined, r.ok ? r.total : suma);
  const pago = r.ok && /^https:\/\/([\w-]+\.)*mercadopago\.com(\.[a-z]{2})?\//.test(r.pago || "") ? r.pago : "";
  if (pago) escribir(CLAVE_SIN_PAGAR, { numero: String(r.numero), whatsapp: cliente.whatsapp });
  mostrarPago({ pago, sena, recibido: !!r.ok, total: r.ok ? r.total : suma, aPagar: r.ok ? r.aPagar : undefined,
    texto: `${texto}\nPedido N° ${ultimoPedido.numero}` + (pago ? `\nLink de pago: ${pago}` : "") });
  if (r.ok) terminar(form); // ya está en la planilla; si falló, el carrito queda hasta que lo manden
}

let ultimoPedido = null;
// V2.06: pedido con link de Mercado Pago que todavía no se pagó. Si el cliente vuelve a la tienda sin pagar (cierra la ventana
// del pago, vuelve atrás desde Mercado Pago o el pago no se completa), el servidor devuelve sus unidades en oferta y el
// catálogo se vuelve a leer, así el descuento sigue a la vista. El pedido no se borra: si igual lo paga, entra.
const CLAVE_SIN_PAGAR = "aukan_sin_pagar";
async function liberarSinPagar() {
  const p = leerJson(CLAVE_SIN_PAGAR, null);
  if (!p || !cfg.pedidosUrl) return;
  escribir(CLAVE_SIN_PAGAR, null);
  try {
    const r = await (await fetch(cfg.pedidosUrl.replace("/api/pedidos", "/api/pedidos/liberar"), { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(p) })).json();
    if (!(r.devueltas > 0)) return;
    productos = productosDesdeCsv(await (await fetch(cfg.catalogoCsvUrl, { cache: "no-store" })).text());
    pintar();
    if (enDetalle) pintarDetalle();
  } catch { /* sin conexión: las unidades vuelven solas cuando vence el link */ }
}
addEventListener("pageshow", (e) => { if (e.persisted) liberarSinPagar(); }); // volvió atrás desde Mercado Pago (página guardada por el navegador)
// Con servidor el pedido llega solo al panel: el botón no pasa por WhatsApp y después se paga con Mercado Pago.
const TEXTO_ENVIAR = cfg.pedidosUrl ? "Hacer pedido y pagar" : "Enviar pedido por WhatsApp";
if (cfg.pedidosUrl) {
  $("#enviar-txt").textContent = TEXTO_ENVIAR;
  $("#enviar svg").remove();
  $("#checkout .fine").firstChild.textContent = "Al hacer el pedido te mostramos el pago con Mercado Pago (QR o botón). Cuando se acredita, el pedido queda confirmado.";
}

// Comprobante del pedido: se arma en #comprobante y se imprime (el navegador ofrece "Guardar como PDF").
function comprobante(p) {
  const c = p.cliente || {}, dir = p.direccion; // solo los datos guardados en el pedido
  const fila = (...celdas) => el("tr", {}, ...celdas.map((t) => el("td", { textContent: t })));
  const aPagar = p.sena ? montoSena(p.total) : p.total;
  $("#comprobante").replaceChildren(
    el("header", {}, el("img", { src: "logo-comprobante.webp", alt: "", width: 64, height: 64 }),
      el("div", {}, el("h1", { textContent: "Comprobante de pedido" }), el("p", { textContent: `Pedido N° ${p.numero} · ${new Date(p.fecha).toLocaleDateString("es-UY")}` }))),
    el("section", {}, el("h2", { textContent: "Cliente" }),
      ...[c.nombre, c.whatsapp && `WhatsApp: ${c.whatsapp}`, c.email, dir && `Dirección: ${dir}`, p.entrega && `Entrega: ${p.entrega}`]
        .filter(Boolean).map((t) => el("p", { textContent: t }))),
    el("table", {},
      el("thead", {}, el("tr", {}, ...["Cant.", "Producto", "Precio", "Subtotal"].map((t) => el("th", { textContent: t })))),
      el("tbody", {}, ...p.items.map((i) => fila(String(i.cant), i.nombre, pesos(i.precio), pesos(i.precio * i.cant)))),
      el("tfoot", {}, fila("", "Total", "", pesos(p.total)),
        p.sena ? fila("", "Seña 50 % a pagar", "", pesos(aPagar)) : fila("", "Pago total", "", pesos(aPagar)),
        p.sena ? fila("", "Saldo al entregar", "", pesos(p.total - aPagar)) : "")),
    p.pagos ? el("section", {}, el("h2", { textContent: "Pagos" }),
      ...(p.pagos.length ? p.pagos.map((x) => el("p", { textContent: lineaPago(x).join(" · ") })) : [el("p", { textContent: "Todavía no registramos pagos." })]),
      el("p", {}, el("strong", { textContent: resumenPago(p).texto }))) : "",
    el("p", { className: "comp-pie", textContent: `Aukan3D · Montevideo, Uruguay · WhatsApp ${cfg.whatsapp.replace(/^598/, "0")} · Instagram @aukan3d` }),
    el("p", { className: "comp-pie", textContent: "Este comprobante resume tu pedido; no es una factura." }));
  window.print();
}
$("#hero-idea").href = waLink("¡Hola! Tengo una idea para un producto personalizado: ");
// Con la categoría Ideas personalizadas en el catálogo, se abre ahí (el formulario "Pedir" crea la solicitud en el panel); si no, WhatsApp.
function irAIdeas(e) {
  const ideas = categorias().find(esEspecial);
  if (!ideas) return;
  e.preventDefault();
  Object.assign(filtro, { q: "", fav: false }); $("#buscar").value = "";
  elegirCat(ideas);
}
$("#hero-idea").addEventListener("click", irAIdeas);

function terminar(form) {
  carrito.clear(); cupon = null;
  guardarCarrito();
  form.reset();
  pintar();
  pintarCuenta(); // vuelve a completar los datos si hay sesión
  actualizarEnvio();
}

// Pantalla final del carrito. Sin servidor (o si falló) el pedido no llegó hasta que manden el WhatsApp:
// lo decimos claro y el carrito queda guardado hasta "Ya lo mandé".
function mostrarPago({ pago = "", texto, sena, recibido, bloqueado, total, aPagar = sena ? montoSena(total) : total }) {
  for (const e of [$("#items"), $(".total"), $("#plazo"), $("#checkout")]) e.hidden = true;
  $("#pago").hidden = false;
  const n = ultimoPedido.items.reduce((s, i) => s + i.cant, 0);
  $("#pago-titulo").textContent = pago ? "Último paso: pagá con Mercado Pago" : recibido ? "¡Pedido recibido!" : "Falta un paso: mandanos el mensaje";
  $("#pago-numero").textContent = `Pedido N° ${ultimoPedido.numero} · ${n === 1 ? "1 producto" : `${n} productos`}`;
  $("#pago-total").textContent = sena ? `Seña ${pesos(aPagar)} · total ${pesos(total)}` : `Total ${pesos(total)}`;
  $("#pago-texto").textContent = pago ? `${sena ? "Pagá la seña" : "Pagalo"} con Mercado Pago: escaneá el QR o tocá el botón. El pedido entra en cuanto se acredita el pago y lo seguís en "Mis pedidos".`
    : recibido ? "Ya lo tenemos. Te escribimos por WhatsApp para coordinar el pago."
    : bloqueado ? "Tu navegador no abrió WhatsApp. Tocá el botón para mandarnos el pedido."
    : "Te abrimos WhatsApp con el pedido escrito. Hasta que nos llegue ese mensaje no lo tenemos: si no lo mandaste, tocá el botón.";
  $("#pago-wa").href = waLink(texto);
  $("#pago-wa").hidden = recibido; // si llegó al servidor no hace falta avisar por WhatsApp
  $("#pago-wa-txt").textContent = recibido ? "Avisar por WhatsApp" : "Mandar el pedido por WhatsApp";
  $("#pago-listo").hidden = recibido;
  $("#pago-link").textContent = sena ? "Pagar la seña con Mercado Pago" : "Pagar con Mercado Pago";
  $("#pago-link").hidden = $("#pago-qr").hidden = !pago;
  $("#ofrecer-cuenta").hidden = !!sesion(); // a los invitados les ofrecemos guardar este pedido en una cuenta
  if (!pago) return;
  $("#pago-link").href = pago;
  cargarQr().then(() => {
    const qr = qrcode(0, "M");
    qr.addData(pago);
    qr.make();
    $("#pago-qr").src = qr.createDataURL(6, 2);
  }, () => { $("#pago-qr").hidden = true; });
}
// La librería del QR (57 KB) se baja recién cuando hay un link de pago.
const cargarQr = () => window.qrcode ? Promise.resolve()
  : new Promise((ok, mal) => document.head.append(el("script", { src: "qrcode.js?v=" + cfg.version.slice(1), onload: ok, onerror: mal })));
$("#pago-listo").addEventListener("click", () => {
  terminar($("#checkout"));
  $("#carrito").close();
  avisar("¡Gracias! Te respondemos por WhatsApp.");
});

$("#carrito").addEventListener("close", () => {
  if (!$("#pago").hidden) liberarSinPagar(); // cerró la ventana del pago
  for (const e of [$("#items"), $(".total"), $("#plazo"), $("#checkout")]) e.hidden = false;
  $("#pago").hidden = true;
});
// Registro opcional: desde el carrito o después de pedir como invitado.
$("#crear-cuenta").addEventListener("click", () => {
  const f = $("#form-registro");
  for (const k of ["nombre", "whatsapp", "email"]) f[k].value = ultimoPedido?.cliente[k] || "";
  $("#carrito").close();
  elegirTab(true);
  $("#cuenta").showModal();
  f.clave.focus();
});
// Vuelta de Mercado Pago (?pago=mp&collection_status=approved&external_reference=AUKAN-123): ventana con el número y el comprobante.
// El estado que trae la dirección solo elige el texto; los pagos del comprobante los confirma el servidor.
const VUELTA_MP = {
  approved: ["¡Pago recibido!", "Tu pedido quedó confirmado. Te escribimos por WhatsApp para coordinar la entrega."],
  pending: ["Tu pago está en proceso", "Mercado Pago lo está confirmando. Cuando se acredite, el pedido queda confirmado y te avisamos."],
  otro: ["El pago no se completó", "No se cobró nada. Escribinos por WhatsApp y te mandamos el link para pagar de nuevo."],
};
function volverDeMp() {
  const q = new URLSearchParams(location.search + "&" + (location.hash.split("?")[1] || ""));
  if (q.get("pago") !== "mp" && !q.has("external_reference")) return;
  history.replaceState(null, "", location.pathname + location.hash.split("?")[0]);
  const numero = (String(q.get("external_reference") || "").match(/^AUKAN-(?:P-)?(\w+)$/) || [])[1];
  if (!numero) return;
  const estado = q.get("collection_status") || q.get("status") || "";
  if (/approved|pending|in_process/.test(estado)) escribir(CLAVE_SIN_PAGAR, null); // pagó (o se está acreditando): nada que devolver
  const [titulo, texto] = VUELTA_MP[estado === "approved" ? "approved" : /pending|in_process/.test(estado) ? "pending" : "otro"];
  const p = leerPedidos().find((x) => String(x.numero) === numero) || [leerJson(CLAVE_ULTIMO, null)].find((x) => String(x?.numero) === numero);
  $("#volvio-titulo").textContent = titulo;
  $("#volvio-numero").textContent = `Pedido N° ${numero}`;
  $("#volvio-texto").textContent = texto;
  $("#volvio-comprobante").hidden = !p;
  $("#volvio-pedidos").hidden = !sesion();
  $("#volvio-cuenta").hidden = !!sesion() || !p;
  $("#volvio-wa").hidden = estado === "approved";
  $("#volvio-wa").className = estado === "approved" || /pending|in_process/.test(estado) ? "secundario" : "primary azul"; // si falló, lo primero es escribirnos
  $("#volvio-comprobante").className = $("#volvio-wa").className === "secundario" ? "primary azul" : "secundario";
  $("#volvio-wa").href = waLink(`¡Hola! Te escribo por el pedido N° ${numero}: el pago con Mercado Pago no se completó.`);
  $("#volvio-mp").dataset.numero = numero;
  ultimoPedido = p || ultimoPedido;
  $("#volvio-mp").showModal();
}
$("#volvio-comprobante").addEventListener("click", async () => {
  const p = ultimoPedido;
  let pagos = p.pagos;
  if (cfg.pedidosUrl) try { // pagos confirmados por el servidor (el aviso de Mercado Pago puede tardar unos segundos)
    const r = await (await fetch(cfg.pedidosUrl.replace("/api/pedidos", "/api/pedidos/estado"), { method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ pedidos: [{ numero: String(p.numero), whatsapp: p.cliente.whatsapp }] }) })).json();
    pagos = r.pagos?.[p.numero] || pagos;
  } catch { /* sin conexión: comprobante sin pagos */ }
  comprobante({ ...p, pagos: pagos || [] });
});
$("#volvio-pedidos").addEventListener("click", () => $("#volvio-mp").close());
$("#volvio-crear").addEventListener("click", () => { $("#volvio-mp").close(); $("#crear-cuenta").click(); });
volverDeMp();

// Visor: si la foto viene de un carrusel, se pasa a las otras con flechas, deslizando o con ← →.
let visorFotos = [], visorI = 0;
function verGrande(src, alt, fotos = [src]) {
  visorFotos = fotos; visorI = Math.max(0, fotos.indexOf(src));
  $("#visor-img").alt = alt;
  $("#visor").classList.toggle("varias", fotos.length > 1);
  verFoto(0);
  $("#visor").showModal();
}
function verFoto(d) {
  visorI = (visorI + d + visorFotos.length) % visorFotos.length;
  $("#visor-img").src = visorFotos[visorI];
  $("#visor-n").textContent = visorFotos.length > 1 ? `${visorI + 1} / ${visorFotos.length}` : "";
}
$("#visor-ant").onclick = () => verFoto(-1);
$("#visor-sig").onclick = () => verFoto(1);
$("#visor").addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") verFoto(-1); if (e.key === "ArrowRight") verFoto(1); });
let toqueX = null;
$("#visor-img").addEventListener("pointerdown", (e) => { toqueX = e.clientX; });
$("#visor-img").addEventListener("pointerup", (e) => {
  const dx = e.clientX - toqueX;
  if (toqueX !== null && Math.abs(dx) > 40) verFoto(dx < 0 ? 1 : -1);
  toqueX = null;
});
// Galería: los eventos con data-fotos="a.webp|b.webp" pasan a carrusel (la foto del HTML va primera).
document.querySelectorAll("#galeria [data-fotos]").forEach((fig) => {
  const img = fig.querySelector("img");
  img.replaceWith(...carrusel({ nombre: img.alt, fotos: [img.getAttribute("src"), ...fig.dataset.fotos.split("|")] }));
});
// Cualquier foto de la ficha o de la galería se agranda al tocarla (o con Enter).
const AMPLIABLE = ".carrusel img, #galeria img, #pasados-lista img";
document.querySelectorAll("#galeria img").forEach((i) => Object.assign(i, { tabIndex: 0, role: "button" }));
const ampliar = (e) => {
  const img = e.target.closest?.(AMPLIABLE);
  if (!img || (e.type === "keydown" && e.key !== "Enter")) return;
  e.preventDefault(); // si no, el Enter "aprieta" el botón cerrar del visor recién abierto
  const fotos = [...(img.closest(".carrusel")?.querySelectorAll("img") || [img])].map((i) => i.src);
  verGrande(img.src, img.alt, fotos);
};
document.addEventListener("click", ampliar);
document.addEventListener("keydown", ampliar);

// Eventos (config.js y los del panel, que llegan con /api/tienda): tarjeta en el inicio, pantalla "Eventos" con mapa y "Eventos pasados".
const hoy = new Date().toLocaleDateString("sv"); // AAAA-MM-DD en la hora local
let proximos = [];
const mapaUrl = (ev) => `https://www.google.com/maps?hl=es&q=${encodeURIComponent(ev.mapa)}&z=16&output=embed`;
const lugarUrl = (ev) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.mapa)}`;
function datosEvento(ev) {
  return el("div", { className: "evento-datos" },
    el("span", { className: "evento-etiqueta", textContent: "Próximo evento" }),
    el("h3", { textContent: ev.nombre }),
    el("p", { className: "evento-cuando", textContent: [textoFechas(ev), ev.horario].filter(Boolean).join(" · ") }),
    el("p", { textContent: ev.lugar || "" }),
    ev.detalle ? el("p", { className: "evento-detalle", textContent: ev.detalle }) : "");
}
function pintarEventos(lista) {
  const { proximos: p, pasados } = separarEventos(lista, hoy);
  proximos = p;
  const ev = proximos[0];
  $("#proximo").replaceChildren(...(ev ? [el("a", { className: "proximo-card", href: "#eventos" },
    ev.foto ? el("img", { src: ev.foto, alt: "", loading: "lazy" }) : "", datosEvento(ev),
    el("span", { className: "proximo-ver", textContent: ev.mapa ? "Ver mapa y detalles ›" : "Ver detalles ›" }))] : []));
  $("#proximo").hidden = !!document.body.dataset.vista || !ev;
  $("#eventos-lista").replaceChildren(...(proximos.length ? proximos.map((ev) =>
    el("article", { className: "evento-full" },
      ev.foto ? el("button", { className: "flyer-btn", type: "button", ariaLabel: `Ver afiche de ${ev.nombre} en grande`, onclick: () => verGrande(ev.foto, `Afiche de ${ev.nombre}`) },
        el("img", { className: "evento-flyer", src: ev.foto, alt: `Afiche de ${ev.nombre}`, loading: "lazy" })) : "",
      el("div", {}, datosEvento(ev),
        ev.mapa ? mapaDiferido(ev) : "",
        ev.mapa ? el("a", { className: "secundario", href: lugarUrl(ev), target: "_blank", rel: "noopener", textContent: "Cómo llegar" }) : "")))
    : [el("p", { textContent: "Por ahora no hay eventos agendados. Seguinos en Instagram para enterarte." })]));
  $("#eventos-pasados").hidden = !pasados.length;
  $("#pasados-lista").replaceChildren(...pasados.map((ev) => el("figure", { className: ev.foto ? "evento" : "evento sin-foto" },
    ev.foto ? el("img", { src: ev.foto, alt: `Afiche de ${ev.nombre}`, loading: "lazy", tabIndex: 0, role: "button" }) : "",
    el("figcaption", {}, ev.nombre, el("span", { textContent: [textoFechas(ev, true), ev.lugar].filter(Boolean).join(" · ") })))));
  cargarMapas();
}
let eventosDemo = []; // demo sin servidor: los que se cargaron en el panel de este navegador
if (!cfg.apiUrl) try { eventosDemo = JSON.parse(localStorage.getItem("aukan_admin_db"))?.eventos || []; } catch { /* sin datos */ }
pintarEventos(unirEventos(cfg.eventos, eventosDemo));

const waHola = waLink("¡Hola, Aukan3D! Quería hacer una consulta.");
document.querySelectorAll("#wa-flotante, #nosotros-wa, .wa-link").forEach((a) => (a.href = waHola));

const verCarrito = () => { const c = $("#carrito"); c.showModal(); c.scrollTop = 0; for (const e of c.querySelectorAll("*")) if (e.scrollTop) e.scrollTop = 0; }; // siempre arriba: productos y total a la vista
$("#buscar").addEventListener("input", (e) => {
  filtro.q = e.target.value; pagina = 1;
  if (VISTAS.includes(location.hash)) verCatalogo();
  pintar();
  const arriba = $("#catalogo").getBoundingClientRect().top - $(".top").offsetHeight; // con el buscador arriba, que se vean los resultados
  if (arriba > innerHeight / 3) scrollTo({ top: scrollY + arriba - 8 });
});
// Opción A: en la computadora el buscador va en la barra de arriba, entre el logo y la cuenta.
if (MENU_A) {
  const ancho = matchMedia("(min-width: 900px)");
  const ubicar = () => (ancho.matches ? $(".top-row .brand").after($(".tools")) : $("#catalogo").prepend($(".tools")));
  ubicar();
  ancho.addEventListener("change", ubicar);
}
$("#buscar-borrar").addEventListener("click", () => { filtro.q = $("#buscar").value = ""; pagina = 1; pintar(); $("#buscar").focus(); });
$("#orden").addEventListener("change", (e) => { filtro.orden = e.target.value; irA(1); });
$("#solo-fav").addEventListener("click", () => { filtro.fav = !filtro.fav; irA(1); });
// "/" lleva a la búsqueda (si no se está escribiendo en otro campo).
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.target.closest("input, textarea, select, [contenteditable]") || document.querySelector("dialog[open]")) return;
  e.preventDefault();
  verCatalogo();
  $("#buscar").focus();
});
$("#por-pagina").addEventListener("change", (e) => {
  porPagina = +e.target.value;
  try { localStorage.aukan_por_pagina = porPagina; } catch { /* sin storage */ }
  irA(1);
});
$("#ver-carrito").addEventListener("click", verCarrito);
$("#pago-comprobante").addEventListener("click", () => comprobante(ultimoPedido));
$("#barra-ver").addEventListener("click", verCarrito);
$("#detalle").addEventListener("close", () => { enDetalle = null; });
// Tocar fuera del contenido cierra el modal.
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
$("#checkout").addEventListener("submit", enviar);

// Envío por agencia: pide departamento y dirección (completados con la cuenta, si hay). Retiro coordinado: pide el shopping.
const fc = $("#checkout");
fc.envio_depto.append(...[...$("#form-datos").departamento.options].map((o) => o.cloneNode(true)));
function actualizarEnvio() {
  const si = fc.entrega.value === "Envío por agencia", p = sesion();
  $("#envio").hidden = !si; $("#retiro").hidden = si;
  fc.retiro_punto.disabled = si;
  for (const c of [fc.envio_depto, fc.envio_dir]) { c.disabled = !si; c.required = si; }
  if (si && p) {
    if (!fc.envio_depto.value) fc.envio_depto.value = p.departamento || "";
    if (!fc.envio_dir.value) fc.envio_dir.value = [p.direccion, p.barrio, p.ciudad].filter(Boolean).join(", ");
  }
}
fc.addEventListener("change", (e) => { if (e.target.name === "entrega") actualizarEnvio(); });
actualizarEnvio();
// Desde el carrito, "Preguntas frecuentes" cierra el carrito.
$("#carrito-faq").addEventListener("click", () => $("#carrito").close());

// Mensajes propios en vez de los genéricos del navegador (data-falta / data-formato en cada campo).
// El campo con error queda marcado en rojo y con el mensaje debajo (el globito del navegador se va al tocar la pantalla).
document.addEventListener("invalid", (e) => {
  const i = e.target, d = i.dataset;
  i.setCustomValidity(i.validity.valueMissing ? d.falta || "" : (i.validity.patternMismatch || i.validity.typeMismatch) ? d.formato || "" : i.validity.tooShort ? d.corta || "" : "");
  i.setAttribute("aria-invalid", "true");
  const lab = i.closest("label");
  if (lab) { let m = lab.querySelector(".error-campo"); if (!m) lab.append(m = Object.assign(document.createElement("small"), { className: "error-campo" })); m.textContent = i.validationMessage; }
}, true);
document.addEventListener("input", (e) => {
  e.target.setCustomValidity?.("");
  if (e.target.getAttribute?.("aria-invalid") && e.target.checkValidity()) { e.target.removeAttribute("aria-invalid"); e.target.closest("label")?.querySelector(".error-campo")?.remove(); }
}, true);
// Antes de validar, se limpian los mensajes viejos (un campo pudo completarse solo, sin "input").
document.addEventListener("click", (e) => {
  e.target.closest?.("button[type=submit], form button:not([type])")?.form?.querySelectorAll("input, select, textarea").forEach((i) => i.setCustomValidity(""));
}, true);
$("#f-avisame").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, msj = $("#avisame-msj"), datos = Object.fromEntries(new FormData(f));
  if (!f.reportValidity() || !enDetalle) return;
  f.querySelector("button").disabled = true;
  msj.className = "cupon-msj"; msj.textContent = "Enviando…";
  let r = {};
  try { r = await (await fetch(cfg.pedidosUrl.replace("/api/pedidos", "/api/avisos"), { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ ...datos, id: enDetalle.id }) })).json(); } catch { /* sin conexión */ }
  f.querySelector("button").disabled = false;
  if (!r.ok) { msj.className = "cupon-msj mal"; msj.textContent = r.error === "limite" ? "Probaste muchas veces. Esperá unos minutos." : r.error === "datos" ? "Revisá el nombre y el WhatsApp." : "No pudimos guardarlo. Probá de nuevo."; return; }
  f.hidden = true; msj.textContent = `¡Listo! Te escribimos al ${datos.whatsapp} cuando tengamos ${enDetalle.nombre} hecho.`;
});
$("#cupon-ok").addEventListener("click", aplicarCupon);
$("#cupon-c").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); aplicarCupon(); } });
$("#cupon-quitar").addEventListener("click", () => quitarCupon());
cargar().then(liberarSinPagar); // volvió a entrar sin pagar el último pedido
// Envíos y datos del negocio que se editan en el panel.
if (cfg.apiUrl) fetch(cfg.catalogoCsvUrl.replace("/api/productos.csv", "/api/tienda")).then((r) => r.json()).then((d) => {
  if (!d.ok) return;
  if (Array.isArray(d.populares)) { populares = new Map(d.populares.map((id, i) => [String(id), i])); if ((!filtro.orden || filtro.orden === "oferta") && productos.length) pintar(); }
  if (Array.isArray(d.listos)) { listos = new Set(d.listos.map(String)); if ($("#detalle").open && enDetalle) pintarPlazo(enDetalle); }
  if (Array.isArray(d.eventos) && d.eventos.length) pintarEventos(unirEventos(cfg.eventos, d.eventos));
  if (Array.isArray(d.resenas) && d.resenas.length) { resenas = d.resenas; pintarOpiniones(); }
  if (productos.length && (resenas.length || listos.size)) pintar();
  // Puntos de retiro del panel; sin lista (o vacía) quedan los de index.html.
  if (Array.isArray(d.puntos) && d.puntos.length) {
    const sel = fc.retiro_punto, antes = sel.value;
    sel.replaceChildren(new Option("Elegí un punto", ""), ...d.puntos.map((n) => new Option(n)));
    sel.value = d.puntos.includes(antes) ? antes : "";
  }
  if (d.promo?.codigo) ofrecerPromo(d.promo);
  const t = textosEnvio({ ...d, puntos: Array.isArray(d.puntos) && d.puntos.length ? d.puntos : PUNTOS_RETIRO });
  $("#faq-envios").textContent = t.faq; $("#ayuda-entrega").textContent = t.entrega;
  $("#envio-info").textContent = t.info; $("#envio-info").hidden = !t.info;
}).catch(() => { /* quedan los textos de siempre */ });
