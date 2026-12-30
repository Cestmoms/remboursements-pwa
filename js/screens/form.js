/* ═══════════════════════════════════════════════════════════════
   FORM.JS — Formulaire d'ajout / édition d'un dossier
   Champs dynamiques, détection transporteur, photos, validation
   ═══════════════════════════════════════════════════════════════ */

import * as State from '../state.js';
import * as UI from '../ui.js';
import * as Storage from '../storage.js';
import * as Carriers from '../carriers.js';
import * as Attachment from '../attachment.js';

import {
    STATUTS,
    PRIORITES,
    DEVISES,
    DEVISE_DEFAUT,
    PAYS,
    NOMS_TRANSPORTEURS,
    CHAMPS_PAR_CATEGORIE,
    LIMITES,
    getFlag
} from '../config.js';

import {
    esc,
    escAttr,
    todayISO,
    formatMontant,
    debounce,
    parseMontant
} from '../utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. ÉTAT INTERNE
// ═══════════════════════════════════════════════════════════════

let _currentId = null;         // null = ajout, id = édition
let _eventsAttached = false;
let _isDirty = false;
let _currentPhotos = [];       // photos en cours d'édition

// ═══════════════════════════════════════════════════════════════
// 2. GÉNÉRATION HTML — CHAMPS DE BASE
// ═══════════════════════════════════════════════════════════════

function renderCategoryGrid(selectedCat) {
    const allCats = State.getAllCategories();

    const options = allCats.map(c => {
        const active = c.id === selectedCat;
        return `
            <button type="button"
                    class="category-option ${active ? 'active' : ''}"
                    data-cat="${escAttr(c.id)}">
                ${c.icon} ${esc(c.label)}
            </button>
        `;
    }).join('');

    return `
        <div class="form-section">
            <div class="form-section-title">
                <span class="icon">📂</span> Catégorie
            </div>
            <div class="category-grid" id="categoryGrid">
                ${options}
            </div>
        </div>
    `;
}

