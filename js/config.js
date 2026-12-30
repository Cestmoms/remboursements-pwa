/* ═══════════════════════════════════════════════════════════════
   CONFIG.JS — Constantes globales de l'application
   Source de vérité unique pour toutes les valeurs fixes
   ═══════════════════════════════════════════════════════════════ */

// ─────────────────────────────────────────────────────────────
// VERSION DE L'APP (affichée dans Réglages → À propos)
// ─────────────────────────────────────────────────────────────
export const APP_VERSION = '1.0.0';
export const APP_NAME = 'Remboursements';
export const APP_BUILD_DATE = '2026-12-30';

// ─────────────────────────────────────────────────────────────
// CLÉS DE STOCKAGE
// ⚠️ Ne jamais changer ces clés après la mise en production,
// sinon les données existantes seront perdues.
// ─────────────────────────────────────────────────────────────
export const STORAGE_KEYS = {
    // IndexedDB
    DB_NAME: 'remboursements_db',
    DB_VERSION: 1,
    STORE_REMBOURSEMENTS: 'remboursements',

    // localStorage (petites préférences uniquement)
    SETTINGS: 'remb_v1_settings',
    PIN: 'remb_v1_pin',
    PIN_ENABLED: 'remb_v1_pin_enabled',
    LAST_SAVE: 'remb_v1_last_save',
    ONBOARDING_DONE: 'remb_v1_onboarding_done'
};

// ─────────────────────────────────────────────────────────────
// STATUTS (fixes — non modifiables par l'utilisateur)
// Chaque statut a : id, label affiché, classe CSS, couleur
// ─────────────────────────────────────────────────────────────
export const STATUTS = [
    { id: 'en_attente', label: 'En attente', cls: 'attente', color: '#fbbf24' },
    { id: 'en_cours',   label: 'En cours',   cls: 'encours', color: '#60a5fa' },
    { id: 'termine',    label: 'Terminé',    cls: 'termine', color: '#34c759' },
    { id: 'refuse',     label: 'Refusé',     cls: 'refuse',  color: '#ff453a' }
];

// Statuts considérés comme « actifs » (= peuvent déclencher une relance)
export const STATUTS_ACTIFS = ['en_attente', 'en_cours'];

// Helper : retrouve un statut par son id
export function getStatut(id) {
    return STATUTS.find(s => s.id === id) || STATUTS[0];
}

// ─────────────────────────────────────────────────────────────
// CATÉGORIES PAR DÉFAUT (l'utilisateur peut en ajouter)
// Chaque catégorie a : id, label, cls CSS, icône emoji
// ─────────────────────────────────────────────────────────────
export const CATEGORIES_DEFAUT = [
    { id: 'commande',   label: 'Commande en ligne', cls: 'cat-commande',  icon: '📦' },
    { id: 'logement',   label: 'Logement',          cls: 'cat-logement',  icon: '🏠' },
    { id: 'transfert',  label: 'Transfert d\'argent', cls: 'cat-transfert', icon: '💸' },
    { id: 'autre',      label: 'Autre',             cls: 'cat-autre',     icon: '📋' }
];

// Modèle de champs par catégorie (utilisé par le formulaire)
// Chaque clé = nom du champ, valeur = config (label, type, requis…)
export const CHAMPS_PAR_CATEGORIE = {
    commande: [
        { key: 'boutique',      label: 'Boutique',    type: 'text',   required: true,  placeholder: 'Farfetch, BSTN, On…' },
        { key: 'transporteur',  label: 'Transporteur', type: 'select', required: false, options: null, autoDetect: true },
        { key: 'suivi',         label: 'N° de suivi',  type: 'text',   required: true,  placeholder: 'HJT37B', mono: true },
        { key: 'pays',          label: 'Pays',         type: 'select', required: true,  options: 'pays' }
    ],
    logement: [
        { key: 'boutique',      label: 'Plateforme',   type: 'text',   required: true,  placeholder: 'Airbnb, Booking…' },
        { key: 'reservation',   label: 'Réservation',  type: 'text',   required: true,  placeholder: 'N° de réservation' },
        { key: 'adresse',       label: 'Adresse',      type: 'text',   required: false, placeholder: 'Adresse complète' },
        { key: 'pays',          label: 'Pays',         type: 'select', required: true,  options: 'pays' }
    ],
    transfert: [
        { key: 'service',       label: 'Service',      type: 'text',   required: true,  placeholder: 'Remitly, Moneygram…' },
        { key: 'transaction',   label: 'Transaction',  type: 'text',   required: true,  placeholder: 'N° de transaction', mono: true },
        { key: 'reference',     label: 'Référence',    type: 'text',   required: false, placeholder: 'Référence complémentaire' },
        { key: 'pays',          label: 'Pays destinataire', type: 'select', required: true, options: 'pays' }
    ],
    autre: [
        { key: 'boutique',      label: 'Fournisseur',  type: 'text',   required: false, placeholder: 'Nom du fournisseur' },
        { key: 'suivi',         label: 'Référence',    type: 'text',   required: false, placeholder: 'Référence', mono: true },
        { key: 'pays',          label: 'Pays',         type: 'select', required: true,  options: 'pays' }
    ]
};

