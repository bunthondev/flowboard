<?php

use App\Models\Room;
use App\Services\Rooms\RoomAccess;
use Illuminate\Support\Facades\Broadcast;

/*
| A room's members (editors and viewers, signed in or guests) share one presence channel.
| Membership comes from the session's room grant, never from the account (see RoomAccess).
*/

Broadcast::channel('room.{roomId}', function ($member, string $roomId) {
    $room = preg_match('/^[0-9a-f-]{36}$/i', $roomId) === 1 ? Room::find($roomId) : null;

    return $room ? app(RoomAccess::class)->member($room) : false;
});
