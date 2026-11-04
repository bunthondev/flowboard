import { describe, expect, it } from 'vite-plus/test';
import { fitPngScale } from './export';

describe('fitPngScale (PNG quality vs browser canvas limits)', () => {
    it('keeps the requested scale when it fits', () => {
        expect(fitPngScale(1400, 900, 4)).toBe(4);
        expect(fitPngScale(1400, 900, 1)).toBe(1);
    });

    it('caps a very wide image by its longest side (16384 px)', () => {
        const s = fitPngScale(8000, 400, 4);
        expect(Math.round(8000 * s)).toBeLessThanOrEqual(16384);
        expect(s).toBeCloseTo(16384 / 8000, 5);
    });

    it('caps a large image by total pixels (120 MP)', () => {
        const s = fitPngScale(4000, 4000, 4);
        expect(4000 * s * 4000 * s).toBeLessThanOrEqual(120_000_000 + 1);
        expect(s).toBeLessThan(4);
    });
});
