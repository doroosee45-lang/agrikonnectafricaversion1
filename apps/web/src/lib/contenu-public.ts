/**
 * Contenu éditorial public — Filières, Opportunités et Contact direct (V1).
 *
 * FICHIER IDENTIQUE sur le Web (`apps/web/src/lib/contenu-public.ts`) et le
 * Mobile (`apps/Mobile/src/lib/contenu-public.ts`) : un test Mobile vérifie
 * l'égalité octet par octet. Données pures, sans import ; les images sont
 * associées par clé dans chaque application.
 *
 * Règles de rédaction :
 * - les repères des fiches végétales reprennent le référentiel Cultures de la V1
 *   (`backend/prisma/seed.js` : cycle, pH, besoin en eau), lui-même signalé
 *   « à valider par agronomes » ;
 * - aucune donnée chiffrée inventée pour l'élevage et l'aquaculture ;
 * - ce qui est disponible en V1 est distingué de ce qui viendra ensuite
 *   (charte d'architecture, V1 → V10).
 */

export type Texte = { fr: string; en: string };
export const tx = (texte: Texte, locale: string): string => (locale === 'en' ? texte.en : texte.fr);

export type CleImage =
  | 'manioc' | 'mais' | 'riz' | 'haricot' | 'arachide' | 'cacao' | 'cafe' | 'palmier' | 'bananier'
  | 'elevage' | 'terres' | 'recolte' | 'marche' | 'cooperative' | 'tracabilite' | 'formation'
  | 'technologie' | 'sol' | 'investissement' | 'carte' | 'champs';

export interface Speculation {
  slug: string;
  nom: Texte;
  image: CleImage;
  resume: Texte;
  reperes: Texte[];
}

export type SlugFiliere = 'vegetales' | 'elevage' | 'aquaculture' | 'perennes-transformation';

export interface Filiere {
  slug: SlugFiliere;
  titre: Texte;
  sousTitre: Texte;
  image: CleImage;
  presentation: Texte[];
  enjeux: Texte[];
  apportsV1: Texte[];
  /** Ce que la V1 ne couvre pas encore pour cette filière (dit franchement). */
  limiteV1?: Texte;
  speculations: Speculation[];
}

/* ─────────────────────────── Libellés d'interface ─────────────────────────── */

export const LIBELLES = {
  filiereSurtitre: { fr: 'Filière agricole', en: 'Agricultural value chain' },
  filieresSurtitre: { fr: 'Filières agricoles', en: 'Agricultural value chains' },
  filieresTitre: { fr: 'Filières végétales, animales & halieutiques', en: 'Crop, livestock & fish value chains' },
  filieresSousTitre: {
    fr: 'Quatre grandes filières pour organiser la production, la traçabilité et la commercialisation en Afrique centrale.',
    en: 'Four major value chains to organise production, traceability and marketing in Central Africa.',
  },
  retourAccueil: { fr: '← Retour à l’accueil', en: '← Back to home' },
  retourFilieres: { fr: '← Toutes les filières', en: '← All value chains' },
  decouvrir: { fr: 'Découvrir la filière', en: 'Discover the value chain' },
  presentation: { fr: 'Présentation de la filière', en: 'About this value chain' },
  enjeux: { fr: 'Enjeux en Afrique centrale et en RDC', en: 'Challenges in Central Africa and the DRC' },
  apportsV1: { fr: 'Ce que la plateforme apporte dès la V1', en: 'What the platform brings from V1' },
  limiteV1: { fr: 'Pas encore en V1', en: 'Not yet in V1' },
  fichesPratiques: { fr: 'Fiches pratiques des principales spéculations', en: 'Practical sheets for the main products' },
  sourceReperes: {
    fr: 'Repères issus du référentiel Cultures d’AgriKonnect (V1), à adapter aux conditions locales avec un agronome.',
    en: 'Benchmarks from the AgriKonnect crop referential (V1), to be adapted to local conditions with an agronomist.',
  },
  creerExploitation: { fr: 'Créer mon exploitation dans cette filière', en: 'Create my farm in this value chain' },
  autresFilieres: { fr: 'Explorer les autres filières', en: 'Explore the other value chains' },
  opportunitesSurtitre: { fr: 'Écosystème & opportunités', en: 'Ecosystem & opportunities' },
  opportunitesTitre: { fr: 'Toutes les opportunités d’AgriKonnect Africa', en: 'All AgriKonnect Africa opportunities' },
  opportunitesSousTitre: {
    fr: 'Une infrastructure numérique pour transformer l’agriculture africaine : des données fiables, des acteurs connectés et des échanges traçables, de la parcelle au marché.',
    en: 'A digital infrastructure to transform African agriculture: reliable data, connected actors and traceable trade, from plot to market.',
  },
  profilsTitre: { fr: 'Les opportunités par profil d’acteur', en: 'Opportunities by type of actor' },
  profilsSousTitre: {
    fr: 'Ce que chaque acteur peut faire aujourd’hui, et ce qui arrive avec les prochaines versions.',
    en: 'What each actor can do today, and what comes with the next versions.',
  },
  aujourdhui: { fr: 'Disponible aujourd’hui (V1)', en: 'Available today (V1)' },
  ensuite: { fr: 'Avec les prochaines versions', en: 'With the next versions' },
  feuilleDeRouteTitre: { fr: 'Feuille de route V1 → V10', en: 'Roadmap V1 → V10' },
  feuilleDeRouteSousTitre: {
    fr: 'La V1 est le socle actif aujourd’hui. Chaque version suivante s’y raccorde par ajout, sans remettre en cause les données déjà saisies.',
    en: 'V1 is the foundation live today. Each later version plugs into it by addition, without altering data already recorded.',
  },
  disponibleMaintenant: { fr: 'Disponible maintenant', en: 'Available now' },
  evolutionPrevue: { fr: 'Évolution prévue', en: 'Planned' },
  ctaTitre: { fr: 'Rejoignez le socle dès aujourd’hui', en: 'Join the foundation today' },
  ctaTexte: {
    fr: 'Créez votre compte, enregistrez vos exploitations et vos parcelles : vos données traçables seront prêtes pour chaque nouvelle version.',
    en: 'Create your account, record your farms and plots: your traceable data will be ready for every new version.',
  },
  creerCompte: { fr: 'Créer mon compte gratuitement', en: 'Create my free account' },
} satisfies Record<string, Texte>;

