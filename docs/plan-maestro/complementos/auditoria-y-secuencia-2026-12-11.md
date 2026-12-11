# Business Center + Partner Center + Intelligence Engine · expediente de auditoría e implementación
**Fecha:** 11 diciembre 2026 (Costa Rica). **Entorno:** Preview/QA exclusivamente.  
**Documentos raíz:** [BC01–42](business-center-2026-12-11.md), [PC01–88, texto íntegro](partner-center-intelligence-2026-12-11.md), [Plan Maestro](../plan-maestro.md). Esta ampliación no borra ni reemplaza fases, pruebas o decisiones históricas.

## 1. Línea base comprobada y respaldo

| Evidencia | Resultado |
|---|---|
| GitHub | Acceso comprobado: repositorio privado ITBMO; rama integrada `preview/creator-affiliates` = `d5d15382035c3e9acc5721f6d37345ea74f2a689` al iniciar. Árbol `bbc6ad663f63c77889717573ba36068f340e469b`. |
| Respaldo | Creada `preview/baseline-business-partner-2026-12-11` apuntando al mismo SHA. No es rama de trabajo ni se usa para operaciones. |
| Vercel | Proyecto existente `itravelbymyown-api`; despliegue de línea base `dpl_9HhC9Ufa89mcgQM3tiHgkJSAw6tc` READY, asociado al SHA anterior. |
| Main | `550834b616fd8f69afc9e4b8bd0f86f095ba480d`; no se modificará. |
| Supabase | Dos proyectos separados y saludables en el inventario: producción y QA (`itbmo-campaigns-qa`, ref `gpfoqnnznncqisunmrlc`). Inspección exclusivamente de esquema y agregados de QA, sin datos personales. 83 tablas en public, 66 entradas de migración; las tablas de dominios contable/comercial inspeccionadas tienen RLS habilitada. 2 miembros contables y 2 membresías de entidad; no equivale a aceptación autenticada de ambos usuarios. |
| Comercio | Consulta RPC read-only en QA: precio regular y base 1199 centavos; cero pagos y cero comisiones, sin asumir lo mismo para producción. |
| Pruebas | 65/65 en la línea base local; resultado de regresión de internacionalización anterior: 312/312 superficies, 48/48 Workspace, 216 CTAs y 72 enlaces legales. No repetir generación de itinerarios en cada bloque si no se toca ese dominio. |

### Comparación de ramas, no merge ciego
Diferencias respecto a la rama integrada:

| Rama | Commits exclusivos / atrás | Hallazgo |
|---|---:|---|
| preview/accounting | 10 / 140 | 24 archivos propios; todos existen en integrada, 13 idénticos y 11 distintos: módulos contable/fiscal/PayPal, pago/plataforma, HTML/CSS/JS contable, docs, pruebas y Vercel. Los documentos y migraciones posteriores en integrada prueban evolución, pero resta comparar semánticamente los 11 archivos; no sobreescribir con la versión vieja. |
| preview/baseline-plan-maestro-2026-11-30 | 0 / 120 | Ancestro de integrada. |
| preview/paddle-compliance-qa | 0 / 138 | Ancestro; preservar código y fixtures, no activar Paddle. |
| preview/campaigns | 6 / 141 | 7 archivos propios, todos existentes en integrada; 4 idénticos (incluye motor de campaña), 3 distintos (platform JS, planner HTML/JS). Proteger esta rama y cotejar comportamiento antes de cualquier promoción. |
| preview/site-evolution-2026-11-16 | 0 / 171 | Ancestro. |
| main | 0 / 137 | Ancestro, no tocar. |

La rama integrada se mantiene como única rama de desarrollo: ya concentra internacionalización, portal, contabilidad, fiscalidad, Outreach y pruebas; además las funciones de autorización QA están restringidas expresamente al ambiente y, en algunos casos, a esa rama. Cambiar rama requiere revisar configuración de aislamiento antes de habilitar APIs.

### Historial de esquema: cautela
64 archivos SQL versionados, 66 entradas QA. Diferencia por coincidencia exacta de nombre/versión: 9 archivos no tienen identificador exacto en QA y 11 entradas QA no tienen archivo exacto. Hay pares de nombre/fecha distintos en fundación, Instagram, oferta, comisiones/payout/portal/enrollment y sandbox Paddle. Además QA tiene `20261210134703_itbmo_qa_trip_context_cache` y `20261210140321_itbmo_qa_partner_and_social_config_schema`. Cotejar definiciones y objetos reales con pg_catalog antes de migrar; no ejecutar archivos antiguos solo por falta de ID. No se modificó ninguna tabla ni empresa real.

