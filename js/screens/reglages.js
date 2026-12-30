/* ═══════════════════════════════════════════════════════════════
   REGLAGES.JS — Onglet Réglages
   PIN, seuils, sauvegarde, catégories custom, reset
   ═══════════════════════════════════════════════════════════════ */

import * as State from '../state.js';
import * as UI from '../ui.js';
import * as PIN from '../pin.js';
import * as Storage from '../storage.js';
import * as Router from '../router.js';
import { APP_VERSION, APP_BUILD_DATE } from '../config.js';
import { esc, escAttr, lireFichierTexte } from '../utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. ÉTAT INTERNE
// ═══════════════════════════════════════════════════════════════

let _eventsAttached = false;

// ═══════════════════════════════════════════════════════════════
// 2. HELPERS — MODALE DE SAISIE (PIN ou texte)
// ═══════════════════════════════════════════════════════════════

/**
 * Affiche une modale de saisie générique.
 * Retourne une Promise<string|null> (null = annulé).
 * 
 * @param {object} options
 * @param {string} options.title — titre
 * @param {string} [options.subtitle] — sous-titre
 * @param {string} [options.placeholder]
 * @param {string} [options.value] — valeur initiale
 * @param {number} [options.maxLength]
 * @param {string} [options.inputMode] — 'text' | 'numeric'
 * @param {string} [options.filter] — 'digits' | null
 * @param {string} [options.confirmLabel]
 * @param {string} [options.type] — 'text' | 'password'
 */
function promptInput({
    title,
    subtitle = '',
    placeholder = '',
    value = '',
    maxLength = 50,
    inputMode = 'text',
    filter = null,
    confirmLabel = 'Valider',
    type = 'text'
} = {}) {
    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.className = 'overlay';
        overlay.style.zIndex = '400';

        const isPin = filter === 'digits';
        const inputStyle = isPin
            ? 'font-size:1.75rem; text-align:center; letter-spacing:0.6rem; font-family:var(--font-mono); font-weight:600; padding:16px;'
            : '';

        overlay.innerHTML = `
            <div class="overlay-header">
                <button type="button" class="overlay-close" data-action="cancel">
                    ← Annuler
                </button>
                <h2>${esc(title)}</h2>
                <button type="button" class="overlay-action" data-action="ok">
                    ${esc(confirmLabel)}
                </button>
            </div>
            <div class="overlay-body">
                <div class="form-section">
                    <div class="form-group">
                        <label>${isPin ? 'Code PIN' : 'Valeur'}</label>
                        <input type="${type}"
                               id="promptInput"
                               value="${escAttr(value)}"
                               placeholder="${escAttr(placeholder)}"
                               maxlength="${maxLength}"
                               inputmode="${inputMode}"
                               autocomplete="off"
                               autocorrect="off"
                               autocapitalize="off"
                               spellcheck="false"
                               style="${inputStyle}">
                        ${subtitle ? `<div class="form-hint">${esc(subtitle)}</div>` : ''}
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);
        document.body.style.overflow = 'hidden';

        const input = overlay.querySelector('#promptInput');
        const okBtn = overlay.querySelector('[data-action="ok"]');

        // Filtrage éventuel (chiffres uniquement)
        if (filter === 'digits') {
            input.addEventListener('input', () => {
                input.value = input.value.replace(/\D/g, '').slice(0, maxLength);
                okBtn.disabled = input.value.length !== maxLength;
            });
        }

        okBtn.disabled = isPin ? (input.value.length !== maxLength) : false;

        // Focus auto
        setTimeout(() => {
            input.focus();
            if (input.select) input.select();
        }, 250);

        // Entrée pour valider
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (!okBtn.disabled) doOk();
            }
        });

        overlay.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;
            if (btn.dataset.action === 'cancel') doCancel();
            else if (btn.dataset.action === 'ok') doOk();
        });

        function doOk() {
            const val = input.value.trim();
            if (isPin && val.length !== maxLength) {
                UI.toastError(`${maxLength} chiffres requis`);
                return;
            }
            if (!isPin && !val) {
                UI.toastError('Valeur vide');
                return;
            }
            close(val);
        }

        function doCancel() {
            close(null);
        }

        function close(result) {
            overlay.remove();
            document.body.style.overflow = '';
            resolve(result);
        }
    });
}

/**
 * Raccourci pour demander un PIN (4 chiffres).
 */
function promptPin(options = {}) {
    return promptInput({
        ...options,
        maxLength: 4,
        inputMode: 'numeric',
        filter: 'digits',
        placeholder: '••••',
        type: 'text'
    });
}

/**
 * Raccourci pour demander du texte.
 */
function promptText(options = {}) {
    return promptInput({
        ...options,
        maxLength: options.maxLength || 50,
        inputMode: 'text',
        filter: null
    });
}

// ═══════════════════════════════════════════════════════════════
// 3. HELPERS — FORMATAGE DATE SAUVEGARDE
// ═══════════════════════════════════════════════════════════════

function getLastSaveInfo() {
    const lastSave = Storage.getLastSaveDate();
    if (!lastSave) {
        return { hasSave: false, daysAgo: null, dateStr: 'Jamais', needsBackup: false };
    }

    try {
        const d = new Date(lastSave);
        if (isNaN(d.getTime())) {
            return { hasSave: false, daysAgo: null, dateStr: '—', needsBackup: false };
        }

        const days = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
        const dateStr = d.toLocaleDateString('fr-FR', {
            day: 'numeric', month: 'long', year: 'numeric'
        });

        let display;
        if (days === 0) display = `Aujourd'hui (${dateStr})`;
        else if (days === 1) display = `Hier (${dateStr})`;
        else if (days < 30) display = `Il y a ${days} jours (${dateStr})`;
        else display = dateStr;

        const rappelJours = State.getSettings().rappelSauvegardeJours ?? 7;
        const needsBackup = rappelJours > 0 && days >= rappelJours;

        return {
            hasSave: true,
            daysAgo: days,
            dateStr: display,
            needsBackup
        };
    } catch {
        return { hasSave: false, daysAgo: null, dateStr: '—', needsBackup: false };
    }
}