/* ─────────────────────────────── Filières ─────────────────────────────── */

const APPORTS_SOCLE: Texte[] = [
  {
    fr: 'Fiche d’exploitation (type, superficie, localisation administrative) et profil public facultatif, visible dans l’annuaire et sur la carte.',
    en: 'Farm record (type, area, administrative location) and an optional public profile shown in the directory and on the map.',
  },
  {
    fr: 'Adhésion à une coopérative avec consentement explicite sur les données partagées (profil, parcelles, récoltes).',
    en: 'Cooperative membership with explicit consent on shared data (profile, plots, harvests).',
  },
  {
    fr: 'Messagerie et appels intégrés entre producteurs, coopératives, agronomes et équipe support.',
    en: 'Built-in messaging and calls between producers, cooperatives, agronomists and the support team.',
  },
];

export const FILIERES: Filiere[] = [
  {
    slug: 'vegetales',
    titre: { fr: 'Filières végétales', en: 'Crop value chains' },
    sousTitre: {
      fr: 'Céréales, tubercules, légumineuses et maraîchage : la base de l’alimentation et des revenus ruraux.',
      en: 'Cereals, tubers, legumes and vegetables: the basis of food and rural income.',
    },
    image: 'champs',
    presentation: [
      {
        fr: 'Les cultures vivrières — manioc, maïs, riz, haricot, arachide — occupent la majorité des exploitations familiales d’Afrique centrale. Elles nourrissent les ménages et alimentent les marchés urbains.',
        en: 'Food crops — cassava, maize, rice, beans, groundnuts — cover most family farms in Central Africa. They feed households and supply urban markets.',
      },
      {
        fr: 'Le maraîchage (tomate, légumes-feuilles) se développe autour des villes, avec des cycles courts et une forte demande.',
        en: 'Vegetable growing (tomatoes, leafy greens) is expanding around cities, with short cycles and strong demand.',
      },
    ],
    enjeux: [
      { fr: 'Pertes après récolte et difficultés de stockage.', en: 'Post-harvest losses and storage difficulties.' },
      { fr: 'Accès limité aux semences et boutures de qualité, et à l’appui technique.', en: 'Limited access to quality seeds and cuttings, and to technical support.' },
      { fr: 'Production dispersée, difficile à regrouper et à valoriser auprès des acheteurs.', en: 'Scattered production, hard to pool and to sell to buyers.' },
      { fr: 'Peu de données fiables sur les surfaces, les rendements et l’origine des lots.', en: 'Little reliable data on areas, yields and lot origin.' },
    ],
    apportsV1: [
      {
        fr: 'Parcelles géolocalisées avec un code traçable unique PLT-CD-… et une superficie calculée à partir du tracé.',
        en: 'Geolocated plots with a unique trace code PLT-CD-… and an area computed from the outline.',
      },
      {
        fr: 'Suivi des cycles : culture en cours, date de plantation, statut de la parcelle et historique des cultures successives.',
        en: 'Cycle tracking: current crop, planting date, plot status and history of successive crops.',
      },
      {
        fr: 'Déclaration des récoltes avec un code de lot LOT-CD-… et calcul du rendement à partir de la surface.',
        en: 'Harvest declarations with a lot code LOT-CD-… and yield computed from the area.',
      },
      ...APPORTS_SOCLE,
    ],
    speculations: [
      {
        slug: 'manioc',
        nom: { fr: 'Manioc', en: 'Cassava' },
        image: 'manioc',
        resume: { fr: 'Tubercule de base de l’alimentation, cultivé par la plupart des ménages ruraux.', en: 'Staple tuber, grown by most rural households.' },
        reperes: [
          { fr: 'Cycle indicatif : environ 300 jours', en: 'Indicative cycle: about 300 days' },
          { fr: 'pH du sol : 5,5 à 6,8 · sols limoneux à sablo-limoneux', en: 'Soil pH: 5.5 to 6.8 · loamy to sandy-loam soils' },
          { fr: 'Rotation : après jachère ou légumineuse, avant haricot ou maïs', en: 'Rotation: after fallow or legumes, before beans or maize' },
        ],
      },
      {
        slug: 'mais',
        nom: { fr: 'Maïs', en: 'Maize' },
        image: 'mais',
        resume: { fr: 'Céréale de cycle court, pour la consommation, l’alimentation animale et la vente.', en: 'Short-cycle cereal, for food, animal feed and sale.' },
        reperes: [
          { fr: 'Cycle indicatif : environ 110 jours', en: 'Indicative cycle: about 110 days' },
          { fr: 'pH du sol : 5,5 à 7,0 · besoin en eau moyen', en: 'Soil pH: 5.5 to 7.0 · medium water need' },
          { fr: 'Rotation : après légumineuse, avant manioc ou arachide', en: 'Rotation: after legumes, before cassava or groundnuts' },
        ],
      },
      {
        slug: 'riz',
        nom: { fr: 'Riz', en: 'Rice' },
        image: 'riz',
        resume: { fr: 'Céréale de bas-fonds et de plaines inondables, à forte demande urbaine.', en: 'Lowland and floodplain cereal with strong urban demand.' },
        reperes: [
          { fr: 'Cycle indicatif : environ 130 jours', en: 'Indicative cycle: about 130 days' },
          { fr: 'pH du sol : 5,5 à 7,2 · sols argileux', en: 'Soil pH: 5.5 to 7.2 · clay soils' },
          { fr: 'Besoin en eau élevé', en: 'High water need' },
        ],
      },
      {
        slug: 'haricot',
        nom: { fr: 'Haricot', en: 'Beans' },
        image: 'haricot',
        resume: { fr: 'Légumineuse riche en protéines qui enrichit le sol en azote.', en: 'Protein-rich legume that adds nitrogen to the soil.' },
        reperes: [
          { fr: 'Cycle indicatif : environ 90 jours', en: 'Indicative cycle: about 90 days' },
          { fr: 'pH du sol : 5,8 à 7,0 · besoin en eau moyen', en: 'Soil pH: 5.8 to 7.0 · medium water need' },
          { fr: 'Culture de rotation recommandée après maïs ou manioc', en: 'Recommended rotation crop after maize or cassava' },
        ],
      },
      {
        slug: 'arachide',
        nom: { fr: 'Arachide', en: 'Groundnut' },
        image: 'arachide',
        resume: { fr: 'Oléagineux vivrier et commercial, bien adapté aux sols légers.', en: 'Food and cash oilseed, well suited to light soils.' },
        reperes: [
          { fr: 'Cycle indicatif : environ 100 jours', en: 'Indicative cycle: about 100 days' },
          { fr: 'pH du sol : 5,5 à 7,0 · sols sableux à sablo-limoneux', en: 'Soil pH: 5.5 to 7.0 · sandy to sandy-loam soils' },
          { fr: 'Besoin en eau moyen', en: 'Medium water need' },
        ],
      },
      {
        slug: 'tomate',
        nom: { fr: 'Tomate', en: 'Tomato' },
        image: 'recolte',
        resume: { fr: 'Culture maraîchère de cycle court, très demandée sur les marchés urbains.', en: 'Short-cycle vegetable crop in high demand on urban markets.' },
        reperes: [
          { fr: 'Cycle indicatif : environ 90 jours', en: 'Indicative cycle: about 90 days' },
          { fr: 'pH du sol : 5,8 à 7,0', en: 'Soil pH: 5.8 to 7.0' },
          { fr: 'Besoin en eau élevé', en: 'High water need' },
        ],
      },
    ],
  },
  {
    slug: 'elevage',
    titre: { fr: 'Élevage et cheptel', en: 'Livestock' },
    sousTitre: {
      fr: 'Bovins, petits ruminants et volaille : une source de protéines, d’épargne et de revenus pour les familles rurales.',
      en: 'Cattle, small ruminants and poultry: a source of protein, savings and income for rural families.',
    },
    image: 'elevage',
    presentation: [
      {
        fr: 'L’élevage complète l’agriculture dans de nombreuses exploitations : il valorise les résidus de culture, fournit de la fumure et constitue une épargne mobilisable.',
        en: 'Livestock complements crop farming on many farms: it uses crop residues, provides manure and acts as mobilisable savings.',
      },
      {
        fr: 'L’aviculture périurbaine progresse rapidement pour répondre à la demande des villes en viande et en œufs.',
        en: 'Peri-urban poultry farming is growing fast to meet urban demand for meat and eggs.',
      },
    ],
    enjeux: [
      { fr: 'Santé animale et accès aux services vétérinaires.', en: 'Animal health and access to veterinary services.' },
      { fr: 'Alimentation et abreuvement en saison sèche.', en: 'Feed and water during the dry season.' },
      { fr: 'Identification et traçabilité des animaux et des produits.', en: 'Identification and traceability of animals and products.' },
      { fr: 'Organisation des éleveurs pour accéder aux marchés.', en: 'Organising farmers to access markets.' },
    ],
    apportsV1: APPORTS_SOCLE,
    limiteV1: {
      fr: 'Le référentiel V1 couvre les cultures végétales : le suivi spécifique du cheptel (espèces, effectifs, santé animale) n’y figure pas encore et fera l’objet d’une évolution ultérieure.',
      en: 'The V1 referential covers crops: specific livestock tracking (species, herd size, animal health) is not included yet and will come in a later evolution.',
    },
    speculations: [
      {
        slug: 'bovins',
        nom: { fr: 'Bovins', en: 'Cattle' },
        image: 'elevage',
        resume: { fr: 'Élevage extensif ou semi-intensif, pour la viande, le lait et la traction.', en: 'Extensive or semi-intensive farming for meat, milk and draught power.' },
        reperes: [
          { fr: 'Pâturages et points d’eau à sécuriser en saison sèche', en: 'Secure pastures and water points in the dry season' },
          { fr: 'Suivi vétérinaire et vaccinations régulières', en: 'Veterinary follow-up and regular vaccinations' },
          { fr: 'Identification individuelle des animaux', en: 'Individual animal identification' },
        ],
      },
      {
        slug: 'caprins',
        nom: { fr: 'Caprins', en: 'Goats' },
        image: 'terres',
        resume: { fr: 'Petits ruminants adaptés aux petites exploitations, faciles à valoriser.', en: 'Small ruminants suited to smallholdings, easy to sell.' },
        reperes: [
          { fr: 'Abri sec et aéré, à l’écart de l’humidité', en: 'Dry, ventilated shelter away from damp' },
          { fr: 'Déparasitage et suivi sanitaire réguliers', en: 'Regular deworming and health checks' },
          { fr: 'Complément d’alimentation en saison sèche', en: 'Feed supplements in the dry season' },
        ],
      },
      {
        slug: 'volaille',
        nom: { fr: 'Volaille', en: 'Poultry' },
        image: 'marche',
        resume: { fr: 'Poulets de chair et pondeuses : cycles courts, forte demande urbaine.', en: 'Broilers and layers: short cycles, strong urban demand.' },
        reperes: [
          { fr: 'Biosécurité : accès contrôlé et hygiène du poulailler', en: 'Biosecurity: controlled access and coop hygiene' },
          { fr: 'Alimentation équilibrée et eau propre en continu', en: 'Balanced feed and clean water at all times' },
          { fr: 'Calendrier de vaccination à respecter', en: 'Follow the vaccination schedule' },
        ],
      },
    ],
  },
  {
    slug: 'aquaculture',
    titre: { fr: 'Aquaculture et pisciculture', en: 'Aquaculture and fish farming' },
    sousTitre: {
      fr: 'Des étangs et bassins pour produire localement le poisson consommé par les ménages.',
      en: 'Ponds and tanks to produce locally the fish eaten by households.',
    },
    image: 'terres',
    presentation: [
      {
        fr: 'Le réseau hydrographique d’Afrique centrale offre un fort potentiel piscicole. La pisciculture en étangs complète la pêche de capture et réduit la dépendance aux importations.',
        en: 'Central Africa’s river network offers strong fish-farming potential. Pond farming complements capture fisheries and reduces import dependence.',
      },
      {
        fr: 'Elle s’intègre bien aux exploitations agricoles : les sous-produits végétaux peuvent contribuer à l’alimentation des poissons.',
        en: 'It fits well into crop farms: plant by-products can contribute to fish feed.',
      },
    ],
    enjeux: [
      { fr: 'Accès à des alevins de qualité.', en: 'Access to quality fingerlings.' },
      { fr: 'Coût et disponibilité de l’aliment.', en: 'Cost and availability of feed.' },
      { fr: 'Qualité de l’eau et entretien des étangs.', en: 'Water quality and pond maintenance.' },
      { fr: 'Conservation et transport du poisson frais.', en: 'Preserving and transporting fresh fish.' },
    ],
    apportsV1: APPORTS_SOCLE,
    limiteV1: {
      fr: 'Le référentiel V1 couvre les cultures végétales : le suivi des bassins et des espèces de poissons n’y figure pas encore et fera l’objet d’une évolution ultérieure.',
      en: 'The V1 referential covers crops: pond and fish species tracking is not included yet and will come in a later evolution.',
    },
    speculations: [
      {
        slug: 'tilapia',
        nom: { fr: 'Tilapia', en: 'Tilapia' },
        image: 'terres',
        resume: { fr: 'Poisson robuste, bien adapté à l’élevage en étang.', en: 'Hardy fish, well suited to pond farming.' },
        reperes: [
          { fr: 'Étangs bien alimentés en eau et vidangeables', en: 'Ponds with good water supply that can be drained' },
          { fr: 'Alimentation régulière et suivi de la croissance', en: 'Regular feeding and growth monitoring' },
          { fr: 'Contrôle de la reproduction pour éviter le surpeuplement', en: 'Control breeding to avoid overcrowding' },
        ],
      },
      {
        slug: 'clarias',
        nom: { fr: 'Clarias (poisson-chat)', en: 'Clarias (catfish)' },
        image: 'terres',
        resume: { fr: 'Poisson-chat apprécié sur les marchés, tolérant aux eaux peu oxygénées.', en: 'Catfish valued on markets, tolerant of low-oxygen water.' },
        reperes: [
          { fr: 'Bassins protégés contre les fuites et les prédateurs', en: 'Tanks protected against escapes and predators' },
          { fr: 'Alimentation riche en protéines', en: 'Protein-rich feed' },
          { fr: 'Tri régulier des poissons par taille', en: 'Regular grading of fish by size' },
        ],
      },
    ],
  },
  {
    slug: 'perennes-transformation',
    titre: { fr: 'Filières pérennes et transformation', en: 'Perennial crops and processing' },
    sousTitre: {
      fr: 'Cacao, café, palmier à huile et banane : des cultures de rente à valoriser par la qualité et l’origine.',
      en: 'Cocoa, coffee, oil palm and banana: cash crops to add value through quality and origin.',
    },
    image: 'cacao',
    presentation: [
      {
        fr: 'Les cultures pérennes occupent les parcelles pendant de nombreuses années. Elles demandent un entretien régulier et une bonne gestion des plantations.',
        en: 'Perennial crops occupy plots for many years. They require regular maintenance and good plantation management.',
      },
      {
        fr: 'La transformation locale (fermentation et séchage du cacao, extraction de l’huile de palme, torréfaction) retient davantage de valeur dans les zones de production.',
        en: 'Local processing (cocoa fermentation and drying, palm oil extraction, roasting) keeps more value in producing areas.',
      },
    ],
    enjeux: [
      { fr: 'Renouvellement des plantations vieillissantes.', en: 'Renewing ageing plantations.' },
      { fr: 'Qualité des fèves, des cerises et de l’huile après récolte.', en: 'Quality of beans, cherries and oil after harvest.' },
      { fr: 'Preuve de l’origine exigée par les acheteurs et les marchés internationaux.', en: 'Proof of origin required by buyers and international markets.' },
      { fr: 'Accès aux équipements de transformation.', en: 'Access to processing equipment.' },
    ],
    apportsV1: [
      {
        fr: 'Cacao, café robusta, palmier à huile et bananier figurent au référentiel V1 : chaque plantation est une parcelle géolocalisée avec son code PLT-CD-….',
        en: 'Cocoa, robusta coffee, oil palm and banana are in the V1 referential: each plantation is a geolocated plot with its PLT-CD-… code.',
      },
      {
        fr: 'Chaque récolte déclarée reçoit un code de lot LOT-CD-…, première brique de la preuve d’origine.',
        en: 'Each declared harvest gets a LOT-CD-… lot code, the first building block of proof of origin.',
      },
      ...APPORTS_SOCLE,
    ],
    limiteV1: {
      fr: 'Le suivi des étapes de transformation et la certification d’origine ne sont pas en V1 : ils relèvent des évolutions marketplace (V2) et certification (V9).',
      en: 'Processing-step tracking and origin certification are not in V1: they belong to the marketplace (V2) and certification (V9) evolutions.',
    },
    speculations: [
      {
        slug: 'cacao',
        nom: { fr: 'Cacao', en: 'Cocoa' },
        image: 'cacao',
        resume: { fr: 'Culture de rente des zones forestières humides, valorisée par la qualité des fèves.', en: 'Cash crop of humid forest zones, valued for bean quality.' },
        reperes: [
          { fr: 'pH du sol : 5,0 à 7,0 · altitude jusqu’à 900 m', en: 'Soil pH: 5.0 to 7.0 · altitude up to 900 m' },
          { fr: 'Besoin en eau élevé', en: 'High water need' },
          { fr: 'Fermentation et séchage déterminants pour la qualité', en: 'Fermentation and drying are key to quality' },
        ],
      },
      {
        slug: 'cafe-robusta',
        nom: { fr: 'Café robusta', en: 'Robusta coffee' },
        image: 'cafe',
        resume: { fr: 'Caféier de basse et moyenne altitude, culture historique de la région.', en: 'Low- and mid-altitude coffee, a historic crop of the region.' },
        reperes: [
          { fr: 'pH du sol : 5,5 à 6,5', en: 'Soil pH: 5.5 to 6.5' },
          { fr: 'Besoin en eau élevé', en: 'High water need' },
          { fr: 'Récolte des cerises à maturité, séchage soigné', en: 'Pick ripe cherries, dry them carefully' },
        ],
      },
      {
        slug: 'palmier-a-huile',
        nom: { fr: 'Palmier à huile', en: 'Oil palm' },
        image: 'palmier',
        resume: { fr: 'Source d’huile alimentaire et de revenus réguliers tout au long de l’année.', en: 'Source of cooking oil and regular income all year round.' },
        reperes: [
          { fr: 'pH du sol : 4,5 à 6,5', en: 'Soil pH: 4.5 to 6.5' },
          { fr: 'Besoin en eau élevé', en: 'High water need' },
          { fr: 'Extraction rapide après la coupe des régimes', en: 'Extract quickly after cutting the bunches' },
        ],
      },
      {
        slug: 'bananier',
        nom: { fr: 'Bananier et plantain', en: 'Banana and plantain' },
        image: 'bananier',
        resume: { fr: 'Culture vivrière et commerciale, très présente dans les exploitations familiales.', en: 'Food and cash crop, very common on family farms.' },
        reperes: [
          { fr: 'Cycle indicatif : environ 300 jours', en: 'Indicative cycle: about 300 days' },
          { fr: 'pH du sol : 5,5 à 7,0 · besoin en eau élevé', en: 'Soil pH: 5.5 to 7.0 · high water need' },
          { fr: 'Rejets sains pour renouveler la bananeraie', en: 'Healthy suckers to renew the plantation' },
        ],
      },
    ],
  },
];

