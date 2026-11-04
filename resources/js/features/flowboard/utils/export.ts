import type {
    BoardElement,
    CanvasGridType,
    ViewTransform,
    FlowCardElement,
    FreehandStroke,
    ConnectorElement,
    TextElement,
    StepBadgeElement,
    ArtboardElement,
    Point,
} from '../types/board';
import type { StyleCanvas } from './diagramStyle';
import { getCardDimensions, getTextWidth } from './geometry';
import { getEmbeddedFontCss } from './embeddedFonts';
import { FONTS, googleFontsUrl } from './fonts';

// Already embedded as base64 in embeddedFonts.ts
const BUILT_IN_FONTS = new Set(['Caveat', 'Fasthand', 'Plus Jakarta Sans']);
const fontCssCache = new Map<string, Promise<string>>();

const toDataUrl = async (url: string) => {
    const blob = await (await fetch(url)).blob();
    return new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string); // readAsDataURL
        r.onerror = reject;
        r.readAsDataURL(blob);
    });
};

/** @font-face rules (fonts inlined as data URLs, Latin + Khmer subsets) for one catalogue font. */
function fetchFontCss(family: string): Promise<string> {
    let p = fontCssCache.get(family);
    if (!p) {
        const info = FONTS.find((f) => f.id === family)!;
        p = (async () => {
            const css = await (await fetch(googleFontsUrl([info]))).text();
            const blocks = [
                ...css.matchAll(
                    /\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g,
                ),
            ]
                .filter((m) => m[1] === 'latin' || m[1] === 'khmer')
                .map((m) => m[2]);
            const inlined = await Promise.all(
                blocks.map(async (block) => {
                    const url = block.match(/url\((https:[^)]+)\)/)?.[1];
                    return url
                        ? block.replace(url, await toDataUrl(url))
                        : block;
                }),
            );
            return inlined.join('\n');
        })().catch(() => {
            fontCssCache.delete(family); // offline: export with fallbacks, retry next time
            return '';
        });
        fontCssCache.set(family, p);
    }
    return p;
}

/**
 * Fonts the drawing uses beyond the built-in three, embedded so the export renders exactly like the board
 * (an SVG drawn as an image can't load web fonts itself).
 */
