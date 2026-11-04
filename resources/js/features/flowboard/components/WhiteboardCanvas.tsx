import React, {
    useRef,
    useState,
    useCallback,
    useMemo,
    useEffect,
} from 'react';
import type {
    BoardElement,
    ToolType,
    ViewTransform,
    FontFamily,
    BranchStyle,
    FlowShapeType,
    LineStyle,
    Point,
} from '../types/board';
import { WhiteboardElementRenderer } from './WhiteboardElementRenderer';
import { useShiftKey } from './canvas/useShiftKey';
import { usePanZoom } from './canvas/usePanZoom';
import { useCanvasShortcuts } from './canvas/useCanvasShortcuts';
import { useCanvasPointer } from './canvas/useCanvasPointer';
import { findElementAtPoint } from './canvas/hitTest';
import { ArtboardLayer } from './canvas/ArtboardLayer';
import { DraftPreviews } from './canvas/DraftPreviews';
import { requestRename } from '../utils/renameRequest';
import { SelectionOverlays } from './canvas/SelectionOverlays';
import { SnapGuides } from './canvas/SnapGuides';
import { QuickConnectHandles } from './canvas/QuickConnectHandles';
import { canQuickConnect, type QuickDir } from '../utils/quickConnect';
import { useStyleSpec, type StyleCanvas } from '../utils/diagramStyle';
import {
    getGroupContainers,
    GROUP_HEADER,
    groupHeaderWidth,
    isPointInGroupContainer,
    isPointInGroupHeader,
    type GroupContainerInfo,
} from '../utils/group';

interface WhiteboardCanvasProps {
    elements: BoardElement[];
    onElementsChange: (newElements: BoardElement[]) => void;
    activeTool: ToolType;
    setActiveTool: (tool: ToolType) => void;
    activeColor: string;
    brushSize: number;
    fontFamily: FontFamily;
    gridType: 'whiteboard' | 'dots' | 'grid' | 'slate';
    viewTransform: ViewTransform;
    setViewTransform: React.Dispatch<React.SetStateAction<ViewTransform>>;
    selectedId?: string | null;
    setSelectedId?: (id: string | null) => void;
    selectedIds?: string[];
    setSelectedIds?: React.Dispatch<React.SetStateAction<string[]>>;
    onDoubleElement: (element: BoardElement) => void;
    highlightedElementId?: string | null;
    fontsVersion?: number;
    arrowStyle: 'straight' | 'orthogonal' | 'curved';
    cornerCount: 'auto' | 1 | 2 | 3;
    branchStyle?: BranchStyle;
    branchArrowheads?: boolean;
    lineStyle: LineStyle;
    activeShape?: FlowShapeType;
    onUpdateGroupLabel?: (groupId: string, label: string) => void;
    /** Right-click at client x/y on an element / group / empty canvas */
    onContextMenuAt?: (info: {
        x: number;
        y: number;
        elementId: string | null;
        groupId: string | null;
    }) => void;
    /** Image files dropped on the canvas, with the world point they were dropped at */
    onDropFiles?: (files: File[], at: Point) => void;
    /** "+" handles / Cmd+Arrow: add a connected node next to `sourceId` */
    onQuickConnect?: (sourceId: string, dir: QuickDir) => void;
    /** Flow text tool clicked on the canvas */
    onFlowTextAt?: (world: Point, screen: Point) => void;
}

/** CSS background for a style's own canvas (dark styles and print replace the chosen grid) */
function canvasBackground(c: StyleCanvas): React.CSSProperties {
    const p = c.pattern;
    if (!p) return { backgroundColor: c.color, backgroundImage: 'none' };
    return p.kind === 'dots'
        ? {
              backgroundColor: c.color,
              backgroundImage: `radial-gradient(${p.color} 1.2px, transparent 1.2px)`,
              backgroundSize: `${p.size}px ${p.size}px`,
          }
        : {
              backgroundColor: c.color,
              backgroundImage: `linear-gradient(to right, ${p.color} 1px, transparent 1px), linear-gradient(to bottom, ${p.color} 1px, transparent 1px)`,
              backgroundSize: `${p.size}px ${p.size}px`,
          };
}

