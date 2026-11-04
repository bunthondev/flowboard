import { CheckSquare, FileText, NotebookPen, PenTool } from 'lucide-react';
import type { NavItem } from '@/types';

/**
 * The whiteboard and workspace pages. They use their own stylesheet, so links to them
 * from the account pages are full page loads, not Inertia visits.
 */
export const flowboardNavItems: NavItem[] = [
    { title: 'Whiteboard', href: '/', icon: PenTool, reload: true },
    { title: 'Docs', href: '/docs', icon: FileText, reload: true },
    { title: 'Tasks', href: '/tasks', icon: CheckSquare, reload: true },
    {
        title: 'Meeting notes',
        href: '/meetings',
        icon: NotebookPen,
        reload: true,
    },
];
