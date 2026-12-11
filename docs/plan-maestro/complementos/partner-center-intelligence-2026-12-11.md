# PLAN MAESTRO INTEGRAL — ITBMO PARTNER CENTER & INTELLIGENCE ENGINE

## Reestructuración integral del ecosistema de colaboradores, administración comercial, Outreach, inteligencia artificial, atribución, comisiones y liquidaciones

### 1. Objetivo estratégico

Transformar los módulos existentes de colaboradores, administración de colaboradores y Outreach de ITBMO en una plataforma integral de desarrollo comercial internacional, altamente automatizada, inteligente, intuitiva, segura, escalable y visualmente premium.

El programa de colaboradores deberá convertirse en uno de los principales motores de crecimiento rentable de ITBMO.

El sistema deberá gestionar todo el ciclo comercial:

- Descubrimiento de creadores.
- Investigación de perfiles.
- Evaluación inteligente.
- Calificación y priorización.
- Contacto.
- Seguimiento.
- Negociación.
- Incorporación.
- Activación.
- Promoción.
- Atribución.
- Conversión.
- Comisiones.
- Liquidaciones.
- Pagos.
- Conciliación.
- Rentabilidad.
- Desarrollo y fidelización de colaboradores.
- Aprendizaje comercial continuo.

El objetivo no es simplemente mejorar las interfaces existentes, sino construir una plataforma comercial que pueda operar con miles de colaboradores internacionales sin incrementar proporcionalmente la carga administrativa.

Establecer como objetivo de diseño automatizar más del 90% de las operaciones recurrentes técnicamente automatizables, excluyendo las decisiones que requieran aprobación humana.

Medir el porcentaje real de automatización alcanzado.

### 2. Integración con el Plan Maestro general

Este documento consolida y actualiza las propuestas anteriores relacionadas con:

- Colaboradores.
- Creator Outreach.
- Campañas.
- Manychat.
- Promociones.
- Atribución.
- Comisiones.
- PayPal.
- Merchant of Record.
- Inteligencia artificial.
- Internacionalización.
- ITBMO Business Center.
- ERP.
- Contabilidad.
- Tributación.
- Centro de Control de Servicios y Costos.

No sustituir ni eliminar requerimientos previamente aprobados, excepto cuando este documento establezca expresamente una nueva política.

La nueva definición de la base de cálculo de comisiones deberá sustituir la propuesta anterior que únicamente excluía los impuestos indirectos.

Recuperar todo el contexto de los chats anteriores, particularmente el chat denominado «Contactar influencers para ITBMO».

Recuperar las funcionalidades originalmente definidas para la inteligencia integrada de Outreach.

No perder desarrollos existentes.

### 3. Instrucciones generales obligatorias

- Trabajar exclusivamente en Preview.
- No promover a Main sin autorización expresa.
- Verificar acceso a GitHub, Vercel, Supabase y demás herramientas necesarias.
- Mantener Vercel como infraestructura de despliegue.
- No reincorporar Webflow.
- No afectar las campañas activas.
- No afectar Planner, Workspaces, Info Chat, generación de itinerarios ni funcionalidades públicas existentes.
- No modificar precios aprobados sin autorización.
- No contratar servicios adicionales ni cambiar planes sin autorización.
- No ejecutar pagos reales sin autorización.
- No iniciar campañas masivas sin autorización.
- No inventar información de prospectos, colaboradores, audiencias, ventas o resultados.
- Mantener separación entre datos de pruebas y producción.
- Documentar avances y decisiones de manera persistente en GitHub.
- Implementar funcionalidades reales, no solamente interfaces.
- Realizar pruebas integrales.
- Documentar bloqueos y continuar con las tareas independientes.

### 4. Idiomas

Toda la administración interna deberá estar exclusivamente en español.

Esto incluye:

- Administración de colaboradores.
- Outreach.
- CRM.
- Inteligencia comercial.
- ERP.
- Contabilidad.
- Tributación.
- Liquidaciones administrativas.
- Configuración.
- Notificaciones administrativas.
- Reportes.
- Ayudas.
- Mensajes de error.
- Explicaciones de inteligencia artificial.

La arquitectura deberá permitir agregar otros idiomas administrativos en el futuro, pero inicialmente no deberá mostrarse un selector de idiomas en la administración.

Toda interacción externa deberá estar disponible en:

- Español.
- Inglés.
- Alemán.
- Francés.
- Portugués.
- Italiano.

Esto incluye la página pública del programa, portal del colaborador, comunicaciones, correos, convenios, documentos, recursos promocionales, tutoriales, notificaciones, asistentes inteligentes y mensajes de error.

La IA deberá analizar contenido en cualquier idioma que resulte técnicamente viable y presentar sus conclusiones administrativas en español.

Los mensajes originales de los creadores deberán conservarse junto con su traducción al español.

### 5. Auditoría técnica inicial

Antes de realizar modificaciones, efectuar una auditoría exhaustiva de las ramas y versiones existentes.

Revisar especialmente:

- preview/creator-affiliates.
- preview/campaigns.
- preview/accounting.
- preview/baseline-plan-maestro-2026-11-30.
- preview/paddle-compliance-qa.
- Ramas posteriores de internacionalización.
- Ramas posteriores del Plan Maestro.
- Main.

Inspeccionar los componentes existentes, incluyendo:

- public/creator-portal.html.
- public/creator-outreach.html.
- public/assets/js/itbmo-creator-portal.js.
- public/assets/js/itbmo-creator-locales.js.
- public/assets/js/itbmo-outreach.js.
- public/assets/css/itbmo-creator-portal.css.
- public/assets/css/itbmo-admin.css.
- api/_lib/creator-portal.js.
- api/_lib/creator-payouts.js.
- api/_lib/creator-outreach.js.
- api/_lib/creator-outreach-ai.js.
- api/_lib/creator-outreach-mail.js.
- api/_lib/promo-engine.js.
- api/payment.js.
- api/promotions.js.
- api/attribution.js.
- api/user.js.
- api/platform.js.
- vercel.json.
- Migraciones de Supabase.
- Tablas, vistas, funciones RPC y políticas RLS.
- Integraciones contables.
- Documentación.
- Pruebas.

Confirmar los nombres, rutas y versiones efectivamente vigentes.

Identificar las funcionalidades más avanzadas de cada rama.

Realizar pruebas autenticadas de ambos portales.

Verificar el comportamiento real de las integraciones.

Crear una matriz de funcionalidades existentes, operativas, parcialmente implementadas, pendientes y bloqueadas.

Establecer una línea base y respaldo.

### 6. Hallazgos técnicos que deben resolverse

La revisión preliminar del código identificó:

- Portal externo y administrativo existentes.
- Generación de códigos.
- Configuración de convenios.
- Directorio.
- Comisiones y saldos.
- Historial de ventas y pagos.
- Motor de promociones.
- Atribución comercial.
- Outreach con búsqueda de YouTube.
- Gestión de prospectos y campañas.
- Comunicaciones.
- Motor de IA.
- Control independiente de tokens.
- PayPal Payouts preparado para Sandbox.
- Integración inicial con Contabilidad.

Investigar y corregir:

- Dependencias rígidas de ramas y bases de datos de QA.
- URLs de Preview escritas directamente en el código.
- Configuración comercial dispersa.
- Límites de historiales sin paginación completa.
- Textos administrativos en inglés.
- Base de cálculo anterior de comisiones.
- Validaciones de rentabilidad insuficientes.
- Integraciones cuya operación real no se ha verificado.
- Duplicidad potencial de registros.
- Limitaciones del motor actual de IA.
- Separación insuficiente entre costos estimados y reales.
- Gestión de reservas de tokens ante errores o interrupciones.
- Consistencia entre portal, checkout, liquidaciones y ERP.

No asumir que todos estos hallazgos permanecen vigentes. Contrastarlos contra la versión más reciente.

### 7. Arquitectura integral propuesta

Utilizar provisionalmente los siguientes nombres:

- ITBMO Partner Center: centro administrativo comercial.
- Partner Studio: portal externo del colaborador.
- Outreach: CRM de descubrimiento y captación.
- ITBMO Intelligence Engine: infraestructura compartida de inteligencia.
- ITBMO Business Center: ERP administrativo, contable, financiero y tributario.

Mantener una arquitectura integrada, no aplicaciones aisladas.

Componentes funcionales:

1. Identidad y autenticación.
2. Descubrimiento multiplataforma.
3. Investigación y enriquecimiento de perfiles.
4. Consolidación de identidades.
5. Inteligencia comercial.
6. CRM.
7. Comunicaciones.
8. Campañas.
9. Convenios.
10. Promociones.
11. Atribución.
12. Comisiones.
13. Liquidaciones.
14. Portal externo.
15. Recursos promocionales.
16. Analítica.
17. ERP.
18. Notificaciones.
19. Seguridad.
20. Configuración centralizada.

Utilizar una única fuente de verdad para cada entidad y proceso.

No duplicar colaboradores, ventas, comisiones, pagos, costos ni documentos.

### 8. Investigación de mejores prácticas del mercado

Investigar las condiciones comerciales, funcionalidades y experiencias de usuario de:

- HubSpot Affiliate Program.
- PartnerStack.
- Impact.com.
- Rewardful.
- FirstPromoter.
- Semrush Affiliate Program.
- Viator.
- GetYourGuide.
- Modash.
- HypeAuditor.
- CreatorIQ.
- Upfluence.
- Otras plataformas pertinentes.

Analizar:

- Porcentajes de comisión.
- Base de cálculo.
- Ventanas de atribución.
- Elegibilidad de ventas.
- Períodos de espera.
- Devoluciones.
- Contracargos.
- Liquidaciones.
- Mínimos de pago.
- Niveles de colaboradores.
- Incentivos.
- Recursos promocionales.
- Experiencia de usuario.
- Descubrimiento de creadores.
- Inteligencia integrada.
- Automatización.
- Seguridad.
- Transparencia.

Diferenciar programas de productos digitales, software, suscripciones, productos físicos y reservas turísticas.

No comparar porcentajes sin considerar la base de cálculo y el valor económico de cada venta.

Utilizar las mejores prácticas como referencia conceptual.

No copiar código, interfaces ni materiales propietarios.

No contratar estas plataformas sin autorización.

### 9. Política comercial de ITBMO

Mantener las siguientes condiciones:

- Precio regular global: USD 11.99.
- Descuento estándar para la audiencia: 20%.
- Precio descontado de referencia: USD 9.59.
- Comisión estándar: 30%.
- Comisiones especiales: hasta 40%, previa aprobación y evaluación de rentabilidad.
- Moneda contractual inicial: USD.
- Regionalización de precios preparada, pero inicialmente deshabilitada.

No regresar a los precios anteriores de USD 2.99 o USD 7.99.

Mantener descuentos y comisiones configurables en porcentaje o importe fijo.

No habilitar acumulación de promociones sin una regla comercial expresamente autorizada.

No modificar automáticamente condiciones comerciales por recomendaciones de IA.

### 10. Nueva base de cálculo de comisiones

Establecer como política propuesta que las comisiones porcentuales se calculen sobre el ingreso neto comercial efectivamente obtenido por ITBMO en cada transacción elegible.

La base de cálculo deberá ser:

Importe efectivamente pagado por el cliente, menos:

- Impuestos indirectos incluidos o cobrados en la transacción.
- Cargos directos de procesamiento de pagos.
- Cargos directos del Merchant of Record asociados a la venta.
- Ajustes contractualmente aplicables por devoluciones y contracargos.

No descontar dos veces un mismo impuesto o cargo.

No descontar nuevamente el descuento promocional cuando ya esté reflejado en el precio pagado.

No descontar de la base de comisión:

- Costos generales de IA.
- Infraestructura.
- Publicidad.
- Salarios.
- Suscripciones.
- Gastos administrativos.
- Impuesto sobre la renta de ITBMO.
- Otros costos operativos generales.
- Cargos de liquidación al colaborador, salvo que se acuerde expresamente otro tratamiento.

Diferenciar ingreso neto comercial de utilidad neta contable.

No utilizar indiscriminadamente el depósito bancario agregado del MoR como base de comisión.

Utilizar el detalle económico de cada transacción.

Cuando el proveedor no suministre inmediatamente los cargos definitivos, calcular una comisión provisional identificada como estimada y conciliarla antes de declararla disponible.

La comisión nunca deberá ser negativa por una venta individual. Los ajustes posteriores deberán registrarse separadamente.

Ejemplo ilustrativo:

- Precio regular: USD 11.99.
- Descuento: 20%.
- Precio pagado: USD 9.59.
- Impuesto indirecto incluido: USD 1.66.
- Cargo directo MoR: USD 0.98.
- Base neta comercial: USD 6.95.
- Comisión del 30%: USD 2.09.
- Ingreso restante ITBMO: USD 4.86.
- Costo ilustrativo de generación: USD 0.30.
- Contribución económica: USD 4.56.

Los cargos anteriores son supuestos, no tarifas contratadas.

### 11. Transparencia de comisiones

Explicar claramente al colaborador cómo se calcula su comisión.

El portal deberá mostrar por transacción:

- Fecha.
- Identificador anonimizado.
- Precio regular.
- Descuento aplicado.
- Importe pagado.
- Base neta elegible.
- Porcentaje de comisión.
- Comisión resultante.
- Estado.
- Ajustes cuando correspondan.

Permitir desplegar una explicación de las deducciones que afectan la base contractual.

No mostrar datos personales de compradores.

No mostrar costos operativos internos, márgenes empresariales ni información confidencial de otros colaboradores.

Explicar que la comisión puede variar según el país del comprador, los impuestos y los cargos aplicables.

No anunciar una comisión fija por venta si la política es porcentual sobre ingresos netos.

### 12. Niveles y convenios especiales

Preparar niveles configurables de colaboradores.

Como propuesta inicial:

- Estándar: 30%.
- Preferencial: hasta 35%.
- Estratégico: hasta 40%.

No activar automáticamente estos niveles.

Evaluar:

- Ventas reales.
- Conversión.
- Contribución económica.
- Calidad del tráfico.
- Devoluciones.
- Cumplimiento contractual.
- Actividad.
- Potencial comercial.

No establecer niveles exclusivamente por cantidad de seguidores.

No utilizar esquemas multinivel.

No pagar por reclutar otros colaboradores.

Permitir beneficios no monetarios como recursos exclusivos, soporte prioritario, asistencia promocional y acceso anticipado a funcionalidades autorizadas.

### 13. Simulador integral de rentabilidad

Incorporar un simulador en la pantalla de convenios.

Permitir configurar:

- Precio.
- Descuento.
- Impuestos.
- País.
- Moneda.
- Proveedor de cobro.
- Comisión porcentual o fija.
- Cargos variables.
- Cargos fijos.
- Costo de generación.
- Otros costos variables.
- Volumen esperado.
- Tasa de devoluciones.
- Costo de liquidación.

Calcular:

- Precio final.
- Base neta comercial.
- Comisión.
- Ingreso restante.
- Contribución unitaria.
- Margen de contribución.
- Proyección mensual.
- Proyección anual.
- Costo de adquisición.
- Punto de equilibrio cuando corresponda.

Utilizar costos reales del ERP cuando estén disponibles.

Diferenciar datos confirmados, estimados y simulados.

Permitir comparar varios convenios simultáneamente.

Mostrar escenarios conservador, base y optimista.

Configurar límites de rentabilidad.

Bloquear convenios económicamente inviables salvo excepción expresamente autorizada y documentada.

El simulador no deberá modificar precios ni convenios reales.

### 14. Integración con PayPal y Merchant of Record

Mantener PayPal directo para Costa Rica.

Preparar integración con FastSpring, Paddle u otro Merchant of Record expresamente autorizado.

Verificar el estado actual de las solicitudes comerciales.

No activar proveedores pendientes de aprobación.

Diferenciar:

- Precio al consumidor.
- Descuento.
- Impuesto indirecto.
- Cargo de procesamiento.
- Cargo del MoR.
- Ingreso neto comercial.
- Comisión del colaborador.
- Ingreso reconocido contablemente.
- Liquidación del proveedor.
- Depósito bancario.

Mantener la política de precio global con impuestos incluidos donde resulte legal y técnicamente viable.

Investigar la disponibilidad de reportes detallados, APIs y webhooks de cada proveedor.

Verificar que el programa de colaboradores sea compatible con sus condiciones comerciales.

No duplicar impuestos, cargos ni comisiones.

### 15. Motor independiente de liquidaciones

Diseñar un motor de liquidaciones independiente del proveedor.

No vincular permanentemente el programa de colaboradores a PayPal.

Utilizar una arquitectura de adaptadores que permita incorporar:

- PayPal Payouts.
- Payoneer.
- Transferencias bancarias.
- Wise Business, si resulta elegible.
- Trolley.
- Tipalti.
- Otros proveedores autorizados.

Mantener inicialmente deshabilitados los proveedores no aprobados.

El colaborador únicamente deberá visualizar los métodos habilitados para su país.

El ERP deberá recibir información consistente independientemente del proveedor utilizado.

### 16. PayPal Payouts como primera opción

Preservar y perfeccionar el desarrollo existente.

Investigar:

- Elegibilidad de la cuenta costarricense.
- Habilitación de Payouts.
- Tarifas reales.
- Países receptores.
- Monedas.
- Límites.
- Requisitos de identificación.
- Permisos.
- Fondos disponibles.
- Mecanismos de fondeo.
- Conversión de moneda.
- Pagos fallidos.
- Pagos no reclamados.
- Pagos devueltos.
- Conciliación.
- Webhooks.
- Consulta de estados.
- Idempotencia.

Investigar cómo fondear PayPal cuando los ingresos se reciben mediante un MoR en una cuenta bancaria.

Realizar pruebas Sandbox completas.

No habilitar pagos reales sin autorización expresa.

### 17. Investigación de alternativas de pago

Evaluar Payoneer Mass Payouts como segunda alternativa prioritaria.

Investigar Wise Business, Trolley y Tipalti como opciones adicionales.

Comparar:

- Elegibilidad desde Costa Rica.
- Admisión de personas físicas con actividad lucrativa.
- Cobertura internacional.
- Métodos de recepción.
- Monedas.
- Cargos fijos.
- Cargos por transferencia.
- Costos cambiarios.
- Volúmenes mínimos.
- API.
- Webhooks.
- Conciliación.
- Seguridad.
- Documentación fiscal.
- Facilidad para los colaboradores.
- Requisitos contractuales.

Construir una matriz comparativa.

No contratar servicios ni activar cuentas sin autorización.

Recomendar cuándo tendría sentido incorporar cada proveedor según volumen y costos reales.

### 18. Política de liquidaciones

Preparar condiciones configurables.

Propuesta inicial:

