import React, { useEffect, useRef, useState } from 'react';
import {
    Download,
    File as FileIcon,
    FileText,
    Loader2,
    Paperclip,
    Upload,
    X,
} from 'lucide-react';
import type { Attachment } from '../../utils/accountData';
import {
    fmtBytes,
    isPreviewableImage,
    loadAttachment,
    MAX_ATTACHMENT_BYTES,
    useAttachmentUrl,
} from '../../utils/attachments';
import { removeAttachment, type AttachKind } from '../../utils/notesStore';

async function download(a: Attachment, onError: (msg: string) => void) {
    try {
        const url = URL.createObjectURL(await loadAttachment(a));
        const link = document.createElement('a');
        link.href = url;
        link.download = a.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
        onError(
            err instanceof Error ? err.message : 'Could not download the file',
        );
    }
}

const Thumb: React.FC<{ a: Attachment }> = ({ a }) => {
    const image = isPreviewableImage(a.type);
    const { url, error } = useAttachmentUrl(image ? a : null);
    if (image && url)
        return (
            <img
                src={url}
                alt=""
                className="ws-att-thumb-img"
                draggable={false}
            />
        );
    if (image && !error) return <Loader2 size={18} className="ws-att-spin" />;
    return a.type.startsWith('text/') || a.type === 'application/pdf' ? (
        <FileText size={22} />
    ) : (
        <FileIcon size={22} />
    );
};

const Lightbox: React.FC<{
    a: Attachment;
    onClose: () => void;
    onError: (msg: string) => void;
}> = ({ a, onClose, onError }) => {
    const { url, error } = useAttachmentUrl(a);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [onClose]);
    return (
        <div
            className="ws-lightbox"
            role="dialog"
            aria-label={a.name}
            onClick={onClose}
        >
            <div
                className="ws-lightbox-bar"
                onClick={(e) => e.stopPropagation()}
            >
                <span className="ws-lightbox-name">{a.name}</span>
                <span className="ws-meta-text">{fmtBytes(a.size)}</span>
                <button
                    type="button"
                    className="ws-icon-btn"
                    title="Download"
                    aria-label="Download"
                    onClick={() => download(a, onError)}
                >
                    <Download size={16} />
                </button>
                <button
                    type="button"
                    className="ws-icon-btn"
                    title="Close"
                    aria-label="Close preview"
                    onClick={onClose}
                >
                    <X size={16} />
                </button>
            </div>
            {url ? (
                <img
                    src={url}
                    alt={a.name}
                    onClick={(e) => e.stopPropagation()}
                />
            ) : (
                <p className="ws-lightbox-msg">{error ?? 'Loading…'}</p>
            )}
        </div>
    );
};

interface AttachmentsProps {
    kind: AttachKind;
    itemId: string;
    attachments: Attachment[];
    /** smaller thumbnails, for under the doc / meeting note editor */
    compact?: boolean;
    busy: boolean;
    onAttach: (files: File[]) => void;
    onToast: (msg: string) => void;
}

const NOUN: Record<AttachKind, string> = {
    tasks: 'task',
    docs: 'doc',
    meetings: 'meeting note',
};

/** Attachment list + "Attach files" button of a task, doc or meeting note */
export const Attachments: React.FC<AttachmentsProps> = ({
    kind,
    itemId,
    attachments,
    compact,
    busy,
    onAttach,
    onToast,
}) => {
    const input = useRef<HTMLInputElement>(null);
    const [preview, setPreview] = useState<Attachment | null>(null);
    const list = attachments;

    return (
        <div className={`ws-field ws-attachments ${compact ? 'compact' : ''}`}>
            <div className="ws-field-label">
                Attachments
                {list.length > 0 && (
                    <span className="ws-field-count">{list.length}</span>
                )}
            </div>

            {list.length > 0 && (
                <ul className="ws-att-grid">
                    {list.map((a) => (
                        <li key={a.id} className="ws-att">
                            <button
                                type="button"
                                className="ws-att-thumb"
                                title={
                                    isPreviewableImage(a.type)
                                        ? `Preview ${a.name}`
                                        : `Download ${a.name}`
                                }
                                onClick={() =>
                                    isPreviewableImage(a.type)
                                        ? setPreview(a)
                                        : download(a, onToast)
                                }
                            >
                                <Thumb a={a} />
                            </button>
                            <span className="ws-att-name" title={a.name}>
                                {a.name}
                            </span>
                            <span className="ws-att-size">
                                {fmtBytes(a.size)}
                            </span>
                            <span className="ws-att-actions">
                                <button
                                    type="button"
                                    className="ws-icon-btn small"
                                    title="Download"
                                    aria-label={`Download ${a.name}`}
                                    onClick={() => download(a, onToast)}
                                >
                                    <Download size={13} />
                                </button>
                                <button
                                    type="button"
                                    className="ws-icon-btn small danger"
                                    title="Remove"
                                    aria-label={`Remove ${a.name}`}
                                    onClick={() => {
                                        if (
                                            window.confirm(
                                                `Remove “${a.name}” from this ${NOUN[kind]}?`,
                                            )
                                        )
                                            removeAttachment(
                                                kind,
                                                itemId,
                                                a.id,
                                            );
                                    }}
                                >
                                    <X size={13} />
                                </button>
                            </span>
                        </li>
                    ))}
                </ul>
            )}

            <button
                type="button"
                className="ws-att-drop"
                onClick={() => input.current?.click()}
                disabled={busy}
            >
                {busy ? (
                    <Loader2 size={15} className="ws-att-spin" />
                ) : (
                    <Upload size={15} />
                )}
                <span>
                    <strong>{busy ? 'Attaching…' : 'Attach files'}</strong>
                    <small>
                        Drop files here or paste an image (Ctrl/⌘ + V) · up to{' '}
                        {MAX_ATTACHMENT_BYTES / 1024 / 1024} MB each
                    </small>
                </span>
            </button>
            <input
                ref={input}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    if (files.length) onAttach(files);
                }}
            />

            {preview && (
                <Lightbox
                    a={preview}
                    onClose={() => setPreview(null)}
                    onError={onToast}
                />
            )}
        </div>
    );
};

/** Card footer badge */
export const AttachmentCount: React.FC<{ n: number }> = ({ n }) =>
    n ? (
        <span
            className="ws-att-count"
            title={`${n} attachment${n === 1 ? '' : 's'}`}
        >
            <Paperclip size={12} /> {n}
        </span>
    ) : null;
