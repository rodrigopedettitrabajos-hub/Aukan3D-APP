// node admin/test.js
process.env.TZ = "America/Montevideo"; // las fechas se cuentan con la hora de Uruguay
const assert = require("assert");
const fs = require("fs");
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
Object.assign(global, require("../catalogo.js")); // datos.js usa parseCsv como global, igual que en el navegador
const d = require("./datos.js");

const cat = d.catalogoDesdeCsv(fs.readFileSync(__dirname + "/../productos.csv", "utf8"));
assert.ok(cat.length >= 170);
// Costo, ganancia y Excel de productos.
assert.strictEqual(d.precioConGanancia(100, 50), 150);
assert.strictEqual(d.precioConGanancia(333, 50, 50), 500); // 499.5 -> 500 hacia arriba
assert.strictEqual(d.gananciaPct({ costo: 200, precio: 300 }), 50);
assert.strictEqual(d.gananciaPct({ costo: 0, precio: 300 }), null);
assert.strictEqual(d.numeroCelda("$ 1.200"), 1200);
assert.strictEqual(d.numeroCelda("1.200,50"), 1200.5);
assert.strictEqual(d.numeroCelda(""), null);
assert.ok(Number.isNaN(d.numeroCelda("mucho")));
const prods = [{ id: "1", nombre: "Gato", categoria: "Figuras", subcategoria: "", tamano: "", material: "PLA", costo: 100, precio: 300, stock: 2, activo: true, foto: "a.webp" },
  { id: "2", nombre: "Perro", categoria: "Figuras", precio: 0, stock: 0, activo: false }];
const hoja = d.productosAFilas(prods);
assert.deepStrictEqual(hoja[1].slice(4, 7), [100, 200, 300]); // costo, ganancia %, precio (sin stock)
assert.strictEqual(hoja[2][9], "NO");
assert.deepStrictEqual(d.filasAProductos(hoja, prods), { cambios: [], nuevos: [], errores: [], iguales: 2 }); // ida y vuelta sin cambios
const imp = d.filasAProductos([["id", "COSTO", "ganancia %", "Precio", "Contado"], ["2", "50", "100", "", "4"], ["", "", "", "", ""], ["1", "x"], ["9z!", "1"]], prods);
assert.deepStrictEqual(imp.cambios, [{ producto: prods[1], datos: { costo: 50, precio: 100 } }]); // Productos y precios no toca el stock
// Planilla de stock: solo el stock, por ID; precios y productos nuevos se ignoran.
const st = d.filasAProductos([...d.inventarioAFilas(prods).map((f, i) => (i === 1 ? [...f.slice(0, 5), 999, f[6], 7] : f)), ["77", "Nuevo", "X", "", "", "", "", "3"]], prods, "stock");
assert.deepStrictEqual(st.cambios, [{ producto: prods[0], datos: { stock: 7 } }]);
assert.deepStrictEqual([st.nuevos.length, st.errores.length], [0, 1]);
// Planilla con Nuevo stock vacío: vale lo que se cambió en "Stock actual"; sin cambios, nada. Las planillas viejas (Contado) siguen sirviendo.
assert.strictEqual(d.filasAProductos([["ID", "Stock en sistema", "Contado"], ["1", 2, 6]], prods, "stock").cambios[0].datos.stock, 6);
const enSis = d.inventarioAFilas(prods).map((f, i) => (i === 1 ? [...f.slice(0, 6), 5, null] : f));
assert.deepStrictEqual(d.filasAProductos(enSis, prods, "stock"), { cambios: [{ producto: prods[0], datos: { stock: 5 } }], nuevos: [], errores: [], iguales: 1 });
assert.strictEqual(d.filasAProductos([["ID", "Precio"], ["1", "5"]], prods, "stock").errores.length, 1);
assert.strictEqual(imp.errores.length, 2);
const alta = d.filasAProductos([["Nombre", "Categoría", "Precio"], ["Dragón", "Figuras", "1.500"], ["Sin cat", "", ""]], prods);
assert.deepStrictEqual(alta.nuevos.map((p) => [p.id, p.precio, p.activo]), [["3", 1500, true]]);
assert.strictEqual(alta.errores.length, 1);
assert.deepStrictEqual(d.inventario(prods), { unidades: 2, costo: 200, venta: 600, sinCosto: 0 });
const mg = d.margenes([{ moneda: "UYU", items: [{ id: "1", nombre: "Gato", precio: 300, cant: 2 }, { id: "2", nombre: "Perro", precio: 90, cant: 1 }] },
  { moneda: "USD", items: [{ id: "1", precio: 10, cant: 1 }] }], prods);
