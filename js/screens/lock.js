/* ═══════════════════════════════════════════════════════════════
   LOCK.JS — Écran de verrouillage PIN
   Pavé numérique, points de progression, blocage temporaire
   ═══════════════════════════════════════════════════════════════ */

import * as PIN from '../pin.js';

// ═══════════════════════════════════════════════════════════════
// 1. ÉTAT INTERNE
// ═══════════════════════════════════════════════════════════════

let _onUnlock = null;       // callback appelé après déverrouillage
let _buffer = '';           // chiffres saisis
let _isBlocked = false;     // pavé désactivé pendant le blocage
let _blockedTimer = null;   // interval du compte à rebours
let _initialized = false;   // pour n'attacher les listeners qu'une fois

const PIN_LENGTH = 4;

// ═══════════════════════════════════════════════════════════════
// 2. RENDU HTML
// ═══════════════════════════════════════════════════════════════

/**
 * Construit le HTML complet de l'écran de verrouillage.
 */
function renderLockScreen(container) {
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9]
        .map(n => `<button type="button" class="lock-key" data-digit="${n}">${n}</button>`)
        .join('');

    container.innerHTML = `
        <div class="lock-brand" style="margin-bottom:24px;">
            <div class="lock-icon">🔒</div>
            <h2>Code PIN</h2>
            <div class="lock-subtitle" style="margin-bottom:0;">
                Entrez votre code à 4 chiffres
            </div>
        </div>

        <div class="lock-dots" id="lockDots">
            <div class="lock-dot"></div>
            <div class="lock-dot"></div>
            <div class="lock-dot"></div>
            <div class="lock-dot"></div>
        </div>

        <div class="lock-pad" id="lockPad">
            ${digits}
            <button type="button" class="lock-key lock-key-empty" disabled></button>
            <button type="button" class="lock-key" data-digit="0">0</button>
            <button type="button" class="lock-key lock-key-delete"
                    data-action="delete" aria-label="Effacer">⌫</button>
        </div>

        <div class="lock-error" id="lockError"></div>
    `;
}

// ═══════════════════════════════════════════════════════════════
// 3. MISE À JOUR VISUELLE
// ═══════════════════════════════════════════════════════════════

/**
 * Met à jour les points (remplis selon _buffer.length).
 */
function updateDots() {
    const dots = document.querySelectorAll('#lockDots .lock-dot');
    dots.forEach((dot, i) => {
        dot.classList.toggle('filled', i < _buffer.length);
    });
}

/**
 * Déclenche l'animation "shake" sur les points.
 */
function shakeDots() {
    const dots = document.getElementById('lockDots');
    if (!dots) return;
    dots.classList.add('shake');
    setTimeout(() => dots.classList.remove('shake'), 400);
}

/**
 * Met à jour le message d'erreur.
 */
function updateError(msg) {
    const el = document.getElementById('lockError');
    if (el) el.textContent = msg || '';
}

/**
 * Active/désactive visuellement le pavé.
 */
function setPadDisabled(disabled) {
    const pad = document.getElementById('lockPad');
    if (!pad) return;
    pad.style.opacity = disabled ? '0.4' : '';
    pad.style.pointerEvents = disabled ? 'none' : '';
}

// ═══════════════════════════════════════════════════════════════
// 4. SAISIE
// ═══════════════════════════════════════════════════════════════

/**
 * Ajoute un chiffre au buffer.
 */
function addDigit(digit) {
    if (_isBlocked) return;
    if (_buffer.length >= PIN_LENGTH) return;

    _buffer += String(digit);
    haptic(8);
    updateDots();

    // Auto-submit dès le 4ᵉ chiffre
    if (_buffer.length === PIN_LENGTH) {
        // Petit délai pour que le 4ᵉ point s'affiche avant le résultat
        setTimeout(submitPin, 120);
    }
}

/**
 * Efface le dernier chiffre.
 */
function deleteLastDigit() {
    if (_isBlocked) return;
    if (_buffer.length === 0) return;

    _buffer = _buffer.slice(0, -1);
    haptic(6);
    updateDots();
}

/**
 * Soumet le PIN saisi à la vérification.
 */
function submitPin() {
    if (_isBlocked) return;
    if (_buffer.length !== PIN_LENGTH) return;

    const result = PIN.verify(_buffer);

    // ─── PIN correct ────────────────────────────────────────
    if (result.success) {
        PIN.markSessionUnlocked();
        _buffer = '';
        updateDots();
        updateError('');

        // Cache l'écran de verrouillage
        const lockScreen = document.getElementById('lockScreen');
        if (lockScreen) lockScreen.hidden = true;

        // Notifie app.js
        if (typeof _onUnlock === 'function') {
            _onUnlock();
        }
        return;
    }

    // ─── PIN incorrect ──────────────────────────────────────
    const message = PIN.getErrorMessage(result);
    updateError(message);
    shakeDots();
    haptic(40);

    _buffer = '';
    updateDots();

    // Si bloqué → lance le compte à rebours
    if (result.blocked) {
        startBlockCountdown(result.remainingSeconds);
    }
}

