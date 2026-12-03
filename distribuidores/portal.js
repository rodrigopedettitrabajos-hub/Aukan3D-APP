// Portal de distribuidores: el distribuidor entra con su usuario, ve los productos con su precio y hace el pedido.
// Precios: precioDistribuidor() de admin/datos.js (el servidor los vuelve a calcular al recibir el pedido).
// Sin apiUrl (demo): usa el panel de demo de este navegador (localStorage) y su distribuidor de ejemplo.
const $ = (s) => document.querySelector(s);
function el(tag, props = {}, ...hijos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...hijos.filter((h) => h !== "" && h != null));
  return e;
}
const pesos = (n) => "$ " + Math.round(n).toLocaleString("es-UY");
const API = String(window.AUKAN_CONFIG?.apiUrl || "").replace(/\/+$/, "");
if (window.AUKAN_CONFIG?.whatsapp) document.querySelector("#ingreso-wa").href = `https://wa.me/${window.AUKAN_CONFIG.whatsapp}?text=${encodeURIComponent("¡Hola! Soy distribuidor y perdí la contraseña del portal.")}`;
let pruebas = new URLSearchParams(location.search).get("e") === "pruebas";
try { pruebas ||= localStorage.getItem("aukan_entorno") === "pruebas"; } catch { /* sin almacenamiento */ }
const E = pruebas ? "?e=pruebas" : "";
const TOKEN = "aukan_dist_token" + (pruebas ? "_pruebas" : "");
const MAX = 9999;
const leer = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const escribir = (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

let datos = null; // { nombre, tarifa, productos }
const cant = new Map(); // id -> unidades

// --- Servidor (o demo) ---
async function llamar(ruta, body) {
  const res = await fetch(API + ruta + (E && (ruta.includes("?") ? "&e=pruebas" : E)), { // con "?" ya en la ruta va "&" (antes quedaba "?…?e=pruebas") method: body ? "POST" : "GET", body: body && JSON.stringify(body),
    headers: { ...(leer(TOKEN) ? { Authorization: "Bearer " + leer(TOKEN) } : {}), ...(body ? { "Content-Type": "application/json" } : {}) } });
  const r = await res.json().catch(() => ({ ok: false, error: "servidor" }));
  if (res.status === 401 && ruta !== "/api/dist/login") { salir("Tu sesión venció. Volvé a ingresar."); throw new Error("sesion"); }
  return r;
}
const demoDb = () => { try { return JSON.parse(localStorage.getItem(CLAVE_DB)); } catch { return null; } };
const demoDist = (db) => db?.clientes?.find((c) => c.dist && !c._borrado);
const demo = {
  login: (u, c) => (u === "demo" && c === "demo" ? (demoDist(demoDb()) ? { ok: true, token: "demo" } : { ok: false, error: "sin-demo" }) : { ok: false, error: "credenciales" }),
  catalogo() {
    const db = demoDb(), d = demoDist(db);
    if (!d) return { ok: false, error: "sin-demo" };
    return { ok: true, nombre: d.nombre, tarifa: d.dist, productos: db.productos.filter((p) => p.activo && !p._borrado && p.precio > 0)
      .map((p) => ({ id: p.id, nombre: p.nombre, categoria: p.categoria, subcategoria: p.subcategoria || "", precio: p.precio, foto: (p.foto || "").split("|")[0], listo: (p.stock || 0) > 0 })) };
  },
  pedido(b) {
    const db = demoDb(), d = demoDist(db), u = b.items.reduce((s, i) => s + i.cant, 0);
    const items = b.items.map((i) => { const p = db.productos.find((x) => x.id === i.id); return { id: p.id, nombre: p.nombre, precio: precioDistribuidor(p.precio, d.dist, u), cant: i.cant }; });
    const v = { numero: nuevoNumero(db), fecha: new Date().toISOString(), origen: "web", canal: "Distribuidor", cliente: d.id, vendedor: "", moneda: "UYU",
      items, pagos: [], estado: 0, sena: false, entrega: b.entrega, nota: b.nota, distribuidor: "demo" };
    db.ventas.unshift(v);
    localStorage.setItem(CLAVE_DB, JSON.stringify(db));
    return { ok: true, numero: v.numero, total: totalVenta(v), unidades: u };
  },
  pedidos() {
    const db = demoDb(), d = demoDist(db);
    return { ok: true, pedidos: (db?.ventas || []).filter((v) => v.cliente === d?.id).map((v) => ({ numero: String(v.numero), fecha: v.fecha, estado: v.estado, total: totalVenta(v), saldo: saldo(v), items: v.items })) };
  },
};

// --- Pantallas ---
function mostrar(cual) {
  for (const id of ["ingreso", "registro", "cambiar", "tienda"]) $("#" + id).hidden = id !== cual;
  $("#salir").hidden = cual === "ingreso";
  $("#barra").hidden = cual !== "tienda" || $("#tab-pedir").ariaSelected !== "true";
}
function salir(motivo = "") {
  escribir(TOKEN, null); datos = null; cant.clear();
  $("#ingreso-error").textContent = motivo;
  $("#ingreso-demo").hidden = !!API;
  mostrar("ingreso");
}
$("#salir").addEventListener("click", () => salir());

$("#f-ingreso").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, boton = f.querySelector("button");
  const u = f.usuario.value.trim().toLowerCase(), c = f.clave.value;
  if (!u || !c) { $("#ingreso-error").textContent = "Poné tu usuario y contraseña."; return; }
  boton.disabled = true; $("#ingreso-error").textContent = "";
  try {
    const r = API ? await llamar("/api/dist/login", { usuario: u, clave: c }) : demo.login(u, c);
    if (!r.ok) {
      $("#ingreso-error").textContent = r.error === "limite" ? "Demasiados intentos. Probá de nuevo en 15 minutos."
        : r.error === "sin-demo" ? "Abrí primero el panel de demo en este navegador." : "Usuario o contraseña incorrectos.";
      return f.clave.select();
    }
    escribir(TOKEN, r.token);
    f.reset();
    if (r.cambiarClave) { $("#f-cambiar").dataset.actual = c; mostrar("cambiar"); $("#f-cambiar").nueva.focus(); return; }
    await cargar();
  } catch { $("#ingreso-error").textContent = "No pudimos conectar. Revisá la conexión y probá de nuevo."; }
  finally { boton.disabled = false; }
});
$("#f-cambiar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, error = (t) => ($("#cambiar-error").textContent = t);
  if (f.nueva.value.length < 10) return error("Tiene que tener al menos 10 caracteres.");
  if (f.nueva.value !== f.otra.value) return error("Las dos no coinciden.");
  try {
    const r = await llamar("/api/dist/clave", { actual: f.dataset.actual, nueva: f.nueva.value });
    if (!r.ok) return error(r.error === "actual" ? "La contraseña temporal no coincide: volvé a ingresar." : "No se pudo guardar. Probá de nuevo.");
    if (r.token) escribir(TOKEN, r.token); // el pase viejo deja de valer al cambiar la contraseña
    delete f.dataset.actual; f.reset(); error("");
    await cargar();
  } catch (err) { if (err.message !== "sesion") error("No pudimos conectar. Probá de nuevo."); }
});

