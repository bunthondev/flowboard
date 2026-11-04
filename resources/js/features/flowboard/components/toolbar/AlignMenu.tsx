import React from 'react';
import {
    ChevronDown,
    AlignLeft,
    AlignCenterHorizontal,
    AlignRight,
    AlignStartVertical,
    AlignCenterVertical,
    AlignEndVertical,
    AlignHorizontalDistributeCenter,
    AlignVerticalDistributeCenter,
} from 'lucide-react';
import type { AlignActionType } from '../../utils/alignment';

interface AlignMenuProps {
    onAlign?: (action: AlignActionType) => void;
}

export const AlignMenu: React.FC<AlignMenuProps> = ({ onAlign }) => {
    const [showAlignMenu, setShowAlignMenu] = React.useState(false);
    const alignMenuRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (
                alignMenuRef.current &&
                !alignMenuRef.current.contains(e.target as Node)
            ) {
                setShowAlignMenu(false);
            }
        };
        if (showAlignMenu) {
            window.addEventListener('mousedown', handleClickOutside);
        }
        return () =>
            window.removeEventListener('mousedown', handleClickOutside);
    }, [showAlignMenu]);

    if (!onAlign) return null;
    return (
        <div className="align-dropdown-container" ref={alignMenuRef}>
            <button
                type="button"
                className={`action-pill-btn btn-secondary-pill align-menu-btn ${showAlignMenu ? 'active' : ''}`}
                onClick={() => setShowAlignMenu((prev) => !prev)}
                title="Align Elements"
            >
                <AlignLeft size={13} />
                <span>Align</span>
                <ChevronDown size={11} />
            </button>
            {showAlignMenu && (
                <div className="align-popover-menu">
                    <div className="align-menu-section-label">Align</div>
                    <div className="align-grid-buttons">
                        <button
                            type="button"
                            className="align-grid-btn"
                            onClick={() => {
                                onAlign('left');
                                setShowAlignMenu(false);
                            }}
                            title="Align Left"
                        >
                            <AlignLeft size={14} />
                            <span>Left</span>
                        </button>
                        <button
                            type="button"
                            className="align-grid-btn"
                            onClick={() => {
                                onAlign('center');
                                setShowAlignMenu(false);
                            }}
                            title="Align Center (Horizontal)"
                        >
                            <AlignCenterHorizontal size={14} />
                            <span>Center</span>
                        </button>
                        <button
                            type="button"
                            className="align-grid-btn"
                            onClick={() => {
                                onAlign('right');
                                setShowAlignMenu(false);
                            }}
                            title="Align Right"
                        >
                            <AlignRight size={14} />
                            <span>Right</span>
                        </button>
                        <button
                            type="button"
                            className="align-grid-btn"
                            onClick={() => {
                                onAlign('top');
                                setShowAlignMenu(false);
                            }}
                            title="Align Top"
                        >
                            <AlignStartVertical size={14} />
                            <span>Top</span>
                        </button>
                        <button
                            type="button"
                            className="align-grid-btn"
                            onClick={() => {
                                onAlign('middle');
                                setShowAlignMenu(false);
                            }}
                            title="Align Middle (Vertical)"
                        >
                            <AlignCenterVertical size={14} />
                            <span>Middle</span>
                        </button>
                        <button
                            type="button"
                            className="align-grid-btn"
                            onClick={() => {
                                onAlign('bottom');
                                setShowAlignMenu(false);
                            }}
                            title="Align Bottom"
                        >
                            <AlignEndVertical size={14} />
                            <span>Bottom</span>
                        </button>
                    </div>
                    <div className="align-menu-divider" />
                    <div className="align-menu-section-label">Distribute</div>
                    <div className="align-grid-buttons">
                        <button
                            type="button"
                            className="align-grid-btn"
                            onClick={() => {
                                onAlign('distribute-h');
                                setShowAlignMenu(false);
                            }}
                            title="Distribute Horizontally"
                        >
                            <AlignHorizontalDistributeCenter size={14} />
                            <span>Distribute H</span>
                        </button>
                        <button
                            type="button"
                            className="align-grid-btn"
                            onClick={() => {
                                onAlign('distribute-v');
                                setShowAlignMenu(false);
                            }}
                            title="Distribute Vertically"
                        >
                            <AlignVerticalDistributeCenter size={14} />
                            <span>Distribute V</span>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};
