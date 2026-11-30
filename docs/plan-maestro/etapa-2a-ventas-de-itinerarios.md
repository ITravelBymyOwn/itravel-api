# Etapa 2A · Ventas de itinerarios en el diario

## Acceso en Preview

En **Contabilidad**, consulta la sección de ventas de prueba y abre **Revisar asiento de la venta** en una captura. Al consultar, el sistema coteja el registro de pago con la cola de facturación. Evalúa el estado de la captura, importe, moneda, fecha, producto y posibles reembolsos. La base y el impuesto provienen de los importes registrados en el expediente fiscal.

Si la revisión fiscal está completa y los números cuadran, se muestra el asiento propuesto. La acción de contabilizar requiere permiso de edición, comprobante aceptado con clave y referencia a la respuesta de Hacienda, apertura contabilizada, moneda funcional, captura posterior al corte y mes abierto. El portal pide confirmación. Puedes buscar el asiento mediante su referencia en el mayor, cuenta 4100.

## Regla y alcance

- Solo entran las ventas verificadas de itinerarios de PayPal Sandbox en este incremento. Se usa la fecha de captura en la zona horaria de Costa Rica.
- El asiento debita 1110 por el bruto capturado, acredita 4100 por la base registrada y, cuando el expediente consigna IVA, acredita 2200 por ese importe. Esta integración reutiliza el tratamiento fiscal del expediente y no fija tasas ni modifica la revisión, emisión o entrega de comprobantes.
- La tarifa de PayPal, liquidaciones, comisiones de colaboradores y devoluciones requieren sus propios asientos y conciliaciones. El débito de la venta usa el cobro bruto antes de esas deducciones. Una venta reembolsada antes de contabilizar queda fuera de esta regla.
- El asiento enlaza el pago, su captura, la clave del comprobante, la versión de la regla y el responsable. La transacción conserva el cuadre, respeta el bloqueo y protege de duplicados por pago y captura. La referencia de PayPal es única también frente al flujo de cobros de afiliados. Un reintento válido devuelve el asiento existente.
- La API aplica membresía por entidad y la función de escritura la vuelve a comprobar. No se cambiaron el checkout, los precios ni los flujos fiscales existentes.

## Verificación y recuperación

- Supabase QA verificó capturas de prueba con y sin IVA, comparación de captura, revisión y aceptación fiscal, exclusión de un reembolso antes de contabilizar, apertura, mes bloqueado, fecha local, asientos balanceados, reintentos y reflejo en el mayor. El estado aceptado se simuló con datos de prueba dentro de la transacción. Se revirtieron los datos y quedaron cero ventas y asientos del ensayo.
- API simulada verificó sesión, membresía de lectura y edición, UUID, disponibilidad de contabilización, período bloqueado y desactivación en producción. Chromium con API simulada verificó el flujo de ventas y la regresión del flujo de afiliados a 390 y 1440 píxeles.
- Migración `20261130144545_itbmo_accounting_itinerary_sale_posting.sql`, aplicada exclusivamente en Supabase QA. Base recuperable del código `e343a44ade532a4f30381a826d88fdcd2777055e`. Revertir la interfaz puede conservar el esquema y la trazabilidad.
- La prueba autenticada con una captura real de Sandbox y un comprobante efectivamente aceptado por Hacienda queda pendiente de la conexión fiscal de pruebas y de confirmar la apertura. En Preview se puede consultar una venta revisada y comprobar el aviso de aceptación pendiente.

## Siguiente bloque

Conciliar las tarifas de PayPal con capturas verificadas. Las devoluciones requieren una regla aparte, documentos fiscales cuando correspondan y vínculo con el asiento original. Mantener el vínculo de cada operación para evitar duplicar los gastos de procesamiento y reconocer el importe de las devoluciones una sola vez.
