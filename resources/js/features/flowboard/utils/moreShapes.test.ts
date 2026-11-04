import { describe, expect, it } from 'vite-plus/test';
import { MORE_SHAPES } from './moreShapes';
import {
    FLOW_SHAPES,
    FLOW_SHAPE_GROUPS,
    getShapeLabelCenter,
    getShapeSvgPath,
} from './shapeGeometry';

const numbers = (d: string) =>
    (d.match(/-?\d+(\.\d+)?(e-?\d+)?|NaN|Infinity/g) ?? []).map(Number);

describe('extra outline shapes', () => {
    it('are listed in the shape menu under a known group, with unique ids', () => {
        const ids = FLOW_SHAPES.map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const m of MORE_SHAPES) {
            expect(ids).toContain(m.id);
            expect(FLOW_SHAPE_GROUPS).toContain(m.group);
        }
    });

    it('draw finite outlines at default and odd sizes', () => {
        for (const m of MORE_SHAPES) {
            for (const [w, h] of [
                [m.width, m.height],
                [40, 300],
                [300, 40],
            ]) {
                const o = getShapeSvgPath(m.id, 100, 200, w, h);
                for (const d of [o.mainPath, ...(o.innerPaths ?? [])]) {
                    const ns = numbers(d);
                    expect(
                        ns.every(Number.isFinite),
                        `${m.id} ${w}x${h}: ${d}`,
                    ).toBe(true);
                }
            }
        }
    });

    it('put the label inside the box', () => {
        for (const m of MORE_SHAPES) {
            const c = getShapeLabelCenter(m.id, 0, 0, m.width, m.height);
            expect(c.x, m.id).toBeGreaterThan(0);
            expect(c.x, m.id).toBeLessThan(m.width);
            expect(c.y, m.id).toBeGreaterThan(0);
            expect(c.y, m.id).toBeLessThan(m.height);
        }
    });
});
