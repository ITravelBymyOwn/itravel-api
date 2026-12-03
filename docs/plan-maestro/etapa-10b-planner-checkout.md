# Etapa 10B · Planner y checkout bilingües

## Alcance

El catálogo contiene los textos iniciales del Planner, las etiquetas de exportación y el encabezado y el campo de Info Chat. Los enlaces de reembolsos, privacidad, términos, cumplimiento y soporte del Planner y del checkout usan la misma selección de idioma. El botón para cerrar el checkout tiene una etiqueta accesible en ambos idiomas. Las rutas y el contenido de las políticas son los publicados para cada idioma.

La comparación de los tres commits de Main divergentes detectó 37 archivos modificados desde el ancestro común. En Preview, 27 eran idénticos y las otras diferencias correspondían a los textos y precios centralizados o a las funciones adicionales de administración, contabilidad, colaboradores y Outreach. Se incorpora Main como segundo padre del commit en Preview después de revisar esas diferencias. Main mantiene su propio despliegue y su configuración de producción.

## Pruebas

- Conservadas 94 cadenas del Planner. Pruebas en Node con DOM simulado para `es-CR`, `en-US` y `pt-BR` inactivo. Verificados idioma activo, titular, cierre accesible, etiquetas y rutas legales.
- Vercel READY para `a9c57b1`. HTTP 200 en Inicio, precios, reembolsos y cumplimiento en ES y EN, Planner para ambas variantes regionales y el catálogo. El HTML de Inicio y precios ya entrega US$11.99 desde el servidor. La API de precio de Main y Preview devolvió US$11.99.
- Prueba manual pendiente con una sesión de QA: abrir el checkout, revisar los enlaces legales y validar un cupón con PayPal Sandbox. La administración conserva sus textos en español.

## Configuración de oferta de prueba

El registro `environment = 'preview'` de `itbmo_offer_settings` se ajustó en Supabase QA. Precio regular de 799 a 1199 centavos de USD. Precio promocional de respaldo de 299 centavos a nulo. Se conservó la asociación con la campaña de QA. El ajuste comparte alcance con los despliegues que consultan esa misma oferta de QA. El precio de producción ya era de 1199 centavos. No se realizó ninguna escritura en Supabase de producción.

Sin migración de esquema. Los cuatro idiomas adicionales permanecen inactivos.

## Próximo bloque

Navegación de marketing, mensajes dinámicos de Planner y checkout, espacios de trabajo, Info Chat y enlaces de afiliados. Las traducciones nuevas se validan por recorrido antes de activar cada idioma.
