// Prueba el servidor contra la base local. Antes: npm run dev (en otra terminal) con .dev.vars de prueba.
// Uso: node test.mjs [url] [contraseña]
import assert from "node:assert";
import http from "node:http";

const API = process.argv[2] || "http://localhost:8787";
const CLAVE = process.argv[3] || "clave-de-prueba-123";
const ORIGEN = "http://localhost:8090";
const pedir = async (ruta, { body, token, metodo, origen = ORIGEN, ip } = {}) => {
  const headers = { Origin: origen };
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;
  if (ip) headers["CF-Connecting-IP"] = ip;
  const r = await fetch(API + ruta, { method: metodo || (body ? "POST" : "GET"), headers, body: body && JSON.stringify(body) });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch {}
  return { r, t, j };
};
const unico = String(Date.now()).slice(-8);

// Ficha técnica pública (sin servidor): solo los datos marcados, en texto para la tienda.
const { fichaPublica, origenVisita } = await import("./src/index.js");
assert.deepStrictEqual(["", "l.instagram.com", "instagram", "m.facebook.com", "www.google.com.uy", "wa.me", "evil.com"].map(origenVisita), ["directo", "instagram", "instagram", "facebook", "google", "whatsapp", "otro"]);
assert.strictEqual(fichaPublica({ ficha: { gramos: 1250, metros: 40, minutos: 390, colores: 3, publica: ["gramos", "minutos", "colores", "x"] } }), "Peso: 1,25 kg | Tiempo de impresión: 6 h 30 min | Colores: 3");
assert.strictEqual(fichaPublica({ ficha: { gramos: 120, minutos: 45, publica: ["gramos", "minutos", "metros"] } }), "Peso: 120 g | Tiempo de impresión: 45 min");
assert.strictEqual(fichaPublica({}), "");
assert.strictEqual(fichaPublica({ ficha: { colores: 3, tonos: ["Rojo", "Naranja|x", "Amarillo, claro"], publica: ["colores"] } }), "Colores: Rojo, Naranja x y Amarillo claro");
assert.strictEqual(fichaPublica({ ficha: { tonos: ["Negro"], publica: ["colores"] } }), "Colores: Negro");
const deB64 = (t) => Uint8Array.from(Buffer.from(t.replace(/-/g, "+").replace(/_/g, "/"), "base64"));

// Catálogo público.
const cat = await pedir("/api/productos.csv");
assert.strictEqual(cat.r.status, 200);
assert.match(cat.t, /^id,categoria,subcategoria,nombre,precio,foto,activo/);
assert.match(cat.t.split("\r\n")[0], /,portada,oferta,quedan$/); // foto elegida para el menú de categorías
assert.strictEqual(cat.r.headers.get("access-control-allow-origin"), ORIGEN);
assert.strictEqual((await pedir("/api/productos.csv", { origen: "https://otro.com" })).r.headers.get("access-control-allow-origin"), null);
const cors = async (o) => (await pedir("/api/productos.csv", { origen: o })).r.headers.get("access-control-allow-origin");
assert.strictEqual(await cors("https://abc123.aukan3d.pages.dev"), "https://abc123.aukan3d.pages.dev"); // vista previa de Pages
assert.strictEqual(await cors("https://aukan3d.pages.dev"), "https://aukan3d.pages.dev");
assert.strictEqual(await cors("https://otroaukan3d.pages.dev"), null);
const [, primera] = cat.t.split("\r\n");
const idProd = primera.split(",")[0], precioProd = Number(primera.split(",")[4]);

// Pedido: el precio sale de la base, no del navegador.
const cliente = { nombre: "Prueba", whatsapp: "+598 9" + unico, email: "", entrega: "Retiro", modo: "sena" };
const ped = await pedir("/api/pedidos", { body: { cliente, items: [{ id: idProd, cant: 2, precio: 1 }] } });
assert.strictEqual(ped.r.status, 200, ped.t);
assert.strictEqual(ped.j.total, precioProd * 2);
assert.strictEqual(ped.j.aPagar, Math.ceil(precioProd));
assert.ok(ped.j.numero > 1000);
assert.strictEqual((await pedir("/api/pedidos", { body: { cliente: { ...cliente, web: "x" }, items: [{ id: idProd, cant: 1 }] } })).r.status, 400);
assert.strictEqual((await pedir("/api/pedidos", { body: { cliente, items: [{ id: "no-existe", cant: 1 }] } })).r.status, 400);
assert.strictEqual((await pedir("/api/pedidos", { body: { cliente: { ...cliente, whatsapp: "abc" }, items: [{ id: idProd }] } })).r.status, 400);
// Límite por conexión (20 cada 10 minutos), no por WhatsApp: pedidos con el WhatsApp de otra persona no le bloquean los suyos (V1.45).
const sigue = [];
for (let i = 0; i < 6; i++) sigue.push((await pedir("/api/pedidos", { body: { cliente, items: [{ id: idProd, cant: 1 }] }, ip: "10.60." + (unico % 200) + "." + i })).r.status);
assert.deepStrictEqual(sigue, [200, 200, 200, 200, 200, 200]);

// Solicitud de presupuesto (productos sin precio): entra sin pago, a $0 y marcada; no se mezcla con productos con precio.
const sinPrecio = cat.t.split("\r\n").slice(1).map((l) => l.split(",")).find((c) => c[4] === "")?.[0];
if (sinPrecio) {
  const cliP = { nombre: "Presu", whatsapp: "+598 95" + unico.slice(-6), comentario: "Con el nombre Juan" };
  const pre = await pedir("/api/pedidos", { body: { cliente: cliP, presupuesto: true, items: [{ id: sinPrecio, cant: 3 }] }, ip: "10.4.0.1" });
  assert.strictEqual(pre.r.status, 200, pre.t);
  assert.strictEqual(pre.j.total, 0);
  assert.strictEqual(pre.j.pago, "");
  assert.strictEqual((await pedir("/api/pedidos", { body: { cliente: cliP, presupuesto: true, items: [{ id: idProd, cant: 1 }] }, ip: "10.4.0.1" })).r.status, 400);
  assert.strictEqual((await pedir("/api/pedidos", { body: { cliente: cliP, items: [{ id: sinPrecio, cant: 1 }] }, ip: "10.4.0.1" })).r.status, 400);
} else console.log("(sin productos sin precio en la base local: salteo la prueba de presupuesto)");

// Estado para "Mis pedidos": solo con el WhatsApp del pedido.
const est = (wa) => pedir("/api/pedidos/estado", { body: { pedidos: [{ numero: String(ped.j.numero), whatsapp: wa }] }, ip: "10.8.0." + (unico % 250) });
assert.deepStrictEqual((await est(cliente.whatsapp)).j.estados, { [ped.j.numero]: 0 });
assert.deepStrictEqual((await est(cliente.whatsapp)).j.pagos, { [ped.j.numero]: [] });
assert.deepStrictEqual((await est("+598 91111111")).j.estados, {});

// Ingreso al panel.
const ip = "10.0." + (unico % 250) + "." + (unico % 7);
assert.strictEqual((await pedir("/api/login", { body: { usuario: "admin", clave: "mal" }, ip })).r.status, 401);
assert.strictEqual((await pedir("/api/admin/datos")).r.status, 401);
assert.strictEqual((await pedir("/api/admin/datos", { token: "x.y" })).r.status, 401);
const log = await pedir("/api/login", { body: { usuario: "Admin", clave: CLAVE }, ip });
assert.strictEqual(log.r.status, 200, log.t);
const token = log.j.token;
const [datosTok] = token.split(".");
assert.strictEqual((await pedir("/api/admin/datos", { token: datosTok + ".firmafalsa" })).r.status, 401);

// Datos: el pedido de la tienda ya está en ventas, con su cliente.
const todo = (await pedir("/api/admin/datos", { token })).j;
assert.ok(todo.productos.length >= 170 && todo.medios.length >= 4);
const venta = todo.ventas.find((v) => v.numero === String(ped.j.numero));
assert.ok(venta && venta.origen === "web" && venta.items[0].precio === precioProd);
assert.ok(todo.clientes.some((c) => c.id === venta.cliente));
assert.strictEqual(todo.ventas.filter((v) => v.cliente === venta.cliente).length >= 3, true); // mismo WhatsApp, mismo cliente

// Lote: guardar y borrar; la otra pestaña ve solo lo nuevo.
const desde = todo.hasta + 1;
const lote = await pedir("/api/admin/lote", { token, body: { set: [{ col: "gastos", id: "gt" + unico, data: { id: "gt" + unico, concepto: "Filamento", monto: 900, moneda: "UYU", fecha: "2026-11-27" } }], del: [{ col: "gastos", id: "gviejo" }] } });
assert.strictEqual(lote.r.status, 200, lote.t);
const cambios = (await pedir("/api/admin/datos?desde=" + desde, { token })).j;
assert.deepStrictEqual(cambios.gastos.map((g) => g.id).sort(), ["gt" + unico, "gviejo"]);
assert.strictEqual(cambios.gastos.find((g) => g.id === "gviejo")._borrado, true);
assert.strictEqual(cambios.productos.length, 0);
// Lote grande (más de 100 ventas): las consultas por id van de a partes (D1 acepta hasta 100 valores).
const muchas = Array.from({ length: 150 }, (_, i) => ({ col: "ventas", id: `tz${unico}-${i}`, data: { numero: `tz${unico}-${i}`, estado: 4, items: [], pagos: [], fecha: "2026-01-01" } }));
assert.ok((await pedir("/api/admin/lote", { token, body: { set: muchas } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { set: muchas.map((x) => ({ ...x, data: { ...x.data, estado: 3 } })) } })).j.ok);

// Unidades en oferta (V1.34): 2 de 5 en oferta; un pedido de 3 lleva 2 a precio de oferta y 1 normal, y la oferta se apaga.
const { lineasOferta } = await import("./src/index.js");
assert.deepStrictEqual(lineasOferta({ precio: 500, stock: 1, oferta: { precio: 400, n: 3 } }, 2), [{ precio: 400, cant: 1, oferta: true }, { precio: 500, cant: 1 }]);
const idOf = "9" + unico; // id alto: queda al final del catálogo
const fotoOf = "data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "productos", id: idOf, data: { id: idOf, nombre: "Oferta prueba", categoria: "Pruebas", precio: 500, stock: 5, activo: true, foto: fotoOf, oferta: { precio: 400, n: 2 } } }] } })).j.ok);
assert.match((await pedir("/api/productos.csv")).t, new RegExp(`^${idOf},.*,400,2$`, "m"));
const pOf = await pedir("/api/pedidos", { body: { cliente: { ...cliente, whatsapp: "+598 97" + unico.slice(-6) }, items: [{ id: idOf, cant: 2 }, { id: idOf, cant: 1 }] }, ip: "10.5.0.1" });
assert.strictEqual(pOf.j.total, 1300, pOf.t);
assert.match((await pedir("/api/productos.csv")).t, new RegExp(`^${idOf},.*,,$`, "m")); // sin unidades en oferta
assert.strictEqual((await fetch(`${API}/api/fotos/${idOf}.webp`)).status, 200); // descontar la oferta no borra la foto (el catálogo la lee sin la foto)
// El mismo celular escrito de otra forma es el mismo cliente.
const pOf2 = await pedir("/api/pedidos", { body: { cliente: { ...cliente, whatsapp: "097" + unico.slice(-6) }, items: [{ id: idOf, cant: 1 }] }, ip: "10.5.0.2" });
const vsOf = (await pedir("/api/admin/datos", { token })).j.ventas, clienteDe = (n) => vsOf.find((v) => v.numero === String(n)).cliente;
assert.strictEqual(clienteDe(pOf2.j.numero), clienteDe(pOf.j.numero));
assert.strictEqual((await pedir("/api/pedidos/estado", { body: { pedidos: [{ numero: String(pOf.j.numero), whatsapp: "097" + unico.slice(-6) }] }, ip: "10.8.2.1" })).j.estados[pOf.j.numero], 0);
await pedir("/api/admin/lote", { token, body: { del: [{ col: "productos", id: idOf }] } });
assert.ok((await pedir("/api/admin/lote", { token, body: { del: muchas.map(({ col, id }) => ({ col, id })) } })).j.ok);
// Borrar un producto o cliente que está en una venta lo descataloga (oculto, con su historial); si no se usó, se borra.
const pU = "pu" + unico, pL = "pl" + unico, cU = "cu" + unico, nU = "du" + unico, desdeB = Date.now();
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [
  { col: "productos", id: pU, data: { id: pU, nombre: "Usado", categoria: "X", precio: 10, activo: true } }, { col: "productos", id: pL, data: { id: pL, nombre: "Libre", categoria: "X", activo: false } },
  { col: "clientes", id: cU, data: { id: cU, nombre: "Cliente usado" } },
  { col: "ventas", id: nU, data: { numero: nU, cliente: cU, estado: 4, items: [{ id: pU, cant: 1, precio: 10 }], pagos: [], fecha: "2026-01-01" } }] } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "productos", id: pU }, { col: "productos", id: pL }, { col: "clientes", id: cU }] } })).j.ok);
