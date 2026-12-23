/* Réglages du site. C'est le seul fichier à modifier pour changer une coordonnée,
   une ville, une catégorie ou un tarif. */
window.RIO_CONFIG = {
  /* Neon. Ces adresses sont publiques : la protection vient des règles de neon/schema.sql. */
  authUrl: 'https://ep-falling-bread-bmuf685q.neonauth.c-18.us-east-1.aws.neon.tech/neondb/auth',
  dataUrl: 'https://ep-falling-bread-bmuf685q.apirest.c-18.us-east-1.aws.neon.tech/neondb/rest/v1',
  functionUrl: 'https://br-orange-forest-bmtgssaf-api.compute.c-18.us-east-1.aws.neon.tech',
  /* Chemin du site qui relaie les connexions vers authUrl (voir vercel.json et _redirects).
     Sans relais, Safari refuse le cookie de session. Mettre '' si l'hébergeur n'en permet pas. */
  authProxy: '/api/auth',

  contactEmail: 'Serviciorio@hotmail.com',
  // Laisser vide tant que le compte n'existe pas : le lien est alors masqué.
  social: { whatsapp: '', facebook: '', x: '', youtube: '' },

  currency: 'RD$',

  cities: [
    'Santo Domingo', 'Santiago', 'Puerto Plata', 'La Romana', 'San Pedro de Macorís', 'Higüey',
    'La Vega', 'Barahona', 'Bonao', 'San Cristóbal', 'San Francisco de Macorís', 'Pedernales'
  ],

  /* Ces textes sont enregistrés avec les annonces. Après la mise en ligne, on peut en
     ajouter, mais en changer un détacherait les annonces déjà publiées. Leur traduction
     se trouve dans js/translations.js. */
  categories: [
    {
      value: 'Acheter et vendre', icon: 'tag',
      children: ['Accessoires informatiques', 'Appareils électroménagers', 'Appareils photo et caméras', 'Articles pour bébés', 'Articles de sport et exercice', 'Audio', 'Commercial et industriel', 'Équipement électronique', 'Instruments de musique', 'Jeux vidéo et consoles', 'Livres', 'Loisirs et artisanat', 'Maison et décoration', 'Jardin et extérieur', 'Matériaux pour la rénovation', 'Meubles', 'Objets gratuits', 'Ordinateurs', 'Outils', 'Santé et besoins spéciaux', 'Téléphones', 'Télé et vidéo', 'Vélos', 'Vêtements', 'Autre']
    },
    {
      value: 'Autos et véhicules', icon: 'car',
      children: ['Autos et camions', 'Pièces de véhicules, pneus, accessoires', 'Services automobiles', 'Motos', 'Autre']
    },
    {
      value: 'Immobilier', icon: 'building',
      children: ['À louer', 'À vendre', 'Services immobiliers']
    },
    {
      value: 'Emplois', icon: 'briefcase',
      children: ['Administration et réception', 'Bars, restauration et tourisme', 'Chauffeurs et gardiens de sécurité', 'Comptabilité et gestion', 'Coiffure, esthétique et spa', "Construction et main-d'œuvre", 'Garderie', 'Nettoyage et ménage', 'Programmation et informatique', 'Santé', 'Service à la clientèle', 'Temps partiel et étudiants', 'Travail général', 'Télé, médias et mode', 'Vente et vente au détail', 'Web et infographie', 'Autre']
    }
  ],
  // Affichage seulement : le prix réellement encaissé est fixé dans neon/functions/api.js.
  plans: {
    monthly: { name: 'Mensuel', price: '1.00', months: 1, per: '1 mois' },
    quarterly: { name: 'Trimestriel', price: '2.80', months: 3, per: '3 mois' },
    yearly: { name: 'Annuel', price: '11.00', months: 12, per: '12 mois' }
  }
};
