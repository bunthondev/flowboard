<?php

namespace App\Events;

use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * A room link stopped working for some members: the edit or view link was rotated (`role` editor / viewer),
 * or the room was deleted (`role` all). Those members leave the room.
 */
class RoomClosed implements ShouldBroadcastNow
{
    public function __construct(
        public readonly string $roomId,
        public readonly string $role,
        public readonly string $reason,
    ) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel('room.'.$this->roomId);
    }

    public function broadcastAs(): string
    {
        return 'closed';
    }

    /**
     * @return array<string, string>
     */
    public function broadcastWith(): array
    {
        return ['role' => $this->role, 'reason' => $this->reason];
    }
}
