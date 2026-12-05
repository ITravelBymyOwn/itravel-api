(function (root) {
  'use strict';

  const languages = ['de', 'fr', 'pt-BR', 'it'];
  const rows = {
    itinerary: ['Reiseplan', 'Itinéraire', 'Itinerário', 'Itinerario'],
    tagline: ['Deine Reise. Dein Stil. Eine Route für dich.', 'Votre voyage. Votre style. Un parcours conçu pour vous.', 'Sua viagem. Seu estilo. Um roteiro feito para você.', 'Il tuo viaggio. Il tuo stile. Un percorso pensato per te.'],
    hours: ['ÖFFNUNGSZEITEN UND DURCHFÜHRBARKEIT VOR DER BUCHUNG PRÜFEN.', 'VÉRIFIEZ LES HORAIRES ET LA FAISABILITÉ AVANT DE RÉSERVER.', 'CONFIRA OS HORÁRIOS E A VIABILIDADE ANTES DE RESERVAR.', 'VERIFICA ORARI E FATTIBILITÀ PRIMA DI PRENOTARE.'],
    day: ['Tag', 'Jour', 'Dia', 'Giorno'],
    roundtrip: ['HIN UND ZURÜCK · TAGESAUSFLUG', 'ALLER-RETOUR · EXCURSION', 'IDA E VOLTA · PASSEIO', 'ANDATA E RITORNO · ESCURSIONE'],
    aurora: ['POLARLICHTREGION UND -SAISON', 'ZONE ET SAISON DES AURORES', 'REGIÃO E ÉPOCA DAS AURORAS', 'ZONA E STAGIONE DELLE AURORE'],
    auroraNote: ['Polarlichter sind nicht garantiert. Sie hängen von klarem Himmel, Bewölkung und geomagnetischer Aktivität ab. Bei ungünstigen Bedingungen kommt eine andere geeignete Nacht oder eine flexible geführte Tour infrage.', 'Les aurores boréales ne sont jamais garanties. Elles dépendent du ciel dégagé, de la nébulosité et de l’activité géomagnétique. Si les conditions sont défavorables, envisagez une autre nuit propice ou une sortie guidée au parcours adaptable.', 'A observação de auroras boreais nunca é garantida. Depende de céu limpo, nebulosidade e atividade geomagnética. Se as condições forem desfavoráveis, considere outra noite adequada ou um passeio guiado com roteiro flexível.', 'Le aurore boreali non sono garantite. Dipendono da cielo sereno, nuvolosità e attività geomagnetica. Se le condizioni sono sfavorevoli, valuta un’altra notte adatta o un’escursione guidata con percorso flessibile.'],
    continued: ['Fortsetzung', 'Suite', 'Continuação', 'Continua'],
    footer: ['I Travel By My Own · Persönlicher Reiseplan', 'I Travel By My Own · Itinéraire personnel', 'I Travel By My Own · Itinerário pessoal', 'I Travel By My Own · Itinerario personale'],
    departure: ['Internationale Abreise', 'Départ international', 'Partida internacional', 'Partenza internazionale'],
    arrival: ['Internationale Ankunft', 'Arrivée internationale', 'Chegada internacional', 'Arrivo internazionale'],
    intercity: ['Transfer zwischen Reisezielen', 'Trajet entre les destinations', 'Deslocamento entre destinos', 'Trasferimento tra destinazioni'],
    transit: ['Reiner Transitstopp', 'Étape de transit uniquement', 'Parada apenas de trânsito', 'Sosta di solo transito'],
    returnTrip: ['Internationale Rückreise', 'Retour international', 'Retorno internacional', 'Rientro internazionale'],
    returnArrival: ['Ankunft der Rückreise', 'Arrivée du retour', 'Chegada do retorno', 'Arrivo del rientro'],
    plane: ['Flugzeug', 'Avion', 'Avião', 'Aereo'],
    train: ['Zug', 'Train', 'Trem', 'Treno'],
    bus: ['Bus', 'Bus', 'Ônibus', 'Autobus'],
    car: ['Auto', 'Voiture', 'Carro', 'Auto'],
    ferry: ['Fähre', 'Ferry', 'Balsa', 'Traghetto'],
    transfer: ['Transfer', 'Transfert', 'Deslocamento', 'Trasferimento'],
    recommend: ['ITBMO empfiehlt eine Option', 'ITBMO recommande une option', 'A ITBMO recomenda uma opção', 'ITBMO consiglia un’opzione'],
    other: ['Sonstiges', 'Autre', 'Outro', 'Altro'],
    undefinedMode: ['Noch offen', 'À définir', 'A definir', 'Da definire'],
    routeUnconfirmed: ['nicht bestätigt', 'non confirmée', 'não confirmada', 'non confermato'],
    routeEstimate: ['Geschätzte Zeiten zur Planung. Prüfe die tatsächlichen Verbindungen vor der Buchung.', 'Horaires estimés pour la planification. Vérifiez les correspondances avant de réserver.', 'Horários estimados para o planejamento. Confirme as opções disponíveis antes de reservar.', 'Orari stimati per la pianificazione. Verifica i collegamenti disponibili prima di prenotare.'],
    routeDayTripReturn: ["Rückfahrt von {origin} nach {destination}, von {departure} bis {arrival} Uhr. Die Zeiten sind Planungsschätzungen. Prüfe die Verbindung vor der Buchung.", "Retour de {origin} vers {destination}, de {departure} à {arrival}. Ces horaires sont indicatifs. Vérifiez la correspondance avant de réserver.", "Volta de {origin} para {destination}, das {departure} às {arrival}. Os horários são estimativas para o planejamento. Confirme a conexão antes de reservar.", "Rientro da {origin} a {destination}, dalle {departure} alle {arrival}. Gli orari sono indicativi. Verifica il collegamento prima di prenotare."],
    routeReady: ['Ab {arrival} kannst du mit der Besichtigung beginnen. Das Zeitfenster dient der Planung und gibt weder die Ankunftszeit noch die Reisedauer an. Prüfe die tatsächliche Ankunft vor der Buchung.', 'Les visites peuvent commencer à {arrival}. Le créneau affiché sert à la planification. Vérifiez l’heure d’arrivée et la durée réelle du trajet avant de réserver.', 'Você pode começar os passeios às {arrival}. O intervalo exibido serve para planejamento. Confirme a hora de chegada e a duração real do deslocamento antes de reservar.', 'Puoi iniziare le visite alle {arrival}. L’intervallo mostrato serve alla pianificazione. Verifica l’orario di arrivo e la durata effettiva del viaggio prima di prenotare.'],
    routeTransit: ['Der nächste Abschnitt startet um {arrival}. Die geschätzte Ankunft ({estimated}) liegt danach. Prüfe vor der Buchung, ob die Verbindung möglich ist.', 'Le prochain départ est à {arrival}. L’arrivée estimée ({estimated}) est plus tardive. Vérifiez la faisabilité de la correspondance avant de réserver.', 'A próxima saída é às {arrival}. A chegada estimada ({estimated}) é posterior. Verifique se a conexão é viável antes de reservar.', 'La prossima partenza è alle {arrival}. L’arrivo stimato ({estimated}) è successivo. Verifica la fattibilità della coincidenza prima di prenotare.'],
    routeTerminal: ['Voraussichtliche Ankunft in {destination} um {arrival}. Dieser Transfer beendet die Etappe. Füge {destination} als eigenes Reiseziel hinzu, um dort Besichtigungen zu planen.', 'Arrivée prévue à {destination} à {arrival}. Ce trajet termine l’étape. Ajoutez {destination} comme destination principale pour y organiser des visites.', 'Chegada prevista em {destination} às {arrival}. Esse deslocamento encerra a etapa. Adicione {destination} como destino principal para planejar visitas na cidade.', 'Arrivo previsto a {destination} alle {arrival}. Questo trasferimento conclude la tappa. Aggiungi {destination} come destinazione principale per programmarvi delle visite.'],
    routeArrival: ['Voraussichtliche Ankunft in {destination} um {arrival}. Die weitere Planung richtet sich nach der verfügbaren Zeit.', 'Arrivée prévue à {destination} à {arrival}. La suite du parcours dépend du temps disponible sur place.', 'Chegada prevista em {destination} às {arrival}. O roteiro segue a partir daí de acordo com o tempo disponível.', 'Arrivo previsto a {destination} alle {arrival}. L’itinerario prosegue in base al tempo disponibile.'],
    travelNote: ['Reiselogistik auf Grundlage deiner Angaben. Prüfe vor der Buchung Zeiten und Verfügbarkeit beim Anbieter.', 'Logistique établie à partir de vos indications. Vérifiez les horaires et la disponibilité auprès du prestataire avant de réserver.', 'Logística baseada nos dados informados. Confirme os horários e a disponibilidade com o fornecedor antes de reservar.', 'Logistica basata sui dati forniti. Verifica orari e disponibilità con il fornitore prima di prenotare.'],
    xlsxNoItinerary: ['Es gibt noch keinen Reiseplan zum Exportieren.', 'Aucun itinéraire généré à exporter.', 'Não há itinerários gerados para exportar.', 'Non ci sono itinerari generati da esportare.'],
    xlsxUnavailable: ['Der Excel-Export konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.', 'Impossible de charger l’export Excel. Vérifiez votre connexion et réessayez.', 'Não foi possível carregar a exportação para Excel. Confira sua conexão e tente novamente.', 'Impossibile caricare l’esportazione Excel. Controlla la connessione e riprova.'],
    xlsxReturnNote: ['Letzter Abschnitt deiner Reise. Prüfe Zeiten, Terminals und Anforderungen beim Anbieter.', 'Dernier trajet indiqué par le voyageur. Confirmez les horaires, les terminaux et les conditions auprès du prestataire.', 'Trecho final informado pelo viajante. Confirme horários, terminais e requisitos com o fornecedor.', 'Ultima tratta indicata dal viaggiatore. Verifica orari, terminal e requisiti con il fornitore.'],
    xlsxSummary: ['Übersicht', 'Résumé', 'Resumo', 'Riepilogo'],
    xlsxTitle: ['Mein ITBMO-Reiseplan', 'Mon itinéraire ITBMO', 'Meu itinerário ITBMO', 'Il mio itinerario ITBMO'],
    xlsxSubject: ['Bearbeitbarer Reiseplan', 'Itinéraire de voyage modifiable', 'Itinerário de viagem editável', 'Itinerario di viaggio modificabile'],
    xlsxCover: ['MEIN REISEPLAN', 'MON ITINÉRAIRE', 'MEU ITINERÁRIO', 'IL MIO ITINERARIO'],
    xlsxDates: ['DATEN', 'DATES', 'DATAS', 'DATE'],
    xlsxDays: ['REISETAGE', 'JOURS DE VOYAGE', 'DIAS DE VIAGEM', 'GIORNI DI VIAGGIO'],
    xlsxDestinations: ['REISEZIELE', 'DESTINATIONS', 'DESTINOS', 'DESTINAZIONI'],
    xlsxInstructionsTitle: ['HINWEISE ZUR NUTZUNG', 'MODE D’EMPLOI', 'COMO USAR ESTE ARQUIVO', 'COME USARE IL FILE'],
    xlsxInstructions: ['Bearbeite die Zeiten im Blatt „Reiseplan“. Die gelben Felder sind besonders wichtig. Markiere gebuchte Zeiten als Bestätigt und noch offene Zeiten als Geschätzt. Prüfe vor der Reise die Zeiten für Vorbereitung, Zugang und Einstieg.', 'Modifiez les horaires dans l’onglet « Itinéraire ». Les cellules jaunes sont prioritaires. Indiquez « Confirmé » pour un horaire réservé et « Estimé » si l’horaire reste à confirmer. Vérifiez les temps de préparation, d’accès et d’embarquement avant le départ.', 'Edite os horários na aba “Itinerário”. Priorize as células amarelas. Use “Confirmado” para horários reservados e “Estimado” para horários que ainda precisam ser confirmados. Confira os tempos de preparação, acesso e embarque antes de viajar.', 'Modifica gli orari nel foglio «Itinerario». Dai priorità alle celle gialle. Usa «Confermato» per gli orari prenotati e «Stimato» per quelli ancora da confermare. Prima di partire, verifica i tempi di preparazione, accesso e imbarco.'],
    xlsxLegend: ['Legende', 'Légende', 'Legenda', 'Legenda'],
    xlsxActivity: ['Aktivität', 'Activité', 'Atividade', 'Attività'],
    xlsxTransfer: ['Transfer', 'Trajet', 'Deslocamento', 'Trasferimento'],
    xlsxMeal: ['Mahlzeit', 'Repas', 'Refeição', 'Pasto'],
    xlsxLogistics: ['Logistik', 'Logistique', 'Logística', 'Logistica'],
    xlsxOptional: ['Optional', 'Facultatif', 'Opcional', 'Facoltativo'],
    xlsxConfirmed: ['Bestätigt', 'Confirmé', 'Confirmado', 'Confermato'],
    xlsxEstimated: ['Geschätzt', 'Estimé', 'Estimado', 'Stimato'],
    xlsxPlanned: ['Geplant', 'Planifié', 'Planejado', 'Pianificato'],
    xlsxEditable: ['Bearbeitbare Zeiten und Status', 'Horaires et statuts modifiables', 'Horários e status editáveis', 'Orari e stati modificabili'],
    xlsxWarning: ['⚠ Bestätige geschätzte Zeiten nach der Buchung. Änderungen an dieser Datei optimieren den Reiseplan nicht automatisch.', '⚠ Confirmez les horaires estimés après la réservation. Les modifications de ce fichier ne réoptimisent pas automatiquement l’itinéraire.', '⚠ Confirme os horários estimados após a reserva. As alterações no arquivo não reotimizam automaticamente o itinerário.', '⚠ Conferma gli orari stimati dopo la prenotazione. Le modifiche a questo file non ricalcolano automaticamente l’itinerario.'],
    xlsxStatusTitle: ['Status auswählen', 'Sélectionnez un statut', 'Selecione um status', 'Seleziona uno stato'],
    xlsxStatusError: ['Wähle Bestätigt, Geschätzt oder Geplant.', 'Choisissez Confirmé, Estimé ou Planifié.', 'Use Confirmado, Estimado ou Planejado.', 'Usa Confermato, Stimato o Pianificato.'],
    xlsxPage: ['Seite &P von &N', 'Page &P sur &N', 'Página &P de &N', 'Pagina &P di &N'],
    xlsxHeaders: [
      ['Etappe','Tag','Datum','Reiseziel','Beginn','Ende','Aktivität','Verkehrsmittel','Zeitstatus','Notizen','Typ','Blockdauer','Von','Nach','Dauerdetails'],
      ['Étape','Jour','Date','Destination','Début','Fin','Activité','Transport','Statut horaire','Notes','Type','Durée du bloc','Départ','Arrivée','Détail de la durée'],
      ['Etapa','Dia','Data','Destino','Hora inicial','Hora final','Atividade','Transporte','Status do horário','Notas','Tipo','Duração do bloco','De','Para','Detalhe da duração'],
      ['Tappa','Giorno','Data','Destinazione','Inizio','Fine','Attività','Trasporto','Stato orario','Note','Tipo','Durata del blocco','Da','A','Dettaglio della durata']
    ],
    mailSubject: ['Dein ITBMO-Reiseplan', 'Votre itinéraire ITBMO', 'Seu itinerário ITBMO', 'Il tuo itinerario ITBMO'],
    mailTitle: ['Deine Reise ist bereit', 'Votre voyage est prêt', 'Sua viagem está pronta', 'Il tuo viaggio è pronto'],
    mailAttachments: ['Im Anhang findest du deinen Reiseplan als PDF, die bearbeitbare Excel-Datei und den Zahlungsbeleg.', 'Vous trouverez en pièces jointes votre itinéraire PDF, le fichier Excel modifiable et le reçu de paiement.', 'Em anexo estão seu itinerário em PDF, a planilha editável do Excel e o comprovante de pagamento.', 'In allegato trovi l’itinerario in PDF, il foglio Excel modificabile e la ricevuta di pagamento.'],
    mailTripId: ['Reise-ID', 'Identifiant du voyage', 'ID da viagem', 'ID del viaggio'],
    mailClosing: ['Gute Reise!', 'Bon voyage !', 'Boa viagem!', 'Buon viaggio!']
  };

  function text(language, key) {
    const canonical = language === 'pt' ? 'pt-BR' : language;
    return Object.hasOwn(rows,key) ? rows[key][languages.indexOf(canonical)] : undefined;
  }
  const api = Object.freeze({text});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ITBMODocumentCopy = api;
})(globalThis);