// ═══════════════════════════════════════════════════════════════
// 4. GÉNÉRATION HTML
// ═══════════════════════════════════════════════════════════════

function renderHeader() {
    return `
        <div class="screen-header">
            <h1>Réglages</h1>
            <div class="screen-subtitle">Sécurité, relances, sauvegarde</div>
        </div>
    `;
}

function renderSectionSecurite(settings) {
    const pinEnabled = PIN.isEnabled();
    const delaiVerrouillage = settings.delaiVerrouillageMinutes ?? 2;

    const changePinRow = pinEnabled ? `
        <div class="settings-row" data-action="change-pin">
            <div class="row-icon purple">🔑</div>
            <div class="row-content">
                <div class="row-title">Modifier le PIN</div>
                <div class="row-subtitle">Changer votre code à 4 chiffres</div>
            </div>
            <span class="row-chevron">›</span>
        </div>
    ` : '';

    return `
        <div class="settings-section">
            <div class="settings-section-title">Sécurité</div>
            <div class="settings-card">
                <div class="settings-row" data-action="toggle-pin">
                    <div class="row-icon ${pinEnabled ? 'green' : 'blue'}">🔒</div>
                    <div class="row-content">
                        <div class="row-title">Code PIN</div>
                        <div class="row-subtitle">
                            ${pinEnabled ? 'Activé — demandé à l\'ouverture' : 'Désactivé — app accessible sans code'}
                        </div>
                    </div>
                    <div class="toggle ${pinEnabled ? 'active' : ''}"></div>
                </div>

                ${changePinRow}

                <div class="settings-row" style="cursor: default;">
                    <div class="row-icon amber">⏱️</div>
                    <div class="row-content">
                        <div class="row-title">Verrouillage auto</div>
                        <div class="row-subtitle">Après X minutes en arrière-plan</div>
                    </div>
                    <input type="number"
                           data-setting-input="delaiVerrouillageMinutes"
                           value="${delaiVerrouillage}"
                           min="0" max="60" step="1"
                           inputmode="numeric"
                           style="width:56px; padding:6px 8px; border-radius:8px;
                                  border:1px solid var(--border); background:var(--surface-2);
                                  color:#fff; font-size:16px; text-align:center; outline:none;">
                    <span style="font-size:0.75rem; color:var(--text-muted);">min</span>
                </div>
            </div>
        </div>
    `;
}

