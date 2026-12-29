# Smart Catalog — traspaso QA → producción
Estado: control de integridad inicial verificado en QA. **No se ha autorizado ni iniciado el traspaso.**
El catálogo persistente y sus procesos de enriquecimiento no viajan automáticamente al fusionar la rama.

## Condiciones antes de activar producción
- Mantener `preview/astra` y Supabase QA como origen hasta aprobar la salida. Los endpoints y Edge Functions tienen actualmente guardas QA explícitas; no eliminarlas ni apuntar producción a QA.
- Preparar migraciones revisadas de tablas, índices, RLS, permisos, funciones y vista progresiva. Inventariar las dependencias de cron, extensiones y Vault; no copiar comandos, credenciales ni hashes de autenticación de QA. Proveer credenciales independientes de producción y activar solo con proyecto/entorno correctos.
- Crear respaldo independiente y punto de restauración. Transferir únicamente datos del catálogo de fuentes verificables, evidencia, traducciones, relaciones y referencias de fotos revisadas; revisar campos y procedencia antes del export. Excluir usuarios, reservas, pagos, contactos, búsquedas individuales, secretos, leases, webhooks y sesiones. Los estados de trabajos in-flight se reencolan con leases de destino y nunca se copian literalmente.
- Mantener identidad QID, ID por ciudad y claves estables de evidencias; importar de forma idempotente sin sobreescribir contenido ya validado. Transferir objetos autorizados con hash, licencia y atribución; no guardar fotos en JSON ni exponer buckets privados.
- Separar la lectura progresiva de la aprobación operativa. Una ficha básica no exige foto, descripción en seis idiomas ni horario; una decisión de ruta sí requiere la evidencia pertinente. Desconocido no significa cero o disponibilidad confirmada.
- Mapear las seis automatizaciones al proyecto destino: descubrimiento, idiomas, información operativa, preparación de foto, fuentes oficiales, perfil estructurado. El calendario de QA es referencia, no un permiso para duplicar capacidad. Mantener el presupuesto total inicial aprobado, sin expandir IA paga ni almacenamiento sin autorización.
- No ejecutar dos motores globales independientes sobre el mismo backlog: usar un solo escritor autorizado por catálogo y ventana de corte. Si durante la transferencia se siguen descubriendo registros, capturar y reconciliar la delta con un corte consistente; pausar temporalmente claims del origen únicamente durante la ventana final aprobada. No parar QA ahora.

## Control de traspaso
Ejecutar `scripts/smart-catalog-release-manifest.sql` con acceso administrativo de solo lectura y proyecto seleccionado explícitamente. Comprueba:
- Cantidad de ciudades por estado y digest SHA-256 del contenido conservable de cada grupo (no imprime los payloads).
- Cantidad de fichas, ciudades cubiertas, QID únicos, duplicados, estado de descubrimiento y digest SHA-256 de la proyección.
- Registro de idiomas, permisos mínimos de la vista, inventario de los seis cron y resultado de la última ejecución; un cron exitoso por sí solo no prueba que cada tarea haya completado trabajo.
- Configuración de preparación de fotos, sin copiar credenciales.

El manifiesto no exporta contenido ni modifica base de datos. Aplicar primero el esquema de destino: una consulta fallida por objetos ausentes significa que el destino no está preparado. Comparar un snapshot consistente o el conjunto de IDs migrados; si producción ya contiene datos, separar los IDs preexistentes y reconciliar sus diferencias en vez de exigir igualdad global. El digest de ciudades incluye el estado y evidencia; cualquier transformación autorizada de estados debe quedar reconciliada explícitamente. No publicar si faltan fichas o hay duplicados, diferencias inexplicadas, permisos públicos, errores de migración o tareas cruzadas QA/prod. Validar por ciudad y por idioma, y verificar fotos reales con licencia mediante un muestreo.

## Activación y recuperación
1. Ensayar migración y restauración en staging separado; comprobar el acceso HTTP y construcción de itinerarios en los seis idiomas.
2. Obtener autorización de Esteban antes de modificar producción. Mantener interruptor de lectura/enriquecimiento deshabilitado hasta que se aprueben esquema, integridad y permisos.
3. Activar lectura con datos migrados; comprobar cards y checkout sin alterar itinerarios previos. Activar trabajos de forma escalonada, con credenciales, cotas y alertas propias.
4. Verificar cambios reales de conteos/evidencia, latencia, cuotas y resultados de ejecución; supervisión diaria y alerta de interrupciones. Conservar catálogo existente si falla el enriquecimiento.
5. Rollback: deshabilitar nuevos claims/escrituras y el nuevo endpoint si corresponde; revertir aplicación al respaldo sin borrar contenido ya validado. Reconciliar sincronización antes de reactivar. No hacer restauración indiscriminada de usuarios/pagos.

Pendiente: scripts de export/import específicos de esquema, prueba de importación en staging, transferencia de fotos, configuración de producción con guardas y pruebas reales de workers. El control de integridad en QA no implica que la promoción esté lista.

## Preflight de esquema — verificación del 29/12/2026
Ejecutar primero `scripts/smart-catalog-schema-preflight.sql` en los dos proyectos seleccionados explícitamente. No depende de que existan las tablas del catálogo; inventaría relaciones, columnas, restricciones, índices, funciones, permisos de roles cliente/RLS y cuatro objetos base sin leer filas, cuerpos de funciones, secretos ni comandos cron. Este es un control estructural preliminar, no una comparación completa de definiciones ni una autorización para migrar.

Resultado observado en consultas de solo lectura el 29/12/2026: QA tenía 22 relaciones y 21 funciones públicas con prefijo `smart_catalog_`, los cuatro objetos base presentes, ninguna tabla de ese conjunto sin RLS y ningún privilegio de tabla ni ejecución de función detectado para `anon` o `authenticated`. La consulta equivalente contra producción devolvió cero relaciones y cero funciones con ese prefijo y ausencia de los cuatro objetos base. No interpretar la lista vacía de permisos como una validación de seguridad de producción. Confirmar esta diferencia antes de cualquier intervención; no se modificó ningún proyecto. QA tenía 1.417 ciudades, 2.720 fichas progresivas sin duplicado por ciudad/QID y seis tareas activas con su última ejecución reportada exitosa. Los conteos son una instantánea, no un objetivo fijo; las tareas exitosas no demuestran automáticamente enriquecimiento completo.

Siguiente puerta: preparar y ensayar el esquema de destino con controles deshabilitados y credenciales propias; reconciliar definición completa, dependencias, registros, evidencias, fotos y permisos en staging antes de solicitar aprobación. La promoción de código no sustituye este proceso.