## 2. Inventario funcional y aceptación
Estados: **T** código + pruebas anteriores revisadas; **Q** existencia verificada en QA (sin implicar prueba real); **P** parcial, **N** pendiente, **B** bloqueo necesario. No se declara operativo un conector por existir código. La aceptación autenticada integral queda pendiente, se realiza módulo por módulo. No se hicieron cobros/envíos/llamadas pagadas en esta entrega.

| Dominio | Evidencia/estado de línea base | Brecha y próximos requisitos |
|---|---|---|
| Identidad y roles (BC32, PC20–23,78) | T/Q: sesión, RPC admin, portal externo, registro y dos membresías, gates QA. | Probar ambas sesiones y aislamiento, verificación de perfil, convenio versionado, URL parametrizada, cambio de destino y trazabilidad. |
| Comercio (BC09, PC09–13,57–60) | T/Q: precios 11.99 QA, promociones, códigos y snapshots anteriores; cupones existentes preservados. | **Crítico:** pg_get_functiondef de snapshot y trigger PayPal muestra cálculo porcentual sobre `new.final_amount`/venta, no sobre neto de impuestos y cargos; si no se aportan cargos, no hay estado de estimación separado. No migrar hasta definir y ensayar snapshot v2, eventos definitivos y protección de saldo. Atribución contractual versión y reembolsos. |
| Comisiones/liquidaciones (BC27, PC15–19,58–60) | T/Q: tablas creator_commissions, payouts, recorded_payments, balance, reserva y adaptador sandbox. | Conciliación de cargos, estados v2, ledger ajustes y reversiones, evitar pagar provisionales; propuesta mensual, USD25 / 30 días no aprobada; adapters futuros no activos. |
| Contabilidad núcleo (BC08) | T/Q: entidad, 2 monedas, 40 cuentas, reglas, apertura, diario/líneas, períodos, mayor, CxC/CxP, reportes internos, históricas, patrimonio, FX. | Activos/depreciación/provisiones, flujo formal, exportaciones PDF/XLSX, cierre anual/rectificaciones, pruebas reales con fixtures descartables. No duplicar registros. |
| Gastos y documentos (BC11–12,31) | T/Q: bucket privado y archivo, validación formatos, extracción/parsing y post gastos, pagos/reversión; banco agrupado. | OCR/API/correo/recurrencia, identificación y clasificación reglas trazables, uso comercial, criterios IVA/renta por separado, misiones, dedup cruzado, optimización legal. |
| Fiscal (BC13–22,24,41) | T/Q: perfil, hojas de trabajo IVA/renta, estimaciones y acuses/pagos, CRC/FX, no espejo verificado. | **Prioritario:** fuentes oficiales vigentes, formulario 150 y 101 exactos OVi, RUT, casillas, mapa y versión; salario+lucrativa, simular 25% bloqueado, calendario, créditos/anticipos/saldos/rectificaciones. Necesitará OVi supervisado cuando mapear casillas; no pedir acceso aún. |
| Factura electrónica (BC23) | P: cola y ventas, configuración/rastro documental. | Determinar solución oficial de emisión vs OVi; XML/firma/respuesta y credenciales cuando corresponda; no emisión real. |
| Tesorería (BC25) | T/Q: importación PayPal, CSV banco, transferencias/FX, conciliación y cobros/pagos. | APIs bancarias autorizadas, saldo disponible, reservas, proyección, liquidaciones y automatización. |
| Afiliados (BC27) | T/Q: ingestión Impact preparada, conciliación cobros PayPal, links atribuidos verificados. | Conector/vigencia por programa; conciliar estados y liquidaciones, no doble ingreso. |
| Outreach (PC24–46,67–69) | T/Q: prospects, perfiles, merge, afinidad, actividad, campaña, approvals, conversions, margin, dispatch/inbound. Motor YouTube y Brevo preparados; tokens de IA reservados y conciliados. | Prueba real de cada conector con permisos; descubrimiento Meta/TikTok/web según políticas; orquestación, no scraping, no contacto automático, idioma e inteligencia, reintentos y reservas recuperables. |
| Intelligence Engine (BC30, PC34–38,47,76–81) | P: `creator-outreach-ai.js` modelo GPT-4.1 mini, Responses, JSON, presupuesto tokens; no infraestructura transversal. | Modelo por capacidad/versionado, evidencia, costos monetarios y cuotas/alertas, recuperación, evaluaciones, aislamiento, protección ante prompt injection y supervisión. $25/mes solo propuesta. |
| Servicios/integraciones (BC26,33; PC79) | P/Q: entidad con proveedores, sin prueba de facturas/consumo integral. | Registro único por proveedor y método, estado real, costos/renovación/consumo, facturas y conciliación, fallos, alertas. No contratar. |
| UX y dashboards (BC04–06; PC48–55) | P: formularios acumulados y menús antiguos. | Rediseño modular gradual sin perder DOM/acciones, visualización de indicadores reales, excepción, navegación compartida, móvil, accesibilidad, seis idiomas externos. |
| Activos, personal, planeación (BC28–29) | N/P: bases contables/reportes, sin motor completo. | Diseño y validación normativa, obligaciones futuras inactivas, presupuesto/escenarios y flujo. |
| Portal crecimiento (PC56,61–66,69) | P: código/links, saldo e historial, tutoriales existentes. | QR, atribución por link, rendimiento, kit y licencias, estudio de contenido/asistente, aprendizaje, transparencia sin datos internos. |
| Notificaciones (BC34, PC75) | P/Q: tareas y correo de activación preparado; correo itinerario real confirmado anteriormente, no implica correo de Outreach. | Centro transversal, estado, dedup, reintentos, enlace, correo crítico a los dos, validar transporte separado. |

