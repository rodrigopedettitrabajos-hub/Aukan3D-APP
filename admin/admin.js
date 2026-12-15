// Panel de gestión Aukan3D. Datos y cálculos: datos.js.
const $ = (s) => document.querySelector(s);
function el(tag, { dataset, ...props } = {}, ...hijos) {
  const e = Object.assign(document.createElement(tag), props);
  if (dataset) Object.assign(e.dataset, dataset);
  e.append(...hijos.filter((h) => h !== "" && h != null));
  return e;
}
const plata = (n, moneda = "UYU") => (moneda === "USD" ? "USD " : "$ ") + Math.round(n).toLocaleString("es-UY");
const dosMonedas = (r) => plata(r.UYU) + (r.USD ? ` · ${plata(r.USD, "USD")}` : "");
const fecha = (iso) => new Date(iso).toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric" });
const fechaHoraCorta = (iso) => new Date(iso).toLocaleString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const mesActual = () => hoy().slice(0, 7);
const nombreMes = (m) => new Date(m + "-15").toLocaleDateString("es-UY", { month: "long", year: "numeric" });
const plural = (n, palabra, varias = palabra + "s") => `${n} ${n === 1 ? palabra : varias}`; // "1 venta", "3 ventas"
const diasDesde = (iso) => Math.floor((Date.now() - new Date(iso)) / 864e5);
// La primera foto de la lista "a|b"; las de la tienda están un nivel arriba. Las subidas acá son data:image/webp.
// Las subidas que ya están en el servidor llegan como marca "data:guardada/<id>/<n>?v=…" (sin la foto adentro): se ven desde /api/fotos/.
function foto(f) {
  const x = (f || "").split("|")[0].trim();
  if (x.startsWith("data:image/webp")) return x;
  if (x.startsWith("data:guardada/")) {
    const [ruta, v] = x.slice(14).split("?"), [id, n] = ruta.split("/");
    return API + conEntorno(`/api/fotos/${encodeURIComponent(id)}${n === "1" ? "" : "/" + n}.webp?${v || ""}`);
  }
  const ok = fotoSegura(x);
  return !ok || ok.startsWith("https:") ? ok : "../" + ok;
}

// Error de un formulario: va dentro de la barra fija de botones (abajo), así se ve aunque el formulario sea largo y esté arriba.
for (const p of document.querySelectorAll("dialog form > p.error")) if (p.nextElementSibling?.tagName === "FOOTER") p.nextElementSibling.prepend(p);

// --- Ingreso ---
// Con apiUrl (config.js) el usuario y la contraseña se validan en el servidor, que da un token de 12 h.
// Sin apiUrl es la demo: admin / admin comparado en el navegador, con datos de ejemplo.
const API = String(window.AUKAN_CONFIG?.apiUrl || "").replace(/\/+$/, "");
const SESION = API ? "aukan_admin_token" : "aukan_admin_ok";
// Modo pruebas (solo usuario dev): las llamadas llevan ?e=pruebas y el servidor usa la base de pruebas.
// Queda guardado en este navegador; la tienda abierta acá también manda sus pedidos a pruebas.
const ENTORNO = "aukan_entorno", USUARIO = "aukan_admin_usuario", CUENTA = "aukan_admin_cuenta";
const leerLocal = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const PRUEBAS = !!API && leerLocal(ENTORNO) === "pruebas";
const conEntorno = (ruta) => (PRUEBAS ? ruta + (ruta.includes("?") ? "&" : "?") + "e=pruebas" : ruta);
function cambiarEntorno(pruebas) {
  try { if (pruebas) localStorage.setItem(ENTORNO, "pruebas"); else localStorage.removeItem(ENTORNO); } catch { /* sin almacenamiento */ }
  location.reload();
}
const leerSesion = () => { try { return sessionStorage.getItem(SESION) || ""; } catch { return ""; } };
// Cuenta que entró (nombre, permisos y en qué bases puede entrar). Sin servidor (demo): todo menos Base de datos.
const TODOS = ["ventas", "feria", "pendientes", "clientes", "productos", "reportes", "usuarios", "medios", "mensajes", "reparto", "mp", "accesos", "base"];
function cuentaActual() {
  if (!API) return { nombre: "Administrador", permisos: TODOS.filter((x) => !["base", "mp", "accesos"].includes(x)), real: true, pruebas: false };
  let c = null, u = "";
  try { c = JSON.parse(sessionStorage.getItem(CUENTA)); u = sessionStorage.getItem(USUARIO) || ""; } catch { /* sin almacenamiento */ }
  if (c?.permisos?.length || (c && c.usuario && c.usuario !== "dev" && c.nombre)) return c;
  // Sesión de antes de V0.49 o servidor sin actualizar (no manda permisos): las cuentas fijas tienen todo.
  const dev = (c?.usuario || u) === "dev";
  return { usuario: c?.usuario || u, nombre: dev ? "Dev" : "Administrador", permisos: dev ? TODOS : TODOS.filter((x) => x !== "base"), real: true, pruebas: dev };
}
const tiene = (p) => !!cuentaActual().permisos?.includes(p);
const puede = (x) => !x || (x.includes("+") ? x.split("+").every(tiene) : x.split(" ").some(tiene)); // "ventas reparto": alcanza con uno; "accesos+reportes": los dos
// Vendedor ligado a la cuenta que entró (Usuarios y comisiones > Cuenta de acceso): sus ventas quedan a su nombre.
// shortcut: lo fija el panel, no el servidor; quien tenga permiso de Ventas puede editar ventas igual que antes.
const miVendedor = () => { const u = (cuentaActual().usuario || "").toLowerCase(); return u ? db.usuarios.find((x) => x.cuenta === u) : null; };
function fijarVendedor(select) { const yo = miVendedor(); if (yo) select.value = yo.id; select.disabled = !!yo; }
const conSesion = () => (API ? !!leerSesion() : leerSesion() === "1");
function cerrarSesion(motivo = "") {
  if (API && conSesion()) guardarPendiente(); // lo que no llegó al servidor queda en este navegador y se manda al volver a entrar
  try { for (const k of [SESION, USUARIO, CUENTA]) sessionStorage.removeItem(k); } catch { /* sin almacenamiento */ }
  if (API) { db = dbVacia(); enviado.clear(); hasta = 0; }
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  $("#login-error").textContent = motivo;
  mostrarApp();
}
function mostrarApp() {
  const ok = conSesion();
  const c = cuentaActual();
  for (const b of document.querySelectorAll("[data-entorno]")) b.hidden = !(API && c.real && c.pruebas); // solo quien entra a las dos bases puede cambiar
  for (const b of document.querySelectorAll("[data-solo-servidor]")) b.hidden = !API;
  for (const a of document.querySelectorAll("[data-permiso]")) a.hidden = !puede(a.dataset.permiso) || (a.hasAttribute("data-solo-servidor") && !API);
  for (const g of document.querySelectorAll(".nav-grupo")) { // un título sin secciones visibles debajo se oculta
    let n = g.nextElementSibling, alguna = false;
    while (n && n.tagName === "A") { alguna ||= !n.hidden; n = n.nextElementSibling; }
    g.hidden = !alguna;
  }
  $(".user-nombre b").textContent = c.nombre || "Administrador";
  $(".user .avatar").textContent = (c.nombre || "A").trim()[0].toUpperCase();
  $("#login").hidden = ok;
  $(".app").hidden = !ok;
  if (ok) mostrarVista(); else $("#f-login").usuario.focus();
  if (ok && c.cambiarClave && !$("#d-mi-clave").open) $("#d-mi-clave").showModal(); // clave temporal: hay que cambiarla antes de seguir
  if (ok) suscribirPanel();
  if (ok && API) traerTickets(); // dev: ícono de tickets; el resto: respuestas nuevas en el botón flotante
}
$("#f-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (API) {
    const boton = f.querySelector("button");
    boton.disabled = true;
    $("#login-error").textContent = "";
    try {
      const res = await fetch(API + conEntorno("/api/login"), { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario: f.usuario.value.trim(), clave: f.clave.value }) });
      const r = await res.json();
      if (!r.ok) {
        $("#login-error").textContent = r.error === "limite" ? "Demasiados intentos. Probá de nuevo en 15 minutos." : "Usuario o contraseña incorrectos.";
        f.clave.select();
        return;
      }
      const cuenta = { usuario: r.usuario, nombre: r.nombre, permisos: r.permisos || [], real: r.real, pruebas: r.pruebas, cambiarClave: !!r.cambiarClave };
      try { sessionStorage.setItem(SESION, r.token); sessionStorage.setItem(USUARIO, r.usuario || ""); sessionStorage.setItem(CUENTA, JSON.stringify(cuenta)); } catch { /* sin almacenamiento */ }
      const yo = cuentaActual(); // con servidor viejo (sin permisos en la respuesta) toma los de la cuenta fija
      if (PRUEBAS && !yo.pruebas) return cambiarEntorno(false); // cada cuenta entra solo a las bases que tiene
      if (!PRUEBAS && !yo.real) return cambiarEntorno(true);
      f.reset();
      await traerServidor();
      mostrarApp();
    } catch (err) {
      console.error(err);
      if (conSesion()) cerrarSesion("No pudimos traer los datos. Revisá la conexión y probá de nuevo.");
      else $("#login-error").textContent = "No pudimos conectar con el servidor. Revisá la conexión.";
    } finally { boton.disabled = false; }
    return;
  }
  if (f.usuario.value.trim().toLowerCase() === "admin" && f.clave.value === "admin") {
    try { sessionStorage.setItem(SESION, "1"); } catch { /* sin almacenamiento */ }
    f.reset();
    $("#login-error").textContent = "";
    return mostrarApp();
  }
  $("#login-error").textContent = "Usuario o contraseña incorrectos.";
  f.clave.select();
});
// V1.74: ¿Olvidaste tu contraseña? Lo reinicia quien tiene Accesos; el WhatsApp va al número del negocio con el usuario escrito.
$(".olvide").addEventListener("toggle", (e) => {
  const wa = $("#olvide-wa"), num = window.AUKAN_CONFIG?.whatsapp, u = $("#f-login").usuario.value.trim();
  if (!e.target.open || !num) return;
  wa.href = `https://wa.me/${num}?text=${encodeURIComponent(`¡Hola! Olvidé mi contraseña del panel de Aukan3D${u ? ` (usuario ${u})` : ""}. ¿Me la reiniciás desde Accesos?`)}`;
  wa.hidden = false;
});
for (const b of document.querySelectorAll("[data-salir]")) b.addEventListener("click", () => cerrarSesion());

// --- Datos ---
let db = API ? dbVacia() : leerJson(CLAVE_DB, null);
if (!db?.version) db = datosEjemplo(catalogoDesdeCsv(window.PRODUCTOS_CSV));
db.mensajes ||= []; // datos guardados antes de V0.51
db.cupones ||= []; // antes de V0.74
db.avisos ||= []; // antes de V0.75
db.cajas ||= []; // datos guardados antes del modo feria
db.tareas ||= []; // antes de V0.84
db.materiales ||= []; // antes de V0.85
db.proveedores ||= []; // antes de V1.21
db.suscriptores ||= []; db.novedades ||= []; // antes de V0.89
db.eventos ||= []; // antes de V0.90
// Demo: los que se anotaron a novedades en la tienda de este navegador.
if (!API) for (const s of leerJson("aukan_suscriptores_demo", [])) if (!db.suscriptores.some((x) => x.id === s.id && x.baja === s.baja)) db.suscriptores = [...db.suscriptores.filter((x) => x.id !== s.id), s];
function avisoPedidos(n) {
  if (n) notificar(n === 1 ? "Llegó 1 pedido nuevo de la tienda." : `Llegaron ${n} pedidos nuevos de la tienda.`);
}
function notificar(t, tag = "pedidos", mp = false) {
  avisar(t, null, mp);
  // En otra pestaña o ventana: aviso del navegador, si se dio permiso desde la campana.
  try { if (document.hidden && Notification.permission === "granted") new Notification("Aukan3D", { body: t, icon: "../logo.webp", tag }); } catch { /* sin notificaciones */ }
}
// Tareas nuevas que cargó otra persona (las de esta cuenta ya se vieron al guardarlas).
function avisoTareas(antes) {
  for (const t of db.tareas) if (!antes.has(t.id) && !t.hecha && t.creadaPor !== cuentaActual().nombre)
    notificar(`${t.creadaPor || "Alguien"} cargó una tarea: ${t.titulo}`, "tarea-" + t.id);
}
// Pagos que anotó el servidor cuando Mercado Pago avisó (los que anota este panel ya estaban antes de traer).
const pagosMp = () => new Set(db.ventas.flatMap((v) => v.pagos.filter((p) => p.mp).map((p) => p.mp)));
function avisoPagosMp(antes) {
  for (const v of db.ventas) for (const p of v.pagos) if (p.mp && !antes.has(p.mp))
    notificar(`Pago aprobado · Pedido N° ${v.numero} · ${plata(p.monto, v.moneda)}`, "pago-" + p.mp, true);
}

// Servidor: cada guardar() manda solo lo cambiado; cada 20 s se trae lo nuevo (pedidos web, otros dispositivos).
// shortcut: si dos dispositivos editan lo mismo a la vez, queda el último que guardó.
const enviado = new Map();
let hasta = 0, enviando = null, otraVez = false, servidorMensajes = false;
async function llamar(ruta, body) {
  const res = await fetch(API + conEntorno(ruta), { method: body ? "POST" : "GET", body: body && JSON.stringify(body),
    headers: { Authorization: "Bearer " + leerSesion(), ...(body ? { "Content-Type": "application/json" } : {}) } });
  if (res.status === 401) { cerrarSesion("La sesión venció. Volvé a ingresar."); throw new Error("sesion"); }
  const r = await res.json();
  if (res.status === 403 && r.error === "entorno") { cambiarEntorno(!PRUEBAS); throw new Error("sesion"); }
  if (!r.ok) throw new Error(r.error);
  return r;
}
async function traerServidor() {
  if (cuentaActual().cambiarClave) return 0; // con clave temporal el servidor no da datos hasta cambiarla
  const r = await llamar("/api/admin/datos?desde=" + hasta);
  const primera = !hasta, antes = pagosMp(), tareasAntes = new Set(db.tareas.map((t) => t.id));
  const pendiente = primera ? leerPendiente() : null;
  // Cambios que quedaron sin mandar (sin señal, pestaña cerrada o sesión vencida): van arriba de lo del servidor y se mandan ahora.
  if (pendiente) for (const x of pendiente.set) { const l = (db[x.col] ||= []), i = l.findIndex((d) => idDoc(x.col, d) === String(x.id)); if (i >= 0) l[i] = x.data; else l.push(x.data); }
  const n = aplicarServidor(db, r, enviado);
  if (pendiente) {
    for (const x of pendiente.del) db[x.col] = (db[x.col] || []).filter((d) => idDoc(x.col, d) !== String(x.id));
    if (pendiente.set.length + pendiente.del.length) { setTimeout(guardar); avisar(`Se recuperaron ${plural(pendiente.set.length + pendiente.del.length, "cambio", "cambios")} que no habían llegado al servidor. Ya se están guardando.`); }
  }
  hasta = r.hasta; servidorMensajes = "mensajes" in r; // servidor anterior a V0.51: no guarda mensajes
  // Permisos al día: si cambiaron (permiso nuevo en una versión o en Accesos) sin volver a entrar, se toman sin cerrar la sesión.
  const c = cuentaActual();
  if (Array.isArray(r.permisos) && r.permisos.join() !== (c.permisos || []).join()) {
    try { sessionStorage.setItem(CUENTA, JSON.stringify({ ...c, permisos: r.permisos })); } catch { /* sin almacenamiento */ }
    if (!primera) mostrarApp();
  }
  if (primera && ["#mensajes", "#envios"].includes(location.hash)) PINTAR[location.hash.slice(1)](); // no se repinta solo: borraría lo que se está escribiendo

  if (!primera) { avisoTareas(tareasAntes); avisoPedidos(n); avisoPagosMp(antes); } // el pago va último: si llegan juntos, es el aviso que queda a la vista
  return primera ? 0 : n;
}
function sincronizar() {
  if (enviando) { otraVez = true; return enviando; }
  const todo = cambiosDb(db, enviado);
  if (!todo.set.length && !todo.del.length) return Promise.resolve();
  // El servidor acepta hasta 500 cambios y 2 MB por envío (ej. un Excel grande o una carga de fotos): el resto sale en el envío siguiente.
  const set = [];
  for (let i = 0, peso = 0; i < todo.set.length && set.length < 400; i++) {
    peso += JSON.stringify(todo.set[i].data).length + 200;
    if (set.length && peso > 1_800_000) break;
    set.push(todo.set[i]);
  }
  const cam = { set, del: todo.del.slice(0, Math.max(0, 400 - set.length)) };
  const quedan = cam.set.length + cam.del.length < todo.set.length + todo.del.length;
  enviando = llamar("/api/admin/lote", { set: cam.set.map(({ col, id, data }) => ({ col, id, data })), del: cam.del })
    .then((r) => { marcarEnviado(enviado, cam); renumerar(r.renumerados); if (quedan) otraVez = true; estadoGuardado(quedan ? "pendiente" : "ok"); guardarPendiente(); })
    .catch((e) => { if (e.message !== "sesion") { estadoGuardado("error"); avisar("No se pudo guardar en el servidor. Reintentamos en unos segundos."); } })
    .finally(() => { enviando = null; if (otraVez) { otraVez = false; sincronizar(); } });
  return enviando;
}
// Cambios sin mandar, guardados también en este navegador (localStorage), por cuenta y base: si se corta la señal en la feria y se
// cierra la pestaña, o vence la sesión, no se pierden; se mandan la próxima vez que esa cuenta entra.
const clavePendiente = () => `aukan_pendiente${PRUEBAS ? "_pruebas" : ""}:${cuentaActual().usuario || ""}`;
function guardarPendiente() {
  if (!API || !conSesion()) return;
  const { set, del } = cambiosDb(db, enviado);
  try {
    if (!set.length && !del.length) return localStorage.removeItem(clavePendiente());
    const guardar = (lista) => localStorage.setItem(clavePendiente(), JSON.stringify({ set: lista.map(({ col, id, data }) => ({ col, id, data })), del }));
    try { guardar(set); } catch { guardar(set.filter((x) => !JSON.stringify(x.data).includes("data:image/"))); } // sin lugar: sin las fotos nuevas
  } catch { /* sin almacenamiento */ }
}
function leerPendiente() {
  try { const p = JSON.parse(localStorage.getItem(clavePendiente())); return p && Array.isArray(p.set) && Array.isArray(p.del) ? p : null; } catch { return null; }
}
// Cartel fijo arriba mientras haya cambios que no llegaron al servidor (el aviso de 3 segundos no alcanza en la feria).
function estadoGuardado(estado) {
  const c = $("#guardado");
  if (!c) return;
  clearTimeout(estadoGuardado.t);
  if (estado === "error") {
    const n = cambiosDb(db, enviado);
    c.textContent = `Sin guardar: ${plural(n.set.length + n.del.length, "cambio", "cambios")} esperando conexión. Quedan guardados en este celular y reintentamos solos.`;
    c.className = "guardado error"; c.hidden = false;
  } else if (!c.hidden && estado === "ok") {
    c.textContent = "Guardado en el servidor ✓"; c.className = "guardado ok";
    estadoGuardado.t = setTimeout(() => { c.hidden = true; }, 3000);
  }
}
// Cerrar la pestaña con cambios sin mandar: el navegador pregunta antes.
addEventListener("beforeunload", (e) => {
  if (!API || !conSesion()) return;
  guardarPendiente();
  const n = cambiosDb(db, enviado);
  if (enviando || n.set.length || n.del.length) { e.preventDefault(); e.returnValue = ""; }
});
// Producto nuevo creado a la vez que otro en otro dispositivo, con el mismo número: el servidor lo guardó con el número libre siguiente.
// Se cambia acá también, así no se vuelve a mandar con el número viejo.
const marcaAlta = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function renumerar(lista) {
  if (!Array.isArray(lista) || !lista.length) return;
  for (const [viejo, nuevo] of lista) {
    const p = db.productos.find((x) => String(x.id) === viejo && JSON.stringify(x) === enviado.get("productos " + viejo));
    if (!p) continue;
    enviado.delete("productos " + viejo);
    p.id = nuevo;
    enviado.set("productos " + nuevo, JSON.stringify(p));
  }
  repintar();
}
// Espera a que no quede nada sin mandar (si había un envío en curso, la venta nueva va en el siguiente).
async function subirTodo() { do await sincronizar(); while (enviando); }
async function actualizar() {
  if (!API || !conSesion()) return; // también en segundo plano, para avisar pedidos nuevos
  await sincronizar();
  if (document.querySelector("dialog[open]")) return; // no cambiar datos debajo de un formulario abierto
  try { await traerServidor(); repintar(); } catch { /* reintenta en la próxima vuelta */ }
}
setInterval(actualizar, 20000);
addEventListener("visibilitychange", actualizar); // al volver a la pestaña, sin esperar los 20 s

function guardar() {
  // Oferta: nunca más unidades en oferta que stock (si se restó a mano); en 0 se apaga y vuelve el precio normal.
  for (const p of db.productos) if (p.oferta && !(p.oferta.n = Math.min(p.oferta.n || 0, p.stock || 0))) delete p.oferta;
  if (API) { clearTimeout(guardarPendiente.t); guardarPendiente.t = setTimeout(guardarPendiente, 300); return void sincronizar(); }
  try { localStorage.setItem(CLAVE_DB, JSON.stringify(db)); }
  catch { avisar("No se pudo guardar: el navegador no tiene más lugar. Probá con fotos más livianas."); }
}
// Demo: pedidos hechos en la tienda desde este navegador (ver importarPedidosWeb). Con servidor llegan solos.
function traerPedidosWeb() {
  if (API) return 0;
  const n = importarPedidosWeb(db, leerJson("aukan_pedidos_panel", []));
  avisoPedidos(n);
  return n;
}
if (!API) guardar();
addEventListener("storage", (e) => { if (e.key === "aukan_pedidos_panel" && conSesion() && traerPedidosWeb()) { guardar(); repintar(); } });
// Número de venta: con servidor se reserva al abrir el formulario (la serie es la misma que la de la tienda).
let reservado = null;
const reservarNumero = () => { if (API && reservado == null) llamar("/api/admin/numero", {}).then((r) => { reservado = String(r.numero); }).catch(() => {}); };
function numeroVenta() {
  if (!API) return nuevoNumero(db);
  const n = reservado;
  reservado = null;
  reservarNumero();
  return n;
}
// Lo vendido baja el stock y, si iba en oferta, las unidades en oferta. Al deshacer vuelven las dos.
function restarStock(p, i) { p.stock = Math.max((p.stock || 0) - i.cant, 0); if (i.oferta && p.oferta) p.oferta.n -= i.cant; }
function devolverStock(p, i) { p.stock = (p.stock || 0) + i.cant; if (i.oferta) p.oferta = { precio: i.precio, n: (p.oferta?.n || 0) + i.cant }; }
const cliente = (id) => db.clientes.find((c) => c.id === id) || { nombre: "Sin cliente", whatsapp: "" };
const usuario = (id) => db.usuarios.find((u) => u.id === id);
const medio = (id) => db.medios.find((m) => m.id === id)?.nombre || "—";
const venta = (n) => db.ventas.find((v) => v.numero === n);
const waDe = (tel) => { const d = String(tel).replace(/\D/g, ""); return d.startsWith("598") && d.length >= 11 ? d : "598" + d.replace(/^0/, ""); }; // "+598 98…" o "098…"

let avisoT;
// Con una ventana abierta, el resto de la página no se puede tocar: el aviso se mete en esa ventana
// para que su "Deshacer" funcione.
function mostrarAviso(si) {
  const a = $("#aviso");
  if (si) ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append(a);
  a.hidden = !si; a.style.translate = a.style.opacity = "";
}
// V2.08: el aviso se cierra deslizándolo hacia cualquier lado (más de 60 px); si se suelta antes, vuelve a su lugar.
{
  const a = $("#aviso"); let ini = null;
  a.addEventListener("pointerdown", (e) => { if (!e.target.closest("button, a")) { ini = [e.clientX, e.clientY]; a.setPointerCapture(e.pointerId); } });
  a.addEventListener("pointermove", (e) => {
    if (!ini) return;
    const dx = e.clientX - ini[0], dy = e.clientY - ini[1];
    a.style.translate = `${dx}px ${dy}px`; a.style.opacity = String(Math.max(1 - Math.hypot(dx, dy) / 200, .3));
  });
  const soltar = (e) => {
    if (!ini) return;
    const lejos = Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 60; ini = null;
    if (lejos) { clearTimeout(avisoT); mostrarAviso(false); } else a.style.translate = a.style.opacity = "";
  };
  a.addEventListener("pointerup", soltar); a.addEventListener("pointercancel", soltar);
}
// Si se cierra la ventana donde quedó el aviso (p. ej. Categorías, que avisa y después cierra), el aviso pasa afuera y se sigue viendo con su Deshacer.
document.addEventListener("close", (e) => { if (e.target.contains?.($("#aviso"))) ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append($("#aviso")); }, true);
// mp: cartel con los colores de Mercado Pago, para distinguir un cobro aprobado de los demás avisos (V2.08).
function avisar(t, deshacer, mp = false) {
  $("#aviso").classList.toggle("aviso-mp", mp);
  $("#aviso").replaceChildren(mp ? el("span", { className: "marca-mp", textContent: "Mercado Pago" }) : "", t, deshacer ? el("button", { type: "button", className: "link", textContent: "Deshacer", onclick: () => { deshacer(); guardar(); repintar(); mostrarAviso(false); } }) : "");
  mostrarAviso(true);
  clearTimeout(avisoT);
  avisoT = setTimeout(() => mostrarAviso(false), deshacer ? 10000 : mp ? 6000 : 3500); // Deshacer: 10 s (V1.45)
}

// --- Navegación ---
const VISTAS = { panel: "Panel principal", tareas: "Tareas pendientes", materiales: "Materiales", proveedores: "Proveedores", ventas: "Ventas y pedidos", feria: "Modo feria", pendientes: "Cuentas pendientes", clientes: "Clientes", distribuidores: "Distribuidores", eventos: "Eventos",
  productos: "Productos y precios", stock: "Stock", cupones: "Códigos de descuento", respaldos: "Respaldos", auditoria: "Auditoría", medios: "Medios de pago", usuarios: "Usuarios y comisiones", reportes: "Estadísticas", gastos: "Gastos", base: "Base de datos", mp: "Mercado Pago",
  accesos: "Accesos al panel", mensajes: "Mensajes de WhatsApp", envios: "Entregas y envíos", novedades: "Novedades a clientes", reparto: "Reparto", feedback: "Enviar feedback", tickets: "Feedback del equipo", ayuda: "Ayuda" };
const PINTAR = {};
// Grupos del menú: plegados de entrada (menos Ventas); se abren tocando el título y se recuerda en este navegador. El de la pantalla abierta siempre se ve.
const ABIERTOS = "aukan_menu_abierto";
const linksDe = (g) => { const r = []; for (let n = g.nextElementSibling; n && n.tagName === "A"; n = n.nextElementSibling) r.push(n); return r; };
const abiertos = () => { try { return JSON.parse(leerLocal(ABIERTOS) || '["Ventas"]'); } catch { return []; } }; // Ventas abierto de entrada: es lo más usado
function pintarGrupos() {
  for (const g of document.querySelectorAll(".nav-grupo")) {
    const abierto = abiertos().includes(g.textContent) || linksDe(g).some((a) => a.ariaCurrent === "page");
    g.setAttribute("aria-expanded", abierto);
    for (const a of linksDe(g)) a.classList.toggle("plegado", !abierto);
  }
}
for (const g of document.querySelectorAll(".nav-grupo")) g.addEventListener("click", () => {
  const abrir = g.getAttribute("aria-expanded") !== "true";
  const lista = abrir ? [...new Set([...abiertos(), g.textContent])] : abiertos().filter((x) => x !== g.textContent);
  try { localStorage.setItem(ABIERTOS, JSON.stringify(lista)); } catch { /* sin almacenamiento */ }
  g.setAttribute("aria-expanded", abrir);
  for (const a of linksDe(g)) a.classList.toggle("plegado", !abrir);
});
// Celular: el botón "Menú" abre y cierra la lista de secciones; elegir una la cierra.
const menuMovil = (abrir) => { $(".side").classList.toggle("menu-abierto", abrir); $("#menu-movil").setAttribute("aria-expanded", abrir); };
$("#menu-movil").addEventListener("click", () => menuMovil(!$(".side").classList.contains("menu-abierto")));
$("#nav").addEventListener("click", (e) => { if (e.target.closest("a")) menuMovil(false); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && $(".side").classList.contains("menu-abierto")) { menuMovil(false); $("#menu-movil").focus(); } });
// Estadísticas: cada informe es su propia opción del menú (#reportes-ventas, etc.) dentro de la misma pantalla (V1.48).
const INFORMES = { resumen: "Resumen", ventas: "Ventas", productos: "Productos y márgenes", resenas: "Reseñas", gastos: "Gastos", visitas: "Visitas a la tienda" };
const informe = () => { const i = location.hash.match(/^#reportes-(\w+)$/)?.[1]; return i in INFORMES ? i : "resumen"; };
const vistaActual = () => { const h = location.hash.startsWith("#reportes-") ? "reportes" : location.hash.slice(1); return h in VISTAS ? h : "panel"; };
function mostrarVista() {
  let v = vistaActual();
  if (!location.hash && puede("reparto") && !puede("ventas")) v = "reparto"; // quien solo reparte entra directo a su ruta
  if (!puede(v === "panel" || v === "tareas" || v === "feedback" || v === "ayuda" ? "" : v === "tickets" ? "base" : v === "reparto" ? "ventas reparto" : v === "envios" || v === "novedades" || v === "eventos" ? "mensajes" : v === "distribuidores" ? "clientes" : v === "stock" || v === "cupones" || v === "materiales" || v === "proveedores" ? "productos" : v === "gastos" ? "reportes" : v === "respaldos" ? "accesos+reportes" : v === "auditoria" ? "accesos" : v) || (["mp", "accesos", "base", "respaldos", "auditoria", "feedback", "tickets"].includes(v) && !API)) v = "panel";
  for (const s of document.querySelectorAll(".vista")) s.hidden = s.id !== "v-" + v;
  const aqui = v === "reportes" && informe() !== "resumen" ? "#reportes-" + informe() : "#" + v;
  for (const a of document.querySelectorAll(".nav a, .user a, .side-pie a[href^='#']")) a.ariaCurrent = a.hash === aqui ? "page" : null;
  pintarGrupos();
  const nombre = v === "reportes" ? `Estadísticas · ${INFORMES[informe()]}` : VISTAS[v];
  if (v === "reportes") { $("#rep-titulo").textContent = INFORMES[informe()]; for (const k in INFORMES) $("#rep-" + k).hidden = k !== informe(); }
  $("#crumb").textContent = nombre;
  document.title = `${nombre} · Aukan3D Gestión`;
  PINTAR[v]();
  pintarCampana(); pintarTareasN(); pintarRepartoN();
  $("#fb-flotante").hidden = !API || v === "feedback" || v === "feria"; // en feria taparía el cobro
  fbAbierto(false);
}
addEventListener("hashchange", () => { mostrarVista(); scrollTo(0, 0); });
const repintar = () => { const v = vistaActual();
  if (!["base", "mp", "accesos", "mensajes", "envios", "respaldos", "auditoria", "feedback", "tickets", "ayuda"].includes(v) && !document.activeElement?.matches("#v-reparto input, .en-linea")) PINTAR[v]();
  pintarCampana(); pintarTareasN(); pintarRepartoN(); };

// --- Campana: pedidos de la tienda en "Recibido" que todavía no se abrieron en este navegador ---
const VISTOS = PRUEBAS ? "aukan_vistos_pruebas" : "aukan_vistos"; // los números se repiten entre la base real y la de pruebas
const vistos = new Set(leerJson(VISTOS, []).map(String));
// Recibido o ya pagado: con Mercado Pago el pedido llega al panel recién cuando se acredita (en A imprimir).
const llegoPagado = (v) => v.estado === 1 && v.pagos.length && v.pagos.every((p) => p.mp);
// Solo los de la última semana: los viejos sin abrir no son "nuevos" y dejaban la campana trabada en 99+.
const nuevos = () => { const desde = Date.now() - 7 * 86400_000;
  return db.ventas.filter((v) => v.origen === "web" && (v.estado === 0 || llegoPagado(v)) && !vistos.has(String(v.numero)) && new Date(v.fecha) >= desde); };
function marcarVistos(numeros) {
  for (const n of numeros) vistos.add(String(n));
  try { localStorage.setItem(VISTOS, JSON.stringify([...vistos].slice(-500))); } catch { /* sin almacenamiento */ }
  pintarCampana();
}
function pintarCampana() {
  const lista = nuevos(), n = lista.length;
  for (const b of document.querySelectorAll("[data-campana]")) {
    const i = b.querySelector(".campana-n");
    i.hidden = !n; i.textContent = n > 99 ? "99+" : String(n);
    b.ariaLabel = n ? `Pedidos nuevos: ${n}` : "Pedidos nuevos: ninguno";
  }
  document.title = (n ? `(${n}) ` : "") + document.title.replace(/^\(\d+\+?\) /, "");
  if ($("#notis").hidden) return;
  $("#notis-todo").hidden = !n;
  $("#notis-lista").replaceChildren(...lista.slice(0, 20).map((v) => el("button", { type: "button", className: "noti",
    onclick: () => { mostrarNotis(false); abrirDetalle(v.numero); } },
    el("b", { textContent: `N° ${v.numero} · ${cliente(v.cliente).nombre}` }), el("b", { textContent: plata(totalVenta(v), v.moneda) }),
    el("small", { textContent: `${new Date(v.fecha).toLocaleString("es-UY", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · ${v.items.map((i) => `${i.cant}× ${i.nombre}`).join(", ")}` }))),
  n ? "" : el("p", { className: "vacio", textContent: "No hay pedidos nuevos. Cuando llegue uno de la tienda, aparece acá." }));
  let permiso = "denied";
  try { permiso = Notification.permission; } catch { /* sin notificaciones */ }
  $("#notis-permiso").hidden = permiso !== "default";
}
function mostrarNotis(si) {
  $("#notis").hidden = !si;
  for (const b of document.querySelectorAll("[data-campana]")) b.ariaExpanded = String(si);
  if (si) { pintarCampana(); mostrarNotisTk(false); }
}
for (const b of document.querySelectorAll("[data-campana]")) b.addEventListener("click", (e) => { e.stopPropagation(); mostrarNotis($("#notis").hidden); });
document.addEventListener("click", (e) => { if (!$("#notis").hidden && !e.target.closest("#notis")) mostrarNotis(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#notis").hidden) mostrarNotis(false); });
$("#notis-todo").addEventListener("click", () => marcarVistos(nuevos().map((v) => v.numero)));
$("#notis-permiso").addEventListener("click", async () => { try { await Notification.requestPermission(); } catch { /* sin notificaciones */ } pintarCampana(); suscribirPanel(); });
// Avisos al celular o la compu aunque el panel esté cerrado (tareas nuevas): mismo service worker que la tienda.
const deB64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
let panelSuscripto = false;
async function suscribirPanel() {
  try {
    if (panelSuscripto || !API || !conSesion() || !("PushManager" in window) || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.register(`../sw.js?api=${encodeURIComponent(API)}${PRUEBAS ? "&e=pruebas" : ""}`, { scope: "../" });
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { clave } = await (await fetch(API + conEntorno("/api/push/clave"))).json();
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64(clave) });
    }
    await llamar("/api/admin/push/alta", { endpoint: sub.endpoint });
    panelSuscripto = true;
  } catch (e) { console.warn("push", e); }
}

// --- Piezas comunes ---
// Si se pagó todo (de una o sin saldo): el mensaje al cliente dice "Pagado" en vez de "Seña".
const pagadoTodo = (v) => !aCotizar(v) && (!v.sena || !saldo(v));
const nombreEstado = (v) => ESTADOS[v.estado];
const pastilla = (v) => el("span", { className: `pill e${v.estado}`, textContent: nombreEstado(v) });
// V1.78-V1.79: el estado se cambia desde la lista (Panel principal, Ventas y el botón Empezar/Impreso de Tareas) con un mini menú
// de estados, sin abrir el pedido ("Ver pedido" o la fila lo abren). Mismas reglas que en el detalle (cambiarEstado).
function menuEstados(boton, v) {
  cerrarMenuEstados();
  const m = el("div", { className: "menu-estados", role: "menu", ariaLabel: `Estado del pedido N° ${v.numero}` },
    ...ESTADOS.map((x, i) => el("button", { type: "button", role: "menuitemradio", ariaChecked: String(i === v.estado), className: `e${i}` + (i === v.estado ? " actual" : ""),
      textContent: x, onclick: () => { cerrarMenuEstados(); cambiarEstado(v, i, false); } })));
  document.body.append(m);
  const r = boton.getBoundingClientRect(), ancho = m.offsetWidth, alto = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - ancho - 8)) + "px";
  m.style.top = (r.bottom + alto + 8 > innerHeight ? Math.max(8, r.top - alto - 4) : r.bottom + 4) + "px";
  boton.setAttribute("aria-expanded", "true");
  menuAbierto = { m, boton };
  (m.querySelector(".actual") || m.firstChild).focus();
}
let menuAbierto = null;
function cerrarMenuEstados(volver) {
  if (!menuAbierto) return;
  menuAbierto.m.remove(); menuAbierto.boton.setAttribute("aria-expanded", "false");
  if (volver && menuAbierto.boton.isConnected) menuAbierto.boton.focus();
  menuAbierto = null;
}
document.addEventListener("pointerdown", (e) => { if (menuAbierto && !menuAbierto.m.contains(e.target) && !menuAbierto.boton.contains(e.target)) cerrarMenuEstados(); });
document.addEventListener("keydown", (e) => {
  if (!menuAbierto) return;
  if (e.key === "Escape") { e.preventDefault(); cerrarMenuEstados(true); }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const bs = [...menuAbierto.m.children], i = bs.indexOf(document.activeElement);
    bs[(i + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length].focus(); }
});
addEventListener("scroll", () => cerrarMenuEstados(), true);
addEventListener("resize", () => cerrarMenuEstados());
const abreMenu = (v) => ({ ariaHasPopup: "menu", ariaExpanded: "false", onclick: (e) => { e.stopPropagation(); menuAbierto?.boton === e.currentTarget ? cerrarMenuEstados() : menuEstados(e.currentTarget, v); } });
const celdaEstado = (v) => puede("ventas pendientes") ? el("button", { type: "button", className: `pill e${v.estado}`, textContent: nombreEstado(v),
  title: "Cambiar el estado", ariaLabel: `Estado del pedido N° ${v.numero}: ${nombreEstado(v)}. Tocá para cambiarlo`, ...abreMenu(v) }) : pastilla(v);
const kpi = (titulo, valor, pista, tono = "") => el("div", { className: "kpi" },
  el("p", { textContent: titulo }), el("strong", { className: tono, textContent: valor }), pista ? el("small", { textContent: pista }) : "");
function barras(filas) { // filas: [[etiqueta, valor, texto]]
  const max = Math.max(1, ...filas.map((f) => f[1]));
  return filas.length ? el("div", { className: "barras" }, ...filas.map(([t, n, txt]) => el("div", { className: "barra" },
    el("span", { textContent: t, title: t }), el("i", { ariaHidden: "true" }, n ? el("b", { style: `width:${(n / max) * 100}%` }) : ""), el("span", { className: "num", textContent: txt }))))
    : el("p", { className: "vacio", textContent: "Sin datos en este período." });
}
function tabla(cabeza, filas, vacio, clase = "") {
  if (!filas.length) return el("p", { className: "vacio caja", textContent: vacio });
  const t = el("table", { className: "tabla " + clase },
    el("thead", {}, el("tr", {}, ...cabeza.map((c) => typeof c === "string" ? el("th", { textContent: c.replace(/^#/, ""), className: c.startsWith("#") ? "num" : "" }) : c.tagName === "TH" ? c : el("th", {}, c)))),
    el("tbody", {}, ...filas));
  ordenable(t, cabeza, clase + "|" + cabeza.filter((c) => typeof c === "string").join("|"));
  return el("div", { className: "tabla-caja" }, t);
}
// V2.09, norma de Rodrigo: toda tabla con datos se ordena tocando el encabezado (↕, otro toque invierte), como Productos.
// Ordena las filas ya armadas por lo que se lee en la celda: fechas (dd/mm/aaaa [hh:mm]), números ($ 1.234, N° 12, 5 %) o texto.
// No cuenta el texto chico de abajo (<small>) ni los botones; una columna de solo botones no se ordena. Las celdas vacías ("—") van al final.
const ordenTablas = {}; // por tabla: { i, dir }; se mantiene al repintar
function valorCelda(c) {
  let t = "";
  const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) if (!n.parentElement.closest("small, select, option, .btn")) t += n.textContent;
  t = t.replace(/\s+/g, " ").trim();
  const campo = !t && c.querySelector("input:not([type=checkbox]):not([type=file]), select"); // celda que se edita en la fila: vale lo que tiene
  if (campo) t = campo.tagName === "SELECT" ? campo.selectedOptions[0]?.textContent.trim() || "" : campo.value.trim();
  if (!t || t === "—" || t === "-") return null;
  const f = t.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\D{1,3}(\d{1,2}):(\d{2}))?/);
  if (f) return +(f[3] + f[2] + f[1] + (f[4] || "0").padStart(2, "0") + (f[5] || "00"));
  const n = t.match(/^(?:\$|USD|N°|#)?\s*(-?\d[\d.]*(?:,\d+)?)(?:\s?[%a-záéíóúñ./ ]*)(?: · .*)?$/i); // con unidad atrás: "5 %", "0,5 kg", "$ 900 / kg", "4 unidades"; "$ 400 · USD 70" vale 400
  return n ? +n[1].replace(/\./g, "").replace(",", ".") : normalizar(t);
}
function ordenable(t, cabeza, clave) {
  const filas = [...t.tBodies[0].rows];
  if (filas.some((r) => r.cells.length !== cabeza.length)) return; // filas raras (celdas unidas): se deja como viene
  const vals = filas.map((r) => [...r.cells].map(valorCelda)), ths = [...t.tHead.rows[0].cells], botones = [];
  const aplicar = () => {
    const o = ordenTablas[clave];
    for (const [i, b] of botones) {
      const activo = o?.i === i;
      b.classList.toggle("activo", activo); b.lastChild.textContent = activo ? (o.dir > 0 ? " ↑" : " ↓") : " ↕";
      ths[i].ariaSort = activo ? (o.dir > 0 ? "ascending" : "descending") : "none";
    }
    if (!o) return;
    const idx = filas.map((_, k) => k).sort((a, b) => {
      const x = vals[a][o.i], y = vals[b][o.i];
      if (x === null || y === null) return (x === null) - (y === null);
      if (typeof x !== typeof y) return typeof x === "number" ? -1 : 1;
      return o.dir * (typeof x === "number" ? (x > y) - (x < y) : x.localeCompare(y, "es", { numeric: true }));
    });
    t.tBodies[0].append(...idx.map((k) => filas[k]));
  };
  cabeza.forEach((c, i) => {
    if (typeof c !== "string" || !c.replace(/^#/, "") || vals.every((v) => v[i] === null)) return;
    const nombre = c.replace(/^#/, ""), num = vals.some((v) => typeof v[i] === "number");
    const b = el("button", { type: "button", className: "orden", ariaLabel: `Ordenar por ${nombre}`, title: "Ordenar",
      onclick: () => { const o = ordenTablas[clave]; ordenTablas[clave] = { i, dir: o?.i === i ? -o.dir : num ? -1 : 1 }; aplicar(); } }, nombre, el("span", { ariaHidden: "true", textContent: " ↕" }));
    ths[i].replaceChildren(b); botones.push([i, b]);
  });
  if (ordenTablas[clave]?.i >= cabeza.length) delete ordenTablas[clave];
  aplicar();
}
const td = (t, cls = "") => el("td", { className: cls }, t);
// N° de operación de Mercado Pago de un pago: se toca para copiarlo y buscarlo en Mercado Pago (Actividad).
const opMp = (id, texto = `MP ${id}`) => el("button", { type: "button", className: "op-mp", textContent: texto, title: "Copiar el número de operación de Mercado Pago",
  onclick: async (e) => { e.stopPropagation(); const b = e.currentTarget; try { await navigator.clipboard.writeText(String(id)); b.textContent = "Copiado"; } catch { b.textContent = String(id); } setTimeout(() => { b.textContent = texto; }, 1500); } });
// V2.08: estado en vivo de los cobros de Mercado Pago del pedido (también los pendientes o rechazados, que no quedan como pago).
function mpEnVivo(v) {
  const caja = el("div", { className: "mp-vivo" }, el("p", { className: "sub chico", textContent: "Mercado Pago: consultando…" }));
  llamar(`/api/admin/mp/pedido?n=${encodeURIComponent(v.numero)}`).then((r) => {
    if (!r.configurado || !r.pagos.length) return caja.remove();
    caja.replaceChildren(el("p", { className: "sub chico", textContent: "Mercado Pago (en vivo)" }), ...r.pagos.flatMap((x) => {
      const [txt, tono] = ESTADO_MP[x.estado] || [x.estado, "e4"];
      const parcial = x.devuelto > 0 && x.estado !== "refunded" ? ` · devolvió ${plata(x.devuelto, x.moneda)}` : "";
      const motivo = x.estado !== "approved" && (DETALLE_MP[x.detalle] || x.detalle); // el motivo a la vista: por qué no entró la plata
      return [el("p", { className: "linea", textContent: `${fecha(x.fecha)}${parcial} ` },
        el("span", { className: `pill ${tono}`, textContent: txt }), opMp(x.id), el("b", { textContent: plata(x.monto, x.moneda) })),
        motivo ? el("p", { className: "sub chico mp-motivo", textContent: motivo }) : ""];
    }));
  }).catch((e) => { if (e.message === "sesion") return; caja.replaceChildren(el("p", { className: "sub chico", textContent: "Mercado Pago no respondió: abrí el pedido de nuevo en un rato." })); });
  return caja;
}
// Motivos más comunes de Mercado Pago, en criollo (se ven debajo del estado).
const DETALLE_MP = { accredited: "Acreditado", pending_contingency: "Mercado Pago lo está procesando", pending_review_manual: "En revisión manual de Mercado Pago",
  pending_waiting_payment: "Esperando que pague (Abitab/Redpagos)", cc_rejected_insufficient_amount: "Sin saldo suficiente", cc_rejected_bad_filled_security_code: "Código de seguridad mal",
  cc_rejected_bad_filled_date: "Vencimiento mal", cc_rejected_bad_filled_other: "Datos de tarjeta mal", cc_rejected_call_for_authorize: "Tiene que autorizarlo con el banco",
  cc_rejected_high_risk: "Rechazado por seguridad", cc_rejected_other_reason: "El banco lo rechazó", expired: "Venció sin pagar", by_collector: "Lo hizo Aukan3D (devolución o cancelación)", by_payer: "Lo canceló el cliente" };
const opsMp = (v) => v.pagos.filter((p) => p.mp).map((p) => opMp(p.mp));
function filaVenta(v, extra = [], soloLectura = false) {
  const est = soloLectura ? pastilla(v) : celdaEstado(v);
  const tr = el("tr", { className: "clic", tabIndex: 0, ariaLabel: `Abrir pedido ${v.numero}` },
    td(el("span", {}, el("b", { textContent: `N° ${v.numero}` }), el("small", { textContent: `${esVenta(v) ? "Venta" : "Pedido"} · ${tipoVenta(v)}` }))),
    td(fecha(v.fecha)), td(cliente(v.cliente).nombre),
    td(aCotizar(v) ? el("span", { className: "pill e0", textContent: "A cotizar" }) : el("span", {}, plata(totalVenta(v), v.moneda), saldo(v) ? el("small", { className: "saldo-mini ambar", textContent: `Saldo ${plata(saldo(v), v.moneda)}` }) : ""), "num"),
    td(saldo(v) ? plata(saldo(v), v.moneda) : "—", "num" + (saldo(v) ? " ambar" : "")), td(opsMp(v).length ? el("span", { className: "estado-mp" }, est, ...opsMp(v)) : est), ...extra);
  tr.addEventListener("click", (e) => { if (!e.target.closest("button, a")) abrirDetalle(v.numero); });
  tr.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === tr) abrirDetalle(v.numero); });
  return tr;
}
const CAB_VENTAS = ["Pedido", "Fecha", "Cliente", "#Total", "#Saldo", "Estado"];
// V1.80: botones de cada pedido, iguales en Tareas y en Ventas: Ver pedido, el estado (abre el mini menú de estados) y Eliminar (doble confirmación).
// V1.81: el botón dice el estado actual del pedido (Rodrigo: si está En impresión no puede decir "Impreso"). En Ventas la columna Estado queda solo lectura.
const PASO = ["btn chico btn-estado", "btn chico btn-estado", "btn chico lleno-ok btn-estado", "btn chico lleno-ok btn-estado", "btn sec chico btn-estado"];
const accionesPedido = (v) => el("span", { className: "acciones" }, el("button", { type: "button", className: "btn sec chico", textContent: "Ver pedido", onclick: () => abrirDetalle(v.numero) }),
  puede("ventas pendientes") ? el("button", { type: "button", className: PASO[v.estado], textContent: nombreEstado(v),
    ariaLabel: `Cambiar el estado del pedido N° ${v.numero} (ahora ${nombreEstado(v)})`, title: "Elegir el estado", ...abreMenu(v) }) : "", botonEliminarVenta(v));
// Comprobante del pedido: abre la impresión, donde también se guarda como PDF ("Guardar como PDF").
const botonImp = (v, formato, texto, nombre) => el("button", { type: "button", className: "btn sec chico", textContent: texto, title: `Comprobante ${nombre}: imprimir o guardar como PDF`,
  ariaLabel: `Comprobante del pedido ${v.numero} en ${nombre}`, onclick: () => imprimirPedido(v.numero, formato) });
const celdaComprobante = (v) => td(el("span", { className: "imp-formatos" }, botonImp(v, "a4", "A4", "A4"), botonImp(v, "80", "80 mm", "ticket para impresora térmica de 80 mm")), "num");

// --- Panel principal ---
// Avisos del día a día arriba del panel principal: enlaces a la pantalla donde se resuelven.
function pintarAlertas() {
  const a = [];
  const tareas = porHacer().length + paraImprimir().length;
  if (tareas) a.push([`${plural(tareas, "tarea")} por hacer (impresiones, modelos para mandar).`, "#tareas", "Ver"]);
  if (puede("productos")) {
    const listos = db.avisos.filter((x) => !x._borrado && !x.avisado && productoDe(x.producto)?.stock > 0).length;
    if (listos) a.push([`${plural(listos, "cliente")} ${listos === 1 ? "espera" : "esperan"} aviso: ya tenés stock de lo que pidieron.`, "#stock", "Avisar"]);
    const bajos = db.productos.filter(bajoMinimo);
    const mat = db.materiales.filter(bajoMinimo);
    if (mat.length) a.push([`Por agotarse: ${mat.length === 1 ? mat[0].nombre : plural(mat.length, "material", "materiales")}. Hay que comprar.`, "#materiales", "Ver", () => { $("#materiales-filtro").value = "bajo"; }]);
    if (bajos.length) a.push([`Stock bajo: ${bajos.length === 1 ? bajos[0].nombre + " tiene" : plural(bajos.length, "producto") + " tienen"} menos que el mínimo.`, "#stock", "Ver", () => { $("#stock-filtro").value = "bajo"; }]);
  }
  if (API && !PRUEBAS && puede("accesos+reportes")) {
    if (respaldos === null) { respaldos = []; traerRespaldos().then(pintarAlertas); }
    const r = respaldos[0];
    if (r && r.fecha > (leerLocal(BAJADO) || "")) a.push([`Hay un respaldo nuevo de la base (${r.fecha.split("-").reverse().join("/")}). Bajalo a tu PC para tener una copia.`, "#respaldos", "Bajar"]);
  }
  $("#panel-alertas").replaceChildren(...a.map(([t, href, accion, antes]) => el("p", { className: "alerta" }, el("span", { textContent: t }), el("a", { href, textContent: accion, onclick: antes }))));
}
PINTAR.panel = () => {
  pintarAlertas();
  const r = resumenMes(db, mesActual());
  const pendiente = porMoneda(db.ventas, saldo);
  const curso = db.ventas.filter((v) => v.estado < 4);
  $("#panel-sub").textContent = `Resumen de ${nombreMes(mesActual())}.`;
  $("#kpis").replaceChildren(
    kpi("Vendido este mes", plata(r.vendido.UYU), `${plural(r.ventas.filter((v) => !aCotizar(v)).length, "venta")}${r.vendido.USD ? ` · ${plata(r.vendido.USD, "USD")}` : ""}`),
    kpi("Cobrado este mes", plata(r.cobrado.UYU), r.cobrado.USD ? plata(r.cobrado.USD, "USD") : "Pesos", "verde"),
    kpi("Pendiente de cobro", plata(pendiente.UYU), `${plural(db.ventas.filter(saldo).length, "venta")} con saldo`, "ambar"),
    kpi("Pedidos en curso", String(curso.length), plural(curso.filter((v) => v.estado === 3).length, "listo", "listos") + " para entregar"));
  $("#embudo").replaceChildren(barras(ESTADOS.slice(0, 4).map((e, i) => { const n = curso.filter((v) => v.estado === i).length; return [e, n, String(n)]; })));
  const unidades = {};
  for (const v of r.ventas) for (const i of v.items) unidades[i.nombre] = (unidades[i.nombre] || 0) + i.cant;
  $("#top").replaceChildren(barras(Object.entries(unidades).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, c]) => [n, c, String(c)])));
  $("#ultimas").replaceChildren(tabla([...CAB_VENTAS, "#Comprobante"], db.ventas.slice(0, 6).map((v) => filaVenta(v, [celdaComprobante(v)])), "Todavía no hay ventas.", "t-ventas"));
};

// --- Ventas ---
$("#ventas-estado").append(...ESTADOS.map((e, i) => el("option", { value: i, textContent: e })), el("option", { value: "saldo", textContent: "Con saldo pendiente" }));
for (const id of ["#ventas-q", "#ventas-estado", "#ventas-origen", "#ventas-desde", "#ventas-hasta"]) $(id).addEventListener("input", () => PINTAR.ventas());
const ventasFiltradas = () => {
  const q = normalizar($("#ventas-q").value.trim()), est = $("#ventas-estado").value, org = $("#ventas-origen").value;
  return db.ventas.filter((v) => (!org || (org === "venta" ? esVenta(v) : org === "pedido" ? !esVenta(v) : v.origen === org)) && enRango(v.fecha, $("#ventas-desde").value, $("#ventas-hasta").value)
    && (est === "" || (est === "saldo" ? saldo(v) > 0 : v.estado === +est))
    && (!q || normalizar([v.numero, cliente(v.cliente).nombre, ...v.items.map((i) => i.nombre)].join(" ")).includes(q)));
};
// El CSV baja exactamente lo que se ve con los filtros (fechas, estado, origen y búsqueda).
$("#ventas-csv").addEventListener("click", () => {
  const lista = ventasFiltradas();
  if (!lista.length) return avisar("No hay ventas con esos filtros para descargar.");
  const d = $("#ventas-desde").value, h = $("#ventas-hasta").value;
  bajarArchivo(new Blob([aCsv(ventasAFilas(db, lista))], { type: "text/csv;charset=utf-8" }), `ventas-aukan3d${d ? "-desde-" + d : ""}${h ? "-hasta-" + h : ""}.csv`);
});
// V2.09: en Ventas y pedidos el encabezado ordena, igual que en Productos (Estado queda oculta y sin orden).
const COLS_VENTAS = { numero: ["Pedido", (v) => String(v.numero)], fecha: ["@Fecha", (v) => Date.parse(v.fecha) || 0], cliente: ["Cliente", (v) => cliente(v.cliente).nombre],
  total: ["#Total", (v) => (aCotizar(v) ? -Infinity : totalVenta(v))], saldo: ["#Saldo", (v) => saldo(v)] };
PINTAR.ventas = () => {
  const lista = ordenar("ventas", COLS_VENTAS, ventasFiltradas());
  $("#ventas-lista").replaceChildren(tabla([...Object.keys(COLS_VENTAS).map((k) => cabezaOrden("ventas", COLS_VENTAS, k)), "Estado", "#Comprobante", ""], lista.map((v) => filaVenta(v, [celdaComprobante(v), td(accionesPedido(v), "num")], true)), "No hay ventas con esos filtros.", "t-ventas t-ventas-acc"));
};

// Hoja del pedido para imprimir (o guardar como PDF), en A4 o en ticket de 80 mm. Se arma en #imprimir y el CSS de
// impresión oculta todo lo demás; el tamaño de hoja sale de la clase (página con nombre en admin.css).
const FORMATO = "aukan_formato_imp";
function imprimirPedido(numero, formato = leerLocal(FORMATO) || "a4", extra = {}) {
  try { localStorage.setItem(FORMATO, formato); } catch { /* sin almacenamiento */ }
  const v = venta(numero), c = cliente(v.cliente), ticket = formato === "80";
  const linea = (t, b) => el("p", { className: "linea", textContent: t }, el("b", { textContent: b }));
  const hora = new Date(v.fecha).toLocaleString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  $("#imprimir").className = ticket ? "ticket80" : "";
  $("#imprimir").replaceChildren(
    el("header", {}, el("img", { src: "../logo-comprobante.webp", alt: "" }), el("div", {}, el("h1", { textContent: ticket ? "AUKAN3D" : `Pedido N° ${v.numero}` }),
      el("p", { textContent: ticket ? `Venta N° ${v.numero} · ${hora}` : `${fecha(v.fecha)} · ${tipoVenta(v)} · ${ESTADOS[v.estado]}` }))),
    v.origen === "feria" && ticket ? "" : el("div", { className: "bloque" }, el("h2", { textContent: "Cliente" }), el("p", { textContent: c.nombre || "—" }),
      c.whatsapp ? el("p", { textContent: `WhatsApp ${c.whatsapp}` }) : "", v.entrega ? el("p", { textContent: `Entrega: ${v.entrega}` }) : ""),
    el("h2", { textContent: "Productos" }),
    el("table", {}, el("tbody", {}, ...v.items.map((i) => el("tr", {},
      td(`${i.cant} x ${i.nombre}`), td(plata(i.precio * i.cant, v.moneda), "num"))))),
    linea("Total", plata(totalVenta(v), v.moneda)),
    ...v.pagos.map((p) => linea(`Pago ${medio(p.medio)}${p.mp ? ` · Op. ${p.mp}` : ""}${p.devuelto ? " · devuelto" : ""}`, plata(p.monto, v.moneda))),
    extra.recibido ? linea("Recibido", plata(extra.recibido, v.moneda)) : "", extra.recibido > totalVenta(v) ? linea("Vuelto", plata(extra.recibido - totalVenta(v), v.moneda)) : "",
    linea("Saldo", saldo(v) ? plata(saldo(v), v.moneda) : "Pagado"),
    v.nota ? el("p", { className: "nota", textContent: `Nota: ${v.nota}` }) : "",
    el("p", { className: "pie-imp", textContent: ticket ? "¡Gracias por tu compra! · Instagram @aukan3d" : "Aukan3D · Montevideo, Uruguay · Este comprobante no es una factura." }));
  if (ticket) altoTicket();
  print();
}
// El rollo de 80 mm no tiene alto fijo: medimos el ticket y ajustamos la hoja para que no salga papel en blanco.
// Hoja de estilos construida por JS (no es un <style> en línea, así que la CSP lo permite).
const hojaTicket = typeof CSSStyleSheet === "function" && document.adoptedStyleSheets ? new CSSStyleSheet() : null;
if (hojaTicket) document.adoptedStyleSheets = [...document.adoptedStyleSheets, hojaTicket];
function altoTicket() {
  if (!hojaTicket) return;
  const caja = $("#imprimir"); caja.classList.add("midiendo", "ticket80");
  const mm = Math.ceil(caja.getBoundingClientRect().height * 25.4 / 96) + 10;
  caja.classList.remove("midiendo");
  hojaTicket.replaceSync(`@page ticket { size: 80mm ${Math.max(mm, 60)}mm; margin: 2mm 4mm; }`);
}
// Botones "A4" y "80 mm" (detalle del pedido y última venta de feria).
const botonesImp = (numero, extra) => el("span", { className: "imp-formatos" },
  el("button", { type: "button", className: "btn sec chico", textContent: "Imprimir A4", onclick: () => imprimirPedido(numero, "a4", extra) }),
  el("button", { type: "button", className: "btn sec chico", textContent: "Ticket 80 mm", title: "Ticket para impresora térmica de 80 mm", onclick: () => imprimirPedido(numero, "80", extra) }));

// Mensaje de WhatsApp para avisar al cliente que su pedido cambió de estado (sale desde el WhatsApp de quien toca).
// Link a "Historial de compras" de la tienda, donde el cliente deja la reseña de un pedido entregado.
const LINK_RESENA = new URL("../#historial", location.href).href;
const mensajeEstado = (v, nombre) => mensajeDe(db, v, nombre, plata, { resena: LINK_RESENA }); // textos editables en la pantalla Mensajes
const i18nEstado = (v) => ESTADOS[v.estado];
let recienCambiado = null; // { numero, estado }: muestra "Avisarle por WhatsApp" después de cambiar el estado
// Detalle de una venta: estado, pagos, WhatsApp.
function abrirDetalle(numero) {
  const v = venta(numero), c = cliente(v.cliente), d = $("#d-detalle");
  if (!vistos.has(String(v.numero))) marcarVistos([v.numero]);
  $("#d-detalle-t").textContent = `Pedido N° ${v.numero}`;
  $("#detalle-imp").replaceChildren(botonesImp(v.numero));
  const pasos = el("ol", { className: "pasos" }, ...ESTADOS.map((e, i) => el("li", {},
    el("button", { type: "button", className: i < v.estado ? "hecho" : i === v.estado ? "actual" : "", ariaCurrent: i === v.estado ? "step" : null,
      textContent: e, onclick: () => cambiarEstado(v, i) }))));
  const msg = `¡Hola, ${c.nombre.split(" ")[0]}! Te escribimos de Aukan3D por tu pedido N° ${v.numero}: ${ESTADOS[v.estado].toLowerCase()}.`
    + (saldo(v) ? ` Saldo a pagar: ${plata(saldo(v), v.moneda)}.` : "");
  const avisoEstado = recienCambiado?.numero === v.numero && recienCambiado.estado === v.estado ? mensajeEstado(v, c.nombre.split(" ")[0]) : "";
  $("#detalle-cuerpo").replaceChildren(
    avisoEstado && c.whatsapp ? el("div", { className: "aviso-wa" },
      el("p", {}, el("b", { textContent: `Pasó a ${i18nEstado(v)}. ` }), "Avisale al cliente:"), el("p", { className: "sub chico", textContent: avisoEstado }),
      el("a", { className: "btn chico", href: `https://wa.me/${waDe(c.whatsapp)}?text=${encodeURIComponent(avisoEstado)}`, target: "_blank", rel: "noopener",
        textContent: "Avisarle por WhatsApp", onclick: () => { recienCambiado = null; setTimeout(() => abrirDetalle(v.numero), 300); } })) : "",
    el("p", { className: "sub detalle-cab", textContent: `${fecha(v.fecha)} · ${tipoVenta(v)}${usuario(v.vendedor) ? ` · Vendió ${usuario(v.vendedor).nombre}` : ""} · ${v.entrega}` },
      puede("ventas feria") ? el("button", { type: "button", className: "btn sec chico", textContent: "Editar datos", onclick: () => abrirEditarPedido(v) }) : ""),
    el("h3", { textContent: "Estado" }), el("p", { className: "sub chico", textContent: "Tocá un paso para cambiarlo." }), pasos,
    el("div", { className: "detalle-grid" },
      el("div", {}, el("h3", { textContent: "Cliente" }), el("p", { textContent: c.nombre }),
        c.whatsapp ? el("p", { className: "sub", textContent: `WhatsApp ${c.whatsapp}` }) : "", c.zona ? el("p", { className: "sub", textContent: c.zona }) : "",
        c.whatsapp ? el("a", { className: "btn sec chico", href: `https://wa.me/${waDe(c.whatsapp)}?text=${encodeURIComponent(msg)}`, target: "_blank", rel: "noopener", textContent: "Escribirle por WhatsApp" }) : ""),
      el("div", {}, el("h3", { textContent: "Pagos" }),
        ...(v.pagos.length ? v.pagos.map((p) => el("p", { className: "linea", textContent: `${fecha(p.fecha)} · ${medio(p.medio)}${p.devuelto ? " · devuelto por Mercado Pago" : ""}` }, p.mp ? opMp(p.mp) : "", el("b", { textContent: plata(p.monto, v.moneda) })))
          : [el("p", { className: "sub", textContent: "Todavía no pagó nada." })]),
        API && !aCotizar(v) ? mpEnVivo(v) : "",
        el("p", { className: "linea total-linea", textContent: "Saldo" }, el("b", { className: saldo(v) || aCotizar(v) ? "ambar" : "verde", textContent: aCotizar(v) ? "Falta el precio" : saldo(v) ? plata(saldo(v), v.moneda) : "Pagado" })),
        saldo(v) ? el("div", { className: "acciones-pago" }, el("button", { type: "button", className: "btn chico", textContent: "Registrar pago", onclick: () => abrirPago(numero) }),
          API ? el("button", { type: "button", className: "btn sec chico", textContent: "Cobrar con QR", onclick: () => abrirQr(numero) }) : "") : "")),
    el("h3", { textContent: "Productos" }),
    aCotizar(v) ? el("p", { className: "sub chico", textContent: "Solicitud de presupuesto desde la tienda: el cliente no pagó nada. Cuando acuerden el precio por WhatsApp, cargalo acá (precio por unidad) y después cobrá como cualquier pedido." }) : "",
    v.presupuesto && v.nota ? el("div", { className: "nota pide" }, el("b", { textContent: "Lo que pidió el cliente" }), el("p", { textContent: v.nota })) : "",
    el("table", { className: "tabla" }, el("tbody", {}, ...v.items.map((i) => el("tr", {}, td(`${i.cant} x ${i.nombre}`), i.cotizar ? td(precioACotizar(v, i), "num") : td(plata(i.precio * i.cant, v.moneda), "num")))),
      el("tfoot", {}, el("tr", {}, td("Total"), td(plata(totalVenta(v), v.moneda), "num")))),
    v.nota && !v.presupuesto ? el("p", { className: "nota", textContent: `Nota: ${v.nota}` }) : "",
    resenaDe(v.numero) ? el("div", { className: "resena-detalle" }, el("h3", { textContent: "Reseña del cliente" }), tarjetaResena(resenaDe(v.numero))) : "",
    puede("ventas") ? el("p", { className: "detalle-eliminar" }, botonEliminarVenta(v)) : "");
  if (!d.open) d.showModal();
}

// V1.63: eliminar una venta o pedido, con doble confirmación. Lo que conlleva: vuelve el stock que descontó (ventas del panel), se van sus pagos
// anotados (Estadísticas, caja de feria, comisiones y cupón usado se recalculan solos) y queda "Borró pedido" en la Auditoría (lo anota el servidor).
// Con un pago de Mercado Pago sin devolver no se puede: la plata entró y el pedido es su comprobante.
// shortcut: en pedidos de la tienda no vuelven las unidades en oferta que tomó (igual que Editar datos); si hace falta, se corrigen en la ficha.
const botonEliminarVenta = (v) => puede("ventas") ? el("button", { type: "button", className: "btn sec chico peligro", textContent: "Eliminar",
  ariaLabel: `Eliminar el pedido N° ${v.numero}`, onclick: () => pedirEliminarVenta(v) }) : "";
function pedirEliminarVenta(v) {
  if (pagoMpVivo(v)) return avisar(`El pedido N° ${v.numero} tiene un pago de Mercado Pago. Devolvelo primero desde Mercado Pago; cuando acá figure "devuelto", lo podés eliminar.`);
  const pagado = cobrado(v), stock = devuelveStock(v) && v.items.some((i) => productoDe(i.id));
  const conlleva = [pagado ? `Se borran sus pagos anotados (${plata(pagado, v.moneda)}): dejan de contar en Estadísticas${v.caja ? ", en la caja de feria" : ""} y en las comisiones.` : "No tiene pagos anotados.",
    stock ? "Las unidades que descontó vuelven al stock." : "No mueve el stock (los pedidos de la tienda no lo descuentan).",
    paraImprimir().includes(v) ? "Sale de Tareas pendientes." : ""].filter(Boolean).join(" ");
  confirmar(`¿Eliminar el pedido N° ${v.numero}?`, `${cliente(v.cliente).nombre} · ${plata(totalVenta(v), v.moneda)}. ${conlleva}`, "Seguir",
    () => setTimeout(() => confirmar(`¿Seguro? Se elimina el pedido N° ${v.numero}`, "Es el último paso. Queda anotado en la Auditoría y tenés 10 segundos para tocar Deshacer en el aviso.",
      `Sí, eliminar N° ${v.numero}`, () => eliminarVenta(v))));
}
function eliminarVenta(v) {
  const i = db.ventas.indexOf(v), stock = devuelveStock(v);
  if (i < 0) return;
  const mover = (f) => { if (stock) for (const it of v.items) { const p = productoDe(it.id); if (p) f(p, it); } };
  db.ventas.splice(i, 1); mover(devolverStock);
  if ($("#d-detalle").open) $("#d-detalle").close();
  guardar(); repintar();
  avisar(`Eliminamos el pedido N° ${v.numero}.${stock ? " El stock volvió." : ""}`, () => { db.ventas.splice(i, 0, v); mover(restarStock); });
}

// Editar un pedido ya llegado (V1.35): datos del cliente, entrega, nota y cantidades. Todo pasa por guardar(), así queda en la Auditoría.
const fep = $("#f-editar-pedido");
let pedidoEdit = null;
// Las cantidades no se tocan en ventas de feria ni en pedidos entregados (ya salieron).
const cantidadesFijas = (v) => v.origen === "feria" || v.estado >= 4;
function abrirEditarPedido(v) {
  pedidoEdit = v;
  const c = cliente(v.cliente), [tipo, ...resto] = (v.entrega || "").split(" · ");
  fep.reset(); $("#editar-pedido-error").textContent = "";
  $("#d-editar-pedido-t").textContent = `Editar pedido N° ${v.numero}`;
  for (const k of ["nombre", "whatsapp", "email"]) fep[k].value = c[k] || "";
  // Quien no ve los datos de clientes (feria) no ve ni cambia el WhatsApp ni el correo: el servidor los conserva.
  fep.whatsapp.closest("label").hidden = fep.email.closest("label").hidden = !puede("ventas pendientes clientes reportes");
  if (![...fep.entrega.options].some((o) => o.value === tipo)) fep.entrega.append(el("option", { textContent: tipo }));
  $("#puntos-retiro").replaceChildren(...puntosActivos(puntosGuardados()).map((n) => new Option(n)));
  fep.entrega.value = tipo; fep.donde.value = resto.join(" · "); fep.nota.value = v.nota || "";
  // V1.55: el vendedor se puede corregir (la comisión pasa al nuevo). Una cuenta ligada a un vendedor solo lo cambia si maneja Usuarios y comisiones.
  fep.vendedor.replaceChildren(el("option", { value: "", textContent: "Sin vendedor" }), ...db.usuarios.map((u) => el("option", { value: u.id, textContent: u.nombre })));
  if (v.vendedor && !usuario(v.vendedor)) fep.vendedor.append(el("option", { value: v.vendedor, textContent: "(vendedor borrado)" }));
  fep.vendedor.value = v.vendedor || ""; fep.vendedor.disabled = !!miVendedor() && !tiene("usuarios");
  // V2.03: fecha (no a futuro) y medio de cada pago. Los de Mercado Pago no se tocan: el medio lo puso Mercado Pago.
  // Solo con permiso de Ventas (el modo feria no los cambia): mueven Estadísticas, cierres y comisiones.
  fep.fecha.value = diaLocal(new Date(v.fecha)); fep.fecha.max = hoy(); fep.fecha.disabled = !puede("ventas");
  const pagos = puede("ventas") ? v.pagos.map((p, n) => [p, n]).filter(([p]) => !p.mp) : [];
  $("#editar-pagos-caja").hidden = !pagos.length;
  $("#editar-pagos").replaceChildren(...pagos.map(([p, n]) => {
    const sel = el("select", { dataset: { n }, ariaLabel: `Medio del pago de ${plata(p.monto, v.moneda)}` });
    opcionesMedios(sel);
    if (!db.medios.some((m) => m.id === p.medio)) sel.append(el("option", { value: p.medio, textContent: medio(p.medio) }));
    sel.value = p.medio;
    return el("label", { className: "editar-item" }, el("span", { textContent: `${fecha(p.fecha)} · ${plata(p.monto, v.moneda)}` }), sel);
  }));
  const fijas = cantidadesFijas(v);
  $("#editar-items").replaceChildren(fijas ? el("p", { className: "sub chico", textContent: v.origen === "feria" ? "Las ventas de feria no cambian cantidades." : "El pedido ya se entregó: las cantidades no se cambian." }) : "",
    ...v.items.map((i, n) => (i.id === DESCUENTO ? "" : el("label", { className: "editar-item" }, el("span", { textContent: i.nombre }),
      el("input", { type: "number", min: 0, max: 999, step: 1, inputMode: "numeric", value: i.cant, dataset: { n }, disabled: fijas, ariaLabel: `Cantidad de ${i.nombre}` })))),
    fijas ? "" : el("p", { className: "sub chico", textContent: "0 saca el producto del pedido. El total no puede quedar por debajo de lo que ya se cobró." }));
  $("#d-editar-pedido").showModal();
}
fep.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const v = pedidoEdit, error = (t) => { e.preventDefault(); $("#editar-pedido-error").textContent = t; };
  const d = Object.fromEntries(["nombre", "whatsapp", "email", "donde", "nota"].map((k) => [k, fep[k].value.trim()]));
  if (!d.nombre) return error("Poné el nombre del cliente.");
  if (d.whatsapp && !/^\+?[0-9 ]{8,20}$/.test(d.whatsapp)) return error("El WhatsApp tiene que tener solo números (ej. 099 123 456).");
  if (d.email && !fep.email.checkValidity()) return error("Revisá el correo.");
  if (!fep.fecha.disabled && (!fep.fecha.value || fep.fecha.value > hoy())) return error("Poné una fecha de hoy o anterior.");
  let cambio = null;
  if (!cantidadesFijas(v)) {
    cambio = editarCantidades(v, Object.fromEntries([...$("#editar-items").querySelectorAll("input")].map((x) => [x.dataset.n, x.value])));
    if (cambio.error) return error(`${cambio.error} (${plata(cobrado(v), v.moneda)})`);
  }
  const c = db.clientes.find((x) => x.id === v.cliente);
  if (c) Object.assign(c, { nombre: d.nombre, whatsapp: d.whatsapp, email: d.email });
  Object.assign(v, { entrega: fep.entrega.value + (d.donde ? " · " + d.donde : ""), nota: d.nota });
  if (!fep.vendedor.disabled && fep.vendedor.value !== (v.vendedor || "")) Object.assign(v, { vendedor: fep.vendedor.value, comision: usuario(fep.vendedor.value)?.comision ?? 0 });
  for (const sel of $("#editar-pagos").querySelectorAll("select")) v.pagos[sel.dataset.n].medio = sel.value;
  if (!fep.fecha.disabled) { cambiarFecha(v, fep.fecha.value); db.ventas.sort((a, b) => b.fecha.localeCompare(a.fecha)); }
  if (cambio) {
    v.items = cambio.items;
    // Las ventas del panel descontaron stock al guardarse: se mueve la diferencia. Los pedidos de la tienda no lo tocan.
    // shortcut: en pedidos de la tienda no se tocan las unidades en oferta; si hace falta, se corrigen en la ficha.
    if (v.origen === "local") cambio.antes.forEach((i, n) => {
      const p = productoDe(i.id), dif = cambio.despues[n].cant - i.cant;
      if (p && dif > 0) restarStock(p, { ...i, cant: dif }); else if (p && dif < 0) devolverStock(p, { ...i, cant: -dif });
    });
  }
  if (v.reparto && !v.reparto.entregado) Object.assign(v.reparto, { dir: dirReparto(v, c), tel: d.whatsapp });
  guardar(); repintar(); abrirDetalle(v.numero);
  avisar(`Pedido N° ${v.numero}: datos guardados.`);
});

// Solicitud de presupuesto (V1.32): productos sin precio pedidos desde la tienda. El precio acordado se carga en el detalle.
const aCotizar = (v) => v.items.some((i) => i.cotizar && !i.precio);
function precioACotizar(v, i) {
  const campo = el("input", { type: "number", min: 1, step: 1, inputMode: "numeric", value: i.precio || "", className: "precio-cotizar", ariaLabel: `Precio por unidad de ${i.nombre}`, placeholder: "Precio c/u" });
  const listo = () => {
    const n = Math.round(+campo.value);
    if (!(n > 0)) return avisar("Poné el precio por unidad (un número mayor que 0).");
    const antes = i.precio; i.precio = n; guardar(); repintar(); abrirDetalle(v.numero);
    avisar(`Pedido N° ${v.numero}: precio cargado, total ${plata(totalVenta(v), v.moneda)}.`, () => { i.precio = antes; guardar(); repintar(); if ($("#d-detalle").open) abrirDetalle(v.numero); });
  };
  campo.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); listo(); } });
  return el("span", { className: "cotizar" }, i.precio ? el("small", { textContent: plata(i.precio * i.cant, v.moneda) }) : "", campo,
    el("button", { type: "button", className: "btn chico", textContent: i.precio ? "Cambiar" : "Guardar precio", onclick: listo }));
}

// Reseñas que dejan los clientes desde la tienda (una por pedido entregado).
const resenaDe = (numero) => (db.resenas || []).find((r) => r.id === String(numero) && !r._borrado);
const estrellasTxt = (n) => "★".repeat(n) + "☆".repeat(5 - n);
const tarjetaResena = (r, conPedido = false) => el("div", { className: "resena" },
  el("p", { className: "resena-cab" }, el("span", { className: "estrellas", textContent: estrellasTxt(r.estrellas), ariaLabel: `${r.estrellas} de 5 estrellas`, role: "img" }),
    el("small", { textContent: [fecha(r.fecha), conPedido ? cliente(r.cliente)?.nombre : ""].filter(Boolean).join(" · ") }),
    conPedido && venta(r.numero) ? el("button", { type: "button", className: "link", textContent: `Pedido N° ${r.numero}`, onclick: () => abrirDetalle(r.numero) }) : ""),
  r.comentario ? el("p", { textContent: r.comentario }) : el("p", { className: "sub chico", textContent: "Sin comentario." }),
  // Las reseñas se ven en la tienda (inicio y cada producto); acá se puede sacar una (ej. un comentario fuera de lugar).
  conPedido ? el("p", { className: "resena-pie" }, r.oculta ? el("span", { className: "pill", textContent: "Oculta en la tienda" }) : "",
    el("button", { type: "button", className: "btn sec chico", textContent: r.oculta ? "Mostrar en la tienda" : "Ocultar en la tienda",
      onclick: () => { r.oculta = !r.oculta; guardar(); PINTAR.reportes(); avisar(r.oculta ? "La reseña ya no se ve en la tienda." : "La reseña vuelve a verse en la tienda."); } })) : "");

let confirmarEstado = ""; // D1: pasar a impresión o más sin ningún pago pide un segundo toque
function cambiarEstado(v, i, abrir = true) { // abrir=false: se cambió desde una lista, sin abrir el pedido
  const antes = v.estado;
  if (i === antes) return;
  const clave = v.numero + ":" + i;
  if (i >= 2 && antes < 2 && !cobrado(v) && confirmarEstado !== clave) {
    confirmarEstado = clave;
    return avisar(`El pedido N° ${v.numero} no tiene ningún pago. ${abrir ? "Tocá" : "Elegí"} "${ESTADOS[i]}" de nuevo para pasarlo igual.`);
  }
  confirmarEstado = "";
  v.estado = i; recienCambiado = { numero: v.numero, estado: i }; guardar(); repintar(); if (abrir) abrirDetalle(v.numero);
  // Desde una lista no se ve el detalle: el aviso trae el link para avisarle al cliente por WhatsApp.
  const c = cliente(v.cliente), wa = !abrir && c.whatsapp ? mensajeEstado(v, c.nombre.split(" ")[0]) : "";
  avisar(wa ? el("span", {}, `Pedido N° ${v.numero}: pasó a ${ESTADOS[i]}. `, el("a", { href: `https://wa.me/${waDe(c.whatsapp)}?text=${encodeURIComponent(wa)}`, target: "_blank", rel: "noopener",
    textContent: "Avisarle por WhatsApp", onclick: () => { recienCambiado = null; } }), " ") : `Pedido N° ${v.numero}: pasó a ${ESTADOS[i]}.`, () => { v.estado = antes; if ($("#d-detalle").open) abrirDetalle(v.numero); });
}

// Registrar un pago sobre el saldo.
let pagoDe = null;
const opcionesMedios = (sel) => sel.replaceChildren(...db.medios.map((m) => el("option", { value: m.id, textContent: m.nombre })));
function abrirPago(numero) {
  pagoDe = venta(numero);
  const f = $("#f-pago");
  f.reset();
  opcionesMedios(f.medio);
  f.monto.max = saldo(pagoDe);
  // Pedido con seña y sin pagos todavía: propone la seña (50 %, igual que la tienda); si no, el saldo.
  const sena = pagoDe.sena && !pagoDe.pagos.length ? Math.ceil(totalVenta(pagoDe) / 2) : 0;
  f.monto.value = sena || saldo(pagoDe);
  $("#pago-saldo").textContent = `Pedido N° ${numero} · saldo ${plata(saldo(pagoDe), pagoDe.moneda)}${sena ? ` · seña ${plata(sena, pagoDe.moneda)}` : ""}`;
  $("#pago-error").textContent = "";
  $("#d-pago").showModal();
}
$("#f-pago").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  try { registrarPago(pagoDe, e.target.monto.value, e.target.medio.value); }
  catch { e.preventDefault(); $("#pago-error").textContent = `Poné un monto entre 1 y ${saldo(pagoDe)}.`; return; }
  guardar(); repintar();
  if ($("#d-detalle").open) abrirDetalle(pagoDe.numero);
  avisar("Pago registrado.");
});

// Cobrar con QR de Mercado Pago: seña (50 %) o saldo. El cliente escanea y paga; cuando Mercado Pago avisa al servidor,
// el pago queda anotado en el pedido y esta ventana lo muestra (consulta cada 5 s mientras está abierta).
let qrDe = null, qrEspera = 0, qrLink = "";
const cargarQr = () => window.qrcode ? Promise.resolve()
  : new Promise((ok, mal) => document.head.append(el("script", { src: "../qrcode.js?v=" + (window.AUKAN_CONFIG?.version || "").slice(1), onload: ok, onerror: mal })));
function abrirQr(numero) {
  qrDe = venta(numero);
  const s = saldo(qrDe), sena = qrDe.sena && !qrDe.pagos.length ? Math.ceil(totalVenta(qrDe) / 2) : 0;
  const opciones = [...(sena && sena < s ? [["Seña 50 %", sena, true]] : []), [qrDe.pagos.length ? "Saldo" : "Total", s, false]];
  $("#qr-sub").textContent = `Pedido N° ${numero} · ${cliente(qrDe.cliente).nombre}`;
  $("#qr-montos").replaceChildren(...opciones.map(([t, m, esSena]) => el("button", { type: "button", className: "btn sec", ariaPressed: "false",
    textContent: `${t} · ${plata(m, qrDe.moneda)}`, onclick: (e) => generarQr(m, esSena, e.currentTarget) })));
  $("#qr-img").hidden = $("#qr-link").hidden = true; $("#qr-check").setAttribute("hidden", "");
  $("#qr-estado").className = ""; $("#qr-estado").textContent = "";
  $("#d-qr").showModal();
  $("#qr-montos button").click(); // la seña si corresponde; si no, el total
}
async function generarQr(monto, sena, boton) {
  for (const b of $("#qr-montos").children) b.ariaPressed = String(b === boton);
  clearInterval(qrEspera);
  $("#qr-img").hidden = $("#qr-link").hidden = true;
  $("#qr-estado").className = ""; $("#qr-estado").textContent = "Generando el QR…";
  try {
    const r = await llamar("/api/admin/mp/cobro", { numero: qrDe.numero, monto, sena });
    await cargarQr();
    const qr = qrcode(0, "M"); qr.addData(r.link); qr.make();
    $("#qr-img").src = qr.createDataURL(6, 2);
    const c = cliente(qrDe.cliente), texto = `¡Hola, ${c.nombre.split(" ")[0]}! Este es el link para pagar ${plata(monto, qrDe.moneda)} de tu pedido N° ${qrDe.numero} con Mercado Pago: ${r.link}`;
    $("#qr-abrir").href = r.link; qrLink = r.link;
    $("#qr-wa").hidden = !c.whatsapp;
    $("#qr-wa").href = `https://wa.me/${waDe(c.whatsapp)}?text=${encodeURIComponent(texto)}`;
    $("#qr-img").hidden = $("#qr-link").hidden = false;
    $("#qr-estado").textContent = `Esperando el pago de ${plata(monto, qrDe.moneda)}. ${feriaQr ? "Cuando Mercado Pago lo confirme, la venta se cierra sola." : "Cuando Mercado Pago lo confirme aparece acá y en el pedido."}`;
    esperarPagoQr();
  } catch (e) {
    $("#qr-estado").className = "error";
    $("#qr-estado").textContent = { mp: "Mercado Pago no respondió. Revisá la credencial en Panel Developers → Mercado Pago.",
      monto: "El saldo cambió. Cerrá y volvé a abrir el pedido.", pedido: "La venta no llegó al servidor. Revisá la conexión y probá de nuevo." }[e.message] || "No se pudo generar el QR. Probá de nuevo.";
  }
}
function esperarPagoQr() {
  const antes = qrDe.pagos.length;
  qrEspera = setInterval(async () => {
    if (!$("#d-qr").open) return clearInterval(qrEspera);
    try { await traerServidor(); } catch { return; }
    const v = venta(qrDe.numero);
    if (!v || v.pagos.length <= antes) return;
    clearInterval(qrEspera);
    qrDe = v;
    $("#qr-img").hidden = $("#qr-link").hidden = true;
    $("#qr-estado").className = "pago-ok"; $("#qr-check").removeAttribute("hidden");
    $("#qr-estado").textContent = `¡Pago recibido! ${plata(v.pagos.at(-1).monto, v.moneda)} por Mercado Pago.` + (feriaQr ? "" : ` El pedido quedó en ${nombreEstado(v)}.`);
    if (feriaQr) pagoFeriaListo(); else repintar();
  }, 5000);
}
$("#qr-copiar").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(qrLink); b.textContent = "Copiado"; } catch { b.textContent = "No se pudo copiar"; }
  setTimeout(() => { b.textContent = "Copiar link"; }, 1500);
});
$("#d-qr").addEventListener("close", () => {
  clearInterval(qrEspera); clearInterval(cierreQr);
  $("#qr-manual").hidden = true; $("#qr-cerrar").textContent = "Cerrar";
  if (feriaQr) return cerrarFeriaQr();
  if (qrDe && $("#d-detalle").open) abrirDetalle(qrDe.numero);
});

// Modo feria con Mercado Pago: la venta se guarda sin pago, se muestra el QR por el total y se espera a que Mercado Pago confirme.
// Si se cancela sin pago, la venta se borra y los productos vuelven al ticket.
let feriaQr = null;
function cobrarFeriaQr(v, recibido) {
  feriaQr = { v, recibido };
  qrDe = v;
  $("#qr-sub").textContent = `Venta N° ${v.numero} · Modo feria`;
  $("#qr-montos").replaceChildren();
  $("#qr-manual").hidden = false;
  $("#qr-cerrar").textContent = "Cancelar cobro";
  $("#qr-img").hidden = $("#qr-link").hidden = true; $("#qr-check").setAttribute("hidden", "");
  $("#qr-estado").className = ""; $("#qr-estado").textContent = "Guardando la venta…";
  $("#d-qr").showModal();
  subirTodo().then(() => generarQr(totalVenta(v), false, null));
}
function pagoFeriaListo() {
  const { v } = feriaQr;
  terminarVentaFeria(venta(v.numero) || v, feriaQr.recibido);
  feriaQr = null;
  // Pagado: queda el check a la vista 10 s (o hasta que toquen Cerrar) y se cierra sola.
  $("#qr-manual").hidden = true;
  let falta = 10;
  const cuenta = () => { $("#qr-cerrar").textContent = `Cerrar (${falta})`; };
  cuenta(); clearInterval(cierreQr);
  cierreQr = setInterval(() => { if (!$("#d-qr").open || feriaQr) return clearInterval(cierreQr); if (--falta <= 0) $("#d-qr").close(); else cuenta(); }, 1000);
}
let cierreQr = 0;
$("#qr-manual").addEventListener("click", () => {
  const v = venta(feriaQr.v.numero);
  if (v && saldo(v)) { v.pagos.push({ fecha: new Date().toISOString(), medio: feriaMedio, monto: saldo(v) }); guardar(); }
  clearInterval(qrEspera);
  $("#qr-img").hidden = $("#qr-link").hidden = true;
  $("#qr-estado").className = "pago-ok"; $("#qr-check").removeAttribute("hidden");
  $("#qr-estado").textContent = `Pago anotado: ${plata(totalVenta(v || feriaQr.v))} con Mercado Pago.`;
  pagoFeriaListo();
});
async function cerrarFeriaQr() {
  const { v } = feriaQr;
  feriaQr = null;
  try { await traerServidor(); } catch { /* sin señal: se cancela igual */ }
  const hoy = venta(v.numero);
  if (hoy && !saldo(hoy)) { terminarVentaFeria(hoy, 0); return; } // pagó justo al cerrar
  if (hoy) db.ventas.splice(db.ventas.indexOf(hoy), 1);
  for (const i of v.items) { const p = productoDe(i.id); if (p) { devolverStock(p, i); ticket.set(i.id, (ticket.get(i.id) || 0) + i.cant); } }
  guardar(); pintarTicket(); pintarGrilla();
  avisar("Cobro cancelado. Los productos siguen en el ticket.");
}

// Nueva venta (en persona o en una feria).
const fv = $("#f-venta");
let itemsVenta = null; // null = no hay venta a medio cargar; queda como borrador si se cierra sin guardar
// Cada opción lleva el N° del producto: hay nombres repetidos (dos "ANGEL" de crochet a distinto precio).
const opcionProducto = (p) => `${p.nombre} · ${p.categoria} · N° ${p.id}`;
function productoPorNombre(t) {
  const id = t.match(/· N° (\S+)$/)?.[1];
  if (id) return db.productos.find((p) => p.id === id);
  const iguales = db.productos.filter((p) => vivo(p) && p.nombre.toLowerCase() === t.trim().toLowerCase());
  return iguales.length === 1 ? iguales[0] : null; // nombre escrito a mano: solo si no hay dudas
}
function pintarItemsVenta() {
  const usd = fv.moneda.value === "USD";
  $("#venta-items").replaceChildren(...itemsVenta.map((it, n) => el("tr", {}, td(it.id !== LIBRE ? it.nombre
    : el("input", { value: it.nombre, maxLength: 120, className: "nombre-libre", placeholder: "Nombre (ej. Servilletero)", ariaLabel: "Nombre del artículo libre", oninput: (e) => (it.nombre = e.target.value) })),
    td(el("input", { type: "number", min: 1, max: MAX_CANT, step: 1, value: it.cant, className: "mini", ariaLabel: `Cantidad de ${it.nombre}`, oninput: (e) => { it.cant = Math.min(Math.max(Math.round(+e.target.value || 1), 1), MAX_CANT); total(); },
      onchange: (e) => (e.target.value = it.cant) }), "num"),
    td(el("input", { type: "number", min: 0, value: it.precio, className: "mini", ariaLabel: `Precio de ${it.nombre}`, step: 1, oninput: (e) => { it.precio = Math.max(Math.round(+e.target.value || 0), 0); total(false); },
      onchange: (e) => (e.target.value = it.precio) }), "num"),
    td("", "num sub-item"),
    td(el("button", { type: "button", className: "x", ariaLabel: `Quitar ${it.nombre}`, textContent: "×", onclick: () => { itemsVenta.splice(n, 1); pintarItemsVenta(); } })))));
  function total(reprecio = true) {
    if (reprecio && preciosDistribuidor()) [...$("#venta-items").rows].forEach((r, i) => (r.querySelectorAll("input[type=number]")[1].value = itemsVenta[i].precio));
    [...$("#venta-items").rows].forEach((r, i) => (r.querySelector(".sub-item").textContent = plata(itemsVenta[i].precio * itemsVenta[i].cant, usd ? "USD" : "UYU")));
    $("#venta-total").textContent = plata(itemsVenta.reduce((s, i) => s + i.precio * i.cant, 0), usd ? "USD" : "UYU");
  }
  total();
}
// Cliente distribuidor: el precio sale de su tarifa y del descuento por cantidad (total de unidades de la venta). Devuelve si aplicó.
function preciosDistribuidor() {
  const dist = db.clientes.find((c) => c.id === fv.cliente.value)?.dist, nota = $("#venta-dist");
  nota.hidden = !dist || fv.moneda.value === "USD";
  if (nota.hidden) return false;
  const u = suma(itemsVenta, (i) => i.cant), extra = descCantidad(dist, u), prox = proximoTramo(dist, u);
  for (const it of itemsVenta) { const p = productoDe(it.id); if (p?.precio) { it.precio = precioDistribuidor(p.precio, dist, u); if (it.oferta) { delete it.oferta; it.nombre = p.nombre; } } } // el distribuidor tiene su tarifa, sin oferta
  nota.textContent = `Precio de distribuidor: ${dist.desc || 0} % menos que en la tienda${extra ? `, y ${extra} % más por llevar ${u} unidades` : ""}.`
    + (prox ? ` Desde ${prox.desde} unidades: ${prox.desc} % más.` : "");
  return true;
}
// V1.60: "Nueva venta" se entrega en el momento (queda Entregado, no va a Tareas); "Nuevo pedido" queda A imprimir y entra a Tareas.
let esPedido = false;
function abrirVenta(pedido = false) {
  esPedido = pedido;
  $("#d-venta-t").textContent = pedido ? "Nuevo pedido" : "Nueva venta";
  $("#guardar-venta").textContent = pedido ? "Guardar pedido" : "Guardar venta";
  $("#venta-tipo").textContent = pedido ? "Queda en A imprimir y aparece en Tareas pendientes." : "Se entrega ahora: queda como Entregado y no va a Tareas pendientes.";
  $("#venta-entrega").hidden = !pedido;
  const borrador = itemsVenta ? { cliente: fv.cliente.value, vendedor: fv.vendedor.value, medio: fv.medio.value, canal: fv.canal.value } : null;
  if (!borrador) { fv.reset(); itemsVenta = []; }
  fv.cliente.replaceChildren(el("option", { value: "", textContent: "Elegí un cliente" }), el("option", { value: "nuevo", textContent: "+ Cliente nuevo…" }),
    ...db.clientes.filter(vivo).sort((a, b) => a.nombre.localeCompare(b.nombre)).map((c) => el("option", { value: c.id, textContent: c.nombre })));
  fv.vendedor.replaceChildren(...db.usuarios.map((u) => el("option", { value: u.id, textContent: u.nombre })));
  opcionesMedios(fv.medio);
  fv.fecha.max = hoy(); if (!borrador || !fv.fecha.value) fv.fecha.value = hoy(); // V2.03: se puede cargar una venta de otro día
  if (borrador) for (const k in borrador) if ([...fv[k].options].some((o) => o.value === borrador[k])) fv[k].value = borrador[k];
  fijarVendedor(fv.vendedor);
  $("#lista-productos").replaceChildren(...db.productos.filter(vivo).map((p) => el("option", { value: opcionProducto(p) })));
  $("#venta-error").textContent = $("#venta-item-error").textContent = "";
  pintarItemsVenta();
  reservarNumero();
  $("#d-venta").showModal();
}
for (const b of document.querySelectorAll("[data-nueva-venta]")) b.addEventListener("click", () => abrirVenta(false));
for (const b of document.querySelectorAll("[data-nuevo-pedido]")) b.addEventListener("click", () => abrirVenta(true));
function agregarItem() {
  const p = productoPorNombre(fv.buscar.value);
  if (!p) { $("#venta-item-error").textContent = fv.buscar.value.trim() ? "Elegí el producto de la lista (hay nombres repetidos, como ANGEL o PIKACHU), o tocá Artículo libre si no está en el catálogo." : ""; return; }
  // Mientras queden unidades en oferta, van en su propio renglón con el precio de oferta.
  const oferta = quedanEnOferta(p) > suma(itemsVenta.filter((i) => i.id === p.id && i.oferta), (i) => i.cant);
  const ya = itemsVenta.find((i) => i.id === p.id && !!i.oferta === oferta);
  if (ya) ya.cant = Math.min(ya.cant + 1, MAX_CANT);
  else itemsVenta.push({ id: p.id, nombre: oferta ? p.nombre + " (oferta)" : p.nombre, cant: 1, precio: fv.moneda.value === "USD" ? 0 : oferta ? p.oferta.precio : p.precio, ...(oferta ? { oferta } : {}) });
  fv.buscar.value = "";
  $("#venta-item-error").textContent = p.precio ? "" : `${p.nombre} no tiene precio en el catálogo: ponelo a mano.`;
  pintarItemsVenta();
  fv.buscar.focus();
}
$("#agregar-item").addEventListener("click", agregarItem);
// Artículo libre (V1.52): algo que no está en el catálogo, con nombre y precio a mano. Cada toque es un renglón aparte.
// Al guardar queda con id "libre:<nombre>": no toca stock y en Estadísticas se agrupa por nombre.
const LIBRE = "libre";
$("#agregar-libre").addEventListener("click", () => {
  const t = fv.buscar.value.trim(), nombre = productoPorNombre(t) ? "" : t.slice(0, 120); // lo escrito en el buscador, si no es un producto
  itemsVenta.push({ id: LIBRE, nombre, cant: 1, precio: 0 });
  fv.buscar.value = ""; $("#venta-item-error").textContent = "";
  pintarItemsVenta();
  const campos = $("#venta-items").lastElementChild.querySelectorAll("input");
  campos[nombre ? 2 : 0].focus();
});
fv.buscar.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); agregarItem(); } });
// Los precios del catálogo son en pesos: en dólares se ponen a mano.
fv.moneda.addEventListener("change", () => {
  const usd = fv.moneda.value === "USD";
  for (const it of itemsVenta.filter((i) => i.id !== LIBRE)) { const p = productoDe(it.id); it.precio = usd ? 0 : (it.oferta && p?.oferta?.precio) || p?.precio || 0; }
  $("#venta-item-error").textContent = usd && itemsVenta.length ? "Poné los precios en dólares." : "";
  pintarItemsVenta();
});
fv.cliente.addEventListener("change", () => {
  if (fv.cliente.value === "nuevo") { fv.cliente.value = ""; abrirCliente(null, (c) => { abrirVentaCliente(c); }); return; }
  const dist = db.clientes.find((c) => c.id === fv.cliente.value)?.dist;
  if (dist && !fv.canal.value) fv.canal.value = "Distribuidor";
  // De distribuidor a cliente común: vuelven los precios de la tienda.
  if (!dist && !$("#venta-dist").hidden) for (const it of itemsVenta) it.precio = productoDe(it.id)?.precio || it.precio;
  pintarItemsVenta();
});
function abrirVentaCliente(c) { fv.cliente.append(el("option", { value: c.id, textContent: c.nombre })); fv.cliente.value = c.id; }
for (const b of document.querySelectorAll("[data-pago]")) b.addEventListener("click", () => {
  const t = itemsVenta.reduce((s, i) => s + i.precio * i.cant, 0);
  fv.pago.value = Math.ceil((t * b.dataset.pago) / 100) || "";
});
fv.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const error = (t) => { e.preventDefault(); $("#venta-error").textContent = t; };
  if (!fv.cliente.value) return error("Elegí el cliente.");
  if (!itemsVenta.length) return error("Agregá al menos un producto.");
  if (itemsVenta.some((i) => i.id === LIBRE && !i.nombre.trim())) return error("Poné el nombre del artículo libre.");
  if (itemsVenta.some((i) => !(i.precio > 0))) return error("Hay productos sin precio.");
  if (!fv.fecha.value || fv.fecha.value > hoy()) return error("Poné una fecha de hoy o anterior.");
  if (API && reservado == null) { reservarNumero(); return error("Esperá un segundo: estamos pidiendo el número de venta."); }
  const v = { numero: numeroVenta(), fecha: conDia(new Date().toISOString(), fv.fecha.value), origen: "local", cliente: fv.cliente.value, vendedor: fv.vendedor.value,
    moneda: fv.moneda.value, items: itemsVenta.map((i) => (i.id === LIBRE ? { ...i, id: `${LIBRE}:${i.nombre.trim()}`, nombre: i.nombre.trim() } : { ...i })), pagos: [], estado: 0, sena: true, entrega: esPedido ? fv.entrega.value : "En el momento", nota: fv.nota.value.trim(), canal: fv.canal.value,
    comision: usuario(fv.vendedor.value)?.comision ?? 0 };
  const pago = Math.round(+fv.pago.value || 0);
  if (pago < 0 || pago > totalVenta(v)) { if (API) reservado = v.numero; else db.ultimo--; return error(`El pago tiene que ser entre 0 y ${plata(totalVenta(v), v.moneda)}.`); }
  if (pago) { registrarPago(v, pago, fv.medio.value, v.fecha); v.sena = pago < totalVenta(v); }
  if (!esPedido) v.estado = 4; // venta de mostrador: se la llevó ahora (si queda saldo, sigue en Cuentas pendientes)
  // Lo que había listo en stock se descuenta; lo demás se imprime a pedido.
  for (const i of v.items) { const p = productoDe(i.id); if (p) restarStock(p, i); }
  db.ventas.unshift(v); db.ventas.sort((a, b) => b.fecha.localeCompare(a.fecha)); // una venta de otro día queda en su lugar
  itemsVenta = null;
  guardar(); repintar();
  avisar(`${esPedido ? "Pedido" : "Venta"} N° ${v.numero} guardado${esPedido ? "" : "a"}.`);
});

// --- Modo feria: punto de venta simple con control de caja ---
// Cada cobro es una venta pagada y entregada (origen "feria"), a "Consumidor final", ligada a la caja abierta.
const ticket = new Map(); // id de producto -> cantidad
let feriaCat = "", feriaSub = "", feriaMedio = "", feriaVende = "";
// V1.43: PIN opcional por vendedor para el modo feria. Se guarda solo su hash (con el id), nunca el número.
// shortcut: un PIN de 4 a 6 números es un candado contra errores, no contra alguien que quiera adivinarlo.
async function hashPin(id, pin) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`aukan-pin:${id}:${pin}`));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
// Resuelve true si el vendedor no tiene PIN o si lo pusieron bien; false si cancelan.
function pedirPin(u) {
  if (!u?.pin) return Promise.resolve(true);
  const d = $("#d-pin"), f = $("#f-pin");
  f.reset(); $("#pin-error").textContent = ""; $("#d-pin-t").textContent = `PIN de ${u.nombre}`;
  return new Promise((listo) => {
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (e.submitter?.value !== "ok") { d.close(); return; }
      if (await hashPin(u.id, f.pin.value.trim()) !== u.pin) { $("#pin-error").textContent = "PIN incorrecto."; f.pin.select(); return; }
      d.close("ok");
    };
    d.addEventListener("close", () => listo(d.returnValue === "ok"), { once: true });
    d.returnValue = ""; d.showModal();
  });
}
const productoDe = (id) => db.productos.find((p) => p.id === id);
const lineasTicket = (id, n) => { const p = productoDe(id); return p ? lineasOferta(p, n).map((l) => ({ id, nombre: l.oferta ? p.nombre + " (oferta)" : p.nombre, ...l })) : []; };
const subtotalTicket = (sinOfertas) => [...ticket].flatMap(([id, n]) => lineasTicket(id, n)).reduce((s, l) => s + (sinOfertas && l.oferta ? 0 : l.precio * l.cant), 0);
// Descuento del ticket: un código de descuento activo (Catálogo > Códigos de descuento) o uno a mano, en % o en pesos.
// Un código sin "acumula" (V1.73) no descuenta las unidades en oferta, igual que en la tienda; el descuento a mano sí.
function descTicket() {
  const t = $("#pos-desc-tipo").value;
  const c = t.startsWith("c:") ? db.cupones.find((x) => x.id === t.slice(2)) : null;
  if (t.startsWith("c:") && (!c || estadoCupon(c)[0] !== "Activo")) return null; // se agotó o lo pausaron con la feria abierta
  const sub = subtotalTicket(c && !c.acumula);
  if (!t || !sub) return null;
  const tipo = c ? c.tipo : t, valor = c ? c.valor : Math.max(Math.round(+$("#pos-desc-valor").value || 0), 0);
  const monto = Math.min(tipo === "%" ? Math.round((sub * Math.min(valor, 100)) / 100) : valor, sub);
  return monto > 0 ? { monto, cupon: c?.id || "", nombre: c ? `Descuento ${c.id}` : `Descuento${tipo === "%" ? ` ${Math.min(valor, 100)} %` : ""}` } : null;
}
const totalTicket = () => subtotalTicket() - (descTicket()?.monto || 0);
function opcionesDescuento() {
  const s = $("#pos-desc-tipo"), antes = s.value;
  s.replaceChildren(el("option", { value: "", textContent: "Sin descuento" }),
    ...db.cupones.filter((c) => !c._borrado && estadoCupon(c)[0] === "Activo").map((c) => el("option", { value: "c:" + c.id, textContent: `${c.id} · ${c.tipo === "%" ? c.valor + " %" : plata(c.valor)}` })),
    el("option", { value: "%", textContent: "Otro, en %" }), el("option", { value: "$", textContent: "Otro, en pesos" }));
  s.value = [...s.options].some((o) => o.value === antes) ? antes : "";
  $("#pos-desc-valor-l").hidden = !["%", "$"].includes(s.value);
}
$("#pos-desc-tipo").addEventListener("change", () => { opcionesDescuento(); if (!$("#pos-desc-valor-l").hidden) $("#pos-desc-valor").focus(); pintarTicket(); });
$("#pos-desc-valor").addEventListener("input", pintarTicket);
function quitarDescuento() { $("#pos-desc-tipo").value = ""; $("#pos-desc-valor").value = ""; opcionesDescuento(); }
const MAX_CANT = 9999; // ventas del panel: por mayor pasan de 99 (la tienda web sigue en 99)

$("#f-abrir").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, fondo = Math.round(+f.fondo.value || 0);
  if (fondo < 0) { $("#abrir-error").textContent = "El efectivo inicial no puede ser negativo."; return; }
  if (!(await pedirPin(usuario(f.vendedor.value)))) return;
  feriaVende = f.vendedor.value;
  const evento = f.evento.value.trim().slice(0, 60);
  db.cajas.push({ id: "k" + Date.now().toString(36), abierta: new Date().toISOString(), cerrada: null, fondo, vendedor: f.vendedor.value, evento, movimientos: [], contado: null });
  guardar(); PINTAR.feria();
  avisar(evento ? `Caja abierta en ${evento}. ¡Buena feria!` : "Caja abierta. ¡Buena feria!");
});

function sumarAlTicket(id, n) {
  const p = productoDe(id), cant = Math.min(Math.max((ticket.get(id) || 0) + n, 0), MAX_CANT);
  if (!p) return;
  if (cant) ticket.set(id, cant); else ticket.delete(id);
  pintarTicket(); marcarGrilla();
}
// Solo cambia el numerito de cada tarjeta (sin volver a dibujar la grilla ni mover el scroll).
function marcarGrilla() {
  for (const b of document.querySelectorAll("#pos-grilla .prod")) {
    const n = ticket.get(b.dataset.id) || 0, i = b.querySelector(".cant-en");
    i.hidden = !n; i.textContent = String(n);
  }
}
function pintarGrilla() {
  const q = normalizar($("#pos-q").value.trim());
  const lista = db.productos.filter((p) => vivo(p) && p.precio > 0 && (!feriaCat || (feriaCat === "stock" ? p.stock > 0 : p.categoria === feriaCat)) && (!feriaSub || p.subcategoria === feriaSub)
    && (!q || normalizar(`${p.nombre} ${p.subcategoria} ${p.id}`).includes(q)));
  $("#pos-grilla").replaceChildren(...lista.slice(0, 120).map((p) => {
    const src = foto(p.foto), n = ticket.get(p.id);
    const of = quedanEnOferta(p), precio = of ? p.oferta.precio : p.precio;
    return el("button", { type: "button", className: "prod", dataset: { id: p.id }, ariaLabel: `Agregar ${p.nombre}, ${plata(precio)}${of ? ", en oferta" : ""}`, onclick: () => sumarAlTicket(p.id, 1) },
      src ? el("img", { src, alt: "", loading: "lazy", width: 150, height: 150 }) : el("i", { className: "sin-foto", textContent: "Sin foto" }),
      el("span", {}, p.nombre, el("b", {}, of ? el("s", { className: "tachado", textContent: plata(p.precio) }) : "", plata(precio)), of ? el("small", { className: "oferta-en", textContent: `${of} en oferta` }) : "", p.stock ? el("small", { className: "stock-en", textContent: `${p.stock} en stock` }) : ""),
      el("i", { className: "cant-en", ariaHidden: "true", textContent: String(n || 0), hidden: !n }));
  }), lista.length ? "" : el("p", { className: "vacio caja", textContent: "No hay productos con precio que coincidan." }));
}
function pintarTicket() {
  const total = totalTicket(), cant = [...ticket.values()].reduce((s, n) => s + n, 0);
  $("#pos-items").replaceChildren(...[...ticket].map(([id, n]) => {
    const p = productoDe(id);
    return el("div", { className: "pos-linea" }, el("span", { textContent: p.nombre, title: p.nombre }),
      el("span", { className: "stock" },
        el("button", { type: "button", className: "paso", textContent: "−", ariaLabel: `Quitar uno de ${p.nombre}`, onclick: () => sumarAlTicket(id, -1) }),
        el("b", { textContent: String(n) }),
        el("button", { type: "button", className: "paso", textContent: "+", ariaLabel: `Sumar uno de ${p.nombre}`, onclick: () => sumarAlTicket(id, 1) })),
      el("small", { textContent: lineasTicket(id, n).map((l) => `${l.cant} × ${plata(l.precio)}${l.oferta ? " oferta" : ""}`).join(" + ") + ` = ${plata(suma(lineasTicket(id, n), (l) => l.precio * l.cant))}` }));
  }), ticket.size ? "" : el("p", { className: "vacio", textContent: "Tocá un producto para agregarlo." }));
  const d = descTicket();
  const c = db.cupones.find((x) => "c:" + x.id === $("#pos-desc-tipo").value), sinSumar = c && !c.acumula && subtotalTicket(true) < subtotalTicket();
  $("#pos-desc-linea").textContent = d ? `Subtotal ${plata(subtotalTicket())} · ${d.nombre}: − ${plata(d.monto)}` + (sinSumar ? " (no se suma a lo que está en oferta)" : "")
    : sinSumar ? `${c.id} no se suma a lo que está en oferta: este ticket no tiene nada a precio normal.` : "";
  $("#pos-total").textContent = plata(total);
  $("#pos-cobrar").textContent = total ? `Cobrar ${plata(total)}${conQr() ? " con QR" : ""}` : "Cobrar";
  $("#pos-cobrar").disabled = !total;
  $("#pos-barra").textContent = cant ? `Ticket · ${cant} ${cant === 1 ? "artículo" : "artículos"} · ${plata(total)}` : "Ver ticket";
  $("#pos-vaciar").hidden = !ticket.size;
  // Medios de pago y vuelto.
  if (!db.medios.some((m) => m.id === feriaMedio)) feriaMedio = db.medios.find((m) => esEfectivo(db, m.id))?.id || db.medios[0]?.id || "";
  $("#pos-medios").replaceChildren(...db.medios.map((m) => el("button", { type: "button", className: "chip",
    ariaPressed: String(m.id === feriaMedio), onclick: () => { feriaMedio = m.id; pintarTicket(); } }, iconoMedio(m.nombre), m.nombre)));
  const efectivo = esEfectivo(db, feriaMedio);
  $("#pos-efectivo").hidden = !efectivo;
  const billetes = [...new Set([100, 200, 500, 1000, 2000].map((b) => Math.ceil(total / b) * b))].filter((b) => b > total).slice(0, 3);
  $("#pos-atajos").replaceChildren(...billetes.map((b) => el("button", { type: "button", className: "chip", textContent: plata(b),
    onclick: () => { $("#pos-recibido").value = b; pintarVuelto(); } })));
  pintarVuelto();
  // Quién vende: arranca en quien abrió la caja y se cambia venta a venta (con su PIN si tiene).
  const caja = cajaAbierta(db);
  if (!usuario(feriaVende)) feriaVende = caja?.vendedor || "";
  $("#pos-vende-f").hidden = db.usuarios.length < 2;
  $("#pos-vende").replaceChildren(...db.usuarios.map((u) => el("button", { type: "button", className: "chip", textContent: u.nombre + (u.pin ? " 🔒" : ""),
    ariaPressed: String(u.id === feriaVende), onclick: async () => { if (u.id !== feriaVende && await pedirPin(u)) { feriaVende = u.id; pintarTicket(); } } })));
  $("#pos-error").textContent = "";
  pintarResumenCaja();
}
function pintarVuelto() {
  const total = totalTicket(), recibido = Math.round(+$("#pos-recibido").value || 0);
  $("#pos-vuelto").className = "pos-vuelto" + (recibido && recibido < total ? " rojo" : " verde");
  $("#pos-vuelto").textContent = !recibido || !total ? "" : recibido < total ? `Faltan ${plata(total - recibido)}` : `Vuelto: ${plata(recibido - total)}`;
}
$("#pos-recibido").addEventListener("input", pintarVuelto);
$("#pos-q").addEventListener("input", pintarGrilla);
$("#pos-vaciar").addEventListener("click", () => { ticket.clear(); $("#pos-recibido").value = ""; quitarDescuento(); pintarTicket(); marcarGrilla(); });
// Celular: el ticket se abre como hoja desde abajo y "Seguir agregando" la cierra (V1.45).
const ticketAbierto = (si) => { $("#pos").classList.toggle("ticket-abierto", si); if (si) $("#pos-ticket").scrollTop = 0; };
$("#pos-barra").addEventListener("click", () => ticketAbierto(true));
$("#pos-seguir").addEventListener("click", () => ticketAbierto(false));
addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#pos").classList.contains("ticket-abierto") && !document.querySelector("dialog[open]")) ticketAbierto(false); });

function consumidorFinal() {
  let c = db.clientes.find((x) => x.id === "cf");
  if (!c) { c = { id: "cf", nombre: "Consumidor final", whatsapp: "", email: "", zona: "" }; db.clientes.push(c); }
  return c;
}
$("#pos-cobrar").addEventListener("click", () => {
  const caja = cajaAbierta(db), total = totalTicket();
  if (!caja || !total) return;
  const recibido = Math.round(+$("#pos-recibido").value || 0);
  if (esEfectivo(db, feriaMedio) && recibido && recibido < total) { $("#pos-error").textContent = `Faltan ${plata(total - recibido)} para cubrir el total.`; return; }
  const qr = conQr(); // el QR necesita el número del servidor (la referencia de Mercado Pago es AUKAN-<número>)
  if (qr && reservado == null) { reservarNumero(); $("#pos-error").textContent = "Esperá un segundo: estamos pidiendo el número de venta."; return; }
  // Sin conexión no hay número del servidor: la venta sale con uno propio (F + hora) y se sube cuando vuelve la señal.
  const numero = !API ? nuevoNumero(db) : reservado != null ? numeroVenta() : "F" + Date.now().toString(36).toUpperCase();
  const ahora = new Date().toISOString();
  const vende = usuario(feriaVende) ? feriaVende : caja.vendedor;
  const v = { numero, fecha: ahora, origen: "feria", cliente: consumidorFinal().id, vendedor: vende, moneda: "UYU",
    items: [...ticket].flatMap(([id, cant]) => lineasTicket(id, cant)),
    pagos: qr ? [] : [{ fecha: ahora, medio: feriaMedio, monto: total }], estado: 4, sena: false, entrega: "En la feria", nota: "",
    comision: usuario(vende)?.comision ?? 0, caja: caja.id, evento: caja.evento || "" };
  const d = descTicket();
  if (d) { v.items.push({ id: DESCUENTO, nombre: d.nombre, precio: -d.monto, cant: 1 }); if (d.cupon) v.cupon = d.cupon; }
  for (const i of v.items) { const p = productoDe(i.id); if (p) restarStock(p, i); }
  db.ventas.unshift(v);
  ticket.clear(); $("#pos-recibido").value = ""; quitarDescuento();
  guardar(); reservarNumero(); pintarTicket(); pintarGrilla();
  if (qr) cobrarFeriaQr(v, recibido); else terminarVentaFeria(v, recibido);
});
// Mercado Pago con servidor: se cobra con QR y se espera el pago. Sin servidor se anota como cualquier medio.
const conQr = () => Boolean(API) && /mercado ?pago/i.test(medio(feriaMedio));
function terminarVentaFeria(v, recibido) {
  const total = totalVenta(v), vuelto = recibido > total ? recibido - total : 0, m = v.pagos[0]?.medio || feriaMedio;
  pintarResumenCaja();
  $("#pos-ultima").replaceChildren(el("span", { textContent: `Última venta N° ${v.numero}` }), botonesImp(v.numero, { recibido }));
  const texto = `Venta N° ${v.numero}: ${plata(total)} con ${medio(m)}${vuelto ? ` · vuelto ${plata(vuelto)}` : ""}.`;
  if (v.pagos.some((p) => p.mp)) return avisar(texto); // cobrada por Mercado Pago: la plata ya entró, no se deshace desde acá
  avisar(texto, () => {
    if (db.ventas.includes(v)) db.ventas.splice(db.ventas.indexOf(v), 1);
    for (const i of v.items) { const p = productoDe(i.id); if (p) devolverStock(p, i); }
  });
  scrollTo({ top: 0, behavior: "smooth" });
}

function lineasCaja(caja) {
  const r = resumenCaja(db, caja), fila = (t, v, cls = "") => el("p", { className: cls }, el("span", { textContent: t }), el("b", { textContent: v }));
  return [fila("Ventas", `${r.ventas.length} · ${plata(r.total)}`),
    ...Object.entries(r.porMedio).map(([m, n]) => fila(`  ${medio(m)}`, plata(n))),
    fila("Efectivo inicial", plata(caja.fondo)),
    r.ingresos ? fila("Ingresos de efectivo", plata(r.ingresos)) : "", r.retiros ? fila("Retiros de efectivo", "− " + plata(r.retiros)) : "",
    fila("Efectivo que tendría que haber", plata(r.esperado), "total-linea")];
}
function pintarResumenCaja() {
  const caja = cajaAbierta(db);
  if (caja) $("#pos-resumen").replaceChildren(el("p", {}, el("span", { textContent: `Caja abierta ${new Date(caja.abierta).toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit" })} · ${usuario(caja.vendedor)?.nombre || ""}${caja.evento ? " · " + caja.evento : ""}` })), ...lineasCaja(caja));
}

$("#caja-mov").addEventListener("click", () => { const f = $("#f-mov"); f.reset(); $("#mov-error").textContent = ""; $("#d-mov").showModal(); });
$("#f-mov").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, monto = Math.round(+f.monto.value), caja = cajaAbierta(db);
  if (!(monto > 0)) { e.preventDefault(); $("#mov-error").textContent = "Poné un monto mayor a 0."; return; }
  if (!caja) return;
  caja.movimientos.push({ fecha: new Date().toISOString(), tipo: f.tipo.value, monto, nota: f.nota.value.trim() });
  guardar(); PINTAR.feria();
  avisar(f.tipo.value === "retiro" ? `Retiro de ${plata(monto)} anotado.` : `Ingreso de ${plata(monto)} anotado.`);
});

$("#caja-cerrar").addEventListener("click", () => {
  const caja = cajaAbierta(db), f = $("#f-cerrar");
  if (!caja) return;
  f.reset();
  $("#cerrar-resumen").replaceChildren(el("div", { className: "pos-resumen" }, ...lineasCaja(caja)));
  $("#cerrar-dif").textContent = $("#cerrar-error").textContent = "";
  cierreConfirmado("");
  $("#d-cerrar").showModal();
});
// Con diferencia, el primer "Cerrar caja" avisa y el segundo cierra igual (V1.45).
const cierreConfirmado = (v) => { $("#f-cerrar").dataset.confirmado = v; $("#f-cerrar").querySelector('footer button[value="ok"]').textContent = v ? "Cerrar igual" : "Cerrar caja"; };
$("#f-cerrar").contado.addEventListener("input", (e) => {
  cierreConfirmado(""); $("#cerrar-error").textContent = "";
  const caja = cajaAbierta(db), dif = Math.round(+e.target.value || 0) - resumenCaja(db, caja).esperado;
  $("#cerrar-dif").className = "pos-vuelto " + (dif === 0 ? "verde" : dif < 0 ? "rojo" : "ambar");
  $("#cerrar-dif").textContent = e.target.value === "" ? "" : dif === 0 ? "La caja cierra justa." : dif < 0 ? `Faltan ${plata(-dif)}.` : `Sobran ${plata(dif)}.`;
});
$("#f-cerrar").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, caja = cajaAbierta(db);
  if (f.contado.value === "" || +f.contado.value < 0) { e.preventDefault(); $("#cerrar-error").textContent = "Contá el efectivo y poné cuánto hay."; return; }
  const dif = Math.round(+f.contado.value) - resumenCaja(db, caja).esperado;
  if (dif && f.dataset.confirmado !== f.contado.value) {
    e.preventDefault(); cierreConfirmado(f.contado.value);
    $("#cerrar-error").textContent = `${dif < 0 ? `Faltan ${plata(-dif)}` : `Sobran ${plata(dif)}`}. Volvé a contar o tocá "Cerrar igual".`;
    return;
  }
  caja.contado = Math.round(+f.contado.value);
  caja.cerrada = new Date().toISOString();
  ticket.clear();
  guardar(); PINTAR.feria();
  const r = resumenCaja(db, caja);
  avisar(`Caja cerrada: ${plural(r.ventas.length, "venta")} por ${plata(r.total)}.${r.diferencia ? (r.diferencia < 0 ? ` Faltaron ${plata(-r.diferencia)}.` : ` Sobraron ${plata(r.diferencia)}.`) : " Cerró justa."}`);
  setTimeout(() => abrirCierre(caja)); // después de que se cierra el diálogo de cierre
});

// Cierre de caja para compartir: texto para WhatsApp (negritas con *) y la misma información para imprimir.
function abrirCierre(caja) {
  const texto = textoCierre(db, caja, plata, usuario(caja.vendedor)?.nombre || "");
  $("#cierre-texto").textContent = texto.replace(/\*/g, "");
  $("#cierre-wa").href = "https://wa.me/?text=" + encodeURIComponent(texto);
  $("#cierre-copiar").textContent = "Copiar";
  $("#cierre-copiar").onclick = async (e) => { try { await navigator.clipboard.writeText(texto); e.target.textContent = "Copiado"; } catch { e.target.textContent = "No se pudo copiar"; } };
  $("#cierre-imprimir").onclick = () => {
    const [titulo, sub, ...resto] = texto.replace(/\*/g, "").split("\n");
    $("#imprimir").className = "";
    $("#imprimir").replaceChildren(el("header", {}, el("img", { src: "../logo-comprobante.webp", alt: "" }), el("div", {}, el("h1", { textContent: titulo.replace(" · Aukan3D", "") }), el("p", { textContent: sub }))),
      el("pre", { className: "cierre-imp", textContent: resto.join("\n").trim() }));
    print();
  };
  $("#d-cierre").showModal();
}
PINTAR.feria = () => {
  const caja = cajaAbierta(db);
  $("#f-abrir").hidden = !!caja;
  $("#pos").hidden = $("#feria-botones").hidden = !caja;
  if (!caja) {
    const f = $("#f-abrir");
    f.vendedor.replaceChildren(...db.usuarios.map((u) => el("option", { value: u.id, textContent: u.nombre })));
    f.vendedor.value = miVendedor()?.id || f.vendedor.value; // en la feria se elige (con PIN), no queda fijo
    $("#lista-eventos").replaceChildren(...new Set([...todosEventos().map((x) => x.nombre), ...db.cajas.map((c) => c.evento).filter(Boolean)].map((n) => el("option", { value: n }))));
    $("#abrir-error").textContent = "";
  } else {
    const cats = [...new Set(db.productos.filter((p) => vivo(p) && p.precio > 0).map((p) => p.categoria))].sort();
    $("#pos-cats").replaceChildren(...[["", "Todo"], ["stock", "Con stock"], ...cats.map((c) => [c, c])].map(([v, t]) =>
      el("button", { type: "button", className: "chip", textContent: t, ariaPressed: String(v === feriaCat), onclick: () => { feriaCat = v; feriaSub = ""; PINTAR.feria(); } })));
    // Familias: las subcategorías de la categoría elegida (Pokémon, Dragon Ball…).
    const subs = feriaCat && feriaCat !== "stock" ? [...new Set(db.productos.filter((p) => vivo(p) && p.precio > 0 && p.categoria === feriaCat && p.subcategoria).map((p) => p.subcategoria))].sort((a, b) => a.localeCompare(b, "es")) : [];
    $("#pos-subcats").hidden = !subs.length;
    $("#pos-subcats").replaceChildren(...[["", "Todas"], ...subs.map((x) => [x, x])].map(([v, t]) =>
      el("button", { type: "button", className: "chip", textContent: t, ariaPressed: String(v === feriaSub), onclick: () => { feriaSub = v; PINTAR.feria(); } })));
    opcionesDescuento();
    for (const id of [...ticket.keys()]) if (!productoDe(id)) ticket.delete(id);
    pintarGrilla(); pintarTicket(); reservarNumero();
  }
  const viejas = db.cajas.filter((c) => c.cerrada).sort((a, b) => b.abierta.localeCompare(a.abierta)).slice(0, 10);
  $("#cajas-viejas").replaceChildren(viejas.length ? el("div", { className: "cajas-viejas" }, el("h2", { textContent: "Cajas anteriores" }),
    tabla(["Fecha", "Evento", "Vendió", "#Ventas", "#Total", "#Contado", "#Diferencia", ""], viejas.map((c) => {
      const r = resumenCaja(db, c);
      return el("tr", {}, td(fecha(c.abierta)), td(c.evento || "—"), td(usuario(c.vendedor)?.nombre || "—"), td(String(r.ventas.length), "num"), td(plata(r.total), "num"),
        td(plata(c.contado), "num"), td(r.diferencia ? (r.diferencia > 0 ? "+ " : "− ") + plata(Math.abs(r.diferencia)) : "Justa", "num " + (r.diferencia < 0 ? "rojo" : r.diferencia > 0 ? "ambar" : "verde")),
        td(el("button", { type: "button", className: "btn sec chico", textContent: "Resumen", ariaLabel: `Resumen de la caja del ${fecha(c.abierta)}`, onclick: () => abrirCierre(c) })));
    }), "")) : "");
  const eventos = resultadosEventos(db);
  if (eventos.length) $("#cajas-viejas").prepend(el("div", { className: "cajas-viejas" }, el("h2", { textContent: "Resultados por evento" }),
    tabla(["Evento", "Desde", "#Días", "#Ventas", "#Unidades", "#Total"], eventos.map((x) => el("tr", {}, td(el("b", { textContent: x.evento })), td(fecha(x.desde)),
      td(String(x.dias), "num"), td(String(x.ventas), "num"), td(String(x.unidades), "num"), td(plata(x.total), "num verde"))), "")));
};

// --- Tareas pendientes (impresiones, modelos para mandar): las carga cualquiera del equipo y al resto le llega el aviso ---
const escribeTareas = () => ["ventas", "feria", "pendientes", "productos"].some(puede); // igual que el servidor
const porHacer = () => db.tareas.filter((t) => !t._borrado && !t.hecha);
// V1.36: cada pedido con algo cobrado y sin terminar es una impresión por hacer. Sale de Ventas (no se copia), así no se duplica:
// "Empezar" lo pasa a En impresión e "Impreso" a Listo para entregar. V1.41: también si alguien lo pasó a mano a A imprimir sin cobrar (ideas personalizadas).
const paraImprimir = () => db.ventas.filter((v) => !v._borrado && v.origen !== "feria" && v.estado < 3 && (cobrado(v) > 0 || v.estado > 0))
  .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
// V1.37: "Para" = a quién del equipo le toca (Usuarios y comisiones). Vacío: botón "Asignar tarea" que se vuelve una lista.
// Sirve para tareas (t.asignado) y pedidos para imprimir (v.asignado); se guarda solo, así queda en la Auditoría.
const equipo = () => db.usuarios.filter((u) => !u._borrado).sort((a, b) => a.nombre.localeCompare(b.nombre));
function celdaPara(x, puedo, fechaTxt = "", rojo = false) {
  const quien = usuario(x.asignado)?.nombre || "";
  const fechaEl = fechaTxt ? el("small", { className: rojo ? "rojo" : "", textContent: fechaTxt }) : "";
  if (!puedo) return td(el("span", {}, quien || "—", fechaEl));
  const abrir = (e) => {
    const sel = el("select", { className: "en-linea", ariaLabel: "A quién le toca" }, el("option", { value: "", textContent: "Sin asignar" }),
      ...equipo().map((u) => el("option", { value: u.id, textContent: u.nombre })));
    sel.value = x.asignado || "";
    sel.addEventListener("change", () => { const antes = x.asignado || ""; x.asignado = sel.value; sel.blur(); guardar(); PINTAR.tareas();
      avisar(sel.value ? `Asignada a ${usuario(sel.value).nombre}.` : "Quedó sin asignar.", () => { x.asignado = antes; }); });
    sel.addEventListener("blur", () => setTimeout(() => PINTAR.tareas(), 0));
    e.currentTarget.replaceWith(sel); sel.focus(); try { sel.showPicker?.(); } catch { /* algunos navegadores no lo dejan */ }
  };
  return td(el("span", { className: "para" }, quien ? el("button", { type: "button", className: "link", textContent: quien, title: "Cambiar a quién le toca", onclick: abrir })
    : el("button", { type: "button", className: "btn chico asignar", textContent: "Asignar tarea", onclick: abrir }), fechaEl));
}
function pintarTareasN() { const n = porHacer().length + paraImprimir().length; $("#tareas-n").hidden = !n; $("#tareas-n").textContent = String(n); }
for (const s of document.querySelectorAll("#v-tareas .filtros select")) s.addEventListener("input", () => PINTAR.tareas());
// V1.71: filtros por origen, tipo, para y cliente. Las opciones salen de lo que hay en la lista; lo elegido se mantiene al repintar.
const FILTROS_TAREAS = [["origen", "Todos los orígenes"], ["tipo", "Todos los tipos"], ["para", "Para todos"], ["cliente", "Todos los clientes"]];
PINTAR.tareas = () => {
  const hechas = $("#tareas-filtro").value === "hechas", puedo = escribeTareas();
  $("#nueva-tarea").hidden = !puedo;
  const lista = db.tareas.filter((t) => !t._borrado && !!t.hecha === hechas)
    .sort((a, b) => String(b.hecha).localeCompare(String(a.hecha))); // hechas: la última primero (por hacer se ordena abajo). String: un registro raro no deja la lista en blanco
  const vencida = (t) => t.para && t.para < hoy();
  // V1.58: por hacer, pedidos y tareas juntos por cuándo se agregaron, del más viejo al más nuevo, con la hora.
  const para = (x) => usuario(x.asignado)?.nombre || "Sin asignar";
  const pedidos = hechas ? [] : paraImprimir().map((v) => [v.fecha, { origen: tipoVenta(v), tipo: ESTADOS[v.estado], para: para(v), cliente: cliente(v.cliente).nombre }, el("tr", { className: "tarea-pedido" },
    td(el("span", {}, el("b", { textContent: `Imprimir pedido N° ${v.numero}` }), el("small", { textContent: `Cliente: ${cliente(v.cliente).nombre}` }),
      el("small", { textContent: productosDe(v) }), v.presupuesto && v.nota ? el("small", { textContent: `Pidió: ${v.nota}` }) : "")), td(ESTADOS[v.estado]),
    celdaPara(v, puede("ventas pendientes")), td(el("span", {}, tipoVenta(v), el("small", { textContent: fechaHoraCorta(v.fecha) }))),
    td(accionesPedido(v), "num"))]);
  const filas = [...pedidos, ...lista.map((t) => [t.creada, { origen: "Tarea cargada a mano", tipo: t.tipo || "Sin tipo", para: para(t), cliente: t.cliente ? cliente(t.cliente).nombre : "Sin cliente" }, el("tr", {},
    td(el("span", {}, el("b", { textContent: t.titulo }), t.cliente ? el("small", { textContent: `Cliente: ${cliente(t.cliente).nombre}` }) : "",
      t.detalle ? el("small", { textContent: t.detalle }) : "")), td(t.tipo),
    celdaPara(t, puedo && !hechas, t.para ? new Date(t.para + "T12:00").toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit" }) : "", vencida(t) && !hechas),
    td(el("span", {}, t.creadaPor ? `Cargó ${t.creadaPor}` : "—", el("small", { textContent: hechas ? `Hecha por ${t.hechaPor || "—"} el ${fecha(t.hecha)}` : t.creada ? fechaHoraCorta(t.creada) : "" }))),
    td(puedo ? el("span", { className: "acciones" }, el("button", { type: "button", className: "btn sec chico", textContent: "Editar", ariaLabel: `Editar: ${t.titulo}`, onclick: () => abrirTarea(t) }),
      el("button", { type: "button", className: hechas ? "btn sec chico" : "btn chico lleno-ok", textContent: hechas ? "Volver a abrir" : "Hecha",
      ariaLabel: `${hechas ? "Volver a abrir" : "Marcar hecha"}: ${t.titulo}`,
      onclick: () => { Object.assign(t, hechas ? { hecha: null, hechaPor: "" } : { hecha: new Date().toISOString(), hechaPor: cuentaActual().nombre }); guardar(); PINTAR.tareas();
        if (!hechas) avisar(`Listo: "${t.titulo}" quedó hecha.`, () => Object.assign(t, { hecha: null, hechaPor: "" })); } }),
      el("button", { type: "button", className: "btn sec chico peligro", textContent: "Borrar", ariaLabel: `Borrar: ${t.titulo}`, onclick: () => borrarTarea(t) })) : "", "num"))])];
  if (!hechas) filas.sort((a, b) => String(a[0] || "").localeCompare(String(b[0] || "")));
  const elegido = {};
  for (const [k, todos] of FILTROS_TAREAS) {
    const sel = $(`#tareas-f-${k}`), antes = sel.value;
    const valores = [...new Set(filas.map((f) => f[1][k]))].sort((a, b) => a.localeCompare(b));
    sel.replaceChildren(el("option", { value: "", textContent: todos }), ...valores.map((x) => el("option", { value: x, textContent: x })));
    sel.value = valores.includes(antes) ? antes : "";
    elegido[k] = sel.value;
  }
  const filtradas = filas.filter((f) => FILTROS_TAREAS.every(([k]) => !elegido[k] || f[1][k] === elegido[k]));
  $("#tareas-lista").replaceChildren(tabla(["Tarea", "Tipo", "Para", "Origen", ""], filtradas.map((f) => f[2]),
  filas.length ? "No hay nada con esos filtros." : hechas ? "Todavía no hay tareas hechas." : "No hay nada pendiente. ¡Bien ahí!", "t-tareas"));
  pintarTareasN();
};
// V1.63: una tarea cargada a mano no toca nada más: se borra con una confirmación y Deshacer (queda en la Auditoría).
function borrarTarea(t) {
  confirmar(`¿Borrar la tarea "${t.titulo}"?`, "Se quita de Tareas pendientes para todo el equipo y queda anotado en la Auditoría. Si te arrepentís, tocá Deshacer en el aviso.", "Borrar", () => {
    const i = db.tareas.indexOf(t);
    db.tareas.splice(i, 1); guardar(); PINTAR.tareas();
    avisar(`Borramos "${t.titulo}".`, () => db.tareas.splice(i, 0, t));
  });
}
// Nueva o editar (V1.35): la misma ventana; el cliente es opcional y sale de la lista de Clientes.
let tareaEdit = null;
function abrirTarea(t = null) {
  tareaEdit = t;
  const f = $("#f-tarea");
  f.reset(); $("#tarea-error").textContent = "";
  $("#d-tarea-t").textContent = t ? "Editar tarea" : "Nueva tarea";
  const clientes = db.clientes.filter(vivo).sort((a, b) => a.nombre.localeCompare(b.nombre));
  // Quien no ve Clientes no tiene la lista: se conserva el que ya tenía la tarea.
  const guardado = t?.cliente && !clientes.some((c) => c.id === t.cliente) ? [el("option", { value: t.cliente, textContent: "El cliente que ya tenía" })] : [];
  f.cliente.replaceChildren(el("option", { value: "", textContent: "Sin cliente" }), ...guardado, ...clientes.map((c) => el("option", { value: c.id, textContent: c.nombre })));
  // V1.71: los tipos son los de siempre más los que ya se usaron; "+ Tipo nuevo…" deja escribir uno y desde ahí queda en la lista.
  const tipos = [...new Set(["Impresión", "Enviar modelo", "Otro", ...db.tareas.filter((x) => !x._borrado && x.tipo).map((x) => x.tipo)])];
  f.tipo.replaceChildren(...tipos.map((x) => el("option", { value: x, textContent: x })), el("option", { value: "__nuevo", textContent: "+ Tipo nuevo…" }));
  $("#tarea-tipo-nuevo").hidden = true;
  if (t) for (const k of ["titulo", "tipo", "para", "detalle", "cliente"]) f[k].value = t[k] || "";
  $("#d-tarea").showModal();
}
$("#nueva-tarea").addEventListener("click", () => abrirTarea());
$("#f-tarea").tipo.addEventListener("change", (e) => { const nuevo = e.target.value === "__nuevo"; $("#tarea-tipo-nuevo").hidden = !nuevo; if (nuevo) $("#f-tarea").tipoNuevo.focus(); });
$("#f-tarea").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, titulo = f.titulo.value.trim();
  if (!titulo) { e.preventDefault(); $("#tarea-error").textContent = "Escribí qué hay que hacer."; return; }
  const tipo = f.tipo.value === "__nuevo" ? f.tipoNuevo.value.trim() : f.tipo.value;
  if (!tipo) { e.preventDefault(); $("#tarea-error").textContent = "Escribí el nombre del tipo nuevo."; f.tipoNuevo.focus(); return; }
  const datos = { titulo, tipo, para: f.para.value, detalle: f.detalle.value.trim(), cliente: f.cliente.value };
  if (tareaEdit) Object.assign(tareaEdit, datos);
  else db.tareas.push({ id: "t" + Date.now().toString(36), ...datos, creadaPor: cuentaActual().nombre, creada: new Date().toISOString(), hecha: null });
  guardar(); PINTAR.tareas();
  avisar(tareaEdit ? "Tarea guardada." : "Tarea guardada. Al resto del equipo le llega el aviso.");
});

// --- Reparto: rutas de entrega por repartidor (usuario con cuenta del panel) ---
const miCuenta = () => (cuentaActual().usuario || "").toLowerCase();
const repartidores = () => db.usuarios.filter((u) => u.cuenta && !u._borrado);
const enRuta = (cuenta) => db.ventas.filter((v) => !v._borrado && v.reparto?.cuenta === cuenta && !v.reparto.entregado && v.estado < 4)
  .sort((a, b) => (a.reparto.orden || 0) - (b.reparto.orden || 0) || String(a.numero).localeCompare(String(b.numero)));
const entregadosHoy = (cuenta) => db.ventas.filter((v) => !v._borrado && v.reparto?.cuenta === cuenta && v.reparto.entregado && diaLocal(new Date(v.reparto.entregado)) === hoy());
function pintarRepartoN() { const n = enRuta(miCuenta()).length; $("#reparto-n").hidden = !n; $("#reparto-n").textContent = String(n); }
function entregar(v, si) {
  Object.assign(v, marcarEntrega(v, si)); guardar(); PINTAR.reparto();
  avisar(si ? `Pedido N° ${v.numero} entregado.` : `Pedido N° ${v.numero} volvió a la ruta.`, si ? () => entregar(v, false) : null);
}
const linkMapa = (d) => (d ? el("a", { href: mapaDe(d), target: "_blank", rel: "noopener", textContent: d }) : el("span", { className: "sub", textContent: "Sin dirección" }));
const linkWa = (tel) => (tel ? el("a", { href: `https://wa.me/${waDe(tel)}`, target: "_blank", rel: "noopener", textContent: `WhatsApp ${tel}` }) : "");
const botonMaps = (lista) => el("a", { className: "btn", href: rutaMaps(lista.map((v) => v.reparto.dir)), target: "_blank", rel: "noopener", textContent: "Abrir ruta en Google Maps" });
const productosDe = (v) => v.items.filter((i) => i.id !== DESCUENTO).map((i) => `${i.cant} x ${i.nombre}`).join(", ");
PINTAR.reparto = () => {
  // Mi ruta: lo que tengo que entregar yo, en orden, con lo que hay que cobrar.
  const yo = miCuenta(), mia = enRuta(yo), hechos = entregadosHoy(yo), muestro = puede("reparto") && (mia.length || hechos.length || !puede("ventas"));
  $("#mi-ruta").replaceChildren(...(muestro ? [el("div", { className: "caja mi-ruta" },
    el("div", { className: "caja-cab" }, el("h2", { textContent: mia.length ? `Mi ruta · ${plural(mia.length, "entrega", "entregas")}` : "Mi ruta" }), mia.length ? botonMaps(mia) : ""),
    mia.length ? el("ol", { className: "paradas" }, ...mia.map((v) => el("li", {},
      el("div", {}, el("b", { textContent: `${cliente(v.cliente).nombre} · N° ${v.numero}` }),
        el("p", {}, linkMapa(v.reparto.dir)), el("p", {}, linkWa(v.reparto.tel)),
        el("p", { className: "sub chico", textContent: productosDe(v) }), v.nota ? el("p", { className: "sub chico", textContent: `Nota: ${v.nota}` }) : "",
        saldo(v) ? el("p", { className: "cobrar", textContent: `Cobrar ${plata(saldo(v), v.moneda)}` }) : el("p", { className: "sub chico", textContent: "Ya está pago" })),
      el("button", { type: "button", className: "btn", textContent: "Entregado", ariaLabel: `Entregado: pedido N° ${v.numero}`, onclick: () => entregar(v, true) }))))
      : el("p", { className: "vacio", textContent: hechos.length ? "¡Terminaste la ruta de hoy!" : "No tenés entregas asignadas." }),
    hechos.length ? el("details", {}, el("summary", { textContent: `Entregados hoy (${hechos.length})` }), ...hechos.map((v) => el("p", { className: "fila-hecha" },
      el("span", { textContent: `${cliente(v.cliente).nombre} · N° ${v.numero}` }),
      el("button", { type: "button", className: "btn sec chico", textContent: "Deshacer", onclick: () => entregar(v, false) })))) : "")] : []));
  pintarRepartoN();
  $("#armar-ruta").hidden = !puede("ventas");
  if (!puede("ventas")) return;
  // Armar rutas: quién reparte, su lista en orden (con flechas) y los pedidos sin asignar.
  const sel = $("#reparto-quien"), lista = repartidores(), antes = sel.value;
  sel.replaceChildren(...lista.map((u) => el("option", { value: u.cuenta, textContent: u.nombre })));
  sel.value = lista.some((u) => u.cuenta === antes) ? antes : lista.find((u) => /jhoan/i.test(u.nombre))?.cuenta || lista[0]?.cuenta || "";
  const quien = sel.value, ruta = enRuta(quien), hoyHechos = entregadosHoy(quien);
  // Mover renumera toda la ruta 1, 2, 3…: si dos paradas quedaron con el mismo número, cambiarlas no las movía.
  const mover = (i, d) => { const l = [...ruta]; [l[i], l[i + d]] = [l[i + d], l[i]]; l.forEach((v, n) => { v.reparto.orden = n + 1; }); guardar(); PINTAR.reparto(); };
  const flecha = (i, d, t) => el("button", { type: "button", className: "btn sec chico", textContent: t, disabled: !ruta[i + d], ariaLabel: d < 0 ? "Subir" : "Bajar", onclick: () => mover(i, d) });
  $("#reparto-ruta").replaceChildren(!quien ? el("p", { className: "vacio", textContent: "Nadie reparte todavía. En Usuarios y comisiones, elegí la cuenta de acceso de quien reparte (y dale el permiso Reparto en Accesos)." })
    : ruta.length ? el("ol", { className: "paradas" }, ...ruta.map((v, i) => el("li", {},
      el("div", {}, el("b", { textContent: `${cliente(v.cliente).nombre} · N° ${v.numero}` }),
        el("input", { value: v.reparto.dir || "", placeholder: "Dirección", ariaLabel: `Dirección del pedido N° ${v.numero}`, maxLength: 160,
          onchange: (e) => { v.reparto.dir = e.target.value.trim(); guardar(); } }),
        el("p", { className: "sub chico", textContent: `${nombreEstado(v)}${saldo(v) ? ` · Cobrar ${plata(saldo(v), v.moneda)}` : ""}` })),
      el("div", { className: "botones" }, flecha(i, -1, "↑"), flecha(i, 1, "↓"),
        el("button", { type: "button", className: "btn sec chico", textContent: "Quitar", ariaLabel: `Quitar de la ruta: pedido N° ${v.numero}`,
          onclick: () => { delete v.reparto; guardar(); PINTAR.reparto(); } })))))
    : el("p", { className: "vacio", textContent: "La ruta está vacía. Agregá pedidos de la lista." }),
    ruta.length ? el("p", { className: "acciones-form" }, botonMaps(ruta)) : "",
    hoyHechos.length ? el("p", { className: "sub chico", textContent: `Entregó hoy: ${hoyHechos.map((v) => "N° " + v.numero).join(", ")}` }) : "");
  const libres = db.ventas.filter((v) => !v._borrado && v.estado < 4 && !v.reparto && v.origen !== "feria")
    .sort((a, b) => (b.estado === 3) - (a.estado === 3) || a.fecha.localeCompare(b.fecha));
  $("#reparto-libres").replaceChildren(tabla(["Pedido", "Entrega", ""], libres.map((v) => el("tr", {},
    td(el("span", {}, el("b", { textContent: `N° ${v.numero} · ${cliente(v.cliente).nombre}` }), el("small", { textContent: nombreEstado(v) }))),
    td(v.entrega || "—"),
    td(el("button", { type: "button", className: "btn sec chico", textContent: "Agregar", disabled: !quien, ariaLabel: `Agregar a la ruta: pedido N° ${v.numero}`,
      onclick: () => { const c = cliente(v.cliente);
        v.reparto = { cuenta: quien, orden: Math.max(0, ...ruta.map((x) => x.reparto.orden)) + 1, dir: dirReparto(v, c), tel: c.whatsapp || "", entregado: null };
        guardar(); PINTAR.reparto(); } }), "num"))), "No hay pedidos sin entregar.", "t-reparto"));
};
$("#reparto-quien").addEventListener("change", () => PINTAR.reparto());

// --- Cuentas pendientes ---
PINTAR.pendientes = () => {
  const lista = db.ventas.filter(saldo).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const total = porMoneda(lista, saldo), viejas = lista.filter((v) => diasDesde(v.fecha) > 15);
  $("#kpis-deuda").replaceChildren(
    kpi("Por cobrar", plata(total.UYU), total.USD ? plata(total.USD, "USD") : plural(lista.length, "venta"), "ambar"),
    kpi("Hace más de 15 días", String(viejas.length), viejas.length ? plata(porMoneda(viejas, saldo).UYU) : "Nada atrasado"),
    kpi("Listos sin pagar", String(lista.filter((v) => v.estado >= 3).length), "Cobrar al entregar"));
  $("#pendientes-lista").replaceChildren(tabla([...CAB_VENTAS, "Hace", ""], lista.map((v) => {
    const c = cliente(v.cliente);
    const msg = `¡Hola, ${c.nombre.split(" ")[0]}! Te recordamos que del pedido N° ${v.numero} de Aukan3D queda un saldo de ${plata(saldo(v), v.moneda)}. ¡Gracias!`;
    return filaVenta(v, [td(plural(diasDesde(v.fecha), "día"), diasDesde(v.fecha) > 15 ? "ambar" : ""), td(el("span", { className: "acciones" },
      el("button", { type: "button", className: "btn chico", textContent: "Cobrar", onclick: () => abrirPago(v.numero) }),
      c.whatsapp ? el("a", { className: "btn sec chico", href: `https://wa.me/${waDe(c.whatsapp)}?text=${encodeURIComponent(msg)}`, target: "_blank", rel: "noopener", textContent: "Recordar", ariaLabel: `Recordarle a ${c.nombre} por WhatsApp` }) : ""))]);
  }), "No hay nada pendiente de cobro.", "t-ventas"));
};

// --- Borrar: si ya está en una venta, no se borra: se descataloga (queda oculto en listas y tienda, con su historial). ---
// Lo mismo hace el servidor si le llega el borrado. Los descatalogados se ven con el filtro "Descatalogados" y se reactivan desde Editar.
// [está usado, cómo se llama, en qué documento, pantalla]
const QUE = { productos: [(x) => productoUsado(db, x.id), "El producto", "una venta", "Productos y precios"], clientes: [(x) => clienteUsado(db, x.id), "El cliente", "una venta", "Clientes"],
  proveedores: [(x) => proveedorUsado(db, x.nombre), "El proveedor", "un material", "Proveedores"], materiales: [(x) => materialUsado(db, x.id), "El material", "la ficha de un producto", "Materiales"] };
const yaEnDocumento = (col, x) => `${QUE[col][1]} "${x.nombre}" ya es parte de un documento (${QUE[col][2]}), así que no se borra: se descataloga.`;
function botonBorrar(b, col, x) {
  b.hidden = !x;
  if (!x) return;
  b.textContent = x.descatalogado ? "Reactivar" : "Borrar";
  b.classList.toggle("peligro", !x.descatalogado);
  b.onclick = () => { b.closest("dialog").close(); x.descatalogado ? reactivar(col, x) : pedirBorrar(col, x); };
}
// En cada fila de la lista: Borrar (con confirmación) o, si está descatalogado, Reactivar.
const borrarFila = (col, x) => el("button", { type: "button", className: "btn sec chico" + (x.descatalogado ? "" : " peligro"), textContent: x.descatalogado ? "Reactivar" : "Borrar",
  ariaLabel: `${x.descatalogado ? "Reactivar" : "Borrar"} ${x.nombre}`, onclick: () => (x.descatalogado ? reactivar(col, x) : pedirBorrar(col, x)) });
// Todo lo que se borra en el panel pregunta antes. Si ya está en un documento, avisa que se va a descatalogar.
let alConfirmar = null;
function confirmar(titulo, texto, ok, accion) {
  alConfirmar = accion;
  $("#d-borrar-t").textContent = titulo; $("#borrar-texto").textContent = texto; $("#borrar-ok").textContent = ok;
  $("#d-borrar").showModal();
}
$("#f-borrar").addEventListener("submit", (e) => { const a = alConfirmar; alConfirmar = null; if (e.submitter?.value === "ok") a?.(); }); // a puede pedir otra confirmación (V1.63)
function pedirBorrar(col, x) {
  const usado = QUE[col][0](x);
  confirmar(usado ? `¿Descatalogar ${x.nombre}?` : `¿Borrar ${x.nombre}?`,
    usado ? `${yaEnDocumento(col, x)} Deja de aparecer en las listas${col === "productos" ? " y en la tienda" : ""}, pero su historial queda. Lo podés reactivar desde "Descatalogados".`
      : "No es parte de ningún documento, así que se borra. Si te arrepentís, tocá Deshacer en el aviso que aparece abajo.",
    usado ? "Descatalogar" : "Borrar", () => borrarODescatalogar(col, x));
}
function borrarODescatalogar(col, x) {
  const lista = db[col], i = lista.indexOf(x), activo = x.activo;
  const usado = QUE[col][0](x);
  if (usado) { x.descatalogado = hoy(); if (col === "productos") x.activo = false; } else lista.splice(i, 1);
  guardar(); repintar();
  avisar(usado ? `${yaEnDocumento(col, x)} Lo ves en ${QUE[col][3]} > Descatalogados.` : `Borramos ${x.nombre}.`,
    () => { if (!usado) return lista.splice(i, 0, x); delete x.descatalogado; if (col === "productos") x.activo = activo; });
}
function reactivar(col, x) {
  delete x.descatalogado;
  guardar(); repintar();
  avisar(col === "productos" ? `${x.nombre} volvió al catálogo, oculto en la tienda. Para venderlo, editalo y marcá "Se muestra en la tienda".` : `${x.nombre} volvió a la lista de ${QUE[col][3].toLowerCase()}.`,
    () => { x.descatalogado = hoy(); });
}

// --- Clientes ---
for (const id of ["#clientes-q", "#clientes-ver"]) $(id).addEventListener("input", () => PINTAR.clientes());
PINTAR.clientes = () => {
  const q = normalizar($("#clientes-q").value.trim());
  const descat = $("#clientes-ver").value === "descat";
  const lista = db.clientes.filter((c) => !c.descatalogado === !descat && (!q || normalizar([c.nombre, c.whatsapp, c.zona, c.email].join(" ")).includes(q)))
    .map((c) => ({ c, ventas: db.ventas.filter((v) => v.cliente === c.id) }))
    .sort((a, b) => (b.ventas[0]?.fecha || "").localeCompare(a.ventas[0]?.fecha || ""));
  $("#clientes-lista").replaceChildren(tabla(["Cliente", "WhatsApp", "Zona", "#Compras", "#Total comprado", "#Saldo", "Última compra", ""], lista.map(({ c, ventas }) => el("tr", {},
    td(el("b", { textContent: c.nombre })), td(c.whatsapp || "—"), td(c.zona || "—"), td(String(ventas.length), "num"),
    td(dosMonedas(porMoneda(ventas, totalVenta)), "num"),
    td(suma(ventas, saldo) ? dosMonedas(porMoneda(ventas, saldo)) : "—", "num" + (suma(ventas, saldo) ? " ambar" : "")),
    td(ventas[0] ? fecha(ventas[0].fecha) : "—"),
    td(el("span", { className: "acciones" },
      el("button", { type: "button", className: "btn sec chico", textContent: "Editar", onclick: () => abrirCliente(c) }), borrarFila("clientes", c),
      ventas.length ? el("button", { type: "button", className: "btn sec chico", textContent: "Pedidos", onclick: () => { $("#ventas-q").value = c.nombre; location.hash = "#ventas"; } }) : ""))))
  , descat ? "No hay clientes descatalogados." : "No hay clientes con esa búsqueda.", "t-clientes"));
};
let clienteEdit = null, alGuardarCliente = null;
function abrirCliente(c, despues = null) {
  clienteEdit = c; alGuardarCliente = despues;
  const f = $("#f-cliente");
  f.reset();
  for (const k of ["nombre", "whatsapp", "email", "zona"]) f[k].value = c?.[k] || "";
  $("#d-cliente-t").textContent = c ? "Editar cliente" : "Nuevo cliente";
  botonBorrar($("#borrar-cliente"), "clientes", c);
  $("#cliente-error").textContent = "";
  $("#d-cliente").showModal();
}
$("#nuevo-cliente").addEventListener("click", () => abrirCliente(null));
$("#f-cliente").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const d = Object.fromEntries(new FormData(e.target));
  for (const k in d) d[k] = d[k].trim();
  const error = (t) => { e.preventDefault(); $("#cliente-error").textContent = t; };
  if (!d.nombre) return error("Poné el nombre.");
  if (d.whatsapp && !/^\+?[0-9 ]{8,20}$/.test(d.whatsapp)) return error("El WhatsApp tiene que tener solo números (ej. 099 123 456).");
  if (d.email && !e.target.email.checkValidity()) return error("Revisá el correo.");
  const c = clienteEdit || { id: "c" + Date.now().toString(36) };
  Object.assign(c, d);
  if (!clienteEdit) db.clientes.push(c);
  guardar(); repintar();
  alGuardarCliente?.(c);
  avisar("Cliente guardado.");
});

// --- Novedades a clientes: push a los celulares (servidor), WhatsApp uno por uno y correo con copia oculta ---
const fnov = $("#f-novedad");
let celularesNov = null;
const CANALES_NOV = { whatsapp: "WhatsApp", correo: "Correo", celular: "Celular" };
function plantillaNovedad() { const [t, x] = PLANTILLAS_NOVEDAD[fnov.tipo.value] || ["", ""]; fnov.titulo.value = t; fnov.texto.value = x; }
fnov.tipo.addEventListener("change", plantillaNovedad);
function registrarNovedad(canal, cuantos) {
  db.novedades.push({ id: "n" + Date.now().toString(36), titulo: fnov.titulo.value.trim(), texto: fnov.texto.value.trim(), url: fnov.url.value, tipo: fnov.tipo.value,
    fecha: new Date().toISOString(), por: cuentaActual().nombre, canal, cuantos });
  guardar();
}
function novedadLista() {
  const error = (t) => { $("#novedad-error").textContent = t; return false; };
  if (!fnov.titulo.value.trim() || !fnov.texto.value.trim()) return error("Poné el título y el mensaje.");
  if (/\[[^\]]*\]/.test(fnov.titulo.value + fnov.texto.value)) return error("Quedó algo entre corchetes [ ]: cambialo por el dato real.");
  return !error("");
}
PINTAR.novedades = () => {
  if (!fnov.titulo.value && !fnov.texto.value) plantillaNovedad();
  if (API && celularesNov == null) llamar("/api/admin/novedades").then((r) => { celularesNov = r.celulares; PINTAR.novedades(); }).catch(() => {});
  const wa = activosPor(db.suscriptores, "whatsapp"), mail = activosPor(db.suscriptores, "correo");
  const activos = db.suscriptores.filter((s) => !s._borrado && !s.baja);
  $("#novedades-kpis").replaceChildren(kpi("Anotados", String(activos.length), "sin contar las bajas"), kpi("Por WhatsApp", String(wa.length), ""), kpi("Por correo", String(mail.length), ""),
    kpi("Celulares", API ? (celularesNov == null ? "…" : String(celularesNov)) : "—", API ? "con avisos activados" : "solo con el servidor"));
  $("#novedad-botones").replaceChildren(
    API ? el("button", { type: "button", className: "btn", textContent: `Avisar a los celulares${celularesNov ? ` (${celularesNov})` : ""}`, disabled: !celularesNov, onclick: enviarCelulares }) : "",
    el("button", { type: "button", className: "btn sec", textContent: `Mandar por WhatsApp (${wa.length})`, disabled: !wa.length, onclick: () => abrirNovWa(wa) }),
    el("button", { type: "button", className: "btn sec", textContent: `Mandar por correo (${mail.length})`, disabled: !mail.length, onclick: () => {
      if (!novedadLista()) return;
      const cuerpo = conNombre(fnov.texto.value.trim(), "") + "\n\nPara no recibir más novedades, respondé este correo con la palabra BAJA.";
      location.href = `mailto:?bcc=${mail.map((s) => encodeURIComponent(s.email)).join(",")}&subject=${encodeURIComponent(fnov.titulo.value.trim())}&body=${encodeURIComponent(cuerpo)}`;
      registrarNovedad("correo", mail.length); PINTAR.novedades();
    } }));
  const lista = [...db.suscriptores].filter((s) => !s._borrado).sort((a, b) => !!a.baja - !!b.baja || String(b.fecha).localeCompare(String(a.fecha)));
  $("#suscriptores-lista").replaceChildren(tabla(["Nombre", "Recibe por", "Contacto", "Desde", ""], lista.map((s) => el("tr", { className: s.baja ? "apagado" : "" },
    td(el("b", { textContent: s.nombre })), td((s.canales || []).map((c) => CANALES_NOV[c] || c).join(", ")), td([s.whatsapp, s.email].filter(Boolean).join(" · ") || "—"),
    td(s.fecha ? fecha(s.fecha) : "—"),
    td(s.baja ? el("small", { textContent: "Se dio de baja" }) : el("button", { type: "button", className: "btn sec chico", textContent: "Dar de baja", ariaLabel: `Dar de baja a ${s.nombre}`,
      onclick: () => { s.baja = new Date().toISOString(); guardar(); PINTAR.novedades(); avisar(`${s.nombre} ya no recibe novedades.`, () => { s.baja = ""; }); } }), "num"))),
  "Todavía no se anotó nadie. En la tienda está el botón \"Quiero recibir novedades\".", "t-nov"));
  const hist = [...db.novedades].filter((n) => !n._borrado).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 30);
  $("#novedades-hist").replaceChildren(tabla(["Fecha", "Novedad", "Por", "#A cuántos"], hist.map((n) => el("tr", {},
    td(fecha(n.fecha)), td(el("span", {}, el("b", { textContent: n.titulo }), el("small", { textContent: conNombre(n.texto, "") }))), td(CANALES_NOV[n.canal || "celular"]),
    td(String(n.cuantos ?? n.celulares ?? 0), "num"))), "Todavía no mandaste novedades.", "t-nov"));
};
async function enviarCelulares(e) {
  if (!novedadLista()) return;
  e.target.disabled = true;
  try {
    let r = await llamar("/api/admin/novedades", { titulo: fnov.titulo.value.trim(), texto: conNombre(fnov.texto.value.trim(), ""), url: fnov.url.value, tipo: fnov.tipo.value });
    // De a 40 celulares por vez (límite del plan gratis de Cloudflare): se sigue con los siguientes hasta llegar a todos.
    for (let parte = 1; r.quedan > 0 && parte < 50; parte++) {
      avisar(`Mandando… ${plural(r.celulares, "celular", "celulares")} hasta ahora.`);
      r = await llamar("/api/admin/novedades", { id: r.novedad.id, parte });
    }
    await traerServidor();
    const anotados = r.novedad?.anotados || r.celulares;
    avisar(`Listo: le llegó a ${plural(r.celulares, "celular", "celulares")}${anotados > r.celulares ? ` de ${anotados} (los otros ya no tienen los avisos activados)` : ""}.`);
  } catch (err) { if (err.message !== "sesion") avisar(err.message === "limite" ? "Mandaste muchas seguidas. Probá en un rato." : "No se pudo mandar. Probá de nuevo."); }
  PINTAR.novedades();
}
function abrirNovWa(lista) {
  if (!novedadLista()) return;
  const t = fnov.texto.value.trim();
  $("#nov-wa-lista").replaceChildren(...lista.map((s) => el("li", {}, el("span", {}, el("b", { textContent: s.nombre }), el("small", { textContent: s.whatsapp })),
    el("a", { className: "btn sec chico", target: "_blank", rel: "noopener", textContent: "Enviar", href: `https://wa.me/${waDe(s.whatsapp)}?text=${encodeURIComponent(conNombre(t, s.nombre))}`,
      onclick: (e) => { e.currentTarget.textContent = "Enviado ✓"; } }))));
  registrarNovedad("whatsapp", lista.length);
  $("#d-nov-wa").showModal();
  PINTAR.novedades();
}

// --- Distribuidores: clientes con tarifa (c.dist), lo que encargan y lo que ganamos con cada uno ---
const tarifaTexto = (d) => [`${d.desc || 0} % de descuento`, ...(d.escala || []).map((e) => `desde ${e.desde} u.: ${e.desc} % más`)].join(" · ");
$("#dist-periodo").addEventListener("input", () => PINTAR.distribuidores());
PINTAR.distribuidores = () => {
  const p = $("#dist-periodo").value, h = hoy();
  const filas = resumenDistribuidores(db, p === "mes" ? h.slice(0, 8) + "01" : p === "anio" ? h.slice(0, 5) + "01-01" : "", "");
  const conPortal = API && puede("accesos");
  if (conPortal && !accesosDist) llamar("/api/admin/distribuidores").then((r) => { accesosDist = r.accesos; invitacionesDist = r.invitaciones || []; PINTAR.distribuidores(); }).catch(() => {});
  $("#abrir-portal").href = linkPortal();
  $("#distribuidores-lista").replaceChildren(tabla(["Distribuidor", "#Pedidos", "#Unidades", "#Vendido", "#Ganancia", ...(conPortal ? ["Portal"] : []), ""], filas.map((x) => el("tr", {},
    td(el("span", {}, el("b", { textContent: x.cliente.nombre }), el("small", { textContent: tarifaTexto(x.cliente.dist) }))),
    td(String(x.pedidos), "num"), td(String(x.unidades), "num"), td(plata(x.vendido), "num"),
    td(x.ganancia == null ? "—" : el("span", {}, plata(x.ganancia), x.sinCosto ? el("small", { textContent: "Hay productos sin costo" }) : ""), "num"),
    conPortal ? td(celdaPortal(x.cliente)) : "",
    td(el("span", { className: "acciones" },
      el("button", { type: "button", className: "btn sec chico", textContent: "Editar", ariaLabel: `Editar ${x.cliente.nombre}`, onclick: () => abrirDistribuidor(x.cliente) }), borrarFila("clientes", x.cliente),
      x.pedidos ? el("button", { type: "button", className: "btn sec chico", textContent: "Pedidos", onclick: () => { $("#ventas-q").value = x.cliente.nombre; location.hash = "#ventas"; } }) : ""), "num"))),
  "Todavía no hay distribuidores. Cargá el primero con \"+ Distribuidor\".", "t-dist"));
};
// Portal de distribuidores (distribuidores/): una cuenta por distribuidor, la crea quien tiene permiso de Accesos.
let accesosDist = null, invitacionesDist = [];
const linkPortal = () => new URL("../distribuidores/", location.href).href + (PRUEBAS ? "?e=pruebas" : "");
function celdaPortal(c) {
  if (!accesosDist) return "…";
  const a = accesosDist.find((x) => x.distribuidor === c.id);
  return a ? el("span", {}, el("b", { textContent: a.usuario }),
    el("small", {}, el("button", { type: "button", className: "link", textContent: "Nueva contraseña", onclick: () => abrirAcceso(c, a) }), " · ",
      el("button", { type: "button", className: "link", textContent: "Quitar", onclick: () => quitarAcceso(c, a) })))
    : el("span", {}, el("span", { className: "acciones" },
      el("button", { type: "button", className: "btn chico", textContent: invitacionesDist.some((i) => i.cliente === c.id) ? "Invitar de nuevo" : "Invitar", title: "Le mandás un link para que complete sus datos y elija su contraseña", onclick: () => invitar(c) }),
      el("button", { type: "button", className: "btn sec chico", textContent: "Dar acceso", onclick: () => abrirAcceso(c, null) })),
      ...invitacionesDist.filter((i) => i.cliente === c.id).map((i) => el("small", { textContent: `Invitado, vence el ${new Date(i.vence).toLocaleDateString("es-UY")}` })));
}
// Invitación personal: link de un solo uso que vence a los 7 días. Una nueva anula la anterior.
async function invitar(c) {
  let r;
  try { r = await llamar("/api/admin/distribuidores/invitar", { cliente: c.id }); }
  catch (err) { if (err.message !== "sesion") avisar(err.message === "existe" ? `${c.nombre} ya tiene acceso.` : "No se pudo crear la invitación. Probá de nuevo."); return; }
  accesosDist = null; PINTAR.distribuidores();
  const link = new URL("../distribuidores/", location.href).href + `?${PRUEBAS ? "e=pruebas&" : ""}i=${r.token}`;
  const texto = `¡Hola ${c.nombre}! Te invitamos al portal de distribuidores de Aukan3D, donde ves tus precios y hacés tus pedidos.\nEntrá a este link, completá tus datos y elegí tu contraseña:\n${link}\nEl link es personal, sirve una sola vez y vence el ${new Date(r.vence).toLocaleDateString("es-UY")}.`;
  accesoDe = c;
  $("#f-acceso").reset();
  $("#d-acceso-t").textContent = `Invitación de ${c.nombre}`;
  $("#acceso-pedir").hidden = true; $("#acceso-listo").hidden = false; $("#acceso-error").textContent = "";
  $("#acceso-nota").textContent = "Mandale este mensaje. Si creás otra invitación, esta deja de servir.";
  mostrarMensajeAcceso(c, texto);
  $("#d-acceso").showModal();
}
function mostrarMensajeAcceso(c, texto) {
  $("#acceso-texto").textContent = texto;
  $("#acceso-pie").replaceChildren(
    el("button", { type: "button", className: "btn sec", textContent: "Copiar", onclick: () => navigator.clipboard?.writeText(texto).then(() => avisar("Copiado.")).catch(() => {}) }),
    c.whatsapp ? el("a", { className: "btn", href: `https://wa.me/${waDe(c.whatsapp)}?text=${encodeURIComponent(texto)}`, target: "_blank", rel: "noopener", textContent: "Mandar por WhatsApp" }) : "",
    el("button", { className: "btn sec", value: "cancel", formNoValidate: true, textContent: "Listo" }));
}
let accesoDe = null;
function abrirAcceso(c, a) {
  accesoDe = c;
  const f = $("#f-acceso");
  f.reset();
  f.usuario.value = a?.usuario || normalizar(c.nombre).replace(/[^a-z0-9]/g, "").slice(0, 20);
  $("#acceso-pedir").hidden = !!a; $("#acceso-listo").hidden = true;
  $("#acceso-error").textContent = "";
  $("#d-acceso-t").textContent = `Acceso de ${c.nombre}`;
  $("#acceso-pie").replaceChildren(el("button", { className: "btn sec", value: "cancel", formNoValidate: true, textContent: "Cancelar" }),
    el("button", { className: "btn", value: "ok", textContent: a ? "Dar contraseña nueva" : "Crear acceso" }));
  $("#d-acceso").showModal();
}
$("#f-acceso").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault();
  const f = e.target, c = accesoDe, boton = e.submitter;
  boton.disabled = true;
  try {
    const r = await llamar("/api/admin/distribuidores", { cliente: c.id, usuario: f.usuario.value.trim().toLowerCase() });
    accesosDist = null; PINTAR.distribuidores();
    const texto = `¡Hola ${c.nombre}! Ya podés hacer tus pedidos a Aukan3D desde acá:\n${linkPortal()}\nUsuario: ${r.usuario}\nContraseña temporal: ${r.clave}\nAl entrar te pide elegir una contraseña nueva.`;
    $("#acceso-pedir").hidden = true; $("#acceso-listo").hidden = false;
    $("#acceso-nota").textContent = "Mandale estos datos. La contraseña es temporal: se muestra una sola vez y al entrar le pide elegir otra.";
    mostrarMensajeAcceso(c, texto);
  } catch (err) {
    const m = { usuario: "El usuario va con letras, números, punto o guion (3 a 30).", existe: "Ese usuario ya existe. Probá con otro.", cliente: "Guardá primero el distribuidor." }[err.message];
    if (err.message !== "sesion") $("#acceso-error").textContent = m || "No se pudo crear el acceso. Probá de nuevo.";
  } finally { boton.disabled = false; }
});
async function quitarAcceso(c, a) {
  try { await llamar("/api/admin/distribuidores/quitar", { usuario: a.usuario }); accesosDist = null; PINTAR.distribuidores(); avisar(`${c.nombre} ya no puede entrar al portal.`); }
  catch (err) { if (err.message !== "sesion") avisar("No se pudo quitar el acceso. Probá de nuevo."); }
}
const fdi = $("#f-distribuidor");
let distEdit = null;
function pintarEscala(escala) {
  $("#dist-escala").replaceChildren(...[0, 1, 2].flatMap((i) => [
    el("label", {}, `Desde (unidades)`, el("input", { name: "e-desde", type: "number", min: 1, step: 1, inputMode: "numeric", placeholder: ["Ej. 20", "Ej. 50", "Ej. 100"][i], value: escala[i]?.desde || "" })),
    el("label", {}, `Descuento extra (%)`, el("input", { name: "e-desc", type: "number", min: 0, max: 50, step: 1, inputMode: "numeric", placeholder: ["Ej. 5", "Ej. 10", "Ej. 15"][i], value: escala[i]?.desc || "" }))]));
}
function abrirDistribuidor(c) {
  distEdit = c;
  fdi.reset();
  for (const k of ["nombre", "whatsapp", "email", "zona"]) fdi[k].value = c?.[k] || "";
  fdi.desc.value = c?.dist?.desc || "";
  pintarEscala(c?.dist?.escala || []);
  fdi.existente.replaceChildren(el("option", { value: "", textContent: "No, es nuevo" }),
    ...db.clientes.filter((x) => !x.dist && vivo(x)).sort((a, b) => a.nombre.localeCompare(b.nombre)).map((x) => el("option", { value: x.id, textContent: x.nombre })));
  $("#dist-existente-l").hidden = !!c;
  $("#quitar-distribuidor").hidden = !c;
  $("#d-distribuidor-t").textContent = c ? "Editar distribuidor" : "Nuevo distribuidor";
  botonBorrar($("#borrar-distribuidor"), "clientes", c);
  $("#distribuidor-error").textContent = "";
  $("#d-distribuidor").showModal();
}
$("#nuevo-distribuidor").addEventListener("click", () => abrirDistribuidor(null));
fdi.existente.addEventListener("change", () => { const c = db.clientes.find((x) => x.id === fdi.existente.value); for (const k of ["nombre", "whatsapp", "email", "zona"]) fdi[k].value = c?.[k] || ""; });
$("#quitar-distribuidor").addEventListener("click", () => {
  const c = distEdit, antes = c.dist;
  delete c.dist;
  guardar(); $("#d-distribuidor").close(); PINTAR.distribuidores();
  avisar(`${c.nombre} quedó como cliente común.`, () => { c.dist = antes; });
});
fdi.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const error = (t) => { e.preventDefault(); $("#distribuidor-error").textContent = t; };
  const d = Object.fromEntries(["nombre", "whatsapp", "email", "zona"].map((k) => [k, fdi[k].value.trim()]));
  if (!d.nombre) return error("Poné el nombre.");
  if (d.whatsapp && !/^\+?[0-9 ]{8,20}$/.test(d.whatsapp)) return error("El WhatsApp tiene que tener solo números (ej. 099 123 456).");
  if (d.email && !fdi.email.checkValidity()) return error("Revisá el correo.");
  const desc = Math.round(+fdi.desc.value || 0);
  if (desc < 0 || desc > 90) return error("La tarifa va de 0 a 90 %.");
  const desdes = [...fdi.querySelectorAll("[name=e-desde]")], descs = [...fdi.querySelectorAll("[name=e-desc]")];
  const escala = desdes.map((x, i) => ({ desde: Math.round(+x.value || 0), desc: Math.min(Math.max(Math.round(+descs[i].value || 0), 0), 50) }))
    .filter((x) => x.desde > 0 && x.desc > 0).sort((a, b) => a.desde - b.desde);
  const c = distEdit || db.clientes.find((x) => x.id === fdi.existente.value) || { id: "c" + Date.now().toString(36) };
  Object.assign(c, d, { dist: { ...c.dist, desc, escala } });
  if (!db.clientes.includes(c)) db.clientes.push(c);
  guardar(); PINTAR.distribuidores();
  avisar(`${c.nombre} guardado.`);
});

// --- Productos y stock ---
const cats = () => [...new Set(db.productos.filter((p) => vivo(p) && p.categoria).map((p) => p.categoria))].sort((a, b) => a.localeCompare(b));
const SIN_CAT = "\u0000sin"; // valor del filtro "Sin categoría"
const sinCategoria = (p) => vivo(p) && !String(p.categoria || "").trim();
// Las opciones se rehacen al pintar: así aparecen las categorías nuevas, y "Sin categoría" solo si hay alguno.
function opcionesFiltroCat() {
  const s = $("#prod-cat"), v = s.value, n = db.productos.filter(sinCategoria).length;
  s.replaceChildren(el("option", { value: "", textContent: "Todas las categorías" }), ...cats().map((c) => el("option", { value: c, textContent: c })),
    ...(n ? [el("option", { value: SIN_CAT, textContent: `Sin categoría (${n})` })] : []));
  s.value = [...s.options].some((o) => o.value === v) ? v : "";
  filtroSubs($("#prod-sub"), s.value === SIN_CAT ? "" : s.value);
}
// Filtro de subcategoría al lado del de categoría: solo aparece si la categoría elegida tiene (Crochet por personaje).
function filtroSubs(ss, cat) {
  const sv = ss.value, subs = subsDe(cat);
  ss.replaceChildren(el("option", { value: "", textContent: "Todas las subcategorías" }), ...subs.map((x) => el("option", { value: x, textContent: x })));
  ss.value = subs.includes(sv) ? sv : ""; ss.hidden = !subs.length;
}
for (const id of ["#prod-q", "#prod-cat", "#prod-sub", "#prod-stock"]) $(id).addEventListener("input", () => PINTAR.productos());
const seleccion = new Set(); // ids marcados en la lista (pueden estar fuera de la página visible)
let listaProductos = [];
// Stock listo y, si hay oferta, cuántas de esas unidades van con descuento (para decidir a qué ponerle oferta).
const tdStock = (p) => td(quedanEnOferta(p) ? el("span", {}, String(p.stock), el("small", { className: "oferta-en", textContent: `${quedanEnOferta(p)} en oferta` })) : p.stock ? String(p.stock) : "—", "num");
function filtrarProductos() {
  const q = normalizar($("#prod-q").value.trim()), cat = $("#prod-cat").value, sub = $("#prod-sub").value, st = $("#prod-stock").value;
  const filtro = { descat: (p) => p.descatalogado, oculto: (p) => !p.activo, faltan: (p) => !(p.tamano && p.material), sincosto: (p) => !p.costo, sinprecio: (p) => !p.precio, constock: (p) => p.stock > 0, oferta: (p) => quedanEnOferta(p) > 0 }[st];
  return db.productos.filter((p) => !p._borrado && !p.descatalogado === (st !== "descat") && (!cat || (cat === SIN_CAT ? sinCategoria(p) : p.categoria === cat)) && (!sub || p.subcategoria === sub) && (!q || normalizar(`${p.nombre} ${p.subcategoria}`).includes(q)) && (!filtro || filtro(p)));
}
function pintarSeleccion() {
  for (const id of seleccion) if (!db.productos.some((p) => p.id === id && !p._borrado)) seleccion.delete(id);
  $("#prod-sel").hidden = !seleccion.size;
  $("#prod-sel-n").textContent = `${plural(seleccion.size, "producto marcado", "productos marcados")}`;
  const todos = $("#sel-todos");
  if (todos) { const n = listaProductos.filter((p) => seleccion.has(p.id)).length; todos.checked = n > 0 && n === listaProductos.length; todos.indeterminate = n > 0 && n < listaProductos.length; }
}
$("#sel-limpiar").addEventListener("click", () => { seleccion.clear(); PINTAR.productos(); });
const gan = (p) => { const g = gananciaPct(p); return g == null ? "—" : g + " %"; };
// Modo edición: nombre, foto, categoría, subcategoría, costo, precio y visible se cambian en la misma tabla, sin abrir la ficha.
// Cada campo se guarda al salir de él (queda en la Auditoría como cualquier cambio) y se puede deshacer.
let editando = false;
$("#modo-edicion").addEventListener("click", (e) => {
  editando = !editando;
  Object.assign(e.currentTarget, { ariaPressed: String(editando), textContent: editando ? "Terminar edición" : "Modo edición" });
  PINTAR.productos();
});
// Se busca por id: si el panel se actualizó del servidor mientras editabas, el objeto de la fila ya no es el de la base.
function cambiarEnLinea(id, datos, alCambiar) {
  const p = productoDe(id);
  if (!p) return;
  const antes = Object.fromEntries(Object.keys(datos).map((k) => [k, p[k]]));
  if (Object.keys(datos).every((k) => datos[k] === p[k])) return;
  Object.assign(p, datos); guardar(); alCambiar?.(p);
  avisar(`Guardado: ${p.nombre}.`, () => Object.assign(p, antes));
}
const enLinea = ({ tag = "input", ...props }, ...hijos) => el(tag, { className: "en-linea", ...props }, ...hijos);
const numEnLinea = (p, k, fila) => enLinea({ type: "number", min: 0, step: 1, inputMode: "numeric", className: "en-linea num", value: p[k] || "", placeholder: k === "precio" ? "Consultar" : "—",
  ariaLabel: `${k === "costo" ? "Costo" : "Precio"} de ${p.nombre}`, onchange: (e) => cambiarEnLinea(p.id, { [k]: Math.max(Math.round(+e.target.value || 0), 0) }, (q) => { fila.ganancia.textContent = gan(q); }) });
// Subcategoría: las de la categoría en orden alfabético; "+ Nueva…" la deja escribir y se normaliza igual que en la ficha ("pokemon" = "Pokémon").
function subEnLinea(p, caja) {
  const subs = subsDe(p.categoria);
  if (p.subcategoria && !subs.includes(p.subcategoria)) subs.push(p.subcategoria), subs.sort((a, b) => a.localeCompare(b, "es"));
  const poner = (sub) => cambiarEnLinea(p.id, { subcategoria: sub }, (q) => subEnLinea(q, caja));
  const sel = enLinea({ tag: "select", ariaLabel: `Subcategoría de ${p.nombre}`, onchange: (e) => {
    if (e.target.value !== "+") return poner(e.target.value);
    const nueva = enLinea({ type: "text", placeholder: "Subcategoría nueva", ariaLabel: `Subcategoría nueva de ${p.nombre}`, onchange: (ev) => {
      const t = capital(ev.target.value.replace(/\s+/g, " ").trim());
      if (!t) return subEnLinea(productoDe(p.id) || p, caja);
      poner(subsDe(p.categoria).find((s) => normalizar(s) === normalizar(t)) || t);
    } });
    caja.replaceChildren(nueva); nueva.focus();
  } }, el("option", { value: "", textContent: "Sin subcategoría" }), ...subs.map((x) => el("option", { value: x, textContent: x })), el("option", { value: "+", textContent: "+ Nueva subcategoría…" }));
  sel.value = p.subcategoria || "";
  caja.replaceChildren(sel);
}
const fotoLinea = el("input", { type: "file", accept: "image/*", className: "sr", tabIndex: -1, ariaHidden: "true" });
document.body.append(fotoLinea);
let fotoDe = null; // [id, <img>] de la fila que pidió la foto
fotoLinea.addEventListener("change", async () => {
  const file = fotoLinea.files[0], [id, img] = fotoDe || [];
  fotoLinea.value = "";
  if (!file || !id) return;
  try { const f = await optimizarFoto(file); cambiarEnLinea(id, { foto: f, fotoV: (productoDe(id)?.fotoV || 0) + 1 }, () => { img.replaceWith(el("img", { src: f, alt: "", width: 44, height: 44, className: "mini-foto" })); }); }
  catch { avisar("No pudimos procesar esa imagen. Probá con JPG, PNG o WebP."); }
});
// Toda la celda marca la casilla (en el celular la casilla sola es chica para el dedo).
const marcaFila = (p) => Object.assign(td(el("input", { type: "checkbox", checked: seleccion.has(p.id), ariaLabel: `Marcar ${p.nombre}`, onchange: (e) => { e.target.checked ? seleccion.add(p.id) : seleccion.delete(p.id); e.target.closest("tr").classList.toggle("marcado", e.target.checked); pintarSeleccion(); } }), "marca"), { onclick: (e) => { if (e.target.tagName === "TD") e.target.firstChild.click(); } });
function filaEditable(p) {
  const fila = { ganancia: td(gan(p), "num") }, subCaja = el("span", { className: "sub-linea" });
  const nombre = enLinea({ type: "text", value: p.nombre, required: true, ariaLabel: "Nombre", onchange: (e) => {
    const t = e.target.value.replace(/\s+/g, " ").trim();
    if (!t) { e.target.value = productoDe(p.id)?.nombre || p.nombre; return avisar("El nombre no puede quedar vacío."); }
    e.target.value = t; cambiarEnLinea(p.id, { nombre: t });
  } });
  const cs = cats(), cat = enLinea({ tag: "select", ariaLabel: `Categoría de ${p.nombre}`, onchange: (e) => {
    const c = e.target.value, q = productoDe(p.id);
    cambiarEnLinea(p.id, { categoria: c, subcategoria: q && subsDe(c).includes(q.subcategoria) ? q.subcategoria : "" }, (x) => subEnLinea(x, subCaja));
  } }, ...(p.categoria ? [] : [el("option", { value: "", textContent: "Sin categoría", disabled: true })]), ...cs.map((c) => el("option", { value: c, textContent: c })));
  cat.value = p.categoria || "";
  subEnLinea(p, subCaja);
  const img = p.foto ? el("img", { src: foto(p.foto), alt: "", width: 44, height: 44, loading: "lazy", className: "mini-foto" }) : el("span", { className: "mini-foto vacia", textContent: "3D" });
  return el("tr", { className: seleccion.has(p.id) ? "marcado" : "" },
    marcaFila(p),
    td(el("button", { type: "button", className: "foto-linea", title: "Cambiar la foto", ariaLabel: `Cambiar la foto de ${p.nombre}`, onclick: (e) => { fotoDe = [p.id, e.currentTarget.firstChild]; fotoLinea.click(); } }, img)),
    td(nombre), td(el("span", { className: "cat-linea" }, cat, subCaja)),
    td(numEnLinea(p, "costo", fila), "num"), td(numEnLinea(p, "precio", fila), "num"), fila.ganancia, tdStock(p),
    td(p.descatalogado ? el("span", { className: "pill e0", textContent: "Descatalogado" }) : el("label", { className: "check" },
      el("input", { type: "checkbox", className: "en-linea", checked: !!p.activo, ariaLabel: `Visible en la tienda: ${p.nombre}`, onchange: (e) => cambiarEnLinea(p.id, { activo: e.target.checked }) }), "Visible")),
    td(el("span", { className: "acciones" }, el("button", { type: "button", className: "btn sec chico", textContent: "Ficha", onclick: () => abrirProducto(p) }), borrarFila("productos", p))));
}
// Ordenar tocando el encabezado: números de mayor a menor, fechas de la más nueva a la más vieja y textos de la A a la Z; otro toque invierte.
// Columnas: { clave: [título, valor] }; "#" adelante = número, "@" = fecha. Sirve para Productos y para Ventas y pedidos (V2.09).
const orden = {}; // por lista: { k, dir: 1 | -1 }
const estadoTienda = (p) => (p.descatalogado ? "Descatalogado" : p.activo ? "Visible" : "Oculto");
const COLS_PROD = { nombre: ["Producto", (p) => p.nombre], categoria: ["Categoría", (p) => `${p.categoria} ${p.subcategoria || ""}`], costo: ["#Costo", (p) => p.costo || 0],
  precio: ["#Precio", (p) => p.precio || 0], ganancia: ["#Ganancia", (p) => gananciaPct(p) ?? -Infinity], stock: ["#Stock", (p) => p.stock || 0], tienda: ["Tienda", estadoTienda] };
function cabezaOrden(lista, cols, k) {
  const [t] = cols[k], tipo = t[0] === "#" ? "num" : t[0] === "@" ? "fecha" : "", nombre = t.replace(/^[#@]/, ""), o = orden[lista], activo = o?.k === k;
  const sig = activo ? -o.dir : tipo ? -1 : 1;
  const como = tipo === "num" ? (sig < 0 ? "de mayor a menor" : "de menor a mayor") : tipo === "fecha" ? (sig < 0 ? "de la más nueva a la más vieja" : "de la más vieja a la más nueva") : sig > 0 ? "de la A a la Z" : "de la Z a la A";
  return el("th", { className: tipo === "num" ? "num" : "", ariaSort: activo ? (o.dir > 0 ? "ascending" : "descending") : "none" },
    el("button", { type: "button", className: "orden" + (activo ? " activo" : ""), ariaLabel: `Ordenar por ${nombre}, ${como}`,
      onclick: () => { orden[lista] = { k, dir: sig }; PINTAR[lista](); } }, nombre, el("span", { ariaHidden: "true", textContent: activo ? (o.dir > 0 ? " ↑" : " ↓") : " ↕" })));
}
function ordenar(lista, cols, filas) {
  const o = orden[lista];
  if (!o) return filas;
  const val = cols[o.k][1];
  return filas.sort((a, b) => { const x = val(a), y = val(b); return o.dir * (typeof x === "number" ? (x > y) - (x < y) : normalizar(x).localeCompare(normalizar(y), "es", { numeric: true })); });
}
PINTAR.productos = () => {
  opcionesFiltroCat();
  const lista = listaProductos = ordenar("productos", COLS_PROD, filtrarProductos());
  const mostrar = lista.slice(0, 60); // shortcut: muestra 60 por vez; paginar si el catálogo pasa de unos cientos
  const todos = el("input", { type: "checkbox", id: "sel-todos", ariaLabel: `Marcar los ${lista.length} productos de este filtro`, title: "Marcar todos los del filtro",
    onchange: (e) => { for (const p of lista) e.target.checked ? seleccion.add(p.id) : seleccion.delete(p.id); PINTAR.productos(); } });
  $("#prod-lista").replaceChildren(editando ? el("p", { className: "sub chico", textContent: "Modo edición: cada cambio se guarda solo al salir del campo y queda en la Auditoría. Tocá la foto para cambiarla." }) : "",
    tabla([todos, "", ...Object.keys(COLS_PROD).map((k) => cabezaOrden("productos", COLS_PROD, k)), ""], mostrar.map((p) => editando ? filaEditable(p) : el("tr", { className: seleccion.has(p.id) ? "marcado" : "" },
    marcaFila(p),
    td(p.foto ? el("img", { src: foto(p.foto), alt: "", width: 44, height: 44, loading: "lazy", className: "mini-foto" }) : el("span", { className: "mini-foto vacia", textContent: "3D" })),
    td(el("span", {}, el("b", { textContent: p.nombre }), el("small", { textContent: [p.subcategoria, p.tamano, p.material].filter(Boolean).join(" · ") || "Sin tamaño ni material" }),
      el("small", { className: "solo-cel", textContent: `Stock ${p.stock || 0} · ${estadoTienda(p)}` }))), td(p.categoria || el("span", { className: "rojo", textContent: "Sin categoría" })), // en el celular el stock y la tienda van acá
    td(p.costo ? plata(p.costo) : "—", "num"), td(quedanEnOferta(p) ? el("span", {}, plata(p.precio), el("small", { className: "oferta-en", textContent: `Oferta ${plata(p.oferta.precio)}` })) : p.precio ? plata(p.precio) : "Consultar", "num"), td(gan(p), "num"), tdStock(p),
    td(el("span", { className: "pill " + (p.activo ? "e4" : "e0"), textContent: p.descatalogado ? "Descatalogado" : p.activo ? "Visible" : "Oculto" })),
    td(el("span", { className: "acciones" }, el("button", { type: "button", className: "btn sec chico", textContent: "Editar", onclick: () => abrirProducto(p) }), borrarFila("productos", p))))),
  "No hay productos con esos filtros.", "t-productos" + (editando ? " editando" : "")), lista.length > mostrar.length ? el("p", { className: "sub", textContent: `Se muestran 60 de ${lista.length}. Buscá para encontrar el resto (marcar todos incluye los ${lista.length}).` }) : "");
  pintarSeleccion();
};

// Cambiar precios (o cargar costo) de los productos marcados. Se puede deshacer.
const fpr = $("#f-precios");
const marcados = () => db.productos.filter((p) => seleccion.has(p.id) && !p._borrado);
function calcularPrecios() {
  const modo = fpr.modo.value, v = +fpr.valor.value, r = +fpr.redondeo.value, hay = fpr.valor.value.trim() !== "" && Number.isFinite(v);
  $("#precios-etiqueta").textContent = { ganancia: "Ganancia sobre el costo (%)", ajuste: "Cuánto (%; en negativo baja)", costo: "Costo ($)", oferta: "Descuento (%)", sinOferta: "No hace falta" }[modo];
  fpr.redondeo.disabled = modo === "costo" || modo === "sinOferta"; fpr.valor.disabled = modo === "sinOferta";
  const cambios = [], saltados = [];
  for (const p of marcados()) {
    if (modo === "sinOferta") { if (p.oferta) cambios.push([p, "oferta", undefined]); continue; }
    if (!hay) continue;
    if (modo === "oferta") {
      const precio = Math.ceil(Math.round(p.precio * (1 - v / 100)) / r) * r;
      if (p.precio && p.stock > 0 && v > 0 && v < 100 && precio < p.precio) cambios.push([p, "oferta", { precio, n: p.stock }]); else saltados.push(p);
      continue;
    }
    if (modo === "costo") { if (v >= 0 && Math.round(v) !== (p.costo || 0)) cambios.push([p, "costo", Math.round(v)]); continue; }
    if (modo === "ganancia" && !p.costo) { saltados.push(p); continue; }
    if (modo === "ajuste" && !p.precio) { saltados.push(p); continue; }
    const nuevo = modo === "ganancia" ? precioConGanancia(p.costo, v, r) : Math.max(Math.ceil(Math.round(p.precio * (1 + v / 100)) / r) * r, 0);
    if (nuevo !== p.precio) cambios.push([p, "precio", nuevo]);
  }
  return { cambios, saltados, hay: hay || modo === "sinOferta" };
}
function previaPrecios() {
  const { cambios, saltados, hay } = calcularPrecios(), modo = fpr.modo.value;
  $("#precios-cuantos").textContent = `${plural(marcados().length, "producto marcado", "productos marcados")}.`;
  const motivo = modo === "ganancia" ? "no tienen costo cargado" : modo === "oferta" ? "no tienen stock listo o precio" : "no tienen precio (Consultar)";
  const deOferta = modo === "oferta" || modo === "sinOferta";
  const fila = ([p, k, n]) => deOferta ? el("tr", {}, td(p.nombre), td(plata(p.precio), "num"), td(n ? plata(n.precio) : "Sin oferta", "num"), td(n ? String(n.n) : "—", "num"))
    : el("tr", {}, td(p.nombre), td(p[k] ? plata(p[k]) : "—", "num"), td(plata(n), "num"));
  $("#precios-previa").replaceChildren(!hay ? el("p", { className: "sub chico", textContent: "Escribí el valor para ver cómo quedan." }) : el("div", {},
    el("p", { className: "sub chico", textContent: [`Cambian ${cambios.length}.`, saltados.length ? `Se saltean ${saltados.length} porque ${motivo}.` : "",
      modo === "oferta" ? "La oferta vale solo para las unidades que hay hoy; el stock que cargues después entra a precio normal." : ""].filter(Boolean).join(" ") }),
    tabla(deOferta ? ["Producto", "#Precio", "#Oferta", "#Unidades"] : ["Producto", "#Antes", "#Después"], cambios.slice(0, 8).map(fila), "No hay cambios con ese valor."),
    cambios.length > 8 ? el("p", { className: "sub chico", textContent: `y ${cambios.length - 8} más.` }) : ""));
}
$("#sel-bordes").addEventListener("click", async (e) => {
  const lista = marcados().filter((p) => String(p.foto || "").startsWith("data:")), b = e.currentTarget;
  if (!lista.length) return avisar("Los productos marcados no tienen fotos subidas desde el panel.");
  const antes = [];
  b.disabled = true;
  for (const [i, p] of lista.entries()) {
    b.textContent = `Revisando ${i + 1} de ${lista.length}…`;
    try { const f = await sinBordeBlanco(p.foto.startsWith("data:guardada/") ? URL.createObjectURL(await (await fetch(foto(p.foto))).blob()) : p.foto); if (f) { antes.push([p, p.foto]); p.foto = f; p.fotoV = (p.fotoV || 0) + 1; } } catch { /* esa foto queda como estaba */ }
  }
  b.disabled = false; b.textContent = "Quitar borde blanco";
  if (!antes.length) return avisar("Esas fotos no tienen borde blanco.");
  guardar(); repintar();
  avisar(`Quitamos el borde blanco de ${plural(antes.length, "foto", "fotos")}.`, () => { for (const [p, f] of antes) { p.foto = f; p.fotoV++; } });
});
$("#sel-precios").addEventListener("click", () => { fpr.reset(); previaPrecios(); $("#d-precios").showModal(); fpr.valor.focus(); });
fpr.addEventListener("input", previaPrecios);
fpr.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const { cambios } = calcularPrecios();
  if (!cambios.length) { e.preventDefault(); return previaPrecios(); }
  const antes = cambios.map(([p, k]) => [p, k, p[k]]);
  for (const [p, k, n] of cambios) p[k] = n;
  guardar(); PINTAR.productos();
  avisar(`Listo: cambiamos ${plural(cambios.length, "producto")}.`, () => { for (const [p, k, n] of antes) p[k] = n; });
});

// Stock: lo que hay hecho, valorizado al costo y al precio de venta, con la planilla de conteo.
// V2.11, Generar inventario: se cuenta en la misma tabla (columna Contado) y se guarda todo junto, sin planilla.
// Lo escrito queda en `contando` (id → cantidad) hasta guardar o cancelar: filtrar o el refresco del servidor no lo borran.
let contando = null;
const miniFoto = (p) => p.foto ? el("img", { src: foto(p.foto), alt: "", width: 44, height: 44, loading: "lazy", className: "mini-foto" }) : el("span", { className: "mini-foto vacia", textContent: "3D" });
for (const id of ["#stock-q", "#stock-cat", "#stock-sub", "#stock-filtro"]) $(id).addEventListener("input", () => PINTAR.stock());
const productosStock = () => {
  const q = normalizar($("#stock-q").value.trim()), cat = $("#stock-cat").value, sub = $("#stock-sub").value, f = $("#stock-filtro").value;
  return db.productos.filter((p) => vivo(p) && (!cat || p.categoria === cat) && (!sub || p.subcategoria === sub) && (!q || normalizar(`${p.nombre} ${p.subcategoria}`).includes(q))
    && (f === "" || (f === "con" ? p.stock > 0 : f === "bajo" ? bajoMinimo(p) : !p.stock))).sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nombre.localeCompare(b.nombre));
};
// "Avisame cuando esté listo" (tienda): los que esperan un producto; con stock cargado se les avisa por WhatsApp.
const TIENDA = new URL("../", location.href).href;
function pintarAvisosStock() {
  const esperan = db.avisos.filter((a) => !a._borrado && !a.avisado), caja = $("#avisos-stock");
  if (!esperan.length) return caja.replaceChildren();
  const porProd = new Map();
  for (const a of esperan) porProd.set(a.producto, [...(porProd.get(a.producto) || []), a]);
  const filas = [...porProd].map(([id, lista]) => ({ p: productoDe(id), lista })).filter((x) => x.p && !x.p._borrado)
    .sort((a, b) => (b.p.stock > 0) - (a.p.stock > 0) || b.lista.length - a.lista.length);
  const listos = filas.filter((x) => x.p.stock > 0).reduce((s, x) => s + x.lista.length, 0);
  caja.replaceChildren(el("div", { className: "caja avisos-stock" },
    el("h2", { textContent: "Clientes que pidieron aviso" }),
    el("p", { className: "sub", textContent: listos ? `${plural(listos, "cliente")} para avisar: ya tenés stock de lo que esperan.` : "Cuando cargues stock de estos productos vas a poder avisarles desde acá." }),
    ...filas.map(({ p, lista }) => el("div", { className: "aviso-prod" },
      el("p", {}, el("strong", { textContent: p.nombre }), " ", el("span", { className: "pill " + (p.stock > 0 ? "e3" : "e4"), textContent: p.stock > 0 ? `${p.stock} listos` : "Sin stock" })),
      el("ul", {}, ...lista.map((a) => el("li", {}, el("span", { textContent: `${a.nombre} · ${a.whatsapp}` }),
        el("span", { className: "acciones" },
          p.stock > 0 ? el("a", { className: "btn chico", target: "_blank", rel: "noopener", textContent: "Avisar por WhatsApp",
            href: `https://wa.me/${waDe(a.whatsapp)}?text=${encodeURIComponent(`¡Hola, ${a.nombre.split(" ")[0]}! Ya tenemos ${p.nombre} listo para entregar. Lo podés pedir acá: ${TIENDA}?p=${encodeURIComponent(p.id)}`)}`,
            onclick: () => { a.avisado = new Date().toISOString(); guardar(); setTimeout(pintarAvisosStock, 0); } }) : "",
          el("button", { type: "button", className: "btn sec chico", textContent: "Descartar", ariaLabel: `Descartar el aviso de ${a.nombre}`,
            onclick: () => { db.avisos = db.avisos.filter((x) => x !== a); guardar(); pintarAvisosStock(); } })))))))));
}
PINTAR.stock = () => {
  pintarAvisosStock();
  const sel = $("#stock-cat"), actual = sel.value;
  sel.replaceChildren(el("option", { value: "", textContent: "Todas las categorías" }), ...cats().map((c) => el("option", { value: c, textContent: c })));
  sel.value = actual; filtroSubs($("#stock-sub"), sel.value);
  const t = inventario(db.productos.filter((p) => vivo(p)));
  $("#inv-kpis").replaceChildren(kpi("Unidades", String(t.unidades), plural(db.productos.filter((p) => vivo(p) && p.stock > 0).length, "producto")),
    kpi("Valor al costo", plata(t.costo), t.sinCosto ? `${plural(t.sinCosto, "producto")} sin costo` : "Lo que te costó"),
    kpi("Valor de venta", plata(t.venta), "A precio de la tienda"), kpi("Ganancia posible", plata(t.venta - t.costo), "Venta menos costo", "verde"));
  const lista = productosStock(), mostrar = contando ? lista : lista.slice(0, 60);
  pintarBarraConteo();
  if (contando) return $("#stock-lista").replaceChildren(tabla(["", "Producto", "Categoría", "#Stock listo", "#Contado", "#Diferencia"], mostrar.map(filaConteo),
    "No hay productos con esos filtros.", "t-conteo"));
  $("#stock-lista").replaceChildren(tabla(["", "Producto", "Categoría", "#Costo", "#Precio", "#Stock listo", "#Mínimo", "#Valor costo", "#Valor venta"], mostrar.map((p) => el("tr", { className: bajoMinimo(p) ? "bajo" : "" },
    td(miniFoto(p)),
    td(el("span", {}, el("b", { textContent: p.nombre }), p.subcategoria ? el("small", { textContent: p.subcategoria }) : "")), td(p.categoria),
    td(p.costo ? plata(p.costo) : "—", "num"), td(p.precio ? plata(p.precio) : "—", "num"),
    td(el("span", { className: "stock" },
      el("button", { type: "button", className: "paso", textContent: "−", ariaLabel: `Restar stock de ${p.nombre}`, disabled: !p.stock, onclick: () => { p.stock--; guardar(); PINTAR.stock(); } }),
      el("b", { textContent: p.stock || 0 }),
      el("button", { type: "button", className: "paso", textContent: "+", ariaLabel: `Sumar stock de ${p.nombre}`, onclick: () => { p.stock = (p.stock || 0) + 1; guardar(); PINTAR.stock(); } })), "num"),
    td(el("input", { type: "number", min: 0, step: 1, inputMode: "numeric", className: "minimo", value: p.minimo || "", placeholder: "—", ariaLabel: `Stock mínimo de ${p.nombre}`,
      onchange: (e) => { p.minimo = Math.max(Math.round(+e.target.value || 0), 0); guardar(); PINTAR.stock(); } }), "num"),
    td(plata((p.stock || 0) * (p.costo || 0)), "num"), td(plata((p.stock || 0) * (p.precio || 0)), "num"))),
  $("#stock-filtro").value === "con" ? "No hay productos con stock con esos filtros. Usá + en \"Todos\" para cargar lo que tenés hecho." : "No hay productos con esos filtros.", "t-stock"),
  lista.length > mostrar.length ? el("p", { className: "sub", textContent: `Se muestran 60 de ${lista.length}. Buscá para encontrar el resto; la planilla los incluye todos.` }) : "");
};
// V2.11, Generar inventario: ver `contando` arriba de la pantalla Stock.
const cambiosConteo = () => [...contando].map(([id, n]) => [productoDe(id), n]).filter(([p, n]) => p && !p._borrado && n !== (p.stock || 0));
const dif = (n) => (n > 0 ? "+" : "") + n;
function filaConteo(p) {
  const n = contando.get(p.id), d = el("td", { className: "num" });
  const marcar = (v) => { fila.classList.toggle("cambia", v != null && v !== (p.stock || 0)); d.textContent = v == null || v === (p.stock || 0) ? "—" : dif(v - (p.stock || 0)); };
  const fila = el("tr", {}, td(miniFoto(p)), td(el("span", {}, el("b", { textContent: p.nombre }), p.subcategoria ? el("small", { textContent: p.subcategoria }) : "")), td(p.categoria),
    td(String(p.stock || 0), "num"),
    td(el("input", { type: "number", min: 0, step: 1, inputMode: "numeric", className: "en-linea num contado", value: n ?? "", placeholder: String(p.stock || 0), ariaLabel: `Contado de ${p.nombre}`,
      oninput: (e) => { const v = e.target.value.trim() === "" ? null : Math.max(Math.round(+e.target.value || 0), 0);
        v == null ? contando.delete(p.id) : contando.set(p.id, v); marcar(v); pintarBarraConteo(); },
      onkeydown: (e) => { if (e.key !== "Enter") return; e.preventDefault(); const t = [...document.querySelectorAll("#stock-lista input.contado")]; t[t.indexOf(e.target) + 1]?.focus(); } }), "num"), d);
  marcar(n);
  return fila;
}
function pintarBarraConteo() {
  const b = $("#inv-generar");
  Object.assign(b, { ariaPressed: String(!!contando), textContent: contando ? "Terminar inventario" : "Generar inventario" });
  $("#inv-barra").hidden = !contando;
  if (!contando) return;
  const c = cambiosConteo().length;
  $("#inv-n").textContent = c ? `${plural(c, "producto")} con stock distinto` : "Generando inventario";
  $("#inv-guardar").disabled = !c;
}
function salirConteo() { contando = null; PINTAR.stock(); }
function cerrarConteo() {
  const c = cambiosConteo().length;
  if (!c) return salirConteo();
  confirmar("¿Descartar el conteo?", `Escribiste el stock de ${plural(c, "producto")} y todavía no lo guardaste. Si salís, se pierde.`, "Descartar", salirConteo);
}
$("#inv-generar").addEventListener("click", () => {
  if (contando) return cerrarConteo();
  contando = new Map();
  $("#stock-filtro").value = ""; // para contar hacen falta todos, también los que hoy están en 0
  PINTAR.stock();
  $("#stock-lista input.contado")?.focus();
});
$("#inv-cancelar").addEventListener("click", cerrarConteo);
$("#inv-guardar").addEventListener("click", () => {
  const cambios = cambiosConteo();
  if (!cambios.length) return;
  const antes = cambios.map(([p]) => [p, p.stock || 0]);
  for (const [p, n] of cambios) p.stock = n;
  guardar(); salirConteo();
  avisar(`Inventario guardado: cambiamos el stock de ${plural(cambios.length, "producto")}.`, () => { for (const [p, n] of antes) p.stock = n; });
});
const bajarArchivo = (blob, nombre) => { const url = URL.createObjectURL(blob); el("a", { href: url, download: nombre }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
let modoImport = "precios"; // "stock" desde la pantalla Stock: solo cambia el stock
$("#inv-subir").addEventListener("click", () => { modoImport = "stock"; $("#excel-input").click(); });
$("#inv-excel").addEventListener("click", () => {
  bajarArchivo(crearXlsx(inventarioAFilas(productosStock()), { hoja: "Stock", anchos: [8, 40, 18, 18, 10, 10, 13, 14], resaltar: COL_NUEVO_STOCK }), `inventario-aukan3d-${hoy()}.xlsx`);
  avisar("Planilla descargada. Completá la columna Nuevo stock (en amarillo) y subila con \"Importar inventario\".");
});
$("#inv-imprimir").addEventListener("click", () => {
  const lista = productosStock(), cat = [$("#stock-cat").value, $("#stock-sub").value].filter(Boolean).join(" · "), f = $("#stock-filtro").value;
  $("#imprimir").className = "";
  $("#imprimir").replaceChildren(
    el("header", {}, el("img", { src: "../logo-comprobante.webp", alt: "" }), el("div", {}, el("h1", { textContent: "Planilla de conteo" }),
      el("p", { textContent: `${fecha(new Date())} · ${cat || "Todas las categorías"}${f === "con" ? " · solo con stock" : f === "sin" ? " · sin stock" : ""} · ${plural(lista.length, "producto")}` }))),
    el("table", { className: "conteo" }, el("thead", {}, el("tr", {}, ...["ID", "Producto", "Categoría", "Stock actual", "Nuevo stock"].map((t) => el("th", { textContent: t })))),
      el("tbody", {}, ...lista.map((p) => el("tr", {}, td(p.id), td(p.nombre), td(p.categoria), td(String(p.stock || 0), "num"), td(""))))),
    el("p", { className: "pie-imp", textContent: "Contado por: ____________________   Fecha: ____/____/______" }));
  print();
});

// Excel: exportar todo el catálogo e importarlo de vuelta (con vista previa antes de aplicar).
$("#bajar-excel").addEventListener("click", () => {
  const lista = db.productos.filter((p) => vivo(p)).sort((a, b) => (+a.id || 0) - (+b.id || 0));
  bajarArchivo(crearXlsx(productosAFilas(lista), { hoja: "Productos", anchos: [8, 40, 18, 18, 10, 12, 10, 18, 14, 9] }), `productos-aukan3d-${hoy()}.xlsx`);
  avisar(`Excel descargado con ${plural(lista.length, "producto")}.`);
});
let importacion = null;
$("#subir-excel").addEventListener("click", () => { modoImport = "precios"; $("#excel-input").click(); });
$("#excel-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  let filas;
  try { filas = /\.csv$/i.test(file.name) ? parseCsv((await file.text()).replace(/^\ufeff/, "")) : await leerXlsx(await file.arrayBuffer()); }
  catch { return avisar("No pudimos leer ese archivo. Guardalo como Excel (.xlsx) y probá de nuevo."); }
  importacion = filasAProductos(filas, db.productos, modoImport);
  $("#d-importar-t").textContent = modoImport === "stock" ? "Importar inventario" : "Importar productos";
  $("#importar-ayuda").textContent = modoImport === "stock" ? "Se actualiza solo el stock, por ID: vale la columna Nuevo stock o, si está vacía, lo que hayas cambiado en Stock actual. Precios y costos no cambian."
    : "Se actualizan los productos por su ID y las filas sin ID se agregan como productos nuevos. El stock no cambia y no se borra nada. Si dejás el precio vacío y ponés costo y ganancia, el precio se calcula.";
  const { cambios, nuevos, errores, iguales } = importacion;
  const NOMBRE = { nombre: "nombre", categoria: "categoría", subcategoria: "subcategoría", costo: "costo", precio: "precio", stock: "stock", tamano: "tamaño", material: "material", activo: "visible" };
  const valor = (k, v) => (k === "activo" ? (v ? "SI" : "NO") : ["costo", "precio"].includes(k) ? (v ? plata(v) : "—") : v === "" || v == null ? "vacío" : String(v));
  $("#importar-previa").replaceChildren(
    el("div", { className: "kpis" }, kpi("Cambian", String(cambios.length), "productos"), kpi("Nuevos", String(nuevos.length), "productos", "verde"),
      kpi("Sin cambios", String(iguales), "productos"), kpi("Con error", String(errores.length), "filas", errores.length ? "rojo" : "")),
    errores.length ? el("div", { className: "caja error-lista" }, el("h3", { textContent: "Filas que no se cargan" }), el("ul", {}, ...errores.slice(0, 10).map((t) => el("li", { textContent: t }))),
      errores.length > 10 ? el("p", { className: "sub chico", textContent: `y ${errores.length - 10} más.` }) : "") : "",
    tabla(["Producto", "Cambios"], [...cambios.slice(0, 15).map((c) => el("tr", {}, td(c.producto.nombre),
      td(Object.entries(c.datos).map(([k, v]) => `${NOMBRE[k]}: ${valor(k, c.producto[k])} → ${valor(k, v)}`).join(" · ")))),
    ...nuevos.slice(0, 15).map((p) => el("tr", {}, td(p.nombre), td(el("span", { className: "pill e4", textContent: "Nuevo" }))))], "No hay nada para cambiar en este archivo."),
    cambios.length + nuevos.length > 30 ? el("p", { className: "sub chico", textContent: "Se muestran los primeros; al aplicar se cargan todos." }) : "");
  $("#importar-ok").disabled = !cambios.length && !nuevos.length;
  $("#d-importar").showModal();
});
$("#f-importar").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok" || !importacion) return;
  const { cambios, nuevos } = importacion;
  for (const c of cambios) Object.assign(c.producto, c.datos);
  db.productos.push(...nuevos.map((p) => ({ ...p, alta: marcaAlta() })));
  importacion = null;
  guardar(); repintar();
  avisar(`Importación lista: ${plural(cambios.length, "producto actualizado", "productos actualizados")} y ${plural(nuevos.length, "nuevo", "nuevos")}.`);
});

// Tamaño y material a una categoría (o subcategoría) entera.
const fl = $("#f-lote");
const productosLote = () => db.productos.filter((p) => vivo(p) && p.categoria === fl.categoria.value && (!fl.subcategoria.value || p.subcategoria === fl.subcategoria.value));
function contarLote() {
  const lista = productosLote(), tocar = (k) => fl[k].value.trim() ? lista.filter((p) => !fl.soloVacios.checked || !p[k]).length : 0;
  const t = tocar("tamano"), m = tocar("material");
  $("#lote-cuenta").textContent = !fl.tamano.value.trim() && !fl.material.value.trim() ? `${lista.length} productos en esta selección. Escribí el tamaño, el material o los dos.`
    : `Se carga${fl.tamano.value.trim() ? ` el tamaño en ${t}` : ""}${t && m ? " y" : ""}${fl.material.value.trim() ? ` el material en ${m}` : ""} de ${lista.length} productos.`;
}
function subcatsLote() {
  const subs = subsDe(fl.categoria.value);
  fl.subcategoria.replaceChildren(el("option", { value: "", textContent: "Todas" }), ...subs.map((x) => el("option", { value: x, textContent: x })));
  fl.subcategoria.disabled = !subs.length;
}
$("#lote-productos").addEventListener("click", () => {
  fl.reset();
  fl.categoria.replaceChildren(...cats().map((c) => el("option", { value: c, textContent: c })));
  if ($("#prod-cat").value) fl.categoria.value = $("#prod-cat").value;
  subcatsLote(); fl.subcategoria.value = $("#prod-sub").value; contarLote();
  $("#d-lote").showModal();
});
fl.categoria.addEventListener("change", () => { subcatsLote(); contarLote(); });
fl.addEventListener("input", contarLote);
fl.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const tam = fl.tamano.value.trim(), mat = fl.material.value.trim();
  if (!tam && !mat) { e.preventDefault(); return contarLote(); }
  let n = 0;
  for (const p of productosLote()) {
    let cambio = false;
    if (tam && (!fl.soloVacios.checked || !p.tamano)) { p.tamano = tam; cambio = true; }
    if (mat && (!fl.soloVacios.checked || !p.material)) { p.material = mat; cambio = true; }
    n += cambio;
  }
  guardar(); PINTAR.productos();
  avisar(n ? `Listo: actualizamos ${n} productos de ${fl.categoria.value}${fl.subcategoria.value ? " · " + fl.subcategoria.value : ""}.` : "No había productos para cambiar.");
});

// Fotos del producto: la principal en p.foto (la de la tarjeta) y las demás en p.masFotos (carrusel de la ficha en la tienda).
// Las del sitio pueden venir juntas en p.foto ("a.webp|b.webp"); al guardar quedan separadas igual.
const MAX_FOTOS = 5; // ~300 KB cada una dentro del producto: 5 entran holgadas en un envío (2 MB) y en una fila de la base
const fotosDe = (p) => [...String(p?.foto || "").split("|"), ...(p?.masFotos || [])].map((f) => f.trim()).filter(Boolean);
function ponerFotos(p, lista) {
  p.foto = lista[0] || "";
  if (lista.length > 1) p.masFotos = lista.slice(1, MAX_FOTOS); else delete p.masFotos;
}
let productoEdit = null, fotosEdit = [];
const fp = $("#f-producto");
function abrirProducto(p) {
  productoEdit = p; fotosEdit = fotosDe(p);
  fp.reset();
  for (const k of ["nombre", "tamano", "material"]) fp[k].value = p?.[k] || "";
  llenarCategorias(fp, p?.categoria); llenarSubs(fp, p?.subcategoria);
  fp.ofertaPrecio.value = p?.oferta?.precio || ""; fp.ofertaN.value = p?.oferta?.n || "";
  fp.precio.value = p?.precio || ""; fp.stock.value = p?.stock || ""; fp.costo.value = p?.costo || ""; fp.minimo.value = p?.minimo || "";
  fp.ganancia.value = p ? gananciaPct(p) ?? "" : ""; gananciaForm();
  fp.activo.checked = p ? p.activo : true;
  const ficha = p?.ficha || {};
  for (const k of ["gramos", "metros", "colores"]) fp[k].value = ficha[k] || "";
  fp.horas.value = ficha.minutos ? Math.floor(ficha.minutos / 60) : ""; fp.minutos.value = ficha.minutos ? ficha.minutos % 60 : "";
  for (const c of fp.querySelectorAll("[name=pub]")) c.checked = (ficha.publica || []).includes(c.value);
  tonos = [...(ficha.tonos || [])]; pintarTonos();
  const mats = db.materiales.filter((m) => vivo(m) || (ficha.materiales || []).includes(m.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  $("#producto-materiales").replaceChildren(...(mats.length ? mats.map((m) => el("label", { className: "check" },
    el("input", { type: "checkbox", name: "mat", value: m.id, checked: (ficha.materiales || []).includes(m.id) }), ` ${m.nombre}`))
    : [el("p", { className: "sub chico", textContent: "Cargalos en Catálogo > Materiales para poder elegirlos acá." })]));
  pintarFotos(`Hasta ${MAX_FOTOS} fotos. Quedan cuadradas de hasta 1000 × 1000 px (recortadas al centro, como se ven en la tienda) en WebP.`);
  $("#d-producto-t").textContent = p ? "Editar producto" : "Nuevo producto";
  botonBorrar($("#borrar-producto"), "productos", p);
  $("#producto-error").textContent = "";
  $("#d-producto").showModal();
}
$("#nuevo-producto").addEventListener("click", () => abrirProducto(null));
// Costo, ganancia y precio se mueven juntos: costo o ganancia calculan el precio; el precio recalcula la ganancia.
function gananciaForm() {
  const c = +fp.costo.value || 0, pr = +fp.precio.value || 0;
  $("#producto-ganancia").textContent = c && pr ? `Ganás ${plata(pr - c)} por unidad.` : c ? "Poné la ganancia o el precio." : "Con el costo cargado vas a ver la ganancia en los reportes.";
}
for (const k of ["costo", "ganancia"]) fp[k].addEventListener("input", () => {
  if (+fp.costo.value > 0 && fp.ganancia.value.trim() !== "") fp.precio.value = precioConGanancia(+fp.costo.value, +fp.ganancia.value);
  gananciaForm();
});
fp.precio.addEventListener("input", () => { fp.ganancia.value = gananciaPct({ costo: +fp.costo.value, precio: +fp.precio.value }) ?? ""; gananciaForm(); });
// Colores que usa la figura: se eligen de una paleta (colores comunes, los de los filamentos cargados y los ya usados) o se escribe otro.
const COLORES_BASE = { Blanco: "#fff", Negro: "#111", Gris: "#8a8f96", Rojo: "#d62828", Naranja: "#f77f00", Amarillo: "#fcbf49", Verde: "#2a9d4b", Azul: "#1d4ed8", Celeste: "#5ec8f2",
  Violeta: "#7b3fbf", Rosa: "#f48fb1", "Marrón": "#7a4b2a", Piel: "#f1c7a5", Dorado: "#c9a227", Plateado: "#c0c4c8" };
let tonos = [];
const igualTono = (a, b) => normalizar(a.trim()) === normalizar(b.trim());
function pintarTonos() {
  const paleta = [];
  for (const t of [...Object.keys(COLORES_BASE), ...db.materiales.filter((m) => !m._borrado && m.color).map((m) => m.color),
    ...db.productos.flatMap((p) => p.ficha?.tonos || []), ...tonos]) if (!paleta.some((x) => igualTono(x, t))) paleta.push(t);
  $("#ficha-tonos").replaceChildren(...paleta.map((t) => {
    const on = tonos.some((x) => igualTono(x, t)), base = Object.entries(COLORES_BASE).find(([k]) => igualTono(k, t));
    return el("button", { type: "button", className: "chip tono", ariaPressed: String(on), onclick: () => {
      tonos = on ? tonos.filter((x) => !igualTono(x, t)) : [...tonos, t];
      if (tonos.length) fp.colores.value = tonos.length;
      pintarTonos();
    } }, base ? el("span", { className: "muestra", style: `background:${base[1]}` }) : "", t);
  }));
}
function agregarTono() {
  const t = $("#tono-nuevo").value.replace(/[|,]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return;
  if (!tonos.some((x) => igualTono(x, t))) tonos.push(t.charAt(0).toUpperCase() + t.slice(1));
  fp.colores.value = tonos.length; $("#tono-nuevo").value = "";
  pintarTonos();
}
$("#tono-agregar").addEventListener("click", agregarTono);
$("#tono-nuevo").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); agregarTono(); } });

// Fotos de producto: cuadradas, recortadas al centro (lo mismo que muestra la tarjeta de la tienda), sin bordes blancos.
// Hasta 1000 × 1000 y ~220 KB en WebP; nunca se agrandan (una foto chica queda de su tamaño, agrandarla solo la empasta).
// forma "blanca" (QR): entera, achicada sobre fondo blanco para no cortar el código. "libre" (afiches): sin recortar, el lado más largo mide `lado`.
async function optimizarFoto(file, lado = 1000, maxKb = 220, forma = "cuadrada") {
  const bmp = await createImageBitmap(file);
  try { return aWebp(bmp, lado, maxKb, forma); } finally { bmp.close?.(); }
}
function aWebp(img, lado, maxKb, forma, caja = { x: 0, y: 0, w: img.width, h: img.height }) {
  const c = document.createElement("canvas");
  let ctx = c.getContext("2d");
  if (forma === "cuadrada") {
    const s = Math.min(caja.w, caja.h);
    c.width = c.height = Math.min(lado, Math.round(s));
    ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high"; // por defecto Chrome achica con calidad baja
    ctx.drawImage(img, caja.x + (caja.w - s) / 2, caja.y + (caja.h - s) / 2, s, s, 0, 0, c.width, c.height);
  } else {
    const blanca = forma === "blanca", k = blanca ? Math.min((lado - 40) / caja.w, (lado - 40) / caja.h) : Math.min(1, lado / Math.max(caja.w, caja.h));
    const w = Math.round(caja.w * k), h = Math.round(caja.h * k);
    c.width = blanca ? lado : w; c.height = blanca ? lado : h;
    ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, caja.x, caja.y, caja.w, caja.h, (c.width - w) / 2, (c.height - h) / 2, w, h);
  }
  let q = 0.9, url = c.toDataURL("image/webp", q);
  while (url.length * 0.75 > maxKb * 1024 && q > 0.5) url = c.toDataURL("image/webp", (q -= 0.08));
  if (!url.startsWith("data:image/webp")) throw new Error("webp"); // Safari viejo no genera WebP
  return url;
}
// Fotos subidas antes de V1.18 (con borde blanco): se recorta lo blanco y queda cuadrada como las nuevas. null si no tenía borde.
async function sinBordeBlanco(dataUrl) {
  const img = new Image();
  img.src = dataUrl; await img.decode();
  const c = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight }), ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const caja = cajaSinBorde(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  return caja && aWebp(img, 1000, 220, "cuadrada", caja); // queda del tamaño que tenía la foto adentro del borde
}
// La grande es la principal. En la tira: tocar una miniatura la hace principal, × la quita, + suma más.
function pintarFotos(estado) {
  const [pri] = fotosEdit;
  $("#foto-prev").hidden = !pri; $("#foto-vacia").hidden = !!pri;
  if (pri) $("#foto-prev").src = foto(pri);
  $("#foto-tira").replaceChildren(...(fotosEdit.length ? [...fotosEdit.map((f, i) => el("figure", { className: i ? "" : "principal" },
    el("button", { type: "button", className: "mini", ariaLabel: i ? `Usar la foto ${i + 1} como principal` : "Foto principal", title: i ? "Usar como principal" : "Principal",
      onclick: () => { if (i) { fotosEdit.unshift(...fotosEdit.splice(i, 1)); pintarFotos("Cambiaste la foto principal."); } } }, el("img", { src: foto(f), alt: "" })),
    el("button", { type: "button", className: "x", textContent: "×", ariaLabel: `Quitar la foto ${i + 1}`, onclick: () => { fotosEdit.splice(i, 1); pintarFotos("Foto quitada."); } }))),
    ...(fotosEdit.length < MAX_FOTOS ? [el("label", { className: "mas", htmlFor: "foto-input", title: "Sumar fotos", textContent: "+" })] : [])] : []));
  if (estado) $("#foto-estado").textContent = estado;
}
$("#foto-input").addEventListener("change", async (e) => {
  const files = [...e.target.files].slice(0, MAX_FOTOS - fotosEdit.length);
  e.target.value = "";
  if (!files.length) return pintarFotos(`Ya tiene ${MAX_FOTOS} fotos: quitá una para sumar otra.`);
  let malas = 0;
  for (const [i, file] of files.entries()) {
    $("#foto-estado").textContent = `Optimizando ${i + 1} de ${files.length}…`;
    try { fotosEdit.push(await optimizarFoto(file)); } catch { malas++; }
  }
  pintarFotos(malas ? `${plural(malas, "foto no se pudo", "fotos no se pudieron")} procesar. Probá con JPG, PNG o WebP.`
    : `${plural(fotosEdit.length, "foto", "fotos")}. Tocá una miniatura para que sea la principal (la de la tarjeta).`);
});
const slug = (t) => normalizar(t).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
fp.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const d = Object.fromEntries(new FormData(fp));
  const error = (t) => { e.preventDefault(); $("#producto-error").textContent = t; };
  const categoria = categoriaDe(fp);
  if (!d.nombre.trim() || !categoria) return error("Poné nombre y categoría.");
  if (faltaSub(fp)) return error("Poné el nombre de la subcategoría nueva.");
  const ofertaPrecio = Math.max(Math.round(+d.ofertaPrecio || 0), 0), stock = Math.max(Math.round(+d.stock || 0), 0);
  if (ofertaPrecio && !(ofertaPrecio < Math.round(+d.precio || 0))) return error("El precio de oferta tiene que ser menor que el precio.");
  if (ofertaPrecio && !stock) return error("Para poner una oferta tiene que haber stock listo.");
  const p = productoEdit || { id: String(Math.max(0, ...db.productos.map((x) => +x.id || 0)) + 1), foto: "", alta: marcaAlta() };
  Object.assign(p, { nombre: d.nombre.trim(), categoria, subcategoria: subcategoriaDe(fp), tamano: d.tamano.trim(), material: d.material.trim(),
    precio: Math.max(Math.round(+d.precio || 0), 0), costo: Math.max(Math.round(+d.costo || 0), 0), stock: Math.max(Math.round(+d.stock || 0), 0), minimo: Math.max(Math.round(+d.minimo || 0), 0), activo: fp.activo.checked });
  if (p.activo) delete p.descatalogado; // visible en la tienda: vuelve al catálogo
  if (ofertaPrecio) p.oferta = { precio: ofertaPrecio, n: Math.min(d.ofertaN.trim() ? Math.max(Math.round(+d.ofertaN), 0) : stock, stock) }; else delete p.oferta;
  // Ficha técnica: solo números positivos; vacía no se guarda.
  const n = (k, dec = 0) => { const x = Math.max(+d[k] || 0, 0); return dec ? Math.round(x * 10) / 10 : Math.round(x); };
  const ficha = { gramos: n("gramos"), metros: n("metros", 1), minutos: n("horas") * 60 + Math.min(n("minutos"), 59), colores: tonos.length || n("colores"), tonos: [...tonos],
    materiales: [...fp.querySelectorAll("[name=mat]:checked")].map((c) => c.value), publica: [...fp.querySelectorAll("[name=pub]:checked")].map((c) => c.value) };
  if (!tonos.length) delete ficha.tonos;
  if (ficha.gramos || ficha.metros || ficha.minutos || ficha.colores || ficha.materiales.length) p.ficha = ficha; else delete p.ficha;
  const nuevas = fotosEdit.filter((f) => f.startsWith("data:") && !fotosDe(p).includes(f));
  if (JSON.stringify(fotosEdit) !== JSON.stringify(fotosDe(p))) {
    ponerFotos(p, fotosEdit);
    if (API) p.fotoV = (p.fotoV || 0) + 1; // el servidor las publica para la tienda (y el ?v= nuevo evita la copia vieja)
    // Demo: las fotos nuevas se bajan con el nombre que usa el CSV, para subirlas a fotos/ del sitio.
    else nuevas.forEach((f, i) => el("a", { href: f, download: `${p.id}-${slug(p.nombre)}${i ? "-" + (i + 1) : ""}.webp` }).click());
  }
  if (!productoEdit) db.productos.push(p);
  guardar(); repintar();
  avisar(nuevas.length && !API ? "Producto guardado. Las fotos se descargaron para subirlas a la carpeta fotos." : "Producto guardado.");
});
// --- Carga rápida: muchos productos de una vez, desde fotos o una lista pegada ---
const fc = $("#f-carga");
// Categoría: se elige de la lista; "+ Nueva categoría…" muestra el campo para escribirla.
function llenarCategorias(f, valor = "") {
  f.categoria.replaceChildren(el("option", { value: "", textContent: "Elegí una categoría" }), ...cats().map((c) => el("option", { value: c, textContent: c })),
    el("option", { value: "+", textContent: "+ Nueva categoría…" }));
  f.categoria.value = cats().includes(valor) ? valor : "";
  f.catNueva.value = ""; f.catNueva.closest("label").hidden = true;
}
const categoriaDe = (f) => (f.categoria.value === "+" ? f.catNueva.value : f.categoria.value).trim();
// Subcategorías (Crochet por personaje): igual que las categorías, existen mientras tengan productos.
const subsDe = (cat) => [...new Set(db.productos.filter((p) => vivo(p) && cat && p.categoria === cat && p.subcategoria).map((p) => p.subcategoria))].sort((a, b) => a.localeCompare(b, "es"));
function llenarSubs(f, valor = "") {
  const subs = subsDe(categoriaDe(f));
  if (valor && !subs.includes(valor)) subs.push(valor);
  f.subcategoria.replaceChildren(el("option", { value: "", textContent: "Sin subcategoría" }), ...subs.map((s) => el("option", { value: s, textContent: s })),
    el("option", { value: "+", textContent: "+ Nueva subcategoría…" }));
  f.subcategoria.value = valor;
  f.subNueva.value = ""; f.subNueva.closest("label").hidden = true;
}
// La nueva se escribe como venga ("pokemon"), pero si ya existe parecida se usa la que está ("Pokémon").
const subcategoriaDe = (f) => {
  const t = capital((f.subcategoria.value === "+" ? f.subNueva.value : f.subcategoria.value).replace(/\s+/g, " ").trim());
  return subsDe(categoriaDe(f)).find((s) => normalizar(s) === normalizar(t)) || t;
};
const faltaSub = (f) => f.subcategoria.value === "+" && !f.subNueva.value.trim();
for (const f of [fp, fc, $("#f-cambiar-cat")]) {
  f.categoria.addEventListener("change", () => {
    const nueva = f.categoria.value === "+";
    f.catNueva.closest("label").hidden = !nueva;
    llenarSubs(f);
    if (nueva) f.catNueva.focus();
  });
  f.catNueva.addEventListener("change", () => llenarSubs(f, f.subcategoria.value === "+" ? "" : f.subcategoria.value));
  f.subcategoria.addEventListener("change", () => {
    const nueva = f.subcategoria.value === "+";
    f.subNueva.closest("label").hidden = !nueva;
    if (nueva) f.subNueva.focus();
  });
}
// --- Categorías: crear, renombrar y sumarles productos (sobre todo los que no tienen), y cambiar la de los marcados. Todo se puede deshacer. ---
// Una categoría existe mientras tenga productos: no se guarda aparte.
function moverCategoria(lista, categoria, subcategoria, texto) {
  const antes = lista.map((p) => [p, p.categoria, p.subcategoria]);
  for (const p of lista) { p.categoria = categoria; if (subcategoria !== undefined) p.subcategoria = subcategoria; }
  guardar(); PINTAR.productos();
  avisar(texto, () => { for (const [p, c, s] of antes) { p.categoria = c; p.subcategoria = s; } });
}
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const mismaCategoria = (nombre) => cats().find((c) => normalizar(c) === normalizar(nombre)); // "figuras" = Figuras, que ya existe
const fcat = $("#f-categorias"), elegidosCat = new Set();
let catModo = null; // { tipo: "nueva" | "agregar" | "renombrar", cat }
function pintarCategorias() {
  const conteo = (c) => db.productos.filter((p) => vivo(p) && p.categoria === c).length, sin = db.productos.filter(sinCategoria).length;
  const fila = (nombre, n, ...acciones) => el("li", { className: "cat-fila" }, el("span", {}, nombre, el("small", { textContent: plural(n, "producto", "productos") })), el("span", { className: "acciones-cat" }, ...acciones));
  $("#cat-lista").replaceChildren(el("ul", { className: "cat-filas" },
    ...(sin ? [fila(el("b", { className: "rojo", textContent: "Sin categoría" }), sin, el("span", { className: "sub chico", textContent: "Tocá \"Agregar productos\" en la categoría que les corresponde." }))] : []),
    ...cats().flatMap((c) => [fila(el("b", { textContent: c }), conteo(c),
      el("button", { type: "button", className: "btn sec chico", textContent: "Agregar productos", ariaLabel: `Agregar productos a ${c}`, onclick: () => editarCategoria("agregar", c) }),
      el("button", { type: "button", className: "btn sec chico", textContent: "Renombrar", ariaLabel: `Renombrar ${c}`, onclick: () => editarCategoria("renombrar", c) }),
      fotoMenu(c)),
    // Subcategorías debajo de su categoría, cada una con su Renombrar.
    ...subsDe(c).map((s) => el("li", { className: "cat-fila cat-sub" }, el("span", {}, s, el("small", { textContent: plural(db.productos.filter((p) => vivo(p) && p.categoria === c && p.subcategoria === s).length, "producto", "productos") })),
      el("span", { className: "acciones-cat" }, el("button", { type: "button", className: "btn sec chico", textContent: "Renombrar", ariaLabel: `Renombrar ${s} de ${c}`, onclick: () => editarCategoria("renombrar-sub", c, s) }))))])));
}
// Foto que muestra la tienda al señalar la categoría en el menú. Sin elegir, la del primer producto con foto.
function fotoMenu(c) {
  const conFoto = db.productos.filter((p) => vivo(p) && p.categoria === c && p.foto).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  if (!conFoto.length) return "";
  const s = el("select", { className: "cat-foto", ariaLabel: `Foto del menú para ${c}`, title: "Foto que se ve en el menú de la tienda" },
    el("option", { value: "", textContent: "Foto: automática" }),
    ...conFoto.map((p) => el("option", { value: p.id, textContent: `Foto: ${p.nombre}`, selected: !!p.portada })));
  s.onchange = () => {
    for (const p of db.productos) if (p.categoria === c && (p.portada || p.id === s.value)) p.portada = p.id === s.value;
    guardar(); avisar(s.value ? `Listo: el menú muestra ${s.selectedOptions[0].textContent.slice(6)} en ${c}.` : `Listo: ${c} muestra la primera foto.`);
  };
  return s;
}
function pasoCategorias(editar) {
  $("#cat-paso-lista").hidden = editar; $("#cat-paso-editar").hidden = !editar;
  $("#cat-nueva").hidden = editar; $("#cat-volver").hidden = $("#cat-aplicar").hidden = !editar;
  $("#cat-error").textContent = "";
  if (!editar) { catModo = null; elegidosCat.clear(); $("#d-categorias-t").textContent = "Categorías"; pintarCategorias(); }
}
function editarCategoria(tipo, cat = "", sub = "") {
  catModo = { tipo, cat, sub }; elegidosCat.clear();
  const renombra = tipo.startsWith("renombrar");
  fcat.nombre.value = renombra ? sub || cat : ""; fcat.q.value = "";
  fcat.soloSin.checked = db.productos.some(sinCategoria);
  $("#cat-nombre-l").hidden = tipo === "agregar";
  $("#cat-nombre-l").firstChild.textContent = sub ? "Nombre de la subcategoría " : "Nombre de la categoría ";
  $("#cat-elegir").hidden = renombra;
  $("#d-categorias-t").textContent = { nueva: "Nueva categoría", agregar: `Agregar productos a ${cat}`, renombrar: `Renombrar ${cat}`, "renombrar-sub": `Renombrar ${sub} (${cat})` }[tipo];
  $("#cat-aplicar").textContent = renombra ? "Renombrar" : "Guardar";
  pasoCategorias(true); productosCategoria();
  (tipo === "agregar" ? fcat.q : fcat.nombre).focus();
}
function productosCategoria() {
  if (!catModo || catModo.tipo.startsWith("renombrar")) return;
  const q = normalizar(fcat.q.value.trim());
  const lista = db.productos.filter((p) => vivo(p) && p.categoria !== catModo.cat && (!fcat.soloSin.checked || sinCategoria(p)) && (!q || normalizar(`${p.nombre} ${p.subcategoria} ${p.id}`).includes(q)))
    .sort((a, b) => sinCategoria(b) - sinCategoria(a) || a.nombre.localeCompare(b.nombre));
  const mostrar = lista.slice(0, 120); // shortcut: 120 por vez; la búsqueda encuentra el resto
  $("#cat-productos").replaceChildren(...mostrar.map((p) => el("label", { className: "check cat-prod" },
    el("input", { type: "checkbox", checked: elegidosCat.has(p.id), onchange: (e) => { e.target.checked ? elegidosCat.add(p.id) : elegidosCat.delete(p.id); contarCategoria(); } }),
    el("span", {}, p.nombre, el("small", { textContent: p.categoria ? `Ahora en ${p.categoria}${p.subcategoria ? " · " + p.subcategoria : ""}` : "Sin categoría" })))),
  ...(lista.length ? [] : [el("p", { className: "sub chico", textContent: fcat.soloSin.checked ? "No hay productos sin categoría. Destildá \"Solo los que no tienen categoría\" para ver todos." : "No hay productos con esa búsqueda." })]),
  ...(lista.length > mostrar.length ? [el("p", { className: "sub chico", textContent: `Se muestran 120 de ${lista.length}. Buscá para encontrar el resto.` })] : []));
  contarCategoria();
}
const contarCategoria = () => { $("#cat-elegir-t").textContent = elegidosCat.size ? `Elegiste ${plural(elegidosCat.size, "producto", "productos")}` : "Elegí los productos"; };
fcat.q.addEventListener("input", productosCategoria);
fcat.soloSin.addEventListener("change", productosCategoria);
// "+ Categoría" abre directo la creación; "Volver" lleva a la lista para renombrar o sumar productos.
$("#lista-categorias").addEventListener("click", () => { pasoCategorias(false); $("#d-categorias").showModal(); });
$("#cat-nueva").addEventListener("click", () => editarCategoria("nueva"));
$("#cat-volver").addEventListener("click", () => pasoCategorias(false));
fcat.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok" || !catModo) return;
  e.preventDefault();
  const error = (t) => { $("#cat-error").textContent = t; };
  const nombre = capital(fcat.nombre.value.replace(/\s+/g, " ").trim()), { tipo, cat } = catModo, existente = mismaCategoria(nombre);
  const elegidos = db.productos.filter((p) => elegidosCat.has(p.id) && vivo(p));
  if (tipo === "renombrar-sub") {
    const { sub } = catModo, igual = subsDe(cat).find((s) => normalizar(s) === normalizar(nombre)); // "pokemon" = Pokémon, que ya existe: se juntan
    if (!nombre) return error("Poné el nombre de la subcategoría.");
    if (nombre === sub) return error("Escribí un nombre distinto.");
    const junta = igual && igual !== sub, destino = junta ? igual : nombre;
    moverCategoria(db.productos.filter((p) => vivo(p) && p.categoria === cat && p.subcategoria === sub), cat, destino, junta ? `Juntamos ${sub} con ${destino}.` : `${sub} ahora se llama ${destino}.`);
    return $("#d-categorias").close();
  }
  if (tipo !== "agregar" && !nombre) return error("Poné el nombre de la categoría.");
  if (tipo === "nueva" && existente) return error(`Ya existe "${existente}". Volvé y tocá "Agregar productos" en esa.`);
  if (tipo !== "renombrar" && !elegidos.length) return error(tipo === "nueva" ? "Elegí al menos un producto: la categoría existe mientras tenga productos." : "Elegí al menos un producto.");
  if (tipo === "renombrar") {
    if (nombre === cat) return error("Escribí un nombre distinto.");
    const junta = existente && existente !== cat, destino = junta ? existente : nombre;
    moverCategoria(db.productos.filter((p) => vivo(p) && p.categoria === cat), destino, undefined, junta ? `Juntamos ${cat} con ${destino}.` : `${cat} ahora se llama ${destino}.`);
  } else {
    const destino = tipo === "nueva" ? nombre : cat;
    moverCategoria(elegidos, destino, "", `Pasamos ${plural(elegidos.length, "producto", "productos")} a ${destino}.`);
  }
  $("#d-categorias").close();
});

// Cambiar la categoría de los productos marcados en la lista.
const fcc = $("#f-cambiar-cat");
$("#sel-categoria").addEventListener("click", () => {
  llenarCategorias(fcc); llenarSubs(fcc);
  $("#cambiar-cat-n").textContent = `${plural(marcados().length, "producto marcado", "productos marcados")}.`;
  $("#cambiar-cat-error").textContent = "";
  $("#d-cambiar-cat").showModal();
});
fcc.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const escrita = capital(categoriaDe(fcc).replace(/\s+/g, " ")), lista = marcados();
  if (!escrita) { e.preventDefault(); $("#cambiar-cat-error").textContent = "Elegí la categoría."; return; }
  if (faltaSub(fcc)) { e.preventDefault(); $("#cambiar-cat-error").textContent = "Poné el nombre de la subcategoría nueva."; return; }
  const destino = mismaCategoria(escrita) || escrita;
  moverCategoria(lista, destino, subcategoriaDe(fcc), `Pasamos ${plural(lista.length, "producto", "productos")} a ${destino}.`);
  seleccion.clear(); PINTAR.productos();
});

const MAX_CARGA = 60; // por tanda: las fotos viajan dentro del producto (~140 KB cada una)
let cargaFotos = [], cargaFilas = [], cargaPaso = 1, cargaOcupada = false;
const numeroLibre = (s) => { const n = +String(s ?? "").replace(/[$\s.]/g, "").replace(",", "."); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
// "pikachu-gorra.jpg" → "PIKACHU GORRA"; los nombres de cámara (IMG_1234) quedan vacíos para completarlos.
const nombreDeArchivo = (f) => { const t = f.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim(); return /^(img|dsc|pxl|whatsapp image|photo|foto)\b/i.test(t) ? "" : t.toUpperCase(); };
function cargaMostrarPaso(n) {
  cargaPaso = n;
  $("#carga-1").hidden = n !== 1; $("#carga-2").hidden = n !== 2;
  $("#carga-paso").textContent = `Paso ${n} de 2`;
  $("#d-carga-t").textContent = n === 1 ? "Carga rápida de productos" : "Revisá y completá";
  $("#carga-volver").textContent = n === 1 ? "Cancelar" : "Volver";
  $("#carga-ok").textContent = n === 1 ? "Siguiente: precios y stock" : `Guardar ${cargaFilas.length} ${cargaFilas.length === 1 ? "producto" : "productos"}`;
  $("#carga-error").textContent = "";
}
$("#carga-rapida").addEventListener("click", () => {
  fc.reset(); cargaFotos = []; cargaFilas = [];
  llenarCategorias(fc, $("#prod-cat").value); llenarSubs(fc, $("#prod-sub").value);
  pintarMinis(); cargaMostrarPaso(1);
  $("#d-carga").showModal();
});
function pintarMinis() {
  $("#carga-fotos-n").textContent = cargaFotos.length ? `${cargaFotos.length} ${cargaFotos.length === 1 ? "foto elegida" : "fotos elegidas"}` : "";
  $("#carga-minis").replaceChildren(...cargaFotos.map((f, i) => el("figure", {}, el("img", { src: f.foto, alt: f.nombre || "Foto sin nombre" }),
    el("button", { type: "button", className: "x", textContent: "×", ariaLabel: `Quitar ${f.nombre || "foto"}`, onclick: () => { cargaFotos.splice(i, 1); pintarMinis(); } }))));
}
async function cargaSumarFotos(files) {
  const lista = [...files].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type)).slice(0, MAX_CARGA - cargaFotos.length);
  if (!lista.length) { $("#carga-fotos-n").textContent = cargaFotos.length >= MAX_CARGA ? `Hasta ${MAX_CARGA} fotos por tanda.` : "Elegí fotos JPG, PNG o WebP."; return; }
  cargaOcupada = true; $("#carga-ok").disabled = true;
  let malas = 0;
  for (const [i, f] of lista.entries()) {
    $("#carga-fotos-n").textContent = `Optimizando ${i + 1} de ${lista.length}…`;
    try { cargaFotos.push({ foto: await optimizarFoto(f), nombre: nombreDeArchivo(f.name) }); } catch { malas++; }
  }
  cargaOcupada = false; $("#carga-ok").disabled = false;
  pintarMinis();
  if (malas) $("#carga-fotos-n").textContent += ` · ${malas} no se pudieron leer`;
}
$("#carga-fotos").addEventListener("change", (e) => { cargaSumarFotos(e.target.files); e.target.value = ""; });
const zona = $(".carga-zona");
zona.addEventListener("dragover", (e) => { e.preventDefault(); zona.classList.add("encima"); });
zona.addEventListener("dragleave", () => zona.classList.remove("encima"));
zona.addEventListener("drop", (e) => { e.preventDefault(); zona.classList.remove("encima"); cargaSumarFotos(e.dataTransfer.files); });
function cargaPrecio(f) {
  if (f.costo > 0 && f.ganancia !== "") f.precio = precioConGanancia(f.costo, +f.ganancia, +fc.redondeo.value);
  else if (!f.costo) f.precio = 0;
}
function cargaResumen() {
  const existen = new Set(db.productos.filter((p) => !p._borrado).map((p) => normalizar(p.nombre).trim()));
  let conPrecio = 0, sinCosto = 0, repetidos = 0, stock = 0;
  for (const [i, f] of cargaFilas.entries()) {
    const fila = $("#carga-filas").children[i], rep = !!f.nombre && existen.has(normalizar(f.nombre).trim());
    if (f.precio > 0) conPrecio++; if (!f.costo) sinCosto++; if (rep) repetidos++; stock += f.stock;
    fila.classList.toggle("falta", !f.costo); fila.classList.toggle("repetido", rep);
    fila.querySelector("[name=c-precio]").value = f.precio || "";
  }
  $("#carga-resumen").replaceChildren(
    el("span", {}, el("b", { textContent: cargaFilas.length }), " productos"), el("span", {}, el("b", { textContent: conPrecio }), " con precio"),
    sinCosto ? el("span", { className: "ojo" }, el("b", { textContent: sinCosto }), " sin costo: queda \"Consultar\"") : "",
    repetidos ? el("span", { className: "ojo" }, el("b", { textContent: repetidos }), " con un nombre que ya existe") : "",
    el("span", {}, el("b", { textContent: stock }), " unidades de stock"));
  $("#carga-ok").textContent = `Guardar ${cargaFilas.length} ${cargaFilas.length === 1 ? "producto" : "productos"}`;
}
function pintarCarga() {
  const campo = (f, k, l, extra = {}) => el("td", { className: k === "nombre" ? "" : "num", dataset: { l } },
    el("input", { name: "c-" + k, value: f[k] || (k === "ganancia" ? f.ganancia : ""), ariaLabel: `${l} de ${f.nombre || "producto sin nombre"}`, ...extra,
      oninput: (e) => {
        const v = e.target.value;
        if (k === "nombre") f.nombre = v.trim();
        else if (k === "precio") { f.precio = numeroLibre(v); f.ganancia = gananciaPct(f) ?? f.ganancia; e.target.closest("tr").querySelector("[name=c-ganancia]").value = f.ganancia; }
        else if (k === "ganancia") { f.ganancia = v.trim(); cargaPrecio(f); }
        else { f[k] = numeroLibre(v); if (k === "costo") cargaPrecio(f); }
        if (k !== "precio") cargaResumen(); else { const pr = e.target; cargaResumen(); pr.value = v; }
      } }));
  const num = { inputMode: "numeric", autocomplete: "off" };
  $("#carga-filas").replaceChildren(...cargaFilas.map((f, i) => el("tr", {},
    el("td", { className: "foto" }, f.foto ? el("img", { src: f.foto, alt: "", width: 44, height: 44, className: "mini-foto" }) : el("span", { className: "mini-foto vacia", textContent: "3D" }),
      f.masFotos.length + 1 < MAX_FOTOS || !f.foto ? el("label", { className: "sumar-fotos", title: "Sumar fotos a este producto" },
        el("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true, className: "sr", ariaLabel: `Sumar fotos a ${f.nombre || "este producto"}`,
          onchange: (e) => cargaFotosFila(f, e.target.files) }), f.masFotos.length ? `+${f.masFotos.length}` : "+") : el("span", { className: "sumar-fotos lleno", textContent: `+${f.masFotos.length}` })),
    campo(f, "nombre", "Nombre", { maxLength: 80, required: true, placeholder: "Nombre" }),
    campo(f, "costo", "Costo", { ...num, placeholder: "$" }), campo(f, "ganancia", "Ganancia %", num),
    campo(f, "precio", "Precio", { ...num, placeholder: "Consultar" }), campo(f, "stock", "Stock", num),
    el("td", { className: "quitar" }, el("button", { type: "button", className: "x", textContent: "×", ariaLabel: `Quitar ${f.nombre || "fila"}`,
      onclick: () => { cargaFilas.splice(i, 1); if (!cargaFilas.length) return cargaMostrarPaso(1); pintarCarga(); } })))));
  cargaResumen();
}
// Más fotos para un producto de la carga (la primera queda de principal).
async function cargaFotosFila(f, files) {
  const lista = [...files].filter((x) => /^image\/(jpeg|png|webp)$/.test(x.type));
  cargaOcupada = true; $("#carga-ok").disabled = true;
  for (const x of lista) {
    if ((f.foto ? 1 : 0) + f.masFotos.length >= MAX_FOTOS) break;
    try { const w = await optimizarFoto(x); if (f.foto) f.masFotos.push(w); else f.foto = w; } catch { /* esa no se pudo leer */ }
  }
  cargaOcupada = false; $("#carga-ok").disabled = false;
  pintarCarga();
}
$("#carga-aplicar").addEventListener("click", () => {
  const g = fc.ganancia.value.trim();
  for (const f of cargaFilas) { if (g !== "") f.ganancia = g; cargaPrecio(f); }
  pintarCarga();
});
$("#carga-volver").addEventListener("click", () => (cargaPaso === 2 ? cargaMostrarPaso(1) : $("#d-carga").close()));
fc.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault();
  const error = (t) => { $("#carga-error").textContent = t; };
  if (cargaOcupada) return;
  if (cargaPaso === 1) {
    const lista = fc.lista.value.split(/\r?\n/).map((l) => l.split(/\t|;|\|/).map((x) => x.trim())).filter((c) => c[0]);
    if (!cargaFotos.length && !lista.length) return error("Elegí fotos o pegá una lista.");
    if (!categoriaDe(fc)) return error("Poné la categoría.");
    if (faltaSub(fc)) return error("Poné el nombre de la subcategoría nueva.");
    if (cargaFotos.length + lista.length > MAX_CARGA) return error(`Hasta ${MAX_CARGA} productos por tanda.`);
    const g = fc.ganancia.value.trim();
    cargaFilas = [...cargaFotos.map((f) => ({ nombre: f.nombre, foto: f.foto, masFotos: [], costo: 0, stock: 0 })),
      ...lista.map(([n, c, s]) => ({ nombre: n.toUpperCase().slice(0, 80), foto: "", masFotos: [], costo: numeroLibre(c), stock: numeroLibre(s) }))];
    for (const f of cargaFilas) { f.ganancia = g; cargaPrecio(f); }
    cargaMostrarPaso(2); pintarCarga();
    return;
  }
  const sinNombre = cargaFilas.findIndex((f) => !f.nombre);
  if (sinNombre >= 0) { error("Hay productos sin nombre."); return $("#carga-filas").children[sinNombre].querySelector("[name=c-nombre]").focus(); }
  let id = Math.max(0, ...db.productos.map((x) => +x.id || 0));
  const base = { categoria: categoriaDe(fc), subcategoria: subcategoriaDe(fc), material: fc.material.value.trim(), tamano: "", activo: true };
  for (const f of cargaFilas) db.productos.push({ id: String(++id), alta: marcaAlta(), ...base, nombre: f.nombre, costo: f.costo, precio: f.precio, stock: f.stock,
    foto: f.foto, ...(f.foto ? { fotoV: 1 } : {}), ...(f.masFotos.length ? { masFotos: f.masFotos } : {}) });
  const n = cargaFilas.length;
  $("#d-carga").close(); guardar(); repintar();
  avisar(`Se cargaron ${n} ${n === 1 ? "producto" : "productos"}.`);
});
// --- Materiales: filamentos e insumos, con stock y aviso cuando quedan menos que el mínimo ---
const cantidad = (n, unidad) => `${(+n || 0).toLocaleString("es-UY", { maximumFractionDigits: 2 })} ${unidad === "unidad" ? (n === 1 ? "unidad" : "unidades") : unidad}`;
$("#materiales-filtro").addEventListener("input", () => PINTAR.materiales());
PINTAR.materiales = () => {
  const f = $("#materiales-filtro").value;
  const lista = db.materiales.filter((m) => !m._borrado && !m.descatalogado === (f !== "descat") && (!f || f === "descat" || (f === "bajo" ? bajoMinimo(m) : m.tipo === f))).sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre));
  $("#materiales-lista").replaceChildren(tabla(["Material", "Proveedor", "#Costo", "#Stock", ""], lista.map((m) => el("tr", {},
    td(el("span", {}, el("b", { textContent: m.nombre }), el("small", { textContent: [m.tipo, m.material, m.color].filter(Boolean).join(" · ") }))),
    td(m.proveedor || "—"), td(m.costo ? `${plata(m.costo)} / ${m.unidad === "unidad" ? "u." : m.unidad}` : "—", "num"),
    td(el("span", {}, cantidad(m.stock, m.unidad), bajoMinimo(m) ? el("small", { className: "rojo", textContent: "Por agotarse", title: `Mínimo: ${cantidad(m.minimo, m.unidad)}` }) : ""), "num"),
    td(el("span", { className: "acciones" }, el("button", { type: "button", className: "btn sec chico", textContent: "Editar", ariaLabel: `Editar ${m.nombre}`, onclick: () => abrirMaterial(m) }), borrarFila("materiales", m)), "num"))),
  f === "bajo" ? "No hay materiales por agotarse." : f === "descat" ? "No hay materiales descatalogados." : "Todavía no hay materiales. Cargá el primero con \"+ Material\".", "t-materiales"));
};
let materialEdit = null;
function abrirMaterial(m) {
  materialEdit = m;
  const f = $("#f-material");
  f.reset();
  for (const k of ["tipo", "nombre", "material", "color", "proveedor", "unidad"]) if (m?.[k]) f[k].value = m[k];
  for (const k of ["costo", "stock", "minimo"]) f[k].value = m?.[k] || "";
  $("#lista-proveedores").replaceChildren(...nombresProveedores().map((p) => el("option", { value: p })));
  $("#d-material-t").textContent = m ? "Editar material" : "Nuevo material";
  botonBorrar($("#borrar-material"), "materiales", m);
  $("#material-error").textContent = "";
  $("#d-material").showModal();
}
$("#nuevo-material").addEventListener("click", () => abrirMaterial(null));
$("#f-material").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, num = (k) => Math.max(+f[k].value || 0, 0);
  const nombre = f.nombre.value.trim() || [f.material.value.trim(), f.color.value.trim().toLowerCase()].filter(Boolean).join(" ");
  if (!nombre) { e.preventDefault(); $("#material-error").textContent = "Poné un nombre (o el material y el color)."; return; }
  const m = materialEdit || { id: "mat" + Date.now().toString(36) };
  Object.assign(m, { tipo: f.tipo.value, nombre, material: f.material.value.trim(), color: f.color.value.trim(), proveedor: f.proveedor.value.trim(),
    costo: Math.round(num("costo")), unidad: f.unidad.value, stock: Math.round(num("stock") * 100) / 100, minimo: Math.round(num("minimo") * 100) / 100 });
  if (!materialEdit) db.materiales.push(m);
  if ($("#d-gasto").open) { materialesGasto(m.id); $("#f-gasto").material.dispatchEvent(new Event("input")); } // creado desde un gasto
  guardar(); PINTAR.materiales();
  avisar(`${m.nombre} guardado.`);
});

// --- Proveedores: a quién se le compran los materiales. El material guarda el nombre; al renombrar, se cambia también ahí. ---
// Los nombres escritos en Materiales que todavía no tienen ficha aparecen al final para agregarlos.
const nombresProveedores = () => [...new Set([...db.proveedores.filter(vivo).map((p) => p.nombre), ...db.materiales.filter((m) => !m._borrado && !db.proveedores.some((p) => p.nombre === m.proveedor && p.descatalogado)).map((m) => m.proveedor)].filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
$("#proveedores-ver").addEventListener("input", () => PINTAR.proveedores());
PINTAR.proveedores = () => {
  const descat = $("#proveedores-ver").value === "descat";
  const usados = (nombre) => db.materiales.filter((m) => !m._borrado && m.proveedor === nombre);
  const fila = (p, nombre) => el("tr", {},
    td(el("span", {}, el("b", { textContent: nombre }), el("small", { textContent: p ? p.vende || "" : "Sin ficha: está escrito en Materiales" }))),
    td(p?.whatsapp ? el("a", { href: `https://wa.me/${waDe(p.whatsapp)}`, target: "_blank", rel: "noopener", textContent: p.whatsapp }) : "—"),
    td(String(usados(nombre).length), "num"),
    td(el("span", { className: "acciones" }, el("button", { type: "button", className: "btn sec chico", textContent: p ? "Editar" : "Agregar", ariaLabel: `${p ? "Editar" : "Agregar"} ${nombre}`, onclick: () => abrirProveedor(p, nombre) }), p ? borrarFila("proveedores", p) : ""), "num"));
  const lista = db.proveedores.filter((p) => !p._borrado && !p.descatalogado === !descat).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const sueltos = descat ? [] : nombresProveedores().filter((n) => !db.proveedores.some((p) => !p._borrado && p.nombre === n));
  $("#proveedores-lista").replaceChildren(tabla(["Proveedor", "WhatsApp", "#Materiales", ""], [...lista.map((p) => fila(p, p.nombre)), ...sueltos.map((n) => fila(null, n))],
    descat ? "No hay proveedores descatalogados." : "Todavía no hay proveedores. Cargá el primero con \"+ Proveedor\".", "t-proveedores"));
};
let proveedorEdit = null;
const fpv = $("#f-proveedor");
function abrirProveedor(p, nombre = "") {
  proveedorEdit = p;
  fpv.reset();
  for (const k of ["nombre", "whatsapp", "email", "vende", "nota"]) fpv[k].value = p?.[k] || "";
  if (!p) fpv.nombre.value = nombre;
  $("#d-proveedor-t").textContent = p ? "Editar proveedor" : "Nuevo proveedor";
  botonBorrar($("#borrar-proveedor"), "proveedores", p);
  $("#proveedor-error").textContent = "";
  $("#d-proveedor").showModal();
}
$("#nuevo-proveedor").addEventListener("click", () => abrirProveedor(null));
fpv.addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const error = (t) => { e.preventDefault(); $("#proveedor-error").textContent = t; };
  const d = Object.fromEntries(["nombre", "whatsapp", "email", "vende", "nota"].map((k) => [k, fpv[k].value.trim()]));
  if (!d.nombre) return error("Poné el nombre.");
  if (db.proveedores.some((p) => p !== proveedorEdit && !p._borrado && normalizar(p.nombre) === normalizar(d.nombre))) return error("Ya hay un proveedor con ese nombre.");
  if (d.whatsapp && !/^\+?[0-9 ]{8,20}$/.test(d.whatsapp)) return error("El WhatsApp tiene que tener solo números (ej. 099 123 456).");
  if (d.email && !fpv.email.checkValidity()) return error("Revisá el correo.");
  const p = proveedorEdit || { id: "pv" + Date.now().toString(36) };
  if (proveedorEdit && p.nombre !== d.nombre) for (const m of [...db.materiales, ...db.gastos]) if (m.proveedor === p.nombre) m.proveedor = d.nombre;
  Object.assign(p, d);
  if (!proveedorEdit) db.proveedores.push(p);
  guardar(); PINTAR.proveedores();
  avisar(`${p.nombre} guardado.`);
});

// --- Eventos: se ven en la tienda (inicio y "Eventos"). Al pasar el último día, o marcados como pasados, van a "Eventos pasados". ---
// Los de config.js se muestran también; al editarlos se guardan en el panel y reemplazan al de config.js (mismo nombre).
const todosEventos = () => unirEventos((window.AUKAN_CONFIG?.eventos || []).map((x) => ({ ...x, deConfig: true })), db.eventos.filter((x) => !x._borrado).map((x) => ({ ...x, oculto: false })))
  .map((x) => (x.deConfig ? x : db.eventos.find((d) => d.id === x.id)));
const fechaHoy = () => new Date().toLocaleDateString("sv");
$("#eventos-filtro").addEventListener("input", () => PINTAR.eventos());
PINTAR.eventos = () => {
  const { proximos, pasados } = separarEventos(todosEventos(), fechaHoy()), f = $("#eventos-filtro").value;
  const filas = [...(f === "pasados" ? [] : proximos.map((ev) => [ev, false])), ...(f === "proximos" ? [] : pasados.map((ev) => [ev, true]))];
  $("#eventos-panel").replaceChildren(tabla(["Evento", "Fechas", "En la tienda", ""], filas.map(([ev, pasado]) => el("tr", {},
    td(el("span", {}, el("b", { textContent: ev.nombre }), el("small", { textContent: [ev.lugar, ev.horario].filter(Boolean).join(" · ") }), el("small", { className: "fechas-cel", textContent: textoFechas(ev, true) }))),
    td(textoFechas(ev, true) || "Sin fecha"),
    td(el("span", { className: "etiqueta-ev" + (ev.oculto ? "" : pasado ? " pasado" : " proximo"), textContent: ev.oculto ? "Oculto" : pasado ? "Evento pasado" : "Próximo" })),
    td(el("button", { type: "button", className: "btn sec chico", textContent: "Editar", ariaLabel: `Editar ${ev.nombre}`, onclick: () => abrirEvento(ev) }), "num"))),
  f === "pasados" ? "Todavía no hay eventos pasados." : f === "proximos" ? "No hay eventos próximos. Cargá uno con \"+ Evento\"." : "Todavía no hay eventos. Cargá el primero con \"+ Evento\".", "t-eventos"));
};
let eventoEdit = null, afiche = null;
function abrirEvento(ev) {
  eventoEdit = ev?.deConfig ? null : ev; afiche = null;
  const f = $("#f-evento");
  f.reset();
  for (const k of ["nombre", "desde", "hasta", "horario", "lugar", "mapa", "detalle"]) f[k].value = ev?.[k] || "";
  if (ev && !ev.desde && ev.hasta) f.desde.value = ev.hasta;
  f.pasado.checked = !!ev?.pasado; f.oculto.checked = !!ev?.oculto;
  const foto = ev?.foto ? (ev.foto.startsWith("data:") ? ev.foto : "../" + ev.foto) : "";
  $("#afiche-prev").src = foto; $("#afiche-prev").hidden = !foto; $("#afiche-vacio").hidden = !!foto;
  $("#afiche-estado").textContent = "Se achica a 1000 px de lado y WebP liviano, sin recortar.";
  $("#d-evento-t").textContent = ev ? "Editar evento" : "Nuevo evento";
  $("#borrar-evento").hidden = !eventoEdit;
  $("#evento-error").textContent = "";
  fechasEvento();
  $("#d-evento").showModal();
}
// Debajo de las fechas: cómo las va a leer el cliente.
function fechasEvento() {
  const f = $("#f-evento"), ev = { desde: f.desde.value, hasta: f.hasta.value };
  $("#evento-fechas").textContent = ev.desde ? `En la tienda: ${textoFechas(ev)}${f.horario.value.trim() ? " · " + f.horario.value.trim() : ""}.` : "";
}
for (const k of ["desde", "hasta", "horario"]) $("#f-evento")[k].addEventListener("input", fechasEvento);
$("#nuevo-evento").addEventListener("click", () => abrirEvento(null));
$("#afiche-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  $("#afiche-estado").textContent = "Optimizando…";
  try {
    afiche = await optimizarFoto(file, 1000, 220, "libre");
    $("#afiche-prev").src = afiche; $("#afiche-prev").hidden = false; $("#afiche-vacio").hidden = true;
    $("#afiche-estado").textContent = `Listo: ${Math.round((afiche.length * 0.75) / 1024)} KB (original ${Math.round(file.size / 1024)} KB).`;
  } catch {
    afiche = null;
    $("#afiche-estado").textContent = "No pudimos leer esa imagen. Probá con un JPG o PNG.";
  }
});
$("#borrar-evento").addEventListener("click", () => {
  const ev = eventoEdit;
  db.eventos = db.eventos.filter((x) => x !== ev);
  guardar(); $("#d-evento").close(); PINTAR.eventos();
  avisar(`Borramos ${ev.nombre}.`, () => { db.eventos.push(ev); guardar(); PINTAR.eventos(); });
});
$("#f-evento").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, error = (t) => { e.preventDefault(); $("#evento-error").textContent = t; };
  const nombre = f.nombre.value.trim(), desde = f.desde.value, hasta = f.hasta.value;
  if (!nombre) return error("Poné el nombre del evento.");
  if (!desde) return error("Poné el primer día del evento.");
  if (hasta && hasta < desde) return error("El último día no puede ser antes del primero.");
  const otro = db.eventos.find((x) => x !== eventoEdit && !x._borrado && normalizar(x.nombre.trim()) === normalizar(nombre));
  if (otro) return error("Ya hay un evento con ese nombre. Cambiale el nombre o editá el otro.");
  const anterior = eventoEdit ? null : (window.AUKAN_CONFIG?.eventos || []).find((x) => normalizar(x.nombre.trim()) === normalizar(nombre));
  const ev = eventoEdit || { id: "ev" + Date.now().toString(36), ...(anterior?.foto ? { foto: anterior.foto } : {}) };
  Object.assign(ev, { nombre, desde, hasta: hasta && hasta > desde ? hasta : "", horario: f.horario.value.trim(), lugar: f.lugar.value.trim(),
    mapa: f.mapa.value.trim(), detalle: f.detalle.value.trim(), pasado: f.pasado.checked, oculto: f.oculto.checked });
  if (afiche) { ev.foto = afiche; ev.fotoV = (ev.fotoV || 0) + 1; }
  if (!eventoEdit) db.eventos.push(ev);
  guardar(); PINTAR.eventos();
  avisar(`${ev.nombre} guardado.`);
});

// --- Códigos de descuento (la tienda los valida en el servidor: /api/cupon y al hacer el pedido) ---
const hoyUy = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const usosCupon = (c) => db.ventas.filter((v) => !v._borrado && v.cupon === c.id).length;
function estadoCupon(c) {
  if (!c.activo) return ["Pausado", "e4"];
  if (c.vence && c.vence < hoyUy()) return ["Vencido", "mal"];
  if (c.max > 0 && usosCupon(c) >= c.max) return ["Agotado", "mal"];
  return ["Activo", "e3"];
}
PINTAR.cupones = () => {
  const lista = db.cupones.filter((c) => !c._borrado).sort((a, b) => a.id.localeCompare(b.id));
  $("#cupones-lista").replaceChildren(tabla(["Código", "Descuento", "Vence", "#Usos", "Estado", ""], lista.map((c) => {
    const [txt, cls] = estadoCupon(c), u = usosCupon(c);
    const pedidos = db.ventas.filter((v) => !v._borrado && v.cupon === c.id);
    const descontado = pedidos.reduce((s, v) => s - (v.items.find((i) => i.id === DESCUENTO)?.precio || 0), 0);
    return el("tr", {}, td(el("strong", { textContent: c.id })), td(el("span", {}, c.tipo === "%" ? `${c.valor} %` : plata(c.valor), el("small", { textContent: c.acumula ? "Se suma a las ofertas" : "No se suma a las ofertas" }))),
      td(c.vence ? new Date(c.vence + "T12:00").toLocaleDateString("es-UY") : "Sin vencimiento"),
      td(el("span", {}, `${u}${c.max ? " de " + c.max : ""}`, u ? el("small", { textContent: `${plata(descontado)} descontados` }) : ""), "num"),
      td(el("span", {}, el("span", { className: "pill " + cls, textContent: txt }), c.promo ? el("small", { textContent: txt === "Activo" ? "Se ofrece al entrar a la tienda" : "En la ventana de la tienda: no se muestra mientras no esté activo" }) : "")),
      td(el("span", { className: "acciones" },
        el("button", { type: "button", className: "btn sec chico", textContent: "Editar", onclick: () => abrirCupon(c) }),
        el("button", { type: "button", className: "btn sec chico", textContent: c.activo ? "Pausar" : "Activar", onclick: () => { c.activo = !c.activo; guardar(); PINTAR.cupones(); } }),
        u ? "" : el("button", { type: "button", className: "btn sec chico peligro", textContent: "Borrar", ariaLabel: `Borrar ${c.id}`,
          onclick: () => confirmar(`¿Borrar ${c.id}?`, "No se usó en ningún pedido, así que se borra.", "Borrar", () => { db.cupones = db.cupones.filter((x) => x !== c); guardar(); PINTAR.cupones(); avisar(`Borramos ${c.id}.`); }) }))));
  }), "Todavía no hay códigos. Creá uno con \"+ Código\"."));
};
let cuponEdit = null;
function abrirCupon(c) {
  cuponEdit = c;
  const f = $("#f-cupon");
  f.reset();
  f.codigo.value = c?.id || ""; f.codigo.readOnly = !!c && usosCupon(c) > 0; // con usos no se renombra: las ventas lo guardan por nombre
  f.tipo.value = c?.tipo || "%"; f.valor.value = c?.valor || ""; f.vence.value = c?.vence || ""; f.max.value = c?.max || ""; f.activo.checked = c ? c.activo : true; f.promo.checked = !!c?.promo; f.acumula.checked = !!c?.acumula;
  $("#d-cupon-t").textContent = c ? "Editar código" : "Nuevo código de descuento";
  $("#cupon-error").textContent = "";
  $("#d-cupon").showModal();
}
$("#nuevo-cupon").addEventListener("click", () => abrirCupon(null));
$("#f-cupon").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, error = (t) => { e.preventDefault(); $("#cupon-error").textContent = t; };
  const id = f.codigo.value.trim().toUpperCase(), valor = Math.round(+f.valor.value || 0), tipo = f.tipo.value === "$" ? "$" : "%";
  if (!/^[A-Z0-9]{3,20}$/.test(id)) return error("El código va de 3 a 20 letras o números, sin espacios.");
  if (db.cupones.some((x) => x !== cuponEdit && !x._borrado && x.id === id)) return error("Ya existe un código con ese nombre.");
  if (valor < 1 || (tipo === "%" && valor > 100)) return error(tipo === "%" ? "El porcentaje va de 1 a 100." : "Poné el monto del descuento.");
  const datos = { id, tipo, valor, vence: f.vence.value, max: Math.max(Math.round(+f.max.value || 0), 0), activo: f.activo.checked, ...(f.promo.checked ? { promo: true } : {}), ...(f.acumula.checked ? { acumula: true } : {}) };
  if (datos.promo) for (const x of db.cupones) if (x !== cuponEdit && x.promo) delete x.promo; // la tienda ofrece uno solo
  if (cuponEdit && cuponEdit.id !== id) db.cupones = db.cupones.filter((x) => x !== cuponEdit); // renombrado: el viejo se borra
  else if (cuponEdit) { delete cuponEdit.promo; delete cuponEdit.acumula; Object.assign(cuponEdit, datos); guardar(); PINTAR.cupones(); return; }
  db.cupones.push(datos);
  guardar(); PINTAR.cupones();
  avisar(`Código ${id} guardado.`);
});
// --- Respaldos de la base real: el servidor guarda una copia cada lunes (y cuando se pide); acá se bajan en Excel ---
const BAJADO = "aukan_respaldo_bajado"; // fecha del último respaldo bajado en este navegador
let respaldos = null; // lista del servidor, o null si no se pidió todavía
async function traerRespaldos() {
  if (!API || PRUEBAS || !puede("accesos")) return [];
  try { respaldos = (await llamar("/api/admin/respaldos")).respaldos; } catch { respaldos = respaldos || []; }
  return respaldos;
}
async function bajarRespaldo(fecha, boton) {
  if (boton) { boton.disabled = true; boton.textContent = "Bajando…"; }
  try {
    const r = await llamar("/api/admin/respaldos/" + fecha);
    bajarArchivo(crearLibro(respaldoAHojas(r.datos)), `respaldo-aukan3d-${fecha}.xlsx`);
    if (fecha > (leerLocal(BAJADO) || "")) try { localStorage.setItem(BAJADO, fecha); } catch { /* sin almacenamiento */ }
    avisar(`Respaldo del ${fecha.split("-").reverse().join("/")} descargado.`);
  } catch { avisar("No pudimos bajar el respaldo. Probá de nuevo."); }
  if (boton) { boton.disabled = false; boton.textContent = "Bajar Excel"; }
  pintarAlertas(); if (location.hash === "#respaldos") pintarListaRespaldos();
}
PINTAR.respaldos = async () => {
  const caja = $("#respaldos-lista");
  $("#respaldo-ahora").hidden = PRUEBAS; // el servidor solo respalda la base real
  if (PRUEBAS) return caja.replaceChildren(el("p", { className: "vacio caja", textContent: "Los respaldos son de la base real. Volvé a producción para verlos." }));
  caja.replaceChildren(el("p", { className: "vacio", textContent: "Cargando…" }));
  await traerRespaldos();
  pintarListaRespaldos();
};
function pintarListaRespaldos() {
  const lista = respaldos || [], ultimo = leerLocal(BAJADO) || "";
  $("#respaldos-lista").replaceChildren(tabla(["Fecha", "#Ventas", "#Clientes", "#Productos", "Estado", ""], lista.map((r) => el("tr", {},
    td(el("strong", { textContent: new Date(r.fecha + "T12:00").toLocaleDateString("es-UY", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }) })),
    td(String(r.cuantos.ventas || 0), "num"), td(String(r.cuantos.clientes || 0), "num"), td(String(r.cuantos.productos || 0), "num"),
    td(el("span", { className: "pill " + (r.fecha <= ultimo ? "e4" : "e1"), textContent: r.fecha <= ultimo ? "Bajado en esta PC" : "Sin bajar" })),
    td(el("button", { type: "button", className: "btn sec chico", textContent: "Bajar Excel", onclick: (e) => bajarRespaldo(r.fecha, e.currentTarget) })))),
  "Todavía no hay respaldos. El primero se hace el lunes, o tocá \"Hacer un respaldo ahora\"."));
}
$("#respaldo-ahora").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try { respaldos = (await llamar("/api/admin/respaldos", {})).respaldos; avisar("Respaldo hecho."); } catch { avisar("No pudimos hacer el respaldo. Probá de nuevo."); }
  b.disabled = false;
  PINTAR.respaldos();
});
// --- Auditoría: cada acción del panel con fecha, hora y cuenta. La guarda el servidor; acá solo se lee, de a 200 ---
let auditoria = { filas: [], mas: false };
const fechaHora = (ms) => new Date(ms).toLocaleString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
async function traerAuditoria(seguir) {
  const dia = (id, fin) => $(id).value ? String(new Date($(id).value + (fin ? "T23:59:59.999" : "T00:00")).getTime()) : "";
  const q = new URLSearchParams({ desde: dia("#aud-desde"), hasta: dia("#aud-hasta", true), usuario: $("#aud-usuario").value, q: $("#aud-q").value.trim() });
  if (seguir) q.set("antes", auditoria.filas.at(-1).id);
  const r = await llamar("/api/admin/auditoria?" + q);
  auditoria = { filas: seguir ? [...auditoria.filas, ...r.filas] : r.filas, mas: r.mas };
  const sel = $("#aud-usuario"), elegido = sel.value;
  sel.replaceChildren(el("option", { value: "", textContent: "Todos los usuarios" }), ...r.usuarios.map((u) => el("option", { value: u.usuario, textContent: u.nombre === u.usuario ? u.usuario : `${u.nombre} (${u.usuario})` })));
  sel.value = elegido;
}
PINTAR.auditoria = async () => {
  try { await traerAuditoria(); } catch { $("#auditoria-lista").replaceChildren(el("p", { className: "vacio caja", textContent: "No pudimos traer la auditoría. Probá de nuevo." })); return; }
  pintarAuditoria();
};
function pintarAuditoria() {
  $("#auditoria-lista").replaceChildren(tabla(["Fecha y hora", "Usuario", "Acción", "Detalle"], auditoria.filas.map((f) => el("tr", {},
    td(fechaHora(f.fecha)), td(el("span", { title: f.usuario + (f.ip ? " · IP " + f.ip : ""), textContent: f.nombre })),
    el("td", {}, el("strong", { textContent: f.accion }), ...(f.base === "pruebas" ? [" ", el("span", { className: "pill e1", textContent: "Pruebas" })] : [])),
    td(f.detalle))),
  "No hay acciones con esos filtros.", "t-auditoria"));
  $("#aud-mas").hidden = !auditoria.mas;
}
let audT;
for (const id of ["#aud-desde", "#aud-hasta", "#aud-usuario"]) $(id).addEventListener("change", () => PINTAR.auditoria());
$("#aud-q").addEventListener("input", () => { clearTimeout(audT); audT = setTimeout(() => PINTAR.auditoria(), 350); });
$("#aud-mas").addEventListener("click", async (e) => {
  e.currentTarget.disabled = true;
  try { await traerAuditoria(true); pintarAuditoria(); } catch { avisar("No pudimos traer más. Probá de nuevo."); }
  e.currentTarget.disabled = false;
});
$("#aud-excel").addEventListener("click", () => bajarArchivo(crearXlsx([["Fecha y hora", "Usuario", "Nombre", "Base", "Acción", "Detalle", "IP"],
  ...auditoria.filas.map((f) => [fechaHora(f.fecha), f.usuario, f.nombre, f.base, f.accion, f.detalle, f.ip])], { hoja: "Auditoría", anchos: [20, 16, 22, 9, 30, 70, 16] }), `auditoria-aukan3d-${hoy()}.xlsx`));
// --- Feedback (V1.56): cada cuenta manda errores o mejoras con capturas; dev (permiso "base") los ve todos como tickets ---
const ESTADO_TK = { nuevo: ["Nuevo", "e0"], curso: ["En curso", "e1"], resuelto: ["Resuelto", "e3"] };
const pillTk = (e) => el("span", { className: "pill " + ESTADO_TK[e][1], textContent: ESTADO_TK[e][0] });
const MAX_CAPTURAS = 3;
let tickets = null, tkAbierto = null;
async function traerTickets() {
  try { tickets = (await llamar("/api/admin/tickets")).tickets; } catch { /* queda la lista anterior; cada pantalla avisa si no hay */ }
  pintarTicketsN();
}
// Para dev: sin ninguna respuesta todavía (y sin resolver), o donde lo último lo escribió quien lo mandó. Se apaga al responder o cambiar el estado.
const esperanDev = () => (tickets || []).filter((t) => t.ultimoDev === 0 || (t.ultimoDev == null && t.estado !== "resuelto"));
// Para el equipo: tickets propios donde lo último lo escribió dev y todavía no se abrió en este navegador (V1.68).
const claveVistosTk = () => "aukan_tk_vistos_" + (cuentaActual().usuario || "");
const vistosTk = () => { try { return JSON.parse(leerLocal(claveVistosTk()) || "{}"); } catch { return {}; } };
function marcarVistoTk(t) { const v = vistosTk(); v[t.id] = t.comentarios.length; try { localStorage.setItem(claveVistosTk(), JSON.stringify(v)); } catch { /* sin almacenamiento */ } }
const respuestasNuevas = () => { const yo = cuentaActual().usuario, v = vistosTk(); return (tickets || []).filter((t) => t.usuario === yo && t.ultimoDev === 1 && t.comentarios > (v[t.id] || 0)); };
let avisadosTk = null; // ids ya avisados con notificación (null: primera carga, no avisa lo viejo)
function pintarTicketsN() {
  const con = !!API && conSesion(), dev = con && puede("base"), lista = !con ? [] : dev ? esperanDev() : respuestasNuevas(), n = lista.length;
  $("#tickets-n").hidden = !dev || !n; $("#tickets-n").textContent = String(n);
  for (const b of document.querySelectorAll("[data-tk]")) {
    b.hidden = !dev;
    const i = b.querySelector(".campana-n"); i.hidden = !n; i.textContent = n > 99 ? "99+" : String(n);
    b.ariaLabel = n ? `Feedback del equipo: ${n} para mirar` : "Feedback del equipo: nada nuevo";
  }
  const fbN = dev ? 0 : n; // el equipo ve sus respuestas nuevas en el botón flotante
  $("#fb-n").hidden = !fbN; $("#fb-n").textContent = String(fbN);
  $("#fb-nuevas").hidden = !fbN;
  $("#fb-nuevas-t").textContent = fbN === 1 ? "Tenés 1 respuesta nueva a lo que mandaste." : `Tenés ${fbN} respuestas nuevas a lo que mandaste.`;
  if (con && tickets) {
    const clave = (t) => `${t.id}-${t.comentarios}`;
    if (avisadosTk) for (const t of lista) if (!avisadosTk.has(clave(t))) notificar(!dev ? (t.estado === "resuelto" ? `Tu ticket N° ${t.id} está resuelto. Tocá para ver la solución.` : `Te respondieron el ticket N° ${t.id}.`)
      : t.comentarios ? `${t.nombre} sumó algo al ticket N° ${t.id}` : `Feedback nuevo de ${t.nombre}: ${corto(t.texto, 70)}`, "tk-" + t.id);
    avisadosTk = new Set(lista.map(clave));
  }
  if ($("#notis-tk").hidden) return;
  $("#notis-tk-lista").replaceChildren(...lista.slice(0, 20).map((t) => el("button", { type: "button", className: "noti", onclick: () => { mostrarNotisTk(false); abrirTicket(t.id); } },
    el("b", { textContent: `N° ${t.id} · ${t.nombre}` }), pillTk(t.estado),
    el("small", { textContent: `${t.tipo} · ${t.estado === "nuevo" ? "" : "respondió · "}${corto(t.texto, 80)}` }))),
  n ? "" : el("p", { className: "vacio", textContent: "Nada para mirar. Cuando el equipo mande algo o te responda, aparece acá." }));
}
function mostrarNotisTk(si) {
  $("#notis-tk").hidden = !si;
  for (const b of document.querySelectorAll("[data-tk]")) b.ariaExpanded = String(si);
  if (si) { mostrarNotis(false); pintarTicketsN(); traerTickets(); }
}
for (const b of document.querySelectorAll("[data-tk]")) b.addEventListener("click", (e) => { e.stopPropagation(); mostrarNotisTk($("#notis-tk").hidden); });
document.addEventListener("click", (e) => { if (!$("#notis-tk").hidden && !e.target.closest("#notis-tk")) mostrarNotisTk(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#notis-tk").hidden) mostrarNotisTk(false); });
$("#notis-tk-todo").addEventListener("click", () => mostrarNotisTk(false));
// Botón flotante: el primer toque muestra el texto; el segundo abre el panel de feedback. Tocar afuera lo vuelve a cerrar.
const fbAbierto = (si) => { $("#fb-flotante").ariaExpanded = String(si); $("#fb-flotante").ariaLabel = si ? "Reportar una mejora o un bug" : "¿Tenés alguna mejora o bug?"; };
$("#fb-flotante").addEventListener("click", (e) => {
  e.stopPropagation();
  if ($("#fb-flotante").ariaExpanded !== "true") return fbAbierto(true);
  fbAbierto(false); abrirFeedback();
});
document.addEventListener("click", () => { if ($("#fb-flotante").ariaExpanded === "true") fbAbierto(false); });
setInterval(() => { if (API && conSesion()) traerTickets(); }, 60000);
const corto = (t, n = 110) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);
function tablaTickets(lista, conAutor, vacio, conNuevas = !conAutor) {
  return tabla(["N°", "Fecha", ...(conAutor ? ["De"] : []), "Tipo", "Qué pasó", "Estado"], lista.map((t) => el("tr", {},
    td(String(t.id), "num"), el("td", {}, new Date(t.fecha).toLocaleDateString("es-UY"), el("small", { textContent: new Date(t.fecha).toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit" }) })), ...(conAutor ? [td(t.nombre)] : []), td(t.tipo),
    el("td", {}, el("button", { type: "button", className: "link tk-texto", textContent: corto(t.texto), onclick: () => abrirTicket(t.id) }),
      el("small", { textContent: [t.capturas && plural(t.capturas, "captura"), t.comentarios && plural(t.comentarios, "respuesta"), t.base === "pruebas" && "desde pruebas"].filter(Boolean).join(" · ") })),
    el("td", {}, pillTk(t.estado), ...(conNuevas && respuestasNuevas().includes(t) ? [el("small", { className: "tk-nueva", textContent: "Respuesta nueva" })] : [])))), vacio, "t-tickets");
}
const sinTickets = (caja) => $(caja).replaceChildren(el("p", { className: "vacio caja", textContent: "No pudimos traer los tickets. Probá de nuevo." }));
PINTAR.feedback = async () => {
  await traerTickets();
  if (!tickets) return sinTickets("#feedback-lista");
  $("#feedback-lista").replaceChildren(tablaTickets(tickets, true, "Todavía nadie mandó nada. Cuando alguien lo haga, acá ves en qué quedó y la respuesta.", true)); // todo el equipo ve todos (V2.04)
};
PINTAR.tickets = async () => { await traerTickets(); pintarListaTickets(); };
function pintarListaTickets() {
  if (!tickets) return sinTickets("#tickets-lista");
  const e = $("#tk-estado").value, tipo = $("#tk-tipo").value;
  $("#tickets-lista").replaceChildren(tablaTickets(tickets.filter((t) => (e === "abiertos" ? t.estado !== "resuelto" : !e || t.estado === e) && (!tipo || t.tipo === tipo)), true, "No hay tickets con esos filtros."));
}
for (const id of ["#tk-estado", "#tk-tipo"]) $(id).addEventListener("change", pintarListaTickets);
// Capturas: se achican como las fotos de productos, pero sin recortar y más grandes (1600 px), para que se lea el texto.
// fb: las del reporte nuevo; tk: las de una respuesta (la solución con un ejemplo visual, V1.68).
const CAP = { fb: { lista: [], caja: "#fb-capturas", sumar: "#fb-sumar", error: "#fb-error" }, tk: { lista: [], caja: "#tk-capturas", sumar: "#tk-sumar", error: "#ticket-error" } };
async function sumarCapturas(files, c) {
  $(c.error).textContent = "";
  for (const f of [...files].filter((x) => /^image\/(jpeg|png|webp)$/.test(x.type))) {
    if (c.lista.length >= MAX_CAPTURAS) { $(c.error).textContent = `Hasta ${MAX_CAPTURAS} capturas por envío.`; break; }
    try {
      let u = await optimizarFoto(f, 1600, 300, "libre");
      if (u.length > 440_000) u = await optimizarFoto(f, 1100, 300, "libre"); // el servidor acepta hasta ~330 KB por captura
      c.lista.push(u);
    } catch { $(c.error).textContent = "No pudimos leer esa imagen. Probá con otra."; }
  }
  pintarCapturas(c);
}
function pintarCapturas(c) {
  $(c.caja).replaceChildren(...c.lista.map((u, i) => el("figure", { className: "fb-captura" }, el("img", { src: u, alt: `Captura ${i + 1}` }),
    el("button", { type: "button", className: "x", ariaLabel: `Quitar la captura ${i + 1}`, textContent: "×", onclick: () => { c.lista.splice(i, 1); pintarCapturas(c); } }))));
  $(c.sumar).hidden = c.lista.length >= MAX_CAPTURAS;
}
$("#fb-archivo").addEventListener("change", (e) => { sumarCapturas(e.target.files, CAP.fb); e.target.value = ""; });
$("#tk-archivo").addEventListener("change", (e) => { sumarCapturas(e.target.files, CAP.tk); e.target.value = ""; });
document.addEventListener("paste", (e) => { // Ctrl+V con una captura copiada, con el panel de feedback o un ticket abierto
  const files = [...(e.clipboardData?.files || [])], c = $("#d-ticket").open ? CAP.tk : $("#d-feedback").open ? CAP.fb : null;
  if (c && files.length) { e.preventDefault(); sumarCapturas(files, c); }
});
// --- Ayuda (V1.69): buscador sobre los artículos de ayuda.js; el pie abre el panel de feedback real ---
let ayudaTema = "", ayudaAbiertos = new Set();
function resaltar(texto, q) { // marca las palabras buscadas, sin importar tildes (cada letra normalizada sigue en su lugar)
  const ts = normalizar(q).split(/\s+/).filter((w) => w.length > 1), letras = [...texto], n = letras.map((c) => normalizar(c)[0] || c).join("");
  const on = letras.map(() => false);
  for (const w of ts) for (let i = n.indexOf(w); i > -1; i = n.indexOf(w, i + 1)) on.fill(true, i, i + w.length);
  const r = []; let i = 0;
  while (i < letras.length) { let j = i; while (j < letras.length && on[j] === on[i]) j++; const t = letras.slice(i, j).join(""); r.push(on[i] ? el("mark", { textContent: t }) : t); i = j; }
  return r;
}
const abrirFeedbackCon = (texto) => { abrirFeedback(); const t = $("#f-feedback").texto; if (!t.value.trim()) t.value = texto; };
PINTAR.ayuda = () => {
  const q = $("#ayuda-q").value.trim(), lista = buscarAyuda(q, ayudaTema), solo = q && lista.length <= 2;
  $("#ayuda-temas").replaceChildren(...["", ...AYUDA_TEMAS].map((t) => el("button", { type: "button", className: "chip", ariaPressed: String(t === ayudaTema), dataset: { tema: t } },
    t || "Todos", el("small", { textContent: buscarAyuda(q, t).length }))));
  $("#ayuda-n").textContent = q ? `${plural(lista.length, "artículo")} para “${q}”` : plural(lista.length, "artículo");
  if (!lista.length) return $("#ayuda-lista").replaceChildren(el("p", { className: "vacio caja", textContent: `No encontramos “${q}”. Probá con otra palabra o elegí otro tema${API ? ", o mandalo como feedback acá abajo" : ""}.` }));
  $("#ayuda-lista").replaceChildren(...lista.map((a) => {
    const abierto = solo || ayudaAbiertos.has(a.id);
    return el("article", { className: "caja ayuda-art" + (abierto ? " abierto" : "") },
      el("button", { type: "button", className: "ayuda-cab", ariaExpanded: String(abierto), dataset: { id: a.id } },
        el("span", {}, el("b", {}, ...resaltar(a.ti, q)), el("small", {}, ...resaltar(a.su, q))),
        el("span", { className: "ayuda-meta" }, +a.v >= 1.6 ? el("span", { className: "pill e1", textContent: "Nuevo" }) : "", `${a.t} · V${a.v}`)),
      abierto ? el("div", { className: "ayuda-cuerpo" },
        el("p", { className: "ayuda-donde" }, el("b", { textContent: "Dónde: " }), ...resaltar(a.d, q)),
        el("ol", {}, ...a.p.map((x) => el("li", {}, ...resaltar(x, q)))),
        a.b.length ? el("ul", {}, ...a.b.map((x) => el("li", {}, ...resaltar(x, q)))) : "",
        el("p", { className: "ayuda-pie" }, `Desde la versión ${a.v}`, API ? el("button", { type: "button", className: "link", textContent: "¿Le falta algo? Contanos", dataset: { falta: a.id } }) : "")) : "");
  }));
};
$("#ayuda-q").addEventListener("input", () => PINTAR.ayuda());
$("#ayuda-q").addEventListener("keydown", (e) => { if (e.key === "Escape" && e.target.value) { e.target.value = ""; PINTAR.ayuda(); } });
$("#ayuda-temas").addEventListener("click", (e) => { const b = e.target.closest("[data-tema]"); if (b) { ayudaTema = b.dataset.tema; PINTAR.ayuda(); } });
$("#ayuda-lista").addEventListener("click", (e) => {
  const f = e.target.closest("[data-falta]");
  if (f) return abrirFeedbackCon(`Sobre “${AYUDA.find((a) => a.id === f.dataset.falta).ti}” en la Ayuda: `);
  const b = e.target.closest("[data-id]"); if (!b) return;
  if (!ayudaAbiertos.delete(b.dataset.id)) ayudaAbiertos.add(b.dataset.id);
  PINTAR.ayuda();
});
$("#ayuda-fb").addEventListener("click", () => { const q = $("#ayuda-q").value.trim(); abrirFeedbackCon(q ? `Busqué “${q}” en la Ayuda y no lo encontré. ` : ""); });

// Panel lateral de feedback: se abre desde el botón flotante o desde Enviar feedback.
const abrirFeedback = () => { $("#fb-error").textContent = ""; $("#d-feedback").showModal(); $("#f-feedback").texto.focus(); };
for (const b of document.querySelectorAll("[data-abrir-feedback]")) b.addEventListener("click", abrirFeedback);
for (const a of document.querySelectorAll("[data-ver-feedback]")) a.addEventListener("click", () => $("#d-feedback").close());
$("#f-feedback").addEventListener("submit", async (e) => {
  if (e.submitter?.value === "cancel") return; // la × cierra y guarda lo escrito para la próxima
  e.preventDefault();
  const f = e.target, texto = f.texto.value.trim(), b = f.querySelector("button[type=submit]");
  if (!texto) { $("#fb-error").textContent = "Contanos qué pasó."; f.texto.focus(); return; }
  b.disabled = true; $("#fb-error").textContent = "";
  try {
    const r = await llamar("/api/admin/tickets", { tipo: f.tipo.value, texto, capturas: CAP.fb.lista });
    f.reset(); CAP.fb.lista = []; pintarCapturas(CAP.fb);
    $("#d-feedback").close();
    avisar(`Gracias. Quedó como ticket N° ${r.id}; la respuesta la ves en Enviar feedback.`);
    if (vistaActual() === "feedback") PINTAR.feedback();
  } catch (err) {
    $("#fb-error").textContent = { limite: "Mandaste muchos seguidos. Probá de nuevo en un rato.", capturas: "Alguna captura es muy pesada. Quitala y probá con otra." }[err.message]
      || "No se pudo enviar. Revisá la conexión y probá de nuevo.";
  }
  b.disabled = false;
});
// Detalle: texto, capturas (se abren en grande en otra pestaña) y la conversación. Dev además cambia el estado.
// Zoom de capturas sobre el mismo panel: entra ajustada a la pantalla; tocarla la muestra a tamaño real (con scroll); afuera, × o Esc cierra.
function zoomCaptura(u, i) {
  const img = $("#zoom-img"), d = $("#d-zoom");
  img.src = u; img.alt = `Captura ${i + 1}`; d.classList.remove("real");
  d.showModal();
}
$("#zoom-img").addEventListener("click", (e) => { e.stopPropagation(); $("#d-zoom").classList.toggle("real"); });
$("#d-zoom").addEventListener("click", () => $("#d-zoom").close());
$("#d-zoom").addEventListener("close", () => { $("#zoom-img").src = ""; });
async function abrirTicket(id) {
  let t;
  try { t = (await llamar("/api/admin/tickets/" + id)).ticket; } catch { return avisar("No pudimos abrir el ticket. Probá de nuevo."); }
  tkAbierto = t;
  if (t.usuario === cuentaActual().usuario) { marcarVistoTk(t); pintarTicketsN(); } // abrió su ticket: la respuesta ya no es nueva
  const f = $("#f-ticket");
  f.reset(); $("#ticket-error").textContent = ""; CAP.tk.lista = []; pintarCapturas(CAP.tk);
  const fotos = (lista, i0 = 0) => el("div", { className: "tk-fotos" }, ...lista.map((u, i) => el("button", { type: "button", ariaLabel: `Ver la captura ${i0 + i + 1} en grande`,
    onclick: () => zoomCaptura(u, i0 + i) }, el("img", { src: u, alt: `Captura ${i0 + i + 1}` }))));
  f.estado.value = t.estado; $("#ticket-estado").hidden = !puede("base");
  const escribe = puede("base") || t.usuario === cuentaActual().usuario; // el de otro se lee, no se comenta (V2.04)
  f.querySelector(".campos").hidden = !escribe; f.querySelector('footer [value="ok"]').hidden = !escribe;
  $("#d-ticket-t").textContent = `Ticket N° ${t.id} · ${t.tipo}`;
  $("#ticket-cuerpo").replaceChildren(
    el("p", { className: "sub chico tk-meta" }, `${t.nombre} · ${fechaHora(t.fecha)} `, pillTk(t.estado), ...(t.base === "pruebas" ? [" ", el("span", { className: "pill e2", textContent: "Desde pruebas" })] : [])),
    el("p", { className: "tk-texto-largo", textContent: t.texto }),
    ...(t.capturas.length ? [fotos(t.capturas)] : []),
    el("h3", { className: "tk-sub", textContent: "Respuestas" }),
    t.comentarios.length ? el("ol", { className: "tk-hilo" }, ...t.comentarios.map((c) => el("li", { className: c.dev ? "dev" : "" },
      el("small", {}, `${c.nombre} · ${fechaHora(c.fecha)}`, ...(c.estado ? [" · pasó a ", pillTk(c.estado)] : [])), ...(c.texto ? [el("p", { textContent: c.texto })] : []), ...(c.capturas?.length ? [fotos(c.capturas)] : []))))
      : el("p", { className: "sub chico", textContent: "Todavía sin respuestas." }));
  $("#d-ticket").showModal();
}
$("#f-ticket").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault();
  const f = e.target, comentario = f.comentario.value.trim(), estado = puede("base") ? f.estado.value : "";
  if (!comentario && !CAP.tk.lista.length && (!estado || estado === tkAbierto.estado)) return $("#d-ticket").close(); // solo entró a mirar: Guardar cierra sin más
  e.submitter.disabled = true;
  try {
    await llamar("/api/admin/tickets/cambiar", { id: tkAbierto.id, comentario, estado, capturas: CAP.tk.lista });
    CAP.tk.lista = [];
    $("#d-ticket").close();
    avisar(`Ticket N° ${tkAbierto.id} guardado.`);
    if (["feedback", "tickets"].includes(vistaActual())) PINTAR[vistaActual()]();
  } catch (err) {
    $("#ticket-error").textContent = { limite: "Este ticket llegó al máximo de respuestas.", grande: "El ticket ya tiene demasiadas capturas. Mandá esta respuesta sin capturas o con menos.",
      capturas: "Alguna captura es muy pesada. Quitala y probá con otra." }[err.message] || "No se pudo guardar. Probá de nuevo.";
  }
  e.submitter.disabled = false;
});
// --- Medios de pago ---
// Ícono de cada medio de pago, según su nombre (trazos simples, toman el color del texto).
const ICONOS_MEDIO = [
  [/efectivo|contado|billete/i, '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>'],
  [/transfer|banco|brou|itaú|itau|santander|scotia|bbva|depósito|deposito/i, '<path d="M3 9.5 12 4l9 5.5"/><path d="M5 10v7M9.5 10v7M14.5 10v7M19 10v7"/><path d="M3 20h18"/>'],
  [/mercado ?pago|qr/i, '<rect x="6" y="2" width="12" height="20" rx="2.5"/><rect x="9" y="6" width="6" height="6" rx="0.5"/><path d="M9 15.5h2M13 15.5h2M11 18.5h2"/>'],
  [/tarjeta|pos|débito|debito|crédito|credito|visa|master|oca/i, '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>'],
];
const ICONO_MEDIO_OTRO = '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v4"/><rect x="4" y="7.5" width="17" height="12" rx="2"/><path d="M16 13.5h2"/>';
function iconoMedio(nombre, clase = "icono-medio") {
  const s = el("span", { className: clase, ariaHidden: "true" });
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${(ICONOS_MEDIO.find(([r]) => r.test(nombre)) || [, ICONO_MEDIO_OTRO])[1]}</svg>`;
  return s;
}
PINTAR.medios = () => {
  const usos = (id) => db.ventas.filter((v) => v.pagos.some((p) => p.medio === id)).length;
  $("#medios-lista").replaceChildren(...db.medios.map((m) => el("article", { className: "caja medio" },
    m.qr ? el("img", { src: m.qr, alt: `QR de ${m.nombre}`, width: 96, height: 96 }) : el("span", { className: "qr-vacio" }, iconoMedio(m.nombre), el("small", { textContent: "Sin QR" })),
    el("div", {}, el("h2", { className: "medio-nombre" }, m.qr ? iconoMedio(m.nombre) : "", m.nombre), m.detalle ? el("p", { className: "sub", textContent: m.detalle }) : "",
      el("p", { className: "sub chico", textContent: `Usado en ${plural(usos(m.id), "venta")}` }),
      el("span", { className: "acciones" },
        el("button", { type: "button", className: "btn sec chico", textContent: "Editar", onclick: () => abrirMedio(m) }),
        usos(m.id) ? "" : el("button", { type: "button", className: "btn sec chico peligro", textContent: "Quitar", onclick: () => confirmar(`¿Quitar ${m.nombre}?`, "No se usó en ninguna venta, así que se borra.", "Quitar", () => { db.medios = db.medios.filter((x) => x !== m); guardar(); PINTAR.medios(); avisar(`Quitamos ${m.nombre}.`); }) }))))));
};
let medioEdit = null;
function abrirMedio(m) {
  medioEdit = m;
  const f = $("#f-medio");
  f.reset(); f.nombre.value = m?.nombre || ""; f.detalle.value = m?.detalle || "";
  $("#d-medio-t").textContent = m ? "Editar medio de pago" : "Nuevo medio de pago";
  $("#medio-error").textContent = "";
  $("#d-medio").showModal();
}
$("#nuevo-medio").addEventListener("click", () => abrirMedio(null));
$("#f-medio").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault(); // espera la imagen del QR antes de cerrar
  const f = e.target;
  if (!f.nombre.value.trim()) { $("#medio-error").textContent = "Poné un nombre."; return; }
  let qr = medioEdit?.qr || "";
  if (f.qr.files[0]) {
    try { qr = await optimizarFoto(f.qr.files[0], 360, 60, "blanca"); }
    catch { $("#medio-error").textContent = "No pudimos leer esa imagen del QR."; return; }
  }
  const m = medioEdit || { id: "m" + Date.now().toString(36) };
  Object.assign(m, { nombre: f.nombre.value.trim(), detalle: f.detalle.value.trim(), qr });
  if (!medioEdit) db.medios.push(m);
  guardar(); PINTAR.medios();
  $("#d-medio").close();
  avisar("Medio de pago guardado.");
});

// --- Usuarios y comisiones ---
$("#usuarios-mes").value = mesActual();
$("#usuarios-mes").addEventListener("input", () => PINTAR.usuarios());
// Mensajes de WhatsApp al cambiar el estado: un texto por paso. Los datos del pedido se ven como etiquetas dentro del texto
// y se guardan como {clave} (ver DATOS_MENSAJE en datos.js).
const NOMBRE_DATO = Object.fromEntries(DATOS_MENSAJE);
const EJEMPLO_MSJ = (id) => ({ numero: "1297", estado: MENSAJES_BASE.find((m) => m.id === id).estado, sena: id !== "pagado", moneda: "UYU", entrega: "Retiro · Montevideo",
  items: [{ nombre: "CHARIZARD", precio: 1200, cant: 1 }, { nombre: "PIKACHU", precio: 600, cant: 1 }],
  pagos: id === "pagado" || id === "entregado" ? [{ monto: 1800 }] : [{ monto: 900 }] });
const mensajeGuardado = (id) => ({ ...MENSAJES_BASE.find((m) => m.id === id), activo: true, ...db.mensajes.find((x) => x.id === id) });
const negocioGuardado = () => ({ ...NEGOCIO_BASE, ...db.mensajes.find((x) => x.id === "negocio") });
const etiquetaDato = (k) => el("span", { className: "dato", contentEditable: "false", dataset: { k }, textContent: NOMBRE_DATO[k] });
// Texto con {clave} -> contenido del editor (texto y etiquetas). Lo que no es un dato conocido queda como texto.
const aEditor = (texto) => String(texto).split(/(\{\w+\}|\n)/).filter(Boolean).map((t) => {
  const k = t.match(/^\{(\w+)\}$/)?.[1];
  return t === "\n" ? el("br") : k && NOMBRE_DATO[k] ? etiquetaDato(k) : document.createTextNode(t);
});
// Editor -> texto con {clave}. Chrome puede meter <div> o <br> al pegar o con Enter: cuentan como salto de línea.
function deEditor(nodo) {
  let t = "";
  for (const n of nodo.childNodes) {
    if (n.nodeType === 3) t += n.data.replace(/ /g, " ");
    else if (n.dataset?.k) t += `{${n.dataset.k}}`;
    else if (n.nodeName === "BR") t += "\n";
    else t += (/^(DIV|P)$/.test(n.nodeName) && t && !t.endsWith("\n") ? "\n" : "") + deEditor(n);
  }
  return t;
}
function insertarEnEditor(editor, nodo) {
  const sel = getSelection();
  let r = sel.rangeCount && editor.contains(sel.getRangeAt(0).startContainer) ? sel.getRangeAt(0) : null;
  if (!r) { r = document.createRange(); r.selectNodeContents(editor); r.collapse(false); } // sin cursor en el editor: al final
  r.deleteContents(); r.insertNode(nodo); r.setStartAfter(nodo); r.collapse(true);
  sel.removeAllRanges(); sel.addRange(r); editor.focus();
}
PINTAR.mensajes = () => {
  const sinServidor = API && !servidorMensajes;
  $("#mensajes-aviso").hidden = !sinServidor;
  $("#f-mensajes button[type=submit]").disabled = sinServidor;
  const neg = negocioGuardado(), previas = [];
  const campo = (k, etiqueta, ayuda) => el("label", {}, etiqueta, el("input", { name: "negocio-" + k, value: neg[k] || "", maxLength: 120, placeholder: ayuda,
    oninput: () => previas.forEach((f) => f()) }));
  const negocio = el("article", { className: "caja mensaje negocio" },
    el("h2", { textContent: "Datos del negocio" }), el("p", { className: "sub chico", textContent: "Se usan en los mensajes con los datos Nombre del negocio, Dirección, Horario y Redes." }),
    el("div", { className: "negocio-campos" }, campo("negocio", "Nombre del negocio", "Aukan3D"), campo("direccion", "Dirección", "Ej.: Av. Italia 1234, Montevideo"),
      campo("horario", "Horario", "Ej.: lunes a viernes de 10 a 18 h"), campo("redes", "Redes", "Ej.: Instagram @aukan3d")));
  const negocioActual = () => Object.fromEntries(["negocio", "direccion", "horario", "redes"].map((k) => [k, $(`#f-mensajes [name=negocio-${k}]`)?.value.trim() || ""]));
  $("#mensajes-lista").replaceChildren(negocio, ...MENSAJES_BASE.map((b) => {
    const m = mensajeGuardado(b.id), previa = el("p", { className: "previa" });
    const editor = el("div", { className: "editor-msj", contentEditable: "true", role: "textbox", ariaMultiLine: "true", ariaLabel: "Mensaje: " + b.nombre, dataset: { id: b.id } }, ...aEditor(m.texto));
    const activo = el("input", { type: "checkbox", name: "activo-" + b.id, checked: m.activo });
    const pintarPrevia = () => {
      previa.textContent = activo.checked ? armarMensaje(deEditor(editor), EJEMPLO_MSJ(b.id), "Lucía", plata, { ...NEGOCIO_BASE, ...negocioActual(), resena: LINK_RESENA })
        : "Desactivado: al cambiar a este paso no se propone mensaje.";
      previa.classList.toggle("apagado", !activo.checked); editor.contentEditable = String(activo.checked);
    };
    previas.push(pintarPrevia);
    editor.addEventListener("input", pintarPrevia); activo.addEventListener("change", pintarPrevia);
    editor.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); document.execCommand("insertLineBreak"); pintarPrevia(); } }); // <br>, no <div>
    editor.addEventListener("paste", (e) => { e.preventDefault(); const t = e.clipboardData.getData("text/plain"); const f = document.createDocumentFragment(); f.append(...aEditor(t)); insertarEnEditor(editor, f); pintarPrevia(); });
    const boton = ([k, n]) => el("button", { type: "button", className: "chip-dato", textContent: "+ " + n,
      onmousedown: (e) => e.preventDefault(), // no sacar el cursor del editor
      onclick: () => { if (!activo.checked) return; insertarEnEditor(editor, etiquetaDato(k)); insertarEnEditor(editor, document.createTextNode(" ")); pintarPrevia(); } });
    return el("article", { className: "caja mensaje" },
      el("div", { className: "mensaje-cabeza" }, el("h2", { textContent: b.nombre }), el("label", { className: "check" }, activo, el("span", { textContent: "Activo" }))),
      editor,
      el("p", { className: "sub chico", textContent: "Tocá un dato para ponerlo donde está el cursor:" }),
      el("div", { className: "etiquetas" }, ...DATOS_MENSAJE.map(boton)),
      el("p", { className: "sub chico", textContent: "Así le llega (pedido de ejemplo):" }), previa,
      el("button", { type: "button", className: "btn sec chico", textContent: "Volver al texto original",
        onclick: () => { editor.replaceChildren(...aEditor(b.texto)); activo.checked = true; pintarPrevia(); } }));
  }));
  previas.forEach((f) => f());
};
// Entregas y envíos: datos públicos para la tienda (los lee /api/tienda). Van en el mismo registro que los datos del negocio.
const CAMPOS_ENVIO = ["agencias", "costo", "plazo"]; // "retiro" (texto libre) lo reemplazó la lista de puntos en V1.67
// Puntos de retiro (V1.67): filas con nombre y "Activo"; se guardan en negocio.puntos y la tienda arma la lista del carrito con los activos.
const filaPunto = (p = { nombre: "", activo: true }) => el("div", { className: "punto-fila" },
  el("input", { name: "punto", maxLength: 80, value: p.nombre, placeholder: "Ej.: Shopping Costa Urbana", ariaLabel: "Nombre del punto de retiro" }),
  el("label", { className: "check" }, el("input", { type: "checkbox", name: "punto-activo", checked: p.activo !== false }), el("span", { textContent: "Activo" })));
const puntosForm = () => [...$("#puntos-lista").children].map((r) => ({ nombre: r.querySelector("[name=punto]").value.trim(), activo: r.querySelector("[name=punto-activo]").checked }))
  .filter((p) => p.nombre);
const puntosGuardados = () => (Array.isArray(negocioGuardado().puntos) ? negocioGuardado().puntos : PUNTOS_RETIRO.map((nombre) => ({ nombre, activo: true })));
$("#punto-nuevo").addEventListener("click", () => { const r = filaPunto(); $("#puntos-lista").append(r); r.querySelector("input").focus(); });
function previaEnvios() {
  const f = $("#f-envios"), t = textosEnvio({ ...Object.fromEntries(CAMPOS_ENVIO.map((k) => [k, f[k].value.trim()])), puntos: puntosActivos(puntosForm()) });
  $("#envios-faq").textContent = t.faq; $("#envios-entrega").textContent = t.entrega; $("#envios-info").textContent = t.info || "(sin datos: no se muestra nada)";
}
PINTAR.envios = () => {
  const f = $("#f-envios"), n = negocioGuardado();
  for (const k of CAMPOS_ENVIO) f[k].value = n[k] || "";
  $("#puntos-lista").replaceChildren(...puntosGuardados().map(filaPunto));
  $("#punto-nuevo").disabled = API && !servidorMensajes;
  f.querySelector("button[type=submit]").disabled = API && !servidorMensajes;
  previaEnvios();
};
$("#f-envios").addEventListener("input", previaEnvios);
$("#f-envios").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target, puntos = puntosForm();
  if (!puntos.some((p) => p.activo)) return avisar("Dejá al menos un punto de retiro activo.");
  const repetido = puntos.find((p, i) => puntos.findIndex((q) => normalizar(q.nombre) === normalizar(p.nombre)) !== i);
  if (repetido) return avisar(`El punto "${repetido.nombre}" está dos veces.`);
  const doc = { ...negocioGuardado(), ...Object.fromEntries(CAMPOS_ENVIO.map((k) => [k, f[k].value.trim()])), puntos: puntos.slice(0, 30) };
  const i = db.mensajes.findIndex((x) => x.id === "negocio");
  if (i < 0) db.mensajes.push(doc); else db.mensajes[i] = doc;
  guardar(); avisar("Guardado. La tienda lo muestra en un minuto.");
});
$("#f-mensajes").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target, texto = (id) => deEditor($(`#f-mensajes .editor-msj[data-id="${id}"]`)).trim();
  const vacio = MENSAJES_BASE.find((b) => f["activo-" + b.id].checked && !texto(b.id));
  if (vacio) return avisar(`Escribí el mensaje de "${vacio.nombre}" o desactivalo.`);
  const poner = (doc) => { const i = db.mensajes.findIndex((x) => x.id === doc.id); if (i < 0) db.mensajes.push(doc); else db.mensajes[i] = doc; };
  for (const b of MENSAJES_BASE) poner({ id: b.id, texto: texto(b.id).slice(0, 1000), activo: f["activo-" + b.id].checked });
  poner({ ...negocioGuardado(), id: "negocio", ...Object.fromEntries(["negocio", "direccion", "horario", "redes"].map((k) => [k, f["negocio-" + k].value.trim()])) });
  guardar(); avisar("Mensajes guardados. Se usan desde el próximo cambio de estado.");
});

PINTAR.usuarios = () => {
  const mes = $("#usuarios-mes").value || mesActual();
  const lista = comisiones(db, mes);
  const total = suma(lista, (u) => u.comision.UYU);
  $("#usuarios-lista").replaceChildren(tabla(["Usuario", "Rol", "Cuenta de acceso", "#Comisión", "#Ventas", "#Vendido", "#A liquidar", ""], lista.map((u) => el("tr", {},
    td(el("b", { textContent: u.nombre })), td(u.rol), td(u.cuenta || el("span", { className: "sub", textContent: "Sin cuenta" })), td(`${u.porcentaje}%`, "num"), td(String(u.cantidad), "num"),
    td(dosMonedas(u.vendido), "num"), td(dosMonedas(u.comision), "num verde"),
    td(el("span", { className: "botones-fila" }, el("button", { type: "button", className: "btn sec chico", textContent: "Detalle", onclick: () => abrirComisiones(u, mes) }),
      el("button", { type: "button", className: "btn sec chico", textContent: "Editar", onclick: () => abrirUsuario(db.usuarios.find((x) => x.id === u.id)) }))))),
  "Todavía no hay usuarios.", "t-usuarios"),
  el("p", { className: "sub", textContent: `Comisiones de ${nombreMes(mes)}: ${plata(total)}. Se calculan solo sobre las ventas entregadas (finalizadas); las que siguen en curso entran cuando se entregan. Los pedidos de la tienda web no llevan comisión.` }));
};
// Detalle venta por venta y CSV (de un vendedor en la ventana, o de todos con el botón de arriba).
const bajarComisiones = (filas, nombre) => (filas.length
  ? bajarArchivo(new Blob([aCsv(comisionesAFilas(db, filas))], { type: "text/csv;charset=utf-8" }), nombre)
  : avisar("No hay ventas entregadas con comisión en ese mes."));
$("#comisiones-csv").addEventListener("click", () => { const mes = $("#usuarios-mes").value || mesActual(); bajarComisiones(detalleComisiones(db, mes), `comisiones-${mes}.csv`); });
function abrirComisiones(u, mes) {
  const filas = detalleComisiones(db, mes, u.id);
  $("#d-comisiones-t").textContent = `Comisiones de ${u.nombre} · ${nombreMes(mes)}`;
  $("#comisiones-cuerpo").replaceChildren(tabla(["Venta", "Fecha", "Cliente", "#Total", "#%", "#Comisión"], filas.map((x) => el("tr", {},
    td(`N° ${x.venta.numero}`), td(fecha(x.venta.fecha)), td(cliente(x.venta.cliente).nombre), td(plata(x.total, x.venta.moneda), "num"),
    td(`${x.pct}%`, "num"), td(plata(x.comision, x.venta.moneda), "num verde"))), "Sin ventas entregadas en ese mes."),
  el("p", { className: "sub", textContent: `Solo ventas entregadas. Total a liquidar: ${dosMonedas(porMoneda(filas, (x) => x.comision, (x) => x.venta.moneda))}` }));
  $("#comisiones-csv-uno").onclick = () => bajarComisiones(filas, `comisiones-${slug(u.nombre)}-${mes}.csv`);
  $("#d-comisiones").showModal();
}
let usuarioEdit = null;
function abrirUsuario(u) {
  usuarioEdit = u;
  const f = $("#f-usuario");
  f.reset(); f.nombre.value = u?.nombre || ""; f.rol.value = u?.rol || "Vendedor"; f.comision.value = u?.comision ?? 10;
  $("#d-usuario-t").textContent = u ? "Editar usuario" : "Nuevo usuario";
  $("#usuario-error").textContent = "";
  opcionesCuenta(u);
  f.pin.placeholder = u?.pin ? "Tiene PIN · escribí otro para cambiarlo" : "4 a 6 números";
  $("#usuario-sin-pin").hidden = !u?.pin;
  $("#d-usuario").showModal();
  // La lista de Accesos solo la trae quien tiene ese permiso; si no, quedan la cuenta propia y la ya ligada.
  if (API && puede("accesos")) llamar("/api/admin/cuentas").then((r) => { cuentas = r.cuentas; if (usuarioEdit === u) opcionesCuenta(u); }).catch(() => {});
}
// V1.42: la cuenta de acceso se elige de una lista (Accesos + la propia). Una cuenta ya ligada a otro vendedor aparece pero no se puede elegir.
function opcionesCuenta(u) {
  const sel = $("#f-usuario").cuenta, actual = u?.cuenta || "", yo = cuentaActual();
  const lista = new Map([[actual, actual], ...cuentas.map((c) => [c.usuario, c.nombre]), [yo.usuario || "", yo.nombre]]);
  lista.delete("");
  const de = (c) => db.usuarios.find((x) => x.cuenta === c && x !== u);
  sel.replaceChildren(el("option", { value: "", textContent: "Sin cuenta (las ventas se asignan a mano)" }),
    ...[...lista].sort(([a], [b]) => a.localeCompare(b)).map(([c, nombre]) => el("option", { value: c, disabled: !!de(c),
      textContent: `${c}${nombre && nombre !== c ? ` · ${nombre}` : ""}${de(c) ? ` (ya es de ${de(c).nombre})` : ""}` })));
  sel.value = actual;
}
$("#nuevo-usuario").addEventListener("click", () => abrirUsuario(null));
$("#f-usuario").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault(); // se cierra a mano: el PIN se guarda con hash (asíncrono)
  const f = e.target, com = +f.comision.value, pin = f.pin.value.trim();
  if (!f.nombre.value.trim()) { $("#usuario-error").textContent = "Poné el nombre."; return; }
  if (!(com >= 0 && com <= 100)) { $("#usuario-error").textContent = "La comisión va de 0 a 100."; return; }
  const cuenta = f.cuenta.value;
  const otro = cuenta && db.usuarios.find((x) => x.cuenta === cuenta && x !== usuarioEdit);
  if (otro) { $("#usuario-error").textContent = `Esa cuenta ya está ligada a ${otro.nombre}.`; return; }
  if (pin && !/^\d{4,6}$/.test(pin)) { $("#usuario-error").textContent = "El PIN va de 4 a 6 números."; return; }
  const u = usuarioEdit || { id: "u" + Date.now().toString(36) };
  const nuevoPin = pin ? await hashPin(u.id, pin) : f.sinPin.checked ? "" : u.pin || "";
  Object.assign(u, { nombre: f.nombre.value.trim(), rol: f.rol.value, comision: com, cuenta, pin: nuevoPin });
  if (!u.pin) delete u.pin;
  $("#d-usuario").close();
  if (!usuarioEdit) db.usuarios.push(u);
  guardar(); PINTAR.usuarios();
  avisar("Usuario guardado.");
});

// --- Base de datos (solo dev) ---
const MB = (b) => (b < 1048576 ? Math.max(1, Math.round(b / 1024)).toLocaleString("es-UY") + " KB" : (b / 1048576).toLocaleString("es-UY", { maximumFractionDigits: 1 }) + " MB");
const NOMBRE_COL = { eventos: "Eventos", tareas: "Tareas", materiales: "Materiales", proveedores: "Proveedores", productos: "Productos", clientes: "Clientes", ventas: "Ventas", gastos: "Gastos", medios: "Medios de pago", usuarios: "Usuarios", cajas: "Cajas de feria" };
PINTAR.base = async () => {
  const caja = $("#base-estado");
  try {
    const r = await llamar("/api/admin/estado");
    const bloque = (titulo, b) => {
      if (!b) return el("div", { className: "caja" }, el("h2", { textContent: titulo }), el("p", { className: "sub", textContent: "No está conectada." }));
      const regs = suma(b.colecciones, (c) => c.n), pct = b.tamano != null ? (b.tamano / r.limite) * 100 : null;
      return el("div", { className: "caja" }, el("h2", { textContent: titulo }),
        el("div", { className: "kpis" },
          kpi("Tamaño", b.tamano != null ? MB(b.tamano) : "—", pct != null ? `${pct.toLocaleString("es-UY", { maximumFractionDigits: 2 })} % de 500 MB` : "", pct > 80 ? "rojo" : pct > 50 ? "ambar" : "verde"),
          kpi("Registros", regs.toLocaleString("es-UY"), `${suma(b.colecciones, (c) => c.borrados)} borrados guardados`),
          kpi("Fotos subidas", String(suma(b.colecciones, (c) => c.fotos)), "Desde el panel")),
        barras([...b.colecciones].sort((a, c) => c.bytes - a.bytes).map((c) => [`${NOMBRE_COL[c.col] || c.col} (${c.n})`, c.bytes, MB(c.bytes)])));
    };
    caja.replaceChildren(correosBrevo(r.correos), el("div", { className: "grilla" }, bloque("Base real", r.real), bloque("Base de pruebas", r.pruebas)),
      el("p", { className: "sub chico", textContent: `Actualizado a las ${new Date().toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit" })}` }));
  } catch (e) { caja.replaceChildren(el("p", { className: "error", textContent: "No pudimos traer el uso de la base. Revisá la conexión." })); }
};
// Plan de Brevo: correos que quedan (el gratis da 300 por día; cada código de la cuenta de la tienda usa uno).
const ERROR_BREVO = { "sin-clave": "Falta la clave de Brevo en el servidor.", permiso: "La clave de Brevo no puede leer el plan: en Brevo, SMTP y API → Claves API, dale permiso de lectura de la cuenta.", brevo: "Brevo no respondió. Probá Actualizar en un rato." };
function correosBrevo(c) {
  const caja = el("div", { className: "caja" }, el("h2", { textContent: "Correos (Brevo)" }));
  if (!c || c.error) return caja.appendChild(el("p", { className: "sub", textContent: ERROR_BREVO[c?.error] || ERROR_BREVO.brevo })), caja;
  const envios = c.planes.filter((x) => x.clase === "sendLimit");
  caja.append(el("div", { className: "kpis" }, ...(envios.length ? envios : c.planes).map((x) => {
    const gratis = x.tipo === "free", pct = gratis ? (x.creditos / 300) * 100 : null;
    return kpi(gratis ? "Quedan hoy" : "Correos que quedan", Number(x.creditos).toLocaleString("es-UY"), gratis ? "de 300 por día (plan gratis)" : x.vence ? `Plan ${x.tipo}, vence ${x.vence.slice(0, 10)}` : `Plan ${x.tipo}`, pct == null ? "" : pct < 20 ? "rojo" : pct < 50 ? "ambar" : "verde");
  })));
  return caja;
}
$("#base-actualizar").addEventListener("click", () => PINTAR.base());

// --- Mercado Pago (admin y dev ven lo mismo: la credencial vive en el servidor, en la base real) ---
const ESTADO_MP = { approved: ["Aprobado", "e3"], pending: ["Pendiente", "e0"], in_process: ["En revisión", "e0"], authorized: ["Autorizado", "e1"],
  rejected: ["Rechazado", "mal"], cancelled: ["Cancelado", "e4"], refunded: ["Devuelto", "e4"], charged_back: ["Contracargo", "mal"] };
const MEDIO_MP = { account_money: "Dinero en cuenta", visa: "Visa", master: "Mastercard", oca: "OCA", debvisa: "Visa débito", debmaster: "Mastercard débito", abitab: "Abitab", redpagos: "Redpagos" };
function pintarMp(r) {
  $("#mp-quitar").hidden = r.origen !== "panel";
  const estado = !r.configurado ? kpi("Estado", "Sin configurar", "Cargá la credencial abajo", "ambar")
    : kpi("Estado", r.conectado ? "Conectado" : "Sin conexión", r.conectado ? "Mercado Pago acepta la credencial" : "Mercado Pago no la acepta: cargala de nuevo", r.conectado ? "verde" : "rojo");
  $("#mp-estado").replaceChildren(el("div", { className: "kpis" }, estado, ...(r.configurado ? [
    kpi("Modo", r.modo === "prueba" ? "Prueba" : "Producción", r.modo === "prueba" ? "Cobros de mentira, para probar" : "Cobros reales", r.modo === "prueba" ? "ambar" : "verde"),
    kpi("Cuenta", r.cuenta ? r.cuenta.nombre || String(r.cuenta.id) : "—", r.cuenta ? `N° ${r.cuenta.id}${r.cuenta.pais ? " · " + r.cuenta.pais : ""}` : "", "largo"),
    kpi("Credencial", "…" + r.final, r.origen === "real" ? "La misma del modo normal (es de prueba)" : r.origen === "panel" ? `Cargada desde el panel${r.actualizado ? " el " + fecha(new Date(r.actualizado).toISOString()) : ""}` : "Cargada en el servidor")] : [])));
  pintarPagosMp(r.pagos || []);
}
// Cada cobro se cruza con su pedido (referencia AUKAN-N°); "Registrar" lo anota como pago con el id de Mercado Pago, una sola vez.
function pintarPagosMp(pagos) {
  const medioMp = db.medios.find((m) => /mercado ?pago/i.test(m.nombre))?.id || "m3";
  const filas = pagos.map((x) => {
    const numero = (x.referencia.match(PRUEBAS ? /^AUKAN-P-(\w+)$/ : /^AUKAN-(\w+)$/) || [])[1], v = numero && venta(numero);
    const [txt, tono] = ESTADO_MP[x.estado] || [x.estado, "e4"];
    let accion = "—";
    if (v && v.pagos.some((p) => p.mp === x.id)) accion = el("span", { className: "sub chico", textContent: "Registrado" });
    else if (v && x.estado === "approved" && x.moneda === v.moneda && saldo(v) > 0)
      accion = el("button", { type: "button", className: "btn sec chico", textContent: `Registrar en N° ${numero}`, onclick: () => {
        registrarPago(v, Math.min(Math.round(x.monto), saldo(v)), medioMp, x.fecha);
        v.pagos.at(-1).mp = x.id;
        guardar(); pintarPagosMp(pagos); avisar(`Pago de Mercado Pago registrado en el pedido N° ${numero}.`);
      } });
    else if (v && x.estado === "approved") accion = el("span", { className: "sub chico", textContent: "El pedido no tiene saldo" });
    return el("tr", {}, td(fecha(x.fecha)), td(numero ? `N° ${numero}${v ? "" : " (no está en esta base)"}` : x.referencia || "Sin pedido"),
      td(plata(x.monto, x.moneda), "num"), td(MEDIO_MP[x.medio] || x.medio || "—"), td(el("span", { className: `pill ${tono}`, textContent: txt, title: x.detalle })), td(accion, "num"));
  });
  $("#mp-pagos").replaceChildren(tabla(["Fecha", "Pedido", "#Monto", "Medio", "Estado", ""], filas, "Todavía no hay cobros en esta cuenta.", "t-mp"));
}
PINTAR.mp = async () => {
  try { pintarMp(await llamar("/api/admin/mp")); }
  catch (e) { if (e.message !== "sesion") $("#mp-estado").replaceChildren(el("p", { className: "error", textContent: "No pudimos consultar Mercado Pago. Revisá la conexión y tocá Actualizar." })); }
};
$("#mp-actualizar").addEventListener("click", () => PINTAR.mp());
const ERROR_MP = { formato: "Eso no parece un Access Token: empieza con TEST- o APP_USR-.", rechazado: "Mercado Pago no aceptó esa credencial. Revisá que sea el Access Token y no la Public Key.",
  produccion: "En Modo pruebas va la credencial de prueba. La de producción cargala en el modo normal." };
$("#f-mp").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, token = f.token.value.trim(), boton = f.querySelector("[type=submit]");
  if (!token) { $("#mp-error").textContent = "Pegá el Access Token."; return; }
  boton.disabled = true; $("#mp-error").textContent = "Probando con Mercado Pago…";
  try { pintarMp(await llamar("/api/admin/mp", { token })); f.reset(); $("#mp-error").textContent = ""; avisar("Credencial guardada: Mercado Pago la aceptó."); }
  catch (err) { $("#mp-error").textContent = ERROR_MP[err.message] || "No se pudo guardar. Probá de nuevo."; }
  finally { boton.disabled = false; }
});
// Quitar pide un segundo toque: sin credencial la tienda deja de ofrecer el pago con Mercado Pago.
let quitarMpT = 0;
$("#mp-quitar").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  if (!quitarMpT) { b.textContent = "Tocá de nuevo para quitarla"; quitarMpT = setTimeout(() => { quitarMpT = 0; b.textContent = "Quitar credencial"; }, 4000); return; }
  clearTimeout(quitarMpT); quitarMpT = 0; b.textContent = "Quitar credencial";
  try { pintarMp(await llamar("/api/admin/mp", { token: "" })); avisar("Credencial quitada."); } catch { avisar("No se pudo quitar. Probá de nuevo."); }
});

// --- Estadísticas ---
// Período del reporte: día, mes, trimestre, semestre, año o entre fechas; las flechas viajan de a un período.
const rep = { tipo: "mes", ancla: hoy() };
const MESES_DE = { mes: 1, trimestre: 3, semestre: 6, anio: 12 };
function rangoReporte() {
  if (rep.tipo === "rango") {
    const d = $("#rep-desde").value || mesActual() + "-01", h = $("#rep-hasta").value || hoy();
    return d <= h ? [d, h] : [h, d];
  }
  if (rep.tipo === "dia") return [rep.ancla, rep.ancla];
  const n = MESES_DE[rep.tipo], [a, m] = rep.ancla.split("-").map(Number);
  const ini = new Date(a, Math.floor((m - 1) / n) * n, 1), fin = new Date(ini.getFullYear(), ini.getMonth() + n, 0);
  return [diaLocal(ini), diaLocal(fin)];
}
function etiquetaReporte([d, h]) {
  const f = (x, o) => new Date(x + "T12:00").toLocaleDateString("es-UY", o);
  const a = d.slice(0, 4), m = +d.slice(5, 7);
  return { dia: f(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), mes: nombreMes(d.slice(0, 7)),
    trimestre: `${Math.ceil(m / 3)}.º trimestre ${a}`, semestre: `${m <= 6 ? "1.er" : "2.º"} semestre ${a}`, anio: a,
    rango: `${fecha(d + "T12:00")} al ${fecha(h + "T12:00")}` }[rep.tipo];
}
function moverReporte(paso) {
  const d = new Date(rep.ancla + "T12:00");
  if (rep.tipo === "dia") d.setDate(d.getDate() + paso); else { d.setDate(1); d.setMonth(d.getMonth() + paso * MESES_DE[rep.tipo]); }
  rep.ancla = diaLocal(d); PINTAR.reportes();
}
$("#rep-tipo").addEventListener("input", (e) => {
  rep.tipo = e.target.value;
  if (rep.tipo === "rango" && !$("#rep-desde").value) [$("#rep-desde").value, $("#rep-hasta").value] = [mesActual() + "-01", hoy()];
  PINTAR.reportes();
});
$("#rep-ant").addEventListener("click", () => moverReporte(-1));
$("#rep-sig").addEventListener("click", () => moverReporte(1));
$("#rep-hoy").addEventListener("click", () => { rep.ancla = hoy(); PINTAR.reportes(); });
for (const id of ["#rep-desde", "#rep-hasta"]) $(id).addEventListener("input", () => PINTAR.reportes());
// --- Visitas de la tienda: se piden al servidor solo con la pestaña abierta, y se recuerdan un minuto para no pedirlas en cada repintado.
let visitasCache = { clave: "", hora: 0, filas: [] };
async function pintarVisitas(desde, hasta, ventas) {
  if ($("#rep-visitas").hidden) return;
  const nota = $("#visitas-nota"), clave = desde + "|" + hasta;
  if (!API) {
    nota.textContent = "Las visitas se cuentan en la tienda publicada, con el servidor. En esta vista previa no hay datos.";
    for (const id of ["#kpis-visitas", "#visitas-serie", "#visitas-origen", "#visitas-disp", "#visitas-productos"]) $(id).replaceChildren();
    return;
  }
  if (visitasCache.clave !== clave || Date.now() - visitasCache.hora > 60_000) {
    nota.textContent = "Cargando las visitas…";
    try { visitasCache = { clave, hora: Date.now(), filas: (await llamar(`/api/admin/visitas?desde=${desde}&hasta=${hasta}`)).filas }; }
    catch { nota.textContent = "No pudimos traer las visitas. Probá de nuevo en un rato."; return; }
    if (rangoReporte().join("|") !== clave) return; // cambiaron el período mientras cargaba
  }
  nota.textContent = "";
  const v = resumenVisitas(visitasCache.filas, db.productos), web = ventas.filter((x) => x.origen === "web").length;
  $("#kpis-visitas").replaceChildren(kpi("Visitas", String(v.visitas), "En el período"), kpi("Productos vistos", String(v.vistos), v.visitas ? `${String(Math.round((v.vistos / v.visitas) * 10) / 10).replace(".", ",")} por visita` : "Veces que abrieron uno"),
    kpi("Pedidos web", String(web), "Hechos en la tienda", "verde"), v.visitas >= web && v.visitas ? kpi("Conversión", `${String(Math.round((web / v.visitas) * 1000) / 10).replace(".", ",")} %`, "Visitas que terminaron en pedido")
      : kpi("Conversión", "—", v.visitas ? "Hay más pedidos que visitas contadas (empezaron a contarse en V0.93)" : "Sin visitas contadas"));
  const dias = (new Date(hasta) - new Date(desde)) / 864e5 + 1, porMes = dias > 62, serie = {};
  for (let t = new Date(desde + "T12:00"); diaLocal(t) <= hasta; t.setDate(t.getDate() + 1)) serie[porMes ? diaLocal(t).slice(0, 7) : diaLocal(t)] = 0;
  for (const [d, n] of Object.entries(v.porDia)) { const k = porMes ? d.slice(0, 7) : d; if (k in serie) serie[k] += n; }
  $("#visitas-serie-t").textContent = porMes ? "Visitas por mes" : "Visitas por día";
  const nombre = (k) => (porMes ? nombreMes(k) : new Date(k + "T12:00").toLocaleDateString("es-UY", { weekday: "short", day: "numeric", month: "numeric" }));
  $("#visitas-serie").replaceChildren(v.visitas ? barras(Object.entries(serie).slice(-62).map(([k, n]) => [nombre(k), n, n ? plural(n, "visita") : "—"])) : el("p", { className: "vacio", textContent: "Todavía no hay visitas en este período." }));
  const barrasN = (o, palabra) => barras(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n, `${plural(n, palabra)} · ${Math.round((n / (v.visitas || 1)) * 100)} %`]));
  $("#visitas-origen").replaceChildren(barrasN(v.origen, "visita"));
  $("#visitas-disp").replaceChildren(barrasN(v.disp, "visita"));
  const vendidos = (id) => ventas.reduce((t, x) => t + x.items.filter((i) => String(i.id) === id).reduce((s, i) => s + i.cant, 0), 0);
  $("#visitas-productos").replaceChildren(tabla(["Producto", "#Vistas", "#Vendidos"], v.productos.map((x) => el("tr", {}, td(x.nombre), td(String(x.n), "num"), td(String(vendidos(x.id)), "num"))),
    "Todavía nadie abrió un producto en este período."));
}
PINTAR.reportes = () => {
  const [desde, hasta] = rangoReporte(), r = resumenRango(db, desde, hasta);
  pintarVisitas(desde, hasta, r.ventas);
  const rango = rep.tipo === "rango";
  $("#rep-nav").classList.toggle("solo-etiqueta", rango);
  $("#rep-rango").hidden = !rango;
  $("#rep-etiqueta").textContent = etiquetaReporte([desde, hasta]);
  $("#rep-sig").disabled = !rango && hasta >= hoy();
  const usd = r.cobrado.USD || r.gastado.USD;
  $("#kpis-reporte").replaceChildren(
    kpi("Vendido", plata(r.vendido.UYU), r.vendido.USD ? plata(r.vendido.USD, "USD") : plural(r.ventas.length, "venta")),
    kpi("Cobrado", plata(r.cobrado.UYU), r.cobrado.USD ? plata(r.cobrado.USD, "USD") : "Pesos", "verde"),
    kpi("Gastos", plata(r.gastado.UYU), r.gastado.USD ? plata(r.gastado.USD, "USD") : plural(r.gastos.length, "gasto"), "rojo"),
    kpi("Resultado", plata(r.resultado.UYU), usd ? `${plata(r.resultado.USD, "USD")} en dólares` : "Cobrado menos gastos", r.resultado.UYU >= 0 ? "verde" : "rojo"));
  // Un día: la lista de sus ventas. Hasta 2 meses: por día. Más largo: por mes.
  const dias = (new Date(hasta) - new Date(desde)) / 864e5 + 1;
  if (dias === 1) {
    $("#serie-t").textContent = "Ventas del día"; $("#serie-sub").textContent = plural(r.ventas.length, "venta");
    $("#rep-serie").replaceChildren(tabla(CAB_VENTAS, r.ventas.map((v) => filaVenta(v)), "No hubo ventas este día.", "t-ventas"));
  } else {
    const porMes = dias > 62, serie = serieVentas(r.ventas, desde, hasta, porMes ? 7 : 10);
    $("#serie-t").textContent = porMes ? "Ventas por mes" : "Ventas por día"; $("#serie-sub").textContent = "Pesos vendidos";
    const nombre = (k) => (porMes ? nombreMes(k) : new Date(k + "T12:00").toLocaleDateString("es-UY", { weekday: "short", day: "numeric", month: "numeric" }));
    $("#rep-serie").replaceChildren(barras(serie.map(([k, n]) => [nombre(k), n, n ? plata(n) : "—"])));
  }
  const top = masVendidos(r.ventas);
  $("#mas-vendidos").replaceChildren(tabla(["Producto", "#Cant.", "#Pesos"], top.map((x) => el("tr", {}, td(x.nombre), td(String(x.cant), "num"), td(plata(x.pesos), "num"))),
    "Sin ventas en el período."));
  const sumar = (lista, clave, valor) => { const o = {}; for (const x of lista) { const k = clave(x); if (k != null) o[k] = (o[k] || 0) + valor(x); } return o; };
  const barrasDe = (o) => barras(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n, plata(n)]));
  const pesos = r.ventas.filter((v) => v.moneda === "UYU");
  const cuantas = sumar(r.ventas, tipoVenta, () => 1);
  // Por tipo: la barra es en pesos, pero un tipo con solo ventas en dólares igual aparece.
  const enPesos = sumar(pesos, tipoVenta, totalVenta);
  const enUsd = sumar(r.ventas.filter((v) => v.moneda === "USD"), tipoVenta, totalVenta);
  $("#por-origen").replaceChildren(barras(Object.keys(cuantas).map((k) => [k, enPesos[k] || 0]).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => [k, n, [n || !enUsd[k] ? plata(n) : "", enUsd[k] ? plata(enUsd[k], "USD") : "", plural(cuantas[k], "venta")].filter(Boolean).join(" · ")])));
  $("#por-medio").replaceChildren(barrasDe(sumar(r.pagos.filter((p) => p.moneda === "UYU"), (p) => medio(p.medio), (p) => p.monto)));
  const porCat = {};
  for (const v of pesos) for (const i of v.items) { if (i.id === DESCUENTO) continue; const c = db.productos.find((p) => p.id === i.id)?.categoria || "Otros"; porCat[c] = (porCat[c] || 0) + i.precio * i.cant; }
  $("#por-cat").replaceChildren(barrasDe(porCat));
  const mg = margenes(r.ventas, db.productos), t = mg.total;
  $("#kpis-margen").replaceChildren(kpi("Vendido con costo", plata(t.vendido), t.sinCosto ? `${plata(t.sinCosto)} sin costo cargado` : "Pesos"),
    kpi("Costo", plata(t.costo), "De lo vendido", "rojo"), kpi("Ganancia", plata(t.ganancia), "Vendido menos costo", t.ganancia >= 0 ? "verde" : "rojo"),
    kpi("Margen", t.costo ? `${Math.round((t.ganancia / t.costo) * 100)} %` : "—", t.vendido ? `${Math.round((t.ganancia / t.vendido) * 100)} % del precio` : "Sobre el costo"));
  $("#margenes").replaceChildren(tabla(["Producto", "#Cant.", "#Vendido", "#Costo", "#Ganancia", "#% s/costo"], mg.filas.map((x) => el("tr", {},
    td(x.nombre), td(String(x.cant), "num"), td(plata(x.vendido), "num"), td(x.sinCosto ? "Sin costo" : plata(x.costo), "num"),
    td(x.ganancia == null ? "—" : plata(x.ganancia), "num"), td(x.ganancia == null || !x.costo ? "—" : `${Math.round((x.ganancia / x.costo) * 100)} %`, "num"))),
  "Sin ventas en pesos en el período."));
  const porConcepto = {};
  for (const g of r.gastos.filter((g) => g.moneda === "UYU")) porConcepto[g.concepto] = (porConcepto[g.concepto] || 0) + g.monto;
  const mayor = Object.entries(porConcepto).sort((a, b) => b[1] - a[1])[0];
  $("#kpis-gastos").replaceChildren(kpi("Gastos", plata(r.gastado.UYU), r.gastado.USD ? plata(r.gastado.USD, "USD") : plural(r.gastos.length, "gasto"), "rojo"),
    kpi("Mayor gasto", mayor ? plata(mayor[1]) : "—", mayor ? mayor[0] : "Sin gastos"),
    kpi("Ganancia de productos", plata(t.ganancia), "Del período, con costo cargado"), kpi("Después de gastos", plata(t.ganancia - r.gastado.UYU), "Ganancia menos gastos", t.ganancia - r.gastado.UYU >= 0 ? "verde" : "rojo"));
  const rr = resumenResenas((db.resenas || []).filter((x) => diaDe(x.fecha) >= desde && diaDe(x.fecha) <= hasta));
  $("#kpis-resenas").replaceChildren(kpi("Promedio", rr.cantidad ? `${String(rr.promedio).replace(".", ",")} ★` : "—", rr.cantidad ? "de 5 estrellas" : "Sin reseñas en el período"),
    kpi("Reseñas", String(rr.cantidad), "En el período"), kpi("5 estrellas", rr.cantidad ? `${Math.round((rr.por[0][1] / rr.cantidad) * 100)} %` : "—", "De las reseñas", "verde"),
    kpi("3 o menos", String(rr.por.slice(2).reduce((t, x) => t + x[1], 0)), "Para revisar", rr.por.slice(2).some((x) => x[1]) ? "rojo" : ""));
  $("#resenas-dist").replaceChildren(barras(rr.cantidad ? rr.por.map(([n, c]) => [estrellasTxt(n), c, plural(c, "reseña")]) : []));
  $("#resenas-lista").replaceChildren(...(rr.lista.length ? rr.lista.map((x) => tarjetaResena(x, true)) : [el("p", { className: "vacio", textContent: "Todavía no hay reseñas en este período." })]));
  const porProv = {};
  for (const g of r.gastos.filter((g) => g.moneda === "UYU")) porProv[g.proveedor || "Sin proveedor"] = (porProv[g.proveedor || "Sin proveedor"] || 0) + g.monto;
  $("#gastos-concepto").replaceChildren(barrasDe(porConcepto));
  $("#gastos-proveedor").replaceChildren(barrasDe(porProv));
};

// --- Gastos (V1.48): se cargan y se ven acá; Estadísticas solo muestra los números. El gasto guarda el nombre del proveedor. ---
const opcion = (value, textContent) => el("option", { value, textContent });
function filtroGastos() {
  const mes = $("#gastos-mes").value, prov = $("#gastos-prov").value;
  return db.gastos.filter((g) => (!mes || mesDe(g.fecha) === mes) && (!prov || (g.proveedor || "-") === prov)).sort((a, b) => b.fecha.localeCompare(a.fecha));
}
PINTAR.gastos = () => {
  const sel = (s, ops) => { const v = s.value; s.replaceChildren(...ops); s.value = [...s.options].some((o) => o.value === v) ? v : ""; };
  sel($("#gastos-mes"), [opcion("", "Todos los meses"), ...[...new Set(db.gastos.map((g) => mesDe(g.fecha)))].sort().reverse().map((m) => opcion(m, nombreMes(m)))]);
  sel($("#gastos-prov"), [opcion("", "Todos los proveedores"), ...[...new Set(db.gastos.map((g) => g.proveedor).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")).map((p) => opcion(p, p)),
    ...(db.gastos.some((g) => !g.proveedor) ? [opcion("-", "Sin proveedor")] : [])]);
  const lista = filtroGastos(), tot = porMoneda(lista, (g) => g.monto);
  $("#gastos-total").textContent = lista.length ? `${plural(lista.length, "gasto")} · ${plata(tot.UYU)}${tot.USD ? ` y ${plata(tot.USD, "USD")}` : ""}` : "";
  $("#gastos-lista").replaceChildren(tabla(["Fecha", "Concepto", "Proveedor", "#Cantidad", "#Monto", ""], lista.map((g) => el("tr", {},
    td(fecha(g.fecha + "T12:00")), td(el("span", {}, g.concepto, el("small", { className: "fecha-movil", textContent: [fecha(g.fecha + "T12:00"), g.proveedor].filter(Boolean).join(" · ") }),
      el("small", { className: "fecha-movil", textContent: [g.cantidad ? cantidadGasto(g).join(" ") : "", plata(g.monto, g.moneda)].filter(Boolean).join(" · ") }),
      materialDeGasto(g) ? el("small", { textContent: `Suma stock a ${materialDeGasto(g).nombre}` }) : "")), td(g.proveedor || "—"),
    td(g.cantidad ? cantidadGasto(g).join(" ") : "—", "num"), td(plata(g.monto, g.moneda), "num"),
    td(el("span", { className: "acciones" }, el("button", { type: "button", className: "btn sec chico", textContent: "Editar", ariaLabel: `Editar gasto ${g.concepto}`, onclick: () => abrirGasto(g) }),
      el("button", { type: "button", className: "btn sec chico peligro", textContent: "Borrar", ariaLabel: `Borrar gasto ${g.concepto}`, onclick: () => confirmar(`¿Borrar el gasto "${g.concepto}"?`, `${plata(g.monto, g.moneda)} del ${fecha(g.fecha + "T12:00")}. Si te arrepentís, tocá Deshacer en el aviso.`, "Borrar", () => borrarGasto(g)) })), "num"))),
  db.gastos.length ? "No hay gastos con ese filtro." : "Todavía no hay gastos. Cargá el primero con \"+ Registrar gasto\".", "t-gastos"));
};
for (const s of ["#gastos-mes", "#gastos-prov"]) $(s).addEventListener("input", () => PINTAR.gastos());
// V2.01: la cantidad va en columna propia (lista y Excel). Gastos sin material quedan vacíos; si el material se borró, va sin unidad.
const cantidadGasto = (g) => { const m = materialDeGasto(g), n = +g.cantidad || 0; return [n.toLocaleString("es-UY", { maximumFractionDigits: 2 }), m ? (m.unidad === "unidad" ? (n === 1 ? "unidad" : "unidades") : m.unidad) : ""]; };
$("#gastos-excel").addEventListener("click", () => bajarArchivo(crearXlsx([["Fecha", "Concepto", "Proveedor", "Cantidad", "Unidad", "Monto", "Moneda"],
  ...filtroGastos().map((g) => [g.fecha, g.concepto, g.proveedor || "", g.cantidad || "", g.cantidad ? cantidadGasto(g)[1] : "", g.monto, g.moneda])], { hoja: "Gastos", anchos: [12, 30, 24, 10, 10, 12, 8] }), `gastos-aukan3d-${hoy()}.xlsx`));
// V1.54: un gasto puede sumar stock a un material (ej. 5 kg de PLA negro). Editarlo o borrarlo corrige ese stock. Mueve materiales: pide Productos.
const materialDeGasto = (g) => g?.material && db.materiales.find((m) => m.id === g.material);
function stockGasto(g, signo) {
  const m = materialDeGasto(g);
  if (m && puede("productos")) m.stock = Math.max(0, Math.round(((+m.stock || 0) + signo * (g.cantidad || 0)) * 100) / 100);
}
function borrarGasto(g) {
  const i = db.gastos.indexOf(g);
  db.gastos.splice(i, 1); stockGasto(g, -1); guardar(); PINTAR.gastos();
  avisar(`Borramos "${g.concepto}".${materialDeGasto(g) && puede("productos") ? ` Restamos ${cantidad(g.cantidad, materialDeGasto(g).unidad)} de ${materialDeGasto(g).nombre}.` : ""}`, () => { db.gastos.splice(i, 0, g); stockGasto(g, 1); });
}
let gastoEdit = null;
function abrirGasto(g) {
  gastoEdit = g;
  const f = $("#f-gasto"); f.reset();
  const provs = nombresProveedores();
  if (g?.proveedor && !provs.includes(g.proveedor)) provs.push(g.proveedor); // uno descatalogado sigue en su gasto
  f.proveedor.replaceChildren(opcion("", "Sin proveedor"), ...provs.map((p) => opcion(p, p)));
  $("#gasto-mat").hidden = $("#gasto-cant").hidden = !puede("productos");
  materialesGasto(g?.material);
  for (const k of ["concepto", "fecha", "monto", "moneda", "proveedor", "cantidad"]) f[k].value = g?.[k] ?? "";
  if (!g) { f.fecha.value = hoy(); f.moneda.value = "UYU"; }
  $("#d-gasto-t").textContent = g ? "Editar gasto" : "Registrar gasto";
  $("#gasto-error").textContent = "";
  $("#d-gasto").showModal();
}
// Lista de materiales del gasto (y como sugerencias de Concepto). "+ Material nuevo" abre la ficha de material encima y vuelve con él elegido.
function materialesGasto(elegido) {
  const f = $("#f-gasto"), mats = db.materiales.filter((m) => vivo(m) || m.id === elegido).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  f.material.replaceChildren(opcion("", "No suma stock"), ...mats.map((m) => opcion(m.id, m.nombre)), opcion("nuevo", "+ Material nuevo…"));
  f.material.value = elegido || "";
  $("#lista-gastos").replaceChildren(...[...new Set([...mats.map((m) => m.nombre), ...db.gastos.map((g) => g.concepto), "Filamento PLA", "Filamento PETG", "Luz", "Envíos", "Stand en feria", "Repuestos impresora"])].map((c) => el("option", { value: c })));
  unidadGasto();
}
function unidadGasto() {
  const m = db.materiales.find((x) => x.id === $("#f-gasto").material.value);
  $("#gasto-unidad").textContent = m ? ` (${m.unidad === "unidad" ? "unidades" : m.unidad})` : "";
  $("#gasto-cant").hidden = $("#gasto-mat").hidden || !m;
}
$("#f-gasto").material.addEventListener("input", (e) => {
  const f = $("#f-gasto"), m = db.materiales.find((x) => x.id === e.target.value);
  if (e.target.value === "nuevo") return abrirMaterial(null);
  if (m && !f.concepto.value.trim()) f.concepto.value = m.nombre;
  if (m?.proveedor && !f.proveedor.value && [...f.proveedor.options].some((o) => o.value === m.proveedor)) f.proveedor.value = m.proveedor;
  unidadGasto();
});
$("#d-material").addEventListener("close", () => { if ($("#d-gasto").open && $("#f-gasto").material.value === "nuevo") materialesGasto(""); });
$("#nuevo-gasto").addEventListener("click", () => abrirGasto(null));
$("#f-gasto").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, monto = Math.round(+f.monto.value);
  if (!f.concepto.value.trim() || !f.fecha.value || !(monto > 0)) { e.preventDefault(); $("#gasto-error").textContent = "Completá concepto, fecha y un monto mayor a 0."; return; }
  const conMat = !$("#gasto-mat").hidden && f.material.value !== "nuevo", cant = Math.round(Math.max(+f.cantidad.value || 0, 0) * 100) / 100;
  if (conMat && f.material.value && !(cant > 0)) { e.preventDefault(); $("#gasto-error").textContent = "Poné cuánto material compraste (o elegí \"No suma stock\")."; return; }
  const g = gastoEdit || { id: "g" + Date.now().toString(36) };
  if (conMat) stockGasto(g, -1); // al editar, primero se saca lo que había sumado
  Object.assign(g, { concepto: f.concepto.value.trim(), fecha: f.fecha.value, monto, moneda: f.moneda.value, proveedor: f.proveedor.value });
  if (!g.proveedor) delete g.proveedor;
  if (conMat) {
    if (f.material.value) Object.assign(g, { material: f.material.value, cantidad: cant }); else { delete g.material; delete g.cantidad; }
    stockGasto(g, 1);
  }
  if (!gastoEdit) db.gastos.push(g);
  guardar(); PINTAR.gastos();
  const m = conMat && materialDeGasto(g);
  avisar((gastoEdit ? "Gasto guardado." : "Gasto registrado.") + (m ? ` ${m.nombre} queda con ${cantidad(m.stock, m.unidad)}.` : ""));
});

$("#reiniciar").addEventListener("click", () => {
  db = datosEjemplo(catalogoDesdeCsv(window.PRODUCTOS_CSV));
  guardar(); repintar();
  avisar("Volvimos a los datos de ejemplo.");
});

// --- Accesos: cuentas para entrar al panel (las crea quien tiene el permiso "accesos") ---
const NOMBRE_PERMISO = { ventas: "Ventas y pedidos", feria: "Modo feria", pendientes: "Cuentas pendientes", clientes: "Clientes", productos: "Productos y stock",
  reportes: "Estadísticas", usuarios: "Usuarios y comisiones", medios: "Medios de pago", mensajes: "Mensajes y envíos", reparto: "Reparto (su ruta)", mp: "Mercado Pago", accesos: "Accesos al panel", base: "Base de datos" };
// Plantilla para quienes prueban la app y dan feedback: todo el día a día, sin Mercado Pago, Base de datos ni Accesos, y solo en la base de pruebas.
const PROBADOR = ["ventas", "feria", "pendientes", "clientes", "productos", "reportes", "usuarios", "medios", "mensajes"];
const ENTORNO_TXT = { pruebas: "Solo pruebas", real: "Solo real", ambos: "Real y pruebas" };
const ERROR_CUENTA = { usuario: "El usuario va en minúsculas, sin espacios, de 3 a 30 letras o números.", reservado: "Ese usuario está reservado.",
  existe: "Ya hay una cuenta con ese usuario.", nombre: "Falta el nombre.", email: "Revisá el correo.", permiso: "No podés dar la base real si no entrás a ella, ni editar una cuenta con más permisos que la tuya." };
let cuentas = [], cuentaEdit = null;
PINTAR.accesos = async () => {
  try { cuentas = (await llamar("/api/admin/cuentas")).cuentas; } catch (e) { if (e.message !== "sesion") $("#accesos-lista").replaceChildren(el("p", { className: "vacio", textContent: "No pudimos traer las cuentas." })); return; }
  $("#accesos-lista").replaceChildren(tabla(["Usuario", "Nombre", "Base", "Permisos", "Estado", ""], cuentas.map((c) => el("tr", {},
    td(el("b", { textContent: c.usuario })), td(el("span", {}, c.nombre, c.email ? el("small", { textContent: c.email }) : "")), td(ENTORNO_TXT[c.entorno] || c.entorno),
    td(c.permisos.length === PROBADOR.length && PROBADOR.every((x) => c.permisos.includes(x)) ? "Probador" : `${c.permisos.length} secciones`),
    td(el("span", { className: "pill " + (c.activo ? "e1" : "e4"), textContent: !c.activo ? "Desactivada" : c.cambiarClave ? "Clave temporal" : "Activa" })),
    td(el("span", { className: "acciones" },
      el("button", { type: "button", className: "btn sec chico", textContent: "Editar", onclick: () => abrirCuenta(c) }),
      c.activo ? el("button", { type: "button", className: "btn sec chico", textContent: "Reiniciar clave", onclick: (e) => reiniciarClave(c, e.currentTarget) })
        : el("button", { type: "button", className: "btn sec chico peligro", textContent: "Borrar", onclick: (e) => borrarCuenta(c, e.currentTarget) })), "num"))),
  "Todavía no hay cuentas. Las fijas (administrador y dev) no aparecen acá.", "t-accesos"));
};
function abrirCuenta(c = null, plantilla = false) {
  cuentaEdit = c;
  const f = $("#f-cuenta"), mias = cuentaActual().permisos;
  f.reset();
  $("#d-cuenta-t").textContent = c ? `Cuenta ${c.usuario}` : plantilla ? "Nuevo probador" : "Nueva cuenta";
  f.usuario.value = c?.usuario || ""; f.usuario.readOnly = !!c;
  f.nombre.value = c?.nombre || ""; f.email.value = c?.email || "";
  f.entorno.value = c?.entorno || (plantilla ? "pruebas" : "real");
  f.activo.checked = c ? c.activo : true;
  const marcados = c ? c.permisos : plantilla ? PROBADOR : PROBADOR;
  $("#cuenta-permisos").replaceChildren(...TODOS.map((x) => el("label", { className: "check", title: mias.includes(x) ? "" : "Tu cuenta no tiene este permiso, así que no lo podés dar." },
    el("input", { type: "checkbox", name: "permisos", value: x, checked: marcados.includes(x), disabled: !mias.includes(x) }), NOMBRE_PERMISO[x])));
  $("#cuenta-error").textContent = "";
  $("#d-cuenta").showModal();
}
$("#nueva-cuenta").addEventListener("click", () => abrirCuenta());
$("#nuevo-probador").addEventListener("click", () => abrirCuenta(null, true));
$("#f-cuenta").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault();
  const f = e.target, boton = e.submitter;
  const body = { nueva: !cuentaEdit, usuario: f.usuario.value.trim().toLowerCase(), nombre: f.nombre.value.trim(), email: f.email.value.trim(), entorno: f.entorno.value,
    activo: f.activo.checked, permisos: [...f.querySelectorAll("[name=permisos]:checked")].map((x) => x.value) };
  boton.disabled = true;
  try {
    const r = await llamar("/api/admin/cuentas", body);
    $("#d-cuenta").close();
    if (r.clave) mostrarClave(r.cuenta.usuario, r.clave);
    else avisar("Cuenta guardada.");
    PINTAR.accesos();
  } catch (err) { if (err.message !== "sesion") $("#cuenta-error").textContent = ERROR_CUENTA[err.message] || "No pudimos guardar. Probá de nuevo."; }
  finally { boton.disabled = false; }
});
async function reiniciarClave(c, boton) {
  if (boton.dataset.confirmar !== "1") { boton.dataset.confirmar = "1"; boton.textContent = "¿Seguro? Tocá de nuevo"; setTimeout(() => { boton.dataset.confirmar = ""; boton.textContent = "Reiniciar clave"; }, 4000); return; }
  boton.disabled = true;
  try { const r = await llamar("/api/admin/cuentas/clave", { usuario: c.usuario }); mostrarClave(c.usuario, r.clave); PINTAR.accesos(); }
  catch (err) { if (err.message !== "sesion") avisar(err.message === "permiso" ? "No podés reiniciar la clave de una cuenta con más permisos que la tuya." : "No pudimos reiniciar la clave."); boton.disabled = false; }
}
// Borrar: solo cuentas desactivadas, con dos toques.
async function borrarCuenta(c, boton) {
  if (boton.dataset.confirmar !== "1") { boton.dataset.confirmar = "1"; boton.textContent = "¿Borrar? Tocá de nuevo"; setTimeout(() => { boton.dataset.confirmar = ""; boton.textContent = "Borrar"; }, 4000); return; }
  boton.disabled = true;
  try { await llamar("/api/admin/cuentas/borrar", { usuario: c.usuario }); avisar(`Borramos la cuenta ${c.usuario}.`); PINTAR.accesos(); }
  catch (err) { if (err.message !== "sesion") avisar(err.message === "permiso" ? "No podés borrar una cuenta con más permisos que la tuya." : "No pudimos borrar la cuenta."); boton.disabled = false; }
}
// La contraseña temporal se ve una sola vez: el servidor guarda solo su hash.
function mostrarClave(usuario, clave) {
  $("#clave-usuario").textContent = usuario;
  $("#clave-temporal").textContent = clave;
  $("#clave-copiar").textContent = "Copiar usuario y contraseña";
  $("#d-clave").showModal();
}
$("#clave-copiar").addEventListener("click", async (e) => {
  const t = `Panel Aukan3D: ${location.origin}${location.pathname}\nUsuario: ${$("#clave-usuario").textContent}\nContraseña temporal: ${$("#clave-temporal").textContent}\n(al entrar te pide cambiarla)`;
  try { await navigator.clipboard.writeText(t); e.currentTarget.textContent = "Copiado"; } catch { e.currentTarget.textContent = "Copialo a mano"; }
});
$("#d-clave").addEventListener("close", () => { $("#clave-temporal").textContent = ""; });
// Cambio de la clave propia (obligatorio después de una clave temporal).
$("#f-mi-clave").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.nueva.value !== f.nueva2.value) { $("#mi-clave-error").textContent = "Las dos contraseñas nuevas no coinciden."; return; }
  if (f.nueva.value.length < 10) { $("#mi-clave-error").textContent = "La contraseña nueva tiene que tener al menos 10 caracteres."; return; }
  try {
    const r = await llamar("/api/admin/mi-clave", { actual: f.actual.value, nueva: f.nueva.value });
    const c = cuentaActual(); c.cambiarClave = false;
    // Cambiar la clave cierra las otras sesiones de la cuenta: esta sigue con el pase nuevo que manda el servidor.
    try { sessionStorage.setItem(CUENTA, JSON.stringify(c)); if (r.token) sessionStorage.setItem(SESION, r.token); } catch { /* sin almacenamiento */ }
    f.reset(); $("#d-mi-clave").close(); avisar("Listo, cambiaste tu contraseña. Las otras sesiones de tu cuenta se cerraron.");
    try { await traerServidor(); repintar(); } catch { /* reintenta en la próxima vuelta */ }
  } catch (err) { if (err.message !== "sesion") $("#mi-clave-error").textContent = err.message === "actual" ? "La contraseña actual no es correcta." : "No pudimos cambiarla. Probá de nuevo."; }
});
$("#d-mi-clave").addEventListener("cancel", (e) => { if (cuentaActual().cambiarClave) e.preventDefault(); }); // no se puede saltear

// Misma versión que la tienda (config.js), para saber qué está publicado.
for (const e of document.querySelectorAll("[data-version]")) e.textContent = window.AUKAN_CONFIG?.version || "";
if (API) {
  for (const e of document.querySelectorAll("[data-demo]")) e.hidden = true;
  $("#user-sub").textContent = PRUEBAS ? "Base de PRUEBAS" : "Conectado a la base de datos";
  document.documentElement.classList.toggle("pruebas", PRUEBAS);
  $("#banda-pruebas").hidden = !PRUEBAS;
  for (const b of document.querySelectorAll("[data-entorno]")) {
    b.textContent = PRUEBAS ? "Volver a producción" : "Pasar a pruebas";
    b.addEventListener("click", () => cambiarEntorno(!PRUEBAS));
  }
  if (conSesion()) traerServidor().then(mostrarApp, (e) => { if (e.message !== "sesion") cerrarSesion("No pudimos traer los datos. Revisá la conexión y probá de nuevo."); });
  else mostrarApp();
} else {
  if (traerPedidosWeb()) guardar();
  mostrarApp();
}
$("#d-detalle").addEventListener("close", () => { recienCambiado = null; });