- Liquidación mensual.
- Mínimo acumulado de USD 25.
- Moneda contractual USD.
- Período de espera inicial de 30 días, sujeto a validación.
- Pago de comisiones elegibles y conciliadas.
- Aprobación administrativa antes del envío de fondos.

Evaluar el mínimo y frecuencia según tarifas reales.

No considerar estos parámetros definitivos hasta su aprobación.

Permitir acumular saldos inferiores al mínimo.

No eliminar saldos legítimos por no alcanzar el mínimo mensual.

Definir tratamiento de saldos cuando se termina un convenio.

Definir quién asume los cargos de transferencia y conversión.

### 19. Flujo automatizado de liquidaciones

El sistema deberá:

1. Identificar comisiones elegibles.
2. Conciliar cargos e impuestos definitivos.
3. Aplicar ajustes.
4. Verificar saldo.
5. Validar destinatario.
6. Verificar requisitos fiscales.
7. Preparar liquidación.
8. Calcular cargos.
9. Consolidar lote.
10. Solicitar aprobación.
11. Reservar comisiones.
12. Ejecutar pago autorizado.
13. Consultar estado.
14. Conciliar resultado.
15. Actualizar saldos.
16. Generar movimientos contables.
17. Notificar al colaborador.

No marcar un pago como completado únicamente por haberlo enviado.

No reenviar pagos con resultado incierto.

Implementar idempotencia y conciliación antes de cualquier reintento.

Permitir aprobar lotes o pagos individuales.

Implementar controles adicionales para cambios recientes de destinatario.

### 20. Registro e incorporación del colaborador

Mantener una cuenta única de ITBMO.

El colaborador deberá poder:

- Crear cuenta desde la página del programa.
- Utilizar una cuenta existente.
- Confirmar correo.
- Recuperar contraseña.
- Mostrar u ocultar contraseña.
- Completar su perfil.
- Registrar redes sociales.
- Verificar perfiles.
- Registrar medio de pago.
- Aceptar términos.
- Generar su código.
- Consultar estado de activación.

No exigir compra de itinerarios para participar.

Implementar un asistente de incorporación visual, sencillo y progresivo.

Mostrar los pasos completados y pendientes.

Permitir guardar y continuar posteriormente.

Vincular prospectos existentes de Outreach con cuentas ITBMO mediante un mecanismo seguro y verificable.

No duplicar identidades.

### 21. Perfil y verificación del colaborador

Gestionar únicamente información necesaria.

Contemplar:

- Nombre visible.
- Nombre legal.
- Correo.
- País.
- Idioma.
- Zona horaria.
- Redes sociales.
- Sitio web.
- Temática.
- Mercados.
- Idiomas de audiencia.
- Medio de pago.
- Información contractual.
- Información fiscal legalmente requerida.

Preservar la validación de Instagram previamente definida.

Preparar verificación de YouTube, TikTok, Facebook, blogs y otras plataformas.

Investigar OAuth y mecanismos oficiales de verificación.

Solicitar únicamente permisos necesarios.

Distinguir perfiles declarados, verificados, pendientes y rechazados.

No solicitar contraseñas de redes sociales.

Proteger datos sensibles.

Notificar cambios de información de pago.

### 22. Códigos y convenios

Preservar la capacidad de que el colaborador genere su código.

Validar:

- Unicidad.
- Formato.
- Longitud.
- Caracteres.
- Palabras reservadas.
- Posibles suplantaciones.
- Vigencia.
- Estado.

Gestionar estados:

- Generado.
- Pendiente de configuración.
- Pendiente de aceptación.
- Activo.
- Pausado.
- Suspendido.
- Vencido.
- Cancelado.

No habilitar descuentos antes de completar la activación.

Permitir convenios versionados con:

- Descuento.
- Comisión.
- Base de cálculo.
- Moneda.
- Fechas.
- Reglas de elegibilidad.
- Período de espera.
- Liquidaciones.
- Devoluciones.
- Condiciones especiales.
- Aprobaciones.
- Evidencia de aceptación.

Guardar una instantánea de las condiciones aplicables a cada venta.

No modificar retroactivamente comisiones históricas.

### 23. Activación y notificaciones

Cuando el colaborador genere su código:

- Crear tarea administrativa.
- Notificar por correo a ambos administradores.
- Incluir enlace directo al convenio.
- Registrar evento en el centro de notificaciones.
- Informar al colaborador que está pendiente.
- Evitar duplicados.
- Permitir reintentos.

El administrador deberá configurar las condiciones, revisar rentabilidad y aprobar el convenio.

Cuando corresponda, solicitar aceptación del colaborador.

Activar el código conforme a las reglas aprobadas.

Sincronizar automáticamente con checkout y ERP.

Enviar confirmación en el idioma del colaborador.

Incluir descuento, comisión, base de cálculo, condiciones, código, enlace y recursos disponibles.

### 24. Motor de descubrimiento multiplataforma

Transformar Outreach en un motor integral de descubrimiento de creadores.

No limitarlo a YouTube.

Preparar conectores independientes para:

- YouTube.
- Instagram.
- TikTok.
- Facebook.
- Buscadores.
- Blogs.
- Sitios web.
- Newsletters.
- Directorios autorizados.
- Pinterest.
- Threads.
- Twitch.
- Otras plataformas pertinentes.

Priorizar YouTube, Instagram, TikTok y búsqueda web.

Implementar las fuentes que sean técnicamente viables, legalmente autorizadas y económicamente razonables.

No presentar conectores preparados como integraciones operativas.

Cada conector deberá informar:

- Estado.
- Permisos.
- Credenciales.
- Cobertura.
- Capacidades.
- Limitaciones.
- Cuotas.
- Consumo.
- Costos.
- Última sincronización.
- Errores.
- Próxima ejecución.
- Condiciones de uso.
- Requisitos pendientes.

### 25. Integración con YouTube

Preservar y mejorar la integración existente.

Utilizar YouTube Data API.

Investigar y habilitar búsquedas autorizadas por:

- Palabras clave.
- Idioma.
- Temática.
- Canal.
- Destino.
- Nicho.
- Fecha de publicación.
- Relevancia.
- Popularidad.
- Otros filtros disponibles.

Obtener información pública permitida de canales y videos.

Utilizar métricas reales cuando estén disponibles.

No interpretar automáticamente el país de disponibilidad de un video como país de residencia del creador.

No inferir composición de audiencia sin evidencia.

Controlar cuotas y costos.

Optimizar consultas.

Evitar repetir búsquedas innecesarias.

Respetar las políticas de conservación, tratamiento, combinación y uso de datos de YouTube, incluyendo las restricciones aplicables al análisis mediante IA.

### 26. Integración con Instagram y Meta

Investigar las APIs oficiales vigentes.

Evaluar:

- Instagram Business Discovery.
- Hashtag Search.
- Instagram Creator Marketplace.
- Meta Graph API.
- Conexión voluntaria de cuentas profesionales.
- OAuth.
- Webhooks.
- Mensajería autorizada.
- Insights disponibles con consentimiento.
- Páginas públicas de Facebook.

Verificar:

- Tipo de cuenta requerida.
- Permisos.
- App Review.
- Business Verification.
- Límites.
- Cobertura.
- Requisitos comerciales.
- Restricciones de almacenamiento y análisis.
- Disponibilidad desde Costa Rica.

No asumir que Instagram permite búsqueda masiva de todos los usuarios.

No utilizar herramientas de investigación académica para fines comerciales cuando no estén autorizadas.

Preparar alternativas asistidas mediante enlaces, perfiles indexados, importaciones permitidas y revisión humana.

No realizar scraping prohibido.

No utilizar automatizaciones que simulen usuarios para evadir restricciones.

### 27. Integración con TikTok

Investigar TikTok One y Creator Marketplace.

Evaluar:

- Descubrimiento de creadores.
- Búsqueda por temática.
- Filtros.
- Países.
- Idiomas.
- Métricas.
- Audiencias.
- Invitaciones.
- Listas de prospectos.
- APIs para socios comerciales.
- Login Kit.
- Display API con consentimiento.
- Integraciones autorizadas.

Verificar la elegibilidad de ITBMO desde Costa Rica.

Investigar el proceso de aprobación comercial y acceso a APIs.

No utilizar TikTok Research API para Outreach comercial, dado que su documentación excluye usuarios comerciales.

No asumir que el acceso a TikTok One implica automáticamente acceso a todas sus APIs.

No comprometer pagos, campañas patrocinadas ni contrataciones externas sin autorización.

Cuando no exista acceso automatizado, implementar un flujo asistido que permita incorporar perfiles identificados legítimamente y analizarlos con la evidencia disponible.

### 28. Descubrimiento mediante búsqueda web

Investigar APIs de búsqueda web y servicios autorizados.

Permitir localizar:

- Blogs de viajes.
- Creadores independientes.
- Sitios personales.
- Newsletters.
- Canales.
- Perfiles sociales indexados.
- Comunidades.
- Guías de destinos.
- Contenido especializado.

Priorizar fuentes públicas pertinentes.

Registrar URL, fecha y evidencia.

No utilizar resultados de búsqueda como sustituto de una verificación de identidad.

No inventar correos electrónicos.

No recopilar datos personales innecesarios.

No eludir condiciones de uso de buscadores o redes sociales.

Evaluar costos antes de contratar APIs adicionales.

### 29. Proveedores especializados de descubrimiento

Investigar alternativas como Modash, HypeAuditor, CreatorIQ y Upfluence.

Evaluar:

