import React from 'react';
import type { TextDiagramMode } from '../utils/textDiagrams';
import type { ArrowLinePatch } from '../utils/arrowStyle';
import type {
    ToolType,
    BoardElement,
    FontFamily,
    BranchStyle,
    FlowShapeType,
    LineStyle,
} from '../types/board';
import type { DiagramStyle } from '../utils/diagramStyle';
import type { AlignActionType } from '../utils/alignment';
import { HeaderLeftIsland } from './toolbar/HeaderLeftIsland';
import { ToolPalette } from './toolbar/ToolPalette';
import { HeaderRightIsland } from './toolbar/HeaderRightIsland';
import { StyleCard } from './toolbar/StyleCard';
import { ZoomControls } from './toolbar/ZoomControls';

interface ToolbarProps {
    activeTool: ToolType;
    setActiveTool: (tool: ToolType) => void;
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
    canUndo: boolean;
    canRedo: boolean;
    onUndo: () => void;
    onRedo: () => void;
    onClear: () => void;
    onExportPng: (mode?: 'view' | 'content') => void;
    onImportMermaid?: () => void;
    pngScale: number;
    setPngScale: (scale: number) => void;
    onExportSvg: (mode?: 'view' | 'content') => void;
    onExportJson: () => void;
    onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
    zoom: number;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onResetZoom: () => void;
    onFitScreen: () => void;
    onShowShortcuts?: () => void;
    onToggleLock?: () => void;
    onStartPresentation: () => void;
    nextStepNumber: number;
    selectedElement: BoardElement | null;
    selectedElements?: BoardElement[];
    onDeleteSelected: () => void;
    onCopy: () => void;
    onPaste: () => void;
    onDuplicate: () => void;
    canPaste: boolean;
    onGroup?: () => void;
    onUngroup?: () => void;
    onUpdateGroupLabel?: (groupId: string, label: string) => void;
    onUpdateGroupBgFill?: (
        groupId: string,
        bgFill: string,
        color?: string,
    ) => void;
    onUpdateGroupBorderStyle?: (
        groupId: string,
        borderStyle: 'solid' | 'dashed' | 'none',
    ) => void;
    onBringToFront?: () => void;
    onSendToBack?: () => void;
    onBringForward?: () => void;
    onSendBackward?: () => void;
    onAlign?: (action: AlignActionType) => void;
    arrowStyle: 'straight' | 'orthogonal' | 'curved';
    setArrowStyle: (style: 'straight' | 'orthogonal' | 'curved') => void;
    cornerCount: 'auto' | 1 | 2 | 3;
    setCornerCount: (count: 'auto' | 1 | 2 | 3) => void;
    onUpdateConnectorStyle?: (
        style: 'straight' | 'orthogonal' | 'curved',
        cornerMode?: 'auto' | 'horizontal-first' | 'vertical-first',
    ) => void;
    onUpdateConnectorCornerCount?: (count: 'auto' | 1 | 2 | 3) => void;
    lineStyle: LineStyle;
    setLineStyle: (style: LineStyle) => void;
    /** Opens the image picker; undefined when the board is read-only */
    onInsertImage?: () => void;
    onUpdateConnectorLine?: (patch: ArrowLinePatch) => void;
    branchStyle?: BranchStyle;
    setBranchStyle?: (style: BranchStyle) => void;
    branchArrowheads?: boolean;
    setBranchArrowheads?: (show: boolean) => void;
    onUpdateBranchStyle?: (
        style: BranchStyle,
        showArrowheads?: boolean,
    ) => void;
    onAddBranchTarget?: () => void;
    onExportArtboard?: (format: 'png' | 'svg' | 'json') => void;
    onImportArtboard?: (e: React.ChangeEvent<HTMLInputElement>) => void;
    activeShape: FlowShapeType;
    setActiveShape: (shape: FlowShapeType) => void;
    textMode: TextDiagramMode;
    setTextMode: (mode: TextDiagramMode) => void;
    onUpdateElementBgFill?: (bgFill: string) => void;
    onUpdateConnectorLabel?: (label: string) => void;
    onOpenElementEditor?: () => void;
    /** Board switcher and board-level actions, shown in the top bar after the brand */
    boardControls?: React.ReactNode;
    /** Presence, share and account, shown at the right end of the top bar */
    roomControls?: React.ReactNode;
}

