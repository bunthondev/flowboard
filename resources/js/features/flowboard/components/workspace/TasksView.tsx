import React, { useMemo, useRef, useState } from 'react';
import {
    Plus,
    Search,
    Trash2,
    X,
    CheckSquare,
    ListChecks,
    Circle,
    CircleDot,
    CircleCheck,
    Eye,
    GripVertical,
} from 'lucide-react';
import {
    TASK_STATUSES,
    type AcceptanceCriterion,
    type TaskItem,
    type TaskStatus,
} from '../../utils/accountData';
import {
    createTask,
    deleteTask,
    fmtEdited,
    moveTask,
    projectList,
    projectOf,
    STATUS_LABELS,
    updateTask,
    useNotes,
} from '../../utils/notesStore';
import { randomUUID } from '../../utils/id';
import { MarkdownEditor } from './MarkdownEditor';
import { AttachmentCount, Attachments } from './Attachments';
import { useAttachTarget } from './attachFiles';

interface TasksViewProps {
    projectId: string;
    /** signed in: attachments are also uploaded to the account */
    signedIn: boolean;
    onToast: (msg: string) => void;
}

const STATUS_ICON: Record<TaskStatus, React.ReactNode> = {
    todo: <Circle size={13} />,
    in_progress: <CircleDot size={13} />,
    review: <Eye size={13} />,
    done: <CircleCheck size={13} />,
};

const Progress: React.FC<{ criteria: AcceptanceCriterion[] }> = ({
    criteria,
}) => {
    if (!criteria.length) return null;
    const done = criteria.filter((c) => c.done).length;
    return (
        <span
            className={`ws-ac-progress ${done === criteria.length ? 'complete' : ''}`}
            title="Acceptance criteria met"
        >
            <ListChecks size={12} /> {done}/{criteria.length}
        </span>
    );
};

