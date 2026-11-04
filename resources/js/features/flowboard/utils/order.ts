import type { BoardElement } from '../types/board';

/**
 * Moves selected elements to the very top of the layer stack (front).
 * Artboards always remain at the base (bottom).
 */
export function bringToFront(
    elements: BoardElement[],
    selectedIds: string[],
): BoardElement[] {
    if (selectedIds.length === 0) return elements;

    const artboards = elements.filter((el) => el.type === 'artboard');
    const nonArtboards = elements.filter((el) => el.type !== 'artboard');

    const unselected = nonArtboards.filter(
        (el) => !selectedIds.includes(el.id),
    );
    const selected = nonArtboards.filter((el) => selectedIds.includes(el.id));

    if (selected.length === 0) return elements;

    return [...artboards, ...unselected, ...selected];
}

/**
 * Moves selected elements to the bottom of the content layer stack (back),
 * directly above any artboards.
 */
export function sendToBack(
    elements: BoardElement[],
    selectedIds: string[],
): BoardElement[] {
    if (selectedIds.length === 0) return elements;

    const artboards = elements.filter((el) => el.type === 'artboard');
    const nonArtboards = elements.filter((el) => el.type !== 'artboard');

    const selected = nonArtboards.filter((el) => selectedIds.includes(el.id));
    const unselected = nonArtboards.filter(
        (el) => !selectedIds.includes(el.id),
    );

    if (selected.length === 0) return elements;

    return [...artboards, ...selected, ...unselected];
}

/**
 * Moves selected elements forward by one layer step.
 */
export function bringForward(
    elements: BoardElement[],
    selectedIds: string[],
): BoardElement[] {
    if (selectedIds.length === 0) return elements;

    const artboards = elements.filter((el) => el.type === 'artboard');
    const items = elements.filter((el) => el.type !== 'artboard');

    // Traverse from top to bottom so multiple adjacent selections step forward properly
    for (let i = items.length - 2; i >= 0; i--) {
        if (
            selectedIds.includes(items[i].id) &&
            !selectedIds.includes(items[i + 1].id)
        ) {
            // Swap with the item above
            const temp = items[i];
            items[i] = items[i + 1];
            items[i + 1] = temp;
        }
    }

    return [...artboards, ...items];
}

/**
 * Moves selected elements backward by one layer step.
 */
export function sendBackward(
    elements: BoardElement[],
    selectedIds: string[],
): BoardElement[] {
    if (selectedIds.length === 0) return elements;

    const artboards = elements.filter((el) => el.type === 'artboard');
    const items = elements.filter((el) => el.type !== 'artboard');

    // Traverse from bottom to top so multiple adjacent selections step backward properly
    for (let i = 1; i < items.length; i++) {
        if (
            selectedIds.includes(items[i].id) &&
            !selectedIds.includes(items[i - 1].id)
        ) {
            // Swap with the item below
            const temp = items[i];
            items[i] = items[i - 1];
            items[i - 1] = temp;
        }
    }

    return [...artboards, ...items];
}
