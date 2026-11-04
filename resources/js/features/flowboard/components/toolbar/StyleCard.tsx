import React from 'react';
import type { ArrowLinePatch } from '../../utils/arrowStyle';
import type {
    BoardElement,
    ToolType,
    FontFamily,
    BranchStyle,
} from '../../types/board';
import type { DiagramStyle } from '../../utils/diagramStyle';
import type { AlignActionType } from '../../utils/alignment';
import { requestRename } from '../../utils/renameRequest';
import {
    ArrowRight,
    Copy,
    CopyPlus,
    CornerDownRight,
    Edit3,
    Group,
    Spline,
    Trash2,
    Ungroup,
} from 'lucide-react';
import { GroupBorderMenu, GroupColorMenu } from './GroupStyleMenus';
import { AlignMenu } from './AlignMenu';
import { OrderMenu } from './OrderMenu';
import { SingleElementBar } from './SingleElementBar';
import { CanvasStylingBar } from './CanvasStylingBar';

interface StyleCardProps {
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
    selectedElement: BoardElement | null;
    selectedElements: BoardElement[];
    onDeleteSelected: () => void;
    onCopy: () => void;
    onDuplicate: () => void;
    onGroup?: () => void;
    onUngroup?: () => void;
    onToggleLock?: () => void;
    onBringToFront?: () => void;
    onSendToBack?: () => void;
    onBringForward?: () => void;
    onSendBackward?: () => void;
    onAlign?: (action: AlignActionType) => void;
    arrowStyle: 'straight' | 'orthogonal' | 'curved';
    cornerCount: 'auto' | 1 | 2 | 3;
    setCornerCount: (count: 'auto' | 1 | 2 | 3) => void;
    onUpdateConnectorStyle?: (
        style: 'straight' | 'orthogonal' | 'curved',
        cornerMode?: 'auto' | 'horizontal-first' | 'vertical-first',
    ) => void;
    onUpdateConnectorCornerCount?: (count: 'auto' | 1 | 2 | 3) => void;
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
    onUpdateElementBgFill?: (bgFill: string) => void;
    onUpdateConnectorLabel?: (label: string) => void;
    onOpenElementEditor?: () => void;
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
}

