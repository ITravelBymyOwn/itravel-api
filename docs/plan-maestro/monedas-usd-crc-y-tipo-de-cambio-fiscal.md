# ITBMO · Operaciones en USD y CRC, con conciliación fiscal en colones

Actualizado el 2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA.

## Decisiones y alcance

- Ventas en USD y gastos en USD o CRC según su comprobante. Conservar archivo, moneda, fecha e importe originales. La declaración fiscal se prepara en CRC. Esteban confirmó CRC como moneda funcional. La configuración de apertura real espera la fecha de corte y los saldos.
- Para hechos generadores de IVA en moneda extranjera se usa la referencia de venta del BCCR vigente en ese momento (artículo 15 de la Ley 6826). Para operaciones que inciden en renta el artículo 5 de la Ley 7092 remite a la referencia de venta del BCCR y regula diferencias cambiarias entre operación, cobro/pago y cierre. La fecha contable de un asiento es la base de este control de conciliación y se debe cotejar con la fecha fiscal cuando difieran.
- No se mezclan saldos en CRC y USD sin conversión. Una tasa del medio de pago o un promedio mensual no sustituye la tasa fiscal. La liquidación real de una transferencia mantiene su respaldo propio.

## Uso en Preview

En [Contabilidad → IVA y renta](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#iva-renta), abre **Tipo de cambio BCCR · USD a CRC**. Selecciona la fecha y registra los colones por dólar a la venta y la referencia al dato oficial. Cada cambio conserva la revisión y el autor. El BCCR identifica este dato con el indicador 318. Las tasas se cargan manualmente en esta versión; la integración del servicio del BCCR requiere su token de suscripción.

Consulta un mes de **IVA mensual** o un ejercicio de **Renta anual**. Abre **Conciliar importes del diario en colones**. Presenta original, moneda, fecha contable, tasa, revisión, respaldo y equivalente. CRC pasa sin conversión. USD se multiplica y se redondea por asiento a dos decimales. Si falta alguna tasa, se identifican las fechas y se omite el total conjunto. Tasas de otra fecha no salen como reemplazo. Los totales son referencias, no reemplazan campos del borrador fiscal, no aprueban créditos, no aplican ajustes fiscales y conservan los borradores anteriores.

## Pruebas y límites

- Migración `20261202200038_itbmo_bccr_rates_and_crc_fiscal_reference.sql` aplicada a Supabase QA. Registro privado, RPC de servidor, permisos por entidad e historial por fecha.
- Pruebas SQL revertidas: una venta USD con IVA, gastos en CRC y USD, varios asientos por día, límites del mes, conversión anual, redondeo, fechas incompletas, cambio de tasa, conflicto y acceso. Controlador y panel probados con transporte y DOM simulados. Pendiente la aceptación con sesión administrativa.
- **Pendiente de implementación:** diario multimoneda con equivalente CRC al contabilizar, apertura por moneda, liquidaciones USD→CRC con conciliación de ambas puntas, revaluación al cierre, validación automática de fecha fiscal por comprobante, asientos de liquidación y pagos tributarios. La apertura actual usa una sola moneda funcional en las rutas principales de contabilización. No se cambió esa regla en esta entrega para evitar cruces incompletos en PayPal, bancos y auxiliares.
- **Pendiente de datos:** corte de apertura, saldos por cuenta y moneda, tasas confirmadas cuando existan movimientos, comprobantes, confirmación de obligaciones en RUT y acceso de pruebas a Hacienda. Sin importes, tasas ni saldos reales precargados.

## Fuentes

- [Ley 6826, artículo 15](https://www.pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/L/2010-2019/2015-2019/2018/156A8/180B1D.HTML).
- [Ley 7092, artículo 5](https://sinalevi.go.cr/ResultadosNormativa/Informacion?param1=10969&param2=148972&param3=3+&param4=63821).
- [BCCR · Servicio de indicadores económicos](https://gee.bccr.fi.cr/indicadoreseconomicos/Documentos/DocumentosMetodologiasNotasTecnicas/Webservices_de_indicadores_economicos.pdf).

[Contabilización de ventas, tarifas y gastos admitidos en el libro en CRC](contabilizacion-usd-en-libro-crc.md).