## 3. Arquitectura única e incrementos
No crear tres sistemas separados. El Business Center muestra la fuente contable/financiera y fiscal; Partner Center y Outreach usan la fuente de ventas y entidades comerciales; Partner Studio vistas aisladas por colaborador; Intelligence Engine sirve capacidades explícitamente autorizadas, sin permisos implícitos. Identidad existente, configuración versionada, eventos por referencia única, documentos privados, reglas determinísticas en servidor/Postgres. Contabilidad y obligaciones consumen hechos reconciliados, no métricas de GA4. Cada integración tiene adaptador y sus estados; tareas en cola persistente con límites y revisión humana. Medición de automatización: denominador operaciones recurrentes técnicamente automatizables identificadas y aprobadas; numerador operaciones completadas sin digitación/revisión manual exigible; medir por flujo y período, no confundir datos de prueba con avance productivo.

| Orden | Bloques combinados | Entrega comprobable |
|---|---|---|
| 0 | BC-A + PC-A | Línea base, respaldo, catálogos de requisitos, inventario de fuentes, brechas. Completar auditorías semántica, seguridad y aceptación autenticada antes de release. |
| 1 | PC-B/E + BC-B/C | Simulador servidor v2 y navegación ERP incremental; luego snapshot permanente de convenio/versiones y ledger de comisión/liquidación; asegurar que pendientes no sean pagables y conservar legacy/histórico. |
| 2 | BC-C/D + PC-D/J | Operaciones únicas y pruebas contables, conciliación y estados; conectar comisión confirmada con obligación contable sin duplicar. Adaptador Sandbox. |
| 3 | BC-E | Biblioteca normativa con evidencias vigentes, reglas/método real, comparador 25% bloqueado, casillas 150/101, OVi, calendario, pagos y cierre. Prioridad fiscal alta; investigar y avanzar en paralelo lógico con dependencias comerciales, sin implantar reglas no verificadas. |
| 4 | BC-F/G + PC-F/G | Facturación, integraciones, servicios/IA, activos/personal y presupuesto; orquestador seguro y descubrimiento autorizado. |
| 5 | PC-C/H/I/K + BC-H | UX administración/portal, CRM/comunicaciones/crecimiento, analítica, inteligencia y notificaciones. |
| 6 | PC-L + BC-H | Seguridad, pruebas reales y simuladas identificadas, móvil, idiomas, aceptación de ambos admins, inventario final, medición de automatización y manuales. No Main sin orden expresa. |

## 4. Primer incremento (sin migración de datos)
- Nueva versión de cálculo `NET_COMMERCIAL_V2`, server-side en centavos USD, impuesto, cargos directos deduplicados por referencia, ajuste neto contractual, redondeo, estimación/confirmación/conciliación, revisión de rentabilidad; absolutamente ninguna capacidad de liquidar. No se reemplaza aún el trigger vigente: migración, evidencia de cargos y reconciliación histórica obligatorias.
- Simulador de convenios accesible únicamente por admin autenticado en QA, con costos directos, generación, variables, liquidación, volumen, devoluciones y costos fijos. No guarda ni modifica ofertas. Ejemplo del titular: 9.59 - 1.66 - .98 = 6.95; comisión 2.09, resto 4.86, contribución 4.56 con generación .30. Supuestos, no tarifa ni transacción. 
- Business Center primera navegación modular: reutiliza todos los bloques originales del ledger, preserva anclas, filtros, detalles, sesiones y controles de servidor. Inicio con entradas a módulos existentes, no indicadores inventados. No se eliminan operaciones ni se reestructura el modelo contable. Los módulos faltantes no se anuncian disponibles.
- Pruebas: 75/75 test de repositorio (65 anteriores + 10 nuevas: aritmética, dedup, estados, límites, escenarios, navegación, servidor con transporte simulado y permisos). No se usaron credenciales reales ni se aplicaron migraciones. Aceptación visual y deploy se reportan después de verificarlos.