- Cobertura de Instagram, TikTok y YouTube.
- Calidad de datos.
- Acceso API.
- Precios.
- Volúmenes.
- Actualización.
- Derechos de uso.
- Restricciones de análisis mediante IA.
- Elegibilidad comercial.
- Retorno económico esperado.

Preparar arquitectura para incorporar un proveedor especializado si posteriormente resulta conveniente.

No contratarlo durante esta etapa sin autorización.

Priorizar APIs oficiales y alternativas de bajo costo.

### 30. Búsqueda autónoma y asistida

Implementar dos modalidades.

Modalidad autónoma:

- El administrador define objetivos comerciales.
- La IA propone mercados, nichos y términos de búsqueda.
- El sistema programa búsquedas.
- Consulta fuentes autorizadas.
- Consolida resultados.
- Elimina duplicados.
- Investiga perfiles.
- Evalúa afinidad.
- Prioriza prospectos.
- Prepara acciones.
- Presenta resultados.

Modalidad asistida:

- El administrador describe qué tipo de creador busca.
- La IA transforma la solicitud en criterios.
- Presenta los criterios antes de ejecutar.
- Consulta fuentes disponibles.
- Devuelve resultados organizados.
- Permite refinar la búsqueda.

Ejemplo:

Buscar creadores de contenido en español, inglés y alemán especializados en viajes independientes a Japón, con contenido reciente y afinidad con planificación de itinerarios.

La IA deberá generar términos pertinentes en los idiomas correspondientes.

No prometer cobertura completa de plataformas que tengan restricciones.

### 31. Estrategia inteligente de búsqueda

Permitir configurar:

- Mercados prioritarios.
- Idiomas.
- Destinos.
- Nichos.
- Plataformas.
- Tamaños de audiencia.
- Frecuencia.
- Presupuesto.
- Cuotas.
- Objetivos de prospectos.
- Criterios de exclusión.
- Calidad mínima de evidencia.
- Límites diarios.
- Horarios.
- Estado.

Contemplar nichos como:

- Viajes independientes.
- Viajes familiares.
- Viajes económicos.
- Viajes premium.
- Viajes de aventura.
- Viajes en pareja.
- Viajes en solitario.
- Road trips.
- Viajes multidestino.
- Planificación de vacaciones.
- Guías de ciudades.
- Destinos específicos.
- Nómadas digitales.

No limitar la búsqueda a grandes influencers.

Priorizar también nano y microcreadores cuando exista alta afinidad comercial.

### 32. Consolidación de identidades

Crear un expediente único por persona o entidad creadora.

Permitir vincular múltiples perfiles sociales.

Utilizar señales verificables como:

- Identificadores de plataforma.
- URLs.
- Sitios web.
- Enlaces cruzados.
- Correos profesionales autorizados.
- Nombres comerciales.
- Confirmaciones del creador.

La IA podrá sugerir posibles coincidencias.

No fusionar automáticamente registros ambiguos.

Permitir revisión, fusión y separación trazable.

No sumar seguidores de diferentes plataformas como audiencia única.

Evitar contactar varias veces a la misma persona.

Conservar el historial de procedencia de cada perfil.

### 33. Expediente 360 del creador

Consolidar:

- Identidad.
- Perfiles sociales.
- Fuentes.
- Evidencia.
- Idiomas.
- Mercados.
- Temáticas.
- Métricas.
- Contenido relevante.
- Evaluaciones.
- Nivel de confianza.
- Comunicaciones.
- Traducciones.
- Negociaciones.
- Tareas.
- Campañas.
- Convenios.
- Códigos.
- Ventas.
- Comisiones.
- Pagos.
- Rentabilidad.
- Documentos.
- Incidencias.
- Historial.

Mostrar cuándo se obtuvo cada dato.

Diferenciar información declarada, verificada, estimada y desconocida.

Permitir acceder al registro de origen.

### 34. ITBMO Intelligence Engine

Desarrollar una infraestructura centralizada de inteligencia empresarial.

No crear asistentes desconectados para cada módulo.

Compartir:

- Gestión de proveedores.
- Selección de modelos.
- Prompts versionados.
- Herramientas autorizadas.
- Permisos.
- Presupuestos.
- Cuotas.
- Auditoría.
- Registro de consumo.
- Validación de respuestas.
- Gestión de errores.
- Seguridad.
- Evaluaciones de calidad.
- Trazabilidad.

Cada módulo deberá tener capacidades especializadas y acceso limitado a sus datos.

No permitir que un asistente externo consulte información administrativa confidencial.

Preservar la independencia funcional de generación de itinerarios e Info Chat.

No modificar su funcionamiento actual sin necesidad justificada y pruebas de regresión.

### 35. Recuperación del motor de IA existente

Revisar particularmente creator-outreach-ai.js y sus dependencias.

La revisión preliminar identificó:

- GPT-4.1 mini.
- OpenAI Responses API.
- Evaluación de afinidad.
- Generación de borradores.
- Límite de salida de 650 tokens.
- Clave API específica.
- Límite mensual de tokens.
- Reserva previa de consumo.
- Conciliación de tokens reportados.
- Validación de JSON.
- Permisos.
- Instrucciones contra invención de datos.

Preservar las funcionalidades existentes.

Verificar su funcionamiento real.

Mejorar la gestión de reservas de consumo ante errores.

Evitar reservas permanentes cuando una operación falla.

Implementar límites de costo monetario además de límites de tokens.

No mantener permanentemente un único modelo escrito directamente en el código.

### 36. Selección inteligente de modelos

Utilizar el modelo más económico que cumpla los requisitos de calidad.

No utilizar IA cuando una regla determinística sea suficiente.

Separar:

- Procesos sin IA.
- Clasificación sencilla.
- Traducción.
- Extracción.
- Evaluación de perfiles.
- Generación de mensajes.
- Análisis de respuestas.
- Negociaciones complejas.
- Análisis estratégico.

Permitir configurar modelos por funcionalidad.

Evaluar calidad, latencia y costo.

Implementar caché cuando sea legal, seguro y pertinente.

Evitar analizar repetidamente información que no ha cambiado.

Permitir reanálisis cuando exista evidencia nueva.

No entrenar modelos propios ni contratar servicios adicionales sin autorización.

### 37. Evaluación inteligente de prospectos

Preservar los criterios actuales de afinidad temática, audiencia, calidad del contenido y posibilidad de integración.

Ampliar el modelo a una evaluación configurable sobre 100 puntos.

Propuesta inicial:

- Afinidad con viajes independientes: 25%.
- Calidad y participación de audiencia: 20%.
- Potencial de conversión: 20%.
- Calidad del contenido: 15%.
- Mercados e idiomas estratégicos: 10%.
- Reputación y confiabilidad comercial: 10%.

No utilizar métricas o datos de plataformas para construir puntuaciones derivadas cuando sus condiciones lo prohíban.

En esos casos, utilizar evidencia permitida, información proporcionada voluntariamente y resultados propios de ITBMO.

Mostrar:

- Puntuación.
- Justificación.
- Evidencia.
- Datos faltantes.
- Nivel de confianza.
- Fecha.
- Recomendación.
- Siguiente acción.

No confundir información desconocida con una evaluación negativa.

No inventar estadísticas.

No inferir atributos personales sensibles.

No utilizar únicamente una puntuación de IA para rechazar o suspender colaboradores.

Permitir revisión administrativa.

### 38. Priorización comercial inteligente

La IA deberá ayudar a identificar:

- Prospectos de alta afinidad.
- Creadores con alto potencial.
- Oportunidades por mercado.
- Oportunidades por idioma.
- Nichos con baja cobertura.
- Prospectos que requieren investigación adicional.
- Contactos pendientes.
- Negociaciones prioritarias.
- Colaboradores con potencial de crecimiento.
- Colaboradores que requieren apoyo.

Considerar los resultados reales de ITBMO.

No utilizar exclusivamente el tamaño de audiencia.

Diferenciar recomendaciones sustentadas en datos de hipótesis comerciales.

No presentar predicciones como resultados garantizados.

### 39. CRM de Outreach

Transformar Outreach en un CRM especializado.

Preservar prospectos, campañas, actividades, comunicaciones, IA, duplicados, conversiones y finanzas existentes.

Implementar estados configurables:

- Identificado.
- En investigación.
- Pendiente de evaluación.
- Calificado.
- Pendiente de contacto.
- Contactado.
- Respondió.
- Interesado.
- En negociación.
- Invitado.
- Registrado.
- Pendiente de convenio.
- Activado.
- No interesado.
- No elegible.
- En pausa.
- No contactar.

Permitir vistas Kanban, tabla, lista priorizada y expediente individual.

Mantener historial de cambios.

Permitir tareas, responsables, fechas, notas y recordatorios.

No duplicar colaboradores al convertir prospectos.

### 40. Centro de comunicaciones inteligente

Integrar Brevo y las capacidades existentes.

Gestionar:

- Borradores.
- Plantillas.
- Idiomas.
- Personalización.
- Aprobaciones.
- Envíos.
- Entregas.
- Rebotes.
- Respuestas.
- Traducciones.
- Solicitudes de baja.
- Exclusiones.
- Seguimientos.
- Historial.

La IA deberá preparar mensajes personalizados utilizando evidencia real del creador.

No inventar referencias a publicaciones.

No prometer ganancias.

No ofrecer condiciones no autorizadas.

Mantener comunicaciones humanas, profesionales y coherentes con la marca.

