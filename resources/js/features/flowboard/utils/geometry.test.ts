import { describe, expect, it } from 'vite-plus/test';
import type {
    BoardElement,
    ConnectorElement,
    FlowCardElement,
    ShapeElement,
    StepBadgeElement,
} from '../types/board';
import {
    connectorPath,
    calculateCardDimensions,
    distanceToSegment,
    findSnapAnchor,
    getAnchorPoint,
    getAnchorPoints,
    getAnchorableBounds,
    getCardDimensions,
    getCardLineY,
    getElementBox,
    getFacingSide,
    getFontFamilyCss,
    getNextStepNumber,
    isElementInRect,
    pointsToSvgPath,
    syncConnectorAttachments,
} from './geometry';

const shape = (
    id: string,
    x: number,
    y: number,
    w = 100,
    h = 60,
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
const step = (id: string, n: number, x = 0, y = 0): StepBadgeElement => ({
    id,
    type: 'step',
    x,
    y,
    radius: 14,
    stepNumber: n,
    color: '#000',
});
const card = (over: Partial<FlowCardElement> = {}): FlowCardElement => ({
    id: 'card',
    type: 'card',
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    title: 'T',
    bullets: [],
    color: '#000',
    fontFamily: 'Caveat',
    ...over,
});
const arrow = (over: Partial<ConnectorElement> = {}): ConnectorElement => ({
    id: 'arr',
    type: 'arrow',
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 10, y: 10 },
    color: '#000',
    strokeWidth: 2,
    style: 'straight',
    ...over,
});

describe('getNextStepNumber', () => {
    it('starts at 1 on an empty board', () => {
        expect(getNextStepNumber([])).toBe(1);
    });

    it('uses the max of steps and numbered cards', () => {
        expect(
            getNextStepNumber([
                step('a', 2),
                card({ stepNumber: 5 }),
                step('b', 3),
                shape('s', 0, 0),
            ]),
        ).toBe(6);
    });
});

describe('distanceToSegment', () => {
    it('measures perpendicular distance inside the segment', () => {
        expect(
            distanceToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 }),
        ).toBe(3);
    });

    it('clamps to the endpoints', () => {
        expect(
            distanceToSegment({ x: 13, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 }),
        ).toBe(5);
    });

    it('handles a zero-length segment', () => {
        expect(
            distanceToSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 }),
        ).toBe(5);
    });
});

describe('pointsToSvgPath', () => {
    it('returns an empty string with no points', () => {
        expect(pointsToSvgPath([])).toBe('');
    });

    it('starts with a move command', () => {
        expect(
            pointsToSvgPath([
                { x: 1, y: 2 },
                { x: 5, y: 6 },
                { x: 9, y: 9 },
            ]),
        ).toMatch(/^M\s*1[ ,]2/);
    });
});

describe('getFontFamilyCss', () => {
    it('falls back to the whiteboard hand stack', () => {
        expect(getFontFamilyCss()).toBe(getFontFamilyCss('Caveat'));
        expect(getFontFamilyCss('Plus Jakarta Sans')).toContain(
            'Kantumruy Pro',
        );
    });
});

