/* ═══════════════════════════════════════════════════════════════
   ROUTER.JS — Navigation entre onglets, routage par hash
   ═══════════════════════════════════════════════════════════════ */

import { EVENTS, DELAIS } from './config.js';
import { $, $$, esc, escAttr, debounce, getHashRoute, setHashRoute } from './utils.js';
import * as State from './state.js';

// ═══════════════════════════════════════════════════════════════
// 1. CONFIGURATION DES ONGLETS
// ═══════════════════════════════════════════════════════════════

const TABS = [
    { id: 'dossiers', icon: '📋', label: 'Dossiers', hash: '#dossiers' },
    { id: 'relances', icon: '🔔', label: 'À relancer', hash: '#relances', showBadge: true },
    { id: 'stats',    icon: '📊', label: 'Stats',     hash: '#stats' },
    { id: 'reglages', icon: '⚙️', label: 'Réglages',  hash: '#reglages' }
];

// ═══════════════════════════════════════════════════════════════
// 2. ÉTAT DU ROUTEUR
// ═══════════════════════════════════════════════════════════════

let _initialized = false;
let _renderers = {};           // { dossiers: fn, relances: fn, ... }
let _currentRoute = null;      // route active (sans le #)
let _unsubscribeData = null;   // désabonnement pub/sub
let _relancesCount = 0;        // cache du nombre de relances

// ═══════════════════════════════════════════════════════════════
// 3. RENDU DE LA TAB BAR
// ═══════════════════════════════════════════════════════════════

/**
 * Génère le HTML d'un onglet de la tab bar.
 */
function renderTabHtml(tab) {
    const badgeHtml = tab.showBadge && _relancesCount > 0
        ? `<span class="tab-badge">${_relancesCount > 99 ? '99+' : _relancesCount}</span>`
        : '';

    return `
        <button class="tab-item" data-tab="${escAttr(tab.id)}" type="button"
                aria-label="${escAttr(tab.label)}">
            ${badgeHtml}
            <span class="tab-icon">${tab.icon}</span>
            <span class="tab-label">${esc(tab.label)}</span>
        </button>
    `;
}

/**
 * Construit (ou reconstruit) la tab bar complète.
 */
function renderTabBar() {
    const tabBar = document.getElementById('tabBar');
    if (!tabBar) {
        console.warn('[router] tabBar introuvable');
        return;
    }

    tabBar.innerHTML = TABS.map(renderTabHtml).join('');
}

/**
 * Met à jour l'état actif des onglets.
 */
