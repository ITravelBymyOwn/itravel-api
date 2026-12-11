# ITBMO · Plan maestro de desarrollo
Actualizado el 11 de diciembre de 2026, hora de Costa Rica. Responsable del producto: Esteban. Administración: Esteban y Laura.

## Continuidad entre chats
Este documento es el índice de decisiones, pruebas y pendientes. Antes de retomar, leerlo junto con [el diagnóstico y expediente de Etapa 0](etapa-0-diagnostico.md), [la investigación fiscal y comercial](investigacion-fiscal-mor.md), [Contabilidad](../accounting.md), el historial de la rama y las migraciones aplicadas. Para cada bloque anotar fecha, requisito, estado, cambios y migraciones, despliegue, evidencia de pruebas, errores corregidos, pruebas del usuario, bloqueos y próxima decisión. Estados: por iniciar, implementado, probado técnicamente, aceptado por el usuario, bloqueado. Una ruta HTTP disponible no acredita transacción ni integración. No registrar secretos o datos personales. Los documentos de este directorio quedan fuera de `public/`.

## Decisiones y restricciones
- Desarrollo en `preview/creator-affiliates`. Comparar cualquier rama paralela antes de integrar. Main, campaña vigente, precio y condiciones comerciales requieren autorización expresa para cambiarse. Vercel sirve el dominio público. GitHub versiona código y documentación. Supabase es la fuente operativa. Conservar Brevo, PayPal, GA4/GTM, OVi y demás integraciones con sus alcances verificados. Entornos y credenciales separados. Ningún servicio o plan de pago adicional sin autorización.
- Administración exclusivamente en español. Experiencias externas en el idioma del receptor. Diseño cristal, gradientes suaves, azul/cian y coral #F17C4A, iconos lineales tipo Lucide, microanimaciones con movimiento reducido, gráficos con alternativas accesibles, pruebas móviles y teclado. Incorporar regreso, cancelar, pausa y correcciones donde corresponda. Revertir mediante nuevos asientos cuando haya contabilización.
- Outreach centralizado en ITBMO con supervisión inicial. Sin hojas de cálculo como CRM ni registro paralelo. USD 25/mes de IA se conserva como propuesta; presupuesto y límites separados de itinerarios e Info Chat. Esteban y Laura reciben alertas críticas inmediatas. El código pendiente abre su ficha administrativa desde un enlace autenticado. La resolución es compartida.
- Escenario comercial preferente: precio global USD 11.99, 20 % de descuento, total con código USD 9.59 cuando el impuesto está incluido, 30 % de comisión sobre la base neta comercial (importe pagado menos impuestos indirectos, cargos directos de procesamiento/MoR y ajustes contractuales; sin duplicación), convenio especial hasta 40 % condicionado a margen suficiente. Mismas funcionalidades en todos los mercados. El checkout vigente conserva históricamente su cálculo anterior hasta migrar el motor v2 con control de cargos, snapshot y pruebas. No debe presentarse esa estimación como comisión liquidable bajo la política nueva. La regionalización y los experimentos reales quedan desactivados. USD 9.99, 11.99 y 12.99 son los brazos de prueba.
- Persona física costarricense como modelo inicial. 6311.0 y 7310.0 confirmadas como configuración interna; vigencia registral por cotejar. Laura es administradora y una contratación futura depende de volumen y validación laboral, CCSS, INS y fiscal. El inmueble podría pertenecer a una sociedad; identificar titular y sustento antes de deducir.
- El producto es software propio que genera un itinerario a cambio de un pago único. Los enlaces de afiliados remiten a proveedores externos. ITBMO no intermedia cobros por vuelos, hoteles, excursiones ni paquetes. Esta descripción debe coincidir con los términos, la interfaz y la evaluación de MoR.

