import type {
    BoardElement,
    TextElement,
    FlowCardElement,
    FontFamily,
    ConnectorAttachment,
    Point,
} from '../types/board';
import { calculateCardDimensions } from './geometry';
import { newId } from './id';

const CLIPBOARD_MAGIC_KEY = 'FLOWBOARD_ELEMENT';

/**
 * Copy a set of elements with fresh ids, moved by (dx, dy). Unlike the paste clones below, arrows stay glued:
 * attachments pointing inside the set are remapped to the copies (outside ones are dropped), and groups get new ids.
 */
export function relocateWithFreshIds(
    elements: BoardElement[],
    dx: number,
    dy: number,
): BoardElement[] {
    const shift = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
    const idMap = new Map(elements.map((el) => [el.id, newId(el.type)]));
    const groupMap = new Map<string, string>();
    const remap = (att: ConnectorAttachment | null | undefined) => {
        const id = att && idMap.get(att.elementId);
        return att && id ? { ...att, elementId: id } : undefined;
    };

    return elements.map((src) => {
        const el = JSON.parse(JSON.stringify(src)) as BoardElement;
        el.id = idMap.get(src.id)!;
        if (el.groupId) {
            if (!groupMap.has(el.groupId))
                groupMap.set(el.groupId, newId('group'));
            el.groupId = groupMap.get(el.groupId);
        }
        if (el.type === 'stroke') {
            el.points = el.points.map(shift);
        } else if (el.type === 'arrow' || el.type === 'branch') {
            el.startPoint = shift(el.startPoint);
            el.endPoint = shift(el.endPoint);
            el.branchTargets = el.branchTargets?.map(shift);
            el.cornerWaypoint = el.cornerWaypoint && shift(el.cornerWaypoint);
            el.cornerWaypoints = el.cornerWaypoints?.map(shift);
            el.startAttachment = remap(el.startAttachment);
            el.endAttachment = remap(el.endAttachment);
            el.branchTargetAttachments = el.branchTargetAttachments?.map(
                (att) => remap(att) ?? null,
            );
            if (el.startId) el.startId = idMap.get(el.startId);
            if (el.endId) el.endId = idMap.get(el.endId);
        } else if ('x' in el) {
            el.x += dx;
            el.y += dy;
        }
        return el;
    });
}

/**
 * Deep clone an element and offset its position so it's clearly visible when pasted
 */
export function cloneElementWithOffset(
    el: BoardElement,
    offset = 35,
): BoardElement {
    const clone = JSON.parse(JSON.stringify(el)) as BoardElement;
    clone.id = newId(el.type);

    if ('x' in clone && 'y' in clone) {
        clone.x += offset;
        clone.y += offset;
    }

    if (clone.type === 'arrow' || clone.type === 'branch') {
        // Copies are free-floating; keeping attachments would snap them back onto the originals
        delete clone.startAttachment;
        delete clone.endAttachment;
        delete clone.branchTargetAttachments;
        clone.startPoint.x += offset;
        clone.startPoint.y += offset;
        clone.endPoint.x += offset;
        clone.endPoint.y += offset;
        if (clone.branchTargets) {
            clone.branchTargets = clone.branchTargets.map((t) => ({
                x: t.x + offset,
                y: t.y + offset,
            }));
        }
    }

    if (clone.type === 'stroke') {
        clone.points = clone.points.map((p) => ({
            x: p.x + offset,
            y: p.y + offset,
        }));
    }

    return clone;
}

/**
 * Deep clone multiple elements together, cleanly remapping group IDs so grouped items
 * stay grouped together in their new clone without colliding with the original group.
 */
export function cloneElementsWithOffset(
    elements: BoardElement[],
    offset = 35,
): BoardElement[] {
    const groupIdMap = new Map<string, string>();
    return elements.map((el) => {
        const clone = cloneElementWithOffset(el, offset);
        if (el.groupId) {
            if (!groupIdMap.has(el.groupId)) {
                groupIdMap.set(
                    el.groupId,
                    `group-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
                );
            }
            clone.groupId = groupIdMap.get(el.groupId);
        }
        return clone;
    });
}

/**
 * Copy one or more elements to both memory and system clipboard
 */
export async function copyElementsToClipboard(
    elements: BoardElement[],
): Promise<void> {
    try {
        const payload = JSON.stringify({
            protocol: CLIPBOARD_MAGIC_KEY,
            data: elements,
        });
        await navigator.clipboard.writeText(payload);
    } catch (e) {
        console.warn(
            'System clipboard write not permitted, using internal clipboard buffer.',
            e,
        );
    }
}

/**
 * Copy element to both memory and system clipboard
 */
export async function copyElementToClipboard(
    element: BoardElement,
): Promise<void> {
    return copyElementsToClipboard([element]);
}

/**
 * Try parsing elements from clipboard text (supports single element, array of elements, or plain text)
 */
export function parsePastedElements(
    text: string,
    currentFont: FontFamily,
    currentColor: string,
): BoardElement[] | null {
    const trimmed = text.trim();
    if (!trimmed) return null;

    try {
        const parsed = JSON.parse(trimmed);
        if (parsed && parsed.protocol === CLIPBOARD_MAGIC_KEY && parsed.data) {
            if (Array.isArray(parsed.data)) {
                return cloneElementsWithOffset(parsed.data);
            }
            return [cloneElementWithOffset(parsed.data)];
        }
        if (Array.isArray(parsed)) {
            return cloneElementsWithOffset(parsed);
        }
        if (
            parsed &&
            typeof parsed.type === 'string' &&
            ('x' in parsed || 'points' in parsed || 'startPoint' in parsed)
        ) {
            return [cloneElementWithOffset(parsed)];
        }
    } catch {
        // Not JSON; fall back to plain text parsing
    }

    const single = parsePastedData(text, currentFont, currentColor);
    return single ? [single] : null;
}

/**
 * Try parsing element from text, or creating a text note / card if plain text
 */
export function parsePastedData(
    text: string,
    currentFont: FontFamily,
    currentColor: string,
): BoardElement | null {
    const trimmed = text.trim();
    if (!trimmed) return null;

    try {
        const parsed = JSON.parse(trimmed);
        if (parsed && parsed.protocol === CLIPBOARD_MAGIC_KEY && parsed.data) {
            return cloneElementWithOffset(parsed.data);
        }
        if (
            parsed &&
            typeof parsed.type === 'string' &&
            ('x' in parsed || 'points' in parsed || 'startPoint' in parsed)
        ) {
            return cloneElementWithOffset(parsed);
        }
    } catch {
        // Not JSON; it's plain text pasted from outside (e.g., notes, browser)
    }

    // Create a new Flow Card or Text note from pasted text
    const lines = trimmed.split('\n').filter((l) => l.trim().length > 0);
    if (lines.length > 1) {
        const cardTitle = lines[0];
        const cardBullets = lines.slice(1);
        const { width, height } = calculateCardDimensions(
            cardTitle,
            cardBullets,
            currentFont,
        );
        const card: FlowCardElement = {
            id: newId('card'),
            type: 'card',
            x: 200,
            y: 200,
            width,
            height,
            title: cardTitle,
            bullets: cardBullets,
            color: currentColor,
            fontFamily: currentFont,
        };
        return card;
    } else {
        const txt: TextElement = {
            id: newId('text'),
            type: 'text',
            x: 220,
            y: 220,
            text: trimmed,
            fontSize: 24,
            color: currentColor,
            fontFamily: currentFont,
        };
        return txt;
    }
}