const tras = (await pedir("/api/admin/datos?desde=" + desdeB, { token })).j, pUd = tras.productos.find((p) => p.id === pU);
assert.ok(pUd.descatalogado && pUd.activo === false && pUd.nombre === "Usado");
assert.ok(tras.clientes.find((c) => c.id === cU).descatalogado);
assert.strictEqual(tras.productos.find((p) => p.id === pL)._borrado, true);
assert.ok(!(await pedir("/api/productos.csv")).t.includes(pU));
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "ventas", id: nU }] } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "productos", id: pU }, { col: "clientes", id: cU }] } })).j.ok);
assert.strictEqual((await pedir("/api/admin/datos?desde=" + desdeB, { token })).j.productos.find((p) => p.id === pU)._borrado, true); // sin la venta, ya se borra
// Proveedor: con materiales cargados se descataloga; sin materiales, se borra.
const pvU = "pv" + unico, mU = "mt" + unico;
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "proveedores", id: pvU, data: { id: pvU, nombre: "Prov " + unico } },
  { col: "materiales", id: mU, data: { id: mU, nombre: "PLA", proveedor: "Prov " + unico } }], del: [] } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "proveedores", id: pvU }] } })).j.ok);
assert.ok((await pedir("/api/admin/datos?desde=" + desdeB, { token })).j.proveedores.find((p) => p.id === pvU).descatalogado);
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "materiales", id: mU }] } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "proveedores", id: pvU }] } })).j.ok);
assert.strictEqual((await pedir("/api/admin/datos?desde=" + desdeB, { token })).j.proveedores.find((p) => p.id === pvU)._borrado, true);
// Material en la ficha de un producto: se descataloga.
const mF = "mf" + unico, pF = "pf" + unico;
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "materiales", id: mF, data: { id: mF, nombre: "PETG" } },
  { col: "productos", id: pF, data: { id: pF, nombre: "Con ficha", categoria: "X", activo: false, ficha: { materiales: [mF] } } }] } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "materiales", id: mF }] } })).j.ok);
assert.ok((await pedir("/api/admin/datos?desde=" + desdeB, { token })).j.materiales.find((m) => m.id === mF).descatalogado);
await pedir("/api/admin/lote", { token, body: { del: [{ col: "productos", id: pF }] } });
assert.strictEqual((await pedir("/api/admin/lote", { token, body: { set: [{ col: "secreta", id: "1", data: {} }] } })).r.status, 400);
assert.strictEqual((await pedir("/api/admin/lote", { token, body: { set: [{ col: "gastos", id: "../x", data: {} }] } })).r.status, 400);

// Número de venta del panel: sigue la misma serie que la tienda.
const n = (await pedir("/api/admin/numero", { token, body: {} })).j.numero;
assert.ok(n > ped.j.numero);

// Base de pruebas: solo el usuario dev; lo de pruebas no aparece en la real.
const ipDev = "10.9." + (unico % 250) + ".1";
const dev = (await pedir("/api/login", { body: { usuario: "dev", clave: process.argv[4] || "dev-de-prueba-123" }, ip: ipDev })).j;
assert.strictEqual(dev.usuario, "dev");
assert.strictEqual(log.j.usuario, "admin");
assert.strictEqual((await pedir("/api/admin/datos?e=pruebas", { token })).r.status, 403); // admin no entra a pruebas
assert.strictEqual((await pedir("/api/login", { body: { usuario: "dev", clave: CLAVE }, ip: ipDev })).r.status, 401);
const pedPrueba = await pedir("/api/pedidos?e=pruebas", { body: { cliente: { ...cliente, whatsapp: "+598 98" + unico.slice(-6) }, items: [{ id: idProd, cant: 1 }] } });
assert.strictEqual(pedPrueba.r.status, 200, pedPrueba.t);
const enPruebas = (await pedir("/api/admin/datos?e=pruebas", { token: dev.token })).j;
assert.ok(enPruebas.ventas.some((v) => v.numero === String(pedPrueba.j.numero) && v.cliente));
assert.ok(enPruebas.productos.length >= 170);
const enReal = (await pedir("/api/admin/datos", { token: dev.token })).j; // dev también ve producción
assert.ok(!enReal.clientes.some((c) => c.whatsapp === "+598 98" + unico.slice(-6)));

// Uso de las bases: solo dev.
assert.strictEqual((await pedir("/api/admin/estado", { token })).r.status, 403);
const uso = (await pedir("/api/admin/estado", { token: dev.token })).j;
assert.ok(uso.ok && uso.limite > 0 && uso.real.colecciones.some((c) => c.col === "productos" && c.n >= 170) && uso.pruebas);
assert.ok(uso.real.tamano === null || uso.real.tamano > 0);

// Mercado Pago contra un Mercado Pago de mentira (en .dev.vars: MP_API=http://localhost:8799).
const BUENA = "TEST-1234567890-buena-abcdefghijklmnop-9876", REAL_MP = "APP_USR-1234567890-real-abcdefghijklmnop-5555";
const mock = http.createServer((q, s) => {
  if (q.url === "/users/me" && q.headers.authorization === "Bearer " + REAL_MP) { s.writeHead(200, { "Content-Type": "application/json" }); return s.end(JSON.stringify({ id: 555, nickname: "AUKAN3D", tags: [] })); }
  const ok = q.headers.authorization === "Bearer " + BUENA, enviar = (st, o) => { s.writeHead(st, { "Content-Type": "application/json" }); s.end(JSON.stringify(o)); };
  if (!ok) return enviar(401, { message: "invalid_token" });
  if (q.url === "/users/me") return enviar(200, { id: 123, nickname: "AUKAN3D", email: "x@y.uy", site_id: "MLU", tags: ["test_user"] });
  if (q.url.startsWith("/v1/payments/search")) return mpBuscas.push(q.url), enviar(200, { results: [
    { id: 991, date_created: "2026-11-28T10:00:00Z", status: "approved", status_detail: "accredited", transaction_amount: 950, currency_id: "UYU", external_reference: "AUKAN-1001", payment_method_id: "visa" },
    { id: 992, date_created: "2026-11-28T09:00:00Z", status: "rejected", status_detail: "cc_rejected_other_reason", transaction_amount: 500, currency_id: "UYU", external_reference: "AUKAN-1002", payment_method_id: "master" }] });
  if (q.url === "/v1/payments/555") return enviar(200, { id: 555, status: "approved", external_reference: "AUKAN-" + numMp, transaction_amount: montoMp, currency_id: "UYU", date_approved: "2026-11-28T10:00:00Z" });
  if (q.url === "/v1/payments/556") return enviar(200, { id: 556, status: "rejected", external_reference: "AUKAN-" + numMp, transaction_amount: montoMp, currency_id: "UYU" });
  if (q.url === "/v1/payments/557") return enviar(200, { id: 557, status: "approved", external_reference: "AUKAN-P-" + numMp, transaction_amount: montoMp, currency_id: "UYU" });
  if (q.url === "/v1/payments/558") return enviar(200, { id: 558, status: "approved", external_reference: "AUKAN-99999999", transaction_amount: 300, currency_id: "UYU" }); // pedido que ya no existe
  if (q.url === "/checkout/preferences") { let t = ""; q.on("data", (c) => { t += c; }); q.on("end", () => { prefs.push(JSON.parse(t)); refs.push(JSON.parse(t).external_reference); enviar(201, { init_point: "https://www.mercadopago.com.uy/checkout/v1/redirect?pref_id=1", sandbox_init_point: "https://sandbox.mercadopago.com.uy/checkout/v1/redirect?pref_id=1" }); }); return; }
  enviar(404, {});
}).listen(8799);
let numMp = "0", montoMp = 0;
const refs = [], prefs = [], mpBuscas = [];
const mp = (body, tok = token, e = "") => pedir("/api/admin/mp" + e, { token: tok, body });
assert.strictEqual((await pedir("/api/admin/mp")).r.status, 401); // sin sesión
assert.strictEqual((await mp({ token: "" })).j.configurado, false);
assert.strictEqual((await mp({ token: "cualquier cosa" })).j.error, "formato");
assert.strictEqual((await mp({ token: "TEST-1234567890-mala-abcdefghijklmnop" })).j.error, "rechazado");
const conMp = await mp({ token: BUENA });
assert.ok(conMp.j.configurado && conMp.j.conectado && conMp.j.modo === "prueba" && conMp.j.final === "9876" && conMp.j.cuenta.nombre === "AUKAN3D", conMp.t);
assert.ok(conMp.j.pagos.length === 2 && conMp.j.pagos[0].referencia === "AUKAN-1001" && conMp.j.pagos[0].estado === "approved");
assert.ok(!conMp.t.includes(BUENA) && !(await pedir("/api/admin/datos", { token })).t.includes(BUENA)); // la credencial nunca vuelve
const devMp = (await pedir("/api/admin/mp?e=pruebas", { token: dev.token })).j; // dev en pruebas ve la misma cuenta
assert.ok(devMp.configurado && devMp.final === "9876" && devMp.origen === "real"); // sin una propia, usa la real porque es TEST-
// Cada modo tiene su credencial: Modo pruebas no acepta una de producción.
assert.strictEqual((await mp({ token: REAL_MP }, dev.token, "?e=pruebas")).j.error, "produccion");
assert.ok((await mp({ token: BUENA }, dev.token, "?e=pruebas")).j.origen === "panel");
assert.ok((await mp({ token: "" }, dev.token, "?e=pruebas")).j.origen === "real");
const conLink = (await pedir("/api/pedidos", { body: { cliente: { nombre: "Mp Test", whatsapp: "+598 97" + unico.slice(-6), modo: "sena" }, items: [{ id: idProd, cant: 1 }] } })).j;
assert.ok(conLink.ok && conLink.pago.startsWith("https://sandbox.mercadopago.com.uy/"), JSON.stringify(conLink));
// Con link de pago el pedido espera: el panel no lo ve hasta que Mercado Pago confirma.
numMp = String(conLink.numero); montoMp = conLink.aPagar;
assert.ok(!(await pedir("/api/admin/datos", { token })).j.ventas.some((v) => v.numero === numMp));
// QR del panel: link por la seña; el monto no puede pasar el saldo.
const cobro = (await pedir("/api/admin/mp/cobro", { token, body: { numero: numMp, monto: montoMp, sena: true } })).j;
assert.ok(cobro.ok && cobro.link.startsWith("https://sandbox.mercadopago.com.uy/"), JSON.stringify(cobro));
assert.strictEqual((await pedir("/api/admin/mp/cobro", { token, body: { numero: numMp, monto: conLink.total + 1 } })).j.error, "monto");
assert.strictEqual((await pedir("/api/admin/mp/cobro", { token, body: { numero: "999999", monto: 10 } })).r.status, 404);
assert.strictEqual((await pedir("/api/admin/mp/cobro", { body: { numero: numMp, monto: 10 } })).r.status, 401);
// Aviso de Mercado Pago: se verifica el pago contra Mercado Pago y se anota una sola vez.
const aviso = (id, ip = "10.9.9." + unico.slice(-2)) => pedir("/api/mp/aviso", { body: { type: "payment", data: { id } }, ip });
assert.strictEqual((await aviso("556")).j.estado, "rejected");
assert.ok(!(await aviso("557")).j.registrado); // un pago de la base de pruebas no se anota en la real
const prefPr = (await pedir("/api/pedidos?e=pruebas", { body: { cliente: { nombre: "Mp Pr", whatsapp: "+598 96" + unico.slice(-6), modo: "sena" }, items: [{ id: idProd, cant: 1 }] }, ip: "10.6.6.6" })).j;
assert.ok(prefPr.ok && refs.includes("AUKAN-P-" + prefPr.numero) && refs.includes("AUKAN-" + numMp), JSON.stringify(refs));
assert.strictEqual((await aviso("555")).j.registrado, true);
assert.strictEqual((await aviso("555")).j.registrado, false); // repetido: no duplica
assert.ok((await aviso("123")).j.ignorado); // Mercado Pago no lo conoce
assert.ok((await pedir("/api/mp/aviso", { body: { type: "merchant_order", data: { id: "1" } } })).j.ignorado);
const vMp = (await pedir("/api/admin/datos", { token })).j.ventas.find((v) => v.numero === numMp);
assert.ok(vMp && !vMp.espera && vMp.estado === 1 && vMp.pagos.length === 1 && vMp.pagos[0].mp === "555" && vMp.pagos[0].monto === montoMp, JSON.stringify(vMp));
// El cliente ve el pago con su N° de operación (sin el medio interno).
const estMp = (await pedir("/api/pedidos/estado", { body: { pedidos: [{ numero: numMp, whatsapp: "+598 97" + unico.slice(-6) }] }, ip: "10.8.1." + (unico % 250) })).j;
assert.ok(estMp.estados[numMp] === 1 && estMp.pagos[numMp].length === 1 && estMp.pagos[numMp][0].mp === "555" && estMp.pagos[numMp][0].monto === montoMp && !("medio" in estMp.pagos[numMp][0]), JSON.stringify(estMp));
// El panel guarda una copia vieja del pedido (sin el pago de Mercado Pago que llegó mientras): el pago no se pierde.
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "ventas", id: numMp, data: { ...vMp, pagos: [], estado: 0, nota: "editada" } }] } })).j.ok);
const vViejo = (await pedir("/api/admin/datos", { token })).j.ventas.find((v) => v.numero === numMp);
assert.ok(vViejo.nota === "editada" && vViejo.pagos.length === 1 && vViejo.pagos[0].mp === "555" && vViejo.estado === 1, JSON.stringify(vViejo));
// El link de la tienda vence antes de que se borre el pedido sin pagar; el del QR del panel no vence.
const prefTienda = prefs.find((x) => x.external_reference === "AUKAN-" + numMp && x.expires);
assert.ok(prefTienda && new Date(prefTienda.expiration_date_to) > Date.now() + 5 * 86400_000, JSON.stringify(prefs));
// Pago aprobado de un pedido que ya no existe: queda en la Auditoría una sola vez.
assert.strictEqual((await aviso("558")).j.registrado, false);
await aviso("558");
assert.strictEqual((await pedir("/api/admin/auditoria?q=" + encodeURIComponent("operación 558"), { token })).j.filas.filter((f) => f.accion === "Pago sin pedido").length, 1);
// V2.08: Ver pedido consulta en vivo los cobros de un pedido, solo los de su referencia (el de mentira devuelve AUKAN-1001 y AUKAN-1002).
const enVivo = (await pedir("/api/admin/mp/pedido?n=1002", { token })).j;
assert.ok(enVivo.ok && enVivo.pagos.length === 1 && enVivo.pagos[0].id === "992" && enVivo.pagos[0].estado === "rejected" && enVivo.pagos[0].detalle === "cc_rejected_other_reason", JSON.stringify(enVivo));
assert.ok(mpBuscas.at(-1).includes("external_reference=AUKAN-1002"), mpBuscas.at(-1));
assert.strictEqual((await pedir("/api/admin/mp/pedido?n=abc", { token })).r.status, 400);
assert.strictEqual((await pedir("/api/admin/mp/pedido?n=1002")).r.status, 401);
assert.strictEqual((await mp({ token: "" })).j.configurado, false);
mock.close();

