# Constructor de itinerarios — primer control QA (2026-12-26)

## Alcance implementado
- El circuito de un día existente conserva la selección de paradas y el día elegido al reconstruir tarjetas por búsqueda/filtros. Las selecciones de distintos circuitos permanecen independientes durante la edición.
- Una selección explícitamente vacía no se sustituye por las paradas principales. Se mantiene editable, sin habilitar la incorporación de un circuito vacío.
- Al editar una excursión guardada, la identidad de ciudad, país y circuito se comprueba antes de restaurar los controles. Un borrador vacío nunca genera un manifest válido.
- El optimizador valida las prioridades protegidas antes de devolver una solución, incluso si todas las paradas caben.
- 57/57 pruebas Node, usando planner.js exacto de preview/astra y fixture de Salzburgo del repositorio. Tres nuevas pruebas: redraw/búsqueda, borrador vacío recuperable, locks inválidos. Sin cambios en producción, ni en el motor de catálogo.

## Diagnóstico de integración
- El circuito de Reykjanes existente ofrece ocho paradas, incluida Gunnuhver, con orden preliminar y selección canónica de IDs.
- El contrato del generador ya recibe corridorManifest y contiene instrucciones para conservar las selecciones y no reintroducir las excluidas.
- Engine corridorTimeline/corridorOptimize requiere una matriz de trayectos, ventanas por fecha, pausas, reservas confirmadas y, para recomendar omisiones con garantía, los trayectos alternativos. No hay un adaptador de datos reales conectado en este flujo del selector; el presupuesto visual solo usa rangos de visita, no asegura una ruta factible ni confirma accesibilidad.
- Próximo hito: introducir un contrato validado para proveedor de rutas y disponibilidad; conectar el resultado al planificador y verificar de forma determinística el itinerario devuelto, incluyendo retorno al origen, tiempos, reservas y selección explícita. Si datos faltantes, informar sin inventar ETA, horarios o disponibilidad. Usar fixtures sintéticos para QA y catálogo publicado para datos reales.
- Pendiente validación visual E2E en despliegue preview (incluidos seis idiomas), excursiones fuera de Islandia y selección de paradas mediante tarjetas. No promover main sin autorización.
