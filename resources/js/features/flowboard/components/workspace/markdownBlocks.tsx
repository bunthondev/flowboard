// What the Markdown editor can insert (Insert menu and "/" commands), and how each edits the text.
import {
    Bold,
    Italic,
    Strikethrough,
    Heading1,
    Heading2,
    Heading3,
    List,
    ListOrdered,
    ListChecks,
    Quote,
    Code,
    SquareCode,
    Table,
    Link2,
    Minus,
    Info,
    CalendarDays,
    CircleCheckBig,
    Gavel,
} from 'lucide-react';
import { todayIso } from '../../utils/notesStore';

export type BlockAction =
    /** prefix every selected line (a function gets the line index, for numbered lists) */
    | { kind: 'prefix'; prefix: string | ((i: number) => string) }
    /** wrap the selection (or the placeholder) */
    | { kind: 'wrap'; before: string; after: string; placeholder: string }
    /** a block on its own lines; [selFrom, selTo) is selected inside it afterwards */
    | {
          kind: 'block';
          text: string | (() => string);
          selFrom?: number;
          selTo?: number;
      }
    /** plain text at the cursor */
    | { kind: 'text'; text: string | (() => string) };

export interface MdBlock {
    id: string;
    label: string;
    group: 'Text' | 'Lists' | 'Inline' | 'Blocks';
    /** the Markdown it writes, shown so people learn it */
    syntax: string;
    keywords: string;
    icon: React.ReactNode;
    action: BlockAction;
    /** left out of the compact (task description) toolbar's quick buttons */
    quick?: boolean;
}

const I = 15;
export const MD_BLOCKS: MdBlock[] = [
    {
        id: 'h1',
        label: 'Heading 1',
        group: 'Text',
        syntax: '# ',
        keywords: 'title h1 big',
        icon: <Heading1 size={I} />,
        action: { kind: 'prefix', prefix: '# ' },
    },
    {
        id: 'h2',
        label: 'Heading 2',
        group: 'Text',
        syntax: '## ',
        keywords: 'section h2',
        icon: <Heading2 size={I} />,
        action: { kind: 'prefix', prefix: '## ' },
        quick: true,
    },
    {
        id: 'h3',
        label: 'Heading 3',
        group: 'Text',
        syntax: '### ',
        keywords: 'subsection h3',
        icon: <Heading3 size={I} />,
        action: { kind: 'prefix', prefix: '### ' },
    },
    {
        id: 'quote',
        label: 'Quote',
        group: 'Text',
        syntax: '> ',
        keywords: 'blockquote citation',
        icon: <Quote size={I} />,
        action: { kind: 'prefix', prefix: '> ' },
    },
    {
        id: 'callout',
        label: 'Note callout',
        group: 'Text',
        syntax: '> **Note:** ',
        keywords: 'callout info warning tip important',
        icon: <Info size={I} />,
        action: {
            kind: 'block',
            text: '> **Note:** text',
            selFrom: 12,
            selTo: 16,
        },
    },

    {
        id: 'ul',
        label: 'Bulleted list',
        group: 'Lists',
        syntax: '- ',
        keywords: 'bullet unordered ul',
        icon: <List size={I} />,
        action: { kind: 'prefix', prefix: '- ' },
        quick: true,
    },
    {
        id: 'ol',
        label: 'Numbered list',
        group: 'Lists',
        syntax: '1. ',
        keywords: 'ordered numbers ol steps',
        icon: <ListOrdered size={I} />,
        action: { kind: 'prefix', prefix: (i) => `${i + 1}. ` },
        quick: true,
    },
    {
        id: 'task',
        label: 'Checklist',
        group: 'Lists',
        syntax: '- [ ] ',
        keywords: 'todo task checkbox check',
        icon: <ListChecks size={I} />,
        action: { kind: 'prefix', prefix: '- [ ] ' },
        quick: true,
    },
    {
        id: 'action',
        label: 'Action item',
        group: 'Lists',
        syntax: '- [ ] … **Owner:** … **Due:** …',
        keywords: 'action owner due meeting follow up',
        icon: <CircleCheckBig size={I} />,
        action: {
            kind: 'block',
            text: () =>
                `- [ ] Action — **Owner:** name — **Due:** ${todayIso()}`,
            selFrom: 6,
            selTo: 12,
        },
    },
    {
        id: 'decision',
        label: 'Decision',
        group: 'Lists',
        syntax: '- **Decision:** ',
        keywords: 'decision agreed meeting',
        icon: <Gavel size={I} />,
        action: {
            kind: 'block',
            text: '- **Decision:** what was decided',
            selFrom: 16,
            selTo: 32,
        },
    },

    {
        id: 'bold',
        label: 'Bold',
        group: 'Inline',
        syntax: '**text**',
        keywords: 'strong b',
        icon: <Bold size={I} />,
        action: {
            kind: 'wrap',
            before: '**',
            after: '**',
            placeholder: 'bold',
        },
        quick: true,
    },
    {
        id: 'italic',
        label: 'Italic',
        group: 'Inline',
        syntax: '_text_',
        keywords: 'emphasis i',
        icon: <Italic size={I} />,
        action: {
            kind: 'wrap',
            before: '_',
            after: '_',
            placeholder: 'italic',
        },
        quick: true,
    },
    {
        id: 'strike',
        label: 'Strikethrough',
        group: 'Inline',
        syntax: '~~text~~',
        keywords: 'strike delete',
        icon: <Strikethrough size={I} />,
        action: {
            kind: 'wrap',
            before: '~~',
            after: '~~',
            placeholder: 'text',
        },
    },
    {
        id: 'inline-code',
        label: 'Inline code',
        group: 'Inline',
        syntax: '`code`',
        keywords: 'code monospace',
        icon: <Code size={I} />,
        action: { kind: 'wrap', before: '`', after: '`', placeholder: 'code' },
    },
    {
        id: 'link',
        label: 'Link',
        group: 'Inline',
        syntax: '[text](url)',
        keywords: 'url href',
        icon: <Link2 size={I} />,
        action: {
            kind: 'wrap',
            before: '[',
            after: '](https://)',
            placeholder: 'link text',
        },
        quick: true,
    },
    {
        id: 'date',
        label: "Today's date",
        group: 'Inline',
        syntax: 'YYYY-MM-DD',
        keywords: 'date today now',
        icon: <CalendarDays size={I} />,
        action: { kind: 'text', text: () => todayIso() },
    },

    {
        id: 'code',
        label: 'Code block',
        group: 'Blocks',
        syntax: '```lang',
        keywords: 'snippet pre fence',
        icon: <SquareCode size={I} />,
        action: {
            kind: 'block',
            text: '```js\ncode\n```',
            selFrom: 6,
            selTo: 10,
        },
    },
    {
        id: 'table',
        label: 'Table',
        group: 'Blocks',
        syntax: '| a | b |',
        keywords: 'grid columns rows',
        icon: <Table size={I} />,
        action: {
            kind: 'block',
            text: '| Column 1 | Column 2 | Column 3 |\n|---|---|---|\n| Cell | Cell | Cell |\n| Cell | Cell | Cell |',
            selFrom: 2,
            selTo: 10,
        },
    },
    {
        id: 'hr',
        label: 'Divider',
        group: 'Blocks',
        syntax: '---',
        keywords: 'rule line separator hr',
        icon: <Minus size={I} />,
        action: { kind: 'block', text: '---' },
    },
];