// Accesos: cuentas creadas desde el panel, con permisos y base.
const cu = (body, tok = token, ruta = "/api/admin/cuentas") => pedir(ruta, { token: tok, body });
const usu = "probador" + unico.slice(-5);
// Entra con la clave temporal y la cambia (el servidor no da datos con clave temporal, V1.45). Devuelve el login con el pase nuevo.
const entrar = async (usuario, clave, ip, dist = false) => {
  const l = (await pedir(dist ? "/api/dist/login" : "/api/login", { body: { usuario, clave }, ip })).j;
  if (!l.ok || !l.cambiarClave) return l;
  const c = (await pedir(dist ? "/api/dist/clave" : "/api/admin/mi-clave" + (l.real === false ? "?e=pruebas" : ""), { token: l.token, body: { actual: clave, nueva: clave + "-nueva" } })).j;
  return { ...l, token: c.token };
};
const PROBADOR = ["ventas", "feria", "pendientes", "clientes", "productos", "reportes", "usuarios", "medios"];
assert.strictEqual((await cu({ nueva: true, usuario: "dev", nombre: "x" })).j.error, "reservado");
assert.strictEqual((await cu({ nueva: true, usuario: "a b", nombre: "x" })).j.error, "usuario");
const alta = (await cu({ nueva: true, usuario: usu, nombre: "Probador Uno", email: "uno@correo.uy", entorno: "pruebas", permisos: [...PROBADOR, "base"] })).j;
assert.ok(alta.ok && alta.clave.length === 12 && !alta.cuenta.hash, JSON.stringify(alta));
assert.ok(!alta.cuenta.permisos.includes("base")); // el admin no tiene "base": no puede darlo
assert.strictEqual((await cu({ nueva: true, usuario: usu, nombre: "Otra" })).j.error, "existe");
const lista = (await pedir("/api/admin/cuentas", { token })).j;
assert.ok(lista.cuentas.some((c) => c.usuario === usu) && !lista.t?.includes("pbkdf2") && !JSON.stringify(lista).includes("pbkdf2"));
const ipP = "10.7." + (unico % 250) + ".1";
const lp = (await pedir("/api/login", { body: { usuario: usu, clave: alta.clave }, ip: ipP })).j;
assert.ok(lp.ok && lp.cambiarClave && lp.pruebas && !lp.real && lp.permisos.length === PROBADOR.length, JSON.stringify(lp));
// Solo pruebas: la base real le dice que no; en pruebas entra, sin Mercado Pago, base ni accesos.
assert.strictEqual((await pedir("/api/admin/datos", { token: lp.token })).j.error, "entorno");
// Con la clave temporal el servidor no da nada hasta cambiarla (V1.45).
assert.strictEqual((await pedir("/api/admin/datos?e=pruebas", { token: lp.token })).j.error, "cambiar-clave");
// Cambio de clave propio.
assert.strictEqual((await cu({ actual: "mala", nueva: "nueva-clave-123" }, lp.token, "/api/admin/mi-clave?e=pruebas")).j.error, "actual");
assert.strictEqual((await cu({ actual: alta.clave, nueva: "corta" }, lp.token, "/api/admin/mi-clave?e=pruebas")).j.error, "corta");
const cambio = (await cu({ actual: alta.clave, nueva: "nueva-clave-123" }, lp.token, "/api/admin/mi-clave?e=pruebas")).j;
assert.ok(cambio.ok && cambio.token);
// El pase anterior al cambio deja de valer; el nuevo que manda el servidor sí vale.
assert.strictEqual((await pedir("/api/admin/datos?e=pruebas", { token: lp.token })).r.status, 401);
assert.strictEqual((await pedir("/api/admin/datos?e=pruebas", { token: cambio.token })).r.status, 200);
for (const r of ["/api/admin/mp?e=pruebas", "/api/admin/estado?e=pruebas", "/api/admin/cuentas?e=pruebas"]) assert.strictEqual((await pedir(r, { token: cambio.token })).j.error, "permiso", r);
const lp2 = (await pedir("/api/login", { body: { usuario: usu, clave: "nueva-clave-123" }, ip: ipP })).j;
assert.ok(lp2.ok && !lp2.cambiarClave);
// Sin permiso de Medios no escribe medios; con Ventas sí escribe ventas.
await cu({ usuario: usu, nombre: "Probador Uno", entorno: "pruebas", permisos: ["ventas"] });
assert.strictEqual((await pedir("/api/admin/lote?e=pruebas", { token: lp2.token, body: { set: [{ col: "medios", id: "zz", data: { id: "zz" } }] } })).j.error, "permiso");
// Feedback (V1.56): cualquier cuenta manda tickets y ve los de todos (V2.04); dev, cambia el estado y responde.
{
  const png = "data:image/png;base64,iVBORw0KGgo=";
  const tk = (body, tok = lp2.token, ruta = "/api/admin/tickets?e=pruebas") => pedir(ruta, { token: tok, body });
  assert.strictEqual((await tk({ tipo: "Mejora", texto: "  " })).r.status, 400);
  assert.strictEqual((await tk({ tipo: "Raro", texto: "x" })).r.status, 400);
  assert.strictEqual((await tk({ tipo: "Error", texto: "x", capturas: ["https://otro.com/a.png"] })).j.error, "capturas");
  assert.strictEqual((await tk({ tipo: "Error", texto: "x", capturas: [png, png, png, png] })).j.error, "capturas");
  const t1 = (await tk({ tipo: "Error", texto: "El botón no anda " + unico, capturas: [png] })).j;
  assert.ok(t1.ok && t1.id, JSON.stringify(t1));
  const t2 = (await tk({ tipo: "Mejora", texto: "Del admin " + unico }, token, "/api/admin/tickets")).j;
  const mios = (await pedir("/api/admin/tickets?e=pruebas", { token: lp2.token })).j.tickets;
  assert.ok(mios.some((t) => t.id === t1.id && t.capturas === 1 && t.base === "pruebas" && t.estado === "nuevo") && mios.some((t) => t.id === t2.id && t.nombre));
  assert.strictEqual((await pedir("/api/admin/tickets/" + t2.id + "?e=pruebas", { token: lp2.token })).j.ticket.texto, "Del admin " + unico); // el de otro se lee (V2.04)
  const todos = (await pedir("/api/admin/tickets", { token: dev.token })).j.tickets;
  assert.ok(todos.some((t) => t.id === t1.id) && todos.some((t) => t.id === t2.id));
  assert.deepStrictEqual((await pedir("/api/admin/tickets/" + t1.id, { token: dev.token })).j.ticket.capturas, [png]);
  // Solo dev cambia el estado; quien lo mandó puede comentar.
  assert.strictEqual((await tk({ id: t1.id, estado: "resuelto" }, lp2.token, "/api/admin/tickets/cambiar?e=pruebas")).j.error, "permiso");
  assert.strictEqual((await tk({ id: t1.id, estado: "curso", comentario: "Lo miro" }, dev.token, "/api/admin/tickets/cambiar")).j.ticket.estado, "curso");
  assert.strictEqual((await tk({ id: t2.id, comentario: "hola" }, lp2.token, "/api/admin/tickets/cambiar?e=pruebas")).j.error, "permiso"); // en el de otro no comenta
  const resp = (await tk({ id: t1.id, comentario: "Gracias" }, lp2.token, "/api/admin/tickets/cambiar?e=pruebas")).j.ticket;
  assert.deepStrictEqual(resp.comentarios.map((c) => [c.texto, c.estado || "", c.dev]), [["Lo miro", "curso", true], ["Gracias", "", false]]);
  // Solución con capturas (V1.68): dev resuelve con una captura; las malas no pasan; quien lo mandó la ve.
  assert.strictEqual((await tk({ id: t1.id, capturas: ["x"] }, dev.token, "/api/admin/tickets/cambiar")).j.error, "capturas");
  const sol = (await tk({ id: t1.id, estado: "resuelto", comentario: "Listo, así queda", capturas: [png] }, dev.token, "/api/admin/tickets/cambiar")).j.ticket;
  assert.deepStrictEqual(sol.comentarios.at(-1).capturas, [png]);
  const visto = (await pedir("/api/admin/tickets/" + t1.id + "?e=pruebas", { token: lp2.token })).j.ticket;
  assert.ok(visto.estado === "resuelto" && visto.comentarios.at(-1).capturas[0] === png);
  assert.strictEqual((await pedir("/api/admin/tickets?e=pruebas", { token: lp2.token })).j.tickets.find((t) => t.id === t1.id).ultimoDev, 1);
}
// Reinicio de clave y desactivar: la sesión abierta deja de valer al instante.
const re = (await cu({ usuario: usu }, token, "/api/admin/cuentas/clave")).j;
assert.ok(re.ok && re.clave.length === 12);
assert.strictEqual((await pedir("/api/admin/datos?e=pruebas", { token: lp2.token })).r.status, 401); // reiniciar la clave cierra sus sesiones (V1.45)
assert.strictEqual((await pedir("/api/login", { body: { usuario: usu, clave: "nueva-clave-123" }, ip: ipP })).r.status, 401);
await cu({ usuario: usu, nombre: "Probador Uno", entorno: "pruebas", permisos: PROBADOR, activo: false });
assert.strictEqual((await pedir("/api/admin/datos?e=pruebas", { token: lp2.token })).r.status, 401);
assert.strictEqual((await pedir("/api/login", { body: { usuario: usu, clave: re.clave }, ip: ipP })).r.status, 401);

// Accesos con límites: una cuenta de pruebas con Accesos no da la base real ni maneja cuentas que la superan.
const usA = "acc" + unico.slice(-5), altaA = (await cu({ nueva: true, usuario: usA, nombre: "Con accesos", entorno: "pruebas", permisos: ["ventas", "accesos"] })).j;
const la = await entrar(usA, altaA.clave, ipP);
assert.strictEqual((await cu({ nueva: true, usuario: "esc" + unico.slice(-5), nombre: "X", entorno: "ambos", permisos: ["ventas"] }, la.token, "/api/admin/cuentas?e=pruebas")).r.status, 403);
assert.strictEqual((await cu({ nueva: true, usuario: "esc" + unico.slice(-5), nombre: "X", entorno: "real", permisos: ["ventas"] }, la.token, "/api/admin/cuentas?e=pruebas")).r.status, 403);
const hija = (await cu({ nueva: true, usuario: "hij" + unico.slice(-5), nombre: "Hija", entorno: "pruebas", permisos: ["ventas"] }, la.token, "/api/admin/cuentas?e=pruebas")).j;
assert.ok(hija.ok, JSON.stringify(hija));
assert.strictEqual((await cu({ usuario: usu }, la.token, "/api/admin/cuentas/clave?e=pruebas")).r.status, 403); // el probador tiene más permisos
assert.strictEqual((await cu({ usuario: usA, nombre: "Con accesos", entorno: "ambos", permisos: ["ventas", "accesos"] }, la.token, "/api/admin/cuentas?e=pruebas")).r.status, 403);
// Borrar: solo desactivadas.
assert.strictEqual((await cu({ usuario: "hij" + unico.slice(-5) }, token, "/api/admin/cuentas/borrar")).j.error, "activa");
await cu({ usuario: "hij" + unico.slice(-5), nombre: "Hija", entorno: "pruebas", permisos: ["ventas"], activo: false });
assert.ok((await cu({ usuario: "hij" + unico.slice(-5) }, token, "/api/admin/cuentas/borrar")).j.ok);
assert.ok(!(await pedir("/api/admin/cuentas", { token })).j.cuentas.some((c) => c.usuario === "hij" + unico.slice(-5)));
// Lectura según permisos: sin Ventas/Clientes/Reportes, clientes sin datos de contacto y sin gastos.
const usF = "fer" + unico.slice(-5), altaF = (await cu({ nueva: true, usuario: usF, nombre: "Feria", entorno: "real", permisos: ["feria"] })).j;
const lf = await entrar(usF, altaF.clave, ipP);
const df = (await pedir("/api/admin/datos", { token: lf.token })).j;
assert.deepStrictEqual(df.permisos, ["feria"]); // el panel toma los permisos al día sin volver a entrar
assert.ok(df.clientes.length > 0 && df.clientes.every((c) => !c.whatsapp && !c.email) && df.gastos.length === 0, JSON.stringify(df.clientes[0]));
assert.ok((await pedir("/api/admin/datos", { token })).j.clientes.some((c) => c.whatsapp));
// Costo de productos: la feria no lo ve, y al mover stock no lo borra. La tienda no lo publica.
const pid = "c" + unico;
await pedir("/api/admin/lote", { token, body: { set: [{ col: "productos", id: pid, data: { id: pid, nombre: "Costo test", categoria: "X", precio: 300, costo: 120, stock: 1, activo: false } }] } });
const pf = (await pedir("/api/admin/datos", { token: lf.token })).j.productos.find((p) => p.id === pid);
assert.ok(pf && !("costo" in pf), JSON.stringify(pf));
assert.ok((await pedir("/api/admin/lote", { token: lf.token, body: { set: [{ col: "productos", id: pid, data: { ...pf, stock: 0, costo: 1 } }] } })).j.ok);
const pa = (await pedir("/api/admin/datos", { token })).j.productos.find((p) => p.id === pid);
assert.ok(pa.costo === 120 && pa.stock === 0, JSON.stringify(pa));
assert.ok(!(await (await fetch(API + "/api/productos.csv")).text()).split("\n")[0].includes("costo"));
// Reparto: quien solo tiene Reparto marca entregado sus pedidos (el resto del pedido no lo toca) y ve dirección y WhatsApp solo de los suyos.
const usR = "rep" + unico.slice(-5), altaR = (await cu({ nueva: true, usuario: usR, nombre: "Reparto", entorno: "real", permisos: ["reparto"] })).j;
const lr = await entrar(usR, altaR.clave, ipP);
const vR = (n, cuenta) => ({ numero: n, fecha: "2026-12-01T12:00:00Z", origen: "local", cliente: "x", moneda: "UYU", items: [{ id: "1", nombre: "Gato", precio: 500, cant: 1 }], pagos: [], estado: 3,
  reparto: { cuenta, orden: 1, dir: "Av. Italia 1234", tel: "099 111 222", entregado: null } });
