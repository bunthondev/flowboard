import { createContext, useContext } from 'react';

/**
 * How the board is drawn. A view preference only: element data is identical in every style, so
 * collaborators can each use their own. Each style is a StyleSpec the renderers read.
 */
export type DiagramStyle =
    | 'sketch'
    | 'crisp'
    | 'hand'
    | 'soft'
    | 'bold'
    | 'blueprint'
    | 'print'
    | 'chalk'
    | 'neon';

/** Crisp strokes: half the stored width, never thinner than 1px. */
export const crispStroke = (width: number) => Math.max(1, width * 0.5);

export const CRISP_MONO =
    "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/** Canvas the style paints instead of the chosen grid (dark styles) */
export interface StyleCanvas {
    color: string;
    pattern?: { kind: 'dots' | 'lines'; color: string; size: number };
}

export interface StyleSpec {
    id: DiagramStyle;
    label: string;
    hint: string;
    /** hairline geometry: thin strokes, square line caps, tighter dashes */
    thin: boolean;
    /** solid arrowheads instead of open marker V's */
    filledHeads: boolean;
    /** arrow labels as small tracked mono caps on a plain mask */
    monoLabels: boolean;
    /** handwriting shape labels switch to the sans face */
    sansLabels: boolean;
    /** replaces every label / text font (blueprint mono) */
    font?: string;
    /** stored stroke width -> drawn width (shapes, cards, arrows) */
    stroke: (w: number) => number;
    /** SVG filter on outlines: marker texture, rough wobble, chalk, neon glow */
    texture?: string;
    /** arrows get the texture too (sketch keeps its arrows clean) */
    lineTexture?: boolean;
    /** body shadow: whiteboard smudge, soft blur, hard offset block */
    shadow: 'marker' | 'soft' | 'hard' | null;
    /** corner radius for rectangles and cards */
    radius: (r: number) => number;
    /** hand-drawn: outline drawn twice, slightly offset; hatched fill */
    rough?: boolean;
    /** colour mapping (text, outlines, arrows, body fills) */
    ink: (color: string) => string;
    edge: (color: string) => string;
    wire: (color: string) => string;
    paint: (fill: string, color: string) => string;
    /** shown under arrow labels so the line doesn't run through them */
    labelBg?: string;
    canvas?: StyleCanvas;
    /** dark canvas: white-on-colour badges keep their real colour */
    dark?: boolean;
    /** highlighter blend (multiply vanishes on dark canvases) */
    highlightBlend: 'multiply' | 'screen';
}

// ---- colour helpers (hex and rgb/rgba strings; anything else passes through)

type RGBA = [number, number, number, number];