async function cargar() {
  const r = API ? await llamar("/api/dist/catalogo") : demo.catalogo();
  if (!r.ok) return salir(r.error === "sin-demo" ? "Abrí primero el panel de demo en este navegador." : "No pudimos traer los productos.");
  datos = r;
  $("#dist-nombre").textContent = r.nombre;
  const t = r.tarifa || {};
  $("#dist-tarifa").textContent = [`Tu precio: ${t.desc || 0} % menos que en la tienda.`,
    ...(t.escala || []).map((x) => `Desde ${x.desde} unidades en el pedido: ${x.desc} % más.`)].join(" ");
  const cats = [...new Set(r.productos.map((p) => p.categoria).filter(Boolean))].sort();
  $("#cat").replaceChildren(el("option", { value: "", textContent: "Todas las categorías" }), ...cats.map((c) => el("option", { textContent: c })));
  mostrar("tienda");
  pintar();
}

const unidades = () => [...cant.values()].reduce((s, n) => s + n, 0);
const precio = (p) => precioDistribuidor(p.precio, datos.tarifa, unidades());
const normal = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function fotoDe(f) {
  const x = String(f || "").split("|")[0].trim();
  if (/^https:\/\/\S+$/.test(x)) return x;
  return /^[\w-]+(\/[\w-]+)*\.(webp|jpe?g|png)$/i.test(x) ? "../" + x : "";
}
function filaProducto(p) {
  const n = cant.get(p.id) || 0;
  const input = el("input", { type: "number", min: 0, max: MAX, step: 1, inputMode: "numeric", value: n || "", placeholder: "0", ariaLabel: `Unidades de ${p.nombre}` });
  const fijar = (v) => { const x = Math.min(Math.max(Math.round(+v || 0), 0), MAX); if (x) cant.set(p.id, x); else cant.delete(p.id); pintar(p.id); };
  input.addEventListener("change", () => fijar(input.value));
  const foto = fotoDe(p.foto);
  return el("li", { className: "prod-p" + (n ? " elegido" : "") },
    foto ? el("img", { src: foto, alt: "", loading: "lazy", width: 64, height: 64 }) : el("span", { className: "sin-foto" }),
    el("div", {}, el("b", { textContent: p.nombre }), el("small", { textContent: [p.categoria, p.subcategoria].filter(Boolean).join(" · ") }),
      el("div", { className: "precios-p" }, el("s", { textContent: pesos(p.precio) }), el("strong", { textContent: pesos(precio(p)) }),
        p.listo ? el("span", { className: "listo-p", textContent: "Hay hechos" }) : "")),
    el("div", { className: "cant-p" },
      el("button", { type: "button", textContent: "−", ariaLabel: `Una menos de ${p.nombre}`, onclick: () => fijar(n - 1) }), input,
      el("button", { type: "button", textContent: "+", ariaLabel: `Una más de ${p.nombre}`, onclick: () => fijar(n + 1) })));
}
function pintar(enfocar) {
  const q = normal($("#q").value.trim()), c = $("#cat").value, solo = $("#solo-pedido").checked;
  const lista = datos.productos.filter((p) => (!c || p.categoria === c) && (!q || normal(`${p.nombre} ${p.subcategoria}`).includes(q)) && (!solo || cant.has(p.id)));
  $("#lista").replaceChildren(...lista.slice(0, 300).map(filaProducto));
  $("#vacio").hidden = lista.length > 0;
  if (enfocar) [...$("#lista").children][lista.findIndex((p) => p.id === enfocar)]?.querySelector("input")?.focus();
  const u = unidades(), total = datos.productos.reduce((s, p) => s + (cant.get(p.id) || 0) * precio(p), 0), prox = proximoTramo(datos.tarifa, u), extra = descCantidad(datos.tarifa, u);
  $("#barra-total").textContent = pesos(total);
  $("#barra-u").textContent = u ? `${u} ${u === 1 ? "unidad" : "unidades"}${extra ? ` · ${extra} % extra por cantidad` : ""}` : "Elegí productos y unidades";
  $("#barra-tramo").textContent = prox && u ? `Sumá ${prox.desde - u} más y tenés ${prox.desc} % extra en todo el pedido.` : "";
  $("#revisar").disabled = !u;
}
for (const id of ["#q", "#cat", "#solo-pedido"]) $(id).addEventListener("input", () => pintar());

