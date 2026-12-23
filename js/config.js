/* Réglages du site. C'est le seul fichier à modifier pour changer une coordonnée,
   une ville, une catégorie ou un tarif. */
window.RIO_CONFIG = {
  supabaseUrl: 'https://qoojqtavpuigfonunyws.supabase.co',
  // Clé publique « anon » : elle est faite pour être visible dans le navigateur.
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFvb2pxdGF2cHVpZ2ZvbnVueXdzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDM3Njg3ODIsImV4cCI6MjA1OTM0NDc4Mn0.u4-fkhMzWyX1OE5RAFjH0usereP0Bu3687_uP4VUFE8',
  paypalClientId: 'Ac7am298OHaohcLNb7KISgVG96Clh7x0Eof-I_r7lZzAtUrPbCoKUl-SF0Vhbu35jH60EdCh0wjqtHpa',

  contactEmail: 'Serviciorio@hotmail.com',
  // Laisser vide tant que le compte n'existe pas : le lien est alors masqué.
  social: { whatsapp: '', facebook: '', x: '', youtube: '' },

  currency: 'RD$',
  // Indicatif ajouté aux numéros WhatsApp saisis sur 10 chiffres sans indicatif.
  defaultDialCode: '1',

  cities: [
    'Santo Domingo', 'Santiago', 'Puerto Plata', 'La Romana', 'San Pedro de Macorís', 'Higüey',
    'La Vega', 'Barahona', 'Bonao', 'San Cristóbal', 'San Francisco de Macorís', 'Pedernales'
  ],

  /* Les valeurs des catégories sont celles déjà enregistrées dans la base.
     Pour corriger un libellé sans perdre les annonces existantes, utiliser `labels`. */
  categories: [
    {
      value: 'Acheter et vendre', icon: 'tag',
      children: ['Accessoires informatiques', 'Appareils électroménagers', 'Appareils photo et caméras', 'Articles pour bébés', 'Articles de sport et exercice', 'Audio', 'Commercial et industriel', 'Equipement électronique', 'Instruments de musique', 'Jeux vidéo et conseoles', 'Livres', 'Loisirs et artisanat', 'Maison-intérieur', 'Maison- Extérieur et jardin', 'Matériaux pour la rénovation', 'Meubles', 'Objets gratuits', 'Ordinanteur', 'Outils', 'Santé et besoins spéciaux', 'Téléphones', 'Télé et vidéo', 'Vélos', 'Vêtements', 'Autre']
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
      children: ['Administration et réception', 'Bars, restauration et tourisme', 'Chauffeurs et gardiens de sécurité', 'Comptabilité et gestion', 'Coiffure, esthétique et spa', "Construction et main-d'œuve", 'Garderie', 'Néttoyage et ménage', 'Programmation et informatique', 'Santé', 'Service à la clientèle', 'Temps partiel et étudiants', 'Travail général', 'Télé, médias et mode', 'Vente et vente au détail', 'Web et infographie', 'Autre']
    }
  ],
  labels: {
    'Equipement électronique': 'Équipement électronique',
    'Jeux vidéo et conseoles': 'Jeux vidéo et consoles',
    'Maison-intérieur': 'Maison, intérieur',
    'Maison- Extérieur et jardin': 'Maison, extérieur et jardin',
    'Ordinanteur': 'Ordinateurs',
    "Construction et main-d'œuve": "Construction et main-d'œuvre",
    'Néttoyage et ménage': 'Nettoyage et ménage'
  },

  plans: {
    monthly: { name: 'Mensuel', price: '1.00', months: 1, per: '1 mois' },
    quarterly: { name: 'Trimestriel', price: '2.80', months: 3, per: '3 mois' },
    yearly: { name: 'Annuel', price: '11.00', months: 12, per: '12 mois' }
  }
};
