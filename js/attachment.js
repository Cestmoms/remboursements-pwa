/* ═══════════════════════════════════════════════════════════════
   ATTACHMENT.JS — Compression et gestion des photos jointes
   Redimensionnement canvas + JPEG qualité 0.7 + validation
   ═══════════════════════════════════════════════════════════════ */

import { LIMITES } from './config.js';
import { esc, escAttr, lireFichierDataURL, formatTaille, genId } from './utils.js';

// ═══════════════════════════════════════════════════════════════
// 1. VALIDATION
// ═══════════════════════════════════════════════════════════════

const TYPES_IMAGE_ACCEPTES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif'
];

/**
 * Vérifie qu'un fichier est bien une image supportée.
 */
export function isImageValide(file) {
    if (!file) return false;
    const type = (file.type || '').toLowerCase();
    if (TYPES_IMAGE_ACCEPTES.includes(type)) return true;

    // Certains navigateurs ne renseignent pas le MIME → on regarde l'extension
    const nom = (file.name || '').toLowerCase();
    return /\.(jpg|jpeg|png|webp|heic|heif)$/.test(nom);
}

/**
 * Vérifie qu'on peut encore ajouter des photos.
 */
export function peutAjouterPhoto(photosActuelles) {
    const n = Array.isArray(photosActuelles) ? photosActuelles.length : 0;
    return n < LIMITES.MAX_PHOTOS;
}

// ═══════════════════════════════════════════════════════════════
// 2. COMPRESSION (canvas)
// ═══════════════════════════════════════════════════════════════

/**
 * Charge une image depuis un File/Blob et retourne un HTMLImageElement.
 */
function chargerImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();

        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Impossible de charger l\'image'));
        };
        img.src = url;
    });
}

/**
 * Calcule les nouvelles dimensions en conservant le ratio.
 * Le côté le plus long est limité à maxDimension.
 */
function calculerDimensions(srcWidth, srcHeight, maxDimension) {
    if (srcWidth <= maxDimension && srcHeight <= maxDimension) {
        return { width: srcWidth, height: srcHeight };
    }

    let ratio;
    if (srcWidth > srcHeight) {
        ratio = maxDimension / srcWidth;
    } else {
        ratio = maxDimension / srcHeight;
    }

    return {
        width: Math.round(srcWidth * ratio),
        height: Math.round(srcHeight * ratio)
    };
}

/**
 * Compresse un fichier image en DataURL JPEG.
 * 
 * @param {File} file — fichier original
 * @param {object} [options]
 * @param {number} [options.maxDimension] — côté le plus long max (défaut 1000)
 * @param {number} [options.qualite] — qualité JPEG 0..1 (défaut 0.7)
 * @returns {Promise<object>} { dataUrl, width, height, taille, originalTaille }
 */
export async function compresserImage(file, options = {}) {
    if (!isImageValide(file)) {
        throw new Error('Format d\'image non supporté');
    }

    const maxDimension = options.maxDimension ?? LIMITES.PHOTO_MAX_DIMENSION;
    const qualite = options.qualite ?? LIMITES.PHOTO_QUALITE;

    // 1. Charge l'image
    const img = await chargerImage(file);

    // 2. Calcule les nouvelles dimensions
    const { width, height } = calculerDimensions(img.width, img.height, maxDimension);

    // 3. Dessine sur un canvas
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D non disponible');

    // Fond blanc pour les images avec transparence (PNG → JPEG)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // 4. Exporte en JPEG
    const dataUrl = canvas.toDataURL('image/jpeg', qualite);

    // 5. Calcule la taille finale
    const taille = dataUrlTailleOctets(dataUrl);

    return {
        dataUrl,
        width,
        height,
        taille,
        originalTaille: file.size || 0
    };
}

/**
 * Compresse plusieurs fichiers d'un coup.
 * Retourne { reussies: [...], erreurs: [...] }.
 */
export async function compresserPlusieurs(fichiers, options = {}) {
    const reussies = [];
    const erreurs = [];

    for (const file of fichiers) {
        try {
            const result = await compresserImage(file, options);
            reussies.push(result);
        } catch (err) {
            erreurs.push({
                nom: file.name,
                erreur: err.message || 'Erreur inconnue'
            });
        }
    }

    return { reussies, erreurs };
}