// ═══════════════════════════════════════════════════════════════
// 5. COMPTE À REBOURS DE BLOCAGE
// ═══════════════════════════════════════════════════════════════

/**
 * Démarre le compte à rebours visuel pendant le blocage.
 * @param {number} seconds — durée initiale
 */
function startBlockCountdown(seconds) {
    clearBlockedTimer();
    _isBlocked = true;
    setPadDisabled(true);

    const endTime = Date.now() + seconds * 1000;

    const tick = () => {
        const remainingMs = endTime - Date.now();

        if (remainingMs <= 0) {
            _isBlocked = false;
            setPadDisabled(false);
            updateError('');
            clearBlockedTimer();
            return;
        }

        const remainingSec = Math.ceil(remainingMs / 1000);
        updateError(
            `Trop de tentatives. Réessayez dans ${PIN.formatBlocage(remainingSec)}`
        );
    };

    tick();
    _blockedTimer = setInterval(tick, 250);
}

/**
 * Arrête le compte à rebours.
 */
function clearBlockedTimer() {
    if (_blockedTimer) {
        clearInterval(_blockedTimer);
        _blockedTimer = null;
    }
}

// ═══════════════════════════════════════════════════════════════
// 6. FEEDBACK HAPTIQUE
// ═══════════════════════════════════════════════════════════════

function haptic(ms = 8) {
    try {
        if (navigator.vibrate) navigator.vibrate(ms);
    } catch {
        // no-op sur iOS
    }
}

// ═══════════════════════════════════════════════════════════════
// 7. ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════════

/**
 * Gère les clics sur le pavé (délégation).
 */
function onPadClick(e) {
    const btn = e.target.closest('.lock-key');
    if (!btn) return;
    if (btn.disabled) return;
    if (_isBlocked) return;

    if (btn.dataset.action === 'delete') {
        deleteLastDigit();
    } else if (btn.dataset.digit) {
        addDigit(btn.dataset.digit);
    }
}

/**
 * Gère les touches physiques du clavier (desktop).
 */
function onKeyDown(e) {
    if (_isBlocked) return;
    if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        addDigit(e.key);
    } else if (e.key === 'Backspace') {
        e.preventDefault();
        deleteLastDigit();
    }
}

/**
 * Attache les listeners (une seule fois).
 */
function attachListeners() {
    if (_initialized) return;

    const lockScreen = document.getElementById('lockScreen');
    if (!lockScreen) return;

    // Délégation sur le pavé (les boutons sont recréés à chaque render)
    lockScreen.addEventListener('click', (e) => {
        const pad = e.target.closest('#lockPad');
        if (pad) onPadClick(e);
    });

    // Clavier physique
    document.addEventListener('keydown', onKeyDown);

    _initialized = true;
}

// ═══════════════════════════════════════════════════════════════
// 8. INITIALISATION (appelée par app.js)
// ═══════════════════════════════════════════════════════════════

/**
 * Affiche l'écran de verrouillage et attend le PIN.
 * @param {object} options
 * @param {Function} options.onUnlock — appelé quand le PIN est correct
 */
export function initLock({ onUnlock } = {}) {
    _onUnlock = onUnlock || (() => {});
    _buffer = '';
    _isBlocked = false;

    clearBlockedTimer();

    const lockScreen = document.getElementById('lockScreen');
    if (!lockScreen) {
        console.warn('[lock] #lockScreen introuvable');
        return;
    }

    // Si le PIN n'est pas activé → on déverrouille directement
    if (!PIN.isEnabled()) {
        lockScreen.hidden = true;
        if (typeof _onUnlock === 'function') _onUnlock();
        return;
    }

    // Rend l'écran + affiche
    renderLockScreen(lockScreen);
    lockScreen.hidden = false;

    // Attache les listeners (une seule fois)
    attachListeners();

    // Remet les points à zéro + efface les erreurs
    updateDots();
    updateError('');

    // Si déjà bloqué (tentatives précédentes) → compte à rebours
    const state = PIN.getLockState();
    if (state.blocked) {
        startBlockCountdown(state.remainingSeconds);
    } else {
        setPadDisabled(false);
    }

    console.log('[lock] Écran de verrouillage affiché');
}

// ═══════════════════════════════════════════════════════════════
// 9. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    initLock
};