const nR = "r" + unico, nO = "o" + unico;
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "ventas", id: nR, data: vR(nR, usR) }, { col: "ventas", id: nO, data: vR(nO, "otro") }] } })).j.ok);
const dr = (await pedir("/api/admin/datos", { token: lr.token })).j.ventas;
assert.ok(dr.find((v) => v.numero === nR).reparto.tel && !dr.find((v) => v.numero === nO).reparto.tel, "solo ve el WhatsApp de su ruta");
const entrega = (n, extra = {}) => pedir("/api/admin/lote", { token: lr.token, body: { set: [{ col: "ventas", id: n, data: { ...vR(n, usR), items: [], ...extra, reparto: { cuenta: usR, entregado: "2026-12-01" } } }] } });
assert.ok((await entrega(nR, { pagos: [{ monto: 9999 }] })).j.ok);
const vE = (await pedir("/api/admin/datos", { token })).j.ventas.find((v) => v.numero === nR);
assert.ok(vE.estado === 4 && vE.reparto.entregado && vE.items.length === 1 && !vE.pagos.length && vE.reparto.dir === "Av. Italia 1234", JSON.stringify(vE));
assert.strictEqual((await entrega(nO)).j.error, "permiso"); // pedido de otra ruta
// La feria no ve dirección ni WhatsApp del reparto, pero al guardar el pedido no los borra.
const vF = (await pedir("/api/admin/datos", { token: lf.token })).j.ventas.find((v) => v.numero === nO);
assert.ok(!vF.reparto.tel && (await pedir("/api/admin/lote", { token: lf.token, body: { set: [{ col: "ventas", id: nO, data: { ...vF, nota: "x" } }] } })).j.ok);
assert.strictEqual((await pedir("/api/admin/datos", { token })).j.ventas.find((v) => v.numero === nO).reparto.tel, "099 111 222");
assert.strictEqual((await pedir("/api/admin/lote", { token: lr.token, body: { del: [{ col: "ventas", id: nR }] } })).j.error, "permiso");
assert.strictEqual((await pedir("/api/admin/lote", { token: lr.token, body: { set: [{ col: "gastos", id: "g" + unico, data: { id: "g" + unico } }] } })).j.error, "permiso");
// Mensajes de WhatsApp: los guarda quien tiene el permiso.
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "mensajes", id: "listo", data: { id: "listo", texto: "Listo {nombre}", activo: true } }] } })).j.ok);
assert.ok((await pedir("/api/admin/datos", { token })).j.mensajes.some((m) => m.id === "listo"));
assert.strictEqual((await pedir("/api/admin/lote", { token: lf.token, body: { set: [{ col: "mensajes", id: "listo", data: { id: "listo", texto: "x" } }] } })).j.error, "permiso");
// Datos públicos para la tienda: solo los campos de envío y negocio.
await pedir("/api/admin/lote", { token, body: { set: [{ col: "mensajes", id: "negocio", data: { id: "negocio", agencias: "DAC", costo: "Lo pagás al retirar", secreto: "no" } }] } });
const ti = (await pedir("/api/tienda")).j;
assert.ok(ti.ok && ti.agencias === "DAC" && ti.costo === "Lo pagás al retirar" && !("secreto" in ti) && !("puntos" in ti), JSON.stringify(ti));
// Puntos de retiro (V1.67): la tienda recibe solo los nombres de los activos.
await pedir("/api/admin/lote", { token, body: { set: [{ col: "mensajes", id: "negocio", data: { id: "negocio", agencias: "DAC", costo: "Lo pagás al retirar",
  puntos: [{ nombre: "Shopping Tres Cruces", activo: true }, { nombre: "Nuevocentro", activo: false }, { nombre: "Costa Urbana" }, { nombre: "" }] } }] } });
assert.deepStrictEqual((await pedir("/api/tienda")).j.puntos, ["Shopping Tres Cruces", "Costa Urbana"]);
assert.ok(Array.isArray(ti.populares) && ti.populares.every((id) => typeof id === "string" && id !== "descuento"), "populares: solo ids, sin el renglón de descuento");
// Visitas: la tienda suma contadores por día (sin datos de la persona); el panel los lee con el permiso Estadísticas.
const hoyV = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const leerVisitas = async (t) => pedir(`/api/admin/visitas?desde=${hoyV}&hasta=${hoyV}`, { token: t });
const antesV = Object.fromEntries((await leerVisitas(token)).j.filas.map((x) => [x.clave, x.n]));
for (const b of [{ tipo: "visita", ref: "l.instagram.com", disp: "cel" }, { tipo: "visita", ref: "", disp: "x" }, { tipo: "producto", id: "p" + unico }])
  assert.ok((await pedir("/api/visita", { body: b, ip: "10.9.0." + (unico % 250) })).j.ok);
assert.strictEqual((await pedir("/api/visita", { body: { tipo: "producto", id: "<script>" }, ip: "10.9.0.1" })).j.error, "datos");
assert.strictEqual((await pedir("/api/visita", { body: { tipo: "otra" }, ip: "10.9.0.1" })).j.error, "datos");
const despuesV = Object.fromEntries((await leerVisitas(token)).j.filas.map((x) => [x.clave, x.n]));
const sumo = (k) => (despuesV[k] || 0) - (antesV[k] || 0);
assert.deepStrictEqual([sumo("visitas"), sumo("origen:instagram"), sumo("origen:directo"), sumo("disp:cel"), sumo("disp:compu"), sumo("prod:p" + unico)], [2, 1, 1, 1, 1, 1]);
assert.strictEqual((await leerVisitas(lf.token)).r.status, 403); // sin permiso de Estadísticas
assert.strictEqual((await pedir("/api/admin/visitas?desde=x&hasta=y", { token })).j.error, "fechas");

// Eventos del panel: los escribe quien tiene Mensajes; la tienda los recibe con el afiche servido aparte, y de los ocultos solo el nombre.
const webp = "data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";
const evId = "ev" + unico;
assert.strictEqual((await pedir("/api/admin/lote", { token: lf.token, body: { set: [{ col: "eventos", id: evId, data: { id: evId, nombre: "x" } }] } })).j.error, "permiso");
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [
  { col: "eventos", id: evId, data: { id: evId, nombre: "Feria " + unico, desde: "2026-12-05", hasta: "mañana", lugar: "Plaza", foto: webp, fotoV: 2, pasado: false } },
  { col: "eventos", id: evId + "o", data: { id: evId + "o", nombre: "Oculto " + unico, lugar: "secreto", oculto: true } },
  { col: "eventos", id: evId + "j", data: { id: evId + "j", nombre: "Raro " + unico, foto: "javascript:alert(1)" } }] } })).j.ok);
const evT = (await pedir("/api/tienda")).j.eventos;
const evF = evT.find((e) => e.nombre === "Feria " + unico);
assert.ok(evF && evF.desde === "2026-12-05" && evF.hasta === "" && evF.foto.endsWith(`/api/fotos/evento/${evId}.webp?v=2`), JSON.stringify(evF));
assert.deepStrictEqual(evT.find((e) => e.nombre === "Oculto " + unico), { nombre: "Oculto " + unico, oculto: true });
assert.strictEqual(evT.find((e) => e.nombre === "Raro " + unico).foto, "");
const evFoto = await fetch(evF.foto);
assert.ok(evFoto.ok && evFoto.headers.get("content-type") === "image/webp");
// Varias fotos por producto (V1.29): la principal y las de masFotos van juntas en el CSV ("a|b|c") y cada una se sirve aparte.
const pfId = "mf" + unico;
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "productos", id: pfId, data: { id: pfId, nombre: "Varias " + unico, activo: true, foto: webp, fotoV: 3,
  masFotos: [webp, "fotos/x.webp", "javascript:alert(1)", "fotos/a|b.webp"] } }] } })).j.ok);
const filaMf = (await pedir("/api/productos.csv")).t.split("\r\n").find((l) => l.includes("Varias " + unico));
const fotosMf = filaMf.split(",")[5].split("|");
assert.deepStrictEqual(fotosMf.map((f) => f.replace(/^https?:\/\/[^/]+/, "")), [`/api/fotos/${pfId}.webp?v=3`, `/api/fotos/${pfId}/2.webp?v=3`, "fotos/x.webp"], filaMf);
const mf2 = await fetch(fotosMf[1]);
assert.ok(mf2.ok && mf2.headers.get("content-type") === "image/webp");
assert.strictEqual((await fetch(fotosMf[1].replace("/2.webp", "/3.webp"))).status, 404); // la 3.ª no es data:, no se sirve desde acá
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "productos", id: pfId }] } })).j.ok); // no queda en el catálogo de la próxima corrida

// Avisos push: alta con el WhatsApp del pedido, y al avanzar el estado el servidor llama al servicio de push con VAPID.
const recibidos = [];
const servicioPush = http.createServer((q, r) => { recibidos.push({ url: q.url, auth: q.headers.authorization || "" }); r.writeHead(201); r.end(); }).listen(8799);
const { clave: vapid } = (await pedir("/api/push/clave")).j;
assert.ok(vapid && deB64(vapid).length === 65, vapid);
const ep = "http://localhost:8799/push/" + unico;
const altaP = (endpoint, wa) => pedir("/api/push/alta", { body: { endpoint, pedidos: [{ numero: String(ped.j.numero), whatsapp: wa }] }, ip: "10.6.0." + (unico % 250) });
assert.strictEqual((await altaP("https://evil.example.com/x", cliente.whatsapp)).j.error, "endpoint");
assert.deepStrictEqual((await altaP(ep, "+598 91111111")).j.pedidos, []);
assert.deepStrictEqual((await altaP(ep, cliente.whatsapp)).j.pedidos, [String(ped.j.numero)]);
const vPush = (await pedir("/api/admin/datos", { token })).j.ventas.find((v) => String(v.numero) === String(ped.j.numero));
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "ventas", id: String(vPush.numero), data: { ...vPush, estado: 2 } }] } })).j.ok);
for (let i = 0; i < 20 && !recibidos.length; i++) await new Promise((r) => setTimeout(r, 100));
assert.strictEqual(recibidos.length, 1, "push enviado");
const [, jwt, k] = recibidos[0].auth.match(/^vapid t=([^,]+), k=(.+)$/) || [];
assert.strictEqual(k, vapid);
const [h, c, f] = jwt.split(".");
const pub = await crypto.subtle.importKey("raw", deB64(vapid), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, deB64(f), new TextEncoder().encode(h + "." + c)), "firma VAPID");
assert.strictEqual(JSON.parse(new TextDecoder().decode(deB64(c))).aud, "http://localhost:8799");
const ult = (await pedir("/api/push/ultimo", { body: { endpoint: ep } })).j.aviso;
assert.ok(ult && ult.numero === String(ped.j.numero) && /impresión/.test(ult.texto), JSON.stringify(ult));
assert.strictEqual((await pedir("/api/push/ultimo", { body: { endpoint: ep + "x" } })).j.aviso, null);

