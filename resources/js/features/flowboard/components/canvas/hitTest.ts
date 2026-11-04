import type {
    BoardElement,
    FreehandStroke,
    FlowCardElement,
    ConnectorElement,
    ArtboardElement,
    Point,
} from '../../types/board';
import {
    connectorPath,
    getConnectorMidpoint,
    distanceToSegment,
    getCardDimensions,
    getTextWidth,
} from '../../utils/geometry';
import { getGroupContainers, isPointInGroupContainer } from '../../utils/group';

export const ARTBOARD_LABEL_HEIGHT = 22;
export const ARTBOARD_HANDLE_SIZE = 10;

export const getArtboardLabelWidth = (artboard: ArtboardElement) =>
    Math.max(80, artboard.name.length * 8 + 16);

// Erase strokes or items near point
export const eraseAtPoint = (
    elements: BoardElement[],
    pt: Point,
    onElementsChange: (newElements: BoardElement[]) => void,
) => {
    const threshold = 18;
    const remaining = elements.filter((el) => {
        if (el.locked) return true;
        if (el.type === 'stroke') {
            const stroke = el as FreehandStroke;
            for (let i = 0; i < stroke.points.length - 1; i++) {
                if (
                    distanceToSegment(
                        pt,
                        stroke.points[i],
                        stroke.points[i + 1],
                    ) < threshold
                ) {
                    return false;
                }
            }
            return true;
        }
        if (el.type === 'step') {
            const dist = Math.hypot(pt.x - el.x, pt.y - el.y);
            return dist > el.radius + 8;
        }
        if (el.type === 'card') {
            const { width, height } = getCardDimensions(el as FlowCardElement);
            const within =
                pt.x >= el.x &&
                pt.x <= el.x + width &&
                pt.y >= el.y &&
                pt.y <= el.y + height;
            return !within;
        }
        if (el.type === 'shape' || el.type === 'image') {
            const within =
                pt.x >= el.x &&
                pt.x <= el.x + el.width &&
                pt.y >= el.y &&
                pt.y <= el.y + el.height;
            return !within;
        }
        if (el.type === 'arrow' || el.type === 'branch') {
            const conn = el as ConnectorElement;
            if (
                distanceToSegment(pt, conn.startPoint, conn.endPoint) <
                threshold
            ) {
                return false;
            }
        }
        return true;
    });

    if (remaining.length !== elements.length) {
        onElementsChange(remaining);
    }
};

// Hit test
/**
 * Topmost element under `pt`. By default empty space inside a group container counts as its first member
 * (so a click there selects / drags the whole group); pass `groupBackground: false` for only real hits.
 */
export const findElementAtPoint = (
    elements: BoardElement[],
    pt: Point,
    scale: number,
    groupBackground = true,
): BoardElement | null => {
    // Artboard name labels sit above their frame and take priority, like editor chrome
    for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (
            el.type === 'artboard' &&
            pt.x >= el.x &&
            pt.x <= el.x + getArtboardLabelWidth(el) &&
            pt.y >= el.y - ARTBOARD_LABEL_HEIGHT &&
            pt.y <= el.y
        ) {
            return el;
        }
    }

    // Reverse search so topmost element is picked
    for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (el.type === 'card') {
            const { width, height } = getCardDimensions(el as FlowCardElement);
            if (
                pt.x >= el.x &&
                pt.x <= el.x + width &&
                pt.y >= el.y &&
                pt.y <= el.y + height
            ) {
                return el;
            }
        } else if (el.type === 'shape' || el.type === 'image') {
            if (
                pt.x >= el.x &&
                pt.x <= el.x + el.width &&
                pt.y >= el.y &&
                pt.y <= el.y + el.height
            ) {
                return el;
            }
        } else if (el.type === 'step') {
            if (Math.hypot(pt.x - el.x, pt.y - el.y) <= el.radius + 10) {
                return el;
            }
        } else if (el.type === 'text') {
            // Approximate text bounds
            const textLen = getTextWidth(el);
            if (
                pt.x >= el.x - 10 &&
                pt.x <= el.x + textLen + 10 &&
                pt.y >= el.y - el.fontSize &&
                pt.y <= el.y + 10
            ) {
                return el;
            }
        } else if (el.type === 'arrow' || el.type === 'branch') {
            const conn = el as ConnectorElement;
            // Clicking the connection text label (or its "+ Text" placeholder) picks the connector too
            const mid = getConnectorMidpoint(conn);
            const hasLabel = !!(conn.label && conn.label.trim());
            const fSize = conn.fontSize || 13;
            const lines = hasLabel ? conn.label!.trim().split('\n') : [];
            const maxChars =
                lines.length > 0 ? Math.max(...lines.map((l) => l.length)) : 0;
            const pillW = hasLabel
                ? Math.max(34, maxChars * (fSize * 0.65) + 20)
                : 60;
            const pillH = hasLabel
                ? Math.max(22, lines.length * (fSize * 1.35) + 10)
                : 26;
            if (
                Math.abs(pt.x - mid.x) <= pillW / 2 + 5 &&
                Math.abs(pt.y - mid.y) <= pillH / 2 + 5
            ) {
                return el;
            }

            const { waypoints } = connectorPath(conn);
            for (let j = 0; j < waypoints.length - 1; j++) {
                if (
                    distanceToSegment(pt, waypoints[j], waypoints[j + 1]) < 18
                ) {
                    return el;
                }
            }
        } else if (el.type === 'stroke') {
            const stroke = el as FreehandStroke;
            for (let j = 0; j < stroke.points.length - 1; j++) {
                if (
                    distanceToSegment(
                        pt,
                        stroke.points[j],
                        stroke.points[j + 1],
                    ) < 14
                ) {
                    return el;
                }
            }
        }
    }

    // Group container background and header pills
    const groupContainers = groupBackground ? getGroupContainers(elements) : [];
    for (const container of groupContainers) {
        if (isPointInGroupContainer(pt, container)) {
            const member = elements.find(
                (el) => el.id === container.elementIds[0],
            );
            if (member) return member;
        }
    }

    // Artboard borders are picked last, so clicks inside a frame reach its contents
    for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (el.type !== 'artboard') continue;
        const edge = 8 / scale;
        const withinOuter =
            pt.x >= el.x - edge &&
            pt.x <= el.x + el.width + edge &&
            pt.y >= el.y - edge &&
            pt.y <= el.y + el.height + edge;
        const withinInner =
            pt.x > el.x + edge &&
            pt.x < el.x + el.width - edge &&
            pt.y > el.y + edge &&
            pt.y < el.y + el.height - edge;
        if (withinOuter && !withinInner) {
            return el;
        }
    }
    return null;
};