function elegirTab(pedir) {
  $("#tab-pedir").ariaSelected = String(pedir); $("#tab-pedidos").ariaSelected = String(!pedir);
  $("#pedir").hidden = !pedir; $("#pedidos").hidden = pedir;
  $("#barra").hidden = !pedir;
  if (!pedir) pintarPedidos();
}
let avisoPedido = "";
$("#tab-pedir").addEventListener("click", () => elegirTab(true));
$("#tab-pedidos").addEventListener("click", () => elegirTab(false));

async function pintarPedidos() {
  $("#pedidos-lista").replaceChildren(el("li", { className: "muted", textContent: "Cargando…" }));
  let r;
  try { r = API ? await llamar("/api/dist/pedidos") : demo.pedidos(); } catch { r = { ok: false }; }
  if (!r.ok) return $("#pedidos-lista").replaceChildren(el("li", { textContent: "No pudimos traer tus pedidos. Probá de nuevo en un rato." }));
  $("#pedidos-lista").replaceChildren(...(r.pedidos.length ? r.pedidos.map((v) => el("li", {},
    el("div", { className: "pedido-cab" }, el("b", { textContent: `Pedido N° ${v.numero}` }), el("span", { className: "estado-p", textContent: ESTADOS[v.estado] || "Recibido" })),
    el("p", { textContent: `${new Date(v.fecha).toLocaleDateString("es-UY")} · ${v.items.reduce((s, i) => s + i.cant, 0)} unidades · ${pesos(v.total)}${v.saldo ? ` · Saldo ${pesos(v.saldo)}` : ""}` }),
    el("p", { textContent: v.items.map((i) => `${i.cant} × ${i.nombre}`).join(", ") })))
    : [el("li", { className: "muted", textContent: "Todavía no hiciste pedidos." })]));
  if (avisoPedido) { $("#pedidos-lista").prepend(el("li", { className: "pedido-ok", textContent: avisoPedido })); avisoPedido = ""; }
}

