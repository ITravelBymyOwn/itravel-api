# Cuentas por cobrar y cambios en el patrimonio

Actualizado el 2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

## Cuentas por cobrar

En [Contabilidad → Configuración contable](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#configuracion-contable), abre **Cuentas por cobrar al corte**. El cuadro compara el saldo de mayor de 1200 Clientes y 1210 Afiliados con el auxiliar asignado y muestra la diferencia. Abre **Ver asiento** y **Asignar o consultar tercero** en una partida deudora. Indica cliente o programa, referencia, vencimiento si existe y respaldo. El saldo histórico se calcula con los abonos contabilizados hasta el corte. La vista de gestión de la partida muestra el saldo actual.

- **Registrar cobro bancario.** Aplica un movimiento bancario real en la moneda del asiento y reduce el saldo del tercero contra la cuenta 1100, con revisión previa. No vuelve a registrar ingreso.
- **Vincular cobro ya contabilizado.** Usa el ID de un asiento histórico de dos líneas en la misma moneda que haya debitado Bancos y acreditado la cuenta. El enlace usa ese mismo asiento. Si existe un crédito sin vincular, el flujo pide conciliarlo antes de contabilizar un nuevo cobro.
- **Revertir cobro.** Registra el movimiento inverso respaldado, usa referencia propia y conserva el original. La misma referencia es idempotente y se valida contra el historial. No se permite cobrar más que el saldo.
- El auxiliar asigna a un tercero por línea del diario. La apertura agregada de varios terceros exige desglose documentado. No se crea una segunda fuente de ingresos. La creación automática de cuentas por cobrar desde programas, cobros parciales que cubren varios terceros en un único asiento y cobros en moneda distinta de la cuenta siguen fuera de este bloque.

## Patrimonio

En **Estados financieros y movimiento de fondos**, la sección **Cambios en el patrimonio** concilia saldo anterior, apertura dentro del intervalo, aportes, retiros, otros movimientos y resultado del período con el patrimonio final. El detalle de cuentas y el CSV usan los mismos importes. El equivalente USD de gestión utiliza la tasa registrada al corte.

## Pruebas y despliegue

En Supabase QA, una prueba revertida comprobó diferencia inicial sin tercero, asignaciones a cliente y programa, cobro parcial, reintento, rechazo por exceso, conciliación por fecha de corte, coincidencia del movimiento bancario, reversión, vinculación de un cobro histórico sin un nuevo asiento y ausencia de ingresos por cobrar un saldo. En el caso de patrimonio, apertura CRC 3.000, aporte 500, retiro 200 y resultado 900 dieron un cierre de 4.200 con diferencia cero. Se verificaron permisos directos, datos revertidos y sintaxis del código web.

- Migración `20261202214912_itbmo_allocate_and_collect_receivables.sql`.
- Migración `20261202215018_itbmo_reuse_existing_receivable_collections.sql`.
- Migración `20261202215219_itbmo_reconcile_changes_in_equity.sql`.

La aceptación administrativa con saldos reales sigue pendiente de la apertura y sus respaldos. El siguiente bloque de desarrollo es activos, depreciaciones y provisiones. Presupuesto, flujo por actividad, comparativos, exportaciones avanzadas, expediente de auditoría y validación fiscal y de facturación siguen en el [expediente de cierre](cierre-modulo-contabilidad.md).