async function usedFontCss(svg: SVGSVGElement): Promise<string> {
    const families = new Set<string>();
    svg.querySelectorAll('[font-family], [style*="font-family"]').forEach(
        (el) => {
            const stack =
                el.getAttribute('font-family') ||
                (el as SVGElement).style.fontFamily ||
                '';
            const first = stack
                .split(',')[0]
                ?.trim()
                .replace(/^['"]|['"]$/g, '');
            if (first) families.add(first);
        },
    );
    if (/[\u1780-\u17FF]/.test(svg.textContent ?? ''))
        families.add('Kantumruy Pro'); // Khmer fallback in Latin stacks
    const wanted = [...families].filter(
        (f) => !BUILT_IN_FONTS.has(f) && FONTS.some((x) => x.id === f),
    );
    return (await Promise.all(wanted.map(fetchFontCss))).join('\n');
}

export interface ExportOptions {
    svgElement: SVGSVGElement;
    containerElement: HTMLElement;
    viewTransform: ViewTransform;
    gridType: CanvasGridType;
    /** the diagram style's own canvas (dark styles, print): replaces the grid background */
    canvas?: StyleCanvas;
    mode?: 'view' | 'content' | 'artboard' | 'region';
    elements?: BoardElement[];
    artboard?: ArtboardElement;
    /** mode 'region': the world-space box to crop to */
    region?: { x: number; y: number; width: number; height: number };
    /** keep only these elements (by id) and this group container; everything else is removed */
    only?: { elementIds: string[]; groupId?: string };
    pixelRatio?: number;
    filename?: string;
}

/**
 * Calculate full bounding box encompassing all element types (cards, steps, text, strokes, connectors)
 */
export function calculateElementsBounds(
    elements: BoardElement[],
    padding = 48,
): {
    minX: number;
    minY: number;
    width: number;
    height: number;
} {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    elements.forEach((el) => {
        if (
            el.type === 'artboard' ||
            el.type === 'shape' ||
            el.type === 'image'
        ) {
            minX = Math.min(minX, el.x);
            minY = Math.min(minY, el.y);
            maxX = Math.max(maxX, el.x + el.width);
            maxY = Math.max(maxY, el.y + el.height);
        } else if (el.type === 'card') {
            const card = el as FlowCardElement;
            const dims = getCardDimensions(card);
            minX = Math.min(minX, card.x);
            minY = Math.min(minY, card.y);
            maxX = Math.max(maxX, card.x + dims.width);
            maxY = Math.max(maxY, card.y + dims.height);
        } else if (el.type === 'step') {
            const step = el as StepBadgeElement;
            minX = Math.min(minX, step.x - step.radius);
            minY = Math.min(minY, step.y - step.radius);
            maxX = Math.max(maxX, step.x + step.radius);
            maxY = Math.max(maxY, step.y + step.radius);
        } else if (el.type === 'text') {
            const txt = el as TextElement;
            const approxWidth = getTextWidth(txt) + 12;
            minX = Math.min(minX, txt.x);
            minY = Math.min(minY, txt.y - txt.fontSize);
            maxX = Math.max(maxX, txt.x + approxWidth);
            maxY = Math.max(maxY, txt.y + 10);
        } else if (el.type === 'arrow' || el.type === 'branch') {
            const conn = el as ConnectorElement;
            minX = Math.min(minX, conn.startPoint.x, conn.endPoint.x);
            minY = Math.min(minY, conn.startPoint.y, conn.endPoint.y);
            maxX = Math.max(maxX, conn.startPoint.x, conn.endPoint.x);
            maxY = Math.max(maxY, conn.startPoint.y, conn.endPoint.y);

            if (conn.cornerWaypoint) {
                minX = Math.min(minX, conn.cornerWaypoint.x);
                minY = Math.min(minY, conn.cornerWaypoint.y);
                maxX = Math.max(maxX, conn.cornerWaypoint.x);
                maxY = Math.max(maxY, conn.cornerWaypoint.y);
            }
            if (conn.cornerWaypoints) {
                conn.cornerWaypoints.forEach((cp: Point) => {
                    minX = Math.min(minX, cp.x);
                    minY = Math.min(minY, cp.y);
                    maxX = Math.max(maxX, cp.x);
                    maxY = Math.max(maxY, cp.y);
                });
            }
            if (conn.branchTargets) {
                conn.branchTargets.forEach((bt: Point) => {
                    minX = Math.min(minX, bt.x);
                    minY = Math.min(minY, bt.y);
                    maxX = Math.max(maxX, bt.x);
                    maxY = Math.max(maxY, bt.y);
                });
            }
        } else if (el.type === 'stroke') {
            const stroke = el as FreehandStroke;
            stroke.points.forEach((p: Point) => {
                minX = Math.min(minX, p.x - stroke.width);
                minY = Math.min(minY, p.y - stroke.width);
                maxX = Math.max(maxX, p.x + stroke.width);
                maxY = Math.max(maxY, p.y + stroke.width);
            });
        }
    });

    if (minX === Infinity) {
        return { minX: 0, minY: 0, width: 1200, height: 800 };
    }

    const width = Math.max(400, maxX - minX + padding * 2);
    const height = Math.max(300, maxY - minY + padding * 2);

    return {
        minX: minX - padding,
        minY: minY - padding,
        width,
        height,
    };
}

/**
 * Prepares a standalone, self-contained SVG element containing:
 * 1. Embedded base64 font definitions (Caveat + Fasthand Khmer with size-adjust: 76% + Plus Jakarta Sans)
 * 2. Canvas background matching user's active grid (whiteboard, dots, grid, or slate)
 * 3. Exact viewport view transform or full content bounding box
 * 4. Clean elements without interactive editing handles, selection outlines, or badge artifacts
 */
export function prepareExportSvg(
    options: ExportOptions,
    extraFontCss = '',
): {
    exportSvg: SVGSVGElement;
    width: number;
    height: number;
    svgString: string;
} {
    const {
        svgElement,
        containerElement,
        viewTransform,
        gridType,
        canvas,
        mode = 'view',
        elements = [],
        artboard,
        region,
        only,
    } = options;

    // Determine export dimension (ensuring robust measurement even if container is unmeasured)
    const measuredW = containerElement.clientWidth;
    const measuredH = containerElement.clientHeight;
    const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 800;

    let exportWidth =
        measuredW && measuredW > 50 ? measuredW : winW > 50 ? winW : 1280;
    let exportHeight =
        measuredH && measuredH > 50 ? measuredH : winH > 50 ? winH : 800;
    let originX = 0;
    let originY = 0;

    if (mode === 'artboard' && artboard) {
        // Crop exactly to the artboard frame; anything outside it is clipped away
        originX = artboard.x;
        originY = artboard.y;
        exportWidth = artboard.width;
        exportHeight = artboard.height;
    } else if (mode === 'region' && region) {
        originX = region.x;
        originY = region.y;
        exportWidth = region.width;
        exportHeight = region.height;
    } else if (mode === 'content' && elements.length > 0) {
        const bounds = calculateElementsBounds(elements, 48);
        originX = bounds.minX;
        originY = bounds.minY;
        exportWidth = bounds.width;
        exportHeight = bounds.height;
    }
    const viewBox = `${originX} ${originY} ${exportWidth} ${exportHeight}`;

    // Clone SVG
    const clone = svgElement.cloneNode(true) as SVGSVGElement;
    clone.style.transform = 'none';
    clone.style.transformOrigin = '0 0';
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', `${exportWidth}`);
    clone.setAttribute('height', `${exportHeight}`);
    clone.setAttribute('viewBox', viewBox);

    // Remove temporary interactive UI artifacts (multi-selection boxes, handles, drafts)
    const uiSelectors = [
        '.multi-selection-group',
        '.selection-indicator',
        '[data-selection-ui="true"]',
        '.connector-grip',
        '.corner-handle',
        '.handle-circle',
        '[data-artboard-chrome="true"]',
    ];
    uiSelectors.forEach((sel) => {
        clone.querySelectorAll(sel).forEach((el) => el.remove());
    });

    if (only) {
        const keep = new Set(only.elementIds);
        clone.querySelectorAll('[data-element-id]').forEach((el) => {
            if (!keep.has(el.getAttribute('data-element-id')!)) el.remove();
        });
        clone.querySelectorAll('[data-group-id]').forEach((el) => {
            if (el.getAttribute('data-group-id') !== only.groupId) el.remove();
        });
    }

    // Remove selection class names from remaining artwork nodes
    clone
        .querySelectorAll('.selected, .highlighted, .step-glow')
        .forEach((el) => {
            el.classList.remove('selected', 'highlighted', 'step-glow');
        });

    // Extract or initialize <defs>
    let defs = clone.querySelector('defs');
    if (!defs) {
        defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        clone.insertBefore(defs, clone.firstChild);
    }

    // Inject embedded base64 fonts
    const fontStyle = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'style',
    );
    fontStyle.textContent =
        getEmbeddedFontCss() + (extraFontCss ? `\n${extraFontCss}` : '');
    defs.appendChild(fontStyle);

    // Inject the background: the style's canvas when it has one, else the chosen grid
    const NS = 'http://www.w3.org/2000/svg';
    const bgColors: Record<CanvasGridType, string> = {
        whiteboard: '#fdfdfd',
        dots: '#ffffff',
        grid: '#ffffff',
        slate: '#0f172a',
    };
    const gridPatterns: Record<CanvasGridType, StyleCanvas['pattern']> = {
        whiteboard: undefined,
        dots: { kind: 'dots', color: '#cbd5e1', size: 24 },
        grid: { kind: 'lines', color: 'rgba(226, 232, 240, 0.6)', size: 30 },
        slate: { kind: 'dots', color: '#334155', size: 24 },
    };
    const baseBgColor = canvas?.color ?? bgColors[gridType] ?? '#fdfdfd';
    const bgPattern = canvas ? canvas.pattern : gridPatterns[gridType];

    if (bgPattern) {
        const pattern = document.createElementNS(NS, 'pattern');
        pattern.setAttribute('id', 'export-pattern-bg');
        pattern.setAttribute('width', `${bgPattern.size}`);
        pattern.setAttribute('height', `${bgPattern.size}`);
        pattern.setAttribute('patternUnits', 'userSpaceOnUse');
        if (bgPattern.kind === 'dots') {
            const circle = document.createElementNS(NS, 'circle');
            circle.setAttribute('cx', `${bgPattern.size / 2}`);
            circle.setAttribute('cy', `${bgPattern.size / 2}`);
            circle.setAttribute('r', '1.2');
            circle.setAttribute('fill', bgPattern.color);
            pattern.appendChild(circle);
        } else {
            const path = document.createElementNS(NS, 'path');
            path.setAttribute(
                'd',
                `M ${bgPattern.size} 0 L 0 0 0 ${bgPattern.size}`,
            );
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', bgPattern.color);
            path.setAttribute('stroke-width', '1');
            pattern.appendChild(path);
        }
        defs.appendChild(pattern);
    }

    // Create Background elements
    const bgBaseRect = document.createElementNS(NS, 'rect');
    bgBaseRect.setAttribute('x', `${originX}`);
    bgBaseRect.setAttribute('y', `${originY}`);
    bgBaseRect.setAttribute('width', '100%');
    bgBaseRect.setAttribute('height', '100%');
    bgBaseRect.setAttribute('fill', baseBgColor);

    let bgPatternRect: SVGRectElement | null = null;
    if (bgPattern) {
        bgPatternRect = document.createElementNS(NS, 'rect');
        bgPatternRect.setAttribute('x', `${originX}`);
        bgPatternRect.setAttribute('y', `${originY}`);
        bgPatternRect.setAttribute('width', '100%');
        bgPatternRect.setAttribute('height', '100%');
        bgPatternRect.setAttribute('fill', 'url(#export-pattern-bg)');
    }

    // Wrap all non-defs children into a content group with viewTransform (for 'view' mode)
    const contentNodes: Node[] = [];
    Array.from(clone.childNodes).forEach((node) => {
        if (node !== defs) {
            contentNodes.push(node);
            node.remove();
        }
    });

    const worldGroup = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'g',
    );
    if (mode === 'view') {
        worldGroup.setAttribute(
            'transform',
            `translate(${viewTransform.x}, ${viewTransform.y}) scale(${viewTransform.scale})`,
        );
    }
    contentNodes.forEach((node) => worldGroup.appendChild(node));

    // Assemble clone: defs -> bgBaseRect -> bgPatternRect -> worldGroup
    clone.appendChild(bgBaseRect);
    if (bgPatternRect) {
        clone.appendChild(bgPatternRect);
    }
    clone.appendChild(worldGroup);

    const svgString = new XMLSerializer().serializeToString(clone);

    return {
        exportSvg: clone,
        width: exportWidth,
        height: exportHeight,
        svgString,
    };
}

