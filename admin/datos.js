// Datos del panel de gestión y cálculos (sin DOM), compartidos por admin.js y admin/test.js.
// Sin apiUrl en config.js, todo vive en localStorage de este navegador (demo). Con apiUrl, en el servidor (api/).

const ESTADOS = ["Recibido", "A imprimir", "En impresión", "Listo para entregar", "Entregado"];
const CLAVE_DB = "aukan_admin_db";
// Día y mes con la hora de este equipo (Uruguay), no en UTC: una venta del 30 a las 22:00 es del 30.
const diaLocal = (d = new Date()) => d.toLocaleDateString("sv"); // "2026-11-27"
const hoy = () => diaLocal();
const mesDe = (fecha) => (fecha.length > 10 ? diaLocal(new Date(fecha)) : fecha).slice(0, 7); // fecha y hora ISO o "AAAA-MM-DD"

// Descatalogado: se borró pero tenía ventas, así que queda oculto con su historial (productos y clientes). Igual que el servidor.
const vivo = (x) => !x._borrado && !x.descatalogado;
const productoUsado = (db, id) => db.ventas.some((v) => !v._borrado && (v.items || []).some((i) => String(i.id) === String(id)));
const clienteUsado = (db, id) => db.ventas.some((v) => !v._borrado && v.cliente === id);
const materialUsado = (db, id) => db.productos.some((p) => !p._borrado && (p.ficha?.materiales || []).includes(id));
const proveedorUsado = (db, nombre) => (db.materiales || []).some((m) => !m._borrado && m.proveedor === nombre); // el material guarda el nombre
const DESCUENTO = "descuento"; // renglón de descuento (código) dentro de los items: el total ya lo resta; no es un producto
// Stock bajo: el producto tiene un mínimo (lo que querés tener hecho) y hay menos que eso.
const bajoMinimo = (p) => vivo(p) && p.minimo > 0 && (p.stock || 0) < p.minimo; // productos y materiales
const ORIGEN = { web: "Tienda web", local: "En persona", feria: "Feria" };
// De dónde vino el cliente (Instagram, WhatsApp…): si se anotó, manda sobre el tipo.
const tipoVenta = (v) => v.canal || ORIGEN[v.origen] || "En persona";
// V1.66: venta = se entregó en el momento (feria o "+ Nueva venta"); el resto (tienda web, "+ Nuevo pedido", lo cargado antes de V1.60) es pedido.
const esVenta = (v) => v.origen === "feria" || (v.origen === "local" && v.entrega === "En el momento");
const totalVenta = (v) => v.items.reduce((s, i) => s + i.precio * i.cant, 0);
const cobrado = (v) => v.pagos.reduce((s, p) => s + (p.devuelto ? 0 : p.monto), 0); // devuelto por Mercado Pago: no cuenta (igual que saldoDe del servidor)
// V1.63: eliminar un pedido. Con un pago de Mercado Pago sin devolver no se puede (la plata entró: primero se devuelve en Mercado Pago).
const pagoMpVivo = (v) => v.pagos.some((p) => p.mp && !p.devuelto);
// Las ventas del panel (en persona y feria) descontaron stock al guardarse: al eliminarlas, vuelve. Los pedidos de la tienda no lo tocaron.
const devuelveStock = (v) => v.origen === "local" || v.origen === "feria";
const saldo = (v) => Math.max(totalVenta(v) - cobrado(v), 0);
const suma = (lista, f) => lista.reduce((s, x) => s + f(x), 0);
const porMoneda = (lista, f, monedaDe = (x) => x.moneda) => {
  const r = { UYU: 0, USD: 0 };
  for (const x of lista) r[monedaDe(x)] += f(x);
  return r;
};

// Catálogo de la tienda (mismas columnas que la planilla), incluidos los ocultos.
function catalogoDesdeCsv(text) {
  const [head, ...rows] = parseCsv(text);
  const h = head.map((x) => x.trim().toLowerCase());
  const col = (r, k) => (r[h.indexOf(k)] || "").trim();
  return rows.map((r) => ({
    id: col(r, "id"), categoria: col(r, "categoria") || "Otros", subcategoria: col(r, "subcategoria"), nombre: col(r, "nombre"),
    precio: Number(col(r, "precio").replace(/[^\d]/g, "")) || 0, foto: col(r, "foto"),
    activo: !/^(no|false|0)$/i.test(col(r, "activo")), tamano: col(r, "tamano"), material: col(r, "material"), stock: 0,
  })).filter((p) => p.id && p.nombre);
}

// --- Costo, ganancia e inventario ---
// Ganancia como % sobre el costo: costo 100 con 50 % -> precio 150. Redondeo hacia arriba (10, 50, 100) para no bajar del %.
const precioConGanancia = (costo, pct, redondeo = 1) => Math.ceil(Math.round(costo * (1 + pct / 100)) / redondeo) * redondeo;
const gananciaPct = (p) => (p.costo > 0 && p.precio > 0 ? Math.round(((p.precio - p.costo) / p.costo) * 100) : null);
function inventario(productos) {
  const t = { unidades: 0, costo: 0, venta: 0, sinCosto: 0 };
  for (const p of productos) {
    const n = p.stock || 0;
    t.unidades += n; t.costo += n * (p.costo || 0); t.venta += n * (p.precio || 0);
    if (n && !p.costo) t.sinCosto++;
  }
  return t;
}
// Ganancia de lo vendido en pesos por producto. shortcut: usa el costo actual del producto, no el que tenía el día de la venta.
function margenes(ventas, productos) {
  const costoDe = new Map(productos.map((p) => [String(p.id), p.costo || 0])), m = new Map();
  for (const v of ventas) if (v.moneda === "UYU") for (const i of v.items) {
    if (i.id === DESCUENTO) continue;
    const x = m.get(i.id) || { id: i.id, nombre: i.nombre, cant: 0, vendido: 0, costo: 0, sinCosto: !costoDe.get(String(i.id)) };
    x.cant += i.cant; x.vendido += i.precio * i.cant; x.costo += (costoDe.get(String(i.id)) || 0) * i.cant;
    m.set(i.id, x);
  }
  const filas = [...m.values()].map((x) => ({ ...x, ganancia: x.sinCosto ? null : x.vendido - x.costo }));
  const conCosto = filas.filter((x) => !x.sinCosto);
  const total = { vendido: suma(conCosto, (x) => x.vendido), costo: suma(conCosto, (x) => x.costo), sinCosto: suma(filas.filter((x) => x.sinCosto), (x) => x.vendido) };
  total.ganancia = total.vendido - total.costo;
  return { filas: filas.sort((a, b) => (b.ganancia ?? -Infinity) - (a.ganancia ?? -Infinity)), total };
}

