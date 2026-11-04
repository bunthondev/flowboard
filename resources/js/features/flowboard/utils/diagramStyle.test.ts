import { describe, expect, it } from 'vite-plus/test';
import {
    getStyleSpec,
    isDiagramStyle,
    luminance,
    mix,
    parseColor,
    STYLES,
} from './diagramStyle';

describe('diagram styles', () => {
    it('parses hex and rgba colours and mixes them', () => {
        expect(parseColor('#fff')).toEqual([255, 255, 255, 1]);
        expect(parseColor('rgba(10, 20, 30, 0.5)')).toEqual([10, 20, 30, 0.5]);
        expect(parseColor('transparent')).toBeNull();
        expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
        expect(mix('transparent', '#ffffff', 0.5)).toBe('transparent');
    });

    it('keeps Sketch and Crisp colours untouched', () => {
        for (const id of ['sketch', 'crisp'] as const) {
            const st = getStyleSpec(id);
            expect([
                st.ink('#d92626'),
                st.edge('#d92626'),
                st.wire('#d92626'),
                st.paint('#fefce8', '#d92626'),
            ]).toEqual(['#d92626', '#d92626', '#d92626', '#fefce8']);
        }
    });

    it('dark styles turn dark ink light so it reads on their canvas', () => {
        for (const st of STYLES.filter(
            (s) => s.canvas && (luminance(s.canvas.color) ?? 1) < 0.2,
        )) {
            expect(luminance(st.ink('#334155'))!, st.id).toBeGreaterThan(0.5);
            expect(luminance(st.wire('#0f172a'))!, st.id).toBeGreaterThan(0.5);
        }
    });

    it('print is black on white; unknown ids fall back to sketch', () => {
        const p = getStyleSpec('print');
        expect([p.ink('#2563eb'), p.paint('#eff6ff', '#2563eb')]).toEqual([
            '#111111',
            '#ffffff',
        ]);
        expect(getStyleSpec(undefined).id).toBe('sketch');
        expect(isDiagramStyle('neon')).toBe(true);
        expect(isDiagramStyle('wobbly')).toBe(false);
    });
});