## Ampliaciones aprobadas el 11 de diciembre de 2026
- [ITBMO Business Center · 42 apartados](complementos/business-center-2026-12-11.md).
- [Partner Center, Partner Studio e Intelligence Engine · 88 apartados íntegros](complementos/partner-center-intelligence-2026-12-11.md).
- [Auditoría, línea base y secuencia coordinada](complementos/auditoria-y-secuencia-2026-12-11.md). **Punto de reanudación obligatorio**. Las ampliaciones conservan lo anterior; en base de comisiones rige la nueva política neta. Método fiscal predeterminado gastos reales, 25 % simulación y aplicación bloqueada hasta elegibilidad confirmada.
- Paddle rechazó la solicitud; mantener adaptador preparado y no activar ningún MoR hasta que el titular indique cuál fue aprobado. No promover Main, no afectar campañas, no contratar servicios.

## Arquitectura objetivo
| Dominio | Fuente única y frontera |
|---|---|
| Identidad y autorización | Supabase Auth y tablas de perfil/sesión; extender membresías por entidad y ámbito, migrar la lista contable tras paridad de acceso. Servidor verifica autorización en cada operación. Accesos externos con vigencia, revocación y bitácora. |
| Configuración y reglas | Una configuración por entidad, entorno, moneda y jurisdicción; versiones efectivas, fuente, fecha, aprobador e historial. Una decisión tributaria revisada por alcance y período. Entornos Preview y producción independientes. |
| Operaciones, auditoría y notificaciones | Eventos con actor, entidad, correlación y datos mínimos. Persistir transición y aviso en la misma transacción; reintentos e idempotencia por evento/destinatario. Tareas con un estado canónico, concurrencia segura y envío Brevo registrado por destinatario. |
| Comercio | Mantener pagos, reserva, precio y comisión históricos. Proveedores detrás del mismo contrato de cotización, cobro, liquidación, devolución y prueba de autenticidad de notificaciones; idempotencia por proveedor y evento. Autorización explícita por mercado, entidad, proveedor y fecha para expansión. |
| Contabilidad | Doble partida con moneda original, moneda funcional, tasa y origen, cuenta, período, entidad y documento. Registros confirmados inmutables, corrección por reversión, referencia única origen/operación, conciliación del bruto, cargos y neto. Medición de uso, factura y pago se vinculan como eventos de una obligación, evitando contabilizar tres gastos. |
| Documentos | Reutilizar el bucket privado y el índice contable; huellas para deduplicación. Separar propuesta de extracción, revisión, asiento y respaldo fiscal; controles por entidad y retención. XML, acuses, archivos de cierre y documentos de personal con acceso diferenciado. |
| Gasto y métricas | Uso real por proveedor/servicio, coste estimado y conciliación con factura. Identificador por llamada y finalidad de IA. Presupuestos con 50/75/90/100 %, alertas y efecto local sobre cada carga. Analítica de rentabilidad deriva de libros y medición, no vuelve a registrar gastos. |
| Internacionalización | Catálogo central de textos, formatos y disponibilidad por idioma; ES, EN, DE, FR, PT-BR, IT. Afiliado en idioma elegido si lo soporta, EN como alternativa, preservando atribución. Algoritmos de planificación independientes de idioma. |

## Secuencia de implementación y aceptación
La Etapa 1A está implementada para Preview, con verificación técnica y aceptación real de correo pendientes de completarse según el expediente. Se agregó el [registro inicial de configuración contable de la Etapa 1B](etapa-1b-configuracion-contable.md) en Preview. La Etapa 2 está en curso. Los estados y las brechas del módulo contable se detallan en el [expediente de cierre de Contabilidad](cierre-modulo-contabilidad.md). Los componentes previos que se reutilizan constan en el diagnóstico. Primero completar cada bloque y su evidencia. La investigación de Etapa 7 comienza en Etapa 0.

