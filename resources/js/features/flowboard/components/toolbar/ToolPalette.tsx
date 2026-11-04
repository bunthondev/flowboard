import React from 'react';
import type { ToolType, FlowShapeType, LineStyle } from '../../types/board';
import {
    FLOW_SHAPE_GROUPS,
    FLOW_SHAPES,
    getFlowShapeMeta,
} from '../../utils/shapeGeometry';
import {
    MousePointer,
    Hand,
    PenTool,
    Highlighter,
    Square,
    Type,
    ArrowRight,
    GitFork,
    Eraser,
    CornerDownRight,
    ChevronDown,
    Frame,
    Spline,
    ImagePlus,
} from 'lucide-react';
import { MenuItem, MenuSection } from './ToolbarMenu';
import { INFRA_GROUPS } from '../../utils/infraIcons';
import { useDropdown } from './useDropdown';
import {
    getTextMode,
    TEXT_MODES,
    type TextDiagramMode,
} from '../../utils/textDiagrams';
import { TextModeIcon } from '../FlowTextInput';

/**
 * Keeps a menu opened beside the tool rail inside the window: it slides up when it would run past
 * the bottom edge, and scrolls when it is taller than the space between the top bar and the bottom.
 */
function fitBesideRail(el: HTMLElement | null) {
    if (!el) return;
    const margin = 8;
    el.style.translate = '';
    el.style.maxHeight = '';
    const rect = el.getBoundingClientRect();
    const minTop =
        (document.querySelector('.board-topbar')?.getBoundingClientRect()
            .bottom ?? 0) + margin;
    const maxBottom = window.innerHeight - margin;
    const height = Math.min(rect.height, maxBottom - minTop);
    if (height < rect.height) {
        el.style.maxHeight = `${height}px`;
        el.style.overflowY = 'auto';
    }
    let shift = 0;
    if (rect.top + height > maxBottom) shift = maxBottom - (rect.top + height);
    if (rect.top + shift < minTop) shift = minTop - rect.top;
    el.style.translate = `0 ${shift}px`;
}

type DrawToolId = 'pen' | 'highlighter' | 'eraser';
const DRAW_TOOLS: {
    id: DrawToolId;
    label: string;
    key: string;
    icon: React.ReactNode;
}[] = [
    { id: 'pen', label: 'Pen', key: 'P', icon: <PenTool size={17} /> },
    {
        id: 'highlighter',
        label: 'Highlighter',
        key: 'M',
        icon: <Highlighter size={17} />,
    },
    { id: 'eraser', label: 'Eraser', key: 'E', icon: <Eraser size={17} /> },
];

type ArrowStyleId = 'straight' | 'orthogonal' | 'curved';
const ARROW_STYLES: {
    id: ArrowStyleId;
    label: string;
    icon: React.ReactNode;
}[] = [
    { id: 'straight', label: 'Straight', icon: <ArrowRight size={17} /> },
    {
        id: 'orthogonal',
        label: 'Corner (elbow)',
        icon: <CornerDownRight size={17} />,
    },
    { id: 'curved', label: 'Curved', icon: <Spline size={17} /> },
];

/** Tool button with a ▾ menu beside it (same look as the shape picker): click runs the shown tool. */
const ToolSplit: React.FC<{
    active: boolean;
    mainIcon: React.ReactNode;
    mainTitle: string;
    onMain: () => void;
    menuTitle: string;
    width?: number;
    children: (close: () => void) => React.ReactNode;
}> = ({
    active,
    mainIcon,
    mainTitle,
    onMain,
    menuTitle,
    width = 200,
    children,
}) => {
    const { open, setOpen, ref } = useDropdown();
    return (
        <div className="shape-dropdown-container" ref={ref}>
            <div className={`shape-split-btn ${active ? 'active' : ''}`}>
                <button
                    type="button"
                    className="shape-main-btn tool-split-main"
                    onClick={onMain}
                    title={mainTitle}
                >
                    {mainIcon}
                </button>
                <button
                    type="button"
                    className={`shape-arrow-btn ${open ? 'open' : ''}`}
                    onClick={(e) => {
                        e.stopPropagation();
                        setOpen((o) => !o);
                    }}
                    title={menuTitle}
                    aria-haspopup="menu"
                    aria-expanded={open}
                >
                    <ChevronDown size={11} />
                </button>
            </div>
            {open && (
                <div
                    ref={fitBesideRail}
                    className="tool-split-popover"
                    style={{ width }}
                    role="menu"
                >
                    {children(() => setOpen(false))}
                </div>
            )}
        </div>
    );
};

