import type { MoreShapeType } from '../utils/moreShapes.ts';
export type ToolType =
    | 'select'
    | 'pan'
    | 'pen'
    | 'highlighter'
    | 'card'
    | 'shape'
    | 'step'
    | 'arrow'
    | 'branch'
    | 'text'
    | 'flowtext' // text diagram: click, type a flow / mind map / tables / notes / page layout, get it there
    | 'rect'
    | 'circle'
    | 'artboard'
    | 'eraser';

export type FlowShapeType =
    | 'diamond' // Decision (Rhombus)
    | 'rect' // Process (Rectangle)
    | 'rounded-rect' // Alternate Process (Rounded rectangle)
    | 'pill' // Terminal / Start-End (Stadium/Capsule)
    | 'circle' // State / Connector
    | 'parallelogram' // Input / Output (Data)
    | 'cylinder' // Database (Storage)
    | 'document' // Document (Output/Report)
    | 'subprocess' // Predefined Process
    | 'hexagon' // Service / Component
    | 'cloud' // External system / Cloud
    | 'queue' // Message queue / Stream (horizontal cylinder)
    | 'actor' // Person / Actor (stick figure, label below)
    | 'lifeline' // Sequence participant: header box + dashed line down
    | 'trapezoid' // Pyramid tier (narrow top)
    | 'inverted-trapezoid' // Funnel stage (narrow bottom)
    | MoreShapeType // Extra outline shapes (see utils/moreShapes), e.g. 'triangle', 'uml-class'
    | `icon:${string}`; // Infrastructure icon tile (see utils/infraIcons), e.g. 'icon:server'

export type ArrowHead =
    | 'none'
    | 'arrow'
    | 'filled'
    | 'hollow'
    | 'diamond'
    | 'diamond-filled'
    | 'circle'
    | 'dot'
    | 'bar';
export type LinePattern =
    | 'solid'
    | 'dashed'
    | 'dotted'
    | 'dash-dot'
    | 'long-dash';

/** Source of a group made with the text diagram tool (mode: flow, mindmap, tables, notes, layout, mobile) */
export interface TextDiagramSource {
    mode: string;
    text: string;
}

/** Line options the arrow tool applies to new arrows */
export interface LineStyle {
    dashed: boolean;
    arrowheads: boolean;
}

export type CanvasGridType = 'whiteboard' | 'dots' | 'grid' | 'slate';

export interface Point {
    x: number;
    y: number;
}

export interface FreehandStroke {
    id: string;
    groupId?: string;
    groupLabel?: string;
    groupSource?: TextDiagramSource; // the group came from the text diagram tool: its text, for editing it again
    groupBgFill?: string;
    groupColor?: string;
    groupBorderStyle?: 'solid' | 'dashed' | 'none';
    locked?: boolean; // can't be moved, resized, nudged or deleted until unlocked
    type: 'stroke';
    points: Point[];
    color: string;
    width: number;
    isHighlighter?: boolean;
}

// Font catalogue with labels and categories: utils/fonts.ts
export type FontFamily =
    | 'Caveat'
    | 'Patrick Hand'
    | 'Kalam'
    | 'Architects Daughter'
    | 'Plus Jakarta Sans'
    | 'Inter'
    | 'DM Sans'
    | 'Manrope'
    | 'Poppins'
    | 'Nunito'
    | 'Lora'
    | 'Playfair Display'
    | 'Instrument Serif'
    | 'Space Grotesk'
    | 'JetBrains Mono'
    | 'Fasthand'
    | 'Kantumruy Pro'
    | 'Battambang'
    | 'Kdam Thmor Pro'
    | 'Moul';

export interface FlowCardElement {
    id: string;
    groupId?: string;
    groupLabel?: string;
    groupSource?: TextDiagramSource; // the group came from the text diagram tool: its text, for editing it again
    groupBgFill?: string;
    groupColor?: string;
    groupBorderStyle?: 'solid' | 'dashed' | 'none';
    locked?: boolean; // can't be moved, resized, nudged or deleted until unlocked
    type: 'card';
    x: number;
    y: number;
    width: number;
    height: number;
    title: string;
    bullets: string[];
    stepNumber?: number;
    color: string;
    bgFill?: string;
    fontFamily: FontFamily;
    rotation?: number;
}

export interface StepBadgeElement {
    id: string;
    groupId?: string;
    groupLabel?: string;
    groupSource?: TextDiagramSource; // the group came from the text diagram tool: its text, for editing it again
    groupBgFill?: string;
    groupColor?: string;
    groupBorderStyle?: 'solid' | 'dashed' | 'none';
    locked?: boolean; // can't be moved, resized, nudged or deleted until unlocked
    type: 'step';
    x: number;
    y: number;
    radius: number;
    stepNumber: number;
    color: string;
    label?: string;
}

export interface TextElement {
    id: string;
    groupId?: string;
    groupLabel?: string;
    groupSource?: TextDiagramSource; // the group came from the text diagram tool: its text, for editing it again
    groupBgFill?: string;
    groupColor?: string;
    groupBorderStyle?: 'solid' | 'dashed' | 'none';
    locked?: boolean; // can't be moved, resized, nudged or deleted until unlocked
    type: 'text';
    x: number;
    y: number;
    text: string;
    fontSize: number;
    color: string;
    fontFamily: FontFamily;
    isHeading?: boolean;
    isUnderlined?: boolean;
}