assert.deepStrictEqual(mg.total, { vendido: 600, costo: 200, sinCosto: 90, ganancia: 400 });
assert.strictEqual(mg.filas[0].ganancia, 400);
assert.strictEqual(mg.filas[1].ganancia, null);

const v = { moneda: "UYU", estado: 0, items: [{ precio: 500, cant: 2 }, { precio: 301, cant: 1 }], pagos: [] };
assert.strictEqual(d.totalVenta(v), 1301);
d.registrarPago(v, 651, "m1");
assert.strictEqual(d.saldo(v), 650);
assert.strictEqual(v.estado, 1); // la seña lo pasa a "A imprimir"
assert.throws(() => d.registrarPago(v, 651, "m1")); // no se puede pagar de más
assert.throws(() => d.registrarPago(v, 0, "m1"));
// V2.03: cambiar la fecha de una venta mantiene la hora y lleva los pagos de ese día (no los de Mercado Pago ni los de otro día).
const vf = { fecha: "2026-12-08T22:30:00-03:00", pagos: [{ fecha: "2026-12-08T22:31:00-03:00", medio: "m1", monto: 1 },
  { fecha: "2026-12-08T23:00:00-03:00", medio: "m3", monto: 1, mp: "9" }, { fecha: "2026-12-09T10:00:00-03:00", medio: "m1", monto: 1 }] };
d.cambiarFecha(vf, "2026-11-30");
assert.strictEqual(new Date(vf.fecha).toLocaleString("sv"), "2026-11-30 22:30:00");
assert.strictEqual(new Date(vf.pagos[0].fecha).toLocaleString("sv"), "2026-11-30 22:31:00");
assert.strictEqual(vf.pagos[1].fecha, "2026-12-08T23:00:00-03:00");
assert.strictEqual(vf.pagos[2].fecha, "2026-12-09T10:00:00-03:00");

const db = d.datosEjemplo(cat, Date.parse("2026-11-27T15:00:00Z"));
assert.deepStrictEqual(db, d.datosEjemplo(cat, Date.parse("2026-11-27T15:00:00Z"))); // siempre los mismos ejemplos
// Novedades: solo los anotados por ese canal y sin baja; {nombre} con el nombre de pila.
const subs = [{ id: "a", whatsapp: "099", email: "", canales: ["whatsapp"], baja: "" }, { id: "b", whatsapp: "098", canales: ["whatsapp", "correo"], email: "b@x.uy", baja: "2026-01-01" },
  { id: "c", whatsapp: "", email: "c@x.uy", canales: ["correo", "celular"], baja: "" }];
assert.deepStrictEqual(d.activosPor(subs, "whatsapp").map((x) => x.id), ["a"]);
assert.deepStrictEqual(d.activosPor(subs, "correo").map((x) => x.id), ["c"]);
assert.strictEqual(d.conNombre("Hola {nombre}! Hay ofertas.", "Ana Pérez"), "Hola Ana! Hay ofertas.");
assert.strictEqual(d.conNombre("Hola {nombre}! Hay ofertas.", ""), "Hola! Hay ofertas.");
// Distribuidores: tarifa sobre el precio de lista y descuento por cantidad (el tramo más alto alcanzado).
const tar = { desc: 25, escala: [{ desde: 20, desc: 5 }, { desde: 50, desc: 10 }] };
assert.strictEqual(d.precioDistribuidor(1000, tar, 10), 750);
assert.strictEqual(d.precioDistribuidor(1000, tar, 20), 713); // 1000 * 0,75 * 0,95 = 712,5
assert.strictEqual(d.precioDistribuidor(1000, tar, 80), 675);
assert.strictEqual(d.precioDistribuidor(1000, null, 80), 1000);
assert.deepStrictEqual(d.proximoTramo(tar, 30), { desde: 50, desc: 10 });
assert.strictEqual(d.proximoTramo(tar, 60), null);
const rd = d.resumenDistribuidores(db);
assert.strictEqual(rd.length, 1);
assert.strictEqual(rd[0].pedidos, 2);
assert.strictEqual(rd[0].unidades, 72);
assert.ok(db.ventas.length > 20 && db.ventas.every((x) => d.cobrado(x) <= d.totalVenta(x)));
const r = d.resumenMes(db, "2026-11");
assert.ok(r.vendido.UYU > 0 && r.cobrado.UYU > 0 && r.gastado.UYU > 0);
assert.strictEqual(r.resultado.UYU, r.cobrado.UYU - r.gastado.UYU);
// Reportes por período: el año suma lo mismo que sus meses; la serie diaria cubre todo el mes.
const anio = d.resumenRango(db, "2026-01-01", "2026-12-31");
assert.ok(anio.vendido.UYU >= r.vendido.UYU);
const serie = d.serieVentas(r.ventas, "2026-11-01", "2026-11-30");
assert.strictEqual(serie.length, 30);
assert.strictEqual(d.suma(serie, (x) => x[1]), r.vendido.UYU);
assert.deepStrictEqual(d.serieVentas(anio.ventas, "2026-01-01", "2026-12-31", 7).map((x) => x[0]).slice(0, 2), ["2026-01", "2026-02"]);
const top = d.masVendidos(r.ventas, 3);
assert.ok(top.length === 3 && top[0].cant >= top[1].cant);

