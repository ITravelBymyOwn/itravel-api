# Tutoriales localizados en Preview

La rama `preview/creator-affiliates` sirve cinco tutoriales con subtítulos y portadas por idioma. Los videos nuevos usan la composición de los tutoriales ES/EN, con duración y número de escenas adaptados a cada viaje de ejemplo.

| Idioma | Ruta de ejemplo | 01 Acceso | 02 Ruta | 03 Personalización | 04 Descargas | 05 Espacio de viaje |
| --- | --- | --- | --- | --- | --- | --- |
| Alemán | Kioto y excursión a Nara | 0:51 | 1:26 | 1:39 | 1:06 | 1:39 |
| Francés | Reykjavík en un día | 0:51 | 1:06 | 1:39 | 1:06 | 1:28 |
| Italiano | Lisboa y excursión a Sintra | 0:51 | 1:26 | 1:39 | 1:06 | 1:39 |
| Portugués de Brasil | Barcelona y excursión a Girona | 0:51 | 1:26 | 1:39 | 1:06 | 1:39 |

Las capturas del Planner y del espacio de viaje se prepararon en la interfaz real con datos de prueba locales. Se incorporaron capturas previas de Info Chat y extractos de las páginas originales de los PDF. El cursor animado se añadió durante la edición. La música conservada es «Driving Ambition», de Ahjay Stelino, bajo Mixkit Stock Music Free License.

Los PDF de muestra en alemán, italiano y portugués de Brasil se recuperaron desde Mis viajes. Las copias para la web y el tutorial 04 traducen las notas de traslado que ya estaban guardadas en inglés. Conservan rutas, horarios, orden de páginas y maquetación. Los itinerarios de la cuenta conservan sus datos originales. La corrección del generador de traslados se validó con generaciones nuevas en Preview. Las muestras de excursiones incluyen una nota específica para el retorno y se corrigieron los caracteres latinos extendidos en el extracto alemán del tutorial 04.


## Verificación funcional en Preview

- Alemán: Kyoto y Nara (20 y 21 de octubre de 2027). Generación, PDF, Excel y navegación del Workspace comprobados. Se amplió la cobertura de caracteres de las fuentes PDF.
- Francés: París (24 y 25 de octubre de 2027). Consulta al Info Chat durante la personalización, generación, recuperación desde Mis viajes, PDF, Excel y Workspace comprobados. Se corrigió la presentación de los títulos de tours con entrada, incluyendo los contextos guardados anteriormente.
- Italiano: Lisbona y Sintra (26 y 27 de octubre de 2027). Consulta al Info Chat durante la personalización, generación, PDF, Excel, descarga del comprobante de prueba y Workspace comprobados. La nota de vuelta indica solo el trayecto de Sintra a Lisbona, de 18:00 a 19:15.
- Portugués de Brasil: Barcelona y Girona (28 y 29 de octubre y 4 y 5 de noviembre de 2027). Consulta al Info Chat durante la personalización, generación y exportaciones comprobadas. La segunda generación confirmó que la ida y vuelta se identifican como tren y que el comprobante de prueba tiene importe cero.
- Se revisaron los 20 videos localizados mediante fotogramas de cada capítulo y se verificaron sus portadas, subtítulos y disponibilidad en Preview. Los formularios de construcción y personalización muestran el efecto de llenado.

### Incidencias externas y seguimiento (10 de diciembre de 2026)

- El itinerario QA de Barcelona (6 de noviembre de 2027, un día) se generó y guardó correctamente en portugués brasileño. Se abrió Info Chat durante la personalización, se consultó sobre el metro y se verificó una respuesta en portugués y el decremento de diez a nueve consultas.
- El envío de los tres archivos al correo de la cuenta de pruebas llegó al servidor de Preview, pero Brevo rechazó los intentos con HTTP 401: las IP de salida de Vercel cambiaron incluso entre reintentos en el mismo despliegue. Autorizar IP individuales no resuelve de forma estable la incidencia. Pendiente acordar un transporte autorizado estable y verificar recepción de los tres adjuntos. No se han relajado controles de seguridad ni contratado servicios.
- Se confirmó que Preview usa el proyecto aislado `itbmo-campaigns-qa`. Se aplicó la migración de caché `itbmo_qa_trip_context_cache` y se verificó el almacenamiento de contexto en Barcelona y Girona.
- En una revisión posterior de registros se detectaron las tablas ausentes `social_accounts`, `travel_partners` y `partner_offers` en QA. Se aplicó `itbmo_qa_partner_and_social_config_schema` únicamente en QA, con RLS habilitado, acceso de servicio y sin acceso de clientes anónimos o autenticados. Se verificaron los permisos en la base. Con autorización del propietario, se replicaron cinco afiliados y seis ofertas activas, exclusivamente con su configuración comercial pública y beneficios visibles; no se copiaron secretos, identificadores internos ni datos de clientes. Se verificó la integridad de sus enlaces HTTPS y el aislamiento de QA.
- No se promovió ningún cambio a main ni se realizaron cobros reales.

