/* ═══════════════════════════════════════════════════════════════
   HISTORY.JS — Journal des changements de statut
   Gère l'ajout, le formatage et le rendu de l'historique
   ═══════════════════════════════════════════════════════════════ */

import { STATUTS, getStatut } from './config.js';
import { esc, formatDateLong } from './utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. CRÉATION D'ENTRÉES
// ═══════════════════════════════════════════════════════════════

/**
 * Crée une entrée d'historique pour un changement de statut.
 * @param {string|null} from — ancien statut (null si création)
 * @param {string} to — nouveau statut
 * @param {string} type — 'creation' | 'statut' | 'import'
 * @param {string} [note] — note optionnelle
 */
export function makeEntry(from, to, type = 'statut', note = '') {
    return {
        date: new Date().toISOString(),
        from: from || null,
        to: to,
        type,
        note: note || ''
    };
}

/**
 * Crée une entrée de création (première entrée de l'historique).
 */
export function makeCreationEntry(statutInitial) {
    return makeEntry(null, statutInitial, 'creation');
}

// ═══════════════════════════════════════════════════════════════
// 2. ACCÈS / NORMALISATION
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne l'historique trié (du plus récent au plus ancien).
 * Ne mute pas le tableau d'origine.
 */
export function getSortedHistorique(dossier) {
    if (!dossier || !Array.isArray(dossier.historique)) return [];
    return [...dossier.historique].sort((a, b) => {
        // Tri par date décroissante (plus récent en premier)
        return new Date(b.date) - new Date(a.date);
    });
}

/**
 * Retourne l'historique trié chronologiquement (plus ancien en premier).
 * Utile pour un affichage "frise" ascendante.
 */
export function getHistoriqueChronologique(dossier) {
    if (!dossier || !Array.isArray(dossier.historique)) return [];
    return [...dossier.historique].sort((a, b) => {
        return new Date(a.date) - new Date(b.date);
    });
}

/**
 * Retourne le nombre d'entrées dans l'historique.
 */
export function countHistorique(dossier) {
    if (!dossier || !Array.isArray(dossier.historique)) return 0;
    return dossier.historique.length;
}

/**
 * Retourne la dernière entrée (la plus récente) ou null.
 */
export function getLastEntry(dossier) {
    const list = getSortedHistorique(dossier);
    return list[0] || null;
}

/**
 * Retourne la première entrée (création) ou null.
 */
export function getFirstEntry(dossier) {
    const list = getHistoriqueChronologique(dossier);
    return list[0] || null;
}

// ═══════════════════════════════════════════════════════════════
// 3. FORMATAGE POUR L'AFFICHAGE
// ═══════════════════════════════════════════════════════════════

/**
 * Formate une entrée pour affichage humain.
 * Retourne { label, sublabel, icon, color, cls }.
 */
export function describeEntry(entry) {
    if (!entry) return null;

    const toStatut = getStatut(entry.to);
    const fromStatut = entry.from ? getStatut(entry.from) : null;

    let label = '';
    let sublabel = '';
    let icon = '';

    switch (entry.type) {
        case 'creation':
            label = `Créé en "${toStatut.label}"`;
            sublabel = '';
            icon = '✨';
            break;

        case 'statut':
            label = `${fromStatut ? fromStatut.label : '?'} → ${toStatut.label}`;
            sublabel = entry.note || '';
            icon = '🔄';
            break;

        case 'import':
            label = `Importé en "${toStatut.label}"`;
            sublabel = entry.note || '';
            icon = '📥';
            break;

        default:
            label = `${fromStatut ? fromStatut.label : '?'} → ${toStatut.label}`;
            sublabel = entry.note || '';
            icon = '•';
    }

    return {
        label,
        sublabel,
        icon,
        color: toStatut.color,
        cls: toStatut.cls
    };
}

/**
 * Retourne la date formatée d'une entrée.
 */
export function formatEntryDate(entry) {
    if (!entry || !entry.date) return '—';
    try {
        const d = new Date(entry.date);
        if (isNaN(d.getTime())) return '—';

        // Format : "30 décembre 2026 à 14:35"
        const datePart = d.toLocaleDateString('fr-FR', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
        const timePart = d.toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit'
        });
        return `${datePart} à ${timePart}`;
    } catch {
        return '—';
    }
}

/**
 * Retourne un délai relatif : "il y a 3 jours", "il y a 2 heures"…
 */
export function formatEntryRelative(entry) {
    if (!entry || !entry.date) return '';
    try {
        const d = new Date(entry.date);
        if (isNaN(d.getTime())) return '';

        const diffMs = Date.now() - d.getTime();
        const diffMin = Math.floor(diffMs / 60000);
        const diffH = Math.floor(diffMin / 60);
        const diffJ = Math.floor(diffH / 24);

        if (diffMin < 1) return 'à l\'instant';
        if (diffMin < 60) return `il y a ${diffMin} min`;
        if (diffH < 24) return `il y a ${diffH} h`;
        if (diffJ === 1) return 'hier';
        if (diffJ < 30) return `il y a ${diffJ} jours`;
        if (diffJ < 365) {
            const mois = Math.floor(diffJ / 30);
            return `il y a ${mois} mois`;
        }
        const ans = Math.floor(diffJ / 365);
        return `il y a ${ans} an${ans > 1 ? 's' : ''}`;
    } catch {
        return '';
    }
}

// ═══════════════════════════════════════════════════════════════
// 4. CALCULS
// ═══════════════════════════════════════════════════════════════

