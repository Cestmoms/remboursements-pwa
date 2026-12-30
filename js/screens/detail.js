/* ═══════════════════════════════════════════════════════════════
   DETAIL.JS — Vue détail d'un dossier
   Affichage complet + actions rapides (statut, note, photos…)
   ═══════════════════════════════════════════════════════════════ */

import * as State from '../state.js';
import * as UI from '../ui.js';
import * as Carriers from '../carriers.js';
import * as History from '../history.js';
import * as Attachment from '../attachment.js';
import { STATUTS, getStatut, getPriorite, getFlag } from '../config.js';
import {
    esc,
    escAttr,
    formatMontant,
    formatDate,
    formatDateLong,
    joursDepuis
} from '../utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. ÉTAT INTERNE
// ═══════════════════════════════════════════════════════════════

let _currentId = null;
let _eventsAttached = false;

// ═══════════════════════════════════════════════════════════════
// 2. RENDU — EN-TÊTE
// ═══════════════════════════════════════════════════════════════

function renderHeader(dossier) {
    return `
        <div class="overlay-header">
            <button type="button" class="overlay-close" data-action="close">
                ← Retour
            </button>
            <h2>${esc(dossier.nom)}</h2>
            <button type="button" class="overlay-action" data-action="edit">
                ✏️ Modifier
            </button>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 3. RENDU — HERO
// ═══════════════════════════════════════════════════════════════

function renderHero(dossier) {
    const cat = State.getCategorie(dossier.categorie);
    const statut = getStatut(dossier.statut);
    const prio = getPriorite(dossier.priorite);

    const montantPrincipal = formatMontant(
        dossier.montantEur ?? dossier.montant,
        'EUR'
    );

    // Si devise différente de l'EUR → on affiche le montant d'origine
    const montantOrigine = dossier.devise && dossier.devise !== 'EUR'
        ? `<div class="detail-montant-eur">${formatMontant(dossier.montant, dossier.devise)}</div>`
        : '';

    // Badge relance si nécessaire
    const needsRelance = State.isRelanceNeeded(dossier);
    const relanceBadge = needsRelance ? UI.badgeRelance() : '';

    // Badge priorité haute uniquement si haute (les autres sont implicites)
    const prioBadge = dossier.priorite === 'haute'
        ? UI.badgePriorite('haute')
        : '';

    return `
        <div class="detail-hero">
            <span class="detail-category-badge">${cat.icon} ${esc(cat.label)}</span>
            <div class="detail-nom">${esc(dossier.nom)}</div>
            <div class="detail-montant">${montantPrincipal}</div>
            ${montantOrigine}
            <div class="detail-badges">
                ${UI.badgeStatut(dossier.statut)}
                ${prioBadge}
                ${relanceBadge}
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 4. RENDU — BANDEAU RELANCE (si concerné)
// ═══════════════════════════════════════════════════════════════

function renderRelanceBanner(dossier) {
    if (!State.isRelanceNeeded(dossier)) return '';

    const jours = State.getJoursRelance(dossier);
    const seuil = State.getSeuilRelance(dossier);

    let text;
    if (dossier.dateRelanceManuelle) {
        text = `Relance manuelle prévue le ${formatDate(dossier.dateRelanceManuelle)}`;
        if (jours >= 0) {
            text += ` — en retard de ${jours} jour${jours > 1 ? 's' : ''}`;
        } else {
            text += ` — dans ${Math.abs(jours)} jour${Math.abs(jours) > 1 ? 's' : ''}`;
        }
    } else {
        text = `Dossier créé il y a ${joursDepuis(dossier.date)} jours (seuil : ${seuil} j)`;
    }

    return `
        <div class="relance-info" style="margin-bottom:16px;">
            <span class="icon">🔔</span>
            <span>${esc(text)}</span>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 5. RENDU — ACTIONS RAPIDES (statut + note)
// ═══════════════════════════════════════════════════════════════

function renderQuickActions(dossier) {
    // ─── Boutons de statut ───────────────────────────────────
    const statusButtons = STATUTS.map(s => {
        const active = dossier.statut === s.id;
        return `
            <button type="button"
                    class="quick-status-btn ${active ? 'active' : ''} ${s.cls}"
                    data-quick-status="${escAttr(s.id)}"
                    ${active ? 'aria-current="true"' : ''}>
                ${esc(s.label)}
            </button>
        `;
    }).join('');

    // ─── Note rapide ─────────────────────────────────────────
    const noteInput = `
        <div class="quick-note">
            <input type="text" id="quickNoteInput"
                   placeholder="Ajouter une note rapide…"
                   autocomplete="off"
                   autocorrect="off"
                   maxlength="500">
            <button type="button" data-action="add-note" aria-label="Ajouter la note">↵</button>
        </div>
    `;

    return `
        <div class="detail-section">
            <div class="detail-section-title">Statut</div>
            <div class="quick-status-row">${statusButtons}</div>
            <div class="detail-section-title" style="margin-top:12px;">Note rapide</div>
            ${noteInput}
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 6. RENDU — INFORMATIONS GÉNÉRALES
// ═══════════════════════════════════════════════════════════════

function renderInfosGenerales(dossier) {
    const rows = [];

    rows.push(UI.detailRow('Date', formatDateLong(dossier.date)));
    rows.push(UI.detailRow('Ajouté le', formatDateLong(dossier.createdAt?.slice(0, 10))));

    if (dossier.priorite && dossier.priorite !== 'normale') {
        const prio = getPriorite(dossier.priorite);
        rows.push(UI.detailRow('Priorité',
            `<span class="badge-prio ${prio.cls}">${prio.icon} ${esc(prio.label)}</span>`,
            { html: true }));
    }

    if (dossier.dateRelanceManuelle) {
        rows.push(UI.detailRow('Relance prévue',
            formatDate(dossier.dateRelanceManuelle)));
    }

    if (dossier.contact) {
        rows.push(UI.detailRow('Contact', dossier.contact));
    }

    if (dossier.compagnie) {
        rows.push(UI.detailRow('Compagnie', dossier.compagnie));
    }

    const html = rows.filter(Boolean).join('');
    if (!html) return '';

    return `
        <div class="detail-section">
            <div class="detail-section-title">Informations générales</div>
            <div class="detail-card">
                ${html}
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 7. RENDU — INFORMATIONS SPÉCIFIQUES À LA CATÉGORIE
// ═══════════════════════════════════════════════════════════════

function renderInfosCategorie(dossier) {
    const rows = [];

    // ─── Boutique / Plateforme / Service / Fournisseur ──────
    if (dossier.boutique) {
        const label = dossier.categorie === 'logement'
            ? 'Plateforme'
            : dossier.categorie === 'transfert'
                ? 'Service'
                : dossier.categorie === 'autre'
                    ? 'Fournisseur'
                    : 'Boutique';
        rows.push(UI.detailRow(label, dossier.boutique));
    }

    // ─── Transporteur + lien de suivi ───────────────────────
    if (dossier.transporteur) {
        rows.push(UI.detailRow('Transporteur', dossier.transporteur));
    }

    if (dossier.suivi) {
        // Génère un lien cliquable si transporteur résolu
        const link = Carriers.resolveTrackingLink(
            dossier.transporteur,
            dossier.suivi
        );

        if (link.url) {
            const linkHtml = `
                <a href="${escAttr(link.url)}" target="_blank" rel="noopener">
                    ${esc(dossier.suivi)} ↗
                </a>
            `;
            rows.push(UI.detailRow('N° suivi', linkHtml, { html: true, mono: true }));
        } else {
            rows.push(UI.detailRow('N° suivi', dossier.suivi, { mono: true }));
        }
    }

    // ─── Réservation / Adresse ──────────────────────────────
    if (dossier.reservation) {
        rows.push(UI.detailRow('Réservation', dossier.reservation, { mono: true }));
    }

    if (dossier.adresse) {
        rows.push(UI.detailRow('Adresse', dossier.adresse));
    }

    // ─── Transaction / Référence ────────────────────────────
    if (dossier.transaction) {
        rows.push(UI.detailRow('Transaction', dossier.transaction, { mono: true }));
    }

    if (dossier.reference) {
        rows.push(UI.detailRow('Référence', dossier.reference, { mono: true }));
    }

    // ─── Pays ───────────────────────────────────────────────
    if (dossier.pays) {
        rows.push(UI.detailRow('Pays',
            `${getFlag(dossier.pays)} ${dossier.pays}`,
            { html: true }));
    }

    const html = rows.filter(Boolean).join('');
    if (!html) return '';

    const titre = {
        commande: 'Commande en ligne',
        logement: 'Logement',
        transfert: 'Transfert d\'argent',
        autre: 'Informations complémentaires'
    }[dossier.categorie] || 'Informations complémentaires';

    return `
        <div class="detail-section">
            <div class="detail-section-title">${esc(titre)}</div>
            <div class="detail-card">
                ${html}
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 8. RENDU — NOTES
// ═══════════════════════════════════════════════════════════════

function renderNotes(dossier) {
    if (!dossier.notes) return '';

    const lines = dossier.notes
        .split('\n')
        .filter(l => l.trim())
        .map(l => `<div style="margin-bottom:4px;">${esc(l)}</div>`)
        .join('');

    return `
        <div class="detail-section">
            <div class="detail-section-title">Notes</div>
            <div class="detail-card" style="padding:14px 16px;">
                <div style="font-size:0.85rem;color:#e5e7eb;line-height:1.5;">
                    ${lines}
                </div>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 9. RENDU — PHOTOS
// ═══════════════════════════════════════════════════════════════

function renderPhotos(dossier) {
    if (!Array.isArray(dossier.photos) || dossier.photos.length === 0) return '';

    const resume = Attachment.resumePhotos(dossier.photos);

    return `
        <div class="detail-section">
            <div class="detail-section-title">
                Photos <span class="attachment-counter" style="font-size:0.65rem;">${esc(resume)}</span>
            </div>
            ${Attachment.renderGalerieLecture(dossier.photos)}
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 10. RENDU — HISTORIQUE
// ═══════════════════════════════════════════════════════════════

function renderHistorique(dossier) {
    const resume = History.renderResume(dossier);
    const timeline = History.renderTimeline(dossier);

    return `
        <div class="detail-section">
            <div class="detail-section-title">
                Historique
                ${resume ? `<span class="attachment-counter" style="font-size:0.65rem;text-transform:none;letter-spacing:0;">${esc(resume)}</span>` : ''}
            </div>
            <div class="detail-card" style="padding:8px 16px;">
                ${timeline}
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 11. RENDU — ACTIONS BAS (Modifier / Supprimer)
// ═══════════════════════════════════════════════════════════════

function renderActions(dossier) {
    return `
        <div class="detail-actions">
            <button type="button" class="btn btn-secondary" data-action="edit">
                ✏️ Modifier
            </button>
            <button type="button" class="btn btn-danger" data-action="delete">
                🗑️ Supprimer
            </button>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 12. RENDU PRINCIPAL
// ═══════════════════════════════════════════════════════════════

function renderDetail(dossier) {
    const overlay = document.getElementById('detailOverlay');
    if (!overlay) return;

    overlay.innerHTML = `
        ${renderHeader(dossier)}
        <div class="overlay-body">
            ${renderHero(dossier)}
            ${renderRelanceBanner(dossier)}
            ${renderQuickActions(dossier)}
            ${renderInfosGenerales(dossier)}
            ${renderInfosCategorie(dossier)}
            ${renderNotes(dossier)}
            ${renderPhotos(dossier)}
            ${renderHistorique(dossier)}
            ${renderActions(dossier)}
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 13. ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════════

function attachEvents() {
    if (_eventsAttached) return;
    const overlay = document.getElementById('detailOverlay');
    if (!overlay) return;

    overlay.addEventListener('click', handleClick);
    overlay.addEventListener('keydown', handleKeyDown);
    _eventsAttached = true;
}

function handleClick(e) {
    // ─── 1. Boutons d'action ─────────────────────────────────
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
        const action = actionBtn.dataset.action;
        switch (action) {
            case 'close':
                closeDetail();
                return;
            case 'edit':
                handleEdit();
                return;
            case 'delete':
                handleDelete();
                return;
            case 'add-note':
                handleAddNote();
                return;
        }
    }

    // ─── 2. Changement de statut rapide ──────────────────────
    const quickStatus = e.target.closest('[data-quick-status]');
    if (quickStatus) {
        const newStatut = quickStatus.dataset.quickStatus;
        handleQuickStatus(newStatut);
        return;
    }

    // ─── 3. Clic sur une photo ───────────────────────────────
    const photoItem = e.target.closest('.attachment-item[data-photo-idx]');
    if (photoItem) {
        const idx = Number(photoItem.dataset.photoIdx);
        const dossier = State.getDossier(_currentId);
        if (dossier && dossier.photos && dossier.photos[idx]) {
            Attachment.ouvrirPhotoPleinEcran(dossier.photos[idx].dataUrl);
        }
        return;
    }
}

function handleKeyDown(e) {
    if (e.key === 'Enter' && e.target.id === 'quickNoteInput') {
        e.preventDefault();
        handleAddNote();
    }
}

// ═══════════════════════════════════════════════════════════════
// 14. ACTIONS
// ═══════════════════════════════════════════════════════════════

async function handleQuickStatus(newStatut) {
    const dossier = State.getDossier(_currentId);
    if (!dossier) return;

    if (dossier.statut === newStatut) return;

    try {
        await State.changeStatut(_currentId, newStatut);
        UI.haptic(10);
        UI.toastSuccess(`Statut : ${State.getStatutLabel(newStatut)}`);

        // Re-render le détail avec les nouvelles données
        const updated = State.getDossier(_currentId);
        if (updated) renderDetail(updated);
    } catch (err) {
        UI.toastError('Erreur changement de statut');
        console.error(err);
    }
}

async function handleAddNote() {
    const input = document.getElementById('quickNoteInput');
    if (!input) return;

    const note = input.value.trim();
    if (!note) return;

    try {
        await State.addNoteRapide(_currentId, note);
        UI.haptic(8);
        UI.toastSuccess('Note ajoutée');

        // Re-render
        const updated = State.getDossier(_currentId);
        if (updated) renderDetail(updated);
    } catch (err) {
        UI.toastError('Erreur ajout note');
        console.error(err);
    }
}

async function handleEdit() {
    const id = _currentId;
    if (!id) return;

    try {
        const mod = await import('./form.js');
        if (typeof mod.openForm === 'function') {
            // Ferme le détail puis ouvre le formulaire
            closeDetail();
            mod.openForm(id);
        }
    } catch {
        UI.toast('Formulaire à venir', 'default');
    }
}

async function handleDelete() {
    const dossier = State.getDossier(_currentId);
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
        await State.deleteDossier(_currentId);
        UI.toastSuccess('Dossier supprimé');
        closeDetail();
    } catch (err) {
        UI.toastError('Erreur suppression');
        console.error(err);
    }
}

// ═══════════════════════════════════════════════════════════════
// 15. OUVERTURE / FERMETURE
// ═══════════════════════════════════════════════════════════════

/**
 * Ouvre la vue détail d'un dossier.
 * Point d'entrée public utilisé par dossiers.js, relances.js, router.js.
 */
export function openDetail(id) {
    if (!id) return;

    const dossier = State.getDossier(id);
    if (!dossier) {
        UI.toastError('Dossier introuvable');
        return;
    }

    _currentId = id;

    renderDetail(dossier);
    UI.openOverlay('detailOverlay');
    attachEvents();

    // Focus sur rien de particulier — l'utilisateur peut scroller
    console.log('[detail] Ouvert:', id);
}

/**
 * Ferme la vue détail.
 */
export function closeDetail() {
    UI.closeOverlay('detailOverlay');
    _currentId = null;
}

/**
 * Retourne l'id du dossier actuellement affiché (ou null).
 */
export function getCurrentDetailId() {
    return _currentId;
}

// ═══════════════════════════════════════════════════════════════
// 16. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    openDetail,
    closeDetail,
    getCurrentDetailId
};