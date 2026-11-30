# Etapa 2A · Borradores y aprobación de saldos de apertura

## Operación en Preview

En **Contabilidad → Configuración contable → Saldos de apertura**, selecciona una entidad, valida un CSV balanceado y presiona **Guardar borrador**. Abre **Lotes e historial de apertura** para revisar las cuentas y los importes con otro administrador. El listado es compartido. La pantalla lee de nuevo el estado al abrir el historial o presionar **Actualizar lotes**.

Las membresías de solo lectura pueden consultar y validar. Las membresías con edición pueden guardar, aprobar o descartar. Cada revisión conserva quién la realizó, fecha, hora y motivo. Un administrador con edición puede aprobar su propio borrador. Una aprobación solo documenta el resultado de la revisión previa a contabilizar. Para corregir contenido, descarta el lote con el motivo y carga un reemplazo. El historial del lote anterior queda disponible, incluida su aprobación cuando corresponde.

## Integridad, versión y alcance

- La base guarda las líneas normalizadas y sus importes exactos. El CSV original no se conserva. El servidor revalida el CSV al guardar y PostgreSQL recalcula el cuadre y comprueba las cuentas y la moneda.
- Una entidad puede tener un lote activo por fecha. Reenviar las mismas líneas para la misma fecha y moneda recupera el mismo registro. Un contenido distinto genera un conflicto. El descarte permite cargar un reemplazo y conserva el historial previo.
- El cambio de estado compara el estado que vio el administrador con el actual. Si otro administrador ya lo cambió, el sistema pide actualizar. La aprobación también verifica que las cuentas sigan admitiendo asientos.
- Las tablas tienen RLS y la RPC se ejecuta con los permisos de su invocador. El acceso del navegador pasa por la API, que verifica la sesión y la membresía. La función de escritura vuelve a comprobar la autorización. Los totales se leen como texto para preservar decimales.
- Migración `20261130141148_itbmo_accounting_opening_batches.sql`, aplicada exclusivamente a Supabase QA. Base de recuperación del código `4297ed418f15badaea85ddfaa91bc0e5d1b9b89a`. Una reversión del código de Preview puede ocultar el flujo conservando intactos los datos de auditoría.
- Referencias técnicas [RLS en Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security), [funciones](https://supabase.com/docs/guides/database/functions) y [tipos de columnas en PostgREST](https://docs.postgrest.org/en/stable/references/api/tables_views.html#casting-columns).

## Pruebas

- En Supabase QA y con el rol de servicio, se verificaron el cuadre, catálogo y moneda, rechazo de acceso cruzado, restricciones de clientes, reintento idempotente con filas en otro orden, conflicto por fecha, aprobación por otro administrador, rechazo de revisión obsoleta, descarte, reemplazo y exactitud del monto. Se revirtió la transacción. Quedaron cero lotes de la prueba.
- Se comprobó la sintaxis del cliente y el servidor. Con sesión y API de datos simuladas se verificaron los permisos por rol, las consultas por entidad, paginación, sesión requerida, revalidación antes de guardar y respuestas de conflicto.
- Chromium, con los estilos de la aplicación y una API simulada, completó el flujo a 390 y 1440 píxeles. Se verificaron guardar, revisar, aprobar, cancelar un descarte, confirmar el descarte, mostrar su historial y ocultar la acción de guardar a una membresía de solo lectura. No se detectó desbordamiento horizontal en esas dos vistas.
- Vercel marcó como listo el despliegue del código `2afc672441626cac9a2471beb51106ac3d3084ae`. El alias de Preview sirvió el cliente actualizado y devolvió 401 al intentar guardar sin sesión.
- Queda pendiente probar el recorrido completo con sesiones administrativas reales. Para aceptación, usa el archivo de ejemplo con una fecha de prueba, guarda el lote desde una cuenta, revisa y aprueba desde la otra, luego descarta y comprueba que siguen visibles la aprobación y el descarte. Actualiza el historial en cada cuenta para ver el nuevo estado.

## Siguiente incremento

El diario heredado es una vista de movimientos. Diseñar y probar la base de partida doble, con contabilización atómica de un lote aprobado, sin duplicar movimientos existentes. Antes de contabilizar la apertura real, se requiere confirmar la moneda funcional, fecha de corte y evidencia del saldo. Ningún lote de este bloque afecta el diario ni los informes financieros.