function renderSectionRelances(settings) {
    const seuilNormal = settings.seuilRelanceJours ?? 30;
    const seuilHaute = settings.seuilRelanceHauteJours ?? 7;

    return `
        <div class="settings-section">
            <div class="settings-section-title">Relances</div>
            <div class="settings-card">
                <div class="settings-row" style="cursor: default;">
                    <div class="row-icon blue">🔔</div>
                    <div class="row-content">
                        <div class="row-title">Seuil normal</div>
                        <div class="row-subtitle">Priorité normale ou basse</div>
                    </div>
                    <input type="number"
                           data-setting-input="seuilRelanceJours"
                           value="${seuilNormal}"
                           min="1" max="365" step="1"
                           inputmode="numeric"
                           style="width:56px; padding:6px 8px; border-radius:8px;
                                  border:1px solid var(--border); background:var(--surface-2);
                                  color:#fff; font-size:16px; text-align:center; outline:none;">
                    <span style="font-size:0.75rem; color:var(--text-muted);">j</span>
                </div>

                <div class="settings-row" style="cursor: default;">
                    <div class="row-icon red">🔴</div>
                    <div class="row-content">
                        <div class="row-title">Seuil priorité haute</div>
                        <div class="row-subtitle">Dossiers urgents (seuil plus court)</div>
                    </div>
                    <input type="number"
                           data-setting-input="seuilRelanceHauteJours"
                           value="${seuilHaute}"
                           min="1" max="365" step="1"
                           inputmode="numeric"
                           style="width:56px; padding:6px 8px; border-radius:8px;
                                  border:1px solid var(--border); background:var(--surface-2);
                                  color:#fff; font-size:16px; text-align:center; outline:none;">
                    <span style="font-size:0.75rem; color:var(--text-muted);">j</span>
                </div>
            </div>
        </div>
    `;
}

function renderSectionSauvegarde(settings) {
    const lastSave = getLastSaveInfo();
    const rappelJours = settings.rappelSauvegardeJours ?? 7;

    const backupBanner = lastSave.needsBackup
        ? `<div class="relance-info" style="margin:8px 0 0 0; background:rgba(245,158,11,0.08); border-color:rgba(245,158,11,0.2);">
              <span class="icon">💾</span>
              <span>Dernière sauvegarde il y a ${lastSave.daysAgo} jours. Pensez à exporter vos données.</span>
           </div>`
        : '';

    return `
        <div class="settings-section">
            <div class="settings-section-title">Sauvegarde</div>
            <div class="settings-card">
                <div class="settings-row" data-action="export-json">
                    <div class="row-icon green">📥</div>
                    <div class="row-content">
                        <div class="row-title">Exporter en JSON</div>
                        <div class="row-subtitle">Dernière : ${esc(lastSave.dateStr)}</div>
                    </div>
                    <span class="row-chevron">›</span>
                </div>

                <div class="settings-row" data-action="import-json">
                    <div class="row-icon blue">📤</div>
                    <div class="row-content">
                        <div class="row-title">Importer un JSON</div>
                        <div class="row-subtitle">Fusionner avec les dossiers existants</div>
                    </div>
                    <span class="row-chevron">›</span>
                </div>

                <div class="settings-row" style="cursor: default;">
                    <div class="row-icon purple">⏰</div>
                    <div class="row-content">
                        <div class="row-title">Rappel sauvegarde</div>
                        <div class="row-subtitle">0 = désactivé</div>
                    </div>
                    <input type="number"
                           data-setting-input="rappelSauvegardeJours"
                           value="${rappelJours}"
                           min="0" max="365" step="1"
                           inputmode="numeric"
                           style="width:56px; padding:6px 8px; border-radius:8px;
                                  border:1px solid var(--border); background:var(--surface-2);
                                  color:#fff; font-size:16px; text-align:center; outline:none;">
                    <span style="font-size:0.75rem; color:var(--text-muted);">j</span>
                </div>
            </div>
            ${backupBanner}
        </div>
    `;
}

function renderSectionCategories(settings) {
    const custom = settings.categoriesCustom || [];

    let rows;
    if (custom.length === 0) {
        rows = `
            <div class="settings-row" style="cursor: default;">
                <div class="row-icon">📂</div>
                <div class="row-content">
                    <div class="row-title" style="color:var(--text-muted);">Aucune catégorie personnalisée</div>
                    <div class="row-subtitle">Les 4 catégories par défaut sont toujours disponibles</div>
                </div>
            </div>
        `;
    } else {
        rows = custom.map(c => `
            <div class="settings-row" style="cursor: default;">
                <div class="row-icon" style="background:var(--surface-3);">${esc(c.icon || '📋')}</div>
                <div class="row-content">
                    <div class="row-title">${esc(c.label)}</div>
                    <div class="row-subtitle">Catégorie personnalisée</div>
                </div>
                <button type="button"
                        class="card-action-btn delete"
                        data-action="remove-category"
                        data-id="${escAttr(c.id)}"
                        data-label="${escAttr(c.label)}"
                        style="width:32px; height:32px;">
                    🗑️
                </button>
            </div>
        `).join('');
    }

    return `
        <div class="settings-section">
            <div class="settings-section-title">Catégories personnalisées</div>
            <div class="settings-card">
                ${rows}
                <div class="settings-row" data-action="add-category">
                    <div class="row-icon blue">➕</div>
                    <div class="row-content">
                        <div class="row-title">Ajouter une catégorie</div>
                        <div class="row-subtitle">Pour classer vos dossiers autrement</div>
                    </div>
                    <span class="row-chevron">›</span>
                </div>
            </div>
        </div>
    `;
}