const com = d.comisiones(db, "2026-11");
const rom = com.find((u) => u.nombre === "Romina");
assert.strictEqual(rom.comision.UYU, Math.round(rom.vendido.UYU * 0.1));
assert.strictEqual(rom.porcentaje, 10); // el % del usuario sigue a mano para la tabla
assert.ok(com.every((u) => db.ventas.filter((x) => x.origen === "web").every((x) => x.vendedor !== u.id))); // la web no comisiona
// El mes se cuenta en hora de Uruguay: el 30/11 a las 22:00 (01:00 UTC del 1/12) es de noviembre.
assert.strictEqual(d.mesDe("2026-12-01T01:00:00.000Z"), "2026-11");
assert.strictEqual(d.mesDe("2026-12-01T03:30:00.000Z"), "2026-12");
assert.strictEqual(d.mesDe("2026-11-30"), "2026-11");
// La comisión usa el % que regía al vender, no el actual.
const db2 = { usuarios: [{ id: "u", nombre: "R", comision: 12 }], ventas: [
  { vendedor: "u", fecha: "2026-11-10T15:00:00.000Z", moneda: "UYU", comision: 10, estado: 4, items: [{ precio: 1000, cant: 1 }], pagos: [] },
  { vendedor: "u", fecha: "2026-11-11T15:00:00.000Z", moneda: "UYU", estado: 4, items: [{ precio: 1000, cant: 1 }], pagos: [] }] };
assert.strictEqual(d.comisiones(db2, "2026-11")[0].comision.UYU, 100 + 120); // la vieja sin % guardado usa el actual
// Puente de la demo: un pedido de la tienda entra una sola vez, con cliente nuevo y precios saneados.
const db3 = { ventas: [], clientes: [] };
const ped = { numero: "WABC12", fecha: "2026-11-27T20:00:00.000Z", total: 800, sena: true, entrega: "Retiro coordinado",
  cliente: { nombre: "Ana", whatsapp: "099 111 222" }, items: [{ id: "4", nombre: "PIKACHU", precio: "400", cant: 2 }] };
assert.strictEqual(d.importarPedidosWeb(db3, [ped]), 1);
assert.strictEqual(d.importarPedidosWeb(db3, [ped]), 0);
assert.strictEqual(d.totalVenta(db3.ventas[0]), 800);
assert.strictEqual(db3.clientes[0].nombre, "Ana");
assert.strictEqual(d.importarPedidosWeb(db3, [{ ...ped, numero: "W2" }]), 1);
assert.strictEqual(db3.clientes.length, 1); // mismo WhatsApp, mismo cliente

// Sincronización: solo se manda lo cambiado; lo del servidor no pisa cambios locales sin mandar.
const enviado = new Map(), local = d.dbVacia();
d.aplicarServidor(local, { ventas: [{ numero: "1001", fecha: "2026-11-01T10:00:00Z", origen: "web", items: [], pagos: [] }],
  gastos: [{ id: "g1", concepto: "Luz", monto: 10 }] }, enviado);
