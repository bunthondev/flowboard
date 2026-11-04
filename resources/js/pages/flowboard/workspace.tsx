import type { WorkspaceSection } from '@/features/flowboard/components/workspace/sections';
import { WorkspacePage } from '@/features/flowboard/components/workspace/WorkspacePage';
import '@/features/flowboard/styles/flowboard.css';

/** Docs, Tasks and Meeting notes, grouped by project (the page sets its own title: section · project) */
export default function Workspace({ section }: { section: WorkspaceSection }) {
    return <WorkspacePage section={section} />;
}
