# Registro inicial de evidencias fiscales de Costa Rica
Consulta: 2026-12-11. Estado: investigación parcial, no constituye reglas habilitadas ni aceptación del espejo OVi.

| Fuente primaria | Hallazgo verificado | Consecuencia para el diseño |
|---|---|---|
| [Índice oficial de resoluciones Hacienda](https://www.hacienda.go.cr/docs/Nivel2ResolucionesTributarias.pdf), 26-09-2025 | Confirma objeto de las resoluciones MH-DGT-RES-0033-2025 (IVA) y MH-DGT-RES-0020-2025 (utilidades) | Obtener anexos base completos y todas las reformas; no utilizar formularios ATV en su lugar. |
| [PGR, resolución MH-DGT-RES-0020-2025](https://www.pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/S/2020-2029/2025-2029/2025/199BD/177EA7.HTML) | Texto oficial de la resolución de utilidades | Cotejar anexo persona física y modificaciones. |
| [La Gaceta 48, 11-03-2026, MH-DGT-RES-0002-2026](https://www.imprentanacional.go.cr/gaceta/?date=11%2F03%2F2026), art. 1/2 | Modifica transitorio II de IVA: tabla de proporcionalidad provisional requiere llenado manual hasta implementación y comunicación de automatización por Hacienda; vigencia desde publicación. | Parametrizar modo de captura transitorio; verificar si OVi y Hacienda ya cambiaron ese estado. |
| [Alcance 154, Gaceta 220, 19-11-2026, pp. 132–133](https://www.imprentanacional.go.cr/pub/2026/11/19/ALCA154_19_11_2026.pdf#page=133) | Reforma añade sección V al formulario 150 relativa al profesional que elaboró la declaración, cuando corresponda; confirmación sí/no, identificación, nombre, colegio y carné; condicional en caso afirmativo. | No atribuir credenciales al ERP ni a IA; metadatos privados; conservar versión y evidencia. |
| [Gaceta 221, 20-11-2026, p. 10](https://www.imprentanacional.go.cr/pub/2026/11/20/COMP_20_11_2026.pdf#page=10) | Reforma anexos de MH-DGT-RES-0020-2025 para incorporar identificación profesional cuando haya elaborado la declaración. | Obtener sección exacta y vigencia; no extrapolar automáticamente el número/identificador del IVA a renta. |
| [PGR, texto relacionado con IVA](https://www.pgrweb.go.cr/DOCS/NORMAS/1/VIGENTE/S/2020-2029/2025-2029/2025/19D71/17C443.HTML) | Documenta el problema histórico de septiembre 2025 con compras sin ventas y créditos trasladados a gastos. | Probar mes sin ventas con compras y crédito fiscal admisible; no implementar medidas transitorias históricas como solución vigente. |

## Condiciones de activación
- Obtener anexos oficiales íntegros y versiones temporales aplicables; comprobar las cláusulas de vigencia de noviembre y cualquier reforma posterior.
- Validar RUT y cotejar pantalla real OVi para ambos formularios, incluidos identificadores si se muestran, orden, formato, dependencias, cálculos y reglas de copia. No inventar casillas.
- Matriz de trazabilidad por casilla y pruebas reproducibles con datos sintéticos.
- Revisar fuentes oficiales/criterio profesional para deducibilidad, crédito fiscal, método real, elegibilidad del 25%, condición salarial, tramos y pagos parciales.
- Aprobación de reglas críticas y control de versiones. No se han presentado declaraciones ni activado nuevas reglas.
