(()=>{
'use strict';
const KEY='itbmo_trip_workspace_snapshot_v1';
const SESSION_KEY='itbmo_session_token';
const GUEST_SESSION_KEY='itbmo_guest_session_token';
const USER_CACHE_KEY='itbmo_user_cache_v1';
const AUTH_SYNC_KEY='itbmo_auth_sync_v1';
const AUTH_OWNER_KEY='itbmo_auth_owner_v1';
const PLANNER_PRESENCE_KEY='itbmo_planner_presence_v1'; // legacy telemetry
const SURFACE_PRESENCE_KEY='itbmo_surface_presence_v2';
const WORKSPACE_TAB_ID_KEY='itbmo_workspace_tab_id_v2';
const WORKSPACE_TAB_ESTABLISHED_KEY='itbmo_workspace_tab_established_v2';
const SURFACE_PRESENCE_TTL_MS=10000;
const SURFACE_HEARTBEAT_MS=2000;
const GUEST_HANDOFF_KEY='itbmo_workspace_guest_handoff_v1';
const WORKSPACE_OPEN_HANDOFF_KEY='itbmo_workspace_open_handoff_v1';
const PLANNER_OPEN_HANDOFF_KEY='itbmo_planner_open_handoff_v1';
const $=(s,r=document)=>r.querySelector(s);
try{if(window.name!=='itbmo-workspace')window.name='itbmo-workspace';}catch(_){}
const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
let data=null,city=null,day=null,mode='itinerary';
let plannerPresenceWatchTimer=null;
let workspacePresenceId='';
const contextByCity=new Map();
const contextRequests=new Map();
const partnerOffersByCity=new Map();
let tripPartnerOffers=[];
const viewedOfferIds=new Set();
const expandedContextSections=new Set();
const requestedLang=new URLSearchParams(location.search).get('lang');
const copy={
 es:{back:'Volver al Planner',myTrips:'Mis Viajes',prepareBadge:'Explora',prepareTeaser:'Tu itinerario es solo el comienzo. Prepárate para vivirlo.',ready:'Tu viaje está listo',overviewK:'TU VIAJE ITBMO',overviewT:'¿Por dónde quieres empezar?',overviewC:'Elige una ciudad para explorarla día a día y preparar lo que realmente necesitas.',city:'ciudad',cities:'ciudades',d:'día',ds:'días',tripDay:'día de viaje',tripDays:'días de viaje',organized:'organizados',explore:'Explorar',all:'Todas las ciudades',cityK:'TU CIUDAD',it:'Itinerario',prep:'Para tu viaje',wholeK:'PARA TODO TU VIAJE',wholeT:'Lo esencial que viaja contigo.',wholeC:'Necesidades que acompañan el viaje completo, sin repetirlas ciudad por ciudad.',connectivityK:'VIAJE COMPLETO',connectivityT:'Conectividad',connectivityC:'Opciones de datos y eSIM para mantenerte conectado durante todo el viaje.',insuranceK:'VIAJE COMPLETO',insuranceT:'Seguro de viaje',insuranceC:'Protección transversal para el viaje cuando exista una opción que aporte valor real.',coming:'Próximamente',details:'Ver detalles',hide:'Ocultar detalles',route:'Trayecto',transport:'Transporte',duration:'Duración',notes:'Detalles',prepareT:'Tu itinerario es solo el comienzo. Prepárate para vivirlo.',prepareC:'Entradas, reservas, experiencias y movilidad, seleccionadas según tu viaje.',tickets:'Entradas y reservas',ticketsC:'Accesos, horarios y reservas que realmente requiere tu itinerario.',tours:'Tours y experiencias',toursC:'Alternativas guiadas y experiencias que encajan con lo que ya planeaste.',move:'Cómo moverte',moveC:'Opciones útiles de movilidad relacionadas con esta ciudad.',rentalTitle:'Vehículo rentado',rentalAll:'TODO EL VIAJE',rentalDays:'DÍAS',rentalMessageAll:'Tienes previsto moverte en vehículo rentado durante tu estancia en esta ciudad. Esta opción queda pendiente de resolver. Si eliges alguno de los tours de arriba, revisa si incluye transporte antes de mantener el vehículo para esa actividad.',rentalMessageDays:'El itinerario contempla vehículo rentado en estos días. Esta opción queda pendiente de resolver. Si eliges alguno de los tours de arriba, revisa si incluye transporte antes de mantener el vehículo para esa actividad.',rentalSource:'Basado en el medio de transporte indicado para esta ciudad',more:'Más para tu viaje',moreC:'Otros servicios relevantes, solo cuando aporten valor.',contextLoading:'Analizando lo que necesitas para este viaje…',contextError:'No pudimos analizar esta ciudad ahora. Puedes seguir usando tu itinerario normalmente.',contextEmpty:'No detectamos nada que necesites resolver aquí.',required:'Entrada necesaria',recommended:'Conviene reservar',optional:'Opcional',journey:'Pendiente de resolver',compareJourney:'Comparar opciones',dayLabel:'Día',basedOn:'Basado en tu itinerario',items:'pendientes',next:'Próximamente',loading:'Recuperando tu viaje…',emptyT:'No pudimos cargar este viaje.',emptyC:'Vuelve al Planner para abrirlo nuevamente o inicia sesión si este viaje pertenece a tu cuenta.',partnerCta:'Ver opción',optionsForBooking:'Opciones para reservar',linkDisclosure:'Transparencia de enlaces: Algunas opciones de reserva utilizan enlaces de afiliados. Si reservas a través de ellos, ITBMO puede recibir una comisión del proveedor. ITBMO no añade ningún recargo al precio mostrado por el proveedor y, en algunos casos, acceder desde ITBMO puede darte un beneficio o descuento adicional. Fechas, disponibilidad, condiciones y precio final se confirman directamente con el proveedor.',available:'Disponible',overviewEssentialsK:'ANTES DE SEGUIR',overviewEssentialsT:'Prepara lo esencial de tu viaje',overviewEssentialsC:'Conectividad, movilidad y servicios útiles, organizados según tu viaje.',overviewEssentialsCta:'Ver lo que puedo necesitar ↓',authKicker:'TU VIAJE ESTÁ PROTEGIDO',authTitle:'Sesión cerrada',authCopy:'Inicia sesión para volver a acceder a este viaje.',authLogin:'Iniciar sesión',authPlanner:'Ir al Planner',authEmail:'Email',authPassword:'Contraseña',authCancel:'Cancelar',authRequired:'Ingresa tu email y contraseña.',authInvalid:'Email o contraseña incorrectos, o el correo aún no ha sido confirmado.',authConnecting:'Iniciando sesión…',authConnection:'No pudimos conectar con ITBMO. Intenta nuevamente.',authAccessDenied:'Este viaje no está disponible para la cuenta con la que acabas de iniciar sesión.',showMore:'Ver más',showLess:'Ver menos',findTickets:'Buscar entradas',viewOptions:'Ver opciones'},
 en:{back:'Back to Planner',myTrips:'My Trips',prepareBadge:'Explore',prepareTeaser:'Your itinerary is only the beginning. Get ready to live it.',ready:'Your trip is ready',overviewK:'YOUR ITBMO TRIP',overviewT:'Where do you want to start?',overviewC:'Choose a city to explore it day by day and prepare what you actually need.',city:'city',cities:'cities',d:'day',ds:'days',organized:'organized',explore:'Explore',all:'All cities',cityK:'YOUR CITY',it:'Itinerary',prep:'For your trip',wholeK:'FOR YOUR WHOLE TRIP',wholeT:'The essentials that travel with you.',wholeC:'Needs that travel with the whole trip, without repeating them city by city.',connectivityK:'WHOLE TRIP',connectivityT:'Connectivity',connectivityC:'Data and eSIM options to keep you connected throughout the trip.',insuranceK:'WHOLE TRIP',insuranceT:'Travel insurance',insuranceC:'Trip-wide protection when there is an option that genuinely adds value.',coming:'Coming next',details:'View details',hide:'Hide details',route:'Route',transport:'Transport',duration:'Duration',notes:'Details',prepareT:'Your itinerary is only the beginning. Get ready to live it.',prepareC:'Tickets, reservations, experiences and mobility, selected around your trip.',tickets:'Tickets & reservations',ticketsC:'Access, schedules and reservations your itinerary actually requires.',tours:'Tours & experiences',toursC:'Guided alternatives and experiences that fit what you already planned.',move:'Getting around',moveC:'Useful mobility options related to this city.',rentalTitle:'Rental car',rentalAll:'WHOLE STAY',rentalDays:'DAYS',rentalMessageAll:'You plan to use a rental car during your stay in this city. This option remains pending resolution. If you choose one of the tours above, check whether transportation is included before keeping the car for that activity.',rentalMessageDays:'The itinerary uses a rental car on these days. This option remains pending resolution. If you choose one of the tours above, check whether transportation is included before keeping the car for that activity.',rentalSource:'Based on the transportation selected for this city',more:'More for your trip',moreC:'Other relevant services, only when they add value.',contextLoading:'Analyzing what you need for this trip…',contextError:'We could not analyze this city right now. You can keep using your itinerary normally.',contextEmpty:'Nothing here appears to require action from you.',required:'Ticket needed',recommended:'Reservation recommended',optional:'Optional',journey:'Pending resolution',compareJourney:'Compare options',dayLabel:'Day',basedOn:'Based on your itinerary',items:'items',next:'Coming next',loading:'Recovering your trip…',emptyT:'We could not load this trip.',emptyC:'Return to the Planner to open it again, or sign in if this trip belongs to your account.',partnerCta:'View option',optionsForBooking:'Booking options',linkDisclosure:'Link transparency: Some booking options use affiliate links. If you book through them, ITBMO may receive a commission from the provider. ITBMO does not add any surcharge to the price shown by the provider and, in some cases, accessing through ITBMO may include an additional benefit or discount. Dates, availability, conditions and final price are confirmed directly with the provider.',available:'Available',overviewEssentialsK:'BEFORE YOU CONTINUE',overviewEssentialsT:'Prepare the essentials for your trip',overviewEssentialsC:'Connectivity, mobility and useful services, organized around your trip.',overviewEssentialsCta:'See what I may need ↓',authKicker:'YOUR TRIP IS PROTECTED',authTitle:'Session ended',authCopy:'Sign in again to access this trip.',authLogin:'Sign in',authPlanner:'Go to Planner',authEmail:'Email',authPassword:'Password',authCancel:'Cancel',authRequired:'Enter your email and password.',authInvalid:'Incorrect email or password, or the email has not been confirmed yet.',authConnecting:'Signing in…',authConnection:'We could not connect to ITBMO. Please try again.',authAccessDenied:'This trip is not available to the account you just signed in with.',showMore:'Show more',showLess:'Show less',findTickets:'Find tickets',viewOptions:'View options'}
};
const workspaceLocales=['de','fr','pt-BR','it'];
const workspaceRows={
  admissionRecommended: ["Prüfe, ob du diesen Besuch im Voraus buchen kannst.", "Vérifiez si cette visite peut être réservée à l’avance.", "Confira se é possível reservar esta visita com antecedência.", "Verifica se puoi prenotare questa visita in anticipo."],
  admissionNeeded: ["Plane den benötigten Eintritt vor diesem Besuch.", "Prévoyez le billet nécessaire avant cette visite.", "Providencie o ingresso necessário antes da visita.", "Organizza il biglietto necessario prima della visita."],
  organizedVisit: ["Vergleiche eine organisierte Tour als Alternative für die vorgesehenen Besuche.", "Comparez une excursion organisée pour les visites déjà prévues.", "Compare um passeio organizado para as visitas já previstas.", "Confronta un tour organizzato per le visite già previste."],
  guidedVisit: ["Eine Führung kann mehr Kontext bieten. Vergleiche sie mit einem Besuch auf eigene Faust.", "Une visite guidée peut apporter du contexte. Comparez-la à une visite en autonomie.", "Uma visita guiada pode dar mais contexto. Compare com a visita por conta própria.", "Una visita guidata può offrire più contesto. Confrontala con una visita in autonomia."],
  guidedOverview: ["Vergleiche eine geführte Stadttour mit einem Besuch auf eigene Faust.", "Comparez une visite guidée de la ville avec une découverte en autonomie.", "Compare uma visita guiada à cidade com um passeio por conta própria.", "Confronta una visita guidata della città con una visita in autonomia."],
  guidedAdmissionTitle: ["Führung mit Eintritt: {place}", "Visite guidée avec billet : {place}", "Visita guiada com ingresso: {place}", "Visita guidata con ingresso: {place}"],
  cityOverviewTitle: ["Geführte Stadttour durch {city}", "Visite guidée de {city}", "Passeio guiado por {city}", "Visita guidata di {city}"],
  cityOverview: ["EMPFOHLENER STADTÜBERBLICK", "APERÇU CONSEILLÉ DE LA VILLE", "VISÃO GERAL RECOMENDADA DA CIDADE", "PANORAMICA CONSIGLIATA DELLA CITTÀ"],
  compareTransport: ["Vergleiche Alternativen. Dein gewähltes Verkehrsmittel bleibt eine Option.", "Comparez les alternatives. Vous pouvez conserver le mode de transport choisi.", "Compare alternativas. Você pode manter o meio de transporte escolhido.", "Confronta le alternative. Puoi mantenere il mezzo scelto."],
  publishedLegs: ["Vergleiche veröffentlichte Teilstrecken und prüfe Anschlüsse, Zeiten und die letzte Etappe.", "Comparez les trajets publiés et vérifiez les correspondances, les horaires et l’accès final.", "Compare os trechos publicados e confira as conexões, os horários e o acesso final.", "Confronta le tratte pubblicate e verifica coincidenze, orari e accesso finale."],
  rentalAlternative: ["Alternative für deine regionale Route", "Option évaluée selon votre parcours régional", "Alternativa avaliada para seu roteiro regional", "Alternativa valutata per il tuo percorso regionale"],
  rentalSuggested: ["Für mehrere Straßenverbindungen kann ein Mietwagen hilfreich sein. Vergleiche auch Touren oder einen Fahrdienst.", "Une voiture de location peut faciliter les liaisons routières. Comparez aussi les excursions et les services avec chauffeur.", "Um carro alugado pode facilitar as conexões rodoviárias. Compare também passeios e transporte com motorista.", "Un’auto a noleggio può facilitare i collegamenti stradali. Confronta anche tour e servizi con conducente."],
  rentalSelected: ["Prüfe Abholung, Rückgabe und Fahrbedingungen für die angegebenen Tage.", "Vérifiez la prise en charge, la restitution et les conditions de conduite pour les dates indiquées.", "Confira a retirada, a devolução e as condições para dirigir nos dias indicados.", "Controlla ritiro, riconsegna e condizioni di guida per i giorni indicati."],
  journeyChoice: ["Vergleiche die Verbindung mit deinem Zeitplan und deinen Vorlieben.", "Comparez les trajets selon vos horaires et vos préférences.", "Compare as opções conforme seus horários e preferências.", "Confronta i collegamenti in base a orari e preferenze."],
  offerDisclosure: ["Die Links vergleichen veröffentlichte Angebote und bestätigen weder eine Buchung noch die gesamte Strecke. Prüfe vor der Zahlung Strecke, Bahnhöfe, Umstiege, Datum und enthaltene Leistungen.", "Les liens comparent les offres publiées. Ils ne confirment ni une réservation ni la couverture de tout le parcours. Avant de payer, vérifiez le trajet, les gares, les correspondances, la date et les services inclus.", "Os links comparam ofertas publicadas, sem confirmar a reserva ou a cobertura de todo o trajeto. Antes de pagar, confira o trajeto, as estações, as conexões, a data e os serviços incluídos.", "I link confrontano le offerte pubblicate e non confermano una prenotazione o la copertura dell’intero percorso. Prima di pagare, controlla percorso, stazioni, coincidenze, data e servizi inclusi."],
  other: ["Sonstiges", "Autre", "Outro", "Altro"],
  transfer: ["Transfer", "Transfert", "Traslado", "Trasferimento"],
  ferry: ["Fähre", "Ferry", "Balsa", "Traghetto"],
  car: ["Auto", "Voiture", "Carro", "Auto"],
  bus: ["Bus", "Bus", "Ônibus", "Autobus"],
  train: ["Zug", "Train", "Trem", "Treno"],
  plane: ["Flugzeug", "Avion", "Avião", "Aereo"],
  connectivityOffer: ["Internet für deine Reise", "Connectivité pour votre voyage", "Conectividade para a sua viagem", "Connettività per il tuo viaggio"],
  suggestedTransport: ["Empfohlene Verbindung", "Transport conseillé", "Transporte recomendado", "Trasporto consigliato"],
  suggestedLocal: ["Empfohlene Verkehrsmittel vor Ort", "Transport local conseillé", "Transporte local recomendado", "Trasporto locale consigliato"],
  destinationOrder: ["Basierend auf der Reihenfolge deiner Reiseziele", "D’après l’ordre de vos destinations", "Com base na ordem dos seus destinos", "In base all’ordine delle destinazioni"],
  twelveGoOptions: ["Optionen auf 12Go suchen", "Rechercher sur 12Go", "Buscar opções na 12Go", "Cerca le opzioni su 12Go"],
  omioOptions: ["Optionen auf Omio ansehen", "Voir les options sur Omio", "Ver opções na Omio", "Vedi le opzioni su Omio"],
  prepareSections: ["Abschnitte zur Reisevorbereitung", "Sections de préparation du voyage", "Seções de preparação da viagem", "Sezioni di preparazione del viaggio"],
  retrySection: ["Starte die Analyse erneut, um die Optionen für diesen Abschnitt zu sehen.", "Relancez l’analyse pour voir les options de cette section.", "Refaça a análise para ver as opções desta seção.", "Ripeti l’analisi per vedere le opzioni di questa sezione."],
  transitCopy: ["Für diesen Zwischenstopp sind keine Besichtigungen vorgesehen. Prüfe die Verbindungen deiner Route.", "Aucune visite n’est prévue à cette étape. Consultez les correspondances de votre parcours.", "Não há visitas programadas nesta parada. Consulte as conexões do seu roteiro.", "Non sono previste visite in questa tappa. Consulta i collegamenti del tuo percorso."],
  transitTitle: ["Verbindungen deiner Reise", "Correspondances de votre voyage", "Conexões da sua viagem", "Collegamenti del viaggio"],
  back: ["Zurück zum Reiseplaner", "Retour au planificateur", "Voltar ao planejador", "Torna al pianificatore"],
  myTrips: ["Meine Reisen", "Mes voyages", "Minhas viagens", "I miei viaggi"],
  prepareBadge: ["Entdecken", "Explorer", "Explorar", "Esplora"],
  prepareTeaser: ["Dein Reiseplan ist der Anfang. Bereite dich auf die Reise vor.", "Votre itinéraire est prêt. Préparez maintenant votre voyage.", "Seu itinerário está pronto. Agora, prepare a viagem.", "L’itinerario è pronto. Ora prepara il viaggio."],
  ready: ["Deine Reise ist bereit", "Votre voyage est prêt", "Sua viagem está pronta", "Il tuo viaggio è pronto"],
  overviewK: ["DEINE ITBMO-REISE", "VOTRE VOYAGE ITBMO", "SUA VIAGEM ITBMO", "IL TUO VIAGGIO ITBMO"],
  overviewT: ["Wo möchtest du beginnen?", "Par où souhaitez-vous commencer ?", "Por onde você quer começar?", "Da dove vuoi iniziare?"],
  overviewC: ["Wähle eine Stadt, um deinen Tagesplan zu sehen und den Aufenthalt vorzubereiten.", "Choisissez une ville pour consulter le programme jour par jour et préparer votre séjour.", "Escolha uma cidade para ver o roteiro dia a dia e preparar a estadia.", "Scegli una città per esplorare il programma giorno per giorno e preparare il soggiorno."],
  city: ["Stadt", "ville", "cidade", "città"],
  cities: ["Städte", "villes", "cidades", "città"],
  d: ["Tag", "jour", "dia", "giorno"],
  ds: ["Tage", "jours", "dias", "giorni"],
  organized: ["geplant", "planifiés", "planejados", "pianificati"],
  explore: ["Entdecken", "Explorer", "Explorar", "Esplora"],
  all: ["Alle Städte", "Toutes les villes", "Todas as cidades", "Tutte le città"],
  cityK: ["DEINE STADT", "VOTRE VILLE", "SUA CIDADE", "LA TUA CITTÀ"],
  it: ["Reiseplan", "Itinéraire", "Itinerário", "Itinerario"],
  prep: ["Für deine Reise", "Pour votre voyage", "Para a sua viagem", "Per il tuo viaggio"],
  wholeK: ["FÜR DIE GANZE REISE", "POUR TOUT LE VOYAGE", "PARA TODA A VIAGEM", "PER TUTTO IL VIAGGIO"],
  wholeT: ["Das Wichtigste für deine Reise", "L’essentiel pour votre voyage", "O essencial para a sua viagem", "L’essenziale per il tuo viaggio"],
  wholeC: ["Angebote, die du für die gesamte Reise nutzen kannst.", "Les services utiles pendant tout le voyage.", "Serviços úteis durante toda a viagem.", "I servizi utili per tutto il viaggio."],
  connectivityK: ["GANZE REISE", "TOUT LE VOYAGE", "TODA A VIAGEM", "TUTTO IL VIAGGIO"],
  connectivityT: ["Internet unterwegs", "Connectivité", "Conectividade", "Connettività"],
  connectivityC: ["Mobile Daten und eSIM für deine Reise.", "Forfaits de données et eSIM pour rester connecté en voyage.", "Dados móveis e eSIM para se conectar durante a viagem.", "Dati mobili ed eSIM per restare connesso durante il viaggio."],
  insuranceK: ["GANZE REISE", "TOUT LE VOYAGE", "TODA A VIAGEM", "TUTTO IL VIAGGIO"],
  insuranceT: ["Reiseversicherung", "Assurance voyage", "Seguro viagem", "Assicurazione di viaggio"],
  insuranceC: ["Reiseschutz für die gesamte Reise, wenn ein passendes Angebot verfügbar ist.", "Une couverture pour l’ensemble du voyage si une offre adaptée est disponible.", "Proteção para toda a viagem quando houver uma opção adequada.", "Copertura per tutto il viaggio quando è disponibile un’offerta adatta."],
  coming: ["Demnächst", "Prochainement", "Em breve", "Prossimamente"],
  details: ["Details ansehen", "Voir les détails", "Ver detalhes", "Vedi dettagli"],
  hide: ["Details ausblenden", "Masquer les détails", "Ocultar detalhes", "Nascondi dettagli"],
  route: ["Strecke", "Trajet", "Trajeto", "Percorso"],
  transport: ["Verkehrsmittel", "Transport", "Transporte", "Trasporto"],
  duration: ["Dauer", "Durée", "Duração", "Durata"],
  notes: ["Details", "Détails", "Detalhes", "Dettagli"],
  prepareT: ["Bereite dich auf deine Reise vor", "Préparez votre voyage", "Prepare a sua viagem", "Prepara il tuo viaggio"],
  prepareC: ["Eintrittskarten, Buchungen, Erlebnisse und Verkehrsmittel passend zu deiner Reise.", "Billets, réservations, expériences et déplacements adaptés à votre voyage.", "Ingressos, reservas, experiências e transporte de acordo com a sua viagem.", "Biglietti, prenotazioni, esperienze e trasporti adatti al tuo viaggio."],
  tickets: ["Eintritt & Reservierungen", "Billets et réservations", "Ingressos e reservas", "Biglietti e prenotazioni"],
  ticketsC: ["Eintritte, Zeiten und Reservierungen für deinen Reiseplan.", "Accès, horaires et réservations utiles pour votre itinéraire.", "Acessos, horários e reservas úteis para o seu itinerário.", "Accessi, orari e prenotazioni utili per il tuo itinerario."],
  tours: ["Touren & Erlebnisse", "Visites et expériences", "Passeios e experiências", "Tour ed esperienze"],
  toursC: ["Geführte Touren und Erlebnisse passend zu deiner Planung.", "Des visites guidées et des expériences adaptées à votre programme.", "Passeios guiados e experiências que combinam com seu roteiro.", "Visite guidate ed esperienze adatte al programma."],
  move: ["Unterwegs vor Ort", "Comment se déplacer", "Como se locomover", "Come spostarsi"],
  moveC: ["Verkehrsmittel für deine Wege in und um diese Stadt.", "Des moyens de transport utiles dans cette ville et ses environs.", "Opções de transporte na cidade e nos arredores.", "Opzioni di trasporto in città e nei dintorni."],
  rentalTitle: ["Mietwagen", "Voiture de location", "Carro alugado", "Auto a noleggio"],
  rentalAll: ["GANZER AUFENTHALT", "TOUT LE SÉJOUR", "TODA A ESTADIA", "TUTTO IL SOGGIORNO"],
  rentalDays: ["TAGE", "JOURS", "DIAS", "GIORNI"],
  rentalMessageAll: ["Du planst einen Mietwagen für den Aufenthalt. Prüfe bei geführten Touren, ob die Fahrt bereits enthalten ist.", "Vous prévoyez de louer une voiture pendant votre séjour. Vérifiez si le transport est inclus dans les visites guidées.", "Você pretende usar um carro alugado na estadia. Confira se o transporte está incluído nos passeios guiados.", "Hai previsto un’auto a noleggio per il soggiorno. Verifica se il trasporto è incluso nei tour guidati."],
  rentalMessageDays: ["Dein Plan sieht an diesen Tagen einen Mietwagen vor. Prüfe, ob die gewählten Touren bereits einen Transfer enthalten.", "L’itinéraire prévoit une voiture de location ces jours-là. Vérifiez si les visites choisies incluent le transport.", "O itinerário prevê um carro alugado nesses dias. Confira se os passeios escolhidos incluem transporte.", "L’itinerario prevede un’auto a noleggio per questi giorni. Verifica se i tour scelti includono il trasporto."],
  rentalSource: ["Basierend auf deiner Verkehrsmittelwahl", "Selon le transport choisi pour cette ville", "Com base no transporte escolhido para a cidade", "In base al trasporto scelto per la città"],
  more: ["Mehr für deine Reise", "Plus pour votre voyage", "Mais para a sua viagem", "Altro per il tuo viaggio"],
  moreC: ["Weitere Dienste, die für deine Reise nützlich sein können.", "Autres services utiles pour votre voyage.", "Outros serviços úteis para a sua viagem.", "Altri servizi utili per il tuo viaggio."],
  contextLoading: ["Wir prüfen, was du für deine Reise brauchst …", "Analyse des besoins pour votre voyage…", "Analisando o que você precisa para a viagem…", "Analisi delle esigenze per il tuo viaggio…"],
  contextError: ["Diese Stadt konnte gerade nicht geprüft werden. Dein Reiseplan ist weiterhin verfügbar.", "Impossible d’analyser cette ville pour le moment. Votre itinéraire reste accessible.", "Não foi possível analisar esta cidade agora. Você ainda pode consultar o itinerário.", "Non è stato possibile analizzare questa città. Il tuo itinerario resta accessibile."],
  contextEmpty: ["Hier ist nichts weiter zu erledigen.", "Aucune action à prévoir ici.", "Nenhuma ação necessária aqui.", "Nessuna azione richiesta."],
  required: ["Eintrittskarte nötig", "Billet nécessaire", "Ingresso necessário", "Biglietto necessario"],
  recommended: ["Reservierung empfohlen", "Réservation conseillée", "Reserva recomendada", "Prenotazione consigliata"],
  optional: ["Optional", "Facultatif", "Opcional", "Facoltativo"],
  journey: ["Noch zu klären", "À préciser", "A definir", "Da definire"],
  compareJourney: ["Optionen vergleichen", "Comparer les options", "Comparar opções", "Confronta le opzioni"],
  dayLabel: ["Tag", "Jour", "Dia", "Giorno"],
  basedOn: ["Basierend auf deinem Reiseplan", "D’après votre itinéraire", "Com base no itinerário", "In base al tuo itinerario"],
  items: ["Einträge", "éléments", "itens", "elementi"],
  next: ["Demnächst", "Prochainement", "Em breve", "Prossimamente"],
  loading: ["Deine Reise wird geladen …", "Chargement de votre voyage…", "Recuperando sua viagem…", "Caricamento del viaggio…"],
  emptyT: ["Diese Reise konnte nicht geladen werden.", "Impossible de charger ce voyage.", "Não foi possível carregar esta viagem.", "Impossibile caricare questo viaggio."],
  emptyC: ["Öffne die Reise erneut im Reiseplaner oder melde dich mit dem zugehörigen Konto an.", "Rouvrez le voyage depuis le planificateur ou connectez-vous au compte associé.", "Abra a viagem pelo planejador ou entre na conta associada.", "Riapri il viaggio dal pianificatore o accedi all’account associato."],
  partnerCta: ["Option ansehen", "Voir l’option", "Ver opção", "Vedi opzione"],
  optionsForBooking: ["Buchungsoptionen", "Options de réservation", "Opções de reserva", "Opzioni di prenotazione"],
  linkDisclosure: ["Einige Buchungsoptionen verwenden Affiliate-Links. Bei einer Buchung kann ITBMO vom Anbieter eine Provision erhalten. ITBMO erhebt keinen Aufpreis auf den angezeigten Anbieterpreis. In manchen Fällen erhältst du über ITBMO einen Vorteil oder Rabatt. Termine, Verfügbarkeit, Bedingungen und Endpreis bestätigt der Anbieter.", "Certaines options de réservation utilisent des liens affiliés. En réservant par leur intermédiaire, ITBMO peut recevoir une commission du prestataire. ITBMO n’ajoute aucun supplément au prix affiché par le prestataire. Dans certains cas, le lien donne accès à un avantage ou à une réduction. Le prestataire confirme les dates, la disponibilité, les conditions et le prix final.", "Algumas opções de reserva usam links de afiliados. Se você reservar por eles, a ITBMO poderá receber uma comissão do fornecedor. A ITBMO não cobra acréscimo sobre o preço exibido pelo fornecedor. Em alguns casos, o link pode oferecer um benefício ou desconto. Confirme datas, disponibilidade, condições e preço final com o fornecedor.", "Alcune opzioni di prenotazione usano link di affiliazione. Se prenoti tramite questi link, ITBMO può ricevere una commissione dal fornitore. ITBMO non applica supplementi al prezzo indicato dal fornitore. In alcuni casi il link offre un vantaggio o uno sconto. Il fornitore conferma date, disponibilità, condizioni e prezzo finale."],
  available: ["Verfügbar", "Disponible", "Disponível", "Disponibile"],
  overviewEssentialsK: ["VOR DER WEITERREISE", "AVANT DE CONTINUER", "ANTES DE CONTINUAR", "PRIMA DI CONTINUARE"],
  overviewEssentialsT: ["Bereite das Wichtigste für deine Reise vor", "Préparez l’essentiel pour votre voyage", "Prepare o essencial para sua viagem", "Prepara l’essenziale per il viaggio"],
  overviewEssentialsC: ["Internet, Verkehrsmittel und Dienste für deine Reise.", "Connectivité, déplacements et services adaptés à votre voyage.", "Conectividade, transporte e serviços úteis para sua viagem.", "Connettività, mobilità e servizi utili per il viaggio."],
  overviewEssentialsCta: ["Das Wichtigste ansehen ↓", "Voir ce qui peut vous être utile ↓", "Ver o que posso precisar ↓", "Vedi cosa può servirti ↓"],
  authKicker: ["DEINE REISE IST GESCHÜTZT", "VOTRE VOYAGE EST PROTÉGÉ", "SUA VIAGEM ESTÁ PROTEGIDA", "IL TUO VIAGGIO È PROTETTO"],
  authTitle: ["Sitzung beendet", "Session terminée", "Sessão encerrada", "Sessione terminata"],
  authCopy: ["Melde dich erneut an, um auf diese Reise zuzugreifen.", "Reconnectez-vous pour accéder à ce voyage.", "Entre novamente para acessar esta viagem.", "Accedi di nuovo per aprire questo viaggio."],
  authLogin: ["Anmelden", "Se connecter", "Entrar", "Accedi"],
  authPlanner: ["Zum Reiseplaner", "Aller au planificateur", "Ir para o planejador", "Vai al pianificatore"],
  authEmail: ["E-Mail", "Adresse e-mail", "E-mail", "E-mail"],
  authPassword: ["Passwort", "Mot de passe", "Senha", "Password"],
  authCancel: ["Abbrechen", "Annuler", "Cancelar", "Annulla"],
  authRequired: ["Gib E-Mail-Adresse und Passwort ein.", "Saisissez votre adresse e-mail et votre mot de passe.", "Digite seu e-mail e sua senha.", "Inserisci e-mail e password."],
  authInvalid: ["E-Mail-Adresse oder Passwort ist falsch, oder die Adresse wurde noch nicht bestätigt.", "Adresse e-mail ou mot de passe incorrect, ou adresse non confirmée.", "E-mail ou senha incorretos, ou e-mail ainda não confirmado.", "E-mail o password errati, oppure indirizzo non confermato."],
  authConnecting: ["Anmeldung läuft …", "Connexion…", "Entrando…", "Accesso in corso…"],
  authConnection: ["ITBMO ist gerade nicht erreichbar. Versuche es erneut.", "Impossible de se connecter à ITBMO. Réessayez.", "Não foi possível conectar à ITBMO. Tente novamente.", "Impossibile connettersi a ITBMO. Riprova."],
  authAccessDenied: ["Diese Reise ist für das angemeldete Konto nicht verfügbar.", "Ce voyage est inaccessible depuis le compte que vous venez d’utiliser.", "Esta viagem está indisponível para a conta conectada.", "Il viaggio non è disponibile per questo account."],
  showMore: ["Mehr anzeigen", "Afficher plus", "Ver mais", "Mostra altro"],
  showLess: ["Weniger anzeigen", "Afficher moins", "Ver menos", "Mostra meno"],
  findTickets: ["Eintrittskarten finden", "Trouver des billets", "Buscar ingressos", "Trova biglietti"],
  viewOptions: ["Optionen ansehen", "Voir les options", "Ver opções", "Vedi opzioni"],
  title: ["Deine Reise", "Votre voyage", "Sua viagem", "Il tuo viaggio"],
  home: ["Startseite", "Accueil", "Início", "Home"],
  navigation: ["Reisenavigation", "Navigation du voyage", "Navegação da viagem", "Navigazione del viaggio"],
  itineraryDays: ["Tage des Reiseplans", "Jours de l’itinéraire", "Dias do itinerário", "Giorni dell’itinerario"],
  travelDay: ["Reisetag", "jour de voyage", "dia de viagem", "giorno di viaggio"],
  travelDays: ["Reisetage", "jours de voyage", "dias de viagem", "giorni di viaggio"],
  transitOnly: ["Nur Transit", "Transit uniquement", "Somente trânsito", "Solo transito"],
  connections: ["Verbindungen ansehen", "Voir les correspondances", "Ver conexões", "Vedi collegamenti"],
  retry: ["Erneut versuchen", "Réessayer", "Tentar novamente", "Riprova"],
  localConnections: ["Lokale Anbindung ansehen", "Voir les accès et correspondances locales", "Ver acessos e conexões locais", "Vedi accessi e collegamenti locali"]
};
let lang='es',uiLang='es',t=copy.es;
function setWorkspaceLanguage(savedLanguage){
  const selected=['es','en',...workspaceLocales].includes(requestedLang)?requestedLang:savedLanguage;
  lang=selected==='es'?'es':'en';
  uiLang=workspaceLocales.includes(selected)?selected:lang;
  const index=workspaceLocales.indexOf(uiLang);
  t=index<0?copy[lang]:Object.fromEntries(Object.entries(workspaceRows).map(([key,values])=>[key,values[index]]));
}
function workspaceLabel(key,spanish,english){
  return t[key]??(lang==='es'?spanish:english);
}

function workspaceContextTitle(item){
  const title=item?.entity_name||item?.source_activity||'';
  if(item?.need_type!=='guided_tour_optional'||!t.guidedAdmissionTitle)return title;
  const place=String(title).match(/^Guided (.+) tour with admission$/i)?.[1]||
    String(title).match(/^Tour guiado de (.+) con entrada$/i)?.[1];
  return place?t.guidedAdmissionTitle.replace('{place}',()=>place):title;
}

function normalizeTripLanguage(value){
  const original=String(value||'').trim().slice(0,80);
  const raw=original.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(/\b(es|spa|spanish|espanol|castellano)\b/.test(raw))return'es';
  if(/\b(en|eng|english|ingles)\b/.test(raw))return'en';
  if(/\b(pt|por|portuguese|portugues)\b/.test(raw))return'pt';
  if(/\b(fr|fre|french|francais)\b/.test(raw))return'fr';
  if(/\b(de|ger|german|deutsch|aleman)\b/.test(raw))return'de';
  if(/\b(it|ita|italian|italiano)\b/.test(raw))return'it';
  return original;
}
function parseDate(v){if(!v)return null;let m=String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m)return new Date(+m[3],+m[2]-1,+m[1]);m=String(v).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(m)return new Date(+m[1],+m[2]-1,+m[3]);return null}
function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x}
// Physical destination views can group multiple non-consecutive visits.
function itineraryDateForDay(itinerary,day,fallbackBase=''){
  const n=Number(day);if(!Number.isInteger(n)||n<1)return null;
  if(itinerary?.dateByDay&&typeof itinerary.dateByDay==='object')return parseDate(itinerary.dateByDay[n]);
  const start=parseDate(itinerary?.baseDate||fallbackBase);return start?addDays(start,n-1):null;
}
function routeDate(d){
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function fmt(d){if(!d)return'';return new Intl.DateTimeFormat(uiLang,{day:'numeric',month:'short',year:'numeric'}).format(d)}
// V204: presentation-only journey authority; never alters paid generation or partner resolvers.
function journeyStays(){return Array.isArray(data?.journey_story?.stays)?data.journey_story.stays:[]}
function journeyVisits(c){const key=normalizeWorkspaceEntity(c),identity=globalThis.ITBMOWorkspaceIdentity.identity(data?.journey_story);return journeyStays().filter(st=>normalizeWorkspaceEntity(identity.forStay(st).city)===key)}
function journeyTouristVisits(c){return journeyVisits(c).filter(st=>!st.transitOnly)}
function journeyTransitOnly(c){const visits=journeyVisits(c);return visits.length>0&&!visits.some(st=>!st.transitOnly)}
function journeyTouristDays(c){return journeyTouristVisits(c).reduce((sum,st)=>sum+Math.max(1,Number(st.days)||1),0)}
function journeyTripDays(){
  const dates=[];
  journeyStays().forEach(st=>{
    const start=parseDate(st?.startDate);if(!start)return;
    dates.push(start);
    dates.push(addDays(start,st?.transitOnly?0:Math.max(1,Number(st?.days)||1)-1));
  });
  const story=data?.journey_story||{};
  [story?.start?.date,story?.start?.arrivalDate,story?.returnTrip?.departureDate,story?.returnTrip?.arrivalDate].forEach(value=>{const d=parseDate(value);if(d)dates.push(d)});
  if(dates.length){dates.sort((a,b)=>a-b);return Math.max(1,Math.round((dates.at(-1)-dates[0])/86400000)+1)}
  const itineraryDates=[];
  Object.keys(data?.itineraries||{}).forEach(c=>days(c).forEach(d=>{const date=workspaceDayDate(c,d);if(date)itineraryDates.push(date)}));
  if(!itineraryDates.length)return 0;
  itineraryDates.sort((a,b)=>a-b);
  return Math.max(1,Math.round((itineraryDates.at(-1)-itineraryDates[0])/86400000)+1);
}
function journeyRange(c){const visits=journeyVisits(c);if(!visits.length)return null;const tourist=visits.filter(st=>!st.transitOnly);const selected=tourist.length?tourist:visits;const dates=[];selected.forEach(st=>{const start=parseDate(st.startDate);if(!start)return;dates.push(start);if(!st.transitOnly)dates.push(addDays(start,Math.max(1,Number(st.days)||1)-1))});if(!dates.length)return null;dates.sort((a,b)=>a-b);return fmt(dates[0])===fmt(dates.at(-1))?fmt(dates[0]):`${fmt(dates[0])} – ${fmt(dates.at(-1))}`}
function cities(){const identity=globalThis.ITBMOWorkspaceIdentity.identity(data?.journey_story),ordered=(data?.destinations||[]).map(x=>x.city).filter(Boolean),extras=Object.keys(data?.itineraries||{}).filter(x=>!ordered.includes(x));return [...ordered,...extras,...journeyStays().map(st=>identity.forStay(st).city).filter(Boolean)].filter((c,i,a)=>a.findIndex(x=>normalizeWorkspaceEntity(x)===normalizeWorkspaceEntity(c))===i).filter(c=>journeyVisits(c).length||days(c).some(d=>(data?.itineraries?.[c]?.byDay?.[d]||[]).length))}
function days(c){return Object.keys(data?.itineraries?.[c]?.byDay||{}).map(Number).filter(Number.isFinite).sort((a,b)=>a-b)}
function base(c){return parseDate(data?.itineraries?.[c]?.baseDate||data?.city_meta?.[c]?.baseDate||'')}
function workspaceDayDate(c,d){return itineraryDateForDay(data?.itineraries?.[c],d,data?.city_meta?.[c]?.baseDate||'')}
function workspaceDayISO(c,d){const date=workspaceDayDate(c,d);return date?routeDate(date):''}
function workspaceDaysContiguous(c,ds){const dates=ds.map(d=>workspaceDayDate(c,d));return dates.length>0&&dates.every((date,i)=>date&&(i===0||routeDate(date)===routeDate(addDays(dates[i-1],1))))}
function range(c){const canonical=journeyRange(c);if(canonical)return canonical;const ds=days(c);if(!ds.length)return'';const a=dayDate(c,ds[0]),z=dayDate(c,ds.at(-1));return !a||!z?'':a===z?a:`${a} – ${z}`}
function dayDate(c,d){return fmt(workspaceDayDate(c,d))}
function travelDateLabel(raw){const parsed=parseDate(raw);return parsed?fmt(parsed):String(raw||'').trim()}
function encodeWorkspaceResolvedRoute(row){
  const cc=row?.commerce_context||{};
  const rr=globalThis.ITBMOWorkspaceIdentity.scopeRoute(cc.route_resolution,{origin:row?.from,destination:row?.to,transfer_id:cc.transfer_id,direction:cc.direction});
  const legs=Array.isArray(rr?.legs)?rr.legs.filter(leg=>leg&&leg.origin&&leg.destination):[];
  if(!legs.length)return [row?.from,row?.to].filter(Boolean).join(' → ');
  const payload={v:1,parent:{origin:String(row?.from||'').trim(),destination:String(row?.to||'').trim()},summary:String(rr?.summary||'').trim(),legs:legs.slice(0,12).map((leg,index)=>({
    index:index+1,direction:String(leg?.direction||'').trim(),origin:String(leg?.origin||'').trim(),destination:String(leg?.destination||'').trim(),mode:String(leg?.mode||'').trim(),departure_time:String(leg?.departure_time||'').trim(),arrival_time:String(leg?.arrival_time||'').trim(),estimated_minutes:Number(leg?.estimated_minutes||0)||0,commerce_eligible:Boolean(leg?.commerce_eligible),commercial_origin:String(leg?.commercial_origin||'').trim(),commercial_destination:String(leg?.commercial_destination||'').trim(),commercial_origin_es:String(leg?.commercial_origin_es||'').trim(),commercial_destination_es:String(leg?.commercial_destination_es||'').trim(),commercial_origin_en:String(leg?.commercial_origin_en||'').trim(),commercial_destination_en:String(leg?.commercial_destination_en||'').trim(),note:String(leg?.note||'').trim()
  }))};
  return `ITBMO_ROUTE_V1|${encodeURIComponent(JSON.stringify(payload))}`;
}
function setText(){document.documentElement.lang=uiLang;
document.title='ITBMO · '+workspaceLabel('title','Tu viaje','Your trip');
const plannerUrl=`./planner.html?lang=${encodeURIComponent(uiLang)}`;
const homeUrl=uiLang==='es'?'./preview-home.html':uiLang==='en'?'./preview-home-en.html':'/english?lang='+encodeURIComponent(uiLang);
try{ localStorage.setItem('itbmo_site_language',uiLang); }catch(_){ }
const brand=$('.tw-brand');if(brand)brand.setAttribute('href',homeUrl);
const backPlanner=$('#tw-back-planner');if(backPlanner){backPlanner.href=plannerUrl;backPlanner.querySelector('b').textContent=t.back;}
const home=$('#tw-home');if(home){home.href=homeUrl;home.querySelector('b').textContent=workspaceLabel('home','Inicio','Home');}
const siteNav=$('.tw-site-nav');if(siteNav)siteNav.setAttribute('aria-label',workspaceLabel('navigation','Navegación del viaje','Trip navigation'));
const badge=$('#tw-prepare-badge');if(badge)badge.textContent=t.prepareBadge;

$('#tw-status-label').textContent=t.ready;$('#tw-overview-kicker').textContent=t.overviewK;$('#tw-overview-title').textContent=t.overviewT;$('#tw-overview-copy').textContent=t.overviewC;$('#tw-trip-kicker').textContent=t.wholeK;$('#tw-trip-title').textContent=t.wholeT;$('#tw-trip-copy').textContent=t.wholeC;const disclosure=$('#tw-link-disclosure');if(disclosure)disclosure.textContent=t.linkDisclosure;$('#tw-connectivity-kicker').textContent=t.connectivityK;$('#tw-connectivity-title').textContent=t.connectivityT;$('#tw-connectivity-copy').textContent=t.connectivityC;$('#tw-insurance-kicker').textContent=t.insuranceK;$('#tw-insurance-title').textContent=t.insuranceT;$('#tw-insurance-copy').textContent=t.insuranceC;$('#tw-connectivity-status').textContent=t.coming;$('#tw-insurance-status').textContent=t.coming;$('#tw-all-cities span').textContent=t.all;$('#tw-city-kicker').textContent=t.cityK;$('#tw-mode-itinerary b').textContent=t.it;$('#tw-mode-prepare b').textContent=t.prep;$('#tw-prepare-teaser').textContent=t.prepareTeaser;$('#tw-prepare-badge').textContent=t.prepareBadge;const essentialsK=$('#tw-overview-essentials-kicker');if(essentialsK)essentialsK.textContent=t.overviewEssentialsK;const essentialsT=$('#tw-overview-essentials-title');if(essentialsT)essentialsT.textContent=t.overviewEssentialsT;const essentialsC=$('#tw-overview-essentials-copy');if(essentialsC)essentialsC.textContent=t.overviewEssentialsC;const essentialsBtn=$('#tw-overview-essentials-cta');if(essentialsBtn)essentialsBtn.textContent=t.overviewEssentialsCta;const daysNav=$('#tw-days');if(daysNav)daysNav.setAttribute('aria-label',workspaceLabel('itineraryDays','Días del itinerario','Itinerary days'));const floatingAll=$('#tw-floating-all-cities');if(floatingAll){const b=floatingAll.querySelector('b');if(b)b.textContent=t.all;floatingAll.setAttribute('aria-label',t.all)}const floatingPrepare=$('#tw-floating-prepare');if(floatingPrepare){const b=floatingPrepare.querySelector('b'),em=floatingPrepare.querySelector('em');if(b)b.textContent=t.prep;if(em)em.textContent=t.prepareBadge;floatingPrepare.setAttribute('aria-label',t.prep)}}
// Keep review metadata distinct from itinerary rows: no fabricated activities or implied acceptance.
function corridorReviewEntries(workspace){
  const entries=new Map();
  for(const [name,itinerary] of Object.entries(workspace?.itineraries||{})){
    for(const entry of itinerary?.audit?.corridor_coverage||[]){
      if(!entry?.report?.requiresReview||!Array.isArray(entry.report.selected))continue;
      const date=entry.source_date||(itinerary.dateByDay?recoveryDateLabel(itinerary.dateByDay[entry.day],1):recoveryDateLabel(itinerary.baseDate,entry.day));
      const key=JSON.stringify([entry.unit_id||name,entry.excursion_id||'',entry.source_day||entry.day]);
      if(!entries.has(key))entries.set(key,{...entry,date,city:name});
    }
  }
  for(const entry of workspace?.corridor_reviews||[]){
    if(!entry?.report?.requiresReview||!Array.isArray(entry.report.selected))continue;
    const key=JSON.stringify([entry.unit_id||entry.city,entry.excursion_id||'',entry.source_day||entry.day]);
    entries.set(key,entry);
  }
  return [...entries.values()];
}
function corridorReviewMarkup(entries,language){
  if(!entries.length)return '';
  const locale=language==='pt-BR'?'pt':language;
  const [title,detail,missing,excluded,ambiguous]=({
    es:['Paradas pendientes de revisar','No se ha confirmado el motivo. Revisa el tiempo disponible o considera otro día antes de aceptar una omisión.','Paradas no encontradas','Paradas excluidas presentes','Visitas ambiguas'],
    en:['Stops to review','The reason is not confirmed. Review available time or consider another day before accepting an omission.','Stops not found','Excluded stops present','Ambiguous visits'],
    de:['Zu prüfende Stopps','Der Grund ist nicht bestätigt. Prüfe die verfügbare Zeit oder einen anderen Tag, bevor du eine Auslassung akzeptierst.','Nicht gefundene Stopps','Ausgeschlossene Stopps vorhanden','Mehrdeutige Besuche'],
    fr:['Étapes à revoir','La raison n’est pas confirmée. Vérifiez le temps disponible ou envisagez un autre jour avant d’accepter une omission.','Étapes non trouvées','Étapes exclues présentes','Visites ambiguës'],
    pt:['Paradas a revisar','O motivo não foi confirmado. Confira o tempo disponível ou considere outro dia antes de aceitar uma omissão.','Paradas não encontradas','Paradas excluídas presentes','Visitas ambíguas'],
    it:['Tappe da rivedere','Il motivo non è confermato. Verifica il tempo disponibile o valuta un altro giorno prima di accettare un’omissione.','Tappe non trovate','Tappe escluse presenti','Visite ambigue']
  })[locale]||['Stops to review','The reason is not confirmed. Review available time or consider another day before accepting an omission.','Stops not found','Excluded stops present','Ambiguous visits'];
  const list=(label,stops)=>stops.length?`<p><strong>${esc(label)}</strong></p><ul>${stops.map(stop=>`<li>${esc(stop.labels?.[locale]||stop.name)}</li>`).join('')}</ul>`:'';
  return `<aside class="tw-corridor-review" role="status" style="border:1px solid #d5a77e;border-radius:14px;padding:16px;margin:12px 0;background:#fff8ee;color:#503b2b"><h3>${esc(title)}</h3>${entries.map(entry=>`<div>${entry.date?`<strong>${esc(entry.date)}</strong>`:''}${list(missing,entry.report.selected.filter(x=>x.state!=='placed'))}${list(excluded,entry.report.excludedVisited||[])}${list(ambiguous,entry.report.ambiguous||[])}</div>`).join('')}<p>${esc(detail)}</p></aside>`;
}
function refreshOverviewCorridorReview(){
  const grid=$('#tw-city-grid');
  if(!grid)return;
  $('#tw-overview-corridor-review')?.remove();
  const entries=corridorReviewEntries(data);
  if(!entries.length)return;
  const container=document.createElement('div');container.id='tw-overview-corridor-review';
  container.innerHTML=corridorReviewMarkup(entries,uiLang);grid.before(container);
  const state=$('#tw-status-label');if(state)state.textContent=({es:'Tu viaje requiere revisión',en:'Your trip needs review',de:'Deine Reise muss geprüft werden',fr:'Votre voyage doit être vérifié','pt-BR':'Sua viagem precisa de revisão',it:'Il tuo viaggio richiede una verifica'})[uiLang]||'Your trip needs review';
}
function overview(){city=null;$('#tw-city').hidden=true;$('#tw-overview').hidden=false;window.dispatchEvent(new Event('tw:overview-opened'));const cs=cities(),total=journeyTripDays(),tripDaysLabel=total===1?(workspaceLabel('travelDay','día de viaje','travel day')):(workspaceLabel('travelDays','días de viaje','travel days'));$('#tw-overview-summary').textContent=`${cs.length} ${cs.length===1?t.city:t.cities} · ${total} ${tripDaysLabel}`;const grid=$('#tw-city-grid');grid.innerHTML='';cs.forEach((c,i)=>{const b=document.createElement('button');const count=journeyVisits(c).length?journeyTouristDays(c):days(c).length;b.type='button';b.className='tw-city-card';b.innerHTML=`<span class="tw-city-num">${String(i+1).padStart(2,'0')}</span><small>${esc(range(c))}</small><h2>${esc(c)}</h2><p>${journeyTransitOnly(c)?(workspaceLabel('transitOnly','Sólo tránsito','Transit only')):`${count} ${esc(count===1?t.d:t.ds)}`}</p><span class="tw-city-go">${journeyTransitOnly(c)?(workspaceLabel('connections','Ver conexiones','View connections')):esc(t.explore)} <i>→</i></span>`;b.onclick=()=>enter(c);grid.appendChild(b)});refreshOverviewCorridorReview();scrollTo({top:0,behavior:'smooth'})}
function enter(c){city=c;const ds=days(c);day=ds.includes(Number(data?.itineraries?.[c]?.currentDay))?Number(data.itineraries[c].currentDay):(ds[0]||null);mode='prepare';$('#tw-overview').hidden=true;$('#tw-city').hidden=false;window.ITBMOFoundation?.track('city_workspace_opened',{destination:c,language:lang});renderCity();window.dispatchEvent(new Event('tw:city-entered'));scrollTo({top:0,behavior:'smooth'})}
function renderCity(){if(!city)return;const hasDays=days(city).length>0;if(!hasDays&&mode==='itinerary')mode='prepare';$('#tw-city-name').textContent=city;$('#tw-city-dates').textContent=range(city);const ib=$('#tw-mode-itinerary'),pb=$('#tw-mode-prepare');ib.disabled=!hasDays;ib.setAttribute('aria-disabled',hasDays?'false':'true');ib.classList.toggle('active',mode==='itinerary');pb.classList.toggle('active',mode==='prepare');ib.setAttribute('aria-selected',mode==='itinerary');pb.setAttribute('aria-selected',mode==='prepare');renderDays();mode==='itinerary'?renderItinerary():renderPrepare();window.dispatchEvent(new Event('tw:prepare-mode-changed'))}
function keepActiveDayFullyVisible(nav,active,index){
  if(!nav||!active)return;
  requestAnimationFrame(()=>{
    const first=nav.querySelector('.tw-day');
    if(index<=1&&first){nav.scrollTo({left:0,behavior:'auto'});return}
    const navRect=nav.getBoundingClientRect(),activeRect=active.getBoundingClientRect(),pad=14;
    if(activeRect.left<navRect.left+pad)nav.scrollBy({left:activeRect.left-navRect.left-pad,behavior:'auto'});
    else if(activeRect.right>navRect.right-pad)nav.scrollBy({left:activeRect.right-navRect.right+pad,behavior:'auto'});
  });
}
function revealDayRoute(){
  const route=$('#tw-companion'),target=route&&!route.hidden?route:$('#tw-content');
  if(!target)return;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const nav=$('#tw-days'),navRect=nav?.getBoundingClientRect(),targetRect=target.getBoundingClientRect();
    const safeTop=Math.max(16,(navRect?.bottom||0)+16),safeBottom=window.innerHeight-16;
    let delta=0;
    if(targetRect.top<safeTop)delta=targetRect.top-safeTop;
    else if(targetRect.bottom>safeBottom)delta=Math.min(targetRect.top-safeTop,targetRect.bottom-safeBottom);
    if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'smooth'});
    if(target===route)target.focus({preventScroll:true});
  }));
}
function renderDays(){const nav=$('#tw-days');nav.hidden=mode!=='itinerary';nav.innerHTML='';if(nav.hidden)return;const cityDays=days(city);cityDays.forEach((d,index)=>{const b=document.createElement('button');b.type='button';b.className='tw-day'+(d===day?' active':'');const date=dayDate(city,d);b.textContent=`${t.dayLabel} ${d}`+(date?` · ${date}`:'');b.onclick=()=>{day=d;renderCity();keepActiveDayFullyVisible(nav,nav.querySelector('.tw-day.active'),index);revealDayRoute()};nav.appendChild(b)});keepActiveDayFullyVisible(nav,nav.querySelector('.tw-day.active'),cityDays.indexOf(day))}
function cleanDuration(v){return String(v||'').replace(/\s*\|\s*/g,' · ').replace(/\n+/g,' · ').trim()}
function visibleWorkspaceDuration(row={}){
  const raw=cleanDuration(row?.duration||'');
  if(!raw)return '';
  const oneMinute=/(?:^|·|\|)\s*(?:Actividad|Activity)\s*:\s*1\s*min(?:uto|ute)?s?\b/i.test(raw);
  const hasMovementTime=/\b\d+\s*(?:-\s*\d+\s*)?(?:min|minutos?|minutes?|h|hora|horas|hours?)\b/i.test(String(row?.transport||''));
  return oneMinute&&hasMovementTime?'':raw;
}
// Match the PDF's treatment of the original itinerary note. Keep the note
// attached to its generated activity; never paraphrase it through Context.
function pdfActivityNote(row){return String(row?.notes??'').replace(/\r?\n/g,' ').replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g,'').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/\s+/g,' ').trim()}

