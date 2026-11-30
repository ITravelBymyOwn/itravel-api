# Etapa 2A · Devoluciones y notas de crédito en PayPal

## Uso en Preview

1. Importa la actividad de PayPal Sandbox con **Transaction ID**, **Transaction Event Code** y **Reference Txn ID**. El último campo identifica la transacción original. Se puede reimportar un movimiento previo para completar la referencia si los demás datos coinciden. [Formato del reporte de PayPal](https://developer.paypal.com/reports/activity-download).
2. En **Contabilidad → Consultar ventas → Conciliar devoluciones de PayPal**, abre la venta original. El panel muestra el bruto, lo ya devuelto y el saldo por devolver. Coteja el ID de la devolución.
3. Registra la clave, la fecha, la base, el IVA y la referencia de aceptación de la nota de crédito. Comprueba que la nota aceptada refiere al comprobante original mostrado y que los importes corresponden. La verificación de la respuesta de Hacienda es una confirmación del administrador. El sistema todavía no emite ni valida en línea la nota. [Documentación de Hacienda](https://atv.hacienda.go.cr/ATV/ComprobanteElectronico/frmAnexosyEstructuras.aspx).
4. Revisa el asiento, confirma y compara el historial. Cada devolución contabilizada guarda el ID de PayPal, la nota de crédito, la referencia de aceptación y el asiento vinculado a la venta.

## Regla de contabilización

- Se admite el evento T1107 con salida de fondos y padre exacto igual a la captura de la venta ya contabilizada. Deben cuadrar moneda, bruto negativo, tarifa recuperada y neto. La devolución y la nota deben compartir fecha para este flujo. Los casos con fechas distintas requieren reconocimiento separado. [Códigos de evento de PayPal](https://developer.paypal.com/reports/reference/t-codes/).
- Se debita 4300 por la base devuelta y, si aplica, 2200 por el IVA consignado en la nota. Se acredita 1110 por la salida de fondos. Cuando el mismo movimiento recupera tarifa, se acredita 5100 hasta el saldo de tarifa ya contabilizado para esa venta. Los abonos independientes y contracargos quedan para reglas específicas.
- El bloqueo por venta serializa devoluciones simultáneas. Las sumas de bruto, base, IVA y tarifa recuperada quedan acotadas por sus asientos de origen. El ID de devolución y la clave de la nota son únicos. Reintentar una devolución ya registrada devuelve su asiento. El período del reembolso debe estar abierto.
- El flujo exige el asiento de la venta original. Si el pago se reembolsó antes de registrar ese asiento, este flujo no reconstruye el histórico. La conciliación respeta los movimientos originales y no ejecuta reembolsos en PayPal.

## Verificación y recuperación

- Supabase QA verificó en una sola transacción la apertura, venta con y sin IVA, registro de tarifa, dos devoluciones parciales que agotan el saldo, devolución total en un movimiento, recuperación de tarifa, identificación de la captura, reimportación de una referencia faltante, límites acumulados, nota repetida, mes bloqueado, historial, reintento y saldos del mayor. La aceptación fiscal fue simulada dentro de la transacción. Se revirtieron los datos del ensayo.
- Node verificó sintaxis, compatibilidad con CSV previos y nuevos, permisos, validación de evidencia y bloqueo de la API. Chromium con API simulada verificó el recorrido y el historial a 390 y 1440 píxeles.
- Migración `20261130152441_itbmo_accounting_paypal_refunds.sql`, aplicada exclusivamente en Supabase QA. Base recuperable del código `432b6ed4f86615e1c0bfc44e2fae7c724ed115c6`. Una reversión del cliente puede conservar el esquema y la trazabilidad.
- Queda pendiente el recorrido autenticado con CSV real de Sandbox y respuesta de aceptación de Hacienda. Requiere una venta de pruebas contabilizada.

El siguiente grupo reúne conciliación de movimientos de PayPal a banco, expedientes de diferencias cambiarias y trazabilidad de movimientos por fuente en el mayor.
