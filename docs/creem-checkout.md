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


## Evidencia de QA — 17 de diciembre de 2026

- Decisión del titular: la oferta regular de USD 11.99 y la oferta estándar de colaborador de USD 9.59 son precios finales con IVA de Costa Rica incluido. Para CR en este piloto, calcular el neto redondeado a centavos como bruto / 1.13; IVA = bruto − neto. Regular: USD 10.61 + USD 1.38; colaborador: USD 8.49 + USD 1.10. No aumentar el precio al seleccionar Costa Rica.
- Despliegue READY de `3cdd880`: selector sin proveedor visible mientras no se elige país; ES y US muestran únicamente Creem; CR muestra PayPal y el desglose de IVA (13%). Se valida por país de facturación seleccionado, aunque la ruta turística sea Madrid.
- PayPal Sandbox generó una orden de USD 11.99 con desglose de artículo USD 10.61 e impuesto USD 1.38. En PayPal se verificaron los tres importes. Supabase QA registra `paypal_env=sandbox`, `billing_country=CR`, `tax_rate=13`, `tax_amount=1.38`, `net_amount=10.61`, estado pending con ID de orden. La primera orden quedó pendiente. Una nueva orden `8RL78960GY260160P` con el comprador Personal de CR autenticado en Sandbox se capturó correctamente (`1TP02672U57444413`, 17/12/2026 20:13:25 UTC): `payments.status=paid`, `provider_status=COMPLETED`, `amount=11.99`, `currency=USD`, `billing_country=CR`, `tax_country=CR`, `tax_rate=13`, `net_amount=10.61`, `tax_amount=1.38`, `paypal_env=sandbox`. La interfaz de ITBMO presentó la confirmación, abrió la personalización de Madrid y mostró Info Chat con 10 consultas. No se realizó un cobro real.
- Las pruebas locales de cálculo incluyen los dos precios comerciales, rechazo de cero y conservación de neto + impuesto = bruto en 9,999 importes positivos. Verificada sintaxis JavaScript de los archivos modificados.
- La rama impide crear/capturar PayPal si la configuración de seguridad Sandbox/QA no es válida, aunque se hereden variables de otro entorno.

### Bloqueos antes de la promoción (no autorizar todavía)

1. Captura regular y con colaborador PayPal Sandbox CR, impuestos, consumo del código y desbloqueo validados. Pendiente evidencia fiscal revisada, tarifa de liquidación y conciliación final de comisión.
2. Se añadió captura minimizada de códigos de país y desglose de tarifa en Preview; validar el registro con una nueva captura y definir revisión fiscal ante discrepancia o ausencia de evidencia. No confundir destino turístico, idioma, IP ni país declarado con evidencia fiscal suficiente.
3. Probar los seis idiomas; reembolso total y parcial, repetición de evento, abandono/reintento y disputa; conciliación de tarifas reales.
4. La integración Creem y los RPC `itbmo_observe_creem_checkout` y `itbmo_record_creem_refund` están restringidos al Sandbox. Preparar explícitamente el modo live, migraciones/versiones de conciliación y credenciales separadas; probar aislamiento de entornos y bloqueo de países sin autorización. No promover esta versión asumiendo que activa Creem real.
5. Verificar el catálogo de mercados de producción con Creem, la configuración legal/fiscal de facturación y la integración con Contabilidad, sin afirmar cierre hasta disponer de evidencia. No exponer clave ni secreto en el cliente.
6. Confirmar mejoras de UX del Planner antes del pago sin habilitar Info Chat antes de que se confirme el pago. Mantener tutoriales compatibles.
7. Solicitar autorización expresa del titular antes de cualquier cambio en main/producción.

### QA de descuento PayPal y evidencia de conciliación

- Compra Sandbox de colaborador: orden `8HR77712GG359635C`, captura `0U374018E3773904X`, estado de pago `paid/COMPLETED`, USD 9.59, base USD 8.49, IVA USD 1.10, descuento USD 2.40. Confirmados consumo de reserva, personalización e Info Chat. Código temporal QA de un único uso y vigencia de 24 horas; la campaña original no fue alterada.
- La cola de comisión conserva términos NET_COMMERCIAL_V2 al 30% y estado `fiscal_pending`. Las dos ventas de PayPal aparecen en Contabilidad en `pending_review`; no hay movimiento de liquidación importado con la tarifa correspondiente. No se creó comisión, asiento ni factura simulando evidencia real.
- Cambio `28fe17d`: solicitud de representación completa de captura en Sandbox, registro minimizado de país del proveedor frente al declarado (matched/missing/mismatch) y desglose de tarifa/neto solo si moneda e importes son consistentes; no sustituye la revisión fiscal ni la conciliación. Sintaxis válida y siete casos unitarios locales aprobados; queda pendiente validar la evidencia del proveedor con una captura posterior al despliegue.
- Hallazgo UX: al iniciar un viaje nuevo y restablecer un borrador previo, el paso Travelers puede marcarse completado sin valores confirmados. El guardado rechaza el paso, pero obliga a volver a seleccionar viajeros. Corregir en Preview antes de la promoción.


