import type {
    Point,
    BoardElement,
    FlowCardElement,
    StepBadgeElement,
    TextElement,
    ConnectorElement,
    FreehandStroke,
} from '../types/board';
import { getCardDimensions, getTextWidth } from './geometry';

export interface AlignmentGuide {
    type: 'vertical' | 'horizontal';
    position: number; // x for vertical guide, y for horizontal guide
    start: number; // minY or minX
    end: number; // maxY or maxX
    label?: string;
}

export interface ElementBounds {
    id: string;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
}

/**
 * Accurately compute bounding box for any whiteboard element.
 */
export function getElementBounds(el: BoardElement): ElementBounds {
    let minX = 0;
    let minY = 0;
    let maxX = 0;
    let maxY = 0;

    if (el.type === 'card') {
        const { width, height } = getCardDimensions(el as FlowCardElement);
        minX = el.x;
        minY = el.y;
        maxX = el.x + width;
        maxY = el.y + height;
    } else if (
        el.type === 'shape' ||
        el.type === 'image' ||
        el.type === 'artboard'
    ) {
        minX = el.x;
        minY = el.y;
        maxX = el.x + el.width;
        maxY = el.y + el.height;
    } else if (el.type === 'step') {
        const step = el as StepBadgeElement;
        minX = step.x - step.radius;
        minY = step.y - step.radius;
        maxX = step.x + step.radius;
        maxY = step.y + step.radius;
    } else if (el.type === 'text') {
        const text = el as TextElement;
        const textWidth = getTextWidth(text);
        minX = text.x - 4;
        minY = text.y - text.fontSize;
        maxX = text.x + textWidth + 8;
        maxY = text.y + 6;
    } else if (el.type === 'arrow' || el.type === 'branch') {
        const conn = el as ConnectorElement;
        // Branches fan out to their targets, so those count towards the bounds too
        const pts = [
            conn.startPoint,
            conn.endPoint,
            ...(conn.branchTargets ?? []),
        ];
        minX = Math.min(...pts.map((p) => p.x));
        minY = Math.min(...pts.map((p) => p.y));
        maxX = Math.max(...pts.map((p) => p.x));
        maxY = Math.max(...pts.map((p) => p.y));
    } else if (el.type === 'stroke') {
        const stroke = el as FreehandStroke;
        if (stroke.points.length > 0) {
            minX = Math.min(...stroke.points.map((p) => p.x));
            minY = Math.min(...stroke.points.map((p) => p.y));
            maxX = Math.max(...stroke.points.map((p) => p.x));
            maxY = Math.max(...stroke.points.map((p) => p.y));
        }
    }

    const width = Math.max(0, maxX - minX);
    const height = Math.max(0, maxY - minY);
    return {
        id: el.id,
        minX,
        minY,
        maxX,
        maxY,
        width,
        height,
        centerX: minX + width / 2,
        centerY: minY + height / 2,
    };
}

/**
 * Compute combined bounding box for a group of elements.
 */
export function getSelectionBounds(
    elements: BoardElement[],
): ElementBounds | null {
    if (elements.length === 0) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    elements.forEach((el) => {
        const b = getElementBounds(el);
        minX = Math.min(minX, b.minX);
        minY = Math.min(minY, b.minY);
        maxX = Math.max(maxX, b.maxX);
        maxY = Math.max(maxY, b.maxY);
    });

    if (minX === Infinity) return null;
    const width = maxX - minX;
    const height = maxY - minY;
    return {
        id: 'selection',
        minX,
        minY,
        maxX,
        maxY,
        width,
        height,
        centerX: minX + width / 2,
        centerY: minY + height / 2,
    };
}

/**
 * Constrains an arrow or line to standard 45-degree angular steps (0°, 45°, 90°, 135°, 180°, etc.)
 * when Shift is held. Perfect for drawing clean horizontal, vertical, and diagonal arrows.
 */
