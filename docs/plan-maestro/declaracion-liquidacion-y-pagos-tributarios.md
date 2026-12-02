# ITBMO · Declaración, liquidación y pagos de IVA y renta

2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

En [Contabilidad → IVA y renta](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#iva-renta), consulta el período y abre **Declaración, liquidación y pagos**.

1. Guarda el borrador revisado. Registra el número de acuse de la declaración ya presentada en TRIBU-CR, su fecha, el importe por pagar y la referencia al respaldo. La aplicación valida la revisión y el importe. Admite un acuse con saldo cero.
2. En casos conciliados, contabiliza la liquidación en CRC al cierre del período. Para IVA, la regla inicial traslada el saldo de **2200 · Tributos por pagar** a **2220 · IVA liquidado por pagar** únicamente si el IVA en asientos de ventas y devoluciones coincide en CRC y el borrador tiene crédito del mes y saldo anterior en cero. Para renta, registra el gasto en **6700 · Gasto de impuesto sobre las utilidades** contra **2210 · Impuesto sobre las utilidades por pagar** si no hay anticipos ni retenciones que deban aplicarse. Esto requiere apertura CRC anterior y un mes abierto. El resultado de referencia para renta excluye el gasto del propio impuesto. El estado de resultados general lo presenta como gasto contable.
3. Registra pagos ya realizados en CRC con su fecha, monto, referencia y respaldo. El sistema debita la cuenta de impuesto por pagar y acredita 1100, y muestra el saldo pendiente. Permite abonos parciales, bloquea importes que superen el saldo y rechaza referencias repetidas con otro contenido, incluidas las importadas al diario histórico. Un reintento idéntico recupera el asiento existente.
4. En el mayor, localiza **Liquidación tributaria** y **Pago de impuesto** por origen y referencia. Coteja 1100 con el extracto bancario mediante la conciliación existente.

El flujo conserva fecha, autor, revisión del borrador y referencia a la evidencia. Presentar o rectificar en TRIBU-CR y ejecutar pagos en el banco son operaciones externas. El módulo registra sus comprobantes. Se mantiene una declaración por período en este incremento; rectificaciones y reversiones tributarias requieren un flujo de corrección. IVA de ventas USD, créditos, saldos a favor, anticipos y retenciones requieren conciliación adicional antes de que este flujo contabilice la liquidación.

## Pruebas

- Migración `20261202201622_itbmo_tax_declaration_accrual_and_payment.sql` aplicada en QA.
- Migración `20261202201852_itbmo_tax_cross_checks_and_income_tax_exclusion.sql` aplicada en QA.
- Pruebas SQL revertidas con apertura CRC, venta de prueba, acuse, rechazo de monto diferente, liquidaciones de IVA y renta, pagos parciales, exceso de pago, deduplicación con importación, permiso y trazabilidad en el mayor.
- Pruebas de sintaxis, controlador y recorrido de la interfaz con transporte y DOM simulados. Falta aceptación con una sesión administrativa, saldos conciliados y acuses de prueba.

[Guía de IVA y renta](iva-mensual-y-renta-anual.md) · [Conversión USD/CRC](monedas-usd-crc-y-tipo-de-cambio-fiscal.md) · [Expediente de cierre de Contabilidad](cierre-modulo-contabilidad.md).
