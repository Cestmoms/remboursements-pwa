/* ═══════════════════════════════════════════════════════════════
   APP.JS — Point d'entrée de l'application
   Initialise l'état, les écrans, le routeur, le SW, les événements
   ═══════════════════════════════════════════════════════════════ */

import { APP_NAME, APP_VERSION, APP_BUILD_DATE, EVENTS } from './config.js';
import * as State from './state.js';
import * as UI from './ui.js';
import * as Router from './router.js';
import * as Storage from './storage.js';

// ═══════════════════════════════════════════════════════════════
// 1. ÉTAT DU BOOT
// ═══════════════════════════════════════════════════════════════

let _booted = false;
let _locked = false;
let _lastHiddenAt = null;

const SCREEN_LABELS = {
    dossiers: 'Dossiers',
    relances: 'À relancer',
    stats: 'Statistiques',
    reglages: 'Réglages'
};

// ═══════════════════════════════════════════════════════════════
// 2. CHARGEMENT DES ÉCRANS
// ═══════════════════════════════════════════════════════════════

/**
 * Charge dynamiquement les 4 écrans principaux.
 * Chaque écran peut ne pas exister → fallback avec placeholder.
 */
async function loadScreens() {
    const screenDefs = [
        { id: 'dossiers', module: './screens/dossiers.js', exportName: 'renderDossiers' },
        { id: 'relances', module: './screens/relances.js', exportName: 'renderRelances' },
        { id: 'stats',    module: './screens/stats.js',    exportName: 'renderStats' },
        { id: 'reglages', module: './screens/reglages.js', exportName: 'renderReglages' }
    ];

    const renderers = {};

    await Promise.allSettled(
        screenDefs.map(async (def) => {
            try {
                const mod = await import(def.module);
                const fn = mod[def.exportName] || mod.default?.[def.exportName];
                if (typeof fn === 'function') {
                    renderers[def.id] = fn;
                } else {
                    console.warn(`[app] Écran "${def.id}" : export "${def.exportName}" manquant → placeholder`);
                    renderers[def.id] = () => renderScreenPlaceholder(def.id);
                }
            } catch (err) {
                console.warn(`[app] Impossible de charger "${def.id}":`, err?.message || err);
                renderers[def.id] = () => renderScreenPlaceholder(def.id);
            }
        })
    );

    return renderers;
}

/**
 * Placeholder pour les écrans pas encore développés.
 */