// ─────────────────────────────────────────────────────────────
// PRIORITÉS
// ─────────────────────────────────────────────────────────────
export const PRIORITES = [
    { id: 'haute',   label: 'Haute',   cls: 'haute',   icon: '🔴' },
    { id: 'normale', label: 'Normale', cls: 'normale', icon: '🔵' },
    { id: 'basse',   label: 'Basse',   cls: 'basse',   icon: '⚪' }
];

export function getPriorite(id) {
    return PRIORITES.find(p => p.id === id) || PRIORITES[1]; // normale par défaut
}

// ─────────────────────────────────────────────────────────────
// PAYS + DRAPEAUX
// ─────────────────────────────────────────────────────────────
export const PAYS = {
    'France':       '🇫🇷',
    'Belgique':     '🇧🇪',
    'Suisse':       '🇨🇭',
    'Allemagne':    '🇩🇪',
    'Espagne':      '🇪🇸',
    'Italie':       '🇮🇹',
    'Royaume-Uni':  '🇬🇧',
    'États-Unis':   '🇺🇸',
    'Canada':       '🇨🇦',
    'Portugal':     '🇵🇹',
    'Pays-Bas':     '🇳🇱'
};

export function getFlag(pays) {
    return PAYS[pays] || '🌍';
}

// ─────────────────────────────────────────────────────────────
// DEVISES
// ─────────────────────────────────────────────────────────────
export const DEVISES = [
    { code: 'EUR', symbol: '€',  label: 'Euro' },
    { code: 'USD', symbol: '$',  label: 'Dollar américain' },
    { code: 'GBP', symbol: '£',  label: 'Livre sterling' },
    { code: 'CHF', symbol: 'CHF', label: 'Franc suisse' },
    { code: 'XOF', symbol: 'CFA', label: 'Franc CFA' }
];

export const DEVISE_DEFAUT = 'EUR';

export function getDevise(code) {
    return DEVISES.find(d => d.code === code) || DEVISES[0];
}

// ─────────────────────────────────────────────────────────────
// TRANSPORTEURS + RÈGLES DE DÉTECTION AUTOMATIQUE
// Chaque transporteur a : nom, regex de détection, générateur d'URL de suivi
// ─────────────────────────────────────────────────────────────
export const TRANSPORTEURS = [
    {
        id: 'ups',
        nom: 'UPS',
        regex: /^1Z[0-9A-Z]{16}$/,
        urlSuivi: (n) => `https://www.ups.com/track?tracknum=${encodeURIComponent(n)}`
    },
    {
        id: 'fedex',
        nom: 'FedEx',
        regex: /^(\d{12}|\d{15}|\d{20}|[A-Z]{4}\d{2})$/,
        urlSuivi: (n) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}`
    },
    {
        id: 'dhl',
        nom: 'DHL',
        regex: /^(JD)?\d{10,20}$/,
        urlSuivi: (n) => `https://www.dhl.com/fr-fr/home/tracking.html?tracking-id=${encodeURIComponent(n)}`
    },
    {
        id: 'colissimo',
        nom: 'Colissimo',
        regex: /^[A-Z]{2}\d{9}[A-Z]{2}$|^\d{13}$/,
        urlSuivi: (n) => `https://www.laposte.fr/outils/suivre-vos-envois?code=${encodeURIComponent(n)}`
    },
    {
        id: 'chronopost',
        nom: 'Chronopost',
        regex: /^[A-Z]{2}\d{9}[A-Z]{2}$/,
        urlSuivi: (n) => `https://www.chronopost.fr/tracking-no-cms/suivi-page?listeNumerosLT=${encodeURIComponent(n)}`
    },
    {
        id: 'laposte',
        nom: 'La Poste',
        regex: /^[A-Z]{2}\d{9}[A-Z]{2}$/,
        urlSuivi: (n) => `https://www.laposte.fr/outils/suivre-vos-envois?code=${encodeURIComponent(n)}`
    },
    {
        id: 'moneygram',
        nom: 'Moneygram',
        regex: /^\d{8}$/,
        urlSuivi: (n) => `https://www.moneygram.com/mgo/fr/fr/track-transfer?referenceNumber=${encodeURIComponent(n)}`
    },
    {
        id: 'remitly',
        nom: 'Remitly',
        regex: /^R\d{2}\s?\d{3}\s?\d{3}\s?\d{3}$/,
        urlSuivi: (n) => `https://www.remitly.com/fr/fr/tracking?ref=${encodeURIComponent(n)}`
    }
];

// Liste simple des noms de transporteurs (pour le select du formulaire)
export const NOMS_TRANSPORTEURS = [
    'DHL', 'UPS', 'GLS', 'Mondial Relay', 'Colissimo', 'Chronopost',
    'FedEx', 'DPD', 'La Poste', 'Moneygram', 'Remitly', 'Western Union', 'Autre'
];

