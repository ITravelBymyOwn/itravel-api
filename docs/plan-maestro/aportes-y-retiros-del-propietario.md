# Aportes y retiros del propietario

Actualizado el 2 de diciembre de 2026 · `preview/creator-affiliates` · Supabase QA

En [Contabilidad → Configuración contable](https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/contabilidad#configuracion-contable), abre **Aportes y retiros del propietario**. Registra una transferencia efectivamente realizada desde o hacia el propietario. Indica fecha, moneda, importe, referencia bancaria y respaldo. Revisa el asiento antes de confirmar. El historial muestra los últimos 90 días por defecto y admite una fecha inicial.

| Movimiento | Debe | Haber |
|---|---|---|
| Aporte | 1100 Bancos | 3100 Aportes del propietario |
| Retiro | 3200 Retiros del propietario | 1100 Bancos |

El libro guarda el valor en CRC. Para un aporte en USD usa la tasa de venta BCCR registrada para la fecha de la operación. Para un retiro en USD se ingresa el valor en libros en CRC de los dólares retirados. El extracto se coteja en su moneda original. El flujo se limita a aportes y retiros bancarios. Los préstamos del propietario, desembolsos en especie, reembolsos de gastos y ventas siguen sus respectivos tratamientos.

Una reversión conserva el asiento original, exige una referencia y respaldo propios y crea el asiento inverso en un período abierto. La misma referencia comparte el control de duplicidad con la importación histórica. Un reintento exacto devuelve el asiento existente.

## Verificación

Migración `20261202214137_itbmo_record_owner_bank_transfers.sql` aplicada a Supabase QA. Pruebas transaccionales con apertura, aporte CRC y USD, tasa ausente y revisión obsoleta, retiro USD y valor en libros, colisión de referencia, reintento, conciliación del extracto USD, reversión y bloqueo de segunda reversión. Se comprobó que cambió el patrimonio y el estado de resultados permaneció en cero en el caso de prueba. Se verificaron permisos contra acceso directo. Se revirtieron los datos. Sintaxis de API y módulo web verificada.

Para probar con una sesión administrativa, abre el panel y consulta el historial. Luego de cargar la apertura de QA y sus respaldos, revisa un aporte y un retiro desde el mayor y el extracto en la misma moneda. La apertura real permanece pendiente.

[Marco conceptual de IFRS, secciones 4.68–4.70](https://www.ifrs.org/content/dam/ifrs/publications/pdf-standards/english/2021/issued/part-a/conceptual-framework-for-financial-reporting.pdf#page=38).