describe('card dimensions', () => {
    it('has minimum size for an empty card', () => {
        expect(calculateCardDimensions('', [])).toEqual({
            width: 190,
            height: 80,
        });
    });

    it('grows with bullets using handwriting line gap', () => {
        // header 44 + 3 * 25 + 14 = 133
        expect(
            calculateCardDimensions('T', ['a', 'b', 'c'], 'Caveat').height,
        ).toBe(133);
        // sans-serif uses a 23px line gap: 44 + 69 + 14 = 127
        expect(
            calculateCardDimensions('T', ['a', 'b', 'c'], 'Plus Jakarta Sans')
                .height,
        ).toBe(127);
    });

    it('accounts for empty lines, dividers and section headers', () => {
        // 44 + 10 (blank) + 18 (divider) + 30 (section) + 25 (bullet) + 14 = 141
        expect(
            calculateCardDimensions('T', ['', '---', '## S', 'x'], 'Caveat')
                .height,
        ).toBe(141);
    });

    it('widens for a long title and with a step number', () => {
        const long = 'x'.repeat(100);
        expect(calculateCardDimensions(long, []).width).toBeGreaterThan(190);
        expect(
            calculateCardDimensions(long, [], 'Caveat', 1).width,
        ).toBeGreaterThan(calculateCardDimensions(long, [], 'Caveat').width);
    });

    it('getCardDimensions ignores stored width/height and defaults the font', () => {
        expect(
            getCardDimensions({
                title: 'T',
                bullets: ['a'],
                width: 999,
                height: 999,
            }),
        ).toEqual(calculateCardDimensions('T', ['a'], 'Caveat'));
    });
});

describe('bounds', () => {
    it('getAnchorableBounds covers steps, shapes and rejects connectors/strokes', () => {
        expect(getAnchorableBounds(step('s', 1, 50, 50))).toEqual({
            x: 36,
            y: 36,
            width: 28,
            height: 28,
        });
        expect(getAnchorableBounds(shape('a', 1, 2, 3, 4))).toEqual({
            x: 1,
            y: 2,
            width: 3,
            height: 4,
        });
        expect(getAnchorableBounds(arrow())).toBeNull();
    });

    it('getElementBox derives boxes for connectors and strokes', () => {
        expect(
            getElementBox(
                arrow({
                    startPoint: { x: 10, y: 20 },
                    endPoint: { x: 40, y: 5 },
                }),
            ),
        ).toEqual({ x: 10, y: 5, width: 30, height: 15 });
        expect(
            getElementBox({
                id: 's',
                type: 'stroke',
                points: [
                    { x: 1, y: 1 },
                    { x: 4, y: 9 },
                ],
                color: '#000',
                width: 2,
            }),
        ).toEqual({ x: 1, y: 1, width: 3, height: 8 });
        expect(
            getElementBox({
                id: 's',
                type: 'stroke',
                points: [],
                color: '#000',
                width: 2,
            }),
        ).toBeNull();
    });

    it('getElementBox for a branch uses its targets instead of endPoint', () => {
        const b = arrow({
            type: 'branch',
            startPoint: { x: 0, y: 0 },
            endPoint: { x: 1, y: 1 },
            branchTargets: [
                { x: 50, y: 40 },
                { x: 60, y: -10 },
            ],
        });
        expect(getElementBox(b)).toEqual({
            x: 0,
            y: -10,
            width: 60,
            height: 50,
        });
    });
});

describe('isElementInRect', () => {
    const rect = { x: 0, y: 0, width: 100, height: 100 };

    it('detects overlapping and disjoint shapes', () => {
        expect(isElementInRect(shape('a', 90, 90), rect)).toBe(true);
        expect(isElementInRect(shape('a', 200, 200), rect)).toBe(false);
    });

    it('handles steps', () => {
        expect(isElementInRect(step('s', 1, 110, 50), rect)).toBe(true);
        expect(isElementInRect(step('s', 1, 130, 50), rect)).toBe(false);
    });

    it('selects a connector when either end is inside', () => {
        expect(
            isElementInRect(
                arrow({
                    startPoint: { x: 50, y: 50 },
                    endPoint: { x: 500, y: 500 },
                }),
                rect,
            ),
        ).toBe(true);
        expect(
            isElementInRect(
                arrow({
                    startPoint: { x: 300, y: 300 },
                    endPoint: { x: 500, y: 500 },
                }),
                rect,
            ),
        ).toBe(false);
    });

    it('selects strokes by point', () => {
        expect(
            isElementInRect(
                {
                    id: 's',
                    type: 'stroke',
                    points: [
                        { x: 500, y: 500 },
                        { x: 5, y: 5 },
                    ],
                    color: '#000',
                    width: 2,
                },
                rect,
            ),
        ).toBe(true);
    });

    it('only selects artboards that are fully enclosed', () => {
        const ab: BoardElement = {
            id: 'ab',
            type: 'artboard',
            x: 10,
            y: 10,
            width: 50,
            height: 50,
            name: 'A',
            fill: '#fff',
        };
        expect(isElementInRect(ab, rect)).toBe(true);
        expect(isElementInRect({ ...ab, width: 500 }, rect)).toBe(false);
    });
});