function renderSectionAPropos() {
    return `
        <div class="settings-section">
            <div class="settings-section-title">À propos</div>
            <div class="settings-card">
                <div class="settings-row" style="cursor: default;">
                    <div class="row-icon blue">💸</div>
                    <div class="row-content">
                        <div class="row-title">Remboursements</div>
                        <div class="row-subtitle">Version ${esc(APP_VERSION)} · ${esc(APP_BUILD_DATE)}</div>
                    </div>
                </div>
                <div class="settings-row" style="cursor: default;">
                    <div class="row-icon">📱</div>
                    <div class="row-content">
                        <div class="row-title">PWA · Hors-ligne</div>
                        <div class="row-subtitle">Données stockées localement sur cet appareil</div>
                    </div>
                </div>
                <div class="settings-row" style="cursor: default;">
                    <div class="row-icon">📊</div>
                    <div class="row-content">
                        <div class="row-title">${State.getCount()} dossier${State.getCount() > 1 ? 's' : ''}</div>
                        <div class="row-subtitle">Stockés en local (IndexedDB)</div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function renderSectionDanger() {
    return `
        <div class="settings-section">
            <div class="settings-section-title">Zone de danger</div>
            <div class="settings-card">
                <div class="settings-row" data-action="reset-dossiers">
                    <div class="row-icon amber">🧹</div>
                    <div class="row-content">
                        <div class="row-title" style="color:var(--amber);">Effacer les dossiers</div>
                        <div class="row-subtitle">Garde les réglages et le PIN</div>
                    </div>
                    <span class="row-chevron">›</span>
                </div>

                <div class="settings-row danger" data-action="reset-all">
                    <div class="row-icon red">⚠️</div>
                    <div class="row-content">
                        <div class="row-title">Tout réinitialiser</div>
                        <div class="row-subtitle">Efface dossiers + réglages + PIN</div>
                    </div>
                    <span class="row-chevron">›</span>
                </div>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 5. RENDU PRINCIPAL
// ═══════════════════════════════════════════════════════════════

export function renderReglages() {
    const screen = document.getElementById('screen-reglages');
    if (!screen) return;

    const settings = State.getSettings();

    screen.innerHTML = `
        ${renderHeader()}
        <div class="screen-body">
            ${renderSectionSecurite(settings)}
            ${renderSectionRelances(settings)}
            ${renderSectionSauvegarde(settings)}
            ${renderSectionCategories(settings)}
            ${renderSectionAPropos()}
            ${renderSectionDanger()}
        </div>
    `;

    attachEvents();
}

// ═══════════════════════════════════════════════════════════════
// 6. ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════════

function attachEvents() {
    if (_eventsAttached) return;
    const screen = document.getElementById('screen-reglages');
    if (!screen) return;

    screen.addEventListener('click', handleClick);
    screen.addEventListener('change', handleChange);
    _eventsAttached = true;
}

function handleClick(e) {
    // ─── 1. Bouton "remove-category" (priorité : il est DANS un settings-row)
    const removeCatBtn = e.target.closest('[data-action="remove-category"]');
    if (removeCatBtn) {
        e.stopPropagation();
        handleRemoveCategory(removeCatBtn.dataset.id, removeCatBtn.dataset.label);
        return;
    }

    // ─── 2. Autres actions ───────────────────────────────────
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;

    const action = actionEl.dataset.action;

    switch (action) {
        case 'toggle-pin':
            handleTogglePin();
            return;
        case 'change-pin':
            handleChangePin();
            return;
        case 'export-json':
            handleExport();
            return;
        case 'import-json':
            handleImport();
            return;
        case 'add-category':
            handleAddCategory();
            return;
        case 'reset-dossiers':
            handleResetDossiers();
            return;
        case 'reset-all':
            handleResetAll();
            return;
    }
}

function handleChange(e) {
    // ─── Changement d'un input numérique (seuils, délais…) ──
    const input = e.target.closest('[data-setting-input]');
    if (!input) return;

    const key = input.dataset.settingInput;
    const rawValue = input.value.trim();
    const numValue = Number(rawValue);

    if (!isFinite(numValue) || numValue < 0) {
        UI.toastError('Valeur invalide');
        // Restaure la valeur actuelle
        input.value = State.getSettings()[key] ?? 0;
        return;
    }

    // Bornes min/max si définies sur l'input
    const min = input.min !== '' ? Number(input.min) : 0;
    const max = input.max !== '' ? Number(input.max) : 9999;
    const clamped = Math.min(Math.max(numValue, min), max);

    if (clamped !== numValue) {
        input.value = clamped;
    }

    // Save
    State.updateSetting(key, clamped);
    UI.toastSuccess('Réglage enregistré');

    // Le nombre de relances peut avoir changé (seuils)
    if (key === 'seuilRelanceJours' || key === 'seuilRelanceHauteJours') {
        Router.refreshRelancesBadge();
    }
}

// ═══════════════════════════════════════════════════════════════
// 7. HANDLERS — PIN
// ═══════════════════════════════════════════════════════════════

async function handleTogglePin() {
    if (PIN.isEnabled()) {
        // ─── Désactiver ──────────────────────────────────────
        const pin = await promptPin({
            title: 'Désactiver le PIN',
            subtitle: 'Entrez votre PIN actuel pour confirmer',
            confirmLabel: 'Désactiver'
        });
        if (!pin) return;

        try {
            PIN.disablePin(pin);
            UI.toastSuccess('PIN désactivé');
            renderReglages();
        } catch (err) {
            UI.toastError(err.message || 'PIN incorrect');
        }
    } else {
        // ─── Activer ─────────────────────────────────────────
        const pin1 = await promptPin({
            title: 'Activer le PIN',
            subtitle: 'Choisissez 4 chiffres',
            confirmLabel: 'Suivant'
        });
        if (!pin1) return;

        const pin2 = await promptPin({
            title: 'Confirmer le PIN',
            subtitle: 'Retapez les 4 chiffres',
            confirmLabel: 'Activer'
        });
        if (!pin2) return;

        if (pin1 !== pin2) {
            UI.toastError('Les PIN ne correspondent pas');
            return;
        }

        try {
            PIN.enablePin(pin1);
            UI.toastSuccess('PIN activé');
            renderReglages();
        } catch (err) {
            UI.toastError(err.message || 'Erreur activation');
        }
    }
}

async function handleChangePin() {
    const oldPin = await promptPin({
        title: 'PIN actuel',
        subtitle: 'Entrez votre PIN actuel',
        confirmLabel: 'Suivant'
    });
    if (!oldPin) return;

    const newPin1 = await promptPin({
        title: 'Nouveau PIN',
        subtitle: 'Choisissez 4 nouveaux chiffres',
        confirmLabel: 'Suivant'
    });
    if (!newPin1) return;

    const newPin2 = await promptPin({
        title: 'Confirmer',
        subtitle: 'Retapez le nouveau PIN',
        confirmLabel: 'Modifier'
    });
    if (!newPin2) return;

    if (newPin1 !== newPin2) {
        UI.toastError('Les PIN ne correspondent pas');
        return;
    }

    try {
        PIN.changePin(oldPin, newPin1);
        UI.toastSuccess('PIN modifié');
        renderReglages();
    } catch (err) {
        UI.toastError(err.message || 'Erreur modification');
    }
}

// ═══════════════════════════════════════════════════════════════
// 8. HANDLERS — SAUVEGARDE
// ═══════════════════════════════════════════════════════════════

async function handleExport() {
    try {
        UI.toast('Préparation…', 'default', 800);
        const { nomFichier, taille } = await State.exportDossiers();
        UI.toastSuccess(`${nomFichier} (${formatTaille(taille)})`);
        // Re-render pour mettre à jour la date de dernière sauvegarde
        setTimeout(() => renderReglages(), 500);
    } catch (err) {
        console.error('[reglages] Erreur export:', err);
        UI.toastError('Erreur export');
    }
}

async function handleImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';

    input.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Confirmation avant import
        const ok = await UI.confirm({
            icon: '📤',
            title: 'Importer ce fichier ?',
            text: `${file.name} · les doublons (même id) seront mis à jour, les nouveaux dossiers ajoutés.`,
            confirmLabel: 'Importer'
        });
        if (!ok) return;

        try {
            UI.toast('Lecture du fichier…', 'default', 1000);
            const text = await lireFichierTexte(file);
            const data = JSON.parse(text);

            const result = await State.importDossiers(data, { mode: 'merge' });

            const parts = [`${result.imported} dossier(s) importé(s)`];
            if (result.added) parts.push(`${result.added} ajouté(s)`);
            if (result.updated) parts.push(`${result.updated} mis à jour`);

            UI.toastSuccess(parts.join(' · '));
            renderReglages();
        } catch (err) {
            console.error('[reglages] Erreur import:', err);
            UI.toastError('Fichier invalide ou corrompu');
        }
    };

    input.click();
}

