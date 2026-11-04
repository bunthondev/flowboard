import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    BookmarkPlus,
    FilePlus2,
    LayoutTemplate,
    Pencil,
    Search,
    Star,
    Trash2,
    Wand2,
    X,
} from 'lucide-react';
import type { Point } from '../types/board';
import {
    TEMPLATE_CATEGORIES,
    TEMPLATES,
    type BoardTemplate,
    type TemplateCategory,
} from '../utils/templates';
import {
    buildMyTemplate,
    deleteMyTemplate,
    renameMyTemplate,
    useMyTemplates,
} from '../utils/myTemplates';
import { requestRename } from '../utils/renameRequest';
import { TemplateThumbnail } from './TemplateThumbnail';

type Filter = 'All' | 'Mine' | TemplateCategory;
const MINE = 'Mine';
const BLANK_ID = '__blank__';
const COLS = 3;

interface Item {
    template: BoardTemplate;
    mine: boolean;
    categoryLabel: string;
}

interface TemplateGalleryProps {
    /** 'new-board': opened right after creating a board; offers "Blank board" first */
    mode: 'insert' | 'new-board';
    /** Number of selected elements on the board (0 = nothing to save) */
    selectionCount: number;
    onInsert: (template: BoardTemplate) => void;
    onSaveSelection: () => void;
    onAskAI: () => void;
    onClose: () => void;
}

/**
 * Template gallery: search, categories (incl. "My templates"), a large preview of the picked template.
 * Click to preview, double-click or Enter to insert, Esc to close.
 */