// ─────────────────────────────────────────────────────────────
// RÉGLAGES PAR DÉFAUT (stockés dans localStorage)
// ─────────────────────────────────────────────────────────────
export const REGLAGES_DEFAUT = {
    // Seuil de relance standard (jours)
    seuilRelanceJours: 30,

    // Seuil de relance pour priorité haute (jours)
    seuilRelanceHauteJours: 7,

    // Verrouillage automatique après X minutes en arrière-plan (0 = jamais)
    delaiVerrouillageMinutes: 2,

    // Rappel de sauvegarde tous les X jours (0 = désactivé)
    rappelSauvegardeJours: 7,

    // Catégories personnalisées ajoutées par l'utilisateur
    // Format : [{ id, label, icon }]
    categoriesCustom: [],

    // Tri actif par défaut ('date' | 'montant' | 'priorite' | 'urgence')
    triDefaut: 'date',

    // Sens du tri par défaut ('desc' | 'asc')
    sensTriDefaut: 'desc'
};

// ─────────────────────────────────────────────────────────────
// LIMITES ET CONTRAINTES
// ─────────────────────────────────────────────────────────────
export const LIMITES = {
    // Nombre max de photos par dossier
    MAX_PHOTOS: 3,

    // Taille max d'une photo (après compression) en pixels (côté le plus long)
    PHOTO_MAX_DIMENSION: 1000,

    // Qualité JPEG de compression (0 à 1)
    PHOTO_QUALITE: 0.7,

    // Taille max d'un fichier JSON à l'import (en Mo)
    IMPORT_MAX_MB: 20,

    // Longueur max des champs texte
    MAX_LONGUEUR_NOM: 100,
    MAX_LONGUEUR_NOTES: 500,
    MAX_LONGUEUR_BOUTIQUE: 80,
    MAX_LONGUEUR_SUIVI: 60,

    // Longueur du code PIN
    PIN_LONGUEUR: 4,

    // Nombre de tentatives PIN avant blocage temporaire
    PIN_MAX_TENTATIVES: 5,

    // Durée de blocage après trop de tentatives (secondes)
    PIN_BLOCAGE_SECONDES: 30
};

// ─────────────────────────────────────────────────────────────
// ANIMATIONS / DÉLAIS
// ─────────────────────────────────────────────────────────────
export const DELAIS = {
    TOAST_DUREE_MS: 2500,
    DEBOUNCE_RECHERCHE_MS: 150,
    ANIMATION_OVERLAY_MS: 280,
    VERROUILLAGE_CHECK_MS: 15000 // vérifie le verrouillage toutes les 15s
};

// ─────────────────────────────────────────────────────────────
// ÉVÉNEMENTS INTERNES (pub/sub simple)
// Utilisés pour notifier les modules entre eux sans couplage
// ─────────────────────────────────────────────────────────────
export const EVENTS = {
    DATA_CHANGED: 'data:changed',         // un dossier a été ajouté/modifié/supprimé
    SCREEN_CHANGED: 'screen:changed',     // changement d'onglet
    SETTINGS_CHANGED: 'settings:changed', // un réglage a été modifié
    LOCK_STATE: 'lock:state',             // verrouillage/déverrouillage
    TOAST: 'ui:toast'                     // demande d'affichage d'un toast
};

// ─────────────────────────────────────────────────────────────
// COULEURS UTILITAIRES POUR LE JS (ex. charts, badges inline)
// ─────────────────────────────────────────────────────────────
export const COULEURS = {
    accent: '#3b82f6',
    green:  '#34c759',
    amber:  '#f59e0b',
    red:    '#ff453a',
    purple: '#8b5cf6',
    muted:  '#6b7280'
};

// ─────────────────────────────────────────────────────────────
// MAPPINGS UTILES
// ─────────────────────────────────────────────────────────────

// Ancien format du HTML d'origine (statut texte → id interne)
export const MAPPING_STATUT_IMPORT = {
    'En attente': 'en_attente',
    'En cours':   'en_cours',
    'Terminé':    'termine',
    'Refusé':     'refuse'
};

// Ancien format du HTML d'origine (catégorie texte → id interne)
export const MAPPING_CATEGORIE_IMPORT = {
    'Commande en ligne':    'commande',
    'Logement':             'logement',
    'Transfert d\'argent':  'transfert',
    'Autre':                'autre'
};

// ─────────────────────────────────────────────────────────────
// SÉLECTEURS DE PÉRIODE (pour l'écran Stats)
// ─────────────────────────────────────────────────────────────
export const PERIODES_STATS = [
    { id: 'tout',     label: 'Tout' },
    { id: '30j',      label: '30 jours' },
    { id: '7j',       label: '7 jours' },
    { id: 'aujourdhui', label: 'Aujourd\'hui' }
];