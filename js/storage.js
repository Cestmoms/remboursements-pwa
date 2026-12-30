/* ═══════════════════════════════════════════════════════════════
   STORAGE.JS — Couche de persistance
   IndexedDB (dossiers) + localStorage (réglages, PIN, métadonnées)
   ═══════════════════════════════════════════════════════════════ */

import {
    STORAGE_KEYS,
    REGLAGES_DEFAUT,
    MAPPING_STATUT_IMPORT,
    MAPPING_CATEGORIE_IMPORT,
    STATUTS,
    CATEGORIES_DEFAUT
} from './config.js';

import {
    genId,
    todayISO,
    dateValide,
    telechargerFichier
} from './utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. INDEXEDDB — Ouverture et transactions
// ═══════════════════════════════════════════════════════════════

let _db = null;
let _dbPromise = null;

/**
 * Ouvre (ou récupère) la base IndexedDB.
 * Utilise un mutex par promesse pour éviter deux ouvertures simultanées.
 */
async function openDB() {
    if (_db) return _db;
    if (_dbPromise) return _dbPromise;

    _dbPromise = new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) {
            reject(new Error('IndexedDB non supporté par ce navigateur'));
            return;
        }

        const request = indexedDB.open(
            STORAGE_KEYS.DB_NAME,
            STORAGE_KEYS.DB_VERSION
        );

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORAGE_KEYS.STORE_REMBOURSEMENTS)) {
                const store = db.createObjectStore(
                    STORAGE_KEYS.STORE_REMBOURSEMENTS,
                    { keyPath: 'id' }
                );
                store.createIndex('statut', 'statut', { unique: false });
                store.createIndex('categorie', 'categorie', { unique: false });
                store.createIndex('date', 'date', { unique: false });
            }
        };

        request.onsuccess = () => {
            _db = request.result;
            _db.onversionchange = () => {
                _db.close();
                _db = null;
                _dbPromise = null;
            };
            resolve(_db);
        };

        request.onerror = () => {
            _dbPromise = null;
            reject(request.error);
        };

        request.onblocked = () => {
            _dbPromise = null;
            reject(new Error('IndexedDB bloqué (autre onglet ouvert ?)'));
        };
    });

    return _dbPromise;
}

// ═══════════════════════════════════════════════════════════════
// 2. CRUD REMBOURSEMENTS
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne tous les dossiers (tableau vide si erreur).
 */
export async function getAllRemboursements() {
    try {
        const db = await openDB();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(
                STORAGE_KEYS.STORE_REMBOURSEMENTS,
                'readonly'
            );
            const store = tx.objectStore(STORAGE_KEYS.STORE_REMBOURSEMENTS);
            const req = store.getAll();

            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error);
        });
    } catch (err) {
        console.error('[storage] getAllRemboursements:', err);
        return [];
    }
}

/**
 * Retourne un dossier par id (ou null).
 */
export async function getRemboursement(id) {
    try {
        const db = await openDB();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(
                STORAGE_KEYS.STORE_REMBOURSEMENTS,
                'readonly'
            );
            const store = tx.objectStore(STORAGE_KEYS.STORE_REMBOURSEMENTS);
            const req = store.get(id);

            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    } catch (err) {
        console.error('[storage] getRemboursement:', err);
        return null;
    }
}

/**
 * Ajoute ou met à jour un dossier (upsert).
 */
