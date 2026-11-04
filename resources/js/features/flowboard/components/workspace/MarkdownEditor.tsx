import React, { useLayoutEffect, useRef, useState } from 'react';
import { PenLine, Columns2, Eye, Plus, ChevronDown } from 'lucide-react';
import { renderMarkdown, toggleTaskLine } from '../../utils/markdown';
import { useDropdown } from '../toolbar/useDropdown';
import {
    applyBlock,
    BLOCK_GROUPS,
    filterBlocks,
    MD_BLOCKS,
    slashQuery,
    type BlockAction,
    type MdBlock,
} from './markdownBlocks';

export type EditorMode = 'write' | 'split' | 'preview';

interface MarkdownEditorProps {
    value: string;
    onChange: (next: string) => void;
    placeholder?: string;
    initialMode?: EditorMode;
    /** Smaller toolbar + no split mode, for the task description */
    compact?: boolean;
}

const LIST_PREFIX = /^(\s*)([-*+]|(\d{1,9})([.)]))\s+(\[[ xX]\]\s+)?/;
const QUICK = MD_BLOCKS.filter((b) => b.quick);
const SLASH_MENU_H = 300;

/** Caret position (px) inside a textarea, measured with an off-screen mirror of its text */
function caretXY(
    el: HTMLTextAreaElement,
    pos: number,
): { x: number; y: number; lineHeight: number } {
    const cs = getComputedStyle(el);
    const div = document.createElement('div');
    for (const p of [
        'fontFamily',
        'fontSize',
        'fontWeight',
        'lineHeight',
        'letterSpacing',
        'paddingTop',
        'paddingRight',
        'paddingBottom',
        'paddingLeft',
        'borderTopWidth',
        'borderLeftWidth',
        'boxSizing',
        'tabSize',
    ] as const) {
        div.style[p] = cs[p];
    }
    Object.assign(div.style, {
        position: 'absolute',
        visibility: 'hidden',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'break-word',
        width: `${el.clientWidth}px`,
        top: '0',
        left: '-9999px',
    });
    div.textContent = el.value.slice(0, pos);
    const mark = document.createElement('span');
    mark.textContent = '\u200b';
    div.appendChild(mark);
    document.body.appendChild(div);
    const lineHeight =
        parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5;
    const res = {
        x: mark.offsetLeft,
        y: mark.offsetTop - el.scrollTop,
        lineHeight,
    };
    div.remove();
    return res;
}

/** Block list grouped like the Insert menu (only groups with matches) */
const grouped = (blocks: MdBlock[]) =>
    BLOCK_GROUPS.map((g) => ({
        group: g,
        items: blocks.filter((b) => b.group === g),
    })).filter((g) => g.items.length);

