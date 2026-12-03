import locale from '../../public/assets/js/itbmo-locale.js';

const draftLanguages = ['de', 'fr', 'pt-BR', 'it'];
const translations = [
  [
    "ITBMO pricing | For each itinerary generated",
    "ITBMO-Preise | Pro erstelltem Reiseplan",
    "Tarifs ITBMO | Par itinéraire généré",
    "Preços do ITBMO | Por roteiro gerado",
    "Prezzi ITBMO | Per itinerario generato"
  ],
  [
    "Generate an itinerary of up to 30 days. Each payment corresponds to one generated itinerary. No subscription or automatic renewal.",
    "Erstelle einen Reiseplan für bis zu 30 Tage. Jede Zahlung gilt für einen erstellten Reiseplan. Kein Abo und keine automatische Verlängerung.",
    "Créez un itinéraire de 30 jours maximum. Chaque paiement correspond à un itinéraire généré. Sans abonnement ni renouvellement automatique.",
    "Gere um roteiro de até 30 dias. Cada pagamento corresponde a um roteiro gerado. Sem assinatura nem renovação automática.",
    "Crea un itinerario fino a 30 giorni. Ogni pagamento corrisponde a un itinerario generato. Nessun abbonamento o rinnovo automatico."
  ],
  [
    "Skip to content",
    "Zum Inhalt springen",
    "Aller au contenu",
    "Ir para o conteúdo",
    "Vai al contenuto"
  ],
  [
    "How it works",
    "So funktioniert’s",
    "Comment ça marche",
    "Como funciona",
    "Come funziona"
  ],
  [
    "Real example",
    "Reisebeispiel",
    "Exemple concret",
    "Exemplo real",
    "Esempio reale"
  ],
  [
    "Destinations",
    "Reiseziele",
    "Destinations",
    "Destinos",
    "Destinazioni"
  ],
  [
    "Resources",
    "Ressourcen",
    "Ressources",
    "Recursos",
    "Risorse"
  ],
  [
    "Pricing",
    "Preise",
    "Tarifs",
    "Preços",
    "Prezzi"
  ],
  [
    "About",
    "Über uns",
    "À propos",
    "Sobre",
    "Chi siamo"
  ],
  [
    "Sign in",
    "Anmelden",
    "Se connecter",
    "Entrar",
    "Accedi"
  ],
  [
    "Create itinerary",
    "Reiseplan erstellen",
    "Créer un itinéraire",
    "Criar roteiro",
    "Crea itinerario"
  ],
  [
    "Open menu",
    "Menü öffnen",
    "Ouvrir le menu",
    "Abrir menu",
    "Apri menu"
  ],
  [
    "Home",
    "Startseite",
    "Accueil",
    "Início",
    "Home"
  ],
  [
    "Clear from the start",
    "Von Anfang an transparent",
    "Clair dès le départ",
    "Clareza desde o início",
    "Chiarezza fin dall’inizio"
  ],
  [
    "1 payment = 1 generated itinerary.",
    "1 Zahlung = 1 erstellter Reiseplan.",
    "1 paiement = 1 itinéraire généré.",
    "1 pagamento = 1 roteiro gerado.",
    "1 pagamento = 1 itinerario generato."
  ],
  [
    "No subscription.",
    "Ohne Abo.",
    "Sans abonnement.",
    "Sem assinatura.",
    "Senza abbonamento."
  ],
  [
    "Each payment enables one generation of up to 30 effective days. The current price is shown before you confirm payment.",
    "Mit jeder Zahlung kannst du einen Reiseplan für bis zu 30 tatsächliche Reisetage erstellen. Den aktuellen Preis siehst du vor der Zahlungsbestätigung.",
    "Chaque paiement permet de générer un itinéraire de 30 jours de voyage effectifs maximum. Le tarif en vigueur s’affiche avant la confirmation du paiement.",
    "Cada pagamento permite gerar um roteiro de até 30 dias efetivos de viagem. O preço vigente aparece antes da confirmação do pagamento.",
    "Ogni pagamento consente di generare un itinerario fino a 30 giorni effettivi di viaggio. Il prezzo corrente appare prima della conferma del pagamento."
  ],
  [
    "PLAN YOUR TRIP",
    "DEINE REISE PLANEN",
    "PRÉPAREZ VOTRE VOYAGE",
    "PLANEJE SUA VIAGEM",
    "PIANIFICA IL TUO VIAGGIO"
  ],
  [
    "Build your trip",
    "Deine Reise zusammenstellen",
    "Composez votre voyage",
    "Monte sua viagem",
    "Organizza il tuo viaggio"
  ],
  [
    "Everything needed to define your route before generation.",
    "Alles, was du brauchst, um deine Route vor der Erstellung festzulegen.",
    "Tout le nécessaire pour définir votre parcours avant la génération.",
    "Tudo o que você precisa para definir seu percurso antes de gerar o roteiro.",
    "Tutto ciò che serve per definire il percorso prima di generare l’itinerario."
  ],
  [
    "Create an account or continue as a guest",
    "Konto erstellen oder als Gast fortfahren",
    "Créer un compte ou continuer en tant qu’invité",
    "Crie uma conta ou continue como visitante",
    "Crea un account o continua come ospite"
  ],
  [
    "Add travelers, dates and destinations",
    "Mitreisende, Daten und Reiseziele hinzufügen",
    "Ajouter les voyageurs, les dates et les destinations",
    "Adicione viajantes, datas e destinos",
    "Aggiungi viaggiatori, date e destinazioni"
  ],
  [
    "Include hotels, transport and bookings",
    "Hotels, Verkehrsmittel und Buchungen angeben",
    "Indiquer les hôtels, les transports et les réservations",
    "Inclua hotéis, transporte e reservas",
    "Includi hotel, trasporti e prenotazioni"
  ],
  [
    "Set interests and special instructions",
    "Interessen und besondere Wünsche angeben",
    "Préciser vos centres d’intérêt et vos consignes",
    "Informe seus interesses e instruções especiais",
    "Indica interessi e istruzioni speciali"
  ],
  [
    "Review your route before checkout",
    "Route vor der Zahlung prüfen",
    "Vérifier votre parcours avant de payer",
    "Revise seu percurso antes de pagar",
    "Controlla il percorso prima del pagamento"
  ],
  [
    "Configure my trip",
    "Meine Reise planen",
    "Préparer mon voyage",
    "Configurar minha viagem",
    "Configura il mio viaggio"
  ],
  [
    "Generate one itinerary",
    "Einen Reiseplan erstellen",
    "Générer un itinéraire",
    "Gere um roteiro",
    "Genera un itinerario"
  ],
  [
    "This payment applies only to the itinerary you choose to generate now.",
    "Diese Zahlung gilt ausschließlich für den Reiseplan, den du jetzt erstellen möchtest.",
    "Ce paiement couvre uniquement l’itinéraire que vous choisissez de générer maintenant.",
    "Este pagamento vale apenas para o roteiro que você escolher gerar agora.",
    "Questo pagamento riguarda solo l’itinerario che scegli di generare adesso."
  ],
  [
    "per generated itinerary",
    "pro erstelltem Reiseplan",
    "par itinéraire généré",
    "por roteiro gerado",
    "per itinerario generato"
  ],
  [
    "Up to 30 effective itinerary days",
    "Bis zu 30 tatsächliche Reisetage",
    "Jusqu’à 30 jours de voyage effectifs",
    "Até 30 dias efetivos de roteiro",
    "Fino a 30 giorni effettivi di itinerario"
  ],
  [
    "Multiple cities and regional day trips",
    "Mehrere Städte und Tagesausflüge",
    "Plusieurs villes et excursions à la journée",
    "Várias cidades e passeios de um dia",
    "Più città ed escursioni in giornata"
  ],
  [
    "Day-by-day sequence with times and travel",
    "Tagesablauf mit Uhrzeiten und Wegen",
    "Programme jour par jour avec horaires et trajets",
    "Sequência diária com horários e deslocamentos",
    "Programma giornaliero con orari e spostamenti"
  ],
  [
    "Workspace, My Trips and day routes",
    "Reisebereich, Meine Reisen und Tagesrouten",
    "Espace de voyage, Mes voyages et parcours quotidiens",
    "Espaço de viagem, Minhas viagens e percursos diários",
    "Area di viaggio, I miei viaggi e percorsi giornalieri"
  ],
  [
    "PDF, editable Excel, CSV and receipt",
    "PDF, bearbeitbare Excel-Datei, CSV und Zahlungsbeleg",
    "PDF, Excel modifiable, CSV et reçu",
    "PDF, Excel editável, CSV e comprovante",
    "PDF, Excel modificabile, CSV e ricevuta"
  ],
  [
    "Recovery after a valid interruption",
    "Fortsetzen nach einer unterstützten Unterbrechung",
    "Reprise après une interruption prise en charge",
    "Recuperação após uma interrupção compatível",
    "Ripresa dopo un’interruzione supportata"
  ],
  [
    "Create my itinerary →",
    "Meinen Reiseplan erstellen →",
    "Créer mon itinéraire →",
    "Criar meu roteiro →",
    "Crea il mio itinerario →"
  ],
  [
    "Compare with confidence",
    "Alles im Vergleich",
    "Comparez en toute confiance",
    "Compare com confiança",
    "Confronta con fiducia"
  ],
  [
    "You know exactly",
    "Du weißt genau",
    "Vous savez exactement",
    "Você sabe exatamente",
    "Sai esattamente"
  ],
  [
    "what happens at each stage.",
    "was dich in jedem Schritt erwartet.",
    "ce qui se passe à chaque étape.",
    "o que acontece em cada etapa.",
    "cosa succede in ogni fase."
  ],
  [
    "Feature",
    "Funktion",
    "Fonctionnalité",
    "Recurso",
    "Funzione"
  ],
  [
    "Before generation",
    "Vor der Erstellung",
    "Avant la génération",
    "Antes de gerar",
    "Prima della generazione"
  ],
  [
    "After generation",
    "Nach der Erstellung",
    "Après la génération",
    "Depois de gerar",
    "Dopo la generazione"
  ],
  [
    "Create an account and add details",
    "Konto erstellen und Angaben hinzufügen",
    "Créer un compte et renseigner les détails",
    "Criar conta e adicionar detalhes",
    "Creare un account e aggiungere dettagli"
  ],
  [
    "Included",
    "Enthalten",
    "Inclus",
    "Incluído",
    "Incluso"
  ],
  [
    "Build cities and dates",
    "Städte und Reisedaten festlegen",
    "Définir les villes et les dates",
    "Definir cidades e datas",
    "Definire città e date"
  ],
  [
    "Personalized day-by-day itinerary",
    "Personalisierter Reiseplan für jeden Tag",
    "Itinéraire personnalisé jour par jour",
    "Roteiro personalizado dia a dia",
    "Itinerario personalizzato giorno per giorno"
  ],
  [
    "Trip Workspace and My Trips",
    "Reisebereich und Meine Reisen",
    "Espace de voyage et Mes voyages",
    "Espaço de viagem e Minhas viagens",
    "Area di viaggio e I miei viaggi"
  ],
  [
    "Downloadable files",
    "Dateien zum Herunterladen",
    "Fichiers à télécharger",
    "Arquivos para baixar",
    "File scaricabili"
  ],
  [
    "Subscription or renewal",
    "Abo oder Verlängerung",
    "Abonnement ou renouvellement",
    "Assinatura ou renovação",
    "Abbonamento o rinnovo"
  ],
  [
    "None",
    "Kein(e)",
    "Aucun",
    "Nenhum",
    "Nessuno"
  ],
  [
    "Payment questions",
    "Fragen zur Zahlung",
    "Questions sur le paiement",
    "Dúvidas sobre pagamento",
    "Domande sul pagamento"
  ],
  [
    "No surprises.",
    "Keine Überraschungen.",
    "Sans surprise.",
    "Sem surpresas.",
    "Senza sorprese."
  ],
  [
    "The current final price always appears in the Planner before confirmation.",
    "Der aktuelle Endpreis wird vor der Bestätigung im Reiseplaner angezeigt.",
    "Le prix final en vigueur s’affiche toujours dans le planificateur avant la confirmation.",
    "O preço final vigente sempre aparece no planejador antes da confirmação.",
    "Il prezzo finale corrente appare sempre nel planner prima della conferma."
  ],
  [
    "When is payment made?",
    "Wann bezahle ich?",
    "Quand faut-il payer ?",
    "Quando é feito o pagamento?",
    "Quando si paga?"
  ],
  [
    "The current amount is shown after configuring the trip and before itinerary generation begins.",
    "Der aktuelle Betrag wird angezeigt, nachdem du die Reise geplant hast und bevor der Reiseplan erstellt wird.",
    "Le montant en vigueur s’affiche après la configuration du voyage, avant de générer l’itinéraire.",
    "O valor vigente aparece depois de configurar a viagem e antes de gerar o roteiro.",
    "L’importo corrente viene mostrato dopo la configurazione del viaggio e prima della generazione."
  ],
  [
    "Is the price per person?",
    "Gilt der Preis pro Person?",
    "Le prix est-il par personne ?",
    "O preço é por pessoa?",
    "Il prezzo è a persona?"
  ],
  [
    "The charge applies to the trip generation you configured, not to a monthly membership per traveler.",
    "Der Betrag gilt für die Erstellung des Reiseplans, den du konfiguriert hast. Es gibt keine monatliche Mitgliedschaft pro Person.",
    "Le montant couvre la génération du voyage configuré. Il n’y a pas d’abonnement mensuel par voyageur.",
    "A cobrança corresponde à geração da viagem que você configurou, sem mensalidade por viajante.",
    "L’addebito copre la generazione del viaggio che hai configurato. Non è previsto un abbonamento mensile per viaggiatore."
  ],
  [
    "When will I see the final amount?",
    "Wann sehe ich den Endbetrag?",
    "Quand verrai-je le montant final ?",
    "Quando vou ver o valor final?",
    "Quando vedrò l’importo finale?"
  ],
  [
    "The Planner shows the amount due before you confirm your purchase.",
    "Der Reiseplaner zeigt den fälligen Betrag vor der Kaufbestätigung an.",
    "Le planificateur affiche le montant à payer avant la confirmation de l’achat.",
    "O planejador mostra o valor a pagar antes de você confirmar a compra.",
    "Il planner mostra l’importo dovuto prima della conferma dell’acquisto."
  ],
  [
    "Who processes payment?",
    "Wer wickelt die Zahlung ab?",
    "Qui traite le paiement ?",
    "Quem processa o pagamento?",
    "Chi elabora il pagamento?"
  ],
  [
    "PayPal processes payment. ITBMO does not store your full card details.",
    "PayPal wickelt die Zahlung ab. ITBMO speichert deine vollständigen Kartendaten nicht.",
    "PayPal traite le paiement. ITBMO ne conserve pas les données complètes de votre carte.",
    "O PayPal processa o pagamento. O ITBMO não armazena os dados completos do seu cartão.",
    "PayPal elabora il pagamento. ITBMO non conserva i dati completi della tua carta."
  ],
  [
    "The choice is yours",
    "Du entscheidest",
    "À vous de choisir",
    "A escolha é sua",
    "A te la scelta"
  ],
  [
    "Configure. Confirm.",
    "Planen. Bestätigen.",
    "Configurez. Confirmez.",
    "Configure. Confirme.",
    "Configura. Conferma."
  ],
  [
    "Generate.",
    "Erstellen.",
    "Générez.",
    "Gere.",
    "Genera."
  ],
  [
    "Review the scope and current amount before itinerary generation begins.",
    "Prüfe vor der Erstellung, was enthalten ist und welcher Betrag aktuell gilt.",
    "Vérifiez le contenu de l’offre et le montant en vigueur avant de générer votre itinéraire.",
    "Confira o que está incluído e o valor vigente antes de gerar o roteiro.",
    "Controlla cosa è incluso e l’importo corrente prima di generare l’itinerario."
  ],
  [
    "Your trip, imagined by you. Organized by ITBMO.",
    "Deine Reise, von dir erdacht. Von ITBMO organisiert.",
    "Votre voyage, imaginé par vous. Organisé par ITBMO.",
    "Sua viagem, imaginada por você. Organizada pelo ITBMO.",
    "Il tuo viaggio, immaginato da te. Organizzato da ITBMO."
  ],
  [
    "DISCOVER",
    "ENTDECKEN",
    "DÉCOUVRIR",
    "EXPLORE",
    "SCOPRI"
  ],
  [
    "Partner with us",
    "Mit uns zusammenarbeiten",
    "Devenir partenaire",
    "Seja nosso parceiro",
    "Collabora con noi"
  ],
  [
    "Support",
    "Hilfe",
    "Assistance",
    "Suporte",
    "Assistenza"
  ],
  [
    "LEGAL",
    "RECHTLICHES",
    "MENTIONS LÉGALES",
    "INFORMAÇÕES LEGAIS",
    "INFORMAZIONI LEGALI"
  ],
  [
    "Privacy",
    "Datenschutz",
    "Confidentialité",
    "Privacidade",
    "Privacy"
  ],
  [
    "Terms",
    "Nutzungsbedingungen",
    "Conditions d’utilisation",
    "Termos de uso",
    "Condizioni d’uso"
  ],
  [
    "Compliance",
    "Compliance",
    "Conformité",
    "Conformidade",
    "Conformità"
  ],
  [
    "Refund Policy",
    "Erstattungsrichtlinie",
    "Politique de remboursement",
    "Política de reembolso",
    "Politica di rimborso"
  ],
  [
    "START",
    "LOSLEGEN",
    "COMMENCER",
    "COMECE",
    "INIZIA"
  ],
  [
    "Plan a trip",
    "Eine Reise planen",
    "Planifier un voyage",
    "Planeje uma viagem",
    "Pianifica un viaggio"
  ],
  [
    "Designed for travelers worldwide.",
    "Für Reisende aus aller Welt entwickelt.",
    "Conçu pour les voyageurs du monde entier.",
    "Feito para viajantes do mundo todo.",
    "Progettato per viaggiatori di tutto il mondo."
  ],
  [
    "Start my trip →",
    "Meine Reise starten →",
    "Commencer mon voyage →",
    "Começar minha viagem →",
    "Inizia il mio viaggio →"
  ],
  [
    "Language",
    "Sprache",
    "Langue",
    "Idioma",
    "Lingua"
  ],
  [
    "The Planner, help and legal pages linked here are currently available in English.",
    "Der verlinkte Reiseplaner sowie die Hilfe- und Rechtstexte sind derzeit auf Englisch verfügbar.",
    "Le planificateur, l’assistance et les pages légales accessibles ici sont actuellement en anglais.",
    "O planejador, a ajuda e as páginas legais vinculadas aqui estão disponíveis em inglês.",
    "Il pianificatore, l’assistenza e le pagine legali qui collegate sono attualmente in inglese."
  ]
];
const copy = Object.fromEntries(draftLanguages.map((lang,index) => [
  lang, new Map(translations.map(row => [row[0], row[index+1]]))
]));

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
}

