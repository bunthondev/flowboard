// Minimal GitHub-flavoured Markdown → React elements (never raw HTML): headings, paragraphs, nested and task
// lists, blockquotes, fenced code, tables, rules and inline code / bold / italic / strike / links.
import React from 'react';

export type Align = 'left' | 'center' | 'right' | null;

interface ListItem {
    /** source line, for toggling task checkboxes */
    line: number;
    text: string;
    checked: boolean | null;
    children: Block[];
}

export type Block =
    | { type: 'heading'; level: number; text: string }
    | { type: 'paragraph'; text: string }
    | { type: 'code'; lang: string; code: string }
    | { type: 'hr' }
    | { type: 'quote'; children: Block[] }
    | { type: 'list'; ordered: boolean; start: number; items: ListItem[] }
    | { type: 'table'; align: Align[]; head: string[]; rows: string[][] };

const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;

const indentOf = (s: string) =>
    s.replace(/\t/g, '    ').match(/^ */)![0].length;

function splitRow(line: string): string[] {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const cells: string[] = [];
    let cur = '';
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '\\' && s[i + 1] === '|') {
            cur += '|';
            i++;
            continue;
        }
        if (s[i] === '|') {
            cells.push(cur.trim());
            cur = '';
            continue;
        }
        cur += s[i];
    }
    cells.push(cur.trim());
    return cells;
}

const startsBlock = (line: string, next: string | undefined) =>
    FENCE.test(line) ||
    HEADING.test(line) ||
    HR.test(line) ||
    QUOTE.test(line) ||
    LIST_ITEM.test(line) ||
    (line.includes('|') && next !== undefined && TABLE_SEP.test(next));

/** Parse lines[from, to) into blocks; `offset` maps local indexes back to source lines */
function parseLines(lines: string[], offset = 0): Block[] {
    const blocks: Block[] = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) {
            i++;
            continue;
        }

        const fence = line.match(FENCE);
        if (fence) {
            const marker = fence[1];
            const code: string[] = [];
            i++;
            while (i < lines.length && !lines[i].trim().startsWith(marker))
                code.push(lines[i++]);
            i++; // closing fence (or end)
            blocks.push({
                type: 'code',
                lang: fence[2],
                code: code.join('\n'),
            });
            continue;
        }

        const h = line.match(HEADING);
        if (h) {
            blocks.push({ type: 'heading', level: h[1].length, text: h[2] });
            i++;
            continue;
        }

        if (HR.test(line)) {
            blocks.push({ type: 'hr' });
            i++;
            continue;
        }

        if (
            line.includes('|') &&
            i + 1 < lines.length &&
            TABLE_SEP.test(lines[i + 1])
        ) {
            const head = splitRow(line);
            const align = splitRow(lines[i + 1]).map((c): Align => {
                const l = c.startsWith(':'),
                    r = c.endsWith(':');
                return l && r ? 'center' : r ? 'right' : l ? 'left' : null;
            });
            i += 2;
            const rows: string[][] = [];
            while (
                i < lines.length &&
                lines[i].trim() &&
                lines[i].includes('|')
            )
                rows.push(splitRow(lines[i++]));
            blocks.push({ type: 'table', align, head, rows });
            continue;
        }

        if (QUOTE.test(line)) {
            const inner: string[] = [];
            const start = i;
            while (i < lines.length && lines[i].trim()) {
                const q = lines[i].match(QUOTE);
                inner.push(q ? q[1] : lines[i]);
                i++;
            }
            blocks.push({
                type: 'quote',
                children: parseLines(inner, offset + start),
            });
            continue;
        }

        if (LIST_ITEM.test(line)) {
            const res = parseList(lines, i, indentOf(line), offset);
            blocks.push(res.block);
            i = res.next;
            continue;
        }

        const para: string[] = [line.trim()];
        i++;
        while (
            i < lines.length &&
            lines[i].trim() &&
            !startsBlock(lines[i], lines[i + 1])
        )
            para.push(lines[i++].trim());
        blocks.push({ type: 'paragraph', text: para.join('\n') });
    }
    return blocks;
}

