// Puente del taller: lee la Bambu Lab A1 por la red local y manda el avance a la API de Aukan3D.
// Uso: node puente.mjs --probar   (solo muestra los datos en pantalla, no manda nada)
//      node puente.mjs            (manda a la API; la ruta /api/impresora todavía no existe: prototipo V1.30)
// Ajustes en puente.json (ver LEEME.md). La impresora tiene que tener "Modo LAN" y "Modo desarrollador" activos.
import mqtt from "mqtt";
import tls from "node:tls";
import { readFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync(new URL("puente.json", import.meta.url)));
const probar = process.argv.includes("--probar");
const { ip, serie, codigo } = cfg; // IP de la impresora, número de serie y código de acceso LAN (pantalla de la A1)

// ---------- Datos: MQTT local de la impresora (puerto 8883, usuario bblp) ----------
// La A1 manda solo lo que cambió; se va juntando en `print`. Al conectar se pide todo ("pushall").
const print = {};
const cli = mqtt.connect(`mqtts://${ip}:8883`, { username: "bblp", password: codigo, rejectUnauthorized: false, reconnectPeriod: 5000 });
cli.on("connect", () => {
  console.log("Conectado a la impresora");
  cli.subscribe(`device/${serie}/report`);
  cli.publish(`device/${serie}/request`, JSON.stringify({ pushing: { sequence_id: "0", command: "pushall" } }));
});
cli.on("message", (_, buf) => { try { Object.assign(print, JSON.parse(buf).print); } catch { /* mensaje que no es JSON */ } });
cli.on("error", (e) => console.log("Impresora:", e.message));

// Lo que ve el cliente. gcode_state: IDLE, PREPARE, RUNNING, PAUSE, FINISH, FAILED.
const resumen = () => ({
  estado: print.gcode_state, trabajo: print.subtask_name,
  pct: print.mc_percent, resta: print.mc_remaining_time, capa: print.layer_num, capas: print.total_layer_num,
  boquilla: Math.round(print.nozzle_temper ?? 0), cama: Math.round(print.bed_temper ?? 0),
});

// ---------- Cámara: la A1 da una foto JPEG por TLS en el puerto 6000 ----------
// Se entra con un paquete de 80 bytes (usuario bblp + código) y llega cada foto con 16 bytes de cabecera (tamaño al principio).
function foto() {
  return new Promise((ok, mal) => {
    const s = tls.connect({ host: ip, port: 6000, rejectUnauthorized: false }, () => {
      const p = Buffer.alloc(80);
      p.writeUInt32LE(0x40, 0); p.writeUInt32LE(0x3000, 4);
      p.write("bblp", 16, "ascii"); p.write(codigo, 48, "ascii");
      s.write(p);
    });
    let datos = Buffer.alloc(0);
    s.on("data", (d) => {
      datos = Buffer.concat([datos, d]);
      if (datos.length < 16) return;
      const largo = datos.readUInt32LE(0);
      if (datos.length >= 16 + largo) { s.destroy(); ok(datos.subarray(16, 16 + largo)); }
    });
    s.on("error", mal);
    s.setTimeout(10_000, () => { s.destroy(); mal(new Error("la cámara no respondió")); });
  });
}

// ---------- Envío: datos cada 15 s, foto cada 30 s, solo mientras imprime ----------
let vuelta = 0;
setInterval(async () => {
  const r = resumen();
  if (!r.estado) return; // todavía no llegó nada
  const imprime = r.estado === "RUNNING" || r.estado === "PAUSE";
  const conFoto = imprime && vuelta++ % 2 === 0;
  let jpg = null;
  if (conFoto) jpg = await foto().catch((e) => (console.log("Cámara:", e.message), null));
  if (probar) return console.log(new Date().toLocaleTimeString("es-UY"), r, jpg ? `foto ${Math.round(jpg.length / 1024)} KB` : "");
  if (!imprime && r.estado !== "FINISH") return;
  try {
    await fetch(`${cfg.api}/api/impresora`, {
      method: "POST", headers: { Authorization: `Bearer ${cfg.clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...r, foto: jpg?.toString("base64") }),
    });
  } catch (e) { console.log("API:", e.message); }
}, 15_000);
