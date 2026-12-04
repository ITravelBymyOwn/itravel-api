# Etapa 10B · Planner y checkout bilingües

## Alcance

El catálogo contiene los textos iniciales del Planner, las etiquetas de exportación y el encabezado y el campo de Info Chat. Los enlaces de reembolsos, privacidad, términos, cumplimiento y soporte del Planner y del checkout usan la misma selección de idioma. El botón para cerrar el checkout tiene una etiqueta accesible en ambos idiomas. Las rutas y el contenido de las políticas son los publicados para cada idioma.

La comparación de los tres commits de Main divergentes detectó 37 archivos modificados desde el ancestro común. En Preview, 27 eran idénticos y las otras diferencias correspondían a los textos y precios centralizados o a las funciones adicionales de administración, contabilidad, colaboradores y Outreach. Se incorpora Main como segundo padre del commit en Preview después de revisar esas diferencias. Main mantiene su propio despliegue y su configuración de producción.

## Pruebas

- Conservadas 94 cadenas del Planner. Pruebas en Node con DOM simulado para `es-CR`, `en-US` y `pt-BR` inactivo. Verificados idioma activo, titular, cierre accesible, etiquetas y rutas legales.
- Vercel READY para `a9c57b1`. HTTP 200 en Inicio, precios, reembolsos y cumplimiento en ES y EN, Planner para ambas variantes regionales y el catálogo. El HTML de Inicio y precios ya entrega US$11.99 desde el servidor. La API de precio de Main y Preview devolvió US$11.99.
- Prueba manual pendiente con una sesión de QA: abrir el checkout, revisar los enlaces legales y validar un cupón con PayPal Sandbox. La administración conserva sus textos en español.

## Configuración de oferta de prueba

El registro `environment = 'preview'` de `itbmo_offer_settings` se ajustó en Supabase QA. Precio regular de 799 a 1199 centavos de USD. Precio promocional de respaldo de 299 centavos a nulo. Se conservó la asociación con la campaña de QA. El ajuste comparte alcance con los despliegues que consultan esa misma oferta de QA. El precio de producción ya era de 1199 centavos. No se realizó ninguna escritura en Supabase de producción.

Sin migración de esquema. Los cuatro idiomas adicionales permanecen inactivos.

## Próximo bloque

Navegación de marketing, mensajes dinámicos de Planner y checkout, espacios de trabajo, Info Chat y enlaces de afiliados. Las traducciones nuevas se validan por recorrido antes de activar cada idioma.

## Navegación y tutoriales con el mismo diseño

El selector usa una tabla de rutas compartida. En Cómo funciona, conserva el episodio al pasar de ES a EN o de EN a ES. La navegación de una pestaña independiente se queda en su despliegue incluso si el visitante llegó desde otro dominio de ITBMO. Se conservan la estructura de la galería, la línea gráfica, los controles y los videos actuales.

| Paso | Contenido en ES y EN | Capturas requeridas para un idioma nuevo |
| --- | --- | --- |
| 1 | Registro y activación | Alta y acceso con una cuenta de QA. Capturar la confirmación cuando su correo esté localizado. |
| 2 | Configuración de ruta | Capturar el Planner con el mismo caso de prueba, campos, viajeros y fechas. |
| 3 | Preferencias y generación | Capturar el flujo real en Preview, incluidos los estados de espera y recuperación cuando correspondan. |
| 4 | Resultado y entregables | Reusar el itinerario generado en el paso 3. Capturar resultado, PDF y Excel localizados. |
| 5 | Espacios de trabajo | Reusar el mismo itinerario. Capturar Mis viajes, Todas las ciudades, Itinerario y Para tu viaje. |

Las dos galerías declaran cinco videos independientes por idioma, con diez pistas WEBVTT verificadas por cabecera en el repositorio. Falta revisar cada grabación frente a la interfaz vigente. Reutilizar las secuencias sin texto visible cuando baste con localizar la narración y los subtítulos. Capturar pantallas, fechas, correos, documentos y resultados en el idioma publicado. Usar un solo itinerario de QA por idioma para los pasos 3–5. Replicar el encuadre, la identidad visual y el orden de los pasos. Antes de publicar cada idioma, revisar paridad de controles, texto visible, sincronización de subtítulos y legibilidad en móvil y escritorio.

