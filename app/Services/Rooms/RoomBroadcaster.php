<?php

namespace App\Services\Rooms;

use App\Events\RoomClosed;
use App\Events\RoomOpsApplied;
use App\Support\Flowboard\Json;
use App\Support\Flowboard\Limits;
use Illuminate\Contracts\Cache\Repository as Cache;
use Throwable;

/**
 * Pushes room changes to the other members over Reverb. A broadcast failure (Reverb not running) is
 * reported but never fails the request: the change is saved, and clients catch up on their next snapshot.
 */
final class RoomBroadcaster
{
    /** How long large op batches stay fetchable (seconds) */
    private const OPS_TTL = 300;

    public function __construct(private readonly Cache $cache) {}

    /**
     * @param  list<mixed>  $ops
     */
    public function opsApplied(string $roomId, int $version, string $from, array $ops): void
    {
        $inline = strlen(Json::encode($ops)) <= Limits::MAX_INLINE_BROADCAST_BYTES;

        if (! $inline) {
            $this->cache->put($this->opsKey($roomId, $version), ['from' => $from, 'ops' => Json::encode($ops)], self::OPS_TTL);
        }

        $this->send(fn () => broadcast(new RoomOpsApplied($roomId, $version, $from, $inline ? $ops : null))->toOthers());
    }

    /**
     * @return array{from: string, ops: list<mixed>}|null
     */
    public function storedOps(string $roomId, int $version): ?array
    {
        $stored = $this->cache->get($this->opsKey($roomId, $version));

        return is_array($stored) ? ['from' => $stored['from'], 'ops' => Json::decode($stored['ops'])] : null;
    }

    public function closed(string $roomId, string $role, string $reason): void
    {
        $this->send(fn () => broadcast(new RoomClosed($roomId, $role, $reason)));
    }

    private function send(callable $broadcast): void
    {
        try {
            // PendingBroadcast dispatches when destroyed: make that happen inside the try
            $pending = $broadcast();
            unset($pending);
        } catch (Throwable $e) {
            report($e);
        }
    }

    private function opsKey(string $roomId, int $version): string
    {
        return "flowboard:room:{$roomId}:ops:{$version}";
    }
}
