import React from 'react';
import { Undo2, Redo2, Trash2, ClipboardPaste } from 'lucide-react';
import { ExportMenu } from './ExportMenu';

interface HeaderRightIslandProps {
    canUndo: boolean;
    canRedo: boolean;
    onUndo: () => void;
    onRedo: () => void;
    canPaste: boolean;
    onPaste: () => void;
    onClear: () => void;
    onExportPng: (mode?: 'view' | 'content') => void;
    onImportMermaid?: () => void;
    pngScale: number;
    setPngScale: (scale: number) => void;
    onExportSvg: (mode?: 'view' | 'content') => void;
    onExportJson: () => void;
    onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onImportArtboard?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const HeaderRightIsland: React.FC<HeaderRightIslandProps> = ({
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    canPaste,
    onPaste,
    onClear,
    onExportPng,
    onImportMermaid,
    pngScale,
    setPngScale,
    onExportSvg,
    onExportJson,
    onImportJson,
    onImportArtboard,
}) => {
    return (
        <div className="header-island header-right-island">
            {/* Undo / Redo / Paste */}
            <button
                type="button"
                className="island-icon-btn"
                onClick={onUndo}
                disabled={!canUndo}
                title="Undo (Cmd+Z)"
            >
                <Undo2 size={15} />
            </button>
            <button
                type="button"
                className="island-icon-btn"
                onClick={onRedo}
                disabled={!canRedo}
                title="Redo (Cmd+Y)"
            >
                <Redo2 size={15} />
            </button>
            <button
                type="button"
                className="island-icon-btn"
                onClick={onPaste}
                disabled={!canPaste}
                title="Paste from clipboard (Cmd+V)"
            >
                <ClipboardPaste size={15} />
            </button>

            <div className="island-divider" />

            {/* Export Dropdown */}
            <ExportMenu
                onExportPng={onExportPng}
                onImportMermaid={onImportMermaid}
                pngScale={pngScale}
                setPngScale={setPngScale}
                onExportSvg={onExportSvg}
                onExportJson={onExportJson}
                onImportJson={onImportJson}
                onImportArtboard={onImportArtboard}
            />

            <div className="island-divider" />

            <button
                type="button"
                className="island-icon-btn btn-danger"
                onClick={onClear}
                title="Clear canvas"
            >
                <Trash2 size={15} />
            </button>
        </div>
    );
};
