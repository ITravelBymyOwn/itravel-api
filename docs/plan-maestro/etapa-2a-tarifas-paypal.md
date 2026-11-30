# Etapa 2A · Conciliación de tarifas de PayPal

En **Contabilidad → Consultar ventas → Conciliar tarifa de PayPal**, abre una captura contabilizada. Importa primero el CSV de la actividad de la cuenta PayPal Sandbox correspondiente mediante **Libro de movimientos → Importar actividad de PayPal**. El cotejo muestra bruto, tarifa, neto, asiento original y propuesta. Un editor puede confirmar la contabilización. El asiento aparece en el mayor de la cuenta 5100.

## Regla inicial

- Usa el ID exacto de la captura, la fecha contable de Costa Rica, su moneda y el bruto del asiento de venta. Solo admite cobros liquidados que figuran en la importación del libro operativo, con tipo de movimiento compatible, tarifa negativa en centavos y bruto más tarifa igual a neto. Si la tarifa reportada es cero y los importes cuadran, no genera asiento. Una diferencia de fecha, moneda o importe requiere revisión.
- Registra el débito a 5100 por la tarifa y el crédito a 1110 por el mismo importe. La venta conserva su importe bruto. Los cargos de afiliados siguen su flujo existente, que incorpora la tarifa en el asiento de la liquidación.
- Requiere que exista el asiento de la venta. El control de períodos impide contabilizar en meses bloqueados. La escritura vincula el movimiento importado y el asiento original; aplica unicidad a ambos, cuadre diferido y una sola transacción. Reintentar devuelve el asiento existente.
- El CSV sigue siendo una importación manual. Solo se comparan los datos ya registrados. La cuenta de origen del CSV debe verificarse al importarlo. Las devoluciones, comisiones de divisas y tarifas en movimientos independientes requieren sus propias reglas.
- Referencias de PayPal [Activity Download](https://developer.paypal.com/reports/activity-download) y [códigos de evento](https://developer.paypal.com/reports/reference/t-codes/).

## Verificación

- Supabase QA verificó permisos, venta pendiente, movimiento faltante, diferencia de fecha, tarifa cero, propuesta, bloqueo, reapertura, contabilización, reintento, vínculo con la fuente y saldo neto en el mayor. Las pruebas se revirtieron y quedaron cero movimientos o asientos de tarifa del ensayo.
- Se comprobó la sintaxis y se probó con dobles de prueba la autorización, el bloqueo de períodos, el panel, la cancelación y el resultado de contabilizar. La prueba visual y el recorrido autenticado con un CSV de Sandbox quedan pendientes.
- Migración `20261130151734_itbmo_accounting_paypal_capture_fees.sql`, aplicada exclusivamente en Supabase QA. Base recuperable `5aa0be3151b7421218579fb7de4e69a5d18b1764`. Una reversión del cliente puede conservar el esquema y la trazabilidad.

Para aceptar el bloque con datos de Sandbox, utiliza una captura cuyo asiento de venta esté registrado y una fila del reporte con su ID, fecha, moneda y bruto. Coteja y confirma. Verifica en el mayor el débito a 5100 y el crédito a 1110. La prueba con datos de origen sigue pendiente de la apertura y de un comprobante válido para contabilizar la venta.

El siguiente bloque es la conciliación de devoluciones totales y parciales contra el asiento original, con controles de importe acumulado y expediente fiscal cuando corresponda.
