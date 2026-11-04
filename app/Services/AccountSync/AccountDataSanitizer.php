<?php

namespace App\Services\AccountSync;

use App\Enums\TaskStatus;
use App\Support\Flowboard\ElementValidator;
use App\Support\Flowboard\Json;
use App\Support\Flowboard\Limits;
use Illuminate\Support\Str;
use stdClass;

/**
 * Keeps only well-formed fields of the workspace a client syncs (boards, templates, projects, docs, tasks,
 * meeting notes, prefs, tombstones, room owner keys). The output's key order is the one the client's
 * mergeAccountData() produces: the client compares serialized copies, so any other order would make every
 * sync look like a change. AccountSyncService::read() builds exactly the same shape.
 */
final class AccountDataSanitizer
{
    private const DATE_RE = '/^\d{4}-\d{2}-\d{2}$/';

    /** Null when the payload isn't a workspace (no boards) */
    public function clean(mixed $raw): ?stdClass
    {
        if (! Json::isObject($raw) || ! is_array(Json::get($raw, 'boards'))) {
            return null;
        }

        $boards = array_map(fn (stdClass $b) => $this->board($b), array_slice(Json::objects($raw->boards), 0, Limits::MAX_BOARDS));

        if ($boards === []) {
            return null;
        }

        return (object) [
            'boards' => $boards,
            'deleted' => $this->tombstones(Json::get($raw, 'deleted')),
            'prefs' => Json::isObject(Json::get($raw, 'prefs')) ? $raw->prefs : null,
            'prefsUpdatedAt' => Json::num(Json::get($raw, 'prefsUpdatedAt')),
            'ownerKeys' => $this->ownerKeys(Json::get($raw, 'ownerKeys')),
            'templates' => array_map(fn (stdClass $t) => $this->template($t), array_slice(Json::objects(Json::get($raw, 'templates')), 0, Limits::MAX_TEMPLATES)),
            'projects' => array_map(fn (stdClass $p) => $this->project($p), array_slice(Json::objects(Json::get($raw, 'projects')), 0, Limits::MAX_PROJECTS)),
            'docs' => array_map(fn (stdClass $n) => $this->note($n, 'doc-'), array_slice(Json::objects(Json::get($raw, 'docs')), 0, Limits::MAX_NOTES)),
            'tasks' => array_map(fn (stdClass $t) => $this->task($t), array_slice(Json::objects(Json::get($raw, 'tasks')), 0, Limits::MAX_NOTES)),
            'meetings' => array_map(fn (stdClass $n) => $this->note($n, 'mtg-'), array_slice(Json::objects(Json::get($raw, 'meetings')), 0, Limits::MAX_NOTES)),
        ];
    }

    private function board(stdClass $b): stdClass
    {
        return (object) [
            'id' => $this->anyId(Json::get($b, 'id')),
            'name' => $this->name(Json::get($b, 'name'), 'Board'),
            'elements' => array_slice(ElementValidator::clean(Json::get($b, 'elements')), 0, Limits::MAX_ELEMENTS),
            'updatedAt' => Json::num(Json::get($b, 'updatedAt')),
        ];
    }

    private function template(stdClass $t): stdClass
    {
        return (object) [
            'id' => $this->anyId(Json::get($t, 'id')),
            'name' => $this->name(Json::get($t, 'name'), 'Template'),
            'elements' => array_slice(ElementValidator::clean(Json::get($t, 'elements')), 0, Limits::MAX_ELEMENTS),
            'updatedAt' => Json::num(Json::get($t, 'updatedAt')),
        ];
    }

    private function project(stdClass $p): stdClass
    {
        return (object) [
            'id' => $this->prefixedId(Json::get($p, 'id'), 'prj-'),
            'name' => trim(Json::str(Json::get($p, 'name'), 80, 'Project')) ?: 'Project',
            'createdAt' => Json::num(Json::get($p, 'createdAt')),
            'updatedAt' => Json::num(Json::get($p, 'updatedAt')),
        ];
    }

    private function note(stdClass $n, string $prefix): stdClass
    {
        $out = ['id' => $this->prefixedId(Json::get($n, 'id'), $prefix)];
        $out += $this->projectRef(Json::get($n, 'projectId'));
        $out['title'] = Json::str(Json::get($n, 'title'), 120, 'Untitled');
        $out['body'] = Json::str(Json::get($n, 'body'), Limits::MAX_NOTE_BODY);

        $date = Json::get($n, 'date');
        if (is_string($date) && preg_match(self::DATE_RE, $date) === 1 && checkdate((int) substr($date, 5, 2), (int) substr($date, 8, 2), (int) substr($date, 0, 4))) {
            $out['date'] = $date;
        }

        $out['attachments'] = $this->attachments(Json::get($n, 'attachments'));
        $out['createdAt'] = Json::num(Json::get($n, 'createdAt'));
        $out['updatedAt'] = Json::num(Json::get($n, 'updatedAt'));

        return (object) $out;
    }

