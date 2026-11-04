import { describe, expect, it } from 'vite-plus/test';
import type { ConnectorElement } from '../types/board';
import {
    ARROW_PRESETS,
    applyArrowStyle,
    currentPreset,
    flipConnector,
    headShape,
    resolveHeads,
    resolvePattern,
    roundedPolyline,
} from './arrowStyle';

const arrow = (extra: Partial<ConnectorElement> = {}): ConnectorElement => ({
    id: 'a1',
    type: 'arrow',
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 100, y: 0 },
    color: '#334155',
    strokeWidth: 2,
    style: 'straight',
    ...extra,
});

describe('arrow styles', () => {
    it('reads older boards: dashed flag and arrowhead toggle', () => {
        expect(resolveHeads(arrow())).toEqual({ start: 'none', end: 'arrow' });
        expect(resolveHeads(arrow({ showArrowheads: false }))).toEqual({
            start: 'none',
            end: 'none',
        });
        expect(resolvePattern(arrow({ dashed: true }))).toBe('dashed');
        expect(resolvePattern(arrow())).toBe('solid');
    });

    it('keeps the older fields in step when styles change', () => {
        const dotted = applyArrowStyle(arrow({ dashed: true }), {
            linePattern: 'dotted',
        });
        expect(resolvePattern(dotted)).toBe('dotted');
        expect(dotted.dashed).toBe(undefined);
        const noEnd = applyArrowStyle(arrow(), { endHead: 'none' });
        expect(noEnd.showArrowheads).toBe(false);
        const back = applyArrowStyle(noEnd, { endHead: 'hollow' });
        expect(resolveHeads(back).end).toBe('hollow');
    });

    it('applies every preset and recognises it again', () => {
        for (const p of ARROW_PRESETS)
            expect(currentPreset(applyArrowStyle(arrow(), p.style))?.id).toBe(
                p.id,
            );
    });

    it('flips ends, heads, attachments and end labels', () => {
        const a = applyArrowStyle(
            arrow({
                startLabel: '1',
                endLabel: '*',
                startAttachment: { elementId: 's', side: 'right' },
                endAttachment: { elementId: 'e', side: 'left' },
            } as Partial<ConnectorElement>),
            { startHead: 'diamond-filled', endHead: 'none' },
        );
        const f = flipConnector(a);
        expect(f.startPoint).toEqual({ x: 100, y: 0 });
        expect(f.startAttachment?.elementId).toBe('e');
        expect(resolveHeads(f)).toEqual({
            start: 'none',
            end: 'diamond-filled',
        });
        expect([f.startLabel, f.endLabel]).toEqual(['*', '1']);
    });

    it('rounds elbow corners without overshooting short segments', () => {
        const d = roundedPolyline(
            [
                { x: 0, y: 0 },
                { x: 10, y: 0 },
                { x: 10, y: 100 },
            ],
            14,
        );
        expect(d).toContain('Q 10 0');
        expect(d).toContain('L 5 0'); // radius capped to half of the 10px segment
    });

    it('draws no head for none, an open V for the sketch arrow', () => {
        expect(headShape('none', { x: 0, y: 0 }, 0, 12, false)).toBeNull();
        expect(headShape('arrow', { x: 0, y: 0 }, 0, 12, false)).toMatchObject({
            filled: false,
            closed: false,
        });
        expect(headShape('hollow', { x: 0, y: 0 }, 0, 12, false)).toMatchObject(
            { filled: false, closed: true },
        );
    });
});