Pruebas en Node: nueve cruces de rutas, incluido el episodio en ambas direcciones, y un caso con marco embebido. Se mantiene ES/EN como única oferta pública hasta que el flujo y su material estén validados en otros idiomas.

## Versiones en alemán, francés, portugués de Brasil e italiano

Precios en Preview ofrece las seis lenguas, con traducción del contenido comercial, metadatos, navegación, preguntas de pago y comparativo. Las nuevas versiones reutilizan la plantilla inglesa y el precio real del entorno. El catálogo distingue estas versiones de la disponibilidad general del idioma para que el resto del producto siga en ES/EN hasta completar su traducción. Los enlaces al Planner y páginas de soporte y legales van a inglés desde las nuevas versiones. Las variantes de Precios se ofrecen solamente en Preview y llevan noindex.

Pruebas locales de las cuatro versiones: textos, paridad de acciones y preguntas, navegación de seis idiomas y preservación del marcador de precio. Pendientes de localización: Inicio y demás páginas, Planner, correos, itinerarios y workspaces, checkout y documentos. Grabación y adaptación de videos tutoriales pospuestas por instrucción del titular.

## Selector y afiliados

El selector del encabezado ofrece nombres nativos y estado activo, con soporte para teclado. Los cuatro idiomas nuevos enlazan a Precios cuando la superficie de partida aún no tiene traducción. Se mantiene el menú móvil y se usa el mismo encabezado base. En Precios, los enlaces a páginas pendientes conservan el destino en inglés.