### Revisión de afiliados en seis idiomas

- Se corrigió un defecto que convertía DE, FR, IT y PT-BR en ES para el motor de movilidad. 12Go, Bookaway y DiscoverCars utilizan sus rutas de idioma públicas verificadas; Omio conserva el feed ES o, en los demás idiomas, el feed EN. No se inventan enlaces ni rutas de transporte.
- Viator y GetYourGuide emplean el storefront del idioma y términos de búsqueda localizados. Los parámetros de atribución se preservan. La tienda PT-BR de GetYourGuide está documentada públicamente; su endpoint de búsqueda aún requiere una validación de navegación real.
- Se localizó el texto de conectividad y seguro del Workspace en todos los idiomas. Los beneficios y códigos de descuento provienen del texto comercial activo, no se inventan. Los enlaces de seguimiento de Airalo y Holafly se conservan sin cambios hasta verificar que cada campaña permite deep linking con un destino localizado; la página final depende del proveedor. Rise & Shield mantiene su enlace atribuido.
- 55 pruebas automatizadas superadas, incluyendo 48 combinaciones de enlaces y rutas de idiomas, rutas con parámetros preservados y textos promocionales.

#### Verificación posterior al despliegue

- Commit de aplicación `ba4ed5db722692daa9f12d9823a07bf6f7941178`, despliegue Preview `dpl_EHbw3yABiEh2xbksQsdKFRJLS23i`: READY.
- Redirecciones HTTP 302 comprobadas desde el servidor para los nueve afiliados: 12Go (ES/PT-BR), Bookaway (DE), DiscoverCars (FR), Viator (IT), GetYourGuide (PT-BR), Omio (DE con destino EN), Airalo (FR, enlace atribuido original), Holafly (PT-BR, enlace atribuido original) y Rise & Shield (EN). Se verificó la URL devuelta sin seguir el enlace comercial ni iniciar compras.
- Workspaces reales de viajes guardados: Barcelona/Girona (PT-BR), París (FR), Lisboa/Sintra (IT) y Kyoto/Nara (DE). Las tres tarjetas de conectividad y seguro aparecen traducidas y conservan sus descuentos. En Barcelona se mostraron GetYourGuide/Viator para entradas y experiencias y Omio, 12Go y Bookaway para la ida y regreso. Omio usa el enlace del feed EN.
- No se detectaron errores del servidor en la ventana de 15 minutos de la comprobación. Main sigue en `550834b616fd8f69afc9e4b8bd0f86f095ba480d`.

#### Transporte de correo SMTP dedicado (activado y verificado en Preview)

Brevo confirma bloqueo IP activo para API y desactivado para SMTP. El envío de los tres archivos permite seleccionar explícitamente SMTP a través de `BREVO_ITINERARY_TRANSPORT=smtp`, `BREVO_ITINERARY_SMTP_USER` y `BREVO_ITINERARY_SMTP_KEY`, exclusivamente en Preview durante QA. El relay oficial usa puerto 587 y STARTTLS obligatorio, sin aceptar certificados inválidos. No se reutilizan las claves de Gmail ni Supabase; el selector predeterminado conserva API y no existe fallback automático para evitar duplicados. Los flujos de soporte y colaboradores siguen usando su transporte existente. Se completaron 58 pruebas automatizadas; la credencial independiente se configuró posteriormente y el envío real fue verificado. No modificar protección IP de Brevo ni Main.

La clave estándar dedicada de Brevo se generó y guardó por el propietario en Bitwarden y en Vercel como variable sensible de `preview/creator-affiliates`. Se configuraron las tres variables únicamente para esa rama y se activa SMTP para el siguiente despliegue. El envío real posterior al despliegue fue confirmado por el propietario. API y SMTP conservan las políticas de seguridad existentes; producción no se modificó.

#### Prueba real de SMTP — 10 de diciembre de 2026

- Despliegue Preview `dpl_2uJNBfLxeLp5kWK9TqVx4dWkzkUw`, commit `10e6010f663bef367de010c2909746d8dcc8c542`, READY. Las tres variables SMTP están restringidas a `preview/creator-affiliates`.
- Viaje QA Barcelona, 7 de noviembre de 2027, un día, PT-BR. Se abrió Info Chat durante personalización; se verificó bienvenida localizada. Generación y guardado correctos y sin cobro real.
- Envío real desde Planner al destinatario preconfigurado de la cuenta QA, con los tres adjuntos (PDF, Excel y comprobante). Interfaz confirmó `E-mail enviado. Verifique também as pastas de spam e promoções.` El flujo SMTP exige aceptación de destinatario por el relay antes de devolver éxito. No se detectaron errores en el despliegue durante los últimos diez minutos de la prueba.
- La recepción en la bandeja del destinatario y la conformidad del correo fueron confirmadas por el propietario. La prueba de entrega de extremo a extremo queda cerrada. En la revisión inicial de los logs de Brevo el evento reciente no aparecía; la confirmación directa del destinatario acredita la entrega. No se desactivó el bloqueo API, no se reutilizaron otras claves y Main continúa en `550834b616fd8f69afc9e4b8bd0f86f095ba480d`.

