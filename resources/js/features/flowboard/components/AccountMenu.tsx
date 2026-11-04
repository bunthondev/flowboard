import React from 'react';
import { ChevronDown, LogIn, Settings, UserRound } from 'lucide-react';
import { useDropdown } from './toolbar/useDropdown';
import {
    WORKSPACE_SECTIONS,
    type WorkspaceSection,
} from './workspace/sections';

interface AccountMenuProps {
    /** Signed-in username, or null */
    account: string | null;
    /** Sign in / account details */
    onAccount: () => void;
    onOpenSection: (s: WorkspaceSection) => void;
}

export const AccountMenu: React.FC<AccountMenuProps> = ({
    account,
    onAccount,
    onOpenSection,
}) => {
    const { open, setOpen, ref } = useDropdown();
    const pick = (fn: () => void) => {
        setOpen(false);
        fn();
    };

    return (
        <div className="order-dropdown-container" ref={ref}>
            <button
                type="button"
                className="island-action-btn"
                onClick={() => setOpen((o) => !o)}
                title={
                    account
                        ? `Signed in as ${account}`
                        : 'Account, docs, tasks and meeting notes'
                }
                aria-haspopup="menu"
                aria-expanded={open}
            >
                {account ? (
                    <UserRound size={13} className="island-btn-icon" />
                ) : (
                    <LogIn size={13} className="island-btn-icon" />
                )}
                <span>{account ?? 'Sign in'}</span>
                <ChevronDown size={11} />
            </button>
            {open && (
                <div className="order-popover-menu account-menu" role="menu">
                    <div className="account-menu-head">
                        {account ? (
                            <>
                                Signed in as <strong>{account}</strong>
                            </>
                        ) : (
                            'Not signed in · saved on this device'
                        )}
                    </div>
                    {WORKSPACE_SECTIONS.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            role="menuitem"
                            className="order-popover-item account-menu-item"
                            onClick={() => pick(() => onOpenSection(s.id))}
                        >
                            <span className="account-menu-icon">{s.icon}</span>
                            <span className="account-menu-text">
                                <span>{s.label}</span>
                                <small>{s.hint}</small>
                            </span>
                        </button>
                    ))}
                    <div className="account-menu-sep" />
                    <button
                        type="button"
                        role="menuitem"
                        className="order-popover-item account-menu-item"
                        onClick={() => pick(onAccount)}
                    >
                        <span className="account-menu-icon">
                            {account ? (
                                <Settings size={15} />
                            ) : (
                                <LogIn size={15} />
                            )}
                        </span>
                        <span className="account-menu-text">
                            <span>{account ? 'Account' : 'Sign in'}</span>
                        </span>
                    </button>
                </div>
            )}
        </div>
    );
};
