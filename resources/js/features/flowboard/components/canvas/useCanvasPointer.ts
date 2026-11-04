import React, { useRef, useState } from 'react';
import type {
    BoardElement,
    LineStyle,
    ToolType,
    Point,
    ViewTransform,
    FreehandStroke,
    FlowCardElement,
    StepBadgeElement,
    TextElement,
    ShapeElement,
    ImageElement,
    ConnectorElement,
    ArtboardElement,
    FontFamily,
    BranchStyle,
    FlowShapeType,
} from '../../types/board';
import { relocateWithFreshIds } from '../../utils/clipboard';
import { getFlowShapeMeta } from '../../utils/shapeGeometry';
import {
    connectorPath,
    getNextStepNumber,
    calculateCardDimensions,
    isElementInRect,
    findSnapAnchor,
    getAnchorPoint,
    getFacingSide,
    syncConnectorAttachments,
} from '../../utils/geometry';
import { HIGHLIGHTER_COLOR } from '../../utils/constants';
import {
    alignArrowWithShift,
    calculateDragAlignmentAndGuides,
    getSelectionBounds,
} from '../../utils/alignment';
import {
    cornerScale,
    oppositeCorner,
    scaleElement,
    SELECTION_PAD,
} from '../../utils/scaleSelection';
import type { AlignmentGuide } from '../../utils/alignment';
import { newId } from '../../utils/id';
import { eraseAtPoint, findElementAtPoint } from './hitTest';
import type {
    MovingElementsStart,
    MovingElementSnapshot,
    DragBox,
    ArrowDraft,
    BranchDraft,
    AnchorHintState,
    ResizingShape,
    ResizingSelection,
    DraggingConnectorHandle,
    ArrowShiftAngle,
} from './types';

interface UseCanvasPointerArgs {
    elements: BoardElement[];
    onElementsChange: (newElements: BoardElement[]) => void;
    activeTool: ToolType;
    setActiveTool: (tool: ToolType) => void;
    activeShape: FlowShapeType;
    activeColor: string;
    brushSize: number;
    fontFamily: FontFamily;
    viewTransform: ViewTransform;
    setViewTransform: React.Dispatch<React.SetStateAction<ViewTransform>>;
    selectedIds: string[];
    updateSelected: (
        idsOrUpdater: string[] | ((prev: string[]) => string[]),
    ) => void;
    screenToWorld: (screenX: number, screenY: number) => Point;
    isShiftDown: boolean;
    arrowStyle: 'straight' | 'orthogonal' | 'curved';
    cornerCount: 'auto' | 1 | 2 | 3;
    branchStyle: BranchStyle;
    branchArrowheads: boolean;
    lineStyle: LineStyle;
    /** Flow text tool: where the user clicked (world point for the diagram, screen point for the input box) */
    onFlowTextAt?: (world: Point, screen: Point) => void;
}

