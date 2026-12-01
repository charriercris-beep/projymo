# Back office

Adresse : `https://360immo.nc/admin.html` (non référencée par les moteurs de recherche, aucun lien depuis le site).

## Donner l'accès (une seule fois)

1. Créez-vous un compte normal sur le site (bouton « Se connecter » puis « Créer un compte »), confirmez l'email.
2. Dans Supabase, éditeur SQL :
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'votre@adresse.nc';
   ```
3. Ouvrez `admin.html` et connectez-vous avec ce compte.

L'accès est contrôlé par la base : les fonctions `admin_*` vérifient que le compte est dans `public.admins`.
Un autre compte, même connecté, ne voit rien et ne peut rien faire (testé : `tests/e2e/admin.js`).

## Rubriques

- **Tableau de bord** (s'ouvre en premier), chiffres agrégés sans données personnelles, bouton « Actualiser » :
  - *Annonces* : en ligne, nouvelles (7 j / 30 j), prix au m² médian affiché (comparé au repère ISEE),
    sans photo, avec visite vidéo, retirées ; publications par semaine (12 semaines) ; répartition par
    commune et par type.
  - *Utilisateurs* : comptes, nouveaux (7 j / 30 j), connectés sur 30 jours, pros vérifiés et en attente ;
    inscriptions par semaine ; comptes par profil ; pros par métier.
  - *Mise en relation* : demandes de devis (30 j, total) et part ayant reçu une réponse, dossiers de
    financement, missions (diagnostic, géomètre, assurance), dossiers notaire.
  - *Chiffre d'affaires* : options payées ce mois, revenu mensuel des abonnements, commandes à régler,
    essais en cours, options vendues, formules pros en cours.
  Chaque histogramme a un « Voir les chiffres » (tableau) et une infobulle au survol.

- **Professionnels** : pros inscrits, à vérifier en premier. Vérifier le RIDET (avis de situation, répertoire
  de l'ISEE), l'assurance décennale (artisans) ou la carte professionnelle (agents), puis **Valider**
  (le pro reçoit les demandes des particuliers) ou **Refuser** avec un motif. « Retirer » enlève la vérification.
- **Commandes à régler** : options d'annonce et abonnements commandés. Après réception du virement,
  **Payé** (pour un abonnement, choisir le nombre de mois payés) active immédiatement ; **Annuler** sinon.
- **Annonces** : recherche par titre, commune ou email ; **Retirer** (avec motif) masque l'annonce, ses
  photos et sa visite vidéo ; l'auteur voit le motif et **ne peut pas la remettre en ligne** lui-même
  (verrou dans la base) ; **Rétablir** la remet en ligne.
- **Partie payante** : l'interrupteur (éteinte / lancement / payante). Le site lit ce réglage dans la base
  au chargement : c'est le seul interrupteur à manipuler. (Un aperçu reste possible avec `?tarifs=payant`.)

- **Tarifs** : tous les prix (options, pack, abonnements, services) modifiables ; ils s'appliquent sur le site
  au prochain chargement (quand la partie payante est allumée). « Revenir aux prix par défaut » reprend ceux
  de `js/tarifs.js`. La base refuse un prix invalide (négatif ou au-delà de 10 000 000 F).

## Parcours des visiteurs (journal anonyme)

Le tableau de bord compte, sur 30 jours : visites (une par onglet ouvert, part sur téléphone), recherches,
fiches vues, favoris, simulations de financement, inscriptions, et deux entonnoirs :
- **Acheteurs** : visites → fiches vues → contacts vendeur → demandes de visite ;
- **Vendeurs** : estimations → dépôts commencés → annonces publiées.

Le journal (`public.evenements`) ne contient que le nom de l'action, le profil (vendeur, acheteur… ou
« visiteur »), le type d'appareil et la date : ni compte, ni email, ni adresse IP, ni contenu, ni bien
consulté. Il n'est pas lisible depuis le site (seul le tableau de bord en fait des totaux). Si l'envoi
échoue, l'action de l'utilisateur n'est jamais bloquée.

Pour la fréquentation détaillée (pages, provenance), activer **Vercel Analytics** dans Vercel (onglet
Analytics, un clic).

## Base toujours éveillée

En formule gratuite, Supabase met un projet en pause après 7 jours sans activité (le site retombe alors en
mode démonstration). Une tâche planifiée Vercel (`crons` dans `vercel.json`) appelle chaque jour
`/api/ping`, qui fait une petite lecture dans la base : le projet reste actif.
`https://360immo.nc/api/ping` sert aussi de contrôle : `"base":"active"` si tout va bien.
Si le projet a quand même été mis en pause : Supabase → le projet → « Resume project ».

