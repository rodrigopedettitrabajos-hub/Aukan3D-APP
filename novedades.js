// Novedades: el cliente se anota (con su permiso) para enterarse de ferias, promociones y productos nuevos.
// Canales: WhatsApp, correo o avisos en este dispositivo (push, el mismo service worker de los pedidos). Ver api: /api/novedades.
// Sin servidor (demo): queda en este navegador y el panel de demo lo muestra.
const NOVEDADES = "aukan_novedades", NOV_DEMO = "aukan_suscriptores_demo";
const fn = $("#f-novedades");
const pushPosible = () => !!API_BASE && "PushManager" in window && "serviceWorker" in navigator;
const NOMBRE_CANAL = { whatsapp: "WhatsApp", correo: "correo", celular: "avisos en este dispositivo" };
const listaY = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l.at(-1) : l[0] || "");

function pintarNovedades() {
  const yo = leerJson(NOVEDADES, null);
  $("#novedades-alta").hidden = !!yo;
  $("#novedades-listo").hidden = !yo;
  if (yo) $("#novedades-estado").textContent = `Ya estás anotado para recibir novedades por ${listaY(yo.canales.map((c) => NOMBRE_CANAL[c]))}. ¡Gracias!`;
  $("#canal-celular").hidden = !pushPosible();
  $("#nov-wa").hidden = !fn.querySelector("[value=whatsapp]").checked;
  $("#nov-mail").hidden = !fn.querySelector("[value=correo]").checked;
}
$("#ver-novedades").addEventListener("click", () => {
  const p = typeof leerPerfil === "function" ? leerPerfil() : null; // datos de la cuenta, si tiene
  if (p && !fn.nombre.value) { fn.nombre.value = (p.nombre || "").split(" ")[0]; fn.whatsapp.value = p.whatsapp || ""; fn.email.value = p.email || ""; }
  $("#novedades-error").textContent = "";
  pintarNovedades();
  $("#novedades").showModal();
});
for (const c of fn.querySelectorAll("[name=canal]")) c.addEventListener("change", pintarNovedades);

async function suscripcionPush() {
  if (Notification.permission === "default") await Notification.requestPermission();
  if (Notification.permission !== "granted") throw new Error("permiso");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { clave } = await (await fetch(API_BASE + "/api/push/clave" + CON_E)).json();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64(clave) });
  }
  return sub.endpoint;
}
fn.addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault();
  const error = (t) => { $("#novedades-error").textContent = t; };
  const canales = [...fn.querySelectorAll("[name=canal]:checked")].map((c) => c.value).filter((c) => c !== "celular" || pushPosible());
  const d = { nombre: fn.nombre.value.trim(), whatsapp: fn.whatsapp.value.trim(), email: fn.email.value.trim(), web: fn.web.value };
  if (!d.nombre) return error("Poné tu nombre.");
  if (!canales.length) return error("Elegí al menos una forma de recibir las novedades.");
  if (canales.includes("whatsapp") && !/^\+?[0-9 ]{8,20}$/.test(d.whatsapp)) return error("Revisá el WhatsApp: solo números (ej. 099 123 456).");
  if (canales.includes("correo") && !(d.email && fn.email.checkValidity())) return error("Revisá el correo.");
  if (!fn.acepto.checked) return error("Marcá que aceptás recibir novedades.");
  const boton = e.submitter;
  boton.disabled = true; error("");
  try {
    let endpoint = "";
    if (canales.includes("celular")) {
      try { endpoint = await suscripcionPush(); }
      catch { return error("Tu navegador no permitió los avisos. Podés elegir WhatsApp o correo, o habilitar las notificaciones de este sitio."); }
    }
    const datos = { ...d, whatsapp: canales.includes("whatsapp") ? d.whatsapp : "", email: canales.includes("correo") ? d.email : "", canales, acepto: true };
    let clave = "";
    if (API_BASE) {
      const r = await (await fetch(API_BASE + "/api/novedades" + CON_E, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ ...datos, endpoint }) })).json();
      if (!r.ok) return error(r.error === "limite" ? "Probaste muchas veces. Esperá unos minutos." : "No pudimos anotarte. Revisá los datos y probá de nuevo.");
      clave = r.clave || leerJson(NOVEDADES, null)?.clave || ""; // la clave para darse de baja (si ya estaba anotado, sigue la anterior)
    } else {
      const id = "s-" + (datos.whatsapp.replace(/\D/g, "") || datos.email);
      escribir(NOV_DEMO, [...leerJson(NOV_DEMO, []).filter((x) => x.id !== id), { id, nombre: datos.nombre, whatsapp: datos.whatsapp, email: datos.email, canales, fecha: new Date().toISOString(), baja: "" }]);
    }
    escribir(NOVEDADES, { canales, whatsapp: datos.whatsapp, email: datos.email, endpoint, clave });
    pintarNovedades();
    $("#anuncio").textContent = "Listo, te anotaste para recibir novedades.";
  } catch { error("No pudimos conectar. Probá de nuevo en un rato."); }
  finally { boton.disabled = false; }
});
// Al crear la cuenta con "Quiero enterarme de promociones" marcado: se anota por WhatsApp y correo, sin otro formulario.
async function anotarNovedadesDeCuenta(p) {
  const canales = [...(p.whatsapp ? ["whatsapp"] : []), "correo"], datos = { nombre: (p.nombre || "").split(" ")[0], whatsapp: p.whatsapp, email: p.email, canales, acepto: true, web: "" };
  try {
    let clave = "";
    if (API_BASE) {
      const r = await (await fetch(API_BASE + "/api/novedades" + CON_E, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(datos) })).json();
      if (!r.ok) return;
      clave = r.clave || "";
    } else {
      const id = "s-" + (datos.whatsapp.replace(/\D/g, "") || datos.email);
      escribir(NOV_DEMO, [...leerJson(NOV_DEMO, []).filter((x) => x.id !== id), { id, nombre: datos.nombre, whatsapp: datos.whatsapp, email: datos.email, canales, fecha: new Date().toISOString(), baja: "" }]);
    }
    escribir(NOVEDADES, { canales, whatsapp: datos.whatsapp, email: datos.email, endpoint: "", clave });
  } catch { /* sin conexión: puede anotarse después desde Novedades */ }
}
$("#novedades-baja").addEventListener("click", async () => {
  const yo = leerJson(NOVEDADES, null);
  if (!yo) return;
  try {
    if (API_BASE) await fetch(API_BASE + "/api/novedades/baja" + CON_E, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(yo) });
    else escribir(NOV_DEMO, leerJson(NOV_DEMO, []).map((x) => (x.whatsapp === yo.whatsapp && x.email === yo.email ? { ...x, baja: new Date().toISOString() } : x)));
  } catch { /* sin conexión: igual se olvida acá; desde el panel se puede dar de baja */ }
  escribir(NOVEDADES, null);
  fn.reset();
  pintarNovedades();
  $("#anuncio").textContent = "Listo, ya no vas a recibir novedades.";
});
