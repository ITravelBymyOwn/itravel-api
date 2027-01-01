/* Smart Journey preview · deterministic catalog and free contextual guidance.
 * Preview-only catalog lookup for unknown cities; no LLM or booking availability claims.
 * UMD so the same functions can be tested with node and consumed by planner. */
(function (root, factory) {
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.ITBMOSmartJourney=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const LANGS=['es','en','de','fr','pt','it'];
  const localized=(...v)=>Object.fromEntries(LANGS.map((l,i)=>[l,v[i]]));
  const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const validLocale=x=>typeof x==='string'&&/^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/.test(x);
  const language=x=>{const l=String(x||'').toLowerCase().replace(/_/g,'-');return validLocale(l)?l:'en';};
  const L=(dict,lang)=>{const l=language(lang);return dict?.[l]||dict?.[l.split('-')[0]]||dict?.en||'';};
  const copy={
    workingPublicSearch:localized('Buscar en fuentes públicas','Search public sources','Öffentliche Quellen durchsuchen','Rechercher dans les sources publiques','Pesquisar fontes públicas','Cerca nelle fonti pubbliche'),
    workingPublicHint:localized('Escribe solo el nombre público de un lugar, o deja el campo vacío para descubrir opciones. No incluyas datos personales, reservas ni notas privadas.','Enter only a public place name, or leave blank to discover options. Do not include personal data, bookings or private notes.','Gib nur den öffentlichen Ortsnamen ein oder lasse das Feld leer. Keine persönlichen Daten, Buchungen oder privaten Notizen.','Saisissez uniquement le nom public d’un lieu ou laissez le champ vide. N’indiquez aucune donnée personnelle, réservation ou note privée.','Introduza apenas o nome público de um local ou deixe em branco. Não inclua dados pessoais, reservas ou notas privadas.','Inserisci solo il nome pubblico di un luogo oppure lascia vuoto. Non includere dati personali, prenotazioni o note private.'),
    workingPublicSearching:localized('Consultando fuentes…','Checking sources…','Quellen werden geprüft…','Consultation des sources…','A consultar fontes…','Consultazione delle fonti…'),
    workingPublicUnavailable:localized('No hay coincidencias verificables disponibles por ahora. Puedes añadir el lugar manualmente y continuar.','No verifiable matches are available right now. You can add the place manually and continue.','Derzeit sind keine überprüfbaren Treffer verfügbar. Du kannst den Ort manuell hinzufügen und fortfahren.','Aucune correspondance vérifiable pour le moment. Ajoutez le lieu manuellement et continuez.','Não há resultados verificáveis neste momento. Pode adicionar o local manualmente e continuar.','Al momento nessuna corrispondenza verificabile. Puoi aggiungere il luogo manualmente e continuare.'),
    workingPublicFound:localized('Consulta completada. Revisa las opciones identificadas.','Search complete. Review the identified options.','Suche abgeschlossen. Prüfe die gefundenen Optionen.','Recherche terminée. Consultez les options identifiées.','Pesquisa concluída. Consulte as opções identificadas.','Ricerca completata. Rivedi le opzioni individuate.'),
    workingTitle:localized('¿Falta algún lugar que quieras visitar?','Missing a place you want to visit?','Fehlt ein Ort, den du besuchen möchtest?','Un lieu que vous souhaitez visiter manque ?','Falta algum local que queira visitar?','Manca un luogo che vuoi visitare?'),
    workingHint:localized('Agrega lugares aunque todavía no tengan foto o ficha completa. Se tendrán en cuenta al personalizar tu itinerario.','Add places even without a photo or complete card. They will be considered when personalizing your itinerary.','Ergänze Orte auch ohne Foto oder vollständige Karte. Sie werden bei der Reiseplanung berücksichtigt.','Ajoutez des lieux même sans photo ni fiche complète. Ils seront pris en compte lors de la personnalisation.','Adicione locais mesmo sem foto ou ficha completa. Serão considerados ao personalizar o itinerário.','Aggiungi luoghi anche senza foto o scheda completa. Saranno considerati nella personalizzazione.'),
    workingResearch:localized('Más lugares para explorar · fichas en enriquecimiento','More places to explore · cards being enriched','Weitere Orte entdecken · Daten werden ergänzt','D’autres lieux à découvrir · fiches en cours d’enrichissement','Mais lugares para explorar · fichas em enriquecimento','Altri luoghi da esplorare · schede in aggiornamento'),
    workingCaution:localized('Verifica que se pueda visitar; horarios, duración y acceso no confirmados.','Check whether visits are possible; hours, duration and access are unconfirmed.','Prüfe, ob ein Besuch möglich ist; Zeiten, Dauer und Zugang sind unbestätigt.','Vérifiez si la visite est possible ; horaires, durée et accès non confirmés.','Verifique se é possível visitar; horários, duração e acesso não confirmados.','Verifica se la visita è possibile; orari, durata e accesso non confermati.'),
    workingPlaceholder:localized('Nombre del lugar o experiencia','Name of place or experience','Name des Ortes oder Erlebnisses','Nom du lieu ou de l’expérience','Nome do local ou experiência','Nome del luogo o esperienza'),
    workingAdd:localized('Agregar al recorrido','Add to route','Zur Route hinzufügen','Ajouter au parcours','Adicionar ao roteiro','Aggiungi al percorso'),
    workingRemove:localized('Quitar','Remove','Entfernen','Retirer','Remover','Rimuovi'),
    workingUpdated:localized('Ficha del catálogo disponible','Catalog card available','Katalogkarte verfügbar','Fiche du catalogue disponible','Ficha do catálogo disponível','Scheda del catalogo disponibile'),
    workingSaved:localized('Añadido por ti · información inicial','Added by you · initial information','Von dir ergänzt · erste Informationen','Ajouté par vous · informations initiales','Adicionado por si · informação inicial','Aggiunto da te · informazioni iniziali'),
    workingLimit:localized('Hasta 15 lugares adicionales por estancia.','Up to 15 additional places per stay.','Bis zu 15 zusätzliche Orte pro Aufenthalt.','Jusqu’à 15 lieux supplémentaires par séjour.','Até 15 locais adicionais por estadia.','Fino a 15 luoghi aggiuntivi per soggiorno.'),
    loadingCatalog:localized('Buscando sugerencias verificadas…','Looking for verified suggestions…','Geprüfte Vorschläge werden gesucht…','Recherche de suggestions vérifiées…','A procurar sugestões verificadas…','Ricerca di suggerimenti verificati…'),
    pendingCatalog:localized('Aún no hay sugerencias verificadas para esta ciudad. Puedes continuar y añadir tus preferencias manualmente.','Verified suggestions are not available for this city yet. You can continue and add preferences manually.','Für diese Stadt gibt es noch keine geprüften Vorschläge. Du kannst fortfahren und Wünsche manuell ergänzen.','Les suggestions vérifiées ne sont pas encore disponibles pour cette ville. Continuez et ajoutez vos préférences manuellement.','Ainda não há sugestões verificadas para esta cidade. Continue e adicione suas preferências manualmente.','Non ci sono ancora suggerimenti verificati per questa città. Continua e aggiungi le preferenze manualmente.'),
    routeTitle:localized('Descubre qué hacer en esta ciudad','Discover what to do here','Entdecke Aktivitäten vor Ort','Découvrez quoi faire ici','Descubra o que fazer aqui','Scopri cosa fare qui'),
    routeHint:localized('Marca tus favoritos ahora. Podrás revisarlos al personalizar el viaje.','Mark your favorites now. You can review them when personalizing the trip.','Markiere jetzt Favoriten. Du kannst sie später prüfen.','Marquez vos favoris. Vous pourrez les revoir lors de la personnalisation.','Marque seus favoritos agora. Poderá revê-los na personalização.','Segna i preferiti ora. Potrai rivederli durante la personalizzazione.'),
    all:localized('Todas las categorías','All categories','Alle Kategorien','Toutes les catégories','Todas as categorias','Tutte le categorie'),
    selected:localized('Seleccionados','Selected','Ausgewählt','Sélectionnés','Selecionados','Selezionati'),
    tight:localized('Selección ambiciosa para el tiempo disponible. Revisa tus prioridades.','Ambitious selection for the available time. Review your priorities.','Ambitionierte Auswahl für die verfügbare Zeit. Prüfe deine Prioritäten.','Sélection ambitieuse pour le temps disponible. Revoyez vos priorités.','Seleção ambiciosa para o tempo disponível. Reveja prioridades.','Selezione ambiziosa per il tempo disponibile. Rivedi le priorità.'),
    routeExtra:localized('Personaliza esta estancia','Personalize this stay','Personalisiere diesen Aufenthalt','Personnalisez ce séjour','Personalize esta estadia','Personalizza questo soggiorno'),
    routeExtraHint:localized('Opcional. Guardaremos tus respuestas para el itinerario.','Optional. We will save your answers for the itinerary.','Optional. Deine Antworten werden für die Reiseroute gespeichert.','Facultatif. Vos réponses seront enregistrées pour l’itinéraire.','Opcional. Guardaremos as suas respostas para o itinerário.','Facoltativo. Salveremo le tue risposte per l’itinerario.'),
    notSet:localized('Sin decidir','Undecided','Noch offen','À décider','Por decidir','Da decidere'),
    fields:{
      mustDo:localized('Otros imprescindibles','Other must-sees','Weitere Highlights','Autres incontournables','Outros imperdíveis','Altri imperdibili'),
      lodgingChoice:localized('Tipo de alojamiento','Lodging status','Unterkunftsstatus','Type d’hébergement','Tipo de hospedagem','Tipo di alloggio'),
      lodgingText:localized('Alojamiento o zona','Lodging or area','Unterkunft oder Viertel','Hébergement ou quartier','Hospedagem ou área','Alloggio o zona'),
      localTransport:localized('Transporte local','Local transport','Nahverkehr','Transport local','Transporte local','Trasporto locale'),
      pace:localized('Ritmo','Pace','Tempo','Rythme','Ritmo','Ritmo'),
      reservations:localized('Reservas confirmadas (fecha y hora)','Confirmed reservations (date and time)','Bestätigte Reservierungen (Datum und Uhrzeit)','Réservations confirmées (date et heure)','Reservas confirmadas (data e hora)','Prenotazioni confermate (data e ora)'),
      avoid:localized('Qué quieres evitar','What to avoid','Was du vermeiden möchtest','Ce que vous souhaitez éviter','O que quer evitar','Cosa evitare'),
      notes:localized('Otras preferencias','Other preferences','Weitere Wünsche','Autres préférences','Outras preferências','Altre preferenze')
    },
    lodgingValues:{recommend:localized('Aún no tengo','Not booked yet','Noch nicht gebucht','Pas encore réservé','Ainda não tenho','Non ancora prenotato'),hotel:localized('Hotel o alojamiento','Hotel or lodging','Hotel oder Unterkunft','Hôtel ou hébergement','Hotel ou hospedagem','Hotel o alloggio'),area:localized('Zona','Area','Viertel','Quartier','Área','Zona'),address:localized('Dirección','Address','Adresse','Adresse','Endereço','Indirizzo')},
    paceValues:{relaxed:localized('Relajado','Relaxed','Entspannt','Détendu','Relaxado','Rilassato'),balanced:localized('Equilibrado','Balanced','Ausgewogen','Équilibré','Equilibrado','Equilibrato'),intense:localized('Intenso','Intense','Intensiv','Intense','Intenso','Intenso')},
    transportValues:{walk:localized('A pie','Walking','Zu Fuß','À pied','A pé','A piedi'),public:localized('Transporte público','Public transport','ÖPNV','Transports publics','Transporte público','Trasporto pubblico'),car:localized('Automóvil','Car','Auto','Voiture','Automóvel','Auto'),taxi:localized('Taxi','Taxi','Taxi','Taxi','Táxi','Taxi'),mixed:localized('Mixto','Mixed','Gemischt','Mixte','Misto','Misto')},
    categories:{architecture:localized('Arquitectura','Architecture','Architektur','Architecture','Arquitetura','Architettura'),culture:localized('Cultura','Culture','Kultur','Culture','Cultura','Cultura'),museum:localized('Museos','Museums','Museen','Musées','Museus','Musei'),wildlife:localized('Fauna','Wildlife','Wildtiere','Faune','Fauna','Fauna'),nature:localized('Naturaleza','Nature','Natur','Nature','Natureza','Natura'),history:localized('Historia','History','Geschichte','Histoire','História','Storia'),food:localized('Gastronomía','Food','Gastronomie','Gastronomie','Gastronomia','Gastronomia'),imperdibles:localized("Imperdibles","Must-sees","Highlights","Incontournables","Imperdíveis","Imperdibili"),heritage:localized("Patrimonio","Heritage","Kulturerbe","Patrimoine","Património","Patrimonio"),art:localized("Arte","Art","Kunst","Art","Arte","Arte"),urban:localized("Experiencias urbanas","Urban experiences","Stadterlebnisse","Expériences urbaines","Experiências urbanas","Esperienze urbane"),adventure:localized("Aventura","Adventure","Abenteuer","Aventure","Aventura","Avventura"),family:localized("Familia","Family","Familie","Famille","Família","Famiglia"),shopping:localized("Compras","Shopping","Shopping","Shopping","Compras","Shopping"),unique:localized("Experiencias únicas","Unique experiences","Besondere Erlebnisse","Expériences uniques","Experiências únicas","Esperienze uniche"),seasonal:localized("Temporada","Seasonal","Saisonal","Saisonnier","Sazonal","Stagionale"),hidden:localized("Joyas ocultas","Hidden gems","Geheimtipps","Trésors cachés","Tesouros escondidos","Gemme nascoste"),rural:localized("Turismo rural","Rural tourism","Landtourismus","Tourisme rural","Turismo rural","Turismo rurale"),archaeology:localized("Arqueología","Archaeology","Archäologie","Archéologie","Arqueologia","Archeologia"),science:localized("Ciencia","Science","Wissenschaft","Science","Ciência","Scienza"),sport:localized("Deporte","Sport","Sport","Sport","Desporto","Sport"),industrial:localized("Turismo industrial","Industrial tourism","Industrietourismus","Tourisme industriel","Turismo industrial","Turismo industriale"),eco:localized("Ecoturismo","Ecotourism","Ökotourismus","Écotourisme","Ecoturismo","Ecoturismo"),craft:localized("Artesanía","Crafts","Handwerk","Artisanat","Artesanato","Artigianato"),excursion:localized("Excursiones","Excursions","Ausflüge","Excursions","Excursões","Escursioni"),lodging:localized("Zonas de alojamiento","Lodging areas","Unterkunftsviertel","Quartiers de séjour","Áreas de hospedagem","Zone di soggiorno")},
    excursions:localized('Descubre excursiones','Discover day trips','Tagesausflüge entdecken','Découvrir les excursions','Descubra excursões','Scopri le escursioni'),
    attractions:localized('Elige tus imprescindibles','Choose your must-sees','Wähle deine Highlights','Choisissez vos incontournables','Escolha os imperdíveis','Scegli le tappe imperdibili'),
    stays:localized('Zonas estratégicas de alojamiento','Strategic areas to stay','Strategische Übernachtungsviertel','Quartiers stratégiques','Áreas estratégicas para ficar','Zone strategiche dove alloggiare'),
    search:localized('Buscar en las sugerencias','Search suggestions','Vorschläge suchen','Rechercher des suggestions','Pesquisar sugestões','Cerca suggerimenti'),
    unknownDuration:localized('Duración sin verificar','Duration not verified','Dauer nicht geprüft','Durée non vérifiée','Duração não verificada','Durata non verificata'),
    estimated:localized('Duración orientativa; verifica condiciones y horarios','Estimated duration; check conditions and schedules','Geschätzte Dauer; Bedingungen und Zeiten prüfen','Durée indicative ; vérifier conditions et horaires','Duração estimada; confirme condições e horários','Durata indicativa; verifica condizioni e orari'),
    unavailable:localized('Fuera de temporada','Out of season','Außerhalb der Saison','Hors saison','Fora de temporada','Fuori stagione'),
    conditional:localized('Sujeto a condiciones y operación','Subject to conditions and operation','Abhängig von Bedingungen und Betrieb','Sous réserve des conditions et du fonctionnement','Sujeito a condições e operação','Soggetto a condizioni e operatività'),
    extension:localized('Mejor como estancia independiente','Better as an independent stay','Besser als eigener Aufenthalt','Mieux en séjour indépendant','Melhor como estadia independente','Meglio come soggiorno separato'),
    provisional:localized('Día provisional · confirmar horarios','Tentative day · confirm times','Vorläufiger Tag · Zeiten bestätigen','Jour provisoire · confirmer horaires','Dia provisório · confirme horários','Giorno provvisorio · conferma orari'),
    noDay:localized('Sin día disponible confirmado','No confirmed available day','Kein bestätigter freier Tag','Aucun jour disponible confirmé','Nenhum dia disponível confirmado','Nessun giorno disponibile confermato'),
    select:localized('Seleccionar','Select','Auswählen','Choisir','Selecionar','Seleziona'),
    selectDay:localized('Elige el día','Choose the day','Wähle den Tag','Choisissez le jour','Escolha o dia','Scegli il giorno'),
    add:localized('Añadir','Add','Hinzufügen','Ajouter','Adicionar','Aggiungi'),
    source:localized('Fuente','Source','Quelle','Source','Fonte','Fonte'),
    sourceMap:localized('Ubicación de referencia','Reference location','Referenzstandort','Localisation indicative','Localização de referência','Posizione indicativa'),
    manual:localized('También puedes escribir cualquier lugar manualmente.','You can also enter any place manually.','Du kannst jeden Ort auch manuell eingeben.','Vous pouvez aussi saisir tout lieu manuellement.','Também pode inserir qualquer lugar manualmente.','Puoi anche inserire qualsiasi luogo manualmente.'),
    guide:localized('Guía rápida · sin consumir consultas IA','Quick guide · no AI queries used','Kurzhilfe · keine KI-Anfragen','Guide rapide · sans requête IA','Guia rápida · sem usar consultas IA','Guida rapida · senza consumare richieste IA'),
    transport:localized('Cómo moverte','Getting around','Mobilität','Se déplacer','Como se deslocar','Come spostarsi'),
    season:localized('Qué considerar en esta época','What to consider this season','Hinweise zur Reisezeit','Conseils pour cette saison','O que considerar nesta época','Cosa considerare in questa stagione'),
    lodging:localized('Cómo elegir alojamiento','Choosing lodging','Unterkunft wählen','Choisir un hébergement','Escolher hospedagem','Scegliere l’alloggio'),
    modes:{car:localized('Automóvil','Car','Auto','Voiture','Carro','Auto'),tour:localized('Tour organizado','Guided tour','Geführte Tour','Excursion guidée','Excursão guiada','Tour guidato'),train:localized('Tren','Train','Zug','Train','Comboio/trem','Treno'),bus:localized('Autobús','Bus','Bus','Bus','Autocarro/ônibus','Autobus'),plane:localized('Vuelo','Flight','Flug','Vol','Voo','Volo'),walk:localized('A pie','Walking','Zu Fuß','À pied','A pé','A piedi'),public:localized('Transporte público','Public transport','ÖPNV','Transport public','Transporte público','Trasporto pubblico')},
    limited:localized('Selección inicial; no es un catálogo exhaustivo.','Initial selection; not an exhaustive catalog.','Erste Auswahl; kein vollständiger Katalog.','Sélection initiale ; catalogue non exhaustif.','Seleção inicial; catálogo não exaustivo.','Selezione iniziale; catalogo non esaustivo.'),
    hours:localized('h','h','Std.','h','h','h'),
    conflict:localized('Ya figura como otra parada del recorrido; revisa antes de agregar.','Already appears as another route stop; review before adding.','Bereits als anderer Stopp enthalten; vor dem Hinzufügen prüfen.','Déjà présent comme autre étape ; vérifier avant d’ajouter.','Já consta como outra parada; reveja antes de adicionar.','È già un’altra tappa; verifica prima di aggiungere.')
  };
  // Corridor data is a candidate inventory, not live routing or a booking.
  const corridorCopy={
    title:localized('Paradas sugeridas del circuito','Suggested circuit stops','Vorgeschlagene Rundfahrtstopps','Étapes suggérées du circuit','Paradas sugeridas do circuito','Tappe suggerite del circuito'),
    all:localized('Seleccionar todas','Select all','Alle auswählen','Tout sélectionner','Selecionar todas','Seleziona tutte'),
    none:localized('Quitar selección','Clear selection','Auswahl löschen','Effacer la sélection','Limpar seleção','Cancella selezione'),
    addRecommended:localized('Añadir las principales','Add main stops','Hauptstopps hinzufügen','Ajouter les étapes principales','Adicionar as principais','Aggiungi le tappe principali'),
    selected:localized('Paradas seleccionadas','Stops selected','Ausgewählte Stopps','Étapes sélectionnées','Paragens selecionadas','Tappe selezionate'),
    empty:localized('Elige al menos una parada para añadir la excursión.','Choose at least one stop to add the day trip.','Wähle mindestens einen Stopp für den Ausflug.','Choisissez au moins une étape pour ajouter l’excursion.','Escolha pelo menos uma paragem para adicionar a excursão.','Scegli almeno una tappa per aggiungere l’escursione.'),
    noResults:localized('No hay excursiones que coincidan. Prueba otro término o categoría.','No matching excursions. Try another term or category.','Keine passenden Ausflüge. Versuche einen anderen Suchbegriff oder eine andere Kategorie.','Aucune excursion correspondante. Essayez un autre terme ou une autre catégorie.','Não há excursões correspondentes. Experimente outro termo ou categoria.','Nessuna escursione corrispondente. Prova un altro termine o categoria.'),
    check:localized('Acceso y desplazamientos por verificar para tu fecha. El orden es preliminar.','Access and travel must be checked for your date. Order is preliminary.','Zugang und Fahrten für dein Datum prüfen. Reihenfolge vorläufig.','Accès et trajets à vérifier pour votre date. Ordre provisoire.','Acesso e deslocações a verificar para a sua data. Ordem preliminar.','Accesso e spostamenti da verificare per la data. Ordine preliminare.'),
    core:localized('Principal','Main stop','Hauptstopp','Étape principale','Principal','Principale'),
    optional:localized('Opcional','Optional','Optional','Facultative','Opcional','Facoltativa'),
    reserve:localized('Verificar reserva','Check booking','Reservierung prüfen','Vérifier la réservation','Verificar reserva','Verifica prenotazione'),
    dwell:localized('Tiempo de visita estimado (sin desplazamientos ni pausas)','Estimated visit time (excluding travel and breaks)','Geschätzte Besuchszeit (ohne Fahrten und Pausen)','Temps de visite estimé (hors trajets et pauses)','Tempo estimado de visita (sem deslocações e pausas)','Tempo di visita stimato (esclusi tragitti e pause)'),
    tight:localized('Revisa primero estas paradas opcionales si el tiempo no alcanza','Review these optional stops first if time is insufficient','Bei Zeitmangel zuerst diese optionalen Stopps prüfen','Si le temps manque, revoir d’abord ces étapes facultatives','Se faltar tempo, reveja primeiro estas paradas opcionais','Se manca tempo, rivedi prima queste tappe facoltative'),
    dayBudget:localized('Ventana del día','Day window','Tageszeitfenster','Créneau de la journée','Janela do dia','Finestra giornaliera'),
    windowUnknown:localized('Ventana del día pendiente de definir.','Day window not yet defined.','Tageszeitfenster noch offen.','Créneau de la journée à définir.','Janela do dia por definir.','Finestra giornaliera da definire.'),
    minTooLong:localized('Ni el tiempo mínimo de visitas cabe en el día. Revisa las paradas opcionales.','Even minimum visit time exceeds the day. Review optional stops.','Selbst die minimale Besuchszeit überschreitet den Tag. Optionale Stopps prüfen.','Même le temps minimal de visite dépasse la journée. Revoir les étapes facultatives.','Nem o tempo mínimo de visita cabe no dia. Reveja as paragens opcionais.','Nemmeno il tempo minimo delle visite rientra nella giornata. Rivedi le tappe facoltative.'),
    maxTight:localized('Las visitas podrían requerir menos tiempo; faltan desplazamientos y pausas.','Visits may need to be shorter; travel and breaks are still missing.','Besuche müssen eventuell kürzer sein; Fahrten und Pausen fehlen noch.','Les visites devront peut-être être raccourcies ; trajets et pauses restent à calculer.','As visitas poderão ter de ser mais curtas; faltam deslocações e pausas.','Le visite potrebbero dover essere più brevi; mancano tragitti e pause.'),
    routePending:localized('No confirma que todas las paradas quepan: faltan desplazamientos, pausas, acceso y reservas.','Does not confirm all stops fit: travel, breaks, access and bookings remain to be checked.','Noch keine Bestätigung: Fahrten, Pausen, Zugang und Buchungen sind zu prüfen.','Toutes les étapes ne sont pas encore confirmées : trajets, pauses, accès et réservations à vérifier.','Não confirma que todas as paragens cabem: faltam deslocações, pausas, acesso e reservas.','Non conferma che tutte le tappe rientrino: tragitti, pause, accesso e prenotazioni da verificare.'),
    protect:localized('No quiero perderme esta parada','Must include this stop','Diesen Stopp nicht verpassen','Ne pas manquer cette étape','Não quero perder esta paragem','Non voglio perdere questa tappa'),
    protected:localized('Imprescindible para mí','Must include for me','Für mich unverzichtbar','Indispensable pour moi','Imprescindível para mim','Indispensabile per me'),
    protectedCount:localized('Prioridades personales','Personal priorities','Persönliche Prioritäten','Priorités personnelles','Prioridades pessoais','Priorità personali'),
    room:localized('Tiempo restante para traslados y pausas, antes de validarlos','Time left for travel and breaks, before validation','Restzeit für Fahrten und Pausen, noch ungeprüft','Temps restant pour trajets et pauses, avant validation','Tempo restante para deslocações e pausas, antes da validação','Tempo rimanente per tragitti e pause, prima della verifica'),
    excess:localized('Las visitas por sí solas superan el tiempo disponible','Visits alone exceed the available time','Besuche allein überschreiten die verfügbare Zeit','Les visites seules dépassent le temps disponible','Só as visitas excedem o tempo disponível','Le sole visite superano il tempo disponibile'),
    noOptional:localized('Las paradas seleccionadas están protegidas; revisa tiempos, fecha o selección.','Selected stops are protected; review timings, date or selection.','Ausgewählte Stopps sind geschützt; Zeiten, Datum oder Auswahl prüfen.','Les étapes choisies sont protégées ; revoyez horaires, date ou choix.','As paragens selecionadas estão protegidas; reveja horários, data ou seleção.','Le tappe scelte sono protette; rivedi orari, data o selezione.'),
    services:localized('Por investigar: baños, combustible, estacionamiento, comida y alertas.','To check: restrooms, fuel, parking, food and alerts.','Zu prüfen: Toiletten, Kraftstoff, Parken, Essen und Warnungen.','À vérifier : toilettes, carburant, stationnement, repas et alertes.','A verificar: casas de banho, combustível, estacionamento, refeições e alertas.','Da verificare: servizi igienici, carburante, parcheggio, pasti e avvisi.')
  };
  const corridorStop=(id,name,labels,minutes,priority,source,requiresReservation=false)=>({id,name,labelByLanguage:labels,minutes,priority,source,requiresReservation});
  const reykjanesCorridor={version:1,topology:'round_trip_circuit',returnToBase:true,routeName:'Reykjanes',stops:[
    corridorStop('gardskagi','Garðskagi Lighthouses',localized('Faros de Garðskagi','Garðskagi Lighthouses','Leuchttürme Garðskagi','Phares de Garðskagi','Faróis de Garðskagi','Fari di Garðskagi'),[20,30],'optional','https://www.visitreykjanes.is/en/place/the-lighthouse-on-gardskagi'),
    corridorStop('bridge-between-continents','Bridge Between Continents',localized('Puente entre Continentes','Bridge Between Continents','Brücke zwischen den Kontinenten','Pont entre les continents','Ponte entre Continentes','Ponte tra i continenti'),[20,30],'core','https://www.visitreykjanes.is/en/place/bridge-between-continents'),
    corridorStop('gunnuhver','Gunnuhver',localized('Gunnuhver','Gunnuhver','Gunnuhver','Gunnuhver','Gunnuhver','Gunnuhver'),[30,45],'core','https://www.visitreykjanes.is/en/place/gunnuhver'),
    corridorStop('reykjanesviti','Reykjanes Lighthouse',localized('Faro de Reykjanes','Reykjanes Lighthouse','Leuchtturm Reykjanes','Phare de Reykjanes','Farol de Reykjanes','Faro di Reykjanes'),[20,30],'core','https://www.visitreykjanes.is/en/moya/toy/index/place/reykjanes-lighthouse'),
    corridorStop('brimketill','Brimketill',localized('Brimketill','Brimketill','Brimketill','Brimketill','Brimketill','Brimketill'),[15,30],'optional','https://www.visitreykjanes.is/en/destinations/nature/scenic-nature/brimketill'),
    corridorStop('blue-lagoon','Blue Lagoon',localized('Blue Lagoon','Blue Lagoon','Blaue Lagune','Blue Lagoon','Lagoa Azul','Laguna Blu'),[120,180],'optional','https://www.bluelagoon.com/en/opening-hours',true),
    corridorStop('seltun','Seltún',localized('Seltún','Seltún','Seltún','Seltún','Seltún','Seltún'),[30,45],'optional','https://www.visitreykjanes.is/en/place/seltun'),
    corridorStop('kleifarvatn','Kleifarvatn',localized('Lago Kleifarvatn','Lake Kleifarvatn','See Kleifarvatn','Lac Kleifarvatn','Lago Kleifarvatn','Lago Kleifarvatn'),[15,30],'optional','https://www.visitreykjanes.is/en/destinations/nature/scenic-nature/kleifarvatn')
  ],safetySources:['https://safetravel.is/','https://umferdin.is/en'],serviceNeeds:['restrooms','fuel','parking','meal','safety']};
  // Checked against the official visitor sites. Durations and relative priorities are planning estimates, never reservations.
  const montserratSource='https://tickets.montserratvisita.com/en/357-tickets/10938-visit-montserrat/info',montserratNature='https://www.montserratvisita.com/en/nature/funiculars',gironaSource='https://girona.cat/turisme/eng/monuments.php';
  const categorizedStop=(id,name,labels,minutes,priority,source,categories,reservation=false)=>({...corridorStop(id,name,labels,minutes,priority,source,reservation),categories});
  const montserratCorridor={version:1,topology:'destination_visit',returnToBase:true,routeName:'Montserrat',stops:[
    categorizedStop('montserrat-basilica','Basílica de Montserrat',localized('Basílica de Montserrat','Montserrat Basilica','Basilika von Montserrat','Basilique de Montserrat','Basílica de Montserrat','Basilica di Montserrat'),[45,75],'core',montserratSource,['architecture','heritage','imperdibles'],true),
    categorizedStop('montserrat-open-air','Open-air museum',localized('Museo al aire libre','Open-air museum','Freilichtmuseum','Musée en plein air','Museu ao ar livre','Museo all’aperto'),[30,60],'optional',montserratSource,['culture','art']),
    categorizedStop('montserrat-museum','Museu de Montserrat',localized('Museo de Montserrat','Montserrat Museum','Museum von Montserrat','Musée de Montserrat','Museu de Montserrat','Museo di Montserrat'),[45,90],'optional',montserratSource,['museum','art']),
    categorizedStop('sant-joan','Sant Joan / Pla de les Taràntules',localized('Sant Joan y miradores','Sant Joan and viewpoints','Sant Joan und Aussichtspunkte','Sant Joan et belvédères','Sant Joan e miradouros','Sant Joan e belvedere'),[60,90],'core',montserratNature,['nature','imperdibles'])
  ],safetySources:[montserratNature,montserratSource],serviceNeeds:['restrooms','meal','safety']};
  const gironaCorridor={version:1,topology:'destination_visit',returnToBase:true,routeName:'Girona',stops:[
    categorizedStop('onyar','Cases de l’Onyar',localized('Casas del Onyar','Onyar river houses','Häuser am Onyar','Maisons de l’Onyar','Casas do Onyar','Case dell’Onyar'),[20,40],'core',gironaSource,['architecture','urban','imperdibles']),
    categorizedStop('call','El Call',localized('Barrio judío','Jewish Quarter','Jüdisches Viertel','Quartier juif','Bairro judeu','Quartiere ebraico'),[45,75],'core','https://www.girona.cat/turisme/eng/monuments_call.php',['history','heritage','imperdibles']),
    categorizedStop('girona-cathedral','Catedral de Girona',localized('Catedral de Girona','Girona Cathedral','Kathedrale von Girona','Cathédrale de Gérone','Catedral de Girona','Cattedrale di Girona'),[45,75],'core',gironaSource,['architecture','heritage','imperdibles']),
    categorizedStop('arab-baths','Banys Àrabs',localized('Baños árabes','Arab Baths','Arabische Bäder','Bains arabes','Banhos árabes','Bagni arabi'),[20,40],'optional',gironaSource,['history','architecture']),
    categorizedStop('medieval-walls','Muralles de Girona',localized('Murallas medievales','Medieval walls','Mittelalterliche Mauern','Remparts médiévaux','Muralhas medievais','Mura medievali'),[45,75],'core',gironaSource,['history','heritage','imperdibles']),
    categorizedStop('rambla','Rambla de la Llibertat',localized('Rambla de la Llibertat','Rambla de la Llibertat','Rambla de la Llibertat','Rambla de la Llibertat','Rambla de la Llibertat','Rambla de la Llibertat'),[20,40],'optional',gironaSource,['urban','food'])
  ],safetySources:[gironaSource],serviceNeeds:['restrooms','meal']};
  const ice='https://www.visiticeland.com/';
  const spain='https://www.spain.info/en/discover-spain/excursions-from-barcelona/';
  const entry=(id,name,description,minutes,options={})=>({id,name,description,minutes,...options});
  const cities=[
    {id:'IS-reykjavik',countryCode:'IS',aliases:['reykjavik','reykjavík'],modes:['car','tour'],source:ice,attractions:[
      entry('hallgrimskirkja','Hallgrímskirkja',localized('Iglesia emblemática y vistas urbanas.','Landmark church and city views.','Markante Kirche und Stadtblick.','Église emblématique et vues urbaines.','Igreja emblemática e vistas urbanas.','Chiesa simbolo e panorami urbani.'),[45,75],{category:'architecture'}),
      entry('harpa','Harpa',localized('Sala de conciertos de arquitectura contemporánea.','Concert hall with contemporary architecture.','Konzerthaus mit moderner Architektur.','Salle de concert à l’architecture contemporaine.','Sala de concertos de arquitetura contemporânea.','Sala concerti di architettura contemporanea.'),[30,60],{category:'culture'}),
      entry('perlan','Perlan',localized('Exposiciones sobre la naturaleza islandesa.','Exhibitions on Icelandic nature.','Ausstellungen zur Natur Islands.','Expositions sur la nature islandaise.','Exposições sobre a natureza islandesa.','Mostre sulla natura islandese.'),[120,180],{category:'museum'}),
      entry('sun-voyager','Sólfar / Sun Voyager',localized('Escultura frente al mar con vistas a la bahía.','Waterfront sculpture with bay views.','Skulptur am Wasser mit Blick auf die Bucht.','Sculpture en bord de mer et vue sur la baie.','Escultura à beira-mar com vista para a baía.','Scultura sul mare con vista sulla baia.'),[20,40],{category:'architecture'}),
      entry('whales','Whale watching',localized('Salida al mar para observar cetáceos; avistamientos no garantizados.','Boat outing to observe cetaceans; sightings not guaranteed.','Bootsausflug zur Walbeobachtung; Sichtungen nicht garantiert.','Sortie en mer pour observer les cétacés ; sans garantie.','Passeio marítimo para observar cetáceos; sem garantia.','Uscita in mare per osservare cetacei; avvistamenti non garantiti.'),[180,240],{category:'wildlife',preferredMonths:[4,5,6,7,8,9],conditional:true,source:ice+'article/whale-watching/'}),
      entry('aurora','Aurora borealis',localized('Oportunidad nocturna dependiente de oscuridad y cielo despejado.','Night opportunity dependent on darkness and clear skies.','Nachtchance bei Dunkelheit und klarem Himmel.','Possibilité nocturne dépendant de l’obscurité et du ciel.','Oportunidade noturna dependente de escuridão e céu limpo.','Opportunità notturna con oscurità e cielo sereno.'),[120,240],{category:'nature',months:[9,10,11,12,1,2,3,4],conditional:true,night:true,source:ice+'article/northern-lights-in-iceland/'})
    ],excursions:[
      entry('golden-circle','Golden Circle',localized('Circuito de Þingvellir, Geysir y Gullfoss.','Circuit of Þingvellir, Geysir and Gullfoss.','Rundfahrt zu Þingvellir, Geysir und Gullfoss.','Circuit de Þingvellir, Geysir et Gullfoss.','Circuito de Þingvellir, Geysir e Gullfoss.','Circuito di Þingvellir, Geysir e Gullfoss.'),[390,480],{modes:['car','tour'],conditional:true,source:'https://www.re.is/tour/golden-circle-direct/'}),
      entry('south-coast','South Coast / Vík',localized('Cascadas, costa volcánica y paisajes del sur.','Waterfalls, volcanic coastline and southern landscapes.','Wasserfälle, Vulkanküste und südliche Landschaften.','Cascades, côte volcanique et paysages du sud.','Cachoeiras, costa vulcânica e paisagens do sul.','Cascate, costa vulcanica e paesaggi meridionali.'),[600,660],{modes:['car','tour'],conditional:true,source:ice}),
      entry('reykjanes','Reykjanes / Blue Lagoon',localized('Península volcánica y baños geotérmicos; verifica acceso.','Volcanic peninsula and geothermal baths; verify access.','Vulkanhalbinsel und Thermalbäder; Zugang prüfen.','Péninsule volcanique et bains géothermiques ; vérifier l’accès.','Península vulcânica e banhos geotérmicos; confirme acesso.','Penisola vulcanica e terme geotermiche; verifica l’accesso.'),[240,540],{modes:['car','tour'],conditional:true,source:ice,corridor:reykjanesCorridor}),
      entry('snaefellsnes','Snæfellsnes',localized('Kirkjufell, pueblos costeros y paisajes del oeste.','Kirkjufell, coastal villages and western landscapes.','Kirkjufell, Küstenorte und Landschaften im Westen.','Kirkjufell, villages côtiers et paysages de l’ouest.','Kirkjufell, vilas costeiras e paisagens do oeste.','Kirkjufell, borghi costieri e paesaggi occidentali.'),[660,720],{modes:['car','tour'],conditional:true,source:'https://adventures.is/iceland/day-tours/sightseeing-tours/snaefellsnes-peninsula-small-group-tour/'}),
      entry('akureyri','Akureyri',localized('Norte de Islandia; cinco horas por carretera por trayecto. Valora pernoctar o consultar vuelos.','Northern Iceland; five hours each way by road. Consider an overnight stay or check flights.','Nordisland; fünf Stunden je Richtung mit dem Auto. Übernachtung oder Flug prüfen.','Nord de l’Islande ; cinq heures de route par trajet. Envisager une nuit ou un vol.','Norte da Islândia; cinco horas de carro por trecho. Considere pernoite ou voo.','Islanda settentrionale; cinque ore di auto per tratta. Valuta pernottamento o volo.'),[600,840],{modes:['plane','car'],extension:true,source:ice+'the-regions/the-north/'}),
      entry('landmannalaugar','Landmannalaugar',localized('Montañas de colores y senderismo; accesos de las Tierras Altas sujetos a apertura.','Colorful mountains and hiking; Highland access subject to opening.','Bunte Berge und Wandern; Hochlandzugang nach Öffnung.','Montagnes colorées et randonnée ; accès aux Hautes Terres selon ouverture.','Montanhas coloridas e trilhas; acesso às Terras Altas sujeito à abertura.','Montagne colorate ed escursioni; accesso agli altopiani soggetto ad apertura.'),[720,840],{modes:['tour','car'],months:[6,7,8,9],conditional:true,source:'https://safetravel.is/driving/summer/highland-driving/'})
    ],areas:[
      entry('midborg','Miðborg',localized('Centro caminable, restaurantes y atractivos urbanos.','Walkable center, restaurants and urban sights.','Fußläufiges Zentrum, Restaurants und Sehenswürdigkeiten.','Centre accessible à pied, restaurants et sites urbains.','Centro acessível a pé, restaurantes e atrações urbanas.','Centro percorribile a piedi, ristoranti e attrazioni.'),null,{modes:['walk','tour']}),
      entry('laugardalur','Laugardalur',localized('Zona residencial para valorar si priorizas el automóvil y el acceso a parques.','Residential area worth considering if prioritizing a car and parks.','Wohnviertel für Auto und Parkzugang.','Quartier résidentiel à considérer pour la voiture et les parcs.','Área residencial a considerar se prioriza carro e parques.','Zona residenziale da valutare se privilegi auto e parchi.'),null,{modes:['car']})
    ],guidance:{
      transport:localized('Para circuitos, compara automóvil y tour. En invierno, verifica carreteras, clima y tu experiencia de conducción.','For circuits, compare a car and a tour. In winter, check roads, weather and your driving experience.','Für Rundfahrten Auto und Tour vergleichen. Im Winter Straßen, Wetter und Fahrerfahrung prüfen.','Pour les circuits, comparez voiture et excursion. En hiver, vérifiez routes, météo et expérience.','Para circuitos, compare carro e excursão. No inverno, verifique estradas, clima e experiência.','Per i circuiti confronta auto e tour. In inverno verifica strade, meteo ed esperienza.'),
      season:localized('Auroras: meses oscuros. Ballenas: primavera a otoño es más favorable. Comprueba condiciones reales antes de salir.','Auroras: dark months. Whales: spring through autumn is more favorable. Check actual conditions before departure.','Polarlichter: dunkle Monate. Wale: Frühjahr bis Herbst günstiger. Aktuelle Bedingungen vor Abfahrt prüfen.','Aurores : mois sombres. Baleines : printemps à automne plus favorable. Vérifiez les conditions avant de partir.','Auroras: meses escuros. Baleias: primavera a outono mais favorável. Verifique condições reais.','Aurore: mesi bui. Balene: primavera-autunno più favorevole. Verifica le condizioni reali.'),
      lodging:localized('Prioriza el centro si caminarás; si harás varios circuitos, compara estacionamiento, salida hacia carretera y recogida de tours.','Prioritize downtown for walking; for circuits compare parking, road access and tour pickup.','Beim Gehen Zentrum bevorzugen; für Rundfahrten Parken, Straßenanbindung und Abholung vergleichen.','Privilégiez le centre à pied ; comparez parking, accès routier et prise en charge pour les circuits.','Priorize o centro a pé; para circuitos compare estacionamento, acesso rodoviário e recolha.','Privilegia il centro a piedi; per i circuiti confronta parcheggio, accesso stradale e prelievo.')
    }},
    {id:'ES-barcelona',countryCode:'ES',aliases:['barcelona'],modes:['walk','public','train'],source:'https://www.barcelonaturisme.com/',attractions:[
      entry('sagrada','Sagrada Família',localized('Basílica de Gaudí; reserva anticipada aconsejable.','Gaudí’s basilica; advance booking advisable.','Gaudís Basilika; Vorabreservierung ratsam.','Basilique de Gaudí ; réservation conseillée.','Basílica de Gaudí; reserva antecipada aconselhável.','Basilica di Gaudí; prenotazione consigliata.'),[90,150],{category:'architecture',categories:['architecture','imperdibles'],source:'https://sagradafamilia.org/'}),
      entry('park-guell','Park Güell',localized('Parque monumental con mosaicos y vistas.','Monumental park with mosaics and views.','Monumentaler Park mit Mosaiken und Ausblicken.','Parc monumental, mosaïques et vues.','Parque monumental com mosaicos e vistas.','Parco monumentale con mosaici e panorami.'),[90,150],{category:'architecture',categories:['architecture','imperdibles'],source:'https://parkguell.barcelona/'}),
      entry('casa-batllo','Casa Batlló',localized('Casa modernista con interiores de Gaudí.','Modernist house with Gaudí interiors.','Modernistisches Haus mit Gaudí-Interieur.','Maison moderniste aux intérieurs de Gaudí.','Casa modernista com interiores de Gaudí.','Casa modernista con interni di Gaudí.'),[60,120],{category:'architecture',categories:['architecture','imperdibles']}),
      entry('gothic','Barri Gòtic',localized('Calles medievales y plazas del centro histórico.','Medieval streets and squares in the old town.','Mittelalterliche Gassen und Plätze der Altstadt.','Ruelles médiévales et places de la vieille ville.','Ruas medievais e praças do centro histórico.','Vie medievali e piazze del centro storico.'),[90,180],{category:'history'}),
      entry('boqueria','La Boqueria',localized('Mercado tradicional de productos y gastronomía.','Traditional food and produce market.','Traditioneller Lebensmittelmarkt.','Marché traditionnel de produits alimentaires.','Mercado tradicional de alimentos.','Mercato tradizionale di prodotti alimentari.'),[45,90],{category:'food'}),
      entry('montjuic','Montjuïc',localized('Jardines, museos y miradores en una colina.','Hilltop gardens, museums and viewpoints.','Gärten, Museen und Aussichtspunkte auf dem Hügel.','Jardins, musées et belvédères sur une colline.','Jardins, museus e miradouros numa colina.','Giardini, musei e belvedere sulla collina.'),[120,240],{category:'nature'})
    ],excursions:[
      entry('montserrat','Montserrat',localized('Montaña, monasterio y senderos panorámicos.','Mountain, monastery and scenic trails.','Berg, Kloster und Panoramawanderwege.','Montagne, monastère et sentiers panoramiques.','Montanha, mosteiro e trilhas panorâmicas.','Montagna, monastero e sentieri panoramici.'),[360,540],{modes:['train','car','tour'],categories:['nature','heritage'],source:spain,corridor:montserratCorridor}),
      entry('girona','Girona',localized('Casco medieval, murallas y río Onyar.','Medieval old town, walls and Onyar river.','Mittelalterliche Altstadt, Mauern und Onyar.','Vieille ville médiévale, remparts et Onyar.','Centro medieval, muralhas e rio Onyar.','Centro medievale, mura e fiume Onyar.'),[300,540],{modes:['train','car','tour'],categories:['history','heritage'],source:spain,corridor:gironaCorridor}),
      entry('sitges','Sitges',localized('Playas, casco antiguo y paseo marítimo.','Beaches, old town and waterfront.','Strände, Altstadt und Uferpromenade.','Plages, vieille ville et promenade maritime.','Praias, centro histórico e passeio marítimo.','Spiagge, centro storico e lungomare.'),[240,480],{modes:['train','car'],source:spain}),
      entry('costa-brava','Costa Brava',localized('Calas y pueblos costeros; selecciona un circuito concreto.','Coves and coastal villages; choose a specific circuit.','Buchten und Küstendörfer; konkrete Route wählen.','Criques et villages côtiers ; choisir un circuit précis.','Enseadas e vilas costeiras; escolha circuito específico.','Calette e borghi costieri; scegli un circuito preciso.'),[480,660],{modes:['car','tour'],conditional:true,source:spain})
    ],areas:[
      entry('eixample','Eixample',localized('Equilibrio entre conexiones y visitas urbanas.','Balance of connections and city sights.','Ausgewogen zwischen Anbindung und Stadtbesichtigungen.','Équilibre entre connexions et visites urbaines.','Equilíbrio entre ligações e visitas urbanas.','Equilibrio tra collegamenti e visite urbane.'),null,{modes:['public','walk']}),
      entry('gothic-area','Barri Gòtic',localized('Centro histórico para explorar caminando.','Old town for exploring on foot.','Altstadt für Erkundungen zu Fuß.','Vieille ville à découvrir à pied.','Centro histórico para explorar a pé.','Centro storico da esplorare a piedi.'),null,{modes:['walk']}),
      entry('sants','Sants',localized('Conveniente para conexiones ferroviarias.','Convenient for railway connections.','Praktisch für Zugverbindungen.','Pratique pour les correspondances ferroviaires.','Conveniente para ligações ferroviárias.','Comodo per i collegamenti ferroviari.'),null,{modes:['train','public']})
    ],guidance:{
      transport:localized('Caminar y transporte público suelen ser prácticos; compara tren y tours para excursiones.','Walking and public transport are often practical; compare trains and tours for excursions.','Fußwege und ÖPNV sind oft praktisch; Zug und Tour für Ausflüge vergleichen.','Marche et transports publics sont souvent pratiques ; comparez trains et excursions.','Caminhar e transporte público costumam ser práticos; compare trem e tours.','Camminare e trasporto pubblico sono spesso pratici; confronta treno e tour.'),
      season:localized('Comprueba horarios, cierres y reservas según tus fechas.','Check opening hours, closures and reservations for your dates.','Öffnungszeiten, Schließtage und Reservierungen prüfen.','Vérifiez horaires, fermetures et réservations selon vos dates.','Confira horários, encerramentos e reservas nas suas datas.','Verifica orari, chiusure e prenotazioni per le date.'),
      lodging:localized('Compara zonas según tus imprescindibles y estaciones. No se comprueba disponibilidad ni precio.','Compare areas against must-sees and stations. Availability and price are not checked.','Viertel nach Highlights und Bahnhöfen vergleichen. Verfügbarkeit und Preis ungeprüft.','Comparez les quartiers selon les sites et gares. Disponibilité et prix non vérifiés.','Compare áreas segundo atrações e estações. Disponibilidade e preço não verificados.','Confronta zone secondo attrazioni e stazioni. Disponibilità e prezzo non verificati.')
    }}
    ,{id:'FI-rovaniemi',countryCode:'FI',aliases:['rovaniemi'],modes:['public','car','tour'],source:'https://www.visitrovaniemi.fi/see-do/sights-and-attractions/',attractions:[
      entry('santa-village','Santa Claus Village',localized('Cruza el Círculo Polar Ártico y explora el pueblo de Santa Claus.','Cross the Arctic Circle and explore Santa Claus Village.','Überquere den Polarkreis und erkunde das Weihnachtsmanndorf.','Traversez le cercle polaire arctique et explorez le village du Père Noël.','Cruze o Círculo Polar Ártico e explore a vila do Papai Noel.','Attraversa il Circolo Polare Artico ed esplora il villaggio di Babbo Natale.'),[120,240],{category:'culture',source:'https://www.visitrovaniemi.fi/santa-claus-village-at-the-arctic-circle/'}),
      entry('arktikum','Arktikum',localized('Museo y centro científico sobre Laponia y el Ártico.','Museum and science centre about Lapland and the Arctic.','Museum und Wissenschaftszentrum über Lappland und die Arktis.','Musée et centre scientifique sur la Laponie et l’Arctique.','Museu e centro científico sobre a Lapônia e o Ártico.','Museo e centro scientifico sulla Lapponia e l’Artico.'),[90,150],{category:'museum'}),
      entry('korundi','Korundi',localized('Centro cultural con arte contemporáneo y conciertos.','Cultural centre with contemporary art and concerts.','Kulturzentrum mit zeitgenössischer Kunst und Konzerten.','Centre culturel d’art contemporain et de concerts.','Centro cultural com arte contemporânea e concertos.','Centro culturale con arte contemporanea e concerti.'),[60,120],{category:'culture'}),
      entry('husky','Husky sledding',localized('Paseo en trineo de huskies; depende de la nieve y las condiciones del operador.','Husky sled ride; depends on snow and operator conditions.','Huskyschlittenfahrt; abhängig von Schnee und Anbieter.','Balade en traîneau à chiens ; dépend de la neige et de l’opérateur.','Passeio de trenó com huskies; depende da neve e do operador.','Giro in slitta con husky; dipende da neve e operatore.'),[120,240],{category:'wildlife',months:[11,12,1,2,3,4],conditional:true,source:'https://www.visitrovaniemi.fi/santa-claus-village-at-the-arctic-circle/'}),
      entry('reindeer','Reindeer sleigh ride',localized('Experiencia en trineo de renos; confirma nieve, bienestar animal y duración.','Reindeer sleigh experience; check snow, animal welfare and duration.','Rentierschlittenfahrt; Schnee, Tierwohl und Dauer prüfen.','Balade en traîneau à rennes ; vérifier neige, bien-être animal et durée.','Passeio de trenó de renas; confirme neve, bem-estar animal e duração.','Giro in slitta con renne; verifica neve, benessere animale e durata.'),[60,180],{category:'wildlife',months:[11,12,1,2,3,4],conditional:true,source:'https://www.visitrovaniemi.fi/santa-claus-village-at-the-arctic-circle/'}),
      entry('aurora','Aurora borealis',localized('Salida nocturna para observar auroras; depende de nubosidad y actividad solar.','Night outing to observe auroras; depends on clouds and solar activity.','Nachtausflug für Polarlichter; abhängig von Wolken und Sonnenaktivität.','Sortie nocturne pour les aurores ; dépend des nuages et de l’activité solaire.','Saída noturna para auroras; depende de nuvens e atividade solar.','Uscita notturna per le aurore; dipende da nuvole e attività solare.'),[180,300],{category:'nature',months:[8,9,10,11,12,1,2,3,4],conditional:true,night:true,source:'https://www.visitrovaniemi.fi/seasons/northern-lights-season/'})
    ],excursions:[
      entry('ranua','Ranua Wildlife Park',localized('Parque de fauna ártica en el bosque; traslado y visita de varias horas.','Arctic wildlife park in the forest; allow several hours for travel and visit.','Arktischer Tierpark im Wald; mehrere Stunden für Fahrt und Besuch einplanen.','Parc animalier arctique en forêt ; prévoir plusieurs heures de trajet et visite.','Parque de fauna ártica na floresta; reserve várias horas para deslocamento e visita.','Parco faunistico artico nel bosco; prevedi diverse ore per viaggio e visita.'),[360,540],{modes:['car','tour'],conditional:true,source:'https://www.visitrovaniemi.fi/attraction/ranua-wildlife-park/'})
    ],areas:[
      entry('centre','Rovaniemi centre',localized('Base práctica para comer, caminar y acceder a excursiones.','Practical base for dining, walking and excursions.','Praktischer Ausgangspunkt für Essen, Spaziergänge und Ausflüge.','Base pratique pour manger, marcher et partir en excursion.','Base prática para refeições, caminhadas e excursões.','Base pratica per mangiare, camminare ed escursioni.'),null,{modes:['walk','public','tour']}),
      entry('arctic-circle','Arctic Circle / Santa Claus Village',localized('Cerca de actividades navideñas; compara traslados al centro.','Near Christmas attractions; compare transfers to downtown.','Nahe Weihnachtsattraktionen; Transfers ins Zentrum vergleichen.','Proche des attractions de Noël ; comparer les trajets vers le centre.','Perto das atrações natalinas; compare traslados ao centro.','Vicino alle attrazioni natalizie; confronta trasferimenti in centro.'),null,{modes:['public','car','tour']})
    ],guidance:{
      transport:localized('Compara autobús, coche y tours con recogida. En invierno revisa clima y carreteras.','Compare bus, car and pickup tours. Check winter weather and roads.','Bus, Auto und Abholtouren vergleichen. Im Winter Wetter und Straßen prüfen.','Comparez bus, voiture et excursions avec prise en charge. Vérifiez météo et routes en hiver.','Compare ônibus, carro e passeios com coleta. Verifique clima e estradas no inverno.','Confronta autobus, auto e tour con prelievo. Verifica meteo e strade in inverno.'),
      season:localized('Auroras de finales de agosto a principios de abril según condiciones; los trineos dependen de nieve.','Auroras from late August to early April subject to conditions; sledding depends on snow.','Polarlichter Ende August bis Anfang April je nach Bedingungen; Schlittenfahrten hängen vom Schnee ab.','Aurores de fin août à début avril selon conditions ; traîneaux selon enneigement.','Auroras do fim de agosto ao início de abril conforme condições; trenós dependem da neve.','Aurore da fine agosto a inizio aprile secondo condizioni; slitte dipendenti dalla neve.'),
      lodging:localized('Compara centro, Círculo Polar y alojamientos fuera de la ciudad según recogidas, transporte y oscuridad.','Compare downtown, Arctic Circle and outlying lodging for pickups, transport and darkness.','Zentrum, Polarkreis und Unterkünfte außerhalb nach Abholung, Verkehr und Dunkelheit vergleichen.','Comparez centre, cercle polaire et hébergement extérieur selon navettes, transport et obscurité.','Compare centro, Círculo Polar e arredores conforme transporte, coleta e escuridão.','Confronta centro, Circolo Polare e alloggi esterni per trasporti, prelievi e oscurità.')
    }}

  ];
  cities.push(...[
  {
    "id": "FR-paris",
    "countryCode": "FR",
    "aliases": [
      "Paris",
      "París",
      "Parigi"
    ],
    "source": "https://parisjetaime.com/eng/article/the-essentials-a264",
    "modes": [
      "walk",
      "public",
      "tour"
    ],
    "attractions": [
      {
        "id": "eiffel",
        "name": "Tour Eiffel",
        "category": "architecture",
        "minutes": [
          60,
          120
        ],
        "description": {
          "es": "Torre emblemática con vistas del Sena.",
          "en": "Iconic tower overlooking the Seine.",
          "de": "Wahrzeichen mit Blick auf die Seine.",
          "fr": "Tour emblématique avec vue sur la Seine.",
          "pt": "Torre icônica com vista para o Sena.",
          "it": "Torre iconica con vista sulla Senna."
        }
      },
      {
        "id": "louvre",
        "name": "Louvre",
        "category": "museum",
        "minutes": [
          120,
          240
        ],
        "description": {
          "es": "Museo de arte en un antiguo palacio.",
          "en": "Art museum in a former palace.",
          "de": "Kunstmuseum in einem ehemaligen Palast.",
          "fr": "Musée d’art dans un ancien palais.",
          "pt": "Museu de arte em um antigo palácio.",
          "it": "Museo d’arte in un antico palazzo."
        }
      },
      {
        "id": "notre-dame",
        "name": "Notre-Dame de Paris",
        "category": "history",
        "minutes": [
          45,
          90
        ],
        "description": {
          "es": "Catedral gótica de la Île de la Cité.",
          "en": "Gothic cathedral on the Île de la Cité.",
          "de": "Gotische Kathedrale auf der Île de la Cité.",
          "fr": "Cathédrale gothique de l’île de la Cité.",
          "pt": "Catedral gótica na Île de la Cité.",
          "it": "Cattedrale gotica sull’Île de la Cité."
        }
      },
      {
        "id": "montmartre",
        "name": "Montmartre",
        "category": "culture",
        "minutes": [
          90,
          150
        ],
        "description": {
          "es": "Barrio histórico de arte y calles en pendiente.",
          "en": "Historic arts district with hillside streets.",
          "de": "Historisches Künstlerviertel mit Hangstraßen.",
          "fr": "Quartier artistique historique aux rues en pente.",
          "pt": "Bairro artístico histórico com ruas íngremes.",
          "it": "Quartiere artistico storico con strade in salita."
        }
      }
    ],
    "excursions": [],
    "areas": [],
    "guidance": {
      "transport": {
        "es": "Compara desplazamientos a pie, transporte local y tours según tu recorrido.",
        "en": "Compare walking, local transport and tours for your route.",
        "de": "Vergleiche Fußwege, Nahverkehr und Touren für deine Route.",
        "fr": "Comparez marche, transports locaux et visites selon votre parcours.",
        "pt": "Compare caminhadas, transporte local e passeios para seu roteiro.",
        "it": "Confronta percorsi a piedi, trasporti locali e tour per il tuo itinerario."
      },
      "season": {
        "es": "Confirma horarios y condiciones antes de reservar.",
        "en": "Check schedules and conditions before booking.",
        "de": "Prüfe Zeiten und Bedingungen vor der Buchung.",
        "fr": "Vérifiez les horaires et conditions avant de réserver.",
        "pt": "Confirme horários e condições antes de reservar.",
        "it": "Verifica orari e condizioni prima di prenotare."
      },
      "lodging": {
        "es": "Elige una zona bien conectada con tus prioridades y traslados.",
        "en": "Choose an area well connected to your priorities and transfers.",
        "de": "Wähle eine Gegend mit guter Anbindung für deine Ziele und Transfers.",
        "fr": "Choisissez un quartier bien relié à vos priorités et transferts.",
        "pt": "Escolha uma área bem conectada às suas prioridades e traslados.",
        "it": "Scegli una zona ben collegata alle priorità e ai trasferimenti."
      }
    }
  },
  {
    "id": "JP-kyoto",
    "countryCode": "JP",
    "aliases": [
      "Kyoto",
      "Kioto",
      "Kyōto"
    ],
    "source": "https://www.kyoto.travel/en/getting-around/",
    "modes": [
      "walk",
      "public",
      "tour"
    ],
    "attractions": [
      {
        "id": "fushimi-inari",
        "name": "Fushimi Inari Taisha",
        "category": "culture",
        "minutes": [
          90,
          180
        ],
        "description": {
          "es": "Santuario con senderos entre puertas torii.",
          "en": "Shrine with paths lined by torii gates.",
          "de": "Schrein mit Wegen zwischen Torii-Toren.",
          "fr": "Sanctuaire aux sentiers bordés de torii.",
          "pt": "Santuário com caminhos entre portais torii.",
          "it": "Santuario con sentieri tra portali torii."
        }
      },
      {
        "id": "kiyomizu",
        "name": "Kiyomizu-dera",
        "category": "history",
        "minutes": [
          60,
          120
        ],
        "description": {
          "es": "Templo histórico en la ladera de Higashiyama.",
          "en": "Historic temple on the Higashiyama hillside.",
          "de": "Historischer Tempel am Higashiyama-Hang.",
          "fr": "Temple historique sur les hauteurs de Higashiyama.",
          "pt": "Templo histórico na encosta de Higashiyama.",
          "it": "Tempio storico sulle pendici di Higashiyama."
        }
      },
      {
        "id": "arashiyama",
        "name": "Arashiyama",
        "category": "nature",
        "minutes": [
          120,
          240
        ],
        "description": {
          "es": "Zona de paisajes fluviales y senderos de bambú.",
          "en": "District of river scenery and bamboo paths.",
          "de": "Gegend mit Flusslandschaften und Bambuswegen.",
          "fr": "Quartier de paysages fluviaux et de sentiers de bambou.",
          "pt": "Área de paisagens fluviais e trilhas de bambu.",
          "it": "Zona di paesaggi fluviali e sentieri di bambù."
        }
      },
      {
        "id": "nishiki",
        "name": "Nishiki Market",
        "category": "food",
        "minutes": [
          45,
          90
        ],
        "description": {
          "es": "Mercado de especialidades gastronómicas locales.",
          "en": "Market for local culinary specialties.",
          "de": "Markt mit lokalen kulinarischen Spezialitäten.",
          "fr": "Marché de spécialités culinaires locales.",
          "pt": "Mercado de especialidades culinárias locais.",
          "it": "Mercato di specialità gastronomiche locali."
        }
      }
    ],
    "excursions": [],
    "areas": [],
    "guidance": {
      "transport": {
        "es": "Compara desplazamientos a pie, transporte local y tours según tu recorrido.",
        "en": "Compare walking, local transport and tours for your route.",
        "de": "Vergleiche Fußwege, Nahverkehr und Touren für deine Route.",
        "fr": "Comparez marche, transports locaux et visites selon votre parcours.",
        "pt": "Compare caminhadas, transporte local e passeios para seu roteiro.",
        "it": "Confronta percorsi a piedi, trasporti locali e tour per il tuo itinerario."
      },
      "season": {
        "es": "Confirma horarios y condiciones antes de reservar.",
        "en": "Check schedules and conditions before booking.",
        "de": "Prüfe Zeiten und Bedingungen vor der Buchung.",
        "fr": "Vérifiez les horaires et conditions avant de réserver.",
        "pt": "Confirme horários e condições antes de reservar.",
        "it": "Verifica orari e condizioni prima di prenotare."
      },
      "lodging": {
        "es": "Elige una zona bien conectada con tus prioridades y traslados.",
        "en": "Choose an area well connected to your priorities and transfers.",
        "de": "Wähle eine Gegend mit guter Anbindung für deine Ziele und Transfers.",
        "fr": "Choisissez un quartier bien relié à vos priorités et transferts.",
        "pt": "Escolha uma área bem conectada às suas prioridades e traslados.",
        "it": "Scegli una zona ben collegata alle priorità e ai trasferimenti."
      }
    }
  },
  {
    "id": "PE-cusco",
    "countryCode": "PE",
    "aliases": [
      "Cusco",
      "Cuzco"
    ],
    "source": "https://www.peru.travel/es/atractivos/centro-historico-de-cusco",
    "modes": [
      "walk",
      "public",
      "tour"
    ],
    "attractions": [
      {
        "id": "plaza",
        "name": "Plaza de Armas",
        "category": "history",
        "minutes": [
          45,
          90
        ],
        "description": {
          "es": "Plaza central rodeada de arquitectura histórica.",
          "en": "Central square surrounded by historic architecture.",
          "de": "Zentraler Platz mit historischer Architektur.",
          "fr": "Place centrale entourée d’architecture historique.",
          "pt": "Praça central cercada de arquitetura histórica.",
          "it": "Piazza centrale circondata da architettura storica."
        }
      },
      {
        "id": "saqsaywaman",
        "name": "Saqsaywaman",
        "category": "history",
        "minutes": [
          90,
          150
        ],
        "description": {
          "es": "Complejo arqueológico inca con grandes muros de piedra.",
          "en": "Inca archaeological complex with massive stone walls.",
          "de": "Inka-Ausgrabungsstätte mit mächtigen Steinmauern.",
          "fr": "Complexe archéologique inca aux imposants murs de pierre.",
          "pt": "Complexo arqueológico inca com grandes muros de pedra.",
          "it": "Complesso archeologico inca con grandi mura in pietra."
        }
      }
    ],
    "excursions": [],
    "areas": [],
    "guidance": {
      "transport": {
        "es": "Compara desplazamientos a pie, transporte local y tours según tu recorrido.",
        "en": "Compare walking, local transport and tours for your route.",
        "de": "Vergleiche Fußwege, Nahverkehr und Touren für deine Route.",
        "fr": "Comparez marche, transports locaux et visites selon votre parcours.",
        "pt": "Compare caminhadas, transporte local e passeios para seu roteiro.",
        "it": "Confronta percorsi a piedi, trasporti locali e tour per il tuo itinerario."
      },
      "season": {
        "es": "Confirma horarios y condiciones antes de reservar.",
        "en": "Check schedules and conditions before booking.",
        "de": "Prüfe Zeiten und Bedingungen vor der Buchung.",
        "fr": "Vérifiez les horaires et conditions avant de réserver.",
        "pt": "Confirme horários e condições antes de reservar.",
        "it": "Verifica orari e condizioni prima di prenotare."
      },
      "lodging": {
        "es": "Elige una zona bien conectada con tus prioridades y traslados.",
        "en": "Choose an area well connected to your priorities and transfers.",
        "de": "Wähle eine Gegend mit guter Anbindung für deine Ziele und Transfers.",
        "fr": "Choisissez un quartier bien relié à vos priorités et transferts.",
        "pt": "Escolha uma área bem conectada às suas prioridades e traslados.",
        "it": "Scegli una zona ben collegata alle priorità e ai trasferimenti."
      }
    }
  }
]);
  const photoManifest=Object.freeze({
  "ES-barcelona/park-guell": {
    "title": "Barcelona - Parc Güell - Panorama View on Main square (Parc Güell) 1900-14 by Antoni Gaudí 04.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/83/Barcelona_-_Parc_G%C3%BCell_-_Panorama_View_on_Main_square_(Parc_G%C3%BCell)_1900-14_by_Antoni_Gaud%C3%AD_04.jpg/960px-Barcelona_-_Parc_G%C3%BCell_-_Panorama_View_on_Main_square_(Parc_G%C3%BCell)_1900-14_by_Antoni_Gaud%C3%AD_04.jpg",
    "author": "Txllxt TxllxT",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "subject": "Park Güell",
    "source": "https://commons.wikimedia.org/wiki/File:Barcelona_-_Parc_G%C3%BCell_-_Panorama_View_on_Main_square_(Parc_G%C3%BCell)_1900-14_by_Antoni_Gaud%C3%AD_04.jpg",
    "checkedOn": "2026-12-20"
  },
  "ES-barcelona/casa-batllo": {
    "title": "Casa Batlló, Barcelona.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Casa_Batll%C3%B3,_Barcelona.jpg/960px-Casa_Batll%C3%B3,_Barcelona.jpg",
    "author": "Teodoir",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "subject": "Casa Batlló",
    "source": "https://commons.wikimedia.org/wiki/File:Casa_Batll%C3%B3%2C_Barcelona.jpg",
    "checkedOn": "2026-12-20"
  },
  "ES-barcelona/boqueria": {
    "title": "Barcelona - Mercat de Sant Josep (la Boqueria) - Entrance.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Barcelona_-_Mercat_de_Sant_Josep_(la_Boqueria)_-_Entrance.jpg/960px-Barcelona_-_Mercat_de_Sant_Josep_(la_Boqueria)_-_Entrance.jpg",
    "author": "Didier Descouens",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "subject": "La Boqueria",
    "source": "https://commons.wikimedia.org/wiki/File:Barcelona_-_Mercat_de_Sant_Josep_(la_Boqueria)_-_Entrance.jpg",
    "checkedOn": "2026-12-20"
  },
"FR-paris/eiffel": {
    "title": "Paris eiffel.JPG",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/Paris_eiffel.JPG/250px-Paris_eiffel.JPG",
    "author": "Gisela huerta",
    "license": "CC0 1.0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    "subject": "Tour Eiffel",
    "source": "https://commons.wikimedia.org/wiki/File:Paris_eiffel.JPG",
    "checkedOn": "2026-12-20"
  },
  "JP-kyoto/fushimi-inari": {
    "title": "20181110 Fushimi Inari Torii 1.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/20181110_Fushimi_Inari_Torii_1.jpg/330px-20181110_Fushimi_Inari_Torii_1.jpg",
    "author": "Balon Greyjoy",
    "license": "CC0 1.0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    "subject": "Fushimi Inari Taisha",
    "source": "https://commons.wikimedia.org/wiki/File:20181110_Fushimi_Inari_Torii_1.jpg",
    "checkedOn": "2026-12-20"
  },
  "PE-cusco/plaza": {
    "title": "PLAZA DE ARMAS DE CUSCO.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/PLAZA_DE_ARMAS_DE_CUSCO.jpg/250px-PLAZA_DE_ARMAS_DE_CUSCO.jpg",
    "author": "RODRIGO1906",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "subject": "Plaza de Armas de Cusco",
    "source": "https://commons.wikimedia.org/wiki/File:PLAZA_DE_ARMAS_DE_CUSCO.jpg",
    "checkedOn": "2026-12-20"
  },
  "IS-reykjavik/hallgrimskirkja": {
    "title": "Hallgrimskirkja church view.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Hallgrimskirkja_church_view.jpg/500px-Hallgrimskirkja_church_view.jpg",
    "author": "Alberto Moreno",
    "license": "CC0 1.0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    "subject": "Hallgrímskirkja",
    "source": "https://commons.wikimedia.org/wiki/File:Hallgrimskirkja_church_view.jpg",
    "checkedOn": "2026-12-20"
  },
  "ES-barcelona/sagrada": {
    "title": "Fachada de la Sagrada Familia.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Fachada_de_la_Sagrada_Familia.jpg/500px-Fachada_de_la_Sagrada_Familia.jpg",
    "author": "CrisCoSe",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "subject": "Sagrada Família",
    "source": "https://commons.wikimedia.org/wiki/File:Fachada_de_la_Sagrada_Familia.jpg",
    "checkedOn": "2026-12-20"
  },
  "IS-reykjavik/golden-circle": {
    "title": "Gullfoss, Iceland 2013.JPG",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Gullfoss%2C_Iceland_2013.JPG/330px-Gullfoss%2C_Iceland_2013.JPG",
    "author": "Delusion23",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
    "subject": "Gullfoss",
    "source": "https://commons.wikimedia.org/wiki/File:Gullfoss%2C_Iceland_2013.JPG",
    "checkedOn": "2026-12-20"
  },
  "IS-reykjavik/south-coast": {
    "title": "Skógafoss Waterfall, Iceland, 20240720 1321 2984.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Sk%C3%B3gafoss_Waterfall%2C_Iceland%2C_20240720_1321_2984.jpg/500px-Sk%C3%B3gafoss_Waterfall%2C_Iceland%2C_20240720_1321_2984.jpg",
    "author": "Jakub Hałun",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
    "subject": "Skógafoss",
    "source": "https://commons.wikimedia.org/wiki/File:Sk%C3%B3gafoss_Waterfall%2C_Iceland%2C_20240720_1321_2984.jpg",
    "checkedOn": "2026-12-20"
  },
  "ES-barcelona/girona": {
    "title": "Girona Onyar 5.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Girona_Onyar_5.jpg/960px-Girona_Onyar_5.jpg",
    "author": "kallerna",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "subject": "Onyar, Girona",
    "source": "https://commons.wikimedia.org/wiki/File:Girona_Onyar_5.jpg",
    "checkedOn": "2026-12-20"
  },
  "FI-rovaniemi/santa-village": {
    "title": "Santa Claus Village 10.jpg",
    "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7d/Santa_Claus_Village_10.jpg/960px-Santa_Claus_Village_10.jpg",
    "author": "Moskenes",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "subject": "Santa Claus Village",
    "source": "https://commons.wikimedia.org/wiki/File:Santa_Claus_Village_10.jpg",
    "checkedOn": "2026-12-20"
  }
});
  function verifiedPhoto(city,item){
    const local=photoManifest[city?.id+'/'+item?.id], remote=item?.photo;
    // Remote photos may enter the planner only in a published city's approved
    // payload, with an exact city/item binding. Raw research evidence is not a photo.
    const p=local||(remote?.status==='ready'&&remote.cityId===city?.id&&remote.itemId===item?.id?remote:null);
    if(!p)return null;
    try{
      const image=new URL(p.url),source=new URL(p.source),license=new URL(p.licenseUrl);
      const licensePaths={'CC0 1.0':'/publicdomain/zero/1.0/','CC BY 4.0':'/licenses/by/4.0/','CC BY-SA 4.0':'/licenses/by-sa/4.0/','CC BY-SA 3.0':'/licenses/by-sa/3.0/'};
      if([image,source,license].some(u=>u.protocol!=='https:'||u.username||u.password)||!['thumb.wikimedia.org','upload.wikimedia.org'].includes(image.hostname)||source.hostname!=='commons.wikimedia.org'||!source.pathname.startsWith('/wiki/File:')||license.hostname!=='creativecommons.org'||license.pathname!==licensePaths[p.license]||typeof p.author!=='string'||!p.author.trim()||typeof p.subject!=='string'||!p.subject.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(p.checkedOn||''))return null;
    }catch(_){return null;}
    return p;
  }
  function photoFigure(city,item){
    const p=verifiedPhoto(city,item);if(!p)return null;
    const figure=make('figure',null,'sj-photo');const img=make('img');img.alt=p.subject;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
    const caption=make('figcaption');const author=make('a',p.subject+' · '+p.author);author.href=p.source;author.target='_blank';author.rel='noopener noreferrer';const license=make('a',p.license);license.href=p.licenseUrl;license.target='_blank';license.rel='noopener noreferrer';caption.append(author,document.createTextNode(' · '),license);
    figure.append(img,caption);img.onerror=()=>figure.remove();img.src=p.url;return figure;
  }
  // A city is registered only from the server's published catalog, with six
  // complete descriptions; never accept content or HTML from traveler input.
  const allowedCategories=new Set(Object.keys(copy.categories));
  const categoryIds=Object.freeze([...allowedCategories]);
  // Backward compatible single-category records; new records may carry multiple facets.
  function itemCategories(item,section){
    return [...new Set([item?.category,...(Array.isArray(item?.categories)?item.categories:[]),...(item?.months?.length||item?.preferredMonths?.length?['seasonal']:[]),...(section==='excursions'?['excursion']:section==='areas'?['lodging']:[])].filter(k=>allowedCategories.has(k)))];
  }
  function validCategories(item){
    return (!item.category||allowedCategories.has(item.category))&&(item.categories===undefined||(Array.isArray(item.categories)&&item.categories.length<=categoryIds.length&&new Set(item.categories).size===item.categories.length&&item.categories.every(k=>allowedCategories.has(k))));
  }
  function categoryOptions(items,section){
    const present=new Set(items.flatMap(item=>itemCategories(item,section)));
    return categoryIds.filter(k=>present.has(k));
  }
  function categoryFilter(items,lang,section){
    const filter=make('select');filter.setAttribute('aria-label',L(copy.all,lang));
    const all=make('option',L(copy.all,lang));all.value='';filter.append(all);
    for(const k of categoryOptions(items,section)){const o=make('option',L(copy.categories[k],lang));o.value=k;filter.append(o);}
    return filter;
  }
  function mountCategoryChips(panel,filter){
    if(!panel||!filter||!filter.options)return;
    const nav=make('div',null,'sj-category-chips');nav.setAttribute('role','group');nav.setAttribute('aria-label',filter.getAttribute('aria-label')||'');
    for(const option of Array.from(filter.options)){const b=make('button',option.textContent);b.type='button';b.setAttribute('aria-pressed',String(filter.value===option.value));b.onclick=()=>{filter.value=option.value;for(const btn of nav.children)btn.setAttribute('aria-pressed',String(btn===b));filter.dispatchEvent(new Event('change',{bubbles:true}));};nav.append(b);}
    filter.hidden=true;filter.after(nav);
  }
  const validText=x=>typeof x==='string'&&x.trim().length>0&&x.length<=700;
  const validSource=x=>{try{return new URL(x).protocol==='https:';}catch(_){return false;}};
  function registerCity(c,stay){
    if(!c||c.countryCode!==String(stay?.countryCode||'').toUpperCase()||!Array.isArray(c.aliases)||!c.aliases.some(a=>norm(a)===norm(stay?.place))||!validSource(c.source)||!/^([A-Z]{2})-[a-z0-9-]+$/.test(c.id)||!c.id.startsWith(c.countryCode+'-'))return null;
    if(!['attractions','excursions','areas'].every(k=>Array.isArray(c[k])&&c[k].length<=100)||!c.attractions.length)return null;
    const items=[...c.attractions,...c.excursions,...c.areas];
    if(items.some(i=>!i||typeof i!=='object'))return null;
    if(new Set(items.map(i=>i.id)).size!==items.length||!items.every(i=>i&&/^[a-z0-9-]+$/.test(i.id)&&validText(i.name)&&(!i.labelByLanguage||(typeof i.labelByLanguage==='object'&&!Array.isArray(i.labelByLanguage)&&Object.entries(i.labelByLanguage).every(([k,v])=>validLocale(k)&&validText(v))))&&LANGS.every(l=>validText(i.description?.[l]))&&(!i.source||validSource(i.source))&&validCategories(i)&&(!i.corridor||validCorridor(i.corridor))&&(!i.minutes||(Array.isArray(i.minutes)&&i.minutes.length===2&&i.minutes.every(m=>Number.isFinite(m)&&m>0&&m<=1440)&&i.minutes[0]<=i.minutes[1]))))return null;
    if(!['transport','season','lodging'].every(k=>LANGS.every(l=>validText(c.guidance?.[k]?.[l]))))return null;
    const existing=getCity(stay.place,stay.countryCode);if(existing)return existing;
    cities.push(c);return c;
  }
  const requests=new Map(), workingCatalog=new Map(), demandCapabilities=new Map(), fallbackDiscoveries=new Map();
  const requestKey=stay=>String(stay?.countryCode||'').toUpperCase()+'|'+norm(stay?.place);
  // Optional catalog calls never become a prerequisite for the builder. The
  // deadline covers fetch *and* JSON parsing, even if an adapter ignores abort.
  async function catalogJson(url,init,timeoutMs){
    if(typeof fetch!=='function')return null;
    let timer,controller;
    try{
      controller=typeof AbortController==='function'?new AbortController():null;
      const deadline=new Promise(resolve=>{timer=setTimeout(()=>{resolve(null);try{controller?.abort();}catch(_){}},timeoutMs);});
      const task=Promise.resolve().then(()=>fetch(url,{...init,...(controller?{signal:controller.signal}:{})})).then(r=>r?.ok?r.json():null).catch(()=>null);
      return await Promise.race([task,deadline]);
    }catch(_){return null;}finally{clearTimeout(timer);}
  }
  function discoveryMapUrl(item){
    const p=item?.coordinateReference;
    if(item?.fieldStates?.coordinate!=='source_candidate'||!Number.isFinite(p?.lat)||!Number.isFinite(p?.lon)||Math.abs(p.lat)>90||Math.abs(p.lon)>180||(!p.lat&&!p.lon))return '';
    const lat=p.lat.toFixed(7),lon=p.lon.toFixed(7);
    return 'https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lon+'#map=17/'+lat+'/'+lon;
  }
  function safeWorkingCards(cards,limit){
    if(!Array.isArray(cards))return [];
    const seen=new Set(),out=[];
    const locales=value=>Object.fromEntries(Object.entries(value&&typeof value==='object'&&!Array.isArray(value)?value:{}).filter(([l,v])=>validLocale(l)&&validText(v)).slice(0,30));
    for(const c of cards){
      if(c?.status!=='provisional'||typeof c.id!=='string'||!/^Q[1-9][0-9]*$/.test(c.id)||seen.has(c.id)||!validText(c.name)||c.name.length>120||c.source!=='https://www.wikidata.org/wiki/'+c.id)continue;
      seen.add(c.id);out.push({id:c.id,name:c.name,source:c.source,status:'provisional',labels:locales(c.labels),descriptions:locales(c.descriptions),categories:[...new Set(Array.isArray(c.categories)?c.categories.filter(k=>allowedCategories.has(k)):[])].slice(0,12),mapUrl:discoveryMapUrl(c)});
      if(out.length>=limit)break;
    }
    return out;
  }
  function mergeWorking(key,cards){
    if(!cards.length)return;
    const ids=new Set(cards.map(c=>c.id)),prior=workingCatalog.get(key)||[];
    workingCatalog.set(key,[...cards,...prior.filter(c=>!ids.has(c.id))].slice(0,30));
  }
  function requestCity(stay){
    const key=requestKey(stay);
    if(!stay?.place||!stay?.countryCode||stay.transitOnly||typeof fetch!=='function')return Promise.resolve(null);
    const previous=requests.get(key);if(previous&&Date.now()<previous.expires)return previous.task;
    const frozen={place:stay.place,countryCode:stay.countryCode};
    const url='/api/destination-suggestions?catalog=1&countryCode='+encodeURIComponent(frozen.countryCode)+'&q='+encodeURIComponent(frozen.place);
    const task=catalogJson(url,{method:'POST',headers:{Accept:'application/json'}},4500).then(r=>{
      if(r?.ok!==true)return null;
      // The regular city response is the authoritative current discovery
      // snapshot. Replace rather than append so withdrawn or conflicting
      // cards disappear from the catalog even if no eligible cards remain.
      // Saved traveler choices are independent and are not deleted.
      if(r.status==='review'&&Array.isArray(r.workingCards))workingCatalog.set(key,safeWorkingCards(r.workingCards,30));
      else if(['missing','queued','researching'].includes(r.status))workingCatalog.delete(key);
      // A structurally valid but unapproved city is still NOT published.
      const city=r.status==='published'&&r.city?registerCity(r.city,frozen):null;
      if(city){
        // Keep supplemental provisional places that did not become published.
        const existing=new Set(city.attractions.map(i=>i.source));
        const remain=(workingCatalog.get(key)||[]).filter(c=>!existing.has(c.source));
        if(remain.length)workingCatalog.set(key,remain);else workingCatalog.delete(key);
      }
      return city;
    }).catch(()=>null);
    requests.set(key,{task,expires:Date.now()+60000});return task;
  }
  function catalogDemandCapability(stay){
    if(!stay?.place||!stay?.countryCode||stay.transitOnly||typeof fetch!=='function')return Promise.resolve(false);
    const key=requestKey(stay),prior=demandCapabilities.get(key);
    if(prior&&Date.now()<prior.expires)return prior.task;
    const url='/api/destination-suggestions?catalog=1&countryCode='+encodeURIComponent(stay.countryCode)+'&q='+encodeURIComponent(stay.place);
    const task=catalogJson(url,{headers:{Accept:'application/json'}},4500).then(r=>r?.ok===true&&r.demandEnabled===true).catch(()=>false);
    demandCapabilities.set(key,{task,expires:Date.now()+60000});return task;
  }
  async function searchPublicCatalog(stay,place){
    if(stay?.transitOnly||!stay?.countryCode||!stay?.place)return [];
    const key=requestKey(stay),url='/api/destination-suggestions?catalog=1&research=1&countryCode='+encodeURIComponent(stay.countryCode)+'&q='+encodeURIComponent(stay.place);
    const r=await catalogJson(url,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({publicSearch:true,place})},20000);
    const cards=r?.ok===true&&r.status==='research_ready'?safeWorkingCards(r.workingCards,8):[];
    mergeWorking(key,cards);return cards;
  }
  // Missing cards are not a planning failure. Discover public source candidates
  // once per destination/session through the existing QA capability and server
  // quota. Never send text entered by the traveler automatically.
  function requestFallbackDiscovery(stay){
    if(!stay?.place||!stay?.countryCode||stay.transitOnly)return Promise.resolve([]);
    const frozen={place:stay.place,countryCode:stay.countryCode},key=requestKey(frozen);
    if(getCity(frozen.place,frozen.countryCode)?.attractions?.length||(workingCatalog.get(key)||[]).length)return Promise.resolve([]);
    if(fallbackDiscoveries.has(key))return fallbackDiscoveries.get(key);
    const task=catalogDemandCapability(frozen).then(enabled=>enabled?searchPublicCatalog(frozen,''):[]).catch(()=>[]);
    fallbackDiscoveries.set(key,task);return task;
  }
  // All entry points can resume independently from a saved journey.
  function loadCityForPanel(host,stay,lang,remount){
    const note=make('p',L(copy.loadingCatalog,lang),'sj-note');note.setAttribute('role','status');host.append(note);
    const frozen={place:stay.place,countryCode:stay.countryCode};
    requestCity(frozen).then(found=>{
      if(!host.isConnected||!note.isConnected||stay.transitOnly||stay.place!==frozen.place||stay.countryCode!==frozen.countryCode)return;
      if(found){note.remove();remount();}
      else note.textContent=L(copy.pendingCatalog,lang);
    });
    return true;
  }
  function catalogPhotoQueue(){
    return cities.flatMap(city=>[...city.attractions,...city.excursions,...city.areas].filter(item=>!verifiedPhoto(city,item)).map(item=>({cityId:city.id,itemId:item.id,name:item.name,countryCode:city.countryCode,status:'pending',source:item.source||city.source})));
  }
  function getCity(city,code){return cities.find(c=>c.countryCode===String(code||'').toUpperCase()&&c.aliases.some(a=>norm(a)===norm(city)))||null;}
  function windowDate(start,i){if(!/^\d{4}-\d{2}-\d{2}$/.test(start||''))return null;const d=new Date(start+'T12:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==start)return null;d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);}
  function season(item,date){const m=Number(String(date||'').slice(5,7));if(!m||m>12)return 'conditional';if(item.months&&!item.months.includes(m))return 'unavailable';if(item.preferredMonths&&!item.preferredMonths.includes(m))return 'conditional';return item.conditional?'conditional':'available';}
  function minutes(time){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))return null;const [h,m]=time.split(':').map(Number);return h*60+m;}
  // A confirmed local reservation may be free text in any supported language.
  // Protect recognizable dates conservatively for excursion suggestions, without
  // claiming to parse every possible phrase or blocking manual traveler choices.
  let reservationMonthNames=null;
  function reservationDates(stay){
    const raw=norm(routeDraft(stay).reservations||'');if(!raw)return new Set();
    const dates=Array.from({length:Math.min(30,Number(stay.days)||0)},(_,i)=>windowDate(stay.startDate,i)).filter(Boolean);
    const reserved=new Set();
    const mark=(day,month,year)=>{for(const date of dates){const [y,m,d]=date.split('-').map(Number);if(d===Number(day)&&m===Number(month)&&(!year||y===Number(year)))reserved.add(date);}};
    for(const m of raw.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g))mark(m[3],m[2],m[1]);
    // Ambiguous international numeric dates protect both plausible readings.
    for(const m of raw.matchAll(/(?<![\d\/-])(\d{1,2})([\/.])(\d{1,2})\2(\d{4})(?!\d)/g)){mark(m[1],m[3],m[4]);mark(m[3],m[1],m[4]);}
    for(const m of raw.matchAll(/(?<![\d\/-])(\d{1,2})\/(\d{1,2})(?![\d\/-])/g)){mark(m[1],m[2]);mark(m[2],m[1]);}
    const monthNames=reservationMonthNames||(reservationMonthNames=new Map());
    if(!monthNames.size)for(let month=1;month<=12;month++)for(const lang of LANGS)for(const style of ['short','long']){
      const name=norm(new Intl.DateTimeFormat(lang,{month:style,timeZone:'UTC'}).format(new Date(Date.UTC(2027,month-1,1)))).replace(/\./g,'');
      if(name&&/^[a-z]+$/.test(name))monthNames.set(name,month);
    }
    const words=raw.replace(/[.,]/g,' ').replace(/\s+/g,' '),months=[...monthNames.keys()].sort((a,b)=>b.length-a.length).join('|');
    const dayFirst=new RegExp('(?:^|[^a-z0-9])(\\d{1,2}) (?:de |di )?('+months+')(?: (?:de )?(\\d{4}))?(?![a-z0-9])','g');
    const monthFirst=new RegExp('(?:^|[^a-z0-9])('+months+') (\\d{1,2})(?: (\\d{4}))?(?![a-z0-9])','g');
    for(const m of words.matchAll(dayFirst))mark(m[1],monthNames.get(m[2]),m[3]);
    for(const m of words.matchAll(monthFirst))mark(m[2],monthNames.get(m[1]),m[3]);
    return reserved;
  }
  function eligibleDays(stay,item,{nextStay=null,allowProvisional=false}={}){
    if(stay?.transitOnly||item.extension||!Array.isArray(item.minutes))return [];
    const used=new Set((stay.dayTrips||[]).map(t=>Number(t.day)));const reserved=reservationDates(stay);const result=[];
    for(let i=0;i<Math.min(30,Number(stay.days)||0);i++){
      const d=windowDate(stay.startDate,i);if(!d||used.has(i+1)||reserved.has(d)||season(item,d)==='unavailable')continue;
      // Only offer definitely bounded windows, with conservative boundary days
      // excluded when their transfer time is not yet known.
      const w=stay.perDay?.[i]||{};let start=minutes(w.start),end=minutes(w.end),provisional=start===null||end===null;
      if(i===0){const ready=minutes(stay.firstDayReadyTime||stay.arrivalTime);if(ready!==null)start=Math.max(start??ready,ready);else continue;}
      if(nextStay&&d===(nextStay.departureDate||nextStay.startDate)){const departure=minutes(nextStay.departureTime);if(departure===null)continue;end=Math.min(end??departure,departure-60);}
      if(allowProvisional){start=start??480;end=end??1200;}
      if(start===null||end===null||end-start<item.minutes[1]+30)continue;
      result.push({day:i+1,date:d,status:season(item,d),minutes:end-start,provisional});
    }return result;
  }
  function visibleItems(items,date,lang,query=''){let q=norm(query);return items.filter(x=>season(x,date)!=='unavailable'&&(!q||norm(x.name+' '+L(x.labelByLanguage,lang)+' '+L(x.description,lang)).includes(q)));}
  function make(tag,txt,cls){const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e;}
  function section(host,title,lang){const outer=make('section',null,'sj-panel');outer.append(make('h4',title),make('p',L(copy.limited,lang),'sj-note'));host.prepend(outer);return outer;}
  function card(item,city,lang){const el=make('div',null,'sj-card');const fig=photoFigure(city,item);if(fig)el.append(fig);el.append(make('strong',L(item.labelByLanguage,lang)||item.corridor?.routeName||item.name),make('p',L(item.description,lang)));const cats=itemCategories(item,city.excursions.includes(item)?'excursions':'attractions');if(cats.length)el.append(make('small',cats.map(k=>L(copy.categories[k],lang)).join(' · '),'sj-card-categories'));
    if(item.minutes)el.append(make('small',item.minutes.map(x=>Number((x/60).toFixed(1))).join('–')+' '+L(copy.hours,lang)+' · '+L(copy.estimated,lang)));
    else if(city.attractions.includes(item)||city.excursions.includes(item))el.append(make('small',L(copy.unknownDuration,lang),'sj-warning'));
    if(item.modes)el.append(make('small',item.modes.map(m=>L(copy.modes[m],lang)).join(' · ')));
    const src=make('a',L(copy.source,lang));src.href=item.source||city.source;src.target='_blank';src.rel='noopener noreferrer';el.append(src);return el;}
  // Read-only, local catalogue support. Never calls the paid Info Chat endpoint
  // or makes access, opening-hour or availability promises.
  function catalogInfo(stay,topic,lang){
    if(!stay?.place||stay.transitOnly||!['attractions','transport','season','lodging'].includes(topic))return null;
    const city=getCity(stay.place,stay.countryCode);
    const unavailable=L(localized('Aún no tenemos información de catálogo para este tema. Puedes añadir lugares manualmente o dejar que ITBMO investigue al generar.','We do not have catalogue information for this topic yet. Add places manually or let ITBMO research them when generating.','Für dieses Thema liegen noch keine Kataloginformationen vor. Füge Orte manuell hinzu oder lasse ITBMO bei der Erstellung recherchieren.','Nous n’avons pas encore d’informations de catalogue sur ce thème. Ajoutez des lieux manuellement ou laissez ITBMO les rechercher lors de la génération.','Ainda não temos informações de catálogo sobre este tema. Adicione locais manualmente ou deixe o ITBMO pesquisar na geração.','Non abbiamo ancora informazioni di catalogo su questo tema. Aggiungi luoghi manualmente o lascia che ITBMO li cerchi durante la generazione.'),lang);
    const items=topic==='attractions'&&city?stayAttractions(stay,city,lang).slice(0,6).map(x=>({name:L(x.labelByLanguage,lang)||x.name,description:L(x.description,lang),source:x.source||city.source})): [];
    const answer=topic!=='attractions'&&city?L(city.guidance?.[topic],lang):'';
    return {place:stay.place,topic,answer:answer||(!items.length?unavailable:''),items,source:city?.source||null};
  }
  function mountCatalogInfo(host,stay,lang){
    const panel=make('details',null,'sj-guide sj-catalog-help');
    panel.append(make('summary',L(localized('Info Chat · Guía gratuita','Info Chat · Free guide','Info Chat · Kostenloser Reiseführer','Info Chat · Guide gratuit','Info Chat · Guia gratuito','Info Chat · Guida gratuita'),lang)));
    panel.append(make('p',L(localized('Consulta información del catálogo de este destino, sin consumir tus consultas de IA.','Explore catalogue information for this destination without using your AI queries.','Nutze Kataloginformationen zu diesem Reiseziel, ohne KI-Anfragen zu verbrauchen.','Consultez le catalogue de cette destination sans utiliser vos requêtes IA.','Consulte o catálogo deste destino sem utilizar as suas consultas de IA.','Consulta il catalogo di questa destinazione senza usare le tue richieste IA.'),lang),'sj-note'));
    for(const k of ['attractions','transport','season','lodging']){
      const d=make('details'),body=make('div');d.append(make('summary',L(copy[k],lang)),body);
      d.addEventListener('toggle',()=>{if(!d.open)return;const data=catalogInfo(stay,k,lang);body.replaceChildren();if(!data)return;if(data.answer)body.append(make('p',data.answer));for(const item of data.items){const p=make('p');p.append(make('strong',item.name),make('span',' · '+item.description));if(item.source){const a=make('a',L(copy.source,lang));a.href=item.source;a.target='_blank';a.rel='noopener noreferrer';p.append(' ',a);}body.append(p);}if(data.source&&data.answer){const a=make('a',L(copy.source,lang));a.href=data.source;a.target='_blank';a.rel='noopener noreferrer';body.append(a);}});panel.append(d);
    }
    host.append(panel);
  }
  function freeGuide(host,city,lang){const details=make('details',null,'sj-guide');details.append(make('summary',L(copy.guide,lang)));for(const k of ['transport','season','lodging']){const d=make('details');d.append(make('summary',L(copy[k],lang)),make('p',L(city.guidance[k],lang)));details.append(d);}host.append(details);}
  function validCorridor(c){
    const safeSource=url=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port;}catch(_){return false;}};
    return c?.version===1&&(!c.topology||['destination_visit','round_trip_circuit'].includes(c.topology))&&c.returnToBase===true&&Array.isArray(c.stops)&&c.stops.length>0&&c.stops.length<=30&&
      c.stops.every(x=>x&&/^[a-z0-9-]{1,80}$/.test(x.id)&&validText(x.name)&&LANGS.every(l=>validText(x.labelByLanguage?.[l]))&&['core','optional'].includes(x.priority)&&typeof x.requiresReservation==='boolean'&&safeSource(x.source)&&Array.isArray(x.minutes)&&x.minutes.length===2&&x.minutes.every(n=>Number.isInteger(n)&&n>0&&n<=720)&&x.minutes[0]<=x.minutes[1])&&
      new Set(c.stops.map(x=>x.id)).size===c.stops.length&&Array.isArray(c.safetySources)&&c.safetySources.length<=5&&c.safetySources.every(safeSource)&&Array.isArray(c.serviceNeeds)&&c.serviceNeeds.every(x=>['restrooms','fuel','parking','meal','safety','ev_charging'].includes(x));
  }
  function corridorItem(stay,excursionId){
    if(stay?.transitOnly)return null;
    const city=getCity(stay?.place,stay?.countryCode),item=city?.excursions.find(x=>x.id===excursionId);
    return item&&validCorridor(item.corridor)?{city,item}:null;
  }
  function corridorSelection(stay,excursionId,stopIds,lockedStopIds=[]){
    const match=corridorItem(stay,excursionId);
    if(!match||!Array.isArray(stopIds)||!stopIds.length||stopIds.length>match.item.corridor.stops.length||new Set(stopIds).size!==stopIds.length)return null;
    const selected=new Set(stopIds);
    if(!Array.isArray(lockedStopIds)||new Set(lockedStopIds).size!==lockedStopIds.length||lockedStopIds.some(id=>!selected.has(id)))return null;
    if(stopIds.some(id=>!match.item.corridor.stops.some(x=>x.id===id)))return null;
    return {version:1,cityId:match.city.id,excursionId,stopIds:match.item.corridor.stops.filter(x=>selected.has(x.id)).map(x=>x.id),...(lockedStopIds.length?{lockedStopIds:match.item.corridor.stops.filter(x=>lockedStopIds.includes(x.id)).map(x=>x.id)}:{})};
  }
  function corridorManifest(stay,dt){
    const raw=dt?.corridorSelection,match=corridorItem(stay,raw?.excursionId);
    if(!match||raw.version!==1||raw.cityId!==match.city.id||![norm(match.item.name),norm(match.item.corridor.routeName||match.item.name)].includes(norm(dt.place))||String(dt.countryCode||stay.countryCode).toUpperCase()!==match.city.countryCode)return null;
    const selection=corridorSelection(stay,raw.excursionId,raw.stopIds,raw.lockedStopIds===undefined?[]:raw.lockedStopIds);if(!selection)return null;
    const selected=new Set(selection.stopIds),locked=new Set(selection.lockedStopIds||[]),c=match.item.corridor;
    const stops=c.stops.filter(x=>selected.has(x.id)).map(x=>({id:x.id,name:x.name,labels:{...x.labelByLanguage},minutes:[...x.minutes],priority:x.priority,requiresReservation:x.requiresReservation,source:x.source,...(locked.has(x.id)?{userLocked:true}:{})}));
    return {version:1,topology:c.topology||'destination_visit',state:'candidate_requires_date_and_route_validation',base:stay.place,cityId:match.city.id,countryCode:match.city.countryCode,returnToBase:true,excursionId:match.item.id,routeName:c.routeName||match.item.name,legacyRouteName:match.item.name,supportedModes:[...(match.item.modes||[])],orderedStops:stops,excludedStopIds:c.stops.filter(x=>!selected.has(x.id)).map(x=>x.id),excludedStops:c.stops.filter(x=>!selected.has(x.id)).map(x=>({id:x.id,name:x.name,labels:{...x.labelByLanguage}})),lockedStopIds:[...locked],optionalReviewOrder:stops.filter(x=>x.priority==='optional'&&!x.requiresReservation&&!locked.has(x.id)).map(x=>x.id),serviceNeeds:[...c.serviceNeeds],safetySources:[...c.safetySources],automaticPlacementAllowed:false,liveAccessConfirmed:false,reservationsConfirmed:false};
  }
  // The card manifest describes desired visits, not the transport contract.
  // An ordinary destination visit uses the same round-trip resolver as typed input.
  // Invalid saved selections remain review-required rather than silently dropping stops.
  function usesCircularExcursion(stay,dt){
    return Boolean(dt?.corridorSelection)&&corridorManifest(stay,dt)?.topology!=='destination_visit';
  }
  // Verify placement, not opening hours, booking, or live feasibility. Only
  // a substantive experience with an identifiable stop counts; notes, transfer
  // endpoints and broad circuit titles cannot satisfy a visit.
  function corridorCoverage(manifest,rows=[]){
    if(manifest?.state!=='candidate_requires_date_and_route_validation'||!Array.isArray(manifest.orderedStops))return null;
    const selected=manifest.orderedStops,excluded=manifest.excludedStops||[],all=[...selected,...excluded];
    const key=x=>norm(x).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    const aliases=x=>[...new Set([x.name,...Object.values(x.labels||{}),x.id].map(key).filter(Boolean))];
    const contains=(hay,needle)=>(' '+hay+' ').includes(' '+needle+' ');
    const matched=new Set(),ambiguous=[];
    for(const row of rows){
      const semantic=String(row?.commerce_context?.semantic_type||'').toUpperCase();
      if(!['FREE_SIGHT','ATTRACTION_TICKET','TOUR_EXPERIENCE'].includes(semantic))continue;
      if(/^(transport|transfer|transit|traslado|transporte|return|retorno)$/.test(key(row.kind)))continue;
      const title=key(row.activity),canonical=key(row.commerce_context?.canonical_place);
      if(!title||/\b(pass by|drive past|drive to|transfer to|skip|omit|not visiting|pasar por|pasar de largo|traslado a|omitir|sin visitar|fahrt nach|vorbeifahrt|sans visite|transfert vers|sem visitar|passagem por|senza visita|trasferimento a)\b/.test(title))continue;
      const hits=all.filter(x=>aliases(x).some(a=>contains(title,a)));
      const exact=hits.filter(x=>aliases(x).includes(canonical));
      if(hits.length===1){matched.add(hits[0].id);continue;}
      if(hits.length>1){
        // Even a canonical metadata name does not prove a separate visit to
        // every stop that appears in the title. Require a dedicated row.
        ambiguous.push({name:String(row.activity||''),stopIds:hits.map(x=>x.id),canonicalStopId:exact.length===1?exact[0].id:null});
      }
    }
    const protectedIds=new Set([...(manifest.lockedStopIds||[]),...selected.filter(x=>x.userLocked||x.priority==='core'||x.requiresReservation).map(x=>x.id)]);
    const status=selected.map(x=>({id:x.id,name:x.name,labels:x.labels||{},protected:protectedIds.has(x.id),state:matched.has(x.id)?'placed':'not_found_in_generated_rows'}));
    return {selected:status,excludedVisited:excluded.filter(x=>matched.has(x.id)).map(x=>({id:x.id,name:x.name,labels:x.labels||{}})),ambiguous,requiresReview:status.some(x=>x.state!=='placed')||excluded.some(x=>matched.has(x.id))||ambiguous.length>0,liveAccessConfirmed:false};
  }
  function corridorVisitEstimate(stops){
    return {min:stops.reduce((n,x)=>n+x.minutes[0],0),max:stops.reduce((n,x)=>n+x.minutes[1],0),travelIncluded:false,breaksIncluded:false};
  }
  // The actual travel-day boundary is authoritative; never invent a day length.
  function corridorDayWindow(stay,day,{nextStay=null,dt=null}={}){
    day=Number(day);if(!Number.isInteger(day)||day<1||day>Number(stay?.days)||stay?.transitOnly)return null;
    const date=windowDate(stay.startDate,day-1),w=stay.perDay?.[day-1]||{};
    let start=minutes(w.start),end=minutes(w.end);
    if(!date||start===null||end===null)return null;
    if(day===1){const ready=minutes(stay.firstDayReadyTime||stay.arrivalTime);if(ready===null)return null;start=Math.max(start,ready);}
    if(nextStay&&date===(nextStay.departureDate||nextStay.startDate)){const departure=minutes(nextStay.departureTime);if(departure===null)return null;end=Math.min(end,departure-60);}
    const fixedStart=minutes(dt?._itbmo_user_outbound_departure_time),fixedEnd=minutes(dt?._itbmo_user_return_arrival_time);
    if(fixedStart!==null)start=Math.max(start,fixedStart);
    if(fixedEnd!==null)end=Math.min(end,fixedEnd);
    if(end<=start)return null;
    return {date,start,end,availableMinutes:end-start};
  }
  // A selected circuit is an owner-day route, not a city-to-city movement.
  // Never reuse an estimated intercity bus or synthesize an arrival clock.
  function corridorReviewMessage(reason,lang){
    const labels={
      inter_stay_transition_day:localized('El circuito necesita un día sin traslados entre estancias. Elige otro día.','This circuit needs a day without inter-stay transfers. Choose another day.','Dieser Rundweg benötigt einen Tag ohne Ortswechsel. Wähle einen anderen Tag.','Ce circuit nécessite une journée sans transfert entre séjours. Choisissez un autre jour.','Este circuito precisa de um dia sem deslocações entre estadias. Escolha outro dia.','Questo circuito richiede un giorno senza trasferimenti tra soggiorni. Scegli un altro giorno.'),
      intermediate_transfer_clock_requires_review:localized('Revisa las horas de llegada intermedia o salida de regreso. Para un circuito indica la salida y el regreso al alojamiento.','Review intermediate arrival or return-departure times. For a circuit, specify departure from and arrival back at lodging.','Prüfe Zwischenankunft oder Rückfahrtbeginn. Gib Abfahrt und Rückkehr zur Unterkunft an.','Revoyez les horaires intermédiaires. Indiquez le départ et le retour à l’hébergement.','Reveja as horas intermédias. Indique a saída e o regresso ao alojamento.','Rivedi gli orari intermedi. Indica partenza e rientro all’alloggio.'),
      unsupported_mode_requires_review:localized('No se ha verificado este modo para todo el circuito. Revisa el transporte elegido.','This mode has not been verified for the whole circuit. Review your transport choice.','Diese Verkehrsart ist für den Rundweg nicht geprüft. Prüfe deine Wahl.','Ce mode n’est pas vérifié pour tout le circuit. Revoyez votre choix.','Este modo não foi verificado para todo o circuito. Reveja a escolha.','Questa modalità non è verificata per tutto il circuito. Rivedi la scelta.'),
      day_window_conflict:localized('Revisa las horas disponibles para realizar el circuito completo y volver al alojamiento.','Review the available hours for the entire circuit and return to lodging.','Prüfe die verfügbare Zeit für die gesamte Rundfahrt und Rückkehr.','Vérifiez les heures disponibles pour le circuit et le retour.','Reveja as horas disponíveis para o circuito completo e regresso.','Verifica le ore disponibili per il circuito completo e il rientro.')
    };
    return L(labels[reason]||labels.day_window_conflict,lang);
  }
  function corridorExecutionPlan(stay,dt,{nextStay=null,localTransport='',transitionDay=false}={}){
    const manifest=corridorManifest(stay,dt);
    if(!manifest)return null;
    const pending=reason=>({state:'review_required',reason,routeName:manifest.routeName,excursionId:manifest.excursionId});
    if(!dt.id||!stay.id)return pending('missing_owner_identity');
    if(transitionDay)return pending('inter_stay_transition_day');
    const fixed=(key,part,field)=>dt[key]??((!dt.routeResolution&&dt[part]?.timeStatus==='user_fixed')?dt[part][field]:'');
    const start=fixed('_itbmo_user_outbound_departure_time','outbound','departureTime');
    const end=fixed('_itbmo_user_return_arrival_time','return','arrivalTime');
    if(fixed('_itbmo_user_outbound_arrival_time','outbound','arrivalTime')||fixed('_itbmo_user_return_departure_time','return','departureTime'))return pending('intermediate_transfer_clock_requires_review');
    const window=corridorDayWindow(stay,dt.day,{nextStay,dt:{_itbmo_user_outbound_departure_time:start,_itbmo_user_return_arrival_time:end}});
    if(!window||(start&&minutes(start)!==window.start)||(end&&minutes(end)!==window.end))return pending('day_window_conflict');
    const explicit=String(dt._itbmo_user_outbound_mode??(!dt.routeResolution?dt.outbound?.transportMode||'':'')).toLowerCase();
    const explicitReturn=String(dt._itbmo_user_return_mode??(!dt.routeResolution?dt.return?.transportMode||'':'')).toLowerCase();
    if(explicit&&explicitReturn&&explicit!==explicitReturn&&explicitReturn!=='recommend')return pending('mixed_boundary_modes_require_review');
    const requested=(explicit&&explicit!=='recommend'?explicit:explicitReturn&&explicitReturn!=='recommend'?explicitReturn:localTransport)||'recommend';
    const mode=String(requested).toLowerCase();
    if(!['recommend','mixed',...manifest.supportedModes].includes(mode))return pending('unsupported_mode_requires_review');
    const hhmm=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
    return {version:1,state:'planning_window',routeName:manifest.routeName,excursionId:manifest.excursionId,parentStayId:stay.id,dayTripId:dt.id,date:window.date,start:hhmm(window.start),end:hhmm(window.end),startFixed:Boolean(start),endFixed:Boolean(end),mode,base:stay.place,supportedModes:manifest.supportedModes,routeTimesVerified:false,liveAccessConfirmed:false,reservationsConfirmed:false};
  }
  function corridorPreflight(stops,window){
    const est=corridorVisitEstimate(stops),base={...est,automaticPlacementAllowed:false};
    if(!window||!Number.isInteger(window.availableMinutes)||window.availableMinutes<=0)return {...base,state:'day_window_pending'};
    const availableMinutes=window.availableMinutes;
    return {...base,availableMinutes,state:est.min>=availableMinutes?'minimum_visits_exhaust_window':est.max>=availableMinutes?'visit_duration_tight':'route_time_pending'};
  }
  function corridorVisitBudget(stops,window){
    const preflight=corridorPreflight(stops,window),available=preflight.availableMinutes;
    return {...preflight,remainingAtMinimum:Number.isInteger(available)?available-preflight.min:null,remainingAtMaximum:Number.isInteger(available)?available-preflight.max:null};
  }
  // Date-specific deterministic scheduling. Inputs must come from an external
  // validated route/access adapter. A result is conditional, never live access.
  // Break blocks are explicit per stop or before return; fixed bookings are immutable.
  function corridorTimeline(manifest,{window,legMinutes,accessByStop,breakBefore,confirmedBookings}={}){
    const base={automaticPlacementAllowed:false,liveAccessConfirmed:false,selectedStopIds:manifest?.orderedStops?.map(x=>x.id)||[]};
    const pending=reason=>({...base,state:'route_validation_pending',reason});
    const stops=manifest?.orderedStops;
    const int=(v,min=0,max=1440)=>Number.isInteger(v)&&v>=min&&v<=max;
    if(manifest?.state!=='candidate_requires_date_and_route_validation'||!Array.isArray(stops)||!stops.length||!window||!windowDate(window.date,0)||!int(window.start)||!int(window.end)||window.end<=window.start||!legMinutes||!accessByStop||!breakBefore||!confirmedBookings)return pending('missing_inputs');
    const ids=stops.map(x=>x.id),chain=['@base',...ids,'@base'];
    for(let i=1;i<chain.length;i++){const k=chain[i-1]+'>'+chain[i];if(!Object.hasOwn(legMinutes,k)||!int(legMinutes[k]))return pending('missing_leg');}
    for(const id of [...ids,'@return'])if(!Object.hasOwn(breakBefore,id)||!int(breakBefore[id]))return pending('missing_break_plan');
    for(const x of stops){
      const a=accessByStop[x.id],b=confirmedBookings[x.id];
      if(!a||a.date!==window.date||!Array.isArray(a.windows)||!a.windows.every(w=>int(w.start)&&int(w.end)&&w.end>w.start))return pending('missing_date_access');
      if(!a.windows.length)return {...base,state:'date_access_conflict',stopId:x.id};
      if(x.requiresReservation&&!b)return pending('reservation_pending');
      if(b&&(b.date!==window.date||!int(b.start)||!int(b.end)||b.end<=b.start))return pending('invalid_booking');
    }
    const run=level=>{
      let clock=window.start,prev='@base';const visits=[];
      for(const x of stops){
        const travel=legMinutes[prev+'>'+x.id],breakMinutes=breakBefore[x.id],arrival=clock+travel+breakMinutes,b=confirmedBookings[x.id],a=accessByStop[x.id];
        const duration=b?b.end-b.start:x.minutes[level];
        const possibilities=a.windows.map(w=>({start:b?b.start:Math.max(w.start,arrival),end:w.end})).filter(w=>w.start>=arrival&&w.start>=0&&w.start+duration<=w.end&&a.windows.some(original=>w.start>=original.start&&w.start+duration<=original.end)).sort((u,v)=>u.start-v.start);
        if(!possibilities.length)return {ok:false,reason:b?'fixed_booking_conflict':'access_window_conflict',stopId:x.id};
        const start=possibilities[0].start,end=start+duration;
        if(end>window.end)return {ok:false,reason:'day_window_exceeded',stopId:x.id};
        visits.push({stopId:x.id,arrivalMinute:arrival,startMinute:start,endMinute:end,travelMinutes:travel,breakMinutes,waitingMinutes:start-arrival,fixedBooking:!!b});
        clock=end;prev=x.id;
      }
      const returnMinute=clock+legMinutes[prev+'>@base']+breakBefore['@return'];
      return returnMinute<=window.end?{ok:true,visits,returnMinute,remainingMinutes:window.end-returnMinute}:{ok:false,reason:'return_after_day_end',returnMinute};
    };
    const comfortable=run(1);if(comfortable.ok)return {...base,state:'conditional_all_stops_fit',...comfortable};
    const shorter=run(0);if(shorter.ok)return {...base,state:'conditional_all_stops_fit_shorter_visits',...shorter};
    return {...base,state:'time_or_access_conflict',...shorter};
  }
  // Exact ordered-subsequence optimizer. First attempt all selected stops,
  // including short dwell when needed. If impossible, maximize the number of
  // retained optional stops, preserving every core, booking and user lock.
  // Never claim an optimal alternative without every possible forward/bypass
  // edge. DP dominance: for the same last stop and kept count, earlier
  // arrival weakly dominates a later arrival (waiting is allowed).
  function corridorOptimize(manifest,input={}, {lockedStopIds=[]}={}){
    const base={automaticPlacementAllowed:false,selectedStopIds:manifest?.orderedStops?.map(x=>x.id)||[],suggestedRemovals:[]};
    if(!Array.isArray(lockedStopIds)||new Set(lockedStopIds).size!==lockedStopIds.length||lockedStopIds.some(id=>!base.selectedStopIds.includes(id)))return {...base,state:'optimization_pending',reason:'invalid_locked_stops'};
    const storedLocks=manifest?.lockedStopIds||[];if(!Array.isArray(storedLocks)||new Set(storedLocks).size!==storedLocks.length||storedLocks.some(id=>!base.selectedStopIds.includes(id)))return {...base,state:'optimization_pending',reason:'invalid_locked_stops'};
    lockedStopIds=[...new Set([...lockedStopIds,...storedLocks,...(manifest?.orderedStops||[]).filter(s=>s.userLocked===true).map(s=>s.id)])];
    const all=corridorTimeline(manifest,input);
    if(all.state==='conditional_all_stops_fit'||all.state==='conditional_all_stops_fit_shorter_visits')return {...base,state:all.state,timeline:all};
    const stops=manifest?.orderedStops;
    if(all.state==='route_validation_pending'||!Array.isArray(stops)||!stops.length||stops.length>30||!Array.isArray(lockedStopIds)||lockedStopIds.some(id=>!base.selectedStopIds.includes(id)))return {...base,state:'optimization_pending',reason:all.reason||'invalid_input'};
    const {window,legMinutes,accessByStop,breakBefore,confirmedBookings}=input;
    const validMinute=n=>Number.isInteger(n)&&n>=0&&n<=1440;
    for(const x of stops){
      const a=accessByStop?.[x.id],b=confirmedBookings?.[x.id];
      if(!a||a.date!==window.date||!Array.isArray(a.windows)||!a.windows.every(w=>validMinute(w.start)&&validMinute(w.end)&&w.end>w.start)||!Object.hasOwn(breakBefore,x.id)||!validMinute(breakBefore[x.id])||(x.requiresReservation&&!b)||b&&(b.date!==window.date||!validMinute(b.start)||!validMinute(b.end)||b.end<=b.start))return {...base,state:'optimization_pending',reason:'incomplete_stop_constraints'};
    }
    const ids=['@base',...base.selectedStopIds,'@base'];
    for(let i=0;i<ids.length-1;i++)for(let j=i+1;j<ids.length;j++){
      if(ids[i]===ids[j])continue;
      const key=ids[i]+'>'+ids[j];if(!Object.hasOwn(legMinutes,key)||!validMinute(legMinutes[key]))return {...base,state:'optimization_pending',reason:'incomplete_bypass_matrix'};
    }
    const protectedIds=new Set([...lockedStopIds,...stops.filter(x=>x.priority==='core'||confirmedBookings[x.id]||x.requiresReservation).map(x=>x.id)]);
    let states=[{last:'@base',clock:window.start,kept:[]}];
    for(const x of stops){
      const next=new Map(),add=state=>{const key=state.last+'|'+state.kept.length,prev=next.get(key);if(!prev||state.clock<prev.clock)next.set(key,state);};
      for(const state of states){
        if(!protectedIds.has(x.id))add(state);
        const arrival=state.clock+legMinutes[state.last+'>'+x.id]+breakBefore[x.id],booking=confirmedBookings[x.id],duration=booking?booking.end-booking.start:x.minutes[0];
        let earliest=Infinity;
        for(const slot of accessByStop[x.id].windows){
          const start=booking?booking.start:Math.max(arrival,slot.start);
          if(start>=arrival&&start>=slot.start&&start+duration<=slot.end&&start+duration<=window.end)earliest=Math.min(earliest,start+duration);
        }
        if(Number.isFinite(earliest))add({last:x.id,clock:earliest,kept:[...state.kept,x.id]});
      }
      states=[...next.values()];
    }
    const feasible=states.filter(x=>x.kept.length&&x.clock+legMinutes[x.last+'>@base']+breakBefore['@return']<=window.end)
      .sort((a,b)=>b.kept.length-a.kept.length||(a.clock+legMinutes[a.last+'>@base'])-(b.clock+legMinutes[b.last+'>@base']));
    if(!feasible.length)return {...base,state:'no_feasible_protected_route',protectedStopIds:[...protectedIds],reason:all.reason||all.state};
    const selected=new Set(feasible[0].kept),remaining=stops.filter(x=>selected.has(x.id));
    const timeline=corridorTimeline({...manifest,orderedStops:remaining},input);
    if(!['conditional_all_stops_fit','conditional_all_stops_fit_shorter_visits'].includes(timeline.state))return {...base,state:'optimization_pending',reason:'alternative_validation_failed'};
    return {...base,state:'recommend_optional_removals',protectedStopIds:[...protectedIds],retainedStopIds:remaining.map(x=>x.id),suggestedRemovals:stops.filter(x=>!selected.has(x.id)).map(x=>x.id),timeline,requiresTravelerApproval:true};
  }
  // Provider-neutral contract. The server adapter must resolve exact map anchors
  // and authenticate its sources before submitting evidence. Client metadata alone
  // is never a proof of availability and the evaluation remains conditional.
  function corridorEvidenceRequest(manifest,{window,mode,baseAnchorId}={}){
    const stops=manifest?.orderedStops;
    const validMinute=n=>Number.isInteger(n)&&n>=0&&n<=1440;
    const validId=x=>typeof x==='string'&&/^[a-z0-9-]{1,80}$/.test(x);
    if(manifest?.state!=='candidate_requires_date_and_route_validation'||!Array.isArray(stops)||!stops.length||stops.length>30||!stops.every(x=>validId(x?.id)&&validText(x.name)&&Array.isArray(x.minutes)&&x.minutes.length===2&&x.minutes.every(n=>validMinute(n)&&n>0)&&x.minutes[0]<=x.minutes[1]&&['core','optional'].includes(x.priority)&&typeof x.requiresReservation==='boolean'&&validSource(x.source))||new Set(stops.map(x=>x.id)).size!==stops.length||!/^([A-Z]{2})-[a-z0-9-]+$/.test(manifest.cityId||'')||!validId(manifest.excursionId)||!window||!windowDate(window.date,0)||!validMinute(window.start)||!validMinute(window.end)||window.end<=window.start)return {state:'invalid_route_request'};
    if(typeof baseAnchorId!=='string'||!/^[A-Za-z0-9:_-]{1,120}$/.test(baseAnchorId))return {state:'base_anchor_pending'};
    const modes=['car','walk','public','train','bus','taxi','rideshare','bike','ferry','tour','plane','mixed'];
    if(!modes.includes(mode))return {state:'transport_mode_pending'};
    // Fixed ordered chain and all forward bypass edges. No reverse travel guesses.
    const ids=stops.map(x=>x.id),chain=['@base',...ids,'@base'],requiredLegs=[],alternativeLegs=[];
    for(let i=1;i<chain.length;i++)requiredLegs.push(chain[i-1]+'>'+chain[i]);
    for(let i=0;i<chain.length-1;i++)for(let j=i+1;j<chain.length;j++)if(chain[i]!==chain[j]&&!requiredLegs.includes(chain[i]+'>'+chain[j]))alternativeLegs.push(chain[i]+'>'+chain[j]);
    const scope={version:1,cityId:manifest.cityId,excursionId:manifest.excursionId,date:window.date,start:window.start,end:window.end,mode,baseAnchorId,stops:stops.map(x=>({id:x.id,minutes:[...x.minutes],priority:x.priority,requiresReservation:x.requiresReservation,source:x.source}))};
    // Deterministic scope, not a credential. Never reuse results after date,
    // day window, mode, base, stop choice or visit constraints have changed.
    return {state:'evidence_required',scope,requestKey:JSON.stringify(scope),requiredLegs,alternativeLegs,accessStopIds:ids,bookingStopIds:stops.filter(x=>x.requiresReservation).map(x=>x.id),breakKeys:[...ids,'@return'],automaticPlacementAllowed:false};
  }
  function corridorEvaluateEvidence(manifest,options={},evidence,{now=Date.now(),lockedStopIds=[]}={}){
    const request=corridorEvidenceRequest(manifest,options);
    const pending=(reason,missing=[])=>({state:'route_validation_pending',reason,missing,automaticPlacementAllowed:false,liveAccessConfirmed:false,selectedStopIds:manifest?.orderedStops?.map(x=>x.id)||[]});
    if(request.state!=='evidence_required')return pending(request.state);
    if(!evidence||evidence.version!==1||evidence.requestKey!==request.requestKey)return pending('evidence_scope_mismatch');
    const observed=Date.parse(evidence.observedAt),expiry=Date.parse(evidence.validUntil);
    if(!Number.isFinite(now)||!Number.isFinite(observed)||!Number.isFinite(expiry)||observed>now||expiry<=now||expiry<=observed)return pending('evidence_stale');
    const safeSource=url=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port;}catch(_){return false;}};
    const validMinute=n=>Number.isInteger(n)&&n>=0&&n<=1440;
    const legMinutes={},accessByStop={},missing=[];
    for(const key of [...request.requiredLegs,...request.alternativeLegs]){
      const leg=evidence.legs?.[key];
      if(leg?.state==='source_supported'&&leg.mode===options.mode&&validMinute(leg.minutes)&&safeSource(leg.source))legMinutes[key]=leg.minutes;
      else if(request.requiredLegs.includes(key))missing.push('leg:'+key);
    }
    for(const id of request.accessStopIds){
      const a=evidence.access?.[id];
      if(a?.state==='source_supported'&&a.date===request.scope.date&&safeSource(a.source)&&Array.isArray(a.windows)&&a.windows.every(w=>validMinute(w.start)&&validMinute(w.end)&&w.end>w.start))accessByStop[id]={date:a.date,windows:a.windows.map(w=>({start:w.start,end:w.end}))};
      else missing.push('access:'+id);
    }
    for(const key of request.breakKeys)if(!Object.hasOwn(evidence.breakBefore||{},key)||!validMinute(evidence.breakBefore[key]))missing.push('break:'+key);
    for(const id of request.bookingStopIds)if(!evidence.confirmedBookings?.[id])missing.push('booking:'+id);
    if(missing.length)return pending('incomplete_evidence',missing);
    const input={window:options.window,legMinutes,accessByStop,breakBefore:evidence.breakBefore,confirmedBookings:evidence.confirmedBookings||{}};
    const result=corridorOptimize(manifest,input,{lockedStopIds});
    return {...result,automaticPlacementAllowed:false,liveAccessConfirmed:false,requiresDateRecheck:true,evidenceObservedAt:evidence.observedAt};
  }
  // Only uses caller-supplied leg estimates; missing legs fail closed. No coordinates,
  // straight-line ETA guessing or automatic removal of a selected stop.
  function corridorBudget(manifest,{availableMinutes,legMinutes,breakMinutes,confirmedStopIds=[],unbookedStopIds=[]}={}){
    const base={automaticPlacementAllowed:false,selectedStopIds:manifest?.orderedStops?.map(x=>x.id)||[]};
    if(manifest?.state!=='candidate_requires_date_and_route_validation'||!Array.isArray(manifest.orderedStops)||!manifest.orderedStops.length||!Number.isInteger(availableMinutes)||availableMinutes<=0||availableMinutes>1440||!Number.isInteger(breakMinutes)||breakMinutes<0||breakMinutes>availableMinutes||!legMinutes||typeof legMinutes!=='object')return {...base,state:'route_time_pending',suggestedRemovals:[]};
    const confirmed=new Set([...confirmedStopIds,...(manifest.lockedStopIds||[])]),unbooked=new Set(unbookedStopIds),stops=manifest.orderedStops;
    const evaluate=items=>{let total=breakMinutes,prev='@base';for(const x of items){const key=prev+'>'+x.id,m=legMinutes[key];if(!Object.hasOwn(legMinutes,key)||!Number.isInteger(m)||m<0||m>1440)return null;total+=m+x.minutes[1];prev=x.id;}const key=prev+'>@base',back=legMinutes[key];if(!Object.hasOwn(legMinutes,key)||!Number.isInteger(back)||back<0||back>1440)return null;return total+back;};
    const total=evaluate(stops);if(total===null)return {...base,state:'route_time_pending',suggestedRemovals:[]};
    if(total<=availableMinutes)return {...base,state:'estimated_budget_fits',estimatedMinutes:total,availableMinutes,suggestedRemovals:[],requiresDateAccessAndReservationValidation:true};
    const optional=stops.filter(x=>x.priority==='optional'&&!x.userLocked&&!confirmed.has(x.id)&&(!x.requiresReservation||unbooked.has(x.id)));
    // Rank optional removals by verified time saving, re-evaluating the whole remaining chain after each removal.
    // Keep at least one selected stop; never remove a confirmed or unknown-booking reservation.
    let remaining=[...stops],current=total;const suggestedRemovals=[];
    while(current>availableMinutes&&remaining.length>1){
      let best=null;for(const x of optional){if(!remaining.includes(x))continue;const candidate=remaining.filter(y=>y!==x),estimate=evaluate(candidate);if(estimate===null||estimate>=current)continue;if(!best||estimate<best.estimate)best={x,candidate,estimate};}
      if(!best)break;suggestedRemovals.push(best.x.id);remaining=best.candidate;current=best.estimate;
    }
    return {...base,state:current<=availableMinutes?'recommend_optional_removals':'insufficient_budget_needs_review',estimatedMinutes:total,availableMinutes,estimatedMinutesAfterSuggestions:current,suggestedRemovals,requiresDateAccessAndReservationValidation:true};
  }
  const routeReviewCopy={
    review:localized('Revisar recorrido','Review route','Route prüfen','Vérifier le parcours','Rever percurso','Verifica percorso'),
    loading:localized('Consultando información del recorrido…','Checking route information…','Routeninformationen werden geprüft…','Vérification du parcours…','A consultar informações do percurso…','Verifica delle informazioni del percorso…'),
    pending:localized('Faltan datos verificables. Conservamos todas tus paradas.','Verifiable information is missing. All your stops are kept.','Überprüfbare Daten fehlen. Alle Stopps bleiben erhalten.','Des données vérifiables manquent. Toutes vos étapes sont conservées.','Faltam dados verificáveis. Todas as suas paragens são mantidas.','Mancano dati verificabili. Tutte le tappe vengono mantenute.'),
    fit:localized('Todas las paradas caben según los datos disponibles.','All stops fit based on the available information.','Alle Stopps passen nach den verfügbaren Daten.','Toutes les étapes tiennent selon les données disponibles.','Todas as paragens cabem segundo os dados disponíveis.','Tutte le tappe rientrano secondo i dati disponibili.'),
    short:localized('Todas las paradas caben con visitas más cortas.','All stops fit with shorter visits.','Alle Stopps passen mit kürzeren Besuchen.','Toutes les étapes tiennent avec des visites plus courtes.','Todas as paragens cabem com visitas mais curtas.','Tutte le tappe rientrano con visite più brevi.'),
    alternative:localized('Para conservar las paradas prioritarias, te sugerimos omitir:','To preserve priority stops, we suggest skipping:','Um wichtige Stopps zu behalten, empfehlen wir auszulassen:','Pour conserver les étapes prioritaires, nous suggérons de retirer :','Para manter as paragens prioritárias, sugerimos omitir:','Per conservare le tappe prioritarie, suggeriamo di saltare:'),
    conflict:localized('No encontramos un recorrido que conserve todas las paradas protegidas. Revisa el horario o la fecha.','No route keeps all protected stops. Review the time window or date.','Keine Route erhält alle geschützten Stopps. Zeitfenster oder Datum prüfen.','Aucun parcours ne conserve toutes les étapes protégées. Revoyez le créneau ou la date.','Nenhum percurso mantém todas as paragens protegidas. Reveja o horário ou a data.','Nessun percorso conserva tutte le tappe protette. Rivedi orario o data.'),
    conditional:localized('Propuesta estimada, no confirmación de acceso en vivo. Verifica antes de viajar.','Estimated proposal, not live access confirmation. Check before traveling.','Geschätzter Vorschlag, keine Live-Zugangsbestätigung. Vor der Reise prüfen.','Proposition estimée, accès non confirmé en direct. Vérifiez avant le départ.','Proposta estimada, sem confirmação de acesso em tempo real. Verifique antes de viajar.','Proposta stimata, non conferma di accesso in tempo reale. Verifica prima di partire.'),
    apply:localized('Aplicar sugerencia','Apply suggestion','Vorschlag übernehmen','Appliquer la suggestion','Aplicar sugestão','Applica suggerimento'),
    back:localized('Regreso estimado','Estimated return','Geschätzte Rückkehr','Retour estimé','Regresso estimado','Rientro stimato'),
    travel:localized('Traslado','Travel','Fahrt','Trajet','Deslocação','Spostamento'),
    pause:localized('Pausa','Break','Pause','Pause','Pausa','Pausa'),
    wait:localized('Espera','Wait','Wartezeit','Attente','Espera','Attesa')
  };
  // The host supplies an authenticated evidence adapter and exact anchor/mode.
  // Never query an unconfigured provider or let an expired review change the selection.
  function mountCorridorReview(host,{lang,getContext,requestEvidence,onApply,now=()=>Date.now()}){
    if(!host||typeof getContext!=='function'||typeof requestEvidence!=='function'||typeof onApply!=='function')return null;
    const panel=make('div',null,'sj-guide'),review=make('button',L(routeReviewCopy.review,lang)),status=make('p',null,'sj-note'),details=make('div');
    review.type='button';status.setAttribute('aria-live','polite');panel.append(review,status,details);host.append(panel);
    let revision=0;
    const clear=()=>{revision++;review.disabled=false;status.textContent='';details.replaceChildren();};
    const context=()=>{try{return getContext()||{};}catch(_){return {};}};
    const evaluate=(ctx,evidence)=>corridorEvaluateEvidence(ctx.manifest,ctx.options,evidence,{now:now(),lockedStopIds:ctx.lockedStopIds||[]});
    const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
    review.onclick=async()=>{
      clear();const token=revision,ctx=context(),req=corridorEvidenceRequest(ctx.manifest,ctx.options);
      if(req.state!=='evidence_required'){status.textContent=L(routeReviewCopy.pending,lang);return;}
      review.disabled=true;status.textContent=L(routeReviewCopy.loading,lang);let evidence;
      try{evidence=await requestEvidence(req);}catch(_){evidence=null;}
      if(token!==revision)return;
      review.disabled=false;const current=context(),currentRequest=corridorEvidenceRequest(current.manifest,current.options);
      if(currentRequest.requestKey!==req.requestKey){clear();status.textContent=L(routeReviewCopy.pending,lang);return;}
      const r=evaluate(current,evidence),labels=current.labels||{},label=id=>labels[id]||current.manifest?.orderedStops?.find(x=>x.id===id)?.name||id;
      const keys={conditional_all_stops_fit:'fit',conditional_all_stops_fit_shorter_visits:'short',recommend_optional_removals:'alternative',no_feasible_protected_route:'conflict'};
      status.textContent=L(routeReviewCopy[keys[r.state]||'pending'],lang)+(r.state==='recommend_optional_removals'?' '+r.suggestedRemovals.map(label).join(', '):'');
      if(!r.timeline)return;
      details.append(make('p',L(routeReviewCopy.conditional,lang),'sj-note'));
      if(evidence?.provider==='openrouteservice'&&evidence.attribution==='© openrouteservice by HeiGIT | Data from OpenStreetMap'&&evidence.license==='https://creativecommons.org/licenses/by-sa/4.0/'){
        const credit=make('p',evidence.attribution+' · ','sj-note'),license=make('a','CC BY-SA 4.0');license.href=evidence.license;license.target='_blank';license.rel='noopener noreferrer';credit.append(license);details.append(credit);
      }
      const list=make('ol');for(const v of r.timeline.visits)list.append(make('li',clock(v.startMinute)+'–'+clock(v.endMinute)+' · '+label(v.stopId)+' · '+L(routeReviewCopy.travel,lang)+' '+v.travelMinutes+' min'+(v.breakMinutes?' · '+L(routeReviewCopy.pause,lang)+' '+v.breakMinutes+' min':'')+(v.waitingMinutes?' · '+L(routeReviewCopy.wait,lang)+' '+v.waitingMinutes+' min':'')));
      details.append(list,make('p',L(routeReviewCopy.back,lang)+': '+clock(r.timeline.returnMinute),'sj-note'));
      if(r.state==='recommend_optional_removals'){
        const button=make('button',L(routeReviewCopy.apply,lang));button.type='button';details.append(button);
        button.onclick=()=>{
          if(token!==revision)return;
          const fresh=context(),again=evaluate(fresh,evidence);
          if(again.state!=='recommend_optional_removals'||JSON.stringify(again.suggestedRemovals)!==JSON.stringify(r.suggestedRemovals)||JSON.stringify(again.retainedStopIds)!==JSON.stringify(r.retainedStopIds)){clear();status.textContent=L(routeReviewCopy.pending,lang);return;}
          clear();onApply([...again.retainedStopIds]);
        };
      }
    };
    return clear;
  }
  const CORRIDOR_STYLE='.sj-corridor{display:grid;gap:8px;min-width:0}.sj-corridor__actions{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.sj-corridor progress{width:100%;height:10px;accent-color:#168b90}.sj-corridor progress[data-pressure="minimum_visits_exhaust_window"],.sj-corridor progress[data-pressure="visit_duration_tight"]{accent-color:#c66c40}.sj-corridor__stops{display:grid;gap:8px;margin:10px 0;padding:0;list-style:none}.sj-corridor__stops li{display:grid;gap:6px;padding:12px;border:1px solid #d5e5ea;border-radius:12px;background:#fff}.sj-corridor__stops li[data-selected=true]{border-color:#168b90;background:#f0faf9}.sj-corridor__stops label{display:flex!important;align-items:flex-start!important;gap:8px;color:#143b50;cursor:pointer}.sj-corridor__stops input{flex:none!important;width:18px!important;height:18px!important;margin-top:3px!important;accent-color:#168b90}.sj-corridor__stop-copy{display:grid;gap:4px;min-width:0}.sj-corridor__stop-copy small{color:#516770}.sj-corridor__lock{justify-self:start;text-align:left!important;border:1px solid #bed7de!important;border-radius:8px!important;background:#fff!important;color:#245b69!important;padding:6px 9px!important;font-size:.8rem!important}.sj-corridor__lock[aria-pressed=true]{background:#126581!important;color:#fff!important;border-color:#126581!important}.sj-corridor__lock:disabled{opacity:.42}.sj-corridor__stops a{justify-self:start;font-size:.78rem;color:#126581}.sj-corridor button:focus-visible{outline:2px solid #d37a52;outline-offset:2px}';
  function mountCorridorStops(host,{stay,item,selection,lang,onChange,getWindow,onBudgetRefresh,routeReview,initialOpen=true}){
    if(!host||!validCorridor(item?.corridor))return false;
    const initial=selection?.stopIds||item.corridor.stops.filter(x=>x.priority==='core').map(x=>x.id);
    const chosen=new Set(initial),locked=new Set((selection?.lockedStopIds||[]).filter(id=>chosen.has(id))),panel=make('details',null,'sj-guide sj-corridor');panel.open=initialOpen;
    panel.append(make('summary',L(corridorCopy.title,lang)),make('p',L(corridorCopy.check,lang),'sj-note'));
    const controls=make('div'),all=make('button',L(corridorCopy.all,lang)),none=make('button',L(corridorCopy.none,lang)),recommended=make('button',L(corridorCopy.addRecommended,lang)),count=make('p',null,'sj-note'),budget=make('p',null,'sj-note'),meter=make('progress'),list=make('ol',null,'sj-corridor__stops');
    all.type=none.type=recommended.type='button';controls.append(all,none,recommended);count.setAttribute('aria-live','polite');budget.setAttribute('aria-live','polite');controls.className='sj-corridor__actions';meter.setAttribute('aria-label',L(corridorCopy.dwell,lang));panel.append(make('style',CORRIDOR_STYLE),controls,count,meter,budget,list);
    const selectedStops=()=>item.corridor.stops.filter(x=>chosen.has(x.id));
    let invalidateReview=null;
    const refreshBudget=()=>{
      invalidateReview?.();
      const stops=selectedStops(),p=corridorVisitBudget(stops,getWindow?.());
      meter.hidden=!stops.length||!Number.isInteger(p.availableMinutes);meter.max=p.availableMinutes||1;meter.value=Math.min(meter.max,p.max);meter.setAttribute('data-pressure',p.state);
      if(!stops.length){budget.textContent=L(corridorCopy.empty,lang);return;}
      const warning=p.state==='minimum_visits_exhaust_window'||p.state==='visit_duration_tight';
      budget.textContent=p.state==='day_window_pending'?L(corridorCopy.windowUnknown,lang):L(corridorCopy.dayBudget,lang)+': '+p.availableMinutes+' min · '+L(corridorCopy[p.state==='minimum_visits_exhaust_window'?'minTooLong':p.state==='visit_duration_tight'?'maxTight':'routePending'],lang);
      // Only offer review candidates when visit-time evidence indicates pressure.
      // Reservation-required stops are not offered as easy removals.
      if(Number.isInteger(p.remainingAtMaximum)){const fmt=n=>String(n)+' min';if(p.remainingAtMinimum<0)budget.textContent+=' · '+L(corridorCopy.excess,lang)+': '+fmt(Math.max(0,-p.remainingAtMinimum))+' – '+fmt(-p.remainingAtMaximum);if(p.remainingAtMinimum>=0)budget.textContent+=' · '+L(corridorCopy.room,lang)+': '+fmt(Math.max(0,p.remainingAtMaximum))+' – '+fmt(p.remainingAtMinimum);}
      const optional=stops.filter(x=>x.priority==='optional'&&!x.requiresReservation&&!locked.has(x.id));
      if(warning&&optional.length)budget.textContent+=' · '+L(corridorCopy.tight,lang)+': '+optional.map(x=>L(x.labelByLanguage,lang)).join(', ');else if(warning)budget.textContent+=' · '+L(corridorCopy.noOptional,lang);
    };
    onBudgetRefresh?.(refreshBudget);
    const boxes=[];const refresh=()=>{const stops=selectedStops(),est=corridorVisitEstimate(stops);count.textContent=L(corridorCopy.selected,lang)+': '+stops.length+'/'+item.corridor.stops.length+(stops.length?' · '+L(corridorCopy.dwell,lang)+': '+est.min+'–'+est.max+' min':'');all.disabled=stops.length===item.corridor.stops.length;none.disabled=!stops.length;recommended.disabled=item.corridor.stops.every(x=>x.priority!=='core'||chosen.has(x.id));if(locked.size)count.textContent+=' · '+L(corridorCopy.protectedCount,lang)+': '+locked.size;for(const {x,box,lock,li} of boxes){li.setAttribute('data-selected',String(box.checked));lock.disabled=!box.checked;lock.setAttribute('aria-pressed',String(locked.has(x.id)));lock.textContent=L(locked.has(x.id)?corridorCopy.protected:corridorCopy.protect,lang);}
      refreshBudget();onChange?.(corridorSelection(stay,item.id,stops.map(x=>x.id),[...locked]));};

    for(const x of (initialOpen===false?[...item.corridor.stops].sort((a,b)=>Number(b.priority==='core')-Number(a.priority==='core')):item.corridor.stops)){const li=make('li'),label=make('label'),box=make('input'),body=make('span',null,'sj-corridor__stop-copy'),lock=make('button',null,'sj-corridor__lock');box.type='checkbox';box.checked=chosen.has(x.id);box.setAttribute('aria-label',L(x.labelByLanguage,lang));body.append(make('strong',L(x.labelByLanguage,lang)),make('small',L(corridorCopy[x.priority],lang)+' · '+(Array.isArray(x.categories)?x.categories.filter(k=>allowedCategories.has(k)).map(k=>L(copy.categories[k],lang)).join(' · ')+' · ':'')+x.minutes.join('–')+' min'+(x.requiresReservation?' · '+L(corridorCopy.reserve,lang):'')));label.append(box,body);li.append(label);const link=make('a',L(copy.source,lang));link.href=x.source;link.target='_blank';link.rel='noopener noreferrer';lock.type='button';lock.setAttribute('aria-label',L(corridorCopy.protect,lang)+': '+L(x.labelByLanguage,lang));lock.onclick=()=>{if(!box.checked)return;locked.has(x.id)?locked.delete(x.id):locked.add(x.id);refresh();};li.append(lock,link);list.append(li);boxes.push({x,box,lock,li});box.onchange=()=>{if(box.checked)chosen.add(x.id);else{chosen.delete(x.id);locked.delete(x.id);}refresh();};}
    if(initialOpen===false&&item.corridor.stops.some(x=>x.categories?.length)){
      const filters=make('div',null,'sj-category-chips'),choices=['',...new Set(item.corridor.stops.flatMap(x=>x.categories||[]).filter(k=>allowedCategories.has(k)))];
      for(const k of choices){const b=make('button',L(k?copy.categories[k]:copy.all,lang));b.type='button';b.setAttribute('aria-pressed',String(!k));b.onclick=()=>{for(const t of filters.children)t.setAttribute('aria-pressed',String(t===b));for(const {x,li} of boxes)li.hidden=Boolean(k&&!x.categories?.includes(k));};filters.append(b);}list.before(filters);
    }
    const setAll=value=>{chosen.clear();if(!value)locked.clear();for(const {x,box} of boxes){box.checked=value;if(value)chosen.add(x.id);}refresh();};
    all.onclick=()=>setAll(true);none.onclick=()=>setAll(false);
    // Explicit additive recommendation: never discard optional stops already chosen.
    recommended.onclick=()=>{for(const {x,box} of boxes)if(x.priority==='core'){box.checked=true;chosen.add(x.id);}refresh();};
    if(routeReview?.getOptions&&routeReview?.requestEvidence)invalidateReview=mountCorridorReview(panel,{lang,requestEvidence:routeReview.requestEvidence,now:routeReview.now,getContext:()=>{
      const selection=corridorSelection(stay,item.id,selectedStops().map(x=>x.id),[...locked]);
      const manifest=selection&&corridorManifest(stay,{place:item.name,countryCode:stay.countryCode,corridorSelection:selection});
      const options=routeReview.getOptions()||{};
      return {manifest,options:{...options,window:getWindow?.()},lockedStopIds:[...new Set([...(options.lockedStopIds||[]),...locked])],labels:Object.fromEntries(item.corridor.stops.map(x=>[x.id,L(x.labelByLanguage,lang)]))};
    },onApply:ids=>{if([...locked].some(id=>!ids.includes(id)))return;chosen.clear();for(const {x,box} of boxes){box.checked=ids.includes(x.id);if(box.checked)chosen.add(x.id);}refresh();}});
    panel.append(make('p',L(corridorCopy.services,lang),'sj-note'));host.append(panel);refresh();return true;
  }
  function mountSavedCorridor(host,{stay,dt,lang,onChange,nextStay,onBudgetRefresh,routeReview}){
    const raw=dt?.corridorSelection,match=corridorItem(stay,raw?.excursionId);
    if(!match||raw.version!==1||raw.cityId!==match.city.id||![norm(match.item.name),norm(match.item.corridor.routeName||match.item.name)].includes(norm(dt.place))||String(dt.countryCode||stay.countryCode).toUpperCase()!==match.city.countryCode||!Array.isArray(raw.stopIds))return false;
    // An explicitly cleared selection is an editable draft, never a valid manifest.
    // Keeping its controls mounted lets travelers select stops again after a redraw.
    if(raw.stopIds.length&&!corridorManifest(stay,dt))return false;
    return mountCorridorStops(host,{stay,item:match.item,selection:raw,lang,onChange,getWindow:()=>corridorDayWindow(stay,dt.day,{nextStay,dt}),onBudgetRefresh,routeReview});
  }
  // A traveler-declared booked excursion is one protected operator-owned block.
  // Never infer its individual legs, stops, ticket inventory or travel time.
  function bookedTourPlan(stay,dt,{transitionDay=false}={}){
    const tour=dt?.contractedTour,day=Number(dt?.day);
    if(!tour)return null;
    const pending=reason=>({state:'review_required',reason});
    const date=Number.isInteger(day)&&day>=1&&day<=Number(stay?.days)?windowDate(stay.startDate,day-1):null;
    const start=minutes(tour.start),end=minutes(tour.end);
    if(!date||!stay?.id||!dt.id||!String(dt.place||'').trim()||stay.transitOnly||stay.purpose==='sleep_only')return pending('invalid_day');
    if(start===null||end===null||end-start<15||!String(tour.details||'').trim())return pending('invalid_booking');
    if(transitionDay)return pending('inter_stay_transition_day');
    const hours=stay.perDay?.[day-1]||{};
    const ready=day===1?Math.max(minutes(stay.firstDayReadyTime)??0,minutes(stay.arrivalTime)??0):0;
    if(start<Math.max(ready,minutes(hours.start)??0)||end>(minutes(hours.end)??1440))return pending('day_window_conflict');
    const manifest=dt.corridorSelection?corridorManifest(stay,dt):null;
    if(dt.corridorSelection&&!manifest)return pending('invalid_day');
    return {state:'booked_window',date,start:tour.start,end:tour.end,place:dt.place,base:stay.place,stay_id:stay.id,tour_id:dt.id,details:String(tour.details).trim().slice(0,1000),selected_stops:(manifest?.orderedStops||[]).map(x=>x.name),source:'USER_DECLARED_BOOKING'};
  }
  function bookedTourReviewMessage(reason,lang){
    const messages={
      invalid_booking:localized('Indica el operador, punto de encuentro y horas de inicio y regreso del tour.','Enter the operator, meeting point and tour start and return times.','Gib Anbieter, Treffpunkt sowie Start- und Rückkehrzeit an.','Indiquez l’opérateur, le rendez-vous et les heures de départ et de retour.','Indique o operador, ponto de encontro e horas de início e regresso.','Indica operatore, punto di incontro e orari di inizio e rientro.'),
      invalid_day:localized('Elige un día de visita válido para este tour.','Choose a valid sightseeing day for this tour.','Wähle einen gültigen Besichtigungstag für diese Tour.','Choisissez un jour de visite valide pour cette excursion.','Escolha um dia de visita válido para esta excursão.','Scegli un giorno di visita valido per questo tour.'),
      inter_stay_transition_day:localized('Para proteger tu reserva, elige un día sin traslados entre destinos.','To protect your booking, choose a day without inter-destination transfers.','Wähle zum Schutz deiner Buchung einen Tag ohne Ortswechsel.','Pour protéger votre réservation, choisissez un jour sans transfert entre destinations.','Para proteger a reserva, escolha um dia sem deslocações entre destinos.','Per proteggere la prenotazione, scegli un giorno senza trasferimenti tra destinazioni.'),
      day_window_conflict:localized('El tour no cabe en tus horas disponibles. Ajusta las horas de la estancia o el día del tour.','The tour does not fit your available hours. Adjust the stay hours or tour day.','Die Tour passt nicht in deine verfügbaren Zeiten. Passe die Aufenthaltszeiten oder den Tag an.','L’excursion ne tient pas dans vos horaires. Ajustez les heures du séjour ou le jour de l’excursion.','A excursão não cabe no horário disponível. Ajuste as horas da estadia ou o dia.','Il tour non rientra negli orari disponibili. Modifica gli orari del soggiorno o il giorno.')
    };return L(messages[reason]||messages.invalid_booking,lang);
  }
  function bookedTourRowCopy(plan,lang){
    const heading=L(localized('Tour contratado','Booked tour','Gebuchte Tour','Excursion réservée','Excursão contratada','Tour prenotato'),lang);
    const note=L(localized('Según tu reserva. Confirma los detalles y las paradas con tu operador; ITBMO no realiza una nueva reserva.','Based on your booking. Confirm details and stops with your operator; ITBMO does not make a new booking.','Laut deiner Buchung. Bestätige Details und Stopps beim Anbieter; ITBMO bucht nicht erneut.','Selon votre réservation. Confirmez les détails et les arrêts auprès de l’opérateur ; ITBMO ne réserve pas de nouveau.','Segundo a tua reserva. Confirma os detalhes e paragens com o operador; o ITBMO não faz nova reserva.','Secondo la tua prenotazione. Conferma dettagli e tappe con l’operatore; ITBMO non fa una nuova prenotazione.'),lang);
    const stops=(plan.selected_stops||[]).length?L(localized('Paradas de interés (confirmar con operador)','Stops of interest (confirm with operator)','Gewünschte Stopps (beim Anbieter bestätigen)','Arrêts souhaités (à confirmer avec l’opérateur)','Paragens de interesse (confirmar com o operador)','Tappe di interesse (da confermare con l’operatore)'),lang)+': '+plan.selected_stops.join(', '):'';
    return {activity:heading+' · '+plan.place,durationLabel:L(localized('Actividad','Activity','Aktivität','Activité','Atividade','Attività'),lang),notes:[note,plan.details,stops].filter(Boolean).join(' · ')};
  }
  function progressiveSavedExcursion(stay,item,city){
    if(stay?.transitOnly||!item||!city)return null;
    return (stay.dayTrips||[]).find(dt=>{if(dt.countryCode&&String(dt.countryCode).toUpperCase()!==city.countryCode)return false;const sel=dt.corridorSelection;if(sel)return sel.cityId===city.id&&sel.excursionId===item.id;
      return norm(dt.place)===norm(item.name);})||null;
  }
  function progressiveExcursionSummary(dt,lang){
    const day=Number(dt?.day);if(!Number.isInteger(day)||day<1||day>30)return '';
    const scheduled=L(localized('Añadida · Día','Added · Day','Hinzugefügt · Tag','Ajoutée · Jour','Adicionada · Dia','Aggiunta · Giorno'),lang)+' '+day;
    const tour=dt.contractedTour;
    if(!tour?.details||!/^([01]\d|2[0-3]):[0-5]\d$/.test(tour.start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(tour.end)||tour.end<=tour.start)return scheduled;
    return scheduled+' · '+L(localized('Tour contratado','Booked tour','Gebuchte Tour','Excursion réservée','Excursão contratada','Tour prenotato'),lang)+' · '+tour.start+'–'+tour.end;
  }
  function mountExcursions(host,{stay,nextStay,otherStays=[],lang,onSelect,routeReview,early=false,onDraft,progressive=false}){
    const city=getCity(stay?.place,stay?.countryCode);if(!stay||stay.transitOnly||!host||typeof onSelect!=='function')return false;
    if(!city)return loadCityForPanel(host,stay,lang,()=>mountExcursions(host,{stay,nextStay,otherStays,lang,onSelect,routeReview,early,onDraft,progressive}));
    const panel=section(host,L(copy.excursions,lang),lang),q=make('input');q.type='search';q.placeholder=L(copy.search,lang);q.setAttribute('aria-label',q.placeholder);panel.append(q);
    const dates=Array.from({length:Math.min(30,Number(stay.days)||1)},(_,i)=>windowDate(stay.startDate,i));
    const filter=categoryFilter(city.excursions.filter(x=>dates.some(d=>season(x,d)!=='unavailable')),lang,'excursions');panel.append(filter);if(early||host.closest?.('.sj-studio'))mountCategoryChips(panel,filter);
    // Search/category redraws must not reset a traveler's in-progress choices.
    // Store an explicit empty selection separately from a never-opened card.
    const drafts=new Map();
    const list=make('div',null,'sj-grid'),empty=make('p',L(corridorCopy.noResults,lang),'sj-note');empty.setAttribute('aria-live','polite');panel.append(list,empty);const render=()=>{list.replaceChildren();let visible=0;for(const item of city.excursions){
      if(filter.value&&!itemCategories(item,'excursions').includes(filter.value))continue;
      const stopSearch=validCorridor(item.corridor)?item.corridor.stops.map(x=>x.name+' '+L(x.labelByLanguage,lang)).join(' '):'';
      if(q.value&&!norm(item.name+' '+L(item.labelByLanguage,lang)+' '+L(item.description,lang)+' '+stopSearch).includes(norm(q.value)))continue;
      let seasons=Array.from({length:Math.min(30,Number(stay.days)||1)},(_,i)=>season(item,windowDate(stay.startDate,i)));if(seasons.every(s=>s==='unavailable'))continue;
      const c=card(item,city,lang);const conflict=[...otherStays,...(stay.dayTrips||[])].some(s=>norm(s.place)===norm(item.name));const days=eligibleDays(stay,item,{nextStay,allowProvisional:true});
      const saved=stay.discoveryExcursions?.[item.id];const draft=drafts.get(item.id)||(saved?{...saved}:{});drafts.set(item.id,draft);
      if(progressive&&!c.querySelector?.('figure'))c.prepend(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'));
      const savedTrip=progressive?progressiveSavedExcursion(stay,item,city):null;
      if(savedTrip){c.dataset.selected='true';c.append(make('strong',progressiveExcursionSummary(savedTrip,lang),'sj-interest-badge'));list.append(c);visible++;continue;}
      if(!early&&draft.interested)c.prepend(make('small',L(localized('Elegida · asignar día','Chosen · assign day','Gewählt · Tag zuweisen','Choisie · choisir un jour','Escolhida · atribuir dia','Scelta · assegna giorno'),lang),'sj-interest-badge'));
      let picked=null,addButton=null,daySelect=null,refreshBudget=null;if(validCorridor(item.corridor))mountCorridorStops(c,{stay,item,selection:Object.hasOwn(draft,'stopIds')?{stopIds:draft.stopIds,lockedStopIds:draft.lockedStopIds||[]}:null,lang,initialOpen:!early&&!progressive,getWindow:()=>corridorDayWindow(stay,Number(daySelect?.value||days.find(d=>d.day===draft.day)?.day||days[0]?.day),{nextStay}),onBudgetRefresh:fn=>refreshBudget=fn,routeReview,onChange:value=>{picked=value;draft.stopIds=value?[...value.stopIds]:[];draft.lockedStopIds=value?[...(value.lockedStopIds||[])]:[];if(early&&draft.interested)onDraft?.(item.id,{...draft});if(addButton)addButton.disabled=!value;}});
      if(early){
        if(!progressive&&!c.querySelector?.('figure'))c.prepend(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'));
        if(item.extension)c.append(make('small',L(copy.extension,lang),'sj-warning'));
        else{const interest=make('button',L(draft.interested?localized('Elegida · asignar día','Chosen · assign day','Gewählt · Tag zuweisen','Choisie · choisir un jour','Escolhida · atribuir dia','Scelta · assegna giorno'):localized('Me interesa','I’m interested','Interessiert mich','Cela m’intéresse','Tenho interesse','Mi interessa'),lang),'sj-studio__add');interest.type='button';interest.setAttribute('aria-pressed',String(Boolean(draft.interested)));interest.onclick=()=>{draft.interested=!draft.interested;onDraft?.(item.id,{...draft});interest.textContent=L(draft.interested?localized('Elegida · asignar día','Chosen · assign day','Gewählt · Tag zuweisen','Choisie · choisir un jour','Escolhida · atribuir dia','Scelta · assegna giorno'):localized('Me interesa','I’m interested','Interessiert mich','Cela m’intéresse','Tenho interesse','Mi interessa'),lang);interest.setAttribute('aria-pressed',String(draft.interested));const p=c.querySelector?.('.sj-corridor');if(draft.interested&&p)p.open=true;};c.append(interest);}
      }else if(item.extension||conflict||!days.length){c.append(make('small',L(item.extension?copy.extension:conflict?copy.conflict:copy.noDay,lang),'sj-warning'));}
      else {const select=make('select');daySelect=select;select.onchange=()=>{draft.day=Number(select.value);refreshBudget?.();};select.setAttribute('aria-label',L(copy.selectDay,lang));for(const d of days){const o=make('option',d.date+(d.provisional?' · '+L(copy.provisional,lang):'')+(d.status==='conditional'?' · '+L(copy.conditional,lang):''));o.value=d.day;select.append(o);}select.value=String(days.find(d=>d.day===draft.day)?.day||days[0].day);draft.day=Number(select.value);const b=make('button',L(copy.add,lang));b.type='button';addButton=b;if(validCorridor(item.corridor))b.disabled=!picked;b.onclick=()=>{if(!validCorridor(item.corridor)||picked)onSelect(item,Number(select.value),picked);};c.append(select,b);refreshBudget?.();}
      if(progressive&&draft.interested&&!early){const discard=make('button',L(studioCopy.remove,lang));discard.type='button';discard.onclick=()=>{draft.interested=false;onDraft?.(item.id,draft);render();};c.append(discard);}
      list.append(c);visible++;
    }empty.hidden=visible>0;};q.oninput=render;filter.onchange=render;render();panel.append(make('p',L(copy.manual,lang),'sj-note'));if(!progressive)freeGuide(panel,city,lang);return true;
  }
  function stayAttractions(stay,city,lang,query='',category=''){
    if(!city||stay?.transitOnly)return [];
    const dates=Array.from({length:Math.min(30,Math.max(1,Number(stay.days)||1))},(_,i)=>windowDate(stay.startDate,i));
    return city.attractions.filter(x=>(!category||itemCategories(x,'attractions').includes(category))&&dates.some(d=>season(x,d)!=='unavailable')&&(!query||norm(x.name+' '+L(x.labelByLanguage,lang)+' '+L(x.description,lang)).includes(norm(query)))).sort((a,b)=>Number(itemCategories(b,'attractions').includes('imperdibles'))-Number(itemCategories(a,'attractions').includes('imperdibles')));
  }
  function routeSelection(stay){
    const city=getCity(stay?.place,stay?.countryCode);
    if(!city||stay?.transitOnly||stay.smartJourney?.cityId!==city.id||!savedSelectionScope(stay,city))return [];
    const ids=new Set(Array.isArray(stay.smartJourney?.attractionIds)?stay.smartJourney.attractionIds:[]);
    return stayAttractions(stay,city,'en').filter(item=>ids.has(item.id));
  }
  // Traveler selection is authoritative; catalog availability is not. Bind
  // the snapshot to the entered destination, not a catalog slug (aliases,
  // Unicode names and later catalog migrations need not share that slug).
  function savedSelectionScope(stay,city){
    const saved=stay?.smartJourney;
    if(!saved||!stay?.place||!stay.countryCode||stay.transitOnly||!Array.isArray(saved.attractionIds))return false;
    const country=String(stay.countryCode).toUpperCase();
    if(typeof saved.cityId!=='string'||!saved.cityId.startsWith(country+'-'))return false;
    if(typeof saved.identity==='string')return saved.identity===stayIdentity(stay);
    // Legacy snapshots have no explicit scope; only recover when the old
    // catalog identity can be proven, rather than guessing an alias.
    const expected=country+'-'+norm(stay.place).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    return saved.cityId===(city?.id||expected);
  }
  function savedPlaceCards(stay){
    const city=getCity(stay?.place,stay?.countryCode),saved=stay?.smartJourney;
    if(!savedSelectionScope(stay,city))return [];
    const sameCatalog=city?.id===saved.cityId;
    const current=routeSelection(stay).map(item=>({id:item.id,name:item.name,status:'catalog'}));
    const known=new Set(sameCatalog?(city?.attractions||[]).map(item=>item.id):[]);
    const available=new Set(stayAttractions(stay,city,'en').map(item=>item.id));
    const pending=[];
    for(const x of (Array.isArray(saved.attractionNames)?saved.attractionNames:[]).slice(0,100)){
      if(!x||!validText(x.name)||!saved.attractionIds.includes(x.id)||known.has(x.id))continue;
      const name=cleanWorkingName(x.name);if(!name)continue;
      if(city&&!sameCatalog){
        const matches=city.attractions.filter(i=>[i.name,...Object.values(i.labelByLanguage||{})].some(label=>norm(label)===norm(name)));
        if(matches.length===1){const item=matches[0];if(available.has(item.id)&&!current.some(c=>c.id===item.id))current.push({id:item.id,name:item.name,status:'catalog'});continue;}
        // An ID from another catalog revision may now refer to a different
        // place. Keep the requested name separate until proven equivalent.
        pending.push({id:'pending:'+norm(name),name,status:'pending'});
      }else pending.push({id:x.id,name,status:'pending'});
    }
    return [...current,...pending];
  }
  function genericPlaceCard(stay,name){
    const value=cleanWorkingName(name);
    if(!value||!stay?.place||!stay?.countryCode||stay.transitOnly)return null;
    const identity=stayIdentity(stay);
    return {id:'manual:'+identity+':'+norm(value),name:value,identity,status:'pending',verified:false};
  }
  function routeMustDo(stays,place,existing){
    if(String(existing||'').trim())return existing;
    const matching=stays.filter(st=>!st.transitOnly&&norm(st.place)===norm(place));
    if(new Set(matching.map(st=>String(st.countryCode||'').toUpperCase())).size!==1)return existing||'';
    return [...new Map(matching.flatMap(st=>studioSelections(st).places.map(item=>item.name)).map(name=>[norm(name),name])).values()].join('\n');
  }
  const stayIdentity=stay=>String(stay?.countryCode||'').toUpperCase()+':'+norm(stay?.place);
  const cleanWorkingName=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,120):'';
  function workingNames(stay){
    const data=stay?.workingAttractions;
    if(stay?.transitOnly||data?.identity!==stayIdentity(stay)||!Array.isArray(data?.names))return [];
    return [...new Map(data.names.map(cleanWorkingName).filter(Boolean).map(n=>[norm(n),n])).values()].slice(0,15);
  }
  function workingMatch(stay,name,qid=''){
    const city=getCity(stay?.place,stay?.countryCode);if(!city||stay?.transitOnly)return null;
    const matches=city.attractions.filter(item=>qid?item.source==='https://www.wikidata.org/wiki/'+qid:[item.name,...Object.values(item.labelByLanguage||{})].some(label=>norm(label)===norm(name)));
    return matches.length===1?{city,item:matches[0]}:null;
  }
  // Discovery before logistics: only catalog-backed destinations and genuine photos.
  const discoveryCopy={
    destinations:localized('Elige un destino','Choose a destination','Wähle ein Reiseziel','Choisissez une destination','Escolha um destino','Scegli una destinazione'),
    more:localized('O busca cualquier otra ciudad','Or search for any other city','Oder suche eine andere Stadt','Ou recherchez une autre ville','Ou pesquise outra cidade','Oppure cerca un’altra città'),
    preview:localized('Ideas para tu estancia','Ideas for your stay','Ideen für deinen Aufenthalt','Idées pour votre séjour','Ideias para a sua estadia','Idee per il tuo soggiorno'),
    hint:localized('Después de elegir las fechas podrás añadir lugares y excursiones a tu recorrido.','Choose your dates to add places and day trips to your journey.','Wähle deine Daten, um Orte und Ausflüge hinzuzufügen.','Choisissez vos dates pour ajouter des lieux et excursions.','Escolha as datas para adicionar locais e excursões.','Scegli le date per aggiungere luoghi ed escursioni.')
  };
  const displayCityNames={'IS-reykjavik':'Reykjavík','ES-barcelona':'Barcelona','FI-rovaniemi':'Rovaniemi','FR-paris':'Paris','JP-kyoto':'Kyoto','PE-cusco':'Cusco'};
  function mountDestinationCards(host,{countryCode,lang,onPick}={}){
    if(!host||typeof onPick!=='function')return false;
    const items=cities.filter(c=>!countryCode||c.countryCode===countryCode).slice(0,6);
    host.replaceChildren();if(!items.length)return false;
    const root=make('section',null,'sj-destination-picker'),grid=make('div',null,'sj-destination-grid');
    root.append(make('h4',L(discoveryCopy.destinations,lang)),grid);
    for(const city of items){
      const place=displayCityNames[city.id]||city.aliases[0],entry=make('article',null,'sj-destination-card');
      const photoItem=city.attractions.find(i=>verifiedPhoto(city,i)),figure=photoItem?photoFigure(city,photoItem):null;if(figure)entry.append(figure);
      const country=localizedCountryName(city.countryCode,lang);
      const button=make('button',null,'sj-destination-select');button.type='button';button.append(make('strong',place),make('small',country),make('span','↗','sj-destination-arrow'));button.onclick=()=>onPick({place,countryCode:city.countryCode});
      if(!figure){const fallback=make('div',null,'sj-destination-art');fallback.setAttribute('aria-hidden','true');fallback.append(make('span','✦'));entry.append(fallback);}
      entry.append(button);grid.append(entry);
    }
    root.append(make('p',L(discoveryCopy.more,lang),'sj-note'));host.append(root);return true;
  }
  function localizedCountryName(code,lang,fallback=''){
    const value=String(code||'').trim().toUpperCase();
    if(!/^[A-Z]{2}$/.test(value))return fallback||value;
    try{return new Intl.DisplayNames([language(lang)],{type:'region',fallback:'none'}).of(value)||fallback||value;}catch{return fallback||value;}
  }
  function mountDestinationDiscovery(host,{stay,lang,onAttractions,onWorking,onExcursionDraft,onTiming,progressive=false}={}){
    if(!host||!stay?.place||!stay.countryCode||stay.transitOnly)return false;
    const root=make('section',null,'sj-early-discovery'),hero=make('div',null,'sj-city-hero'),city=getCity(stay.place,stay.countryCode);
    const photo=city?.attractions.find(i=>verifiedPhoto(city,i));if(photo){const figure=photoFigure(city,photo);if(figure)hero.append(figure);}
    const title=make('div',null,'sj-city-hero__title');title.append(make('strong',stay.place),make('span',localizedCountryName(stay.countryCode,lang,stay.country)));hero.append(title);root.append(hero);
    const nav=make('nav',null,'sj-discovery-tabs'),places=make('section'),tours=make('section'),tray=make('div',null,'sj-discovery-selected');
    const placeButton=make('button',L(studioCopy.places,lang)),tourButton=make('button',L(studioCopy.trips,lang));placeButton.type=tourButton.type='button';
    const show=t=>{places.hidden=t==='trips';tours.hidden=t!=='trips';placeButton.setAttribute('aria-pressed',String(t!=='trips'));tourButton.setAttribute('aria-pressed',String(t==='trips'));};placeButton.onclick=()=>show('places');tourButton.onclick=()=>show('trips');nav.append(placeButton,tourButton);
    const refresh=()=>{const selected=studioSelections(stay).places.length;const drafts=Object.values(stay.discoveryExcursions||{}).filter(x=>x.interested).length;tray.textContent=L(copy.selected,lang)+': '+selected+' · '+L(studioCopy.trips,lang)+': '+drafts;};
    const timing=make('button',L(localized('Definir fechas y duración','Set dates and duration','Daten und Dauer festlegen','Définir les dates et la durée','Definir datas e duração','Imposta date e durata'),lang),'sj-discovery-timing');timing.type='button';timing.onclick=onTiming;
    root.append(tray,nav,places,tours);if(!progressive)root.insertBefore(timing,nav);host.replaceChildren(root);show('places');if(progressive)mountCatalogInfo(root,stay,lang);
    mountRoutePreferences(places,{stay,lang,studio:true,progressive,onChange:x=>{onAttractions?.(x);refresh();}});
    mountWorkingAttractions(places,{stay,lang,studio:true,onChange:x=>{onWorking?.(x);refresh();}});
    mountExcursions(tours,{stay,lang,early:true,progressive,onSelect(){},onDraft:(id,draft)=>{onExcursionDraft?.(id,draft);refresh();}});refresh();return true;
  }
  function mountStayDiscoveryPreview(host,{stay,lang}={}){
    if(!host||!stay?.place||!stay.countryCode||stay.transitOnly)return false;
    const identity=stayIdentity(stay),root=make('section',null,'sj-stay-preview'),grid=make('div',null,'sj-stay-preview-grid'),note=make('p',L(discoveryCopy.hint,lang),'sj-note');
    root.append(make('h4',L(discoveryCopy.preview,lang)),grid,note);host.replaceChildren(root);
    const render=()=>{
      if(!root.isConnected||stayIdentity(stay)!==identity||stay.transitOnly)return;
      grid.replaceChildren();
      const city=getCity(stay.place,stay.countryCode);
      if(city){
        for(const item of stayAttractions(stay,city,lang).slice(0,3)){
          const c=card(item,city,lang);if(!c.querySelector('figure'))c.prepend(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'));grid.append(c);
        }
      }else{
        for(const item of (workingCatalog.get(requestKey(stay))||[]).slice(0,3)){
          const c=make('div',null,'sj-card');c.append(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'),make('strong',L(item.labels,lang)||item.name));
          const loc=language(lang),description=item.descriptions?.[loc]||item.descriptions?.[loc.split('-')[0]];
          if(description)c.append(make('p',description));c.append(make('small',L(copy.workingCaution,lang),'sj-warning'));grid.append(c);
        }
      }
      root.hidden=grid.children.length===0;
    };
    render();requestCity(stay).then(render);return true;
  }
  function mountWorkingAttractions(host,{stay,lang,onChange,studio=false}){
    if(!host||!stay||stay.transitOnly)return false;
    const identity=stayIdentity(stay),names=workingNames(stay),panel=make('details',null,'sj-panel');
    const sourceIds=new Map(Object.entries(stay.workingAttractions?.identity===identity?stay.workingAttractions?.sourceIds||{}:{}).filter(([name,id])=>names.some(n=>norm(n)===name)&&typeof id==='string'&&/^Q[1-9][0-9]*$/.test(id)));
    panel.append(make('summary',L(copy.workingTitle,lang)),make('p',L(copy.workingHint,lang),'sj-note'));
    panel.open=studio||names.length>0||!getCity(stay.place,stay.countryCode);
    const input=make('input'),add=make('button',L(copy.workingAdd,lang)),list=make('div',null,'sj-grid'),research=make('div');
    input.type='text';input.maxLength=120;input.placeholder=L(copy.workingPlaceholder,lang);input.setAttribute('aria-label',input.placeholder);
    add.type='button';const count=make('p',null,'sj-note');count.setAttribute('aria-live','polite');
    const publicControls=make('div'),publicSearch=make('button',L(copy.workingPublicSearch,lang)),publicHint=make('p',L(copy.workingPublicHint,lang),'sj-note'),publicStatus=make('p',null,'sj-note');
    publicControls.hidden=true;publicSearch.type='button';publicStatus.setAttribute('role','status');publicStatus.setAttribute('aria-live','polite');publicControls.append(publicHint,publicSearch,publicStatus);
    panel.append(input,add,publicControls,count,list);if(studio){research.className="sj-progressive-research";host.append(research,panel);}else{panel.append(research);host.append(panel);}
    const render=()=>{
      list.replaceChildren();count.textContent=names.length+'/15 · '+L(copy.workingLimit,lang);add.disabled=names.length>=15;
      for(const name of names){const match=workingMatch(stay,name,sourceIds.get(norm(name))),c=match?card(match.item,match.city,lang):make('div',null,'sj-card'),remove=make('button',L(copy.workingRemove,lang));remove.type='button';remove.onclick=()=>{names.splice(names.indexOf(name),1);sourceIds.delete(norm(name));save();};if(!match){const generic=genericPlaceCard(stay,name);if(generic){c.setAttribute('data-place-id',generic.id);c.append(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'),make('strong',generic.name),make('small',L(copy.workingCaution,lang),'sj-warning'));}}c.append(make('p',L(match?copy.workingUpdated:copy.workingSaved,lang),'sj-note'),remove);list.append(c);}
      research.replaceChildren();const candidates=workingCatalog.get(requestKey(stay))||[];
      if(!candidates.length)return;
      research.append(make('h4',L(copy.workingResearch,lang)),make('p',L(copy.workingCaution,lang),'sj-warning'));
      const grid=make('div',null,'sj-grid');
      for(const item of candidates){const c=make('div',null,'sj-card'),select=make('button',L(copy.workingAdd,lang)),src=make('a',L(copy.source,lang));src.href=item.source;src.target='_blank';src.rel='noopener noreferrer';
        c.append(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'),make('strong',L(item.labels,lang)||item.name));const locale=language(lang);const description=item.descriptions?.[locale]||item.descriptions?.[locale.split('-')[0]];if(description)c.append(make('p',description));
        const categories=(Array.isArray(item.categories)?item.categories:[]).filter(k=>allowedCategories.has(k)).map(k=>L(copy.categories[k],lang));if(categories.length)c.append(make('small',categories.join(' · ')));
        if(item.mapUrl){const map=make('a',L(copy.sourceMap,lang));map.href=item.mapUrl;map.target='_blank';map.rel='noopener noreferrer';c.append(map);}
        select.type='button';select.disabled=names.length>=15||names.some(n=>norm(n)===norm(item.name));select.onclick=()=>insert(item.name,item.id);c.append(src,select);grid.append(c);}
      research.append(grid);
    };
    const save=()=>{if(stay.transitOnly||identity!==stayIdentity(stay))return;onChange?.({identity,names:[...names],sourceIds:Object.fromEntries(sourceIds)});render();};
    const insert=(value,qid)=>{const name=cleanWorkingName(value);if(!name||names.length>=15||names.some(n=>norm(n)===norm(name)))return;names.push(name);if(typeof qid==='string'&&/^Q[1-9][0-9]*$/.test(qid))sourceIds.set(norm(name),qid);input.value='';save();};
    add.onclick=()=>insert(input.value);input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();insert(input.value);}});
    const active=()=>host.isConnected&&panel.isConnected&&!stay.transitOnly&&identity===stayIdentity(stay);
    const capability=()=>catalogDemandCapability(stay).then(enabled=>{if(active())publicControls.hidden=!enabled;});
    publicSearch.onclick=async()=>{if(!active()||publicControls.hidden||publicSearch.disabled)return;const value=input.value.trim();if(value.length>120||/[\x00-\x1f\x7f]/.test(value))return;publicSearch.disabled=true;publicStatus.textContent=L(copy.workingPublicSearching,lang);
      const cards=await searchPublicCatalog({place:stay.place,countryCode:stay.countryCode,transitOnly:stay.transitOnly},value);
      if(!active())return;publicSearch.disabled=false;publicStatus.textContent=L(cards.length?copy.workingPublicFound:copy.workingPublicUnavailable,lang);render();
    };
    render();
    const refresh=()=>{requestCity({place:stay.place,countryCode:stay.countryCode}).then(()=>{if(!active())return;render();if(studio)requestFallbackDiscovery(stay).then(()=>{if(active())render();});});if(panel.open)capability();};refresh();panel.addEventListener('toggle',()=>{if(panel.open)refresh();});
    return true;
  }
  const routeTextFields=['mustDo','lodgingText','reservations','avoid','notes'];
  function routeDraft(stay){
    const saved=stay?.routePreferences;
    if(stay?.transitOnly||!saved||saved.identity!==stayIdentity(stay))return {};
    const out={};
    for(const key of routeTextFields)if(typeof saved[key]==='string')out[key]=saved[key].slice(0,2000);
    if(['recommend','hotel','area','address'].includes(saved.lodgingChoice))out.lodgingChoice=saved.lodgingChoice;
    if(['recommend','walk','public','car','taxi','mixed','bike'].includes(saved.localTransport))out.localTransport=saved.localTransport;
    if(['relaxed','balanced','intense'].includes(saved.pace))out.pace=saved.pace;
    if(saved.planningMode==='delegate'||saved.planningMode==='custom')out.planningMode=saved.planningMode;
    if(saved.lodgingScope==='stay')out.lodgingScope='stay';
    return out;
  }
  function matchingPreferenceStays(stays,place,countryCode){
    return (stays||[]).filter(s=>!s.transitOnly&&norm(s.place)===norm(place)&&(!countryCode||String(s.countryCode||'').toUpperCase()===String(countryCode).toUpperCase()));
  }
  function ambiguousPreferencePlace(stays,place){
    return new Set(matchingPreferenceStays(stays,place).map(s=>String(s.countryCode||'').toUpperCase())).size>1;
  }
  function preferenceKeyForStay(stays,stay){
    const name=String(stay?.place||'').trim().toLowerCase();
    return ambiguousPreferencePlace(stays,stay?.place)?norm(name)+'|'+String(stay?.countryCode||'').toUpperCase():name;
  }
  function routePreferenceSeed(stays,place,countryCode){
    const matches=matchingPreferenceStays(stays,place,countryCode);
    if(!matches.length||new Set(matches.map(s=>String(s.countryCode||'').toUpperCase())).size!==1)return {};
    const drafts=matches.map(routeDraft), seed={};
    const lines=(...values)=>[...new Map(values.flatMap(v=>String(v||'').split(/\n/)).map(v=>v.trim()).filter(Boolean).map(v=>[norm(v),v])).values()].join('\n');
    seed.mustDo=lines(routeMustDo(matches,place,''),...drafts.map(d=>d.mustDo));
    for(const key of ['reservations','avoid','notes'])seed[key]=lines(...drafts.map(d=>d[key]));
    const bookingLines=matches.flatMap(st=>[
      ...(st.transportBooking?[('Inbound '+(st.transportMode||'transport')+' on '+(st.departureDate||st.startDate||'')+': '+st.transportBooking)]:[]),
      ...(st.dayTrips||[]).filter(dt=>dt.contractedTour?.details).map(dt=>'Booked guided tour: '+dt.place+' · '+windowDate(st.startDate,Number(dt.day)-1)+' · '+dt.contractedTour.start+'–'+dt.contractedTour.end+' · '+dt.contractedTour.details)
    ]);
    seed.reservations=lines(seed.reservations,...bookingLines);
    if(drafts.some(d=>d.planningMode==='delegate'))seed.notes=lines(seed.notes,'ITBMO may fill remaining sightseeing time around explicit selections, reservations, restrictions, and date windows. Do not book or invent confirmed reservations.');

    // The current paid preference contract is city-level. A lodging anchor is an
    // indivisible pair: never borrow the kind from one stay and text from another.
    for(const key of ['localTransport','pace']){
      const fallback=key==='pace'?'balanced':'recommend';
      const values=[...new Set(drafts.map(d=>d[key]?.trim()||fallback))];
      if(values.length===1&&drafts.some(d=>d[key]))seed[key]=values[0];
    }
    const explicit=matches.map(lodgingSelection).filter(x=>x.kind);
    if(explicit.length&&explicit.every(x=>x.ready&&x.kind===explicit[0].kind&&norm(x.anchor)===norm(explicit[0].anchor))){
      seed.lodgingChoice=explicit[0].kind;if(explicit[0].anchor)seed.lodgingText=explicit[0].anchor;
    }
    return Object.fromEntries(Object.entries(seed).filter(([,v])=>Boolean(v)));
  }
  function mergeRoutePreferenceSeed(defaults,existing,seed){
    const result={...defaults,...existing};
    if(existing?.saved)return result;
    for(const [key,value] of Object.entries(seed||{})){
      if(key==='lodgingChoice'||key==='lodgingText')continue;
      if(existing?.[key]==null||existing[key]===''||existing[key]===defaults[key])result[key]=value;
    }
    const choice=String(existing?.lodgingChoice||'').trim(),text=String(existing?.lodgingText||'').trim();
    const untouched=!text&&(!choice||choice===defaults.lodgingChoice||choice==='recommend');
    // Transfer a coherent pair only; a partially edited paid lodging remains authoritative.
    const validSeed=seed?.lodgingChoice==='recommend'||(['hotel','area','address'].includes(seed?.lodgingChoice)&&String(seed?.lodgingText||'').trim());
    if(untouched&&validSeed){result.lodgingChoice=seed.lodgingChoice;result.lodgingText=seed.lodgingChoice==='recommend'?'':String(seed.lodgingText||'').trim();}
    if(result.lodgingChoice==='recommend')result.lodgingText='';
    return result;
  }
  function mountRouteDetails(host,{stay,lang,onChange,includeLodging=true,excludeLogistics=false}){
    if(!host||!stay||stay.transitOnly)return false;
    const panel=make('details',null,'sj-panel');
    panel.append(make('summary',L(copy.routeExtra,lang)),make('p',L(copy.routeExtraHint,lang),'sj-note'));
    const values=routeDraft(stay), form=make('div',null,'gj-form');
    const keys=[...(includeLodging?['lodgingChoice','lodgingText']:[]),...(excludeLogistics?[]:['localTransport','pace']),'mustDo','reservations','avoid','notes'];
    const save=()=>onChange?.({...routeDraft(stay),...Object.fromEntries(keys.filter(key=>Object.hasOwn(values,key)).map(key=>[key,values[key]])),identity:stayIdentity(stay)});
    for(const key of keys){
      const label=make('label',L(copy.fields[key],lang));let field;
      if(key==='localTransport'||key==='pace'||key==='lodgingChoice'){
        field=make('select');const none=make('option',L(copy.notSet,lang));none.value='';field.append(none);
        for(const [v,dict] of Object.entries(key==='pace'?copy.paceValues:key==='lodgingChoice'?copy.lodgingValues:copy.transportValues)){const o=make('option',L(dict,lang));o.value=v;field.append(o);}
      }else{field=make(key==='lodgingText'?'input':'textarea');field.maxLength=2000;}
      field.value=values[key]||'';field.addEventListener('input',()=>{values[key]=field.value;save();});
      field.addEventListener('change',()=>{values[key]=field.value;save();});label.append(field);form.append(label);
    }
    panel.open=excludeLogistics?keys.some(key=>Boolean(values[key])):Object.values(values).some(Boolean);panel.append(form);host.append(panel);return true;
  }
  function attractionCapacity(stay,items){
    const busy=new Set((stay.dayTrips||[]).map(t=>Number(t.day)));
    let available=0;
    for(let i=0;i<Math.min(30,Number(stay.days)||0);i++){
      if(busy.has(i+1))continue;
      const w=stay.perDay?.[i]||{},ready=i===0?minutes(stay.firstDayReadyTime):null;
      const start=Math.max(minutes(w.start)??480,ready??0),end=minutes(w.end)??1200;
      available+=Math.max(0,Math.min(480,end-start-120)); // heuristic only: meals, travel, rest
    }
    const demand=items.filter(x=>!x.night).reduce((n,x)=>n+(x.minutes?.[1]||0)+30,0);
    return {available,demand,tight:demand>available,unknownDurations:items.filter(x=>!Array.isArray(x.minutes)).length};
  }
  function mountRoutePreferences(host,{stay,lang,onChange,studio=false,progressive=false}){
    const city=getCity(stay?.place,stay?.countryCode);if(!host||!stay||stay.transitOnly)return false;
    const identity=stayIdentity(stay),sameStay=()=>!stay.transitOnly&&identity===stayIdentity(stay);
    if(!city){
      const fallback=make('div',null,'sj-grid');
      const selected=savedPlaceCards(stay);if(selected.length)host.append(fallback);const render=()=>{fallback.replaceChildren();for(const item of selected){const c=make('div',null,'sj-card'),remove=make('button',L(copy.workingRemove,lang),'sj-studio__add');remove.type='button';c.setAttribute('data-selected','true');c.append(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'),make('strong',item.name),make('small',L(copy.workingCaution,lang),'sj-warning'),remove);remove.onclick=()=>{if(!sameStay())return;selected.splice(selected.indexOf(item),1);onChange?.({cityId:stay.smartJourney.cityId,identity,attractionIds:selected.map(x=>x.id),attractionNames:selected.map(x=>({id:x.id,name:x.name}))});render();};fallback.append(c);}};render();
      return loadCityForPanel(host,stay,lang,()=>{fallback.remove();mountRoutePreferences(host,{stay,lang,onChange,studio,progressive});});
    }
    const panel=make(studio?'section':'details',null,'sj-panel');panel.append(make(studio?'h4':'summary',L(copy.routeTitle,lang)),make('p',L(copy.limited,lang),'sj-note'));host.append(panel);
    const selected=new Set(savedPlaceCards(stay).map(x=>x.id));
    const snapshots=new Map(savedPlaceCards(stay).map(x=>[x.id,x.name]));
    const emitSelection=()=>{if(!sameStay())return;onChange?.({cityId:city.id,identity,attractionIds:[...selected],attractionNames:[...selected].map(id=>({id,name:city.attractions.find(x=>x.id===id)?.name||snapshots.get(id)})).filter(x=>x.name)});};
    const search=make('input');search.type='search';search.placeholder=L(copy.search,lang);search.setAttribute('aria-label',search.placeholder);
    const filter=categoryFilter(stayAttractions(stay,city,lang),lang,'attractions');
    const count=make('p',null,'sj-note');count.setAttribute('aria-live','polite');const list=make('div',null,'sj-grid');panel.append(search,filter,count,list);if(studio)mountCategoryChips(panel,filter);
    const render=()=>{const items=city.attractions.filter(x=>selected.has(x.id));const capacity=attractionCapacity(stay,items);count.textContent=L(copy.selected,lang)+': '+selected.size+(capacity.tight?' · '+L(copy.tight,lang):'')+(capacity.unknownDurations?' · '+L(copy.unknownDuration,lang)+' ('+capacity.unknownDurations+')':'');
      list.replaceChildren();for(const item of stayAttractions(stay,city,lang,search.value,filter.value)){const c=card(item,city,lang);if(item.conditional)c.append(make('small',L(copy.conditional,lang),'sj-warning'));const label=make('label'),box=make('input');box.type='checkbox';box.checked=selected.has(item.id);label.append(box,document.createTextNode(' '+L(copy.select,lang)+' '+item.name));box.onchange=()=>{if(box.checked)selected.add(item.id);else selected.delete(item.id);emitSelection();render();};if(studio){if(!c.querySelector('figure'))c.prepend(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'));const button=make('button',L(selected.has(item.id)?studioCopy.added:studioCopy.add,lang),'sj-studio__add');button.type='button';button.setAttribute('aria-pressed',String(selected.has(item.id)));button.setAttribute('aria-label',L(selected.has(item.id)?studioCopy.added:studioCopy.add,lang)+': '+item.name);c.dataset.selected=String(selected.has(item.id));button.onclick=()=>{box.checked=!box.checked;box.onchange();const target=Array.from(list.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')?.endsWith(': '+item.name));target?.focus();};c.append(button);}else c.append(label);list.append(c);}
      for(const id of selected){if(city.attractions.some(x=>x.id===id))continue;const name=snapshots.get(id);if(!name)continue;const c=make('div',null,'sj-card'),remove=make('button',L(copy.workingRemove,lang),'sj-studio__add');remove.type='button';c.setAttribute('data-selected','true');c.append(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'),make('strong',name),make('small',L(copy.workingCaution,lang),'sj-warning'),remove);remove.onclick=()=>{selected.delete(id);emitSelection();render();};list.append(c);}
    };search.oninput=render;filter.onchange=render;render();if(!progressive)freeGuide(panel,city,lang);return true;
  }
  // Destination studio: one persistent library, not successive modal forms.
  const studioCopy={
    places:localized('Qué visitar','Things to do','Sehenswürdigkeiten','À découvrir','O que visitar','Cosa vedere'),
    trips:localized('Excursiones','Day trips','Tagesausflüge','Excursions','Excursões','Escursioni'),
    plan:localized('Mi selección','My selection','Meine Auswahl','Ma sélection','Minha seleção','La mia selezione'),
    unassigned:localized('Actividades por organizar','Activities to organize','Aktivitäten zum Planen','Activités à organiser','Atividades a organizar','Attività da organizzare'),
    flexible:localized('Disponible para explorar','Available to explore','Zeit zum Entdecken','Disponible pour explorer','Disponível para explorar','Disponibile per esplorare'),
    flexibleHint:localized('ITBMO distribuirá tus actividades al generar el itinerario. Las excursiones conservan su día elegido.','ITBMO will organize your activities when generating your itinerary. Day trips keep your chosen day.','ITBMO plant deine Aktivitäten bei der Reiseerstellung. Tagesausflüge behalten den gewählten Tag.','ITBMO organisera vos activités lors de la création de votre itinéraire. Les excursions conservent leur jour choisi.','O ITBMO organizará suas atividades ao gerar o itinerário. As excursões mantêm o dia escolhido.','ITBMO organizzerà le attività durante la creazione dell’itinerario. Le escursioni mantengono il giorno scelto.'),
    remove:localized('Quitar','Remove','Entfernen','Retirer','Remover','Rimuovi'),
    edit:localized('Editar excursiones','Edit day trips','Ausflüge bearbeiten','Modifier les excursions','Editar excursões','Modifica escursioni'),
    noPhoto:localized('Foto pendiente','Photo pending','Foto ausstehend','Photo en attente','Foto pendente','Foto in attesa'),
    custom:localized('Añadir un lugar','Add a place','Ort hinzufügen','Ajouter un lieu','Adicionar um lugar','Aggiungi un luogo'),
    preferences:localized('Preferencias','Preferences','Vorlieben','Préférences','Preferências','Preferenze'),
    title:localized('Diseña tu estancia','Design your stay','Gestalte deinen Aufenthalt','Créez votre séjour','Crie a sua estadia','Crea il tuo soggiorno'),
    hint:localized('Descubre, elige y organiza. Tú decides qué incluir; ITBMO optimiza los tiempos.','Discover, choose and organize. You decide what to include; ITBMO optimizes the timing.','Entdecke, wähle und organisiere. Du entscheidest; ITBMO optimiert die Zeiten.','Découvrez, choisissez et organisez. Vous décidez ; ITBMO optimise les horaires.','Descubra, escolha e organize. Você decide; ITBMO otimiza os horários.','Scopri, scegli e organizza. Decidi tu; ITBMO ottimizza i tempi.'),
    add:localized('Añadir a mi recorrido','Add to my route','Zur Route hinzufügen','Ajouter à mon parcours','Adicionar ao meu roteiro','Aggiungi al mio percorso'),
    added:localized('Añadido · quitar','Added · remove','Hinzugefügt · entfernen','Ajouté · retirer','Adicionado · remover','Aggiunto · rimuovi'),
    empty:localized('Aún no has elegido lugares.','No places selected yet.','Noch keine Orte ausgewählt.','Aucun lieu sélectionné.','Ainda não escolheu lugares.','Nessun luogo selezionato.'),
    day:localized('Día','Day','Tag','Jour','Dia','Giorno'),
    manualTrip:localized('Añadir otra excursión','Add another day trip','Weiteren Ausflug hinzufügen','Ajouter une excursion','Adicionar outra excursão','Aggiungi un’altra escursione')
  };
  const lodgingCopy={
    tab:localized('Hospedaje','Stay & lodging','Unterkunft','Hébergement','Hospedagem','Alloggio'),
    title:localized('¿Dónde te hospedarás?','Where will you stay?','Wo wirst du übernachten?','Où allez-vous séjourner ?','Onde você vai se hospedar?','Dove alloggerai?'),
    hint:localized('Tu ubicación ayuda a ITBMO a organizar el recorrido, los desplazamientos y el regreso al hospedaje.','Your location helps ITBMO organize sightseeing, transport and the return to your lodging.','Dein Standort hilft ITBMO bei Besichtigungen, Wegen und der Rückkehr zur Unterkunft.','Votre emplacement aide ITBMO à organiser les visites, les déplacements et le retour à l’hébergement.','Sua localização ajuda o ITBMO a organizar as visitas, os deslocamentos e o retorno à hospedagem.','La tua posizione aiuta ITBMO a organizzare visite, spostamenti e rientro all’alloggio.'),
    recommend:localized('Que ITBMO me recomiende una zona','Let ITBMO recommend an area','ITBMO soll ein Viertel empfehlen','ITBMO me recommande un quartier','ITBMO recomenda uma área','ITBMO consiglia una zona'),
    recommendHint:localized('Aún no tengo hospedaje. Usar una base orientativa para diseñar el itinerario.','I have not booked lodging yet. Use a suggested base for planning.','Ich habe noch nichts gebucht. Eine empfohlene Basis zur Planung nutzen.','Je n’ai encore rien réservé. Utiliser une base conseillée pour la planification.','Ainda não reservei. Usar uma base sugerida no planejamento.','Non ho ancora prenotato. Usa una base consigliata per pianificare.'),
    hotel:localized('Ya sé dónde me hospedaré','I know where I will stay','Ich kenne meine Unterkunft','Je connais mon hébergement','Já sei onde vou ficar','So dove alloggerò'),
    hotelHint:localized('Hotel, apartamento, hostal u otro alojamiento.','Hotel, apartment, hostel or other accommodation.','Hotel, Wohnung, Hostel oder andere Unterkunft.','Hôtel, appartement, auberge ou autre hébergement.','Hotel, apartamento, hostel ou outra hospedagem.','Hotel, appartamento, ostello o altro alloggio.'),
    area:localized('Zona o dirección aproximada','Area or approximate address','Viertel oder ungefähre Adresse','Quartier ou adresse approximative','Área ou endereço aproximado','Zona o indirizzo approssimativo'),
    areaHint:localized('Selecciona un barrio o indica uno que ya conoces. No es una reserva.','Choose a neighborhood or enter one you know. This is not a booking.','Wähle ein Viertel oder gib ein bekanntes ein. Keine Buchung.','Choisissez un quartier ou indiquez celui que vous connaissez. Ce n’est pas une réservation.','Escolha um bairro ou indique um conhecido. Não é uma reserva.','Scegli un quartiere o indicane uno noto. Non è una prenotazione.'),
    address:localized('Dirección exacta','Exact address','Genaue Adresse','Adresse exacte','Endereço exato','Indirizzo esatto'),
    addressHint:localized('Para una vivienda, apartamento u otra ubicación exacta.','For a home, apartment or another exact location.','Für ein Haus, eine Wohnung oder einen anderen genauen Standort.','Pour un domicile, un appartement ou un autre lieu précis.','Para uma casa, apartamento ou localização exata.','Per una casa, un appartamento o un altro luogo preciso.'),
    coordinates:localized('Coordenadas o enlace de mapa','Coordinates or map link','Koordinaten oder Kartenlink','Coordonnées ou lien de carte','Coordenadas ou link de mapa','Coordinate o link alla mappa'),
    coordinatesHint:localized('Pega latitud y longitud o un enlace completo de Google Maps, Apple Maps u OpenStreetMap.','Paste latitude and longitude or a full Google Maps, Apple Maps or OpenStreetMap link.','Füge Breiten- und Längengrad oder einen vollständigen Kartenlink ein.','Collez latitude et longitude ou un lien complet de carte.','Cole latitude e longitude ou um link completo de mapa.','Incolla latitudine e longitudine o un link completo della mappa.'),
    point:localized('Punto proporcionado por ti · no verificado externamente','Point supplied by you · not externally verified','Dein Punkt · nicht extern geprüft','Point fourni par vous · non vérifié','Ponto fornecido por você · não verificado','Punto fornito da te · non verificato'),
    approximate:localized('Centro aproximado del mapa · no es una dirección exacta','Approximate map center · not an exact address','Ungefähre Kartenmitte · keine genaue Adresse','Centre approximatif · pas une adresse exacte','Centro aproximado · não é um endereço exato','Centro approssimativo · non è un indirizzo esatto'),
    unresolved:localized('Abre el enlace y copia las coordenadas del lugar (no un enlace corto ni una ruta).','Open the link and copy the place coordinates, not a short link or route.','Öffne den Link und kopiere die Ortskoordinaten, keinen Kurz- oder Routenlink.','Ouvrez le lien et copiez les coordonnées du lieu, pas un lien court ni un trajet.','Abra o link e copie as coordenadas do local, não um link curto ou rota.','Apri il link e copia le coordinate del luogo, non un link breve o un percorso.'),
    invalid:localized('Introduce una ubicación válida; latitud entre −90 y 90, longitud entre −180 y 180.','Enter a valid location; latitude −90 to 90, longitude −180 to 180.','Gib einen gültigen Standort ein; Breitengrad −90 bis 90, Längengrad −180 bis 180.','Saisissez un lieu valide ; latitude −90 à 90, longitude −180 à 180.','Informe um local válido; latitude −90 a 90, longitude −180 a 180.','Inserisci un luogo valido; latitudine da −90 a 90, longitudine da −180 a 180.'),
    choose:localized('Usar esta zona como base','Use this area as my base','Dieses Viertel als Basis nutzen','Utiliser ce quartier comme base','Usar esta área como base','Usa questa zona come base'),
    save:localized('Guardar ubicación','Save location','Standort speichern','Enregistrer le lieu','Salvar localização','Salva posizione'),
    clear:localized('Decidir más adelante','Decide later','Später entscheiden','Décider plus tard','Decidir depois','Decidi più tardi'),
    current:localized('Base para tu recorrido','Base for your itinerary','Basis deiner Route','Base de votre itinéraire','Base do seu roteiro','Base del tuo itinerario'),
    unconfirmed:localized('Ubicación orientativa, no es una reserva ni una ubicación verificada.','Planning reference, not a reservation or verified exact location.','Planungsreferenz, keine Buchung oder verifizierte genaue Lage.','Repère de planification, pas une réservation ni un lieu exact vérifié.','Referência de planejamento, não é uma reserva nem localização exata verificada.','Riferimento di pianificazione, non una prenotazione né posizione esatta verificata.'),
    noAreas:localized('Todavía no hay zonas de alojamiento en el catálogo para este destino. Puedes continuar o indicar una ubicación.','Lodging areas are not yet in the catalog for this destination. Continue or enter a location.','Für dieses Ziel sind noch keine Viertel im Katalog. Fahre fort oder gib einen Standort ein.','Aucun quartier d’hébergement n’est encore au catalogue pour cette destination. Continuez ou indiquez un lieu.','Ainda não há áreas de hospedagem no catálogo deste destino. Continue ou indique uma localização.','Le zone di alloggio non sono ancora nel catalogo per questa destinazione. Continua o indica un luogo.'),
    repeated:localized('Puedes elegir un hospedaje distinto en cada estancia. Los confirmarás en la personalización final.','You can choose different lodging for each stay. Confirm it in final personalization.','Wenn du in diese Stadt zurückkehrst und eine andere Lage wählst, prüfe die Unterkunft in der abschließenden Personalisierung.','Si vous revenez dans cette ville et choisissez un autre lieu, vérifiez l’hébergement lors de la personnalisation finale.','Se retornar a esta cidade e escolher outro local, revise a hospedagem na personalização final.','Se torni in questa città e scegli un altro luogo, verifica l’alloggio nella personalizzazione finale.')
  };
  function lodgingSelection(stay){
    if(stay?.transitOnly)return {kind:'',anchor:'',ready:false};
    const v=routeDraft(stay),kind=v.lodgingChoice||'',anchor=kind&&kind!=='recommend'?String(v.lodgingText||'').trim():'';
    return {kind,anchor,ready:kind==='recommend'||Boolean(kind&&anchor)};
  }
  // Coordinates use decimal degrees, latitude first. No remote lookup, redirect
  // expansion or inference from a map viewport as though it were a verified pin.
  function lodgingPair(raw){
    const m=String(raw||'').trim().match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:,\s*|;\s*|\s+)([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/);
    if(!m)return null;
    const latitude=Number(m[1]),longitude=Number(m[2]);
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
    return {latitude:Number(latitude.toFixed(7)),longitude:Number(longitude.toFixed(7))};
  }
  function lodgingCoordinateAnchor(anchor,kind){
    const pair=lodgingPair(anchor);
    return pair?{...pair,precision:kind==='area'?'approximate_area':'user_supplied_point',verified:false}:null;
  }
  function parseLodgingLocation(raw,kind='address'){
    const text=String(raw||'').trim();
    const point=(pair,approximate=false)=>pair?{type:'coordinates',kind:approximate||kind==='area'?'area':'address',anchor:pair.latitude+', '+pair.longitude,precision:approximate||kind==='area'?'approximate':'point'}:{type:'invalid'};
    if(!text)return {type:'invalid'};
    if(lodgingPair(text))return point(lodgingPair(text));
    if(/^[+-]?[\d.]+\s*[,; ]\s*[+-]?[\d.]+$/.test(text))return {type:'invalid'};
    if(/^geo:/i.test(text))return point(lodgingPair(text.slice(4).split(/[?;]/)[0]));
    if(/^(?:https?:\/\/|www\.|maps\.app\.goo\.gl|goo\.gl\/)/i.test(text)){
      let url;try{url=new URL(/^https?:/i.test(text)?text:'https://'+text);}catch{return {type:'invalid'};}
      if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return {type:'unresolved'};
      const host=url.hostname.toLowerCase(),path=decodeURIComponentSafe(url.pathname),params=url.searchParams;
      const google=/^(?:www\.|maps\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host);
      if(google&&(host.startsWith('maps.')||/^\/maps(?:\/|$)/.test(path))){
        if(/\/dir(?:\/|$)/.test(path)||params.has('destination')||params.has('origin')||params.has('daddr')||params.has('saddr'))return {type:'unresolved'};
        const rawPins=[...decodeURIComponentSafe(url.href).matchAll(/!3d([+-]?[\d.]+)!4d([+-]?[\d.]+)/g)].map(m=>m[1]+','+m[2]);
        for(const key of ['q','query'])if(params.has(key)&&lodgingPair(params.get(key)))rawPins.push(params.get(key));
        const search=path.match(/\/search\/([^/]+)/);if(search&&lodgingPair(search[1]))rawPins.push(search[1]);
        if(rawPins.length){const pairs=rawPins.map(lodgingPair);if(pairs.some(x=>!x)||new Set(pairs.map(x=>JSON.stringify(x))).size!==1)return {type:'unresolved'};return point(pairs[0]);}
        const center=path.match(/@([+-]?[\d.]+),([+-]?[\d.]+)/);if(center)return point(lodgingPair(center[1]+','+center[2]),true);
      }else if(['maps.apple.com','www.openstreetmap.org','openstreetmap.org'].includes(host)){
        if(params.has('saddr')||params.has('daddr')||params.has('route'))return {type:'unresolved'};
        if(params.has('mlat')&&params.has('mlon'))return point(lodgingPair(params.get('mlat')+','+params.get('mlon')));
        if(params.has('coordinate'))return point(lodgingPair(params.get('coordinate')));
        if(params.has('q')&&lodgingPair(params.get('q')))return point(lodgingPair(params.get('q')));
        if(params.has('ll'))return point(lodgingPair(params.get('ll')),true);
        const center=url.hash.match(/^#map=\d+\/([+-]?[\d.]+)\/([+-]?[\d.]+)$/);if(center)return point(lodgingPair(center[1]+','+center[2]),true);
      }
      return {type:'unresolved'};
    }
    return kind==='coordinates'?{type:'invalid'}:{type:'text',kind,anchor:text};
  }
  function decodeURIComponentSafe(text){try{return decodeURIComponent(text);}catch{return text;}}
  function lodgingDraftUpdate(stay,kind,anchor=''){
    if(!stay||stay.transitOnly||!['','recommend','hotel','area','address','coordinates'].includes(kind))return null;
    const text=String(anchor||'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,2000);
    const parsed=kind&&kind!=='recommend'?parseLodgingLocation(text,kind):{kind,anchor:''};
    if(!parsed.kind&&kind&&kind!=='recommend')return null;
    return {...routeDraft(stay),identity:stayIdentity(stay),lodgingChoice:parsed.kind,lodgingText:parsed.anchor||''};
  }
  // The final lodging scope is a stay ID, not a city name. Repeated city
  // visits can have different anchors; never copy one visit's lodging to another.
  function repeatedLodgingStays(stays,place,countryCode){
    const live=matchingPreferenceStays(stays,place,countryCode);
    return live.length>1?live:[];
  }
  function confirmedStayLodging(stay){
    if(stay?.routePreferences?.lodgingScope!=='stay')return null;
    const value=lodgingSelection(stay);
    return value.ready?{lodgingChoice:value.kind,lodgingText:value.anchor}:null;
  }
  function mountRepeatedLodging(host,stays,lang){
    if(!host||!Array.isArray(stays)||stays.length<2)return null;
    const group=make('section',null,'gj-form');group.append(make('h4',L(localized('Hospedaje por estancia','Lodging for each stay','Unterkunft je Aufenthalt','Hébergement par séjour','Hospedagem por estadia','Alloggio per soggiorno'),lang)));
    const fields=[];
    for(const stay of stays){
      const section=make('div',null,'sj-lodging__status'),current=lodgingSelection(stay);
      const date=windowDate(stay.startDate,0)?new Intl.DateTimeFormat(language(lang),{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(stay.startDate+'T12:00:00Z')):stay.startDate||'';
      section.append(make('strong',stay.place+' · '+date));
      const choice=make('select'),input=make('input'),note=make('small',null,'sj-note');
      const label=make('label',L(copy.lodgingChoice,lang));label.append(choice);
      for(const kind of ['recommend','hotel','area','address','coordinates']){const opt=make('option',L(lodgingCopy[kind],lang));opt.value=kind;choice.append(opt);}
      choice.value=current.ready?current.kind:'recommend';input.type='text';input.maxLength=2000;input.value=current.anchor||'';input.setAttribute('aria-label',L(lodgingCopy.current,lang)+' · '+date);
      const validate=()=>{input.hidden=choice.value==='recommend';input.style.display=input.hidden?'none':'';const raw=input.value.trim();const result=choice.value==='recommend'?{type:'text'}:parseLodgingLocation(raw,choice.value);note.textContent=raw&&choice.value!=='recommend'?L(lodgingCopy[result.type==='coordinates'?result.precision:result.type==='unresolved'?'unresolved':result.type==='invalid'?'invalid':'unconfirmed'],lang):L(lodgingCopy[choice.value+'Hint'],lang);input.setCustomValidity('');};
      choice.onchange=validate;input.oninput=validate;validate();section.append(label,input,note);group.append(section);fields.push({stay,choice,input});
    }
    host.prepend(group);
    return {read(){const updates=[];for(const {stay,choice,input} of fields){const next=lodgingDraftUpdate(stay,choice.value,input.value);if(!next){input.setCustomValidity(L(lodgingCopy.invalid,lang));input.reportValidity();input.focus();return null;}updates.push({stay,details:{...next,lodgingScope:'stay'}});}return updates;}};
  }
  function mountLodgingStudio(host,{stay,lang,onChange,otherStays=[],requireDecision=false}){
    if(!host||!stay||stay.transitOnly)return false;
    const identity=stayIdentity(stay),root=make('section',null,'sj-lodging');root.setAttribute('aria-label',L(lodgingCopy.title,lang));
    const headline=make('h4',L(lodgingCopy.title,lang));root.append(headline,make('p',L(lodgingCopy.hint,lang),'sj-note'));
    const status=make('div',null,'sj-lodging__status');status.setAttribute('aria-live','polite');
    const options=make('div',null,'sj-lodging__options'),editor=make('div',null,'sj-lodging__editor'),areas=make('div',null,'sj-lodging__areas');root.append(status,options,editor,areas);host.append(root);
    let selected=lodgingSelection(stay),editing=lodgingCoordinateAnchor(selected.anchor,selected.kind)?'coordinates':selected.kind;const buttons=new Map();
    const commit=(kind,anchor='')=>{if(stayIdentity(stay)!==identity||stay.transitOnly)return;const next=lodgingDraftUpdate(stay,kind,anchor);if(!next)return;onChange?.(next);selected={kind:next.lodgingChoice,anchor:next.lodgingText,ready:Boolean(next.lodgingChoice)};editing=lodgingCoordinateAnchor(selected.anchor,selected.kind)?'coordinates':selected.kind;render();};
    const renderStatus=()=>{status.replaceChildren(make('strong',L(lodgingCopy.current,lang)),make('span',selected.ready?(selected.kind==='recommend'?L(lodgingCopy.recommend,lang):selected.anchor):L(copy.notSet,lang)));if(selected.ready&&selected.kind!=='recommend'){const point=lodgingCoordinateAnchor(selected.anchor,selected.kind);status.append(make('small',L(point?lodgingCopy[point.precision==='approximate_area'?'approximate':'point']:lodgingCopy.unconfirmed,lang),'sj-note'));}const clear=make('button',L(lodgingCopy.clear,lang));clear.type='button';clear.onclick=()=>commit('');if(!requireDecision)status.append(clear);if(requireDecision)host.dataset.pending=String(editing!==selected.kind&&editing!=='coordinates'||Boolean(editing==='coordinates'&&!lodgingCoordinateAnchor(selected.anchor,selected.kind)));};
    for(const kind of ['recommend','hotel','area','address','coordinates']){const b=make('button',null,'sj-lodging__option');b.type='button';b.append(make('strong',L(lodgingCopy[kind],lang)),make('span',L(lodgingCopy[kind+'Hint'],lang)));b.onclick=()=>{if(kind==='recommend')commit(kind);else{editing=kind;render();editor.querySelector('input')?.focus();}};options.append(b);buttons.set(kind,b);}
    function renderAreas(){areas.replaceChildren();if(['hotel','address','coordinates'].includes(editing))return;const city=getCity(stay.place,stay.countryCode);areas.append(make('h4',L(copy.stays,lang)));if(!city||!city.areas.length){areas.append(make('p',L(requireDecision?localized('No hay zonas publicadas para este destino. Indica tu hospedaje o deja que ITBMO recomiende una base.','No published areas for this destination. Enter lodging or let ITBMO recommend a base.','Keine Viertel veröffentlicht. Unterkunft angeben oder ITBMO empfehlen lassen.','Aucun quartier publié. Indique ton hébergement ou laisse ITBMO recommander une base.','Sem zonas publicadas. Indica o alojamento ou deixa o ITBMO recomendar uma base.','Nessuna zona pubblicata. Indica l’alloggio o lascia che ITBMO consigli una base.'):lodgingCopy.noAreas,lang),'sj-note'));return;}const grid=make('div',null,'sj-grid');for(const item of city.areas){const c=card(item,city,lang),b=make('button',L(lodgingCopy.choose,lang),'sj-studio__add');b.type='button';const chosen=selected.kind==='area'&&norm(selected.anchor)===norm(item.name);b.setAttribute('aria-pressed',String(chosen));b.setAttribute('aria-label',L(lodgingCopy.choose,lang)+': '+item.name);c.dataset.selected=String(chosen);if(!c.querySelector('figure'))c.prepend(make('div',L(studioCopy.noPhoto,lang),'sj-studio__no-photo'));b.onclick=()=>commit('area',item.name);c.append(b);grid.append(c);}areas.append(grid);}
    function render(){renderStatus();for(const [kind,b] of buttons)b.setAttribute('aria-pressed',String(kind===editing));editor.replaceChildren();if(['hotel','area','address','coordinates'].includes(editing)){const input=make('input'),label=make('label',L(lodgingCopy[editing],lang)),save=make('button',L(lodgingCopy.save,lang),'sj-studio__add'),note=make('small',null,'sj-note');input.type='text';input.maxLength=2000;input.value=editing===selected.kind||(editing==='coordinates'&&lodgingCoordinateAnchor(selected.anchor,selected.kind))?selected.anchor:'';input.setAttribute('aria-label',L(lodgingCopy[editing],lang));if(editing==='coordinates')input.placeholder='41.9028, 12.4964';save.type='button';note.setAttribute('aria-live','polite');const validate=()=>{const v=parseLodgingLocation(input.value,editing);if(requireDecision)host.dataset.pending=String(!selected.ready||!v.kind||v.kind!==selected.kind||v.anchor!==selected.anchor);save.disabled=!v.kind;note.textContent=input.value.trim()?L(lodgingCopy[v.type==='coordinates'?v.precision:v.type==='unresolved'?'unresolved':v.type==='invalid'?'invalid':'unconfirmed'],lang):'';};input.oninput=validate;validate();save.onclick=()=>{const mode=editing==='coordinates'&&selected.kind==='area'&&input.value===selected.anchor?'area':editing;commit(mode,input.value);};input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!save.disabled)save.click();}});label.append(input,note);editor.append(label,save);}renderAreas();}
    if(otherStays.some(s=>!s.transitOnly&&stayIdentity(s)===identity))root.append(make('p',L(lodgingCopy.repeated,lang),'sj-note'));render();if(!getCity(stay.place,stay.countryCode))requestCity(stay).then(()=>{if(root.isConnected&&stayIdentity(stay)===identity&&!stay.transitOnly)renderAreas();});return true;
  }
  function studioSelections(stay){
    const places=[...savedPlaceCards(stay),...workingNames(stay).map(name=>genericPlaceCard(stay,name)).filter(Boolean)];
    return {places:[...new Map(places.slice().reverse().map(x=>[norm(x.name),{id:x.id,name:x.name}])).values()].reverse(),trips:(stay?.dayTrips||[]).map(t=>({name:t.place,day:Number(t.day),stops:t.corridorSelection?.stopIds?.length||0}))};
  }
  function studioItineraryDays(stay){
    if(stay?.transitOnly||!windowDate(stay?.startDate,0))return [];
    const trips=studioSelections(stay).trips;return Array.from({length:Math.min(30,Math.max(1,Math.trunc(Number(stay.days)||1)))},(_,i)=>({day:i+1,date:windowDate(stay.startDate,i),trips:trips.filter(t=>t.day===i+1)}));
  }
  function removeStudioPlace(stay,name){
    if(stay?.transitOnly||!validText(name))return null;
    const key=norm(name);if(!studioSelections(stay).places.some(p=>norm(p.name)===key))return null;
    const result={};const saved=stay.smartJourney;
    const city=getCity(stay.place,stay.countryCode);
    if(savedSelectionScope(stay,city)&&city&&saved.cityId!==city.id){
      const remaining=savedPlaceCards(stay).filter(x=>norm(x.name)!==key);
      result.smartJourney={cityId:city.id,identity:stayIdentity(stay),attractionIds:remaining.map(x=>x.id),attractionNames:remaining.map(x=>({id:x.id,name:x.name}))};
    }else if(savedSelectionScope(stay,city)){
      const known=[...(saved.attractionNames||[]),...routeSelection(stay)];
      const removeIds=new Set(known.filter(x=>x&&norm(x.name)===key).map(x=>x.id));
      if(removeIds.size)result.smartJourney={...saved,attractionIds:saved.attractionIds.filter(id=>!removeIds.has(id)),attractionNames:(saved.attractionNames||[]).filter(x=>!removeIds.has(x.id))};
    }
    if(workingNames(stay).some(n=>norm(n)===key)){
      const w=stay.workingAttractions;const sourceIds={...w.sourceIds};delete sourceIds[key];result.workingAttractions={...w,names:workingNames(stay).filter(n=>norm(n)!==key),sourceIds};
    }
    return result;
  }
  function installStudioWorkspace(overlay){
    if(!overlay)return;overlay.classList.add('itbmo-route-studio');
    const style=make('style',`
    .itbmo-route-studio.trip-story-overlay{padding:0!important;align-items:stretch!important;justify-content:stretch!important;background:#f3f7fa!important}
    .itbmo-route-studio>.guided-journey{width:100%!important;max-width:none!important;height:100dvh!important;max-height:none!important;margin:0!important;border:0!important;border-radius:0!important;display:flex!important;flex-direction:column!important;background:#f3f7fa!important;box-shadow:none!important;overflow:hidden!important}
    .itbmo-route-studio .guided-journey__top{padding:14px clamp(18px,4vw,48px)!important;flex:0 0 auto!important;background:linear-gradient(110deg,#082b44,#0b4d65)!important;min-height:0!important}
    .itbmo-route-studio .guided-journey__top h2{margin:2px 0!important;font-size:clamp(20px,2.4vw,30px)!important}
    .itbmo-route-studio .guided-journey__top p{display:none!important}
    .itbmo-route-studio .guided-journey__progress{padding:10px clamp(18px,4vw,48px)!important;flex:0 0 auto!important;background:#fff!important}
    .itbmo-route-studio .guided-journey__layout{flex:1 1 auto!important;min-height:0!important;height:auto!important;display:grid!important;grid-template-columns:minmax(0,1fr) clamp(285px,26vw,370px)!important;overflow:hidden!important}
    .itbmo-route-studio .guided-journey__active{min-width:0!important;max-width:none!important;overflow:auto!important;padding:clamp(20px,3vw,40px)!important;background:#f3f7fa!important}
    .itbmo-route-studio .guided-journey__story{min-width:0!important;overflow:auto!important;background:#fff!important;border-left:1px solid #dce8ee!important;padding:22px!important}
    .itbmo-route-studio .guided-journey__mobile-story{display:none!important}
    .itbmo-route-studio .gj-focus{max-width:1100px!important;margin:0 auto!important;width:100%!important}
    .itbmo-route-studio[data-phase=decision] .gj-focus__eyebrow{display:none!important}
    .itbmo-route-studio[data-phase=decision] .gj-focus h3{margin:0 0 4px!important;font-size:clamp(27px,3.8vw,42px)!important}
    .itbmo-route-studio[data-phase=decision] .gj-focus__content{gap:12px!important}
    .itbmo-route-studio[data-phase=decision] .gj-choice-stack{display:flex!important;flex-wrap:wrap!important;gap:12px!important;margin:16px 0!important}
    .itbmo-route-studio[data-phase=decision] .gj-choice-stack>.gj-choice{flex:1 1 260px!important;padding:14px!important;min-height:0!important;text-align:left!important}
    .itbmo-route-studio .gj-story-node.is-current{outline:2px solid #16939a;outline-offset:1px;background:#eef9f8!important}
    .itbmo-route-studio .sj-studio{gap:10px!important;margin-block:8px 18px!important}.itbmo-route-studio .sj-studio__head{padding:2px 0!important;border:0!important;background:none!important}.itbmo-route-studio .sj-studio__tray{min-height:0!important;padding:10px 12px!important;align-items:center}.itbmo-route-studio .sj-studio__tray b{flex-basis:auto!important;margin-right:6px}.itbmo-route-studio .sj-studio .sj-panel:has(>input[type=search]){display:grid!important;grid-template-columns:minmax(0,2fr) minmax(0,1fr);align-items:start;gap:8px}.itbmo-route-studio .sj-studio .sj-panel:has(>input[type=search])>*{grid-column:1/-1}.itbmo-route-studio .sj-studio .sj-panel:has(>input[type=search])>input[type=search]{grid-column:1}.itbmo-route-studio .sj-studio .sj-panel:has(>input[type=search])>select{grid-column:2}.itbmo-route-studio .sj-studio .sj-panel>h4,.itbmo-route-studio .sj-studio .sj-panel>p{margin:0!important}.itbmo-route-studio .sj-studio__plan-tools>.gj-existing> b:first-child{display:none!important}
    .itbmo-route-studio .sj-studio__head h4{font-size:1.04rem!important}
    .itbmo-route-studio .sj-studio__head p{font-size:.93rem!important}
    .itbmo-route-studio .sj-studio__tabs{position:sticky;top:0;z-index:3;background:#f3f7fa;padding:5px 0 9px;grid-template-columns:repeat(6,minmax(0,1fr))!important}
    .itbmo-route-studio .sj-studio__tabs button{border-radius:11px!important;min-height:44px;font-size:.88rem}
    .itbmo-route-studio .sj-studio .sj-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr))!important;align-items:start}
    .itbmo-route-studio .sj-studio .sj-card{background:white!important;padding:14px!important;min-width:0}
    .itbmo-route-studio .sj-studio .sj-card>figure img{height:172px!important;background:#e8f0f3}
    .itbmo-route-studio .sj-studio__no-photo{display:grid;place-items:center;min-height:172px;border-radius:11px;background:linear-gradient(145deg,#e1edf0,#f1f5f6);font-size:.8rem;color:#48636d}
    .sj-lodging__tray-button{border:1px solid #b9d7da;border-radius:99px;background:white;color:#146581;padding:5px 10px;cursor:pointer;font-size:.85rem;max-width:100%;overflow-wrap:anywhere}.sj-lodging{display:grid;gap:12px}.sj-lodging h4,.sj-lodging p{margin:0}.sj-lodging__status{background:#e8f5f4;border:1px solid #bfdcda;border-radius:14px;padding:14px;display:grid;gap:5px;margin:6px 0;color:#174e59}.sj-lodging__status button{justify-self:start;background:white;color:#146581;border:1px solid #bfdcda;border-radius:9px;padding:7px 12px;cursor:pointer}.sj-lodging__options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:10px}.sj-lodging__option{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:6px;background:white;border:1px solid #cddfe5;border-radius:14px;padding:15px;cursor:pointer;color:#143b50;min-height:96px}.sj-lodging__option[aria-pressed=true]{border:2px solid #168b90;background:#eef9f8}.sj-lodging__option span{font-size:.87rem;color:#48616b}.sj-lodging__editor{display:flex;align-items:end;gap:10px;flex-wrap:wrap}.sj-lodging__editor label{flex:1 1 260px;display:grid;gap:5px}.sj-lodging__editor input{min-height:44px;width:100%;border:1px solid #bfd6df;border-radius:10px;padding:10px}.sj-lodging__editor button:disabled{opacity:.5;cursor:default}.sj-lodging__areas{display:grid;gap:10px}
    .sj-studio__days{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px;margin:12px 0}.sj-studio__day{border:1px solid #d7e5ea;border-radius:14px;padding:14px;background:#fff;display:grid;gap:6px;min-height:96px}.sj-studio__day[data-reserved=true]{border-color:#57a7ac;background:#edf8f7}.sj-studio__day small{color:#506772}.sj-studio__plan-list{display:grid;gap:7px}.sj-studio__plan-row{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid #d7e5ea;border-radius:11px;background:#fff;padding:11px 14px}.sj-studio__plan-row button{flex:none;padding:7px 10px;border:1px solid #bed7de;border-radius:8px;color:#245b69;background:white;cursor:pointer}.sj-studio__plan-row button:focus-visible{outline:2px solid #126581}.sj-studio__plan-tools{margin-top:16px}.sj-studio__plan-tools .gj-existing{margin:0!important}
    @media(max-width:800px){.itbmo-route-studio .guided-journey__layout{grid-template-columns:1fr!important;position:relative}.itbmo-route-studio .guided-journey__story{display:none!important}.itbmo-route-studio .guided-journey__story.is-mobile-open{display:block!important;position:absolute!important;inset:0!important;z-index:10!important;padding-bottom:75px!important}.itbmo-route-studio .guided-journey__mobile-story{display:block!important;flex:none!important;position:relative!important;inset:auto!important;margin:0!important;border-radius:0!important;padding:12px!important;width:100%!important;z-index:11!important}.itbmo-route-studio .guided-journey__active{padding:16px!important}.itbmo-route-studio .sj-studio__tabs{grid-template-columns:repeat(3,minmax(0,1fr))!important;position:static}.itbmo-route-studio .sj-studio .sj-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr))!important}}
    @media(max-width:430px){.itbmo-route-studio .sj-studio .sj-panel:has(>input[type=search]){grid-template-columns:1fr!important}.itbmo-route-studio .sj-studio .sj-panel:has(>input[type=search])>select{grid-column:1!important}.itbmo-route-studio .sj-studio .sj-grid{grid-template-columns:1fr!important}.itbmo-route-studio .guided-journey__progress{overflow-x:auto!important;white-space:nowrap!important}}
    `);overlay.append(style);
  }
  const activeStudioTab=new WeakMap();
  function mountJourneyStudio(host,{stay,nextStay,otherStays=[],lang,onAttractions,onWorking,onPreferences,onExcursion,onManualExcursion,onRemovePlace,excursionControls}){
    if(!host||!stay||stay.transitOnly)return false;
    const studio=make('section',null,'sj-studio');
    studio.setAttribute('aria-label',L(studioCopy.title,lang));
    const style=make('style',`.sj-studio{margin-block:1rem 1.6rem;display:grid;gap:14px;color:inherit}.sj-studio__head{padding:18px 20px;border:1px solid rgba(31,130,165,.20);border-radius:20px;background:linear-gradient(125deg,rgba(18,122,168,.10),rgba(22,173,172,.05))}.sj-studio__head h4{margin:0;font-size:1.35rem}.sj-studio__head p{margin:6px 0 0}.sj-studio__tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.sj-studio__tabs button{border:1px solid rgba(34,112,150,.25);border-radius:13px;padding:12px 8px;font-weight:650;cursor:pointer;background:rgba(255,255,255,.55);color:#14455c}.sj-studio__tabs button[aria-pressed=true]{background:#126581;color:white;border-color:#126581}.sj-studio__tabs button:focus-visible,.sj-studio__add:focus-visible{outline:3px solid #e08b70;outline-offset:3px}.sj-studio__panel[hidden]{display:none!important}.sj-studio .sj-panel{margin:0;border:0;padding:0;background:none;box-shadow:none}.sj-studio .sj-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,205px),1fr));gap:14px}.sj-studio .sj-card{display:flex;flex-direction:column;gap:7px;border-radius:16px;overflow:hidden;padding:13px;border:1px solid rgba(33,114,148,.22);box-shadow:0 6px 18px rgba(13,60,92,.07)}.sj-studio .sj-card>figure{margin:0}.sj-studio .sj-card figure img{width:100%;height:145px;object-fit:cover;border-radius:11px}.sj-studio .sj-card[data-selected=true]{outline:2px solid #1a9291}.sj-studio__add{margin-top:auto!important;padding:10px;border-radius:10px!important;border:1px solid #13778b!important;background:#126581!important;color:white!important;cursor:pointer}.sj-studio__add[aria-pressed=true]{background:rgba(19,119,139,.10)!important;color:#115e70!important}.sj-studio__tray{display:flex;flex-wrap:wrap;gap:6px;min-height:44px;padding:12px 14px;border:1px solid rgba(34,112,150,.20);border-radius:14px}.sj-studio__tray b{flex-basis:100%}.sj-studio__chip{padding:5px 10px;border-radius:99px;background:rgba(24,125,155,.12);font-size:.85rem}.sj-studio__panel>button{margin-top:12px}@media(max-width:540px){.sj-studio__tabs{grid-template-columns:repeat(2,minmax(0,1fr))}.sj-studio .sj-grid{grid-template-columns:1fr}.sj-studio__head{padding:14px}.sj-studio .sj-card figure img{height:170px}}`);
    const head=make('div',null,'sj-studio__head');head.append(make('h4',L(studioCopy.title,lang)),make('p',L(studioCopy.hint,lang)));
    const tray=make('div',null,'sj-studio__tray');tray.setAttribute('aria-live','polite');
    const planBody=make('div',null,'sj-studio__plan-body');
    const renderPlan=()=>{const {places}=studioSelections(stay);planBody.replaceChildren(make('p',L(studioCopy.flexibleHint,lang),'sj-note'));const lodging=lodgingSelection(stay);const anchor=make('div',null,'sj-lodging__status');anchor.append(make('strong',L(lodgingCopy.current,lang)),make('span',lodging.ready?(lodging.kind==='recommend'?L(lodgingCopy.recommend,lang):lodging.anchor):L(copy.notSet,lang)));const editLodging=make('button',L(lodgingCopy.tab,lang));editLodging.type='button';editLodging.onclick=()=>{show('lodging');studio.closest('.guided-journey__active')?.scrollTo({top:0,behavior:'auto'});};anchor.append(editLodging);planBody.append(anchor);const days=make('div',null,'sj-studio__days');for(const d of studioItineraryDays(stay)){const e=make('div',null,'sj-studio__day');e.dataset.reserved=String(d.trips.length>0);e.append(make('strong',L(studioCopy.day,lang)+' '+d.day),make('small',new Intl.DateTimeFormat(language(lang),{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d.date+'T12:00:00Z'))));if(d.trips.length)for(const t of d.trips)e.append(make('span',t.name+(t.stops?' · '+t.stops:'')));else e.append(make('span',L(studioCopy.flexible,lang)));days.append(e);}planBody.append(days,make('h4',L(studioCopy.unassigned,lang)));const list=make('div',null,'sj-studio__plan-list');if(!places.length)list.append(make('p',L(studioCopy.empty,lang),'sj-note'));for(const place of places){const row=make('div',null,'sj-studio__plan-row'),remove=make('button',L(studioCopy.remove,lang));remove.type='button';remove.setAttribute('aria-label',L(studioCopy.remove,lang)+': '+place.name);remove.onclick=()=>onRemovePlace?.(place.name);row.append(make('span',place.name),remove);list.append(row);}planBody.append(list);};
    const updateTray=()=>{const {places,trips}=studioSelections(stay);tray.replaceChildren(make('b',L(copy.selected,lang)+': '+(places.length+trips.length)));if(!places.length&&!trips.length)tray.append(make('span',L(studioCopy.empty,lang)));else{for(const t of trips)tray.append(make('span',L(studioCopy.day,lang)+' '+t.day+' · '+t.name+(t.stops?' · '+t.stops:''),'sj-studio__chip'));for(const place of places)tray.append(make('span',place.name,'sj-studio__chip'));}const base=lodgingSelection(stay);const anchor=make('button',L(lodgingCopy.tab,lang)+' · '+(base.ready?(base.kind==='recommend'?L(copy.lodgingValues.recommend,lang):base.anchor):L(copy.notSet,lang)),'sj-lodging__tray-button');anchor.type='button';anchor.onclick=()=>{show('lodging');studio.closest('.guided-journey__active')?.scrollTo({top:0,behavior:'auto'});};tray.append(anchor);renderPlan();};
    const tabs=make('nav',null,'sj-studio__tabs'),panels=new Map(),buttons=new Map(),workingHost=make('div');
    tabs.setAttribute('aria-label',L(studioCopy.title,lang));
    const show=key=>{activeStudioTab.set(stay,key);if(key==='places'||key==='custom'){panels.get(key).append(workingHost);if(key==='custom'||!getCity(stay.place,stay.countryCode)){const details=workingHost.querySelector('details');if(details)details.open=true;}}for(const [id,panel] of panels){panel.hidden=id!==key;buttons.get(id).setAttribute('aria-pressed',String(id===key));}};
    for(const key of ['places','trips','lodging','plan','custom','preferences']){const b=make('button',L(key==='lodging'?lodgingCopy.tab:studioCopy[key],lang)),panel=make('div',null,'sj-studio__panel');b.type='button';b.onclick=()=>{show(key);studio.closest('.guided-journey__active')?.scrollTo({top:0,behavior:'auto'});};tabs.append(b);buttons.set(key,b);panels.set(key,panel);}
    studio.append(style,head,tray,tabs,...panels.values());host.prepend(studio);panels.get('plan').append(planBody);if(excursionControls){const manage=make('div',null,'sj-studio__plan-tools');manage.append(make('h4',L(studioCopy.edit,lang)),excursionControls);panels.get('plan').append(manage);}
    mountRoutePreferences(panels.get('places'),{stay,lang,studio:true,onChange:selection=>{onAttractions?.(selection);updateTray();}});
    mountExcursions(panels.get('trips'),{stay,nextStay,otherStays,lang,onSelect:onExcursion});
    const manual=make('button',L(studioCopy.manualTrip,lang));manual.type='button';manual.className='sj-studio__add';manual.disabled=new Set((stay.dayTrips||[]).map(t=>Number(t.day))).size>=Number(stay.days);manual.onclick=onManualExcursion;panels.get('trips').append(manual);
    panels.get('places').append(workingHost);mountWorkingAttractions(workingHost,{stay,lang,studio:true,onChange:selection=>{onWorking?.(selection);updateTray();}});
    mountLodgingStudio(panels.get('lodging'),{stay,lang,otherStays,onChange:details=>{onPreferences?.(details);updateTray();}});
    mountRouteDetails(panels.get('preferences'),{stay,lang,includeLodging:false,onChange:onPreferences});
    for(const panel of [panels.get('custom'),panels.get('preferences')]){const details=panel.querySelector('details');if(details)details.open=true;}
    updateTray();show(activeStudioTab.get(stay)||(Object.values(stay.discoveryExcursions||{}).some(x=>x.interested)?'trips':'places'));return true;
  }

  const progressiveCopy={
    essentials:localized('Elige tus imperdibles','Choose your must-sees','Wähle deine Highlights','Choisis tes incontournables','Escolhe os imperdíveis','Scegli le imperdibili'),
    more:localized('Explora más experiencias','Explore more experiences','Weitere Erlebnisse entdecken','Explore d’autres expériences','Explora mais experiências','Esplora altre esperienze'),
    delegate:localized('Que ITBMO se encargue del resto','Let ITBMO take care of the rest','ITBMO übernimmt den Rest','ITBMO s’occupe du reste','O ITBMO trata do resto','ITBMO si occupa del resto'),
    delegateHint:localized('Conservamos todo lo que elegiste. ITBMO completa el recorrido según tus fechas y preferencias.','Keep everything you chose. ITBMO fills the route around your dates and preferences.','Deine Auswahl bleibt erhalten. ITBMO ergänzt die Route nach deinen Daten und Wünschen.','Tes choix restent conservés. ITBMO complète le parcours selon tes dates et préférences.','Mantemos as tuas escolhas. O ITBMO completa o roteiro conforme datas e preferências.','Manteniamo le tue scelte. ITBMO completa il percorso in base a date e preferenze.'),
    lodgingRequired:localized('Elige una base de hospedaje o deja que ITBMO recomiende una antes de continuar.','Choose a lodging base or let ITBMO recommend one before continuing.','Wähle eine Unterkunftsbasis oder lass ITBMO eine empfehlen.','Choisis une base d’hébergement ou laisse ITBMO en recommander une.','Escolhe uma base de alojamento ou deixa o ITBMO recomendar uma.','Scegli una base di alloggio o lascia che ITBMO ne consigli una.'),
    final:localized('Revisa tus decisiones antes de generar. El itinerario generado no se podrá modificar.','Review your decisions before generation. The generated itinerary cannot be edited.','Prüfe deine Entscheidungen vor der Erstellung. Die erstellte Route kann nicht bearbeitet werden.','Vérifie tes choix avant la génération. L’itinéraire généré ne pourra pas être modifié.','Revê as tuas decisões antes de gerar. O roteiro gerado não poderá ser alterado.','Controlla le scelte prima di generare. L’itinerario generato non sarà modificabile.'),
    noLodging:localized('Hospedaje pendiente','Lodging pending','Unterkunft offen','Hébergement en attente','Alojamento pendente','Alloggio da definire'),
    shortVisit:localized('Visita sin pernoctar','Visit without an overnight stay','Besuch ohne Übernachtung','Visite sans nuitée','Visita sem pernoita','Visita senza pernottamento'),
    local:localized('Cómo te moverás y a qué ritmo','Getting around and your pace','Mobilität und Tempo','Déplacements et rythme','Mobilidade e ritmo','Mobilità e ritmo'),
    auto:localized('Que ITBMO se encargue','Let ITBMO decide','ITBMO entscheidet','Laisser ITBMO décider','Deixar o ITBMO decidir','Lascia decidere ITBMO')
  };
  // New journeys start with discovery; preserve existing legacy drafts.
  function progressiveJourneyEnabled(mode,story={},resumeUI=null){
    if(mode==='0')return false;
    if(mode==='2'||story.progressiveJourney)return true;
    if(mode==='1')return false;
    const existing=Boolean(story.start?.enabled||story.ended||(story.stays||[]).some(st=>String(st?.place||'').trim())||(resumeUI?.phase&&resumeUI.phase!=='travelers'));
    return !existing;
  }
  function progressiveStayReady(stay){
    if(stay?.transitOnly)return true;
    return (stay?.purpose==='short_visit'||lodgingSelection(stay).ready) && !Object.values(stay?.discoveryExcursions||{}).some(x=>x.interested);
  }
  function progressiveStaySummary(stay,lang){
    if(stay?.transitOnly)return '';
    if(stay?.purpose==='short_visit')return L(progressiveCopy.shortVisit,lang);
    const lodging=lodgingSelection(stay);
    return lodging.ready?(lodging.kind==='recommend'?L(lodgingCopy.recommend,lang):lodging.anchor):L(progressiveCopy.noLodging,lang);
  }
  function progressivePreferencePayload(story,places,defaults){
    if(!story?.progressiveJourney||!Array.isArray(story.stays)||!story.stays.every(progressiveStayReady))return null;
    const result={};
    for(const p of places){
      const matches=matchingPreferenceStays(story.stays,p.name,p.countryCode);
      if(!matches.length||new Set(matches.map(st=>st.countryCode)).size!==1)return null;
      // A city-level compatibility summary is not the authority for repeated visits.
      // The generation contract receives each visit's mobility and pace separately.
      const seed=routePreferenceSeed(matches,p.name);
      const lodging=matches.length===1&&matches[0].purpose!=='short_visit'?lodgingSelection(matches[0]):{kind:'recommend',anchor:''};
      result[p.key]={...defaults(),...seed,arrivalTransport:p.routeArrivalTransport||'recommend',localTransport:seed.localTransport||'recommend',pace:seed.pace||'balanced',lodgingChoice:lodging.kind,lodgingText:lodging.anchor,saved:true};
    }
    return result;
  }
  const activeProgressiveTab=new WeakMap();
  function mountJourneyNavigation(root,lang,entries,initial,onChange){
    const nav=make('nav',null,'sj-journey-nav');nav.setAttribute('aria-label',L(studioCopy.title,lang));
    const buttons=new Map();
    const show=key=>{
      if(!entries.some(e=>e.key===key))return false;
      for(const entry of entries){
        entry.panel.hidden=entry.key!==key;
        buttons.get(entry.key).setAttribute('aria-pressed',String(entry.key===key));
      }
      root.dataset.journeyPanel=key;onChange?.(key);return true;
    };
    for(const entry of entries){
      entry.panel.dataset.journeyPanelContent=entry.key;
      const button=make('button',null,'sj-journey-tab');button.type='button';button.dataset.journeyTab=entry.key;
      button.append(make('strong',L(entry.label,lang)),make('small',entry.status||'','sj-tab-status'));
      button.onclick=()=>show(entry.key);buttons.set(entry.key,button);nav.append(button);
    }
    show(initial)||show(entries[0].key);
    return {nav,show,status:(key,value)=>{const label=buttons.get(key)?.querySelector('.sj-tab-status');if(label)label.textContent=value||'';}};
  }
  function mountProgressiveJourney(host,opts){
    const {stay,nextStay,otherStays=[],lang,onAttractions,onWorking,onPreferences,onExcursion,onExcursionDraft,onManualExcursion,excursionControls}=opts;
    if(!host||!stay||stay.transitOnly)return false;
    const root=make('section',null,'sj-progressive-journey sj-studio');
    const hero=make('header',null,'sj-progressive-hero');
    const city=getCity(stay.place,stay.countryCode),photo=city?.attractions.find(i=>verifiedPhoto(city,i));
    if(photo){const figure=photoFigure(city,photo);if(figure)hero.append(figure);}
    const heading=make('div',null,'sj-progressive-hero-title');let date=stay.startDate||'';try{if(date)date=new Intl.DateTimeFormat(language(lang),{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));}catch(_){}const duration=L(stay.days===1?localized('día','day','Tag','jour','dia','giorno'):localized('días','days','Tage','jours','dias','giorni'),lang);heading.append(make('strong',stay.place),make('span',[date,stay.days+' '+duration].filter(Boolean).join(' · ')));hero.append(heading);root.append(hero);
    const tray=make('div',null,'sj-progressive-tray');tray.setAttribute('aria-live','polite');root.append(tray);
    let navigation;
    const refresh=()=>{const sel=studioSelections(stay),pending=Object.values(stay.discoveryExcursions||{}).filter(x=>x.interested).length;tray.replaceChildren(make('strong',L(copy.selected,lang)+': '+sel.places.length+' · '+L(studioCopy.trips,lang)+': '+sel.trips.length),make('span',progressiveStaySummary(stay,lang)));navigation?.status('places',String(sel.places.length));navigation?.status('trips',String(sel.trips.length)+(pending?' · '+L(copy.notSet,lang):''));navigation?.status('lodging',progressiveStaySummary(stay,lang));};
    const save=patch=>{onPreferences?.({...routeDraft(stay),...patch,identity:stayIdentity(stay)});refresh();};
    const delegate=make('button',L(progressiveCopy.delegate,lang),'sj-progressive-delegate sj-discovery-delegate');delegate.type='button';
    const refreshDelegate=()=>delegate.setAttribute('aria-pressed',String(routeDraft(stay).planningMode==='delegate'));
    delegate.onclick=()=>{save({planningMode:routeDraft(stay).planningMode==='delegate'?'custom':'delegate'});refreshDelegate();};refreshDelegate();
    const delegation=make('div',null,'sj-discovery-delegation');delegation.append(delegate,make('p',L(progressiveCopy.delegateHint,lang),'sj-note'));
    const places=make('section',null,'sj-progressive-block'),trips=make('section',null,'sj-progressive-block'),more=make('section',null,'sj-progressive-block'),lodging=make('section',null,'sj-progressive-block'),preferences=make('section',null,'sj-progressive-block'),local=make('section',null,'sj-discovery-options');
    const placePanel=make('div',null,'sj-journey-panel'),tripPanel=make('div',null,'sj-journey-panel'),lodgingPanel=make('div',null,'sj-journey-panel'),preferencePanel=make('div',null,'sj-journey-panel');
    places.setAttribute('aria-label',L(progressiveCopy.essentials,lang));
    mountRoutePreferences(places,{stay,lang,studio:true,progressive:true,onChange:x=>{onAttractions?.(x);refresh();}});
    trips.setAttribute('aria-label',L(studioCopy.trips,lang));
    mountExcursions(trips,{stay,nextStay,otherStays,lang,onSelect:onExcursion,onDraft:(id,draft)=>{onExcursionDraft?.(id,draft);refresh();},progressive:true});
    const manual=make('button',L(studioCopy.manualTrip,lang),'sj-studio__add');manual.type='button';manual.disabled=new Set((stay.dayTrips||[]).map(t=>Number(t.day))).size>=Number(stay.days);manual.onclick=onManualExcursion;trips.append(manual);if(excursionControls)trips.append(excursionControls);
    const pending=Object.entries(stay.discoveryExcursions||{}).filter(([,d])=>d.interested);
    if(pending.length){const review=make('div',null,'sj-lodging__status');review.append(make('strong',L(localized('Excursiones pendientes de fecha','Day trips waiting for a date','Ausflüge ohne Datum','Excursions sans date','Excursões sem data','Escursioni senza data'),lang)));for(const [id,draft] of pending){const item=city?.excursions.find(x=>x.id===id);const line=make('div');line.append(make('span',item?(L(item.labelByLanguage,lang)||item.name):id));const remove=make('button',L(studioCopy.remove,lang));remove.type='button';remove.onclick=()=>{onExcursionDraft?.(id,{...draft,interested:false});line.remove();if(!Object.values(stay.discoveryExcursions||{}).some(x=>x.interested))review.remove();refresh();};line.append(remove);review.append(line);}trips.prepend(review);}

    more.append(make('h4',L(progressiveCopy.more,lang)));mountWorkingAttractions(more,{stay,lang,studio:true,onChange:x=>{onWorking?.(x);refresh();}});
    lodging.dataset.progressiveLodging='';if(stay.purpose==='short_visit'){lodging.hidden=true;}else mountLodgingStudio(lodging,{stay,lang,otherStays:[],onChange:details=>save({...details,lodgingScope:'stay'}),requireDecision:true});
    local.append(make('h4',L(progressiveCopy.local,lang)));
    const form=make('div',null,'gj-form');
    for(const [key,values] of [['localTransport',{recommend:progressiveCopy.auto,...copy.transportValues,bike:localized('Bicicleta','Bicycle','Fahrrad','Vélo','Bicicleta','Bicicletta')}],['pace',copy.paceValues]]){
      const group=make('div',null,'sj-profile-choice gj-full'),label=make('strong',L(copy.fields[key],lang)),choices=make('div',null,'sj-choice-pills');group.setAttribute('role','group');group.setAttribute('aria-label',label.textContent);const buttons=[];
      for(const [v,dict] of Object.entries(values)){const b=make('button',L(dict,lang));b.type='button';b.setAttribute('aria-pressed',String((routeDraft(stay)[key]||(key==='pace'?'balanced':'recommend'))===v));b.onclick=()=>{save({[key]:v});for(const x of buttons)x.setAttribute('aria-pressed',String(x===b));};buttons.push(b);choices.append(b);}group.append(label,choices);form.append(group);
    }
    local.append(form);mountRouteDetails(local,{stay,lang,includeLodging:false,onChange:details=>save(details),excludeLogistics:true});
    placePanel.append(delegation,places,more);mountCatalogInfo(placePanel,stay,lang);tripPanel.append(trips);lodgingPanel.append(lodging);preferences.append(local);preferencePanel.append(preferences);
    const entries=[{key:'places',label:studioCopy.places,panel:placePanel},{key:'trips',label:studioCopy.trips,panel:tripPanel},...(stay.purpose==='short_visit'?[]:[{key:'lodging',label:lodgingCopy.tab,panel:lodgingPanel}]),{key:'preferences',label:studioCopy.preferences,panel:preferencePanel}];
    const suggested=Object.values(stay.discoveryExcursions||{}).some(x=>x.interested)?'trips':stay.purpose!=='short_visit'&&!lodgingSelection(stay).ready?'lodging':'places';
    navigation=mountJourneyNavigation(root,lang,entries,activeProgressiveTab.get(stay)||suggested,key=>activeProgressiveTab.set(stay,key));
    root.append(navigation.nav,...entries.map(e=>e.panel));
    host.prepend(root);refresh();return true;
  }

  function mountPreferences(host,{stay,lang,mustDo,lodgingText,lodgingChoice}){
    const city=getCity(stay?.place,stay?.countryCode);if(!stay||stay.transitOnly||!host||!mustDo)return false;
    if(!city)return loadCityForPanel(host,stay,lang,()=>mountPreferences(host,{stay,lang,mustDo,lodgingText,lodgingChoice}));
    const panel=section(host,L(copy.attractions,lang),lang);const search=make('input');search.type='search';search.placeholder=L(copy.search,lang);search.setAttribute('aria-label',search.placeholder);const filter=categoryFilter(stayAttractions(stay,city,lang),lang,'attractions');panel.append(search,filter);const list=make('div',null,'sj-grid');panel.append(list);
    const render=()=>{list.replaceChildren();for(const item of stayAttractions(stay,city,lang,search.value,filter.value)){const c=card(item,city,lang);if(item.conditional)c.append(make('small',L(copy.conditional,lang),'sj-warning'));const label=make('label'),box=make('input');box.type='checkbox';box.checked=mustDo.value.split(/\n/).some(x=>norm(x)===norm(item.name));label.append(box,document.createTextNode(' '+L(copy.select,lang)+' '+item.name));box.onchange=()=>{const rows=mustDo.value.split(/\n/);if(box.checked){if(!rows.some(x=>norm(x)===norm(item.name)))mustDo.value=[mustDo.value.trim(),item.name].filter(Boolean).join('\n');}else mustDo.value=rows.filter(x=>norm(x)!==norm(item.name)).join('\n');mustDo.dispatchEvent(new Event('input',{bubbles:true}));};c.append(label);list.append(c);}};search.oninput=render;filter.onchange=render;render();panel.append(make('p',L(copy.manual,lang),'sj-note'));
    if(lodgingText&&lodgingChoice){panel.append(make('h4',L(copy.stays,lang)));const areas=make('div',null,'sj-grid');for(const item of city.areas){const c=card(item,city,lang),b=make('button',L(copy.select,lang));b.type='button';b.onclick=()=>{if(lodgingText.value.trim()&&lodgingText.value.trim()!==item.name)return; if(['hotel','address'].includes(lodgingChoice.value))return;lodgingChoice.value='area';lodgingText.value=item.name;lodgingText.dispatchEvent(new Event('input',{bubbles:true}));};c.append(b);areas.append(c);}panel.append(areas);}freeGuide(panel,city,lang);return true;
  }
  return Object.freeze({mountJourneyStudio,mountJourneyNavigation,catalogInfo,mountCatalogInfo,mountProgressiveJourney,progressiveJourneyEnabled,progressiveStayReady,progressiveStaySummary,bookedTourPlan,bookedTourReviewMessage,bookedTourRowCopy,progressiveSavedExcursion,progressiveExcursionSummary,localizedCountryName,progressivePreferencePayload,preferenceKeyForStay,matchingPreferenceStays,ambiguousPreferencePlace,progressiveCopy,mountDestinationCards,mountDestinationDiscovery,mountStayDiscoveryPreview,mountLodgingStudio,lodgingSelection,lodgingDraftUpdate,repeatedLodgingStays,confirmedStayLodging,mountRepeatedLodging,parseLodgingLocation,lodgingCoordinateAnchor,studioSelections,studioItineraryDays,removeStudioPlace,installStudioWorkspace,LANGS,categoryIds,itemCategories,categoryOptions,cities,getCity,season,eligibleDays,reservationDates,visibleItems,stayAttractions,routeSelection,routeMustDo,savedPlaceCards,genericPlaceCard,workingNames,workingMatch,mountWorkingAttractions,routeDraft,routePreferenceSeed,mergeRoutePreferenceSeed,mountRouteDetails,attractionCapacity,mountRoutePreferences,mountExcursions,mountSavedCorridor,corridorSelection,corridorManifest,usesCircularExcursion,corridorCoverage,corridorVisitEstimate,corridorVisitBudget,corridorBudget,corridorDayWindow,corridorReviewMessage,corridorExecutionPlan,corridorPreflight,corridorTimeline,corridorOptimize,corridorEvidenceRequest,corridorEvaluateEvidence,mountCorridorReview,mountPreferences,verifiedPhoto,photoManifest,catalogPhotoQueue,registerCity,L});
});