// ═══════════════════════════════════════════════════════════════
// 9. HANDLERS — CATÉGORIES
// ═══════════════════════════════════════════════════════════════

async function handleAddCategory() {
    const label = await promptText({
        title: 'Nouvelle catégorie',
        subtitle: 'Nommez la catégorie',
        placeholder: 'Ex. Assurance, Facture…',
        maxLength: 40,
        confirmLabel: 'Ajouter'
    });
    if (!label || !label.trim()) return;

    try {
        State.addCategorieCustom(label.trim(), '📋');
        UI.toastSuccess('Catégorie ajoutée');
        renderReglages();
    } catch (err) {
        console.error('[reglages] Erreur catégorie:', err);
        UI.toastError('Erreur ajout catégorie');
    }
}

async function handleRemoveCategory(id, label) {
    const ok = await UI.confirm({
        icon: '🗑️',
        title: 'Supprimer cette catégorie ?',
        text: `« ${label} » sera supprimée. Les dossiers associés passeront en « Autre ».`,
        confirmLabel: 'Supprimer',
        danger: true
    });
    if (!ok) return;

    try {
        const n = await State.removeCategorieCustom(id);
        const msg = n > 0
            ? `Catégorie supprimée (${n} dossier${n > 1 ? 's' : ''} reclassé${n > 1 ? 's' : ''})`
            : 'Catégorie supprimée';
        UI.toastSuccess(msg);
        renderReglages();
    } catch (err) {
        console.error('[reglages] Erreur suppression catégorie:', err);
        UI.toastError('Erreur suppression');
    }
}

