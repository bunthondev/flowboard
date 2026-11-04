import type {
    ArtboardElement,
    BoardElement,
    ConnectorAttachment,
    Point,
} from '../types/board';
import { relocateWithFreshIds } from './clipboard';
import { getElementBox } from './geometry';

const ARTBOARD_FILE_PROTOCOL = 'FLOWBOARD_ARTBOARD';

interface ArtboardFile {
    protocol: typeof ARTBOARD_FILE_PROTOCOL;
    version: 1;
    artboard: ArtboardElement;
    elements: BoardElement[];
}

/**
 * Elements that belong to an artboard: anything whose center sits inside its frame
 */
export function getArtboardContents(
    artboard: ArtboardElement,
    elements: BoardElement[],
): BoardElement[] {
    return elements.filter((el) => {
        if (el.id === artboard.id || el.type === 'artboard') return false;
        const box = getElementBox(el);
        if (!box) return false;
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        return (
            cx >= artboard.x &&
            cx <= artboard.x + artboard.width &&
            cy >= artboard.y &&
            cy <= artboard.y + artboard.height
        );
    });
}

/**
 * Download an artboard and its contents as a standalone .json file
 */
export function exportArtboardToJson(
    artboard: ArtboardElement,
    elements: BoardElement[],
    filename: string,
): void {
    const contents = getArtboardContents(artboard, elements);
    const contentIds = new Set(contents.map((el) => el.id));
    const keep = (att: ConnectorAttachment | null | undefined) =>
        att && contentIds.has(att.elementId) ? att : undefined;

    // Drop links to elements left outside the file
    const cleaned = contents.map((el) => {
        if (el.type !== 'arrow' && el.type !== 'branch') return el;
        return {
            ...el,
            startAttachment: keep(el.startAttachment),
            endAttachment: keep(el.endAttachment),
            branchTargetAttachments: el.branchTargetAttachments?.map(
                (att) => keep(att) ?? null,
            ),
        };
    });

    const file: ArtboardFile = {
        protocol: ARTBOARD_FILE_PROTOCOL,
        version: 1,
        artboard,
        elements: cleaned,
    };
    const blob = new Blob([JSON.stringify(file, null, 2)], {
        type: 'application/json',
    });
    const a = document.createElement('a');
    a.download = filename;
    a.href = window.URL.createObjectURL(blob);
    a.click();
}

export function parseArtboardFile(text: string): ArtboardFile | null {
    try {
        const parsed = JSON.parse(text);
        if (
            parsed?.protocol === ARTBOARD_FILE_PROTOCOL &&
            parsed.artboard?.type === 'artboard' &&
            Array.isArray(parsed.elements)
        ) {
            return parsed as ArtboardFile;
        }
    } catch {
        // Not JSON
    }
    return null;
}

/**
 * Copy an imported artboard and its contents with fresh ids, centered on `center`.
 * The artboard is first in the returned list.
 */
export function placeImportedArtboard(
    file: ArtboardFile,
    center: Point,
): BoardElement[] {
    const dx = center.x - (file.artboard.x + file.artboard.width / 2);
    const dy = center.y - (file.artboard.y + file.artboard.height / 2);
    return relocateWithFreshIds([file.artboard, ...file.elements], dx, dy);
}
