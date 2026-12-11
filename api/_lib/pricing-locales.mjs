import { renderSampleDocument } from './sample-examples.mjs';
import how from './how-page-translations.mjs';
import { detailRows, detailDictionary } from './destination-detail-translations.mjs';
import { destinations, sample } from './destination-sample-translations.mjs';
import homeRows from './home-translations.mjs';
import supportPolicyRows from './support-policy-translations.mjs';
import disclosureRows from './legal-disclosure-translations.mjs';
import termsRows from './legal-terms-translations.mjs';
import privacyRows from './legal-privacy-translations.mjs';
import sectionTranslations from './travel-page-translations.mjs';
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
    "Terms and privacy policy currently open in English.",
    "Die Nutzungsbedingungen und die Datenschutzerklärung sind derzeit auf Englisch verfügbar.",
    "Les conditions d’utilisation et la politique de confidentialité sont actuellement disponibles en anglais.",
    "Os termos de uso e a política de privacidade estão disponíveis em inglês por enquanto.",
    "Le condizioni d’uso e l’informativa sulla privacy sono attualmente disponibili in inglese."
  ]
];
const aboutTranslations = [
  [
    "About ITBMO | Better thought-out trips",
    "Über ITBMO | Besser geplante Reisen",
    "À propos d’ITBMO | Des voyages mieux pensés",
    "Sobre o ITBMO | Viagens mais bem planejadas",
    "Chi siamo | Viaggi pianificati meglio"
  ],
  [
    "Discover I Travel By My Own (ITBMO), a travel planning tool that helps independent travelers build personal, coherent itineraries around their own dates, interests and pace.",
    "Entdecke ITBMO, den Reiseplaner für individuelle Routen nach deinen Reisedaten, Interessen und deinem Tempo.",
    "Découvrez ITBMO, l’outil qui aide les voyageurs indépendants à créer un itinéraire selon leurs dates, leurs envies et leur rythme.",
    "Conheça o ITBMO, a ferramenta para planejar roteiros independentes que respeitam suas datas, seus interesses e seu ritmo.",
    "Scopri ITBMO, lo strumento che aiuta chi viaggia in autonomia a creare itinerari in base alle proprie date, ai propri interessi e al proprio ritmo."
  ],
  [
    "About ITBMO",
    "Über ITBMO",
    "À propos d’ITBMO",
    "Sobre o ITBMO",
    "Chi è ITBMO"
  ],
  [
    "The freedom to travel your way.",
    "Die Freiheit, auf deine Art zu reisen.",
    "La liberté de voyager à votre façon.",
    "A liberdade de viajar do seu jeito.",
    "La libertà di viaggiare a modo tuo."
  ],
  [
    "Technology with a purpose",
    "Technik mit einem Ziel",
    "Une technologie utile",
    "Tecnologia com propósito",
    "Tecnologia con uno scopo"
  ],
  [
    "AI is part of the engine.",
    "KI ist Teil des Systems.",
    "L’IA fait partie du moteur.",
    "A IA faz parte do sistema.",
    "L’IA è parte del sistema."
  ],
  [
    "It is not the whole answer.",
    "Dazu kommen weitere Werkzeuge.",
    "D’autres outils la complètent.",
    "Outras ferramentas completam o trabalho.",
    "Altri strumenti la completano."
  ],
  [
    "On top of it, we build rules, audits and tools designed to produce a more consistent and useful result.",
    "Zusätzlich entwickeln wir Regeln, Prüfungen und Werkzeuge für verlässlichere und nützlichere Ergebnisse.",
    "Nous y ajoutons des règles, des vérifications et des outils pour rendre le résultat plus cohérent et plus utile.",
    "Também criamos regras, verificações e ferramentas para gerar resultados mais coerentes e úteis.",
    "Aggiungiamo regole, verifiche e strumenti per ottenere un risultato più coerente e utile."
  ],
  [
    "Context first",
    "Dein Reisekontext zuerst",
    "Votre contexte d’abord",
    "Contexto em primeiro lugar",
    "Il contesto prima di tutto"
  ],
  [
    "The system starts from what you tell it, not one itinerary copied for everyone.",
    "Deine Angaben sind die Grundlage für deinen persönlichen Reiseplan.",
    "Le système s’appuie sur vos indications pour créer votre itinéraire.",
    "O sistema usa as informações que você fornece para criar seu roteiro.",
    "Il sistema usa le tue indicazioni per creare il tuo itinerario."
  ],
  [
    "Continuity",
    "Stimmige Abfolge",
    "Continuité",
    "Continuidade",
    "Continuità"
  ],
  [
    "This is actually doable",
    "Das lässt sich wirklich machen",
    "C’est réalisable",
    "Dá mesmo para fazer",
    "È davvero fattibile"
  ],
  [
    "The structure protects continuity, time and geography to reduce impossible days.",
    "Die Planung berücksichtigt Reihenfolge, Zeit und Entfernungen, damit die Tage machbar bleiben.",
    "L’organisation tient compte de l’enchaînement, des horaires et des distances pour que les journées restent réalisables.",
    "A estrutura considera a sequência, o tempo e as distâncias para manter os dias viáveis.",
    "La struttura tiene conto della sequenza, dei tempi e delle distanze per organizzare giornate fattibili."
  ],
  [
    "I am still in control",
    "Ich behalte die Kontrolle",
    "Je garde la main",
    "Continuo no controle",
    "Resto io a decidere"
  ],
  [
    "ITBMO helps you decide. You confirm availability, purchases and bookings with each provider.",
    "ITBMO hilft dir bei der Entscheidung. Verfügbarkeit, Käufe und Buchungen bestätigst du beim jeweiligen Anbieter.",
    "ITBMO vous aide à décider. Vous vérifiez les disponibilités et confirmez vos achats et réservations auprès de chaque prestataire.",
    "O ITBMO ajuda você a decidir. Você confirma a disponibilidade, as compras e as reservas com cada fornecedor.",
    "ITBMO ti aiuta a decidere. Verifichi disponibilità, acquisti e prenotazioni con ciascun fornitore."
  ],
  [
    "Affiliates",
    "Partner",
    "Partenaires affiliés",
    "Afiliados",
    "Affiliati"
  ],
  [
    "Create itinerary →",
    "Reiseplan erstellen →",
    "Créer un itinéraire →",
    "Criar roteiro →",
    "Crea itinerario →"
  ],
  [
    "Without planning everything alone.",
    "Ohne alles allein planen zu müssen.",
    "Sans avoir à tout organiser seul.",
    "Sem ter que planejar tudo por conta própria.",
    "Senza dover pianificare tutto da solo."
  ],
  [
    "ITBMO began with a simple idea: technology should help you organize a trip that feels genuinely yours, without taking away control or turning planning into another job.",
    "ITBMO entstand aus einer einfachen Idee: Technik soll dir helfen, deine eigene Reise zu organisieren. Du behältst die Kontrolle und sparst dir unnötigen Planungsaufwand.",
    "ITBMO est né d’une idée simple : la technologie doit vous aider à organiser un voyage qui vous ressemble tout en vous laissant la main et en allégeant la préparation.",
    "O ITBMO nasceu de uma ideia simples: a tecnologia deve ajudar você a organizar uma viagem com a sua cara, mantendo o controle e facilitando o planejamento.",
    "ITBMO nasce da un’idea semplice: la tecnologia dovrebbe aiutarti a organizzare un viaggio che ti rispecchi, lasciandoti il controllo e semplificando la pianificazione."
  ],
  [
    "Our mission",
    "Unsere Mission",
    "Notre mission",
    "Nossa missão",
    "La nostra missione"
  ],
  [
    "Reduce complexity. Protect what makes a trip personal.",
    "Die Planung vereinfachen. Bewahren, was deine Reise persönlich macht.",
    "Simplifier la préparation. Préserver ce qui rend un voyage personnel.",
    "Simplificar o planejamento. Preservar o que torna a viagem pessoal.",
    "Semplificare la pianificazione. Preservare ciò che rende il viaggio personale."
  ],
  [
    "Dates, cities, bookings, distance, interests and pace all compete for space. ITBMO organizes them into a clear route so you spend more energy experiencing the trip and less time reconciling dozens of tabs.",
    "Reisedaten, Städte, Buchungen, Entfernungen, Interessen und Reisetempo müssen zusammenpassen. ITBMO bündelt alles in einer klaren Route, damit du mehr Zeit für die Reise hast.",
    "Dates, villes, réservations, distances, intérêts et rythme doivent s’accorder. ITBMO les organise dans un parcours clair pour que vous passiez plus de temps à profiter du voyage.",
    "Datas, cidades, reservas, distâncias, interesses e ritmo precisam se encaixar. O ITBMO organiza tudo em um percurso claro para você aproveitar mais a viagem.",
    "Date, città, prenotazioni, distanze, interessi e ritmo devono combaciare. ITBMO li riunisce in un percorso chiaro per lasciarti più tempo per vivere il viaggio."
  ],
  [
    "Product principles",
    "Produktprinzipien",
    "Principes du produit",
    "Princípios do produto",
    "Principi del prodotto"
  ],
  [
    "What we want you to feel",
    "Was du erleben sollst",
    "Ce que nous voulons que vous ressentiez",
    "O que queremos que você sinta",
    "Cosa vogliamo che tu provi"
  ],
  [
    "every time you use it.",
    "bei jeder Nutzung.",
    "à chaque utilisation.",
    "sempre que usar a plataforma.",
    "ogni volta che usi la piattaforma."
  ],
  [
    "This feels like me",
    "Das passt zu mir",
    "Ce voyage me ressemble",
    "Esta viagem é a minha cara",
    "Questo viaggio mi rispecchia"
  ],
  [
    "The route responds to your dates, interests, pace and constraints—not a generic template.",
    "Die Route richtet sich nach deinen Reisedaten, Interessen, deinem Tempo und deinen Vorgaben.",
    "Le parcours s’adapte à vos dates, vos intérêts, votre rythme et vos contraintes.",
    "O percurso se adapta às suas datas, aos seus interesses, ao seu ritmo e às suas restrições.",
    "Il percorso si adatta alle tue date, ai tuoi interessi, al tuo ritmo e ai tuoi vincoli."
  ],
  [
    "Each day should connect its points and respect actual movement.",
    "Die Stationen jedes Tages passen zusammen und berücksichtigen die tatsächlichen Wege.",
    "Les étapes de chaque journée s’enchaînent en tenant compte des déplacements réels.",
    "As etapas de cada dia se conectam e consideram os deslocamentos reais.",
    "Le tappe di ogni giorno si susseguono tenendo conto degli spostamenti reali."
  ],
  [
    "Observable quality",
    "Nachvollziehbare Qualität",
    "Qualité vérifiable",
    "Qualidade verificável",
    "Qualità verificabile"
  ],
  [
    "Internal controls review coverage, structure and consistency before publishing.",
    "Interne Kontrollen prüfen vor der Veröffentlichung Vollständigkeit, Struktur und Konsistenz.",
    "Des contrôles internes vérifient la couverture, la structure et la cohérence avant publication.",
    "Controles internos verificam a cobertura, a estrutura e a consistência antes da publicação.",
    "Controlli interni verificano copertura, struttura e coerenza prima della pubblicazione."
  ],
  [
    "Continuous evolution",
    "Ständige Weiterentwicklung",
    "Amélioration continue",
    "Evolução contínua",
    "Evoluzione continua"
  ],
  [
    "Traveler feedback helps detect where the experience needs to improve.",
    "Rückmeldungen helfen uns zu erkennen, wo wir das Reiseerlebnis verbessern können.",
    "Les retours des voyageurs nous aident à identifier les améliorations utiles.",
    "O feedback dos viajantes ajuda a identificar onde melhorar a experiência.",
    "Le opinioni dei viaggiatori ci aiutano a capire dove migliorare l’esperienza."
  ],
  [
    "A connected platform",
    "Eine vernetzte Plattform",
    "Une plateforme intégrée",
    "Uma plataforma integrada",
    "Una piattaforma integrata"
  ],
  [
    "From the first idea",
    "Von der ersten Idee",
    "De la première idée",
    "Da primeira ideia",
    "Dalla prima idea"
  ],
  [
    "to the day you travel.",
    "bis zur Abreise.",
    "jusqu’au départ.",
    "até o dia da viagem.",
    "fino al giorno della partenza."
  ],
  [
    "ITBMO's vision reaches beyond generating a document. The workspace, routes, My Trips and For your trip create a foundation designed to support you before and during the journey.",
    "ITBMO begleitet dich über das Dokument hinaus. Reisebereich, Routen, Meine Reisen und Für deine Reise helfen dir vor und während der Reise.",
    "ITBMO vous accompagne au-delà du document. L’espace de voyage, les parcours, Mes voyages et Pour votre voyage vous aident avant et pendant le séjour.",
    "O ITBMO vai além do documento. O espaço de viagem, os percursos, Minhas viagens e Para sua viagem ajudam antes e durante a jornada.",
    "ITBMO va oltre il documento. L’area di viaggio, i percorsi, I miei viaggi e Per il tuo viaggio ti aiutano prima e durante il viaggio."
  ],
  [
    "GLOBAL AND BILINGUAL",
    "WELTWEIT",
    "DESTINATIONS DANS LE MONDE ENTIER",
    "ALCANCE GLOBAL",
    "DESTINAZIONI IN TUTTO IL MONDO"
  ],
  [
    "Trips without a single border",
    "Reisen ohne Grenzen",
    "Voyages sans frontières",
    "Viagens sem fronteiras",
    "Viaggi senza confini"
  ],
  [
    "The experience works in English and Spanish for itineraries around the world.",
    "Plane Reisen weltweit. Der Reiseplaner ist derzeit auf Englisch und Spanisch verfügbar.",
    "Planifiez des voyages dans le monde entier. Le planificateur est actuellement disponible en anglais et en espagnol.",
    "Planeje roteiros pelo mundo. O planejador está disponível em inglês e espanhol.",
    "Pianifica viaggi in tutto il mondo. Il pianificatore è attualmente disponibile in inglese e spagnolo."
  ],
  [
    "TRANSPARENT MODEL",
    "TRANSPARENTES MODELL",
    "MODÈLE TRANSPARENT",
    "MODELO TRANSPARENTE",
    "MODELLO TRASPARENTE"
  ],
  [
    "One payment for each itinerary generated",
    "Eine Zahlung pro erstelltem Reiseplan",
    "Un paiement par itinéraire généré",
    "Um pagamento por roteiro gerado",
    "Un pagamento per ogni itinerario generato"
  ],
  [
    "No required membership. Some recommendations may use affiliate links, identified in the relevant legal information.",
    "Kein Abo erforderlich. Einige Empfehlungen können Partnerlinks enthalten, die in den rechtlichen Informationen erläutert werden.",
    "Aucun abonnement requis. Certaines recommandations peuvent inclure des liens affiliés, indiqués dans les mentions légales.",
    "Sem assinatura obrigatória. Algumas recomendações podem incluir links de afiliados, identificados nas informações legais.",
    "Nessun abbonamento obbligatorio. Alcuni suggerimenti possono includere link di affiliazione indicati nelle informazioni legali."
  ],
  [
    "RESPONSIBILITY",
    "VERANTWORTUNG",
    "RESPONSABILITÉ",
    "RESPONSABILIDADE",
    "RESPONSABILITÀ"
  ],
  [
    "Confirmation still matters",
    "Bitte prüfe die Angaben",
    "La confirmation reste essentielle",
    "A confirmação continua importante",
    "La conferma resta importante"
  ],
  [
    "Schedules, prices, entry rules and availability change. ITBMO organizes; each provider confirms.",
    "Zeiten, Preise, Eintrittsregeln und Verfügbarkeit können sich ändern. ITBMO plant, die Anbieter bestätigen.",
    "Horaires, prix, conditions d’entrée et disponibilités évoluent. ITBMO organise, chaque prestataire confirme.",
    "Horários, preços, regras de entrada e disponibilidade podem mudar. O ITBMO organiza e cada fornecedor confirma.",
    "Orari, prezzi, regole di ingresso e disponibilità possono cambiare. ITBMO organizza e ogni fornitore conferma."
  ],
  [
    "PRIVACY",
    "DATENSCHUTZ",
    "CONFIDENTIALITÉ",
    "PRIVACIDADE",
    "PRIVACY"
  ],
  [
    "Information in service of the trip",
    "Informationen für deine Reise",
    "Des informations au service du voyage",
    "Informações a serviço da viagem",
    "Informazioni al servizio del viaggio"
  ],
  [
    "The platform uses the data needed to deliver and improve the service according to its terms and privacy policy.",
    "Die Plattform verwendet die zur Bereitstellung und Verbesserung des Dienstes erforderlichen Daten gemäß den Nutzungsbedingungen und der Datenschutzerklärung.",
    "La plateforme utilise les données nécessaires à la fourniture et à l’amélioration du service, conformément à ses conditions et à sa politique de confidentialité.",
    "A plataforma usa os dados necessários para prestar e melhorar o serviço, de acordo com seus termos e sua política de privacidade.",
    "La piattaforma usa i dati necessari per erogare e migliorare il servizio in base alle condizioni e all’informativa sulla privacy."
  ],
  [
    "Travel your way",
    "Reise auf deine Art",
    "Voyagez à votre façon",
    "Viaje do seu jeito",
    "Viaggia a modo tuo"
  ],
  [
    "The world is vast.",
    "Die Welt ist groß.",
    "Le monde est vaste.",
    "O mundo é imenso.",
    "Il mondo è vasto."
  ],
  [
    "Your trip should not be generic.",
    "Gestalte deine Reise so, wie sie zu dir passt.",
    "Créez un voyage qui vous ressemble.",
    "Faça uma viagem com a sua cara.",
    "Crea un viaggio che ti rispecchi."
  ],
  [
    "Start my trip and build a route that reflects how you want to experience it.",
    "Plane deine Reise und stelle eine Route zusammen, die zu dir passt.",
    "Commencez à préparer votre voyage et créez un parcours à votre image.",
    "Comece a planejar sua viagem e crie um percurso que combine com você.",
    "Inizia a pianificare il tuo viaggio e costruisci un percorso a tua misura."
  ],
  [
    "See an example",
    "Ein Beispiel ansehen",
    "Voir un exemple",
    "Veja um exemplo",
    "Vedi un esempio"
  ]
];

