# Servidor de Aukan3D (Cloudflare Workers + D1)

Guarda el catálogo, los pedidos de la tienda y los datos del panel de gestión en una base D1 (SQLite) de Cloudflare.
Plan gratis: alcanza de sobra para la tienda.

## Rutas
- `GET /api/productos.csv`: catálogo activo (lo lee la tienda).
- `POST /api/pedidos`: alta de pedido (precios desde la base; límite 5 pedidos por WhatsApp cada 10 min). Si sale con link de Mercado Pago queda `espera: true` y el panel no lo ve hasta que se paga. Con `presupuesto: true` (solo productos sin precio) entra sin link de pago, con los renglones a $0 y `cotizar: true`, y el pedido lleva `presupuesto: true`; el precio se carga en el panel.
- `POST /api/pedidos/estado`: estado de los pedidos para "Mis pedidos" (número + WhatsApp; 60 consultas por IP cada 10 min).
- `POST /api/pedidos/liberar` (V2.06): número + WhatsApp de un pedido que espera el pago; devuelve sus unidades en oferta al producto (una sola vez, marca `ofertaDevuelta`). La tienda lo llama cuando el cliente vuelve sin pagar. Si después se paga, el aviso de Mercado Pago las vuelve a restar.
- `POST /api/login`: ingreso al panel (10 intentos por IP cada 15 min). Devuelve un token de 12 h.
- `GET /api/admin/datos?desde=`, `POST /api/admin/lote`, `POST /api/admin/numero`: datos del panel (con token).
- `GET /api/admin/estado`: tamaño y registros de las bases y, en `correos`, el plan de Brevo (`GET /v3/account`; la clave necesita permiso de lectura de la cuenta) (solo usuario dev).
- `GET /api/admin/mp`, `POST /api/admin/mp`: estado de Mercado Pago (cuenta, modo, últimos 30 cobros) y carga de la credencial. Admin y dev ven la misma: se guarda en la tabla `ajustes` de la base real y nunca vuelve al navegador (solo los últimos 4 caracteres). Si no hay, usa el secreto `MP_ACCESS_TOKEN`.
- `POST /api/admin/mp/cobro`: link de pago (para el QR del panel) por la seña o el saldo de un pedido.
- `GET/POST /api/admin/cuentas`, `POST /api/admin/cuentas/clave` (permiso Accesos): cuentas del panel con permisos por sección y base (real, pruebas o ambas). Al crear o reiniciar devuelve una contraseña temporal una sola vez. `POST /api/admin/cuentas/borrar` borra una cuenta ya desactivada. Nadie maneja una cuenta con permisos que no tiene, ni da la base real si no entra a ella.
- Colección `mensajes` (permiso Mensajes): textos de WhatsApp por estado. Las cuentas sin Ventas, Pendientes, Clientes ni Reportes reciben los clientes solo con id y nombre; los gastos solo llegan con Reportes.
- Pagos: la referencia es `AUKAN-<n>` en la base real y `AUKAN-P-<n>` en la de pruebas; cada base acepta solo la suya.
- `GET /api/push/clave`, `POST /api/push/alta`, `POST /api/push/ultimo`: avisos push al cliente (claves VAPID creadas solas en `ajustes`; suscripciones en la tabla `push` de cada base). El push va vacío y el service worker pide el texto.
- `POST /api/admin/mi-clave`: la cuenta cambia su contraseña (obligatorio después de una temporal).
- Portal de distribuidores (`/distribuidores/` en la tienda): `POST /api/dist/login`, `GET /api/dist/catalogo`, `POST /api/dist/pedido`, `GET /api/dist/pedidos`, `POST /api/dist/clave`. El distribuidor es un cliente con tarifa (`dist`); su cuenta vive en `cuentas` con `distribuidor` = id del cliente y no entra al panel. El precio se recalcula acá con la tarifa. `GET/POST /api/admin/distribuidores` y `POST /api/admin/distribuidores/quitar` (permiso Accesos) crean el acceso, dan una contraseña temporal nueva o lo quitan.
- Novedades a clientes: `POST /api/novedades` (la tienda, con `acepto: true`; WhatsApp, correo o push) y `POST /api/novedades/baja`. `GET/POST /api/admin/novedades` (permiso Mensajes) cuenta los celulares y les manda el aviso. Colecciones `suscriptores` y `novedades`.
- Visitas: `POST /api/visita` (la tienda; `{tipo:"visita",ref,disp}` o `{tipo:"producto",id}`) suma contadores por día en la tabla `visitas` (sin IP ni datos de la persona). `GET /api/admin/visitas?desde&hasta` (permiso Estadísticas).
- Eventos: colección `eventos` (permiso Mensajes). `GET /api/tienda` los suma (de los ocultos, solo el nombre) y el afiche subido se sirve en `GET /api/fotos/evento/<id>.webp`.
- Fotos de productos subidas desde el panel: la principal (`foto`) en `GET /api/fotos/<id>.webp` y las extra (`masFotos`, hasta 4) en `GET /api/fotos/<id>/2.webp`, `/3.webp`… El CSV las manda juntas separadas por `|`.
- Auditoría: tabla `auditoria` de la base real (se crea sola). Cada cambio del panel (una fila por registro creado, modificado o borrado, con los campos que cambiaron; un lote de más de 60 se anota resumido), ingresos, cuentas, Mercado Pago, distribuidores, novedades y respaldos, con fecha, cuenta, base e IP. Nunca guarda contraseñas ni la credencial. En la base real el registro va en el mismo envío que el cambio. `GET /api/admin/auditoria?desde&hasta&usuario&q&antes` (permiso Accesos, de a 200). El cron del lunes borra lo de más de un año.
- `POST /api/admin/push/alta`: el panel recibe avisos push de tareas nuevas que cargó otra cuenta.
- Permisos: cada pedido relee la cuenta; desactivarla corta la sesión al instante. Escribir una colección pide su permiso (ver `ESCRIBE` en src/index.js); Mercado Pago, Base de datos y Accesos piden el suyo. Las cuentas fijas (ADMIN_USUARIO y dev) siguen con los secretos.
- Reparto: `ventas.reparto = { cuenta, orden, dir, tel, entregado }`. Con el permiso `reparto` y sin el de Ventas, `/api/admin/lote` solo acepta marcar o desmarcar entregado en pedidos con `reparto.cuenta` = esa cuenta (el resto del pedido sale de la base). `dir` y `tel` solo los ve quien ve clientes o el repartidor del pedido.
- Cuentas de clientes de la tienda (V1.75, solo con Google): `POST /api/cuenta/google` (`credencial` de Google Identity Services; se verifica firma RS256 con las claves públicas de Google, `iss`, `aud` = `GOOGLE_CLIENT_ID`, vencimiento y correo verificado; devuelve un pase de 30 días; con `perfil` y `pedidos` suma lo que había en el dispositivo), `GET/POST /api/cuenta` (datos y pedidos; `Authorization: Bearer <pase>`), `POST /api/cuenta/salir` (anula todos los pases) y `POST /api/cuenta/borrar`. Tabla `clientes_web` de cada base (id = `sub` de Google). Un pedido se suma a la cuenta si se hizo con el pase (`cuenta` en `POST /api/pedidos`) o con número + WhatsApp. 60 pedidos por IP cada 10 min. Pruebas locales: `GOOGLE_CERTS=http://localhost:8797` y `GOOGLE_CLIENT_ID=id-de-prueba` en `.dev.vars`.
- Cuentas con correo y contraseña (V1.77): `POST /api/cuenta/registro` (nombre, email, clave ≥ 8; manda un código), `POST /api/cuenta/codigo` (email + código de 6 números; con `clave` si es cambio de contraseña; devuelve el pase), `POST /api/cuenta/ingresar`, `POST /api/cuenta/olvide` (responde ok aunque el correo no exista). Una cuenta por correo (id `e:<correo>`, o la de Google si ya existía). Correos por Brevo: secreto `BREVO_API_KEY`, remitente `contacto@aukan3d.uy` (verificado en Brevo; `MAIL_REMITENTE` para otro). Pruebas locales: `BREVO_API=http://localhost:8796` y `BREVO_API_KEY=clave-brevo-prueba` en `.dev.vars`.
- `POST /api/mp/aviso`: aviso de Mercado Pago (webhook). Va en cada link de pago como `notification_url`, no hace falta configurarlo en Mercado Pago. Pide el pago a Mercado Pago y, si está aprobado, lo anota una sola vez en el pedido `AUKAN-N°`.
- Pruebas locales de Mercado Pago: `MP_API=http://localhost:8799` en `.dev.vars` (test.mjs levanta un Mercado Pago de mentira ahí).

