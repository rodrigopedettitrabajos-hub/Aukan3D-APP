# Cambios

Versiones `V0.XX` mientras la app está en desarrollo. Cada entrega sube el número, actualiza `version` en `config.js` y el `?v=` de los archivos en `index.html` (para que el navegador no use copias viejas).

## V2.11 · 2026-12-15
- **Panel > Stock, Generar inventario:** botón nuevo, separado de los de la planilla por una línea, para contar sin imprimir ni importar. Al tocarlo la tabla muestra todos los productos con la columna **Contado**: escribís lo que hay de cada uno (Enter pasa al siguiente) y la fila se pinta de verde con la diferencia. Lo que dejás vacío no cambia. Arriba se ve cuántos productos cambian y **Guardar inventario** actualiza todo junto, con Deshacer en el aviso. Lo escrito no se pierde al buscar o filtrar; si salís sin guardar, pregunta antes de descartarlo.

## V2.10 · 2026-12-15
- **Modo feria, botones de "Cómo paga" parejos:** los cuatro medios de pago (Efectivo, Transferencia BROU, Mercado Pago, Tarjeta) quedan del mismo ancho y alto, alineados en dos columnas y siempre dentro del recuadro, estén elegidos o no, en computadora y celular. Antes el elegido se agrandaba y podía salirse por la derecha. Si un nombre no entra en una línea, pasa a dos.

## V2.09 · 2026-12-13
- **Panel, ordenar cualquier tabla tocando el encabezado (norma general):** todas las tablas con datos del panel se ordenan tocando el título de la columna, igual que Productos (flechita ↕): Ventas y pedidos, Panel principal, Tareas, Reparto, Stock, Clientes, Distribuidores, Materiales, Proveedores, Gastos, Cuentas pendientes, Eventos, Feria, Estadísticas, Usuarios y comisiones, Accesos, Auditoría, Respaldos, Mercado Pago, Novedades, Suscriptores, Códigos de descuento y Feedback. El primer toque ordena números y fechas de mayor a menor (la más nueva primero) y textos de la A a la Z; otro toque lo invierte (↑ / ↓). Las celdas vacías ("—") quedan siempre al final. El orden elegido se mantiene al cambiar filtros o al volver a la pantalla. Las columnas de solo botones no se ordenan.
- En Ventas y pedidos, los pedidos "A cotizar" quedan al final al ordenar por Total.

## V2.08 · 2026-12-13
- **Panel > Ver pedido, estado de Mercado Pago en vivo:** en los pedidos con cobros de Mercado Pago, debajo de Pagos aparece "Mercado Pago (en vivo)" con cada intento de pago consultado en el momento a Mercado Pago: fecha, estado (**Aprobado**, **Pendiente**, **En revisión**, **Rechazado**, **Cancelado**, **Devuelto**, **Contracargo**), número de operación (se toca para copiarlo) y monto. Se ven también los pagos pendientes o rechazados, que no quedan anotados como pago. Si no está aprobado, debajo dice el motivo (ej. "Sin saldo suficiente" o "Esperando que pague (Abitab/Redpagos)"). Cada modo consulta con su credencial (la real en modo normal, la de prueba en Modo pruebas). Lo ven las cuentas que pueden cobrar (Ventas, Pendientes o Feria).
- **Aviso de pago aprobado al celular del equipo:** cuando Mercado Pago aprueba un pago y queda anotado en el pedido, llega una notificación "Mercado Pago · Pago aprobado — Pedido N° …: Mercado Pago aprobó $ …" a los celulares y computadoras del equipo que activaron los avisos del panel (la campana), aunque el panel esté cerrado. Al tocarla abre Ventas. Con el panel abierto sale además el cartel de abajo, ahora con los colores de Mercado Pago (celeste, con la etiqueta "Mercado Pago") para distinguirlo de los demás avisos, y queda 6 segundos.
- **Avisos del panel se cierran deslizándolos:** cualquier cartel de abajo (pago aprobado, pedido nuevo, tarea, Deshacer, etc.) se puede cerrar deslizándolo con el dedo o el mouse hacia cualquier lado. Si se suelta antes de moverlo lo suficiente, vuelve a su lugar. Las notificaciones del celular ya se cerraban así.

## V2.07 · 2026-12-12
- **Tienda, Ordenar "En descuento":** el selector **Ordenar** del catálogo suma la opción **En descuento**, que muestra primero los productos que tienen unidades con descuento; después siguen los demás en el orden de Popular. Respeta la categoría, el buscador y Favoritos.

## V2.06 · 2026-12-12
- **Tienda, oferta que se perdía al no pagar:** si el cliente hacía el pedido de un producto en oferta y no lo pagaba (cerraba la ventana del pago, volvía atrás desde Mercado Pago o el pago no se completaba), las unidades en oferta quedaban tomadas por ese pedido hasta que vencía el link, unos 7 días, y al volver a la tienda el producto ya no aparecía con descuento. Ahora, al volver sin pagar, esas unidades vuelven a la oferta en el momento y el catálogo se actualiza. El pedido sin pagar no se borra: si igual lo paga con el link, entra normal y las unidades se vuelven a descontar.

## V2.05 · 2026-12-10
- **Comisiones solo de ventas finalizadas (pedido de Francisco, ticket N° 11):** en **Usuarios y comisiones**, las columnas Ventas, Vendido y A liquidar, el **Detalle** de cada vendedor y los CSV cuentan solo las ventas en estado **Entregado**. Un pedido que sigue en curso (Recibido, A imprimir, En impresión, Listo para entregar) no comisiona; entra solo cuando se marca entregado, en el mes de la venta. Las ventas de feria y las "+ Nueva venta" ya nacen entregadas, así que comisionan como antes.

## V2.04 · 2026-12-10
- **Feedback visible para todo el equipo (pedido de Francisco, ticket N° 11):** en **Enviar feedback** cada cuenta ve ahora todos los tickets del equipo, con quién lo mandó (columna "De"), fecha, tipo, estado y las respuestas con sus capturas. En los propios se puede seguir contestando; los de otros se leen sin poder comentar. Cambiar el estado sigue siendo solo de Rodrigo (Panel Developers). El aviso de "Respuesta nueva" sigue siendo solo para lo que mandó cada uno.

## V2.03 · 2026-12-10
- **Fecha de ventas y pedidos (pedido de Damarys, ticket N° 10):** en **Nueva venta / Nuevo pedido** hay un campo **Fecha** (hoy por defecto) para cargar una venta de un día anterior; el pago que se anota con ella queda con esa misma fecha. En **Editar datos** del pedido se puede cambiar la fecha: se conserva la hora y los pagos anotados ese mismo día se mueven con la venta (los de Mercado Pago no, su fecha es la del cobro real). No se aceptan fechas futuras. Estadísticas, comisiones y Excel siguen la fecha nueva; el cierre de caja de feria no cambia (va por caja).
- **Medio de pago de un pago ya registrado:** en **Editar datos** aparece "Medio de pago" con cada pago y su medio para corregirlo. Los cobros de Mercado Pago no se cambian.
- Fecha y medio solo los cambia quien tiene permiso de Ventas. Todo queda en la **Auditoría** ("Modificó pedido · N° … · fecha …; pagos").

## V2.02 · 2026-12-09
- **Panel > Gastos en celular:** con la columna Cantidad la tabla se pasaba de ancho y el monto quedaba fuera de la pantalla. En pantallas de hasta 700 px, la cantidad y el monto pasan a un renglón bajo el concepto (ej. "2 kg · USD 26") y la tabla entra sin desplazarse hacia el costado.

## V2.01 · 2026-12-09
- **Panel > Gastos, columna Cantidad:** la lista de gastos muestra la cantidad comprada en una columna propia (ej. "2 kg", "400 unidades"; "—" si el gasto no sumó material) y el Excel exportado suma las columnas **Cantidad** y **Unidad**. Debajo del concepto queda "Suma stock a …" con el material.

## V2.00 · 2026-12-08
- **Salida a producción.** Desde acá las versiones son V2.XX.
- **Panel > Base de datos, correos de Brevo:** además del uso de las bases de Cloudflare, muestra cuántos correos quedan hoy en el plan de Brevo (el gratis da 300 por día; cada código de registro o de "Olvidé mi contraseña" usa uno), en verde, ámbar o rojo según lo que queda. Si la clave de Brevo no tiene permiso para leer el plan, el cuadro lo dice y explica dónde dárselo.

## V1.85 · 2026-12-08
- **Tienda, Mis datos:** al tocar **Guardar cambios** aparece el cartel "Datos ingresados correctamente" y a los 3 segundos vuelve a la pantalla principal de la tienda (antes quedaba un texto verde "Listo, guardamos tus datos.").

## V1.84 · 2026-12-08
- **Tienda, cuenta con correo y contraseña:** además de Google, en la ventana de la cuenta se puede **Ingresar** o **Crear cuenta** con correo y contraseña (8 o más caracteres). Al crearla llega un **código de 6 números** por correo para confirmarla. **¿Olvidaste tu contraseña?** manda otro código y con él se elige una nueva (los ingresos abiertos en otros dispositivos se cierran). Una cuenta por correo: si ya existe con Google, se puede entrar con el botón de Google o ponerle contraseña con "Olvidé". Los correos salen de contacto@aukan3d.uy por Brevo (secreto `BREVO_API_KEY` del servidor). Códigos de 15 minutos, 5 intentos y 5 envíos por hora por correo. Política de privacidad actualizada.
## V1.83 · 2026-12-07
- **Sin desplazarse hacia el costado:** con los botones alineados, Ventas y pedidos se pasaba de ancho en pantallas grandes y Ventas y Tareas en pantallas chicas. Ahora la columna Estado de Ventas no se muestra nunca (el botón ya dice el estado) y, en pantallas de menos de 1200 px, los tres botones se apilan en una columna pareja. Probado de 1024 a 1920 px sin barra horizontal.

## V1.82 · 2026-12-07
- **Botones alineados:** en Ventas y pedidos y en Tareas, los tres botones de cada fila (Ver pedido, estado, Eliminar) tienen ancho fijo y quedan en columnas parejas fila a fila; el botón de estado lleva una flechita que indica que abre el menú.

## V1.81 · 2026-12-07
- **Botón de estado sin confusiones:** en Ventas y pedidos y en Tareas, el botón de cada pedido ahora dice el estado en que está (A imprimir, En impresión, Listo para entregar…) y al tocarlo abre el mini menú para cambiarlo; antes decía la acción ("Impreso") y un pedido En impresión parecía ya impreso. En Ventas y pedidos la columna Estado queda solo lectura (en pantallas medianas se esconde, porque el botón ya lo muestra); en el celular queda solo el botón de estado.

## V1.80 · 2026-12-07
- **Ventas y pedidos, botones como en Tareas:** cada fila tiene **Ver pedido**, el paso siguiente (**Empezar**, **Impreso**, **Entregar**; abre el mini menú de estados) y **Eliminar**, que sigue pidiendo doble confirmación con cartel y deja Deshacer. En pantallas medianas la fecha y la columna Saldo se esconden (el saldo va debajo del total) para que entre todo; en el celular esos botones no se muestran (el estado se cambia tocándolo y Eliminar está dentro del pedido).

## V1.79 · 2026-12-07
- **Panel, mini menú de estados:** en Tareas pendientes la columna Tipo vuelve a ser solo texto, y el botón **Empezar / Impreso** ahora abre un mini menú con los estados para elegir a cuál pasa el pedido (sin abrirlo). En Panel principal y Ventas, tocar el estado abre el mismo mini menú en vez de la lista desplegable. Mismas reglas de antes (sin pagos se elige dos veces, Deshacer, Avisarle por WhatsApp).

## V1.78 · 2026-12-07
- **Panel, cambiar el estado sin abrir el pedido:** en Panel principal (Últimas ventas), Ventas y Tareas pendientes, tocar el estado de un pedido abre la lista de estados para cambiarlo ahí mismo; el pedido se abre con la fila o con "Ver pedido". Mismas reglas que en el detalle: pasar a En impresión o más sin ningún pago pide elegirlo dos veces, y queda Deshacer. El aviso de abajo trae **Avisarle por WhatsApp** si el cliente tiene WhatsApp. Sin permiso de ventas, el estado se ve como antes.

## V1.76 · 2026-12-07
- **Tienda, botón de Google:** en la ventana de la cuenta el botón "Continuar con Google" se veía roto (el logo de Google gigante y el texto repetido). La política de seguridad de la página bloqueaba los estilos que Google pone dentro de la página para dibujar el botón; ahora se permiten.

## V1.75 · 2026-12-07
- **Tienda, entrar con Google:** las cuentas de clientes pasan al servidor y se entra solo con **Continuar con Google** (sin contraseña propia; "olvidé mi contraseña" lo resuelve Google). Los datos y pedidos se ven desde cualquier celular o computadora; los pedidos hechos con la sesión abierta quedan en la cuenta. La primera vez, lo que la persona tenía guardado en el dispositivo (WhatsApp, dirección y pedidos) pasa a su cuenta; un pedido solo se suma si coincide el WhatsApp. Si Google no da el WhatsApp, lleva a Mis datos para cargarlo. **Cerrar sesión** corta la sesión en todos los dispositivos y **Borrar mi cuenta** (en Mis datos) borra la cuenta. El servidor verifica la firma de Google y da un pase propio de 30 días. Prendido con el ID de cliente de Google en `googleClientId` (config.js) y `GOOGLE_CLIENT_ID` (api/wrangler.toml); si se vacían, la cuenta vuelve a quedar solo en el dispositivo. Política de privacidad actualizada.

