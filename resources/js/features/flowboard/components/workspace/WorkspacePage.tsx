import { Head } from '@inertiajs/react';
import React, { useCallback, useEffect, useState } from 'react';
import { Cloud, HardDrive, LogIn, Shapes, UserRound } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useAccountSync } from '../../hooks/useAccountSync';
import {
    allAttachments,
    readNotes,
    subscribeNotes,
    useCurrentProject,
} from '../../utils/notesStore';
import { syncAttachments } from '../../utils/attachments';
import { backToBoard, navigate, SECTION_PATHS } from '../../utils/route';
import { AuthDialog } from '../AuthDialog';
import { HeaderLeftIsland } from '../toolbar/HeaderLeftIsland';
import { WORKSPACE_SECTIONS, type WorkspaceSection } from './sections';
import { NotesView } from './NotesView';
import { TasksView } from './TasksView';
import { ProjectSwitcher } from './ProjectSwitcher';

interface WorkspacePageProps {
    section: WorkspaceSection;
}

/** Account → Docs / Tasks / Meeting notes, each on its own page (/docs, /tasks, /meetings) */
export const WorkspacePage: React.FC<WorkspacePageProps> = ({ section }) => {
    const auth = useAuth();
    const [showAuth, setShowAuth] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const showToast = useCallback((msg: string) => {
        setToast(msg);
        setTimeout(
            () => setToast((prev) => (prev === msg ? null : prev)),
            2400,
        );
    }, []);

    // the board isn't mounted here, so this page keeps the account in sync itself
    const sync = useAccountSync(auth.user?.id ?? null, {
        flushLocal: () => {},
        onPulled: () => {},
        onError: showToast,
    });
    useEffect(() => subscribeNotes(() => sync.schedulePush()), [sync]);

    // signed in: upload attachments added on this device while signed out (or on a failed upload)
    const userId = auth.user?.id ?? null;
    useEffect(() => {
        if (!userId) return;
        syncAttachments(allAttachments(readNotes())).catch((err) =>
            showToast(
                err instanceof Error ? err.message : 'Attachment upload failed',
            ),
        );
    }, [userId, showToast]);

    const project = useCurrentProject();
    const label = WORKSPACE_SECTIONS.find((s) => s.id === section)?.label ?? '';

    const account = auth.user?.username ?? null;

    return (
        <div className="ws-root">
            {/* "Tasks · Project name - Flowboard" (the app name is appended by createInertiaApp) */}
            <Head title={`${label} · ${project.name || 'Untitled project'}`} />
            <header className="ws-header">
                <div className="ws-header-left">
                    <HeaderLeftIsland />
                    <ProjectSwitcher current={project} onToast={showToast} />
                </div>
                <nav className="ws-tabs" aria-label="Workspace pages">
                    <a
                        href="/"
                        className="ws-tab"
                        title="Back to the whiteboard"
                        onClick={(e) => {
                            if (
                                e.metaKey ||
                                e.ctrlKey ||
                                e.shiftKey ||
                                e.button !== 0
                            )
                                return;
                            e.preventDefault();
                            backToBoard();
                        }}
                    >
                        <Shapes size={15} />
                        <span>Whiteboard</span>
                    </a>
                    {WORKSPACE_SECTIONS.map((s) => (
                        <a
                            key={s.id}
                            href={SECTION_PATHS[s.id]}
                            title={s.label}
                            className={`ws-tab ${section === s.id ? 'active' : ''}`}
                            aria-current={section === s.id ? 'page' : undefined}
                            onClick={(e) => {
                                if (
                                    e.metaKey ||
                                    e.ctrlKey ||
                                    e.shiftKey ||
                                    e.button !== 0
                                )
                                    return;
                                e.preventDefault();
                                navigate(SECTION_PATHS[s.id]);
                            }}
                        >
                            {s.icon}
                            <span>{s.label}</span>
                        </a>
                    ))}
                </nav>
                <div className="ws-header-right">
                    {auth.ready &&
                        (account ? (
                            <span
                                className="ws-sync-note"
                                title="Saved on this device and synced to your account"
                            >
                                <Cloud size={13} /> <span>Synced</span>
                            </span>
                        ) : (
                            <span
                                className="ws-sync-note signed-out"
                                title="Saved on this device only. Sign in to sync across devices."
                            >
                                <HardDrive size={13} />{' '}
                                <span>This device only</span>
                            </span>
                        ))}
                    <button
                        type="button"
                        className="island-action-btn"
                        onClick={() => setShowAuth(true)}
                        title={
                            account
                                ? `Signed in as ${account}`
                                : 'Sign in to sync'
                        }
                    >
                        {account ? (
                            <UserRound size={13} className="island-btn-icon" />
                        ) : (
                            <LogIn size={13} className="island-btn-icon" />
                        )}
                        <span>{account ?? 'Sign in'}</span>
                    </button>
                </div>
            </header>

            <main className="ws-content">
                {section === 'tasks' ? (
                    <TasksView
                        key={project.id}
                        projectId={project.id}
                        signedIn={!!userId}
                        onToast={showToast}
                    />
                ) : (
                    <NotesView
                        key={`${section}:${project.id}`}
                        kind={section}
                        projectId={project.id}
                        projectName={project.name || 'Untitled project'}
                        signedIn={!!userId}
                        onToast={showToast}
                    />
                )}
            </main>

            {showAuth && (
                <AuthDialog
                    user={auth.user}
                    onLogin={auth.login}
                    onRegister={auth.register}
                    onLogout={auth.logout}
                    onClose={() => setShowAuth(false)}
                />
            )}

            {toast && (
                <div className="flowboard-toast" role="status">
                    <span>{toast}</span>
                </div>
            )}
        </div>
    );
};
