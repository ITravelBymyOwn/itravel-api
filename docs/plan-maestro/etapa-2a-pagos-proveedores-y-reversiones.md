# Etapa 2A · Pagos a proveedores y reversión de gastos

2 de diciembre de 2026 · Supabase QA y `preview/creator-affiliates`

## Registro en Contabilidad

Abre un comprobante de gasto contabilizado y entra en **Pagos y reversiones**. Para una obligación con proveedores, registra un pago parcial o total en la moneda del asiento original. Usa la fecha efectiva, la referencia bancaria y el respaldo de la operación. Revisa y confirma el asiento. El pago debita Proveedores (2100) y acredita Bancos (1100). El saldo pendiente y el historial se actualizan al confirmar.

Desde el mismo panel puedes revertir el gasto original o un pago individual mediante un asiento que intercambia Debe y Haber. Si la obligación tiene pagos activos y corresponde revertir el gasto completo, registra primero la reversión de esos pagos con su respaldo. Los asientos originales, su historial bancario y sus vínculos se conservan. La reversión lleva fecha propia, motivo y autor. Cuando afecte Bancos, documenta el movimiento real o la corrección del registro contable. Las operaciones sólo registran asientos y evidencias en ITBMO.

## Controles e integración

- Sólo los administradores con permiso de edición pueden contabilizar. La base comprueba permisos por entidad y el RPC sólo es ejecutable por el servidor. La tabla tiene RLS y carece de acceso directo para el cliente.
- El asiento y el vínculo con el comprobante se guardan en la misma transacción. Se serializan las escrituras del mismo documento. La referencia identifica el pago dentro de ese documento, y un reintento idéntico devuelve el asiento existente. Una reversión tiene un único asiento de origen.
- Se rechazan montos por encima del saldo, períodos bloqueados y fechas anteriores al último movimiento registrado para ese comprobante. Los asientos con Bancos quedan disponibles para la conciliación existente por fecha, moneda y sentido. El mayor distingue los pagos y reversiones e identifica el asiento relacionado.
- Las diferencias de moneda, la redistribución entre varias cuentas bancarias, los ajustes fiscales y las notas de crédito electrónicas quedan pendientes de sus propios flujos.

## Migración y verificación

- `20261202164431_itbmo_expense_supplier_payments_and_reversals.sql` aplicada a Supabase QA. El repositorio conserva exactamente el SQL registrado en Supabase.
- En QA se probó con una transacción revertida el pago parcial, saldo pendiente, reintento, referencia repetida con importe distinto, exceso de saldo, fechas, bloqueo del período, reversión de pago y gasto, balance de partida doble, permisos y vínculo de los asientos en el mayor.
- Pruebas de sintaxis de los módulos, 16 comprobaciones del controlador con transporte simulado y prueba de interfaz con DOM simulado para cancelar, editar, revisar, confirmar y actualizar el saldo. Pendiente la aceptación desde una sesión administrativa en [contabilidad de Preview](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad).

## Aceptación

Con un comprobante de prueba por pagar, registra un pago parcial, verifica el saldo y localiza el asiento en el mayor. Prueba la reversión de ese pago y verifica que se restituya el saldo. Comprueba que una reversión del gasto deja su historial visible y que las nuevas partidas con Bancos se puedan conciliar con un extracto de prueba.

Siguiente bloque propuesto: auxiliar de cuentas por pagar, con antigüedad de saldos y filtros por proveedor, fecha y moneda.
