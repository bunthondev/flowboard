import React, {
    useState,
    useCallback,
    useMemo,
    useEffect,
    useRef,
} from 'react';
import type {
    BoardElement,
    ToolType,
    ViewTransform,
    StepBadgeElement,
    FlowCardElement,
    FontFamily,
    BranchStyle,
    ConnectorElement,
    FlowShapeType,
    LineStyle,
    ArrowHead,
    LinePattern,
} from './types/board';
import { SAMPLE_WHITEBOARD_ELEMENTS } from './utils/sampleData';
import { MARKER_COLORS } from './utils/constants';
import {
    getNextStepNumber,
    getCardDimensions,
    getElementBox,
    syncConnectorAttachments,
} from './utils/geometry';
import {
    cloneElementsWithOffset,
    copyElementsToClipboard,
    parsePastedElements,
    relocateWithFreshIds,
} from './utils/clipboard';
import { Toolbar } from './components/Toolbar';
import { WhiteboardCanvas } from './components/WhiteboardCanvas';
import { InlineCardEditor } from './components/InlineCardEditor';
import { PresentationBar } from './components/PresentationBar';
// Export code (and its embedded fonts) is loaded on first use to keep the main chunk small
const loadExport = () => import('./utils/export');
import {
    exportArtboardToJson,
    parseArtboardFile,
    placeImportedArtboard,
} from './utils/artboardFile';
import {
    bringToFront,
    sendToBack,
    bringForward,
    sendBackward,
} from './utils/order';
import { alignElements, type AlignActionType } from './utils/alignment';
import { autoLayout, type LayoutDirection } from './utils/autoLayout';
import type { BoardTemplate } from './utils/templates';
import {
    applyElementOp,
    applyElementOps,
    applyOp,
    diffElements,
    isElementOp,
    MAX_BOARDS,
    patchExisting,
    pushHistory,
    rebasePending,
    type Board,
    type ElementOp,
    type Op,
} from './utils/ops';
import {
    loadLocalWorkspace,
    makeBoard,
    nextBoardName,
    PREFS_KEY,
    saveLocalWorkspace,
    setPrefsUpdatedAt,
} from './utils/workspace';
import { useRoom } from './hooks/useRoom';
import { useAuth } from './hooks/useAuth';
import { useAccountSync } from './hooks/useAccountSync';
import { getGroupContainers } from './utils/group';
import {
    fileToImage,
    ImageImportError,
    isImageFile,
    looksLikeSvg,
    svgToImage,
    type ImportedImage,
} from './utils/imageImport';
import { newId } from './utils/id';
import { quickConnect, type QuickDir } from './utils/quickConnect';
import { detectMermaid, looksLikeFlowPaste } from './utils/mermaid';
import {
    getTextMode,
    isTextDiagramMode,
    parseTextDiagram,
    type TextDiagramMode,
} from './utils/textDiagrams';
import {
    elementsToFlowText,
    layoutElementsToText,
} from './utils/elementsToText';
import { MermaidDialog } from './components/MermaidDialog';
import { FlowTextInput } from './components/FlowTextInput';
import { cleanElements, IMAGE_SRC_RE } from './utils/ops';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import {
    DiagramStyleContext,
    getStyleSpec,
    isDiagramStyle,
    type DiagramStyle,
} from './utils/diagramStyle';
import type { AccountData } from './utils/accountData';
import { BoardSwitcher } from './components/BoardSwitcher';
import { TemplateGallery } from './components/TemplateGallery';
import { saveMyTemplate, subscribeMyTemplates } from './utils/myTemplates';
import { LayoutMenu } from './components/LayoutMenu';
import { RoomBar } from './components/RoomBar';
import { ShareDialog } from './components/ShareDialog';
import { NamePrompt } from './components/NamePrompt';
import { AuthDialog } from './components/AuthDialog';
import type { WorkspaceSection } from './components/workspace/sections';
import { openSection } from './utils/route';
import { subscribeNotes } from './utils/notesStore';
import { RenameDialogHost } from './components/RenameDialog';
import {
    X,
    FolderDown,
    Pencil,
    Copy,
    Scissors,
    CopyPlus,
    Trash2,
    Lock,
    LockOpen,
    Group,
    Ungroup,
    BringToFront,
    SendToBack,
    ArrowUp,
    ArrowDown,
    AlignStartVertical,
    AlignCenterVertical,
    AlignEndVertical,
    AlignStartHorizontal,
    AlignCenterHorizontal,
    AlignEndHorizontal,
    AlignHorizontalDistributeCenter,
    AlignVerticalDistributeCenter,
    ArrowRight,
    CornerDownRight,
    Spline,
    FileImage,
    FileCode,
    FileJson,
    Download,
    ClipboardPaste,
    ImagePlus,
    Wand2,
    BoxSelect,
    Maximize2,
    Scan,
    Keyboard,
    Tag,
    ArrowRightFromLine,
    Palette,
    PaintBucket,
    Layers,
    Shapes,
    ArrowLeftRight,
    ArrowLeftToLine,
    ArrowRightToLine,
    LayoutTemplate,
    BookmarkPlus,
} from 'lucide-react';
import { ContextMenu, type MenuEntry } from './components/ContextMenu';
import { ArrowSample } from './components/toolbar/ConnectorMenus';
import {
    ARROW_HEADS,
    ARROW_PRESETS,
    LINE_PATTERNS,
    applyArrowStyle,
    currentPreset,
    flipConnector,
    resolveHeads,
    resolvePattern,
    type ArrowLinePatch,
} from './utils/arrowStyle';
import { canQuickConnect } from './utils/quickConnect';
import { requestRename } from './utils/renameRequest';
import { getFlowShapeMeta } from './utils/shapeGeometry';

const STORAGE_KEYS = {
    ELEMENTS: 'flowboard_elements_v1',
    VIEW: 'flowboard_view_v1',
    PREFS: PREFS_KEY,
} as const;

interface FlowboardPrefs {
    gridType?: 'whiteboard' | 'dots' | 'grid' | 'slate';
    diagramStyle?: DiagramStyle;
    textMode?: TextDiagramMode;
    pngScale?: number;
    fontFamily?: FontFamily;
    arrowStyle?: 'straight' | 'orthogonal' | 'curved';
    cornerCount?: 'auto' | 1 | 2 | 3;
    branchStyle?: BranchStyle;
    branchArrowheadsOn?: boolean; // renamed from branchArrowheads so the old saved "off" resets to the new default
    lineDashed?: boolean;
    lineArrowheads?: boolean;
    activeColor?: string;
    brushSize?: number;
    activeShape?: FlowShapeType;
}

function loadInitialElements(): BoardElement[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.ELEMENTS);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed;
            }
        }
    } catch (err) {
        console.warn('Could not restore elements from localStorage', err);
    }
    return SAMPLE_WHITEBOARD_ELEMENTS;
}

// Viewport transform that fits all elements without cropping (null if nothing positioned)
function computeFitTransform(els: BoardElement[]): ViewTransform | null {
    if (els.length === 0) return { x: 40, y: 80, scale: 1 };

    let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
    els.forEach((el) => {
        if ('x' in el && 'y' in el) {
            let w = 60,
                h = 40;
            if (el.type === 'card') {
                const dims = getCardDimensions(el as FlowCardElement);
                w = dims.width;
                h = dims.height;
            } else if ('width' in el && 'height' in el) {
                w = (el as any).width;
                h = (el as any).height;
            } else if ('radius' in el) {
                w = (el as any).radius * 2;
                h = (el as any).radius * 2;
            }
            minX = Math.min(minX, el.x);
            minY = Math.min(minY, el.y);
            maxX = Math.max(maxX, el.x + w);
            maxY = Math.max(maxY, el.y + h);
        } else if (el.type === 'arrow' || el.type === 'branch') {
            minX = Math.min(minX, el.startPoint.x, el.endPoint.x);
            minY = Math.min(minY, el.startPoint.y, el.endPoint.y);
            maxX = Math.max(maxX, el.startPoint.x, el.endPoint.x);
            maxY = Math.max(maxY, el.startPoint.y, el.endPoint.y);
        }
    });

    if (minX === Infinity) return null;

    const contentWidth = maxX - minX + 60;
    const contentHeight = maxY - minY + 60;

    // Viewport usable area (accounting for floating top toolbar ~120px and bottom dock ~60px)
    const availWidth = Math.max(300, window.innerWidth - 60);
    const availHeight = Math.max(300, window.innerHeight - 150);

    const scaleX = availWidth / contentWidth;
    const scaleY = availHeight / contentHeight;
    const targetScale = Math.min(Math.max(Math.min(scaleX, scaleY), 0.35), 1.0);

    const newX =
        (window.innerWidth - contentWidth * targetScale) / 2 -
        (minX - 30) * targetScale;
    const newY =
        95 -
        (minY - 20) * targetScale +
        Math.max(0, (availHeight - contentHeight * targetScale) / 2);

    return {
        x: Math.round(newX),
        y: Math.round(newY),
        scale: Number(targetScale.toFixed(2)),
    };
}

function loadInitialViewTransform(): ViewTransform {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.VIEW);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (
                parsed &&
                typeof parsed.x === 'number' &&
                typeof parsed.y === 'number' &&
                typeof parsed.scale === 'number'
            ) {
                return parsed;
            }
        }
    } catch (err) {
        console.warn('Could not restore viewTransform from localStorage', err);
    }
    return (
        computeFitTransform(loadInitialElements()) ?? {
            x: 40,
            y: 20,
            scale: 0.88,
        }
    );
}

function loadInitialPrefs(): FlowboardPrefs {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.PREFS);
        if (raw) {
            return JSON.parse(raw);
        }
    } catch (err) {
        console.warn('Could not restore prefs from localStorage', err);
    }
    return {};
}

const noopSetTool = () => {};