assert.deepStrictEqual(d.cambiosDb(local, enviado), { set: [], del: [] });
local.gastos[0].monto = 20;
local.clientes.push({ id: "c9", nombre: "Ana" });
local.ventas.splice(0, 1);
let cam = d.cambiosDb(local, enviado);
assert.deepStrictEqual(cam.set.map((x) => x.col + x.id), ["clientesc9", "gastosg1"]);
assert.deepStrictEqual(cam.del, [{ col: "ventas", id: "1001" }]);
assert.strictEqual(d.aplicarServidor(local, { gastos: [{ id: "g1", concepto: "Luz", monto: 10 }] }, enviado), 0);
assert.strictEqual(local.gastos[0].monto, 20); // el cambio local sin mandar se respeta
d.marcarEnviado(enviado, cam);
assert.deepStrictEqual(d.cambiosDb(local, enviado), { set: [], del: [] });
assert.strictEqual(d.aplicarServidor(local, { ventas: [{ numero: "1002", fecha: "2026-11-02T10:00:00Z", origen: "web", items: [], pagos: [] }],
  gastos: [{ _borrado: true, id: "g1" }] }, enviado), 1);
assert.strictEqual(local.gastos.length, 0);
assert.strictEqual(local.ventas[0].numero, "1002");

// Caja de la feria: fondo + efectivo + ingresos - retiros; la diferencia contra lo contado.
const dbF = d.datosEjemplo(cat);
const caja = { id: "k1", abierta: "2026-11-27T13:00:00Z", cerrada: null, fondo: 1000, vendedor: "u2", movimientos: [{ tipo: "retiro", monto: 300 }, { tipo: "ingreso", monto: 50 }], contado: null };
dbF.cajas.push(caja);
assert.strictEqual(d.cajaAbierta(dbF), caja);
dbF.ventas.push({ numero: "F1", caja: "k1", moneda: "UYU", items: [{ precio: 800, cant: 1 }], pagos: [{ medio: "m1", monto: 800 }] },
  { numero: "F2", caja: "k1", moneda: "UYU", items: [{ precio: 500, cant: 2 }], pagos: [{ medio: "m3", monto: 1000 }] });
let rc = d.resumenCaja(dbF, caja);
assert.deepStrictEqual([rc.total, rc.efectivo, rc.esperado, rc.porMedio.m3, rc.diferencia], [1800, 800, 1550, 1000, null]);
caja.contado = 1500; caja.cerrada = "2026-11-27T20:00:00Z";
assert.strictEqual(d.resumenCaja(dbF, caja).diferencia, -50);
assert.strictEqual(d.cajaAbierta(dbF), null);
// Mensajes de WhatsApp por estado: originales, editados, desactivados y la frase del saldo.
const pl = (n) => "$ " + n;
const vm1 = { numero: "7", estado: 1, sena: true, moneda: "UYU", items: [{ precio: 1000, cant: 1 }], pagos: [{ monto: 500 }] };
assert.strictEqual(d.claveMensaje(vm1), "sena");
assert.strictEqual(d.mensajeDe({ mensajes: [] }, vm1, "Ana", pl), "¡Hola, Ana! Recibimos la seña de tu pedido N° 7. ¡Quedó confirmado! Queda un saldo de $ 500.");
assert.strictEqual(d.claveMensaje({ ...vm1, pagos: [{ monto: 1000 }] }), "pagado");
const vm3 = { ...vm1, estado: 3, pagos: [{ monto: 1000 }] };
assert.strictEqual(d.mensajeDe({ mensajes: [] }, vm3, "Ana", pl), "¡Hola, Ana! ¡Tu pedido N° 7 está listo para entregar! ¿Coordinamos la entrega?"); // sin saldo: sin frase
assert.strictEqual(d.mensajeDe({ mensajes: [{ id: "listo", texto: "{nombre}: listo el {numero}, total {total}. {resta} {otra}", activo: true }] }, vm3, "Ana", pl), "Ana: listo el 7, total $ 1000. {otra}");
assert.strictEqual(d.mensajeDe({ mensajes: [{ id: "listo", texto: "x", activo: false }] }, vm3, "Ana", pl), "");
assert.strictEqual(d.mensajeDe({}, { ...vm1, estado: 0 }, "Ana", pl), "");
// Varias líneas: una línea que solo tenía datos vacíos se saca; datos del negocio y lo que pidió.
const vi = { ...vm3, entrega: "", items: [{ nombre: "Kirby", precio: 600, cant: 2 }] };
assert.strictEqual(d.armarMensaje("¡Hola {nombre}! Gracias por comprar en {negocio}:\n🗒 {items}\n💲 Total: {total} · Pagaste: {pagado}\n{resta}\n📅 {entrega}\n{direccion}", vi, "Ana", pl, { negocio: "Aukan3D", direccion: "Av. Italia 1" }),
  "¡Hola Ana! Gracias por comprar en Aukan3D:\n🗒 2 x Kirby\n💲 Total: $ 1200 · Pagaste: $ 1000\nQueda un saldo de $ 200.\nAv. Italia 1");