function renderItinerary(){const rows=data?.itineraries?.[city]?.byDay?.[day]||[],date=dayDate(city,day),ds=days(city),idx=ds.indexOf(day);let html=`<div class="tw-day-header"><div><span class="tw-kicker">${esc(city)}</span><h2>${esc(t.dayLabel)} ${day}${date?` · ${esc(date)}`:''}</h2></div><span class="tw-day-count">${idx+1} / ${ds.length}</span></div><div class="tw-timeline">`;rows.forEach((r,i)=>{const activity=String(r.activity||'').replace(/^rev:\s*/i,''),notes=pdfActivityNote(r),route=[r.from,r.to].filter(Boolean).join(' → '),transport=typeof r.workspace_pdf_transport==='string'?r.workspace_pdf_transport:String(r.transport||''),duration=typeof r.workspace_pdf_duration==='string'?r.workspace_pdf_duration:visibleWorkspaceDuration(r);html+=`<article class="tw-stop"><div class="tw-time">${esc(r.start||'')}<small>${esc(r.end||'')}</small></div><div class="tw-node"></div><div class="tw-stop-card"><h3>${esc(activity)}</h3><div class="tw-pills">${transport?`<span class="tw-pill">${esc(transport)}</span>`:''}${duration?`<span class="tw-pill">${esc(duration)}</span>`:''}</div>${(route||notes)?`<button class="tw-details-btn" type="button" data-detail="${i}">${esc(t.details)} ＋</button><div class="tw-details" id="tw-detail-${i}" hidden>${route?`<div class="tw-detail"><small>${esc(t.route)}</small><b>${esc(route)}</b></div>`:''}${transport?`<div class="tw-detail"><small>${esc(t.transport)}</small><b>${esc(transport)}</b></div>`:''}${duration?`<div class="tw-detail"><small>${esc(t.duration)}</small><b>${esc(duration)}</b></div>`:''}${notes?`<div class="tw-detail"><small>${esc(t.notes)}</small><b>${esc(notes)}</b></div>`:''}</div>`:''}</div></article>`});html+='</div>';const audit=(data?.itineraries?.[city]?.audit?.corridor_coverage||[]).filter(entry=>Number(entry.day)===Number(day)&&entry.report?.requiresReview&&Array.isArray(entry.report.selected)).map(entry=>({...entry,date:entry.source_date||date}));$('#tw-content').innerHTML=corridorReviewMarkup(audit,uiLang)+html;document.querySelectorAll('[data-detail]').forEach(btn=>btn.onclick=()=>{const box=$(`#tw-detail-${btn.dataset.detail}`),open=!box.hidden;box.hidden=open;btn.textContent=(open?t.details:t.hide)+(open?' ＋':' −')})}
function _v67CommercialIntercityEndpoints_(origin='',destination=''){
  const a=normalizeWorkspaceEntity(origin),b=normalizeWorkspaceEntity(destination);
  if(!a||!b||a===b)return false;
  // Access legs such as "Roma -> Roma Termini" or "Paris -> Gare du Nord"
  // are local logistics, not independent commercial journeys. Keep the useful
  // itinerary row, but do not promote it to an Omio decision card.
  const stationWords=/\b(termini|station|stazione|gare|estacion|estacao|bahnhof|hbf|central|centrale|airport|aeroport|aeropuerto|terminal)\b/g;
  const core=v=>v.replace(stationWords,' ').replace(/\s+/g,' ').trim();
  const ac=core(a),bc=core(b);
  if(ac&&bc&&(ac===bc||a.includes(bc)||b.includes(ac)))return false;
  return true;
}
// V236: classify local access by the physical endpoints, not by a provider CTA
// or a route_resolution flag. A structured route may still describe a hotel /
// station access; commerce_eligible is not proof of an intercity journey.
function v236LocalAccessPair(origin='',destination=''){
  const a=normalizeWorkspaceEntity(origin),b=normalizeWorkspaceEntity(destination);
  if(!a||!b)return false;
  const terminal=/\b(estacion|station|stazione|estacao|gare|bahnhof|hbf|termini|sants|atocha|terminal|aeropuerto|airport|aeroport|aerodromo|aerodrome|hotel|hostal|alojamiento|lodging)\b/;
  const cityCore=/^(?:centro(?: de| del)?|city center|city centre|downtown|centre ville|historic center|centro historico)(?: de| del| of)?(?: (.+))?$/;
  const city=v=>{const m=v.match(cityCore);return m?(m[1]||''):v;};
  const x=city(a),y=city(b);
  const containsWhole=(full,part)=>part.length>=3 && (` ${full} `).includes(` ${part} `);
  const aLocal=terminal.test(a),bLocal=terminal.test(b);
  if(!aLocal&&!bLocal)return false;
  if(a===b)return true;
  // A named city and its own station/airport/hotel are the same local market.
  if(aLocal&&containsWhole(a,y))return true;
  if(bLocal&&containsWhole(b,x))return true;
  // Two local facilities in the same named city are also local access.
  // Never collapse different-city station-to-station commercial journeys.
  const tokens=v=>v.split(' ').filter(t=>t.length>=4&&!/^(estacion|station|stazione|estacao|gare|bahnhof|terminal|airport|aeropuerto|aeroport|hotel|centro|center|centre|puerta|central|centrale)$/.test(t));
  if(aLocal&&bLocal){
    const at=tokens(a),bt=tokens(b);
    if(at.some(t=>bt.includes(t)))return true;
  }
  return false;
}
// V269: physical same-city station-to-centre access, including hyphenated
// station names (Segovia-Guiomar -> Segovia centro). No provider-specific logic.
function v269LocalStationCentre(origin='',destination=''){
  const a=normalizeWorkspaceEntity(origin),b=normalizeWorkspaceEntity(destination);
  const station=/\b(station|estacion|stazione|estacao|gare|bahnhof|hbf|terminal|railway)\b/;
  const centre=/\b(centro|center|centre|downtown|historico|historic|old town|casco antiguo)\b/;
  const stationCity=v=>{
    if(!station.test(v))return '';
    const prefix=v.match(/^(.+?)\s+(?:station|estacion|stazione|estacao|gare|bahnhof|hbf|terminal)\b/);
    const suffix=v.match(/^(?:station|estacion|stazione|estacao|gare|bahnhof|hbf|terminal)\s+(?:de|del|of|at)?\s*(.+)$/);
    return (prefix?.[1]||suffix?.[1]||'').replace(/\b(?:de|del|of|the)\b/g,' ').trim().split(' ')[0]||'';
  };
  const centreCity=v=>v.replace(/\b(?:centro|center|centre|downtown|historico|historic|old|town|casco|antiguo|city|de|del|of|the)\b/g,' ').trim().split(' ')[0]||'';
  const matches=(st,ct)=>Boolean(station.test(st)&&centre.test(ct)&&stationCity(st)&&centreCity(ct)&&stationCity(st)===centreCity(ct));
  // Some stations use City–Name without the word 'station'.
  const hyphenCity=v=>v.match(/^([^–—-]+)[–—-][^–—-]+$/)?.[1]||'';
  const implicit=(raw,ct)=>{const city=normalizeWorkspaceEntity(hyphenCity(String(raw||'')));return Boolean(city&&centre.test(ct)&&centreCity(ct)===city);};
  return matches(a,b)||matches(b,a)||implicit(origin,b)||implicit(destination,a);
}
function v236CommercialRoutePair(origin='',destination=''){
  return _v67CommercialIntercityEndpoints_(origin,destination) && !v236LocalAccessPair(origin,destination) && !v269LocalStationCentre(origin,destination);
}
function tripRoutes(){
  const routes=[];
  const identities=globalThis.ITBMOWorkspaceIdentity;
  const identity=identities.identity(data?.journey_story);
  const seen=new Set();
  const add=route=>{
    const origin=String(route?.origin||'').trim(),destination=String(route?.destination||'').trim();
    if(!origin||!destination)return;
    const from=identity.resolve(origin,{physical_country_code:route.origin_country_code}),to=identity.resolve(destination,{physical_country_code:route.destination_country_code});
    const crossCountryHomonym=from.ambiguous&&to.ambiguous&&from.countryCode&&to.countryCode&&from.countryCode!==to.countryCode&&identities.normalize(origin)===identities.normalize(destination);
    if(!crossCountryHomonym&&!v236CommercialRoutePair(origin,destination))return;
    const key=`${from.key}>${to.key}|${route.travel_date||''}`;
    if(seen.has(key))return;seen.add(key);
    routes.push({
      id:route.id||`route:${routes.length+1}:${origin}:${destination}`,
      category:'transport',need_type:'intercity_transport',day:route.day||'',city:from.city,
      entity_name:`${origin} → ${destination}`,source_activity:`${origin} → ${destination}`,source_route:route.source_route||`${origin} → ${destination}`,
      origin,destination,origin_workspace:from.city,destination_workspace:to.city,origin_country_code:from.countryCode,destination_country_code:to.countryCode,country_scope_required:from.ambiguous||to.ambiguous,travel_date:route.travel_date||'',transport:String(route.transport||'').trim(),
      user_message:workspaceLabel('journeyChoice','Este trayecto forma parte de tu recorrido. Compara la opción que mejor encaje con tus horarios y preferencias.','This journey is part of your route. Compare the option that best fits your timing and preferences.'),
      derived_by:route.derived_by||'generated_route'
    });
  };
  Object.entries(data?.itineraries||{}).forEach(([viewCity,cityData])=>{
    const baseDate=parseDate(cityData?.baseDate||'');
    Object.keys(cityData?.byDay||{}).map(Number).filter(Number.isFinite).sort((a,b)=>a-b).forEach(dayNumber=>{
      const date=workspaceDayISO(viewCity,dayNumber);
      (Array.isArray(cityData?.byDay?.[dayNumber])?cityData.byDay[dayNumber]:[]).forEach((row,index)=>{
        const activity=String(row?.activity||'');
        const semantic=String(row?.commerce_context?.semantic_type||'').toUpperCase();
        const looksTransfer=semantic==='TRANSPORT'||/^(traslado|transfer)\b/i.test(activity);
        if(!looksTransfer)return;
        const scope=identities.parseLabel(viewCity),cc=row?.commerce_context||{};
        const originCountry=cc.origin_country_code||((identities.normalize(scope.place)===identities.normalize(row?.from))?(row?.physical_country_code||scope.countryCode):'');
        add({id:`route:${viewCity}:${dayNumber}:${index+1}`,origin:row?.from,destination:row?.to,origin_country_code:originCountry,destination_country_code:cc.destination_country_code,day:dayNumber,travel_date:date,transport:row?.transport,source_route:encodeWorkspaceResolvedRoute(row),derived_by:'generated_itinerary'});
      });
    });
  });
  const story=data?.journey_story;
  if(Array.isArray(story?.stays)&&story.stays.length){
    // V209: the explicitly configured journey start is a real boundary
    // movement, even though its origin is outside the first destination.
    // Never infer a departure city, return trip or flight from a stay alone.
    const start=story.start||{},first=story.stays[0];
    const departure=String(start.origin?.label||'').trim();
    const arrival=String(start.arrival?.label||first?.place||'').trim();
    if(start.enabled===true&&departure&&arrival&&
       normalizeWorkspaceEntity(arrival)===normalizeWorkspaceEntity(first?.place||'')){
      add({id:'journey:start',origin:departure,destination:arrival,origin_country_code:start.origin?.countryCode,destination_country_code:first?.countryCode,
        travel_date:start.date||'',transport:start.transportMode||'',derived_by:'journey_start'});
    }
    story.stays.slice(1).forEach((st,index)=>{
      const prev=story.stays[index];
      add({id:`journey:${st.id||index}`,origin:prev.place,destination:st.place,origin_country_code:prev.countryCode,destination_country_code:st.countryCode,travel_date:st.departureDate||st.startDate,transport:st.transportMode||'',derived_by:'journey_story'});
    });
    if(story.returnTrip?.enabled){const last=story.stays.at(-1);const actualOrigin=story.returnTrip.origin?.label||last?.place;add({id:'journey:return',origin:actualOrigin,destination:story.returnTrip.arrival?.label,origin_country_code:last?.countryCode,destination_country_code:story.returnTrip.arrival?.countryCode,travel_date:story.returnTrip.departureDate||'',transport:story.returnTrip.transportMode||'',derived_by:'journey_return'});}
  }
  // Preserve main-destination transitions that may not have an explicit row
  // because they occur between planning units.
  const sourceDestinations=Array.isArray(data?.source_destinations)?data.source_destinations:[];
  if(!story?.stays?.length)sourceDestinations.slice(0,-1).forEach((from,index)=>add({origin:from?.city,destination:sourceDestinations[index+1]?.city,travel_date:sourceDestinations[index+1]?.baseDate||'',derived_by:'trip_sequence'}));
  return routes;
}