/**
 * Calcule le temps passé dans chaque statut (en jours).
 * Retourne { statutId: nombreDeJours }.
 * 
 * Utile pour analyser : "ce dossier est resté 12 jours en cours".
 */
export function tempsParStatut(dossier) {
    if (!dossier || !Array.isArray(dossier.historique) || dossier.historique.length === 0) {
        return {};
    }

    const list = getHistoriqueChronologique(dossier);
    const result = {};

    for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        const debut = new Date(entry.date).getTime();

        // Fin = date de l'entrée suivante, ou maintenant si c'est la dernière
        const fin = (i < list.length - 1)
            ? new Date(list[i + 1].date).getTime()
            : Date.now();

        if (isNaN(debut)) continue;

        const dureeJours = (fin - debut) / (1000 * 60 * 60 * 24);
        if (dureeJours < 0) continue;

        const statut = entry.to;
        result[statut] = (result[statut] || 0) + dureeJours;
    }

    return result;
}

/**
 * Retourne le nombre de changements de statut effectués.
 */
export function countTransitions(dossier) {
    if (!dossier || !Array.isArray(dossier.historique)) return 0;
    return dossier.historique.filter(e => e.type === 'statut').length;
}

/**
 * Retourne le nombre de fois qu'un statut donné a été atteint.
 */
export function countStatutAtteint(dossier, statutId) {
    if (!dossier || !Array.isArray(dossier.historique)) return 0;
    return dossier.historique.filter(e => e.to === statutId).length;
}

/**
 * Retourne le statut le plus longuement occupé (en jours).
 */
export function statutLePlusLong(dossier) {
    const temps = tempsParStatut(dossier);
    let maxStatut = null;
    let maxJours = 0;

    for (const [statut, jours] of Object.entries(temps)) {
        if (jours > maxJours) {
            maxJours = jours;
            maxStatut = statut;
        }
    }

    return maxStatut ? { statut: maxStatut, jours: maxJours } : null;
}

// ═══════════════════════════════════════════════════════════════
// 5. RENDU HTML — TIMELINE
// ═══════════════════════════════════════════════════════════════

/**
 * Génère le HTML de la timeline d'historique.
 * @param {object} dossier
 * @param {object} [options]
 * @param {boolean} [options.chronologique=false] — true = plus ancien d'abord
 * @param {boolean} [options.showRelative=true] — afficher le délai relatif
 */
export function renderTimeline(dossier, options = {}) {
    const {
        chronologique = false,
        showRelative = true
    } = options;

    const list = chronologique
        ? getHistoriqueChronologique(dossier)
        : getSortedHistorique(dossier);

    if (list.length === 0) {
        return `<div class="text-muted" style="font-size:0.8rem;text-align:center;padding:12px;">
            Aucun historique disponible
        </div>`;
    }

    const items = list.map((entry, idx) => {
        const desc = describeEntry(entry);
        const dateStr = formatEntryDate(entry);
        const relStr = showRelative ? formatEntryRelative(entry) : '';

        return `
            <div class="history-item">
                <div class="history-dot ${desc.cls}"></div>
                <div class="history-content">
                    <div class="history-change">
                        ${desc.icon} ${esc(desc.label)}
                    </div>
                    ${desc.sublabel ? `<div class="history-date" style="font-style:italic;margin-top:2px;">"${esc(desc.sublabel)}"</div>` : ''}
                    <div class="history-date">
                        ${esc(dateStr)}
                        ${relStr ? `<span style="opacity:0.7;"> · ${esc(relStr)}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    }).join('');

    return `<div class="history-list">${items}</div>`;
}

/**
 * Génère un résumé compact de l'historique (pour la vue détail).
 * Ex : "3 changements de statut · 12 jours en cours"
 */
export function renderResume(dossier) {
    if (!dossier || !Array.isArray(dossier.historique)) return '';

    const transitions = countTransitions(dossier);
    const plusLong = statutLePlusLong(dossier);

    const parts = [];
    if (transitions > 0) {
        parts.push(`${transitions} changement${transitions > 1 ? 's' : ''} de statut`);
    }
    if (plusLong && plusLong.jours >= 1) {
        const statutObj = getStatut(plusLong.statut);
        parts.push(`${Math.round(plusLong.jours)} j en ${statutObj.label}`);
    }

    if (parts.length === 0) return '';
    return parts.join(' · ');
}

// ═══════════════════════════════════════════════════════════════
// 6. VALIDATION
// ═══════════════════════════════════════════════════════════════

/**
 * Vérifie qu'une entrée d'historique est valide.
 */
export function isValidEntry(entry) {
    if (!entry || typeof entry !== 'object') return false;
    if (!entry.to) return false;
    if (!entry.date) return false;
    if (isNaN(new Date(entry.date).getTime())) return false;

    const validStatuts = STATUTS.map(s => s.id);
    if (!validStatuts.includes(entry.to)) return false;
    if (entry.from && !validStatuts.includes(entry.from)) return false;

    return true;
}

/**
 * Nettoie un tableau d'historique (retire les entrées invalides).
 */
export function sanitizeHistorique(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(isValidEntry);
}

// ═══════════════════════════════════════════════════════════════
// 7. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    makeEntry,
    makeCreationEntry,
    getSortedHistorique,
    getHistoriqueChronologique,
    countHistorique,
    getLastEntry,
    getFirstEntry,
    describeEntry,
    formatEntryDate,
    formatEntryRelative,
    tempsParStatut,
    countTransitions,
    countStatutAtteint,
    statutLePlusLong,
    renderTimeline,
    renderResume,
    isValidEntry,
    sanitizeHistorique
};