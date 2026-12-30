/* ═══════════════════════════════════════════════════════════════
   UTILS.JS — Fonctions utilitaires réutilisables
   Aucune dépendance externe, aucun état global
   ═══════════════════════════════════════════════════════════════ */

// ─────────────────────────────────────────────────────────────
// 1. GÉNÉRATION D'ID
// ─────────────────────────────────────────────────────────────

/**
 * Génère un ID unique pour un dossier.
 * Format : r_<timestamp base36>_<random 6 chars>
 * Ex : r_mq9rjqp4_wyz98n
 */
export function genId() {
    const ts = Date.now().toString(36);
    const rand = Math.random().toString(36).slice(2, 8);
    return `r_${ts}_${rand}`;
}

/**
 * Génère un UUID v4 simple (pour usage interne).
 */
export function genUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

// ─────────────────────────────────────────────────────────────
// 2. FORMATAGE DE DATE
// ─────────────────────────────────────────────────────────────

/**
 * Convertit une Date en string ISO court "YYYY-MM-DD".
 * Utilisé pour stocker les dates dans les dossiers.
 */
export function dateToISO(date) {
    if (!date) return '';
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const j = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${j}`;
}

/**
 * Convertit une string ISO "YYYY-MM-DD" en objet Date local.
 * ⚠️ On force midi (12:00) pour éviter les décalages de fuseau horaire.
 */
export function isoToDate(iso) {
    if (!iso) return null;
    const [y, m, j] = iso.split('-').map(Number);
    if (!y || !m || !j) return null;
    return new Date(y, m - 1, j, 12, 0, 0);
}

/**
 * Formate une date ISO en français : "30/12/2026"
 */
export function formatDate(iso) {
    if (!iso) return '—';
    const d = isoToDate(iso);
    if (!d) return '—';
    return d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });
}

/**
 * Formate une date ISO en version longue : "30 décembre 2026"
 */
export function formatDateLong(iso) {
    if (!iso) return '—';
    const d = isoToDate(iso);
    if (!d) return '—';
    return d.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

/**
 * Formate une date ISO en version relative : "Aujourd'hui", "Hier",
 * "Il y a 3 jours", "Dans 5 jours", etc.
 */
export function formatDateRelative(iso) {
    if (!iso) return '—';
    const d = isoToDate(iso);
    if (!d) return '—';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(d);
    target.setHours(0, 0, 0, 0);

    const diffJours = Math.round((target - today) / (1000 * 60 * 60 * 24));

    if (diffJours === 0) return 'Aujourd\'hui';
    if (diffJours === 1) return 'Demain';
    if (diffJours === -1) return 'Hier';
    if (diffJours > 1) return `Dans ${diffJours} jours`;
    if (diffJours < -1) return `Il y a ${Math.abs(diffJours)} jours`;

    return formatDate(iso);
}

/**
 * Retourne le nombre de jours écoulés depuis une date ISO.
 * (positif = dans le passé, négatif = dans le futur)
 */
export function joursDepuis(iso) {
    if (!iso) return 0;
    const d = isoToDate(iso);
    if (!d) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(d);
    target.setHours(0, 0, 0, 0);
    return Math.round((today - target) / (1000 * 60 * 60 * 24));
}

/**
 * Retourne la date ISO d'aujourd'hui.
 */
export function todayISO() {
    return dateToISO(new Date());
}

/**
 * Retourne la date ISO d'il y a N jours.
 */
export function joursAvantISO(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return dateToISO(d);
}

// ─────────────────────────────────────────────────────────────
// 3. FORMATAGE DE MONTANT
// ─────────────────────────────────────────────────────────────

/**
 * Formate un montant en français : "1 234,56 €"
 */
export function formatMontant(montant, devise = 'EUR') {
    const n = Number(montant);
    if (!isFinite(n)) return '0,00 €';

    try {
        return new Intl.NumberFormat('fr-FR', {
            style: 'currency',
            currency: devise,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(n);
    } catch {
        // Fallback si devise inconnue
        return n.toFixed(2).replace('.', ',') + ' ' + devise;
    }
}

/**
 * Formate un montant sans le symbole : "1 234,56"
 */
export function formatMontantSansSymbole(montant) {
    const n = Number(montant);
    if (!isFinite(n)) return '0,00';
    return new Intl.NumberFormat('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(n);
}

/**
 * Parse un montant saisi par l'utilisateur (accepte virgule ou point).
 * Retourne un Number ou NaN.
 */
export function parseMontant(input) {
    if (input === null || input === undefined) return NaN;
    const s = String(input).trim().replace(',', '.').replace(/\s/g, '');
    if (s === '') return NaN;
    return Number(s);
}

/**
 * Retourne le symbole d'une devise.
 */
export function getSymboleDevise(code) {
    const map = {
        'EUR': '€',
        'USD': '$',
        'GBP': '£',
        'CHF': 'CHF',
        'XOF': 'CFA'
    };
    return map[code] || code;
}

// ─────────────────────────────────────────────────────────────
// 4. ÉCHAPPEMENT / SÉCURITÉ
// ─────────────────────────────────────────────────────────────

/**
 * Échappe les caractères HTML dangereux.
 * À utiliser SYSTÉMATIQUEMENT avant d'injecter une valeur
 * utilisateur dans innerHTML.
 */
export function esc(str) {
    if (str === null || str === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
}

/**
 * Échappe pour un attribut HTML (plus strict : échappe aussi " et ').
 */
export function escAttr(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// ─────────────────────────────────────────────────────────────
// 5. DEBOUNCE / THROTTLE
// ─────────────────────────────────────────────────────────────

/**
 * Renvoie une fonction qui ne s'exécute qu'après un délai
 * sans nouvel appel. Utile pour la recherche, le resize…
 */
export function debounce(fn, delay = 150) {
    let timer = null;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

/**
 * Renvoie une fonction qui s'exécute au maximum une fois
 * par intervalle de temps (utile pour le scroll).
 */
export function throttle(fn, interval = 100) {
    let last = 0;
    return function (...args) {
        const now = Date.now();
        if (now - last >= interval) {
            last = now;
            fn.apply(this, args);
        }
    };
}

// ─────────────────────────────────────────────────────────────
// 6. CLONE / COMPARAISON
// ─────────────────────────────────────────────────────────────

/**
 * Deep clone simple (JSON-safe).
 * ⚠️ Ne clone pas les fonctions, Date, Map, Set…
 * Pour nos données (objets plats + tableaux), c'est suffisant.
 */
export function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    return JSON.parse(JSON.stringify(obj));
}

/**
 * Compare deux objets (deep equality, JSON-safe).
 */
export function deepEqual(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

// ─────────────────────────────────────────────────────────────
// 7. MANIPULATION DOM
// ─────────────────────────────────────────────────────────────

/**
 * Sélecteur court : $('.foo') = document.querySelector('.foo')
 */
export function $(selector, context = document) {
    return context.querySelector(selector);
}

/**
 * Sélecteur multiple : $$('.foo') = [...document.querySelectorAll('.foo')]
 */
export function $$(selector, context = document) {
    return Array.from(context.querySelectorAll(selector));
}

/**
 * Crée un élément DOM avec attributs et enfants.
 * Ex : el('div', { class: 'card', 'data-id': '123' }, 'Hello')
 */
export function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
        if (val === null || val === undefined || val === false) continue;
        if (key === 'class' || key === 'className') {
            node.className = val;
        } else if (key === 'style' && typeof val === 'object') {
            Object.assign(node.style, val);
        } else if (key.startsWith('on') && typeof val === 'function') {
            node.addEventListener(key.slice(2).toLowerCase(), val);
        } else if (key === 'html') {
            node.innerHTML = val;
        } else if (key === 'text') {
            node.textContent = val;
        } else if (val === true) {
            node.setAttribute(key, '');
        } else {
            node.setAttribute(key, val);
        }
    }
    for (const child of children.flat()) {
        if (child === null || child === undefined) continue;
        if (child instanceof Node) {
            node.appendChild(child);
        } else {
            node.appendChild(document.createTextNode(String(child)));
        }
    }
    return node;
}

/**
 * Vide un élément de tous ses enfants.
 */
export function clearEl(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
}

/**
 * Remplace le contenu HTML d'un élément.
 */
export function setHTML(node, html) {
    if (!node) return;
    node.innerHTML = html;
}

// ─────────────────────────────────────────────────────────────
// 8. VALIDATION
// ─────────────────────────────────────────────────────────────

/**
 * Vérifie qu'une chaîne n'est pas vide (après trim).
 */
export function nonVide(s) {
    return typeof s === 'string' && s.trim().length > 0;
}

/**
 * Vérifie qu'un montant est un nombre positif fini.
 */
export function montantValide(m) {
    return typeof m === 'number' && isFinite(m) && m >= 0;
}

/**
 * Vérifie qu'une date ISO est valide (format YYYY-MM-DD).
 */
export function dateValide(iso) {
    if (!iso || typeof iso !== 'string') return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const d = isoToDate(iso);
    return d !== null && !isNaN(d.getTime());
}

/**
 * Tronque une chaîne à N caractères avec "…".
 */
export function tronquer(str, max = 40) {
    if (!str) return '';
    const s = String(str);
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

// ─────────────────────────────────────────────────────────────
// 9. TABLEAUX
// ─────────────────────────────────────────────────────────────

/**
 * Groupe un tableau par une fonction de clé.
 * Ex : groupBy(items, r => r.statut)
 * → { en_cours: [...], en_attente: [...] }
 */
export function groupBy(arr, keyFn) {
    return arr.reduce((acc, item) => {
        const key = keyFn(item);
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
    }, {});
}

/**
 * Somme des valeurs d'un tableau.
 */
export function sum(arr, fn = x => x) {
    return arr.reduce((s, item) => s + (Number(fn(item)) || 0), 0);
}

/**
 * Retourne un élément aléatoire d'un tableau.
 */
export function randomItem(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Mélange un tableau (Fisher-Yates).
 */
export function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// ─────────────────────────────────────────────────────────────
// 10. STOCKAGE / FICHIERS
// ─────────────────────────────────────────────────────────────

/**
 * Lit un fichier comme texte (retourne une Promise<string>).
 */
export function lireFichierTexte(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = () => reject(new Error('Erreur lecture fichier'));
        reader.readAsText(file);
    });
}

/**
 * Lit un fichier comme DataURL (base64). Utile pour les photos.
 */
export function lireFichierDataURL(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = () => reject(new Error('Erreur lecture fichier'));
        reader.readAsDataURL(file);
    });
}

/**
 * Déclenche le téléchargement d'un texte comme fichier.
 */
export function telechargerFichier(contenu, nomFichier, mime = 'application/json') {
    const blob = new Blob([contenu], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomFichier;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Formate une taille en octets en string lisible : "1,2 Mo"
 */
export function formatTaille(octets) {
    if (!octets) return '0 o';
    if (octets < 1024) return `${octets} o`;
    if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(1).replace('.', ',')} Ko`;
    return `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

// ─────────────────────────────────────────────────────────────
// 11. DIVERS
// ─────────────────────────────────────────────────────────────

/**
 * Attend N millisecondes (Promise).
 */
export function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Retourne une promesse résolue dans un délai max, ou rejetée.
 * Utile pour les opérations réseau avec timeout.
 */
export function avecTimeout(promise, ms, message = 'Timeout') {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms))
    ]);
}

/**
 * Génère un nombre aléatoire entier entre min et max (inclus).
 */
export function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Convertit un booléen en string "oui"/"non".
 */
export function ouiNon(b) {
    return b ? 'oui' : 'non';
}

/**
 * Capitalise la première lettre d'une chaîne.
 */
export function capitalize(s) {
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Pluriel simple : pluriel(2, "jour") → "2 jours", pluriel(1, "jour") → "1 jour"
 */
export function pluriel(n, mot, suffixe = 's') {
    return `${n} ${mot}${n > 1 ? suffixe : ''}`;
}

/**
 * Récupère un paramètre de l'URL hash (#relances?foo=bar → foo=bar).
 */
export function getHashParam(name) {
    const hash = window.location.hash.slice(1); // enlève le #
    const [path, query] = hash.split('?');
    if (!query) return null;
    const params = new URLSearchParams(query);
    return params.get(name);
}

/**
 * Retourne la route actuelle depuis le hash (#dossiers, #relances…).
 */
export function getHashRoute() {
    const hash = window.location.hash.slice(1);
    return hash.split('?')[0] || 'dossiers';
}

/**
 * Navigue vers une route (met à jour le hash).
 */
export function setHashRoute(route) {
    if (getHashRoute() === route) return;
    window.location.hash = route;
}

/**
 * Vérifie si l'app est installée en mode standalone (écran d'accueil iOS).
 */
export function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches ||
           window.navigator.standalone === true;
}

/**
 * Vérifie si l'appareil est un iPhone/iPad.
 */
export function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
           (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * Vérifie si on est en ligne.
 */
export function isOnline() {
    return navigator.onLine !== false;
}