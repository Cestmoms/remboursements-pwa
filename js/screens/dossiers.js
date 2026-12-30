/* ═══════════════════════════════════════════════════════════════
   DOSSIERS.JS — Onglet Dossiers (écran principal)
   Recherche, filtres, tris, liste de cartes, import direct
   ═══════════════════════════════════════════════════════════════ */

import * as State from '../state.js';
import * as UI from '../ui.js';
import * as Storage from '../storage.js';
import { STATUTS, PRIORITES } from '../config.js';
import { esc, escAttr, debounce, lireFichierTexte } from '../utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. CONFIGURATION
// ═══════════════════════════════════════════════════════════════

const SORT_OPTIONS = [
    { id: 'date',     label: 'Date',     icon: '📅' },
    { id: 'montant',  label: 'Montant',  icon: '💶' },
    { id: 'priorite', label: 'Priorité', icon: '🎯' },
    { id: 'urgence',  label: 'Urgence',  icon: '🔥' }
];

const STATUS_CYCLE = ['en_attente', 'en_cours', 'termine', 'refuse'];

// ═══════════════════════════════════════════════════════════════
// 2. ÉTAT INTERNE
// ═══════════════════════════════════════════════════════════════

let _eventsAttached = false;

// ═══════════════════════════════════════════════════════════════
// 3. GÉNÉRATION HTML
// ═══════════════════════════════════════════════════════════════

function renderHeader(count, total) {
    const subtitle = total === 0
        ? 'Aucun dossier'
        : count === total
            ? `${total} dossier${total > 1 ? 's' : ''}`
            : `${count} sur ${total}`;

    return `
        <div class="screen-header">
            <h1>Dossiers</h1>
            <div class="screen-subtitle">${subtitle}</div>
        </div>
    `;
}

function renderToolbar(all, filters, sort, search) {
    // ─── Compteurs ───────────────────────────────────────────
    const counts = State.countByStatut(all);
    const catCounts = State.countByCategorie(all);
    const prioCounts = State.countByPriorite(all);

    // ─── Chips statut ────────────────────────────────────────
    const statutChips = STATUTS.map(s => {
        const active = filters.statut === s.id;
        return `
            <button type="button" class="chip ${active ? 'active' : ''}"
                    data-chip-statut="${escAttr(s.id)}">
                ${esc(s.label)}
                <span class="count">${counts[s.id] || 0}</span>
            </button>
        `;
    }).join('');

    // ─── Chips catégorie ─────────────────────────────────────
    const allCats = State.getAllCategories();
    const categorieChips = allCats.map(c => {
        const active = filters.categorie === c.id;
        return `
            <button type="button" class="chip ${active ? 'active' : ''}"
                    data-chip-categorie="${escAttr(c.id)}">
                ${c.icon} ${esc(c.label)}
                <span class="count">${catCounts[c.id] || 0}</span>
            </button>
        `;
    }).join('');

    // ─── Chips priorité ──────────────────────────────────────
    const prioriteChips = PRIORITES.map(p => {
        const active = filters.priorite === p.id;
        return `
            <button type="button" class="chip prio-${p.cls} ${active ? 'active' : ''}"
                    data-chip-priorite="${escAttr(p.id)}">
                ${p.icon} ${esc(p.label)}
                <span class="count">${prioCounts[p.id] || 0}</span>
            </button>
        `;
    }).join('');

    // ─── Boutons de tri ──────────────────────────────────────
    const sortBtns = SORT_OPTIONS.map(opt => {
        const active = sort.by === opt.id;
        const arrow = active ? (sort.dir === 'asc' ? '↑' : '↓') : '';
        return `
            <button type="button" class="sort-btn ${active ? 'active' : ''}"
                    data-sort="${escAttr(opt.id)}">
                ${opt.icon} ${esc(opt.label)}
                <span class="arrow">${arrow}</span>
            </button>
        `;
    }).join('');

    // ─── Bouton clear recherche ──────────────────────────────
    const clearSearchBtn = search
        ? `<button type="button" class="search-clear" data-action="clear-search" aria-label="Effacer">✕</button>`
        : '';

    return `
        <div class="screen-toolbar">
            <div class="search-bar">
                <span class="search-icon">🔍</span>
                <input type="text" id="searchInput"
                       placeholder="Rechercher : nom, boutique, suivi, montant…"
                       value="${escAttr(search)}"
                       autocomplete="off"
                       autocorrect="off"
                       autocapitalize="off"
                       spellcheck="false">
                ${clearSearchBtn}
            </div>

            <div class="sort-row">
                <span class="sort-label">Trier</span>
                ${sortBtns}
            </div>

            <div class="chips-scroll" style="margin-top:6px;">
                <button type="button" class="chip ${!filters.statut ? 'active' : ''}"
                        data-chip-statut="all">
                    Tous <span class="count">${all.length}</span>
                </button>
                ${statutChips}
            </div>

            <div class="chips-scroll" style="margin-top:4px;">
                <button type="button" class="chip ${!filters.categorie ? 'active' : ''}"
                        data-chip-categorie="all">
                    Toutes catégories
                </button>
                ${categorieChips}
            </div>

            <div class="chips-scroll" style="margin-top:4px;">
                <button type="button" class="chip ${!filters.priorite ? 'active' : ''}"
                        data-chip-priorite="all">
                    Toutes priorités
                </button>
                ${prioriteChips}
            </div>
        </div>
    `;
}

