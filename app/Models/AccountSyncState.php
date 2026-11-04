<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Sync bookkeeping of one user. `prefs`, `tombstones` and `owner_keys` hold raw json (key order preserved).
 *
 * @property int $user_id
 * @property int $version
 * @property string|null $prefs
 * @property string $tombstones
 * @property string $owner_keys
 */
class AccountSyncState extends Model
{
    public $incrementing = false;

    protected $primaryKey = 'user_id';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'prefs_updated_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
