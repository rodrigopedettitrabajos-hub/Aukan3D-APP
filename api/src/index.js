// Servidor de Aukan3D en Cloudflare Workers + D1 (SQLite).
// - Público: catálogo en CSV (lo lee la tienda) y alta de pedidos (precios recalculados acá).
// - Panel de gestión: ingreso con usuario y contraseña, y lectura/escritura de sus datos.
// Cada registro del panel se guarda como JSON en la tabla docs (col, id); ver schema.sql.

const COLECCIONES = ["productos", "clientes", "ventas", "gastos", "medios", "usuarios", "cajas", "mensajes", "resenas", "cupones", "avisos", "tareas", "materiales", "suscriptores", "novedades", "eventos", "proveedores"];
const MAX_ITEMS = 50, MAX_CANT = 99;

export default {
  // Respaldo semanal (wrangler.toml: [triggers] crons): copia de la base real en la tabla `respaldos`.
  async scheduled(evento, env, ctx) { ctx.waitUntil(Promise.all([respaldar(env), podarAuditoria(env), ...[env.DB, env.DB_PRUEBAS].filter(Boolean).map(podarLimites)])); },
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const origen = req.headers.get("Origin") || "";
    // "https://*.algo.dev" acepta cualquier subdominio (las vistas previas de Cloudflare Pages).
    const permitido = (env.ORIGENES || "").split(",").map((s) => s.trim()).some((o) =>
      o === origen || (o.startsWith("https://*.") && /^https:\/\/[a-z0-9-]+\./.test(origen) && origen.endsWith(o.slice(9)) && !/[/:@]/.test(origen.slice(8))));
    const cors = permitido ? { "Access-Control-Allow-Origin": origen, "Vary": "Origin" } : {};
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST",
        "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Max-Age": "86400" } });
    }
    try {
      // ?e=pruebas usa la base de pruebas (DB_PRUEBAS): datos de mentira para probar sin tocar los reales.
      const pruebas = url.searchParams.get("e") === "pruebas";
      if (pruebas && !env.DB_PRUEBAS) return json({ ok: false, error: "entorno" }, 503, cors);
      const r = await rutear(req, { ...(pruebas ? { ...env, DB: env.DB_PRUEBAS, DB_REAL: env.DB, PRUEBAS: true } : env), AQUI: url.origin, TIENDA: permitido ? origen : "", CTX: ctx }, url);
      for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
      return r;
    } catch (err) {
      console.error(err);
      return json({ ok: false, error: "servidor" }, 500, cors);
    }
  },
};

async function rutear(req, env, url) {
  const p = url.pathname, m = req.method;
  if (m === "GET" && p === "/api/productos.csv") return catalogoCsv(env, url);
  if (m === "GET" && p.startsWith("/api/fotos/")) return foto(env, p.slice(11).replace(/\.webp$/, ""));
  if (m === "POST" && p === "/api/pedidos") return nuevoPedido(req, env);
  if (m === "POST" && p === "/api/pedidos/estado") return estadoPedidos(req, env);
  if (m === "POST" && p === "/api/pedidos/liberar") return liberarPedido(req, env);
  if (m === "POST" && p === "/api/resenas") return nuevaResena(req, env);
  if (m === "GET" && p === "/api/cupon") return consultaCupon(req, env, url);
  if (m === "POST" && p === "/api/avisos") return nuevoAviso(req, env);
  if (m === "POST" && p === "/api/login") return login(req, env);
  if (m === "POST" && p === "/api/mp/aviso") return avisoMp(req, env, url);
  if (m === "GET" && p === "/api/tienda") return datosTienda(env, url);
  if (m === "GET" && p === "/api/push/clave") return json({ ok: true, clave: (await clavesPush(env)).publica });
  if (m === "POST" && p === "/api/push/alta") return altaPush(req, env);
  if (m === "POST" && p === "/api/push/ultimo") return ultimoPush(req, env);
  if (m === "POST" && p === "/api/novedades") return altaNovedades(req, env);
  if (m === "POST" && p === "/api/visita") return nuevaVisita(req, env);
  if (m === "POST" && p === "/api/novedades/baja") return bajaNovedades(req, env);
  if (p.startsWith("/api/dist/")) return portal(req, env, url, p, m);
  if (p === "/api/cuenta" || p.startsWith("/api/cuenta/")) return cuentaTienda(req, env, p, m);
  if (p.startsWith("/api/admin/")) {
    const quien = await sesionDe(req, env);
    if (!quien) return json({ ok: false, error: "sesion" }, 401);
    if (!(env.PRUEBAS ? quien.pruebas : quien.real)) return json({ ok: false, error: "entorno" }, 403);
    if (quien.cambiarClave && p !== "/api/admin/mi-clave") return json({ ok: false, error: "cambiar-clave" }, 403); // clave temporal: primero la cambia
    const ip = req.headers.get("CF-Connecting-IP") || "";
    // Acciones sueltas del panel: se anotan en la auditoría si salieron bien (lote anota las suyas adentro).
    const cuerpo = m === "POST" && ACCIONES[p] ? await req.clone().json().catch(() => ({})) : null;
    const r = await rutaAdmin(req, env, url, p, m, quien, ip);
    // cuerpo puede ser 0 o "" (falso en JS): igual se anota. Lo que no es un objeto se lee como {} (ej. "0" quita la credencial).
    if (cuerpo !== null && r.status === 200) await anotar(env, quien, ip, ...(await ACCIONES[p](cuerpo && typeof cuerpo === "object" ? cuerpo : {}, env, await r.clone().json())));
    return r;
  }
  return json({ ok: false, error: "no existe" }, 404);
}
async function rutaAdmin(req, env, url, p, m, quien, ip) {
  const no = () => json({ ok: false, error: "permiso" }, 403);
  if (m === "GET" && p === "/api/admin/auditoria") return quien.permisos.includes("accesos") ? verAuditoria(env, url, quien) : no();
  if (m === "POST" && p === "/api/admin/mi-clave") return cambiarMiClave(req, env, quien);
  if (m === "GET" && p === "/api/admin/datos") return datos(env, Number(url.searchParams.get("desde")) || 0, quien);
  if (m === "POST" && p === "/api/admin/lote") return lote(req, env, quien, ip);
  if (m === "POST" && p === "/api/admin/numero") return json({ ok: true, numero: await contador(env) });
  if (m === "POST" && p === "/api/admin/push/alta") return altaPushPanel(req, env, quien);
  if (m === "POST" && p === "/api/admin/novedades") return quien.permisos.includes("mensajes") ? enviarNovedad(req, env, quien) : no();
  if (m === "GET" && p === "/api/admin/visitas") return quien.permisos.includes("reportes") ? visitas(env, url) : no();
  if (m === "GET" && p === "/api/admin/novedades") {
    if (!quien.permisos.includes("mensajes")) return no();
    await tablaPush(env);
    return json({ ok: true, celulares: (await env.DB.prepare("SELECT COUNT(DISTINCT endpoint) AS n FROM push WHERE numero = 'novedades'").first()).n });
  }
  if (p.startsWith("/api/admin/respaldos")) {
    // El respaldo lleva todo (WhatsApp y correo de clientes, gastos, costos): pide Accesos y Reportes, que ve todo eso.
    if (!quien.permisos.includes("accesos") || !quien.permisos.includes("reportes")) return no();
    if (env.PRUEBAS) return json({ ok: false, error: "entorno" }, 400); // solo la base real
    if (m === "GET" && p === "/api/admin/respaldos") return json({ ok: true, respaldos: await listaRespaldos(env) });
    if (m === "POST" && p === "/api/admin/respaldos") { await respaldar(env); return json({ ok: true, respaldos: await listaRespaldos(env) }); }
    if (m === "GET" && /^\/api\/admin\/respaldos\/\d{4}-\d{2}-\d{2}$/.test(p)) { await anotar(env, quien, ip, "Bajó un respaldo", p.slice(-10)); return respaldo(env, p.slice(-10)); }
  }
  if (m === "GET" && p === "/api/admin/estado") return quien.permisos.includes("base") ? estadoBases(env) : no();
  if (p.startsWith("/api/admin/mp/cobro") || p === "/api/admin/mp/pedido") { if (!puedeCobrar(quien)) return no(); }
  else if (p.startsWith("/api/admin/mp") && !quien.permisos.includes("mp")) return no();
  if (m === "GET" && p === "/api/admin/mp") return estadoMp(env);
  if (m === "POST" && p === "/api/admin/mp") return guardarMp(req, env);
  if (m === "POST" && p === "/api/admin/mp/cobro") return cobroMp(req, env);
  if (m === "GET" && p === "/api/admin/mp/pedido") return pagosMpPedido(env, url.searchParams.get("n"));
  if (p.startsWith("/api/admin/distribuidores") && !quien.permisos.includes("accesos")) return no();
  if (m === "GET" && p === "/api/admin/distribuidores") return json({ ok: true, accesos: (await cuentasDist(env)).map(sinClave), invitaciones: await invitacionesDist(env) });
  // La invitación abre los datos del distribuidor (WhatsApp, correo, zona): pide también ver clientes.
  if (m === "POST" && p === "/api/admin/distribuidores/invitar") return algunoDe(quien, VE_CLIENTES) ? invitarDist(req, env) : no();
  if (m === "POST" && p === "/api/admin/distribuidores") return accesoDist(req, env);
  if (m === "POST" && p === "/api/admin/distribuidores/quitar") return quitarAccesoDist(req, env);
  if (m === "GET" && p === "/api/admin/tickets") return listaTickets(env, quien);
  if (m === "GET" && /^\/api\/admin\/tickets\/\d+$/.test(p)) return verTicket(env, quien, Number(p.slice(19)));
  if (m === "POST" && p === "/api/admin/tickets") return nuevoTicket(req, env, quien);
  if (m === "POST" && p === "/api/admin/tickets/cambiar") return cambiarTicket(req, env, quien);
  if (p.startsWith("/api/admin/cuentas") && !quien.permisos.includes("accesos")) return no();
  if (m === "GET" && p === "/api/admin/cuentas") return listarCuentas(env);
  if (m === "POST" && p === "/api/admin/cuentas") return guardarCuenta(req, env, quien);
  if (m === "POST" && p === "/api/admin/cuentas/clave") return reiniciarClave(req, env, quien);
  if (m === "POST" && p === "/api/admin/cuentas/borrar") return borrarCuenta(req, env, quien);
  return json({ ok: false, error: "no existe" }, 404);
}

// ---------- utilidades ----------
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });
const limpio = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const digitos = (t) => String(t || "").replace(/\D/g, "");
// Mismo celular escrito de dos formas ("099 123 456" y "+598 99 123 456"): se comparan los últimos 8 números.
const mismoCel = (a, b) => digitos(a).length >= 8 && digitos(a).slice(-8) === digitos(b).slice(-8);
async function leerJson(req, max = 2_000_000) {
  const t = await req.text();
  if (t.length > max) throw new Error("grande");
  return JSON.parse(t);
}
// Las fotos subidas (base64, ~200 KB cada una) llegan como "data:" a secas: con muchas, leerlas pasaría los 10 ms de CPU del plan gratis.
// Alcanza para saber que es una foto subida (se sirve en /api/fotos/...). Quien necesita la foto la pide aparte (foto()).
async function docs(env, col) {
  const { results } = await env.DB.prepare(`SELECT CASE WHEN json_type(d, '$.masFotos') = 'array' THEN json_set(d, '$.masFotos',
      json((SELECT json_group_array(CASE WHEN value LIKE 'data:%' THEN 'data:' ELSE value END) FROM (SELECT value FROM json_each(d, '$.masFotos') ORDER BY key))))
    ELSE d END AS data FROM (SELECT CASE WHEN json_extract(data, '$.foto') LIKE 'data:%' THEN json_set(data, '$.foto', 'data:') ELSE data END AS d
    FROM docs WHERE col = ?)`).bind(col).all();
  return results.map((r) => JSON.parse(r.data));
}
const guardarDoc = (env, col, id, data, ahora = Date.now()) =>
  env.DB.prepare("INSERT INTO docs (col, id, data, actualizado) VALUES (?, ?, ?, ?) ON CONFLICT (col, id) DO UPDATE SET data = excluded.data, actualizado = excluded.actualizado")
    .bind(col, String(id), JSON.stringify(data), ahora);
async function contador(env, nombre = "venta") {
  const r = await env.DB.prepare("UPDATE contadores SET n = n + 1 WHERE nombre = ? RETURNING n").bind(nombre).first();
  return r.n;
}
// Límite simple por clave (WhatsApp o IP): n intentos cada `ventana` ms.
async function pasaLimite(env, clave, n, ventana) {
  const ahora = Date.now();
  const r = await env.DB.prepare(`INSERT INTO limites (clave, n, hasta) VALUES (?1, 1, ?2)
      ON CONFLICT (clave) DO UPDATE SET n = CASE WHEN hasta < ?3 THEN 1 ELSE n + 1 END, hasta = CASE WHEN hasta < ?3 THEN ?2 ELSE hasta END
      RETURNING n`).bind(clave, ahora + ventana, ahora).first();
  return r.n <= n;
}

// Los límites vencidos ya no sirven (cada IP deja una fila): el cron del lunes los borra.
const podarLimites = (db) => db.prepare("DELETE FROM limites WHERE hasta < ?").bind(Date.now()).run();

