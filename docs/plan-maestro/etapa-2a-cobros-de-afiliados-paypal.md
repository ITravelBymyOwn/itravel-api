# Etapa 2A · Conciliación y contabilización de cobros de afiliados en PayPal

## Uso en Preview

1. Registra la liquidación pagada desde **Registrar comisiones de afiliados**, con fecha, moneda, bruto, referencia del programa e ID de PayPal. Adjunta el respaldo cuando esté disponible.
2. Importa el CSV **Activity Download** desde **Libro de movimientos → Importar actividad de PayPal**.
3. Abre **Configuración contable → Conciliar comisiones de afiliados en PayPal** y coteja el ID. Revisa el asiento propuesto. Una membresía con edición puede confirmar su contabilización con una referencia o nota de respaldo verificado.
4. Copia la referencia del asiento y consulta la cuenta 4200 en **Períodos y libros contables → Mayor general** para el mes y la moneda.

## Regla inicial

- Concilia por el ID normalizado a mayúsculas contra un movimiento importado y una liquidación lista de ITBMO Costa Rica. Requiere misma fecha, moneda y bruto, neto positivo y bruto más tarifa de PayPal igual al neto. Requiere precisión de centavos y admite T0000, T0001, T0015 y T0023 para este flujo. El código de evento por sí solo no acredita el origen del cobro. Los retiros y los eventos de checkout quedan fuera de esta regla. También se excluyen las referencias que ya figuran como capturas de PayPal en las ventas de facturación. [Referencia de códigos de PayPal](https://developer.paypal.com/reports/reference/t-codes).
- El asiento debita 1110 por el neto y, cuando hay tarifa, debita 5100 por su importe. Acredita 4200 por el bruto. El ingreso queda registrado una sola vez. La regla conserva el estado fiscal de la liquidación y no determina IVA, renta o deducibilidad.
- Para contabilizar se requiere un asiento de apertura, coincidencia con la moneda funcional, fecha posterior al corte y un mes abierto. Coincidir en fecha es una decisión inicial de alcance. Los casos con fechas distintas, divisas o conversiones quedan pendientes de reglas de reconocimiento y conciliación.
- El asiento conserva los identificadores del documento y del movimiento, la versión de la regla, el respaldo de la revisión y el administrador que contabilizó. Las restricciones únicas aplican a ambas fuentes. Repetir la operación devuelve la misma referencia. La cabecera y sus líneas se insertan en la misma transacción y quedan sujetas al cuadre y bloqueo del diario.
- El flujo usa los documentos y movimientos existentes. Las comisiones de otros canales conservan sus mecanismos actuales de registro. El envío de correos, consulta automática en PayPal y sincronización directa con los programas de afiliados quedan fuera de este incremento.

## Pruebas y recuperación

- Ya verificado en Supabase QA con el rol de servicio. Casos de falta de documento o movimiento, retiro rechazado, discrepancias de fecha y bruto, previsualización sin apertura, período bloqueado, contabilización con y sin tarifa, reintento, vínculo de origen y aparición en el mayor. Las transacciones se revirtieron y quedaron cero registros de prueba.
- API simulada verificó permisos de lectura y edición, sesión, referencia, evidencia, bloqueo y deshabilitación en producción. Chromium con API simulada verificó el recorrido y su confirmación en móvil y escritorio.
- Migración `20261130143756_itbmo_accounting_affiliate_paypal_posting.sql`, aplicada exclusivamente en Supabase QA. Base recuperable del código `4320c6ac6ed38288ee42579af8c95026d29b45cc`. La reversión de interfaz puede conservar el esquema y la trazabilidad.
- La validación con sesión administrativa real y una liquidación real cotejada queda pendiente. Antes de contabilizar movimientos reales debe confirmarse la apertura.

El siguiente bloque debe conectar las ventas de itinerarios que tengan evidencia de cobro y tratamiento fiscal confirmado, con cuentas separadas para cobro, ingresos e impuestos cuando correspondan. Las devoluciones y discrepancias requieren sus propias reglas.
