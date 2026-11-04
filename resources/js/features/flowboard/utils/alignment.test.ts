import { describe, expect, it } from 'vite-plus/test';
import type {
    BoardElement,
    ConnectorElement,
    ShapeElement,
    StepBadgeElement,
} from '../types/board';
import {
    alignArrowWithShift,
    alignElements,
    alignMovementWithShift,
    calculateDragAlignmentAndGuides,
    getElementBounds,
    getSelectionBounds,
} from './alignment';

const shape = (
    id: string,
    x: number,
    y: number,
    w = 100,
    h = 50,
): ShapeElement => ({
    id,
    type: 'shape',
    shapeType: 'rect',
    x,
    y,
    width: w,
    height: h,
    color: '#000',
    strokeWidth: 2,
});
const step = (id: string, x: number, y: number): StepBadgeElement => ({
    id,
    type: 'step',
    x,
    y,
    radius: 10,
    stepNumber: 1,
    color: '#000',
});
const conn = (over: Partial<ConnectorElement> = {}): ConnectorElement => ({
    id: 'c',
    type: 'arrow',
    startPoint: { x: 50, y: 10 },
    endPoint: { x: 10, y: 90 },
    color: '#000',
    strokeWidth: 2,
    style: 'straight',
    ...over,
});
const at = (els: BoardElement[], id: string) =>
    els.find((e) => e.id === id) as ShapeElement;

describe('getElementBounds / getSelectionBounds', () => {
    it('computes bounds for shapes, steps, connectors and strokes', () => {
        expect(getElementBounds(shape('a', 10, 20))).toMatchObject({
            minX: 10,
            minY: 20,
            maxX: 110,
            maxY: 70,
            width: 100,
            height: 50,
            centerX: 60,
            centerY: 45,
        });
        expect(getElementBounds(step('s', 50, 50))).toMatchObject({
            minX: 40,
            maxX: 60,
            width: 20,
        });
        expect(getElementBounds(conn())).toMatchObject({
            minX: 10,
            minY: 10,
            maxX: 50,
            maxY: 90,
        });
        expect(
            getElementBounds({
                id: 'k',
                type: 'stroke',
                points: [
                    { x: 3, y: 4 },
                    { x: 9, y: 1 },
                ],
                color: '#000',
                width: 2,
            }),
        ).toMatchObject({ minX: 3, minY: 1, maxX: 9, maxY: 4 });
    });

    it('includes branch targets in connector bounds', () => {
        const b = conn({ type: 'branch', branchTargets: [{ x: 200, y: 150 }] });
        expect(getElementBounds(b)).toMatchObject({
            minX: 10,
            minY: 10,
            maxX: 200,
            maxY: 150,
        });
    });

    it('gives a zero box for an empty stroke', () => {
        expect(
            getElementBounds({
                id: 'k',
                type: 'stroke',
                points: [],
                color: '#000',
                width: 2,
            }),
        ).toMatchObject({ width: 0, height: 0 });
    });

    it('merges selection bounds and returns null for none', () => {
        expect(getSelectionBounds([])).toBeNull();
        expect(
            getSelectionBounds([shape('a', 0, 0), shape('b', 200, 100)]),
        ).toMatchObject({
            minX: 0,
            minY: 0,
            maxX: 300,
            maxY: 150,
            centerX: 150,
            centerY: 75,
        });
    });
});

describe('alignArrowWithShift', () => {
    const o = { x: 0, y: 0 };
    it('snaps near-horizontal and near-vertical lines', () => {
        expect(alignArrowWithShift(o, { x: 100, y: 10 })).toMatchObject({
            point: { x: 100, y: 0 },
            angle: 0,
            label: '0°',
        });
        expect(alignArrowWithShift(o, { x: 5, y: 100 })).toMatchObject({
            point: { x: 0, y: 100 },
            angle: 90,
        });
        expect(alignArrowWithShift(o, { x: -100, y: 3 })).toMatchObject({
            point: { x: -100, y: 0 },
            angle: 180,
        });
        expect(alignArrowWithShift(o, { x: 2, y: -100 })).toMatchObject({
            point: { x: 0, y: -100 },
            angle: 270,
        });
    });

    it('snaps diagonals to equal legs', () => {
        expect(alignArrowWithShift(o, { x: 100, y: 80 })).toMatchObject({
            point: { x: 100, y: 100 },
            angle: 45,
        });
        expect(alignArrowWithShift(o, { x: -80, y: 100 })).toMatchObject({
            point: { x: -100, y: 100 },
            angle: 135,
        });
        expect(alignArrowWithShift(o, { x: 100, y: -80 })).toMatchObject({
            point: { x: 100, y: -100 },
            angle: 315,
        });
    });

    it('leaves tiny drags untouched', () => {
        expect(alignArrowWithShift(o, { x: 2, y: 1 })).toMatchObject({
            point: { x: 2, y: 1 },
            angle: 0,
        });
    });

    it('wraps 360 degrees back to 0', () => {
        expect(alignArrowWithShift(o, { x: 100, y: -2 }).angle).toBe(0);
    });
});

describe('alignMovementWithShift', () => {
    it('locks to the dominant axis', () => {
        expect(alignMovementWithShift(10, 3)).toEqual({
            dx: 10,
            dy: 0,
            axis: 'x',
        });
        expect(alignMovementWithShift(3, -10)).toEqual({
            dx: 0,
            dy: -10,
            axis: 'y',
        });
        expect(alignMovementWithShift(5, 5).axis).toBe('x');
    });
});