describe('anchors', () => {
    const s = shape('a', 0, 0, 100, 60);

    it('places side anchors 4px off the border', () => {
        expect(getAnchorPoint(s, 'top')).toEqual({ x: 50, y: -4 });
        expect(getAnchorPoint(s, 'bottom')).toEqual({ x: 50, y: 64 });
        expect(getAnchorPoint(s, 'left')).toEqual({ x: -4, y: 30 });
        expect(getAnchorPoint(s, 'right')).toEqual({ x: 104, y: 30 });
    });

    it('returns null for non-anchorable elements and unknown card sides', () => {
        expect(getAnchorPoint(arrow(), 'top')).toBeNull();
        expect(getAnchorPoint(s, 'header-left')).toBeNull();
    });

    it('getFacingSide picks the side facing a point', () => {
        expect(getFacingSide(s, { x: 500, y: 30 })).toBe('right');
        expect(getFacingSide(s, { x: -500, y: 30 })).toBe('left');
        expect(getFacingSide(s, { x: 50, y: 500 })).toBe('bottom');
        expect(getFacingSide(s, { x: 50, y: -500 })).toBe('top');
        expect(getFacingSide(arrow(), { x: 0, y: 0 })).toBe('right');
    });

    it('card anchors include header and non-empty, non-divider lines', () => {
        const c = card({ bullets: ['a', '', '---', 'b'] });
        const sides = getAnchorPoints(c).map((p) => p.side);
        expect(sides).toEqual(
            expect.arrayContaining([
                'top',
                'header-left',
                'header-right',
                'line-0-left',
                'line-3-right',
            ]),
        );
        expect(sides).not.toContain('line-1-left');
        expect(sides).not.toContain('line-2-left');
    });

    it('getCardLineY advances by line type', () => {
        const c = card({ y: 100, bullets: ['a', '', '---', '## H', 'b'] });
        expect(getCardLineY(c, 'header')).toBe(124);
        expect(getCardLineY(c, 0)).toBe(158);
        expect(getCardLineY(c, 1)).toBe(158 + 25);
        expect(getCardLineY(c, 2)).toBe(158 + 25 + 10);
        expect(getCardLineY(c, 3)).toBe(158 + 25 + 10 + 18 + 4); // section header nudged by 4
        expect(getCardLineY(c, 4)).toBe(158 + 25 + 10 + 18 + 30);
    });
});

describe('findSnapAnchor', () => {
    const a = shape('a', 0, 0, 100, 60);

    it('snaps to a nearby anchor dot and pins that side', () => {
        const r = findSnapAnchor([a], { x: 52, y: -6 }, 10)!;
        expect(r.attachment).toEqual({ elementId: 'a', side: 'top' });
        expect(r.point).toEqual({ x: 50, y: -4 });
    });

    it('auto-attaches on the side facing `towards` when dropped inside', () => {
        const r = findSnapAnchor([a], { x: 30, y: 30 }, 2, { x: 1000, y: 30 })!;
        expect(r.attachment).toEqual({
            elementId: 'a',
            side: 'right',
            auto: true,
        });
    });

    it('falls back to the nearest anchor when no direction is given', () => {
        const r = findSnapAnchor([a], { x: 90, y: 30 }, 2)!;
        expect(r.attachment).toMatchObject({ side: 'right', auto: true });
    });

    it('returns null away from everything and ignores artboards when dropped inside', () => {
        expect(findSnapAnchor([a], { x: 500, y: 500 }, 10)).toBeNull();
        const ab: BoardElement = {
            id: 'ab',
            type: 'artboard',
            x: 0,
            y: 0,
            width: 500,
            height: 500,
            name: 'A',
            fill: '#fff',
        };
        expect(
            findSnapAnchor([ab], { x: 250, y: 250 }, 5, { x: 0, y: 0 }),
        ).toBeNull();
    });
});