// Novedades a clientes: solo con su permiso (acepto), por WhatsApp, correo o avisos al celular.
const ep2 = "http://localhost:8799/nov/" + unico, ipN = "10.2.0." + (unico % 250);
const nov = (x) => pedir("/api/novedades", { body: { nombre: "Luz", whatsapp: "099 55" + unico.slice(-4), email: "luz@correo.uy", canales: ["whatsapp", "celular"], endpoint: ep2, acepto: true, ...x }, ip: ipN });
assert.strictEqual((await nov({ acepto: false })).j.error, "datos");
assert.strictEqual((await nov({ whatsapp: "abc" })).j.error, "whatsapp");
assert.strictEqual((await nov({ canales: ["correo"], email: "mal" })).j.error, "email");
assert.strictEqual((await nov({ endpoint: "https://evil.example.com/x" })).j.error, "endpoint");
const altaNov = (await nov()).j;
assert.ok(altaNov.ok && altaNov.clave, JSON.stringify(altaNov)); // la clave para darse de baja va solo a este navegador
assert.ok((await nov({ nombre: "Otro", canales: ["whatsapp"] })).j.clave === undefined); // otro con el mismo WhatsApp no la recibe ni cambia nada
const sus = (await pedir("/api/admin/datos", { token })).j.suscriptores.find((x) => x.whatsapp === "099 55" + unico.slice(-4));
assert.ok(sus && sus.email === "" && sus.canales.join() === "whatsapp,celular" && !sus.baja, JSON.stringify(sus)); // el correo no se guarda si no lo eligió
assert.ok((await pedir("/api/admin/novedades", { token })).j.celulares >= 1);
const antesNov = recibidos.length;
const env1 = (await pedir("/api/admin/novedades", { token, body: { titulo: "Friki Fest", texto: "Nos vemos el sábado", url: "#eventos", tipo: "Feria" } })).j;
assert.ok(env1.ok && env1.celulares >= 1 && env1.novedad.url === "#eventos", JSON.stringify(env1));
for (let i = 0; i < 20 && recibidos.length === antesNov; i++) await new Promise((r) => setTimeout(r, 100));
assert.ok(recibidos.slice(antesNov).some((x) => x.url === "/nov/" + unico), "push de novedad");
assert.strictEqual((await pedir("/api/push/ultimo", { body: { endpoint: ep2 } })).j.aviso.titulo, "Friki Fest");
assert.strictEqual((await pedir("/api/admin/novedades", { token, body: { titulo: "x", texto: "y", url: "https://evil.com" } })).j.novedad.url, ""); // solo links de la tienda
assert.ok((await pedir("/api/admin/datos", { token })).j.novedades.some((n) => n.id === env1.novedad.id));
assert.strictEqual((await pedir("/api/admin/datos", { token })).j.suscriptores.find((x) => x.id === sus.id).nombre, "Luz");
assert.ok((await pedir("/api/novedades/baja", { body: { whatsapp: "099 55" + unico.slice(-4) }, ip: ipN })).j.ok); // sin la clave: no da de baja
assert.ok(!(await pedir("/api/admin/datos", { token })).j.suscriptores.find((x) => x.id === sus.id).baja);
assert.ok((await pedir("/api/novedades/baja", { body: { endpoint: ep2, whatsapp: "099 55" + unico.slice(-4), clave: altaNov.clave }, ip: ipN })).j.ok);
assert.ok((await pedir("/api/admin/datos", { token })).j.suscriptores.find((x) => x.id === sus.id).baja);
// Panel: tarea nueva -> aviso al celular del resto del equipo, no a quien la cargó.
const ep3 = "http://localhost:8799/panel/" + unico;
assert.ok((await pedir("/api/admin/push/alta", { token, body: { endpoint: ep3 } })).j.ok);
const antesT = recibidos.length, tarea = (id, tok) => pedir("/api/admin/lote", { token: tok, body: { set: [{ col: "tareas", id, data: { id, titulo: "Imprimir llaveros", creadaPor: "Romina" } }] } });
assert.ok((await tarea("ta" + unico, token)).j.ok); // la cargó admin: a admin no le llega
assert.ok((await tarea("tb" + unico, dev.token)).j.ok);
for (let i = 0; i < 20 && recibidos.length === antesT; i++) await new Promise((r) => setTimeout(r, 100));
await new Promise((r) => setTimeout(r, 300));
assert.deepStrictEqual(recibidos.slice(antesT).map((x) => x.url), ["/panel/" + unico]);
assert.match((await pedir("/api/push/ultimo", { body: { endpoint: ep3 } })).j.aviso.texto, /Romina cargó: Imprimir llaveros/);
assert.ok((await tarea("tb" + unico, dev.token)).j.ok); // editar una que ya existía no avisa de nuevo
await new Promise((r) => setTimeout(r, 400));
assert.strictEqual(recibidos.length, antesT + 1);
servicioPush.close();

// Reseñas: solo de pedidos entregados, con el WhatsApp del pedido; llegan al panel.
const resena = (x) => pedir("/api/resenas", { body: { numero: String(ped.j.numero), whatsapp: cliente.whatsapp, estrellas: 5, comentario: "Excelente " + unico, ...x }, ip: "10.7.0." + (unico % 250) });
assert.strictEqual((await resena()).j.error, "sin-entregar");
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "ventas", id: String(vPush.numero), data: { ...vPush, estado: 4 } }] } })).j.ok);
assert.strictEqual((await resena({ estrellas: 6 })).j.error, "estrellas");
assert.strictEqual((await resena({ whatsapp: "+598 91111111" })).j.error, "pedido");
assert.ok((await resena({ estrellas: 4 })).j.ok);
assert.ok((await resena()).j.ok); // la vuelve a mandar: se reemplaza
const rs = (await pedir("/api/admin/datos", { token })).j.resenas.filter((r) => r.id === String(ped.j.numero));
assert.ok(rs.length === 1 && rs[0].estrellas === 5 && rs[0].comentario === "Excelente " + unico, JSON.stringify(rs));
// En la tienda: estrellas, comentario, nombre de pila y productos; sin WhatsApp ni número de pedido. Las ocultas no salen.
const enTienda = () => pedir("/api/tienda").then((x) => x.j.resenas);
const mia = (await enTienda()).find((r) => r.comentario === "Excelente " + unico);
assert.ok(mia && mia.estrellas === 5 && mia.productos.length && !("numero" in mia) && !("cliente" in mia) && !("whatsapp" in mia) && !/\s/.test(mia.nombre), JSON.stringify(mia));
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "resenas", id: rs[0].id, data: { ...rs[0], oculta: true } }] } })).j.ok);
assert.ok(!(await enTienda()).some((r) => r.comentario === "Excelente " + unico));

// Códigos de descuento: el servidor los valida, descuenta en un renglón "descuento" y cuenta los usos por las ventas.
const cod = "T" + unico, cupon = (data) => pedir("/api/admin/lote", { token, body: { set: [{ col: "cupones", id: data.id, data }] } });
assert.ok((await cupon({ id: cod, tipo: "%", valor: 10, vence: "", max: 1, activo: true })).j.ok);
assert.ok((await cupon({ id: "V" + unico, tipo: "$", valor: 50, vence: "2020-01-01", max: 0, activo: true })).j.ok);
const consulta = (c) => pedir("/api/cupon?c=" + c, { ip: "10.6.0." + (unico % 250) }).then((x) => x.j);
assert.deepStrictEqual(await consulta(cod.toLowerCase()), { ok: true, codigo: cod, tipo: "%", valor: 10 });
assert.strictEqual((await consulta("NOEXISTE" + unico)).error, "no-existe");
assert.strictEqual((await consulta("V" + unico)).error, "vencido");
const cliCupon = { ...cliente, whatsapp: "+598 8" + unico, modo: "total" };
const conCupon = await pedir("/api/pedidos", { body: { cliente: cliCupon, items: [{ id: idProd, cant: 2 }], cupon: cod }, ip: "10.5.0." + (unico % 250) });
const bruto = precioProd * 2, desc = Math.round(bruto / 10);
assert.ok(conCupon.j.ok && conCupon.j.total === bruto - desc && conCupon.j.descuento === desc, conCupon.t);
const vCupon = (await pedir("/api/admin/datos", { token })).j.ventas.find((v) => v.numero === String(conCupon.j.numero));
assert.ok(vCupon.cupon === cod && vCupon.items.at(-1).id === "descuento" && vCupon.items.at(-1).precio === -desc, JSON.stringify(vCupon));
const otra = await pedir("/api/pedidos", { body: { cliente: cliCupon, items: [{ id: idProd, cant: 1 }], cupon: cod }, ip: "10.5.0." + (unico % 250) });
assert.ok(otra.r.status === 400 && otra.j.error === "cupon" && otra.j.motivo === "agotado", otra.t);
// V1.73: sin "acumula" el código no descuenta las unidades en oferta; con "acumula" sí.
const idOf2 = "9" + unico + "c", cliAc = (n) => ({ ...cliente, whatsapp: "+598 6" + n + unico.slice(-6), modo: "total" });
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "productos", id: idOf2, data: { id: idOf2, nombre: "Oferta cupón", categoria: "Pruebas", precio: 1000, stock: 9, activo: true, oferta: { precio: 800, n: 9 } } }] } })).j.ok);
assert.ok((await cupon({ id: "N" + unico, tipo: "%", valor: 10, vence: "", max: 0, activo: true })).j.ok);
assert.ok((await cupon({ id: "A" + unico, tipo: "%", valor: 10, vence: "", max: 0, activo: true, acumula: true })).j.ok);
assert.deepStrictEqual(await consulta("A" + unico), { ok: true, codigo: "A" + unico, tipo: "%", valor: 10, acumula: true });
const mixto = (c, n) => pedir("/api/pedidos", { body: { cliente: cliAc(n), items: [{ id: idOf2, cant: 1 }, { id: idProd, cant: 1 }], cupon: c }, ip: "10.5.1." + n }).then((x) => x.j);
assert.strictEqual((await mixto("N" + unico, 1)).descuento, Math.round(precioProd / 10));
assert.strictEqual((await mixto("A" + unico, 2)).descuento, Math.round((800 + precioProd) / 10));
const soloOf = (await pedir("/api/pedidos", { body: { cliente: cliAc(3), items: [{ id: idOf2, cant: 1 }], cupon: "N" + unico }, ip: "10.5.1.3" })).j;
assert.ok(soloOf.ok && soloOf.total === 800 && soloOf.descuento === 0, JSON.stringify(soloOf));
// Cupón en la ventana de la tienda (V1.72): solo el marcado promo y solo mientras vale.
assert.ok((await cupon({ id: "P" + unico, tipo: "%", valor: 15, vence: "2099-12-31", max: 0, activo: true, promo: true })).j.ok);
assert.deepStrictEqual((await pedir("/api/tienda")).j.promo, { codigo: "P" + unico, tipo: "%", valor: 15, vence: "2099-12-31" });
assert.ok((await cupon({ id: "P" + unico, tipo: "%", valor: 15, vence: "2099-12-31", max: 0, activo: false, promo: true })).j.ok);
assert.strictEqual((await pedir("/api/tienda")).j.promo, null);
// Un pedido que espera el pago ya usa el cupón (si no, varios pedidos sin pagar usaban uno de 1 uso).
assert.ok((await cupon({ id: "E" + unico, tipo: "%", valor: 10, vence: "", max: 1, activo: true })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "ventas", id: "8" + unico, data: { numero: "8" + unico, cliente: "x", items: [], pagos: [], estado: 0, cupon: "E" + unico, espera: true } }] } })).j.ok);
assert.strictEqual((await consulta("E" + unico)).error, "agotado");

// "Avisame cuando esté listo": se guarda para el panel (con WhatsApp) y la tienda solo ve qué productos tienen stock.
const avisame = (x) => pedir("/api/avisos", { body: { id: idProd, nombre: "Ana", whatsapp: "+598 7" + unico, ...x }, ip: "10.4.0." + (unico % 250) });
assert.strictEqual((await avisame({ whatsapp: "abc" })).j.error, "datos");
assert.strictEqual((await avisame({ id: "no-existe" })).j.error, "producto");
assert.ok((await avisame()).j.ok);
const avisos = (await pedir("/api/admin/datos", { token })).j.avisos.filter((a) => a.producto === idProd && a.whatsapp === "+598 7" + unico);
assert.ok(avisos.length === 1 && avisos[0].nombre === "Ana" && !avisos[0].avisado, JSON.stringify(avisos));
const tienda = (await pedir("/api/tienda")).j;
assert.ok(Array.isArray(tienda.listos) && !JSON.stringify(tienda).includes("+598 7" + unico));

// Respaldos: copia de la base real por día, sin fotos subidas; se lista y se baja con permiso de accesos.
const hecho = await pedir("/api/admin/respaldos", { token, body: {} });
assert.ok(hecho.j.ok && hecho.j.respaldos[0].cuantos.ventas > 0, hecho.t);
const copia = (await pedir("/api/admin/respaldos/" + hecho.j.respaldos[0].fecha, { token })).j;
assert.ok(copia.ok && copia.datos.ventas.some((v) => v.numero === String(ped.j.numero)) && !JSON.stringify(copia.datos.productos).includes("data:image"), "respaldo");
assert.ok(!("cuentas" in copia.datos) && !("ajustes" in copia.datos));
assert.strictEqual((await pedir("/api/admin/respaldos/2020-01-01", { token })).r.status, 404);