function normalizeWorkspaceEntity(value){
  return String(value||'')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/^rev:\s*/i,'')
    .replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
}
function workspaceEntityCore(value){
  return normalizeWorkspaceEntity(value).replace(/\b(city tour|tour panoramico|highlights tour|guided tour|visita guiada|tour de|entrada|ticket|interior)\b/g,' ').replace(/\s+/g,' ').trim();
}
function workspaceEntityTokens(value){
  const stop=new Set(['de','del','la','las','el','los','y','and','the','of','en','in','conjunto','complex','sitio','site','templo','temple']);
  return workspaceEntityCore(value).split(' ').filter(token=>token.length>2&&!stop.has(token));
}
function sameWorkspaceEntity(a,b){
  const x=workspaceEntityCore(a),y=workspaceEntityCore(b);
  if(!x||!y)return false;
  if(x===y)return true;
  // Shared destination words alone cannot identify an attraction. Match all
  // meaningful tokens, retaining narrow single-name aliases such as Qorikancha.
  const xt=workspaceEntityTokens(a),yt=workspaceEntityTokens(b);
  if(!xt.length||!yt.length)return false;
  const subset=(short,long)=>short.every(token=>long.includes(token));
  if(subset(xt,yt)&&subset(yt,xt))return true;
  const short=xt.length<=yt.length?xt:yt,long=xt.length<=yt.length?yt:xt;
  return short.length===1&&short[0].length>=6&&long.includes(short[0]);
}

// V198 · Admission-equivalence guard. A named attraction and a descriptive
// "surrounding landscape / entorno" card can describe the SAME admission
// decision on the SAME day. Do not collapse different monuments, tour products,
// or visits on different days. The check is destination-agnostic.
function v198SameAdmissionDecision(a,b){
  if(!['ticket_required','reservation_recommended'].includes(a?.need_type)||
     !['ticket_required','reservation_recommended'].includes(b?.need_type))return false;
  if(String(a?.day||'')!==String(b?.day||''))return false;
  const x=workspaceEntityCore(a?.entity_name||a?.source_activity||'');
  const y=workspaceEntityCore(b?.entity_name||b?.source_activity||'');
  if(!x||!y)return false;
  const descriptive=/^(?:y |and |& )?(?:entorno|alrededores|paisaje|area circundante|surroundings|surrounding area|surrounding landscape|landscape|landscapes|landscape and surroundings)\b/;
  const shorter=x.length<=y.length?x:y;
  const longer=x.length<=y.length?y:x;
  // Require an identifiable attraction name, not generic words such as "park".
  if(shorter.length<5||shorter.split(' ').length>5)return false;
  if(!longer.startsWith(shorter+' '))return false;
  return descriptive.test(longer.slice(shorter.length).trim());
}

