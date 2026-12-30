/* ═══════════════════════════════════════════════════════════════
   CARRIERS.JS — Détection auto transporteur + liens de suivi
   ═══════════════════════════════════════════════════════════════ */

import { TRANSPORTEURS, NOMS_TRANSPORTEURS } from './config.js';

// ═══════════════════════════════════════════════════════════════
// 1. NORMALISATION
// ═══════════════════════════════════════════════════════════════

/**
 * Nettoie un n° de suivi saisi par l'utilisateur.
 * Retire les espaces, tirets, points, met en majuscules.
 * Ex : "r17 485 672 635" → "R17485672635"
 */
export function normalizeSuivi(suivi) {
    if (!suivi) return '';
    return String(suivi)
        .toUpperCase()
        .replace(/[\s\-._]/g, '')
        .trim();
}

// ═══════════════════════════════════════════════════════════════
// 2. DÉTECTION AUTOMATIQUE
// ═══════════════════════════════════════════════════════════════

/**
 * Détecte le transporteur à partir du n° de suivi.
 * Retourne l'objet transporteur (id, nom, regex, urlSuivi) ou null.
 */
export function detectCarrier(suivi) {
    if (!suivi) return null;
    const clean = normalizeSuivi(suivi);
    if (!clean) return null;

    for (const carrier of TRANSPORTEURS) {
        try {
            if (carrier.regex.test(clean)) {
                return carrier;
            }
        } catch (err) {
            console.warn(`[carriers] Regex invalide pour ${carrier.id}:`, err);
        }
    }
    return null;
}

/**
 * Détecte le transporteur et retourne uniquement son NOM (pour préremplir le select).
 * Ex : "HJT37B" → "FedEx"
 */
export function detectCarrierName(suivi) {
    const carrier = detectCarrier(suivi);
    return carrier ? carrier.nom : null;
}

/**
 * Détecte le transporteur et retourne son ID interne.
 * Ex : "1Z999AA10123456784" → "ups"
 */
export function detectCarrierId(suivi) {
    const carrier = detectCarrier(suivi);
    return carrier ? carrier.id : null;
}

/**
 * Retourne tous les transporteurs dont le regex matche le suivi.
 * (Rare, mais utile si plusieurs patterns se chevauchent.)
 */
export function detectAllCarriers(suivi) {
    if (!suivi) return [];
    const clean = normalizeSuivi(suivi);
    if (!clean) return [];

    return TRANSPORTEURS.filter(carrier => {
        try {
            return carrier.regex.test(clean);
        } catch {
            return false;
        }
    });
}

// ═══════════════════════════════════════════════════════════════
// 3. RECHERCHE PAR NOM
// ═══════════════════════════════════════════════════════════════

/**
 * Retrouve un transporteur par son nom (case-insensitive).
 * Accepte "DHL", "dhl", "Dhl", "Fedex" (→ "FedEx"), etc.
 */
export function getCarrierByName(nom) {
    if (!nom) return null;
    const target = String(nom).trim().toLowerCase();

    // Correspondance exacte
    let found = TRANSPORTEURS.find(c => c.nom.toLowerCase() === target);
    if (found) return found;

    // Correspondance partielle
    found = TRANSPORTEURS.find(c => c.nom.toLowerCase().includes(target));
    return found || null;
}

/**
 * Retrouve un transporteur par son ID interne.
 */
export function getCarrierById(id) {
    if (!id) return null;
    return TRANSPORTEURS.find(c => c.id === id) || null;
}

// ═══════════════════════════════════════════════════════════════
// 4. GÉNÉRATION DE LIENS DE SUIVI
// ═══════════════════════════════════════════════════════════════

/**
 * Génère l'URL de suivi pour un transporteur + n° de suivi.
 * @param {string} carrierNom — nom du transporteur ("DHL", "FedEx"…)
 * @param {string} suivi — n° de suivi
 * @returns {string|null} URL ou null si le transporteur n'est pas géré
 */
export function buildTrackingUrl(carrierNom, suivi) {
    if (!suivi) return null;

    let carrier = getCarrierByName(carrierNom);

    // Si le transporteur n'est pas dans la liste (ex. "Autre", "GLS"…),
    // on tente une détection automatique
    if (!carrier) {
        carrier = detectCarrier(suivi);
    }

    if (!carrier) return null;

    try {
        return carrier.urlSuivi(normalizeSuivi(suivi));
    } catch (err) {
        console.warn('[carriers] Erreur génération URL:', err);
        return null;
    }
}

/**
 * Génère le lien de suivi avec fallback intelligent :
 * 1. Essaie avec le nom fourni
 * 2. Sinon détecte automatiquement
 * 3. Sinon retourne null
 * 
 * Retourne { url, carrierNom, auto } :
 *  - url : string|null
 *  - carrierNom : nom résolu (ou null)
 *  - auto : true si le transporteur a été détecté automatiquement
 */
export function resolveTrackingLink(carrierNom, suivi) {
    if (!suivi) return { url: null, carrierNom: null, auto: false };

    // 1. On cherche d'abord le transporteur fourni
    let carrier = getCarrierByName(carrierNom);

    if (carrier) {
        try {
            return {
                url: carrier.urlSuivi(normalizeSuivi(suivi)),
                carrierNom: carrier.nom,
                auto: false
            };
        } catch {
            // On continue avec la détection auto
        }
    }

    // 2. Détection automatique
    const detected = detectCarrier(suivi);
    if (detected) {
        try {
            return {
                url: detected.urlSuivi(normalizeSuivi(suivi)),
                carrierNom: detected.nom,
                auto: true
            };
        } catch {
            return { url: null, carrierNom: detected.nom, auto: true };
        }
    }

    // 3. Rien ne fonctionne
    return { url: null, carrierNom: null, auto: false };
}

/**
 * Vérifie si un transporteur est géré (présent dans la liste TRANSPORTEURS).
 */
export function isCarrierSupported(nom) {
    return getCarrierByName(nom) !== null;
}

// ═══════════════════════════════════════════════════════════════
// 5. LISTE POUR LE FORMULAIRE
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne la liste complète des noms de transporteurs pour le select.
 * Inclut "Autre" en dernier.
 */
export function getCarrierNames() {
    return [...NOMS_TRANSPORTEURS];
}

/**
 * Retourne la liste des transporteurs supportés (avec regex + URL).
 */
export function getSupportedCarriers() {
    return TRANSPORTEURS.map(c => ({ id: c.id, nom: c.nom }));
}

// ═══════════════════════════════════════════════════════════════
// 6. VALIDATION
// ═══════════════════════════════════════════════════════════════

/**
 * Vérifie qu'un n° de suivi a un format plausible
 * (au moins 5 caractères alphanumériques).
 */
export function suiviPlausible(suivi) {
    const clean = normalizeSuivi(suivi);
    if (!clean) return false;
    if (clean.length < 5 || clean.length > 40) return false;
    return /^[A-Z0-9]+$/.test(clean);
}

// ═══════════════════════════════════════════════════════════════
// 7. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    normalizeSuivi,
    detectCarrier,
    detectCarrierName,
    detectCarrierId,
    detectAllCarriers,
    getCarrierByName,
    getCarrierById,
    buildTrackingUrl,
    resolveTrackingLink,
    isCarrierSupported,
    getCarrierNames,
    getSupportedCarriers,
    suiviPlausible
};