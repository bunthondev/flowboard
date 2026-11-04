import type {
    BoardElement,
    Point,
    ConnectorAttachment,
} from '../../types/board';

export interface MovingElementSnapshot {
    x?: number;
    y?: number;
    startPoint?: Point;
    endPoint?: Point;
    branchTargets?: Point[];
    cornerWaypoint?: Point;
    cornerWaypoints?: Point[];
    points?: Point[];
}

export interface MovingElementsStart {
    mouseStart: Point;
    snapshot: Map<string, MovingElementSnapshot>;
}

export interface DragBox {
    start: Point;
    current: Point;
}

export interface ArrowDraft {
    start: Point;
    current: Point;
    startAttachment?: ConnectorAttachment;
    endAttachment?: ConnectorAttachment;
}

export interface BranchDraft {
    start: Point;
    current: Point;
    startAttachment?: ConnectorAttachment;
}

// Connection point under the pointer while drawing or re-attaching a connector end
export interface AnchorHintState {
    attachment: ConnectorAttachment;
    point: Point;
}

export interface ResizingShape {
    id: string;
    handle: 'tl' | 'tr' | 'bl' | 'br';
    startBounds: { x: number; y: number; width: number; height: number };
    startPoint: Point;
}

/** Dragging a corner of a multi-selection: scales every selected element */
export interface ResizingSelection {
    handle: 'tl' | 'tr' | 'bl' | 'br';
    startBox: { minX: number; minY: number; maxX: number; maxY: number };
    startPoint: Point;
    /** The selected (unlocked) elements as they were when the drag started */
    originals: Map<string, BoardElement>;
}

export interface DraggingConnectorHandle {
    id: string;
    handle:
        | 'start'
        | 'end'
        | { type: 'corner'; index: number }
        | { type: 'branch-target'; index: number };
}

export interface ArrowShiftAngle {
    angle: number;
    label: string;
    point: Point;
}
