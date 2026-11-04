import React from 'react';
import { Play } from 'lucide-react';

interface HeaderLeftIslandProps {
    onStartPresentation: () => void;
}

export const HeaderLeftIsland: React.FC<HeaderLeftIslandProps> = ({
    onStartPresentation,
}) => {
    return (
        <div className="header-island header-left-island">
            <div className="brand-badge">
                <div className="brand-icon-mini">
                    <span className="brand-dot red" />
                    <span className="brand-dot green" />
                    <span className="brand-dot blue" />
                </div>
                <span className="brand-name-mini">FlowBoard</span>
                <span
                    className="autosave-dot-mini"
                    title="All edits autosaved to localStorage"
                />
            </div>

            <div className="island-divider" />

            <button
                type="button"
                className="island-action-btn"
                onClick={onStartPresentation}
                title="Step-by-step presentation walkthrough (Steps 1-8)"
            >
                <Play size={13} className="island-btn-icon text-blue-500" />
                <span>Present</span>
            </button>
        </div>
    );
};