export const Toolbar: React.FC<ToolbarProps> = ({
    activeTool,
    setActiveTool,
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
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    onClear,
    onExportPng,
    onImportMermaid,
    pngScale,
    setPngScale,
    onExportSvg,
    onExportJson,
    onImportJson,
    zoom,
    onZoomIn,
    onZoomOut,
    onResetZoom,
    onFitScreen,
    onShowShortcuts,
    onToggleLock,
    onStartPresentation,
    nextStepNumber,
    selectedElement,
    selectedElements = [],
    onDeleteSelected,
    onCopy,
    onPaste,
    onDuplicate,
    canPaste,
    onGroup,
    onUngroup,
    onUpdateGroupLabel,
    onUpdateGroupBgFill,
    onUpdateGroupBorderStyle,
    onBringToFront,
    onSendToBack,
    onBringForward,
    onSendBackward,
    onAlign,
    arrowStyle,
    setArrowStyle,
    cornerCount,
    setCornerCount,
    onUpdateConnectorStyle,
    onUpdateConnectorCornerCount,
    lineStyle,
    setLineStyle,
    onInsertImage,
    onUpdateConnectorLine,
    branchStyle = 'branch-split',
    setBranchStyle,
    branchArrowheads = true,
    setBranchArrowheads,
    onUpdateBranchStyle,
    onAddBranchTarget,
    onExportArtboard,
    onImportArtboard,
    activeShape,
    setActiveShape,
    textMode,
    setTextMode,
    onUpdateElementBgFill,
    onUpdateConnectorLabel,
    onOpenElementEditor,
    boardControls,
    roomControls,
}) => {
    return (
        <div className="toolbar-root">
            {/* Top app bar: brand and board on the left, history, export and sharing on the right */}
            <header className="board-topbar">
                <div className="topbar-section">
                    <HeaderLeftIsland />
                    {boardControls}
                </div>
                <div className="topbar-section">
                    <HeaderRightIsland
                        canUndo={canUndo}
                        canRedo={canRedo}
                        onUndo={onUndo}
                        onRedo={onRedo}
                        canPaste={canPaste}
                        onPaste={onPaste}
                        onClear={onClear}
                        onStartPresentation={onStartPresentation}
                        onExportPng={onExportPng}
                        onImportMermaid={onImportMermaid}
                        pngScale={pngScale}
                        setPngScale={setPngScale}
                        onExportSvg={onExportSvg}
                        onExportJson={onExportJson}
                        onImportJson={onImportJson}
                        onImportArtboard={onImportArtboard}
                    />
                    {roomControls}
                </div>
            </header>

            {/* Drawing tools: vertical rail on the left edge */}
            <ToolPalette
                activeTool={activeTool}
                setActiveTool={setActiveTool}
                activeColor={activeColor}
                arrowStyle={arrowStyle}
                setArrowStyle={setArrowStyle}
                nextStepNumber={nextStepNumber}
                activeShape={activeShape}
                setActiveShape={setActiveShape}
                textMode={textMode}
                setTextMode={setTextMode}
                lineStyle={lineStyle}
                setLineStyle={setLineStyle}
                onInsertImage={onInsertImage}
            />

            {/* Floating Style & Contextual Inspector Bar */}
            <StyleCard
                activeTool={activeTool}
                activeColor={activeColor}
                setActiveColor={setActiveColor}
                brushSize={brushSize}
                setBrushSize={setBrushSize}
                fontFamily={fontFamily}
                setFontFamily={setFontFamily}
                gridType={gridType}
                setGridType={setGridType}
                diagramStyle={diagramStyle}
                setDiagramStyle={setDiagramStyle}
                selectedElement={selectedElement}
                selectedElements={selectedElements}
                onDeleteSelected={onDeleteSelected}
                onCopy={onCopy}
                onDuplicate={onDuplicate}
                onGroup={onGroup}
                onUngroup={onUngroup}
                onToggleLock={onToggleLock}
                onUpdateGroupLabel={onUpdateGroupLabel}
                onUpdateGroupBgFill={onUpdateGroupBgFill}
                onUpdateGroupBorderStyle={onUpdateGroupBorderStyle}
                onBringToFront={onBringToFront}
                onSendToBack={onSendToBack}
                onBringForward={onBringForward}
                onSendBackward={onSendBackward}
                onAlign={onAlign}
                arrowStyle={arrowStyle}
                cornerCount={cornerCount}
                setCornerCount={setCornerCount}
                onUpdateConnectorStyle={onUpdateConnectorStyle}
                onUpdateConnectorCornerCount={onUpdateConnectorCornerCount}
                onUpdateConnectorLine={onUpdateConnectorLine}
                branchStyle={branchStyle}
                setBranchStyle={setBranchStyle}
                branchArrowheads={branchArrowheads}
                setBranchArrowheads={setBranchArrowheads}
                onUpdateBranchStyle={onUpdateBranchStyle}
                onAddBranchTarget={onAddBranchTarget}
                onExportArtboard={onExportArtboard}
                onUpdateElementBgFill={onUpdateElementBgFill}
                onUpdateConnectorLabel={onUpdateConnectorLabel}
                onOpenElementEditor={onOpenElementEditor}
            />

            {/* Bottom Right Canvas Navigation Controls */}
            <ZoomControls
                zoom={zoom}
                onZoomIn={onZoomIn}
                onZoomOut={onZoomOut}
                onResetZoom={onResetZoom}
                onFitScreen={onFitScreen}
                onShowShortcuts={onShowShortcuts}
            />
        </div>
    );
};
