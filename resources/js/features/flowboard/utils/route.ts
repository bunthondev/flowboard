// Navigation between the whiteboard ("/", room links /r/…, /s/…) and the account pages (Docs / Tasks /
// Meeting notes). Each is an Inertia page; room links change the URL client-side without a server round trip.
import { router } from '@inertiajs/react';
import type { WorkspaceSection } from '../components/workspace/sections';

export const SECTION_PATHS: Record<WorkspaceSection, string> = {
    docs: '/docs',
    tasks: '/tasks',
    meetings: '/meetings',
};

export const sectionFromPath = (path: string): WorkspaceSection | null =>
    (Object.entries(SECTION_PATHS).find(
        ([, p]) => path === p || path === `${p}/`,
    )?.[0] as WorkspaceSection | undefined) ?? null;

const RETURN_KEY = 'flowboard_board_path';

/** Visit another page (server round trip, fresh page props) */
export function navigate(path: string) {
    if (path !== location.pathname) router.visit(path);
}

/** Change the board's URL (enter / leave a room) and keep the board mounted */
export function setBoardUrl(url: string, replace = false) {
    if (url === location.pathname) return;
    const visit = { url, preserveState: true, preserveScroll: true };
    if (replace) router.replace(visit);
    else router.push(visit);
}

/** Open an account page from the board, remembering which board URL (e.g. a room) to come back to */
export function openSection(section: WorkspaceSection) {
    if (!sectionFromPath(location.pathname)) {
        try {
            sessionStorage.setItem(
                RETURN_KEY,
                location.pathname + location.search,
            );
        } catch {
            /* storage blocked */
        }
    }
    navigate(SECTION_PATHS[section]);
}

export function backToBoard() {
    let path = '/';
    try {
        path = sessionStorage.getItem(RETURN_KEY) || '/';
    } catch {
        /* storage blocked */
    }
    navigate(path);
}