export function alignArrowWithShift(
    start: Point,
    target: Point,
): { point: Point; angle: number; label: string } {
    const dx = target.x - start.x;
    const dy = target.y - start.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 4) {
        return { point: target, angle: 0, label: '0°' };
    }

    // Raw angle from start to target in degrees (0 to 360)
    const angleRad = Math.atan2(dy, dx);
    const angleDeg = ((angleRad * 180) / Math.PI + 360) % 360;

    // Snap to nearest 45 degree increment
    const snappedDeg = (Math.round(angleDeg / 45) * 45) % 360;

    let alignedPoint: Point;

    if (snappedDeg === 0 || snappedDeg === 180) {
        // Exact Horizontal Line
        alignedPoint = { x: target.x, y: start.y };
    } else if (snappedDeg === 90 || snappedDeg === 270) {
        // Exact Vertical Line
        alignedPoint = { x: start.x, y: target.y };
    } else {
        // 45°, 135°, 225°, 315° Diagonal
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const sx = dx >= 0 ? 1 : -1;
        const sy = dy >= 0 ? 1 : -1;
        alignedPoint = {
            x: start.x + sx * d,
            y: start.y + sy * d,
        };
    }

    return {
        point: alignedPoint,
        angle: snappedDeg,
        label: `${snappedDeg}°`,
    };
}

/**
 * Locks movement delta to single axis (X or Y) when Shift is held.
 */
export function alignMovementWithShift(
    dx: number,
    dy: number,
): { dx: number; dy: number; axis: 'x' | 'y' } {
    if (Math.abs(dx) >= Math.abs(dy)) {
        return { dx, dy: 0, axis: 'x' };
    } else {
        return { dx: 0, dy, axis: 'y' };
    }
}

/**
 * Calculates smart magnetic snapping and alignment guidelines when dragging elements.
 */
export function calculateDragAlignmentAndGuides({
    movingElements,
    otherElements,
    rawDx,
    rawDy,
    isShiftHeld,
    snapThreshold = 8,
}: {
    movingElements: BoardElement[];
    otherElements: BoardElement[];
    rawDx: number;
    rawDy: number;
    isShiftHeld: boolean;
    snapThreshold?: number;
}): {
    dx: number;
    dy: number;
    guides: AlignmentGuide[];
    axisLock: 'x' | 'y' | null;
} {
    // 1. Initial delta (apply Shift axis constraint if active)
    let dx = rawDx;
    let dy = rawDy;
    let axisLock: 'x' | 'y' | null = null;

    if (isShiftHeld) {
        if (Math.abs(rawDx) >= Math.abs(rawDy)) {
            dy = 0;
            axisLock = 'x';
        } else {
            dx = 0;
            axisLock = 'y';
        }
    }

    if (movingElements.length === 0 || otherElements.length === 0) {
        return { dx, dy, guides: [], axisLock };
    }

    // 2. Base bounds of moving elements before translation
    const baseBounds = getSelectionBounds(movingElements);
    if (!baseBounds) return { dx, dy, guides: [], axisLock };

    // Current tentative moving bounds
    const currentBounds = {
        minX: baseBounds.minX + dx,
        maxX: baseBounds.maxX + dx,
        centerX: baseBounds.centerX + dx,
        minY: baseBounds.minY + dy,
        maxY: baseBounds.maxY + dy,
        centerY: baseBounds.centerY + dy,
    };

    const otherBoundsList = otherElements.map((el) => getElementBounds(el));
    const guides: AlignmentGuide[] = [];

    // Check X-axis snapping (only if not locked to Y)
    if (axisLock !== 'y') {
        let closestDiffX = Infinity;
        let snappedDx = dx;
        let bestXGuide: AlignmentGuide | null = null;

        for (const ob of otherBoundsList) {
            // Points on moving element: [minX, centerX, maxX]
            // Points on other element:  [minX, centerX, maxX]
            const movingXPoints = [
                {
                    val: currentBounds.minX,
                    offset: currentBounds.minX - baseBounds.minX,
                },
                {
                    val: currentBounds.centerX,
                    offset: currentBounds.centerX - baseBounds.centerX,
                },
                {
                    val: currentBounds.maxX,
                    offset: currentBounds.maxX - baseBounds.maxX,
                },
            ];
            const otherXPoints = [ob.minX, ob.centerX, ob.maxX];

            for (const mp of movingXPoints) {
                for (const op of otherXPoints) {
                    const diff = op - mp.val;
                    if (
                        Math.abs(diff) < snapThreshold &&
                        Math.abs(diff) < Math.abs(closestDiffX)
                    ) {
                        closestDiffX = diff;
                        snappedDx = dx + diff;
                        const minY = Math.min(currentBounds.minY, ob.minY) - 20;
                        const maxY = Math.max(currentBounds.maxY, ob.maxY) + 20;
                        bestXGuide = {
                            type: 'vertical',
                            position: op,
                            start: minY,
                            end: maxY,
                        };
                    }
                }
            }
        }

        if (bestXGuide) {
            dx = snappedDx;
            guides.push(bestXGuide);
        }
    }

    // Check Y-axis snapping (only if not locked to X)
    if (axisLock !== 'x') {
        let closestDiffY = Infinity;
        let snappedDy = dy;
        let bestYGuide: AlignmentGuide | null = null;

        for (const ob of otherBoundsList) {
            const movingYPoints = [
                {
                    val: currentBounds.minY,
                    offset: currentBounds.minY - baseBounds.minY,
                },
                {
                    val: currentBounds.centerY,
                    offset: currentBounds.centerY - baseBounds.centerY,
                },
                {
                    val: currentBounds.maxY,
                    offset: currentBounds.maxY - baseBounds.maxY,
                },
            ];
            const otherYPoints = [ob.minY, ob.centerY, ob.maxY];

            for (const mp of movingYPoints) {
                for (const op of otherYPoints) {
                    const diff = op - mp.val;
                    if (
                        Math.abs(diff) < snapThreshold &&
                        Math.abs(diff) < Math.abs(closestDiffY)
                    ) {
                        closestDiffY = diff;
                        snappedDy = dy + diff;
                        const minX = Math.min(currentBounds.minX, ob.minX) - 20;
                        const maxX = Math.max(currentBounds.maxX, ob.maxX) + 20;
                        bestYGuide = {
                            type: 'horizontal',
                            position: op,
                            start: minX,
                            end: maxX,
                        };
                    }
                }
            }
        }

        if (bestYGuide) {
            dy = snappedDy;
            guides.push(bestYGuide);
        }
    }

    return { dx, dy, guides, axisLock };
}

