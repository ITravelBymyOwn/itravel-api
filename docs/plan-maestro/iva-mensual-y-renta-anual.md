# ITBMO · IVA mensual y renta anual

Actualizado el 2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

El [panel IVA y renta](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#iva-renta) muestra dos hojas de trabajo. El IVA usa el mes calendario seleccionado. El ejercicio ordinario de renta comienza el 1 de enero y termina el 31 de diciembre, conforme a la instrucción de ITBMO y al régimen ordinario. La vista anual admite consultar otros ejercicios, con cálculo parametrizado para 2026 y pendiente para ejercicios con tramos sin verificar.

| Hoja | Cifras que se podrán cargar luego | Resultado |
|---|---|---|
| IVA mensual | Débito fiscal neto del mes, crédito fiscal aplicable, saldo anterior cuya aplicación esté confirmada y referencia al respaldo. | Saldo estimado por pagar o a favor, en colones. |
| Renta anual | Renta neta fiscal, parte exenta ya usada en salario, pensión o jubilación, créditos confirmados, anticipos y retenciones aplicables y referencia al respaldo. | Exención disponible, impuesto estimado antes y después de créditos y saldo estimado o exceso de anticipos/retenciones por conciliar. |

- Consulta el diario por moneda antes de digitar los importes fiscales en CRC. En IVA se muestra la parte de 2200 vinculada a ventas y devoluciones contabilizadas; en renta se muestra el resultado contable de ingresos, costos y gastos del ejercicio. Los indicadores cuentan los comprobantes con tratamiento pendiente o parcial y las ventas PayPal Sandbox sin asiento. El IVA de compras y la renta neta fiscal requieren conciliación con sus respaldos.
- La revisión se guarda por entidad, impuesto y período. Cada versión conserva cifras, cálculo, reglas, referencia, fecha y autor. Una versión posterior requiere partir de la revisión vigente. El borrador es la referencia para cotejar la declaración. El acuse y los asientos se gestionan en **Declaración, liquidación y pagos**.
- Para iniciar, confirmar en RUT obligaciones, condición de persona física y régimen. Preparar corte, moneda funcional y apertura en **Configuración contable**. Cargar comprobantes, reportes de ventas, notas de crédito y extractos. Mantener los tipos de cambio y su respaldo para revisar las cifras fiscales en CRC. Para facturación, usar los controles de **Perfil fiscal y preparación para Hacienda** y validar una emisión de pruebas.
- Pendientes de desarrollo separados de la carga de datos: crédito fiscal por comprobante, liquidaciones en moneda mixta, aplicación contable de anticipos, rectificaciones, conversión fiscal automática, reglas para otros ejercicios y presentación en TRIBU-CR. Los otros bloques figuran en el [expediente general de contabilidad](cierre-modulo-contabilidad.md).

## Fuentes

- [Hacienda · Generalidades del IVA](https://www.hacienda.go.cr/docs/GeneralidadesIVA.pdf) y [crédito fiscal](https://www.hacienda.go.cr/docs/CreditosFiscales.pdf).
- [Hacienda · Tramos de renta 2026](https://www.hacienda.go.cr/docs/TramosRenta2026.pdf) y [actividad lucrativa combinada con salario o pensión](https://www.hacienda.go.cr/docs/CalculoImpRentaPersonaAsalariadaConActividadLucrativa.pdf).
- [SINALEVI · Reforma de tramos de utilidades 2026](https://www.pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/L/2020-2029/2025-2029/2025/1974F/174E89.HTML) y [período ordinario](https://www.pgrweb.go.cr/DOCS/NORMAS/1/NOVIGEN/S/2020-2029/2020-2024/2020/16829/17A300.HTML).

## Pruebas

Migración `20261202195159_itbmo_monthly_vat_and_annual_income_tax_worksheets.sql` aplicada en QA. Pruebas SQL revertidas de IVA a pagar y a favor, cierre ordinario, renta marginal 2026, efecto de salario en exención, créditos y anticipos, bloqueo de ejercicios no verificados, permisos y conflicto de revisión. El diario permaneció intacto. Se verificó el controlador, la sintaxis y el recorrido consulta → cálculo → guardado en DOM simulado. Pendiente aceptación con sesión administrativa y datos respaldados.

[Conciliación USD/CRC con tipos de cambio del BCCR](monedas-usd-crc-y-tipo-de-cambio-fiscal.md).

[Registrar acuses, liquidaciones y pagos en casos conciliados](declaracion-liquidacion-y-pagos-tributarios.md).
