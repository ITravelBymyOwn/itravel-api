# Checkout internacional de ITBMO con Creem

El piloto se ejecuta en la rama `preview/creem-checkout` de Vercel y usa la base de Supabase QA `gpfoqnnznncqisunmrlc`. La integración apunta a la API de prueba de Creem y permanece desactivada hasta configurar las variables. PayPal Sandbox conserva el flujo de Costa Rica. Los registros históricos de Paddle conservan su proveedor.

## Configuración del piloto

1. En Test Mode de Creem, crear «ITBMO · Itinerario personalizado» (un solo pago, USD 11.99, impuesto incluido) y «ITBMO · Itinerario con descuento de colaborador» (un solo pago, USD 9.59, impuesto incluido). Ambos entregan el mismo plan de hasta 30 días y los espacios de trabajo y las descargas que ofrece ITBMO. Usar la categoría de impuesto confirmada por Creem.
2. En la rama de Vercel, configurar las credenciales de Supabase QA y PayPal Sandbox. Configurar `ITBMO_PREVIEW_PAYMENT_BYPASS=false`, `ITBMO_ADMIN_TEST_BYPASS=false` y `PAYPAL_ENV=sandbox`. Usar una sesión de QA y un viaje nuevo.
3. Guardar la clave de Test Mode en Bitwarden. Configurar `CREEM_TEST_API_KEY`, `CREEM_TEST_PRODUCT_ID` y `CREEM_TEST_PARTNER_PRODUCT_ID` en Preview para esta rama. El permiso mínimo abarca lectura de productos y transacciones, además de creación y lectura de checkouts.
4. Registrar `https://<alias-de-la-rama>/api/creem/webhook` con los eventos `checkout.completed`, `refund.created` y `dispute.created`. Guardar el secreto de firma en Bitwarden y configurar `CREEM_TEST_WEBHOOK_SECRET` en Preview. Si Vercel protege el despliegue, habilitar una excepción de acceso limitada al webhook según las capacidades del plan. La aplicación verifica la firma sobre el contenido original de la solicitud.
5. Configurar `ITBMO_CREEM_MARKETS` con los códigos ISO de los países de QA acordados (p. ej. US,ES). Verificar que Creem solo acepte países y precios habilitados en el checkout de producción antes de autorizar el lanzamiento. Seleccionar `ITBMO_CREEM_TEST_ENABLED=true` únicamente al activar el piloto y redesplegar esa rama.

El servidor fija el importe según la oferta y la reserva de ITBMO. El importe con descuento exige una reserva válida asociada a un colaborador. Las ofertas con otros importes aún requieren una configuración comercial equivalente en Creem. Los códigos de gratuidad se procesan en ITBMO.

## Pruebas previas a producción

- Comprar en Test Mode en los mercados habilitados con USD 11.99 y USD 9.59. Confirmar el país fiscal, el total en USD, el impuesto, el itinerario desbloqueado y la reserva de promoción consumida. Verificar Costa Rica mediante PayPal Sandbox.
- Simular abandono, reintento, devolución parcial y total, envíos duplicados y disputa. Un intento con resultado de creación incierto queda pendiente para revisión y bloquea cobros duplicados. Una disputa suspende el acceso pendiente de revisión y una devolución total lo revoca. La vista de QA `itbmo_creem_reconciliation` conserva los IDs de Creem, el importe, el impuesto, la devolución y el estado de comisión.
- Conciliar un estado de liquidación de Creem con los movimientos almacenados. Integrar la evidencia de la tarifa directa y las devoluciones en Contabilidad y calcular el importe de colaborador con NET_COMMERCIAL_V2. La vista conserva la tarifa vacía y la comisión pendiente hasta que exista esa evidencia y se integre su liquidación.
- Confirmar la aprobación comercial de Creem, la categoría tributaria, la redacción de vendedor/reembolsos en los mercados habilitados y el soporte en los seis idiomas. Crear credenciales de producción separadas, implementar el filtro de entorno de producción y solicitar autorización para mover el cambio a main.

[API de Creem](https://docs.creem.io/skills/creem-api/REFERENCE) · [Webhooks de Creem](https://docs.creem.io/skills/creem-api/WEBHOOKS)