export const App: React.FC = () => {
    const initialPrefs = useMemo(() => loadInitialPrefs(), []);

    // Boards: the local workspace, or the joined room's boards. `elements` below is the current board's live copy.
    const [initialWorkspace] = useState(() =>
        loadLocalWorkspace(loadInitialElements),
    );
    const [boards, setBoards] = useState<Board[]>(initialWorkspace.boards);
    const [currentBoardId, setCurrentBoardId] = useState(
        initialWorkspace.currentBoardId,
    );
    const initialBoardElements = useMemo(
        () =>
            initialWorkspace.boards.find(
                (b) => b.id === initialWorkspace.currentBoardId,
            )!.elements,
        [initialWorkspace],
    );

    // Elements of the current board
    const [elements, setElements] =
        useState<BoardElement[]>(initialBoardElements);

    // History for Undo/Redo (per board, reset on switch)
    const [hist, setHist] = useState<{ list: BoardElement[][]; index: number }>(
        () => ({ list: [initialBoardElements], index: 0 }),
    );
    const history = hist.list;
    const historyIndex = hist.index;

    // Active Tool & Styles
    const [activeTool, setActiveTool] = useState<ToolType>('select');
    const [arrowStyle, setArrowStyle] = useState<
        'straight' | 'orthogonal' | 'curved'
    >(initialPrefs.arrowStyle || 'curved');
    const [cornerCount, setCornerCount] = useState<'auto' | 1 | 2 | 3>(
        initialPrefs.cornerCount || 'auto',
    );
    const [branchStyle, setBranchStyle] = useState<BranchStyle>(
        initialPrefs.branchStyle || 'branch-split',
    );
    const [branchArrowheads, setBranchArrowheads] = useState<boolean>(
        initialPrefs.branchArrowheadsOn ?? true,
    );
    const [lineStyle, setLineStyle] = useState<LineStyle>({
        dashed: initialPrefs.lineDashed ?? false,
        arrowheads: initialPrefs.lineArrowheads ?? true,
    });
    const [activeColor, setActiveColor] = useState<string>(
        initialPrefs.activeColor || MARKER_COLORS[0].hex,
    );
    const [brushSize, setBrushSize] = useState<number>(
        initialPrefs.brushSize || 3.5,
    );
    const [fontFamily, setFontFamily] = useState<FontFamily>(
        initialPrefs.fontFamily || 'Caveat',
    );
    const [gridType, setGridType] = useState<
        'whiteboard' | 'dots' | 'grid' | 'slate'
    >(initialPrefs.gridType || 'whiteboard');
    const [textMode, setTextMode] = useState<TextDiagramMode>(
        isTextDiagramMode(initialPrefs.textMode)
            ? initialPrefs.textMode
            : 'flow',
    );
    const [diagramStyle, setDiagramStyle] = useState<DiagramStyle>(
        isDiagramStyle(initialPrefs.diagramStyle)
            ? initialPrefs.diagramStyle
            : 'sketch',
    );
    // PNG export quality: 1x standard, 2x high (default), 3x ultra, 4x print
    const [pngScale, setPngScale] = useState<number>(
        initialPrefs.pngScale || 2,
    );
    const [activeShape, setActiveShape] = useState<FlowShapeType>(
        initialPrefs.activeShape || 'diamond',
    );

    // Canvas View Transform (Pan & Zoom)
    const [viewTransform, setViewTransform] = useState<ViewTransform>(
        loadInitialViewTransform,
    );

    // Selected Elements (supports single & multiple selection) & Modal editing
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [editingElement, setEditingElement] = useState<BoardElement | null>(
        null,
    );

    // Pending JSON Import modal state (ask Overwrite or Append)
    const [pendingImportData, setPendingImportData] = useState<{
        elements: BoardElement[];
        fileName: string;
    } | null>(null);

    // Derived selected elements
    const selectedElements = useMemo(
        () => elements.filter((el) => selectedIds.includes(el.id)),
        [elements, selectedIds],
    );
    const selectedElement =
        selectedElements.length === 1 ? selectedElements[0] : null;
    const selectedId = selectedElement ? selectedElement.id : null;

    // Presentation / Walkthrough mode state
    const [isWalkthrough, setIsWalkthrough] = useState(false);
    const [walkthroughIndex, setWalkthroughIndex] = useState(0);

    // In-memory Clipboard state & Toast feedback
    const [clipboardElements, setClipboardElements] = useState<BoardElement[]>(
        [],
    );
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const showToast = useCallback((msg: string) => {
        setToastMessage(msg);
        setTimeout(() => {
            setToastMessage((prev) => (prev === msg ? null : prev));
        }, 2400);
    }, []);

    // Sync activeColor when a single element with a color becomes selected (adjusted during render, not in an effect)
    const [colorSyncId, setColorSyncId] = useState<string | null>(null);
    const selectedElementId = selectedElement?.id ?? null;
    if (selectedElementId !== colorSyncId) {
        setColorSyncId(selectedElementId);
        const elColor =
            selectedElement && 'color' in selectedElement
                ? (selectedElement as { color?: string }).color
                : undefined;
        if (elColor) setActiveColor(elColor);
    }

    // Auto-save view transform to localStorage
    useEffect(() => {
        try {
            localStorage.setItem(
                STORAGE_KEYS.VIEW,
                JSON.stringify(viewTransform),
            );
        } catch (err) {
            console.warn('Failed to save viewTransform to localStorage', err);
        }
    }, [viewTransform]);

    // Auto-save user preferences to localStorage (and stamp real changes, so account sync knows which side is newer)
    const prefsLoadedRef = useRef(false);
    useEffect(() => {
        try {
            const next = JSON.stringify({
                gridType,
                diagramStyle,
                textMode,
                pngScale,
                fontFamily,
                arrowStyle,
                cornerCount,
                branchStyle,
                branchArrowheadsOn: branchArrowheads,
                lineDashed: lineStyle.dashed,
                lineArrowheads: lineStyle.arrowheads,
                activeColor,
                brushSize,
                activeShape,
            });
            if (
                prefsLoadedRef.current &&
                next !== localStorage.getItem(STORAGE_KEYS.PREFS)
            )
                setPrefsUpdatedAt(Date.now());
            prefsLoadedRef.current = true;
            localStorage.setItem(STORAGE_KEYS.PREFS, next);
            accountSync.schedulePush();
        } catch (err) {
            console.warn('Failed to save preferences to localStorage', err);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        gridType,
        diagramStyle,
        textMode,
        pngScale,
        fontFamily,
        arrowStyle,
        cornerCount,
        branchStyle,
        branchArrowheads,
        lineStyle,
        activeColor,
        brushSize,
        activeShape,
    ]);

    // ---- Boards + rooms ----
    const elementsRef = useRef(elements);
    const syncedRef = useRef(elements); // what the server has for the current board
    const currentIdRef = useRef(currentBoardId);
    const boardsRef = useRef(boards);
    const readOnlyRef = useRef(false);
    const flushTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
        undefined,
    );
    // One undo step per pointer gesture: while a pointer is down, edits apply live and the history entry is pushed on release
    const gestureRef = useRef<{
        active: boolean;
        start: BoardElement[];
        latest: BoardElement[] | null;
    }>({ active: false, start: [], latest: null });
    const viewsRef = useRef(new Map<string, ViewTransform>());
    const sendRef = useRef<(op: Op) => boolean>(() => false);
    const [showShare, setShowShare] = useState(false);
    const [showAuth, setShowAuth] = useState(false);
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [showMermaid, setShowMermaid] = useState(false);
    // text diagram tool: where the board was clicked (the diagram's top-left); the drawer is open while set
    // `edit`: reopened from a text-diagram group (Edit as text), Update replaces that group
    const [flowInput, setFlowInput] = useState<{
        world: { x: number; y: number };
        edit?: {
            groupId: string;
            mode: TextDiagramMode;
            text: string;
            converted?: boolean;
        };
    } | null>(null);
    const [templateGallery, setTemplateGallery] = useState<
        null | 'insert' | 'new-board'
    >(null);

    // Load a board into the editor (fresh undo history, remembered view)
    const showBoard = useCallback((board: Board) => {
        // drop any throttled flush of the previous board's edits
        clearTimeout(flushTimer.current);
        flushTimer.current = undefined;
        gestureRef.current.latest = null;
        syncedRef.current = board.elements;
        elementsRef.current = board.elements;
        currentIdRef.current = board.id;
        setCurrentBoardId(board.id);
        setElements(board.elements);
        setHist({ list: [board.elements], index: 0 });
        setSelectedIds([]);
        setEditingElement(null);
        setViewTransform(
            viewsRef.current.get(board.id) ??
                computeFitTransform(board.elements) ?? {
                    x: 40,
                    y: 20,
                    scale: 0.88,
                },
        );
    }, []);

    // Send the diff between what the server has and what we have now
    const flushOps = useCallback(() => {
        clearTimeout(flushTimer.current);
        flushTimer.current = undefined;
        const next = elementsRef.current;
        const prev = syncedRef.current;
        if (next === prev) return;
        // unsent ops stay pending (syncedRef not advanced) so the next flush or reconnect retries them
        const boardId = currentIdRef.current;
        const sent: ElementOp[] = [];
        for (const op of diffElements(boardId, prev, next)) {
            if (!sendRef.current(op)) {
                // offline: keep what was sent so far as synced, retry the rest later
                syncedRef.current = applyElementOps(prev, sent);
                return;
            }
            sent.push(op);
        }
        syncedRef.current = next;
    }, []);

    const auth = useAuth();
    const room = useRoom(
        {
            onBoards: (snap) => {
                if (snap.length === 0) return;
                setBoards(snap);
                const cur = snap.find((b) => b.id === currentIdRef.current);
                if (!cur) {
                    showBoard(snap[0]); // also resets elementsRef and cancels the pending flush
                    return;
                }
                // reconnect/resync: replay our unsent edits (local vs what the server last had) on top of the snapshot
                const merged = rebasePending(
                    cur.id,
                    cur.elements,
                    syncedRef.current,
                    elementsRef.current,
                );
                syncedRef.current = cur.elements;
                if (
                    JSON.stringify(merged) !==
                    JSON.stringify(elementsRef.current)
                ) {
                    elementsRef.current = merged;
                    setElements(merged);
                    setHist({ list: [merged], index: 0 });
                }
                if (
                    merged !== cur.elements &&
                    JSON.stringify(merged) !== JSON.stringify(cur.elements)
                ) {
                    flushTimer.current ??= setTimeout(flushOps, 50);
                }
            },
            onOp: (op) => {
                if (isElementOp(op) && op.boardId === currentIdRef.current) {
                    // remote edits never enter the local undo stack, but are patched into it so undo can't drop them
                    syncedRef.current = applyElementOp(syncedRef.current, op);
                    setElements((prev) => applyElementOp(prev, op));
                    setHist((h) => ({
                        ...h,
                        list: h.list.map((snapshot) =>
                            patchExisting(snapshot, op),
                        ),
                    }));
                } else if (
                    op.t === 'board.delete' &&
                    op.boardId === currentIdRef.current
                ) {
                    const rest = applyOp(boardsRef.current, op);
                    setBoards((bs) => applyOp(bs, op));
                    showBoard(rest[0]);
                } else {
                    setBoards((bs) => applyOp(bs, op));
                }
            },
            onLeave: () => {
                const ws = loadLocalWorkspace(loadInitialElements);
                savedBoardsRef.current = new Map(
                    ws.boards.map((b) => [b.id, b]),
                );
                deletedRef.current = ws.deleted ?? {};
                setBoards(ws.boards);
                showBoard(
                    ws.boards.find((b) => b.id === ws.currentBoardId) ??
                        ws.boards[0],
                );
            },
            onMessage: showToast,
        },
        { ready: auth.ready, name: auth.user?.username ?? null },
    );
    const inRoom = !!room.session;

    // Local workspace bookkeeping for account sync: deleted boards, and the last saved copy of each board
    // (a board whose elements or name differ from it gets a fresh updatedAt, which the merge compares).
    const deletedRef = useRef(initialWorkspace.deleted ?? {});
    const savedBoardsRef = useRef(
        new Map(initialWorkspace.boards.map((b) => [b.id, b])),
    );
    const saveLocalRef = useRef(() => {});
    const saveFailedRef = useRef(false);
    const inRoomRef = useRef(inRoom);

    const applyPrefs = (p: FlowboardPrefs) => {
        if (p.gridType) setGridType(p.gridType);
        if (isDiagramStyle(p.diagramStyle)) setDiagramStyle(p.diagramStyle);
        if (isTextDiagramMode(p.textMode)) setTextMode(p.textMode);
        if (p.pngScale) setPngScale(p.pngScale);
        if (p.fontFamily) setFontFamily(p.fontFamily);
        if (p.arrowStyle) setArrowStyle(p.arrowStyle);
        if (p.cornerCount) setCornerCount(p.cornerCount);
        if (p.branchStyle) setBranchStyle(p.branchStyle);
        if (typeof p.branchArrowheadsOn === 'boolean')
            setBranchArrowheads(p.branchArrowheadsOn);
        if (
            typeof p.lineDashed === 'boolean' ||
            typeof p.lineArrowheads === 'boolean'
        ) {
            setLineStyle((s) => ({
                dashed: p.lineDashed ?? s.dashed,
                arrowheads: p.lineArrowheads ?? s.arrowheads,
            }));
        }
        if (p.activeColor) setActiveColor(p.activeColor);
        if (p.brushSize) setBrushSize(p.brushSize);
        if (p.activeShape) setActiveShape(p.activeShape);
    };

    const accountSync = useAccountSync(auth.user?.id ?? null, {
        flushLocal: () => saveLocalRef.current(),
        onPulled: (d: AccountData) => {
            deletedRef.current = d.deleted;
            if (d.prefs) applyPrefs(d.prefs as FlowboardPrefs);
            if (inRoomRef.current) return; // the room stays on screen; the updated local workspace shows on leave
            // keep the live elements (and undo history) when the current board's content didn't change
            const live = elementsRef.current;
            const synced = d.boards.map((b) =>
                b.id === currentIdRef.current &&
                JSON.stringify(b.elements) === JSON.stringify(live)
                    ? { ...b, elements: live }
                    : b,
            );
            savedBoardsRef.current = new Map(synced.map((b) => [b.id, b]));
            setBoards(synced);
            const cur = synced.find((b) => b.id === currentIdRef.current);
            if (!cur || cur.elements !== live) showBoard(cur ?? synced[0]);
        },
        onError: showToast,
    });
    const readOnly = room.session?.role === 'viewer';

    // `boards` holds stale elements for the current board; overlay the live ones
    const liveBoards = useMemo(
        () =>
            boards.map((b) =>
                b.id === currentBoardId && b.elements !== elements
                    ? { ...b, elements }
                    : b,
            ),
        [boards, currentBoardId, elements],
    );

    useEffect(() => {
        elementsRef.current = elements;
        boardsRef.current = liveBoards;
        sendRef.current = room.send;
        readOnlyRef.current = readOnly;
        inRoomRef.current = inRoom;
    });

    // Local workspace persists only while not in a room
    // Debounced so dragging doesn't serialize the whole workspace on every pointer move
    useEffect(() => {
        if (inRoom) {
            saveLocalRef.current = () => {};
            return;
        }
        const save = () => {
            const now = Date.now();
            const stamped = liveBoards.map((b) => {
                const prev = savedBoardsRef.current.get(b.id);
                if (!prev) return b;
                return prev.elements === b.elements && prev.name === b.name
                    ? prev
                    : { ...b, updatedAt: now };
            });
            savedBoardsRef.current = new Map(stamped.map((b) => [b.id, b]));
            const saved = saveLocalWorkspace({
                boards: stamped,
                currentBoardId,
                deleted: deletedRef.current,
            });
            // warn once per failing streak, not on every edit
            if (!saved && !saveFailedRef.current)
                showToast(
                    'Board too large to save in this browser: remove some images or export it',
                );
            saveFailedRef.current = !saved;
            accountSync.schedulePush();
        };
        saveLocalRef.current = save;
        const timer = setTimeout(save, 300);
        window.addEventListener('pagehide', save);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('pagehide', save);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [liveBoards, currentBoardId, inRoom]);

    // Leaving the page (an account page, or back / forward, which remounts the board): save what the debounce still holds
    useEffect(() => () => saveLocalRef.current(), []);

    // Throttle (~50ms) local changes into ops for the room
    const canWrite = room.session?.role === 'editor';
    useEffect(() => {
        if (!canWrite || elements === syncedRef.current || flushTimer.current)
            return;
        flushTimer.current = setTimeout(flushOps, 50);
    }, [elements, canWrite, flushOps]);

    const sendBoardOp = (op: Op) => {
        if (canWrite) room.send(op);
    };

    const handleSwitchBoard = (id: string) => {
        if (id === currentBoardId) return;
        const target = liveBoards.find((b) => b.id === id);
        if (!target) return;
        flushOps();
        viewsRef.current.set(currentBoardId, viewTransform);
        setBoards(liveBoards);
        showBoard(target);
    };

    const handleCreateBoard = () => {
        if (readOnly) return;
        if (liveBoards.length >= MAX_BOARDS) {
            showToast(`Board limit reached (${MAX_BOARDS})`);
            return;
        }
        flushOps();
        viewsRef.current.set(currentBoardId, viewTransform);
        const board = makeBoard(nextBoardName(liveBoards));
        setBoards([...liveBoards, board]);
        sendBoardOp({ t: 'board.create', board });
        showBoard(board);
        setTemplateGallery('new-board');
    };

    const handleDuplicateBoard = (id: string) => {
        const src = liveBoards.find((b) => b.id === id);
        if (!src || readOnly) return;
        if (liveBoards.length >= MAX_BOARDS) {
            showToast(`Board limit reached (${MAX_BOARDS})`);
            return;
        }
        flushOps();
        viewsRef.current.set(currentBoardId, viewTransform);
        const board = makeBoard(`${src.name} copy`, src.elements);
        setBoards([...liveBoards, board]);
        sendBoardOp({ t: 'board.create', board });
        showBoard(board);
    };

    const handleRenameBoard = (id: string, name: string) => {
        if (readOnly) return;
        setBoards(liveBoards.map((b) => (b.id === id ? { ...b, name } : b)));
        sendBoardOp({ t: 'board.rename', boardId: id, name });
    };

    const handleDeleteBoard = (id: string) => {
        if (readOnly || liveBoards.length <= 1) return;
        const rest = liveBoards.filter((b) => b.id !== id);
        if (!inRoom)
            deletedRef.current = { ...deletedRef.current, [id]: Date.now() };
        sendBoardOp({ t: 'board.delete', boardId: id });
        setBoards(rest);
        if (id === currentBoardId) {
            clearTimeout(flushTimer.current);
            flushTimer.current = undefined;
            showBoard(rest[0]);
        }
    };

    const handleCreateRoom = async (name: string) => {
        flushOps();
        await room.create(name, liveBoards);
        showToast('Shared room created');
    };

    // Push element updates to history
    const updateElementsWithHistory = useCallback(
        (changedElements: BoardElement[]) => {
            if (readOnlyRef.current) {
                showToast('View only');
                return;
            }
            // Keep attached connector ends glued to their elements after any move, resize or edit.
            // Mid-gesture only connectors touching changed elements re-route; the rest catch up on release.
            const isGesture = gestureRef.current.active;
            const newElements = syncConnectorAttachments(
                changedElements,
                isGesture ? elementsRef.current : undefined,
            );
            elementsRef.current = newElements;
            setElements(newElements);
            if (isGesture) {
                gestureRef.current.latest = newElements;
                return;
            }
            setHist((h) => {
                const { history: list, index } = pushHistory(
                    h.list,
                    h.index,
                    newElements,
                );
                return { list, index };
            });
        },
        [showToast],
    );

    // Card sizes and anchors are measured on a canvas, so text measured before a web font loads is wrong:
    // once fonts finish loading, re-render elements and re-glue connectors to the real sizes
    const [fontsVersion, setFontsVersion] = useState(0);
    useEffect(() => {
        const onFontsLoaded = () => {
            setFontsVersion((v) => v + 1);
            const els = elementsRef.current;
            const synced = syncConnectorAttachments(els);
            if (synced === els) return;
            // re-gluing isn't an edit: keep the board's updatedAt so account sync doesn't treat it as newer
            const saved = savedBoardsRef.current.get(currentIdRef.current);
            if (saved?.elements === els)
                savedBoardsRef.current.set(saved.id, {
                    ...saved,
                    elements: synced,
                });
            elementsRef.current = synced;
            setElements(synced);
        };
        document.fonts.addEventListener('loadingdone', onFontsLoaded);
        void document.fonts.ready.then(onFontsLoaded);
        return () =>
            document.fonts.removeEventListener('loadingdone', onFontsLoaded);
    }, []);

    // Pointer gestures (drag, resize, rotate, draw, sliders) become a single undo step
    useEffect(() => {
        const begin = () => {
            gestureRef.current = {
                active: true,
                start: elementsRef.current,
                latest: null,
            };
        };
        const end = () => {
            const g = gestureRef.current;
            if (!g.active) return;
            gestureRef.current = { active: false, start: [], latest: null };
            let latest = g.latest;
            if (latest) {
                const synced = syncConnectorAttachments(latest);
                if (synced !== latest) {
                    latest = synced;
                    elementsRef.current = synced;
                    setElements(synced);
                }
            }
            if (
                !latest ||
                latest === g.start ||
                JSON.stringify(latest) === JSON.stringify(g.start)
            )
                return;
            setHist((h) => {
                const { history: list, index } = pushHistory(
                    h.list,
                    h.index,
                    latest,
                );
                return { list, index };
            });
        };
        window.addEventListener('pointerdown', begin, true);
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
        window.addEventListener('blur', end);
        return () => {
            window.removeEventListener('pointerdown', begin, true);
            window.removeEventListener('pointerup', end);
            window.removeEventListener('pointercancel', end);
            window.removeEventListener('blur', end);
        };
    }, []);

    // Color change handler that recolors selected elements if any
    const handleActiveColorChange = useCallback(
        (newColor: string) => {
            setActiveColor(newColor);
            if (selectedIds.length > 0) {
                updateElementsWithHistory(
                    elements.map((el) => {
                        if (selectedIds.includes(el.id)) {
                            return { ...el, color: newColor };
                        }
                        return el;
                    }),
                );
            }
        },
        [selectedIds, elements, updateElementsWithHistory],
    );

    // Background fill change handler for cards and shapes
    const handleElementBgFillChange = useCallback(
        (newBgFill: string) => {
            if (selectedIds.length > 0) {
                updateElementsWithHistory(
                    elements.map((el) => {
                        if (selectedIds.includes(el.id)) {
                            if (el.type === 'card') {
                                return { ...el, bgFill: newBgFill };
                            } else if (el.type === 'shape') {
                                return { ...el, fillColor: newBgFill };
                            }
                        }
                        return el;
                    }),
                );
            }
        },
        [selectedIds, elements, updateElementsWithHistory],
    );

    // Undo / Redo
    const handleUndo = useCallback(() => {
        if (historyIndex > 0) {
            const nextIndex = historyIndex - 1;
            setHist((h) => ({ ...h, index: nextIndex }));
            setElements(history[nextIndex]);
            setSelectedIds([]);
        }
    }, [historyIndex, history]);

    const handleRedo = useCallback(() => {
        if (historyIndex < history.length - 1) {
            const nextIndex = historyIndex + 1;
            setHist((h) => ({ ...h, index: nextIndex }));
            setElements(history[nextIndex]);
            setSelectedIds([]);
        }
    }, [historyIndex, history]);

    // Clear Canvas
    const handleClear = () => {
        if (readOnly) return;
        if (window.confirm('Clear the entire whiteboard canvas?')) {
            updateElementsWithHistory([]);
            setSelectedIds([]);
            showToast(
                inRoom
                    ? 'Whiteboard cleared (synced to room)'
                    : 'Whiteboard cleared (saved to local storage)',
            );
        }
    };

    // Auto-fit all elements cleanly to full viewport without cropping
    const fitToElements = useCallback(
        (els: BoardElement[] = elements) => {
            const next = computeFitTransform(els);
            if (next) setViewTransform(next);
        },
        [elements],
    );

    // Load the sample flow
    // Zoom controls
    const handleZoomIn = () => {
        setViewTransform((prev) => ({
            ...prev,
            scale: Math.min(3.5, prev.scale * 1.2),
        }));
    };

    const handleZoomOut = () => {
        setViewTransform((prev) => ({
            ...prev,
            scale: Math.max(0.2, prev.scale / 1.2),
        }));
    };

    const handleResetZoom = () => {
        fitToElements();
    };

    // Delete selected
    const handleDeleteSelected = useCallback(() => {
        if (selectedIds.length === 0) return;
        // locked elements stay (and stay selected)
        const removable = new Set(
            elements
                .filter((el) => selectedIds.includes(el.id) && !el.locked)
                .map((el) => el.id),
        );
        if (removable.size === 0) {
            showToast('Locked: unlock first (Cmd+Shift+K)');
            return;
        }
        updateElementsWithHistory(
            elements.filter((el) => !removable.has(el.id)),
        );
        setSelectedIds(selectedIds.filter((id) => !removable.has(id)));
        showToast(
            `Deleted ${removable.size} element${removable.size > 1 ? 's' : ''}`,
        );
    }, [selectedIds, elements, updateElementsWithHistory, showToast]);

    // Copy selected elements
    const handleCopy = useCallback(async () => {
        const toCopy = elements.filter((el) => selectedIds.includes(el.id));
        if (toCopy.length === 0) {
            showToast('Select element(s) first to copy');
            return;
        }
        setClipboardElements(toCopy);
        await copyElementsToClipboard(toCopy);
        showToast(
            `Copied ${toCopy.length} element${toCopy.length > 1 ? 's' : ''} (Cmd+V to paste)`,
        );
    }, [selectedIds, elements, showToast]);

    // Cut selected elements
    const handleCut = useCallback(async () => {
        const toCut = elements.filter(
            (el) => selectedIds.includes(el.id) && !el.locked,
        );
        if (toCut.length === 0) return;
        setClipboardElements(toCut);
        await copyElementsToClipboard(toCut);
        const cut = new Set(toCut.map((el) => el.id));
        updateElementsWithHistory(elements.filter((el) => !cut.has(el.id)));
        setSelectedIds(selectedIds.filter((id) => !cut.has(id)));
        showToast(`Cut ${toCut.length} element${toCut.length > 1 ? 's' : ''}`);
    }, [selectedIds, elements, updateElementsWithHistory, showToast]);

    // Paste elements
    // `pastedText`: clipboard text from a paste event; without it (toolbar Paste button) the clipboard is read directly
    const handlePaste = useCallback(
        async (pastedText?: string) => {
            let newElements: BoardElement[] | null = null;

            // Try reading system clipboard
            try {
                const text =
                    pastedText ??
                    (navigator.clipboard?.readText
                        ? await navigator.clipboard.readText()
                        : '');
                if (text) {
                    // pasted JSON is untrusted: keep only valid elements (same check as imports and the server)
                    const pasted = parsePastedElements(
                        text,
                        fontFamily,
                        activeColor,
                    );
                    newElements = pasted ? cleanElements(pasted) : null;
                }
            } catch {
                // Permission blocked or unfocused; fall back to internal clipboard
            }

            if (
                (!newElements || newElements.length === 0) &&
                clipboardElements.length > 0
            ) {
                newElements = cloneElementsWithOffset(clipboardElements, 30);
            }

            if (newElements && newElements.length > 0) {
                updateElementsWithHistory([...elements, ...newElements]);
                setSelectedIds(newElements.map((el) => el.id));
                showToast(
                    `Pasted ${newElements.length} element${newElements.length > 1 ? 's' : ''}`,
                );
            } else {
                showToast('Clipboard is empty (Select & Cmd+C to copy)');
            }
        },
        [
            elements,
            clipboardElements,
            fontFamily,
            activeColor,
            updateElementsWithHistory,
            showToast,
        ],
    );

    // Duplicate elements
    const handleDuplicate = useCallback(() => {
        const toDup = elements.filter((el) => selectedIds.includes(el.id));
        if (toDup.length === 0) return;
        const clones = cloneElementsWithOffset(toDup, 30);
        updateElementsWithHistory([...elements, ...clones]);
        setSelectedIds(clones.map((c) => c.id));
        showToast(
            `Duplicated ${toDup.length} element${toDup.length > 1 ? 's' : ''}`,
        );
    }, [selectedIds, elements, updateElementsWithHistory, showToast]);

    // Group selected elements (Cmd+G)
    const handleGroup = useCallback(() => {
        if (selectedIds.length < 2) {
            showToast(
                'Select 2 or more elements to group (Shift+Click or drag box)',
            );
            return;
        }
        const newGroupId = `group-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
        const existingGroupCount = new Set(
            elements.map((el) => el.groupId).filter(Boolean),
        ).size;
        const defaultLabel = `Group ${existingGroupCount + 1}`;
        const defaultBgFill = 'rgba(99, 102, 241, 0.08)';
        const defaultColor = '#6366f1';
        const defaultBorderStyle = 'dashed' as const;
        // regrouping one text diagram (e.g. Cmd+G on it, or after an ungroup) keeps its text, so it stays editable as text
        const picked = elements.filter((el) => selectedIds.includes(el.id));
        const src = picked[0]?.groupSource;
        const keepSource =
            src &&
            picked.every(
                (el) =>
                    el.groupSource?.text === src.text &&
                    el.groupSource?.mode === src.mode,
            )
                ? src
                : undefined;

        const updated = elements.map((el) => {
            if (selectedIds.includes(el.id)) {
                return {
                    ...el,
                    groupId: newGroupId,
                    groupLabel: defaultLabel,
                    groupBgFill: defaultBgFill,
                    groupColor: defaultColor,
                    groupBorderStyle: defaultBorderStyle,
                    groupSource: keepSource, // a group of mixed things is no longer a text diagram
                };
            }
            return el;
        });
        updateElementsWithHistory(updated);
        showToast(`Created ${defaultLabel} container (Cmd+G)`);
    }, [selectedIds, elements, updateElementsWithHistory, showToast]);

    // Ungroup selected elements (Cmd+Shift+G)
    const handleUngroup = useCallback(() => {
        const selectedGroupIds = new Set<string>();
        elements.forEach((el) => {
            if (selectedIds.includes(el.id) && el.groupId) {
                selectedGroupIds.add(el.groupId);
            }
        });

        if (selectedGroupIds.size === 0) {
            showToast('Selected elements are not grouped');
            return;
        }

        const updated = elements.map((el) => {
            if (el.groupId && selectedGroupIds.has(el.groupId)) {
                const copy = { ...el };
                delete copy.groupId;
                delete copy.groupLabel;
                delete copy.groupBgFill;
                delete copy.groupColor;
                delete copy.groupBorderStyle;
                // groupSource stays: grouping these elements again brings "Edit as text" back
                return copy;
            }
            return el;
        });
        updateElementsWithHistory(updated);
        showToast(
            `Ungrouped element${selectedGroupIds.size > 1 ? 's' : ''} (Cmd+Shift+G)`,
        );
    }, [selectedIds, elements, updateElementsWithHistory, showToast]);

    // Update Group Label
    const handleUpdateGroupLabel = useCallback(
        (groupId: string, newLabel: string) => {
            const trimmed = newLabel.trim();
            if (!trimmed) return;
            updateElementsWithHistory(
                elements.map((el) => {
                    if (el.groupId === groupId) {
                        return { ...el, groupLabel: trimmed };
                    }
                    return el;
                }),
            );
            showToast(`Renamed group to "${trimmed}"`);
        },
        [elements, updateElementsWithHistory, showToast],
    );

    // Update Group Background Fill & Accent Color
    const handleUpdateGroupBgFill = useCallback(
        (groupId: string, bgFill: string, color?: string) => {
            updateElementsWithHistory(
                elements.map((el) => {
                    if (el.groupId === groupId) {
                        return {
                            ...el,
                            groupBgFill: bgFill,
                            ...(color ? { groupColor: color } : {}),
                        };
                    }
                    return el;
                }),
            );
        },
        [elements, updateElementsWithHistory],
    );

    // Update Group Border Style
    const handleUpdateGroupBorderStyle = useCallback(
        (groupId: string, borderStyle: 'solid' | 'dashed' | 'none') => {
            updateElementsWithHistory(
                elements.map((el) => {
                    if (el.groupId === groupId) {
                        return { ...el, groupBorderStyle: borderStyle };
                    }
                    return el;
                }),
            );
        },
        [elements, updateElementsWithHistory],
    );

    // Layer ordering
    const handleBringToFront = useCallback(() => {
        if (selectedIds.length === 0) return;
        const reordered = bringToFront(elements, selectedIds);
        updateElementsWithHistory(reordered);
        showToast('Moved to top');
    }, [elements, selectedIds, updateElementsWithHistory, showToast]);

    const handleSendToBack = useCallback(() => {
        if (selectedIds.length === 0) return;
        const reordered = sendToBack(elements, selectedIds);
        updateElementsWithHistory(reordered);
        showToast('Moved to bottom');
    }, [elements, selectedIds, updateElementsWithHistory, showToast]);

    const handleBringForward = useCallback(() => {
        if (selectedIds.length === 0) return;
        const reordered = bringForward(elements, selectedIds);
        updateElementsWithHistory(reordered);
        showToast('Brought forward');
    }, [elements, selectedIds, updateElementsWithHistory, showToast]);

    const handleSendBackward = useCallback(() => {
        if (selectedIds.length === 0) return;
        const reordered = sendBackward(elements, selectedIds);
        updateElementsWithHistory(reordered);
        showToast('Sent backward');
    }, [elements, selectedIds, updateElementsWithHistory, showToast]);

    // Multi-element alignment & distribution
    const handleAlign = useCallback(
        (action: AlignActionType) => {
            if (selectedIds.length < 2) return;
            const aligned = alignElements(elements, selectedIds, action);
            updateElementsWithHistory(aligned);

            const labels: Record<AlignActionType, string> = {
                left: 'Aligned Left',
                center: 'Aligned Center',
                right: 'Aligned Right',
                top: 'Aligned Top',
                middle: 'Aligned Middle',
                bottom: 'Aligned Bottom',
                'distribute-h': 'Distributed Horizontally',
                'distribute-v': 'Distributed Vertically',
            };
            showToast(labels[action] || 'Aligned');
        },
        [elements, selectedIds, updateElementsWithHistory, showToast],
    );

    // Update connector style (straight, orthogonal corner, curved)
    const handleUpdateConnectorStyle = useCallback(
        (
            style: 'straight' | 'orthogonal' | 'curved',
            cornerMode?: 'auto' | 'horizontal-first' | 'vertical-first',
        ) => {
            if (selectedIds.length > 0) {
                const ids = new Set(selectedIds);
                updateElementsWithHistory(
                    elements.map((el) => {
                        if (ids.has(el.id) && el.type === 'arrow') {
                            return {
                                ...el,
                                style,
                                cornerMode:
                                    cornerMode !== undefined
                                        ? cornerMode
                                        : (el as any).cornerMode || 'auto',
                            };
                        }
                        return el;
                    }),
                );
                showToast(
                    `Arrow style: ${style === 'orthogonal' ? 'Corner' : style}`,
                );
            }
        },
        [selectedIds, elements, updateElementsWithHistory, showToast],
    );

    // Update connector corner count (auto, 1, 2, 3)
    // Dashed / arrowhead for the selected arrow; also becomes the default for new arrows (like corner count)
    const handleUpdateConnectorLine = useCallback(
        (patch: ArrowLinePatch) => {
            // the arrow tool remembers only dashed / arrowhead for new arrows
            const pref: Partial<LineStyle> = {};
            if (patch.dashed !== undefined) pref.dashed = patch.dashed;
            if (patch.arrowheads !== undefined)
                pref.arrowheads = patch.arrowheads;
            if (Object.keys(pref).length)
                setLineStyle((s) => ({ ...s, ...pref }));
            if (!selectedId) return;
            updateElementsWithHistory(
                elements.map((el) => {
                    if (el.id !== selectedId || el.type !== 'arrow') return el;
                    let next = { ...el };
                    if (patch.dashed !== undefined) {
                        next.dashed = patch.dashed || undefined;
                        next.linePattern = undefined;
                    }
                    if (patch.arrowheads !== undefined)
                        next.showArrowheads = patch.arrowheads
                            ? undefined
                            : false;
                    next = applyArrowStyle(next, patch);
                    if (patch.flip) next = flipConnector(next);
                    return next;
                }),
            );
        },
        [selectedId, elements, updateElementsWithHistory],
    );

    const handleUpdateConnectorCornerCount = useCallback(
        (count: 'auto' | 1 | 2 | 3) => {
            setCornerCount(count);
            if (selectedId) {
                updateElementsWithHistory(
                    elements.map((el) => {
                        if (
                            el.id === selectedId &&
                            (el.type === 'arrow' || el.type === 'branch')
                        ) {
                            return {
                                ...el,
                                style: 'orthogonal',
                                cornerCount: count,
                                cornerWaypoints: undefined, // clear manual drag overrides so new count creates fresh layout
                            };
                        }
                        return el;
                    }),
                );
                showToast(`Corners: ${count}`);
            }
        },
        [selectedId, elements, updateElementsWithHistory, showToast],
    );

    // Update branch style (branch-split, branch-brace, branch-tree) and arrowheads
    const handleUpdateBranchStyle = useCallback(
        (style: BranchStyle, showArrowheads?: boolean) => {
            setBranchStyle(style);
            if (showArrowheads !== undefined) {
                setBranchArrowheads(showArrowheads);
            }
            if (selectedId) {
                updateElementsWithHistory(
                    elements.map((el) => {
                        if (el.id === selectedId && el.type === 'branch') {
                            const conn = el as ConnectorElement;
                            return {
                                ...conn,
                                branchStyle: style,
                                showArrowheads:
                                    showArrowheads !== undefined
                                        ? showArrowheads
                                        : conn.showArrowheads,
                            };
                        }
                        return el;
                    }),
                );
                const label =
                    style === 'branch-split'
                        ? 'Fork'
                        : style === 'branch-brace'
                          ? 'Brace {'
                          : 'Tree ├';
                showToast(`Branch: ${label}`);
            }
        },
        [selectedId, elements, updateElementsWithHistory, showToast],
    );

    // Update connector connection text label (middle of arrow)
    const handleUpdateConnectorLabel = useCallback(
        (label: string) => {
            if (selectedId) {
                updateElementsWithHistory(
                    elements.map((el) => {
                        if (
                            el.id === selectedId &&
                            (el.type === 'arrow' || el.type === 'branch')
                        ) {
                            return {
                                ...el,
                                label,
                            };
                        }
                        return el;
                    }),
                );
            }
        },
        [selectedId, elements, updateElementsWithHistory],
    );

    // Add another branch arm to selected branch element
    const handleAddBranchTarget = useCallback(() => {
        if (!selectedId) return;
        updateElementsWithHistory(
            elements.map((el) => {
                if (el.id === selectedId && el.type === 'branch') {
                    const conn = el as ConnectorElement;
                    const targets = [
                        ...(conn.branchTargets || [conn.endPoint]),
                    ];
                    const lastTarget =
                        targets[targets.length - 1] || conn.endPoint;
                    const prevTarget =
                        targets.length >= 2
                            ? targets[targets.length - 2]
                            : conn.startPoint;

                    // Calculate offset direction based on spacing of existing targets
                    const dy = lastTarget.y - prevTarget.y || 50;
                    const newTarget = {
                        x: lastTarget.x,
                        y: lastTarget.y + (Math.abs(dy) > 10 ? dy : 50),
                    };
                    targets.push(newTarget);
                    return {
                        ...conn,
                        branchTargets: targets,
                    };
                }
                return el;
            }),
        );
        showToast('Branch arm added');
    }, [selectedId, elements, updateElementsWithHistory, showToast]);

    // Insert a template centred in the viewport (one undoable change); `fit` zooms to it (new boards)
    const handleInsertTemplate = useCallback(
        (template: BoardTemplate, fit = false) => {
            if (readOnly) return;
            const built = template.build({
                x:
                    (window.innerWidth / 2 - viewTransform.x) /
                    viewTransform.scale,
                y:
                    (window.innerHeight / 2 - viewTransform.y) /
                    viewTransform.scale,
            });
            updateElementsWithHistory([...elements, ...built]);
            setSelectedIds(built.map((el) => el.id));
            if (fit) fitToElements(built);
            showToast(`Inserted ${template.name}`);
        },
        [
            readOnly,
            elements,
            viewTransform,
            updateElementsWithHistory,
            fitToElements,
            showToast,
        ],
    );

    // Save the selection to "My templates" (asks for a name)
    const handleSaveAsTemplate = useCallback(
        (els: BoardElement[]) => {
            if (!els.length) return;
            const suggested =
                els.find((e) => e.groupLabel)?.groupLabel ||
                (
                    els.find((e) => e.type === 'artboard') as
                        | { name?: string }
                        | undefined
                )?.name ||
                'My template';
            void requestRename({
                title: 'Save as template',
                label: 'Template name',
                value: suggested,
            }).then((name) => {
                if (!name) return;
                const saved = saveMyTemplate(name, els);
                showToast(
                    saved
                        ? `Saved “${saved.name}” to My templates`
                        : 'Template limit reached: delete some in Templates → My templates',
                );
            });
        },
        [showToast],
    );

    // saved templates sync with the account like boards
    useEffect(
        () => subscribeMyTemplates(() => accountSync.schedulePush()),
        [accountSync],
    );
    // so do docs, tasks and meeting notes
    useEffect(
        () => subscribeNotes(() => accountSync.schedulePush()),
        [accountSync],
    );

    // Account menu → Docs / Tasks / Meeting notes pages: save the board first (this view unmounts)
    const handleOpenSection = useCallback((s: WorkspaceSection) => {
        saveLocalRef.current();
        openSection(s);
    }, []);

    // Auto-layout the selection (2+ nodes) or the whole board, then fit the view
    const handleAutoLayout = useCallback(
        (dir: LayoutDirection = 'TB') => {
            if (readOnly) return;
            const laidOut = autoLayout(elements, selectedIds, dir);
            if (laidOut === elements) return;
            updateElementsWithHistory(laidOut);
            fitToElements(laidOut);
            showToast('Auto-layout applied');
        },
        [
            readOnly,
            elements,
            selectedIds,
            updateElementsWithHistory,
            fitToElements,
            showToast,
        ],
    );

    // ---- Images: toolbar picker, drag & drop, paste (image files or SVG markup) ----
    const imageInputRef = useRef<HTMLInputElement>(null);

    /** Place images centred on `at` (world point; default: centre of the view), cascading when several. */
    const insertImages = useCallback(
        (images: ImportedImage[], at?: { x: number; y: number }) => {
            if (readOnly || images.length === 0) return;
            const center = at ?? {
                x:
                    (window.innerWidth / 2 - viewTransform.x) /
                    viewTransform.scale,
                y:
                    (window.innerHeight / 2 - viewTransform.y) /
                    viewTransform.scale,
            };
            const added: BoardElement[] = images.map((img, i) => ({
                id: newId('image'),
                type: 'image',
                x: Math.round(center.x - img.width / 2 + i * 24),
                y: Math.round(center.y - img.height / 2 + i * 24),
                width: img.width,
                height: img.height,
                src: img.src,
                name: img.name,
            }));
            updateElementsWithHistory([...elements, ...added]);
            setSelectedIds(added.map((el) => el.id));
            setActiveTool('select');
            showToast(
                added.length === 1
                    ? `Added ${images[0].name}`
                    : `Added ${added.length} images`,
            );
        },
        [
            readOnly,
            elements,
            viewTransform,
            updateElementsWithHistory,
            showToast,
        ],
    );

    const handleImageFiles = useCallback(
        async (files: File[], at?: { x: number; y: number }) => {
            if (readOnly) return;
            const results = await Promise.allSettled(
                files.filter(isImageFile).map(fileToImage),
            );
            const ok = results.flatMap((r) =>
                r.status === 'fulfilled' ? [r.value] : [],
            );
            const failed = results.find(
                (r): r is PromiseRejectedResult => r.status === 'rejected',
            );
            insertImages(ok, at);
            if (failed)
                showToast(
                    failed.reason instanceof ImageImportError
                        ? failed.reason.message
                        : 'Could not add that image',
                );
        },
        [readOnly, insertImages, showToast],
    );

    /**
     * Diagram text (text flow or Mermaid) -> editable diagram, centred in the view, or with its top-left at `at`
     * (flow text tool click). Throws MermaidError when it can't be read.
     */
    const insertMermaid = useCallback(
        (
            code: string,
            at?: { x: number; y: number },
            mode: TextDiagramMode = 'flow',
            replaceGroupId?: string,
        ) => {
            if (readOnly) return;
            const {
                kind,
                elements: parsed,
                skipped,
            } = parseTextDiagram(code, fontFamily, mode);
            const boxOf = (els: BoardElement[]) => {
                const boxes = els
                    .map(getElementBox)
                    .filter((b): b is NonNullable<typeof b> => !!b);
                return {
                    minX: Math.min(...boxes.map((b) => b.x)),
                    maxX: Math.max(...boxes.map((b) => b.x + b.width)),
                    minY: Math.min(...boxes.map((b) => b.y)),
                    maxY: Math.max(...boxes.map((b) => b.y + b.height)),
                };
            };
            const { minX, maxX, minY, maxY } = boxOf(parsed);
            // updating a text group: same place, same group (name and colours kept), its old shapes replaced
            const old = replaceGroupId
                ? elements.filter((el) => el.groupId === replaceGroupId)
                : [];
            const keep = old[0];
            const anchor = old.length
                ? (() => {
                      const b = boxOf(old);
                      return { x: b.minX, y: b.minY };
                  })()
                : at;
            const cx =
                (window.innerWidth / 2 - viewTransform.x) / viewTransform.scale;
            const cy =
                (window.innerHeight / 2 - viewTransform.y) /
                viewTransform.scale;
            const moved = anchor
                ? relocateWithFreshIds(
                      parsed,
                      Math.round(anchor.x - minX),
                      Math.round(anchor.y - minY),
                  )
                : relocateWithFreshIds(
                      parsed,
                      Math.round(cx - (minX + maxX) / 2),
                      Math.round(cy - (minY + maxY) / 2),
                  );
            // one group per diagram, carrying its text so it can be edited as text again
            const group = {
                groupId: keep?.groupId ?? newId('group'),
                groupLabel: keep?.groupLabel ?? getTextMode(mode).label,
                groupBgFill: keep
                    ? keep.groupBgFill
                    : 'rgba(99, 102, 241, 0.04)',
                groupColor: keep ? keep.groupColor : '#6366f1',
                groupBorderStyle: keep
                    ? keep.groupBorderStyle
                    : ('dashed' as const),
                groupSource: { mode, text: code },
            };
            const placed = moved.map(
                (el) => ({ ...el, ...group }) as BoardElement,
            );
            const rest = old.length
                ? elements.filter((el) => el.groupId !== replaceGroupId)
                : elements;
            updateElementsWithHistory([...rest, ...placed]);
            setSelectedIds(placed.map((el) => el.id));
            setActiveTool('select');
            if (!anchor) fitToElements(placed);
            const nodes = placed.filter(
                (el) => el.type !== 'arrow' && el.type !== 'text',
            ).length;
            const name = {
                flowchart: 'flowchart',
                sequence: 'sequence diagram',
                state: 'state diagram',
                er: 'ER diagram',
                class: 'class diagram',
                mindmap: 'mindmap',
                text: 'diagram',
            }[kind];
            showToast(
                old.length
                    ? `Updated ${group.groupLabel}: ${nodes} shape${nodes === 1 ? '' : 's'}`
                    : `Imported ${name}: ${nodes} shape${nodes === 1 ? '' : 's'}${skipped ? ` (${skipped} unsupported line${skipped === 1 ? '' : 's'} skipped)` : ''}`,
            );
        },
        [
            readOnly,
            fontFamily,
            viewTransform,
            elements,
            updateElementsWithHistory,
            fitToElements,
            showToast,
        ],
    );

    /**
     * A group as text: the text it was made from (every member still carries the same one), else, for a
     * hand-made group, its shapes and arrows written as flow text (`converted`).
     */
    const groupTextSource = useCallback(
        (
            groupId: string,
        ): {
            mode: TextDiagramMode;
            text: string;
            converted?: boolean;
        } | null => {
            const members = elements.filter((el) => el.groupId === groupId);
            const src = members[0]?.groupSource;
            if (
                src &&
                isTextDiagramMode(src.mode) &&
                members.every(
                    (el) =>
                        el.groupSource?.text === src.text &&
                        el.groupSource?.mode === src.mode,
                )
            ) {
                return { mode: src.mode, text: src.text };
            }
            // no saved text: read a page layout back from its wireframe, else write the shapes and arrows as a flow
            const layout = layoutElementsToText(members);
            if (layout) return { ...layout, converted: true };
            const text = elementsToFlowText(members);
            return text ? { mode: 'flow', text, converted: true } : null;
        },
        [elements],
    );

    const editGroupAsText = useCallback(
        (groupId: string) => {
            const src = groupTextSource(groupId);
            if (!src || readOnly) return;
            setFlowInput({
                world: { x: 0, y: 0 },
                edit: {
                    groupId,
                    mode: src.mode,
                    text: src.text,
                    converted: src.converted,
                },
            });
        },
        [groupTextSource, readOnly],
    );

    // Paste: image files and SVG markup become images; anything else goes to the element paste
    useEffect(() => {
        const onPaste = (e: ClipboardEvent) => {
            const t = e.target as HTMLElement | null;
            if (
                t instanceof HTMLInputElement ||
                t instanceof HTMLTextAreaElement ||
                t?.isContentEditable
            )
                return;
            if (readOnly) return;
            e.preventDefault();
            const files = Array.from(e.clipboardData?.files ?? []).filter(
                isImageFile,
            );
            const text = e.clipboardData?.getData('text/plain') ?? '';
            if (files.length) {
                void handleImageFiles(files);
            } else if (detectMermaid(text) || looksLikeFlowPaste(text)) {
                try {
                    insertMermaid(text);
                } catch (err) {
                    showToast(`Diagram text: ${(err as Error).message}`);
                }
            } else if (looksLikeSvg(text)) {
                try {
                    insertImages([svgToImage(text)]);
                } catch (err) {
                    showToast(
                        err instanceof ImageImportError
                            ? err.message
                            : 'Could not add that SVG',
                    );
                }
            } else {
                void handlePaste(text);
            }
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [
        readOnly,
        handleImageFiles,
        insertImages,
        insertMermaid,
        handlePaste,
        showToast,
    ]);

    // ---- Lock, nudge, quick connect, zoom to 100% ----
    const handleToggleLock = useCallback(() => {
        if (readOnly) return;
        const sel = elements.filter((el) => selectedIds.includes(el.id));
        if (sel.length === 0) return;
        const lock = !sel.every((el) => el.locked);
        updateElementsWithHistory(
            elements.map((el) =>
                selectedIds.includes(el.id)
                    ? { ...el, locked: lock || undefined }
                    : el,
            ),
        );
        showToast(
            `${lock ? 'Locked' : 'Unlocked'} ${sel.length} element${sel.length > 1 ? 's' : ''}`,
        );
    }, [readOnly, elements, selectedIds, updateElementsWithHistory, showToast]);

    const handleNudge = useCallback(
        (dx: number, dy: number) => {
            const ids = new Set(
                elements
                    .filter((el) => selectedIds.includes(el.id) && !el.locked)
                    .map((el) => el.id),
            );
            if (readOnly || ids.size === 0) return;
            const p = (pt: { x: number; y: number }) => ({
                x: pt.x + dx,
                y: pt.y + dy,
            });
            updateElementsWithHistory(
                elements.map((el): BoardElement => {
                    if (!ids.has(el.id)) return el;
                    if (el.type === 'stroke')
                        return { ...el, points: el.points.map(p) };
                    if (el.type === 'arrow' || el.type === 'branch') {
                        return {
                            ...el,
                            startPoint: p(el.startPoint),
                            endPoint: p(el.endPoint),
                            branchTargets: el.branchTargets?.map(p),
                            cornerWaypoint:
                                el.cornerWaypoint && p(el.cornerWaypoint),
                            cornerWaypoints: el.cornerWaypoints?.map(p),
                        };
                    }
                    return 'x' in el
                        ? { ...el, x: el.x + dx, y: el.y + dy }
                        : el;
                }),
            );
        },
        [readOnly, elements, selectedIds, updateElementsWithHistory],
    );

    const handleQuickConnect = useCallback(
        (sourceId: string, dir: QuickDir) => {
            if (readOnly) return;
            const res = quickConnect(elements, sourceId, dir, {
                style: arrowStyle,
                strokeWidth: 2.5,
                line: lineStyle,
            });
            if (!res) return;
            updateElementsWithHistory(res.elements);
            setSelectedIds([res.nodeId]);
        },
        [readOnly, elements, arrowStyle, lineStyle, updateElementsWithHistory],
    );

    // 100% around the centre of the screen
    const zoomTo100 = useCallback(() => {
        setViewTransform((prev) => {
            const cx = window.innerWidth / 2;
            const cy = window.innerHeight / 2;
            return {
                x: cx - (cx - prev.x) / prev.scale,
                y: cy - (cy - prev.y) / prev.scale,
                scale: 1,
            };
        });
    }, []);

    // Global Keyboard Shortcuts (Cmd+C, Cmd+X, Cmd+D, Cmd+Z, Cmd+Y; Cmd+V is the paste event above)
    useEffect(() => {
        const handleGlobalKeyDown = (e: KeyboardEvent) => {
            // Never intercept inside text inputs or textareas
            if (
                e.target instanceof HTMLInputElement ||
                e.target instanceof HTMLTextAreaElement
            ) {
                return;
            }

            const isCmdOrCtrl = e.metaKey || e.ctrlKey;
            // an open editor or dialog owns the keyboard
            if (editingElement || showShortcuts) return;
            const ARROWS: Record<string, [number, number, QuickDir]> = {
                ArrowUp: [0, -1, 'up'],
                ArrowDown: [0, 1, 'down'],
                ArrowLeft: [-1, 0, 'left'],
                ArrowRight: [1, 0, 'right'],
            };
            const arrow = ARROWS[e.key];

            if (isCmdOrCtrl && arrow) {
                // Cmd+Arrow: quick connect from the one selected node
                e.preventDefault();
                if (selectedIds.length === 1)
                    handleQuickConnect(selectedIds[0], arrow[2]);
                return;
            }
            if (
                isCmdOrCtrl &&
                (e.key === '=' ||
                    e.key === '+' ||
                    e.key === '-' ||
                    e.key === '_' ||
                    e.key === '0')
            ) {
                e.preventDefault(); // instead of browser page zoom
                if (e.key === '0') zoomTo100();
                else if (e.key === '-' || e.key === '_') handleZoomOut();
                else handleZoomIn();
                return;
            }
            if (isCmdOrCtrl && e.shiftKey && (e.key === 'k' || e.key === 'K')) {
                e.preventDefault();
                handleToggleLock();
                return;
            }
            if (!isCmdOrCtrl && !e.altKey) {
                if (arrow && selectedIds.length > 0) {
                    e.preventDefault();
                    const step = e.shiftKey ? 10 : 1;
                    handleNudge(arrow[0] * step, arrow[1] * step);
                    return;
                }
                if (e.key === 'Enter' && selectedIds.length > 1 && !readOnly) {
                    const sel = elements.filter((x) =>
                        selectedIds.includes(x.id),
                    );
                    const gid = sel[0]?.groupId;
                    const whole =
                        gid &&
                        sel.every((x) => x.groupId === gid) &&
                        elements.filter((x) => x.groupId === gid).length ===
                            sel.length;
                    if (
                        whole &&
                        groupTextSource(gid) &&
                        !groupTextSource(gid)!.converted
                    ) {
                        e.preventDefault();
                        editGroupAsText(gid);
                        return;
                    }
                }
                if (
                    e.key === 'Enter' &&
                    selectedIds.length === 1 &&
                    !readOnly
                ) {
                    const el = elements.find((x) => x.id === selectedIds[0]);
                    if (el && el.type !== 'image' && el.type !== 'artboard') {
                        e.preventDefault();
                        setEditingElement(el);
                    }
                    return;
                }
                if (
                    (e.key === 'i' || e.key === 'I') &&
                    !e.shiftKey &&
                    !readOnly
                ) {
                    imageInputRef.current?.click();
                    return;
                }
                if (e.key === '?') {
                    setShowShortcuts(true);
                    return;
                }
                if (
                    e.shiftKey &&
                    (e.code === 'Digit1' || e.code === 'Digit2')
                ) {
                    e.preventDefault();
                    const target =
                        e.code === 'Digit1'
                            ? elements
                            : elements.filter((el) =>
                                  selectedIds.includes(el.id),
                              );
                    if (target.length) fitToElements(target);
                    return;
                }
            }

            if (isCmdOrCtrl) {
                if (e.key === 'a' || e.key === 'A') {
                    e.preventDefault();
                    setSelectedIds(elements.map((el) => el.id));
                    showToast(`Selected all ${elements.length} elements`);
                } else if (e.key === 'c' || e.key === 'C') {
                    e.preventDefault();
                    void handleCopy();
                } else if (e.key === 'x' || e.key === 'X') {
                    e.preventDefault();
                    void handleCut();
                } else if (e.key === 'd' || e.key === 'D') {
                    e.preventDefault();
                    handleDuplicate();
                } else if (e.key === 'g' || e.key === 'G') {
                    e.preventDefault();
                    if (e.shiftKey) {
                        handleUngroup();
                    } else {
                        handleGroup();
                    }
                } else if (e.key === 'z' || e.key === 'Z') {
                    e.preventDefault();
                    if (e.shiftKey) {
                        handleRedo();
                    } else {
                        handleUndo();
                    }
                } else if (e.key === 'y' || e.key === 'Y') {
                    e.preventDefault();
                    handleRedo();
                } else if (e.key === ']' || e.key === '}') {
                    e.preventDefault();
                    handleBringToFront();
                } else if (e.key === '[' || e.key === '{') {
                    e.preventDefault();
                    handleSendToBack();
                }
            } else {
                if (e.shiftKey && (e.key === 'l' || e.key === 'L')) {
                    e.preventDefault();
                    handleAutoLayout('TB');
                    return;
                }
                // Without Cmd/Ctrl: single bracket steps forward/backward
                if (e.key === ']' || e.key === '}') {
                    e.preventDefault();
                    handleBringForward();
                } else if (e.key === '[' || e.key === '{') {
                    e.preventDefault();
                    handleSendBackward();
                }
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [
        elements,
        selectedIds,
        readOnly,
        editingElement,
        showShortcuts,
        showToast,
        handleCopy,
        handleCut,
        handleDuplicate,
        handleGroup,
        handleUngroup,
        handleUndo,
        handleRedo,
        handleBringToFront,
        handleSendToBack,
        handleBringForward,
        handleSendBackward,
        handleAutoLayout,
        handleQuickConnect,
        handleNudge,
        handleToggleLock,
        zoomTo100,
        fitToElements,
        groupTextSource,
        editGroupAsText,
    ]);

    // Sorted workflow steps for the presentation walkthrough
    const workflowSteps = useMemo(() => {
        const steps: { number: number; element: BoardElement }[] = [];
        elements.forEach((el) => {
            if (el.type === 'step') {
                steps.push({
                    number: (el as StepBadgeElement).stepNumber,
                    element: el,
                });
            } else if (
                el.type === 'card' &&
                (el as FlowCardElement).stepNumber
            ) {
                steps.push({
                    number: (el as FlowCardElement).stepNumber!,
                    element: el,
                });
            }
        });
        // Sort ascending by step number
        steps.sort((a, b) => a.number - b.number);
        return steps;
    }, [elements]);

    // Start Presentation
    const handleStartPresentation = () => {
        if (workflowSteps.length === 0) {
            alert(
                'Add at least one step badge or step card to play walkthrough!',
            );
            return;
        }
        setIsWalkthrough(true);
        setWalkthroughIndex(0);
        centerOnElement(workflowSteps[0].element);
    };

    // Smoothly center viewport on a specific element
    const centerOnElement = (el: BoardElement) => {
        if ('x' in el && 'y' in el) {
            const screenW = window.innerWidth;
            const screenH = window.innerHeight;
            const targetScale = 1.05;
            const newX = screenW / 2 - el.x * targetScale;
            const newY = screenH / 2 - el.y * targetScale;
            setViewTransform({ x: newX, y: newY, scale: targetScale });
        }
    };

    // Next / Prev step in presentation
    const handleNextStep = () => {
        if (walkthroughIndex < workflowSteps.length - 1) {
            const nextIdx = walkthroughIndex + 1;
            setWalkthroughIndex(nextIdx);
            centerOnElement(workflowSteps[nextIdx].element);
        }
    };

    const handlePrevStep = () => {
        if (walkthroughIndex > 0) {
            const prevIdx = walkthroughIndex - 1;
            setWalkthroughIndex(prevIdx);
            centerOnElement(workflowSteps[prevIdx].element);
        }
    };

    // "PNG exported: 3840 × 2160 px (2×)", noting when the browser's size limit lowered the scale
    const pngResultMessage = (
        r: { scale: number; width: number; height: number },
        name?: string,
    ) => {
        const scale = `${Math.round(r.scale * 10) / 10}×`;
        const capped =
            r.scale < pngScale - 0.01
                ? ` (reduced from ${pngScale}× to fit the browser's size limit)`
                : ` (${scale})`;
        return `${name ? `Exported ${name}` : 'PNG exported'}: ${r.width} × ${r.height} px${capped}`;
    };

    // Export to PNG Image (exact same as view by default)
    const handleExportPng = async (mode: 'view' | 'content' = 'view') => {
        const svgEl = document.querySelector<SVGSVGElement>(
            '#flowboard-canvas-svg',
        );
        const containerEl = document.querySelector<HTMLElement>(
            '.whiteboard-container',
        );
        if (!svgEl || !containerEl) return;

        try {
            const { exportCanvasToPng } = await loadExport();
            const result = await exportCanvasToPng({
                svgElement: svgEl,
                containerElement: containerEl,
                viewTransform,
                gridType,
                canvas: getStyleSpec(diagramStyle).canvas,
                mode,
                elements,
                pixelRatio: pngScale,
            });
            showToast(pngResultMessage(result));
        } catch (err) {
            console.error('Failed to export PNG', err);
            showToast('PNG export failed');
        }
    };

    // Export to Vector SVG (exact same as view by default)
    const handleExportSvg = async (mode: 'view' | 'content' = 'view') => {
        const svgEl = document.querySelector<SVGSVGElement>(
            '#flowboard-canvas-svg',
        );
        const containerEl = document.querySelector<HTMLElement>(
            '.whiteboard-container',
        );
        if (!svgEl || !containerEl) return;

        try {
            const { exportCanvasToSvg } = await loadExport();
            await exportCanvasToSvg({
                svgElement: svgEl,
                containerElement: containerEl,
                viewTransform,
                gridType,
                canvas: getStyleSpec(diagramStyle).canvas,
                mode,
                elements,
            });
        } catch (err) {
            console.error('Failed to export SVG', err);
        }
    };

    // Export the selected artboard, cropped exactly to its frame
    const handleExportArtboard = async (format: 'png' | 'svg' | 'json') => {
        if (!selectedElement || selectedElement.type !== 'artboard') return;
        const safeName =
            selectedElement.name
                .trim()
                .replace(/[^\w\- ]+/g, '')
                .replace(/\s+/g, '-') || 'artboard';

        if (format === 'json') {
            exportArtboardToJson(
                selectedElement,
                elements,
                `${safeName}.artboard.json`,
            );
            showToast(`Exported ${selectedElement.name} (JSON)`);
            return;
        }

        const svgEl = document.querySelector<SVGSVGElement>(
            '#flowboard-canvas-svg',
        );
        const containerEl = document.querySelector<HTMLElement>(
            '.whiteboard-container',
        );
        if (!svgEl || !containerEl) return;

        const options = {
            svgElement: svgEl,
            containerElement: containerEl,
            viewTransform,
            gridType,
            canvas: getStyleSpec(diagramStyle).canvas,
            mode: 'artboard' as const,
            elements,
            artboard: selectedElement,
            filename: `${safeName}.${format}`,
        };

        try {
            const { exportCanvasToPng, exportCanvasToSvg } = await loadExport();
            if (format === 'png') {
                showToast(
                    pngResultMessage(
                        await exportCanvasToPng({
                            ...options,
                            pixelRatio: pngScale,
                        }),
                        selectedElement.name,
                    ),
                );
            } else {
                await exportCanvasToSvg(options);
                showToast(`Exported ${selectedElement.name} (SVG)`);
            }
        } catch (err) {
            console.error(`Failed to export artboard ${format}`, err);
        }
    };

    // Right-click a group > download: crop to the group's box and keep only its members and container
    const handleExportGroup = async (
        groupId: string,
        format: 'png' | 'svg',
    ) => {
        const container = getGroupContainers(elements).find(
            (c) => c.groupId === groupId,
        );
        const svgEl = document.querySelector<SVGSVGElement>(
            '#flowboard-canvas-svg',
        );
        const containerEl = document.querySelector<HTMLElement>(
            '.whiteboard-container',
        );
        if (!container || !svgEl || !containerEl) return;
        const safeName =
            container.label
                .trim()
                .replace(/[^\w\- ]+/g, '')
                .replace(/\s+/g, '-') || 'group';
        const pad = 12; // room for the border stroke and the header pill's shadow
        const options = {
            svgElement: svgEl,
            containerElement: containerEl,
            viewTransform,
            gridType,
            canvas: getStyleSpec(diagramStyle).canvas,
            mode: 'region' as const,
            region: {
                x: container.x - pad,
                y: container.y - pad,
                width: container.width + pad * 2,
                height: container.height + pad * 2,
            },
            only: { elementIds: container.elementIds, groupId },
            filename: `${safeName}.${format}`,
        };
        try {
            const { exportCanvasToPng, exportCanvasToSvg } = await loadExport();
            if (format === 'png') {
                showToast(
                    pngResultMessage(
                        await exportCanvasToPng({
                            ...options,
                            pixelRatio: pngScale,
                        }),
                        container.label,
                    ),
                );
            } else {
                await exportCanvasToSvg(options);
                showToast(`Exported ${container.label} (SVG)`);
            }
        } catch (err) {
            console.error(`Failed to export group ${format}`, err);
        }
    };

    // ---- Right-click menu: what's offered depends on what was clicked ----
    const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(
        null,
    );
    const closeCtxMenu = useCallback(() => setCtxMenu(null), []);
    const handleContextMenuAt = useCallback(
        (info: {
            x: number;
            y: number;
            elementId: string | null;
            groupId: string | null;
        }) => {
            // select what was clicked, the same way a left-click would (whole group for grouped elements)
            if (info.elementId) {
                if (!selectedIds.includes(info.elementId)) {
                    const el = elements.find((e) => e.id === info.elementId);
                    setSelectedIds(
                        el?.groupId
                            ? elements
                                  .filter((e) => e.groupId === el.groupId)
                                  .map((e) => e.id)
                            : [info.elementId],
                    );
                }
            } else if (info.groupId) {
                setSelectedIds(
                    elements
                        .filter((e) => e.groupId === info.groupId)
                        .map((e) => e.id),
                );
            } else {
                setSelectedIds([]);
            }
            setCtxMenu({ x: info.x, y: info.y });
        },
        [elements, selectedIds],
    );

    const isMac =
        typeof navigator !== 'undefined' &&
        /Mac|iPhone|iPad/.test(navigator.platform);
    const key = (combo: string) =>
        isMac
            ? combo.replace(/Cmd\+/g, '⌘').replace(/Shift\+/g, '⇧')
            : combo.replace(/Cmd\+/g, 'Ctrl+');

    const contextEntries = ((): MenuEntry[] => {
        if (!ctxMenu) return [];
        const sel = elements.filter((e) => selectedIds.includes(e.id));

        // Empty canvas: board actions
        if (sel.length === 0) {
            return [
                { kind: 'title', label: 'Board' },
                ...(!readOnly
                    ? ([
                          {
                              kind: 'item',
                              label: 'Paste',
                              icon: <ClipboardPaste size={14} />,
                              shortcut: key('Cmd+V'),
                              onSelect: () => void handlePaste(),
                          },
                          {
                              kind: 'item',
                              label: 'Insert image…',
                              icon: <ImagePlus size={14} />,
                              shortcut: 'I',
                              onSelect: () => imageInputRef.current?.click(),
                          },
                          {
                              kind: 'item',
                              label: 'Diagram from text…',
                              icon: <Wand2 size={14} />,
                              onSelect: () => setShowMermaid(true),
                          },
                          { kind: 'sep' },
                      ] as MenuEntry[])
                    : []),
                {
                    kind: 'item',
                    label: 'Select all',
                    icon: <BoxSelect size={14} />,
                    shortcut: key('Cmd+A'),
                    disabled: elements.length === 0,
                    onSelect: () => setSelectedIds(elements.map((e) => e.id)),
                },
                {
                    kind: 'item',
                    label: 'Zoom to fit',
                    icon: <Maximize2 size={14} />,
                    shortcut: key('Shift+1'),
                    disabled: elements.length === 0,
                    onSelect: () => fitToElements(elements),
                },
                {
                    kind: 'item',
                    label: 'Zoom to 100%',
                    icon: <Scan size={14} />,
                    shortcut: key('Cmd+0'),
                    onSelect: zoomTo100,
                },
                { kind: 'sep' },
                {
                    kind: 'item',
                    label: 'Keyboard shortcuts',
                    icon: <Keyboard size={14} />,
                    shortcut: '?',
                    onSelect: () => setShowShortcuts(true),
                },
            ];
        }

        const single = sel.length === 1 ? sel[0] : null;
        const groupIds = new Set(sel.map((e) => e.groupId).filter(Boolean));
        const wholeGroup =
            groupIds.size === 1 && sel.every((e) => e.groupId)
                ? [...groupIds][0]!
                : null;
        const groupLabel = wholeGroup ? sel[0].groupLabel || 'Group' : null;
        const allLocked = sel.every((e) => e.locked);
        const typeName = (el: BoardElement) =>
            (
                {
                    card: 'Card',
                    text: 'Text',
                    step: 'Step badge',
                    arrow: 'Arrow',
                    branch: 'Branch',
                    artboard: 'Frame',
                    image: 'Image',
                    stroke: 'Drawing',
                    shape:
                        el.type === 'shape'
                            ? `Shape · ${getFlowShapeMeta(el.shapeType).name}`
                            : 'Shape',
                } as Record<string, string>
            )[el.type];
        const title = single
            ? typeName(single)
            : wholeGroup
              ? `Group · ${groupLabel}`
              : `${sel.length} selected`;
        const entries: MenuEntry[] = [{ kind: 'title', label: title }];
        const editable = (t: string) =>
            ['card', 'shape', 'text', 'step', 'arrow', 'branch'].includes(t);

        if (!readOnly) {
            // edit
            if (single && editable(single.type))
                entries.push({
                    kind: 'item',
                    label: 'Edit…',
                    icon: <Pencil size={14} />,
                    shortcut: 'Enter',
                    onSelect: () => setEditingElement(single),
                });
            if (single?.type === 'artboard')
                entries.push({
                    kind: 'item',
                    label: 'Rename frame…',
                    icon: <Tag size={14} />,
                    onSelect: () => {
                        void requestRename({
                            title: 'Rename frame',
                            label: 'Frame name',
                            value: single.name,
                        }).then((name) => {
                            if (name)
                                updateElementsWithHistory(
                                    elements.map((e) =>
                                        e.id === single.id
                                            ? ({ ...e, name } as BoardElement)
                                            : e,
                                    ),
                                );
                        });
                    },
                });
            if (wholeGroup && groupTextSource(wholeGroup)) {
                entries.push({
                    kind: 'item',
                    label: 'Edit as text…',
                    icon: <Wand2 size={14} />,
                    shortcut: 'Enter',
                    onSelect: () => editGroupAsText(wholeGroup),
                });
            }
            if (wholeGroup)
                entries.push({
                    kind: 'item',
                    label: 'Rename group…',
                    icon: <Tag size={14} />,
                    onSelect: () => {
                        void requestRename({
                            title: 'Rename group',
                            label: 'Group name',
                            value: groupLabel!,
                        }).then((name) => {
                            if (name) handleUpdateGroupLabel(wholeGroup, name);
                        });
                    },
                });
            if (single && canQuickConnect(single))
                entries.push({
                    kind: 'item',
                    label: 'Add connected node →',
                    icon: <ArrowRightFromLine size={14} />,
                    shortcut: key('Cmd+→'),
                    onSelect: () => handleQuickConnect(single.id, 'right'),
                });

            // arrow style
            if (single?.type === 'arrow') {
                const conn = single as ConnectorElement;
                const routes = [
                    {
                        id: 'straight',
                        label: 'Straight',
                        icon: <ArrowRight size={14} />,
                    },
                    {
                        id: 'orthogonal',
                        label: 'Corner (elbow)',
                        icon: <CornerDownRight size={14} />,
                    },
                    {
                        id: 'curved',
                        label: 'Curved',
                        icon: <Spline size={14} />,
                    },
                ] as const;
                const current =
                    routes.find((r) => r.id === conn.style) ?? routes[0];
                const heads = resolveHeads(conn);
                const pattern = resolvePattern(conn);
                const preset = currentPreset(conn);
                const sample = (
                    start: ArrowHead,
                    end: ArrowHead,
                    p: LinePattern = 'solid',
                ) => (
                    <ArrowSample
                        start={start}
                        end={end}
                        pattern={p}
                        width={28}
                    />
                );
                const headMenu = (
                    label: string,
                    which: 'startHead' | 'endHead',
                    value: ArrowHead,
                ): MenuEntry => ({
                    kind: 'submenu',
                    label,
                    icon:
                        which === 'startHead' ? (
                            <ArrowLeftToLine size={14} />
                        ) : (
                            <ArrowRightToLine size={14} />
                        ),
                    preview:
                        which === 'startHead'
                            ? sample(value, 'none')
                            : sample('none', value),
                    entries: ARROW_HEADS.map((h): MenuEntry => ({
                        kind: 'item',
                        label: h.label,
                        checked: value === h.id,
                        icon:
                            which === 'startHead'
                                ? sample(h.id, 'none')
                                : sample('none', h.id),
                        onSelect: () =>
                            handleUpdateConnectorLine({ [which]: h.id }),
                    })),
                });
                entries.push(
                    { kind: 'sep' },
                    {
                        kind: 'submenu',
                        label: 'Line style',
                        icon: <Spline size={14} />,
                        preview: (
                            <span className="ctx-preview-text">
                                {current.label.split(' ')[0]}
                            </span>
                        ),
                        entries: [
                            { kind: 'title', label: 'Route' },
                            ...routes.map((r): MenuEntry => ({
                                kind: 'item',
                                label: r.label,
                                icon: r.icon,
                                checked: conn.style === r.id,
                                onSelect: () =>
                                    handleUpdateConnectorStyle(r.id),
                            })),
                            ...(conn.style === 'orthogonal'
                                ? ([
                                      {
                                          kind: 'item',
                                          label: 'Sharp corners',
                                          checked: !!conn.sharpCorners,
                                          icon: <CornerDownRight size={14} />,
                                          onSelect: () =>
                                              handleUpdateConnectorLine({
                                                  sharpCorners:
                                                      !conn.sharpCorners,
                                              }),
                                      },
                                  ] as MenuEntry[])
                                : []),
                            { kind: 'sep' },
                            { kind: 'title', label: 'Pattern' },
                            ...LINE_PATTERNS.map((p): MenuEntry => ({
                                kind: 'item',
                                label: p.label,
                                icon: sample('none', 'none', p.id),
                                checked: pattern === p.id,
                                onSelect: () =>
                                    handleUpdateConnectorLine({
                                        linePattern: p.id,
                                    }),
                            })),
                        ],
                    },
                    headMenu('Start head', 'startHead', heads.start),
                    headMenu('End head', 'endHead', heads.end),
                    {
                        kind: 'submenu',
                        label: 'Preset',
                        icon: <Shapes size={14} />,
                        preview: preset ? (
                            <span className="ctx-preview-text">
                                {preset.label}
                            </span>
                        ) : undefined,
                        entries: ARROW_PRESETS.map((p): MenuEntry => ({
                            kind: 'item',
                            label: p.label,
                            icon: sample(
                                p.style.startHead,
                                p.style.endHead,
                                p.style.linePattern,
                            ),
                            checked: preset?.id === p.id,
                            onSelect: () => handleUpdateConnectorLine(p.style),
                        })),
                    },
                    {
                        kind: 'item',
                        label: 'Flip direction',
                        icon: <ArrowLeftRight size={14} />,
                        onSelect: () =>
                            handleUpdateConnectorLine({ flip: true }),
                    },
                );
            }

            // color / fill
            const dot = (color: string) => (
                <span className="ctx-swatch" style={{ background: color }} />
            );
            if (sel.some((e) => e.type !== 'artboard' && e.type !== 'image')) {
                const isColor = (hex: string) =>
                    sel.every(
                        (e) =>
                            'color' in e &&
                            (e as { color?: string }).color === hex,
                    );
                const current = MARKER_COLORS.find((c) => isColor(c.hex));
                entries.push(
                    { kind: 'sep' },
                    {
                        kind: 'submenu',
                        label: 'Color',
                        icon: <Palette size={14} />,
                        preview: current ? dot(current.hex) : undefined,
                        entries: MARKER_COLORS.map((c): MenuEntry => ({
                            kind: 'item',
                            label: c.name,
                            icon: dot(c.hex),
                            checked: isColor(c.hex),
                            onSelect: () => handleActiveColorChange(c.hex),
                        })),
                    },
                );
            }
            if (sel.some((e) => e.type === 'card' || e.type === 'shape')) {
                const fills = [
                    { fill: '#ffffff', name: 'White' },
                    { fill: '#fefce8', name: 'Yellow' },
                    { fill: '#eff6ff', name: 'Blue' },
                    { fill: '#f0fdf4', name: 'Green' },
                    { fill: '#fff7ed', name: 'Orange' },
                    { fill: '#faf5ff', name: 'Purple' },
                ];
                const fillOf = (e: BoardElement) =>
                    e.type === 'card'
                        ? e.bgFill
                        : e.type === 'shape'
                          ? e.fillColor
                          : undefined;
                const filled = sel.filter(
                    (e) => e.type === 'card' || e.type === 'shape',
                );
                const isFill = (hex: string) =>
                    filled.every(
                        (e) => (fillOf(e) ?? '#ffffff').toLowerCase() === hex,
                    );
                const current = fills.find((f) => isFill(f.fill));
                entries.push({
                    kind: 'submenu',
                    label: 'Fill',
                    icon: <PaintBucket size={14} />,
                    preview: current ? dot(current.fill) : undefined,
                    entries: fills.map((f): MenuEntry => ({
                        kind: 'item',
                        label: f.name,
                        icon: dot(f.fill),
                        checked: isFill(f.fill),
                        onSelect: () => handleElementBgFillChange(f.fill),
                    })),
                });
            }
        }

        // clipboard
        entries.push(
            { kind: 'sep' },
            {
                kind: 'item',
                label: 'Copy',
                icon: <Copy size={14} />,
                shortcut: key('Cmd+C'),
                onSelect: () => void handleCopy(),
            },
        );
        if (!readOnly) {
            entries.push(
                {
                    kind: 'item',
                    label: 'Cut',
                    icon: <Scissors size={14} />,
                    shortcut: key('Cmd+X'),
                    disabled: allLocked,
                    onSelect: () => void handleCut(),
                },
                {
                    kind: 'item',
                    label: 'Duplicate',
                    icon: <CopyPlus size={14} />,
                    shortcut: key('Cmd+D'),
                    onSelect: handleDuplicate,
                },
            );

            // arrange
            entries.push(
                { kind: 'sep' },
                {
                    kind: 'submenu',
                    label: 'Order',
                    icon: <Layers size={14} />,
                    entries: [
                        {
                            kind: 'item',
                            label: 'Bring to front',
                            icon: <BringToFront size={14} />,
                            shortcut: key('Cmd+]'),
                            onSelect: handleBringToFront,
                        },
                        {
                            kind: 'item',
                            label: 'Bring forward',
                            icon: <ArrowUp size={14} />,
                            shortcut: ']',
                            onSelect: handleBringForward,
                        },
                        {
                            kind: 'item',
                            label: 'Send backward',
                            icon: <ArrowDown size={14} />,
                            shortcut: '[',
                            onSelect: handleSendBackward,
                        },
                        {
                            kind: 'item',
                            label: 'Send to back',
                            icon: <SendToBack size={14} />,
                            shortcut: key('Cmd+['),
                            onSelect: handleSendToBack,
                        },
                    ],
                },
            );
            if (sel.length >= 2) {
                entries.push({
                    kind: 'submenu',
                    label: 'Align',
                    icon: <AlignCenterVertical size={14} />,
                    entries: [
                        {
                            kind: 'item',
                            label: 'Align left',
                            icon: <AlignStartVertical size={14} />,
                            onSelect: () => handleAlign('left'),
                        },
                        {
                            kind: 'item',
                            label: 'Align center',
                            icon: <AlignCenterVertical size={14} />,
                            onSelect: () => handleAlign('center'),
                        },
                        {
                            kind: 'item',
                            label: 'Align right',
                            icon: <AlignEndVertical size={14} />,
                            onSelect: () => handleAlign('right'),
                        },
                        { kind: 'sep' },
                        {
                            kind: 'item',
                            label: 'Align top',
                            icon: <AlignStartHorizontal size={14} />,
                            onSelect: () => handleAlign('top'),
                        },
                        {
                            kind: 'item',
                            label: 'Align middle',
                            icon: <AlignCenterHorizontal size={14} />,
                            onSelect: () => handleAlign('middle'),
                        },
                        {
                            kind: 'item',
                            label: 'Align bottom',
                            icon: <AlignEndHorizontal size={14} />,
                            onSelect: () => handleAlign('bottom'),
                        },
                        ...(sel.length >= 3
                            ? ([
                                  { kind: 'sep' },
                                  {
                                      kind: 'item',
                                      label: 'Distribute horizontally',
                                      icon: (
                                          <AlignHorizontalDistributeCenter
                                              size={14}
                                          />
                                      ),
                                      onSelect: () =>
                                          handleAlign('distribute-h'),
                                  },
                                  {
                                      kind: 'item',
                                      label: 'Distribute vertically',
                                      icon: (
                                          <AlignVerticalDistributeCenter
                                              size={14}
                                          />
                                      ),
                                      onSelect: () =>
                                          handleAlign('distribute-v'),
                                  },
                              ] as MenuEntry[])
                            : []),
                    ],
                });
            }
            if (sel.length >= 2 && !wholeGroup)
                entries.push({
                    kind: 'item',
                    label: 'Group',
                    icon: <Group size={14} />,
                    shortcut: key('Cmd+G'),
                    onSelect: handleGroup,
                });
            if (groupIds.size > 0)
                entries.push({
                    kind: 'item',
                    label: 'Ungroup',
                    icon: <Ungroup size={14} />,
                    shortcut: key('Cmd+Shift+G'),
                    onSelect: handleUngroup,
                });
            entries.push({
                kind: 'item',
                label: allLocked ? 'Unlock' : 'Lock',
                icon: allLocked ? <LockOpen size={14} /> : <Lock size={14} />,
                shortcut: key('Cmd+Shift+K'),
                onSelect: handleToggleLock,
            });
        }

        // export / view
        entries.push(
            { kind: 'sep' },
            {
                kind: 'item',
                label: 'Save as template…',
                icon: <BookmarkPlus size={14} />,
                onSelect: () => handleSaveAsTemplate(sel),
            },
        );
        if (single?.type === 'artboard') {
            entries.push({
                kind: 'submenu',
                label: 'Export frame',
                icon: <Download size={14} />,
                entries: [
                    {
                        kind: 'item',
                        label: 'PNG image',
                        icon: <FileImage size={14} />,
                        onSelect: () => void handleExportArtboard('png'),
                    },
                    {
                        kind: 'item',
                        label: 'SVG vector',
                        icon: <FileCode size={14} />,
                        onSelect: () => void handleExportArtboard('svg'),
                    },
                    {
                        kind: 'item',
                        label: 'JSON file',
                        icon: <FileJson size={14} />,
                        onSelect: () => void handleExportArtboard('json'),
                    },
                ],
            });
        }
        if (wholeGroup) {
            entries.push({
                kind: 'submenu',
                label: 'Download group',
                icon: <Download size={14} />,
                entries: [
                    {
                        kind: 'item',
                        label: 'PNG image',
                        icon: <FileImage size={14} />,
                        onSelect: () =>
                            void handleExportGroup(wholeGroup, 'png'),
                    },
                    {
                        kind: 'item',
                        label: 'SVG vector',
                        icon: <FileCode size={14} />,
                        onSelect: () =>
                            void handleExportGroup(wholeGroup, 'svg'),
                    },
                ],
            });
        }
        if (single?.type === 'image') {
            entries.push({
                kind: 'item',
                label: 'Save image',
                icon: <Download size={14} />,
                onSelect: () => {
                    // only embedded image data: never a remote or javascript: URL from tampered board data
                    if (!IMAGE_SRC_RE.test(single.src)) {
                        showToast('This image cannot be saved');
                        return;
                    }
                    const a = document.createElement('a');
                    a.href = single.src;
                    a.download =
                        single.name ||
                        `image.${single.src.match(/^data:image\/(\w+)/)?.[1] ?? 'png'}`;
                    a.click();
                },
            });
        }
        entries.push({
            kind: 'item',
            label: 'Zoom to selection',
            icon: <Scan size={14} />,
            shortcut: key('Shift+2'),
            onSelect: () => fitToElements(sel),
        });

        if (!readOnly) {
            entries.push(
                { kind: 'sep' },
                {
                    kind: 'item',
                    label: 'Delete',
                    icon: <Trash2 size={14} />,
                    shortcut: '⌫',
                    danger: true,
                    disabled: allLocked,
                    onSelect: handleDeleteSelected,
                },
            );
        }
        return entries;
    })();

    // Import an artboard file, centered in the current view and added alongside existing content
    const handleImportArtboard = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (readOnly) {
            showToast('View only');
            e.target.value = '';
            return;
        }
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (ev) => {
            const parsed = parseArtboardFile(ev.target?.result as string);
            if (!parsed) {
                alert('Invalid FlowBoard artboard file.');
                return;
            }
            const viewCenter = {
                x:
                    (window.innerWidth / 2 - viewTransform.x) /
                    viewTransform.scale,
                y:
                    (window.innerHeight / 2 - viewTransform.y) /
                    viewTransform.scale,
            };
            const imported = placeImportedArtboard(parsed, viewCenter);
            updateElementsWithHistory([...elements, ...imported]);
            setSelectedIds([imported[0].id]);
            showToast(
                `Imported ${parsed.artboard.name} (${imported.length - 1} element${imported.length === 2 ? '' : 's'})`,
            );
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    // Export to JSON
    const handleExportJson = () => {
        const jsonStr = JSON.stringify(elements, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const a = document.createElement('a');
        a.download = `flowboard-project-${Date.now()}.json`;
        a.href = window.URL.createObjectURL(blob);
        a.click();
    };

    // Import JSON with Overwrite or Append option
    const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (readOnly) {
            showToast('View only');
            e.target.value = '';
            return;
        }
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const raw = JSON.parse(ev.target?.result as string);
                // same validation the server applies: malformed elements would break rendering
                const parsed = Array.isArray(raw) ? cleanElements(raw) : null;
                const dropped = parsed ? raw.length - parsed.length : 0;
                const droppedNote = dropped
                    ? ` (skipped ${dropped} invalid)`
                    : '';
                if (parsed && parsed.length === 0) {
                    alert('This file has no valid FlowBoard elements.');
                } else if (parsed) {
                    // If canvas is empty, import directly without asking
                    if (elements.length === 0) {
                        updateElementsWithHistory(parsed);
                        setSelectedIds(parsed.map((el) => el.id));
                        fitToElements(parsed);
                        showToast(
                            `Loaded ${parsed.length} element${parsed.length > 1 ? 's' : ''}${droppedNote}`,
                        );
                    } else {
                        // Ask user: Overwrite existing board or Append to current board
                        setPendingImportData({
                            elements: parsed,
                            fileName: file.name,
                        });
                    }
                } else {
                    alert(
                        'Invalid FlowBoard JSON project file. Expected an array of elements.',
                    );
                }
            } catch {
                alert(
                    'Could not parse JSON file. Please ensure it is valid JSON.',
                );
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    // Perform Overwrite
    const handleConfirmOverwrite = () => {
        if (!pendingImportData) return;
        const imported = pendingImportData.elements;
        updateElementsWithHistory(imported);
        setSelectedIds(imported.map((el) => el.id));
        fitToElements(imported);
        setPendingImportData(null);
        showToast(
            `Board replaced with ${imported.length} element${imported.length > 1 ? 's' : ''}`,
        );
    };

    // Perform Append (offset or place next to existing elements so nothing collides)
    const handleConfirmAppend = () => {
        if (!pendingImportData) return;
        const imported = pendingImportData.elements;

        // Calculate bounding box of existing elements
        let existingMaxX = -Infinity;
        let existingMinY = Infinity;
        elements.forEach((el) => {
            if ('x' in el && 'y' in el) {
                let w = 100;
                if (el.type === 'card') {
                    w = getCardDimensions(el as FlowCardElement).width;
                } else if ('width' in el) {
                    w = (el as any).width;
                }
                existingMaxX = Math.max(existingMaxX, el.x + w);
                existingMinY = Math.min(existingMinY, el.y);
            } else if (el.type === 'arrow' || el.type === 'branch') {
                existingMaxX = Math.max(
                    existingMaxX,
                    el.startPoint.x,
                    el.endPoint.x,
                );
                existingMinY = Math.min(
                    existingMinY,
                    el.startPoint.y,
                    el.endPoint.y,
                );
            }
        });

        // Calculate bounding box of imported elements
        let importedMinX = Infinity;
        let importedMinY = Infinity;
        imported.forEach((el) => {
            if ('x' in el && 'y' in el) {
                importedMinX = Math.min(importedMinX, el.x);
                importedMinY = Math.min(importedMinY, el.y);
            } else if (el.type === 'arrow' || el.type === 'branch') {
                importedMinX = Math.min(
                    importedMinX,
                    el.startPoint.x,
                    el.endPoint.x,
                );
                importedMinY = Math.min(
                    importedMinY,
                    el.startPoint.y,
                    el.endPoint.y,
                );
            }
        });

        // Determine offset so appended elements appear to the right of current canvas with 80px gap
        const offsetX =
            existingMaxX !== -Infinity && importedMinX !== Infinity
                ? existingMaxX + 80 - importedMinX
                : 80;
        const offsetY =
            existingMinY !== Infinity && importedMinY !== Infinity
                ? existingMinY - importedMinY
                : 0;

        // Clone and remap IDs to prevent ID collisions
        const idMap = new Map<string, string>();
        const timestamp = Date.now();
        imported.forEach((el, idx) => {
            idMap.set(el.id, `${el.type}-imp-${timestamp}-${idx}`);
        });

        const adjustedImported = imported.map((el, idx) => {
            const newId =
                idMap.get(el.id) || `${el.type}-imp-${timestamp}-${idx}`;
            const clone = JSON.parse(JSON.stringify(el)) as BoardElement;
            clone.id = newId;

            if ('x' in clone && 'y' in clone) {
                clone.x += offsetX;
                clone.y += offsetY;
            }

            if (clone.type === 'arrow' || clone.type === 'branch') {
                clone.startPoint.x += offsetX;
                clone.startPoint.y += offsetY;
                clone.endPoint.x += offsetX;
                clone.endPoint.y += offsetY;

                // Remap attached IDs if they were connected to imported cards
                if (
                    clone.startAttachment &&
                    idMap.has(clone.startAttachment.elementId)
                ) {
                    clone.startAttachment.elementId = idMap.get(
                        clone.startAttachment.elementId,
                    )!;
                }
                if (
                    clone.endAttachment &&
                    idMap.has(clone.endAttachment.elementId)
                ) {
                    clone.endAttachment.elementId = idMap.get(
                        clone.endAttachment.elementId,
                    )!;
                }

                if (clone.branchTargets) {
                    clone.branchTargets = clone.branchTargets.map((t) => ({
                        x: t.x + offsetX,
                        y: t.y + offsetY,
                    }));
                }
                if (clone.branchTargetAttachments) {
                    clone.branchTargetAttachments =
                        clone.branchTargetAttachments.map((att) => {
                            if (att && idMap.has(att.elementId)) {
                                return {
                                    ...att,
                                    elementId: idMap.get(att.elementId)!,
                                };
                            }
                            return att;
                        });
                }
            }

            if (clone.type === 'stroke') {
                clone.points = clone.points.map((p) => ({
                    x: p.x + offsetX,
                    y: p.y + offsetY,
                }));
            }

            return clone;
        });

        const combined = [...elements, ...adjustedImported];
        updateElementsWithHistory(combined);
        setSelectedIds(adjustedImported.map((el) => el.id));
        fitToElements(combined);
        setPendingImportData(null);
        showToast(
            `Appended ${adjustedImported.length} element${adjustedImported.length > 1 ? 's' : ''}`,
        );
    };

    const nextStepNum = getNextStepNumber(elements);
    const activeHighlightedId =
        isWalkthrough && workflowSteps[walkthroughIndex]
            ? workflowSteps[walkthroughIndex].element.id
            : null;

    return (
        <div className={`app-container ${readOnly ? 'view-only' : ''}`}>
            {/* Top bar, tool rail and floating controls */}
            <Toolbar
                activeTool={readOnly ? 'pan' : activeTool}
                setActiveTool={readOnly ? noopSetTool : setActiveTool}
                activeColor={activeColor}
                setActiveColor={handleActiveColorChange}
                brushSize={brushSize}
                setBrushSize={setBrushSize}
                fontFamily={fontFamily}
                setFontFamily={setFontFamily}
                gridType={gridType}
                setGridType={setGridType}
                diagramStyle={diagramStyle}
                setDiagramStyle={setDiagramStyle}
                canUndo={!readOnly && historyIndex > 0}
                canRedo={!readOnly && historyIndex < history.length - 1}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onClear={handleClear}
                onExportPng={handleExportPng}
                onImportMermaid={
                    readOnly ? undefined : () => setShowMermaid(true)
                }
                pngScale={pngScale}
                setPngScale={setPngScale}
                onExportSvg={handleExportSvg}
                onExportJson={handleExportJson}
                onImportJson={handleImportJson}
                zoom={viewTransform.scale}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onResetZoom={handleResetZoom}
                onFitScreen={() => fitToElements()}
                onShowShortcuts={() => setShowShortcuts(true)}
                onToggleLock={readOnly ? undefined : handleToggleLock}
                onStartPresentation={handleStartPresentation}
                nextStepNumber={nextStepNum}
                selectedElement={selectedElement}
                selectedElements={selectedElements}
                onDeleteSelected={handleDeleteSelected}
                onCopy={handleCopy}
                onPaste={() => handlePaste()}
                onInsertImage={
                    readOnly ? undefined : () => imageInputRef.current?.click()
                }
                onDuplicate={handleDuplicate}
                canPaste={
                    !readOnly &&
                    (clipboardElements.length > 0 ||
                        (typeof navigator !== 'undefined' &&
                            !!navigator.clipboard))
                }
                onGroup={handleGroup}
                onUngroup={handleUngroup}
                onUpdateGroupLabel={handleUpdateGroupLabel}
                onUpdateGroupBgFill={handleUpdateGroupBgFill}
                onUpdateGroupBorderStyle={handleUpdateGroupBorderStyle}
                onBringToFront={handleBringToFront}
                onSendToBack={handleSendToBack}
                onBringForward={handleBringForward}
                onSendBackward={handleSendBackward}
                onAlign={handleAlign}
                arrowStyle={arrowStyle}
                setArrowStyle={setArrowStyle}
                cornerCount={cornerCount}
                setCornerCount={setCornerCount}
                onUpdateConnectorStyle={handleUpdateConnectorStyle}
                onUpdateConnectorCornerCount={handleUpdateConnectorCornerCount}
                lineStyle={lineStyle}
                setLineStyle={setLineStyle}
                onUpdateConnectorLine={handleUpdateConnectorLine}
                branchStyle={branchStyle}
                setBranchStyle={setBranchStyle}
                branchArrowheads={branchArrowheads}
                setBranchArrowheads={setBranchArrowheads}
                onUpdateBranchStyle={handleUpdateBranchStyle}
                onAddBranchTarget={handleAddBranchTarget}
                onExportArtboard={handleExportArtboard}
                onImportArtboard={handleImportArtboard}
                activeShape={activeShape}
                setActiveShape={setActiveShape}
                textMode={textMode}
                setTextMode={setTextMode}
                onUpdateElementBgFill={handleElementBgFillChange}
                onUpdateConnectorLabel={handleUpdateConnectorLabel}
                onOpenElementEditor={() =>
                    selectedElement && setEditingElement(selectedElement)
                }

                boardControls={
                    <BoardSwitcher
                        boards={liveBoards}
                        currentId={currentBoardId}
                        readOnly={readOnly}
                        onSwitch={handleSwitchBoard}
                        onCreate={handleCreateBoard}
                        onRename={handleRenameBoard}
                        onDuplicate={handleDuplicateBoard}
                        onDelete={handleDeleteBoard}
                    >
                        {!readOnly && (
                            <button
                                type="button"
                                className="island-action-btn"
                                onClick={() => setTemplateGallery('insert')}
                                title="Templates"
                            >
                                <LayoutTemplate
                                    size={14}
                                    className="island-btn-icon"
                                />
                                <span>Templates</span>
                            </button>
                        )}
                        {!readOnly && (
                            <button
                                type="button"
                                className="island-action-btn"
                                onClick={() => setShowMermaid(true)}
                                title="Diagram from text: type A -> B -> C, an outline, or paste Mermaid"
                            >
                                <Wand2 size={14} className="island-btn-icon" />
                                <span>From text</span>
                            </button>
                        )}
                        {!readOnly && (
                            <LayoutMenu onLayout={handleAutoLayout} />
                        )}
                    </BoardSwitcher>
                }
                roomControls={
                    <RoomBar
                        inRoom={inRoom}
                        viewOnly={readOnly}
                        status={room.status}
                        peers={room.peers}
                        you={room.you}
                        onShare={() => setShowShare(true)}
                        account={auth.user?.username ?? null}
                        onAccount={() => setShowAuth(true)}
                        onOpenSection={handleOpenSection}
                    />
                }
            />

            {/* Main Interactive Whiteboard Canvas */}
            <DiagramStyleContext.Provider value={diagramStyle}>
                <WhiteboardCanvas
                    elements={elements}
                    onElementsChange={updateElementsWithHistory}
                    activeTool={readOnly ? 'pan' : activeTool}
                    setActiveTool={readOnly ? noopSetTool : setActiveTool}
                    activeShape={activeShape}
                    activeColor={activeColor}
                    brushSize={brushSize}
                    fontFamily={fontFamily}
                    gridType={gridType}
                    viewTransform={viewTransform}
                    setViewTransform={setViewTransform}
                    selectedIds={selectedIds}
                    setSelectedIds={setSelectedIds}
                    onDoubleElement={(el) => {
                        if (!readOnly) setEditingElement(el);
                    }}
                    highlightedElementId={activeHighlightedId}
                    fontsVersion={fontsVersion}
                    arrowStyle={arrowStyle}
                    cornerCount={cornerCount}
                    branchStyle={branchStyle}
                    branchArrowheads={branchArrowheads}
                    lineStyle={lineStyle}
                    onUpdateGroupLabel={handleUpdateGroupLabel}
                    onContextMenuAt={handleContextMenuAt}
                    onDropFiles={readOnly ? undefined : handleImageFiles}
                    onQuickConnect={readOnly ? undefined : handleQuickConnect}
                    onFlowTextAt={
                        readOnly
                            ? undefined
                            : (world) =>
                                  setFlowInput((prev) =>
                                      prev?.edit ? prev : { world },
                                  )
                    }
                />
            </DiagramStyleContext.Provider>

            {/* Inline Element Editor Modal */}
            {editingElement && (
                <InlineCardEditor
                    key={editingElement.id}
                    element={editingElement}
                    onSave={(updated) => {
                        updateElementsWithHistory(
                            elements.map((el) =>
                                el.id === updated.id ? updated : el,
                            ),
                        );
                        setEditingElement(null);
                    }}
                    onDuplicate={handleDuplicate}
                    onBringToFront={(el) => {
                        const reordered = bringToFront(elements, [el.id]);
                        updateElementsWithHistory(reordered);
                        showToast('Moved to top');
                    }}
                    onSendToBack={(el) => {
                        const reordered = sendToBack(elements, [el.id]);
                        updateElementsWithHistory(reordered);
                        showToast('Moved to bottom');
                    }}
                    onDelete={(id) => {
                        updateElementsWithHistory(
                            elements.filter((el) => el.id !== id),
                        );
                        setEditingElement(null);
                    }}
                    onClose={() => setEditingElement(null)}
                />
            )}

            {/* Step Walkthrough Bottom Bar */}
            {isWalkthrough && workflowSteps.length > 0 && (
                <PresentationBar
                    currentStepIndex={walkthroughIndex}
                    totalSteps={workflowSteps.length}
                    currentStepElement={workflowSteps[walkthroughIndex].element}
                    onNext={handleNextStep}
                    onPrev={handlePrevStep}
                    onClose={() => setIsWalkthrough(false)}
                />
            )}

            {/* JSON Import Overwrite or Append Modal */}
            {pendingImportData && (
                <div
                    className="editor-modal-backdrop"
                    onClick={() => setPendingImportData(null)}
                >
                    <div
                        className="editor-modal-card"
                        style={{ maxWidth: '440px' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="modal-header">
                            <div className="modal-title">
                                <FolderDown size={18} color="#2563eb" />
                                <span
                                    style={{
                                        fontWeight: 700,
                                        fontSize: '15px',
                                        color: '#0f172a',
                                    }}
                                >
                                    Import Project JSON
                                </span>
                            </div>
                            <button
                                type="button"
                                className="modal-close-btn"
                                onClick={() => setPendingImportData(null)}
                                title="Cancel"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="modal-body" style={{ padding: '20px' }}>
                            <p
                                style={{
                                    margin: '0 0 14px',
                                    fontSize: '13.5px',
                                    color: '#334155',
                                    lineHeight: '1.5',
                                }}
                            >
                                Your canvas currently has{' '}
                                <b>{elements.length}</b> element
                                {elements.length > 1 ? 's' : ''}.
                                <br />
                                File:{' '}
                                <code
                                    style={{
                                        background: '#f1f5f9',
                                        padding: '2px 6px',
                                        borderRadius: '4px',
                                        fontSize: '12px',
                                    }}
                                >
                                    {pendingImportData.fileName}
                                </code>{' '}
                                (<b>{pendingImportData.elements.length}</b>{' '}
                                elements).
                            </p>
                            <p
                                style={{
                                    margin: '0 0 16px',
                                    fontSize: '13px',
                                    color: '#64748b',
                                }}
                            >
                                How would you like to import this file?
                            </p>

                            <div
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '10px',
                                }}
                            >
                                <button
                                    type="button"
                                    onClick={handleConfirmAppend}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        padding: '12px 14px',
                                        borderRadius: '8px',
                                        border: '1.5px solid #2563eb',
                                        background: 'rgba(37, 99, 235, 0.04)',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                    }}
                                >
                                    <span style={{ fontSize: '20px' }}>➕</span>
                                    <div>
                                        <div
                                            style={{
                                                fontWeight: 700,
                                                fontSize: '13.5px',
                                                color: '#1d4ed8',
                                            }}
                                        >
                                            Append to Canvas
                                        </div>
                                        <div
                                            style={{
                                                fontSize: '11.5px',
                                                color: '#64748b',
                                                marginTop: '2px',
                                            }}
                                        >
                                            Keep current elements and add
                                            imported diagrams side-by-side
                                        </div>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleConfirmOverwrite}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        padding: '12px 14px',
                                        borderRadius: '8px',
                                        border: '1px solid #cbd5e1',
                                        background: '#ffffff',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                    }}
                                >
                                    <span style={{ fontSize: '20px' }}>🔄</span>
                                    <div>
                                        <div
                                            style={{
                                                fontWeight: 700,
                                                fontSize: '13.5px',
                                                color: '#0f172a',
                                            }}
                                        >
                                            Overwrite Canvas
                                        </div>
                                        <div
                                            style={{
                                                fontSize: '11.5px',
                                                color: '#64748b',
                                                marginTop: '2px',
                                            }}
                                        >
                                            Replace all existing elements with
                                            the imported file
                                        </div>
                                    </div>
                                </button>
                            </div>
                        </div>

                        <div
                            className="modal-footer"
                            style={{
                                justifyContent: 'flex-end',
                                padding: '12px 20px',
                                borderTop: '1px solid #f1f5f9',
                            }}
                        >
                            <button
                                type="button"
                                className="btn-text"
                                onClick={() => setPendingImportData(null)}
                                style={{
                                    padding: '6px 14px',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#64748b',
                                }}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showShare && (
                <ShareDialog
                    session={room.session}
                    onCreate={handleCreateRoom}
                    onJoin={(code) => room.join({ code })}
                    onLeave={room.leave}
                    onRotate={room.rotate}
                    onDelete={room.remove}
                    onCopied={(what) => showToast(`${what} copied`)}
                    onClose={() => setShowShare(false)}
                />
            )}

            {showAuth && (
                <AuthDialog
                    user={auth.user}
                    onLogin={auth.login}
                    onRegister={auth.register}
                    onLogout={auth.logout}
                    onClose={() => setShowAuth(false)}
                />
            )}

            <RenameDialogHost />

            {ctxMenu && (
                <ContextMenu
                    x={ctxMenu.x}
                    y={ctxMenu.y}
                    entries={contextEntries}
                    onClose={closeCtxMenu}
                />
            )}

            {templateGallery && !readOnly && (
                <TemplateGallery
                    key={templateGallery}
                    mode={templateGallery}
                    selectionCount={
                        templateGallery === 'insert' ? selectedIds.length : 0
                    }
                    onInsert={(t) =>
                        handleInsertTemplate(t, templateGallery === 'new-board')
                    }
                    onSaveSelection={() =>
                        handleSaveAsTemplate(selectedElements)
                    }
                    onAskAI={() => setShowMermaid(true)}
                    onClose={() => setTemplateGallery(null)}
                />
            )}
            {flowInput && !readOnly && (
                <FlowTextInput
                    key={flowInput.edit?.groupId ?? 'new'}
                    font={fontFamily}
                    mode={flowInput.edit?.mode ?? textMode}
                    initialText={flowInput.edit?.text}
                    editing={!!flowInput.edit}
                    converted={!!flowInput.edit?.converted}
                    onCreate={(text) => {
                        const edit = flowInput.edit;
                        setFlowInput(null);
                        try {
                            insertMermaid(
                                text,
                                flowInput.world,
                                edit?.mode ?? textMode,
                                edit?.groupId,
                            );
                        } catch (err) {
                            showToast(
                                `Text diagram: ${(err as Error).message}`,
                            );
                        }
                    }}
                    onCancel={() => setFlowInput(null)}
                />
            )}
            {showMermaid && (
                <MermaidDialog
                    onImport={insertMermaid}
                    onClose={() => setShowMermaid(false)}
                />
            )}

            {showShortcuts && (
                <ShortcutsDialog onClose={() => setShowShortcuts(false)} />
            )}

            {/* Image picker for the toolbar Image button */}
            <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg"
                multiple
                hidden
                onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = ''; // picking the same file again still fires change
                    void handleImageFiles(files);
                }}
            />

            {room.needName && (
                <NamePrompt
                    onSubmit={room.submitName}
                    onCancel={room.cancelJoin}
                />
            )}

            {/* Floating Toast Notification */}
            {toastMessage && (
                <div className="flowboard-toast" role="status">
                    <span>{toastMessage}</span>
                </div>
            )}
        </div>
    );
};

export default App;
