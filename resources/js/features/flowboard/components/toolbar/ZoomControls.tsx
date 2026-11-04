import React from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Maximize2, Keyboard } from 'lucide-react';

interface ZoomControlsProps {
    zoom: number;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onResetZoom: () => void;
    onFitScreen: () => void;
    onShowShortcuts?: () => void;
}

export const ZoomControls: React.FC<ZoomControlsProps> = ({
    zoom,
    onZoomIn,
    onZoomOut,
    onResetZoom,
    onFitScreen,
    onShowShortcuts,
}) => {
    return (
        <div className="bottom-nav-controls">
            <button
                type="button"
                className="icon-btn small"
                onClick={onZoomOut}
                title="Zoom out"
            >
                <ZoomOut size={16} />
            </button>
            <span
                className="zoom-text"
                onClick={onFitScreen}
                title="Fit entire workflow to screen"
            >
                {Math.round(zoom * 100)}%
            </span>
            <button
                type="button"
                className="icon-btn small"
                onClick={onZoomIn}
                title="Zoom in"
            >
                <ZoomIn size={16} />
            </button>
            <button
                type="button"
                className="icon-btn small"
                onClick={onFitScreen}
                title="Fit entire workflow to screen"
            >
                <Maximize2 size={14} />
            </button>
            <button
                type="button"
                className="icon-btn small"
                onClick={onResetZoom}
                title="Reset zoom (100%)"
            >
                <RotateCcw size={14} />
            </button>
            {onShowShortcuts && (
                <button
                    type="button"
                    className="icon-btn small"
                    onClick={onShowShortcuts}
                    title="Keyboard shortcuts (?)"
                >
                    <Keyboard size={14} />
                </button>
            )}
        </div>
    );
};
