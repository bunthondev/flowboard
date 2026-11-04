import { describe, expect, it } from 'vite-plus/test';
import type {
    ConnectorElement,
    ShapeElement,
    TextElement,
} from '../types/board';
import { canQuickConnect, quickConnect } from './quickConnect';
import { getAnchorableBounds } from './geometry';

const src: ShapeElement = {
    id: 'a',
    type: 'shape',
    shapeType: 'rect',
    x: 0,
    y: 0,
    width: 160,
    height: 80,
    color: '#2563eb',
    strokeWidth: 2.5,
    label: 'Start',
};
const opts = {
    style: 'orthogonal' as const,
    strokeWidth: 2.5,
    line: { dashed: false, arrowheads: true },
};

describe('quickConnect', () => {
    it('adds a same-style node in the direction with a glued arrow', () => {
        const res = quickConnect([src], 'a', 'right', opts)!;
        const node = res.elements.find(
            (el) => el.id === res.nodeId,
        ) as ShapeElement;
        expect(node).toMatchObject({
            type: 'shape',
            shapeType: 'rect',
            width: 160,
            height: 80,
            color: '#2563eb',
            label: '',
            x: 250,
            y: 0,
        });
        const arrow = res.elements.find(
            (el) => el.type === 'arrow',
        ) as ConnectorElement;
        expect(arrow.startAttachment?.elementId).toBe('a');
        expect(arrow.endAttachment?.elementId).toBe(node.id);
    });

    it('places below the source for "down", and stacks a second one sideways', () => {
        const first = quickConnect([src], 'a', 'down', opts)!;
        const n1 = first.elements.find(
            (el) => el.id === first.nodeId,
        ) as ShapeElement;
        expect(n1).toMatchObject({ x: 0, y: 170 });
        const second = quickConnect(first.elements, 'a', 'down', opts)!;
        const n2 = second.elements.find(
            (el) => el.id === second.nodeId,
        ) as ShapeElement;
        expect(n2).toMatchObject({ x: 200, y: 170 });
    });

    it('applies the line options and skips locked or non-node sources', () => {
        const res = quickConnect([src], 'a', 'left', {
            ...opts,
            line: { dashed: true, arrowheads: false },
        })!;
        expect(res.elements.find((el) => el.type === 'arrow')).toMatchObject({
            dashed: true,
            showArrowheads: false,
        });
        expect(
            quickConnect([{ ...src, locked: true }], 'a', 'up', opts),
        ).toBeNull();
        expect(
            canQuickConnect({
                id: 't',
                type: 'text',
                x: 0,
                y: 0,
                text: 'x',
                fontSize: 20,
                color: '#000',
                fontFamily: 'Caveat',
            }),
        ).toBe(true);
    });

    it('connects text too: a same-style "New text" beside it, box-aligned, arrow glued', () => {
        const txt: TextElement = {
            id: 't',
            type: 'text',
            x: 100,
            y: 200,
            text: 'Idea',
            fontSize: 24,
            color: '#7c3aed',
            fontFamily: 'Caveat',
            isHeading: true,
        };
        const res = quickConnect([txt], 't', 'right', opts)!;
        const node = res.elements.find(
            (el) => el.id === res.nodeId,
        ) as TextElement;
        expect(node).toMatchObject({
            type: 'text',
            text: 'New text',
            fontSize: 24,
            color: '#7c3aed',
            isHeading: true,
        });
        const a = getAnchorableBounds(txt)!,
            b = getAnchorableBounds(node)!;
        expect(b.x).toBe(Math.round(a.x + a.width + 90));
        expect(
            Math.abs(b.y + b.height / 2 - (a.y + a.height / 2)),
        ).toBeLessThan(1);
        const arrow = res.elements.find(
            (el) => el.type === 'arrow',
        ) as ConnectorElement;
        expect([
            arrow.startAttachment?.elementId,
            arrow.endAttachment?.elementId,
        ]).toEqual(['t', node.id]);
    });
});
