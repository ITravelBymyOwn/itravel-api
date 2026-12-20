# Comisiones de colaboradores · revisión Preview (2026-12-19 CR)
## Política comercial aprobada; ejecución aún no habilitada
Mantener un único libro mayor ITBMO por colaborador y venta elegible, independiente del procesador del checkout. PayPal Payouts como vía inicial de liquidación USD (confirmar acceso Live, financiación y tarifa de la cuenta); transferencia local/alternativa como excepción documentada. No enviar dinero, contratar proveedor, ni modificar convenios.
- PayPal CR publica 2% por pago en serie con máximo USD 1 para la categoría que incluye Costa Rica. La API requiere fondos suficientes para importe y tarifa; la conversión puede costar aparte. https://www.paypal.com/cr/business/paypal-business-fees y https://developer.paypal.com/payouts/fees/ y https://developer.paypal.com/payouts/supported-features/
- Creem Affiliate Hub: verificación del afiliado, retiro desde USD/EUR 50, ventanas 1 y 15, transferencia 7 USD/EUR o 1% (mayor), USDC 2%; no permite tasa individual por afiliado. No mezclar con Revenue Splits (2% adicional sobre transacción), ni activar ambos sistemas de pago para la misma venta. https://docs.creem.io/features/affiliate-program y https://docs.creem.io/features/split-payments
- Wise se evalúa solo si la cuenta empresarial, rutas, moneda y financiación están disponibles. https://wise.com/help/articles/2977974/can-my-business-use-wise y https://wise.com/help/articles/2571942/what-countriesregions-can-i-send-to
- Política aprobada: USD 50 de mínimo acumulado, liquidación mensual el día 15, retención mínima de 15 días, y tarifa ordinaria de envío a cargo de ITBMO. No descontar esa tarifa de la comisión. Condiciones de conversión, retiro y salida del programa pendientes.
## Hallazgos del código/QA
La vista creator_payout_balances agrega comisiones netas disponibles y retenciones, resta lotes comprometidos y pagos registrados; existe conciliación PayPal NET_COMMERCIAL_V2 para captura sandbox, evidencia fiscal, cargo de procesamiento y reembolsos. Los datos de Creem aún no cuentan con una conciliación equivalente validada; no afirmar que el saldo incluya todas las ventas. No usar la vista como autorización de pago. Los lotes ya reservados, estados inciertos y periodos existentes deben bloquear otro intento. El endpoint de lote rechaza el envío live deliberadamente.
## Cambio implementado
Tarjeta de solo consulta en el directorio administrativo Preview/astra: saldo conciliado QA, retenido, mínimo, estado de lote/periodo, destinatario configurado (sin revelar dirección), estimación de desembolso; no prepara ni envía un lote. Estimación en centavos, 2% máximo USD 1, no es cotización. Datos no disponibles no se convierten en cero. No activa configuración live.
## Próximos pasos / criterios de aceptación
1. Normalizar evidencias de Creem (gross, tax, direct fees, refund/dispute, charge ID y entorno) y PayPal; deduplicar por proveedor y transacción; conservar convenio vigente en la venta. Confirmar reglas de reembolso parcial y reversión posterior a pago, sin deducir dos veces.
2. Conciliación por moneda y elegibilidad, disponibilidad de fondos, método de pago validado, residencia y documentos fiscales mínimos. Confirmar con profesional fiscal costarricense tratamiento de comisiones y evidencia de pagos al extranjero; ser MoR de ventas no implica gestión fiscal de pagos externos.
3. Preparar lote mensual con saldo aprobado, tarifas reales reportadas, aprobación expresa de uno de los dos administradores, idempotencia y verificación del beneficiario, reconciliación de procesando/pagado/devuelto/error/resultado incierto. No pagar desde la IA.
4. Pruebas Sandbox incluyendo Creem y PayPal, estados inciertos, reembolso parcial/post-pago, deduplicación simultánea, registros de contabilidad, portal en 6 idiomas y pruebas de permisos. Revisar exposición de métodos y estados antes de habilitar producción.

## Diseño operativo de liquidación · decisión del administrador
Esteban seleccionó que VELYRA prepare el lote y que uno de los dos administradores (Esteban o Laura) lo apruebe expresamente. No es autorización para enviar dinero ahora. La fecha nominal aprobada es el día 15 (zona America/Costa_Rica); mínimo USD 50 y retención mínima de 15 días. El saldo mostrado es el saldo de consulta, no un cierre congelado ni recalculado con el nuevo plazo. El umbral de USD 50 se aplica tanto a la consulta como a preparación/envío de pruebas Sandbox de preview/astra; no se activa ninguna operación.

