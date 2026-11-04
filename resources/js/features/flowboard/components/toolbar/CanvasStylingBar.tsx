import React from 'react';
import type { ToolType, FontFamily, BranchStyle } from '../../types/board';
import {
    getStyleSpec,
    STYLES,
    type DiagramStyle,
    type StyleSpec,
} from '../../utils/diagramStyle';
import { BRUSH_SIZES } from '../../utils/constants';
import { ArrowRight } from 'lucide-react';
import { ColorMenu } from './ColorMenus';
import { MenuItem, MenuSection, ToolbarMenu } from './ToolbarMenu';
import {
    FONT_CATEGORIES,
    FONTS,
    fontStack,
    getFontInfo,
} from '../../utils/fonts';

const CANVASES: { id: 'whiteboard' | 'dots' | 'slate'; label: string }[] = [
    { id: 'whiteboard', label: 'White' },
    { id: 'dots', label: 'Dot grid' },
    { id: 'slate', label: 'Dark' },
];

/** Tiny live sample of a diagram style: a box and an arrow on the style's canvas */
const StyleSwatch: React.FC<{ spec: StyleSpec; size?: 'sm' | 'md' }> = ({
    spec,
    size = 'md',
}) => {
    const [w, h] = size === 'sm' ? [22, 16] : [40, 26];
    const k = w / 40;
    const blue = '#2563eb';
    const sw = Math.min(2.6, spec.stroke(2.2)) * k;
    return (
        <svg
            width={w}
            height={h}
            viewBox="0 0 40 26"
            className="style-swatch"
            aria-hidden="true"
        >
            <rect
                x="0.5"
                y="0.5"
                width="39"
                height="25"
                rx="5"
                fill={spec.canvas?.color ?? '#ffffff'}
                stroke="#e2e8f0"
            />
            {spec.shadow === 'hard' && (
                <rect
                    x="8"
                    y="8"
                    width="14"
                    height="12"
                    rx={Math.min(spec.radius(4), 4)}
                    fill="#0f172a"
                />
            )}
            <rect
                x="6"
                y="6"
                width="14"
                height="12"
                rx={Math.min(spec.radius(4), 4)}
                fill={spec.paint('#ffffff', blue)}
                stroke={spec.edge(blue)}
                strokeWidth={sw / k}
                filter={
                    spec.shadow === 'soft'
                        ? 'drop-shadow(0 1px 2px rgba(15,23,42,0.2))'
                        : undefined
                }
            />
            {spec.rough && (
                <rect
                    x="7.2"
                    y="5.2"
                    width="14"
                    height="12"
                    rx="3"
                    fill="none"
                    stroke={spec.edge(blue)}
                    strokeWidth="0.8"
                    opacity="0.6"
                />
            )}
            <path
                d="M 22 12 H 34"
                stroke={spec.wire('#334155')}
                strokeWidth={sw / k}
                strokeLinecap="round"
            />
            <path
                d={
                    spec.filledHeads
                        ? 'M 31 9 L 35.5 12 L 31 15 Z'
                        : 'M 31 9 L 35 12 L 31 15'
                }
                fill={spec.filledHeads ? spec.wire('#334155') : 'none'}
                stroke={spec.wire('#334155')}
                strokeWidth={1.4}
                strokeLinejoin="round"
            />
        </svg>
    );
};

interface CanvasStylingBarProps {
    activeTool: ToolType;
    activeColor: string;
    setActiveColor: (color: string) => void;
    brushSize: number;
    setBrushSize: (size: number) => void;
    fontFamily: FontFamily;
    setFontFamily: (font: FontFamily) => void;
    gridType: 'whiteboard' | 'dots' | 'grid' | 'slate';
    setGridType: (grid: 'whiteboard' | 'dots' | 'grid' | 'slate') => void;
    diagramStyle: DiagramStyle;
    setDiagramStyle: (style: DiagramStyle) => void;
    arrowStyle: 'straight' | 'orthogonal' | 'curved';
    cornerCount: 'auto' | 1 | 2 | 3;
    setCornerCount: (count: 'auto' | 1 | 2 | 3) => void;
    branchStyle?: BranchStyle;
    setBranchStyle?: (style: BranchStyle) => void;
    branchArrowheads?: boolean;
    setBranchArrowheads?: (show: boolean) => void;
}

