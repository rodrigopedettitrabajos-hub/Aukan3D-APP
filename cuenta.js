// Panel de cuenta (vista previa sin servidor).
// Datos y pedidos: ver leerPerfil/guardarPedido en catalogo.js.

function pintarCuenta() {
  const p = leerPerfil();
  const activo = !!p?.activo;
  $("#ver-cuenta").textContent = activo ? `Hola, ${p.nombre.split(" ")[0]}` : "Mi cuenta";
  pintarAvisos();
  $("#cuenta-forms").hidden = activo;
  $("#invita-cuenta").hidden = activo || invitaCerrada();
  if (activo) {
    const fd = $("#form-datos");
    for (const k of ["nombre", "whatsapp", "email", "departamento", "ciudad", "direccion"]) fd[k].value = p[k] || "";
    elegirBarrios(p.barrio);
    pintarPedidos();
  }
  // Completa el formulario del pedido con los datos de la cuenta.
  const f = $("#checkout");
  for (const k of ["nombre", "whatsapp", "email"]) if (activo && !f[k].value) f[k].value = p[k];
}

// Franja "Creá tu cuenta": si la cierran, vuelve a aparecer a la semana.
const INVITA = "aukan_invita_cerrada";
const invitaCerrada = () => { try { return Date.now() - (+localStorage.getItem(INVITA) || 0) < 7 * 86400_000; } catch { return false; } };
$("#invita-cerrar").addEventListener("click", () => { try { localStorage.setItem(INVITA, String(Date.now())); } catch { /* sin almacenamiento */ } $("#invita-cuenta").hidden = true; });
$("#invita-crear").addEventListener("click", () => { elegirTab(true); $("#cuenta").showModal(); });

// Ventanita de la cuenta: pestañas Ingresar / Crear cuenta, y los pasos "Olvidé mi contraseña" y "Código" (sin pestañas).
const FORMS_CUENTA = ["form-ingreso", "form-registro", "form-olvide", "form-codigo"];
function mostrarForm(id) {
  for (const f of FORMS_CUENTA) $("#" + f).hidden = f !== id;
  $("#cuenta-tabs").hidden = !["form-ingreso", "form-registro"].includes(id);
  $("#tab-registro").ariaSelected = String(id === "form-registro");
  $("#tab-ingreso").ariaSelected = String(id === "form-ingreso");
  for (const f of FORMS_CUENTA) $("#" + f).querySelector(".error").textContent = "";
}
const elegirTab = (registro) => mostrarForm(registro ? "form-registro" : "form-ingreso");