### Flujo de principio a fin
1. Venta capturada y conciliada: registrar por proveedor importe, impuestos indirectos, cargos directos, descuentos, moneda y convenio vigente. Aplicar la comisión pactada sobre la base comercial acordada; Creator Pass y compras gratuitas no devengan comisión.
2. Comisión pendiente durante al menos 15 días desde la captura confirmada, y hasta lograr conciliación y liberar disputas. Excluir capturas no confirmadas, disputas, devoluciones y datos no conciliados. Reversar proporcionalmente reembolsos parciales. Si un pago ya salió, crear ajuste auditable para liquidaciones futuras; nunca duplicar una reversión ni hacer un débito al beneficiario sin base contractual.
3. Cortar al inicio del día de liquidación en Costa Rica. Acumular saldos por debajo del mínimo sin perderlos. Congelar las partidas elegibles en un lote único con identificador inmutable, moneda USD, método y beneficiario verificado; guardar versión del convenio y evidencia de conciliación. No ejecutar aún: faltan las pruebas del corte real.
4. Tesorería: reservar el importe de las comisiones más tarifas. No sumar saldo Creem al saldo PayPal disponible: Creem liquida a la cuenta bancaria por separado. Conservar suficiente liquidez de ventas PayPal o retirar de Creem con anticipación, y verificar si la cuenta PayPal CR permite recarga desde el banco. Si no permite recarga, evaluar transferencia bancaria local en Costa Rica y alternativa internacional autorizada. No comprometer pagos a países no admitidos por Creem, ni a destinatarios sin método de recepción validado.
5. VELYRA prepara un resumen con colaborador, importe neto, costo de envío estimado, total, bloqueos y fondos necesarios. Esteban o Laura aprueba; toda modificación de importe, beneficiario o método invalida esa aprobación y exige nueva revisión. No automatizar el envío sin aprobación.
6. PayPal Payouts: antes de enviar, verificar acceso Live, saldo USD, país y destinatario. Identificador de lote e ítem idempotentes; resultado incierto requiere consulta de estado, no reenvío ciego. Estados: preparado, aprobado, en proceso, completado, rechazado/devuelto, revisión. El colaborador recibe aviso localizado al completarse el pago. Registrar la tarifa real por separado y conciliar contra la cuenta PayPal; no marcar pagado por mera aceptación del lote.
7. Salida del programa, ajustes fiscales/retenciones, conversión y cargos de retiro del destinatario se definen en el convenio antes de incorporar prospectos reales. Consulta fiscal profesional en CR pendiente.

### Tesorería y tarifas
La tabla pública costarricense de PayPal incluye CR en el grupo de tarifa de 2% con máximo USD 1 por pago en serie USD. Es una estimación, no una garantía de tarifa contractual, ni incluye conversión. PayPal requiere saldo suficiente para cubrir las transferencias y el cargo en la moneda de envío; la recarga desde cuenta bancaria puede no estar habilitada para ciertas cuentas/países. Verificar en la cuenta real antes de activar.
- https://www.paypal.com/cr/business/paypal-business-fees
- https://developer.paypal.com/payouts/fees/
- https://developer.paypal.com/payouts/supported-features/
- https://www.paypal.com/cr/cshelp/article/how-do-i-add-money-to-my-paypal-account-from-my-bank-help114

### Alcance del cambio de hoy
La tarjeta en Preview agrega calendario, flujo, aprobación acordada, umbral de USD 50 y controles previos; no crea, congela, aprueba ni envía lotes. Los indicadores de fondos, beneficiario y corte siguen sin verificar. El portal externo no publica términos todavía. No se cambió main ni configuración de producción.

### Comparativa verificada (2026-12-19)
Creem Affiliate Hub: 50 USD/EUR, ventanas 1 y 15, retención 7–12 días, KYC. Lemon Squeezy: mínimo general USD 10, dos ventanas al mes, retención 30 días, cargos deducibles. Amazon Associates US: desde USD 10 por depósito, USD 100 por cheque, mensual aproximadamente 60 días tras cierre. Viator: USD 50 por banco mensual, PayPal semanal sin mínimo, comisión tras experiencia completada; GetYourGuide: EUR 50 por banco, PayPal sin mínimo, pago mensual de reservas completadas. Fuentes:
- https://docs.creem.io/features/affiliate-program
- https://docs.lemonsqueezy.com/help/affiliates/payouts
- https://docs.lemonsqueezy.com/help/affiliates-for-merchants/payouts
- https://affiliate-program.amazon.com/help/node/topic/GKDG94FQSRXSJCGK
- https://partnerresources.viator.com/
- https://partner.getyourguide.support/hc/en-us/articles/14585977727645-Payment-101-threshold-payment-details-proof-of-transaction-and-reports

### Cobertura de desembolso no equivale a cobertura de checkout (2026-12-19)
ASTRA_MARKETS contiene 220 códigos de países y territorios. La tabla explícita de PayPal Payouts muestra 93 códigos (90 coincidencias literales, 130 sin coincidencia; China usa el código especial C2, no CN). Esto no es una clasificación definitiva de elegibilidad: la página de conversión añade destinos USD fuera de la tabla y su FAQ afirma más de 156 países; su comparativa de productos dice 90+. Turquía incluso aparece en la tabla aunque la página local indica que sus residentes no pueden enviar ni recibir. No tratar la ausencia como prueba de prohibición ni la presencia como autorización de pago. Confirmar elegibilidad específica de la cuenta emisora de Costa Rica, país de residencia y cuenta receptora, método, moneda y verificación antes de activar un acuerdo con un colaborador. Mantener los mercados de venta existentes; no restringir audiencias por el país de cobro del creador. Si no se confirma PayPal, evaluar y validar una alternativa bancaria (local o internacional) antes de prometer remuneración. No se habilita Hyperwallet ni ningún proveedor adicional.
- https://developer.paypal.com/payouts/supported-features/
- https://developer.paypal.com/payouts/faqs
- https://developer.paypal.com/payouts/overview
- https://www.paypal.com/tr/home
