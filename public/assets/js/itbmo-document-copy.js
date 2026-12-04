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
    travelNote: ['Reiselogistik auf Grundlage deiner Angaben. Prüfe vor der Buchung Zeiten und Verfügbarkeit beim Anbieter.', 'Logistique établie à partir de vos indications. Vérifiez les horaires et la disponibilité auprès du prestataire avant de réserver.', 'Logística baseada nos dados informados. Confirme os horários e a disponibilidade com o fornecedor antes de reservar.', 'Logistica basata sui dati forniti. Verifica orari e disponibilità con il fornitore prima di prenotare.'],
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
