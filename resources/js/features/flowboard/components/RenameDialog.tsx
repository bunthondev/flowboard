import React, {
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { X, Group } from 'lucide-react';
import {
    closeRename as close,
    getRenameRequest,
    subscribeRename,
    type RenameRequest,
} from '../utils/renameRequest';

/** Mount once (in App); renders the dialog while a request is open. */
export const RenameDialogHost: React.FC = () => {
    const req = useSyncExternalStore(subscribeRename, getRenameRequest);
    return req ? <RenameDialog key={req.value + req.title} req={req} /> : null;
};

const RenameDialog: React.FC<{ req: RenameRequest }> = ({ req }) => {
    const [name, setName] = useState(req.value);
    const inputRef = useRef<HTMLInputElement>(null);
    useEffect(() => {
        inputRef.current?.select();
    }, []);

    const trimmed = name.trim();
    const save = () => close(trimmed && trimmed !== req.value ? trimmed : null);

    return (
        <div
            className="editor-modal-backdrop rename-backdrop"
            onClick={() => close(null)}
        >
            <form
                className="editor-modal-card rooms-card"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                        e.stopPropagation();
                        close(null);
                    }
                }}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (trimmed) save();
                }}
            >
                <div className="modal-header">
                    <div className="modal-title">
                        <Group size={18} color="#2563eb" />
                        <span
                            style={{
                                fontWeight: 700,
                                fontSize: '15px',
                                color: '#0f172a',
                            }}
                        >
                            {req.title}
                        </span>
                    </div>
                    <button
                        type="button"
                        className="modal-close-btn"
                        onClick={() => close(null)}
                        title="Close"
                    >
                        <X size={16} />
                    </button>
                </div>
                <div className="rooms-body">
                    <div className="rooms-label">{req.label}</div>
                    <input
                        ref={inputRef}
                        className="rooms-input"
                        autoFocus
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={req.label}
                    />
                </div>
                <div className="rooms-footer">
                    <button
                        type="button"
                        className="rooms-btn"
                        onClick={() => close(null)}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="rooms-btn primary"
                        disabled={!trimmed}
                    >
                        Rename
                    </button>
                </div>
            </form>
        </div>
    );
};