// V208: An additional mobility suggestion must not create a second commercial
// decision for a journey already described by the itinerary. Provider offers
// remain independent; this code consolidates only the visible journey needs.
function v208TransportNeed(item){
  return item?.category==='transport'||['intercity_transport','transport_arrangement'].includes(item?.need_type);
}
// V213: narrow equivalence for station-area labels generated from itinerary
// prose (e.g. "Área de Interlaken Ost") and the actual station endpoint.
// Do not strip generic "area"/"station" names: only accept a named station
// with a distinctive station suffix. Provider endpoints and URLs are untouched.
function v213JourneyEndpoint(value){
  const key=v190CommercialEndpoint(value);
  const match=key.match(/^(?:area de|zona de|area of|area around|vicinity of) (.+)$/);
  if(match && /\b(?:ost|west|hbf|hb|bahnhof|station|estacion|stazione|gare|centrale|central)\b/.test(match[1]))return match[1];
  return key;
}
function v208JourneyEndpoints(item){
  if(!v208TransportNeed(item)||isRentalTransportNeed(item))return null;
  // The authoritative route has a parent A→B even when its resolved payload
  // contains station access and multiple physical legs.
  const resolved=parseResolvedRouteSource(item?.source_route);
  const parent=resolved?.parent||{};
  let from=v213JourneyEndpoint(item?.origin||parent.origin||'');
  let to=v213JourneyEndpoint(item?.destination||parent.destination||'');
  if(!from||!to){
    const legs=v190NeedLegs(item);
    if(legs.length!==1)return null; // Never guess multi-leg endpoints.
    from=v213JourneyEndpoint(legs[0].from);to=v213JourneyEndpoint(legs[0].to);
  }
  return from&&to&&from!==to?{from,to}:null;
}
function v208JourneyDate(item){
  const raw=String(item?.travel_date||'').trim();
  let date=parseDate(raw);
  if(!date&&raw){
    // Previously saved routes can still contain an English or Spanish display date.
    const normalized=normalizeWorkspaceEntity(raw);
    const match=normalized.match(/^(\d{1,2}) (ene|jan|feb|mar|abr|apr|may|jun|jul|ago|aug|sep|sept|oct|nov|dic|dec) (\d{4})$/);
    const months={ene:0,jan:0,feb:1,mar:2,abr:3,apr:3,may:4,jun:5,jul:6,ago:7,aug:7,sep:8,sept:8,oct:9,nov:10,dic:11,dec:11};
    if(match)date=new Date(Number(match[3]),months[match[2]],Number(match[1]));
  }
  if(!date){
    const day=Number(item?.day);
    if(Number.isInteger(day)&&day>0){
      const origin=v208JourneyEndpoints(item)?.from;
      const originBase=base(item?.city||'')||base(city)||Object.keys(data?.itineraries||{}).map(c=>normalizeWorkspaceEntity(c)===origin?base(c):null).find(Boolean);
      if(originBase)date=addDays(originBase,day-1);
    }
  }
  if(!date)return '';
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function v208JourneyRoute(item){
  const endpoints=v208JourneyEndpoints(item);
  return endpoints?`${endpoints.from}>${endpoints.to}`:'';
}
function v207JourneyIdentity(item){
  const route=v208JourneyRoute(item),date=v208JourneyDate(item);
  return route&&date?`${route}|${date}`:'';
}
function v207JourneyPreference(item){
  const structured=Boolean(parseResolvedRouteSource(item?.source_route)?.legs?.length);
  const source=String(item?.derived_by||'');
  return (structured?1000:0)+(source==='generated_itinerary'?400:source==='journey_story'||source==='journey_return'?300:source==='trip_sequence'?200:source==='v187_physical_itinerary'?100:0)+(item?.travel_date?2:0);
}
function v207ConsolidateJourneyNeeds(items=[]){
  const out=[],positions=new Map();
  const authoritativeByRoute=new Map();
  for(const item of items){
    const route=v208JourneyRoute(item),date=v208JourneyDate(item);
    if(!route||!date)continue;
    const set=authoritativeByRoute.get(route)||new Set();set.add(date);authoritativeByRoute.set(route,set);
  }
  for(const item of items){
    const route=v208JourneyRoute(item);
    let key=v207JourneyIdentity(item);
    if(route&&!key){
      // An undated additional suggestion can join a dated decision ONLY if
      // this direction occurs on exactly one known date. Never merge repeated
      // journeys on different dates or silently assign a guessed date.
      const dates=authoritativeByRoute.get(route);
      if(dates?.size===1)key=`${route}|${[...dates][0]}`;
    }
    if(!key){out.push(item);continue;}
    if(!positions.has(key)){positions.set(key,out.length);out.push(item);continue;}
    const pos=positions.get(key),existing=out[pos];
    if(v207JourneyPreference(item)>v207JourneyPreference(existing))out[pos]=item;
  }
  return out;
}

// V214: presentation-only reconciliation for two independently-derived mobility
// needs. Keep provider route resolution and the physical itinerary untouched.
// Require one identical directional journey AND an independently corroborated
// day/date. Never collapse a multi-leg commercial journey into a local leg.
function v214SameMobilityDecision(a,b){
  if(!v208TransportNeed(a)||!v208TransportNeed(b)||isRentalTransportNeed(a)||isRentalTransportNeed(b))return false;
  const aa=parseResolvedRouteSource(a?.source_route),bb=parseResolvedRouteSource(b?.source_route);
  if((aa?.legs?.length||0)>1||(bb?.legs?.length||0)>1)return false;
  const x=v208JourneyEndpoints(a),y=v208JourneyEndpoints(b);
  if(!x||!y||x.from!==y.from||x.to!==y.to)return false;
  const ad=v208JourneyDate(a),bd=v208JourneyDate(b);
  if(ad&&bd)return ad===bd;
  // An unverified date cannot be inferred from a matching route alone.
  const da=Number(a?.day),db=Number(b?.day);
  return Number.isInteger(da)&&da>0&&da===db &&
    normalizeWorkspaceEntity(a?.city||'')===normalizeWorkspaceEntity(b?.city||'');
}
// V215: reconcile mixed GLOBAL vs STAY-LOCAL day numbering only when the
// itinerary independently proves one unique same-direction physical journey.
// This is a display/identity correction; route discovery and partner URL
// generation are unchanged. Ambiguous repeated routes are never guessed.
function v215ReconcileMobilityDays(cityName,items=[]){
  const anchors=new Map();
  for(const item of items){
    if(item?.derived_by!=='v187_physical_itinerary' || !v208TransportNeed(item))continue;
    const route=v208JourneyRoute(item),date=v208JourneyDate(item);
    if(!route||!date)continue;
    const dates=anchors.get(route)||new Map();
    dates.set(date,item);anchors.set(route,dates);
  }
  return items.map(item=>{
    if(!v208TransportNeed(item)||isRentalTransportNeed(item)||item?.derived_by==='v187_physical_itinerary')return item;
    // Preserve complex resolved routes: never confuse a segment with its parent.
    if((parseResolvedRouteSource(item?.source_route)?.legs?.length||0)>1)return item;
    const route=v208JourneyRoute(item),matches=anchors.get(route);
    if(!route||!matches||matches.size!==1)return item;
    const [date,anchor]=[...matches.entries()][0];
    const current=v208JourneyDate(item);
    if(current===date && Number(item?.day)===Number(anchor.day))return item;
    // A valid explicit date on a different day is authoritative, not an alias.
    // Only re-anchor when the source is a server Context record, not a
    // user-specified independent journey or a distinct itinerary transfer.
    const source=String(item?.derived_by||'');
    if(source && source!=='server' && source!=='context' && source!=='contextual')return item;
    const explicit=String(item?.travel_date||'').trim();
    if(explicit && current && current!==date){
      // Never overwrite a genuinely different dated journey.
      // The global/local mismatch is provable only if the itinerary's exact
      // activity title also matches this contextual need.
      const activity=normalizeWorkspaceEntity(item?.source_activity||'');
      const anchorActivity=normalizeWorkspaceEntity(anchor?.source_activity||'');
      const matchesActivity=Boolean(activity&&activity===anchorActivity);
      // Context sometimes labels a GLOBAL day using the STAY base date,
      // yielding a date outside the stay (e.g. local day 2 vs global 13).
      // Recognize this only if the displayed date is exactly the erroneous
      // base+global-day offset and the journey has one local occurrence.
      const stay=base(cityName);
      const stayDays=days(cityName);
      const maxLocal=stayDays.length?Math.max(...stayDays):0;
      const globalDay=Number(item?.day);
      const inferred=stay&&Number.isInteger(globalDay)&&globalDay>maxLocal?
        addDays(stay,globalDay-1):null;
      const inferredDate=inferred?`${inferred.getFullYear()}-${String(inferred.getMonth()+1).padStart(2,'0')}-${String(inferred.getDate()).padStart(2,'0')}`:'';
      const inferredMismatch=Boolean(inferredDate&&current===inferredDate);
      if(!matchesActivity&&!inferredMismatch)return item;
    }
    return {...item,day:anchor.day,travel_date:anchor.travel_date,
      _v215_reconciled:true};
  });
}
function dedupeContextualNeeds(items=[]){
  const rank=item=>item?.need_type==='ticket_required'?4:item?.need_type==='reservation_recommended'?3:item?.confidence==='high'?2:1;
  const out=[];
  for(const item of v207ConsolidateJourneyNeeds(items)){
    const category=item?.category||(item?.need_type==='guided_tour_optional'?'tours':item?.need_type?.includes('transport')?'transport':'tickets');
    const overview=isCityOverviewTour(item);
    const match=out.findIndex(existing=>{
      const otherCategory=existing?.category||(existing?.need_type==='guided_tour_optional'?'tours':existing?.need_type?.includes('transport')?'transport':'tickets');
      const otherOverview=isCityOverviewTour(existing);
      if(category!==otherCategory)return false;
      // A destination-wide City Tour is a distinct decision from guided access
      // to one monument. Never let entity similarity ("... de Segovia") erase
      // the overview card; only overview cards may dedupe other overviews.
      if(overview||otherOverview)return overview&&otherOverview;
      // V195: mobility is directional and date-sensitive. Fuzzy POI matching
      // can erase a legitimate return journey or a different travel day.
      if(category==='transport'){
        // V214: resolve station-area aliases consistently before falling back
        // to legacy leg matching; prefer the richer commercial record below.
        if(v214SameMobilityDecision(item,existing))return true;
        const a=v190NeedLegs(item),b=v190NeedLegs(existing);
        if(a.length&&b.length){
          const ai=v207JourneyIdentity(item),bi=v207JourneyIdentity(existing);
          if(ai&&bi)return ai===bi;
          return Number(item?.day)>0 && Number(existing?.day)>0 && String(item.day)===String(existing.day) && a.length===b.length && a.every((leg,i)=>leg.from===b[i].from&&leg.to===b[i].to);
        }
        return String(item?.day||'')===String(existing?.day||'') && normalizeWorkspaceEntity(item?.source_route||item?.entity_name||'')===normalizeWorkspaceEntity(existing?.source_route||existing?.entity_name||'');
      }
      if(category==='tickets'&&v198SameAdmissionDecision(item,existing))return true;
      return sameWorkspaceEntity(item?.entity_name||item?.source_activity,existing?.entity_name||existing?.source_activity);
    });
    if(match<0)out.push(item);
    else if(category==='transport' && v214SameMobilityDecision(item,out[match])){
      if(v207JourneyPreference(item)>v207JourneyPreference(out[match]))out[match]=item;
    }else if(rank(item)>rank(out[match]))out[match]=item;
  }
  return v207ConsolidateJourneyNeeds(out);
}
function isTourAlternativeEligible(row){
  if(row?.commerce_context?.booked_tour===true)return false;
  const activity=String(row?.activity||'').replace(/^rev:\s*/i,'').trim();
  if(!activity) return false;
  const key=normalizeWorkspaceEntity(activity);
  if(!key) return false;

  // Exclude rows whose purpose is only logistics, meals, hotel time or free time.
  // The transport mode itself (including a rental car) never suppresses a tour
  // alternative for a real attraction/activity such as Blue Lagoon or auroras.
  const lowValue=/\b(desayuno|almuerzo|comida|cena|breakfast|lunch|dinner|hotel|alojamiento|accommodation|check in|check out|tiempo libre|free time|descanso|rest)\b/i;
  const logisticsOnly=/^(traslado|transfer|salida hacia|llegada a|llegada|departure|arrival|conduccion|drive|recoger|devolver|pickup|drop off|dropoff|check in|check out)\b/i;
  if(lowValue.test(key) || logisticsOnly.test(key)) return false;
  const semantic=String(row?.commerce_context?.semantic_type||'').toUpperCase();
  // Commerce derivation is fail-closed: only sightseeing/experience semantics
  // may become a tour. Unknown, restaurant and logistics rows never do.
  if(!['ATTRACTION_TICKET','TOUR_EXPERIENCE','FREE_SIGHT'].includes(semantic)) return false;
  return true;
}
function isPhysicalTouristDestination(cityName){
  const key=normalizeWorkspaceEntity(cityName);
  if(!key)return false;
  // Physical manifests should already expose real places. This fail-closed
  // guard also prevents legacy pseudo-destinations from becoming tour cards.
  if(/\b(hotel|alojamiento|accommodation|lodging|airport|aeropuerto|station|estacion|terminal|transit day|dia de transito|check in|check out)\b/i.test(key))return false;
  return !journeyTransitOnly(cityName)&&workspaceRowsForCity(cityName).length>0;
}
function isCityOverviewTour(item){
  return item?.need_type==='guided_tour_optional'&&(
    item.derived_by==='physical_destination_overview'||
    /\b(city tour|tour panoramico|highlights tour)\b/.test(normalizeWorkspaceEntity(item.entity_name||''))
  );
}
function cityOverviewTourForCity(cityName,existingNeeds=[]){
  if(!isPhysicalTouristDestination(cityName))return null;
  const existing=(Array.isArray(existingNeeds)?existingNeeds:[]).filter(item=>item?.need_type==='guided_tour_optional');
  const cityKey=normalizeWorkspaceEntity(cityName);
  const overviewAlreadyExists=existing.some(item=>{
    const entity=normalizeWorkspaceEntity(item?.entity_name||'');
    return item?.derived_by==='physical_destination_overview'||(entity.includes(cityKey)&&(isCityOverviewTour(item)||/\btour de\b/.test(entity)));
  });
  if(overviewAlreadyExists)return null;
  const cityRows=workspaceRowsForCity(cityName);
  if(cityRows.length&&cityRows.every(({row})=>row?.commerce_context?.booked_tour===true))return null;
  const first=cityRows.find(({row})=>isTourAlternativeEligible(row))||cityRows[0];
  return {
    id:`workspace-city-overview:${cityKey}`,
    category:'tours',city:cityName,day:'',
    entity_name:workspaceLabel('cityOverviewTitle','City Tour de {city}','{city} City Tour').replace('{city}',()=>cityName),
    entity_type:'experience',need_type:'guided_tour_optional',confidence:'medium',
    user_message:t.guidedOverview??(lang==='es'?`Compara una visita panorámica guiada de ${cityName} con tu recorrido por cuenta propia; es una opción general del destino y no reemplaza automáticamente las actividades ya planificadas.`:`Compare a guided overview of ${cityName} with exploring independently; this is a destination-wide option and does not automatically replace your planned activities.`),
    source_activity:cityName,source_route:'',
    scope_label:workspaceLabel('cityOverview','RECOMENDADO PARA CONOCER EL DESTINO','RECOMMENDED DESTINATION OVERVIEW'),
    derived_by:'physical_destination_overview'
  };
}
function tourAlternativesForCity(cityName,existingNeeds=[]){
  const existing=(Array.isArray(existingNeeds)?existingNeeds:[]).filter(item=>item?.need_type==='guided_tour_optional');
  const existingKeys=new Set(existing.map(item=>normalizeWorkspaceEntity(item?.entity_name||item?.source_activity||'')));
  const derived=[];
  const byDay=new Map();
  workspaceRowsForCity(cityName).forEach(({day,index,row})=>{
    if(!isTourAlternativeEligible(row))return;
    const cc=row?.commerce_context||{};
    const semantic=String(cc?.semantic_type||'').toUpperCase();
    const guided=String(cc?.guided_tour_value||'').toLowerCase();
    const priority=String(cc?.destination_priority||'').toLowerCase();
    const activity=String(row?.activity||'').replace(/^rev:\s*/i,'').trim();
    const canonical=String(cc?.canonical_place||row?.to||activity).trim();
    const item={day,index,row,activity,canonical,guided,semantic};
    if(!byDay.has(day))byDay.set(day,[]);byDay.get(day).push(item);
    // Standalone guided cards are reserved for explicit experiences or for
    // complex ticketed anchors where a guide adds a genuinely different way to
    // execute the visit. A free urban POI marked high-priority must not become a
    // separate affiliate tour merely because it is important to the itinerary.
    const standaloneGuided=semantic==='TOUR_EXPERIENCE'||(semantic==='ATTRACTION_TICKET'&&(guided==='high'||priority==='essential'||priority==='high'));
    if(standaloneGuided){
      const key=normalizeWorkspaceEntity(canonical);
      if(key&&!existingKeys.has(key)){
        derived.push({id:`workspace-tour-anchor:${day}:${index+1}`,category:'tours',city:cityName,day,entity_name:canonical,entity_type:'experience',need_type:'guided_tour_optional',confidence:'high',user_message:t.guidedVisit??(lang==='es'?`Una visita guiada puede aportar contexto y ayudarte a aprovechar mejor ${canonical}; compárala con la visita por tu cuenta.`:`A guided visit can add context and help you get more from ${canonical}; compare it with visiting independently.`),source_activity:activity,source_route:[row?.from,row?.to].filter(Boolean).join(' → '),transport:String(row?.transport||'').trim(),derived_by:'commerce_context_guided'});
        existingKeys.add(key);
      }
    }
  });
  // The destination-wide City Tour already represents the broad urban overview.
  // Do not manufacture additional same-day “panoramic” cards from individual
  // POIs; explicit/complex guided anchors above remain eligible on their merits.
  return derived;
}
function rentalTransportTextMatches(value){
  const text=normalizeWorkspaceEntity(value);
  if(!text) return false;
  return /\b(rental car|car rental|rent a car|rented car|alquiler de coche|coche de alquiler|alquiler de auto|auto de alquiler|vehiculo de alquiler|vehiculo rentado|carro de alquiler|aluguel de carro|carro alugado|voiture de location|location de voiture|mietwagen|autonoleggio|noleggio auto)\b/i.test(text);
}
// V177: Rental is a *date-window decision*, not an intercity segment.
// Respect the traveler's city-wide choice. Per-day rental mentions remain scoped
// to those days. Otherwise recommend only for evidenced regional road days.
function rentalPlanForCity(cityName){
  const cityDays=days(cityName);
  if(!cityDays.length)return null;
  const meta=data?.city_meta?.[cityName]||{};
  const metaTransport=String(meta?.transport||meta?.transportation||'').trim();
  const explicitWholeStay=rentalTransportTextMatches(metaTransport);
  const byDay=data?.itineraries?.[cityName]?.byDay||{};
  const explicitDays=[];
  const recommendedDays=[];
  const reasons=new Map();
  const norm=v=>normalizeWorkspaceEntity(v||'');
  const localTransport=/\b(a pie|walking|walk|caminata|peatonal|metro|subway|urban bus|bus urbano|taxi local|uber)\b/i;
  const roadTransport=/\b(vehiculo privado|private vehicle|vehiculo terrestre|transporte turistico|tourist transport|carretera|road|auto|coche|carro|taxi contratado|hired driver|conductor privado)\b/i;
  const riskText=/\b(nieve|snow|hielo|ice|icy|ventisca|blizzard|carretera cerrada|road closure|inundacion|flood|lluvia intensa|heavy rain|conduccion peligrosa|dangerous driving)\b/i;
  cityDays.forEach(day=>{
    const rows=Array.isArray(byDay?.[day])?byDay[day]:[];
    // Only transport fields or an explicit traveler selection count as a rental
    // commitment. Narrative notes can mention rentals as a hypothetical option.
    if(rows.some(row=>rentalTransportTextMatches(row?.transport||''))){explicitDays.push(day);return;}
    const moves=rows.filter(row=>{
      const cc=row?.commerce_context||{};
      const semantic=String(cc?.semantic_type||'').toUpperCase();
      const activity=norm(row?.activity);
      return semantic==='TRANSPORT'||/\b(traslado|regreso|retorno|transfer|drive|conducir|desplazamiento)\b/.test(activity);
    });
    const regional=moves.filter(row=>{
      const from=norm(row?.from),to=norm(row?.to),transport=norm(row?.transport);
      if(!from||!to||from===to||localTransport.test(transport))return false;
      return roadTransport.test(transport);
    });
    const distinctStops=new Set(regional.map(row=>norm(row?.to)).filter(Boolean));
    // Two meaningful regional legs plus two distinct endpoints demonstrate a
    // multi-stop road itinerary. Avoid recommending cars for isolated transfers.
    if(regional.length<2||distinctStops.size<2)return;
    const risky=rows.some(row=>riskText.test(`${row?.notes||''} ${row?.transport||''}`));
    // A risk is not a reason to push a rental: suppress proactive recommendations.
    if(risky)return;
    recommendedDays.push(day);
    reasons.set(day,distinctStops.size);
  });
  const scopeDays=explicitWholeStay?cityDays:(explicitDays.length?explicitDays:recommendedDays);
  if(!scopeDays.length)return null;
  const userSelected=explicitWholeStay||explicitDays.length>0;
  // V212: A road-day heuristic is not a traveler rental-car choice.
  // Explicit train/public-transit preferences take priority over an inferred
  // optional rental. Preserve rentals actually selected by the traveler.
  const prefersPublicTransit=/\b(tren|train|ferrocarril|rail|transporte publico|public transport|public transit|autobus|autobus publico|bus publico|bus urbano|autobus urbano|urban bus|metro|subway)\b/i.test(normalizeWorkspaceEntity(metaTransport));
  if(!userSelected&&prefersPublicTransit)return null;
  const startDay=scopeDays[0],endDay=scopeDays[scopeDays.length-1];
  const contiguous=workspaceDaysContiguous(cityName,scopeDays);
  const wholeStay=contiguous&&(explicitWholeStay||(userSelected&&scopeDays.length===cityDays.length));
  // Non-consecutive days must not be presented as one continuous paid rental.
  const scopeLabel=wholeStay?t.rentalAll:`${t.rentalDays} ${scopeDays.join(', ')}`;
  const dateIso=day=>workspaceDayISO(cityName,day);
  const explanation=userSelected
    ? (workspaceLabel('rentalSelected','Respetamos tu elección de vehículo alquilado. Comprueba recogida, devolución y condiciones para los días indicados.','Your rental-car choice is respected. Check pickup, return and driving conditions for the indicated days.'))
    : (workspaceLabel('rentalSuggested','Tu ruta incluye varias conexiones regionales por carretera. Alquilar podría darte flexibilidad; compara también tours o transporte con conductor y verifica condiciones de conducción.','Your route includes several regional road connections. A rental could add flexibility; also compare guided tours or a driver and check driving conditions.'));
  return {
    id:`workspace-rental:${norm(cityName)||'city'}:${scopeDays.join('-')}`,
    category:'transport',city:cityName,day:'',entity_name:t.rentalTitle,entity_type:'transport',
    need_type:'transport_arrangement',confidence:userSelected?'high':'medium',
    user_message:explanation,source_activity:t.rentalTitle,source_route:'',
    transport:'vehículo alquilado',scope_label:scopeLabel,
    source_summary:userSelected?t.rentalSource:(workspaceLabel('rentalAlternative','Alternativa evaluada según tu recorrido regional','Alternative assessed from your regional itinerary')),
    rental_scope_days:scopeDays,rental_pickup_date:dateIso(startDay),
    rental_dropoff_date:contiguous?routeDate(addDays(workspaceDayDate(cityName,endDay),1)):'',
    rental_user_selected:userSelected,rental_contiguous:contiguous,
    derived_by:'workspace_rental_plan'
  };
}
function isRentalTransportNeed(item){
  if(item?.need_type!=='transport_arrangement') return false;
  return rentalTransportTextMatches(`${item?.entity_name||''} ${item?.source_activity||''} ${item?.source_route||''} ${item?.transport||''} ${item?.user_message||''}`);
}
function contextDayOrder(item){
  if(item?.scope_label) return -1;
  const n=Number(contextPresentationForNeed(item,city).day);
  return Number.isFinite(n) && n>0 ? n : Number.MAX_SAFE_INTEGER;
}
function sortContextItems(items=[]){
  return [...items].sort((a,b)=>{
    const dayDiff=contextDayOrder(a)-contextDayOrder(b);
    if(dayDiff) return dayDiff;
    return String(a?.entity_name||a?.source_activity||'').localeCompare(String(b?.entity_name||b?.source_activity||''),lang==='es'?'es':'en',{sensitivity:'base'});
  });
}
function workspaceRowsForCity(cityName){
  const rows=[];
  const byDay=data?.itineraries?.[cityName]?.byDay||{};
  Object.keys(byDay).map(Number).filter(Number.isFinite).sort((a,b)=>a-b).forEach(dayNumber=>{
    (Array.isArray(byDay[dayNumber])?byDay[dayNumber]:[]).forEach((row,index)=>rows.push({day:dayNumber,index,row}));
  });
  return rows;
}
function originalNoteForNeed(item,cityName){
  const source=normalizeWorkspaceEntity(String(item?.source_activity||'').replace(/^rev:\s*/i,''));
  const dayNumber=Number(contextPresentationForNeed(item,cityName).day);
  if(!source||!Number.isFinite(dayNumber)||dayNumber<1)return '';
  const matches=workspaceRowsForCity(cityName).filter(({day,row})=>
    day===dayNumber&&normalizeWorkspaceEntity(String(row?.activity||'').replace(/^rev:\s*/i,''))===source);
  // A combined or destination-wide Context item may represent several rows.
  // Only expose an original note when one activity is unambiguously identified.
  return matches.length===1?pdfActivityNote(matches[0].row):'';
}
function contextualNeedBelongsToCitySlice(item,cityName){
  if(item?.need_type==='intercity_transport'||item?.need_type==='transport_arrangement') return true;
  const facts=workspaceRowsForCity(cityName);
  if(!facts.length)return false;
  const target=normalizeWorkspaceEntity(`${item?.entity_name||''} ${item?.source_activity||''}`);
  if(!target)return false;
  return facts.some(({row})=>{
    const rowText=normalizeWorkspaceEntity(`${row?.activity||''} ${row?.to||''} ${row?.commerce_context?.canonical_place||''}`);
    if(!rowText)return false;
    const entity=normalizeWorkspaceEntity(item?.entity_name||'');
    const source=normalizeWorkspaceEntity(item?.source_activity||'');
    return (entity&&rowText.includes(entity))||(source&&rowText.includes(source))||(target.length>8&&rowText.includes(target));
  });
}
function workspaceRowsMatchingNeed(item,cityName){
  const entity=normalizeWorkspaceEntity(item?.entity_name||'');
  const source=normalizeWorkspaceEntity(String(item?.source_activity||'').replace(/^rev:\s*/i,''));
  const facts=workspaceRowsForCity(cityName);
  // Source activity is the binding authority. Do not borrow admission evidence
  // from another monument reached by a fuzzy name/destination match.
  if(source){
    const exact=facts.filter(({row})=>normalizeWorkspaceEntity(String(row?.activity||'').replace(/^rev:\s*/i,''))===source);
    if(exact.length)return exact;
  }
  return facts.filter(({row})=>{
    const canonical=normalizeWorkspaceEntity(row?.commerce_context?.canonical_place||'');
    const activity=normalizeWorkspaceEntity(String(row?.activity||'').replace(/^rev:\s*/i,''));
    return entity&&sameWorkspaceEntity(entity,canonical||activity);
  });
}
function contextPresentationForNeed(item,cityName){
  const availableDays=days(cityName),cityBase=base(cityName);
  const matchingDays=[...new Set(workspaceRowsMatchingNeed(item,cityName).map(match=>Number(match.day)).filter(Number.isFinite))];
  const explicitDate=parseDate(item?.travel_date||'');
  let localDay=matchingDays.length===1?matchingDays[0]:null;
  if(localDay==null&&explicitDate&&cityBase){
    const inferred=Math.round((explicitDate-cityBase)/86400000)+1;
    if(availableDays.includes(inferred))localDay=inferred;
  }
  const supplied=Number(item?.day);
  if(localDay==null&&availableDays.includes(supplied))localDay=supplied;
  // When the need binds to one physical itinerary row, the workspace-local day
  // is the display authority. Server needs may carry a global trip day/date.
  const date=localDay!=null?dayDate(cityName,localDay):(explicitDate?fmt(explicitDate):'');
  return {day:localDay??(Number.isFinite(supplied)&&supplied>0?supplied:''),date};
}
function admissionEvidenceFromText(value=''){
  const text=normalizeWorkspaceEntity(value);
  if(!text)return {positive:false,negative:false};
  // V162 · explicit contradiction wins. Keep the expressions broad enough for
  // natural itinerary prose ("no se presupone una parada concreta ni una reserva")
  // without turning generic words such as "confirmar" into admission evidence.
  const negative=/\b(acceso libre|entrada gratuita|entrada libre|free admission|free entry|admission is free|entry is free|no admission (?:is )?required|no entry (?:ticket|fee) (?:is )?(?:needed|required)|(?:tickets?|admission|entry tickets?) (?:is |are )?not (?:needed|required)|does not require (?:an? )?(?:ticket|admission)|no ticket|sin entrada|no requiere entrada|no necesita entrada|sin necesidad de entrada)\b|\bno se presupone\b.{0,90}\b(parada|reserva|reservacion|entrada|ticket|booking)\b|\b(no requiere|no necesita|sin necesidad de)\b.{0,45}\b(reserva|reservacion|ticket|entrada|booking)\b/i.test(text);
  const positive=/\b(entrada|ticket|billete|boleto|admission|acceso)\b.{0,65}\b(de pago|pago|necesari|required|obligatori|requiere|requerid|reserva|reserv|anticipad|confirm|verific)\b|\b(requiere|requires?|necesita|necesaria|necesario|es necesaria|es necesario|debe comprar|hay que comprar)\b.{0,45}\b(entrada|ticket|billete|boleto|admission|acceso)\b|\b(entrada|ticket|boleto|admission)\s+(?:es\s+)?(?:necesaria|necesario|obligatoria|obligatorio|required)\b/i.test(text);
  return {positive,negative};
}
function rowHasAdmissionEvidence(row){
  if(globalThis.itbmoAdmission.blocksSiteAdmission(row))return false;
  const cc=row?.commerce_context||{};
  const semantic=String(cc?.semantic_type||'').toUpperCase();
  const ticket=String(cc?.ticket_need||'').toLowerCase();
  const evidence=admissionEvidenceFromText(`${row?.activity||''} ${cc?.canonical_place||''} ${row?.notes||''}`);
  if(cc.commercial_eligible===false||evidence.negative)return false;
  if(semantic==='FREE_SIGHT'&&!['required','recommended'].includes(ticket))return false;
  if(/\b(exterior|outside|photo stop|parada fotografica|fachada)\b/.test(normalizeWorkspaceEntity(row?.activity||'')))return false;
  const infrastructureText=normalizeWorkspaceEntity(`${row?.activity||''} ${cc?.canonical_place||''} ${row?.from||''} ${row?.to||''}`);
  const transportText=normalizeWorkspaceEntity(row?.transport||'');
  const accessToTransport=/\b(acceso|access|llegada|arrival|salida|departure|traslado|transfer)\b/.test(infrastructureText)&&/\b(tren|train|rail|metro|subway|bus|autobus|taxi|aeropuerto|airport|estacion|station|terminal)\b/.test(`${infrastructureText} ${transportText}`);
  if(accessToTransport)return false;
  // Hard exclusions cannot be overridden by incidental reservation language.
  // Only a specific required/recommended access decision can repair FREE_SIGHT.
  if(['RESTAURANT','NONE'].includes(semantic))return false;
  // V163 Required Admission Recovery: explicit itinerary evidence may repair a
  // stale LOGISTICS/TRANSPORT semantic label, but only when the row itself is
  // attraction-like rather than a movement/access instruction.
  const rowText=normalizeWorkspaceEntity(`${row?.activity||''} ${cc?.canonical_place||''} ${row?.to||''}`);
  const movementOnly=/^(traslado|transfer|tren|train|bus|vuelo|flight|ferry|taxi|conduccion|drive|salida|departure|llegada|arrival|acceso ferroviario|railway access)\b/i.test(rowText);
  if(['LOGISTICS','TRANSPORT'].includes(semantic)&&(!evidence.positive||movementOnly))return false;
  if(evidence.positive)return true;
  // V164: ticket_need is the row's specific access decision and is more precise
  // than a broad FREE_SIGHT semantic label. A required/recommended ticket can
  // therefore repair that classifier conflict unless explicit negative prose or
  // a hard non-attraction/movement guard above has already rejected the row.
  if(['required','recommended'].includes(ticket))return true;
  if(semantic==='FREE_SIGHT')return false;
  return semantic==='ATTRACTION_TICKET'&&['optional','unknown'].includes(ticket);
}
function contextualCommerceNeedIsSane(item,cityName){
  if(!['ticket_required','reservation_recommended','guided_tour_optional'].includes(item?.need_type))return true;
  const text=normalizeWorkspaceEntity(`${item?.entity_name||''} ${item?.source_activity||''} ${item?.user_message||''}`);
  // Generic commerce guardrails: infrastructure/access points, transit scenery,
  // meals and accommodation are not attractions simply because Context emitted
  // reservation language. This is intentionally destination-agnostic.
  if(/\b(acceso ferroviario|railway access|punto ferroviario|railway point|plataforma ferroviaria|rail platform|estacionamiento|parking|terminal|aeropuerto|airport|hotel|alojamiento|accommodation)\b/i.test(text))return false;
  if(/\b(paisaje agricola|agricultural landscape|corredor paisajistico|scenic corridor)\b/i.test(text)&&item?.need_type!=='guided_tour_optional')return false;
  const matches=workspaceRowsMatchingNeed(item,cityName);
  if(item?.need_type==='ticket_required'||item?.need_type==='reservation_recommended'){
    // Admission cards must bind to itinerary evidence. A generated message
    // cannot justify its own commercial eligibility.
    if(!matches.length){
      return false; // Generated card copy is not independent itinerary evidence.
    }
    return matches.some(({row})=>rowHasAdmissionEvidence(row));
  }
  if(!matches.length)return true; // non-admission server intelligence may remain destination-wide.

  // Guided experiences may attach to real sights, but never to rows whose only
  // semantic purpose is logistics/transport.
  return matches.some(({row})=>row?.commerce_context?.booked_tour!==true&&!globalThis.itbmoAdmission.blocksStandaloneTour(row,item,cityName)&&
    !['LOGISTICS','TRANSPORT','RESTAURANT','NONE'].includes(String(row?.commerce_context?.semantic_type||'').toUpperCase()));
}
function regionalTourAlternativeForCity(cityName,existingNeeds=[]){
  const existing=(Array.isArray(existingNeeds)?existingNeeds:[]).filter(x=>x?.need_type==='guided_tour_optional');
  const byDay=new Map();
  workspaceRowsForCity(cityName).forEach(({day,index,row})=>{
    const mobilityEvidence=normalizeWorkspaceEntity(`${row?.transport||''} ${row?.notes||''}`);
    const guidedMobility=/\b(traslado guiado|guided transfer|tour organizado|organized tour|excursion organizada|organized excursion|guided transport|vehiculo privado o traslado guiado|private vehicle or guided transfer)\b/i.test(mobilityEvidence);
    const cc=row?.commerce_context||{};
    const semantic=String(cc?.semantic_type||'').toUpperCase();
    if(!byDay.has(day))byDay.set(day,{guidedMobility:false,anchors:[]});
    const bucket=byDay.get(day);
    if(guidedMobility)bucket.guidedMobility=true;
    if(rowHasAdmissionEvidence(row)){
      const name=String(cc?.canonical_place||row?.to||row?.activity||'').trim();
      if(name&&!bucket.anchors.some(x=>sameWorkspaceEntity(x,name)))bucket.anchors.push(name);
    }
  });
  const candidates=[];
  for(const [day,bucket] of byDay){
    if(!bucket.guidedMobility||bucket.anchors.length<2)continue;
    const anchors=bucket.anchors.slice(0,3);
    if(existing.some(x=>anchors.some(a=>sameWorkspaceEntity(x?.entity_name||'',a))&&/excursion|tour|circuit/i.test(normalizeWorkspaceEntity(x?.entity_name||''))))continue;
    const label=lang==='es'?`Excursión organizada: ${anchors.join(' + ')}`:`Organized day tour: ${anchors.join(' + ')}`;
    candidates.push({id:`workspace-regional-tour:${day}`,category:'tours',city:cityName,day,entity_name:label,entity_type:'experience',need_type:'guided_tour_optional',confidence:'high',user_message:t.organizedVisit??(lang==='es'?`Tu itinerario ya conecta ${anchors.join(', ')} mediante vehículo privado o traslado guiado. Compara una excursión organizada como forma alternativa de ejecutar esta jornada, sin cambiar las visitas previstas.`:`Your itinerary already connects ${anchors.join(', ')} using private or guided transport. Compare an organized day tour as an alternative way to execute this day without changing the planned visits.`),source_activity:label,source_route:'',derived_by:'regional_execution_alternative'});
  }
  return candidates;
}

function localTicketNeedsForCity(cityName,existing=[]){
  const existingKeys=new Set((existing||[]).filter(x=>x?.need_type==='ticket_required'||x?.need_type==='reservation_recommended').map(x=>normalizeWorkspaceEntity(x?.entity_name||x?.source_activity||'')));
  const out=[];
  workspaceRowsForCity(cityName).forEach(({day,index,row})=>{
    if(!rowHasAdmissionEvidence(row))return;
    const cc=row?.commerce_context||{};
    const semantic=String(cc?.semantic_type||'').toUpperCase();
    const ticket=String(cc?.ticket_need||'').toLowerCase();
    const notes=String(row?.notes||'');
    const activity=String(row?.activity||'').replace(/^rev:\s*/i,'').trim();
    const canonical=String(cc?.canonical_place||row?.to||activity).trim();
    const key=normalizeWorkspaceEntity(canonical);
    if(!key||existingKeys.has(key))return;
    const evidence=admissionEvidenceFromText(`${activity} ${canonical} ${notes}`);
    // Deterministic contradiction guard: explicit free/no-reservation prose wins
    // over model metadata. Logistics/restaurants remain hard exclusions.
    if(cc.commercial_eligible===false||evidence.negative)return;
    if(['RESTAURANT','NONE'].includes(semantic))return;
    const activityKey=normalizeWorkspaceEntity(activity);
    const movementOnly=/^(traslado|transfer|tren|train|bus|vuelo|flight|ferry|taxi|conduccion|drive|salida|departure|llegada|arrival|acceso ferroviario|railway access)\b/i.test(normalizeWorkspaceEntity(`${activity} ${canonical}`));
    // V163: explicit paid/required admission prose outranks a stale
    // LOGISTICS/TRANSPORT classifier, except for genuine movement rows.
    const transportAccess=/\b(acceso|access|llegada|arrival|salida|departure|traslado|transfer)\b/.test(activityKey)&&/\b(tren|train|rail|metro|subway|bus|autobus|taxi|aeropuerto|airport|estacion|station|terminal)\b/.test(normalizeWorkspaceEntity(`${activity} ${canonical} ${row?.from||''} ${row?.to||''} ${row?.transport||''}`));
    if(movementOnly||transportAccess)return;
    if(['LOGISTICS','TRANSPORT'].includes(semantic)&&!evidence.positive)return;
    if(/\b(desayuno|almuerzo|comida|cena|breakfast|lunch|dinner|brunch|restaurante|restaurant|brasserie|trattoria|cafe|alojamiento|hotel|check in|check out)\b/i.test(activityKey))return;
    // V164 Required Recall: a specific required/recommended ticket_need may
    // recover an attraction even when the broad semantic_type was stale. Hard
    // exclusions, movement rows and explicit free/no-ticket prose were already
    // rejected above, so this does not turn logistics into admission products.
    const explicitRequired=ticket==='required';
    const explicitRecommended=ticket==='recommended'||(semantic==='ATTRACTION_TICKET'&&['optional','unknown'].includes(ticket));
    // Strong itinerary prose may repair a FREE_SIGHT/unknown classifier miss.
    // This is what protects required-ticket recall without making the LLM the
    // authority for commercial eligibility.
    const noteRequired=evidence.positive&&/\b(necesari|required|obligatori|requiere|requires?|de pago|pago)\b/i.test(normalizeWorkspaceEntity(notes));
    const noteRecommended=evidence.positive&&!noteRequired;
    if(!explicitRequired&&!explicitRecommended&&!noteRequired&&!noteRecommended)return;
    const needType=(explicitRequired||noteRequired)?'ticket_required':'reservation_recommended';
    out.push({id:`workspace-ticket:${day}:${index+1}`,category:'tickets',city:cityName,day,entity_name:canonical,entity_type:'attraction',need_type:needType,confidence:(explicitRequired||noteRequired)?'high':'medium',user_message:t[needType==='ticket_required'?'admissionNeeded':'admissionRecommended']??(lang==='es'?(needType==='ticket_required'?`Necesitas resolver la entrada para ${canonical} antes de esta visita.`:`Conviene revisar y reservar con antelación el acceso a ${canonical}.`):(needType==='ticket_required'?`Plan the admission for ${canonical} before this visit.`:`It is worth checking and booking ${canonical} in advance.`)),source_activity:activity,source_route:[row?.from,row?.to].filter(Boolean).join(' → '),transport:String(row?.transport||'').trim(),derived_by:'commerce_context'});
    existingKeys.add(key);
  });
  return out;
}

function transportNeedOrigin(item){
  const parsed=parseResolvedRouteSource(item?.source_route||'');
  const parentOrigin=String(parsed?.parent?.origin||'').trim();
  if(parentOrigin)return parentOrigin;
  const direct=String(item?.origin||'').trim();
  if(direct)return direct;
  const text=String(item?.entity_name||item?.source_activity||item?.source_route||'');
  const m=text.match(/^\s*([^→]+?)\s*→/);
  return m?String(m[1]||'').trim():'';
}
function transportNeedBelongsToOriginWorkspace(item,cityName){
  if(item?.need_type!=='intercity_transport'&&item?.need_type!=='transport_arrangement')return true;
  if(isRentalTransportNeed(item))return true;
  const origin=transportNeedOrigin(item);
  const ids=globalThis.ITBMOWorkspaceIdentity,scope=ids.parseLabel(cityName);
  if(item?.origin_workspace)return ids.sameLabel(item.origin_workspace,cityName);
  if(!scope.scoped)return !origin||ids.sameLabel(origin,cityName);
  if(!scope.countryCode)return false;
  return ids.sameLabel(item?.city,cityName)&&(!origin||ids.normalize(origin)===ids.normalize(scope.place)||ids.sameLabel(origin,cityName));
}

// V176: read-only coverage audit. This deliberately does not synthesize
// tickets from another planning unit or mutate itinerary/context state.
// Enable with sessionStorage.setItem('itbmo_context_audit','1') and reload.
function auditContextCoverageForCity(cityName,serverNeeds=[],visibleNeeds=[]){
  try{
    if(sessionStorage.getItem('itbmo_context_audit')!=='1')return;
    const cityKey=normalizeWorkspaceEntity(cityName);
    const itinerary=data?.itineraries||{};
    const local=workspaceRowsForCity(cityName);
    const visible=(Array.isArray(visibleNeeds)?visibleNeeds:[]).filter(n=>['ticket_required','reservation_recommended'].includes(n?.need_type));
    const record=(sourceCity,day,index,row)=>{
      const cc=row?.commerce_context||{};
      const activity=String(row?.activity||'').replace(/^rev:\s*/i,'').trim();
      const canonical=String(cc?.canonical_place||row?.to||activity).trim();
      const physical=String(row?.physical_location||cc?.physical_destination||'').trim();
      const note=String(row?.notes||'');
      const evidence=admissionEvidenceFromText(`${activity} ${canonical} ${note}`);
      const semantic=String(cc?.semantic_type||'').toUpperCase();
      const ticket=String(cc?.ticket_need||'').toLowerCase();
      const positive=rowHasAdmissionEvidence(row);
      const matching=visible.filter(n=>sameWorkspaceEntity(n?.entity_name||n?.source_activity,canonical));
      return {sourceCity,day,index:index+1,activity,canonical,physical,semantic,ticket,explicitAdmission:evidence.positive,explicitExclusion:evidence.negative,admissionEligible:positive,shown:matching.length>0,matchedCards:matching.map(n=>n.entity_name)};
    };
    const localRecords=local.map(({day,index,row})=>record(cityName,day,index,row));
    const external=[];
    for(const [sourceCity,unit] of Object.entries(itinerary)){
      if(normalizeWorkspaceEntity(sourceCity)===cityKey)continue;
      for(const [day,rows] of Object.entries(unit?.byDay||{})){
        if(!Array.isArray(rows))continue;
        rows.forEach((row,index)=>{
          if(!row||typeof row!=='object')return;
          const cc=row.commerce_context||{};
          const base=String(cc?.base_city||cc?.planning_base||cc?.parent_city||row?.base_city||'');
          if(normalizeWorkspaceEntity(base)===cityKey)external.push(record(sourceCity,Number(day),index,row));
        });
      }
    }
    const omissions=localRecords.filter(r=>r.admissionEligible&&!r.shown);
    const server=(Array.isArray(serverNeeds)?serverNeeds:[]).map(n=>({entity:n?.entity_name,source:n?.source_activity,day:n?.day,type:n?.need_type,passedCitySlice:contextualNeedBelongsToCitySlice(n,cityName),passedSanity:contextualCommerceNeedIsSane(n,cityName)}));
    console.groupCollapsed(`[ITBMO V176 CONTEXT AUDIT] ${cityName} · ${localRecords.length} rows · ${omissions.length} potential missing admissions`);
    console.table(localRecords);
    if(omissions.length){console.warn('Admission evidence without visible card');console.table(omissions);}
    if(external.length){console.warn('Rows explicitly owned by this base city in another physical unit');console.table(external);}
    console.table(server);
    console.groupEnd();
  }catch(error){console.warn('[ITBMO V176 CONTEXT AUDIT] unavailable',String(error?.message||error));}
}

// V260: provider-neutral *card admission* only. Do not change affiliate URL
// generation, /api/partners, or ticket/tour needs. Fail open when geography
// is ambiguous, preserving real intercity and regional journeys.
function v260RoutineLocalMobility(item,origin,destination){
  if(!v208TransportNeed(item))return false;
  const source=String(item?.derived_by||'');
  if(['journey_story','journey_start','journey_return','trip_sequence'].includes(source))return false;
  const a=normalizeWorkspaceEntity(origin),b=normalizeWorkspaceEntity(destination);
  if(!a||!b)return false;
  const context=normalizeWorkspaceEntity(`${item?.source_activity||''} ${item?.source_summary||''} ${item?.transport||''}`);
  // A bus/train mention alone does not make an urban ride commercial.
  const regional=/\b(intercity|interurbano|regional|interregional|entre ciudades|between cities|long distance|larga distancia|day trip|excursion|excursion|ferry|ferri|barco|boat|high speed|alta velocidad|shinkansen|limited express|express interurbano)\b/;
  if(regional.test(context))return false;
  const accommodation=/\b(alojamiento|hospedaje|hotel|hostal|hostel|lodging|accommodation|guesthouse|ryokan|base de alojamiento|base of accommodation)\b/;
  if(accommodation.test(a)||accommodation.test(b))return true;
  // Same physical workspace: identify known urban stops from the actual rows.
  // Do not assume that an unknown endpoint is local (important for day trips).
  const cityName=String(item?.city||'');
  const unit=data?.itineraries?.[cityName];
  if(!unit)return false;
  const cityKey=normalizeWorkspaceEntity(cityName);
  if(a===cityKey||b===cityKey)return false;
  const localStops=new Set();
  Object.values(unit.byDay||{}).forEach(rows=>{
    if(!Array.isArray(rows))return;
    rows.forEach(row=>{
      if(!row||typeof row!=='object')return;
      const activity=normalizeWorkspaceEntity(row.activity||'');
      const semantic=String(row?.commerce_context?.semantic_type||'').toUpperCase();
      // A transport row is evidence of movement, not of a local attraction.
      if(semantic==='TRANSPORT'||/^(traslado|transfer)\b/.test(activity))return;
      for(const endpoint of [row.from,row.to]){
        const place=normalizeWorkspaceEntity(endpoint);
        if(place&&place!==cityKey)localStops.add(place);
      }
    });
  });
  return localStops.has(a)&&localStops.has(b);
}

// V235: A single, provider-neutral admission rule for commercial mobility cards.
// The itinerary remains authoritative and untouched; only the Workspace commerce
// layer is filtered. Station access, local hops and walking never become offers.
function v235CommercialMobilityNeed(item){
  if(!v208TransportNeed(item))return true;
  const rental=isRentalTransportNeed(item);
  const resolved=parseResolvedRouteSource(item?.source_route||'');
  const routeText=String(item?.source_route||'');
  const directOrigin=String(item?.origin||'').trim();
  const directDestination=String(item?.destination||'').trim();
  const arrow=routeText.match(/^\s*([^→\n]+?)\s*→\s*([^→\n]+?)\s*$/);
  const origin=directOrigin||String(resolved?.parent?.origin||arrow?.[1]||'').trim();
  const destination=directDestination||String(resolved?.parent?.destination||arrow?.[2]||'').trim();
  // V261: exclude confirmed routine local movement before creating commercial cards.
  if(!rental&&v260RoutineLocalMobility(item,origin,destination))return false;
  // A rental decision has no endpoints; a rental station-access hop is local.
  if(rental)return !origin&&!destination || v236CommercialRoutePair(origin,destination);
  if(!origin||!destination||!v236CommercialRoutePair(origin,destination))return false;
  const a=normalizeWorkspaceEntity(origin),b=normalizeWorkspaceEntity(destination);
  const localNode=/\b(station|stazione|estacion|estacao|gare|bahnhof|hbf|termini|sants|atocha|terminal|airport|aeropuerto|aeroport|aerodrome|aerodromo|hotel|hostal|lodging|alojamiento|downtown|city center|centro|centre|puerto|port|metro|subway)\b/;
  // An explicit commercial resolved leg may name stations at both ends. Keep
  // that parent intercity journey, but never expose an individual access leg.
  if(v236LocalAccessPair(origin,destination))return false;
  // Named intercity station pairs remain eligible; locality is decided above.
  const mode=normalizeWorkspaceEntity(`${item?.transport||''} ${item?.source_summary||''}`);
  const localMode=/\b(walking|walk|caminar|caminata|a pie|on foot|metro|subway|taxi local|local taxi|uber urbano|urban taxi)\b/;
  const intercityMode=/\b(tren|train|rail|autobus|bus interurbano|intercity bus|coach|ferry|ferri|barco|boat)\b/;
  if(localMode.test(mode)&&!intercityMode.test(mode))return false;
  // Explicit itinerary boundaries are always useful candidates; availability
  // and affiliate links remain subject to independent provider verification.
  const boundary=new Set(['journey_story','journey_start','journey_return','trip_sequence']);
  if(boundary.has(item?.derived_by))return true;
  // An itinerary transfer is admitted only with evidence of a substantial
  // transport decision, not merely a generic 'transfer' or local car hop.
  const context=normalizeWorkspaceEntity(`${item?.source_activity||''} ${item?.transport||''} ${item?.user_message||''}`);
  const meaningful=/\b(intercity|interurbano|regional|entre ciudades|between cities|excursion|excursion de dia|day trip|tren|train|ferrocarril|rail|autobus|bus|ferry|ferri|barco|boat|carretera|road trip|vehiculo alquilado|rental car|coche alquilado|auto alquilado)\b/;
  if(resolved){
    return (resolved.legs||[]).some(leg=>{
      const x=String(leg?.commercial_origin||leg?.origin||'');
      const y=String(leg?.commercial_destination||leg?.destination||'');
      return v236CommercialRoutePair(x,y) &&
        (leg?.commerce_eligible===true||meaningful.test(context)||meaningful.test(normalizeWorkspaceEntity(leg?.mode||'')));
    });
  }
  return meaningful.test(context);
}
function v235FilterMobilityNeeds(needs=[]){
  return needs.filter(v235CommercialMobilityNeed);
}

function needBelongsToBookedTour(item,cityName){
  if(!['ticket_required','reservation_recommended','guided_tour_optional','intercity_transport','transport_arrangement'].includes(item?.need_type))return false;
  const matches=workspaceRowsMatchingNeed(item,cityName);
  if(matches.length&&matches.every(({row})=>row?.commerce_context?.booked_tour===true))return true;
  // Suppress even unnamed server suggestions scoped to a day occupied by a
  // booked excursion, but preserve destination-wide and independent route needs.
  if(!item?.travel_date&&!item?.day)return false;
  const localDay=Number(contextPresentationForNeed(item,cityName).day);
  const dayRows=workspaceRowsForCity(cityName).filter(x=>Number(x.day)===localDay);
  return dayRows.length>0&&dayRows.every(({row})=>row?.commerce_context?.booked_tour===true);
}
function workspaceRouteBelongs(route,cityName){
  const ids=globalThis.ITBMOWorkspaceIdentity;
  return ids.sameLabel(route.origin_workspace||route.origin,cityName)||
    (route.derived_by==='journey_start'&&ids.sameLabel(route.destination_workspace||route.destination,cityName));
}
function contextualNeedsForCity(cityName,needs){
  if(journeyTransitOnly(cityName))return v235FilterMobilityNeeds(dedupeContextualNeeds(tripRoutes().filter(route=>
    workspaceRouteBelongs(route,cityName))));
  // Server context for a main planning unit can contain rows that physically
  // belong to a subdestination. Keep only needs that belong to this physical
  // workspace slice; transport is re-derived from the authoritative route.
  const source=(Array.isArray(needs)?needs:[]).filter(item=>contextualNeedBelongsToCitySlice(item,cityName)).filter(item=>transportNeedBelongsToOriginWorkspace(item,cityName)).filter(item=>!needBelongsToBookedTour(item,cityName)).filter(item=>contextualCommerceNeedIsSane(item,cityName)).filter(item=>{
    const text=normalizeWorkspaceEntity(`${item?.entity_name||''} ${item?.source_activity||''}`);
    if(/\b(hotel|alojamiento|accommodation|check in|check out|desayuno|almuerzo|cena|breakfast|lunch|dinner|airport|aeropuerto|station|estacion|terminal)\b/i.test(text) && ['ticket_required','reservation_recommended','guided_tour_optional'].includes(item?.need_type))return false;
    // City Tour is transversal: Context may discover one on a particular day,
    // but Workspace renders exactly one destination-wide card above daily tours.
    if(item?.need_type!=='guided_tour_optional')return true;
    const name=normalizeWorkspaceEntity(item?.entity_name||item?.source_activity||'');
    return !/\b(city tour|tour panoramico|highlights tour|tour de la ciudad|tour de ciudad)\b/i.test(name);
  });
  const derivedRoutes=tripRoutes().filter(route=>
    workspaceRouteBelongs(route,cityName));
  const normalizeRoute=value=>String(value||'').toLowerCase().replace(/\s+/g,' ').trim();
  const routeKeys=new Set(derivedRoutes.map(route=>normalizeRoute(route.source_route)));
  const authoritativeRoutes=new Map();
  derivedRoutes.forEach(route=>{const key=v208JourneyRoute(route);if(!key)return;const set=authoritativeRoutes.get(key)||new Set();const date=v208JourneyDate(route);if(date)set.add(date);authoritativeRoutes.set(key,set);});
  const coveredByItinerary=item=>{
    const key=v208JourneyRoute(item),dates=authoritativeRoutes.get(key);
    if(!key||!dates?.size)return false;
    const date=v208JourneyDate(item);
    return date?dates.has(date):dates.size===1;
  };
  const rentalPlan=rentalPlanForCity(cityName);
  const withoutDuplicateTopLevelRoutes=source.filter(item=>{
    if(rentalPlan && isRentalTransportNeed(item)) return false;
    if(item?.need_type!=='intercity_transport' && item?.need_type!=='transport_arrangement') return true;
    return !coveredByItinerary(item) && !routeKeys.has(normalizeRoute(item?.source_route||item?.entity_name));
  });
  const merged=[...withoutDuplicateTopLevelRoutes,...derivedRoutes,...(rentalPlan?[rentalPlan]:[])];
  // V268: a continuous rental is one purchase decision, not one purchase per drive.
  // Preserve rail/ferry/bus and distinct modes; itinerary rows themselves remain intact.
  const coveredRentalDays=new Set(rentalPlan?.rental_user_selected ? (rentalPlan.rental_scope_days||[]).map(Number) : []);
  const isCoveredCarLeg=item=>{
    if(!coveredRentalDays.has(Number(item?.day)))return false;
    const mode=normalizeWorkspaceEntity(item?.transport||'');
    if(/\b(tren|train|rail|bus|autobus|ferry|ferri|barco|boat|avion|flight|plane|taxi|shuttle|tour guiado|guided tour)\b/.test(mode))return false;
    return rentalTransportTextMatches(mode)||/\b(coche|carro|auto|car|vehiculo|vehicle|conduccion|driving)\b/.test(mode);
  };
  // Apply coverage to server and route-derived mobility, not just later extractors.
  for(let i=merged.length-1;i>=0;i--){
    if(merged[i]!==rentalPlan && v208TransportNeed(merged[i]) && isCoveredCarLeg(merged[i]))merged.splice(i,1);
  }
  merged.push(...v187ProviderMobilityNeeds(cityName,merged).filter(item=>!isCoveredCarLeg(item)));
  merged.push(...v192ExcursionMobilityNeeds(cityName,merged).filter(item=>!isCoveredCarLeg(item)));
  // Ticket/access needs are first-class deterministic data. V3 emits
  // commerce_context on each row; use it directly so subdestination cards do
  // not depend on the parent planning-unit classifier.
  merged.push(...localTicketNeedsForCity(cityName,merged));
  // Offer one destination-wide overview for every real physical tourist
  // destination, independently of whether a city-tour row appears literally.
  const overviewTour=cityOverviewTourForCity(cityName,merged);
  if(overviewTour)merged.unshift(overviewTour);
  // Tours/experiences are a first-class contextual layer. Server intelligence
  // can enrich them, but the section must never depend on a server classifier
  // returning a tour category: derive defensible alternatives from the actual
  // itinerary and deduplicate against server needs.
  const derivedTours=tourAlternativesForCity(cityName,merged);
  if(derivedTours.length) merged.push(...derivedTours);
  // A regional day already written as private vehicle OR guided transfer is a
  // legitimate execution decision. Offer one organized-day alternative built
  // only from the itinerary's own paid anchors; never invent destinations.
  const regionalTours=regionalTourAlternativeForCity(cityName,merged);
  if(regionalTours.length) merged.push(...regionalTours);
  let finalNeeds=v235FilterMobilityNeeds(dedupeContextualNeeds(v215ReconcileMobilityDays(cityName,merged)));
  // Deterministic product rule: every real tourist destination gets exactly one
  // destination-wide City Tour option. Never depend on the LLM classifier for it.
  const hasOverview=finalNeeds.some(isCityOverviewTour);
  if(!hasOverview){
    const forced=cityOverviewTourForCity(cityName,[]);
    if(forced) finalNeeds=[forced,...finalNeeds];
  }
  auditContextCoverageForCity(cityName,needs,finalNeeds);
  // Opt-in local diagnosis; no itinerary text, account IDs or tokens logged.
  // In browser console: sessionStorage.setItem('itbmo_context_debug','1'); reload.
  if(sessionStorage.getItem('itbmo_context_debug')==='1'){
    console.table(finalNeeds.filter(x=>x.category==='transport').map(x=>({day:x.day||'',route:x.source_route||'',source:x.derived_by||'server',type:x.need_type})));
    console.info('[ITBMO V195 CONTEXT]',{city:cityName,serverNeeds:Array.isArray(needs)?needs.length:0,derivedMobility:v192ExcursionMobilityNeeds(cityName,[]).length,finalMobility:finalNeeds.filter(x=>x.category==='transport').length});
  }
  return finalNeeds;
}

function contextLabel(item){
  if(item?.need_type==='ticket_required') return t.required;
  if(item?.need_type==='reservation_recommended') return t.recommended;
  if(item?.need_type==='guided_tour_optional') return t.optional;
  if(item?.need_type==='intercity_transport' || item?.need_type==='transport_arrangement') return t.journey;
  return '';
}

function v210TransportLabel(value){
  const raw=String(value||'').trim();
  const modes={plane:['Avión','Plane'],train:['Tren','Train'],bus:['Autobús','Bus'],car:['Automóvil','Car'],ferry:['Ferry','Ferry'],transfer:['Traslado','Transfer'],other:['Otro','Other']};
  const mode=modes[raw.toLowerCase()];
  return mode?workspaceLabel(raw.toLowerCase(),...mode):raw;
}
function sectionSort(items=[],sectionType=''){
  const ordered=[...items];
  const priority=item=>{
    if(sectionType==='tickets') return item?.need_type==='ticket_required'?0:1;
    if(sectionType==='tours'){
      if(item?.derived_by==='physical_destination_overview')return -100;
      return item?.derived_by==='itinerary_tour_alternative'?1:0;
    }
    return 0;
  };
  return ordered.sort((a,b)=>{
    const p=priority(a)-priority(b);
    if(p)return p;
    const dayDiff=contextDayOrder(a)-contextDayOrder(b);
    if(dayDiff)return dayDiff;
    return String(a?.entity_name||a?.source_activity||'').localeCompare(String(b?.entity_name||b?.source_activity||''),lang==='es'?'es':'en',{sensitivity:'base'});
  });
}
function isMandatoryItineraryTour(item){
  if(item?.need_type!=='guided_tour_optional')return false;
  const derived=String(item?.derived_by||'');
  // Context-authored tours without a Workspace derivation originate in the itinerary
  // and must never be hidden. Destination overview is also intentionally visible.
  return !derived || derived==='physical_destination_overview';
}
function initialSectionLimit(items=[],sectionType=''){
  if(sectionType==='tickets') return items.length; // Required/recommended access stays exhaustive.
  if(sectionType==='tours'){
    const mandatory=items.filter(isMandatoryItineraryTour).length;
    return Math.min(items.length,Math.max(4,mandatory));
  }
  if(sectionType==='transport') return Math.min(items.length,3);
  return items.length;
}
function parseResolvedRouteSource(value=''){
  const text=String(value||'');if(!text.startsWith('ITBMO_ROUTE_V1|'))return null;
  try{const parsed=JSON.parse(decodeURIComponent(text.slice('ITBMO_ROUTE_V1|'.length)));return parsed&&Array.isArray(parsed.legs)?globalThis.ITBMOWorkspaceIdentity.scopeRoute(parsed):null}catch(_){return null}
}

function mobilityLegNote(note=''){
  const raw=String(note||'').trim();
  if(lang!=='es') return raw || 'Schedules may change. Check current times and availability before booking.';
  const looksEnglish=/\b(train|bus|flight|schedules?|check|confirm|connection|airport|station|book|booking|available|availability|times?)\b/i.test(raw);
  const verification='Verifica horarios actualizados, disponibilidad y condiciones antes de reservar.';
  if(!raw||looksEnglish)return verification;
  if(/verifica|confirma|horario|disponibilidad/i.test(raw))return raw;
  return `${raw} ${verification}`;
}
function omioOptions(offers=[]){
  const list=(Array.isArray(offers)?offers:[]).filter(o=>(o?.partner?.slug||'')==='omio' && /^https:\/\/omio\.sjv\.io\/c\/7727455\/\d+\/7385(?:\?|$)/i.test(String(o?.direct_url||'')));
  if(!list.length)return'';
  return `<div class="tw-partner-options tw-partner-options--omio">${list.map(offer=>`<div class="tw-partner-option" data-offer-id="${esc(offer.id)}" data-placement="${esc(offer.placement||'city_transport')}" data-partner-slug="omio" data-need-type="${esc(offer.need_type||'')}" data-entity-name="${esc(offer.entity_name||'')}" data-travel-date="${esc(offer.travel_date||'')}"><strong>Omio</strong><a class="tw-partner-direct-link" href="${esc(offer.direct_url||'')}" target="_blank" rel="noopener noreferrer" data-omio-direct="1">${esc(workspaceLabel('omioOptions','Ver opciones en Omio','View options on Omio'))} →</a></div>`).join('')}</div>`;
}
function twelveGoOptions(offers=[]){
  const list=(Array.isArray(offers)?offers:[]).filter(o=>(o?.partner?.slug||'')==='12go');
  if(!list.length)return'';
  return `<div class="tw-partner-options tw-partner-options--12go">${list.map(offer=>`<div class="tw-partner-option" data-offer-id="${esc(offer.id)}" data-placement="${esc(offer.placement||'city_transport')}" data-partner-slug="12go" data-need-type="${esc(offer.need_type||'')}" data-entity-name="${esc(offer.entity_name||'')}" data-travel-date="${esc(offer.travel_date||'')}"><strong>12Go</strong><button type="button" data-partner-open="${esc(offer.id)}" data-partner-token="${esc(offer.offer_token||'')}">${esc(workspaceLabel('twelveGoOptions','Buscar opciones en 12Go','Search options on 12Go'))} →</button></div>`).join('')}</div>`;
}
function renderResolvedTransportSegments(item,matched=[]){
  const route=parseResolvedRouteSource(item?.source_route);if(!route)return'';
  const allLegs=route.legs||[];if(!allLegs.length)return'';
  // V50: a feed match can promote a resolved leg to a bookable Omio card even
  // when Route Resolver omitted commerce_eligible. This keeps the generation core
  // advisory while the official feed remains the sole commerce authority.
  const norm=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const localizedMarkets=leg=>({
    from:String((lang==='es'?leg?.commercial_origin_es:leg?.commercial_origin_en)||leg?.commercial_origin||leg?.origin||'').trim(),
    to:String((lang==='es'?leg?.commercial_destination_es:leg?.commercial_destination_en)||leg?.commercial_destination||leg?.destination||'').trim()
  });
  const offerMatchesLeg=(offer,leg,index)=>{
    if((offer?.partner?.slug||'')!=='omio')return false;
    const markets=localizedMarkets(leg),seg=offer?.route_segment||{};
    const sameNeed=String(offer?.need_id||'')===String(item?.id||'');
    const sameIndex=Number(seg.index||0)===Number(leg.index||index+1);
    const byIdentity=sameNeed&&sameIndex;
    const byRoute=sameNeed&&seg.commercial_origin&&seg.commercial_destination&&norm(seg.commercial_origin)===norm(markets.from)&&norm(seg.commercial_destination)===norm(markets.to);
    const matched=!!byRoute;
    console.info('[ITBMO OMIO V63][CARD BIND]',{need_id:item?.id||'',leg_index:Number(leg.index||index+1),route:`${markets.from} → ${markets.to}`,offer_need_id:offer?.need_id||'',offer_index:Number(seg.index||0),offer_route:`${seg.commercial_origin||''} → ${seg.commercial_destination||''}`,sameNeed,sameIndex,byIdentity,byRoute,matched,direct_url:!!offer?.direct_url});
    return matched;
  };
  const offerMatches12GoLeg=(offer,leg,index)=>{
    if(!['12go','bookaway'].includes(offer?.partner?.slug||''))return false;
    const markets=localizedMarkets(leg),seg=offer?.route_segment||{};
    const sameNeed=String(offer?.need_id||'')===String(item?.id||'');
    const sameIndex=Number(seg.index||0)===Number(leg.index||index+1);
    // V188: indices are not physical route identities. Require exact directional endpoints.
    const canon=v=>v190CommercialEndpoint(v);
    const byRoute=sameNeed&&seg.commercial_origin&&seg.commercial_destination&&canon(seg.commercial_origin)===canon(markets.from)&&canon(seg.commercial_destination)===canon(markets.to);
    return !!byRoute;
  };
  // V237: route-level commerce eligibility is only a hint. Apply the same
  // physical-leg classifier to every INNER segment, even if a provider has
  // attached an offer. Local station/hotel/airport access remains itinerary
  // logistics and must never become an affiliate card.
  const commercialLegPair=leg=>{
    const physicalFrom=String(leg?.origin||leg?.commercial_origin||'').trim();
    const physicalTo=String(leg?.destination||leg?.commercial_destination||'').trim();
    const markets=localizedMarkets(leg);
    return v236CommercialRoutePair(physicalFrom,physicalTo) &&
      v236CommercialRoutePair(markets.from,markets.to);
  };
  const legs=allLegs.filter((leg,index)=>commercialLegPair(leg) &&
    (leg?.commerce_eligible||(matched||[]).some(o=>offerMatchesLeg(o,leg,index)||offerMatches12GoLeg(o,leg,index))));
  const localLegs=allLegs.filter((leg,index)=>!legs.includes(leg));
  const commercial=legs.length?`<div class="tw-route-segments">${legs.map((leg)=>{
    const index=allLegs.indexOf(leg);
    const markets=localizedMarkets(leg),marketFrom=markets.from,marketTo=markets.to;
    const omioLegOffers=(matched||[]).filter(o=>offerMatchesLeg(o,leg,index));
    const twelveGoLegOffers=(matched||[]).filter(o=>offerMatches12GoLeg(o,leg,index)&&o?.partner?.slug==='12go');
    const bookawayLegOffers=(matched||[]).filter(o=>offerMatches12GoLeg(o,leg,index)&&o?.partner?.slug==='bookaway');
    console.info('[ITBMO OMIO V63][CTA]',{city:city||'',need_id:item?.id||'',leg_index:Number(leg.index||index+1),route:`${marketFrom} → ${marketTo}`,candidate_offers:(matched||[]).filter(o=>(o?.partner?.slug||'')==='omio').length,matched_offers:omioLegOffers.length,button_expected:omioLegOffers.length>0,stop_reason:omioLegOffers.length?'CTA_READY':'NO_BOUND_FEED_OFFER'});
    console.info('[ITBMO 12GO V160][CTA]',{city:city||'',need_id:item?.id||'',leg_index:Number(leg.index||index+1),route:`${marketFrom} → ${marketTo}`,candidate_offers:(matched||[]).filter(o=>(o?.partner?.slug||'')==='12go').length,matched_offers:twelveGoLegOffers.length,button_expected:twelveGoLegOffers.length>0});
    const times=[leg.departure_time,leg.arrival_time].filter(Boolean).join(' → ');
    return `<div class="tw-route-segment"><div class="tw-route-segment__head"><span>${index+1}</span><div><b>${esc(`${marketFrom} → ${marketTo}`)}</b><small>${esc([v210TransportLabel(leg.mode),times].filter(Boolean).join(' · '))}</small></div></div><p>${esc(mobilityLegNote(leg.note))}</p>${omioLegOffers.length?omioOptions(omioLegOffers):''}${twelveGoLegOffers.length?twelveGoOptions(twelveGoLegOffers):''}${bookawayLegOffers.length?partnerOptions(bookawayLegOffers):''}</div>`;
  }).join('')}</div>`:'';
  const logistics=localLegs.length?`<details class="tw-route-local"><summary>${esc(workspaceLabel('localConnections','Ver accesos y conexiones locales','View local access and connections'))}</summary>${localLegs.map(leg=>`<div><b>${esc(`${leg.origin} → ${leg.destination}`)}</b><span>${esc([v210TransportLabel(leg.mode),leg.note].filter(Boolean).join(' · '))}</span></div>`).join('')}</details>`:'';
  return commercial+logistics;
}

// V190: provider offers may originate from synthetic itinerary-row needs while
// the visible Context card has a different need_id. Bind by physical route AND
// itinerary day/date, never by synthetic id or segment index alone.
function v190CommercialEndpoint(value){
  const key=normalizeWorkspaceEntity(value);
  const centre=key.match(/^(?:centro historico|historic center|city center|downtown|centro de|centre ville) (?:de |of )?(.+)$/);
  return centre&&centre[1]?centre[1]:key;
}
function v190NeedLegs(item){
  const structured=parseResolvedRouteSource(item?.source_route);
  if(structured?.legs?.length)return structured.legs.filter(leg=>v236CommercialRoutePair(leg?.origin||leg?.commercial_origin,leg?.destination||leg?.commercial_destination) && v236CommercialRoutePair(leg?.commercial_origin||leg?.origin,leg?.commercial_destination||leg?.destination)).map(leg=>({
    from:v190CommercialEndpoint((lang==='es'?leg?.commercial_origin_es:leg?.commercial_origin_en)||leg?.commercial_origin||leg?.origin),
    to:v190CommercialEndpoint((lang==='es'?leg?.commercial_destination_es:leg?.commercial_destination_en)||leg?.commercial_destination||leg?.destination)
  })).filter(x=>x.from&&x.to&&x.from!==x.to);
  const parts=String(item?.source_route||'').split(/\s*(?:→|⇒|⟶|->|–>|—>)\s*/);
  return parts.length===2?[{from:v190CommercialEndpoint(parts[0]),to:v190CommercialEndpoint(parts[1])}]:[];
}
function v190OfferMatchesNeed(offer,item){
  if(!['12go','bookaway'].includes(offer?.partner?.slug||''))return false;
  const seg=offer?.route_segment||{};
  const from=v190CommercialEndpoint(seg.commercial_origin),to=v190CommercialEndpoint(seg.commercial_destination);
  if(!from||!to||from===to||v269LocalStationCentre(seg.commercial_origin,seg.commercial_destination))return false;
  const legs=v190NeedLegs(item);
  const exactLeg=legs.some(leg=>leg.from===from&&leg.to===to);
  const verifiedJourneyLeg=item?.derived_by==='v192_explicit_excursion_mobility' &&
    seg.market_resolution==='v187_publisher_graph' &&
    v190CommercialEndpoint(seg.journey_origin)===legs[0]?.from &&
    v190CommercialEndpoint(seg.journey_destination)===legs[0]?.to;
  if(!exactLeg&&!verifiedJourneyLeg)return false;
  // Explicit dates must agree; if one side has no date, use the trip day when
  // available. A missing date must not erase an otherwise exact physical match.
  const normalizeDate=value=>{const raw=String(value||'').trim();const parsed=parseDate(raw);return parsed?`${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,'0')}-${String(parsed.getDate()).padStart(2,'0')}`:raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');};
  const itemDate=normalizeDate(item?.travel_date||contextPresentationForNeed(item,city).date||'');
  const offerDate=normalizeDate(offer?.travel_date||'');
  if(itemDate&&offerDate&&itemDate!==offerDate)return false;
  return true;
}
function v190UniqueMobilityOffers(offers){
  const seen=new Set();return (offers||[]).filter(offer=>{
    if(!['12go','bookaway'].includes(offer?.partner?.slug||''))return true;
    const seg=offer?.route_segment||{};
    const key=[offer.partner.slug,v190CommercialEndpoint(seg.commercial_origin),v190CommercialEndpoint(seg.commercial_destination)].join('|');
    if(seen.has(key))return false;seen.add(key);return true;
  });
}
function renderNeedItems(items,offers=[],visibleCount=Infinity){
  if(!items.length)return'';
  const ordered=items;
  return `<div class="tw-context-list">${ordered.map((item,index)=>{
    const itemRoute=(item?.need_type==='intercity_transport' || item?.need_type==='transport_arrangement') ? parseResolvedRouteSource(item?.source_route) : null;
    const normRoute=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    // V189: canonicalize an itinerary city-centre label to the commercial city,
    // but ONLY when the full city name is explicitly present. Never fuzzy-match Chinchero to Ollantaytambo.
    const commercialEndpoint=value=>{
      const key=normRoute(value);
      const centre=key.match(/^(?:centro historico|historic center|city center|downtown|centro de|centre ville) (?:de |of )?(.+)$/);
      return centre&&centre[1]?centre[1]:key;
    };
    const samePhysicalLeg=(from,to,seg)=>commercialEndpoint(from)===commercialEndpoint(seg?.commercial_origin)&&commercialEndpoint(to)===commercialEndpoint(seg?.commercial_destination);

    const itemCommercialLegs=(itemRoute?.legs||[]).map(leg=>({
      index:Number(leg.index||0),
      from:normRoute((lang==='es'?leg?.commercial_origin_es:leg?.commercial_origin_en)||leg?.commercial_origin||leg?.origin),
      to:normRoute((lang==='es'?leg?.commercial_destination_es:leg?.commercial_destination_en)||leg?.commercial_destination||leg?.destination)
    })).filter(leg=>leg.from&&leg.to&&v236CommercialRoutePair(leg.from,leg.to));
    const rawMatched=(Array.isArray(offers)?offers:[]).filter(offer=>{
      if(['12go','bookaway'].includes(offer?.partner?.slug||'')){
        return v190OfferMatchesNeed(offer,item);
      }
      // Preserve existing Omio matching and all other affiliates unchanged.
      if(offer?.need_id===item?.id)return true;
      if(!itemCommercialLegs.length || offer?.placement!=='city_transport')return false;
      const seg=offer?.route_segment||{};
      const from=normRoute(seg.commercial_origin||''),to=normRoute(seg.commercial_destination||'');
      if(!from||!to)return false;
      return itemCommercialLegs.some(leg=>(leg.from===from&&leg.to===to) || (Number(seg.index||0)>0&&Number(seg.index)===leg.index&&leg.from===from&&leg.to===to));
    });
    const matched=v190UniqueMobilityOffers(rawMatched);
    const mobilityOffersForCard=item.derived_by==='v192_explicit_excursion_mobility'
      ? matched.map(offer=>({...offer,partner:{...offer.partner,name:`${offer.partner?.name||''} · ${offer.route_segment?.commercial_origin||''} → ${offer.route_segment?.commercial_destination||''}`}}))
      : matched;
    const presentation=contextPresentationForNeed(item,city);
    const scopeOrDay=item?.scope_label
      ? `<span class="tw-context-day">${esc(item.scope_label)}</span>`
      : presentation.day
        ? `<span class="tw-context-day">${esc(t.dayLabel)} ${esc(presentation.day)}${presentation.date?` · ${esc(presentation.date)}`:''}</span>`
        : `<span class="tw-context-day">↗${item.travel_date?` · ${esc(travelDateLabel(item.travel_date))}`:''}</span>`;
    const sourceCopy=item?.source_summary
      ? esc(item.source_summary)
      : item.derived_by==='trip_sequence'
        ? (workspaceLabel('destinationOrder','Basado en el orden de tus destinos','Based on your destination order'))
        : item.day ? esc(t.basedOn) : '';
    const originalNote=originalNoteForNeed(item,city);
    return `
    <article class="tw-context-item${isRentalTransportNeed(item)?' tw-context-item--mobility-decision':''}${isMandatoryItineraryTour(item)?' tw-context-item--must':''}"${index>=visibleCount?' hidden data-context-extra="1"':''}>
      <div class="tw-context-item-top">
        ${scopeOrDay}
        <span class="tw-context-label">${esc((item.need_type==='intercity_transport' || item.need_type==='transport_arrangement') && matched.length ? t.compareJourney : ((item.need_type==='transport_arrangement' || item.need_type==='intercity_transport') && !matched.length && /(?:taxi local|local taxi|a pie|walking|caminar)/i.test(String(item.transport||'')+' '+String(item.source_summary||'')) ? (workspaceLabel('suggestedLocal','Transporte local recomendado','Local transport recommended')) : ((item.need_type==='transport_arrangement'||item.need_type==='intercity_transport') && !matched.length && (item.transport||item.source_route) ? (workspaceLabel('suggestedTransport','Transporte recomendado','Suggested transport')) : contextLabel(item))))}</span>
      </div>
      <h4>${esc(workspaceContextTitle(item))}</h4>
      ${item.user_message?`<p>${esc(item.user_message)}</p>`:''}
      ${['transport_arrangement','intercity_transport'].includes(item?.need_type)&&matched.some(o=>['12go','bookaway'].includes(o?.partner?.slug))?`<small class="tw-context-source">${esc(workspaceLabel('offerDisclosure','Los enlaces permiten comparar ofertas publicadas, no confirman una reserva ni que cubran todo el recorrido. Comprueba origen, destino, estaciones, transbordos, accesos, fecha y servicios incluidos antes de pagar.','Links compare published offers; they do not confirm a booking or coverage of the entire journey. Check origin, destination, stations, transfers, access, date and included services before paying.'))}</small>`:''}
      ${originalNote?`<details class="tw-context-original-note"><summary><span>${esc(t.details)} ＋</span><span>${esc(t.hide)} −</span></summary><div><small>${esc(t.notes)}</small><p>${esc(originalNote)}</p></div></details>`:''}
      ${sourceCopy?`<small class="tw-context-source">${sourceCopy}</small>`:''}
      ${item.source_route && (item.need_type==='intercity_transport' || item.need_type==='transport_arrangement') && !parseResolvedRouteSource(item.source_route)
        ? `<small class="tw-context-route">${esc(item.source_route)}${item.transport?` · ${esc(v210TransportLabel(item.transport))}`:''}</small>`
        : ''}
      ${(item.need_type==='intercity_transport' || item.need_type==='transport_arrangement') && parseResolvedRouteSource(item.source_route)
        // V53: Omio belongs to the INNER resolved A→B cards. Do not let the
        // outer need-card association suppress a valid feed offer after the UI
        // changed from one simple card to a parent card containing 1..N legs.
        ? `${renderResolvedTransportSegments(item,[...offers.filter(o=>(o?.partner?.slug||'')==='omio'),...matched.filter(o=>['12go','bookaway'].includes(o?.partner?.slug||''))])}${partnerOptions(matched.filter(offer=>{
            const slug=offer?.partner?.slug||'';
            if(slug==='omio')return !offer?.route_segment;
            if(!['12go','bookaway'].includes(slug))return true;
            // V184: never silently discard a partner CTA merely because a route
            // segment exists; show it on the parent when it did not bind to an
            // actual displayed leg. The inner segment renderer still owns matches.
            const seg=offer?.route_segment||{};
            if(!seg.commercial_origin||!seg.commercial_destination)return true;
            return !itemCommercialLegs.some(leg=>samePhysicalLeg(leg.from,leg.to,seg));
          }))}`
        : partnerOptions(mobilityOffersForCard)}
    </article>`;
  }).join('')}</div>`;
}

// V192: remove routine pedestrian hops from the display, without affecting
// provider generation or the authoritative itinerary. Do not suppress any
// transport card with an actual commercial offer.
function v192VisibleContextItems(items,offers,sectionType){
  if(sectionType!=='transport')return items;
  // V263: the existence of an attributable usable partner link is authoritative.
  // A routine urban leg with a real offer must remain visible; an unlinked
  // candidate is not a monetizable card. Home departure/return are exceptions.
  return (items||[]).filter(item=>
    item?.derived_by==='journey_start'||item?.derived_by==='journey_return'||
    v263MobilityHasOffer(item,offers)
  );
}
function v263MobilityHasOffer(item,offers=[]){
  const usable=o=>Boolean(o?.offer_token||o?.direct_url||o?.url||o?.affiliate_url||o?.tracking_url);
  if(isRentalTransportNeed(item))return offers.some(o=>usable(o)&&o?.placement==='city_car_rental');
  const route=parseResolvedRouteSource(item?.source_route);
  return offers.some(o=>{
    if(!usable(o))return false;
    if(['12go','bookaway'].includes(o?.partner?.slug||''))return v190OfferMatchesNeed(o,item);
    if(o?.need_id&&item?.id&&o.need_id===item.id)return true;
    if(o?.partner?.slug==='omio'&&route?.legs?.length){
      const seg=o.route_segment||{};
      const from=v190CommercialEndpoint(seg.commercial_origin),to=v190CommercialEndpoint(seg.commercial_destination);
      return Boolean(from&&to&&route.legs.some(leg=>v190CommercialEndpoint(leg.commercial_origin||leg.origin)===from&&v190CommercialEndpoint(leg.commercial_destination||leg.destination)===to));
    }
    return false;
  });
}

function contextSection(icon,title,description,items,offers=[],sectionId='',sectionType=''){
  if(!items.length)return'';
  const id=sectionId?` id="${esc(sectionId)}"`:'';
  const ordered=sectionSort(v192VisibleContextItems(items,offers,sectionType),sectionType);
  if(!ordered.length)return'';
  // V201: all mobility cards with an actual attributable partner CTA stay
  // visible. Informational cards remain accessible under 'See more'.
  // Preserve V190 12Go/Bookaway physical-leg matching and Omio route segments.
  const hasMobilityCTA=item=>sectionType==='transport'&&v263MobilityHasOffer(item,offers);
  if(sectionType==='transport')ordered.sort((a,b)=>{
    // V210: chronological journey boundaries outrank affiliate CTA ranking.
    // Within the remaining legs, retain the existing bookable-first behavior.
    const rank=x=>x?.derived_by==='journey_start'?-2:x?.derived_by==='journey_return'?2:0;
    const delta=rank(a)-rank(b);
    if(delta)return delta;
    const linked=Number(hasMobilityCTA(b))-Number(hasMobilityCTA(a));
    if(linked)return linked;
    const da=String(a?.travel_date||''),db=String(b?.travel_date||'');
    return /^\d{4}-\d{2}-\d{2}$/.test(da)&&/^\d{4}-\d{2}-\d{2}$/.test(db)?da.localeCompare(db):0;
  });

  const sectionKey=`${city||''}:${sectionId||sectionType}`;
  const expanded=expandedContextSections.has(sectionKey);
  // V227: counts are not indices. A CTA at position 4 must not be hidden by
  // a count of 1. Keep all actionable and boundary cards visible in collapsed view.
  const initialLimit=sectionType==='transport'?Math.max(
    journeyTransitOnly(city)?Math.min(1,ordered.length):0,
    ordered.reduce((n,item,i)=>hasMobilityCTA(item)?i+1:n,0),
    ordered.reduce((n,item,i)=>item?.derived_by==='journey_start'||item?.derived_by==='journey_return'?i+1:n,0)
  ):initialSectionLimit(ordered,sectionType);
  const visibleCount=expanded?ordered.length:initialLimit;
  const hiddenCount=Math.max(0,ordered.length-visibleCount);
  const toggle=ordered.length>initialLimit
    ? `<button class="tw-context-toggle" type="button" data-context-toggle="${esc(sectionKey)}" aria-expanded="${expanded?'true':'false'}">${esc(expanded?t.showLess:`${t.showMore} (${hiddenCount})`)}</button>`
    : '';
  return `<section class="tw-context-section"${id}>
    <div class="tw-context-section-head">
      <div class="tw-context-section-icon">${icon}</div>
      <div class="tw-context-section-copy">
        <div class="tw-context-section-title">
          <h3>${esc(title)}</h3>
          <span>${ordered.length}</span>
        </div>
        <p>${esc(description)}</p>
      </div>
    </div>
    ${renderNeedItems(ordered,offers,visibleCount)}
    ${toggle}
  </section>`;
}
async function fetchContext(cityName){
  const token=getStoredSessionToken();
  if(!token || !data?.trip_id) throw new Error('CONTEXT_SESSION_REQUIRED');
  // Context Intelligence is physical-destination aware: /api/context derives
  // candidates from row.physical_location / commerce_context.physical_destination.
  // Therefore Day Trip workspaces (Segovia, Versailles, etc.) must be analyzed
  // by their own destination identity, not suppressed because their source
  // generation unit was Madrid or Paris.
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),60000);
  try{
  const response=await fetch('/api/context',{
    signal:controller.signal,
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      session_token:token,
      trip_id:data.trip_id,
      city:cityName,
      ui_language:uiLang,
      trip_language:data?.trip_language||''
    })
  });

  let payload={};
  try{ payload=await response.json(); }catch(_){}

  if(!response.ok || !payload?.ok){
    const error=new Error(payload?.code || 'CONTEXT_ERROR');
    error.code=payload?.code || 'CONTEXT_ERROR';
    throw error;
  }

  return Array.isArray(payload.needs) ? payload.needs : [];
  }finally{clearTimeout(timeout);}
}

