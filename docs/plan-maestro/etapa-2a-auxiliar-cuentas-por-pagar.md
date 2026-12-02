# Etapa 2A · Auxiliar de cuentas por pagar

2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

En **Contabilidad → Configuración contable → Cuentas por pagar por proveedor**, selecciona la fecha de corte y la moneda. El filtro opcional admite el nombre o la identificación del proveedor. Los saldos se calculan en la moneda del asiento original, con los movimientos contabilizados hasta el corte inclusive.

- **Detalle.** Presenta el importe original, el pago neto de reversiones, el saldo pendiente, los días de antigüedad y el asiento de origen de cada comprobante abierto. El historial del comprobante se identifica como actual y puede incluir movimientos posteriores al corte.
- **Agrupación.** La identidad se toma de la identificación del emisor y su jurisdicción. Cuando falta identificación se agrupa por nombre exacto con espacios exteriores y mayúsculas normalizados, dentro de la misma jurisdicción. Si el filtro coincide con un nombre registrado bajo una identidad, se incluyen sus demás facturas abiertas.
- **Antigüedad.** Los rangos son 0–30, 31–60, 61–90 y más de 90 días desde la emisión. La fecha de vencimiento contractual queda pendiente de registrar. Los importes se agrupan por moneda sin conversión ni suma de monedas.
- **Control.** Se compara el saldo neto de la cuenta 2100 con las obligaciones vinculadas a comprobantes. El control abarca a todos los proveedores de la entidad, incluso con filtro aplicado. Una diferencia puede corresponder a saldos de apertura u otros asientos sin comprobante asignado.
- **Permisos e integridad.** Consulta de solo lectura para membresías habilitadas. El RPC solo es ejecutable desde el servidor. Los saldos provienen de las líneas del diario y de sus vínculos existentes, sin copiar transacciones.

## Migraciones y pruebas

- `20261202170145_itbmo_payables_aging_and_ledger_control.sql` aplicada en QA.
- `20261202170337_itbmo_payables_filter_by_supplier_identity.sql` aplicada en QA.
- Prueba SQL en QA con transacción revertida. Se verificaron cortes anteriores y posteriores a pagos y reversiones, los cuatro rangos de antigüedad, agrupación y búsqueda por alias, moneda separada, paginación, permisos y detección de una diferencia en 2100 por un asiento sin vínculo.
- Verificación de sintaxis, comprobaciones del controlador con transporte simulado y prueba del panel con DOM simulado. Pendiente la aceptación con una sesión administrativa en [Contabilidad Preview](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#configuracion-contable).

## Aceptación

Consulta un comprobante de prueba antes y después de un pago parcial. Comprueba que el pago neto aumente y que el saldo tras el pago baje. Si registras una reversión, consulta un corte anterior y posterior y verifica que solo vuelva a aumentar en el corte posterior. Revisa la antigüedad por emisión y coteja el saldo total con 2100.

Siguiente bloque propuesto: identificar saldos de apertura de proveedores en el auxiliar y añadir la fecha de vencimiento cuando se pueda respaldar con el comprobante.
