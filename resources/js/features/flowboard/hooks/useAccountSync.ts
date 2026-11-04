import { useCallback, useEffect, useRef } from 'react';
import { mergeAccountData, type AccountData } from '../utils/accountData';
import { fetchAccountData, putAccountData } from '../utils/authClient';
import {
    NetworkError,
    readOwnerKeys,
    writeOwnerKeys,
} from '../utils/roomClient';
import {
    getPrefsUpdatedAt,
    loadLocalWorkspace,
    PREFS_KEY,
    saveLocalWorkspace,
    setPrefsUpdatedAt,
} from '../utils/workspace';
import { readMyTemplates, writeMyTemplates } from '../utils/myTemplates';
import { NOTE_ID_PREFIXES, readNotes, writeNotes } from '../utils/notesStore';

const PUSH_DELAY = 1500;
const KEEPALIVE_MAX = 60 * 1024; // browsers drop keepalive bodies over 64KB

function readLocal(): AccountData {
    const ws = loadLocalWorkspace(() => []);
    let prefs: Record<string, unknown> | null = null;
    try {
        prefs = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
    } catch {
        /* unreadable: treat as unset */
    }
    const tpl = readMyTemplates();
    const notes = readNotes();
    return {
        boards: ws.boards,
        deleted: { ...ws.deleted, ...tpl.deleted, ...notes.deleted },
        prefs,
        prefsUpdatedAt: getPrefsUpdatedAt(),
        ownerKeys: readOwnerKeys(),
        templates: tpl.templates,
        projects: notes.projects,
        docs: notes.docs,
        tasks: notes.tasks,
        meetings: notes.meetings,
    };
}

function writeLocal(d: AccountData) {
    const { currentBoardId } = loadLocalWorkspace(() => []);
    saveLocalWorkspace({
        boards: d.boards,
        currentBoardId: d.boards.some((b) => b.id === currentBoardId)
            ? currentBoardId
            : d.boards[0].id,
        deleted: d.deleted,
    });
    if (d.prefs) localStorage.setItem(PREFS_KEY, JSON.stringify(d.prefs));
    setPrefsUpdatedAt(d.prefsUpdatedAt);
    writeOwnerKeys(d.ownerKeys);
    const tplDeleted = Object.fromEntries(
        Object.entries(d.deleted).filter(([id]) => id.startsWith('tpl-')),
    );
    const cur = readMyTemplates();
    if (
        JSON.stringify(cur.templates) !== JSON.stringify(d.templates ?? []) ||
        JSON.stringify(cur.deleted) !== JSON.stringify(tplDeleted)
    ) {
        writeMyTemplates({ templates: d.templates ?? [], deleted: tplDeleted });
    }
    const notesNext = {
        projects: d.projects ?? [],
        docs: d.docs ?? [],
        tasks: d.tasks ?? [],
        meetings: d.meetings ?? [],
        deleted: Object.fromEntries(
            Object.entries(d.deleted).filter(([id]) =>
                NOTE_ID_PREFIXES.some((p) => id.startsWith(p)),
            ),
        ),
    };
    if (JSON.stringify(readNotes()) !== JSON.stringify(notesNext))
        writeNotes(notesNext);
}

export interface AccountSyncHandlers {
    /** Write any pending local edits to localStorage now (sync reads from there). */
    flushLocal: () => void;
    /** localStorage was updated from the account: reload it into the editor. */
    onPulled: (data: AccountData) => void;
    onError: (msg: string) => void;
}

/**
 * Keeps the signed-in user's localStorage (boards, prefs, room owner keys) in sync with their account:
 * merge on sign-in and whenever the tab becomes visible, push local changes shortly after they're saved.
 */
export function useAccountSync(
    userId: string | null,
    handlers: AccountSyncHandlers,
) {
    const h = useRef(handlers);
    useEffect(() => {
        h.current = handlers;
    });

    const st = useRef({
        userId: null as string | null,
        ready: false,
        version: 0,
        synced: '',
    });
    const queue = useRef<Promise<void>>(Promise.resolve());
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    // one request at a time, in order
    const run = useCallback((task: () => Promise<void>) => {
        queue.current = queue.current.then(task).catch((err) => {
            if (!(err instanceof NetworkError))
                h.current.onError(
                    `Account sync failed: ${(err as Error).message}`,
                );
        });
    }, []);

    // pull, merge with this device, apply here, and push the result if the account is missing anything
    const sync = useCallback(
        () =>
            run(async () => {
                const uid = st.current.userId;
                for (
                    let attempt = 0;
                    attempt < 3 && uid && st.current.userId === uid;
                    attempt++
                ) {
                    h.current.flushLocal();
                    const remote = await fetchAccountData();
                    if (st.current.userId !== uid) return; // signed out meanwhile
                    const local = readLocal();
                    const merged = mergeAccountData(remote.data, local);
                    const text = JSON.stringify(merged);
                    if (text !== JSON.stringify(local)) {
                        writeLocal(merged);
                        h.current.onPulled(merged);
                    }
                    if (remote.data && text === JSON.stringify(remote.data)) {
                        Object.assign(st.current, {
                            ready: true,
                            version: remote.version,
                            synced: text,
                        });
                        return;
                    }
                    const res = await putAccountData(merged, remote.version);
                    if (res.ok) {
                        Object.assign(st.current, {
                            ready: true,
                            version: res.version,
                            synced: text,
                        });
                        return;
                    }
                    // another device saved in between: merge again with its copy
                }
            }),
        [run],
    );

    const push = useCallback(
        () =>
            run(async () => {
                const s = st.current;
                if (!s.ready || !s.userId) return;
                const local = readLocal();
                const text = JSON.stringify(local);
                if (text === s.synced) return;
                const res = await putAccountData(local, s.version);
                if (res.ok)
                    Object.assign(s, { version: res.version, synced: text });
                else sync();
            }),
        [run, sync],
    );

    const schedulePush = useCallback(() => {
        if (!st.current.userId) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            timer.current = undefined;
            push();
        }, PUSH_DELAY);
    }, [push]);

    useEffect(() => {
        clearTimeout(timer.current);
        st.current = { userId, ready: false, version: 0, synced: '' };
        if (userId) sync();
    }, [userId, sync]);

    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === 'visible' && st.current.ready)
                sync();
        };
        // closing the tab with a push pending: best effort; anything missed is still in localStorage and merges next time
        const onHide = () => {
            const s = st.current;
            if (!timer.current || !s.ready) return;
            clearTimeout(timer.current);
            timer.current = undefined;
            h.current.flushLocal();
            const local = readLocal();
            const text = JSON.stringify(local);
            if (text !== s.synced && text.length < KEEPALIVE_MAX)
                void putAccountData(local, s.version, true).catch(() => {});
        };
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('pagehide', onHide);
        return () => {
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('pagehide', onHide);
        };
    }, [sync]);

    return { schedulePush };
}
