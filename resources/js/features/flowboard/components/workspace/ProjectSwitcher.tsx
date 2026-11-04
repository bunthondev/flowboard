import React, { useMemo, useState } from 'react';
import {
    Check,
    ChevronDown,
    FolderKanban,
    Pencil,
    Plus,
    Trash2,
} from 'lucide-react';
import type { Project } from '../../utils/accountData';
import { useDropdown } from '../toolbar/useDropdown';
import {
    createProject,
    deleteProject,
    projectList,
    projectOf,
    renameProject,
    setCurrentProject,
    useNotes,
} from '../../utils/notesStore';

interface ProjectSwitcherProps {
    current: Project;
    onToast: (msg: string) => void;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Workspace header: pick, create, rename or delete the project whose docs / tasks / meeting notes are shown */
export const ProjectSwitcher: React.FC<ProjectSwitcherProps> = ({
    current,
    onToast,
}) => {
    const state = useNotes();
    const projects = projectList(state);
    const { open, setOpen, ref } = useDropdown();
    const [draft, setDraft] = useState<string | null>(null);
    const [renaming, setRenaming] = useState<string | null>(null);

    const counts = useMemo(() => {
        const c: Record<
            string,
            { docs: number; tasks: number; meetings: number }
        > = {};
        for (const p of projects) c[p.id] = { docs: 0, tasks: 0, meetings: 0 };
        for (const kind of ['docs', 'tasks', 'meetings'] as const) {
            for (const item of state[kind])
                c[projectOf(item, projects)][kind]++;
        }
        return c;
    }, [state, projects]);

    const close = () => {
        setOpen(false);
        setDraft(null);
        setRenaming(null);
    };

    const add = () => {
        if (draft === null || !draft.trim()) return;
        const p = createProject(draft);
        if (!p) {
            onToast('Project limit reached: delete some projects first');
            return;
        }
        setCurrentProject(p.id);
        close();
    };

    const remove = (p: Project) => {
        const c = counts[p.id];
        const total = c.docs + c.tasks + c.meetings;
        const what = total
            ? `This also deletes its ${plural(c.docs, 'doc')}, ${plural(c.tasks, 'task')} and ${plural(c.meetings, 'meeting note')}.`
            : 'It has no docs, tasks or meeting notes.';
        if (
            !window.confirm(
                `Delete project “${p.name || 'Untitled project'}”? ${what} This can't be undone.`,
            )
        )
            return;
        deleteProject(p.id);
    };

    return (
        <div className="order-dropdown-container ws-project" ref={ref}>
            <button
                type="button"
                className="ws-project-btn"
                onClick={() => (open ? close() : setOpen(true))}
                title="Switch project"
                aria-haspopup="menu"
                aria-expanded={open}
            >
                <FolderKanban size={14} />
                <span className="ws-project-label">Project</span>
                <span className="ws-project-name">
                    {current.name || 'Untitled project'}
                </span>
                <ChevronDown size={12} />
            </button>
            {open && (
                <div className="order-popover-menu ws-project-menu" role="menu">
                    <div className="account-menu-head">Projects</div>
                    {projects.map((p) => {
                        const c = counts[p.id];
                        if (renaming === p.id) {
                            return (
                                <div key={p.id} className="ws-project-edit">
                                    <input
                                        autoFocus
                                        defaultValue={p.name}
                                        aria-label="Project name"
                                        maxLength={80}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                renameProject(
                                                    p.id,
                                                    e.currentTarget.value.trim() ||
                                                        p.name,
                                                );
                                                setRenaming(null);
                                            }
                                            if (e.key === 'Escape') {
                                                e.stopPropagation();
                                                setRenaming(null);
                                            }
                                        }}
                                        onBlur={(e) => {
                                            renameProject(
                                                p.id,
                                                e.currentTarget.value.trim() ||
                                                    p.name,
                                            );
                                            setRenaming(null);
                                        }}
                                    />
                                </div>
                            );
                        }
                        return (
                            <div
                                key={p.id}
                                className={`ws-project-row ${p.id === current.id ? 'active' : ''}`}
                            >
                                <button
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={p.id === current.id}
                                    className="order-popover-item ws-project-item"
                                    onClick={() => {
                                        setCurrentProject(p.id);
                                        close();
                                    }}
                                >
                                    <span className="ws-project-check">
                                        {p.id === current.id && (
                                            <Check size={14} />
                                        )}
                                    </span>
                                    <span className="account-menu-text">
                                        <span>
                                            {p.name || 'Untitled project'}
                                        </span>
                                        <small>
                                            {plural(c.docs, 'doc')} ·{' '}
                                            {plural(c.tasks, 'task')} ·{' '}
                                            {plural(c.meetings, 'meeting')}
                                        </small>
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    className="ws-icon-btn small"
                                    title="Rename project"
                                    aria-label={`Rename ${p.name}`}
                                    onClick={() => setRenaming(p.id)}
                                >
                                    <Pencil size={13} />
                                </button>
                                {projects.length > 1 && (
                                    <button
                                        type="button"
                                        className="ws-icon-btn small danger"
                                        title="Delete project"
                                        aria-label={`Delete ${p.name}`}
                                        onClick={() => remove(p)}
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                    <div className="account-menu-sep" />
                    {draft === null ? (
                        <button
                            type="button"
                            role="menuitem"
                            className="order-popover-item ws-project-item"
                            onClick={() => setDraft('')}
                        >
                            <span className="ws-project-check">
                                <Plus size={14} />
                            </span>
                            <span className="account-menu-text">
                                <span>New project</span>
                            </span>
                        </button>
                    ) : (
                        <div className="ws-project-edit">
                            <input
                                autoFocus
                                value={draft}
                                placeholder="Project name, then Enter"
                                aria-label="New project name"
                                maxLength={80}
                                onChange={(e) => setDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') add();
                                    if (e.key === 'Escape') {
                                        e.stopPropagation();
                                        setDraft(null);
                                    }
                                }}
                            />
                            <button
                                type="button"
                                className="ws-mini-btn primary"
                                onClick={add}
                                disabled={!draft.trim()}
                            >
                                Create
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
