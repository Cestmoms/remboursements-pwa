/* ═══════════════════════════════════════════════════════════════
   STATE.JS — État global, filtres, tri, logique métier
   ═══════════════════════════════════════════════════════════════ */

import {
    EVENTS,
    STATUTS,
    STATUTS_ACTIFS,
    CATEGORIES_DEFAUT,
    PRIORITES,
    getStatut,
    getPriorite,
    getFlag
} from './config.js';

import {
    joursDepuis,
    todayISO,
    parseMontant
} from './utils.js';

import * as storage from './storage.js';

// ═══════════════════════════════════════════════════════════════
// 1. ÉTAT GLOBAL (en mémoire)
// ═══════════════════════════════════════════════════════════════

const state = {
    dossiers: [],           // liste complète des dossiers
    settings: null,         // réglages (cache)
    loaded: false,          // true après init()
    filters: {
        statut: null,       // null = tous
        categorie: null,    // null = tous
        priorite: null      // null = tous
    },
    search: '',             // texte de recherche
    sort: {
        by: 'date',         // 'date' | 'montant' | 'priorite' | 'urgence'
        dir: 'desc'         // 'desc' | 'asc'
    }
};

// ═══════════════════════════════════════════════════════════════
// 2. PUB/SUB (écosystème d'événements)
// ═══════════════════════════════════════════════════════════════

const listeners = new Map(); // event -> Set<callback>

/**
 * S'abonne à un événement. Retourne une fonction de désabonnement.
 */
export function on(event, callback) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(callback);
    return () => off(event, callback);
}

/**
 * Se désabonne.
 */
export function off(event, callback) {
    const set = listeners.get(event);
    if (set) set.delete(callback);
}

/**
 * Émet un événement à tous les abonnés.
 */
export function emit(event, data) {
    const set = listeners.get(event);
    if (!set) return;
    for (const cb of set) {
        try {
            cb(data);
        } catch (err) {
            console.error(`[state] Erreur dans listener ${event}:`, err);
        }
    }
}

// ═══════════════════════════════════════════════════════════════
// 3. INITIALISATION
// ═══════════════════════════════════════════════════════════════

/**
 * Charge les dossiers et les réglages depuis le stockage.
 * À appeler une fois au démarrage de l'app.
 */
export async function init() {
    if (state.loaded) return;

    await storage.initStorage();
    state.dossiers = await storage.getAllRemboursements();
    state.settings = storage.getSettings();
    state.loaded = true;

    emit(EVENTS.DATA_CHANGED);
    return state.dossiers.length;
}

/**
 * Recharge les dossiers depuis le stockage (sans réinitialiser les filtres).
 */
export async function reload() {
    state.dossiers = await storage.getAllRemboursements();
    state.settings = storage.getSettings();
    emit(EVENTS.DATA_CHANGED);
}

// ═══════════════════════════════════════════════════════════════
// 4. ACCESSEURS
// ═══════════════════════════════════════════════════════════════

export function getDossiers() {
    return state.dossiers;
}

export function getDossier(id) {
    return state.dossiers.find(d => d.id === id) || null;
}

export function getSettings() {
    if (!state.settings) state.settings = storage.getSettings();
    return state.settings;
}

export function getCount() {
    return state.dossiers.length;
}

// ═══════════════════════════════════════════════════════════════
// 5. CRUD
// ═══════════════════════════════════════════════════════════════

/**
 * Ajoute un nouveau dossier.
 * Normalise + génère un historique initial + persiste.
 */
export async function addDossier(data) {
    const normalized = storage.normalizeRemboursement({
        ...data,
        historique: [{
            date: new Date().toISOString(),
            from: null,
            to: data.statut || 'en_attente',
            type: 'creation'
        }]
    });

    await storage.saveRemboursement(normalized);
    state.dossiers.push(normalized);
    emit(EVENTS.DATA_CHANGED, { type: 'add', dossier: normalized });
    return normalized;
}

/**
 * Met à jour un dossier existant.
 * Détecte automatiquement les changements de statut → ajoute à l'historique.
 */