// ---------- catálogo público ----------
async function catalogoCsv(env, url) {
  const campo = (v) => { const t = String(v ?? ""); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const cols = ["id", "categoria", "subcategoria", "nombre", "precio", "foto", "activo", "tamano", "material", "ficha", "portada", "oferta", "quedan"];
  const lista = (await docs(env, "productos")).filter((p) => p.activo && !p._borrado).sort((a, b) => (+a.id || 0) - (+b.id || 0));
  const fotoDe = (p) => [fotoPublica(p, url), ...masFotosPublicas(p, url)].filter(Boolean).join("|");
  const csv = [cols.join(","), ...lista.map((p) => cols.map((c) =>
    campo(c === "activo" ? "SI" : c === "foto" ? fotoDe(p) : c === "precio" ? p.precio || "" : c === "ficha" ? fichaPublica(p) : c === "portada" ? (p.portada ? "SI" : "")
      : c === "oferta" ? (quedanEnOferta(p) ? p.oferta.precio : "") : c === "quedan" ? quedanEnOferta(p) || "" : p[c])).join(","))].join("\r\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}
// Las fotos subidas desde el panel (data:) se sirven en /api/fotos/<id>.webp; las demás son archivos de la tienda.
const fotoPublica = (p, url) => (String(p.foto || "").startsWith("data:") ? `${url.origin}/api/fotos/${encodeURIComponent(p.id)}.webp?v=${p.fotoV || 1}` : p.foto || "");
// Fotos extra (V1.29, campo masFotos): la 2.ª se sirve en /api/fotos/<id>/2.webp, la 3.ª en /3.webp…
const masFotosPublicas = (p, url) => (Array.isArray(p.masFotos) ? p.masFotos : []).slice(0, 9).map((f, i) => String(f || "").startsWith("data:")
  ? `${url.origin}/api/fotos/${encodeURIComponent(p.id)}/${i + 2}.webp?v=${p.fotoV || 1}` : /^(https:\/\/|fotos\/)[^|]*$/.test(f || "") ? limpio(f, 300) : "");
// Ficha técnica para la tienda: solo los datos que el panel marcó como públicos, en texto ("Peso: 120 g | Colores: 3").
const decimal = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
const FICHA = { gramos: ["Peso", (n) => (n >= 1000 ? `${String(Math.round(n / 10) / 100).replace(".", ",")} kg` : `${Math.round(n)} g`)], metros: ["Filamento usado", (n) => `${decimal(n)} m`],
  minutos: ["Tiempo de impresión", (n) => [Math.floor(n / 60) && `${Math.floor(n / 60)} h`, n % 60 && `${Math.round(n % 60)} min`].filter(Boolean).join(" ")], colores: ["Colores", (n) => String(Math.round(n))] };
// Con los colores elegidos en el panel, se nombran ("Colores: Rojo, Naranja y Amarillo") en lugar de contarlos.
const listaY = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l.at(-1) : l[0] || "");
export function fichaPublica(p) {
  const f = p.ficha && typeof p.ficha === "object" ? p.ficha : {};
  const tonos = (Array.isArray(f.tonos) ? f.tonos : []).map((t) => limpio(t, 24).replace(/[|,\s]+/g, " ").trim()).filter(Boolean).slice(0, 15);
  return (Array.isArray(f.publica) ? f.publica : []).filter((k) => FICHA[k] && (+f[k] > 0 || (k === "colores" && tonos.length)))
    .map((k) => (k === "colores" && tonos.length ? `Colores: ${listaY(tonos)}` : `${FICHA[k][0]}: ${FICHA[k][1](+f[k])}`)).join(" | ");
}
async function foto(env, id) {
  const extra = !id.startsWith("evento/") && id.match(/^(.+)\/(\d)$/); // "12/2" = segunda foto del producto 12
  const [col, clave] = id.startsWith("evento/") ? ["eventos", id.slice(7)] : ["productos", extra ? extra[1] : id];
  let idDoc;
  try { idDoc = decodeURIComponent(clave); } catch { return new Response("No existe", { status: 404 }); } // "%zz" mal escrito
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col = ? AND id = ?").bind(col, idDoc).first();
  const d = r && JSON.parse(r.data), f = extra ? d?.masFotos?.[extra[2] - 2] : d?.foto;
  if (typeof f !== "string" || !f.startsWith("data:image/webp;base64,")) return new Response("No existe", { status: 404 });
  const bytes = Uint8Array.from(atob(f.slice(23)), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400" } });
}

// ---------- uso de las bases (solo usuario dev) ----------
// Tamaño (D1 lo informa en meta.size_after) y registros por colección. Las lecturas/escrituras del día solo están en el tablero de Cloudflare.
async function usoBase(db) {
  if (!db) return null;
  const r = await db.prepare(`SELECT col, COUNT(*) AS n, SUM(CASE WHEN data LIKE '%"_borrado":true%' THEN 1 ELSE 0 END) AS borrados,
      SUM(LENGTH(data)) AS bytes, SUM(CASE WHEN col = 'productos' AND data LIKE '%"foto":"data:%' THEN 1 ELSE 0 END) AS fotos FROM docs GROUP BY col`).all();
  return { tamano: r.meta?.size_after ?? null, colecciones: r.results.map((x) => ({ col: x.col, n: x.n, borrados: x.borrados, bytes: x.bytes, fotos: x.fotos })) };
}
// Plan de Brevo (correos que quedan). Si la clave no tiene permiso para leer la cuenta, Brevo da 401: se avisa en el panel.
async function usoBrevo(env) {
  if (!env.BREVO_API_KEY) return { error: "sin-clave" };
  try {
    const r = await fetch((env.BREVO_API || "https://api.brevo.com") + "/v3/account", { headers: { "api-key": String(env.BREVO_API_KEY).trim(), Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    if (r.status === 401 || r.status === 403) return { error: "permiso" };
    if (!r.ok) return { error: "brevo" };
    const j = await r.json();
    return { planes: (j.plan || []).map((x) => ({ tipo: x.type, creditos: x.credits, clase: x.creditsType, vence: x.endDate || "" })) };
  } catch { return { error: "brevo" }; }
}
async function estadoBases(env) {
  const [real, pruebas, correos] = await Promise.all([usoBase(env.DB_REAL || env.DB), usoBase(env.DB_PRUEBAS), usoBrevo(env)]);
  return json({ ok: true, limite: 500 * 1024 * 1024, real, pruebas, correos });
}

// ---------- datos públicos para la tienda (envíos y negocio, se editan en el panel) ----------
const PUBLICOS = ["negocio", "direccion", "horario", "redes", "agencias", "costo", "plazo", "retiro"];
async function datosTienda(env, url) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'mensajes' AND id = 'negocio'").first();
  const d = r ? JSON.parse(r.data) : {};
  return json({ ok: true, ...Object.fromEntries(PUBLICOS.map((k) => [k, limpio(d[k], 300)])), resenas: await resenasPublicas(env), listos: await productosListos(env), populares: await productosPopulares(env), eventos: await eventosPublicos(env, url), promo: await cuponPromo(env),
    ...(Array.isArray(d.puntos) ? { puntos: d.puntos.filter((x) => x && x.activo !== false && x.nombre).slice(0, 30).map((x) => limpio(x.nombre, 80)) } : {}) },
    200, { "Cache-Control": "public, max-age=60" });
}
// Eventos que se cargan en el panel. Los ocultos van solo con el nombre, para tapar uno de igual nombre en config.js.
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
async function eventosPublicos(env, url) {
  return (await docs(env, "eventos")).filter((e) => !e._borrado && e.nombre).slice(0, 100).map((e) => e.oculto ? { nombre: limpio(e.nombre, 80), oculto: true } : {
    nombre: limpio(e.nombre, 80), lugar: limpio(e.lugar, 120), horario: limpio(e.horario, 80), detalle: limpio(e.detalle, 120), mapa: limpio(e.mapa, 160),
    desde: FECHA_ISO.test(e.desde) ? e.desde : "", hasta: FECHA_ISO.test(e.hasta) ? e.hasta : "", pasado: !!e.pasado,
    foto: String(e.foto || "").startsWith("data:") ? `${url.origin}/api/fotos/evento/${encodeURIComponent(e.id)}.webp?v=${e.fotoV || 1}` : /^(https:\/\/|fotos\/)/.test(e.foto || "") ? limpio(e.foto, 300) : "" });
}
// Productos con stock hecho (entrega inmediata): solo los ids, sin cantidades.
async function productosListos(env) {
  const { results } = await env.DB.prepare(`SELECT id FROM docs WHERE col = 'productos' AND json_extract(data, '$.stock') > 0
    AND json_extract(data, '$.activo') = 1 AND json_extract(data, '$._borrado') IS NULL`).all();
  return results.map((x) => x.id);
}
// Orden "Popular" de la tienda: ids de los productos más vendidos (unidades), sin cantidades.
// Recorre todas las ventas, así que se guarda 10 minutos por instancia del Worker (cada visita a la tienda lo pide).
// shortcut: memoria por instancia (en workers.dev no hay Cache API); con el Worker en un dominio propio se puede pasar a caches.default.
const POPULARES = new Map(); // base -> { hasta, ids }
async function productosPopulares(env) {
  const guardado = POPULARES.get(env.DB);
  if (guardado && guardado.hasta > Date.now()) return guardado.ids;
  const { results } = await env.DB.prepare(`SELECT json_extract(i.value, '$.id') AS pid, SUM(json_extract(i.value, '$.cant')) AS n
    FROM docs d, json_each(d.data, '$.items') i WHERE d.col = 'ventas' AND json_extract(d.data, '$._borrado') IS NULL
    AND json_extract(i.value, '$.id') IS NOT NULL AND json_extract(i.value, '$.id') != ? GROUP BY pid ORDER BY n DESC LIMIT 300`).bind(DESCUENTO).all();
  const ids = results.map((x) => String(x.pid));
  POPULARES.set(env.DB, { hasta: Date.now() + 600_000, ids });
  return ids;
}
// "Avisame cuando esté listo": el cliente deja su WhatsApp en un producto sin stock; el panel le avisa cuando se carga stock.
async function nuevoAviso(req, env) {
  let b;
  try { b = await leerJson(req, 2_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const nombre = limpio(b.nombre, 60), whatsapp = limpio(b.whatsapp, 20), id = limpio(b.id, 40);
  if (b.web || !nombre || !/^\+?[0-9 ]{8,20}$/.test(whatsapp) || !/^[\w.-]{1,40}$/.test(id)) return json({ ok: false, error: "datos" }, 400);
  if (!(await pasaLimite(env, "av:" + (req.headers.get("CF-Connecting-IP") || ""), 10, 600_000))) return json({ ok: false, error: "limite" }, 429);
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'productos' AND id = ?").bind(id).first();
  const p = r && JSON.parse(r.data);
  if (!p || p._borrado || !p.activo) return json({ ok: false, error: "producto" }, 400);
  const doc = { id: `${id}-${digitos(whatsapp)}`.slice(0, 60), producto: id, nombre, whatsapp, fecha: new Date().toISOString(), avisado: "" };
  await guardarDoc(env, "avisos", doc.id, doc).run(); // el mismo WhatsApp en el mismo producto: se reemplaza
  return json({ ok: true });
}
// Reseñas para la tienda: solo estrellas, comentario, nombre de pila, fecha y qué productos eran. Las ocultas en el panel no salen.
async function resenasPublicas(env) {
  const { results } = await env.DB.prepare("SELECT data FROM docs WHERE col = 'resenas'").all();
  const lista = results.map((x) => JSON.parse(x.data)).filter((x) => !x._borrado && !x.oculta && x.estrellas >= 1)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 200);
  if (!lista.length) return [];
  const ventas = new Map((await docsPorId(env, "ventas", lista.map((x) => String(x.numero)))).map((x) => [x.id, JSON.parse(x.data)]));
  const ids = [...new Set(lista.map((x) => String(x.cliente)))];
  const nombres = new Map((await docsPorId(env, "clientes", ids)).map((x) => [x.id, String(JSON.parse(x.data).nombre || "").trim().split(/\s+/)[0]]));
  return lista.map((x) => ({ estrellas: x.estrellas, comentario: limpio(x.comentario, 500), fecha: String(x.fecha).slice(0, 10),
    nombre: limpio(nombres.get(String(x.cliente)), 30), productos: (ventas.get(String(x.numero))?.items || []).map((i) => String(i.id)).slice(0, 20) }));
}

// ---------- estado de pedidos para "Mis pedidos" de la tienda ----------
// El número es correlativo, así que además pide el WhatsApp del pedido; solo devuelve el estado (ningún dato personal).
async function estadoPedidos(req, env) {
  let body;
  try { body = await leerJson(req, 10_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const ip = req.headers.get("CF-Connecting-IP") || "";
  if (!(await pasaLimite(env, "est:" + ip, 60, 600_000))) return json({ ok: false, error: "limite" }, 429);
  const estados = {}, pagos = {};
  for (const v of await pedidosDelCliente(env, body.pedidos)) {
    estados[v.numero] = v.estado;
    // Pagos para el comprobante del cliente: de Mercado Pago va el N° de operación; el medio interno no sale.
    pagos[v.numero] = (v.pagos || []).map((x) => ({ fecha: x.fecha, monto: x.monto, ...(x.mp ? { mp: String(x.mp) } : {}) }));
  }
  return json({ ok: true, estados, pagos });
}

// V2.06: el cliente hizo el pedido, no pagó y volvió a la tienda. Sus unidades en oferta vuelven al producto ya, para que el
// descuento siga a la vista (antes quedaban tomadas hasta que vencía el link, 7 días). El pedido queda, por si igual lo paga.
// Mismo control que "Mis pedidos": número + WhatsApp. La marca ofertaDevuelta se pone en la misma consulta: no se devuelve dos veces.
async function liberarPedido(req, env) {
  let b;
  try { b = await leerJson(req, 5_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  if (!(await pasaLimite(env, "lib:" + (req.headers.get("CF-Connecting-IP") || ""), 30, 600_000))) return json({ ok: false, error: "limite" }, 429);
  const [v] = await pedidosDelCliente(env, [{ numero: b.numero, whatsapp: b.whatsapp }]);
  const ofertas = v?.espera && !v.ofertaDevuelta ? (v.items || []).filter((i) => i.oferta).map((i) => ({ id: String(i.id), precio: i.precio, cant: i.cant })) : [];
  if (!ofertas.length) return json({ ok: true, devueltas: 0 });
  const marcado = await env.DB.prepare(`UPDATE docs SET data = json_set(data, '$.ofertaDevuelta', json('true')) WHERE col = 'ventas' AND id = ?
    AND json_extract(data, '$.espera') = 1 AND json_extract(data, '$.ofertaDevuelta') IS NULL RETURNING id`).bind(String(v.numero)).first();
  if (!marcado) return json({ ok: true, devueltas: 0 });
  await devolverOferta(env, ofertas, Date.now());
  return json({ ok: true, devueltas: ofertas.reduce((s, x) => s + x.cant, 0) });
}

// ---------- reseñas: el cliente califica un pedido entregado (mismo control: número + WhatsApp del pedido) ----------
// Una por pedido (id = número); si la manda de nuevo, la reemplaza.
async function nuevaResena(req, env) {
  let b;
  try { b = await leerJson(req, 5_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  if (!(await pasaLimite(env, "res:" + (req.headers.get("CF-Connecting-IP") || ""), 10, 600_000))) return json({ ok: false, error: "limite" }, 429);
  const estrellas = Number(b.estrellas), comentario = limpio(b.comentario, 500);
  if (!Number.isInteger(estrellas) || estrellas < 1 || estrellas > 5) return json({ ok: false, error: "estrellas" }, 400);
  const [v] = await pedidosDelCliente(env, [{ numero: b.numero, whatsapp: b.whatsapp }]);
  if (!v) return json({ ok: false, error: "pedido" }, 404);
  if (v.estado < 4) return json({ ok: false, error: "sin-entregar" }, 409);
  // Si el negocio la ocultó, sigue oculta aunque el cliente la mande de nuevo.
  const vieja = await env.DB.prepare("SELECT json_extract(data, '$.oculta') AS o FROM docs WHERE col = 'resenas' AND id = ?").bind(String(v.numero)).first();
  const resena = { id: String(v.numero), numero: v.numero, cliente: v.cliente, estrellas, comentario, fecha: new Date().toISOString(), ...(vieja?.o ? { oculta: true } : {}) };
  await guardarDoc(env, "resenas", resena.id, resena).run();
  return json({ ok: true });
}

// ---------- códigos de descuento ----------
// Cupón: { id = código en mayúsculas, tipo "%" o "$", valor, vence "AAAA-MM-DD" o "", max usos (0 = sin límite), activo, acumula }.
// Sin acumula (V1.73) el código no descuenta las unidades en oferta: solo lo que va a precio normal.
// Los usos se cuentan en las ventas que lo llevan (cupon), así no hay contador que se pise entre dispositivos.
const DESCUENTO = "descuento"; // id del renglón de descuento dentro de los items de la venta
const hoyUy = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10); // Montevideo, UTC-3
const descuentoDe = (c, items) => { const total = items.reduce((s, i) => s + (c.acumula || !i.oferta ? i.precio * i.cant : 0), 0);
  return Math.min(c.tipo === "%" ? Math.round((total * c.valor) / 100) : c.valor, total); };
// Usos de un cupón: los pedidos confirmados y los que esperan el pago desde hace menos de 2 horas, salvo los del mismo cliente
// (si una clienta no terminó de pagar y vuelve a intentar, no le dice "agotado"). Misma condición al contar y al guardar el pedido.
const USOS_CUPON = `col = 'ventas' AND json_extract(data, '$.cupon') = ?1 AND json_extract(data, '$._borrado') IS NULL
  AND (json_extract(data, '$.espera') IS NULL OR (actualizado > ?2 AND json_extract(data, '$.cliente') IS NOT ?3))`;
const ESPERA_CUPON = 2 * 3600_000;
async function cuponValido(env, codigo, cliente = null) {
  const id = String(codigo || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(id)) return { error: "no-existe" };
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'cupones' AND id = ?").bind(id).first();
  const c = r && JSON.parse(r.data);
  if (!c || c._borrado || !c.activo || !(c.valor > 0) || (c.tipo === "%" && c.valor > 100)) return { error: "no-existe" };
  if (c.vence && c.vence < hoyUy()) return { error: "vencido" };
  if (c.max > 0) {
    // Cuentan también los pedidos que esperan el pago: si no, varios pedidos sin pagar usan un cupón de 1 uso.
    const u = await env.DB.prepare(`SELECT COUNT(*) AS n FROM docs WHERE ${USOS_CUPON}`).bind(id, Date.now() - ESPERA_CUPON, cliente).first();
    if (u.n >= c.max) return { error: "agotado" };
  }
  return { cupon: { codigo: id, tipo: c.tipo === "%" ? "%" : "$", valor: Math.round(c.valor), ...(c.acumula === true ? { acumula: true } : {}) }, max: c.max > 0 ? Math.round(c.max) : 0 };
}
// Cupón que la tienda ofrece en una ventana al entrar (V1.72): el marcado "promo" en el panel, solo si hoy vale.
async function cuponPromo(env) {
  const r = await env.DB.prepare("SELECT id, json_extract(data, '$.vence') AS vence FROM docs WHERE col = 'cupones' AND json_extract(data, '$.promo') = 1 AND json_extract(data, '$.activo') = 1 AND json_extract(data, '$._borrado') IS NULL ORDER BY actualizado DESC LIMIT 1").first();
  const v = r && (await cuponValido(env, r.id)).cupon;
  return v ? { ...v, vence: FECHA_ISO.test(r.vence) ? r.vence : "" } : null;
}
async function consultaCupon(req, env, url) {
  if (!(await pasaLimite(env, "cup:" + (req.headers.get("CF-Connecting-IP") || ""), 30, 600_000))) return json({ ok: false, error: "limite" }, 429);
  const r = await cuponValido(env, url.searchParams.get("c"));
  return json(r.cupon ? { ok: true, ...r.cupon } : { ok: false, error: r.error });
}

// Unidades en oferta (V1.34): igual que quedanEnOferta() y lineasOferta() de catalogo.js.
export const quedanEnOferta = (p) => (p.oferta?.precio > 0 && p.oferta.precio < p.precio ? Math.max(Math.min(p.oferta.n || 0, p.stock || 0), 0) : 0);
export function lineasOferta(p, cant) {
  const a = Math.min(cant, quedanEnOferta(p));
  return [a && { precio: p.oferta.precio, cant: a, oferta: true }, cant - a && { precio: p.precio, cant: cant - a }].filter(Boolean);
}

// ---------- pedido de la tienda ----------
async function nuevoPedido(req, env) {
  let body;
  try { body = await leerJson(req, 50_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const c = body.cliente || {};
  const nombre = limpio(c.nombre, 80), whatsapp = limpio(c.whatsapp, 20);
  if (c.web || !nombre || !/^\+?[0-9 ]{8,20}$/.test(whatsapp)) return json({ ok: false, error: "datos" }, 400); // web: campo trampa
  // Límite por conexión, no por WhatsApp: con el WhatsApp de otra persona se le podían bloquear los pedidos.
  if (!(await pasaLimite(env, "ped:" + (req.headers.get("CF-Connecting-IP") || ""), 20, 600_000))) return json({ ok: false, error: "limite" }, 429);
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > MAX_ITEMS) return json({ ok: false, error: "items" }, 400);

  // Solicitud de presupuesto (V1.32): productos sin precio ("Ideas personalizadas"). Entra sin pago y el precio se carga en el panel.
  const presupuesto = body.presupuesto === true;
  // Precios desde la base, nunca desde el navegador.
  const catalogo = new Map((await docs(env, "productos")).filter((p) => !p._borrado).map((p) => [String(p.id), p]));
  const cants = new Map(); // la tienda manda el mismo producto en dos renglones si parte va en oferta
  for (const i of body.items) {
    const p = catalogo.get(String(i.id));
    if (!p || !p.activo || (p.precio > 0) === presupuesto) return json({ ok: false, error: "producto" }, 400); // sin mezclar con precio y a cotizar
    cants.set(p, Math.min((cants.get(p) || 0) + Math.max(parseInt(i.cant, 10) || 0, 1), MAX_CANT));
  }
  // Cliente: el mismo si ya compró con ese WhatsApp (se guarda más abajo, cuando se sabe si el pedido espera el pago).
  const tel = digitos(whatsapp), ahora = Date.now();
  let cli = (await docs(env, "clientes")).find((x) => !x._borrado && mismoCel(x.whatsapp, tel));
  let cupon = null;
  const pedido = body.cupon && !presupuesto ? await cuponValido(env, body.cupon, cli?.id ?? null) : null;
  if (pedido && !pedido.cupon) return json({ ok: false, error: "cupon", motivo: pedido.error }, 400);
  const items = [], tomadas = [];
  for (const [p, cant] of cants) {
    const nombre = String(p.nombre).slice(0, 120);
    if (presupuesto) { items.push({ id: String(p.id), nombre, precio: 0, cant, cotizar: true }); continue; }
    // Unidades en oferta: se restan en la base en una sola consulta, solo si todavía quedan (dos pedidos a la vez no se llevan la misma).
    let a = Math.min(cant, quedanEnOferta(p));
    if (a && !(await env.DB.prepare(`UPDATE docs SET data = json_set(data, '$.oferta.n', json_extract(data, '$.oferta.n') - ?1), actualizado = ?2
        WHERE col = 'productos' AND id = ?3 AND json_extract(data, '$.oferta.n') >= ?1 RETURNING id`).bind(a, ahora, String(p.id)).first())) a = 0;
    if (a) tomadas.push({ id: String(p.id), precio: p.oferta.precio, cant: a });
    if (a) items.push({ id: String(p.id), nombre: nombre + " (oferta)", precio: p.oferta.precio, cant: a, oferta: true });
    if (cant - a) items.push({ id: String(p.id), nombre, precio: p.precio, cant: cant - a });
  }
  if (pedido) {
    const d = descuentoDe(pedido.cupon, items);
    if (d > 0) { cupon = pedido.cupon.codigo; items.push({ id: DESCUENTO, nombre: `Descuento ${cupon}`, precio: -d, cant: 1 }); }
  }
  const total = items.reduce((s, i) => s + i.precio * i.cant, 0);
  const sena = c.modo !== "total";
  const aPagar = sena ? Math.ceil(total / 2) : total; // igual que montoSena() de la tienda

  const numero = await contador(env);
  const pago = presupuesto ? "" : await linkPago(env, sena ? [{ title: `Seña 50% pedido AUKAN-${numero}`, quantity: 1, unit_price: aPagar, currency_id: "UYU" }]
    : cupon ? [{ title: `Pedido AUKAN-${numero}`, quantity: 1, unit_price: total, currency_id: "UYU" }] // Mercado Pago no acepta renglones negativos
    : items.map((i) => ({ title: i.nombre, quantity: i.cant, unit_price: i.precio, currency_id: "UYU" })), referencia(env, numero), volverATienda(env), DIAS_ESPERA);
  // Cliente nuevo de un pedido que espera el pago: queda "pendiente" (el panel no lo ve) hasta que se paga; si nunca se paga, se borra con el pedido.
  if (!cli || cli.descatalogado || (cli.pendiente && !pago)) { // descatalogado que vuelve a comprar: vuelve a la lista
    if (cli) { delete cli.descatalogado; if (!pago) delete cli.pendiente; }
    else cli = { id: "c" + ahora.toString(36) + Math.random().toString(36).slice(2, 6), nombre, whatsapp, email: limpio(c.email, 120), zona: limpio(c.envio, 80), ...(pago ? { pendiente: true } : {}) };
    await guardarDoc(env, "clientes", cli.id, cli, ahora).run();
  }
  const entrega = limpio(c.entrega, 40) + (c.envio ? " · " + limpio(c.envio, 160) : "");
  const venta = { numero: String(numero), fecha: new Date(ahora).toISOString(), origen: "web", cliente: cli.id, vendedor: "", moneda: "UYU", items, pagos: [],
    estado: 0, sena, entrega, nota: limpio(c.comentario, presupuesto ? 1000 : 500), pago, ...(cupon ? { cupon } : {}), ...(presupuesto ? { presupuesto: true } : {}) };
  // Con link de Mercado Pago el pedido espera el pago: no aparece en el panel hasta que Mercado Pago avisa que se acreditó.
  // Sin link (no hay credencial o Mercado Pago no respondió) entra igual, para no perderlo, y el pago se coordina.
  if (pago) venta.espera = true;
  // Con cupón de usos limitados, el pedido se guarda solo si el cupón todavía tiene usos, en la misma consulta que cuenta
  // (así dos pedidos al mismo tiempo no se llevan el último uso).
  const guardado = pedido?.max && cupon
    ? await env.DB.prepare(`INSERT INTO docs (col, id, data, actualizado) SELECT 'ventas', ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM docs WHERE ${USOS_CUPON}) < ?7`)
      .bind(cupon, ahora - ESPERA_CUPON, cli.id, String(numero), JSON.stringify(venta), ahora, pedido.max).run()
    : await guardarDoc(env, "ventas", numero, venta, ahora).run();
  if (!guardado.meta.changes) {
    await devolverOferta(env, tomadas, ahora);
    return json({ ok: false, error: "cupon", motivo: "agotado" }, 400);
  }
  await limpiarSinPagar(env, ahora);
  const yo = body.cuenta ? await cuentaDePase(env, body.cuenta) : null; // pedido con sesión de Google: queda en su cuenta
  if (yo) await guardarCuentaWeb(env, { ...yo, pedidos: [String(numero), ...yo.pedidos] });
  return json({ ok: true, total, aPagar, sena, numero, pago, descuento: cupon ? -items.at(-1).precio : 0 });
}

// Unidades en oferta que se llevó un pedido que no siguió (cupón agotado, o nunca se pagó): vuelven a la oferta del producto.
const devolverOferta = (env, lista, ahora) => lista.length ? env.DB.batch(lista.map((x) => env.DB.prepare(`UPDATE docs SET data = json_set(data, '$.oferta',
    json_object('precio', COALESCE(json_extract(data, '$.oferta.precio'), ?1), 'n', COALESCE(json_extract(data, '$.oferta.n'), 0) + ?2)), actualizado = ?3
  WHERE col = 'productos' AND id = ?4 AND json_extract(data, '$._borrado') IS NULL`).bind(x.precio, x.cant, ahora, x.id))) : null;
// Pedidos que esperaban el pago y nunca se pagaron: se borran cuando vence su link (DIAS_ESPERA) más un día de margen.
// Devuelven sus unidades en oferta, y se va el cliente "pendiente" que no tiene otro pedido.
async function limpiarSinPagar(env, ahora) {
  const antes = ahora - (DIAS_ESPERA + 1) * 86400_000;
  const { results } = await env.DB.prepare(`DELETE FROM docs WHERE col = 'ventas' AND actualizado < ? AND data LIKE '%"espera":true%' RETURNING data`).bind(antes).all();
  const ofertas = results.map((r) => JSON.parse(r.data)).filter((v) => !v.ofertaDevuelta).flatMap((v) => (v.items || []).filter((i) => i.oferta).map((i) => ({ id: String(i.id), precio: i.precio, cant: i.cant })));
  await devolverOferta(env, ofertas, ahora);
  await env.DB.prepare(`DELETE FROM docs WHERE col = 'clientes' AND actualizado < ? AND json_extract(data, '$.pendiente') IS NOT NULL
    AND id NOT IN (SELECT CAST(json_extract(data, '$.cliente') AS TEXT) FROM docs WHERE col = 'ventas' AND json_extract(data, '$.cliente') IS NOT NULL)`).bind(antes).run();
}

// ---------- Mercado Pago ----------
// Dirección de vuelta tras pagar: la tienda que hizo el pedido, solo si es un origen permitido (ORIGENES).
// Referencia del pago: las dos bases numeran por separado y comparten la credencial, así que la de pruebas lleva "P-".
const referencia = (env, numero) => `AUKAN-${env.PRUEBAS ? "P-" : ""}${numero}`;
// Mercado Pago agrega ?collection_status=…&external_reference=… y la tienda muestra la ventana "Pedido recibido".
const volverATienda = (env) => (String(env.TIENDA || "").startsWith("https://") ? env.TIENDA + "/?pago=mp" : "");
// La credencial se carga desde el panel (o queda el secreto MP_ACCESS_TOKEN de wrangler), una por modo: la real (mp_token) y la de
// Modo pruebas (mp_token_pruebas), las dos en la base real. Nunca se devuelve al navegador: solo sus últimos 4 caracteres.
const mpApi = (env) => env.MP_API || "https://api.mercadopago.com"; // MP_API solo para pruebas locales
const baseAjustes = (env) => env.DB_REAL || env.DB;
// Tablas que se agregaron después de la primera versión: se crean si faltan, una sola vez por instancia del Worker.
const TABLAS = {
  ajustes: "CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL, actualizado INTEGER NOT NULL)",
  cuentas: "CREATE TABLE IF NOT EXISTS cuentas (usuario TEXT PRIMARY KEY, data TEXT NOT NULL, actualizado INTEGER NOT NULL)",
  respaldos: "CREATE TABLE IF NOT EXISTS respaldos (fecha TEXT NOT NULL, col TEXT NOT NULL, parte INTEGER NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (fecha, col, parte))",
  visitas: "CREATE TABLE IF NOT EXISTS visitas (dia TEXT NOT NULL, clave TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (dia, clave))",
  invitaciones: "CREATE TABLE IF NOT EXISTS invitaciones (token TEXT PRIMARY KEY, data TEXT NOT NULL, vence INTEGER NOT NULL)",
  auditoria: ["CREATE TABLE IF NOT EXISTS auditoria (id INTEGER PRIMARY KEY AUTOINCREMENT, fecha INTEGER NOT NULL, usuario TEXT NOT NULL, nombre TEXT NOT NULL, base TEXT NOT NULL, accion TEXT NOT NULL, detalle TEXT NOT NULL, ip TEXT NOT NULL)",
    "CREATE INDEX IF NOT EXISTS auditoria_fecha ON auditoria (fecha)"],
  tickets: "CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, fecha INTEGER NOT NULL, usuario TEXT NOT NULL, nombre TEXT NOT NULL, base TEXT NOT NULL, tipo TEXT NOT NULL, texto TEXT NOT NULL, estado TEXT NOT NULL, capturas TEXT NOT NULL, comentarios TEXT NOT NULL, actualizado INTEGER NOT NULL)",
  clientes_web: "CREATE TABLE IF NOT EXISTS clientes_web (id TEXT PRIMARY KEY, data TEXT NOT NULL, actualizado INTEGER NOT NULL)",
  push: "CREATE TABLE IF NOT EXISTS push (endpoint TEXT NOT NULL, numero TEXT NOT NULL, ultimo TEXT, actualizado INTEGER NOT NULL, PRIMARY KEY (endpoint, numero))",
};
const creadas = new WeakMap(); // base -> Set de tablas ya creadas
async function tabla(db, nombre) {
  if (!creadas.has(db)) creadas.set(db, new Set());
  const hechas = creadas.get(db);
  if (!hechas.has(nombre)) { for (const sql of [].concat(TABLAS[nombre])) await db.prepare(sql).run(); hechas.add(nombre); }
  return db;
}
const claveMp = (env) => (env.PRUEBAS ? "mp_token_pruebas" : "mp_token");
async function credencialMp(env) {
  const db = await tabla(baseAjustes(env), "ajustes");
  const r = await db.prepare("SELECT valor, actualizado FROM ajustes WHERE clave = ?").bind(claveMp(env)).first();
  if (r) return { token: r.valor, origen: "panel", actualizado: r.actualizado };
  if (env.PRUEBAS) { // sin una propia, Modo pruebas usa la real solo si es de prueba (TEST-): nunca cobra de verdad
    const real = await credencialMp({ ...env, PRUEBAS: false });
    return real.token.startsWith("TEST-") ? { ...real, deReal: true } : { token: "", origen: "", actualizado: null };
  }
  return { token: env.MP_ACCESS_TOKEN || "", origen: env.MP_ACCESS_TOKEN ? "secreto" : "", actualizado: null };
}
const pedirMp = (env, token, ruta) => fetch(mpApi(env) + ruta, { headers: { Authorization: "Bearer " + token } });
async function cuentaMp(env, token) {
  const res = await pedirMp(env, token, "/users/me");
  if (!res.ok) return null;
  const u = await res.json();
  return { id: u.id, nombre: u.nickname || "", email: u.email || "", pais: u.site_id || "", prueba: (u.tags || []).includes("test_user") };
}
async function estadoMp(env) {
  const { token, origen, actualizado, deReal } = await credencialMp(env);
  if (!token) return json({ ok: true, configurado: false });
  const [cuenta, pagos] = await Promise.all([cuentaMp(env, token).catch(() => null),
    pedirMp(env, token, "/v1/payments/search?sort=date_created&criteria=desc&limit=30").then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  return json({ ok: true, configurado: true, origen: deReal ? "real" : origen, actualizado, final: token.slice(-4), conectado: !!cuenta, cuenta,
    modo: token.startsWith("TEST-") || cuenta?.prueba ? "prueba" : "produccion",
    pagos: (pagos?.results || []).map((x) => ({ id: String(x.id), fecha: x.date_created, estado: x.status, detalle: x.status_detail || "",
      monto: x.transaction_amount, moneda: x.currency_id, referencia: String(x.external_reference || ""), medio: x.payment_method_id || "" })) });
}
// Estado en vivo de los cobros de Mercado Pago de un pedido (aprobados, pendientes, rechazados, devueltos), para Ver pedido.
async function pagosMpPedido(env, numero) {
  if (!/^\d{1,12}$/.test(numero || "")) return json({ ok: false, error: "invalido" }, 400);
  const { token } = await credencialMp(env);
  if (!token) return json({ ok: true, configurado: false, pagos: [] });
  const res = await pedirMp(env, token, `/v1/payments/search?sort=date_created&criteria=desc&limit=20&external_reference=${referencia(env, numero)}`).catch(() => null);
  if (!res?.ok) return json({ ok: false, error: "mp" }, 502);
  const r = await res.json();
  return json({ ok: true, configurado: true, pagos: (r.results || []).filter((x) => String(x.external_reference) === referencia(env, numero)).map((x) => ({
    id: String(x.id), fecha: x.date_created, estado: x.status, detalle: x.status_detail || "", monto: x.transaction_amount, moneda: x.currency_id,
    devuelto: x.transaction_amount_refunded || 0, medio: x.payment_method_id || "" })) });
}
async function guardarMp(req, env) {
  let body;
  try { body = await leerJson(req, 2_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const token = limpio(body.token, 300);
  const db = baseAjustes(env);
  await credencialMp(env); // crea la tabla si falta
  if (!token) { await db.prepare("DELETE FROM ajustes WHERE clave = ?").bind(claveMp(env)).run(); return estadoMp(env); }
  if (!/^(TEST|APP_USR)-[\w-]{20,}$/.test(token)) return json({ ok: false, error: "formato" }, 400);
  const cuenta = await cuentaMp(env, token).catch(() => null);
  if (!cuenta) return json({ ok: false, error: "rechazado" }, 400); // Mercado Pago no la acepta
  if (env.PRUEBAS && !token.startsWith("TEST-") && !cuenta.prueba) return json({ ok: false, error: "produccion" }, 400); // Modo pruebas no cobra de verdad
  await db.prepare("INSERT INTO ajustes (clave, valor, actualizado) VALUES (?, ?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor, actualizado = excluded.actualizado")
    .bind(claveMp(env), token, Date.now()).run();
  return estadoMp(env);
}

const totalDe = (v) => v.items.reduce((t, i) => t + i.precio * i.cant, 0);
const saldoDe = (v) => Math.max(totalDe(v) - v.pagos.reduce((t, x) => t + (x.devuelto ? 0 : x.monto), 0), 0);
const ventaDoc = async (env, numero) => {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'ventas' AND id = ?").bind(String(numero)).first();
  const v = r && JSON.parse(r.data);
  return v && !v._borrado ? v : null;
};
// QR desde el panel: link de pago por la seña o el saldo de un pedido (el monto lo valida el servidor contra el saldo).
async function cobroMp(req, env) {
  let body;
  try { body = await leerJson(req, 2_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const v = await ventaDoc(env, limpio(body.numero, 12));
  if (!v) return json({ ok: false, error: "pedido" }, 404);
  const monto = Math.round(Number(body.monto));
  if (!(monto >= 1 && monto <= saldoDe(v))) return json({ ok: false, error: "monto" }, 400);
  const titulo = body.sena ? `Seña 50 % pedido AUKAN-${v.numero}` : `Pedido AUKAN-${v.numero}`;
  const link = await linkPago(env, [{ title: titulo, quantity: 1, unit_price: monto, currency_id: v.moneda === "USD" ? "USD" : "UYU" }], referencia(env, v.numero));
  return link ? json({ ok: true, link }) : json({ ok: false, error: "mp" }, 502);
}
// Aviso de Mercado Pago (webhook). No se confía en lo que llega: se pide el pago a Mercado Pago con la credencial y,
// si está aprobado y es de un pedido, se anota una sola vez (por id de pago). Siempre responde 200 para que no reintente sin fin.
async function avisoMp(req, env, url) {
  const ip = req.headers.get("CF-Connecting-IP") || "";
  if (!(await pasaLimite(env, "mp:" + ip, 120, 600_000))) return json({ ok: false, error: "limite" }, 429);
  let body = {};
  try { body = await leerJson(req, 10_000); } catch { /* algunos avisos vienen solo en la dirección */ }
  const tipo = body.type || body.topic || url.searchParams.get("type") || url.searchParams.get("topic");
  const id = String((body.data && body.data.id) || url.searchParams.get("data.id") || url.searchParams.get("id") || "");
  if (tipo !== "payment" || !/^\d{1,20}$/.test(id)) return json({ ok: true, ignorado: true });
  const { token } = await credencialMp(env);
  if (!token) return json({ ok: true, ignorado: true });
  const res = await pedirMp(env, token, "/v1/payments/" + id).catch(() => null);
  if (res?.status === 404) return json({ ok: true, ignorado: true });
  // Mercado Pago no respondió: se contesta con error para que vuelva a avisar más tarde (si se contesta "ok", no reintenta y el pago se pierde).
  if (!res?.ok) return json({ ok: false, error: "mercadopago" }, 502);
  const x = await res.json();
  const numero = (String(x.external_reference || "").match(env.PRUEBAS ? /^AUKAN-P-(\d+)$/ : /^AUKAN-(\d+)$/) || [])[1]; // solo pagos de esta base
  if (numero && ["refunded", "charged_back"].includes(x.status)) return json({ ok: true, devuelto: await anotarDevolucion(env, numero, x) });
  if (x.status !== "approved" || !numero) return json({ ok: true, estado: x.status });
  return json({ ok: true, registrado: await anotarPagoMp(env, numero, x) });
}
// shortcut: si el panel guarda ese mismo pedido en el mismo segundo, queda la última escritura (igual que entre dos dispositivos).
async function anotarPagoMp(env, numero, x) {
  const v = await ventaDoc(env, numero);
  if (v && v.pagos.some((p) => p.mp === String(x.id))) return false; // ya anotado
  // Pago aprobado que no se puede anotar (pedido borrado o moneda distinta): queda en la Auditoría para revisarlo a mano.
  if (!v || (x.currency_id || "UYU") !== (v.moneda || "UYU")) {
    await anotarPagoRaro(env, "Pago sin pedido", `Pedido N° ${numero} ${v ? "en otra moneda" : "no existe"} · ${x.currency_id || ""} ${x.transaction_amount}`, x.id);
    return false;
  }
  const monto = Math.min(Math.round(x.transaction_amount), saldoDe(v));
  // Pagó de más (por ejemplo, el mismo link dos veces) y no quedaba saldo: queda en la Auditoría para devolverlo.
  if (!(monto > 0)) { await anotarPagoRaro(env, "Pago de más", `Pedido N° ${numero} ya estaba pagado · $ ${x.transaction_amount}`, x.id); return false; }
  const medios = (await docs(env, "medios")).filter((m) => !m._borrado);
  const medio = (medios.find((m) => /mercado ?pago/i.test(m.nombre)) || { id: "m3" }).id;
  v.pagos.push({ fecha: x.date_approved || x.date_created || new Date().toISOString(), medio, monto, mp: String(x.id) });
  const avanza = v.estado === 0;
  if (avanza) v.estado = 1;
  delete v.espera; // pagado: ahora sí entra al panel (llega como pedido nuevo)
  // Lo pagó después de volver a la tienda (liberarPedido): sus unidades en oferta se vuelven a restar, sin bajar de 0.
  // shortcut: si en el mismo instante otro cliente compró la última, esa oferta se vendió una vez de más (el stock igual manda).
  if (v.ofertaDevuelta) {
    delete v.ofertaDevuelta;
    const ofs = v.items.filter((i) => i.oferta);
    if (ofs.length) await env.DB.batch(ofs.map((i) => env.DB.prepare(`UPDATE docs SET data = json_set(data, '$.oferta.n', MAX(COALESCE(json_extract(data, '$.oferta.n'), 0) - ?1, 0))
      WHERE col = 'productos' AND id = ?2 AND json_extract(data, '$.oferta') IS NOT NULL`).bind(i.cant, String(i.id))));
  }
  await guardarDoc(env, "ventas", String(v.numero), v).run();
  await anotar(env, { usuario: "mercadopago", nombre: "Mercado Pago" }, "", "Registró un pago", `Pedido N° ${v.numero} · $ ${monto} · operación ${x.id}`);
  // Cliente nuevo que esperaba este pago: ahora sí entra a Clientes.
  await env.DB.prepare("UPDATE docs SET data = json_remove(data, '$.pendiente'), actualizado = ? WHERE col = 'clientes' AND id = ? AND json_extract(data, '$.pendiente') IS NOT NULL")
    .bind(Date.now(), String(v.cliente)).run();
  if (avanza) enSegundoPlano(env, avisarPush(env, v));
  // V2.08: aviso al celular de todo el equipo (como "Tarea nueva"), aunque el panel esté cerrado.
  enSegundoPlano(env, enviarPush(env, "numero LIKE 'panel:%'", [], { titulo: "Mercado Pago · Pago aprobado", texto: `Pedido N° ${v.numero}: Mercado Pago aprobó $ ${monto}.`,
    url: "admin/#ventas", tag: "pago-" + x.id }));
  return true;
}
// Pagos que no se anotan en el pedido (sin pedido, de más, devueltos): una fila en la Auditoría por operación (Mercado Pago avisa más de una vez).
async function anotarPagoRaro(env, accion, detalle, op) {
  const db = await tabla(baseAjustes(env), "auditoria");
  if (await db.prepare("SELECT 1 FROM auditoria WHERE accion = ? AND detalle LIKE ?").bind(accion, `%operación ${op}`).first()) return false;
  await anotar(env, { usuario: "mercadopago", nombre: "Mercado Pago" }, "", accion, `${detalle} · operación ${op}`);
  return true;
}
// Devolución o contracargo: el pedido no se toca solo (puede que ya se haya entregado); queda en la Auditoría y en la nota del pedido.
async function anotarDevolucion(env, numero, x) {
  const v = await ventaDoc(env, numero);
  const pago = v?.pagos.find((p) => p.mp === String(x.id));
  if (!pago) return false;
  if (!(await anotarPagoRaro(env, "Pago devuelto", `Pedido N° ${numero} · $ ${pago.monto} · ${x.status === "refunded" ? "devolución" : "contracargo"}`, x.id))) return false;
  pago.devuelto = true;
  await guardarDoc(env, "ventas", String(v.numero), v).run();
  return true;
}

// Cobro de Checkout Pro con los precios de la base. Devuelve el link o "" si no hay token o falla.
// dias: el link vence a los N días (los pedidos de la tienda sin pagar se borran después; sin vencer, un pago tardío no tendría pedido).
const DIAS_ESPERA = 6;
async function linkPago(env, items, referencia, volver = "", dias = 0) {
  const { token } = await credencialMp(env);
  if (!token) return "";
  const pref = { items, external_reference: referencia };
  if (dias) Object.assign(pref, { expires: true, expiration_date_to: new Date(Date.now() + dias * 86400_000).toISOString().replace("Z", "-00:00") });
  // Mercado Pago avisa cada pago a esta dirección (con ?e=pruebas si el pedido es de la base de pruebas). Solo https: en local no hay aviso.
  if (String(env.AQUI || "").startsWith("https://")) pref.notification_url = env.AQUI + "/api/mp/aviso" + (env.PRUEBAS ? "?e=pruebas" : "");
  // Sin payer.email: con una cuenta de prueba, un mail real del cliente hace fallar el pago ("una de las partes es de prueba").
  // Al terminar de pagar, Mercado Pago lo devuelve a "Mis pedidos" de la tienda (solo https).
  if (volver.startsWith("https://")) { pref.back_urls = { success: volver, pending: volver, failure: volver }; pref.auto_return = "approved"; }
  const res = await fetch(mpApi(env) + "/checkout/preferences", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", "X-Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify(pref),
  });
  if (!res.ok) { console.error("Mercado Pago", res.status, await res.text()); return ""; }
  const r = await res.json();
  return token.startsWith("TEST-") ? r.sandbox_init_point : r.init_point; // con credenciales de prueba sirve el de sandbox
}

// ---------- ingreso al panel ----------
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const texto = (s) => new TextEncoder().encode(s);
async function hmac(clave, datos) {
  const k = await crypto.subtle.importKey("raw", texto(clave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", k, texto(datos)));
}
// Formato del hash: pbkdf2$<iteraciones>$<sal base64>$<hash base64> (lo genera api/clave.mjs).
export async function claveCorrecta(clave, guardado) {
  const [tipo, iter, sal, hash] = String(guardado || "").trim().split("$"); // trim: PowerShell agrega un salto de línea al cargar el secreto
  if (tipo !== "pbkdf2" || !hash) return false;
  const k = await crypto.subtle.importKey("raw", texto(clave), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: deB64(sal), iterations: Number(iter) }, k, 256);
  return mismo(b64url(bits), hash.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
}
function mismo(a, b) { // comparación de tiempo constante
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// Cuentas del panel:
// - Fijas (secretos del Worker): la del negocio (ADMIN_USUARIO / ADMIN_CLAVE_HASH) y "dev" (DEV_CLAVE_HASH, entra también a pruebas).
// - Creadas desde el panel (pantalla Accesos): tabla `cuentas` de la base REAL, con permisos por sección y en qué base pueden entrar.
// Permisos: secciones del panel. "base", "mp" y "accesos" son de administración; el resto, del día a día.
export const PERMISOS = ["ventas", "feria", "pendientes", "clientes", "productos", "reportes", "usuarios", "medios", "mensajes", "reparto", "mp", "accesos", "base"];
// Qué permiso hace falta para escribir cada colección (alcanza con uno de la lista).
const ESCRIBE = { ventas: ["ventas", "feria", "pendientes"], clientes: ["clientes", "ventas", "feria"], productos: ["productos", "ventas", "feria"],
  gastos: ["reportes"], medios: ["medios"], usuarios: ["usuarios"], cajas: ["feria"], mensajes: ["mensajes"], resenas: ["reportes"], cupones: ["productos"], avisos: ["productos", "ventas"],
  tareas: ["ventas", "feria", "pendientes", "productos"], materiales: ["productos"], suscriptores: ["mensajes"], novedades: ["mensajes"], eventos: ["mensajes"], proveedores: ["productos"] };
const puedeEscribir = (q, col) => (ESCRIBE[col] || []).some((x) => q.permisos.includes(x));
// Lectura: sin estos permisos, los clientes llegan solo con id y nombre (sin WhatsApp ni correo) y los gastos no llegan.
const VE_CLIENTES = ["ventas", "pendientes", "clientes", "reportes"];
// El costo de los productos (para márgenes) solo lo ven quienes manejan productos o reportes; la feria y ventas no.
const VE_COSTO = ["productos", "reportes"];
const algunoDe = (q, lista) => lista.some((x) => q.permisos.includes(x));
// Quien tiene Accesos solo maneja cuentas que no lo superan: ni permisos que no tiene, ni la base real si no entra a ella.
const abarca = (q, c) => c.permisos.every((x) => q.permisos.includes(x)) && (c.entorno === "pruebas" || q.real);
const puedeCobrar = (q) => ["ventas", "pendientes", "feria"].some((x) => q.permisos.includes(x));
const FIJAS = (env) => [
  { usuario: String(env.ADMIN_USUARIO || "").toLowerCase(), hash: env.ADMIN_CLAVE_HASH, nombre: "Administrador", permisos: PERMISOS.filter((x) => x !== "base"), real: true, pruebas: false },
  { usuario: "dev", hash: env.DEV_CLAVE_HASH, nombre: "Dev", permisos: PERMISOS, real: true, pruebas: true },
].filter((c) => c.usuario && c.hash);
const tablaCuentas = (env) => tabla(baseAjustes(env), "cuentas");
async function cuentaGuardada(env, usuario) {
  const r = await (await tablaCuentas(env)).prepare("SELECT data FROM cuentas WHERE usuario = ?").bind(usuario).first();
  return r ? { usuario, ...JSON.parse(r.data) } : null;
}
const entornos = (c) => ({ real: c.entorno !== "pruebas", pruebas: c.entorno !== "real" });
// dist: cuenta del portal de distribuidores (lleva `distribuidor` = id del cliente). Las dos clases no se mezclan: una no entra donde va la otra.
async function buscarCuenta(env, usuario, dist = false) {
  const fija = !dist && FIJAS(env).find((c) => mismo(usuario, c.usuario));
  if (fija) return { ...fija, fija: true };
  const c = await cuentaGuardada(env, usuario);
  return c && c.activo && !!c.distribuidor === dist ? { ...c, ...entornos(c) } : null;
}
async function login(req, env, dist = false) {
  const ip = req.headers.get("CF-Connecting-IP") || "local";
  // En la base real siempre: con ?e=pruebas serían otros 10 intentos contra las mismas cuentas.
  if (!(await pasaLimite({ DB: baseAjustes(env) }, "login:" + ip, 10, 900_000))) return json({ ok: false, error: "limite" }, 429);
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const usuario = limpio(b.usuario, 60).toLowerCase();
  const cuenta = usuario ? await buscarCuenta(env, usuario, dist) : null;
  // Sin cuenta igual se calcula un hash, para que la respuesta tarde lo mismo.
  const claveOk = await claveCorrecta(String(b.clave || ""), cuenta ? cuenta.hash : env.ADMIN_CLAVE_HASH);
  if (!cuenta || !claveOk || (dist && !(env.PRUEBAS ? cuenta.pruebas : cuenta.real))) {
    // Un usuario que no existe no se guarda tal cual: a veces es la contraseña escrita en el campo equivocado.
    if (!dist && usuario) await anotar(env, cuenta || { usuario: "(desconocido)", nombre: "Usuario desconocido" }, ip, "Ingreso fallido", cuenta ? "Contraseña incorrecta" : "Usuario que no existe");
    return json({ ok: false, error: "credenciales" }, 401);
  }
  if (!dist) await anotar(env, cuenta, ip, "Entró al panel", "");
  const token = await firmarToken(env, cuenta.usuario, dist);
  if (dist) return json({ ok: true, nombre: cuenta.nombre, cambiarClave: !!cuenta.cambiarClave, token });
  return json({ ok: true, usuario: cuenta.usuario, nombre: cuenta.nombre, permisos: cuenta.permisos, real: cuenta.real, pruebas: cuenta.pruebas,
    cambiarClave: !!cuenta.cambiarClave, token });
}
// Pase de 12 horas con la fecha en que se dio (iat): cambiar o reiniciar la contraseña invalida los pases anteriores.
async function firmarToken(env, usuario, dist = false) {
  const ahora = Date.now(), datos = b64url(texto(JSON.stringify({ u: usuario, iat: ahora, exp: ahora + 12 * 3600_000, ...(dist ? { d: 1 } : {}) })));
  return `${datos}.${await hmac(env.FIRMA, datos)}`;
}
const paseVigente = (c, t) => !c.claveDesde || (t.iat || 0) >= c.claveDesde;
// Devuelve { u: usuario, d: es del portal de distribuidores } o null si no es válido o venció.
async function tokenValido(req, env) {
  const [datos, firma] = (req.headers.get("Authorization") || "").replace(/^Bearer /, "").split(".");
  if (!datos || !firma || !env.FIRMA || !mismo(await hmac(env.FIRMA, datos), firma)) return null;
  try { const t = JSON.parse(new TextDecoder().decode(deB64(datos))); return t.exp > Date.now() ? { u: String(t.u), d: !!t.d, iat: Number(t.iat) || 0 } : null; } catch { return null; }
}
// La cuenta se relee en cada pedido: si la desactivan o le cambian permisos, vale al instante.
async function sesionDe(req, env) {
  const t = await tokenValido(req, env);
  const c = t && !t.d ? await buscarCuenta(env, t.u) : null;
  return c && paseVigente(c, t) ? c : null;
}
const sinClave = ({ hash, ...c }) => c;
async function listarCuentas(env) {
  const { results } = await (await tablaCuentas(env)).prepare("SELECT usuario, data FROM cuentas ORDER BY usuario").all();
  return json({ ok: true, permisos: PERMISOS, cuentas: results.map((r) => sinClave({ usuario: r.usuario, ...JSON.parse(r.data) })).filter((c) => !c.distribuidor) });
}
// Contraseña temporal: se muestra una sola vez y al entrar pide cambiarla.
function claveTemporal() {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, (x) => letras[x % letras.length]).join("");
}
async function hashClave(clave) {
  const sal = crypto.getRandomValues(new Uint8Array(16)), iter = 100000; // 100 000: el máximo que permite Workers
  const k = await crypto.subtle.importKey("raw", texto(clave), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iter }, k, 256);
  return `pbkdf2$${iter}$${b64url(sal)}$${b64url(bits)}`;
}
async function escribirCuenta(env, c) {
  const { usuario, ...data } = c;
  await (await tablaCuentas(env)).prepare("INSERT INTO cuentas (usuario, data, actualizado) VALUES (?, ?, ?) ON CONFLICT (usuario) DO UPDATE SET data = excluded.data, actualizado = excluded.actualizado")
    .bind(usuario, JSON.stringify(data), Date.now()).run();
}
async function guardarCuenta(req, env, quien) {
  let b;
  try { b = await leerJson(req, 5000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const usuario = limpio(b.usuario, 30).toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return json({ ok: false, error: "usuario" }, 400);
  if (FIJAS(env).some((c) => c.usuario === usuario) || usuario === "dev" || usuario === "admin") return json({ ok: false, error: "reservado" }, 400);
  const nombre = limpio(b.nombre, 60), email = limpio(b.email, 120).toLowerCase();
  if (!nombre) return json({ ok: false, error: "nombre" }, 400);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "email" }, 400);
  const entorno = ["pruebas", "real", "ambos"].includes(b.entorno) ? b.entorno : "pruebas";
  // Nadie da permisos que no tiene (una cuenta con Accesos no puede crear otra con Base de datos si ella no lo tiene).
  const permisos = PERMISOS.filter((x) => Array.isArray(b.permisos) && b.permisos.includes(x) && quien.permisos.includes(x));
  const antes = await cuentaGuardada(env, usuario);
  if (antes?.distribuidor) return json({ ok: false, error: b.nueva ? "existe" : "reservado" }, 409); // es del portal de distribuidores
  if (!abarca(quien, { permisos, entorno }) || (antes && !abarca(quien, antes))) return json({ ok: false, error: "permiso" }, 403);
  if (b.nueva && antes) return json({ ok: false, error: "existe" }, 409);
  if (!b.nueva && !antes) return json({ ok: false, error: "no existe" }, 404);
  const c = { ...(antes || { creado: Date.now() }), usuario, nombre, email, entorno, permisos, activo: b.activo !== false };
  let clave = "";
  if (!antes) { clave = claveTemporal(); c.hash = await hashClave(clave); c.cambiarClave = true; }
  await escribirCuenta(env, c);
  if (!c.activo) await quitarPushPanel(env, usuario);
  return json({ ok: true, cuenta: sinClave(c), ...(clave ? { clave } : {}) });
}
async function reiniciarClave(req, env, quien) {
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const c = await cuentaGuardada(env, limpio(b.usuario, 30).toLowerCase());
  if (!c || c.distribuidor) return json({ ok: false, error: "no existe" }, 404);
  if (!abarca(quien, c)) return json({ ok: false, error: "permiso" }, 403);
  const clave = claveTemporal();
  await nuevaClave(env, c.usuario, await hashClave(clave), true);
  return json({ ok: true, clave });
}
// Borrar: solo cuentas ya desactivadas (primero se desactiva, así no se borra una por error).
async function borrarCuenta(req, env, quien) {
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const c = await cuentaGuardada(env, limpio(b.usuario, 30).toLowerCase());
  if (!c || c.distribuidor) return json({ ok: false, error: "no existe" }, 404);
  if (!abarca(quien, c)) return json({ ok: false, error: "permiso" }, 403);
  if (c.activo) return json({ ok: false, error: "activa" }, 400);
  await (await tablaCuentas(env)).prepare("DELETE FROM cuentas WHERE usuario = ?").bind(c.usuario).run();
  await quitarPushPanel(env, c.usuario);
  return json({ ok: true });
}
// Cuenta desactivada o borrada: su celular deja de recibir avisos del panel (tareas nuevas), en las dos bases.
async function quitarPushPanel(env, usuario) {
  for (const db of new Set([env.DB_REAL || env.DB, env.DB_PRUEBAS, env.DB].filter(Boolean)))
    await (await tabla(db, "push")).prepare("DELETE FROM push WHERE numero = ?").bind("panel:" + usuario).run();
}
// Cambia solo la clave (no reescribe la cuenta entera: si en el mismo momento la desactivan, sigue desactivada) y anota desde cuándo vale.
const nuevaClave = async (env, usuario, hash, temporal) => (await tablaCuentas(env)).prepare(`UPDATE cuentas SET data = json_set(data, '$.hash', ?1,
  '$.cambiarClave', json(?2), '$.claveDesde', ?3), actualizado = ?3 WHERE usuario = ?4`).bind(hash, temporal ? "true" : "false", Date.now(), usuario).run();
async function cambiarMiClave(req, env, quien, dist = false) {
  if (quien.fija) return json({ ok: false, error: "fija" }, 400); // las fijas se cambian con wrangler secret
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const nueva = String(b.nueva || "");
  if (nueva.length < 10 || nueva.length > 200) return json({ ok: false, error: "corta" }, 400);
  if (!(await claveCorrecta(String(b.actual || ""), quien.hash))) return json({ ok: false, error: "actual" }, 400);
  await nuevaClave(env, quien.usuario, await hashClave(nueva), false);
  await new Promise((r) => setTimeout(r, 2)); // el pase nuevo sale después de claveDesde
  return json({ ok: true, token: await firmarToken(env, quien.usuario, dist) }); // los otros pases de esta cuenta dejan de valer
}

// ---------- portal de distribuidores ----------
// El distribuidor (un cliente con tarifa: cliente.dist) entra con su usuario, ve los productos con su precio y hace pedidos.
// Su cuenta es una fila de `cuentas` con distribuidor = id del cliente y entorno = la base donde se creó (real o pruebas).
// Precio: igual que precioDistribuidor() de admin/datos.js (tarifa % y descuento por cantidad según el total de unidades).
const descCantidad = (dist, u) => Math.max(0, ...(Array.isArray(dist?.escala) ? dist.escala : []).filter((e) => e.desde > 0 && u >= e.desde).map((e) => Math.min(Math.max(+e.desc || 0, 0), 50)));
export const precioDistribuidor = (precio, dist, u) => Math.round(precio * (1 - Math.min(Math.max(+dist?.desc || 0, 0), 90) / 100) * (1 - descCantidad(dist, u) / 100));
const MAX_CANT_DIST = 9999, MAX_ITEMS_DIST = 200;
async function sesionDist(req, env) {
  const t = await tokenValido(req, env);
  const c = t && t.d ? await buscarCuenta(env, t.u, true) : null;
  if (!c || !paseVigente(c, t) || !(env.PRUEBAS ? c.pruebas : c.real)) return null;
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'clientes' AND id = ?").bind(String(c.distribuidor)).first();
  const cli = r && JSON.parse(r.data);
  return cli && !cli._borrado && !cli.descatalogado && cli.dist ? { cuenta: c, cliente: cli } : null; // si deja de ser distribuidor, no entra más
}
async function portal(req, env, url, p, m) {
  if (m === "POST" && p === "/api/dist/login") return login(req, env, true);
  if (m === "GET" && p === "/api/dist/invitacion") return verInvitacion(req, env, url);
  if (m === "POST" && p === "/api/dist/invitacion") return aceptarInvitacion(req, env);
  const s = await sesionDist(req, env);
  if (!s) return json({ ok: false, error: "sesion" }, 401);
  if (m === "POST" && p === "/api/dist/clave") return cambiarMiClave(req, env, s.cuenta, true);
  if (s.cuenta.cambiarClave) return json({ ok: false, error: "cambiar-clave" }, 403); // clave temporal: primero la cambia
  if (m === "GET" && p === "/api/dist/catalogo") return catalogoDist(env, s, url);
  if (m === "POST" && p === "/api/dist/pedido") return pedidoDist(req, env, s);
  if (m === "GET" && p === "/api/dist/pedidos") return pedidosDist(env, s);

  return json({ ok: false, error: "no existe" }, 404);
}
const tarifaDe = (cli) => ({ desc: Math.min(Math.max(+cli.dist.desc || 0, 0), 90),
  escala: (Array.isArray(cli.dist.escala) ? cli.dist.escala : []).map((e) => ({ desde: Math.round(+e.desde || 0), desc: Math.min(Math.max(Math.round(+e.desc || 0), 0), 50) })).filter((e) => e.desde > 0 && e.desc > 0) });
async function catalogoDist(env, s, url) {
  const productos = (await docs(env, "productos")).filter((p) => p.activo && !p._borrado && p.precio > 0).sort((a, b) => (+a.id || 0) - (+b.id || 0))
    .map((p) => ({ id: String(p.id), nombre: limpio(p.nombre, 120), categoria: limpio(p.categoria, 60), subcategoria: limpio(p.subcategoria, 60), precio: p.precio, foto: fotoPublica(p, url), listo: (p.stock || 0) > 0 }));
  return json({ ok: true, nombre: s.cliente.nombre, cambiarClave: !!s.cuenta.cambiarClave, tarifa: tarifaDe(s.cliente), productos });
}
async function pedidoDist(req, env, s) {
  let b;
  try { b = await leerJson(req, 50_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  if (!(await pasaLimite(env, "dped:" + s.cuenta.usuario, 20, 600_000))) return json({ ok: false, error: "limite" }, 429);
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > MAX_ITEMS_DIST) return json({ ok: false, error: "items" }, 400);
  const catalogo = new Map((await docs(env, "productos")).filter((p) => !p._borrado).map((p) => [String(p.id), p]));
  const cant = new Map();
  for (const i of b.items) {
    const p = catalogo.get(String(i && i.id));
    if (!p || !p.activo || !(p.precio > 0)) return json({ ok: false, error: "producto" }, 400);
    cant.set(String(p.id), Math.min((cant.get(String(p.id)) || 0) + Math.max(parseInt(i.cant, 10) || 0, 0), MAX_CANT_DIST));
  }
  const tarifa = tarifaDe(s.cliente), unidades = [...cant.values()].reduce((t, n) => t + n, 0);
  const items = [...cant].filter(([, n]) => n > 0).map(([id, n]) => { const p = catalogo.get(id); return { id, nombre: String(p.nombre).slice(0, 120), precio: precioDistribuidor(p.precio, tarifa, unidades), cant: n }; });
  if (!items.length) return json({ ok: false, error: "items" }, 400);
  const numero = await contador(env), ahora = Date.now();
  const venta = { numero: String(numero), fecha: new Date(ahora).toISOString(), origen: "web", canal: "Distribuidor", cliente: s.cliente.id, vendedor: "", moneda: "UYU",
    items, pagos: [], estado: 0, sena: false, entrega: limpio(b.entrega, 160), nota: limpio(b.nota, 500), distribuidor: s.cuenta.usuario };
  await guardarDoc(env, "ventas", numero, venta, ahora).run();
  return json({ ok: true, numero, total: totalDe(venta), unidades });
}
async function pedidosDist(env, s) {
  const { results } = await env.DB.prepare("SELECT data FROM docs WHERE col = 'ventas' AND json_extract(data, '$.cliente') = ?").bind(String(s.cliente.id)).all();
  const lista = results.map((r) => JSON.parse(r.data)).filter((v) => !v._borrado && !v.espera).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 50);
  return json({ ok: true, pedidos: lista.map((v) => ({ numero: String(v.numero), fecha: v.fecha, estado: v.estado, total: totalDe(v), saldo: saldoDe(v),
    items: v.items.map((i) => ({ nombre: limpio(i.nombre, 120), cant: i.cant, precio: i.precio })) })) });
}
// Accesos al portal (desde Distribuidores en el panel, con permiso Accesos). Una cuenta por distribuidor y por base.
const entornoAqui = (env) => (env.PRUEBAS ? "pruebas" : "real");
async function cuentasDist(env) {
  const { results } = await (await tablaCuentas(env)).prepare("SELECT usuario, data FROM cuentas").all();
  return results.map((r) => ({ usuario: r.usuario, ...JSON.parse(r.data) })).filter((c) => c.distribuidor && c.entorno === entornoAqui(env));
}
// Crea el acceso o, si ya existe, le da una contraseña temporal nueva. Devuelve usuario y contraseña (se muestra una sola vez).
async function accesoDist(req, env) {
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const id = limpio(b.cliente, 60);
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'clientes' AND id = ?").bind(id).first();
  const cli = r && JSON.parse(r.data);
  if (!cli || cli._borrado || cli.descatalogado || !cli.dist) return json({ ok: false, error: "cliente" }, 400);
  let c = (await cuentasDist(env)).find((x) => x.distribuidor === id);
  if (!c) {
    const usuario = limpio(b.usuario, 30).toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return json({ ok: false, error: "usuario" }, 400);
    if (FIJAS(env).some((x) => x.usuario === usuario) || usuario === "dev" || usuario === "admin" || (await cuentaGuardada(env, usuario))) return json({ ok: false, error: "existe" }, 409);
    c = { usuario, creado: Date.now(), permisos: [], email: "", distribuidor: id, entorno: entornoAqui(env) };
  }
  const clave = claveTemporal();
  Object.assign(c, { nombre: limpio(cli.nombre, 60), activo: true, hash: await hashClave(clave), cambiarClave: true });
  await escribirCuenta(env, c);
  return json({ ok: true, usuario: c.usuario, clave });
}
// Invitación personal: link de un solo uso que vence a los 7 días. Se guarda el hash del token, no el token.
const DIAS_INVITACION = 7;
const tablaInvitaciones = (env) => tabla(baseAjustes(env), "invitaciones");
const hashToken = async (t) => b64url(await crypto.subtle.digest("SHA-256", texto(String(t))));
async function invitacionesDist(env) {
  const { results } = await (await tablaInvitaciones(env)).prepare("SELECT data, vence FROM invitaciones WHERE vence > ?").bind(Date.now()).all();
  return results.map((r) => ({ ...JSON.parse(r.data), vence: r.vence })).filter((i) => i.entorno === entornoAqui(env)).map((i) => ({ cliente: i.cliente, vence: i.vence }));
}
async function clienteDist(env, id) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'clientes' AND id = ?").bind(String(id)).first();
  const cli = r && JSON.parse(r.data);
  return cli && !cli._borrado && !cli.descatalogado && cli.dist ? cli : null;
}
async function invitarDist(req, env) {
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const id = limpio(b.cliente, 60);
  if (!(await clienteDist(env, id))) return json({ ok: false, error: "cliente" }, 400);
  if ((await cuentasDist(env)).some((x) => x.distribuidor === id)) return json({ ok: false, error: "existe" }, 409);
  const db = await tablaInvitaciones(env), ahora = Date.now(), entorno = entornoAqui(env);
  // Una invitación viva por distribuidor: la nueva reemplaza a la anterior. De paso se limpian las vencidas.
  await db.prepare("DELETE FROM invitaciones WHERE vence < ? OR (json_extract(data, '$.cliente') = ? AND json_extract(data, '$.entorno') = ?)").bind(ahora, id, entorno).run();
  const token = b64url(crypto.getRandomValues(new Uint8Array(24))), vence = ahora + DIAS_INVITACION * 86400_000;
  await db.prepare("INSERT INTO invitaciones (token, data, vence) VALUES (?, ?, ?)").bind(await hashToken(token), JSON.stringify({ cliente: id, entorno }), vence).run();
  return json({ ok: true, token, vence });
}
async function invitacionDe(env, token) {
  if (!/^[\w-]{20,64}$/.test(String(token || ""))) return null;
  const r = await (await tablaInvitaciones(env)).prepare("SELECT data FROM invitaciones WHERE token = ? AND vence > ?").bind(await hashToken(token), Date.now()).first();
  const i = r && JSON.parse(r.data);
  return i && i.entorno === entornoAqui(env) ? i : null;
}
async function verInvitacion(req, env, url) {
  if (!(await pasaLimite(env, "invita:" + (req.headers.get("CF-Connecting-IP") || "local"), 30, 900_000))) return json({ ok: false, error: "limite" }, 429);
  const i = await invitacionDe(env, url.searchParams.get("t"));
  const cli = i && (await clienteDist(env, i.cliente));
  if (!cli) return json({ ok: false, error: "invitacion" }, 404);
  return json({ ok: true, nombre: limpio(cli.nombre, 60), whatsapp: limpio(cli.whatsapp, 30), email: limpio(cli.email, 120), zona: limpio(cli.zona, 80),
    usuario: String(cli.nombre).normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) });
}
// El distribuidor completa sus datos y elige usuario y contraseña. Queda con sesión abierta.
async function aceptarInvitacion(req, env) {
  if (!(await pasaLimite(env, "invita:" + (req.headers.get("CF-Connecting-IP") || "local"), 30, 900_000))) return json({ ok: false, error: "limite" }, 429);
  let b;
  try { b = await leerJson(req, 5000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const i = await invitacionDe(env, b.t);
  const cli = i && (await clienteDist(env, i.cliente));
  if (!cli) return json({ ok: false, error: "invitacion" }, 404);
  const usuario = limpio(b.usuario, 30).toLowerCase(), clave = String(b.clave || ""), nombre = limpio(b.nombre, 60);
  if (!nombre) return json({ ok: false, error: "nombre" }, 400);
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return json({ ok: false, error: "usuario" }, 400);
  if (clave.length < 10 || clave.length > 200) return json({ ok: false, error: "corta" }, 400);
  if (FIJAS(env).some((x) => x.usuario === usuario) || usuario === "dev" || usuario === "admin" || (await cuentaGuardada(env, usuario))) return json({ ok: false, error: "existe" }, 409);
  if ((await cuentasDist(env)).some((x) => x.distribuidor === i.cliente)) return json({ ok: false, error: "invitacion" }, 404);
  // Se borra antes de crear la cuenta: si dos pedidos llegan juntos, solo uno se lleva la invitación.
  const db = await tablaInvitaciones(env), hash = await hashToken(b.t);
  const usada = await db.prepare("DELETE FROM invitaciones WHERE token = ? RETURNING data, vence").bind(hash).first();
  if (!usada) return json({ ok: false, error: "invitacion" }, 404);
  const ahora = Date.now(), { usuario: _, ...datosCuenta } = { usuario, creado: ahora, permisos: [], email: "", distribuidor: i.cliente, entorno: entornoAqui(env), nombre, activo: true, hash: await hashClave(clave), cambiarClave: false };
  // Nunca pisa una cuenta: si otro tomó ese usuario en el medio, la invitación vuelve a quedar disponible.
  const nueva = await (await tablaCuentas(env)).prepare("INSERT INTO cuentas (usuario, data, actualizado) VALUES (?, ?, ?) ON CONFLICT (usuario) DO NOTHING RETURNING usuario")
    .bind(usuario, JSON.stringify(datosCuenta), ahora).first();
  if (!nueva) {
    await db.prepare("INSERT INTO invitaciones (token, data, vence) VALUES (?, ?, ?)").bind(hash, usada.data, usada.vence).run();
    return json({ ok: false, error: "existe" }, 409);
  }
  await guardarDoc(env, "clientes", cli.id, { ...cli, nombre, whatsapp: limpio(b.whatsapp, 30).replace(/[^\d+ ]/g, ""), email: limpio(b.email, 120), zona: limpio(b.zona, 80) }, ahora).run();
  return json({ ok: true, nombre, token: await firmarToken(env, usuario, true) });
}
async function quitarAccesoDist(req, env) {
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const c = (await cuentasDist(env)).find((x) => x.usuario === limpio(b.usuario, 30).toLowerCase());
  if (!c) return json({ ok: false, error: "no existe" }, 404);
  await (await tablaCuentas(env)).prepare("DELETE FROM cuentas WHERE usuario = ?").bind(c.usuario).run();
  return json({ ok: true });
}

// ---------- respaldos de la base real ----------
// Una copia por día (la del lunes la hace el cron; también se puede pedir desde el panel). Se guardan las últimas 8.
// Sin las fotos subidas (pesan mucho y no cambian): el producto queda con "(foto subida)". Sin cuentas ni ajustes (claves).
// El JSON se arma como texto (sin parsear cada registro): el plan gratis da poco tiempo de CPU por pedido.
const RESPALDOS = 8, PARTE = 1_500_000; // D1 acepta filas de hasta 2 MB
async function respaldar(env) {
  const db = await tabla(env.DB, "respaldos"), fecha = hoyUy(), filas = [];
  for (const col of COLECCIONES) {
    const { results } = await db.prepare(`SELECT CASE WHEN json_type(d, '$.masFotos') = 'array' THEN json_set(d, '$.masFotos', '(fotos subidas)') ELSE d END AS data
      FROM (SELECT CASE WHEN col = 'productos' AND json_extract(data, '$.foto') LIKE 'data:%'
      THEN json_set(data, '$.foto', '(foto subida)') ELSE data END AS d FROM docs WHERE col = ? AND json_extract(data, '$._borrado') IS NULL)`).bind(col).all();
    let parte = [], tam = 0, n = 0;
    const cerrar = () => { if (parte.length) filas.push([col, n++, parte.length, "[" + parte.join(",") + "]"]); parte = []; tam = 0; };
    for (const { data } of results) { if (tam + data.length > PARTE) cerrar(); parte.push(data); tam += data.length; }
    cerrar();
  }
  await db.batch([db.prepare("DELETE FROM respaldos WHERE fecha = ?").bind(fecha),
    ...filas.map(([col, parte, n, data]) => db.prepare("INSERT INTO respaldos (fecha, col, parte, n, data) VALUES (?, ?, ?, ?, ?)").bind(fecha, col, parte, n, data)),
    db.prepare("DELETE FROM respaldos WHERE fecha NOT IN (SELECT DISTINCT fecha FROM respaldos ORDER BY fecha DESC LIMIT ?)").bind(RESPALDOS)]);
}
async function listaRespaldos(env) {
  const { results } = await (await tabla(env.DB, "respaldos")).prepare("SELECT fecha, col, SUM(n) AS n FROM respaldos GROUP BY fecha, col ORDER BY fecha DESC").all();
  const m = new Map();
  for (const r of results) m.set(r.fecha, { ...(m.get(r.fecha) || {}), [r.col]: r.n });
  return [...m].map(([fecha, cuantos]) => ({ fecha, cuantos }));
}
async function respaldo(env, fecha) {
  const { results } = await (await tabla(env.DB, "respaldos")).prepare("SELECT col, data FROM respaldos WHERE fecha = ? ORDER BY col, parte").bind(fecha).all();
  if (!results.length) return json({ ok: false, error: "no-existe" }, 404);
  const porCol = new Map();
  for (const r of results) porCol.set(r.col, [...(porCol.get(r.col) || []), r.data.slice(1, -1)].filter(Boolean)); // "[a,b]" -> "a,b"
  const cuerpo = [...porCol].map(([col, partes]) => `${JSON.stringify(col)}:[${partes.join(",")}]`).join(",");
  return new Response(`{"ok":true,"fecha":${JSON.stringify(fecha)},"datos":{${cuerpo}}}`, { headers: { "Content-Type": "application/json; charset=utf-8" } });
}

// ---------- datos del panel ----------
// Las fotos subidas no viajan al panel: van como una marca "data:guardada/<id>/<n>?v=<fotoV>" (n = 1 la principal, 2… las demás),
// el panel las muestra desde /api/fotos/ y al guardar el producto el servidor vuelve a poner la foto guardada (fotosGuardadas).
// Con muchas fotos, armar la respuesta con ellas adentro pasaba el límite de CPU del plan gratis.
const MARCA_FOTO = "data:guardada/";
async function datos(env, desde, quien) {
  const { results } = await env.DB.prepare(`SELECT col, actualizado, CASE WHEN col = 'productos' AND json_type(d, '$.masFotos') = 'array' THEN json_set(d, '$.masFotos',
      json((SELECT json_group_array(CASE WHEN value LIKE 'data:%' THEN '${MARCA_FOTO}' || id || '/' || (key + 2) || '?v=' || v ELSE value END)
        FROM (SELECT key, value FROM json_each(d, '$.masFotos') ORDER BY key)))) ELSE d END AS data
    FROM (SELECT col, id, actualizado, COALESCE(json_extract(data, '$.fotoV'), 1) AS v, CASE WHEN col = 'productos' AND json_extract(data, '$.foto') LIKE 'data:%'
      THEN json_set(data, '$.foto', '${MARCA_FOTO}' || id || '/1?v=' || COALESCE(json_extract(data, '$.fotoV'), 1)) ELSE data END AS d FROM docs WHERE actualizado >= ?)`).bind(desde).all();
  const r = Object.fromEntries(COLECCIONES.map((c) => [c, []]));
  const veClientes = algunoDe(quien, VE_CLIENTES), veGastos = algunoDe(quien, ["reportes"]), veCosto = algunoDe(quien, VE_COSTO);
  let hasta = desde;
  for (const x of results) {
    let d = JSON.parse(x.data);
    // Avisos y suscriptores: tampoco borrados (su id lleva el WhatsApp).
    if ((x.col === "gastos" && !veGastos) || ((x.col === "avisos" || x.col === "suscriptores") && !veClientes)) d = null;
    if ((x.col === "productos" || x.col === "materiales") && !veCosto && d) delete d.costo;
    if (x.col === "clientes" && !veClientes && d) d = { id: d.id, nombre: d.nombre, ...(d._borrado ? { _borrado: true } : {}), ...(d.descatalogado ? { descatalogado: d.descatalogado } : {}) };
    // Dirección y WhatsApp del reparto: los ve quien ve clientes y el repartidor de ese pedido.
    if (x.col === "ventas" && d?.reparto && !veClientes && !deSuRuta(d, quien)) { const { dir: _, tel: __, ...r } = d.reparto; d.reparto = r; }
    // La dirección del pedido (después de " · ") y su nota, tampoco (pedidos de la tienda y del panel).
    if (x.col === "ventas" && d && !d._borrado && !veClientes && !deSuRuta(d, quien)) d = { ...d, entrega: String(d.entrega || "").split(" · ")[0], nota: "" };
    // Pedidos de la tienda sin pagar y sus clientes nuevos: el panel no los ve hasta que se pagan.
    if (d && r[x.col] && !(x.col === "ventas" && d.espera) && !(x.col === "clientes" && d.pendiente)) r[x.col].push(d);
    hasta = Math.max(hasta, x.actualizado);
  }
  return json({ ok: true, hasta, permisos: quien.permisos, ...r }); // >= desde: puede repetir algo ya visto; el panel lo reemplaza por id
}
const deSuRuta = (v, q) => !!q.usuario && String(v?.reparto?.cuenta || "").toLowerCase() === String(q.usuario).toLowerCase();
// Entregado: el pedido pasa a "Entregado" (4). Deshacer lo vuelve a "Listo para entregar" (3). Misma cuenta en admin.js.
export const marcarEntrega = (v, entregado) => ({ ...v, estado: entregado ? 4 : Math.min(v.estado, 3),
  reparto: { ...v.reparto, entregado: entregado ? v.reparto.entregado || new Date().toISOString() : null } });
// Cambios del panel en un solo envío: { set: [{col, id, data}], del: [{col, id}] }.
// Borrar deja una marca { _borrado: true, id } para que los otros dispositivos también lo quiten.
async function lote(req, env, quien, ip) {
  let b;
  try { b = await leerJson(req); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const set = Array.isArray(b.set) ? b.set : [];
  let del = Array.isArray(b.del) ? b.del : [];
  if (set.length + del.length > 500) return json({ ok: false, error: "muchos" }, 400);
  const valido = (x) => x && COLECCIONES.includes(x.col) && /^[\w.-]{1,60}$/.test(String(x.id));
  if (![...set, ...del].every(valido) || !set.every((x) => x.data && typeof x.data === "object")) return json({ ok: false, error: "datos" }, 400);
  await fotosGuardadas(env, set);
  // Repartidor sin permiso de Ventas: solo marca entregado (o lo deshace) en los pedidos de su ruta; el resto del pedido sale de la base.
  const soloReparto = !puedeEscribir(quien, "ventas") && quien.permisos.includes("reparto");
  if (![...set, ...del].every((x) => puedeEscribir(quien, x.col) || (soloReparto && x.col === "ventas" && set.includes(x)))) return json({ ok: false, error: "permiso" }, 403);
  const deRuta = soloReparto ? set.filter((x) => x.col === "ventas") : [];
  if (deRuta.length) {
    const guardadas = new Map((await docsPorId(env, "ventas", deRuta.map((x) => String(x.id)))).map((r) => [r.id, JSON.parse(r.data)]));
    for (const x of deRuta) {
      const v = guardadas.get(String(x.id));
      if (!deSuRuta(v, quien)) return json({ ok: false, error: "permiso" }, 403);
      const entregado = !!x.data.reparto?.entregado;
      x.data = entregado === !!v.reparto.entregado ? v : marcarEntrega(v, entregado);
    }
  }
  // Quien no ve el costo (feria, ventas) igual guarda productos al mover stock: se conserva el costo guardado.
  const sinCosto = algunoDe(quien, VE_COSTO) ? [] : set.filter((x) => x.col === "productos");
  if (sinCosto.length) {
    const results = await docsPorId(env, "productos", sinCosto.map((x) => String(x.id)));
    const costo = new Map(results.map((r) => [r.id, JSON.parse(r.data).costo]));
    for (const x of sinCosto) { const { costo: _, ...resto } = x.data; x.data = costo.get(String(x.id)) ? { ...resto, costo: costo.get(String(x.id)) } : resto; }
  }
  // Quien no ve la dirección ni el WhatsApp del reparto (feria) igual guarda ventas: se conservan los guardados.
  const sinDir = algunoDe(quien, VE_CLIENTES) ? [] : set.filter((x) => x.col === "ventas" && x.data.reparto && !deSuRuta(x.data, quien));
  if (sinDir.length) {
    const prev = new Map((await docsPorId(env, "ventas", sinDir.map((x) => String(x.id)))).map((r) => [r.id, JSON.parse(r.data).reparto]));
    for (const x of sinDir) { const r = prev.get(String(x.id)); if (r) x.data = { ...x.data, reparto: { ...x.data.reparto, dir: r.dir, tel: r.tel } }; }
  }
  // Igual con la dirección y la nota de los pedidos (datos() no se las mandó): si llegan como se mandaron, quedan las guardadas.
  const sinNota = algunoDe(quien, VE_CLIENTES) ? [] : set.filter((x) => x.col === "ventas" && !deSuRuta(x.data, quien));
  if (sinNota.length) {
    const prev = new Map((await docsPorId(env, "ventas", sinNota.map((x) => String(x.id)))).map((r) => [r.id, JSON.parse(r.data)]));
    for (const x of sinNota) {
      const v = prev.get(String(x.id));
      if (!v) continue;
      if (x.data.entrega === String(v.entrega || "").split(" · ")[0]) x.data.entrega = v.entrega;
      if (!x.data.nota) x.data.nota = v.nota;
    }
  }
  // Clientes: a quien no los ve le llegan solo con id y nombre. Si guarda uno (Editar datos de un pedido, feria), lo que llega vacío
  // queda como estaba: así no borra el WhatsApp, el correo, la zona ni la tarifa de distribuidor.
  const sinDatos = algunoDe(quien, VE_CLIENTES) ? [] : set.filter((x) => x.col === "clientes" && !x.data._borrado);
  if (sinDatos.length) {
    const prev = new Map((await docsPorId(env, "clientes", sinDatos.map((x) => String(x.id)))).map((r) => [r.id, JSON.parse(r.data)]));
    for (const x of sinDatos) {
      const c = prev.get(String(x.id));
      if (!c) continue;
      const junto = { ...c, ...x.data };
      for (const [k, v] of Object.entries(c)) if (junto[k] === "" || junto[k] == null) junto[k] = v;
      x.data = junto;
    }
  }
  // Producto nuevo con un número que ya tiene otro (dos personas cargando a la vez): el nuevo va al número libre siguiente y el que
  // estaba se vuelve a guardar tal cual, así los dos paneles lo leen de nuevo. El panel marca los nuevos con `alta`.
  const altas = set.filter((x) => x.col === "productos" && x.data.alta), renumerados = [];
  if (altas.length) {
    const prev = new Map();
    for (let i = 0; i < altas.length; i += 90) {
      const parte = altas.slice(i, i + 90).map((x) => String(x.id));
      const { results } = await env.DB.prepare(`SELECT id, json_extract(data, '$.alta') AS alta FROM docs WHERE col = 'productos' AND id IN (${parte.map(() => "?").join(",")})`).bind(...parte).all();
      for (const r of results) prev.set(r.id, r.alta);
    }
    const choques = altas.filter((x) => prev.has(String(x.id)) && prev.get(String(x.id)) !== x.data.alta);
    if (choques.length) {
      let max = (await env.DB.prepare("SELECT COALESCE(MAX(CAST(id AS INTEGER)), 0) AS n FROM docs WHERE col = 'productos'").first()).n;
      max = Math.max(max, ...set.filter((x) => x.col === "productos").map((x) => +x.id || 0));
      const tocar = [];
      for (const x of choques) { tocar.push(String(x.id)); renumerados.push([String(x.id), String(++max)]); x.id = String(max); x.data = { ...x.data, id: x.id }; }
      for (const r of await docsPorId(env, "productos", tocar)) set.push({ col: "productos", id: r.id, data: JSON.parse(r.data) });
    }
  }
  // Pagos de Mercado Pago que anotó el servidor y el panel todavía no tenía (guardó una copia vieja del pedido): se conservan.
  const conPagos = set.filter((x) => x.col === "ventas" && Array.isArray(x.data.pagos));
  if (conPagos.length) {
    const prev = new Map((await docsPorId(env, "ventas", conPagos.map((x) => String(x.id)))).map((r) => [r.id, JSON.parse(r.data).pagos]));
    for (const x of conPagos) {
      const guardados = prev.get(String(x.id)) || [], faltan = guardados.filter((p) => p.mp && !x.data.pagos.some((q) => q.mp === p.mp));
      const devueltos = new Set(guardados.filter((p) => p.mp && p.devuelto).map((p) => p.mp)); // la marca de devolución la pone el servidor
      const pagos = [...x.data.pagos.map((p) => (devueltos.has(p.mp) ? { ...p, devuelto: true } : p)), ...faltan];
      x.data = { ...x.data, pagos, estado: faltan.length && x.data.estado === 0 ? 1 : x.data.estado };
    }
  }
  // Borrar un producto o cliente que ya está en una venta (o un proveedor con materiales) no lo borra: lo descataloga (queda oculto, con su historial).
  const usados = await usadosDe(env, del);
  for (const r of usados) set.push({ col: r.col, id: r.id, data: descatalogar(r.col, JSON.parse(r.data)) });
  del = del.filter((x) => !usados.some((r) => r.col === x.col && r.id === String(x.id)));
  const viejos = await docsViejos(env, [...set, ...del]);
  const ahora = Date.now();
  const ventasSet = set.filter((x) => x.col === "ventas" && Number.isInteger(x.data.estado));
  const antes = ventasSet.length ? await estadosDe(env, ventasSet.map((x) => String(x.id))) : new Map();
  const tareasSet = set.filter((x) => x.col === "tareas" && !x.data.hecha && !x.data._borrado);
  const yaHabia = tareasSet.length ? new Set((await docsPorId(env, "tareas", tareasSet.map((x) => String(x.id)))).map((r) => r.id)) : new Set();
  const sentencias = [...set.map((x) => guardarDoc(env, x.col, x.id, x.data, ahora)),
    ...del.map((x) => guardarDoc(env, x.col, x.id, { _borrado: true, id: String(x.id), numero: x.col === "ventas" ? x.id : undefined }, ahora))];
  // Auditoría: en la base real va en el mismo envío (se guarda junto con el cambio o nada); lo de pruebas se anota aparte en la real.
  const auditoria = await filasLote(env, quien, ip, set, del, viejos, ahora);
  if (sentencias.length) await env.DB.batch(env.PRUEBAS ? sentencias : [...sentencias, ...auditoria]); // todo o nada
  if (env.PRUEBAS && auditoria.length) await baseAjustes(env).batch(auditoria);
  // Avisos push al cliente por cada pedido que avanzó de estado (sin demorar la respuesta).
  const avanzaron = ventasSet.filter((x) => antes.has(String(x.id)) && x.data.estado > antes.get(String(x.id)));
  if (avanzaron.length) enSegundoPlano(env, Promise.all(avanzaron.map((x) => avisarPush(env, x.data))));
  // Tarea nueva: aviso al celular del resto del equipo (quien la cargó ya la vio).
  const nuevas = tareasSet.filter((x) => !yaHabia.has(String(x.id)));
  if (nuevas.length) enSegundoPlano(env, Promise.all(nuevas.map((x) => enviarPush(env, "numero LIKE 'panel:%' AND numero <> ?", ["panel:" + quien.usuario],
    { titulo: "Aukan3D · Tarea nueva", texto: `${limpio(x.data.creadaPor, 40) || "Alguien"} cargó: ${limpio(x.data.titulo, 100)}`, url: "admin/#tareas", tag: "tarea-" + x.id }))));
  return json({ ok: true, hasta: ahora, ...(renumerados.length ? { renumerados } : {}) });
}

// Productos que vuelven del panel con la marca de foto guardada (ver datos()): se reemplaza por la foto que tiene la base.
// La marca dice de qué producto y de qué lugar era, así que vale aunque se haya cambiado el orden de las fotos. Una marca sin foto se saca.
async function fotosGuardadas(env, set) {
  const marca = (f) => typeof f === "string" && f.startsWith(MARCA_FOTO);
  const con = set.filter((x) => x.col === "productos" && (marca(x.data.foto) || (Array.isArray(x.data.masFotos) && x.data.masFotos.some(marca))));
  if (!con.length) return;
  const ids = [...new Set(con.flatMap((x) => [x.data.foto, ...(x.data.masFotos || [])].filter(marca).map((f) => f.slice(MARCA_FOTO.length).split("/")[0])))];
  const guardadas = new Map();
  for (let i = 0; i < ids.length; i += 90) {
    const parte = ids.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT id, json_extract(data, '$.foto') AS foto, json_extract(data, '$.masFotos') AS mas FROM docs
      WHERE col = 'productos' AND id IN (${parte.map(() => "?").join(",")})`).bind(...parte).all();
    for (const r of results) { let mas = []; try { mas = JSON.parse(r.mas || "[]"); } catch { /* sin más fotos */ } guardadas.set(r.id, [r.foto, ...mas]); }
  }
  const real = (f) => {
    if (!marca(f)) return f;
    const [id, n] = f.slice(MARCA_FOTO.length).split("?")[0].split("/");
    const g = guardadas.get(id)?.[Number(n) - 1];
    return typeof g === "string" && g.startsWith("data:image/") ? g : "";
  };
  for (const x of con) {
    const d = { ...x.data, foto: real(x.data.foto) };
    if (Array.isArray(d.masFotos)) d.masFotos = d.masFotos.map(real).filter(Boolean);
    x.data = d;
  }
}

export const descatalogar = (col, d) => ({ ...d, descatalogado: d.descatalogado || new Date().toISOString().slice(0, 10), ...(col === "productos" ? { activo: false } : {}) });
// Cuándo está "usado" cada cosa. De a 90 ids (D1 acepta hasta 100 valores por consulta). Igual que admin/datos.js.
const USADO = { productos: "id IN (SELECT CAST(json_extract(i.value, '$.id') AS TEXT) FROM docs v, json_each(v.data, '$.items') i WHERE v.col = 'ventas' AND json_extract(v.data, '$._borrado') IS NULL)",
  clientes: "id IN (SELECT CAST(json_extract(data, '$.cliente') AS TEXT) FROM docs WHERE col = 'ventas' AND json_extract(data, '$._borrado') IS NULL)",
  materiales: "id IN (SELECT j.value FROM docs p, json_each(p.data, '$.ficha.materiales') j WHERE p.col = 'productos' AND json_extract(p.data, '$._borrado') IS NULL)",
  proveedores: "json_extract(data, '$.nombre') IN (SELECT json_extract(data, '$.proveedor') FROM docs WHERE col = 'materiales' AND json_extract(data, '$._borrado') IS NULL)" };
async function usadosDe(env, del) {
  const r = [];
  for (const col in USADO) {
    const ids = del.filter((x) => x.col === col).map((x) => String(x.id));
    for (let i = 0; i < ids.length; i += 90) {
      const parte = ids.slice(i, i + 90);
      const { results } = await env.DB.prepare(`SELECT col, id, data FROM docs WHERE col = ? AND id IN (${parte.map(() => "?").join(",")})
        AND json_extract(data, '$._borrado') IS NULL AND ${USADO[col]}`).bind(col, ...parte).all();
      r.push(...results);
    }
  }
  return r;
}

// ---------- avisos push al cliente (tienda instalada o abierta en el navegador) ----------
// Sin datos cifrados: el push llega vacío y el service worker de la tienda pide el texto a /api/push/ultimo con su endpoint
// (el endpoint lo conoce solo ese navegador). Las claves VAPID se crean solas la primera vez y quedan en `ajustes`.
const enSegundoPlano = (env, promesa) => { const p = promesa.catch((e) => console.error("push", e)); if (env.CTX) env.CTX.waitUntil(p); };
async function clavesPush(env) {
  const db = await tabla(baseAjustes(env), "ajustes");
  const r = await db.prepare("SELECT valor FROM ajustes WHERE clave = 'vapid'").first();
  if (r) return JSON.parse(r.valor);
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const claves = { publica: b64url(await crypto.subtle.exportKey("raw", par.publicKey)), privada: await crypto.subtle.exportKey("jwk", par.privateKey) };
  await db.prepare("INSERT OR IGNORE INTO ajustes (clave, valor, actualizado) VALUES ('vapid', ?, ?)").bind(JSON.stringify(claves), Date.now()).run();
  return JSON.parse((await db.prepare("SELECT valor FROM ajustes WHERE clave = 'vapid'").first()).valor); // si dos llegaron a la vez, gana la primera
}
const tablaPush = (env) => tabla(env.DB, "push");
// Solo servicios de push conocidos (evita que el servidor mande pedidos a cualquier dirección).
const HOSTS_PUSH = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com", ".notify.windows.com", ".push.apple.com"];
function endpointValido(env, e) {
  let u; try { u = new URL(String(e || "")); } catch { return false; }
  if (String(e).length > 1000) return false;
  if (env.PUSH_PRUEBA && u.origin === env.PUSH_PRUEBA) return true; // solo en pruebas locales (.dev.vars)
  return u.protocol === "https:" && HOSTS_PUSH.some((h) => (h.startsWith(".") ? u.hostname.endsWith(h) : u.hostname === h));
}
// Pedidos del cliente que pueden recibir avisos: mismo control que /api/pedidos/estado (número + WhatsApp del pedido).
async function pedidosDelCliente(env, lista) {
  const pedidos = (Array.isArray(lista) ? lista : []).slice(0, 20)
    .map((x) => ({ numero: limpio(x && x.numero, 12), tel: digitos(x && x.whatsapp) })).filter((x) => /^\d+$/.test(x.numero) && x.tel.length >= 8);
  if (!pedidos.length) return [];
  const { results } = await env.DB.prepare(`SELECT data FROM docs WHERE col = 'ventas' AND id IN (${pedidos.map(() => "?").join(",")})`).bind(...pedidos.map((x) => x.numero)).all();
  const ventas = results.map((r) => JSON.parse(r.data)).filter((v) => !v._borrado);
  const ids = [...new Set(ventas.map((v) => String(v.cliente)))];
  const clientes = ids.length ? (await env.DB.prepare(`SELECT id, data FROM docs WHERE col = 'clientes' AND id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results : [];
  const telDe = new Map(clientes.map((c) => [c.id, digitos(JSON.parse(c.data).whatsapp)]));
  return ventas.filter((v) => mismoCel(telDe.get(String(v.cliente)), pedidos.find((x) => x.numero === String(v.numero))?.tel));
}
async function altaPush(req, env) {
  let b;
  try { b = await leerJson(req, 10_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const ip = req.headers.get("CF-Connecting-IP") || "";
  if (!(await pasaLimite(env, "push:" + ip, 30, 600_000))) return json({ ok: false, error: "limite" }, 429);
  const endpoint = String(b.endpoint || "");
  if (!endpointValido(env, endpoint)) return json({ ok: false, error: "endpoint" }, 400);
  const numeros = (await pedidosDelCliente(env, b.pedidos)).map((v) => String(v.numero));
  await tablaPush(env);
  const ahora = Date.now();
  if (numeros.length) await env.DB.batch(numeros.map((n) => env.DB.prepare("INSERT INTO push (endpoint, numero, actualizado) VALUES (?, ?, ?) ON CONFLICT (endpoint, numero) DO UPDATE SET actualizado = excluded.actualizado").bind(endpoint, n, ahora)));
  return json({ ok: true, pedidos: numeros });
}
async function ultimoPush(req, env) {
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  await tablaPush(env);
  const r = await env.DB.prepare("SELECT ultimo FROM push WHERE endpoint = ? AND ultimo IS NOT NULL ORDER BY actualizado DESC LIMIT 1").bind(String(b.endpoint || "")).first();
  return json({ ok: true, aviso: r ? JSON.parse(r.ultimo) : null });
}
async function estadosDe(env, ids) {
  return new Map((await docsPorId(env, "ventas", ids)).map((r) => [r.id, JSON.parse(r.data).estado]));
}
// D1 acepta hasta 100 valores por consulta: un lote grande (hasta 500) se busca de a 90.
async function docsPorId(env, col, ids) {
  const filas = [];
  for (let i = 0; i < ids.length; i += 90) {
    const parte = ids.slice(i, i + 90);
    filas.push(...(await env.DB.prepare(`SELECT id, data FROM docs WHERE col = ? AND id IN (${parte.map(() => "?").join(",")})`).bind(col, ...parte).all()).results);
  }
  return filas;
}
function textoAviso(v) {
  const n = `N° ${v.numero}`;
  return [null,
    saldoDe(v) ? `Recibimos la seña de tu pedido ${n}. ¡Quedó confirmado!` : `Recibimos el pago de tu pedido ${n}. ¡Quedó confirmado!`,
    `Tu pedido ${n} entró en impresión.`,
    `¡Tu pedido ${n} está listo para entregar! Coordinamos la entrega por WhatsApp.`,
    `Entregamos tu pedido ${n}. ¡Gracias por tu compra!`][v.estado];
}
async function avisarPush(env, v) {
  const texto = textoAviso(v);
  if (texto) await enviarPush(env, "numero = ?", [String(v.numero)], { numero: String(v.numero), estado: v.estado, titulo: `Aukan3D · Pedido N° ${v.numero}`, texto });
}
// Manda el aviso a los navegadores de las filas de `push` que cumplen el filtro (numero = pedido, "novedades" o "panel:<usuario>").
// El texto queda en `ultimo` para que el service worker lo pida. Devuelve a cuántos navegadores se mandó.
// `parte`: el plan gratis de Workers deja 50 pedidos a otros servidores por llamada, así que se manda de a MAX_PUSH celulares
// (los anotados más recientemente primero); la novedad vuelve a llamar con parte 1, 2… hasta llegar a todos.
// `actualizado` es cuándo se anotó el celular: no se toca al mandar (si no, el orden no significaría nada).
async function enviarPush(env, filtro, valores, aviso, parte = 0) {
  await tablaPush(env);
  if (!parte) await env.DB.prepare(`UPDATE push SET ultimo = ? WHERE ${filtro}`).bind(JSON.stringify(aviso), ...valores).run();
  const { results } = await env.DB.prepare(`SELECT endpoint FROM push WHERE ${filtro} GROUP BY endpoint ORDER BY MAX(actualizado) DESC, endpoint
    LIMIT ${MAX_PUSH} OFFSET ${Math.max(0, parte | 0) * MAX_PUSH}`).bind(...valores).all();
  if (!results.length) return 0;
  const claves = await clavesPush(env), firmas = new Map(); // una firma por servicio (FCM, Apple…), no por celular
  const firma = (origen) => { if (!firmas.has(origen)) firmas.set(origen, jwtVapid(claves, origen)); return firmas.get(origen); };
  const ok = await Promise.all(results.map(async ({ endpoint }) => {
    const res = await fetch(endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "normal", "Content-Length": "0",
      Authorization: `vapid t=${await firma(new URL(endpoint).origin)}, k=${claves.publica}` } }).catch(() => null);
    if (res && (res.status === 404 || res.status === 410)) await env.DB.prepare("DELETE FROM push WHERE endpoint = ?").bind(endpoint).run(); // ya no existe
    return !!res?.ok;
  }));
  return ok.filter(Boolean).length; // a cuántos llegó de verdad
}
const MAX_PUSH = 40;
// Panel: el celular o la compu del equipo recibe avisos (tareas nuevas) aunque el panel esté cerrado.
async function altaPushPanel(req, env, quien) {
  let b;
  try { b = await leerJson(req, 2000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  if (!endpointValido(env, b.endpoint)) return json({ ok: false, error: "endpoint" }, 400);
  await tablaPush(env);
  await env.DB.prepare("INSERT INTO push (endpoint, numero, actualizado) VALUES (?, ?, ?) ON CONFLICT (endpoint, numero) DO UPDATE SET actualizado = excluded.actualizado")
    .bind(String(b.endpoint), "panel:" + quien.usuario, Date.now()).run();
  return json({ ok: true });
}

// ---------- novedades a clientes (ferias, promociones, productos nuevos), solo con su permiso ----------
// El cliente se anota desde la tienda y elige por dónde: WhatsApp, correo o avisos en el celular (push).
// Queda en la colección `suscriptores` (la ve el panel); el push se manda desde el panel. WhatsApp y correo los manda el negocio
// desde el panel con un toque por contacto (no hay envío automático: haría falta la API de WhatsApp de Meta o un servicio de correo).
const CANALES = ["whatsapp", "correo", "celular"];
const idSuscriptor = (tel, email) => ("s-" + (tel || email.replace(/[^a-z0-9]/g, "-"))).slice(0, 60);
// ---------- visitas de la tienda ----------
// Solo contadores por día (sin IP, cookies ni datos de la persona): visitas, de dónde llegan, celular o compu, y productos vistos.
// La tienda avisa una visita por sesión y cada producto que abre una vez por sesión.
// ref = el dominio de donde vino (l.instagram.com) o el utm_source del link (instagram).
const ORIGENES_VISITA = [["instagram", /instagram|^ig$/], ["facebook", /facebook|fb\.me|^fb$/], ["whatsapp", /whatsapp|wa\.me/], ["google", /google/], ["tiktok", /tiktok/],
  ["mercadolibre", /mercadoli/]];
export function origenVisita(ref) {
  const host = String(ref || "").toLowerCase().trim();
  if (!host) return "directo";
  return ORIGENES_VISITA.find(([, re]) => re.test(host))?.[0] || "otro";
}
async function nuevaVisita(req, env) {
  let b;
  try { b = await leerJson(req, 1_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  if (!(await pasaLimite(env, "vis:" + (req.headers.get("CF-Connecting-IP") || ""), 200, 600_000))) return json({ ok: false, error: "limite" }, 429);
  let claves;
  if (b.tipo === "visita") claves = ["visitas", "origen:" + origenVisita(b.ref), "disp:" + (b.disp === "cel" ? "cel" : "compu")];
  else if (b.tipo === "producto" && /^[\w.-]{1,40}$/.test(String(b.id))) claves = ["prod:" + b.id];
  else return json({ ok: false, error: "datos" }, 400);
  const db = await tabla(env.DB, "visitas"), dia = hoyUy();
  await db.batch(claves.map((c) => db.prepare("INSERT INTO visitas (dia, clave, n) VALUES (?, ?, 1) ON CONFLICT (dia, clave) DO UPDATE SET n = n + 1").bind(dia, c)));
  return json({ ok: true });
}
async function visitas(env, url) {
  const desde = url.searchParams.get("desde") || "", hasta = url.searchParams.get("hasta") || "";
  if (!FECHA_ISO.test(desde) || !FECHA_ISO.test(hasta)) return json({ ok: false, error: "fechas" }, 400);
  const db = await tabla(env.DB, "visitas");
  const { results } = await db.prepare("SELECT dia, clave, n FROM visitas WHERE dia BETWEEN ? AND ?").bind(desde, hasta).all();
  return json({ ok: true, filas: results });
}

async function altaNovedades(req, env) {
  let b;
  try { b = await leerJson(req, 5_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  if (!(await pasaLimite(env, "nov:" + (req.headers.get("CF-Connecting-IP") || ""), 10, 600_000))) return json({ ok: false, error: "limite" }, 429);
  const canales = CANALES.filter((c) => Array.isArray(b.canales) && b.canales.includes(c));
  const nombre = limpio(b.nombre, 60), whatsapp = limpio(b.whatsapp, 20), email = limpio(b.email, 120).toLowerCase(), endpoint = String(b.endpoint || "");
  if (b.web || b.acepto !== true || !nombre || !canales.length) return json({ ok: false, error: "datos" }, 400); // web: campo trampa
  if (canales.includes("whatsapp") && !/^\+?[0-9 ]{8,20}$/.test(whatsapp)) return json({ ok: false, error: "whatsapp" }, 400);
  if (canales.includes("correo") && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "email" }, 400);
  if (canales.includes("celular") && !endpointValido(env, endpoint)) return json({ ok: false, error: "endpoint" }, 400);
  const ahora = Date.now();
  if (canales.includes("celular")) {
    // Pocos celulares por conexión y por día: con muchos inventados se llenaba la lista de envío.
    if (!(await pasaLimite(env, "novcel:" + (req.headers.get("CF-Connecting-IP") || ""), 3, 86400_000))) return json({ ok: false, error: "limite" }, 429);
    await tablaPush(env);
    await env.DB.prepare("INSERT INTO push (endpoint, numero, actualizado) VALUES (?, 'novedades', ?) ON CONFLICT (endpoint, numero) DO UPDATE SET actualizado = excluded.actualizado").bind(endpoint, ahora).run();
  }
  const tel = digitos(whatsapp), mail = canales.includes("correo") ? email : "";
  let clave = "";
  if (tel || mail) { // solo celular (sin WhatsApp ni correo): no queda ningún dato personal, solo la suscripción del navegador
    const id = idSuscriptor(canales.includes("whatsapp") ? tel : "", mail);
    const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'suscriptores' AND id = ?").bind(id).first(), antes = r && JSON.parse(r.data);
    // Ya anotado (y sin baja): otra persona con ese WhatsApp o correo no le cambia nada; como mucho suma canales.
    const sigue = antes && !antes._borrado && !antes.baja && antes.clave;
    clave = sigue ? "" : b64url(crypto.getRandomValues(new Uint8Array(18))); // para darse de baja desde este navegador
    const doc = sigue ? { ...antes, canales: CANALES.filter((c) => antes.canales?.includes(c) || canales.includes(c)) }
      : { id, nombre, whatsapp: canales.includes("whatsapp") ? whatsapp : "", email: mail, canales, fecha: new Date(ahora).toISOString(), baja: "", clave: await hashToken(clave) };
    await guardarDoc(env, "suscriptores", doc.id, doc, ahora).run();
  }
  return json({ ok: true, canales, ...(clave ? { clave } : {}) });
}
// Baja: por el navegador (avisos al celular) o por WhatsApp / correo con la clave que recibió ese navegador al anotarse
// (así nadie da de baja a otro sabiendo su número). Los anotados antes de V1.44 no tienen clave. Desde el panel se puede siempre.
// Responde igual exista o no, para no revelar quién está anotado.
async function bajaNovedades(req, env) {
  let b;
  try { b = await leerJson(req, 2_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  if (!(await pasaLimite(env, "nov:" + (req.headers.get("CF-Connecting-IP") || ""), 10, 600_000))) return json({ ok: false, error: "limite" }, 429);
  if (b.endpoint) { await tablaPush(env); await env.DB.prepare("DELETE FROM push WHERE endpoint = ? AND numero = 'novedades'").bind(String(b.endpoint)).run(); }
  const tel = digitos(b.whatsapp), mail = limpio(b.email, 120).toLowerCase();
  for (const id of [tel.length >= 8 && idSuscriptor(tel, ""), mail.includes("@") && idSuscriptor("", mail)].filter(Boolean)) {
    const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'suscriptores' AND id = ?").bind(id).first();
    const d = r && JSON.parse(r.data);
    if (d && (!d.clave || d.clave === (await hashToken(b.clave)))) await guardarDoc(env, "suscriptores", id, { ...d, baja: new Date().toISOString() }).run();
  }
  return json({ ok: true });
}
// Desde el panel (permiso Mensajes): aviso a todos los celulares anotados. Queda en la colección `novedades` como historial.
async function enviarNovedad(req, env, quien) {
  let b;
  try { b = await leerJson(req, 5_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const titulo = limpio(b.titulo, 80), texto = limpio(b.texto, 300), url = /^#[\w-]{0,40}$|^\?p=[\w.-]{1,40}$/.test(String(b.url || "")) ? String(b.url) : "";
  const anotados = (await env.DB.prepare("SELECT COUNT(DISTINCT endpoint) AS n FROM push WHERE numero = 'novedades'").first()).n;
  // Tandas siguientes de la misma novedad (parte 1, 2…): se manda a los 40 celulares siguientes y se suman al total.
  const parte = Math.max(0, Math.round(+b.parte || 0));
  if (parte) {
    const r = await env.DB.prepare("SELECT data FROM docs WHERE col = 'novedades' AND id = ?").bind(limpio(b.id, 30)).first();
    const doc = r && JSON.parse(r.data);
    if (!doc || parte * MAX_PUSH >= anotados) return json({ ok: false, error: "datos" }, 400);
    doc.celulares = (doc.celulares || 0) + (await enviarPush(env, "numero = 'novedades'", [], {}, parte));
    await guardarDoc(env, "novedades", doc.id, doc).run();
    return json({ ok: true, celulares: doc.celulares, novedad: doc, quedan: Math.max(0, anotados - (parte + 1) * MAX_PUSH) });
  }
  if (!titulo || !texto) return json({ ok: false, error: "datos" }, 400);
  if (!(await pasaLimite(env, "novenv:" + quien.usuario, 10, 3600_000))) return json({ ok: false, error: "limite" }, 429);
  const celulares = await enviarPush(env, "numero = 'novedades'", [], { titulo, texto, url: "./" + url, tag: "novedad" });
  const ahora = Date.now(), doc = { id: "n" + ahora.toString(36), titulo, texto, url, tipo: limpio(b.tipo, 30), fecha: new Date(ahora).toISOString(), por: quien.nombre, celulares, anotados };
  await guardarDoc(env, "novedades", doc.id, doc, ahora).run();
  return json({ ok: true, celulares, novedad: doc, quedan: Math.max(0, anotados - MAX_PUSH) });
}
async function jwtVapid(claves, aud) {
  const cab = b64url(texto(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const cuerpo = b64url(texto(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://aukan3d.pages.dev" })));
  const k = await crypto.subtle.importKey("jwk", claves.privada, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, texto(`${cab}.${cuerpo}`));
  return `${cab}.${cuerpo}.${b64url(firma)}`;
}

// ---------- auditoría ----------
// Todo lo que se hace en el panel queda en la tabla `auditoria` de la base real (también lo hecho en pruebas, marcado así):
// fecha y hora, cuenta, acción y detalle. Nadie la edita ni la borra desde el panel; el lunes se borra lo de más de un año.
const DIAS_AUDITORIA = 365;
async function anotar(env, q, ip, accion, detalle) {
  await tabla(baseAjustes(env), "auditoria");
  await filaAuditoria(env, q, ip, accion, detalle).run();
}
const filaAuditoria = (env, q, ip, accion, detalle, fecha = Date.now()) => baseAjustes(env).prepare("INSERT INTO auditoria (fecha, usuario, nombre, base, accion, detalle, ip) VALUES (?, ?, ?, ?, ?, ?, ?)")
  .bind(fecha, limpio(q.usuario, 60), limpio(q.nombre || q.usuario, 60), env.PRUEBAS ? "pruebas" : "real", limpio(accion, 80), limpio(detalle, 1000), limpio(ip, 60));
async function podarAuditoria(env) {
  await (await tabla(env.DB, "auditoria")).prepare("DELETE FROM auditoria WHERE fecha < ?").bind(Date.now() - DIAS_AUDITORIA * 86400_000).run();
}
// Acciones sueltas del panel: ruta -> (cuerpo, env, respuesta) => [acción, detalle]. Nunca se anota una contraseña ni la credencial.
const nombreCliente = async (env, id) => { const [r] = await docsPorId(env, "clientes", [limpio(id, 60)]); return r ? JSON.parse(r.data).nombre : limpio(id, 60); };
const ACCIONES = {
  "/api/admin/mi-clave": () => ["Cambió su contraseña", ""],
  "/api/admin/cuentas": (b, env, { cuenta: c }) => [b.nueva ? "Creó una cuenta del panel" : "Modificó una cuenta del panel",
    `${c.usuario} · base ${c.entorno} · permisos: ${c.permisos.join(", ") || "ninguno"}${c.activo ? "" : " · desactivada"}`],
  "/api/admin/cuentas/clave": (b) => ["Reinició una contraseña", limpio(b.usuario, 30)],
  "/api/admin/cuentas/borrar": (b) => ["Borró una cuenta del panel", limpio(b.usuario, 30)],
  "/api/admin/mp": (b) => [b.token ? "Cargó la credencial de Mercado Pago" : "Quitó la credencial de Mercado Pago", ""],
  "/api/admin/mp/cobro": (b) => ["Generó un link de cobro", `Pedido N° ${limpio(b.numero, 12)} · $ ${Math.round(Number(b.monto)) || 0}${b.sena ? " (seña)" : ""}`],
  "/api/admin/distribuidores/invitar": async (b, env) => ["Invitó a un distribuidor", await nombreCliente(env, b.cliente)],
  "/api/admin/distribuidores": async (b, env, r) => ["Dio acceso a un distribuidor", `${await nombreCliente(env, b.cliente)} · usuario ${r.usuario}`],
  "/api/admin/distribuidores/quitar": (b) => ["Quitó el acceso a un distribuidor", limpio(b.usuario, 30)],
  "/api/admin/novedades": (b) => [b.parte ? "Siguió mandando una novedad" : "Envió una novedad a clientes", limpio(b.titulo || b.id, 80)],
  "/api/admin/respaldos": () => ["Hizo un respaldo", ""],
};
// Cambios del lote: una fila por registro creado, modificado o borrado, con los campos que cambiaron.
const COL_AUDITORIA = { productos: "producto", clientes: "cliente", ventas: "pedido", gastos: "gasto", medios: "medio de pago", usuarios: "usuario", cajas: "caja",
  mensajes: "mensaje", resenas: "reseña", cupones: "código de descuento", avisos: "aviso de stock", tareas: "tarea", materiales: "material", suscriptores: "suscriptor", novedades: "novedad", eventos: "evento", proveedores: "proveedor" };
const ESTADOS = ["Recibido", "A imprimir", "En impresión", "Listo para entregar", "Entregado"]; // igual que admin/datos.js
const LOTE_DETALLE = 60; // más que esto (un Excel grande) se anota resumido, sin leer lo anterior
async function docsViejos(env, lista) {
  if (lista.length > LOTE_DETALLE) return null;
  const porCol = new Map();
  for (const x of lista) porCol.set(x.col, [...(porCol.get(x.col) || []), String(x.id)]);
  const m = new Map();
  // Las fotos subidas (hasta ~190 KB cada una) no se leen: la base devuelve solo su largo, así no se pasa del tiempo de CPU.
  for (const [col, ids] of porCol) for (let i = 0; i < ids.length; i += 90) {
    const parte = ids.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT id, CASE WHEN json_type(d, '$.masFotos') = 'array'
      THEN json_set(d, '$.masFotos', (SELECT coalesce(sum(length(value)), 0) FROM json_each(d, '$.masFotos'))) ELSE d END AS data
      FROM (SELECT id, CASE WHEN json_extract(data, '$.foto') LIKE 'data:%' THEN json_set(data, '$.foto', length(json_extract(data, '$.foto')))
      ELSE data END AS d FROM docs WHERE col = ? AND id IN (${parte.map(() => "?").join(",")}))`).bind(col, ...parte).all();
    for (const r of results) m.set(col + "/" + r.id, JSON.parse(r.data));
  }
  return m;
}
const largoFoto = (d) => { // igual que docsViejos
  if (typeof d?.foto === "string" && d.foto.startsWith("data:")) d = { ...d, foto: d.foto.length };
  return Array.isArray(d?.masFotos) ? { ...d, masFotos: d.masFotos.reduce((s, f) => s + String(f).length, 0) } : d;
};
const tituloDoc = (col, id, d) => col === "ventas" ? "N° " + (d?.numero || id) : limpio(d?.nombre || d?.titulo || d?.concepto || d?.texto || id, 60);
const valorCorto = (k, v, nombres) => k === "estado" && Number.isInteger(v) ? ESTADOS[v] || v : k === "vendedor" && nombres?.has(v) ? limpio(nombres.get(v), 40) : v === true ? "sí" : v === false ? "no" : v == null || v === "" ? "vacío"
  : limpio(v, 40);
// Datos personales: en la Auditoría va solo el nombre del campo, no el valor (la puede leer quien no ve clientes).
// costo, monto y nota: la Auditoría la ve quien tiene Accesos, que puede no ver costos, gastos ni notas de clientes.
const PRIVADOS = new Set(["whatsapp", "email", "tel", "dir", "direccion", "zona", "entrega", "pin", "costo", "monto", "nota"]); // pin: hash del PIN de feria (V1.43)
const simple = (v) => v == null || (typeof v !== "object" && !String(v).startsWith("data:")); // listas y objetos: solo el nombre del campo
// nombres: id -> nombre de los vendedores, para que el cambio de vendedor de un pedido se lea (V1.55).
export function cambiosDoc(col, id, antes, despues, nombres) {
  const borrado = !despues || despues._borrado, nuevo = !antes || antes._borrado;
  if (borrado && nuevo) return null;
  if (borrado) return ["Borró " + COL_AUDITORIA[col], tituloDoc(col, id, antes)];
  if (nuevo) return ["Creó " + COL_AUDITORIA[col], tituloDoc(col, id, despues)];
  if (!antes.descatalogado !== !despues.descatalogado) return [(despues.descatalogado ? "Descatalogó " : "Reactivó ") + COL_AUDITORIA[col], tituloDoc(col, id, despues)];
  const campos = [...new Set([...Object.keys(antes), ...Object.keys(despues)])].filter((k) => JSON.stringify(antes[k]) !== JSON.stringify(despues[k]))
    .map((k) => k === "masFotos" ? "más fotos" : k !== "foto" && !PRIVADOS.has(k) && simple(antes[k]) && simple(despues[k]) ? `${k}: ${valorCorto(k, antes[k], nombres)} → ${valorCorto(k, despues[k], nombres)}` : k);
  return campos.length ? ["Modificó " + COL_AUDITORIA[col], `${tituloDoc(col, id, despues)} · ${campos.join("; ")}`] : null;
}
async function filasLote(env, q, ip, set, del, viejos, ahora) {
  let filas;
  if (viejos) {
    const ids = [...new Set(set.filter((x) => x.col === "ventas" && viejos.has("ventas/" + x.id) && viejos.get("ventas/" + x.id).vendedor !== x.data?.vendedor)
      .flatMap((x) => [x.data?.vendedor, viejos.get("ventas/" + x.id).vendedor]).filter((v) => v && typeof v === "string"))];
    const nombres = new Map(ids.length ? (await docsPorId(env, "usuarios", ids)).map((r) => [r.id, JSON.parse(r.data).nombre || r.id]) : []);
    filas = [...set.map((x) => [x.col, x.id, largoFoto(x.data)]), ...del.map((x) => [x.col, x.id, null])].map(([col, id, d]) => cambiosDoc(col, id, viejos.get(col + "/" + id), d, nombres)).filter(Boolean);
  }
  else { // lote grande: cuántos de cada cosa; pedidos y códigos de descuento (plata) igual van uno por uno, sin el detalle de campos
    const n = new Map(), unoPorUno = (x) => x.col === "ventas" || x.col === "cupones";
    for (const x of set) if (!unoPorUno(x)) n.set(x.col, (n.get(x.col) || 0) + 1);
    // Precios: se leen solo esos números (sin las fotos) y cada cambio va en su fila.
    const prods = set.filter((x) => x.col === "productos");
    const precios = new Map();
    for (let i = 0; i < prods.length; i += 90) {
      const parte = prods.slice(i, i + 90).map((x) => String(x.id));
      const { results } = await env.DB.prepare(`SELECT id, json_extract(data, '$.precio') AS precio FROM docs WHERE col = 'productos' AND id IN (${parte.map(() => "?").join(",")})`).bind(...parte).all();
      for (const r of results) precios.set(r.id, r.precio);
    }
    const cambioPrecio = prods.filter((x) => precios.has(String(x.id)) && precios.get(String(x.id)) !== x.data.precio)
      .map((x) => ["Cambió un precio en bloque", `${tituloDoc("productos", x.id, x.data)} · precio: ${valorCorto("precio", precios.get(String(x.id)))} → ${valorCorto("precio", x.data.precio)}`]);
    filas = [...cambioPrecio, ...set.filter(unoPorUno).map((x) => ["Guardó en bloque " + COL_AUDITORIA[x.col], tituloDoc(x.col, x.id, x.data)]),
      ...del.filter(unoPorUno).map((x) => ["Borró en bloque " + COL_AUDITORIA[x.col], tituloDoc(x.col, x.id, null)]),
      ...(n.size ? [["Guardó en bloque", [...n].map(([c, k]) => `${k} × ${COL_AUDITORIA[c]}`).join(", ")]] : []),
      ...(del.some((x) => !unoPorUno(x)) ? [["Borró en bloque", `${del.filter((x) => !unoPorUno(x)).length} registros`]] : [])];
  }
  if (filas.length) await tabla(baseAjustes(env), "auditoria");
  return filas.map(([accion, detalle]) => filaAuditoria(env, q, ip, accion, detalle, ahora));
}
// Lectura para la pantalla Auditoría (permiso Accesos): de a 200, de la más nueva a la más vieja. Quien no entra a la base real ve solo lo de pruebas.
async function verAuditoria(env, url, q) {
  const db = await tabla(baseAjustes(env), "auditoria"), sp = url.searchParams;
  const desde = Number(sp.get("desde")) || 0, hasta = Number(sp.get("hasta")) || Date.now() + 60_000, antesDe = Number(sp.get("antes")) || Number.MAX_SAFE_INTEGER;
  const usuario = limpio(sp.get("usuario"), 60), buscar = limpio(sp.get("q"), 60);
  const { results } = await db.prepare(`SELECT id, fecha, usuario, nombre, base, accion, detalle, ip FROM auditoria
    WHERE fecha >= ? AND fecha <= ? AND id < ? AND (? = '' OR usuario = ?) AND (? = '' OR accion LIKE ? OR detalle LIKE ?) AND (? OR base = 'pruebas')
    ORDER BY id DESC LIMIT 200`).bind(desde, hasta, antesDe, usuario, usuario, buscar, `%${buscar}%`, `%${buscar}%`, q.real ? 1 : 0).all();
  const { results: usuarios } = await db.prepare("SELECT usuario, MAX(nombre) AS nombre FROM auditoria WHERE (? OR base = 'pruebas') AND accion <> 'Ingreso fallido' GROUP BY usuario ORDER BY nombre").bind(q.real ? 1 : 0).all();
  return json({ ok: true, filas: results, usuarios, mas: results.length === 200 });
}

// ---------- Feedback del equipo (V1.56): mejoras, errores o problemas con capturas, como tickets ----------
// Cualquier cuenta del panel manda tickets y ve los de todo el equipo con sus respuestas (V2.04, pedido del cliente);
// comenta solo en los suyos. Quien tiene "base" (dev) cambia el estado y responde en todos.
// Van a la base real siempre (también desde pruebas, marcados con la base), para que la bandeja sea una sola.
const TIPOS_TICKET = ["Mejora", "Error", "Otro"], ESTADOS_TICKET = ["nuevo", "curso", "resuelto"];
const MAX_CAPTURAS = 3, MAX_CAPTURA = 450_000; // el panel las achica a ~300 KB en WebP; 3 entran holgadas en una fila de D1 (2 MB)
const esDev = (q) => q.permisos.includes("base");
const capturasOk = (l) => l.length <= MAX_CAPTURAS && l.every((c) => typeof c === "string" && c.length <= MAX_CAPTURA && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(c));
const MAX_FILA_TICKET = 1_900_000; // D1: hasta 2 MB por fila; el ticket guarda sus capturas y las de las respuestas
const tablaTickets = (env) => tabla(baseAjustes(env), "tickets");
async function listaTickets(env, q) {
  const { results } = await (await tablaTickets(env)).prepare(`SELECT id, fecha, usuario, nombre, base, tipo, texto, estado, actualizado,
    json_array_length(capturas) AS capturas, json_array_length(comentarios) AS comentarios,
    json_extract(comentarios, '$[#-1].dev') AS ultimoDev FROM tickets ORDER BY id DESC LIMIT 300`).all();
  return json({ ok: true, tickets: results });
}
async function ticketDe(env, q, id) {
  const t = await (await tablaTickets(env)).prepare("SELECT * FROM tickets WHERE id = ?").bind(id).first();
  return t ? { ...t, capturas: JSON.parse(t.capturas), comentarios: JSON.parse(t.comentarios) } : null;
}
async function verTicket(env, q, id) {
  const t = await ticketDe(env, q, id);
  return t ? json({ ok: true, ticket: t }) : json({ ok: false, error: "no existe" }, 404);
}
async function nuevoTicket(req, env, q) {
  let b;
  try { b = await leerJson(req); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const texto = limpio(b.texto, 3000), capturas = Array.isArray(b.capturas) ? b.capturas : [];
  if (!TIPOS_TICKET.includes(b.tipo) || !texto) return json({ ok: false, error: "invalido" }, 400);
  if (!capturasOk(capturas)) return json({ ok: false, error: "capturas" }, 400);
  if (!(await pasaLimite({ DB: baseAjustes(env) }, "ticket:" + q.usuario, 20, 3600_000))) return json({ ok: false, error: "limite" }, 429);
  const ahora = Date.now();
  const r = await (await tablaTickets(env)).prepare(`INSERT INTO tickets (fecha, usuario, nombre, base, tipo, texto, estado, capturas, comentarios, actualizado)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'nuevo', ?7, '[]', ?1) RETURNING id`).bind(ahora, q.usuario, limpio(q.nombre, 60), entornoAqui(env), b.tipo, texto, JSON.stringify(capturas)).first();
  return json({ ok: true, id: r.id });
}
// Comentario (quien lo mandó o dev), con capturas opcionales (la solución, por ejemplo), y estado (solo dev).
// Cada cambio de estado queda en los comentarios, como historia del ticket.
async function cambiarTicket(req, env, q) {
  let b;
  try { b = await leerJson(req, 1_500_000); } catch { return json({ ok: false, error: "invalido" }, 400); }
  const capturas = Array.isArray(b.capturas) ? b.capturas : [];
  if (!capturasOk(capturas)) return json({ ok: false, error: "capturas" }, 400);
  const t = await ticketDe(env, q, Number(b.id) || 0);
  if (!t) return json({ ok: false, error: "no existe" }, 404);
  if (!esDev(q) && t.usuario !== q.usuario) return json({ ok: false, error: "permiso" }, 403); // el equipo lee todos, comenta los suyos
  const texto = limpio(b.comentario, 2000), estado = b.estado && b.estado !== t.estado ? b.estado : "";
  if (estado && (!esDev(q) || !ESTADOS_TICKET.includes(estado))) return json({ ok: false, error: "permiso" }, 403);
  if (!texto && !estado && !capturas.length) return json({ ok: false, error: "invalido" }, 400);
  if (t.comentarios.length >= 100) return json({ ok: false, error: "limite" }, 429);
  const ahora = Date.now();
  t.comentarios.push({ fecha: ahora, usuario: q.usuario, nombre: limpio(q.nombre, 60), dev: esDev(q), texto, ...(estado ? { estado } : {}), ...(capturas.length ? { capturas } : {}) });
  if (JSON.stringify(t.capturas).length + JSON.stringify(t.comentarios).length > MAX_FILA_TICKET) return json({ ok: false, error: "grande" }, 413);
  await baseAjustes(env).prepare("UPDATE tickets SET estado = ?, comentarios = ?, actualizado = ? WHERE id = ?").bind(estado || t.estado, JSON.stringify(t.comentarios), ahora, t.id).run();
  return json({ ok: true, ticket: { ...t, estado: estado || t.estado, actualizado: ahora } });
}

// ---------- cuentas de clientes de la tienda (V1.75): se entra solo con Google ----------
// La tienda manda el "credential" de Google (un JWT firmado por Google); acá se verifica la firma, el emisor, el destinatario (nuestro
// ID de cliente, GOOGLE_CLIENT_ID en wrangler.toml) y el vencimiento, y se da un pase propio de 30 días. Sin contraseñas nuestras.
// La cuenta vive en la tabla `clientes_web` de cada base: id = "sub" de Google (no cambia aunque la persona cambie de correo).
// Sus pedidos son los que hizo con la sesión abierta y los que reclamó con número + WhatsApp (el mismo control que "Mis pedidos").
const EMISORES_GOOGLE = ["accounts.google.com", "https://accounts.google.com"];
const DIAS_PASE_CLIENTE = 30, MAX_PEDIDOS_CUENTA = 100;
let clavesGoogle = { hasta: 0, claves: {} };
async function claveGoogle(env, kid) {
  if (Date.now() > clavesGoogle.hasta || !clavesGoogle.claves[kid]) {
    const r = await fetch(env.GOOGLE_CERTS || "https://www.googleapis.com/oauth2/v3/certs"); // GOOGLE_CERTS: solo para pruebas locales
    if (!r.ok) return null;
    const edad = Number(/max-age=(\d+)/.exec(r.headers.get("Cache-Control") || "")?.[1]) || 3600;
    clavesGoogle = { hasta: Date.now() + Math.min(edad, 86400) * 1000, claves: Object.fromEntries(((await r.json()).keys || []).map((k) => [k.kid, k])) };
  }
  const jwk = clavesGoogle.claves[kid];
  return jwk ? crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]) : null;
}
const leerParte = (t) => JSON.parse(new TextDecoder().decode(deB64(t)));
export async function datosDeGoogle(env, credencial, ahora = Date.now()) {
  const [cab, datos, firma, sobra] = String(credencial || "").split(".");
  if (!firma || sobra !== undefined || !env.GOOGLE_CLIENT_ID) return null;
  try {
    const h = leerParte(cab);
    if (h.alg !== "RS256") return null;
    const clave = await claveGoogle(env, String(h.kid));
    if (!clave || !(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", clave, deB64(firma), texto(cab + "." + datos)))) return null;
    const t = leerParte(datos), s = ahora / 1000;
    if (!EMISORES_GOOGLE.includes(t.iss) || t.aud !== env.GOOGLE_CLIENT_ID || !(t.exp > s - 60) || !(t.iat < s + 300)) return null;
    if (!t.sub || t.email_verified !== true || !t.email) return null;
    return { sub: limpio(t.sub, 60), email: limpio(t.email, 120).toLowerCase(), nombre: limpio(t.name, 80) };
  } catch { return null; }
}
// "cliente." delante: un pase del panel no sirve acá ni uno de acá en el panel, aunque los dos se firmen con FIRMA.
async function paseCliente(env, id) {
  const ahora = Date.now(), datos = b64url(texto(JSON.stringify({ c: id, iat: ahora, exp: ahora + DIAS_PASE_CLIENTE * 86400_000 })));
  return `${datos}.${await hmac(env.FIRMA, "cliente." + datos)}`;
}
const tablaCuentasWeb = (env) => tabla(env.DB, "clientes_web");
async function cuentaWeb(env, id) {
  const r = await (await tablaCuentasWeb(env)).prepare("SELECT data FROM clientes_web WHERE id = ?").bind(String(id)).first();
  return r ? { id: String(id), pedidos: [], ...JSON.parse(r.data) } : null;
}
const guardarCuentaWeb = async (env, { id, ...c }) => (await tablaCuentasWeb(env)).prepare(`INSERT INTO clientes_web (id, data, actualizado) VALUES (?1, ?2, ?3)
  ON CONFLICT (id) DO UPDATE SET data = excluded.data, actualizado = excluded.actualizado`)
  .bind(id, JSON.stringify({ ...c, pedidos: [...new Set(c.pedidos.map(String))].slice(0, MAX_PEDIDOS_CUENTA) }), Date.now()).run();
// Cerrar sesión anota la hora: los pases anteriores dejan de valer (en este y en otros dispositivos).
async function cuentaDePase(env, pase) {
  const [datos, firma] = String(pase || "").replace(/^Bearer /, "").split(".");
  if (!datos || !firma || !env.FIRMA || !mismo(await hmac(env.FIRMA, "cliente." + datos), firma)) return null;
  try {
    const t = leerParte(datos);
    if (!(t.exp > Date.now())) return null;
    const c = await cuentaWeb(env, t.c);
    return c && (Number(t.iat) || 0) >= (c.salio || 0) ? c : null;
  } catch { return null; }
}
const CAMPOS_CUENTA = { nombre: 80, whatsapp: 20, departamento: 40, ciudad: 80, barrio: 80, direccion: 160 };
// soloVacios: al entrar con Google, lo guardado en el dispositivo completa lo que falte, sin pisar lo que ya tiene la cuenta.
function datosCuenta(d, antes = {}, soloVacios = false) {
  const c = { ...antes };
  for (const [k, max] of Object.entries(CAMPOS_CUENTA)) {
    const v = limpio(d && d[k], max);
    if (k === "whatsapp" && v && !/^\+?[0-9 ]{8,20}$/.test(v)) continue;
    if (!(soloVacios && c[k])) c[k] = v;
  }
  return c;
}
// Pedidos de la cuenta en el formato de "Mis pedidos" de la tienda.
async function pedidosCuenta(env, c) {
  if (!c.pedidos.length) return [];
  const { results } = await env.DB.prepare(`SELECT data FROM docs WHERE col = 'ventas' AND id IN (${c.pedidos.map(() => "?").join(",")})`).bind(...c.pedidos).all();
  const ventas = results.map((r) => JSON.parse(r.data)).filter((v) => !v._borrado);
  const ids = [...new Set(ventas.map((v) => String(v.cliente)))];
  const tel = new Map(ids.length ? (await env.DB.prepare(`SELECT id, data FROM docs WHERE col = 'clientes' AND id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all())
    .results.map((x) => [x.id, limpio(JSON.parse(x.data).whatsapp, 30)]) : []);
  return ventas.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map((v) => ({ numero: String(v.numero), fecha: v.fecha, estado: v.estado, sena: !!v.sena,
    total: totalDe(v), items: v.items.map((i) => ({ id: String(i.id), nombre: limpio(i.nombre, 120), cant: i.cant, precio: i.precio })),
    pagos: (v.pagos || []).map((x) => ({ fecha: x.fecha, monto: x.monto, ...(x.mp ? { mp: String(x.mp) } : {}) })), cliente: { whatsapp: tel.get(String(v.cliente)) || "" } }));
}
const respuestaCuenta = async (env, c, extra = {}) => json({ ok: true, ...extra, cuenta: { email: c.email, ...datosCuenta(c) }, pedidos: await pedidosCuenta(env, c) });
async function cuentaTienda(req, env, p, m) {
  const ip = req.headers.get("CF-Connecting-IP") || "";
  if (!(await pasaLimite(env, "cta:" + ip, 60, 600_000))) return json({ ok: false, error: "limite" }, 429);
  let b = {};
  if (m === "POST") try { b = await leerJson(req, 20_000) || {}; } catch { return json({ ok: false, error: "invalido" }, 400); }
  if (m === "POST" && p === "/api/cuenta/google") {
    const g = await datosDeGoogle(env, b.credencial);
    if (!g) return json({ ok: false, error: "google" }, 401);
    // Una cuenta por correo (V1.77): si ya la creó con correo y contraseña, Google entra a esa misma.
    const antes = await cuentaWeb(env, g.sub) || await cuentaPorCorreo(env, g.email);
    // Primera vez: se suman los datos y pedidos que la persona tenía guardados en este dispositivo (cuentas de antes de V1.75).
    let c = { ...datosCuenta(b.perfil, antes || { nombre: g.nombre, creada: Date.now() }, true), id: antes ? antes.id : g.sub, email: g.email, google: g.sub, verificado: true, pedidos: antes ? antes.pedidos : [] };
    if (antes && !confirmada(antes)) delete c.hash; // contraseña de alguien que nunca confirmó el correo: no vale (Google sí lo confirmó)
    delete c.codigo;
    c = await reclamar(env, c, b.pedidos);
    await guardarCuentaWeb(env, c);
    return respuestaCuenta(env, c, { token: await paseCliente(env, g.sub), nueva: !antes });
  }
  if (m === "POST" && CON_CORREO[p]) return CON_CORREO[p](env, b, ip);
  const c = await cuentaDePase(env, req.headers.get("Authorization"));
  if (!c) return json({ ok: false, error: "sesion" }, 401);
  if (m === "GET" && p === "/api/cuenta") return respuestaCuenta(env, c);
  if (m === "POST" && p === "/api/cuenta") {
    const nueva = await reclamar(env, b.datos ? datosCuenta(b.datos, c) : c, b.pedidos);
    await guardarCuentaWeb(env, nueva);
    return respuestaCuenta(env, nueva);
  }
  if (m === "POST" && p === "/api/cuenta/salir") { await guardarCuentaWeb(env, { ...c, salio: Date.now() }); return json({ ok: true }); }
  // Borrar la cuenta: se van sus datos de la tienda. Los pedidos siguen en el panel (son ventas del negocio), pero sin la cuenta.
  if (m === "POST" && p === "/api/cuenta/borrar") { await (await tablaCuentasWeb(env)).prepare("DELETE FROM clientes_web WHERE id = ?").bind(c.id).run(); return json({ ok: true }); }
  return json({ ok: false, error: "no existe" }, 404);
}
// Pedidos que se suman a la cuenta: solo si el WhatsApp coincide con el del pedido (pedidosDelCliente, hasta 20 por vez).
async function reclamar(env, c, lista) {
  const suyos = await pedidosDelCliente(env, lista);
  return suyos.length ? { ...c, pedidos: [...suyos.map((v) => String(v.numero)), ...c.pedidos] } : c;
}

// ---------- cuentas con correo y contraseña (V1.77) ----------
// Crear la cuenta manda un código de 6 números al correo (Brevo); recién con el código la cuenta queda confirmada y se puede entrar.
// "Olvidé mi contraseña" manda otro código y con él se elige una contraseña nueva (sirve también para ponerle contraseña a una cuenta de Google).
// Una cuenta por correo: id "e:<correo>" si nació así; si nació con Google, la misma fila. La contraseña usa el mismo PBKDF2 que el panel.
const CORREO_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/, MIN_CLAVE = 8, VENCE_CODIGO = 15 * 60_000, INTENTOS_CODIGO = 5;
async function cuentaPorCorreo(env, email) {
  const r = await (await tablaCuentasWeb(env)).prepare("SELECT id, data FROM clientes_web WHERE json_extract(data, '$.email') = ? LIMIT 1").bind(email).first();
  return r ? { id: r.id, pedidos: [], ...JSON.parse(r.data) } : null;
}
// Las cuentas que nacieron con Google (id = sub, V1.75) ya tienen el correo confirmado por Google.
const confirmada = (c) => !!c && (c.verificado || !String(c.id).startsWith("e:"));
const correoDe = (b) => limpio(b && b.email, 120).toLowerCase();
const claveValida = (k) => typeof k === "string" && k.length >= MIN_CLAVE && k.length <= 72;
const hashCodigo = (env, email, codigo) => hmac(env.FIRMA, `codigo.${email}.${codigo}`);
// Brevo (BREVO_API_KEY, secreto del Worker). Remitente contacto@aukan3d.uy, verificado en Brevo. BREVO_API: solo para pruebas locales.
async function mandarMail(env, para, asunto, lineas) {
  if (!env.BREVO_API_KEY) return false;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#222">${lineas.map((l) => `<p>${l}</p>`).join("")}<p style="color:#777;font-size:13px">Aukan3D · aukan3d.uy</p></div>`;
  try {
    const r = await fetch((env.BREVO_API || "https://api.brevo.com") + "/v3/smtp/email", { method: "POST",
      headers: { "api-key": String(env.BREVO_API_KEY).trim(), "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: { name: "Aukan3D", email: env.MAIL_REMITENTE || "contacto@aukan3d.uy" }, to: [{ email: para }], subject: asunto, htmlContent: html,
        textContent: lineas.join("\n\n").replace(/<[^>]+>/g, "") }) });
    if (!r.ok) console.error("brevo", r.status, await r.text());
    return r.ok;
  } catch (e) { console.error("brevo", e); return false; }
}
// Pocos códigos por correo (5 por hora) para que nadie use la tienda para llenarle la casilla a otra persona.
async function mandarCodigo(env, c, para) {
  if (!(await pasaLimite(env, "cod:" + c.email, 5, 3600_000))) return "limite";
  const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
  const ok = await mandarMail(env, c.email, `Tu código de Aukan3D: ${codigo}`, [para === "clave" ? "Pediste cambiar la contraseña de tu cuenta en la tienda de Aukan3D." : "¡Gracias por crear tu cuenta en la tienda de Aukan3D!",
    `Tu código es: <b style="font-size:24px;letter-spacing:4px">${codigo}</b>`, "Vence en 15 minutos. Si no fuiste vos, ignorá este correo: tu cuenta sigue igual."]);
  if (!ok) return "correo";
  await guardarCuentaWeb(env, { ...c, codigo: { h: await hashCodigo(env, c.email, codigo), vence: Date.now() + VENCE_CODIGO, intentos: 0, para } });
  return "";
}
const CON_CORREO = {
  "/api/cuenta/registro": async (env, b) => {
    const email = correoDe(b), nombre = limpio(b.nombre, 80);
    if (!CORREO_OK.test(email) || !nombre) return json({ ok: false, error: "datos" }, 400);
    if (!claveValida(b.clave)) return json({ ok: false, error: "clave" }, 400);
    const antes = await cuentaPorCorreo(env, email);
    if (confirmada(antes)) return json({ ok: false, error: "existe", google: !antes.hash }, 409);
    // Sin confirmar (nunca puso el código): se puede volver a crear; lo de antes no vale.
    const c = { ...datosCuenta(b.perfil, { nombre, creada: Date.now() }, true), nombre, id: antes ? antes.id : "e:" + email, email, hash: await hashClave(b.clave), verificado: false, pedidos: [] };
    const error = await mandarCodigo(env, c, "registro");
    return error ? json({ ok: false, error }, error === "limite" ? 429 : 502) : json({ ok: true });
  },
  // Siempre "ok" aunque el correo no tenga cuenta: así no sirve para averiguar quién es cliente.
  "/api/cuenta/olvide": async (env, b) => {
    const c = await cuentaPorCorreo(env, correoDe(b));
    if (confirmada(c)) {
      const error = await mandarCodigo(env, c, "clave");
      if (error === "correo") return json({ ok: false, error }, 502);
    }
    return json({ ok: true });
  },
  "/api/cuenta/codigo": async (env, b) => {
    const email = correoDe(b), c = email && await cuentaPorCorreo(env, email), k = c && c.codigo;
    if (!k || k.vence < Date.now() || k.intentos >= INTENTOS_CODIGO) return json({ ok: false, error: "codigo" }, 400);
    if (k.para === "clave" && !claveValida(b.clave)) return json({ ok: false, error: "clave" }, 400);
    if (!mismo(await hashCodigo(env, email, limpio(b.codigo, 10).replace(/\D/g, "")), k.h)) {
      await guardarCuentaWeb(env, { ...c, codigo: { ...k, intentos: k.intentos + 1 } });
      return json({ ok: false, error: "codigo", quedan: INTENTOS_CODIGO - k.intentos - 1 }, 400);
    }
    const { codigo, ...resto } = c, ahora = Date.now();
    // Contraseña nueva: los pases de antes dejan de valer (si alguien más había entrado, queda afuera).
    let nueva = { ...resto, verificado: true, ...(k.para === "clave" ? { hash: await hashClave(b.clave), salio: ahora - 1 } : {}) };
    nueva = await reclamar(env, nueva, b.pedidos);
    await guardarCuentaWeb(env, nueva);
    return respuestaCuenta(env, nueva, { token: await paseCliente(env, c.id), nueva: k.para === "registro" });
  },
  // Límite por correo además del de la conexión: 10 intentos cada 15 minutos.
  "/api/cuenta/ingresar": async (env, b) => {
    const email = correoDe(b);
    if (!email || typeof b.clave !== "string") return json({ ok: false, error: "datos" }, 400);
    if (!(await pasaLimite(env, "clv:" + email, 10, 900_000))) return json({ ok: false, error: "limite" }, 429);
    const c = await cuentaPorCorreo(env, email);
    const ok = await claveCorrecta(b.clave.slice(0, 72), confirmada(c) && c.hash ? c.hash : env.ADMIN_CLAVE_HASH); // sin cuenta igual se calcula, para tardar lo mismo
    if (!confirmada(c) || !c.hash || !ok) return json({ ok: false, error: "credenciales" }, 401);
    const nueva = await reclamar(env, c, b.pedidos);
    if (nueva !== c) await guardarCuentaWeb(env, nueva);
    return respuestaCuenta(env, nueva, { token: await paseCliente(env, c.id) });
  },
};
