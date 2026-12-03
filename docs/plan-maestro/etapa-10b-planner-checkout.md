# Etapa 10B · Planner y checkout bilingües

## Alcance

El catálogo contiene los textos iniciales del Planner, las etiquetas de exportación y el encabezado y el campo de Info Chat. Los enlaces de reembolsos, privacidad, términos, cumplimiento y soporte del Planner y del checkout usan la misma selección de idioma. El botón para cerrar el checkout tiene una etiqueta accesible en ambos idiomas. Las rutas y el contenido de las políticas son los publicados para cada idioma.

La comparación de los tres commits de Main divergentes detectó 37 archivos modificados desde el ancestro común. En Preview, 27 eran idénticos y las otras diferencias correspondían a los textos y precios centralizados o a las funciones adicionales de administración, contabilidad, colaboradores y Outreach. Se incorpora Main como segundo padre del commit en Preview después de revisar esas diferencias. Main mantiene su propio despliegue y su configuración de producción.

## Pruebas

- Comparación exacta de las cadenas anteriores del Planner en ES y EN.
- Resolución de idiomas regionales, rutas legales, etiquetas de cierre y fallback de idiomas inactivos.
- Verificar en Preview Vercel Inicio, precios y política de reembolsos en ES y EN, el Planner, el catálogo servido y el precio vigente del entorno.
- Prueba manual pendiente con una sesión de QA: abrir el checkout, revisar los enlaces legales y validar un cupón con PayPal Sandbox. La administración conserva sus textos en español.

Sin migración de esquema. Los cuatro idiomas adicionales permanecen inactivos.

## Próximo bloque

Navegación de marketing, mensajes dinámicos de Planner y checkout, espacios de trabajo, Info Chat y enlaces de afiliados. Las traducciones nuevas se validan por recorrido antes de activar cada idioma.
