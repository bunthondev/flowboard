import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    CircleHelp,
    LayoutDashboard,
    Network,
    Smartphone,
    StickyNote,
    Table2,
    Workflow,
    X,
} from 'lucide-react';
import type { FontFamily } from '../types/board';
import { detectMermaid, detectTextFlow } from '../utils/mermaid';
import {
    getTextMode,
    LAYOUT_BLOCKS,
    parseTextDiagram,
    type TextDiagramMode,
} from '../utils/textDiagrams';
import type { BoardTemplate } from '../utils/templates';
import { TemplateThumbnail } from './TemplateThumbnail';

/** Icon for each kind of text diagram (toolbar menu and the drawer title) */
export const TextModeIcon: React.FC<{
    mode: TextDiagramMode;
    size?: number;
}> = ({ mode, size = 14 }) => {
    const Icon = {
        flow: Workflow,
        mindmap: Network,
        tables: Table2,
        notes: StickyNote,
        layout: LayoutDashboard,
        mobile: Smartphone,
    }[mode];
    return <Icon size={size} />;
};

interface FlowTextInputProps {
    font: FontFamily;
    /** the kind picked in the toolbar menu */
    mode: TextDiagramMode;
    /** editing an existing text-diagram group: its text, and the button says Update */
    initialText?: string;
    editing?: boolean;
    /** the text was written from a hand-made group's shapes (no saved text) */
    converted?: boolean;
    onCreate: (text: string) => void;
    onCancel: () => void;
}

/**
 * Text diagram tool: a floating drawer on the right for the kind picked in the toolbar (flow, mind map, tables,
 * notes, page layouts). Type plain text, watch the preview; Cmd/Ctrl+Enter creates it where the board was clicked.
 * The board stays usable while it's open; Help opens the sample and rules in a modal.
 */