// ═══════════════════════════════════════════════════════════════
// 3. UTILITAIRES DATAURL
// ═══════════════════════════════════════════════════════════════

/**
 * Calcule la taille en octets d'une DataURL base64.
 */
export function dataUrlTailleOctets(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return 0;
    const idx = dataUrl.indexOf(',');
    if (idx < 0) return 0;
    const base64 = dataUrl.slice(idx + 1);
    // 4 chars base64 = 3 octets
    return Math.floor((base64.length * 3) / 4);
}

/**
 * Extrait le type MIME d'une DataURL.
 */
export function dataUrlMime(dataUrl) {
    if (!dataUrl) return '';
    const match = dataUrl.match(/^data:([^;]+);/);
    return match ? match[1] : '';
}

/**
 * Retourne une DataURL "poids plume" pour servir de miniature
 * (optionnel : réduit encore plus pour l'affichage dans les cartes).
 */
export async function generateMiniature(dataUrl, size = 200) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            const { width, height } = calculerDimensions(img.width, img.height, size);
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return reject(new Error('Canvas non disponible'));
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.6));
        };
        img.onerror = () => reject(new Error('Impossible de charger la DataURL'));
        img.src = dataUrl;
    });
}

// ═══════════════════════════════════════════════════════════════
// 4. FABRICATION D'OBJETS PHOTO
// ═══════════════════════════════════════════════════════════════

/**
 * Crée un objet photo standard à partir d'une DataURL compressée.
 * 
 * @returns {object} { id, dataUrl, width, height, taille, createdAt }
 */
export function makePhoto(compressed, nom = '') {
    return {
        id: genId(),
        dataUrl: compressed.dataUrl,
        width: compressed.width,
        height: compressed.height,
        taille: compressed.taille || dataUrlTailleOctets(compressed.dataUrl),
        nom: nom || '',
        createdAt: new Date().toISOString()
    };
}

/**
 * Ajoute des fichiers à un tableau de photos existant.
 * Compresse, crée les objets, respecte la limite MAX_PHOTOS.
 * 
 * @returns {Promise<{ photos, erreurs, ajoutees }>}
 */
export async function ajouterPhotos(photosActuelles, fichiers) {
    const actuelles = Array.isArray(photosActuelles) ? [...photosActuelles] : [];

    if (!peutAjouterPhoto(actuelles)) {
        return {
            photos: actuelles,
            erreurs: [{ nom: '', erreur: `Maximum ${LIMITES.MAX_PHOTOS} photos` }],
            ajoutees: 0
        };
    }

    const place = LIMITES.MAX_PHOTOS - actuelles.length;
    const aTraiter = fichiers.slice(0, place);
    const ignorees = fichiers.slice(place);

    const erreurs = ignorees.map(f => ({
        nom: f.name || '',
        erreur: `Limite de ${LIMITES.MAX_PHOTOS} photos atteinte`
    }));

    const { reussies, erreurs: errCompression } = await compresserPlusieurs(aTraiter);
    erreurs.push(...errCompression);

    const nouvelles = reussies.map((c, i) =>
        makePhoto(c, aTraiter[i]?.name || '')
    );

    return {
        photos: [...actuelles, ...nouvelles],
        erreurs,
        ajoutees: nouvelles.length
    };
}

// ═══════════════════════════════════════════════════════════════
// 5. RENDU HTML — GRILLE DE PHOTOS
// ═══════════════════════════════════════════════════════════════

/**
 * Génère le HTML de la grille de pièces jointes (mode formulaire).
 * Inclut le bouton "+" si la limite n'est pas atteinte.
 */
export function renderGrille(photos, options = {}) {
    const {
        editable = true,
        maxPhotos = LIMITES.MAX_PHOTOS
    } = options;

    const list = Array.isArray(photos) ? photos : [];
    const reste = maxPhotos - list.length;

    const items = list.map((p, idx) => `
        <div class="attachment-item" data-photo-idx="${idx}">
            <img src="${escAttr(p.dataUrl)}" alt="Photo ${idx + 1}" loading="lazy">
            ${editable ? `<button type="button" class="attachment-remove" data-remove-photo="${idx}" aria-label="Supprimer">✕</button>` : ''}
        </div>
    `).join('');

    const boutonAjouter = (editable && reste > 0)
        ? `
            <button type="button" class="attachment-add" id="attachmentAddBtn">
                <span>+</span>
                <span class="text">${reste} restante${reste > 1 ? 's' : ''}</span>
            </button>
        `
        : '';

    return `<div class="attachments">${items}${boutonAjouter}</div>`;
}

