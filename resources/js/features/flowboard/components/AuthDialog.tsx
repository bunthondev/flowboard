import React from 'react';
import { X, UserRound } from 'lucide-react';
import type { User } from '../utils/authClient';

interface AuthDialogProps {
    user: User | null;
    /** Go to the sign-in page */
    onLogin: () => void;
    /** Go to the create-account page */
    onRegister: () => void;
    onLogout: () => void;
    onClose: () => void;
}

/** Account: optional. Signed out, boards stay in this browser; signed in, they sync to the account. */
export const AuthDialog: React.FC<AuthDialogProps> = ({
    user,
    onLogin,
    onRegister,
    onLogout,
    onClose,
}) => (
    <div className="editor-modal-backdrop" onClick={onClose}>
        <div
            className="editor-modal-card rooms-card"
            onClick={(e) => e.stopPropagation()}
        >
            <div className="modal-header">
                <div className="modal-title">
                    <UserRound size={18} color="#2563eb" />
                    <span
                        style={{
                            fontWeight: 700,
                            fontSize: '15px',
                            color: '#0f172a',
                        }}
                    >
                        {user ? 'Account' : 'Sign in'}
                    </span>
                </div>
                <button
                    type="button"
                    className="modal-close-btn"
                    onClick={onClose}
                    title="Close"
                >
                    <X size={16} />
                </button>
            </div>

            <div className="rooms-body">
                {user ? (
                    <>
                        <div className="rooms-label">Signed in as</div>
                        <p className="rooms-hint">
                            <strong>{user.username}</strong>
                        </p>
                        <p className="rooms-hint">
                            Your boards, templates, docs and tasks sync to this
                            account, and rooms you create can be managed from
                            any device.
                        </p>
                    </>
                ) : (
                    <>
                        <p className="rooms-hint">
                            Optional. Without an account everything is saved in
                            this browser. Signed in, it syncs across your
                            devices, your name shows in rooms, and you can
                            manage rooms you create from any device.
                        </p>
                        <p className="rooms-hint">
                            What you made here is kept: it merges into your
                            account when you sign in.
                        </p>
                    </>
                )}
            </div>

            <div className="rooms-footer">
                {user ? (
                    <>
                        <a className="rooms-btn" href="/settings/profile">
                            Account settings
                        </a>
                        <button
                            type="button"
                            className="rooms-btn danger"
                            onClick={onLogout}
                        >
                            Sign out
                        </button>
                    </>
                ) : (
                    <>
                        <button
                            type="button"
                            className="rooms-btn"
                            onClick={onRegister}
                        >
                            Create account
                        </button>
                        <button
                            type="button"
                            className="rooms-btn primary"
                            onClick={onLogin}
                        >
                            Sign in
                        </button>
                    </>
                )}
            </div>
        </div>
    </div>
);
