<?php

namespace App\Services\AccountSync;

use App\Enums\DocumentKind;
use App\Models\User;
use App\Support\Flowboard\Json;
use App\Support\Flowboard\Ms;
use Illuminate\Database\ConnectionInterface;
use stdClass;

/**
 * Stores the workspace of a signed-in user's local-first client in normalized tables, and reads it back
 * in the exact shape the client synced (see AccountDataSanitizer). Writes use optimistic locking:
 * a client saves on top of the version it last saw, or gets the newer copy back to merge with.
 *
 * Only what changed is written: boards compare a hash of their elements, everything else compares
 * its serialized form, so an edit to one task doesn't rewrite the rest of the workspace.
 *
 * @phpstan-type Stored array{id: int, position: int, kind: string|null, item: stdClass}
 */
final class AccountSyncService
{
    private const MORPH_DOCUMENT = 'document';

    private const MORPH_TASK = 'task';

    private const INSERT_CHUNK = 500;

    public function __construct(private readonly ConnectionInterface $db) {}

    /**
     * @return array{data: stdClass|null, version: int}
     */
    public function read(User $user): array
    {
        $state = $this->db->table('account_sync_states')->where('user_id', $user->id)->first();

        if ($state === null) {
            return ['data' => null, 'version' => 0];
        }

        $projects = $this->projects($user->id);
        $documents = $this->documents($user->id, $this->projectUids($projects));

        $data = (object) [
            'boards' => $this->boards($user->id),
            'deleted' => Json::decode($state->tombstones),
            'prefs' => $state->prefs === null ? null : Json::decode($state->prefs),
            'prefsUpdatedAt' => Ms::fromDb($state->prefs_updated_at),
            'ownerKeys' => Json::decode($state->owner_keys),
            'templates' => $this->items($this->templates($user->id)),
            'projects' => $this->items($projects),
            'docs' => $this->items($documents, DocumentKind::Doc->value),
            'tasks' => $this->items($this->tasks($user->id, $this->projectUids($projects))),
            'meetings' => $this->items($documents, DocumentKind::Meeting->value),
        ];

        return ['data' => $data, 'version' => (int) $state->version];
    }

