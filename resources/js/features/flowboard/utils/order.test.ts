import { describe, expect, it } from 'vite-plus/test';
import type { BoardElement } from '../types/board';
import { bringForward, bringToFront, sendBackward, sendToBack } from './order';

const text = (id: string): BoardElement => ({
    id,
    type: 'text',
    x: 0,
    y: 0,
    text: id,
    fontSize: 20,
    color: '#000',
    fontFamily: 'Caveat',
});
const board = (id: string): BoardElement => ({
    id,
    type: 'artboard',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    name: id,
    fill: '#fff',
});
const ids = (els: BoardElement[]) => els.map((e) => e.id);

describe('layer ordering', () => {
    const els = [board('ab'), text('a'), text('b'), text('c'), text('d')];

    it('bringToFront moves selection to the top, keeping artboards at the base', () => {
        expect(ids(bringToFront(els, ['a', 'c']))).toEqual([
            'ab',
            'b',
            'd',
            'a',
            'c',
        ]);
    });

    it('sendToBack moves selection directly above artboards', () => {
        expect(ids(sendToBack(els, ['b', 'd']))).toEqual([
            'ab',
            'b',
            'd',
            'a',
            'c',
        ]);
    });

    it('bringForward steps adjacent selections together', () => {
        expect(ids(bringForward(els, ['a', 'b']))).toEqual([
            'ab',
            'c',
            'a',
            'b',
            'd',
        ]);
    });

    it('bringForward leaves a selection already on top', () => {
        expect(ids(bringForward(els, ['d']))).toEqual(ids(els));
    });

    it('sendBackward steps adjacent selections together', () => {
        expect(ids(sendBackward(els, ['c', 'd']))).toEqual([
            'ab',
            'a',
            'c',
            'd',
            'b',
        ]);
    });

    it('sendBackward never goes below artboards', () => {
        expect(ids(sendBackward(els, ['a']))).toEqual(ids(els));
    });

    it('is a no-op for an empty or unknown selection', () => {
        expect(bringToFront(els, [])).toBe(els);
        expect(sendToBack(els, ['nope'])).toBe(els);
        expect(bringForward(els, [])).toBe(els);
        expect(sendBackward(els, [])).toBe(els);
    });

    it('pulls artboards to the base even if they were later in the list', () => {
        expect(
            ids(bringToFront([text('a'), board('ab'), text('b')], ['a'])),
        ).toEqual(['ab', 'b', 'a']);
    });
});