export const BLOCK_GROUPS: MdBlock['group'][] = [
    'Text',
    'Lists',
    'Inline',
    'Blocks',
];

export function filterBlocks(query: string): MdBlock[] {
    const q = query.trim().toLowerCase();
    if (!q) return MD_BLOCKS;
    return MD_BLOCKS.map((b) => {
        const label = b.label.toLowerCase();
        const score = label.startsWith(q)
            ? 0
            : label.includes(q)
              ? 1
              : b.keywords.includes(q) || b.id.startsWith(q)
                ? 2
                : -1;
        return { b, score };
    })
        .filter((x) => x.score >= 0)
        .sort((a, b) => a.score - b.score)
        .map((x) => x.b);
}

const HEADING_OR_QUOTE = /^(#{1,6}\s+|>\s?)/;

/** Apply `action` to `text` with selection [s, e); returns the new text and selection */
export function applyBlock(
    action: BlockAction,
    text: string,
    s: number,
    e: number,
): { text: string; s: number; e: number } {
    switch (action.kind) {
        case 'wrap': {
            const picked = text.slice(s, e) || action.placeholder;
            return {
                text:
                    text.slice(0, s) +
                    action.before +
                    picked +
                    action.after +
                    text.slice(e),
                s: s + action.before.length,
                e: s + action.before.length + picked.length,
            };
        }
        case 'text': {
            const t =
                typeof action.text === 'function' ? action.text() : action.text;
            return {
                text: text.slice(0, s) + t + text.slice(e),
                s: s + t.length,
                e: s + t.length,
            };
        }
        case 'prefix': {
            const lineStart = text.lastIndexOf('\n', s - 1) + 1;
            const nl = text.indexOf('\n', e);
            const lineEnd = nl < 0 ? text.length : nl;
            const { prefix } = action;
            const isHeadingOrQuote =
                typeof prefix === 'string' && HEADING_OR_QUOTE.test(prefix);
            const lines = text
                .slice(lineStart, lineEnd)
                .split('\n')
                .map((l, i) => {
                    const p = typeof prefix === 'function' ? prefix(i) : prefix;
                    // switching heading level replaces the old marker instead of stacking "## # "
                    return (
                        p +
                        (isHeadingOrQuote ? l.replace(HEADING_OR_QUOTE, '') : l)
                    );
                });
            const out = lines.join('\n');
            const end = lineStart + out.length;
            return {
                text: text.slice(0, lineStart) + out + text.slice(lineEnd),
                s: end,
                e: end,
            };
        }
        case 'block': {
            const block =
                typeof action.text === 'function' ? action.text() : action.text;
            const lead =
                s > 0 && text[s - 1] !== '\n'
                    ? '\n\n'
                    : s > 1 && text[s - 2] !== '\n'
                      ? '\n'
                      : '';
            const trail = text[e] === undefined || text[e] === '\n' ? '' : '\n';
            const out = lead + block + '\n' + trail;
            const base = s + lead.length;
            return {
                text: text.slice(0, s) + out + text.slice(e),
                s: base + (action.selFrom ?? block.length + 1),
                e: base + (action.selTo ?? action.selFrom ?? block.length + 1),
            };
        }
    }
}

/** A "/query" being typed right before the caret (at a line start or after a space), or null */
export function slashQuery(
    text: string,
    caret: number,
): { start: number; query: string } | null {
    const lineStart = text.lastIndexOf('\n', caret - 1) + 1;
    const m = text.slice(lineStart, caret).match(/(^|\s)\/([\w-]{0,20})$/);
    if (!m) return null;
    return { start: caret - m[2].length - 1, query: m[2] };
}