## Liens de partage et provenance des visiteurs

Chaque annonce publiée a un lien court `https://360immo.nc/a/<numéro>` (fonction `api/partage.js`, réécriture dans `vercel.json`) :
- sur Facebook, WhatsApp ou Messenger, le lien s'affiche avec le titre, le prix et la photo de l'annonce ;
- la personne qui clique arrive directement sur la fiche ;
- `?s=facebook` (ou `instagram`, `whatsapp`…) est ajouté automatiquement par « Diffuser sur les réseaux » : la visite
  est alors comptée dans la bonne ligne de « D'où viennent les visiteurs ».

Le bouton « Partager » de chaque fiche copie ce lien (ou ouvre le partage du téléphone).

## Visite 3D (Gaussian splatting)

- Le vendeur filme son logement avec une application gratuite (Polycam, Scaniverse, Luma AI), exporte en
  « Gaussian splat » (.ply, .splat ou .ksplat, 50 Mo maximum) et l'importe depuis **Mes annonces › Visite 3D**.
  Il peut aussi coller le lien d'intégration d'un service reconnu (Polycam, Luma, Scaniverse, Kiri, Matterport,
  Sketchfab, SuperSplat).
- Les fichiers sont stockés dans Supabase Storage (dossier `visites3d`, lecture publique, chaque compte n'écrit
  que dans son dossier) : créé par `supabase/schema.sql`. L'offre gratuite de Supabase limite chaque fichier à
  50 Mo et le stockage total à 1 Go (environ 20 à 40 visites) : passer à l'offre payante au-delà.
- Sur la fiche : bouton « Lancer la visite 3D » (rien n'est chargé avant), plein écran, promenade automatique,
  bouton « Retourner » si la scène apparaît à l'envers. Visionneuse : `visite3d.html` (bibliothèque
  @mkkellogg/gaussian-splats-3d 0.4.7 et three 0.172.0, chargées depuis jsDelivr).
- Idée de monétisation : option payante « Visite 3D », ou incluse dans l'abonnement Agence+.

## Films de visite et musiques

- **Avec des photos** (Mes annonces › Visite vidéo) : film « Déplacement dans la maison » (on avance dans chaque
  pièce, on traverse vers la suivante, léger balancement de marche), titres d'ouverture et de fin.
- **Avec une vidéo** : le vendeur filme au téléphone (« Filmer mon logement »). Le navigateur fait le montage :
  stabilisation (tremblement divisé par deux environ), lumière et couleurs corrigées, lecture ×1,5, ouverture
  (titre, lieu, prix), fin (contact), musique. Film ~2 Mbit/s (≈ 30 Mo pour 2 minutes), stocké dans le dossier
  `films` de Supabase Storage (50 Mo maximum), joué sur la fiche.
- **12 musiques d'ambiance** (`js/musique.js`) composées par le site en direct (Web Audio) : libres de droits,
  aucun fichier à héberger. Piano lumineux, Lagon tropical, Lounge chic, Douceur acoustique, Brise du soir,
  Moderne et dynamique, Élégance, Zen, Familial et joyeux, Luxe nocturne, Matin ensoleillé, Cinématique.

## Ameublement virtuel (« Meubler (IA) » au dépôt)

- Sur chaque photo du dépôt : choix du style (Moderne, Scandinave, Tropical chic, Bord de mer, Familial, Prestige)
  et de la pièce, comparaison avant / après, ajout aux photos de l'annonce juste après l'originale.
- Mention incrustée dans l'image : « Aperçu meublé par IA — non contractuel ».
- Service : modèle Flux Kontext Pro chez Replicate (`api/meubler.js`), environ 0,05 $ par image.
  **À activer** : créer un compte sur replicate.com, générer un jeton d'API, l'ajouter dans Vercel
  (Settings › Environment Variables) sous le nom `REPLICATE_API_TOKEN`, puis redéployer.
- Réservé aux comptes connectés (session vérifiée côté serveur), 20 images par jour et par compte.
