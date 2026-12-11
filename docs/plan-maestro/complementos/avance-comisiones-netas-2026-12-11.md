# Incremento 2 · Convenios, conciliación y vista contable
Entorno exclusivo Preview / Supabase QA gpfoqnnznncqisunmrlc. Main no modificado. Baseline 5512a8a141065f6149e8fedc89e8fb25b6a6a242.

## Implementación
- Nuevos convenios publicados vía RPC v2: regla versionada, 40% máximo porcentual, valores iniciales 20%/30%, revisión de margen. Conserva las reservas históricas y su lógica; snapshot de condiciones y revisión por reserva, no se cambia al editar convenio posterior.
- La venta PayPal Sandbox v2 no crea una comisión pagable hasta reconciliar captura, importe/moneda/fecha, reserva, revisión fiscal documentada y movimiento de PayPal importado (importe bruto + cargo = neto). La cola se obtiene de las fuentes existentes. La estimación bruta es límite máximo, no deuda. El administrador verifica y confirma; no hay llamada a proveedor ni pago en esta acción.
- Comisión final en el ledger único creator_commissions, evidencia consolidada, regla, revisor y retención; bloqueo de duplicados por pago/reserva, confirmación repetida idempotente. Comisión cero se resuelve en la reserva (no crea obligación).
- Reembolsos: el total revierte la comisión; el parcial deja en revisión y excluye del saldo disponible sin inventar su recálculo. Reembolso en estado de cuenta referido a captura bloquea incluso antes de actualizar el pago. Requiere ampliar ajuste, contracargos y recuperación de comisión ya pagada.
- Vista contable con estado y base/cargo/comisión/restante, sin mostrar cero como comisión confirmada durante revisión. El portal muestra pendientes y cola admin, con acción de revisión, confirmación y acceso a contabilidad. El correo de convenios se ajustó en los seis idiomas; no se envió ningún correo en QA.
- El asiento de devengo de comisión y el expediente de pagos definitivo todavía requieren implementación y validación. No se declara automatización >90%; conciliación fiscal y de cargos aún se confirma manualmente. No se activó Paddle ni se modificó su integración.

## Evidencia
- Migraciones aplicadas únicamente en QA: 20261211134423_itbmo_creator_net_reconciliation y 20261211134718_itbmo_creator_net_accounting_breakdown. Versiones de Supabase confirmadas.
- 77/77 pruebas Node, incluidas autorización, validación y contrato de API con transporte simulado. Playwright local 1440 y 390 px: navegación, simulador y cola, cálculo y confirmar con transporte simulado; no es sesión real autenticada.
- tests/creator-net-qa.sql: transacción real en Supabase QA con datos sintéticos y rollback. Prueba publicación v2, tope 40%, snapshot inmutable respecto a edición de convenio, falta fiscal, falta cargo, no devengo prematuro, autorización, conciliación de 959-166-98=695 -> 209, saldo 209, reintento, desglose contable 695/486, reembolso importado bloquea, parcial bloquea y total revierte. Todas las aserciones pasaron. Ningún pago externo. Confirmación posterior de cero perfiles fixture/ventas/comisiones/cola.
- Seguridad: anon y authenticated sin acceso directo a RPC de conciliación ni vista privada; service_role habilitado, RLS de tablas existente, vistas security_invoker, funciones invoker. Advisors: no hallazgos específicos nuevos; preexistentes 83 tablas RLS sin políticas (acceso directo denegado por diseño) y advertencia de protección de contraseñas filtradas, revisar en auditoría de seguridad sin cambiar planes.
- Faltan aceptación real de login admin y pruebas de conciliación con datos Sandbox de proveedor; no se utilizaron datos reales, ni se modificó la producción.

## Siguiente incremento
Devengo contable de comisión conciliada con asiento balanceado e idempotente, relación con pagos registrados, ajustes/reversiones y saldo pagado. Después integrar automatización de fuentes y motor tributario sin activar reglas no validadas.