function renderBasicFields(dossier) {
    const nom = dossier.nom || '';
    const montant = dossier.montant != null ? dossier.montant : '';
    const devise = dossier.devise || DEVISE_DEFAUT;
    const montantEur = dossier.montantEur != null ? dossier.montantEur : '';
    const date = dossier.date || todayISO();
    const statut = dossier.statut || 'en_attente';
    const priorite = dossier.priorite || 'normale';

    // ─── Select devise ───────────────────────────────────────
    const deviseOptions = DEVISES.map(d => `
        <option value="${escAttr(d.code)}" ${d.code === devise ? 'selected' : ''}>
            ${d.code} — ${esc(d.label)}
        </option>
    `).join('');

    // ─── Select statut ───────────────────────────────────────
    const statutOptions = STATUTS.map(s => `
        <option value="${escAttr(s.id)}" ${s.id === statut ? 'selected' : ''}>
            ${esc(s.label)}
        </option>
    `).join('');

    // ─── Segmented priorité ──────────────────────────────────
    const prioSegmented = PRIORITES.map(p => {
        const active = p.id === priorite;
        return `
            <button type="button"
                    class="segmented-item prio-${p.cls} ${active ? 'active' : ''}"
                    data-prio="${escAttr(p.id)}">
                ${esc(p.label)}
            </button>
        `;
    }).join('');

    // ─── Champ montant EUR (visible seulement si devise ≠ EUR)
    const showEur = devise !== 'EUR';
    const eurField = showEur ? `
        <div class="form-group" id="grpMontantEur">
            <label>Équivalent en EUR <span class="required">*</span></label>
            <div class="input-affix has-right">
                <input type="number" id="form_montantEur"
                       value="${escAttr(montantEur)}"
                       step="0.01" min="0" inputmode="decimal"
                       placeholder="Équivalent en euros">
                <span class="affix affix-right">€</span>
            </div>
            <div class="form-hint">Utilisé pour les statistiques globales</div>
        </div>
    ` : '';

    return `
        <div class="form-section">
            <div class="form-section-title">
                <span class="icon">📝</span> Informations principales
            </div>

            <div class="form-group">
                <label>Nom <span class="required">*</span></label>
                <input type="text" id="form_nom"
                       value="${escAttr(nom)}"
                       placeholder="Nom du client ou personnel"
                       maxlength="${LIMITES.MAX_LONGUEUR_NOM}"
                       autocomplete="off"
                       autocorrect="off"
                       required>
            </div>

            <div class="form-row">
                <div class="form-group">
                    <label>Montant <span class="required">*</span></label>
                    <div class="input-affix has-right">
                        <input type="number" id="form_montant"
                               value="${escAttr(montant)}"
                               step="0.01" min="0" inputmode="decimal"
                               placeholder="0,00" required>
                        <span class="affix affix-right" id="montantSymbole">
                            ${esc((DEVISES.find(d => d.code === devise) || DEVISES[0]).symbol)}
                        </span>
                    </div>
                </div>
                <div class="form-group">
                    <label>Devise</label>
                    <select id="form_devise">${deviseOptions}</select>
                </div>
            </div>

            ${eurField}

            <div class="form-row">
                <div class="form-group">
                    <label>Date <span class="required">*</span></label>
                    <input type="date" id="form_date"
                           value="${escAttr(date)}" required>
                </div>
                <div class="form-group">
                    <label>Statut</label>
                    <select id="form_statut">${statutOptions}</select>
                </div>
            </div>

            <div class="form-group">
                <label>Priorité</label>
                <div class="segmented" id="prioSegmented">
                    ${prioSegmented}
                </div>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 3. GÉNÉRATION HTML — CHAMPS DYNAMIQUES PAR CATÉGORIE
// ═══════════════════════════════════════════════════════════════

function renderPaysOptions(selected) {
    return Object.keys(PAYS).map(p => `
        <option value="${escAttr(p)}" ${p === selected ? 'selected' : ''}>
            ${getFlag(p)} ${esc(p)}
        </option>
    `).join('');
}

function renderTransporteurOptions(selected) {
    const list = [...NOMS_TRANSPORTEURS];
    if (selected && !list.includes(selected)) {
        list.unshift(selected);
    }

    return `<option value="">— Choisir —</option>` + list.map(t => `
        <option value="${escAttr(t)}" ${t === selected ? 'selected' : ''}>
            ${esc(t)}
        </option>
    `).join('');
}

function renderDynamicField(field, value, paysDefault) {
    const required = field.required ? '<span class="required">*</span>' : '';
    const id = `form_${field.key}`;
    const val = value != null ? String(value) : '';

    // ─── Select ──────────────────────────────────────────────
    if (field.type === 'select') {
        let optionsHtml = '';
        if (field.options === 'pays') {
            optionsHtml = renderPaysOptions(val || paysDefault || 'France');
        } else if (field.key === 'transporteur') {
            optionsHtml = renderTransporteurOptions(val);
        } else {
            optionsHtml = '<option value="">— Choisir —</option>';
        }

        return `
            <div class="form-group" data-field="${escAttr(field.key)}">
                <label>${esc(field.label)} ${required}</label>
                <select id="${escAttr(id)}" data-field-key="${escAttr(field.key)}"
                        ${field.required ? 'required' : ''}>
                    ${optionsHtml}
                </select>
            </div>
        `;
    }

    // ─── Text ────────────────────────────────────────────────
    const monoClass = field.mono ? 'style="font-family:var(--font-mono);"' : '';
    const autocomplete = field.key === 'suivi' || field.key === 'transaction'
        ? 'autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false"'
        : '';

    // Petite marge à droite pour le hint de détection transporteur
    const hintHtml = field.key === 'suivi'
        ? `<div class="form-hint" id="carrierHint" style="min-height:18px;"></div>`
        : '';

    return `
        <div class="form-group" data-field="${escAttr(field.key)}">
            <label>${esc(field.label)} ${required}</label>
            <input type="text" id="${escAttr(id)}"
                   data-field-key="${escAttr(field.key)}"
                   value="${escAttr(val)}"
                   placeholder="${escAttr(field.placeholder || '')}"
                   maxlength="${field.key === 'suivi' ? LIMITES.MAX_LONGUEUR_SUIVI : 100}"
                   ${monoClass} ${autocomplete}
                   ${field.required ? 'required' : ''}>
            ${hintHtml}
        </div>
    `;
}

function renderDynamicFields(categorieId, dossier, options = {}) {
    const fields = CHAMPS_PAR_CATEGORIE[categorieId] || CHAMPS_PAR_CATEGORIE.autre;
    const paysDefault = dossier.pays || 'France';

    const html = fields.map(field => {
        const val = dossier[field.key];
        return renderDynamicField(field, val, paysDefault);
    }).join('');

    return `
        <div class="form-section">
            <div class="form-section-title">
                <span class="icon">🎯</span> Détails
            </div>
            <div id="dynamicFields">
                ${html}
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 4. GÉNÉRATION HTML — CHAMPS OPTIONNELS + PHOTOS
// ═══════════════════════════════════════════════════════════════

function renderOptionalFields(dossier) {
    const contact = dossier.contact || '';
    const compagnie = dossier.compagnie || '';
    const dateRelance = dossier.dateRelanceManuelle || '';
    const notes = dossier.notes || '';

    return `
        <div class="form-section">
            <div class="form-section-title">
                <span class="icon">💼</span> Informations complémentaires
            </div>

            <div class="form-row">
                <div class="form-group">
                    <label>Contact</label>
                    <input type="text" id="form_contact"
                           value="${escAttr(contact)}"
                           placeholder="Tél. ou email"
                           autocomplete="off">
                </div>
                <div class="form-group">
                    <label>Compagnie</label>
                    <input type="text" id="form_compagnie"
                           value="${escAttr(compagnie)}"
                           placeholder="Banque, assurance…"
                           autocomplete="off">
                </div>
            </div>

            <div class="form-group">
                <label>Date de relance manuelle</label>
                <input type="date" id="form_dateRelanceManuelle"
                       value="${escAttr(dateRelance)}">
                <div class="form-hint">
                    Si renseignée, remplace le calcul automatique (seuil ${State.getSettings().seuilRelanceJours} j)
                </div>
            </div>

            <div class="form-group">
                <label>Notes</label>
                <textarea id="form_notes"
                          rows="3"
                          maxlength="${LIMITES.MAX_LONGUEUR_NOTES}"
                          placeholder="Informations libres…">${esc(notes)}</textarea>
            </div>
        </div>
    `;
}

function renderPhotosSection(photos) {
    return `
        <div class="form-section">
            <div class="form-section-title">
                <span class="icon">📷</span> Photos
                <span class="attachment-counter" id="photosCounter">
                    ${photos.length}/${LIMITES.MAX_PHOTOS}
                </span>
            </div>
            <div id="photosGrid">
                ${Attachment.renderGrille(photos, { editable: true, maxPhotos: LIMITES.MAX_PHOTOS })}
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 5. RENDU PRINCIPAL
// ═══════════════════════════════════════════════════════════════

function renderForm(dossier) {
    const overlay = document.getElementById('formOverlay');
    if (!overlay) return;

    const isEdit = !!_currentId;
    const title = isEdit ? 'Modifier le dossier' : 'Nouveau dossier';
    const categorie = dossier.categorie || 'commande';

    overlay.innerHTML = `
        <div class="form-layout">
            <div class="overlay-header">
                <button type="button" class="overlay-close" data-action="cancel">
                    ← Annuler
                </button>
                <h2>${esc(title)}</h2>
                <button type="button" class="overlay-action" data-action="save">
                    Enregistrer
                </button>
            </div>

            <div class="overlay-body">
                ${renderCategoryGrid(categorie)}
                ${renderBasicFields(dossier)}
                ${renderDynamicFields(categorie, dossier)}
                ${renderOptionalFields(dossier)}
                ${renderPhotosSection(_currentPhotos)}
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 6. LECTURE / ÉCRITURE DES VALEURS
// ═══════════════════════════════════════════════════════════════

/**
 * Lit les valeurs actuelles du formulaire dans le DOM.
 */
function readFormValues() {
    const val = (id) => {
        const el = document.getElementById(id);
        return el ? el.value.trim() : '';
    };

    const overlay = document.getElementById('formOverlay');
    if (!overlay) return null;

    // Catégorie active
    const activeCatBtn = overlay.querySelector('.category-option.active');
    const categorie = activeCatBtn?.dataset.cat || 'autre';

    // Priorité active
    const activePrioBtn = overlay.querySelector('#prioSegmented .segmented-item.active');
    const priorite = activePrioBtn?.dataset.prio || 'normale';

    // Champs dynamiques
    const fields = CHAMPS_PAR_CATEGORIE[categorie] || CHAMPS_PAR_CATEGORIE.autre;
    const dynamic = {};
    for (const f of fields) {
        dynamic[f.key] = val(`form_${f.key}`);
    }

    return {
        categorie,
        nom: val('form_nom'),
        montant: parseMontant(val('form_montant')),
        devise: val('form_devise') || DEVISE_DEFAUT,
        montantEur: parseMontant(val('form_montantEur')),
        date: val('form_date'),
        statut: val('form_statut') || 'en_attente',
        priorite,
        contact: val('form_contact'),
        compagnie: val('form_compagnie'),
        dateRelanceManuelle: val('form_dateRelanceManuelle') || null,
        notes: val('form_notes'),
        ...dynamic,
        photos: [..._currentPhotos]
    };
}

/**
 * Capture les valeurs des champs dynamiques avant re-render.
 */
function captureDynamicValues() {
    const overlay = document.getElementById('formOverlay');
    if (!overlay) return {};

    const container = document.getElementById('dynamicFields');
    if (!container) return {};

    const values = {};
    container.querySelectorAll('[data-field-key]').forEach(el => {
        values[el.dataset.fieldKey] = el.value;
    });

    return values;
}

/**
 * Applique des valeurs aux champs dynamiques après re-render.
 */
function applyDynamicValues(values) {
    const overlay = document.getElementById('formOverlay');
    if (!overlay) return;

    const container = document.getElementById('dynamicFields');
    if (!container) return;

    container.querySelectorAll('[data-field-key]').forEach(el => {
        const key = el.dataset.fieldKey;
        if (key in values && values[key] != null) {
            el.value = values[key];
        }
    });
}

// ═══════════════════════════════════════════════════════════════
// 7. VALIDATION
// ═══════════════════════════════════════════════════════════════

/**
 * Valide les valeurs du formulaire.
 * Retourne { ok: boolean, error?: string, fieldId?: string }.
 */
function validateForm(values) {
    if (!values.nom || values.nom.length < 1) {
        return { ok: false, error: 'Le nom est requis', fieldId: 'form_nom' };
    }

    if (!isFinite(values.montant) || values.montant < 0) {
        return { ok: false, error: 'Le montant doit être positif', fieldId: 'form_montant' };
    }

    if (!values.date) {
        return { ok: false, error: 'La date est requise', fieldId: 'form_date' };
    }

    if (values.devise !== 'EUR') {
        if (!isFinite(values.montantEur) || values.montantEur < 0) {
            return { ok: false, error: 'L\'équivalent en EUR est requis pour cette devise', fieldId: 'form_montantEur' };
        }
    }

    // Champs dynamiques requis
    const fields = CHAMPS_PAR_CATEGORIE[values.categorie] || CHAMPS_PAR_CATEGORIE.autre;
    for (const f of fields) {
        if (f.required && !values[f.key]) {
            return {
                ok: false,
                error: `Le champ « ${f.label} » est requis`,
                fieldId: `form_${f.key}`
            };
        }
    }

    return { ok: true };
}

// ═══════════════════════════════════════════════════════════════
// 8. ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════════

function attachEvents() {
    if (_eventsAttached) return;
    const overlay = document.getElementById('formOverlay');
    if (!overlay) return;

    overlay.addEventListener('click', handleClick);
    overlay.addEventListener('input', handleInput);
    overlay.addEventListener('change', handleChange);

    _eventsAttached = true;
}

function handleClick(e) {
    // ─── 1. Boutons header ───────────────────────────────────
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
        const action = actionBtn.dataset.action;
        switch (action) {
            case 'cancel':
                handleCancel();
                return;
            case 'save':
                handleSave();
                return;
        }
    }

    // ─── 2. Catégorie ────────────────────────────────────────
    const catBtn = e.target.closest('.category-option');
    if (catBtn) {
        const newCat = catBtn.dataset.cat;
        handleCategoryChange(newCat);
        return;
    }

    // ─── 3. Priorité ─────────────────────────────────────────
    const prioBtn = e.target.closest('#prioSegmented .segmented-item');
    if (prioBtn) {
        handlePrioChange(prioBtn);
        return;
    }

    // ─── 4. Photos : ajout ───────────────────────────────────
    if (e.target.closest('#attachmentAddBtn')) {
        handleAddPhotos();
        return;
    }

    // ─── 5. Photos : suppression ─────────────────────────────
    const removeBtn = e.target.closest('[data-remove-photo]');
    if (removeBtn) {
        const idx = Number(removeBtn.dataset.removePhoto);
        handleRemovePhoto(idx);
        return;
    }
}

function handleInput(e) {
    _isDirty = true;

    // Détection transporteur sur le champ suivi
    if (e.target.id === 'form_suivi') {
        debouncedCarrierDetection(e.target.value);
    }
}

function handleChange(e) {
    _isDirty = true;

    // Changement de devise → update symbole + visibilité montantEur
    if (e.target.id === 'form_devise') {
        handleDeviseChange(e.target.value);
        return;
    }

    // Changement de transporteur manuel
    if (e.target.id === 'form_transporteur') {
        updateCarrierHint(null); // efface le hint auto
        return;
    }
}

// ═══════════════════════════════════════════════════════════════
// 9. HANDLERS SPÉCIFIQUES
// ═══════════════════════════════════════════════════════════════

function handleCategoryChange(newCat) {
    const overlay = document.getElementById('formOverlay');
    if (!overlay) return;

    // Capture valeurs actuelles avant re-render
    const savedDynamic = captureDynamicValues();

    // Update bouton actif
    overlay.querySelectorAll('.category-option').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.cat === newCat);
    });

    // Re-render la section dynamique
    const savedDossier = {
        pays: savedDynamic.pays || 'France',
        ...savedDynamic
    };
    const newFieldsHtml = renderDynamicFields(newCat, savedDossier);

    // Remplace la section dynamique
    const oldSection = overlay.querySelector('#dynamicFields')?.closest('.form-section');
    if (oldSection) {
        const temp = document.createElement('div');
        temp.innerHTML = newFieldsHtml;
        const newSection = temp.firstElementChild;
        oldSection.replaceWith(newSection);
    }

    _isDirty = true;
}

