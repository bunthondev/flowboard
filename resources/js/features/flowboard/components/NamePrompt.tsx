import React, { useState } from 'react';
import { X, UserCheck } from 'lucide-react';

interface NamePromptProps {
    onSubmit: (name: string) => void;
    onCancel: () => void;
}

export const NamePrompt: React.FC<NamePromptProps> = ({
    onSubmit,
    onCancel,
}) => {
    const [name, setName] = useState('');
    return (
        <div className="editor-modal-backdrop" onClick={onCancel}>
            <form
                className="editor-modal-card rooms-card"
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim()) onSubmit(name);
                }}
            >
                <div className="modal-header">
                    <div className="modal-title">
                        <UserCheck size={18} color="#2563eb" />
                        <span
                            style={{
                                fontWeight: 700,
                                fontSize: '15px',
                                color: '#0f172a',
                            }}
                        >
                            Join Room
                        </span>
                    </div>
                    <button
                        type="button"
                        className="modal-close-btn"
                        onClick={onCancel}
                        title="Close"
                    >
                        <X size={16} />
                    </button>
                </div>
                <div className="rooms-body">
                    <div className="rooms-label">Your display name</div>
                    <p className="rooms-hint">Shown to others in the room.</p>
                    <input
                        className="rooms-input"
                        autoFocus
                        maxLength={40}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Name"
                    />
                </div>
                <div className="rooms-footer">
                    <button
                        type="button"
                        className="rooms-btn"
                        onClick={onCancel}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="rooms-btn primary"
                        disabled={!name.trim()}
                    >
                        Join
                    </button>
                </div>
            </form>
        </div>
    );
};