const ESTADOS = ["Recibido", "Seña pagada", "En impresión", "Listo para entregar", "Entregado"];
// Pagos que registró Aukan3D (llegan del servidor). Sin servidor no hay datos y no se muestra nada.
const pagadoDe = (p) => (p.pagos || []).reduce((t, x) => t + (+x.monto || 0), 0);
function resumenPago(p) {
  if (!p.pagos) return null;
  const pagado = pagadoDe(p), saldo = Math.max(0, p.total - pagado);
  if (!pagado) return { texto: "Todavía no registramos tu pago", clase: "pend" };
  if (!saldo) return { texto: `Pagado en total: ${pesos(pagado)}`, clase: "ok" };
  return { texto: `${p.sena ? "Seña pagada" : "Pagaste"}: ${pesos(pagado)} · Saldo ${pesos(saldo)}`, clase: "parcial" };
}
const lineaPago = (x) => [new Date(x.fecha).toLocaleDateString("es-UY"), x.mp ? `Mercado Pago · Operación N° ${x.mp}` : "Pago registrado por Aukan3D", pesos(+x.monto || 0)];
const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-UY", { day: "numeric", month: "short", year: "numeric" });
function tarjetaPedido(p) {
  const pasos = ESTADOS.map((e, i) => (i === 1 && !p.sena ? "Pagado" : e));
  const entregado = p.estado >= ESTADOS.length - 1;
  return el("article", { className: "pedido" },
    el("div", { className: "pedido-cab" },
      el("strong", { textContent: `Pedido N° ${p.numero}` }),
      el("span", { textContent: fechaCorta(p.fecha) })),
    el("ul", { className: "pedido-items" }, ...p.items.map((i) => el("li", { textContent: `${i.cant} x ${i.nombre}` }))),
    entregado ? "" : el("ol", { className: "pasos", ariaLabel: `Estado: ${pasos[p.estado]}` },
      ...pasos.map((t, i) => el("li", { textContent: t, className: i < p.estado ? "hecho" : i === p.estado ? "actual" : "",
        ariaCurrent: i === p.estado ? "step" : null }))),
    infoPago(p),
    entregado ? bloqueResena(p) : "",
    el("div", { className: "pedido-pie" },
      el("span", { textContent: `${entregado ? "Entregado · " : resumenPago(p) ? "" : pasos[p.estado] + " · "}Total ${pesos(p.total)}` }), // el estado ya está en los pasos y el pago arriba
      el("div", { className: "pedido-acciones" },
        el("button", { className: "secundario chico", type: "button", textContent: "Comprobante", ariaLabel: `Descargar comprobante del pedido ${p.numero}`, onclick: () => comprobante(p) }),
        entregado ? el("button", { className: "secundario chico", type: "button", textContent: "Repetir pedido", onclick: () => repetir(p) }) : "")));
}
// Reseña de un pedido entregado: estrellas y comentario. Va al servidor con el número y el WhatsApp del pedido.
function bloqueResena(p) {
  const estrellas = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  if (p.resena) return el("div", { className: "resena-hecha" },
    el("span", { className: "estrellas", role: "img", ariaLabel: `Tu reseña: ${p.resena.estrellas} de 5 estrellas`, textContent: estrellas(p.resena.estrellas) }),
    p.resena.comentario ? el("p", { textContent: p.resena.comentario }) : "", el("small", { textContent: "¡Gracias por tu reseña!" }));
  if (!p.ejemplo && !(cfg.pedidosUrl && p.cliente?.whatsapp)) return "";
  const nombre = `est-${p.numero}`, estado = el("p", { className: "resena-estado", ariaLive: "polite" });
  const f = el("form", { className: "resena-form", noValidate: true },
    el("fieldset", { className: "estrellas-elegir" }, el("legend", { textContent: "¿Qué te pareció tu pedido?" }),
      el("div", { className: "estrellas-fila" }, ...[5, 4, 3, 2, 1].flatMap((n) => [
        el("input", { type: "radio", name: nombre, id: `${nombre}-${n}`, value: n, className: "sr" }),
        el("label", { htmlFor: `${nombre}-${n}`, title: `${n} de 5`, textContent: "★" }, el("span", { className: "sr", textContent: `${n} de 5 estrellas` }))]))),
    el("textarea", { name: "comentario", maxLength: 500, rows: 2, placeholder: "Contanos qué te gustó (opcional)", ariaLabel: "Comentario" }),
    el("button", { type: "submit", className: "primary-sm", textContent: "Enviar reseña" }), estado);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const n = Number(f.querySelector(`input[name="${nombre}"]:checked`)?.value);
    if (!n) { estado.textContent = "Elegí de 1 a 5 estrellas."; return; }
    const resena = { estrellas: n, comentario: f.comentario.value.trim().slice(0, 500) };
    if (!p.ejemplo) {
      f.querySelector("button").disabled = true; estado.textContent = "Enviando…";
      try {
        const r = await fetch(cfg.pedidosUrl.replace("/api/pedidos", "/api/resenas"), { method: "POST", headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({ numero: String(p.numero), whatsapp: p.cliente.whatsapp, ...resena }) });
        if (!(await r.json()).ok) throw new Error();
      } catch {
        f.querySelector("button").disabled = false; estado.textContent = "No se pudo enviar. Probá de nuevo en un rato."; return;
      }
    }
    guardarPedidos(leerPedidos().map((x) => (String(x.numero) === String(p.numero) ? { ...x, resena } : x)));
    pintarPedidos();
  });
  return f;
}
function infoPago(p) {
  const r = resumenPago(p);
  if (!r) return "";
  return el("div", { className: "pedido-pago " + r.clase }, el("strong", { textContent: r.texto }),
    ...p.pagos.map((x) => el("small", { textContent: lineaPago(x).slice(0, p.pagos.length > 1 ? 3 : 2).join(" · ") }))); // con un solo pago, el monto ya está arriba
}
function repetir(p) {
  for (const i of p.items) if (productos.some((x) => x.id === i.id && x.precio)) cambiar(i.id, i.cant);
  $("#ver-carrito").click();
}
function pintarPedidos() {
  const lista = leerPedidos();
  const fin = ESTADOS.length - 1;
  const curso = lista.filter((p) => p.estado < fin), hist = lista.filter((p) => p.estado >= fin);
  $("#pedidos-curso").replaceChildren(...(curso.length ? curso.map(tarjetaPedido) : [el("p", { className: "vacio" }, "No tenés pedidos en curso. ",
    el("button", { type: "button", className: "link-btn", textContent: "Ver el catálogo", onclick: () => verCatalogo() }))]));
  $("#pedidos-historial").replaceChildren(...(hist.length ? hist.map(tarjetaPedido) : [el("p", { className: "vacio", textContent: "Todavía no hay pedidos entregados." })]));
  const hayEjemplos = lista.some((p) => p.ejemplo);
  $("#pedidos-ejemplo").textContent = hayEjemplos ? "Quitar los pedidos de ejemplo" : "Ver con pedidos de ejemplo";
  $("#pedidos-ejemplo").hidden = !!cfg.apiUrl && !hayEjemplos; // con la tienda real, los ejemplos confunden al cliente
  actualizarEstados();
}
// Con servidor: trae el estado que marcó Aukan3D en el panel (como mucho cada 10 s).
let estadosAl = 0;
async function actualizarEstados() {
  const abiertos = leerPedidos().filter((p) => !p.ejemplo && /^\d+$/.test(p.numero) && p.estado < ESTADOS.length - 1 && p.cliente?.whatsapp);
  if (!cfg.pedidosUrl || !abiertos.length || Date.now() - estadosAl < 10_000) return;
  estadosAl = Date.now();
  try {
    const r = await fetch(cfg.pedidosUrl.replace("/api/pedidos", "/api/pedidos/estado"), { method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ pedidos: abiertos.map((p) => ({ numero: String(p.numero), whatsapp: p.cliente.whatsapp })) }) });
    const { estados = {}, pagos = {} } = await r.json();
    let cambio = false;
    const lista = leerPedidos().map((p) => {
      if (!(p.numero in estados)) return p;
      const nuevo = { ...p, estado: estados[p.numero], ...(pagos[p.numero] ? { pagos: pagos[p.numero] } : {}) };
      if (nuevo.estado !== p.estado) avisarEstado(nuevo, p.estado);
      if (nuevo.estado !== p.estado || JSON.stringify(nuevo.pagos) !== JSON.stringify(p.pagos)) cambio = true;
      return nuevo;
    });
    if (cambio) { guardarPedidos(lista); pintarPedidos(); }
    suscribirPush();
  } catch { /* sin conexión: queda el último estado conocido */ }
}
// Se consulta al entrar, al volver a la pestaña y cada minuto mientras la tienda está abierta con sesión.
addEventListener("hashchange", () => sesion() && actualizarEstados());
document.addEventListener("visibilitychange", () => !document.hidden && sesion() && actualizarEstados());
setInterval(() => !document.hidden && sesion() && actualizarEstados(), 60_000);