// Portal de distribuidores: un cliente con tarifa entra con su usuario, ve sus precios y hace pedidos (que llegan al panel).
const { precioDistribuidor } = await import("./src/index.js");
assert.strictEqual(precioDistribuidor(1000, { desc: 25, escala: [{ desde: 20, desc: 5 }] }, 20), 713); // igual que admin/datos.js
const idDist = "cd" + unico;
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "clientes", id: idDist, data: { id: idDist, nombre: "Tienda Dist", whatsapp: "099 000 111", dist: { desc: 20, escala: [{ desde: 10, desc: 10 }] } } }] } })).j.ok);
const usuD = "dist" + unico.slice(-5);
const acc = (await pedir("/api/admin/distribuidores", { token, body: { cliente: idDist, usuario: usuD } })).j;
assert.ok(acc.ok && acc.usuario === usuD && acc.clave.length === 12, JSON.stringify(acc));
assert.strictEqual((await pedir("/api/admin/distribuidores", { token, body: { cliente: "c-no-existe", usuario: "otro" + unico } })).j.error, "cliente");
assert.ok((await pedir("/api/admin/distribuidores", { token })).j.accesos.some((c) => c.usuario === usuD && c.distribuidor === idDist && !c.hash));
assert.ok(!(await pedir("/api/admin/cuentas", { token })).j.cuentas.some((c) => c.usuario === usuD)); // no se mezcla con las del panel
const ipD = "10.3." + (unico % 250) + ".1";
assert.strictEqual((await pedir("/api/login", { body: { usuario: usuD, clave: acc.clave }, ip: ipD })).r.status, 401); // no entra al panel
assert.strictEqual((await pedir("/api/dist/login", { body: { usuario: usu, clave: alta.clave }, ip: ipD })).r.status, 401); // ni el panel al portal
const ld = (await pedir("/api/dist/login", { body: { usuario: usuD, clave: acc.clave }, ip: ipD })).j;
assert.ok(ld.ok && ld.cambiarClave && ld.nombre === "Tienda Dist", JSON.stringify(ld));
assert.strictEqual((await pedir("/api/admin/datos", { token: ld.token })).r.status, 401); // su token no sirve para el panel
assert.strictEqual((await pedir("/api/dist/catalogo", { token: ld.token })).j.error, "cambiar-clave"); // con la clave temporal, primero la cambia
ld.token = (await pedir("/api/dist/clave", { token: ld.token, body: { actual: acc.clave, nueva: acc.clave + "-nueva" } })).j.token;
acc.clave += "-nueva";
assert.strictEqual((await pedir("/api/dist/catalogo", { token: token })).r.status, 401);
const cd = (await pedir("/api/dist/catalogo", { token: ld.token })).j;
assert.ok(cd.ok && cd.tarifa.desc === 20 && cd.productos.length > 100 && !JSON.stringify(cd).includes("costo"), JSON.stringify(cd).slice(0, 200));
const pd = (await pedir("/api/dist/pedido", { token: ld.token, body: { items: [{ id: idProd, cant: 6 }, { id: idProd, cant: 6, precio: 1 }], nota: "Para el viernes" } })).j;
assert.ok(pd.ok && pd.unidades === 12 && pd.total === precioDistribuidor(precioProd, { desc: 20, escala: [{ desde: 10, desc: 10 }] }, 12) * 12, JSON.stringify(pd));
assert.strictEqual((await pedir("/api/dist/pedido", { token: ld.token, body: { items: [{ id: "no-existe", cant: 1 }] } })).j.error, "producto");
const vd = (await pedir("/api/admin/datos", { token })).j.ventas.find((v) => v.numero === String(pd.numero));
assert.ok(vd && vd.cliente === idDist && vd.canal === "Distribuidor" && vd.origen === "web" && vd.estado === 0 && vd.items.length === 1, JSON.stringify(vd));
const mis = (await pedir("/api/dist/pedidos", { token: ld.token })).j;
assert.ok(mis.ok && mis.pedidos.length === 1 && mis.pedidos[0].numero === String(pd.numero) && mis.pedidos[0].total === pd.total, JSON.stringify(mis));
assert.strictEqual((await pedir("/api/dist/clave", { token: ld.token, body: { actual: acc.clave, nueva: "nueva-clave-dist-1" } })).j.ok, true);
// Nueva contraseña temporal: misma cuenta; quitar el acceso corta la sesión.
assert.strictEqual((await pedir("/api/admin/distribuidores", { token, body: { cliente: idDist, usuario: "ignorado" } })).j.usuario, usuD);
assert.ok((await pedir("/api/admin/distribuidores/quitar", { token, body: { usuario: usuD } })).j.ok);
assert.strictEqual((await pedir("/api/dist/catalogo", { token: ld.token })).r.status, 401);
// Invitación personal: link de un uso; la persona completa sus datos y elige usuario y contraseña.
const inv1 = (await pedir("/api/admin/distribuidores/invitar", { token, body: { cliente: idDist } })).j;
const inv = (await pedir("/api/admin/distribuidores/invitar", { token, body: { cliente: idDist } })).j; // la nueva reemplaza a la anterior
assert.ok(inv.ok && inv.token.length >= 30 && inv.vence > Date.now() + 6 * 86400_000, JSON.stringify(inv));
assert.deepStrictEqual((await pedir("/api/admin/distribuidores", { token })).j.invitaciones.filter((i) => i.cliente === idDist).length, 1);
assert.strictEqual((await pedir("/api/dist/invitacion?t=" + inv1.token, { ip: ipD })).r.status, 404);
const vi = (await pedir("/api/dist/invitacion?t=" + inv.token, { ip: ipD })).j;
assert.ok(vi.ok && vi.nombre === "Tienda Dist" && vi.whatsapp === "099 000 111" && vi.usuario === "tiendadist", JSON.stringify(vi));
const usuI = "inv" + unico.slice(-5);
const alta2 = { t: inv.token, usuario: usuI, clave: "clave-elegida-1", nombre: "Tienda Dist SRL", whatsapp: "099 222 333", email: "x@y.uy", zona: "Paysandú" };
assert.strictEqual((await pedir("/api/dist/invitacion", { body: { ...alta2, clave: "corta" }, ip: ipD })).j.error, "corta");
assert.strictEqual((await pedir("/api/dist/invitacion", { body: { ...alta2, usuario: usu }, ip: ipD })).j.error, "existe");
const ai = (await pedir("/api/dist/invitacion", { body: alta2, ip: ipD })).j;
assert.ok(ai.ok && ai.nombre === "Tienda Dist SRL" && ai.token, JSON.stringify(ai));
assert.ok((await pedir("/api/dist/catalogo", { token: ai.token })).j.ok);
assert.strictEqual((await pedir("/api/dist/invitacion", { body: { ...alta2, usuario: usuI + "b" }, ip: ipD })).r.status, 404); // un solo uso
const ci = (await pedir("/api/admin/datos", { token })).j.clientes.find((c) => c.id === idDist);
assert.ok(ci.nombre === "Tienda Dist SRL" && ci.whatsapp === "099 222 333" && ci.zona === "Paysandú" && ci.dist.desc === 20, JSON.stringify(ci));
assert.strictEqual((await pedir("/api/admin/distribuidores/invitar", { token, body: { cliente: idDist } })).j.error, "existe");
assert.ok((await pedir("/api/dist/login", { body: { usuario: usuI, clave: "clave-elegida-1" }, ip: ipD })).j.ok);

// Auditoría: cada acción queda con fecha, cuenta y detalle; solo la ve quien tiene Accesos; lo de pruebas va marcado.
const aud = async (q = "", tok = token) => (await pedir("/api/admin/auditoria" + q, { token: tok })).j;
const idA = "aud" + unico;
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "materiales", id: idA, data: { id: idA, nombre: "PLA rojo", stock: 2 } }] } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "materiales", id: idA, data: { id: idA, nombre: "PLA rojo", stock: 5 } }] } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "materiales", id: idA, data: { id: idA, nombre: "PLA rojo", stock: 5 } }] } })).j.ok); // sin cambios: no se anota
assert.ok((await pedir("/api/admin/lote", { token, body: { del: [{ col: "materiales", id: idA }] } })).j.ok);
// Foto subida: el servidor no la lee entera; solo anota que cambió.
const idF = "audf" + unico, prodF = (foto, precio) => pedir("/api/admin/lote", { token, body: { set: [{ col: "productos", id: idF, data: { id: idF, nombre: "Gato foto", precio, foto } }] } });
await prodF("data:image/webp;base64," + "A".repeat(5000), 100);
await prodF("data:image/webp;base64," + "B".repeat(6000), 120);
await prodF("data:image/webp;base64," + "B".repeat(6000), 120); // misma foto: nada
await pedir("/api/admin/lote", { token, body: { set: [{ col: "productos", id: idF, data: { id: idF, nombre: "Gato foto", precio: 120, foto: "data:image/webp;base64," + "B".repeat(6000), masFotos: ["data:image/webp;base64," + "C".repeat(5000)] } }] } });
assert.deepStrictEqual((await aud("?q=Gato foto")).filas.map((f) => f.detalle), ["Gato foto · más fotos", "Gato foto · precio: 100 → 120; foto", "Gato foto"]);
const a1 = await aud("?q=PLA rojo");
assert.ok(a1.ok && a1.usuarios.some((u) => u.usuario === "admin"), JSON.stringify(a1).slice(0, 300));
assert.deepStrictEqual(a1.filas.slice(0, 3).map((f) => [f.accion, f.detalle, f.usuario, f.base]),
  [["Borró material", "PLA rojo", "admin", "real"], ["Modificó material", "PLA rojo · stock: 2 → 5", "admin", "real"], ["Creó material", "PLA rojo", "admin", "real"]]);
assert.ok(a1.filas[0].fecha > Date.now() - 60_000 && a1.filas[0].nombre === "Administrador");
const a2 = await aud("?usuario=" + usu);
assert.ok(a2.filas.some((f) => f.accion === "Entró al panel") && a2.filas.some((f) => f.accion === "Cambió su contraseña" && f.base === "pruebas"), JSON.stringify(a2.filas.slice(0, 5)));
await pedir("/api/login", { body: { usuario: "noexiste-MiClave123", clave: "x" }, ip: "10.9.9.9" });
assert.ok((await aud("?q=Ingreso fallido")).filas.some((f) => f.usuario === "admin"));
assert.ok(!JSON.stringify((await aud("?q=Ingreso fallido")).filas).includes("noexiste") && (await aud("?q=Usuario que no existe")).filas.length > 0, "no guarda lo escrito si el usuario no existe");
const a3 = (await aud("?q=Creó una cuenta")).filas.find((f) => f.detalle.startsWith(usu));
assert.ok(a3 && a3.detalle.includes("base pruebas") && !JSON.stringify(a3).includes(alta.clave), JSON.stringify(a3));
assert.ok(!JSON.stringify((await aud("?q=Mercado Pago")).filas).includes("TEST-")); // nunca la credencial
assert.ok((await pedir("/api/admin/respaldos", { token, body: {} })).j.ok);
const fechaR = (await pedir("/api/admin/respaldos", { token })).j.respaldos[0].fecha;
assert.ok((await pedir("/api/admin/respaldos/" + fechaR, { token })).j.ok);
assert.strictEqual((await aud("?q=Bajó un respaldo")).filas[0].detalle, fechaR);
const pag = await aud("?antes=" + a1.filas[0].id);
assert.ok(pag.filas.length && pag.filas.every((f) => f.id < a1.filas[0].id)); // "Ver más" sigue desde la última
assert.strictEqual((await aud("?desde=" + (Date.now() + 3600_000))).filas.length, 0);
const usuV = "vend" + unico.slice(-5), altaV = (await cu({ nueva: true, usuario: usuV, nombre: "Vendedora", entorno: "real", permisos: ["ventas"] })).j;
const lv = await entrar(usuV, altaV.clave, "10.8." + (unico % 250) + ".1");
assert.strictEqual((await aud("", lv.token)).error, "permiso"); // sin Accesos no la ve

// Respaldos: llevan todos los datos de clientes, así que Accesos solo no alcanza (pide también Reportes).
const login = async (permisos, n) => { const u = "z" + n + unico.slice(-5), a = (await cu({ nueva: true, usuario: u, nombre: "Z" + n, entorno: "real", permisos })).j;
  return (await entrar(u, a.clave, "10.77." + n + "." + (unico % 250))).token; };
assert.strictEqual((await pedir("/api/admin/respaldos", { token: await login(["accesos"], 1), body: {} })).r.status, 403);
// Sin permiso de clientes (Feria): la dirección y la nota del pedido web no llegan, y al guardar el pedido no se pierden.
const pDir = (await pedir("/api/pedidos", { body: { cliente: { ...cliente, whatsapp: "+598 95" + unico.slice(-6), entrega: "Envío por agencia", envio: "Calle Falsa 123", comentario: "timbre 2" }, items: [{ id: idProd, cant: 1 }] }, ip: "10.5.9.1" })).j;
const tF = await login(["feria"], 2), vFe = (await pedir("/api/admin/datos", { token: tF })).j.ventas.find((v) => v.numero === String(pDir.numero));
assert.ok(vFe.entrega === "Envío por agencia" && vFe.nota === "", JSON.stringify(vFe));
assert.ok((await pedir("/api/admin/lote", { token: tF, body: { set: [{ col: "ventas", id: vFe.numero, data: { ...vFe, estado: 1 } }] } })).j.ok);
const vAd = (await pedir("/api/admin/datos", { token })).j.ventas.find((v) => v.numero === String(pDir.numero));
assert.ok(vAd.estado === 1 && vAd.entrega === "Envío por agencia · Calle Falsa 123" && vAd.nota === "timbre 2", JSON.stringify(vAd));
// La Auditoría no guarda el WhatsApp ni la dirección, solo que cambiaron.
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "clientes", id: vAd.cliente, data: { id: vAd.cliente, nombre: "Priv " + unico, whatsapp: "091 000 111" } }] } })).j.ok);
const aPr = (await aud("?q=" + encodeURIComponent("Priv " + unico))).filas[0].detalle;
assert.ok(aPr.includes("whatsapp") && !aPr.includes("091 000 111") && !aPr.includes("95" + unico.slice(-6)), aPr);
// Tampoco guarda el hash del PIN de feria (V1.43), solo que cambió.
const uPin = { id: "upin" + unico, nombre: "Pin " + unico, rol: "Vendedor", comision: 0, pin: "a".repeat(64) };
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "usuarios", id: uPin.id, data: uPin }] } })).j.ok);
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "usuarios", id: uPin.id, data: { ...uPin, pin: "b".repeat(64) } }] } })).j.ok);
const aPin = (await aud("?q=" + encodeURIComponent("Pin " + unico))).filas.map((f) => f.detalle).join(" | ");
assert.ok(aPin.includes("pin") && !aPin.includes("aaaa") && !aPin.includes("bbbb"), aPin);
// Lote grande (más de 60): los pedidos igual quedan uno por uno en la Auditoría.
const relleno = Array.from({ length: 61 }, (_, i) => ({ col: "tareas", id: "rel" + i + unico, data: { id: "rel" + i + unico, titulo: "r", creada: new Date().toISOString(), hecha: null } }));
assert.ok((await pedir("/api/admin/lote", { token, body: { set: [{ col: "ventas", id: vAd.numero, data: { ...vAd, estado: 2 } }, ...relleno] } })).j.ok);
assert.ok((await aud("?q=" + encodeURIComponent("N° " + vAd.numero))).filas.some((f) => f.accion === "Guardó en bloque pedido"));
await pedir("/api/admin/lote", { token, body: { del: relleno.map(({ col, id }) => ({ col, id })) } });