## V1.74 · 2026-12-07
- **Panel, ¿Olvidaste tu contraseña?:** debajo de Ingresar hay un link que explica qué hacer: quien maneja **Accesos** toca **Reiniciar clave** en la cuenta y le pasa una contraseña temporal; al entrar se elige una nueva. El botón **Pedirlo por WhatsApp** arma el mensaje al número del negocio con el usuario escrito. Nuevo tema **Equipo** en Ayuda con el artículo "Olvidé mi contraseña". Las cuentas fijas (admin y dev) se siguen cambiando desde el servidor.

## V1.73 · 2026-12-07
- **Códigos de descuento y ofertas:** un código ya no se suma a los productos que están en oferta: descuenta solo lo que va a precio normal (si el carrito tiene solo ofertas, no descuenta nada). Para permitirlo en un código puntual, tildá **"Se suma a los productos en oferta"** al crearlo o editarlo; la lista dice debajo de cada descuento si se suma o no. En la tienda, el carrito explica por qué el código no se aplicó a esos productos y la ventana del código lo avisa. El servidor valida lo mismo, y en la feria los códigos siguen la misma regla (el descuento a mano descuenta todo). Nuevo artículo en Ayuda.

## V1.72 · 2026-12-07
- **Tienda, ventana de descuento al entrar:** en **Códigos de descuento** cada código tiene la opción **"Mostrarlo en una ventana al entrar a la tienda"** (uno solo a la vez). Mientras ese código esté activo, sin vencer y sin agotar, al abrir la tienda aparece una ventana con el descuento, el código y hasta cuándo vale. **Usar el descuento** lo deja aplicado en el carrito; **Ahora no** la cierra. Sale una vez por visita, nunca encima de otra ventana. Nuevo artículo en Ayuda.

## V1.71 · 2026-12-04
- **Tareas pendientes, filtros:** al lado de Por hacer / Hechas se suman cuatro filtros: **origen** (Tienda web, En persona, Instagram… o "Tarea cargada a mano"), **tipo** (A imprimir, En impresión o el tipo de la tarea), **para** (a quién le toca, o Sin asignar) y **cliente**. Cada lista ofrece solo lo que hay en ese momento y se pueden combinar. Nuevo artículo en Ayuda: "Ver solo algunas tareas".
- **Tareas pendientes, tipos nuevos:** en Nueva tarea (y Editar), la lista Tipo termina en **+ Tipo nuevo…**: se escribe el nombre (por ejemplo "Pintar") y desde ahí ese tipo aparece en la lista y en el filtro para todo el equipo. Artículo en Ayuda: "Crear un tipo de tarea nuevo".

## V1.70 · 2026-12-04
- **Panel, Modo feria y Ayuda arriba:** salen del pie del menú y pasan a la barra de arriba, al lado del feedback y la campana. En la PC, **Modo feria** es un botón azul y **Ayuda** un ícono "?". En el celular quedan como íconos en la fila de arriba (un puesto para la feria y el "?"); en pantallas muy angostas el botón Menú queda solo con su ícono para que todo entre en una fila.

## V1.69 · 2026-12-04
- **Panel, Ayuda:** opción **Ayuda** en el menú (arriba de Modo feria) con una guía corta del panel para el equipo: buscador que filtra mientras escribís (sin importar tildes ni mayúsculas) y marca las palabras, temas (Ventas, Catálogo, Tareas, Gastos, Feria, Entregas, Feedback) y 27 artículos que se abren con dónde está, los pasos, lo que conviene saber y desde qué versión existe. Al pie, **¿No lo encontrás? Mandalo como feedback** abre el panel de feedback con lo buscado ya escrito; cada artículo tiene "¿Le falta algo? Contanos". Los artículos están en `admin/ayuda.js`.

## V1.68 · 2026-12-04
- **Feedback, la solución con capturas:** al responder o resolver un ticket se pueden sumar hasta 3 capturas (elegirlas o pegarlas con Ctrl+V), por ejemplo cómo quedó arreglado. Se ven en las respuestas del ticket y se agrandan al tocarlas. Quien mandó el ticket también puede responder con capturas.
- **Feedback, aviso al equipo:** cuando Rodrigo responde o resuelve un ticket, a quien lo mandó le aparece un número en el botón flotante naranja, un aviso verde arriba del formulario ("Tenés 1 respuesta nueva… Verlas") y "Respuesta nueva" en Enviar feedback. Si el navegador tiene permiso, también llega una notificación ("Tu ticket N° 12 está resuelto. Tocá para ver la solución."). Se revisa cada minuto y el aviso se apaga al abrir el ticket.

## V1.67 · 2026-12-04
- **Puntos de retiro editables:** en el panel, **Entregas y envíos** tiene la lista de puntos de retiro. Se pueden añadir puntos nuevos, renombrarlos (cambiando el nombre) y desactivarlos (destildando Activo). Tiene que quedar al menos uno activo. Los pedidos ya hechos conservan el nombre que tenían.
- **Tienda:** el carrito ofrece los puntos activos que se cargaron en el panel (sin lista guardada siguen los tres shoppings de siempre) y los nombra en "¿Realizan envíos?" y en la ayuda "¿Cómo es la entrega?".
- **Entregas y envíos:** sale el campo de texto "Retiro en Montevideo"; ahora lo dice la lista de puntos (si había un texto ahí, como "Plaza Colon", conviene cargarlo como punto).
- **Editar pedido:** el campo "Dirección o punto de retiro" sugiere los puntos activos.

## V1.66 · 2026-12-04
- **Panel, venta o pedido a la vista:** en Ventas y pedidos, abajo del número dice **Venta** o **Pedido** junto al origen (por ejemplo "Venta · Instagram" o "Pedido · Tienda web"). Venta es lo que se entregó en el momento (cargado con + Nueva venta o en Modo feria); pedido es todo lo demás: la tienda web, + Nuevo pedido y lo cargado antes de V1.60. El filtro de origen suma **Solo ventas** y **Solo pedidos**.

## V1.65 · 2026-12-04
- **Feedback del equipo, hora:** en la bandeja y en "Lo que mandaste", debajo de la fecha de cada ticket aparece la hora en que se mandó.

## V1.63 · 2026-12-04
- **Tareas pendientes, borrar tareas:** cada tarea cargada a mano tiene **Borrar** (por hacer o hecha). Pregunta una vez, se puede Deshacer y queda en la Auditoría.
- **Eliminar ventas y pedidos:** botón **Eliminar** en el detalle del pedido y en los "Imprimir pedido N°" de Tareas (solo con permiso de Ventas). Pide doble confirmación: la primera dice lo que conlleva (pagos anotados que dejan de contar en Estadísticas, caja y comisiones; stock que vuelve en las ventas del panel), la segunda es el último paso. Tiene Deshacer por 10 segundos y queda "Borró pedido" en la Auditoría. Un pedido con pago de Mercado Pago sin devolver no se elimina: primero se devuelve en Mercado Pago.

## V1.62 · 2026-12-04
- **Panel, botones de alta:** **+ Nueva venta** sigue en azul y **+ Nuevo pedido** pasa a naranja lleno, así se distinguen de un vistazo (en Ventas y pedidos y en el Panel principal).

## V1.61 · 2026-12-04
- **Feedback del equipo, capturas:** al tocar una captura de un ticket se agranda ahí mismo, sobre fondo oscuro, en vez de abrirse en otra pestaña. Tocándola otra vez se ve a tamaño real (para leer letra chica); tocando afuera, la × o Esc se cierra.
- **Feedback del equipo, Guardar sin cambios:** si abriste un ticket solo para mirarlo, **Guardar** lo cierra sin avisar error.
- **Feedback del equipo, filtro:** la bandeja abre siempre en **Todos** los estados (antes empezaba en "Sin resolver").

## V1.60 · 2026-12-04
- **Panel, venta y pedido por separado:** en Ventas y pedidos (y en el Panel principal) hay dos botones. **+ Nueva venta** es lo que se entrega en el momento: queda como Entregado, descuenta stock y no va a Tareas pendientes (si queda saldo, sigue en Cuentas pendientes). **+ Nuevo pedido** es lo que hay que imprimir: queda en A imprimir (con la seña o el pago) y aparece en Tareas pendientes, con la entrega a elegir. La ventana dice arriba cuál de las dos es.

## V1.59 · 2026-12-04
- **Panel, botón flotante de feedback:** en la computadora, al desplegarlo se cortaba el final del texto ("Reportalo acá"). Ahora entra entero.

## V1.58 · 2026-12-04
- **Panel, Tareas pendientes:** en "Por hacer", los pedidos para imprimir y las tareas van todos juntos del más viejo al más nuevo, según cuándo se agregaron, y muestran la fecha con la hora (por ejemplo 03/12/2026 21:40). Los pedidos nuevos quedan al final de la lista.

## V1.57 · 2026-12-04
- **Panel, aviso de feedback para dev:** al lado de la campana, la cuenta dev tiene su propio ícono (globito con "!") con el número de tickets para mirar: los nuevos y los que el equipo respondió después de vos. Al tocarlo se ven en una lista y se abren desde ahí. Se actualiza solo cada minuto y, si el navegador tiene permiso de notificaciones, avisa con una notificación cuando llega algo. Se apaga al responder o cambiar el estado.
- **Panel, botón flotante de feedback:** un ícono naranja redondo con brillo en la esquina de abajo a la derecha. Al tocarlo se despliega "¿Tenés alguna mejora o bug? Reportalo acá"; tocándolo de nuevo se abre un panel lateral desde la derecha con el formulario: tipo en tarjetas con ícono (Bug o error, Mejora o idea, Otro), qué pasó, capturas y **Enviar**. Se ve en todas las pantallas menos en Modo feria y en Enviar feedback (que ahora muestra lo que mandaste y tiene **+ Reportar algo**). Sin animación si el equipo tiene pedido "reducir movimiento". Reemplaza el acceso del menú.

## V1.56 · 2026-12-04
- **Panel, Enviar feedback:** abajo del menú, todas las cuentas tienen **Enviar feedback** para mandar un error, una mejora o cualquier problema, con texto y hasta 3 capturas (se eligen o se pegan con Ctrl+V; se achican solas). Abajo ven lo que mandaron, en qué estado está y las respuestas.
- **Panel Developers, Feedback del equipo:** solo para dev. Bandeja de tickets con número, quién, tipo y estado (Nuevo, En curso, Resuelto), filtros y el número de nuevos en el menú. Cada ticket muestra las capturas (se abren en grande) y las respuestas; dev responde y cambia el estado, y queda la historia. Los tickets se guardan en la base real aunque se manden desde pruebas (marcados "desde pruebas").

## V1.55 · 2026-12-04
- **Panel, cambiar el vendedor de una venta:** en el detalle del pedido, **Editar datos** ahora tiene **Vendedor** (o "Sin vendedor"). Al cambiarlo, la venta y su comisión pasan al nuevo vendedor, con el % de comisión que tiene hoy. Queda en la Auditoría con los nombres (por ejemplo "vendedor: Ana → Juan"). Una cuenta ligada a un vendedor solo lo puede cambiar si tiene el permiso de Usuarios y comisiones. Las comisiones (Usuarios y comisiones > Detalle) siguen al vendedor nuevo.

## V1.54 · 2026-12-04
- **Gastos con materiales:** al registrar o editar un gasto, debajo de Concepto está **Material comprado (suma al stock)** con los materiales ya creados, y al final **+ Material nuevo…**, que abre la ficha de material ahí mismo y vuelve al gasto con él elegido. Al elegir un material se completa el Concepto (si estaba vacío) y su proveedor. Se pone la **Cantidad** en la unidad del material (kg, g, m, ml o unidades) y al guardar se suma al stock en Materiales. Es opcional: "No suma stock" deja el gasto como siempre. Editar el gasto corrige el stock; borrarlo lo resta (y Deshacer lo vuelve a sumar). En la lista se ve debajo del concepto, por ejemplo "+5 kg a PLA negro". El Concepto también sugiere los materiales y los conceptos ya usados. Aparece para quien maneja Productos.

## V1.53 · 2026-12-04
- **Panel, aviso con Deshacer:** al renombrar una categoría o subcategoría (y al crear una o sumarle productos) el aviso con **Deshacer** no se veía, porque quedaba dentro de la ventana de Categorías que se cierra. Ahora aparece abajo como en el resto del panel.

## V1.52 · 2026-12-04
- **Nueva venta, artículo libre:** botón **Artículo libre** al lado de Agregar, para vender algo que no está en el catálogo (por ejemplo un servilletero a $ 125 y un soporte de tacos a $ 80). Se le escribe el nombre, la cantidad y el precio en el momento. Cada toque agrega un renglón aparte, aunque se repita el nombre. Si escribiste el nombre en el buscador antes de tocarlo, ya viene puesto. No descuenta stock; en Estadísticas aparece por su nombre.

## V1.51 · 2026-12-04
- **Panel, renombrar subcategorías:** en Productos > Categorías, debajo de cada categoría se listan sus subcategorías (por ejemplo, los personajes de Crochet), cada una con **Renombrar**. Todos los productos de esa subcategoría pasan al nombre nuevo, y la tienda lo muestra así en el menú. Si el nombre ya existe en esa categoría ("pokemon" = Pokémon), se juntan. Se puede deshacer.

