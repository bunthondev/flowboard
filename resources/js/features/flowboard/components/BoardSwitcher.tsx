import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Board } from '../utils/ops';

interface BoardSwitcherProps {
    children?: React.ReactNode;
    boards: Board[];
    currentId: string;
    readOnly: boolean;
    onSwitch: (id: string) => void;
    onCreate: () => void;
    onRename: (id: string, name: string) => void;
    onDuplicate: (id: string) => void;
    onDelete: (id: string) => void;
}

export const BoardSwitcher: React.FC<BoardSwitcherProps> = ({
    boards,
    currentId,
    readOnly,
    children,
    onSwitch,
    onCreate,
    onRename,
    onDuplicate,
    onDelete,
}) => {
    const [open, setOpen] = useState(false);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [draft, setDraft] = useState('');
    const ref = useRef<HTMLDivElement>(null);
    const current = boards.find((b) => b.id === currentId) ?? boards[0];

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
                setRenamingId(null);
            }
        };
        window.addEventListener('mousedown', onDown);
        return () => window.removeEventListener('mousedown', onDown);
    }, [open]);

    const commitRename = () => {
        if (renamingId && draft.trim()) onRename(renamingId, draft.trim());
        setRenamingId(null);
    };

    return (
        <div className="topbar-group topbar-boards" ref={ref}>
            <button
                type="button"
                className={`topbar-board-btn ${open ? 'active' : ''}`}
                onClick={() => setOpen((o) => !o)}
                title="Switch board"
                aria-expanded={open}
            >
                <span className="boards-current-name">{current?.name}</span>
                <span className="boards-count">{boards.length}</span>
                <ChevronDown size={14} />
            </button>

            {open && (
                <div className="boards-menu">
                    <div className="export-menu-section-title">Boards</div>
                    {boards.map((b) => (
                        <div
                            key={b.id}
                            className={`boards-item ${b.id === currentId ? 'active' : ''}`}
                        >
                            {renamingId === b.id ? (
                                <input
                                    className="rooms-input"
                                    autoFocus
                                    value={draft}
                                    maxLength={80}
                                    onChange={(e) => setDraft(e.target.value)}
                                    onBlur={commitRename}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitRename();
                                        if (e.key === 'Escape')
                                            setRenamingId(null);
                                    }}
                                />
                            ) : (
                                <button
                                    type="button"
                                    className="boards-item-name"
                                    onClick={() => {
                                        onSwitch(b.id);
                                        setOpen(false);
                                    }}
                                >
                                    {b.name}
                                </button>
                            )}
                            {!readOnly && renamingId !== b.id && (
                                <span className="boards-item-actions">
                                    <button
                                        type="button"
                                        className="island-icon-btn"
                                        title="Rename"
                                        onClick={() => {
                                            setRenamingId(b.id);
                                            setDraft(b.name);
                                        }}
                                    >
                                        <Pencil size={13} />
                                    </button>
                                    <button
                                        type="button"
                                        className="island-icon-btn"
                                        title="Duplicate"
                                        onClick={() => {
                                            onDuplicate(b.id);
                                            setOpen(false);
                                        }}
                                    >
                                        <Copy size={13} />
                                    </button>
                                    {boards.length > 1 && (
                                        <button
                                            type="button"
                                            className="island-icon-btn btn-danger"
                                            title="Delete"
                                            onClick={() => {
                                                if (
                                                    window.confirm(
                                                        `Delete board "${b.name}"?`,
                                                    )
                                                )
                                                    onDelete(b.id);
                                            }}
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    )}
                                </span>
                            )}
                        </div>
                    ))}
                    {!readOnly && (
                        <button
                            type="button"
                            className="export-menu-item"
                            onClick={() => {
                                onCreate();
                                setOpen(false);
                            }}
                        >
                            <Plus size={15} className="export-menu-icon" />
                            <span className="export-menu-label">New board</span>
                        </button>
                    )}
                </div>
            )}
            {!readOnly && children && <span className="topbar-divider" />}
            {children}
        </div>
    );
};
