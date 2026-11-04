// Account menu → Docs / Tasks / Meeting notes. Kept in localStorage (synced to the account with the boards,
// see useAccountSync) and read by the workspace panel through useNotes.
import { useSyncExternalStore } from 'react';
import {
    DEFAULT_PROJECT_ID,
    type NoteDoc,
    type Project,
    type Attachment,
    type TaskItem,
    type TaskStatus,
} from './accountData';
import { newId } from './id';
import { discardAttachments } from './attachments';

export const NOTES_KEY = 'flowboard_notes_v1';
export const MAX_NOTES = 500; // per kind
export const MAX_NOTE_BODY = 200_000;

/** Id prefixes: tombstones for these live in the account's shared `deleted` map */
export const NOTE_ID_PREFIXES = ['prj-', 'doc-', 'task-', 'mtg-'];
export const MAX_PROJECTS = 200;

export interface NotesState {
    projects: Project[];
    docs: NoteDoc[];
    tasks: TaskItem[];
    meetings: NoteDoc[];
    /** id -> when it was deleted */
    deleted: Record<string, number>;
}

const EMPTY: NotesState = {
    projects: [],
    docs: [],
    tasks: [],
    meetings: [],
    deleted: {},
};
let cacheRaw: string | null = null;
let cache: NotesState = EMPTY;
const listeners = new Set<() => void>();

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? v : []);

export function readNotes(): NotesState {
    let raw: string | null = null;
    try {
        raw = localStorage.getItem(NOTES_KEY);
    } catch {
        /* storage blocked */
    }
    if (raw === cacheRaw) return cache;
    cacheRaw = raw;
    try {
        const p = raw ? JSON.parse(raw) : null;
        cache = {
            projects: arr(p?.projects),
            docs: arr(p?.docs),
            tasks: arr(p?.tasks),
            meetings: arr(p?.meetings),
            deleted:
                p?.deleted && typeof p.deleted === 'object' ? p.deleted : {},
        };
    } catch {
        cache = EMPTY;
    }
    return cache;
}

/** Replace the stored notes (also used by account sync after a pull) and tell the panel */
export function writeNotes(next: NotesState) {
    try {
        localStorage.setItem(NOTES_KEY, JSON.stringify(next));
    } catch {
        /* quota / blocked */
    }
    listeners.forEach((fn) => fn());
}

export function subscribeNotes(fn: () => void) {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
}

export const useNotes = (): NotesState =>
    useSyncExternalStore(subscribeNotes, readNotes, readNotes);

const update = (fn: (s: NotesState) => NotesState) =>
    writeNotes(fn(readNotes()));

// ---- projects ----

const GENERAL: Project = {
    id: DEFAULT_PROJECT_ID,
    name: 'General',
    createdAt: 0,
    updatedAt: 0,
};

/** The projects to show: never empty (falls back to "General", which also holds items saved before projects) */
export const projectList = (s: NotesState): Project[] =>
    s.projects.length ? s.projects : [GENERAL];

/** Which listed project an item belongs to; items of a project that no longer exists show in the first one */
export function projectOf(
    item: { projectId?: string },
    projects: Project[],
): string {
    const id = item.projectId ?? DEFAULT_PROJECT_ID;
    return projects.some((p) => p.id === id) ? id : projects[0].id;
}

/** Selected project, remembered per device (not synced) */
const CURRENT_KEY = 'flowboard_current_project';
const currentListeners = new Set<() => void>();
const readCurrentRaw = () => {
    try {
        return localStorage.getItem(CURRENT_KEY);
    } catch {
        return null;
    }
};
export function setCurrentProject(id: string) {
    try {
        localStorage.setItem(CURRENT_KEY, id);
    } catch {
        /* storage blocked */
    }
    currentListeners.forEach((fn) => fn());
}
const subscribeCurrent = (fn: () => void) => {
    currentListeners.add(fn);
    return () => {
        currentListeners.delete(fn);
    };
};

