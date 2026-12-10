# Tutoriales localizados en Preview

La rama `preview/creator-affiliates` sirve cinco tutoriales con subtítulos y portadas por idioma. Los videos nuevos usan la composición de los tutoriales ES/EN, con duración y número de escenas adaptados a cada viaje de ejemplo.

| Idioma | Ruta de ejemplo | 01 Acceso | 02 Ruta | 03 Personalización | 04 Descargas | 05 Espacio de viaje |
| --- | --- | --- | --- | --- | --- | --- |
| Alemán | Kioto y excursión a Nara | 0:51 | 1:26 | 1:39 | 1:06 | 1:39 |
| Francés | Reykjavík en un día | 0:51 | 1:06 | 1:39 | 1:06 | 1:28 |
| Italiano | Lisboa y excursión a Sintra | 0:51 | 1:26 | 1:39 | 1:06 | 1:39 |
| Portugués de Brasil | Barcelona y excursión a Girona | 0:51 | 1:26 | 1:39 | 1:06 | 1:39 |

Las capturas del Planner y del espacio de viaje se prepararon en la interfaz real con datos de prueba locales. Se incorporaron capturas previas de Info Chat y extractos de las páginas originales de los PDF. El cursor animado se añadió durante la edición. La música conservada es «Driving Ambition», de Ahjay Stelino, bajo Mixkit Stock Music Free License.

Los PDF de muestra en alemán, italiano y portugués de Brasil se recuperaron desde Mis viajes. Las copias para la web y el tutorial 04 traducen las notas de traslado que ya estaban guardadas en inglés. Conservan rutas, horarios, orden de páginas y maquetación. Los itinerarios de la cuenta conservan sus datos originales. La corrección del generador de traslados se validó con generaciones nuevas en Preview. Las muestras de excursiones incluyen una nota específica para el retorno y se corrigieron los caracteres latinos extendidos en el extracto alemán del tutorial 04.


## Verificación funcional en Preview

- Alemán: Kyoto y Nara (20 y 21 de octubre de 2027). Generación, PDF, Excel y navegación del Workspace comprobados. Se amplió la cobertura de caracteres de las fuentes PDF.
- Francés: París (24 y 25 de octubre de 2027). Consulta al Info Chat durante la personalización, generación, recuperación desde Mis viajes, PDF, Excel y Workspace comprobados. Se corrigió la presentación de los títulos de tours con entrada, incluyendo los contextos guardados anteriormente.
- Italiano: Lisbona y Sintra (26 y 27 de octubre de 2027). Consulta al Info Chat durante la personalización, generación, PDF, Excel, descarga del comprobante de prueba y Workspace comprobados. La nota de vuelta indica solo el trayecto de Sintra a Lisbona, de 18:00 a 19:15.
- Portugués de Brasil: Barcelona y Girona (28 y 29 de octubre y 4 y 5 de noviembre de 2027). Consulta al Info Chat durante la personalización, generación y exportaciones comprobadas. La segunda generación confirmó que la ida y vuelta se identifican como tren y que el comprobante de prueba tiene importe cero.
- Se revisaron los 20 videos localizados mediante fotogramas de cada capítulo y se verificaron sus portadas, subtítulos y disponibilidad en Preview. Los formularios de construcción y personalización muestran el efecto de llenado.

### Incidencias externas pendientes

- La solicitud real de envío de los tres archivos al correo de la cuenta de pruebas, el 10 de diciembre de 2026, llegó al servidor de Preview. Brevo respondió HTTP 401 porque la IP de salida de Vercel no estaba autorizada. Pendiente validar un mecanismo de salida autorizado y la recepción del correo.
- Los registros de Preview también muestran que Supabase no encuentra las tablas de caché de contexto `trip_context_runs` e `itinerary_context_entities`. El Workspace muestra contenido por el procesamiento bajo demanda. Pendiente confirmar el proyecto de base de datos de Preview y su esquema antes de aplicar cualquier migración.
