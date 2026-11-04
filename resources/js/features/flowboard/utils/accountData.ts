// Shared by the browser and server/index.ts: what a signed-in user's localStorage syncs to their account,
// and how two copies (this device vs the account) merge. Pure, no DOM.
import type { Board } from './ops.ts';
import type { BoardElement } from '../types/board.ts';

/** A diagram the user saved as their own template */
export interface SavedTemplate {
    id: string;
    name: string;
    elements: BoardElement[];
    updatedAt: number;
}

/** Docs, tasks and meeting notes are grouped by project (`prj-…`) */
export interface Project {
    id: string;
    name: string;
    createdAt: number;
    updatedAt: number;
}

/** Items saved before projects existed (no projectId) belong to this one */
export const DEFAULT_PROJECT_ID = 'prj-general';

/** A markdown page: a doc (`doc-…`) or a meeting note (`mtg-…`) */
export interface NoteDoc {
    id: string;
    /** Owning project; missing = DEFAULT_PROJECT_ID */
    projectId?: string;
    title: string;
    /** Markdown */
    body: string;
    /** Meeting notes: the meeting day, YYYY-MM-DD */
    date?: string;
    attachments?: Attachment[];
    createdAt: number;
    updatedAt: number;
}

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';
export const TASK_STATUSES: TaskStatus[] = [
    'todo',
    'in_progress',
    'review',
    'done',
];

export interface AcceptanceCriterion {
    id: string;
    text: string;
    done: boolean;
}

/** A file attached to a task, doc or meeting note (`att-…`). The bytes live in IndexedDB and, when signed in, on the server. */
export interface Attachment {
    id: string;
    name: string;
    /** MIME type */
    type: string;
    size: number;
    createdAt: number;
}

export interface TaskItem {
    id: string;
    /** Owning project; missing = DEFAULT_PROJECT_ID */
    projectId?: string;
    title: string;
    /** Markdown remark / description */
    description: string;
    criteria: AcceptanceCriterion[];
    attachments?: Attachment[];
    status: TaskStatus;
    createdAt: number;
    updatedAt: number;
}

export interface AccountData {
    boards: Board[];
    /** board id -> when it was deleted, so a stale copy on another device doesn't bring it back */
    deleted: Record<string, number>;
    prefs: Record<string, unknown> | null;
    prefsUpdatedAt: number;
    /** room id -> owner key, for rooms created on any of the user's devices */
    ownerKeys: Record<string, string>;
    /** "My templates"; deletions share the `deleted` tombstones (template ids never clash with board ids) */
    templates?: SavedTemplate[];
    /** Account menu → Docs / Tasks / Meeting notes; deletions share the `deleted` tombstones (prefixed ids) */
    projects?: Project[];
    docs?: NoteDoc[];
    tasks?: TaskItem[];
    meetings?: NoteDoc[];
}

/** Newest-wins union by id (remote order first), minus items deleted at or after their last edit */
function mergeById<T extends { id: string; updatedAt: number }>(
    remote: T[] = [],
    local: T[] = [],
    deleted: Record<string, number>,
): T[] {
    const localById = new Map(local.map((t) => [t.id, t]));
    const remoteIds = new Set(remote.map((t) => t.id));
    return [
        ...remote.map((r) => {
            const l = localById.get(r.id);
            return l && l.updatedAt > r.updatedAt ? l : r;
        }),
        ...local.filter((t) => !remoteIds.has(t.id)),
    ].filter((t) => !(deleted[t.id] >= t.updatedAt));
}

const MAX_TOMBSTONES = 500;

/**
 * Union of both sides: a board present on both keeps the newer `updatedAt` (tie: remote), a board deleted
 * at or after its last edit is dropped. Remote order first, then boards only this device has, except
 * never-edited ones (updatedAt 0: the starter board of a fresh device).
 */
export function mergeAccountData(
    remote: AccountData | null,
    local: AccountData,
): AccountData {
    if (!remote) return local;

    const deleted: Record<string, number> = { ...remote.deleted };
    for (const [id, t] of Object.entries(local.deleted))
        deleted[id] = Math.max(deleted[id] ?? 0, t);

    const localById = new Map(local.boards.map((b) => [b.id, b]));
    const remoteIds = new Set(remote.boards.map((b) => b.id));
    const candidates = [
        ...remote.boards.map((r) => {
            const l = localById.get(r.id);
            return l && l.updatedAt > r.updatedAt ? l : r;
        }),
        ...local.boards.filter((b) => !remoteIds.has(b.id) && b.updatedAt > 0),
    ];
    const boards = candidates.filter((b) => !(deleted[b.id] >= b.updatedAt));

    const tombstones = Object.entries(deleted)
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_TOMBSTONES);

    const localPrefsWin = local.prefsUpdatedAt > remote.prefsUpdatedAt;
    return {
        // never leave the user with zero boards: if everything was deleted, keep the newest
        boards: boards.length
            ? boards
            : candidates.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 1),
        deleted: Object.fromEntries(tombstones),
        prefs: localPrefsWin ? local.prefs : (remote.prefs ?? local.prefs),
        prefsUpdatedAt: Math.max(local.prefsUpdatedAt, remote.prefsUpdatedAt),
        ownerKeys: { ...remote.ownerKeys, ...local.ownerKeys },
        templates: mergeById(remote.templates, local.templates, deleted),
        projects: mergeById(remote.projects, local.projects, deleted),
        docs: mergeById(remote.docs, local.docs, deleted),
        tasks: mergeById(remote.tasks, local.tasks, deleted),
        meetings: mergeById(remote.meetings, local.meetings, deleted),
    };
}