describe('syncConnectorAttachments', () => {
    it('returns the same array when nothing is attached', () => {
        const els = [shape('a', 0, 0), arrow()];
        expect(syncConnectorAttachments(els)).toBe(els);
    });

    it('moves an attached end to the anchor and clears manual corners', () => {
        const a = shape('a', 0, 0, 100, 60);
        const c = arrow({
            startPoint: { x: 0, y: 0 },
            endPoint: { x: 400, y: 30 },
            startAttachment: { elementId: 'a', side: 'right' },
            cornerWaypoints: [{ x: 1, y: 1 }],
        });
        const out = syncConnectorAttachments([a, c]);
        const r = out[1] as ConnectorElement;
        expect(r.startPoint).toEqual({ x: 104, y: 30 });
        expect(r.endPoint).toEqual({ x: 400, y: 30 });
        expect(r.cornerWaypoints).toBeUndefined();
    });

    it('is stable once synced', () => {
        const a = shape('a', 0, 0, 100, 60);
        const c = arrow({ startAttachment: { elementId: 'a', side: 'right' } });
        const once = syncConnectorAttachments([a, c]);
        expect(syncConnectorAttachments(once)).toBe(once);
    });

    it('with prev, re-routes only connectors whose attached elements changed', () => {
        const a = shape('a', 0, 0, 100, 60);
        const b = shape('b', 0, 300, 100, 60);
        const ca = arrow({
            id: 'ca',
            startAttachment: { elementId: 'a', side: 'right' },
        });
        const cb = arrow({
            id: 'cb',
            startAttachment: { elementId: 'b', side: 'right' },
        });
        const prev = syncConnectorAttachments([a, b, ca, cb]);
        const moved = prev.map((el) => (el.id === 'a' ? { ...a, x: 50 } : el));
        const out = syncConnectorAttachments(moved, prev);
        expect(out[2]).not.toBe(prev[2]);
        expect(out[3]).toBe(prev[3]);
    });

    it('re-picks the side for auto attachments as the other end moves', () => {
        const a = shape('a', 0, 0, 100, 60);
        const c = arrow({
            startPoint: { x: 0, y: 0 },
            endPoint: { x: 50, y: 500 },
            startAttachment: { elementId: 'a', side: 'right', auto: true },
        });
        const r = syncConnectorAttachments([a, c])[1] as ConnectorElement;
        expect(r.startAttachment?.side).toBe('bottom');
        expect(r.startPoint).toEqual({ x: 50, y: 64 });
    });

    it('drops attachments to deleted elements but keeps the point', () => {
        const c = arrow({
            startPoint: { x: 7, y: 8 },
            startAttachment: { elementId: 'gone', side: 'left' },
        });
        const r = syncConnectorAttachments([c])[0] as ConnectorElement;
        expect(r.startAttachment).toBeUndefined();
        expect(r.startPoint).toEqual({ x: 7, y: 8 });
    });

    it('syncs branch targets', () => {
        const a = shape('a', 0, 0, 100, 60);
        const t = shape('t', 300, 200, 100, 60);
        const b = arrow({
            type: 'branch',
            startPoint: { x: 0, y: 0 },
            endPoint: { x: 0, y: 0 },
            branchTargets: [{ x: 0, y: 0 }],
            startAttachment: { elementId: 'a', side: 'right' },
            branchTargetAttachments: [{ elementId: 't', side: 'left' }],
        });
        const r = syncConnectorAttachments([a, t, b])[2] as ConnectorElement;
        expect(r.branchTargets).toEqual([{ x: 296, y: 230 }]);
        expect(r.startPoint).toEqual({ x: 104, y: 30 });
    });
});

