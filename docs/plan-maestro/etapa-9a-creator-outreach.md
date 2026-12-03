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

Validación de uso con las sesiones administrativas de Esteban y Laura. Probar el conector de YouTube con una clave autorizada del proyecto y revisar identidades con varios perfiles como parte de la deduplicación de la Etapa 9B. Después siguen afinidad, campañas, borradores, seguimiento de comunicaciones y conversión al programa existente. La página no envía mensajes ni recolecta contactos de forma automática.

## Búsqueda asistida

En **Buscar creadores**, escribe un tema o nombre y, si corresponde, un lugar. Selecciona un idioma para orientar los resultados. El lugar se agrega a la consulta y se verifica en el perfil. Los accesos a YouTube y las búsquedas públicas orientadas a Instagram, TikTok y blogs funcionan sin clave de API.

La consulta integrada usa el endpoint de búsqueda de canales de YouTube Data API y requiere `YOUTUBE_OUTREACH_API_KEY` como secreto de servidor en el Preview de `preview/creator-affiliates`. No se encontró una clave de YouTube en la configuración disponible para esa rama. Habilitar YouTube Data API para el proyecto autorizado, restringir la clave al servicio y comprobar el consumo antes de activar la conexión. El endpoint verifica la sesión y el permiso administrativo antes de consultar YouTube, limita cada búsqueda a diez canales y conserva la alternativa de búsqueda pública ante fallos. El conector no guarda resultados ni métricas. **Preparar ficha** coloca el enlace en el formulario y deja el guardado bajo confirmación manual.

Pruebas con respuestas simuladas: sesión ausente, acceso denegado, clave ausente, validación del término, selección de idioma, duplicados en resultados, cuota y fallo de red. Pendiente prueba con clave y sesión administrativa reales. Sin migración en este bloque.

[Referencia de búsqueda de YouTube](https://developers.google.com/youtube/v3/docs/search/list) · [Políticas de uso de la API](https://developers.google.com/youtube/terms/developer-policies).
