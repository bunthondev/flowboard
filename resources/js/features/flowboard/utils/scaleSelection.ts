import type { BoardElement, Point } from '../types/board';
import { getCardDimensions } from './geometry';

export type Corner = 'tl' | 'tr' | 'bl' | 'br';

export interface Box {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

/** Gap between a multi-selection's elements and its outline (the corner handles sit on the outline) */
export const SELECTION_PAD = 8;

/** The selection may not shrink below this size (world units) on its longer side */
const MIN_SIZE = 24;

const round = (n: number) => Math.round(n * 100) / 100;

/** The corner of `box` that stays put while `corner` is dragged */
export function oppositeCorner(box: Box, corner: Corner): Point {
    return {
        x: corner === 'tl' || corner === 'bl' ? box.maxX : box.minX,
        y: corner === 'tl' || corner === 'tr' ? box.maxY : box.minY,
    };
}

/**
 * Uniform scale for dragging `corner` of `box` by (dx, dy) with the opposite corner fixed.
 * Takes the larger of the two axis ratios (so the corner follows whichever way the pointer pulls
 * further), never flips the selection and never shrinks it below MIN_SIZE.
 */
export function cornerScale(
    box: Box,
    corner: Corner,
    dx: number,
    dy: number,
): number {
    const width = box.maxX - box.minX;
    const height = box.maxY - box.minY;
    const signX = corner === 'tr' || corner === 'br' ? 1 : -1;
    const signY = corner === 'bl' || corner === 'br' ? 1 : -1;
    const ratios: number[] = [];
    if (width > 0) ratios.push((width + signX * dx) / width);
    if (height > 0) ratios.push((height + signY * dy) / height);
    if (ratios.length === 0) return 1;
    const min = MIN_SIZE / Math.max(width, height, MIN_SIZE);
    return Math.max(min, ...ratios);
}

/**
 * `el` scaled by `s` around `anchor`: positions and sizes (boxes, step radius, font sizes) scale;
 * line and stroke widths stay as they are. Cards size themselves to their text, so a card keeps its
 * size and its centre moves instead.
 */
export function scaleElement(
    el: BoardElement,
    anchor: Point,
    s: number,
): BoardElement {
    const p = (pt: Point): Point => ({
        x: round(anchor.x + (pt.x - anchor.x) * s),
        y: round(anchor.y + (pt.y - anchor.y) * s),
    });

    switch (el.type) {
        case 'card': {
            const { width, height } = getCardDimensions(el);
            const centre = p({ x: el.x + width / 2, y: el.y + height / 2 });
            return {
                ...el,
                x: round(centre.x - width / 2),
                y: round(centre.y - height / 2),
            };
        }
        case 'shape':
        case 'image':
        case 'artboard': {
            const box = {
                ...p(el),
                width: round(el.width * s),
                height: round(el.height * s),
            };
            if (el.type === 'shape' && el.fontSize !== undefined) {
                return { ...el, ...box, fontSize: round(el.fontSize * s) };
            }
            return { ...el, ...box };
        }
        case 'step':
            return { ...el, ...p(el), radius: round(el.radius * s) };
        case 'text':
            return { ...el, ...p(el), fontSize: round(el.fontSize * s) };
        case 'stroke':
            return { ...el, points: el.points.map(p) };
        case 'arrow':
        case 'branch':
            return {
                ...el,
                startPoint: p(el.startPoint),
                endPoint: p(el.endPoint),
                ...(el.branchTargets && {
                    branchTargets: el.branchTargets.map(p),
                }),
                ...(el.cornerWaypoint && {
                    cornerWaypoint: p(el.cornerWaypoint),
                }),
                ...(el.cornerWaypoints && {
                    cornerWaypoints: el.cornerWaypoints.map(p),
                }),
            };
    }
}
