import type { BoardElement } from '../types/board';
import { newId } from './id';
import type { Board } from './ops';

export interface LocalWorkspace {
    boards: Board[];
    currentBoardId: string;
    /** board id -> deletion time, synced so other devices drop the board too */
    deleted?: Record<string, number>;
}

const WORKSPACE_KEY = 'flowboard_workspace_v1';
export const PREFS_KEY = 'flowboard_prefs_v1';
const PREFS_UPDATED_KEY = 'flowboard_prefs_updated_v1';

/** When the editor prefs last changed on this device (0 = never), so the newer side wins on sync. */
export const getPrefsUpdatedAt = (): number =>
    Number(localStorage.getItem(PREFS_UPDATED_KEY)) || 0;
export const setPrefsUpdatedAt = (t: number) =>
    localStorage.setItem(PREFS_UPDATED_KEY, String(t));

export const makeBoard = (
    name: string,
    elements: BoardElement[] = [],
): Board => ({
    id: newId('board'),
    name,
    elements,
    updatedAt: Date.now(),
});

export const nextBoardName = (boards: Board[]): string => {
    let n = boards.length + 1;
    while (boards.some((b) => b.name === `Board ${n}`)) n++;
    return `Board ${n}`;
};

/** Saved workspace, or a one-board workspace seeded with `seed`. */
export function loadLocalWorkspace(seed: () => BoardElement[]): LocalWorkspace {
    try {
        const parsed = JSON.parse(
            localStorage.getItem(WORKSPACE_KEY) ?? 'null',
        );
        if (
            parsed &&
            Array.isArray(parsed.boards) &&
            parsed.boards.length > 0
        ) {
            const current = parsed.boards.some(
                (b: Board) => b.id === parsed.currentBoardId,
            )
                ? parsed.currentBoardId
                : parsed.boards[0].id;
            return {
                boards: parsed.boards,
                currentBoardId: current,
                deleted: parsed.deleted ?? {},
            };
        }
    } catch (err) {
        console.warn('Could not restore workspace from localStorage', err);
    }
    // updatedAt 0 marks it never edited, so signing in on a new device doesn't add it to the account
    const board = { ...makeBoard('Board 1', seed()), updatedAt: 0 };
    return { boards: [board], currentBoardId: board.id };
}

/** False when the browser refused (usually its ~5 MB storage quota, e.g. with many large images). */
export function saveLocalWorkspace(ws: LocalWorkspace): boolean {
    try {
        localStorage.setItem(WORKSPACE_KEY, JSON.stringify(ws));
        return true;
    } catch (err) {
        console.warn('Failed to save workspace to localStorage', err);
        return false;
    }
}
