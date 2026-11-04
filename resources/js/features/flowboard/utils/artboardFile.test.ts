import { describe, expect, it } from 'vite-plus/test';
import type {
    ArtboardElement,
    BoardElement,
    ConnectorElement,
    ShapeElement,
} from '../types/board';
import {
    getArtboardContents,
    parseArtboardFile,
    placeImportedArtboard,
} from './artboardFile';

const artboard: ArtboardElement = {
    id: 'ab',
    type: 'artboard',
    x: 100,
    y: 100,
    width: 200,
    height: 200,
    name: 'A',
    fill: '#fff',
};
const shape = (id: string, x: number, y: number): ShapeElement => ({
    id,
    type: 'shape',
    shapeType: 'rect',
    x,
    y,
    width: 20,
    height: 20,
    color: '#000',
    strokeWidth: 2,
});
const file = (extra: object = {}) =>
    JSON.stringify({
        protocol: 'FLOWBOARD_ARTBOARD',
        version: 1,
        artboard,
        elements: [],
        ...extra,
    });

describe('parseArtboardFile', () => {
    it('accepts a valid file', () => {
        expect(parseArtboardFile(file())?.artboard.id).toBe('ab');
    });

    it('rejects wrong protocol, missing artboard, bad elements and invalid JSON', () => {
        expect(parseArtboardFile(file({ protocol: 'OTHER' }))).toBeNull();
        expect(
            parseArtboardFile(file({ artboard: { type: 'card' } })),
        ).toBeNull();
        expect(parseArtboardFile(file({ elements: 'x' }))).toBeNull();
        expect(parseArtboardFile('not json')).toBeNull();
        expect(parseArtboardFile('null')).toBeNull();
    });
});

describe('getArtboardContents', () => {
    it('includes elements whose center is inside the frame, excluding artboards', () => {
        const inside = shape('in', 150, 150);
        const straddling = shape('edge', 290, 150); // center x = 300, on the boundary
        const outside = shape('out', 400, 400);
        const other: ArtboardElement = { ...artboard, id: 'ab2' };
        const result = getArtboardContents(artboard, [
            artboard,
            other,
            inside,
            straddling,
            outside,
        ]);
        expect(result.map((e) => e.id)).toEqual(['in', 'edge']);
    });
});

describe('placeImportedArtboard', () => {
    it('recenters on the target, assigns fresh ids and remaps attachments', () => {
        const a = shape('a', 110, 110);
        const conn: ConnectorElement = {
            id: 'c',
            type: 'arrow',
            startPoint: { x: 120, y: 120 },
            endPoint: { x: 200, y: 200 },
            color: '#000',
            strokeWidth: 2,
            style: 'straight',
            startAttachment: { elementId: 'a', side: 'right' },
            endAttachment: { elementId: 'gone', side: 'left' },
        };
        const parsed = parseArtboardFile(file({ elements: [a, conn] }))!;
        const out = placeImportedArtboard(parsed, { x: 1000, y: 500 });
        // artboard center (200,200) -> (1000,500): dx 800, dy 300
        expect(out[0]).toMatchObject({ type: 'artboard', x: 900, y: 400 });
        expect(out[1]).toMatchObject({ x: 910, y: 410 });
        const c = out[2] as ConnectorElement;
        expect(c.startPoint).toEqual({ x: 920, y: 420 });
        expect(c.startAttachment?.elementId).toBe(out[1].id);
        expect(c.endAttachment).toBeUndefined();
        expect(new Set(out.map((e) => e.id)).size).toBe(3);
        expect(out.map((e) => e.id)).not.toContain('a');
    });

    it('does not mutate the parsed file', () => {
        const parsed = parseArtboardFile(
            file({ elements: [shape('a', 110, 110)] }),
        )!;
        placeImportedArtboard(parsed, { x: 0, y: 0 });
        expect(parsed.artboard.x).toBe(100);
        expect((parsed.elements[0] as BoardElement & { x: number }).x).toBe(
            110,
        );
    });
});
