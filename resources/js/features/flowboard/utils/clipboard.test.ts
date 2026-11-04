import { describe, expect, it } from 'vite-plus/test';
import type {
    ConnectorElement,
    FreehandStroke,
    ShapeElement,
} from '../types/board';
import {
    cloneElementWithOffset,
    parsePastedData,
    parsePastedElements,
    relocateWithFreshIds,
} from './clipboard';

const shape: ShapeElement = {
    id: 'shape-1',
    type: 'shape',
    shapeType: 'rect',
    x: 10,
    y: 20,
    width: 80,
    height: 40,
    color: '#000',
    strokeWidth: 2,
};
const arrow: ConnectorElement = {
    id: 'arrow-1',
    type: 'arrow',
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 100, y: 50 },
    color: '#000',
    strokeWidth: 2,
    style: 'straight',
    startAttachment: { elementId: 'shape-1', side: 'right' },
    endAttachment: { elementId: 'x', side: 'left' },
};
const stroke: FreehandStroke = {
    id: 's1',
    type: 'stroke',
    points: [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
    ],
    color: '#000',
    width: 3,
};
const wrap = (data: unknown) =>
    JSON.stringify({ protocol: 'FLOWBOARD_ELEMENT', data });

describe('cloneElementWithOffset', () => {
    it('assigns a new id and offsets position without mutating the source', () => {
        const c = cloneElementWithOffset(shape);
        expect(c.id).not.toBe(shape.id);
        expect(c.id.startsWith('shape-')).toBe(true);
        expect(c).toMatchObject({ x: 45, y: 55, width: 80 });
        expect(shape.x).toBe(10);
    });

    it('honours a custom offset', () => {
        expect(cloneElementWithOffset(shape, 5)).toMatchObject({
            x: 15,
            y: 25,
        });
    });

    it('moves connector points, branch targets and drops attachments', () => {
        const branch: ConnectorElement = {
            ...arrow,
            type: 'branch',
            branchTargets: [{ x: 5, y: 5 }],
            branchTargetAttachments: [null],
        };
        const c = cloneElementWithOffset(branch) as ConnectorElement;
        expect(c.startPoint).toEqual({ x: 35, y: 35 });
        expect(c.endPoint).toEqual({ x: 135, y: 85 });
        expect(c.branchTargets).toEqual([{ x: 40, y: 40 }]);
        expect(c.startAttachment).toBeUndefined();
        expect(c.endAttachment).toBeUndefined();
        expect(c.branchTargetAttachments).toBeUndefined();
        expect(arrow.startAttachment).toBeDefined();
    });

    it('offsets stroke points', () => {
        const c = cloneElementWithOffset(stroke) as FreehandStroke;
        expect(c.points).toEqual([
            { x: 36, y: 37 },
            { x: 38, y: 39 },
        ]);
        expect(stroke.points[0]).toEqual({ x: 1, y: 2 });
    });
});

describe('parsePastedElements', () => {
    it('returns null for empty text', () => {
        expect(parsePastedElements('  \n ', 'Caveat', '#000')).toBeNull();
    });

    it('parses a wrapped array', () => {
        const r = parsePastedElements(wrap([shape, stroke]), 'Caveat', '#000')!;
        expect(r).toHaveLength(2);
        expect(r[0]).toMatchObject({ type: 'shape', x: 45 });
        expect(r[1].type).toBe('stroke');
    });

    it('parses a wrapped single element', () => {
        expect(parsePastedElements(wrap(shape), 'Caveat', '#000')).toHaveLength(
            1,
        );
    });

    it('parses a bare array and a bare element', () => {
        expect(
            parsePastedElements(
                JSON.stringify([shape, shape]),
                'Caveat',
                '#000',
            ),
        ).toHaveLength(2);
        expect(
            parsePastedElements(JSON.stringify(shape), 'Caveat', '#000'),
        ).toHaveLength(1);
    });

    it('turns single-line text into a text note', () => {
        const [el] = parsePastedElements(' hello ', 'Fasthand', '#f00')!;
        expect(el).toMatchObject({
            type: 'text',
            text: 'hello',
            color: '#f00',
            fontFamily: 'Fasthand',
        });
    });

    it('turns multi-line text into a card with title and bullets', () => {
        const [el] = parsePastedElements(
            'Title\n\n one\ntwo',
            'Caveat',
            '#00f',
        )!;
        expect(el).toMatchObject({
            type: 'card',
            title: 'Title',
            bullets: [' one', 'two'],
            color: '#00f',
        });
    });

    it('treats unrelated JSON as plain text', () => {
        const [el] = parsePastedElements('{"foo":1}', 'Caveat', '#000')!;
        expect(el.type).toBe('text');
    });
});

describe('parsePastedData', () => {
    it('parses a wrapped element with a new id', () => {
        const el = parsePastedData(wrap(shape), 'Caveat', '#000')!;
        expect(el.id).not.toBe('shape-1');
    });

    it('returns null for blank input', () => {
        expect(parsePastedData('', 'Caveat', '#000')).toBeNull();
    });
});

describe('relocateWithFreshIds', () => {
    it('copies with new ids, moves everything and keeps arrows glued inside the set', () => {
        const grouped = { ...shape, groupId: 'g1' };
        const [s2, a2, st2] = relocateWithFreshIds(
            [grouped, arrow, stroke],
            100,
            50,
        );
        expect(s2.id).not.toBe('shape-1');
        expect(s2.groupId).toBeTruthy();
        expect(s2.groupId).not.toBe('g1');
        expect(s2).toMatchObject({ x: 110, y: 70 });
        const conn = a2 as ConnectorElement;
        expect(conn.startPoint).toEqual({ x: 100, y: 50 });
        expect(conn.startAttachment).toEqual({
            elementId: s2.id,
            side: 'right',
        }); // remapped to the copy
        expect(conn.endAttachment).toBeUndefined(); // pointed outside the set
        expect((st2 as FreehandStroke).points[0]).toEqual({ x: 101, y: 52 });
    });
});