export async function saveRemboursement(remb) {
    if (!remb || !remb.id) {
        throw new Error('Dossier invalide (id manquant)');
    }

    const now = new Date().toISOString();
    const data = {
        ...remb,
        updatedAt: now
    };
    if (!data.createdAt) data.createdAt = now;

    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(
            STORAGE_KEYS.STORE_REMBOURSEMENTS,
            'readwrite'
        );
        const store = tx.objectStore(STORAGE_KEYS.STORE_REMBOURSEMENTS);
        store.put(data);

        tx.oncomplete = () => resolve(data);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

/**
 * Supprime un dossier.
 */
export async function deleteRemboursement(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(
            STORAGE_KEYS.STORE_REMBOURSEMENTS,
            'readwrite'
        );
        const store = tx.objectStore(STORAGE_KEYS.STORE_REMBOURSEMENTS);
        store.delete(id);

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

/**
 * Ajoute/remplace plusieurs dossiers en une seule transaction.
 */
export async function bulkSaveRemboursements(rembs) {
    if (!Array.isArray(rembs) || rembs.length === 0) return 0;

    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(
            STORAGE_KEYS.STORE_REMBOURSEMENTS,
            'readwrite'
        );
        const store = tx.objectStore(STORAGE_KEYS.STORE_REMBOURSEMENTS);

        for (const remb of rembs) {
            store.put(remb);
        }

        tx.oncomplete = () => resolve(rembs.length);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

/**
 * Vide complètement le store.
 */
export async function clearAllRemboursements() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(
            STORAGE_KEYS.STORE_REMBOURSEMENTS,
            'readwrite'
        );
        const store = tx.objectStore(STORAGE_KEYS.STORE_REMBOURSEMENTS);
        store.clear();

        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

/**
 * Compte les dossiers.
 */
export async function countRemboursements() {
    try {
        const db = await openDB();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(
                STORAGE_KEYS.STORE_REMBOURSEMENTS,
                'readonly'
            );
            const store = tx.objectStore(STORAGE_KEYS.STORE_REMBOURSEMENTS);
            const req = store.count();

            req.onsuccess = () => resolve(req.result || 0);
            req.onerror = () => reject(req.error);
        });
    } catch {
        return 0;
    }
}

// ═══════════════════════════════════════════════════════════════
// 3. RÉGLAGES (localStorage)
// ═══════════════════════════════════════════════════════════════

/**
 * Lit les réglages (fusionnés avec les défauts).
 */
export function getSettings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
        const stored = raw ? JSON.parse(raw) : {};
        return { ...REGLAGES_DEFAUT, ...stored };
    } catch (err) {
        console.error('[storage] getSettings:', err);
        return { ...REGLAGES_DEFAUT };
    }
}

/**
 * Écrit les réglages (objet complet).
 */
export function setSettings(settings) {
    try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
        return true;
    } catch (err) {
        console.error('[storage] setSettings:', err);
        return false;
    }
}

/**
 * Met à jour un réglage unique.
 */
export function updateSetting(key, value) {
    const settings = getSettings();
    settings[key] = value;
    setSettings(settings);
    return settings;
}

// ═══════════════════════════════════════════════════════════════
// 4. PIN (localStorage + hash simple)
// ═══════════════════════════════════════════════════════════════

/**
 * Hash simple (non cryptographique) pour obfusquer le PIN.
 * Le PIN reste sur l'appareil — ce hash est suffisant.
 */
function simpleHash(str) {
    let hash = 5381;
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) + hash) + str.charCodeAt(i);
        hash = hash & hash;
    }
    return (hash >>> 0).toString(36);
}

/**
 * Définit le PIN (stocké hashé).
 */
export function setPin(pin) {
    const hash = simpleHash(String(pin));
    localStorage.setItem(STORAGE_KEYS.PIN, hash);
    localStorage.setItem(STORAGE_KEYS.PIN_ENABLED, 'true');
    return true;
}

/**
 * Vérifie un PIN saisi.
 */
export function verifyPin(pin) {
    const stored = localStorage.getItem(STORAGE_KEYS.PIN);
    if (!stored) return true; // Pas de PIN défini → toujours valide
    return simpleHash(String(pin)) === stored;
}

/**
 * Vérifie si un PIN est activé.
 */
export function isPinEnabled() {
    return (
        localStorage.getItem(STORAGE_KEYS.PIN_ENABLED) === 'true' &&
        !!localStorage.getItem(STORAGE_KEYS.PIN)
    );
}

/**
 * Désactive et efface le PIN.
 */
export function clearPin() {
    localStorage.removeItem(STORAGE_KEYS.PIN);
    localStorage.removeItem(STORAGE_KEYS.PIN_ENABLED);
    return true;
}

// ═══════════════════════════════════════════════════════════════
// 5. NORMALISATION / MIGRATION
// ═══════════════════════════════════════════════════════════════

/**
 * Normalise un dossier brut (ancien ou nouveau format)
 * vers le format interne standard.
 */
