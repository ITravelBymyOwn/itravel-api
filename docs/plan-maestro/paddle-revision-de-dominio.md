# ITBMO · Preparación para la revisión de Paddle
Revisión del 2 de diciembre de 2026.

## Decisión
Solicitar por escrito una decisión sobre el producto y ambos canales de afiliación. Tramitar la aprobación del dominio con la descripción completa. Paddle sigue pendiente de aprobación y de una autorización comercial posterior. No se envió ninguna solicitud desde este repositorio.

| Tipo | Requisito | Estado y evidencia |
|---|---|---|
| Obligatorio Paddle | Dominio activo, HTTPS y revisión de cada host que alojaría Paddle Checkout | Sitio público en [www.itravelbymyown.com](https://www.itravelbymyown.com/). Enviar a [Website approval](https://vendors.paddle.com/) el host real cuando se defina. [Domain Review](https://www.paddle.com/help/start/account-verification/what-is-domain-verification). |
| Obligatorio Paddle | Producto, entregables y precio claros | [Precios ES](https://www.itravelbymyown.com/precios) y [EN](https://www.itravelbymyown.com/pricing). El HTML consume la misma oferta que el checkout. Un pago, un itinerario, hasta 30 días efectivos, Planner, áreas de organización y descargas. |
| Obligatorio Paddle | Términos, privacidad y política de reembolsos localizables | [Términos ES](https://www.itravelbymyown.com/terminos) / [EN](https://www.itravelbymyown.com/terms), [privacidad ES](https://www.itravelbymyown.com/privacidad-cookies) / [EN](https://www.itravelbymyown.com/privacy-cookies) y [reembolsos ES](https://www.itravelbymyown.com/reembolsos) / [EN](https://www.itravelbymyown.com/refund-policy). [Domain Review](https://www.paddle.com/help/start/account-verification/what-is-domain-verification). |
| Obligatorio Paddle y requisito local | Identificación del comerciante | La ficha preexistente en términos publica nombre legal, cédula, ubicación, teléfono, correo y dominio. Cumplimiento remite a ella en ambos idiomas. Confirmar que coincida con la cuenta de Paddle y que no falte información de registro del dominio ni licencias o registros pertinentes. [Reglamento a la Ley 7472, art. 183](https://www.pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/C/2010-2019/2010-2014/2013/127B0/168373.HTML). |
| Obligatorio Paddle | Identidad y verificación de cuenta | Requiere intervención del titular en el panel. La verificación de identidad aplica a personas físicas. La verificación de sociedad no es el flujo normal de un comerciante individual. Ver qué solicita el panel. [Account Verification](https://www.paddle.com/help/start/account-verification/what-is-account-verification). |
| Confirmación Paddle | Restricción de viajes, servicios publicitarios y programas de referidos | [Cumplimiento ES](https://www.itravelbymyown.com/cumplimiento) / [EN](https://www.itravelbymyown.com/compliance) distingue el software, los enlaces externos y las comisiones por venta del software. La AUP restringe servicios de viaje, marketplaces y ciertas categorías de publicidad y referidos. Pedir confirmación de estos elementos antes de activar. [AUP](https://www.paddle.com/help/start/intro-to-paddle/what-am-i-not-allowed-to-sell-on-paddle). |
| Recomendación Paddle | Evidencia de producto y procesamiento, si la solicitan | Compartir [ejemplo público](https://www.itravelbymyown.com/sample-itinerary) y [guía](https://www.itravelbymyown.com/how-it-works). El titular informa que aún no hay ventas pagadas de itinerarios. Si solicitan un extracto, declarar la ausencia de historial. Acceso de prueba, únicamente si lo solicitan y sin credenciales de producción. [Domain Review](https://www.paddle.com/help/start/account-verification/what-is-domain-verification). |
| Requisito legal | Retracto, consentimiento y remedios | Política publicada preserva derechos obligatorios. Pendiente validación profesional por mercado y del consentimiento expreso, confirmación contractual y evidencia durable si un flujo futuro pretende aplicar una excepción por ejecución inmediata. [Directiva europea 2011/83/UE, versión consolidada](https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX%3A02011L0083-20260927). |
| Requisito legal | Datos, rastreo y proveedores | Aviso bilingüe con PayPal actual y Paddle condicional. Validar consentimiento efectivo para etiquetas no esenciales por jurisdicción, transferencias internacionales y bases aplicables. [Ley 8968 de Costa Rica](https://pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/L/2010-2019/2010-2014/2011/1153F/DCEF7.HTML). |
| Condición futura | Reembolsos Paddle, papel contractual y costos | En compras futuras de Paddle aplicarán las condiciones del revendedor y la ley. Identificarlo en checkout, confirmación y recibo. La tarifa pública general es 5 % + USD 0,50 y Paddle invita a consultar precio especial para montos menores a USD 10. Confirmar condiciones reales, plazos y costos de reembolso/contracargo. [Contrato del proveedor](https://www.paddle.com/legal/terms), [reembolsos](https://www.paddle.com/legal/refund-policy) y [precios](https://www.paddle.com/pricing). |

## Alcance y reversión
Antes, los términos ya identificaban al operador, la política de reembolsos estaba integrada en ellos y el precio dependía de JavaScript. El ajuste conserva la ficha de Main, abre los centros bilingües y entrega el precio en el HTML con la fuente existente. El catálogo, checkout, ofertas, PayPal, campañas y textos comerciales principales quedan en sus ramas. Sin cambios de datos, credenciales ni suscripciones de servicio. Los archivos de este cambio corresponden a navegación pública, Planner (enlaces legales), términos, privacidad, afiliación, estilos de Cumplimiento, sitemap, presentación de precios y enrutamiento Vercel. El diff de cada commit identifica el listado exacto. El respaldo previo a editar Main es `main-2026-11-30-paddle` en `d3150b309f3b0e60437c3ec1d15dee92026e82f6`.

El punto de reanudación contable es `56bb89e733276acbd6eee3a4911363e4786c3a0b` previo al cambio selectivo en Preview. Las migraciones QA `20261130162622_itbmo_expense_posting_bank_groups_and_close_review` y `20261130162850_itbmo_allow_normal_documents_without_paypal_reference` quedaron aplicadas en QA. Las pruebas SQL se revirtieron. El código de interfaz/API de ese bloque quedó sin commit cuando se cambió de prioridad. Las migraciones exactas siguen disponibles en el historial de Supabase QA. Para retomar, recuperar las dos migraciones, reconstruir el cambio de aplicación sobre el checkpoint si falta el borrador y repetir QA antes de publicar en Preview.

## Orden de reanudación

1. Completar la aceptación de Colaboradores en ES/EN con PayPal Sandbox. Revisar registro, confirmación, generación de código, avisos a los dos administradores, convenio, atribución, descuento, comisión, devolución y conciliación.
2. Antes de configurar Paddle, cotejar en el panel y por escrito la aprobación del dominio, cuenta, producto y programa de colaboradores. Confirmar por separado tarifas, medios de pago, liquidaciones y responsabilidades por mercado. Usar la ampliación privada del Plan Maestro como expediente de requisitos. Los supuestos tributarios requieren evidencia y revisión antes de convertirse en reglas operativas.
3. Integrar Paddle primero en Sandbox y en ES/EN. Mantener PayPal directo para las ventas nacionales en Costa Rica y evaluar ambos canales para ventas internacionales conforme a las reglas de mercados validados. Reutilizar la configuración comercial, el flujo de atribución y el registro contable existentes. Probar cobro, recuperación, devoluciones, contracargos, conciliación y liquidación antes de solicitar la habilitación comercial.
4. Completar las traducciones del checkout cuando estén definidos los flujos de pago y sus mensajes. Conservar las traducciones ya preparadas para las demás superficies. Cualquier activación comercial, transacción real o promoción a Main requiere autorización expresa.

## Checkout Paddle Sandbox en Preview

El Planner ofrece PayPal directo para Costa Rica y Paddle para la lista explícita de mercados piloto. La oferta y los códigos salen de Supabase. La transacción Paddle usa un producto de catálogo con precio unitario USD de una sola compra e impuestos incluidos. Los cambios en país, moneda o total que aparezcan al comprobar la transacción dejan el pago pendiente de revisión. Los códigos gratuitos conservan el canje de ITBMO y se serializan con los intentos gestionados.

### Configuración de pruebas

La ruta solo se habilita en `preview/creator-affiliates`, con la base QA, PayPal Sandbox, `ITBMO_PREVIEW_PAYMENT_BYPASS=false` y las siguientes variables limitadas al entorno de prueba.

| Variable | Valores o finalidad |
|---|---|
| `ITBMO_PADDLE_SANDBOX` | `true` una vez configuradas las pruebas |
| `PADDLE_ENV` | `sandbox` |
| `PADDLE_API_KEY` | Clave de servidor de Sandbox con acceso a transacciones |
| `PADDLE_CLIENT_TOKEN` | Token público de Sandbox con prefijo `test_` |
| `PADDLE_PRODUCT_ID` | Producto de itinerario de pago único en Sandbox |
| `PADDLE_WEBHOOK_SECRET` | Secreto de la notificación de Sandbox |
| `ITBMO_PADDLE_MARKETS` | Lista explícita de países piloto, separada por comas |

Configurar el enlace por defecto de Paddle en el host de Preview autorizado y apuntar el destino de notificaciones a `/api/paddle/webhook`. Suscribir `transaction.completed`, `adjustment.created` y `adjustment.updated`. Aplicar la migración `itbmo_paddle_sandbox_checkout` a QA. Antes de habilitar, comprobar importes, dirección y total en la ventana Paddle, firma con el cuerpo original, reenvío, recuperación desde otra pestaña, cupones, devoluciones y contracargos. Si una creación queda incierta, verificar en el panel antes de liberar el intento. La transacción registrada puede reabrirse con su mismo identificador.

En Contabilidad, Paddle registra impuesto, neto, tarifa y ajustes comprobados en el pago. Los documentos del vendedor, los movimientos de liquidación MoR y su contabilización formal requieren una validación separada. El comprobante de pago del Planner sigue siendo un respaldo informativo de ITBMO. La aceptación de Colaboradores, la confirmación de mercados, la conciliación de liquidaciones y la autorización de producción siguen siendo requisitos previos a una activación comercial.

## Preparación para un futuro Merchant of Record
Mantener un adaptador por procesador y registrar vendedor contractual, modalidad PayPal o MoR, entorno, identificador inmutable por evento y conciliación venta–impuesto–comisión–devolución–contracargo–liquidación. Verificar webhooks e idempotencia antes de automatizar. Atribuir comisiones de creadores a la base sin impuestos del comprobante pertinente y registrar reversiones. PayPal sigue siendo el canal actual. Paddle gestionará, en las operaciones en las que sea revendedor, facturación al comprador y los impuestos indirectos cubiertos por su contrato. El soporte técnico sigue con ITBMO. Prever tasas, cargos, reservas y tipo de cambio en el Centro de Control. Confirmar con el asesor en Costa Rica el IVA y la renta propios, el comprobante aplicable, las remesas y el tratamiento de la liquidación y su reverse invoice. No confundir esa evidencia con la documentación local exigible. [Paddle y reverse invoices](https://www.paddle.com/help/manage/get-paid/do-i-need-to-invoice-paddle-for-my-payout).

## English copy for Paddle

1. **Short description.** ITBMO is independent travel-planning software operated by Esteban Rojas Abarca, an individual based in Costa Rica.
2. **Product.** Our own platform turns trip details and preferences into a personalized itinerary using planning rules, automation and AI-assisted generation. A paid generation covers up to 30 effective trip days and gives the traveler access to the itinerary, workspace and supported downloads.
3. **Business model.** Customers pay for our software and the generation it provides. We currently offer one-time purchases through PayPal. We have not yet sold a paid itinerary.
4. **Travel distinction.** ITBMO does not act as a travel agency, tour operator, booking intermediary, or travel package retailer. We do not make reservations or take funds for travel suppliers. Travelers arrange and pay providers directly.
5. **External affiliates.** Some links lead to independent platforms where users may book and pay directly. Those platforms are responsible for the transaction, service, cancellations and refunds. We may earn an affiliate commission when an eligible referral converts.
6. **Creators.** Creators may promote our own software through links or codes. Their commission is tied to sales of our software. This program is an acquisition channel for ITBMO, separate from the external travel-provider links.
7. **Payment.** A purchase is a one-time payment for one itinerary generation. There is no automatic renewal or recurring subscription.
8. **Delivery.** The software generates and delivers the itinerary digitally in the Planner and trip area. Customers can return to their trip, access supported downloads and contact ITBMO for technical assistance.
9. **Refunds.** Our public Refund Policy explains recovery and remedies for non-delivery, technical failures, duplicate transactions and unauthorized charges. It preserves statutory rights. PayPal processes current payments. If you approve us and we later enable Paddle, Paddle’s terms, refund process and applicable consumer law will govern purchases where Paddle is the seller.
10. **Eligibility request.** Hello Paddle team, could you confirm in writing whether our independent travel-planning software is eligible under your current Acceptable Use Policy? We would sell only access to our own software and automated itinerary generation. The product includes links to external providers that process any travel purchases themselves, and we operate a creator program that pays commissions on sales of ITBMO software. Neither arrangement collects travel supplier funds through our checkout. We are a new business and have not yet sold a paid itinerary. Please let us know if your review team needs a demo, additional details on either referral arrangement or documentation from the individual operator. Thank you.

**Review links** [Compliance](https://www.itravelbymyown.com/compliance) · [Pricing](https://www.itravelbymyown.com/pricing) · [Sample itinerary](https://www.itravelbymyown.com/sample-itinerary) · [Terms](https://www.itravelbymyown.com/terms) · [Privacy](https://www.itravelbymyown.com/privacy-cookies) · [Refund Policy](https://www.itravelbymyown.com/refund-policy) · [Creators](https://www.itravelbymyown.com/partner-with-itbmo) · [Support](https://www.itravelbymyown.com/support-contact).

## Referencias de despliegue y verificación

- Base de Main `d3150b309f3b0e60437c3ec1d15dee92026e82f6`, cambio selectivo analizado `4f017a9a886c76b12378fbec0b361cee09db013d`. Preview deriva de su propia base `56bb89e733276acbd6eee3a4911363e4786c3a0b`, con el cambio público preparado en `f9b388dc15225e6122e63cd18a5b365d3c286a5a`.
- La primera previsualización superó el límite de función de Vercel por el trazado de archivos de la carpeta pública. Se corrigió con rutas de lectura estáticas para seis plantillas y se conservó la función de plataforma existente.
- No se ejecutan compras ni se escriben datos de producción para las pruebas de esta entrega. El recorrido autenticado de registro, pago completo, generación, recuperación, Workspaces y campañas requiere pruebas de Sandbox independientes. Los idiomas comerciales encontrados en estas rutas son español e inglés.
- La confirmación de Paddle y la revisión profesional de cualquier licencia o dato de registro adicional siguen abiertas.

### Resultado observado

- Vercel QA `4f017a9a886c76b12378fbec0b361cee09db013d` y Preview `9fdf7b96ea2cdc78edc1c535f86894070a82de5b` en READY. Verificadas 28 rutas públicas por ambiente fuera de sesión, incluido precio HTML sin JavaScript (US$7,99), API de oferta, términos, privacidad, reembolsos, soporte, afiliados, colaboradores, acceso al Planner, configuración pública y sitemap. Chromium verificó Cumplimiento y Reembolsos en ambos idiomas, navegación y ancho a 390 y 1440 px contra el contenido de QA.
- Main se publicó tras recibir autorización expresa para el alcance selectivo. El respaldo previo sigue en `main-2026-11-30-paddle`. Los enlaces públicos del expediente ahora corresponden al dominio productivo.
- Solicitud de Paddle sin enviar.

## Publicación autorizada · 2 de diciembre de 2026

- Main `4f017a9a886c76b12378fbec0b361cee09db013d`, [Vercel en READY](https://vercel.com/itravelbymyowns-projects/itravelbymyown-api/CRLUQmMK4NEh6z5Z47dqaq6BhuXN). Verificadas 28 rutas HTTPS públicas en producción. El cambio de archivos se limita al paquete de aprobación, con la misma base de pago y sin cambios de contabilidad ni de la rama de desarrollos internos en Main.
- El correo de Vercel se refería a la compilación QA anterior `2490d7a`. El tamaño se corrigió al limitar el trazado de archivos a seis plantillas estáticas. No se cambió el plan de Vercel.
- Oferta de producción actualizada en Supabase por instrucción del titular. Antes: precio regular 799 centavos y promoción de respaldo de 299. Ahora: precio regular 1199 centavos y promoción de respaldo nula. Se conservó la referencia de campaña. Confirmados US$11,99 en el HTML sin JavaScript y en la API pública de checkout. La prueba de la configuración en Supabase QA se revirtió.
- Compras reales, flujos autenticados de itinerarios y aprobación de Paddle quedan sin ejecutar. Paddle sigue inactivo. No se realizaron compras ni se cambió la lógica de PayPal.

## Política de reembolsos · ajuste visual del 2 de diciembre de 2026

- Las rutas públicas en español e inglés usan la navegación, el pie, las fuentes y los colores compartidos de ITBMO. El botón de inicio y el contacto con soporte quedan visibles desde el encabezado. El selector de idioma enlaza a la misma política en el otro idioma.
- Se retiró de esta política la sección condicional sobre Paddle porque el checkout vigente opera con PayPal. Paddle pide que la política de reembolsos esté visible en la navegación durante la [revisión del dominio](https://www.paddle.com/help/start/account-verification/what-is-domain-verification). Cuando se active un canal nuevo, revisar el vendedor indicado en el checkout y el recibo, y publicar el procedimiento aplicable.
- La vigencia de los párrafos de la política sobre compras, incidencias, solicitudes y retracto se conserva. El cambio de código se limita a la presentación y navegación de la política.