// Distribuidores: clientes con tarifa. c.dist = { desc: % sobre el precio de lista, escala: [{ desde: unidades del pedido, desc: % extra }] }.
// La misma cuenta está en api/src/index.js (pedidos del portal de distribuidores): si cambia acá, cambia allá.
const descCantidad = (dist, unidades) => Math.max(0, ...((dist && dist.escala) || []).filter((e) => e.desde > 0 && unidades >= e.desde).map((e) => +e.desc || 0));
const precioDistribuidor = (precio, dist, unidades) => Math.round(precio * (1 - ((dist && dist.desc) || 0) / 100) * (1 - descCantidad(dist, unidades) / 100));
// Próximo tramo de descuento por cantidad (para avisar "desde 50 unidades: 10 % más"), o null.
const proximoTramo = (dist, unidades) => ((dist && dist.escala) || []).filter((e) => e.desde > unidades && +e.desc > descCantidad(dist, unidades)).sort((a, b) => a.desde - b.desde)[0] || null;
const unidadesDe = (items) => suma(items.filter((i) => i.id !== DESCUENTO), (i) => i.cant);
function resumenDistribuidores(db, desde = "", hasta = "") {
  return db.clientes.filter((c) => c.dist && vivo(c)).map((c) => {
    const ventas = db.ventas.filter((v) => v.cliente === c.id && !v._borrado && enRango(v.fecha, desde, hasta));
    const m = margenes(ventas, db.productos).total;
    return { cliente: c, pedidos: ventas.length, unidades: suma(ventas, (v) => unidadesDe(v.items)), vendido: suma(ventas.filter((v) => v.moneda === "UYU"), totalVenta),
      ganancia: m.vendido ? m.ganancia : null, sinCosto: m.sinCosto > 0 };
  }).sort((a, b) => b.vendido - a.vendido || a.cliente.nombre.localeCompare(b.cliente.nombre));
}

// Reseñas de los clientes: promedio, cantidad por estrella (5 a 1) y la lista, más nuevas primero.
function resumenResenas(resenas) {
  const lista = resenas.filter((r) => !r._borrado && r.estrellas).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const por = [5, 4, 3, 2, 1].map((n) => [n, lista.filter((r) => r.estrellas === n).length]);
  return { lista, cantidad: lista.length, promedio: lista.length ? Math.round((suma(lista, (r) => r.estrellas) / lista.length) * 10) / 10 : 0, por };
}

// --- Excel de productos: exportar todo y volver a importarlo ---
const COLS_EXCEL = [["id", "ID"], ["nombre", "Nombre"], ["categoria", "Categoría"], ["subcategoria", "Subcategoría"], ["costo", "Costo"],
  ["ganancia", "Ganancia %"], ["precio", "Precio"], ["tamano", "Tamaño"], ["material", "Material"], ["activo", "Visible"]];
const productosAFilas = (productos) => [COLS_EXCEL.map((c) => c[1]), ...productos.map((p) => COLS_EXCEL.map(([k]) =>
  k === "activo" ? (p.activo ? "SI" : "NO") : k === "ganancia" ? gananciaPct(p) ?? "" : ["costo", "precio"].includes(k) ? p[k] || "" : p[k] || ""))];
// Planilla de stock: la columna "Nuevo stock" (resaltada) se llena a mano y al importarla pasa a ser el stock.
const COL_NUEVO_STOCK = 7;
const inventarioAFilas = (productos) => [["ID", "Nombre", "Categoría", "Subcategoría", "Costo", "Precio", "Stock actual", "Nuevo stock"],
  ...productos.map((p) => [p.id, p.nombre, p.categoria, p.subcategoria || "", p.costo || "", p.precio || "", p.stock || 0, ""])];
// "1.200", "$ 1.200,50" o 1200 -> número; "" -> null; texto que no es número -> NaN.
function numeroCelda(v) {
  if (typeof v === "number") return v;
  let t = String(v ?? "").trim().replace(/[^\d,.-]/g, "");
  if (!String(v ?? "").trim()) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return t ? Number(t) : NaN;
}
// Columnas por nombre (sin importar mayúsculas ni tildes); las que no están en la hoja no se tocan.
// Fila con ID conocido: actualiza ese producto. Sin ID o con uno nuevo: producto nuevo. Nunca borra.
// modo "precios" (Productos y precios) no toca el stock; modo "stock" (planilla de stock) solo toca el stock y no crea productos.
function filasAProductos(filas, productos, modo = "precios") {
  const nombres = { id: "id", nombre: "nombre", categoria: "categoria", subcategoria: "subcategoria", costo: "costo", "ganancia %": "ganancia", ganancia: "ganancia",
    precio: "precio", stock: "stock", "stock en sistema": "stock", "stock actual": "stock", contado: "contado", "nuevo stock": "contado", tamano: "tamano", material: "material", visible: "activo", activo: "activo" };
  const [cab = [], ...resto] = filas, col = {};
  cab.forEach((h, i) => { const k = nombres[normalizar(String(h)).trim()]; if (k && !(k in col)) col[k] = i; });
  if (modo === "precios") { delete col.stock; delete col.contado; }
  else for (const k of Object.keys(col)) if (!["id", "stock", "contado"].includes(k)) delete col[k];
  if (modo === "stock" && !("id" in col && ("stock" in col || "contado" in col))) return { cambios: [], nuevos: [], errores: ["La hoja tiene que tener las columnas ID y Nuevo stock."], iguales: 0 };
  if (!("id" in col) && !("nombre" in col)) return { cambios: [], nuevos: [], errores: ["La hoja no tiene columna ID ni Nombre."], iguales: 0 };
  const porId = new Map(productos.filter((p) => !p._borrado).map((p) => [String(p.id), p]));
  let proximo = Math.max(0, ...productos.map((p) => +p.id || 0)) + 1;
  const cambios = [], nuevos = [], errores = [];
  let iguales = 0;
  resto.forEach((r, i) => {
    const fila = i + 2, celda = (k) => (k in col ? r[col[k]] : undefined), texto = (k) => String(celda(k) ?? "").trim();
    if (!r.some((x) => String(x ?? "").trim())) return;
    const id = texto("id"), actual = id && porId.get(id), d = {};
    if (id && !/^[\w.-]{1,60}$/.test(id)) return errores.push(`Fila ${fila}: el ID "${id}" no sirve (solo letras, números, - y _).`);
    for (const k of ["nombre", "categoria", "subcategoria", "tamano", "material"]) if (k in col) d[k] = texto(k).slice(0, k === "nombre" ? 80 : 40);
    for (const k of ["costo", "precio", "stock", "contado", "ganancia"]) {
      if (!(k in col)) continue;
      const n = numeroCelda(celda(k));
      if (Number.isNaN(n) || n < 0) return errores.push(`Fila ${fila}: "${celda(k)}" no es un número válido en ${{ costo: "Costo", precio: "Precio", stock: "Stock", contado: "Nuevo stock", ganancia: "Ganancia %" }[k]}.`);
      d[k] = n;
    }
    if (errores.length && errores[errores.length - 1].startsWith(`Fila ${fila}:`)) return;
    if ("activo" in col && texto("activo")) d.activo = !/^(no|false|falso|0|oculto)$/i.test(texto("activo"));
    // Precio vacío con costo y ganancia: se calcula. Nuevo stock (planilla de stock) reemplaza al stock.
    if (d.precio == null && d.ganancia != null && (d.costo ?? actual?.costo) > 0) d.precio = precioConGanancia(d.costo ?? actual.costo, d.ganancia);
    // Nuevo stock manda; si está vacío vale lo que se haya cambiado en Stock actual. Vacíos los dos: el stock no se toca.
    if (d.contado != null) d.stock = d.contado;
    if (d.stock == null) delete d.stock;
    delete d.ganancia; delete d.contado;
    for (const k of ["costo", "precio", "stock"]) if (k in d) d[k] = Math.round(d[k] || 0);
    if (actual) {
      const cambia = Object.keys(d).filter((k) => (d[k] ?? "") !== (k === "activo" ? !!actual.activo : actual[k] ?? (["costo", "precio", "stock"].includes(k) ? 0 : "")));
      if (!cambia.length) return iguales++;
      if ("nombre" in d && !d.nombre) return errores.push(`Fila ${fila}: falta el nombre.`);
      if ("categoria" in d && !d.categoria) return errores.push(`Fila ${fila}: falta la categoría.`);
      cambios.push({ producto: actual, datos: Object.fromEntries(cambia.map((k) => [k, d[k]])) });
    } else {
      if (modo === "stock") return d.stock == null ? undefined : errores.push(`Fila ${fila}: no hay ningún producto con el ID "${id}".`);
      if (!d.nombre || !d.categoria) return errores.push(`Fila ${fila}: un producto nuevo necesita nombre y categoría.`);
      const nuevoId = id || String(proximo++);
      if (nuevos.some((p) => p.id === nuevoId)) return errores.push(`Fila ${fila}: el ID ${nuevoId} está repetido.`);
      nuevos.push({ id: nuevoId, nombre: d.nombre, categoria: d.categoria, subcategoria: d.subcategoria || "", tamano: d.tamano || "", material: d.material || "",
        costo: d.costo || 0, precio: d.precio || 0, stock: d.stock || 0, activo: d.activo ?? true, foto: "" });
    }
  });
  return { cambios, nuevos, errores, iguales };
}

