/* ═══════════════════════════════════════════════════════════════
   PIN.JS — Logique métier du code PIN
   Vérification, tentatives, blocage temporaire, session
   ═══════════════════════════════════════════════════════════════ */

import { LIMITES } from './config.js';
import * as Storage from './storage.js';

// ═══════════════════════════════════════════════════════════════
// 1. CLÉS DE STOCKAGE (localStorage — tentatives / blocage)
// ═══════════════════════════════════════════════════════════════

const ATTEMPTS_KEY = 'remb_v1_pin_attempts';
const BLOCKED_UNTIL_KEY = 'remb_v1_pin_blocked_until';

// ═══════════════════════════════════════════════════════════════
// 2. ÉTAT DE SESSION (en mémoire uniquement)
// ═══════════════════════════════════════════════════════════════

let _sessionUnlocked = false;

/**
 * Marque la session comme déverrouillée.
 * Appelé après un PIN correct.
 */
export function markSessionUnlocked() {
    _sessionUnlocked = true;
}

/**
 * Marque la session comme verrouillée.
 * Appelé lors du verrouillage auto ou du démarrage.
 */
export function markSessionLocked() {
    _sessionUnlocked = false;
}

/**
 * Vrai si la session a été déverrouillée dans ce lancement d'app.
 */
export function isSessionUnlocked() {
    return _sessionUnlocked;
}

// ═══════════════════════════════════════════════════════════════
// 3. ACTIVATION / DÉSACTIVATION
// ═══════════════════════════════════════════════════════════════

/**
 * Vrai si un PIN est activé.
 */
export function isEnabled() {
    return Storage.isPinEnabled();
}

/**
 * Vérifie qu'un PIN respecte le format (4 chiffres exactement).
 */
export function isValidPinFormat(pin) {
    return /^\d{4}$/.test(String(pin));
}

/**
 * Active le PIN (premier lancement ou réactivation).
 * @throws si le format est invalide
 */
export function enablePin(pin) {
    if (!isValidPinFormat(pin)) {
        throw new Error('Le PIN doit contenir exactement 4 chiffres');
    }
    Storage.setPin(pin);
    resetAttempts();
    markSessionUnlocked();
    return true;
}

/**
 * Désactive le PIN (nécessite le PIN actuel).
 * @throws si le PIN actuel est incorrect
 */
export function disablePin(currentPin) {
    if (!isEnabled()) return true;

    const result = verify(currentPin);
    if (!result.success) {
        throw new Error('PIN actuel incorrect');
    }

    Storage.clearPin();
    resetAttempts();
    markSessionUnlocked();
    return true;
}

/**
 * Change le PIN (nécessite l'ancien + nouveau).
 * @throws si l'ancien est incorrect ou le nouveau mal formé
 */
export function changePin(oldPin, newPin) {
    if (!isValidPinFormat(newPin)) {
        throw new Error('Le nouveau PIN doit contenir exactement 4 chiffres');
    }

    const result = verify(oldPin);
    if (!result.success) {
        throw new Error('PIN actuel incorrect');
    }

    Storage.setPin(newPin);
    resetAttempts();
    return true;
}

// ═══════════════════════════════════════════════════════════════
// 4. TENTATIVES ET BLOCAGE
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne le nombre de tentatives échouées actuelles.
 */
export function getAttempts() {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    const n = Number(raw);
    return isFinite(n) && n > 0 ? n : 0;
}

/**
 * Retourne les infos de blocage :
 * { blocked: boolean, remainingSeconds: number }
 */
export function getBlockInfo() {
    const raw = localStorage.getItem(BLOCKED_UNTIL_KEY);
    if (!raw) return { blocked: false, remainingSeconds: 0 };

    const untilMs = Number(raw);
    if (!isFinite(untilMs)) {
        localStorage.removeItem(BLOCKED_UNTIL_KEY);
        return { blocked: false, remainingSeconds: 0 };
    }

    const now = Date.now();
    if (now >= untilMs) {
        // Blocage expiré → on nettoie
        localStorage.removeItem(BLOCKED_UNTIL_KEY);
        return { blocked: false, remainingSeconds: 0 };
    }

    return {
        blocked: true,
        remainingSeconds: Math.ceil((untilMs - now) / 1000)
    };
}

/**
 * Vrai si l'app est actuellement bloquée (trop de tentatives).
 */
export function isBlocked() {
    return getBlockInfo().blocked;
}

/**
 * Réinitialise les tentatives et le blocage.
 */
export function resetAttempts() {
    localStorage.removeItem(ATTEMPTS_KEY);
    localStorage.removeItem(BLOCKED_UNTIL_KEY);
}