export function normalizeRemboursement(raw) {
    if (!raw || typeof raw !== 'object') return null;

    // ─── ID ────────────────────────────────────────────────
    const id = raw.id || genId();

    // ─── Catégorie ─────────────────────────────────────────
    let categorie = String(raw.categorie || 'autre').trim();
    if (MAPPING_CATEGORIE_IMPORT[categorie]) {
        categorie = MAPPING_CATEGORIE_IMPORT[categorie];
    }
    const validCats = ['commande', 'logement', 'transfert', 'autre'];
    if (!validCats.includes(categorie) && !categorie.startsWith('custom_')) {
        categorie = 'autre';
    }

    // ─── Statut ────────────────────────────────────────────
    let statut = String(raw.statut || 'en_attente').trim();
    if (MAPPING_STATUT_IMPORT[statut]) {
        statut = MAPPING_STATUT_IMPORT[statut];
    }
    const validStatuts = ['en_attente', 'en_cours', 'termine', 'refuse'];
    if (!validStatuts.includes(statut)) {
        statut = 'en_attente';
    }

    // ─── Montant + devise ──────────────────────────────────
    const montant = Number(raw.montant) || 0;
    const devise = String(raw.devise || 'EUR').toUpperCase();
    const montantEur = Number(raw.montantEur) || montant;

    // ─── Date ──────────────────────────────────────────────
    const date = dateValide(raw.date) ? raw.date : todayISO();

    // ─── Priorité ──────────────────────────────────────────
    const priorite = ['haute', 'normale', 'basse'].includes(raw.priorite)
        ? raw.priorite
        : 'normale';

    // ─── Photos ────────────────────────────────────────────
    const photos = Array.isArray(raw.photos)
        ? raw.photos.filter(p => p && typeof p.dataUrl === 'string')
        : [];

    // ─── Historique ────────────────────────────────────────
    const historique = Array.isArray(raw.historique)
        ? raw.historique
        : [];

    // ─── Helper texte ──────────────────────────────────────
    const str = (v, def = '') =>
        String(v === null || v === undefined ? def : v).trim();

    const now = new Date().toISOString();

    return {
        id,
        // Champs principaux
        categorie,
        nom: str(raw.nom) || 'Sans nom',
        montant,
        devise,
        montantEur,
        date,
        statut,
        priorite,
        notes: str(raw.notes),
        // Champs dynamiques selon catégorie
        boutique: str(raw.boutique),
        transporteur: str(raw.transporteur),
        suivi: str(raw.suivi),
        pays: str(raw.pays) || 'France',
        reservation: str(raw.reservation),
        adresse: str(raw.adresse),
        service: str(raw.service),
        transaction: str(raw.transaction),
        reference: str(raw.reference),
        // Nouveaux champs
        contact: str(raw.contact),
        compagnie: str(raw.compagnie),
        dateRelanceManuelle: dateValide(raw.dateRelanceManuelle)
            ? raw.dateRelanceManuelle
            : null,
        photos,
        historique,
        // Métadonnées
        createdAt: raw.createdAt || now,
        updatedAt: raw.updatedAt || now
    };
}

/**
 * Convertit un dossier interne vers le format "legacy"
 * (compatible avec l'ancien dashboard HTML).
 * Les nouveaux champs sont ajoutés aussi pour ne rien perdre.
 */
export function toLegacyFormat(remb, settings = null) {
    const statutObj = STATUTS.find(s => s.id === remb.statut);
    const statutLabel = statutObj ? statutObj.label : 'En attente';

    let categorieLabel;
    const catObj = CATEGORIES_DEFAUT.find(c => c.id === remb.categorie);
    if (catObj) {
        categorieLabel = catObj.label;
    } else if (settings && Array.isArray(settings.categoriesCustom)) {
        const custom = settings.categoriesCustom.find(c => c.id === remb.categorie);
        categorieLabel = custom ? custom.label : (remb.categorie || 'Autre');
    } else {
        categorieLabel = remb.categorie || 'Autre';
    }

    return {
        id: remb.id,
        categorie: categorieLabel,
        nom: remb.nom,
        montant: remb.montant,
        date: remb.date,
        statut: statutLabel,
        notes: remb.notes || '',
        boutique: remb.boutique || '',
        transporteur: remb.transporteur || '',
        suivi: remb.suivi || '',
        pays: remb.pays || 'France',
        reservation: remb.reservation || '',
        adresse: remb.adresse || '',
        service: remb.service || '',
        transaction: remb.transaction || '',
        reference: remb.reference || '',
        // Nouveaux champs (ignorés par l'ancien dashboard)
        priorite: remb.priorite,
        devise: remb.devise,
        montantEur: remb.montantEur,
        contact: remb.contact || '',
        compagnie: remb.compagnie || '',
        dateRelanceManuelle: remb.dateRelanceManuelle,
        photos: remb.photos || [],
        historique: remb.historique || [],
        createdAt: remb.createdAt,
        updatedAt: remb.updatedAt
    };
}

// ═══════════════════════════════════════════════════════════════
// 6. IMPORT / EXPORT
// ═══════════════════════════════════════════════════════════════

/**
 * Exporte tous les dossiers en JSON (format compatible legacy + nouveaux champs).
 */
export async function exportJSON() {
    const all = await getAllRemboursements();
    const settings = getSettings();
    const exported = all.map(r => toLegacyFormat(r, settings));
    return JSON.stringify(exported, null, 2);
}

