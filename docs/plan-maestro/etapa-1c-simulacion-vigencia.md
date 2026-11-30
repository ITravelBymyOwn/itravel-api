# Etapa 1C · Simulación de vigencia
En Preview, **Contabilidad → Configuración contable → Reglas contables y fiscales → Simular vigencia por fecha**. Elige jurisdicción y tipo, e indica el código y la fecha de la operación.

La consulta devuelve la versión aprobada más reciente cuya fecha de inicio sea igual o anterior a la operación, dentro de esa entidad, jurisdicción, tipo y código. Si no existe, muestra que no hay coincidencia. Oculta el resultado anterior al cambiar los campos. Muestra criterio, fuente y motivo de revisión. Solo requiere acceso de lectura a la entidad. La aprobación previa de una versión es interna. La simulación no genera cálculos, escrituras contables ni efectos en checkout o impuestos. No se requirió migración.

## Evidencia
- Supabase QA, transacción revertida: sin versión antes de la primera vigencia, fecha exacta de cada cambio, fecha intermedia y exclusión de versiones rechazadas o en borrador.
- API simulada: consulta de solo lectura, filtros y orden, ausencia de resultados, membresía de solo lectura, acceso sin sesión, entidad ajena y fecha inválida.
- Validación sintáctica de servidor y cliente.
- Aceptación pendiente con sesión real. Registrar dos versiones aprobadas de un código de prueba con distintas fechas y consultar antes, entre y después de ellas.
