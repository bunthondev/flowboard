// Shared by the browser and server/index.ts: board/op types plus pure diff/apply helpers (no DOM).
import type { BoardElement } from '../types/board.ts';

export interface Board {
    id: string;
    name: string;
    elements: BoardElement[];
    updatedAt: number;
}

export type Op =
    | { t: 'upsert'; boardId: string; elements: BoardElement[] }
    | { t: 'delete'; boardId: string; ids: string[] }
    | { t: 'order'; boardId: string; ids: string[] }
    | { t: 'board.create'; board: Board }
    | { t: 'board.rename'; boardId: string; name: string }
    | { t: 'board.delete'; boardId: string };

export type ElementOp = Extract<
    Op,
    { boardId: string; t: 'upsert' | 'delete' | 'order' }
>;

export const isElementOp = (op: Op): op is ElementOp =>
    op.t === 'upsert' || op.t === 'delete' || op.t === 'order';

/** Apply one element-level op to an elements array (last writer wins per element). */
export function applyElementOp(
    elements: BoardElement[],
    op: ElementOp,
): BoardElement[] {
    if (op.t === 'upsert') {
        const incoming = new Map(op.elements.map((el) => [el.id, el])); // duplicate ids: last one wins
        const seen = new Set<string>();
        const next = elements.map((el) => {
            const inc = incoming.get(el.id);
            if (inc) seen.add(el.id);
            return inc ?? el;
        });
        for (const [id, el] of incoming) if (!seen.has(id)) next.push(el);
        return next;
    }
    if (op.t === 'delete') {
        const drop = new Set(op.ids);
        return elements.filter((el) => !drop.has(el.id));
    }
    // order: listed ids first in that order, anything unlisted keeps its relative order at the end
    const byId = new Map(elements.map((el) => [el.id, el]));
    const listed = new Set<string>();
    const next: BoardElement[] = [];
    for (const id of op.ids) {
        const el = byId.get(id);
        if (el && !listed.has(id)) {
            listed.add(id);
            next.push(el);
        }
    }
    for (const el of elements) if (!listed.has(el.id)) next.push(el);
    return next;
}

/** Apply any op to a list of boards. Returns the same array when nothing changed. */
export function applyOp(boards: Board[], op: Op): Board[] {
    const now = Date.now();
    if (op.t === 'board.create') {
        return boards.some((b) => b.id === op.board.id)
            ? boards
            : [...boards, op.board];
    }
    if (op.t === 'board.delete') {
        return boards.length > 1
            ? boards.filter((b) => b.id !== op.boardId)
            : boards;
    }
    if (op.t === 'board.rename') {
        return boards.map((b) =>
            b.id === op.boardId ? { ...b, name: op.name, updatedAt: now } : b,
        );
    }
    return boards.map((b) =>
        b.id === op.boardId
            ? { ...b, elements: applyElementOp(b.elements, op), updatedAt: now }
            : b,
    );
}

/** Ops that turn `prev` into `next` (upserts, deletes, and z-order only when it would differ). */
export function diffElements(
    boardId: string,
    prev: BoardElement[],
    next: BoardElement[],
): ElementOp[] {
    const prevById = new Map(prev.map((el) => [el.id, el]));
    const nextIds = new Set(next.map((el) => el.id));

    const changed = next.filter((el) => {
        const old = prevById.get(el.id);
        return (
            !old || (old !== el && JSON.stringify(old) !== JSON.stringify(el))
        );
    });
    const removed = prev.filter((el) => !nextIds.has(el.id)).map((el) => el.id);

    // order the server would end up with after applying upserts/deletes: survivors, then new ones appended
    const expected = prev.filter((el) => nextIds.has(el.id)).map((el) => el.id);
    for (const el of next) if (!prevById.has(el.id)) expected.push(el.id);
    const wanted = next.map((el) => el.id);
    const orderChanged =
        expected.length !== wanted.length ||
        expected.some((id, i) => id !== wanted[i]);

    const ops: ElementOp[] = [];
    if (changed.length) ops.push({ t: 'upsert', boardId, elements: changed });
    if (removed.length) ops.push({ t: 'delete', boardId, ids: removed });
    if (orderChanged) ops.push({ t: 'order', boardId, ids: wanted });
    return ops;
}

