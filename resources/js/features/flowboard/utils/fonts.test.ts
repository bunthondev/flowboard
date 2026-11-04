import { describe, expect, it } from 'vite-plus/test';
import {
    FONT_CATEGORIES,
    FONTS,
    fontStack,
    getFontInfo,
    googleFontsUrl,
    isHandFont,
} from './fonts';

describe('font catalogue', () => {
    it('has unique ids, known categories, and every category used', () => {
        expect(new Set(FONTS.map((f) => f.id)).size).toBe(FONTS.length);
        expect(FONTS.every((f) => FONT_CATEGORIES.includes(f.category))).toBe(
            true,
        );
        for (const c of FONT_CATEGORIES)
            expect(FONTS.some((f) => f.category === c)).toBe(true);
    });

    it('marks handwriting fonts (larger card sizes) and falls back to Hand', () => {
        expect(isHandFont('Caveat')).toBe(true);
        expect(isHandFont('Kalam')).toBe(true);
        expect(isHandFont('Inter')).toBe(false);
        expect(isHandFont('Lora')).toBe(false);
        expect(getFontInfo('Nope').id).toBe('Caveat');
    });

    it('builds stacks with a Khmer fallback and the right generic family', () => {
        expect(fontStack('Lora')).toBe(
            "'Lora', 'Kantumruy Pro', 'Battambang', serif",
        );
        expect(fontStack('JetBrains Mono')).toMatch(/monospace$/);
        expect(fontStack('Kalam')).toBe("'Kalam', 'Fasthand', cursive");
        expect(fontStack('Moul')).toBe(
            "'Moul', 'Plus Jakarta Sans', sans-serif",
        );
    });

    it('loads every font from Google Fonts', () => {
        const url = googleFontsUrl();
        for (const f of FONTS) expect(url).toContain(`family=${f.google}`);
    });
});