| Etapa | Bloques en orden y dependencias | Criterio de aceptación |
|---|---|---|
| 0 · Diagnóstico | Contexto, repositorio, Vercel, bases y accesos, línea base y rama de respaldo, verificación técnica, investigación inicial y plan. | Evidencia versionada, brechas explícitas y delimitación del siguiente bloque; pruebas autenticadas pendientes identificadas. |
| 1 · Fundación | 1A identidad administrativa, evento de código, tarea, auditoría y notificación; 1B entidades, monedas, jurisdicciones, proveedores y documentos; 1C configuraciones, motor de reglas/tributación, automatizaciones y tareas transversales. | Dos administradores reciben un aviso por alta, ambos ven la misma resolución, reintentos sin duplicados, permisos por entidad, configuración versionada con historial. |
| 2 · Contabilidad CR | 2A catálogo, moneda funcional, saldos de apertura e importación; 2B diario, mayor, balance, cuentas por cobrar/pagar, aportes/retiros; 2C ventas, devoluciones, comisiones, afiliados, cargos y conciliación bancaria/PayPal; 2D activos, depreciación/amortización, provisiones, FX, presupuesto/flujo y fiscal. Captura documental e IA como sugerencia. | Asientos balanceados y reproducibles, histórico importado una vez, trazabilidad de cada cifra a fuente y comprobante, conciliación contable/fiscal y detección de duplicados. |
| 3 · Tributación CR | 3A RUT, actividades, CABYS, IVA, renta, tramos, salario más lucrativa y gastos reales/25 %; 3B crédito, pagos parciales, retenciones, remesas, exportación e importación digital; 3C calendario, declaraciones, pagos, municipio, CCSS, PYME y beneficios; 3D emisor, XML/llave, recepción, aceptación/rechazo, notas de crédito y entrega. | Reglas con fundamento, vigencia y revisión; casos límite reproducibles; emisión solo tras aceptación Sandbox; requisitos públicos y credenciales privadas separados. |
| 4 · Deducibilidad | 4A catálogo de gastos y criterios trazables para agua, luz, internet, celular, equipos/computadoras, mobiliario, mantenimiento, software/suscripciones, publicidad, capacitación, profesionales, comisiones, seguros y transporte; 4B domicilio propio, arrendado o societario; 4C misiones de investigación. | Sustento y proporción objetiva por gasto; misión con objetivo previo, agenda, comprobantes, fotos/video, informe y mejoras. Segregar uso familiar y personal. |
| 5 · Servicios y costos | 5A registro de OpenAI, Vercel, Supabase, Namecheap, Brevo, GitHub, PayPal, OVi, Manychat, ElevenLabs, Canva y nuevos; 5B APIs, documentos y recurrentes, planes, cuotas, renovación y alertas; 5C tokens por modelo, itinerario, Info Chat, Outreach, traducción, contabilidad y otros. | Consumo/estimación/factura/pago conciliados, límites incluso gratuitos, alertas 50/75/90/100, presupuesto y corte de Outreach independientes, proyección y optimización. |
| 6 · Cierre y auditoría | 6A corte, ajustes, depreciación, provisión y conciliación; 6B bloqueo, reapertura, reversión y cierre anual; 6C situación financiera, resultados, flujos, cambios patrimoniales, notas, libros, auxiliares, impuestos, comparativos y presupuesto vs. real; 6D PDF/Excel, expediente, hallazgos, correctivos y acceso temporal. | Estados cuadran contra mayor, períodos bloqueados, reaperturas trazables, reportes comparables y separación de controles internos de certificación profesional. |
| 7 · Internacional y MoR | 7A ficha por jurisdicción y revisión histórica; 7B aprobación escrita y coste/contrato de MoR; 7C adaptadores checkout, evidencia geográfica y control de país; 7D conciliación, refunds, liquidación, fiscal y Outreach. | Identidad legal del vendedor, impuestos y registros verificados por mercado; alta comercial controlada; captura/contracargo/conciliación probados por proveedor; MoR aprobado por escrito para producto y persona física. |
| 8 · Colaboradores | 8A paridad del portal/alta/aprobación y notificaciones; 8B convenios, niveles, atribución, devoluciones y rentabilidad; 8C materiales y pagos integrados, evaluar PayPal Payouts. | Código único, activación atómica, reservas estables, saldo e historial exactos, email por idioma, devoluciones y retiro conciliados. Simulador independiente del precio real. |
| 9 · Creator Outreach | 9A prospectos y fuentes autorizadas por país, idioma, audiencia y tema en YouTube/TikTok/Instagram/blogs y creadores especializados; 9B deduplicación, afinidad IA y CRM; 9C campañas, bandeja, borradores bilingües, seguimiento, negociación, invitación, demo gratuita y materiales; 9D conversión a colaborador, métricas, rentabilidad, presupuesto, auditoría y automatización supervisada. | Sin gestión paralela en Excel. Historial original/traducción, contactos públicos permitidos, aprobación explícita para envíos, límites por mercado y tokens, baja y seguimiento, conversión sin duplicados. |
| 10 · Internacionalización | 10A catálogo, locale y formatos; 10B web, Planner, checkout, workspaces, Info Chat, afiliados; 10C itinerarios, PDF/Excel/CSV, portal, correos, tutoriales y promoción; 10D legales, SEO, metadatos/hreflang y habilitación gradual. | Cada idioma pasa pruebas de UI, formatos, enlaces, documentos, afiliación y recuperación. Administración en español. Promoción comercial condicionada por la Etapa 7. |
| 11 · RR. HH. | 11A investigación de contratación de cónyuge y simulador; 11B expediente, contrato, funciones y salario; 11C planilla, CCSS, INS, retenciones, aguinaldo, vacaciones, prestaciones, comprobantes, asientos y auditoría. | Costo empresarial y fiscal versionado, evidencias de relación real, conciliación de planilla, privacidad y ampliación a otras personas/jurisdicciones. |
| 12 · Inteligencia y expansión | 12A márgenes por viaje/país/idioma/colaborador/canal con CAC, IA, infraestructura y afiliados; 12B presupuesto, proyección, equilibrio, precio y simulación fiscal; 12C estructuras, entidad/país, intercompañía y consolidación. | Indicadores trazables y escenarios separados de registros oficiales. Evaluaciones consideran sustancia, residencia, establecimiento permanente y doble imposición. |
| 13 · Validación | Pruebas unitarias, integración, funcionales, seguridad, permisos, checkout, contabilidad/impuestos, conciliación, duplicidad, automatizaciones, idiomas, móvil, regresión, recuperación y UX. Expediente por versión y aceptación del usuario. | Cada prueba tiene ambiente, datos, resultado y evidencia. Puntos pendientes identificados. Promoción solo con aceptación expresa. |