export type AlignActionType =
    | 'left'
    | 'center'
    | 'right'
    | 'top'
    | 'middle'
    | 'bottom'
    | 'distribute-h'
    | 'distribute-v';

/**
 * Aligns or distributes selected elements relative to their collective bounding box.
 */
export function alignElements(
    elements: BoardElement[],
    selectedIds: string[],
    action: AlignActionType,
): BoardElement[] {
    if (selectedIds.length < 2) return elements;

    const selectedEls = elements.filter((el) => selectedIds.includes(el.id));
    const selectionBounds = getSelectionBounds(selectedEls);
    if (!selectionBounds) return elements;

    const boundsMap = new Map<string, ElementBounds>();
    selectedEls.forEach((el) => boundsMap.set(el.id, getElementBounds(el)));

    if (action === 'left') {
        const targetX = selectionBounds.minX;
        return elements.map((el) => {
            if (!selectedIds.includes(el.id)) return el;
            const b = boundsMap.get(el.id);
            if (!b) return el;
            const deltaX = targetX - b.minX;
            return translateElement(el, deltaX, 0);
        });
    }

    if (action === 'center') {
        const targetX = selectionBounds.centerX;
        return elements.map((el) => {
            if (!selectedIds.includes(el.id)) return el;
            const b = boundsMap.get(el.id);
            if (!b) return el;
            const deltaX = targetX - b.centerX;
            return translateElement(el, deltaX, 0);
        });
    }

    if (action === 'right') {
        const targetX = selectionBounds.maxX;
        return elements.map((el) => {
            if (!selectedIds.includes(el.id)) return el;
            const b = boundsMap.get(el.id);
            if (!b) return el;
            const deltaX = targetX - b.maxX;
            return translateElement(el, deltaX, 0);
        });
    }

    if (action === 'top') {
        const targetY = selectionBounds.minY;
        return elements.map((el) => {
            if (!selectedIds.includes(el.id)) return el;
            const b = boundsMap.get(el.id);
            if (!b) return el;
            const deltaY = targetY - b.minY;
            return translateElement(el, 0, deltaY);
        });
    }

    if (action === 'middle') {
        const targetY = selectionBounds.centerY;
        return elements.map((el) => {
            if (!selectedIds.includes(el.id)) return el;
            const b = boundsMap.get(el.id);
            if (!b) return el;
            const deltaY = targetY - b.centerY;
            return translateElement(el, 0, deltaY);
        });
    }

    if (action === 'bottom') {
        const targetY = selectionBounds.maxY;
        return elements.map((el) => {
            if (!selectedIds.includes(el.id)) return el;
            const b = boundsMap.get(el.id);
            if (!b) return el;
            const deltaY = targetY - b.maxY;
            return translateElement(el, 0, deltaY);
        });
    }

    if (action === 'distribute-h') {
        if (selectedEls.length < 3) return elements;
        // Sort selected elements by minX
        const sorted = [...selectedEls].sort((a, b) => {
            const bA = boundsMap.get(a.id)!;
            const bB = boundsMap.get(b.id)!;
            return bA.minX - bB.minX;
        });

        const first = boundsMap.get(sorted[0].id)!;
        const last = boundsMap.get(sorted[sorted.length - 1].id)!;
        const totalSpan = last.minX - first.minX;
        const step = totalSpan / (sorted.length - 1);

        const deltaMap = new Map<string, number>();
        sorted.forEach((el, index) => {
            const b = boundsMap.get(el.id)!;
            const desiredX = first.minX + index * step;
            deltaMap.set(el.id, desiredX - b.minX);
        });

        return elements.map((el) => {
            const deltaX = deltaMap.get(el.id);
            if (deltaX === undefined) return el;
            return translateElement(el, deltaX, 0);
        });
    }

    if (action === 'distribute-v') {
        if (selectedEls.length < 3) return elements;
        // Sort selected elements by minY
        const sorted = [...selectedEls].sort((a, b) => {
            const bA = boundsMap.get(a.id)!;
            const bB = boundsMap.get(b.id)!;
            return bA.minY - bB.minY;
        });

        const first = boundsMap.get(sorted[0].id)!;
        const last = boundsMap.get(sorted[sorted.length - 1].id)!;
        const totalSpan = last.minY - first.minY;
        const step = totalSpan / (sorted.length - 1);

        const deltaMap = new Map<string, number>();
        sorted.forEach((el, index) => {
            const b = boundsMap.get(el.id)!;
            const desiredY = first.minY + index * step;
            deltaMap.set(el.id, desiredY - b.minY);
        });

        return elements.map((el) => {
            const deltaY = deltaMap.get(el.id);
            if (deltaY === undefined) return el;
            return translateElement(el, 0, deltaY);
        });
    }

    return elements;
}