export function parseColor(c: string): RGBA | null {
    const s = c.trim().toLowerCase();
    let m = s.match(/^#([0-9a-f]{3,8})$/);
    if (m) {
        let h = m[1];
        if (h.length === 3 || h.length === 4)
            h = h
                .split('')
                .map((x) => x + x)
                .join('');
        if (h.length !== 6 && h.length !== 8) return null;
        const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
        return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
    }
    m = s.match(
        /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/,
    );
    if (m) {
        const a =
            m[4] === undefined
                ? 1
                : m[4].endsWith('%')
                  ? parseFloat(m[4]) / 100
                  : parseFloat(m[4]);
        return [+m[1], +m[2], +m[3], a];
    }
    return null;
}

const toHex = ([r, g, b]: RGBA) =>
    `#${[r, g, b]
        .map((v) =>
            Math.round(Math.max(0, Math.min(255, v)))
                .toString(16)
                .padStart(2, '0'),
        )
        .join('')}`;

/** Mix `c` toward `to` by t (0 = c, 1 = to); alpha is dropped */
export function mix(c: string, to: string, t: number): string {
    const a = parseColor(c),
        b = parseColor(to);
    if (!a || !b) return c;
    return toHex([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        1,
    ]);
}

/** Relative luminance 0..1 (null when unparseable) */
export function luminance(c: string): number | null {
    const p = parseColor(c);
    if (!p) return null;
    const lin = (v: number) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
}

const isWhitish = (c: string) => {
    const p = parseColor(c);
    return !p || p[3] < 0.05 || (luminance(c) ?? 0) > 0.85;
};
const isDark = (c: string) => (luminance(c) ?? 1) < 0.08;

const same = (c: string) => c;
const keepFill = (f: string) => f;

/** On a dark canvas: near-black inks become a light neutral, colours get lighter */
const onDark = (light: string, lift: number) => (c: string) =>
    isDark(c) ? light : mix(c, '#ffffff', lift);

export const STYLES: StyleSpec[] = [
    {
        id: 'sketch',
        label: 'Sketch',
        hint: 'Whiteboard marker look',
        thin: false,
        filledHeads: false,
        monoLabels: false,
        sansLabels: false,
        stroke: (w) => w,
        texture: 'url(#marker-texture)',
        shadow: 'marker',
        radius: (r) => r,
        ink: same,
        edge: same,
        wire: same,
        paint: keepFill,
        highlightBlend: 'multiply',
    },
    {
        id: 'crisp',
        label: 'Crisp',
        hint: 'Thin lines, filled arrowheads',
        thin: true,
        filledHeads: true,
        monoLabels: true,
        sansLabels: true,
        stroke: crispStroke,
        shadow: null,
        radius: () => 6,
        ink: same,
        edge: same,
        wire: same,
        paint: keepFill,
        highlightBlend: 'multiply',
    },
    {
        id: 'hand',
        label: 'Hand-drawn',
        hint: 'Rough pen lines, hatched fills',
        thin: false,
        filledHeads: false,
        monoLabels: false,
        sansLabels: false,
        stroke: (w) => w * 0.9,
        texture: 'url(#rough-texture)',
        lineTexture: true,
        shadow: null,
        radius: (r) => r,
        rough: true,
        ink: same,
        edge: same,
        wire: same,
        paint: keepFill,
        highlightBlend: 'multiply',
    },
    {
        id: 'soft',
        label: 'Soft',
        hint: 'Pastel fills, soft shadows',
        thin: false,
        filledHeads: true,
        monoLabels: false,
        sansLabels: true,
        stroke: () => 1.5,
        shadow: 'soft',
        radius: (r) => Math.max(r, 14),
        ink: (c) => (isDark(c) ? c : mix(c, '#0f172a', 0.15)),
        edge: (c) => mix(c, '#ffffff', 0.45),
        wire: (c) => mix(c, '#ffffff', 0.15),
        paint: (f, c) => (isWhitish(f) ? mix(c, '#ffffff', 0.88) : f),
        highlightBlend: 'multiply',
    },
    {
        id: 'bold',
        label: 'Bold',
        hint: 'Thick outlines, bright fills, hard shadow',
        thin: false,
        filledHeads: true,
        monoLabels: false,
        sansLabels: true,
        stroke: (w) => Math.max(3, w * 1.25),
        shadow: 'hard',
        radius: (r) => Math.min(r, 8),
        ink: () => '#0f172a',
        edge: () => '#0f172a',
        wire: (c) => (isDark(c) ? '#0f172a' : c),
        paint: (f, c) => (isWhitish(f) ? mix(c, '#ffffff', 0.6) : f),
        highlightBlend: 'multiply',
    },
    {
        id: 'blueprint',
        label: 'Blueprint',
        hint: 'White lines on blueprint blue',
        thin: true,
        filledHeads: true,
        monoLabels: true,
        sansLabels: true,
        font: CRISP_MONO,
        stroke: (w) => Math.max(1.2, w * 0.6),
        shadow: null,
        radius: (r) => Math.min(r, 4),
        ink: onDark('#e0f2fe', 0.7),
        edge: onDark('#e0f2fe', 0.7),
        wire: onDark('#e0f2fe', 0.7),
        paint: () => 'rgba(255, 255, 255, 0.05)',
        labelBg: '#14407a',
        dark: true,
        canvas: {
            color: '#14407a',
            pattern: {
                kind: 'lines',
                color: 'rgba(255, 255, 255, 0.12)',
                size: 24,
            },
        },
        highlightBlend: 'screen',
    },
    {
        id: 'print',
        label: 'Print',
        hint: 'Black and white, prints cleanly',
        thin: false,
        filledHeads: true,
        monoLabels: false,
        sansLabels: true,
        stroke: (w) => Math.max(1.4, w * 0.75),
        shadow: null,
        radius: (r) => Math.min(r, 8),
        ink: () => '#111111',
        edge: () => '#111111',
        wire: () => '#111111',
        paint: () => '#ffffff',
        labelBg: '#ffffff',
        canvas: { color: '#ffffff' },
        highlightBlend: 'multiply',
    },
    {
        id: 'chalk',
        label: 'Chalkboard',
        hint: 'Chalky strokes on a dark board',
        thin: false,
        filledHeads: false,
        monoLabels: false,
        sansLabels: false,
        stroke: (w) => w * 1.1,
        texture: 'url(#chalk-texture)',
        lineTexture: true,
        shadow: null,
        radius: (r) => r,
        ink: onDark('#f1f5ef', 0.55),
        edge: onDark('#f1f5ef', 0.55),
        wire: onDark('#f1f5ef', 0.55),
        paint: () => 'rgba(255, 255, 255, 0.04)',
        labelBg: '#253430',
        dark: true,
        canvas: { color: '#253430' },
        highlightBlend: 'screen',
    },
    {
        id: 'neon',
        label: 'Neon',
        hint: 'Glowing lines on a dark canvas',
        thin: false,
        filledHeads: true,
        monoLabels: false,
        sansLabels: true,
        stroke: () => 2,
        texture: 'url(#neon-glow)',
        lineTexture: true,
        shadow: null,
        radius: (r) => r,
        ink: onDark('#e2e8f0', 0.3),
        edge: onDark('#e2e8f0', 0.3),
        wire: onDark('#e2e8f0', 0.3),
        paint: () => 'rgba(15, 23, 42, 0.85)',
        labelBg: '#0b1020',
        dark: true,
        canvas: {
            color: '#0b1020',
            pattern: {
                kind: 'dots',
                color: 'rgba(148, 163, 184, 0.18)',
                size: 24,
            },
        },
        highlightBlend: 'screen',
    },
];

const BY_ID = new Map(STYLES.map((s) => [s.id, s]));
export const getStyleSpec = (id: DiagramStyle | undefined): StyleSpec =>
    BY_ID.get(id ?? 'sketch') ?? STYLES[0];
export const isDiagramStyle = (v: unknown): v is DiagramStyle =>
    typeof v === 'string' && BY_ID.has(v as DiagramStyle);

export const DiagramStyleContext = createContext<DiagramStyle>('sketch');
export const useStyleSpec = () => getStyleSpec(useContext(DiagramStyleContext));