/**
 * Incrémente les tentatives échouées et déclenche un blocage
 * si le seuil est atteint.
 * @private
 */
function incrementAttempts() {
    const n = getAttempts() + 1;
    localStorage.setItem(ATTEMPTS_KEY, String(n));

    if (n >= LIMITES.PIN_MAX_TENTATIVES) {
        const untilMs = Date.now() + LIMITES.PIN_BLOCAGE_SECONDES * 1000;
        localStorage.setItem(BLOCKED_UNTIL_KEY, String(untilMs));
        return {
            attempts: n,
            blocked: true,
            remainingSeconds: LIMITES.PIN_BLOCAGE_SECONDES
        };
    }

    return { attempts: n, blocked: false, remainingSeconds: 0 };
}

// ═══════════════════════════════════════════════════════════════
// 5. VÉRIFICATION
// ═══════════════════════════════════════════════════════════════

/**
 * Vérifie un PIN saisi.
 * 
 * Retourne un objet :
 * {
 *   success: boolean,          // PIN correct
 *   blocked: boolean,          // bloqué après trop de tentatives
 *   remainingSeconds: number,  // temps restant si bloqué
 *   attemptsLeft: number       // tentatives restantes avant blocage
 * }
 */
export function verify(pin) {
    // 1. Vérifie d'abord si l'app est bloquée
    const block = getBlockInfo();
    if (block.blocked) {
        return {
            success: false,
            blocked: true,
            remainingSeconds: block.remainingSeconds,
            attemptsLeft: 0
        };
    }

    // 2. Si le PIN n'est pas activé → considéré comme valide
    if (!isEnabled()) {
        markSessionUnlocked();
        return {
            success: true,
            blocked: false,
            remainingSeconds: 0,
            attemptsLeft: LIMITES.PIN_MAX_TENTATIVES
        };
    }

    // 3. Vérifie le PIN
    const valide = Storage.verifyPin(pin);

    if (valide) {
        resetAttempts();
        markSessionUnlocked();
        return {
            success: true,
            blocked: false,
            remainingSeconds: 0,
            attemptsLeft: LIMITES.PIN_MAX_TENTATIVES
        };
    }

    // 4. PIN incorrect → on incrémente les tentatives
    const inc = incrementAttempts();
    return {
        success: false,
        blocked: inc.blocked,
        remainingSeconds: inc.remainingSeconds,
        attemptsLeft: Math.max(0, LIMITES.PIN_MAX_TENTATIVES - inc.attempts)
    };
}

// ═══════════════════════════════════════════════════════════════
// 6. HELPERS D'AFFICHAGE
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne un message d'erreur lisible pour l'utilisateur
 * à partir du résultat de verify().
 */
export function getErrorMessage(result) {
    if (!result || result.success) return '';

    if (result.blocked) {
        const s = result.remainingSeconds || 0;
        if (s > 60) {
            const min = Math.ceil(s / 60);
            return `Trop de tentatives. Réessayez dans ${min} min`;
        }
        return `Trop de tentatives. Réessayez dans ${s} s`;
    }

    if (result.attemptsLeft <= 0) {
        return 'Trop de tentatives';
    }

    if (result.attemptsLeft === 1) {
        return 'PIN incorrect — 1 tentative restante';
    }

    return `PIN incorrect — ${result.attemptsLeft} tentatives restantes`;
}

/**
 * Formate le temps de blocage restant : "29 s", "1 min 12 s".
 */
export function formatBlocage(seconds) {
    if (!seconds || seconds <= 0) return '';
    if (seconds < 60) return `${seconds} s`;
    const min = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s > 0 ? `${min} min ${s} s` : `${min} min`;
}

// ═══════════════════════════════════════════════════════════════
// 7. ÉTAT COMPLET (pour l'écran de verrouillage)
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne un état complet pour l'écran lock.js.
 */
export function getLockState() {
    const block = getBlockInfo();
    const attempts = getAttempts();
    return {
        enabled: isEnabled(),
        unlocked: isSessionUnlocked(),
        blocked: block.blocked,
        remainingSeconds: block.remainingSeconds,
        attempts: attempts,
        attemptsLeft: Math.max(0, LIMITES.PIN_MAX_TENTATIVES - attempts)
    };
}

// ═══════════════════════════════════════════════════════════════
// 8. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    // Session
    markSessionUnlocked,
    markSessionLocked,
    isSessionUnlocked,
    // Activation
    isEnabled,
    isValidPinFormat,
    enablePin,
    disablePin,
    changePin,
    // Tentatives / blocage
    getAttempts,
    getBlockInfo,
    isBlocked,
    resetAttempts,
    // Vérification
    verify,
    // Helpers
    getErrorMessage,
    formatBlocage,
    getLockState
};