function ensureContext(cityName,{retry=false}={}){
  if(contextRequests.has(cityName)) return contextRequests.get(cityName);
  if(contextByCity.has(cityName)&&!retry) return Promise.resolve(contextByCity.get(cityName));
  contextByCity.set(cityName,{status:'loading',needs:[]});

  const request=fetchContext(cityName)
    .then(needs=>{
      contextByCity.set(cityName,{status:'ready',needs});
      // Offers must be resolved again with the completed analysis, not a partial fallback.
      partnerOffersByCity.delete(cityName);
      contextRequests.delete(cityName);
      if(city===cityName && mode==='prepare') renderPrepare();
      return needs;
    })
    .catch(error=>{
      console.warn('[CONTEXT INTELLIGENCE]',error);
      contextByCity.set(cityName,{status:'error',needs:[]});
      contextRequests.delete(cityName);
      if(city===cityName && mode==='prepare') renderPrepare();
      return [];
    });

  contextRequests.set(cityName,request);
  return request;
}

function scheduleWorkspaceContextPrewarm(){
  const list=cities();
  if(!list.length || !data?.trip_id || !getStoredSessionToken()) return;

  let index=0;
  const runNext=()=>{
    if(index>=list.length) return;
    const cityName=list[index++];
    ensureContext(cityName).finally(()=>{
      window.setTimeout(runNext,180);
    });
  };

  // The Planner already starts prewarming as soon as generation completes.
  // This is a delayed safety net for direct/recovered Workspace entry.
  window.setTimeout(runNext,12000);
}