export const TemplateGallery: React.FC<TemplateGalleryProps> = ({
    mode,
    selectionCount,
    onInsert,
    onSaveSelection,
    onAskAI,
    onClose,
}) => {
    const mine = useMyTemplates();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter>('All');
    const [selectedId, setSelectedId] = useState<string | null>(
        mode === 'new-board' ? BLANK_ID : null,
    );
    const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
    const gridRef = useRef<HTMLDivElement>(null);

    const all: Item[] = useMemo(
        () => [
            ...mine.map((t) => ({
                template: {
                    id: t.id,
                    name: t.name,
                    description: `${t.elements.length} element${t.elements.length === 1 ? '' : 's'} · saved ${new Date(t.updatedAt).toLocaleDateString()}`,
                    category: 'Strategy' as TemplateCategory, // unused for saved templates
                    build: (origin: Point) => buildMyTemplate(t, origin),
                },
                mine: true,
                categoryLabel: 'My templates',
            })),
            ...TEMPLATES.map((t) => ({
                template: t,
                mine: false,
                categoryLabel: t.category,
            })),
        ],
        [mine],
    );

    const q = query.trim().toLowerCase();
    // a search looks through every template, whatever category is open
    const shown = all.filter(
        (i) =>
            (q ||
                filter === 'All' ||
                (filter === MINE
                    ? i.mine
                    : !i.mine && i.template.category === filter)) &&
            (!q ||
                `${i.template.name} ${i.template.description} ${i.categoryLabel}`
                    .toLowerCase()
                    .includes(q)),
    );
    const withBlank = mode === 'new-board' && !q && filter === 'All';
    const ids = [
        ...(withBlank ? [BLANK_ID] : []),
        ...shown.map((i) => i.template.id),
    ];
    const selected = all.find((i) => i.template.id === selectedId) ?? null;

    const count = (f: Filter) =>
        f === 'All'
            ? all.length
            : f === MINE
              ? mine.length
              : TEMPLATES.filter((t) => t.category === f).length;

    const insert = (id: string | null) => {
        if (id === BLANK_ID) {
            onClose();
            return;
        }
        const item = all.find((i) => i.template.id === id);
        if (item) {
            onInsert(item.template);
            onClose();
        }
    };

    // Esc closes even when focus has left the dialog (but not while a rename dialog sits on top)
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (
                e.key === 'Escape' &&
                !document.querySelector('.rename-backdrop')
            )
                onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    // keep the picked card visible while moving with the keyboard
    useEffect(() => {
        if (selectedId)
            gridRef.current
                ?.querySelector(`[data-id="${CSS.escape(selectedId)}"]`)
                ?.scrollIntoView({ block: 'nearest' });
    }, [selectedId]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (
            (e.target as HTMLElement).tagName === 'INPUT' &&
            e.key !== 'Enter' &&
            e.key !== 'ArrowDown' &&
            e.key !== 'ArrowUp'
        )
            return;
        const step = {
            ArrowRight: 1,
            ArrowLeft: -1,
            ArrowDown: COLS,
            ArrowUp: -COLS,
        }[e.key];
        if (step && ids.length) {
            e.preventDefault();
            const i = selectedId ? ids.indexOf(selectedId) : -1;
            setSelectedId(
                ids[
                    Math.max(0, Math.min(ids.length - 1, i < 0 ? 0 : i + step))
                ],
            );
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            insert(selectedId ?? ids[0] ?? null);
        }
    };

    const filters: { id: Filter; label: string; icon?: React.ReactNode }[] = [
        {
            id: 'All',
            label: 'All templates',
            icon: <LayoutTemplate size={14} />,
        },
        { id: MINE, label: 'My templates', icon: <Star size={14} /> },
        ...TEMPLATE_CATEGORIES.map((c) => ({ id: c as Filter, label: c })),
    ];

    return (
        <div className="editor-modal-backdrop" onClick={onClose}>
            <div
                className="editor-modal-card tg-card"
                role="dialog"
                aria-label="Templates"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={onKeyDown}
            >
                <div className="tg-header">
                    <div
                        className="ed-header-icon"
                        style={{
                            color: '#2563eb',
                            backgroundColor: '#2563eb14',
                        }}
                    >
                        {mode === 'new-board' ? (
                            <FilePlus2 size={17} />
                        ) : (
                            <LayoutTemplate size={17} />
                        )}
                    </div>
                    <div className="tg-title">
                        <h3>
                            {mode === 'new-board'
                                ? 'Start your new board'
                                : 'Templates'}
                        </h3>
                        <p>
                            {mode === 'new-board'
                                ? 'Pick a starting point, or keep it blank.'
                                : 'Click to preview · double-click or Enter to insert'}
                        </p>
                    </div>
                    <label className="tg-search">
                        <Search size={14} />
                        <input
                            autoFocus
                            type="search"
                            placeholder="Search templates…"
                            value={query}
                            onChange={(e) => {
                                setQuery(e.target.value);
                                setSelectedId(null);
                            }}
                        />
                    </label>
                    {mode === 'insert' && (
                        <button
                            type="button"
                            className="ed-btn"
                            disabled={selectionCount === 0}
                            onClick={onSaveSelection}
                            title={
                                selectionCount
                                    ? `Save the ${selectionCount} selected element${selectionCount === 1 ? '' : 's'} as a template`
                                    : 'Select elements on the board to save them as a template'
                            }
                        >
                            <BookmarkPlus size={14} />
                            <span>Save selection</span>
                        </button>
                    )}
                    <button
                        type="button"
                        className="ed-icon-btn"
                        onClick={onClose}
                        title="Close (Esc)"
                    >
                        <X size={17} />
                    </button>
                </div>

                <div className="tg-body">
                    <nav
                        className="tg-sidebar"
                        aria-label="Template categories"
                    >
                        {filters.map((f) => (
                            <button
                                key={f.id}
                                type="button"
                                className={`tg-filter ${filter === f.id && !q ? 'active' : ''}`}
                                onClick={() => {
                                    setFilter(f.id);
                                    setQuery('');
                                    setSelectedId(null);
                                }}
                            >
                                <span className="tg-filter-icon">{f.icon}</span>
                                <span className="tg-filter-label">
                                    {f.label}
                                </span>
                                <span className="tg-filter-count">
                                    {count(f.id)}
                                </span>
                            </button>
                        ))}
                        <div className="tg-sidebar-sep" />
                        <button
                            type="button"
                            className="tg-filter tg-ai"
                            onClick={() => {
                                onClose();
                                onAskAI();
                            }}
                        >
                            <span className="tg-filter-icon">
                                <Wand2 size={14} />
                            </span>
                            <span className="tg-filter-label">
                                Generate with AI
                            </span>
                        </button>
                        <p className="tg-sidebar-hint">
                            Describe a diagram to any AI, paste its Mermaid
                            code.
                        </p>
                    </nav>

                    <div className="tg-grid" ref={gridRef}>
                        {withBlank && (
                            <button
                                type="button"
                                data-id={BLANK_ID}
                                className={`tg-item ${selectedId === BLANK_ID ? 'active' : ''}`}
                                onClick={() => setSelectedId(BLANK_ID)}
                                onDoubleClick={() => insert(BLANK_ID)}
                            >
                                <span className="tg-thumb tg-blank">
                                    <FilePlus2 size={26} />
                                </span>
                                <span className="tg-item-name">
                                    Blank board
                                </span>
                                <span className="tg-item-cat">
                                    Start from scratch
                                </span>
                            </button>
                        )}
                        {shown.map((i) => (
                            <button
                                key={i.template.id}
                                type="button"
                                data-id={i.template.id}
                                className={`tg-item ${selectedId === i.template.id ? 'active' : ''}`}
                                onClick={() => {
                                    setSelectedId(i.template.id);
                                    setConfirmDelete(null);
                                }}
                                onDoubleClick={() => insert(i.template.id)}
                                title={i.template.description}
                            >
                                <span className="tg-thumb">
                                    <TemplateThumbnail template={i.template} />
                                </span>
                                <span className="tg-item-name">
                                    {i.template.name}
                                </span>
                                <span className="tg-item-cat">
                                    {i.categoryLabel}
                                </span>
                            </button>
                        ))}
                        {!shown.length && !withBlank && (
                            <div className="tg-empty">
                                {filter === MINE && !q ? (
                                    <>
                                        <Star size={22} />
                                        <strong>No saved templates yet</strong>
                                        <span>
                                            Select part of a board, then use
                                            “Save selection” here or right-click
                                            → Save as template.
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <Search size={22} />
                                        <strong>
                                            No template matches “{query}”
                                        </strong>
                                        <span>
                                            Try another word, or generate one
                                            with AI.
                                        </span>
                                    </>
                                )}
                            </div>
                        )}
                    </div>

                    <aside className="tg-preview">
                        {selected ? (
                            <>
                                <div className="tg-preview-thumb">
                                    <TemplateThumbnail
                                        template={selected.template}
                                    />
                                </div>
                                <div className="tg-preview-cat">
                                    {selected.categoryLabel}
                                </div>
                                <h4>{selected.template.name}</h4>
                                <p>{selected.template.description}</p>
                                <button
                                    type="button"
                                    className="ed-btn primary tg-insert"
                                    onClick={() => insert(selected.template.id)}
                                >
                                    <span>Insert template</span>
                                    <kbd>↵</kbd>
                                </button>
                                {selected.mine && (
                                    <div className="tg-mine-actions">
                                        <button
                                            type="button"
                                            className="ed-btn ed-btn-sm"
                                            onClick={() =>
                                                void requestRename({
                                                    title: 'Rename template',
                                                    label: 'Template name',
                                                    value: selected.template
                                                        .name,
                                                }).then((name) => {
                                                    if (name)
                                                        renameMyTemplate(
                                                            selected.template
                                                                .id,
                                                            name,
                                                        );
                                                })
                                            }
                                        >
                                            <Pencil size={13} />
                                            <span>Rename</span>
                                        </button>
                                        {confirmDelete ===
                                        selected.template.id ? (
                                            <button
                                                type="button"
                                                className="ed-btn ed-btn-sm tg-danger"
                                                onClick={() => {
                                                    deleteMyTemplate(
                                                        selected.template.id,
                                                    );
                                                    setSelectedId(null);
                                                    setConfirmDelete(null);
                                                }}
                                            >
                                                <Trash2 size={13} />
                                                <span>Delete for good?</span>
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                className="ed-btn ed-btn-sm"
                                                onClick={() =>
                                                    setConfirmDelete(
                                                        selected.template.id,
                                                    )
                                                }
                                            >
                                                <Trash2 size={13} />
                                                <span>Delete</span>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </>
                        ) : selectedId === BLANK_ID ? (
                            <div className="tg-preview-empty">
                                <FilePlus2 size={28} />
                                <h4>Blank board</h4>
                                <p>
                                    An empty canvas. You can insert templates
                                    any time from Templates.
                                </p>
                                <button
                                    type="button"
                                    className="ed-btn primary tg-insert"
                                    onClick={() => insert(BLANK_ID)}
                                >
                                    <span>Start blank</span>
                                    <kbd>↵</kbd>
                                </button>
                            </div>
                        ) : (
                            <div className="tg-preview-empty">
                                <LayoutTemplate size={28} />
                                <h4>
                                    {shown.length + (withBlank ? 1 : 0)}{' '}
                                    templates
                                </h4>
                                <p>
                                    Pick one to see it larger. Double-click
                                    inserts it straight away.
                                </p>
                            </div>
                        )}
                    </aside>
                </div>
            </div>
        </div>
    );
};