## Probar en la computadora
```
npm install
node clave.mjs "clave-de-prueba-123"     # pegar el resultado en .dev.vars como ADMIN_CLAVE_HASH
# .dev.vars: ADMIN_USUARIO=admin, ADMIN_CLAVE_HASH=..., DEV_CLAVE_HASH=... (dev-de-prueba-123), FIRMA=<texto largo al azar>,
#   ORIGENES=http://localhost:8090,https://aukan3d.pages.dev,https://*.aukan3d.pages.dev, MP_API y PUSH_PRUEBA=http://localhost:8799, GOOGLE_CERTS=http://localhost:8797, GOOGLE_CLIENT_ID=id-de-prueba
node semilla.mjs
npx wrangler d1 execute aukan3d --local --file=schema.sql
npx wrangler d1 execute aukan3d --local --file=semilla.sql
npm run dev            # en otra terminal: node test.mjs
```

## Publicar (una sola vez)
```
npx wrangler login
npx wrangler d1 create aukan3d          # copiar el database_id en wrangler.toml
npx wrangler d1 execute aukan3d --remote --file=schema.sql
node semilla.mjs && npx wrangler d1 execute aukan3d --remote --file=semilla.sql
npx wrangler secret put ADMIN_USUARIO     # ej. admin
npx wrangler secret put ADMIN_CLAVE_HASH  # salida de: node clave.mjs "contraseña"
npx wrangler secret put FIRMA             # texto largo al azar
npx wrangler secret put DEV_CLAVE_HASH    # opcional: usuario "dev" (node clave.mjs "contraseña")
npx wrangler secret put MP_ACCESS_TOKEN   # opcional: token de Mercado Pago (TEST-... para pruebas)
npx wrangler deploy
```
Base de pruebas (para el usuario dev): `npx wrangler d1 create aukan3d-pruebas`, copiar su id en `DB_PRUEBAS` de wrangler.toml y cargarle `schema.sql` y `semilla.sql` igual que a la real (con `aukan3d-pruebas`). El panel la usa con el botón "Pasar a pruebas" (solo dev); las llamadas llevan `?e=pruebas`.

Después poner la dirección que muestra `deploy` (https://aukan3d-api.<cuenta>.workers.dev) en `apiUrl` de `config.js`.
Los secretos nunca van en el repo ni en config.js.