// ---------- Avisos al cliente cuando Aukan3D cambia el estado de un pedido ----------
// Quedan en este dispositivo (campana arriba). Con permiso, también como notificación del sistema
// mientras la tienda esté abierta (aunque sea en otra pestaña).
const AVISOS = "aukan_avisos";
const TEXTO_AVISO = [
  null,
  (p) => p.sena ? "Recibimos tu seña. ¡Tu pedido quedó confirmado!" : "Recibimos tu pago. ¡Tu pedido quedó confirmado!",
  () => "Tu pedido entró en impresión.",
  () => "¡Tu pedido está listo para entregar! Coordinamos la entrega por WhatsApp.",
  () => "Pedido entregado. ¡Gracias por tu compra!",
];
const leerAvisos = () => { try { return JSON.parse(localStorage.getItem(AVISOS)) || []; } catch { return []; } };
const guardarAvisos = (a) => { try { localStorage.setItem(AVISOS, JSON.stringify(a.slice(0, 20))); } catch { /* sin espacio: no pasa nada */ } };
function avisarEstado(p, antes) {
  const texto = TEXTO_AVISO[p.estado]?.(p);
  if (!texto || p.estado < antes) return;
  guardarAvisos([{ numero: p.numero, estado: p.estado, texto, fecha: new Date().toISOString(), leido: false }, ...leerAvisos()]);
  pintarAvisos();
  $("#anuncio").textContent = `Pedido N° ${p.numero}: ${texto}`;
  if ("Notification" in window && Notification.permission === "granted" && !leerPush().endpoint) { // con push, el aviso ya llega del servidor
    const titulo = `Aukan3D · Pedido N° ${p.numero}`, op = { body: texto, icon: "logo.webp", tag: `pedido-${p.numero}` };
    navigator.serviceWorker?.getRegistration().then((r) => (r ? r.showNotification(titulo, op) : new Notification(titulo, op))).catch(() => {});
  }
}
function pintarAvisos() {
  const activo = !!sesion(), lista = leerAvisos(), nuevos = lista.filter((a) => !a.leido).length;
  $("#avisos").hidden = !activo;
  $("#avisos-n").hidden = !nuevos;
  $("#avisos-n").textContent = nuevos > 9 ? "9+" : String(nuevos);
  $("#ver-avisos").ariaLabel = nuevos ? `Avisos: ${nuevos} nuevo${nuevos > 1 ? "s" : ""}` : "Avisos";
  $("#avisos-lista").replaceChildren(...(lista.length
    ? lista.map((a) => el("a", { href: a.estado >= ESTADOS.length - 1 ? "#historial" : "#mis-pedidos", className: a.leido ? "" : "nuevo" },
        el("strong", { textContent: `Pedido N° ${a.numero}` }), el("span", { textContent: a.texto }),
        el("small", { textContent: new Date(a.fecha).toLocaleString("es-UY", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })))
    : [el("p", { className: "vacio", textContent: "Cuando tu pedido cambie de estado te avisamos acá." })]));
  const permiso = "Notification" in window ? Notification.permission : "denied";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  $("#avisos-activar").hidden = permiso !== "default" || !("PushManager" in window);
  $("#avisos-ios").hidden = !(ios && !instalada && !("PushManager" in window));
}
function abrirAvisos(si) {
  $("#avisos-drop").hidden = !si;
  $("#ver-avisos").ariaExpanded = String(si);
  if (si) { actualizarEstados(); } else { guardarAvisos(leerAvisos().map((a) => ({ ...a, leido: true }))); pintarAvisos(); }
}
$("#ver-avisos").addEventListener("click", () => abrirAvisos($("#avisos-drop").hidden));
document.addEventListener("click", (e) => { if (!$("#avisos-drop").hidden && !e.target.closest(".avisos")) abrirAvisos(false); });
$("#avisos-drop").addEventListener("keydown", (e) => { if (e.key === "Escape") { abrirAvisos(false); $("#ver-avisos").focus(); } });
$("#avisos-lista").addEventListener("click", (e) => { if (e.target.closest("a")) abrirAvisos(false); });
$("#avisos-activar").addEventListener("click", async () => {
  try { await Notification.requestPermission(); } catch { /* navegador viejo */ }
  pintarAvisos();
  suscribirPush();
});
// Push: el navegador (o la app instalada) recibe el aviso aunque la tienda esté cerrada.
const API_BASE = cfg.pedidosUrl ? cfg.pedidosUrl.replace(/\/api\/pedidos.*$/, "") : "", CON_E = (cfg.pedidosUrl || "").includes("e=pruebas") ? "?e=pruebas" : "";
const PUSH = "aukan_push";
const leerPush = () => leerJson(PUSH, {});
if ("serviceWorker" in navigator) navigator.serviceWorker.register(`sw.js?api=${encodeURIComponent(API_BASE)}${CON_E ? "&e=pruebas" : ""}`).catch(() => {});
const deB64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function suscribirPush() {
  if (!API_BASE || !sesion() || !("PushManager" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { clave } = await (await fetch(API_BASE + "/api/push/clave" + CON_E)).json();
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64(clave) });
    }
    const abiertos = leerPedidos().filter((p) => !p.ejemplo && /^\d+$/.test(p.numero) && p.estado < ESTADOS.length - 1 && p.cliente?.whatsapp);
    const antes = leerPush(), numeros = abiertos.map((p) => String(p.numero));
    if (antes.endpoint === sub.endpoint && numeros.every((n) => antes.numeros?.includes(n))) return; // ya anotados
    if (!numeros.length) return escribir(PUSH, { endpoint: sub.endpoint, numeros: [] });
    const r = await (await fetch(API_BASE + "/api/push/alta" + CON_E, { method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ endpoint: sub.endpoint, pedidos: abiertos.map((p) => ({ numero: String(p.numero), whatsapp: p.cliente.whatsapp })) }) })).json();
    if (r.ok) escribir(PUSH, { endpoint: sub.endpoint, numeros: r.pedidos });
  } catch (e) { console.warn("push", e); }
}
if (cfg.pedidosUrl) for (const n of document.querySelectorAll(".nota-estado"))
  n.textContent = "Tus pedidos se guardan en este dispositivo. El estado se actualiza solo cuando Aukan3D lo cambia.";
