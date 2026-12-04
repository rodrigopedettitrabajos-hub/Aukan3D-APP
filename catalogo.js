// Lógica pura (sin DOM), compartida por la app y por test.js.

// Parser CSV mínimo: comillas, comas y saltos de línea dentro de comillas (formato de Google Sheets).
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim()));
}

// Solo https o un archivo dentro de la app (ej. fotos/charizard.webp). Nada de javascript:, data:, etc.
function fotoSegura(f) {
  return /^https:\/\/\S+$/.test(f) || /^[\w-]+(\/[\w-]+)*\.(webp|jpe?g|png)$/i.test(f) ? f : "";
}

function productosDesdeCsv(text) {
  const [head, ...rows] = parseCsv(text);
  const h = head.map((x) => x.trim().toLowerCase());
  const col = (r, k) => (r[h.indexOf(k)] || "").trim();
  return rows
    .map((r) => ({
      id: col(r, "id"),
      categoria: col(r, "categoria") || "Otros",
      subcategoria: col(r, "subcategoria"),
      nombre: col(r, "nombre"),
      precio: Number(col(r, "precio").replace(/[^\d]/g, "")) || 0,
      // Varias fotos separadas por | (la primera es la de la tarjeta, el resto va al carrusel).
      fotos: col(r, "foto").split("|").map((f) => fotoSegura(f.trim())).filter(Boolean),
      activo: !/^(no|false|0)$/i.test(col(r, "activo")),
      tamano: col(r, "tamano"), // opcional, ej. "12 cm de alto"
      material: col(r, "material"), // opcional, ej. "PLA"
      ficha: col(r, "ficha").split("|").map((x) => x.trim()).filter(Boolean), // datos públicos de la ficha técnica
      portada: /^si$/i.test(col(r, "portada")), // foto de su categoría en el menú (se elige en el panel, Categorías)
      oferta: { precio: +col(r, "oferta") || 0, n: +col(r, "quedan") || 0 }, // el servidor manda solo las unidades que quedan
    }))
    .map((p) => ({ ...p, foto: p.fotos[0] || "" })) // sin precio = "Consultar"
    .filter((p) => p.id && p.nombre && p.activo);
}

// Unidades en oferta (V1.34): la oferta vale para las n unidades que había al ponerla; cada venta las baja y en 0 vuelve el precio normal.
// Igual que quedanEnOferta() del servidor (api). Sin stock conocido (tienda) manda n.
const quedanEnOferta = (p) => (p.oferta?.precio > 0 && p.oferta.precio < p.precio ? Math.max(Math.min(p.oferta.n || 0, p.stock ?? Infinity), 0) : 0);
// Renglones de un producto en un pedido: primero los de oferta, el resto a precio normal.
function lineasOferta(p, cant) {
  const a = Math.min(cant, quedanEnOferta(p));
  return [a && { precio: p.oferta.precio, cant: a, oferta: true }, cant - a && { precio: p.precio, cant: cant - a }].filter(Boolean);
}

// Igual que en el servidor (api: nuevoPedido): la seña es el 50% redondeado hacia arriba.
const montoSena = (total) => Math.ceil(total / 2);

function resumenPedido(items, cliente) {
  const total = items.reduce((s, i) => s + i.precio * i.cant, 0);
  const lineas = items.map((i) => `• ${i.cant} x ${i.nombre} (${i.precio < 0 ? "−" : ""}$${Math.abs(i.precio)})`);
  return [
    "¡Hola, Aukan3D! Quiero hacer este pedido:",
    ...lineas,
    `Total: $${total}`,
    `Nombre: ${cliente.nombre}`,
    `Entrega: ${cliente.entrega}${cliente.envio ? ` (${cliente.envio})` : ""}`,
    cliente.modo === "total" ? `Pago: todo ($${total})` : `Pago: seña del 50 % ($${montoSena(total)})`,
    cliente.comentario ? `Comentario: ${cliente.comentario}` : "",
  ].filter(Boolean).join("\n");
}

// Búsqueda sin mayúsculas ni acentos: "pokemon" encuentra "Pokémon".
const normalizar = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Cuenta de vista previa (localStorage). shortcut: la contraseña NO se guarda ni se verifica;
// reemplazar por cuentas reales cuando haya base de datos.
const CLAVE_PERFIL = "aukan_perfil";
const CLAVE_DEMO_PANEL = "aukan_pedidos_panel"; // pedidos de este navegador que lee admin/
const clavePedidos = (email) => "aukan_pedidos:" + email; // cada cuenta ve solo sus pedidos
function leerJson(k, vacio) { try { return JSON.parse(localStorage.getItem(k)) ?? vacio; } catch { return vacio; } }
function escribir(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } }
const leerPerfil = () => leerJson(CLAVE_PERFIL, null);
const guardarPerfil = (p) => escribir(CLAVE_PERFIL, p);
const sesion = () => { const p = leerPerfil(); return p?.activo ? p : null; };
const leerPedidos = (email = sesion()?.email) => (email ? leerJson(clavePedidos(email), []) : []);
const guardarPedidos = (lista, email = sesion()?.email) => email && escribir(clavePedidos(email), lista.slice(0, 50));
// Devuelve el pedido completo (para el comprobante) y lo guarda solo si hay sesión.
const CLAVE_ULTIMO = "aukan_ultimo_pedido";
function guardarPedido(pedido) {
  const p = { fecha: new Date().toISOString(), estado: 0, ...pedido, numero: pedido.numero || `W${Date.now().toString(36).toUpperCase().slice(-6)}` };
  if (sesion()) { guardarPedidos([p, ...leerPedidos()]); p.guardado = true; }
  // shortcut: copia para el panel de gestión de la demo (mismo navegador); se va cuando haya base de datos.
  escribir(CLAVE_DEMO_PANEL, [p, ...leerJson(CLAVE_DEMO_PANEL, [])].slice(0, 50));
  escribir(CLAVE_ULTIMO, p); // para mostrarlo al volver de Mercado Pago, aunque haya pedido sin cuenta
  return p;
}
// "Cerrar sesión" con "olvidar mis datos": borra el perfil y sus pedidos de este dispositivo.
// También el último pedido y la copia para el panel de la demo (llevan nombre, WhatsApp, correo y dirección) y los avisos de stock.
function olvidarCuenta() {
  const p = leerPerfil();
  if (p?.email) escribir(clavePedidos(p.email), null);
  for (const k of [CLAVE_PERFIL, CLAVE_ULTIMO, CLAVE_DEMO_PANEL, "aukan_avisos"]) escribir(k, null);
}
try { localStorage.removeItem("aukan_pedidos"); } catch { /* clave vieja compartida (V0.20–V0.23) */ }