function handlePrioChange(btn) {
    const overlay = document.getElementById('formOverlay');
    if (!overlay) return;

    overlay.querySelectorAll('#prioSegmented .segmented-item').forEach(b => {
        b.classList.toggle('active', b === btn);
    });

    _isDirty = true;
}

function handleDeviseChange(newDevise) {
    const overlay = document.getElementById('formOverlay');
    if (!overlay) return;

    // Update du symbole sur le champ montant
    const symbole = overlay.querySelector('#montantSymbole');
    const deviseObj = DEVISES.find(d => d.code === newDevise) || DEVISES[0];
    if (symbole) symbole.textContent = deviseObj.symbol;

    // Montant actuel
    const montantInput = overlay.querySelector('#form_montant');
    const montantVal = montantInput ? montantInput.value : '';

    // Groupe montantEur
    const basicSection = overlay.querySelector('.form-section:nth-of-type(2)');
    if (!basicSection) return;

    const existingEur = overlay.querySelector('#grpMontantEur');

    if (newDevise === 'EUR') {
        // Retire le champ si présent
        if (existingEur) existingEur.remove();
        return;
    }

    // Devise ≠ EUR → ajoute le champ s'il n'existe pas
    if (!existingEur) {
        const eurHtml = `
            <div class="form-group" id="grpMontantEur">
                <label>Équivalent en EUR <span class="required">*</span></label>
                <div class="input-affix has-right">
                    <input type="number" id="form_montantEur"
                           value="${escAttr(montantVal)}"
                           step="0.01" min="0" inputmode="decimal"
                           placeholder="Équivalent en euros">
                    <span class="affix affix-right">€</span>
                </div>
                <div class="form-hint">Utilisé pour les statistiques globales</div>
            </div>
        `;

        // Insère le champ juste après le form-row (montant+devise)
        const montantRow = montantInput?.closest('.form-row');
        if (montantRow) {
            montantRow.insertAdjacentHTML('afterend', eurHtml);
        }
    }
}