// Reseñas y link en el mensaje de entregado.
const rr = d.resumenResenas([{ estrellas: 5, fecha: "2026-11-02" }, { estrellas: 4, fecha: "2026-11-03" }, { _borrado: true, id: "x" }]);
assert.deepStrictEqual([rr.cantidad, rr.promedio, rr.por[0], rr.lista[0].estrellas], [2, 4.5, [5, 1], 4]);
assert.ok(d.mensajeDe({ mensajes: [] }, { ...vi, estado: 4 }, "Ana", pl, { resena: "https://t/#historial" }).endsWith("estrellas: https://t/#historial"));

// Excel: lo que se escribe se vuelve a leer igual.
const x = require("./excel.js");
(async () => {
  const filas = [["ID", "Nombre", "Precio"], ["1", 'Gato <"XL"> & ñ', 300], ["2", "", 0]];
  const leido = await x.leerXlsx(await x.crearXlsx(filas, { hoja: "Productos" }).arrayBuffer());
  assert.deepStrictEqual(leido, [["ID", "Nombre", "Precio"], ["1", 'Gato <"XL"> & ñ', 300], ["2", "", 0]]);
  // Cierre de caja para compartir: medios, lo más vendido, efectivo y diferencia.
  {
    const dbC = { medios: [{ id: "ef", nombre: "Efectivo" }, { id: "mp", nombre: "Mercado Pago" }], cajas: [], ventas: [
      { caja: "k1", moneda: "UYU", items: [{ id: "1", nombre: "Pikachu", precio: 400, cant: 2 }], pagos: [{ medio: "ef", monto: 800 }] },
      { caja: "k1", moneda: "UYU", items: [{ id: "2", nombre: "Llavero", precio: 100, cant: 3 }, { id: "descuento", nombre: "Descuento X", precio: -30, cant: 1 }], pagos: [{ medio: "mp", monto: 270 }] },
      { caja: "otra", moneda: "UYU", items: [{ id: "1", nombre: "Pikachu", precio: 400, cant: 9 }], pagos: [] }] };
    const caja = { id: "k1", abierta: "2026-11-28T17:00:00Z", cerrada: "2026-11-28T23:00:00Z", fondo: 1000, movimientos: [{ tipo: "retiro", monto: 300 }], contado: 1450 };
    const t = d.textoCierre(dbC, caja, (n) => "$ " + n, "Rodrigo");
    for (const x of ["*Ventas:* 2 · $ 1070", "• Efectivo: $ 800", "• Mercado Pago: $ 270", "• 3 × Llavero", "• 2 × Pikachu", "• Retiros: − $ 300", "• Tendría que haber: $ 1500", "*Diferencia:* faltan $ 50", "Vendió: Rodrigo"])
      assert.ok(t.includes(x), x + "\n" + t);
    assert.ok(!t.includes("Descuento X"));
  }
  // Respaldo a Excel: una hoja por colección con datos, listas en texto.
  {
    const h = d.respaldoAHojas({ medios: [{ id: "ef", nombre: "Efectivo" }], clientes: [],
      ventas: [{ numero: "1", items: [{ cant: 2, nombre: "Pika", precio: 400 }], pagos: [{ medio: "ef", monto: 800, fecha: "2026-11-28T10:00" }], sena: true }] });
    assert.deepStrictEqual(h.map((x) => x.hoja), ["Ventas", "Medios de pago"]);
    assert.deepStrictEqual(h[0].filas, [["numero", "items", "pagos", "sena"], ["1", "2 x Pika ($400)", "Efectivo $800 2026-11-28", "SI"]]);
    assert.deepStrictEqual(d.respaldoAHojas({ eventos: [{ nombre: "Feria", foto: "data:image/webp;base64," + "A".repeat(40000) }] })[0], { hoja: "Eventos", filas: [["nombre", "foto"], ["Feria", "(foto subida al panel)"]] });
  }
  // Visitas: contadores del servidor sumados por tipo; los productos con su nombre.
  {
    const v = d.resumenVisitas([{ dia: "2026-11-28", clave: "visitas", n: 3 }, { dia: "2026-11-29", clave: "visitas", n: 5 }, { dia: "2026-11-29", clave: "origen:instagram", n: 4 },
      { dia: "2026-11-28", clave: "origen:raro", n: 1 }, { dia: "2026-11-29", clave: "disp:cel", n: 6 }, { dia: "2026-11-29", clave: "prod:1", n: 2 }, { dia: "2026-11-28", clave: "prod:1", n: 1 }, { dia: "2026-11-28", clave: "prod:9", n: 1 }],
    [{ id: "1", nombre: "Charizard" }]);
    assert.deepStrictEqual([v.visitas, v.vistos, v.porDia, v.origen, v.disp], [8, 4, { "2026-11-28": 3, "2026-11-29": 5 }, { Instagram: 4, "Otros sitios": 1 }, { "Celular o tablet": 6 }]);
    assert.deepStrictEqual(v.productos, [{ id: "1", n: 3, nombre: "Charizard" }, { id: "9", n: 1, nombre: "Producto 9" }]);
  }
  // Stock bajo: solo con mínimo cargado y menos stock que el mínimo.
  assert.deepStrictEqual([{ minimo: 3, stock: 1 }, { minimo: 3, stock: 3 }, { minimo: 0, stock: 0 }, { minimo: 2 }, { minimo: 2, _borrado: true }].map(d.bajoMinimo), [true, false, false, true, false]);
  // V0.81: CSV de ventas (rango por día de Uruguay, celdas seguras para Excel) y origen de la venta.
assert.strictEqual(d.tipoVenta({ origen: "local", canal: "Instagram" }), "Instagram");
assert.strictEqual(d.tipoVenta({ origen: "web" }), "Tienda web");
assert.ok(d.enRango("2026-11-30T02:00:00Z", "2026-11-29", "2026-11-29")); // 23:00 del 29 en Montevideo
assert.ok(!d.enRango("2026-11-30T02:00:00Z", "2026-11-30", ""));
const csv = d.aCsv([["a", "=HYPERLINK(1)", 'di "x"; y', -5, 150]]);
assert.strictEqual(csv, "\ufeffa;'=HYPERLINK(1);\"di \"\"x\"\"; y\";-5;150");
const filasV = d.ventasAFilas({ clientes: [{ id: "c1", nombre: "Ana", whatsapp: "099" }], usuarios: [{ id: "u1", nombre: "Jhoan" }] },
  [{ numero: "7", fecha: "2026-11-30T15:00:00Z", origen: "local", canal: "WhatsApp", cliente: "c1", vendedor: "u1", moneda: "UYU", estado: 0, items: [{ nombre: "Gato", precio: 300, cant: 150 }], pagos: [{ monto: 1000 }] }]);
assert.deepStrictEqual(filasV[1].slice(3, 13), ["WhatsApp", "", "Ana", "099", "Jhoan", "150 x Gato", "UYU", 45000, 1000, 44000]);
// V0.82: comisiones venta por venta (el % que regía al vender) y CSV.
const dbc = { clientes: [{ id: "c1", nombre: "Ana" }], usuarios: [{ id: "j", nombre: "Jhoan", comision: 10, cuenta: "jhoan" }, { id: "a", nombre: "Admin", comision: 0 }],
  ventas: [{ numero: "1", estado: 4, fecha: "2026-11-10T15:00:00Z", vendedor: "j", cliente: "c1", moneda: "UYU", items: [{ precio: 1235, cant: 1 }], pagos: [] },
    { numero: "2", estado: 4, fecha: "2026-11-11T15:00:00Z", vendedor: "j", comision: 5, cliente: "c1", moneda: "UYU", items: [{ precio: 1000, cant: 2 }], pagos: [] },
    { numero: "3", estado: 4, fecha: "2026-12-01T15:00:00Z", vendedor: "j", cliente: "c1", moneda: "UYU", items: [{ precio: 999, cant: 1 }], pagos: [] },
    { numero: "4", estado: 4, fecha: "2026-11-12T15:00:00Z", vendedor: "a", cliente: "c1", moneda: "UYU", items: [{ precio: 500, cant: 1 }], pagos: [] }] };
const det = d.detalleComisiones(dbc, "2026-11", "j");
assert.deepStrictEqual(det.map((x) => [x.venta.numero, x.pct, x.comision]), [["1", 10, 124], ["2", 5, 100]]);
assert.strictEqual(d.comisiones(dbc, "2026-11").find((u) => u.id === "j").comision.UYU, 224); // mismo total que el detalle
assert.deepStrictEqual(d.comisionesAFilas(dbc, det)[1], ["1", "2026-11-10", "Jhoan", "Ana", "UYU", 1235, 10, 124]);
assert.strictEqual(d.detalleComisiones(dbc, "2026-11").length, 3);
// V2.05: solo comisiona la venta entregada; la que sigue en curso no cuenta en el total ni en el detalle.
dbc.ventas[1].estado = 3;
assert.deepStrictEqual(d.detalleComisiones(dbc, "2026-11", "j").map((x) => x.venta.numero), ["1"]);
assert.strictEqual(d.comisiones(dbc, "2026-11").find((u) => u.id === "j").comision.UYU, 124);
assert.strictEqual(d.comisiones(dbc, "2026-11").find((u) => u.id === "j").cantidad, 1);
// V0.83: resultados por evento (dos cajas con el mismo nombre = una feria de dos días; el descuento no cuenta como unidad).
const dbe = { medios: [], cajas: [{ id: "k1", abierta: "2026-11-14T17:00:00Z", evento: "Friki Fest", movimientos: [], fondo: 0 }, { id: "k2", abierta: "2026-11-15T17:00:00Z", evento: "friki fest ", movimientos: [], fondo: 0 },
  { id: "k3", abierta: "2026-11-20T17:00:00Z", evento: "", movimientos: [], fondo: 0 }],
  ventas: [{ caja: "k1", items: [{ id: "1", precio: 500, cant: 2 }, { id: "descuento", precio: -100, cant: 1 }], pagos: [] }, { caja: "k2", items: [{ id: "2", precio: 300, cant: 1 }], pagos: [] }, { caja: "k3", items: [{ id: "2", precio: 300, cant: 1 }], pagos: [] }] };
assert.deepStrictEqual(d.resultadosEventos(dbe).map((x) => [x.evento, x.dias, x.ventas, x.unidades, x.total]), [["Friki Fest", 2, 2, 3, 1200]]);
// V0.85: materiales por agotarse (con decimales: 0,5 kg de 1 kg mínimo).
assert.ok(d.bajoMinimo({ stock: 0.5, minimo: 1 }) && !d.bajoMinimo({ stock: 3, minimo: 2 }) && !d.bajoMinimo({ stock: 0, minimo: 0 }));
assert.strictEqual(d.datosEjemplo(cat).materiales.filter(d.bajoMinimo).length, 1);
console.log("admin: ok");
})();
// Reparto: entregado pasa a 4 y deshacer vuelve a 3; dirección y link de la ruta.
const vr = { numero: "9", estado: 3, entrega: "Envío por agencia · Av. Italia 1234", reparto: { cuenta: "jhoan", orden: 1, entregado: null } };
const ve = d.marcarEntrega(vr, true);
assert.ok(ve.estado === 4 && ve.reparto.entregado && vr.reparto.entregado === null);
assert.strictEqual(d.marcarEntrega(ve, false).estado, 3);
assert.strictEqual(d.marcarEntrega({ ...vr, estado: 1 }, false).estado, 1);
assert.strictEqual(d.dirReparto(vr, { zona: "Pocitos" }), "Av. Italia 1234");
assert.strictEqual(d.dirReparto({ entrega: "Retiro coordinado" }, { zona: "Pocitos" }), "Pocitos");
assert.strictEqual(d.rutaMaps(["Av. Italia 1234", "", "Salto, Uruguay"]), "https://www.google.com/maps/dir//Av.%20Italia%201234%2C%20Uruguay/Salto%2C%20Uruguay");
console.log("reparto ok");