function updateActiveTab(route) {
    const tabBar = document.getElementById('tabBar');
    if (!tabBar) return;

    $$('.tab-item', tabBar).forEach(btn => {
        const isActive = btn.dataset.tab === route;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
}

/**
 * Met à jour le badge de compteur sur l'onglet À relancer
 * sans reconstruire toute la tab bar.
 */
function updateRelancesBadge(count) {
    _relancesCount = count;
    const relancesTab = document.querySelector('[data-tab="relances"]');
    if (!relancesTab) return;

    // Supprime l'ancien badge s'il existe
    const oldBadge = relancesTab.querySelector('.tab-badge');
    if (oldBadge) oldBadge.remove();

    // Ajoute un nouveau badge si nécessaire
    if (count > 0) {
        const badge = document.createElement('span');
        badge.className = 'tab-badge';
        badge.textContent = count > 99 ? '99+' : String(count);
        relancesTab.insertBefore(badge, relancesTab.firstChild);
    }
}

// ═══════════════════════════════════════════════════════════════
// 4. NAVIGATION ENTRE ÉCRANS
// ═══════════════════════════════════════════════════════════════

/**
 * Affiche l'écran correspondant à une route.
 * @param {string} route — 'dossiers' | 'relances' | 'stats' | 'reglages'
 */
function showScreen(route) {
    const screens = $$('.screen');

    screens.forEach(screen => {
        const isActive = screen.dataset.screen === route;
        screen.hidden = !isActive;
    });
}

/**
 * Rend (ou re-rend) l'écran actif via son renderer.
 */
function renderActiveScreen(route) {
    const renderer = _renderers[route];
    if (typeof renderer !== 'function') {
        console.warn(`[router] Aucun renderer pour "${route}"`);
        return;
    }

    try {
        renderer();
    } catch (err) {
        console.error(`[router] Erreur dans le renderer "${route}":`, err);
    }
}

// ═══════════════════════════════════════════════════════════════
// 5. ROUTAGE PAR HASH
// ═══════════════════════════════════════════════════════════════

/**
 * Analyse le hash courant et extrait route + paramètres.
 * Exemples :
 *   #dossiers            → { route: 'dossiers', params: {} }
 *   #dossiers?filter=x   → { route: 'dossiers', params: { filter: 'x' } }
 *   #nouveau             → { route: 'nouveau', params: {} }
 *   #detail/r_xxx        → { route: 'detail', params: { id: 'r_xxx' } }
 */
function parseHash() {
    const hash = window.location.hash.slice(1) || 'dossiers';
    const [path, query] = hash.split('?');

    // Extrait route et éventuel sous-chemin
    const parts = path.split('/').filter(Boolean);
    const route = parts[0] || 'dossiers';

    // Paramètres du path (ex: #detail/r_xxx → id = r_xxx)
    const params = {};
    if (route === 'detail' && parts[1]) {
        params.id = parts[1];
    }

    // Paramètres de query (?a=1&b=2)
    if (query) {
        const urlParams = new URLSearchParams(query);
        urlParams.forEach((val, key) => {
            params[key] = val;
        });
    }

    return { route, params };
}

/**
 * Gère les routes spéciales (overlays, actions one-shot).
 * Retourne true si la route a été traitée, false sinon.
 */
function handleSpecialRoute(route, params) {
    switch (route) {
        case 'nouveau':
            // Ouvre le formulaire d'ajout
            // Import dynamique pour éviter la dépendance circulaire
            import('./screens/form.js').then(m => {
                if (m.openForm) m.openForm(null);
            }).catch(err => {
                console.warn('[router] Impossible d\'ouvrir le formulaire:', err);
            });
            // Redirige vers l'onglet Dossiers une fois traité
            setTimeout(() => {
                setHashRoute('dossiers');
            }, 50);
            return true;

        case 'detail':
            if (params.id) {
                import('./screens/detail.js').then(m => {
                    if (m.openDetail) m.openDetail(params.id);
                }).catch(err => {
                    console.warn('[router] Impossible d\'ouvrir le détail:', err);
                });
            }
            // Revient à la route précédente (ou dossiers par défaut)
            setTimeout(() => {
                setHashRoute('dossiers');
            }, 50);
            return true;

        default:
            return false;
    }
}

/**
 * Applique le hash courant : parse, affiche l'écran, rend.
 */
function applyHash() {
    const { route, params } = parseHash();

    // Route spéciale (nouveau, detail) → traité puis on sort
    if (handleSpecialRoute(route, params)) {
        return;
    }

    // Route inconnue → on retombe sur dossiers
    const validRoutes = TABS.map(t => t.id);
    const finalRoute = validRoutes.includes(route) ? route : 'dossiers';

    // Si on est déjà sur cette route et que rien n'a changé → ne rien faire
    if (finalRoute === _currentRoute) return;

    _currentRoute = finalRoute;

    // Affiche l'écran
    showScreen(finalRoute);

    // Met à jour l'état actif de la tab bar
    updateActiveTab(finalRoute);

    // Rend l'écran (render paresseux)
    renderActiveScreen(finalRoute);

    // Émet un événement
    State.emit(EVENTS.SCREEN_CHANGED, { route: finalRoute, params });
}

// ═══════════════════════════════════════════════════════════════
// 6. NAVIGATION PROGRAMMATIQUE
// ═══════════════════════════════════════════════════════════════

/**
 * Navigue vers une route.
 * @param {string} route — 'dossiers' | 'relances' | 'stats' | 'reglages'
 * @param {object} [params] — paramètres query (optionnel)
 */
export function navigateTo(route, params = null) {
    let hash = `#${route}`;

    if (params && Object.keys(params).length > 0) {
        const query = new URLSearchParams(params).toString();
        hash += `?${query}`;
    }

    // Si le hash est déjà le bon → force juste le re-render
    if (window.location.hash === hash) {
        applyHash();
        return;
    }

    // Sinon → change le hash (déclenche hashchange → applyHash)
    window.location.hash = hash;
}

/**
 * Navigue vers l'onglet Dossiers avec un filtre.
 * @param {string} statutId — id de statut (ex. 'en_cours')
 */
export function goToDossiersFiltered(statutId = null) {
    if (statutId) {
        // On va sur dossiers, puis on applique le filtre
        State.setFilterStatut(statutId);
    }
    navigateTo('dossiers');
}

/**
 * Ouvre le formulaire d'ajout (raccourci).
 */
export function goToNouveau() {
    navigateTo('nouveau');
}

/**
 * Ouvre la vue détail d'un dossier.
 */
export function goToDetail(id) {
    if (!id) return;
    navigateTo(`detail/${id}`);
}

/**
 * Retourne la route active actuelle.
 */
export function getCurrentRoute() {
    return _currentRoute;
}

// ═══════════════════════════════════════════════════════════════
// 7. ÉVÉNEMENTS DE LA TAB BAR
// ═══════════════════════════════════════════════════════════════

/**
 * Attache les listeners sur la tab bar (délégation).
 */
function attachTabBarListeners() {
    const tabBar = document.getElementById('tabBar');
    if (!tabBar) return;

    tabBar.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-item');
        if (!btn) return;

        const tabId = btn.dataset.tab;
        if (!tabId) return;

        // Retour haptique
        try {
            if (navigator.vibrate) navigator.vibrate(8);
        } catch {}

        navigateTo(tabId);
    });
}