const BlockRow: React.FC<{
    b: MdBlock;
    active?: boolean;
    onPick: () => void;
    onHover?: () => void;
}> = ({ b, active, onPick, onHover }) => (
    <button
        type="button"
        role="option"
        aria-selected={!!active}
        className={`md-block-row ${active ? 'active' : ''}`}
        onMouseDown={(e) => e.preventDefault()}
        onMouseEnter={onHover}
        onClick={onPick}
    >
        <span className="md-block-icon">{b.icon}</span>
        <span className="md-block-label">{b.label}</span>
        <code className="md-block-syntax">{b.syntax}</code>
    </button>
);

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
    value,
    onChange,
    placeholder,
    initialMode = 'split',
    compact,
}) => {
    const [mode, setMode] = useState<EditorMode>(
        compact && initialMode === 'split' ? 'write' : initialMode,
    );
    const ta = useRef<HTMLTextAreaElement>(null);

    const [slash, setSlash] = useState<{
        start: number;
        query: string;
        index: number;
        pos: React.CSSProperties;
    } | null>(null);
    const {
        open: insertOpen,
        setOpen: setInsertOpen,
        ref: insertRef,
    } = useDropdown();

    // caret to restore right after the edited text renders (before the next keystroke can land elsewhere)
    const pendingSel = useRef<{ s: number; e: number } | null>(null);
    const focusSel = (s: number, e: number) => {
        pendingSel.current = { s, e };
    };
    useLayoutEffect(() => {
        const p = pendingSel.current;
        const el = ta.current;
        if (!p || !el) return;
        pendingSel.current = null;
        el.focus();
        el.setSelectionRange(p.s, p.e);
    });

    const replace = (start: number, end: number, text: string) => {
        onChange(value.slice(0, start) + text + value.slice(end));
        focusSel(start + text.length, start + text.length);
    };

    const sel = () => {
        const el = ta.current;
        return el
            ? { s: el.selectionStart, e: el.selectionEnd }
            : { s: value.length, e: value.length };
    };

    /** Run an Insert-menu / slash block on the current selection (or on `base` with the "/query" removed) */
    const runBlock = (
        action: BlockAction,
        base?: { text: string; s: number; e: number },
    ) => {
        if (mode === 'preview') setMode(compact ? 'write' : 'split');
        const cur = base ?? { text: value, ...sel() };
        const res = applyBlock(action, cur.text, cur.s, cur.e);
        onChange(res.text);
        focusSel(res.s, res.e);
    };

    const slashMatches = slash ? filterBlocks(slash.query) : [];

    const pickSlash = (b: MdBlock) => {
        if (!slash) return;
        const caret = slash.start + 1 + slash.query.length;
        const text = value.slice(0, slash.start) + value.slice(caret);
        setSlash(null);
        runBlock(b.action, { text, s: slash.start, e: slash.start });
    };

    const updateSlash = (text: string, caret: number) => {
        const q = slashQuery(text, caret);
        const el = ta.current;
        if (!q || !el) {
            setSlash(null);
            return;
        }
        const pos = caretXY(el, q.start);
        // below the "/" unless that runs off the bottom of the editor
        const below = pos.y + pos.lineHeight + 4;
        const above =
            el.clientHeight - below < SLASH_MENU_H && pos.y > SLASH_MENU_H;
        const left = Math.max(4, Math.min(pos.x, el.clientWidth - 290));
        // a different query narrows the list: start from its best match again
        setSlash((prev) => ({
            ...q,
            index:
                prev && prev.start === q.start && prev.query === q.query
                    ? prev.index
                    : 0,
            pos: above
                ? { left, bottom: el.clientHeight - pos.y + 4 }
                : { left, top: below },
        }));
    };

    const wrap = (before: string, after: string, placeholderText: string) =>
        runBlock({ kind: 'wrap', before, after, placeholder: placeholderText });

    const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (slash) {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setSlash(null);
                return;
            }
            if (
                slashMatches.length &&
                (e.key === 'ArrowDown' || e.key === 'ArrowUp')
            ) {
                e.preventDefault();
                const n = slashMatches.length;
                setSlash({
                    ...slash,
                    index:
                        (slash.index + (e.key === 'ArrowDown' ? 1 : n - 1)) % n,
                });
                return;
            }
            if (slashMatches.length && (e.key === 'Enter' || e.key === 'Tab')) {
                e.preventDefault();
                pickSlash(slashMatches[slash.index] ?? slashMatches[0]);
                return;
            }
        }
        const mod = e.metaKey || e.ctrlKey;
        if (mod && e.key.toLowerCase() === 'b') {
            e.preventDefault();
            wrap('**', '**', 'bold');
            return;
        }
        if (mod && e.key.toLowerCase() === 'i') {
            e.preventDefault();
            wrap('_', '_', 'italic');
            return;
        }
        if (e.key === 'Tab') {
            e.preventDefault();
            const { s, e: end } = sel();
            if (e.shiftKey) {
                const lineStart = value.lastIndexOf('\n', s - 1) + 1;
                const strip =
                    value.slice(lineStart, lineStart + 2).match(/^ {1,2}/)?.[0]
                        .length ?? 0;
                if (strip) {
                    onChange(
                        value.slice(0, lineStart) +
                            value.slice(lineStart + strip),
                    );
                    focusSel(s - strip, end - strip);
                }
            } else replace(s, end, '  ');
            return;
        }
        // Enter continues a list ("- ", "1. ", "- [ ] "); on an empty item it ends the list
        if (e.key === 'Enter' && !e.shiftKey && !mod) {
            const { s, e: end } = sel();
            if (s !== end) return;
            const lineStart = value.lastIndexOf('\n', s - 1) + 1;
            const line = value.slice(lineStart, s);
            const m = line.match(LIST_PREFIX);
            if (!m) return;
            e.preventDefault();
            if (line.length === m[0].length) {
                replace(lineStart, s, '');
                return;
            }
            const bullet = m[3] ? `${Number(m[3]) + 1}${m[4]}` : m[2];
            replace(s, s, `\n${m[1]}${bullet} ${m[5] ? '[ ] ' : ''}`);
        }
    };

    const modes: { id: EditorMode; label: string; icon: React.ReactNode }[] = [
        { id: 'write', label: 'Write', icon: <PenLine size={13} /> },
        ...(compact
            ? []
            : [
                  {
                      id: 'split' as const,
                      label: 'Split',
                      icon: <Columns2 size={13} />,
                  },
              ]),
        { id: 'preview', label: 'Preview', icon: <Eye size={13} /> },
    ];

    return (
        <div className={`md-editor mode-${mode} ${compact ? 'compact' : ''}`}>
            <div className="md-toolbar">
                <div className="md-tools">
                    <div className="md-insert" ref={insertRef}>
                        <button
                            type="button"
                            className="md-insert-btn"
                            aria-haspopup="listbox"
                            aria-expanded={insertOpen}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => setInsertOpen((o) => !o)}
                            title="Insert headings, lists, tables, code… (or type / in the text)"
                        >
                            <Plus size={14} />
                            <span>Insert</span>
                            <ChevronDown size={12} />
                        </button>
                        {insertOpen && (
                            <div
                                className="md-block-menu md-insert-menu"
                                role="listbox"
                                aria-label="Insert"
                            >
                                {grouped(MD_BLOCKS).map((g) => (
                                    <div
                                        key={g.group}
                                        className="md-block-group"
                                    >
                                        <div className="md-block-group-title">
                                            {g.group}
                                        </div>
                                        {g.items.map((b) => (
                                            <BlockRow
                                                key={b.id}
                                                b={b}
                                                onPick={() => {
                                                    setInsertOpen(false);
                                                    runBlock(b.action);
                                                }}
                                            />
                                        ))}
                                    </div>
                                ))}
                                <div className="md-block-tip">
                                    Tip: type <kbd>/</kbd> while writing to
                                    insert without the mouse
                                </div>
                            </div>
                        )}
                    </div>
                    <span className="md-tools-sep" />
                    {QUICK.map((b) => (
                        <button
                            key={b.id}
                            type="button"
                            className="md-tool"
                            title={`${b.label}  ${b.syntax}`}
                            aria-label={b.label}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => runBlock(b.action)}
                        >
                            {b.icon}
                        </button>
                    ))}
                </div>
                <div className="md-modes" role="tablist">
                    {modes.map((m) => (
                        <button
                            key={m.id}
                            type="button"
                            role="tab"
                            aria-selected={mode === m.id}
                            className={`md-mode ${mode === m.id ? 'active' : ''} ${m.id === 'split' ? 'split-only' : ''}`}
                            onClick={() => setMode(m.id)}
                        >
                            {m.icon}
                            <span>{m.label}</span>
                        </button>
                    ))}
                </div>
            </div>
            <div className="md-panes">
                {mode !== 'preview' && (
                    <textarea
                        ref={ta}
                        className="md-input"
                        value={value}
                        placeholder={
                            placeholder ??
                            'Write in Markdown… type / to insert a heading, list, table…'
                        }
                        spellCheck
                        onChange={(e) => {
                            onChange(e.target.value);
                            updateSlash(
                                e.target.value,
                                e.target.selectionStart,
                            );
                        }}
                        onKeyDown={onKeyDown}
                        onBlur={() => setSlash(null)}
                        onClick={() => setSlash(null)}
                        onScroll={() => setSlash(null)}
                    />
                )}
                {slash && mode !== 'preview' && (
                    <div
                        className="md-block-menu md-slash-menu"
                        role="listbox"
                        aria-label="Insert block"
                        style={slash.pos}
                    >
                        {slashMatches.length ? (
                            <>
                                <div className="md-block-group-title">
                                    {slash.query
                                        ? `Blocks matching “${slash.query}”`
                                        : 'Insert block'}
                                </div>
                                {slashMatches.map((b, i) => (
                                    <BlockRow
                                        key={b.id}
                                        b={b}
                                        active={i === slash.index}
                                        onPick={() => pickSlash(b)}
                                        onHover={() =>
                                            setSlash({ ...slash, index: i })
                                        }
                                    />
                                ))}
                            </>
                        ) : (
                            <div className="md-block-empty">
                                No block named “{slash.query}”
                            </div>
                        )}
                    </div>
                )}
                {mode !== 'write' && (
                    <div className="md-preview md-body">
                        {value.trim() ? (
                            renderMarkdown(value, (line) =>
                                onChange(toggleTaskLine(value, line)),
                            )
                        ) : (
                            <p className="md-empty">Nothing to preview yet.</p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