// V1.18: borde blanco de las fotos viejas (foto de 300 × 500 centrada en 600 × 600 con 20 px de margen).
{
  const w = 600, h = 600, px = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 20; y < 580; y++) for (let x = 132; x < 468; x++) px.set([90, 60, 40], (y * w + x) * 4);
  assert.deepStrictEqual(d.cajaSinBorde(px, w, h), { x: 134, y: 22, w: 332, h: 556 });
  const llena = new Uint8ClampedArray(w * h * 4).fill(80);
  assert.strictEqual(d.cajaSinBorde(llena, w, h), null); // sin borde: no se toca
  assert.strictEqual(d.cajaSinBorde(new Uint8ClampedArray(w * h * 4).fill(255), w, h), null); // toda blanca
}
// Borrar: con ventas se descataloga (ventas borradas no cuentan); los ids de producto pueden venir como número.
const dbB = { ventas: [{ numero: "1", cliente: "c1", items: [{ id: 7, cant: 1 }] }, { _borrado: true, numero: "2", cliente: "c2" }] };
assert.ok(d.productoUsado(dbB, "7") && !d.productoUsado(dbB, "8"));
assert.ok(d.clienteUsado(dbB, "c1") && !d.clienteUsado(dbB, "c2"));
assert.ok(d.vivo({}) && !d.vivo({ descatalogado: "2026-12-01" }) && !d.vivo({ _borrado: true }));
assert.ok(!d.bajoMinimo({ descatalogado: "2026-12-01", minimo: 3, stock: 0 }));
assert.ok(d.proveedorUsado({ materiales: [{ proveedor: "Filamentos UY" }, { _borrado: true, proveedor: "Otro" }] }, "Filamentos UY"));
assert.ok(!d.proveedorUsado({ materiales: [{ _borrado: true, proveedor: "Otro" }] }, "Otro"));
assert.ok(d.materialUsado({ productos: [{ id: "1", ficha: { materiales: ["m1"] } }] }, "m1") && !d.materialUsado({ productos: [{ _borrado: true, ficha: { materiales: ["m2"] } }] }, "m2"));
console.log("borrar ok");
// Editar cantidades (V1.35): por renglón (el mismo producto en oferta y normal), no baja de lo cobrado, 0 saca, el descuento queda.
{
  const v = { items: [{ id: "1", precio: 80, cant: 1, oferta: true }, { id: "1", precio: 100, cant: 2 }, { id: "2", precio: 50, cant: 1 }, { id: "descuento", precio: -20, cant: 1 }], pagos: [{ monto: 150 }] };
  const r = d.editarCantidades(v, { 1: 3, 2: 0 });
  assert.deepStrictEqual(r.items.map((i) => [i.id, i.cant]), [["1", 1], ["1", 3], ["descuento", 1]]);
  assert.deepStrictEqual(r.despues.map((i) => i.cant), [1, 3, 0, 1]);
  assert.strictEqual(v.items[1].cant, 2); // no toca el pedido original
  assert.ok(d.editarCantidades(v, { 0: 0, 1: 1, 2: 0 }).error); // 100 - 20 < 150 cobrado
  assert.ok(d.editarCantidades(v, { 0: 0, 1: 0, 2: 0 }).error); // solo quedaría el descuento
}
// V1.66: venta (entregada en el momento) o pedido
assert.ok(d.esVenta({ origen: "feria" }) && d.esVenta({ origen: "local", entrega: "En el momento" }));
assert.ok(!d.esVenta({ origen: "local", entrega: "Retiro coordinado" }) && !d.esVenta({ origen: "web", entrega: "En el momento" }));
console.log("editar pedido ok");

