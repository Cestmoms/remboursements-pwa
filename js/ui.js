/* ═══════════════════════════════════════════════════════════════
   UI.JS — Helpers d'interface : toasts, confirmations, overlays, badges
   ═══════════════════════════════════════════════════════════════ */

import {
    DELAIS,
    STATUTS,
    PRIORITES,
    getStatut,
    getPriorite,
    getFlag
} from './config.js';

import {
    esc,
    escAttr,
    formatMontant,
    formatDate,
    $,
    $$
} from './utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. TOASTS (notifications éphémères)
// ═══════════════════════════════════════════════════════════════

let toastContainer = null;

function getToastContainer() {
    if (!toastContainer) {
        toastContainer = document.getElementById('toastContainer');
    }
    return toastContainer;
}

/**
 * Affiche un toast.
 * @param {string} message — texte affiché
 * @param {string} type — 'default' | 'success' | 'error'
 * @param {number} duree — durée en ms (défaut 2500)
 */
export function toast(message, type = 'default', duree = DELAIS.TOAST_DUREE_MS) {
    const container = getToastContainer();
    if (!container) {
        console.warn('[ui] toastContainer introuvable');
        return;
    }

    const el = document.createElement('div');
    el.className = 'toast';
    if (type === 'success') el.classList.add('toast-success');
    if (type === 'error') el.classList.add('toast-error');
    el.textContent = message;

    container.appendChild(el);

    // Auto-suppression
    setTimeout(() => {
        el.classList.add('toast-hide');
        setTimeout(() => el.remove(), 300);
    }, duree);

    return el;
}

export function toastSuccess(message, duree) {
    return toast(message, 'success', duree);
}

export function toastError(message, duree) {
    return toast(message, 'error', duree);
}

// ═══════════════════════════════════════════════════════════════
// 2. CONFIRMATION (boîte modale oui/non)
// ═══════════════════════════════════════════════════════════════

let confirmResolver = null;

/**
 * Affiche une boîte de confirmation.
 * Retourne une Promise<boolean> (true = confirmé, false = annulé).
 * 
 * @param {object} options
 * @param {string} options.title — titre
 * @param {string} options.text — texte explicatif
 * @param {string} [options.icon] — emoji/icône affiché en haut
 * @param {string} [options.confirmLabel] — texte du bouton valider
 * @param {string} [options.cancelLabel] — texte du bouton annuler
 * @param {boolean} [options.danger] — bouton valider en rouge
 */
export function confirm({
    title = 'Confirmer ?',
    text = '',
    icon = '⚠️',
    confirmLabel = 'Confirmer',
    cancelLabel = 'Annuler',
    danger = false
} = {}) {
    return new Promise((resolve) => {
        confirmResolver = resolve;
        const overlay = document.getElementById('confirmOverlay');
        if (!overlay) {
            console.warn('[ui] confirmOverlay introuvable');
            resolve(false);
            return;
        }

        overlay.innerHTML = `
            <div class="confirm-box" role="dialog" aria-modal="true">
                <div class="confirm-icon">${icon}</div>
                <div class="confirm-title">${esc(title)}</div>
                ${text ? `<div class="confirm-text">${esc(text)}</div>` : ''}
                <div class="confirm-actions">
                    <button class="btn btn-secondary" data-confirm="cancel">
                        ${esc(cancelLabel)}
                    </button>
                    <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm="ok">
                        ${esc(confirmLabel)}
                    </button>
                </div>
            </div>
        `;

        overlay.hidden = false;
        requestAnimationFrame(() => {
            overlay.querySelector('[data-confirm="ok"]')?.focus();
        });

        // Gestion des clics
        const onClick = (e) => {
            const btn = e.target.closest('[data-confirm]');
            if (btn) {
                const choice = btn.dataset.confirm === 'ok';
                closeConfirm(choice);
                return;
            }
            // Clic sur le fond (overlay) → annuler
            if (e.target === overlay) {
                closeConfirm(false);
            }
        };

        overlay.addEventListener('click', onClick);

        // Échap → annuler
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeConfirm(false);
            }
        };
        document.addEventListener('keydown', onKey);

        // Nettoyage des listeners après fermeture
        overlay._cleanup = () => {
            overlay.removeEventListener('click', onClick);
            document.removeEventListener('keydown', onKey);
        };
    });
}