// The trip-wide affiliate cards are part of ITBMO, not the external
// storefront. Localize their public copy independently of provider URL locale.
const tripOfferCopy={
  de:{airalo:'Mobile Daten, damit du auf deiner Reise verbunden bleibst.',holafly:'Entdecke eSIM-Optionen, um während deiner Reise verbunden zu bleiben.',insurance:'Entdecke eine Schutzoption für deine gesamte Reise. Deckung, Anspruchsvoraussetzungen und Endpreis bestätigt der Anbieter.',first:(value,code)=>`${value}% Rabatt auf deine erste eSIM · Code ${code}`,through:value=>`${value}% Rabatt bei Buchung über ITBMO`},
  fr:{airalo:'Des données mobiles pour rester connecté pendant votre voyage.',holafly:'Découvrez les options eSIM pour rester connecté tout au long de votre voyage.',insurance:'Découvrez une option de protection pour tout votre voyage. Le fournisseur confirme la couverture, l’éligibilité et le prix final.',first:(value,code)=>`${value} % de réduction sur votre première eSIM · Code ${code}`,through:value=>`${value} % de réduction en passant par ITBMO`},
  'pt-BR':{airalo:'Dados móveis para manter você conectado durante a viagem.',holafly:'Explore opções de eSIM para manter você conectado durante toda a viagem.',insurance:'Explore uma opção de proteção para toda a viagem. A cobertura, a elegibilidade e o preço final são confirmados pelo fornecedor.',first:(value,code)=>`${value}% de desconto na primeira eSIM · Código ${code}`,through:value=>`${value}% de desconto ao acessar pela ITBMO`},
  it:{airalo:'Dati mobili per restare connesso durante il viaggio.',holafly:'Scopri le opzioni eSIM per restare connesso durante tutto il viaggio.',insurance:'Scopri un’opzione di protezione per tutto il viaggio. Copertura, idoneità e prezzo finale sono confermati dal fornitore.',first:(value,code)=>`${value}% di sconto sulla prima eSIM · Codice ${code}`,through:value=>`${value}% di sconto accedendo tramite ITBMO`}
};
function localizedOffer(offer){
  const title=lang==='es'?offer.title_es:offer.title_en;
  const description=lang==='es'?offer.description_es:offer.description_en;
  const benefit=lang==='es'?(offer.metadata?.benefit_text_es||''):(offer.metadata?.benefit_text_en||'');
  const local=tripOfferCopy[uiLang];
  if(!local)return {title,description,benefit};
  const slug=offer.partner?.slug;
  // Keep the current provider-defined percentage and code, never invent a benefit.
  const first=benefit.match(/^(\d+(?:[.,]\d+)?)% off your first eSIM · Code ([A-Z0-9_-]+)$/i);
  const through=benefit.match(/^(\d+(?:[.,]\d+)?)% discount when accessing through ITBMO$/i);
  const localizedBenefit=first?local.first(first[1],first[2]):through?local.through(through[1]):'';
  return {title:slug==='riseandshield'?t.insuranceT:offer.partner?.name||'',description:local[slug]||(slug==='riseandshield'?local.insurance:'')||t.connectivityC,benefit:localizedBenefit};
}
function offerCard(offer,placement){
  if(!offer?.id)return'';
  const c=localizedOffer(offer);
  const partnerSlug=offer.partner?.slug||'';
  const benefit=c.benefit;
  const displayTitle=placement==='trip_connectivity'
    ? (workspaceLabel('connectivityOffer','Conectividad para tu viaje','Connectivity for your trip'))
    : (c.title||offer.partner?.name||'');
  return `<div class="tw-partner-offer" data-offer-id="${esc(offer.id)}" data-placement="${esc(placement)}" data-partner-slug="${esc(partnerSlug)}" data-need-type="${esc(offer.need_type||'')}" data-entity-name="${esc(offer.entity_name||'')}" data-travel-date="${esc(offer.travel_date||'')}"><div class="tw-partner-offer__top"><strong>${esc(displayTitle)}</strong><small>${esc(offer.partner?.name||'')}</small></div><p>${esc(c.description||'')}</p>${benefit?`<div class="tw-partner-benefit">${esc(benefit)}</div>`:''}<button type="button" data-partner-open="${esc(offer.id)}" data-partner-token="${esc(offer.offer_token||'')}">${esc(t.partnerCta)} →</button></div>`;
}
function partnerOptions(offers=[]){
  const list=Array.isArray(offers)?offers:[];
  if(!list.length)return'';
  return `<div class="tw-partner-options"><small class="tw-partner-options__label">${esc(t.optionsForBooking)}</small>${list.map(offer=>{
    const slug=offer.partner?.slug||'';
    const cta=['ticket_required','reservation_recommended'].includes(offer?.need_type)?t.findTickets:t.viewOptions;
    // V231: unstructured transit cards use partnerOptions(), not omioOptions().
    // A feed-direct Omio offer has no stored click-resolver ID; use its already
    // attributed URL natively, just as the structured-leg renderer does.
    const directOmio=slug==='omio' && /^https:\/\/omio\.sjv\.io\/c\/7727455\/\d+\/7385(?:\?|$)/i.test(String(offer.direct_url||''));
    const action=directOmio
      ? `<a class="tw-partner-direct-link" href="${esc(offer.direct_url)}" target="_blank" rel="noopener noreferrer" data-omio-direct="1">${esc(workspaceLabel('omioOptions','Ver opciones en Omio','View options on Omio'))} →</a>`
      : `<button type="button" data-partner-open="${esc(offer.id)}" data-partner-token="${esc(offer.offer_token||'')}">${esc(cta)} →</button>`;
    return `<div class="tw-partner-option" data-offer-id="${esc(offer.id)}" data-placement="${esc(offer.placement||'city_contextual')}" data-partner-slug="${esc(slug)}" data-need-type="${esc(offer.need_type||'')}" data-entity-name="${esc(offer.entity_name||'')}" data-travel-date="${esc(offer.travel_date||'')}"><strong>${esc(offer.partner?.name||'')}</strong>${action}</div>`;
  }).join('')}</div>`;
}

