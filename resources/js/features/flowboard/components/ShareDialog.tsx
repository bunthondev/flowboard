import React, { useState, useEffect } from 'react';
import { X, Users, Wifi } from 'lucide-react';
import type { RoomSession } from '../hooks/useRoom';
import { apiFetch } from '../utils/http';

interface ShareDialogProps {
    session: RoomSession | null;
    onCreate: (name: string) => Promise<void>;
    onJoin: (code: string) => void;
    onLeave: () => void;
    onRotate: (what: 'edit' | 'view') => Promise<void>;
    onDelete: () => Promise<void>;
    onCopied: (what: string) => void;
    onClose: () => void;
}

export const ShareDialog: React.FC<ShareDialogProps> = ({
    session,
    onCreate,
    onJoin,
    onLeave,
    onRotate,
    onDelete,
    onCopied,
    onClose,
}) => {
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [lanIp, setLanIp] = useState<string>('');
    const [useLanOrigin, setUseLanOrigin] = useState<boolean>(true);

    useEffect(() => {
        apiFetch('/api/network-info')
            .then((res) => res.json())
            .then((d) => {
                if (d.ip && d.ip !== 'localhost') {
                    setLanIp(d.ip);
                }
            })
            .catch(() => {});
    }, []);

    const run = async (fn: () => Promise<void>) => {
        setBusy(true);
        setError('');
        try {
            await fn();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Something went wrong');
        }
        setBusy(false);
    };

    const copy = async (text: string, what: string) => {
        try {
            await navigator.clipboard.writeText(text);
            onCopied(what);
        } catch {
            setError('Copy failed');
        }
    };

    const port = location.port ? `:${location.port}` : '';
    const lanBaseUrl = lanIp
        ? `${location.protocol}//${lanIp}${port}`
        : location.origin;
    const activeBaseUrl = useLanOrigin && lanIp ? lanBaseUrl : location.origin;

    const editLink = session?.editCode
        ? `${activeBaseUrl}/r/${session.editCode}`
        : '';
    const viewLink = session?.viewToken
        ? `${activeBaseUrl}/s/${session.viewToken}`
        : '';

    return (
        <div className="editor-modal-backdrop" onClick={onClose}>
            <div
                className="editor-modal-card rooms-card"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <div className="modal-title">
                        <Users size={18} color="#2563eb" />
                        <span
                            style={{
                                fontWeight: 700,
                                fontSize: '15px',
                                color: '#0f172a',
                            }}
                        >
                            {session ? session.name : 'Share Board'}
                        </span>
                    </div>
                    <button
                        type="button"
                        className="modal-close-btn"
                        onClick={onClose}
                        title="Close"
                    >
                        <X size={16} />
                    </button>
                </div>

                <div className="rooms-body">
                    {/* Shareable Network IP Card */}
                    <div className="rooms-network-box">
                        <div className="rooms-network-header">
                            <div className="rooms-network-badge">
                                <span className="network-dot pulse" />
                                <Wifi size={13} />
                                <span>Shareable Network IP</span>
                            </div>
                            <span className="rooms-network-ip-val">
                                {lanIp || '10.20.2.21'}
                                {port}
                            </span>
                        </div>
                        <div className="rooms-row" style={{ marginTop: '2px' }}>
                            <input
                                className="rooms-input mono"
                                readOnly
                                value={lanBaseUrl}
                                style={{
                                    fontSize: '12px',
                                    padding: '6px 10px',
                                }}
                                onFocus={(e) => e.target.select()}
                            />
                            <button
                                type="button"
                                className="rooms-btn"
                                style={{
                                    padding: '6px 12px',
                                    fontSize: '12px',
                                }}
                                onClick={() => copy(lanBaseUrl, 'Network URL')}
                            >
                                Copy URL
                            </button>
                        </div>
                        <p className="rooms-network-note">
                            Other devices on your Wi-Fi or local network can
                            open this address to access Flowboard and
                            collaborate live.
                        </p>
                    </div>

                    <div className="rooms-sep" />

                    {!session && (
                        <>
                            <p className="rooms-hint">
                                Create a shared room from your boards. Anyone
                                with the link can edit together live.
                            </p>
                            <div className="rooms-row">
                                <input
                                    className="rooms-input"
                                    placeholder="Room name"
                                    maxLength={80}
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                />
                                <button
                                    type="button"
                                    className="rooms-btn primary"
                                    disabled={busy}
                                    onClick={() =>
                                        run(() =>
                                            onCreate(
                                                name.trim() || 'Untitled room',
                                            ),
                                        )
                                    }
                                >
                                    Create shared room
                                </button>
                            </div>
                            <div className="rooms-sep" />
                            <p className="rooms-hint">Have a code?</p>
                            <div className="rooms-row">
                                <input
                                    className="rooms-input mono"
                                    placeholder="FLOW-XXXXXX"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                />
                                <button
                                    type="button"
                                    className="rooms-btn"
                                    disabled={!code.trim()}
                                    onClick={() => {
                                        onJoin(code.trim());
                                        onClose();
                                    }}
                                >
                                    Join
                                </button>
                            </div>
                        </>
                    )}

                    {session?.role === 'editor' && (
                        <>
                            {lanIp && (
                                <div
                                    className="rooms-network-header"
                                    style={{ marginBottom: '2px' }}
                                >
                                    <span
                                        className="rooms-label"
                                        style={{ margin: 0 }}
                                    >
                                        Target Address:
                                    </span>
                                    <div className="rooms-link-origin-toggle">
                                        <button
                                            type="button"
                                            className={`rooms-origin-btn ${useLanOrigin ? 'active' : ''}`}
                                            onClick={() =>
                                                setUseLanOrigin(true)
                                            }
                                            title="Link with local network IP (accessible by others on Wi-Fi)"
                                        >
                                            Network IP ({lanIp})
                                        </button>
                                        <button
                                            type="button"
                                            className={`rooms-origin-btn ${!useLanOrigin ? 'active' : ''}`}
                                            onClick={() =>
                                                setUseLanOrigin(false)
                                            }
                                            title="Link with localhost (for this machine only)"
                                        >
                                            Localhost
                                        </button>
                                    </div>
                                </div>
                            )}

                            <div className="rooms-label">
                                Edit link{' '}
                                {useLanOrigin && lanIp ? (
                                    <span
                                        style={{
                                            color: '#059669',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                        }}
                                    >
                                        (Wi-Fi shareable)
                                    </span>
                                ) : null}
                                <span className="rooms-code">
                                    {session.editCode}
                                </span>
                            </div>
                            <div className="rooms-row">
                                <input
                                    className="rooms-input mono"
                                    readOnly
                                    value={editLink}
                                    onFocus={(e) => e.target.select()}
                                />
                                <button
                                    type="button"
                                    className="rooms-btn"
                                    onClick={() => copy(editLink, 'Edit link')}
                                >
                                    Copy
                                </button>
                            </div>
                            <div className="rooms-label">
                                View-only link{' '}
                                {useLanOrigin && lanIp ? (
                                    <span
                                        style={{
                                            color: '#059669',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                        }}
                                    >
                                        (Wi-Fi shareable)
                                    </span>
                                ) : null}
                            </div>
                            <div className="rooms-row">
                                <input
                                    className="rooms-input mono"
                                    readOnly
                                    value={viewLink}
                                    onFocus={(e) => e.target.select()}
                                />
                                <button
                                    type="button"
                                    className="rooms-btn"
                                    onClick={() =>
                                        copy(viewLink, 'View-only link')
                                    }
                                >
                                    Copy
                                </button>
                            </div>
                            {session.isOwner && (
                                <>
                                    <div className="rooms-sep" />
                                    <div className="rooms-label">
                                        Owner Controls
                                    </div>
                                    <div className="rooms-row wrap">
                                        <button
                                            type="button"
                                            className="rooms-btn"
                                            disabled={busy}
                                            onClick={() =>
                                                window.confirm(
                                                    'Old edit link and code stop working. Rotate?',
                                                ) && run(() => onRotate('edit'))
                                            }
                                        >
                                            Rotate edit code
                                        </button>
                                        <button
                                            type="button"
                                            className="rooms-btn"
                                            disabled={busy}
                                            onClick={() =>
                                                window.confirm(
                                                    'Old view-only link stops working. Rotate?',
                                                ) && run(() => onRotate('view'))
                                            }
                                        >
                                            Rotate view link
                                        </button>
                                        <button
                                            type="button"
                                            className="rooms-btn danger"
                                            disabled={busy}
                                            onClick={() =>
                                                window.confirm(
                                                    'Delete this room for everyone?',
                                                ) &&
                                                run(async () => {
                                                    await onDelete();
                                                    onClose();
                                                })
                                            }
                                        >
                                            Delete room
                                        </button>
                                    </div>
                                </>
                            )}
                        </>
                    )}

                    {session?.role === 'viewer' && (
                        <p className="rooms-hint">
                            You are viewing this room read-only.
                        </p>
                    )}

                    {error && <p className="rooms-error">{error}</p>}
                </div>

                {session && (
                    <div className="rooms-footer">
                        <button
                            type="button"
                            className="rooms-btn"
                            onClick={() => {
                                onLeave();
                                onClose();
                            }}
                        >
                            Leave room
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};