// Puntos de retiro (V1.67): se cargan en el panel (Entregas y envíos) como [{ nombre, activo }]. Sin lista guardada, los de siempre.
const PUNTOS_RETIRO = ["Shopping Tres Cruces", "Shopping Nuevocentro", "Montevideo Shopping"];
const puntosActivos = (lista) => (Array.isArray(lista) ? lista.filter((x) => x && x.activo !== false && x.nombre).map((x) => x.nombre) : PUNTOS_RETIRO);
const listaO = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} o ${xs.at(-1)}` : xs[0] || "");

// Textos de entrega y envío con los datos que carga Aukan3D en el panel (pantalla Envíos). Sin datos, quedan los textos de siempre.
// d.puntos: nombres de los puntos de retiro activos (los manda /api/tienda; sin lista guardada, PUNTOS_RETIRO).
function textosEnvio(d = {}) {
  const punto = (t) => (t && !/[.!?]$/.test(t) ? t + "." : t || "");
  const agencias = d.agencias ? ` por ${d.agencias}` : "";
  const costo = d.costo ? ` ${punto(d.costo)}` : " Coordinamos el costo por WhatsApp.";
  const plazo = d.plazo ? ` Llega en ${punto(d.plazo)}` : "";
  // Los puntos de la lista mandan; el texto libre "retiro" (antes de V1.67) queda solo si no llegan puntos.
  const lista = Array.isArray(d.puntos) && d.puntos.length ? listaO(d.puntos) : "";
  const faqRetiro = lista ? `coordinamos el retiro en ${lista}.` : d.retiro ? "coordinamos el retiro: " + punto(d.retiro) : "entregamos en puntos de encuentro.";
  const retiro = `Retiro coordinado: ${lista ? `nos encontramos en ${lista}.` : d.retiro ? punto(d.retiro) : "nos encontramos en un punto de Montevideo."}`;
  return {
    faq: `Sí. En Montevideo ${faqRetiro} Al interior enviamos${agencias}.${costo}${plazo}`,
    entrega: `${retiro} Envío por agencia: lo mandamos al interior${agencias}.${costo}${plazo}`,
    info: d.agencias || d.costo || d.plazo ? `Enviamos${agencias}.${costo}${plazo}`.trim() : "",
  };
}

// Eventos: los de config.js más los del panel (si tienen el mismo nombre, manda el del panel; uno oculto en el panel tapa al de config.js).
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function textoFechas(ev, conAnio = false) {
  const a = ev.desde || ev.hasta, b = ev.hasta || a;
  if (!a) return ev.fecha || "";
  const [ya, ma, da] = a.split("-").map(Number), [yb, mb, db] = b.split("-").map(Number);
  const mes = (m) => MESES[m - 1], anio = (y) => (conAnio ? ` de ${y}` : "");
  if (a >= b) return `${da} de ${mes(ma)}${anio(ya)}`;
  if (ya === yb && ma === mb) return `${da} ${db === da + 1 ? "y" : "al"} ${db} de ${mes(ma)}${anio(ya)}`;
  if (ya === yb) return `${da} de ${mes(ma)} al ${db} de ${mes(mb)}${anio(ya)}`;
  return `${da} de ${mes(ma)} de ${ya} al ${db} de ${mes(mb)} de ${yb}`;
}
const claveEvento = (ev) => normalizar(String(ev.nombre || "").trim());
function unirEventos(config = [], panel = []) {
  const delPanel = new Set(panel.map(claveEvento));
  return [...panel, ...config.filter((ev) => !delPanel.has(claveEvento(ev)))].filter((ev) => ev.nombre && !ev.oculto);
}
// Pasó si se marcó en el panel o si ya terminó su último día (hoy = AAAA-MM-DD).
function separarEventos(lista, hoy) {
  const fin = (ev) => ev.hasta || ev.desde || "";
  const pasado = (ev) => ev.pasado || (fin(ev) && fin(ev) < hoy);
  const orden = (ev) => ev.desde || fin(ev) || "9999"; // sin fecha: al final, después de los que tienen fecha
  return { proximos: lista.filter((ev) => !pasado(ev)).sort((x, y) => orden(x).localeCompare(orden(y))),
    pasados: lista.filter(pasado).sort((x, y) => fin(y).localeCompare(fin(x))) };
}

if (typeof module !== "undefined") module.exports = { PUNTOS_RETIRO, puntosActivos, listaO, textoFechas, unirEventos, separarEventos, textosEnvio, parseCsv, productosDesdeCsv, resumenPedido, montoSena, normalizar,
  quedanEnOferta, lineasOferta, leerPerfil, guardarPerfil, leerPedidos, guardarPedidos, guardarPedido, olvidarCuenta };