## V1.49 · 2026-12-03
- **Estadísticas:** las cajas de cada informe vuelven a tener espacio entre sí (en V1.48 quedaban pegadas, por ejemplo en Ventas).

## V1.48 · 2026-12-03
- **Panel, Gastos aparte:** nueva pantalla **Gastos** (menú Finanzas, mismo permiso que Estadísticas). Ahí se registran, editan y borran los gastos, con filtro por mes y por proveedor, el total y "Exportar Excel".
- **Proveedor en el gasto:** al registrar o editar un gasto se elige el proveedor de la lista de Proveedores (o "Sin proveedor"). Si se renombra un proveedor, sus gastos toman el nombre nuevo.
- **Menú por temas:** Ventas (pedidos, reparto, envíos) · Catálogo (productos, stock) · Clientes (clientes, distribuidores) · Compras (materiales, proveedores) · Finanzas (gastos, cuentas pendientes, medios de pago) · Marketing (WhatsApp, novedades, códigos de descuento, eventos) · Estadísticas · Equipo y seguridad (usuarios, accesos, respaldos, auditoría) · Panel Developers. El rótulo de arriba de cada pantalla dice el mismo grupo. Los permisos no cambian.
- **Estadísticas con opciones propias:** las pestañas pasaron al menú: Resumen, Ventas, Productos y márgenes, Reseñas, Gastos y Visitas a la tienda. Cada una tiene su dirección (por ejemplo `#reportes-ventas`). En Gastos quedan los números y los gráficos por concepto y por proveedor; para cargarlos está la pantalla Gastos de Finanzas.

## V1.47 · 2026-12-03
- **Tienda, modo pruebas:** la franja naranja también muestra la versión ("Tienda en modo pruebas (V1.47): …"), tomada de `version` en `config.js`.

## V1.46 · 2026-12-03
- **Panel, modo pruebas:** la franja naranja de arriba muestra la versión de la app (por ejemplo, "Modo pruebas (V1.46): …"). Sale de `version` en `config.js`, no hay que escribirla aparte.

## V1.45 · 2026-12-03
Arreglos de la auditoría completa de V1.44 (informe en `auditorias/V1.44-auditorias.md`, puntos 1 a 34).
- **Clientes protegidos (1):** una cuenta sin permiso de clientes (por ejemplo, solo Feria) ya no borra el WhatsApp, el correo ni la dirección de un cliente al guardar.
- **Modo feria sin señal (2, 24):** las ventas sin guardar quedan en el celular aunque se cierre la pestaña o venza la sesión, y se mandan solas al volver a entrar. Una etiqueta fija dice "Sin guardar · reintentando…" hasta que pasa a "Guardado". Cerrar la pestaña con algo sin guardar pide confirmación.
- **Dos personas cargando productos (3):** si dos paneles crean un producto con el mismo número, el segundo pasa al número libre siguiente y no pisa al primero.
- **Mercado Pago (4, 7):** si Mercado Pago falla al consultar un pago, el servidor le pide que vuelva a avisar (antes se perdía). Las devoluciones y contracargos marcan el pago como "devuelto" y quedan en la Auditoría; los pagos de más también.
- **Códigos de descuento y ofertas (5, 6):** un pedido sin pagar cuenta como uso solo por 2 horas, y dos pedidos a la vez no pasan el límite del código. Las unidades en oferta se descuentan de a una sin carreras; las de pedidos sin pagar vuelven solas.
- **Panel más liviano (8):** al abrir, el panel ya no baja todas las fotos subidas (las pide aparte, como la tienda).
- **Clientes fantasma (9):** un cliente nuevo de un pedido sin pagar no aparece en Clientes hasta que paga; si el pedido vence, se borra.
- **Novedades por push (10):** se mandan en tandas hasta llegar a todos, y solo 3 altas por día desde el mismo lugar.
- **Otros arreglos del servidor (11, 13, 19, 20):** una reseña oculta sigue oculta si el cliente la reenvía; una dirección de foto mal escrita da "no existe"; la Auditoría anota cuando se borra la credencial de Mercado Pago y cada precio en cambios grandes; se sacó el límite por WhatsApp (alguien podía bloquear el número de otro).
- **Portal de distribuidores (12):** la invitación en modo pruebas funciona.
- **Sesiones (14):** cambiar o resetear una contraseña cierra las sesiones viejas. Con una contraseña temporal solo se puede cambiarla.
- **Tienda, privacidad (15):** "Salir y borrar mis datos" borra todo lo guardado en el celular.
- **Cuentas desactivadas (16):** dejan de recibir avisos push del panel.
- **Permisos (17, 18):** Reparto ve solo lo que necesita para entregar. Accesos ya no ve costos, montos ni notas en la Auditoría, y no puede invitar distribuidores.
- **Errores a la vista (21):** en los formularios largos, el error aparece junto a los botones de abajo.
- **Celular (22, 26):** "Editar usuario" entra entero. Clientes, Usuarios y Reparto muestran lo principal y Editar / Borrar quedan siempre a la vista.
- **Modo feria (23):** en el celular el ticket se abre como hoja desde abajo con "Seguir agregando"; en la PC, "Cobrar" se ve sin bajar.
- **Aviso con Deshacer (25):** más ancho en el celular, botón de 44 px y dura 10 segundos.
- **Áreas de toque (27):** botones chicos, títulos del menú, casillas y opciones de la tienda de al menos 44 px en pantallas táctiles; más espacio entre Editar y Borrar.
- **Carrito (28):** vacío ya no muestra el formulario (ofrece "Ver el catálogo") y siempre abre arriba.
- **Inicio en el celular (29):** invitación en una línea y portada más baja: la primera figura se ve sin bajar.
- **Formularios de la tienda (30):** cada campo con error se marca en rojo con el texto en español abajo.
- **Mis pedidos (31):** un pedido hecho sin cuenta aparece al crear la cuenta, aunque se haya recargado la página.
- **Editar pedido (32):** la ayuda dice "Lo que cambies acá se guarda en la ficha del cliente y se ve en todos sus pedidos".
- **Contraste (33):** estrellas de reseñas y "Sin foto" más oscuros en el tema claro.
- **Pulido (34):** links con el color de la marca; filtros de Ventas en tres filas en el celular; el Panel principal no cuenta una cotización sin precio como venta; cerrar una caja con diferencia pide tocar "Cerrar igual".

## V1.44 · 2026-12-03
Arreglos de la auditoría completa de V1.40 (informe en `auditorias/V1.40-auditorias.md`).
- **Tienda, carrito:** ya no dice "Con descuento" en productos sin oferta (salía en todos).
- **Pagos de Mercado Pago:** si el panel guarda un pedido con una copia vieja (por ejemplo, editando mientras el cliente paga), el servidor conserva el pago de Mercado Pago y el pedido no vuelve a "Recibido". El link de pago de la tienda vence a los 6 días (el pedido sin pagar se borra al día 7); si igual llega un pago aprobado sin pedido, queda en la **Auditoría** como "Pago sin pedido".
- **Códigos de descuento:** los pedidos que esperan el pago ya cuentan como uso. Un código de 1 uso no se puede usar en varios pedidos sin pagar.
- **Respaldos:** bajarlos pide **Accesos y Estadísticas** (llevan WhatsApp y correo de todos los clientes, gastos y costos).
- **Auditoría:** de WhatsApp, correo y direcciones guarda solo que cambiaron, no el valor. En un lote grande (más de 60 cambios) cada pedido y código de descuento igual queda anotado uno por uno. Lo mismo con el PIN de los vendedores (V1.43).
- **Cuentas sin permiso de clientes** (Feria, Productos, Mensajes…): ya no ven la dirección de envío ni la nota de los pedidos de la tienda. Al guardar el pedido no se borran.
- **Mismo cliente:** "099 123 456" y "+598 99 123 456" son el mismo (se comparan los últimos 8 números). Vale para la ficha y para "Mis pedidos".
- **Servidor más liviano:** el catálogo, la tienda y los pedidos ya no leen las fotos subidas (pasaba el límite de CPU del plan gratis con muchas fotos). Al descontar unidades en oferta se cambia solo ese número.
- **Avisos push:** se mandan a los 40 celulares más recientes por vez (límite del plan gratis de Cloudflare) y el panel dice a cuántos llegó de verdad.
- **Novedades:** darse de baja por WhatsApp o correo pide la clave que recibe ese navegador al anotarse (nadie da de baja a otro sabiendo su número). Otro con el mismo número no cambia los datos del anotado.
- **Seguridad:** el límite de 10 ingresos fallidos cuenta igual en la base real y en la de pruebas. El cron del lunes borra los límites vencidos.
- **Tienda:** "¿Tenés una idea? Contanos" abre Ideas personalizadas (el formulario Pedir). Una búsqueda sin resultados ofrece "¿No está? Lo imprimimos a pedido". Evento sin foto: el nombre usa todo el ancho; los eventos sin fecha van al final. El carrito ya no invita a crear cuenta (sigue en la cabecera) y los textos de la cuenta dicen claro que se guarda en el dispositivo. "Mis pedidos" vacío lleva al catálogo y ya no muestra los pedidos de ejemplo. Botones redondos con área de toque de 44 px. Las primeras fotos del catálogo cargan primero.
- **Panel:** Productos y precios en el celular muestra producto (con stock y si está visible), precio y Editar sin correr la tabla; en la PC la columna de Editar queda fija. Se sacó "+ Categoría" (está en Categorías → Nueva). "Cerrar sesión" pasó al pie del Menú en el celular. Tareas: "Hecha" tiene Deshacer, la columna se llama Origen ("Cargó Romina" / "Tienda web") y un registro incompleto ya no deja la lista en blanco. El grupo Ventas del menú viene abierto. "Más vendidos" no separa "(oferta)". Áreas de toque más grandes y filtros de a uno en el celular.
- **Portal de distribuidores:** "¿Perdiste la contraseña? Escribinos por WhatsApp".

## V1.43 · 2026-12-03
- Panel, **Modo feria**: al abrir la caja se elige quién vende (ya no queda fijo en la cuenta que entró). En el ticket, arriba de "Cómo paga", está **Quién vende**: se cambia en cada venta y la venta (y su comisión) queda a nombre de quien esté marcado.
- **PIN por vendedor** (opcional), en Usuarios y comisiones > Editar: de 4 a 6 números. En el modo feria, para ponerse como quien vende (o abrir la caja a su nombre) hay que poner su PIN. Los que tienen PIN llevan un candado. Se puede cambiar o quitar desde la misma ficha.
- El PIN se guarda cifrado (solo su huella), nunca el número. Es un candado contra errores, no una clave fuerte.

## V1.42 · 2026-12-03
- Panel, **Usuarios y comisiones**: al crear o editar un vendedor, **Cuenta de acceso al panel** es una lista con las cuentas de Accesos (y la propia). Ya no hay que escribir el usuario a mano. Una cuenta que ya es de otro vendedor aparece en gris, sin poder elegirse.
- La tabla suma la columna **Cuenta de acceso**, para ver de un vistazo quién está ligado a qué cuenta.
- Como antes, cada venta que cargue esa persona al entrar con su cuenta (Ventas y Modo feria) queda a su nombre sola y cuenta para su comisión.
## V1.41 · 2026-12-03
- Panel, pedidos de **Ideas personalizadas**: al abrir el pedido desde Ventas y pedidos (o desde Tareas con "Ver pedido"), lo que escribió el cliente sale arriba de los productos, en un recuadro **Lo que pidió el cliente**, respetando sus renglones. Antes quedaba como una "Nota" chica al final.
- **Tareas pendientes**: un pedido que se pasa a mano a **A imprimir** (o En impresión) aparece como "Imprimir pedido N°" aunque todavía no tenga nada cobrado. Antes solo aparecían los que tenían algo pagado, y las ideas personalizadas (que llegan sin pago) no pasaban a Tareas. En la fila se ve también lo que pidió el cliente.

## V1.40 · 2026-12-02
- Panel, **Tareas pendientes**: los botones de acción resaltan con color propio. **Empezar** en azul, **Impreso** y **Hecha** en verde (el mismo verde de "Listo para entregar") y **Asignar tarea** en ámbar con borde punteado (falta asignar). Ver pedido y Editar quedan neutros.

## V1.39 · 2026-12-02
- Panel, Productos y precios: columna **Stock** con el stock listo de cada producto y, si tiene oferta, cuántas unidades van con descuento. El filtro "Mostrar" suma **Con stock listo** y **En oferta**: con "Con stock listo" y marcar todos, se pone en oferta todo el stock actual de una vez.
- Las columnas de esa tabla (producto, categoría, costo, precio, ganancia, stock y tienda) se ordenan tocando el encabezado: los números de mayor a menor y los textos de la A a la Z; otro toque lo invierte. El orden vale para todos los productos del filtro, no solo los 60 que se ven.

## V1.38 · 2026-12-02
- Panel: el estado que antes se llamaba "Seña pagada" ahora es **A imprimir**. Cuando llega el pago (seña o total), el pedido queda **A imprimir**, no en impresión, porque no todo lo que llega se imprime enseguida. Pasa a **En impresión** recién cuando alguien toca **Empezar** en Tareas pendientes (o el paso en el detalle).
- En Tareas pendientes, la columna Tipo dice el estado real del pedido: "A imprimir" o "En impresión".
- Lo pagado se sigue viendo en Pagos y Saldo del pedido. La tienda le sigue mostrando al cliente "Seña pagada" / "Pagado".

