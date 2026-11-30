# Etapa 2A · Validación de saldos de apertura

## Acceso

En Preview, entra en **Contabilidad → Configuración contable → Validar saldos de apertura**. Selecciona entidad, fecha y moneda del lote. Descarga el ejemplo para probar con las cuentas 1100 y 3100 del catálogo inicial de Costa Rica.

## Reglas del lote

- CSV de hasta 64 KB desde la interfaz, con hasta 250 filas de datos. Cabecera `codigo,debe,haber`. Admite coma como separador y punto decimal, o punto y coma con coma o punto decimal. Los importes se escriben sin separador de miles.
- Cada código debe pertenecer a una cuenta de detalle de la entidad elegida. Una fila por cuenta, con importe positivo en un solo lado y hasta dos decimales.
- El lote necesita al menos dos cuentas válidas, ninguna observación y totales iguales en debe y haber. El cálculo se realiza en centavos enteros y devuelve los totales como cadenas decimales.
- La moneda se valida entre las habilitadas para la entidad. La selección tiene efecto únicamente sobre esta revisión. Los importes del archivo deben estar expresados en esa moneda.
- El administrador necesita sesión válida y membresía contable en la entidad. La API consulta el catálogo y las monedas de Supabase en cada validación. La validación no guarda el archivo ni crea asientos.

## Verificación del bloque

Sintaxis de servidor y cliente comprobada con Node. Se probaron lotes balanceados, CSV con coma decimal y BOM, montos altos y diferencias exactas en centavos, cuentas de agrupación o desconocidas, duplicados, importes inválidos, cabeceras inválidas y límites. Se verificó la lectura de un informe PayPal con un nombre entrecomillado que contiene una coma. En la API, con sesión y Supabase simulados, se verificaron CRC y USD, una fecha inválida, una moneda ajena a la entidad, falta de sesión, acceso cruzado e inhabilitación en producción. Las pruebas de API comprobaron que todas las consultas fueron de lectura.

Sin migraciones. Base recuperable `2bcce5ecc5ddd8943ad75908f7675eb66dd12c73`. La prueba autenticada desde el portal con una cuenta administrativa queda pendiente. Para aceptación, valida el ejemplo en Preview y luego cambia 100.00 por 99.99 en uno de los lados. Deben verse primero diferencia 0.00 y después una diferencia de 0.01 en valor absoluto.

## Siguiente incremento

Documentar y confirmar la moneda funcional y fecha de corte de ITBMO Costa Rica. Preparar borradores persistentes, aprobación y contabilización atómica con trazabilidad y bloqueo de duplicados. Si se reciben saldos en otra moneda, definir primero la fuente, fecha y evidencia del tipo de cambio. La validación de cuadre por sí sola no confirma la clasificación ni la integridad del saldo histórico.