    private function task(stdClass $t): stdClass
    {
        $status = Json::get($t, 'status');

        $out = ['id' => $this->prefixedId(Json::get($t, 'id'), 'task-')];
        $out += $this->projectRef(Json::get($t, 'projectId'));
        $out['title'] = Json::str(Json::get($t, 'title'), 200, 'Untitled task');
        $out['description'] = Json::str(Json::get($t, 'description'), Limits::MAX_NOTE_BODY);
        $out['criteria'] = array_map(fn (stdClass $c) => (object) [
            'id' => is_string(Json::get($c, 'id')) && mb_strlen($c->id) <= Limits::MAX_ID_LEN ? $c->id : (string) Str::uuid(),
            'text' => Json::str(Json::get($c, 'text'), 1000),
            'done' => Json::get($c, 'done') === true,
        ], array_slice(Json::objects(Json::get($t, 'criteria')), 0, Limits::MAX_CRITERIA));
        $out['attachments'] = $this->attachments(Json::get($t, 'attachments'));
        $out['status'] = is_string($status) && TaskStatus::tryFrom($status) ? $status : TaskStatus::Todo->value;
        $out['createdAt'] = Json::num(Json::get($t, 'createdAt'));
        $out['updatedAt'] = Json::num(Json::get($t, 'updatedAt'));

        return (object) $out;
    }

    /**
     * @return list<stdClass>
     */
    private function attachments(mixed $raw): array
    {
        $valid = array_filter(
            Json::objects($raw),
            fn (stdClass $a) => is_string(Json::get($a, 'id')) && preg_match(Limits::ATTACHMENT_ID_RE, $a->id) === 1,
        );

        return array_map(fn (stdClass $a) => (object) [
            'id' => $a->id,
            'name' => Json::str(Json::get($a, 'name'), 200, 'file') ?: 'file',
            'type' => Json::str(Json::get($a, 'type'), 100, 'application/octet-stream'),
            'size' => Json::num(Json::get($a, 'size')),
            'createdAt' => Json::num(Json::get($a, 'createdAt')),
        ], array_slice(array_values($valid), 0, Limits::MAX_ATTACHMENTS_PER_ITEM));
    }

    /** id → deleted at (ms) */
    private function tombstones(mixed $raw): stdClass
    {
        $out = new stdClass;
        $count = 0;

        foreach (Json::isObject($raw) ? get_object_vars($raw) : [] as $id => $t) {
            if ($count >= Limits::MAX_TOMBSTONES) {
                break;
            }

            if (mb_strlen((string) $id) <= Limits::MAX_ID_LEN && Json::isNumber($t)) {
                $out->{$id} = $t;
                $count++;
            }
        }

        return $out;
    }

    /** room id → owner key */
    private function ownerKeys(mixed $raw): stdClass
    {
        $out = new stdClass;
        $count = 0;

        foreach (Json::isObject($raw) ? get_object_vars($raw) : [] as $id => $key) {
            if ($count >= Limits::MAX_OWNER_KEYS) {
                break;
            }

            if (preg_match(Limits::UUID_RE, (string) $id) === 1 && is_string($key) && strlen($key) <= 100) {
                $out->{$id} = $key;
                $count++;
            }
        }

        return $out;
    }

    /**
     * @return array{projectId?: string}
     */
    private function projectRef(mixed $v): array
    {
        return is_string($v) && str_starts_with($v, 'prj-') && mb_strlen($v) <= Limits::MAX_ID_LEN ? ['projectId' => $v] : [];
    }

    private function anyId(mixed $v): string
    {
        return is_string($v) && $v !== '' && mb_strlen($v) <= Limits::MAX_ID_LEN ? $v : (string) Str::uuid();
    }

    private function prefixedId(mixed $v, string $prefix): string
    {
        return is_string($v) && str_starts_with($v, $prefix) && mb_strlen($v) <= Limits::MAX_ID_LEN ? $v : $prefix.Str::uuid();
    }

    private function name(mixed $v, string $fallback): string
    {
        $name = is_string($v) ? mb_substr(trim($v), 0, 80) : '';

        return $name !== '' ? $name : $fallback;
    }
}