/**
 * Export canvas to high-resolution PNG image matching the exact view or content.
 */
// Browsers refuse (or silently blank) very large canvases: keep under these
const MAX_CANVAS_SIDE = 16384;
const MAX_CANVAS_AREA = 120_000_000;

/** Largest scale <= `wanted` whose canvas stays within the browser limits. */
export function fitPngScale(
    width: number,
    height: number,
    wanted: number,
): number {
    const bySide = MAX_CANVAS_SIDE / Math.max(width, height, 1);
    const byArea = Math.sqrt(MAX_CANVAS_AREA / Math.max(width * height, 1));
    return Math.max(0.1, Math.min(wanted, bySide, byArea));
}

export interface PngExportResult {
    scale: number;
    width: number;
    height: number;
}

/**
 * Rasterize the export SVG at `pixelRatio` (1x-4x; 2x by default). The SVG is drawn straight at the target
 * size, so text and lines stay vector-sharp at any scale. Resolves to the size actually written, which can
 * be smaller than asked when the browser's canvas limit is hit.
 */
export async function exportCanvasToPng(
    options: ExportOptions,
): Promise<PngExportResult> {
    const { width, height, svgString } = prepareExportSvg(
        options,
        await usedFontCss(options.svgElement),
    );
    const scale = fitPngScale(width, height, options.pixelRatio || 2);

    const svgBlob = new Blob([svgString], {
        type: 'image/svg+xml;charset=utf-8',
    });
    const URL = window.URL || window.webkitURL;
    const blobURL = URL.createObjectURL(svgBlob);

    try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = blobURL;
        });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Failed to get 2d context for canvas export');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

        // a Blob, not a data URL: 3x / 4x images are tens of MB
        const png = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob(
                (b) =>
                    b
                        ? resolve(b)
                        : reject(
                              new Error(
                                  'PNG encoding failed (image too large?)',
                              ),
                          ),
                'image/png',
            ),
        );
        const filename =
            options.filename ||
            `flowboard-${options.mode === 'content' ? 'all' : options.mode || 'view'}-${Date.now()}.png`;
        const href = URL.createObjectURL(png);
        const a = document.createElement('a');
        a.download = filename;
        a.href = href;
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 10_000);
        return { scale, width: canvas.width, height: canvas.height };
    } finally {
        URL.revokeObjectURL(blobURL);
    }
}

/**
 * Export canvas to standalone vector SVG matching the exact view or content.
 */
export async function exportCanvasToSvg(options: ExportOptions): Promise<void> {
    const { svgString } = prepareExportSvg(
        options,
        await usedFontCss(options.svgElement),
    );
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const filename =
        options.filename ||
        `flowboard-${options.mode === 'content' ? 'all' : options.mode || 'view'}-${Date.now()}.svg`;

    const a = document.createElement('a');
    a.download = filename;
    a.href = window.URL.createObjectURL(blob);
    a.click();
}