export function previewPricingLanguage(value) {
  const lang = locale.language(value);
  return draftLanguages.includes(lang) ? lang : null;
}

export function localizePricing(template, lang) {
  const messages = copy[lang];
  const translate = text => messages?.get(text) || text;
  const nav = ['es','en',...draftLanguages].map(code => {
    const href = code === 'es' ? '/precios' : code === 'en' ? '/pricing' : '/pricing?lang='+code;
    return `<a class="g-button g-button--ghost g-button--compact" href="${href}" lang="${code}" hreflang="${code}"${code===lang?' aria-current="page"':''}>${locale.catalog[code].name}</a>`;
  }).join('');
  let html = template.replace('</head>', '<style>.g-pricing-languages{margin:.6rem 0 1rem}.g-pricing-languages nav{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.65rem}.g-pricing-languages summary{width:fit-content;cursor:pointer}</style></head>');
  if (messages) {
    // Only copy changes. Links, ids and components come from the regular pricing template.
    html = html.replace(/(<[^>]*>)|([^<]+)/g, (chunk,tag,text) => {
      if (tag) return tag.replace(/(aria-label|content)="([^"]*)"/g, (attr,key,value) =>
        messages.has(value) ? key+'="'+escapeHtml(translate(value))+'"' : attr);
      const original = text.trim();
      return messages.has(original) ? chunk.replace(original, () => escapeHtml(translate(original))) : chunk;
    }).replace('<html lang="en">',`<html lang="${lang}" data-preview-pricing-language>`)
      .replace('content="index,follow"', 'content="noindex,follow"')
      .replace('class="is-active" type="button" data-site-lang="en"', 'type="button" data-site-lang="en"')
      .replace(/(href="\/pricing)(")/g, '$1?lang='+lang+'$2');
  }
  const label = lang==='es'?'Idioma':translate('Language');
  const notice = messages ? `<p>${escapeHtml(translate('The Planner, help and legal pages linked here are currently available in English.'))}</p>` : '';
  return html.replace(/(<main\b[^>]*>[\s\S]*?class="g-breadcrumb">[\s\S]*?<\/div>)/,
    '$1'+`<details class="g-pricing-languages"><summary class="g-button g-button--ghost g-button--compact">${label} · ${locale.catalog[lang].name}</summary><nav aria-label="${label}">${nav}</nav></details>${notice}`);
}