describe('calculateDragAlignmentAndGuides', () => {
    const moving = [shape('m', 0, 0)];
    const others = [shape('o', 300, 200)];

    it('passes the delta through when there is nothing to snap to', () => {
        expect(
            calculateDragAlignmentAndGuides({
                movingElements: moving,
                otherElements: [],
                rawDx: 7,
                rawDy: 9,
                isShiftHeld: false,
            }),
        ).toEqual({ dx: 7, dy: 9, guides: [], axisLock: null });
    });

    it('applies Shift axis lock', () => {
        const r = calculateDragAlignmentAndGuides({
            movingElements: moving,
            otherElements: [],
            rawDx: 20,
            rawDy: 5,
            isShiftHeld: true,
        });
        expect(r).toMatchObject({ dx: 20, dy: 0, axisLock: 'x' });
    });

    it('snaps x to a nearby edge and emits a vertical guide', () => {
        // moving minX would land at 297 -> snaps to other.minX = 300
        const r = calculateDragAlignmentAndGuides({
            movingElements: moving,
            otherElements: others,
            rawDx: 297,
            rawDy: 0,
            isShiftHeld: false,
        });
        expect(r.dx).toBe(300);
        expect(r.guides).toContainEqual(
            expect.objectContaining({ type: 'vertical', position: 300 }),
        );
    });

    it('snaps y independently', () => {
        const r = calculateDragAlignmentAndGuides({
            movingElements: moving,
            otherElements: others,
            rawDx: 0,
            rawDy: 203,
            isShiftHeld: false,
        });
        expect(r.dy).toBe(200);
        expect(r.guides).toContainEqual(
            expect.objectContaining({ type: 'horizontal', position: 200 }),
        );
    });

    it('does not snap beyond the threshold', () => {
        const r = calculateDragAlignmentAndGuides({
            movingElements: moving,
            otherElements: others,
            rawDx: 150,
            rawDy: 100,
            isShiftHeld: false,
        });
        expect(r).toMatchObject({ dx: 150, dy: 100, guides: [] });
    });

    it('skips snapping on the locked axis', () => {
        const r = calculateDragAlignmentAndGuides({
            movingElements: moving,
            otherElements: others,
            rawDx: 297,
            rawDy: 2,
            isShiftHeld: true,
        });
        expect(r.axisLock).toBe('x');
        expect(r.dy).toBe(0);
        expect(r.guides.every((g) => g.type === 'vertical')).toBe(true);
    });
});

describe('alignElements', () => {
    const els = [
        shape('a', 0, 0, 100, 50),
        shape('b', 50, 100, 40, 30),
        shape('c', 400, 300, 60, 60),
        shape('z', 999, 999),
    ];
    const sel = ['a', 'b', 'c'];

    it('is a no-op with fewer than two selected', () => {
        expect(alignElements(els, ['a'], 'left')).toBe(els);
    });

    it('aligns left / center / right', () => {
        expect(at(alignElements(els, sel, 'left'), 'c').x).toBe(0);
        expect(at(alignElements(els, sel, 'right'), 'b').x).toBe(420); // maxX 460 - width 40
        expect(at(alignElements(els, sel, 'center'), 'a').x).toBe(
            Math.round(230 - 50),
        );
    });

    it('aligns top / middle / bottom', () => {
        expect(at(alignElements(els, sel, 'top'), 'c').y).toBe(0);
        expect(at(alignElements(els, sel, 'bottom'), 'a').y).toBe(310); // maxY 360 - 50
        expect(at(alignElements(els, sel, 'middle'), 'b').y).toBe(
            Math.round(180 - 15),
        );
    });

    it('never touches unselected elements', () => {
        expect(alignElements(els, sel, 'left').find((e) => e.id === 'z')).toBe(
            els[3],
        );
    });

    it('distributes horizontally by left edges', () => {
        const out = alignElements(els, sel, 'distribute-h');
        expect([at(out, 'a').x, at(out, 'b').x, at(out, 'c').x]).toEqual([
            0, 200, 400,
        ]);
    });

    it('distributes vertically by top edges', () => {
        const out = alignElements(els, sel, 'distribute-v');
        expect([at(out, 'a').y, at(out, 'b').y, at(out, 'c').y]).toEqual([
            0, 150, 300,
        ]);
    });

    it('distribute needs three elements', () => {
        expect(alignElements(els, ['a', 'c'], 'distribute-h')).toBe(els);
    });

    it('translates connectors and strokes', () => {
        const arrow = conn({
            id: 'arr',
            startPoint: { x: 200, y: 0 },
            endPoint: { x: 300, y: 10 },
            branchTargets: [{ x: 250, y: 5 }],
        });
        const stroke: BoardElement = {
            id: 'st',
            type: 'stroke',
            points: [
                { x: 500, y: 0 },
                { x: 520, y: 20 },
            ],
            color: '#000',
            width: 2,
        };
        const out = alignElements(
            [shape('a', 0, 0), arrow, stroke],
            ['a', 'arr', 'st'],
            'left',
        );
        const a = out[1] as ConnectorElement;
        expect(a.startPoint).toEqual({ x: 0, y: 0 });
        expect(a.endPoint).toEqual({ x: 100, y: 10 });
        expect(a.branchTargets).toEqual([{ x: 50, y: 5 }]);
        expect((out[2] as { points: unknown }).points).toEqual([
            { x: 0, y: 0 },
            { x: 20, y: 20 },
        ]);
    });
});