export const trouverFiliere = (slug: string | undefined) => FILIERES.find((filiere) => filiere.slug === slug);

/* ─────────────────────────── Opportunités par profil ─────────────────────────── */

export type IdProfil = 'producteurs' | 'acheteurs' | 'transporteurs' | 'universites' | 'partenaires';

export interface ProfilActeur {
  id: IdProfil;
  titre: Texte;
  image: CleImage;
  accroche: Texte;
  aujourdhui: Texte[];
  ensuite: Texte[];
}

export const PROFILS_ACTEURS: ProfilActeur[] = [
  {
    id: 'producteurs',
    titre: { fr: 'Producteurs & coopératives', en: 'Producers & cooperatives' },
    image: 'cooperative',
    accroche: { fr: 'Structurer sa production et prouver son origine.', en: 'Structure production and prove its origin.' },
    aujourdhui: [
      { fr: 'Exploitations, parcelles géolocalisées PLT-CD et récoltes traçables LOT-CD', en: 'Farms, geolocated PLT-CD plots and traceable LOT-CD harvests' },
      { fr: 'Coopératives : invitations, import de membres, consentement sur les données', en: 'Cooperatives: invitations, member import, data consent' },
      { fr: 'Profil public dans l’annuaire et sur la carte', en: 'Public profile in the directory and on the map' },
    ],
    ensuite: [
      { fr: 'Vente des lots traçables sur la marketplace et offres groupées (V2)', en: 'Selling traceable lots on the marketplace and pooled offers (V2)' },
      { fr: 'Conseil satellitaire et capteurs terrain (V3, V4)', en: 'Satellite advice and field sensors (V3, V4)' },
    ],
  },
  {
    id: 'acheteurs',
    titre: { fr: 'Acheteurs & agro-industriels', en: 'Buyers & agro-industry' },
    image: 'marche',
    accroche: { fr: 'Trouver une production fiable et d’origine connue.', en: 'Find reliable production of known origin.' },
    aujourdhui: [
      { fr: 'Annuaire et fiches publiques des exploitations (surfaces, cultures, parcelles et lots publics)', en: 'Directory and public farm profiles (areas, crops, public plots and lots)' },
      { fr: 'Formulaire de contact transmis au producteur sans exposer ses coordonnées', en: 'Contact form forwarded to the producer without exposing their details' },
      { fr: 'Compte « Entreprise agricole » pour gérer ses propres exploitations', en: '“Agricultural company” account to manage its own farms' },
    ],
    ensuite: [
      { fr: 'Demandes d’achat, commandes et facturation reliées aux lots (V2)', en: 'Purchase requests, orders and invoicing linked to lots (V2)' },
      { fr: 'Paiement sécurisé et séquestre (V7)', en: 'Secure payment and escrow (V7)' },
    ],
  },
  {
    id: 'transporteurs',
    titre: { fr: 'Transporteurs & logisticiens', en: 'Transporters & logistics' },
    image: 'tracabilite',
    accroche: { fr: 'Relier les zones de production aux marchés.', en: 'Connect production areas to markets.' },
    aujourdhui: [
      { fr: 'Carte publique des exploitations et des bassins de production', en: 'Public map of farms and production areas' },
      { fr: 'Codes de lot LOT-CD qui identifient chaque récolte transportée', en: 'LOT-CD codes identifying each harvest transported' },
    ],
    ensuite: [
      { fr: 'Demandes de devis, missions de transport et suivi logistique (V2)', en: 'Quote requests, transport jobs and logistics tracking (V2)' },
      { fr: 'Paiement Mobile Money à la livraison (V7)', en: 'Mobile Money payment on delivery (V7)' },
    ],
  },
  {
    id: 'universites',
    titre: { fr: 'Universités & chercheurs', en: 'Universities & researchers' },
    image: 'formation',
    accroche: { fr: 'Appuyer la recherche agronomique sur des données de terrain.', en: 'Support agronomic research with field data.' },
    aujourdhui: [
      { fr: 'Fondations de la plateforme académique posées dans le socle V1 (sans activation)', en: 'Academic platform foundations laid in the V1 core (not activated)' },
      { fr: 'Statistiques de sol agrégées et anonymisées publiées sur le site', en: 'Aggregated, anonymised soil statistics published on the site' },
    ],
    ensuite: [
      { fr: 'AgriKonnect Académia : universités, laboratoires et bibliothèque ouverte (V2)', en: 'AgriKonnect Academia: universities, labs and open library (V2)' },
      { fr: 'Données spatiales et satellitaires pour la recherche (V3)', en: 'Spatial and satellite data for research (V3)' },
    ],
  },
  {
    id: 'partenaires',
    titre: { fr: 'Agronomes & partenaires financiers et institutionnels', en: 'Agronomists & financial and institutional partners' },
    image: 'investissement',
    accroche: { fr: 'Accompagner et financer une agriculture mesurée.', en: 'Support and finance measured agriculture.' },
    aujourdhui: [
      { fr: 'Compte Agronome : référentiel agronomique et échanges avec les producteurs par la messagerie', en: 'Agronomist account: agronomic referential and messaging with producers' },
      { fr: 'Fiches publiques des exploitations et statistiques de sol agrégées pour identifier les bassins de production', en: 'Public farm profiles and aggregated soil statistics to identify production areas' },
    ],
    ensuite: [
      { fr: 'Finance agricole inclusive : financement participatif, épargne, contrats à terme (V5)', en: 'Inclusive agricultural finance: crowdfunding, savings, forward contracts (V5)' },
      { fr: 'Certification d’origine et crédits carbone MRV (V9)', en: 'Origin certification and MRV carbon credits (V9)' },
    ],
  },
];

