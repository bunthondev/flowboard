import React from 'react';
import type { ArrowLinePatch } from '../../utils/arrowStyle';
import type {
    BoardElement,
    BranchStyle,
    FlowCardElement,
    ConnectorElement,
} from '../../types/board';
import {
    GitFork,
    Camera,
    FileCode,
    Download,
    Copy,
    CopyPlus,
    Trash2,
    Type,
    Edit3,
    Ungroup,
    Group,
    Lock,
    LockOpen,
} from 'lucide-react';
import { OrderMenu } from './OrderMenu';
import { ColorMenu, FillMenu } from './ColorMenus';
import { ArrowStyleMenu, BranchStyleMenu } from './ConnectorMenus';
import { GroupColorMenu } from './GroupStyleMenus';
import { requestRename } from '../../utils/renameRequest';

interface SingleElementBarProps {
    selectedElement: BoardElement;
    activeColor: string;
    setActiveColor: (color: string) => void;
    onDeleteSelected: () => void;
    onCopy: () => void;
    onDuplicate: () => void;
    onBringToFront?: () => void;
    onSendToBack?: () => void;
    onBringForward?: () => void;
    onSendBackward?: () => void;
    onUpdateConnectorStyle?: (
        style: 'straight' | 'orthogonal' | 'curved',
        cornerMode?: 'auto' | 'horizontal-first' | 'vertical-first',
    ) => void;
    onUpdateConnectorCornerCount?: (count: 'auto' | 1 | 2 | 3) => void;
    onUpdateConnectorLine?: (patch: ArrowLinePatch) => void;
    onUpdateBranchStyle?: (
        style: BranchStyle,
        showArrowheads?: boolean,
    ) => void;
    onAddBranchTarget?: () => void;
    onExportArtboard?: (format: 'png' | 'svg' | 'json') => void;
    onUngroup?: () => void;
    onToggleLock?: () => void;
    onUpdateElementBgFill?: (bgFill: string) => void;
    onUpdateConnectorLabel?: (label: string) => void;
    onOpenElementEditor?: () => void;
    onUpdateGroupLabel?: (groupId: string, label: string) => void;
    onUpdateGroupBgFill?: (
        groupId: string,
        bgFill: string,
        color?: string,
    ) => void;
}