$("#pedidos-ejemplo").addEventListener("click", () => {
  if (leerPedidos().some((p) => p.ejemplo)) { guardarPedidos(leerPedidos().filter((p) => !p.ejemplo)); return pintarPedidos(); }
  const item = (id, cant) => { const x = productos.find((p) => p.id === id) || {}; return { id, cant, nombre: x.nombre || "Figura", precio: x.precio || 0 }; };
  const pedido = (numero, dias, estado, sena, items) => ({ numero, fecha: new Date(Date.now() - dias * 864e5).toISOString(), estado, sena, ejemplo: true,
    items, total: items.reduce((s, i) => s + i.precio * i.cant, 0) });
  const [a, b, c] = productos.filter((p) => p.precio).map((p) => p.id);
  guardarPedidos([...leerPedidos(), pedido("E-2", 2, 2, true, [item(a, 1), item(b, 2)]), pedido("E-1", 30, 4, false, [item(c, 1)])]);
  pintarPedidos();
});

// Barrio: lista de los 62 barrios si la ciudad es Montevideo; si no, texto libre.
const esMvd = (t) => t.trim().toLowerCase() === "montevideo";
function elegirBarrios(valor) {
  const lista = esMvd($("#form-datos").ciudad.value), sel = $("#barrio-mvd"), txt = $("#barrio-txt");
  if (valor === undefined && sel.hidden !== lista) return; // sigue en el mismo modo: no tocar lo elegido
  const actual = valor ?? ""; // al cambiar entre lista y texto, el barrio anterior no sirve
  sel.hidden = sel.disabled = !lista;
  txt.hidden = txt.disabled = lista;
  if (lista) sel.value = [...sel.options].some((o) => o.value === actual) ? actual : "";
  else txt.value = actual || "";
}
$("#form-datos").departamento.addEventListener("change", (e) => {
  const c = $("#form-datos").ciudad;
  if (e.target.value === "Montevideo" && !c.value) c.value = "Montevideo";
  elegirBarrios();
});
$("#form-datos").ciudad.addEventListener("input", () => elegirBarrios());
$("#form-datos").addEventListener("submit", (e) => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const nuevo = { nombre: d.nombre.trim(), whatsapp: d.whatsapp.trim(), email: d.email.trim().toLowerCase(), departamento: d.departamento, ciudad: d.ciudad.trim(), barrio: (d.barrio || "").trim(), direccion: d.direccion.trim() };
  if (sesion()?.token) return guardarEnCuenta(nuevo);
  guardarPerfil({ ...leerPerfil(), ...nuevo });
  const f = $("#checkout");
  for (const k of ["nombre", "whatsapp", "email"]) f[k].value = ""; // que el pedido tome los datos nuevos
  pintarCuenta();
  datosGuardados();
});
// Cartel de confirmación y, a los 3 s, vuelta a la pantalla principal (si sigue en Mis datos).
function datosGuardados() {
  $("#datos-ok").textContent = "";
  avisar("Datos ingresados correctamente");
  setTimeout(() => { if (location.hash === "#mis-datos") location.hash = ""; }, 3000);
}