function closeConfirm(choice) {
    const overlay = document.getElementById('confirmOverlay');
    if (overlay) {
        overlay.hidden = true;
        overlay.innerHTML = '';
        if (overlay._cleanup) {
            overlay._cleanup();
            overlay._cleanup = null;
        }
    }
    if (confirmResolver) {
        confirmResolver(choice);
        confirmResolver = null;
    }
}

// ═══════════════════════════════════════════════════════════════
// 3. OVERLAYS (détail, formulaire, confirm)
// ═══════════════════════════════════════════════════════════════

/**
 * Ouvre un overlay (affiche la couche).
 * @param {string} id — 'detailOverlay' | 'formOverlay' | 'confirmOverlay'
 */
export function openOverlay(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    // Empêche le scroll du body derrière l'overlay
    document.body.style.overflow = 'hidden';
}

/**
 * Ferme un overlay.
 */
export function closeOverlay(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    // Restaure le scroll seulement si aucun autre overlay n'est ouvert
    const anyOpen = ['detailOverlay', 'formOverlay', 'confirmOverlay']
        .some(o => {
            const node = document.getElementById(o);
            return node && !node.hidden;
        });
    if (!anyOpen) {
        document.body.style.overflow = '';
    }
}

/**
 * Ferme tous les overlays.
 */
export function closeAllOverlays() {
    ['detailOverlay', 'formOverlay', 'confirmOverlay'].forEach(closeOverlay);
}

// ═══════════════════════════════════════════════════════════════
// 4. GÉNÉRATEURS HTML — BADGES
// ═══════════════════════════════════════════════════════════════

/**
 * Génère le HTML d'un badge de statut.
 */
export function badgeStatut(statutId) {
    const s = getStatut(statutId);
    return `<span class="badge badge-${s.cls}">${esc(s.label)}</span>`;
}

/**
 * Génère le HTML d'un badge de priorité.
 */
export function badgePriorite(prioriteId) {
    const p = getPriorite(prioriteId);
    return `<span class="badge-prio ${p.cls}">${p.icon} ${esc(p.label)}</span>`;
}

/**
 * Génère le HTML d'un badge « À relancer ».
 */
export function badgeRelance() {
    return `<span class="badge-relance">🔔 À relancer</span>`;
}

/**
 * Génère le HTML d'un badge de catégorie.
 */
export function badgeCategorie(categorieLabel, cls = 'cat-autre') {
    return `<span class="card-category ${cls}">${esc(categorieLabel)}</span>`;
}

/**
 * Génère un badge de compteur (pastille rouge).
 */
export function badgeCount(n) {
    if (!n || n <= 0) return '';
    return `<span class="tab-badge">${n > 99 ? '99+' : n}</span>`;
}

// ═══════════════════════════════════════════════════════════════
// 5. GÉNÉRATEURS HTML — ÉTATS VIDES
// ═══════════════════════════════════════════════════════════════

/**
 * Génère le HTML d'un état vide.
 */
