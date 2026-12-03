# Creator Outreach · Etapa 9A

En [Creator Outreach de Preview](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/outreach) puedes registrar prospectos manualmente desde un enlace público. También se accede desde el menú administrativo de Colaboradores.

- Ficha con canal, país, idioma, temática, audiencia y nota interna. Conserva la URL de origen y evita duplicar la misma URL normalizada.
- Directorio con búsqueda por nombre, temática o enlace y filtros por canal, estado, país, idioma y audiencia mínima.
- Seguimiento con fecha, notas, estados Nuevo, En revisión, Preseleccionado y Archivado, e historial por persona administradora. El control de versión protege contra guardar sobre una edición simultánea.
- Sesión verificada, permiso administrativo existente y entorno Preview con base QA. El portal registra los perfiles que revisa y confirma un administrador.

## Pruebas

En Supabase QA, se probó alta, duplicidad, filtros, rechazo de perfil ajeno, concurrencia optimista, historial y permiso del RPC. Los datos de prueba se revirtieron. Sintaxis de JavaScript comprobada.

Migración `20261203005337_itbmo_creator_outreach_prospects.sql`.

## Pendientes

Validación de uso con las sesiones administrativas de Esteban y Laura. Probar el conector de YouTube con una clave autorizada del proyecto La deduplicación por perfiles vinculados está en el seguimiento de la Etapa 9B. Después siguen afinidad, campañas, borradores, seguimiento de comunicaciones y conversión al programa existente. La página no envía mensajes ni recolecta contactos de forma automática.

## Búsqueda asistida

En **Buscar creadores**, escribe un tema o nombre y, si corresponde, un lugar. Selecciona un idioma para orientar los resultados. El lugar se agrega a la consulta y se verifica en el perfil. Los accesos a YouTube y las búsquedas públicas orientadas a Instagram, TikTok y blogs funcionan sin clave de API.

La consulta integrada usa el endpoint de búsqueda de canales de YouTube Data API y requiere `YOUTUBE_OUTREACH_API_KEY` como secreto de servidor en el Preview de `preview/creator-affiliates`. No se encontró una clave de YouTube en la configuración disponible para esa rama. Habilitar YouTube Data API para el proyecto autorizado, restringir la clave al servicio y comprobar el consumo antes de activar la conexión. El endpoint verifica la sesión y el permiso administrativo antes de consultar YouTube, limita cada búsqueda a diez canales y conserva la alternativa de búsqueda pública ante fallos. El conector no guarda resultados ni métricas. **Preparar ficha** coloca el enlace en el formulario y deja el guardado bajo confirmación manual.

Pruebas con respuestas simuladas: sesión ausente, acceso denegado, clave ausente, validación del término, selección de idioma, duplicados en resultados, cuota y fallo de red. Pendiente prueba con clave y sesión administrativa reales. Sin migración en este bloque.

