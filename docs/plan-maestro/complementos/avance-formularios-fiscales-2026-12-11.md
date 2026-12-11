# Correspondencia normativa y referencias contables
Base 455aa8f32f50838a40608165189cc43ffe30bd28. Preview. 
El catálogo contiene las etiquetas monetarias y de identificación extraídas de los anexos publicados, en su orden (150: 270 renglones; 101: 46). Las tablas de proporcionalidad del 150 se publicaron con ejemplos a 2%; el conjunto condicional de OVi no puede considerarse exhaustivo hasta cotejarlo en el régimen/RUT real. La sección profesional se muestra en 150 a partir de enero 2027, y en 101 a partir de ejercicio 2026 (CP-68-2026). El catálogo no inventa identificadores de OVi y no habilita traslado oficial.
Fuentes:
- MH-DGT-RES-0033-2025, anexo 1: https://www.imprentanacional.go.cr/pub/2025/09/02/ALCA113_02_09_2025.pdf#page=49
- MH-DGT-RES-0002-2026: https://www.imprentanacional.go.cr/gaceta/?date=11%2F03%2F2026
- MH-DGT-RES-0033-2026, sección V: https://www.imprentanacional.go.cr/pub/2026/11/19/ALCA154_19_11_2026.pdf#page=133
- MH-DGT-RES-0020-2025 anexo 1 (Alcance 95, Gaceta 140, 30/07/2025), copia oficial Poder Judicial, p. 115.
- CP-68-2026 (25/11/2026): https://www.hacienda.go.cr/docs/CP_68_2026.pdf
Automatización parcial:
- El API consulta, en la membresía autorizada, estados por moneda y comprobantes listos; datos agregados sin IDs personales. Referencias del mayor a patrimonio, activos, pasivos, ventas, comisiones, depreciación y costos; no suma monedas diferentes. La apertura pendiente bloquea propuestas patrimoniales.
- IVA: subtotal de ventas nacionales del checkout aceptadas y contabilizadas en CRC que concilian con tarifa 13%, sin devoluciones ni otras clasificaciones en el subconjunto, y débito contable neto desde RPC existente. IVA de comprobantes nacionales elegibles CRC como referencia, no crédito fiscal definitivo. Nota de crédito, divisa, parcialidad, proporcionalidad, importación, deducibilidad e información faltante requieren revisión; tope de 501 detecta resultados truncados y suprime totales incompletos.
- En borrador interno, el administrador puede aplicar propuestas explícitamente; no se reemplazan revisiones guardadas. Falta fuente confiable para créditos previos, pagos parciales y ajustes externos. No se confunde resultado contable con renta neta fiscal. Método de gastos reales preservado.
- No se cambian reglas de cálculo ni DB. No se registra/presenta/paga. El formulario exacto vivo y campos condicionales/precargados siguen pendientes de cotejo con sesión OVi. 
- Pruebas unitarias de catálogo, referencias, seguridad de lectura, bloqueo de moneda y devoluciones. Verificación autenticada y normativa completa pendientes.
