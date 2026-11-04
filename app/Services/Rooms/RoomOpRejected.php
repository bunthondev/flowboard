<?php

namespace App\Services\Rooms;

use RuntimeException;

/**
 * An op the server refuses. The message is shown to the editor ("Change not saved: …"), who then resyncs.
 */
final class RoomOpRejected extends RuntimeException {}
