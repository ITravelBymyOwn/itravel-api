# Creator Outreach · Etapa 9A

En [Creator Outreach de Preview](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/outreach) puedes registrar prospectos manualmente desde un enlace público. También se accede desde el menú administrativo de Colaboradores.

- Ficha con canal, país, idioma, temática, audiencia y nota interna. Conserva la URL de origen y evita duplicar la misma URL normalizada.
- Directorio con búsqueda por nombre, temática o enlace y filtros por canal, estado, país, idioma y audiencia mínima.
- Seguimiento con fecha, notas, estados Nuevo, En revisión, Preseleccionado y Archivado, e historial por persona administradora. El control de versión protege contra guardar sobre una edición simultánea.
- Sesión verificada, permiso administrativo existente y entorno Preview con base QA. El portal registra enlaces ingresados manualmente y no consulta automáticamente los sitios.

## Pruebas

En Supabase QA, se probó alta, duplicidad, filtros, rechazo de perfil ajeno, concurrencia optimista, historial y permiso del RPC. Los datos de prueba se revirtieron. Sintaxis de JavaScript comprobada.

Migración `20261203005337_itbmo_creator_outreach_prospects.sql`.

## Pendientes

Validación de uso con las sesiones administrativas de Esteban y Laura. Completar la búsqueda asistida mediante fuentes autorizadas y revisar identidades con varios perfiles como parte de la deduplicación de la Etapa 9B. Después siguen afinidad, campañas, borradores, seguimiento de comunicaciones y conversión al programa existente. La página no envía mensajes ni recolecta contactos de forma automática.