/* ─────────────────────────── Feuille de route V1 → V10 ─────────────────────────── */

export interface EtapeFeuilleDeRoute {
  version: string;
  titre: Texte;
  points: Texte[];
  disponible: boolean;
}

export const FEUILLE_DE_ROUTE: EtapeFeuilleDeRoute[] = [
  {
    version: 'V1',
    disponible: true,
    titre: { fr: 'Socle : identité, parcelles et traçabilité', en: 'Foundation: identity, plots and traceability' },
    points: [
      { fr: 'Identité agricole et comptes multi-organisations', en: 'Agricultural identity and multi-organisation accounts' },
      { fr: 'Parcelles géolocalisées PLT-CD et récoltes traçables LOT-CD', en: 'Geolocated PLT-CD plots and traceable LOT-CD harvests' },
      { fr: 'Coopératives, messagerie, appels et notifications', en: 'Cooperatives, messaging, calls and notifications' },
    ],
  },
  {
    version: 'V2',
    disponible: false,
    titre: { fr: 'Marketplace, logistique et AgriKonnect Académia', en: 'Marketplace, logistics and AgriKonnect Academia' },
    points: [
      { fr: 'Marketplace B2B/B2C reliée aux lots traçables', en: 'B2B/B2C marketplace linked to traceable lots' },
      { fr: 'Transport et logistique', en: 'Transport and logistics' },
      { fr: 'Universités, laboratoires et bibliothèque ouverte', en: 'Universities, labs and open library' },
    ],
  },
  {
    version: 'V3',
    disponible: false,
    titre: { fr: 'Intelligence spatiale et satellitaire', en: 'Spatial and satellite intelligence' },
    points: [
      { fr: 'Sans matériel physique : NASA POWER, ISRIC SoilGrids, Sentinel-2, Open-Meteo', en: 'No hardware needed: NASA POWER, ISRIC SoilGrids, Sentinel-2, Open-Meteo' },
      { fr: 'Conseil vocal par intelligence artificielle', en: 'AI voice advice' },
    ],
  },
  {
    version: 'V4',
    disponible: false,
    titre: { fr: 'Capteurs IoT terrain', en: 'Field IoT sensors' },
    points: [{ fr: 'Mesures de terrain et alertes agronomiques en temps réel', en: 'Field measurements and real-time agronomic alerts' }],
  },
  {
    version: 'V5',
    disponible: false,
    titre: { fr: 'Finance agricole inclusive', en: 'Inclusive agricultural finance' },
    points: [{ fr: 'Financement participatif, épargne agricole et contrats de récolte à terme', en: 'Crowdfunding, agricultural savings and forward harvest contracts' }],
  },
  {
    version: 'V6',
    disponible: false,
    titre: { fr: 'Réseau social agricole', en: 'Agricultural social network' },
    points: [{ fr: 'Communautés de pratiques et entraide terrain', en: 'Communities of practice and field mutual aid' }],
  },
  {
    version: 'V7',
    disponible: false,
    titre: { fr: 'Paiements sécurisés', en: 'Secure payments' },
    points: [{ fr: 'Mobile Money (M-Pesa, Airtel Money, Orange Money) et séquestre (escrow)', en: 'Mobile Money (M-Pesa, Airtel Money, Orange Money) and escrow' }],
  },
  {
    version: 'V8',
    disponible: false,
    titre: { fr: 'IA prédictive', en: 'Predictive AI' },
    points: [{ fr: 'Prévision des rendements et aide à la décision agronomique', en: 'Yield forecasting and agronomic decision support' }],
  },
  {
    version: 'V9',
    disponible: false,
    titre: { fr: 'Conformité, certification et carbone', en: 'Compliance, certification and carbon' },
    points: [{ fr: 'Conformité internationale, certification d’origine et crédits carbone MRV', en: 'International compliance, origin certification and MRV carbon credits' }],
  },
  {
    version: 'V10',
    disponible: false,
    titre: { fr: 'Interopérabilité continentale', en: 'Continental interoperability' },
    points: [{ fr: 'Multi-pays, API ouverte aux partenaires et souveraineté des données agricoles africaines', en: 'Multi-country, open partner API and sovereignty of African agricultural data' }],
  },
];