export async function updateDossier(id, updates) {
    const idx = state.dossiers.findIndex(d => d.id === id);
    if (idx < 0) throw new Error('Dossier introuvable');

    const existing = state.dossiers[idx];
    const merged = { ...existing, ...updates };

    // Si le statut change, on ajoute une entrée à l'historique
    if (updates.statut && updates.statut !== existing.statut) {
        merged.historique = [
            ...(existing.historique || []),
            {
                date: new Date().toISOString(),
                from: existing.statut,
                to: updates.statut,
                type: 'statut'
            }
        ];
    }

    const normalized = storage.normalizeRemboursement(merged);

    await storage.saveRemboursement(normalized);
    state.dossiers[idx] = normalized;
    emit(EVENTS.DATA_CHANGED, { type: 'update', dossier: normalized });
    return normalized;
}

/**
 * Change le statut d'un dossier (raccourci).
 */
export async function changeStatut(id, newStatut) {
    return updateDossier(id, { statut: newStatut });
}

/**
 * Ajoute une note rapide à un dossier.
 */
export async function addNoteRapide(id, note) {
    const dossier = getDossier(id);
    if (!dossier) return null;
    const cleaned = String(note || '').trim();
    if (!cleaned) return dossier;
    const newNotes = dossier.notes
        ? `${dossier.notes}\n[${new Date().toLocaleDateString('fr-FR')}] ${cleaned}`
        : `[${new Date().toLocaleDateString('fr-FR')}] ${cleaned}`;
    return updateDossier(id, { notes: newNotes });
}

/**
 * Supprime un dossier.
 */
export async function deleteDossier(id) {
    const idx = state.dossiers.findIndex(d => d.id === id);
    if (idx < 0) return false;

    const removed = state.dossiers[idx];
    await storage.deleteRemboursement(id);
    state.dossiers.splice(idx, 1);
    emit(EVENTS.DATA_CHANGED, { type: 'delete', dossier: removed });
    return true;
}

// ═══════════════════════════════════════════════════════════════
// 6. FILTRES / RECHERCHE / TRI
// ═══════════════════════════════════════════════════════════════

export function setFilterStatut(statut) {
    state.filters.statut = statut; // null ou id de statut
}

export function setFilterCategorie(categorie) {
    state.filters.categorie = categorie; // null ou id de catégorie
}

export function setFilterPriorite(priorite) {
    state.filters.priorite = priorite; // null ou id de priorité
}

export function setSearch(query) {
    state.search = String(query || '');
}

export function setSort(by, dir = null) {
    state.sort.by = by;
    if (dir) state.sort.dir = dir;
    else state.sort.dir = (by === 'date' || by === 'montant') ? 'desc' : 'desc';
}

export function getFilters() {
    return { ...state.filters };
}

export function getSearch() {
    return state.search;
}

export function getSort() {
    return { ...state.sort };
}

export function resetFilters() {
    state.filters = { statut: null, categorie: null, priorite: null };
    state.search = '';
}

// ═══════════════════════════════════════════════════════════════
// 7. LOGIQUE MÉTIER — RELANCE
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne le seuil de relance (en jours) applicable à un dossier.
 * - Priorité haute → seuilRelanceHauteJours (7j par défaut)
 * - Sinon → seuilRelanceJours (30j par défaut)
 */
export function getSeuilRelance(dossier) {
    const settings = getSettings();
    if (dossier.priorite === 'haute') {
        return settings.seuilRelanceHauteJours ?? 7;
    }
    return settings.seuilRelanceJours ?? 30;
}

/**
 * Détermine si un dossier doit être relancé.
 * Règles :
 * 1. Si dateRelanceManuelle existe → on l'utilise comme référence
 * 2. Sinon on calcule depuis la date du dossier
 * 3. Statut doit être actif (en_attente ou en_cours)
 */
export function isRelanceNeeded(dossier) {
    if (!dossier) return false;

    // Statut non actif → jamais de relance
    if (!STATUTS_ACTIFS.includes(dossier.statut)) return false;

    const settings = getSettings();
    const seuil = getSeuilRelance(dossier);
    const aujourdhui = todayISO();

    // Date de relance manuelle (override)
    if (dossier.dateRelanceManuelle) {
        return dossier.dateRelanceManuelle <= aujourdhui;
    }

    // Calcul auto
    const age = joursDepuis(dossier.date);
    return age >= seuil;
}

