# Remboursements — PWA

Application web progressive (PWA) de suivi des remboursements.
Installable sur écran d'accueil iPhone, fonctionne hors-ligne, données 100 % locales.

## URL de l'application

Une fois déployée sur GitHub Pages :

**https://mementomorixxx.github.io/remboursements-pwa/**

## Installation sur iPhone

1. Ouvre l'URL ci-dessus dans **Safari** (obligatoire, pas Chrome).
2. Appuie sur le bouton **Partager** (carré avec flèche vers le haut).
3. Choisis **« Sur l'écran d'accueil »**.
4. Nomme l'app **« Remboursements »** → **Ajouter**.
5. L'icône apparaît sur l'écran d'accueil. Ouvre-la : elle se lance en plein écran, sans barre Safari.

## Mise en route

Au premier lancement, l'app est vide. Pour importer tes dossiers existants :

1. Ouvre ton ancien dashboard HTML dans un navigateur.
2. Clique sur **📥 Export** → tu obtiens un fichier `remboursements.json`.
3. Dans l'app, va dans **Réglages → Import JSON**.
4. Sélectionne le fichier → tes dossiers sont restaurés.

## Fonctionnalités

- Suivi des dossiers de remboursement (commande en ligne, logement, transfert d'argent, autre)
- 4 statuts : En attente, En cours, Terminé, Refusé
- Filtres par statut, catégorie, priorité
- Recherche étendue (nom, boutique, suivi, montant, notes…)
- 4 tris : date, montant, priorité, urgence
- Badge « À relancer » intelligent (seuil 30 j, 7 j si priorité haute, date manuelle possible)
- Détection automatique du transporteur (DHL, FedEx, UPS, Colissimo, Chronopost, Moneygram, Remitly…)
- Lien de suivi cliquable vers le site du transporteur
- Photos jointes compressées (jusqu'à 3 par dossier)
- Historique de statut automatique
- Code PIN à 4 chiffres + verrouillage auto après 2 min en arrière-plan
- Catégories personnalisées
- Export / Import JSON
- 100 % hors-ligne (Service Worker + cache)

## Stack technique

- HTML / CSS / JavaScript vanilla (aucun framework, aucun build)
- Modules ES natifs (`type="module"`)
- IndexedDB + localStorage pour le stockage local
- Service Worker pour le cache hors-ligne
- Manifest PWA pour l'installation

## Structure du projet