## Etapa 1A
Diseñar el aviso de alta de colaborador sobre la transacción existente de inscripción. Identificador de evento único por código; destinatarios asociados a las dos membresías verificadas; tarea compartida con acceso directo a su convenio y resolución al publicar. Enviar por Brevo con estado independiente por destinatario, reintentos, trazabilidad y contenido interno en español. Pruebas: alta repetida, dos administradores, usuario ajeno, fallo parcial, edición simultánea, correo y flujo de compra QA. Documentar cambios, migración y despliegue del bloque. Consultar el [expediente de la Etapa 1A y política de precios](etapa-1a-y-precios.md). La fundación multiempresa y la activación comercial son bloques posteriores.


### Etapa 1B · Segundo incremento

[Permisos por entidad, edición del nombre con historial y vínculo documental](etapa-1b-permisos-y-documentos.md).


### Etapa 1C · Primer incremento

[Registro de reglas contables y fiscales por jurisdicción, con versiones y aprobación](etapa-1c-reglas-contables-fiscales.md).


[Simulación de vigencia de reglas por fecha y jurisdicción](etapa-1c-simulacion-vigencia.md).


### Etapa 2A · Catálogo inicial

[Catálogo de cuentas por entidad en Preview](etapa-2a-catalogo-de-cuentas.md).