// ─────────────────────────────────────────────────────────────
// CONTACT DIRECT — page publique (Web /public/contact, Mobile /contact)
// Envoi sans compte : POST /api/v1/public/contact (persistance + copie e-mail).
// ─────────────────────────────────────────────────────────────

/** Objets acceptés par l'API (`backend/src/modules/public/public.schema.js`). */
export type ObjetContact = 'PARTNERSHIP' | 'SUPPORT' | 'COOPERATIVE_PRODUCER' | 'GENERAL_INFORMATION' | 'OTHER';

export const OBJETS_CONTACT: { id: ObjetContact; libelle: Texte }[] = [
  { id: 'PARTNERSHIP', libelle: { fr: 'Partenariat', en: 'Partnership' } },
  { id: 'SUPPORT', libelle: { fr: 'Support / Assistance', en: 'Support / Assistance' } },
  { id: 'COOPERATIVE_PRODUCER', libelle: { fr: 'Coopérative / Producteur', en: 'Cooperative / Producer' } },
  { id: 'GENERAL_INFORMATION', libelle: { fr: 'Information générale', en: 'General information' } },
  { id: 'OTHER', libelle: { fr: 'Autre', en: 'Other' } },
];

/** Coordonnées officielles de la structure (validées le 2026-12-03). */
export const COORDONNEES_OFFICIELLES = {
  email: 'contact@agrikonnect.africa',
  adresse: { fr: 'Kinshasa, République démocratique du Congo', en: 'Kinshasa, Democratic Republic of the Congo' },
  horaires: { fr: 'Du lundi au samedi, de 8 h à 18 h (heure de Kinshasa, WAT)', en: 'Monday to Saturday, 8 am to 6 pm (Kinshasa time, WAT)' },
} as const;

