import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { DEFAULT_PROJECT_ID } from './accountData';
import {
    addAttachments,
    createNote,
    createProject,
    createTask,
    deleteProject,
    removeAttachment,
    allAttachments,
    NOTES_KEY,
    projectList,
    projectOf,
    readNotes,
    renameProject,
} from './notesStore';

const mem = new Map<string, string>();
globalThis.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
        mem.set(k, String(v));
    },
    removeItem: (k) => {
        mem.delete(k);
    },
    clear: () => mem.clear(),
    key: (i) => [...mem.keys()][i] ?? null,
    get length() {
        return mem.size;
    },
} as Storage;

describe('notes by project', () => {
    beforeEach(() => localStorage.removeItem(NOTES_KEY));

    it('starts with an implicit "General" project that holds items saved before projects', () => {
        localStorage.setItem(
            NOTES_KEY,
            JSON.stringify({
                docs: [
                    {
                        id: 'doc-old',
                        title: 'Old',
                        body: '',
                        createdAt: 0,
                        updatedAt: 0,
                    },
                ],
            }),
        );
        const s = readNotes();
        const projects = projectList(s);
        expect(projects.map((p) => p.name)).toEqual(['General']);
        expect(projectOf(s.docs[0], projects)).toBe(DEFAULT_PROJECT_ID);
    });

    it('new items belong to the project they were created in', () => {
        const p = createProject('Website redesign')!;
        createNote('docs', p.id, 'Spec', '');
        createTask(DEFAULT_PROJECT_ID, 'Fix login');
        const s = readNotes();
        expect(projectList(s).map((x) => x.name)).toEqual([
            'General',
            'Website redesign',
        ]);
        expect(s.docs[0].projectId).toBe(p.id);
        expect(s.tasks[0].projectId).toBe(DEFAULT_PROJECT_ID);
    });

    it('renames, and deleting a project removes its items with tombstones', () => {
        const p = createProject('Temp')!;
        const doc = createNote('docs', p.id, 'Spec', '')!;
        const mtg = createNote('meetings', p.id, 'Kickoff', '')!;
        const keep = createTask(DEFAULT_PROJECT_ID, 'Stay')!;
        renameProject(p.id, 'Temporary');
        expect(projectList(readNotes()).find((x) => x.id === p.id)?.name).toBe(
            'Temporary',
        );
        deleteProject(p.id);
        const s = readNotes();
        expect(projectList(s).map((x) => x.id)).toEqual([DEFAULT_PROJECT_ID]);
        expect(s.docs).toEqual([]);
        expect(s.meetings).toEqual([]);
        expect(s.tasks.map((t) => t.id)).toEqual([keep.id]);
        expect(Object.keys(s.deleted).sort()).toEqual(
            [doc.id, mtg.id, p.id].sort(),
        );
    });

    it('the last project cannot be deleted', () => {
        deleteProject(DEFAULT_PROJECT_ID);
        expect(projectList(readNotes()).map((x) => x.id)).toEqual([
            DEFAULT_PROJECT_ID,
        ]);
    });

    it('attachments are added to and removed from a task', () => {
        const t = createTask(DEFAULT_PROJECT_ID, 'With files')!;
        const att = (id: string) => ({
            id,
            name: `${id}.png`,
            type: 'image/png',
            size: 10,
            createdAt: 1,
        });
        addAttachments('tasks', t.id, [att('att-1'), att('att-2')]);
        expect(readNotes().tasks[0].attachments?.map((a) => a.id)).toEqual([
            'att-1',
            'att-2',
        ]);
        removeAttachment('tasks', t.id, 'att-1');
        expect(allAttachments(readNotes()).map((a) => a.id)).toEqual(['att-2']);
    });

    it('docs and meeting notes carry attachments too', () => {
        const d = createNote('docs', DEFAULT_PROJECT_ID, 'Spec', '')!;
        const m = createNote('meetings', DEFAULT_PROJECT_ID, 'Kickoff', '')!;
        const att = (id: string) => ({
            id,
            name: `${id}.pdf`,
            type: 'application/pdf',
            size: 10,
            createdAt: 1,
        });
        addAttachments('docs', d.id, [att('att-d')]);
        addAttachments('meetings', m.id, [att('att-m')]);
        expect(
            allAttachments(readNotes())
                .map((a) => a.id)
                .sort(),
        ).toEqual(['att-d', 'att-m']);
        removeAttachment('docs', d.id, 'att-d');
        expect(readNotes().docs[0].attachments).toEqual([]);
    });
});
