/* ═══════════════════════════════════════════════════════════════
   RELANCES.JS — Onglet À relancer
   Liste des dossiers prioritaires triés par urgence
   ═══════════════════════════════════════════════════════════════ */

import * as State from '../state.js';
import * as UI from '../ui.js';
import { esc, escAttr } from '../utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. ÉTAT INTERNE
// ═══════════════════════════════════════════════════════════════

let _eventsAttached = false;

// ═══════════════════════════════════════════════════════════════
// 2. RENDU HTML
// ═══════════════════════════════════════════════════════════════

function renderHeader(count) {
    const badgeCount = count > 0
        ? `<span class="relance-badge-count">${count > 99 ? '99+' : count}</span>`
        : '';

    return `
        <div class="screen-header">
            <h1>À relancer ${badgeCount}</h1>
            <div class="screen-subtitle">
                Dossiers en attente ou en cours à suivre
            </div>
        </div>
    `;
}

function renderInfoBanner(seuilNormal, seuilHaute) {
    return `
        <div class="screen-body" id="relancesBody">
            <div class="relance-info">
                <span class="icon">💡</span>
                <span>
                    Un dossier passe à relancer après <strong>${seuilNormal} jours</strong>
                    (${seuilHaute} jours si priorité haute), sauf date de relance manuelle.
                </span>
            </div>
        </div>
    `;
}

function renderBody(relances, allCount) {
    // ─── Aucun dossier du tout ───────────────────────────────
    if (allCount === 0) {
        return `
            <div class="screen-body" id="relancesBody">
                ${UI.emptyState({
                    icon: '📭',
                    title: 'Aucun dossier',
                    text: 'Ajoutez des dossiers pour voir apparaître ici ceux à relancer.'
                })}
            </div>
        `;
    }

    // ─── Aucun dossier à relancer ────────────────────────────
    if (relances.length === 0) {
        return `
            <div class="screen-body" id="relancesBody">
                ${UI.emptyState({
                    icon: '✅',
                    title: 'Tout est à jour',
                    text: 'Aucun dossier ne nécessite de relance pour le moment.',
                    actionLabel: 'Voir tous les dossiers'
                })}
            </div>
        `;
    }

    // ─── Liste de relances ───────────────────────────────────
    return `
        <div class="screen-body" id="relancesBody">
            <div class="card-list" id="relancesList">
                ${renderRelancesHtml(relances)}
            </div>
        </div>
    `;
}

function renderRelancesHtml(relances) {
    return relances.map(d => {
        const cat = State.getCategorie(d.categorie);
        const joursRelance = State.getJoursRelance(d);

        return UI.renderCarte(d, {
            categorieLabel: cat.label,
            categorieCls: cat.cls,
            showRelance: true,
            joursRelance: joursRelance
        });
    }).join('');
}

// ═══════════════════════════════════════════════════════════════
// 3. RENDU PRINCIPAL
// ═══════════════════════════════════════════════════════════════

export function renderRelances() {
    const screen = document.getElementById('screen-relances');
    if (!screen) return;

    const all = State.getDossiers();
    const relances = State.getRelances();
    const settings = State.getSettings();

    const seuilNormal = settings.seuilRelanceJours ?? 30;
    const seuilHaute = settings.seuilRelanceHauteJours ?? 7;

    screen.innerHTML = `
        ${renderHeader(relances.length)}
        ${renderInfoBanner(seuilNormal, seuilHaute)}
        ${renderBody(relances, all.length)}
    `;

    attachEvents();
}

/**
 * Re-rend uniquement la liste (rapide).
 */
function renderRelancesList() {
    const listEl = document.getElementById('relancesList');
    if (!listEl) {
        renderRelances();
        return;
    }

    const relances = State.getRelances();
    listEl.innerHTML = renderRelancesHtml(relances);
}

// ═══════════════════════════════════════════════════════════════
// 4. ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════════

function attachEvents() {
    if (_eventsAttached) return;
    const screen = document.getElementById('screen-relances');
    if (!screen) return;

    screen.addEventListener('click', handleClick);
    _eventsAttached = true;
}

function handleClick(e) {
    // ─── 1. Boutons d'action ─────────────────────────────────
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
        const action = actionBtn.dataset.action;
        const id = actionBtn.dataset.id;

        switch (action) {
            case 'status':
                handleChangeStatus(id);
                return;
            case 'edit':
                handleEdit(id);
                return;
            case 'delete':
                handleDelete(id);
                return;
        }
    }

    // ─── 2. Clic sur une carte → ouvrir détail ───────────────
    const card = e.target.closest('.card');
    if (card && card.dataset.id) {
        handleOpenDetail(card.dataset.id);
        return;
    }

    // ─── 3. Bouton "Voir tous les dossiers" (empty state) ────
    const emptyAction = e.target.closest('[data-empty-action]');
    if (emptyAction) {
        import('../router.js').then(R => {
            R.navigateTo('dossiers');
        });
        return;
    }
}

// ═══════════════════════════════════════════════════════════════
// 5. ACTIONS
// ═══════════════════════════════════════════════════════════════

async function handleChangeStatus(id) {
    const dossier = State.getDossier(id);
    if (!dossier) return;

    // Sur l'écran Relances, le bouton 🔄 a un sens différent :
    // il "solde" le dossier en le passant à Terminé (action la plus fréquente)
    // → si déjà Terminé, on ne fait rien (ne devrait pas arriver ici)
    // → sinon on passe à Terminé directement

    if (dossier.statut === 'termine') return;

    const ok = await UI.confirm({
        icon: '✅',
        title: 'Marquer comme terminé ?',
        text: `« ${dossier.nom} » passera en statut Terminé et sortira des relances.`,
        confirmLabel: 'Marquer terminé'
    });

    if (!ok) return;

    try {
        await State.changeStatut(id, 'termine');
        UI.haptic(10);
        UI.toastSuccess('Marqué comme terminé');
    } catch (err) {
        UI.toastError('Erreur changement de statut');
        console.error(err);
    }
}

async function handleEdit(id) {
    try {
        const mod = await import('./form.js');
        if (typeof mod.openForm === 'function') {
            mod.openForm(id);
        }
    } catch {
        UI.toast('Formulaire à venir', 'default');
    }
}

async function handleDelete(id) {
    const dossier = State.getDossier(id);
    if (!dossier) return;

    const ok = await UI.confirm({
        icon: '🗑️',
        title: 'Supprimer ce dossier ?',
        text: `« ${dossier.nom} » sera définitivement supprimé.`,
        confirmLabel: 'Supprimer',
        danger: true
    });

    if (!ok) return;

    try {
        await State.deleteDossier(id);
        UI.toastSuccess('Dossier supprimé');
    } catch (err) {
        UI.toastError('Erreur suppression');
        console.error(err);
    }
}

async function handleOpenDetail(id) {
    try {
        const mod = await import('./detail.js');
        if (typeof mod.openDetail === 'function') {
            mod.openDetail(id);
        }
    } catch {
        UI.toast('Vue détail à venir', 'default');
    }
}

// ═══════════════════════════════════════════════════════════════
// 6. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    renderRelances
};