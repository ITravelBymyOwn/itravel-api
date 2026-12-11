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

Pendientes de internacionalización: verificar destino final PT-BR de GetYourGuide y los deep links localizados de Airalo y Holafly con atribución intacta; realizar revisión final de regresión y documentar los límites externos. La promoción a Main y su credencial SMTP de producción se mantienen fuera de alcance hasta autorización expresa.