// V1.63: eliminar pedidos.
assert.ok(d.pagoMpVivo({ pagos: [{ mp: "123", monto: 100 }] }) && !d.pagoMpVivo({ pagos: [{ mp: "123", monto: 100, devuelto: true }, { medio: "ef", monto: 50 }] }));
assert.deepStrictEqual(["local", "feria", "web", "distribuidor"].map((origen) => d.devuelveStock({ origen })), [true, true, false, false]);

// V1.69: Ayuda, buscador sin tildes y por tema.
{
  const a = require("./ayuda.js");
  assert.deepStrictEqual(a.buscarAyuda("eliminar MERCADO pago", "").map((x) => x.id), ["eliminar-venta"]);
  assert.strictEqual(a.buscarAyuda("senal", "Feria")[0].id, "sin-senal"); // sin tilde encuentra "señal"
  assert.strictEqual(a.buscarAyuda("", "Feria").length, a.AYUDA.filter((x) => x.t === "Feria").length);
  assert.strictEqual(a.buscarAyuda("xyzzy", "").length, 0);
  assert.ok(a.AYUDA.every((x) => a.AYUDA_TEMAS.includes(x.t)) && new Set(a.AYUDA.map((x) => x.id)).size === a.AYUDA.length);
  console.log("ayuda ok");
}
