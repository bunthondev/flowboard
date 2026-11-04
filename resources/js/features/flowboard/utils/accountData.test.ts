import { describe, expect, it } from 'vite-plus/test';
import { mergeAccountData, type AccountData } from './accountData';
import type { Board } from './ops';

const board = (id: string, updatedAt: number, name = id): Board => ({
    id,
    name,
    elements: [],
    updatedAt,
});
const data = (
    boards: Board[],
    extra: Partial<AccountData> = {},
): AccountData => ({
    boards,
    deleted: {},
    prefs: null,
    prefsUpdatedAt: 0,
    ownerKeys: {},
    ...extra,
});
const ids = (d: AccountData) => d.boards.map((b) => b.id);

describe('mergeAccountData', () => {
    it('first sync uploads the local data as is', () => {
        const local = data([board('a', 1)]);
        expect(mergeAccountData(null, local)).toBe(local);
    });

    it('keeps boards from both sides, remote order first', () => {
        expect(
            ids(mergeAccountData(data([board('r', 1)]), data([board('l', 1)]))),
        ).toEqual(['r', 'l']);
    });

    it('a never-edited starter board is not added to an existing account', () => {
        expect(
            ids(
                mergeAccountData(
                    data([board('r', 1)]),
                    data([board('seed', 0)]),
                ),
            ),
        ).toEqual(['r']);
    });

    it('a board on both sides keeps the newer copy', () => {
        const merged = mergeAccountData(
            data([board('a', 5, 'remote')]),
            data([board('a', 9, 'local')]),
        );
        expect(merged.boards[0].name).toBe('local');
        const older = mergeAccountData(
            data([board('a', 9, 'remote')]),
            data([board('a', 5, 'local')]),
        );
        expect(older.boards[0].name).toBe('remote');
    });

    it('a deletion on one device removes the board everywhere', () => {
        const merged = mergeAccountData(
            data([board('a', 1), board('b', 1)], { deleted: { a: 2 } }),
            data([board('a', 1), board('b', 1)]),
        );
        expect(ids(merged)).toEqual(['b']);
        expect(merged.deleted).toEqual({ a: 2 });
    });

    it('a board edited after its deletion elsewhere survives', () => {
        expect(
            ids(
                mergeAccountData(
                    data([board('b', 1)], { deleted: { a: 2 } }),
                    data([board('a', 3), board('b', 1)]),
                ),
            ),
        ).toEqual(['b', 'a']);
    });

    it('never ends with zero boards', () => {
        expect(
            ids(
                mergeAccountData(
                    data([], { deleted: { a: 5 } }),
                    data([board('a', 1)]),
                ),
            ),
        ).toEqual(['a']);
    });

    it('prefs: newer side wins, untouched device takes the account prefs', () => {
        const remote = data([], {
            prefs: { gridType: 'dots' },
            prefsUpdatedAt: 10,
        });
        expect(
            mergeAccountData(
                remote,
                data([], { prefs: { gridType: 'grid' }, prefsUpdatedAt: 0 }),
            ).prefs,
        ).toEqual({ gridType: 'dots' });
        expect(
            mergeAccountData(
                remote,
                data([], { prefs: { gridType: 'grid' }, prefsUpdatedAt: 20 }),
            ).prefs,
        ).toEqual({ gridType: 'grid' });
    });

    it('owner keys are a union', () => {
        expect(
            mergeAccountData(
                data([], { ownerKeys: { r1: 'k1' } }),
                data([], { ownerKeys: { r2: 'k2' } }),
            ).ownerKeys,
        ).toEqual({ r1: 'k1', r2: 'k2' });
    });

    it('docs, tasks and meeting notes: newest wins, deletions sync', () => {
        const note = (id: string, updatedAt: number, title = id) => ({
            id,
            title,
            body: '',
            createdAt: 0,
            updatedAt,
        });
        const task = (id: string, updatedAt: number) => ({
            id,
            title: id,
            description: '',
            criteria: [],
            status: 'todo' as const,
            createdAt: 0,
            updatedAt,
        });
        const merged = mergeAccountData(
            data([], {
                docs: [note('doc-a', 5, 'remote')],
                tasks: [task('task-x', 1)],
                deleted: { 'mtg-gone': 9 },
            }),
            data([], {
                docs: [note('doc-a', 9, 'local'), note('doc-b', 1)],
                meetings: [note('mtg-gone', 3), note('mtg-new', 4)],
                tasks: [task('task-y', 2)],
            }),
        );
        expect(merged.docs?.map((d) => d.title)).toEqual(['local', 'doc-b']);
        expect(merged.meetings?.map((m) => m.id)).toEqual(['mtg-new']);
        expect(merged.tasks?.map((t) => t.id)).toEqual(['task-x', 'task-y']);
    });

    it('projects merge like the other lists, deletions sync', () => {
        const prj = (id: string, updatedAt: number, name = id) => ({
            id,
            name,
            createdAt: 0,
            updatedAt,
        });
        const merged = mergeAccountData(
            data([], {
                projects: [prj('prj-a', 5, 'remote'), prj('prj-b', 1)],
                deleted: { 'prj-gone': 9 },
            }),
            data([], {
                projects: [prj('prj-a', 9, 'local'), prj('prj-gone', 3)],
            }),
        );
        expect(merged.projects?.map((p) => p.name)).toEqual(['local', 'prj-b']);
    });
});
