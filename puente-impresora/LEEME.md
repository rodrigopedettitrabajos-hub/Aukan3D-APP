# Puente de la impresora (prototipo V1.30)

Programita para una compu del taller, prendida mientras imprime. Lee la Bambu Lab A1 por la red local
y manda el avance (y una foto de la cámara) al servidor, para que el cliente lo vea en "Mis pedidos"
cuando su pedido está "En impresión".

```
Bambu A1 ──(wifi del taller: MQTT 8883 + cámara 6000)──> compu del taller (puente.mjs)
         ──(internet, cada 15 s)──> API de Aukan3D (Cloudflare Worker)
         ──> "Mis pedidos" del cliente (pide el avance cada 15 s mientras lo mira)
```

## Probarlo con la impresora (no manda nada a internet)
1. En la pantalla de la A1: Ajustes > WLAN: anotar la **IP** y el **código de acceso**. Ajustes > Dispositivo: el **número de serie**.
2. Activar **Modo LAN** y **Modo desarrollador** (con el firmware nuevo de Bambu, sin esto no deja leerla desde otro programa).
   Ojo: en modo LAN la app Bambu Handy deja de verla desde afuera de la casa; Bambu Studio en la misma red sigue andando.
3. Instalar Node.js (nodejs.org), copiar `puente.ejemplo.json` como `puente.json` y completar IP, serie y código.
4. En esta carpeta: `npm install` y después `npm run probar`. Cada 15 s muestra el avance, la capa, las temperaturas y el tamaño de la foto.

## Lo que falta para que lo vean los clientes
- API: `POST /api/impresora` (con la clave del puente) guarda el último estado y la foto; `/api/pedidos/estado` lo devuelve solo
  para el pedido que está en la impresora (el cliente ya se identifica con número + WhatsApp).
- Panel: en el pedido "En impresión", marcar "Está en la impresora" (o que el nombre del archivo en Bambu Studio sea el N° de pedido).
- La foto muestra toda la cama: si hay piezas de otro cliente también se ven.