// ═══════════════════════════════════════════════════════════════
// 8. ÉCOUTE DES CHANGEMENTS DE DONNÉES
// ═══════════════════════════════════════════════════════════════

/**
 * Abonnement aux changements de données pour :
 * - mettre à jour le badge de relances
 * - re-rendre l'écran actif si nécessaire
 */
function setupDataSubscription() {
    if (_unsubscribeData) _unsubscribeData();

    _unsubscribeData = State.on(EVENTS.DATA_CHANGED, () => {
        // Met à jour le badge de relances
        const count = State.getRelancesCount();
        if (count !== _relancesCount) {
            updateRelancesBadge(count);
        }

        // Si on est sur l'écran Dossiers ou Relances, on re-rend
        if (_currentRoute === 'dossiers' || _currentRoute === 'relances') {
            renderActiveScreen(_currentRoute);
        }
    });
}

// ═══════════════════════════════════════════════════════════════
// 9. INITIALISATION
// ═══════════════════════════════════════════════════════════════

/**
 * Initialise le routeur.
 * @param {object} renderers — { dossiers: fn, relances: fn, stats: fn, reglages: fn }
 */
export function initRouter(renderers = {}) {
    if (_initialized) {
        console.warn('[router] Déjà initialisé');
        return;
    }

    _renderers = renderers || {};

    // 1. Rend la tab bar
    renderTabBar();

    // 2. Attache les listeners
    attachTabBarListeners();

    // 3. S'abonne aux changements de données
    setupDataSubscription();

    // 4. Compte initial des relances
    _relancesCount = State.getRelancesCount();
    updateRelancesBadge(_relancesCount);

    // 5. Écoute les changements de hash (navigation navigateur)
    window.addEventListener('hashchange', applyHash);

    // 6. Si aucun hash au démarrage → on met #dossiers
    if (!window.location.hash) {
        // replaceState pour ne pas polluer l'historique
        history.replaceState(null, '', '#dossiers');
    }

    // 7. Applique le hash courant
    _initialized = true;
    applyHash();

    console.log('[router] Initialisé, route active :', _currentRoute);
}

/**
 * Force le re-rendu de l'écran actif.
 * Utile quand on revient d'un overlay et qu'il faut rafraîchir.
 */
export function refreshCurrentScreen() {
    if (_currentRoute) {
        renderActiveScreen(_currentRoute);
    }
}

/**
 * Rafraîchit uniquement le badge de relances.
 */
export function refreshRelancesBadge() {
    const count = State.getRelancesCount();
    if (count !== _relancesCount) {
        updateRelancesBadge(count);
    }
}

// ═══════════════════════════════════════════════════════════════
// 10. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    initRouter,
    navigateTo,
    goToDossiersFiltered,
    goToNouveau,
    goToDetail,
    getCurrentRoute,
    refreshCurrentScreen,
    refreshRelancesBadge
};