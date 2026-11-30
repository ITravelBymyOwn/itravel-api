# Etapa 1C · Registro versionado de reglas

Ruta en Preview: **Contabilidad → Configuración contable → Reglas contables y fiscales**.

Cada regla pertenece a una entidad y a una jurisdicción ya registrada. Identifícala con un código estable y el tipo contable o fiscal. Para una nueva versión, reutiliza código, jurisdicción y tipo. Cada alta requiere título, criterio, referencia de respaldo y fecha inicial de vigencia. El enlace HTTPS es opcional. Un alta idéntica a un borrador abierto reutiliza ese borrador.

Las versiones entran como borrador. Un administrador con permiso de edición puede aprobar o rechazar indicando el motivo. La decisión registra autor y fecha en Supabase. Una versión revisada queda cerrada y puede sustituirse registrando otra. No puede haber dos versiones aprobadas de la misma regla con la misma fecha de inicio. Si se integra un consumidor en el futuro, deberá resolver la versión aprobada con la fecha de inicio más reciente que sea igual o anterior a la fecha de la operación, registrar su identificador y preservar el resultado histórico.

La aprobación aquí es interna. Ninguna de estas reglas modifica liquidaciones, documentos, impuestos, asientos, checkout o campañas. El bloque no precarga tasas ni interpretaciones fiscales. Solo las cuentas con membresía pueden consultar, y se comprueba el permiso de edición tanto en el servidor como en las funciones de Supabase. Se conserva RLS y se revoca acceso directo a roles cliente.

## Evidencia técnica
- Pruebas SQL revertidas, antes y después de la migración en QA: numeración, alta idempotente, jurisdicción registrada, usuario ajeno, aprobación, rechazo, segunda revisión bloqueada, conflicto de vigencia y autor de revisión.
- API simulada: filtro por entidad, paginación, permisos de consulta/edición, fechas inválidas, fuente no HTTPS y conflicto 409. Sintaxis JavaScript validada.
- Aceptación en dos sesiones reales: registrar un borrador QA con fuente de prueba, revisar desde la otra cuenta, comprobar el estado y registrar una segunda versión sin perder la primera. Una persona sin membresía no accede.

Próximo incremento: utilizar el registro en una simulación por fecha, con casos de prueba por jurisdicción y contabilización automática desactivada.
