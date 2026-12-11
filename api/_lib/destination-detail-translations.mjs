// Preview-only guide dictionary. English source text is kept intact in Main.
// Each row: original | German | French | Brazilian Portuguese | Italian.
const rows = block => block.trim().split('\n').map(line => line.split('|'));
export const detailRows = rows(`
Argentina|Argentinien|Argentine|Argentina|Argentina
Istanbul|Istanbul|Istanbul|Istambul|Istanbul
Santorini|Santorin|Santorin|Santorini|Santorini
Suggested stay|Empfohlener Aufenthalt|Durée conseillée|Estadia sugerida|Soggiorno consigliato
Best window|Beste Reisezeit|Période idéale|Melhor época|Periodo migliore
Essential experiences|Unvergessliche Erlebnisse|Expériences incontournables|Experiências essenciais|Esperienze imperdibili
They do not all have to fit into one trip. Choose according to season, group energy and available bookings.|Nicht alles muss in eine einzige Reise passen. Wähle nach Jahreszeit, Energie der Gruppe und verfügbaren Buchungen.|Tout ne doit pas tenir dans un seul voyage. Choisissez selon la saison, l’énergie du groupe et les réservations disponibles.|Nem tudo precisa caber em uma única viagem. Escolha conforme a estação, a energia do grupo e as reservas disponíveis.|Non è necessario includere tutto in un solo viaggio. Scegli in base alla stagione, alle energie del gruppo e alle prenotazioni disponibili.
How to organize your days|So organisierst du deine Tage|Comment organiser vos journées|Como organizar seus dias|Come organizzare le giornate
ITBMO tip:|ITBMO-Tipp:|Conseil ITBMO :|Dica da ITBMO:|Consiglio ITBMO:
Frequently asked questions|Häufig gestellte Fragen|Questions fréquentes|Perguntas frequentes|Domande frequenti
Yes. Add dates, hours, interests, accommodation and day trips so ITBMO can build a personalized route.|Ja. Füge Daten, Uhrzeiten, Interessen, Unterkünfte und Tagesausflüge hinzu, damit ITBMO eine persönliche Route erstellt.|Oui. Ajoutez vos dates, horaires, centres d’intérêt, hébergements et excursions pour qu’ITBMO crée un itinéraire personnalisé.|Sim. Adicione datas, horários, interesses, hospedagem e bate-voltas para a ITBMO montar um roteiro personalizado.|Sì. Aggiungi date, orari, interessi, alloggi ed escursioni in giornata affinché ITBMO crei un itinerario personalizzato.
Explore more destinations|Weitere Reiseziele entdecken|Explorer d’autres destinations|Explorar mais destinos|Esplora altre destinazioni
Travel resources|Reiseressourcen|Ressources de voyage|Recursos de viagem|Risorse di viaggio
How ITBMO works|So funktioniert ITBMO|Comment fonctionne ITBMO|Como funciona a ITBMO|Come funziona ITBMO
NEARBY|IN DER NÄHE|À PROXIMITÉ|NAS PROXIMIDADES|NEI DINTORNI
Ideas to extend the route|Ideen zur Erweiterung der Route|Idées pour prolonger l’itinéraire|Ideias para ampliar o roteiro|Idee per ampliare l’itinerario
YOUR TRIP|DEINE REISE|VOTRE VOYAGE|SUA VIAGEM|IL TUO VIAGGIO
Add your dates, interests, day trips and times. The current price is confirmed before generation.|Füge deine Daten, Interessen, Tagesausflüge und Uhrzeiten hinzu. Der aktuelle Preis wird vor der Erstellung bestätigt.|Ajoutez vos dates, centres d’intérêt, excursions et horaires. Le tarif en vigueur est confirmé avant la génération.|Adicione datas, interesses, bate-voltas e horários. O preço atual é confirmado antes da geração.|Aggiungi date, interessi, escursioni e orari. Il prezzo attuale viene confermato prima della generazione.
Summer for hiking; winter for snow|Sommer zum Wandern; Winter für Schnee|Été pour la randonnée ; hiver pour la neige|Verão para trilhas; inverno para neve|Estate per le escursioni; inverno per la neve
October–April|Oktober–April|Octobre–avril|Outubro–abril|Ottobre–aprile
June–September or winter for northern lights|Juni–September oder Winter für Polarlichter|Juin–septembre ou hiver pour les aurores boréales|Junho–setembro ou inverno para auroras boreais|Giugno–settembre o inverno per le aurore boreali
April–May and September–October|April–Mai und September–Oktober|Avril–mai et septembre–octobre|Abril–maio e setembro–outubro|Aprile–maggio e settembre–ottobre
April–June and September–October|April–Juni und September–Oktober|Avril–juin et septembre–octobre|Abril–junho e setembro–outubro|Aprile–giugno e settembre–ottobre
November–March|November–März|Novembre–mars|Novembro–março|Novembre–marzo
May–October for milder weather|Mai–Oktober für milderes Wetter|Mai–octobre pour un temps plus doux|Maio–outubro para clima mais ameno|Maggio–ottobre per un clima più mite
May–June and September|Mai–Juni und September|Mai–juin et septembre|Maio–junho e setembro|Maggio–giugno e settembre
September–March for northern lights|September–März für Polarlichter|Septembre–mars pour les aurores boréales|Setembro–março para auroras boreais|Settembre–marzo per le aurore boreali
Lakes, mountains and scenic drives|Seen, Berge und Panoramastraßen|Lacs, montagnes et routes panoramiques|Lagos, montanhas e estradas panorâmicas|Laghi, montagne e strade panoramiche
Civic Center and chocolate shops|Centro Cívico und Schokoladengeschäfte|Centre civique et chocolateries|Centro Cívico e chocolaterias|Centro civico e cioccolaterie
Cerro Catedral or hiking trails|Cerro Catedral oder Wanderwege|Cerro Catedral ou sentiers de randonnée|Cerro Catedral ou trilhas|Cerro Catedral o sentieri escursionistici
Seven Lakes Route|Sieben-Seen-Route|Route des Sept Lacs|Rota dos Sete Lagos|Strada dei Sette Laghi
Separate full-day excursions from city stops and confirm driving conditions during snow season.|Trenne Ganztagesausflüge von Stadtbesuchen und prüfe die Straßenverhältnisse in der Schneesaison.|Séparez les excursions d’une journée entière des visites en ville et vérifiez les conditions de circulation pendant la saison des neiges.|Separe os passeios de dia inteiro das visitas urbanas e confirme as condições das estradas na temporada de neve.|Separa le escursioni di un’intera giornata dalle visite in città e verifica le condizioni stradali nella stagione della neve.
Archaeology, the Nile and cities|Archäologie, Nil und Städte|Archéologie, Nil et villes|Arqueologia, Nilo e cidades|Archeologia, Nilo e città
Giza Pyramids and Saqqara|Pyramiden von Gizeh und Sakkara|Pyramides de Gizeh et Saqqarah|Pirâmides de Gizé e Saqqara|Piramidi di Giza e Saqqara
Cairo museums|Museen in Kairo|Musées du Caire|Museus do Cairo|Musei del Cairo
Luxor temples and tombs|Tempel und Gräber von Luxor|Temples et tombeaux de Louxor|Templos e túmulos de Luxor|Templi e tombe di Luxor
Aswan and Abu Simbel|Assuan und Abu Simbel|Assouan et Abou Simbel|Assuã e Abu Simbel|Assuan e Abu Simbel
Alexandria|Alexandria|Alexandrie|Alexandria|Alessandria
Red Sea|Rotes Meer|Mer Rouge|Mar Vermelho|Mar Rosso
White Desert|Weiße Wüste|Désert blanc|Deserto Branco|Deserto Bianco
Protect cooler hours, coordinate guides and transfers and verify official conditions before travel.|Nutze die kühleren Stunden, koordiniere Reiseleitung und Transfers und prüfe offizielle Bedingungen vor der Reise.|Privilégiez les heures fraîches, coordonnez guides et transferts et vérifiez les conditions officielles avant le départ.|Priorize os horários mais frescos, coordene guias e deslocamentos e confira as orientações oficiais antes de viajar.|Privilegia le ore più fresche, coordina guide e trasferimenti e verifica le condizioni ufficiali prima di partire.
Road trips, nature and weather|Autoreisen, Natur und Wetter|Circuits en voiture, nature et météo|Viagens de carro, natureza e clima|Viaggi in auto, natura e meteo
Golden Circle|Goldener Kreis|Cercle d’Or|Círculo Dourado|Circolo d’Oro
South Coast and waterfalls|Südküste und Wasserfälle|Côte sud et cascades|Costa Sul e cachoeiras|Costa meridionale e cascate
Snæfellsnes Peninsula|Halbinsel Snæfellsnes|Péninsule de Snæfellsnes|Península de Snæfellsnes|Penisola di Snæfellsnes
Reykjanes and geothermal baths|Reykjanes und Thermalbäder|Reykjanes et bains géothermiques|Reykjanes e banhos geotérmicos|Reykjanes e bagni geotermici
Westfjords|Westfjorde|Fjords de l’Ouest|Fiordes Ocidentais|Fiordi occidentali
Keep weather margins, avoid consecutive heavy tours and never treat northern lights as a quick stop.|Plane Wetterpuffer, vermeide anstrengende Touren an aufeinanderfolgenden Tagen und behandle Polarlichter nie als kurzen Zwischenstopp.|Prévoyez des marges pour la météo, évitez les excursions exigeantes consécutives et ne réduisez jamais les aurores boréales à un arrêt rapide.|Reserve margens para o clima, evite passeios pesados em dias consecutivos e nunca trate as auroras boreais como uma parada rápida.|Prevedi margini per il meteo, evita escursioni impegnative consecutive e non considerare mai le aurore boreali una sosta veloce.
Empires, bazaars and the Bosphorus|Reiche, Basare und der Bosporus|Empires, bazars et Bosphore|Impérios, bazares e Bósforo|Imperi, bazar e Bosforo
Hagia Sophia and Blue Mosque|Hagia Sophia und Blaue Moschee|Sainte-Sophie et Mosquée bleue|Santa Sofia e Mesquita Azul|Santa Sofia e Moschea Blu
Topkapı Palace|Topkapı-Palast|Palais de Topkapı|Palácio de Topkapı|Palazzo Topkapı
Grand Bazaar and Spice Bazaar|Großer Basar und Gewürzbasar|Grand Bazar et Bazar aux épices|Grande Bazar e Bazar das Especiarias|Gran Bazar e Bazar delle Spezie
Bosphorus ferry|Bosporusfähre|Ferry sur le Bosphore|Balsa pelo Bósforo|Traghetto sul Bosforo
Princes’ Islands|Prinzeninseln|Îles des Princes|Ilhas dos Príncipes|Isole dei Principi
Use ferries as transport and experience; avoid crossing continents repeatedly in one day.|Nutze Fähren als Verkehrsmittel und Erlebnis; vermeide mehrfache Kontinentwechsel an einem Tag.|Utilisez les ferries comme transport et expérience ; évitez de changer de continent à plusieurs reprises dans la journée.|Use as balsas como transporte e experiência; evite cruzar os continentes repetidamente no mesmo dia.|Usa i traghetti come trasporto ed esperienza; evita di attraversare più volte i continenti nello stesso giorno.
Neighborhoods, art and food|Stadtviertel, Kunst und Kulinarik|Quartiers, art et gastronomie|Bairros, arte e gastronomia|Quartieri, arte e gastronomia
Île de la Cité and the Seine|Île de la Cité und die Seine|Île de la Cité et la Seine|Île de la Cité e o Sena|Île de la Cité e la Senna
The Louvre or Musée d’Orsay|Louvre oder Musée d’Orsay|Le Louvre ou le musée d’Orsay|Louvre ou Musée d’Orsay|Louvre o Musée d’Orsay
Eiffel Tower and Trocadéro|Eiffelturm und Trocadéro|Tour Eiffel et Trocadéro|Torre Eiffel e Trocadéro|Torre Eiffel e Trocadéro
Montmartre and its streets|Montmartre und seine Straßen|Montmartre et ses rues|Montmartre e suas ruas|Montmartre e le sue strade
Book major museums for a fixed time and group each day by riverbank and neighborhood.|Buche große Museen für feste Uhrzeiten und plane die Tage nach Seineufer und Stadtviertel.|Réservez les grands musées à heure fixe et regroupez vos visites par rive et quartier.|Reserve os principais museus com horário marcado e organize cada dia por margem do Sena e bairro.|Prenota i musei principali a orari fissi e organizza ogni giorno per riva della Senna e quartiere.
Trekking, glaciers and long distances|Trekking, Gletscher und weite Entfernungen|Randonnée, glaciers et longues distances|Trilhas, geleiras e longas distâncias|Trekking, ghiacciai e lunghe distanze
Perito Moreno Glacier|Perito-Moreno-Gletscher|Glacier Perito Moreno|Geleira Perito Moreno|Ghiacciaio Perito Moreno
El Chaltén trails|Wanderwege in El Chaltén|Sentiers d’El Chaltén|Trilhas de El Chaltén|Sentieri di El Chaltén
Beagle Channel or Tierra del Fuego|Beagle-Kanal oder Feuerland|Canal Beagle ou Terre de Feu|Canal de Beagle ou Terra do Fogo|Canale di Beagle o Terra del Fuoco
Do not use “Patagonia” as one base: define towns, borders, buses or flights and recovery days.|Betrachte „Patagonien“ nicht als einzigen Ausgangsort: plane Orte, Grenzen, Busse oder Flüge sowie Erholungstage.|Ne prenez pas « Patagonie » comme base unique : définissez villes, frontières, bus ou vols et jours de récupération.|Não use a "Patagônia" como uma única base: defina cidades, fronteiras, ônibus ou voos e dias de descanso.|Non usare la «Patagonia» come base unica: definisci città, confini, autobus o voli e giorni di recupero.
Viewpoints, beaches and culture|Aussichtspunkte, Strände und Kultur|Belvédères, plages et culture|Mirantes, praias e cultura|Belvedere, spiagge e cultura
Christ the Redeemer|Christusstatue|Christ Rédempteur|Cristo Redentor|Cristo Redentore
Sugarloaf Mountain|Zuckerhut|Pain de Sucre|Pão de Açúcar|Pan di Zucchero
Ipanema and Copacabana|Ipanema und Copacabana|Ipanema et Copacabana|Ipanema e Copacabana|Ipanema e Copacabana
Santa Teresa and Lapa|Santa Teresa und Lapa|Santa Teresa et Lapa|Santa Teresa e Lapa|Santa Teresa e Lapa
Schedule viewpoints flexibly around cloud cover and confirm current local safety advice.|Plane Aussichtspunkte flexibel nach Bewölkung und prüfe aktuelle örtliche Sicherheitshinweise.|Planifiez les belvédères en fonction de la couverture nuageuse et vérifiez les conseils de sécurité locaux en vigueur.|Planeje os mirantes de forma flexível conforme a nebulosidade e confirme as orientações locais de segurança atualizadas.|Pianifica i belvedere in modo flessibile in base alle nuvole e verifica le indicazioni locali di sicurezza aggiornate.
History, piazzas and food|Geschichte, Plätze und Kulinarik|Histoire, places et gastronomie|História, praças e gastronomia|Storia, piazze e gastronomia
Colosseum, Forum and Palatine|Kolosseum, Forum und Palatin|Colisée, Forum et Palatin|Coliseu, Fórum e Palatino|Colosseo, Foro e Palatino
Vatican and St Peter’s|Vatikan und Petersdom|Vatican et basilique Saint-Pierre|Vaticano e Basílica de São Pedro|Vaticano e Basilica di San Pietro
Pantheon and Piazza Navona|Pantheon und Piazza Navona|Panthéon et Piazza Navona|Panteão e Piazza Navona|Pantheon e Piazza Navona
Trastevere at sunset|Trastevere bei Sonnenuntergang|Trastevere au coucher du soleil|Trastevere ao pôr do sol|Trastevere al tramonto
Do not combine the Colosseum and Vatican in one day; each deserves time and a separate booking.|Kombiniere Kolosseum und Vatikan nicht an einem Tag; beide verdienen Zeit und eine separate Buchung.|Ne combinez pas Colisée et Vatican le même jour ; chacun mérite du temps et une réservation distincte.|Não combine Coliseu e Vaticano no mesmo dia; cada um merece tempo e uma reserva separada.|Non combinare Colosseo e Vaticano nello stesso giorno; ciascuno merita tempo e una prenotazione separata.
Caldera, villages and sea|Caldera, Dörfer und Meer|Caldeira, villages et mer|Caldeira, vilarejos e mar|Caldera, villaggi e mare
Fira–Oia trail|Wanderweg Fira–Oia|Sentier Fira–Oia|Trilha Fira–Oia|Sentiero Fira–Oia
Oia early or at sunset|Oia früh oder zum Sonnenuntergang|Oia tôt ou au coucher du soleil|Oia cedo ou ao pôr do sol|Oia al mattino presto o al tramonto
Akrotiri and Red Beach|Akrotiri und Roter Strand|Akrotiri et plage Rouge|Akrotiri e Praia Vermelha|Akrotiri e Spiaggia Rossa
Pyrgos and Megalochori|Pyrgos und Megalochori|Pyrgos et Megalochori|Pyrgos e Megalochori|Pyrgos e Megalochori
Staying outside Oia can improve value and mobility; plan sunset without sacrificing the whole day.|Eine Unterkunft außerhalb von Oia kann günstiger und praktischer sein; plane den Sonnenuntergang, ohne den ganzen Tag zu opfern.|Séjourner hors d’Oia peut améliorer le rapport qualité-prix et la mobilité ; prévoyez le coucher du soleil sans sacrifier toute la journée.|Hospedar-se fora de Oia pode melhorar o custo-benefício e a mobilidade; planeje o pôr do sol sem sacrificar o dia inteiro.|Soggiornare fuori Oia può migliorare il rapporto qualità-prezzo e la mobilità; pianifica il tramonto senza sacrificare l’intera giornata.
Arctic, northern lights and fjords|Arktis, Polarlichter und Fjorde|Arctique, aurores boréales et fjords|Ártico, auroras boreais e fiordes|Artico, aurore boreali e fiordi
City center and Arctic Cathedral|Stadtzentrum und Eismeerkathedrale|Centre-ville et cathédrale arctique|Centro e Catedral do Ártico|Centro città e Cattedrale dell’Artico
Fjellheisen cable car|Fjellheisen-Seilbahn|Téléphérique Fjellheisen|Teleférico Fjellheisen|Funivia Fjellheisen
Northern lights outing|Polarlichtausflug|Excursion aux aurores boréales|Passeio para ver auroras boreais|Escursione per l’aurora boreale
Fjords or winter experience|Fjorde oder Wintererlebnis|Fjords ou expérience hivernale|Fiordes ou experiência de inverno|Fiordi o esperienza invernale
Lyngen Alps|Lyngenalpen|Alpes de Lyngen|Alpes de Lyngen|Alpi di Lyngen
After a long night outing, start the next day later and avoid another demanding schedule.|Beginne nach einem langen Nachtausflug den nächsten Tag später und vermeide ein weiteres anstrengendes Programm.|Après une longue excursion nocturne, commencez plus tard le lendemain et évitez un autre programme exigeant.|Depois de um passeio noturno longo, comece mais tarde no dia seguinte e evite outra programação exigente.|Dopo una lunga escursione notturna, inizia più tardi il giorno seguente ed evita un altro programma impegnativo.
`);
const detailPlaces = {
  Bariloche:['in Bariloche','à Bariloche','em Bariloche','a Bariloche'], Egypt:['in Ägypten','en Égypte','no Egito','in Egitto'], Iceland:['in Island','en Islande','na Islândia','in Islanda'], Istanbul:['in Istanbul','à Istanbul','em Istambul','a Istanbul'], Paris:['in Paris','à Paris','em Paris','a Parigi'], Patagonia:['in Patagonien','en Patagonie','na Patagônia','in Patagonia'], 'Rio de Janeiro':['in Rio de Janeiro','à Rio de Janeiro','no Rio de Janeiro','a Rio de Janeiro'], Rome:['in Rom','à Rome','em Roma','a Roma'], Santorini:['auf Santorin','à Santorin','em Santorini','a Santorini'], 'Tromsø':['in Tromsø','à Tromsø','em Tromsø','a Tromsø']
};
export const placeContexts=detailPlaces;
export const guideNames=Object.keys(detailPlaces);
export function detailDictionary(base, lang, name, dayRange, season, description) {
  const at=['de','fr','pt-BR','it'].indexOf(lang), t=k=>base.get(k)||k, loc=t(name), place=detailPlaces[name]?.[at];
  const put=(k,...values)=>base.set(k,values[at]);
  if(!place||at<0)return base;
  put(`Things to do in ${name} and how to plan your trip | ITBMO`, `Sehenswürdigkeiten ${place} und Reiseplanung | ITBMO`, `Que faire ${place} et comment préparer votre voyage | ITBMO`, `O que fazer ${place} e como planejar sua viagem | ITBMO`, `Cosa fare ${place} e come pianificare il viaggio | ITBMO`);
  put(`Practical ${name} guide: how many days, best season, essential places, nearby trips and how to build a personalized route.`,`Praktischer Reiseführer ${place}: Reisedauer, beste Reisezeit, wichtige Orte, Ausflüge und eine persönliche Route.`,`Guide pratique ${place} : durée, meilleure saison, lieux incontournables, excursions et itinéraire personnalisé.`,`Guia prático ${place}: quantos dias, melhor época, lugares essenciais, passeios próximos e como montar um roteiro personalizado.`,`Guida pratica ${place}: durata, stagione migliore, luoghi imperdibili, escursioni e itinerario personalizzato.`);
  put(`Suggested stay · ${dayRange} days`,`Empfohlener Aufenthalt · ${dayRange} Tage`,`Durée conseillée · ${dayRange} jours`,`Estadia sugerida · ${dayRange} dias`,`Soggiorno consigliato · ${dayRange} giorni`);
  base.set(`Best window · ${season}`,`${t('Best window')} · ${t(season)}`);
  put(`How to think about a trip to ${name}`,`So planst du deine Reise ${place}`,`Comment préparer un voyage ${place}`,`Como planejar uma viagem ${place}`,`Come organizzare un viaggio ${place}`);
  put(description+' The goal is not to accumulate places, but to order areas, bookings and transfers so useful time is protected. ITBMO can adapt that structure to your actual arrival, accommodation, pace and priorities.',`${t(description)} Ziel ist nicht, möglichst viele Orte zu sammeln, sondern Bereiche, Buchungen und Transfers sinnvoll anzuordnen und wertvolle Zeit zu schützen. ITBMO passt den Plan an deine tatsächliche Ankunft, Unterkunft, dein Tempo und deine Prioritäten an.`,`${t(description)} L’objectif n’est pas d’accumuler les lieux, mais d’organiser zones, réservations et transferts pour préserver le temps utile. ITBMO adapte cette structure à votre arrivée, hébergement, rythme et priorités.`,`${t(description)} O objetivo não é acumular lugares, mas organizar regiões, reservas e deslocamentos para aproveitar melhor o tempo. A ITBMO adapta essa estrutura à sua chegada, hospedagem, ritmo e prioridades.`,`${t(description)} L’obiettivo non è accumulare luoghi, ma organizzare zone, prenotazioni e spostamenti per tutelare il tempo utile. ITBMO adatta questa struttura al tuo arrivo, alloggio, ritmo e priorità.`);
  const duration=`A ${dayRange}-day stay is a reasonable starting point. Place fixed-time activities first, then group everything else by proximity. Avoid repeated transfers and allow room for meals, weather and rest.`;
  put(duration,`Ein Aufenthalt von ${dayRange} Tagen ist ein sinnvoller Ausgangspunkt. Plane zuerst Aktivitäten mit festen Uhrzeiten und gruppiere den Rest nach Nähe. Vermeide wiederholte Wege und lasse Zeit für Mahlzeiten, Wetter und Ruhe.`,`Un séjour de ${dayRange} jours est un point de départ raisonnable. Placez d’abord les activités à horaires fixes, puis regroupez les autres par proximité. Évitez les trajets répétés et prévoyez du temps pour les repas, la météo et le repos.`,`Uma estadia de ${dayRange} dias é um bom ponto de partida. Coloque primeiro as atividades com horário marcado e agrupe as demais por proximidade. Evite deslocamentos repetidos e reserve tempo para refeições, clima e descanso.`,`Un soggiorno di ${dayRange} giorni è un punto di partenza ragionevole. Inserisci prima le attività a orario fisso, poi raggruppa le altre per vicinanza. Evita spostamenti ripetuti e lascia spazio per pasti, meteo e riposo.`);
  put(`How many days should I spend in ${name}?`,`Wie viele Tage sollte ich ${place} verbringen?`,`Combien de jours prévoir ${place} ?`,`Quantos dias devo passar ${place}?`,`Quanti giorni dovrei trascorrere ${place}?`);
  put(`As a reference, ${dayRange} days allow you to combine the main highlights at a reasonable pace. Your final duration depends on transfers and interests.`,`Als Richtwert kannst du in ${dayRange} Tagen die wichtigsten Sehenswürdigkeiten in einem angenehmen Tempo kombinieren. Die endgültige Dauer hängt von Transfers und Interessen ab.`,`À titre indicatif, ${dayRange} jours permettent de combiner les principaux incontournables à un rythme raisonnable. La durée finale dépend de vos déplacements et centres d’intérêt.`,`Como referência, ${dayRange} dias permitem combinar os principais destaques em um ritmo razoável. A duração final depende dos deslocamentos e interesses.`,`Come riferimento, ${dayRange} giorni consentono di combinare le principali attrazioni a un ritmo ragionevole. La durata finale dipende da spostamenti e interessi.`);
  put(`What is the best time to visit ${name}?`,`Wann ist die beste Reisezeit ${place}?`,`Quelle est la meilleure période ${place} ?`,`Qual é a melhor época para viajar ${place}?`,`Qual è il periodo migliore per un viaggio ${place}?`);
  put(`A common window is ${season}, although weather, demand and activities vary. Always confirm conditions for your dates.`,`Eine übliche Reisezeit ist ${t(season)}, wobei Wetter, Nachfrage und Aktivitäten variieren. Prüfe immer die Bedingungen für deine Reisedaten.`,`Une période courante est ${t(season)}, bien que météo, demande et activités varient. Vérifiez toujours les conditions à vos dates.`,`Uma época comum é ${t(season)}, embora clima, demanda e atividades variem. Sempre confirme as condições nas suas datas.`,`Un periodo comune è ${t(season)}, anche se meteo, domanda e attività variano. Verifica sempre le condizioni per le tue date.`);
  put(`Can ITBMO organize a personalized route in ${name}?`,`Kann ITBMO eine persönliche Route ${place} erstellen?`,`ITBMO peut-il organiser un itinéraire personnalisé ${place} ?`,`A ITBMO pode organizar um roteiro personalizado ${place}?`,`ITBMO può organizzare un itinerario personalizzato ${place}?`);
  put(`Turn ${name} into your route`,`Mach ${loc} zu deiner Route`,`Créez votre itinéraire ${place}`,`Personalize seu roteiro ${place}`,`Crea il tuo itinerario ${place}`);
  return base;
}