| Proveedor | Aplicación y evidencia |
| --- | --- |
| Viator | EN, ES, DE, FR, IT y PT-BR en recursos y búsqueda de experiencias. Conservar PID, MCID, medium y campaña. [Documentación de afiliación](https://partnerresources.viator.com/blog/attribution/). [Tienda brasileña](https://www.viator.com/pt-BR/). El código portugués de la API de catálogo que lista Viator es distinto del segmento de la tienda brasileña. |
| GetYourGuide | EN, ES, DE, FR e IT en recursos y búsqueda de experiencias. PT-BR y otros idiomas usan URL inglesa hasta que se valide el mercado. Mantener partner_id, medio y campaña. El proveedor puede seleccionar tienda según geografía. [Documentación de enlaces](https://partner.getyourguide.support/hc/en-us/articles/13981115676061-Deep-links-101). |
| Omio | Las rutas se resuelven con los catálogos EN/ES de ITBMO. Los nuevos idiomas requieren verificar que el enlace afiliado exacto admite la tienda solicitada. [Programa de afiliados](https://www.omio.com/affiliate). |
| 12Go y Bookaway | Integración ES/EN existente. Falta validar cada ruta regional y preservación de parámetros para los cuatro idiomas nuevos. [12Go](https://agent.12go.com/) · [Bookaway](https://www.bookaway.com/affiliates/onboarding). |
| Airalo, Holafly, Discover Cars y Rise & Shield | Conservar los enlaces aprobados hasta validar las variantes exactas y sus redirecciones. Pendiente garantizar EN cuando no exista variante. [Airalo](https://www.airalo.com/m/resources/airalo-affiliate-program) · [Discover Cars](https://www.discovercars.com/affiliate). |

Pruebas locales: 15 casos de resolución de idioma, parámetros y fallback. Las pruebas comprueban la URL de salida, no conversiones registradas por el proveedor. Sitio, Planner y workspaces siguen requiriendo traducción completa en DE, FR, PT-BR e IT. Grabación y adaptación de los videos tutoriales pospuestas.

Acerca de ITBMO se añade a las páginas con seis idiomas en Preview. Conserva la plantilla, permite cambiar idioma en la misma página y enlaza con Precios en el idioma elegido. Se comprobó la cobertura de los nodos de texto y la regresión de las cuatro variantes de Precios.

## Recursos y Colabora en seis idiomas

Recursos y Colabora se renderizan en DE, FR, PT-BR e IT en Preview con sus plantillas compartidas. El selector mantiene la página al cambiar de idioma y preserva el idioma al navegar entre las páginas ya traducidas. Los nueve enlaces de Recursos pasan el locale al motor afiliado existente. Cada adaptador sigue siendo responsable de aplicar una variante compatible y preservar la atribución. Colabora conserva el formulario, sus validaciones y entrega; sus estados visibles y campos se tradujeron. Los textos de correo no cambian en este bloque.

Pruebas locales: ocho variantes, cobertura de textos, JSON estructurado, nueve enlaces de afiliación por variante de Recursos y estados del formulario sin enviar propuestas. Pendientes: Inicio, páginas de destinos y guías, soporte y legal, Planner, checkout, workspaces, correos y entregables. Videos tutoriales pospuestos.

## Administración en español

Contabilidad y Outreach declaran ES. El portal de colaboradores comparte una vista externa e interna. Al detectar el rol administrador, abre la vista en español antes de mostrar datos o controles, incluso desde una sesión con preferencia EN. Se oculta el selector en administración y en el acceso a Contabilidad, sin alterar la preferencia externa almacenada ni los permisos. Las vistas públicas mantienen su selección de idioma.

El portal **externo** para influencers debe ofrecer ES, EN, DE, FR, PT-BR e IT, incluidos acceso, registro, panel de resultados y avisos. A la fecha conserva ES/EN; se tradujeron por separado las páginas públicas Recursos y Colabora con ITBMO. Las pantallas de gestión interna quedan exclusivamente en español. Pruebas locales del portal: el administrador con EN conserva su enlace y pasa a ES; administrador en ES y colaborador externo muestran sus controles distintos. Pendiente repetir con cuentas autenticadas en QA.

## Portal externo de colaboradores en seis idiomas

El selector del portal externo ofrece ES, EN, DE, FR, PT-BR e IT. Se localizaron el acceso, el registro, los mensajes de validación y reenvío, la generación y el estado del código, los saldos y el historial de comisiones. El registro conserva el idioma en el perfil de ITBMO y la confirmación web vuelve al portal en ese idioma. El aviso de activación de convenio en Brevo usa el idioma del perfil; los avisos a administración siguen en español. El selector conserva los parámetros de navegación y se oculta en administración. La vista interna fuerza ES antes de abrir sus controles.

En los cuatro idiomas adicionales, Inicio y el Planner de compra abren en inglés mientras se completa su localización. El enlace de compra conserva el código de atribución. Los enlaces de consentimiento apuntan a la versión legal en inglés, identificada junto al enlace, hasta que se publiquen las traducciones correspondientes.

QA local: recorrido en los seis idiomas con API y DOM simulados para registro y reenvío, confirmación, resumen, atribución y acceso administrativo. Pendientes en QA autenticado: comprobar entrega y contenido de los correos de confirmación de Supabase, entrega de la activación de convenio desde Brevo y sesión real del colaborador.

## Soporte, reembolsos y cumplimiento

Las rutas de soporte, reembolsos y cumplimiento ofrecen los seis idiomas en Preview, conservan la estructura visual y muestran el selector de idioma en la misma página. Las versiones nuevas se sirven con noindex. También se completó en inglés el aviso de soporte al usuario antes de reiniciar un viaje y se tradujeron los asuntos de contacto de las cuatro variantes nuevas.

## Inicio en seis idiomas

Inicio usa la misma plantilla, fotos acreditadas y demostración interactiva de cinco pantallas para ES, EN, DE, FR, PT-BR e IT. El precio procede del checkout vigente y la promoción aparece en el idioma de la página. Los enlaces entre Inicio, Precios, Acerca de, Recursos, Colabora, Soporte, Reembolsos y Cumplimiento conservan el locale en las variantes de Preview. El botón Inicio del portal de colaboradores vuelve al Inicio traducido.

Los enlaces a Planner, Destinos, Cómo funciona, Ejemplo real, Términos, Privacidad y Publicidad siguen usando su destino en inglés desde los idiomas adicionales hasta entregar la traducción correspondiente. El ejemplo interactivo de Inicio es una demostración. La aplicación de viajes y la generación requieren su propia localización y revisión. Los videos tutoriales permanecen pendientes.

## Destinos, Cómo funciona y Ejemplo real

Preview ofrece seis idiomas en el catálogo de Destinos, la guía escrita de Cómo funciona y la página y el visor de Ejemplo real. Las fichas individuales de cada destino se abren en inglés desde las cuatro versiones nuevas. Los archivos, portadas, subtítulos y controles de los videos tutoriales conservan el material actual.

El visor muestra las diez imágenes originales del PDF, verificado en español. Cambia el texto de la interfaz, el contador, los títulos de etapa y la descripción accesible. Para una edición traducida del documento, conservar los datos y componer el PDF de nuevo con la misma plantilla antes de generar imágenes. Para capturas de la interfaz, usar un mismo estado de demostración, resolución, escala y fuentes y cambiar el idioma en el HTML antes de capturar. Comparar el recorte y revisar desbordes y saltos de línea por idioma y tamaño de pantalla. El ejemplo original y una futura edición localizada deben identificarse como materiales distintos.

## Primer bloque del Planner en los seis idiomas de Preview

El servidor habilita el locale adicional del Planner y de su retorno de confirmación exclusivamente en Preview. Desde Inicio y las páginas traducidas se conserva el idioma al abrir el Planner. Quedan localizados la entrada, la navegación inicial, los textos del catálogo del formulario, la cuenta, el retorno web de confirmación, el acceso de invitado y los avisos de validación de la cuenta. Términos y Privacidad indican en el consentimiento que el documento disponible permanece en inglés. El resumen del checkout, el formulario de cupones y el modo de prueba usan textos locales. Todavía se deben localizar los mensajes detallados de errores de cupón y proveedor, y las pantallas heredadas del recorrido, Info Chat y workspaces.

El idioma inicial del itinerario sigue la selección de interfaz en Preview y se puede cambiar en el flujo. El PDF usa su maquetación existente y localiza cabeceras, avisos, logística añadida por el exportador y pie. El correo de entrega usa el idioma del itinerario. Pendientes: validar PDFs reales con la misma ruta, localizar las etiquetas de Excel, confirmar los correos de autenticación de Supabase y generar una edición separada del ejemplo de Islandia.

El bypass conserva la comprobación de la API y una sesión válida del despliegue de pruebas. Se revisó la copia ES/EN del archivo V324 de capturas como referencia para encuadre, documentos y trabajo posterior. Los videos y el PDF público original siguen en uso.

## Avisos del checkout y contador del Asistente de viaje

Los mensajes de cupón, los avisos locales de pago pendiente, cancelación, revisión y cambio de precio, y los rótulos para seleccionar país y proveedor siguen el idioma del Planner en Preview. También se localizan los estados bloqueado, disponible y agotado del Asistente de viaje y su contador, con singular y plural. El pago, las condiciones de prueba y la selección del proveedor conservan su lógica. Queda por verificar la presentación dentro de las ventanas externas de pago con sus modalidades de prueba.

## Prueba autenticada de francés en Preview

Se generó un viaje de un día en Reikiavik con una cuenta de QA. El comprobante de prueba muestra USD 0.00 y confirma que no se procesó un pago. Se descargaron PDF, Excel y comprobante. El PDF tiene dos páginas A4 y usa títulos, avisos y actividades en francés. Se abrió el espacio de trabajo y se comprobó el contenido francés de actividades y desplazamientos.

Quedaron pendientes los rótulos en inglés del asistente guiado de creación, el resumen de ruta, los avisos que enmarcan el paso de prueba, la bienvenida y los botones al terminar la generación, y la interfaz en inglés del espacio de trabajo (fecha, día, botones, rutas, secciones de preparación y avisos). Mis viajes combina español e inglés. Excel conserva el nombre de hojas y los encabezados en inglés. El Asistente muestra correctamente el saldo de consultas en la aplicación; la tarjeta dentro del asistente guiado conserva el texto en inglés.

La apertura de preferencias antes de presentar el asistente guiado imponía English como valor inicial. Se corrigió la selección por defecto en el modelo de viaje para mantener el idioma del Planner, respetando una selección previa o restaurada.

## Criterio de aceptación por idioma

El idioma seleccionado debe conservarse en textos visibles, accesibilidad, avisos y archivos generados a lo largo del recorrido del viajero. La exportación XLSX ya usa el idioma del itinerario en las hojas, encabezados, instrucciones, categorías, estados, lista desplegable y avisos del exportador. Se probó el flujo del código de exportación en seis idiomas con un libro de prueba. Queda pendiente comprobar la descarga real en Preview y cerrar los textos residuales del asistente guiado, Mis viajes y Workspace antes de dar el recorrido por completo.

## Producción de tutoriales por idioma

El episodio 01 se preparó en DE, FR, IT y PT-BR con capturas reales de la entrada, registro y acceso en Preview. Los primeros cortes tienen cartelas y subtítulos localizados. Son pruebas visuales sin narración. Se conservaron los originales ES/EN. Antes de publicar, revisar el idioma de los destinos de los enlaces legales de registro y grabar la confirmación web cuando el recorrido completo esté validado.

| Idioma | Ruta elegida | Funciones que muestra |
| --- | --- | --- |
| DE | Kioto y Nara, Japón | Estancia de varias noches, excursión de ida y vuelta, visita por franjas horarias y trayecto ferroviario. |
| FR | Reikiavik y Círculo Dorado, Islandia | Transición entre recorrido urbano y excursión, horarios de conducción y consejos del lugar. El viaje breve de Reikiavik ya generado queda como control de localización. |
| IT | Lisboa y Sintra, Portugal | Transporte urbano, excursión, orden de visitas y lugares que pueden requerir entrada. |
| PT-BR | Barcelona y Girona, España | Dos destinos con traslado entre ciudades, conservación del orden del recorrido y workspace de varias ciudades. |

Registrar una sola generación de prueba por idioma con la ruta suficiente para grabar los episodios 02–05 y reutilizar el viaje en cada toma posterior. Guardar capturas sin cursor, portadas, VTT y versiones de los videos fuera de la sesión de navegador. Evitar subir los cortes visuales a la galería pública mientras falte narración o se vean textos de otro idioma en el flujo. Mantener el orden de acceso, ruta, preferencias y generación, descargas y espacios de trabajo.

Se localizaron las pantallas principales de viajeros y ruta del asistente guiado de Preview: salida, primera ciudad, siguientes destinos, excursiones, traslados, regreso y resumen, incluidas las opciones de transporte y horarios. La selección de país emplea el idioma del Planner, con el código de país y el nombre canónico del servicio de destinos sin cambios. Se comprobaron las cadenas y los valores de formulario en seis idiomas. Antes de grabar los itinerarios de los tutoriales 02–05, comprobar el recorrido realmente desplegado y completar preferencias, mensajes de validación compartidos, entregables y workspaces.

La validación del itinerario guiado usa el idioma seleccionado en el Planner en los avisos de campos faltantes, fechas, horarios, traslados, excursiones y límite de días. Los avisos de salida apuntan a la fecha o a la hora mediante su código estable. Se probaron los seis idiomas, los valores interpolados y el enlace al campo afectado con un recorrido de dos ciudades que contiene errores controlados.

## Info Chat durante la personalización

La respuesta empieza por la recomendación o la decisión que ayuda a tomar. Los párrafos, subtítulos y listas se muestran en una columna de lectura adaptable, con el idioma del usuario y formato de derecha a izquierda cuando corresponda. El idioma pedido en el mensaje tiene prioridad. Si no se pide otro, se usa el idioma de la pregunta o el de la conversación cuando el mensaje es ambiguo. El idioma del Planner queda como último recurso y sigue controlando la interfaz.

Se mantienen la autorización por itinerario y ciudad, las consultas por tema y el máximo de 10. La prueba de aceptación en Preview usa el itinerario de Reikiavik con el Planner en francés, primero con una pregunta en inglés y luego con una respuesta solicitada en japonés. Las dos consultas se hacen sobre ese itinerario y se contrasta el contador con una consulta sobre un destino fuera del viaje.

Se amplió la localización de «Para mi viaje» a estados de tránsito, reintentos, transporte y llamadas a la acción de afiliados. El análisis contextual selecciona el idioma de la interfaz y valida el idioma de la caché antes de reutilizar los textos. Las fechas visibles siguen el idioma elegido y las fechas enviadas a los proveedores conservan el formato ISO. Las ofertas siguen usando los enlaces atribuidos del proveedor.

Se localizaron el aviso previo al pago, la confirmación posterior, el overlay de generación, la descarga de archivos y la guía de apertura del workspace. El Planner usa el idioma de la interfaz para estas pantallas y el idioma del itinerario para el encabezado de los traslados añadidos al preparar nuevas generaciones. La prueba de Kioto y Nara permitió identificar los avisos que seguían en inglés. Las capturas previas al ajuste sirven como evidencia de QA.