function omioTransportRoutesForRequest(needs=[]){
  // V50: Omio eligibility belongs to the selected official ES/EN feed, not to the
  // Route Resolver's commerce_eligible hint. Send every resolved A→B leg as a
  // candidate and let the feed fail closed: feed match => CTA; no match => silence.
  // Prefer the resolver's endpoint labels for the ACTIVE UI language so the ES
  // Workspace is compared with the ES feed and the EN Workspace with the EN feed.
  const out=[];const seen=new Set();
  (Array.isArray(needs)?needs:[]).forEach(need=>{
    if(need?.need_type!=='intercity_transport'&&need?.need_type!=='transport_arrangement')return;
    const route=parseResolvedRouteSource(need?.source_route);
    // V229: Transit routes can be represented by either a journey_story stay
    // OR a generated itinerary transfer. tripRoutes() visits itinerary rows first
    // and deduplicates identical city/date routes, so the generated row may be
    // the sole surviving card. V228 accepted only journey_story, inadvertently
    // excluding Barcelona -> Paris while Brussels -> Amsterdam still matched.
    // Trust only itinerary-owned route provenance; never parse arbitrary text,
    // station access or other partner links. The Omio
    // feed remains the sole authority for creating an attributable CTA.
    if(!route){
      // V234: accept every explicit itinerary boundary and the existing
      // top-level destination sequence as *candidates*, not as verified offers.
      // Only the approved Omio feed can authorize a CTA. This also covers
      // persisted trips without journey_story and explicit start/return legs.
      const trustedProvenance=new Set(['journey_story','generated_itinerary','journey_start','journey_return','trip_sequence']);
      if(!trustedProvenance.has(need?.derived_by) || !need?.origin || !need?.destination)return;
      const origin=String(need.origin).trim(),destination=String(need.destination).trim();
      if(!v236CommercialRoutePair(origin,destination))return;
      const key=`${need?.id||''}|${normalizeWorkspaceEntity(origin)}|${normalizeWorkspaceEntity(destination)}|1`;
      if(seen.has(key))return;seen.add(key);
      out.push({need_id:need.id||'',need_type:need.need_type||'intercity_transport',origin,destination,index:1,mode:String(need.transport||''),travel_date:need.travel_date||'',parent_origin:origin,parent_destination:destination});
      return;
    }
    (route.legs||[]).forEach((leg,index)=>{
      const localizedOrigin=lang==='es'?leg?.commercial_origin_es:leg?.commercial_origin_en;
      const localizedDestination=lang==='es'?leg?.commercial_destination_es:leg?.commercial_destination_en;
      const origin=String(localizedOrigin||leg?.commercial_origin||leg?.origin||'').trim();
      const destination=String(localizedDestination||leg?.commercial_destination||leg?.destination||'').trim();
      if(!origin||!destination||!v236CommercialRoutePair(origin,destination))return;
      const key=`${need?.id||''}|${origin}|${destination}|${leg?.index||index+1}`;
      if(seen.has(key))return;seen.add(key);
      out.push({need_id:need?.id||'',need_type:need?.need_type||'intercity_transport',origin,destination,index:Number(leg?.index||index+1),mode:String(leg?.mode||''),travel_date:need?.travel_date||'',parent_origin:route?.parent?.origin||'',parent_destination:route?.parent?.destination||''});
    });
  });
  console.groupCollapsed(`[ITBMO OMIO V63][CARD ROUTES] ${city||'-'} · ${lang}`);
  console.table(out.map(r=>({need_id:r.need_id,index:r.index,origin:r.origin,destination:r.destination,mode:r.mode,date:r.travel_date})));
  console.info('candidate_count',out.length);
  console.groupEnd();
  return out;
}
// V187: independent mobility extraction for 12Go and Bookaway.
// Omio continues to use omioTransportRoutesForRequest() without changes.
// V192: derive an excursion's transport need from explicit itinerary evidence,
// even when the row has no from/to transfer pair. The provider graph, not this
// extractor, decides whether a route is commercially documented. No destination
// names or guessed connections are embedded here.
// V193 Journey Evidence Bridge: reconstruct only journeys explicitly described
// by itinerary rows. This does not infer via-stations or provider inventory.
function v193ExplicitRowEndpoints(row,cityName){
  // V195: trust structured transfer fields first, then explicit written routes.
  // Never treat a destination/attraction field as an origin-destination pair.
  const valid=(from,to)=>{
    const a=String(from||'').trim(),b=String(to||'').trim();
    return a&&b&&v190CommercialEndpoint(a)!==v190CommercialEndpoint(b)?{from:a,to:b}:null;
  };
  const direct=valid(row?.from,row?.to);if(direct)return direct;
  const cc=row?.commerce_context||{};
  const contextual=valid(cc.physical_origin||cc.canonical_origin,cc.physical_destination);
  if(contextual)return contextual;
  const candidates=[row?.activity,row?.transport,row?.notes,row?.source_route].filter(x=>typeof x==='string');
  for(const value of candidates){
    const text=value.trim();
    // Require a bounded, explicit transfer phrase; never infer from a POI name.
    const arrow=text.match(/(?:^|[:;\n]\s*)([^:;\n→]{2,90}?)\s*(?:→|⇒|⟶|->)\s*([^:;\n→]{2,90})(?:$|[.;\n])/);
    if(arrow){const result=valid(arrow[1],arrow[2]);if(result)return result;}
    const movement=text.match(/(?:^|[.;:]\s*)(?:traslado|transfer|transporte|viaje|trayecto|regreso|retorno|return|travel|journey|train|tren|bus|autob[uú]s|desplazamiento|salida|ida)\s+(?:en\s+[^,;:]{2,30}?\s+)?(?:de|desde|from)\s+(.{2,90}?)\s+(?:a|hacia|hasta|to)\s+(.{2,90}?)(?:[.;:]|$)/i);
    if(movement){const result=valid(movement[1],movement[2]);if(result)return result;}
  }
  return null;
}
function v192ExcursionMobilityNeeds(cityName,existing=[]){
  const out=[];const seen=new Set();
  const base=data?.itineraries?.[cityName];if(!base)return out;
  const dateBase=parseDate(base.baseDate||'');
  const existingLegs=new Set((existing||[]).flatMap(need=>v190NeedLegs(need).map(leg=>`${need.day||''}|${leg.from}|${leg.to}`)));
  workspaceRowsForCity(cityName).forEach(({day,index,row})=>{
    if(row?.commerce_context?.booked_tour===true)return;
    const activity=String(row?.activity||'');
    const narrative=normalizeWorkspaceEntity(`${activity} ${row?.notes||''} ${row?.transport||''}`);
    const mobilityEvidence=/\b(tren|train|ferrocarril|railway|railroad|ferry|ferri|barco|boat|bus interurbano|intercity bus|bus turistico|tourist bus|traslado regional|regional transfer|servicio bimodal|bimodal|traslado|transfer|regreso|retorno|shuttle)\b/.test(narrative);
    if(!mobilityEvidence)return;
    const endpoints=v193ExplicitRowEndpoints(row,cityName);if(!endpoints)return;
    const from=v190CommercialEndpoint(endpoints.from),to=v190CommercialEndpoint(endpoints.to);
    if(!from||!to||from===to||!v236CommercialRoutePair(endpoints.from,endpoints.to))return;
    // Preserve direction, day, and the original physical journey. No synthetic
    // connection via Ollantaytambo (or any other city) is ever asserted here.
    const key=`${day}|${from}|${to}`;
    if(seen.has(key)||existingLegs.has(key))return;
    seen.add(key);
    out.push({id:`v193-explicit-journey:${cityName}:${day}:${index+1}`,category:'transport',need_type:'transport_arrangement',city:cityName,day,
      travel_date:workspaceDayISO(cityName,day),
      entity_name:lang==='es'?`Transporte: ${endpoints.from} → ${endpoints.to}`:`Transport: ${endpoints.from} → ${endpoints.to}`,
      source_activity:activity,source_route:`${endpoints.from} → ${endpoints.to}`,transport:String(row?.transport||''),derived_by:'v192_explicit_excursion_mobility',
      user_message:workspaceLabel('publishedLegs','Compara únicamente los tramos publicados. Verifica estaciones, conexiones, horarios y acceso final; no se presupone una reserva.','Compare published legs only. Check stations, connections, timetables and final access; no booking is assumed.')});
  });
  return out;
}

function v187ProviderMobilityNeeds(cityName,existing=[]){
  const out=[];const seen=new Set((existing||[]).map(n=>normalizeWorkspaceEntity(n?.source_route||'')+'|'+String(n?.day||'')));
  const unit=data?.itineraries?.[cityName];if(!unit)return out;
  const baseDate=parseDate(unit.baseDate||'');
  for(const dayNo of Object.keys(unit.byDay||{}).map(Number).filter(Number.isFinite).sort((a,b)=>a-b)){
    const rows=Array.isArray(unit.byDay[dayNo])?unit.byDay[dayNo]:[];
    rows.forEach((row,index)=>{
      const from=String(row?.from||'').trim(),to=String(row?.to||'').trim();
      if(!from||!to||!v236CommercialRoutePair(from,to))return;
      const movement=String(row?.transport||'')+' '+String(row?.activity||'');
      const isTransfer=/\b(traslado|transfer|transporte|transport|tren|train|ferrocarril|rail|bus|autobus|shuttle|van|ferry|ferri|barco|boat|regreso|return|ida|outbound|vehiculo|vehicle|carretera|road)\b/i.test(movement);
      if(!isTransfer)return;
      // Ignore routine urban walking and local taxi hops. Regional journeys
      // remain eligible even when ITBMO recommends a private vehicle.
      if(/\b(a pie|walking|caminar|caminata|taxi local|local taxi)\b/i.test(movement)&&!/(tren|train|ferrocarril|rail|bus|autobus|ferry|regreso regional|regional transfer)/i.test(movement))return;
      const source=`${from} → ${to}`,key=normalizeWorkspaceEntity(source)+'|'+dayNo;
      if(seen.has(key))return;
      const candidate={category:'transport',need_type:'transport_arrangement',city:cityName,day:dayNo,
        travel_date:workspaceDayISO(cityName,dayNo),source_route:source};
      const candidateIdentity=v207JourneyIdentity(candidate);
      const alreadyCovered=(existing||[]).some(item=>{
        if(!v208TransportNeed(item))return false;
        const identity=v207JourneyIdentity(item);
        return identity&&candidateIdentity&&identity===candidateIdentity;
      });
      if(alreadyCovered)return;
      seen.add(key);
      out.push({id:`v187-mobility:${cityName}:${dayNo}:${index+1}`,category:'transport',need_type:'transport_arrangement',city:cityName,day:dayNo,
        travel_date:workspaceDayISO(cityName,dayNo),entity_name:source,source_activity:String(row?.activity||''),source_route:source,
        transport:String(row?.transport||''),derived_by:'v187_physical_itinerary',
        user_message:workspaceLabel('compareTransport','Compara alternativas para este desplazamiento; conserva el medio elegido si lo prefieres.','Compare alternatives for this journey; keep your chosen mode if preferred.')});
    });
  }
  return out;
}
async function fetchPartnerOffers(action,needs=[]){
  const token=getStoredSessionToken();if(!data?.trip_id||/\(\?\)$/.test(city||''))return[];
  const ids=globalThis.ITBMOWorkspaceIdentity,identity=ids.identity(data?.journey_story);
  const scoped=ids.parseLabel(city).scoped;
  const protectRoute=n=>{
    if(!v208TransportNeed(n)||isRentalTransportNeed(n))return true;
    if(scoped||n?.country_scope_required)return false;
    const route=parseResolvedRouteSource(n?.source_route||'');
    const endpoints=[n?.origin,n?.destination,route?.parent?.origin,route?.parent?.destination,...(route?.legs||[]).flatMap(l=>[l.origin,l.destination,l.commercial_origin,l.commercial_destination]),...String(n?.source_route||'').split('→')];
    return !endpoints.some(p=>identity.ambiguous(ids.parseLabel(p).place));
  };
  needs=needs.filter(protectRoute);
  const baseBody={session_token:token,trip_id:data.trip_id,city:city||'',language:lang,ui_language:uiLang,trip_language:data?.trip_language||'',needs};
  const post=async body=>{
    const response=await fetch('/api/partners',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok||!payload?.ok){
      console.error('[ITBMO OMIO V56][ERROR]',{action:body.action,status:response.status,code:payload?.code||'',payload});
      return [];
    }
    if(body.action==='resolve_omio_routes'||body.action==='lookup_omio_feed_routes'){
      console.groupCollapsed(`[ITBMO OMIO V63][FEED RESPONSE] ${city||'-'} · ${lang}`);
      console.info('status',response.status,'offers',Array.isArray(payload.offers)?payload.offers.length:0);
      if(Array.isArray(payload.omio_debug))console.table(payload.omio_debug);
      console.info('raw_offers',payload.offers||[]);
      console.groupEnd();
    }
    return Array.isArray(payload.offers)?payload.offers:[];
  };
  if(action!=='resolve_city')return post({...baseBody,action});

  // V51: keep experience commerce (Viator/GYG) on the validated city pipeline,
  // but resolve Omio through its own deterministic feed bridge. This prevents
  // Context admission, provider ranking, or another affiliate adapter from
  // suppressing a valid mobility CTA. It uses the same /api/partners function,
  // so no additional Vercel Function is introduced.
  const transport_routes=omioTransportRoutesForRequest(v235FilterMobilityNeeds(needs));
  const activeRental=needs.find(n=>n?.derived_by==='workspace_rental_plan'&&n?.rental_user_selected);
  const coveredDays=new Set((activeRental?.rental_scope_days||[]).map(Number));
  const mobilityNeeds=v235FilterMobilityNeeds(v187ProviderMobilityNeeds(city||'',needs)).filter(protectRoute).filter(n=>{
    if(!coveredDays.has(Number(n.day)))return true;
    const mode=normalizeWorkspaceEntity(n.transport||'');
    if(/\b(tren|train|rail|bus|autobus|ferry|ferri|barco|boat|avion|flight|plane|taxi|shuttle|tour guiado|guided tour)\b/.test(mode))return true;
    return !(rentalTransportTextMatches(mode)||/\b(coche|carro|auto|car|vehiculo|vehicle|conduccion|driving)\b/.test(mode));
  });
  // V193: resolve the SAME contextual journey needs shown in the Workspace.
  // Omio's independent feed request remains unchanged.
  const excursionNeeds=needs.filter(n=>n?.derived_by==='v192_explicit_excursion_mobility');
  const [cityOffers,omioOffers]=await Promise.all([
    post({...baseBody,needs:[...needs,...mobilityNeeds.filter(n=>!excursionNeeds.some(e=>e.source_route===n.source_route&&e.day===n.day))],action:'resolve_city',transport_routes}),
    transport_routes.length?post({...baseBody,action:'lookup_omio_feed_routes',transport_routes}):Promise.resolve([])
  ]);
  console.info('[ITBMO V187 TRANSPORT BRIDGE]',{city:city||'',routes_sent:transport_routes.length,city_partner_counts:cityOffers.reduce((acc,o)=>{const k=o?.partner?.slug||'unknown';acc[k]=(acc[k]||0)+1;return acc;},{}),omio_feed:omioOffers.length});
  const experiences=cityOffers.filter(offer=>(offer?.partner?.slug||'')!=='omio');
  console.info('[ITBMO OMIO V63][SUMMARY]',{city:city||'',language:lang,candidate_routes:transport_routes.length,feed_matches:omioOffers.length,offers:omioOffers.map(o=>({need_id:o.need_id,route:o.route_segment,direct_url:!!o.direct_url}))});
  return [...experiences,...omioOffers];
}
async function openPartnerOffer(offerId,placement,offerToken,meta={}){
  const token=getStoredSessionToken();
  const target=window.open('about:blank','_blank');if(target)target.opener=null;
  try{
    const response=await fetch('/api/partners',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'click',session_token:token,trip_id:data?.trip_id,offer_id:offerId,offer_token:offerToken||'',placement})});
    const payload=await response.json().catch(()=>({}));
    if(response.ok&&payload?.ok&&/^https:\/\//i.test(payload.url||'')){
      window.ITBMOFoundation?.track('partner_offer_click',{partner_name:payload.partner_name||meta.partnerSlug||'',partner_slug:payload.partner_slug||meta.partnerSlug||'',placement,destination:city||'',need_type:payload.need_type||meta.needType||'',entity_name:payload.entity_name||meta.entityName||'',travel_date:payload.travel_date||meta.travelDate||''});
      if(target)target.location.replace(payload.url);else window.location.assign(payload.url);
      return;
    }
  }catch(error){console.warn('[PARTNER CLICK]',error)}
  if(target)target.close();
}
function bindPartnerOffers(){
  document.querySelectorAll('a[data-omio-direct="1"]').forEach(link=>{
    link.onclick=()=>{
      const card=link.closest('[data-placement]');
      try{window.ITBMOFoundation?.track('partner_offer_click',{partner_name:'Omio',partner_slug:'omio',placement:card?.dataset.placement||'city_transport',destination:city||'',need_type:card?.dataset.needType||'',entity_name:card?.dataset.entityName||'',travel_date:card?.dataset.travelDate||''});}catch(_){}
      // Native anchor handles opening. Never preventDefault or use window.open.
    };
  });
  document.querySelectorAll('[data-partner-open]').forEach(btn=>{
  btn.onclick=(event)=>{
    const card=btn.closest('[data-placement]'),direct=String(btn.dataset.partnerDirect||'');
    if(/^https:\/\/omio\.sjv\.io\/c\/7727455\//i.test(direct)){
      // V64: Omio direct URLs are already fully resolved and attributed. Keep the
      // Workspace alive and isolate the external navigation from any parent-card
      // click handler. Never fall back to navigating the current ITBMO tab.
      event?.preventDefault?.();event?.stopPropagation?.();
      window.ITBMOFoundation?.track('partner_offer_click',{partner_name:'Omio',partner_slug:'omio',placement:card?.dataset.placement||'city_transport',destination:city||'',need_type:card?.dataset.needType||'',entity_name:card?.dataset.entityName||'',travel_date:card?.dataset.travelDate||''});
      window.open(direct,'_blank','noopener,noreferrer');
      return false;
    }
    openPartnerOffer(btn.dataset.partnerOpen,card?.dataset.placement||'',btn.dataset.partnerToken||'',{partnerSlug:card?.dataset.partnerSlug||'',needType:card?.dataset.needType||'',entityName:card?.dataset.entityName||'',travelDate:card?.dataset.travelDate||''});
  };
});}
async function loadTripPartnerOffers(){tripPartnerOffers=await fetchPartnerOffers('resolve_trip');renderTripPartnerOffers();}
function renderTripPartnerOffers(){
  const groups=[
    {placement:'trip_connectivity',status:'#tw-connectivity-status'},
    {placement:'trip_insurance',status:'#tw-insurance-status'}
  ];
  groups.forEach(group=>{
    const offers=tripPartnerOffers.filter(x=>x.placement===group.placement);
    const status=$(group.status); const item=status?.closest('.tw-trip-wide__item');
    if(!item)return;
    item.querySelectorAll('.tw-partner-offer').forEach(el=>el.remove());
    if(!offers.length){item.classList.remove('is-live');return;}
    item.classList.add('is-live'); if(status)status.textContent=t.available;
    item.insertAdjacentHTML('beforeend',offers.map(offer=>offerCard(offer,group.placement)).join(''));
    offers.forEach(offer=>{const key=`${offer.id}:${group.placement}`;if(viewedOfferIds.has(key))return;viewedOfferIds.add(key);window.ITBMOFoundation?.track('partner_offer_view',{partner_name:offer.partner?.name||'',partner_slug:offer.partner?.slug||'',placement:group.placement});});
  });
  bindPartnerOffers();
}
// V304: a context request failure is actionable only when no option cards
// are actually visible. Section headings and collapsed/hidden cards do not count.
function syncContextFailureNotice(root,failed){
  if(!failed||!root?.querySelector('.tw-context-sections .tw-context-item:not([hidden])'))return;
  root.querySelector('.tw-context-error')?.remove();
  root.querySelectorAll('[data-context-empty]').forEach(node=>{
    node.textContent=t.contextEmpty;
  });
}

function renderPrepare(){
  const c=esc(city);
  if(journeyTransitOnly(city)){
    const needs=contextualNeedsForCity(city,[]);
    if(!partnerOffersByCity.has(city)){partnerOffersByCity.set(city,[]);fetchPartnerOffers('resolve_city',needs).then(offers=>{partnerOffersByCity.set(city,offers);if(mode==='prepare')renderPrepare()}).catch(()=>{});}
    const offers=(partnerOffersByCity.get(city)||[]).filter(x=>x.placement==='city_transport'||x.placement==='city_car_rental');
    const block=contextSection('↗',t.move,t.moveC,needs,offers,'tw-context-move','transport');
    $('#tw-content').innerHTML=`<section class="tw-prepare-hero"><span class="tw-prepare-mark">↗</span><span class="tw-kicker">${c} · ${workspaceLabel('transitOnly','Sólo tránsito','Transit only')}</span><h2>${workspaceLabel('transitTitle','Conexiones de tu viaje','Your travel connections')}</h2><p>${workspaceLabel('transitCopy','Esta parada no tiene actividades turísticas programadas. Consulta los traslados de tu recorrido.','No sightseeing is planned at this stop. Review your journey connections.')}</p></section><div class="tw-context-sections">${block||`<div class="tw-context-empty">${esc(t.contextEmpty)}</div>`}</div>`;
    // V205: Transit-only views must bind the same expandable mobility sections
    // as tourist workspaces; the early return previously left 'Ver más' inert.
    document.querySelectorAll('[data-context-toggle]').forEach(button=>{
      button.onclick=()=>{
        const key=button.dataset.contextToggle||'';
        if(!key)return;
        if(expandedContextSections.has(key))expandedContextSections.delete(key);
        else expandedContextSections.add(key);
        renderPrepare();
        requestAnimationFrame(()=>[...document.querySelectorAll('[data-context-toggle]')].find(el=>el.dataset.contextToggle===key)?.focus());
      };
    });
    bindPartnerOffers();return;
  }
  // Keep the city sections available on slow/mobile connections. The local
  // itinerary already carries ticket, tour and journey evidence.
  if(!contextByCity.has(city))ensureContext(city);
  const state=contextByCity.get(city)||{status:'loading',needs:[]};
  const pending=state.status==='loading';
  const failed=state.status==='error';
  const statusNotice=pending
    ? `<div class="tw-context-loading" role="status"><span class="tw-context-spinner"></span><b>${esc(t.contextLoading)}</b></div>`
    : failed
      ? `<div class="tw-context-error" role="status">${esc(t.contextError)} <button id="tw-context-retry" type="button" class="tw-context-toggle">${workspaceLabel('retry','Reintentar','Try again')}</button></div>`
      : '';

  const needs=contextualNeedsForCity(city,Array.isArray(state.needs)?state.needs:[]);
  if(!pending&&!partnerOffersByCity.has(city)){partnerOffersByCity.set(city,[]);fetchPartnerOffers('resolve_city',needs).then(offers=>{partnerOffersByCity.set(city,offers);if(mode==='prepare')renderPrepare()}).catch(()=>{});}
  const tickets=needs.filter(item=>item.category==='tickets');
  const tours=needs.filter(item=>item.category==='tours');
  const transport=needs.filter(item=>item.category==='transport');

  const cityOffers=partnerOffersByCity.get(city)||[];
  const ticketOffers=cityOffers.filter(x=>x.placement==='city_tickets');
  const tourOffers=cityOffers.filter(x=>x.placement==='city_experiences');
  // Intercity mobility offers resolved by the Partner Engine are now shown in
  // the same contextual card as the authoritative A→B route. Local/POI mobility
  // remains informational because the server resolver only emits eligible routes.
  const transportOffers=cityOffers.filter(x=>x.placement==='city_transport'||x.placement==='city_car_rental');
  const renderSection=(icon,title,description,items,offers,id,type)=>
    contextSection(icon,title,description,items,offers,id,type) ||
    `<section id="${esc(id)}" class="tw-context-section"><div class="tw-context-section-head"><div class="tw-context-section-title"><h3>${esc(title)}</h3></div></div><p class="tw-context-empty" data-context-empty>${esc(pending?t.contextLoading:failed?(workspaceLabel('retrySection','Reintenta el análisis para consultar las opciones de esta sección.','Try the analysis again to view options in this section.')):t.contextEmpty)}</p></section>`;
  const activeSections=[
    renderSection('🎟',t.tickets,t.ticketsC,tickets,ticketOffers,'tw-context-tickets','tickets'),
    renderSection('✦',t.tours,t.toursC,tours,tourOffers,'tw-context-tours','tours'),
    renderSection('↗',t.move,t.moveC,transport,transportOffers,'tw-context-move','transport')
  ].join('');
  const jumpNav=`<nav class="tw-prepare-jump-nav" aria-label="${esc(workspaceLabel('prepareSections','Secciones de Para tu viaje','For your trip sections'))}">
    <button type="button" data-tw-jump="tw-context-tickets">${esc(t.tickets)}</button>
    <button type="button" data-tw-jump="tw-context-tours">${esc(t.tours)}</button>
    <button type="button" data-tw-jump="tw-context-move">${esc(t.move)}</button>
  </nav>`;

  $('#tw-content').innerHTML=`<section class="tw-prepare-hero">
    <span class="tw-prepare-mark">✦</span>
    <span class="tw-kicker">${c}</span>
    <h2>${esc(t.prepareT)}</h2>
    <p>${esc(t.prepareC)}</p>
  </section>
  ${jumpNav}
  ${statusNotice}
  <div class="tw-context-sections">
    ${activeSections || `<div class="tw-context-empty tw-context-empty-page">${esc(t.contextEmpty)}</div>`}
    <section class="tw-context-more">
      <div>
        <span>＋</span>
        <div>
          <h3>${esc(t.more)}</h3>
          <p>${esc(t.moreC)}</p>
        </div>
      </div>
      <small>${esc(t.next)}</small>
    </section>
  </div>`;
  syncContextFailureNotice($('#tw-content'),failed);
  const retryButton=$('#tw-context-retry');
  if(retryButton)retryButton.onclick=()=>{
    partnerOffersByCity.delete(city);
    ensureContext(city,{retry:true});
    renderPrepare();
  };
  document.querySelectorAll('[data-tw-jump]').forEach(button=>{
    button.onclick=()=>{
      const target=document.getElementById(button.dataset.twJump||'');
      if(target)target.scrollIntoView({behavior:'smooth',block:'start'});
    };
  });
  document.querySelectorAll('[data-context-toggle]').forEach(button=>{
    button.onclick=()=>{
      const key=button.dataset.contextToggle||'';
      if(!key)return;
      if(expandedContextSections.has(key)) expandedContextSections.delete(key);
      else expandedContextSections.add(key);
      renderPrepare();
      requestAnimationFrame(()=>[...document.querySelectorAll('[data-context-toggle]')].find(el=>el.dataset.contextToggle===key)?.focus());
    };
  });
  bindPartnerOffers();
  cityOffers.forEach(offer=>{
    const viewKey=`${offer.id}:${offer.need_id||offer.placement}:${offer.partner?.slug||''}`;
    if(viewedOfferIds.has(viewKey))return;
    viewedOfferIds.add(viewKey);
    window.ITBMOFoundation?.track('partner_offer_view',{partner_name:offer.partner?.name||'',partner_slug:offer.partner?.slug||'',placement:offer.placement||'',destination:city,need_type:offer.need_type||'',entity_name:offer.entity_name||'',resolution_type:offer.resolution_type||'',travel_date:offer.travel_date||''});
  });
}
function consumeGuestWorkspaceHandoff(){
  try{
    const raw=localStorage.getItem(GUEST_HANDOFF_KEY);
    if(!raw)return '';
    localStorage.removeItem(GUEST_HANDOFF_KEY);
    const handoff=JSON.parse(raw);
    const token=String(handoff?.token||'').trim();
    const expiresAt=Number(handoff?.expires_at||0);
    if(!token||!expiresAt||Date.now()>expiresAt)return '';
    sessionStorage.setItem(GUEST_SESSION_KEY,token);
    return token;
  }catch(_){return ''}
}
function readSurfacePresence(){
  try{const raw=JSON.parse(localStorage.getItem(SURFACE_PRESENCE_KEY)||'{}');return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}}catch(_){return{}}
}
function pruneSurfacePresence(presence=readSurfacePresence(),now=Date.now()){
  const next={};Object.entries(presence||{}).forEach(([id,entry])=>{const ts=Number(entry?.ts||entry||0);if(id&&ts>0&&now-ts<=SURFACE_PRESENCE_TTL_MS)next[id]=typeof entry==='object'?{...entry,ts}:{type:'unknown',ts}});return next;
}
function writeSurfacePresence(presence){try{localStorage.setItem(SURFACE_PRESENCE_KEY,JSON.stringify(presence||{}))}catch(_){}}
function hasLiveITBMOSurface(){return Object.keys(pruneSurfacePresence()).length>0}
function workspaceTabId(){
  if(workspacePresenceId)return workspacePresenceId;
  try{workspacePresenceId=String(sessionStorage.getItem(WORKSPACE_TAB_ID_KEY)||'').trim()}catch(_){}
  if(!workspacePresenceId){workspacePresenceId=(globalThis.crypto?.randomUUID?.()||`workspace-${Date.now()}-${Math.random().toString(36).slice(2)}`);try{sessionStorage.setItem(WORKSPACE_TAB_ID_KEY,workspacePresenceId)}catch(_){}}
  return workspacePresenceId;
}
function markWorkspacePresence(){const p=pruneSurfacePresence();p[workspaceTabId()]={type:'workspace',ts:Date.now()};writeSurfacePresence(p)}
function removeWorkspacePresence(){const id=workspacePresenceId||(()=>{try{return String(sessionStorage.getItem(WORKSPACE_TAB_ID_KEY)||'').trim()}catch(_){return''}})();if(!id)return;const p=pruneSurfacePresence();delete p[id];writeSurfacePresence(p)}
function initializeWorkspaceSessionLifecycle(){
  let established=false;try{established=sessionStorage.getItem(WORKSPACE_TAB_ESTABLISHED_KEY)==='1'}catch(_){}
  let openedFromLivePlanner=false;
  try{
    const handoffId=new URLSearchParams(location.search).get('handoff')||'';
    const keyed=handoffId?`${WORKSPACE_OPEN_HANDOFF_KEY}:${handoffId}`:WORKSPACE_OPEN_HANDOFF_KEY;
    const raw=localStorage.getItem(keyed);
    if(raw){
      localStorage.removeItem(keyed);
      const handoff=JSON.parse(raw);
      openedFromLivePlanner=Number(handoff?.expires_at||0)>Date.now();
    }
  }catch(_){}
  if(!established&&!openedFromLivePlanner&&!hasLiveITBMOSurface()){
    const hadRegistered=(()=>{try{return Boolean(localStorage.getItem(SESSION_KEY))}catch(_){return false}})();
    if(hadRegistered)clearWorkspaceSessionLocal({broadcast:true});
  }
  try{sessionStorage.setItem(WORKSPACE_TAB_ESTABLISHED_KEY,'1')}catch(_){}
  markWorkspacePresence();
  if(plannerPresenceWatchTimer)clearInterval(plannerPresenceWatchTimer);
  plannerPresenceWatchTimer=setInterval(markWorkspacePresence,SURFACE_HEARTBEAT_MS);
  window.addEventListener('pagehide',()=>{if(plannerPresenceWatchTimer){clearInterval(plannerPresenceWatchTimer);plannerPresenceWatchTimer=null}removeWorkspacePresence()});
  window.addEventListener('pageshow',()=>{markWorkspacePresence();if(!plannerPresenceWatchTimer)plannerPresenceWatchTimer=setInterval(markWorkspacePresence,SURFACE_HEARTBEAT_MS)});
}

