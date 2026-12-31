# Remboursements — PWA

Application web progressive (PWA) de suivi des remboursements.
Installable sur l'écran d'accueil iPhone, fonctionne **100 % hors-ligne**, données stockées **localement** sur l'appareil.

## 🌐 URL de l'application

**https://cestmoms.github.io/remboursements-pwa/**

## 📱 Installation sur iPhone

1. Ouvre l'URL ci-dessus dans **Safari** (obligatoire, pas Chrome).
2. Appuie sur le bouton **Partager** (carré avec flèche vers le haut).
3. Choisis **« Sur l'écran d'accueil »**.
4. Nomme l'app **« Remboursements »** → **Ajouter**.
5. L'icône apparaît sur l'écran d'accueil. Ouvre-la : elle se lance en plein écran, sans barre Safari.

## 🚀 Mise en route

Au premier lancement, l'app est vide. Pour importer tes dossiers existants :

1. Ouvre ton ancien dashboard HTML dans un navigateur.
2. Clique sur **📥 Export** → tu obtiens un fichier `remboursements.json`.
3. Dans l'app, va dans **Réglages → Importer un JSON**.
4. Sélectionne le fichier → tes dossiers sont restaurés.

## ✨ Fonctionnalités

### Gestion des dossiers
- Suivi des remboursements (commande en ligne, logement, transfert d'argent, autre)
- 4 statuts : En attente, En cours, Terminé, Refusé
- 3 niveaux de priorité : Haute, Normale, Basse
- Catégories personnalisées (ajout/suppression dans Réglages)
- Photos jointes (jusqu'à 3 par dossier, compressées automatiquement en JPEG)
- Notes, contact, compagnie, date de relance manuelle
- Historique automatique des changements de statut

### Recherche, filtres et tri
- Recherche étendue (nom, boutique, suivi, montant, notes, contact…)
- Filtres combinables : statut, catégorie, priorité
- 4 tris : Date, Montant, Priorité, Urgence

### Relances intelligentes
- Badge « 🔔 À relancer » automatique
- Seuil normal : 30 jours (configurable)
- Seuil priorité haute : 7 jours (configurable)
- Date de relance manuelle possible (override le calcul auto)
- Onglet dédié « À relancer » trié par urgence
- Compteur de relances dans la tab bar

### Détection transporteur
- Détection automatique : DHL, FedEx, UPS, Colissimo, Chronopost, La Poste, Moneygram, Remitly
- Lien de suivi cliquable vers le site du transporteur
- Pré-remplissage automatique du transporteur dans le formulaire

### Sécurité
- Code PIN à 4 chiffres (activable/désactivable)
- Verrouillage automatique après 2 minutes en arrière-plan (configurable)
- Blocage temporaire après 5 tentatives échouées (30 secondes)

### Statistiques
- Grand total en hero
- Sélecteur de période : Tout / 30 jours / 7 jours / Aujourd'hui
- Répartitions par statut, catégorie, priorité

### Sauvegarde
- Export JSON (compatible avec l'ancien dashboard)
- Import JSON (fusion par id)
- Rappel de sauvegarde configurable (tous les X jours)

### Hors-ligne
- Service Worker avec cache de tous les fichiers
- Fonctionne sans connexion après le premier chargement
- Mise à jour automatique en arrière-plan

## 🛠 Stack technique

- HTML / CSS / JavaScript vanilla (aucun framework, aucun build)
- Modules ES natifs (`type="module"`)
- IndexedDB (dossiers) + localStorage (réglages, PIN, métadonnées)
- Service Worker pour le cache hors-ligne
- Manifest PWA pour l'installation
- Icône SVG + PNG (192, 512, 180)

## 📁 Structure du projet
