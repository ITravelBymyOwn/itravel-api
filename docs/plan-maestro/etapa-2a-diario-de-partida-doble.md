# Etapa 2A · Diario de partida doble y apertura

## Acceso en Preview

Abre **Contabilidad → Configuración contable** y elige la entidad. En **Saldos de apertura → Lotes e historial de apertura**, los editores pueden contabilizar un lote aprobado cuando la fecha y moneda del lote coinciden con la configuración confirmada. La acción pide confirmación. Un lote contabilizado muestra un enlace al asiento y queda bloqueado para descartar.

En **Diario de partida doble** se puede consultar el asiento de apertura con sus cuentas, el debe, el haber, la referencia y quién lo contabilizó. El **Libro de movimientos** sigue sirviendo para consultar las fuentes operativas existentes. Ventas, PayPal, devoluciones y gastos aún no pasan al diario mediante este bloque.

## Reglas e integridad

- La fecha del asiento de apertura es la fecha de corte confirmada y la moneda es la funcional. Los montos del CSV ya deben estar en esa moneda. La configuración requiere entidad, fecha, moneda y evidencia de quién confirmó la decisión. La API del portal solo lee esa configuración.
- PostgreSQL bloquea la fila del lote al contabilizar, vuelve a validar su aprobación y las cuentas de detalle y registra cabecera, líneas y nuevo estado en una sola transacción. El diario guarda importes en decimales exactos. Si faltan líneas o el debe o el haber difieren del total, la transacción completa falla.
- Un lote contabilizado referencia un solo asiento. El reintento devuelve esa referencia. La entidad admite un asiento de apertura. La API no ofrece edición, borrado ni reversión de asientos en este incremento.
- Se mantiene el acceso por membresía. Solo una membresía con edición puede contabilizar. Las tablas nuevas aplican RLS y el RPC de contabilización solo se concede al rol de servicio, que revalida la membresía. La clave se mantiene en el servidor.
- Migración `20261130142103_itbmo_accounting_double_entry_opening.sql`, aplicada exclusivamente en Supabase QA. Base recuperable del código `35d6cd962170b99651fd4ccf06ffa31f0d4e3ed2`. Si hubiera que revertir el despliegue de Preview, se conserva el esquema y el historial; no se borran asientos para revertir la aplicación.
- Referencias técnicas [restricciones diferidas en PostgreSQL](https://www.postgresql.org/docs/current/sql-createtrigger.html) y [funciones de base de datos en Supabase](https://supabase.com/docs/guides/database/functions).

## Verificación

- En Supabase QA y con el rol de servicio se verificaron los permisos, bloqueo de un borrador, configuración faltante, moneda y fecha que no coinciden, reversión de un intento descuadrado sin cambiar el estado del lote, rechazo de cabecera sin líneas, asiento balanceado, reintento desde otra membresía y descarte obsoleto rechazado. La prueba se revirtió en su totalidad. No quedaron asientos, lotes ni configuración de prueba.
- Con sesión y API de datos simuladas se verificaron alcance por entidad, acceso de solo lectura, bloqueo fuera de Preview, errores de la RPC, importes exactos y reintentos. Se comprobó sintaxis del cliente y del servidor.
- Chromium, con el CSS del portal y API simulada, pasó el flujo de borrador y descarte del bloque anterior y el nuevo flujo de configuración pendiente o incompatible, cancelación, contabilización y apertura del asiento, a 390 y 1440 píxeles.
- Con una sesión administrativa real, el recorrido disponible para aceptación es abrir el diario y revisar un lote aprobado. Debe aparecer el aviso de moneda funcional y fecha de corte pendientes. La contabilización desde una sesión real queda pendiente hasta contar con configuración confirmada para la entidad en Preview.

## Pendientes

Confirmar moneda funcional, fecha de corte y evidencia de los saldos para ITBMO Costa Rica antes de registrar su apertura. El siguiente bloque amplía el diario con períodos contables, mayor general y balance de comprobación sobre las líneas contabilizadas. La incorporación de otras fuentes requiere reglas por tipo de operación, conciliación y protección contra doble contabilización.