// Resumen de un mes ("AAAA-MM"): vendido, cobrado y gastado por moneda.
const diaDe = (fecha) => (fecha.length > 10 ? diaLocal(new Date(fecha)) : fecha);
const resumenMes = (db, mes) => resumenRango(db, mes + "-01", mes + "-31");
// Período de días "AAAA-MM-DD", los dos incluidos.
function resumenRango(db, desde, hasta) {
  const en = (f) => { const d = diaDe(f); return d >= desde && d <= hasta; };
  const ventas = db.ventas.filter((v) => en(v.fecha));
  const pagos = db.ventas.flatMap((v) => v.pagos.filter((p) => en(p.fecha)).map((p) => ({ ...p, moneda: v.moneda })));
  const gastos = db.gastos.filter((g) => en(g.fecha));
  const vendido = porMoneda(ventas, totalVenta), cobrados = porMoneda(pagos, (p) => p.monto), gastado = porMoneda(gastos, (g) => g.monto);
  return { ventas, pagos, gastos, vendido, cobrado: cobrados, gastado,
    resultado: { UYU: cobrados.UYU - gastado.UYU, USD: cobrados.USD - gastado.USD } };
}

// Total en pesos de cada día (o mes, con largo 7) del período, incluidos los que no tuvieron ventas.
function serieVentas(ventas, desde, hasta, largo = 10) {
  const serie = new Map();
  for (let d = new Date(desde + "T12:00"); diaLocal(d) <= hasta; d.setDate(d.getDate() + 1)) serie.set(diaLocal(d).slice(0, largo), 0);
  for (const v of ventas) if (v.moneda === "UYU") { const k = diaDe(v.fecha).slice(0, largo); if (serie.has(k)) serie.set(k, serie.get(k) + totalVenta(v)); }
  return [...serie];
}
// Productos más vendidos por cantidad (todas las monedas); el importe es solo en pesos.
function masVendidos(ventas, n = 10) {
  const m = new Map();
  for (const v of ventas) for (const i of v.items) {
    if (i.id === DESCUENTO) continue;
    const x = m.get(i.id) || { id: i.id, nombre: String(i.nombre).replace(/ \(oferta\)$/, ""), cant: 0, pesos: 0 };
    x.cant += i.cant; if (v.moneda === "UYU") x.pesos += i.precio * i.cant;
    m.set(i.id, x);
  }
  return [...m.values()].sort((a, b) => b.cant - a.cant || b.pesos - a.pesos).slice(0, n);
}

// V2.05: solo comisiona la venta finalizada (Entregado); la que sigue en curso entra cuando se entrega.
const comisiona = (v, mes) => v.vendedor && v.estado === ESTADOS.length - 1 && mesDe(v.fecha) === mes;
// Comisión: % sobre lo vendido en el mes por cada vendedor, con el % guardado en cada venta (los pedidos de la tienda no tienen vendedor).
function comisiones(db, mes) {
  return db.usuarios.map((u) => {
    const ventas = db.ventas.filter((v) => v.vendedor === u.id && comisiona(v, mes));
    const comision = porMoneda(ventas, (v) => Math.round(totalVenta(v) * (v.comision ?? u.comision) / 100)); // el % que regía al vender; redondeo por venta, igual que el detalle
    return { ...u, porcentaje: u.comision, cantidad: ventas.length, vendido: porMoneda(ventas, totalVenta),
      comision: { UYU: Math.round(comision.UYU), USD: Math.round(comision.USD) } };
  });
}

