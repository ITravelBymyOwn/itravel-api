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
- Multimoneda. El alcance publicado se describe abajo. Los pagos con valor en libros o débito bancario ingresado requieren respaldo del usuario. Los casos con moneda cruzada fuera del alcance o fechas fiscales y de movimiento distintas se revisan antes de contabilizar.
- Fuentes externas. Confirmar el acceso de pruebas a Hacienda y el respaldo de la aceptación del comprobante. La carga de tasas BCCR es manual hasta conectar su servicio. La declaración y el pago oficiales se distinguen de su registro interno.
- Validación fiscal. Cotejo de créditos, retenciones, anticipos y saldos a favor antes de ampliar los casos automáticos. [Tasas y fuentes normativas](monedas-usd-crc-y-tipo-de-cambio-fiscal.md).

## Estados internos en CRC con equivalente USD

En **Configuración contable → Estados financieros y movimiento de fondos**, seleccionar CRC y activar **Incluir equivalente de gestión en USD**. Se incluyen los importes de situación financiera, resultados, movimiento de fondos y detalle por cuenta. La moneda de los libros sigue siendo CRC. USD como moneda de los asientos solo consulta registros contabilizados directamente en USD.

El equivalente divide cada importe del estado por el tipo de cambio de venta BCCR registrado a la fecha **Hasta**. La tasa uniforme permite una lectura de gestión a una fecha, sin representar conversión histórica de ingresos y gastos ni revaluación contable. Se conserva el saldo en colones si la tasa falta o falla la consulta. El CSV conserva los importes en colones e incluye equivalente, tasa, fecha, revisión y fuente cuando está disponible.

Pruebas con datos de ejemplo en memoria: importes positivos, negativos, cero, redondeo, precisión, uso del tipo de cambio de la fecha final, CSV con columnas numéricas, ausencia de tasa y consulta nativa USD. Sin migración en este incremento.

## Proveedores, devoluciones y valoración anual

| Operación | Flujo en Preview |
|---|---|
| Factura en USD | En el comprobante seleccionar pendiente de pagar. La obligación se registra en CRC a la revisión BCCR de emisión y conserva el nominal en USD. |
| Pago parcial o total de una factura en USD | En **Pagos y reversiones** indicar USD cancelados y respaldo. Para banco CRC, ingresar el débito real en colones. Para banco USD, ingresar el valor en libros en CRC de los dólares que salieron. La diferencia se aplica a 4400 o 6600. Se conserva el nominal del débito para cotejar el extracto en USD. Los cargos bancarios se registran por su propio comprobante. |
| Devolución de PayPal Sandbox | Importar el movimiento y cotejar la nota de crédito aceptada. Cuando la nota coincide con el movimiento en fecha y con la tasa de la venta original, se separan base, IVA, tarifa recuperada si existe y diferencia cambiaria. Se conserva un saldo por devolver en USD. |
| Valoración anual | **Configuración contable → Valoración anual de saldos en USD**. Ingresar el componente USD conciliado, el valor previo en el libro, y su respaldo. Admite Bancos, PayPal y Proveedores. La tasa BCCR del 31 de diciembre se registra en **IVA y renta**. La confirmación crea el ajuste en cuentas de valoración al cierre y su reversión al 1 de enero, ambos con enlace en el mayor. Requiere diciembre y enero abiertos. El movimiento de fondos no trata la valoración como un cobro o pago. |

Pruebas transaccionales en Supabase QA. Facturas en USD y CRC, pagos parciales y totales, abono con ganancia y pérdida, reintento, saldo del proveedor, informe de saldos conciliado con el mayor, reversión, enlace de un débito USD a su extracto, nota de crédito separando IVA y tarifa, dos devoluciones que agotan la venta, rechazo de tasa no cotejada, valoración anual, reversión, saldo del balance, rastro en el mayor y ausencia de flujo de caja por el ajuste. Se verificaron permisos de los endpoints y tabla privada. Los datos de prueba se revirtieron.

### Datos y casos que requieren revisión

- Fecha y saldos de apertura reales. Para el cierre, aportar saldos USD conciliados, su valor contable en CRC y respaldo de cada cuenta. La pantalla calcula y propone el asiento al suministrar esos datos.
- La tasa oficial continúa con captura manual. La aceptación real de comprobantes de Hacienda sigue pendiente de una prueba con conexión habilitada. La pantalla de devoluciones coteja una nota aceptada y su referencia ingresadas por el administrador. No la emite.
- Una nota con fecha distinta al movimiento requiere separar el momento fiscal del pago. Una obligación en CRC pagada desde una cuenta USD requiere separar la base en CRC del valor del dinero USD. Estos casos quedan fuera del flujo automatizado de este incremento.
- El IVA acreditable en comprobantes de gasto conserva su revisión tributaria existente. El ajuste cambiario de cierre no presenta declaraciones ni crea un gasto bancario.

### Migraciones aplicadas

- `20261202211559_itbmo_settle_usd_supplier_balances_in_crc.sql`
- `20261202211707_itbmo_reconcile_usd_refunds_and_credit_notes.sql`
- `20261202212039_itbmo_revalue_verified_usd_balances_at_year_end.sql`
- `20261202212322_itbmo_reconcile_usd_bank_supplier_payments.sql`

[Referencia normativa del impuesto sobre la renta y diferencias cambiarias](https://sinalevi.go.cr/ResultadosNormativa/Informacion?param1=10969&param2=148972&param3=3+&param4=63821).