Investigar requisitos legales de contacto comercial por jurisdicción.

Distinguir correos transaccionales de comunicaciones promocionales.

No iniciar campañas masivas sin autorización.

### 41. Análisis inteligente de respuestas

Cuando se reciba una respuesta, el sistema deberá:

- Identificar al prospecto.
- Vincular la conversación.
- Detectar idioma.
- Conservar mensaje original.
- Traducir al español.
- Clasificar intención.
- Identificar preguntas.
- Identificar objeciones.
- Detectar interés.
- Identificar propuestas económicas.
- Preparar respuesta.
- Recomendar siguiente acción.
- Actualizar tareas.
- Detener seguimientos cuando corresponda.

No aceptar condiciones comerciales automáticamente.

No enviar respuestas que impliquen compromisos económicos sin aprobación.

Permitir editar los borradores antes del envío.

### 42. Negociación inteligente

Incorporar un asistente de negociación conectado al simulador de rentabilidad.

Permitir analizar:

- Comisión solicitada.
- Descuento solicitado.
- Pago fijo solicitado.
- Volumen potencial.
- Resultados históricos.
- Afinidad.
- Riesgos.
- Rentabilidad.
- Alternativas.

Preparar contrapropuestas en el idioma del creador.

Explicar al administrador las implicaciones económicas en español.

No inventar resultados comparables cuando no exista suficiente historial.

No aprobar convenios automáticamente.

### 43. Automatización de seguimientos

Permitir configurar secuencias de seguimiento.

Incluir:

- Intervalos.
- Horarios.
- Zona horaria.
- Canal.
- Idioma.
- Plantilla.
- Número máximo de intentos.
- Condiciones de interrupción.
- Presupuesto.
- Estado.

Detener secuencias ante:

- Respuesta.
- Rechazo.
- Solicitud de no contacto.
- Rebote definitivo.
- Incidencia.
- Pausa administrativa.

No enviar mensajes repetidos.

Respetar límites de plataformas.

No automatizar mensajes directos mediante mecanismos no autorizados.

### 44. Centro de automatización

Implementar un centro administrativo que permita configurar cada proceso como:

- Manual.
- Asistido.
- Automático con aprobación.
- Automático.
- Deshabilitado.

Configuración inicial recomendada:

Automatizar, dentro de límites autorizados:

- Búsquedas.
- Consolidación de resultados.
- Detección de duplicados.
- Investigación.
- Evaluación.
- Priorización.
- Preparación de mensajes.
- Traducciones.
- Análisis de respuestas.
- Creación de tareas.
- Preparación de liquidaciones.
- Conciliaciones.
- Reportes.
- Alertas.

Requerir aprobación para:

- Primeros contactos, inicialmente.
- Campañas comerciales.
- Negociaciones.
- Convenios.
- Cambios económicos.
- Excepciones.
- Envío de dinero.
- Suspensiones sensibles.

Permitir automatizar progresivamente comunicaciones de bajo riesgo únicamente bajo políticas previamente aprobadas.

Incluir un interruptor general de emergencia.

Permitir pausar, cancelar y reanudar tareas.

Mostrar actividad y resultados de las automatizaciones.

### 45. Orquestación técnica de tareas

Diseñar procesos programados y orientados a eventos.

Investigar las capacidades existentes de:

- Vercel Cron.
- Supabase Cron.
- Supabase Queues.
- Edge Functions.
- Webhooks.
- Funciones de servidor.
- Procesamiento asíncrono.

Seleccionar la arquitectura más adecuada considerando planes actuales, costos y límites.

No depender de que el administrador mantenga abierta una página.

Implementar:

- Cola persistente.
- Estados.
- Prioridades.
- Reintentos controlados.
- Backoff.
- Bloqueos de concurrencia.
- Idempotencia.
- Límites de ejecución.
- Cancelación.
- Recuperación.
- Registro de errores.
- Alertas.
- Gestión de tareas fallidas.

Evitar ejecuciones duplicadas.

No utilizar automatizaciones que excedan cuotas o generen costos no autorizados.

### 46. Aprendizaje comercial continuo

Utilizar resultados propios de ITBMO para mejorar recomendaciones.

Analizar:

- Prospectos identificados.
- Contactos.
- Respuestas.
- Activaciones.
- Ventas.
- Conversiones.
- Devoluciones.
- Comisiones.
- Costos.
- Rentabilidad.
- Mercados.
- Canales.
- Mensajes.
- Campañas.

Identificar patrones cuando exista suficiente evidencia.

Distinguir correlación de causalidad.

No extraer conclusiones definitivas de muestras pequeñas.

Permitir comparar períodos y cohortes.

Versionar criterios de evaluación.

Medir si las recomendaciones inteligentes mejoran realmente los resultados.

No modificar automáticamente políticas comerciales.

### 47. Control de consumo y costos de IA

Integrar con el Centro de Control de Servicios y Costos del ERP.

Recuperar la propuesta inicial de USD 25 mensuales para IA de Outreach.

Mantenerla como presupuesto configurable sujeto a aprobación.

Registrar:

- Proveedor.
- Modelo.
- Funcionalidad.
- Módulo.
- Campaña.
- Prospecto cuando corresponda.
- Tokens de entrada.
- Tokens de salida.
- Consumo adicional.
- Costo estimado.
- Costo confirmado.
- Fecha.
- Resultado.

Diferenciar consumo de:

- Generación de itinerarios.
- Info Chat.
- Outreach.
- Traducciones.
- Contabilidad.
- Inteligencia comercial.
- Asistencia a colaboradores.
- Otras funcionalidades.

Implementar alertas al 50%, 75%, 90% y 100%.

Bloquear nuevas operaciones que excedan el presupuesto aprobado.

Permitir que las funciones determinísticas continúen operando.

Calcular el costo de captar un colaborador.

Evitar duplicar estimaciones, facturas y pagos.

### 48. Factor WOW administrativo

Rediseñar completamente la experiencia administrativa.

El sistema deberá sentirse como un centro de operaciones comerciales inteligente.

Mantener:

- Cristal y transparencias moderadas.
- Degradados azules y cian.
- Coral #F17C4A.
- Iconografía Lucide.
- Gráficos interactivos.
- Microanimaciones funcionales.
- Excelente tipografía.
- Navegación modular.
- Experiencia móvil.
- Acciones rápidas.
- Ayudas contextuales.
- Estados vacíos útiles.
- Búsqueda global.
- Filtros.
- Accesibilidad.

Evitar pantallas saturadas de campos y botones.

Utilizar divulgación progresiva.

Mostrar primero lo importante.

Permitir profundizar hasta el detalle.

Incluir opciones de cancelar, regresar, pausar y deshacer cuando corresponda.

Mantener toda la administración en español.

### 49. Dashboard administrativo inteligente

Desarrollar una pantalla principal que responda:

- ¿Qué está sucediendo?
- ¿Qué oportunidades tenemos?
- ¿Qué requiere atención?
- ¿Qué recomienda el sistema?
- ¿Cuánto estamos vendiendo?
- ¿Cuánto estamos ganando?
- ¿Cuánto debemos pagar?
- ¿Qué debemos hacer hoy?

Mostrar:

- Prospectos nuevos.
- Prospectos de alta afinidad.
- Descubrimiento por plataforma.
- Contactos.
- Respuestas.
- Negociaciones.
- Convenios pendientes.
- Colaboradores activos.
- Colaboradores con ventas.
- Colaboradores inactivos.
- Ventas.
- Conversión.
- Ingreso comercial.
- Comisiones.
- Contribución económica.
- Costos de captación.
- Liquidaciones.
- Incidencias.
- Presupuesto de IA.
- Estado de automatizaciones.

Incluir embudo comercial, tendencias, mapa de mercados y comparaciones.

Permitir filtros y navegación hacia los registros originales.

No mostrar cifras ficticias en producción.

### 50. Centro de oportunidades inteligentes

Incorporar un centro de recomendaciones accionables.

Ejemplos:

- Nuevos prospectos con alta afinidad.
- Creadores que requieren contacto.
- Respuestas pendientes.
- Negociaciones que requieren decisión.
- Mercados con potencial.
- Campañas con baja conversión.
- Colaboradores que requieren apoyo.
- Convenios con baja rentabilidad.
- Liquidaciones preparadas.
- Incidencias.
- Integraciones con errores.
- Oportunidades de optimización de costos.

Cada recomendación deberá incluir:

- Motivo.
- Evidencia.
- Impacto estimado.
- Prioridad.
- Nivel de confianza.
- Acción recomendada.
- Enlace directo.
- Estado.

Permitir aprobar, descartar, posponer o solicitar mayor análisis.

No utilizar recomendaciones genéricas sin sustento.

### 51. Navegación administrativa

Organizar el sistema en módulos claros:

- Inicio.
- Inteligencia comercial.
- Descubrimiento.
- CRM.
- Campañas.
- Colaboradores.
- Convenios.
- Atribución.
- Comisiones.
- Liquidaciones.
- Rentabilidad.
- Recursos promocionales.
- Comunicaciones.
- Automatizaciones.
- Integraciones.
- Configuración.

Agrupar funcionalidades relacionadas para evitar saturar la navegación.

Integrar acceso desde el Planner para los administradores autorizados.

Permitir navegación entre Partner Center y Business Center sin iniciar sesión nuevamente.

No mostrar módulos administrativos a usuarios normales.

### 52. Directorio y expediente administrativo

Perfeccionar el directorio existente.

Incluir:

- Nombre.
- Código.
- País.
- Idioma.
- Redes.
- Estado.
- Afinidad.
- Convenio.
- Descuento.
- Comisión.
- Ventas.
- Conversión.
- Ingresos.
- Comisiones.
- Rentabilidad.
- Saldo.
- Último pago.
- Última actividad.
- Alertas.

Permitir búsquedas, filtros, ordenamientos, paginación y exportaciones.

Incorporar vistas de tabla y tarjetas cuando aporten valor.

Permitir abrir el expediente 360.

No cargar todos los registros simultáneamente si afecta el rendimiento.

### 53. Factor WOW del portal externo

Transformar el portal del colaborador en una herramienta profesional de crecimiento.

El colaborador deberá percibir que ITBMO le proporciona:

- Una oportunidad comercial.
- Transparencia.
- Recursos.
- Información útil.
- Asistencia.
- Facilidad de promoción.
- Control sobre sus ingresos.
- Confianza en las liquidaciones.

Mantener la identidad gráfica premium de ITBMO.

Diseñar una experiencia visualmente atractiva, moderna y móvil.

No saturar la interfaz con información administrativa.

Toda la experiencia deberá estar disponible en los seis idiomas.

### 54. Dashboard del colaborador

Mostrar:

- Comisiones acumuladas.
- Comisiones estimadas.
- Comisiones pendientes.
- Comisiones en espera.
- Comisiones disponibles.
- Comisiones en procesamiento.
- Comisiones pagadas.
- Ajustes.
- Próxima liquidación estimada.
- Visitas.
- Registros atribuidos.
- Ventas.
- Itinerarios generados.
- Conversión.
- Comisión promedio.
- Evolución histórica.
- Código.
- Enlace.
- Acciones pendientes.

Explicar claramente cada estado.

Permitir seleccionar períodos.

Incluir gráficos interactivos.

Mostrar información real.

No garantizar ingresos futuros.

### 55. Navegación del colaborador

Organizar el portal externo en:

- Inicio.
- Mis códigos y enlaces.
- Rendimiento.
- Mis ingresos.
- Mis pagos.
- Estudio de contenido.
- Kit promocional.
- Aprende y crece.
- Asistente inteligente.
- Mi convenio.
- Mi perfil.
- Ayuda.

Simplificar la navegación móvil.

Mantener el selector de idioma coherente con la web de ITBMO.

No mostrar opciones administrativas.

### 56. Enlaces personalizados y códigos QR

Preservar los enlaces existentes.

Permitir generar enlaces identificables para:

- Instagram.
- Historias.
- Reels.
- TikTok.
- YouTube.
- Facebook.
- Blogs.
- Newsletters.
- Otras campañas.

Permitir:

- Nombrar enlaces.
- Seleccionar destino.
- Seleccionar idioma.
- Incorporar código.
- Generar QR.
- Copiar.
- Compartir.
- Consultar rendimiento.

No crear códigos promocionales adicionales cuando un identificador de campaña sea suficiente.

Evitar redirecciones abiertas.

Mantener atribución durante la navegación y checkout conforme a las reglas aprobadas.

### 57. Motor de atribución

Auditar y perfeccionar el motor existente.

Gestionar:

- Primer contacto.
- Último contacto significativo.
- Código manual.
- Enlace.
- UTM.
- Campaña.
- Canal.
- Sesión.
- Usuario.
- Compra.
- Itinerario.

Proponer inicialmente una ventana de atribución de 30 días.

Evaluar y aprobar las reglas antes de activarlas.

Como propuesta, priorizar un código válido introducido explícitamente por el comprador sobre una atribución pasiva anterior.

Resolver:

- Conflictos entre colaboradores.
- Cambio de idioma.
- Registro posterior.
- Retorno del usuario.
- Inicio de sesión en otro dispositivo.
- Promociones generales.
- Cupones gratuitos.
- Reintentos.
- Devoluciones.
- Pagos pendientes.
- Generación posterior al pago.

No atribuir dos comisiones a una misma venta.

Diferenciar atribución analítica de derecho contractual a comisión.

Respetar privacidad y consentimiento.

### 58. Motor determinístico de comisiones

Calcular comisiones en servidor.

Utilizar la política de ingreso neto comercial definida anteriormente.

Gestionar:

- Comisiones porcentuales.
- Comisiones fijas.
- Impuestos.
- Cargos.
- Ajustes.
- Devoluciones parciales.
- Devoluciones totales.
- Contracargos.
- Monedas.
- Redondeos.
- Ventas no elegibles.
- Promociones gratuitas.
- Períodos de espera.

Guardar versión del convenio y datos económicos originales.

No calcular exclusivamente en el navegador.

No utilizar valores enviados por el cliente sin validación.

Utilizar precisión monetaria apropiada.

Implementar idempotencia.

No utilizar IA para determinar importes financieros.

### 59. Estados de comisiones

Definir estados consistentes:

- Detectada.
- Estimada.
- Pendiente de confirmación.
- Confirmada.
- En conciliación.
- En período de espera.
- Elegible.
- Disponible.
- Reservada.
- En procesamiento.
- Pagada.
- Revertida.
- En disputa.
- En revisión.

Definir transiciones permitidas.

Mantener consistencia entre checkout, portal, administración y ERP.

No presentar comisiones estimadas como disponibles.

Registrar ajustes sin borrar el historial original.

### 60. Devoluciones, contracargos y fraude

Integrar eventos de proveedores de pago.

Gestionar:

- Devoluciones.
- Contracargos.
- Cancelaciones.
- Compras duplicadas.
- Autorreferidos.
- Abuso de códigos.
- Manipulación de atribución.
- Tráfico automatizado.
- Patrones anómalos.

Aplicar reglas contractuales determinísticas.

Cuando una comisión ya haya sido pagada, registrar el ajuste correspondiente según el convenio.

No realizar cobros automáticos al colaborador sin autorización.

Utilizar IA para identificar señales y explicar anomalías, no para imponer sanciones automáticamente.

Mantener revisión humana y trazabilidad.

### 61. Rendimiento del colaborador

Permitir consultar resultados por:

- Período.
- Código.
- Enlace.
- Canal.
- Campaña.
- Mercado cuando corresponda.

Mostrar:

- Visitas.
- Visitas únicas cuando sea posible.
- Registros.
- Inicios del Planner.
- Inicios de checkout.
- Compras.
- Itinerarios generados.
- Conversión.
- Comisiones.
- Ajustes.
- Pagos.
- Tendencias.

Definir denominadores de conversión.

Diferenciar datos observados y estimaciones.

Permitir exportar PDF, Excel y CSV cuando corresponda.

No revelar información personal de compradores.

### 62. Estudio de contenido del colaborador

Desarrollar un espacio que facilite preparar contenido promocional.

Permitir generar:

- Ideas de publicaciones.
- Guiones.
- Copys.
- Llamadas a la acción.
- Descripciones.
- Textos para historias.
- Textos para reels.
- Guiones de YouTube.
- Propuestas de contenido para TikTok.
- Newsletters.
- Calendarios de contenido.

Adaptar al idioma, plataforma y audiencia.

Incorporar automáticamente el código y enlace correctos.

Utilizar información real de ITBMO.

No presentar ITBMO como agencia de viajes, operador turístico o intermediario de reservas.

No prometer resultados o ganancias garantizadas.

No publicar automáticamente en redes sociales.

### 63. Kit promocional

Desarrollar una biblioteca centralizada con:

- Logos.
- Manual de marca.
- Versiones transparentes.
- Fotografías autorizadas.
- Reels.
- Videos.
- Tutoriales.
- Historias.
- Banners.
- Imágenes.
- Textos.
- Llamadas a la acción.
- Ejemplos.
- Códigos QR.
- Guías.
- Preguntas frecuentes.

Aprovechar los recursos ya desarrollados.

Mantener los seis idiomas.

Permitir descargar recursos individuales y paquetes.

Implementar versiones, categorías, filtros y búsqueda.

Verificar licencias de música, fotografías y videos.

No distribuir materiales sin derechos suficientes.

### 64. Asistente inteligente de crecimiento

Incorporar un asistente externo que ayude al colaborador a mejorar su rendimiento.

Permitir consultas como:

- ¿Qué tipo de contenido podría publicar esta semana?
- ¿Cuál de mis enlaces está funcionando mejor?
- ¿Qué campañas generan más conversiones?
- ¿Cómo puedo explicar ITBMO?
- ¿Cómo se calcula mi comisión?
- ¿Cuánto tengo disponible?
- ¿Cuándo es mi próxima liquidación?
- ¿Qué recursos promocionales puedo utilizar?
- ¿Cómo puedo mejorar mis resultados?

Utilizar únicamente información autorizada del colaborador.

Presentar recomendaciones sustentadas en sus resultados.

Distinguir hipótesis de conclusiones.

No revelar datos internos de ITBMO ni de otros colaboradores.

No prometer ingresos.

Configurar límites de consumo por colaborador y funcionalidad.

Evaluar costos antes de habilitar acceso generalizado.

### 65. Centro de aprendizaje

Incluir guías sobre:

- Funcionamiento de ITBMO.
- Planner.
- Workspaces.
- Info Chat.
- Generación de itinerarios.
- Códigos.
- Enlaces.
- Atribución.
- Comisiones.
- Liquidaciones.
- Creación de contenido.
- Publicidad responsable.
- Uso de recursos.

Aprovechar los tutoriales existentes.

Mantener el formato gráfico aprobado.

Localizar todos los contenidos.