function parseList(
    lines: string[],
    from: number,
    base: number,
    offset: number,
): { block: Block; next: number } {
    const first = lines[from].match(LIST_ITEM)!;
    const ordered = /\d/.test(first[2]);
    const items: ListItem[] = [];
    let i = from;
    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) {
            // a blank line ends the list unless more items (or indented content) follow
            let j = i + 1;
            while (j < lines.length && !lines[j].trim()) j++;
            if (
                j < lines.length &&
                indentOf(lines[j]) >= base &&
                (LIST_ITEM.test(lines[j]) || indentOf(lines[j]) > base) &&
                items.length
            ) {
                i = j;
                continue;
            }
            break;
        }
        const ind = indentOf(line);
        const m = line.match(LIST_ITEM);
        if (ind < base) break;
        if (m && ind < base + 2) {
            if (/\d/.test(m[2]) !== ordered) break;
            let text = m[3];
            let checked: boolean | null = null;
            const task = text.match(/^\[([ xX])\]\s+(.*)$/);
            if (task) {
                checked = task[1] !== ' ';
                text = task[2];
            }
            items.push({ line: offset + i, text, checked, children: [] });
            i++;
            continue;
        }
        const last = items[items.length - 1];
        if (!last) break;
        if (m) {
            const sub = parseList(lines, i, ind, offset);
            last.children.push(sub.block);
            i = sub.next;
            continue;
        }
        if (ind > base || !startsBlock(line, lines[i + 1])) {
            // continuation of the item's text (lazy or indented)
            last.text += '\n' + line.trim();
            i++;
            continue;
        }
        break;
    }
    return {
        block: {
            type: 'list',
            ordered,
            start: ordered ? parseInt(first[2], 10) : 1,
            items,
        },
        next: i,
    };
}

export const parseMarkdown = (md: string): Block[] =>
    parseLines(md.replace(/\r\n?/g, '\n').split('\n'));

/** Flip the task checkbox ("- [ ]" / "- [x]") on source line `line` */
export function toggleTaskLine(md: string, line: number): string {
    const lines = md.replace(/\r\n?/g, '\n').split('\n');
    const l = lines[line];
    if (l === undefined) return md;
    lines[line] = l.replace(
        /^(\s*(?:[-*+]|\d{1,9}[.)])\s+)\[([ xX])\]/,
        (_, pre, c) => `${pre}[${c === ' ' ? 'x' : ' '}]`,
    );
    return lines.join('\n');
}

// ---- inline ----

