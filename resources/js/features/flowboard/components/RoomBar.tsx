import React from 'react';
import { Eye, Share2 } from 'lucide-react';
import type { Peer } from '../utils/roomClient';
import { AccountMenu } from './AccountMenu';
import type { WorkspaceSection } from './workspace/sections';

interface RoomBarProps {
    inRoom: boolean;
    viewOnly: boolean;
    status: 'connecting' | 'online' | 'offline';
    peers: Peer[];
    you: string;
    onShare: () => void;
    /** Signed-in username, or null. */
    account: string | null;
    onAccount: () => void;
    onOpenSection: (s: WorkspaceSection) => void;
}

const hue = (s: string) =>
    Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export const RoomBar: React.FC<RoomBarProps> = ({
    inRoom,
    viewOnly,
    status,
    peers,
    you,
    onShare,
    account,
    onAccount,
    onOpenSection,
}) => (
    <div className="topbar-group topbar-room">
        {viewOnly && (
            <span
                className="view-only-badge"
                title="You can look around and export, but not edit"
            >
                <Eye size={13} /> View only
            </span>
        )}
        {inRoom && (
            <div className="presence-stack">
                {peers.slice(0, 6).map((p) => (
                    <span
                        key={p.id}
                        className={`presence-avatar ${p.id === you ? 'me' : ''}`}
                        style={{ background: `hsl(${hue(p.id)} 65% 45%)` }}
                        title={`${p.name}${p.id === you ? ' (you)' : ''}${p.role === 'viewer' ? ' - viewing' : ''}`}
                    >
                        {(p.name[0] ?? '?').toUpperCase()}
                    </span>
                ))}
                {peers.length > 6 && (
                    <span className="presence-avatar more">
                        +{peers.length - 6}
                    </span>
                )}
            </div>
        )}
        <button
            type="button"
            className="island-action-btn topbar-share-btn"
            onClick={onShare}
            title="Share this board"
        >
            <Share2 size={14} className="island-btn-icon" />
            <span>Share</span>
            {inRoom && (
                <span className={`room-status-dot ${status}`} title={status} />
            )}
        </button>
        <AccountMenu
            account={account}
            onAccount={onAccount}
            onOpenSection={onOpenSection}
        />
    </div>
);
