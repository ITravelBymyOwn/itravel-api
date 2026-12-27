# ITBMO — Entrega operativa del catálogo global (QA / preview-astra)

## Motor autónomo y límites
- Entorno exclusivo QA gpfoqnnznncqisunmrlc; no promover ni modificar main/producción sin aprobación.
- Worker v18; cron principal */5 * * * *, seis trabajos activos. Investigación de ciudad conserva su límite piloto 144/día, ritmo real ~10 min; fotografía 96/día, pausa mínima 14 min; preparación fotográfica con sus controles existentes. La comprobación de mantenimiento independiente habilita los intervalos previamente omitidos cuando hay trabajo interno pendiente; puede aumentar uso de Edge Functions/DB, no usa LLM por sí misma.
- Confirmado en ejecución real 26-dic-2026 15:50 y 16:00 UTC: city=pace_wait, photo=pace_wait, mobility processed 4 cada vez, 0 errores. Primera reposición: 4 fotos, 4 países; posteriormente 1 sin candidata exacta apta y 1 candidata exacta en quality_review. Sin publicación implícita.
- Los idiomas provienen de smart_catalog_worker_control.catalog_languages. Los seis activos son es,en,de,fr,pt,it; nuevos idiomas del registro se incorporan a las tareas de enriquecimiento, no se presume traducción validada.

## Reposición global diaria (auditoría 07:00 Costa Rica)
Objetivo 450 pendientes elegibles, piso operativo 300, margen sobre 144 intentos/día. Nueva función privilegiada, únicamente en QA: public.smart_catalog_seed_global_qa(p_candidates jsonb,p_dry_run boolean default true); migración 20261226160511_smart_catalog_bounded_global_seed_qa.sql. Máximo 160 semillas por día UTC y 160 por lote; nunca se modifica prioridad 0 ni el límite del enqueue orientado a solicitudes de usuarios. Las nuevas semillas van después de las ya pendientes y el lote se intercala por país.