/** The selected project, falling back to the first one if it's gone */
export function useCurrentProject(): Project {
    const projects = projectList(useNotes());
    const id = useSyncExternalStore(
        subscribeCurrent,
        readCurrentRaw,
        readCurrentRaw,
    );
    return projects.find((p) => p.id === id) ?? projects[0];
}

export function createProject(name: string): Project | null {
    const s = readNotes();
    if (s.projects.length >= MAX_PROJECTS) return null;
    const now = Date.now();
    const project: Project = {
        id: newId('prj'),
        name: name.trim().slice(0, 80) || 'Untitled project',
        createdAt: now,
        updatedAt: now,
    };
    // the implicit "General" becomes a real entry so it stays next to the new one
    writeNotes({ ...s, projects: [...projectList(s), project] });
    return project;
}

export function renameProject(id: string, name: string) {
    update((s) => ({
        ...s,
        projects: projectList(s).map((p) =>
            p.id === id
                ? { ...p, name: name.slice(0, 80), updatedAt: Date.now() }
                : p,
        ),
    }));
}

/** Delete a project with all its docs, tasks and meeting notes. The last project can't be deleted. */
export function deleteProject(id: string) {
    update((s) => {
        const projects = projectList(s);
        if (projects.length <= 1) return s;
        const now = Date.now();
        const deleted = { ...s.deleted, [id]: now };
        const keep = <T extends { id: string; projectId?: string }>(
            items: T[],
        ) =>
            items.filter((item) => {
                if (projectOf(item, projects) !== id) return true;
                deleted[item.id] = now;
                return false;
            });
        const next = {
            projects: projects.filter((p) => p.id !== id),
            docs: keep(s.docs),
            tasks: keep(s.tasks),
            meetings: keep(s.meetings),
            deleted,
        };
        const left = new Set(allAttachments(next).map((a) => a.id));
        discardAttachments(
            allAttachments(s)
                .map((a) => a.id)
                .filter((a) => !left.has(a)),
        );
        return next;
    });
}

// ---- docs & meeting notes ----

export type NoteKind = 'docs' | 'meetings';