export const LIBELLES_CONTACT = {
  surtitre: { fr: 'CONTACT DIRECT', en: 'DIRECT CONTACT' },
  titre: { fr: 'Contactez AgriKonnect Africa', en: 'Contact AgriKonnect Africa' },
  sousTitre: {
    fr: 'Une question, un projet de partenariat, besoin d’assistance ? Écrivez-nous sans créer de compte : notre équipe vous répond par e-mail.',
    en: 'A question, a partnership project, need assistance? Write to us without an account: our team replies by e-mail.',
  },
  retourAccueil: { fr: '← Retour à l’accueil', en: '← Back to home' },
  coordonneesTitre: { fr: 'Coordonnées officielles', en: 'Official contact details' },
  adresse: { fr: 'Adresse', en: 'Address' },
  email: { fr: 'E-mail', en: 'E-mail' },
  horaires: { fr: 'Horaires d’assistance', en: 'Support hours' },
  liensTitre: { fr: 'Aller plus loin', en: 'Go further' },
  inscription: { fr: 'Créer un compte gratuitement', en: 'Create a free account' },
  opportunites: { fr: 'Découvrir les opportunités', en: 'Discover the opportunities' },
  producteur: { fr: 'Écrire à un producteur (annuaire)', en: 'Write to a producer (directory)' },
  formulaireTitre: { fr: 'Envoyer un message', en: 'Send a message' },
  formulaireSousTitre: {
    fr: 'Les champs marqués * sont obligatoires. Aucun compte n’est nécessaire.',
    en: 'Fields marked * are required. No account is needed.',
  },
  champNom: { fr: 'Nom complet ou nom de la structure *', en: 'Full name or organisation name *' },
  champEmail: { fr: 'Adresse e-mail de réponse *', en: 'Reply e-mail address *' },
  champTelephone: { fr: 'Téléphone / WhatsApp', en: 'Phone / WhatsApp' },
  facultatif: { fr: 'facultatif', en: 'optional' },
  champObjet: { fr: 'Objet de la demande *', en: 'Subject of your request *' },
  choisirObjet: { fr: 'Choisir un objet', en: 'Choose a subject' },
  champMessage: { fr: 'Message détaillé *', en: 'Detailed message *' },
  aideMessage: { fr: '10 caractères minimum.', en: '10 characters minimum.' },
  erreurNom: { fr: 'Indiquez votre nom ou celui de votre structure (2 caractères minimum).', en: 'Enter your name or your organisation’s (2 characters minimum).' },
  erreurEmail: { fr: 'Adresse e-mail invalide.', en: 'Invalid e-mail address.' },
  erreurTelephone: { fr: 'Numéro invalide : chiffres, espaces, parenthèses, tirets et + uniquement.', en: 'Invalid number: digits, spaces, brackets, dashes and + only.' },
  erreurObjet: { fr: 'Choisissez l’objet de votre demande.', en: 'Choose the subject of your request.' },
  erreurMessage: { fr: 'Votre message doit contenir au moins 10 caractères.', en: 'Your message must contain at least 10 characters.' },
  envoyer: { fr: 'Envoyer le message', en: 'Send the message' },
  envoi: { fr: 'Envoi en cours…', en: 'Sending…' },
  succesTitre: { fr: 'Message bien reçu', en: 'Message received' },
  succesTexte: {
    fr: 'Merci ! Votre message est enregistré. L’équipe AgriKonnect Africa vous répondra à l’adresse indiquée.',
    en: 'Thank you! Your message has been recorded. The AgriKonnect Africa team will reply to the address you provided.',
  },
  nouveauMessage: { fr: 'Écrire un autre message', en: 'Write another message' },
  confidentialite: {
    fr: 'Vos coordonnées servent uniquement à vous répondre : elles ne sont ni publiées ni transmises à des tiers.',
    en: 'Your details are only used to reply to you: they are never published or passed on to third parties.',
  },
} satisfies Record<string, Texte>;

