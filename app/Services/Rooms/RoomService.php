<?php

namespace App\Services\Rooms;

use App\Enums\RoomRole;
use App\Models\Room;
use App\Models\User;
use App\Support\Flowboard\ElementValidator;
use App\Support\Flowboard\Json;
use App\Support\Flowboard\Limits;
use App\Support\Flowboard\Ms;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Support\Str;
use stdClass;

/**
 * Shared rooms: creation, lookup by edit code / view token, link rotation, and applying the board ops
 * editors send. Ops mirror utils/ops.ts (upsert / delete / order elements, create / rename / delete boards).
 */
final class RoomService
{
    /** No 0/O/1/I/L */
    private const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    private const CODE_PREFIX = 'FLOW-';

    public function __construct(private readonly ConnectionInterface $db) {}

    /**
     * @return array{0: Room, 1: string} The room and its owner key (shown once, only its hash is stored).
     */
    public function create(string $name, mixed $boards, ?User $owner): array
    {
        $cleaned = array_map(fn (stdClass $b) => $this->cleanBoard($b), array_slice(Json::objects($boards), 0, Limits::MAX_BOARDS));
        $cleaned = $cleaned ?: [$this->cleanBoard((object) ['name' => 'Board 1'])];
        $ownerKey = $this->token();

        if (strlen(Json::encode($cleaned)) > Limits::MAX_ROOM_BYTES) {
            throw new RoomOpRejected('room too large');
        }

        $room = $this->db->transaction(function () use ($name, $cleaned, $ownerKey, $owner) {
            $room = Room::create([
                'owner_id' => $owner?->id,
                'name' => mb_substr(trim($name), 0, 80) ?: 'Untitled room',
                'edit_code' => $this->uniqueCode(),
                'view_token' => $this->token(),
                'owner_key_hash' => hash('sha256', $ownerKey),
                'version' => 1,
            ]);

            $seen = [];
            foreach ($cleaned as $board) {
                if (isset($seen[$board->id])) {
                    continue;
                }
                $seen[$board->id] = true;
                $this->insertBoard($room, $board);
            }

            return $room;
        });

        return [$room, $ownerKey];
    }

    public function findByCode(string $raw): ?Room
    {
        $code = strtoupper(trim($raw));
        $code = str_starts_with($code, self::CODE_PREFIX) ? $code : self::CODE_PREFIX.$code;

        return Room::where('edit_code', $code)->first();
    }

    public function findByViewToken(string $token): ?Room
    {
        return Room::where('view_token', $token)->first();
    }

    public function rotate(Room $room, RoomRole $which): Room
    {
        if ($which === RoomRole::Editor) {
            $room->edit_code = $this->uniqueCode();
        } else {
            $room->view_token = $this->token();
        }

        $room->save();

        return $room;
    }

    /**
     * What a member sees. Editors get the codes needed to share; viewers never see the edit code.
     * The owner key is never included. `owner` tells a signed-in editor that their account owns the room.
     *
     * @return array<string, mixed>
     */
    public function snapshot(Room $room, RoomRole $role, ?User $user = null): array
    {
        $base = [
            'id' => $room->id,
            'name' => $room->name,
            'version' => (int) $room->version,
            'updatedAt' => Ms::fromDate($room->updated_at),
            'boards' => $this->boards($room),
            'role' => $role->value,
        ];

        if ($role === RoomRole::Viewer) {
            return $base;
        }

        return $base + [
            'editCode' => $room->edit_code,
            'viewToken' => $room->view_token,
            'owner' => $user !== null && $room->owner_id === $user->id,
        ];
    }

    /**
     * Apply ops in order. Each op is all-or-nothing; the first rejected op stops the batch
     * (the ones before it stay applied).
     *
     * @param  list<mixed>  $ops
     * @return array{applied: list<stdClass>, version: int, error: string|null}
     */
    public function applyOps(Room $room, array $ops): array
    {
        return $this->db->transaction(function () use ($room, $ops) {
            $locked = Room::whereKey($room->id)->lockForUpdate()->firstOrFail();
            $applied = [];
            $error = null;

            foreach ($ops as $raw) {
                try {
                    $applied[] = $this->db->transaction(fn () => $this->applyOp($locked, $raw));
                } catch (RoomOpRejected $e) {
                    $error = $e->getMessage();
                    break;
                }
            }

            if ($applied !== []) {
                $locked->version += count($applied);
                $locked->save();
            }

            $room->setRawAttributes($locked->getAttributes(), true);

            return ['applied' => $applied, 'version' => (int) $locked->version, 'error' => $error];
        });
    }

