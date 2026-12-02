# Etapa 2A · Gastos, conciliación agrupada y controles previos al cierre

2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

Este bloque retoma el trabajo contable tras la preparación de la revisión del dominio por Paddle. La línea base de Preview fue `16196628fbcfc5b72cb0fac131a32fa0407232fa`. El panel sigue limitado al entorno de Preview y a las membresías habilitadas.

## Cambios de uso

- En el archivo de comprobantes, abre una factura o un recibo de gasto y selecciona **Contabilizar gasto**. Elige la cuenta y registra el pago por banco el día de emisión (1100) o la obligación pendiente con el proveedor (2100). Ingresa la referencia, revisa las líneas del asiento y confirma. Si ya se contabilizó el documento, se muestra su asiento.
- Para contabilizar, el comprobante debe corresponder a un período abierto, posterior al corte, en la moneda funcional y con la apertura contabilizada. Se valida la identidad documental y la coherencia del importe. El IVA que requiere revisión, el pago en otra fecha y los gastos en otra moneda quedan fuera de este flujo.
- En la conciliación bancaria se pueden vincular de uno a diez asientos disponibles de la misma fecha, moneda y sentido. El servidor exige una suma exacta. El vínculo y su desvinculación quedan en el historial con motivo y revisión.
- En los reportes mensuales, abre **Controles previos al cierre** para ver la apertura, los gastos sin asiento, los asientos bancarios sin vínculo y los controles por extracto. Bloquear o reabrir sigue siendo una acción independiente.

## Migraciones y pruebas

- Las migraciones `20261130162622_itbmo_expense_posting_bank_groups_and_close_review` y `20261130162850_itbmo_allow_normal_documents_without_paypal_reference` ya se aplicaron en Supabase QA. Se incorporan al repositorio con la misma versión y el SQL registrado en QA. La segunda corrige la restricción de documentos para aceptar comprobantes ordinarios sin referencia de PayPal.
- La prueba SQL en QA, con transacción revertida, cubrió gasto pagado y por pagar, bloqueo de períodos, IVA pendiente, comprobante duplicado, coincidencia agrupada, rechazo de importe incorrecto e identificador repetido, desvinculación y actualización de controles. El mayor conserva el origen del asiento de gasto.
- Verificación de sintaxis de ambos módulos y pruebas del controlador con transporte simulado para permisos, confirmación, contrato RPC, compatibilidad con un asiento y validación del mes. La verificación técnica no sustituye la aceptación administrativa.

## Aceptación en Preview

1. Con un comprobante de prueba, revisa el asiento antes de confirmar. Verifica el Debe y Haber y que el asiento aparezca en el mayor.
2. En un extracto de prueba, vincula una partida con dos asientos cuya suma coincide. Verifica el historial y prueba la desvinculación con su motivo.
3. Consulta los controles previos al cierre del mismo mes y moneda. Comprueba la actualización de los pendientes después de cada operación.

Siguiente bloque propuesto para la Etapa 2A: pagos de obligaciones a proveedores y reversión de gastos mediante asientos compensatorios.