// Con sesión, "Hola, X" abre un desplegable con las pantallas de la cuenta; sin sesión, la ventanita de ingreso.
const menuCuenta = $("#menu-cuenta");
function abrirMenu(si) {
  menuCuenta.hidden = !si;
  $("#ver-cuenta").ariaExpanded = String(si);
  if (si) menuCuenta.querySelector("a").focus();
}
function irACuenta(hash = "#mis-pedidos") {
  $("#cuenta").close();
  abrirMenu(false);
  $("#datos-ok").textContent = "";
  location.hash === hash ? mostrarVista() : (location.hash = hash);
}
$("#ver-cuenta").addEventListener("click", () => {
  if (!leerPerfil()?.activo) return $("#cuenta").showModal();
  abrirMenu(menuCuenta.hidden);
});
menuCuenta.addEventListener("click", (e) => { if (e.target.closest("a")) abrirMenu(false); });
document.addEventListener("click", (e) => { if (!e.target.closest(".user-menu")) abrirMenu(false); });
menuCuenta.addEventListener("keydown", (e) => {
  const items = [...menuCuenta.children], i = items.indexOf(document.activeElement);
  if (e.key === "Escape") { abrirMenu(false); $("#ver-cuenta").focus(); }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus(); }
});
// Si entran a una pantalla de la cuenta sin sesión, vuelven al catálogo con la ventanita de ingreso.
function cuidarCuenta() {
  if (!CUENTA.includes(location.hash) || leerPerfil()?.activo) return;
  verCatalogo();
  elegirTab(false);
  $("#cuenta").showModal();
}
addEventListener("hashchange", () => { cuidarCuenta(); $("#datos-ok").textContent = ""; });
$("#tab-registro").addEventListener("click", () => elegirTab(true));
$("#tab-ingreso").addEventListener("click", () => elegirTab(false));