/**
 * Helper to translate any element type by delta (dx, dy).
 */
function translateElement(
    el: BoardElement,
    dx: number,
    dy: number,
): BoardElement {
    if (dx === 0 && dy === 0) return el;

    if (
        'x' in el &&
        'y' in el &&
        typeof el.x === 'number' &&
        typeof el.y === 'number'
    ) {
        return {
            ...el,
            x: Math.round(el.x + dx),
            y: Math.round(el.y + dy),
        };
    }

    if (el.type === 'arrow' || el.type === 'branch') {
        const conn = el as ConnectorElement;
        return {
            ...conn,
            startPoint: {
                x: Math.round(conn.startPoint.x + dx),
                y: Math.round(conn.startPoint.y + dy),
            },
            endPoint: {
                x: Math.round(conn.endPoint.x + dx),
                y: Math.round(conn.endPoint.y + dy),
            },
            branchTargets: conn.branchTargets?.map((t) => ({
                x: Math.round(t.x + dx),
                y: Math.round(t.y + dy),
            })),
            cornerWaypoint: conn.cornerWaypoint
                ? {
                      x: Math.round(conn.cornerWaypoint.x + dx),
                      y: Math.round(conn.cornerWaypoint.y + dy),
                  }
                : undefined,
            cornerWaypoints: conn.cornerWaypoints?.map((cp) => ({
                x: Math.round(cp.x + dx),
                y: Math.round(cp.y + dy),
            })),
        };
    }

    if (el.type === 'stroke') {
        const stroke = el as FreehandStroke;
        return {
            ...stroke,
            points: stroke.points.map((p) => ({
                x: Math.round(p.x + dx),
                y: Math.round(p.y + dy),
            })),
        };
    }

    return el;
}