// --- Confirmar y enviar ---
const fc = $("#f-confirmar");
$("#revisar").addEventListener("click", () => {
  const elegidos = datos.productos.filter((p) => cant.has(p.id));
  $("#resumen").replaceChildren(...elegidos.map((p) => el("li", {}, el("span", { textContent: `${cant.get(p.id)} × ${p.nombre}` }), el("b", { textContent: pesos(cant.get(p.id) * precio(p)) }))));
  $("#resumen-total").textContent = pesos(elegidos.reduce((s, p) => s + cant.get(p.id) * precio(p), 0));
  $("#confirmar-error").textContent = "";
  $("#confirmar").showModal();
});
fc.addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault();
  const boton = $("#enviar");
  boton.disabled = true;
  try {
    const body = { items: [...cant].map(([id, n]) => ({ id, cant: n })), entrega: fc.entrega.value.trim(), nota: fc.nota.value.trim() };
    const r = API ? await llamar("/api/dist/pedido", body) : demo.pedido(body);
    if (!r.ok) { $("#confirmar-error").textContent = r.error === "limite" ? "Hiciste muchos pedidos seguidos. Probá en unos minutos." : r.error === "producto" ? "Algún producto ya no está disponible. Revisá la lista." : "No se pudo enviar. Probá de nuevo."; return; }
    $("#confirmar").close(); fc.reset(); cant.clear(); pintar();
    $("#anuncio").textContent = `Pedido N° ${r.numero} enviado.`;
    avisoPedido = `¡Listo! Recibimos tu pedido N° ${r.numero} por ${pesos(r.total)}. Te escribimos por WhatsApp para coordinar el pago y la entrega.`;
    elegirTab(false);
  } catch (err) { if (err.message !== "sesion") $("#confirmar-error").textContent = "No pudimos conectar. Probá de nuevo."; }
  finally { boton.disabled = false; }
});

// Invitación personal (?i=…): completa sus datos y elige usuario y contraseña. El link sirve una vez.
const INVITA = new URLSearchParams(location.search).get("i");
async function abrirInvitacion() {
  history.replaceState(null, "", location.pathname + E); // el link no queda en el historial ni en una captura
  if (!API) return salir("Las invitaciones funcionan con el servidor conectado.");
  let r;
  try { r = await llamar("/api/dist/invitacion?t=" + encodeURIComponent(INVITA)); } catch { r = { ok: false, error: "conexion" }; }
  if (!r.ok) return salir(r.error === "conexion" ? "No pudimos conectar. Revisá la conexión y volvé a abrir el link."
    : r.error === "limite" ? "Demasiados intentos. Probá de nuevo en 15 minutos." : "Este link ya se usó o venció. Pedile uno nuevo a Aukan3D, o ingresá si ya creaste tu acceso.");
  const f = $("#f-registro");
  for (const k of ["nombre", "whatsapp", "email", "zona", "usuario"]) f[k].value = r[k] || "";
  mostrar("registro");
  $("#salir").hidden = true;
  f.nombre.focus();
}
$("#f-registro").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, boton = f.querySelector("button"), error = (t) => ($("#registro-error").textContent = t);
  const usuario = f.usuario.value.trim().toLowerCase();
  if (!f.nombre.value.trim()) return error("Poné tu nombre o el de tu negocio.");
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return error("El usuario va con letras, números, punto o guion (3 a 30), sin espacios.");
  if (f.clave.value.length < 10) return error("La contraseña tiene que tener al menos 10 caracteres.");
  if (f.clave.value !== f.otra.value) return error("Las dos contraseñas no coinciden.");
  boton.disabled = true; error("");
  try {
    const r = await llamar("/api/dist/invitacion", { t: INVITA, usuario, clave: f.clave.value,
      nombre: f.nombre.value.trim(), whatsapp: f.whatsapp.value.trim(), email: f.email.value.trim(), zona: f.zona.value.trim() });
    if (!r.ok) return error({ existe: "Ese usuario ya existe. Probá con otro.", limite: "Demasiados intentos. Probá de nuevo en 15 minutos.",
      invitacion: "Este link ya se usó o venció. Pedile uno nuevo a Aukan3D." }[r.error] || "No se pudo crear el acceso. Revisá los datos y probá de nuevo.");
    escribir(TOKEN, r.token);
    f.reset();
    await cargar();
  } catch (err) { if (err.message !== "sesion") error("No pudimos conectar. Probá de nuevo."); }
  finally { boton.disabled = false; }
});

// Al abrir: con invitación, el alta; con sesión de esta pestaña, directo a los productos.
if (INVITA) abrirInvitacion();
else if (leer(TOKEN)) cargar().catch(() => salir("No pudimos conectar. Revisá la conexión."));
else salir();
