# Etapa 2A · Saldos de apertura por proveedor y vencimientos

2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

## Registrar la asignación

1. Contabiliza un saldo de apertura con importe acreedor en **2100 · Proveedores**.
2. Archiva la factura o recibo original en la misma moneda. Desde **Vencimiento y saldo de apertura → Saldo de apertura**, registra el importe todavía pendiente al corte y su respaldo.
3. Consulta **Configuración contable → Cuentas por pagar por proveedor**. El saldo aparece desde el día de apertura con enlace al asiento original. La porción sin asignar sigue visible en la diferencia con 2100.
4. Desde el comprobante, usa **Pagos y reversiones** para registrar pagos con fecha posterior al corte. El diario guarda un vínculo con el asiento de apertura. La asignación puede retirarse con motivo mientras carezca de movimientos; la fecha, autor y respaldo quedan en la bitácora.

La asignación desglosa el crédito ya contabilizado. No genera otro asiento ni un segundo gasto. El sistema controla el tope disponible, el importe del comprobante, la identidad documental, la moneda y la concurrencia. Los documentos vinculados a apertura no pueden volver a contabilizarse como gasto nuevo.

## Vencimiento confirmado

Desde **Vencimiento y saldo de apertura → Vencimiento**, registra la fecha respaldada por factura o acuerdo. Si procede retirarla, deja el campo vacío e indica el motivo. Cada cambio conserva su revisión, fecha, autor y respaldo.

El auxiliar indica qué pagos están vencidos al corte y qué saldos carecen de fecha confirmada. La antigüedad sigue medida desde la emisión. Para clasificar un corte histórico se compara ese corte con el último vencimiento confirmado. Los saldos y pagos se calculan según las fechas de los asientos.

## Verificación

- Migración `20261202170941_itbmo_opening_payable_allocations_and_due_dates.sql` aplicada a Supabase QA, con el mismo SQL en GitHub. Nuevas tablas con RLS, RPC reservado al servidor y lectura/escritura limitada por membresía.
- Pruebas SQL con reversión de transacción: tope de 2100, dos asignaciones y retiro, fechas y revisión de vencimiento, corte histórico, pago parcial y reversión, continuidad de pagos ordinarios, bloqueo de duplicidad, conciliación en el mayor y trazabilidad.
- Comprobaciones de sintaxis y controlador para permisos, validación y parámetros del RPC. Pendiente verificación con una sesión administrativa y documentos reales de QA. Los datos de prueba se revirtieron.