Incluir preguntas frecuentes y soporte.

### 66. Página pública del programa

Perfeccionar la página pública de colaboradores.

Explicar:

- Qué es ITBMO.
- Cómo funciona el programa.
- Beneficios.
- Descuento para la audiencia.
- Comisión.
- Base de cálculo.
- Incorporación.
- Códigos.
- Enlaces.
- Pagos.
- Recursos.
- Condiciones.
- Ayuda.

Incluir llamadas a la acción claras para crear cuenta e iniciar sesión.

No exigir compras.

No prometer ingresos garantizados.

Mantener diferenciada la página de operadores turísticos y proveedores.

Mantener la identidad tecnológica de ITBMO.

Conservar la comunicación comercial aprobada y la mención discreta de IA donde corresponda.

### 67. Campañas comerciales

Preservar y ampliar las campañas existentes.

Gestionar:

- Captación.
- Activación.
- Lanzamiento.
- Destinos.
- Temporadas.
- Mercados.
- Idiomas.
- Reactivación.
- Contenido.

Incluir:

- Objetivo.
- Presupuesto.
- Fechas.
- Responsable.
- Prospectos.
- Colaboradores.
- Recursos.
- Enlaces.
- Costos.
- Resultados.
- Rentabilidad.
- Estado.

Permitir borrador, activa, pausada y cerrada.

Mantener separadas las campañas gratuitas existentes.

No modificar Manychat ni cupones activos sin autorización.

### 68. Conversión de prospectos

Automatizar la transición desde Outreach.

Cuando exista interés:

- Preparar invitación personalizada.
- Generar enlace seguro.
- Permitir crear cuenta o utilizar una existente.
- Verificar identidad.
- Vincular prospecto.
- Conservar historial.
- Crear tareas.
- Registrar conversión.
- Iniciar incorporación.

No activar automáticamente convenios sin completar requisitos.

No duplicar perfiles.

Permitir corregir asociaciones incorrectas de manera trazable.

### 69. Desarrollo y fidelización

Identificar colaboradores:

- De alto rendimiento.
- De alto potencial.
- Con baja conversión.
- Sin actividad.
- Con oportunidades de crecimiento.
- Con necesidades de soporte.
- Con incidencias.

Proponer acciones personalizadas.

Permitir objetivos voluntarios y seguimiento de progreso.

Incorporar reconocimientos visuales cuando exista mérito real.

Evitar gamificación manipulativa.

No establecer incentivos económicos sin aprobación.

No modificar comisiones automáticamente.

### 70. Rentabilidad comercial

Integrar datos reales del ERP.

Calcular por colaborador, campaña, mercado y período:

- Ingresos comerciales.
- Descuentos.
- Impuestos.
- Cargos.
- Base neta comercial.
- Comisiones.
- Costos de generación.
- Costos de captación.
- Costos de Outreach.
- Costos de IA.
- Costos promocionales.
- Costos de liquidación.
- Contribución económica.
- Margen.
- Costo de adquisición.
- Retorno sobre inversión.

Diferenciar ingresos comerciales de ingresos contables reconocidos.

No confundir contribución con utilidad neta.

Documentar criterios de distribución de costos compartidos.

No duplicar costos.

### 71. Integración con ITBMO Business Center

Sincronizar automáticamente:

- Ventas.
- Descuentos.
- Impuestos.
- Cargos.
- Comisiones.
- Provisiones.
- Cuentas por pagar.
- Ajustes.
- Reversiones.
- Liquidaciones.
- Pagos.
- Retenciones.
- Costos.
- Documentos.
- Rentabilidad.

El ERP deberá mantener los registros contables correspondientes.

Partner Center deberá utilizar la información comercial y operativa de la misma fuente.

No registrar dos veces un gasto o una obligación.

Diferenciar claramente:

- Comisiones que ITBMO recibe de Viator, GetYourGuide y otros afiliados.
- Comisiones que ITBMO paga a sus propios colaboradores.

Mantener conciliación completa.

### 72. Tratamiento fiscal y contractual

Investigar exhaustivamente la normativa aplicable desde Costa Rica.

Considerar:

- Deducibilidad.
- Documentación.
- Facturas.
- Documentos equivalentes.
- Pagos nacionales.
- Pagos internacionales.
- Retenciones.
- Remesas al exterior.
- Fuente de renta.
- IVA.
- Convenios tributarios.
- Obligaciones informativas.
- Diferencias cambiarias.
- Identificación de beneficiarios.

No asumir que todas las comisiones internacionales están exentas.

No asumir que un pago es deducible únicamente por haberse efectuado.

Integrar con el motor tributario del ERP.

Mantener la estrategia de gastos reales previamente definida, sin eliminar la posibilidad de deducción única cuando legalmente corresponda.

Preparar términos del programa en los seis idiomas.

Incluir base de cálculo, atribución, pagos, devoluciones, privacidad, publicidad, suspensión y terminación.

Solicitar validación profesional donde corresponda.

### 73. Privacidad y cumplimiento de plataformas

Investigar:

- Condiciones de APIs.
- Derechos de uso de datos.
- Conservación.
- Eliminación.
- Consentimiento.
- Comunicaciones comerciales.
- Protección de datos.
- Divulgación publicitaria.
- Requisitos de creadores.
- Restricciones de análisis mediante IA.
- Transferencias internacionales.

Registrar fuente y autorización de cada categoría de datos.

No utilizar datos públicos como autorización automática para cualquier tratamiento.

No realizar scraping prohibido.

No evadir límites.

No recopilar información sensible innecesaria.

Permitir atender solicitudes de acceso, corrección y eliminación conforme a la normativa aplicable.

### 74. GA4 y GTM

Integrar eventos consistentes:

- Visita atribuida.
- Registro.
- Inicio del Planner.
- Inicio de checkout.
- Aplicación de código.
- Compra.
- Generación.
- Activación.
- Interacción con recursos cuando corresponda.

Evitar duplicados.

No utilizar GA4 como fuente financiera de comisiones.

Utilizar transacciones confirmadas en servidor.

No enviar información personal, bancaria o fiscal a herramientas de analítica.

Permitir conciliación entre analítica y ventas reales.

### 75. Centro de notificaciones

Integrar el centro transversal del ERP.

Notificar a ambos administradores eventos críticos:

- Nuevo colaborador.
- Código generado.
- Convenio pendiente.
- Respuesta comercial.
- Negociación.
- Cambio de destinatario.
- Liquidación preparada.
- Pago fallido.
- Devolución.
- Contracargo.
- Incidencia de atribución.
- Margen negativo.
- Fallo de integración.
- Presupuesto de IA.
- Automatización detenida.

Incluir enlaces directos.

Permitir agrupar eventos de menor importancia en resúmenes.

Notificar al colaborador en su idioma:

- Registro.
- Activación.
- Cambios de convenio.
- Liquidaciones.
- Pagos.
- Ajustes.
- Incidencias.
- Recursos.
- Acciones pendientes.

Evitar duplicados y exceso de notificaciones.

### 76. Asistente inteligente administrativo

Incorporar un asistente integrado que permita consultas en español.

Ejemplos:

- ¿Qué creadores deberíamos contactar esta semana?
- ¿Qué mercados presentan oportunidades?
- ¿Qué colaboradores generan mayor contribución?
- ¿Qué campañas convierten mejor?
- ¿Cuánto cuesta captar un colaborador?
- ¿Qué convenios debemos revisar?
- ¿Cuánto debemos pagar este mes?
- ¿Qué liquidaciones presentan problemas?
- ¿Qué prospectos tienen mayor afinidad?
- ¿Qué automatizaciones están fallando?
- ¿Cómo podemos optimizar el presupuesto de IA?

Mostrar evidencia y registros de origen.

No inventar datos.

Permitir generar borradores de acciones.

No ejecutar decisiones económicas ni comunicaciones sensibles sin los controles correspondientes.

### 77. Inteligencia integrada en otros módulos

Utilizar ITBMO Intelligence Engine donde aporte valor:

- Outreach: descubrimiento y captación.
- Colaboradores: crecimiento y soporte.
- Marketing: campañas y contenido.
- Contabilidad: extracción y clasificación.
- Tributación: investigación y alertas.
- Finanzas: interpretación y proyecciones.
- Tesorería: liquidez.
- Servicios tecnológicos: optimización.
- Dirección: recomendaciones estratégicas.

Mantener cálculos, comisiones, impuestos, asientos, pagos y conciliaciones bajo reglas determinísticas.

No utilizar IA como sustituto de validaciones legales, contables o fiscales.

No duplicar asistentes ya desarrollados.

### 78. Seguridad

Verificar:

- Autenticación.
- Roles.
- Permisos.
- RLS.
- RPC.
- Sesiones.
- APIs.
- Webhooks.
- Secretos.
- Validación de entradas.
- Rate limiting.
- Idempotencia.
- Auditoría.
- Acceso horizontal.
- Acceso a documentos.
- Protección de datos de pago.
- Cambios sensibles.
- Separación de ambientes.

Mantener acceso de ambos administradores.

Cada colaborador únicamente deberá acceder a su información.

No depender de ocultar elementos visuales.

No exponer datos internos mediante APIs.

Proteger las herramientas de IA contra instrucciones maliciosas contenidas en perfiles, publicaciones, documentos o comunicaciones externas.

No permitir que contenido externo controle herramientas o ejecute acciones.

### 79. Centro de integraciones

Mostrar el estado real de:

