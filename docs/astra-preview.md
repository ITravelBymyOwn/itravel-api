# ASTRA — fase inicial (Preview)
Base: e356db2d32b222e333e0d3bd8850674d260bcdee. Rama exclusiva preview/astra; no promoción a main.
## Lo que incorpora este cambio
- Cuatro áreas de navegación, datos reales desde API Outreach existente (no datos de ejemplo en la interfaz), indicadores de seguimiento y campañas paginados, presupuesto e integraciones, selectores de mercados.
- Política central de alcance basada en la lista de compradores Creem ya utilizada en checkout, más CR (ruta PayPal). Fuente https://docs.creem.io/merchant-of-record/supported-countries revisada el 18/12/2026. Los mercados excluidos no se ofrecen en los selectores. Ucrania requiere revisión territorial. No equivale a elegibilidad de pago al colaborador, ni confirma geografía de audiencia.
- Validación server-side del mercado de búsqueda y campañas en ASTRA; registro de nombre de mercado e idioma en el campo de objetivo legado, transitorio hasta migración de entidad campaña estructurada. Se preserva el historial existente.
- Conserva API, flujos, convenios y contabilidad originales; el nuevo gate exige QA, sandbox y flags de seguridad. No permite envío Outreach ni recepción externa; notificaciones de colaboradores pausadas en ASTRA; no activa Creem Live o Paddle en nueva rama.
## Configuración
Variables exclusivas de rama en Vercel: preview/astra. QA URL y flags configurados. SUPABASE_SECRET_KEY y SUPABASE_ANON_KEY son marcadores deliberadamente inválidos, no copiar valores de producción. Sustituir con los valores QA por canal seguro; comprobar admin, sesión, schema y RLS, luego redeploy. Configurar YouTube y OpenAI Outreach existentes y límites, sin habilitar envíos. Las credenciales de ramas anteriores son sensibles y no se replican automáticamente. No activar checkout sandbox hasta validar configuración y webhook propio. 
## QA
Pruebas de política y sintaxis local; la prueba visual y las pruebas con servicios requieren entorno disponible. No declarar listo para producción.
## Fases pendientes
1. QA de acceso y comparación regresión de los 11 archivos contables no idénticos a rama antigua.
2. Entidad campaña estructurada, expediente 360 y búsqueda IA multicanal con fuentes/confirmación de audiencia y datos de contacto profesionales verificados.
3. Jobs persistentes, costos y presupuesto, evidencias y score ponderado versionado, revisión humana.
4. Bandeja de conversación, consentimiento/supresión, 6 idiomas, canales autorizados, recepción y seguimiento. No envíos externos hasta aprobación específica y cumplimiento.
5. Atribución propia por enlaces/códigos y webhooks, conciliación, comisiones, portal y kit en 6 idiomas, pruebas de checkout y resultados.
6. Piloto controlado y regresión integral. Main permanece sin cambios hasta autorización expresa.

## Fase IA inicial
La propuesta de estrategia de campaña devuelve hipótesis, tipos de socio, consultas localizadas y siguiente acción en español. Identificación de canales profesionales utiliza búsqueda web con citas (no extracción de correo ni envíos). Ambas acciones usan el límite existente de IA y la categoría presupuestaria de afinidad hasta implementar clasificación específica; no se persisten automáticamente ni sustituyen verificación de audiencia/consentimiento. Pruebas reales pendientes de credenciales QA.


## Evaluación inteligente v1 (QA)
Criterios ponderados: viajes independientes 25%, audiencia documentada 20%, integración/conversión potencial 20%, contenido 15%, mercado/idioma 10%, confiabilidad 10%. Los criterios no evaluables son null; se calcula puntuación observada y cobertura por separado. Una evaluación es comparable de manera inicial si cobertura >=70% y audiencia/mercado evaluables; no representa probabilidad de compra ni prueba de audiencia. La IA usa exclusivamente evidencia revisada, no deriva métricas de redes. Se guarda snapshot versionado de datos y fuentes, con regla astra-1, separado del score legado. Una ficha modificada deja el snapshot como histórico. Revisión humana no cambia score, convenio ni permisos de comunicación.
La migración se aplicó exclusivamente a itbmo-campaigns-qa. RLS activada, anon/authenticated sin lectura, service_role SELECT/INSERT y únicamente columnas de revisión actualizables; sin DELETE. No se aplicó a producción. La clave pública de QA está configurada en Vercel exclusivamente para preview/astra; SUPABASE_SECRET_KEY e IA deben configurarse de forma segura para pruebas reales.
El directorio obtiene el resumen de la última evaluación mediante una vista security_invoker exclusiva de service_role; la ordenación ASTRA se limita explícitamente a la página visible y excluye puntuaciones provisionales o históricas. Reordenar conserva los formularios abiertos y sus valores. La vista se migró únicamente en QA.
