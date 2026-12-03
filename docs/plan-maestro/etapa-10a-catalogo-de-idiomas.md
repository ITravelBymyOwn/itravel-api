# Etapa 10A · Catálogo de idiomas y formatos

El catálogo en `public/assets/js/itbmo-locale.js` reconoce español de Costa Rica, inglés de EE. UU., alemán, francés, portugués de Brasil e italiano. Inglés y español son los únicos activos. Los códigos regionales se normalizan y un idioma sin publicar conserva el idioma disponible de la ruta. Los formatos compartidos incluyen fecha de calendario, número y moneda.

Inicio y precios ES/EN usan el mismo catálogo para renderizar la oferta y sus etiquetas en servidor y navegador. Se conservan la presentación en USD y los valores del motor de precios. El Planner valida el idioma y su checkout comparte el formateador de la oferta, incluido el cupón por el importe completo. Se mantienen las rutas, los enlaces canónicos y los controles de idioma ES/EN. Administración continúa en español.

Pruebas en Node: variantes regionales, idiomas inactivos o inválidos, fecha sin desplazamiento por zona horaria, número, moneda, promoción, cupón gratuito y HTML del precio renderizado. Queda pendiente la prueba completa de checkout Sandbox. Sin migración de datos.

10B migra los textos de web, Planner y checkout por recorrido y añade espacios de trabajo, Info Chat y afiliados. Las pantallas se prueban antes de activar cada idioma. 10C cubre itinerarios, exportaciones, portal, correos y tutoriales. 10D cubre piezas legales, SEO, metadatos y etiquetas de idioma para las rutas verificadas.
