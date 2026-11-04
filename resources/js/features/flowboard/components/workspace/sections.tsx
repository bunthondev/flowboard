import { FileText, KanbanSquare, NotebookPen } from 'lucide-react';

/** Account menu → workspace sections */
export type WorkspaceSection = 'docs' | 'tasks' | 'meetings';

export const WORKSPACE_SECTIONS: {
    id: WorkspaceSection;
    label: string;
    hint: string;
    icon: React.ReactNode;
}[] = [
    {
        id: 'docs',
        label: 'Docs',
        hint: 'Technical docs & templates',
        icon: <FileText size={15} />,
    },
    {
        id: 'tasks',
        label: 'Tasks',
        hint: 'Board with acceptance criteria',
        icon: <KanbanSquare size={15} />,
    },
    {
        id: 'meetings',
        label: 'Meeting notes',
        hint: 'Agenda, decisions, action items',
        icon: <NotebookPen size={15} />,
    },
];