export const FlowTextInput: React.FC<FlowTextInputProps> = ({
    font,
    mode,
    initialText,
    editing,
    converted,
    onCreate,
    onCancel,
}) => {
    const [text, setText] = useState(initialText ?? '');
    const [showHelp, setShowHelp] = useState(false);
    const info = getTextMode(mode);
    const input = useRef<HTMLTextAreaElement>(null);

    // parse as you type; the preview reuses the template thumbnail renderer
    const parsed = useMemo(() => {
        if (!text.trim()) return null;
        if (mode === 'flow' && !detectMermaid(text) && !detectTextFlow(text))
            return null;
        try {
            const res = parseTextDiagram(text, font, mode);
            const preview: BoardTemplate = {
                id: 'text-preview',
                name: '',
                description: '',
                category: 'Process',
                build: () => res.elements,
            };
            const nodes = res.elements.filter(
                (el) => el.type !== 'arrow' && el.type !== 'text',
            ).length;
            return { preview, nodes };
        } catch {
            return null;
        }
    }, [text, font, mode]);

    const ready = !!parsed;
    const isLayout = mode === 'layout' || mode === 'mobile';
    const submit = () => {
        if (ready) onCreate(text);
    };

    /** add a line (block chip) or the whole sample after what's typed, ready to edit */
    const addText = (line: string) => {
        const next = (text && !text.endsWith('\n') ? `${text}\n` : text) + line;
        setText(next);
        requestAnimationFrame(() => {
            const el = input.current;
            if (!el) return;
            el.focus();
            el.setSelectionRange(next.length, next.length);
            el.scrollTop = el.scrollHeight;
        });
    };

    // focus after the opening click has finished (its mousedown would otherwise take focus back to the page)
    useEffect(() => {
        const t = setTimeout(() => input.current?.focus(), 0);
        return () => clearTimeout(t);
    }, []);

    const onKeyDown = (e: React.KeyboardEvent) => {
        e.stopPropagation(); // typing here must not trigger tool shortcuts
        if (e.key === 'Escape') {
            e.preventDefault();
            if (showHelp) {
                setShowHelp(false);
                input.current?.focus();
            } else onCancel();
        }
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
        }
    };

    return (
        <>
            <aside
                className="flow-text-drawer"
                aria-label={`${info.label} from text`}
                onKeyDown={onKeyDown}
            >
                <div className="flow-text-head">
                    <TextModeIcon mode={mode} size={16} />
                    <span className="flow-text-title">
                        {editing
                            ? `Edit ${info.label.toLowerCase()}`
                            : info.label}
                    </span>
                    <span
                        className={`flow-text-status ${text.trim() && !ready ? 'bad' : ''}`}
                    >
                        {!text.trim()
                            ? ''
                            : ready
                              ? `${parsed!.nodes} item${parsed!.nodes === 1 ? '' : 's'}`
                              : mode === 'flow'
                                ? 'Add an arrow: A -> B'
                                : 'Keep typing…'}
                    </span>
                    <button
                        type="button"
                        className={`flow-text-help-btn ${showHelp ? 'active' : ''}`}
                        onClick={() => setShowHelp(true)}
                        title="Sample and how to write it"
                    >
                        <CircleHelp size={14} />
                        <span>Help</span>
                    </button>
                    <button
                        type="button"
                        className="ed-icon-btn"
                        onClick={onCancel}
                        title="Close (Esc)"
                    >
                        <X size={16} />
                    </button>
                </div>
                <p className="flow-text-where">
                    {converted
                        ? mode === 'layout' || mode === 'mobile'
                            ? "Read back from this layout's drawing. Check it, then Update redraws the layout in the same place."
                            : "Written from this group's shapes and arrows. Update redraws it as a flow in the same place; colours and hand-placed positions are not kept."
                        : editing
                          ? 'Update redraws this group in place; changes made to its shapes by hand are replaced.'
                          : 'Creates where you clicked on the board, as one group.'}
                </p>
                <textarea
                    ref={input}
                    spellCheck={false}
                    value={text}
                    placeholder={info.placeholder}
                    onChange={(e) => setText(e.target.value)}
                />
                <div className="flow-text-preview">
                    {parsed ? (
                        <TemplateThumbnail template={parsed.preview} />
                    ) : (
                        <span className="flow-text-preview-empty">
                            Preview appears as you type
                        </span>
                    )}
                </div>
                {isLayout && (
                    <div className="flow-text-blocks" aria-label="Add a block">
                        {LAYOUT_BLOCKS.filter(
                            (b) =>
                                mode === 'mobile' ||
                                !/^(FAB|Bottom sheet)$/.test(b.name),
                        ).map((b) => (
                            <button
                                key={b.name}
                                type="button"
                                onClick={() => addText(b.line)}
                                title={b.line}
                            >
                                + {b.name}
                            </button>
                        ))}
                    </div>
                )}
                <div className="flow-text-foot">
                    <button type="button" className="ed-btn" onClick={onCancel}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="ed-btn primary"
                        disabled={!ready}
                        onClick={submit}
                    >
                        {editing ? 'Update' : 'Create'} <kbd>⌘↵</kbd>
                    </button>
                </div>
            </aside>

            {showHelp && (
                <div
                    className="editor-modal-backdrop flow-help-backdrop"
                    onClick={() => setShowHelp(false)}
                    onKeyDown={onKeyDown}
                >
                    <div
                        className="editor-modal-card flow-help-card"
                        role="dialog"
                        aria-label={`${info.label} help`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="ed-header">
                            <div
                                className="ed-header-icon"
                                style={{
                                    color: '#2563eb',
                                    backgroundColor: '#2563eb14',
                                }}
                            >
                                <TextModeIcon mode={mode} size={17} />
                            </div>
                            <div className="ed-header-text">
                                <h3>{info.label}: how to write it</h3>
                                <p>{info.hint}</p>
                            </div>
                            <button
                                type="button"
                                className="ed-icon-btn"
                                onClick={() => setShowHelp(false)}
                                title="Close (Esc)"
                                autoFocus
                            >
                                <X size={17} />
                            </button>
                        </div>
                        <div className="flow-help-body">
                            <div className="flow-text-help-head">
                                <span>Sample</span>
                                <button
                                    type="button"
                                    className="ed-btn ed-btn-sm primary"
                                    onClick={() => {
                                        addText(info.placeholder);
                                        setShowHelp(false);
                                    }}
                                >
                                    Use sample
                                </button>
                            </div>
                            <pre className="flow-text-sample">
                                {info.placeholder}
                            </pre>
                            <div className="flow-text-help-head">
                                <span>Basics</span>
                            </div>
                            <ul className="flow-text-tips" aria-label="Basics">
                                {info.tips.map(([code, what]) => (
                                    <li key={code}>
                                        <code>{code}</code>
                                        <span>{what}</span>
                                    </li>
                                ))}
                            </ul>
                            <div className="flow-text-help-head">
                                <span>All rules</span>
                            </div>
                            <dl className="flow-text-rules">
                                {info.help.map(([code, what]) => (
                                    <React.Fragment key={code}>
                                        <dt>
                                            <code>{code}</code>
                                        </dt>
                                        <dd>{what}</dd>
                                    </React.Fragment>
                                ))}
                            </dl>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};