export const CanvasStylingBar: React.FC<CanvasStylingBarProps> = ({
    activeTool,
    activeColor,
    setActiveColor,
    brushSize,
    setBrushSize,
    fontFamily,
    setFontFamily,
    gridType,
    setGridType,
    diagramStyle,
    setDiagramStyle,
    arrowStyle,
    cornerCount,
    setCornerCount,
    branchStyle = 'branch-split',
    setBranchStyle,
    branchArrowheads = true,
    setBranchArrowheads,
}) => {
    return (
        <div className="canvas-styling-group">
            {/* Color, size, font, drawing style and canvas: one dropdown tile each */}
            <ColorMenu
                activeColor={activeColor}
                setActiveColor={setActiveColor}
            />

            <ToolbarMenu
                icon={
                    <span
                        className="bar-size-dot"
                        style={{
                            width: Math.min(14, brushSize * 1.6),
                            height: Math.min(14, brushSize * 1.6),
                            background: activeColor,
                        }}
                    />
                }
                label="Size"
                title={`Stroke size: ${BRUSH_SIZES.find((b) => b.size === brushSize)?.label ?? brushSize + 'px'}`}
                width={170}
            >
                {(close) =>
                    BRUSH_SIZES.map((b) => (
                        <MenuItem
                            key={b.size}
                            icon={
                                <span className="bar-size-preview">
                                    <span
                                        style={{
                                            width: b.size * 2,
                                            height: b.size * 2,
                                            background: activeColor,
                                        }}
                                    />
                                </span>
                            }
                            label={`${b.label} (${b.size}px)`}
                            active={brushSize === b.size}
                            onSelect={() => {
                                setBrushSize(b.size);
                                close();
                            }}
                        />
                    ))
                }
            </ToolbarMenu>

            <ToolbarMenu
                icon={
                    <span
                        className="bar-font-glyph"
                        style={{ fontFamily: fontStack(fontFamily) }}
                    >
                        Aa
                    </span>
                }
                label={getFontInfo(fontFamily).label}
                title={`Font: ${getFontInfo(fontFamily).id}`}
                width={230}
            >
                {(close) =>
                    FONT_CATEGORIES.map((cat) => (
                        <React.Fragment key={cat}>
                            <MenuSection title={cat} />
                            {FONTS.filter((f) => f.category === cat).map(
                                (f) => (
                                    <MenuItem
                                        key={f.id}
                                        label={
                                            <span
                                                style={{
                                                    fontFamily: fontStack(f.id),
                                                    fontSize: f.previewSize + 2,
                                                }}
                                            >
                                                {f.label}
                                            </span>
                                        }
                                        hint={
                                            f.label === f.id ? undefined : f.id
                                        }
                                        active={fontFamily === f.id}
                                        onSelect={() => {
                                            setFontFamily(f.id);
                                            close();
                                        }}
                                    />
                                ),
                            )}
                        </React.Fragment>
                    ))
                }
            </ToolbarMenu>

            <div className="tool-divider" />

            <ToolbarMenu
                icon={
                    <StyleSwatch spec={getStyleSpec(diagramStyle)} size="sm" />
                }
                label={getStyleSpec(diagramStyle).label}
                title="Diagram style: how shapes and arrows are drawn"
                width={290}
            >
                {(close) => (
                    <>
                        <MenuSection title="Diagram style" />
                        {STYLES.map((spec) => (
                            <MenuItem
                                key={spec.id}
                                icon={<StyleSwatch spec={spec} />}
                                label={
                                    <span className="style-opt">
                                        <span className="style-opt-name">
                                            {spec.label}
                                        </span>
                                        <span className="style-opt-hint">
                                            {spec.hint}
                                        </span>
                                    </span>
                                }
                                active={diagramStyle === spec.id}
                                onSelect={() => {
                                    setDiagramStyle(spec.id);
                                    close();
                                }}
                            />
                        ))}
                    </>
                )}
            </ToolbarMenu>

            <ToolbarMenu
                icon={<span className={`bar-canvas-glyph grid-${gridType}`} />}
                label={
                    CANVASES.find((c) => c.id === gridType)?.label ?? 'Canvas'
                }
                title="Canvas background"
                width={190}
            >
                {(close) => (
                    <>
                        {getStyleSpec(diagramStyle).canvas && (
                            <p className="bar-menu-note">
                                The {getStyleSpec(diagramStyle).label} style
                                uses its own canvas. This choice applies to the
                                other styles.
                            </p>
                        )}
                        {CANVASES.map((c) => (
                            <MenuItem
                                key={c.id}
                                icon={
                                    <span
                                        className={`bar-canvas-glyph grid-${c.id}`}
                                    />
                                }
                                label={c.label}
                                active={gridType === c.id}
                                onSelect={() => {
                                    setGridType(c.id);
                                    close();
                                }}
                            />
                        ))}
                    </>
                )}
            </ToolbarMenu>

            {/* Corner Count Selector when drawing Corner Arrows */}
            {activeTool === 'arrow' && arrowStyle === 'orthogonal' && (
                <>
                    <div className="tool-divider" />
                    <div
                        className="style-segmented-control"
                        title="Set corners for new arrows"
                    >
                        {(['auto', 1, 2, 3] as const).map((cnt) => (
                            <button
                                key={cnt}
                                type="button"
                                className={`seg-btn ${cornerCount === cnt ? 'active' : ''}`}
                                onClick={() => setCornerCount(cnt)}
                                title={
                                    cnt === 'auto'
                                        ? 'Auto-route corner count'
                                        : `${cnt} corner${cnt > 1 ? 's' : ''}`
                                }
                            >
                                <span>
                                    {cnt === 'auto' ? 'Auto' : `${cnt}`}
                                </span>
                            </button>
                        ))}
                    </div>
                </>
            )}

            {/* Branch Style Selector when drawing new Branches */}
            {activeTool === 'branch' && (
                <>
                    <div className="tool-divider" />
                    <div
                        className="style-segmented-control"
                        title="Branch Style"
                    >
                        <button
                            type="button"
                            className={`seg-btn ${branchStyle === 'branch-split' ? 'active' : ''}`}
                            onClick={() =>
                                setBranchStyle && setBranchStyle('branch-split')
                            }
                            title="Fork / Split: smooth natural curve"
                        >
                            <span>Fork</span>
                        </button>
                        <button
                            type="button"
                            className={`seg-btn ${branchStyle === 'branch-brace' ? 'active' : ''}`}
                            onClick={() =>
                                setBranchStyle && setBranchStyle('branch-brace')
                            }
                            title="Curly Brace: whiteboard bracket {"
                        >
                            <span>Brace</span>
                        </button>
                        <button
                            type="button"
                            className={`seg-btn ${branchStyle === 'branch-tree' ? 'active' : ''}`}
                            onClick={() =>
                                setBranchStyle && setBranchStyle('branch-tree')
                            }
                            title="Tree / Orthogonal"
                        >
                            <span>Tree</span>
                        </button>
                    </div>
                    <button
                        type="button"
                        className={`icon-btn small ${branchArrowheads ? 'active' : ''}`}
                        onClick={() =>
                            setBranchArrowheads &&
                            setBranchArrowheads(!branchArrowheads)
                        }
                        title="Toggle arrowheads at branch tips"
                    >
                        <ArrowRight size={13} />
                    </button>
                </>
            )}
        </div>
    );
};
