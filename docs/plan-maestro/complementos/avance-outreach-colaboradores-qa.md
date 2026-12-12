# Prueba integrada de Outreach y Colaboradores

Ejecutada en Supabase QA, proyecto `gpfoqnnznncqisunmrlc`, sobre los flujos disponibles en Preview.

- El administrador registra un prospecto, activa una campaña y registra una invitación sintética.
- El colaborador se inscribe con un perfil verificado de prueba. Su código se crea inactivo. El reintento devuelve el mismo código.
- El administrador vincula el expediente al colaborador, asigna la campaña y publica el convenio de prueba. El código se activa con un 20 % de descuento y una comisión del 30 % sobre la base neta. Se rechaza el vínculo duplicado y el intento de consultar prospectos desde la cuenta compradora.
- Una venta sintética de USD 9.59 queda atribuida a la campaña y al colaborador. Tras incorporar la evidencia fiscal y el movimiento sintético de PayPal, la base neta es USD 6.95 y la comisión es USD 2.09. El resumen del portal, el informe de campaña y el desglose contable coinciden. La cuenta compradora carece de acceso al resumen del colaborador.
- Se verifica el bloqueo por devolución parcial y la reversión por devolución íntegra. La transacción de prueba termina con rollback.

Reproducir en QA con `tests/outreach-creator-sale-qa.sql`. La prueba invoca las funciones de negocio de la base de datos y simula la captura del proveedor. Pendiente de aceptación con sesión autenticada en navegador y captura desde una cuenta compradora de PayPal Sandbox. Las rutas `/outreach` y `/creator-portal.html` respondieron HTTP 200 en Preview.