function getStoredSessionToken(){
  try{
    return String(
      sessionStorage.getItem(GUEST_SESSION_KEY) ||
      localStorage.getItem(SESSION_KEY) ||
      ''
    ).trim();
  }catch(_){ return ''; }
}

function setWorkspaceAuthMessage(message='',success=false){
  const el=$('#tw-auth-message');
  if(!el)return;
  el.textContent=String(message||'');
  el.classList.toggle('is-success',!!success);
}
function applyWorkspaceAuthCopy(){
  const set=(sel,value)=>{const el=$(sel);if(el)el.textContent=value;};
  set('#tw-auth-gate-kicker',t.authKicker);set('#tw-auth-gate-title',t.authTitle);set('#tw-auth-gate-copy',t.authCopy);
  set('#tw-auth-login-open',t.authLogin);set('#tw-auth-planner',t.authPlanner);set('#tw-auth-email-label',t.authEmail);set('#tw-auth-password-label',t.authPassword);
  set('#tw-auth-login-submit',t.authLogin);set('#tw-auth-login-cancel',t.authCancel);
}
function showWorkspaceAuthGate(message=''){
  const gate=$('#tw-auth-gate');
  if(!gate)return;
  applyWorkspaceAuthCopy();
  gate.hidden=false;
  document.body.classList.add('tw-auth-locked');
  if(message)setWorkspaceAuthMessage(message);
}
function hideWorkspaceAuthGate(){
  const gate=$('#tw-auth-gate');
  if(gate)gate.hidden=true;
  document.body.classList.remove('tw-auth-locked');
  const form=$('#tw-auth-login-form'),actions=$('#tw-auth-gate-actions');
  if(form)form.hidden=true;
  if(actions)actions.hidden=false;
  setWorkspaceAuthMessage('');
}
function broadcastWorkspaceAuth(state){
  try{localStorage.setItem(AUTH_SYNC_KEY,JSON.stringify({state:String(state||''),ts:Date.now()}))}catch(_){}
}
function storeWorkspaceSession(token,user){
  try{
    localStorage.setItem(SESSION_KEY,String(token||''));
    sessionStorage.removeItem(GUEST_SESSION_KEY);
    localStorage.setItem(AUTH_OWNER_KEY,'workspace');
    if(user&&typeof user==='object')localStorage.setItem(USER_CACHE_KEY,JSON.stringify(user));
    broadcastWorkspaceAuth('signed_in');
  }catch(_){}
}
function clearWorkspaceSessionLocal({broadcast=false}={}){
  try{localStorage.removeItem(SESSION_KEY)}catch(_){}
  try{sessionStorage.removeItem(GUEST_SESSION_KEY)}catch(_){}
  try{localStorage.removeItem(USER_CACHE_KEY)}catch(_){}
  try{sessionStorage.removeItem(USER_CACHE_KEY)}catch(_){}
  try{localStorage.removeItem(AUTH_OWNER_KEY)}catch(_){}
  if(broadcast)broadcastWorkspaceAuth('signed_out');
}
function enforcePlannerPresence(){ return true; }
function startPlannerPresenceWatch(){ initializeWorkspaceSessionLifecycle(); }

async function fetchTripWorkspaceResult(tripId){
  const token=getStoredSessionToken();
  if(!tripId||!token)return {ok:false,status:401,workspace:null};
  try{
    const response=await fetch('/api/trip',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'get',session_token:token,trip_id:tripId})});
    let payload={};try{payload=await response.json()}catch(_){}
    if(!response.ok||!payload?.ok||!payload?.trip)return {ok:false,status:response.status||500,workspace:null};
    const workspace=tripToWorkspace(payload.trip);
    return {ok:!!workspace,status:response.status,workspace};
  }catch(err){return {ok:false,status:0,workspace:null,error:err}}
}
function activeWorkspaceTripId(){
  const params=new URLSearchParams(location.search);
  return String(params.get('trip_id')||data?.trip_id||readSnapshot()?.trip_id||'').trim();
}
async function revalidateWorkspaceAccess({showErrors=false}={}){
  const token=getStoredSessionToken();
  if(!token){showWorkspaceAuthGate();return false}
  const tripId=activeWorkspaceTripId();
  if(!tripId){showWorkspaceAuthGate();return false}
  const result=await fetchTripWorkspaceResult(tripId);
  if(result.ok&&result.workspace){
    const snapshot=readSnapshot();
    data=chooseRicherWorkspace(snapshot,result.workspace,tripId);
    cacheWorkspaceSnapshot(data);
    hideWorkspaceAuthGate();
    return true;
  }
  if(result.status===401||result.status===403){
    clearWorkspaceSessionLocal();
    showWorkspaceAuthGate(showErrors?t.authInvalid:'');
    return false;
  }
  if(result.status===404){
    showWorkspaceAuthGate(showErrors?t.authAccessDenied:'');
    return false;
  }
  // Transient infrastructure failures do not destroy a previously valid session.
  if(showErrors)setWorkspaceAuthMessage(t.authConnection);
  return false;
}
async function signInFromWorkspace(event){
  event?.preventDefault?.();
  const email=String($('#tw-auth-email')?.value||'').trim().toLowerCase();
  const password=String($('#tw-auth-password')?.value||'');
  if(!email||!password){setWorkspaceAuthMessage(t.authRequired);return}
  const submit=$('#tw-auth-login-submit'),cancel=$('#tw-auth-login-cancel');
  if(submit)submit.disabled=true;if(cancel)cancel.disabled=true;
  setWorkspaceAuthMessage(t.authConnecting);
  try{
    const response=await fetch('/api/user',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'sign_in',email,password})});
    let payload={};try{payload=await response.json()}catch(_){}
    if(!response.ok||!payload?.ok||!payload?.session_token){setWorkspaceAuthMessage(t.authInvalid);return}
    storeWorkspaceSession(payload.session_token,payload.user||null);
    const ok=await revalidateWorkspaceAccess({showErrors:true});
    if(ok){
      if(data?.lang==='en'||data?.lang==='es'){
        setWorkspaceLanguage(data.lang);setText();applyWorkspaceAuthCopy();
      }
      if(!city){overview();loadTripPartnerOffers().catch(()=>{});scheduleWorkspaceContextPrewarm()}
    }
  }catch(err){console.warn('[WORKSPACE SIGN IN]',err);setWorkspaceAuthMessage(t.authConnection)}
  finally{if(submit)submit.disabled=false;if(cancel)cancel.disabled=false}
}
function setupWorkspaceAuthGate(){
  applyWorkspaceAuthCopy();
  const form=$('#tw-auth-login-form'),actions=$('#tw-auth-gate-actions');
  $('#tw-auth-login-open').onclick=()=>{if(actions)actions.hidden=true;if(form)form.hidden=false;setWorkspaceAuthMessage('');setTimeout(()=>$('#tw-auth-email')?.focus(),40)};
  $('#tw-auth-login-cancel').onclick=()=>{if(form)form.hidden=true;if(actions)actions.hidden=false;setWorkspaceAuthMessage('')};
  $('#tw-auth-planner').onclick=()=>{window.location.href=`./planner.html?lang=${encodeURIComponent(uiLang)}`};
  form?.addEventListener('submit',signInFromWorkspace);

  window.addEventListener('storage',async event=>{
    if(event.key!==SESSION_KEY&&event.key!==AUTH_SYNC_KEY&&event.key!==AUTH_OWNER_KEY&&event.key!==SURFACE_PRESENCE_KEY)return;
    let state='';
    if(event.key===AUTH_SYNC_KEY&&event.newValue){try{state=String(JSON.parse(event.newValue)?.state||'')}catch(_){}}
    const token=getStoredSessionToken();
    if(state==='signed_out'||(event.key===SESSION_KEY&&!event.newValue&&!token)){
      clearWorkspaceSessionLocal();showWorkspaceAuthGate();return;
    }
    if(event.key===SURFACE_PRESENCE_KEY||event.key===AUTH_OWNER_KEY){ if(!enforcePlannerPresence())return; }
    if(token&&(event.key===SESSION_KEY||state==='signed_in'||event.key===AUTH_OWNER_KEY))await revalidateWorkspaceAccess();
  });

  let lastValidation=0;
  const validateOnReturn=()=>{
    if(document.hidden)return;
    const now=Date.now();if(now-lastValidation<1500)return;lastValidation=now;
    if(!enforcePlannerPresence())return;
    if(!getStoredSessionToken()){showWorkspaceAuthGate();return}
    revalidateWorkspaceAccess().catch(()=>{});
  };
  window.addEventListener('focus',validateOnReturn);
  document.addEventListener('visibilitychange',validateOnReturn);
  startPlannerPresenceWatch();
}

function readSnapshot(){
  try{
    const parsed=JSON.parse(localStorage.getItem(KEY)||'null');
    return parsed && typeof parsed==='object' && !Array.isArray(parsed) ? parsed : null;
  }catch(_){ return null; }
}

function recoveryDateLabel(baseDate,dayNumber){
  const base=parseDate(baseDate),day=Number(dayNumber);
  if(!base||!Number.isFinite(day)||day<1)return'';
  const date=addDays(base,day-1),pad=value=>String(value).padStart(2,'0');
  return `${pad(date.getDate())}/${pad(date.getMonth()+1)}/${date.getFullYear()}`;
}

function checkpointPhysicalWorkspace(checkpoint,journeyStory){
  const sourceItineraries=(checkpoint?.itineraries&&typeof checkpoint.itineraries==='object')
    ? checkpoint.itineraries:{};
  const identity=globalThis.ITBMOWorkspaceIdentity.identity(journeyStory);
  const views=new Map();
  const ensure=(place,row={})=>{
    const resolved=identity.resolve(place,row),key=resolved.key;
    if(!resolved.city||!key)return null;
    if(!views.has(key))views.set(key,{city:resolved.city,physical_city:resolved.physical_city,country:resolved.country,countryCode:resolved.countryCode,dates:new Map(),source:'',reviews:new Map()});
    return views.get(key);
  };

  Object.entries(sourceItineraries).forEach(([sourceCity,itinerary])=>{
    const baseDate=itinerary?.baseDate||checkpoint?.city_meta?.[sourceCity]?.baseDate||'';
    Object.keys(itinerary?.byDay||{}).map(Number).filter(Number.isFinite).sort((a,b)=>a-b).forEach(dayNumber=>{
      const date=itinerary?.dateByDay?recoveryDateLabel(itinerary.dateByDay[dayNumber],1):recoveryDateLabel(baseDate,dayNumber);
      (Array.isArray(itinerary?.byDay?.[dayNumber])?itinerary.byDay[dayNumber]:[]).forEach(row=>{
        const context=row?.commerce_context||{};
        const sealed=String(row?.physical_location||context?.physical_destination||'').trim();
        const looksTransfer=String(context?.semantic_type||'').toUpperCase()==='TRANSPORT' ||
          String(row?.kind||'').toLowerCase()==='transport' || /^(traslado|transfer)\b/i.test(String(row?.activity||''));
        // This mirrors the Planner's physical Workspace rule: sealed activity
        // rows belong to their physical destination; an intercity transfer
        // belongs to its origin so the route continues naturally from there.
        const place=sealed || (looksTransfer?String(row?.from||'').trim():'');
        const view=ensure(place,row);
        if(!view||!date)return;
        if(!view.dates.has(date))view.dates.set(date,[]);
        view.dates.get(date).push({...row,physical_location:place,physical_country_code:view.countryCode||null,
          commerce_context:{...context,physical_destination:place}});
        const unitId=String(row.stay_unit_id||context.stay_unit_id||'');
        if(unitId)for(const entry of itinerary?.audit?.corridor_coverage||[]){
          if(String(entry.unit_id)!==unitId||Number(entry.day)!==dayNumber)continue;
          if(!view.reviews.has(date))view.reviews.set(date,new Map());
          view.reviews.get(date).set(JSON.stringify([unitId,entry.excursion_id]),{...entry,source_day:entry.source_day||entry.day,source_date:date});
        }
        if(!view.source)view.source=sourceCity;
      });
    });
  });

  const destinations=[],itineraries={},sourceMap={};
  [...views.values()].forEach(view=>{
    const dates=[...view.dates.keys()].sort((a,b)=>(parseDate(a)?.getTime?.()||0)-(parseDate(b)?.getTime?.()||0));
    if(!dates.length)return;
    const byDay={};dates.forEach((date,index)=>{byDay[index+1]=view.dates.get(date)||[]});
    destinations.push({city:view.city,physical_city:view.physical_city,country:view.country||'',countryCode:view.countryCode||'',days:dates.length,baseDate:dates[0]});
    const corridor_coverage=dates.flatMap((date,index)=>[...(view.reviews.get(date)?.values()||[])].map(entry=>({...entry,day:index+1})));
    itineraries[view.city]={baseDate:dates[0],currentDay:1,byDay,dateByDay:Object.fromEntries(dates.map((date,index)=>[index+1,date])),...(corridor_coverage.length?{audit:{corridor_coverage}}:{})};
    sourceMap[view.city]=view.source||view.city;
  });
  return {destinations,itineraries,source_map:sourceMap};
}

function workspaceCompleteness(workspace){
  if(!workspace||typeof workspace!=='object')return -1;
  const names=new Set();
  (workspace.destinations||[]).forEach(item=>{const key=normalizeWorkspaceEntity(item?.city);if(key)names.add(key)});
  Object.keys(workspace.itineraries||{}).forEach(name=>{const key=normalizeWorkspaceEntity(name);if(key)names.add(key)});
  let daysCount=0,rowCount=0;
  Object.values(workspace.itineraries||{}).forEach(itinerary=>{
    Object.values(itinerary?.byDay||{}).forEach(rows=>{daysCount+=1;rowCount+=Array.isArray(rows)?rows.length:0});
  });
  return names.size*1000000+daysCount*10000+rowCount;
}

function chooseRicherWorkspace(cached,recovered,tripId=''){
  const validCached=cached&&(!tripId||String(cached.trip_id||'')===String(tripId));
  if(!validCached)return recovered||null;
  if(!recovered)return cached;
  // A legacy cache that collapsed homonyms cannot win merely by counting extra city labels.
  const scoped=(recovered.destinations||[]).filter(d=>d.physical_city&&d.city!==d.physical_city);
  if(scoped.some(d=>!cached.itineraries?.[d.city])){
    const count=w=>Object.values(w.itineraries||{}).reduce((sum,it)=>sum+Object.values(it?.byDay||{}).reduce((n,rows)=>n+(Array.isArray(rows)?rows.length:0),0),0);
    if(count(recovered)>=count(cached))return recovered;
  }
  if(workspaceCompleteness(cached)<workspaceCompleteness(recovered))return recovered;
  // A richer old cache must not erase a newly recovered review from its own trip.
  const recoveredReviews=corridorReviewEntries(recovered);
  // Backfill an old cache only when each day's ordered activity identity matches.
  const updated={...(cached.itineraries||{})};
  let changed=false;
  const signature=it=>JSON.stringify(Object.entries(it?.byDay||{}).map(([day,rows])=>[day,(Array.isArray(rows)?rows:[]).map(row=>[row?.day,row?.stay_unit_id,row?.planning_window_id,row?.activity,row?.from,row?.to,row?.start,row?.end])]));
  for(const [city,it] of Object.entries(updated)){
    const fresh=recovered.itineraries?.[city];
    if(it?.dateByDay||!fresh?.dateByDay||signature(it)!==signature(fresh))continue;
    updated[city]={...it,dateByDay:{...fresh.dateByDay}};changed=true;
  }
  return changed||recoveredReviews.length?{...cached,...(changed?{itineraries:updated}:{}),...(recoveredReviews.length?{corridor_reviews:recoveredReviews}:{})}:cached;
}

function cacheWorkspaceSnapshot(workspace){
  if(!workspace)return;
  try{localStorage.setItem(KEY,JSON.stringify(workspace))}catch(_){}
}

function tripToWorkspace(trip){
  if(!trip?.id || trip.status!=='generated') return null;
  const checkpoint=(trip.itinerary_data && typeof trip.itinerary_data==='object')
    ? trip.itinerary_data
    : {};
  const itineraries=(checkpoint.itineraries && typeof checkpoint.itineraries==='object')
    ? checkpoint.itineraries
    : {};
  const cityMeta=(checkpoint.city_meta && typeof checkpoint.city_meta==='object')
    ? checkpoint.city_meta
    : {};
  const destinations=(Array.isArray(trip.destinations) ? trip.destinations : []).map(d=>({
    city:String(d?.city||'').trim(),
    country:String(d?.country||'').trim(),
    countryCode:String(d?.country_code||d?.countryCode||'').trim().toUpperCase(),
    days:Math.max(1,Number(d?.days||1)),
    baseDate:d?.base_date || d?.baseDate || null
  })).filter(d=>d.city);

  if(!destinations.length || !Object.keys(itineraries).length) return null;

  const plannerState=(checkpoint.planner_state && typeof checkpoint.planner_state==='object')
    ? checkpoint.planner_state
    : {};
  const tripLanguage=normalizeTripLanguage(plannerState.itineraryLang||plannerState.itinerary_lang||'');

  const model=plannerState.travelModelV2||plannerState.travel_model_v2||{};
  const rawStory=checkpoint.journey_story||model.trip_story||model.tripStory;
  const journeyStory=Array.isArray(rawStory?.stays)&&rawStory.stays.length
    ? {stays:rawStory.stays,start:rawStory.start,returnTrip:rawStory.returnTrip}:null;
  const recovered=checkpointPhysicalWorkspace(checkpoint,journeyStory);
  const existingCityCount=new Set([
    ...destinations.map(item=>normalizeWorkspaceEntity(item.city)),
    ...Object.keys(itineraries).map(normalizeWorkspaceEntity)
  ].filter(Boolean)).size;
  const useRecovered=recovered.destinations.length>existingCityCount||recovered.destinations.some(d=>d.physical_city&&d.city!==d.physical_city&&!itineraries[d.city]);
  const presentationDestinations=useRecovered?recovered.destinations:destinations;
  const presentationItineraries=useRecovered?recovered.itineraries:itineraries;
  const sourceDestinations=Array.isArray(journeyStory?.stays)
    ? journeyStory.stays.filter(stay=>!stay?.transitOnly).map(stay=>({
        city:String(stay?.place||'').trim(),country:String(stay?.country||'').trim(),
        days:Math.max(1,Number(stay?.days||1)),baseDate:stay?.startDate||null
      })).filter(item=>item.city)
    : destinations;

  return {
    schema_version:3,
    source:'trip_api',
    created_at:trip.generated_at || trip.updated_at || null,
    lang:trip.language==='en'?'en':'es',
    trip_language:tripLanguage,
    trip_id:trip.id,
    destinations:presentationDestinations,
    source_destinations:sourceDestinations,
    workspace_source_map:useRecovered?recovered.source_map:{},
    city_meta:cityMeta,
    itineraries:presentationItineraries,
    corridor_reviews:corridorReviewEntries({itineraries}),
    // V278: retain the paid journey boundaries on server-based workspace recovery.
    journey_story:(()=>{
      return journeyStory;
    })()
  };
}

async function fetchTripWorkspace(tripId){
  const result=await fetchTripWorkspaceResult(tripId);
  return result.ok?result.workspace:null;
}

function showEmpty(){
  $('#tw-overview').hidden=true;
  $('#tw-city').hidden=true;
  $('#tw-empty').hidden=false;
  const title=$('#tw-empty h1');
  const body=$('#tw-empty p');
  if(title) title.textContent=t.emptyT;
  if(body) body.textContent=t.emptyC;
}

function handoffToPlanner(){
  try{localStorage.setItem(PLANNER_OPEN_HANDOFF_KEY,JSON.stringify({trip_id:data?.trip_id||null,expires_at:Date.now()+120000}))}catch(_){}
}
function setupWorkspaceNavigation(){
  // Native same-tab links preserve browser Back/Forward. Capture the existing
  // trip before leaving and use the existing short Planner handoff.
  const preserve=event=>{
    if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
    cacheWorkspaceSnapshot(data);
    handoffToPlanner();
  };
  ['#tw-back-planner','#tw-home','.tw-brand'].forEach(selector=>$(selector)?.addEventListener('click',preserve));
}
function setupAllCitiesFloating(){
  const source=$('#tw-all-cities');
  const floating=$('#tw-floating-all-cities');
  if(!source||!floating)return;

  const update=()=>{
    if($('#tw-city')?.hidden){
      floating.hidden=true;
      floating.classList.remove('is-visible');
      return;
    }
    const topbar=document.querySelector('.tw-topbar');
    const threshold=(topbar?.offsetHeight||82)+14;
    const rect=source.getBoundingClientRect();
    const shouldShow=rect.bottom < threshold;
    floating.hidden=!shouldShow;
    floating.classList.toggle('is-visible',shouldShow);
  };

  floating.onclick=()=>{
    floating.hidden=true;
    floating.classList.remove('is-visible');
    overview();
  };

  window.addEventListener('scroll',update,{passive:true});
  window.addEventListener('resize',update);
  window.addEventListener('tw:city-entered',()=>requestAnimationFrame(update));
  window.addEventListener('tw:overview-opened',update);
  requestAnimationFrame(update);
}

function setupPrepareFloating(){
  const source=$('#tw-mode-prepare');
  const floating=$('#tw-floating-prepare');
  if(!source||!floating)return;

  const update=()=>{
    if($('#tw-city')?.hidden || mode==='prepare'){
      floating.hidden=true;
      floating.classList.remove('is-visible');
      return;
    }
    const topbar=document.querySelector('.tw-topbar');
    const threshold=(topbar?.offsetHeight||82)+14;
    const rect=source.getBoundingClientRect();
    const shouldShow=rect.bottom < threshold;
    floating.hidden=!shouldShow;
    floating.classList.toggle('is-visible',shouldShow);
  };

  floating.onclick=()=>{
    mode='prepare';
    renderCity();
    floating.hidden=true;
    floating.classList.remove('is-visible');
    window.ITBMOFoundation?.track('floating_prepare_clicked',{destination:city||'',language:lang,trip_id:data?.trip_id||''});
    requestAnimationFrame(()=>window.scrollTo({top:0,behavior:'smooth'}));
  };

  window.addEventListener('scroll',update,{passive:true});
  window.addEventListener('resize',update);
  window.addEventListener('tw:city-entered',()=>requestAnimationFrame(update));
  window.addEventListener('tw:overview-opened',update);
  window.addEventListener('tw:prepare-mode-changed',update);
  requestAnimationFrame(update);
}

async function boot(){
  const params=new URLSearchParams(location.search);
  const requestedTripId=String(params.get('trip_id') || '').trim();
  const cached=readSnapshot();

  setWorkspaceLanguage(cached?.lang==='en'?'en':'es');
  setText();
  setupWorkspaceNavigation();
  setupWorkspaceAuthGate();

  const status=$('#tw-status-label');
  if(status) status.textContent=t.loading;

  if(!getStoredSessionToken()) consumeGuestWorkspaceHandoff();
  const token=getStoredSessionToken();
  if(!token){
    data=(requestedTripId && cached?.trip_id===requestedTripId) ? cached : (!requestedTripId?cached:null);
    showWorkspaceAuthGate();
  }else if(requestedTripId){
    // The Planner handoff is the authoritative presentation model because it
    // is already split by the travel compiler into every physical stay
    // (main city + route destinations). The API checkpoint keeps generation
    // units by main destination and must not collapse this richer view.
    try{
      const recovered=await fetchTripWorkspace(requestedTripId);
      data=chooseRicherWorkspace(cached,recovered,requestedTripId);
      cacheWorkspaceSnapshot(data);
    }catch(err){
      console.warn('[TRIP WORKSPACE FETCH]',err);
      data=(cached?.trip_id===requestedTripId)?cached:null;
    }
    if(!data) showWorkspaceAuthGate();
  }else if(cached?.trip_id){
    data=cached;
    fetchTripWorkspace(cached.trip_id).catch(err=>console.warn('[TRIP WORKSPACE REVALIDATE]',err));
  }else{
    data=null;
  }

  if(data?.lang==='en' || data?.lang==='es'){
    setWorkspaceLanguage(data.lang);
    setText();
  }

  $('#tw-all-cities').onclick=overview;const essentialsCta=$('#tw-overview-essentials-cta');if(essentialsCta)essentialsCta.onclick=()=>{const target=$('#tw-trip-wide');if(target)target.scrollIntoView({behavior:'smooth',block:'start'});window.ITBMOFoundation?.track('trip_essentials_cta_clicked',{language:lang,trip_id:data?.trip_id||''});};
  $('#tw-mode-itinerary').onclick=()=>{if(!city||!days(city).length)return;mode='itinerary';renderCity()};
  $('#tw-mode-prepare').onclick=()=>{mode='prepare';renderCity()};
  window.addEventListener('tw:open-city',event=>{
    const requested=String(event?.detail?.city||'').trim();
    const match=cities().find(candidate=>sameWorkspaceEntity(candidate,requested));
    if(match)enter(match);
  });

  if(!data || !data.itineraries || !cities().length){
    showEmpty();
    return;
  }

  if(status) status.textContent=t.ready;
  window.ITBMOFoundation?.track('workspace_opened',{city_count:cities().length,language:lang});
  setupAllCitiesFloating();setupPrepareFloating();
  overview();
  loadTripPartnerOffers().catch(()=>{});
  scheduleWorkspaceContextPrewarm();
}

boot();
})();