// Puente de la demo: los pedidos que la tienda guardó en este navegador entran como ventas web.
// shortcut: solo ve pedidos de este navegador; con la base de datos llegan todos desde el servidor.
function importarPedidosWeb(db, pedidos) {
  const ya = new Set(db.ventas.map((v) => String(v.numero)));
  const nuevos = pedidos.filter((p) => p?.numero && Array.isArray(p.items) && p.items.length && !ya.has(String(p.numero)));
  for (const p of nuevos.reverse()) { // del más viejo al más nuevo, para que el más nuevo quede primero
    const c = p.cliente || {}, tel = String(c.whatsapp || "").replace(/\D/g, "");
    let cli = tel && db.clientes.find((x) => String(x.whatsapp).replace(/\D/g, "") === tel);
    if (!cli) {
      cli = { id: "c" + String(p.numero).toLowerCase(), nombre: String(c.nombre || "Cliente de la tienda").slice(0, 80),
        whatsapp: String(c.whatsapp || "").slice(0, 20), email: String(c.email || "").slice(0, 120), zona: String(p.direccion || "").slice(0, 80) };
      db.clientes.push(cli);
    }
    db.ventas.unshift({ numero: String(p.numero), fecha: p.fecha || new Date().toISOString(), origen: "web", cliente: cli.id, vendedor: "",
      moneda: "UYU", pagos: [], estado: 0, sena: p.sena !== false, entrega: String(p.entrega || "Retiro coordinado"), nota: "",
      items: p.items.map((i) => ({ id: String(i.id), nombre: String(i.nombre).slice(0, 120), precio: Math.max(Math.round(+i.precio || 0), 0), cant: Math.min(Math.max(Math.round(+i.cant || 1), 1), 99) })) });
  }
  return nuevos.length;
}

function nuevoNumero(db) { db.ultimo = (db.ultimo || 0) + 1; return db.ultimo; }

function registrarPago(v, monto, medio, fecha = new Date().toISOString()) {
  const m = Math.round(Number(monto));
  if (!(m > 0) || m > saldo(v)) throw new Error("monto");
  v.pagos.push({ fecha, medio, monto: m });
  if (v.estado === 0) v.estado = 1; // con la seña (o el pago) pasa a "A imprimir" (V1.38: no todo lo que llega se imprime en el momento)
}

// V2.03: llevar una venta a otro día ("AAAA-MM-DD"), con la misma hora. Los pagos anotados ese mismo día van con ella
// (una venta cargada tarde se cobró el día de la venta); los de Mercado Pago no, su fecha es la real del cobro.
function conDia(iso, dia) {
  const d = new Date(iso), [a, m, n] = dia.split("-").map(Number);
  d.setFullYear(a, m - 1, n);
  return d.toISOString();
}
function cambiarFecha(v, dia) {
  const antes = diaLocal(new Date(v.fecha));
  if (dia === antes) return;
  for (const p of v.pagos) if (!p.mp && diaLocal(new Date(p.fecha)) === antes) p.fecha = conDia(p.fecha, dia);
  v.fecha = conDia(v.fecha, dia);
}

// Datos de ejemplo, con fechas relativas a hoy para que la muestra siempre se vea al día.
function datosEjemplo(catalogo, ahora = Date.now()) {
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const elegir = (l) => l[Math.floor(azar() * l.length)];
  const dias = (d) => new Date(ahora - d * 864e5 - Math.floor(azar() * 8) * 36e5).toISOString();
  const productos = catalogo.map((p) => ({ ...p, stock: azar() < 0.2 ? 1 + Math.floor(azar() * 4) : 0, costo: p.costo || Math.round((p.precio || 0) * 0.4) })); // costo de ejemplo: 40 % del precio
  const conPrecio = productos.filter((p) => p.precio > 0);
  const clientes = [
    ["Camila Rodríguez", "099 412 335", "Pocitos, Montevideo"], ["Martín Silva", "098 220 914", "Cordón, Montevideo"],
    ["Lucía Pereira", "091 773 020", "Ciudad de la Costa"], ["Diego Méndez", "094 118 562", "Malvín, Montevideo"],
    ["Sofía Fernández", "099 905 447", "Las Piedras"], ["Joaquín Castro", "092 361 208", "Paysandú"],
    ["Valentina López", "097 540 119", "Punta Carretas, Montevideo"], ["Mateo González", "095 287 643", "Maldonado"],
    ["Florencia Díaz", "093 664 870", "Prado, Montevideo"], ["Agustín Suárez", "096 812 455", "Colonia"],
  ].map(([nombre, whatsapp, zona], i) => ({ id: "c" + (i + 1), nombre, whatsapp, email: "", zona }));
  const usuarios = [
    { id: "u1", nombre: "Administrador", rol: "Administrador", comision: 0 },
    { id: "u2", nombre: "Romina", rol: "Vendedor", comision: 10 },
    { id: "u3", nombre: "Federico", rol: "Vendedor", comision: 10 },
  ];
  const medios = [
    { id: "m1", nombre: "Efectivo", detalle: "" }, { id: "m2", nombre: "Transferencia BROU", detalle: "Caja de ahorro en pesos" },
    { id: "m3", nombre: "Mercado Pago", detalle: "Link o QR de la tienda" }, { id: "m4", nombre: "Tarjeta (POS)", detalle: "" },
  ];
  const db = { version: 1, ultimo: 1040, productos, clientes, usuarios, medios, ventas: [], gastos: [], cajas: [],
    materiales: [{ id: "m1", tipo: "Filamento", nombre: "PLA negro", material: "PLA", color: "Negro", proveedor: "Filamentos UY", costo: 900, unidad: "kg", stock: 3, minimo: 2 },
      { id: "m2", tipo: "Filamento", nombre: "PETG transparente", material: "PETG", color: "Transparente", proveedor: "Impresoras 3D Montevideo", costo: 1100, unidad: "kg", stock: 0.5, minimo: 1 },
      { id: "m3", tipo: "Otro insumo", nombre: "Pegamento instantáneo", material: "", color: "", proveedor: "Ferretería", costo: 120, unidad: "unidad", stock: 4, minimo: 2 }],
    tareas: [{ id: "t1", titulo: "Imprimir 3 llaveros de Pikachu", tipo: "Impresión", detalle: "Amarillos, para el sábado", para: "", creadaPor: "Romina", creada: new Date(ahora - 3600_000).toISOString(), hecha: null },
      { id: "t2", titulo: "Mandarle el modelo del dragón a Sofía", tipo: "Enviar modelo", detalle: "Foto del avance por WhatsApp", para: "", creadaPor: "Federico", creada: new Date(ahora - 86400_000).toISOString(), hecha: null }] };
  for (let i = 0; i < 34; i++) {
    const d = Math.floor(i * 1.9 + azar() * 2), web = azar() < 0.55, fecha = dias(d);
    const items = Array.from({ length: 1 + Math.floor(azar() * 3) }, () => { const p = elegir(conPrecio); return { id: p.id, nombre: p.nombre, precio: p.precio, cant: 1 + Math.floor(azar() * 2) }; });
    const usd = !web && azar() < 0.12;
    if (usd) for (const it of items) it.precio = Math.max(5, Math.round(it.precio / 42));
    const v = { numero: 0, fecha, origen: web ? "web" : "local", cliente: elegir(clientes).id,
      vendedor: web ? "" : elegir(["u2", "u3", "u1"]), moneda: usd ? "USD" : "UYU", items, pagos: [], estado: 0, sena: true,
      entrega: web ? elegir(["Retiro coordinado", "Envío por agencia"]) : "En la feria", nota: "" };
    const total = totalVenta(v);
    // Las más viejas ya se entregaron y pagaron; las nuevas van avanzando.
    const estado = d > 24 ? 4 : d > 14 ? elegir([3, 4]) : d > 5 ? elegir([1, 2, 3]) : elegir([0, 1, 2]);
    if (estado >= 1) registrarPago(v, web ? Math.ceil(total / 2) : total, web ? "m3" : elegir(["m1", "m2", "m4"]), fecha);
    if (estado === 4 && saldo(v) && azar() < 0.8) registrarPago(v, saldo(v), elegir(["m1", "m2"]), dias(Math.max(d - 3, 0)));
    v.estado = estado;
    v.comision = usuarios.find((u) => u.id === v.vendedor)?.comision ?? 0;
    db.ventas.push(v);
  }
  // Un distribuidor de ejemplo con dos pedidos al precio de su tarifa.
  const dist = { id: "c11", nombre: "Juguetería El Trompo", whatsapp: "099 300 200", email: "", zona: "Centro, Montevideo", dist: { desc: 25, escala: [{ desde: 20, desc: 5 }, { desde: 50, desc: 10 }] } };
  clientes.push(dist);
  for (const [d, cant, estado] of [[4, 24, 2], [18, 12, 4]]) {
    const items = conPrecio.slice(0, 2).map((p) => ({ id: p.id, nombre: p.nombre, precio: precioDistribuidor(p.precio, dist.dist, cant * 2), cant }));
    const v = { numero: 0, fecha: new Date(ahora - d * 864e5).toISOString(), origen: "local", canal: "Distribuidor", cliente: dist.id, vendedor: "u1", moneda: "UYU",
      items, pagos: [], estado, sena: false, entrega: "Retiro coordinado", nota: "", comision: 0 };
    if (estado === 4) registrarPago(v, totalVenta(v), "m2", v.fecha);
    db.ventas.push(v);
  }
  const gastos = [["Filamento PLA", 2400], ["Hilo para crochet", 1350], ["Luz", 1900], ["Envíos", 620], ["Stand en feria", 1500], ["Filamento PETG", 1800]];
  for (const back of [0, 30]) gastos.forEach(([concepto, monto], i) => db.gastos.push({ id: "g" + back + i, concepto, monto, moneda: "UYU", fecha: diaLocal(new Date(dias(back + i * 4))) }));
  db.gastos.push({ id: "gusd", concepto: "Repuestos impresora", monto: 38, moneda: "USD", fecha: diaLocal(new Date(dias(9))) });
  db.ventas.sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const v of db.ventas) v.numero = nuevoNumero(db); // números en orden de fecha
  db.ventas.reverse(); // la más nueva primero
  return db;
}