[Validación de saldos de apertura por CSV y moneda del lote](etapa-2a-validacion-saldos-apertura.md).

[Borradores y aprobación de saldos de apertura](etapa-2a-borradores-de-apertura.md).

[Diario de partida doble y contabilización de apertura](etapa-2a-diario-de-partida-doble.md).

[Períodos, mayor general y balance de comprobación](etapa-2a-periodos-y-reportes.md).

[Conciliación de cobros de afiliados en PayPal](etapa-2a-cobros-de-afiliados-paypal.md).

[Contabilización de ventas de itinerarios](etapa-2a-ventas-de-itinerarios.md).

[Conciliación de tarifas de PayPal por captura](etapa-2a-tarifas-paypal.md).

[Devoluciones y notas de crédito en PayPal](etapa-2a-devoluciones-paypal.md).

[Retiros de PayPal, diferencias cambiarias y trazabilidad en el mayor](etapa-2a-retiros-paypal-y-diferencias-cambiarias.md).

[Estados de cuenta, partidas pendientes y control mensual](etapa-2a-estados-bancarios-y-control-mensual.md).

[Correcciones auditadas y resolución de partidas bancarias](etapa-2a-resolucion-de-partidas-bancarias.md).

[Revisión de dominio Paddle y punto de reanudación contable](paddle-revision-de-dominio.md).

Antes de retomar la integración, consultar la ampliación privada del Plan Maestro **Estrategia global de comercialización, pagos y tributación internacional**, entregada por el titular. Complementa las etapas vigentes. Validar primero Colaboradores en ES/EN con PayPal Sandbox. Tras confirmar la aprobación y el alcance de Paddle, aplicar el [orden de reanudación de la integración](paddle-revision-de-dominio.md#orden-de-reanudación) en Preview.

[Gastos desde comprobantes, conciliación agrupada y controles previos al cierre](etapa-2a-gastos-conciliacion-y-pre-cierre.md).

[Pagos a proveedores y reversión de gastos](etapa-2a-pagos-proveedores-y-reversiones.md).

[Auxiliar de cuentas por pagar, antigüedad y control con el mayor](etapa-2a-auxiliar-cuentas-por-pagar.md).

[Saldos de apertura por proveedor y vencimientos confirmados](etapa-2a-apertura-proveedores-y-vencimientos.md).

[Control de cuentas por cobrar al corte](etapa-2a-control-cuentas-por-cobrar.md).

[Estados financieros internos y pendientes para cerrar Contabilidad](cierre-modulo-contabilidad.md).

[Importación histórica por CSV y controles de revisión](etapa-2a-importacion-historica.md).

[Prioridad operativa: IVA mensual y renta anual de ITBMO](iva-mensual-y-renta-anual.md).

[USD y CRC: tipos de cambio y conciliación fiscal en colones](monedas-usd-crc-y-tipo-de-cambio-fiscal.md).

[Acuses, liquidación y pagos tributarios en CRC](declaracion-liquidacion-y-pagos-tributarios.md).

[Contabilización de ventas, tarifas y gastos admitidos en el libro en CRC](contabilizacion-usd-en-libro-crc.md).

[Aportes y retiros bancarios del propietario](aportes-y-retiros-del-propietario.md).

[Cuentas por cobrar y cambios en el patrimonio](cuentas-por-cobrar-y-cambios-en-patrimonio.md).

[Creator Outreach · Etapa 9A](etapa-9a-creator-outreach.md).

[Etapa 10A · Catálogo de idiomas y formatos](etapa-10a-catalogo-de-idiomas.md).

[Etapa 10B · Planner y checkout bilingües](etapa-10b-planner-checkout.md).
