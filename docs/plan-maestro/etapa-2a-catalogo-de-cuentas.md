# Etapa 2A · Catálogo inicial
En Preview, **Contabilidad → Configuración contable → Catálogo de cuentas**. El registro para ITBMO Costa Rica incluye seis grupos y 27 cuentas de detalle. Se puede buscar por código o nombre, incluso sin tildes. Cada fila muestra la naturaleza deudora o acreedora. Las cabeceras solo agrupan.

El catálogo es una propuesta operativa inicial de solo lectura. Incluye PayPal, bancos, cuentas por cobrar y pagar, activos, patrimonio, ventas, afiliados, colaboradores, costos tecnológicos y gastos. El código identifica la cuenta dentro de una entidad. Una referencia cruzada a otra entidad no cumple la clave foránea, y las cuentas sin grupo padre válido se rechazan. Su lectura requiere sesión y membresía contable en la entidad. En Supabase se bloquea la lectura directa a roles cliente.

Se comprobó la migración en QA, las cantidades, las cuentas de naturaleza inversa, el padre inexistente y el acceso por membresía. También se validó la sintaxis de API y cliente y se probó la autorización con respuestas de Supabase simuladas. Los datos de prueba se revirtieron. La aceptación visual con las cuentas administrativas queda pendiente.

Siguiente incremento de 2A: moneda funcional, validación de un lote de apertura balanceado y preparación de importación con revisión. No se han creado saldos ni asientos, y el catálogo aún no alimenta el checkout o los impuestos.