// --- Modo feria: caja ---
// Caja: { id, abierta, cerrada, fondo, vendedor, movimientos: [{ fecha, tipo: "retiro" | "ingreso", monto, nota }], contado }.
// Las ventas de la feria guardan caja: <id>. En pesos; el efectivo es el medio que se llama "Efectivo".
const esEfectivo = (db, medioId) => /efectivo/i.test(db.medios.find((m) => m.id === medioId)?.nombre || "");
function resumenCaja(db, caja) {
  const ventas = db.ventas.filter((v) => v.caja === caja.id);
  const porMedio = {};
  let efectivo = 0;
  for (const v of ventas) for (const p of v.pagos) {
    porMedio[p.medio] = (porMedio[p.medio] || 0) + p.monto;
    if (esEfectivo(db, p.medio)) efectivo += p.monto;
  }
  const mov = (t) => suma(caja.movimientos.filter((m) => m.tipo === t), (m) => m.monto);
  const esperado = caja.fondo + efectivo + mov("ingreso") - mov("retiro");
  return { ventas, total: suma(ventas, totalVenta), porMedio, efectivo, retiros: mov("retiro"), ingresos: mov("ingreso"), esperado,
    diferencia: caja.contado == null ? null : caja.contado - esperado };
}
const cajaAbierta = (db) => db.cajas.find((c) => !c.cerrada) || null;
// Respaldo de la base -> hojas de Excel (una por colección). Las listas (productos de la venta, pagos, movimientos) quedan en texto.
const HOJAS_RESPALDO = { ventas: "Ventas", clientes: "Clientes", productos: "Productos", gastos: "Gastos", cajas: "Cajas", medios: "Medios de pago",
  usuarios: "Usuarios", cupones: "Códigos de descuento", avisos: "Avisos de stock", resenas: "Reseñas", mensajes: "Mensajes", tareas: "Tareas", materiales: "Materiales", eventos: "Eventos" };