function catalogFor(rows) {
  return Object.fromEntries(draftLanguages.map((lang,index) => [
    lang, new Map(rows.map(row => [row[0], row[index+1]]))
  ]));
}
const copy = catalogFor(translations);
const aboutCopy = catalogFor([...translations, ...aboutTranslations]);
const sharedTravelRows = sectionTranslations.resources.filter(([label]) =>
  ['Partner with ITBMO','HELP','Create a trip','Designed for travelers around the world.','Main navigation','Legal information'].includes(label));
const travelCopy = Object.fromEntries(Object.entries({ ...sectionTranslations, destinations, sample, how }).map(([key,rows])=>
  [key, catalogFor([...translations,...aboutTranslations,...sharedTravelRows,...rows])]));


const supportPolicies = {
  support: { es: '/soporte-contacto', en: '/support-contact' },
  refund: { es: '/reembolsos', en: '/refund-policy' },
  compliance: { es: '/cumplimiento', en: '/compliance' },
  affiliates: { es: '/publicidad-afiliados', en: '/advertising-affiliates' },
  terms: { es: '/terminos', en: '/terms' },
  privacy: { es: '/privacidad-cookies', en: '/privacy-cookies' }
};
const supportPolicyCopy = Object.fromEntries(Object.keys(supportPolicies).map(section => [
  section, catalogFor([
    ...translations, ...aboutTranslations, ...sharedTravelRows, ...supportPolicyRows.shared,
    ...supportPolicyRows.support.filter(([key]) => ['Compliance','Refund Policy','Terms of Service'].includes(key)),
    ...supportPolicyRows.refund.filter(([key]) => ['Contact and support','On this page'].includes(key)),
    ...(section==='affiliates'?[...supportPolicyRows.support,...disclosureRows]:section==='terms'?[...supportPolicyRows.support,...disclosureRows,...termsRows]:section==='privacy'?[...supportPolicyRows.support,...disclosureRows,...privacyRows]:supportPolicyRows[section])
  ])
]));

