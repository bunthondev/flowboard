<?php

namespace App\Http\Controllers\Api;

use App\Enums\RoomRole;
use App\Models\Room;
use App\Services\Rooms\RoomAccess;
use App\Services\Rooms\RoomBroadcaster;
use App\Services\Rooms\RoomService;
use App\Support\Flowboard\Json;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Board ops from editors. The client batches its ops (one request in flight at a time); the server
 * applies them in order and pushes them to the other members.
 */
class RoomOpsController extends ApiController
{
    private const MAX_OPS_PER_BATCH = 200;

    public function __construct(
        private readonly RoomService $rooms,
        private readonly RoomAccess $access,
        private readonly RoomBroadcaster $broadcaster,
    ) {}

    public function store(Request $request, Room $room): JsonResponse
    {
        $role = $this->access->role($room);

        if ($role === null) {
            return $this->error('forbidden', 403);
        }

        if ($role !== RoomRole::Editor) {
            return $this->error('read-only', 403);
        }

        $ops = Json::get($this->body($request), 'ops');

        if (! is_array($ops) || ! array_is_list($ops) || $ops === [] || count($ops) > self::MAX_OPS_PER_BATCH) {
            return $this->error('bad op', 400);
        }

        $result = $this->rooms->applyOps($room, $ops);

        if ($result['applied'] !== []) {
            $this->broadcaster->opsApplied($room->id, $result['version'], $this->access->clientId(), $result['applied']);
        }

        return $result['error'] === null
            ? $this->json(['version' => $result['version']])
            : $this->error($result['error'], 422, ['version' => $result['version'], 'applied' => count($result['applied'])]);
    }

    /** A batch too large to broadcast inline */
    public function show(Room $room, int $version): JsonResponse
    {
        if ($this->access->role($room) === null) {
            return $this->error('forbidden', 403);
        }

        $stored = $this->broadcaster->storedOps($room->id, $version);

        return $stored === null ? $this->error('not found', 404) : $this->json($stored);
    }
}