    private function applyOp(Room $room, mixed $op): stdClass
    {
        $t = Json::get($op, 't');

        return match ($t) {
            'board.create' => $this->createBoard($room, Json::get($op, 'board')),
            'board.rename' => $this->renameBoard($room, Json::get($op, 'boardId'), Json::get($op, 'name')),
            'board.delete' => $this->deleteBoard($room, Json::get($op, 'boardId')),
            'upsert', 'delete', 'order' => $this->elementOp($room, $t, $op),
            default => throw new RoomOpRejected(is_string($t) ? 'unknown op' : 'bad op'),
        };
    }

    private function createBoard(Room $room, mixed $raw): stdClass
    {
        if ($this->db->table('boards')->where('room_id', $room->id)->count() >= Limits::MAX_BOARDS) {
            throw new RoomOpRejected('board limit reached');
        }

        if (! Json::isObject($raw)) {
            throw new RoomOpRejected('bad board');
        }

        $board = $this->cleanBoard($raw);

        if (! $this->db->table('boards')->where('room_id', $room->id)->where('uid', $board->id)->exists()) {
            $this->insertBoard($room, $board);
            $this->checkSize($room);
        }

        return (object) ['t' => 'board.create', 'board' => $board];
    }

    private function renameBoard(Room $room, mixed $boardId, mixed $name): stdClass
    {
        if (! is_string($boardId)) {
            throw new RoomOpRejected('bad op');
        }

        $name = mb_substr(trim(is_scalar($name) ? (string) $name : ''), 0, 80);

        if ($name === '') {
            throw new RoomOpRejected('bad name');
        }

        $this->db->table('boards')->where('room_id', $room->id)->where('uid', $boardId)
            ->update(['name' => $name, 'updated_at' => now()]);

        return (object) ['t' => 'board.rename', 'boardId' => $boardId, 'name' => $name];
    }

    private function deleteBoard(Room $room, mixed $boardId): stdClass
    {
        if (! is_string($boardId)) {
            throw new RoomOpRejected('bad op');
        }

        if ($this->db->table('boards')->where('room_id', $room->id)->count() <= 1) {
            throw new RoomOpRejected('cannot delete the last board');
        }

        $this->db->table('boards')->where('room_id', $room->id)->where('uid', $boardId)->delete();

        return (object) ['t' => 'board.delete', 'boardId' => $boardId];
    }

    private function elementOp(Room $room, string $t, stdClass $op): stdClass
    {
        $boardUid = Json::get($op, 'boardId');

        if (! is_string($boardUid)) {
            throw new RoomOpRejected('bad op');
        }

        $boardId = $this->db->table('boards')->where('room_id', $room->id)->where('uid', $boardUid)->value('id');

        if ($boardId === null) {
            throw new RoomOpRejected('unknown board');
        }

        if ($t === 'upsert') {
            $raw = Json::get($op, 'elements');
            if (! is_array($raw) || ! array_is_list($raw)) {
                throw new RoomOpRejected('bad op');
            }

            $elements = ElementValidator::clean($raw);
            if (count($elements) !== count($raw)) {
                throw new RoomOpRejected('invalid element');
            }

            $this->upsertElements($boardId, $elements);
            $this->checkSize($room);
            $result = (object) ['t' => 'upsert', 'boardId' => $boardUid, 'elements' => $elements];
        } else {
            $ids = Json::get($op, 'ids');
            if (! is_array($ids) || ! array_is_list($ids) || array_filter($ids, fn ($id) => ! is_string($id)) !== []) {
                throw new RoomOpRejected('bad op');
            }

            if ($t === 'delete') {
                $this->db->table('board_elements')->where('board_id', $boardId)->whereIn('uid', $ids)->delete();
            } else {
                $this->reorderElements($boardId, $ids);
            }

            $result = (object) ['t' => $t, 'boardId' => $boardUid, 'ids' => $ids];
        }

        $this->db->table('boards')->where('id', $boardId)->update(['updated_at' => now()]);

        return $result;
    }

    /**
     * Last writer wins per element: existing elements keep their z-order, new ones go on top.
     *
     * @param  list<stdClass>  $elements
     */
    private function upsertElements(int $boardId, array $elements): void
    {
        $next = (int) $this->db->table('board_elements')->where('board_id', $boardId)->max('position') + 1;

        $rows = array_map(fn (stdClass $el, int $i) => [
            'board_id' => $boardId,
            'uid' => $el->id,
            'type' => $el->type,
            'position' => $next + $i,
            'data' => Json::encode($el),
        ], $elements, array_keys($elements));

        foreach (array_chunk($rows, 500) as $chunk) {
            $this->db->table('board_elements')->upsert($chunk, ['board_id', 'uid'], ['type', 'data']);
        }
    }

