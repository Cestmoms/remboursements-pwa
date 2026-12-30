/* ═══════════════════════════════════════════════════════════════
   SERVICE WORKER — Remboursements PWA
   Stratégie : cache-first avec mise à jour en arrière-plan
   ═══════════════════════════════════════════════════════════════ */

// ⚠️ IMPORTANT : à chaque fois que tu modifies un fichier de l'app
// (CSS, JS, HTML…), incrémente CACHE_VERSION (v1 → v2 → v3…) pour
// que les utilisateurs récupèrent la nouvelle version.
const CACHE_VERSION = 'v1';
const CACHE_NAME = `remboursements-pwa-${CACHE_VERSION}`;

// Liste des fichiers à précacher lors de l'installation du Service Worker.
// Tous les chemins sont relatifs à la racine du site (là où est sw.js).
const PRECACHE_URLS = [
    './',
    './index.html',
    './manifest.json',

    './css/base.css',
    './css/layout.css',
    './css/components.css',
    './css/forms.css',
    './css/screens.css',

    './js/app.js',
    './js/config.js',
    './js/utils.js',
    './js/storage.js',
    './js/state.js',
    './js/ui.js',
    './js/router.js',
    './js/carriers.js',
    './js/history.js',
    './js/attachment.js',
    './js/pin.js',

    './js/screens/lock.js',
    './js/screens/dossiers.js',
    './js/screens/relances.js',
    './js/screens/detail.js',
    './js/screens/form.js',
    './js/screens/stats.js',
    './js/screens/reglages.js',

    './assets/icons/icon.svg'
];

// ─────────────────────────────────────────────────────────────
// INSTALLATION : on télécharge tout et on met en cache
// ─────────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);

        // On télécharge chaque fichier un par un avec Promise.allSettled.
        // Comme ça, si un fichier manque (ex. une icône PNG pas encore créée),
        // l'installation n'échoue pas complètement.
        const results = await Promise.allSettled(
            PRECACHE_URLS.map(async (url) => {
                try {
                    const response = await fetch(url, { cache: 'reload' });
                    if (response && response.ok) {
                        await cache.put(url, response);
                    } else {
                        console.warn('[SW] Précache non-OK :', url, response && response.status);
                    }
                } catch (err) {
                    console.warn('[SW] Échec précache :', url, err);
                }
            })
        );

        const ok = results.filter(r => r.status === 'fulfilled').length;
        console.log(`[SW] Précache terminé : ${ok}/${PRECACHE_URLS.length} fichiers`);

        // Prendre le contrôle immédiatement (sans attendre la fermeture des onglets)
        await self.skipWaiting();
    })());
});

// ─────────────────────────────────────────────────────────────
// ACTIVATION : on supprime les anciens caches
// ─────────────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        const oldKeys = keys.filter(key => key !== CACHE_NAME);

        await Promise.all(oldKeys.map(key => {
            console.log('[SW] Suppression ancien cache :', key);
            return caches.delete(key);
        }));

        // Prendre le contrôle des pages ouvertes sans qu'elles aient à recharger
        await self.clients.claim();

        console.log('[SW] Activé, cache actif :', CACHE_NAME);
    })());
});

// ─────────────────────────────────────────────────────────────
// FETCH : intercepte chaque requête et sert depuis le cache
// ─────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
    const request = event.request;

    // On ne gère que les GET (les POST/PUT/DELETE ne sont pas cachables)
    if (request.method !== 'GET') return;

    // On ignore tout ce qui n'est pas sur notre origine (CDN, analytics…)
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Navigation (chargement de la page HTML) : network-first
    // → on essaie le réseau d'abord pour avoir la dernière version de l'app
    // → si hors-ligne, on sert index.html depuis le cache
    if (request.mode === 'navigate') {
        event.respondWith(networkFirstNavigation(request));
        return;
    }

    // Ressources (CSS, JS, images, manifest) : stale-while-revalidate
    // → on sert immédiatement le cache s'il existe
    // → on met à jour le cache en arrière-plan
    event.respondWith(staleWhileRevalidate(request));
});

// ─────────────────────────────────────────────────────────────
// STRATÉGIE 1 : navigation — network-first, fallback cache
// ─────────────────────────────────────────────────────────────
async function networkFirstNavigation(request) {
    const cache = await caches.open(CACHE_NAME);

    try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) {
            // On met à jour le cache avec la version fraîche
            cache.put(request, fresh.clone());
        }
        return fresh;
    } catch (err) {
        // Hors-ligne → on tente de servir la page depuis le cache
        console.warn('[SW] Navigation hors-ligne, fallback cache');

        const cached =
            await cache.match(request) ||
            await cache.match('./index.html') ||
            await cache.match('./');

        if (cached) return cached;

        // Vraiment rien en cache (premier lancement hors-ligne ?)
        return new Response(
            `<!DOCTYPE html>
            <html lang="fr"><head><meta charset="utf-8">
            <title>Hors ligne</title>
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <style>
                body { font-family: -apple-system, sans-serif; background:#0b0e14;
                       color:#f0f0f5; display:flex; align-items:center;
                       justify-content:center; height:100vh; margin:0;
                       text-align:center; padding:20px; }
                h1 { font-size:1.2rem; margin-bottom:8px; }
                p { color:#b0b8c5; font-size:0.9rem; }
            </style></head>
            <body><div>
                <h1>📡 Hors ligne</h1>
                <p>Cette page n'est pas encore disponible hors connexion.</p>
            </div></body></html>`,
            {
                status: 503,
                headers: { 'Content-Type': 'text/html; charset=utf-8' }
            }
        );
    }
}

// ─────────────────────────────────────────────────────────────
// STRATÉGIE 2 : assets — stale-while-revalidate
// ─────────────────────────────────────────────────────────────
async function staleWhileRevalidate(request) {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    // On lance toujours une requête réseau en arrière-plan
    const networkPromise = fetch(request)
        .then((response) => {
            if (response && response.ok) {
                cache.put(request, response.clone());
            }
            return response;
        })
        .catch(() => null);

    // Si on a une version en cache, on la sert immédiatement
    // (la mise à jour se fera en arrière-plan pour la prochaine fois)
    if (cached) {
        // On ignore l'erreur éventuelle du networkPromise
        networkPromise.catch(() => {});
        return cached;
    }

    // Sinon, on attend le réseau
    const fresh = await networkPromise;
    if (fresh) return fresh;

    // Ni cache ni réseau → erreur
    return new Response('Hors ligne — ressource indisponible.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
}

// ─────────────────────────────────────────────────────────────
// MESSAGE : permet à la page de forcer l'activation d'une nouvelle version
// ─────────────────────────────────────────────────────────────
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        console.log('[SW] SKIP_WAITING reçu → activation immédiate');
        self.skipWaiting();
    }

    if (event.data && event.data.type === 'CLEAR_CACHE') {
        event.waitUntil((async () => {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
            console.log('[SW] Tous les caches supprimés');
        })());
    }
});