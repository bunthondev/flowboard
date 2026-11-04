import { describe, expect, it } from 'vite-plus/test';
import { parseMarkdown, toggleTaskLine } from './markdown';

describe('parseMarkdown', () => {
    it('headings, paragraphs, rules and code', () => {
        const b = parseMarkdown(
            '# Title\n\nSome text\nmore\n\n---\n\n```ts\nconst a = 1;\n```',
        );
        expect(b).toEqual([
            { type: 'heading', level: 1, text: 'Title' },
            { type: 'paragraph', text: 'Some text\nmore' },
            { type: 'hr' },
            { type: 'code', lang: 'ts', code: 'const a = 1;' },
        ]);
    });

    it('tables with alignment and escaped pipes', () => {
        const [t] = parseMarkdown('| A | B |\n|:---|:---:|\n| 1 | a \\| b |');
        expect(t).toEqual({
            type: 'table',
            align: ['left', 'center'],
            head: ['A', 'B'],
            rows: [['1', 'a | b']],
        });
    });

    it('nested and task lists keep source lines', () => {
        const [l] = parseMarkdown('- [ ] one\n  - child\n- [x] two');
        expect(l.type).toBe('list');
        if (l.type !== 'list') return;
        expect(l.items.map((i) => [i.text, i.checked, i.line])).toEqual([
            ['one', false, 0],
            ['two', true, 2],
        ]);
        expect(l.items[0].children[0]).toMatchObject({
            type: 'list',
            items: [{ text: 'child', checked: null }],
        });
    });

    it('ordered list start', () => {
        expect(parseMarkdown('3. a\n4. b')[0]).toMatchObject({
            type: 'list',
            ordered: true,
            start: 3,
        });
    });

    it('blockquote tasks map to source lines', () => {
        const [q] = parseMarkdown('para\n\n> - [ ] quoted');
        expect(q).toMatchObject({ type: 'paragraph' });
        const [, quote] = parseMarkdown('para\n\n> - [ ] quoted');
        expect(quote).toMatchObject({
            type: 'quote',
            children: [{ type: 'list', items: [{ line: 2 }] }],
        });
    });
});

describe('toggleTaskLine', () => {
    it('flips a checkbox on the given line only', () => {
        const md = '- [ ] a\n- [x] b\n1. [ ] c';
        expect(toggleTaskLine(md, 0)).toBe('- [x] a\n- [x] b\n1. [ ] c');
        expect(toggleTaskLine(md, 1)).toBe('- [ ] a\n- [ ] b\n1. [ ] c');
        expect(toggleTaskLine(md, 2)).toBe('- [ ] a\n- [x] b\n1. [x] c');
    });
});

describe('renderInline', () => {
    it('nested formatting terminates and keeps text', async () => {
        const { renderToStaticMarkup } = await import('react-dom/server');
        const { renderInline } = await import('./markdown');
        const html = renderToStaticMarkup(
            <>
                {renderInline(
                    '**Author** and [**bold** link](https://example.com) `x`',
                )}
            </>,
        );
        expect(html).toBe(
            '<strong>Author</strong> and <a href="https://example.com"><strong>bold</strong> link</a> <code>x</code>',
        );
    });

    it('drops unsafe link targets', async () => {
        const { renderToStaticMarkup } = await import('react-dom/server');
        const { renderInline } = await import('./markdown');
        expect(
            renderToStaticMarkup(
                <>{renderInline('[x](javascript:alert(1))')}</>,
            ),
        ).not.toContain('href');
    });
});