export const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "just now", "5 min ago", "3 h ago", or a date */
export const fmtEdited = (t: number) => {
    const diff = Date.now() - t;
    if (diff < 60_000) return 'just now';
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h ago`;
    return new Date(t).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

export function createNote(
    kind: NoteKind,
    projectId: string,
    title: string,
    body: string,
): NoteDoc | null {
    const s = readNotes();
    if (s[kind].length >= MAX_NOTES) return null;
    const now = Date.now();
    const note: NoteDoc = {
        id: newId(kind === 'docs' ? 'doc' : 'mtg'),
        projectId,
        title: title.trim().slice(0, 120) || 'Untitled',
        body: body.slice(0, MAX_NOTE_BODY),
        ...(kind === 'meetings' ? { date: todayIso() } : {}),
        createdAt: now,
        updatedAt: now,
    };
    writeNotes({ ...s, [kind]: [note, ...s[kind]] });
    return note;
}

export function updateNote(
    kind: NoteKind,
    id: string,
    patch: Partial<Pick<NoteDoc, 'title' | 'body' | 'date'>>,
) {
    update((s) => ({
        ...s,
        [kind]: s[kind].map((n) =>
            n.id === id
                ? {
                      ...n,
                      ...patch,
                      ...(patch.title !== undefined
                          ? { title: patch.title.slice(0, 120) }
                          : {}),
                      ...(patch.body !== undefined
                          ? { body: patch.body.slice(0, MAX_NOTE_BODY) }
                          : {}),
                      updatedAt: Date.now(),
                  }
                : n,
        ),
    }));
}

export function deleteNote(kind: NoteKind, id: string) {
    discardAttachments(
        (readNotes()[kind].find((n) => n.id === id)?.attachments ?? []).map(
            (a) => a.id,
        ),
    );
    update((s) => ({
        ...s,
        [kind]: s[kind].filter((n) => n.id !== id),
        deleted: { ...s.deleted, [id]: Date.now() },
    }));
}

// ---- tasks ----

export const STATUS_LABELS: Record<TaskStatus, string> = {
    todo: 'To do',
    in_progress: 'In progress',
    review: 'In review',
    done: 'Done',
};

export function createTask(
    projectId: string,
    title: string,
    status: TaskStatus = 'todo',
): TaskItem | null {
    const s = readNotes();
    if (s.tasks.length >= MAX_NOTES) return null;
    const now = Date.now();
    const task: TaskItem = {
        id: newId('task'),
        projectId,
        title: title.trim().slice(0, 200) || 'Untitled task',
        description: '',
        criteria: [],
        status,
        createdAt: now,
        updatedAt: now,
    };
    writeNotes({ ...s, tasks: [task, ...s.tasks] });
    return task;
}

export function updateTask(
    id: string,
    patch: Partial<
        Pick<TaskItem, 'title' | 'description' | 'criteria' | 'status'>
    >,
) {
    update((s) => ({
        ...s,
        tasks: s.tasks.map((t) =>
            t.id === id ? { ...t, ...patch, updatedAt: Date.now() } : t,
        ),
    }));
}

export function deleteTask(id: string) {
    discardAttachments(
        (readNotes().tasks.find((t) => t.id === id)?.attachments ?? []).map(
            (a) => a.id,
        ),
    );
    update((s) => ({
        ...s,
        tasks: s.tasks.filter((t) => t.id !== id),
        deleted: { ...s.deleted, [id]: Date.now() },
    }));
}

/** Anything that can carry attachments */
export type AttachKind = 'docs' | 'tasks' | 'meetings';

export function addAttachments(
    kind: AttachKind,
    itemId: string,
    added: Attachment[],
) {
    update((s) => ({
        ...s,
        [kind]: (s[kind] as (NoteDoc | TaskItem)[]).map((t) =>
            t.id === itemId
                ? {
                      ...t,
                      attachments: [...(t.attachments ?? []), ...added],
                      updatedAt: Date.now(),
                  }
                : t,
        ),
    }));
}

export function removeAttachment(
    kind: AttachKind,
    itemId: string,
    attachmentId: string,
) {
    discardAttachments([attachmentId]);
    update((s) => ({
        ...s,
        [kind]: (s[kind] as (NoteDoc | TaskItem)[]).map((t) =>
            t.id === itemId
                ? {
                      ...t,
                      attachments: (t.attachments ?? []).filter(
                          (a) => a.id !== attachmentId,
                      ),
                      updatedAt: Date.now(),
                  }
                : t,
        ),
    }));
}

/** Every attachment of every task, doc and meeting note (for upload / clean-up) */
export const allAttachments = (s: Pick<NotesState, AttachKind>): Attachment[] =>
    [...s.docs, ...s.tasks, ...s.meetings].flatMap((t) => t.attachments ?? []);

/** Move a task to `status`, placed before `beforeId` (or at the end of that column) */
export function moveTask(
    id: string,
    status: TaskStatus,
    beforeId: string | null,
) {
    update((s) => {
        const task = s.tasks.find((t) => t.id === id);
        if (!task) return s;
        const moved =
            task.status === status
                ? task
                : { ...task, status, updatedAt: Date.now() };
        const rest = s.tasks.filter((t) => t.id !== id);
        let at = beforeId ? rest.findIndex((t) => t.id === beforeId) : -1;
        if (at < 0) {
            // after the last task of that column
            const lastInCol = rest.map((t) => t.status).lastIndexOf(status);
            at = lastInCol + 1;
        }
        rest.splice(at, 0, moved);
        return { ...s, tasks: rest };
    });
}
