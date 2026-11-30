# Etapa 1B · Permisos, historial y vínculo documental

En Contabilidad de Preview, Configuración contable permite cambiar el nombre visible de la entidad a las cuentas con permiso explícito de edición. El historial conserva fecha, nombre anterior y nuevo. La base registra también al autor. Un formulario con una versión anterior devuelve 409, refresca la ficha y pide revisar antes de guardar. Guardar el mismo nombre no crea una entrada.

Los dos administradores habilitados de QA recibieron membresía para ITBMO Costa Rica. El servidor exige sesión registrada, acceso contable vigente y membresía de la entidad. Las nuevas altas administrativas requieren asignación explícita de entidad. El permiso de edición se verifica de nuevo en la operación SQL que guarda cambio e historial en la misma transacción.

El archivo existente se vincula a ITBMO Costa Rica por clave foránea. Los comprobantes nuevos reciben la misma entidad por defecto; listado, descarga y marcado como listo filtran por entidad. Al aplicar la migración, QA tenía cero comprobantes. La migración también asigna la entidad a filas preexistentes sin copiar archivos ni cambiar rutas de almacenamiento. El archivo continúa operando para esa única entidad. Otras áreas contables y el alta o selección de otra entidad para documentos quedan pendientes de segregación integral. Monedas y jurisdicciones siguen en consulta.

## Pruebas en QA
- SQL antes y después de aplicar la migración: cambio e historial en una transacción, autor registrado, versión anterior rechazada, nombre idéntico sin entrada, usuario ajeno rechazado, funciones y tablas sin acceso de roles cliente, clave documental obligatoria y valor por defecto. Las escrituras de prueba se revirtieron.
- API con datos simulados: listado de entidades, vínculo y filtro documental, acceso correcto a historial, permiso de solo lectura y conflicto 409. Sintaxis de servidor y navegador comprobada.
- Aceptación pendiente con ambas sesiones reales: abrir Configuración contable en dos navegadores; cambiar el nombre con una cuenta, abrir el historial, intentar guardar desde la otra ficha desactualizada y restaurar el nombre visible. Cargar un comprobante QA, comprobar su listado y descarga con permiso.

Siguiente bloque: reglas contables y fiscales versionadas con vigencia, fuentes y aprobación. Cualquier aplicación automática a transacciones requiere pruebas específicas.