/** Apply a list of element ops in order. */
export const applyElementOps = (
    elements: BoardElement[],
    ops: ElementOp[],
): BoardElement[] => ops.reduce(applyElementOp, elements);

/**
 * Re-apply local unsent work on top of a fresh server copy of a board:
 * what changed between `synced` (last known server state) and `local` is replayed onto `server`.
 */
export function rebasePending(
    boardId: string,
    server: BoardElement[],
    synced: BoardElement[],
    local: BoardElement[],
): BoardElement[] {
    return applyElementOps(server, diffElements(boardId, synced, local));
}

/** Patch a remote op into an undo snapshot: only touches elements it already has, never inserts. */
export function patchExisting(
    snapshot: BoardElement[],
    op: ElementOp,
): BoardElement[] {
    if (op.t === 'upsert') {
        const incoming = new Map(op.elements.map((el) => [el.id, el]));
        return snapshot.map((el) => incoming.get(el.id) ?? el);
    }
    return applyElementOp(snapshot, op); // delete removes, order only reorders existing ids
}

export const MAX_BOARDS = 50;
export const MAX_HISTORY = 100;

/** Append a snapshot after `index`, dropping redo entries and the oldest ones beyond MAX_HISTORY. */
export function pushHistory(
    history: BoardElement[][],
    index: number,
    next: BoardElement[],
) {
    const all = [...history.slice(0, index + 1), next];
    const dropped = Math.max(0, all.length - MAX_HISTORY);
    return { history: all.slice(dropped), index: all.length - dropped - 1 };
}

// ---- validation (server side; renderers dereference these fields) ----
export const MAX_ID_LEN = 100;
const ELEMENT_TYPES = new Set([
    'artboard',
    'stroke',
    'card',
    'step',
    'text',
    'shape',
    'image',
    'arrow',
    'branch',
]);
/** Embedded image data URL cap (client compresses to ~1 MB; a little headroom here) */
export const MAX_IMAGE_SRC = 1_500_000;
/** Only embedded images of these types are allowed (never remote or javascript: URLs) */
export const IMAGE_SRC_RE = /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/;
const isNum = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v);
const isPoint = (v: unknown): boolean => {
    const p = v as { x?: unknown; y?: unknown } | null;
    return !!p && typeof p === 'object' && isNum(p.x) && isNum(p.y);
};
const isPoints = (v: unknown) => Array.isArray(v) && v.every(isPoint);

export function isValidElement(el: unknown): el is BoardElement {
    const e = el as Record<string, unknown> | null;
    if (!e || typeof e !== 'object') return false;
    if (typeof e.id !== 'string' || !e.id || e.id.length > MAX_ID_LEN)
        return false;
    if (typeof e.type !== 'string' || !ELEMENT_TYPES.has(e.type)) return false;
    switch (e.type) {
        case 'artboard':
        case 'card':
        case 'shape':
            return (
                isNum(e.x) && isNum(e.y) && isNum(e.width) && isNum(e.height)
            );
        case 'image':
            return (
                isNum(e.x) &&
                isNum(e.y) &&
                isNum(e.width) &&
                isNum(e.height) &&
                typeof e.src === 'string' &&
                e.src.length <= MAX_IMAGE_SRC &&
                IMAGE_SRC_RE.test(e.src)
            );
        case 'step':
            return isNum(e.x) && isNum(e.y) && isNum(e.radius);
        case 'text':
            return isNum(e.x) && isNum(e.y);
        case 'stroke':
            return isPoints(e.points);
        default: // arrow, branch
            return (
                isPoint(e.startPoint) &&
                isPoint(e.endPoint) &&
                (e.branchTargets === undefined || isPoints(e.branchTargets)) &&
                (e.cornerWaypoints === undefined ||
                    isPoints(e.cornerWaypoints)) &&
                (e.cornerWaypoint === undefined || isPoint(e.cornerWaypoint))
            );
    }
}

/** Valid elements only, duplicate ids dropped (first wins). */
export function cleanElements(list: unknown): BoardElement[] {
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    const out: BoardElement[] = [];
    for (const el of list) {
        if (!isValidElement(el) || seen.has(el.id)) continue;
        seen.add(el.id);
        out.push(el);
    }
    return out;
}