    /**
     * Listed ids first, in that order; unlisted elements keep their relative order after them.
     *
     * @param  list<string>  $ids
     */
    private function reorderElements(int $boardId, array $ids): void
    {
        $current = $this->db->table('board_elements')->where('board_id', $boardId)->orderBy('position')->pluck('uid')->all();
        $present = array_flip($current);
        $listed = [];

        foreach ($ids as $id) {
            if (isset($present[$id]) && ! isset($listed[$id])) {
                $listed[$id] = true;
            }
        }

        $order = array_merge(array_keys($listed), array_values(array_filter($current, fn ($uid) => ! isset($listed[$uid]))));

        foreach (array_chunk($order, 1000, true) as $chunk) {
            $values = implode(',', array_fill(0, count($chunk), '(?::text, ?::int)'));
            $bindings = [];
            foreach ($chunk as $pos => $uid) {
                array_push($bindings, $uid, $pos);
            }

            $this->db->update(
                "UPDATE board_elements AS be SET position = v.pos FROM (VALUES {$values}) AS v(uid, pos) WHERE be.board_id = ? AND be.uid = v.uid",
                [...$bindings, $boardId],
            );
        }
    }

    private function checkSize(Room $room): void
    {
        $boards = $this->db->table('boards')->where('room_id', $room->id)->pluck('id');

        $largest = $this->db->table('board_elements')->whereIn('board_id', $boards)
            ->selectRaw('count(*) as n')->groupBy('board_id')->orderByDesc('n')->value('n');

        if ((int) $largest > Limits::MAX_ELEMENTS) {
            throw new RoomOpRejected('too many elements on board');
        }

        $bytes = (int) $this->db->table('board_elements')->whereIn('board_id', $boards)->sum($this->db->raw('octet_length(data::text)'));

        if ($bytes > Limits::MAX_ROOM_BYTES) {
            throw new RoomOpRejected('room too large');
        }
    }

    private function cleanBoard(stdClass $b): stdClass
    {
        $id = Json::get($b, 'id');
        $name = Json::get($b, 'name');
        $name = is_string($name) ? mb_substr(trim($name), 0, 80) : '';

        return (object) [
            'id' => is_string($id) && $id !== '' && mb_strlen($id) <= Limits::MAX_ID_LEN ? $id : (string) Str::uuid(),
            'name' => $name !== '' ? $name : 'Board',
            'elements' => array_slice(ElementValidator::clean(Json::get($b, 'elements')), 0, Limits::MAX_ELEMENTS),
            'updatedAt' => Ms::now(),
        ];
    }

    private function insertBoard(Room $room, stdClass $board): void
    {
        $position = (int) $this->db->table('boards')->where('room_id', $room->id)->max('position') + 1;

        $boardId = $this->db->table('boards')->insertGetId([
            'room_id' => $room->id,
            'uid' => $board->id,
            'name' => $board->name,
            'position' => $position,
            'created_at' => Ms::toDb($board->updatedAt),
            'updated_at' => Ms::toDb($board->updatedAt),
        ]);

        $this->upsertElements($boardId, $board->elements);
    }

    /**
     * @return list<array{id: string, name: string, elements: list<mixed>, updatedAt: int}>
     */
    private function boards(Room $room): array
    {
        $boards = $this->db->table('boards')->where('room_id', $room->id)->orderBy('position')->get();
        $elements = [];

        $rows = $this->db->table('board_elements')
            ->whereIn('board_id', $boards->pluck('id')->all())
            ->orderBy('board_id')
            ->orderBy('position')
            ->get(['board_id', 'data']);

        foreach ($rows as $row) {
            $elements[(int) $row->board_id][] = Json::decode($row->data);
        }

        $out = [];
        foreach ($boards as $b) {
            $out[] = [
                'id' => (string) $b->uid,
                'name' => (string) $b->name,
                'elements' => $elements[(int) $b->id] ?? [],
                'updatedAt' => Ms::fromDb($b->updated_at),
            ];
        }

        return $out;
    }

    private function uniqueCode(): string
    {
        do {
            $code = self::CODE_PREFIX;
            for ($i = 0; $i < 6; $i++) {
                $code .= self::CODE_ALPHABET[random_int(0, strlen(self::CODE_ALPHABET) - 1)];
            }
        } while (Room::where('edit_code', $code)->exists());

        return $code;
    }

    private function token(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
    }
}
