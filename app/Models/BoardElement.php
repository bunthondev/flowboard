<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One element on a board. `data` is the element exactly as the client sent it (json, key order preserved);
 * `position` is its z-order.
 *
 * @property int $id
 * @property int $board_id
 * @property string $uid
 * @property string $type
 * @property int $position
 * @property string $data
 */
class BoardElement extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    /** @return BelongsTo<Board, $this> */
    public function board(): BelongsTo
    {
        return $this->belongsTo(Board::class);
    }
}
