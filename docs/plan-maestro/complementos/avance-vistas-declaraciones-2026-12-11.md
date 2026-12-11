# Declaraciones: vista inicial completa
Base c705df98c0dbc6f9484deeb4535ee5254cc75068. Preview exclusivamente.

- IVA mensual (150) y renta persona física (101) consultan automáticamente su período actual cuando se abre cada pestaña, incluso desde enlace directo después de autenticar. Seleccionar otro mes/ejercicio vuelve a consultar; botón manual conservado.
- Cada vista tiene indicadores de preparación, acuse, revisión de gastos, ventas de prueba sin contabilizar; respaldo por moneda y conciliación CRC; tabla de conceptos internos editables cuando el período está soportado; resultados visibles aunque no exista borrador (pendiente, nunca se presume cero); seguimiento de presentación, liquidación y pagos abierto.
- PDF/XLSX/CSV exportan hoja interna con inputs, resultados y respaldo del diario. Los botones de copia se habilitan solo para resultados existentes, no para valores pendientes. Editar inputs invalida resultados visibles para impedir trasladar cálculos obsoletos.
- Se preservan API, cálculos, revisiones, permisos, requerimiento de respaldo y confirmaciones manuales para escritura. Ninguna lectura inicial calcula/guarda/presenta/paga. Reglas no verificadas mantienen cálculo y guardado deshabilitados.
- No constituye reproducción de casillas oficiales; sigue pendiente cotejo integral con OVi y validación tributaria. No se cambian las fuentes ni criterios fiscales.
- Pruebas Node: 8 superadas (formatos, navegación, lecturas, conceptos y estados pendientes vs cero). Fixture de navegador ampliado para carga inicial IVA/Renta y cambio de período. Ejecución visual local sigue bloqueada por falta de binario Chromium; no se utilizaron datos reales. Sin migraciones, ni cambios en Main.
