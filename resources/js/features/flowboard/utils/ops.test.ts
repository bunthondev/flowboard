import { describe, expect, it } from 'vite-plus/test';
import type { BoardElement } from '../types/board';
import {
    MAX_HISTORY,
    MAX_IMAGE_SRC,
    applyElementOp,
    cleanElements,
    isValidElement,
    patchExisting,
    pushHistory,
    rebasePending,
} from './ops';

const text = (id: string, x = 0): BoardElement =>
    ({
        id,
        type: 'text',
        x,
        y: 0,
        text: id,
        fontSize: 12,
        color: '#000',
        fontFamily: 'Caveat',
    }) as BoardElement;
const ids = (els: BoardElement[]) => els.map((e) => e.id);

describe('applyElementOp upsert', () => {
    it('dedupes ids inside one upsert (last wins)', () => {
        const out = applyElementOp([text('a')], {
            t: 'upsert',
            boardId: 'b',
            elements: [text('n', 1), text('n', 2), text('a', 5)],
        });
        expect(ids(out)).toEqual(['a', 'n']);
        expect((out[1] as { x: number }).x).toBe(2);
    });
});

describe('rebasePending', () => {
    it('replays local edits on top of a newer server copy', () => {
        const synced = [text('a'), text('b')];
        const local = [text('a', 9), text('b'), text('c')]; // moved a, added c while offline
        const server = [text('a'), text('b'), text('d')]; // someone added d
        const out = rebasePending('b1', server, synced, local);
        expect(ids(out).sort()).toEqual(['a', 'b', 'c', 'd']);
        expect((out.find((e) => e.id === 'a') as { x: number }).x).toBe(9);
    });
    it('local deletes win, and nothing pending returns the server copy', () => {
        const server = [text('a'), text('b')];
        expect(
            ids(
                rebasePending(
                    'b1',
                    server,
                    [text('a'), text('b')],
                    [text('a')],
                ),
            ),
        ).toEqual(['a']);
        expect(rebasePending('b1', server, server, server)).toBe(server);
    });
});

describe('patchExisting (remote ops into undo snapshots)', () => {
    it('never inserts, only updates existing ids', () => {
        const snap = [text('a')];
        expect(
            ids(
                patchExisting(snap, {
                    t: 'upsert',
                    boardId: 'b',
                    elements: [text('a', 3), text('z')],
                }),
            ),
        ).toEqual(['a']);
        expect(
            (
                patchExisting(snap, {
                    t: 'upsert',
                    boardId: 'b',
                    elements: [text('a', 3)],
                })[0] as { x: number }
            ).x,
        ).toBe(3);
    });
    it('delete removes and order reorders existing only', () => {
        const snap = [text('a'), text('b'), text('c')];
        expect(
            ids(patchExisting(snap, { t: 'delete', boardId: 'b', ids: ['b'] })),
        ).toEqual(['a', 'c']);
        expect(
            ids(
                patchExisting(snap, {
                    t: 'order',
                    boardId: 'b',
                    ids: ['c', 'zz', 'a'],
                }),
            ),
        ).toEqual(['c', 'a', 'b']);
    });
});

describe('pushHistory', () => {
    it('drops redo entries and caps at MAX_HISTORY', () => {
        const r = pushHistory([[text('a')], [text('b')], [text('c')]], 0, [
            text('x'),
        ]);
        expect(r.history.length).toBe(2);
        expect(r.index).toBe(1);
        let h: BoardElement[][] = [[]];
        let index = 0;
        for (let i = 0; i < MAX_HISTORY + 20; i++)
            ({ history: h, index } = pushHistory(h, index, [text(`e${i}`)]));
        expect(h.length).toBe(MAX_HISTORY);
        expect(index).toBe(MAX_HISTORY - 1);
        expect(h[index][0].id).toBe(`e${MAX_HISTORY + 19}`);
    });
});

describe('element validation', () => {
    it('rejects unknown types, bad geometry, long ids', () => {
        expect(isValidElement({ id: 'a', type: 'arrow' })).toBe(false);
        expect(isValidElement({ id: 'a', type: 'evil', x: 0, y: 0 })).toBe(
            false,
        );
        expect(isValidElement({ id: 'a', type: 'text', x: NaN, y: 0 })).toBe(
            false,
        );
        expect(
            isValidElement({ id: 'a'.repeat(101), type: 'text', x: 0, y: 0 }),
        ).toBe(false);
        expect(
            isValidElement({ id: 'a', type: 'stroke', points: [{ x: 1 }] }),
        ).toBe(false);
    });
    it('accepts valid ones and cleanElements dedupes ids', () => {
        const arrow = {
            id: 'r',
            type: 'arrow',
            startPoint: { x: 0, y: 0 },
            endPoint: { x: 1, y: 1 },
        };
        expect(isValidElement(arrow)).toBe(true);
        expect(
            isValidElement({
                id: 's',
                type: 'stroke',
                points: [{ x: 0, y: 0 }],
            }),
        ).toBe(true);
        expect(cleanElements([arrow, arrow, null, { id: 'q' }]).length).toBe(1);
        expect(cleanElements('nope')).toEqual([]);
    });
    it('images: embedded data URLs of known types only, within the size cap', () => {
        const img = (src: unknown) => ({
            id: 'i',
            type: 'image',
            x: 0,
            y: 0,
            width: 10,
            height: 10,
            src,
        });
        expect(isValidElement(img('data:image/png;base64,iVBORw0KGgo='))).toBe(
            true,
        );
        expect(
            isValidElement(img('data:image/svg+xml;charset=utf-8,%3Csvg%3E')),
        ).toBe(true);
        expect(isValidElement(img('https://example.com/a.png'))).toBe(false); // no remote URLs
        expect(isValidElement(img('data:text/html,<script>'))).toBe(false);
        expect(isValidElement(img(42))).toBe(false);
        expect(
            isValidElement(
                img('data:image/png;base64,' + 'A'.repeat(MAX_IMAGE_SRC)),
            ),
        ).toBe(false);
        expect(
            isValidElement({
                ...img('data:image/png;base64,AA=='),
                width: NaN,
            }),
        ).toBe(false);
    });
});