## V1.37 · 2026-12-02
- Panel, **Tareas pendientes**: la columna **Para** dice a quién del equipo le toca (la lista de Usuarios y comisiones). Si está vacía muestra el botón **Asignar tarea**; al tocarlo se elige la persona y se guarda sola. Tocando el nombre se cambia o se deja sin asignar.
- Sirve para las tareas y para los pedidos para imprimir. La fecha "Para cuándo" de una tarea se ve abajo del nombre (en rojo si ya pasó).

## V1.36 · 2026-12-02
- Panel, **Tareas pendientes**: cada pedido pagado (con seña o total) aparece solo como **"Imprimir pedido N° …"**, arriba de todo, con el cliente y los productos. No hay que cargar la tarea a mano.
- Botones: **Empezar** pasa el pedido a "En impresión" e **Impreso** a "Listo para entregar" (y ofrece avisarle al cliente por WhatsApp). Ahí sale de Tareas. **Ver pedido** abre el detalle.
- El número rojo de Tareas pendientes y el aviso del Panel principal cuentan también estos pedidos. Las ventas de feria no entran (ya se entregan en el momento).

## V1.35 · 2026-12-02
- Panel, **Tareas pendientes**: cada tarea tiene el botón **Editar** (qué hay que hacer, tipo, fecha, detalle). Se le puede **asociar un cliente** de la lista de Clientes (opcional); el nombre se ve debajo de la tarea.
- Panel, **Ventas y pedidos**: en el detalle del pedido, el botón **Editar datos** deja cambiar nombre, WhatsApp y correo del cliente (se cambian en su ficha), la entrega y la dirección o punto de retiro, la nota y las cantidades (0 saca el producto).
- Límite de las cantidades: el total no puede quedar por debajo de lo que ya se cobró, y no se cambian en ventas de feria ni en pedidos entregados. En ventas hechas en el panel el stock se ajusta por la diferencia. Si el pedido estaba en una ruta de reparto, se actualizan la dirección y el WhatsApp.
- Todos los cambios quedan en la **Auditoría**.

## V1.34 · 2026-12-02
- **Unidades en oferta**: un descuento que vale solo para el stock que hay hoy. En la ficha del producto se carga el precio de oferta y cuántas unidades (vacío = todo el stock listo). Para varios a la vez: Productos > marcar > Cambiar precios > "Poner en oferta el stock que hay hoy" (% de descuento) o "Quitar la oferta".
- Cada venta (tienda, panel y feria) descuenta esas unidades; cuando llegan a 0 vuelve solo el precio normal. El stock que se carga después entra sin oferta. Si se resta stock a mano por debajo de las unidades en oferta, la oferta baja también.
- Tienda: precio de antes tachado y "Quedan 2 con descuento". Si alguien pide más de las que quedan, las demás van a precio normal (en el pedido salen en dos renglones, uno "(oferta)").
- Los pedidos de la tienda descuentan las unidades en oferta al hacerse, aunque después no se paguen: si pasa, se vuelven a cargar en la ficha.

## V1.33 · 2026-12-02
- Tienda, menú de categorías: **Ideas personalizadas** va al final, separada por una línea y en color naranja (en modo claro y oscuro).

## V1.32 · 2026-12-02
- Tienda: los productos sin precio (**Ideas personalizadas**) tienen el botón **Pedir**. Abre un formulario corto (qué querés, cantidad, nombre y WhatsApp) y la solicitud llega al panel **sin pago**. Al terminar, un botón manda la foto de referencia por WhatsApp. No pasan por el carrito, así no se mezclan con productos que se pagan en el momento.
- Panel: esas solicitudes se ven como **A cotizar**. En el detalle del pedido se carga el precio acordado (por unidad) y después se cobra como cualquier pedido (Registrar pago o Cobrar con QR).

## V1.31 · 2026-12-02
- Panel, Productos: el botón **Modo edición** tiene un borde blanco (oscuro en modo claro) para distinguirlo de los demás.

## V1.30 · 2026-12-01
- Tienda: al elegir **Retiro coordinado** en el carrito aparece "Punto de retiro" y hay que elegir uno: Shopping Tres Cruces, Shopping Nuevocentro o Montevideo Shopping. El punto queda en el pedido (panel: "Retiro coordinado · Shopping Tres Cruces"), en el mensaje de WhatsApp y en el comprobante.

## V1.29 · 2026-12-01
- Panel: **varias fotos por producto** (hasta 5). En la ficha del producto se eligen varias de una vez; la grande es la principal (la de la tarjeta de la tienda). Abajo, en la tira de miniaturas, tocar una la hace principal, × la quita y + suma más.
- Carga rápida: en el paso 2, el botón **+** al lado de cada foto le suma más fotos a ese producto.
- Tienda: la ficha del producto muestra todas sus fotos en el carrusel (flechas, puntos y deslizar), y la tarjeta dice "3 fotos". Se agrandan tocándolas.
- Todas pasan por el mismo arreglo de V1.25: cuadradas, hasta 1000 px, sin borde blanco.

## V1.28 · 2026-12-01
- Reparto: las flechas para subir y bajar paradas fallaban cuando dos paradas tenían el mismo número de orden (por ejemplo, la primera no bajaba). Ahora, al mover una parada, se renumera toda la ruta. Las flechas que no se pueden usar se ven apagadas.

## V1.27 · 2026-12-01
- Panel, Productos y precios: botón **Modo edición**. Al activarlo, la tabla deja cambiar ahí mismo nombre, foto (se toca la foto), categoría, subcategoría, costo, precio y si se ve en la tienda, sin abrir cada ficha. Cada campo se guarda solo al salir de él, se puede deshacer y queda en la Auditoría. La ganancia se recalcula al cambiar costo o precio.
- Las subcategorías se eligen de la lista de la categoría en orden alfabético, o se escribe una nueva ("+ Nueva subcategoría…"): si ya existe parecida ("pokemon"), se usa la que está ("Pokémon"). Al cambiar de categoría, la subcategoría se borra si la nueva categoría no la tiene.
- En el celular, en modo edición se ven todas las columnas (la tabla se corre de costado).

## V1.26 · 2026-12-01
- Panel: los permisos se actualizan solos sin volver a entrar. Antes, una sesión abierta antes de una versión con un permiso nuevo (por ejemplo "Reparto") no lo tenía, y en Accesos decía "Tu cuenta no tiene este permiso". Lo mismo pasa cuando le cambian los permisos a alguien en Accesos.

## V1.25 · 2026-12-01
- Fotos de productos más nítidas: al subir quedan de hasta 1000 × 1000 px (antes 600) y con más calidad, achicadas con el modo de mejor calidad del navegador. Una foto más chica que eso queda de su tamaño, sin agrandarla.
- "Quitar borde blanco" ya no agranda la foto vieja: la deja del tamaño que tenía adentro del borde, para no empastarla. Las fotos ya recortadas no recuperan nitidez; para eso, volver a subir la original.
- Al guardar muchas fotos juntas (carga rápida), el panel las manda al servidor en tandas de hasta ~1,8 MB, así no se rechaza un envío grande.

## V1.24 · 2026-12-01
- Panel, Stock: igual que en Productos y precios, al filtrar por una categoría con subcategorías (Crochet) aparece el filtro de subcategoría. La planilla de conteo (Excel e impresa) sale con ese filtro.
- Las subcategorías se listan en orden alfabético en todos lados (Modo feria y Tamaño y material incluidos).

## V1.23 · 2026-12-01
- Panel: botón **Borrar** también en cada fila de Productos y precios, Clientes, Distribuidores, Materiales y Proveedores (además del que está dentro de la ficha). En "Descatalogados" el botón dice Reactivar.
- Todo lo que se borra en el panel ahora **pide confirmación** (también gastos, códigos de descuento y medios de pago). Si ya es parte de un documento, la ventana lo dice: "El producto … ya es parte de un documento (una venta), así que no se borra: se descataloga".
- Materiales: si el material está en la ficha de un producto, se descataloga en vez de borrarse (filtro "Descatalogados" en Materiales). El servidor hace el mismo control.

## V1.22 · 2026-12-01
- Panel, Productos y precios: al filtrar por una categoría que tiene subcategorías (Crochet), aparece al lado un segundo filtro con sus subcategorías en orden alfabético (Super Mario, Pokémon…). Si la categoría no tiene, no aparece.
- Con una subcategoría elegida, "Carga rápida" y "Tamaño y material" ya vienen con esa subcategoría puesta.

## V1.21 · 2026-12-01
- Panel, nueva pantalla **Proveedores** (en Catálogo): a quién le comprás filamentos e insumos, con WhatsApp, correo, qué vende y una nota. Muestra cuántos materiales le comprás a cada uno.
- Los proveedores que ya estaban escritos en Materiales aparecen en la lista con el botón "Agregar" para completarles la ficha.
- En Materiales, el campo se llama "Proveedor" y sugiere los de la lista. Si cambiás el nombre de un proveedor, se cambia también en sus materiales.
- Borrar un proveedor sigue la regla de V1.20: si tiene materiales cargados, se descataloga (filtro "Descatalogados", botón Reactivar); si no, se borra. El servidor hace el mismo control y queda en la Auditoría.

## V1.20 · 2026-12-01
- Panel: botón **Borrar** al editar un producto, un cliente o un distribuidor. Si nunca se usó en una venta, se borra. Si ya tiene ventas, no se borra: se **descataloga**. Desaparece de las listas, de la tienda, de Modo feria, de Stock y de las ventas nuevas, pero sus ventas, reportes y comisiones quedan como estaban.
- Los descatalogados se ven con el filtro "Descatalogados" (en Productos y precios y en Clientes). Al editarlos, el botón dice **Reactivar**. Un producto reactivado vuelve oculto en la tienda hasta que se marque "Se muestra en la tienda".
- Un cliente descatalogado que vuelve a comprar en la tienda vuelve solo a la lista. Un distribuidor descatalogado no puede entrar al portal.
- El servidor hace el mismo control: aunque le llegue un borrado, si el producto o cliente está en una venta lo descataloga. En la Auditoría queda como "Descatalogó" o "Reactivó".

## V1.19 · 2026-12-01
- Fotos de productos sin borde blanco: al subir una foto (una sola o con la carga rápida) ahora queda cuadrada recortada al centro, igual a como se ve en la tarjeta de la tienda, en vez de achicarse sobre un fondo blanco.
- Para las fotos ya cargadas con borde: en Productos, marcar los productos y tocar **Quitar borde blanco**. Recorta lo blanco y la deja cuadrada; solo toca las fotos que tienen ese borde en los cuatro lados. Se puede deshacer en el momento.
- La foto del QR de los medios de pago sigue entera sobre blanco (para no cortar el código).

## V1.18 · 2026-12-01
- Panel, subcategorías (como Crochet por personaje: Anime, Naruto, Pokémon…): al crear o editar un producto, la Subcategoría ahora es una lista con las que ya tiene la categoría elegida, en orden alfabético, y la opción "+ Nueva subcategoría…" para crear una. Lo mismo en Carga rápida y en Cambiar categoría.
- Si se escribe una subcategoría nueva que ya existe con otra forma ("pokemon"), se usa la que está ("Pokémon"), para que no se dupliquen en el menú de la tienda.

## V1.17 · 2026-12-01
- Panel, nueva pantalla **Auditoría** (en Administración, con el permiso Accesos): todo lo que se hace en el panel queda guardado con fecha, hora, quién lo hizo y desde qué IP. Pedidos, productos, clientes, stock, gastos, tareas y demás: qué se creó, qué se borró y qué campos cambiaron (por ejemplo "N° 1234 · estado: Recibido → Seña pagada" o "stock: 2 → 5").
- También quedan los ingresos al panel (y los intentos fallidos), cambios de cuentas y contraseñas, la credencial de Mercado Pago, links de cobro, distribuidores, novedades enviadas, respaldos y los pagos que anota Mercado Pago solo.
- Se filtra por usuario, fechas y texto, y se exporta a Excel. Nadie puede editarla ni borrarla desde el panel; el servidor guarda un año. Lo hecho en Modo pruebas aparece marcado "Pruebas".

## V1.16 · 2026-12-01
- Panel, nueva pantalla **Reparto** (en Ventas): se elige quién reparte, se le agregan pedidos sin entregar y se ordenan con flechas. Cada parada lleva la dirección (sale de lo que el cliente escribió en la tienda o de su barrio, y se puede corregir), su WhatsApp y cuánto cobrar. Botón "Abrir ruta en Google Maps" con todas las paradas en orden.
- Quien reparte ve "Mi ruta" en el celular: tocar la dirección la abre en Maps, y "Entregado" pasa el pedido a Entregado (al cliente le llega el aviso como siempre). Se puede deshacer.
- Nuevo permiso de Accesos "Reparto (su ruta)". Una cuenta solo con ese permiso entra directo a su ruta y el servidor solo la deja marcar entregados de sus propios pedidos; la dirección y el WhatsApp los ve únicamente de su ruta.
- Menú del panel reagrupado por tema: Ventas (ventas, cuentas pendientes, reparto, entregas y envíos), Clientes (clientes, distribuidores, WhatsApp, novedades), Catálogo (productos, stock, materiales), Promociones (códigos de descuento, eventos), Administración (estadísticas, usuarios, medios de pago, accesos, respaldos) y Panel Developers.
- Para usarlo: en Usuarios y comisiones, a quien reparte ponerle su cuenta del panel; en Accesos, darle el permiso Reparto.

