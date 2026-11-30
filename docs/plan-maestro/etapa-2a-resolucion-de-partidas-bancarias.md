# Etapa 2A · Resolución de partidas bancarias

## Uso en Preview

En **Contabilidad → Configuración contable → Estados de cuenta y conciliación mensual**, selecciona cuenta, mes y moneda. En **Revisar** aparece el historial reciente de la fila y, para usuarios con edición, las acciones disponibles.

- **Corregir fecha o importe** dentro del mes. Indica el motivo y la referencia de respaldo. La referencia original y la moneda se conservan. Si la referencia, el mes o la moneda estaban mal identificados, excluye la fila incorrecta y vuelve a importar la correcta.
- **Excluir o restaurar** una fila importada. La exclusión la saca de los totales, pero conserva la fila y sus revisiones. Un abono automático de PayPal que dependa de esa fila vuelve a mostrarse pendiente.
- **Vincular un asiento** de gasto u otro movimiento ya contabilizado que contenga una partida en Bancos (1100). El sistema propone asientos que coinciden exactamente en fecha, moneda, importe y signo. Confirma el candidato según su respaldo. **Desvincular** conserva el historial y libera ese asiento para otro cotejo.

## Controles

- Cada revisión registra autor, fecha, motivo y datos anteriores y nuevos. Se revalida el número de revisión al guardar. La interfaz muestra hasta 25 eventos y 20 candidatos por fila.
- Los vínculos activos son únicos por fila y por asiento. Se excluyen los asientos de apertura y los abonos ya administrados por el flujo de PayPal. Una referencia manual activa impide crear un segundo origen de conciliación mediante una nueva transferencia de PayPal. Vincular o desvincular cambia el cotejo, sin modificar el diario.
- El control del extracto se recalcula al consultar. La operación de corrección afecta únicamente el extracto importado. Se admiten vínculos uno a uno de una fila y un asiento bancario. Las diferencias entre varias fechas, agrupaciones, comprobantes sin asiento y la integración del control con el cierre formal requieren sus propios flujos.
- Se mantiene la autorización por entidad y rol. Las nuevas tablas aplican RLS y la revisión se ejecuta por medio de la API.

## Verificación

- Supabase QA verificó la regresión de transferencias y saldos, candidatos de gasto, unión firmada al extracto, vínculos duplicados, bloqueo cruzado con PayPal, revisiones obsoletas, corrección, auditoría, desvínculo, revínculo y exclusión/restauración. Los datos de prueba se revirtieron.
- Node verificó sintaxis, sesión, permisos, validación de importes y tratamiento de conflictos. Chromium verificó corrección, cancelación, historial, vinculación y desvinculación a 390 y 1440 píxeles con API simulada.
- Migración `20261130161723_itbmo_accounting_bank_line_resolution.sql` aplicada en Supabase QA. Base recuperable `6c09df75148684f3b0465f78b8e3523c820b43ab`. Una reversión de la interfaz puede conservar la auditoría y la relación con los asientos.
- Pendiente la aceptación con sesión administrativa y un extracto con respaldo. Para probar un gasto, usa una fila de débito que coincida con un asiento ya contabilizado en 1100.

El siguiente grupo debe conectar los gastos y comprobantes operativos al diario y preparar la resolución de partidas agrupadas y las condiciones de cierre mensual.
