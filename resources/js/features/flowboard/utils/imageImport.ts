// Turns a dropped / pasted / picked image (PNG, JPEG, WebP, GIF, SVG) or pasted SVG markup into an embedded
// data URL small enough to live inside a board: boards are saved to localStorage and synced as JSON, so large
// photos are scaled down and re-encoded, and anything still too big is refused rather than breaking the save.

/** Largest data URL kept per image (the server allows a little more, see MAX_IMAGE_SRC in ops.ts). */
export const MAX_IMAGE_DATA_URL = 1_000_000;
const MAX_RASTER_SIDE = 1600; // px, longest side kept for photos and screenshots
const KEEP_AS_IS_BYTES = 300_000; // small files are embedded untouched (keeps GIF animation, PNG exactness)
/** Default on-board size: fit inside this box (world units), never upscale. */
const PLACE_MAX = 480;

export interface ImportedImage {
    src: string;
    width: number; // intrinsic aspect, already fitted to PLACE_MAX
    height: number;
    name: string;
}

export class ImageImportError extends Error {}

export const isImageFile = (f: File) =>
    f.type.startsWith('image/') || /\.svg$/i.test(f.name);

/** Text that is SVG markup (copied from a design tool or an .svg file opened as text). */
export const looksLikeSvg = (text: string) =>
    /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text);

const fit = (w: number, h: number) => {
    const k = Math.min(1, PLACE_MAX / Math.max(w, h));
    return {
        width: Math.max(8, Math.round(w * k)),
        height: Math.max(8, Math.round(h * k)),
    };
};

const readAsDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string); // readAsDataURL
        r.onerror = () =>
            reject(new ImageImportError('Could not read the file'));
        r.readAsDataURL(blob);
    });

const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () =>
            reject(new ImageImportError('Not a readable image'));
        img.src = src;
    });

/** SVG markup -> data URL plus its intrinsic size (from width/height, else the viewBox). */
export function svgToImage(markup: string, name = 'pasted.svg'): ImportedImage {
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const svg = doc.documentElement;
    if (
        svg.nodeName.toLowerCase() !== 'svg' ||
        doc.querySelector('parsererror')
    ) {
        throw new ImageImportError('That SVG could not be read');
    }
    // an SVG drawn as an image needs its namespace; markup copied from a page often omits it
    if (!svg.getAttribute('xmlns'))
        svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const num = (v: string | null) =>
        v && !v.endsWith('%') ? parseFloat(v) : NaN;
    const vb = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
    let w = num(svg.getAttribute('width'));
    let h = num(svg.getAttribute('height'));
    if (!(w > 0 && h > 0)) {
        w = vb[2] > 0 ? vb[2] : 300;
        h = vb[3] > 0 ? vb[3] : 150;
    }
    const text = new XMLSerializer().serializeToString(svg);
    const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    if (src.length > MAX_IMAGE_DATA_URL)
        throw new ImageImportError('SVG is too large (over about 1 MB)');
    return { src, name, ...fit(w, h) };
}

/** Raster image -> data URL, scaled down and re-encoded until it fits MAX_IMAGE_DATA_URL. */
async function rasterToImage(file: File): Promise<ImportedImage> {
    const original = await readAsDataUrl(file);
    const img = await loadImage(original);
    const w = img.naturalWidth || 1;
    const h = img.naturalHeight || 1;
    if (file.size <= KEEP_AS_IS_BYTES && Math.max(w, h) <= MAX_RASTER_SIDE) {
        return { src: original, name: file.name, ...fit(w, h) };
    }

    let scale = Math.min(1, MAX_RASTER_SIDE / Math.max(w, h));
    for (let attempt = 0; attempt < 6; attempt++) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        canvas
            .getContext('2d')!
            .drawImage(img, 0, 0, canvas.width, canvas.height);
        // WebP keeps transparency; browsers that can't encode it fall back to PNG, which the size check catches
        const src = canvas.toDataURL('image/webp', attempt < 2 ? 0.85 : 0.72);
        if (src.length <= MAX_IMAGE_DATA_URL)
            return { src, name: file.name, ...fit(w, h) };
        scale *= 0.75;
    }
    throw new ImageImportError('Image is too large to add');
}

export async function fileToImage(file: File): Promise<ImportedImage> {
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name))
        return svgToImage(await file.text(), file.name);
    if (!file.type.startsWith('image/'))
        throw new ImageImportError(`${file.name} is not an image`);
    return rasterToImage(file);
}