export interface ValeursContact {
  fullName: string;
  email: string;
  phone: string;
  subject: ObjetContact | '';
  message: string;
}

export type ErreursContact = Partial<Record<keyof ValeursContact, Texte>>;

/**
 * Validation côté client, alignée sur le schéma Zod du serveur (qui reste
 * l'autorité : une règle contournée ici est refusée en 422 par l'API).
 */
export const validerContact = (valeurs: ValeursContact): ErreursContact => {
  const erreurs: ErreursContact = {};
  if (valeurs.fullName.trim().length < 2) erreurs.fullName = LIBELLES_CONTACT.erreurNom;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valeurs.email.trim())) erreurs.email = LIBELLES_CONTACT.erreurEmail;
  if (valeurs.phone.trim() && !/^\+?[0-9 ().-]{6,30}$/.test(valeurs.phone.trim())) erreurs.phone = LIBELLES_CONTACT.erreurTelephone;
  if (!valeurs.subject) erreurs.subject = LIBELLES_CONTACT.erreurObjet;
  if (valeurs.message.trim().length < 10) erreurs.message = LIBELLES_CONTACT.erreurMessage;
  return erreurs;
};

// ─────────────────────────────────────────────────────────────
// ÉCRIRE AU PRODUCTEUR — fiche publique d'exploitation
// (Web /public/farms/:slug, Mobile /public-site/farm/:slug).
// Envoi : POST /api/v1/public/farms/:slug/contact (PUB-06) ; le message est
// déposé dans les notifications du producteur, sans jamais révéler ses
// coordonnées. Canal distinct du contact direct AgriKonnect Africa ci-dessus.
// ─────────────────────────────────────────────────────────────