    /**
     * Saves `data` (already sanitized) if the stored version is still `baseVersion`.
     *
     * @return int|null The new version, or null when another device saved first.
     */
    public function write(User $user, stdClass $data, int $baseVersion): ?int
    {
        return $this->db->transaction(function () use ($user, $data, $baseVersion): ?int {
            $this->db->table('account_sync_states')->insertOrIgnore([
                'user_id' => $user->id,
                'version' => 0,
                'tombstones' => '{}',
                'owner_keys' => '{}',
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $state = $this->db->table('account_sync_states')->where('user_id', $user->id)->lockForUpdate()->first();

            if ($state === null || (int) $state->version !== $baseVersion) {
                return null;
            }

            $this->writeBoards($user->id, $data->boards);
            $this->writeTemplates($user->id, $data->templates);
            $projectIds = $this->writeProjects($user->id, $data->projects);
            $this->writeDocuments($user->id, $projectIds, [DocumentKind::Doc->value => $data->docs, DocumentKind::Meeting->value => $data->meetings]);
            $this->writeTasks($user->id, $projectIds, $data->tasks);

            $version = $baseVersion + 1;

            $this->db->table('account_sync_states')->where('user_id', $user->id)->update([
                'version' => $version,
                'prefs' => $data->prefs === null ? null : Json::encode($data->prefs),
                'prefs_updated_at' => $data->prefsUpdatedAt ? Ms::toDb($data->prefsUpdatedAt) : null,
                'tombstones' => Json::encode($data->deleted),
                'owner_keys' => Json::encode($data->ownerKeys),
                'updated_at' => now(),
            ]);

            return $version;
        });
    }

    /**
     * Attachment ids still listed on any of the user's docs, meeting notes or tasks.
     *
     * @return list<string>
     */
    public function referencedAttachmentIds(int $userId): array
    {
        $docs = $this->db->table('documents')->where('user_id', $userId)->select('id');
        $tasks = $this->db->table('tasks')->where('user_id', $userId)->select('id');

        $uids = $this->db->table('attachments')
            ->where(fn ($q) => $q
                ->where(fn ($q) => $q->where('attachable_type', self::MORPH_DOCUMENT)->whereIn('attachable_id', $docs))
                ->orWhere(fn ($q) => $q->where('attachable_type', self::MORPH_TASK)->whereIn('attachable_id', $tasks)))
            ->distinct()
            ->pluck('uid');

        $out = [];
        foreach ($uids as $uid) {
            $out[] = (string) $uid;
        }

        return $out;
    }

    // ---- read: rows → wire shape ----

    /**
     * @return list<stdClass>
     */
    private function boards(int $userId): array
    {
        $boards = $this->db->table('boards')->where('user_id', $userId)->orderBy('position')->get();
        $elements = $this->elementsByBoard($boards->pluck('id')->all());
        $out = [];

        foreach ($boards as $b) {
            $out[] = (object) [
                'id' => $b->uid,
                'name' => $b->name,
                'elements' => $elements[(int) $b->id] ?? [],
                'updatedAt' => Ms::fromDb($b->updated_at),
            ];
        }

        return $out;
    }

    /**
     * @param  array<mixed>  $boardIds
     * @return array<int, list<mixed>> board id → decoded elements in z-order
     */
    private function elementsByBoard(array $boardIds): array
    {
        $out = [];
        $rows = $this->db->table('board_elements')
            ->whereIn('board_id', $boardIds)
            ->orderBy('board_id')
            ->orderBy('position')
            ->get(['board_id', 'data']);

        foreach ($rows as $row) {
            $out[(int) $row->board_id][] = Json::decode($row->data);
        }

        return $out;
    }

    /**
     * @return array<string, Stored>
     */
    private function templates(int $userId): array
    {
        $out = [];

        foreach ($this->db->table('templates')->where('user_id', $userId)->orderBy('position')->get() as $t) {
            $out[(string) $t->uid] = $this->stored($t, null, (object) [
                'id' => $t->uid,
                'name' => $t->name,
                'elements' => Json::decode($t->elements),
                'updatedAt' => Ms::fromDb($t->updated_at),
            ]);
        }

        return $out;
    }

    /**
     * @return array<string, Stored>
     */
    private function projects(int $userId): array
    {
        $out = [];

        foreach ($this->db->table('projects')->where('user_id', $userId)->orderBy('position')->get() as $p) {
            $out[(string) $p->uid] = $this->stored($p, null, (object) [
                'id' => $p->uid,
                'name' => $p->name,
                'createdAt' => Ms::fromDb($p->created_at),
                'updatedAt' => Ms::fromDb($p->updated_at),
            ]);
        }

        return $out;
    }

    /**
     * @param  array<int, string>  $projectUids  project row id → uid
     * @return array<string, Stored>
     */
    private function documents(int $userId, array $projectUids): array
    {
        $rows = $this->db->table('documents')->where('user_id', $userId)->orderBy('position')->get();
        $attachments = $this->attachmentsOf(self::MORPH_DOCUMENT, $rows->pluck('id')->all());
        $out = [];

        foreach ($rows as $d) {
            $item = ['id' => $d->uid];
            if ($d->project_id !== null && isset($projectUids[(int) $d->project_id])) {
                $item['projectId'] = $projectUids[(int) $d->project_id];
            }
            $item['title'] = $d->title;
            $item['body'] = $d->body;
            if ($d->meeting_date !== null) {
                $item['date'] = $d->meeting_date;
            }
            $item['attachments'] = $attachments[(int) $d->id] ?? [];
            $item['createdAt'] = Ms::fromDb($d->created_at);
            $item['updatedAt'] = Ms::fromDb($d->updated_at);

            $out[(string) $d->uid] = $this->stored($d, (string) $d->kind, (object) $item);
        }

        return $out;
    }

    /**
     * @param  array<int, string>  $projectUids  project row id → uid
     * @return array<string, Stored>
     */
    private function tasks(int $userId, array $projectUids): array
    {
        $rows = $this->db->table('tasks')->where('user_id', $userId)->orderBy('position')->get();
        $attachments = $this->attachmentsOf(self::MORPH_TASK, $rows->pluck('id')->all());
        $criteria = [];

        $criteriaRows = $this->db->table('task_criteria')
            ->whereIn('task_id', $rows->pluck('id')->all())
            ->orderBy('task_id')
            ->orderBy('position')
            ->get();

        foreach ($criteriaRows as $c) {
            $criteria[(int) $c->task_id][] = (object) ['id' => $c->uid, 'text' => $c->text, 'done' => (bool) $c->done];
        }

        $out = [];

        foreach ($rows as $t) {
            $item = ['id' => $t->uid];
            if ($t->project_id !== null && isset($projectUids[(int) $t->project_id])) {
                $item['projectId'] = $projectUids[(int) $t->project_id];
            }
            $item['title'] = $t->title;
            $item['description'] = $t->description;
            $item['criteria'] = $criteria[(int) $t->id] ?? [];
            $item['attachments'] = $attachments[(int) $t->id] ?? [];
            $item['status'] = $t->status;
            $item['createdAt'] = Ms::fromDb($t->created_at);
            $item['updatedAt'] = Ms::fromDb($t->updated_at);

            $out[(string) $t->uid] = $this->stored($t, null, (object) $item);
        }

        return $out;
    }

    /**
     * @param  array<mixed>  $ids
     * @return array<int, list<stdClass>> attachable id → attachments
     */
    private function attachmentsOf(string $type, array $ids): array
    {
        $out = [];
        $rows = $this->db->table('attachments')
            ->where('attachable_type', $type)
            ->whereIn('attachable_id', $ids)
            ->orderBy('attachable_id')
            ->orderBy('position')
            ->get();

        foreach ($rows as $a) {
            $out[(int) $a->attachable_id][] = (object) [
                'id' => $a->uid,
                'name' => $a->name,
                'type' => $a->mime,
                'size' => (int) $a->size,
                'createdAt' => Ms::fromDb($a->created_at),
            ];
        }

        return $out;
    }

    /**
     * @return Stored
     */
    private function stored(stdClass $row, ?string $kind, stdClass $item): array
    {
        return ['id' => (int) $row->id, 'position' => (int) $row->position, 'kind' => $kind, 'item' => $item];
    }

    /**
     * Wire items in stored order, optionally only one kind of document.
     *
     * @param  array<string, Stored>  $stored
     * @return list<stdClass>
     */
    private function items(array $stored, ?string $kind = null): array
    {
        $out = [];

        foreach ($stored as $s) {
            if ($kind === null || $s['kind'] === $kind) {
                $out[] = $s['item'];
            }
        }

        return $out;
    }

    /**
     * @param  array<string, Stored>  $projects
     * @return array<int, string> project row id → uid
     */
    private function projectUids(array $projects): array
    {
        $out = [];

        foreach ($projects as $uid => $p) {
            $out[$p['id']] = $uid;
        }

        return $out;
    }

    // ---- write: wire shape → rows ----

    /**
     * @param  list<stdClass>  $boards
     */
    private function writeBoards(int $userId, array $boards): void
    {
        $boards = $this->uniqueById($boards);
        $existing = [];

        foreach ($this->db->table('boards')->where('user_id', $userId)->get(['id', 'uid', 'content_hash']) as $row) {
            $existing[(string) $row->uid] = ['id' => (int) $row->id, 'hash' => $row->content_hash];
        }

        foreach ($boards as $position => $board) {
            $hash = sha1(Json::encode($board->elements));
            $current = $existing[$board->id] ?? null;
            $values = [
                'name' => $board->name,
                'position' => $position,
                'content_hash' => $hash,
                'updated_at' => Ms::toDb($board->updatedAt),
            ];

            if ($current === null) {
                $boardId = $this->db->table('boards')->insertGetId($values + [
                    'user_id' => $userId,
                    'uid' => $board->id,
                    'created_at' => Ms::toDb($board->updatedAt),
                ]);
                $this->insertElements($boardId, $board->elements);

                continue;
            }

            $this->db->table('boards')->where('id', $current['id'])->update($values);

            if ($current['hash'] !== $hash) {
                $this->db->table('board_elements')->where('board_id', $current['id'])->delete();
                $this->insertElements($current['id'], $board->elements);
            }
        }

        $this->deleteMissing('boards', array_map(fn (array $b) => $b['id'], $existing), $boards);
    }

    /**
     * @param  list<stdClass>  $elements
     */
    private function insertElements(int $boardId, array $elements): void
    {
        $rows = [];

        foreach ($elements as $position => $el) {
            $rows[] = [
                'board_id' => $boardId,
                'uid' => $el->id,
                'type' => $el->type,
                'position' => $position,
                'data' => Json::encode($el),
            ];
        }

        foreach (array_chunk($rows, self::INSERT_CHUNK) as $chunk) {
            $this->db->table('board_elements')->insert($chunk);
        }
    }

    /**
     * @param  list<stdClass>  $templates
     */
    private function writeTemplates(int $userId, array $templates): void
    {
        $templates = $this->uniqueById($templates);
        $existing = $this->templates($userId);

        foreach ($templates as $position => $template) {
            if ($this->unchanged($existing[$template->id] ?? null, $position, $template)) {
                continue;
            }

            $this->db->table('templates')->updateOrInsert(
                ['user_id' => $userId, 'uid' => $template->id],
                [
                    'name' => $template->name,
                    'elements' => Json::encode($template->elements),
                    'position' => $position,
                    'updated_at' => Ms::toDb($template->updatedAt),
                ],
            );
        }

        $this->deleteMissing('templates', $this->ids($existing), $templates);
    }

    /**
     * @param  list<stdClass>  $projects
     * @return array<string, int> project uid → row id
     */
    private function writeProjects(int $userId, array $projects): array
    {
        $projects = $this->uniqueById($projects);
        $existing = $this->projects($userId);

        foreach ($projects as $position => $project) {
            if ($this->unchanged($existing[$project->id] ?? null, $position, $project)) {
                continue;
            }

            $this->db->table('projects')->updateOrInsert(
                ['user_id' => $userId, 'uid' => $project->id],
                [
                    'name' => $project->name,
                    'position' => $position,
                    'created_at' => Ms::toDb($project->createdAt),
                    'updated_at' => Ms::toDb($project->updatedAt),
                ],
            );
        }

        $this->deleteMissing('projects', $this->ids($existing), $projects);

        $ids = [];
        foreach ($this->db->table('projects')->where('user_id', $userId)->get(['id', 'uid']) as $row) {
            $ids[(string) $row->uid] = (int) $row->id;
        }

        return $ids;
    }

    /**
     * @param  array<string, int>  $projectIds
     * @param  array<string, list<stdClass>>  $byKind  document kind → docs or meeting notes
     */
    private function writeDocuments(int $userId, array $projectIds, array $byKind): void
    {
        $existing = $this->documents($userId, array_flip($projectIds));
        $incoming = [];

        foreach ($byKind as $kind => $items) {
            foreach ($this->uniqueById($items) as $position => $doc) {
                $incoming[] = $doc;
                $current = $existing[$doc->id] ?? null;

                if ($current !== null && $current['kind'] === $kind && $this->unchanged($current, $position, $this->withResolvedProject($doc, $projectIds))) {
                    continue;
                }

                $this->db->table('documents')->updateOrInsert(
                    ['user_id' => $userId, 'uid' => $doc->id],
                    [
                        'project_id' => $this->projectId($doc, $projectIds),
                        'kind' => $kind,
                        'title' => $doc->title,
                        'body' => $doc->body,
                        'meeting_date' => $doc->date ?? null,
                        'position' => $position,
                        'created_at' => Ms::toDb($doc->createdAt),
                        'updated_at' => Ms::toDb($doc->updatedAt),
                    ],
                );

                $id = (int) $this->db->table('documents')->where('user_id', $userId)->where('uid', $doc->id)->value('id');
                $this->replaceAttachments(self::MORPH_DOCUMENT, $id, $doc->attachments);
            }
        }

        $this->deleteMissing('documents', $this->ids($existing), $incoming, self::MORPH_DOCUMENT);
    }

    /**
     * @param  array<string, int>  $projectIds
     * @param  list<stdClass>  $tasks
     */
    private function writeTasks(int $userId, array $projectIds, array $tasks): void
    {
        $tasks = $this->uniqueById($tasks);
        $existing = $this->tasks($userId, array_flip($projectIds));

        foreach ($tasks as $position => $task) {
            if ($this->unchanged($existing[$task->id] ?? null, $position, $this->withResolvedProject($task, $projectIds))) {
                continue;
            }

            $this->db->table('tasks')->updateOrInsert(
                ['user_id' => $userId, 'uid' => $task->id],
                [
                    'project_id' => $this->projectId($task, $projectIds),
                    'title' => $task->title,
                    'description' => $task->description,
                    'status' => $task->status,
                    'position' => $position,
                    'created_at' => Ms::toDb($task->createdAt),
                    'updated_at' => Ms::toDb($task->updatedAt),
                ],
            );

            $id = (int) $this->db->table('tasks')->where('user_id', $userId)->where('uid', $task->id)->value('id');

            $criteria = [];
            foreach ($task->criteria as $i => $c) {
                $criteria[] = ['task_id' => $id, 'uid' => $c->id, 'text' => $c->text, 'done' => $c->done, 'position' => $i];
            }

            $this->db->table('task_criteria')->where('task_id', $id)->delete();
            $this->db->table('task_criteria')->insert($criteria);
            $this->replaceAttachments(self::MORPH_TASK, $id, $task->attachments);
        }

        $this->deleteMissing('tasks', $this->ids($existing), $tasks, self::MORPH_TASK);
    }

    /**
     * @param  list<stdClass>  $attachments
     */
    private function replaceAttachments(string $type, int $id, array $attachments): void
    {
        $rows = [];

        foreach ($attachments as $i => $a) {
            $rows[] = [
                'attachable_type' => $type,
                'attachable_id' => $id,
                'uid' => $a->id,
                'name' => $a->name,
                'mime' => $a->type,
                'size' => max(0, (int) $a->size),
                'position' => $i,
                'created_at' => Ms::toDb($a->createdAt),
            ];
        }

        $this->db->table('attachments')->where('attachable_type', $type)->where('attachable_id', $id)->delete();
        $this->db->table('attachments')->insert($rows);
    }

    /**
     * @param  Stored|null  $stored
     */
    private function unchanged(?array $stored, int $position, stdClass $incoming): bool
    {
        return $stored !== null && $stored['position'] === $position && Json::encode($stored['item']) === Json::encode($incoming);
    }

    /**
     * @param  array<string, Stored>  $stored
     * @return array<string, int> uid → row id
     */
    private function ids(array $stored): array
    {
        return array_map(fn (array $s) => $s['id'], $stored);
    }

    /**
     * Delete rows whose uid the client no longer sends (and the attachments listed on them).
     *
     * @param  array<string, int>  $existing  uid → row id
     * @param  list<stdClass>  $incoming
     */
    private function deleteMissing(string $table, array $existing, array $incoming, ?string $morphType = null): void
    {
        foreach ($incoming as $item) {
            unset($existing[$item->id]);
        }

        if ($existing === []) {
            return;
        }

        $ids = array_values($existing);

        if ($morphType !== null) {
            $this->db->table('attachments')->where('attachable_type', $morphType)->whereIn('attachable_id', $ids)->delete();
        }

        $this->db->table($table)->whereIn('id', $ids)->delete();
    }

    /**
     * A project reference only survives when the project exists (the foreign key can't point elsewhere).
     *
     * @param  array<string, int>  $projectIds
     */
    private function projectId(stdClass $item, array $projectIds): ?int
    {
        return isset($item->projectId) ? ($projectIds[$item->projectId] ?? null) : null;
    }

    /**
     * The item as it will read back: without a projectId that points at no project.
     *
     * @param  array<string, int>  $projectIds
     */
    private function withResolvedProject(stdClass $item, array $projectIds): stdClass
    {
        if (! isset($item->projectId) || isset($projectIds[$item->projectId])) {
            return $item;
        }

        $copy = clone $item;
        unset($copy->projectId);

        return $copy;
    }

    /**
     * First occurrence of each id wins (uids are unique per user in the database).
     *
     * @param  list<stdClass>  $items
     * @return list<stdClass>
     */
    private function uniqueById(array $items): array
    {
        $seen = [];
        $out = [];

        foreach ($items as $item) {
            if (! isset($seen[$item->id])) {
                $seen[$item->id] = true;
                $out[] = $item;
            }
        }

        return $out;
    }
}