export const StyleCard: React.FC<StyleCardProps> = (props) => {
    const {
        selectedElement,
        selectedElements,
        onDeleteSelected,
        onCopy,
        onDuplicate,
        onGroup,
        onUngroup,
        onBringToFront,
        onSendToBack,
        onBringForward,
        onSendBackward,
        onAlign,
    } = props;

    const hasGroupedElements = selectedElements.some((el) => !!el.groupId);
    const firstGroupId = selectedElements[0]?.groupId;
    const isAllSameGroup =
        !!firstGroupId &&
        selectedElements.every((el) => el.groupId === firstGroupId);

    const renameGroup = (groupId: string) => {
        const cur =
            selectedElements.find((e) => e.groupId === groupId)?.groupLabel ||
            'Group';
        void requestRename({
            title: 'Rename group',
            label: 'Group name',
            value: cur,
        }).then((name) => {
            if (name) props.onUpdateGroupLabel?.(groupId, name);
        });
    };

    return (
        <aside
            className={`floating-style-card ${selectedElement || selectedElements.length > 0 ? 'is-selection' : ''}`}
            aria-label="Style and element properties"
        >
            {selectedElements.length > 1 ? (
                /* Multi-selection Context Bar */
                <div className="selection-context-group">
                    {isAllSameGroup &&
                    firstGroupId &&
                    props.onUpdateGroupLabel ? (
                        // the whole group is selected: its name badge is the rename button
                        <button
                            type="button"
                            className="selection-count-badge group-badge group-badge-btn"
                            onClick={() => renameGroup(firstGroupId)}
                            title="Rename group"
                        >
                            <Group size={12} />
                            <span>
                                {selectedElements[0]?.groupLabel || 'Group'}
                            </span>
                            <Edit3 size={11} className="group-badge-edit" />
                        </button>
                    ) : (
                        <div
                            className={`selection-count-badge ${isAllSameGroup ? 'group-badge' : ''}`}
                        >
                            {isAllSameGroup ? <Group size={12} /> : null}
                            <span>
                                {isAllSameGroup
                                    ? selectedElements[0]?.groupLabel || 'Group'
                                    : `${selectedElements.length} selected`}
                            </span>
                        </div>
                    )}

                    {/* Mixed selection that includes a group: separate rename tile (the badge only says "N selected") */}
                    {!isAllSameGroup &&
                        firstGroupId &&
                        props.onUpdateGroupLabel && (
                            <button
                                type="button"
                                className="action-pill-btn btn-secondary-pill"
                                onClick={() => renameGroup(firstGroupId)}
                                title="Rename group container"
                            >
                                <Edit3 size={11} />
                                <span>
                                    {selectedElements.find(
                                        (e) => e.groupId === firstGroupId,
                                    )?.groupLabel || 'Rename'}
                                </span>
                            </button>
                        )}

                    {firstGroupId && props.onUpdateGroupBgFill && (
                        <GroupColorMenu
                            bgFill={
                                selectedElements.find(
                                    (e) => e.groupId === firstGroupId,
                                )?.groupBgFill
                            }
                            onPick={(bg, color) =>
                                props.onUpdateGroupBgFill!(
                                    firstGroupId,
                                    bg,
                                    color,
                                )
                            }
                        />
                    )}
                    {firstGroupId && props.onUpdateGroupBorderStyle && (
                        <GroupBorderMenu
                            value={
                                selectedElements.find(
                                    (e) => e.groupId === firstGroupId,
                                )?.groupBorderStyle
                            }
                            onPick={(style) =>
                                props.onUpdateGroupBorderStyle!(
                                    firstGroupId,
                                    style,
                                )
                            }
                        />
                    )}

                    <div className="tool-divider" />
                    {props.onUpdateConnectorStyle &&
                        selectedElements.some((el) => el.type === 'arrow') && (
                            <>
                                <div
                                    className="style-segmented-control"
                                    title="Line style for selected arrows"
                                >
                                    <button
                                        type="button"
                                        className="seg-btn"
                                        onClick={() =>
                                            props.onUpdateConnectorStyle?.(
                                                'straight',
                                            )
                                        }
                                        title="Straight arrows"
                                    >
                                        <ArrowRight size={13} />
                                    </button>
                                    <button
                                        type="button"
                                        className="seg-btn"
                                        onClick={() =>
                                            props.onUpdateConnectorStyle?.(
                                                'orthogonal',
                                            )
                                        }
                                        title="Corner (elbow) arrows"
                                    >
                                        <CornerDownRight size={13} />
                                    </button>
                                    <button
                                        type="button"
                                        className="seg-btn"
                                        onClick={() =>
                                            props.onUpdateConnectorStyle?.(
                                                'curved',
                                            )
                                        }
                                        title="Curved arrows"
                                    >
                                        <Spline size={13} />
                                    </button>
                                </div>
                                <div className="tool-divider" />
                            </>
                        )}
                    <AlignMenu onAlign={onAlign} />
                    <OrderMenu
                        onBringToFront={onBringToFront}
                        onSendToBack={onSendToBack}
                        onBringForward={onBringForward}
                        onSendBackward={onSendBackward}
                    />
                    <div className="tool-divider" />
                    {onGroup && (
                        <button
                            type="button"
                            className="action-pill-btn btn-secondary-pill"
                            onClick={onGroup}
                            title="Group selected elements (Cmd+G)"
                        >
                            <Group size={13} />
                            <span>Group</span>
                        </button>
                    )}
                    {onUngroup && hasGroupedElements && (
                        <button
                            type="button"
                            className="action-pill-btn btn-secondary-pill"
                            onClick={onUngroup}
                            title="Ungroup elements (Cmd+Shift+G)"
                        >
                            <Ungroup size={13} />
                            <span>Ungroup</span>
                        </button>
                    )}
                    <button
                        type="button"
                        className="action-pill-btn btn-secondary-pill"
                        onClick={onCopy}
                        title="Copy selected elements (Cmd+C)"
                    >
                        <Copy size={13} />
                        <span>Copy</span>
                    </button>
                    <button
                        type="button"
                        className="action-pill-btn btn-secondary-pill"
                        onClick={onDuplicate}
                        title="Duplicate selected elements (Cmd+D)"
                    >
                        <CopyPlus size={13} />
                        <span>Duplicate</span>
                    </button>
                    <button
                        type="button"
                        className="action-pill-btn btn-danger-pill"
                        onClick={onDeleteSelected}
                        title="Delete selected elements (Delete/Backspace)"
                    >
                        <Trash2 size={13} />
                        <span>Delete</span>
                    </button>
                </div>
            ) : selectedElement ? (
                /* Single Element Context Bar */
                <SingleElementBar
                    selectedElement={selectedElement}
                    activeColor={props.activeColor}
                    setActiveColor={props.setActiveColor}
                    onDeleteSelected={onDeleteSelected}
                    onCopy={onCopy}
                    onDuplicate={onDuplicate}
                    onBringToFront={onBringToFront}
                    onSendToBack={onSendToBack}
                    onBringForward={onBringForward}
                    onSendBackward={onSendBackward}
                    onUpdateConnectorStyle={props.onUpdateConnectorStyle}
                    onUpdateConnectorCornerCount={
                        props.onUpdateConnectorCornerCount
                    }
                    onUpdateConnectorLine={props.onUpdateConnectorLine}
                    onUpdateBranchStyle={props.onUpdateBranchStyle}
                    onAddBranchTarget={props.onAddBranchTarget}
                    onExportArtboard={props.onExportArtboard}
                    onUngroup={onUngroup}
                    onToggleLock={props.onToggleLock}
                    onUpdateElementBgFill={props.onUpdateElementBgFill}
                    onUpdateConnectorLabel={props.onUpdateConnectorLabel}
                    onOpenElementEditor={props.onOpenElementEditor}
                    onUpdateGroupLabel={props.onUpdateGroupLabel}
                    onUpdateGroupBgFill={props.onUpdateGroupBgFill}
                />
            ) : (
                /* Default Canvas Styling (Colors, Brush, Typography, Theme) */
                <CanvasStylingBar
                    activeTool={props.activeTool}
                    activeColor={props.activeColor}
                    setActiveColor={props.setActiveColor}
                    brushSize={props.brushSize}
                    setBrushSize={props.setBrushSize}
                    fontFamily={props.fontFamily}
                    setFontFamily={props.setFontFamily}
                    gridType={props.gridType}
                    setGridType={props.setGridType}
                    diagramStyle={props.diagramStyle}
                    setDiagramStyle={props.setDiagramStyle}
                    arrowStyle={props.arrowStyle}
                    cornerCount={props.cornerCount}
                    setCornerCount={props.setCornerCount}
                    branchStyle={props.branchStyle}
                    setBranchStyle={props.setBranchStyle}
                    branchArrowheads={props.branchArrowheads}
                    setBranchArrowheads={props.setBranchArrowheads}
                />
            )}
        </aside>
    );
};