// Cerrar sesión pregunta si olvidar los datos (dispositivo compartido) o recordarlos para la próxima.
$("#cuenta-salir").addEventListener("click", () => { abrirMenu(false); sesion()?.token ? salirDeCuenta() : $("#salir").showModal(); });
$("#salir").addEventListener("close", () => {
  const v = $("#salir").returnValue;
  $("#salir").returnValue = "";
  if (v !== "olvidar" && v !== "recordar") return;
  if (v === "olvidar") { olvidarCuenta(); $("#checkout").reset(); }
  else guardarPerfil({ ...leerPerfil(), activo: false });
  pintarCuenta();
  elegirTab(false);
  verCatalogo();
});

// ---------- Entrar con Google (V1.75) ----------
// Con servidor la cuenta vive ahí (V1.75). Con googleClientId en config.js se puede entrar con Google; también con correo y contraseña (V1.77).
// El script de Google se carga recién al abrir la ventanita de la cuenta: quien solo mira la tienda no lo baja.
const GOOGLE = !!(cfg.googleClientId && API_BASE);
const cuentaApi = (ruta, body) => fetch(API_BASE + "/api/cuenta" + ruta + CON_E, { method: body ? "POST" : "GET",
  headers: { Authorization: "Bearer " + (sesion()?.token || ""), ...(body ? { "Content-Type": "text/plain" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  .then((r) => r.json()).catch(() => ({ ok: false, error: "red" }));
let gsi = null;
function prepararGoogle() {
  if (!GOOGLE || gsi) return;
  gsi = new Promise((ok, mal) => document.head.append(el("script", { src: "https://accounts.google.com/gsi/client", async: true, onload: ok, onerror: mal })))
    .then(() => {
      google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: entrarConGoogle, ux_mode: "popup", context: "signin" });
      google.accounts.id.renderButton($("#google-boton"), { theme: "outline", size: "large", shape: "pill", text: "continue_with", width: 280, locale: "es-419" });
    })
    .catch(() => { gsi = null; $("#google-error").textContent = "No se pudo cargar el ingreso con Google. Revisá la conexión y volvé a abrir esta ventana."; });
}
// Pedidos de este dispositivo con número del servidor: se suman a la cuenta si el WhatsApp coincide (el servidor lo revisa).
const pedidosParaReclamar = (perfil) => [...(perfil?.email ? leerPedidos(perfil.email) : []), leerJson(CLAVE_ULTIMO, null)]
  .filter((p) => p && !p.ejemplo && /^\d+$/.test(p.numero) && p.cliente?.whatsapp).slice(0, 20).map((p) => ({ numero: String(p.numero), whatsapp: p.cliente.whatsapp }));
async function entrarConGoogle({ credential }) {
  const error = $("#google-error"), antes = leerPerfil();
  error.textContent = "Entrando…";
  const r = await cuentaApi("/google", { credencial: credential, perfil: antes || {}, pedidos: pedidosParaReclamar(antes) });
  if (!r.ok) { error.textContent = r.error === "limite" ? "Muchos intentos seguidos. Probá de nuevo en unos minutos." : "No pudimos entrar con Google. Probá de nuevo en un rato."; return; }
  error.textContent = "";
  tomarCuenta(r, antes);
  entro(r, antes);
}
// Entró (con Google, con contraseña o con el código): la cuenta del servidor pasa a este dispositivo.
function entro(r, antes) {
  tomarCuenta(r, antes);
  if ($("#cuenta-promos").checked) anotarNovedadesDeCuenta(leerPerfil()); // con su permiso: la misma lista que "Novedades"
  for (const f of FORMS_CUENTA) $("#" + f).reset();
  mostrarForm("form-ingreso");
  pintarCuenta();
  const destino = leerPerfil().whatsapp ? "#mis-pedidos" : "#mis-datos"; // sin WhatsApp (Google no lo da): que lo complete
  const aviso = () => { if (!leerPerfil().whatsapp) $("#datos-ok").textContent = "Sumá tu WhatsApp para que podamos coordinar tus pedidos."; };
  if (location.hash !== destino) addEventListener("hashchange", () => setTimeout(aviso), { once: true }); // el cambio de pantalla borra el aviso
  irACuenta(destino);
  aviso();
}

// ---------- Correo y contraseña (V1.77): el código de 6 números llega por mail para confirmar el correo o cambiar la contraseña ----------
const ERRORES_CUENTA = { limite: "Muchos intentos seguidos. Probá de nuevo en unos minutos.", red: "No hay conexión. Probá de nuevo.",
  correo: "No pudimos mandar el correo. Probá de nuevo en un rato.", clave: "La contraseña tiene que tener 8 o más caracteres.", datos: "Revisá los datos." };
async function enviarCuenta(f, ruta, body) {
  const b = f.querySelector("button[type=submit]"), err = f.querySelector(".error");
  b.disabled = true; err.textContent = "";
  const r = await cuentaApi(ruta, body);
  b.disabled = false;
  if (!r.ok) err.textContent = ERRORES_CUENTA[r.error] || "";
  return r;
}
let paso = null; // { email, para: "registro" | "clave", registro: datos para mandar otro código }
function pedirCodigo(datos) {
  paso = datos;
  const f = $("#form-codigo");
  $("#codigo-txt").textContent = `Te mandamos un código de 6 números a ${datos.email}. Si no lo ves, revisá la carpeta de spam.`;
  $("#codigo-clave").hidden = datos.para !== "clave";
  f.clave.required = datos.para === "clave";
  f.reset();
  mostrarForm("form-codigo");
  f.codigo.focus();
}
$("#form-registro").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f)), body = { nombre: d.nombre.trim(), email: d.email.trim().toLowerCase(), clave: d.clave, perfil: leerPerfil() || {} };
  const r = await enviarCuenta(f, "/registro", body);
  if (r.ok) return pedirCodigo({ email: body.email, para: "registro", registro: body });
  if (r.error === "existe") f.querySelector(".error").textContent = r.google
    ? "Ese correo ya tiene cuenta con Google. Entrá con el botón de Google, o tocá Ingresar → ¿Olvidaste tu contraseña? para ponerle una."
    : "Ya hay una cuenta con ese correo. Ingresá, o recuperá la contraseña desde Ingresar.";
});
$("#form-ingreso").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, antes = leerPerfil();
  const r = await enviarCuenta(f, "/ingresar", { email: f.email.value.trim().toLowerCase(), clave: f.clave.value, pedidos: pedidosParaReclamar(antes) });
  if (r.ok) return entro(r, antes);
  if (r.error === "credenciales") f.querySelector(".error").textContent = "El correo o la contraseña no coinciden. Si tu cuenta es de Google, entrá con ese botón.";
});
$("#ir-olvide").addEventListener("click", () => { $("#form-olvide").email.value = $("#form-ingreso").email.value; mostrarForm("form-olvide"); $("#form-olvide").email.focus(); });
$("#form-olvide").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = e.target.email.value.trim().toLowerCase();
  if ((await enviarCuenta(e.target, "/olvide", { email })).ok) pedirCodigo({ email, para: "clave" });
});
$("#form-codigo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, antes = leerPerfil();
  const r = await enviarCuenta(f, "/codigo", { email: paso.email, codigo: f.codigo.value, clave: f.clave.value, pedidos: pedidosParaReclamar(antes) });
  if (r.ok) return entro(r, antes);
  if (r.error === "codigo") f.querySelector(".error").textContent = r.quedan > 0 ? `El código no coincide. Te quedan ${r.quedan} intento${r.quedan > 1 ? "s" : ""}.` : "El código venció o se probó demasiadas veces. Pedí otro.";
});
$("#codigo-reenviar").addEventListener("click", async () => {
  const f = $("#form-codigo");
  const r = await enviarCuenta(f, paso.para === "registro" ? "/registro" : "/olvide", paso.para === "registro" ? paso.registro : { email: paso.email });
  if (r.ok) f.querySelector(".error").textContent = "Listo, te mandamos otro código.";
});
for (const b of document.querySelectorAll("#cuenta-forms [data-volver]")) b.addEventListener("click", () => mostrarForm("form-ingreso"));
// Lo que manda el servidor pasa a ser la cuenta de este dispositivo. Los pedidos que solo están acá (sin número del servidor) se conservan.
function tomarCuenta(r, antes = leerPerfil()) {
  const locales = antes?.email ? leerPedidos(antes.email) : [], deAca = new Map(locales.map((p) => [String(p.numero), p]));
  if (antes?.email && antes.email !== r.cuenta.email) escribir(clavePedidos(antes.email), null);
  guardarPerfil({ ...r.cuenta, token: r.token || antes?.token, activo: true });
  const suyos = new Set(r.pedidos.map((p) => p.numero));
  guardarPedidos([...r.pedidos.map((p) => ({ ...deAca.get(p.numero), ...p })), ...locales.filter((p) => !suyos.has(String(p.numero)))]);
  const ult = leerJson(CLAVE_ULTIMO, null);
  if (ult && suyos.has(String(ult.numero))) escribir(CLAVE_ULTIMO, { ...ult, guardado: true });
}
async function guardarEnCuenta(datos) {
  const ok = $("#datos-ok"), r = await cuentaApi("", { datos });
  if (!r.ok) { ok.textContent = r.error === "sesion" ? "" : "No se pudo guardar. Revisá la conexión y probá de nuevo."; if (r.error === "sesion") sesionVencida(); return; }
  tomarCuenta(r);
  for (const k of ["nombre", "whatsapp", "email"]) $("#checkout")[k].value = ""; // que el pedido tome los datos nuevos
  pintarCuenta();
  datosGuardados();
}
// Pase vencido o cerrado desde otro dispositivo: vuelve a pedir Google. Lo de este dispositivo queda para la próxima vez.
function sesionVencida() {
  guardarPerfil({ ...leerPerfil(), activo: false, token: "" });
  pintarCuenta();
  cuidarCuenta();
}
async function refrescarCuenta() {
  const r = await cuentaApi("");
  if (r.ok) { tomarCuenta(r); pintarCuenta(); } else if (r.error === "sesion") sesionVencida();
}
// Cerrar sesión: el servidor anula el pase (en todos los dispositivos) y acá se borra todo; la cuenta sigue en el servidor.
function salirDeCuenta() {
  cuentaApi("/salir", {});
  try { google.accounts.id.disableAutoSelect(); } catch { /* el script no se cargó */ }
  olvidarCuenta();
  $("#checkout").reset();
  pintarCuenta();
  verCatalogo();
}
let borrarListo = 0;
$("#borrar-cuenta-btn").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  if (Date.now() > borrarListo) { // primer toque: pide confirmar
    borrarListo = Date.now() + 6000;
    b.textContent = "¿Seguro? Tocá de nuevo para borrar tu cuenta y tus datos";
    b.classList.add("seguro");
    setTimeout(() => { if (Date.now() > borrarListo) { b.textContent = "Borrar mi cuenta"; b.classList.remove("seguro"); } }, 6100);
    return;
  }
  borrarListo = 0;
  const r = await cuentaApi("/borrar", {});
  if (!r.ok) { $("#datos-ok").textContent = "No se pudo borrar. Probá de nuevo en un rato."; return; }
  b.textContent = "Borrar mi cuenta"; b.classList.remove("seguro");
  olvidarCuenta();
  $("#checkout").reset();
  pintarCuenta();
  verCatalogo();
  $("#anuncio").textContent = "Borramos tu cuenta.";
});
if (GOOGLE) {
  const d = $("#cuenta"), abrir = d.showModal.bind(d);
  d.showModal = () => { abrir(); prepararGoogle(); };
  $("#cuenta-google").hidden = false;
}
if (API_BASE) {
  $("#borrar-cuenta").hidden = false;
  $("#form-datos").email.readOnly = true; // el correo es la cuenta: no se cambia desde acá
  for (const n of document.querySelectorAll(".nota-estado")) n.textContent = "Tus datos y tus pedidos quedan en tu cuenta: los ves desde cualquier celular o computadora. El estado de cada pedido lo actualiza Aukan3D.";
  if (sesion() && !sesion().token) guardarPerfil({ ...leerPerfil(), activo: false }); // cuenta vieja de este dispositivo: se pasa al entrar con Google
}

$("#version").textContent = cfg.version;
pintarCuenta();
cuidarCuenta();
if (sesion()?.token) refrescarCuenta();
if (sesion()) actualizarEstados();