export const LIBELLES_PRODUCTEUR = {
  titre: { fr: 'Écrire au producteur', en: 'Write to the farmer' },
  confidentialite: {
    fr: 'Le message est transmis au producteur sans révéler vos coordonnées ni les siennes. Pour une mise en relation commerciale, la messagerie interne de votre espace reste le canal privilégié.',
    en: 'The message is forwarded to the farmer without revealing your contact details or theirs. For a business connection, the internal messaging in your space remains the preferred channel.',
  },
  champNom: { fr: 'Votre nom', en: 'Your name' },
  aideNom: { fr: 'Nom et prénom', en: 'Full name' },
  champEmail: { fr: 'E-mail de réponse', en: 'Reply email' },
  champTelephone: { fr: 'Téléphone', en: 'Phone' },
  facultatif: { fr: 'facultatif', en: 'optional' },
  champMessage: { fr: 'Message', en: 'Message' },
  aideMessage: { fr: 'Volume recherché, période, conditions…', en: 'Volume sought, period, terms…' },
  erreurMessage: { fr: 'Message trop court (10 caractères minimum).', en: 'Message too short (10 characters minimum).' },
  erreurEmail: { fr: 'Adresse e-mail invalide.', en: 'Invalid e-mail address.' },
  envoyer: { fr: 'Transmettre le message', en: 'Forward the message' },
  envoi: { fr: 'Envoi en cours…', en: 'Sending…' },
  succes: { fr: 'Message transmis au producteur.', en: 'Message forwarded to the farmer.' },
} satisfies Record<string, Texte>;

/* ─────────────────────────── Page « À propos » (audit WM-M7) ─────────────────────────── */

/**
 * Versions affichées sur « À propos » : TOUJOURS dérivées de la feuille de
 * route V1 → V10 ci-dessus (source unique, Web et Mobile). Les anciennes
 * listes figées V1 → V5 se présentaient à tort comme « périmètre livré ».
 */
export interface VersionAPropos {
  tag: string;
  name: string;
  body: string;
  disponible: boolean;
}

export const versionsAPropos = (locale: string): VersionAPropos[] =>
  FEUILLE_DE_ROUTE.map((etape) => ({
    tag: etape.version,
    name: tx(etape.titre, locale),
    body: etape.points.map((point) => tx(point, locale)).join(' · '),
    disponible: etape.disponible,
  }));

/** Rôles de contrôle attribués par un administrateur en V1 (jamais à l'inscription). */
export const ROLES_ATTRIBUES_V1 = ['ADMIN', 'MODERATOR'] as const;

export const LIBELLES_A_PROPOS = {
  perimetre: {
    fr: 'Dix versions sur la feuille de route : la V1 est en service, les suivantes sont des évolutions prévues.',
    en: 'Ten versions on the roadmap: V1 is live, the following ones are planned evolutions.',
  },
  enService: { fr: 'En service', en: 'Live' },
  prevue: { fr: 'Évolution prévue', en: 'Planned' },
  rolesAttribues: {
    fr: 'Administrateur et modérateur. Ces rôles donnent accès à des données sensibles : ils ne sont jamais accordés à l’inscription.',
    en: 'Administrator and moderator. These roles give access to sensitive data: they are never granted at sign-up.',
  },
} satisfies Record<string, Texte>;
