# Cierre del módulo de contabilidad de ITBMO

Actualizado el 2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

## Línea base

El [índice del Plan Maestro](plan-maestro.md) reúne los incrementos probados de catálogo, archivo/OCR, partida doble, apertura, mayor, períodos y trazabilidad de ventas, devoluciones, gastos y conciliación bancaria/PayPal. Cuentas por pagar tiene comprobantes, saldos de apertura por proveedor, vencimientos y pagos. Cuentas por cobrar se consulta al corte para 1200 y 1210. La asignación de cuentas por cobrar a terceros sigue pendiente. Las validaciones de Preview se distinguen de la aceptación administrativa y de la habilitación productiva.

## Entrega de estados internos

En [Configuración contable](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#configuracion-contable), abre **Estados financieros y movimiento de fondos** y consulta un período en su moneda. Se incluye:

- Situación financiera al corte con activos netos, pasivos, patrimonio, resultado acumulado aún en cuentas de ingresos y gastos y diferencia del balance.
- Ingresos netos de devoluciones, costos, gastos y resultado del período, excluyendo el asiento de apertura. Desglose por cuenta.
- Conciliación de fondos 1100/1110/1120: saldo previo, apertura dentro del intervalo, entradas y salidas netas por asiento y saldo al cierre. Las transferencias internas compensadas dentro de esas cuentas no inflan entradas y salidas. La clasificación formal de flujos y cambios de patrimonio se mantiene como pendiente.
- Exportación CSV del mismo resultado, con importes negativos numéricos y protección para etiquetas que podrían interpretarse como fórmulas.

Migración `20261202172131_itbmo_financial_position_results_and_funds.sql` aplicada en QA. Prueba SQL revertida con apertura, descuento/devolución, cargo de PayPal, pago a proveedor, depreciación, retiros, transferencias propias y asientos fuera de corte. El balance de situación y el control de fondos cuadraron; también se comprobó la separación por moneda y por membresía. API y panel probados con transporte y DOM simulados, incluido el CSV. Pendiente recorrer la interfaz con una sesión administrativa y cifras de aceptación. En la inspección de QA previa a las pruebas había cero asientos de apertura y los asientos simulados se revirtieron.

## Pendientes y condiciones de aceptación

| Bloque | Trabajo de desarrollo | Condición para validarlo o habilitarlo |
|---|---|---|
| Libro y operaciones | Importación histórica por CSV publicada en Preview, con revisión y mayor. [Aportes y retiros del propietario](aportes-y-retiros-del-propietario.md) publicados en Preview. Pendientes partidas por cliente/programa de afiliados, cobros aplicados al auxiliar, comisiones y sus reversiones, correcciones documentales con historial. | Corte, moneda funcional, saldos iniciales y extractos o exportaciones respaldadas. Prueba de una captura, devolución y conciliación de PayPal Sandbox. |
| Activos, ajustes y presupuesto | Registro de activos, depreciación/amortización, provisiones, tipos de cambio y evidencia, presupuesto versus real y flujo proyectado. | Inventario de activos, criterios y vidas útiles aprobados, fuente de tasas, supuestos presupuestarios y respaldo de ajustes. La base técnica se puede avanzar con pruebas. |
| Cierre y auditoría | Cierre anual, flujos por actividad, cambios de patrimonio, notas, comparativos, PDF/Excel, expediente y acceso temporal de auditoría. | Cuadrar contra el mayor de un período, revisar los ajustes y verificar que las reversiones y reaperturas sean trazables. El informe interno y una certificación profesional tienen alcances distintos. |
| Conciliación tributaria y deducciones | Auxiliares y conciliaciones de IVA y renta, obligaciones, respaldo de deducciones y reglas por período con revisión. | Cotejar actividades/régimen en RUT, residencia y lugar de consumo, evidencia de gastos y contratos. Validar los criterios antes de activar tratamientos o presentar declaraciones. |
| Facturación Hacienda/OVi | XML, firma, envío, respuesta, notas de crédito, reintentos y entrega. | Datos del emisor, sucursal y terminal, credenciales y firma en gestor de secretos. Obtener una aceptación de pruebas antes de habilitar emisión. |
| Servicios y costos | Integraciones de datos de proveedores, presupuestos y alertas, conciliación entre uso, factura y pago. | Acceso a proveedores, facturas y límites aprobados. Cualquier contratación o cambio de plan requiere autorización. |
| Promoción | Verificación integrada con sesiones administrativas, reversión y respaldo de despliegue. | Aceptación de Preview y autorización expresa para Main. |

Siguiente prioridad técnica: operaciones de cierre que puedan verificarse contra el mayor y cuentas por cobrar por tercero. Con apertura y una muestra representativa ya es posible recorrer el ciclo de aceptación contable en QA.


[Importación histórica por CSV y controles de revisión](etapa-2a-importacion-historica.md).

## Prioridad operativa

IVA por mes y renta por ejercicio al 31 de diciembre. [Hojas fiscales, fuentes, datos por cargar y validación](iva-mensual-y-renta-anual.md).

El registro de acuses y los asientos de liquidación y pago de casos conciliados en CRC están en [Declaración, liquidación y pagos tributarios](declaracion-liquidacion-y-pagos-tributarios.md). El [alcance multimoneda publicado](contabilizacion-usd-en-libro-crc.md) detalla los casos operativos y sus límites. Siguen pendientes las rectificaciones y reversiones tributarias y la integración de crédito, anticipos y saldos a favor.

[Contabilización de ventas, tarifas y gastos admitidos en el libro en CRC](contabilizacion-usd-en-libro-crc.md).