/**
 * Génère le HTML d'une galerie en lecture seule (vue détail).
 * Chaque photo est cliquable pour ouvrir en plein écran.
 */
export function renderGalerieLecture(photos) {
    const list = Array.isArray(photos) ? photos : [];
    if (list.length === 0) return '';

    const items = list.map((p, idx) => `
        <div class="attachment-item" data-photo-idx="${idx}" style="cursor:pointer;">
            <img src="${escAttr(p.dataUrl)}" alt="Photo ${idx + 1}" loading="lazy">
        </div>
    `).join('');

    return `<div class="attachments">${items}</div>`;
}

// ═══════════════════════════════════════════════════════════════
// 6. STATISTIQUES
// ═══════════════════════════════════════════════════════════════

/**
 * Retourne le poids total des photos (en octets).
 */
export function poidsTotal(photos) {
    if (!Array.isArray(photos)) return 0;
    return photos.reduce((s, p) => s + (p.taille || dataUrlTailleOctets(p.dataUrl) || 0), 0);
}

/**
 * Retourne un résumé lisible : "2 photos · 380 Ko".
 */
export function resumePhotos(photos) {
    const list = Array.isArray(photos) ? photos : [];
    if (list.length === 0) return '';
    return `${list.length} photo${list.length > 1 ? 's' : ''} · ${formatTaille(poidsTotal(list))}`;
}

// ═══════════════════════════════════════════════════════════════
// 7. IMPORT / EXPORT (pour JSON)
// ═══════════════════════════════════════════════════════════════

/**
 * Vérifie qu'une photo importée depuis un JSON est valide.
 */
export function isPhotoValide(photo) {
    if (!photo || typeof photo !== 'object') return false;
    if (typeof photo.dataUrl !== 'string') return false;
    if (!photo.dataUrl.startsWith('data:image/')) return false;
    return true;
}

/**
 * Nettoie un tableau de photos (retire les entrées invalides).
 */
export function sanitizePhotos(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(isPhotoValide).slice(0, LIMITES.MAX_PHOTOS);
}

// ═══════════════════════════════════════════════════════════════
// 8. OUVERTURE EN PLEIN ÉCRAN (helper)
// ═══════════════════════════════════════════════════════════════

/**
 * Ouvre une DataURL en plein écran dans un nouvel onglet (fallback simple).
 * Sur iOS, ça ouvre la photo dans le viewer natif.
 */
export function ouvrirPhotoPleinEcran(dataUrl) {
    if (!dataUrl) return;
    try {
        const win = window.open('', '_blank');
        if (win) {
            win.document.write(`
                <!DOCTYPE html><html><head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width,initial-scale=1">
                <title>Photo</title>
                <style>
                    body { margin:0; background:#000; display:flex;
                           align-items:center; justify-content:center;
                           height:100vh; }
                    img { max-width:100%; max-height:100%; object-fit:contain; }
                </style>
                </head><body><img src="${escAttr(dataUrl)}"></body></html>
            `);
            win.document.close();
        }
    } catch {
        // Fallback : ouvre la dataUrl dans l'onglet courant
        window.location.href = dataUrl;
    }
}

// ═══════════════════════════════════════════════════════════════
// 9. EXPORT PAR DÉFAUT
// ═══════════════════════════════════════════════════════════════

export default {
    isImageValide,
    peutAjouterPhoto,
    compresserImage,
    compresserPlusieurs,
    dataUrlTailleOctets,
    dataUrlMime,
    generateMiniature,
    makePhoto,
    ajouterPhotos,
    renderGrille,
    renderGalerieLecture,
    poidsTotal,
    resumePhotos,
    isPhotoValide,
    sanitizePhotos,
    ouvrirPhotoPleinEcran
};