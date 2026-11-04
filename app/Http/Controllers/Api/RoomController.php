<?php

namespace App\Http\Controllers\Api;

use App\Enums\RoomRole;
use App\Models\Room;
use App\Services\Rooms\RoomAccess;
use App\Services\Rooms\RoomBroadcaster;
use App\Services\Rooms\RoomOpRejected;
use App\Services\Rooms\RoomService;
use App\Support\Flowboard\Json;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Shared rooms. Anyone (signed in or not) can create one and join with a link; opening a link grants
 * the role to the browser session (RoomAccess). The owner can rotate links and delete the room.
 */
class RoomController extends ApiController
{
    /** Failed code / view-token lookups per IP, per 10 minutes */
    private const LOOKUP_FAILURES = 30;

    public function __construct(
        private readonly RoomService $rooms,
        private readonly RoomAccess $access,
        private readonly RoomBroadcaster $broadcaster,
    ) {}

    public function store(Request $request): JsonResponse
    {
        $body = $this->body($request);
        $name = Json::get($body, 'name');

        try {
            [$room, $ownerKey] = $this->rooms->create(is_string($name) ? $name : '', Json::get($body, 'boards'), $request->user());
        } catch (RoomOpRejected $e) {
            return $this->error($e->getMessage(), 413);
        }

        $this->access->grant($room, RoomRole::Editor, $this->memberName($request, Json::get($body, 'displayName')));

        return $this->json([
            'room' => $this->rooms->snapshot($room, RoomRole::Editor, $request->user()),
            'ownerKey' => $ownerKey,
        ], 201);
    }

    public function showByCode(Request $request, string $code): JsonResponse
    {
        return $this->open($request, RoomRole::Editor, fn () => $this->rooms->findByCode($code));
    }

    public function showByView(Request $request, string $token): JsonResponse
    {
        return $this->open($request, RoomRole::Viewer, fn () => $this->rooms->findByViewToken($token));
    }

    /** The current state for a member (on connect and on resync), plus this client's presence id */
    public function snapshot(Request $request, Room $room): JsonResponse
    {
        $role = $this->access->role($room);

        if ($role === null) {
            return $this->error('forbidden', 403);
        }

        return $this->json([
            'room' => $this->rooms->snapshot($room, $role, $request->user()),
            'you' => $this->access->clientId(),
        ]);
    }

    public function rotate(Request $request, Room $room): JsonResponse
    {
        if (! $this->isOwner($request, $room)) {
            return $this->error('forbidden', 403);
        }

        $role = match (Json::get($this->body($request), 'what')) {
            'edit' => RoomRole::Editor,
            'view' => RoomRole::Viewer,
            default => null,
        };

        if ($role === null) {
            return $this->error('what must be edit or view', 400);
        }

        $this->rooms->rotate($room, $role);
        $this->broadcaster->closed($room->id, $role->value, 'link rotated');

        if ($role === RoomRole::Editor) {
            $this->access->grant($room, RoomRole::Editor, $this->access->member($room)['name'] ?? $this->memberName($request, null));
        }

        return $this->json(['room' => $this->rooms->snapshot($room, RoomRole::Editor, $request->user())]);
    }

    public function destroy(Request $request, Room $room): JsonResponse
    {
        if (! $this->isOwner($request, $room)) {
            return $this->error('forbidden', 403);
        }

        $this->broadcaster->closed($room->id, 'all', 'room deleted');
        $this->access->forget($room);
        $room->delete();

        return $this->json(['ok' => true]);
    }

    /**
     * @param  callable(): (Room|null)  $find
     */
    private function open(Request $request, RoomRole $role, callable $find): JsonResponse
    {
        $key = 'flowboard-room-lookup:'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, self::LOOKUP_FAILURES)) {
            return $this->error('too many requests', 429);
        }

        $room = $find();

        if ($room === null) {
            RateLimiter::hit($key, 600);

            return $this->error('not found', 404);
        }

        $this->access->grant($room, $role, $this->memberName($request, $request->query('name')));

        return $this->json(['room' => $this->rooms->snapshot($room, $role, $role === RoomRole::Editor ? $request->user() : null)]);
    }

    /** Signed in: the account name. Guests are shown under the display name they picked. */
    private function memberName(Request $request, mixed $displayName): string
    {
        if ($request->user()) {
            return $request->user()->name;
        }

        return mb_substr(trim(is_string($displayName) ? $displayName : ''), 0, 40) ?: 'Guest';
    }

    /** Holds the room's owner key (the creating device) or is signed in as the account that created it */
    private function isOwner(Request $request, Room $room): bool
    {
        $user = $request->user();

        return ($user !== null && $room->owner_id === $user->id) || $room->ownerKeyMatches($request->header('X-Owner-Key'));
    }
}
