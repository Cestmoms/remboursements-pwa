/* ═══════════════════════════════════════════════════════════════
   STATS.JS — Onglet Statistiques
   Totaux, répartitions, période sélectionnable
   ═══════════════════════════════════════════════════════════════ */

import * as State from '../state.js';
import * as UI from '../ui.js';
import { STATUTS, PRIORITES, PERIODES_STATS, getStatut } from '../config.js';
import { esc, escAttr, formatMontant, joursDepuis } from '../utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. ÉTAT INTERNE
// ═══════════════════════════════════════════════════════════════

let _periode = 'tout';       // 'tout' | '30j' | '7j' | 'aujourdhui'
let _eventsAttached = false;

// ═══════════════════════════════════════════════════════════════
// 2. FILTRAGE PAR PÉRIODE
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne les dossiers dans la période sélectionnée.
 */
function getDossiersPeriode() {
    const all = State.getDossiers();
    if (_periode === 'tout') return all;

    const seuils = {
        '30j': 30,
        '7j': 7,
        'aujourdhui': 0
    };

    const maxJours = seuils[_periode];
    if (maxJours === undefined) return all;

    return all.filter(d => {
        const age = joursDepuis(d.date);
        return age >= 0 && age <= maxJours;
    });
}

// ═══════════════════════════════════════════════════════════════
// 3. GÉNÉRATION HTML
// ═══════════════════════════════════════════════════════════════

function renderHeader() {
    return `
        <div class="screen-header">
            <h1>Statistiques</h1>
            <div class="screen-subtitle">Vue d'ensemble de vos dossiers</div>
        </div>
    `;
}

function renderPeriodSelector() {
    const buttons = PERIODES_STATS.map(p => {
        const active = p.id === _periode;
        return `
            <button type="button"
                    class="stats-period-btn ${active ? 'active' : ''}"
                    data-periode="${escAttr(p.id)}">
                ${esc(p.label)}
            </button>
        `;
    }).join('');

    return `<div class="stats-period">${buttons}</div>`;
}

function renderTotalHero(list) {
    const total = State.totalMontant(list);
    const nb = list.length;

    const subText = nb === 0
        ? 'Aucun dossier sur cette période'
        : `${nb} dossier${nb > 1 ? 's' : ''} sur la période`;

    return `
        <div class="total-hero">
            <div class="total-label">Montant total</div>
            <div class="total-value">${formatMontant(total, 'EUR')}</div>
            <div class="total-sub">${esc(subText)}</div>
        </div>
    `;
}

function renderStatCards(list) {
    const nb = list.length;
    const montant = State.totalMontant(list);
    const relances = list.filter(State.isRelanceNeeded).length;
    const termines = list.filter(d => d.statut === 'termine').length;

    return `
        <div class="stats-grid">
            ${renderStatCard({
                icon: '📋',
                color: 'blue',
                value: String(nb),
                label: 'Dossiers'
            })}
            ${renderStatCard({
                icon: '💰',
                color: 'green',
                value: formatMontant(montant, 'EUR'),
                label: 'Montant total'
            })}
            ${renderStatCard({
                icon: '🔔',
                color: 'red',
                value: String(relances),
                label: 'À relancer'
            })}
            ${renderStatCard({
                icon: '✅',
                color: 'amber',
                value: String(termines),
                label: 'Terminés'
            })}
        </div>
    `;
}

