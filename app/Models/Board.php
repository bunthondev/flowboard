<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A whiteboard in a user's synced workspace (user_id) or in a shared room (room_id), never both.
 *
 * @property int $id
 * @property int|null $user_id
 * @property string|null $room_id
 * @property string $uid
 * @property string $name
 * @property int $position
 * @property string|null $content_hash
 */
#[Fillable(['uid', 'name', 'position', 'content_hash', 'created_at', 'updated_at'])]
class Board extends Model
{
    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<Room, $this> */
    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }

    /** @return HasMany<BoardElement, $this> */
    public function elements(): HasMany
    {
        return $this->hasMany(BoardElement::class)->orderBy('position');
    }
}