export function emptyState({
    icon = '📭',
    title = 'Aucun dossier',
    text = '',
    actionLabel = null,
    actionOnClick = null
} = {}) {
    const actionHtml = actionLabel
        ? `<button class="btn btn-primary" data-empty-action>${esc(actionLabel)}</button>`
        : '';

    return `
        <div class="empty-state">
            <div class="empty-icon">${icon}</div>
            <div class="empty-title">${esc(title)}</div>
            ${text ? `<div class="empty-text">${esc(text)}</div>` : ''}
            ${actionHtml}
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 6. GÉNÉRATEURS HTML — CARTE DE DOSSIER
// ═══════════════════════════════════════════════════════════════

/**
 * Génère le HTML complet d'une carte de dossier.
 * Utilisé par l'onglet Dossiers et l'onglet À relancer.
 * 
 * @param {object} dossier
 * @param {object} options
 * @param {boolean} [options.compact] — version compacte (pour À relancer)
 * @param {boolean} [options.showRelance] — afficher le badge « À relancer »
 * @param {string} [options.categorieLabel] — libellé de la catégorie
 * @param {string} [options.categorieCls] — classe CSS de la catégorie
 * @param {number} [options.joursRelance] — jours de retard/restants
 */
export function renderCarte(dossier, options = {}) {
    const {
        compact = false,
        showRelance = false,
        categorieLabel = dossier.categorie,
        categorieCls = 'cat-autre',
        joursRelance = null
    } = options;

    const statutCls = getStatut(dossier.statut).cls;
    const montant = formatMontant(dossier.montantEur ?? dossier.montant, 'EUR');
    const montantOrigine = dossier.devise && dossier.devise !== 'EUR'
        ? `<div class="text-muted" style="font-size:0.68rem;">${formatMontant(dossier.montant, dossier.devise)}</div>`
        : '';

    // Lignes spécifiques selon catégorie
    let lignesSpecifiques = '';
    if (!compact) {
        if (dossier.boutique) {
            lignesSpecifiques += `
                <div class="card-row">
                    <span class="label">Boutique</span>
                    <span class="value">${esc(dossier.boutique)}</span>
                </div>`;
        }
        if (dossier.suivi) {
            lignesSpecifiques += `
                <div class="card-row">
                    <span class="label">Suivi</span>
                    <span class="value mono">${esc(dossier.suivi)}</span>
                </div>`;
        }
        if (dossier.transaction) {
            lignesSpecifiques += `
                <div class="card-row">
                    <span class="label">Transaction</span>
                    <span class="value mono">${esc(dossier.transaction)}</span>
                </div>`;
        }
        if (dossier.reservation) {
            lignesSpecifiques += `
                <div class="card-row">
                    <span class="label">Réservation</span>
                    <span class="value mono">${esc(dossier.reservation)}</span>
                </div>`;
        }
    }

    // Badge de relance
    const relanceHtml = showRelance
        ? `<div class="card-row">
              <span class="label">Relance</span>
              <span class="relance-age">
                  ${joursRelance >= 0
                      ? `⚠️ +${joursRelance} j`
                      : `⏱️ ${Math.abs(joursRelance)} j`}
              </span>
           </div>`
        : '';

    // Notes (tronquées)
    const notesHtml = dossier.notes
        ? `<div class="card-row">
              <span class="label">Notes</span>
              <span class="value notes">${esc(dossier.notes)}</span>
           </div>`
        : '';

    // Pays
    const paysHtml = dossier.pays
        ? `<div class="card-row">
              <span class="label">Pays</span>
              <span class="value">${getFlag(dossier.pays)} ${esc(dossier.pays)}</span>
           </div>`
        : '';

    return `
        <div class="card statut-${statutCls}" data-id="${escAttr(dossier.id)}">
            <div class="card-header">
                <span class="card-title">${esc(dossier.nom)}</span>
                ${badgeCategorie(categorieLabel, categorieCls)}
            </div>
            ${lignesSpecifiques}
            ${paysHtml}
            <div class="card-row">
                <span class="label">Date</span>
                <span class="value">${formatDate(dossier.date)}</span>
            </div>
            <div class="card-row">
                <span class="label">Montant</span>
                <span class="value amount">${montant}${montantOrigine}</span>
            </div>
            ${relanceHtml}
            ${notesHtml}
            <div class="card-footer">
                <div class="flex items-center gap-2">
                    ${badgeStatut(dossier.statut)}
                    ${dossier.priorite === 'haute' ? badgePriorite('haute') : ''}
                    ${showRelance ? badgeRelance() : ''}
                </div>
                <div class="card-actions">
                    <button class="card-action-btn" data-action="status" data-id="${escAttr(dossier.id)}" title="Changer le statut">🔄</button>
                    <button class="card-action-btn" data-action="edit" data-id="${escAttr(dossier.id)}" title="Modifier">✏️</button>
                    <button class="card-action-btn delete" data-action="delete" data-id="${escAttr(dossier.id)}" title="Supprimer">🗑️</button>
                </div>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 7. HELPERS DE VISIBILITÉ D'ÉCRANS
// ═══════════════════════════════════════════════════════════════

/**
 * Affiche un écran et cache les autres.
 * @param {string} screenId — 'dossiers' | 'relances' | 'stats' | 'reglages'
 */
export function showScreen(screenId) {
    $$('.screen').forEach(s => {
        s.hidden = s.dataset.screen !== screenId;
    });
}

/**
 * Affiche ou masque un élément.
 */
export function setVisible(selectorOrEl, visible) {
    const el = typeof selectorOrEl === 'string'
        ? document.querySelector(selectorOrEl)
        : selectorOrEl;
    if (el) el.hidden = !visible;
}

// ═══════════════════════════════════════════════════════════════
// 8. HELPERS DE FORMATAGE HTML
// ═══════════════════════════════════════════════════════════════

/**
 * Génère une ligne de détail (label + valeur).
 */
export function detailRow(label, value, { mono = false, amount = false, html = false } = {}) {
    if (value === null || value === undefined || value === '') return '';
    const cls = [
        'detail-value',
        mono ? 'mono' : '',
        amount ? 'amount' : ''
    ].filter(Boolean).join(' ');
    const content = html ? value : esc(value);
    return `
        <div class="detail-row">
            <span class="detail-label">${esc(label)}</span>
            <span class="${cls}">${content}</span>
        </div>
    `;
}

/**
 * Génère un titre de section.
 */
export function sectionTitle(title) {
    return `<div class="section-title">${esc(title)}</div>`;
}

/**
 * Génère une barre de répartition (pour les stats).
 */
export function repartitionItem(label, count, total, colorClass = '') {
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return `
        <div class="repartition-item">
            <div class="repartition-header">
                <span class="repartition-label">${esc(label)}</span>
                <span class="repartition-count">${count} (${pct}%)</span>
            </div>
            <div class="repartition-bar">
                <div class="repartition-bar-fill ${colorClass}" style="width:${pct}%"></div>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 9. FEEDBACK HAPTIQUE (si supporté)
// ═══════════════════════════════════════════════════════════════

/**
 * Petit retour haptique (vibration) si l'appareil le supporte.
 * Sur iOS, navigator.vibrate n'existe pas → no-op silencieux.
 */
export function haptic(pattern = 10) {
    try {
        if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {
        // no-op
    }
}

// ═══════════════════════════════════════════════════════════════
// 10. DÉLÉGATION D'ÉVÉNEMENTS (helper)
// ═══════════════════════════════════════════════════════════════

/**
 * Attache un listener par délégation sur un conteneur.
 * @param {Element|string} container
 * @param {string} selector — sélecteur CSS des éléments cibles
 * @param {string} eventName
 * @param {Function} handler — reçoit (e, target)
 */
export function delegate(container, selector, eventName, handler) {
    const root = typeof container === 'string'
        ? document.querySelector(container)
        : container;
    if (!root) return;

    root.addEventListener(eventName, (e) => {
        const target = e.target.closest(selector);
        if (target && root.contains(target)) {
            handler(e, target);
        }
    });
}

// ═══════════════════════════════════════════════════════════════
// 11. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    toast,
    toastSuccess,
    toastError,
    confirm,
    openOverlay,
    closeOverlay,
    closeAllOverlays,
    badgeStatut,
    badgePriorite,
    badgeRelance,
    badgeCategorie,
    badgeCount,
    emptyState,
    renderCarte,
    showScreen,
    setVisible,
    detailRow,
    sectionTitle,
    repartitionItem,
    haptic,
    delegate
};