function renderStatCard({ icon, color, value, label }) {
    return `
        <div class="stat-card">
            <div class="stat-icon ${color}">${icon}</div>
            <div class="stat-info">
                <div class="stat-value">${esc(value)}</div>
                <div class="stat-label">${esc(label)}</div>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 4. RÉPARTITIONS
// ═══════════════════════════════════════════════════════════════

function renderRepartitionStatut(list) {
    if (list.length === 0) return '';

    const counts = State.countByStatut(list);
    const total = list.length;

    const items = STATUTS.map(s => {
        const c = counts[s.id] || 0;
        const colorClass = {
            'attente': 'amber',
            'encours': '',
            'termine': 'green',
            'refuse': 'red'
        }[s.cls] || '';

        return UI.repartitionItem(s.label, c, total, colorClass);
    }).join('');

    return `
        ${UI.sectionTitle('Répartition par statut')}
        <div class="repartition-list">${items}</div>
    `;
}

function renderRepartitionCategorie(list) {
    if (list.length === 0) return '';

    const counts = State.countByCategorie(list);
    const total = list.length;
    const allCats = State.getAllCategories();

    // Trie par nombre décroissant
    const sorted = [...allCats].sort((a, b) =>
        (counts[b.id] || 0) - (counts[a.id] || 0)
    );

    // Ne garde que les catégories qui ont au moins 1 dossier
    const used = sorted.filter(c => (counts[c.id] || 0) > 0);
    if (used.length === 0) return '';

    const colorByCat = {
        'commande': '',
        'logement': 'amber',
        'transfert': 'green',
        'autre': 'purple'
    };

    const items = used.map(c => {
        const n = counts[c.id] || 0;
        const colorClass = colorByCat[c.id] || '';
        return UI.repartitionItem(
            `${c.icon} ${c.label}`,
            n,
            total,
            colorClass
        );
    }).join('');

    return `
        ${UI.sectionTitle('Répartition par catégorie')}
        <div class="repartition-list">${items}</div>
    `;
}

function renderRepartitionPriorite(list) {
    if (list.length === 0) return '';

    const counts = State.countByPriorite(list);
    const total = list.length;

    const colorByPrio = {
        'haute': 'red',
        'normale': '',
        'basse': 'purple'
    };

    const items = PRIORITES.map(p => {
        const n = counts[p.id] || 0;
        return UI.repartitionItem(
            `${p.icon} ${p.label}`,
            n,
            total,
            colorByPrio[p.id] || ''
        );
    }).join('');

    return `
        ${UI.sectionTitle('Répartition par priorité')}
        <div class="repartition-list">${items}</div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 5. RENDU PRINCIPAL
// ═══════════════════════════════════════════════════════════════

export function renderStats() {
    const screen = document.getElementById('screen-stats');
    if (!screen) return;

    const all = State.getDossiers();
    const list = getDossiersPeriode();

    // ─── État vide : aucun dossier du tout ───────────────────
    if (all.length === 0) {
        screen.innerHTML = `
            ${renderHeader()}
            <div class="screen-body">
                ${UI.emptyState({
                    icon: '📊',
                    title: 'Aucune statistique',
                    text: 'Ajoutez des dossiers pour voir apparaître vos statistiques.'
                })}
            </div>
        `;
        attachEvents();
        return;
    }

    // ─── État vide : période sans résultat ───────────────────
    if (list.length === 0) {
        screen.innerHTML = `
            ${renderHeader()}
            <div class="screen-body">
                ${renderPeriodSelector()}
                ${UI.emptyState({
                    icon: '📭',
                    title: 'Aucun dossier sur cette période',
                    text: 'Essayez une période plus large.',
                    actionLabel: 'Voir tout'
                })}
            </div>
        `;
        attachEvents();
        return;
    }

    // ─── Contenu complet ─────────────────────────────────────
    screen.innerHTML = `
        ${renderHeader()}
        <div class="screen-body">
            ${renderPeriodSelector()}
            ${renderTotalHero(list)}
            ${renderStatCards(list)}
            ${renderRepartitionStatut(list)}
            ${renderRepartitionCategorie(list)}
            ${renderRepartitionPriorite(list)}
        </div>
    `;

    attachEvents();
}

// ═══════════════════════════════════════════════════════════════
// 6. ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════════

function attachEvents() {
    if (_eventsAttached) return;
    const screen = document.getElementById('screen-stats');
    if (!screen) return;

    screen.addEventListener('click', handleClick);
    _eventsAttached = true;
}

function handleClick(e) {
    // ─── 1. Changement de période ────────────────────────────
    const periodBtn = e.target.closest('[data-periode]');
    if (periodBtn) {
        const newPeriode = periodBtn.dataset.periode;
        if (newPeriode === _periode) return;

        _periode = newPeriode;
        UI.haptic(8);
        renderStats();
        return;
    }

    // ─── 2. Bouton "Voir tout" (empty state) ─────────────────
    const emptyAction = e.target.closest('[data-empty-action]');
    if (emptyAction) {
        _periode = 'tout';
        renderStats();
        return;
    }
}

// ═══════════════════════════════════════════════════════════════
// 7. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    renderStats
};