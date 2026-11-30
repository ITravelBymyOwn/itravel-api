# Etapa 1B · Configuración contable inicial

## Alcance
En Contabilidad de Preview existe un panel administrativo de solo lectura con la entidad de trabajo, monedas, jurisdicciones y proveedores. ITBMO Costa Rica se muestra como persona física, con CRC como referencia para reportes y USD como moneda de operación. Son parámetros de configuración y no sustituyen la definición formal de moneda funcional ni convierten saldos. La jurisdicción costarricense mantiene la verificación de OVi pendiente. El enlace al perfil fiscal reutiliza el panel existente de Hacienda.

El inventario incluye PayPal, Supabase, Vercel, OpenAI, Brevo, GitHub, Namecheap, Hacienda/OVi, Manychat, ElevenLabs y Canva. Los estados indican uso identificado en ITBMO o seguimiento pendiente de configurar; no representan conexión a las API de consumo, disponibilidad del proveedor, plan de pago ni facturas recibidas.

## Datos, acceso y dependencias
El registro usa cuatro tablas vinculadas. Sus registros pertenecen a una entidad y están separados de movimientos, documentos, precios, campaña y clasificación fiscal previamente existentes. El servidor consulta la configuración solo en la rama y base QA admitidas, después de validar la sesión y la membresía contable. El API nunca envía credenciales. Las tablas tienen RLS y no conceden lectura a roles cliente. Es una base para varias entidades; la segregación de membresías, movimientos y documentos por entidad debe completarse antes de incorporar otra entidad a la interfaz.

## Verificación
- Supabase QA: comprobaciones antes y después de aplicar la migración, con reversión de la escritura de prueba. Una entidad, dos monedas, once proveedores, revisión doméstica pendiente, acceso exclusivo de servicio, RLS y unicidad de la moneda de referencia.
- API simulada: sesión ausente 401, cuenta sin membresía 403, respuesta para administración y deshabilitación en producción. Comprobación sintáctica de servidor y cliente y revisión de estructura HTML.
- Aceptación pendiente: con ambas sesiones administrativas, abrir Contabilidad, desplegar Configuración contable y verificar las dos monedas, el inventario y el acceso al perfil fiscal. Una sesión no administrativa no debe acceder. La prueba de entrega real de avisos de Etapa 1A sigue pendiente según plan.

## Próximo incremento
Administrar configuración con historial y permisos por entidad. Vincular documentos existentes a entidades sin duplicar archivos y preparar reglas efectivas por fecha. Después, alimentar el seguimiento de planes, gastos, presupuestos y consumo desde fuentes verificadas.