export const SingleElementBar: React.FC<SingleElementBarProps> = ({
    selectedElement,
    activeColor,
    setActiveColor,
    onDeleteSelected,
    onCopy,
    onDuplicate,
    onBringToFront,
    onSendToBack,
    onBringForward,
    onSendBackward,
    onUpdateConnectorStyle,
    onUpdateConnectorCornerCount,
    onUpdateConnectorLine,
    onUpdateBranchStyle,
    onAddBranchTarget,
    onExportArtboard,
    onUngroup,
    onToggleLock,
    onUpdateElementBgFill,
    onUpdateConnectorLabel,
    onOpenElementEditor,
    onUpdateGroupLabel,
    onUpdateGroupBgFill,
}) => {
    return (
        <div className="selection-context-group">
            {/* Arrow: route, corners and line options in one dropdown */}
            {selectedElement.type === 'arrow' && onUpdateConnectorStyle && (
                <>
                    <ArrowStyleMenu
                        conn={selectedElement as ConnectorElement}
                        onRoute={onUpdateConnectorStyle}
                        onCornerCount={onUpdateConnectorCornerCount}
                        onLine={onUpdateConnectorLine}
                    />
                    <div className="tool-divider" />
                </>
            )}

            {/* Branch: style and tip arrowheads in one dropdown, + Arm beside it */}
            {selectedElement.type === 'branch' && onUpdateBranchStyle && (
                <>
                    <BranchStyleMenu
                        conn={selectedElement as ConnectorElement}
                        onStyle={onUpdateBranchStyle}
                    />
                    {onAddBranchTarget && (
                        <button
                            type="button"
                            className="action-pill-btn btn-secondary-pill"
                            onClick={onAddBranchTarget}
                            title="Add another branch arm"
                        >
                            <GitFork size={12} />
                            <span>+ Arm</span>
                        </button>
                    )}
                    <div className="tool-divider" />
                </>
            )}

            {/* Connection Text (Middle of Arrow) Input */}
            {(selectedElement.type === 'arrow' ||
                selectedElement.type === 'branch') && (
                <>
                    <div
                        className="toolbar-connector-label-box"
                        title="Connection text (middle of arrow)"
                    >
                        <Type size={12} className="toolbar-label-icon" />
                        <input
                            type="text"
                            className="toolbar-connector-label-input"
                            value={
                                (selectedElement as ConnectorElement).label ||
                                ''
                            }
                            placeholder="Middle text..."
                            onChange={(e) =>
                                onUpdateConnectorLabel?.(e.target.value)
                            }
                        />
                    </div>
                    <div className="tool-divider" />
                </>
            )}

            {/* Artboard-specific Controls */}
            {selectedElement.type === 'artboard' && onExportArtboard && (
                <>
                    <button
                        type="button"
                        className="action-pill-btn btn-secondary-pill"
                        onClick={() => onExportArtboard('png')}
                        title="Export artboard as PNG"
                    >
                        <Camera size={13} />
                        <span>PNG</span>
                    </button>
                    <button
                        type="button"
                        className="action-pill-btn btn-secondary-pill"
                        onClick={() => onExportArtboard('svg')}
                        title="Export artboard as SVG"
                    >
                        <FileCode size={13} />
                        <span>SVG</span>
                    </button>
                    <button
                        type="button"
                        className="action-pill-btn btn-secondary-pill"
                        onClick={() => onExportArtboard('json')}
                        title="Export artboard as JSON"
                    >
                        <Download size={13} />
                        <span>JSON</span>
                    </button>
                    <div className="tool-divider" />
                </>
            )}

            {/* Color, and Fill for cards / shapes */}
            {selectedElement.type !== 'artboard' && (
                <>
                    <ColorMenu
                        activeColor={activeColor}
                        setActiveColor={setActiveColor}
                    />
                    {(selectedElement.type === 'card' ||
                        selectedElement.type === 'shape') &&
                        onUpdateElementBgFill && (
                            <FillMenu
                                fill={
                                    selectedElement.type === 'card'
                                        ? (selectedElement as FlowCardElement)
                                              .bgFill
                                        : selectedElement.fillColor
                                }
                                inkColor={activeColor}
                                onPick={onUpdateElementBgFill}
                            />
                        )}
                    <div className="tool-divider" />
                </>
            )}

            {/* Layer Ordering */}
            <OrderMenu
                onBringToFront={onBringToFront}
                onSendToBack={onSendToBack}
                onBringForward={onBringForward}
                onSendBackward={onSendBackward}
            />

            {onToggleLock && (
                <button
                    type="button"
                    className={`action-pill-btn btn-secondary-pill ${selectedElement.locked ? 'active' : ''}`}
                    onClick={onToggleLock}
                    title={
                        selectedElement.locked
                            ? 'Locked: click to unlock (Cmd+Shift+K)'
                            : 'Lock in place (Cmd+Shift+K)'
                    }
                >
                    {selectedElement.locked ? (
                        <Lock size={13} />
                    ) : (
                        <LockOpen size={13} />
                    )}
                    <span>{selectedElement.locked ? 'Locked' : 'Lock'}</span>
                </button>
            )}

            {/* Group Container Controls for single item in group */}
            {selectedElement.groupId && onUpdateGroupLabel && (
                <>
                    <button
                        type="button"
                        className="action-pill-btn btn-secondary-pill"
                        onClick={() => {
                            const groupId = selectedElement.groupId!;
                            void requestRename({
                                title: 'Rename group',
                                label: 'Group name',
                                value: selectedElement.groupLabel || 'Group',
                            }).then((name) => {
                                if (name) onUpdateGroupLabel(groupId, name);
                            });
                        }}
                        title="Rename group container"
                    >
                        <Group size={13} />
                        <span>{selectedElement.groupLabel || 'Group'}</span>
                    </button>
                    {onUpdateGroupBgFill && (
                        <GroupColorMenu
                            bgFill={selectedElement.groupBgFill}
                            onPick={(bg, color) =>
                                onUpdateGroupBgFill(
                                    selectedElement.groupId!,
                                    bg,
                                    color,
                                )
                            }
                        />
                    )}
                    <div className="tool-divider" />
                </>
            )}

            {/* Copy / Duplicate / Delete */}
            {selectedElement.groupId && onUngroup && (
                <button
                    type="button"
                    className="action-pill-btn btn-secondary-pill"
                    onClick={onUngroup}
                    title="Ungroup this element from its group (Cmd+Shift+G)"
                >
                    <Ungroup size={13} />
                    <span>Ungroup</span>
                </button>
            )}
            {onOpenElementEditor && (
                <button
                    type="button"
                    className="action-pill-btn btn-secondary-pill"
                    onClick={onOpenElementEditor}
                    title="Edit element details (or double-click element)"
                >
                    <Edit3 size={13} />
                    <span>Edit</span>
                </button>
            )}
            <button
                type="button"
                className="action-pill-btn btn-secondary-pill"
                onClick={onCopy}
                title="Copy element (Cmd+C)"
            >
                <Copy size={13} />
                <span>Copy</span>
            </button>
            <button
                type="button"
                className="action-pill-btn btn-secondary-pill"
                onClick={onDuplicate}
                title="Duplicate element (Cmd+D)"
            >
                <CopyPlus size={13} />
                <span>Duplicate</span>
            </button>
            <button
                type="button"
                className="action-pill-btn btn-danger-pill"
                onClick={onDeleteSelected}
                title="Delete element (Delete/Backspace)"
            >
                <Trash2 size={13} />
                <span>Delete</span>
            </button>
        </div>
    );
};