// ═══════════════════════════════════════════════════════════════
// 10. DÉTECTION TRANSPORTEUR
// ═══════════════════════════════════════════════════════════════

const debouncedCarrierDetection = debounce((value) => {
    if (!value || value.length < 5) {
        updateCarrierHint(null);
        return;
    }

    const detected = Carriers.detectCarrierName(value);
    if (detected) {
        // Pré-remplit le select transporteur
        const select = document.getElementById('form_transporteur');
        if (select) {
            select.value = detected;
        }
        updateCarrierHint(detected);
    } else {
        updateCarrierHint(null);
    }
}, 300);

function updateCarrierHint(carrierName) {
    const hint = document.getElementById('carrierHint');
    if (!hint) return;

    if (carrierName) {
        hint.innerHTML = `<span style="color:var(--green);">🔍 Détecté : ${esc(carrierName)}</span>`;
    } else {
        hint.innerHTML = '';
    }
}

// ═══════════════════════════════════════════════════════════════
// 11. PHOTOS
// ═══════════════════════════════════════════════════════════════

function handleAddPhotos() {
    if (!Attachment.peutAjouterPhoto(_currentPhotos)) {
        UI.toastError(`Maximum ${LIMITES.MAX_PHOTOS} photos`);
        return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;

    input.onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        try {
            UI.toast('Compression en cours…', 'default', 1000);

            const result = await Attachment.ajouterPhotos(_currentPhotos, files);
            _currentPhotos = result.photos;

            // Affiche les erreurs éventuelles
            if (result.erreurs.length > 0) {
                UI.toastError(result.erreurs[0].erreur);
            } else if (result.ajoutees > 0) {
                UI.toastSuccess(`${result.ajoutees} photo${result.ajoutees > 1 ? 's' : ''} ajoutée${result.ajoutees > 1 ? 's' : ''}`);
            }

            // Re-render la grille
            const grid = document.getElementById('photosGrid');
            if (grid) {
                grid.innerHTML = Attachment.renderGrille(_currentPhotos, {
                    editable: true,
                    maxPhotos: LIMITES.MAX_PHOTOS
                });
            }

            // Met à jour le compteur
            const counter = document.getElementById('photosCounter');
            if (counter) {
                counter.textContent = `${_currentPhotos.length}/${LIMITES.MAX_PHOTOS}`;
            }

            _isDirty = true;
        } catch (err) {
            console.error('[form] Erreur photos:', err);
            UI.toastError('Erreur chargement photos');
        }
    };

    input.click();
}

