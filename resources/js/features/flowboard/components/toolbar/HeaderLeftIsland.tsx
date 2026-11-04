import React from 'react';

/** Product mark at the left end of the board's top bar */
export const HeaderLeftIsland: React.FC = () => {
    return (
        <div className="topbar-brand">
            <span className="topbar-logo" aria-hidden="true">
                <span className="brand-dot red" />
                <span className="brand-dot green" />
                <span className="brand-dot blue" />
            </span>
            <span className="topbar-brand-name">Flowboard</span>
            <span
                className="topbar-saved-dot"
                title="All edits autosaved to localStorage"
            />
        </div>
    );
};