function renderBody(all, filtered, filters, search) {
    // ─── Aucun dossier du tout ───────────────────────────────
    if (all.length === 0) {
        return `
            <div class="screen-body" id="dossiersBody">
                ${UI.emptyState({
                    icon: '📭',
                    title: 'Aucun dossier',
                    text: 'Importez vos dossiers depuis votre ancien dashboard, ou ajoutez-en un manuellement.',
                    actionLabel: '📥 Importer un JSON'
                })}
                <div style="text-align:center;margin-top:12px;">
                    <button type="button" class="btn btn-secondary btn-sm" data-action="add">
                        ➕ Ajouter manuellement
                    </button>
                </div>
            </div>
        `;
    }

    // ─── Dossiers mais aucun résultat (filtres) ──────────────
    if (filtered.length === 0) {
        return `
            <div class="screen-body" id="dossiersBody">
                ${UI.emptyState({
                    icon: '🔍',
                    title: 'Aucun résultat',
                    text: 'Aucun dossier ne correspond à votre recherche ou à vos filtres.',
                    actionLabel: 'Effacer les filtres'
                })}
            </div>
        `;
    }

    // ─── Liste de cartes ─────────────────────────────────────
    return `
        <div class="screen-body" id="dossiersBody">
            <div class="card-list" id="dossiersList">
                ${renderCardsHtml(filtered)}
            </div>
        </div>
    `;
}

function renderCardsHtml(list) {
    return list.map(d => {
        const cat = State.getCategorie(d.categorie);
        const needsRelance = State.isRelanceNeeded(d);
        return UI.renderCarte(d, {
            categorieLabel: cat.label,
            categorieCls: cat.cls,
            showRelance: needsRelance,
            joursRelance: needsRelance ? State.getJoursRelance(d) : null
        });
    }).join('');
}

// ═══════════════════════════════════════════════════════════════
// 4. RENDU PRINCIPAL
// ═══════════════════════════════════════════════════════════════

export function renderDossiers() {
    const screen = document.getElementById('screen-dossiers');
    if (!screen) return;

    const all = State.getDossiers();
    const filtered = State.getFilteredDossiers();
    const filters = State.getFilters();
    const sort = State.getSort();
    const search = State.getSearch();

    screen.innerHTML = `
        ${renderHeader(filtered.length, all.length)}
        ${renderToolbar(all, filters, sort, search)}
        ${renderBody(all, filtered, filters, search)}
    `;

    attachEvents();
}

/**
 * Re-rend uniquement la liste des cartes (rapide, garde le focus).
 */
function renderCardsList() {
    const listEl = document.getElementById('dossiersList');
    if (!listEl) {
        // La liste n'existe pas (ex. on est dans l'état vide) → re-render complet
        renderDossiers();
        return;
    }

    const filtered = State.getFilteredDossiers();
    listEl.innerHTML = renderCardsHtml(filtered);
}

// ═══════════════════════════════════════════════════════════════
// 5. MISE À JOUR DES ÉTATS ACTIFS (sans re-render)
// ═══════════════════════════════════════════════════════════════

function updateChipStates() {
    const screen = document.getElementById('screen-dossiers');
    if (!screen) return;

    const filters = State.getFilters();

    screen.querySelectorAll('[data-chip-statut]').forEach(chip => {
        const val = chip.dataset.chipStatut;
        const active = (val === 'all' && !filters.statut) || val === filters.statut;
        chip.classList.toggle('active', active);
    });

    screen.querySelectorAll('[data-chip-categorie]').forEach(chip => {
        const val = chip.dataset.chipCategorie;
        const active = (val === 'all' && !filters.categorie) || val === filters.categorie;
        chip.classList.toggle('active', active);
    });

    screen.querySelectorAll('[data-chip-priorite]').forEach(chip => {
        const val = chip.dataset.chipPriorite;
        const active = (val === 'all' && !filters.priorite) || val === filters.priorite;
        chip.classList.toggle('active', active);
    });
}

function updateSortStates() {
    const screen = document.getElementById('screen-dossiers');
    if (!screen) return;

    const sort = State.getSort();

    screen.querySelectorAll('[data-sort]').forEach(btn => {
        const isActive = btn.dataset.sort === sort.by;
        btn.classList.toggle('active', isActive);

        const arrowEl = btn.querySelector('.arrow');
        if (arrowEl) {
            arrowEl.textContent = isActive ? (sort.dir === 'asc' ? '↑' : '↓') : '';
        }
    });
}