function renderScreenPlaceholder(screenId) {
    const section = document.getElementById(`screen-${screenId}`);
    if (!section) return;

    const label = SCREEN_LABELS[screenId] || screenId;

    section.innerHTML = `
        <div class="screen-header">
            <h1>${label}</h1>
            <div class="screen-subtitle">En construction…</div>
        </div>
        <div class="screen-body">
            ${UI.emptyState({
                icon: '🚧',
                title: 'Écran en construction',
                text: 'Cet écran sera disponible très bientôt.'
            })}
        </div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 3. ÉCRAN DE VERROUILLAGE (PIN)
// ═══════════════════════════════════════════════════════════════

/**
 * Tente de charger le module de verrouillage PIN.
 * Retourne le module si disponible, null sinon.
 */
async function loadLockModule() {
    try {
        const mod = await import('./screens/lock.js');
        if (typeof mod.initLock === 'function') return mod;
        return null;
    } catch {
        return null;
    }
}

/**
 * Vérifie si l'app doit être verrouillée au démarrage.
 * Retourne true si le verrouillage est actif (on attend l'unlock).
 */
async function checkPinAtStartup() {
    if (!Storage.isPinEnabled()) return false;

    const lockModule = await loadLockModule();
    if (!lockModule) {
        console.warn('[app] PIN activé mais écran de verrouillage indisponible → skip');
        return false;
    }

    _locked = true;

    const mainApp = document.getElementById('mainApp');
    if (mainApp) mainApp.hidden = true;

    lockModule.initLock({
        onUnlock: async () => {
            _locked = false;
            if (mainApp) mainApp.hidden = false;
            await continueBoot();
        }
    });

    return true;
}

// ═══════════════════════════════════════════════════════════════
// 4. FAB (bouton "+" flottant)
// ═══════════════════════════════════════════════════════════════

function createFab() {
    if (document.getElementById('fabBtn')) return;

    const fab = document.createElement('button');
    fab.id = 'fabBtn';
    fab.className = 'fab';
    fab.type = 'button';
    fab.setAttribute('aria-label', 'Nouveau dossier');
    fab.textContent = '+';

    fab.addEventListener('click', () => {
        try { if (navigator.vibrate) navigator.vibrate(8); } catch {}

        import('./screens/form.js').then(mod => {
            if (typeof mod.openForm === 'function') {
                mod.openForm(null);
            } else {
                UI.toast('Formulaire à venir', 'default');
            }
        }).catch(() => {
            UI.toast('Formulaire à venir', 'default');
        });
    });

    document.body.appendChild(fab);
}

/**
 * Affiche ou masque le FAB selon la route active.
 */
function updateFabVisibility(route) {
    const fab = document.getElementById('fabBtn');
    if (!fab) return;
    fab.hidden = !(route === 'dossiers' || route === 'relances');
}

// ═══════════════════════════════════════════════════════════════
// 5. SERVICE WORKER
// ═══════════════════════════════════════════════════════════════

async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
        console.log('[app] Service Worker non supporté');
        return;
    }

    try {
        const registration = await navigator.serviceWorker.register('./sw.js', {
            scope: './'
        });
        console.log('[app] SW enregistré, scope:', registration.scope);

        setInterval(() => {
            registration.update().catch(err => {
                console.warn('[app] SW update check:', err?.message);
            });
        }, 60 * 60 * 1000);
    } catch (err) {
        console.error('[app] Échec enregistrement SW:', err);
    }
}

// ═══════════════════════════════════════════════════════════════
// 6. ÉVÉNEMENTS GLOBAUX
// ═══════════════════════════════════════════════════════════════

function setupGlobalEvents() {
    // Online / Offline
    window.addEventListener('online', () => {
        UI.toast('Connexion rétablie', 'success');
    });
    window.addEventListener('offline', () => {
        UI.toast('Mode hors ligne', 'default');
    });

    // Visibilité (pour verrouillage automatique)
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            _lastHiddenAt = Date.now();
        } else {
            handleVisibilityRestore();
        }
    });

    // Échap : fermer les overlays (sauf confirmation gérée séparément)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const overlay = document.querySelector('.overlay:not([hidden])');
            if (overlay && overlay.id !== 'confirmOverlay') {
                UI.closeOverlay(overlay.id);
            }
        }
    });

    // Suivi des changements d'écran → visibilité du FAB
    State.on(EVENTS.SCREEN_CHANGED, ({ route }) => {
        updateFabVisibility(route);
    });
}

/**
 * Retour au premier plan après une période en arrière-plan.
 * Déclenche un verrouillage si nécessaire.
 */
async function handleVisibilityRestore() {
    if (!_lastHiddenAt) return;
    const elapsedMinutes = (Date.now() - _lastHiddenAt) / 1000 / 60;
    _lastHiddenAt = null;

    if (_locked) return;
    if (!Storage.isPinEnabled()) return;

    const delay = State.getSettings().delaiVerrouillageMinutes ?? 2;
    if (delay <= 0) return; // Verrouillage auto désactivé

    if (elapsedMinutes >= delay) {
        const lockModule = await loadLockModule();
        if (!lockModule) return;

        _locked = true;
        const mainApp = document.getElementById('mainApp');
        if (mainApp) mainApp.hidden = true;

        lockModule.initLock({
            onUnlock: () => {
                _locked = false;
                if (mainApp) mainApp.hidden = false;
                Router.refreshCurrentScreen();
            }
        });
    }
}

// ═══════════════════════════════════════════════════════════════
// 7. SÉQUENCE DE DÉMARRAGE
// ═══════════════════════════════════════════════════════════════

async function boot() {
    if (_booted) {
        console.warn('[app] Déjà démarré');
        return;
    }
    _booted = true;

    console.log(`[app] Démarrage de ${APP_NAME} v${APP_VERSION} (${APP_BUILD_DATE})`);

    // 1. Initialise l'état (charge IndexedDB + settings)
    try {
        const count = await State.init();
        console.log(`[app] État chargé : ${count} dossier(s)`);
    } catch (err) {
        console.error('[app] Erreur init état:', err);
        UI.toastError('Erreur de démarrage');
        return;
    }

    // 2. Vérifie si un PIN est activé
    const locked = await checkPinAtStartup();
    if (locked) {
        console.log('[app] En attente de déverrouillage PIN');
        return;
    }

    // 3. Suite du boot
    await continueBoot();
}

async function continueBoot() {
    // 1. Charge les écrans (dynamique + fallback)
    const screens = await loadScreens();
    console.log('[app] Écrans chargés :', Object.keys(screens));

    // 2. Init le routeur avec les renderers
    Router.initRouter(screens);

    // 3. Crée le FAB
    createFab();
    updateFabVisibility(Router.getCurrentRoute());

    // 4. Enregistre le SW
    registerServiceWorker();

    // 5. Branche les événements globaux
    setupGlobalEvents();

    // 6. Met à jour le badge de relances
    Router.refreshRelancesBadge();

    console.log('[app] Boot terminé ✓');
}

// ═══════════════════════════════════════════════════════════════
// 8. LANCEMENT
// ═══════════════════════════════════════════════════════════════

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
} else {
    boot();
}

// ═══════════════════════════════════════════════════════════════
// 9. DEBUG (accès depuis la console)
// ═══════════════════════════════════════════════════════════════

window.__app = {
    version: APP_VERSION,
    boot,
    State,
    Router,
    UI,
    Storage
};