/**
 * Retourne le nombre de jours "en retard" ou "restants avant relance".
 * - Si déjà à relancer → nombre de jours de retard (positif)
 * - Sinon → nombre de jours restants (négatif)
 */
export function getJoursRelance(dossier) {
    if (!dossier) return 0;

    const settings = getSettings();
    const seuil = getSeuilRelance(dossier);
    const aujourdhui = todayISO();

    if (dossier.dateRelanceManuelle) {
        const diff = joursDepuis(dossier.dateRelanceManuelle);
        return diff; // positif = en retard
    }

    const age = joursDepuis(dossier.date);
    return age - seuil; // positif = en retard, négatif = temps restant
}

/**
 * Retourne un score d'urgence (plus grand = plus urgent).
 * Utilisé pour le tri "urgence".
 * - Priorité haute → +1000
 * - Jours de retard → +jours
 * - Priorité normale → +100
 * - Priorité basse → +10
 */
export function getUrgenceScore(dossier) {
    let score = 0;

    if (dossier.priorite === 'haute') score += 1000;
    else if (dossier.priorite === 'normale') score += 100;
    else score += 10;

    if (isRelanceNeeded(dossier)) {
        score += 500 + Math.max(0, getJoursRelance(dossier));
    }

    return score;
}

// ═══════════════════════════════════════════════════════════════
// 8. RECHERCHE ÉTENDUE
// ═══════════════════════════════════════════════════════════════

/**
 * Filtre une liste de dossiers par texte de recherche.
 * Cherche dans : nom, boutique, suivi, transaction, réservation,
 * pays, notes, contact, compagnie, référence, + montant.
 */
export function matchSearch(dossier, query) {
    if (!query) return true;
    const q = query.toLowerCase().trim();
    if (!q) return true;

    // Champs texte
    const champsTexte = [
        'nom', 'boutique', 'suivi', 'transaction', 'reservation',
        'pays', 'notes', 'contact', 'compagnie', 'reference', 'adresse'
    ];

    for (const champ of champsTexte) {
        const val = dossier[champ];
        if (val && String(val).toLowerCase().includes(q)) return true;
    }

    // Labels de statut et catégorie
    const statut = getStatut(dossier.statut);
    if (statut && statut.label.toLowerCase().includes(q)) return true;

    const cat = CATEGORIES_DEFAUT.find(c => c.id === dossier.categorie);
    if (cat && cat.label.toLowerCase().includes(q)) return true;

    // Catégorie custom
    if (dossier.categorie && dossier.categorie.startsWith('custom_')) {
        const settings = getSettings();
        const custom = (settings.categoriesCustom || [])
            .find(c => c.id === dossier.categorie);
        if (custom && custom.label.toLowerCase().includes(q)) return true;
    }

    // Montant (si la requête est un nombre)
    const qNum = parseMontant(q);
    if (isFinite(qNum)) {
        if (Math.abs(dossier.montant - qNum) < 0.01) return true;
        if (dossier.montantEur && Math.abs(dossier.montantEur - qNum) < 0.01) return true;
    }

    return false;
}

// ═══════════════════════════════════════════════════════════════
// 9. TRI
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne la priorité numérique (pour tri).
 */
function prioNum(p) {
    const map = { haute: 0, normale: 1, basse: 2 };
    return map[p] ?? 1;
}

/**
 * Trie une liste de dossiers selon `state.sort`.
 * Retourne une nouvelle liste triée.
 */
export function applySort(list) {
    const { by, dir } = state.sort;
    const mul = dir === 'asc' ? 1 : -1;
    const sorted = [...list];

    sorted.sort((a, b) => {
        switch (by) {
            case 'montant':
                return ((a.montantEur || a.montant) - (b.montantEur || b.montant)) * mul;

            case 'priorite':
                return (prioNum(b.priorite) - prioNum(a.priorite)) * mul;

            case 'urgence': {
                const sa = getUrgenceScore(a);
                const sb = getUrgenceScore(b);
                if (sa !== sb) return (sa - sb) * mul;
                // Tie-break par date
                return (a.date < b.date ? 1 : -1) * mul;
            }

            case 'date':
            default:
                // Comparaison de dates ISO (string) — suffit
                if (a.date < b.date) return -1 * mul;
                if (a.date > b.date) return 1 * mul;
                return 0;
        }
    });

    return sorted;
}

