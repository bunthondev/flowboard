// Quick connect: from a selected shape, card or text, add a same-style node next to it (in a direction) with an
// arrow already glued between them. Used by the "+" handles around the selection and by Cmd+Arrow.
import type {
    AnchorSide,
    BoardElement,
    ConnectorElement,
    FlowCardElement,
    LineStyle,
    ShapeElement,
    TextElement,
} from '../types/board';
import {
    calculateCardDimensions,
    getAnchorableBounds,
    getAnchorPoint,
    syncConnectorAttachments,
} from './geometry';
import { newId } from './id';

export type QuickDir = 'up' | 'down' | 'left' | 'right';

const GAP = 90; // between the source and the new node
const STACK_GAP = 40; // between siblings when the spot is taken
const SIDES: Record<QuickDir, [AnchorSide, AnchorSide]> = {
    right: ['right', 'left'],
    left: ['left', 'right'],
    down: ['bottom', 'top'],
    up: ['top', 'bottom'],
};

type Node = ShapeElement | FlowCardElement | TextElement;

export const canQuickConnect = (el: BoardElement | undefined): el is Node =>
    !!el &&
    (el.type === 'shape' || el.type === 'card' || el.type === 'text') &&
    !el.locked;

interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}
const overlaps = (a: Box, b: Box) =>
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;

export function quickConnect(
    elements: BoardElement[],
    sourceId: string,
    dir: QuickDir,
    arrow: {
        style: ConnectorElement['style'];
        strokeWidth: number;
        line: LineStyle;
    },
): { elements: BoardElement[]; nodeId: string } | null {
    const src = elements.find((el) => el.id === sourceId);
    if (!canQuickConnect(src)) return null;
    const from = getAnchorableBounds(src)!;

    // Same kind and look as the source; text starts fresh. Stays in the source's group, never locked.
    let node: Node;
    let size: { width: number; height: number };
    // offset from the node's x/y to the top-left of its box (text is placed by its baseline)
    let offset = { x: 0, y: 0 };
    if (src.type === 'shape') {
        node = { ...src, id: newId('shape'), label: '', locked: undefined };
        size = { width: src.width, height: src.height };
    } else if (src.type === 'card') {
        node = {
            ...src,
            id: newId('card'),
            title: 'New step',
            bullets: [],
            stepNumber: undefined,
            locked: undefined,
        };
        size = calculateCardDimensions(
            node.title,
            node.bullets,
            node.fontFamily,
        );
    } else {
        // an empty text would be invisible: start with a placeholder to type over
        node = {
            ...src,
            id: newId('text'),
            text: 'New text',
            x: 0,
            y: 0,
            locked: undefined,
        };
        const b = getAnchorableBounds(node)!;
        size = { width: b.width, height: b.height };
        offset = { x: b.x, y: b.y };
    }

    const cx = from.x + from.width / 2;
    const cy = from.y + from.height / 2;
    const box: Box = {
        x:
            dir === 'right'
                ? from.x + from.width + GAP
                : dir === 'left'
                  ? from.x - GAP - size.width
                  : cx - size.width / 2,
        y:
            dir === 'down'
                ? from.y + from.height + GAP
                : dir === 'up'
                  ? from.y - GAP - size.height
                  : cy - size.height / 2,
        ...size,
    };

    // Spot taken (e.g. a second Cmd+Right from the same node): stack sideways like a branch
    const others = elements
        .filter((el) => el.type !== 'artboard')
        .map(getAnchorableBounds)
        .filter((b): b is Box => !!b);
    for (let i = 0; i < 20 && others.some((o) => overlaps(box, o)); i++) {
        if (dir === 'left' || dir === 'right') box.y += size.height + STACK_GAP;
        else box.x += size.width + STACK_GAP;
    }
    node.x = Math.round(box.x - offset.x);
    node.y = Math.round(box.y - offset.y);

    const [fromSide, toSide] = SIDES[dir];
    const link: ConnectorElement = {
        id: newId('arrow'),
        type: 'arrow',
        startPoint: getAnchorPoint(src, fromSide)!,
        endPoint: getAnchorPoint(node, toSide)!,
        color: src.color,
        strokeWidth: arrow.strokeWidth,
        style: arrow.style,
        cornerMode: 'auto',
        startAttachment: { elementId: src.id, side: fromSide, auto: true },
        endAttachment: { elementId: node.id, side: toSide, auto: true },
        ...(arrow.line.dashed ? { dashed: true } : {}),
        ...(arrow.line.arrowheads ? {} : { showArrowheads: false }),
    };

    return {
        elements: syncConnectorAttachments([...elements, node, link]),
        nodeId: node.id,
    };
}
