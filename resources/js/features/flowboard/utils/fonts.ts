// Font catalogue: every font the board offers, its CSS stack, category and whether it's handwriting
// (handwriting gets the larger card/label sizes). Fonts load from Google Fonts (index.html); exports
// embed the fonts a diagram actually uses (see export.ts).
import type { FontFamily } from '../types/board';

export type FontCategory =
    | 'Handwriting'
    | 'Sans'
    | 'Serif'
    | 'Technical'
    | 'Khmer';
export const FONT_CATEGORIES: FontCategory[] = [
    'Handwriting',
    'Sans',
    'Serif',
    'Technical',
    'Khmer',
];

export interface FontInfo {
    id: FontFamily;
    /** Short name shown in pickers */
    label: string;
    category: FontCategory;
    hand: boolean;
    /** Google Fonts family query, e.g. "Lora:wght@400;600;700" */
    google: string;
    /** Picker preview size, so different fonts look similar in size */
    previewSize: number;
}

const KHMER_FALLBACK = "'Kantumruy Pro', 'Battambang'";
const HAND_KHMER_FALLBACK = "'Fasthand'";

export const FONTS: FontInfo[] = [
    {
        id: 'Caveat',
        label: 'Hand',
        category: 'Handwriting',
        hand: true,
        google: 'Caveat:wght@500;600;700',
        previewSize: 18,
    },
    {
        id: 'Patrick Hand',
        label: 'Patrick Hand',
        category: 'Handwriting',
        hand: true,
        google: 'Patrick+Hand',
        previewSize: 15,
    },
    {
        id: 'Kalam',
        label: 'Kalam',
        category: 'Handwriting',
        hand: true,
        google: 'Kalam:wght@400;700',
        previewSize: 14,
    },
    {
        id: 'Architects Daughter',
        label: 'Architect',
        category: 'Handwriting',
        hand: true,
        google: 'Architects+Daughter',
        previewSize: 13,
    },

    {
        id: 'Plus Jakarta Sans',
        label: 'Clean',
        category: 'Sans',
        hand: false,
        google: 'Plus+Jakarta+Sans:wght@500;600;700;800',
        previewSize: 13,
    },
    {
        id: 'Inter',
        label: 'Inter',
        category: 'Sans',
        hand: false,
        google: 'Inter:wght@400;500;600;700',
        previewSize: 13,
    },
    {
        id: 'DM Sans',
        label: 'DM Sans',
        category: 'Sans',
        hand: false,
        google: 'DM+Sans:wght@400;500;600;700',
        previewSize: 13,
    },
    {
        id: 'Manrope',
        label: 'Manrope',
        category: 'Sans',
        hand: false,
        google: 'Manrope:wght@400;500;600;700',
        previewSize: 13,
    },
    {
        id: 'Poppins',
        label: 'Poppins',
        category: 'Sans',
        hand: false,
        google: 'Poppins:wght@400;500;600;700',
        previewSize: 13,
    },
    {
        id: 'Nunito',
        label: 'Nunito',
        category: 'Sans',
        hand: false,
        google: 'Nunito:wght@400;600;700',
        previewSize: 13,
    },

    {
        id: 'Lora',
        label: 'Lora',
        category: 'Serif',
        hand: false,
        google: 'Lora:wght@400;500;600;700',
        previewSize: 14,
    },
    {
        id: 'Playfair Display',
        label: 'Playfair',
        category: 'Serif',
        hand: false,
        google: 'Playfair+Display:wght@400;600;700',
        previewSize: 14,
    },
    {
        id: 'Instrument Serif',
        label: 'Instrument',
        category: 'Serif',
        hand: false,
        google: 'Instrument+Serif',
        previewSize: 16,
    },

    {
        id: 'Space Grotesk',
        label: 'Space Grotesk',
        category: 'Technical',
        hand: false,
        google: 'Space+Grotesk:wght@400;500;600;700',
        previewSize: 13,
    },
    {
        id: 'JetBrains Mono',
        label: 'Mono',
        category: 'Technical',
        hand: false,
        google: 'JetBrains+Mono:wght@400;500;600;700',
        previewSize: 12,
    },

    {
        id: 'Fasthand',
        label: 'Fasthand',
        category: 'Khmer',
        hand: true,
        google: 'Fasthand',
        previewSize: 14,
    },
    {
        id: 'Kantumruy Pro',
        label: 'កន្ទុំរុយ',
        category: 'Khmer',
        hand: false,
        google: 'Kantumruy+Pro:wght@400;500;600;700',
        previewSize: 13,
    },
    {
        id: 'Battambang',
        label: 'បាត់ដំបង',
        category: 'Khmer',
        hand: false,
        google: 'Battambang:wght@400;700',
        previewSize: 13,
    },
    {
        id: 'Kdam Thmor Pro',
        label: 'ក្តាមថ្ម',
        category: 'Khmer',
        hand: true,
        google: 'Kdam+Thmor+Pro',
        previewSize: 13,
    },
    {
        id: 'Moul',
        label: 'មូល',
        category: 'Khmer',
        hand: false,
        google: 'Moul',
        previewSize: 12,
    },
];

const BY_ID = new Map<string, FontInfo>(FONTS.map((f) => [f.id, f]));

export const getFontInfo = (id?: string): FontInfo =>
    BY_ID.get(id ?? '') ?? FONTS[0];

/** Handwriting fonts get the larger card / label sizes */
export const isHandFont = (id?: string): boolean => getFontInfo(id).hand;

/** CSS font-family stack: the font, a Khmer fallback for mixed text, then a generic family. */
export function fontStack(id?: string): string {
    const f = getFontInfo(id);
    const generic =
        f.category === 'Serif'
            ? 'serif'
            : f.category === 'Technical' && f.id === 'JetBrains Mono'
              ? 'monospace'
              : f.hand
                ? 'cursive'
                : 'sans-serif';
    if (f.category === 'Khmer')
        return `'${f.id}', ${f.hand ? "'Caveat'" : "'Plus Jakarta Sans'"}, ${generic}`;
    return `'${f.id}', ${f.hand ? HAND_KHMER_FALLBACK : KHMER_FALLBACK}, ${generic}`;
}

/** Google Fonts stylesheet URL for some (default: all) fonts */
export const googleFontsUrl = (fonts: FontInfo[] = FONTS) =>
    `https://fonts.googleapis.com/css2?${fonts.map((f) => `family=${f.google}`).join('&')}&display=swap`;