[Referencia de búsqueda de YouTube](https://developers.google.com/youtube/v3/docs/search/list) · [Políticas de uso de la API](https://developers.google.com/youtube/terms/developer-policies).

## Etapa 9B · Perfiles vinculados

En cada ficha, **Perfiles vinculados** permite agregar hasta doce enlaces públicos secundarios. Selecciona el canal y verifica que el perfil pertenezca a la misma persona o marca. La búsqueda por URL y el filtro por canal incluyen los perfiles vinculados. El historial consigna cada alta o retiro junto con la persona que lo realizó. Retirar un vínculo conserva la ficha, el perfil principal y los seguimientos. La URL normalizada se reserva en todo el directorio y no puede coexistir como perfil principal o secundario de otra ficha.

El flujo requiere revisión humana para confirmar identidades. Detecta el mismo enlace normalizado. La detección automática de equivalencias entre una URL de canal y un identificador alternativo, y la fusión de fichas preexistentes, quedan pendientes. En QA se probaron la asignación, el bloqueo de duplicados, la búsqueda y el filtro de perfiles secundarios, el rechazo de versiones anteriores, la protección del enlace principal, el retiro, la trazabilidad y los permisos. Los datos de prueba se revirtieron. La revisión con ambas sesiones administrativas y la calificación de afinidad quedan pendientes.

Migración `20261203013757_itbmo_link_outreach_prospect_profiles.sql`.

## Etapa 9B · Evaluación de afinidad

En cada ficha, abre **Evaluar afinidad**. Califica de 0 a 3 el encaje con viajes autogestionados, la relevancia de la audiencia, la calidad del contenido y la posibilidad de integrar un itinerario. Los cuatro criterios pesan igual y se suman sobre 12. Registra el respaldo consultado para guardar. Una ficha sin evaluación no recibe cero y queda al final en el orden por afinidad. Se puede filtrar por puntuación mínima. La nueva evaluación conserva las anteriores en el historial con autor, fecha y justificación. El puntaje no cambia el estado ni inicia contactos.

Pruebas revertidas en Supabase QA. Guardado, validación de puntajes, permisos, conflicto de versión, orden, filtro y evidencia en el historial. Migración `20261203014423_itbmo_outreach_prospect_affinity.sql`. Pendiente aceptación con las sesiones administrativas, sugerencias por IA con revisión humana y presupuesto independiente y la fusión de fichas preexistentes.

## Etapas 9B y 9C · Fusión y actividad de contacto

En **Fusión de fichas**, abre la ficha que quieres conservar, busca la duplicada, revisa enlace y nota, y confirma. El directorio muestra la ficha principal y también la encuentra con el nombre, canal o enlace de la secundaria. La ficha agrupada consulta el historial y la actividad de ambas. Se preservan los datos originales de la secundaria y se puede **Separar ficha**. Las notas, calificaciones y estados actuales de la ficha principal se conservan. Una ficha que ya agrupa otras debe separarlas antes de incorporarse como secundaria.

En **Contacto y campañas** registra borradores, contacto realizado, respuestas, negociaciones, demostraciones e invitaciones. Elige canal e idioma. El nombre de campaña es una etiqueta opcional que admite coincidencia exacta desde el directorio. Las entradas registran fecha y autor. No se envían comunicaciones desde este panel.

Pruebas transaccionales en QA con reversión: borrador de una ficha secundaria, vista previa, conflicto de versión, fusión, conservación del borrador e historial, filtros por nombre secundario, canal y campaña, separación y permisos. Migración `20261203015309_itbmo_outreach_merge_and_activity.sql`.

Pendientes: sugerencias de afinidad y asistencia de redacción o traducción con presupuesto propio, gestión formal de campañas y métricas, aprobación de envíos, sincronización de respuestas y conversión trazable a Colaboradores. La API directa de YouTube requiere la clave autorizada. La aceptación funcional queda pendiente de una sesión administrativa.

## Etapa 9C y 9D · Campañas, aprobación y conversión

En **Gestionar campañas**, crea un nombre único y un objetivo, y cambia el estado entre borrador, activa, pausada y cerrada. Las etiquetas históricas válidas se incorporaron como campañas. Registra actividad con el nombre de una campaña ya creada. El tablero cuenta prospectos únicos con actividad, contactados, respuestas, demostraciones, invitaciones y vínculos vigentes con Colaboradores. Los perfiles reunidos se cuentan una vez. El conteo de conversiones refleja el vínculo existente en el directorio; no es atribución de compras ni exclusividad entre campañas. Cambiar el estado organiza la campaña.

En **Contacto y campañas**, puedes aprobar el texto guardado de un borrador para eventual envío manual. Quedan registrados el responsable y la fecha. El envío real se registra por separado cuando se realiza. En **Vincular con Colaboradores**, verifica el código de una cuenta existente antes de confirmarlo. Se conserva el historial de altas y revocaciones, sin alterar comisiones, convenios ni códigos.

Migración `20261203015841_itbmo_outreach_campaigns_conversions_and_approvals.sql` aplicada en QA. Pruebas revertidas de alta y estado de campaña, nombre duplicado, rechazo de campaña desconocida, aprobación, comprobación del código existente, vinculación, métricas, revocación y acceso no autorizado. Pendiente aceptación con sesiones administrativas.

Siguen pendientes IA con presupuesto independiente, entrega e ingreso de respuestas desde proveedores, atribución de ventas y rentabilidad por campaña, y validación de la búsqueda directa de YouTube con clave del proyecto. La aprobación de un borrador no ejecuta un envío.

## Etapa 9 · Afinidad y borradores asistidos por IA

En **Evaluar afinidad**, describe la evidencia pública y selecciona **Sugerir evaluación con IA**. Puedes copiar las puntuaciones al formulario. Los criterios sin respaldo quedan en blanco. En **Contacto y campañas**, elige Borrador, canal e idioma, añade el contexto y selecciona **Preparar borrador con IA**. Ambos flujos dejan el contenido para revisión y guardado manual. El borrador sigue el proceso de aprobación ya existente.

**Consumo de IA de Outreach** consulta el límite y los tokens contabilizados o reservados en el mes de Costa Rica. Se requiere `OUTREACH_OPENAI_API_KEY` del proyecto autorizado y `OUTREACH_AI_MONTHLY_TOKENS` como entero positivo, configurados exclusivamente para Preview. La reserva se registra antes de llamar al proveedor y se sustituye por el uso devuelto. Si no se confirma dicho uso, la reserva se conserva para evitar exceder lo asignado. Es un control de tokens del módulo; el coste monetario depende de la tarifa del proveedor. La llamada usa `gpt-4.1-mini`, salida acotada, y `store:false`. La bitácora contable de tokens no incluye textos.

Pruebas QA revertidas: reserva, cupo, liquidación, reintento y permisos. Pruebas con transporte simulado: clave ausente, cupo agotado, liquidación con uso devuelto y sugerencia parcial. Migración `20261203020411_itbmo_outreach_ai_token_budget.sql`. La llamada real queda pendiente de clave y límite aprobados. Persisten la entrega y recepción automatizadas, atribución de ventas por campaña y validación de YouTube directo.

## Etapa 9D · Atribución de ventas y margen por campaña

En **Gestionar campañas → Ventas y margen**, comprueba el código de un colaborador vinculado a un prospecto con actividad en esa campaña. La campaña debe estar activa para iniciar la atribución. El código solo puede tener una campaña de ventas vigente. Se atribuyen las ventas PayPal Sandbox desde la fecha de inicio hasta la fecha de finalización de esa atribución. El cambio de estado de la campaña y la finalización de la atribución son controles distintos. El sistema conserva los intervalos previos y no atribuye retrospectivamente las compras anteriores al vínculo.

El reporte usa pagos y comisiones existentes, reversiones de comisión, devoluciones, tarifas de PayPal conciliadas e IVA validado. Puedes registrar un costo directo de campaña en USD con referencia y respaldo, y anularlo conservando evidencia. Ese costo solo alimenta el reporte administrativo y no crea un asiento. El margen usa los costos registrados y queda por conciliar si faltan tarifas o IVA. En esta versión, devoluciones de ventas con IVA quedan pendientes de conciliación fiscal. No se estiman costos generales de ITBMO.

Se probó en QA con datos revertidos: atribución prospectiva, venta, tarifa, comisión, costo directo, devolución con importe pendiente, devolución parcial conciliada, margen, finalización sin perder ventas históricas y rechazo de acceso. Migraciones `20261203022520_itbmo_outreach_campaign_sales_and_margin.sql` y `20261203022807_itbmo_guard_campaign_sales_intervals_and_refunds.sql`.

Antes de cerrar la Etapa 9, faltan la prueba real del correo con Brevo, las pruebas con las sesiones administrativas y la validación de integraciones que requieren credenciales. La IA permanece en pausa por decisión del usuario. La Etapa 10 cubre internacionalización de la experiencia, con catálogo y formatos primero y luego web, Planner, checkout, espacios, afiliados y comunicaciones.

## Envío y respuestas con Brevo en QA

En **Contacto y campañas**, aprueba un borrador por correo y abre **Correo aprobado en QA**. Introduce el destinatario autorizado y el asunto, y confirma el envío. El servidor usa el cuerpo aprobado y admite un único intento por borrador. Registra el identificador que devuelve Brevo. Si la aceptación es incierta, conserva el estado para cotejo con el proveedor. El registro en Outreach describe aceptación por el proveedor, no confirmación de entrega.

En Vercel Preview, la prueba exige `BREVO_API_KEY`, un remitente verificado en `OUTREACH_BREVO_SENDER_EMAIL`, el buzón de respuesta en `OUTREACH_BREVO_REPLY_EMAIL`, y la lista exacta de destinatarios autorizados `OUTREACH_BREVO_QA_RECIPIENTS`. Para recepción, configurar el dominio o subdominio receptor de Brevo con sus MX, registrar el webhook `https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/api/outreach/inbound` con autorización Bearer y almacenar el mismo secreto en `OUTREACH_BREVO_INBOUND_TOKEN`. El receptor compara destinatario, remitente e identificador del correo original y deduplica por ID de mensaje. Las respuestas sin coincidencia quedan fuera del historial automático. La integración guarda texto y omite adjuntos. Las respuestas en redes sociales siguen registrándose manualmente.

Migración `20261203023031_itbmo_outreach_supervised_email.sql`. QA revertida y transporte simulado: borrador sin aprobar, destinatario fuera de lista, protección frente a segundo intento, registro de aceptación, token incorrecto, respuesta con remitente distinto, coincidencia de respuesta, reenvío del webhook e historial. Sin envíos externos ni cambios de DNS en esta entrega. Dependencia para aceptación con correo real: remitente, buzón QA y subdominio de recepción autorizados.

[Recepción de correo en Brevo](https://developers.brevo.com/docs/inbound-parse-webhooks) · [Autenticación del webhook](https://developers.brevo.com/docs/secured-webhooks).