interface ToolPaletteProps {
    activeTool: ToolType;
    setActiveTool: (tool: ToolType) => void;
    activeColor: string;
    arrowStyle: 'straight' | 'orthogonal' | 'curved';
    setArrowStyle: (style: 'straight' | 'orthogonal' | 'curved') => void;
    nextStepNumber: number;
    activeShape: FlowShapeType;
    setActiveShape: (shape: FlowShapeType) => void;
    textMode: TextDiagramMode;
    setTextMode: (mode: TextDiagramMode) => void;
    lineStyle: LineStyle;
    setLineStyle: (style: LineStyle) => void;
    onInsertImage?: () => void;
}

export const ToolPalette: React.FC<ToolPaletteProps> = ({
    activeTool,
    setActiveTool,
    activeColor,
    arrowStyle,
    setArrowStyle,
    nextStepNumber,
    activeShape,
    setActiveShape,
    textMode,
    setTextMode,
    lineStyle,
    setLineStyle,
    onInsertImage,
}) => {
    const [showShapeMenu, setShowShapeMenu] = React.useState(false);
    const [shapeQuery, setShapeQuery] = React.useState('');
    const shapeMenuRef = React.useRef<HTMLDivElement>(null);
    // the draw button shows the active draw tool, else the last one picked (keys P / M / E switch it too)
    const [lastDraw, setLastDraw] = React.useState<DrawToolId>('pen');
    const activeDraw = DRAW_TOOLS.find((t) => t.id === activeTool);
    if (activeDraw && activeDraw.id !== lastDraw) setLastDraw(activeDraw.id); // adjusted during render, not in an effect
    const drawTool = activeDraw ?? DRAW_TOOLS.find((t) => t.id === lastDraw)!;
    const arrowTool =
        ARROW_STYLES.find((a) => a.id === arrowStyle) ?? ARROW_STYLES[0];

    React.useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (
                shapeMenuRef.current &&
                !shapeMenuRef.current.contains(e.target as Node)
            ) {
                setShowShapeMenu(false);
            }
        };
        if (showShapeMenu) {
            window.addEventListener('mousedown', handleClickOutside);
        }
        return () =>
            window.removeEventListener('mousedown', handleClickOutside);
    }, [showShapeMenu]);

    return (
        <nav className="floating-tools-card" aria-label="Main drawing tools">
            {/* Navigation & Select Tools */}
            <div className="tool-section">
                <button
                    type="button"
                    className={`tool-btn ${activeTool === 'select' ? 'active' : ''}`}
                    onClick={() => setActiveTool('select')}
                    title="Select & Move (V)"
                >
                    <MousePointer size={17} />
                </button>
                <button
                    type="button"
                    className={`tool-btn ${activeTool === 'pan' ? 'active' : ''}`}
                    onClick={() => setActiveTool('pan')}
                    title="Pan Hand tool (Space / H)"
                >
                    <Hand size={17} />
                </button>
            </div>

            <div className="tool-divider" />

            {/* Pen / Highlighter / Eraser: one split button showing the last one used */}
            <div className="tool-section">
                <ToolSplit
                    active={DRAW_TOOLS.some((t) => t.id === activeTool)}
                    mainIcon={drawTool.icon}
                    mainTitle={`${drawTool.label} (${drawTool.key})`}
                    onMain={() => setActiveTool(drawTool.id)}
                    menuTitle="Pen, highlighter, eraser"
                >
                    {(close) =>
                        DRAW_TOOLS.map((t) => (
                            <MenuItem
                                key={t.id}
                                icon={t.icon}
                                label={t.label}
                                hint={t.key}
                                active={activeTool === t.id}
                                onSelect={() => {
                                    setLastDraw(t.id);
                                    setActiveTool(t.id);
                                    close();
                                }}
                            />
                        ))
                    }
                </ToolSplit>
            </div>

            <div className="tool-divider" />

            {/* Flow & Diagram Nodes */}
            <div className="tool-section">
                {/* Process Flow Card */}
                <button
                    type="button"
                    className={`tool-btn ${activeTool === 'card' ? 'active' : ''}`}
                    onClick={() => setActiveTool('card')}
                    title="Add Process Card (C)"
                >
                    <Square size={17} />
                </button>

                {/* Flowchart & Decision Shapes Dropdown */}
                <div className="shape-dropdown-container" ref={shapeMenuRef}>
                    <div
                        className={`shape-split-btn ${activeTool === 'shape' ? 'active' : ''}`}
                    >
                        <button
                            type="button"
                            className="shape-main-btn"
                            onClick={() => setActiveTool('shape')}
                            title={`Flow Shape: ${getFlowShapeMeta(activeShape).name} (${getFlowShapeMeta(activeShape).desc})`}
                        >
                            <div className="shape-btn-icon">
                                {getFlowShapeMeta(activeShape).iconSvg(
                                    activeTool === 'shape'
                                        ? '#ffffff'
                                        : activeColor,
                                )}
                            </div>
                        </button>
                        <button
                            type="button"
                            className={`shape-arrow-btn ${showShapeMenu ? 'open' : ''}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowShapeMenu((prev) => !prev);
                            }}
                            title="Choose Flowchart Shape (Decision Diamond, Process, Terminal, Database, etc.)"
                        >
                            <ChevronDown size={11} />
                        </button>
                    </div>

                    {/* Shape Menu Dropdown Popover */}
                    {showShapeMenu && (
                        <div
                            ref={fitBesideRail}
                            className="flow-shape-menu-popover"
                        >
                            <div className="shape-menu-popover-header">
                                <span className="shape-menu-popover-title">
                                    Shapes
                                </span>
                                <span className="shape-menu-popover-sub">
                                    {FLOW_SHAPES.length} shapes
                                </span>
                            </div>
                            <input
                                className="rooms-input shape-menu-search"
                                type="search"
                                autoFocus
                                placeholder="Search shapes: server, database, firewall…"
                                value={shapeQuery}
                                onChange={(e) => setShapeQuery(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape')
                                        setShowShapeMenu(false);
                                }}
                            />
                            <div className="shape-menu-popover-scroll">
                                {FLOW_SHAPE_GROUPS.map((group) => {
                                    const q = shapeQuery.trim().toLowerCase();
                                    const shapes = FLOW_SHAPES.filter(
                                        (s) =>
                                            s.group === group &&
                                            (!q ||
                                                `${s.name} ${s.desc}`
                                                    .toLowerCase()
                                                    .includes(q)),
                                    );
                                    if (shapes.length === 0) return null;
                                    const compact = (
                                        INFRA_GROUPS as string[]
                                    ).includes(group);
                                    return (
                                        <React.Fragment key={group}>
                                            <div className="shape-menu-group-title">
                                                {compact
                                                    ? `Infrastructure · ${group}`
                                                    : group}
                                            </div>
                                            <div
                                                className={
                                                    compact
                                                        ? 'shape-menu-icon-grid'
                                                        : 'shape-menu-popover-grid'
                                                }
                                            >
                                                {shapes.map((s) => {
                                                    const isSelected =
                                                        activeShape === s.id;
                                                    const pick = () => {
                                                        setActiveShape(s.id);
                                                        setActiveTool('shape');
                                                        setShowShapeMenu(false);
                                                    };
                                                    return compact ? (
                                                        <button
                                                            key={s.id}
                                                            type="button"
                                                            className={`shape-icon-item ${isSelected ? 'active' : ''}`}
                                                            onClick={pick}
                                                            title={`${s.name} (${s.group})`}
                                                        >
                                                            {s.iconSvg(
                                                                isSelected
                                                                    ? activeColor
                                                                    : '#334155',
                                                            )}
                                                            <span>
                                                                {s.name}
                                                            </span>
                                                        </button>
                                                    ) : (
                                                        <button
                                                            key={s.id}
                                                            type="button"
                                                            className={`shape-popover-item ${isSelected ? 'active' : ''}`}
                                                            onClick={pick}
                                                        >
                                                            <div className="shape-popover-icon-box">
                                                                {s.iconSvg(
                                                                    isSelected
                                                                        ? activeColor
                                                                        : '#334155',
                                                                )}
                                                            </div>
                                                            <div className="shape-popover-text">
                                                                <span className="shape-popover-name">
                                                                    {s.name}
                                                                </span>
                                                                <span className="shape-popover-desc">
                                                                    {s.desc}
                                                                </span>
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </React.Fragment>
                                    );
                                })}
                                {FLOW_SHAPES.every(
                                    (s) =>
                                        !`${s.name} ${s.desc}`
                                            .toLowerCase()
                                            .includes(
                                                shapeQuery.trim().toLowerCase(),
                                            ),
                                ) && (
                                    <p className="shape-menu-empty">
                                        No shape matches “{shapeQuery}”
                                    </p>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Step Badge Generator */}
                <button
                    type="button"
                    className={`tool-btn step-tool ${activeTool === 'step' ? 'active' : ''}`}
                    onClick={() => setActiveTool('step')}
                    title={`Add Circled Step Badge #${nextStepNumber} (S)`}
                >
                    <div className="step-tool-badge">
                        <span>{nextStepNumber}</span>
                    </div>
                </button>
            </div>

            <div className="tool-divider" />

            {/* Connectors: arrow style + line options in one split button; branch stays separate */}
            <div className="tool-section">
                <ToolSplit
                    active={activeTool === 'arrow'}
                    mainIcon={arrowTool.icon}
                    mainTitle={`${arrowTool.label} arrow (A)${lineStyle.dashed ? ', dashed' : ''}${lineStyle.arrowheads ? '' : ', no arrowhead'}`}
                    onMain={() => setActiveTool('arrow')}
                    menuTitle="Arrow style and line options"
                    width={220}
                >
                    {(close) => (
                        <>
                            <MenuSection title="Arrow" />
                            {ARROW_STYLES.map((a) => (
                                <MenuItem
                                    key={a.id}
                                    icon={a.icon}
                                    label={a.label}
                                    active={arrowStyle === a.id}
                                    onSelect={() => {
                                        setArrowStyle(a.id);
                                        setActiveTool('arrow');
                                        close();
                                    }}
                                />
                            ))}
                            <MenuSection title="Line (new arrows)" />
                            <label className="line-option-row">
                                <input
                                    type="checkbox"
                                    checked={lineStyle.dashed}
                                    onChange={(e) =>
                                        setLineStyle({
                                            ...lineStyle,
                                            dashed: e.target.checked,
                                        })
                                    }
                                />
                                <svg width="34" height="10" aria-hidden="true">
                                    <line
                                        x1="2"
                                        y1="5"
                                        x2="32"
                                        y2="5"
                                        stroke="#334155"
                                        strokeWidth="2.2"
                                        strokeDasharray="5 4"
                                        strokeLinecap="round"
                                    />
                                </svg>
                                <span>Dashed line</span>
                            </label>
                            <label className="line-option-row">
                                <input
                                    type="checkbox"
                                    checked={lineStyle.arrowheads}
                                    onChange={(e) =>
                                        setLineStyle({
                                            ...lineStyle,
                                            arrowheads: e.target.checked,
                                        })
                                    }
                                />
                                <svg width="34" height="10" aria-hidden="true">
                                    <path
                                        d="M 2 5 H 31 M 25 1 L 31 5 L 25 9"
                                        stroke="#334155"
                                        strokeWidth="2.2"
                                        fill="none"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                </svg>
                                <span>Arrowhead</span>
                            </label>
                        </>
                    )}
                </ToolSplit>

                {/* Branch Split */}
                <button
                    type="button"
                    className={`tool-btn ${activeTool === 'branch' ? 'active' : ''}`}
                    onClick={() => setActiveTool('branch')}
                    title="Branch Split Connector (B)"
                >
                    <GitFork size={17} />
                </button>
            </div>

            <div className="tool-divider" />

            {/* Text & Artboard Frame */}
            <div className="tool-section">
                <button
                    type="button"
                    className={`tool-btn ${activeTool === 'text' ? 'active' : ''}`}
                    onClick={() => setActiveTool('text')}
                    title="Text Note / Label (T)"
                >
                    <Type size={17} />
                </button>

                {/* Text diagram: one entry per kind; the button keeps the last one */}
                <ToolSplit
                    active={activeTool === 'flowtext'}
                    mainIcon={<TextModeIcon mode={textMode} size={17} />}
                    mainTitle={`Text diagram: ${getTextMode(textMode).label} (W). Click the board, then type`}
                    onMain={() => setActiveTool('flowtext')}
                    menuTitle="Choose what to write: flow, mind map, tables, notes, page layout"
                    width={280}
                >
                    {(close) => (
                        <>
                            <MenuSection title="Text diagram" />
                            {TEXT_MODES.map((m) => (
                                <MenuItem
                                    key={m.id}
                                    icon={<TextModeIcon mode={m.id} />}
                                    label={
                                        <span className="style-opt">
                                            <span className="style-opt-name">
                                                {m.label}
                                            </span>
                                            <span className="style-opt-hint">
                                                {m.hint}
                                            </span>
                                        </span>
                                    }
                                    active={
                                        textMode === m.id &&
                                        activeTool === 'flowtext'
                                    }
                                    onSelect={() => {
                                        setTextMode(m.id);
                                        setActiveTool('flowtext');
                                        close();
                                    }}
                                />
                            ))}
                        </>
                    )}
                </ToolSplit>

                <button
                    type="button"
                    className={`tool-btn ${activeTool === 'artboard' ? 'active' : ''}`}
                    onClick={() => setActiveTool('artboard')}
                    title="Artboard Frame (F): drag to frame an area for export"
                >
                    <Frame size={17} />
                </button>

                {onInsertImage && (
                    <button
                        type="button"
                        className="tool-btn"
                        onClick={onInsertImage}
                        title="Insert image or SVG (you can also drag files onto the board or paste them)"
                    >
                        <ImagePlus size={17} />
                    </button>
                )}
            </div>
        </nav>
    );
};
