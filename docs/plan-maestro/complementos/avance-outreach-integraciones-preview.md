# Outreach · descubrimiento y estado de integraciones

La pantalla identifica configuración presente, configuración pendiente y búsqueda asistida. La presencia de variables no verifica autenticación ni disponibilidad de un proveedor. El diagnóstico requiere sesión administrativa de Preview y devuelve estados sin exponer valores.

| Fuente | Cobertura en Preview | Validación pendiente |
| --- | --- | --- |
| YouTube | Búsqueda por tema e idioma. Una consulta por lote añade descripción, país e idioma declarados, suscriptores públicos aproximados y cantidad de videos. Un fallo en el lote conserva los resultados básicos. | Consulta contra el proveedor con la clave autorizada. Verificar cuota efectiva del proyecto. |
| Instagram / Meta | Enlaces de búsqueda pública y registro humano. | Confirmar acceso a Business Discovery desde una cuenta profesional vinculada y permisos aplicables de la aplicación. |
| TikTok | Enlaces de búsqueda pública y registro humano. | Confirmar acceso comercial y elegibilidad de ITBMO en TikTok One. Research Tools excluye uso comercial. |
| Web y blogs | Enlaces de búsqueda pública y registro humano. | Seleccionar un servicio de búsqueda autorizado y revisar cobertura, presupuesto y condiciones antes de activar búsqueda automática. |
| OpenAI | Evaluación asistida a partir de evidencia aportada y borradores. Límite mensual del módulo. | Probar ambos casos con el proveedor configurado. |
| Brevo | Envío de borradores aprobados a destinatarios QA autorizados y recepción por webhook. | Confirmar remitente, buzón y entrega/recepción con destinatario de QA acordado. |

Los datos de YouTube se muestran temporalmente en resultados. El nuevo lote no copia descripción, país, idioma ni métricas a la ficha y no los envía a IA. El país mostrado es el declarado por el canal. Se respeta la opción de ocultar suscriptores. El proveedor puede redondear el recuento público.

Referencias oficiales:

- [YouTube Channels](https://developers.google.com/youtube/data/reference/rest/v3/channels)
- [Políticas de YouTube](https://developers.google.com/youtube/terms/developer-policies-guide)
- [Instagram API de Meta](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)
- [Descubrimiento en TikTok One](https://ads.tiktok.com/resources/help/article/how-to-find-creators-who-work-with-tiktok-one/)
- [Elegibilidad de TikTok Research Tools](https://developers.tiktok.com/docs/en/research-api-faq/)
- [Recepción de correo en Brevo](https://developers.brevo.com/docs/inbound-parse-webhooks)

Pruebas locales con transporte simulado: búsqueda, lote de detalles, IDs inválidos, deduplicación, recuento privado y cuota agotada. También se verificó que el estado de configuración no expone secretos. La compra en PayPal Sandbox sigue pendiente.