const homeCopy = catalogFor([
  ...translations, ...aboutTranslations, ...sharedTravelRows, ...supportPolicyRows.shared,
  ...supportPolicyRows.refund, ...supportPolicyRows.support.filter(([key]) => key==='Compliance'),
  ...homeRows
]);

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
}

export function localizeEnglishSample(html) {
  return renderSampleDocument(html,'en',escapeHtml);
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
    html = localizePublicCopy(html,lang,messages,'pricing');
  }
  const label = lang==='es'?'Idioma':translate('Language');
  const notice = '';
  return html.replace(/(<main\b[^>]*>[\s\S]*?class="g-breadcrumb">[\s\S]*?<\/div>)/,
    '$1'+`<details class="g-pricing-languages"><summary class="g-button g-button--ghost g-button--compact">${label} · ${locale.catalog[lang].name}</summary><nav aria-label="${label}">${nav}</nav></details>${notice}`);
}

function normalizedCopy(text) {
  return text.replace(/&(amp|quot|lt|gt|nbsp|#39);/g, (_, entity) =>
    ({ amp: '&', quot: '"', lt: '<', gt: '>', nbsp: ' ', '#39': "'" })[entity])
    .trim().replace(/\s+/g, ' ');
}

function localizePublicCopy(html, lang, messages, section) {
  if(html.includes('data-itbmo-price')&&!html.includes('itbmo-locale.js'))html=html.replace('</head>','<script src="/assets/js/itbmo-locale.js?v=4"></script></head>');
  return html.replace(/(<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>)|(<[^>]*>)|([^<]+)/gi,
    (chunk, raw, tag, text) => {
      if (raw) return raw;
      if (tag) return tag.replace(/(aria-label|content|placeholder|alt|title|data-title|data-description|data-hint)="([^"]*)"/g, (attr,key,value) => {
        const translation = messages.get(normalizedCopy(value));
        return translation ? key+'="'+escapeHtml(translation)+'"' : attr;
      });
      const translation = messages.get(normalizedCopy(text));
      return translation ? chunk.replace(text.trim(), () => escapeHtml(translation)) : chunk;
    }).replace('<html lang="en">',`<html lang="${lang}" data-preview-${section}-language>`)
      .replace(/(<meta name="robots" content=")[^"]+/, '$1noindex,follow')
      .replace(/(itbmo-growth\.js\?v=)[\d.]+/, (_, prefix) => prefix+'314')
      .replace(/(itbmo-platform\.js\?v=)[\d.]+/, (_, prefix) => prefix+'333')
      .replace(/(itbmo-public-price\.js\?v=)[\d.]+/,(_,prefix)=>prefix+'7')
      .replace(/(itbmo-locale\.js\?v=)[\d.]+/,(_,prefix)=>prefix+'4')
      .replace(/(href="(?:\.\/|\/)planner\.html\?lang=)en(?=&|")/g, '$1'+lang)
      .replace('class="is-active" type="button" data-site-lang="en"', 'type="button" data-site-lang="en"')
      .replace(/href="\.?\/([a-z-]+)\.html"/g, (attr,key) => {
        const routes={'preview-home-en':'english','support-contact-en':'support-contact','privacy-cookies-en':'privacy-cookies','terms-en':'terms','ads-affiliates-en':'advertising-affiliates',pricing:'pricing','about-itbmo':'about-itbmo',resources:'resources','partner-with-itbmo':'partner-with-itbmo',destinations:'destinations','sample-itinerary':'sample-itinerary','how-it-works':'how-it-works'};
        return routes[key]?`href="/${routes[key]}?lang=${lang}"`:attr;
      })
      .replace(/(href="\/(?:english|pricing|about-itbmo|resources|partner-with-itbmo|support-contact|refund-policy|compliance|destinations|sample-itinerary|how-it-works|advertising-affiliates|terms|privacy-cookies))(?=["#])/g, '$1?lang='+lang);
}

function policySelector(section, lang) {
  const routes = supportPolicies[section];
  const shortCodes = { es:'ES', en:'EN', de:'DE', fr:'FR', 'pt-BR':'PT', it:'IT' };
  const labels = { es:'Idioma', en:'Language', de:'Sprache', fr:'Langue', 'pt-BR':'Idioma', it:'Lingua' };
  const items = Object.entries(shortCodes).map(([code,short]) => {
    const href = routes[code] || routes.en+'?lang='+code;
    const active = code===lang;
    return `<a href="${href}" lang="${code}" hreflang="${code}"${active?' aria-current="true"':''}><span class="g-language-code">${short}</span><span>${locale.catalog[code].name}</span>${active?'<span aria-hidden="true" class="g-language-check">✓</span>':''}</a>`;
  }).join('');
  const globe = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3.3 3.5 14.7 0 18-3.5-3.3-3.5-14.7 0-18Z"/></svg>';
  return `<details class="g-language-menu policy-language"><summary aria-label="${labels[lang]} · ${locale.catalog[lang].name}">${globe}<span>${shortCodes[lang]}</span></summary><div class="g-language-panel" role="group" aria-label="${labels[lang]}">${items}</div></details>`;
}

export function localizeSupportPolicy(template, lang, section) {
  const messages = supportPolicyCopy[section]?.[lang];
  let html = template;
  if (messages) {
    html = localizePublicCopy(html, lang, messages, section)
      .replace(/class="is-active" type="button" data-site-lang="en"/g, 'type="button" data-site-lang="en"');
    html=html.replace(/href="\.\/preview-home-en\.html\?open=example#what-you-get"/g,`href="/sample-itinerary?lang=${lang}"`)
      .replace(/href="\.\/preview-home-en\.html\?open=planner#planner"/g,`href="/planner.html?lang=${lang}&amp;mode=new"`)
      .replace(/href="\.\/preview-home-en\.html#how-it-works"/g,`href="/how-it-works?lang=${lang}"`)
      .replace(/href="\.\/preview-home-en\.html#(top|faq)"/g,(_,anchor)=>`href="/english?lang=${lang}#${anchor}"`)
      .replace(/href="\.\/privacy-cookies-en\.html#cookies"/g,`href="/privacy-cookies?lang=${lang}#cookies"`);
    if (section === 'support') {
      html = html.replace(/(<a\b[^>]*href=")(mailto:[^"?]+)\?subject=[^"]+("[^>]*>)([^<]+)<\/a>/g,
        (_, prefix, address, suffix, label) =>
          `${prefix}${address}?subject=${encodeURIComponent('ITBMO · '+normalizedCopy(label))}${suffix}${label}</a>`);
      html = html.replace(/(<a\b[^>]*href=")\.\/preview-home-en\.html\?open=example#what-you-get/g, '$1/sample-itinerary')
        .replace(/(<a\b[^>]*href=")\.\/preview-home-en\.html\?open=planner#planner/g, '$1/planner.html?lang=en&amp;mode=new')
        .replace(/(<a\b[^>]*href=")\.\/preview-home-en\.html#how-it-works/g, '$1/how-it-works')
        .replace(/(<a\b[^>]*href=")\.\/preview-home-en\.html#top/g, '$1/english?lang='+lang+'#top')
        .replace(/(<a\b[^>]*href=")\.\/support-contact-en\.html/g, '$1/support-contact?lang='+lang);
    }
  }
  const selector = policySelector(section, lang);
  if (section === 'compliance') {
    html = html.replace(/<a(?=[^>]*hreflang="(?:es|en)")[^>]*>[^<]*<\/a>(?=<\/nav>)/, selector);
  } else {
    html = html.replace(/<div class="(?:language-switch|g-lang)"[^>]*>[\s\S]*?<\/div>/, selector);
  }
  return html.replace('</head>', '<link rel="stylesheet" href="/assets/css/itbmo-language-menu.css?v=1"></head>')
    .replace(/<html(?=\s)/, '<html data-preview-policy-chrome')
    .replace(/(itbmo-growth\.js\?v=)[\d.]+/, (_, prefix) => prefix+'308')
    .replace(/(itbmo-site\.js\?v=)[\d.]+/,(_,prefix)=>prefix+'6.1');
}

export function localizeHome(template, lang) {
  const messages = homeCopy[lang];
  if (!messages) return template;
  const demoCopy = Object.fromEntries(homeRows.map(([key]) => [key, messages.get(key)]));
  // The source Home template has only a desktop nav. The ES/EN runtime rebuilds
  // mobile chrome, but localized server-rendered Home deliberately skips that
  // rebuild to preserve its translations. Reuse the translated header links.
  const localized = localizePublicCopy(template, lang, messages, 'home');
  const desktop = localized.match(/<nav class="g-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || '';
  const actions = localized.match(/<div class="g-header__actions">([\s\S]*?)<\/div>/)?.[1] || '';
  const mobile = `<nav class="g-mobile-nav" id="g-mobile-nav" data-mobile-nav hidden>${desktop}${actions}</nav>`;
  const withMobileNav = localized.includes('data-mobile-nav') ? localized : localized.replace('</header>', '</header>'+mobile);
  return withMobileNav
    .replace(/(itbmo-showcase\.js\?v=)[\d.]+/, (_, prefix) => prefix+'309')
    .replace(/(itbmo-public-price\.js\?v=)[\d.]+/, (_, prefix) => prefix+'7')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      '<script type="application/json" id="home-demo-copy">'+JSON.stringify(demoCopy).replace(/</g,'\\u003c')+'</script>');
}

export function localizeDestinationDetail(template, lang) {
  if (!draftLanguages.includes(lang)) return template;
  const hero = template.match(/<h1>([^<]+)<\/h1><p>([^<]+)<\/p>/);
  const days = template.match(/Suggested stay · ([\d–-]+) days/);
  const season = template.match(/Best window · ([^<]+)/);
  if (!hero || !days || !season) throw new Error('DESTINATION_DETAIL_TEMPLATE_MISMATCH');
  const base = new Map([...homeCopy[lang], ...catalogFor([...destinations,...detailRows])[lang]]);
  const messages = detailDictionary(base,lang,normalizedCopy(hero[1]),days[1],normalizedCopy(season[1]),normalizedCopy(hero[2]));
  const jsonCopy = value => {
    if (Array.isArray(value)) return value.map(jsonCopy);
    if (value && typeof value==='object') return Object.fromEntries(Object.entries(value).map(([key,data])=>[key,key==='inLanguage'&&data==='en'?lang:jsonCopy(data)]));
    return typeof value==='string'?(messages.get(value)||value):value;
  };
  return localizePublicCopy(template,lang,messages,'destination-detail').replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,(_,raw)=>'<script type="application/ld+json">'+JSON.stringify(jsonCopy(JSON.parse(raw))).replace(/</g,'\\u003c')+'</script>');
}

export function localizeAbout(html, lang) {
  const messages = aboutCopy[lang];
  if (!messages) return html;
  return localizePublicCopy(html,lang,messages,'about');
}

export function localizeTravelPage(html, lang, section) {
  const base = travelCopy[section]?.[lang];
  const messages = base && ['sample','destinations','how'].includes(section)
    ? new Map([...homeCopy[lang], ...base]) : base;
  if (!messages) return html;
  let result = localizePublicCopy(html,lang,messages,section)
    .replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (_, raw) => {
      const data = JSON.parse(raw);
      for (const node of data['@graph'] || []) {
        if (node.inLanguage === 'en') node.inLanguage = lang;
        for (const key of ['name','description']) if (messages.has(node[key])) node[key] = messages.get(node[key]);
      }
      return '<script type="application/ld+json">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>';
    });
  if (['destinations','sample','how'].includes(section)) {
    const routes = {
      'preview-home-en':'english', destinations:'destinations', 'sample-itinerary':'sample-itinerary', 'how-it-works':'how-it-works',
      resources:'resources', pricing:'pricing', 'about-itbmo':'about-itbmo',
      'partner-with-itbmo':'partner-with-itbmo', 'support-contact-en':'support-contact'
    };
    result = result.replace(/href="\.?\/([a-z-]+)\.html"/g, (attr,key) =>
      routes[key] ? `href="/${routes[key]}?lang=${lang}"` : attr);
  }
  if (section === 'how') {
    const durations = {
      de: [51,86,99,66,99],
      fr: [51,66,99,66,88],
      'pt-BR': [51,86,99,66,99],
      it: [51,86,99,66,99]
    }[lang];
    const displayDuration = seconds => Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    const playerLabels = [
      'STEP','English guide','Enlarged video','Close ×','Close enlarged video','Tutorial navigation',
      '← Previous','Next →','Replay','Start of walkthrough','End of walkthrough','Options after the tutorial',
      'Previous','Watch again','Next','Tutorial complete. What would you like to do next?',
      'First tutorial','You are at the start of the walkthrough.','Walkthrough complete','This is the last tutorial.',
      'Replay this tutorial from the beginning.'
    ];
    const playerCopy = Object.fromEntries(playerLabels.map(label => [label,messages.get(label)]));
    result = result
      .replace('data-tutorial-gallery data-language="en"', 'data-tutorial-gallery data-language="'+lang+'"')
      .replace(/\/videos\/(tutorial-0[1-5])-en(?:-v\d+)?\.(mp4|jpg|vtt)/g, (_,name,ext) =>
        '/videos/'+name+'-'+lang+'.'+ext)
      .replace(/(data-tutorial="([1-5])"[^>]*?data-duration=")[^"]+(".*?<span class="tg-lesson-duration">)[^<]+/g,
        (_,prefix,step,middle) => {
          const duration = displayDuration(durations[Number(step)-1]);
          return prefix+duration+middle+duration;
        })
      .replace(/(id="tg-watch"[^>]*>.*?<small>)[^<]+/, (_, prefix) => prefix+displayDuration(durations[0]))
      .replace('STEP 01 / 05', escapeHtml(playerCopy.STEP)+' 01 / 05')
      .replace(/(itbmo-tutorials\.js\?v=)[\d.]+/, (_,prefix) => prefix+'322')
      .replace('</head>', '<script type="application/json" id="tutorial-player-copy">'+
        JSON.stringify(playerCopy).replace(/</g,'\\u003c')+'</script></head>');
  }
  if (section === 'destinations') {
    result = result.replace(/href="\/destination-([a-z-]+)\.html"/g, 'href="/destinations/$1?lang='+lang+'" hreflang="'+lang+'"');
  }
  if (section === 'sample') {
    const copy = Object.fromEntries(sample.map(([key]) => [key, messages.get(key)]));
    result = result.replace('</head>', '<script type="application/json" id="sample-copy">'+
      JSON.stringify(copy).replace(/</g,'\\u003c')+'</script></head>');
    result = renderSampleDocument(result,lang,escapeHtml);
  }
  if (section === 'resources') {
    result = result.replace(/(href="\/api\/partners\?resource=[a-z0-9]+&amp;lang=)en"/g, (_, prefix) => prefix+lang+'"');
  }
  if (section === 'collaborate') {
    const attributes = ['Sending…','Thanks. We received your proposal and will review it carefully.','We could not send it. Contact']
      .map((key,index)=>'data-feedback-'+['pending','sent','error'][index]+'="'+escapeHtml(messages.get(key))+'"').join(' ');
    result = result.replace(/\bdata-partner-form\b/, 'data-partner-form '+attributes);
  }
  return result;
}