/**
 * Exporte et déclenche le téléchargement d'un fichier JSON.
 * Met à jour la date de dernière sauvegarde.
 */
export async function downloadJSON() {
    const json = await exportJSON();
    const dateStr = todayISO().replace(/-/g, '');
    const nomFichier = `remboursements_${dateStr}.json`;
    telechargerFichier(json, nomFichier, 'application/json');
    localStorage.setItem(STORAGE_KEYS.LAST_SAVE, new Date().toISOString());
    return {
        nomFichier,
        taille: new Blob([json]).size
    };
}

/**
 * Importe des dossiers depuis un tableau JSON brut.
 * @param {Array} rawList — liste brute (ancien ou nouveau format)
 * @param {Object} options — { mode: 'replace' | 'merge' }
 */
export async function importJSON(rawList, options = {}) {
    const mode = options.mode || 'merge';

    if (!Array.isArray(rawList)) {
        throw new Error('Le fichier ne contient pas un tableau de dossiers');
    }

    const normalized = rawList
        .map(normalizeRemboursement)
        .filter(r => r !== null);

    if (normalized.length === 0) {
        throw new Error('Aucun dossier valide trouvé dans le fichier');
    }

    if (mode === 'replace') {
        await clearAllRemboursements();
        await bulkSaveRemboursements(normalized);
        return {
            imported: normalized.length,
            replaced: true,
            skipped: rawList.length - normalized.length
        };
    }

    // mode === 'merge' → dédoublonnage par id
    const existing = await getAllRemboursements();
    const existingIds = new Set(existing.map(r => r.id));

    const toAdd = [];
    const toUpdate = [];

    for (const r of normalized) {
        if (existingIds.has(r.id)) {
            toUpdate.push(r);
        } else {
            toAdd.push(r);
        }
    }

    const toSave = [...toAdd, ...toUpdate];
    if (toSave.length > 0) {
        await bulkSaveRemboursements(toSave);
    }

    return {
        imported: normalized.length,
        added: toAdd.length,
        updated: toUpdate.length,
        skipped: rawList.length - normalized.length
    };
}

// ═══════════════════════════════════════════════════════════════
// 7. BACKUP / RÉINITIALISATION
// ═══════════════════════════════════════════════════════════════

export function getLastSaveDate() {
    return localStorage.getItem(STORAGE_KEYS.LAST_SAVE);
}

/**
 * Réinitialise tout : dossiers + réglages + PIN + onboarding.
 */
export async function resetAll() {
    await clearAllRemboursements();
    localStorage.removeItem(STORAGE_KEYS.SETTINGS);
    localStorage.removeItem(STORAGE_KEYS.PIN);
    localStorage.removeItem(STORAGE_KEYS.PIN_ENABLED);
    localStorage.removeItem(STORAGE_KEYS.LAST_SAVE);
    localStorage.removeItem(STORAGE_KEYS.ONBOARDING_DONE);
    return true;
}

/**
 * Efface uniquement les dossiers (garde réglages + PIN).
 */
export async function resetDossiers() {
    await clearAllRemboursements();
    localStorage.removeItem(STORAGE_KEYS.LAST_SAVE);
    return true;
}

// ═══════════════════════════════════════════════════════════════
// 8. ONBOARDING
// ═══════════════════════════════════════════════════════════════

export function isOnboardingDone() {
    return localStorage.getItem(STORAGE_KEYS.ONBOARDING_DONE) === 'true';
}

export function setOnboardingDone() {
    localStorage.setItem(STORAGE_KEYS.ONBOARDING_DONE, 'true');
}

// ═══════════════════════════════════════════════════════════════
// 9. INITIALISATION
// ═══════════════════════════════════════════════════════════════

/**
 * Initialise la base de données. À appeler une fois au démarrage.
 */
export async function initStorage() {
    try {
        await openDB();
        console.log('[storage] IndexedDB prêt');
        return true;
    } catch (err) {
        console.error('[storage] Erreur initialisation:', err);
        return false;
    }
}

// Export par défaut (pratique pour import global)
export default {
    initStorage,
    getAllRemboursements,
    getRemboursement,
    saveRemboursement,
    deleteRemboursement,
    bulkSaveRemboursements,
    clearAllRemboursements,
    countRemboursements,
    getSettings,
    setSettings,
    updateSetting,
    setPin,
    verifyPin,
    isPinEnabled,
    clearPin,
    normalizeRemboursement,
    toLegacyFormat,
    exportJSON,
    downloadJSON,
    importJSON,
    getLastSaveDate,
    resetAll,
    resetDossiers,
    isOnboardingDone,
    setOnboardingDone
};