export const useCanvasPointer = ({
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
}: UseCanvasPointerArgs) => {
    // Interaction states & refs
    const selectionBoxInitialSelection = useRef<string[]>([]);
    const hasMovedRef = useRef<boolean>(false);
    const clickedElementWithoutModifierRef = useRef<string | null>(null);

    const [isPointerDown, setIsPointerDown] = useState(false);
    const [currentStroke, setCurrentStroke] = useState<Point[]>([]);
    const [dragStartPoint, setDragStartPoint] = useState<Point | null>(null);
    const [currentPanStart, setCurrentPanStart] = useState<Point | null>(null);
    const [movingElementsStart, setMovingElementsStart] =
        useState<MovingElementsStart | null>(null);
    const [selectionBox, setSelectionBox] = useState<DragBox | null>(null);
    const [arrowDraft, setArrowDraft] = useState<ArrowDraft | null>(null);
    const [branchDraft, setBranchDraft] = useState<BranchDraft | null>(null);
    // Connection point under the pointer while drawing or re-attaching a connector end
    const [anchorHint, setAnchorHint] = useState<AnchorHintState | null>(null);
    const [artboardDraft, setArtboardDraft] = useState<DragBox | null>(null);
    const [resizingArtboardId, setResizingArtboardId] = useState<string | null>(
        null,
    );
    const [shapeDraft, setShapeDraft] = useState<DragBox | null>(null);
    const [resizingSelection, setResizingSelection] =
        useState<ResizingSelection | null>(null);
    const [resizingShape, setResizingShape] = useState<ResizingShape | null>(
        null,
    );
    const [draggingConnectorHandle, setDraggingConnectorHandle] =
        useState<DraggingConnectorHandle | null>(null);

    // Smart magnetic guide states
    const [activeGuides, setActiveGuides] = useState<AlignmentGuide[]>([]);
    const [arrowShiftAngle, setArrowShiftAngle] =
        useState<ArrowShiftAngle | null>(null);
    const [movementAxisLock, setMovementAxisLock] = useState<'x' | 'y' | null>(
        null,
    );

    // Drags, resizes and handle moves render from this local copy and commit once on release,
    // so the rest of the app (history, autosave, room sync, toolbars) doesn't re-run on every pointer move
    const [livePreview, setLivePreview] = useState<BoardElement[] | null>(null);
    const applyLive = (next: BoardElement[]) =>
        setLivePreview(syncConnectorAttachments(next, elements));

    const snapToAnchor = (pt: Point, towards?: Point) =>
        findSnapAnchor(elements, pt, 14 / viewTransform.scale, towards);

    // Start positions of the elements a drag will move
    const snapshotOf = (els: BoardElement[]) => {
        const snapshot = new Map<string, MovingElementSnapshot>();
        els.forEach((el) => {
            if ('x' in el && 'y' in el) {
                snapshot.set(el.id, { x: el.x, y: el.y });
            } else if (el.type === 'arrow' || el.type === 'branch') {
                snapshot.set(el.id, {
                    startPoint: { ...el.startPoint },
                    endPoint: { ...el.endPoint },
                    branchTargets: el.branchTargets?.map((t) => ({ ...t })),
                    cornerWaypoint: el.cornerWaypoint
                        ? { ...el.cornerWaypoint }
                        : undefined,
                    cornerWaypoints: el.cornerWaypoints?.map((cp) => ({
                        ...cp,
                    })),
                });
            } else if (el.type === 'stroke') {
                snapshot.set(el.id, {
                    points: el.points.map((p) => ({ ...p })),
                });
            }
        });
        return snapshot;
    };

    // Pointer Down
    const handlePointerDown = (e: React.PointerEvent) => {
        // If middle button or pan tool, initiate pan
        // Alt+press on an unlocked element with the select tool duplicates it; Alt anywhere else still pans
        const altHit =
            e.altKey && e.button === 0 && activeTool === 'select'
                ? findElementAtPoint(
                      elements,
                      screenToWorld(e.clientX, e.clientY),
                      viewTransform.scale,
                  )
                : null;
        const altDuplicate = !!altHit && !altHit.locked;
        if (
            e.button === 1 ||
            activeTool === 'pan' ||
            (e.altKey && !altDuplicate)
        ) {
            setIsPointerDown(true);
            setCurrentPanStart({
                x: e.clientX - viewTransform.x,
                y: e.clientY - viewTransform.y,
            });
            return;
        }

        if (e.button !== 0) return; // Only primary button

        const worldPt = screenToWorld(e.clientX, e.clientY);
        setIsPointerDown(true);
        setDragStartPoint(worldPt);

        if (activeTool === 'pen' || activeTool === 'highlighter') {
            setCurrentStroke([worldPt]);
            updateSelected([]);
        } else if (activeTool === 'arrow') {
            const snap = snapToAnchor(worldPt);
            const start = snap?.point ?? worldPt;
            setArrowDraft({
                start,
                current: start,
                startAttachment: snap?.attachment,
            });
            updateSelected([]);
        } else if (activeTool === 'branch') {
            const snap = snapToAnchor(worldPt);
            const start = snap?.point ?? worldPt;
            setBranchDraft({
                start,
                current: start,
                startAttachment: snap?.attachment,
            });
            updateSelected([]);
        } else if (activeTool === 'artboard') {
            setArtboardDraft({ start: worldPt, current: worldPt });
            updateSelected([]);
        } else if (activeTool === 'eraser') {
            eraseAtPoint(elements, worldPt, onElementsChange);
        } else if (activeTool === 'card') {
            // Add new card at clicked position with auto-calculated dimensions
            const defaultTitle = 'New Process Step';
            const defaultBullets = [
                '- Add action point here',
                '- Add detail or requirement',
            ];
            const dims = calculateCardDimensions(
                defaultTitle,
                defaultBullets,
                fontFamily,
            );
            const newCard: FlowCardElement = {
                id: newId('card'),
                type: 'card',
                x: worldPt.x - dims.width / 2,
                y: worldPt.y - dims.height / 2,
                width: dims.width,
                height: dims.height,
                title: defaultTitle,
                bullets: defaultBullets,
                color: activeColor,
                fontFamily,
            };
            onElementsChange([...elements, newCard]);
            updateSelected([newCard.id]);
            setActiveTool('select');
        } else if (activeTool === 'step') {
            // Add circled step badge (e.g. ①, ②, ③)
            const nextNum = getNextStepNumber(elements);
            const newStep: StepBadgeElement = {
                id: newId('step'),
                type: 'step',
                x: worldPt.x,
                y: worldPt.y,
                radius: 19,
                stepNumber: nextNum,
                color: activeColor,
            };
            onElementsChange([...elements, newStep]);
            updateSelected([newStep.id]);
            setActiveTool('select');
        } else if (activeTool === 'flowtext') {
            onFlowTextAt?.(worldPt, { x: e.clientX, y: e.clientY });
            updateSelected([]);
            setActiveTool('select');
        } else if (activeTool === 'text') {
            const newText: TextElement = {
                id: newId('text'),
                type: 'text',
                x: worldPt.x,
                y: worldPt.y,
                text: 'Whiteboard Note',
                fontSize: 24,
                color: activeColor,
                fontFamily,
            };
            onElementsChange([...elements, newText]);
            updateSelected([newText.id]);
            setActiveTool('select');
        } else if (activeTool === 'shape') {
            setShapeDraft({ start: worldPt, current: worldPt });
            updateSelected([]);
        } else if (activeTool === 'select') {
            // 0. A corner of a multi-selection: scale everything selected
            if (selectedIds.length > 1) {
                const selected = elements.filter((el) =>
                    selectedIds.includes(el.id),
                );
                const box = getSelectionBounds(selected);
                const movable = selected.filter((el) => !el.locked);
                if (box && movable.length > 0) {
                    const pad = SELECTION_PAD;
                    const corners = [
                        {
                            handle: 'tl' as const,
                            x: box.minX - pad,
                            y: box.minY - pad,
                        },
                        {
                            handle: 'tr' as const,
                            x: box.maxX + pad,
                            y: box.minY - pad,
                        },
                        {
                            handle: 'bl' as const,
                            x: box.minX - pad,
                            y: box.maxY + pad,
                        },
                        {
                            handle: 'br' as const,
                            x: box.maxX + pad,
                            y: box.maxY + pad,
                        },
                    ];
                    const reach = Math.max(8, 12 / viewTransform.scale);
                    const hit = corners.find(
                        (c) =>
                            Math.abs(worldPt.x - c.x) <= reach &&
                            Math.abs(worldPt.y - c.y) <= reach,
                    );
                    if (hit) {
                        setResizingSelection({
                            handle: hit.handle,
                            startBox: box,
                            startPoint: worldPt,
                            originals: new Map(
                                movable.map((el) => [el.id, el]),
                            ),
                        });
                        return;
                    }
                }
            }

            // 1. Check if user clicked on a resize handle of a selected artboard, shape, or connector
            for (const selId of selectedIds) {
                const selBoard = elements.find(
                    (el) =>
                        el.id === selId && el.type === 'artboard' && !el.locked,
                ) as ArtboardElement | undefined;
                if (selBoard) {
                    const hx = selBoard.x + selBoard.width;
                    const hy = selBoard.y + selBoard.height;
                    if (
                        Math.abs(worldPt.x - hx) < 12 &&
                        Math.abs(worldPt.y - hy) < 12
                    ) {
                        setResizingArtboardId(selBoard.id);
                        return;
                    }
                }
                // shapes and images share the corner resize handles
                const selShape = elements.find(
                    (el) =>
                        el.id === selId &&
                        (el.type === 'shape' || el.type === 'image') &&
                        !el.locked,
                ) as ShapeElement | ImageElement | undefined;
                if (selShape) {
                    const handles = [
                        { handle: 'tl' as const, x: selShape.x, y: selShape.y },
                        {
                            handle: 'tr' as const,
                            x: selShape.x + selShape.width,
                            y: selShape.y,
                        },
                        {
                            handle: 'bl' as const,
                            x: selShape.x,
                            y: selShape.y + selShape.height,
                        },
                        {
                            handle: 'br' as const,
                            x: selShape.x + selShape.width,
                            y: selShape.y + selShape.height,
                        },
                    ];
                    for (const h of handles) {
                        if (Math.hypot(worldPt.x - h.x, worldPt.y - h.y) < 14) {
                            setResizingShape({
                                id: selShape.id,
                                handle: h.handle,
                                startBounds: {
                                    x: selShape.x,
                                    y: selShape.y,
                                    width: selShape.width,
                                    height: selShape.height,
                                },
                                startPoint: worldPt,
                            });
                            return;
                        }
                    }
                }
            }
            for (const selId of selectedIds) {
                const selConn = elements.find(
                    (el) =>
                        el.id === selId &&
                        (el.type === 'arrow' || el.type === 'branch') &&
                        !el.locked,
                ) as ConnectorElement | undefined;
                if (selConn) {
                    const { cornerPoints } = connectorPath(selConn);
                    for (let i = 0; i < cornerPoints.length; i++) {
                        const cp = cornerPoints[i];
                        if (
                            Math.hypot(worldPt.x - cp.x, worldPt.y - cp.y) < 16
                        ) {
                            setDraggingConnectorHandle({
                                id: selConn.id,
                                handle: { type: 'corner', index: i },
                            });
                            return;
                        }
                    }
                    if (
                        Math.hypot(
                            worldPt.x - selConn.startPoint.x,
                            worldPt.y - selConn.startPoint.y,
                        ) < 16
                    ) {
                        setDraggingConnectorHandle({
                            id: selConn.id,
                            handle: 'start',
                        });
                        return;
                    }
                    if (
                        selConn.type === 'arrow' &&
                        Math.hypot(
                            worldPt.x - selConn.endPoint.x,
                            worldPt.y - selConn.endPoint.y,
                        ) < 16
                    ) {
                        setDraggingConnectorHandle({
                            id: selConn.id,
                            handle: 'end',
                        });
                        return;
                    }
                    if (selConn.type === 'branch' && selConn.branchTargets) {
                        for (let i = 0; i < selConn.branchTargets.length; i++) {
                            const bt = selConn.branchTargets[i];
                            if (
                                Math.hypot(worldPt.x - bt.x, worldPt.y - bt.y) <
                                16
                            ) {
                                setDraggingConnectorHandle({
                                    id: selConn.id,
                                    handle: { type: 'branch-target', index: i },
                                });
                                return;
                            }
                        }
                    }
                }
            }

            hasMovedRef.current = false;
            clickedElementWithoutModifierRef.current = null;

            // 2. Find element clicked on
            const clicked = findElementAtPoint(
                elements,
                worldPt,
                viewTransform.scale,
            );
            if (clicked?.locked) {
                // Locked: a click selects it (so it can be unlocked), a drag draws a selection box instead of moving it
                const isMultiModifier = e.shiftKey || e.metaKey || e.ctrlKey;
                selectionBoxInitialSelection.current = isMultiModifier
                    ? [...selectedIds]
                    : [];
                updateSelected(
                    isMultiModifier
                        ? Array.from(new Set([...selectedIds, clicked.id]))
                        : [clicked.id],
                );
                setSelectionBox({ start: worldPt, current: worldPt });
            } else if (clicked && altDuplicate) {
                // Alt+drag: leave the original, drag a copy (whole group when the element is grouped)
                const sources = clicked.groupId
                    ? elements.filter(
                          (el) => el.groupId === clicked.groupId && !el.locked,
                      )
                    : [clicked];
                const copies = relocateWithFreshIds(sources, 0, 0);
                onElementsChange([...elements, ...copies]);
                updateSelected(copies.map((el) => el.id));
                setMovingElementsStart({
                    mouseStart: worldPt,
                    snapshot: snapshotOf(copies),
                });
            } else if (clicked) {
                const isMultiModifier = e.shiftKey || e.metaKey || e.ctrlKey;
                // If element belongs to a group, select all elements in the group together
                const targetGroupIds = clicked.groupId
                    ? elements
                          .filter((el) => el.groupId === clicked.groupId)
                          .map((el) => el.id)
                    : [clicked.id];

                let nextSelectedIds: string[];

                if (isMultiModifier) {
                    // Toggle selection with Shift/Cmd/Ctrl
                    const allTargetsSelected = targetGroupIds.every((id) =>
                        selectedIds.includes(id),
                    );
                    if (allTargetsSelected) {
                        nextSelectedIds = selectedIds.filter(
                            (id) => !targetGroupIds.includes(id),
                        );
                    } else {
                        nextSelectedIds = Array.from(
                            new Set([...selectedIds, ...targetGroupIds]),
                        );
                    }
                } else {
                    // If clicked element is already in selectedIds, keep all of them so user can drag the whole selection!
                    if (selectedIds.includes(clicked.id)) {
                        nextSelectedIds = selectedIds;
                        clickedElementWithoutModifierRef.current = clicked.id;
                    } else {
                        nextSelectedIds = targetGroupIds;
                    }
                }

                updateSelected(nextSelectedIds);

                // Prepare moving snapshot for ALL elements in nextSelectedIds (locked ones stay put)
                setMovingElementsStart({
                    mouseStart: worldPt,
                    snapshot: snapshotOf(
                        elements.filter(
                            (el) =>
                                nextSelectedIds.includes(el.id) && !el.locked,
                        ),
                    ),
                });
            } else {
                // Clicked on empty canvas space -> start marquee selection box!
                const isMultiModifier = e.shiftKey || e.metaKey || e.ctrlKey;
                if (!isMultiModifier) {
                    updateSelected([]);
                    selectionBoxInitialSelection.current = [];
                } else {
                    selectionBoxInitialSelection.current = [...selectedIds];
                }
                setSelectionBox({ start: worldPt, current: worldPt });
            }
        }
    };

    // Pointer Move
    const handlePointerMove = (e: React.PointerEvent) => {
        if (
            activeTool === 'arrow' ||
            activeTool === 'branch' ||
            draggingConnectorHandle
        ) {
            // Mirror the snap the draft or handle drag will make, so the highlighted dot matches the result
            let towards: Point | undefined = arrowDraft?.start;
            const draggedConn =
                draggingConnectorHandle &&
                (elements.find((el) => el.id === draggingConnectorHandle.id) as
                    | ConnectorElement
                    | undefined);
            if (draggedConn) {
                towards =
                    draggingConnectorHandle.handle === 'start'
                        ? (draggedConn.branchTargets?.[0] ??
                          draggedConn.endPoint)
                        : draggedConn.startPoint;
            }
            setAnchorHint(
                snapToAnchor(screenToWorld(e.clientX, e.clientY), towards),
            );
        } else if (anchorHint) {
            setAnchorHint(null);
        }

        if (!isPointerDown) return;

        if (currentPanStart) {
            setViewTransform((prev) => ({
                ...prev,
                x: e.clientX - currentPanStart.x,
                y: e.clientY - currentPanStart.y,
            }));
            return;
        }

        const worldPt = screenToWorld(e.clientX, e.clientY);

        if (resizingArtboardId) {
            applyLive(
                elements.map((el) => {
                    if (
                        el.id === resizingArtboardId &&
                        el.type === 'artboard'
                    ) {
                        return {
                            ...el,
                            width: Math.max(40, worldPt.x - el.x),
                            height: Math.max(40, worldPt.y - el.y),
                        };
                    }
                    return el;
                }),
            );
            return;
        }

        if (resizingSelection) {
            const { startBox, handle, startPoint, originals } =
                resizingSelection;
            const scale = cornerScale(
                startBox,
                handle,
                worldPt.x - startPoint.x,
                worldPt.y - startPoint.y,
            );
            const anchor = oppositeCorner(startBox, handle);
            applyLive(
                elements.map((el) => {
                    const original = originals.get(el.id);
                    return original
                        ? scaleElement(original, anchor, scale)
                        : el;
                }),
            );
            return;
        }

        if (resizingShape) {
            const isShift = e.shiftKey || isShiftDown;
            const dx = worldPt.x - resizingShape.startPoint.x;
            const dy = worldPt.y - resizingShape.startPoint.y;
            const { startBounds, handle } = resizingShape;
            let newX = startBounds.x;
            let newY = startBounds.y;
            let newW = startBounds.width;
            let newH = startBounds.height;

            if (handle === 'br') {
                newW = Math.max(35, startBounds.width + dx);
                newH = Math.max(30, startBounds.height + dy);
            } else if (handle === 'bl') {
                newW = Math.max(35, startBounds.width - dx);
                newX = startBounds.x + (startBounds.width - newW);
                newH = Math.max(30, startBounds.height + dy);
            } else if (handle === 'tr') {
                newW = Math.max(35, startBounds.width + dx);
                newH = Math.max(30, startBounds.height - dy);
                newY = startBounds.y + (startBounds.height - newH);
            } else if (handle === 'tl') {
                newW = Math.max(35, startBounds.width - dx);
                newX = startBounds.x + (startBounds.width - newW);
                newH = Math.max(35, startBounds.height - dy);
                newY = startBounds.y + (startBounds.height - newH);
            }

            const isImage = elements.some(
                (el) => el.id === resizingShape.id && el.type === 'image',
            );
            if (isImage && !isShift) {
                // images keep their aspect ratio (Shift = free resize); width leads, height follows
                const ratio = startBounds.width / startBounds.height;
                newH = Math.max(12, newW / ratio);
                if (handle === 'tl' || handle === 'tr')
                    newY = startBounds.y + (startBounds.height - newH);
            } else if (isShift && !isImage) {
                const maxDim = Math.max(newW, newH);
                if (handle === 'tl') {
                    newX = startBounds.x + (startBounds.width - maxDim);
                    newY = startBounds.y + (startBounds.height - maxDim);
                } else if (handle === 'tr') {
                    newY = startBounds.y + (startBounds.height - maxDim);
                } else if (handle === 'bl') {
                    newX = startBounds.x + (startBounds.width - maxDim);
                }
                newW = maxDim;
                newH = maxDim;
            }

            applyLive(
                elements.map((el) => {
                    if (
                        el.id === resizingShape.id &&
                        (el.type === 'shape' || el.type === 'image')
                    ) {
                        return {
                            ...el,
                            x: Math.round(newX),
                            y: Math.round(newY),
                            width: Math.round(newW),
                            height: Math.round(newH),
                        };
                    }
                    return el;
                }),
            );
            return;
        }

        if (draggingConnectorHandle) {
            applyLive(
                elements.map((el) => {
                    if (
                        el.id === draggingConnectorHandle.id &&
                        (el.type === 'arrow' || el.type === 'branch')
                    ) {
                        const conn = el as ConnectorElement;
                        if (
                            typeof draggingConnectorHandle.handle ===
                                'object' &&
                            draggingConnectorHandle.handle.type === 'corner'
                        ) {
                            const idx = draggingConnectorHandle.handle.index;
                            const { cornerPoints, waypoints } =
                                connectorPath(conn);
                            let cornerPt = worldPt;
                            // Shift: snap the bend so both segments run horizontal / vertical (a 90° corner, or a straight
                            // 180° line when its neighbours already line up). Curved arrows bend freely.
                            const prev = waypoints[idx];
                            const next = waypoints[idx + 2];
                            if (
                                (e.shiftKey || isShiftDown) &&
                                conn.style !== 'curved' &&
                                prev &&
                                next
                            ) {
                                const flatY = Math.abs(prev.y - next.y) < 0.5;
                                const flatX = Math.abs(prev.x - next.x) < 0.5;
                                const options = [
                                    { x: prev.x, y: next.y },
                                    { x: next.x, y: prev.y },
                                ];
                                if (flatY)
                                    options.push({ x: worldPt.x, y: prev.y }); // neighbours level: slide along the straight line
                                if (flatX)
                                    options.push({ x: prev.x, y: worldPt.y });
                                cornerPt = options.reduce((best, p) =>
                                    Math.hypot(
                                        p.x - worldPt.x,
                                        p.y - worldPt.y,
                                    ) <
                                    Math.hypot(
                                        best.x - worldPt.x,
                                        best.y - worldPt.y,
                                    )
                                        ? p
                                        : best,
                                );
                                const straight = flatX || flatY;
                                setArrowShiftAngle({
                                    angle: 0,
                                    label: straight ? '180°' : '90°',
                                    point: cornerPt,
                                });
                            } else if (arrowShiftAngle) {
                                setArrowShiftAngle(null);
                            }
                            const updatedWaypoints = [...cornerPoints];
                            updatedWaypoints[idx] = cornerPt;
                            return {
                                ...conn,
                                cornerWaypoints: updatedWaypoints,
                                cornerWaypoint: updatedWaypoints[0],
                                style:
                                    conn.style === 'curved'
                                        ? 'curved'
                                        : 'orthogonal',
                            };
                        }
                        const towards =
                            draggingConnectorHandle.handle === 'start'
                                ? (conn.branchTargets?.[0] ?? conn.endPoint)
                                : conn.startPoint;
                        const snap = snapToAnchor(worldPt, towards);
                        let pt = snap?.point ?? worldPt;

                        const isShift = e.shiftKey || isShiftDown;
                        if (isShift && towards) {
                            const aligned = alignArrowWithShift(towards, pt);
                            pt = aligned.point;
                            setArrowShiftAngle({
                                angle: aligned.angle,
                                label: aligned.label,
                                point: pt,
                            });
                        } else if (arrowShiftAngle) {
                            setArrowShiftAngle(null);
                        }

                        if (
                            typeof draggingConnectorHandle.handle ===
                                'object' &&
                            draggingConnectorHandle.handle.type ===
                                'branch-target'
                        ) {
                            const idx = draggingConnectorHandle.handle.index;
                            const updatedTargets = [
                                ...(conn.branchTargets || []),
                            ];
                            updatedTargets[idx] = pt;
                            const updatedAttachments = updatedTargets.map(
                                (_, i) =>
                                    conn.branchTargetAttachments?.[i] ?? null,
                            );
                            updatedAttachments[idx] = snap?.attachment ?? null;
                            return {
                                ...conn,
                                branchTargets: updatedTargets,
                                branchTargetAttachments: updatedAttachments,
                            };
                        } else if (draggingConnectorHandle.handle === 'start') {
                            return {
                                ...conn,
                                startPoint: pt,
                                startAttachment: snap?.attachment,
                            };
                        } else if (draggingConnectorHandle.handle === 'end') {
                            return {
                                ...conn,
                                endPoint: pt,
                                endAttachment: snap?.attachment,
                            };
                        }
                    }
                    return el;
                }),
            );
            return;
        }

        if (activeTool === 'pen' || activeTool === 'highlighter') {
            setCurrentStroke((prev) => [...prev, worldPt]);
        } else if (activeTool === 'arrow' && arrowDraft) {
            const snap = snapToAnchor(worldPt, arrowDraft.start);
            let current = snap?.point ?? worldPt;

            const isShift = e.shiftKey || isShiftDown;
            if (isShift) {
                const aligned = alignArrowWithShift(arrowDraft.start, current);
                current = aligned.point;
                setArrowShiftAngle({
                    angle: aligned.angle,
                    label: aligned.label,
                    point: current,
                });
            } else if (arrowShiftAngle) {
                setArrowShiftAngle(null);
            }

            // An auto-attached start swings round to the side facing where the arrow is heading
            let { start, startAttachment } = arrowDraft;
            const startEl = startAttachment?.auto
                ? elements.find((el) => el.id === startAttachment!.elementId)
                : undefined;
            if (startEl && startAttachment) {
                const side = getFacingSide(startEl, current);
                start = getAnchorPoint(startEl, side) ?? start;
                startAttachment = { ...startAttachment, side };
            }
            setArrowDraft({
                start,
                current,
                startAttachment,
                endAttachment: snap?.attachment,
            });
        } else if (activeTool === 'branch' && branchDraft) {
            setBranchDraft((prev) =>
                prev ? { ...prev, current: worldPt } : null,
            );
        } else if (activeTool === 'artboard' && artboardDraft) {
            setArtboardDraft((prev) =>
                prev ? { ...prev, current: worldPt } : null,
            );
        } else if (activeTool === 'shape' && shapeDraft) {
            setShapeDraft((prev) =>
                prev ? { ...prev, current: worldPt } : null,
            );
        } else if (activeTool === 'eraser') {
            eraseAtPoint(elements, worldPt, onElementsChange);
        } else if (activeTool === 'select' && selectionBox) {
            setSelectionBox((prev) =>
                prev ? { ...prev, current: worldPt } : null,
            );
            const rX = Math.min(selectionBox.start.x, worldPt.x);
            const rY = Math.min(selectionBox.start.y, worldPt.y);
            const rW = Math.abs(worldPt.x - selectionBox.start.x);
            const rH = Math.abs(worldPt.y - selectionBox.start.y);

            if (rW > 3 || rH > 3) {
                hasMovedRef.current = true;
                const rect = { x: rX, y: rY, width: rW, height: rH };
                const matchingIdsSet = new Set<string>();
                elements.forEach((el) => {
                    if (!el.locked && isElementInRect(el, rect)) {
                        if (el.groupId) {
                            elements
                                .filter((other) => other.groupId === el.groupId)
                                .forEach((other) =>
                                    matchingIdsSet.add(other.id),
                                );
                        } else {
                            matchingIdsSet.add(el.id);
                        }
                    }
                });
                const matchingIds = Array.from(matchingIdsSet);
                const isMultiModifier = e.shiftKey || e.metaKey || e.ctrlKey;
                if (isMultiModifier) {
                    updateSelected(
                        Array.from(
                            new Set([
                                ...selectionBoxInitialSelection.current,
                                ...matchingIds,
                            ]),
                        ),
                    );
                } else {
                    updateSelected(matchingIds);
                }
            }
        } else if (activeTool === 'select' && movingElementsStart) {
            const isShift = e.shiftKey || isShiftDown;
            const rawDx = worldPt.x - movingElementsStart.mouseStart.x;
            const rawDy = worldPt.y - movingElementsStart.mouseStart.y;
            if (Math.hypot(rawDx, rawDy) > 3) {
                hasMovedRef.current = true;
            }

            // Snap box-like elements only: lines and pen strokes make noisy, surprising guides
            const isBox = (el: BoardElement) =>
                el.type === 'card' ||
                el.type === 'shape' ||
                el.type === 'image' ||
                el.type === 'step' ||
                el.type === 'text';
            const moving = elements.filter((el) =>
                movingElementsStart.snapshot.has(el.id),
            );
            const movingBoxes = moving.filter(isBox);
            const movingElements = movingBoxes.length ? movingBoxes : moving;
            const otherElements = elements.filter(
                (el) => isBox(el) && !movingElementsStart.snapshot.has(el.id),
            );

            const { dx, dy, guides, axisLock } =
                calculateDragAlignmentAndGuides({
                    movingElements,
                    otherElements,
                    rawDx,
                    rawDy,
                    isShiftHeld: isShift,
                    snapThreshold: 8 / viewTransform.scale,
                });

            setActiveGuides(guides);
            setMovementAxisLock(axisLock);

            applyLive(
                elements.map((el) => {
                    const init = movingElementsStart.snapshot.get(el.id);
                    if (!init) return el;

                    if (
                        'x' in el &&
                        'y' in el &&
                        typeof init.x === 'number' &&
                        typeof init.y === 'number'
                    ) {
                        return {
                            ...el,
                            x: init.x + dx,
                            y: init.y + dy,
                        };
                    }

                    if (
                        (el.type === 'arrow' || el.type === 'branch') &&
                        init.startPoint &&
                        init.endPoint
                    ) {
                        // Attached ends stay glued to their elements (re-snapped by syncConnectorAttachments); only free ends move.
                        // Detach an end by dragging its handle instead.
                        return {
                            ...el,
                            startPoint: {
                                x: init.startPoint.x + dx,
                                y: init.startPoint.y + dy,
                            },
                            endPoint: {
                                x: init.endPoint.x + dx,
                                y: init.endPoint.y + dy,
                            },
                            branchTargets: init.branchTargets?.map((t) => ({
                                x: t.x + dx,
                                y: t.y + dy,
                            })),
                            cornerWaypoint: init.cornerWaypoint
                                ? {
                                      x: init.cornerWaypoint.x + dx,
                                      y: init.cornerWaypoint.y + dy,
                                  }
                                : undefined,
                            cornerWaypoints: init.cornerWaypoints?.map(
                                (cp) => ({ x: cp.x + dx, y: cp.y + dy }),
                            ),
                        };
                    }

                    if (el.type === 'stroke' && init.points) {
                        return {
                            ...el,
                            points: init.points.map((p) => ({
                                x: p.x + dx,
                                y: p.y + dy,
                            })),
                        };
                    }

                    return el;
                }),
            );
        }
    };

    // Pointer Up
    const handlePointerUp = () => {
        if (livePreview) {
            onElementsChange(livePreview);
            setLivePreview(null);
        }
        setActiveGuides([]);
        setArrowShiftAngle(null);
        setMovementAxisLock(null);
        if (currentPanStart) {
            setCurrentPanStart(null);
            setIsPointerDown(false);
            return;
        }

        if (draggingConnectorHandle) {
            setDraggingConnectorHandle(null);
            setAnchorHint(null);
            setIsPointerDown(false);
            return;
        }

        if (resizingArtboardId) {
            setResizingArtboardId(null);
            setIsPointerDown(false);
            return;
        }

        if (resizingSelection) {
            setResizingSelection(null);
            setIsPointerDown(false);
            return;
        }

        if (resizingShape) {
            setResizingShape(null);
            setIsPointerDown(false);
            return;
        }

        if (activeTool === 'pen' || activeTool === 'highlighter') {
            if (currentStroke.length > 1) {
                const newStroke: FreehandStroke = {
                    id: newId('stroke'),
                    type: 'stroke',
                    points: currentStroke,
                    color:
                        activeTool === 'highlighter'
                            ? HIGHLIGHTER_COLOR
                            : activeColor,
                    width: activeTool === 'highlighter' ? 18 : brushSize,
                    isHighlighter: activeTool === 'highlighter',
                };
                onElementsChange([...elements, newStroke]);
            }
            setCurrentStroke([]);
        } else if (activeTool === 'arrow' && arrowDraft && dragStartPoint) {
            const dist = Math.hypot(
                arrowDraft.current.x - arrowDraft.start.x,
                arrowDraft.current.y - arrowDraft.start.y,
            );
            if (dist > 15) {
                const newArrow: ConnectorElement = {
                    id: newId('arrow'),
                    type: 'arrow',
                    startPoint: arrowDraft.start,
                    endPoint: arrowDraft.current,
                    startAttachment: arrowDraft.startAttachment,
                    endAttachment: arrowDraft.endAttachment,
                    color: activeColor,
                    strokeWidth: brushSize,
                    style: arrowStyle,
                    cornerMode: 'auto',
                    cornerCount: cornerCount,
                    ...(lineStyle.dashed ? { dashed: true } : {}),
                    ...(lineStyle.arrowheads ? {} : { showArrowheads: false }),
                };
                onElementsChange([...elements, newArrow]);
                updateSelected([newArrow.id]);
                setActiveTool('select');
            }
            setArrowDraft(null);
        } else if (activeTool === 'branch' && branchDraft && dragStartPoint) {
            const dx = branchDraft.current.x - branchDraft.start.x;
            const dy = branchDraft.current.y - branchDraft.start.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 15) {
                const isHorizontal = Math.abs(dx) >= Math.abs(dy);
                const branchGap = Math.max(
                    35,
                    Math.abs(isHorizontal ? dy : dx) ||
                        Math.min(80, dist * 0.4),
                );
                let targets: Point[];
                if (isHorizontal) {
                    targets = [
                        {
                            x: branchDraft.current.x,
                            y: branchDraft.start.y - branchGap,
                        },
                        {
                            x: branchDraft.current.x,
                            y: branchDraft.start.y + branchGap,
                        },
                    ];
                } else {
                    targets = [
                        {
                            x: branchDraft.start.x - branchGap,
                            y: branchDraft.current.y,
                        },
                        {
                            x: branchDraft.start.x + branchGap,
                            y: branchDraft.current.y,
                        },
                    ];
                }

                const newBranch: ConnectorElement = {
                    id: newId('branch'),
                    type: 'branch',
                    startPoint: branchDraft.start,
                    endPoint: branchDraft.current,
                    startAttachment: branchDraft.startAttachment,
                    branchTargets: targets,
                    color: activeColor,
                    strokeWidth: brushSize,
                    style: branchStyle,
                    branchStyle: branchStyle,
                    showArrowheads: branchArrowheads,
                };
                onElementsChange([...elements, newBranch]);
                updateSelected([newBranch.id]);
                setActiveTool('select');
            }
            setBranchDraft(null);
        } else if (activeTool === 'artboard' && artboardDraft) {
            const w = Math.abs(artboardDraft.current.x - artboardDraft.start.x);
            const h = Math.abs(artboardDraft.current.y - artboardDraft.start.y);
            if (w > 20 && h > 20) {
                const artboardCount = elements.filter(
                    (el) => el.type === 'artboard',
                ).length;
                const newArtboard: ArtboardElement = {
                    id: newId('artboard'),
                    type: 'artboard',
                    x: Math.min(artboardDraft.start.x, artboardDraft.current.x),
                    y: Math.min(artboardDraft.start.y, artboardDraft.current.y),
                    width: w,
                    height: h,
                    name: `Artboard ${artboardCount + 1}`,
                    fill: '#ffffff',
                };
                // Artboards go to the bottom of the stack so existing content stays on top
                onElementsChange([newArtboard, ...elements]);
                updateSelected([newArtboard.id]);
                setActiveTool('select');
            }
            setArtboardDraft(null);
        } else if (activeTool === 'shape' && shapeDraft) {
            const dx = shapeDraft.current.x - shapeDraft.start.x;
            const dy = shapeDraft.current.y - shapeDraft.start.y;
            const dist = Math.hypot(dx, dy);
            const meta = getFlowShapeMeta(activeShape);

            let newShape: ShapeElement;
            if (dist < 10) {
                newShape = {
                    id: newId('shape'),
                    type: 'shape',
                    shapeType: activeShape,
                    x: Math.round(shapeDraft.start.x - meta.defaultWidth / 2),
                    y: Math.round(shapeDraft.start.y - meta.defaultHeight / 2),
                    width: meta.defaultWidth,
                    height: meta.defaultHeight,
                    color: activeColor,
                    fillColor: '#ffffff',
                    strokeWidth: 2.2,
                    label: meta.defaultLabel,
                    fontFamily,
                    fontSize: 16,
                };
            } else {
                let w = Math.max(40, Math.abs(dx));
                let h = Math.max(30, Math.abs(dy));
                if (isShiftDown) {
                    const maxDim = Math.max(w, h);
                    w = maxDim;
                    h = maxDim;
                }
                const x = dx < 0 ? shapeDraft.start.x - w : shapeDraft.start.x;
                const y = dy < 0 ? shapeDraft.start.y - h : shapeDraft.start.y;
                newShape = {
                    id: newId('shape'),
                    type: 'shape',
                    shapeType: activeShape,
                    x: Math.round(x),
                    y: Math.round(y),
                    width: Math.round(w),
                    height: Math.round(h),
                    color: activeColor,
                    fillColor: '#ffffff',
                    strokeWidth: 2.2,
                    label: meta.defaultLabel,
                    fontFamily,
                    fontSize: 16,
                };
            }
            onElementsChange([...elements, newShape]);
            updateSelected([newShape.id]);
            setActiveTool('select');
            setShapeDraft(null);
        }

        if (!hasMovedRef.current && clickedElementWithoutModifierRef.current) {
            // User clicked on an element that was part of a multi-selection without dragging
            const clickedEl = elements.find(
                (el) => el.id === clickedElementWithoutModifierRef.current,
            );
            if (clickedEl?.groupId) {
                // Keep group selected instead of isolating to single item
                updateSelected(
                    elements
                        .filter((el) => el.groupId === clickedEl.groupId)
                        .map((el) => el.id),
                );
            } else {
                updateSelected([clickedElementWithoutModifierRef.current]);
            }
        }

        setIsPointerDown(false);
        setDragStartPoint(null);
        setMovingElementsStart(null);
        setSelectionBox(null);
        selectionBoxInitialSelection.current = [];
        clickedElementWithoutModifierRef.current = null;
        hasMovedRef.current = false;
    };

    return {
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
        resizingSelection,
        activeGuides,
        arrowShiftAngle,
        movementAxisLock,
    };
};