## V1.15 · 2026-11-30
- Planilla de stock: la columna para completar se llama "Nuevo stock" (antes "Contado") y viene resaltada en el Excel (título azul y celdas amarillas). "Stock en sistema" pasa a "Stock actual". En la planilla impresa, "Nuevo stock" tiene el título en negro y el casillero marcado. Las planillas viejas con "Contado" se siguen pudiendo subir.

## V1.14 · 2026-11-30
- Stock, "Importar inventario": si la columna Contado está vacía, toma lo que se cambió en "Stock en sistema" (antes esa columna se ignoraba y no cambiaba nada). Si están vacías las dos, el stock no se toca.

## V1.13 · 2026-11-30
- Tienda: el botón del inicio vuelve a decir "¿Tenés una idea? Cuéntanos".

## V1.12 · 2026-11-30
- Tienda: el botón del inicio dice "¿Tenés una idea? Contanos" (con "vos", como el resto de la tienda).

## V1.11 · 2026-11-30
- Tienda: el botón del inicio dice "¿Tenés una idea? Cuéntanos".

## V1.10 · 2026-11-30
- Tienda: página **Política de privacidad** (`/privacidad/`) según la Ley 18.331: responsable (razón social y RUT), qué datos se guardan y para qué, con quién se comparten, cuánto tiempo y cómo pedir verlos, corregirlos o borrarlos. Enlace en el pie de la tienda y junto a las casillas de promociones.

## V1.09 · 2026-11-30
- Tienda: página 404 propia. Si alguien entra a una dirección que no existe (por ejemplo aukan3d.uy/algo), ve "Esta página no existe" con el logo y un botón para ir a la tienda, en vez de la tienda sin aviso.
- Web abierta: `robots.txt` (los buscadores no indexan el panel ni el portal) y `sitemap.xml`; descripción y vista previa al compartir el link (WhatsApp, Facebook) con logo y texto; ninguna página se puede meter dentro de otra web y se bloquean cámara, micrófono y ubicación que la tienda no usa.

## V1.08 · 2026-11-30
- Tienda: la barra flotante del pedido ("Ver pedido") lleva un borde blanco para que se distinga en el tema oscuro.
- Tienda: al volver de Mercado Pago aparece una ventana con el resultado ("¡Pago recibido!", "en proceso" o "no se completó"), el número de pedido, el comprobante para descargar y la opción de crear la cuenta. El servidor ahora devuelve a `/?pago=mp` en vez de `#mis-pedidos`.
- Tienda: al crear la cuenta se puede marcar "Quiero enterarme primero de promociones" y queda anotado en Novedades (antes la cuenta prometía promociones pero no anotaba a nadie).
- Servidor (auditoría): el orden "Popular" se calcula una vez cada 10 minutos en vez de en cada visita; aceptar una invitación nunca pisa una cuenta que se creó en el mismo momento con ese usuario.
- Servidor: ya no acepta pedidos desde la copia de GitHub Pages (desactivada); solo aukan3d.uy, www y aukan3d.pages.dev.

## V1.07 · 2026-11-30
- Tienda: invita a crear cuenta sin hacerla obligatoria. Franja "Creá tu cuenta gratis" bajo el encabezado (si la cierran, vuelve a la semana), beneficios en la ventana de cuenta y un aviso más claro en el carrito. Al terminar un pedido sin cuenta, un recuadro destacado ofrece guardarlo en una cuenta nueva con sus datos ya cargados.
- Mercado Pago: una credencial por modo. Modo pruebas usa la suya (solo acepta credenciales de prueba) y el modo normal la de producción. Mientras Modo pruebas no tenga una propia, usa la del modo normal solo si es de prueba.
- Íconos sin fondo negro: favicon, logo e íconos de la app con el círculo recortado (el de iPhone con fondo blanco, porque iOS pinta de negro lo transparente).

## V1.06 · 2026-11-30
- Distribuidores: botón **Invitar** en la columna Portal. Arma un mensaje con un link personal para mandar por WhatsApp; la persona completa sus datos (nombre, WhatsApp, correo, zona) y elige usuario y contraseña. El link sirve una sola vez y vence a los 7 días; una invitación nueva anula la anterior. Se sigue pudiendo usar "Dar acceso" con contraseña temporal.
- Servidor: tabla `invitaciones` (guarda el hash del token, no el token), rutas `/api/admin/distribuidores/invitar` y `/api/dist/invitacion`.

## V1.05 · 2026-11-30
- Servidor: acepta pedidos y panel desde el dominio propio https://aukan3d.uy (y www).

## V1.04 · 2026-11-30
- Panel, Productos > Categorías: cada categoría en una sola línea, con los botones alineados en columnas.

## V1.03 · 2026-11-30
- Tienda, Ordenar: De la A a la Z, De la Z a la A, Menor precio, Mayor precio y Popular (lo más vendido; es el orden de entrada).
- Servidor: `/api/tienda` suma `populares` (ids de los productos más vendidos, sin cantidades).

## V1.02 · 2026-11-30
- Panel, Productos > Categorías: en cada categoría se elige la foto que muestra el menú de la tienda (o "automática": la del primer producto con foto).
- Servidor: el catálogo (`productos.csv`) suma la columna `portada`.

## V1.01 · 2026-11-30
- Panel: con varios grupos del menú abiertos, la barra lateral se desplaza sola. Antes el fondo negro y la línea de color (naranja en modo pruebas) se cortaban a la altura de la pantalla.

## V1.00 · 2026-11-30
- Panel, Productos: el botón "Carga rápida" va en verde.

## V0.99 · 2026-11-30
- Panel: los botones de cada pantalla siguen siempre el mismo orden: Añadir, Revisar, Importar, Exportar. Productos: + Producto, + Categoría, Carga rápida · Categorías, Tamaño y material · Importar Excel, Exportar Excel. Inventario: Imprimir planilla, Importar inventario, Planilla a Excel. Distribuidores: + Distribuidor, Ver el portal.

## V0.98 · 2026-11-30
- Tienda (menú opción A): en la computadora el buscador va en la barra de arriba, entre el logo y "Mi cuenta". Al escribir desde otra pantalla vuelve al catálogo y baja hasta los resultados. En el celular queda donde estaba.

## V0.97 · 2026-11-30
- Panel, Productos: los botones van en tres grupos. Excel (Importar, Exportar), Revisar (Categorías, Tamaño y material) y Agregar (Carga rápida, + Categoría, + Producto). Vuelve el botón "Categorías" para ver la lista.

## V0.96 · 2026-11-30
- Panel, Productos: el botón "Categorías" pasa a ser "+ Categoría" (azul, al lado de "+ Producto") y abre directo la creación. "Volver" lleva a la lista de categorías para renombrar o sumar productos.

## V0.95 · 2026-11-30
- Tienda: el menú de categorías "opción A" queda fijo para todos (`menu: "a"` en `config.js`).

## V0.94 · 2026-11-30
- Tienda: menú de categorías "opción A" para mostrar al cliente, con `?menu=a` en la dirección (o `menu: "a"` en `config.js`). Un botón "Categorías" abre un panel grande: categorías con su cantidad, subcategorías de la que se señala, una foto destacada y "Ver todo". Eventos, Galería, Nosotros y Preguntas quedan a la derecha. En el celular baja como acordeón, con las páginas al pie.
- Tienda: categorías y subcategorías en orden alfabético (también en el menú de siempre).

## V0.93 · 2026-11-30
- Panel, Estadísticas > Visitas: visitas por día (o por mes), de dónde llegan (Instagram, Facebook, WhatsApp, Google, TikTok, directo u otros), celular o computadora, productos más vistos con cuántos se vendieron, pedidos web y conversión del período.
- Tienda: avisa una visita por sesión (con el sitio de origen o el `utm_source` del link) y cada producto abierto una vez por sesión.
- Servidor: `POST /api/visita` (límite por IP) y `GET /api/admin/visitas` (permiso Estadísticas). Tabla `visitas` con contadores por día: no guarda IP, ni quién entró, ni usa cookies.

## V0.92 · 2026-11-30
- Panel, Productos > Categorías: lista de categorías con su cantidad de productos. Desde cada una, "Agregar productos" (arranca mostrando los que no tienen categoría) y "Renombrar" (si el nombre ya existe, las junta). "+ Nueva categoría" la crea eligiendo sus productos.
- Panel, Productos: con productos marcados, "Cambiar categoría" los pasa todos a una categoría (existente o nueva), con subcategoría opcional.
- El filtro de categorías se actualiza solo y suma "Sin categoría (N)" cuando hay productos sin categoría. Todo se puede deshacer.

## V0.91 · 2026-11-30
- Panel, ficha técnica del producto: "Colores que usa". Se eligen tocando una paleta (colores comunes, los de los filamentos cargados en Materiales y los ya usados en otras figuras) o se escribe otro. La cantidad de colores se completa sola.
- Tienda: si "Colores" está marcado para mostrarse, la ficha nombra los colores ("Colores: Rojo, Amarillo y Verde agua") en lugar de dar solo la cantidad.

## V0.90 · 2026-11-30
- Panel, Administración > Eventos: se cargan los eventos con nombre, primer y último día, horario, lugar, ubicación para el mapa, dato destacado y afiche (se achica solo, sin recortar). Se puede marcar "Ya pasó" o "No mostrarlo en la tienda". Debajo de las fechas se ve cómo las lee el cliente ("12 y 13 de diciembre").
- Tienda, Eventos: los próximos siguen arriba (y el primero en el inicio). Nueva sección "Eventos pasados" con el afiche, las fechas con el año y el lugar. Un evento pasa ahí solo al terminar su último día, o antes si se marca en el panel.
- El evento de `config.js` (Friki Fest) aparece como pasado. Si se edita en el panel, la versión del panel lo reemplaza.
- Servidor: colección `eventos` (la escribe quien tiene Mensajes), `/api/tienda` suma los eventos y los afiches se sirven en `/api/fotos/evento/<id>.webp`.
- Respaldo a Excel: las fotos subidas al panel salen como "(foto subida al panel)", porque Excel corta las celdas largas.

## V0.89 · 2026-11-30
- Tienda: banda "Enterate antes que nadie" con el botón "Quiero recibir novedades". El cliente elige por dónde (WhatsApp, correo o avisos en su celular o compu) y marca que acepta recibirlas. Se puede dar de baja desde el mismo botón.
- Panel, Administración > Novedades a clientes: quiénes se anotaron y por qué canal, una novedad con textos de ejemplo (feria, promoción, producto nuevo) y tres formas de mandarla. A los celulares llega sola como notificación. Por WhatsApp se abre el mensaje listo para cada cliente, con su nombre. Por correo se abre el programa de correo con todos en copia oculta. Queda el historial de lo enviado, y se puede dar de baja a alguien.
- Panel: el aviso de tarea nueva llega al celular o la compu del resto del equipo aunque el panel esté cerrado, si dieron permiso desde la campana ("Avisarme aunque el panel esté cerrado").
- Servidor: colecciones `suscriptores` y `novedades`, rutas /api/novedades y /api/novedades/baja (tienda) y /api/admin/novedades y /api/admin/push/alta (panel). Los datos de los anotados solo los ve quien ve clientes.
- WhatsApp y correo no salen automáticos: para eso hace falta la API de WhatsApp de Meta y un dominio propio con un servicio de correo.

## V0.88 · 2026-11-30
- Portal de distribuidores en /distribuidores/: el distribuidor entra con su usuario, ve todos los productos con su precio (y el de la tienda tachado), elige cantidades y manda el pedido. Ve cuánto le falta para el próximo descuento por cantidad y el estado de sus pedidos.
- Panel, Distribuidores: columna "Portal" (para quien tiene permiso de Accesos) con "Dar acceso", "Nueva contraseña" y "Quitar". Al crear el acceso arma el mensaje con el enlace, el usuario y una contraseña temporal para mandar por WhatsApp. Al entrar, el distribuidor elige su propia contraseña.
- Los pedidos del portal llegan a Ventas como pedidos nuevos (campana), con origen "Distribuidor". El servidor recalcula los precios con la tarifa: nunca usa los que manda el navegador.
- Las cuentas del portal no entran al panel y las del panel no entran al portal.

## V0.87 · 2026-11-30
- Panel, Ventas > Distribuidores: tiendas que revenden los productos, con su tarifa (descuento sobre el precio de la tienda) y hasta tres tramos de descuento por cantidad. Muestra pedidos, unidades, lo vendido y la ganancia de cada uno, por mes, año o todo.
- Nueva venta: al elegir un distribuidor como cliente, los precios salen solos con su tarifa y el descuento por cantidad, y el origen queda en "Distribuidor".
- Demo: un distribuidor de ejemplo y costos de ejemplo en los productos (40 % del precio) para ver ganancias.

## V0.86 · 2026-11-30
- Panel, Producto: bloque "Ficha técnica" con peso (gramos), filamento (metros), tiempo de impresión (horas y minutos) y cantidad de colores. El tipo de material es el campo Material de siempre, ahora con sugerencias (PLA, PETG…).
- Producto: "Materiales que usa", para elegir los cargados en Catálogo > Materiales. La descripción del producto no cambia.
- Producto: casillas "Se ve en la tienda" para elegir qué datos de la ficha ve el cliente.
- Tienda: en el detalle del producto aparece el botón "Ficha técnica" con solo esos datos. El servidor manda a la tienda únicamente los datos marcados.