{
// ---------- V1.45: arreglos de la auditoría de V1.44 ----------
const guardarL = async (tok, body, e = "") => (await pedir("/api/admin/lote" + e, { token: tok, body })).j;
const datosDe = async (tok) => (await pedir("/api/admin/datos", { token: tok })).j;
// 1. La feria guarda un cliente que le llega sin WhatsApp: no le borra el contacto ni la tarifa de distribuidor.
const cliF = { id: "cf" + unico, nombre: "Dist F", whatsapp: "099 111 " + unico.slice(-3), email: "f@x.uy", zona: "Salto", dist: { desc: 15 } };
assert.ok((await guardarL(token, { set: [{ col: "clientes", id: cliF.id, data: cliF }] })).ok);
const cF = (await datosDe(tF)).clientes.find((c) => c.id === cliF.id);
assert.ok(cF && !cF.whatsapp && !cF.dist, JSON.stringify(cF));
assert.ok((await guardarL(tF, { set: [{ col: "clientes", id: cliF.id, data: { ...cF, nombre: "Dist F2", whatsapp: "", email: "" } }] })).ok);
const cA = (await datosDe(token)).clientes.find((c) => c.id === cliF.id);
assert.ok(cA.nombre === "Dist F2" && cA.whatsapp === cliF.whatsapp && cA.email === "f@x.uy" && cA.zona === "Salto" && cA.dist?.desc === 15, JSON.stringify(cA));
// 3. Dos paneles crean un producto con el mismo número: el segundo va al número libre siguiente y el primero queda.
const pid3 = String(800000 + (unico % 90000)), base3 = { categoria: "X", precio: 100, stock: 0, activo: false };
assert.ok((await guardarL(token, { set: [{ col: "productos", id: pid3, data: { id: pid3, nombre: "GATO", alta: "a" + unico, ...base3 } }] })).ok);
const r3 = await guardarL(dev.token, { set: [{ col: "productos", id: pid3, data: { id: pid3, nombre: "DRAGON", alta: "b" + unico, ...base3 } }] });
assert.ok(r3.ok && r3.renumerados?.[0]?.[0] === pid3, JSON.stringify(r3));
const nuevo3 = r3.renumerados[0][1], prods3 = (await datosDe(token)).productos;
assert.ok(prods3.find((p) => p.id === pid3).nombre === "GATO" && prods3.find((p) => p.id === nuevo3).nombre === "DRAGON");
assert.ok(!(await guardarL(token, { set: [{ col: "productos", id: pid3, data: { id: pid3, nombre: "GATO 2", alta: "a" + unico, ...base3 } }] })).renumerados); // editar el suyo no renumera
await guardarL(token, { del: [{ col: "productos", id: pid3 }, { col: "productos", id: nuevo3 }] });
// 8. El panel recibe una marca en vez de la foto subida, y al guardar el producto con la marca la foto queda.
const pid8 = "f8" + unico, img8 = "data:image/webp;base64," + "D".repeat(4000);
assert.ok((await guardarL(token, { set: [{ col: "productos", id: pid8, data: { id: pid8, nombre: "FOTO8", precio: 50, foto: img8, masFotos: [img8, "fotos/x.webp"] } }] })).ok);
const p8 = (await datosDe(token)).productos.find((p) => p.id === pid8);
assert.ok(p8.foto.startsWith(`data:guardada/${pid8}/1`) && p8.masFotos[0].startsWith(`data:guardada/${pid8}/2`) && p8.masFotos[1] === "fotos/x.webp", JSON.stringify(p8));
assert.ok((await guardarL(token, { set: [{ col: "productos", id: pid8, data: { ...p8, precio: 60 } }, { col: "productos", id: pid8 + "c", data: { ...p8, id: pid8 + "c" } }] })).ok); // la copia de un producto se lleva su foto
assert.strictEqual((await pedir(`/api/fotos/${pid8}.webp`)).r.status, 200);
assert.strictEqual((await pedir(`/api/fotos/${pid8}/2.webp`)).r.status, 200);
assert.strictEqual((await pedir(`/api/fotos/${pid8}c.webp`)).r.status, 200);
const p8b = (await datosDe(token)).productos.find((p) => p.id === pid8);
assert.ok(p8b.precio === 60 && p8b.foto.startsWith(`data:guardada/${pid8}/1`) && p8b.masFotos.length === 2, JSON.stringify(p8b));
await guardarL(token, { del: [{ col: "productos", id: pid8 }, { col: "productos", id: pid8 + "c" }] });
// 11 y 13. Reseña oculta que se reenvía sigue oculta; una foto con "%" mal escrito da 404, no 500.
assert.ok((await guardarL(token, { set: [{ col: "ventas", id: vAd.numero, data: { ...vAd, estado: 4 } }] })).ok);
const resena = () => pedir("/api/resenas", { body: { numero: vAd.numero, whatsapp: "091 000 111", estrellas: 2, comentario: "x" }, ip: "10.61.0." + (unico % 200) });
assert.ok((await resena()).j.ok, "reseña");
const res1 = (await datosDe(token)).resenas.find((x) => x.id === String(vAd.numero));
assert.ok((await guardarL(token, { set: [{ col: "resenas", id: res1.id, data: { ...res1, oculta: true } }] })).ok);
await resena();
assert.strictEqual((await datosDe(token)).resenas.find((x) => x.id === String(vAd.numero)).oculta, true);
assert.strictEqual((await pedir("/api/fotos/%zz.webp")).r.status, 404);
// Con Mercado Pago de mentira: aviso cuando Mercado Pago falla, pago de más, devolución, cliente pendiente, cupón y oferta a la vez.
const pagos3 = new Map();
const mock3 = http.createServer((q, s) => {
  const enviar = (st, o) => { s.writeHead(st, { "Content-Type": "application/json" }); s.end(JSON.stringify(o)); };
  if (q.url === "/users/me") return enviar(200, { id: 123, nickname: "AUKAN3D", tags: ["test_user"] });
  if (q.url.startsWith("/v1/payments/search")) return enviar(200, { results: [] });
  const m = q.url.match(/^\/v1\/payments\/(\d+)$/);
  if (m) return m[1] === "7770" ? enviar(500, {}) : pagos3.has(m[1]) ? enviar(200, pagos3.get(m[1])) : enviar(404, {});
  if (q.url === "/checkout/preferences") { q.resume(); q.on("end", () => enviar(201, { init_point: "https://x/1", sandbox_init_point: "https://x/1" })); return; }
  enviar(404, {});
}).listen(8799);
assert.ok((await mp({ token: BUENA })).j.configurado);
const telP = "094 " + unico.slice(-6), pP = (await pedir("/api/pedidos", { body: { cliente: { nombre: "Pendiente " + unico, whatsapp: telP, entrega: "Retiro", modo: "total" }, items: [{ id: idProd, cant: 1 }] }, ip: "10.62.0.1" })).j;
assert.ok(pP.ok && pP.pago, JSON.stringify(pP));
assert.ok(!(await datosDe(token)).clientes.some((c) => c.nombre === "Pendiente " + unico)); // 9: el cliente nuevo no aparece hasta que paga
const avisoMp = (id) => pedir("/api/mp/aviso", { body: { type: "payment", data: { id } }, ip: "10.62.0.2" });
assert.strictEqual((await avisoMp("7770")).r.status, 502); // 4: Mercado Pago falló: error, así vuelve a avisar
const pagar = (id, status = "approved") => pagos3.set(id, { id: +id, status, external_reference: "AUKAN-" + pP.numero, transaction_amount: pP.aPagar, currency_id: "UYU", date_approved: new Date().toISOString() });
pagar("7771"); assert.strictEqual((await avisoMp("7771")).j.registrado, true);
assert.ok((await datosDe(token)).clientes.some((c) => c.nombre === "Pendiente " + unico && !c.pendiente)); // pagó: ahora sí entra
pagar("7772"); assert.strictEqual((await avisoMp("7772")).j.registrado, false); // 7: pago de más
await avisoMp("7772");
assert.strictEqual((await aud("?q=" + encodeURIComponent("operación 7772"))).filas.filter((f) => f.accion === "Pago de más").length, 1);
pagar("7771", "refunded"); assert.strictEqual((await avisoMp("7771")).j.devuelto, true); // 7: devolución
const vDev = (await datosDe(token)).ventas.find((v) => v.numero === String(pP.numero));
assert.ok(vDev.pagos[0].devuelto && (await aud("?q=" + encodeURIComponent("operación 7771"))).filas.some((f) => f.accion === "Pago devuelto"));
// El panel guarda una copia sin la marca: la marca queda.
assert.ok((await guardarL(token, { set: [{ col: "ventas", id: vDev.numero, data: { ...vDev, pagos: vDev.pagos.map(({ devuelto, ...p }) => p) } }] })).ok);
assert.ok((await datosDe(token)).ventas.find((v) => v.numero === String(pP.numero)).pagos[0].devuelto);
// 5. Cupón de 1 uso con 5 pedidos a la vez: uno solo se lo lleva. La misma clienta puede reintentar sin pagar el primero.
const cup = "UNO" + unico.slice(-6);
assert.ok((await guardarL(token, { set: [{ col: "cupones", id: cup, data: { id: cup, tipo: "%", valor: 10, max: 1, activo: true, vence: "" } }] })).ok);
const conCupon = (i) => pedir("/api/pedidos", { body: { cupon: cup, cliente: { nombre: "Cupon " + i, whatsapp: "093 " + i + unico.slice(-5), entrega: "Retiro", modo: "total" }, items: [{ id: idProd, cant: 1 }] }, ip: "10.63.0." + i });
const r5 = await Promise.all([1, 2, 3, 4, 5].map(conCupon));
const gano = r5.findIndex((x) => x.j.ok);
assert.strictEqual(r5.filter((x) => x.j.ok).length, 1, JSON.stringify(r5.map((x) => x.j)));
assert.ok(r5.every((x) => x.j.ok || x.j.motivo === "agotado"));
assert.ok((await conCupon(gano + 1)).j.ok); // la misma clienta reintenta (el primero no se pagó): no dice "agotado"
// 6. Una unidad en oferta y 4 pedidos a la vez: solo uno paga el precio de oferta.
const pid6 = "of" + unico;
assert.ok((await guardarL(token, { set: [{ col: "productos", id: pid6, data: { id: pid6, nombre: "OFERTA", categoria: "X", precio: 1000, stock: 5, activo: true, oferta: { precio: 500, n: 1 } } }] })).ok);
const r6 = await Promise.all([1, 2, 3, 4].map((i) => pedir("/api/pedidos", { body: { cliente: { nombre: "Of " + i, whatsapp: "092 " + i + unico.slice(-5), entrega: "Retiro", modo: "total" }, items: [{ id: pid6, cant: 1 }] }, ip: "10.64.0." + i })));
assert.deepStrictEqual(r6.map((x) => x.j.total).sort(), [1000, 1000, 1000, 500], JSON.stringify(r6.map((x) => x.j)));
// V2.06: pedido con la última unidad en oferta, sin pagar; el cliente vuelve a la tienda: la oferta vuelve. Si después paga, se vuelve a restar.
const pid7 = "ol" + unico, tel7 = "091 7" + unico.slice(-5), quedan7 = async () => (await pedir("/api/productos.csv")).t.match(new RegExp(`^${pid7},.*,(\\d*)\r?$`, "m"))[1];
assert.ok((await guardarL(token, { set: [{ col: "productos", id: pid7, data: { id: pid7, nombre: "OFERTA7", categoria: "X", precio: 1000, stock: 5, activo: true, oferta: { precio: 500, n: 1 } } }] })).ok);
const p7 = (await pedir("/api/pedidos", { body: { cliente: { nombre: "Vuelve", whatsapp: tel7, entrega: "Retiro", modo: "total" }, items: [{ id: pid7, cant: 1 }] }, ip: "10.65.0.1" })).j;
assert.ok(p7.ok && p7.pago && p7.total === 500, JSON.stringify(p7));
assert.strictEqual(await quedan7(), "");
const liberar = (whatsapp) => pedir("/api/pedidos/liberar", { body: { numero: String(p7.numero), whatsapp }, ip: "10.65.0.2" });
assert.strictEqual((await liberar("099 000 000")).j.devueltas, 0); // otro WhatsApp: no
assert.strictEqual((await liberar(tel7)).j.devueltas, 1);
assert.strictEqual(await quedan7(), "1");
assert.strictEqual((await liberar(tel7)).j.devueltas, 0); // una sola vez
pagos3.set("7790", { id: 7790, status: "approved", external_reference: "AUKAN-" + p7.numero, transaction_amount: 500, currency_id: "UYU", date_approved: new Date().toISOString() });
assert.strictEqual((await avisoMp("7790")).j.registrado, true);
assert.strictEqual(await quedan7(), ""); // lo pagó igual: la unidad se vuelve a descontar
assert.ok(!(await datosDe(token)).ventas.find((v) => v.numero === String(p7.numero)).ofertaDevuelta);
await mp({ token: "" });
mock3.close();

}
// Entrar con Google en la tienda (V1.75), contra un Google de mentira (en .dev.vars: GOOGLE_CERTS=http://localhost:8797, GOOGLE_CLIENT_ID=id-de-prueba).
{
  const { generateKeyPairSync, createSign } = await import("node:crypto");
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const otra = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  const certs = http.createServer((q, s) => { s.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "max-age=60" });
    s.end(JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }] })); }).listen(8797);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const ahora = Math.floor(Date.now() / 1000), sub = "g" + unico;
  const jwt = (extra = {}, clave = privateKey, cab = {}) => {
    const t = b64({ alg: "RS256", kid: "k1", typ: "JWT", ...cab }) + "." + b64({ iss: "https://accounts.google.com", aud: "id-de-prueba", sub, email: `ana${unico}@gmail.com`,
      email_verified: true, name: "Ana Pérez", iat: ahora, exp: ahora + 3600, ...extra });
    return t + "." + createSign("RSA-SHA256").update(t).sign(clave, "base64url");
  };
  const entrar = (credencial, extra = {}) => pedir("/api/cuenta/google", { body: { credencial, ...extra }, ip: "10.70.0." + (unico % 200) });
  // Tokens que no valen: otra firma, otro destinatario, otro emisor, vencido, correo sin verificar, sin firma, alg none.
  for (const malo of [jwt({}, otra), jwt({ aud: "otro-id" }), jwt({ iss: "https://evil.com" }), jwt({ exp: ahora - 3600 }), jwt({ email_verified: false }),
    jwt().split(".").slice(0, 2).join(".") + ".", jwt({}, privateKey, { alg: "none" }), "basura"]) assert.strictEqual((await entrar(malo)).r.status, 401, malo);
  // Un pedido hecho sin cuenta en este celular: entra a la cuenta solo con su WhatsApp correcto.
  const wa = "098 7" + unico.slice(-5);
  const sinCuenta = await pedir("/api/pedidos", { body: { cliente: { nombre: "Ana", whatsapp: wa, entrega: "Retiro", modo: "total" }, items: [{ id: idProd, cant: 1 }] }, ip: "10.71.0.1" });
  const ajeno = await pedir("/api/pedidos", { body: { cliente: { nombre: "Otro", whatsapp: "097 1" + unico.slice(-5), entrega: "Retiro", modo: "total" }, items: [{ id: idProd, cant: 1 }] }, ip: "10.71.0.2" });
  const g1 = await entrar(jwt(), { perfil: { nombre: "Ana de antes", whatsapp: wa, ciudad: "Montevideo", email: "otro@x.com" },
    pedidos: [{ numero: String(sinCuenta.j.numero), whatsapp: wa }, { numero: String(ajeno.j.numero), whatsapp: wa }] });
  assert.strictEqual(g1.r.status, 200, g1.t);
  assert.ok(g1.j.nueva && g1.j.token);
  assert.strictEqual(g1.j.cuenta.email, `ana${unico}@gmail.com`); // el correo es el de Google, no el del dispositivo
  assert.strictEqual(g1.j.cuenta.nombre, "Ana Pérez"); // el de Google gana; lo vacío se completa con lo del dispositivo
  assert.strictEqual(g1.j.cuenta.whatsapp, wa);
  assert.strictEqual(g1.j.cuenta.ciudad, "Montevideo");
  assert.deepStrictEqual(g1.j.pedidos.map((x) => x.numero), [String(sinCuenta.j.numero)]); // el ajeno no entra
  assert.strictEqual(g1.j.pedidos[0].total, precioProd);
  const tk = g1.j.token;
  // Pedido con la sesión abierta: queda en la cuenta.
  const conCuenta = await pedir("/api/pedidos", { body: { cuenta: tk, cliente: { nombre: "Ana", whatsapp: wa, entrega: "Retiro", modo: "total" }, items: [{ id: idProd, cant: 2 }] }, ip: "10.71.0.3" });
  const yo = await pedir("/api/cuenta", { token: tk });
  assert.deepStrictEqual(yo.j.pedidos.map((x) => x.numero).sort(), [String(sinCuenta.j.numero), String(conCuenta.j.numero)].sort());
  // Mis datos: se guardan; el correo no se cambia desde acá; un WhatsApp mal escrito no pisa el bueno.
  const dat = await pedir("/api/cuenta", { token: tk, body: { datos: { nombre: "Ana P.", whatsapp: "abc", email: "x@x.com", direccion: "Calle 1" } } });
  assert.strictEqual(dat.j.cuenta.nombre, "Ana P.");
  assert.strictEqual(dat.j.cuenta.whatsapp, wa);
  assert.strictEqual(dat.j.cuenta.email, `ana${unico}@gmail.com`);
  // Volver a entrar desde otro dispositivo: misma cuenta, lo guardado no se pisa.
  const g2 = await entrar(jwt(), { perfil: { nombre: "Otro nombre", direccion: "Otra" } });
  assert.ok(!g2.j.nueva);
  assert.strictEqual(g2.j.cuenta.nombre, "Ana P.");
  assert.strictEqual(g2.j.pedidos.length, 2);
  // Un pase del panel no sirve como pase de cliente, ni al revés.
  assert.strictEqual((await pedir("/api/cuenta", { token })).r.status, 401);
  assert.strictEqual((await pedir("/api/admin/datos", { token: tk })).r.status, 401);
  // Cerrar sesión anula los pases dados antes (también el del otro dispositivo).
  await new Promise((r) => setTimeout(r, 5));
  assert.ok((await pedir("/api/cuenta/salir", { token: tk, body: {} })).j.ok);
  assert.strictEqual((await pedir("/api/cuenta", { token: tk })).r.status, 401);
  assert.strictEqual((await pedir("/api/cuenta", { token: g2.j.token })).r.status, 401);
  // Borrar la cuenta: se van sus datos; los pedidos siguen en el panel.
  await new Promise((r) => setTimeout(r, 5));
  const g3 = await entrar(jwt());
  assert.strictEqual((await pedir("/api/cuenta", { token: g3.j.token })).r.status, 200);
  assert.ok((await pedir("/api/cuenta/borrar", { token: g3.j.token, body: {} })).j.ok);
  assert.strictEqual((await pedir("/api/cuenta", { token: g3.j.token })).r.status, 401);
  assert.ok((await entrar(jwt())).j.nueva);
  assert.ok((await pedir("/api/admin/datos", { token })).j.ventas.some((v) => v.numero === String(conCuenta.j.numero)));
  certs.close();
}
// Cuentas con correo y contraseña (V1.77), contra un Brevo de mentira (en .dev.vars: BREVO_API=http://localhost:8796, BREVO_API_KEY=clave-brevo-prueba).
{
  const mails = [];
  const brevo = http.createServer((q, s) => { if (q.method === "GET" && q.url === "/v3/account") { s.writeHead(q.headers["api-key"] === "clave-brevo-prueba" ? 200 : 401, { "Content-Type": "application/json" }); return s.end(JSON.stringify({ plan: [{ type: "free", creditsType: "sendLimit", credits: 287 }] })); } let t = ""; q.on("data", (d) => (t += d)); q.on("end", () => { mails.push({ key: q.headers["api-key"], ...JSON.parse(t) }); s.writeHead(201); s.end("{}"); }); }).listen(8796);
  const ipC = () => "10.80." + (unico % 200) + "." + Math.floor(Math.random() * 250);
  const post = (ruta, body) => pedir("/api/cuenta/" + ruta, { body, ip: ipC() });
  const codigoDe = (para) => mails.filter((m) => m.to[0].email === para).at(-1).subject.match(/\d{6}/)[0];
  const email = `pepe${unico}@mail.com`;
  // Panel > Base de datos (V1.86): correos que quedan en el plan de Brevo.
  assert.deepStrictEqual((await pedir("/api/admin/estado", { token: dev.token })).j.correos, { planes: [{ tipo: "free", creditos: 287, clase: "sendLimit", vence: "" }] });
  assert.strictEqual((await post("registro", { nombre: "Pepe", email, clave: "corta" })).r.status, 400);
  assert.strictEqual((await post("registro", { nombre: "", email, clave: "larga-123" })).r.status, 400);
  assert.ok((await post("registro", { nombre: "Pepe", email: email.toUpperCase(), clave: "clave-pepe-1" })).j.ok);
  assert.strictEqual(mails.at(-1).key, "clave-brevo-prueba");
  assert.strictEqual(mails.at(-1).sender.email, "contacto@aukan3d.uy");
  // Sin confirmar no entra.
  assert.strictEqual((await post("ingresar", { email, clave: "clave-pepe-1" })).r.status, 401);
  // Código equivocado: cuenta los intentos.
  const cod = codigoDe(email);
  const mal = await post("codigo", { email, codigo: cod === "000000" ? "111111" : "000000" });
  assert.strictEqual(mal.j.quedan, 4);
  const ok = await post("codigo", { email, codigo: cod });
  assert.ok(ok.j.ok && ok.j.token && ok.j.nueva, ok.t);
  assert.strictEqual(ok.j.cuenta.nombre, "Pepe");
  assert.strictEqual(ok.j.cuenta.email, email);
  assert.strictEqual(ok.j.cuenta.hash, undefined); // la contraseña nunca sale
  assert.strictEqual((await post("codigo", { email, codigo: cod })).r.status, 400); // el código se usa una vez
  // Ya existe: no se puede volver a crear.
  assert.strictEqual((await post("registro", { nombre: "Otro", email, clave: "otra-clave-1" })).r.status, 409);
  // Ingresar.
  assert.strictEqual((await post("ingresar", { email, clave: "mala-clave-1" })).r.status, 401);
  const ing = await post("ingresar", { email, clave: "clave-pepe-1" });
  assert.ok(ing.j.ok && ing.j.token);
  assert.strictEqual((await pedir("/api/cuenta", { token: ing.j.token })).r.status, 200);
  // Olvidé mi contraseña: correo sin cuenta responde igual y no manda nada.
  const antesN = mails.length;
  assert.ok((await post("olvide", { email: "nadie" + unico + "@mail.com" })).j.ok);
  assert.strictEqual(mails.length, antesN);
  assert.ok((await post("olvide", { email })).j.ok);
  assert.strictEqual(mails.length, antesN + 1);
  assert.strictEqual((await post("codigo", { email, codigo: codigoDe(email) })).r.status, 400); // falta la contraseña nueva
  const cambio = await post("codigo", { email, codigo: codigoDe(email), clave: "clave-nueva-2" });
  assert.ok(cambio.j.ok && cambio.j.token);
  assert.strictEqual((await pedir("/api/cuenta", { token: ing.j.token })).r.status, 401); // el pase de antes no vale más
  assert.strictEqual((await post("ingresar", { email, clave: "clave-pepe-1" })).r.status, 401);
  assert.ok((await post("ingresar", { email, clave: "clave-nueva-2" })).j.ok);
  // Cinco intentos de código y se acaba.
  assert.ok((await post("olvide", { email })).j.ok);
  for (let i = 0; i < 5; i++) await post("codigo", { email, codigo: "999999" === codigoDe(email) ? "888888" : "999999", clave: "x-clave-123" });
  assert.strictEqual((await post("codigo", { email, codigo: codigoDe(email), clave: "x-clave-123" })).r.status, 400);
  // Alguien crea una cuenta con el correo de otra persona y no la confirma: no la bloquea. Esa persona puede crearla de nuevo.
  const ajeno = `ana${unico}@gmail.com`; // la de Google de más arriba se borró y se volvió a crear con Google
  const conG = await post("registro", { nombre: "Intruso", email: ajeno, clave: "intruso-123" });
  assert.strictEqual(conG.r.status, 409); // ya es cuenta de Google: no se crea otra
  assert.strictEqual(conG.j.google, true);
  const sinConfirmar = `luz${unico}@mail.com`;
  assert.ok((await post("registro", { nombre: "Intruso", email: sinConfirmar, clave: "intruso-123" })).j.ok);
  assert.ok((await post("registro", { nombre: "Luz", email: sinConfirmar, clave: "clave-luz-12" })).j.ok);
  assert.strictEqual((await post("codigo", { email: sinConfirmar, codigo: codigoDe(sinConfirmar) })).j.cuenta.nombre, "Luz");
  assert.strictEqual((await post("ingresar", { email: sinConfirmar, clave: "intruso-123" })).r.status, 401);
  // Límite de códigos por correo: 5 por hora.
  const lim = `lim${unico}@mail.com`;
  const st = [];
  for (let i = 0; i < 6; i++) st.push((await post("registro", { nombre: "L", email: lim, clave: "clave-lim-12" })).r.status);
  assert.deepStrictEqual(st, [200, 200, 200, 200, 200, 429]);
  brevo.close();
}
console.log("api ok");
