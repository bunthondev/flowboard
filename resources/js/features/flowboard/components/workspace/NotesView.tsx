import React, { useMemo, useRef, useState } from 'react';
import {
    Plus,
    Search,
    Trash2,
    FileText,
    CalendarDays,
    ArrowLeft,
    X,
} from 'lucide-react';
import type { NoteDoc } from '../../utils/accountData';
import {
    createNote,
    deleteNote,
    fmtEdited,
    projectList,
    projectOf,
    todayIso,
    updateNote,
    useNotes,
    type NoteKind,
} from '../../utils/notesStore';
import {
    DOC_TEMPLATES,
    fillTemplate,
    MEETING_TEMPLATES,
    type NoteTemplate,
} from '../../utils/noteTemplates';
import { MarkdownEditor } from './MarkdownEditor';
import { AttachmentCount, Attachments } from './Attachments';
import { useAttachTarget } from './attachFiles';

interface NotesViewProps {
    kind: NoteKind;
    projectId: string;
    projectName: string;
    /** signed in: attachments are also uploaded to the account */
    signedIn: boolean;
    onToast: (msg: string) => void;
}

const fmtDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

/** First line of body text (no headings, tables, fences or rules), for the list preview */
const snippet = (body: string) =>
    body
        .split('\n')
        .filter((l) => !/^\s*(#|\||```|~~~|[-*_]{3,}\s*$)/.test(l))
        .map((l) =>
            l
                .replace(/^[>\s*+-]+(\[[ xX]\]\s*)?|^\s*\d+[.)]\s*/, '')
                .replace(/[*_~`]/g, '')
                .trim(),
        )
        .find(Boolean) ?? '';

const TemplatePicker: React.FC<{
    templates: NoteTemplate[];
    onPick: (t: NoteTemplate) => void;
    onClose?: () => void;
    heading: string;
}> = ({ templates, onPick, onClose, heading }) => (
    <div className="ws-templates">
        <div className="ws-templates-head">
            <h3>{heading}</h3>
            {onClose && (
                <button
                    type="button"
                    className="modal-close-btn"
                    onClick={onClose}
                    title="Close"
                >
                    <X size={16} />
                </button>
            )}
        </div>
        <div className="ws-template-grid">
            {templates.map((t) => (
                <button
                    key={t.id}
                    type="button"
                    className="ws-template-card"
                    onClick={() => onPick(t)}
                >
                    <span className="ws-template-name">{t.name}</span>
                    <span className="ws-template-desc">{t.description}</span>
                </button>
            ))}
        </div>
    </div>
);

export const NotesView: React.FC<NotesViewProps> = ({
    kind,
    projectId,
    projectName,
    signedIn,
    onToast,
}) => {
    const state = useNotes();
    const notes = useMemo(() => {
        const projects = projectList(state);
        return state[kind].filter((n) => projectOf(n, projects) === projectId);
    }, [state, kind, projectId]);
    const isMeeting = kind === 'meetings';
    const templates = isMeeting ? MEETING_TEMPLATES : DOC_TEMPLATES;
    const noun = isMeeting ? 'meeting note' : 'doc';

    const [selectedId, setSelectedId] = useState<string | null>(
        () => notes[0]?.id ?? null,
    );
    const [query, setQuery] = useState('');
    const [picking, setPicking] = useState(false);
    // narrow screens show either the list or the page
    const [mobilePage, setMobilePage] = useState(false);
    // a page just made from a template opens in the editor; existing ones open read-first
    const [freshId, setFreshId] = useState<string | null>(null);

    const list = useMemo(() => {
        const q = query.trim().toLowerCase();
        const hits = q
            ? notes.filter(
                  (n) =>
                      n.title.toLowerCase().includes(q) ||
                      n.body.toLowerCase().includes(q),
              )
            : notes;
        return isMeeting
            ? [...hits].sort(
                  (a, b) =>
                      (b.date ?? '').localeCompare(a.date ?? '') ||
                      b.createdAt - a.createdAt,
              )
            : hits;
    }, [notes, query, isMeeting]);

    const selected: NoteDoc | undefined =
        notes.find((n) => n.id === selectedId) ??
        (picking ? undefined : list[0]);
    const pageRef = useRef<HTMLElement>(null);
    const editing = !picking && selected ? selected : null;
    const { busy, dragOver, dropHandlers, attach } = useAttachTarget(
        pageRef,
        kind,
        editing?.id ?? null,
        signedIn,
        onToast,
    );

    const create = (t: NoteTemplate) => {
        const date = todayIso();
        const note = createNote(
            kind,
            projectId,
            t.title,
            fillTemplate(t.body, date),
        );
        if (!note) {
            onToast(`Limit reached: delete some ${noun}s first`);
            return;
        }
        setSelectedId(note.id);
        setFreshId(note.id);
        setPicking(false);
        setQuery('');
        setMobilePage(true);
    };

    const remove = (n: NoteDoc) => {
        if (!window.confirm(`Delete “${n.title}”? This can't be undone.`))
            return;
        const idx = list.findIndex((x) => x.id === n.id);
        deleteNote(kind, n.id);
        const next = list[idx + 1] ?? list[idx - 1];
        setSelectedId(next?.id ?? null);
        setMobilePage(false);
    };

    if (!notes.length) {
        return (
            <div className="ws-notes ws-notes-empty">
                <div className="ws-empty-intro">
                    {isMeeting ? (
                        <CalendarDays size={28} />
                    ) : (
                        <FileText size={28} />
                    )}
                    <h2>
                        {isMeeting ? 'No meeting notes yet' : 'No docs yet'} in{' '}
                        {projectName}
                    </h2>
                    <p>
                        Pick a template to get started. Everything is written in
                        Markdown.
                    </p>
                </div>
                <TemplatePicker
                    templates={templates}
                    onPick={create}
                    heading="Templates"
                />
            </div>
        );
    }

    return (
        <div className={`ws-notes ${mobilePage ? 'show-page' : 'show-list'}`}>
            <aside className="ws-list">
                <div className="ws-list-head">
                    <div className="ws-search">
                        <Search size={14} />
                        <input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={`Search ${noun}s`}
                            aria-label={`Search ${noun}s`}
                        />
                    </div>
                    <button
                        type="button"
                        className="ws-new-btn"
                        onClick={() => {
                            setPicking(true);
                            setMobilePage(true);
                        }}
                        title={`New ${noun}`}
                    >
                        <Plus size={15} />
                        <span>New</span>
                    </button>
                </div>
                <div className="ws-list-items">
                    {list.map((n) => (
                        <button
                            key={n.id}
                            type="button"
                            className={`ws-list-item ${!picking && selected?.id === n.id ? 'active' : ''}`}
                            onClick={() => {
                                setSelectedId(n.id);
                                setPicking(false);
                                setMobilePage(true);
                            }}
                        >
                            <span className="ws-item-title">
                                {n.title || 'Untitled'}
                            </span>
                            <span className="ws-item-meta">
                                {isMeeting && n.date
                                    ? fmtDate(n.date)
                                    : `Edited ${fmtEdited(n.updatedAt)}`}
                                <AttachmentCount
                                    n={n.attachments?.length ?? 0}
                                />
                            </span>
                            {snippet(n.body) && (
                                <span className="ws-item-snippet">
                                    {snippet(n.body)}
                                </span>
                            )}
                        </button>
                    ))}
                    {!list.length && (
                        <p className="ws-list-empty">
                            No {noun}s match “{query}”.
                        </p>
                    )}
                </div>
            </aside>

            <section className="ws-page" ref={pageRef} {...dropHandlers}>
                {dragOver && editing && (
                    <div className="ws-drop-overlay">
                        <span>
                            Drop to attach to “{editing.title || 'Untitled'}”
                        </span>
                    </div>
                )}
                <button
                    type="button"
                    className="ws-back-btn"
                    onClick={() => {
                        setMobilePage(false);
                        setPicking(false);
                    }}
                >
                    <ArrowLeft size={14} /> All {noun}s
                </button>
                {picking || !selected ? (
                    <TemplatePicker
                        templates={templates}
                        onPick={create}
                        onClose={() => setPicking(false)}
                        heading={`New ${noun}: choose a template`}
                    />
                ) : (
                    <>
                        <div className="ws-page-head">
                            <input
                                className="ws-title-input"
                                value={selected.title}
                                onChange={(e) =>
                                    updateNote(kind, selected.id, {
                                        title: e.target.value,
                                    })
                                }
                                placeholder="Untitled"
                                aria-label="Title"
                            />
                            <button
                                type="button"
                                className="ws-icon-btn danger"
                                onClick={() => remove(selected)}
                                title={`Delete ${noun}`}
                                aria-label={`Delete ${noun}`}
                            >
                                <Trash2 size={15} />
                            </button>
                        </div>
                        <div className="ws-page-meta">
                            {isMeeting && (
                                <label className="ws-meta-field">
                                    <CalendarDays size={13} />
                                    <span>Meeting date</span>
                                    <input
                                        type="date"
                                        value={selected.date ?? ''}
                                        onChange={(e) =>
                                            updateNote(kind, selected.id, {
                                                date:
                                                    e.target.value || undefined,
                                            })
                                        }
                                    />
                                </label>
                            )}
                            <span className="ws-meta-text">
                                Created {fmtEdited(selected.createdAt)} · Edited{' '}
                                {fmtEdited(selected.updatedAt)}
                            </span>
                        </div>
                        <MarkdownEditor
                            key={selected.id}
                            value={selected.body}
                            onChange={(body) =>
                                updateNote(kind, selected.id, { body })
                            }
                            initialMode={
                                selected.id === freshId || !selected.body.trim()
                                    ? 'split'
                                    : 'preview'
                            }
                            placeholder={
                                isMeeting
                                    ? 'Type / to add an agenda, action item, decision, table…'
                                    : 'Start writing… type / to insert a heading, list, table or code block'
                            }
                        />
                        <Attachments
                            compact
                            kind={kind}
                            itemId={selected.id}
                            attachments={selected.attachments ?? []}
                            busy={busy}
                            onAttach={attach}
                            onToast={onToast}
                        />
                    </>
                )}
            </section>
        </div>
    );
};
