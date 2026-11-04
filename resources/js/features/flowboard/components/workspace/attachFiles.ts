import React, { useEffect, useRef, useState } from 'react';
import type { Attachment } from '../../utils/accountData';
import {
    MAX_ATTACHMENTS_PER_ITEM,
    nameForPasted,
    saveAttachment,
    syncAttachments,
} from '../../utils/attachments';
import {
    addAttachments,
    allAttachments,
    readNotes,
    type AttachKind,
} from '../../utils/notesStore';

/** Files from a drop or paste (ignores dragged text / links) */
export const filesFrom = (dt: DataTransfer | null): File[] =>
    dt ? Array.from(dt.files) : [];

const NOUN: Record<AttachKind, string> = {
    tasks: 'task',
    docs: 'doc',
    meetings: 'meeting note',
};

/**
 * Store files on this device and attach them to the item. `pasted` renames clipboard screenshots.
 * Returns an error message for the toast, or null.
 */
export async function attachFiles(
    kind: AttachKind,
    itemId: string,
    files: File[],
    pasted = false,
): Promise<string | null> {
    const item = (
        readNotes()[kind] as { id: string; attachments?: Attachment[] }[]
    ).find((t) => t.id === itemId);
    if (!item) return null;
    const room = MAX_ATTACHMENTS_PER_ITEM - (item.attachments?.length ?? 0);
    if (room <= 0)
        return `A ${NOUN[kind]} can have up to ${MAX_ATTACHMENTS_PER_ITEM} attachments`;
    const errors: string[] = [];
    const added: Attachment[] = [];
    for (const f of files.slice(0, room)) {
        try {
            added.push(
                await saveAttachment(f, pasted ? nameForPasted(f) : f.name),
            );
        } catch (err) {
            errors.push(
                err instanceof Error
                    ? err.message
                    : `Could not attach “${f.name}”`,
            );
        }
    }
    if (added.length) addAttachments(kind, itemId, added);
    if (files.length > room)
        errors.push(
            `Only ${room} more file${room === 1 ? '' : 's'} fit on this ${NOUN[kind]}`,
        );
    return errors[0] ?? null;
}

const isEditable = (el: EventTarget | null) =>
    el instanceof HTMLElement &&
    (el.isContentEditable ||
        el.tagName === 'TEXTAREA' ||
        (el.tagName === 'INPUT' &&
            (el as HTMLInputElement).type !== 'checkbox'));

const hasFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes('Files');

/**
 * Attach by dropping files on `ref`'s element or pasting an image (e.g. a screenshot) while it's open.
 * Text pasted into a field stays text. Signed in, new files are uploaded right away. `itemId` null = inactive.
 */
export function useAttachTarget(
    ref: React.RefObject<HTMLElement | null>,
    kind: AttachKind,
    itemId: string | null,
    signedIn: boolean,
    onToast: (msg: string) => void,
) {
    const [busy, setBusy] = useState(false);
    const [dragDepth, setDragDepth] = useState(0);

    const attach = async (files: File[], pasted = false) => {
        if (!files.length || !itemId) return;
        setBusy(true);
        const err = await attachFiles(kind, itemId, files, pasted);
        setBusy(false);
        if (err) onToast(err);
        if (signedIn)
            syncAttachments(allAttachments(readNotes())).catch((e) =>
                onToast(e instanceof Error ? e.message : 'Upload failed'),
            );
    };
    const attachRef = useRef(attach);
    const activeRef = useRef(!!itemId);
    useEffect(() => {
        attachRef.current = attach;
        activeRef.current = !!itemId;
    });

    useEffect(() => {
        const onPaste = (e: ClipboardEvent) => {
            const files = filesFrom(e.clipboardData);
            if (!files.length || !activeRef.current) return;
            if (
                !ref.current?.contains(e.target as Node) &&
                e.target !== document.body
            )
                return;
            if (isEditable(e.target) && e.clipboardData?.getData('text/plain'))
                return;
            e.preventDefault();
            void attachRef.current(files, true);
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [ref]);

    const dropHandlers = {
        onDragEnter: (e: React.DragEvent) => {
            if (itemId && hasFiles(e)) {
                e.preventDefault();
                setDragDepth((d) => d + 1);
            }
        },
        onDragLeave: (e: React.DragEvent) => {
            if (hasFiles(e)) setDragDepth((d) => Math.max(0, d - 1));
        },
        onDragOver: (e: React.DragEvent) => {
            if (itemId && hasFiles(e)) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
            }
        },
        onDrop: (e: React.DragEvent) => {
            if (!itemId || !hasFiles(e)) return;
            e.preventDefault();
            e.stopPropagation();
            setDragDepth(0);
            void attach(filesFrom(e.dataTransfer));
        },
    };

    return {
        busy,
        dragOver: dragDepth > 0,
        dropHandlers,
        attach: (files: File[]) => void attach(files),
    };
}