// ═══════════════════════════════════════════════════════════════
// 10. VUES FILTRÉES
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne la liste filtrée + triée pour l'onglet Dossiers.
 */
export function getFilteredDossiers() {
    let list = state.dossiers;

    // Filtre statut
    if (state.filters.statut) {
        list = list.filter(d => d.statut === state.filters.statut);
    }

    // Filtre catégorie
    if (state.filters.categorie) {
        list = list.filter(d => d.categorie === state.filters.categorie);
    }

    // Filtre priorité
    if (state.filters.priorite) {
        list = list.filter(d => d.priorite === state.filters.priorite);
    }

    // Recherche
    if (state.search) {
        list = list.filter(d => matchSearch(d, state.search));
    }

    return applySort(list);
}

/**
 * Retourne les dossiers à relancer (triés par urgence).
 */
export function getRelances() {
    const relances = state.dossiers.filter(isRelanceNeeded);
    // Tri par urgence décroissante
    return relances.sort((a, b) => getUrgenceScore(b) - getUrgenceScore(a));
}

/**
 * Retourne le nombre de dossiers à relancer.
 */
export function getRelancesCount() {
    return state.dossiers.filter(isRelanceNeeded).length;
}

// ═══════════════════════════════════════════════════════════════
// 11. STATISTIQUES
// ═══════════════════════════════════════════════════════════════

/**
 * Compte les dossiers par statut.
 * Retourne { total, en_attente, en_cours, termine, refuse }.
 */
export function countByStatut(list = null) {
    const source = list || state.dossiers;
    const result = { total: source.length };
    for (const s of STATUTS) result[s.id] = 0;
    for (const d of source) {
        if (result[d.statut] !== undefined) result[d.statut]++;
    }
    return result;
}

/**
 * Compte les dossiers par catégorie.
 */
export function countByCategorie(list = null) {
    const source = list || state.dossiers;
    const result = {};
    for (const d of source) {
        result[d.categorie] = (result[d.categorie] || 0) + 1;
    }
    return result;
}

/**
 * Compte les dossiers par priorité.
 */
export function countByPriorite(list = null) {
    const source = list || state.dossiers;
    const result = { haute: 0, normale: 0, basse: 0 };
    for (const d of source) {
        if (result[d.priorite] !== undefined) result[d.priorite]++;
    }
    return result;
}

/**
 * Somme des montants (en EUR).
 * Retourne { total, parDevise }.
 */
export function totalMontant(list = null) {
    const source = list || state.dossiers;
    let total = 0;
    for (const d of source) {
        total += Number(d.montantEur ?? d.montant) || 0;
    }
    return total;
}

/**
 * Retourne toutes les stats agrégées.
 */
export function getStats(list = null) {
    const source = list || state.dossiers;
    return {
        total: source.length,
        parStatut: countByStatut(source),
        parCategorie: countByCategorie(source),
        parPriorite: countByPriorite(source),
        montantTotal: totalMontant(source),
        relances: source.filter(isRelanceNeeded).length
    };
}

// ═══════════════════════════════════════════════════════════════
// 12. CATÉGORIES (fusion défaut + custom)
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne toutes les catégories : les 4 par défaut + les custom.
 */
export function getAllCategories() {
    const settings = getSettings();
    const custom = (settings.categoriesCustom || []).map(c => ({
        id: c.id,
        label: c.label,
        cls: 'cat-autre',
        icon: c.icon || '📋',
        custom: true
    }));
    return [...CATEGORIES_DEFAUT, ...custom];
}

/**
 * Retourne une catégorie par id (défaut ou custom).
 */
export function getCategorie(id) {
    return getAllCategories().find(c => c.id === id) || CATEGORIES_DEFAUT[3];
}

/**
 * Ajoute une catégorie custom.
 */
