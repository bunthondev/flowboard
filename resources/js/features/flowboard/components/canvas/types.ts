import type { Point, ConnectorAttachment } from '../../types/board';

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