## V0.85 · 2026-11-30
- Panel, Catálogo > Materiales: filamentos y otros insumos (pegamento, argollas, pintura…) con tipo de material, color, distribuidor donde se compró, costo de compra, unidad (kg, g, m, ml o unidades), stock y mínimo. Filtro "Por agotarse".
- Aviso en el panel principal cuando un material queda por debajo del mínimo.
- El costo de los materiales solo lo ven quienes tienen permiso de Productos o Estadísticas, igual que el costo de los productos. Servidor: nueva colección `materiales`.

## V0.84 · 2026-11-30
- Panel: nueva sección "Tareas pendientes", arriba de todo en el menú, con un contador de lo que falta. Cualquiera del equipo con permiso de Ventas, Feria, Cuentas pendientes o Productos carga una tarea (qué hacer, tipo: Impresión, Enviar modelo u Otro, para cuándo y detalle) y la marca como hecha. Se ve quién la cargó y quién la terminó.
- Aviso: cuando otra persona carga una tarea, al resto le aparece el aviso en el panel y, si dieron permiso desde la campana, una notificación del navegador. El panel principal muestra "N tareas por hacer".
- Servidor: nueva colección `tareas` (se despliega sola al mergear).

## V0.83 · 2026-11-30
- Modo feria, Abrir caja: campo "Evento o feria" (sugiere los eventos de la tienda y los ya usados). Cada venta de esa caja queda con el evento, que sale en el resumen de la caja, en el cierre por WhatsApp y en el CSV de ventas.
- Modo feria: "Resultados por evento" junta las cajas con el mismo nombre (una feria de dos días son dos cajas): días, ventas, unidades y total.
- Modo feria: al elegir una categoría aparecen sus familias (subcategorías, por ejemplo Anime o Dragon Ball) para filtrar.
- Modo feria, Ticket: descuento por porcentaje, por monto fijo o eligiendo un código de descuento activo (los de Catálogo > Códigos de descuento). El ticket muestra subtotal y descuento; la venta guarda el renglón del descuento y, si fue un código, cuenta como un uso.

## V0.82 · 2026-11-30
- Usuarios y comisiones: cada vendedor puede ligarse a su cuenta del panel ("Cuenta del panel", ej. jhoan). Cuando esa cuenta carga una venta o abre la caja de la feria, el vendedor queda fijo en su nombre y la venta lleva su comisión (10 % por defecto).
- Botón "Detalle" por vendedor: cada venta del mes con su total, el % y cuánto es la comisión en plata, con "Descargar CSV". Arriba, "Descargar CSV del mes" con las comisiones de todos.
- El total "A liquidar" redondea venta por venta, igual que el detalle, para que los dos números coincidan.

## V0.81 · 2026-11-30
Primera tanda de la lista de mejoras del cliente.
- Panel, Nueva venta y Modo feria: se pueden cargar más de 99 unidades por producto (hasta 9999) y el total se calcula bien. Antes el campo mostraba, por ejemplo, 150 pero calculaba con 99. La tienda web sigue con 99 por producto.
- Nueva venta: campo "¿De dónde vino?" (Instagram, Facebook Marketplace, WhatsApp, TikTok, Recomendación, Otro). Se ve en la lista, en el detalle y en Estadísticas ("Ventas por origen").
- Ventas y pedidos: filtro por rango de fechas (Desde / Hasta) y botón "Descargar CSV" con lo que se ve filtrado. El CSV abre en columnas en Excel.
- Productos y Carga rápida: la categoría se elige de una lista, con "+ Nueva categoría…" para crear una.
- Tienda: más aire entre el menú y el inicio, y botón "¿Tenés una idea? Contanosla" que abre WhatsApp con el mensaje empezado.
- Celular: los campos usan letra de 16 px para que el teléfono no haga zoom solo al tocarlos. El zoom con los dedos sigue funcionando a propósito (accesibilidad).

## V0.80 · 2026-11-28

- Respaldos: en modo pruebas ya no aparece "Hacer un respaldo ahora" (los respaldos son solo de la base real y el botón daba error).

## V0.79 · 2026-11-28
- Arreglos de las auditorías V0.78 (informe en la carpeta auditorias): el respaldo saca las fotos y arma el JSON en la base, sin parsear cada registro, para no pasarse del tiempo de CPU del plan gratis. Textos de avisos sin palabras sueltas.

## V0.78 · 2026-11-28
- Respaldo automático semanal: cada lunes a las 03:00 (Montevideo) el servidor guarda una copia de la base real (sin fotos subidas, contraseñas ni credencial de Mercado Pago). Quedan las últimas 8.
- Panel, Administración > Respaldos: lista de copias con "Bajar Excel" (una hoja por cada parte de la base, con nombres de clientes, medios y vendedores en texto) y "Hacer un respaldo ahora".
- Panel principal: aviso "Hay un respaldo nuevo" hasta que se baja en esa PC.

## V0.77 · 2026-11-28
- Modo feria: al cerrar la caja aparece el resumen del cierre para compartir: ventas por medio de pago, lo más vendido, efectivo (inicial, cobrado, retiros, lo que tendría que haber, contado) y la diferencia. Botones "Compartir por WhatsApp", "Copiar" e "Imprimir o PDF".
- Cajas anteriores: botón "Resumen" para volver a ver o mandar el cierre de cualquier caja.

## V0.76 · 2026-11-28
- Stock mínimo por producto: se carga en la columna "Mínimo" de Stock o en el formulario del producto. Los que tienen menos que el mínimo se marcan en ámbar y tienen su filtro "Bajo el mínimo".
- Panel principal: alerta "Stock bajo" con enlace directo a esos productos.

## V0.75 · 2026-11-28
- Tienda: los productos con stock hecho muestran "Listo para entregar" en la tarjeta y en el detalle (el servidor publica solo qué productos tienen stock, no cuántos).
- Tienda: en los demás, "Avisame cuando esté listo para entregar": el cliente deja nombre y WhatsApp.
- Panel, Stock: "Clientes que pidieron aviso", por producto. Cuando el producto tiene stock aparece "Avisar por WhatsApp", con el mensaje y el enlace directo al producto ya armados. El aviso queda marcado como enviado. Panel principal: alerta cuando hay clientes para avisar.
- Tienda: enlace directo a un producto con ?p=ID.

## V0.74 · 2026-11-28
- Códigos de descuento: nueva pantalla del panel (Catálogo > Códigos de descuento) para crear códigos por porcentaje o monto fijo, con vencimiento, máximo de usos y pausa. Muestra los usos y cuánto se descontó.
- Tienda: en el carrito, "¿Tenés un código de descuento?". El servidor lo valida (existe, activo, sin vencer, con usos disponibles) y lo vuelve a aplicar al hacer el pedido. El descuento queda como un renglón del pedido, así el total, la seña, el comprobante y los reportes ya lo restan.
- Con descuento y pago total, Mercado Pago recibe un solo renglón por el total (no acepta montos negativos).

## V0.73 · 2026-11-28
- Panel, Productos: botón "Carga rápida" para cargar muchos productos de una vez. Paso 1: elegir o arrastrar fotos (una foto = un producto, el nombre sale del archivo) y/o pegar una lista "nombre; costo; stock", con categoría y subcategoría para todos. Paso 2: tabla para revisar nombre, costo, ganancia, precio y stock, con ganancia, redondeo y material para todos. Marca en ámbar los que quedan sin costo ("Consultar") y los nombres que ya existen. Hasta 60 por tanda.

## V0.72 · 2026-11-28
- Reseñas en la tienda: cada producto muestra sus estrellas en la tarjeta y las opiniones en el detalle, y el inicio tiene la sección "Lo que dicen nuestros clientes". Solo se publica el primer nombre del cliente (nunca el número de pedido ni el WhatsApp).
- Panel, Reportes > Reseñas: botón "Ocultar en la tienda" / "Mostrar en la tienda" por reseña.
- Arreglo: el aviso de abajo de la tienda ("Quitaste…", "¡Gracias!…") quedaba pisado por el aviso de estado de Mis pedidos desde V0.48.

## V0.71 · 2026-11-28
- Panel en el celular: el botón "Volver a producción / Pasar a pruebas" y la versión pasaron al pie del Menú. Así el encabezado queda en una sola fila también en modo pruebas (antes el logo quedaba solo arriba) y la versión se ve.

## V0.70 · 2026-11-28
- Panel en el celular: botón "Menú" arriba a la derecha que abre las secciones con los mismos grupos plegables de la PC (antes era una tira de 17 secciones que se deslizaba de costado). Elegir una sección lo cierra. El encabezado queda en una sola fila (logo, tema, campana, Salir y Menú).

## V0.69 · 2026-11-28
- Arreglos de las auditorías V0.68 (ponytail, seguridad e impeccable; informes en la carpeta auditorias).
- Modo feria con QR: el QR espera a que la venta llegue al servidor (antes, si coincidía con un guardado en curso, podía decir "La venta no llegó al servidor"). Una venta cobrada por Mercado Pago ya no ofrece "Deshacer".
- Guardados grandes (ej. un Excel de más de 500 productos) se mandan en partes y no quedan trabados; el servidor consulta de a 90 ids (límite de D1). Hay que volver a subir el servidor (se sube solo).
- Stock en el celular: se ve la columna de stock con − y + (antes quedaba fuera de la pantalla).
- Contraste: "Modo feria" seleccionado en el menú y los textos de ejemplo de los campos.

## V0.68 · 2026-11-28
- Tienda, carrito: el encabezado "Tu pedido" ya no queda tapado por los campos al bajar, y en el celular el carrito ocupa todo el ancho (antes quedaba una franja de la tienda a la izquierda).
- Tienda: al entrar por un link a Eventos o Preguntas frecuentes el título ya no queda escondido abajo del encabezado.
- Tienda: "seña del 50 %" no se corta dejando el "%" solo en otra línea.
- Panel, Entregas y envíos: ejemplos más cortos para que no se corten en el celular.

## V0.67 · 2026-11-28
- Medios de pago con íconos (efectivo, banco/transferencia, Mercado Pago, tarjeta y uno genérico para los demás), según el nombre. Se ven en Medios de pago y en los botones de "Cómo paga" del Modo feria.

## V0.66 · 2026-11-28
- Cobro con QR: al confirmarse el pago aparece un check verde grande. En Modo feria la ventana queda 10 s con "Cerrar (10…)" y se cierra sola; se puede cerrar antes. Ya no quedan a la vista "Ya pagó" ni "Cancelar cobro" después de pagar.

## V0.65 · 2026-11-28
- Modo feria: al cobrar con Mercado Pago aparece el QR por el total y el panel espera a que el cliente pague. Cuando Mercado Pago confirma, la venta se cierra sola (con los botones de comprobante). "Cancelar cobro" borra la venta y deja los productos en el ticket; "Ya pagó: anotar a mano" sirve si el aviso de Mercado Pago tarda.
- Servidor: las cuentas con permiso de Modo feria pueden generar el QR de cobro.

## V0.64 · 2026-11-28
- Ticket de 80 mm pensado para impresora térmica (rollo 80 mm, 72 mm imprimibles): todo en negro puro, letra más grande, logo en blanco y negro, márgenes de 4 mm a los costados y el largo justo para el contenido (no gasta los 297 mm del rollo).

## V0.63 · 2026-11-28
- Panel principal: "Últimas ventas" suma la columna Comprobante (A4 o ticket de 80 mm), igual que Ventas y pedidos. Se imprime o se guarda como PDF.

## V0.62 · 2026-11-28
- Menú del panel: los grupos arrancan plegados. Se ve abierto solo el de la pantalla actual y los que abras vos (se recuerda en ese navegador).

## V0.61 · 2026-11-28
- Menú del panel: los grupos (Ventas, Catálogo, Administración, Panel Developers) se pliegan y despliegan tocando el título, con una flechita. Se recuerda en ese navegador, y el grupo de la pantalla abierta siempre queda desplegado. En el celular el menú sigue siendo la barra de arriba, sin grupos.

## V0.60 · 2026-11-28
- Excel separado por pantalla. El Excel de "Productos y precios" ya no trae la columna Stock, y al importarlo nunca cambia el stock. "Importar inventario" (Stock) solo cambia el stock, por ID, con la columna Contado: no toca precios, costos ni nombres y no crea productos.

## V0.59 · 2026-11-28
- Stock: los botones se llaman "Planilla de stock a Excel" e "Importar inventario".

## V0.58 · 2026-11-28
- Panel: "Productos y stock" se separa en dos pantallas. "Productos y precios" tiene catálogo, costo, precio, ganancia, cambio de precios en masa, Excel, y tamaño y material. "Stock" tiene las unidades con + y −, el valor al costo y de venta, y la planilla de conteo (Excel, imprimir y "Subir conteo"). La ventana Inventario pasa a ser la pantalla Stock. Las dos usan el permiso "Productos y stock".

## V0.57 · 2026-11-28
- Panel: en las ventanas largas (Inventario, Importar, Cambiar precios) los botones de abajo quedaban cortados. Ahora quedan fijos y completos abajo, con una línea arriba, y en el celular la tabla se desliza adentro sin empujar la ventana.