export interface ShapeElement {
    id: string;
    groupId?: string;
    groupLabel?: string;
    groupSource?: TextDiagramSource; // the group came from the text diagram tool: its text, for editing it again
    groupBgFill?: string;
    groupColor?: string;
    groupBorderStyle?: 'solid' | 'dashed' | 'none';
    locked?: boolean; // can't be moved, resized, nudged or deleted until unlocked
    type: 'shape';
    shapeType: FlowShapeType;
    x: number;
    y: number;
    width: number;
    height: number;
    color: string;
    fillColor?: string;
    borderStyle?: 'solid' | 'dashed' | 'marker';
    strokeWidth: number;
    label?: string;
    fontFamily?: FontFamily;
    fontSize?: number;
}

export type BranchStyle = 'branch-split' | 'branch-brace' | 'branch-tree';

export type AnchorSide =
    | 'top'
    | 'right'
    | 'bottom'
    | 'left'
    | `line-${number}-${'left' | 'right'}`
    | `header-${'left' | 'right'}`;

// Links a connector end to a side of another element so it follows that element around
export interface ConnectorAttachment {
    elementId: string;
    side: AnchorSide;
    auto?: boolean; // dropped inside the element: side is re-picked to face the other end
}

export interface ConnectorElement {
    id: string;
    groupId?: string;
    groupLabel?: string;
    groupSource?: TextDiagramSource; // the group came from the text diagram tool: its text, for editing it again
    groupBgFill?: string;
    groupColor?: string;
    groupBorderStyle?: 'solid' | 'dashed' | 'none';
    locked?: boolean; // can't be moved, resized, nudged or deleted until unlocked
    type: 'arrow' | 'branch';
    startId?: string;
    endId?: string;
    startPoint: Point;
    endPoint: Point;
    color: string;
    strokeWidth: number;
    style:
        | 'straight'
        | 'curved'
        | 'orthogonal'
        | 'branch-split'
        | 'branch-brace'
        | 'branch-tree';
    branchStyle?: BranchStyle;
    showArrowheads?: boolean; // branches: default off; arrows: default on (false = plain line)
    cornerMode?: 'auto' | 'horizontal-first' | 'vertical-first' | 'stepped';
    cornerCount?: 'auto' | 1 | 2 | 3; // user-selected 1, 2, 3 or auto corners
    cornerWaypoint?: Point; // single corner point (for backwards compatibility)
    cornerWaypoints?: Point[]; // array of draggable corner points
    label?: string;
    fontFamily?: FontFamily;
    fontSize?: number;
    labelBg?: string;
    dashed?: boolean; // arrows: dashed line (e.g. sequence replies)
    linePattern?: LinePattern; // arrows: dotted / dash-dot / long-dash (solid and dashed use `dashed`)
    startHead?: ArrowHead; // arrows: head at the start (default none)
    endHead?: ArrowHead; // arrows: head style at the end (default 'arrow'; `showArrowheads: false` hides it)
    sharpCorners?: boolean; // corner arrows: square turns instead of the default rounded ones
    startLabel?: string; // small text near the start (e.g. multiplicity "1")
    endLabel?: string; // small text near the end (e.g. "*")
    branchTargets?: Point[]; // for 1-to-many branch split (e.g. Warehouse -> [Delivered, Returned])
    startAttachment?: ConnectorAttachment;
    endAttachment?: ConnectorAttachment;
    branchTargetAttachments?: (ConnectorAttachment | null)[]; // parallel to branchTargets
}

export interface ArtboardElement {
    id: string;
    groupId?: string;
    groupLabel?: string;
    groupSource?: TextDiagramSource; // the group came from the text diagram tool: its text, for editing it again
    groupBgFill?: string;
    groupColor?: string;
    groupBorderStyle?: 'solid' | 'dashed' | 'none';
    locked?: boolean; // can't be moved, resized, nudged or deleted until unlocked
    type: 'artboard';
    x: number;
    y: number;
    width: number;
    height: number;
    name: string;
    fill: string;
}

/** A picture placed on the board: PNG / JPEG / WebP / GIF / SVG embedded as a data URL */
export interface ImageElement {
    id: string;
    groupId?: string;
    groupLabel?: string;
    groupSource?: TextDiagramSource; // the group came from the text diagram tool: its text, for editing it again
    groupBgFill?: string;
    groupColor?: string;
    groupBorderStyle?: 'solid' | 'dashed' | 'none';
    locked?: boolean; // can't be moved, resized, nudged or deleted until unlocked
    type: 'image';
    x: number;
    y: number;
    width: number;
    height: number;
    src: string;
    name?: string;
}

export type BoardElement =
    | ArtboardElement
    | ImageElement
    | FreehandStroke
    | FlowCardElement
    | StepBadgeElement
    | TextElement
    | ShapeElement
    | ConnectorElement;

export interface ViewTransform {
    x: number;
    y: number;
    scale: number;
}
