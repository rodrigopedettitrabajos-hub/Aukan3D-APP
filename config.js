// Ajustes del negocio. Es lo único que hay que tocar para conectar la app.
window.AUKAN_CONFIG = {
  // Dirección del servidor (api/, Cloudflare Worker), ej. "https://aukan3d-api.xxx.workers.dev".
  // Vacío: demo con productos.csv y pedidos solo por WhatsApp.
  apiUrl: "https://aukan3d-api.aukan3d.workers.dev",
  whatsapp: "59896849148",
  // Eventos de base. Lo más fácil es cargarlos en el panel (pantalla Eventos); uno del panel con el mismo nombre reemplaza al de acá.
  eventos: [
    {
      nombre: "Friki Fest",
      lugar: "Espacio Modelo",
      desde: "2026-11-14", // primer y último día (AAAA-MM-DD). Después del último pasa a "Eventos pasados".
      hasta: "2026-11-15",
      horario: "de 14 a 20 h",
      detalle: "Entrada gratuita",
      foto: "fotos/galeria/evento-frikifest.webp",
      mapa: "-34.872695,-56.153531", // latitud,longitud del lugar
    },
  ],
  // menu: "a", // menú de categorías "opción A" (panel grande). Para probarlo sin cambiar nada: agregar ?menu=a a la dirección.
  version: "V0.94", // subir en cada entrega (ver CHANGELOG.md)
};