1. Comprueba los pendientes realmente elegibles:
```sql
select count(*) from public.smart_catalog_cities where status='queued'
and attempt_count<3 and coalesce(retry_after,now())<=now();
```
2. Si el nivel cae por debajo de 450, investiga destinos reales con Wikidata y fuentes turísticas verificables. Confirma la entidad geográfica y su país, etiqueta y relevancia turística. No inventes QID ni uses fuentes de nombre ambiguo. Prioriza demanda, capitales no cubiertas, destinos regionales/ secundarios y cobertura desigual. No confundir un destino con una atracción.
3. Prepara un array JSON de objetos con id (CC-slug ascii), country_code ISO 3166-1 alfa-2, city_name, qid y source (URL exacta https://www.wikidata.org/wiki/Q...). Cada candidato debe tener una identidad confirmada externamente; la función verifica formato y deduplicación, no prueba por sí sola la veracidad del QID ni del país.
4. Ejecuta primero SELECT public.smart_catalog_seed_global_qa(<array JSON>::jsonb,true); revisa valid_unique, selected y capacidad. Si es correcto, repite el mismo lote con false y comprueba inserted y el recuento real posterior. No hay motivo para forzar inserciones si la cola ya está llena. Solo el rol propietario/operador DB puede ejecutar; no se concede a anon/authenticated/service_role. No eludas controles con INSERT directo.
5. Comprueba identidad tras investigación: select id,seed_qid,payload->>'cityQid' actual from public.smart_catalog_cities where seed_qid is not null and status='review' and payload->>'cityQid' is distinct from seed_qid; cualquier discrepancia bloquea promoción y se reporta. El investigador sigue verificando ciudad/país; el nuevo campo seed_qid conserva trazabilidad, no constituye prueba de investigación ni aprobación.
6. Si un lote no tiene candidatos corroborados, o los conectores no permiten el acceso, informa del bloqueo sin inventar ni sustituir datos. El primer dry-run con Roma duplicada y una entrada inválida rechazó ambas, insertó cero y respetó el objetivo con 457 pendientes; no se ha ejercitado todavía una carga real porque la reserva supera el objetivo.

## Auditoría diaria y relevo al constructor
```sql
select status,count(*) from public.smart_catalog_cities group by status;
select count(distinct country_code) from public.smart_catalog_cities where status='review';
select next_action,count(*) from public.smart_catalog_card_work_v1 group by next_action;
select status,count(*) from public.smart_catalog_photo_queue group by status;
select gate,count(*) from public.smart_catalog_staged_readiness_qa group by gate;
select card_gate,count(*) from public.smart_catalog_route_card_preview_qa group by card_gate;
select jobname,schedule,active from cron.job where active order by jobname;
select created,status_code,content::jsonb->'city'->>'status' city,
content::jsonb->'photo' photo,content::jsonb->'mobility' mobility
from net._http_response where content like '%"mobility"%' order by created desc limit 12;
```
- Distinguir destinos en cola, investigación en revisión, candidatos de tarjeta, tarjetas canónicas y tarjetas publicadas. Una foto candidata no es una foto validada; una foto preparada no autoriza publicación. Mantener licencias, atribución, coincidencia visual independiente, tamaños optimizados y control de almacenamiento. Sin fotografía adecuada, mantener marcador; no sustituir con fotografía genérica engañosa.
- Snapshot 16:01 UTC: 692 destinos en revisión (104 países), 7 publicados, 458 cola elegible (164 países), 12 ciudades históricas enriquecidas, 653 pendientes, 9.750 registros de trabajo de tarjeta; no son 9.750 tarjetas terminadas. Única tarjeta en staging canónico tiene conflicto de horas, 0/6 idiomas validados y otros campos pendientes. No ampliar ni promover automáticamente el piloto canónico hasta validar su reconciliación, sus fuentes y su flujo de aprobación.
- El constructor puede empezar a revisarse en preview sin esperar al crecimiento mundial, usando el catálogo publicado y fixtures explícitamente QA. No utilizar borradores como si fueran tarjetas aprobadas, ni comprometer rutas reales con horarios/duraciones no verificados. Revisar selección múltiple de paradas para excursiones de un día, lógica de optimización/buffers, horas de apertura, movilidad, descansos, baños/gasolina, seguridad, restricciones estacionales, prioridades, idiomas y comportamiento al exceder el tiempo.
- Alertas: cron desactivado; falta de progreso cuando hay elegibles; errores o bloqueos repetidos; cola por debajo de 300; presupuesto/capacidad cerca del límite; identidad discrepante; foto no autorizada; conflictos de fuentes; idioma sin evidencia. No incrementar caps, contratar servicios, cambiar credenciales o publicar sin aprobación. Reportar intervención requerida a Esteban/Laura.

## 27-dic-2026 — Reparación del registro histórico de idiomas
- El registro dinámico de idiomas activos conserva la validación original. Solo el historial `requestedLanguages` ausente, nulo o vacío significa «sin solicitud documentada», no «seis idiomas ya solicitados». La comprobación del worker y el investigador comparten `requestedCatalogLanguages`.
- Aplicar únicamente a QA el script `scripts/smart-catalog-language-ledger-qa-cron.sql` después de desplegar el worker actualizado; conserva los minutos 12 y 42, los reintentos, la exclusión de filas revisadas/aprobadas, autenticación y máximo de una ciudad por ejecución. No ejecutar el script contra producción. No cambia cron central, fotos, límites ni credenciales.
- La auditoría identificó 31 destinos con registro ausente y 593 borradores asociados (309 con idiomas faltantes, 233 con fallback de plantilla, 51 sin brecha detectada). La elegibilidad no implica traducción completa ni publicación; las fuentes que no devuelvan contenido válido siguen pendientes de revisión.
- Validación de regresión local: 44/44 pruebas de investigación, incluida ausencia del historial, reintento con historial vacío y un idioma hipotético adicional. No se activó un idioma nuevo.

- Validación real QA a las 16:49 UTC: worker v19 activo, hash de comando anterior reproducible invirtiendo únicamente la expresión modificada; 6 cron activos. Una ejecución de prueba del mismo comando programado devolvió HTTP 200 para Roma, `checked=24`, `pending=0`, seis idiomas solicitados y `publication=not_published`. Quedan 30 ciudades sin historial. La investigación de 24 identidades no implica traducción completa: 18 tarjetas todavía presentan faltantes según la vista de trabajo (43 pares nombre/descripción sin texto completo), 4 tienen plantilla y ninguna fue autorizada. Un par no vacío conserva marca de faltante; no eliminarla sin reconciliar evidencia. La cobertura real y la reconciliación de textos siguen siendo trabajo de calidad independiente.
