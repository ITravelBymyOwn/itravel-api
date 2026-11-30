# Etapa 2A · Estados de cuenta, partidas pendientes y control mensual

## Uso en Preview

1. En **Contabilidad → Configuración contable → Estados de cuenta y conciliación mensual**, selecciona el mes, la moneda y el mismo alias que usaste al contabilizar retiros de PayPal. Usa un alias estable por cuenta. Evita introducir el número de cuenta completo.
2. Prepara un CSV separado por comas con encabezado `fecha,referencia,importe`, fechas `AAAA-MM-DD`, referencias únicas e importes con punto decimal. Los créditos son positivos y los débitos negativos. El archivo admite hasta 500 movimientos de un mes, 256 KiB y dos decimales. Si hay varios archivos para la misma cuenta y mes, se pueden importar por partes.
3. Importa el archivo y registra el saldo inicial y final del extracto con su referencia de respaldo. El sistema conserva cada revisión de saldos con autor y fecha. Repetir sin cambios conserva la revisión existente.
4. Revisa las partidas pendientes y las diferencias. La fila enlaza la referencia del asiento y el ID del retiro cuando existe un abono de PayPal contabilizado.

## Cotejo y controles

- El cotejo compara alias, referencia, fecha, moneda e importe con el abono de PayPal contabilizado. Identifica coincidencias, diferencias, movimientos bancarios sin abono de PayPal y abonos del diario que faltan en el extracto. El detalle muestra pendientes primero y se puede paginar. Los totales abarcan todo el mes.
- El control del extracto compara saldo inicial más el neto importado con saldo final. El indicador queda en orden solo cuando existen saldos de control, la diferencia es cero y no hay partidas pendientes dentro del alcance del reporte. También se muestra si el período contable está abierto o bloqueado. El indicador no cambia ese estado.
- La importación conserva una fila por entidad, alias, moneda y referencia. Reimportar el mismo movimiento no genera otra fila. Una referencia existente con datos distintos rechaza el lote completo. La corrección auditada de filas ya importadas requiere un flujo posterior.
- Solo los miembros con edición pueden importar o guardar saldos. Los datos se mantienen separados por entidad y cuenta con RLS y acceso a través de la API.
- Por ahora el cotejo automático cubre abonos de PayPal a bancos. Otros créditos o débitos aparecen como pendientes. Este control no cierra el período ni genera asientos. Los saldos de control son datos del extracto, sin comparar un saldo global de 1100 contra una sola cuenta bancaria.

## Verificación y recuperación

- Supabase QA verificó integración con retiros, diferencias de fecha e importe, movimientos pendientes en ambos orígenes, signos, cálculo de saldos, revisiones y reintentos, rechazo atómico por referencia, permisos y paginación. Los datos de prueba se revirtieron.
- Node verificó sintaxis, procesamiento del CSV, permisos, campos inválidos, conflicto y respaldo de saldos. Chromium a 390 y 1440 píxeles verificó importación, cotejo, saldos y paginación con API simulada.
- Migración `20261130154503_itbmo_accounting_bank_statements_and_month_checks.sql` aplicada solo en Supabase QA. Base recuperable `ec72b372ba72109cef753b1651bc713b63f36a72`. Una reversión de la interfaz puede conservar el esquema y la trazabilidad.
- Queda pendiente la aceptación con sesión administrativa, un retiro de pruebas contabilizado y un extracto documentado. Para verificar, importa una fila que coincida con el abono y guarda los saldos. Puedes consultar el mismo mes omitiendo otro abono para verificar que quede pendiente.

El siguiente grupo amplía la resolución de partidas con correcciones auditadas y conciliación de gastos y otros movimientos bancarios, antes de integrar el control al cierre.