### Validación de afiliados y regresión ampliada (10 de diciembre de 2026, Costa Rica)

- GetYourGuide: clic real desde las opciones de Barcelona en el Workspace PT-BR. Se recibió la página de resultados en `/pt-br/s/`, con idioma del pie «Português (Brasil)», resultados de Barcelona y `partner_id`, `cmp` y `utm_medium` presentes. No se reservó ni compró.
- Airalo y Holafly: el clic original conservaba Impact, pero Airalo abría ES y Holafly EN. Se verificaron las seis rutas oficiales a partir del selector y los `hreflang` de cada proveedor, y se probaron los enlaces de campaña existentes con `u` como destino localizado. Ambos abrieron PT-BR con `irclickid`, atribución Impact y el código original (`NEWTOAIRALO15` o `ITBMO`) intactos. Los enlaces desconocidos no se alteran y los destinos se eligen de una lista fija; el Workspace firma el enlace conservando el ID de la oferta y registra el clic.
- Aplicación de afiliados: commit `a2a4718f4f3adb52d618d218d2e4f3ed5c4b3682`, despliegue `dpl_3Ev9FE2DyDKCn4mCBLPDn56x4WCy` (READY). Las doce pruebas HTTP 302 en Recursos (dos proveedores por seis idiomas) devolvieron las rutas y códigos de promoción correctos. No se realizaron compras; la evidencia valida navegación/atribución, no una comisión pagada.
- Regresión local de la aplicación con Chromium aislado, usando el renderizador de Preview, recursos locales y respuestas simuladas de API: 17 superficies por seis idiomas en 1440 y 390 px = 204 comprobaciones HTTP 200, sin desbordamiento horizontal. Se detectó que Home no incluía menú móvil en DE/FR/IT/PT-BR y que el manejador de CTA sobrescribía el idioma del Planner con EN. Se corrigieron ambos; la repetición confirmó los seis menús móviles, 96 enlaces reales de lanzamiento del Planner en el idioma seleccionado y 172/204 coincidencias de `html[lang]`. El test local no sustituye las pruebas reales de generación, correo, checkout o Workspace ya documentadas.
- 61/61 pruebas automatizadas aprobadas, incluidos los casos de atribución de eSIM, idioma UI distinto al idioma del itinerario, firma/telemetría del clic y navegación móvil de Home.
- **Hallazgo de la primera matriz:** 32/204 casos recaían en EN: términos, privacidad/cookies, publicidad/afiliados y ficha individual de destino (muestra París), en los cuatro idiomas adicionales y los dos tamaños. El hallazgo llevó a ampliar la traducción y las pruebas a las diez fichas, a todos los documentos legales y a los enlaces de registro.
- Promoción a Main y credencial SMTP de producción permanecen fuera del alcance hasta autorización expresa.

### Cierre de páginas públicas y regresión responsive ampliada

- Las diez fichas detalladas de destinos tienen DE/FR/IT/PT-BR: se conserva el contenido completo (metadatos, FAQ/Article, consejos, duración, temporadas, atracciones y navegación). La lista de destinos enlaza cada ficha en el idioma seleccionado. Se conservan los textos y rutas ES/EN originales.
- Términos (18 secciones), privacidad/cookies (16) y publicidad/afiliados (10) traducidos íntegramente, conservando condiciones, fechas, límites e identificadores. Selector de seis idiomas y preservación del idioma hacia enlaces legales y Planner desde web, registro normal/invitado y portal de colaboradores. Se eliminó el aviso obsoleto de apertura en EN. Es una traducción del contenido vigente, no una revisión jurídica de las condiciones.
- Se corrigió la actualización dinámica del precio en muestras y términos para conservar el idioma seleccionado. Las funciones administrativas siguen exclusivamente en español.
- Prueba local integral: 26 superficies por seis idiomas por dos anchos (1440 y 390 px): 312/312 HTTP 200, etiquetas de idioma correctas, sin overflow horizontal medido; 216/216 CTAs hacia Planner mantuvieron el idioma tras el clic; 72/72 enlaces legales de registro/invitado/colaborador dirigían al idioma y origen correctos; 6/6 menús móviles de Home abrieron. API simulada para esta prueba de interfaz; ningún cobro ni correo enviado.
- Workspace: prueba aislada con viaje sintético de navegación por Todas las ciudades, Itinerario, Para tu viaje y retorno, en seis idiomas y ambos tamaños: 48/48 etapas sin error de idioma ni overflow horizontal medido. Las pruebas reales previas de viajes, exportaciones y correo permanecen documentadas arriba.
- 65/65 pruebas unitarias y de integración de repositorio aprobadas. Los cuatro idiomas nuevos permanecen habilitados en Preview. Main y su configuración intactos; promoción futura requiere habilitar locales en producción, revisar credenciales SMTP y ejecutar la prueba de release con autorización expresa.
