import { describe, expect, it } from 'vite-plus/test';
import {
    applyBlock,
    filterBlocks,
    MD_BLOCKS,
    slashQuery,
} from './markdownBlocks';

const action = (id: string) => MD_BLOCKS.find((b) => b.id === id)!.action;

describe('slashQuery', () => {
    it('detects "/" at a line start or after a space', () => {
        expect(slashQuery('/tab', 4)).toEqual({ start: 0, query: 'tab' });
        expect(slashQuery('intro\n/', 7)).toEqual({ start: 6, query: '' });
        expect(slashQuery('see /co', 7)).toEqual({ start: 4, query: 'co' });
    });
    it('ignores slashes inside words and urls', () => {
        expect(slashQuery('a/b', 3)).toBeNull();
        expect(slashQuery('https://x', 9)).toBeNull();
    });
});

describe('filterBlocks', () => {
    it('ranks label prefix matches first and searches keywords', () => {
        expect(filterBlocks('tab')[0].id).toBe('table');
        expect(filterBlocks('todo').map((b) => b.id)).toContain('task');
        expect(filterBlocks('zzz')).toEqual([]);
    });
});

describe('applyBlock', () => {
    it('headings replace an existing heading marker', () => {
        expect(applyBlock(action('h2'), '# Title', 3, 3).text).toBe('## Title');
    });
    it('numbered list counts selected lines', () => {
        expect(applyBlock(action('ol'), 'a\nb\nc', 0, 5).text).toBe(
            '1. a\n2. b\n3. c',
        );
    });
    it('wrap selects the placeholder', () => {
        const r = applyBlock(action('bold'), 'x ', 2, 2);
        expect(r.text).toBe('x **bold**');
        expect(r.text.slice(r.s, r.e)).toBe('bold');
    });
    it('blocks go on their own lines and select the editable part', () => {
        const r = applyBlock(action('code'), 'intro', 5, 5);
        expect(r.text).toBe('intro\n\n```js\ncode\n```\n');
        expect(r.text.slice(r.s, r.e)).toBe('code');
        const t = applyBlock(action('table'), '', 0, 0);
        expect(t.text.slice(t.s, t.e)).toBe('Column 1');
    });
});
