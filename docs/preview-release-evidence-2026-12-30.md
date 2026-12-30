# Preview — evidencias de preparación comercial y multidioma (30/12/2026)

**NO-GO.** No se ha promovido main ni cambiado la base de producción. Esta evidencia no sustituye pruebas de navegador ni validaciones de proveedores.

- CI independiente del commit `f7740db0c387c2d760f315439c002272c41643ca`: [ejecución 52786888277](https://github.com/ITravelBymyOwn/itravel-api/actions/runs/52786888277), 243 pruebas de recorrido/catálogo + 123 de seguridad comercial, localización, pagos mock, comunicaciones mock y locales concurrentes; 366 aprobadas, cero fallos/omisiones. El primer intento ampliado falló en nueve casos: siete claves UI ausentes en DE/FR/PT-BR/IT y arneses antiguos que no inicializaban configuración del entorno antes de importar el módulo ni incluían los nuevos auxiliares. Se añadieron traducciones, versionado de caché y actualización de arneses, sin descartar los casos. Se conserva el gate.
- SQL QA de pase personal: `tests/sql/creator-pass-weekly-synthetic-qa.sql`. Dos perfiles sintéticos, enrolamiento/activación, propiedad, aislamiento de promo general, 1 por semana, idempotencia, expiración, pausa, administración, cero comisión y reinicio; aprobado y rollback. Se verificaron cero usuarios/perfiles/partners sintéticos persistentes. No es un ensayo multi-sesión concurrente.
- SQL QA de outreach integrado: `tests/outreach-creator-sale-qa.sql` aprobado: prospecto, campaña, código, cinco visitas sintéticas, venta atribuida, conciliación contable, comisión neta 209 centavos, reembolso y reversión. No hubo pago o envío externo.
- SQL QA de referral sin comisión: `tests/sql/partner-referral-no-commission-qa.sql` aprobado: seis visitas modeladas (ES/EN/DE/FR/PT-BR/IT), primer/último touch vinculado al usuario, compra sintética a USD 11.99, sin promoción ni comisión. Rollback verificado con cero auth/profiles/attributions/touchpoints/payments sintéticos. No demuestra una navegación en navegador ni captura del proveedor real.
- No se aumentó presupuesto, no se invocó IA ni se envió comunicación externa; las pruebas GitHub usan fixtures.

## Puertas aún abiertas
- Migración y restauración en staging independiente, fotografía binaria/licencia/permisos reales, reconciliación delta y activación controlada de seis workers con credenciales destino; catálogo progresivo sigue siendo provisional.
- Browser E2E y móvil en seis idiomas: Planner, navegación, tarjetas, tours contratados, checkout Sandbox legítimo, atribución real de enlace/anuncio y partner sin comisión, generación, Workspaces, PDF/Excel, Info Chat y retorno de proveedor; no usar operaciones Live.
- Concurrencia real del pase personal en base aislada con fixtures y cleanup, además de revisión de controles comerciales en staging. No confundir bloqueo de SQL secuencial con un stress test paralelo.
- Verificar VELYRA en interfaz real y flujo de aprobación sin comunicaciones externas. Reconciliar requisitos de lanzamiento y solicitar aprobación antes de activar cualquier integración de producción.

