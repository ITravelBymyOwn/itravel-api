# Etapa 2A · Retiros de PayPal, diferencias cambiarias y mayor

## Uso en Preview

En **Contabilidad → Configuración contable → Conciliar retiros de PayPal al banco**, importa previamente el CSV de PayPal Sandbox desde el libro de movimientos. Coteja el ID del retiro y registra los datos del abono confirmado por el banco. Usa un alias único y estable para la cuenta y una referencia de la evidencia del estado bancario. El revisor confirma el abono y que la cuenta pertenece a ITBMO.

Para una conversión, ingresa el valor contable del total retirado, incluido el cargo, en moneda funcional y con su respaldo antes del retiro. Usa el importe del abono antes de cargos bancarios identificados por separado. Revisa los dos asientos y la diferencia antes de contabilizar.

El historial muestra los 20 retiros más recientes. Buscar un ID ya conciliado recupera los identificadores y referencias de respaldo. En **Períodos y libros contables → Mayor general**, abre el tipo de movimiento de una fila para consultar su asiento, referencia de origen y asiento relacionado, si aplica. También se identifican aperturas, ventas, tarifas, devoluciones y liquidaciones de afiliados.

## Regla de contabilización

- Se admiten salidas completadas con códigos T0400, T0401 o T0403 y un abono bancario respaldado. Con importes negativos en PayPal, el principal transferido es el bruto en valor absoluto. La tarifa se suma a la salida total de PayPal. En la misma moneda, el abono debe coincidir con el principal. [Códigos de evento](https://developer.paypal.com/reports/reference/t-codes/) y [campos de Activity Download](https://developer.paypal.com/reports/activity-download).
- El primer asiento baja 1110, pasa el principal a 1120 y reconoce el cargo en 5100. El segundo registra 1100 y cancela el saldo en tránsito. Los asientos conservan sus dos fechas. Un traslado interno no vuelve a reconocer el ingreso de la venta o comisión que originó los fondos.
- El depósito se registra en moneda funcional. Si la fuente usa otra moneda, el respaldo suministra el valor contable total retirado. El cargo se convierte proporcionalmente con ese valor. La diferencia entre el abono y el principal en libros se registra en 4400 o 6600. Se limita a conversiones del mismo mes. En conversiones entre meses queda pendiente la revaluación de cierre. Esta regla es operativa en Preview y no activa un tratamiento fiscal. [NIC 21, párrafos 28 y 29](https://www.ifrs.org/content/dam/ifrs/publications/pdf-standards/english/2024/issued/part-a/ias-21-the-effects-of-changes-in-foreign-exchange-rates.pdf).
- La referencia de PayPal y la referencia bancaria por alias son únicas. Ambos asientos y el expediente se registran en una transacción, con control de períodos, membresía y cuadre. Solo un editor puede registrar. Se conservan el origen, el respaldo y los identificadores de ambos asientos. La API no se conecta al banco ni verifica automáticamente los documentos.
- Se requiere la apertura contabilizada. Se registra el par una vez confirmado el abono. Retiros todavía sin abono, abonos directamente en otra moneda, tarifas independientes, múltiples abonos y revaluaciones quedan pendientes de sus propios flujos.

## Verificación y recuperación

- Supabase QA verificó retiro en la misma moneda con cargo, separación de meses, saldo en tránsito, ganancia, pérdida, cargo convertido, evidencia, referencias duplicadas, reintento, período bloqueado, trazabilidad y cuadre. La prueba detectó y corrigió que el banco recibe el principal, mientras PayPal puede descontar adicionalmente el cargo. Los datos de prueba se revirtieron. Se repitió la regresión integrada de ventas, tarifas y devoluciones.
- Node verificó sintaxis, permisos, evidencia, alcance y bloqueo. Chromium con API simulada verificó la conciliación, cancelación, confirmación, historial y referencias en el mayor a 390 y 1440 píxeles.
- Migraciones `20261130153547_itbmo_accounting_paypal_bank_transfers.sql` y `20261130153702_itbmo_paypal_bank_principal_excludes_fee.sql`, aplicadas solo en Supabase QA. Base recuperable `1f4a706b9594fc58a2de821f9206a88143a3e407`. Al revertir la interfaz se puede conservar el esquema y la trazabilidad.
- La aceptación con una sesión administrativa, un CSV de Sandbox y evidencia bancaria queda pendiente. Para verificar, usa un retiro de prueba con abono confirmado y consulta 1100, 1110 y 1120 en el mayor. Para conversión, comprueba 4400 o 6600.

El siguiente grupo reúne importación y cotejo de estados de cuenta, partidas pendientes de conciliación y controles de diferencias y cierre mensual.