const TaskDetail: React.FC<{
    task: TaskItem;
    signedIn: boolean;
    onClose: () => void;
    onToast: (msg: string) => void;
}> = ({ task, signedIn, onClose, onToast }) => {
    const [newCriterion, setNewCriterion] = useState('');
    const ref = useRef<HTMLElement>(null);
    const { busy, dragOver, dropHandlers, attach } = useAttachTarget(
        ref,
        'tasks',
        task.id,
        signedIn,
        onToast,
    );
    const setCriteria = (criteria: AcceptanceCriterion[]) =>
        updateTask(task.id, { criteria });
    const done = task.criteria.filter((c) => c.done).length;

    const addCriterion = () => {
        const text = newCriterion.trim();
        if (!text) return;
        setCriteria([
            ...task.criteria,
            { id: randomUUID(), text: text.slice(0, 1000), done: false },
        ]);
        setNewCriterion('');
    };

    return (
        <aside
            ref={ref}
            className="ws-task-detail"
            aria-label="Task details"
            {...dropHandlers}
        >
            {dragOver && (
                <div className="ws-drop-overlay">
                    <span>Drop to attach to “{task.title}”</span>
                </div>
            )}
            <div className="ws-detail-head">
                <span className={`ws-status-pill s-${task.status}`}>
                    {STATUS_ICON[task.status]} {STATUS_LABELS[task.status]}
                </span>
                <div className="ws-detail-actions">
                    <button
                        type="button"
                        className="ws-icon-btn danger"
                        title="Delete task"
                        aria-label="Delete task"
                        onClick={() => {
                            if (window.confirm(`Delete “${task.title}”?`)) {
                                deleteTask(task.id);
                                onClose();
                            }
                        }}
                    >
                        <Trash2 size={15} />
                    </button>
                    <button
                        type="button"
                        className="ws-icon-btn"
                        onClick={onClose}
                        title="Close"
                        aria-label="Close task"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>

            <div className="ws-detail-body">
                <textarea
                    className="ws-task-title-input"
                    value={task.title}
                    rows={1}
                    onChange={(e) =>
                        updateTask(task.id, {
                            title: e.target.value
                                .replace(/\n/g, ' ')
                                .slice(0, 200),
                        })
                    }
                    placeholder="Task title"
                    aria-label="Task title"
                />

                <div className="ws-field">
                    <div className="ws-field-label">Status</div>
                    <div
                        className="ws-status-picker"
                        role="radiogroup"
                        aria-label="Status"
                    >
                        {TASK_STATUSES.map((s) => (
                            <button
                                key={s}
                                type="button"
                                role="radio"
                                aria-checked={task.status === s}
                                className={`ws-status-opt s-${s} ${task.status === s ? 'active' : ''}`}
                                onClick={() =>
                                    updateTask(task.id, { status: s })
                                }
                            >
                                {STATUS_ICON[s]} {STATUS_LABELS[s]}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="ws-field">
                    <div className="ws-field-label">Description / remarks</div>
                    <MarkdownEditor
                        key={task.id}
                        compact
                        value={task.description}
                        onChange={(description) =>
                            updateTask(task.id, { description })
                        }
                        initialMode={
                            task.description.trim() ? 'preview' : 'write'
                        }
                        placeholder="What needs to be done, context, links, remarks… type / for lists, code, tables"
                    />
                </div>

                <div className="ws-field">
                    <div className="ws-field-label">
                        Acceptance criteria
                        {task.criteria.length > 0 && (
                            <span className="ws-field-count">
                                {done}/{task.criteria.length} met
                            </span>
                        )}
                    </div>
                    {task.criteria.length > 0 && (
                        <div className="ws-ac-bar">
                            <span
                                style={{
                                    width: `${(done / task.criteria.length) * 100}%`,
                                }}
                            />
                        </div>
                    )}
                    <ul className="ws-ac-list">
                        {task.criteria.map((c) => (
                            <li key={c.id} className={c.done ? 'done' : ''}>
                                <input
                                    type="checkbox"
                                    checked={c.done}
                                    aria-label="Criterion met"
                                    onChange={() =>
                                        setCriteria(
                                            task.criteria.map((x) =>
                                                x.id === c.id
                                                    ? { ...x, done: !x.done }
                                                    : x,
                                            ),
                                        )
                                    }
                                />
                                <input
                                    className="ws-ac-text"
                                    value={c.text}
                                    aria-label="Criterion"
                                    onChange={(e) =>
                                        setCriteria(
                                            task.criteria.map((x) =>
                                                x.id === c.id
                                                    ? {
                                                          ...x,
                                                          text: e.target.value.slice(
                                                              0,
                                                              1000,
                                                          ),
                                                      }
                                                    : x,
                                            ),
                                        )
                                    }
                                />
                                <button
                                    type="button"
                                    className="ws-icon-btn small"
                                    title="Remove criterion"
                                    aria-label="Remove criterion"
                                    onClick={() =>
                                        setCriteria(
                                            task.criteria.filter(
                                                (x) => x.id !== c.id,
                                            ),
                                        )
                                    }
                                >
                                    <X size={13} />
                                </button>
                            </li>
                        ))}
                    </ul>
                    <div className="ws-ac-add">
                        <CheckSquare size={14} />
                        <input
                            value={newCriterion}
                            onChange={(e) => setNewCriterion(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addCriterion();
                                }
                            }}
                            placeholder="Add a criterion, e.g. “Given … when … then …” and press Enter"
                            aria-label="New acceptance criterion"
                        />
                        <button
                            type="button"
                            className="ws-mini-btn"
                            onClick={addCriterion}
                            disabled={!newCriterion.trim()}
                        >
                            Add
                        </button>
                    </div>
                </div>

                <Attachments
                    kind="tasks"
                    itemId={task.id}
                    attachments={task.attachments ?? []}
                    busy={busy}
                    onAttach={attach}
                    onToast={onToast}
                />

                <p className="ws-meta-text">
                    Created {fmtEdited(task.createdAt)} · Updated{' '}
                    {fmtEdited(task.updatedAt)}
                </p>
            </div>
        </aside>
    );
};

export const TasksView: React.FC<TasksViewProps> = ({
    projectId,
    signedIn,
    onToast,
}) => {
    const state = useNotes();
    const tasks = useMemo(() => {
        const projects = projectList(state);
        return state.tasks.filter((t) => projectOf(t, projects) === projectId);
    }, [state, projectId]);
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [adding, setAdding] = useState<TaskStatus | null>(null);
    const [draft, setDraft] = useState('');
    const [dragId, setDragId] = useState<string | null>(null);
    const [dropAt, setDropAt] = useState<{
        status: TaskStatus;
        before: string | null;
    } | null>(null);

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        return q
            ? tasks.filter(
                  (t) =>
                      t.title.toLowerCase().includes(q) ||
                      t.description.toLowerCase().includes(q),
              )
            : tasks;
    }, [tasks, query]);

    const selected = tasks.find((t) => t.id === selectedId);

    const add = (status: TaskStatus) => {
        if (!draft.trim()) {
            setAdding(null);
            return;
        }
        const t = createTask(projectId, draft, status);
        if (!t) {
            onToast('Task limit reached: delete some tasks first');
            return;
        }
        setDraft('');
    };

    const drop = (status: TaskStatus, before: string | null) => {
        if (dragId && dragId !== before) moveTask(dragId, status, before);
        setDragId(null);
        setDropAt(null);
    };

    return (
        <div className={`ws-tasks ${selected ? 'has-detail' : ''}`}>
            <div className="ws-board-wrap">
                <div className="ws-tasks-toolbar">
                    <div className="ws-search">
                        <Search size={14} />
                        <input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search tasks"
                            aria-label="Search tasks"
                        />
                    </div>
                    <span className="ws-meta-text">
                        {tasks.length} task{tasks.length === 1 ? '' : 's'} ·{' '}
                        {tasks.filter((t) => t.status === 'done').length} done
                    </span>
                    <button
                        type="button"
                        className="ws-new-btn"
                        onClick={() => {
                            setAdding('todo');
                            setDraft('');
                        }}
                    >
                        <Plus size={15} />
                        <span>New task</span>
                    </button>
                </div>

                <div className="ws-board">
                    {TASK_STATUSES.map((status) => {
                        const col = visible.filter((t) => t.status === status);
                        return (
                            <div
                                key={status}
                                className={`ws-column s-${status} ${dropAt?.status === status && dropAt.before === null ? 'drop-end' : ''}`}
                                onDragOver={(e) => {
                                    if (dragId) {
                                        e.preventDefault();
                                        if (
                                            dropAt?.status !== status ||
                                            dropAt.before !== null
                                        )
                                            setDropAt({ status, before: null });
                                    }
                                }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    drop(status, null);
                                }}
                            >
                                <div className="ws-column-head">
                                    <span className="ws-column-title">
                                        {STATUS_ICON[status]}{' '}
                                        {STATUS_LABELS[status]}
                                    </span>
                                    <span className="ws-column-count">
                                        {col.length}
                                    </span>
                                    <button
                                        type="button"
                                        className="ws-icon-btn small"
                                        title={`Add to ${STATUS_LABELS[status]}`}
                                        aria-label={`Add task to ${STATUS_LABELS[status]}`}
                                        onClick={() => {
                                            setAdding(status);
                                            setDraft('');
                                        }}
                                    >
                                        <Plus size={14} />
                                    </button>
                                </div>

                                <div className="ws-column-cards">
                                    {adding === status && (
                                        <div className="ws-add-card">
                                            <textarea
                                                autoFocus
                                                rows={2}
                                                value={draft}
                                                onChange={(e) =>
                                                    setDraft(
                                                        e.target.value.replace(
                                                            /\n/g,
                                                            '',
                                                        ),
                                                    )
                                                }
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        add(status);
                                                    }
                                                    if (e.key === 'Escape') {
                                                        e.stopPropagation();
                                                        setAdding(null);
                                                    }
                                                }}
                                                placeholder="Task title, then Enter"
                                                aria-label="New task title"
                                            />
                                            <div className="ws-add-actions">
                                                <button
                                                    type="button"
                                                    className="ws-mini-btn primary"
                                                    onClick={() => add(status)}
                                                    disabled={!draft.trim()}
                                                >
                                                    Add task
                                                </button>
                                                <button
                                                    type="button"
                                                    className="ws-mini-btn"
                                                    onClick={() =>
                                                        setAdding(null)
                                                    }
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                    {col.map((t) => (
                                        <div
                                            key={t.id}
                                            role="button"
                                            tabIndex={0}
                                            draggable
                                            className={`ws-task-card ${selectedId === t.id ? 'active' : ''} ${dragId === t.id ? 'dragging' : ''} ${dropAt?.before === t.id ? 'drop-before' : ''}`}
                                            onClick={() => setSelectedId(t.id)}
                                            onKeyDown={(e) => {
                                                if (
                                                    e.key === 'Enter' ||
                                                    e.key === ' '
                                                ) {
                                                    e.preventDefault();
                                                    setSelectedId(t.id);
                                                }
                                            }}
                                            onDragStart={(e) => {
                                                setDragId(t.id);
                                                e.dataTransfer.effectAllowed =
                                                    'move';
                                                e.dataTransfer.setData(
                                                    'text/plain',
                                                    t.title,
                                                );
                                            }}
                                            onDragEnd={() => {
                                                setDragId(null);
                                                setDropAt(null);
                                            }}
                                            onDragOver={(e) => {
                                                if (dragId) {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    if (dropAt?.before !== t.id)
                                                        setDropAt({
                                                            status,
                                                            before: t.id,
                                                        });
                                                }
                                            }}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                drop(status, t.id);
                                            }}
                                        >
                                            <GripVertical
                                                size={13}
                                                className="ws-task-card-grip"
                                            />
                                            <span className="ws-task-card-title">
                                                {t.title}
                                            </span>
                                            {t.description.trim() && (
                                                <span className="ws-task-card-desc">
                                                    {t.description
                                                        .replace(
                                                            /[#*_`>~-]/g,
                                                            '',
                                                        )
                                                        .trim()
                                                        .slice(0, 140)}
                                                </span>
                                            )}
                                            <span className="ws-task-card-foot">
                                                <span className="ws-task-card-badges">
                                                    <Progress
                                                        criteria={t.criteria}
                                                    />
                                                    <AttachmentCount
                                                        n={
                                                            t.attachments
                                                                ?.length ?? 0
                                                        }
                                                    />
                                                </span>
                                                <span className="ws-task-card-time">
                                                    {fmtEdited(t.updatedAt)}
                                                </span>
                                            </span>
                                        </div>
                                    ))}
                                    {!col.length && adding !== status && (
                                        <div className="ws-column-empty">
                                            {query
                                                ? 'No matches'
                                                : 'Drop tasks here'}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {selected && (
                <TaskDetail
                    key={selected.id}
                    task={selected}
                    signedIn={signedIn}
                    onClose={() => setSelectedId(null)}
                    onToast={onToast}
                />
            )}
        </div>
    );
};