- Supabase.
- Vercel.
- PayPal.
- Merchant of Record.
- Brevo.
- YouTube.
- Instagram.
- Meta.
- TikTok.
- Buscadores.
- Manychat.
- OpenAI.
- GA4.
- GTM.
- ERP.
- Otros servicios.

Distinguir:

- Preparada.
- Pendiente de credenciales.
- Pendiente de aprobación.
- Conectada.
- Probada.
- Operativa.
- Parcialmente operativa.
- No disponible.
- Con errores.
- Deshabilitada.

Mostrar costos, cuotas, errores y última sincronización.

Integrar con el Centro de Control de Servicios y Costos.

No declarar operativa una integración únicamente porque exista código.

### 80. Pruebas integrales

Realizar pruebas unitarias, integración, seguridad, regresión y extremo a extremo.

Incluir como mínimo:

- Registro.
- Confirmación.
- Inicio de sesión.
- Recuperación.
- Perfiles.
- Verificación.
- Generación de código.
- Duplicados.
- Notificaciones.
- Convenios.
- Aceptación.
- Activación.
- Descuentos.
- Atribución.
- Conflictos.
- Comisiones netas.
- Impuestos.
- Cargos.
- Redondeos.
- Monedas.
- PayPal Sandbox.
- MoR Sandbox cuando esté disponible.
- Reintentos.
- Devoluciones.
- Contracargos.
- Ajustes.
- Períodos de espera.
- Liquidaciones.
- PayPal Payouts Sandbox.
- Pagos fallidos.
- Conciliación.
- Asientos.
- Acceso no autorizado.
- Aislamiento entre colaboradores.
- Descubrimiento.
- Cuotas.
- APIs.
- Duplicados multiplataforma.
- Evaluación inteligente.
- Datos faltantes.
- Traducciones.
- Borradores.
- Respuestas.
- Automatizaciones.
- Cancelaciones.
- Presupuestos.
- Fallos de IA.
- Campañas.
- Conversión.
- Recursos.
- Exportaciones.
- Seis idiomas externos.
- Administración en español.
- Experiencia móvil.
- Rendimiento.
- Escalabilidad.

Probar que una venta no genera dos comisiones.

Probar que un pago no se ejecuta dos veces.

Probar que editar convenios no altera ventas históricas.

Probar que impuestos y cargos no se deducen dos veces.

Probar que los resultados del ERP y portal coinciden.

Probar que las tareas automatizadas se recuperan de interrupciones.

Probar que la IA no puede ejecutar acciones fuera de sus permisos.

### 81. Evaluaciones específicas de IA

Construir casos de prueba para:

- Afinidad.
- Datos insuficientes.
- Duplicados.
- Traducciones.
- Clasificación.
- Mensajes.
- Respuestas.
- Negociaciones.
- Recomendaciones.
- Alucinaciones.
- Instrucciones maliciosas.
- Datos sensibles.
- Costos.
- Calidad.
- Latencia.
- Presupuestos.

Comparar modelos mediante casos representativos.

Medir precisión y utilidad.

No considerar suficiente que la respuesta tenga formato JSON válido.

Verificar que las recomendaciones estén sustentadas.

Mantener casos de regresión versionados.

### 82. Secuencia de implementación

Bloque A: auditoría, respaldo, inventario y arquitectura.

Bloque B: configuración comercial, base neta de comisiones y motor determinístico.

Bloque C: rediseño UX de administración y portal externo.

Bloque D: identidad, perfiles, códigos y convenios.

Bloque E: atribución, ventas, comisiones y rentabilidad.

Bloque F: infraestructura centralizada de inteligencia.

Bloque G: descubrimiento multiplataforma.

Bloque H: CRM, comunicaciones, negociación y automatizaciones.

Bloque I: estudio de contenido, kit promocional y asistencia al colaborador.

Bloque J: liquidaciones, PayPal Payouts, conciliación e integración con ERP.

Bloque K: analítica, notificaciones, internacionalización y optimización.

Bloque L: seguridad, pruebas, documentación y validación integral.

Priorizar integridad financiera y comercial.

No bloquear todo el desarrollo por credenciales externas pendientes.

Preparar adaptadores y pruebas simuladas cuando una integración todavía no pueda activarse.

### 83. Documentación persistente

Mantener en GitHub:

- Plan Maestro.
- Arquitectura.
- Inventario.
- Modelo de datos.
- Reglas comerciales.
- Reglas de comisiones.
- Atribución.
- Convenios.
- Liquidaciones.
- Integraciones.
- Fuentes.
- Requisitos legales.
- Automatizaciones.
- Prompts.
- Evaluaciones de IA.
- Presupuestos.
- Seguridad.
- Migraciones.
- Pruebas.
- Decisiones.
- Riesgos.
- Bloqueos.
- Pendientes.
- Manual administrativo.
- Manual del colaborador.
- Criterios de aceptación.
- Próximos pasos.

No incluir secretos.

Garantizar continuidad entre chats y sesiones de Work.

### 84. Fuentes iniciales de investigación

Utilizar documentación oficial actualizada y verificar las condiciones vigentes.

YouTube:

https://developers.google.com/youtube/data

https://developers.google.com/youtube/data/reference/rest/v3/search/list

https://developers.google.com/youtube/data/determine_quota_cost

Meta:

https://developers.facebook.com/

https://developers.facebook.com/docs/graph-api/overview/rate-limiting/

TikTok:

https://ads.tiktok.com/

https://developers.tiktok.com/

https://developers.tiktok.com/docs/en/research-api-faq/

PayPal:

https://developer.paypal.com/payouts/

https://www.paypal.com/cr/business/make-payments

Alternativas de pago:

https://www.payoneer.com/

https://wise.com/business/

https://trolley.com/

https://tipalti.com/

Referencias comerciales:

https://www.hubspot.com/partners/affiliates

https://legal.hubspot.com/affiliate-program-agreement

https://partnerresources.viator.com/creator/

https://partner.getyourguide.support/

https://impact.com/

https://partnerstack.com/

https://www.rewardful.com/

https://www.modash.io/

Ampliar la investigación según las necesidades reales del desarrollo.

Documentar fecha de consulta, restricciones y conclusiones.

### 85. Entregables

Al completar cada bloque, informar:

- Funcionalidades preservadas.
- Funcionalidades implementadas.
- Funcionalidades mejoradas.
- Integraciones verificadas.
- Automatizaciones operativas.
- Nivel real de automatización.
- Pruebas.
- Resultados.
- Costos.
- Limitaciones.
- Decisiones.
- Credenciales pendientes.
- Aprobaciones pendientes.
- Validaciones legales.
- Commits.
- Migraciones.
- Despliegues.
- Enlace de Preview.

Entregar una matriz final de cumplimiento.

Incluir evidencia visual de ambos portales.

Las capturas deberán ser limpias, premium y sin cursor visible cuando corresponda.

No utilizar datos ficticios como resultados reales.

### 86. Experiencia final esperada de los administradores

Los administradores deberán ingresar y encontrar un sistema que:

- Descubre oportunidades.
- Investiga creadores.
- Consolida perfiles.
- Evalúa afinidad.
- Prioriza prospectos.
- Prepara comunicaciones.
- Analiza respuestas.
- Recomienda negociaciones.
- Gestiona tareas.
- Activa convenios autorizados.
- Controla resultados.
- Calcula comisiones.
- Prepara liquidaciones.
- Concilia pagos.
- Alimenta el ERP.
- Identifica riesgos.
- Recomienda mejoras.

La administración deberá funcionar principalmente mediante gestión por excepción.

No deberemos utilizar Excel ni herramientas paralelas para gestionar el programa.

Toda la experiencia administrativa deberá estar en español.

### 87. Experiencia final esperada de los colaboradores

El colaborador deberá poder:

- Registrarse fácilmente.
- Verificar su perfil.
- Generar su código.
- Recibir activación.
- Comprender su convenio.
- Crear enlaces.
- Generar QR.
- Acceder a recursos.
- Preparar contenido.
- Recibir asistencia inteligente.
- Consultar rendimiento.
- Comprender sus comisiones.
- Consultar liquidaciones.
- Recibir pagos.
- Descargar estados de cuenta.
- Identificar oportunidades de crecimiento.

Todo deberá funcionar en su idioma.

La experiencia deberá ser intuitiva, transparente, profesional y visualmente extraordinaria.

### 88. Instrucción final de ejecución

Estudia exhaustivamente este documento y todo el contexto del proyecto ITBMO.

Integra este Plan Maestro con el desarrollo existente de internacionalización y con ITBMO Business Center.

Verifica primero los accesos necesarios.

Audita las versiones más recientes.

Preserva todas las funcionalidades existentes.

Investiga a profundidad las posibilidades reales de integración con YouTube, Instagram, TikTok, Facebook, buscadores y demás fuentes autorizadas.

Recupera y amplía toda la inteligencia originalmente definida para Outreach.

Implementa una arquitectura centralizada, automatizada, escalable y económicamente eficiente.

No te limites a diseñar interfaces.

Procede con la implementación progresiva en Preview.

Solicita accesos únicamente cuando sean necesarios.

Documenta los bloqueos y continúa con las tareas independientes.

No contrates servicios adicionales sin autorización.

No ejecutes pagos reales ni campañas masivas sin autorización.

No promuevas ninguna modificación a Main sin autorización expresa.

El resultado debe tener un verdadero factor WOW, tanto para los administradores como para los colaboradores, y convertirse en una ventaja competitiva estratégica para ITBMO.