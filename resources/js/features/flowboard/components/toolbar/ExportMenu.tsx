import React from 'react';
import {
    Download,
    Upload,
    FileCode,
    Maximize2,
    ChevronDown,
    Camera,
    Frame,
    Wand2,
} from 'lucide-react';

const PNG_QUALITIES = [
    { scale: 1, name: 'Standard', desc: 'screen size, smallest file' },
    { scale: 2, name: 'High', desc: 'sharp on Retina screens' },
    { scale: 3, name: 'Ultra', desc: 'zoom-in detail, slides' },
    { scale: 4, name: 'Print', desc: 'posters and print, large file' },
];

interface ExportMenuProps {
    onExportPng: (mode?: 'view' | 'content') => void;
    /** Opens the Mermaid import dialog; undefined when read-only */
    onImportMermaid?: () => void;
    /** PNG resolution multiplier (1-4) */
    pngScale: number;
    setPngScale: (scale: number) => void;
    onExportSvg: (mode?: 'view' | 'content') => void;
    onExportJson: () => void;
    onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onImportArtboard?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const ExportMenu: React.FC<ExportMenuProps> = ({
    onExportPng,
    onImportMermaid,
    pngScale,
    setPngScale,
    onExportSvg,
    onExportJson,
    onImportJson,
    onImportArtboard,
}) => {
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const artboardInputRef = React.useRef<HTMLInputElement>(null);
    const [showExportMenu, setShowExportMenu] = React.useState(false);
    const exportMenuRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (
                exportMenuRef.current &&
                !exportMenuRef.current.contains(e.target as Node)
            ) {
                setShowExportMenu(false);
            }
        };
        if (showExportMenu) {
            window.addEventListener('mousedown', handleClickOutside);
        }
        return () =>
            window.removeEventListener('mousedown', handleClickOutside);
    }, [showExportMenu]);

    return (
        <div className="export-dropdown-wrapper" ref={exportMenuRef}>
            <button
                type="button"
                className={`island-action-btn export-pill-btn ${showExportMenu ? 'active' : ''}`}
                onClick={() => setShowExportMenu((prev) => !prev)}
                title="Export image, vector, or project data"
                aria-expanded={showExportMenu}
            >
                <Download size={14} />
                <span>Export</span>
                <ChevronDown size={11} />
            </button>
            {showExportMenu && (
                <div className="export-menu-dropdown">
                    <div className="export-menu-section-title">
                        Image Exports
                    </div>
                    <div
                        className="export-quality"
                        role="radiogroup"
                        aria-label="PNG quality"
                    >
                        <div className="export-quality-row">
                            <span className="export-quality-label">
                                PNG quality
                            </span>
                            <div className="export-quality-options">
                                {PNG_QUALITIES.map((q) => (
                                    <button
                                        key={q.scale}
                                        type="button"
                                        role="radio"
                                        aria-checked={pngScale === q.scale}
                                        className={
                                            pngScale === q.scale ? 'active' : ''
                                        }
                                        onClick={() => setPngScale(q.scale)}
                                        title={`${q.name}: ${q.desc}`}
                                    >
                                        {q.scale}×
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="export-quality-desc">
                            {(() => {
                                const q =
                                    PNG_QUALITIES.find(
                                        (x) => x.scale === pngScale,
                                    ) ?? PNG_QUALITIES[1];
                                return `${q.name}: ${q.desc}`;
                            })()}
                        </div>
                    </div>
                    <button
                        type="button"
                        className="export-menu-item"
                        onClick={() => {
                            onExportPng('view');
                            setShowExportMenu(false);
                        }}
                    >
                        <Camera size={15} className="export-menu-icon" />
                        <div className="export-menu-text">
                            <span className="export-menu-label">
                                Export Current View (PNG)
                            </span>
                            <span className="export-menu-sub">
                                Exact framing &amp; zoom as seen
                            </span>
                        </div>
                    </button>
                    <button
                        type="button"
                        className="export-menu-item"
                        onClick={() => {
                            onExportPng('content');
                            setShowExportMenu(false);
                        }}
                    >
                        <Maximize2 size={15} className="export-menu-icon" />
                        <div className="export-menu-text">
                            <span className="export-menu-label">
                                Export All Content (PNG)
                            </span>
                            <span className="export-menu-sub">
                                Fit all diagram cards &amp; notes
                            </span>
                        </div>
                    </button>
                    <div className="export-menu-divider" />
                    <div className="export-menu-section-title">Vector SVG</div>
                    <button
                        type="button"
                        className="export-menu-item"
                        onClick={() => {
                            onExportSvg('view');
                            setShowExportMenu(false);
                        }}
                    >
                        <FileCode size={15} className="export-menu-icon" />
                        <div className="export-menu-text">
                            <span className="export-menu-label">
                                Export View as SVG
                            </span>
                            <span className="export-menu-sub">
                                Standalone vector with embedded fonts
                            </span>
                        </div>
                    </button>
                    <button
                        type="button"
                        className="export-menu-item"
                        onClick={() => {
                            onExportSvg('content');
                            setShowExportMenu(false);
                        }}
                    >
                        <FileCode size={15} className="export-menu-icon" />
                        <div className="export-menu-text">
                            <span className="export-menu-label">
                                Export All as SVG
                            </span>
                            <span className="export-menu-sub">
                                Complete diagram vector file
                            </span>
                        </div>
                    </button>
                    <div className="export-menu-divider" />
                    <div className="export-menu-section-title">
                        Project Data
                    </div>
                    <button
                        type="button"
                        className="export-menu-item"
                        onClick={() => {
                            onExportJson();
                            setShowExportMenu(false);
                        }}
                    >
                        <Download size={15} className="export-menu-icon" />
                        <div className="export-menu-text">
                            <span className="export-menu-label">
                                Save Project (.json)
                            </span>
                            <span className="export-menu-sub">
                                Full editable canvas backup
                            </span>
                        </div>
                    </button>
                    <button
                        type="button"
                        className="export-menu-item"
                        onClick={() => {
                            fileInputRef.current?.click();
                            setShowExportMenu(false);
                        }}
                    >
                        <Upload size={15} className="export-menu-icon" />
                        <div className="export-menu-text">
                            <span className="export-menu-label">
                                Open Project (.json)
                            </span>
                            <span className="export-menu-sub">
                                Restore diagrams from file
                            </span>
                        </div>
                    </button>
                    {onImportArtboard && (
                        <button
                            type="button"
                            className="export-menu-item"
                            onClick={() => {
                                artboardInputRef.current?.click();
                                setShowExportMenu(false);
                            }}
                        >
                            <Frame size={15} className="export-menu-icon" />
                            <div className="export-menu-text">
                                <span className="export-menu-label">
                                    Import Artboard (.json)
                                </span>
                                <span className="export-menu-sub">
                                    Add an exported artboard to this board
                                </span>
                            </div>
                        </button>
                    )}
                    {onImportMermaid && (
                        <button
                            type="button"
                            className="export-menu-item"
                            onClick={() => {
                                onImportMermaid();
                                setShowExportMenu(false);
                            }}
                        >
                            <Wand2 size={15} className="export-menu-icon" />
                            <div className="export-menu-text">
                                <span className="export-menu-label">
                                    Diagram from text / Mermaid
                                </span>
                                <span className="export-menu-sub">
                                    Type A -&gt; B -&gt; C or an outline, or
                                    paste Mermaid
                                </span>
                            </div>
                        </button>
                    )}
                </div>
            )}
            <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={onImportJson}
            />
            <input
                ref={artboardInputRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={onImportArtboard}
            />
        </div>
    );
};
