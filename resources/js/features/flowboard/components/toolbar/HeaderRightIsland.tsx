import React from 'react';
import { Undo2, Redo2, Trash2, ClipboardPaste, Play } from 'lucide-react';
import { ExportMenu } from './ExportMenu';

interface HeaderRightIslandProps {
    canUndo: boolean;
    canRedo: boolean;
    onUndo: () => void;
    onRedo: () => void;
    canPaste: boolean;
    onPaste: () => void;
    onClear: () => void;
    onStartPresentation: () => void;
    onExportPng: (mode?: 'view' | 'content') => void;
    onImportMermaid?: () => void;
    pngScale: number;
    setPngScale: (scale: number) => void;
    onExportSvg: (mode?: 'view' | 'content') => void;
    onExportJson: () => void;
    onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onImportArtboard?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

/** Top bar, right side: edit history, then Present and Export */
export const HeaderRightIsland: React.FC<HeaderRightIslandProps> = ({
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    canPaste,
    onPaste,
    onClear,
    onStartPresentation,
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
        <>
            <div className="topbar-group topbar-history">
                <button
                    type="button"
                    className="island-icon-btn"
                    onClick={onUndo}
                    disabled={!canUndo}
                    title="Undo (Cmd+Z)"
                >
                    <Undo2 size={16} />
                </button>
                <button
                    type="button"
                    className="island-icon-btn"
                    onClick={onRedo}
                    disabled={!canRedo}
                    title="Redo (Cmd+Y)"
                >
                    <Redo2 size={16} />
                </button>
                <button
                    type="button"
                    className="island-icon-btn"
                    onClick={onPaste}
                    disabled={!canPaste}
                    title="Paste from clipboard (Cmd+V)"
                >
                    <ClipboardPaste size={16} />
                </button>
                <button
                    type="button"
                    className="island-icon-btn btn-danger"
                    onClick={onClear}
                    title="Clear canvas"
                >
                    <Trash2 size={16} />
                </button>
            </div>

            <span className="topbar-divider" />

            <div className="topbar-group topbar-output">
                <button
                    type="button"
                    className="island-action-btn"
                    onClick={onStartPresentation}
                    title="Step-by-step presentation walkthrough"
                >
                    <Play size={14} className="island-btn-icon" />
                    <span>Present</span>
                </button>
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
            </div>
        </>
    );
};