describe('connectorPath side-aware routing', () => {
    const conn = (
        start: { x: number; y: number },
        end: { x: number; y: number },
        s: 'top' | 'bottom' | 'left' | 'right',
        e: 'top' | 'bottom' | 'left' | 'right',
        extra: Partial<ConnectorElement> = {},
    ): ConnectorElement => ({
        id: 'c',
        type: 'arrow',
        startPoint: start,
        endPoint: end,
        color: '#000',
        strokeWidth: 2,
        style: 'orthogonal',
        startAttachment: { elementId: 'a', side: s },
        endAttachment: { elementId: 'b', side: e },
        ...extra,
    });

    it('routes bottom -> top as a Z with the jog half way, even for small gaps', () => {
        expect(
            connectorPath(
                conn({ x: 0, y: 0 }, { x: 100, y: 30 }, 'bottom', 'top'),
            ).waypoints,
        ).toEqual([
            { x: 0, y: 0 },
            { x: 0, y: 15 },
            { x: 100, y: 15 },
            { x: 100, y: 30 },
        ]);
    });

    it('uses a single L when leaving vertically and entering a side ahead', () => {
        expect(
            connectorPath(
                conn({ x: 0, y: 0 }, { x: 200, y: 100 }, 'bottom', 'left'),
            ).waypoints,
        ).toEqual([
            { x: 0, y: 0 },
            { x: 0, y: 100 },
            { x: 200, y: 100 },
        ]);
    });

    it('leaves and enters perpendicular to each side when they point away', () => {
        const pts = connectorPath(
            conn({ x: 0, y: 100 }, { x: 200, y: 0 }, 'bottom', 'bottom'),
        ).waypoints;
        expect(pts[1].x).toBe(0);
        expect(pts[pts.length - 2].x).toBe(200);
    });

    it('a dragged corner slides the middle segment and keeps turns square', () => {
        const c = conn({ x: 0, y: 0 }, { x: 100, y: 100 }, 'bottom', 'top', {
            cornerWaypoints: [
                { x: 0, y: 80 },
                { x: 100, y: 50 },
            ],
        });
        expect(connectorPath(c).waypoints).toEqual([
            { x: 0, y: 0 },
            { x: 0, y: 80 },
            { x: 100, y: 80 },
            { x: 100, y: 100 },
        ]);
    });
});

describe('syncConnectorAttachments side choice', () => {
    const card = (id: string, x: number, y: number): FlowCardElement => ({
        id,
        type: 'card',
        x,
        y,
        width: 250,
        height: 75,
        title: id,
        bullets: ['line'],
        color: '#d92626',
        fontFamily: 'Caveat',
    });
    it('steers a pinned arrow off a backwards side and around a box in the way', () => {
        const arrow: ConnectorElement = {
            id: 'a',
            type: 'arrow',
            startPoint: { x: 0, y: 0 },
            endPoint: { x: 1, y: 1 },
            color: '#000',
            strokeWidth: 2,
            style: 'curved',
            startAttachment: { elementId: 'tax', side: 'right' },
            endAttachment: { elementId: 'ows', side: 'header-left' },
        };
        const out = syncConnectorAttachments([
            card('tax', 100, 100),
            card('normal', 100, 200),
            card('ows', 190, 420),
            arrow,
        ]);
        const synced = out.find((el) => el.id === 'a') as ConnectorElement;
        expect(synced.endAttachment?.side).toBe('top');
        expect(synced.startAttachment?.side).not.toBe('bottom'); // bottom would run through "normal"
    });
});
