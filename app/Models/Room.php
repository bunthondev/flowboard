<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A shared whiteboard session. Editors join with the edit code, viewers with the view token.
 *
 * @property string $id
 * @property int|null $owner_id
 * @property string $name
 * @property string $edit_code
 * @property string $view_token
 * @property string $owner_key_hash
 * @property int $version
 */
#[Fillable(['owner_id', 'name', 'edit_code', 'view_token', 'owner_key_hash', 'version'])]
#[Hidden(['owner_key_hash'])]
class Room extends Model
{
    use HasUuids;

    /** @return BelongsTo<User, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /** @return HasMany<Board, $this> */
    public function boards(): HasMany
    {
        return $this->hasMany(Board::class)->orderBy('position');
    }

    public function ownerKeyMatches(?string $key): bool
    {
        return $key !== null && $key !== '' && hash_equals($this->owner_key_hash, hash('sha256', $key));
    }
}