## 5. Bloqueos y política
- Paddle rechazó ITBMO; conservar lo estructurado, deshabilitado para producción. No buscar, activar ni sustituir un MoR por iniciativa propia; el titular está buscando opciones y avisará. PayPal directo CR permanece. Tampoco se activa Payouts real.
- Gastos reales predeterminados; deducción 25% solo simulación hasta confirmar legalmente elegibilidad. No reclamar crédito IVA ni deducción por mera apariencia del documento.
- La documentación oficial vigente y cotejo con OVi son precondiciones del formulario espejo. No se marcó ninguna casilla como definitiva, ni se presentó declaración o se emitió factura real.
- Requiere aceptación técnica de sesiones, estado real de credenciales, cotejo de ramas divergentes y drift de migraciones; avanzar con simulación y fixtures independientes. No pedir credenciales por chat.

**Punto de reanudación:** migración del motor contractual v2 y estados conciliados antes de habilitar nuevos convenios bajo la política v2; mapear consumo de los saldos por portal, payout y ERP. En paralelo lógico preparar matriz normativa 150/101 y deducibilidad con fuentes primarias, sin activar reglas dudosas.

### Evidencia adicional de interfaz
Prueba aislada `tests/qa-business-center.py` en Chromium a 1440 y 390 px: ocultación inicial de ledger y admin, apertura de seis áreas, ruta heredada de pago al colaborador, retorno a Inicio, formulario de simulación con ejemplo, conversión exacta a centavos, visualización del resultado y limpieza; sin desbordamiento horizontal medido. Respuesta del servidor simulada solo para la interfaz; el contrato real del endpoint y los estados 401/403/404 se prueban en `commercial-net-api.test.mjs` con transporte simulado. No equivale a aceptación de una sesión real.

[Registro de los 130 requisitos con estados por apartado](matriz-requerimientos.json). Actualizar en cada bloque, sin convertir inventariado en implementado automáticamente.

### Evidencia de despliegue — 11 de diciembre de 2026
- Commit funcional `2b342afb672164d3e976d2066609c7c41012719d`, Vercel `dpl_6cUvhcCsnzM3NkVTdtyTfcWqMUsi`, estado READY, target Preview. URL: https://itravelbymyown-4lpnp0es0-itravelbymyowns-projects.vercel.app
- Verificación HTTP 200 del Business Center en /contabilidad, del portal /creator-portal.html?lang=es y del módulo JS de navegación. HTML contiene las nuevas funciones. No se realizó sesión administrativa real en este incremento.
- Producción sigue READY en `550834b616fd8f69afc9e4b8bd0f86f095ba480d`, despliegue `dpl_AQ19LVRLhPn9mpQm6F3itVSSSDtP`. Sin promoción.
- [Inicio de verificación de fuentes fiscales 150 y 101](fuentes-fiscales-150-101.md).

### Incremento 2 — Comisiones netas integradas
Ver [evidencia y alcance](avance-comisiones-netas-2026-12-11.md). Dos migraciones QA aplicadas y pruebas transaccionales con rollback; conciliación versionada y vista ERP conectadas. Pendiente devengo contable/ajustes/refunds parciales/aceptación de sesión real.

### Incremento 3 — Devengos y pagos conciliados
Ver [evidencia y alcance](avance-devengos-colaboradores-2026-12-11.md): asientos 5300/2110, reversión total respaldada y pago bancario íntegro de una obligación con diferencia cambiaria y match; 80 pruebas Node más QA SQL rollback y UI simulada. Pendientes asignación agrupada, ajustes parciales, contracargos, fiscalidad y pruebas reales.

### Mejora puntual — Estados financieros y libros visibles
[Acceso principal y diario formal](avance-centro-estados-2026-12-11.md). Estados y libros desde Inicio/menú, consultas automáticas de estados/balance y diario con líneas. QA sin apertura real. 81 pruebas Node y UI fixture; falta flujo clasificado, exportaciones completas y aceptación real.
