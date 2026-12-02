# Etapa 2A · Control de cuentas por cobrar al corte

2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

En **Contabilidad → Configuración contable → Cuentas por cobrar al corte**, selecciona fecha y moneda. El resumen muestra **1200 · Cuentas por cobrar a clientes** y **1210 · Comisiones de afiliados por cobrar**. Cada cuenta separa el saldo de apertura, los débitos y créditos posteriores y el saldo neto. El detalle permite filtrar uno o ambos códigos y consultar el asiento completo. El filtro de movimientos conserva ambas cuentas en el resumen.

El reporte utiliza las líneas del diario con fecha contable igual o anterior al corte y mantiene cada moneda por separado. Los cobros registrados directamente en 1110, incluidas las ventas de itinerarios y liquidaciones de afiliados de los flujos actuales de PayPal, quedan fuera de estas cuentas. Solo figuran como aplicación a cuentas por cobrar los cobros con una línea de crédito en 1200 o 1210. El reporte es de solo lectura y requiere una membresía activa de la entidad.

## Pruebas

- Migración `20261202171620_itbmo_receivables_ledger_control.sql` aplicada en QA. Se verificó que solo el servidor pueda ejecutar el RPC.
- Prueba SQL con transacción revertida. Apertura en 1200 y 1210, cargos y abonos posteriores, selección de cortes, moneda separada, detalle del asiento, paginación y restricciones por cuenta y membresía. Se comprobó la exclusión de ventas y comisiones registradas como cobros directos en 1110.
- Sintaxis de ambos módulos, prueba del controlador con transporte simulado y prueba de la interfaz con DOM simulado. Pendiente la validación con una sesión administrativa en [Contabilidad Preview](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#configuracion-contable).

## Pendiente

Asignar partidas y saldos iniciales a clientes o programas individuales. Para el devengo de comisiones, vincular el respaldo de la liquidación con el cobro y mantener una sola contabilización del ingreso.