## V0.56 · 2026-11-28
- Panel: "Reportes y gastos" pasa a llamarse "Estadísticas" (menú, título y permisos).

## V0.55 · 2026-11-28
- Reseñas: en "Historial de compras" de la tienda, cada pedido entregado pide de 1 a 5 estrellas y un comentario opcional. Se envía con el número y el WhatsApp del pedido (servidor: POST /api/resenas, solo pedidos entregados, una por pedido).
- Panel: pestaña "Reseñas" en Reportes (promedio, cuántas de cada estrella y lo que dicen, con link al pedido) y la reseña dentro del detalle del pedido.
- Mensaje de WhatsApp "Entregado": dato nuevo "Link para la reseña" (lleva al historial de la tienda), incluido en el texto original.

## V0.54 · 2026-11-28
- Productos: costo y ganancia (% sobre el costo). En la ficha, el costo y la ganancia calculan el precio, y el precio recalcula la ganancia. La lista muestra costo, precio y ganancia, con el filtro "Sin costo cargado".
- Productos: casillas para marcar varios (o todos los del filtro) y "Cambiar precios": precio con un % de ganancia sobre el costo, subir o bajar un % el precio actual, o cargar el mismo costo. Redondeo hacia arriba a $10, $50 o $100, vista previa y deshacer.
- Inventario: unidades en stock valorizadas al costo y a precio de venta. Planilla de conteo para imprimir o bajar en Excel; la columna Contado se sube con Importar Excel y pasa a ser el stock.
- Exportar e importar Excel con todos los productos (reemplaza "Descargar CSV"). Al importar se ve qué cambia antes de aplicar; las filas sin ID son productos nuevos y no se borra nada.
- Reportes y gastos en pestañas: Resumen, Ventas, Productos y márgenes (ganancia por producto con el costo cargado) y Gastos (con la ganancia después de gastos).
- Menú: Mercado Pago y Base de datos pasan al grupo "Panel Developers".
- Servidor: el costo no lo ven las cuentas sin Productos ni Reportes (feria, ventas), y si guardan un producto el costo se conserva. La tienda no lo publica. Se sube solo al mergear.

## V0.53 · 2026-11-28
- Panel: pantalla "Entregas y envíos" (retiro en Montevideo, agencias, costo y demora) con vista previa; la tienda la muestra en la pregunta "¿Realizan envíos?", en la ayuda de la entrega y al elegir "Envío por agencia" (servidor: GET /api/tienda, solo esos datos y los del negocio).
- Panel: "Tamaño y material" carga esos datos a una categoría o subcategoría entera de una vez (por defecto solo donde faltan). Filtro "Sin tamaño o material" y el dato visible en la lista de productos.

## V0.52 · 2026-11-28
- Mensajes de WhatsApp: los datos se ven como etiquetas con su nombre dentro del texto ("Nombre del cliente", "Lo que pidió"…) y se agregan tocando "+ dato" donde está el cursor. Datos nuevos: lo que pidió, entrega, lo que pagó, lo que debe, nombre del negocio, dirección, horario y redes (estos cuatro se cargan en "Datos del negocio"). Mensajes de varias líneas; una línea que solo tenía datos vacíos no se manda.
- Script `subir-servidor.bat` (en la carpeta de Rodrigo) y acción de GitHub "Subir servidor": con los secretos CLOUDFLARE_API_TOKEN y CLOUDFLARE_ACCOUNT_ID, el servidor se sube solo al mergear cambios de api/.

## V0.51 · 2026-11-28
- Panel: nueva pantalla "Mensajes de WhatsApp" (Administración). Un texto por paso (seña, pago total, impresión, listo, entregado), con etiquetas {nombre}, {numero}, {total}, {saldo} y {resta}, vista previa, activar/desactivar y volver al original. "Avisarle por WhatsApp" usa esos textos. Permiso nuevo "Mensajes".
- Panel: el cobro con QR suma "Enviar por WhatsApp" (abre el chat del cliente con el link de pago) y "Copiar link".
- Comprobantes (tienda y panel): logo redondo, sin el recuadro negro.
- Arreglo: el link de WhatsApp quedaba mal armado con números guardados como "+598 9…".
- Seguridad (auditoría V0.50): una cuenta con Accesos no puede dar la base real si no entra a ella ni tocar cuentas con más permisos (S1); los pagos de la base de pruebas usan la referencia AUKAN-P- y no se anotan en la real (S2); límite de pedidos por IP (S3); sin Ventas/Clientes/Reportes los clientes llegan sin WhatsApp ni correo y sin gastos (S4); el panel no se puede abrir dentro de otra página (_headers).
- Diseño (auditoría V0.50): pasar a "En impresión" sin ningún pago pide un segundo toque; la campana cuenta solo la última semana; Mis pedidos sin textos repetidos; en Accesos se pueden borrar las cuentas desactivadas; contraste de la campana y el avatar; el botón de WhatsApp de la tienda ya no tapa el pie.
- Código: se borró apps-script/ (ya no se usaba) y el README quedó al día; las tablas nuevas se crean una sola vez por instancia; los pedidos sin pagar se borran a los 7 días; localhost salió de la configuración de producción. Hay que volver a subir el servidor.

## V0.50 · 2026-11-28
- Arreglo: con el servidor sin actualizar (o una sesión abierta antes de V0.49) admin y dev quedaban sin secciones. Ahora las cuentas fijas tienen todo aunque el servidor no mande permisos.
- Tienda instalable como app (manifest e íconos) y avisos push: con permiso, el aviso de cambio de estado llega aunque la tienda esté cerrada. En iPhone, desde la app agregada a inicio. Las claves se crean solas en el servidor.
- Servidor: /api/push/clave, /api/push/alta y /api/push/ultimo; al avanzar el estado de un pedido (panel o pago de Mercado Pago) manda el push. Hay que volver a subir el servidor.

## V0.49 · 2026-11-28
- Panel: nueva pantalla Accesos al panel (administrador y dev). Crear cuentas con usuario, nombre, correo, base (solo pruebas, solo real o ambas) y secciones permitidas; reiniciar contraseña (temporal, se ve una vez) y desactivar (corta la sesión al instante). Botón "+ Probador": cuenta solo para pruebas con todo el día a día, sin Mercado Pago, Base de datos ni Accesos.
- Panel: el menú muestra solo las secciones permitidas y el servidor también lo controla. Quien entra con contraseña temporal tiene que elegir una nueva.
- Panel: al cambiar el estado de un pedido aparece "Avisarle por WhatsApp" con el mensaje armado para el cliente.
- Hay que volver a subir el servidor. La verificación por mail queda para cuando haya dominio propio.

## V0.48 · 2026-11-28
- Tienda: avisos al cliente cuando Aukan3D cambia el estado de su pedido (seña o pago recibido, en impresión, listo, entregado). Campana arriba con los avisos nuevos y, si el cliente lo permite, notificación del dispositivo mientras la tienda esté abierta. El estado se consulta al entrar, al volver a la pestaña y cada minuto.
- Tienda: cada pedido en Mis pedidos muestra lo pagado (seña o total, saldo) y cada pago; los de Mercado Pago con su número de operación. El comprobante suma la sección Pagos.
- Servidor: /api/pedidos/estado devuelve también los pagos del pedido (fecha, monto y N° de operación de Mercado Pago). Hay que volver a subir el servidor.

## V0.47 · 2026-11-28
- Panel: menú lateral más legible (letra normal en vez de mayúsculas angostas, más contraste) y títulos de sección en celeste con una línea al costado para separar mejor Ventas, Catálogo y Administración.

## V0.46 · 2026-11-28
- Panel: el estado y el número de operación de Mercado Pago quedan compactos en la lista (la pastilla ya no se estira y el número va como texto chico debajo).

## V0.45 · 2026-11-28
- Panel: los pagos de Mercado Pago muestran su número de operación (en la lista de ventas, en el detalle del pedido y en la hoja impresa). Se toca para copiarlo y buscarlo en Mercado Pago, en Actividad.

## V0.44 · 2026-11-28
- Tienda: el botón de Mercado Pago abre el pago en la misma pestaña, y al terminar vuelve ahí (a Mis pedidos) en vez de dejar una pestaña nueva.

## V0.43 · 2026-11-28
- Mercado Pago: el link de pago ya no lleva el mail del cliente. Con una cuenta de prueba, un mail real hacía fallar el pago con "Una de las partes con la que intentas hacer el pago es de prueba".

## V0.42 · 2026-11-28
- Mercado Pago: el nombre largo de la cuenta ya no se sale de su recuadro (los recuadros de números cortan el texto largo en vez de desbordar).

## V0.41 · 2026-11-28
- El pedido de la tienda se paga antes de entrar: con link de Mercado Pago queda en espera y no aparece en el panel. Cuando Mercado Pago confirma el pago entra como pedido nuevo (campana y aviso), ya en Seña pagada o Pagado. Si no hay credencial de Mercado Pago, el pedido entra igual para no perderlo.
- Tienda: botón "Hacer pedido y pagar" y pantalla "Último paso: pagá con Mercado Pago".
- Panel: un pedido con seña que ya no tiene saldo se muestra "Pagado" (antes seguía en "Seña pagada").

## V0.40 · 2026-11-28
- Mercado Pago en el panel (Administración → Mercado Pago, igual para admin y dev): estado de la cuenta, modo prueba o producción, carga de la credencial (queda solo en el servidor) y últimos 30 cobros cruzados con su pedido.
- "Cobrar con QR" en el detalle del pedido: QR de Mercado Pago por la seña (50 %) o el total/saldo. Cuando Mercado Pago confirma, el pago se anota solo y la ventana muestra "¡Pago recibido!".
- Aviso automático de Mercado Pago (webhook `/api/mp/aviso`): cada pago aprobado se anota en su pedido una sola vez y el panel avisa "Mercado Pago confirmó el pago".
- Tienda: el botón es "Hacer pedido" (ya no abre WhatsApp: el pedido llega solo al panel) y después se paga con Mercado Pago. Al terminar de pagar vuelve a "Mis pedidos".
- Portada: texto al medio y un perrito a cada lado.

## V0.39 · 2026-11-27
- Ventas: cada fila tiene los botones "A4" y "80 mm" para elegir el formato al imprimir, sin abrir el pedido.

## V0.38 · 2026-11-27
- Reportes, "Por tipo": un tipo con ventas solo en dólares (por ejemplo una venta en persona en USD) ahora aparece con su monto en USD; antes no se mostraba.
- Prueba de punta a punta contra la tienda publicada y la base de pruebas real (`probar-compras.bat`, fuera del repo), con un seguro que corta cualquier escritura a la base real.

## V0.37 · 2026-11-27
- Imprimir en A4 o en ticket de 80 mm (impresora térmica): botones en el detalle del pedido y en la última venta de Modo feria. El ticket ajusta su largo al contenido y muestra recibido y vuelto. El botón "Imprimir" de la lista usa el último formato elegido.
- Base de datos (solo usuario dev, en Administración): tamaño de la base real y la de pruebas contra los 500 MB del plan gratis y registros por tipo. Servidor: `GET /api/admin/estado`.
- Registrar pago en un pedido con seña propone el 50 % (antes proponía el total y lo dejaba pagado de una).
- Tienda: "Mis pedidos" trae el estado también al entrar a la sección o volver a la pestaña, no solo al recargar.
- Probado de punta a punta con 14 escenarios (compras con y sin cuenta, envío, seña y total, límite por WhatsApp, cobros en USD, feria con caja, reportes y dos pestañas del panel).

## V0.36 · 2026-11-27
- Revisión de textos cortados y encimados en tienda y panel (PC, tablet y dos tamaños de celular):
  - Arriba en el panel, "Administrador" y "Vista previa…" salían pegados (desde la campana); ahora uno debajo del otro. En tablet se oculta el subtítulo para que no se parta.
  - Usuarios: la columna Comisión mostraba "[object Object]%"; ahora el % de cada vendedor.
  - Barras de reportes y panel: los nombres largos pasan a dos líneas en vez de cortarse.
  - Celular chico: estados de las tablas, "Nuevo medio de pago" y los botones de Cuentas pendientes ya no se salen de la pantalla. Gastos muestra la fecha bajo el concepto.
  - "N° 1042" ya no se parte en dos renglones.
- Ortografía: "¡Hola, …!" en los mensajes de WhatsApp, "50 %" igual en todos lados, "…" en los ejemplos y plurales correctos ("1 venta", "1 día").
- La lista de pedidos vistos de la campana es aparte para la base de pruebas.

## V0.35 · 2026-11-27
- Panel, Reportes: período a elegir (día, mes, trimestre, semestre, año o entre fechas) con flechas para ir hacia atrás y adelante, y botón "Hoy".
- Reportes nuevos: ventas por día (o por mes si el período es largo; en un día, la lista de ventas), productos más vendidos, ventas por tipo (tienda web, en persona, feria) y cobrado por forma de pago, todos del período elegido.

## V0.34 · 2026-11-27
- Panel: campana arriba con los pedidos nuevos de la tienda (número rojo, lista, tocar abre el pedido, "Marcar todo como visto"). El título de la pestaña muestra cuántos hay y, si se permite, el navegador avisa aunque estés en otra pestaña.
- Panel: botón "Imprimir" en cada venta y en el detalle del pedido (hoja limpia, sirve para guardar como PDF).
- Tienda: "Mis pedidos" toma el estado que se marca en el panel (servidor: `POST /api/pedidos/estado`, pide número + WhatsApp del pedido y devuelve solo el estado).