function respaldoAHojas(datos) {
  const medio = (id) => (datos.medios || []).find((m) => m.id === id)?.nombre || id;
  const cliente = (id) => { const c = (datos.clientes || []).find((x) => x.id === id); return c ? `${c.nombre}${c.whatsapp ? " · " + c.whatsapp : ""}` : id; };
  const vendedor = (id) => (datos.usuarios || []).find((u) => u.id === id)?.nombre || id;
  const texto = (k, v) => {
    if (v == null) return "";
    if (k === "cliente" && typeof v === "string") return cliente(v);
    if (k === "vendedor" && typeof v === "string") return vendedor(v);
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.startsWith("data:")) return "(foto subida al panel)"; // Excel corta las celdas en 32.767 letras
    if (k === "masFotos" && Array.isArray(v)) return v.map((f) => (String(f).startsWith("data:") ? "(foto subida al panel)" : f)).join(" | ");
    if (typeof v === "boolean") return v ? "SI" : "NO";
    if (!Array.isArray(v)) return typeof v === "object" ? JSON.stringify(v) : String(v);
    if (k === "items") return v.map((i) => `${i.cant} x ${i.nombre} ($${i.precio})`).join("; ");
    if (k === "pagos") return v.map((x) => `${medio(x.medio)} $${x.monto}${x.mp ? " (MP " + x.mp + ")" : ""} ${String(x.fecha || "").slice(0, 10)}`.trim()).join("; ");
    if (k === "movimientos") return v.map((x) => `${x.tipo} $${x.monto}${x.nota ? " " + x.nota : ""}`).join("; ");
    return JSON.stringify(v);
  };
  return Object.keys(HOJAS_RESPALDO).filter((c) => datos[c]?.length).map((c) => {
    const claves = [...new Set(datos[c].flatMap(Object.keys))];
    return { hoja: HOJAS_RESPALDO[c], filas: [claves, ...datos[c].map((d) => claves.map((k) => texto(k, d[k])))] };
  });
}
// CSV para Excel: separador ";" y BOM, así Excel en español lo abre en columnas. Un texto que empieza con = + - @
// se anota con ' delante: el nombre de un cliente de la tienda no puede convertirse en fórmula al abrirlo.
const celdaCsv = (x) => {
  if (typeof x === "number") return String(x);
  const t = /^[=+\-@\t\r]/.test(String(x ?? "")) ? "'" + x : String(x ?? "");
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const aCsv = (filas) => "\ufeff" + filas.map((f) => f.map(celdaCsv).join(";")).join("\r\n");
// Rango por día de Uruguay, los dos extremos incluidos; vacío = sin límite.
const enRango = (fecha, desde, hasta) => { const d = diaLocal(new Date(fecha)); return (!desde || d >= desde) && (!hasta || d <= hasta); };
function ventasAFilas(db, ventas) {
  const cli = (id) => db.clientes.find((c) => c.id === id) || {};
  return [["Número", "Fecha", "Hora", "Origen", "Evento", "Cliente", "WhatsApp", "Vendedor", "Productos", "Moneda", "Total", "Cobrado", "Saldo", "Estado", "Entrega", "Nota"],
    ...ventas.map((v) => {
      const f = new Date(v.fecha);
      return [v.numero, diaLocal(f), f.toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit", hour12: false }), tipoVenta(v), v.evento || "", cli(v.cliente).nombre || "", cli(v.cliente).whatsapp || "",
        db.usuarios.find((u) => u.id === v.vendedor)?.nombre || "", v.items.map((i) => `${i.cant} x ${i.nombre}`).join(", "), v.moneda,
        totalVenta(v), cobrado(v), saldo(v), ESTADOS[v.estado] || "", v.entrega || "", v.nota || ""];
    })];
}
// Comisiones venta por venta del mes (de un vendedor o de todos): el % es el que regía al vender.
function detalleComisiones(db, mes, uid = "") {
  return db.ventas.filter((v) => comisiona(v, mes) && (!uid || v.vendedor === uid)).map((v) => {
    const u = db.usuarios.find((x) => x.id === v.vendedor), pct = v.comision ?? u?.comision ?? 0, total = totalVenta(v);
    return { venta: v, vendedor: u?.nombre || "", total, pct, comision: Math.round((total * pct) / 100) };
  });
}
function comisionesAFilas(db, filas) {
  const cli = (id) => db.clientes.find((c) => c.id === id)?.nombre || "";
  return [["Número", "Fecha", "Vendedor", "Cliente", "Moneda", "Total de la venta", "Comisión %", "Comisión"],
    ...filas.map((x) => [x.venta.numero, diaLocal(new Date(x.venta.fecha)), x.vendedor, cli(x.venta.cliente), x.venta.moneda, x.total, x.pct, x.comision])];
}
// Novedades a clientes: quiénes las reciben por cada canal (sin los que se dieron de baja).
const activosPor = (suscriptores, canal) => suscriptores.filter((s) => !s._borrado && !s.baja && (s.canales || []).includes(canal) && (canal !== "whatsapp" || s.whatsapp) && (canal !== "correo" || s.email));
// Textos de ejemplo por tipo de novedad: {nombre} se reemplaza por el nombre de cada cliente al mandar por WhatsApp.
const PLANTILLAS_NOVEDAD = {
  "Feria o evento": ["¡Nos vemos en la feria!", "Hola {nombre}! Este fin de semana vamos a estar en [lugar] con figuras nuevas. ¡Te esperamos!"],
  "Descuento o promoción": ["Descuento para vos", "Hola {nombre}! Esta semana tenés [10 %] de descuento con el código [CODIGO] en la tienda."],
  "Producto nuevo": ["Llegó algo nuevo", "Hola {nombre}! Sumamos [producto] al catálogo. Miralo en la tienda."],
  Otro: ["", ""],
};
const conNombre = (texto, nombre) => texto.replace(/\{nombre\}/g, String(nombre || "").split(" ")[0]).replace(/Hola !/g, "Hola!");
// Resultados por evento: junta las cajas abiertas con el mismo nombre (una feria de dos días = dos cajas), del más nuevo al más viejo.
function resultadosEventos(db) {
  const m = new Map();
  for (const c of db.cajas) {
    const nombre = (c.evento || "").trim();
    if (!nombre) continue;
    const r = resumenCaja(db, c), k = normalizar(nombre);
    const x = m.get(k) || { evento: nombre, desde: c.abierta, dias: new Set(), ventas: 0, unidades: 0, total: 0 };
    x.dias.add(diaLocal(new Date(c.abierta))); x.ventas += r.ventas.length; x.total += r.total;
    x.unidades += suma(r.ventas, (v) => suma(v.items.filter((i) => i.id !== DESCUENTO), (i) => i.cant));
    if (c.abierta < x.desde) x.desde = c.abierta;
    m.set(k, x);
  }
  return [...m.values()].map((x) => ({ ...x, dias: x.dias.size })).sort((a, b) => b.desde.localeCompare(a.desde));
}
// Cierre de caja para compartir por WhatsApp o imprimir: ventas por medio de pago, lo más vendido y la diferencia de caja.
function cierreCaja(db, caja) {
  const r = resumenCaja(db, caja);
  const porMedio = Object.entries(r.porMedio).map(([id, n]) => [db.medios.find((m) => m.id === id)?.nombre || "Otro", n]).sort((a, b) => b[1] - a[1]);
  return { ...r, porMedio, top: masVendidos(r.ventas, 5) };
}
function textoCierre(db, caja, plata, vendedor = "") {
  const c = cierreCaja(db, caja), hora = (iso) => new Date(iso).toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const dia = new Date(caja.abierta).toLocaleDateString("es-UY", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const dif = c.diferencia;
  return [
    `*Cierre de caja · Aukan3D*${caja.evento ? " · " + caja.evento : ""}`,
    `${dia[0].toUpperCase() + dia.slice(1)} · ${hora(caja.abierta)}${caja.cerrada ? " a " + hora(caja.cerrada) : " (abierta)"}${vendedor ? " · Vendió: " + vendedor : ""}`,
    "",
    `*Ventas:* ${c.ventas.length} · ${plata(c.total)}`,
    ...(c.porMedio.length ? ["*Por medio de pago:*", ...c.porMedio.map(([m, n]) => `• ${m}: ${plata(n)}`)] : []),
    ...(c.top.length ? ["*Lo más vendido:*", ...c.top.map((x) => `• ${x.cant} × ${x.nombre}`)] : []),
    "",
    "*Efectivo:*",
    `• Inicial: ${plata(caja.fondo)}`,
    `• Cobrado en efectivo: ${plata(c.efectivo)}`,
    ...(c.ingresos ? [`• Ingresos: ${plata(c.ingresos)}`] : []),
    ...(c.retiros ? [`• Retiros: − ${plata(c.retiros)}`] : []),
    `• Tendría que haber: ${plata(c.esperado)}`,
    ...(caja.contado == null ? [] : [`• Contado: ${plata(caja.contado)}`, `*Diferencia:* ${dif === 0 ? "cerró justa" : dif < 0 ? "faltan " + plata(-dif) : "sobran " + plata(dif)}`]),
  ].join("\n");
}

// --- Sincronización con el servidor (api/) ---
// Visitas de la tienda (filas { dia, clave, n } de /api/admin/visitas): totales, por día, de dónde llegan, dispositivo y productos más vistos.
const NOMBRE_ORIGEN_VISITA = { directo: "Directo (escribió la dirección o un favorito)", instagram: "Instagram", facebook: "Facebook", whatsapp: "WhatsApp", google: "Google", tiktok: "TikTok", mercadolibre: "Mercado Libre", otro: "Otros sitios" };
function resumenVisitas(filas, productos = []) {
  const r = { visitas: 0, vistos: 0, porDia: {}, origen: {}, disp: {}, productos: [] }, prod = {};
  for (const { dia, clave, n } of filas) {
    if (clave === "visitas") { r.visitas += n; r.porDia[dia] = (r.porDia[dia] || 0) + n; }
    else if (clave.startsWith("origen:")) { const k = NOMBRE_ORIGEN_VISITA[clave.slice(7)] || "Otros sitios"; r.origen[k] = (r.origen[k] || 0) + n; }
    else if (clave.startsWith("disp:")) { const k = clave === "disp:cel" ? "Celular o tablet" : "Computadora"; r.disp[k] = (r.disp[k] || 0) + n; }
    else if (clave.startsWith("prod:")) { prod[clave.slice(5)] = (prod[clave.slice(5)] || 0) + n; r.vistos += n; }
  }
  r.productos = Object.entries(prod).sort((a, b) => b[1] - a[1]).slice(0, 15)
    .map(([id, n]) => ({ id, n, nombre: productos.find((p) => String(p.id) === id)?.nombre || `Producto ${id}` }));
  return r;
}
const COLECCIONES = ["productos", "clientes", "ventas", "gastos", "medios", "usuarios", "cajas", "mensajes", "resenas", "cupones", "avisos", "tareas", "materiales", "suscriptores", "novedades", "eventos", "proveedores"];
const idDoc = (col, d) => String(col === "ventas" ? d.numero : d.id);
const dbVacia = () => ({ version: 1, ultimo: 0, ...Object.fromEntries(COLECCIONES.map((c) => [c, []])) });
// Lo cambiado desde el último envío. enviado: Map "col id" -> JSON tal como lo tiene el servidor.
function cambiosDb(db, enviado) {
  const set = [], del = [], vistos = new Set();
  for (const col of COLECCIONES) for (const d of db[col] || []) {
    const id = idDoc(col, d), k = col + " " + id, t = JSON.stringify(d);
    vistos.add(k);
    if (enviado.get(k) !== t) set.push({ col, id, data: d, t });
  }
  for (const k of enviado.keys()) if (!vistos.has(k)) { const [col, id] = k.split(" "); del.push({ col, id }); }
  return { set, del };
}
function marcarEnviado(enviado, { set, del }) {
  for (const x of set) enviado.set(x.col + " " + x.id, x.t);
  for (const x of del) enviado.delete(x.col + " " + x.id);
}
// Lo que llega del servidor (otro dispositivo o la tienda) reemplaza por id; lo borrado se quita.
// Lo que este navegador cambió y todavía no mandó se respeta. Devuelve cuántos pedidos web nuevos llegaron.
function aplicarServidor(db, r, enviado) {
  let web = 0;
  for (const col of COLECCIONES) for (const d of r[col] || []) {
    const id = idDoc(col, d), k = col + " " + id, lista = (db[col] ||= []);
    const i = lista.findIndex((x) => idDoc(col, x) === id);
    if (i >= 0 && JSON.stringify(lista[i]) !== enviado.get(k)) continue; // cambio local sin mandar
    if (d._borrado) { if (i >= 0) lista.splice(i, 1); enviado.delete(k); continue; }
    if (i >= 0) lista[i] = d; else { lista.push(d); if (col === "ventas" && d.origen === "web") web++; }
    enviado.set(k, JSON.stringify(d));
  }
  db.ventas.sort((a, b) => b.fecha.localeCompare(a.fecha));
  return web;
}

// Mensajes de WhatsApp al cambiar el estado (pantalla Mensajes). Si no se editaron, valen estos.
// Los datos van como {clave} en el texto; en la pantalla se ven como etiquetas con su nombre.
const DATOS_MENSAJE = [["nombre", "Nombre del cliente"], ["items", "Lo que pidió"], ["entrega", "Entrega"], ["total", "Total"], ["pagado", "Lo que pagó"],
  ["saldo", "Lo que debe"], ["resta", "Aviso de lo que debe"], ["numero", "N° de pedido"], ["negocio", "Nombre del negocio"], ["direccion", "Dirección"],
  ["horario", "Horario"], ["redes", "Redes"], ["resena", "Link para la reseña"]];
const NEGOCIO_BASE = { id: "negocio", negocio: "Aukan3D", direccion: "", horario: "", redes: "" }; // datos del negocio para los mensajes
const MENSAJES_BASE = [
  { id: "sena", estado: 1, nombre: "Seña recibida", texto: "¡Hola, {nombre}! Recibimos la seña de tu pedido N° {numero}. ¡Quedó confirmado! {resta}" },
  { id: "pagado", estado: 1, nombre: "Pago total recibido", texto: "¡Hola, {nombre}! Recibimos el pago de tu pedido N° {numero}. ¡Quedó confirmado!" },
  { id: "impresion", estado: 2, nombre: "En impresión", texto: "¡Hola, {nombre}! Tu pedido N° {numero} entró en impresión. Te avisamos cuando esté listo." },
  { id: "listo", estado: 3, nombre: "Listo para entregar", texto: "¡Hola, {nombre}! ¡Tu pedido N° {numero} está listo para entregar! {resta} ¿Coordinamos la entrega?" },
  { id: "entregado", estado: 4, nombre: "Entregado", texto: "¡Hola, {nombre}! Entregamos tu pedido N° {numero}. ¡Gracias por comprar en {negocio}!\nSi querés, contanos qué te pareció con estrellas: {resena}" },
];
const claveMensaje = (v) => (v.estado === 1 ? (!v.sena || !saldo(v) ? "pagado" : "sena") : MENSAJES_BASE.find((m) => m.estado === v.estado && m.estado !== 1)?.id || "");
// negocio: { negocio, direccion, horario, redes }. Una línea que solo tenía datos vacíos (ej. "Aviso de lo que debe" sin deuda) se saca.
function armarMensaje(texto, v, nombre, plata, negocio = NEGOCIO_BASE) {
  const resta = saldo(v) ? `Queda un saldo de ${plata(saldo(v), v.moneda)}.` : "";
  const vars = { nombre, numero: v.numero, total: plata(totalVenta(v), v.moneda), saldo: plata(saldo(v), v.moneda), pagado: plata(cobrado(v), v.moneda), resta,
    items: v.items.map((i) => `${i.cant} x ${i.nombre}`).join(", "), entrega: v.entrega || "",
    negocio: negocio.negocio || "Aukan3D", direccion: negocio.direccion || "", horario: negocio.horario || "", redes: negocio.redes || "", resena: negocio.resena || "" };
  return String(texto).split("\n").map((linea) => {
    const r = linea.replace(/\{(\w+)\}/g, (x, k) => (k in vars ? vars[k] : x)).replace(/[ \t]{2,}/g, " ").replace(/ +([.,!?])/g, "$1").trim();
    return /\{\w+\}/.test(linea) && !/[\p{L}\p{N}]/u.test(r) ? null : r; // quedó sin letras ni números: la línea solo tenía datos vacíos
  }).filter((x) => x !== null).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
// "" si ese estado no tiene mensaje o está desactivado. extra: { resena: link a la tienda }.
function mensajeDe(db, v, nombre, plata, extra = {}) {
  const id = claveMensaje(v), base = MENSAJES_BASE.find((m) => m.id === id);
  if (!base) return "";
  const m = { ...base, activo: true, ...(db.mensajes || []).find((x) => x.id === id) };
  return m.activo ? armarMensaje(m.texto, v, nombre, plata, { ...NEGOCIO_BASE, ...(db.mensajes || []).find((x) => x.id === "negocio"), ...extra }) : "";
}

// Editar cantidades de un pedido ya hecho (V1.35). cants[n] = cantidad nueva del renglón n (0 = sacar; vacío = igual).
// Por renglón y no por producto: un producto puede venir en dos renglones (oferta y precio normal). El descuento queda igual.
// Límite simple: el total nuevo no puede quedar por debajo de lo ya cobrado (no se devuelve plata desde acá).
function editarCantidades(v, cants) {
  const items = v.items.map((i, n) => (cants[n] == null ? i : { ...i, cant: Math.max(Math.round(+cants[n] || 0), 0) }));
  const quedan = items.filter((i) => i.cant > 0);
  if (!quedan.some((i) => i.id !== DESCUENTO)) return { error: "El pedido tiene que tener al menos un producto." };
  if (quedan.reduce((s, i) => s + i.precio * i.cant, 0) < cobrado(v)) return { error: "El total no puede quedar por debajo de lo que ya se cobró." };
  return { items: quedan, antes: v.items, despues: items }; // antes[n] y despues[n] son el mismo renglón, para mover el stock
}

// --- Reparto: pedidos a domicilio asignados a un repartidor (v.reparto = { cuenta, orden, dir, tel, entregado }) ---
// Entregado: el pedido pasa a "Entregado" (4). Deshacer lo vuelve a "Listo para entregar" (3). La misma cuenta está en api/src/index.js.
const marcarEntrega = (v, entregado) => ({ ...v, estado: entregado ? 4 : Math.min(v.estado, 3),
  reparto: { ...v.reparto, entregado: entregado ? v.reparto.entregado || new Date().toISOString() : null } });
// Dirección de entrega: lo que escribió en la tienda ("Envío por agencia · Av. Italia 1234") o el barrio del cliente.
const dirReparto = (v, c) => (v.entrega || "").split(" · ").slice(1).join(" · ").trim() || c?.zona || "";
const conPais = (d) => (/uruguay/i.test(d) ? d : d + ", Uruguay");
// Ruta en Google Maps desde donde está el celular, parada por parada en el orden dado.
// shortcut: Google Maps toma unas 10 paradas por link; con rutas más largas, abrir la ruta en dos tandas.
const rutaMaps = (dirs) => "https://www.google.com/maps/dir//" + dirs.filter(Boolean).slice(0, 10).map((d) => encodeURIComponent(conPais(d))).join("/");
const mapaDe = (d) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(conPais(d));

// Caja de la foto dentro del borde blanco que ponía el panel antes de V1.18 (al menos 20 px de cada lado).
// null si no hay borde parejo de ~15 px o más en los cuatro lados: no es una de esas fotos, no se toca.
function cajaSinBorde(px, w, h) {
  const blanco = (x, y) => { const i = (y * w + x) * 4; return px[i] > 238 && px[i + 1] > 238 && px[i + 2] > 238; };
  const fila = (y) => { for (let x = 0; x < w; x++) if (!blanco(x, y)) return false; return true; };
  const col = (x) => { for (let y = 0; y < h; y++) if (!blanco(x, y)) return false; return true; };
  let t = 0, b = h - 1, l = 0, r = w - 1;
  while (t < b && fila(t)) t++;
  while (b > t && fila(b)) b--;
  while (l < r && col(l)) l++;
  while (r > l && col(r)) r--;
  if (Math.min(t, l, h - 1 - b, w - 1 - r) < 15) return null;
  const m = 2; // la compresión deja un filo claro junto a la foto
  return { x: l + m, y: t + m, w: r - l + 1 - 2 * m, h: b - t + 1 - 2 * m };
}

if (typeof module !== "undefined") module.exports = { editarCantidades, cajaSinBorde, vivo, productoUsado, clienteUsado, proveedorUsado, materialUsado, marcarEntrega, dirReparto, rutaMaps, resumenVisitas, ESTADOS, activosPor, PLANTILLAS_NOVEDAD, conNombre, descCantidad, precioDistribuidor, proximoTramo, resumenDistribuidores, resultadosEventos, ORIGEN, tipoVenta, esVenta, aCsv, enRango, ventasAFilas, detalleComisiones, comisionesAFilas, bajoMinimo, totalVenta, cobrado, saldo, pagoMpVivo, devuelveStock, porMoneda, catalogoDesdeCsv, precioConGanancia, gananciaPct, inventario, margenes, resumenResenas, productosAFilas, inventarioAFilas, COL_NUEVO_STOCK, numeroCelda, filasAProductos,
  resumenMes, resumenRango, serieVentas, masVendidos, comisiones, registrarPago, conDia, cambiarFecha, datosEjemplo, nuevoNumero, mesDe, suma, hoy, importarPedidosWeb,
  dbVacia, cambiosDb, marcarEnviado, aplicarServidor, resumenCaja, cajaAbierta, cierreCaja, textoCierre, respaldoAHojas, esEfectivo, MENSAJES_BASE, NEGOCIO_BASE, DATOS_MENSAJE, claveMensaje, armarMensaje, mensajeDe };