export const WhiteboardCanvas: React.FC<WhiteboardCanvasProps> = ({
    elements,
    onElementsChange,
    activeTool,
    setActiveTool,
    activeShape = 'diamond',
    activeColor,
    brushSize,
    fontFamily,
    gridType,
    viewTransform,
    setViewTransform,
    selectedId: _selectedId,
    setSelectedId: _setSelectedId,
    selectedIds: externalSelectedIds,
    setSelectedIds: externalSetSelectedIds,
    onDoubleElement,
    highlightedElementId,
    fontsVersion,
    arrowStyle,
    cornerCount,
    branchStyle = 'branch-split',
    branchArrowheads = true,
    lineStyle,
    onUpdateGroupLabel,
    onContextMenuAt,
    onDropFiles,
    onQuickConnect,
    onFlowTextAt,
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const st = useStyleSpec();

    // Wheel and trackpad gestures belong to the canvas (pan / zoom). React's onWheel is passive, so it
    // can't stop the browser; this listener does, which keeps a sideways two-finger swipe from going
    // Back / Forward and ctrl+wheel (pinch) from zooming the whole page.
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const stop = (e: WheelEvent) => e.preventDefault();
        el.addEventListener('wheel', stop, { passive: false });
        return () => el.removeEventListener('wheel', stop);
    }, []);

    // Internal state fallback if selectedIds not provided externally
    const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>(
        [],
    );
    const selectedIds = externalSelectedIds ?? internalSelectedIds;
    const setSelectedIds = externalSetSelectedIds ?? setInternalSelectedIds;

    const updateSelected = useCallback(
        (idsOrUpdater: string[] | ((prev: string[]) => string[])) => {
            setSelectedIds(idsOrUpdater);
        },
        [setSelectedIds],
    );

    // Compute group containers for all active groups
    const groupContainers: GroupContainerInfo[] = useMemo(
        () => getGroupContainers(elements),
        [elements],
    );

    // Global Shift key listener to immediately toggle alignment even mid-drag
    const isShiftDown = useShiftKey();

    // Convert screen coordinates to world canvas coordinates, wheel zoom & pan
    const { screenToWorld, handleWheel } = usePanZoom(
        containerRef,
        viewTransform,
        setViewTransform,
    );

    // Keyboard shortcut listener for spacebar pan & delete
    useCanvasShortcuts({
        elements,
        onElementsChange,
        selectedIds,
        updateSelected,
        setActiveTool,
    });

    // Pointer interaction (tools, drafts, selection, drag & resize)
    const {
        handlePointerDown,
        handlePointerMove,
        handlePointerUp,
        livePreview,
        currentStroke,
        movingElementsStart,
        selectionBox,
        arrowDraft,
        branchDraft,
        anchorHint,
        artboardDraft,
        shapeDraft,
        draggingConnectorHandle,
        activeGuides,
        arrowShiftAngle,
        movementAxisLock,
    } = useCanvasPointer({
        elements,
        onElementsChange,
        activeTool,
        setActiveTool,
        activeShape,
        activeColor,
        brushSize,
        fontFamily,
        viewTransform,
        setViewTransform,
        selectedIds,
        updateSelected,
        screenToWorld,
        isShiftDown,
        arrowStyle,
        cornerCount,
        branchStyle,
        branchArrowheads,
        lineStyle,
        onFlowTextAt,
    });

    // What's on screen: the in-progress drag/resize if any, else the committed elements
    const shownElements = livePreview ?? elements;

    // Right-click: report what's under the cursor (an element, a group's empty space, or the bare canvas);
    // the app selects it and opens the matching menu instead of the browser's.
    const handleContextMenu = (e: React.MouseEvent) => {
        if (!onContextMenuAt) return;
        e.preventDefault();
        const worldPt = screenToWorld(e.clientX, e.clientY);
        const hit = findElementAtPoint(
            elements,
            worldPt,
            viewTransform.scale,
            false,
        );
        const container = hit?.groupId
            ? groupContainers.find((c) => c.groupId === hit.groupId)
            : [...groupContainers]
                  .reverse()
                  .find((c) => isPointInGroupContainer(worldPt, c));
        // a frame behind the cursor only counts when its border was hit (same as left-click)
        const target =
            hit ??
            (container
                ? null
                : findElementAtPoint(elements, worldPt, viewTransform.scale));
        onContextMenuAt({
            x: e.clientX,
            y: e.clientY,
            elementId: target?.id ?? null,
            groupId: container?.groupId ?? null,
        });
    };

    // Double click to edit element
    const handleDoubleClick = (e: React.MouseEvent) => {
        const worldPt = screenToWorld(e.clientX, e.clientY);
        const clicked = findElementAtPoint(
            elements,
            worldPt,
            viewTransform.scale,
        );

        // Check if double-clicked on a group header pill or container
        const clickedGroup = groupContainers.find((c) =>
            isPointInGroupContainer(worldPt, c),
        );
        if (clickedGroup) {
            // An element under the cursor wins (edit it); the group's header or empty space inside it renames the group.
            // A frame behind the group that isn't part of it counts as empty space.
            const isHeader = isPointInGroupHeader(worldPt, clickedGroup);
            const hit = findElementAtPoint(
                elements,
                worldPt,
                viewTransform.scale,
                false,
            );
            const onElement =
                !!hit &&
                !(
                    hit.type === 'artboard' &&
                    hit.groupId !== clickedGroup.groupId
                );
            if (isHeader || !onElement) {
                void requestRename({
                    title: 'Rename group',
                    label: 'Group name',
                    value: clickedGroup.label,
                }).then((name) => {
                    if (name && onUpdateGroupLabel)
                        onUpdateGroupLabel(clickedGroup.groupId, name);
                });
                return;
            }
        }
        if (clicked?.type === 'image') return; // nothing to edit inline; resize with the corner handles
        if (clicked?.type === 'artboard') {
            const name = window.prompt('Rename artboard', clicked.name);
            if (name && name.trim()) {
                onElementsChange(
                    elements.map((el) =>
                        el.id === clicked.id
                            ? { ...clicked, name: name.trim() }
                            : el,
                    ),
                );
            }
        } else if (clicked) {
            onDoubleElement(clicked);
        }
    };

    return (
        <div
            ref={containerRef}
            className={`whiteboard-container grid-${gridType} tool-${activeTool} ${st.canvas ? 'styled-canvas' : ''}`}
            style={st.canvas ? canvasBackground(st.canvas) : undefined}
            onWheel={handleWheel}
            onPointerDown={(e) => {
                // Keep receiving moves and the release even if the pointer leaves the canvas mid-drag
                if (e.button === 0)
                    e.currentTarget.setPointerCapture(e.pointerId);
                handlePointerDown(e);
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            onContextMenu={handleContextMenu}
            onDragOver={(e) => {
                if (onDropFiles && e.dataTransfer.types.includes('Files')) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                }
            }}
            onDrop={(e) => {
                if (!onDropFiles || !e.dataTransfer.files.length) return;
                e.preventDefault();
                onDropFiles(
                    Array.from(e.dataTransfer.files),
                    screenToWorld(e.clientX, e.clientY),
                );
            }}
        >
            <svg
                id="flowboard-canvas-svg"
                className="whiteboard-svg"
                style={{
                    transform: `translate(${viewTransform.x}px, ${viewTransform.y}px) scale(${viewTransform.scale})`,
                    transformOrigin: '0 0',
                }}
            >
                <defs>
                    {/* Whiteboard marker dry-erase filter for organic feel */}
                    <filter
                        id="marker-texture"
                        x="-10%"
                        y="-10%"
                        width="120%"
                        height="120%"
                    >
                        <feTurbulence
                            type="fractalNoise"
                            baseFrequency="0.04"
                            numOctaves="2"
                            result="noise"
                        />
                        <feDisplacementMap
                            in="SourceGraphic"
                            in2="noise"
                            scale="1.4"
                            xChannelSelector="R"
                            yChannelSelector="G"
                        />
                    </filter>
                    {/* Hand-drawn: low-frequency wobble so straight lines look drawn by hand */}
                    <filter
                        id="rough-texture"
                        x="-10%"
                        y="-10%"
                        width="120%"
                        height="120%"
                    >
                        <feTurbulence
                            type="fractalNoise"
                            baseFrequency="0.015"
                            numOctaves="2"
                            seed="3"
                            result="noise"
                        />
                        <feDisplacementMap
                            in="SourceGraphic"
                            in2="noise"
                            scale="4"
                            xChannelSelector="R"
                            yChannelSelector="G"
                        />
                    </filter>
                    <pattern
                        id="hand-hatch"
                        width="8"
                        height="8"
                        patternUnits="userSpaceOnUse"
                        patternTransform="rotate(45)"
                    >
                        <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="8"
                            stroke="rgba(51, 65, 85, 0.16)"
                            strokeWidth="1.4"
                        />
                    </pattern>
                    {/* Chalk: grainy, broken-up strokes */}
                    <filter
                        id="chalk-texture"
                        x="-10%"
                        y="-10%"
                        width="120%"
                        height="120%"
                    >
                        <feTurbulence
                            type="fractalNoise"
                            baseFrequency="0.9"
                            numOctaves="1"
                            seed="7"
                            result="grain"
                        />
                        <feColorMatrix
                            in="grain"
                            type="matrix"
                            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.25"
                            result="holes"
                        />
                        <feComposite
                            in="SourceGraphic"
                            in2="holes"
                            operator="in"
                            result="grainy"
                        />
                        <feTurbulence
                            type="fractalNoise"
                            baseFrequency="0.05"
                            numOctaves="2"
                            result="noise"
                        />
                        <feDisplacementMap
                            in="grainy"
                            in2="noise"
                            scale="1.6"
                            xChannelSelector="R"
                            yChannelSelector="G"
                        />
                    </filter>
                    {/* Neon: the stroke plus a coloured blur halo */}
                    <filter
                        id="neon-glow"
                        x="-30%"
                        y="-30%"
                        width="160%"
                        height="160%"
                    >
                        <feGaussianBlur
                            in="SourceGraphic"
                            stdDeviation="3.5"
                            result="blur"
                        />
                        <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                        </feMerge>
                    </filter>
                </defs>

                <ArtboardLayer
                    elements={shownElements}
                    selectedIds={selectedIds}
                    viewTransform={viewTransform}
                    artboardDraft={artboardDraft}
                />

                {/* 0.5. Group Containers (rendered above artboards, below content elements) */}
                {groupContainers.map((container) => {
                    const isSelected = container.elementIds.some((id) =>
                        selectedIds.includes(id),
                    );
                    const labelWidth = groupHeaderWidth(container.label);

                    return (
                        <g
                            key={`group-container-${container.groupId}`}
                            className={`group-container-node ${isSelected ? 'selected' : ''}`}
                            data-group-id={container.groupId}
                        >
                            {/* Group Container Background Box */}
                            <rect
                                x={container.x}
                                y={container.y}
                                width={container.width}
                                height={container.height}
                                rx={14}
                                ry={14}
                                fill={
                                    st.canvas && container.bgFill
                                        ? st.paint(
                                              container.bgFill,
                                              container.color,
                                          )
                                        : container.bgFill
                                }
                                stroke={
                                    container.borderStyle === 'none'
                                        ? 'none'
                                        : st.edge(container.color)
                                }
                                strokeWidth={isSelected ? 2 : 1.5}
                                strokeDasharray={
                                    container.borderStyle === 'dashed'
                                        ? '6 4'
                                        : undefined
                                }
                                style={{ cursor: 'grab' }}
                            />

                            {/* Group Header Tab / Label Pill */}
                            <g
                                className="group-header-pill"
                                transform={`translate(${container.x + GROUP_HEADER.left}, ${container.y + GROUP_HEADER.top})`}
                                style={{ cursor: 'pointer' }}
                            >
                                <rect
                                    x={0}
                                    y={0}
                                    width={labelWidth}
                                    height={GROUP_HEADER.height}
                                    rx={6}
                                    fill={
                                        st.dark
                                            ? container.color
                                            : st.edge(container.color)
                                    }
                                    filter="drop-shadow(0 1px 2px rgba(0,0,0,0.12))"
                                />
                                {/* 4-dots grid icon */}
                                <g transform="translate(8, 6)" fill="#ffffff">
                                    <rect
                                        x={0}
                                        y={0}
                                        width={4}
                                        height={4}
                                        rx={1}
                                    />
                                    <rect
                                        x={5}
                                        y={0}
                                        width={4}
                                        height={4}
                                        rx={1}
                                    />
                                    <rect
                                        x={0}
                                        y={5}
                                        width={4}
                                        height={4}
                                        rx={1}
                                    />
                                    <rect
                                        x={5}
                                        y={5}
                                        width={4}
                                        height={4}
                                        rx={1}
                                    />
                                </g>
                                <text
                                    x={21}
                                    y={14}
                                    fill="#ffffff"
                                    fontSize={11}
                                    fontWeight={700}
                                    fontFamily="Plus Jakarta Sans"
                                    style={{ userSelect: 'none' }}
                                >
                                    {container.label}
                                </text>
                            </g>
                        </g>
                    );
                })}

                {/* 1. All Content Elements in Unified Array / Layer Order (Back to Front) */}
                {/* data-element-id lets an export keep only some elements (e.g. one group) */}
                {shownElements
                    .filter((el) => el.type !== 'artboard')
                    .map((el) => (
                        <g key={el.id} data-element-id={el.id}>
                            <WhiteboardElementRenderer
                                element={el}
                                isSelected={selectedIds.includes(el.id)}
                                isHighlighted={highlightedElementId === el.id}
                                fontsVersion={fontsVersion}
                            />
                        </g>
                    ))}

                <DraftPreviews
                    activeTool={activeTool}
                    activeShape={activeShape}
                    activeColor={activeColor}
                    brushSize={brushSize}
                    arrowStyle={arrowStyle}
                    cornerCount={cornerCount}
                    branchStyle={branchStyle}
                    branchArrowheads={branchArrowheads}
                    lineStyle={lineStyle}
                    isShiftDown={isShiftDown}
                    currentStroke={currentStroke}
                    arrowDraft={arrowDraft}
                    branchDraft={branchDraft}
                    shapeDraft={shapeDraft}
                />

                <SelectionOverlays
                    elements={shownElements}
                    selectedIds={selectedIds}
                    activeTool={activeTool}
                    viewTransform={viewTransform}
                    anchorHint={anchorHint}
                    draggingConnectorHandle={draggingConnectorHandle}
                    selectionBox={selectionBox}
                />

                {/* Quick connect "+" handles: one unlocked shape or card selected, nothing being dragged */}
                {onQuickConnect &&
                    activeTool === 'select' &&
                    selectedIds.length === 1 &&
                    !livePreview &&
                    (() => {
                        const el = elements.find(
                            (x) => x.id === selectedIds[0],
                        );
                        return canQuickConnect(el) ? (
                            <QuickConnectHandles
                                element={el}
                                scale={viewTransform.scale}
                                onPick={(dir) => onQuickConnect(el.id, dir)}
                            />
                        ) : null;
                    })()}

                <SnapGuides
                    elements={shownElements}
                    viewTransform={viewTransform}
                    activeGuides={activeGuides}
                    movementAxisLock={movementAxisLock}
                    movingElementsStart={movingElementsStart}
                    arrowShiftAngle={arrowShiftAngle}
                />
            </svg>
        </div>
    );
};