const INLINE = new RegExp(
    [
        /\\([\\`*_{}[\]()#+\-.!~|>])/.source, // 1 escape
        /(`+)([\s\S]*?[^`])\2(?!`)/.source, // 2,3 code
        /\[([^\]]+)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/.source, // 4,5 link
        /\*\*([\s\S]+?)\*\*/.source, // 6 bold
        /__([\s\S]+?)__/.source, // 7 bold
        /~~([\s\S]+?)~~/.source, // 8 strike
        /\*([^*\s](?:[^*]*?[^*\s])?)\*/.source, // 9 italic
        /(?<![\w])_([^_\s](?:[^_]*?[^_\s])?)_(?![\w])/.source, // 10 italic
        /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/.source, // 11 autolink
    ].join('|'),
    'g',
);

const safeHref = (url: string) =>
    /^(https?:|mailto:|#|\/)/i.test(url) ? url : null;

export function renderInline(text: string, key = 'i'): React.ReactNode[] {
    const out: React.ReactNode[] = [];
    let last = 0;
    let n = 0;
    const pushText = (s: string) => {
        // hard line breaks inside a paragraph
        s.split('\n').forEach((part, idx) => {
            if (idx) out.push(<br key={`${key}-br${n++}`} />);
            if (part) out.push(part);
        });
    };
    // own instance: nested calls (bold inside a link, …) would reset a shared regex's lastIndex
    const re = new RegExp(INLINE.source, 'g');
    for (let m = re.exec(text); m; m = re.exec(text)) {
        if (m.index > last) pushText(text.slice(last, m.index));
        const k = `${key}-${n++}`;
        if (m[1] !== undefined) out.push(m[1]);
        else if (m[3] !== undefined)
            out.push(
                <code key={k}>
                    {m[3].trim() ? m[3].replace(/^ (.*) $/, '$1') : m[3]}
                </code>,
            );
        else if (m[4] !== undefined) {
            const href = safeHref(m[5]);
            out.push(
                href ? (
                    <a key={k} href={href}>
                        {renderInline(m[4], k)}
                    </a>
                ) : (
                    <span key={k}>{renderInline(m[4], k)}</span>
                ),
            );
        } else if (m[6] !== undefined || m[7] !== undefined)
            out.push(<strong key={k}>{renderInline(m[6] ?? m[7], k)}</strong>);
        else if (m[8] !== undefined)
            out.push(<del key={k}>{renderInline(m[8], k)}</del>);
        else if (m[9] !== undefined || m[10] !== undefined)
            out.push(<em key={k}>{renderInline(m[9] ?? m[10], k)}</em>);
        else if (m[11] !== undefined)
            out.push(
                <a key={k} href={m[11]}>
                    {m[11]}
                </a>,
            );
        last = m.index + m[0].length;
    }
    if (last < text.length) pushText(text.slice(last));
    return out;
}

// ---- blocks ----

function renderBlocks(
    blocks: Block[],
    onToggle: ((line: number) => void) | undefined,
    key: string,
): React.ReactNode[] {
    return blocks.map((b, idx) => {
        const k = `${key}.${idx}`;
        switch (b.type) {
            case 'heading':
                return React.createElement(
                    `h${b.level}`,
                    { key: k },
                    renderInline(b.text, k),
                );
            case 'paragraph':
                return <p key={k}>{renderInline(b.text, k)}</p>;
            case 'hr':
                return <hr key={k} />;
            case 'code':
                return (
                    <pre key={k} data-lang={b.lang || undefined}>
                        <code>{b.code}</code>
                    </pre>
                );
            case 'quote':
                return (
                    <blockquote key={k}>
                        {renderBlocks(b.children, onToggle, k)}
                    </blockquote>
                );
            case 'table':
                return (
                    <div className="md-table-wrap" key={k}>
                        <table>
                            {/* "| | |" header: a key / value table without column titles */}
                            {b.head.some((c) => c) && (
                                <thead>
                                    <tr>
                                        {b.head.map((c, ci) => (
                                            <th
                                                key={ci}
                                                style={{
                                                    textAlign:
                                                        b.align[ci] ??
                                                        undefined,
                                                }}
                                            >
                                                {renderInline(c, `${k}h${ci}`)}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                            )}
                            <tbody>
                                {b.rows.map((r, ri) => (
                                    <tr key={ri}>
                                        {b.head.map((_, ci) => (
                                            <td
                                                key={ci}
                                                style={{
                                                    textAlign:
                                                        b.align[ci] ??
                                                        undefined,
                                                }}
                                            >
                                                {renderInline(
                                                    r[ci] ?? '',
                                                    `${k}r${ri}c${ci}`,
                                                )}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                );
            case 'list': {
                const items = b.items.map((it, ii) => {
                    const ik = `${k}-${ii}`;
                    return (
                        <li
                            key={ik}
                            className={
                                it.checked !== null ? 'md-task' : undefined
                            }
                        >
                            {it.checked !== null && (
                                <input
                                    type="checkbox"
                                    checked={it.checked}
                                    disabled={!onToggle}
                                    onChange={() => onToggle?.(it.line)}
                                    aria-label="Toggle item"
                                />
                            )}
                            <span
                                className={
                                    it.checked ? 'md-task-done' : undefined
                                }
                            >
                                {renderInline(it.text, ik)}
                            </span>
                            {renderBlocks(it.children, onToggle, ik)}
                        </li>
                    );
                });
                return b.ordered ? (
                    <ol key={k} start={b.start !== 1 ? b.start : undefined}>
                        {items}
                    </ol>
                ) : (
                    <ul
                        key={k}
                        className={
                            b.items.some((it) => it.checked !== null)
                                ? 'md-tasklist'
                                : undefined
                        }
                    >
                        {items}
                    </ul>
                );
            }
        }
    });
}

/** Markdown source → React nodes; pass `onToggleTask` to make task checkboxes clickable */
export const renderMarkdown = (
    source: string,
    onToggleTask?: (line: number) => void,
): React.ReactNode[] => renderBlocks(parseMarkdown(source), onToggleTask, 'b');
