# Puerta de lanzamiento comercial — 28-dic-2026

Ámbito: preview/astra y Supabase QA. Producción inspeccionada únicamente mediante consultas de metadatos de esquema, sin modificaciones. No es autorización de promoción, envío, pago, ampliación de presupuesto o publicación de borradores.

## Prioridad de producto

1. Catálogo fiable y constructor de recorridos: identidad/categoría/relevancia, evidencia oficial, idioma, horas y duración, movilidad y buffers. Mantener el motor autónomo y su cola global; aprobar sólo fichas con evidencia y revisión exigibles. La cobertura mundial es continua, no condición de completitud absoluta para lanzar. Fichas faltantes llevan ausencia explícita, no afirmaciones fabricadas.
2. Outreach para Laura: prospecto calificado, campaña, contacto aprobado, inscripción de colaborador, convenio y activación; código auditable, enlaces por canal, checkout, atribución por redención validada, conciliación y panel. Priorizar YouTube; Instagram/TikTok pueden comenzar con investigación asistida, no scraping ni envío automático sin autorización.
3. Companion y fatiga: arquitectura híbrida determinística, no incorporar costes nuevos a esta salida comercial. Introducir luego grupo, descansos, rutas, alertas y reoptimización bajo consentimiento. Modelo generativo sólo para excepciones y conversación medida.

## Estado real observado

| Puerta | QA | Producción |
| --- | --- | --- |
| marketing_touchpoints / attributions | presentes | presentes |
| creator_partners / promo_codes | presentes | presentes |
| itbmo_creator_summary / itbmo_outreach_ai_budget | presentes | ausentes |
| smart_catalog_cities | presente | ausente |
| Envío, pase y conciliación real | sandbox y flujos supervisados/limitados | no autorizados |
| Portal / Outreach | API exige isCreatorQaDatabase, y ramas ASTRA limitan varias operaciones | no habilitados por un merge |

Observación QA de esta sesión: 1.417 destinos, 999 en revisión, 411 cola elegible, 7 publicados preexistentes, 188 códigos de país, 13.383 registros de trabajo de tarjeta; no son fichas terminadas. Seis cron de catálogo activos y dos de movilidad; central cada 5 min. Un staging canónico con gate blocked_source_conflict. Siete filas de ventana semanal del piloto bloqueadas. La siguiente mejora debe abordar reconciliación de fuentes, identidad y evidencia; no relajar puertas para publicar más. No se modificaron límites ni crons.

## Enlaces y atribución (cambio de esta revisión)

- Un código de audiencia activo conserva sus condiciones. Los enlaces del portal llevan promo, creator, lang, utm_source, utm_medium=creator y utm_campaign=creator_partnership. Se ofrecen enlaces generales, YouTube, Instagram y TikTok. La campaña de marketing es genérica; el vínculo comercial a campañas específicas sigue en el convenio/redención.
- El planner registra la visita identificada por canal y sincroniza atribución existente. Conserva el prellenado por 24 h como máximo en la misma pestaña, sin sobrescribir un código ingresado ni aplicar/redimir silenciosamente. Los enlaces históricos promo-only conservan la conducta anterior. El conteo de visitas no equivale a visitantes únicos ni a ventas; una compra y comisión se atribuyen exclusivamente mediante el código validado por backend.
- Nuevas pruebas de enlaces por canal/idioma, orígenes, retorno en pestaña, caducidad, incompatibilidad, almacenamiento bloqueado y no redención automática. No invocan LLM.

## Secuencia de autorización y promoción

- Inventariar migraciones de producción reales y sus dependencias; preparar paquete selectivo de esquema sin importar datos de QA, identidades de prueba, cron QA, funciones con sufijo QA ni lógica de PayPal sandbox. Revisar RLS y grants; mantener acceso de operador a funciones privilegiadas.
- Preparar política explícita fail-closed para entorno producción, ligada a la base correcta y al proveedor live, con activación deshabilitada por defecto. No cambiar isCreatorQaDatabase por true; separar las acciones de prueba de las operativas. Verificar administración de Laura y Esteban con sesiones reales, permisos mínimos, alertas y enlaces al dominio público.
- Validar desde navegador: alta colaborador → código inactivo → activación/configuración por admin → enlaces de los seis idiomas → comprador sandbox → importe correcto → captura y reintento idempotente → redención → atribución → resumen y contabilidad → reversión/refund. No basta con HTTP 200 ni venta sintética. Validar Creem por separado antes de habilitar sus mercados. No habilitar pagos a colaboradores hasta aprobación de proveedor y conciliación; mantener la política de retención y aprobación.
- Validar catálogo/constructor con casos de ciudad caminable, excursión urbana/regional, circuito de auto, cambio de fechas, temporada, trayecto sin evidencia, reservas fijas y seis idiomas. Cuando falten datos, no inventar horario, duración, ruta o fotografía.
- Revisar límites de IA actuales (sin incremento): OUTREACH_AI_MONTHLY_TOKENS ya tiene lógica fail-closed y reserva/liquidación. No añadir consultas generativas a enlaces, código, cálculo de comisión, clasificación básica, movilidad ni carga cotidiana del catálogo. No asumir que tokens cero implica servicios externos gratuitos. Activar otras integraciones sólo si coste y permisos se verifican.
- Gate de salida: pruebas y matriz de entorno aprobadas, respaldo reproducible, activación administrativa, plan de rollback, autorización explícita de Esteban. Mantener main intacto hasta ese punto.

Preflight reproducible: `scripts/commercial-release-schema-preflight.sql` comprobó 22 objetos mínimos: QA 22/22 presentes, producción 5/22 presentes (17 ausentes). Las tres RPC de prueba de pagos QA existen en QA y no en producción, como corresponde. La presencia de objetos no valida firmas, permisos, comportamiento ni autoriza la salida.

Prueba integrada QA repetida y ampliada: `tests/outreach-creator-sale-qa.sql` inserta tres touchpoints sintéticos diferenciados (YouTube/Instagram/TikTok), comprueba 3 visitas y 0 ventas antes de redención, y posteriormente continúa la prueba de atribución, conciliación y devolución. Resultado `prospect_to_attributed_sale_passed`, rollback completo. Es prueba DB, no envío, compra real ni prueba browser.
