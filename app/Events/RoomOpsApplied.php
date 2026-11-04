<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

/**
 * Board ops an editor applied, for the other members of the room. Small batches travel inline (`ops`);
 * large ones (embedded images) are fetched by version: GET /api/rooms/{room}/ops/{version}.
 */
class RoomOpsApplied implements ShouldBroadcastNow
{
    use InteractsWithSockets;

    /**
     * @param  list<mixed>|null  $ops
     */
    public function __construct(
        public readonly string $roomId,
        public readonly int $version,
        public readonly string $from,
        public readonly ?array $ops,
    ) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel('room.'.$this->roomId);
    }

    public function broadcastAs(): string
    {
        return 'ops';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return $this->ops === null
            ? ['version' => $this->version, 'from' => $this->from, 'ref' => true]
            : ['version' => $this->version, 'from' => $this->from, 'ops' => $this->ops];
    }
}
