# Etapa 2A · Períodos, mayor y balance de comprobación

## Uso en Preview

En **Contabilidad → Configuración contable → Períodos y libros contables**, selecciona la entidad, el mes y una moneda registrada. Presiona **Consultar mes contable**. El balance de comprobación muestra saldos iniciales, débitos y créditos del mes, y saldos finales deudores y acreedores. En **Mayor general**, selecciona una cuenta para ver los movimientos, las referencias de los asientos y el saldo acumulado. El saldo final abarca todo el mes; la paginación solo cambia las filas que se muestran.

El período corresponde a un mes calendario. Su estado se aplica a toda la entidad, para todas sus monedas. Un mes sin eventos figura abierto. Los editores pueden bloquearlo y reabrirlo con motivo y confirmación. El historial guarda fecha, responsable, motivo y versión. La pantalla muestra los diez cambios recientes. El bloqueo es un control de contabilización. El cierre contable con ajustes y asientos de cierre corresponde a otro bloque.

## Datos y exactitud

- Los reportes consultan cabeceras y líneas del diario de partida doble. Los borradores, los lotes solo aprobados y el libro operativo de movimientos quedan fuera de los cálculos.
- Se usa una moneda por consulta. El saldo inicial suma el histórico previo al mes y el saldo final añade movimientos hasta el fin de ese mes. Si la apertura se contabiliza dentro del mes, aparece como asiento de ese mes. Puede haber saldo previo en un mes sin movimientos.
- PostgreSQL calcula importes en decimales exactos. La API entrega cadenas decimales. El mayor utiliza orden de fecha y referencia como criterio estable dentro de la misma fecha.
- El cambio de estado compara la versión observada antes de guardar. El bloqueo de un mes y la escritura de asientos comparten una exclusión por entidad y mes. El control se aplica al insertar cabeceras en el diario y conserva los asientos existentes.
- RPCs con permisos del invocador, concedidas al rol de servicio. La API y las funciones comprueban las membresías. Las membresías de lectura pueden consultar. Las de edición pueden cambiar el estado.

## Verificación y recuperación

- Supabase QA comprobó el bloqueo de una apertura, la reapertura y aprobación funcional del asiento, el rechazo de una versión anterior, el histórico, los importes exactos, el arrastre de saldos, el aislamiento por moneda y la paginación del mayor con 52 movimientos. La transacción se revirtió, con cero eventos o asientos de prueba persistentes.
- La API se probó con sesión y Supabase simulados. Se verificaron alcance, permisos, parámetros inválidos, conflicto y mensaje de bloqueo al intentar contabilizar. Se comprobó la sintaxis.
- Chromium, a 390 y 1440 píxeles y con API simulada, verificó el balance, el mayor paginado, la cancelación, el bloqueo, la reapertura, el historial y el rol de lectura. Se distinguió el botón de consulta de estos libros del botón existente del libro operativo.
- Migración `20261130142724_itbmo_accounting_periods_and_reports.sql` aplicada exclusivamente en Supabase QA. Base recuperable del código `766f68b6f90e328570acefd8bb9aaf7381c29796`. Una reversión de interfaz puede conservar el esquema y el historial. Antes de revertir el código con un mes bloqueado, asegurarse de conservar el acceso al flujo de reapertura.
- Referencias técnicas [funciones de ventana en PostgreSQL](https://www.postgresql.org/docs/current/functions-window.html) y [funciones de base de datos en Supabase](https://supabase.com/docs/guides/database/functions).

## Aceptación y siguiente bloque

Con una sesión administrativa de Preview, consulta un mes y la moneda CRC. Si el diario permanece vacío, deben aparecer totales en cero. En un mes de prueba se puede bloquear, reabrir y verificar las dos decisiones en el historial. La aceptación autenticada y la confirmación de moneda funcional, fecha de corte y evidencia de apertura para ITBMO quedan pendientes.

El siguiente bloque convierte operaciones verificadas del libro operativo en asientos de partida doble. Debe empezar por una fuente, con cuentas y contrapartidas validadas, conciliación de importes e identificador estable para evitar duplicados.