### Estado actualizado del candidato a lanzamiento (Preview)

- Enrutamiento provisional aprobado: Costa Rica → PayPal; restantes mercados admitidos por Creem → Creem; país desconocido, no seleccionado o no admitido → no ofrecer cobro. La lista de mercados de Creem está en el servidor; `ITBMO_CREEM_MARKETS=ALL_SUPPORTED` en Preview. No se activa PayPal internacional por ahorro de tarifa ni por micropagos hasta que se apruebe la política fiscal y comercial aplicable. Las restricciones territoriales del proveedor prevalecen.
- Creem en Test Mode: comprados los importes regular y colaborador desde España; verificados el webhook, el desbloqueo de itinerario y una devolución parcial de USD 1.00. Selección de EE. UU. verificada, compra no ejecutada allí. PayPal Sandbox: capturas regular y colaborador verificadas anteriormente. Las pruebas no son cobros reales. Pendiente comprobar el flujo del comprador PayPal desde el botón real sin el error de ventana Sandbox observado, y ampliar matriz de errores (devolución total, disputa, repetición y abandono).
- Candidato live preparado en código, no activado: `api/_lib/creem-checkout.mjs`, `api/payment.js`, `docs/migrations/20261217_creem_live.sql` y `tests/creem-environment.test.mjs`. 32 assertions unitarias aprobadas sobre separación de entornos y enrutamiento, importes, moneda y URL; no sustituyen pruebas de checkout live. La migración **no se ha aplicado a producción**. No reutilizar clave/test IDs, RPC ni webhook de QA en producción.
- Idiomas: ES, EN, DE, FR, IT y PT-BR. Se comprobó la cobertura de las 436 llamadas literales de routeCopy en las traducciones nuevas y se corrigieron retorno de checkout, locale de PayPal y moneda/IVA. Activación live explícita mediante `ITBMO_SIX_LANGUAGES_ENABLED=true` en producción, pendiente de autorización. La cobertura estática no equivale a certificar todas las pantallas, emails ni contenido dinámico; verificar visualmente los seis recorridos.
- Planner: se elimina la confirmación duplicada solo en el primer guardado desde la revisión guiada; mantiene validaciones, guardado, transición posterior y consentimiento de generación. Un lanzamiento explícito `mode=new` limpia el borrador editable local de la cuenta, no los viajes guardados en Supabase; la recuperación normal de pagos/generación interrumpidos queda independiente. Mantener Info Chat bloqueado hasta confirmación del pago (10 consultas). Contabilidad integral y conciliación avanzada quedan diferidas por solicitud del titular, sin omitir seguridad, importe, firma y evidencia transaccional del checkout.

### Secuencia de publicación (requiere autorización explícita; pendiente)

1. Validar el último despliegue Preview, repetir la matriz de QA de checkout y los recorridos multilingües, confirmar cambios de UX y revisar errores abiertos. No autorizar producción por el mero estado READY del build.
2. Verificar que el producto live de Creem esté aprobado, con precios finales USD 11.99 y USD 9.59, categoría y modalidad fiscal adecuadas. Crear/configurar los productos de producción que falten; confirmar política comercial, alcance de países y webhook live. Nunca incluir secretos en Git ni chat.
3. Tras autorización: respaldo de main y estado de producción; aplicar la migración live de forma controlada y auditable; preparar las variables de producción `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `CREEM_PRODUCT_ID`, `CREEM_PARTNER_PRODUCT_ID`, `ITBMO_CREEM_LIVE_MARKETS=ALL_SUPPORTED`, `ITBMO_CREEM_LIVE_ENABLED=true`, `ITBMO_SIX_LANGUAGES_ENABLED=true`; verificar `PAYPAL_ENV=live`, `ITBMO_PREVIEW_PAYMENT_BYPASS=false`, `ITBMO_ADMIN_TEST_BYPASS=false`, Supabase producción y la rama main. Validar el endpoint real del webhook y los permisos del servicio. Aplicar los cambios exclusivos de esta rama sin perder cambios de main.
4. Revisar plan de reversión (desactivar la venta por Creem y revertir el despliegue si fuera preciso), no destruir registros de pagos. Tras aprobación específica realizar una prueba live controlada, sin cobrar a terceros.

No se ha hecho merge, promoción, activación de variables live ni migración de producción.
