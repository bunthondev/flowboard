// Attachment bytes for tasks, docs and meeting notes. The item only keeps metadata (see Attachment); the files are kept in IndexedDB so
// they work signed out and don't eat the localStorage quota. Signed in, they're also uploaded to the account
// (PUT /api/files/:id) so other devices can fetch them; the server drops files nothing refers to any more.
import { useEffect, useState } from 'react';
import type { Attachment } from './accountData';
import { newId } from './id';

import { MAX_ATTACHMENT_BYTES } from './attachmentLimits';
import { apiFetch } from './http';

export {
    ATTACHMENT_ID_RE,
    MAX_ATTACHMENT_BYTES,
    MAX_ATTACHMENTS_PER_ITEM,
} from './attachmentLimits';

interface StoredFile {
    id: string;
    blob: Blob;
    /** already on the account */
    uploaded: boolean;
    savedAt: number;
}

const DB_NAME = 'flowboard_files';
const STORE = 'files';
let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
    if (typeof indexedDB === 'undefined')
        return Promise.reject(
            new Error('File storage is not available in this browser'),
        );
    return (dbPromise ??= new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
            req.result.createObjectStore(STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
            dbPromise = null;
            reject(req.error ?? new Error('Could not open file storage'));
        };
    }));
}

async function tx<T>(
    mode: IDBTransactionMode,
    fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
    const d = await db();
    return new Promise((resolve, reject) => {
        const req = fn(d.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () =>
            reject(req.error ?? new Error('File storage error'));
    });
}

const getStored = (id: string) =>
    tx<StoredFile | undefined>('readonly', (s) => s.get(id));
const putStored = (f: StoredFile) => tx('readwrite', (s) => s.put(f));
const allStored = () => tx<StoredFile[]>('readonly', (s) => s.getAll());

/** Pasted screenshots arrive as "image.png": give them a readable, unique-ish name */
export function nameForPasted(file: File): string {
    if (file.name && file.name !== 'image.png' && file.name !== 'image.jpeg')
        return file.name;
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ext = (file.type.split('/')[1] ?? 'png')
        .replace('jpeg', 'jpg')
        .replace(/\W.*$/, '');
    return `Pasted image ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}.${ext}`;
}

/** Store a file on this device and return its metadata (throws with a user-facing message) */
export async function saveAttachment(
    file: File,
    name = file.name,
): Promise<Attachment> {
    if (file.size > MAX_ATTACHMENT_BYTES)
        throw new Error(
            `“${name}” is over ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB`,
        );
    const meta: Attachment = {
        id: newId('att'),
        name: (name || 'file').slice(0, 200),
        type: (file.type || 'application/octet-stream').slice(0, 100),
        size: file.size,
        createdAt: Date.now(),
    };
    await putStored({
        id: meta.id,
        blob: file,
        uploaded: false,
        savedAt: Date.now(),
    });
    return meta;
}

async function upload(
    f: StoredFile,
    meta: Pick<Attachment, 'name' | 'type'>,
): Promise<boolean> {
    const res = await apiFetch(`/api/files/${f.id}`, {
        method: 'PUT',
        headers: {
            'content-type': meta.type || 'application/octet-stream',
            'x-file-name': encodeURIComponent(meta.name),
        },
        body: f.blob,
    });
    if (res.status === 401) return false;
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Upload failed (HTTP ${res.status})`);
    }
    await putStored({ ...f, uploaded: true });
    return true;
}

/**
 * Signed in: upload every attachment this device has that the account doesn't, and forget local files no
 * item refers to any more. `attachments` = every attachment of every task, doc and meeting note.
 */
export async function syncAttachments(
    attachments: Attachment[],
): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    const byId = new Map(attachments.map((a) => [a.id, a]));
    for (const f of await allStored()) {
        const meta = byId.get(f.id);
        if (!meta) {
            // grace period: a file saved a moment ago may not be on its item yet
            if (f.uploaded || Date.now() - (f.savedAt ?? 0) > 60 * 60 * 1000)
                await tx('readwrite', (s) => s.delete(f.id));
            continue;
        }
        if (!f.uploaded && !(await upload(f, meta))) return; // signed out meanwhile
    }
}

/** The file's bytes: from this device, else from the account (and kept here for next time) */
export async function loadAttachment(a: Attachment): Promise<Blob> {
    const local = await getStored(a.id).catch(() => undefined);
    if (local) return local.blob;
    const res = await apiFetch(`/api/files/${a.id}`);
    if (!res.ok)
        throw new Error(
            res.status === 401
                ? 'Sign in to open files from your other devices'
                : 'File not found',
        );
    const blob = new Blob([await res.blob()], { type: a.type });
    await putStored({
        id: a.id,
        blob,
        uploaded: true,
        savedAt: Date.now(),
    }).catch(() => {});
    return blob;
}

/** Forget files on this device (the account copy is dropped by the server on the next sync) */
export function discardAttachments(ids: string[]) {
    if (!ids.length || typeof indexedDB === 'undefined') return;
    void db()
        .then((d) => {
            const store = d.transaction(STORE, 'readwrite').objectStore(STORE);
            ids.forEach((id) => store.delete(id));
        })
        .catch(() => {});
}

export const isPreviewableImage = (type: string) =>
    /^image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)$/.test(type);

/** Object URL for an attachment (null while loading), revoked when no longer used */
export function useAttachmentUrl(a: Attachment | null): {
    url: string | null;
    error: string | null;
} {
    const [state, setState] = useState<{
        url: string | null;
        error: string | null;
    }>({ url: null, error: null });
    const id = a?.id;
    useEffect(() => {
        if (!a) return;
        let url: string | null = null;
        let cancelled = false;
        setState({ url: null, error: null });
        loadAttachment(a).then(
            (blob) => {
                if (cancelled) return;
                url = URL.createObjectURL(blob);
                setState({ url, error: null });
            },
            (err) => {
                if (!cancelled)
                    setState({
                        url: null,
                        error:
                            err instanceof Error
                                ? err.message
                                : 'Could not open file',
                    });
            },
        );
        return () => {
            cancelled = true;
            if (url) URL.revokeObjectURL(url);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);
    return state;
}

export const fmtBytes = (n: number) =>
    n < 1024
        ? `${n} B`
        : n < 1024 * 1024
          ? `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`
          : `${(n / 1024 / 1024).toFixed(1)} MB`;
