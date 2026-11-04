import { describe, expect, it } from 'vite-plus/test';
import type { BoardElement } from '../types/board';
import { cornerScale, oppositeCorner, scaleElement } from './scaleSelection';
import { getCardDimensions } from './geometry';

const box = { minX: 100, minY: 100, maxX: 300, maxY: 200 }; // 200 x 100

describe('cornerScale', () => {
    it('grows when the bottom-right corner is dragged out', () => {
        expect(cornerScale(box, 'br', 200, 0)).toBe(2);
    });

    it('follows the axis pulled further', () => {
        // x alone would give 1.25, y gives 1.5
        expect(cornerScale(box, 'br', 50, 50)).toBe(1.5);
    });

    it('treats dragging the top-left corner outwards as growing', () => {
        expect(cornerScale(box, 'tl', -100, -50)).toBe(1.5);
    });

    it('never flips or collapses the selection', () => {
        expect(cornerScale(box, 'br', -1000, -1000)).toBeCloseTo(24 / 200);
    });

    it('works for a selection with no height (items on one line)', () => {
        const flat = { minX: 0, minY: 50, maxX: 100, maxY: 50 };
        expect(cornerScale(flat, 'tr', 100, 0)).toBe(2);
    });
});

describe('oppositeCorner', () => {
    it('anchors the corner across from the one being dragged', () => {
        expect(oppositeCorner(box, 'br')).toEqual({ x: 100, y: 100 });
        expect(oppositeCorner(box, 'tl')).toEqual({ x: 300, y: 200 });
        expect(oppositeCorner(box, 'tr')).toEqual({ x: 100, y: 200 });
        expect(oppositeCorner(box, 'bl')).toEqual({ x: 300, y: 100 });
    });
});

describe('scaleElement', () => {
    const anchor = { x: 0, y: 0 };

    it('scales a shape box and its label size', () => {
        const shape: BoardElement = {
            id: 's',
            type: 'shape',
            shapeType: 'rect',
            x: 10,
            y: 20,
            width: 100,
            height: 50,
            color: '#000',
            strokeWidth: 2,
            fontSize: 16,
        };
        expect(scaleElement(shape, anchor, 2)).toMatchObject({
            x: 20,
            y: 40,
            width: 200,
            height: 100,
            fontSize: 32,
            strokeWidth: 2,
        });
    });

    it('scales text size and step radius', () => {
        const text: BoardElement = {
            id: 't',
            type: 'text',
            x: 10,
            y: 10,
            text: 'Hi',
            fontSize: 20,
            color: '#000',
            fontFamily: 'Inter',
        };
        const step: BoardElement = {
            id: 'n',
            type: 'step',
            x: 40,
            y: 40,
            radius: 12,
            stepNumber: 1,
            color: '#000',
        };
        expect(scaleElement(text, anchor, 0.5)).toMatchObject({
            x: 5,
            y: 5,
            fontSize: 10,
        });
        expect(scaleElement(step, anchor, 0.5)).toMatchObject({
            x: 20,
            y: 20,
            radius: 6,
        });
    });

    it('moves every point of a connector and keeps its line width', () => {
        const arrow: BoardElement = {
            id: 'a',
            type: 'arrow',
            startPoint: { x: 10, y: 0 },
            endPoint: { x: 30, y: 40 },
            cornerWaypoints: [{ x: 10, y: 40 }],
            color: '#000',
            strokeWidth: 2,
            style: 'orthogonal',
        };
        expect(scaleElement(arrow, anchor, 2)).toMatchObject({
            startPoint: { x: 20, y: 0 },
            endPoint: { x: 60, y: 80 },
            cornerWaypoints: [{ x: 20, y: 80 }],
            strokeWidth: 2,
        });
    });

    it('keeps a card its own size and moves its centre', () => {
        const card: BoardElement = {
            id: 'c',
            type: 'card',
            x: 100,
            y: 100,
            width: 200,
            height: 120,
            title: 'Step',
            bullets: ['one'],
            color: '#000',
            fontFamily: 'Caveat',
        };
        const { width, height } = getCardDimensions(card);
        const out = scaleElement(card, anchor, 2);
        expect(out).toMatchObject({ width: 200, height: 120 });
        if (out.type !== 'card') throw new Error('expected a card');
        expect(out.x + width / 2).toBeCloseTo((100 + width / 2) * 2, 1);
        expect(out.y + height / 2).toBeCloseTo((100 + height / 2) * 2, 1);
    });
});