// ═══════════════════════════════════════════════════════════════
// 10. HANDLERS — RESET
// ═══════════════════════════════════════════════════════════════

async function handleResetDossiers() {
    const count = State.getCount();
    const ok = await UI.confirm({
        icon: '🧹',
        title: 'Effacer tous les dossiers ?',
        text: `${count} dossier${count > 1 ? 's' : ''} ser${count > 1 ? 'ont' : 'a'} définitivement effacé${count > 1 ? 's' : ''}. Les réglages et le PIN sont conservés.`,
        confirmLabel: 'Effacer',
        danger: true
    });
    if (!ok) return;

    try {
        await State.resetDossiers();
        UI.toastSuccess('Dossiers effacés');
        renderReglages();
    } catch (err) {
        console.error('[reglages] Erreur reset dossiers:', err);
        UI.toastError('Erreur réinitialisation');
    }
}

async function handleResetAll() {
    const ok = await UI.confirm({
        icon: '⚠️',
        title: 'Tout réinitialiser ?',
        text: 'Dossiers, réglages, catégories personnalisées et PIN seront définitivement effacés. Cette action est irréversible.',
        confirmLabel: 'Tout effacer',
        danger: true
    });
    if (!ok) return;

    try {
        await State.resetAll();
        PIN.markSessionLocked();
        UI.toastSuccess('Tout a été réinitialisé');
        renderReglages();

        // Retour à l'onglet Dossiers pour montrer l'état vide
        setTimeout(() => {
            Router.navigateTo('dossiers');
        }, 600);
    } catch (err) {
        console.error('[reglages] Erreur reset all:', err);
        UI.toastError('Erreur réinitialisation');
    }
}

// ═══════════════════════════════════════════════════════════════
// 11. UTILITAIRE — formatage taille
// ═══════════════════════════════════════════════════════════════

function formatTaille(octets) {
    if (!octets) return '0 o';
    if (octets < 1024) return `${octets} o`;
    if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(1).replace('.', ',')} Ko`;
    return `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

// ═══════════════════════════════════════════════════════════════
// 12. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    renderReglages
};