<?php

namespace App\Services\Rooms;

use App\Enums\RoomRole;
use App\Models\Room;
use Illuminate\Contracts\Session\Session;
use Illuminate\Support\Str;

/**
 * Who may do what in a room, for guests and signed-in users alike. Opening a room with its edit code or
 * view token grants that role to the browser session; the grant remembers which code it came from, so
 * rotating a link revokes every grant made with the old one.
 */
final class RoomAccess
{
    private const GRANTS = 'flowboard.rooms';

    private const CLIENT_ID = 'flowboard.client_id';

    public function __construct(private readonly Session $session) {}

    public function grant(Room $room, RoomRole $role, string $name): void
    {
        $this->session->put(self::GRANTS.'.'.$room->id, [
            'role' => $role->value,
            'secret' => $this->secretFor($room, $role),
            'name' => $name,
        ]);
    }

    public function role(Room $room): ?RoomRole
    {
        $grant = $this->session->get(self::GRANTS.'.'.$room->id);

        if (! is_array($grant) || ! is_string($grant['secret'] ?? null)) {
            return null;
        }

        $role = RoomRole::tryFrom($grant['role'] ?? '');

        return $role !== null && hash_equals($this->secretFor($room, $role), $grant['secret']) ? $role : null;
    }

    /**
     * Presence info for the room channel, or null without a valid grant.
     *
     * @return array{id: string, name: string, role: string}|null
     */
    public function member(Room $room): ?array
    {
        $role = $this->role($room);

        if ($role === null) {
            return null;
        }

        return [
            'id' => $this->clientId(),
            'name' => (string) $this->session->get(self::GRANTS.'.'.$room->id.'.name', 'Guest'),
            'role' => $role->value,
        ];
    }

    public function forget(Room $room): void
    {
        $this->session->forget(self::GRANTS.'.'.$room->id);
    }

    /** Stable per browser session: the presence id, and how a client recognizes its own ops */
    public function clientId(): string
    {
        $id = $this->session->get(self::CLIENT_ID);

        if (! is_string($id)) {
            $id = (string) Str::uuid();
            $this->session->put(self::CLIENT_ID, $id);
        }

        return $id;
    }

    private function secretFor(Room $room, RoomRole $role): string
    {
        return $role === RoomRole::Editor ? $room->edit_code : $room->view_token;
    }
}
