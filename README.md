# Service Rio

Site de petites annonces, de services et d'entreprises en République dominicaine. Le site met en relation : l'acheteur et le vendeur concluent par WhatsApp, par e-mail ou dans le chat. Seul l'abonnement des comptes entreprise se paie en ligne, par PayPal.

HTML, CSS et JavaScript sans étape de compilation. Les données, les comptes et les fichiers sont dans Supabase.

## Lancer le site en local

```
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000. Pour la mise en ligne, publier le dossier tel quel.

## Où modifier quoi

| Besoin | Fichier |
| --- | --- |
| Villes, catégories, tarifs, e-mail, réseaux sociaux, clés | `js/config.js` |
| Couleurs, typographie, composants | `css/app.css` (variables en haut du fichier) |
| En-tête, pied de page, menu mobile | `js/layout.js` |
| Carte d'annonce, favoris, boutons de contact | `js/products.js` |
| Session, profils, envoi de fichiers, fonctions communes | `js/core.js` |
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

## Réglages à vérifier dans Supabase

Ces points ne sont pas visibles depuis le code du site.

1. **Mot de passe oublié.** Dans Authentication > URL Configuration, ajouter l'adresse du site (`https://.../login.html`) aux adresses de redirection autorisées.
2. **Chat en direct.** La table `messages` doit être activée dans la publication `supabase_realtime`. Sinon, les messages n'apparaissent qu'en rechargeant la page.
3. **Données lisibles par tous (à corriger).** Vérifié le 23 décembre 2026 avec la clé publique : un visiteur sans compte peut lire les colonnes `email` et `phone` de `profiles`, ainsi que les adresses de `newsletter_subscriptions`. Restreindre ces lectures avec les règles RLS ou une vue publique limitée au nom et à la photo. Attention, le site lit `id, first_name, last_name, photo` pour afficher les vendeurs.
4. **Abonnements.** La ligne `subscriptions` est écrite par le navigateur après le paiement PayPal. Une personne techniquement avertie peut donc s'activer un abonnement sans payer. Pour l'empêcher, vérifier la commande PayPal dans une Edge Function et interdire l'écriture directe dans la table.
