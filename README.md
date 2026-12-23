# Service Rio

Site de petites annonces, de services et d'entreprises en République dominicaine. Le site met en relation : l'acheteur et le vendeur concluent par WhatsApp, par e-mail ou dans le chat. Seul l'abonnement des comptes entreprise se paie en ligne, par PayPal.

HTML, CSS et JavaScript sans étape de compilation. Les données, les comptes et les fichiers sont chez [Neon](https://neon.com), dans le projet « Service Rio ». Les pages existent en français, en anglais et en espagnol, avec un thème clair et un thème sombre.

## Lancer le site en local

```
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000. Pour la mise en ligne, publier le dossier tel quel.

## Où modifier quoi

| Besoin | Fichier |
| --- | --- |
| Villes, catégories, tarifs, e-mail, réseaux sociaux, adresses Neon | `js/config.js` |
| Couleurs, typographie, composants | `css/app.css` (variables en haut du fichier) |
| En-tête, pied de page, menu mobile | `js/layout.js` |
| Carte d'annonce, favoris, boutons de contact | `js/products.js` |
| Session, profils, envoi de fichiers, fonctions communes | `js/core.js` |
| Connexion à Neon (comptes, données, fichiers) | `js/neon.js` |
| Textes anglais et espagnols | `js/translations.js` |
| Tables et règles d'accès | `neon/schema.sql` |
| Envoi de fichiers et paiement PayPal (côté serveur) | `neon/functions/api.js` |
| Logique d'une page | `js/pages/` |

Le HTML produit en JavaScript passe par `` html`...` `` (dans `core.js`), qui échappe toutes les valeurs. Ne pas insérer de texte d'utilisateur avec `innerHTML` directement.

## Pages

| Page | Rôle |
| --- | --- |
| `index.html` | Accueil |
| `products.html` | Catalogue : recherche, filtres, tri. Tout est dans l'adresse, donc partageable |
| `product-detail.html?id=` | Annonce et contact |
| `avisprofile.html?id=` | Page publique d'un vendeur : annonces, avis, présentation |
| `entreprises.html` | Annuaire des entreprises |
| `login.html`, `register-business.html` | Connexion, inscription, mot de passe oublié |
| `profile.html`, `favoris.html`, `messages.html`, `edit-profile.html` | Espace personnel |
| `form.html` et `form.html?id=` | Publier et modifier une annonce |
| `abonnement.html`, `aide.html`, `apropos.html` | Abonnement, aide, contact |

## Langues

Le texte français écrit dans les pages et les scripts sert de clé. Pour ajouter ou modifier un texte, l'écrire en français à sa place, puis ajouter sa ligne dans `js/translations.js`. Dans un gabarit `` html`...` ``, les textes fixes sont traduits seuls ; une phrase qui contient une valeur s'écrit `t('Contacter {name}', { name })`. Les annonces, avis et messages ne sont jamais traduits.

La langue vient de `?lang=es` dans l'adresse, sinon du dernier choix, sinon du navigateur (anglais par défaut).

## Mettre en ligne

1. **Hébergeur.** Le site est prévu pour Vercel, qui publie le dossier tel quel. La connexion passe par `/api/auth`, relayé vers Neon par la fonction `api/auth.mjs`. Ce relais est nécessaire pour Safari et l'iPhone, qui refusent le cookie d'un autre site. Sur un autre hébergeur, il faut une fonction équivalente ; sinon, vider `authProxy` dans `js/config.js`, et la connexion peut alors échouer sur iPhone.
2. **Domaine autorisé.** Dans les réglages Auth du projet Neon, ajouter aux domaines autorisés l'adresse du site (`https://...`). Sans cela, toute connexion depuis cette adresse est refusée. Désactiver ensuite « localhost ».
3. **E-mails.** Le code de mot de passe oublié part de l'expéditeur partagé de Neon, prévu pour les essais. Avant l'ouverture au public, renseigner un serveur SMTP dans Auth. On peut alors aussi exiger la confirmation de l'adresse à l'inscription.
4. **PayPal.** Ajouter `PAYPAL_CLIENT_ID` et `PAYPAL_SECRET` comme variables secrètes de la fonction. Pour des essais, ajouter aussi `PAYPAL_ENV=sandbox`. Tant qu'elles manquent, la page Abonnement annonce que le paiement en ligne n'est pas ouvert. Ne jamais écrire le secret dans ce dépôt.

   ```
   neon link
   neon functions deploy api --src neon/functions/api.js --env PAYPAL_CLIENT_ID=... --env PAYPAL_SECRET=...
   ```

## Sécurité des données

Le navigateur parle directement à la base : la protection vient des règles de `neon/schema.sql`, pas du code des pages.

- Le téléphone et les données d'enregistrement d'une entreprise ne sont lisibles que par leur propriétaire. Le WhatsApp et l'e-mail d'une annonce sont publics, car le vendeur choisit de les y mettre.
- Un message n'est lisible que par ses deux correspondants.
- Le navigateur ne peut pas écrire d'abonnement. La fonction `api` crée la commande, l'encaisse, vérifie le montant, puis ouvre l'abonnement.
- Les messages de contact et les inscriptions à l'infolettre se lisent dans la console Neon (tables `contact_messages` et `newsletter_subscriptions`).

Pour activer un abonnement à la main, dans l'éditeur SQL de Neon :

```sql
insert into subscriptions (user_id, plan_type, end_date, paypal_order_id)
select id, 'monthly', now() + interval '1 month', 'manuel-' || gen_random_uuid()
from neon_auth."user" where email = 'client@exemple.com';
```