## V0.33 · 2026-11-27
- Panel: al volver a la pestaña trae los pedidos nuevos en el momento (además de buscar cada 20 segundos).

## V0.32 · 2026-11-27
- Usuario "dev" con base de pruebas aparte: desde el panel pasa de producción a pruebas y vuelve con un botón. En pruebas se ve una franja naranja y nada afecta los datos reales. La tienda abierta en ese mismo navegador también manda sus pedidos a la base de pruebas (con aviso arriba). El usuario del negocio no puede entrar a pruebas.

## V0.31 · 2026-11-27
- Menú del panel ordenado por grupos (Ventas, Catálogo, Administración). Modo feria queda abajo, separado y destacado.

## V0.30 · 2026-11-27
- Modo feria en el panel de gestión: punto de venta con las fotos del catálogo, buscador y categorías (y "Con stock"). Se toca el producto, se elige cómo paga y se cobra; en efectivo calcula el vuelto con atajos de billetes. Cada venta queda registrada como "Feria", pagada y entregada, y descuenta stock. Con "Deshacer" por si fue un error.
- Control de caja: se abre con el efectivo inicial y quién vende, se anotan retiros o ingresos de efectivo, y al cerrar se cuenta la plata y muestra si falta o sobra. Debajo quedan las cajas anteriores.
- Ventas y pedidos: filtro "Solo feria".
- Sin señal en la feria, las ventas salen con número propio (F + hora) y se suben al servidor cuando vuelve la conexión, mientras la página siga abierta.

## V0.29 · 2026-11-27
- Base de datos real: servidor propio en Cloudflare (Worker + base D1, plan gratis) en `api/`, publicado en https://aukan3d-api.aukan3d.workers.dev.
- La tienda toma el catálogo y manda los pedidos al servidor (los precios se recalculan allá). Cada pedido aparece en el panel de gestión desde cualquier dispositivo, en menos de 20 segundos.
- El panel pide usuario y contraseña al servidor (contraseña cifrada, sesión de 12 horas, límite de intentos). Ventas, clientes, productos, stock, medios de pago, usuarios y gastos se guardan en la base y se ven igual en todas las computadoras y celulares.
- Los números de venta del panel y de la tienda son una sola serie. Las fotos nuevas de productos se publican solas en la tienda.
- "Ver la tienda" en el panel abre la tienda en otra pestaña.
- Sin `apiUrl` en `config.js` todo sigue funcionando como demo (admin / admin y datos de ejemplo en el navegador).

## V0.28 · 2026-11-27
- El panel de gestión muestra la versión (abajo en el menú y en la pantalla de ingreso), la misma que la tienda.

## V0.27 · 2026-11-27
- Puente para la demo: los pedidos que se hacen en la tienda aparecen solos en el panel de gestión (Ventas y pedidos, como "Tienda web", con el cliente creado o encontrado por su WhatsApp), aunque el panel ya esté abierto. Solo ve los pedidos hechos desde el mismo navegador; con la base de datos van a llegar todos.

## V0.26 · 2026-11-27
Cambios aprobados de las auditorías del panel de gestión (`auditorias/admin-v025.md`).
- Los meses y el "hoy" se cuentan con la hora de Uruguay (antes, una venta del último día después de las 21:00 caía en el mes siguiente).
- Nueva venta: al pasar a dólares los precios quedan para poner a mano y al volver a pesos vuelven los del catálogo; "Agregar" ya no muestra un error falso; los productos con el mismo nombre (dos ANGEL, dos PIKACHU) se eligen por número; los precios se redondean a pesos; si se cierra sin guardar, queda como borrador.
- La comisión se guarda en cada venta: cambiar el % de un vendedor no cambia los meses pasados.
- Cambiar el estado de un pedido muestra "Deshacer" (también con la ventana abierta).
- "Entregado" en gris y "Listo para entregar" en verde; etiquetas con mejor contraste.
- Celular: la tabla de ventas entra sin deslizar (el saldo va debajo del total), "Salir" en la barra negra y botones de stock de 44 px.
- Los nombres cortados muestran el nombre completo al pasar el mouse.

## V0.25 · 2026-11-27
Primera versión del panel de gestión (backoffice) en `admin/`, basada en el prototipo de Rodrigo. Pantallas con datos de ejemplo guardados en el navegador; la base de datos viene después.
- Ingreso con usuario y contraseña de muestra (`admin` / `admin`).
- Panel principal: vendido, cobrado y pendiente del mes, pedidos en curso por estado, más vendidos y últimas ventas.
- Ventas y pedidos: los de la tienda web y los hechos en persona o en ferias, en pesos o dólares. Detalle con estado paso a paso, pagos, saldo y botón para escribirle al cliente por WhatsApp. Nueva venta con buscador de productos, seña 50% o pago total y descuento de stock.
- Cuentas pendientes: ventas con saldo de la más vieja a la más nueva, cobrar y recordar por WhatsApp.
- Clientes: compras, total comprado, saldo y última compra.
- Productos y stock: el catálogo de la tienda con stock listo (+ / −), alta y edición, foto optimizada a 600 × 600 WebP y "Descargar CSV" para pegar en la planilla.
- Medios de pago con imagen de QR, usuarios con comisión (10% por defecto) y reportes del mes con gastos, por categoría y por medio de pago.
- Mismos colores que la tienda, modo oscuro y celular.

## V0.24 · 2026-11-27
Cambios aprobados de las auditorías (Ponytail, seguridad de Cloudflare e impeccable).
- Pantalla final honesta: "Falta un paso: mandanos el mensaje" con número de pedido, resumen, los 3 pasos que siguen y "Ya lo mandé". El carrito queda guardado (también al recargar) hasta confirmar. Avisa si el navegador bloqueó WhatsApp o si falló el servidor.
- Cada cuenta ve solo sus pedidos; el comprobante usa solo los datos del pedido. "Cerrar sesión" pregunta si borrar los datos del dispositivo y el ingreso avisa que es una vista previa. El pedido hecho como invitado pasa a la cuenta si la crea después.
- Apps Script: número de pedido propio que no se repite, clave única para Mercado Pago, límite de 5 pedidos cada 10 minutos por WhatsApp y campo trampa para robots.
- Tope de 99 unidades por producto, como en el servidor. La librería del QR se baja solo cuando hay link de pago.
- Celular: menú en una sola fila deslizable y portada más compacta; los productos se ven en la primera pantalla.
- Un solo color principal (azul de la marca) con mejor contraste; botones − / + de 44 px; puntos del carrusel más fáciles de tocar; colores de error legibles en modo oscuro.
- Selector − n + en tarjetas, ficha y carrito; "Deshacer" al quitar un producto; favoritos; ordenar por precio; búsqueda sin acentos, con × y atajo "/"; etiquetas para quitar filtros.
- Carrito: plazo y seña a la vista, ayudas (seña, plazos, entrega), dirección cuando es envío por agencia y mensajes de error propios en los campos.
- Ficha: "Se imprime a pedido · listo en 3 o más días hábiles" y tamaño o material si la planilla los tiene (columnas opcionales `tamano` y `material`).
- Contenido: los eventos pasados se ocultan solos (campo `hasta`), la cantidad de modelos se cuenta sola y se unieron dos preguntas repetidas.

## V0.23 · 2026-11-27
- Comprobante de pedido: botón "Descargar comprobante (PDF)" al terminar el pedido y "Comprobante" en cada pedido de Mis pedidos e Historial. Abre la impresión del navegador con la opción Guardar como PDF. Incluye cliente, dirección, productos, total, seña y saldo (no es una factura).

## V0.22 · 2026-11-27
- La cuenta deja de ser una ventanita: al tocar "Hola, …" se abre un desplegable con Mis pedidos, Historial de compras, Mis datos y Cerrar sesión, y cada uno es una pantalla aparte.
- Ingresar y crear cuenta siguen en la ventanita (ahora se puede desplazar en pantallas bajas); al terminar llevan a Mis pedidos.

## V0.21 · 2026-11-27
- Mis datos: dirección de entrega con Departamento, Ciudad o localidad, Barrio (lista de los 62 barrios si la ciudad es Montevideo) y Dirección.

## V0.20 · 2026-11-27
- Panel de usuario al ingresar: "Mis pedidos" (en curso con estado paso a paso: Recibido, Seña pagada, En impresión, Listo para entregar, Entregado; e historial con "Repetir pedido") y "Mis datos" para editar nombre, WhatsApp, correo y barrio.
- Los pedidos hechos con sesión iniciada quedan en el panel. Botón "Ver con pedidos de ejemplo" para mostrarlo.
- Vista previa: todo se guarda en el dispositivo; el estado real llega con la base de datos.

## V0.19 · 2026-11-27
- Eventos: el mapa se carga recién al abrir la pantalla (cargado oculto, Google lo dibujaba chiquito en una esquina en celulares).

## V0.18 · 2026-11-27
- Foto en grande con carrusel: si viene de un carrusel (galería o ficha del producto), se pasa a las otras con flechas, deslizando o con las teclas ← →, y muestra "2 / 4".

## V0.17 · 2026-11-27
- Galería: Cosplay Anime Fest 2025 (3 fotos) y Friki Fest Solidaria 2026 (4 fotos) con carrusel, como en el sitio. Se agrandan al tocarlas.

## V0.16 · 2026-11-27
- Todas las fotos de la ficha del producto (incluido el carrusel) y de la Galería se agrandan al tocarlas.

## V0.15 · 2026-11-27
- Al agregar un producto, la foto vuela hasta el carrito y el contador late. Mientras vuela, las mascotas miran hacia arriba y vuelven al frente cuando llega.
- Mascotas una arriba de la otra (también en celulares chicos).
- Redes (Instagram, TikTok, Facebook, WhatsApp) en el pie de página, con sus íconos. También en Nosotros.

## V0.14 · 2026-11-27
- Carrusel de fotos en la ficha del producto (se desliza con el dedo, con flechas y puntos). En la columna foto del catálogo se separan varias fotos con |.
- Fotos para Rumi/Zoey/Mira, Mazinger Z y San Expedito (venían en carrusel en el sitio).
- Nueva categoría Ideas personalizadas (9 trabajos) con botón "Consultar" por WhatsApp.
- Inicio como el sitio: "Proyectos personalizados y modelos listos para imprimir", temas y las mascotas.
- El afiche del evento se agranda al tocarlo.

## V0.13 · 2026-11-27
- Próximos eventos: tarjeta en el inicio y pantalla "Eventos" con afiche, fecha, lugar, mapa y botón "Cómo llegar" (copiado del Google Site). Los eventos se cargan en config.js.

## V0.12 · 2026-11-27
- Al pedir se elige "Quiero dar una seña del 50%" o "Lo pago todo", con el monto de cada opción.
- El link y QR de Mercado Pago cobran la seña o el total según lo elegido (el servidor calcula el monto). La planilla guarda el modo y el monto a pagar.

## V0.11 · 2026-11-27
- Galería, Nosotros y Preguntas frecuentes se abren como pantallas aparte (con su propio link y botón Atrás). Elegir una categoría vuelve al catálogo.

## V0.10 · 2026-11-27
- Secciones Galería (fotos de eventos), Nosotros (con redes sociales) y Preguntas frecuentes, copiadas del Google Site.
- En el menú: a la derecha en PC y dentro de "Más" en el celular.
- Elegir una categoría vuelve arriba de la lista.

## V0.09 · 2026-11-27
- Elegir cuántos productos ver: 10, 20 o 50 (recuerda la elección). Paginación cuando hay más productos que eso.
- Contador "1–20 de 161 productos".

## V0.08 · 2026-11-27
- Invitación a crear cuenta más visible en el carrito, con botón "Crear cuenta". Se sigue pudiendo pedir como invitado.

## V0.07 · 2026-11-27
- Se puede pedir sin cuenta. El carrito avisa que no hace falta y ofrece ingresar.
- Después de pedir como invitado se ofrece crear la cuenta con los datos ya cargados.

## V0.06 · 2026-11-27
- Botón de WhatsApp con animación: onda que late y un saludo cada 4 segundos (se apaga si el sistema pide menos movimiento).

## V0.05 · 2026-11-27
- Pago con Mercado Pago: al enviar el pedido se genera el link de pago con el total y su QR (modo prueba; necesita el servidor de pedidos y el token de Mercado Pago).
- El mensaje de WhatsApp incluye el número de pedido y el link de pago.
- Botón flotante de WhatsApp para consultas.

## V0.04 · 2026-11-27
- Categorías en un menú arriba, dentro del encabezado. Crochet se despliega por personaje.
- Se quitan las filas de filtros debajo del buscador.

## V0.03 · 2026-11-27
- Modo claro y oscuro con botón en el encabezado. Arranca según el sistema y recuerda la elección.

## V0.02 · 2026-11-27
- Panel de cuenta: crear cuenta e ingresar (vista previa: se guarda solo en el dispositivo, sin contraseña guardada).
- Los datos de la cuenta completan el formulario del pedido.
- Versión visible en el pie de página.

## V0.01 · 2026-11-27
- Catálogo de 161 productos copiado del Google Site, con 158 fotos.
- Buscador, filtros por categoría y por personaje en Crochet.
- Foto en grande al tocar un producto.
- Carrito con barra fija y pedido por WhatsApp.
- Logo y colores de Aukan3D.