function updateSearchClearButton() {
    const searchBar = document.querySelector('#screen-dossiers .search-bar');
    if (!searchBar) return;

    const value = State.getSearch();
    const existing = searchBar.querySelector('.search-clear');

    if (value && !existing) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'search-clear';
        btn.dataset.action = 'clear-search';
        btn.setAttribute('aria-label', 'Effacer');
        btn.textContent = '✕';
        searchBar.appendChild(btn);
    } else if (!value && existing) {
        existing.remove();
    }
}

// ═══════════════════════════════════════════════════════════════
// 6. GESTION DES ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════════

function attachEvents() {
    if (_eventsAttached) return;
    const screen = document.getElementById('screen-dossiers');
    if (!screen) return;

    screen.addEventListener('click', handleClick);
    screen.addEventListener('input', handleInput);

    _eventsAttached = true;
}

function handleClick(e) {
    // ─── 1. Boutons d'action (priorité haute) ────────────────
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
            case 'add':
                handleAdd();
                return;
            case 'clear-search':
                handleClearSearch();
                return;
            case 'import':
                handleImport();
                return;
        }
    }

    // ─── 2. Chips de filtre ──────────────────────────────────
    const statutChip = e.target.closest('[data-chip-statut]');
    if (statutChip) {
        const val = statutChip.dataset.chipStatut;
        State.setFilterStatut(val === 'all' ? null : val);
        updateChipStates();
        renderCardsList();
        return;
    }

    const catChip = e.target.closest('[data-chip-categorie]');
    if (catChip) {
        const val = catChip.dataset.chipCategorie;
        State.setFilterCategorie(val === 'all' ? null : val);
        updateChipStates();
        renderCardsList();
        return;
    }

    const prioChip = e.target.closest('[data-chip-priorite]');
    if (prioChip) {
        const val = prioChip.dataset.chipPriorite;
        State.setFilterPriorite(val === 'all' ? null : val);
        updateChipStates();
        renderCardsList();
        return;
    }

    // ─── 3. Boutons de tri ───────────────────────────────────
    const sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) {
        const by = sortBtn.dataset.sort;
        const current = State.getSort();
        const newDir = current.by === by
            ? (current.dir === 'asc' ? 'desc' : 'asc')
            : (by === 'date' || by === 'montant' ? 'desc' : 'desc');
        State.setSort(by, newDir);
        updateSortStates();
        renderCardsList();
        return;
    }

    // ─── 4. Clic sur une carte → ouvrir détail ───────────────
    const card = e.target.closest('.card');
    if (card && card.dataset.id) {
        handleOpenDetail(card.dataset.id);
        return;
    }

    // ─── 5. Clic sur le bouton d'empty state (action générique)
    const emptyAction = e.target.closest('[data-empty-action]');
    if (emptyAction) {
        handleEmptyAction();
        return;
    }
}

const debouncedSearch = debounce((value) => {
    State.setSearch(value);
    updateSearchClearButton();
    renderCardsList();
}, 150);

function handleInput(e) {
    if (e.target.id === 'searchInput') {
        debouncedSearch(e.target.value);
    }
}

// ═══════════════════════════════════════════════════════════════
// 7. ACTIONS
// ═══════════════════════════════════════════════════════════════

async function handleChangeStatus(id) {
    const dossier = State.getDossier(id);
    if (!dossier) return;

    const idx = STATUS_CYCLE.indexOf(dossier.statut);
    const nextStatut = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];

    try {
        await State.changeStatut(id, nextStatut);
        UI.haptic(8);
        UI.toastSuccess(`Statut : ${State.getStatutLabel(nextStatut)}`);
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

async function handleAdd() {
    try {
        const mod = await import('./form.js');
        if (typeof mod.openForm === 'function') {
            mod.openForm(null);
        }
    } catch {
        UI.toast('Formulaire à venir', 'default');
    }
}

function handleClearSearch() {
    State.setSearch('');
    const input = document.getElementById('searchInput');
    if (input) {
        input.value = '';
        input.focus();
    }
    updateSearchClearButton();
    renderCardsList();
}

async function handleImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';

    input.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            UI.toast('Lecture du fichier…', 'default', 1200);
            const text = await lireFichierTexte(file);
            const data = JSON.parse(text);

            const result = await State.importDossiers(data, { mode: 'merge' });

            Storage.setOnboardingDone();

            if (result.imported > 0) {
                const parts = [`${result.imported} dossier(s) importé(s)`];
                if (result.added) parts.push(`${result.added} ajouté(s)`);
                if (result.updated) parts.push(`${result.updated} mis à jour`);
                UI.toastSuccess(parts.join(' · '));
            } else {
                UI.toast('Aucun dossier dans le fichier', 'default');
            }
        } catch (err) {
            console.error('[dossiers] Erreur import:', err);
            UI.toastError('Fichier invalide ou corrompu');
        }
    };

    input.click();
}

function handleEmptyAction() {
    // Le bouton d'empty state actif : "Importer un JSON" ou "Effacer les filtres"
    const all = State.getDossiers();
    if (all.length === 0) {
        handleImport();
    } else {
        State.resetFilters();
        State.setSearch('');
        renderDossiers();
    }
}

// ═══════════════════════════════════════════════════════════════
// 8. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    renderDossiers
};