function handleRemovePhoto(idx) {
    if (idx < 0 || idx >= _currentPhotos.length) return;

    _currentPhotos.splice(idx, 1);

    const grid = document.getElementById('photosGrid');
    if (grid) {
        grid.innerHTML = Attachment.renderGrille(_currentPhotos, {
            editable: true,
            maxPhotos: LIMITES.MAX_PHOTOS
        });
    }

    const counter = document.getElementById('photosCounter');
    if (counter) {
        counter.textContent = `${_currentPhotos.length}/${LIMITES.MAX_PHOTOS}`;
    }

    _isDirty = true;
}

// ═══════════════════════════════════════════════════════════════
// 12. ACTIONS (SAVE / CANCEL)
// ═══════════════════════════════════════════════════════════════

async function handleSave() {
    const values = readFormValues();
    if (!values) return;

    // Validation
    const validation = validateForm(values);
    if (!validation.ok) {
        UI.toastError(validation.error);
        if (validation.fieldId) {
            const field = document.getElementById(validation.fieldId);
            if (field) {
                field.focus();
                field.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
        return;
    }

    // Normalise montantEur : si devise = EUR → montantEur = montant
    if (values.devise === 'EUR') {
        values.montantEur = values.montant;
    }

    // Retire les champs dynamiques non applicables (par sécurité)
    const fields = CHAMPS_PAR_CATEGORIE[values.categorie] || CHAMPS_PAR_CATEGORIE.autre;
    const validKeys = new Set(fields.map(f => f.key));
    const finalData = {
        categorie: values.categorie,
        nom: values.nom,
        montant: values.montant,
        devise: values.devise,
        montantEur: values.montantEur,
        date: values.date,
        statut: values.statut,
        priorite: values.priorite,
        contact: values.contact,
        compagnie: values.compagnie,
        dateRelanceManuelle: values.dateRelanceManuelle,
        notes: values.notes,
        photos: values.photos
    };

    // Ajoute les champs dynamiques pertinents
    for (const key of validKeys) {
        finalData[key] = values[key] || '';
    }

    try {
        if (_currentId) {
            await State.updateDossier(_currentId, finalData);
            UI.toastSuccess('Dossier modifié');
        } else {
            await State.addDossier(finalData);
            UI.toastSuccess('Dossier ajouté');
        }

        UI.haptic(10);
        closeForm();
    } catch (err) {
        console.error('[form] Erreur sauvegarde:', err);
        UI.toastError('Erreur enregistrement');
    }
}

async function handleCancel() {
    if (_isDirty) {
        const ok = await UI.confirm({
            icon: '⚠️',
            title: 'Abandonner les modifications ?',
            text: 'Les modifications non enregistrées seront perdues.',
            confirmLabel: 'Abandonner',
            cancelLabel: 'Continuer',
            danger: true
        });
        if (!ok) return;
    }

    closeForm();
}

// ═══════════════════════════════════════════════════════════════
// 13. OUVERTURE / FERMETURE
// ═══════════════════════════════════════════════════════════════

/**
 * Ouvre le formulaire.
 * @param {string|null} id — null pour un nouveau dossier, id pour modifier
 */
export function openForm(id = null) {
    _currentId = id;
    _isDirty = false;

    let dossier;

    if (id) {
        const existing = State.getDossier(id);
        if (!existing) {
            UI.toastError('Dossier introuvable');
            return;
        }
        dossier = existing;
        _currentPhotos = Array.isArray(existing.photos) ? [...existing.photos] : [];
    } else {
        // Nouveau dossier avec valeurs par défaut
        dossier = {
            categorie: 'commande',
            nom: '',
            montant: null,
            devise: DEVISE_DEFAUT,
            montantEur: null,
            date: todayISO(),
            statut: 'en_attente',
            priorite: 'normale',
            pays: 'France',
            boutique: '',
            transporteur: '',
            suivi: '',
            notes: '',
            contact: '',
            compagnie: '',
            dateRelanceManuelle: null
        };
        _currentPhotos = [];
    }

    renderForm(dossier);
    UI.openOverlay('formOverlay');
    attachEvents();

    // Focus sur le premier champ (nom) en mode ajout
    if (!id) {
        setTimeout(() => {
            const nom = document.getElementById('form_nom');
            if (nom) nom.focus();
        }, 300);
    }

    console.log('[form] Ouvert :', id ? `édition ${id}` : 'nouveau');
}

/**
 * Ferme le formulaire.
 */
export function closeForm() {
    UI.closeOverlay('formOverlay');
    _currentId = null;
    _isDirty = false;
    _currentPhotos = [];
}

/**
 * Retourne l'id du dossier en cours d'édition (ou null).
 */
export function getCurrentFormId() {
    return _currentId;
}

// ═══════════════════════════════════════════════════════════════
// 14. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    openForm,
    closeForm,
    getCurrentFormId
};