export function addCategorieCustom(label, icon = '📋') {
    const settings = getSettings();
    const id = 'custom_' + Date.now().toString(36);
    const newCat = { id, label: label.trim(), icon };
    settings.categoriesCustom = [...(settings.categoriesCustom || []), newCat];
    storage.setSettings(settings);
    state.settings = settings;
    emit(EVENTS.SETTINGS_CHANGED);
    return newCat;
}

/**
 * Supprime une catégorie custom.
 * ⚠️ Les dossiers qui l'utilisent basculent en "autre".
 */
export async function removeCategorieCustom(id) {
    const settings = getSettings();
    settings.categoriesCustom = (settings.categoriesCustom || [])
        .filter(c => c.id !== id);
    storage.setSettings(settings);
    state.settings = settings;

    // Reclasser les dossiers concernés
    const concerned = state.dossiers.filter(d => d.categorie === id);
    for (const d of concerned) {
        await updateDossier(d.id, { categorie: 'autre' });
    }

    emit(EVENTS.SETTINGS_CHANGED);
    return concerned.length;
}

// ═══════════════════════════════════════════════════════════════
// 13. RÉGLAGES
// ═══════════════════════════════════════════════════════════════

/**
 * Met à jour un réglage et émet l'événement correspondant.
 */
export function updateSetting(key, value) {
    state.settings = storage.updateSetting(key, value);
    emit(EVENTS.SETTINGS_CHANGED, { key, value });
    return state.settings;
}

// ═══════════════════════════════════════════════════════════════
// 14. IMPORT / EXPORT (wrape storage + émet événements)
// ═══════════════════════════════════════════════════════════════

/**
 * Importe des dossiers et met à jour l'état.
 */
export async function importDossiers(rawList, options = {}) {
    const result = await storage.importJSON(rawList, options);
    await reload();
    return result;
}

/**
 * Exporte et déclenche le téléchargement.
 */
export async function exportDossiers() {
    return await storage.downloadJSON();
}

/**
 * Réinitialise tout (dossiers + réglages + PIN).
 */
export async function resetAll() {
    await storage.resetAll();
    state.dossiers = [];
    state.settings = storage.getSettings();
    resetFilters();
    emit(EVENTS.DATA_CHANGED);
    emit(EVENTS.SETTINGS_CHANGED);
    return true;
}

/**
 * Efface uniquement les dossiers.
 */
export async function resetDossiers() {
    await storage.resetDossiers();
    state.dossiers = [];
    resetFilters();
    emit(EVENTS.DATA_CHANGED);
    return true;
}

// ═══════════════════════════════════════════════════════════════
// 15. HELPERS DE FORMATAGE POUR LES VUES
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne le libellé du statut.
 */
export function getStatutLabel(id) {
    return getStatut(id).label;
}

/**
 * Retourne le libellé de la catégorie.
 */
export function getCategorieLabel(id) {
    return getCategorie(id).label;
}

/**
 * Retourne le libellé de la priorité.
 */
export function getPrioriteLabel(id) {
    return getPriorite(id).label;
}

// ═══════════════════════════════════════════════════════════════
// 16. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    // Cycle de vie
    init,
    reload,
    // Accès
    getDossiers,
    getDossier,
    getSettings,
    getCount,
    // CRUD
    addDossier,
    updateDossier,
    changeStatut,
    addNoteRapide,
    deleteDossier,
    // Filtres
    setFilterStatut,
    setFilterCategorie,
    setFilterPriorite,
    setSearch,
    setSort,
    getFilters,
    getSearch,
    getSort,
    resetFilters,
    // Métier
    getSeuilRelance,
    isRelanceNeeded,
    getJoursRelance,
    getUrgenceScore,
    matchSearch,
    applySort,
    getFilteredDossiers,
    getRelances,
    getRelancesCount,
    // Stats
    countByStatut,
    countByCategorie,
    countByPriorite,
    totalMontant,
    getStats,
    // Catégories
    getAllCategories,
    getCategorie,
    addCategorieCustom,
    removeCategorieCustom,
    // Réglages
    updateSetting,
    // Import/Export
    importDossiers,
    exportDossiers,
    resetAll,
    resetDossiers,
    // Helpers
    getStatutLabel,
    getCategorieLabel,
    getPrioriteLabel,
    // Pub/sub
    on,
    off,
    emit
};