# Contabilización de USD en el libro en colones de ITBMO

Actualizado el 2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

## Configuración confirmada

Esteban confirmó CRC como moneda funcional, USD para todas las ventas de itinerarios, y USD o CRC para los gastos. El ejercicio cierra el 31 de diciembre. Se conservan la moneda y el importe original de la operación. La apertura real espera fecha de corte y saldos documentados.

| Operación | Tratamiento habilitado en Preview |
|---|---|
| Venta doméstica de itinerario | Cobro PayPal Sandbox y comprobante aceptado. Se registra el bruto convertido y se separan ingreso e IVA. Registrar respaldo de que la fecha fiscal coincide con la fecha de la captura en Costa Rica. |
| Tarifa de la captura | Tras cotejar la actividad de PayPal, toma la revisión del tipo de cambio fijada en el asiento de venta. |
| Gasto en USD pagado por banco | Pago del día de emisión, con débito en colones que coincide con el asiento propuesto y respaldo. Los documentos con IVA potencialmente acreditable siguen su revisión fiscal. |
| Operación en CRC | Mantiene el flujo nativo y la moneda se conserva. |

En [IVA y renta](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#iva-renta), registrar el tipo de cambio de venta del BCCR y su fuente. Preparar el asiento desde la cola de ventas o el comprobante de gasto. Comparar los importes antes de confirmar. En el mayor general se pueden comprobar el importe original, la fecha y la revisión del cambio, y los respaldos. Cambiar la tasa después de haber confirmado un asiento conserva la revisión de ese asiento.

## Verificación y despliegue

Migración `20261202203604_itbmo_post_sales_fees_and_paid_expenses_with_fx.sql` aplicada a Supabase QA. La prueba transaccional verificó el bloqueo ante una tasa ausente, la evidencia de la fecha fiscal, el IVA en CRC, la repetición idempotente de la venta, la tarifa con la tasa original tras una nueva revisión, un gasto con tasa vigente, el rechazo de una tasa desactualizada o de una obligación en USD, el bloqueo de devoluciones convertidas y la trazabilidad en el mayor. Una segunda prueba registró un gasto nativo en CRC y liquidó el IVA mensual de la venta USD ya convertida (₡650 en la cuenta 2220). Se verificó que los clientes públicos y autenticados no ejecutan los RPC privados ni leen su rastro directamente. La prueba deshizo sus datos y verificó cero registros de conversión restantes. Sintaxis de los dos módulos JavaScript comprobada. [Vercel Ready](https://vercel.com/itravelbymyowns-projects/itravelbymyown-api/8wVziLHgZhtcmssfGR32roSzTgv8) para el commit funcional `ad53e02`. La ruta contable respondió HTTP 200 y sirvió el módulo `v33`. La revisión personal se realiza en [Contabilidad de Preview](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad) con una sesión administrativa.

## Condiciones para el cierre

- Apertura real. Fecha de corte y saldos por cuenta y moneda, con referencias de bancos, PayPal, cobros, obligaciones y activos que correspondan.
- Multimoneda. Cuentas por pagar en USD, devoluciones con nota de crédito y diferencias cambiarias, conciliación cuando el débito real difiere del asiento propuesto, y reexpresión al cierre.
- Fuentes externas. Confirmar el acceso de pruebas a Hacienda y el respaldo de la aceptación del comprobante. La carga de tasas BCCR es manual hasta conectar su servicio. La declaración y el pago oficiales se distinguen de su registro interno.
- Validación fiscal. Cotejo de créditos, retenciones, anticipos y saldos a favor antes de ampliar los casos automáticos. [Tasas y fuentes normativas](monedas-usd-crc-y-tipo-de-cambio-fiscal.md).

## Estados internos en CRC con equivalente USD

En **Configuración contable → Estados financieros y movimiento de fondos**, seleccionar CRC y activar **Incluir equivalente de gestión en USD**. Se incluyen los importes de situación financiera, resultados, movimiento de fondos y detalle por cuenta. La moneda de los libros sigue siendo CRC. USD como moneda de los asientos solo consulta registros contabilizados directamente en USD.

El equivalente divide cada importe del estado por el tipo de cambio de venta BCCR registrado a la fecha **Hasta**. La tasa uniforme permite una lectura de gestión a una fecha, sin representar conversión histórica de ingresos y gastos ni revaluación contable. Se conserva el saldo en colones si la tasa falta o falla la consulta. El CSV conserva los importes en colones e incluye equivalente, tasa, fecha, revisión y fuente cuando está disponible.

Pruebas con datos de ejemplo en memoria: importes positivos, negativos, cero, redondeo, precisión, uso del tipo de cambio de la fecha final, CSV con columnas numéricas, ausencia de tasa y consulta nativa USD. Sin migración en este incremento.
