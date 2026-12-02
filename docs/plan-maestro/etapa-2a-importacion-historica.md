# Importación histórica de asientos

2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

En **Contabilidad → Configuración contable → Importar asientos históricos**, descarga el encabezado CSV. Usa una fila por cuenta y repite referencia, fecha, moneda y concepto para todas las líneas del mismo asiento. El archivo admite coma o punto y coma como separador y punto decimal. Deja vacío el lado de la partida que sea cero. Una cuenta sólo puede aparecer una vez por asiento.

Usa la referencia estable del libro de origen y anota dónde se conserva su respaldo. La importación es para movimientos posteriores al corte de apertura, en la misma moneda y que todavía no se hayan contabilizado. Los saldos previos pertenecen a la apertura. Revisar la conciliación con ventas, cobros y gastos integrados antes de confirmar, especialmente si el sistema de origen usa una referencia distinta para el mismo movimiento. El CPA puede respaldar el archivo y su correspondencia con los comprobantes.

- **Revisión.** Presenta las líneas, el importe y si ya existe. Valida el cuadre, las cuentas, la fecha, la moneda y el estado del período. Hasta 256 KiB, 500 líneas de archivo, 100 asientos y 25 líneas por asiento.
- **Contabilización.** Requiere edición y confirmación. El lote aplica en una sola transacción. Conserva fecha, autor, concepto y respaldo. Un reintento idéntico devuelve el asiento original incluso si cambia el orden de las líneas o la representación del importe. La misma referencia con contenido distinto bloquea la operación. Las referencias que coinciden con capturas, tarifas, devoluciones o cobros de afiliados ya contabilizados por PayPal también se bloquean.
- **Trazabilidad.** En el mayor se puede ver el asiento, la referencia y el concepto. El archivo original queda custodiado como respaldo externo; cambiar un asiento contabilizado requiere registrar un nuevo movimiento con su referencia propia.

## Verificación

- Migración `20261202173210_itbmo_historical_journal_import.sql` aplicada en QA. Tabla privada con RLS y RPC de servidor limitado por membresía.
- Prueba SQL revertida con apertura, aporte y retiro de prueba. Se verificaron vista previa sin escritura, apertura obligatoria, moneda/corte, cuentas habilitadas, descuadre, bloqueo del mes, lote indivisible, reintento, protección de referencia, permisos y reflejo en el mayor.
- Se probaron sintaxis, CSV con BOM y ambos separadores, permisos, confirmación y comportamiento del panel con DOM simulado. Queda pendiente la prueba con sesión administrativa y archivos de aceptación.

## Criterio de aceptación

Con apertura de prueba contabilizada, revisa un archivo de asientos no registrados, verifica que cuadre y confirma el lote. Repite el mismo CSV y comprueba que se identifique como ya contabilizado. Coteja con el mayor y con los estados internos del mismo mes y moneda.
